"""Read the live competition database and print the coordinator's plan."""

import argparse
import json
import os
import time

import mysql.connector

from moc import plan

QUERIES = {
    "quartiers": "SELECT id, nom, latitude, longitude FROM quartiers ORDER BY id",
    "routes": "SELECT id, quartier_a_id, quartier_b_id, temps_minutes, etat FROM routes ORDER BY id",
    "equipes": "SELECT id, nom, type, quartier_id, statut FROM equipes ORDER BY id",
    "incidents": "SELECT id, type, description, quartier_id, nb_victimes, gravite, statut, date_signalement FROM incidents WHERE statut <> 'resolu' ORDER BY id",
    "affectations": "SELECT id, incident_id, equipe_id, date_fin FROM affectations WHERE date_fin IS NULL ORDER BY id",
}


def connect_database(*, writer=False):
    account = (
        os.environ["RESQ_WRITE_USER"] if writer else os.getenv("RESQ_USER", "resq")
    )
    password = (
        os.environ["RESQ_WRITE_PASSWORD"]
        if writer
        else os.getenv("RESQ_PASSWORD", "resq123")
    )
    return mysql.connector.connect(
        host=os.getenv("RESQ_HOST", "127.0.0.1"),
        port=int(os.getenv("RESQ_PORT", "3306")),
        user=account,
        password=password,
        database=os.getenv("RESQ_DATABASE", "resqflow"),
        connection_timeout=5,
        # Let the operator retry a contested row before the browser times out.
        init_command="SET SESSION innodb_lock_wait_timeout=3, lock_wait_timeout=3",
        read_timeout=6,
        write_timeout=6,
    )


def read_tables(cursor, *, lock=False):
    snapshot = {}
    for table, query in QUERIES.items():
        cursor.execute(query + (" FOR UPDATE" if lock else ""))
        snapshot[table] = cursor.fetchall()
    return snapshot


def read_snapshot():
    with connect_database() as db:
        db.start_transaction(
            isolation_level="REPEATABLE READ", consistent_snapshot=True
        )
        with db.cursor(dictionary=True) as cursor:
            snapshot = read_tables(cursor)
        db.rollback()
    return snapshot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--watch",
        action="store_true",
        help="Refresh every three seconds; print changes.",
    )
    args = parser.parse_args()
    previous = None
    while True:
        snapshot = read_snapshot()
        report = {
            "incidents": plan(snapshot),
            "equipes": snapshot["equipes"],
            "quartiers": snapshot["quartiers"],
        }
        payload = json.dumps(report, ensure_ascii=False, indent=2, default=str)
        if payload != previous:
            print(payload, flush=True)
            previous = payload
        if not args.watch:
            break
        time.sleep(3)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
