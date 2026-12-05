"""Master of Cores: build a priority-ordered, read-only allocation proposal."""

import core_a
import core_b
import core_c


def plan(snapshot):
    graph = core_c.road_graph(snapshot["quartiers"], snapshot["routes"])
    teams = snapshot["equipes"]
    by_id = {t["id"]: t for t in teams}
    ongoing = {}
    reserved = set()
    for assignment in snapshot["affectations"]:
        if assignment["date_fin"] is None:
            team = by_id[assignment["equipe_id"]]
            reserved.add(team["id"])
            ongoing.setdefault(assignment["incident_id"], []).append(team)

    queue = []
    for incident in snapshot["incidents"]:
        if incident["statut"] != "resolu":
            if incident["nb_victimes"] is not None and incident["nb_victimes"] < 0:
                incident = {**incident, "nb_victimes": None}
            severity, reason = core_a.assess(incident)
            queue.append((incident, severity, reason))
    queue.sort(
        key=lambda item: (
            core_a.RANK[item[1]],
            item[0]["date_signalement"] is None,
            item[0]["date_signalement"],
            item[0]["id"],
        )
    )

    decisions = []
    for incident, severity, reason in queue:
        assigned = ongoing.get(incident["id"], [])
        requests = core_b.services(incident)
        responses = []
        for service in requests:
            current = [t for t in assigned if t["type"] == service]
            if current:
                responses.extend(
                    {
                        "service": service,
                        "etat": "deja_affectee",
                        "equipe_id": t["id"],
                        "equipe": t["nom"],
                    }
                    for t in current
                )
                continue
            candidates = core_b.eligible(teams, service, reserved)
            route = (
                core_c.nearest(graph, incident["quartier_id"], candidates)
                if candidates
                else None
            )
            if route:
                reserved.add(route["equipe_id"])
                responses.append({"service": service, "etat": "proposee", **route})
            else:
                state = "aucun_itineraire" if candidates else "aucune_equipe_disponible"
                responses.append({"service": service, "etat": state})
        decisions.append(
            {
                **incident,
                "gravite": severity,
                "raison": reason,
                "services_a_preciser": not requests,
                "equipes_deja_affectees": [t["nom"] for t in assigned],
                "reponses": responses,
            }
        )
    return decisions
