"use strict";
const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fold = (text) =>
  String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const labels = {
  critique: "Critique",
  elevee: "Élevée",
  moyenne: "Moyenne",
  faible: "Faible",
  en_route: "En route",
  sur_place: "Sur place",
  indisponible: "Indisponible",
  disponible: "Disponible",
  ambulance: "Ambulance",
  police: "Police",
  protection_civile: "Protection civile",
  pompiers: "Pompiers",
  accident: "Accident",
  incendie: "Incendie",
  malaise: "Malaise",
  autre: "Signalement",
  catastrophe_naturelle: "Catastrophe naturelle",
  aucun_itineraire: "Aucun itinéraire",
  aucune_equipe_disponible: "Aucune équipe disponible",
  deja_affectee: "Déjà affectée",
};
const label = (k) => labels[k] ?? k;
let data = null,
  tab = "incidents",
  selected = { incidents: null, teams: null },
  routeIndex = 0,
  signature = "";
const rows = () => (tab === "incidents" ? data.incidents : data.equipes);
const district = (id) =>
  data.quartiers.find((q) => q.id === id)?.nom ?? "Quartier inconnu";
const code = (id) => "#" + String(id).padStart(3, "0");
const reportedTime = (incident) =>
  incident.date_signalement?.slice(11, 16) || "Heure inconnue";
const priorityCode = {
  critique: "P1",
  elevee: "P2",
  moyenne: "P3",
  faible: "P4",
};
const badge = (g) =>
  '<span class="badge ' +
  esc(g) +
  '"><b>' +
  esc(priorityCode[g]) +
  "</b>" +
  esc(label(g)) +
  "</span>";
const filters = { incidents: "", teams: "" };
const map = new DispatchMap($("map"), (id) => {
  const candidates = rows().filter(
    (r) =>
      r.quartier_id === id &&
      (!filters[tab] ||
        (tab === "incidents" ? r.gravite : r.statut) === filters[tab]),
  );
  if (!candidates.length) return;
  const next =
    (candidates.findIndex((r) => r.id === selected[tab]) + 1) %
    candidates.length;
  $("search").value = "";
  select(candidates[next].id);
});
function select(id) {
  selected[tab] = id;
  routeIndex = 0;
  render();
  $("list")
    .querySelector('[data-id="' + id + '"]')
    ?.focus({ preventScroll: true });
}
function render() {
  if (!data) return;
  refreshCapacityBoard();
  const incidents = tab === "incidents";
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(tab === b.dataset.tab)),
    );
  $("list-title").textContent = incidents
    ? "File de priorité"
    : "État des équipes";
  $("search").placeholder = incidents
    ? "Rechercher un incident…"
    : "Rechercher une équipe…";
  $("icount").textContent = data.incidents.length;
  $("tcount").textContent = data.equipes.length;
  const ambulances = data.equipes.filter(
    (t) => t.type === "ambulance" && t.statut === "disponible",
  );
  const reserved = new Set(
    data.incidents.flatMap((i) => i.reponses.map((r) => r.equipe_id)),
  );
  const available = ambulances.filter((t) => !openCaseIds(data, t.id).length);
  $("available").textContent = available.length;
  $("remaining").textContent = available.filter(
    (t) => !reserved.has(t.id),
  ).length;
  const query = fold($("search").value.trim());
  const options = incidents
    ? ["critique", "elevee", "moyenne", "faible"]
    : ["disponible", "en_route", "sur_place", "indisponible"];
  if ($("filter").dataset.tab !== tab) {
    $("filter-label").textContent = incidents ? "Priorité" : "Statut";
    $("filter").innerHTML =
      '<option value="">' +
      (incidents ? "Toutes les priorités" : "Tous les statuts") +
      "</option>" +
      options
        .map((k) => '<option value="' + k + '">' + label(k) + "</option>")
        .join("");
    $("filter").dataset.tab = tab;
    $("filter").value = filters[tab];
  }
  $("inspector-title").textContent = incidents
    ? "Dossier d’intervention"
    : "Fiche de l’équipe";
  const visible = rows().filter(
    (r) =>
      (!filters[tab] || (incidents ? r.gravite : r.statut) === filters[tab]) &&
      fold(
        [
          code(r.id),
          r.description,
          r.nom,
          label(r.type),
          label(r.gravite || r.statut),
          district(r.quartier_id),
        ].join(" "),
      ).includes(query),
  );
  if (!visible.some((r) => r.id === selected[tab])) {
    selected[tab] = visible[0]?.id ?? null;
    routeIndex = 0;
  }
  const focusedId = document.activeElement?.dataset?.id;
  $("list").innerHTML =
    visible
      .map((r) => {
        const top = incidents
          ? badge(r.gravite) +
            "<time>" +
            esc(reportedTime(r)) +
            "</time>"
          : '<span class="team-status">' + esc(label(r.statut)) + "</span>";
        return (
          '<button class="row" data-id="' +
          r.id +
          '" aria-pressed="' +
          (r.id === selected[tab]) +
          '"><span class="row-top"><span class="code">' +
          code(r.id) +
          "</span>" +
          top +
          '</span><span class="headline">' +
          esc(incidents ? r.description || label(r.type) : r.nom) +
          '</span><span class="loc">' +
          esc(district(r.quartier_id)) +
          " · " +
          esc(label(r.type)) +
          "</span></button>"
        );
      })
      .join("") || '<p class="empty">Aucun résultat.</p>';
  if (focusedId)
    $("list")
      .querySelector('[data-id="' + focusedId + '"]')
      ?.focus({ preventScroll: true });
  const row = visible.find((r) => r.id === selected[tab]);
  if (!incidents || !row) delete $("details").dataset.incident;
  if (!row) {
    $("details").innerHTML = '<p class="empty">Aucune sélection.</p>';
    map.set(data, null, null, null);
    return;
  }
  if (!incidents) {
    const proposed = data.incidents.filter((i) =>
      i.reponses.some((r) => r.equipe_id === row.id && r.etat === "proposee"),
    );
    const assigned = openCaseIds(data, row.id);
    $("details").innerHTML =
      '<small class="eyebrow">Équipe ' +
      code(row.id) +
      "</small><h3>" +
      esc(row.nom) +
      "</h3><p>" +
      esc(label(row.statut)) +
      " · " +
      esc(district(row.quartier_id)) +
      '</p><p class="detail-path">' +
      (assigned.length
        ? "Affectation en cours · " + assigned.map(code).join(", ")
        : proposed.length
          ? "Proposition pour l’incident " +
            proposed.map((i) => code(i.id)).join(", ")
          : "Aucune proposition active.") +
      "</p>";
    map.set(data, null, null, row);
    return;
  }
  if (routeIndex >= row.reponses.length) routeIndex = 0;
  const response = row.reponses[routeIndex];
  const panel = $("details");
  const sameIncident = panel.dataset.incident === String(row.id);
  const expanded = sameIncident
    ? Array.from(
        panel.querySelectorAll("details[open]"),
        (d) => d.dataset.section,
      )
    : [];
  const focusedSection =
    document.activeElement?.closest("summary")?.parentElement.dataset.section;
  const scroll = sameIncident ? panel.scrollTop : 0;
  panel.dataset.incident = row.id;
  panel.innerHTML = incidentInspector(row, routeIndex);
  paintConfirmation();
  for (const item of panel.querySelectorAll("details")) {
    item.open = expanded.includes(item.dataset.section);
    if (item.dataset.section === focusedSection)
      item.querySelector("summary").focus({ preventScroll: true });
  }
  panel.scrollTop = scroll;
  if (lastResponseFocus !== null)
    $("details")
      .querySelector('[data-response="' + lastResponseFocus + '"]')
      ?.focus({ preventScroll: true });
  map.set(data, row, response, null);
}
let lastResponseFocus = null;
let pendingConfirmation = false;
let lastConfirmation = null;
function paintConfirmation() {
  const panel = $("details");
  const note = panel.querySelector(".confirmation-note");
  if (note)
    note.textContent =
      lastConfirmation?.incident === Number(panel.dataset.incident)
        ? lastConfirmation.message
        : "";
  const button = panel.querySelector("[data-confirm]");
  if (button)
    button.disabled = pendingConfirmation || $("signal").className !== "live";
}
async function confirmTeam(button) {
  if (pendingConfirmation) return;
  const proposal = JSON.parse(button.dataset.confirm);
  pendingConfirmation = true;
  lastConfirmation = {
    incident: proposal.incident_id,
    message: "Confirmation en cours…",
  };
  paintConfirmation();
  try {
    const reply = await fetch("/api/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(proposal),
      signal: AbortSignal.timeout(10000),
    });
    const result = await reply.json();
    if (!reply.ok)
      throw new Error(result.error || "Confirmation indisponible.");
    lastConfirmation.message =
      (result.created
        ? "Affectation confirmée"
        : "Affectation déjà confirmée") +
      " · " +
      code(result.assignment_id);
  } catch (error) {
    lastConfirmation.message =
      error.name === "TimeoutError"
        ? "Réponse expirée. Vérifiez l’affectation au prochain relevé."
        : error.message;
  } finally {
    pendingConfirmation = false;
    paintConfirmation();
  }
}
$("details").addEventListener("click", (e) => {
  const confirmButton = e.target.closest("[data-confirm]");
  if (confirmButton) {
    confirmTeam(confirmButton);
    return;
  }
  const b = e.target.closest("[data-response]");
  if (!b) return;
  routeIndex = Number(b.dataset.response);
  lastResponseFocus = routeIndex;
  render();
  lastResponseFocus = null;
});
$("list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-id]");
  if (b) select(Number(b.dataset.id));
});
document.querySelectorAll("[data-tab]").forEach(
  (b) =>
    (b.onclick = () => {
      tab = b.dataset.tab;
      routeIndex = 0;
      $("search").value = "";
      render();
    }),
);
$("filter").onchange = () => {
  filters[tab] = $("filter").value;
  render();
};
$("search").addEventListener("input", render);
$("zoom-in").onclick = () => map.scaleBy(1.25);
$("zoom-out").onclick = () => map.scaleBy(0.8);
$("fit").onclick = () => map.reset();
$("roads").onclick = () => {
  map.showRoads = !map.showRoads;
  $("roads").setAttribute("aria-pressed", String(map.showRoads));
  map.schedule();
};
async function refresh() {
  try {
    const r = await fetch("/api/dispatch", {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw Error(r.status);
    const { actualise_le, ...snapshot } = await r.json();
    const next = JSON.stringify(snapshot);
    if (next !== signature) {
      signature = next;
      data = snapshot;
      render();
    }
    $("signal").className = "live";
    $("connection").textContent = "En direct";
    $("sync").textContent = new Date(actualise_le).toLocaleTimeString("fr-FR");
  } catch {
    $("signal").className = "";
    $("connection").textContent = data
      ? "Hors ligne · dernière lecture"
      : "Base indisponible";
  } finally {
    updateBoardConnection();
    paintConfirmation();
    setTimeout(refresh, 3000);
  }
}
refresh();
