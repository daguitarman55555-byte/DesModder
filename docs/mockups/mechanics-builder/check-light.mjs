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
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
