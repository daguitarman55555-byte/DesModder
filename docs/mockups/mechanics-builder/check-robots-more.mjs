/*
 * More checks of the robots: node check-robots-more.mjs
 * The language at its edges (against Python's rules), blocks and text as one program, lists and
 * memory, one line at a time; and each sensor against the geometry it measures.
 */
import { createRequire } from "module";
import fs from "fs";
import vm from "vm";
const require = createRequire(import.meta.url),
  L = require("./robot-lang.js"),
  C = require("./robot-core.js");
let bad = 0;
const ok = (name, yes, say = "") => {
  if (!yes) bad++;
  console.log(`${yes ? "ok " : "BAD"} ${name} ${say}`);
};
const near = (name, got, want, tol, unit = "") =>
  ok(
    name,
    Math.abs(got - want) <= tol,
    `${+got.toPrecision(6)} (${+want.toPrecision(6)})${unit}`
  );

// ---------------------------------------------------------------- the language
const API = [
  ["wait", 1],
  ["time", 0],
  ["drive", 1],
  ["distance", 0],
];
const chip = (text) =>
  new L.Chip(
    L.compile(L.parse(text), API),
    (n, a, c) =>
      n === "wait" ? (c.sleep(a[0]), 0) : n === "time" ? c.t - c.began : 1,
    16e6
  );
const go = (c, sec = 1, from = 0) => {
  for (let i = 0; i < sec * 2000 && c.state === "run"; i++)
    c.run(from + i / 2000, 1 / 2000);
  return c;
};
const answer = (text, sec) => {
  try {
    const c = go(chip(text), sec);
    return c.error
      ? `line ${c.error.line}: ${c.error.text}`
      : c.out.slice(0, -1).join("|");
  } catch (e) {
    if (!(e instanceof L.Oops)) throw e;
    return `line ${e.line}: ${e.message}`;
  }
};
const says = (name, text, want, sec) => {
  const got = answer(text, sec);
  ok(name, want instanceof RegExp ? want.test(got) : got === want, `${got}`);
};
// values worked out with Python 3
says(
  "whole division of large numbers",
  "print(1e10 // 1, 1e10 % 3, int(3e9))",
  "10000000000 1 3000000000"
);
says(
  "remainders keep their digits",
  "print(1 % 0.1, -7 % 3, 7 % -3, -7 // 2, 7 // -2)",
  "0.1 2 -2 -4 -4"
);
says(
  "round to places",
  "print(round(2.567, 2), round(0.125, 2), round(-2.5))",
  "2.57 0.12 -2"
);
says("a power of a number below 0", "print((-3) ** 2, -3 ** 2)", "9 -9");
says("large numbers are written whole", "print(1234567.8)", "1234567.8");
says(
  "division by 0 stops",
  "x = 0\nprint(1)\nprint(5 / x)",
  "line 3: This divides by 0. If that can happen, ask first: if x != 0:"
);
says("and so do // and %", "x = 0\ny = 5 % x", /^line 2: This divides by 0/);
says(
  "a root below 0 stops",
  "print(sqrt(0), sqrt(-1))",
  /^line 1: This is the root of a number below 0/
);
says("a logarithm of 0 stops", "x = log(0)", /^line 1: log\( \) only works/);
says(
  "steps of 0 stop",
  "s = 0\nfor i in range(0, 5, s):\n    pass",
  "line 2: range( ) cannot count in steps of 0."
);
says(
  "a def's own names start afresh",
  "def f(x):\n    if x:\n        y = 7\n    return y\nprint(f(1), f(0))",
  "7 0"
);
says(
  "a def that means the name outside",
  "n = 5\ndef f():\n    n += 1\n    return n\nprint(f())",
  "line 3: Inside a def, “n” is a new name, not the one outside. To use that one, begin the def with: global n"
);
says(
  "and with global it is that one",
  "n = 5\ndef f():\n    global n\n    n += 1\n    return n\nprint(f(), f(), n)",
  "6 7 7"
);
says(
  "a note before else",
  "if False:\n    print(1)\n# otherwise\nelse:\n    print(2)",
  "2"
);
// what people write who know another language, or mistype: each names its line and says what to write
for (const [text, want] of [
  ["x = 1\nif x = 3:\n    pass", /^line 2: .*“==”/],
  ["while true:\n    pass", /^line 1: Write True/],
  ["drive 50", /drive\(50\)$/],
  ["x = 0\nx++", /^line 2: .*x \+= 1$/],
  ["import time", /take this line out/],
  ["time.sleep(1)", /wait\(1\)$/],
  ["if 1 && 2:\n    pass", /: and$/],
  ["x = 1; y = 2", /line of its own/],
  ["repeat 5:\n    pass", /for i in range\(5\):$/],
  ["y = 2\nx = 2y", /^line 2: .*2 \* y$/],
  ["forward(5)", /Did you mean drive\( \)\?$/],
  ["distnce()", /Did you mean distance\( \)\?$/],
  ["Drive(5)", /Did you mean drive\( \)\?$/],
  ["speedy = 3\nprint(speedi)", /^line 2: .*Did you mean speedy\?$/],
  ["x == 3", /x = 3$/],
  ["a = [1]\nb = a + [2]", /a\.append\(5\)$/],
  ["x = 3\nx.append(4)", /^line 2: This is the number 3, not a list/],
  ['print("abc)', /do not end/],
  ["if 1:\n    pass\nelse if 2:\n    pass", /^line 3: .*elif$/],
])
  says(
    `“${text.split("\n").at(-1).trim() === "pass" ? text.split("\n").at(-2) : text.split("\n").at(-1)}”`,
    text,
    want
  );
// a number is never taken for a list, and nothing but a list follows it when it moves
says(
  "a list that grows leaves numbers alone",
  "a = [1, 2, 3, 4]\nb = a\nx = 69632\ny = 69640\nfor i in range(9):\n    a.append(i)\nprint(x, y, len(b), a)",
  "69632 69640 13 [1, 2, 3, 4, 0, 1, 2, 3, 4, 5, 6, 7, 8]"
);
says(
  "lists in lists",
  "a = [1, [2, 3], []]\na[1].append(4)\nprint(a, a[1][-1], len(a[2]))",
  "[1, [2, 3, 4], []] 4 0"
);
{
  // 200 000 lists made and dropped, among some that are kept: the memory is swept
  const c = go(
    chip(
      "def pair(x):\n    b = [x, [x + 1, x + 2]]\n    return b\nkeep = [pair(1), pair(5)]\nn = 0\nwhile n < 200000:\n    t = pair(n)\n    n += 1\nprint(keep, t, n)"
    ),
    30
  );
  ok(
    "lists no longer used make room",
    c.out[0] === "[[1, [2, 3]], [5, [6, 7]]] [199999, [200000, 200001]] 200000",
    c.error?.text ?? c.out[0]
  );
  says(
    "lists that are kept fill it",
    "a = []\nwhile True:\n    a.append([1, 2, 3])",
    "line 3: The memory is full: the lists have grown too long.",
    30
  );
}
// ---------------------------------------------------------------- text and blocks are one program
{
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    pick = (l) => l[(r() * l.length) | 0];
  const value = (n) =>
    n <= 0
      ? pick([
          () => ({ t: "name", v: pick(["a", "b"]) }),
          () => ({ t: "num", v: 3 }),
          () => ({ t: "num", v: -2 }),
          () => ({ t: "num", v: 0.5 }),
          () => ({ t: "num", v: 1, word: "True" }),
        ])()
      : pick([
          () => ({
            t: "bin",
            op: pick(Object.keys(L.PREC)),
            a: value(n - 1 - ((r() * 2) | 0)),
            b: value(n - 1),
          }),
          () => ({ t: "neg", a: value(n - 1) }),
          () => ({ t: "not", a: value(n - 1) }),
          () => ({ t: "call", f: "max", a: [value(n - 1), value(n - 2)] }),
          () => ({ t: "idx", a: { t: "name", v: "l" }, i: value(0) }),
        ])();
  /** the same value, whatever brackets and signs it was written with */
  const same = (x, y) => {
    const flat = (e) => {
      if (e.t === "neg" && flat(e.a)[0] === "num")
        return ["num", -flat(e.a)[1]];
      if (e.t === "num") return ["num", e.v];
      if (e.t === "bin") return [e.op, flat(e.a), flat(e.b)];
      if (e.t === "call") return [e.f, ...e.a.map(flat)];
      if (e.t === "idx") return ["idx", flat(e.a), flat(e.i)];
      return e.t === "name" ? [e.v] : [e.t, flat(e.a)];
    };
    return JSON.stringify(flat(x)) === JSON.stringify(flat(y));
  };
  let wrong = 0,
    first = "";
  for (let i = 0; i < 3000; i++) {
    const e = value(1 + ((r() * 4) | 0)),
      t = L.print([{ t: "set", name: "x", e }]);
    let yes = false;
    try {
      yes = same(L.parse(t)[0].e, e);
    } catch {}
    if (!yes && !wrong++) first = t;
  }
  ok(
    "3000 random values: blocks → text → blocks",
    !wrong,
    wrong ? `${wrong} wrong, first ${first}` : ""
  );
  const t = `# what it is for
x = 1  # metres

# later
def go(d, v):  # there
    # inside

    drive(v)  # now
    if d > 1:  # far
        pass
    # nearly
    elif d == 1:  # just
        wait(1)
    else:  # near
        wait(2)

go(1, 2)

while x < 3:  # three times
    x += 1  # up
print('say "hi"')`;
  const back = L.print(L.parse(t));
  ok(
    "notes at the ends of lines and empty lines stay",
    back.replace("    # nearly", "").replace(/\s+/g, " ") ===
      t.replace("    # nearly", "").replace(/\s+/g, " ") &&
      back.split("\n").filter((l) => !l).length ===
        t.split("\n").filter((l) => !l).length,
    ""
  );
  ok("and settle", L.print(L.parse(back)) === back);
}
// ---------------------------------------------------------------- one line at a time
{
  const c = chip(
      "n = 0\nwhile n < 2:\n    n += 1\n    wait(0.3)\ndef f(x):\n    y = x * 2\n    return y\nprint(f(n))"
    ),
    lines = [];
  let t = 0,
    own = null;
  const at = [];
  for (let i = 0; i < 30 && c.state === "run"; i++) {
    let there = false;
    c.oneLine(() => (there = true));
    for (let k = 0; !there && k < 5000; k++) c.run((t += 1 / 2000), 1 / 2000);
    lines.push(c.state === "run" ? c.line : "end");
    at.push(t);
    if (c.line === 7) own = c.inner();
  }
  ok(
    "the lines, one by one",
    lines.join(" ") === "2 3 4 2 3 4 2 8 5 6 7 8 end",
    lines.join(" ")
  );
  near("a line that waits takes its time", at[3] - at[2], 0.3, 0.001, " s");
  ok(
    "the names inside a def can be read",
    own?.name === "f" && JSON.stringify(own.vars) === '[["x",2],["y",4]]',
    JSON.stringify(own)
  );
  // loops that stand on one line stop at every round
  const e = chip("n = 0\nfor i in range(3): n += 1\nprint(n)"),
    seen = [];
  for (let i = 0; i < 30 && e.state === "run"; i++) {
    e.oneLine(() => seen.push(e.line));
    e.run((t += 1 / 2000), 1 / 2000);
  }
  ok(
    "a loop on one line",
    seen.join(" ").startsWith("2 2 2 2 3"),
    seen.join(" ")
  );
  const d = go(chip("wait(0.5)\nprint(time())"), 2, 100);
  ok("time( ) counts from the program's start", d.out[0] === "0.5", d.out[0]);
}
// ---------------------------------------------------------------- sensors and motors
const page = {};
vm.createContext(page);
vm.runInContext(
  fs.readFileSync(new URL("engine.js", import.meta.url), "utf8") +
    ";this.M=MechEngine",
  page
);
const { Matter } = page.M,
  G = 9.81,
  DEG = Math.PI / 180;
const DEF = {
  rbar: { w: 0.4, h: 0.05, deep: 0.05, wall: 0, deg: 0 },
  rwheel: { R: 0.09, wide: 0.04, wall: 0.018 },
  hinge: { k: 0, c: 0, lo: -180, hi: 180 },
  hingemotor: { top: 30, rate: 5, lo: -180, hi: 180 },
  wheelmotor: { gear: 30, K: 0.02, ohm: 1.2 },
  slidemotor: { deg: 0, way: 0.1, F: 100 },
  rbattery: { volts: 12, Wh: 100 },
};
let N = 0;
/** pieces → robots, standing at (x, y), all of it turned by a */
const make = (list, W, x = 0, y = 0, a = 0) =>
  C.gather(
    list.map(([type, X, Y, p]) =>
      C.piece(
        {
          id: "p" + N++,
          type,
          x: x + Math.cos(a) * X - Math.sin(a) * Y,
          y: y + Math.sin(a) * X + Math.cos(a) * Y,
          props: { ...DEF[type], ...p, deg: (p?.deg ?? 0) + a / DEG },
        },
        (c) =>
          Matter.MATERIALS[c.props.mat ?? (type === "rwheel" ? "rubber" : "Al")]
      )
    )
  ).map((set) => {
    const R = new C.Robot(set, W);
    R.p.noise = 0;
    W.trees.push(R.tree);
    return R;
  });
const slab = (x, y, w, h, a = 0, more = {}) =>
  C.fixed(
    C.box(w, h).pts.map(([X, Y]) => [
      x + Math.cos(a) * X - Math.sin(a) * Y,
      y + Math.sin(a) * X + Math.cos(a) * Y,
    ]),
    { mu: 0.8, ...more }
  );
const run = (W, R, code, t, f, env) => {
  const h = 1 / 2000,
    c =
      code &&
      new L.Chip(L.compile(L.parse(code), R.api()), (n, a, k) =>
        R.call(n, a, k, env)
      );
  for (let i = 0; i < Math.round(t / h); i++) {
    c?.run(W.t, h);
    R.plan(h);
    R.act(h);
    f?.(i * h);
    W.step(h);
    for (const T of W.trees) for (const b of T.bodies) b.F.fill(0);
  }
  return c;
};
const ask = (R, f, a = [], env) => R.call(f, a, { sleep() {} }, env);
const kg = (R) => R.tree.bodies.reduce((s, b) => s + b.m, 0);
{
  // the eye of a rover: at (0.25 − 0.012 + 0.012 + 0.001, 0.18)
  const W = new C.World();
  W.still.push(slab(0, -0.1, 20, 0.2), slab(1.35, 0.5, 0.2, 1));
  const [R] = make(C.KITS.rover(), W);
  W.step(1e-9);
  near("distance to a wall", ask(R, "distance"), 1.25 - 0.251, 0.0006, " m");
  near("nothing behind: 4 m", ask(R, "distance_back"), 4, 0);
  W.trees.push(C.loose({ r: 0.1, m: 1, x: 0.8, y: 0.12 }));
  W.step(1e-9);
  near(
    "distance to a ball",
    ask(R, "distance"),
    0.8 - Math.sqrt(0.1 ** 2 - 0.06 ** 2) - 0.251,
    0.0006,
    " m"
  );
}
{
  // leaning back on a slope of 15°, a wall that stands upright: the beam meets it along the slope
  const W = new C.World(),
    a = 15 * DEG;
  W.still.push(
    slab(0.1 * Math.sin(a), -0.1 * Math.cos(a), 8, 0.2, a),
    slab(2, 1, 0.2, 4)
  );
  const [R] = make(C.KITS.rover(), W, 0, 0, a);
  W.step(1e-9);
  const ex = 0.251 * Math.cos(a) - 0.18 * Math.sin(a);
  near(
    "distance along a slope",
    ask(R, "distance"),
    (1.9 - ex) / Math.cos(a),
    0.0006,
    " m"
  );
  // drawn on the slope, it calls that level: the tilt sensor counts from how it was drawn
  near("tilt as drawn", ask(R, "tilt"), 0, 1e-6, "°");
  // set down level instead, it settles on the slope and leans back by it
  const V = new C.World();
  V.still.push(slab(0.1 * Math.sin(a), -0.1 * Math.cos(a), 8, 0.2, a));
  const [Q] = make(C.KITS.rover(), V, 0, 0.06);
  run(V, Q, "drive(0)", 0.8);
  near("tilt on a slope of 15°", ask(Q, "tilt"), -15, 0.1, "°");
}
{
  // turning freely at 2 rad/s, forwards
  const W = new C.World();
  W.g = 0;
  const [R] = make(C.KITS.balancer(), W);
  for (let i = 0; i < R.tree.n; i++) R.tree.v[i] = i < 2 ? 0 : -2;
  W.step(1e-9);
  near("tilt a second", ask(R, "tilt_rate"), 2 / DEG, 1e-3, "°/s");
}
{
  // colours: a tile on the floor, a painted box over it, a wall that stands on a tile, and iron
  const W = new C.World(),
    env = {
      floor: (x, y) => (x > -0.3 && x < 0.3 && Math.abs(y) < 0.02 ? 1 : 0),
    };
  W.still.push(slab(0, -0.1, 20, 0.2));
  const [R] = make(C.KITS.rover(), W);
  W.step(1e-9);
  near("a red tile", ask(R, "colour", [], env), 1, 0);
  R.tree.q[0] += 0.5;
  W.step(1e-9);
  near("beside it", ask(R, "colour", [], env), 0, 0);
  W.trees.push(
    C.loose({
      w: 0.08,
      h: 0.03,
      m: 0.1,
      x: R.body.X,
      y: 0.015,
      paint: 3,
      iron: 1,
    })
  );
  W.step(1e-9);
  near("a blue box under it", ask(R, "colour", [], env), 3, 0);
  ok("of iron", ask(R, "iron") === true);
  const V = new C.World();
  V.still.push(slab(0, -0.1, 20, 0.2), slab(0.3, 0.5, 0.2, 1));
  const [Q] = make(
    [
      ["rbar", -0.1, 0.4, {}],
      ["rbattery", -0.1, 0.4],
      ["brain", -0.2, 0.4],
      ["coloureye", 0.1, 0.4],
    ],
    V
  );
  V.step(1e-9);
  near(
    "a wall is not the colour of the floor below it",
    ask(Q, "colour", [], env),
    0,
    0
  );
}
{
  // a bumper of 9 cm, from 0.09 to 0.18 m above the floor
  const hit = (bottom, top) => {
    const W = new C.World();
    W.still.push(
      slab(0, -0.1, 20, 0.2),
      slab(0.6, (bottom + top) / 2, 0.2, top - bottom)
    );
    const [R] = make(C.KITS.rover(), W);
    let felt = false;
    run(W, R, "drive(40)", 1.2, () => (felt ||= ask(R, "bumped")));
    return felt;
  };
  ok("a wall presses the bumper", hit(0.0001, 1));
  ok("so does a shelf at its height", hit(0.11, 0.16));
  ok("a shelf that meets the body above it does not", !hit(0.2, 0.25));
  ok("and nothing presses on open ground", !hit(5, 6));
}
/** what a wheel motor gives and takes, going up a slope at a steady speed */
{
  const W = new C.World(),
    a = 10 * DEG;
  W.still.push(slab(0.1 * Math.sin(a), -0.1 * Math.cos(a), 60, 0.2, a));
  const [R] = make(C.KITS.rover(), W, 0, 0, a),
    code = "drive(100)";
  run(W, R, code, 3);
  const M = R.motors[0],
    Kn = M.K * M.n,
    m = kg(R),
    tau = (m * G * (Math.sin(a) + 0.012 * Math.cos(a)) * M.R) / 2, // each of two wheels, rolling friction too
    V = R.V,
    // Kn i = τ + b ω,  V = Kn ω + r i
    om = (V - (tau * M.r) / Kn) / (Kn + (M.brush * M.r) / Kn),
    i = (tau + M.brush * om) / Kn;
  near(
    "speed up 10°, from the motor's line",
    Math.hypot(R.body.vx, R.body.vy),
    om * M.R,
    0.004,
    " m/s"
  );
  near("its current", Math.abs(M.i), i, 0.01, " A");
  near(
    "the battery's current: two motors and the computer",
    R.amps,
    2 * i + 2 / V,
    0.02,
    " A"
  );
  // energy over a second at a steady speed
  const u0 = R.used,
    h0 = R.heat,
    y0 = R.body.Y,
    s0 = R.travel,
    g0 = R.given;
  run(W, R, code, 1);
  const E = R.given - g0;
  const lift = m * G * (R.body.Y - y0),
    way = (R.body.Y - y0) / Math.sin(a),
    roll = 0.012 * m * G * Math.cos(a) * way,
    brush = 2 * M.brush * om * om,
    // its heat: two windings, two brushes, the computer's 2 W, and the 0.06 Ω of the cells
    warm = 2 * M.r * i * i + brush + 2 + 0.06 * (2 * i + 2 / V) ** 2,
    want = lift + roll + warm;
  near("the heat in it in 1 s", R.heat - h0, warm, 0.003 * warm, " J");
  near("energy from the battery in 1 s", E, want, 0.003 * want, " J");
  near("charge used", R.used - u0, 2 * i + 2 / R.volts, 0.02, " A·s");
}
{
  // on ice the wheels spin: it speeds up by μg at most, and the counter on the wheel runs ahead
  const W = new C.World(),
    mu = 0.02;
  W.still.push(slab(0, -0.1, 60, 0.2, 0, { mu }));
  const [R] = make(C.KITS.rover(), W),
    both = Math.sqrt(mu * Matter.MATERIALS.rubber.mu);
  run(W, R, "drive(100)", 0.5);
  near(
    "slipping wheels push with μmg",
    R.body.vx / 0.5,
    both * G,
    0.05 * both * G,
    " m/s²"
  );
  ok(
    "and count more than the way",
    ask(R, "travelled") > 1.5 * R.travel,
    `${ask(R, "travelled").toFixed(3)} m counted, ${R.travel.toFixed(3)} m gone`
  );
}
{
  // without slipping, the counter gives the way
  const W = new C.World();
  W.still.push(slab(0, -0.1, 60, 0.2));
  const [R] = make(C.KITS.rover(), W);
  // gently, or they slip at the start
  run(W, R, "for i in range(40):\n    drive(i)\n    wait(0.05)", 2.5);
  near(
    "the way counted by a wheel",
    ask(R, "travelled"),
    R.travel,
    0.001,
    " m"
  );
  near("and its speed", ask(R, "speed"), R.body.vx, 0.002, " m/s");
}
{
  // every ready made robot is one piece, and has all its parts
  for (const [name, list] of Object.entries(C.KITS)) {
    const W = new C.World(),
      all = make(list(), W);
    const [R] = all,
      lost = R.pieces.filter((q) => q.device && !q.host);
    ok(
      `${name}: one robot, nothing loose on it`,
      all.length === 1 && !lost.length && !R.idle.length,
      `${all.length}`
    );
    // the centre of mass, from its pieces and motors, is that of the moving parts
    let m = 0,
      x = 0,
      y = 0;
    const own = {
      wheelmotor: () => 0.25,
      hingemotor: (p) => p.top / 80,
      slidemotor: (p) => 0.05 + p.F / 2000,
    };
    for (const q of R.pieces) {
      const k = q.joint
        ? (own[q.type]?.(q.p) ?? (q.type === "hinge" ? 0.02 : 0))
        : q.m;
      m += k;
      x += k * q.x;
      y += k * q.y;
    }
    const B = R.tree.bodies,
      M = B.reduce((s, b) => s + b.m, 0);
    ok(
      `${name}: its centre of mass`,
      Math.abs(M - m) < 1e-9 &&
        Math.hypot(
          B.reduce((s, b) => s + b.m * b.X, 0) - x,
          B.reduce((s, b) => s + b.m * b.Y, 0) - y
        ) < 1e-9,
      `${M.toFixed(3)} kg at ${(x / m).toFixed(3)}, ${(y / m).toFixed(3)}`
    );
  }
}
// ---------------------------------------------------------------- a spring in a hinge
for (const k of [0.5, 200, 1e6]) {
  // a bar on a hinge that is held by the ground: Ω² = k/I about the hinge, and no energy is lost
  const W = new C.World();
  W.g = 0;
  const [R] = make(
      [
        ["rbar", 0, 0, { w: 0.1, h: 0.04 }],
        ["bolt", -0.03, 0, {}],
        ["rbar", 0.12, 0, { w: 0.2, h: 0.03, layer: "near" }],
        ["hinge", 0.03, 0, { k }],
      ],
      W
    ),
    b = R.tree.act.find((a) => a.spring).of,
    I = b.I + b.m * 0.09 ** 2,
    Om = Math.sqrt(k / I),
    w0 = 0.01 * Om;
  R.tree.v[b.d] = w0;
  W.step(1e-9);
  let most = 0,
    late = 0,
    turns = 0,
    was = 0,
    first = 0,
    last = 0;
  const h = 1 / 2000,
    n = 8000;
  for (let i = 0; i < n; i++) {
    R.act(h);
    W.step(h);
    const q = R.tree.q[b.d] - b.parent.a;
    if (was < 0 && q >= 0) {
      last = W.t - (h * q) / (q - was);
      first ||= last;
      turns++;
    }
    was = q;
    if (i < n / 4) most = Math.max(most, Math.abs(q));
    if (i > (3 * n) / 4) late = Math.max(late, Math.abs(q));
  }
  ok(`a spring of ${k} N·m/rad stays finite`, Number.isFinite(was), `${was}`);
  near(`${k} N·m/rad: as far at the end as at first`, late / most, 1, 0.02);
  if (k < 1e6)
    near(
      `${k} N·m/rad: the time of a swing`,
      (last - first) / (turns - 1),
      (2 * Math.PI) / Om,
      ((2 * Math.PI) / Om) * 0.02,
      " s"
    );
}

// ---------------------------------------------------------------- where the energy goes
{
  const h = 1 / 2000;
  /** runs it for t seconds: J from the cells, J more of motion and height, J of heat */
  const ledger = (W, bots, codes, t) => {
    const chips = bots.map(
        (R, i) =>
          codes[i] &&
          new L.Chip(L.compile(L.parse(codes[i]), R.api()), (n, a, k) =>
            R.call(n, a, k)
          )
      ),
      E = () => {
        for (const T of W.trees) T.place();
        return W.trees.reduce((s, T) => s + T.energy(W.g), 0);
      },
      E0 = E();
    let top = 0,
      fast = 0;
    for (let i = 0; i < Math.round(t / h); i++) {
      bots.forEach((R, k) => {
        chips[k] && chips[k].run(W.t, h);
        R.plan(h);
        R.act(h);
      });
      W.step(h);
      for (const T of W.trees)
        for (const b of T.bodies) {
          b.F.fill(0);
          fast = Math.max(fast, Math.hypot(b.vx, b.vy));
        }
      if (i % 20 === 0) top = Math.max(top, E() - E0);
    }
    return {
      given: bots.reduce((s, R) => s + R.given, 0),
      more: E() - E0,
      rub: W.heat,
      heat: bots.reduce((s, R) => s + R.heat, 0),
      top,
      fast,
    };
  };
  const adds = (name, l, most) => {
    const off = l.given - l.more - l.heat - l.rub,
      all = Math.max(l.given, Math.abs(l.more), l.rub),
      f = (v) => v.toFixed(3);
    ok(
      `energy: ${name}`,
      Math.abs(off) < most * all && l.rub > -1e-3 * all,
      `cells ${f(l.given)} = motion, height ${f(l.more)} + robot ${f(l.heat)} + contacts ${f(l.rub)} J, off ${((100 * off) / all).toFixed(3)} %`
    );
  };
  const land = (mu = 0.8) => {
    const W = new C.World();
    W.still.push(slab(0, -0.1, 40, 0.2, 0, { mu }));
    return W;
  };
  const box = (W, x, y, vx = 0) => {
    const T = C.loose({ w: 0.1, h: 0.1, m: 0.7, x, y });
    T.v[0] = vx;
    W.trees.push(T);
    T.place();
    return T;
  };
  for (const [name, mu, y, code, t] of [
    [
      "a rover forwards, back and stop",
      0.8,
      0,
      "drive(100)\nwait(2)\ndrive(-60)\nwait(2)\ndrive(0)",
      5,
    ],
    ["a rover that spins on ice", 0.01, 0, "drive(100)", 3],
    ["a rover that falls 1 m", 0.8, 1, "", 2],
  ]) {
    const W = land(mu),
      [R] = make(C.KITS.rover(), W, 0, y);
    adds(name, ledger(W, [R], [code], t), 0.01);
  }
  {
    const W = land();
    for (let i = 0; i < 6; i++) box(W, 0.02 * (i % 2), 0.05 + 0.13 * i);
    adds("six boxes fall on a pile", ledger(W, [], [], 3), 0.01);
  }
  {
    const W = land(),
      T = box(W, 0, 0.05, 3);
    adds("a box slides to a stop", ledger(W, [], [], 2), 0.01);
    const way = 9 / (2 * Math.sqrt(0.5 * 0.8) * G);
    near("it goes v²/2μg", T.q[0], way, 0.01 * way, " m");
  }
  // the kits with the programs they come with
  const text = fs.readFileSync(new URL("robots.js", import.meta.url), "utf8"),
    from = text.indexOf("const START = {"),
    START = vm.runInNewContext(
      `(${text.slice(from + "const START = ".length, text.indexOf("\n  };", from) + 4)})`
    );
  for (const [name, t, code] of [
    ["balancer", 5],
    ["walker", 6],
    ["strider", 5, "drive(60)"],
    ["robarm", 6],
  ]) {
    const W = land(),
      [R] = make(C.KITS[name](), W);
    adds(
      `the kit ${name}, at work`,
      ledger(W, [R], [code ?? START[name]], t),
      0.03
    );
  }
  // two that were put into each other come apart, and nobody gives them speed for it
  for (const dx of [0.02, 0.1, 0.2, 0.35]) {
    const W = land(),
      [A] = make(C.KITS.rover(), W),
      [B] = make(C.KITS.rover(), W, dx),
      l = ledger(W, [A, B], [], 6),
      far = Math.abs(A.body.X - B.body.X);
    ok(
      `two rovers put ${dx} m from each other`,
      l.fast < 0.05 && l.top < 0.05 && far > 0.45,
      `now ${far.toFixed(3)} m, fastest ${l.fast.toFixed(3)} m/s, at most ${l.top.toFixed(3)} J more`
    );
  }
}

console.log(bad ? `${bad} BAD` : "all ok");
process.exit(bad ? 1 : 0);
