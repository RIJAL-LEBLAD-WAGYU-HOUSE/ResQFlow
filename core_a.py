"""Core A: explainable incident priority for the competition simulator."""

import re
import unicodedata

RANK = {"critique": 0, "elevee": 1, "moyenne": 2, "faible": 3}


def normalize(text):
    folded = unicodedata.normalize("NFKD", (text or "").casefold())
    return "".join(c for c in folded if not unicodedata.combining(c))


NEGATED_CUE_PREFIX = re.compile(
    r"\b(?:"
    r"(?:pas|sans|aucune?|absence)\s+"
    r"(?:(?:de|du|des|une?|personnes?|victimes?|blessees?|blesses?)\s+|d['’])*"
    r"(?:(?:n['’](?:est|etait|etaient)|ne\s+sont)\s+)?"
    r"|personne\s+n['’](?:est|etait)\s+"
    r")$"
)


def mentions(text, pattern):
    """Ignore directly negated cues, while allowing a positive cue later."""
    return any(
        not NEGATED_CUE_PREFIX.search(text[: match.start()])
        for match in re.finditer(pattern, text)
    )


TRAPPED = r"\b(?:coince\w*|incarcere\w*)\b"
GAS = r"\bfuite de gaz\b"


def assess(incident):
    recorded = incident["gravite"]
    if recorded in RANK:
        return recorded, "Gravité renseignée dans la base."
    text = normalize(incident["description"])
    victims = incident["nb_victimes"]
    if mentions(text, r"\b(?:inconscient\w*|arret cardiaque)\b"):
        return "critique", "Perte de conscience ou arrêt cardiaque signalé."
    if victims is not None and victims >= 3:
        return "critique", f"{victims} victimes signalées."
    for pattern, reason in (
        (TRAPPED, "Personne coincée signalée."),
        (GAS, "Fuite de gaz signalée."),
        (r"\bfumee noire\b", "Fumée noire signalée."),
    ):
        if mentions(text, pattern):
            return "elevee", reason
    if (victims is not None and victims >= 2) or incident[
        "type"
    ] == "catastrophe_naturelle":
        return "elevee", "Plusieurs victimes ou catastrophe naturelle signalée."
    if victims == 0 and mentions(text, r"\bfeu de poubelle\b"):
        return "faible", "Feu de poubelle signalé sans victime déclarée."
    if victims in (0, 1) and mentions(
        text, r"\b(?:blesse\w* leger\w*|blessure legere)\b"
    ):
        return "faible", "Blessure légère signalée."
    return "moyenne", "Priorité provisoire par défaut, à vérifier par le coordinateur."
