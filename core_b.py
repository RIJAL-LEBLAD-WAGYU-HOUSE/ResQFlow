"""Core B: requested services and team eligibility."""

from core_a import GAS, TRAPPED, mentions, normalize


def services(incident):
    text = normalize(incident["description"])
    kind = incident["type"]
    if kind == "accident":
        return ["ambulance", "pompiers"] if mentions(text, TRAPPED) else ["ambulance"]
    if kind == "malaise":
        return ["ambulance"]
    if kind == "incendie" or mentions(text, GAS):
        return ["pompiers", "ambulance"] if incident["nb_victimes"] else ["pompiers"]
    if kind == "catastrophe_naturelle":
        return (
            ["protection_civile", "ambulance"]
            if incident["nb_victimes"]
            else ["protection_civile"]
        )
    if mentions(text, r"\b(?:agression|rixe|vol)\b"):
        return ["police", "ambulance"] if incident["nb_victimes"] else ["police"]
    return ["ambulance"] if incident["nb_victimes"] else []


def eligible(teams, service, reserved):
    return [
        team
        for team in teams
        if team["type"] == service
        and team["statut"] == "disponible"
        and team["id"] not in reserved
    ]
