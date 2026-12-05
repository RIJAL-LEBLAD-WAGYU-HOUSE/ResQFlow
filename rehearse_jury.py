"""Run a local, disposable two-session jury rehearsal using the official SQL files."""

import argparse
import logging
import os
from contextlib import closing
from pathlib import Path
from threading import Thread
from uuid import uuid4

import mysql.connector
from werkzeug.serving import make_server

from dashboard import app


def seed_statements(directory):
    # Extract only the CREATE TABLE and INSERT statements in the two official files.
    # Database creation, DROP and USE in the originals refer to the official database.
    for filename, prefix in (
        ("resqflow_schema.sql", "CREATE TABLE "),
        ("resqflow_data.sql", "INSERT INTO "),
    ):
        raw = (directory / filename).read_text(encoding="utf-8-sig")
        sql = "\n".join(
            line for line in raw.splitlines() if not line.lstrip().startswith("--")
        )
        for statement in sql.split(";"):
            statement = statement.strip()
            if statement.startswith(prefix):
                yield statement


def show_counts(cursor, new_incident):
    cursor.execute("SELECT COUNT(*) FROM incidents WHERE statut <> 'resolu'")
    print(f"Active incidents: {cursor.fetchone()[0]}")
    cursor.execute("SELECT COUNT(*) FROM affectations")
    print(f"Total assignment rows: {cursor.fetchone()[0]}")
    cursor.execute(
        "SELECT a.incident_id, e.nom, e.statut FROM affectations a "
        "JOIN equipes e ON e.id=a.equipe_id WHERE a.date_fin IS NULL ORDER BY a.id"
    )
    assignments = cursor.fetchall()
    print(f"Open assignments: {len(assignments)}")
    for incident, name, status in assignments:
        print(f"  #{incident:03}  {name}  {status}")
    if new_incident:
        cursor.execute(
            "SELECT COUNT(*) FROM affectations WHERE incident_id=%s", (new_incident,)
        )
        print(f"Assignment rows for #{new_incident:03}: {cursor.fetchone()[0]}")


def run_menu(cursor):
    new_incident = None
    print("Commands: block, insert, isolate, status, quit.")
    print(
        "Confirm proposals in the two browser tabs. Type status to inspect the database."
    )
    show_counts(cursor, new_incident)
    while True:
        try:
            action = input("jury> ").strip().lower()
        except (EOFError, KeyboardInterrupt):
            return
        if action == "quit":
            return
        if action == "block":
            cursor.execute(
                "UPDATE routes SET etat='bloquee' WHERE quartier_a_id=3 AND quartier_b_id=6"
            )
            print("Quartier Nord - Quartier universitaire blocked.")
        elif action == "insert":
            if new_incident is None:
                cursor.execute(
                    "INSERT INTO incidents (type,description,quartier_id,nb_victimes,statut,date_signalement) "
                    "VALUES ('accident','Accident de circulation de répétition, trois victimes',"
                    "10,3,'nouveau','2026-12-10 09:11:00')"
                )
                new_incident = cursor.lastrowid
            print(f"Three-victim accident at district 10: #{new_incident:03}.")
        elif action == "isolate":
            if new_incident is None:
                print("Type insert first to create the accident at district 10.")
                continue
            cursor.execute(
                "UPDATE routes SET etat='bloquee' WHERE quartier_a_id=10 OR quartier_b_id=10"
            )
            print("All incoming roads to district 10 blocked.")
        elif action != "status":
            print("Commands: block, insert, isolate, status, quit.")
            continue
        show_counts(cursor, new_incident)


def run(directory, port):
    statements = list(seed_statements(directory))
    password = os.environ.pop("RESQ_REHEARSAL_ADMIN_PASSWORD")
    suffix = uuid4().hex[:16]
    schema = "resq_practice_" + suffix
    reader, writer = "practice_r_" + suffix, "practice_w_" + suffix
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    with (
        make_server("127.0.0.1", port, app, threaded=True) as server,
        closing(
            mysql.connector.connect(
                host="127.0.0.1",
                port=3306,
                user="root",
                password=password,
                autocommit=True,
            )
        ) as admin,
        closing(admin.cursor()) as cursor,
    ):
        del password
        cursor.execute(
            f"CREATE DATABASE {schema} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        )
        accounts = []
        try:
            cursor.execute(f"USE {schema}")
            for statement in statements:
                cursor.execute(statement)
            for user, role in ((reader, "RESQ"), (writer, "RESQ_WRITE")):
                user_password = uuid4().hex
                cursor.execute(
                    f"CREATE USER '{user}'@'localhost' IDENTIFIED BY %s",
                    (user_password,),
                )
                accounts.append(user)
                cursor.execute(f"GRANT SELECT ON {schema}.* TO '{user}'@'localhost'")
                os.environ[role + "_USER"] = user
                os.environ[role + "_PASSWORD"] = user_password
            cursor.execute(
                f"GRANT INSERT ON {schema}.affectations TO '{writer}'@'localhost'"
            )
            for table in ("equipes", "incidents"):
                cursor.execute(
                    f"GRANT UPDATE (statut) ON {schema}.{table} TO '{writer}'@'localhost'"
                )
            os.environ.update(
                RESQ_HOST="127.0.0.1", RESQ_PORT="3306", RESQ_DATABASE=schema
            )
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                print(
                    f"Fresh rehearsal ready. Open http://127.0.0.1:{port}/ in two browser tabs."
                )
                run_menu(cursor)
            finally:
                server.shutdown()
                thread.join()
        finally:
            for user in accounts:
                cursor.execute(f"DROP USER '{user}'@'localhost'")
            cursor.execute(f"DROP DATABASE {schema}")
            print("Temporary rehearsal database and accounts removed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed-directory", type=Path, required=True)
    parser.add_argument("--port", type=int, default=5021)
    args = parser.parse_args()
    run(args.seed_directory, args.port)
