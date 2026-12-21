/*
 * The mechanics builder's drawn layers beyond Desmos's rows: field lines,
 * live water, current in the circuits, free-body arrows and the isolated
 * "ghost" run. Desmos still draws every part; these layers sit on a canvas
 * over the same graph paper, mapped through the calculator's own bounds,
 * because hundreds of moving particles and streamlines as Desmos rows would
 * cost far more than the physics (a frame of rows took 21 ms on 2026-12-21).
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
      const L = (f) => `\\left[${R.arcs.map(f).map(fmt).join(",")}\\right]`;
      // the rope lies on the rim, so it is drawn just outside it
      const X = L((a) => a.cx),
        Y = L((a) => a.cy),
        RR = L((a) => a.r + 0.025);
      const A0 = L((a) => a.a0),
        A1 = L((a) => a.a1);
      b.ex.push({
        id: `mb-ropeA-${p.id}`,
        latex: `\\left(${X}+${RR}\\cos\\left(${A0}+t\\left(${A1}-${A0}\\right)\\right),${Y}+${RR}\\sin\\left(${A0}+t\\left(${A1}-${A0}\\right)\\right)\\right)`,
        parametricDomain: { min: "0", max: "1" },
        ...style,
      });
    } else b.ex.push({ id: `mb-ropeA-${p.id}`, latex: "", hidden: true });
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
    const s = q[coordIndex(p.id, "s")];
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
    const a = -s / R;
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
    b.ex.push(poly(`mb-rope-${p.id}`, arc, { lineWidth: 1.6 }));
    for (const [slot, m, sx] of [
      ["a", p.props.m1, -1],
      ["b", p.props.m2, 1],
    ]) {
      const c = posOf(`${p.id}:${slot}`);
      const h = 0.22 + 0.12 * Math.sqrt(m);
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
const layers = { fields: true, water: true, current: true, forces: true };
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
          `<label class="inline"><input type="checkbox" data-layer="${k}" ${layers[k] ? "checked" : ""}/> ${k === "forces" ? "free-body arrows" : k === "current" ? "current" : k}</label>`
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

function drawOverlay(dtSim) {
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
  const m = mapper();
  // Desmos paints its rows a frame after they are set, so the overlay
  // shows the previous frame's state too, or it runs ahead of the parts
  const qNow = Float64Array.from(q),
    wNow = Float64Array.from(w);
  if (lagged && lagged.q.length === q.length) {
    q.set(lagged.q);
    w.set(lagged.w);
  }
  try {
    sampleFlow(dtSim);
    if (layers.water) drawWater(m, dtSim);
    if (layers.fields) drawFields(m);
    if (layers.current) drawCurrent(m, dtSim);
    if (layers.forces) drawForces(m);
    drawGhost(m, dtSim);
  } catch (e) {
    console.warn("overlay:", e);
  } finally {
    q.set(qNow);
    w.set(wNow);
    lagged = { q: qNow, w: wNow };
  }
}
let lagged = null;

// ---------------------------------------------------------------- fields
function fieldSources() {
  const dip = [],
    chg = [],
    unifE = [],
    unifB = [];
  for (const o of sys.opaque)
    if (o.kind === "dipole") {
      const chi = o.angle >= 0 ? q[o.angle] : 0;
      for (const [id, mu] of [
        [o.a, o.mu[0]],
        [o.b, o.mu[1]],
      ]) {
        const r = posOf(id);
        if (r) dip.push({ r, m: [mu * Math.cos(chi), mu * Math.sin(chi)] });
      }
    }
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
  const pts = [[x, y]];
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
    pts.push([x, y]);
    if (x < view.left || x > view.right || y < view.bottom || y > view.top)
      break;
    if (stopNear(x, y)) break;
  }
  return pts;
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
function drawFields(m) {
  const src = fieldSources();
  const view = m.M;
  // E: from each charge (both ways, so a lone negative charge has lines too)
  if (src.chg.length || src.unifE.length) {
    const near = (x, y) =>
      src.chg.some((c) => Math.hypot(x - c.r[0], y - c.r[1]) < 0.1);
    for (const c of src.chg)
      for (let k = 0; k < 14; k++) {
        const a = (2 * Math.PI * k) / 14;
        const sx = c.r[0] + 0.14 * Math.cos(a),
          sy = c.r[1] + 0.14 * Math.sin(a);
        strokeLine(
          m,
          traceLine(Efield, src, sx, sy, Math.sign(c.q) || 1, view, near, 30),
          "rgba(192,57,43,0.55)",
          1,
          true
        );
      }
    for (const u of src.unifE) {
      // straight lines between the plates, from the + plate
      const vertical = Math.abs(u.Ey) >= Math.abs(u.Ex);
      for (let k = 0; k < 7; k++) {
        const t = (k + 0.5) / 7;
        const start = vertical
          ? [u.x0 + t * (u.x1 - u.x0), u.Ey >= 0 ? u.y0 : u.y1]
          : [u.Ex >= 0 ? u.x0 : u.x1, u.y0 + t * (u.y1 - u.y0)];
        const end = vertical
          ? [start[0], u.Ey >= 0 ? u.y1 : u.y0]
          : [u.Ex >= 0 ? u.x1 : u.x0, start[1]];
        const pts = [];
        for (let i = 0; i <= 20; i++)
          pts.push([
            start[0] + ((end[0] - start[0]) * i) / 20,
            start[1] + ((end[1] - start[1]) * i) / 20,
          ]);
        strokeLine(m, pts, "rgba(192,57,43,0.45)", 1, true);
      }
    }
  }
  // B: dipole lines, seeded round each magnet and traced both ways
  if (src.dip.length) {
    const near = (x, y) =>
      src.dip.some((d) => Math.hypot(x - d.r[0], y - d.r[1]) < 0.06);
    for (const d of src.dip)
      for (let k = 0; k < 12; k++) {
        const a = (2 * Math.PI * k) / 12;
        const sx = d.r[0] + 0.1 * Math.cos(a),
          sy = d.r[1] + 0.1 * Math.sin(a);
        strokeLine(
          m,
          traceLine(Bfield, src, sx, sy, 1, view, near, 6),
          "rgba(44,90,160,0.5)",
          1,
          true
        );
      }
  }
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
class TankFluid extends FlipFluid {
  updateSolids() {
    this.s.set(this.wallS);
    const { h, fNumX, fNumY } = this;
    const n = fNumY;
    for (const o of this.obstacles ?? []) {
      const reach = o.r + h;
      const i0 = Math.max(1, Math.floor((o.x - reach) / h)),
        i1 = Math.min(fNumX - 2, Math.ceil((o.x + reach) / h));
      const j0 = Math.max(1, Math.floor((o.y - reach) / h)),
        j1 = Math.min(fNumY - 2, Math.ceil((o.y + reach) / h));
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const dx = (i + 0.5) * h - o.x,
            dy = (j + 0.5) * h - o.y;
          if (dx * dx + dy * dy < o.r * o.r) {
            const c = i * n + j;
            this.s[c] = 0;
            this.u[c] = o.vx;
            this.u[c + n] = o.vx;
            this.v[c] = o.vy;
            this.v[c + 1] = o.vy;
          }
        }
    }
  }
  handleParticleCollisions() {
    const list = this.obstacles ?? [];
    if (!list.length) {
      this.obstacle.active = false;
      return super.handleParticleCollisions();
    }
    for (const o of list) {
      this.obstacle = { ...o, active: true };
      super.handleParticleCollisions();
    }
  }
  integrateParticles(dt, gx, gy, move = true) {
    const { pos, vel } = this;
    const F = this.frame;
    let max2 = 0;
    for (let i = 0; i < this.numParticles; i++) {
      const rx = pos[2 * i] + F.ox,
        ry = pos[2 * i + 1] + F.oy;
      const vx = vel[2 * i],
        vy = vel[2 * i + 1];
      const ax = F.gx + F.al * ry + F.om * F.om * rx + 2 * F.om * vy;
      const ay = F.gy - F.al * rx + F.om * F.om * ry - 2 * F.om * vx;
      vel[2 * i] += dt * ax;
      vel[2 * i + 1] += dt * ay;
      if (move) {
        pos[2 * i] += vel[2 * i] * dt;
        pos[2 * i + 1] += vel[2 * i + 1] * dt;
      }
      const s2 = vel[2 * i] ** 2 + vel[2 * i + 1] ** 2;
      if (s2 > max2) max2 = s2;
    }
    this.maxSpeed = Math.sqrt(max2);
  }
}

function tankFor(p) {
  const { wx0, wx1, wy0, wy1 } = p.props;
  const key = `${p.id}:${wx0}:${wx1}:${wy0}:${wy1}`;
  let T = tanks.get(p.id);
  if (T && T.key === key) return T;
  const h = Math.max(0.045, (wx1 - wx0) / 46);
  const width = wx1 - wx0 + 2 * h,
    height = wy1 - wy0 + 0.45 + 2 * h;
  const fl = new TankFluid({ width, height, h, maxParticles: 9000 });
  fl.obstacles = [];
  fl.fill(h, h, width - h, wy1 - wy0 + h);
  T = { key, fl, h, prev: null };
  tanks.set(p.id, T);
  return T;
}

function drawWater(m, dtSim) {
  for (const p of parts) {
    if (p.type !== "cart" || !(p.props.wx1 > p.props.wx0)) continue;
    const T = tankFor(p);
    const { fl, h } = T;
    const C = posOf(p.id),
      chi = chiOf(p.id);
    const { wx0, wy0 } = p.props;
    const ox = wx0 - h,
      oy = wy0 - h; // FLIP origin in the cart's frame
    if (dtSim > 0) {
      const now = { C, chi, t: performance.now() };
      const prev = T.prev;
      T.prev = {
        ...now,
        v: prev
          ? [(C[0] - prev.C[0]) / dtSim, (C[1] - prev.C[1]) / dtSim]
          : [0, 0],
        om: prev ? (chi - prev.chi) / dtSim : 0,
      };
      const v = T.prev.v,
        om = T.prev.om;
      const a = prev?.v
        ? [(v[0] - prev.v[0]) / dtSim, (v[1] - prev.v[1]) / dtSim]
        : [0, 0];
      const al = prev?.om !== undefined ? (om - prev.om) / dtSim : 0;
      // into the cart's frame: g − a_C, rotated by −χ
      const c = Math.cos(chi),
        s = Math.sin(chi);
      const wxv = -a[0],
        wyv = -g - a[1];
      fl.frame = {
        gx: c * wxv + s * wyv,
        gy: -s * wxv + c * wyv,
        om: Math.max(-20, Math.min(20, om)),
        al: Math.max(-200, Math.min(200, al)),
        ox,
        oy,
      };
      // the bobs in this tank, as moving obstacles in the tank's frame
      fl.obstacles = [];
      for (const b of parts) {
        if (!isBob(b)) continue;
        const bp = posOf(b.id);
        const [lx, ly] = toLocal(p.id, bp[0], bp[1]);
        const X = lx - ox,
          Y = ly - oy;
        if (X < 0 || X > fl.width || Y < 0 || Y > fl.height) continue;
        const key = `bob:${b.id}`;
        const last = T[key];
        T[key] = [X, Y];
        const r = 0.1 + 0.05 * Math.sqrt(b.props.m);
        fl.obstacles.push({
          x: X,
          y: Y,
          r,
          vx: last ? (X - last[0]) / dtSim : 0,
          vy: last ? (Y - last[1]) / dtSim : 0,
        });
      }
      fl.advance(Math.min(dtSim, 1 / 30), {
        transfer: "apic",
        pressureIters: 40,
        cfl: 1,
        maxDt: 1 / 120,
        maxSteps: 6,
      });
    }
    // draw the particles where the tank is now
    const c = Math.cos(chi),
      s = Math.sin(chi);
    octx.fillStyle = "rgba(70,130,190,0.28)";
    const rpx = Math.max(1, fl.r * m.scale * 0.9);
    for (let i = 0; i < fl.numParticles; i++) {
      const lx = fl.pos[2 * i] + ox,
        ly = fl.pos[2 * i + 1] + oy;
      const [a, b] = m.px(C[0] + c * lx - s * ly, C[1] + s * lx + c * ly);
      octx.fillRect(a - rpx, b - rpx, 2 * rpx, 2 * rpx);
    }
  }
}

// ---------------------------------------------------------------- current
const currentPhase = new Map();
function drawCurrent(m, dtSim) {
  for (const p of parts) {
    if (p.type !== "motor") continue;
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
    const [x, y] = m.px(...local(host.id, p.props.ox + 0.9, p.props.oy + 1.05));
    octx.fillStyle = "#8a5a00";
    octx.font = "11px system-ui";
    octx.fillText(`i = ${I.toFixed(2)} A`, x, y);
  }
}
