/* Fixed local projection for Khouribga. Routing always uses MariaDB's graph. */
function routableRoad(road) {
  return road.temps_minutes > 0 && ["normale", "ralentie"].includes(road.etat);
}

class DispatchMap {
  constructor(container, onDistrict) {
    this.canvas = container.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.onDistrict = onDistrict;
    this.layers = {};
    this.zoom = 1;
    this.offset = [0, 0];
    this.showRoads = true;
    this.points = [];
    this.bindPointer();
    new ResizeObserver(() => this.schedule()).observe(container);
    fetch("/static/khouribga.json")
      .then((r) => r.json())
      .then((data) => {
        for (const [name, ways] of Object.entries(data)) {
          const path = new Path2D();
          for (const way of ways) {
            way.forEach(([lon, lat], i) => {
              const [x, y] = this.project(lon, lat);
              if (i === 0) path.moveTo(x, y);
              else path.lineTo(x, y);
            });
          }
          this.layers[name] = path;
        }
        this.schedule();
      })
      .catch(() => {
        container.parentElement.querySelector(".map-foot a").textContent =
          "Fond indisponible · © OpenStreetMap";
      });
  }
  project(lon, lat) {
    return [(lon + 6.91) * 93400, (32.884 - lat) * 111200];
  }
  reset() {
    this.zoom = 1;
    this.offset = [0, 0];
    this.schedule();
  }
  scaleBy(factor) {
    this.zoom = Math.max(0.65, Math.min(5, this.zoom * factor));
    this.schedule();
  }
  set(data, incident, response, team) {
    this.data = data;
    this.incident = incident;
    this.response = response;
    this.team = team;
    this.schedule();
  }
  schedule() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }
  bindPointer() {
    const el = this.canvas;
    el.onpointerdown = (e) => {
      if (e.button !== 0) return;
      this.drag = { x: e.clientX, y: e.clientY, origin: [...this.offset] };
      el.setPointerCapture(e.pointerId);
    };
    el.onpointermove = (e) => {
      if (!this.drag) return;
      this.offset = [
        this.drag.origin[0] + e.clientX - this.drag.x,
        this.drag.origin[1] + e.clientY - this.drag.y,
      ];
      this.schedule();
    };
    el.onpointercancel = () => {
      this.drag = null;
    };
    el.onpointerup = (e) => {
      if (!this.drag) return;
      if (Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) < 6) {
        const rect = el.getBoundingClientRect();
        const hit = this.points.find(
          (p) =>
            Math.hypot(
              p.x - e.clientX + rect.left,
              p.y - e.clientY + rect.top,
            ) < 17,
        );
        if (hit) this.onDistrict(hit.id);
      }
      this.drag = null;
    };
    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.scaleBy(e.deltaY < 0 ? 1.15 : 1 / 1.15);
      },
      { passive: false },
    );
  }
  draw() {
    if (!this.data) return;
    const c = this.ctx,
      el = this.canvas,
      w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = "#262927";
    c.fillRect(0, 0, w, h);
    if (!this.data.quartiers.length) {
      this.points = [];
      return;
    }
    const world = this.data.quartiers.map((q) => ({
      id: q.id,
      name: q.nom,
      xy: this.project(Number(q.longitude), Number(q.latitude)),
    }));
    const xs = world.map((p) => p.xy[0]),
      ys = world.map((p) => p.xy[1]);
    const range = (values) => [Math.min(...values), Math.max(...values)];
    const [left, right] = range(xs),
      [top, bottom] = range(ys);
    const scale =
      Math.min(
        Math.max(60, w - 135) / Math.max(1, right - left),
        Math.max(60, h - 105) / Math.max(1, bottom - top),
      ) * this.zoom;
    const tx = w / 2 - ((right + left) / 2) * scale + this.offset[0],
      ty = h / 2 - ((top + bottom) / 2) * scale + this.offset[1];
    c.save();
    c.translate(tx, ty);
    c.scale(scale, scale);
    for (const [name, color, width] of [
      ["park", "#2e3931", 0],
      ["building", "#323633", 0],
      ["minor", "#404440", 1.1],
      ["major", "#5a605b", 2.6],
      ["rail", "#464a46", 1.1],
    ]) {
      const path = this.layers[name];
      if (!path) continue;
      if (width) {
        c.strokeStyle = color;
        c.lineWidth = width / scale;
        c.stroke(path);
      } else {
        c.fillStyle = color;
        c.fill(path);
      }
    }
    c.restore();
    this.points = world.map((p) => ({
      id: p.id,
      name: p.name,
      x: p.xy[0] * scale + tx,
      y: p.xy[1] * scale + ty,
    }));
    const nodes = new Map(this.points.map((p) => [p.id, p]));
    const line = (a, b, color, width, dash = []) => {
      if (!a || !b) return;
      c.beginPath();
      c.setLineDash(dash);
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
      c.setLineDash([]);
    };
    if (this.showRoads)
      for (const r of this.data.routes) {
        if (r.etat !== "bloquee" && !routableRoad(r)) continue;
        const special = r.etat !== "normale";
        line(
          nodes.get(r.quartier_a_id),
          nodes.get(r.quartier_b_id),
          r.etat === "bloquee"
            ? "#ff806e"
            : r.etat === "ralentie"
              ? "#e0b572"
              : "#a8b4ad",
          special ? 2.4 : 1.4,
          r.etat === "bloquee" ? [2, 5] : special ? [8, 4] : [2, 4],
        );
        if (r.etat === "bloquee") {
          const a = nodes.get(r.quartier_a_id),
            b = nodes.get(r.quartier_b_id);
          const x = (a.x + b.x) / 2,
            y = (a.y + b.y) / 2;
          line({ x: x - 4, y: y - 4 }, { x: x + 4, y: y + 4 }, "#eea19b", 2);
          line({ x: x + 4, y: y - 4 }, { x: x - 4, y: y + 4 }, "#eea19b", 2);
        }
      }
    const path = this.response?.quartiers || [];
    for (let i = 1; i < path.length; i++) {
      const a = nodes.get(path[i - 1]),
        b = nodes.get(path[i]);
      line(a, b, "#202724", 6);
      line(a, b, "#99d4c2", 3.5, [9, 3]);
    }
    const active = new Set(this.data.incidents.map((i) => i.quartier_id));
    const chosen = this.team?.quartier_id ?? this.incident?.quartier_id;
    for (const p of this.points) {
      const focus = p.id === chosen,
        start = path.length > 1 && p.id === path[0];
      const color = focus
        ? "#f1efe5"
        : start
          ? "#99d4c2"
          : active.has(p.id)
            ? "#eac18b"
            : "#b0c6ca";
      if (focus) {
        c.beginPath();
        c.arc(p.x, p.y, 17, 0, 2 * Math.PI);
        c.fillStyle = "#323631";
        c.fill();
        c.lineWidth = 1;
        c.strokeStyle = color;
        c.stroke();
      }
      c.beginPath();
      c.arc(p.x, p.y, focus ? 8 : start ? 7 : 4.5, 0, 2 * Math.PI);
      c.fillStyle = color;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = "#15282c";
      c.stroke();
      c.font = (focus ? "bold " : "") + "12px Segoe UI, sans-serif";
      const width = c.measureText(p.name).width;
      const x = Math.min(w - width - 4, Math.max(4, p.x - width / 2));
      const y = p.y + (focus ? 29 : 19);
      c.lineWidth = 3;
      c.strokeStyle = "#242724";
      c.strokeText(p.name, x, y);
      c.fillStyle = focus ? "#fff3eb" : "#d7e3e3";
      c.fillText(p.name, x, y);
    }
  }
}
