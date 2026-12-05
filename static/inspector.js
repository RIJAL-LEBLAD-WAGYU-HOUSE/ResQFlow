/* Read-only comparisons on the current simulated graph. Only MOC proposes teams. */
function scenarioTimes(snapshot, destination) {
  const neighbors = new Map(snapshot.quartiers.map((q) => [q.id, []]));
  for (const road of snapshot.routes) {
    if (!routableRoad(road)) continue;
    const minutes = road.temps_minutes * (road.etat === "ralentie" ? 2 : 1);
    neighbors.get(road.quartier_a_id).push([road.quartier_b_id, minutes]);
    neighbors.get(road.quartier_b_id).push([road.quartier_a_id, minutes]);
  }
  const distances = new Map([[destination, 0]]);
  const pending = new Set(neighbors.keys());
  while (pending.size) {
    let nearest;
    let shortest = Infinity;
    for (const id of pending) {
      const minutes = distances.get(id) ?? Infinity;
      if (minutes < shortest) {
        nearest = id;
        shortest = minutes;
      }
    }
    if (nearest === undefined) break;
    pending.delete(nearest);
    for (const [id, minutes] of neighbors.get(nearest)) {
      if (shortest + minutes < (distances.get(id) ?? Infinity))
        distances.set(id, shortest + minutes);
    }
  }
  return distances;
}

function compareResources(snapshot, incident, response) {
  const alternatives = [],
    exclusions = [];
  const times = scenarioTimes(snapshot, incident.quartier_id);
  const position = snapshot.incidents.indexOf(incident);
  const otherServices = snapshot.equipes.filter(
    (t) => t.type !== response.service,
  ).length;
  for (const team of snapshot.equipes.filter(
    (t) => t.type === response.service && t.id !== response.equipe_id,
  )) {
    const assignedCases = openCaseIds(snapshot, team.id);
    const proposal = snapshot.incidents.findIndex((i) =>
      i.reponses.some((r) => r.etat === "proposee" && r.equipe_id === team.id),
    );
    const minutes = times.get(team.quartier_id);
    let reason;
    if (assignedCases.length)
      reason = "Affectée · " + assignedCases.map(code).join(", ");
    else if (team.statut !== "disponible") reason = label(team.statut);
    else if (proposal >= 0 && proposal < position)
      reason = "Déjà proposée pour " + code(snapshot.incidents[proposal].id);
    else if (minutes === undefined) reason = "Quartier inaccessible";
    else if (response.etat === "deja_affectee") reason = "Service déjà engagé";
    else if (response.etat !== "proposee")
      reason = "Non retenue par le coordinateur automatique";
    if (reason) exclusions.push({ team, reason });
    else
      alternatives.push({
        team,
        minutes,
        later: proposal > position ? snapshot.incidents[proposal].id : null,
      });
  }
  alternatives.sort((a, b) => a.minutes - b.minutes || a.team.id - b.team.id);
  return { alternatives, exclusions, otherServices };
}

function incidentInspector(incident, responseIndex) {
  const response = incident.reponses[responseIndex];
  const victimText =
    incident.nb_victimes == null
      ? "Nombre de victimes à vérifier"
      : incident.nb_victimes === 1
      ? "1 victime"
      : incident.nb_victimes + " victimes";
  const result = [
    '<section><div class="case-id"><span class="code">Incident ' +
      code(incident.id) +
      "</span>" +
      badge(incident.gravite) +
      "</div>",
    "<h3>" +
      esc(incident.description || label(incident.type)) +
      '</h3><p class="facts"><span>' +
      esc(district(incident.quartier_id)) +
      "</span><span>" +
      esc(reportedTime(incident)) +
      "</span><span>" +
      victimText +
      "</span></p></section>",
    "<section><h4>Ressources recommandées</h4>",
  ];
  if (response) {
    result.push('<div class="responses">');
    incident.reponses.forEach((r, i) => {
      const eta = r.minutes == null ? label(r.etat) : r.minutes + " min";
      result.push(
        '<button class="response" data-response="' +
          i +
          '" aria-pressed="' +
          (i === responseIndex) +
          '"><span>' +
          esc(r.equipe || label(r.service)) +
          '</span><span class="eta">' +
          esc(eta) +
          "</span></button>",
      );
    });
    result.push("</div>");
    if (response.quartiers?.length) {
      const path = response.quartiers.map(district).join(" → ");
      result.push(
        '<p class="detail-path">Trajet simulé · ' + esc(path) + "</p>",
      );
    }
  } else result.push("<p>Service à préciser par le coordinateur.</p>");
  if (response?.etat === "proposee" && data.confirmation_active) {
    const proposal = {
      incident_id: incident.id,
      team_id: response.equipe_id,
      minutes: response.minutes,
      path: response.quartiers,
    };
    result.push(
      '<button class="capacity-button confirm-team" data-confirm="' +
        esc(JSON.stringify(proposal)) +
        '">Confirmer ' +
        esc(response.equipe) +
        "</button>",
    );
  }
  result.push('<p class="confirmation-note" role="status"></p></section>');
  const ambulance = incident.reponses.find(
    (r) => r.service === "ambulance" && r.equipe_id != null,
  );
  if (ambulance) {
    result.push(
      '<details data-section="medflow"><summary>MedFlow · Simulation d’accueil hospitalier</summary>' +
        "<p>Transport fictif par " +
        esc(ambulance.equipe) +
        " pour une personne.</p><medflow-reception></medflow-reception></details>",
    );
  }
  const sections = [
    "<li><strong>Priorité.</strong> " +
      esc(label(incident.gravite)) +
      " — " +
      esc(incident.raison) +
      "</li>",
  ];
  if (response) {
    const { alternatives, exclusions, otherServices } = compareResources(
      data,
      incident,
      response,
    );
    result.push(
      "<section><h4>Alternatives · " + esc(label(response.service)) + "</h4>",
    );
    if (alternatives.length) {
      result.push(
        '<table class="resource-table"><thead><tr><th scope="col">Équipe et position</th><th scope="col">Temps simulé</th></tr></thead><tbody>',
      );
      for (const a of alternatives) {
        const note = a.later ? " · proposée ensuite pour " + code(a.later) : "";
        result.push(
          "<tr><td>" +
            esc(a.team.nom) +
            '<span class="resource-note">' +
            esc(district(a.team.quartier_id) + note) +
            "</span></td><td>" +
            a.minutes +
            " min</td></tr>",
        );
      }
      result.push("</tbody></table>");
    } else result.push("<p>Aucune alternative disponible pour ce service.</p>");
    result.push(
      '</section><details data-section="exclusions"><summary>Motifs d’exclusion (' +
        (exclusions.length + otherServices) +
        ')</summary><ul class="reason-list">',
    );
    for (const e of exclusions)
      result.push(
        "<li><strong>" +
          esc(e.team.nom) +
          "</strong> · " +
          esc(e.reason) +
          "</li>",
      );
    if (otherServices)
      result.push(
        "<li>" + otherServices + " équipe(s) d’un autre service.</li>",
      );
    if (!exclusions.length && !otherServices)
      result.push("<li>Aucune exclusion.</li>");
    result.push("</ul></details>");
    sections.push(
      "<li><strong>Service.</strong> " +
        esc(label(response.service)) +
        ". Les affectations ouvertes et les propositions prioritaires sont prises en compte.</li>",
    );
    if (response.etat === "proposee") {
      const tie = alternatives.some((a) => a.minutes === response.minutes);
      sections.push(
        "<li><strong>Trajet.</strong> " +
          esc(response.equipe) +
          " · " +
          response.minutes +
          " min sur le réseau simulé. Les liaisons ralenties comptent double et les liaisons bloquées sont exclues.</li>",
      );
      if (tie)
        sections.push(
          "<li><strong>Départage.</strong> À durée égale, l’équipe au plus petit identifiant passe en premier.</li>",
        );
    } else
      sections.push(
        "<li><strong>Résultat.</strong> " +
          esc(label(response.etat)) +
          ".</li>",
      );
  } else
    sections.push(
      "<li><strong>Service.</strong> Le signalement nécessite une clarification.</li>",
    );
  const invalid = data.routes.filter(
    (road) => road.etat !== "bloquee" && !routableRoad(road),
  );
  if (invalid.length) {
    const links = invalid.map((road) => "#" + road.id).join(", ");
    sections.push(
      "<li><strong>Contrôle du réseau.</strong> Liaisons écartées pour durée ou état invalide : " +
        esc(links) +
        ".</li>",
    );
  }
  result.push(
    '<details data-section="trace"><summary>Trace de décision</summary><ol class="trace">' +
      sections.join("") +
      "</ol></details>",
  );
  return result.join("");
}
