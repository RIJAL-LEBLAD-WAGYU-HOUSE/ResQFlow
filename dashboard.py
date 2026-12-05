"""Local HTTP interface for the live ResQFlow dispatcher."""

import os
from datetime import UTC, datetime

import mysql.connector
from flask import Flask, jsonify, render_template, request

from dispatch import read_snapshot
from moc import plan
from reservations import StaleProposal, reserve

app = Flask(__name__)


@app.get("/")
def dashboard():
    return render_template("dashboard.html")


@app.get("/api/dispatch")
def dispatch_state():
    try:
        snapshot = read_snapshot()
    except mysql.connector.Error:
        return jsonify(error="La base de données est indisponible."), 503
    incidents = plan(snapshot)
    for incident in incidents:
        when = incident["date_signalement"]
        incident["date_signalement"] = when.isoformat() if when is not None else None
    response = jsonify(
        confirmation_active=bool(
            os.getenv("RESQ_WRITE_USER") and os.getenv("RESQ_WRITE_PASSWORD")
        ),
        actualise_le=datetime.now(UTC).isoformat(),
        incidents=incidents,
        affectations=[
            {"incident_id": row["incident_id"], "equipe_id": row["equipe_id"]}
            for row in snapshot["affectations"]
        ],
        equipes=snapshot["equipes"],
        quartiers=snapshot["quartiers"],
        routes=snapshot["routes"],
    )
    response.cache_control.no_store = True
    return response


@app.post("/api/reservations")
def confirm_reservation():
    body = request.get_json(silent=True)
    if (
        not isinstance(body, dict)
        or any(
            type(body.get(key)) is not int or body[key] < minimum
            for key, minimum in (("incident_id", 1), ("team_id", 1), ("minutes", 0))
        )
        or not isinstance(body.get("path"), list)
        or not body["path"]
        or any(type(node) is not int or node < 1 for node in body["path"])
    ):
        return jsonify(error="Proposition incomplète."), 400
    try:
        assignment_id, created = reserve(
            body["incident_id"], body["team_id"], body["minutes"], body["path"]
        )
    except StaleProposal:
        return jsonify(error="La proposition a changé. Consultez le nouveau plan."), 409
    except (KeyError, mysql.connector.Error) as error:
        if getattr(error, "errno", None) in (1205, 1213):
            return jsonify(
                error="La base est occupée. Relisez le plan puis réessayez."
            ), 503
        return jsonify(
            error="Confirmation indisponible. Vérifiez le plan avant de réessayer."
        ), 503
    return jsonify(
        assignment_id=assignment_id, created=created
    ), 201 if created else 200


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=5010)
    app.run(host="127.0.0.1", port=parser.parse_args().port)
