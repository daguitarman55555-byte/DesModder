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
  try {
    paintRows(m, liveRows);
    sampleFlow(dtSim);
    const board = parts.filter((p) => p.type === "cart" && p.look === "exam");
    for (const p of board) drawExam(m, p, dtSim);
    if (layers.water) drawWater(m, dtSim);
    // the exam draws its own field lines, under its magnets
    if (layers.fields && !board.length) drawFields(m);
    drawMotorFields(m);
    if (layers.current) drawCurrent(m, dtSim);
    if (layers.forces) drawForces(m);
    drawGhost(m, dtSim);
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
      if (e.label) {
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
  for (const o of sys.opaque)
    if (o.kind === "dipole") {
      for (const [id, mu, ang] of [
        [o.a, o.mu[0], o.angA],
        [o.b, o.mu[1], o.angB],
      ]) {
        const chi = ang.reduce((s, i) => s + q[i], 0);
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
  const heads = [];
  for (const d of src.dip) {
    const M = Math.hypot(...d.m) || 1,
      n = [-d.m[1] / M, d.m[0] / M];
    for (const side of [-1, 1])
      for (let k = 0; k < perSide; k++) {
        const s = side * (0.21 + ((reach - 0.21) * k) / (perSide - 1));
        for (const dir of [-1, 1]) {
          let x = d.r[0] + s * n[0],
            y = d.r[1] + s * n[1];
          const line = [[x, y]];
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
            line.push([x, y]);
            if (i === 0 && dir === 1 && k % 2)
              head = [x, y, Math.atan2(-fy, fx)];
            const far = Math.min(
              ...src.dip.map((o) => Math.hypot(x - o.r[0], y - o.r[1]))
            );
            // the two magnets together can send a line far off: leave it out
            if (far > reach * 1.15) near = false;
            if (far < 0.1 || !near) break;
          }
          if (!near) continue;
          line.forEach((p, i) => octx[i ? "lineTo" : "moveTo"](...m.px(...p)));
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
let tankWorker = null;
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

function drawWater(m, dtSim, only) {
  for (const p of only ? [only] : parts) {
    if (!only && p.look === "exam") continue;
    const box = tankBox(p);
    if (!box) continue;
    const key = [p.id, box.x0, box.y0, box.w, box.h].join(":");
    let T = tanks.get(p.id);
    if (!T || T.key !== key) tanks.set(p.id, (T = { key, dt: 0, busy: false }));
    const chi = chiOf(p.id),
      c = Math.cos(chi),
      s = Math.sin(chi);
    T.dt += dtSim;
    if (!T.busy && (T.dt > 0 || !T.pos)) {
      if (!tankWorker) {
        tankWorker = new Worker(`tank-worker.js?${Date.now()}`);
        tankWorker.onmessage = ({ data }) => {
          const t2 = tanks.get(data.id);
          if (!t2 || t2.key !== data.key) return;
          Object.assign(t2, { pos: data.pos, r: data.r, busy: false });
        };
        tankWorker.onerror = (e) => console.warn("water:", e.message);
      }
      // the mean acceleration since the water last moved: exactly the
      // velocity the tank gained, over the time it took
      const velOf = (id) => kinematics(id).v.map((f) => f(q, w, Z, P.p));
      const v = velOf(p.id),
        om = (sys.frameAngle.get(p.id) ?? []).reduce((a, i) => a + w[i], 0);
      const dt = T.dt;
      const ok = T.v && dt > 0;
      const a = ok ? [(v[0] - T.v[0]) / dt, (v[1] - T.v[1]) / dt] : [0, 0];
      const al = ok ? (om - T.om) / dt : 0;
      Object.assign(T, { v, om });
      const lim = (x, L) => Math.max(-L, Math.min(L, x));
      const gx = lim(-a[0], 60),
        gy = lim(-g - a[1], 60);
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
        w: box.w,
        h: box.h,
        open: box.open,
        dt: Math.min(dt, 1 / 20),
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
      T.dt = 0;
      T.busy = true;
    }
    if (!T.pos) continue;
    // draw the particles where the tank is now, in one path
    const C = posOf(p.id);
    octx.fillStyle = "rgba(120,170,215,0.5)";
    const rpx = Math.max(1, T.r * m.scale * 1.15);
    const [X0, Y0] = m.px(C[0], C[1]),
      S = m.scale;
    octx.beginPath();
    for (let i = 0; i < T.pos.length; i += 2) {
      const lx = T.pos[i] + box.x0,
        ly = T.pos[i + 1] + box.y0;
      octx.rect(
        X0 + S * (c * lx - s * ly) - rpx,
        Y0 - S * (s * lx + c * ly) - rpx,
        2 * rpx,
        2 * rpx
      );
    }
    octx.fill();
  }
}

// ---------------------------------------------------------------- current
const currentPhase = new Map();
/** the fields of every drawn motor and its circuit (the exam draws its own) */
function drawMotorFields(m) {
  for (const p of parts) {
    if (p.type !== "motor" || p.look === "exam") continue;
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
    if (layers.fields) {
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
/** how far a motor's rotor has turned from its housing, counterclockwise */
function motorTurn(p, host) {
  if (p.props.Im) return q[coordIndex(p.id, "al")];
  const x = q[sys.coords.findIndex((cc) => cc.part === host.id)];
  return host.props.Rb
    ? -x * (host.props.Rb / host.props.rw)
    : -x / p.props.rho;
}
function drawCurrent(m, dtSim) {
  for (const p of parts) {
    if (p.type !== "motor" || p.look === "exam") continue;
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
