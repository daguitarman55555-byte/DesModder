/* Machines against mechanics whose answers are known. */
import vm from "node:vm";
import { readFileSync } from "node:fs";
const X = vm.createContext({ console, Math, performance });
for (const [f, n] of [
  ["mat.js", "Mat"],
  ["motion.js", "Motion"],
])
  vm.runInContext(
    readFileSync(new URL(f, import.meta.url), "utf8") +
      `;globalThis.${n}=${n};`,
    X,
    { filename: f }
  );
const { Mat, Motion } = X,
  { PI, sin, cos, sqrt, abs, hypot } = Math;
let right = 0,
  wrong = 0;
const is = (what, got, want, tol = 1e-6) => {
  const off = abs(got - want) / Math.max(abs(want), 1e-12),
    ok = want === 0 ? abs(got) <= tol : off <= tol;
  ok ? right++ : wrong++;
  console.log(
    `${ok ? "ok " : "BAD"} ${what}: ${+got.toPrecision(9)}, answer ${+want.toPrecision(9)}, off ${off.toExponential(1)}`
  );
};
const g = 9.81;
/** a box of a, b, c mm with its middle at `at` */
const box = (id, at, [a, b, c], mass, o = {}) => ({
  id,
  m: Mat.move(...at),
  mass,
  c: [0, 0, 0],
  I: [b * b + c * c, a * a + c * c, a * a + b * b]
    .map((x) => (mass * x * 1e-6) / 12)
    .concat(0, 0, 0),
  ...o,
});
const disc = (id, at, r, h, mass, o = {}) => ({
  // its axis along y
  id,
  m: Mat.move(...at),
  mass,
  c: [0, 0, 0],
  I: [
    (mass * (3 * r * r + h * h) * 1e-6) / 12,
    (mass * r * r * 1e-6) / 2,
    (mass * (3 * r * r + h * h) * 1e-6) / 12,
    0,
    0,
    0,
  ],
  ...o,
});
const y = [0, 1, 0];
{
  // a swinging bar, from 90°: the period by the elliptic integral
  const W = Motion.build(
    [box("a", [150, 0, 0], [300, 20, 20], 1)],
    [{ id: "h", kind: "hinge", a: null, b: "a", o: [0, 0, 0], n: y }]
  );
  const I = (0.3 ** 2 + 0.02 ** 2) / 12 + 0.15 ** 2,
    w0 = sqrt((g * 0.15) / I);
  const agm = (a, b) => {
    while (abs(a - b) > 1e-15) [a, b] = [(a + b) / 2, sqrt(a * b)];
    return a;
  };
  const T = (2 * PI) / w0 / agm(1, cos(PI / 4));
  const E0 = W.energy().E;
  W.run(T);
  is(
    "a bar swung from level comes back after a period: angle",
    W.read("h").x,
    0,
    2e-6
  );
  W.run(T / 4);
  is("  and hangs a quarter later", abs(W.read("h").x), PI / 2, 1e-5);
  W.run(20);
  is("  its energy after 20 s, J", W.energy().E - E0, 0, 1e-7);
}
{
  // crank, rod and piston, closed by a loop: the piston's place, and the inertia the crank shows
  const r = 40,
    l = 140;
  const parts = [
    disc("crank", [0, 0, 0], 50, 20, 2),
    box("rod", [(r + l / 1 + r) / 2 - 0, 0, 0], [l, 10, 20], 0.5),
    box("piston", [r + l, 0, 0], [40, 40, 40], 0.4),
  ];
  parts[1].m = Mat.move(r + l / 2, 0, 0);
  const joints = [
    { id: "main", kind: "hinge", a: null, b: "crank", o: [0, 0, 0], n: y },
    { id: "pin", kind: "hinge", a: "crank", b: "rod", o: [r, 0, 0], n: y },
    {
      id: "wrist",
      kind: "hinge",
      a: "rod",
      b: "piston",
      o: [r + l, 0, 0],
      n: y,
    },
    {
      id: "bore",
      kind: "slide",
      a: null,
      b: "piston",
      o: [r + l, 0, 0],
      n: [1, 0, 0],
    },
  ];
  const W = Motion.build(parts, joints);
  is("crank and piston: ways to move", W.freedoms(), 1);
  W.spin("main", 50);
  const E0 = W.energy().E;
  let worst = 0;
  for (let k = 0; k < 100; k++) {
    W.run(0.0113);
    const t = W.read("main").x,
      x = r * cos(t) + sqrt(l * l - (r * sin(t)) ** 2) - r - l;
    worst = Math.max(worst, abs(W.read("bore", "t").x * 1e3 - x));
  }
  is("  the piston's place over 9 turns, furthest off, mm", worst, 0, 1e-7);
  is("  energy, J", (W.energy().E - E0) / E0, 0, 1e-6);
  const H = Motion.build(parts, joints).byHand("main", 24);
  const want = (t) => {
    // T for ω = 1: crank, rod, piston
    const s = r * sin(t),
      c = r * cos(t),
      q = sqrt(l * l - s * s),
      wr = c / q,
      vp = -s - s * wr,
      vm = [-s + (s * -wr) / 2, c / 2];
    return (
      (2 * 0.05 ** 2) / 2 +
      0.5 * (vm[0] ** 2 + vm[1] ** 2) * 1e-6 +
      ((0.5 * (l * l + 400) * 1e-6) / 12) * wr * wr +
      0.4 * vp * vp * 1e-6
    );
  };
  is(
    "  the inertia it shows, over a turn, furthest off",
    Math.max(...H.map((h) => abs(h.I / want(h.th) - 1))),
    0,
    1e-9
  );
}
{
  // gears on parallel and on crossing shafts
  const W = Motion.build(
    [disc("a", [0, 0, 0], 20, 10, 1), disc("b", [60, 0, 0], 40, 10, 4)],
    [
      { id: "ha", kind: "hinge", a: null, b: "a", o: [0, 0, 0], n: y },
      { id: "hb", kind: "hinge", a: null, b: "b", o: [60, 0, 0], n: y },
      {
        id: "g",
        kind: "gears",
        a: "a",
        b: "b",
        c: null,
        o: [20, 0, 0],
        t: [0, 0, 1],
      },
    ]
  );
  W.spin("ha", 10);
  is("gears 20 : 40 turn", W.read("hb").v, -5);
  // a planet between a still ring and a sun, on an arm that turns: ω of the arm is a quarter of the sun's
  const P = Motion.build(
    [
      disc("sun", [0, 0, 0], 20, 10, 1),
      box("arm", [15, 0, 0], [40, 5, 10], 0.3),
      disc("planet", [30, 0, 0], 10, 10, 0.4),
      { ...disc("ring", [0, 0, 0], 40, 10, 5), fixed: true },
    ],
    [
      { id: "s", kind: "hinge", a: null, b: "sun", o: [0, 0, 0], n: y },
      { id: "r", kind: "hinge", a: null, b: "arm", o: [0, 0, 0], n: y },
      { id: "p", kind: "hinge", a: "arm", b: "planet", o: [30, 0, 0], n: y },
      {
        id: "g1",
        kind: "gears",
        a: "sun",
        b: "planet",
        c: "arm",
        o: [20, 0, 0],
        t: [0, 0, 1],
      },
      {
        id: "g2",
        kind: "gears",
        a: "planet",
        b: "ring",
        c: "arm",
        o: [40, 0, 0],
        t: [0, 0, 1],
      },
    ]
  );
  P.spin("s", 12);
  is("a planet gear's arm: sun 20, ring 40", P.read("r").v, (12 * 20) / 60);
  const E0 = P.energy().E;
  P.run(3);
  is("  still so after 3 s", P.read("r").v / P.read("s").v, 1 / 3, 1e-9);
  is("  energy, J", P.energy().E - E0, 0, 1e-8);
}
{
  // two shafts at an angle with a cross between them: tan of the one is cos β times tan of the other
  const be = PI / 6,
    n2 = [cos(be), 0, sin(be)],
    b2 = box("c", [cos(be) * 50, 0, sin(be) * 50], [80, 20, 20], 1);
  b2.m = Mat.mul(Mat.move(cos(be) * 50, 0, sin(be) * 50), Mat.turn(y, -be));
  const W = Motion.build(
    [
      box("a", [-50, 0, 0], [80, 20, 20], 1),
      box("x", [0, 0, 0], [20, 20, 20], 0.05),
      b2,
    ],
    [
      {
        id: "h1",
        kind: "hinge",
        a: null,
        b: "a",
        o: [-90, 0, 0],
        n: [1, 0, 0],
      },
      { id: "p1", kind: "hinge", a: "a", b: "x", o: [0, 0, 0], n: y },
      {
        id: "p2",
        kind: "hinge",
        a: "x",
        b: "c",
        o: [0, 0, 0],
        n: [-sin(be), 0, cos(be)],
      },
      {
        id: "h2",
        kind: "hinge",
        a: null,
        b: "c",
        o: [cos(be) * 90, 0, sin(be) * 90],
        n: n2,
      },
    ]
  );
  is("two shafts joined by a cross: ways to move", W.freedoms(), 1);
  W.spin("h1", 7);
  W.run(0.13);
  const a = W.read("h1").x,
    b = W.read("h2").x;
  is(
    "  by the law of the cross",
    Math.min(
      abs(Math.tan(b) - Math.tan(a) * cos(be)),
      abs(Math.tan(b) - Math.tan(a) / cos(be))
    ),
    0,
    1e-7
  );
}
{
  // thrown and spinning: what turns keeps its turning
  const W = Motion.build([box("a", [0, 0, 0], [100, 60, 20], 1)], [], { g: 0 });
  W.u.set([0, 0, 0, 0.1, 12, 0.1]);
  const E0 = W.energy().E;
  W.run(5);
  is("a thrown brick turns over, its energy", W.energy().E, E0, 1e-6);
}
{
  // the floor: sliding, rolling, standing
  const pts = (a, b, c) =>
    [-1, 1].flatMap((x) =>
      [-1, 1].flatMap((y) =>
        [-1, 1].map((z) => ({ o: [(x * a) / 2, (y * b) / 2, (z * c) / 2] }))
      )
    );
  const S = Motion.build(
    [
      box("a", [0, 0, 10], [100, 100, 20], 2, {
        mu: 0.3,
        touch: pts(100, 100, 20),
      }),
    ],
    [],
    { floor: 0 }
  );
  S.u[0] = 2;
  S.run(1.5);
  is(
    "a block slides on until friction stops it, m",
    S.q[0],
    (2 * 2) / (2 * 0.3 * g),
    4e-3
  );
  is("  and stands on the floor, mm", S.q[2] * 1e3, 0, 0.1);
  const rim = [{ o: [0, 0, 0], n: y, r: 50 }].flatMap((t) =>
    [-10, 10].map((h) => ({ ...t, o: [0, h, 0] }))
  );
  const D = Motion.build(
    [disc("w", [0, 0, 50], 50, 20, 1, { mu: 0.5, touch: rim })],
    [],
    { floor: 0 }
  );
  D.u[0] = 1;
  D.run(1.2);
  is(
    "a wheel thrown on without turning rolls at two thirds",
    D.u[0],
    2 / 3,
    3e-3
  );
  is("  without sliding", D.u[4] * 0.05, D.u[0], 1e-3);
}
{
  // a motor on a flywheel, and a gas that burns under a piston
  const W = Motion.build(
    [disc("f", [0, 0, 0], 100, 20, 3)],
    [
      {
        id: "h",
        kind: "hinge",
        a: null,
        b: "f",
        o: [0, 0, 0],
        n: y,
        motor: { torque: 0.5, rpm: 600, rotor: 0 },
      },
    ],
    { g: 0 }
  );
  W.run(1);
  const top = 20 * PI,
    I = (3 * 0.01) / 2;
  is(
    "a motor speeds up a flywheel",
    W.read("h").v,
    top * (1 - Math.exp(-0.5 / (I * top))),
    1e-6
  );
  is("  what it gave is what turns, J", W.books.given, W.energy().T, 1e-6);
  const r = 25,
    l = 90;
  const E = Motion.build(
    [
      disc("crank", [0, 0, 0], 60, 20, 6),
      box("rod", [0, 0, r + l / 2], [10, 10, l], 0.2),
      box("piston", [0, 0, r + l], [40, 40, 30], 0.15),
    ],
    [
      { id: "main", kind: "hinge", a: null, b: "crank", o: [0, 0, 0], n: y },
      { id: "pin", kind: "hinge", a: "crank", b: "rod", o: [0, 0, r], n: y },
      {
        id: "wrist",
        kind: "hinge",
        a: "rod",
        b: "piston",
        o: [0, 0, r + l],
        n: y,
      },
      {
        id: "bore",
        kind: "slide",
        a: null,
        b: "piston",
        o: [0, 0, r + l],
        n: [0, 0, 1],
        gas: { bore: 50, crank: "main", squeeze: 9 },
      },
    ],
    { g: 0 }
  );
  E.spin("main", 150);
  const T0 = E.energy().T,
    d = E.drives[0].d,
    w0 = E.books.given;
  let n = 0;
  while (E.read("main").x < 8 * PI && n++ < 4000) E.run(0.0001);
  const fire = 3.4e6 * d.area * d.stroke * 0.75,
    ideal = 1 - 9 ** -0.35;
  is(
    "an engine with a fire that takes time: work by heat",
    (E.books.given - w0) / 2 / fire,
    ideal * 0.94,
    0.06
  );
  is(
    "  no more than the ideal one",
    +((E.books.given - w0) / 2 / fire < ideal),
    1
  );
  is(
    "  what the gas gave is what turns, J",
    E.energy().T - T0,
    E.books.given,
    1e-5
  );
}
console.log(`${right} right, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
