# ResQFlow dispatch cores

For the jury’s two-operator test, run `.\Rehearse-Jury.ps1` and follow [the shared rehearsal](REHEARSAL.md). The script builds a fresh temporary database from the bundled, unmodified organizer SQL files in `competition-data/`.

## Open the dispatcher dashboard

For the updated jury session on this laptop, open [the live jury dashboard](http://127.0.0.1:5012/). To start that instance again, use `./Run-Cores.ps1 -Dashboard -Port 5012`. The rehearsal on port 5021 uses its own disposable database.

Run `./Run-Cores.ps1 -Dashboard` and open [the local dashboard](http://127.0.0.1:5010/) on the demo laptop. Keep MariaDB and the server running during the presentation. The interface reads a new database snapshot every three seconds and keeps your selected incident as you switch between responders. A disconnected database shows an offline status and the time of the last successful read.

Select **incident 001** and **Ambulance A1** to see the four-minute route. If the jury blocks the direct Hôpital–Quartier Sud link, the route updates through Centre-ville. Use the **Équipes** tab for the roster. The coverage figure shows how many ambulances would remain available if the coordinator accepted the current proposals.

Select **incident 003** to demonstrate a team change. Blocking the Nord–Université link before confirmation changes the university proposal from A3 at six minutes to A1 at seven. With a configured writer, **Confirmer** commits just the displayed team. Two attempts at the same open reservation return the same assignment ID. The handler locks the current data, recalculates the plan, and checks the team, path and minutes before writing the assignment and both statuses in a single transaction. A changed proposal returns HTTP 409. Existing assignments remain committed until the coordinator updates them in the database.

**Capacités** shows the ambulance roster, reported status and projected coverage. The inspector’s **MedFlow** section uses the bundled synthetic USB fixture for one hypothetical transport. H-C takes eleven minutes. Marking it full selects H-D at twenty-one minutes. The reset control restores the fixture in the current browser tab.

Khouribga street geometry is stored locally in `static/khouribga.json` and comes from [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). The colored routes and travel times come from the simulated competition graph. The map works offline.

Run `./Run-Cores.ps1` in this folder to print the current plan from MariaDB. Add `-Watch` to check every three seconds and print changes. On another machine, create a Python virtual environment in this folder, install `requirements.txt`, and point it at the organizers’ initialized database. The connection supports `RESQ_HOST`, `RESQ_PORT`, `RESQ_DATABASE`, `RESQ_USER` and `RESQ_PASSWORD`. The runner uses the prepared local competition environment when a project environment is absent.

### Clean installation on Windows

Use Python 3.14, MariaDB on localhost, and the competition SQL files. Import the schema first, then the seed into a fresh disposable server or database. The original schema script drops the database named `resqflow` if it exists. From the project folder run:

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
.\Run-Cores.ps1 -Dashboard
```

The normal database account needs SELECT on the five scenario tables. For confirmations, configure a separate local account through `RESQ_WRITE_USER` and `RESQ_WRITE_PASSWORD` in the server environment. On the same scenario database it needs SELECT, INSERT on `affectations` (incident_id, equipe_id, date_affectation), and UPDATE on the `statut` column of `equipes` and `incidents`. Without a writer the interface supports proposals and live updates. The prepared laptop’s launcher also reads its Windows-protected local writer credential.

## Walk one incident through the code

1. **Core A** in `core_a.py` reads the incident type, French report and victim count. It preserves a recorded severity or returns one of four levels with a reason. A missing or unfamiliar description with no other trigger yields a provisional medium priority for coordinator review. These simulation rules estimate incident priority. They have no clinical validation.
2. **Core B** in `core_b.py` translates the report into required services, then filters the roster by service, availability and reservations. A trapped driver requests an ambulance and firefighters. An ambiguous report can require dispatcher clarification.
3. **Core C** in `core_c.py` builds a two-way graph and runs Dijkstra from the incident. Searching backwards on a two-way network gives travel times for all candidates in one pass. A slowed road costs twice its normal minutes. Blocked roads are excluded. Equal travel times use the lowest team ID.
4. **MOC** in `moc.py` processes incidents by severity, then report time and ID. It preserves open assignments and reserves each newly proposed team once per plan. It distinguishes a shortage of teams from a disconnected route. Recommendations are recalculated from the latest snapshot and displayed for the coordinator. Only an assignment recorded in MariaDB is a commitment.

## A demonstration on the supplied data

For incident 1, read the trapped-driver report and two victims. Follow the elevated priority and the two requested services to Ambulance A1 and Pompiers P1. The direct ambulance route from Hôpital to Quartier Sud takes four minutes. The unit test closes that road on a separate graph and verifies the eleven-minute alternative through Centre-ville.

The dispatch policy gives urgent incidents first choice. It can increase total fleet travel time. Route times reflect the supplied road conditions. The rules recognize a limited French vocabulary and cannot interpret arbitrary reports reliably.

With the project Python environment active, run `python -m unittest -v` from this folder to exercise priority, existing assignments, shortages, rerouting and unreachable incidents.
