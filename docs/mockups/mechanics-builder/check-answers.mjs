// Problems whose answers are on paper: each is built from parts, run by the engine that runs the
// page, and compared with the formula. None of the formulas is taken from the engine's own code.
//   node docs/mockups/mechanics-builder/check-answers.mjs
import { createRequire } from "module";
import { readFileSync } from "fs";
import vm from "vm";
const need = createRequire(import.meta.url),
  Circuit = need("./circuit-core.js"),
  Frame = need("./frames-core.js"),
  Fields = need("./field-probe.js"),
  E = vm.runInThisContext(
    `(() => {${readFileSync(new URL("./engine.js", import.meta.url), "utf8")};return MechEngine})()`
  );
let ok = 0,
  bad = 0;
/** seen against the answer, to a share of it (or of `size`) */
const is = (name, seen, answer, within, size = Math.abs(answer) || 1) => {
  const off = Math.abs(seen - answer) / size,
    right = off <= within;
  if (right) ok++;
  else bad++;
  console.log(
    right ? "ok " : "BAD",
    `${name}: ${+seen.toPrecision(9)}, answer ${+answer.toPrecision(9)}, off ${off.toExponential(1)}`
  );
};
const g = 9.81,
  { PI, sqrt, sin, cos, exp, hypot } = Math;

// ---------------------------------------------------------------- machines
let id = 0;
const part = (type, parent, props = {}) => ({
  id: `p${id++}`,
  type,
  ...(parent && { parent: parent.id }),
  props: {
    ...Object.fromEntries(
      Object.entries(E.PARTS[type].props).map(([k, s]) => [k, s.def])
    ),
    ...props,
  },
});
/** start: {slot name of a part: [q, w]} */
function machine(parts, start = [], env = {}) {
  const sys = E.derive(structuredClone(parts), g, {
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
    const i = at(b, slot);
    if (i < 0)
      throw Error(`${b.type} has no ${slot}: ${sys.coords.map((c) => c.slot)}`);
    q[i] = x;
    w[i] = v;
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
    run(T, rate = 2880, each) {
      const N = Math.round(T * rate);
      for (let i = 0; i < N; i++) {
        P.rk4(q, w, T / N);
        if (each?.((i + 1) * (T / N)) === false) return;
      }
    },
  };
}
{
  // Atwood, with a pulley that has to be turned: a = g(m₁ − m₂)/(m₁ + m₂ + M/2)
  const a = part("anchor", null, { x: 0, y: 5 }),
    p = part("pulley", a, { M: 1, R: 0.4, b: 0 }),
    m = machine([a, p]),
    { a: ma = 2, b: mb = 1.5 } = {
      a: p.props.ma ?? p.props.m1,
      b: p.props.mb ?? p.props.m2,
    },
    i = 0;
  is(
    "Atwood with a heavy pulley, m/s²",
    Math.abs(m.accel()[i]),
    (g * (ma - mb)) / (ma + mb + 0.5),
    1e-12
  );
}
{
  // a pendulum let go from 2 rad: T = 4 √(l/g) K(sin 1), with K by the arithmetic-geometric mean
  const a = part("anchor", null, { x: 0, y: 0 }),
    r = part("rod", a, { l: 1.3, m: 0.7 }),
    m = machine([a, r], [[r, "th", 2]]);
  let x = 1,
    y = cos(1);
  for (let i = 0; i < 9; i++) [x, y] = [(x + y) / 2, sqrt(x * y)];
  const T = 4 * sqrt(1.3 / g) * (PI / 2 / x);
  let was = m.w[0],
    t0 = 0;
  const turns = [];
  m.run(3.2 * T, 2880, (t) => {
    const v = m.w[0];
    if (was < 0 !== v < 0 && turns.length < 6)
      turns.push(t0 + ((t - t0) * was) / (was - v));
    was = v;
    t0 = t;
  });
  is("period of a pendulum from 2 rad, s", (turns[4] - turns[0]) / 2, T, 1e-6);
}
{
  // two masses between three springs: ω² = k/m and 3k/m
  const k = 50,
    M = 2,
    A = part("cart", null, { M, y: 0, b: 0 }),
    B = part("cart", null, { M, y: 0, b: 0 }),
    s = [
      part("spring", A, { k, c: 0, s: 1, d: -2 }),
      { ...part("spring", A, { k, c: 0, s: 2 }), other: B.id },
      part("spring", B, { k, c: 0, s: 1, d: 2, side: 1 }),
    ];
  for (const [name, b, w2] of [
    ["together", 0.1, k / M],
    ["against each other", -0.1, (3 * k) / M],
  ]) {
    const m = machine(
        [A, B, ...s],
        [
          [A, "x", -1 + 0.1],
          [B, "x", 1 + b],
        ]
      ),
      T = 1.7;
    m.run(T);
    is(
      `two masses, three springs, moving ${name}, m`,
      m.q[m.at(A, "x")] + 1,
      0.1 * cos(sqrt(w2) * T),
      1e-8,
      0.1
    );
  }
}
{
  // a damped mass on a spring: x = e^(−γt)(cos ωt + γ/ω sin ωt)
  const c = part("cart", null, { M: 2, y: 0, b: 1.2 }),
    s = part("spring", c, { k: 30, c: 0.8, s: 2, d: -2 }),
    m = machine([c, s], [[c, "x", 0.5]]),
    G = 2 / 4,
    W = sqrt(15 - G * G);
  m.run(3);
  is(
    "damped oscillation after 3 s, m",
    m.q[0],
    0.5 * exp(-3 * G) * (cos(3 * W) + (G / W) * sin(3 * W)),
    1e-9,
    0.5
  );
}
{
  // hits: a wall keeps e² of the energy; equal balls that lose nothing change places
  const f = part("ground", null, { e: 0.6 }),
    b = part("ball", null, { m: 1, R: 0.1 }),
    m = machine(
      [f, b],
      [
        [b, "x", 0],
        [b, "y", 1.1],
      ]
    );
  let top = 0,
    up = false;
  m.run(1.2, 2880, () => {
    const v = m.w[m.at(b, "y")];
    if (v > 0) up = true;
    if (up) top = Math.max(top, m.q[m.at(b, "y")] - 0.1);
    return !(up && v < 0);
  });
  is("a ball let fall 1 m comes back to e², m", top, 0.36, 0.01);
}
{
  // a charge in a magnetic field goes round: r = mv/(qB), and the field does no work
  const a = part("anchor", null, { x: 0, y: 0 }),
    b = part("ball", null, { m: 0.02, R: 0.02 }),
    c = part("charge", b, { q: 2e-5 }),
    f = part("bfield", null, { Bz: 5000, x0: -9, x1: 9, y0: -9, y1: 9 }),
    m = machine(
      [a, b, c, f],
      [
        [b, "x", 0, 3],
        [b, "y", 0, 0],
      ]
    ),
    I = [m.at(b, "x"), m.at(b, "y")],
    E0 = m.energy();
  // g goes too: drift g/ω sideways. The motion about it is the circle
  const om = (2e-5 * 5000) / 0.02, // clockwise for q, B > 0
    T = 0.8,
    d = -g / om; // the drift along x: qB·v = mg
  m.run(T);
  const u = 3 - d;
  is(
    "a charge in a magnetic field and gravity, x, m",
    m.q[I[0]],
    d * T + (u / om) * sin(om * T),
    1e-8,
    u / om
  );
  is("  y, m", m.q[I[1]], (u / om) * (cos(om * T) - 1), 1e-8, u / om);
  is("  energy, J", m.energy(), E0, 1e-10, 0.09);
}
{
  // the field probe says what a charge feels: its acceleration is qE/m, less g
  const a = part("anchor", null, { x: 0, y: 0 }),
    b = part("ball", null, { m: 0.5, R: 0.02 }),
    c = part("charge", b, { q: 2e-6 }),
    o = part("anchor", null, { x: 1, y: 0.5 }),
    d = part("charge", o, { q: -4e-6 }),
    f = part("efield", null, { Ex: 3e4, Ey: -1e4 }),
    m = machine(
      [a, b, c, o, d, f],
      [
        [b, "x", 0.2],
        [b, "y", -0.3],
      ]
    ),
    z = m.accel(),
    [Ex, Ey] = Fields.sum(
      { charges: [[1, 0.5, -4e-6]], even: [3e4, -1e4, 0] },
      0.2,
      -0.3
    );
  is(
    "field probe against the motion, x",
    (z[m.at(b, "x")] * 0.5) / 2e-6,
    Ex,
    1e-12
  );
  is("  y", ((z[m.at(b, "y")] + g) * 0.5) / 2e-6, Ey, 1e-12);
  // the same outside the plates and the coil, where their fields die away
  for (const [x, y] of [
    [0.5, 4.2],
    [3.1, 0.4],
    [-3.5, -2.6],
  ]) {
    const u = part("efield", null, { Ex: 3e4, Ey: -9e4 }),
      B = part("bfield", null, { Bz: 5000 }),
      v = [2, -3],
      m = machine(
        [a, b, c, u, B],
        [
          [b, "x", x, v[0]],
          [b, "y", y, v[1]],
        ]
      ),
      z = m.accel(),
      [Ex, Ey] = Fields.even(u.props, x, y),
      Bz = Fields.even(B.props, x, y)[2],
      E0 = m.energy();
    const F = [Ex + v[1] * Bz, Ey - v[0] * Bz],
      big = hypot(...F);
    is(
      `outside, at ${x}, ${y}: x`,
      (z[m.at(b, "x")] * 0.5) / 2e-6,
      F[0],
      1e-9,
      big
    );
    is("  y", ((z[m.at(b, "y")] + g) * 0.5) / 2e-6, F[1], 1e-9, big);
    m.run(0.4);
    is("  energy after it has moved, J", m.energy(), E0, 1e-4, 1); // it goes through a plate, where E jumps
    // along the open side there is no step, and far off the field is gone as 1/d³
    const [, near] = Fields.even(u.props, 2 + 1e-9, 1);
    is("  just past the open side", near, -9e4, 1e-6);
    is(
      "  ten times farther, a thousand times less",
      Fields.even(u.props, 0, 2003)[1] / Fields.even(u.props, 0, 203)[1],
      1e-3,
      0.01
    );
  }
  // and Coulomb's law far from the core
  const [far] = Fields.sum({ charges: [[0, 0, 1e-6]] }, 100, 0);
  is("  Coulomb at 100 m, V/m", far, 8.9875517923e9 * 1e-6 * 1e-4, 1e-6);
  // a dipole: on its axis twice what it is beside it, and against it
  const D = { magnets: [{ r: [0, 0], m: [100, 0] }] },
    on = Fields.sum(D, 30, 0)[2],
    by = Fields.sum(D, 0, 30)[2];
  is("  magnet at 30 m on its axis, T", on, (2e-7 * 100) / 30 ** 3, 1e-4);
  is("  beside it", by, (-1e-7 * 100) / 30 ** 3, 1e-4);
}
{
  // a ball as heavy as the air it pushes aside hangs still; let go lighter it rises with a half more to move
  const R = 0.1,
    V = (4 / 3) * PI * R ** 3,
    b = part("ball", null, { m: 0.5 * 1.2 * V, R }),
    m = machine([b], [[b, "y", 3]], { air: 1.2 });
  is(
    "a ball half as heavy as air, at the start, m/s²",
    m.accel()[m.at(b, "y")],
    (g * (1.2 - 0.6)) / (0.6 + 0.6),
    1e-12
  );
}
{
  // the parts' shares add up to the whole
  const a = part("anchor", null, { x: 0, y: 2 }),
    r = part("rod", a, { l: 1, m: 1, mu: 0.4 }),
    s = part("elastic", r, { k: 60, m: 0.5 }),
    c = part("cart", null, { M: 3, y: -1 }),
    m = machine(
      [a, r, s, c],
      [
        [r, "th", 0.7, 1],
        [s, "th", 0.2, -2],
        [c, "x", 0, 2],
      ]
    );
  const e = m.P.shares(m.q, m.w);
  is(
    "energy in the parts, together, J",
    e.reduce((x, y) => x + y),
    m.energy(),
    1e-12
  );
  is(
    "  and in the cart alone, J",
    e[2 * m.sys.shares.findIndex((x) => x.part === c.id)],
    6,
    1e-12
  );
}

// ---------------------------------------------------------------- circuits
function board(L, W, w = 0) {
  const comps = L.map(([n, type, props]) => ({
    id: n,
    type,
    props: {
      ...Object.fromEntries(
        Object.entries(Circuit.PARTS[type].props).map(([k, s]) => [k, s.def])
      ),
      ...props,
    },
  }));
  const pin = (s) => [s.split(".")[0], +s.split(".")[1]],
    B = new Circuit.Board(
      comps,
      W.map((x) => x.map(pin)),
      { sun: 0, light: () => 0, touched: () => false }
    );
  void w;
  return {
    B,
    c: (n) => B.comps.find((x) => x.id === n),
    run(T, h = 1 / 2880, each) {
      for (let i = 0; i < Math.round(T / h); i++) {
        B.step(h);
        each?.((i + 1) * h);
      }
    },
  };
}
{
  // 9 V, 0.2 Ω inside, 10 Ω outside: 15/17 A, and all the power goes to heat
  const b = board(
    [
      ["s", "battery", { eps: 9, r: 0.2 }],
      ["r", "resistor", { R: 10 }],
      ["g", "ground", {}],
    ],
    [
      ["s.0", "r.0"],
      ["r.1", "g.0"],
      ["s.1", "g.0"],
    ]
  );
  b.run(0.01);
  const i = Math.abs(b.B.current(b.c("r")));
  is("battery with a resistance of its own, A", i, 15 / 17, 1e-6);
}
{
  // R and C: 1 − 1/e after one RC
  const b = board(
    [
      ["s", "battery", { eps: 5, r: 1e-6 }],
      ["r", "resistor", { R: 1000 }],
      ["c", "capacitor", { C: 1e-4 }],
      ["g", "ground", {}],
    ],
    [
      ["s.0", "r.0"],
      ["r.1", "c.0"],
      ["c.1", "g.0"],
      ["s.1", "g.0"],
    ]
  );
  b.run(0.1);
  is(
    "a capacitor after one RC, V",
    Math.abs(b.B.v(b.c("c"))),
    5 * (1 - exp(-1)),
    1e-5
  );
}
{
  // the bridge: no current through the middle when the arms are in proportion, and Kirchhoff's sums
  const arms = { a: 100, b: 200, c: 150, d: 270 },
    b = board(
      [
        ["s", "battery", { eps: 10, r: 1e-6 }],
        ...Object.entries(arms).map(([k, R]) => [k, "resistor", { R }]),
        ["m", "resistor", { R: 50 }],
        ["g", "ground", {}],
      ],
      [
        ["s.0", "a.0"],
        ["s.0", "c.0"],
        ["a.1", "b.0"],
        ["c.1", "d.0"],
        ["a.1", "m.0"],
        ["c.1", "m.1"],
        ["b.1", "g.0"],
        ["d.1", "g.0"],
        ["s.1", "g.0"],
      ]
    );
  b.run(0.01);
  // Thévenin: V = 10(200/300 − 270/420), R = 100∥200 + 150∥270
  const V = 10 * (200 / 300 - 270 / 420),
    R = 200 / 3 + (150 * 270) / 420;
  is(
    "an uneven bridge, current through the middle, mA",
    1e3 * b.B.current(b.c("m")),
    (1e3 * V) / (R + 50),
    1e-5
  );
}

{
  // 70 resistors and 4 batteries between 26 points at random: Kirchhoff's two laws, and against the
  // node equations G v = i solved here
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    L = [["g", "ground", {}]],
    W = [],
    at = [];
  for (let n = 0; n < 26; n++) {
    // every point is the first pin of a resistor to the one before
    L.push([`p${n}`, "resistor", { R: 10 + 990 * rnd() }]);
    at.push(`p${n}.0`);
    W.push([`p${n}.1`, n ? at[n - 1] : "g.0"]);
  }
  const ends = [];
  for (let k = 0; k < 48; k++) {
    const a = Math.floor(26 * rnd()),
      c = (a + 1 + Math.floor(25 * rnd())) % 26,
      bat = k < 4;
    L.push([
      `e${k}`,
      bat ? "battery" : "resistor",
      bat ? { eps: 3 + 9 * rnd(), r: 1 + rnd() } : { R: 10 + 990 * rnd() },
    ]);
    W.push([`e${k}.0`, at[a]], [`e${k}.1`, at[c]]);
    ends.push([a, c]);
  }
  const b = board(L, W);
  b.run(0.01);
  const n = 26,
    G = Array.from({ length: n }, () => new Array(n + 1).fill(0)),
    add = (a, c, g, e = 0) => {
      // a current g(vₐ − v_c − e) leaves a
      for (const [x, y, s] of [
        [a, c, 1],
        [c, a, -1],
      ]) {
        if (x < 0) continue;
        G[x][x] += g;
        if (y >= 0) G[x][y] -= g;
        G[x][n] += s * g * e;
      }
    };
  for (let k = 0; k < n; k++) add(k, k - 1, 1 / L[k + 1][2].R);
  ends.forEach(([a, c], k) => {
    const p = L[27 + k][2];
    p.eps ? add(a, c, 1 / p.r, p.eps) : add(a, c, 1 / p.R);
  });
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i; r < n; r++)
      if (Math.abs(G[r][i]) > Math.abs(G[p][i])) p = r;
    [G[i], G[p]] = [G[p], G[i]];
    for (let r = 0; r < n; r++)
      if (r !== i) {
        const f = G[r][i] / G[i][i];
        for (let c = i; c <= n; c++) G[r][c] -= f * G[i][c];
      }
  }
  const v = G.map((r, i) => r[n] / r[i]);
  let off = 0,
    heat = 0,
    fed = 0;
  ends.forEach(([a, c], k) => {
    const x = b.c(`e${k}`),
      V = b.B.v(x),
      I = b.B.current(x);
    off = Math.max(off, Math.abs(V - (v[a] - v[c])));
    if (k < 4) fed -= V * I;
    else heat += V * I;
  });
  for (let k = 0; k < n; k++) {
    const x = b.c(`p${k}`);
    heat += b.B.v(x) * b.B.current(x);
  }
  is("a net of 74 parts: voltages, off by, V", off, 0, 1e-7);
  is("  and what the batteries give is the heat, W", fed, heat, 1e-7);
}
{
  // R, L and C in a ring: ω² = 1/LC − (R/2L)², and it dies as e^{−Rt/2L}
  const R = 4,
    l = 0.05,
    C = 2e-5,
    b = board(
      [
        ["c", "capacitor", { C, v0: 10 }],
        ["l", "inductor", { L: l, r: 0.001 }],
        ["r", "resistor", { R: R - 0.001 }],
        ["g", "ground", {}],
      ],
      [
        ["c.0", "l.0"],
        ["l.1", "r.0"],
        ["r.1", "g.0"],
        ["c.1", "g.0"],
      ]
    ),
    a = R / (2 * l),
    om = Math.sqrt(1 / (l * C) - a * a),
    T = 58 / 2880;
  b.run(T);
  const V = 10 * exp(-a * T) * (Math.cos(om * T) + (a / om) * Math.sin(om * T));
  is("R, L and C ring, after 3 swings, V", b.B.v(b.c("c")), V, 2e-3, 10);
}
{
  // a supply that swings, through R and L: the current's top is ε/√(R² + ω²L²)
  const f = 50,
    b = board(
      [
        ["s", "ac", { eps: 10, f, r: 1 }],
        ["r", "resistor", { R: 9 }],
        ["l", "inductor", { L: 0.05, r: 0.001 }],
        ["g", "ground", {}],
      ],
      [
        ["s.0", "r.0"],
        ["r.1", "l.0"],
        ["l.1", "g.0"],
        ["s.1", "g.0"],
      ]
    );
  let top = 0;
  b.run(0.2, 1 / 2880, (t) => {
    if (t > 0.1) top = Math.max(top, Math.abs(b.B.current(b.c("r"))));
  });
  is(
    "50 Hz through R and L, top of the current, A",
    top,
    10 / Math.hypot(10.001, 2 * PI * f * 0.05),
    2e-3
  );
}
{
  // a diode in line with 1 kΩ on 5 V: 5 = IR + nV_T ln(I/I_s + 1)
  const b = board(
    [
      ["s", "battery", { eps: 5, r: 1e-6 }],
      ["r", "resistor", { R: 1000 }],
      ["d", "diode", {}],
      ["g", "ground", {}],
    ],
    [
      ["s.0", "r.0"],
      ["r.1", "d.0"],
      ["d.1", "g.0"],
      ["s.1", "g.0"],
    ]
  );
  b.run(0.01);
  let I = 4e-3;
  for (let i = 0; i < 50; i++)
    I = (5 - 0.025852 * Math.log(I / 1e-12 + 1)) / 1000;
  is(
    "a diode in line with 1 kΩ, mA",
    1e3 * Math.abs(b.B.current(b.c("r"))),
    1e3 * I,
    1e-4
  );
}
// ---------------------------------------------------------------- bars
{
  // a level bar let go about one end: at the bottom ω² = 3g/ℓ
  const l = 1.4,
    body = new Frame.Body(
      [
        { x: 0, y: 0, m: 0, hold: 2 },
        { x: l, y: 0, m: 0, hold: 0 },
      ],
      [{ a: 0, b: 1, m: 2, L: l, k: 1e9, c: 0 }],
      []
    );
  let best = 0,
    seen = false;
  try {
    for (let i = 0; i < 6000 && !seen; i++) {
      body.step(1 / 5760, { g });
      best = Math.max(best, hypot(body.v[2], body.v[3]) / l);
      if (body.x1[2] < 0) seen = true;
    }
    is(
      "a level bar let go: ω² at the bottom, 1/s²",
      best ** 2,
      (3 * g) / l,
      1e-4
    );
  } catch (e) {
    bad++;
    console.log("BAD the bar", e.message);
  }
}
{
  // a steel bar on two posts under its own weight: 5wℓ⁴/384EI in the middle, and it rings at (π/ℓ)²√(EI/μ)
  const l = 2,
    n = 24,
    h = l / n,
    EI = 2e11 * 8e-10,
    EA = 2e11 * 1e-4,
    mu = 0.785,
    body = new Frame.Body(
      Array.from({ length: n + 1 }, (_, i) => ({
        x: i * h,
        y: 0,
        m: 0,
        hold: i === 0 ? 2 : i === n ? 1 : 0,
        ang: 0,
      })),
      Array.from({ length: n }, (_, i) => ({
        a: i,
        b: i + 1,
        m: mu * h,
        L: h,
        k: EA / h,
        c: 0,
      })),
      Array.from({ length: n - 1 }, (_, i) => ({
        c: EI / h,
        tau: 0,
        tx: 0,
        ty: 0,
        w: [
          [i, 1 / h, 0],
          [i + 1, -2 / h, 0],
          [i + 2, 1 / h, 0],
        ],
      }))
    );
  is(
    "how a steel bar on two posts rings, rad/s",
    sqrt(body.tones()[0]),
    (PI / l) ** 2 * sqrt(EI / mu),
    2e-3
  );
  {
    // and its shapes are half waves: sin(kπx/ℓ)
    const [one, two] = body.tones(true),
      y = (f, i) => f.u[2 * i + 1] / f.u[2 * (f === one ? n / 2 : n / 4) + 1];
    is("  the first shape a quarter along", y(one, n / 4), sin(PI / 4), 1e-4);
    is("  the second at three quarters", y(two, (3 * n) / 4), -1, 1e-6);
  }
  body.settle({ g });
  is(
    "  and sags in the middle, mm",
    -1e3 * body.x1[n + 1],
    (1e3 * 5 * mu * g * l ** 4) / (384 * EI),
    5e-3
  );
}
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
