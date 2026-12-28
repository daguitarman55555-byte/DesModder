// Hundreds of machines put together at random, against laws that hold for every one of them:
// 1. the accelerations are d'Alembert's, worked out here from places and masses alone;
// 2. the fast evaluator gives what the written-out formulas give;
// 3. energy goes up by the work done and down by the losses, at every instant;
// 4. a mirrored machine moves mirrored; 5. the order of the parts changes nothing.
// None of the answers is taken from the engine's algebra. A seed that fails is printed, to look at alone:
//   node docs/mockups/mechanics-builder/check-random.mjs [machines] [first seed]
import { readFileSync } from "fs";
import vm from "vm";
const E = vm.runInThisContext(
    `(() => {${readFileSync(new URL("./engine.js", import.meta.url), "utf8")};return MechEngine})()`
  ),
  g = 9.81,
  { sin, cos, abs, max } = Math,
  MANY = +(process.argv[2] ?? 300),
  FIRST = +(process.argv[3] ?? 1),
  ENV = { air: 0, wind: 0, collide: false };
/** the same numbers again for the same seed */
const dice = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const filled = (type, props) => ({
  ...Object.fromEntries(
    Object.entries(E.PARTS[type].props).map(([k, s]) => [k, s.def])
  ),
  ...props,
});

/** a random machine; plain: only what `byHand` can work out. Every number is its own, s = -1 mirrors it */
function make(seed, plain) {
  const r = dice(seed),
    u = (a, b) => +(a + (b - a) * r()).toFixed(3),
    maybe = (p, a, b) => (r() < p ? u(a, b) : 0),
    parts = [],
    put = (type, parent, props, more = {}) => {
      const p = { id: `p${parts.length}`, type, ...(parent && { parent }), ...more, props: filled(type, props) }; // prettier-ignore
      parts.push(p);
      return p;
    },
    hosts = [], // what a rod can hang from
    frames = [], // what a slider can sit on
    carts = [],
    bobs = [];
  const on = (h) =>
    h.type === "anchor" || h.type === "rod" || h.type === "elastic"
      ? {}
      : { ox: u(-0.5, 0.5), oy: u(-0.3, 0.3) };
  const n = 2 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    const roll = hosts.length ? r() : 0.3 * r();
    if (roll < 0.12)
      hosts.push(put("anchor", null, { x: u(-3, 3), y: u(0, 4) })); // prettier-ignore
    else if (roll < 0.3) {
      const bowl = !plain && r() < 0.5,
        c = put("cart", null, { M: u(0.5, 5), y: u(-2, 0), b: maybe(0.5, 0, 2), ...(bowl && { Rb: u(3, 6), cx: u(-1, 1), cy: u(2, 5), ...(r() < 0.5 && { ka: u(100, 900), ba: u(0, 9), h0: u(0.6, 1.2), wb: u(0.6, 1.4), mw: maybe(0.5, 0.1, 1) }) }) }); // prettier-ignore
      hosts.push(c);
      frames.push(c);
      if (!bowl) carts.push(c);
    } else if (roll < 0.5 && frames.length) {
      const h = frames[Math.floor(r() * frames.length)],
        s = put("slider", h.id, { m: u(0.2, 3), k: u(5, 90), c: maybe(0.5, 0, 2), dir: Math.floor(r() * 3), ky: u(20, 90), cy: maybe(0.5, 0, 2), ox: u(-0.5, 0.5), oy: u(-0.3, 0.5) }); // prettier-ignore
      hosts.push(s);
      frames.push(s);
    } else {
      const h = hosts[Math.floor(r() * hosts.length)],
        rod = r() < 0.6,
        water = !plain && r() < 0.3,
        b = put(rod ? "rod" : "elastic", h.id, { m: u(0.2, 3), ...on(h), ...(rod ? { l: u(0.4, 2), mr: maybe(0.5, 0.1, 2), b: maybe(0.4, 0, 0.5) } : { l0: u(0.5, 2), k: u(10, 90), c: maybe(0.5, 0, 2) }), ...(water && { beta: u(0, 0.15), mA: u(0, 0.5), bf: u(0, 1) }), R: !plain && r() < 0.3 ? u(0.1, 0.3) : 0 }); // prettier-ignore
      hosts.push(b);
      bobs.push(b);
    }
  }
  if (carts.length && r() < 0.6) put("spring", carts[0].id, { k: u(5, 60), c: maybe(0.5, 0, 2), s: u(1, 3), d: u(-5, -2) }, carts[1] ? { other: carts[1].id } : {}); // prettier-ignore
  if (!plain) {
    if (bobs.length > 1 && r() < 0.5) put("magnet", bobs[0].id, { mu1: u(500, 3000), mu2: u(500, 3000), r1: maybe(0.5, 0.05, 0.2), bz: 0.01 }, { other: bobs[1].id }); // prettier-ignore
    if (r() < 0.3) put("gears", null, { r1: u(0.2, 0.6), r2: u(0.4, 0.9), k: u(1, 9), b: maybe(0.5, 0, 1), x: u(-2, 2) }); // prettier-ignore
    if (r() < 0.3) put("pulley", null, { m1: u(0.5, 3), m2: u(0.5, 3), Mp: u(0.1, 2), b: maybe(0.5, 0, 1), x: u(-2, 2) }); // prettier-ignore
    const host = frames[Math.floor(r() * frames.length)];
    if (host?.type === "cart" && r() < 0.5) put("motor", host.id, { eps: u(1, 20), Lm: u(0.05, 0.5), Cm: maybe(0.4, 0.05, 0.5), K: u(0.1, 1) }); // prettier-ignore
    if (bobs.length && r() < 0.4) {
      put("charge", bobs[0].id, { q: u(1, 9) * 1e-5 });
      if (bobs[1]) put("charge", bobs[1].id, { q: -u(1, 9) * 1e-5 });
    }
  }
  return parts;
}
/** some places and speeds, small enough that nothing is inside out */
const shake = (sys, parts, seed) => {
  const r = dice(seed ^ 0x5bd1e995),
    q = new Float64Array(sys.coords.length),
    w = q.map(() => 3 * r() - 1.5);
  const by = new Map(parts.map((p) => [p.id, p]));
  sys.coords.forEach((c, i) => {
    const p = by.get(c.part).props;
    q[i] = c.slot === "r" ? p.l0 + 0.4 * r() : c.slot === "h" ? p.h0 : c.slot === "x" ? 6 * r() - 3 : c.angle ? 2.4 * r() - 1.2 : 0.6 * r() - 0.3; // prettier-ignore
  });
  return [q, w];
};

/** d'Alembert: Σ m Jᵀ(J q̈ + r̈ at q̈ = 0) = −∂V/∂q − ∂D/∂q̇, with nothing but places, masses and springs */
function byHand(parts, sys, q, w) {
  const n = q.length,
    at = (id, slot) => sys.coords.findIndex((c) => c.part === id && c.slot === slot); // prettier-ignore
  const by = new Map(parts.map((p) => [p.id, p]));
  const place = (id, q) => {
    const p = by.get(id),
      v = p.props;
    if (p.type === "anchor") return [v.x, v.y];
    if (p.type === "cart") return [q[at(id, "x")], v.y];
    const [X, Y] = place(p.parent, q),
      host = by.get(p.parent).type,
      body = host === "cart" || host === "slider",
      x = X + (body ? v.ox : 0),
      y = Y + (body ? v.oy : 0);
    if (p.type === "slider") {
      const s = q[at(id, "u")];
      return v.dir === 1 ? [x, y + s] : v.dir === 2 ? [x + s, y + q[at(id, "v")]] : [x + s, y]; // prettier-ignore
    }
    const L = p.type === "rod" ? v.l : q[at(id, "r")],
      t = q[at(id, "th")];
    return [x + L * sin(t), y - L * cos(t), x, y];
  };
  // each mass with its place; a uniform rod is exactly 1/6 at each end and 2/3 in the middle
  const masses = (q) =>
    parts.flatMap((p) => {
      if (!["cart", "slider", "rod", "elastic"].includes(p.type)) return [];
      const [x, y, a, b] = place(p.id, q),
        v = p.props,
        own = [[v.M ?? v.m, x, y]];
      if (p.type === "rod" && v.mr) own.push([v.mr / 6, x, y], [v.mr / 6, a, b], [(2 * v.mr) / 3, (x + a) / 2, (y + b) / 2]); // prettier-ignore
      return own;
    });
  const V = (q) => {
    let e = 0;
    for (const [m, , y] of masses(q)) e += m * g * y;
    for (const p of parts) {
      const v = p.props;
      if (p.type === "slider") e += (v.k * q[at(p.id, "u")] ** 2) / 2 + (v.dir === 2 ? (v.ky * q[at(p.id, "v")] ** 2) / 2 : 0); // prettier-ignore
      if (p.type === "elastic") e += (v.k * (q[at(p.id, "r")] - v.l0) ** 2) / 2;
      if (p.type === "spring") e += (v.k * ((p.other ? q[at(p.other, "x")] - q[at(p.parent, "x")] : q[at(p.parent, "x")] - v.d) - v.s) ** 2) / 2; // prettier-ignore
    }
    return e;
  };
  const F = new Float64Array(n); // damping
  const drag = (c, ...ends) => {
    const v = ends.reduce((s, [i, k]) => s + k * w[i], 0);
    for (const [i, k] of ends) F[i] -= c * k * v;
  };
  for (const p of parts) {
    const v = p.props;
    if (p.type === "cart") drag(v.b, [at(p.id, "x"), 1]);
    if (p.type === "slider") {
      drag(v.c, [at(p.id, "u"), 1]);
      if (v.dir === 2) drag(v.cy, [at(p.id, "v"), 1]);
    }
    if (p.type === "elastic") drag(v.c, [at(p.id, "r"), 1]);
    if (p.type === "spring") drag(v.c, ...(p.other ? [[at(p.other, "x"), 1], [at(p.parent, "x"), -1]] : [[at(p.parent, "x"), 1]])); // prettier-ignore
    if (p.type === "rod") {
      // a hinge rubs against what carries it: here only another bob turns
      const h = by.get(p.parent),
        own = h.type === "rod" || h.type === "elastic";
      drag(v.b, [at(p.id, "th"), 1], ...(own && HINGE ? [[at(h.id, "th"), -1]] : [])); // prettier-ignore
    }
  }
  // differences of the sixth order
  const C = [[1, 3 / 4], [2, -3 / 20], [3, 1 / 60]], // prettier-ignore
    h = 4e-3;
  const along = (f, i, k) => {
    const x = Float64Array.from(q);
    x[i] += k * h;
    return f(x);
  };
  const m0 = masses(q),
    J = [...q].map((_, i) => {
      const out = m0.map(() => [0, 0]);
      for (const [k, c] of C) {
        const a = along(masses, i, k),
          b = along(masses, i, -k);
        out.forEach((o, j) => {
          o[0] += (c / h) * (a[j][1] - b[j][1]);
          o[1] += (c / h) * (a[j][2] - b[j][2]);
        });
      }
      return out;
    });
  // r̈ with q̈ = 0: the second derivative along the motion
  const go = (k) => masses(q.map((x, i) => x + k * h * w[i])),
    D2 = [[1, 3 / 2], [2, -3 / 20], [3, 1 / 90]], // prettier-ignore
    acc = m0.map(([, x, y]) => [(-49 / 18 / h / h) * x, (-49 / 18 / h / h) * y]); // prettier-ignore
  for (const [k, c] of D2)
    for (const s of [k, -k])
      go(s).forEach(([, x, y], j) => {
        acc[j][0] += (c / h / h) * x;
        acc[j][1] += (c / h / h) * y;
      });
  const M = [...q].map((_, i) => [...q].map((_, j) => m0.reduce((s, [m], a) => s + m * (J[i][a][0] * J[j][a][0] + J[i][a][1] * J[j][a][1]), 0))), // prettier-ignore
    b = [...q].map((_, i) => {
      let dV = 0;
      for (const [k, c] of C) dV += (c / h) * (along(V, i, k) - along(V, i, -k)); // prettier-ignore
      return F[i] - dV - m0.reduce((s, [m], a) => s + m * (J[i][a][0] * acc[a][0] + J[i][a][1] * acc[a][1]), 0); // prettier-ignore
    });
  return E.solve(M, b);
}
const HINGE = true;

const far = (a, b) => {
  let most = 0,
    size = 1;
  for (let i = 0; i < a.length; i++) {
    most = max(most, abs(a[i] - b[i]));
    size = max(size, abs(b[i]));
  }
  return a.length === b.length && most === most ? most / size : Infinity;
};
const worst = {},
  wrong = [],
  counts = {};
const note = (law, off, within, seed) => {
  counts[law] = (counts[law] ?? 0) + 1;
  worst[law] = max(worst[law] ?? 0, off);
  if (!(off <= within)) wrong.push([law, seed, off]);
};
const accel = (P, q, w) => {
  const z = new Float64Array(P.n);
  return P.accel(q, w, z) ? z : null;
};
let empty = 0;
for (let k = 0; k < MANY; k++)
  for (const plain of [true, false]) {
    const seed = FIRST + k,
      parts = make(seed, plain),
      sys = E.derive(structuredClone(parts), g, ENV),
      P = E.program(sys),
      n = P.n;
    if (!n) {
      empty++;
      continue;
    }
    const [q, w] = shake(sys, parts, seed),
      tag = `${seed}${plain ? " plain" : ""}`,
      z = accel(P, q, w);
    if (!z) {
      note("an acceleration is found", Infinity, 0, tag);
      continue;
    }
    if (plain) note("d'Alembert by hand", far(z, byHand(parts, sys, q, w) ?? []), 2e-6, tag); // prettier-ignore
    if (!sys.opaque.some((o) => o.kind !== "dipole"))
      note("fast and written-out", far(z, E.accel(E.numeric(sys), q, w)), 1e-6, tag); // prettier-ignore
    // energy: along the motion for a moment, and by the watts
    const o = new Float64Array(3),
      H = (s) => (P.aux(q.map((x, i) => x + s * w[i] + (s * s * z[i]) / 2), w.map((x, i) => x + s * z[i]), o), o[0]); // prettier-ignore
    const at = (h) => {
      let rate = 0;
      for (const [m, c] of [[1, 3 / 4], [2, -3 / 20], [3, 1 / 60]]) rate += (c / h) * (H(m * h) - H(-m * h)); // prettier-ignore
      return rate;
    };
    // a long step tells little of magnets that nearly touch, a short one has few digits
    const rates = [at(1e-3), at(2e-4), at(5e-5), at(1e-5)];
    P.aux(q, w, o);
    note("energy, by the watts", Math.min(...rates.map((x) => abs(x - o[2] + 2 * o[1]))) / max(1, abs(o[0]), abs(o[2]), abs(2 * o[1])), 2e-6, tag); // prettier-ignore
    // the parts in another order, those that carry still first
    const r = dice(seed * 7 + 3),
      left = structuredClone(parts),
      other = [],
      there = new Set();
    while (left.length) {
      const can = left.filter((p) => (!p.parent || there.has(p.parent)) && (!p.other || there.has(p.other))), // prettier-ignore
        p = can[Math.floor(r() * can.length)];
      left.splice(left.indexOf(p), 1);
      other.push(p);
      there.add(p.id);
    }
    const s2 = E.derive(other, g, ENV),
      where = s2.coords.map((c) => sys.coords.findIndex((d) => d.part === c.part && d.slot === c.slot)), // prettier-ignore
      z2 = accel(E.program(s2), Float64Array.from(where, (i) => q[i]), Float64Array.from(where, (i) => w[i])); // prettier-ignore
    note("another order of the parts", z2 ? far(z2, where.map((i) => z[i])) : Infinity, 1e-8, tag); // prettier-ignore
    // the mirror: only for what has no left and right of its own
    if (plain) {
      const back = structuredClone(parts);
      for (const p of back) {
        if (p.props.ox) p.props.ox *= -1;
        if (p.props.x) p.props.x *= -1;
        if (p.type === "spring") {
          if (p.other) [p.parent, p.other] = [p.other, p.parent];
          else {
            p.props.d *= -1;
            p.props.side = 1;
          }
        }
      }
      const s3 = E.derive(back, g, ENV),
        flip = sys.coords.map((c) => (c.slot === "r" || c.slot === "v" || (c.slot === "u" && parts.find((p) => p.id === c.part).props.dir === 1) ? 1 : -1)), // prettier-ignore
        z3 = accel(E.program(s3), q.map((x, i) => flip[i] * x), w.map((x, i) => flip[i] * x)); // prettier-ignore
      note("mirrored", z3 ? far(z3.map((x, i) => flip[i] * x), z) : Infinity, 1e-8, tag); // prettier-ignore
    }
  }
// 6. whole runs with all that hits, slides, rubs and blows: energy still adds up, and nothing blows up
for (let k = 0; k < MANY / 5; k++) {
  const seed = FIRST + k,
    r = dice(seed + 991),
    parts = make(seed, false),
    more = (type, props, extra = {}) => parts.push({ id: `p${parts.length}`, type, ...extra, props: filled(type, props) }); // prettier-ignore
  more("ground", { y: -4, mu: +(0.7 * r()).toFixed(2), e: +(0.8 * r()).toFixed(2) }); // prettier-ignore
  for (let i = 0; i < 3 * r(); i++) more("ball", { m: +(0.2 + 2 * r()).toFixed(2), R: +(0.08 + 0.2 * r()).toFixed(2) }); // prettier-ignore
  for (const p of parts) {
    if ((p.type === "rod" || p.type === "elastic") && r() < 0.3) p.props.Tc = +r().toFixed(2); // prettier-ignore
    if (p.type === "slider" && r() < 0.4) Object.assign(p.props, { mus: 0.3, muk: 0.2 }); // prettier-ignore
    if (p.type === "cart" && r() < 0.4) p.props.crr = 0.02;
  }
  const sys = E.derive(parts, g, { air: r() < 0.5 ? 1.2 : 0, wind: r() < 0.3 ? 3 : 0, collide: true }), // prettier-ignore
    P = E.program(sys);
  if (!P.n) continue;
  const [q, w] = shake(sys, parts, seed),
    o = new Float64Array(3);
  sys.coords.forEach((c, i) => {
    const p = parts.find((p) => p.id === c.part);
    if (p.type === "ball" && c.slot !== "turn") q[i] = 6 * r() - (c.slot === "y" ? 1 : 3); // prettier-ignore
  });
  const need = E.stepsFor(P, q, w),
    rate = max(2880, need);
  // what starts inside something else, or is too stiff to run here, says nothing
  if (P.touching(q) || !(rate < 2e4)) continue;
  P.aux(q, w, o);
  const E0 = o[0];
  let got = 0,
    gone = 0,
    moved = 1;
  for (let i = 0; i < 3 * rate; i++) {
    const [a, b] = P.rk4(q, w, 1 / rate);
    got += a;
    gone += b;
    moved += abs(a) + abs(b);
  }
  P.aux(q, w, o);
  E.impact.left = 0;
  note("energy over whole runs", abs(o[0] - E0 - got + gone) / max(1, abs(E0), moved), 1e-3, seed); // prettier-ignore
}
for (const law in worst) {
  const b = wrong.filter((x) => x[0] === law);
  console.log(b.length ? "BAD" : "ok ", `${law}: ${counts[law]} machines, worst ${worst[law].toExponential(1)}${b.length ? `; ${b.length} wrong, seeds ${b.slice(0, 8).map((x) => `${x[1]} (${x[2].toExponential(0)})`).join(", ")}` : ""}`); // prettier-ignore
}
console.log(`${Object.keys(worst).length - new Set(wrong.map((x) => x[0])).size} right, ${new Set(wrong.map((x) => x[0])).size} wrong${empty ? `; ${empty} had nothing that moves` : ""}`); // prettier-ignore
process.exit(wrong.length ? 1 : 0);
