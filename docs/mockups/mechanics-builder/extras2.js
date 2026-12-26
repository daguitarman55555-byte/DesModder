/*
 * Everything that moves in the mechanics builder: the parts, field lines,
 * live water, current in the circuits, free-body arrows and the isolated
 * "ghost" run. They sit on a canvas over Desmos's graph paper, mapped through
 * the calculator's own bounds; Desmos keeps the paper and what stands still.
 * As Desmos rows the parts of the exam cart alone took 60 ms a frame.
 */

// ================================================================ new parts, drawn in Desmos
let group = new Set();
/** this frame's rope shapes, computed once for every rope */
let ropeCache = { q: null, list: [] };
function ropeShapes() {
  if (ropeCache.q !== q || ropeCache.stamp !== drawStamp) {
    ropeCache = {
      q,
      stamp: drawStamp,
      list: P && P.ropes ? P.ropes(q, w) : [],
    };
  }
  return ropeCache.list;
}
let drawStamp = 0;
const ropeIndex = (id) =>
  sys.opaque.filter((o) => o.kind === "rope").findIndex((o) => o.part === id); // shift-clicked parts, analysed together

function pulleyMassNear(at, maxPx) {
  for (const p of parts)
    if (p.type === "pulley")
      for (const slot of ["a", "b"]) {
        const pp = posOf(`${p.id}:${slot}`);
        if (pp && pxDist(pp, at) < maxPx)
          return { id: `${p.id}:${slot}`, type: "mass" };
      }
  return null;
}

function gearOutline(c, r, teeth, angle) {
  const list = [];
  const d = (2 * Math.PI) / teeth;
  const t = Math.min(0.07, r * 0.12);
  for (let i = 0; i <= teeth; i++) {
    const b = angle + i * d;
    for (const [da, rr] of [
      [-0.5, r - t],
      [-0.22, r + t],
      [0.22, r + t],
      [0.5, r - t],
    ])
      list.push([
        c[0] + rr * Math.cos(b + da * d),
        c[1] + rr * Math.sin(b + da * d),
      ]);
  }
  return list;
}

function drawNewPart(p, n, sel, b) {
  const tint = sel || group.has(p.id) ? { color: SEL } : {};
  if (p.type === "idler") {
    // the sheets' guide pulley: two rings and a hub on a pin
    const c = posOf(p.id);
    const r = p.props.r;
    b.ex.push(
      circles(
        `mb-idl-${p.id}`,
        [
          [c[0], c[1], r],
          [c[0], c[1], r * 0.55],
        ],
        {
          lineWidth: 2,
          ...tint,
        }
      )
    );
    b.pins.push([c[0], c[1], Math.max(0.03, r * 0.18)]);
    const host = byId(p.parent);
    if (host && host.type === "anchor") {
      // a fork up to its support
      b.thin.push(
        [c, [c[0] - r * 0.6, c[1] + r * 1.9]],
        [c, [c[0] + r * 0.6, c[1] + r * 1.9]]
      );
    } else if (host) {
      const base = posOf(host.id);
      const top = [c[0], c[1] - r * 2.2];
      b.thin.push(
        [c, [top[0] - r * 0.8, top[1]]],
        [c, [top[0] + r * 0.8, top[1]]]
      );
      b.thin.push([
        [top[0] - r * 1.1, top[1]],
        [top[0] + r * 1.1, top[1]],
      ]);
      void base;
    }
    return;
  }
  if (p.type === "rope") {
    const k = ropeIndex(p.id);
    const R = k >= 0 ? ropeShapes()[k] : null;
    if (!R) return;
    // drawn as the sheets draw it until it really hangs loose (1 mm)
    const slack = R.length < p.props.L0 - 1e-3;
    const style = {
      lineWidth: 3,
      color: sel ? SEL : slack ? "#8a8a8a" : INK,
      ...(slack ? { lineStyle: "DASHED" } : {}),
    };
    b.ex.push(segs(`mb-ropeS-${p.id}`, R.segs, style));
    if (R.arcs.length) {
      // the rope lies on the rim, so it is drawn just outside it
      b.ex.push({
        id: `mb-ropeA-${p.id}`,
        geo: {
          t: "arcs",
          list: R.arcs.map((a) => [a.cx, a.cy, a.r + 0.025, a.a0, a.a1]),
        },
        ...style,
      });
    }
    // the knot at each end
    const ends = [R.segs[0][0], R.segs[R.segs.length - 1][1]];
    for (const e of ends) b.pins.push([e[0], e[1], 0.045]);
    const mid = R.segs[Math.floor(R.segs.length / 2)];
    const at = [(mid[0][0] + mid[1][0]) / 2, (mid[0][1] + mid[1][1]) / 2];
    if (sel || group.has(p.id))
      b.ex.push(
        label(
          `mb-ropeL-${p.id}`,
          at,
          slack ? `S${sub(n)} slack` : `S${sub(n)} = ${R.tension.toFixed(1)} N`,
          "right",
          "0.7"
        )
      );
    return;
  }
  if (p.type === "pulley") {
    const { x, y, R, l1, l2 } = p.props;
    // support and ceiling
    b.thick.push([
      [x, y],
      [x, y + R + 0.55],
    ]);
    b.thick.push([
      [x - 0.45, y + R + 0.55],
      [x + 0.45, y + R + 0.55],
    ]);
    for (let i = 0; i < 6; i++)
      b.thin.push([
        [x - 0.4 + i * 0.16, y + R + 0.55],
        [x - 0.28 + i * 0.16, y + R + 0.7],
      ]);
    b.wheels.push([x, y, R]);
    b.pins.push([x, y, 0.05]);
    // the left side going down turns it counterclockwise
    const a = p.loose
      ? q[coordIndex(p.id, "turn")] || 0
      : q[coordIndex(p.id, "s")] / R;
    b.thin.push([
      [x - R * 0.9 * Math.cos(a), y - R * 0.9 * Math.sin(a)],
      [x + R * 0.9 * Math.cos(a), y + R * 0.9 * Math.sin(a)],
    ]);
    // rope over the top
    const arc = [];
    for (let i = 0; i <= 20; i++) {
      const t = Math.PI - (Math.PI * i) / 20;
      arc.push([x + R * Math.cos(t), y + R * Math.sin(t)]);
    }
    if (p.loose) drawLoose(p, b);
    else b.ex.push(poly(`mb-rope-${p.id}`, arc, { lineWidth: 1.6 }));
    for (const [slot, m, sx] of [
      ["a", p.props.m1, -1],
      ["b", p.props.m2, 1],
    ]) {
      const c = posOf(`${p.id}:${slot}`);
      const h = E.blockSize(m);
      if (!p.loose)
        b.thin.push([
          [x + sx * R, y],
          [c[0], c[1] + h / 2],
        ]);
      b.ex.push(
        fill(
          `mb-pmass-${p.id}${slot}`,
          [
            [c[0] - h / 2, c[1] - h / 2],
            [c[0] + h / 2, c[1] - h / 2],
            [c[0] + h / 2, c[1] + h / 2],
            [c[0] - h / 2, c[1] + h / 2],
          ],
          { color: tint.color ?? MASS, fillOpacity: 0.55 }
        )
      );
      b.ex.push(
        label(
          `mb-pmlbl-${p.id}${slot}`,
          [c[0] + sx * (h / 2 + 0.3), c[1]],
          `m${sub(n)}${slot}`,
          "center",
          "0.8"
        )
      );
    }
  }
  if (p.type === "link") {
    // a spring between two masses that ride on the same cart
    const A = byId(p.parent),
      B = byId(p.other);
    const [l, r] = toLocal(A.id, ...posOf(B.id))[0] > 0 ? [A, B] : [B, A];
    const a = local(l.id, l.props.bw ?? 0.3, 0),
      z = local(r.id, -(r.props.bw ?? 0.3), 0);
    b.ex.push(poly(`mb-lk-${p.id}`, coil(a, z, 7, 0.1), tint));
    b.ex.push(
      label(
        `mb-lklbl-${p.id}`,
        [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2 + 0.3],
        `k${sub(n)}`,
        "center",
        "0.8"
      )
    );
  }
  if (p.type === "gearbox") {
    const { r1, r2 } = p.props;
    const ga = q[coordIndex(p.id, "ga")] ?? 0,
      tilt = chiOf(p.parent);
    const N2 = Math.max(8, Math.round((2 * Math.PI * r2) / 0.17)),
      N1 = Math.max(6, Math.round((N2 * r1) / r2));
    const c1 = local(p.parent, -r1, 0.6),
      c2 = local(p.parent, r2, 0.6);
    b.ex.push(
      poly(`mb-gb1-${p.id}`, gearOutline(c1, r1, N1, tilt + ga), tint),
      poly(
        `mb-gb2-${p.id}`,
        gearOutline(c2, r2, N2, tilt - (r1 / r2) * ga + Math.PI / N2),
        tint
      )
    );
    b.pins.push([...c1, 0.05], [...c2, 0.05]);
  }
  if (p.type === "gears") {
    const { x, y, r1, r2 } = p.props;
    const psi = q[coordIndex(p.id, "psi")];
    const c2 = posOf(p.id);
    const N2 = Math.max(8, Math.round((2 * Math.PI * r2) / 0.17));
    const N1 = Math.max(6, Math.round((N2 * r1) / r2));
    b.ex.push(
      poly(
        `mb-gear2-${p.id}`,
        gearOutline(c2, r2, N2, psi + Math.PI + Math.PI / N2),
        { lineWidth: 2, ...tint }
      )
    );
    b.ex.push(
      poly(`mb-gear1-${p.id}`, gearOutline([x, y], r1, N1, -(r2 / r1) * psi), {
        lineWidth: 2,
        ...tint,
      })
    );
    b.pins.push([x, y, 0.06], [...c2, 0.06]);
    // a spoke on each so their turning shows; the torsion spring as a spiral
    b.thin.push([
      c2,
      [c2[0] + r2 * 0.8 * Math.cos(psi), c2[1] + r2 * 0.8 * Math.sin(psi)],
    ]);
    const a1 = -(r2 / r1) * psi;
    b.thin.push([
      [x, y],
      [x + r1 * 0.8 * Math.cos(a1), y + r1 * 0.8 * Math.sin(a1)],
    ]);
    if (p.props.k) {
      const sp = [];
      for (let i = 0; i <= 60; i++) {
        const t = (i / 60) * 4 * Math.PI;
        const rr = 0.06 + (0.22 * i) / 60;
        sp.push([
          c2[0] + rr * Math.cos(t + psi),
          c2[1] + rr * Math.sin(t + psi),
        ]);
      }
      b.ex.push(poly(`mb-torsion-${p.id}`, sp, { lineWidth: 1 }));
    }
    b.ex.push(
      label(
        `mb-gearlbl-${p.id}`,
        [c2[0], c2[1] - r2 - 0.35],
        `r${sub(n)}b, m${sub(n)}b`,
        "center",
        "0.75"
      )
    );
    b.ex.push(
      label(
        `mb-gearlbl1-${p.id}`,
        [x, y - r1 - 0.35],
        `r${sub(n)}a`,
        "center",
        "0.75"
      )
    );
  }
  if (p.type === "charge") {
    const c = posOf(p.parent);
    if (!c) return;
    const at = [c[0] + 0.22, c[1] + 0.22];
    b.thin.push([c, at]);
    b.ex.push(
      circles(`mb-chg-${p.id}`, [[...at, 0.13]], {
        lineWidth: 2,
        color: tint.color ?? "#c0392b",
      })
    );
    b.ex.push(
      label(`mb-chglbl-${p.id}`, at, p.props.q >= 0 ? "+" : "−", "center", "1")
    );
    b.ex.push(
      label(
        `mb-chgq-${p.id}`,
        [at[0] + 0.32, at[1] + 0.12],
        `q${sub(n)}`,
        "center",
        "0.75"
      )
    );
  }
  if (p.type === "efield") {
    const { x0, x1, y0, y1, Ex, Ey } = p.props;
    const vertical = Math.abs(Ey) >= Math.abs(Ex);
    const col = tint.color ?? INK;
    if (vertical) {
      b.ex.push(
        poly(
          `mb-plateA-${p.id}`,
          [
            [x0, y0],
            [x1, y0],
          ],
          { lineWidth: 5, color: col }
        )
      );
      b.ex.push(
        poly(
          `mb-plateB-${p.id}`,
          [
            [x0, y1],
            [x1, y1],
          ],
          { lineWidth: 5, color: col }
        )
      );
      const plus = Ey >= 0 ? y0 : y1,
        minus = Ey >= 0 ? y1 : y0;
      for (let i = 0; i < 5; i++) {
        const xx = x0 + ((i + 0.5) * (x1 - x0)) / 5;
        b.ex.push(
          label(
            `mb-pl${i}-${p.id}`,
            [xx, plus + (plus < minus ? -0.25 : 0.25)],
            "+",
            "center",
            "0.9"
          )
        );
        b.ex.push(
          label(
            `mb-mi${i}-${p.id}`,
            [xx, minus + (minus < plus ? -0.25 : 0.25)],
            "−",
            "center",
            "0.9"
          )
        );
      }
    } else {
      b.ex.push(
        poly(
          `mb-plateA-${p.id}`,
          [
            [x0, y0],
            [x0, y1],
          ],
          { lineWidth: 5, color: col }
        )
      );
      b.ex.push(
        poly(
          `mb-plateB-${p.id}`,
          [
            [x1, y0],
            [x1, y1],
          ],
          { lineWidth: 5, color: col }
        )
      );
    }
    b.ex.push(
      label(
        `mb-elbl-${p.id}`,
        [x1 + 0.45, (y0 + y1) / 2],
        `E${sub(n)}`,
        "center",
        "0.9"
      )
    );
  }
  if (p.type === "bfield") {
    const { x0, x1, y0, y1 } = p.props;
    b.dashed.push(
      [
        [x0, y0],
        [x1, y0],
      ],
      [
        [x1, y0],
        [x1, y1],
      ],
      [
        [x1, y1],
        [x0, y1],
      ],
      [
        [x0, y1],
        [x0, y0],
      ]
    );
    b.ex.push(
      label(
        `mb-blbl-${p.id}`,
        [x1 + 0.45, y1 - 0.2],
        `B${sub(n)}`,
        "center",
        "0.9"
      )
    );
  }
}

// ================================================================ overlay
let overlay = null,
  octx = null;
const layers = {
  labels: true,
  B: true,
  E: true,
  flow: true,
  water: true,
  light: true,
  ghosts: true,
  current: true,
  forces: true,
  hits: true,
};
const LAYER_NAMES = {
  labels: "labels",
  B: "magnetic fields",
  E: "electric fields",
  flow: "field markers",
  water: "water",
  light: "rays of light",
  ghosts: "faint reflections",
  current: "current",
  forces: "free-body arrows",
  hits: "marks where things strike",
};
const liveWaterOn = () => layers.water;

function ensureOverlay() {
  if (overlay) return;
  overlay = document.createElement("canvas");
  Object.assign(overlay.style, {
    position: "absolute",
    left: "0",
    top: "0",
    pointerEvents: "none",
    zIndex: 4,
  });
  graphEl.append(overlay);
  octx = overlay.getContext("2d");
  // the layer switches, beside the existing view checkboxes
  const grid = document.getElementById("grid")?.closest("label");
  if (grid) {
    const box = document.createElement("div");
    box.className = "layers";
    box.innerHTML = Object.keys(layers)
      .map(
        (k) =>
          `<label class="inline"><input type="checkbox" data-layer="${k}" ${layers[k] ? "checked" : ""}/> ${LAYER_NAMES[k]}</label>`
      )
      .join("");
    grid.after(box);
    box.addEventListener("change", (e) => {
      layers[e.target.dataset.layer] = e.target.checked;
      if (e.target.dataset.layer === "water") drawFrame();
    });
  }
}

function mapper() {
  const gb = calc.graphpaperBounds;
  const Pp = gb.pixelCoordinates,
    M = gb.mathCoordinates;
  const sx = Pp.width / (M.right - M.left),
    sy = Pp.height / (M.top - M.bottom);
  return {
    px: (x, y) => [Pp.left + (x - M.left) * sx, Pp.top + (M.top - y) * sy],
    scale: sx,
    M,
  };
}

function drawOverlay(dtSim, real = 0) {
  ensureOverlay();
  const dpr = window.devicePixelRatio || 1;
  const W = calcHost.clientWidth,
    H = calcHost.clientHeight;
  if (
    overlay.width !== Math.round(W * dpr) ||
    overlay.height !== Math.round(H * dpr)
  ) {
    overlay.width = Math.round(W * dpr);
    overlay.height = Math.round(H * dpr);
    overlay.style.width = W + "px";
    overlay.style.height = H + "px";
  }
  overlay.style.left = calcHost.offsetLeft + "px";
  overlay.style.top = calcHost.offsetTop + "px";
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  octx.clearRect(0, 0, W, H);
  if (!sys) return;
  const m = Chips.world(mapper());
  flowClock.t += dtSim;
  // while another level lies over the sheet its machines go on, but nobody sees what is only painted
  const seen = window.levelHidden?.() ?? true;
  try {
    Room.draw(m, dtSim);
    Vacuum.boxes(m);
    if (seen) paintRows(m, liveRows);
    sampleFlow(dtSim);
    Rig.draw(m, dtSim);
    for (const p of parts) if (p.pool > 0 && !Rig.owns(p)) drawPool(m, p);
    if (layers.water && seen) drawWater(m);
    drawLeaks(m);
    if (seen) drawBalls(m);
    drawDebris(m);
    Blasts.draw(m);
    if (seen) {
      drawFields(m);
      drawMotorFields(m);
    }
    if (layers.current) drawCurrent(m, dtSim);
    if (layers.forces && seen) drawForces(m);
    drawGhost(m, dtSim);
    drawCircuit(m, dtSim);
    drawBolt(m);
    Holes.draw(m);
    Assemble.draw(m);
    Joints.draw(m);
    Scope.frame(m);
    if (seen) window.Marks?.draw(m, dtSim, real);
  } catch (e) {
    console.warn("overlay:", e.stack ?? e);
  }
}

/**
 * Paints the frame's rows (segs, circles, poly, fill, label and points) on the
 * canvas. They keep the shape of Desmos rows, LaTeX included, but Desmos no
 * longer parses them sixty times a second: that took 60 ms a frame.
 */
function paintRows(m, rows) {
  const c = octx;
  c.lineJoin = "round";
  c.lineCap = "round";
  const trace = (list) =>
    list.forEach((p, i) => c[i ? "lineTo" : "moveTo"](...m.px(p[0], p[1])));
  for (const e of rows) {
    const G = e.geo;
    if (!G || e.hidden) continue;
    c.strokeStyle = c.fillStyle = e.color ?? INK;
    c.lineWidth = e.lineWidth ?? 2;
    c.setLineDash(e.lineStyle === "DASHED" ? [6, 5] : []);
    c.globalAlpha = e.lineOpacity ?? 1;
    c.beginPath();
    if (G.t === "segs") for (const s of G.list) trace(s);
    else if (G.t === "poly") trace(G.list);
    else if (G.t === "arcs")
      for (const [x, y, r, a0 = 0, a1 = 2 * Math.PI] of G.list) {
        const [a, b] = m.px(x, y);
        c.moveTo(
          a + r * m.scale * Math.cos(a0),
          b - r * m.scale * Math.sin(a0)
        );
        c.arc(a, b, r * m.scale, -a0, -a1, a1 > a0);
      }
    else if (G.t === "fill") {
      trace(G.list);
      c.closePath();
      c.globalAlpha = e.fillOpacity ?? 0.4;
      c.fill();
      c.globalAlpha = 1;
    } else if (G.t === "point") {
      const [a, b] = m.px(...G.at);
      if (e.pointSize > 1) {
        c.arc(a, b, e.pointSize / 2, 0, 2 * Math.PI);
        c.fill();
      }
      if (e.label && layers.labels) {
        const size = 15.5 * +(e.labelSize ?? 1),
          off = Math.max(6, (e.pointSize ?? 1) / 2 + 5);
        c.font = `${size}px "STIX Two Text",Cambria,"Times New Roman",serif`;
        const o = e.labelOrientation ?? "center";
        c.textAlign =
          o === "right" ? "left" : o === "left" ? "right" : "center";
        const y =
          o === "above"
            ? b - off
            : o === "below"
              ? b + off + size * 0.7
              : b + size * 0.33;
        const x = o === "right" ? a + off : o === "left" ? a - off : a;
        c.lineWidth = 3;
        c.strokeStyle = "rgba(255,255,255,.85)";
        c.strokeText(e.label, x, y);
        c.fillStyle = INK;
        c.fillText(e.label, x, y);
        c.textAlign = "left";
      }
      continue;
    }
    if (e.lineWidth !== 0) c.stroke();
  }
  c.setLineDash([]);
  c.globalAlpha = 1;
}

// ---------------------------------------------------------------- fields
function fieldSources() {
  const dip = [],
    chg = [],
    unifE = [],
    unifB = [];
  const seen = new Set(); // a body is one magnet, whatever pairs name it
  for (const o of sys.opaque)
    if (o.kind === "dipole" && !o.cross) {
      for (const [id, mu, ang] of [
        [o.a, o.mu[0], o.angA],
        [o.b, o.mu[1], o.angB],
      ]) {
        if (seen.has(id)) continue;
        seen.add(id);
        const chi = ang.reduce((s, i) => s + q[i], 0);
        const r = posOf(id);
        if (r) dip.push({ r, m: [mu * Math.cos(chi), mu * Math.sin(chi)] });
      }
    }
  // balls and bobs that are magnets, and what those make of the iron
  for (const b of P?.moments?.(q) ?? [])
    if (!seen.has(b.id) && byId(b.id) && Math.hypot(...b.m) > 1e-6)
      dip.push({ r: b.r, m: b.m, R: E.bobSize(byId(b.id)), soft: "B" in b });
  for (const p of parts) {
    if (p.type === "charge") {
      const r = posOf(p.parent);
      if (r) chg.push({ r, q: p.props.q });
    }
    if (p.type === "efield") unifE.push(p.props);
    if (p.type === "bfield") unifB.push(p.props);
  }
  return { dip, chg, unifE, unifB };
}
const KE = 8.9875517923e9;
function Efield(src, x, y) {
  let ex = 0,
    ey = 0;
  for (const c of src.chg) {
    const dx = x - c.r[0],
      dy = y - c.r[1];
    const r2 = dx * dx + dy * dy + 0.0025;
    const f = (KE * c.q) / (r2 * Math.sqrt(r2));
    ex += f * dx;
    ey += f * dy;
  }
  for (const u of src.unifE) {
    ex += u.Ex;
    ey += u.Ey;
  }
  return [ex, ey];
}
function Bfield(src, x, y) {
  // in-plane field of dipoles in the plane: (μ0/4π)(3(m·r̂)r̂ − m)/r³
  let bx = 0,
    by = 0;
  for (const d of src.dip) {
    const dx = x - d.r[0],
      dy = y - d.r[1];
    const r2 = dx * dx + dy * dy + 0.0025;
    const r = Math.sqrt(r2);
    const mr = (d.m[0] * dx + d.m[1] * dy) / r;
    const k = 1e-7 / (r2 * r);
    bx += k * (3 * mr * (dx / r) - d.m[0]);
    by += k * (3 * mr * (dy / r) - d.m[1]);
  }
  return [bx, by];
}
function traceLine(field, src, x, y, dir, view, stopNear, maxLen) {
  const pts = [[x, y, Math.hypot(...field(src, x, y))]];
  const step = (view.right - view.left) / 260;
  let len = 0;
  for (let i = 0; i < 700 && len < maxLen; i++) {
    // midpoint step along the unit field direction
    let [fx, fy] = field(src, x, y);
    let f = Math.hypot(fx, fy);
    if (!(f > 0)) break;
    const mx = x + (dir * step * fx) / f / 2,
      my = y + (dir * step * fy) / f / 2;
    [fx, fy] = field(src, mx, my);
    f = Math.hypot(fx, fy);
    if (!(f > 0)) break;
    x += (dir * step * fx) / f;
    y += (dir * step * fy) / f;
    len += step;
    pts.push([x, y, f]);
    if (x < view.left || x > view.right || y < view.bottom || y > view.top)
      break;
    if (stopNear(x, y)) break;
  }
  // always listed the way the field points
  return dir < 0 ? pts.reverse() : pts;
}
function strokeLine(m, pts, color, width, arrow) {
  if (pts.length < 2) return;
  octx.strokeStyle = color;
  octx.lineWidth = width;
  octx.beginPath();
  pts.forEach(([x, y], i) => {
    const [a, b] = m.px(x, y);
    i ? octx.lineTo(a, b) : octx.moveTo(a, b);
  });
  octx.stroke();
  if (arrow && pts.length > 8) {
    const i = Math.floor(pts.length / 2);
    const [a, b] = m.px(...pts[i]);
    const [c, d] = m.px(...pts[i + 1]);
    const ang = Math.atan2(d - b, c - a);
    octx.fillStyle = color;
    octx.beginPath();
    octx.moveTo(a + 6 * Math.cos(ang), b + 6 * Math.sin(ang));
    octx.lineTo(a - 4 * Math.cos(ang - 0.6), b - 4 * Math.sin(ang - 0.6));
    octx.lineTo(a - 4 * Math.cos(ang + 0.6), b - 4 * Math.sin(ang + 0.6));
    octx.fill();
  }
}
/**
 * The field close to the magnets, dense and compact (Rafael, 2026-12-21). A
 * dipole's line is widest where it crosses the plane through the magnet's
 * middle, so starting there, at evenly spaced distances up to `reach`, picks
 * exactly the loops that stay near. They are still exact lines of the total field.
 */
function drawNearField(m, reach = 0.8, perSide = 9) {
  const src = fieldSources();
  const step = 0.025;
  octx.strokeStyle = "rgba(44,90,160,0.6)";
  octx.fillStyle = "rgba(44,90,160,0.8)";
  octx.lineWidth = 1;
  octx.beginPath();
  const heads = [],
    glide = [];
  for (const d of src.dip) {
    const M = Math.hypot(...d.m) || 1,
      n = [-d.m[1] / M, d.m[0] / M];
    for (const side of [-1, 1])
      for (let k = 0; k < perSide; k++) {
        const s = side * (0.21 + ((reach - 0.21) * k) / (perSide - 1));
        for (const dir of [-1, 1]) {
          let x = d.r[0] + s * n[0],
            y = d.r[1] + s * n[1];
          const line = [[x, y, Math.hypot(...Bfield(src, x, y))]];
          let head = null,
            near = true;
          for (let i = 0; i < 160; i++) {
            let [fx, fy] = Bfield(src, x, y);
            let f = Math.hypot(fx, fy) || 1;
            [fx, fy] = Bfield(
              src,
              x + (dir * step * fx) / f / 2,
              y + (dir * step * fy) / f / 2
            );
            f = Math.hypot(fx, fy) || 1;
            x += (dir * step * fx) / f;
            y += (dir * step * fy) / f;
            line.push([x, y, f]);
            if (i === 0 && dir === 1 && k % 2)
              head = [x, y, Math.atan2(-fy, fx)];
            let far = Infinity;
            for (const o of src.dip)
              far = Math.min(far, Math.hypot(x - o.r[0], y - o.r[1]));
            // the two magnets together can send a line far off: leave it out
            if (far > reach * 1.15) near = false;
            if (far < 0.1 || !near) break;
          }
          if (!near) continue;
          const px = [];
          for (let i = 0; i < line.length; i++)
            if (i % 3 === 0 || i === line.length - 1) {
              const [a, b] = m.px(line[i][0], line[i][1]);
              px.push([a, b, line[i][2]]);
            }
          px.forEach(([a, b], i) => octx[i ? "lineTo" : "moveTo"](a, b));
          if (k % 4 === 2) glide.push(dir < 0 ? px.reverse() : px);
          if (head) heads.push(head);
        }
      }
  }
  octx.stroke();
  for (const [x, y, a] of heads) {
    const [X, Y] = m.px(x, y);
    octx.beginPath();
    octx.moveTo(X + 4 * Math.cos(a), Y + 4 * Math.sin(a));
    octx.lineTo(X - 4 * Math.cos(a - 0.5), Y - 4 * Math.sin(a - 0.5));
    octx.lineTo(X - 4 * Math.cos(a + 0.5), Y - 4 * Math.sin(a + 0.5));
    octx.fill();
  }
  flowDots(octx, glide, B_BLUE, 1.3, 26);
}
/** every field on the board that is a total over all its sources */
function drawFields(m) {
  const src = fieldSources(),
    board = Rig.fieldNear(src);
  const view = m.M;
  const px = (L) => L.map(([x, y, f]) => [...m.px(x, y), f]);
  // E of the charges and the plates together
  if (layers.E && (src.chg.length || src.unifE.length)) {
    const near = (x, y) =>
      src.chg.some((c) => Math.hypot(x - c.r[0], y - c.r[1]) < 0.1);
    const lines = [];
    const most = Math.max(1e-30, ...src.chg.map((c) => Math.abs(c.q)));
    for (const c of src.chg) {
      // lines in proportion to the charge, as Gauss's law has them
      const n = Math.max(4, Math.round((14 * Math.abs(c.q)) / most));
      for (let k = 0; k < n; k++) {
        const a = (2 * Math.PI * (k + 0.5)) / n;
        lines.push(
          traceLine(
            Efield,
            src,
            c.r[0] + 0.14 * Math.cos(a),
            c.r[1] + 0.14 * Math.sin(a),
            Math.sign(c.q) || 1,
            view,
            near,
            30
          )
        );
      }
    }
    // from the + plate to the other one, bent by any charge on the way
    for (const u of src.unifE) {
      const vertical = Math.abs(u.Ey) >= Math.abs(u.Ex);
      const out = (x, y) =>
        near(x, y) || x < u.x0 || x > u.x1 || y < u.y0 || y > u.y1;
      for (let k = 0; k < 9; k++) {
        const s = (k + 0.5) / 9,
          e = 1e-3;
        const [x, y] = vertical
          ? [u.x0 + s * (u.x1 - u.x0), u.Ey >= 0 ? u.y0 + e : u.y1 - e]
          : [u.Ex >= 0 ? u.x0 + e : u.x1 - e, u.y0 + s * (u.y1 - u.y0)];
        lines.push(traceLine(Efield, src, x, y, 1, view, out, 30));
      }
    }
    for (const L of lines) strokeLine(m, L, `rgba(${E_RED},0.5)`, 1, true);
    flowDots(octx, lines.map(px), E_RED);
  }
  // B of every magnet together
  if (layers.B && src.dip.length && !board) {
    const near = (x, y) =>
      src.dip.some(
        (d) => Math.hypot(x - d.r[0], y - d.r[1]) < (d.R ?? 0.06) * 0.98
      );
    const lines = [],
      most = Math.max(...src.dip.map((d) => Math.hypot(...d.m)));
    for (const d of src.dip.filter((d) => Math.hypot(...d.m) > most / 100))
      for (let k = 0; k < 12; k++) {
        const a = (2 * Math.PI * k) / 12;
        lines.push(
          traceLine(
            Bfield,
            src,
            d.r[0] + (d.R ?? 0.1) * Math.cos(a),
            d.r[1] + (d.R ?? 0.1) * Math.sin(a),
            1,
            view,
            near,
            6
          )
        );
      }
    for (const L of lines) strokeLine(m, L, `rgba(${B_BLUE},0.5)`, 1, true);
    flowDots(octx, lines.map(px), B_BLUE);
  }
  if (!layers.B) return;
  // uniform B: dots (out of the page) or crosses (into it)
  for (const u of src.unifB) {
    const out = u.Bz >= 0;
    octx.strokeStyle = "rgba(44,90,160,0.7)";
    octx.fillStyle = "rgba(44,90,160,0.7)";
    octx.lineWidth = 1.2;
    const nx = 7,
      ny = 7;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const [a, b] = m.px(
          u.x0 + ((i + 0.5) * (u.x1 - u.x0)) / nx,
          u.y0 + ((j + 0.5) * (u.y1 - u.y0)) / ny
        );
        octx.beginPath();
        octx.arc(a, b, 5, 0, 2 * Math.PI);
        octx.stroke();
        if (out) {
          octx.beginPath();
          octx.arc(a, b, 1.6, 0, 2 * Math.PI);
          octx.fill();
        } else {
          octx.beginPath();
          octx.moveTo(a - 3.5, b - 3.5);
          octx.lineTo(a + 3.5, b + 3.5);
          octx.moveTo(a + 3.5, b - 3.5);
          octx.lineTo(a - 3.5, b + 3.5);
          octx.stroke();
        }
      }
  }
}

// ---------------------------------------------------------------- water
// FLIP (docs/mockups/flip-bench/flip.js) in each tank's own frame, which
// turns and accelerates with its cart: every particle feels
// g − a_C − α×ρ − ω×(ω×ρ) − 2ω×v, and the bobs in the tank are moving
// obstacles. One-way: the bobs' water forces are still the lumped
// buoyancy, added-mass and drag terms in 𝓛 and D, which keep the energy
// bookkeeping exact; the particles show the flow those bobs stir up.
const tanks = new Map();
let tankWorker = null,
  tankTries = 0;
/** every tank there is: a cart with water in it, or a sliding tank */
function tankBox(p) {
  const { wx0, wx1, wy0, wy1, bw, bh, level } = p.props;
  if (p.type === "cart" && wx1 > wx0)
    return { x0: wx0, y0: wy0, w: wx1 - wx0, h: wy1 - wy0, open: 0.45 };
  if (p.type === "slider" && level !== undefined)
    return {
      x0: -bw + 0.1,
      y0: -bh + 0.1,
      w: 2 * bw - 0.2,
      h: level + bh - 0.1,
      open: bh - level + 0.35,
    };
  return null;
}

/** the water moves by the sheet's clock, whether it is drawn or not */
function tankSteps(dtSim) {
  const ids = new Set();
  for (const p of parts) {
    const box = tankBox(p);
    if (!box) continue;
    ids.add(p.id);
    const key = [p.id, box.x0, box.y0, box.w, box.h].join(":");
    let T = tanks.get(p.id);
    if (!T || T.key !== key)
      tanks.set(p.id, (T = { key, dt: 0, busy: false, gen: Math.random() }));
    const chi = chiOf(p.id),
      c = Math.cos(chi),
      s = Math.sin(chi);
    T.dt += dtSim;
    // more than two of its frames behind: everything waits a little
    if (T.dt > 0.11 && T.pos) Pace.late(T.dt - 0.11);
    if (!T.busy && (T.dt > 0 || !T.pos)) {
      if (!tankWorker) {
        tankWorker = new Worker(`tank-worker.js?${Date.now()}`);
        tankWorker.onmessage = ({ data }) => {
          const t2 = tanks.get(data.id);
          if (!t2 || t2.gen !== data.gen) return;
          t2.n0 ??= data.pos.length / 2;
          Object.assign(t2, { pos: data.pos, r: data.r, busy: false });
          const own = byId(data.id);
          if (own?.water && data.spill.length)
            (own.water.spill ??= []).push(...data.spill);
        };
        tankWorker.onerror = (e) => {
          console.warn("water:", e.message);
          // a file that failed to load once: start over, a few times at most
          if (tankTries++ > 3) return;
          tankWorker.terminate();
          tankWorker = null;
          tanks.clear();
        };
      }
      // the mean acceleration since the water last moved: exactly the
      // velocity the tank gained, over the time it took
      const velOf = (id) => kinematics(id).v.map((f) => f(q, w, Z, P.p));
      const v = velOf(p.id),
        om = (sys.frameAngle.get(p.id) ?? []).reduce((a, i) => a + w[i], 0);
      // time it could not do yet stays in T.dt
      const all = T.dt,
        dt = Math.min(all, 1 / 20);
      const ok = T.v && dt > 0;
      const a = ok ? [(v[0] - T.v[0]) / all, (v[1] - T.v[1]) / all] : [0, 0];
      const al = ok ? (om - T.om) / all : 0;
      // the speed the water has caught up with: the rest of the gain waits with the rest of the time
      if (ok)
        Object.assign(T, {
          v: [T.v[0] + a[0] * dt, T.v[1] + a[1] * dt],
          om: T.om + al * dt,
        });
      else Object.assign(T, { v, om });
      const lim = (x, L) => Math.max(-L, Math.min(L, x));
      const gx = lim(-a[0], 60),
        gy = lim(-g - a[1], 60);
      // how hard the water presses down in the tank: what drives a leak
      T.pull = s * gx - c * gy;
      const W = waterOf(p);
      const C = posOf(p.id);
      const obstacles = [];
      for (const b of parts) {
        if (!isBob(b)) continue;
        const [lx, ly] = toLocal(p.id, ...posOf(b.id));
        const x = lx - box.x0,
          y = ly - box.y0;
        if (x < 0 || x > box.w || y < 0 || y > box.h + box.open) continue;
        const bv = velOf(b.id),
          r = posOf(b.id);
        // its velocity as seen from the turning tank
        const ux = bv[0] - v[0] + om * (r[1] - C[1]),
          uy = bv[1] - v[1] - om * (r[0] - C[0]);
        obstacles.push({
          x,
          y,
          r: 0.1 + 0.05 * Math.sqrt(b.props.m),
          vx: c * ux + s * uy,
          vy: -s * ux + c * uy,
        });
      }
      tankWorker.postMessage({
        id: p.id,
        key,
        gen: T.gen,
        want: T.n0 && Math.round((T.n0 * W.left) / W.full),
        rim: box.h + box.open - 0.35,
        w: box.w,
        h: box.h,
        open: box.open,
        dt,
        frame: {
          gx: c * gx + s * gy,
          gy: -s * gx + c * gy,
          om: lim(om, 20),
          al: lim(al, 200),
          ox: box.x0,
          oy: box.y0,
        },
        obstacles,
      });
      T.dt -= dt;
      T.busy = true;
    }
  }
  // tanks that are gone: their water goes too
  for (const id of tanks.keys())
    if (!ids.has(id)) {
      tanks.delete(id);
      tankWorker?.postMessage({ drop: id });
    }
}
function drawWater(m, only) {
  for (const p of only ? [only] : parts) {
    const box = tankBox(p),
      T = box && tanks.get(p.id);
    if (!T?.pos || (!only && Rig.owns(p))) continue;
    const chi = chiOf(p.id);
    // painted once per water step in the tank's own frame, then laid where the
    // tank is now: a path of 3000 squares a frame cost the GPU dropped frames
    const C = posOf(p.id),
      pic = waterPicture(T, m.scale, box);
    const [X0, Y0] = m.px(C[0], C[1]),
      S = m.scale;
    octx.save();
    octx.translate(X0, Y0);
    octx.rotate(-chi);
    octx.drawImage(
      pic.canvas,
      S * (box.x0 - pic.side),
      -S * (box.y0 + pic.h),
      S * pic.w,
      S * (pic.h + pic.pad)
    );
    octx.restore();
  }
}
/** the water's particles as one flat tint, `k` picture points per metre */
function waterPicture(T, scale, box) {
  const k = scale * Math.min(2, window.devicePixelRatio || 1);
  if (T.pic?.of === T.pos && T.pic.k === k) return T.pic;
  const pad = 0.1;
  let top = box.h;
  for (let i = 1; i < T.pos.length; i += 2) if (T.pos[i] > top) top = T.pos[i];
  const h = top + pad,
    w = box.w + 2 * pad,
    nx = Math.max(1, Math.ceil(w * k)),
    ny = Math.max(1, Math.ceil((h + pad) * k));
  let canvas = T.pic?.canvas;
  if (!canvas) canvas = document.createElement("canvas");
  let img = T.pic?.img;
  if (canvas.width !== nx || canvas.height !== ny) {
    canvas.width = nx;
    canvas.height = ny;
    img = null;
  }
  const g = canvas.getContext("2d");
  if (img) new Uint32Array(img.data.buffer).fill(0);
  else img = g.createImageData(nx, ny);
  const px = new Uint32Array(img.data.buffer),
    // rgba(120, 170, 215, 0.5), little-endian
    tint = (128 << 24) | (215 << 16) | (170 << 8) | 120,
    r = Math.max(1, T.r * scale * 1.15) * (k / scale);
  for (let i = 0; i < T.pos.length; i += 2) {
    const cx = (T.pos[i] + pad) * k,
      cy = (h - T.pos[i + 1]) * k,
      a = Math.max(0, Math.round(cx - r)),
      b = Math.min(nx, Math.round(cx + r)),
      d = Math.min(ny, Math.round(cy + r));
    for (let y = Math.max(0, Math.round(cy - r)); y < d; y++)
      px.fill(tint, y * nx + a, y * nx + b);
  }
  g.putImageData(img, 0, 0);
  return (T.pic = {
    canvas,
    img,
    k,
    of: T.pos,
    w: nx / k,
    h,
    side: pad,
    pad: ny / k - h,
  });
}

// ---------------------------------------------------------------- current
const currentPhase = new Map();
/** the fields of every drawn motor and its circuit (rig.js paints those on a sliding mass) */
function drawMotorFields(m) {
  for (const p of parts) {
    if (p.type !== "motor" || Rig.owns(p)) continue;
    const host = byId(p.parent);
    if (!host) continue;
    const i = w[coordIndex(p.id, "Q")],
      Q = q[coordIndex(p.id, "Q")];
    const { ox, oy, Lm, K, Cm } = p.props;
    const at = (x, y) => m.px(...local(host.id, ox + x, oy + y));
    const k = 0.0046, // metres to one of the exam drawing's pixels
      u = (n) => n * k * m.scale;
    const al = motorTurn(p, host),
      P = (x, y) => at(k * x, -k * y);
    // pole pieces, then the field, then the coil it comes from
    for (const s of [-1, 1]) {
      octx.beginPath();
      [
        [119, -61],
        [79, -61],
        [97, -34],
        [105, 0],
        [97, 36],
        [79, 62],
        [119, 62],
      ].forEach(([x, y], j) => octx[j ? "lineTo" : "moveTo"](...P(s * x, y)));
      octx.closePath();
      octx.fillStyle = "#c9c9c9";
      octx.strokeStyle = "#1a1a1a";
      octx.lineWidth = 1;
      octx.fill();
      octx.stroke();
    }
    {
      drawMotorField(octx, P, u, { al, i, Lm, K, lift: 0 });
      drawInductorField(octx, at(0, 1), at(0.3, 1), i, 0.5 * (K / Lm) || 1);
      if (Cm)
        drawCapacitorField(
          octx,
          (x, y) => at(0.55 + y * 0.0092, 0.76 - x * 0.008),
          0.008 * m.scale,
          Q,
          Cm * 5
        );
    }
    const ca = Math.cos(al),
      sa = Math.sin(al),
      A = (x, y) => P(x * ca + y * sa, -x * sa + y * ca);
    octx.strokeStyle = "#b7600f";
    octx.lineWidth = 1.4;
    octx.beginPath();
    for (const x0 of [-38, 38])
      for (let j = 0; j <= 60; j++)
        octx[j ? "lineTo" : "moveTo"](
          ...A(x0 + 7 * Math.sin((j / 60) * 12 * Math.PI), -30 + j)
        );
    for (const y of [-30, 30]) {
      octx.moveTo(...A(-38, y));
      octx.lineTo(...A(38, y));
    }
    octx.stroke();
  }
}
/** has this motor a rotor of its own, or is it geared straight to the wheels? */
const turnsAlone = (p) => p.props.mr > 0 && p.props.rr > 0;
/** how far a motor's rotor has turned from its housing, counterclockwise */
function motorTurn(p, host) {
  if (turnsAlone(p)) return q[coordIndex(p.id, "al")];
  const x = q[sys.coords.findIndex((cc) => cc.part === host.id)];
  return host.props.Rb
    ? -x * (host.props.Rb / host.props.rw)
    : -x / p.props.rho;
}
function drawCurrent(m, dtSim) {
  for (const p of parts) {
    if (p.type !== "motor" || Rig.owns(p)) continue;
    const host = byId(p.parent);
    if (!host) continue;
    const i = coordIndex(p.id, "Q");
    const I = w[i];
    const ph = (currentPhase.get(p.id) ?? 0) + I * dtSim * 0.8;
    currentPhase.set(p.id, ph);
    // dots running round the drawn loop, faster for more current
    const loop = [
      [-0.55, 0.5],
      [-0.55, 1.0],
      [0.55, 1.0],
      [0.55, 0.5],
    ];
    const lens = loop
      .slice(1)
      .map((pt, k) => Math.hypot(pt[0] - loop[k][0], pt[1] - loop[k][1]));
    const total = lens.reduce((a, b) => a + b, 0);
    octx.fillStyle = "rgba(214,137,16,0.95)";
    for (let k = 0; k < 9; k++) {
      let d = ((((ph * 0.6 + k / 9) % 1) + 1) % 1) * total;
      let seg = 0;
      while (seg < lens.length - 1 && d > lens[seg]) d -= lens[seg++];
      const a = loop[seg],
        b = loop[seg + 1];
      const t = d / lens[seg];
      const L = local(
        host.id,
        p.props.ox + a[0] + (b[0] - a[0]) * t,
        p.props.oy + a[1] + (b[1] - a[1]) * t
      );
      const [x, y] = m.px(...L);
      octx.beginPath();
      octx.arc(x, y, 2.4, 0, 2 * Math.PI);
      octx.fill();
    }
    if (!layers.labels) continue;
    const [x, y] = m.px(...local(host.id, p.props.ox + 0.9, p.props.oy + 1.05));
    octx.fillStyle = "#8a5a00";
    octx.font = "11px system-ui";
    octx.fillText(`i = ${I.toFixed(2)} A`, x, y);
  }
}
