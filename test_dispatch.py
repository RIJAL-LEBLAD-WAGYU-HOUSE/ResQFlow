import unittest
from datetime import datetime
from unittest.mock import patch

import core_a
import core_c
from moc import plan


def incident(i=1, **changes):
    return {
        "id": i,
        "type": "accident",
        "description": "Conducteur coincé",
        "nb_victimes": 2,
        "quartier_id": 7,
        "date_signalement": "09:00",
        "statut": "nouveau",
        "gravite": None,
    } | changes


def team(i, kind, at=4, status="disponible"):
    return {"id": i, "nom": f"T{i}", "type": kind, "quartier_id": at, "statut": status}


def sample():
    roads = [(4, 7, 4), (4, 1, 5), (1, 7, 6)]
    return {
        "quartiers": [{"id": n} for n in (1, 4, 7, 8)],
        "routes": [
            {
                "id": i,
                "quartier_a_id": a,
                "quartier_b_id": b,
                "temps_minutes": cost,
                "etat": "normale",
            }
            for i, (a, b, cost) in enumerate(roads)
        ],
        "equipes": [
            team(1, "ambulance"),
            team(2, "pompiers", 1),
            team(3, "ambulance", 7, "en_route"),
        ],
        "incidents": [incident()],
        "affectations": [],
    }


class CoreTests(unittest.TestCase):
    def test_invalid_time_and_victim_count_remain_visible(self):
        from dashboard import app

        snapshot = sample()
        untimed = incident(
            1, type="incendie", description=None, date_signalement=None, nb_victimes=-1
        )
        timed = incident(
            2,
            description=None,
            date_signalement=datetime(2026, 12, 10, 9),
            nb_victimes=0,
        )
        snapshot["incidents"] = [untimed, timed]
        with patch("dashboard.read_snapshot", return_value=snapshot):
            result = app.test_client().get("/api/dispatch")
        self.assertEqual(result.status_code, 200)
        cases = result.get_json()["incidents"]
        self.assertEqual([row["id"] for row in cases], [2, 1])
        self.assertIsNone(cases[1]["date_signalement"])
        self.assertIsNone(cases[1]["nb_victimes"])
        self.assertEqual([r["service"] for r in cases[1]["reponses"]], ["pompiers"])

    def test_dashboard_identifies_open_assignments_even_for_resolved_cases(self):
        from dashboard import app

        s = sample()
        s["incidents"][0]["date_signalement"] = datetime(2026, 12, 10, 9)
        s["equipes"][2].update(nom=s["equipes"][0]["nom"], statut="disponible")
        # The case has left the active queue, but its assignment is still open.
        s["affectations"] = [
            {"id": 15, "incident_id": 99, "equipe_id": 1, "date_fin": None}
        ]
        with patch("dashboard.read_snapshot", return_value=s):
            result = app.test_client().get("/api/dispatch")
        self.assertEqual(result.status_code, 200)
        payload = result.get_json()
        self.assertEqual(payload["affectations"], [{"incident_id": 99, "equipe_id": 1}])
        self.assertEqual(payload["incidents"][0]["reponses"][0]["equipe_id"], 3)

    def test_severity(self):
        for report, victims, level in [
            ("Étudiante inconsciente", 1, "critique"),
            ("Fuite de gaz", 0, "elevee"),
            ("Feu de poubelle", 0, "faible"),
            (None, 0, "moyenne"),
            ("Pas de personne inconsciente", 1, "moyenne"),
            ("Aucun blessé n’est inconscient", 1, "moyenne"),
            ("Aucune victime inconsciente, un blessé léger", 1, "faible"),
            (
                "Aucune victime inconsciente ici. Plus loin, un homme inconscient.",
                1,
                "critique",
            ),
        ]:
            with self.subTest(report=report):
                self.assertEqual(
                    core_a.assess(incident(description=report, nb_victimes=victims))[0],
                    level,
                )
        self.assertEqual(core_a.assess(incident(gravite="critique"))[0], "critique")

    def test_negated_entrapment_does_not_request_firefighters(self):
        s = sample()
        s["incidents"] = [
            incident(description="Personne n’est coincée dans le véhicule")
        ]
        self.assertEqual([r["service"] for r in plan(s)[0]["reponses"]], ["ambulance"])

    def test_nonpositive_road_is_ignored_but_valid_roads_still_work(self):
        for minutes in (0, -1):
            with self.subTest(minutes=minutes):
                s = sample()
                s["routes"][0]["temps_minutes"] = minutes
                ambulance = plan(s)[0]["reponses"][0]
                self.assertEqual(
                    (ambulance["minutes"], ambulance["quartiers"]), (11, [4, 1, 7])
                )
                s["routes"][1]["etat"] = "bloquee"
                self.assertEqual(plan(s)[0]["reponses"][0]["etat"], "aucun_itineraire")

    def test_multiservice_and_live_cost(self):
        s = sample()
        for status, minutes, path in [
            ("normale", 4, [4, 7]),
            ("ralentie", 8, [4, 7]),
            ("bloquee", 11, [4, 1, 7]),
        ]:
            s["routes"][0]["etat"] = status
            ambulance, fire = plan(s)[0]["reponses"]
            self.assertEqual(
                (ambulance["equipe_id"], ambulance["minutes"], ambulance["quartiers"]),
                (1, minutes, path),
            )
            self.assertEqual((fire["equipe_id"], fire["minutes"]), (2, 6))

    def test_priority_reservation_and_open_assignment(self):
        s = sample()
        s["incidents"].append(incident(2, type="malaise", description="Inconscient"))
        critical, collision = plan(s)
        self.assertEqual(critical["id"], 2)
        self.assertEqual(critical["reponses"][0]["equipe_id"], 1)
        self.assertEqual(collision["reponses"][0]["etat"], "aucune_equipe_disponible")
        s["affectations"] = [{"incident_id": 1, "equipe_id": 1, "date_fin": None}]
        critical, collision = plan(s)
        self.assertEqual(critical["reponses"][0]["etat"], "aucune_equipe_disponible")
        self.assertEqual(collision["reponses"][0]["etat"], "deja_affectee")

    def test_disconnected_same_node_and_stable_tie(self):
        s = sample()
        s["incidents"] = [incident(quartier_id=8)]
        self.assertEqual(plan(s)[0]["reponses"][0]["etat"], "aucun_itineraire")
        graph = core_c.road_graph(s["quartiers"], s["routes"])
        result = core_c.nearest(
            graph, 8, [team(9, "ambulance", 8), team(5, "ambulance", 8)]
        )
        self.assertEqual(
            (result["minutes"], result["quartiers"], result["equipe_id"]), (0, [8], 5)
        )

    def test_unknown_service_and_resolved(self):
        s = sample()
        s["incidents"] = [
            incident(type="autre", description=None, nb_victimes=0),
            incident(2, statut="resolu"),
        ]
        (row,) = plan(s)
        self.assertTrue(row["services_a_preciser"])
        self.assertEqual(row["reponses"], [])
