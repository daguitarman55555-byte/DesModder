/*
 * Water that leaves a tank (Rafael, 2026-12-21: a leak must change the motion).
 *
 * It leaves two ways: over the rim, when the live water really sloshes there,
 * and through a hole low in the left wall, by Torricelli's law in the tank's
 * own, moving frame: v = √(2 g_eff h), flow C_d·a·v with C_d = 0.61.
 *
 * What the cart feels:
 *  - the tank's mass falls. Water that merely lets go has the tank's velocity,
 *    so losing it is no push: M q̈ = −rest goes on with the smaller M;
 *  - the jet leaves with v relative to the tank, which pushes it back by ṁv;
 *  - buoyancy, added mass and water drag on each bob fade as the surface
 *    drops past it;
 *  - water pooled in the bowl drags the wheels that stand in it.
 * The energy the water takes with it is booked, so the balance still closes.
 */
const CD = 0.61;
const isWet = (p) => tankBox(p) !== null;
const massKey = (p) => (p.type === "cart" ? "M" : "m");
/** a tank's water: kg at the start and now, and where the lost water is */
function waterOf(p) {
  const box = tankBox(p);
  p.water ??= { out: 0, open: false, hole: 0.09, drops: [] };
  // most of a tank's mass is its water; a cart that holds water keeps half
  const full = p.type === "cart" ? 0.5 * p.props.M : 0.8 * p.props.m;
  return Object.assign(p.water, {
    full,
    left: Math.max(0, full - p.water.out),
    sigma: full / (box.w * box.h), // kg per square metre of the picture
    box,
  });
}
const paramAt = new WeakMap(); // sys → "part:prop" → index in P.p
function setParam(id, prop, v) {
  let K = paramAt.get(sys);
  if (!K)
    paramAt.set(
      sys,
      (K = new Map(sys.params.map((x, i) => [`${x.part}:${x.prop}`, i])))
    );
  const i = K.get(`${id}:${prop}`);
  if (i !== undefined) P.p[i] = v;
}
/** adds M⁻¹J to the velocities: a blow with generalized impulse J */
function blow(J) {
  const n = sys.coords.length,
    M = new Float64Array(n * n),
    r = new Float64Array(n);
  P.dyn(q, w, M, r);
  const A = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => M[i * n + j])
  );
  for (const i of sys.locked) {
    for (let j = 0; j < n; j++) A[i][j] = A[j][i] = i === j ? 1 : 0;
    J[i] = 0;
  }
  const dv = E.solve(A, [...J]);
  if (dv) for (let i = 0; i < n; i++) w[i] += dv[i];
}
/** the generalized impulse of a push (Fx, Fy)·dt on a body's own point */
function pushOn(id, Fx, Fy, dt) {
  const n = sys.coords.length,
    e = new Float64Array(n),
    K = kinematics(id).v;
  return Array.from({ length: n }, (_, i) => {
    e.fill(0);
    e[i] = 1;
    return dt * (Fx * K[0](q, e, Z, P.p) + Fy * K[1](q, e, Z, P.p));
  });
}
const energyNow = () => N.E(q, w, w, N.p);

/** puts the water's present mass into the equations */
function applyWater() {
  for (const p of parts) {
    if (!isWet(p)) continue;
    const W = waterOf(p);
    setParam(p.id, massKey(p), p.props[massKey(p)] - (W.full - W.left));
    const top = W.box.y0 + (W.box.h * W.left) / W.full,
      rest = W.box.y0 + W.box.h;
    for (const b of parts) {
      if (b.tank !== p.id && p.type !== "cart") continue;
      if (!b.props.beta && !b.props.mA && !b.props.bf) continue;
      // how much of the bob is still under, against when the tank was full
      const y = toLocal(p.id, ...posOf(b.id))[1] - 0.3;
      const s =
        W.out > 0
          ? Math.max(
              0,
              Math.min(1, (top - y) / Math.min(0.6, Math.max(0.1, rest - y)))
            )
          : 1;
      for (const k of ["beta", "mA", "bf"])
        if (b.props[k]) setParam(b.id, k, b.props[k] * s);
    }
  }
}
/** the parts as they are now, for the precise mode's own copy */
const leakedParts = () =>
  parts.map((p) => {
    const props = { ...p.props };
    for (const k of [massKey(p), "beta", "mA", "bf"]) {
      const i = sys.params.findIndex((x) => x.part === p.id && x.prop === k);
      if (i >= 0) props[k] = P.p[i];
    }
    const { water, ...rest } = p;
    return { ...rest, props };
  });
/** one frame of leaking, after the motion has moved on by dt */
function stepWater(dt) {
  if (!parts.some(isWet)) return;
  const before = energyNow();
  for (const p of parts) {
    if (!isWet(p)) continue;
    const W = waterOf(p),
      { box } = W;
    const chi = chiOf(p.id),
      c = Math.cos(chi),
      s = Math.sin(chi);
    const v = kinematics(p.id).v.map((f) => f(q, w, Z, P.p));
    if (W.open && W.left > 1e-6 && dt > 0) {
      // the head above the hole, felt in the tank's own frame
      const depth = (box.h * W.left) / W.full - 0.12;
      const pull = Math.max(0.5, tanks.get(p.id)?.pull ?? g);
      if (depth > 0) {
        const u = Math.sqrt(2 * pull * depth),
          dm = Math.min(W.left, W.sigma * CD * W.hole * u * dt);
        W.out += dm;
        W.left -= dm; // what spills over the rim in this step comes out of the rest
        blow(pushOn(p.id, dm * u * c, dm * u * s, 1)); // the jet goes left
        W.jet = u;
        // its water, as drops in the picture
        const drop = W.full / Math.max(1, tanks.get(p.id)?.n0 ?? 1500);
        const from = local(p.id, box.x0 - 0.12, box.y0 + 0.12);
        W.owed = (W.owed ?? 0) + dm;
        while (W.owed >= drop) {
          W.owed -= drop;
          const j = (Math.random() - 0.5) * W.hole,
            uu = u * (0.94 + 0.08 * Math.random());
          addDrop(
            W,
            from[0] - j * s,
            from[1] + j * c,
            v[0] - uu * c,
            v[1] - uu * s,
            drop
          );
        }
      } else W.jet = 0;
    } else W.jet = 0;
    // what went over the rim, reported by the live water
    for (const [x, y, ux, uy] of W.spill ?? []) {
      const kg = Math.min(
        W.left,
        W.full / Math.max(1, tanks.get(p.id)?.n0 ?? 1500)
      );
      W.out += kg;
      W.left -= kg;
      const at = local(
        p.id,
        box.x0 + x + (x < box.w / 2 ? -0.14 : 0.14),
        box.y0 + y
      );
      addDrop(
        W,
        at[0],
        at[1],
        v[0] + c * ux - s * uy,
        v[1] + s * ux + c * uy,
        kg
      );
    }
    W.spill = [];
    moveDrops(W, bowlOf(p), dt);
  }
  applyWater();
  for (const cart of parts)
    if (cart.pool > 0 && cart.props.Rb) wadeWheels(cart, dt);
  Win += energyNow() - before; // energy the water carried off, or gave back
}
/** the cart whose bowl a part rides in */
function bowlOf(p) {
  let b = p;
  while (b && b.type !== "cart") b = byId(b.parent);
  return b;
}
function addDrop(W, x, y, vx, vy, kg) {
  if (W.drops.length > 700) {
    // too many to draw: the oldest one's water goes straight down
    W.fell = (W.fell ?? 0) + W.drops.shift().kg;
  }
  W.drops.push({ x, y, vx, vy, kg, age: 0 });
}
/** the pool's surface height: its area is a segment of the bowl's circle */
function poolTop(cart, sigma) {
  const { cx, cy, Rb } = cart.props,
    A = (cart.pool ?? 0) / sigma;
  if (!(A > 0)) return cy - Rb;
  let lo = 0,
    hi = Math.PI;
  for (let i = 0; i < 40; i++) {
    const a = (lo + hi) / 2;
    Rb * Rb * (a - Math.sin(a) * Math.cos(a)) < A ? (lo = a) : (hi = a);
  }
  return cy - Rb * Math.cos(lo);
}
/** drops fall, meet the bowl, run down it and join the pool */
function moveDrops(W, cart, dt) {
  const { cx, cy, Rb, y: cartY, h, rw } = cart.props;
  if (W.fell) {
    cart.pool = (cart.pool ?? 0) + W.fell;
    W.fell = 0;
  }
  const flat = Rb ? 0 : cartY - h / 2 - 2 * rw;
  cart.sigma = W.sigma;
  const top = Rb ? poolTop(cart, W.sigma) : flat;
  const keep = [];
  for (const d of W.drops) {
    d.age += dt;
    d.vy -= g * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (Rb) {
      const rx = d.x - cx,
        ry = d.y - cy,
        r = Math.hypot(rx, ry),
        lim = Rb - 0.03;
      if (r > lim && ry < 0) {
        // on the bowl: keep only the run along it, with a little friction
        const nx = rx / r,
          ny = ry / r,
          vt = (-ny * d.vx + nx * d.vy) * Math.exp(-0.9 * dt);
        d.x = cx + nx * lim;
        d.y = cy + ny * lim;
        d.vx = -ny * vt;
        d.vy = nx * vt;
        if (d.age > 6) d.y = -1e9; // a film that hardly moves: count it in
      }
    }
    if (d.y <= top + 0.02) cart.pool = (cart.pool ?? 0) + d.kg;
    else keep.push(d);
  }
  W.drops = keep;
}
/** the pool's drag on each wheel standing in it: ½ρ C_d d v|v|, C_d = 1.2 */
function wadeWheels(cart, dt) {
  const i = coordIndex(cart.id, "phi");
  if (i < 0) return;
  const { cy, Rb, rw, wb } = cart.props,
    R = Rb - rw,
    top = poolTop(cart, cart.sigma);
  let F = 0;
  for (const s of [-1, 1]) {
    const a = q[i] + s * Math.asin(wb / 2 / R),
      d = Math.max(0, Math.min(2 * rw, top - (cy - R * Math.cos(a) - rw))),
      v = R * w[i];
    F -= 0.5 * cart.sigma * 1.2 * d * v * Math.abs(v);
  }
  if (!F) return;
  const e0 = energyNow(),
    J = new Array(sys.coords.length).fill(0);
  J[i] = F * R * dt;
  blow(J);
  const lost = e0 - energyNow();
  Wloss += lost; // friction, not water carried off
  Win += lost;
}
/** the pool, behind everything that stands in it */
function drawPool(m, cart) {
  if (!layers.water || !(cart.pool > 0)) return;
  const { cx, cy, Rb } = cart.props,
    top = poolTop(cart, cart.sigma),
    a = Math.acos(Math.min(1, (cy - top) / Rb));
  const v = Math.abs(w[coordIndex(cart.id, "phi")] ?? 0) * Rb;
  cart.ripple = (cart.ripple ?? 0) * 0.97 + 0.03 * Math.min(1, v / 3);
  const amp = Math.min(0.05, 0.25 * (top - cy + Rb)) * cart.ripple,
    x0 = cx - Rb * Math.sin(a),
    x1 = cx + Rb * Math.sin(a);
  octx.beginPath();
  for (let k = 0; k <= 40; k++) {
    const x = x0 + ((x1 - x0) * k) / 40,
      y = top + amp * Math.sin(5 * x - 6 * t) * Math.sin((Math.PI * k) / 40);
    octx[k ? "lineTo" : "moveTo"](...m.px(x, y));
  }
  for (let k = 0; k <= 40; k++) {
    const s = a - (2 * a * k) / 40;
    octx.lineTo(...m.px(cx + Rb * Math.sin(s), cy - Rb * Math.cos(s)));
  }
  octx.closePath();
  octx.fillStyle = "rgba(120,170,215,0.6)";
  octx.fill();
}
/** the falling water, and the hole it leaves by */
function drawLeaks(m) {
  if (!layers.water) return;
  for (const p of parts) {
    if (!isWet(p) || !p.water) continue;
    const W = p.water;
    if (W.drops.length) {
      const r = Math.max(1.2, 0.034 * m.scale);
      octx.fillStyle = "rgba(94,150,204,0.8)";
      octx.beginPath();
      for (const d of W.drops) {
        const [x, y] = m.px(d.x, d.y);
        octx.moveTo(x + r, y);
        octx.arc(x, y, r, 0, 2 * Math.PI);
      }
      octx.fill();
    }
    if (W.open) {
      const a = m.px(...local(p.id, W.box.x0, W.box.y0 + 0.12 - W.hole / 2)),
        b = m.px(...local(p.id, W.box.x0, W.box.y0 + 0.12 + W.hole / 2)),
        o = m.px(...local(p.id, W.box.x0 - 0.13, W.box.y0 + 0.12));
      octx.strokeStyle = "#5e96cc";
      octx.lineWidth = Math.max(2, Math.hypot(a[0] - b[0], a[1] - b[1]));
      octx.beginPath();
      octx.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      octx.lineTo(...o);
      octx.stroke();
    }
  }
}
/** every drop back in its tank */
function refillWater() {
  for (const p of parts) {
    delete p.pool;
    delete p.mark;
    if (!isWet(p)) continue;
    // an open hole stays open: only the water goes back
    const { open = false, hole = 0.09 } = p.water ?? {};
    p.water = { out: 0, open, hole, drops: [] };
    tanks.delete(p.id);
  }
}
/** a selected tank's water, in the side panel */
function waterControls(p, section) {
  const W = waterOf(p);
  const box = document.createElement("div");
  box.className = "row";
  const btn = (label, fn) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => {
      fn();
      renderPanel();
    };
    box.append(b);
  };
  btn(W.open ? "Close the leak" : "Open a leak", () => (W.open = !W.open));
  btn("Refill", () => {
    const e = energyNow();
    refillWater();
    applyWater();
    Win += energyNow() - e;
  });
  const lab = document.createElement("label");
  lab.className = "inline";
  const inp = Object.assign(document.createElement("input"), {
    type: "range",
    min: 0.02,
    max: 0.3,
    step: 0.01,
    value: W.hole,
  });
  const out = document.createElement("span");
  const show = () =>
    (out.textContent = ` hole ${(W.hole * 100).toFixed(0)} cm`);
  inp.oninput = () => {
    W.hole = +inp.value;
    show();
  };
  show();
  lab.append(inp, out);
  const note = document.createElement("p");
  note.className = "note";
  note.id = "waterNote";
  section.append(box, lab, note);
}
/** its numbers, refreshed with the live readout */
function waterReadout() {
  const el = document.getElementById("waterNote"),
    p = byId(selected);
  if (!el || !p || !isWet(p)) return;
  const W = waterOf(p);
  el.textContent = `${W.left.toFixed(2)} of ${W.full} kg left${W.jet ? `; jet ${W.jet.toFixed(2)} m/s, pushing back ${(W.sigma * CD * W.hole * W.jet ** 2).toFixed(2)} N` : ""}. It also spills when it sloshes over the rim.`;
}

// ---------------------------------------------------------------- the recoil
/*
 * X at rest → Y + α. The momentum is Part I's boxed formula with the real
 * nuclides: p = c/(2m_X)·√([m_X² − (m_Y+m_α)²][m_X² − (m_Y−m_α)²]). Masses are
 * AME2020 atomic masses less the electrons.
 */
const U_MEV = 931.49410242,
  ME_U = 0.000548579909,
  MEVC = 5.34428599e-22; // 1 MeV/c in N·s
const ALPHA_DECAYS = {
  "Po-210": [209.9828736, 84, "Pb-206", 205.9744652],
  "Rn-222": [222.017576, 86, "Po-218", 218.0089715],
  "Ra-226": [226.0254082, 88, "Rn-222", 222.017576],
  "U-238": [238.050787, 92, "Th-234", 234.0435999],
  "Am-241": [241.0568273, 95, "Np-237", 237.0481717],
};
function decayOf(name) {
  const [mx, z, daughter, my] = ALPHA_DECAYS[name];
  const X = (mx - z * ME_U) * U_MEV,
    Y = (my - (z - 2) * ME_U) * U_MEV,
    A = (4.00260325413 - 2 * ME_U) * U_MEV;
  const p =
    Math.sqrt((X * X - (Y + A) ** 2) * (X * X - (Y - A) ** 2)) / (2 * X);
  return {
    daughter,
    Q: X - Y - A,
    p: p * MEVC,
    Ea: Math.sqrt(p * p + A * A) - A,
    Ey: Math.sqrt(p * p + Y * Y) - Y,
  };
}
/** the kick now follows from the nuclide and how many decay together */
function setRecoil(p, name, count) {
  p.recoil = { name, count };
  p.props.p = count * decayOf(name).p;
}
const sci = (x, d = 2) => {
  const [a, b] = x.toExponential(d).split("e");
  const up = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  return `${a}×10${b
    .replace("+", "")
    .replace("-", "⁻")
    .replace(/\d/g, (k) => up[k])}`;
};
function recoilControls(p, section) {
  const row = document.createElement("div");
  row.className = "row";
  const sel = document.createElement("select");
  for (const k of ["a kick you type", ...Object.keys(ALPHA_DECAYS)])
    sel.append(new Option(k in ALPHA_DECAYS ? `${k} decays` : k, k));
  sel.value = p.recoil?.name ?? "a kick you type";
  const n = Object.assign(document.createElement("input"), {
    type: "text",
    value: p.recoil ? p.recoil.count.toExponential(2) : "1e20",
    size: 8,
    title: "how many nuclei decay at the same moment",
  });
  const apply = () => {
    const c = parseFloat(n.value);
    if (sel.value in ALPHA_DECAYS && c >= 0) setRecoil(p, sel.value, c);
    else delete p.recoil;
    renderPanel();
  };
  sel.onchange = n.onchange = apply;
  row.append(sel);
  if (p.recoil) {
    const l = document.createElement("label");
    l.className = "inline";
    l.append("count ", n);
    row.append(l);
  }
  section.append(row);
  if (!p.recoil) return;
  const d = decayOf(p.recoil.name),
    note = document.createElement("p");
  note.className = "note";
  note.textContent = `${p.recoil.name} → ${d.daughter} + α, Q = ${d.Q.toFixed(4)} MeV. The α (${d.Ea.toFixed(4)} MeV) and ${d.daughter} (${d.Ey.toFixed(4)} MeV) leave back to back with ${sci(d.p, 3)} N·s each. One decay moves nothing you could see; ${sci(p.recoil.count)} at once give ${p.props.p.toFixed(2)} N·s. The mass stops the α's and the chassis stops the ${d.daughter} nuclei, so the total momentum stays the same. They would also release ${sci(p.recoil.count * d.Q * 1.602176634e-13)} J, nearly all as heat, which is not modelled.`;
  section.append(note);
}
