"""Commit one displayed team proposal, after rechecking it under database locks."""

from dispatch import connect_database, read_tables
from moc import plan


class StaleProposal(Exception):
    pass


def reserve(incident_id, team_id, minutes, path):
    with connect_database(writer=True) as db:
        db.start_transaction(isolation_level="REPEATABLE READ")
        try:
            with db.cursor(dictionary=True) as cursor:
                # Serialize confirmations on this small network and re-read
                # current planning inputs, including open assignments.
                snapshot = read_tables(cursor, lock=True)
                for a in snapshot["affectations"]:
                    if (a["incident_id"], a["equipe_id"]) == (incident_id, team_id):
                        db.rollback()
                        return a["id"], False
                case = next((i for i in plan(snapshot) if i["id"] == incident_id), None)
                if not case or not any(
                    r["etat"] == "proposee"
                    and r["equipe_id"] == team_id
                    and r["minutes"] == minutes
                    and r["quartiers"] == path
                    for r in case["reponses"]
                ):
                    raise StaleProposal
                cursor.execute(
                    "INSERT INTO affectations (incident_id,equipe_id,date_affectation) "
                    "VALUES (%s,%s,CURRENT_TIMESTAMP)",
                    (incident_id, team_id),
                )
                assignment_id = cursor.lastrowid
                cursor.execute(
                    "UPDATE equipes SET statut='en_route' WHERE id=%s", (team_id,)
                )
                cursor.execute(
                    "UPDATE incidents SET statut='en_cours' WHERE id=%s", (incident_id,)
                )
            db.commit()
            return assignment_id, True
        except Exception:
            db.rollback()
            raise
