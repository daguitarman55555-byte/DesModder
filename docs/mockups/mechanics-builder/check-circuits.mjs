// The electric parts against answers on paper: each circuit is built from its parts, run by the solver
// that runs the page, and compared with a closed form or a conservation law worked out here.
//   node docs/mockups/mechanics-builder/check-circuits.mjs
import { createRequire } from "module";
const need = createRequire(import.meta.url),
  Circuit = need("./circuit-core.js");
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
const { PI, sqrt, exp, log, hypot, abs, max } = Math,
  VT = 0.025852,
  H = 1 / 960;
/** parts: {name: [type, props]}; wires: "a.0 b.1, c.0 d.0"; the name g is a ground */
function sheet(parts, wires, env = {}) {
  const comps = Object.entries({ g: ["ground"], ...parts }).map(
      ([id, [type, props]]) => ({
        id,
        type,
        props: {
          ...Object.fromEntries(
            Object.entries(Circuit.PARTS[type].props).map(([k, s]) => [
              k,
              s.def,
            ])
          ),
          ...props,
        },
      })
    ),
    pin = (s) => [s.split(".")[0], +s.split(".")[1]],
    B = new Circuit.Board(
      comps,
      wires.split(",").map((w) => w.trim().split(" ").map(pin)),
      { sun: 0, light: () => 0, touched: () => false, ...env }
    );
  B.meters = true;
  const c = (n) => B.comps.find((x) => x.id === n),
    spin = B.comps.filter((x) => Circuit.SPINS.has(x.type));
  let E0 = null;
  const held = () =>
    B.stored() +
    spin.reduce((s, m) => s + 0.5 * Circuit.inertia(m) * m.S.om ** 2, 0);
  let rub = 0;
  return {
    B,
    c,
    v: (n) => B.v(c(n)),
    i: (n) => B.current(c(n)),
    press(n, on) {
      c(n).S.closed = on;
      B.changed();
    },
    run(T, h = H, each) {
      E0 ??= held();
      for (let k = 0, n = Math.round(T / h); k < n; k++) {
        const w = spin.map((m) => {
          m.S.own = { J: Circuit.inertia(m), T: m.load ?? 0 };
          return m.S.om;
        });
        B.step(h);
        spin.forEach((m, j) => {
          const u = (w[j] + m.S.om) / 2;
          rub += h * (m.props.b * u * u - (m.load ?? 0) * u);
        });
        each?.(B.t);
      }
    },
    /** what the sources gave, less the heat, the rubbing and what is held, as a share of the first */
    balance() {
      const [src, heat] = B.W;
      return [src, heat + rub + held() - E0];
    },
  };
}
/** one source, one part in line with R, and the ground: "s", "r" and "x" */
const inline = (type, props, eps, R, env) =>
  sheet(
    {
      s: ["battery", { eps, r: 1e-3 }],
      r: ["resistor", { R }],
      x: [type, props],
    },
    "s.0 r.0, r.1 x.0, x.1 g.0, s.1 g.0",
    env
  );

{
  // a coil and a resistance: the time constant is L/R
  const b = inline("inductor", { L: 1, r: 1 }, 9, 9);
  b.run(0.1);
  is(
    "coil after one L/R, A",
    b.i("x"),
    (9 / 10.001) * (1 - exp(-1.0001)),
    1e-4
  );
  b.run(1.4);
  const [a, z] = b.balance();
  is("  energy given = heat + held, J", z, a, 1e-4);
}
{
  // two capacitors joined by a switch: the charge stays, half the energy goes
  const b = sheet(
    {
      a: ["capacitor", { C: 0.05, v0: 10 }],
      k: ["switch"],
      b: ["capacitor", { C: 0.05 }],
    },
    "a.0 k.0, k.1 b.0, a.1 g.0, b.1 g.0"
  );
  b.run(0.1);
  b.press("k", true);
  b.run(1);
  is("a charged capacitor joined to an empty one, V", b.v("b"), 5, 1e-6);
  is("  charge stays, C", 0.05 * (b.v("a") + b.v("b")), 0.5, 1e-6);
  is("  half the energy went into heat, J", b.B.W[1], 1.25, 1e-6);
}
{
  // capacitors in line share a voltage as 1/C; side by side they add
  const b = sheet(
    {
      s: ["battery", { eps: 12, r: 1 }],
      a: ["capacitor", { C: 0.01 }],
      b: ["capacitor", { C: 0.03 }],
      c: ["capacitor", { C: 0.02 }],
    },
    "s.0 a.0, a.1 b.0, b.1 g.0, s.0 c.0, c.1 g.0, s.1 g.0"
  );
  b.run(2);
  is("10 mF in line with 30 mF on 12 V, V", b.v("a"), 9, 1e-4);
  const [a, z] = b.balance();
  is("  half of what the battery gave is held, J", b.B.stored(), a / 2, 1e-3);
  is("  energy, J", z, a, 1e-3);
}
{
  // AC: phasors. rms of the current, how late it is, and the mean power
  for (const [f, L, C] of [
    [50, 0.05, 1e-4],
    [5, 0.5, 2e-3],
    [71.1762543, 0.05, 1e-4],
  ]) {
    const b = sheet(
      {
        s: ["ac", { eps: 10, f, r: 1 }],
        r: ["resistor", { R: 9 }],
        l: ["inductor", { L, r: 0 }],
        c: ["capacitor", { C }],
      },
      "s.0 r.0, r.1 l.0, l.1 c.0, c.1 g.0, s.1 g.0"
    );
    const w = 2 * PI * f,
      X = w * L - 1 / (w * C),
      Z = hypot(10, X);
    b.run(Math.ceil(2 * f) / f + 10 * ((2 * L) / 10));
    const t0 = b.B.t,
      T = Math.max(1, Math.round(f / 5)) / f,
      n = Math.round(T * 5760);
    let q = 0,
      re = 0,
      im = 0;
    b.run(T, T / n, (t) => {
      const i = b.i("r");
      q += i * i;
      re += (2 / n) * i * Math.sin(w * t);
      im += (2 / n) * i * Math.cos(w * t);
    });
    void t0;
    is(
      `${f.toFixed(1)} Hz through R, L, C: rms, A`,
      sqrt(q / n),
      10 / Z / sqrt(2),
      3e-3
    );
    is("  its phase, rad", Math.atan2(im, re), -Math.atan2(X, 10), 5e-3, 1);
  }
}
{
  // diode, LED, and what they do the other way round
  const b = inline(
    "led",
    { nm: 625, I: 0.02 },
    5,
    (5 - 1239.84 / 625 + 0.05) / 0.02
  );
  b.run(0.1);
  is(
    "red LED at its rated 20 mA, V",
    b.v("x"),
    1239.84 / 625 - 0.15 + 0.1,
    1e-3
  );
  const c = inline(
    "led",
    { nm: 470, I: 0.02 },
    5,
    (5 - 1239.84 / 470 + 0.05) / 0.02
  );
  c.run(0.1);
  is("blue LED at 20 mA, V", c.v("x"), 1239.84 / 470 - 0.05, 1e-3);
  const d = inline("diode", {}, -9, 100);
  d.run(0.1);
  is("a diode the wrong way: hardly a leak, A", d.i("x"), 0, 1, 2e-11);
}
{
  // solar cell: I_sc, V_oc and the best point, from I = I_L − I_s(e^{(V+Ir)/nV_T} − 1)
  const E = 1000,
    N = 10,
    nv = 1.3 * VT * N,
    IL = (E * 100 * 1e-4 * 0.45 * 0.9) / N,
    Is = 1e-10;
  const at = (R) => {
    const b = sheet(
      { x: ["solar", {}], r: ["resistor", { R }] },
      "x.0 r.0, r.1 g.0, x.1 g.0",
      { sun: E }
    );
    b.run(0.05);
    return [b.i("r"), b.v("r")];
  };
  is("solar cell shorted, A", at(1e-3)[0], IL, 1e-6);
  is("  open, V", at(1e7)[1], nv * log(IL / Is + 1), 1e-5);
  let best = 0,
    want = 0;
  for (let k = 0; k <= 400; k++) {
    const i = (IL * k) / 400,
      u = nv * log((IL - i) / Is + 1);
    want = max(want, i * (u - 0.2 * i));
  }
  for (let R = 5; R < 40; R += 0.25)
    best = max(
      best,
      at(R).reduce((a, x) => a * x)
    );
  is("  most power, W", best, want, 2e-3);
}
{
  // a transistor: I_C = βI_B while it amplifies, 0.2 V or less when it is full on
  const amp = (Rb, Rc) => {
    const b = sheet(
      {
        s: ["battery", { eps: 9, r: 1e-3 }],
        rb: ["resistor", { R: Rb }],
        rc: ["resistor", { R: Rc }],
        q: ["npn", { beta: 150, Is: 1e-14 }],
      },
      "s.0 rb.0, s.0 rc.0, rb.1 q.0, rc.1 q.1, q.2 g.0, s.1 g.0"
    );
    b.run(0.05);
    const { ib, ic } = b.c("q").S;
    return [
      ib,
      ic,
      b.B.V[b.c("q").n[1]],
      b.i("rb"),
      b.i("rc"),
      b.B.V[b.c("q").n[0]],
    ];
  };
  const [ib, ic, vc, i1, i2, vb] = amp(1e6, 100);
  is("NPN amplifying: gain", ic / ib, 150, 1e-6);
  is("  V_BE = V_T ln(I_C/I_s), V", vb, VT * log(ic / 1e-14), 1e-6);
  is("  what it takes is what the resistors bring, A", i1 + i2, ib + ic, 1e-6);
  const s = amp(1e4, 1e3);
  is("NPN full on, V", s[2], 0.05, 1, 0.1);
  is("  gain forced to R's", s[1], (9 - s[2]) / 1e3, 1e-5);
  void vc;
}
{
  // MOSFET, both ways of working
  const at = (Vg, Rd) => {
    const b = sheet(
      {
        s: ["battery", { eps: 10, r: 1e-3 }],
        vg: ["battery", { eps: Vg, r: 1e-3 }],
        rd: ["resistor", { R: Rd }],
        q: ["nmos", { Vt: 2, k: 0.5 }],
      },
      "s.0 rd.0, rd.1 q.1, vg.0 q.0, q.2 g.0, s.1 g.0, vg.1 g.0"
    );
    b.run(0.05);
    return [b.i("rd"), b.B.V[b.c("q").n[1]]];
  };
  is("MOSFET full: ½k(V_GS − V_t)², A", at(3, 10)[0], 0.25, 1e-3);
  // in its other way: k(u v − v²/2) = (10 − v)/R
  const R = 10,
    u = 3,
    B2 = u + 1 / (0.5 * (R + 1e-3)),
    v = B2 - sqrt(B2 * B2 - (2 * 10) / (0.5 * (R + 1e-3)));
  is("  half open, V", at(5, R)[1], v, 1e-4);
  is("  shut, A", at(1.9, 10)[0], 0, 1e-8);
}
{
  // relay: pulls in when L/R lets the coil's current reach its mark
  const b = sheet(
    {
      s: ["battery", { eps: 9, r: 1e-3 }],
      k: ["switch"],
      x: ["relay", {}],
      w: ["resistor", { R: 100 }],
    },
    "s.0 k.0, k.1 x.0, x.1 g.0, s.1 g.0, s.0 x.2, x.3 w.0, w.1 g.0"
  );
  b.run(0.05);
  is(
    "relay at rest: no current through the open contact, A",
    b.i("w"),
    0,
    1e-6
  );
  b.press("k", true);
  const t0 = b.B.t;
  let when = 0;
  b.run(0.2, 1 / 9600, (t) => (when ||= b.c("x").S.on ? t - t0 : 0));
  is(
    "  pulls in after −(L/R) ln(1 − RI/ε), s",
    when,
    -(0.5 / 50) * log(1 - (0.05 * 50) / 9),
    0.05
  );
  is("  and its contact carries, A", b.i("w"), 9 / 100, 1e-3);
}
{
  // fuse: τh' = (I/2I₀)² − h, melts at h = 1
  for (const I of [2.2, 4, 40]) {
    const b = inline("fuse", { I: 1 }, 10 * I, 10 - 0.011);
    let when = 0;
    b.run(3, H, (t) => (when ||= b.c("x").S.blown ? t : 0));
    is(
      `fuse of 1 A at ${I} A melts after, s`,
      when,
      -0.25 * log(1 - 4 / I ** 2),
      0.02,
      max(0.05, -0.25 * log(1 - 4 / I ** 2))
    );
  }
  const b = inline("fuse", { I: 1 }, 19, 10);
  b.run(5);
  is("  and never at 1.9 A", +b.c("x").S.blown, 0, 0);
}
{
  // lamp: at its rating, and cold, when it takes ten times as much and more
  const b = inline("lamp", { P: 5, V: 9 }, 9, 1e-3);
  b.run(1e-7, 1e-7);
  const first = b.i("x");
  b.run(2);
  is("lamp at its rated voltage, W", b.v("x") * b.i("x"), 5, 2e-3);
  is("  its filament, K", b.c("x").S.T, 2700, 2e-3);
  is(
    "  the first rush of current, times the rest",
    first / b.i("x"),
    (2700 / 300) ** 1.2,
    0.02
  );
}
{
  // motor: stall, no load, and the power between them
  const p = { K: 0.3, R: 1, L: 0.01, mf: 0.5, rf: 0.2, b: 0.0005 },
    b = inline("motor", p, 9, 1e-3);
  b.c("x").props.b = 0;
  b.run(20);
  is("motor without load: ω = V/K, rad/s", b.c("x").S.om, 30, 1e-4);
  b.c("x").load = -0.6;
  b.run(20);
  is(
    "  under 0.6 N·m, rad/s",
    b.c("x").S.om,
    (9 - (0.6 / 0.3) * 1.002) / 0.3,
    1e-4
  );
  const c = inline("motor", p, 9, 1e-3);
  c.run(1.5);
  // R i + Kω = V and Jω' = Ki − bω, with the winding's own 10 ms: two exponentials
  const J = 0.01,
    R = 1.002,
    tr = R / 0.01 + 0.0005 / J,
    de = (R * 0.0005 + 0.09) / (0.01 * J),
    d = sqrt(tr * tr - 4 * de),
    [l1, l2] = [(-tr + d) / 2, (-tr - d) / 2],
    we = (9 * 0.3) / (R * 0.0005 + 0.09);
  is(
    "  as it speeds up, rad/s",
    c.c("x").S.om,
    we * (1 + (l2 * exp(l1 * 1.5) - l1 * exp(l2 * 1.5)) / (l1 - l2)),
    1e-3
  );
  const [a, z] = c.balance();
  is("  energy: heat, rubbing and flywheel, J", z, a, 2e-3);
}
{
  // the smallest motors: a flywheel so light that winding and wheel swing against each other
  for (const [K, R, L, J] of [
    [1, 1, 1e-3, 1e-5],
    [0.05, 1, 1e-4, 1e-7],
    [5, 0.1, 1e-3, 1e-3],
  ]) {
    const b = inline("motor", { K, R, L, b: 0, mf: 2 * J, rf: 1 }, 9, 1e-3),
      a = (R + 2e-3) / (2 * L),
      w = sqrt(max(0, (K * K) / (L * J) - a * a));
    let top = 0;
    b.run(1, 1 / 2880, () => (top = max(top, b.c("x").S.om)));
    is(
      `a motor of ${J} kg·m² settles at V/K, rad/s`,
      b.c("x").S.om,
      9 / K,
      1e-6
    );
    is(
      "  and overshoots no more than e^{−πa/ω}",
      +(top <= (9 / K) * (1 + exp((-PI * a) / w)) * 1.001),
      1,
      0
    );
    const [src, z] = b.balance();
    is("  energy, J", z, src, 0.05);
  }
}
{
  // a generator turned by a weight's steady pull, into a resistance: Kω = i(R + R₂), Ki = M
  const b = sheet(
    { x: ["motor", { b: 0 }], r: ["resistor", { R: 5 }] },
    "x.0 r.0, r.1 g.0, x.1 g.0"
  );
  b.c("x").load = 0.3;
  b.run(30);
  is("generator turned by 0.3 N·m, A", abs(b.i("r")), 1, 1e-3);
  is("  its speed, rad/s", b.c("x").S.om, 6 / 0.3, 1e-3);
}
{
  // heat into current: Cε at balance, best into a load
  const p = { heat: 60, S: 0.05, r: 2, k: 0.12, Ch: 0.4 },
    b = sheet(
      { x: ["teg", p], r: ["resistor", { R: 2 }] },
      "x.0 r.0, r.1 g.0, x.1 g.0"
    );
  b.run(60);
  let T = 500;
  for (let k = 0; k < 200; k++) {
    const i = (0.05 * (T - 300)) / 4;
    T = 300 + (60 - 0.05 * T * i + 0.5 * i * i * 2) / 0.12;
    T = 0.5 * T + 0.5 * (300 + 4 * (0.05 * T > 0 ? i / 0.05 : 0));
  }
  // solved again by halving, which cannot go wrong
  let [lo, hi] = [300, 900];
  for (let k = 0; k < 80; k++) {
    const m = (lo + hi) / 2,
      i = (0.05 * (m - 300)) / 4;
    60 - 0.12 * (m - 300) - 0.05 * m * i + i * i > 0 ? (lo = m) : (hi = m);
  }
  is("thermoelectric generator, hot side, K", b.c("x").S.T, lo, 1e-4);
  is("  current, A", b.i("r"), (0.05 * (lo - 300)) / 4, 1e-4);
}
{
  // open, it warms up and gives nothing
  const b = sheet(
    { x: ["teg", {}], r: ["voltmeter"] },
    "x.0 r.0, r.1 g.0, x.1 g.0"
  );
  b.c("x").S.T = 400;
  let most = 0;
  b.run(0.2, H, () => (most = max(most, abs(b.i("x")))));
  is("open heat generator while it warms, A", most, 0, 1e-5, 1);
  // a flash into a rod: what it brings is what the resistance to earth makes of it
  const f = sheet(
    { x: ["spike"], r: ["resistor", { R: 10 }] },
    "x.0 r.0, r.1 g.0"
  );
  f.c("x").S.I = 1000;
  f.run(1e-3);
  is(
    "1 kA of lightning through 10 Ω, J",
    f.B.W[0],
    1000 ** 2 * 10 * f.B.t,
    1e-6
  );
  is("  all of it heat, J", f.B.W[1], f.B.W[0], 1e-6);
  // silly numbers give no nonsense: a leak of heat or a Seebeck voltage beyond all measure
  for (const p of [{ k: 1e9 }, { S: 1e3 }, { S: 0.5, Ch: 1e-3 }]) {
    const b = sheet(
      { x: ["teg", p], r: ["resistor", { R: 2 }] },
      "x.0 r.0, r.1 g.0, x.1 g.0"
    );
    b.run(5);
    const { T } = b.c("x").S,
      q = { heat: 60, S: 0.05, r: 2, k: 0.12, ...p },
      i = b.i("r");
    is(
      `heat generator with ${JSON.stringify(p)}: heat in = heat out, W`,
      q.k * (T - 300) + q.S * T * i - 0.5 * i * i * q.r,
      60,
      1e-3
    );
  }
}
{
  // silly circuits still have an answer
  let b = sheet({ a: ["battery", { eps: 9, r: 0.2 }] }, "a.0 g.0, a.1 g.0");
  b.run(0.1);
  is("battery shorted by a wire, A", abs(b.i("a")), 45, 1e-9);
  b = sheet(
    {
      a: ["battery", { eps: 9, r: 0.001 }],
      b: ["battery", { eps: 6, r: 0.001 }],
    },
    "a.0 b.0, a.1 b.1"
  );
  b.run(0.1);
  is("9 V and 6 V side by side, no ground: A", abs(b.i("a")), 1500, 1e-6);
  b = sheet({ a: ["battery", {}], r: ["resistor", {}] }, "a.0 r.0, a.1 r.1");
  b.run(0.1);
  is("a loop with no ground, A", b.i("r"), 9 / 10.2, 1e-6);
  is(
    "  whose zero is the − of the battery, V",
    b.B.V[b.c("r").n[0]],
    90 / 10.2,
    1e-6
  );
  b = sheet(
    {
      s: ["battery", { eps: 10, r: 1 }],
      a: ["inductor", { L: 1, r: 0 }],
      b: ["inductor", { L: 3, r: 0 }],
    },
    "s.0 a.0, s.0 b.0, a.1 g.0, b.1 g.0, s.1 g.0"
  );
  b.run(10);
  is(
    "coils without resistance side by side: 3 to 1",
    b.i("a") / b.i("b"),
    3,
    1e-4
  );
  is("  together, A", b.i("a") + b.i("b"), 10, 1e-4);
  b = sheet(
    {
      s: ["battery", { eps: 10, r: 1 }],
      a: ["inductor", { L: 1, r: 1 }],
      b: ["inductor", { L: 3, r: 1 }],
    },
    "s.0 a.0, a.1 b.0, b.1 g.0, s.1 g.0"
  );
  b.run(1);
  is("coils in line, A", b.i("a"), (10 / 3) * (1 - exp(-0.75)), 1e-4);
}
{
  // a coil cut off: the arc takes its energy, and nothing is made or lost
  const b = sheet(
    {
      s: ["battery", { eps: 9, r: 1 }],
      k: ["switch"],
      l: ["inductor", { L: 1, r: 1 }],
    },
    "s.0 k.0, k.1 l.0, l.1 g.0, s.1 g.0"
  );
  b.press("k", true);
  b.run(5);
  const [a0, z0] = b.balance();
  is("coil on 9 V, energy before it is cut, J", z0, a0, 1e-3);
  b.press("k", false);
  let arc = 0;
  b.run(1, H, () => (arc = max(arc, abs(b.v("k")))));
  const [a, z] = b.balance();
  is("  after the spark, J", z, a, 1e-2, 10.125);
  is("  the current is gone, A", b.i("l"), 0, 1e-4);
}
// ---------------------------------------------------------------- logic
{
  const TABLE = {
    and: [0, 0, 0, 1],
    or: [0, 1, 1, 1],
    nand: [1, 1, 1, 0],
    nor: [1, 0, 0, 0],
    xor: [0, 1, 1, 0],
  };
  for (const [type, want] of Object.entries(TABLE)) {
    // by real switches and pull-down resistors, and read as volts on a load
    const b = sheet(
      {
        v: ["battery", { eps: 5, r: 0.1 }],
        a: ["switch"],
        b: ["switch"],
        ra: ["resistor", { R: 1e4 }],
        rb: ["resistor", { R: 1e4 }],
        x: [type],
        rl: ["resistor", { R: 1e4 }],
      },
      "v.0 a.0, v.0 b.0, a.1 x.0, b.1 x.1, x.0 ra.0, ra.1 g.0, x.1 rb.0, rb.1 g.0, x.2 rl.0, rl.1 g.0, v.1 g.0"
    );
    const seen = want.map((_, k) => {
      b.press("a", !!(k & 2));
      b.press("b", !!(k & 1));
      b.run(0.01);
      return b.v("rl");
    });
    is(
      `${type.toUpperCase()} on switches, all four rows, V`,
      max(...seen.map((v, k) => abs(v - (want[k] * 5e4) / 10100))),
      0,
      1e-2
    );
  }
}
{
  // a flip-flop that is fed its own opposite halves the clock
  const b = sheet(
    { c: ["clock", { f: 10 }], d: ["dff"], e: ["dff"] },
    "c.0 d.1, d.3 d.0, d.2 e.1, e.3 e.0"
  );
  let up = [0, 0, 0],
    was = [0, 0, 0];
  b.run(8, H, () => {
    ["c", "d", "e"].forEach((n, k) => {
      const v = b.B.V[b.c(n).n[n === "c" ? 0 : 2]] > 2.5;
      if (v && !was[k]) up[k]++;
      was[k] = v;
    });
  });
  is("a clock of 10 Hz rises in 8 s", up[0], 80, 0, 80);
  is("  through one flip-flop", up[1], 40, 0, 40);
  is("  and through two", up[2], 20, 0, 20);
}
{
  // a gate that drives a coil: what its 5 V gives is heat and field
  const b = sheet(
    { c: ["clock", { f: 3 }], n: ["not"], l: ["inductor", { L: 5, r: 40 }] },
    "c.0 n.0, n.1 l.0, l.1 g.0"
  );
  b.run(2);
  const [src, z] = b.balance();
  is("a gate drives a coil: energy, J", z, src, 1e-4);
  is("  and it gives something", +(src > 0.01), 1, 0);
}
{
  // a latch of two NANDs keeps a bit; two drivers on a wire that disagree leave it halfway
  const b = sheet(
    {
      h: ["high"],
      n: ["nand"],
      m: ["nand"],
      s: ["switch"],
      r: ["switch"],
      ps: ["resistor", { R: 1e4 }],
      pr: ["resistor", { R: 1e4 }],
      v: ["battery", { eps: 5, r: 0.1 }],
    },
    "v.0 ps.0, v.0 pr.0, v.1 g.0, ps.1 n.0, pr.1 m.1, s.0 n.0, s.1 g.0, r.0 m.1, r.1 g.0, n.2 m.0, m.2 n.1"
  );
  const Q = () => b.B.lv[b.c("n").n[2]],
    tap = (k) => {
      b.press(k, true);
      b.run(0.01);
      b.press(k, false);
      b.run(0.05);
      return Q();
    };
  is(
    "a latch set, kept, cleared, set",
    [tap("s"), Q(), tap("r"), Q(), tap("s")].join("") * 1,
    11001,
    0
  );
  const c = sheet(
    { h: ["high"], i: ["not"], p: ["probe"] },
    "h.0 i.0, i.1 p.0, h.0 p.0"
  );
  c.run(0.01);
  is("two outputs against each other, V", c.B.V[c.c("p").n[0]], 2.5, 1e-3);
}
{
  // memory: written on the clock's edge, read back, and off it lets go of its wires
  const comps = {
      m: ["ram", { A: 3, D: 4 }],
      ck: ["hand", { on: 0 }],
      w: ["hand", { on: 1 }],
      en: ["hand", { on: 1 }],
    },
    wires = ["w.0 m.7", "ck.0 m.8", "en.0 m.9"];
  for (let k = 0; k < 7; k++) {
    comps["i" + k] = ["hand", { on: 0 }];
    wires.push(`i${k}.0 m.${k}`);
  }
  for (let k = 0; k < 4; k++) {
    comps["r" + k] = ["resistor", { R: 1e4 }];
    wires.push(`m.${10 + k} r${k}.0`, `r${k}.1 g.0`);
  }
  const b = sheet(comps, wires.join(", ")),
    hand = (n, v) => {
      b.c(n).props.on = v;
      b.B.wake(b.c(n));
    },
    set = (from, n, x) => {
      for (let k = 0; k < n; k++) hand("i" + (from + k), (x >> k) & 1);
    },
    read = () =>
      [0, 1, 2, 3].reduce((s, k) => s + ((b.v("r" + k) > 2.5) << k), 0);
  const word = (a) => (a * 7 + 3) & 15;
  hand("en", 0);
  for (let a = 0; a < 8; a++) {
    set(0, 3, a);
    set(3, 4, word(a));
    b.run(0.005);
    hand("ck", 1);
    b.run(0.005);
    hand("ck", 0);
    b.run(0.005);
  }
  is("memory that is off holds nothing up", read(), 0, 0);
  hand("w", 0);
  hand("en", 1);
  let wrong = 0;
  for (let a = 7; a >= 0; a--) {
    set(0, 3, a);
    b.run(0.005);
    if (read() !== word(a)) wrong++;
  }
  is("  all eight words come back, wrong", wrong, 0, 0);
}

// ---------------------------------------------------------------- poles and swings
const Modes = need("./circuit-modes.js");
{
  // eigenvalues of a matrix with known ones, put out of shape by a turn
  const want = [
      [1e-9, 0],
      [0.3, 0.4],
      [0.3, -0.4],
      [-2, 0],
      [5, 0],
      [5.0001, 0],
    ],
    n = 6,
    D = Array.from({ length: n }, () => new Array(n).fill(0));
  D[0][0] = 1e-9;
  D[1][1] = D[2][2] = 0.3;
  D[1][2] = 0.4;
  D[2][1] = -0.4;
  D[3][3] = -2;
  D[4][4] = 5;
  D[5][5] = 5.0001;
  // S D S⁻¹ with S made of shears, whose inverses are known
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let k = 0; k < 40; k++) {
    const i = k % n,
      j = (i + 1 + (k % (n - 1))) % n,
      s = rnd();
    if (i === j) continue;
    for (let q = 0; q < n; q++) D[i][q] += s * D[j][q];
    for (let q = 0; q < n; q++) D[q][j] -= s * D[q][i];
  }
  const got = Modes.eigen(D);
  let worst = 0;
  for (const [a, b] of want)
    worst = max(worst, Math.min(...got.map(([x, y]) => hypot(x - a, y - b))));
  is(
    "eigenvalues of a known 6 by 6 matrix, off by",
    got.length === n ? worst : 9,
    0,
    1e-9
  );
}
{
  const b = inline("capacitor", { C: 1e-3 }, 9, 100);
  b.run(0.01);
  const V = [...b.B.V],
    u = b.c("x").S.y,
    m = Modes.modes(b.B);
  is("R and C: one time constant, s", -1 / m.list[0].re, 0.1 + 1e-6, 1e-9);
  is(
    "  asking changes nothing",
    max(...V.map((v, i) => abs(v - b.B.V[i])), abs(u - b.c("x").S.y)),
    0,
    0
  );
  b.run(0.0901);
  is(
    "  and it goes on as before, V",
    b.v("x"),
    9 * (1 - exp(-0.1001 / 0.100001)),
    1e-3
  );
}
{
  const [R, L, C] = [4, 0.05, 2e-5],
    b = sheet(
      {
        s: ["ac", { eps: 10, f: 120, r: 1 }],
        r: ["resistor", { R: R - 1 }],
        l: ["inductor", { L, r: 0 }],
        c: ["capacitor", { C }],
      },
      "s.0 r.0, r.1 l.0, l.1 c.0, c.1 g.0, s.1 g.0"
    );
  b.run(0.01);
  const m = Modes.modes(b.B).list;
  is("R, L, C: one swing", m.length, 1, 0);
  is("  dies as R/2L, 1/s", -m[0].re, R / (2 * L), 1e-9);
  is("  ω, rad/s", m[0].im, sqrt(1 / (L * C) - (R / (2 * L)) ** 2), 1e-10);
  const w = 2 * PI * 120,
    z = Modes.swings(b.B, b.c("s")).Z;
  // the solver lets every joint leak 1e-12 S, which 1/ωC = 66 Ω feels as some 1e-9 of R
  is("  what the source feels at 120 Hz: R, Ω", z[0], R, 1e-8);
  is("  and X = ωL − 1/ωC, Ω", z[1], w * L - 1 / (w * C), 1e-9);
  const go = Modes.sweep(b.B, b.c("s")),
    top = (f) => hypot(...go(f).I);
  is(
    "  at resonance only R is left, A",
    top(1 / (2 * PI * sqrt(L * C))),
    10 / R,
    1e-6
  );
  is(
    "  at any beat, off by",
    max(
      ...[0.01, 1, 90, 159, 161, 1e3, 1e6].map((f) => {
        const q = 2 * PI * f;
        return abs((top(f) * hypot(R, q * L - 1 / (q * C))) / 10 - 1);
      })
    ),
    0,
    1e-5
  );
}
{
  // two pairs of R and C one after the other: λ² + λ(3/RC) + 1/(RC)² = 0 for equal ones
  const b = sheet(
    {
      s: ["battery", { eps: 5, r: 1e-3 }],
      a: ["resistor", { R: 1e3 }],
      c: ["capacitor", { C: 1e-6 }],
      b: ["resistor", { R: 1e3 }],
      d: ["capacitor", { C: 1e-6 }],
      e: ["capacitor", { C: 1e-6 }],
      f: ["capacitor", { C: 1e-6 }],
    },
    "s.0 a.0, a.1 c.0, c.0 b.0, b.1 d.0, c.1 g.0, d.1 g.0, s.1 g.0, e.0 g.0, e.1 f.0, f.1 g.0"
  );
  b.run(0.001);
  const m = Modes.modes(b.B);
  is(
    "two RC in a row: the slow one, 1/s",
    -m.list[0].re,
    (1e3 * (3 - sqrt(5))) / 2,
    1e-6
  );
  is("  the quick one, 1/s", -m.list[1].re, (1e3 * (3 + sqrt(5))) / 2, 1e-6);
  is(
    "  a loop of capacitors answers at once, and its charge stays",
    m.quick + 10 * m.still,
    11,
    0
  );
}
{
  // a motor's winding and wheel: λ² + λR/L + K²/(LJ) = 0 without friction
  const b = inline(
    "motor",
    { K: 1, R: 1, L: 1e-3, b: 0, mf: 2e-5, rf: 1 },
    9,
    1e-3
  );
  b.run(0.01, 1 / 2880);
  const m = Modes.modes(b.B).list;
  is("winding against flywheel, damping 1/s", -m[0].re, 1.002 / 2e-3, 1e-9);
  is("  ω, rad/s", m[0].im, sqrt(1 / 1e-8 - 501 ** 2), 1e-9);
}
{
  // a diode that conducts is nV_T/I for a small change
  const b = sheet(
    {
      s: ["battery", { eps: 5, r: 1e-3 }],
      r: ["resistor", { R: 1000 }],
      d: ["diode", {}],
      c: ["capacitor", { C: 1e-5 }],
    },
    "s.0 r.0, r.1 d.0, d.1 g.0, d.0 c.0, c.1 g.0, s.1 g.0"
  );
  b.run(0.5);
  const rd = VT / (b.i("d") + 1e-12) + 0.02;
  is(
    "capacitor on a diode that conducts, s",
    -1 / Modes.modes(b.B).list[0].re,
    1e-5 / (1 / rd + 1 / 1000.001),
    1e-4
  );
}
{
  // says that it cannot follow a swing when that is so, and only then
  const ring = (C, room) => {
    const b = sheet(
      {
        c: ["capacitor", { C, v0: 10 }],
        l: ["inductor", { L: 1e-3, r: 0.001 }],
        r: ["resistor", { R: 0.001 }],
      },
      "c.0 l.0, l.1 r.0, r.1 g.0, c.1 g.0"
    );
    // the clock of a busy computer must not decide: so many steps, and no more
    b.B.room = room;
    let n = 0;
    b.run(0.4, 1 / 2880, () => {
      b.B.cost = 2e-5;
      if (b.B.behind && Modes.tooQuick(b.B, b.B.finest)) n++;
    });
    return n;
  };
  is("50 Hz in a ring is followed", ring(1e-2, 0.2), 0, 0);
  is("16 kHz is not, and it says so", +(ring(1e-7, 0.2) > 0), 1, 0);
  is("  with time enough it is followed", ring(1e-7, 1e9), 0, 0);
  // an RC far quicker than a step leaves out as much, and swings not at all
  const b = sheet(
    {
      s: ["battery", {}],
      k: ["switch"],
      c: ["capacitor", { C: 1e-6 }],
      l: ["inductor", { L: 1, r: 1 }],
    },
    "s.0 k.0, k.1 c.0, c.1 g.0, s.0 l.0, l.1 g.0, s.1 g.0"
  );
  b.B.room = 0.2;
  let n = 0;
  b.run(0.5, 1 / 2880, (t) => {
    if (Math.round(t * 2880) % 200 === 0) b.press("k", !b.c("k").S.closed);
    if (b.B.behind && Modes.tooQuick(b.B, b.B.finest)) n++;
  });
  is("  and a quick RC is no swing", n, 0, 0);
  // 5 kHz on a resistance alone: its heat, not a pattern of the steps
  const a = sheet(
    { s: ["ac", { eps: 10, f: 5000, r: 1 }], r: ["resistor", { R: 9 }] },
    "s.0 r.0, r.1 g.0, s.1 g.0"
  );
  a.run(0.1, 1 / 2880);
  is("5 kHz on a resistance, W", a.B.W[1] / a.B.t, 5, 1e-2);
}
// ------------------------------------------------ coils that feel each other
{
  // two rings alike, one charged: k makes two tones, ω/√(1+k) and ω/√(1−k)
  const L = 0.1,
    C = 1e-4,
    k = 0.4,
    r = sheet(
      {
        a: ["inductor", { L, r: 0 }],
        A: ["capacitor", { C, v0: 10 }],
        b: ["inductor", { L, r: 0 }],
        B: ["capacitor", { C }],
        q: ["ground"],
      },
      "a.0 A.0, a.1 A.1, a.1 g.0, b.0 B.0, b.1 B.1, b.1 q.0"
    );
  r.B.couple(
    [r.c("a"), r.c("b")],
    [
      [0, k * L],
      [k * L, 0],
    ]
  );
  const T = 0.05,
    n = 5000;
  for (let i = 0; i < n; i++) r.B.step(T / n);
  const w = 1 / sqrt(L * C),
    [w1, w2] = [w / sqrt(1 + k), w / sqrt(1 - k)],
    tones = Modes.modes(r.B)
      .list.map((m) => abs(m.im))
      .sort((a, b) => a - b);
  is("two coupled rings: the low tone, rad/s", tones[0], w1, 1e-6);
  is("  the high one", tones[1], w2, 1e-6);
  is(
    "two coupled rings: the charged one, V",
    r.v("A"),
    5 * (Math.cos(w1 * T) + Math.cos(w2 * T)),
    2e-3,
    10
  );
  is(
    "  the other one, which had nothing",
    r.v("B"),
    5 * (Math.cos(w1 * T) - Math.cos(w2 * T)),
    2e-3,
    10
  );
  is(
    "  no energy is made or lost but in the books",
    r.B.stored() - (r.B.W[0] - r.B.W[1] - r.B.W[2]),
    0.5 * C * 100,
    1e-9
  );
}
{
  // a transformer, k = 0.98, 1:2 turns, 50 Hz into 40 Ω: against its phasors
  const L1 = 0.5,
    L2 = 2,
    M = 0.98 * sqrt(L1 * L2),
    w = 2 * PI * 50,
    r = sheet(
      {
        s: ["ac", { eps: 10, f: 50, r: 1 }],
        a: ["inductor", { L: L1, r: 0.5 }],
        b: ["inductor", { L: L2, r: 1 }],
        R: ["resistor", { R: 40 }],
        q: ["ground"],
      },
      "s.0 a.0, s.1 g.0, a.1 g.0, b.0 R.0, b.1 q.0, R.1 q.0"
    );
  r.B.couple(
    [r.c("a"), r.c("b")],
    [
      [0, M],
      [M, 0],
    ]
  );
  let sum = 0,
    N = 0;
  const h = 1 / 2880;
  for (let i = 0; i < 2880 * 4; i++) {
    r.B.step(h);
    if (r.B.t > 3) (sum += r.v("R") ** 2), N++;
  }
  // (Z₁ + jωL₁) I₁ + jωM I₂ = E, jωM I₁ + (Z₂ + jωL₂) I₂ = 0
  const mul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c],
    div = ([a, b], [c, d]) => {
      const m = c * c + d * d;
      return [(a * c + b * d) / m, (b * c - a * d) / m];
    },
    Z1 = [1.5, w * L1],
    Z2 = [41, w * L2],
    jM = [0, w * M],
    back = mul(jM, jM),
    D = mul(Z1, Z2).map((x, i) => x - back[i]),
    I2 = div([0, -10 * w * M], D),
    // the source is given by its peak
    volts = (hypot(...I2) * 40) / sqrt(2);
  is("a transformer at 50 Hz into 40 Ω, V", sqrt(sum / N), volts, 3e-3);
  is(
    "  what the source gives is heat",
    r.B.W[1] + r.B.stored(),
    r.B.W[0],
    1e-6
  );
}
{
  // the field of a coil: on the axis of a flat one it is the loop's own, μ₀m/2π(a² + z²)^{3/2}
  const F = need("./circuit-fields.js"),
    K = { x: 0, y: 0, b: [1, 0], len: 0, a: 1, NA: 3 },
    [bx, by] = F.fieldOf(K, 2, 0);
  is(
    "a loop's field on its axis, T",
    bx,
    (2e-7 * 3) / (1 + 0.05 ** 2 + 4) ** 1.5,
    1e-12
  );
  is("  and none across it", by, 0, 1e-20);
  const far = { x: 30, y: 40, b: [0, 1], len: 0.5, a: 0.3, NA: 5 },
    near = { ...K, len: 0.7 },
    // two dipoles 50 m apart: μ₀/4π·3(b·r̂)(c·r̂)/r³, since b·c = 0
    M = (1e-7 * 15 * 3 * 0.6 * 0.8) / 50 ** 3;
  is(
    "two far coils share what two dipoles do, H",
    F.between(near, far),
    M,
    2e-3
  );
  is(
    "  the same from either side",
    F.between(far, near),
    F.between(near, far),
    1e-14
  );
}
{
  // a magnet that comes by: a steady 2 V in a coil of 1 H behind 4 Ω, taken from the magnet
  const r = sheet(
    { a: ["inductor", { L: 1, r: 1 }], R: ["resistor", { R: 3 }] },
    "a.0 R.0, a.1 R.1, a.1 g.0"
  );
  r.c("a").S.emf = 2;
  for (let i = 0; i < 960; i++) r.B.step(H);
  is(
    "a moving magnet's 2 V: the current, A",
    r.i("a"),
    -0.5 * (1 - exp(-4)),
    1e-5
  );
  is(
    "  the magnet pays for the heat and the field",
    -r.B.W[2],
    r.B.W[1] + r.B.stored(),
    1e-9
  );
}
{
  // a transistor wide open in a circuit tied to no ground: its voltages shake by some nV, the
  // last figures there are, and it was worked out sixty times a step because of that
  const { B, press } = sheet(
    {
      b: ["battery", { eps: 9 }],
      w: ["switch", {}],
      l: ["lamp", {}],
      r: ["resistor", { R: 20 }],
      q: ["npn", {}],
      k: ["relay", {}],
      d: ["driver", {}],
      f: ["fuse", {}],
    },
    "b.0 w.0, w.1 l.0, l.1 b.1, r.0 b.0, r.1 q.0, q.2 b.1, k.0 b.0, k.1 q.1, k.2 b.0, k.3 d.0, d.1 f.0, f.1 b.1"
  );
  press("w", true);
  for (let i = 0; i < 4000; i++) B.step(1 / 2880);
  Circuit.work.tries = 0;
  for (let i = 0; i < 200; i++) B.step(1 / 2880);
  const a = Circuit.work.tries / 200;
  is(
    "tries a step of a transistor wide open, 30 at most",
    max(a, 30),
    30,
    1e-9
  );
}
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
