/*
 * Subsystem analysis (Rafael, 2026-12-21: "you should be able to select a
 * part of the complete system and analyze it individually … so you could
 * prototype a motor, put it here, edit the values of each part, and see how
 * it works with everything else"). Shift-click parts to gather a group, then:
 *   – its own equations: the Euler–Lagrange rows of the group's coordinates,
 *     with every other coordinate as a known function of time;
 *   – a free-body diagram: every force on each body, the joint forces found
 *     from m·a minus the known ones;
 *   – energy flow: the power each connection pours into the group;
 *   – run it alone: the group cut loose (its mounts held where they are),
 *     drawn as a ghost beside the real motion.
 */

// ---------------------------------------------------------------- bodies
const kin = new WeakMap(); // sys → compiled velocity and acceleration of each body
function kinematics(id) {
  let K = kin.get(sys);
  if (!K) kin.set(sys, (K = new Map()));
  if (!K.has(id)) {
    const at = sys.pos.get(id);
    if (!at) return null;
    const v = at.map((e) => E.dt(e, sys.coords));
    const a = v.map((e) => E.dt(e, sys.coords));
    K.set(id, {
      v: v.map((e) => E.compile(e, sys)),
      a: a.map((e) => E.compile(e, sys)),
    });
  }
  return K.get(id);
}
const zNow = () => {
  const z = new Float64Array(sys.coords.length);
  P.accel(q, w, z);
  return z;
};

function bodiesOf(ids) {
  const out = [];
  for (const id of ids) {
    const p = byId(id);
    if (!p) continue;
    if (isBob(p) || p.type === "ball")
      out.push({
        id,
        part: p,
        m: p.props.m,
        beta: p.props.beta || 0,
        name: `m${sub(sys.number.get(id))}`,
      });
    else if (p.type === "slider")
      out.push({
        id,
        part: p,
        m: p.props.m,
        beta: 0,
        name: `m${sub(sys.number.get(id))}`,
      });
    else if (p.type === "cart" && !p.props.fixed)
      out.push({
        id,
        part: p,
        m: p.props.M,
        beta: 0,
        name: `M${sub(sys.number.get(id))}`,
      });
    else if (p.type === "pulley")
      for (const s of ["a", "b"])
        out.push({
          id: `${id}:${s}`,
          part: p,
          m: s === "a" ? p.props.m1 : p.props.m2,
          beta: 0,
          name: `m${sub(sys.number.get(id))}${s}`,
        });
  }
  return out;
}

/** the forces of fields on a body's charges and magnets */
function fieldForces(b, r, v, list) {
  // fields on any charge this body carries
  const src = fieldSources();
  for (const c of parts.filter(
    (x) => x.type === "charge" && x.parent === b.id
  )) {
    const others = {
      ...src,
      chg: src.chg.filter((s) => s.r[0] !== r[0] || s.r[1] !== r[1]),
    };
    const [ex, ey] = Efield(others, r[0], r[1]);
    let F = [c.props.q * ex, c.props.q * ey];
    for (const u of src.unifB) {
      const Bz = Fields.even(u, r[0], r[1])[2];
      F = [F[0] + c.props.q * v[1] * Bz, F[1] - c.props.q * v[0] * Bz];
    }
    list.push({
      kind: "field",
      label: `q${sub(sys.number.get(c.id))}(E + v×B)`,
      F,
      color: "#c0392b",
    });
  }
  // magnets this body carries: F = ∇(m·B) from the other magnets
  // (one arrow: it is already the total of every other magnet)
  for (const o of sys.opaque
    .filter((x) => x.kind === "dipole" && (x.a === b.id || x.b === b.id))
    .slice(0, 1)) {
    {
      const chi = (o.a === b.id ? o.angA : o.angB).reduce(
        (s, i) => s + q[i],
        0
      );
      const mu = o.a === b.id ? o.mu[0] : o.mu[1];
      const mvec = [mu * Math.cos(chi), mu * Math.sin(chi)];
      const others = {
        dip: src.dip.filter(
          (d) => Math.hypot(d.r[0] - r[0], d.r[1] - r[1]) > 1e-9
        ),
      };
      const mB = (x, y) => {
        const [bx, by] = Bfield(others, x, y);
        return mvec[0] * bx + mvec[1] * by;
      };
      const h = 1e-5;
      list.push({
        kind: "field",
        label: "magnets",
        F: [
          (mB(r[0] + h, r[1]) - mB(r[0] - h, r[1])) / (2 * h),
          (mB(r[0], r[1] + h) - mB(r[0], r[1] - h)) / (2 * h),
        ],
        color: "#2c5aa0",
      });
    }
  }
}
/** what touches, air and ropes do to every body, worked out once for a picture */
let pushed = { stamp: null };
function pushesNow() {
  if (pushed.stamp !== drawStamp || pushed.sys !== sys)
    pushed = {
      stamp: drawStamp,
      sys,
      list: P.pushes(q, w),
      rubs: P.rubs(q, w),
    };
  return pushed;
}
const FORCE = {
  spring: "#2e7d32",
  touch: "#b7791f",
  grip: "#dd6b20",
  air: "#2c7fb8",
  joint: "#7b3fa0",
};
/** the parts that hang from a body or ride on it, by the point they are fixed to */
const carriedBy = (id) =>
  parts.filter((p) => p.parent === id && (isBob(p) || p.type === "slider"));
const accelOf = (id, z) => {
  const more = Meet.hastens(id);
  return kinematics(id).a.map((f, i) => f(q, w, z, P.p) + more[i]);
};
/** the pull of a hanging spring on its bob */
function coilPull(p) {
  const r = posOf(p.id),
    mnt = mountOf(p),
    d = [r[0] - mnt[0], r[1] - mnt[1]],
    L = Math.hypot(d[0], d[1]) || 1,
    i = coordIndex(p.id, "r"),
    f = -(p.props.k * (q[i] - p.props.l0) + (p.props.c || 0) * w[i]);
  return [(f * d[0]) / L, (f * d[1]) / L];
}
/** what a part's mount does to it: its mass times its acceleration, less all that acts on it otherwise */
function mountPush(p, z) {
  if (p.type === "elastic") return coilPull(p);
  const b = bodiesOf([p.id])[0],
    a = accelOf(p.id, z),
    F = [b.m * a[0], b.m * a[1]];
  for (const f of actingOn(b, z)) {
    F[0] -= f.F[0];
    F[1] -= f.F[1];
  }
  if (p.type === "rod" && p.props.mr) {
    // the bar's own weight and inertia go through its hinge too
    const c = accelOf(`${p.id}:rod`, z);
    F[0] += p.props.mr * c[0];
    F[1] += p.props.mr * (c[1] + g);
  }
  return F;
}
/** every force on a body but that of its own mount or track */
function actingOn(b, z) {
  const K = kinematics(b.id),
    r = posOf(b.id),
    v = K.v.map((f) => f(q, w, z, P.p)),
    p = b.part,
    list = [],
    say = (kind, label, F, color = FORCE[kind]) =>
      list.push({ kind, label, F, color }),
    num = (id) => sub(sys.number.get(String(id).split(":")[0]) ?? "");
  say("weight", `${b.name}g`, [0, -b.m * g], "#1a1a1a");
  if (b.beta) say("water", "buoyancy", [0, b.beta * g], "#2c7fb8");
  for (const [kind, label, F] of Meet.pushes(b.id))
    say(kind, label, F, FORCE[kind] ?? FORCE.air);
  // springs between two carts, or a cart and a wall
  for (const s of parts) {
    if (s.type !== "spring" || (s.parent !== b.id && s.other !== b.id))
      continue;
    const x = (id) => coordIndex(id, "x"),
      i = x(s.parent),
      j = s.other ? x(s.other) : -1;
    if (i < 0 || (s.other && j < 0)) continue;
    // how far it is stretched, how fast, and which way that pulls its first end
    const way = s.other ? 1 : s.props.side === 1 ? 1 : -1,
      long = s.other ? q[j] - q[i] : way * (s.props.d - q[i]),
      rate = s.other ? w[j] - w[i] : -way * w[i],
      T = s.props.k * (long - s.props.s) + (s.props.c || 0) * rate;
    say("spring", `spring k${num(s.id)}`, [
      (s.other === b.id ? -1 : 1) * way * T,
      0,
    ]);
  }
  // springs between two masses on one cart
  for (const s of parts) {
    if (s.type !== "link" || (s.parent !== b.id && s.other !== b.id)) continue;
    const i = coordIndex(s.parent, "u"),
      j = coordIndex(s.other, "u");
    if (i < 0 || j < 0) continue;
    const T = s.props.k * (q[j] - q[i]) + (s.props.c || 0) * (w[j] - w[i]),
      [c] = slideOf(p);
    say(
      "spring",
      `spring k${num(s.id)}`,
      c.map((x) => (s.other === b.id ? -T : T) * x)
    );
  }
  if (p.type === "cart" && p.props.b) {
    const k = p.props.Rb > 0 ? null : -p.props.b * v[0];
    if (k !== null) say("grip", "rolling friction", [k, 0]);
  }
  const { list: all, rubs } = pushesNow();
  if (p.type === "cart" && !(p.props.Rb > 0))
    for (const f of rubs)
      if (f.part === p.id) say("grip", "rolling resistance", [-f.F, 0]);
  const by = (id) => {
    const o = byId(String(id).split(":")[0]);
    if (!o) return "";
    if (o.props.fixed) return ", channel";
    return o.type === "ground"
      ? ", ground"
      : `, ${E.PARTS[o.type].name.toLowerCase()} ${sys.number.get(o.id) ?? ""}`.trim();
  };
  for (const f of all)
    if (f.id === b.id)
      say(
        f.kind,
        f.kind === "air"
          ? "air drag"
          : f.kind === "grip"
            ? `friction${by(f.with)}`
            : `push${by(f.with)}`,
        f.F
      );
  // ropes: the pull at each stop that is on this body, or on a guide pulley it carries
  const ropes = sys.opaque.filter((o) => o.kind === "rope"),
    shapes = ropes.length ? ropeShapes() : [];
  ropes.forEach((o, k) => {
    const F = [0, 0];
    byId(o.part)?.path?.forEach((st, i) => {
      const at = byId(st.id);
      if (st.id !== b.id && !(at?.type === "idler" && at.parent === b.id))
        return;
      const T = shapes[k]?.pull?.[i];
      if (T) {
        F[0] += T[0];
        F[1] += T[1];
      }
    });
    if (F[0] || F[1]) say("joint", `rope S${num(o.part)}`, F, "#8b5e34");
  });
  // what hangs from it or rides on it pulls back
  for (const c of carriedBy(b.id)) {
    if (!bodiesOf([c.id]).length) continue;
    const F = mountPush(c, z);
    say("joint", `from m${num(c.id)}`, [-F[0], -F[1]]);
  }
  fieldForces(b, r, v, list);
  return list;
}
/** along what a sliding mass goes, and square to it */
function slideOf(p) {
  const x = chiOf(p.parent) + (p.props.dir === 1 ? Math.PI / 2 : 0);
  return [
    [Math.cos(x), Math.sin(x)],
    [-Math.sin(x), Math.cos(x)],
  ];
}
/** Every force on a body, on the page; what is left of m·a is its bar, guide, track or rope */
function forcesOn(b, z) {
  const K = kinematics(b.id);
  if (!K) return null;
  const r = posOf(b.id),
    v = K.v.map((f) => f(q, w, z, P.p)),
    a = accelOf(b.id, z),
    p = b.part,
    list = actingOn(b, z),
    num = sub(sys.number.get(p.id));
  if (p.type === "elastic")
    list.push({
      kind: "spring",
      label: `spring k${num}`,
      F: coilPull(p),
      color: FORCE.spring,
    });
  if (p.type === "slider") {
    const [s, n] = slideOf(p),
      both = p.props.dir === 2,
      pull = (slot, k, c) => {
        const i = coordIndex(p.id, slot);
        return i < 0 ? 0 : -((k || 0) * q[i] + (c || 0) * w[i]);
      },
      f = pull("u", p.props.k, p.props.c),
      h = both ? pull("v", p.props.ky, p.props.cy) : 0;
    list.push({
      kind: "spring",
      label: `spring k${num}`,
      F: [f * s[0] + h * n[0], f * s[1] + h * n[1]],
      color: FORCE.spring,
    });
    for (const x of pushesNow().rubs)
      if (x.part === p.id)
        list.push({
          kind: "grip",
          label: x.holds ? "friction (holds)" : "friction",
          F: [-x.F * s[0], -x.F * s[1]],
          color: FORCE.grip,
        });
  }
  const ma = [b.m * a[0], b.m * a[1]],
    left = list.reduce((s, f) => [s[0] - f.F[0], s[1] - f.F[1]], ma.slice()),
    wet = p.props.mA || p.props.bf || p.props.beta,
    name =
      p.type === "rod"
        ? wet
          ? "rod + water"
          : "rod"
        : p.type === "elastic" || p.type === "ball"
          ? wet
            ? "water"
            : "air it pushes aside"
          : p.type === "slider"
            ? p.props.dir === 2
              ? "water in it"
              : "guide"
            : p.type === "pulley"
              ? "rope"
              : p.props.Rb > 0
                ? "wheels"
                : "track",
    size = Math.max(...list.map((f) => Math.hypot(...f.F)), Math.hypot(...ma));
  // what is only rounding is no force
  if (Math.hypot(...left) > 1e-9 * size)
    list.push({ kind: "joint", label: name, F: left, color: FORCE.joint });
  return { r, v, a, ma, left, list };
}

function arrow(m, from, F, scale, color, text, dashed) {
  const [x0, y0] = m.px(...from);
  const len = Math.hypot(F[0], F[1]);
  if (len < 1e-9) return;
  const L = Math.min(110, scale * len);
  if (L < 1.5) return;
  const ux = F[0] / len,
    uy = -F[1] / len;
  const x1 = x0 + L * ux,
    y1 = y0 + L * uy;
  octx.strokeStyle = color;
  octx.fillStyle = color;
  octx.lineWidth = 2;
  octx.setLineDash(dashed ? [5, 4] : []);
  octx.beginPath();
  octx.moveTo(x0, y0);
  octx.lineTo(x1, y1);
  octx.stroke();
  octx.setLineDash([]);
  if (scale * len > 110) {
    // longer than there is room for: broken, as on a drawing
    for (const k of [0.5, 0.56]) {
      const x = x0 + k * L * ux,
        y = y0 + k * L * uy;
      octx.beginPath();
      octx.moveTo(x - 5 * uy - 2 * ux, y + 5 * ux - 2 * uy);
      octx.lineTo(x + 5 * uy + 2 * ux, y - 5 * ux + 2 * uy);
      octx.stroke();
    }
  }
  const ang = Math.atan2(uy, ux);
  octx.beginPath();
  octx.moveTo(x1, y1);
  octx.lineTo(x1 - 9 * Math.cos(ang - 0.4), y1 - 9 * Math.sin(ang - 0.4));
  octx.lineTo(x1 - 9 * Math.cos(ang + 0.4), y1 - 9 * Math.sin(ang + 0.4));
  octx.fill();
  if (text && layers.labels && L > 7) {
    octx.font = "11px system-ui";
    const wide = octx.measureText(text).width;
    let y = y1 - 4;
    // one name under the other where they would lie on each other
    while (
      arrow.names.some(
        (n) =>
          Math.abs(n[1] - y) < 12 &&
          x1 + 4 < n[0] + n[2] &&
          n[0] < x1 + 4 + wide
      )
    )
      y += 12;
    arrow.names.push([x1 + 4, y, wide]);
    octx.lineWidth = 3;
    octx.strokeStyle = "rgba(255,255,255,.85)";
    octx.strokeText(text, x1 + 4, y);
    octx.fillText(text, x1 + 4, y);
  }
}

/** where names of arrows are in this picture: [x, y, width] */
arrow.names = [];
function drawForces(m) {
  arrow.names = [];
  const ids = group.size ? group : selected ? new Set([selected]) : null;
  if (!ids) return;
  const z = zNow();
  for (const b of bodiesOf(ids)) {
    const fb = forcesOn(b, z);
    if (!fb) continue;
    const scale = 55 / Math.max(b.m * g, 1e-9); // the weight is 55 px
    for (const f of fb.list) arrow(m, fb.r, f.F, scale, f.color, f.label);
    arrow(m, fb.r, fb.ma, scale, "rgba(0,0,0,0.45)", `${b.name}a`, true);
  }
}

// ---------------------------------------------------------------- energy flow
let flow = { key: "", hist: [], E0: null, integral: 0 };
const FLOW_KINDS = [
  ["joint", "joints and rods", "#7b3fa0"],
  ["spring", "springs", "#2e7d32"],
  ["water", "water", "#2c7fb8"],
  ["field", "fields", "#c0392b"],
  ["touch", "touches", "#b7791f"],
  ["grip", "friction", "#dd6b20"],
  ["air", "air", "#3b9ccf"],
];
function sampleFlow(dtSim) {
  if (!group.size || dtSim <= 0) return;
  const key = [...group].sort().join(",");
  if (flow.key !== key) flow = { key, hist: [], E0: null, integral: 0, t: 0 };
  const z = zNow();
  const powers = Object.fromEntries(FLOW_KINDS.map(([k]) => [k, 0]));
  let Eg = 0;
  for (const b of bodiesOf(group)) {
    const fb = forcesOn(b, z);
    if (!fb) continue;
    Eg += 0.5 * b.m * (fb.v[0] ** 2 + fb.v[1] ** 2) + b.m * g * fb.r[1];
    for (const f of fb.list)
      if (f.kind !== "weight")
        powers[f.kind] += f.F[0] * fb.v[0] + f.F[1] * fb.v[1];
  }
  const total = Object.values(powers).reduce((a, b) => a + b, 0);
  // trapezoid rule between samples; the first sample only sets the origin
  if (flow.E0 === null) flow.E0 = Eg;
  else flow.integral += 0.5 * (total + flow.prevTotal) * dtSim;
  flow.prevTotal = total;
  flow.t += dtSim;
  flow.hist.push({ t: flow.t, ...powers, Eg });
  while (flow.hist.length && flow.t - flow.hist[0].t > 8) flow.hist.shift();
  flow.last = { powers, total, Eg, dE: Eg - flow.E0 };
}
function drawFlowChart(canvas) {
  const c = canvas.getContext("2d"),
    k = devicePixelRatio || 1,
    W = canvas.clientWidth || 380,
    H = canvas.clientHeight || 110;
  if (canvas.width !== Math.round(W * k)) canvas.width = Math.round(W * k);
  if (canvas.height !== Math.round(H * k)) canvas.height = Math.round(H * k);
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, W, H);
  const hist = flow.hist;
  if (hist.length < 2) return;
  let max = 1e-6;
  for (const h of hist)
    for (const [k] of FLOW_KINDS) max = Math.max(max, Math.abs(h[k]));
  const t1 = hist[hist.length - 1].t,
    t0 = Math.min(hist[0].t, t1 - 1e-9),
    X = (t) => 10 + ((t - t0) / (t1 - t0)) * (W - 24),
    Y = (v) => H / 2 - (v / max) * (H / 2 - 18);
  c.font = '12px "STIX Two Text", "Cambria Math", Cambria, serif';
  c.fillStyle = "#e6eef2";
  for (let t = Math.ceil(t0); t <= t1; t++) c.fillRect(X(t), 0, 1, H);
  c.fillRect(0, Y(max), W, 1);
  c.fillRect(0, Y(-max), W, 1);
  c.fillStyle = "#8a94a3";
  c.fillRect(0, H / 2, W, 1);
  c.lineJoin = "round";
  for (const [k, , col] of FLOW_KINDS) {
    c.strokeStyle = c.fillStyle = col;
    c.lineWidth = 2;
    c.beginPath();
    for (const h of hist) c.lineTo(X(h.t), Y(h[k]));
    c.stroke();
    c.beginPath();
    c.arc(X(t1), Y(hist[hist.length - 1][k]), 3.5, 0, 7);
    c.fill();
  }
  c.fillStyle = "#1a202c";
  c.fillText(`+${max.toPrecision(3)} W: energy comes in`, 6, 13);
  c.fillText(`−${max.toPrecision(3)} W: energy leaves`, 6, H - 5);
}

// ---------------------------------------------------------------- run it alone
let ghost = null;
function isolate(ids) {
  const keep = new Set(ids);
  const clone = [];
  const fixed = new Map();
  const base = (id) => String(id).split(":")[0];
  for (const p of parts) {
    if (!keep.has(p.id)) continue;
    const c = JSON.parse(JSON.stringify(p));
    if (c.parent && !keep.has(base(c.parent))) {
      if (isBob(p) || p.type === "charge") {
        const at = p.type === "charge" ? posOf(p.parent) : mountOf(p);
        const aid = `iso-${p.id}`;
        clone.push({ id: aid, type: "anchor", props: { x: at[0], y: at[1] } });
        c.parent = aid;
        c.props.ox = 0;
        c.props.oy = 0;
      } else if (p.type === "slider" || p.type === "motor") {
        const host = byId(p.parent);
        if (!fixed.has(host.id)) {
          const C = posOf(host.id);
          const fid = `iso-${host.id}`;
          clone.push({
            id: fid,
            type: "cart",
            props: { ...host.props, fixed: 1, fx: C[0], fy: C[1] },
          });
          fixed.set(host.id, fid);
        }
        // a motor geared to the wheels needs its cart to roll; one with its own
        // rotor runs on a bench
        if (p.type === "motor" && !turnsAlone(p)) continue;
        c.parent = fixed.get(host.id);
      } else continue;
    }
    if (c.other && !keep.has(c.other) && p.type === "magnet") continue;
    if (c.other && !keep.has(c.other) && p.type === "spring") continue;
    if (p.type === "link" && !(keep.has(p.parent) && keep.has(p.other)))
      continue;
    // its shaft ends on the wheels, so it cannot run without the cart
    if (p.type === "gearbox" && !keep.has(byId(p.parent)?.parent)) continue;
    // cut loose from its tank, a bob's water stands still
    if (c.tank && !keep.has(c.tank)) delete c.tank;
    clone.push(c);
  }
  // anchors and fixed carts first, so hosts exist before what hangs on them
  clone.sort(
    (a, b) =>
      (a.id.startsWith("iso-") ? 0 : 1) - (b.id.startsWith("iso-") ? 0 : 1)
  );
  const s2 = E.derive(clone, g, env, sys.number);
  if (!s2.coords.length) return null;
  const P2 = E.program(s2);
  const N2 = E.numeric(s2);
  const q2 = Float64Array.from(
    s2.coords.map((c) => {
      const i = sys.coords.findIndex(
        (d) => d.part === c.part && d.slot === c.slot
      );
      return i >= 0 ? q[i] : 0;
    })
  );
  const w2 = Float64Array.from(
    s2.coords.map((c) => {
      const i = sys.coords.findIndex(
        (d) => d.part === c.part && d.slot === c.slot
      );
      return i >= 0 ? w[i] : 0;
    })
  );
  P2.clock.t = P.clock.t;
  return { parts: clone, sys: s2, P: P2, N: N2, q: q2, w: w2, t: 0 };
}
function drawGhost(m, dtSim) {
  if (!ghost) return;
  if (dtSim > 0) {
    const steps = Math.max(1, Math.ceil(dtSim * 2880));
    for (let i = 0; i < steps; i++)
      ghost.P.rk4(ghost.q, ghost.w, dtSim / steps);
    ghost.t += dtSim;
  }
  const Zg = new Float64Array(64);
  const gp = (id) => {
    const f = ghost.N.pos.get(id);
    return f
      ? [
          f[0](ghost.q, ghost.w, Zg, ghost.N.p),
          f[1](ghost.q, ghost.w, Zg, ghost.N.p),
        ]
      : null;
  };
  octx.strokeStyle = "rgba(123,63,160,0.75)";
  octx.fillStyle = "rgba(123,63,160,0.35)";
  octx.lineWidth = 2;
  octx.setLineDash([6, 4]);
  for (const p of ghost.parts) {
    const r = gp(p.id);
    if (isBob(p)) {
      const mnt = gp(p.parent) ?? r;
      const [a, b] = m.px(...mnt),
        [c, d] = m.px(...r);
      octx.beginPath();
      octx.moveTo(a, b);
      octx.lineTo(c, d);
      octx.stroke();
      octx.beginPath();
      octx.arc(c, d, 7 + 4 * Math.sqrt(p.props.m), 0, 2 * Math.PI);
      octx.fill();
    } else if (p.type === "slider" && r) {
      const [c, d] = m.px(...r);
      octx.fillRect(c - 10, d - 10, 20, 20);
    } else if (p.type === "pulley") {
      for (const s of ["a", "b"]) {
        const [c, d] = m.px(...gp(`${p.id}:${s}`));
        octx.fillRect(c - 9, d - 9, 18, 18);
      }
    } else if (p.type === "cart" && !p.props.fixed && r) {
      const [c, d] = m.px(...r);
      octx.strokeRect(
        c - (p.props.w * m.scale) / 2,
        d - (p.props.h * m.scale) / 2,
        p.props.w * m.scale,
        p.props.h * m.scale
      );
    }
  }
  octx.setLineDash([]);
  octx.fillStyle = "rgba(123,63,160,0.9)";
  octx.font = "11px system-ui";
  const anyR = ghost.parts.map((p) => gp(p.id)).find(Boolean);
  if (anyR) {
    const [a, b] = m.px(...anyR);
    octx.fillText(`alone, t = ${ghost.t.toFixed(1)} s`, a + 12, b - 14);
  }
}

// ---------------------------------------------------------------- the panel
function renderAnalysis(panel, section, para, tex) {
  const sec = section(
    "Analyze a part on its own",
    "shift-click parts to group them"
  );
  if (!group.size) {
    sec.append(
      para(
        "Shift-click any parts — a motor and its cart, one pendulum, the pulley — to study them inside the whole system: their own equations with everything else as a moving surroundings, a free-body diagram, the power each connection feeds them, and how they would move cut loose."
      )
    );
    return;
  }
  const names = [...group].map((id) => {
    const p = byId(id);
    return p ? `${E.PARTS[p.type].name} ${sys.number.get(id) ?? ""}` : id;
  });
  sec.append(para(`Group: ${names.join(", ")}.`));
  const clear = document.createElement("button");
  clear.textContent = "Clear the group";
  clear.onclick = () => {
    Many.none();
    ghost = null;
    renderPanel();
    drawFrame();
  };
  sec.append(clear);

  // its own equations
  const mine = sys.coords
    .map((c, i) => (group.has(c.part) ? i : -1))
    .filter((i) => i >= 0);
  if (mine.length) {
    const h = document.createElement("h4");
    h.textContent = "Its own equations";
    sec.append(h);
    const acc = sys.coords.map((c) => c.z);
    const outside = new Set();
    for (const i of mine) {
      sec.append(
        tex(
          `${E.latex(sys.EL[i], sys.printer, { orderByAcc: acc })}${sys.opaqueLatex[i].map((s) => "+" + s).join("")}=${sys.forceLatex[i]}`
        )
      );
      for (const t of sys.EL[i].terms)
        for (const s of [...Object.keys(t.m), ...Object.keys(t.f)]) {
          const c = sys.coords.find(
            (cc) => cc.q === s || cc.w === s || cc.z === s
          );
          if (c && !group.has(c.part)) outside.add(c.q);
        }
    }
    if (outside.size)
      sec.append(
        para(
          `Set by the rest of the system (known functions of time here): ${[...outside].map((s) => coordName({ q: s })).join(", ")}. These are the same rows as in the full system: nothing is approximated, the surroundings simply drive the group.`
        )
      );
    else
      sec.append(
        para("Nothing outside the group appears: it moves on its own.")
      );
  }

  // free-body diagram, as numbers
  const bodies = bodiesOf(group);
  if (bodies.length) {
    const h = document.createElement("h4");
    h.textContent = "Free-body diagram (arrows on the graph)";
    sec.append(h);
    const z = zNow();
    const tbl = document.createElement("table");
    tbl.className = "precise";
    let rows = "";
    for (const b of bodies) {
      const fb = forcesOn(b, z);
      if (!fb) continue;
      rows += `<tr><th colspan="2">${b.name}</th></tr>`;
      for (const f of fb.list)
        rows += `<tr><td><span style="color:${f.color}">■</span> ${f.label}</td><td class="num">(${f.F[0].toFixed(3)}, ${f.F[1].toFixed(3)}) N</td></tr>`;
      rows += `<tr><td>= ${b.name}·a</td><td class="num">(${fb.ma[0].toFixed(3)}, ${fb.ma[1].toFixed(3)}) N</td></tr>`;
    }
    tbl.innerHTML = rows;
    sec.append(tbl);
    sec.append(
      para(
        "Every force is worked out on its own. What is left of m·a is what the bar, guide, track or rope must supply; nothing is left on a body that has none. An arrow with a break in it is longer than there is room for. The table is taken when the panel is drawn; the arrows move live."
      )
    );

    // energy flow
    const h2 = document.createElement("h4");
    h2.textContent = "Energy flow into the group";
    sec.append(h2);
    const cv = document.createElement("canvas");
    cv.width = 380;
    cv.height = 110;
    cv.className = "flow";
    sec.append(cv);
    const legend = document.createElement("div");
    legend.className = "note";
    sec.append(legend);
    const tick = () => {
      if (!cv.isConnected) return;
      drawFlowChart(cv);
      const L = flow.last;
      legend.innerHTML =
        FLOW_KINDS.map(
          ([k, name, col]) =>
            `<span style="color:${col}">■</span> ${name} ${L ? L.powers[k].toFixed(2) : "—"} W`
        ).join(" · ") +
        (L
          ? `<br>group energy (kinetic + gravity) changed ${L.dE.toFixed(4)} J; the connections delivered ${flow.integral.toFixed(4)} J`
          : "");
      setTimeout(tick, 150);
    };
    tick();
  }

  // run it alone
  const h3 = document.createElement("h4");
  h3.textContent = "Run it alone";
  sec.append(h3);
  const run = document.createElement("button");
  run.textContent = ghost
    ? "Restart the solo run from now"
    : "Cut it loose and run it beside the real one";
  run.onclick = () => {
    ghost = isolate(group);
    if (!ghost) toast("Nothing in the group can move on its own.");
    renderPanel();
  };
  sec.append(run);
  if (ghost) {
    const stop = document.createElement("button");
    stop.textContent = "Stop the solo run";
    stop.onclick = () => {
      ghost = null;
      renderPanel();
    };
    sec.append(stop);
    sec.append(
      para(
        `The dashed purple copy runs the group with its mounts held where they were (${ghost.sys.coords.length} coordinates). Compare it with the real motion to see what the rest of the system does to it.`
      )
    );
  }
}
