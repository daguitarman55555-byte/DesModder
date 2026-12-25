// Beams in a vacuum chamber and light on the bench, each against a law that is on paper. It loads the
// page's own scripts in node: the beam engine of ../scale-levels and the ray tracer of optics.js.
//   node docs/mockups/mechanics-builder/check-light.mjs
import fs from "fs";
import vm from "vm";
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
let ok = 0,
  bad = 0;
const is = (name, seen, answer, within, size = Math.abs(answer) || 1) => {
  const off = Math.abs(seen - answer) / size,
    right = off <= within;
  if (right) ok++;
  else bad++;
  console.log(
    right ? "ok " : "BAD",
    `${name}: ${+(+seen).toPrecision(7)}, answer ${+(+answer).toPrecision(7)}, off ${off.toExponential(1)}`
  );
};
const { sqrt, PI, abs, hypot, max, min } = Math;

// ---------------------------------------------------------------- the beam engine
function engine() {
  const X = { console, Math, performance };
  X.window = X;
  vm.createContext(X);
  const html = read("../scale-levels/index.html").replace(/\r/g, ""),
    from = html.indexOf("const C = 299792458"),
    to = html.indexOf("const gauss = ");
  vm.runInContext(
    html.slice(from, to).replace(/^\s*const /gm, "var ") +
      "\nvar env = { g: 9.82 }, gauss = () => 0;",
    X
  );
  for (const f of ["core", "catalog", "beam"])
    vm.runInContext(read(`../scale-levels/sandbox/${f}.js`), X, {
      filename: f,
    });
  return X;
}
const X = engine(),
  B = X.SB.beam,
  { QE, ME, C, KC } = X,
  MP = 1.67262192369e-27;
const empty = (view, warp) => {
    B.clear();
    Object.assign(B, {
      view,
      t: 0,
      slice: 0,
      pace: 1,
      ms: 1e9,
      walls: undefined,
    });
    Object.assign(B.o, { warp, space: false, grav: false });
  },
  run = (n, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) B.step(dt);
  };
for (const warp of [3e-8, 1e-5]) {
  // the clock may not run ahead of what it times, however many turns a frame holds
  empty(0.4, warp);
  B.things.push({ k: "B", x: 0, y: 0, w: 0.38, h: 0.38, B: 0.1 });
  const p = B.spawn("e", 0, 0, 0, 1e3, 1),
    gam = 1 + (1e3 * QE) / (ME * C * C),
    kick = B.kick;
  let turned = 0;
  B.kick = function (q, ...r) {
    const a = Math.atan2(q.py, q.px);
    kick.call(this, q, ...r);
    const d = Math.atan2(q.py, q.px) - a;
    turned += d - 2 * PI * Math.round(d / 2 / PI);
  };
  run(3);
  B.kick = kick;
  is(
    `an electron's turns by the clock at ${warp} s a second`,
    turned / B.t,
    (QE * 0.1) / (gam * ME),
    2e-4
  );
  is(
    "  and its energy after them, eV",
    ((B.gamma(p) - 1) * ME * C * C) / QE,
    1e3,
    1e-9
  );
}
{
  // two protons let go 2 mm apart: k q²/r becomes motion, whatever the length of a frame
  for (const n of [15, 240]) {
    empty(0.4, 2e-3);
    B.o.space = true;
    const a = B.spawn("p", -1e-3, 0, 0, 0, 1),
      b = B.spawn("p", 1e-3, 0, 0, 0, 1);
    run(n, 1 / n);
    const K = (a.px ** 2 + b.px ** 2) / 2 / MP,
      e = KC * QE * QE;
    is(
      `two protons push off, ${n} frames: energy`,
      K + e / (b.x - a.x),
      e / 2e-3,
      1e-3
    );
  }
  // two electrons shot at each other with 10⁻⁴ eV each stop k e²/2K apart
  empty(1e-2, 2e-5 / 60);
  B.o.space = true;
  const a = B.spawn("e", -2e-3, 0, 0, 1e-4, 1),
    b = B.spawn("e", 2e-3, 0, PI, 1e-4, 1);
  let near = 1,
    size = 0;
  for (let i = 0; i < 1200 && B.parts.length > 1; i++) {
    run(1);
    near = min(near, hypot(a.x - b.x, a.y - b.y));
    size = max(size, abs(a.x));
  }
  is(
    "two electrons head on, nearest, m",
    near,
    1 / ((2e-4 * QE) / (KC * QE * QE) + 1 / 4e-3),
    0.02
  );
  // side by side at speed the magnetic pull takes back all but 1/γ² of the push γkq²/r²
  empty(0.4, 1);
  const c = B.spawn("e", 0, 0, 0, 5e6, 1),
    d = B.spawn("e", 0, 0.01, 0, 5e6, 1),
    F = B.pushes([c, d])[1],
    g = B.gamma(c),
    v = c.px / (g * ME);
  is(
    "two fast electrons side by side, push",
    (F[1] - v * F[2]) * -QE,
    (KC * QE * QE) / 1e-4 / g,
    1e-4
  );
}
{
  // Mathieu: a Paul trap lets go at q = 0.90805
  const f = 1.2e6,
    d = 0.007,
    m = 39.962590863 * X.U - ME;
  for (const [q, held] of [
    [0.9, 1],
    [0.915, 0],
  ]) {
    empty(0.02, 2e-5);
    const V = (q * m * (2 * PI * f) ** 2 * d * d) / (2 * QE);
    B.things.push({ k: "paul", x: 0, y: 0, R: d, V, U: 0, d, f });
    B.spawn("Ca", 1e-5, 0.7e-5, 0, 0, 1);
    run(120);
    is(`Paul trap at q = ${q} holds its ion`, B.parts.length, held, 0);
    is("  and the panel says the same", +X.SB.mathieu(0, q), held, 0);
  }
  let lo = 0.8,
    hi = 1;
  for (let i = 0; i < 40; i++)
    if (X.SB.mathieu(0, (lo + hi) / 2)) lo = (lo + hi) / 2;
    else hi = (lo + hi) / 2;
  is("the edge of the trap in q", lo, 0.9080463, 1e-6);
}
{
  // the trap on the examples: E pushes the electron outward, and it circles the middle at f₋
  empty(0.05, 3e-7);
  B.presets.find((p) => /^Penning/.test(p[0]))[1]();
  Object.assign(B, { ms: 1e9, slice: 0 });
  B.o.grav = false;
  const p = B.parts[0],
    f = B.things[0],
    wc = (QE * f.B) / ME,
    wz2 = (-QE * f.V0) / (ME * f.d ** 2),
    slow = wc / 2 - sqrt((wc * wc) / 4 - wz2 / 2);
  // the guiding centre is r + (p × ẑ)/qB, less the drift: its angle grows at ω₋
  const w = wc - slow,
    centre = () => {
      const u = p.px / ME,
        v = p.py / ME;
      // r = R₋ + R₊ and v = ẑ × (ω₋R₋ + ω₊R₊) for a charge that turns this way
      return Math.atan2(p.y * w + u, p.x * w - v);
    };
  let last = centre(),
    a = 0;
  for (let i = 0; i < 240; i++) {
    run(1);
    const now = centre();
    let d = now - last;
    d -= 2 * PI * Math.round(d / 2 / PI);
    a += d;
    last = now;
  }
  is("Penning trap, slow turn, Hz", a / B.t / 2 / PI, slow / 2 / PI, 0.01);
  is(
    "  what the panel says",
    parseFloat(B.numbers(f).find((r) => /f_\{-\}/.test(r[0]))[1]) * 1e6,
    slow / 2 / PI,
    0.005
  );
}
{
  // Rutherford: P(θ > 10°) = 1 − exp(−n t π (d/2)² cot² 5°), d = 2k/pv at any speed
  const share = (sp, KE, t_um, tilt) => {
    empty(0.4, 1e-8);
    const h = 0.1,
      f = {
        k: "foil",
        x1: -h * Math.sin(tilt),
        x2: h * Math.sin(tilt),
        y1: -h * Math.cos(tilt),
        y2: h * Math.cos(tilt),
        t_um,
        n: 0,
        big: 0,
      };
    for (let i = 0; i < 40000; i++) {
      B.rutherford(B.spawn(sp, 0, 0, 0, KE, 1), f);
      B.parts.length = 0;
    }
    return f.big / f.n;
  };
  const law = (m, q, KE, t) => {
    const E = KE * QE,
      pv = (E * (E + 2 * m * C * C)) / (E + m * C * C),
      n = (19.32e3 / (196.96656879 * X.U)) * t * 1e-6,
      b = (KC * q * 79 * QE) / pv / Math.tan(PI / 36);
    return 1 - Math.exp(-n * PI * b * b);
  };
  const Ma = 6.6446573357e-27;
  for (const [name, seen, p] of [
    ["α at 1 MeV, 4 µm", share("a", 1e6, 4, 0), law(Ma, 2 * QE, 1e6, 4)],
    [
      "the same foil at 60°",
      share("a", 1e6, 4, PI / 3),
      law(Ma, 2 * QE, 1e6, 8),
    ],
    ["electrons at 1 MeV, 4 µm", share("e", 1e6, 4, 0), law(ME, QE, 1e6, 4)],
  ])
    is(
      `${name}: turned more than 10°, in standard errors`,
      (seen - p) / sqrt((p * (1 - p)) / 40000),
      0,
      4,
      1
    );
}
{
  // protons in water: NIST PSTAR, 100 MeV, 7.718 g/cm²
  empty(0.4, 1e-7);
  const f = { k: "chamber", x: 0, y: 0, w: 0.39, h: 0.39, mat: "water" };
  B.things.push(f);
  const p = B.spawn("p", -0.19, 0, 0, 1e8, 1),
    say = X.SB.more.beam.fields.chamber.range(f, p, p.px);
  for (let i = 0; i < 900 && !p.dead; i++) run(1);
  is("100 MeV protons stop in water after, m", p.x + 0.19, 0.07718, 0.005);
  is("  what the panel says", say, p.x + 0.19, 1e-3);
}
{
  // gas in the whole chamber. A slow electron flies as far as e^(−x/λ) lets it, λ = kT/(Pσ)
  const G = X.SB.more.gas,
    fill = (P, T = 293.15) => {
      const n = P / (1.380649e-23 * T);
      return { n, rho: (n * 28.965) / 6.02214076e29 };
    },
    normal = () =>
      sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * PI * Math.random());
  X.gauss = normal;
  empty(4, 1e-7);
  B.gas = fill(0.5);
  const lam = 1 / (B.gas.n * 1e-19);
  let N = 4000;
  for (let i = 0; i < N; i++) B.spawn("e", 0, 0, 0, 100, 1);
  B.things.push({ k: "screen", x1: 0.1, y1: -1, x2: 0.1, y2: 1, hits: [] });
  run(16);
  is(
    `100 eV electrons through 0.1 m at 0.5 Pa (λ = ${lam.toFixed(3)} m)`,
    B.things[0].hits.length / N,
    Math.exp(-0.1 / lam),
    0.04
  );
  // fast protons through a metre of open air: Highland's formula for the middle of the spread (PDG 34.16)
  empty(4, 1e-6);
  B.warmth = 0;
  B.gas = fill(101325);
  const K = 50e6;
  N = 1500;
  const ps = Array.from({ length: N }, () => B.spawn("p", 0, 0, 0, K, 1)),
    turn = [];
  B.things.push({ k: "screen", x1: 1, y1: -1, x2: 1, y2: 1, hits: [] });
  run(1);
  let left = 0;
  for (const p of ps) {
    turn.push(abs(Math.atan2(p.py, p.px)));
    left += B.energyOf(p) / QE / N;
  }
  turn.sort((a, b) => a - b);
  const x = (B.gas.rho * 100) / 36.62,
    mc2 = (MP * C * C) / QE,
    pv = (K * (K + 2 * mc2)) / (K + mc2),
    want =
      (13.6e6 / pv) * sqrt(x) * (1 + 0.038 * Math.log(x / (pv / (K + mc2))));
  is(
    "50 MeV protons after 1 m of air: spread, rad",
    turn[(0.6827 * N) | 0],
    want,
    0.1
  );
  // NIST PSTAR: 10.0 MeV cm²/g at 50 MeV in dry air, 11.0 by the end
  is("  and what they lost, MeV", (K - left) / 1e6, 1.34, 0.03);
  is("  is in the gas, J", B.warmth / N - left * QE, (K - left) * QE, 0.03);
  B.gas = undefined;
  B.warmth = 0;
  X.gauss = () => 0;
}
{
  // a magnet of 20 000 T beside the chamber: a million turns a frame, and the drift is E × B/B²
  empty(0.4, 3e-8);
  B.outside = () => [2e4, 3e6, 4e6];
  const p = B.spawn("e", 0, 0, 0.3, 1e3, 1);
  run(60, 1 / 60);
  is("an electron in 20 000 T drifts along x, m", p.x, (4e6 / 2e4) * B.t, 1e-2);
  is("  and y", p.y, (-3e6 / 2e4) * B.t, 1e-2);
  is("  in the time the clock says, s", B.t, 3e-8, 1e-6);
  is("  and keeps its energy, eV", B.energyOf(p) / QE, 1e3, 1e-2);
  // a weak one: the circle itself
  empty(0.4, 3e-8);
  B.outside = () => [1e-3, 0, 0];
  const e = B.spawn("e", 0, 0, 0, 1e3, 1),
    r = hypot(e.px, e.py) / (QE * 1e-3);
  run(20);
  is("  in 1 mT it stays on its circle, m", hypot(e.x, e.y - r), r, 1e-4);
  B.outside = undefined;
}
{
  // sources keep their current when the clock is late: a particle every 1/rate seconds of its time
  empty(0.4, 1e-4);
  B.ms = 0;
  B.things.push({ k: "B", x: 0, y: 0, w: 0.38, h: 0.38, B: 1 });
  B.place("gun-e", 0, 0, 0, 0, false);
  B.things[1].rate = 40;
  let made = 0;
  const spawn = B.spawn;
  B.spawn = function (...a) {
    made++;
    return spawn.apply(this, a);
  };
  run(400);
  B.spawn = spawn;
  is("dots of a source on a slow clock", made, (B.t / 1e-4) * 40, 1.01, 1);
  is("  the clock is slow", B.pace < 0.9 ? 1 : 0, 1, 0);
}

{
  // what each field leaves unchanged, exactly, on paper; the largest change on the way
  const keeps = (
    name,
    k,
    o,
    [x, y, ang, KE],
    sp,
    warp,
    n,
    law,
    size,
    within
  ) => {
    empty(0.4, warp);
    B.place(k, 0, 0, 0, 0, false);
    const f = Object.assign(B.things[0], o),
      p = B.spawn(sp, x, y, ang, KE, 1),
      was = law(p, f);
    let off = 0;
    for (let i = 0; i < n; i++) {
      run(1);
      off = max(off, abs(law(p, f) - was));
    }
    is(name, B.parts.length ? off / size : NaN, 0, within, 1);
    return p;
  };
  const K = (p) => (B.gamma(p) - 1) * p.m * C * C;
  const ring = keeps(
    "1/r deflector: K + qK₀ ln r stays, of K",
    "sector",
    { K: 2000, R: 0.2 },
    [0.05, 0, PI / 2, 300],
    "p",
    3e-8,
    300,
    (p, f) => K(p) + p.q * f.K * Math.log(hypot(p.x, p.y)),
    300 * QE,
    1e-3
  );
  is(
    "  and the ion has moved",
    hypot(ring.x - 0.05, ring.y) > 0.01 ? 1 : 0,
    1,
    0
  );
  keeps(
    "betatron: xp_y − yp_x + qr²B(t)/2 stays, of itself",
    "betatron",
    { R: 0.1, B: 0.005, dB: 2e4 },
    [0.02, 0, -PI / 2, 1e3],
    "e",
    3e-8,
    60,
    (p, f) =>
      p.x * p.py -
      p.y * p.px +
      (p.q * (p.x ** 2 + p.y ** 2) * (f.B + f.dB * (p.tt - f.t0))) / 2,
    0.02 * sqrt(2 * ME * 1e3 * QE),
    2e-3
  );
  for (const E of [1e6, 1e9, 1e10]) {
    // from rest in a plane wave: γ − 1 = a²/2 with a = (qEλ/2πmc²) sin φ
    empty(0.4, 1e-9);
    B.walls = [1e9, 1e9]; // it soon runs out of the picture, where flight ends
    B.place("light", 0, 0, 0, 0, false);
    const f = Object.assign(B.things[0], { w: 1e9, h: 1e9, E, lam: 0.03 }),
      p = B.spawn("e", 0, 0, 0, 1e-6, 1),
      a0 = (QE * E * f.lam) / (2 * PI * ME * C * C);
    let off = 0,
      top = 0;
    for (let i = 0; i < 200; i++) {
      run(1);
      const g = (a0 * Math.sin((2 * PI * (p.x - C * B.t)) / f.lam)) ** 2 / 2;
      top = max(top, g);
      off = max(off, abs(B.gamma(p) - 1 - g));
    }
    is(
      `electron in light of ${E} V/m: γ − 1, furthest off, of the top`,
      off / top,
      0,
      0.02,
      1
    );
  }
}
{
  // E across B: a proton let go drifts at E/B and swings 2mE/qB² to the side
  empty(4, 1e-6);
  B.place("B", 0, 0, 0, 0, false);
  B.place("E", 0, 0, 0, 0, false);
  Object.assign(B.things[0], { w: 4e3, h: 4e3, B: 0.05 });
  Object.assign(B.things[1], { w: 4e3, h: 4e3, Ey: 1000 });
  const p = B.spawn("p", 0, 0, 0, 1e-6, 1),
    turn = (2 * PI * MP) / (QE * 0.05);
  let wide = 0;
  while (B.t < 40 * turn) {
    run(1);
    wide = max(wide, abs(p.y));
  }
  is("drift across E and B, m/s", p.x / B.t, 1000 / 0.05, 5e-3);
  is("  and its swing, m", wide, (2 * MP * 1000) / (QE * 0.05 ** 2), 5e-3);
}

{
  // the path that is drawn follows the curve, also when one frame holds a third of a turn
  empty(0.4, 1e-6);
  B.things.push({ k: "B", x: 0, y: 0, w: 0.4, h: 0.4, B: 0.1 });
  const p = B.spawn("p", 0.05, 0, PI / 2, 1200, 1),
    r = sqrt(2 * MP * 1200 * QE) / (QE * 0.1);
  run(20, 1 / 5);
  let off = 0;
  for (let i = 1; i < p.trail.length; i++) {
    // the middle of each straight piece, from the middle of the circle at (0.05 + r, 0)
    const x = (p.trail[i][0] + p.trail[i - 1][0]) / 2,
      y = (p.trail[i][1] + p.trail[i - 1][1]) / 2;
    off = max(off, abs(hypot(x - 0.05 - r, y) - r));
  }
  is(
    "drawn circle: how far a straight piece misses it, of the view",
    off / 0.4,
    0,
    1e-3,
    1
  );
}

{
  // the ready-made muon ring: between the walls of a chamber a muon comes round, and round again
  B.presets.find(([name]) => name.startsWith("Muons"))[1]();
  Object.assign(B, { t: 0, slice: 0, pace: 1, ms: 1e9, walls: [0.5, 0.2875] });
  B.o.warp = 1e-8;
  run(5);
  const p = B.parts[0],
    a0 = Math.atan2(p.py, p.px);
  p.tau = 1; // this one does not decay
  let last = a0,
    turned = 0;
  const from = B.t;
  while (B.t < from + 3 / 39.93e6) {
    run(1);
    const a = Math.atan2(p.py, p.px);
    turned += Math.atan2(Math.sin(a - last), Math.cos(a - last));
    last = a;
  }
  is("muon ring: still in flight", B.parts.includes(p) ? 1 : 0, 1, 0);
  is(
    "  turns, against qB/2πγm",
    abs(turned) / 2 / PI,
    ((B.t - from) * QE * 0.3) / (2 * PI * p.m * B.gamma(p)),
    1e-3
  );
}

// ---------------------------------------------------------------- light on the bench
const Y = {
  console,
  Math,
  performance: { now: () => 0 }, // light may take the time it needs, however busy this computer is
  Path2D: class {
    moveTo() {}
    lineTo() {}
    closePath() {}
  },
  SYM: {},
  CKT_HELP: {},
  MATTER_EQS: {},
  CIRCUIT_PRESETS: {},
  circuitEnv: { photons: () => 0, light: () => 0 },
  ckt: { comps: [], u: 0.25, at: new Map(), board: null },
  parts: [],
  short: (x, unit) => `${x} ${unit}`,
};
Y.window = Y;
vm.createContext(Y);
for (const [f, more] of [
  ["circuit-core", "globalThis.Circuit ??= Circuit;"],
  ["optics", "globalThis.Optics = Optics;"],
  ["optics-parts", ""],
])
  vm.runInContext(read(`./${f}.js`) + "\n" + more, Y, { filename: f });
const O = Y.Optics,
  LAM = 587.56e-9;
let ids = 0;
/** puts parts on an empty sheet: [type, x, y, props] */
const lay = (...list) =>
    (Y.ckt.comps = list.map(([type, x, y, props]) => ({
      id: "c" + ids++,
      type,
      x,
      y,
      r: 0,
      props: {
        ...Object.fromEntries(
          Object.entries(Y.Circuit.PARTS[type].props).map(([k, v]) => [
            k,
            v.def,
          ])
        ),
        ...props,
      },
    }))),
  look = (c) => {
    O.update();
    return O.now.screens.get(c);
  },
  /** follows one ray that starts at (−3, h) along x, and gives every piece of it */
  shoot = (h, { lam = LAM, pol = 0, Lc = 0 } = {}) =>
    O.trace(
      [{ c: {}, light: [[lam, 1]], P: 1, rays: [[-3, h, 1, 0]], pol, Lc }],
      O.scene([])
    ).lines,
  gone = (lines) => lines.filter((l) => hypot(l.x1 - l.r.x, l.y1 - l.r.y) > 50),
  /** where the strongest piece that leaves crosses the axis */
  meets = (h, lam) => {
    const { r } = gone(shoot(h, { lam })).sort((a, b) => b.P - a.P)[0];
    return { at: r.x - (r.y * r.dx) / r.dy, f: (-h * r.dx) / r.dy };
  };
for (const [type, props] of [
  ["lens", {}],
  ["lens", { R1: 0.6, R2: 3, h: 0.6 }],
  ["lens", { R1: -2, R2: 2, mat: "SF10" }],
  ["achromat", {}],
  ["achromat", { f: -2 }],
  ["achromat", { f: 5, h: 0.5 }],
  ["ballens", { mat: "BK7" }],
]) {
  const [c] = lay([type, 0, 0, props]),
    F = O.foci(c),
    seen = meets(1e-4);
  is(
    `${type} ${JSON.stringify(props)}: the F that is drawn, m`,
    F.far,
    seen.at,
    1e-6
  );
  is("  and its focal length", F.f, seen.f, 1e-6);
  if (type === "achromat") {
    is("  is the one asked for", F.f, c.props.f, 1e-6);
    is(
      "  red meets blue, of f",
      (meets(1e-4, 656.27e-9).at - meets(1e-4, 486.13e-9).at) / F.f,
      0,
      1e-6,
      1
    );
  }
}
for (const [type, props] of [
  ["cmirror", {}],
  ["cmirror", { Rc: 0.1 }],
  ["dish", {}],
]) {
  const [c] = lay([type, 0, 0, props]);
  is(
    `${type} ${JSON.stringify(props)}: the F that is drawn, m`,
    O.foci(c).near,
    meets(1e-4).at,
    1e-6
  );
}
for (const mat of ["SF10", "BK7", "H2O"]) {
  // the least a prism of 60° can turn light
  let least = 999;
  for (let deg = -60; deg < 60; deg += 0.5) {
    lay(["prism", 0, 0, { mat, deg }]);
    for (const { r } of gone(shoot(0)))
      if (r.deep === 2 && !r.med.length)
        least = min(least, abs(Math.atan2(r.dy, r.dx)));
  }
  is(
    `a prism of ${mat} turns light by at least, rad`,
    least,
    2 * Math.asin(O.index(mat, LAM) / 2) - PI / 3,
    1e-4
  );
}
for (const pol of [0, PI / 2])
  for (const deg of [0, 56.6, 80]) {
    // no light is lost in clear glass: every piece that leaves adds up to what came
    lay(["block", 0, 0, { w: 0.5, h: 20, deg }]);
    is(
      `glass at ${deg}°, field at ${Math.round((pol * 180) / PI)}°: all that leaves`,
      gone(shoot(0, { pol })).reduce((s, l) => s + l.P, 0),
      1,
      3e-4
    );
  }
{
  const beam = { nm: 632.8, P: 1000 },
    lam = 632.8e-9;
  /** Mach–Zehnder: a loss-free pair of splitters, and what stands in one arm */
  const two = (...more) => {
    const c = lay(
      ["laser", -3, 0, beam],
      ["splitter", 0, 0, { deg: -45 }],
      ["mirror", 2, 0, { deg: -45 }],
      ["mirror", 0, 2, { deg: -45 }],
      ["splitter", 2, 2, { deg: -45 }],
      ["catcher", 4, 2, { h: 0.5 }],
      ["catcher", 2, 4, { h: 0.5, deg: 90 }],
      ...more
    );
    look(c[5]);
    return [5, 6].map((i) => O.now.screens.get(c[i])?.W ?? 0);
  };
  is("two equal arms: all of it goes one way", two()[0], 1, 1e-12);
  for (const nm of [100, 300]) {
    // ten metres are 10⁷ waves, so 16 digits leave 10⁻⁸ of one.
    // one mirror pushed back by s at 45° makes that way longer by √2 s
    const c = two();
    Y.ckt.comps[2].props.nm = nm;
    const [a, b] =
      (look(Y.ckt.comps[5]),
      [5, 6].map((i) => O.now.screens.get(Y.ckt.comps[i])?.W ?? 0));
    is(
      `  a mirror pushed by ${nm} nm`,
      a,
      Math.cos((PI * sqrt(2) * nm * 1e-9) / lam) ** 2,
      1e-7
    );
    is("  and the two ways together", a + b, c[0] + c[1], 1e-12);
  }
  /** what a film or a gap lets through, by the sum of all echoes (Airy) */
  for (const deg of [0, 5, 40]) {
    const c = lay(
        ["laser", -3, 0, beam],
        ["etalon", 0, 0, { deg }],
        ["catcher", 4, 0, {}]
      ),
      half = (2 * PI * 10e-6 * Math.cos((deg * PI) / 180)) / lam;
    is(
      `Fabry–Pérot at ${deg}°`,
      look(c[2]).W,
      1 / (1 + ((4 * 0.9) / 0.01) * Math.sin(half) ** 2),
      1e-9
    );
  }
  for (const [n, a, d] of [
    [1, 20, 20],
    [2, 4, 20],
  ]) {
    const c = lay(
        ["laser", -3, 0, beam],
        ["slits", 0, 0, { n, a, d }],
        ["catcher", 5, 0, { h: 2 }]
      ),
      S = look(c[2]),
      law = (y) => {
        const th = Math.atan2(y, 5),
          q = (PI * 1e-6 * Math.sin(th)) / lam,
          one = Math.sin(a * q) / (a * q);
        return (one * (n > 1 ? Math.cos(d * q) : 1)) ** 2 * Math.cos(th);
      },
      ys = [...S.P].map((_, i) => ((i + 0.5) / S.P.length - 0.5) * 2),
      top = max(...S.P),
      best = max(...ys.map(law));
    is(
      `${n} slit(s): the whole pattern, furthest off, of its top`,
      max(...ys.map((y, i) => abs(S.P[i] / top - law(y) / best))),
      0,
      0.015,
      1
    );
    const M = O.measure(S, 2);
    if (n > 1)
      is(
        "  distance of the lines that is shown, m",
        M.gap,
        (5 * lam) / 20e-6,
        0.02
      );
    else
      is("  width that is shown, m", M.wide, (0.8859 * 5 * lam) / 20e-6, 0.02);
  }
  // no part gives out more light than it gets, whatever is typed
  for (const [type, k] of [
    ["splitter", "R"],
    ["mirror", "R"],
    ["etalon", "R"],
    ["grating", "open"],
  ])
    is(
      `${type}: the most it may be set to`,
      Y.Circuit.PARTS[type].props[k].max,
      1,
      0
    );
}
{
  // nothing shines through the housing of a source, and its own light gets out
  const [, , w] = lay(
    ["laser", -3, 0, { P: 1000 }],
    ["laser", 0, 0, { P: 500, nm: 500 }],
    ["catcher", 3, 0, {}]
  );
  is("a laser behind a laser: light on the screen, W", look(w).W, 0.5, 1e-12);
}
{
  // a part is put on the middle of the nearest beam, square to it
  lay(["laser", -3, 0, { deg: 10 }], ["laser", -3, 5, { w: 0.4 }]);
  O.update();
  const at = O.beamAt(1, 0.2),
    a = PI / 18;
  is("nearest beam: its direction", at.a, a, 1e-12);
  is(
    "  a place on it",
    (at.x + 3) * Math.sin(a) - at.y * Math.cos(a),
    0,
    1e-12,
    1
  );
  is("  the middle of a wide one", O.beamAt(1, 4.6).y, 5, 1e-12);
  // a lens that only grazes a beam bends it: it is put on the beam that comes, not on that
  const [, L] = lay(["laser", -3, 0, { w: 0.4 }], ["lens", 0, 0.5, { h: 1 }]);
  O.update();
  const to = O.beamAt(L.x, L.y, L);
  is("a lens goes to the light that comes to it: height", to.y, 0, 1e-12, 1);
  is("  and is not turned", to.a, 0, 1e-12, 1);
}
{
  // every number of every part at both of its ends: no light is made, and nothing breaks
  let most = 0,
    left = 0,
    all = 0,
    broken = 0;
  for (const [type, D] of Object.entries(Y.Circuit.PARTS)) {
    if (!O.KINDS[type]?.make || D.group === "Light sources") continue;
    for (const [k, v] of Object.entries(D.props))
      for (const end of [v.min, 0, v.max])
        for (const deg of [0, 37]) {
          if (typeof v.def !== "number" || end === undefined) continue;
          if (end < v.min || end > v.max) continue;
          lay([type, 0, 0, { deg, [k]: end }]);
          const lines = shoot(0.13),
            out = gone(lines).filter(
              (l) => abs(hypot(l.x1 - l.r.x, l.y1 - l.r.y) - 60) < 1e-6
            );
          all++;
          if (out.length) left++;
          if (!lines.every((l) => Number.isFinite(l.x1 + l.y1 + l.P))) broken++;
          most = max(
            most,
            out.reduce((s, l) => s + l.P, 0)
          );
        }
  }
  is(
    "all parts at their ends: the most light that leaves, of what came",
    max(1, most),
    1,
    1e-9
  );
  is("  places that are not a number", broken, 0, 0, 1);
  is(
    "  light does leave most of them",
    left > 0.8 * all && all > 200 ? 1 : 0,
    1,
    0
  );
}

// ---------------------------------------------------------------- heat that travels as light
{
  const Z = {
    Math,
    Room: { box: null, kept: () => 0 },
    Blasts: { fires: [] },
    N: null,
    parts: [],
    STUFF: { Cu: { rho: 8960, c: 385 } },
    ckt: { sun: 0, comps: [], u: 0.25, at: new Map(), board: null },
    pinAt: (c, k) => [c.x + (k - 0.5) * 0.01, c.y],
  };
  vm.createContext(Z);
  vm.runInContext(read("./rays.js") + "\nglobalThis.Rays = Rays;", Z);
  const bar = (id, x, T) => ({
      id,
      type: "bar",
      x,
      y: 0,
      props: { L: 10, A: 100 },
      S: { T: Array(10).fill(T) },
    }),
    skin = 2 * sqrt(PI * 1e-4) * 0.1,
    // the joules that light left in a bar; its own step (circuit-core.js) turns them into warmth
    got = (c) => c.S.lit.reduce((a, b) => a + b, 0);
  for (const d of [1, 3]) {
    const a = bar("a", 0, 1000),
      b = bar("b", d, 300);
    Z.ckt.comps = [a, b];
    Z.Rays.reset();
    Z.Rays.step(1, { rho: 1.2 }, 293, 0);
    const share = (0.09 * 5.670374419e-8 * skin ** 2) / (16 * PI * d * d);
    is(
      `two warm bars ${d} m apart: W from one to the other`,
      got(b) - got(a),
      share * (1000 ** 4 - 300 ** 4),
      1e-3
    );
    // what a bar sends to the room at 293 K its own step has counted already
    is(
      "  what falls on the cold one, beyond the room's own light, W",
      got(b),
      share * (1000 ** 4 - 293 ** 4),
      1e-3
    );
  }
}
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
