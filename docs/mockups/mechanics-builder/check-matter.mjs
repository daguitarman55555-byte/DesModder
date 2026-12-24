// Materials and what is made of them, against answers that are on paper: heat in bars, melting,
// magnets, eddy currents, burning, shells, the black hole. None of the formulas is taken from the
// code under test.
//   node docs/mockups/mechanics-builder/check-matter.mjs
import { createRequire } from "module";
import { readFileSync } from "fs";
import vm from "vm";
const need = createRequire(import.meta.url),
  Circuit = need("./circuit-core.js"),
  E = vm.runInThisContext(
    `(() => {${readFileSync(new URL("./engine.js", import.meta.url), "utf8")};return MechEngine})()`
  );
Circuit.matter = E.Matter;
const STUFF = E.Matter.MATERIALS,
  SIGMA = 5.670374419e-8;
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
    `${name}: ${+seen.toPrecision(7)}, answer ${+answer.toPrecision(7)}, off ${off.toExponential(1)}`
  );
};
const { PI, sqrt, exp, sin } = Math;

// ---------------------------------------------------------------- bars
function board(L, W) {
  const comps = L.map(([n, type, props]) => ({
      id: n,
      type,
      props: {
        ...Object.fromEntries(
          Object.entries(Circuit.PARTS[type].props).map(([k, s]) => [k, s.def])
        ),
        ...props,
      },
    })),
    pin = (s) => [s.split(".")[0], +s.split(".")[1]],
    B = new Circuit.Board(
      comps,
      W.map((x) => x.map(pin)),
      { sun: 0, light: () => 0, touched: () => false }
    );
  return {
    B,
    c: (n) => B.comps.find((x) => x.id === n),
    run(T, h = 1 / 240, each) {
      for (let i = 0; i < Math.round(T / h); i++) {
        B.step(h);
        if (each?.((i + 1) * h) === false) return;
      }
    },
  };
}
{
  // a bar whose ends are held at 100 °C and 20 °C from t = 0, with no loss from its sides:
  // T = T_b + (T_a − T_b)[1 − x/L − Σ (2/nπ) sin(nπx/L) e^{−n²π²Dt/L²}]
  const b = board(
      [
        ["b", "bar", { mat: "Cu", L: 10, A: 1e4 }],
        ["h", "icebath", { T: 100 }],
        ["c", "icebath", { T: 20 }],
      ],
      [
        ["h.0", "b.0"],
        ["c.0", "b.1"],
      ]
    ),
    m = STUFF.Cu,
    D = m.k / m.rho / m.c;
  b.c("b").S.thin = 0; // no air
  let t = 0;
  for (const at of [2, 6, 20]) {
    b.run(at - t);
    t = at;
    let worst = 0;
    const T = b.c("b").S.T;
    T.forEach((x, j) => {
      const s = (j + 0.5) / T.length;
      let want = 1 - s;
      for (let n = 1; n < 200; n++)
        want -=
          (2 / (n * PI)) *
          sin(n * PI * s) *
          exp((-n * n * PI * PI * D * t) / 0.01);
      worst = Math.max(worst, Math.abs(x - 293.15 - 80 * want));
    });
    is(
      `heat along a copper bar after ${at} s, worst off by, K`,
      worst,
      0,
      0.35
    );
  }
}
{
  // a thin hot wire alone in the air cools by dT/dt = −(4/ρcd)[h(T − T₀) + εσ(T⁴ − T₀⁴)]
  const b = board([["b", "bar", { mat: "W", L: 10, A: 1 }]], []),
    S = b.c("b").S,
    m = STUFF.W,
    d = 2 * sqrt(1e-6 / PI);
  S.T.fill(1500);
  S.Ta = S.Tb = 1500;
  b.run(5);
  let T = 1500;
  const n = 50000;
  for (let i = 0; i < n; i++)
    T -=
      (5 / n) *
      (4 / (m.rho * m.c * d)) *
      (10 * (T - 293.15) + 0.3 * SIGMA * (T ** 4 - 293.15 ** 4));
  is("a tungsten wire cools for 5 s, K", S.T[10], T, 2e-3);
}
{
  // ice between two joints: heat goes into melting first, and comes back out when it freezes
  const m = STUFF.ice,
    A = 1e-2,
    dx = 0.1 / 20;
  const b = board([["b", "bar", { mat: "ice", L: 10, A: 1e4 }]], []),
    S = b.c("b").S,
    H = () =>
      S.T.reduce(
        (s, T, j) => s + m.rho * A * dx * (m.c * (T - 200) + S.melt[j]),
        0
      );
  S.T.fill(272);
  S.Ta = S.Tb = 272;
  S.thin = 0;
  S.air = 700; // light from hot walls
  const lit = 2 * sqrt(PI * A) * 0.1 * 0.3 * SIGMA;
  let h0 = H(),
    put = 0;
  const step = () => {
    // the same light, worked out from the outside
    put +=
      ((lit / 20) * S.T.reduce((s, T) => s + S.air ** 4 - T ** 4, 0)) / 240;
  };
  for (let i = 0; i < 240 * 200; i++) step(), b.B.step(1 / 240);
  is("ice: heat it took in while it began to melt, J", H() - h0, put, 1e-3);
  is("  still at its melting point, K", S.T[10], 273.15, 1e-9);
  const soft = S.melt[10];
  is("  a part of it is melted", soft > 0.02 * m.Lf ? 1 : 0, 1, 0);
  S.air = 150;
  h0 = H();
  put = 0;
  for (let i = 0; i < 240 * 40; i++) step(), b.B.step(1 / 240);
  is("  back in the cold it gives that heat out first, J", H() - h0, put, 1e-3);
  is(
    "  and does not cool while it freezes, K",
    S.melt[10] > 0 ? S.T[10] : 0,
    273.15,
    1e-9
  );
}
{
  // Seebeck and Peltier are one: round a loop at rest the current makes no energy
  const b = board(
      [
        ["b1", "bar", { mat: "chromel", L: 5, A: 100 }],
        ["b2", "bar", { mat: "constantan", L: 5, A: 100 }],
        ["h", "icebath", { T: 100 }],
        ["c", "icebath", { T: 0 }],
        ["g", "ground", {}],
      ],
      [
        ["h.0", "b1.0"],
        ["b1.0", "b2.0"],
        ["c.0", "b1.1"],
        ["b1.1", "b2.1"],
        ["b2.1", "g.0"],
      ]
    ),
    R = (k) => (STUFF[k].re * 0.05) / 1e-4;
  b.run(120, 1 / 60);
  const i = Math.abs(b.B.current(b.c("b1"))),
    r = (c) => b.c(c).S.ohm;
  is(
    "two metals in a ring, 0 and 100 °C: current, A",
    i,
    ((21.5 + 38.9) * 1e-4) / (r("b1") + r("b2")),
    1e-3
  );
  is(
    "  the resistance is theirs, Ω",
    r("b1") + r("b2"),
    R("chromel") + R("constantan"),
    0.02
  );
}

// ---------------------------------------------------------------- magnets
let id = 0;
/** balls of materials, each {mat, R, at: [x, y], v: [vx, vy], turn} */
function balls(list, g = 0) {
  const parts = list.map((b) => ({
      id: `p${id++}`,
      type: "ball",
      mat: b.mat,
      props: {
        ...Object.fromEntries(
          Object.entries(E.PARTS.ball.props).map(([k, s]) => [k, s.def])
        ),
        R: b.R,
        m: E.Matter.ballMass(STUFF[b.mat], b.R),
      },
    })),
    sys = E.derive(structuredClone(parts), g, {
      air: 0,
      wind: 0,
      collide: false,
    }),
    P = E.program(sys),
    q = new Float64Array(P.n),
    w = new Float64Array(P.n),
    a = new Float64Array(P.n),
    at = (k, slot) =>
      sys.coords.findIndex((c) => c.part === parts[k].id && c.slot === slot);
  list.forEach((b, k) => {
    q[at(k, "x")] = b.at[0];
    q[at(k, "y")] = b.at[1];
    if (b.v) [w[at(k, "x")], w[at(k, "y")]] = b.v;
    if (b.turn) q[at(k, "turn")] = b.turn;
  });
  return {
    P,
    q,
    w,
    at,
    parts,
    /** the force on ball k, N */
    force(k) {
      P.accel(q, w, a);
      const m = parts[k].props.m;
      return [a[at(k, "x")] * m, a[at(k, "y")] * m];
    },
    energy() {
      const o = new Float64Array(3);
      P.aux(q, w, o);
      return o[0];
    },
  };
}
const MU0 = 4e-7 * PI,
  V = (R) => (4 / 3) * PI * R ** 3;
{
  // two magnets on one line: F = 3μ₀m₁m₂/(2πr⁴), and side by side half of that, the other way
  const R = 0.05,
    m = (1.3 * V(R)) / MU0,
    F = (r) => (3 * MU0 * m * m) / (2 * PI * r ** 4);
  for (const r of [0.5, 1, 2])
    is(
      `two magnets in line at ${r} m, N`,
      balls([
        { mat: "ndfeb", R, at: [0, 0] },
        { mat: "ndfeb", R, at: [r, 0] },
      ]).force(0)[0],
      F(r),
      1e-6
    );
  const s = balls([
    { mat: "ndfeb", R, at: [0, 0] },
    { mat: "ndfeb", R, at: [0, 1] },
  ]);
  is("  side by side they push, N", s.force(1)[1], F(1) / 2, 1e-6);
  // any two, askew: equal and opposite, and with the turning no angular momentum is made
  const k = balls([
      { mat: "ndfeb", R, at: [0.1, 0.2], turn: 0.7 },
      { mat: "alnico", R: 0.07, at: [0.6, -0.1], turn: -2 },
      { mat: "Fe", R: 0.04, at: [0.2, 0.7] },
    ]),
    f = [0, 1, 2].map((j) => k.force(j)),
    size = Math.hypot(...f[0]);
  is(
    "three askew: the forces add up to, N",
    f.reduce((t, x) => t + x[0], 0),
    0,
    1e-9,
    size
  );
  is(
    "  and upwards",
    f.reduce((t, x) => t + x[1], 0),
    0,
    1e-9,
    size
  );
  const a = new Float64Array(k.P.n);
  k.P.accel(k.q, k.w, a);
  let L = 0;
  f.forEach((x, j) => {
    L += k.q[k.at(j, "x")] * x[1] - k.q[k.at(j, "y")] * x[0];
    const i = k.at(j, "turn");
    if (i >= 0) L += 0.4 * k.parts[j].props.m * k.parts[j].props.R ** 2 * a[i];
  });
  is("  and so do their turning moments, N·m", L, 0, 1e-9, size);
}
{
  // iron far from a magnet: m = 4πR³B/μ₀ · (μ−1)/(μ+2), so F = m dB/dr goes as 1/r⁷
  const R = 0.05,
    m = (1.3 * V(R)) / MU0,
    r = 1.5,
    B = (2e-7 * m) / r ** 3,
    al = ((4 * PI * R ** 3) / MU0) * (4999 / 5002);
  is(
    "iron at 1.5 m from a magnet, N",
    -balls([
      { mat: "ndfeb", R, at: [0, 0] },
      { mat: "Fe", R, at: [r, 0] },
    ]).force(1)[0],
    (3 * al * B * B) / r,
    1e-6
  );
}
{
  // a copper ball thrown past: what its motion loses is the heat 2πR⁵Ḃ²/15ρ
  const R = 0.03,
    r = 0.4,
    v = 2,
    m = (1.3 * V(0.05)) / MU0,
    dB = (3 * 2e-7 * m * v) / r ** 4,
    s = balls([
      { mat: "ndfeb", R: 0.05, at: [0, 0] },
      { mat: "Cu", R, at: [r, 0], v: [v, 0] },
    ]);
  const still = balls([
    { mat: "ndfeb", R: 0.05, at: [0, 0] },
    { mat: "Cu", R, at: [r, 0] },
  ]).force(1)[0];
  is(
    "a copper ball leaving a magnet is braked by, W",
    -(s.force(1)[0] - still) * v,
    (2 * PI * R ** 5 * dB * dB) / (15 * STUFF.Cu.re),
    // copper lets in 6 millionths less field than there is outside
    2e-5
  );
}

// ---------------------------------------------------------------- growing with warmth
{
  // two strips glued together: no net pull and no net moment on any cut, summed over thin layers
  const byLayers = (a, b, L, h) => {
      const n = 4000,
        d = h / n;
      let [s0, s1, s2, f0, f1] = [0, 0, 0, 0, 0];
      for (let i = 0; i < n; i++) {
        const y = (i + 0.5) * d - h / 2,
          m = y < 0 ? a : b;
        s0 += m.E * d;
        s1 += m.E * y * d;
        s2 += m.E * y * y * d;
        f0 += m.E * m.ex * d;
        f1 += m.E * m.ex * y * d;
      }
      return (Math.abs((f1 * s0 - f0 * s1) / (s0 * s2 - s1 * s1)) * L * L) / 2;
    },
    tip = (a, b, L, h) => Math.abs(E.Matter.bimetal(STUFF[a], STUFF[b], L, h));
  for (const [a, b] of [
    ["brass", "invar"],
    ["Al", "W"],
    ["Pb", "steel"],
  ])
    is(
      `tip of a ${a}/${b} strip, m for a kelvin`,
      tip(a, b, 0.04, 2e-4),
      byLayers(STUFF[a], STUFF[b], 0.04, 2e-4),
      1e-6
    );
  is("two strips of one metal", tip("Cu", "Cu", 0.04, 2e-4), 0, 1e-15, 1e-5);

  // slowly warmed by the air: opens at gap/bend, comes back snap/bend cooler
  const b = board([["b", "bimetal", {}]], []),
    c = b.c("b"),
    k = byLayers(STUFF.brass, STUFF.invar, 0.04, 2e-4) * 1000,
    seen = [];
  let T = 293.15,
    was = true;
  const go = (to, n) => {
    const d = (to - T) / n;
    for (let i = 0; i < n; i++) {
      c.S.air = T += d;
      b.B.step(1 / 20);
      if (c.S.closed !== was) seen.push(c.S.T);
      was = c.S.closed;
    }
  };
  go(393.15, 40000);
  go(293.15, 40000);
  is("times it switched", seen.length, 2, 0);
  is("opens at, K", seen[0], 293.15 + 1.5 / k, 1e-2, 1);
  is("closes again at, K", seen[1], 293.15 + 1.2 / k, 1e-2, 1);

  // a breaker: its own current warms it to where it sheds all it gets
  const R =
      0.04 / (((5e-3 * 2e-4) / 2) * (1 / STUFF.brass.re + 1 / STUFF.invar.re)),
    A = 2 * 0.04 * 5.2e-3,
    I = 8 / (1 + R),
    w = board(
      [
        ["s", "battery", { eps: 8, r: 1 }],
        ["b", "bimetal", { gap: 50 }],
      ],
      [
        ["s.0", "b.0"],
        ["s.1", "b.1"],
      ]
    );
  w.run(300, 1 / 60);
  let [lo, hi] = [293.15, 3000];
  for (let i = 0; i < 80; i++) {
    const t = (lo + hi) / 2,
      out = A * (10 * (t - 293.15) + 0.3 * SIGMA * (t ** 4 - 293.15 ** 4));
    if (out < I * I * R) lo = t;
    else hi = t;
  }
  is(`steady at ${I.toFixed(3)} A, K`, w.c("b").S.T, lo, 1e-3, lo - 293.15);

  // Grueneisen's rule: 3 alpha K / (rho c) is a number between about 1 and 3 for a metal
  for (const id of ["Cu", "Al", "Ag", "Au", "Fe", "W", "Pb", "Ni"]) {
    const m = STUFF[id];
    const K = m.E / (3 * (1 - 2 * m.nu));
    is(
      `Grueneisen's number of ${id}`,
      (3 * m.ex * K * 1e9) / (m.rho * m.c),
      2,
      0.6
    );
  }
}

// ---------------------------------------------------------------- light past a black hole
{
  const past = (b) => E.Matter.lightPast(b).turn,
    // the closest it comes, from b = r/√(1 − 1/r), then 2∫du/√(1/b² − u² + u³) − π with u = u₀ sin s
    byIntegral = (b) => {
      let [lo, hi] = [1.5, b];
      for (let i = 0; i < 100; i++) {
        const r = (lo + hi) / 2;
        if (r / sqrt(1 - 1 / r) < b) lo = r;
        else hi = r;
      }
      const u0 = 1 / lo,
        n = 200000;
      let s = 0;
      for (let i = 0; i < n; i++) {
        const u = u0 * sin(((i + 0.5) / n) * (PI / 2));
        // 1/b² − u² + u³ = (u₀ − u)(u₀ + u − u₀² − u₀u − u²), and du = √(u₀² − u²) ds
        s += sqrt((u0 + u) / (u0 + u - (u0 * u0 + u0 * u + u * u)));
      }
      return (2 * s * (PI / 2)) / n - PI;
    };
  for (const b of [2.7, 3, 5, 20])
    is(
      `light missing the middle by ${b} r_s is turned by, rad`,
      past(b),
      byIntegral(b),
      1e-5
    );
  is("  far off, 2r_s/b (Einstein)", past(1e4), 2e-4, 2e-4);
  let [lo, hi] = [1, 5];
  for (let i = 0; i < 40; i++) {
    const b = (lo + hi) / 2;
    if (past(b) === null) lo = b;
    else hi = b;
  }
  is("  nearer than this it falls in, r_s", lo, (3 * sqrt(3)) / 2, 1e-6);
  is(
    "  and falls in on the other side alike",
    E.Matter.lightPast(-2).way.at(-1)[1],
    -E.Matter.lightPast(2).way.at(-1)[1],
    0
  );
}

// ---------------------------------------------------------------- held up by magnetism
{
  const Lev = need("./levitate-core.js"),
    MU0 = Lev.MU0,
    body = { Br: 1.3, R: 0.005, h: 0.004 },
    m = (1.3 * PI * 0.005 ** 2 * 0.004) / MU0,
    M = PI * 0.005 ** 2 * 0.004 * 7500;
  // on the axis of a round magnet: B = (Br/2)[(z + h)/√((z + h)² + R²) − z/√(z² + R²)]
  const face = (z, R, h) =>
    ((z + h) / Math.hypot(z + h, R) - z / Math.hypot(z, R)) / 2;
  for (const z of [0.005, 0.02, 0.1]) {
    const o = [0, 0, 0];
    for (const [x, at, a, I] of Lev.diskLoops(
      { z: -0.005, Br: 1.2, R: 0.02, h: 0.01 },
      40
    ))
      Lev.loop(o, [0, 0, z], x, at, a, I);
    is(
      `round magnet, field ${z * 1000} mm over its face, T`,
      o[2],
      1.2 * face(z, 0.02, 0.01),
      1e-3
    );
  }
  {
    // how the field of a loop changes from place to place, against differences of the field
    const r = [0.013, 0.004, 0.009],
      G = new Float64Array(6),
      at = (d, k) => {
        const o = [0, 0, 0],
          q = [...r];
        q[k] += d;
        Lev.loop(o, q, 0.002, 0.001, 0.02, 100);
        return o;
      },
      by = (i, k) => (at(1e-6, k)[i] - at(-1e-6, k)[i]) / 2e-6;
    Lev.loopAnd([0, 0, 0], G, r, 0.002, 0.001, 0.02, 100);
    [
      [0, 0],
      [1, 1],
      [2, 2],
      [1, 0],
      [2, 0],
      [2, 1],
    ].forEach(([i, k], j) =>
      is(`  gradient ${"xyz"[k]} of B${"xyz"[i]}, T/m`, G[j], by(i, k), 1e-5)
    );
  }
  // over a superconductor: 3μ₀m²/(2π(2z)⁴) standing, half of that lying
  const W = (slab, more = {}) => new Lev.World({ body, slab, ...more });
  const over = (slab, n) => {
      const w = W(slab);
      w.put([0, 0, 0.012], n);
      return w.force()[2];
    },
    F0 = (3 * MU0 * m * m) / (2 * PI * 0.024 ** 4);
  is(
    "standing over a superconductor, N",
    over({ kind: "super" }, [0, 0, 1]),
    F0,
    1e-9
  );
  is("  lying over it", over({ kind: "super" }, [1, 0, 0]), F0 / 2, 1e-9);
  is(
    "  over graphite, −χ/(2 + χ) of it",
    over({ kind: "dia", chi: -4.5e-4 }, [0, 0, 1]),
    (F0 * 4.5e-4) / (2 - 4.5e-4),
    1e-9
  );
  {
    // let go, it comes to rest where that is its weight
    const w = W({ kind: "super" }, { drag: 0.02, wobble: 5, guide: 0.01 });
    w.put([0, 0, 0.012], [1, 0, 0]);
    for (let i = 0; i < 20 * 1440; i++) w.step(1 / 1440);
    is(
      "  floats at, m",
      w.s[2],
      ((3 * MU0 * m * m) / (64 * PI * M * 9.81)) ** 0.25,
      1e-4
    );
  }
  {
    // pinned: cooled in place it is held there with no force, and pulled back when lifted
    const w = W({ kind: "pinned" });
    w.put([0, 0, 0.01], [0, 0, 1]);
    w.cool();
    is("  cooled in place it feels, N", w.force()[2], 0, 1e-12, F0);
    w.s[2] = 0.011;
    is("  1 mm higher it is pulled, sign", Math.sign(w.force()[2]), -1, 0);
    // without friction its energy stays
    w.drag = 0;
    w.put([0.001, 0, 0.0105], [0.1, 0, 1]);
    const E0 = w.energy(),
      rest = w.M * w.g * 0.0005;
    for (let i = 0; i < 14400; i++) w.step(1 / 14400);
    is("  swinging 1 s it keeps its energy, J", w.energy(), E0, 1e-3, rest);
  }
  // over a running sheet (Reitz 1970): lift F(1 − w/√(v² + w²)), drag w/v of the lift
  for (const v of [2, 12, 60]) {
    const slab = { kind: "sheet", sigma: 59.6e6, d: 5e-4, v },
      w = W(slab, { rigid: true, g: 0, guide: 0 }),
      sinks = 2 / (MU0 * slab.sigma * slab.d),
      F = (3 * MU0 * m * m) / (2 * PI * 0.024 ** 4);
    w.put([0, 0, 0.012], [0, 0, 1]);
    for (let i = 0; i < 3000; i++) {
      w.step(w.pace(1 / 1440));
      w.s.set([0, 0, 0.012, 0, 0, 0]);
    }
    const [fx, , fz] = w.force(),
      lift = F * (1 - sinks / Math.hypot(v, sinks));
    is(`copper running past at ${v} m/s lifts, N`, fz, lift, 0.01);
    is("  and drags, N", Math.abs(fx), (lift * sinks) / v, 0.01);
  }
}

// ---------------------------------------------------------------- an open tub dries
{
  const at = (id, C, h = 10) => E.Matter.evaporation(id, C + 273.15, 101325, h);
  // measured vapour pressures (steam tables; NIST for the others)
  for (const [id, C, p, off] of [
    ["pure", 20, 2339, 0.05],
    ["pure", 60, 19946, 0.03],
    ["pure", 90, 70182, 0.01],
    ["ethanol", 20, 5950, 0.12],
    ["acetone", 20, 24600, 0.05],
    ["benzene", 25, 12700, 0.06],
    ["hexane", 25, 20200, 0.07],
  ])
    is(`vapour of ${id} at ${C} °C, Pa`, at(id, C).p, p, off);
  is("heat to dry water at 20 °C, J/kg", at("pure", 20).L, 2.4535e6, 0.01);
  // it boils where that is the pressure of the air: steam tables
  for (const [P, C] of [
    [101325, 100],
    [33700, 71.7],
    [2339, 20],
    [2e5, 120.2],
  ])
    is(
      `water boils under ${P} Pa at, °C`,
      E.Matter.boiling("tap", P)[0] - 273.15,
      C,
      1,
      1
    );
  is(
    "  under none, as cold as it can be water, K",
    E.Matter.boiling("tap", 0)[0],
    273.15,
    1e-6
  );
  // A wet cloth in dry air of 20 °C. The 5.8 °C of psychrometric tables is for air that is left
  // saturated; in still air vapour spreads faster than heat, (D/a)^⅔ = 1.11 times, and it comes
  // out colder. Here with Magnus's vapour pressure and the measured heat of drying.
  const cloth = (cools) => {
      let [lo, hi] = [-10, 20];
      for (let i = 0; i < 50; i++) {
        const C = (lo + hi) / 2;
        if (cools(C) < 10 * (20 - C)) lo = C;
        else hi = C;
      }
      return lo;
    },
    byMagnus = (faster) =>
      cloth((C) => {
        const p = 611.2 * exp((17.62 * C) / (243.12 + C));
        return (
          ((0.018015 * 10 * faster) / 29.1) *
          -Math.log(1 - p / 101325) *
          (2.501e6 - 2361 * C)
        );
      });
  is("the tables' wet cloth, °C", byMagnus(1), 5.8, 0.1, 1);
  is(
    "  in still air, °C",
    cloth((C) => at("pure", C).rate * at("pure", C).L),
    byMagnus((2.5 / 2.14) ** (2 / 3)),
    0.5,
    1
  );
}

console.log(`${ok} right, ${bad} wrong`);
process.exitCode = bad ? 1 : 0;
