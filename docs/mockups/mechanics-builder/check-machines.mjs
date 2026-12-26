// Machines against paper: dry friction that holds and slides, hinges that rub on what carries them,
// loads that follow what swings on top, mirrored sheets, stops found to the last digits.
// None of the answers is taken from the engine's own code.
//   node docs/mockups/mechanics-builder/check-machines.mjs
import { readFileSync } from "fs";
import vm from "vm";
const E = vm.runInThisContext(
    `(() => {${readFileSync(new URL("./engine.js", import.meta.url), "utf8")};return MechEngine})()`
  ),
  g = 9.81,
  { sin, cos, asin, PI, sqrt } = Math;
let ok = 0,
  bad = 0;
const is = (name, seen, answer, within, size = Math.abs(answer) || 1) => {
  const off = Math.abs(seen - answer) / size,
    right = off <= within;
  if (right) ok++;
  else bad++;
  console.log(
    right ? "ok " : "BAD",
    `${name}: ${+(+seen).toPrecision(9)}, answer ${+(+answer).toPrecision(9)}, off ${off.toExponential(1)}`
  );
};
let id = 0;
const part = (type, parent, props = {}) => ({
  id: `p${id++}`,
  type,
  ...(parent && { parent: parent.id ?? parent }),
  props: {
    ...Object.fromEntries(
      Object.entries(E.PARTS[type].props).map(([k, s]) => [k, s.def])
    ),
    ...props,
  },
});
/** start: [part, slot, q, q̇] */
function machine(parts, start = [], { G = g, ...env } = {}) {
  const sys = E.derive(structuredClone(parts), G, {
      air: 0,
      wind: 0,
      collide: true,
      ...env,
    }),
    P = E.program(sys),
    at = (b, slot) =>
      sys.coords.findIndex((c) => c.part === b.id && c.slot === slot),
    q = new Float64Array(P.n),
    w = new Float64Array(P.n),
    z = new Float64Array(P.n);
  for (const [b, slot, x, v = 0] of start) {
    q[at(b, slot)] = x;
    w[at(b, slot)] = v;
  }
  return {
    P,
    sys,
    q,
    w,
    at,
    accel: () => (P.accel(q, w, z), z),
    energy() {
      const o = new Float64Array(3);
      P.aux(q, w, o);
      return o[0];
    },
    /** [work in, work lost] */
    run(T, rate = 2880, each) {
      const N = Math.round(T * rate),
        sum = [0, 0];
      for (let i = 0; i < N; i++) {
        const [a, b] = P.rk4(q, w, T / N);
        sum[0] += a;
        sum[1] += b;
        each?.((i + 1) * (T / N));
      }
      return sum;
    },
  };
}
const channel = (props) =>
  part("cart", null, { fixed: 1, fx: 0, fy: 0, w: 60, h: 6, ...props });

// ---------------------------------------------------------------- holding
for (const f of [0.5, 0.99, 0.9999]) {
  const c = channel(),
    s = part("slider", c, { m: 2, k: 100, mus: 0.5, muk: 0.3 }),
    x = (f * 0.5 * 2 * g) / 100,
    m = machine([c, s], [[s, "u", x]]);
  m.run(10);
  is(
    `a block pulled at ${f} of μs N has moved after 10 s, m`,
    m.q[0] - x,
    0,
    1e-12
  );
}
{
  const c = channel(),
    s = part("slider", c, { m: 2, k: 100, mus: 0.5, muk: 0.3 }),
    x = (1.0001 * 0.5 * 2 * g) / 100,
    m = machine([c, s], [[s, "u", x]]);
  m.run(10);
  // half a swing about the balance, then it holds again. At its 0.07 mm/s μ has fallen by
  // 0.2 (0.07/50)², which is 0.8 % of what pulls it: so much may the answer be off
  is(
    "  and pulled at 1.0001 of it, it goes, m",
    x - m.q[0],
    (2 * 0.0001 * 0.5 * 2 * g) / 100,
    8e-3
  );
}
{
  const a = part("anchor", null, { x: 0, y: 0 }),
    r = part("rod", a, { l: 1, m: 1, Tc: 2 }),
    th = asin((0.999 * 1.25 * 2) / g),
    m = machine([a, r], [[r, "th", th]]);
  m.run(10);
  is("a dry bearing holds a pendulum up, rad", m.q[0], th, 1e-12);
}
{
  const p = part("pulley", null, { m1: 2, m2: 1.9, R: 0.4, Tc: 0.32, b: 0 }),
    m = machine([p]);
  m.run(3);
  // 0.1 g · 0.4 m = 0.392 N·m, against 1.25 · 0.32 = 0.4 N·m
  is("a dry bearing holds an uneven Atwood machine", m.w[0], 0, 1e-12);
}

// ---------------------------------------------------------------- sliding
{
  const c = channel(),
    s = part("slider", c, { m: 2, k: 0, mus: 0.3, muk: 0.3 }),
    m = machine([c, s], [[s, "u", 0, 2]]),
    [, lost] = m.run(1);
  is("a block slides v²/(2μg) and stops, m", m.q[0], 4 / (0.6 * g), 1e-10);
  is("  its energy has become heat, J", lost, 4, 1e-10);
  is("  and it stands still, m/s", m.w[0], 0, 0);
}
{
  // on a spring, each half swing is a cosine about ±μN/k and 2μN/k shorter than the one before
  const c = channel(),
    k = 100,
    d = (0.1 * 2 * g) / k,
    s = part("slider", c, { m: 2, k, mus: 0.1, muk: 0.1 }),
    T = PI / sqrt(k / 2);
  for (const n of [1, 5, 10]) {
    const m = machine([c, s], [[s, "u", 0.5]]);
    m.run(n * T);
    is(
      `on a spring, after ${n} half swings, m`,
      m.q[0],
      (-1) ** n * (0.5 - 2 * n * d),
      1e-9,
      0.5
    );
  }
}
{
  // two blocks, one on the other, both rubbing: they go together, or the upper one slips
  const c = channel(),
    a = part("slider", c, { m: 2, k: 50, mus: 0.1, muk: 0.1 }),
    b = part("slider", a, { m: 1, k: 0, mus: 0.3, muk: 0.3, oy: 0.5 }),
    slow = machine([c, a, b], [[a, "u", 0.2]]),
    fast = machine([c, a, b], [[a, "u", 1.2]]);
  let z = slow.accel();
  is("two blocks go together, m/s²", z[0], -(10 - 0.3 * g) / 3, 1e-12);
  is("  the upper one on the lower", z[1], 0, 1e-12);
  z = fast.accel();
  is("pulled harder the upper one gets μg", z[0] + z[1], -0.3 * g, 1e-12);
  is("  and the lower one", z[0], -(60 - 0.6 * g) / 2, 1e-12);
}
{
  // a cart that rolls with a pendulum on it: N = (M + m)g + ml(θ̇² cos θ + θ̈ sin θ)
  const M = 2,
    m = 1.5,
    mu = 0.03,
    c = part("cart", null, { M, crr: mu }),
    r = part("rod", c, { l: 1, m }),
    f = ([, t, v, o]) => {
      const s = sin(t),
        k = cos(t),
        A = [
          [M + m, m * k + mu * m * s],
          [k, 1],
        ],
        b = [m * o * o * s - mu * ((M + m) * g + m * o * o * k), -g * s],
        D = A[0][0] * A[1][1] - A[0][1] * A[1][0];
      return [
        v,
        o,
        (b[0] * A[1][1] - A[0][1] * b[1]) / D,
        (A[0][0] * b[1] - A[1][0] * b[0]) / D,
      ];
    },
    T = 0.35,
    N = 4000,
    h = T / N,
    to = (a, b, k) => a.map((x, j) => x + k * b[j]);
  let y = [0, 1.2, 3, 0];
  for (let i = 0; i < N; i++) {
    const k1 = f(y),
      k2 = f(to(y, k1, h / 2)),
      k3 = f(to(y, k2, h / 2)),
      k4 = f(to(y, k3, h));
    y = y.map((x, j) => x + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
  }
  const q = machine(
      [c, r],
      [
        [c, "x", 0, 3],
        [r, "th", 1.2],
      ]
    ),
    E0 = q.energy(),
    [, lost] = q.run(T),
    [t, o] = [q.q[1], q.w[1]],
    al = q.accel()[1];
  is("a rolling cart that carries a pendulum, m", q.q[0], y[0], 1e-10);
  is("  the pendulum, rad", t, y[1], 1e-10);
  is(
    "  the load on its wheels, N",
    q.P.rubs(q.q, q.w)[0].N,
    (M + m) * g + m * (o * o * cos(t) + al * sin(t)),
    1e-12
  );
  is("  energy kept and lost, J", q.energy() + lost, E0, 1e-12);
}
{
  // in a bowl the bend presses it down too: N = M(g cos φ + aφ̇²)
  const c = part("cart", null, {
      M: 5,
      Rb: 4,
      cx: 0,
      cy: 4,
      crr: 0.02,
      rw: 0.1,
      h: 0.5,
      w: 1,
    }),
    m = machine([c], [[c, "phi", 0.4, 1.5]]),
    a = 4 - 0.1 - 0.25 - (1 / 32 + 0.1);
  is(
    "the load of a cart in a bowl, N",
    m.P.rubs(m.q, m.w)[0].N,
    5 * (g * cos(0.4) + a * 2.25),
    1e-12
  );
}

// ---------------------------------------------------------------- hinges rub on what carries them
for (const [name, props] of [
  ["dry", { Tc: 1 }],
  ["viscous", { b: 1 }],
]) {
  const a = part("anchor", null, { x: 0, y: 0 }),
    r = part("rod", a, { l: 1, m: 1 }),
    s = part("rod", r, { l: 1, m: 1, ...props }),
    m = machine(
      [a, r, s],
      [
        [r, "th", 0, 1],
        [s, "th", 0, 3],
      ],
      { G: 1e-12 }
    ),
    spin = () => 2 * m.w[0] + m.w[1] + cos(m.q[0] - m.q[1]) * (m.w[0] + m.w[1]),
    L = spin();
  m.run(4);
  is(`a ${name} hinge between two bars keeps their spin`, spin(), L, 1e-10);
}
{
  const ge = part("gears", null, { r1: 0.5, r2: 0.8, m1: 0, m2: 2, k: 0 }),
    r = part("rod", ge, { l: 1, m: 1, b: 1 }),
    m = machine([ge, r], [[ge, "psi", 0, 4]], { G: 1e-12 });
  m.run(30);
  // I = ½·2·0.8² = 0.64 takes the bob's 1 kg·m² along
  is("a gear drags what is hinged on it, rad/s", m.w[1], 2.56 / 1.64, 1e-9);
}

// ---------------------------------------------------------------- lying still
{
  // a sheet opened again with a ball at rest on the ground: it lies there
  const f = part("ground", null, { y: 0, e: 0.5 }),
    b = part("ball", null, { m: 1, R: 0.1 }),
    m = machine(
      [f, b],
      [
        [b, "x", 0],
        [b, "y", 0.1 - g / 600 ** 2],
      ]
    );
  m.run(1);
  is("a ball saved at rest still lies on the ground, m", m.q[1], 0.1, 1e-3);
}

// ---------------------------------------------------------------- a mirrored sheet moves mirrored
{
  const build = (s) => {
    const a = part("anchor", null, { x: s * 0.4, y: 3 }),
      r = part("rod", a, { l: 1.2, m: 1, mr: 0.4, Tc: 0.3, b: 0.1 }),
      e = part("elastic", r, { l0: 0.8, k: 60, m: 0.6, c: 0.3 }),
      c = part("cart", null, { M: 3, y: -2, crr: 0.01, b: 0.2 }),
      sl = part("slider", c, {
        k: 60,
        ox: s * 0.1,
        oy: 0.3,
        mus: 0.15,
        muk: 0.1,
      }),
      up = part("slider", c, {
        k: 200,
        dir: 1,
        ox: s * 0.3,
        mus: 0.2,
        muk: 0.1,
      }),
      rr = part("rod", sl, { l: 0.7, m: 0.5, Tc: 0.2 }),
      w = part("spring", c, { k: 30, s: 2, d: -3 * s, side: s > 0 ? 0 : 1 }),
      ge = part("gears", null, {
        r1: 0.4,
        r2: 0.7,
        x: s > 0 ? 0 : -2.2,
        y: 8,
        k: 5,
      }),
      gr = part("rod", ge, { l: 1, m: 0.5, ox: s * 0.4, oy: 0.1, Tc: 0.1 }),
      pu = part("pulley", null, {
        x: s * 6,
        m1: s > 0 ? 2 : 1.3,
        m2: s > 0 ? 1.3 : 2,
        Tc: 0.4,
      }),
      pr = part("rod", `${pu.id}:${s > 0 ? "a" : "b"}`, { l: 0.5, m: 0.3 }),
      m = machine(
        [a, r, e, c, sl, up, rr, w, ge, gr, pu, pr],
        [
          [r, "th", s * 1.1, s * 0.5],
          [e, "th", s * -0.4],
          [e, "r", 0.9],
          [c, "x", s * 0.5, s],
          [sl, "u", s * 0.1],
          [up, "u", 0.03],
          [rr, "th", s * 0.8],
          [ge, "psi", s * 0.7],
          [gr, "th", s * -0.3],
          [pr, "th", s * 0.6],
        ],
        { air: 1.2, wind: s * 2 }
      );
    return [m, m.at(e, "r"), m.at(up, "u")];
  };
  const [A, ...same] = build(1),
    [B] = build(-1),
    E0 = A.energy(),
    [gain, lost] = A.run(3);
  B.run(3);
  is(
    "a sheet and its mirror image, farthest apart after 3 s",
    Math.max(
      ...[...A.q].map((x, i) =>
        Math.abs(x + (same.includes(i) ? -1 : 1) * B.q[i])
      )
    ),
    0,
    1e-10
  );
  is("  energy kept, lost and gained, J", A.energy() - gain + lost, E0, 1e-5);
}

// ---------------------------------------------------------------- precise mode goes through stops
{
  const c = channel(),
    k = 100,
    s = part("slider", c, { m: 2, k, mus: 0.1, muk: 0.1 }),
    m = machine([c, s]),
    T = 1.5,
    { y } = E.ddGBS(
      m.P,
      [
        [0.5, 0],
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
      ],
      T,
      1e-25
    ),
    half = PI / sqrt(k / 2),
    n = Math.floor(T / half),
    d = (0.1 * 2 * g) / k;
  is(
    "precise mode through three stops, m",
    y[0][0],
    (-1) ** n * ((0.5 - (2 * n + 1) * d) * cos((T - n * half) * sqrt(50)) + d),
    1e-14
  );
}
// ---------------------------------------------------------------- the track with runners (extra.js)
{
  const src = readFileSync(new URL("extra.js", import.meta.url), "utf8"),
    { KINDS } = new Function(
      "g",
      `${src.slice(0, src.indexOf("\n})();") + 6)}return Extra;`
    )(9.81),
    G = 9.81;
  /** lets one runner go down a track until it is there, or for t seconds */
  const run = (runs, props, t = 20, dt = 1 / 60) => {
    const c = {
        props: { w: 4, h: 2, R: 0.5, r: 0.1, mu: 0.5, runs, ...props },
      },
      S = KINDS.track.fresh(c);
    while (S.t < t - 1e-9 && !S.runs[0].done) KINDS.track.step(c, S, dt);
    return S.runs[0];
  };
  // w 4, h 2: a slope of L = √20, sin θ = 1/√5, cos θ = 2/√5
  const L = Math.sqrt(20),
    si = 1 / Math.sqrt(5),
    co = 2 / Math.sqrt(5),
    down = (a) => Math.sqrt((2 * L) / a);
  let q = run("block", { mu: 0.55 }, 5);
  is(
    "a block on a slope of 0.5, μ = 0.55, creeps in 5 s, m",
    q.p * L,
    0,
    1e-12
  );
  q = run("block", { mu: 0.3 });
  is("  μ = 0.3: down after, s", q.time, down(G * (si - 0.3 * co)), 1e-6);
  q = run("ball", { mu: 0.5 });
  is(
    "a solid ball that rolls: down after, s",
    q.time,
    down((5 / 7) * G * si),
    1e-6
  );
  q = run("hoop", { mu: 0.1 });
  is(
    "a hoop that slips, μ = 0.1: down after, s",
    q.time,
    down(G * (si - 0.1 * co)),
    1e-6
  );
  is("  and it turns with, 1/s", q.om, (0.1 * G * co * q.time) / 0.1, 1e-4);
  // the cycloid is the fastest: from the cusp to angle a in a √(R/g); it starts a hair below the cusp
  q = run("block", { shape: "fastest", mu: 0 });
  {
    let [a, b] = [1e-6, 2 * Math.PI - 1e-6];
    for (let i = 0; i < 80; i++) {
      const m = (a + b) / 2;
      (m - Math.sin(m)) / (1 - Math.cos(m)) < 2 ? (a = m) : (b = m);
    }
    const Rc = 2 / (1 - Math.cos(a));
    is(
      "down the cycloid without friction, s",
      q.time,
      a * Math.sqrt(Rc / G),
      2e-3
    );
  }
  // (down a wall it would slip first: nothing presses it on)
  q = run("ball", { shape: "own", f: "0.5(x-2)^2", w: 2, mu: 10 });
  is(
    "a ball that rolls 2 m down a curve: speed, m/s",
    q.v,
    Math.sqrt((10 / 7) * G * 2),
    1e-6
  );
  // over the top of a loop of radius R a block needs v² = gR, so h = 2.5 R
  q = run("block", { shape: "loop", h: 1.26, mu: 0 });
  is(
    "from 2.52 R a block goes round the loop: it arrives with, m/s",
    q.v,
    Math.sqrt(2 * G * 1.26),
    1e-4
  );
  q = run("block", { shape: "loop", h: 1, mu: 0 }, 5);
  is(
    "  from 2 R it falls off: it has less",
    q.v < Math.sqrt(2 * G) - 0.1 ? 1 : 0,
    1,
    0
  );
  // off a round hill of radius 1 it goes where cos φ = 2/3 of what it was at the start, with v² = g cos φ
  q = run("block", { shape: "own", f: "sqrt(1-(x+0.2)^2)", w: 0.79, mu: 0 }, 3);
  is(
    "off a round hill: it flies on with, m/s",
    q.vx ?? 0,
    Math.sqrt(G * ((2 / 3) * Math.sqrt(0.96)) ** 3),
    1e-6
  );
}
// ---------------------------------------------------------------- the written-out triangle
{
  // M = A Aᵀ + 1 with holes, of several machines at once and in mixed order: does M z = −b hold?
  let seed = 11,
    worst = 0,
    again = 0,
    refused = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let go = 0; go < 60; go++) {
    const n = 2 + (go % 40),
      M = new Float64Array(n * n),
      places = [],
      b = Float64Array.from({ length: n }, () => rnd() - 0.5),
      sum = new Float64Array(n).fill(0.1);
    // sure to be positive: every diagonal is more than the rest of its row
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        // two or three machines, by what is left of i over 3; one long one when go is large
        if ((go % 2 && i % 3 !== j % 3) || rnd() < 0.5) continue;
        const v = 2 * rnd() - 1;
        M[i * n + j] = M[j * n + i] = v;
        sum[i] += Math.abs(v);
        sum[j] += Math.abs(v);
        places.push([i, j]);
      }
    for (let i = 0; i < n; i++) {
      M[i * n + i] = sum[i];
      places.push([i, i]);
    }
    const L = new Float64Array(n * n),
      ts = E.triangular(n, places, true),
      left = (z, b) =>
        Math.max(
          ...b.map((x, i) => {
            let s = x;
            for (let j = 0; j < n; j++) s += M[i * n + j] * z[j];
            return Math.abs(s);
          })
        ),
      z = new Float64Array(n),
      c = b.map((x) => 1 - x);
    if (!ts.every((t) => t.both(M, b, z, L))) worst = 1;
    worst = Math.max(worst, left(z, b));
    for (const t of ts) t.solve(M, c, z, L);
    again = Math.max(again, left(z, c));
    M[0] = -1;
    if (!ts.every((t) => t.both(M, b, z, L))) refused++;
  }
  is("60 mass matrices with holes: M z + b, largest", worst, 0, 1e-13);
  is("  solved again with another load", again, 0, 1e-13);
  is("  a pivot that is not positive is refused", refused, 60, 0);
}
// ---------------------------------------------------------------- dry friction, both ways of working it out
{
  let seed = 3,
    off = 0,
    felt = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    R = (a, b) => a + (b - a) * rnd(),
    num = {
      add: (a, b) => a + b,
      sub: (a, b) => a - b,
      mul: (a, b) => a * b,
      div: (a, b) => a / b,
      c: (x) => x,
      n: (x) => x,
    };
  for (let go = 0; go < 20000; go++) {
    const n = 1 + Math.floor(R(0, 5)),
      K = 1 + Math.floor(R(0, 4)),
      line = (a, b) => Float64Array.from({ length: n }, () => R(a, b)),
      dry = Array.from({ length: K }, () => {
        const torque = rnd() < 0.3 ? R(0.1, 2) : undefined,
          i = Math.floor(R(0, n));
        return {
          i,
          minus: i && rnd() < 0.5 ? [i - 1] : [],
          reach: R(0.1, 2),
          mus: R(0.3, 0.9),
          muk: R(0.05, 0.3),
          torque,
          load: torque ? undefined : {},
          both: rnd() < 0.5,
        };
      }),
      mode = dry.map(() => Math.floor(R(0, 3)) - 1),
      flat = Float64Array.from({ length: K * (n + 1) }, () => R(-3, 12)),
      at = dry.map((_, k) => k * (n + 1)),
      Y = dry.map(() => line(-0.3, 1)),
      z = line(-5, 5),
      w = line(-1, 1),
      z2 = z.slice(),
      a = E.dryForces(
        num,
        dry,
        mode,
        dry.map((s, k) =>
          s.load ? [...flat.subarray(at[k], at[k] + n + 1)] : []
        ),
        Y,
        z,
        w
      ),
      b = E.dryNumbers(dry, mode, flat, at, Y, z2, w, E.dryRoom(K));
    if (a.some(([F]) => F)) felt++;
    if (
      a.some((r, k) => r.some((x, i) => x !== b[k][i])) ||
      z.some((x, i) => x !== z2[i])
    )
      off++;
  }
  is("dry friction in plain numbers, unlike the other", off, 0, 0);
  is("  of 20000 tries, with friction in", felt > 19000 ? 1 : felt, 1, 0);
}
// a ball let go above the ground: what it keeps of its speed, and that it then lies still
for (const e of [0, 0.05, 0.2, 0.5]) {
  const ball = part("ball", null, { m: 1, R: 0.1 }),
    sys = E.derive(
      structuredClone([part("ground", null, { y: 0, e }), ball]),
      g,
      { air: 0, wind: 0, collide: true }
    ),
    P = E.program(sys),
    y = sys.coords.findIndex((c) => c.slot === "y"),
    q = new Float64Array(sys.coords.length),
    w = new Float64Array(sys.coords.length),
    o = new Float64Array(3),
    energy = () => (P.aux(q, w, o), o[0]);
  q[y] = 1;
  const E0 = energy();
  let down = 0,
    up = 0,
    lost = 0,
    moves = 0;
  for (let i = 0; i < 6 * 2880; i++) {
    lost += P.rk4(q, w, 1 / 2880)[1];
    if (!up) down = Math.min(down, w[y]);
    up = Math.max(up, w[y]);
    if (i > 5 * 2880) moves = Math.max(moves, Math.abs(w[y]));
  }
  // a dead one keeps less than a fiftieth
  is(`bounce ${e}: speed kept`, -up / down, e, 0.02);
  is("  and then lies still, m/s", moves, 0, 1e-12);
  is("  with its energy accounted for, J", energy() + lost, E0, 2e-5);
}
// a ball thrown flat along the ground slides, then rolls at 5/7 of its speed: 2/7 of its energy is
// heat. On a cart that is free to go, it leaves the sum of the momenta as it was
for (const on of ["ground", "cart"]) {
  const base =
      on === "ground"
        ? part("ground", null, { y: 0, mu: 0.4 })
        : part("cart", null, { M: 2, w: 9, h: 0.5, rw: 0.1 }),
    ball = part("ball", null, { m: 1, R: 0.2 }),
    sys = E.derive(structuredClone([base, ball]), g, {
      air: 0,
      wind: 0,
      collide: true,
    }),
    P = E.program(sys),
    n = sys.coords.length,
    at = (slot, p) =>
      sys.coords.findIndex((c) => c.slot === slot && c.part === p.id),
    q = new Float64Array(n),
    w = new Float64Array(n),
    o = new Float64Array(3),
    energy = () => (P.aux(q, w, o), o[0]),
    [x, y, turn] = ["x", "y", "turn"].map((s) => at(s, ball));
  q[y] = on === "ground" ? 0.2 : 0.45;
  w[x] = 3;
  const E0 = energy();
  let lost = 0;
  for (let i = 0; i < 2880; i++) lost += P.rk4(q, w, 1 / 2880)[1];
  // on the cart: v − V = Rω from ω = 5/(2R)(3 − v), 2V = 3 − v
  const v = on === "ground" ? 15 / 7 : 9 / 4,
    V = on === "ground" ? 0 : (3 - v) / 2;
  is(`a ball thrown along a ${on} ends at, m/s`, w[x], v, 1e-6);
  is("  and rolls without slipping, m/s", w[x] + w[turn] * 0.2, V, 1e-6);
  if (on === "cart") is("  the cart goes, m/s", w[at("x", base)], V, 1e-6);
  is("  with its energy accounted for, J", energy() + lost, E0, 2e-4);
}
// a stiff spring keeps its swing where something could touch it, and where something else does
for (const second of [false, true]) {
  const cart = part("cart", null, { M: 1, m: 0, b: 0, y: 0 }),
    list = [cart, part("spring", cart, { k: 518400, s: 3, d: -3, c: 0 })];
  if (second) list.push(part("cart", null, { M: 1, m: 0, y: 0 }));
  const P = E.program(E.derive(list, g, { air: 0, wind: 0, collide: true })),
    q = new Float64Array(P.n),
    w = new Float64Array(P.n);
  q[0] = 1;
  if (second) q[1] = 50;
  const N = Math.ceil(2 * Math.max(2880, E.stepsFor(P, q, w)));
  for (let i = 0; i < N; i++) P.rk4(q, w, 2 / N);
  is(
    `a stiff spring ${second ? "beside" : "without"} another cart, its energy after 2 s`,
    q[0] ** 2 + w[0] ** 2 / 518400,
    1,
    1e-5
  );
}
// a ball thrown at the middle of a hanging bar, whose mass is all at its end: there it is worth m l²/s²
for (const type of ["rod", "elastic"]) {
  const top = part("anchor", null, { x: 0, y: 0 }),
    bar =
      type === "rod"
        ? part("rod", top, { l: 2, m: 1, b: 0 })
        : part("elastic", top, { l0: 2, m: 1, k: 1e5, c: 0 }),
    ball = part("ball", null, { m: 0.5, R: 0.2 }),
    sys = E.derive([top, bar, ball], 0, { air: 0, wind: 0, collide: true }),
    P = E.program(sys),
    n = sys.coords.length,
    at = (p, slot) =>
      sys.coords.findIndex((c) => c.slot === slot && c.part === p.id),
    q = new Float64Array(n),
    w = new Float64Array(n),
    o = new Float64Array(3);
  if (type === "elastic") q[at(bar, "r")] = 2;
  q[at(ball, "x")] = -1;
  q[at(ball, "y")] = -1;
  w[at(ball, "x")] = 4;
  let lost = 0;
  P.aux(q, w, o);
  const E0 = o[0];
  for (let i = 0; i < 0.3 * 2880; i++) lost += P.rk4(q, w, 1 / 2880)[1];
  P.aux(q, w, o);
  // 0.5·4 = 0.5 v + 4 u at the middle, and u − v = ½·4
  is(
    `a ball thrown at a hanging ${type} comes back at, m/s`,
    w[at(ball, "x")],
    (2 - 8) / 4.5,
    2e-3
  );
  is("  with its energy accounted for, J", o[0] + lost, E0, 1e-3);
}
// and one that falls on a spring between a wall and a cart lies there in the end
{
  const cart = part("cart", null, { M: 5, y: 0, w: 1, h: 0.5 }),
    spring = part("spring", cart, { k: 50, s: 3, d: -3.5, c: 0 }),
    ball = part("ball", null, { m: 0.5, R: 0.2 }),
    sys = E.derive([cart, spring, ball], g, { air: 0, wind: 0, collide: true }),
    P = E.program(sys),
    at = (p, slot) =>
      sys.coords.findIndex((c) => c.slot === slot && c.part === p.id),
    q = new Float64Array(P.n),
    w = new Float64Array(P.n);
  q[at(ball, "x")] = -2;
  q[at(ball, "y")] = 2;
  for (let i = 0; i < 4 * 2880; i++) P.rk4(q, w, 1 / 2880);
  is(
    "a ball that falls on a level spring lies on it, m",
    q[at(ball, "y")],
    0.3,
    1e-3
  );
}
// a ball pressed into a hanging bar and slid past its free end: what was pressed in comes out again.
// Let go at once, as it used to be, it took all of that with it.
for (const [vx, vy, y] of [
  [25, 15, -0.95],
  [5, 40, -0.8],
  [12, 40, -1.05],
]) {
  const top = part("anchor", null, { x: 0, y: 0 }),
    bar = part("rod", top, { l: 1, m: 1, b: 0 }),
    ball = part("ball", null, { m: 0.5, R: 0.2 }),
    sys = E.derive([top, bar, ball], 0, { air: 0, wind: 0, collide: true }),
    P = E.program(sys),
    at = (slot) =>
      sys.coords.findIndex((c) => c.slot === slot && c.part === ball.id),
    q = new Float64Array(P.n),
    w = new Float64Array(P.n),
    o = new Float64Array(3);
  q[at("x")] = -0.3;
  q[at("y")] = y;
  w[at("x")] = vx;
  w[at("y")] = vy;
  P.aux(q, w, o);
  const E0 = o[0];
  let lost = 0;
  for (let i = 0; i < 1200; i++) lost += P.rk4(q, w, 1 / 14400)[1];
  P.aux(q, w, o);
  is(
    `a ball at ${vx}, ${vy} m/s slides off a bar's end, share left`,
    (o[0] + lost) / E0,
    1,
    1e-4
  );
}
// The wind's push is work from outside, and what rubs through the air is heat. Whatever the drag, a
// ball taken along from rest to v by a wind U was given mvU, and m v U - m v^2 / 2 of it is heat.
// m is the ball's and half that of the air it stands in the way of, which has to come along.
{
  const ball = part("ball", null, { m: 0.5, R: 0.2 }),
    sys = E.derive([ball], 0, { air: 1.2, wind: 8, collide: true }),
    P = E.program(sys),
    x = sys.coords.findIndex((c) => c.slot === "x"),
    q = new Float64Array(P.n),
    w = new Float64Array(P.n);
  const m = 0.5 + (1.2 * 4 * PI * 0.2 ** 3) / 3 / 2;
  let put = 0,
    heat = 0;
  for (let i = 0; i < 2 * 2880; i++) {
    const r = P.rk4(q, w, 1 / 2880);
    put += r[0];
    heat += r[1];
  }
  is("a wind puts in m v U, J", put, m * w[x] * 8, 1e-9);
  is(
    "  and what is rubbed is heat, J",
    heat,
    m * w[x] * 8 - (m * w[x] ** 2) / 2,
    1e-9
  );
  const was = w[x],
    D = P.ddAux(
      Array.from(q, (v) => [v, 0]),
      Array.from(w, (v) => [v, 0])
    );
  P.rk4(q, w, 1 / 2880);
  is(
    "  as in the precise sums: put in less heat is what speeds it up, W",
    D.pin[0] - 2 * D.D[0],
    0.5 * m * (w[x] ** 2 - was ** 2) * 2880,
    1e-3
  );
}
console.log(ok, "right,", bad, "wrong");
process.exit(bad ? 1 : 0);
