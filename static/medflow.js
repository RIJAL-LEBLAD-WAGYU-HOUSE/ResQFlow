/* One fictional reception scenario, shared by the inspector and the capacity board. */
let receptionFixture = null;
let fixtureRequest = null;
let fixtureError = false;
const fullHospitals = new Set();

async function loadReceptionFixture() {
  if (fixtureRequest || receptionFixture) return;
  fixtureError = false;
  fixtureRequest = fetch("/static/medflow-demo.json");
  try {
    const reply = await fixtureRequest;
    if (!reply.ok) throw new Error("Hospital fixture unavailable");
    receptionFixture = await reply.json();
  } catch {
    fixtureError = true;
  } finally {
    fixtureRequest = null;
    refreshReceptionPanels();
  }
}

function hospitalPlan() {
  const rows = receptionFixture.hospitals
    .map((h) => ({
      ...h,
      slots: fullHospitals.has(h.id) ? 0 : h.slots,
    }))
    .sort((a, b) => a.minutes - b.minutes || a.id.localeCompare(b.id));
  const eligible = rows.filter((h) => h.capable && h.slots > 0);
  return { rows, eligible, destination: eligible[0] };
}

function receptionView() {
  if (!receptionFixture)
    return fixtureError
      ? '<p>Scénario hospitalier indisponible. <button data-hospital-action="retry">Réessayer</button></p>'
      : "<p>Lecture du scénario hospitalier…</p>";
  const { rows, eligible, destination } = hospitalPlan();
  const { as_of, capability, scenario } = receptionFixture;
  const when = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(as_of));
  const total = eligible.reduce((sum, h) => sum + h.slots, 0);
  const header =
    '<p class="fixture-source">Simulation USB ' +
    esc(scenario) +
    " · " +
    esc(when) +
    " UTC. Temps de transport fictifs ; spécialité demandée : " +
    esc(capability) +
    ".</p>";
  const status = destination
    ? "<strong>Destination simulée · " +
      esc(destination.id) +
      " · " +
      destination.minutes +
      " min</strong><p>Après un accueil : " +
      (destination.slots - 1) +
      " place(s) restante(s) à " +
      esc(destination.id) +
      ".</p>"
    : "<strong>Aucune destination admissible.</strong><p>Tous les sites compatibles sont complets.</p>";
  const hospitals = rows
    .map((h) => {
      let reason = "Alternative";
      if (!h.capable) reason = "Spécialité absente";
      else if (h.slots == null) reason = "Capacité inconnue";
      else if (!h.slots) reason = "Complet";
      else if (h.id === destination?.id) reason = "Proposé";
      return (
        '<tr><th scope="row">' +
        esc(h.id) +
        "</th><td>" +
        h.minutes +
        " min</td><td>" +
        (h.slots ?? "—") +
        "</td><td>" +
        reason +
        "</td></tr>"
      );
    })
    .join("");
  const fill = destination
    ? '<button data-hospital-action="fill" data-hospital="' +
      esc(destination.id) +
      '">Simuler ' +
      esc(destination.id) +
      " complet</button>"
    : "";
  return (
    header +
    '<div class="destination" role="status">' +
    status +
    "</div>" +
    '<table class="resource-table hospitals"><caption>Accueil hospitalier simulé</caption><thead><tr><th>Site</th><th>Transport</th><th>Places</th><th>Décision</th></tr></thead><tbody>' +
    hospitals +
    "</tbody></table>" +
    "<p>" +
    eligible.length +
    " site(s) compatible(s) avec de la capacité · " +
    total +
    " place(s) d’accueil.</p>" +
    '<div class="simulation-actions">' +
    fill +
    '<button data-hospital-action="reset" ' +
    (fullHospitals.size ? "" : "disabled") +
    ">Réinitialiser la simulation</button></div>"
  );
}

function refreshReceptionPanels() {
  for (const panel of document.querySelectorAll("medflow-reception")) {
    const focus = panel.contains(document.activeElement)
      ? document.activeElement.dataset.hospitalAction
      : null;
    panel.innerHTML = receptionView();
    if (focus)
      (
        panel.querySelector(
          '[data-hospital-action="' + focus + '"]:not(:disabled)',
        ) || panel.querySelector("button:not(:disabled)")
      )?.focus({ preventScroll: true });
  }
}

customElements.define(
  "medflow-reception",
  class extends HTMLElement {
    connectedCallback() {
      this.innerHTML = receptionView();
      if (!fixtureError) loadReceptionFixture();
    }
  },
);

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-hospital-action]");
  if (!button) return;
  if (button.dataset.hospitalAction === "retry") {
    loadReceptionFixture();
    return;
  }
  if (button.dataset.hospitalAction === "reset") fullHospitals.clear();
  if (button.dataset.hospitalAction === "fill")
    fullHospitals.add(button.dataset.hospital);
  refreshReceptionPanels();
});

function openCaseIds(snapshot, teamId) {
  // Older dashboard snapshots only identify teams in active incident responses.
  if (!Array.isArray(snapshot.affectations)) {
    return snapshot.incidents
      .filter((incident) =>
        incident.reponses.some(
          (r) => r.etat === "deja_affectee" && r.equipe_id === teamId,
        ),
      )
      .map((incident) => incident.id);
  }
  return snapshot.affectations
    .filter((assignment) => assignment.equipe_id === teamId)
    .map((assignment) => assignment.incident_id);
}

function fleetView(snapshot) {
  const fleet = snapshot.equipes.filter((t) => t.type === "ambulance");
  let ready = 0,
    spare = 0;
  const records = fleet
    .map((team) => {
      const assigned = openCaseIds(snapshot, team.id);
      const proposed = snapshot.incidents.find((i) =>
        i.reponses.some(
          (r) => r.equipe_id === team.id && r.etat === "proposee",
        ),
      );
      const eta = proposed?.reponses.find(
        (r) => r.equipe_id === team.id && r.etat === "proposee",
      )?.minutes;
      if (team.statut === "disponible" && !assigned.length) {
        ready++;
        if (!proposed) spare++;
      }
      const job = assigned.length
        ? "Affectée · " + assigned.map(code).join(", ")
        : proposed
          ? "Proposée · " + code(proposed.id)
          : "Aucune mission active connue";
      return (
        '<tr><th scope="row">' +
        esc(team.nom) +
        "</th><td>" +
        esc(label(team.statut)) +
        "</td><td>" +
        esc(district(team.quartier_id)) +
        "</td><td>" +
        esc(job) +
        "</td><td>" +
        (eta == null ? "—" : eta + " min") +
        "</td></tr>"
      );
    })
    .join("");
  const waiting = snapshot.incidents.filter((i) =>
    i.reponses.some(
      (r) =>
        r.service === "ambulance" &&
        ["aucune_equipe_disponible", "aucun_itineraire"].includes(r.etat),
    ),
  ).length;
  return (
    '<h3>Disponibilité des ambulances</h3><p id="board-connection"></p><dl class="fleet-totals"><div><dt>Disponibles</dt><dd>' +
    ready +
    " / " +
    fleet.length +
    "</dd></div><div><dt>Libres après propositions</dt><dd>" +
    spare +
    "</dd></div><div><dt>Demandes sans ambulance</dt><dd>" +
    waiting +
    "</dd></div></dl>" +
    '<div class="fleet-scroll"><table class="resource-table"><caption>Parc ambulancier · MariaDB</caption><thead><tr><th>Ambulance</th><th>Statut déclaré</th><th>Quartier</th><th>Mission</th><th>Vers incident</th></tr></thead><tbody>' +
    records +
    "</tbody></table></div><p>Charge opérationnelle estimée à partir des missions. Durée de service et fatigue des équipages inconnues.</p>"
  );
}

function updateBoardConnection() {
  const text = document.getElementById("board-connection");
  if (!text) return;
  const status = document.getElementById("connection").textContent;
  const time = document.getElementById("sync").textContent;
  text.textContent = time
    ? (status.endsWith("dernière lecture")
        ? status
        : status + " · dernière lecture") +
      " " +
      time
    : status;
}

function refreshCapacityBoard() {
  const board = document.getElementById("capacity-board");
  if (!board.open) return;
  const fleet = board.querySelector("[data-fleet]");
  fleet.innerHTML = data
    ? fleetView(data)
    : "<p>En attente de la base des secours.</p>";
  updateBoardConnection();
}

document.getElementById("open-capacity").onclick = () => {
  const board = document.getElementById("capacity-board");
  document.getElementById("capacity-content").innerHTML =
    "<section data-fleet></section><section><h3>MedFlow · Simulation hospitalière</h3><medflow-reception></medflow-reception><p>Les places d’accueil proviennent du scénario USB. Le nombre total de lits et le taux d’occupation réel sont inconnus.</p></section>";
  board.showModal();
  refreshCapacityBoard();
};
