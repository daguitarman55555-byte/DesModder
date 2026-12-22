/* The robots' bodies against things known exactly. Run by check-robots.mjs */
import { createRequire } from "module";
import fs from "fs";
import vm from "vm";
const require = createRequire(import.meta.url),
  C = require("./robot-core.js"),
  L = require("./robot-lang.js"),
  page = {};
vm.createContext(page);
vm.runInContext(
  fs.readFileSync(new URL("engine.js", import.meta.url), "utf8") +
    ";this.M=MechEngine",
  page
);
const { Matter } = page.M;
export default function (ok) {
  let bad = 0;
  const near = (name, got, want, tol, unit = "") => {
    const yes = Math.abs(got - want) <= tol;
    ok(
      name,
      yes,
      `${(+got).toPrecision(6)} (${(+want).toPrecision(6)})${unit}`
    );
    if (!yes) bad++;
  };
  const ground = (mu = 0.6) =>
    C.fixed(
      [
        [-50, -1],
        [50, -1],
        [50, 0],
        [-50, 0],
      ],
      { mu }
    );
  const go = (W, t, h = 1 / 2000, f) => {
    for (let i = 0; i < Math.round(t / h); i++) {
      f?.(i * h);
      W.step(h);
    }
  };
  {
    // a rod on a pin, let go level: ω² = 3g/l at the bottom
    const W = new C.World(),
      T = new C.Tree("rod"),
      b = T.add({ joint: "fixed", home: [0, 0], shapes: [], m: 1, I: 1 }),
      l = 0.7;
    T.add({
      joint: "turn",
      parent: b,
      c: [l / 2, 0],
      m: 2,
      I: (2 * l * l) / 12,
      shapes: [],
    });
    T.ready();
    T.place();
    W.trees.push(T);
    let top = 0;
    go(W, 1.5, 1 / 2000, () => (top = Math.max(top, Math.abs(T.v[0]))));
    near(
      "a falling rod's top speed",
      top,
      Math.sqrt((3 * 9.81) / l),
      0.003,
      " rad/s"
    );
  }
  {
    // a free chain of three with a slider: momentum, spin and energy stay
    const W = new C.World();
    W.g = 0;
    const T = new C.Tree("chain"),
      a = T.add({ joint: "free", m: 1, I: 0.02, shapes: [] }),
      b = T.add({
        joint: "turn",
        parent: a,
        at: [0.2, 0],
        c: [0.15, 0],
        m: 0.7,
        I: 0.01,
        shapes: [],
      }),
      c = T.add({
        joint: "slide",
        parent: b,
        at: [0.15, 0],
        way: [0, 1],
        c: [0.02, 0],
        m: 0.3,
        I: 0.001,
        shapes: [],
      });
    T.add({
      joint: "turn",
      parent: c,
      at: [0.05, 0.01],
      c: [0.1, 0.02],
      m: 0.4,
      I: 0.003,
      shapes: [],
    });
    T.ready();
    T.v.set([0.3, -0.2, 3, -4, 0.2, 5]);
    T.place();
    W.trees.push(T);
    const all = () => {
      T.place();
      let [px, py, S] = [0, 0, 0];
      for (const q of T.bodies) {
        px += q.m * q.vx;
        py += q.m * q.vy;
        S += q.I * q.w + q.m * (q.X * q.vy - q.Y * q.vx);
      }
      return [px, py, S, T.energy(0)];
    };
    const s = all(),
      run = (h) => {
        T.q.fill(0);
        T.v.set([0.3, -0.2, 3, -4, 0.2, 5]);
        go(W, 0.5, h);
        return all().map((v, i) => Math.abs(v - s[i]));
      };
    const e1 = run(1 / 2000),
      e2 = run(1 / 4000);
    near(
      "momentum of a chain in free flight",
      Math.hypot(e1[0], e1[1]),
      0,
      4e-3
    );
    ok(
      "half the step, half the error",
      e1.every((x, i) => e2[i] < 0.6 * x + 1e-9),
      e1
        .map((x, i) => `${x.toExponential(1)}→${e2[i].toExponential(1)}`)
        .join(" ")
    );
  }
  {
    // sliding to a stop: d = v²/2µg
    const W = new C.World();
    W.still.push(ground(0.4));
    const T = C.loose({ w: 0.2, h: 0.1, m: 1, mu: 0.4, x: 0, y: 0.05 });
    T.v[0] = 2;
    W.trees.push(T);
    go(W, 1);
    near("a box slides", T.q[0], 4 / (2 * 0.4 * 9.81), 0.002, " m");
    ok(
      "and lies flat",
      Math.abs(T.q[1] - 0.05) < 3e-4 && Math.abs(T.q[2]) < 1e-3
    );
  }
  {
    // on a slope: holds under tan⁻¹µ, slides above it with g(sin − µ cos)
    for (const [deg, slides] of [
      [25, false],
      [35, true],
    ]) {
      const W = new C.World(),
        a = (deg * Math.PI) / 180,
        R = (x, y) => [
          Math.cos(a) * x - Math.sin(a) * y,
          Math.sin(a) * x + Math.cos(a) * y,
        ];
      W.still.push(
        C.fixed([R(-9, -1), R(9, -1), R(9, 0), R(-9, 0)], { mu: 0.6 })
      );
      const [x, y] = R(0, 0.05),
        T = C.loose({ w: 0.2, h: 0.1, m: 1, mu: 0.6, x, y, a });
      W.trees.push(T);
      go(W, 1);
      const d = Math.hypot(T.q[0] - x, T.q[1] - y);
      near(
        `a box on ${deg}°`,
        d,
        slides ? 0.5 * 9.81 * (Math.sin(a) - 0.6 * Math.cos(a)) : 0,
        0.002,
        " m"
      );
    }
  }
  {
    // a ball rolling down: a = g sin / (1 + 2/5)
    const W = new C.World(),
      a = 0.3,
      R = (x, y) => [
        Math.cos(a) * x - Math.sin(a) * y,
        Math.sin(a) * x + Math.cos(a) * y,
      ];
    W.still.push(
      C.fixed([R(-9, -1), R(9, -1), R(9, 0), R(-9, 0)], { mu: 0.8 })
    );
    const [x, y] = R(0, 0.1),
      T = C.loose({ r: 0.1, m: 1, mu: 0.8, x, y });
    T.bodies[0].roll = 0;
    W.trees.push(T);
    go(W, 1);
    near(
      "a ball rolls",
      Math.hypot(T.q[0] - x, T.q[1] - y),
      (0.5 * 9.81 * Math.sin(a)) / 1.4,
      0.002,
      " m"
    );
  }
  {
    // ten boxes on each other stay, and the lowest carries them all
    const W = new C.World();
    W.still.push(ground());
    for (let i = 0; i < 10; i++)
      W.trees.push(
        C.loose({ w: 0.1, h: 0.1, m: 1, x: 0.002 * (i % 2), y: 0.05 + 0.1 * i })
      );
    go(W, 3);
    const F = W.touch
      .filter((c) => c.A.still || c.B.still)
      .reduce((s, c) => s + c.fn, 0);
    near("a stack of ten presses the floor", F, 98.1, 0.5, " N");
    near("and still stands", W.trees[9].q[1], 0.95, 0.004, " m");
  }
  /** a ready made robot, put together from its pieces as the page does */
  const DEF = {
    rbar: { w: 0.4, h: 0.05, deep: 0.05, wall: 0, deg: 0 },
    rwheel: { R: 0.09, wide: 0.04, wall: 0.018 },
    hinge: { k: 0, c: 0, lo: -180, hi: 180 },
    hingemotor: { top: 30, rate: 5, lo: -180, hi: 180 },
    wheelmotor: { gear: 30, K: 0.02, ohm: 1.2 },
    slidemotor: { deg: 0, way: 0.1, F: 100 },
  };
  let N = 0;
  const make = (list, W, x = 0, y = 0) =>
    C.gather(
      list.map(([type, X, Y, p]) =>
        C.piece(
          {
            id: "p" + N++,
            type,
            x: x + X,
            y: y + Y,
            props: { ...DEF[type], ...p },
          },
          (c) =>
            Matter.MATERIALS[
              c.props.mat ?? (type === "rwheel" ? "rubber" : "Al")
            ]
        )
      )
    ).map((set) => {
      const R = new C.Robot(set, W);
      R.p.noise = 0;
      W.trees.push(R.tree);
      return R;
    });
  const chipFor = (R, code) =>
    new L.Chip(L.compile(L.parse(code), R.api()), (n, a, c) => R.call(n, a, c));
  const run = (W, R, code, t, f) => {
    const h = 1 / 2000,
      chip = code && chipFor(R, code);
    go(W, t, h, (s) => {
      chip?.run(W.t, h);
      R.plan(h);
      R.act(h);
      f?.(s);
    });
    return chip;
  };
  const kg = (R) => R.tree.bodies.reduce((s, b) => s + b.m, 0);
  {
    // the rover's top speed from its motor: K n ω = V − r i, i set by rolling friction
    const W = new C.World();
    W.still.push(ground());
    const all = make(C.KITS.rover(), W),
      [R] = all;
    ok(
      "a rover is one robot with two wheels",
      all.length === 1 && R.motors.length === 2 && R.tree.n === 5,
      `${kg(R).toFixed(2)} kg`
    );
    run(W, R, "drive(100)", 4);
    const M = R.motors[0],
      Kn = M.K * M.n,
      drag = (kg(R) * 9.81 * 0.012 * M.R) / 2,
      om = (R.V - (drag * M.r) / Kn) / (Kn + (M.brush * M.r) / Kn);
    near("a rover's top speed", R.body.vx, om * M.R, 0.01, " m/s");
  }
  {
    // the arm carries a box along a straight line
    const W = new C.World();
    W.still.push(ground());
    const [R] = make(C.KITS.robarm(), W);
    const T = C.loose({ w: 0.08, h: 0.08, m: 2, mu: 0.5, x: 0.5, y: 0.04 });
    W.trees.push(T);
    let top = 0;
    const chip = run(
      W,
      R,
      "grip(0)\nmove_hand(0.5, 0.3)\nmove_hand(0.5, 0.045)\ngrip(60)\nmove_hand(0.5, 0.4)\nwait(0.3)\nw = weight()\nmove_hand(0.8, 0.12)\ngrip(0)\nmove_hand(0.6, 0.4)\nprint(w)",
      12,
      () => (top = Math.max(top, T.q[1]))
    );
    ok(
      "the arm's program ends",
      chip.state === "done" && !chip.error,
      chip.error?.text ?? chip.out.join("|")
    );
    near("it weighed the box", +chip.out[0], 2, 0.02, " kg");
    near("it lifted the box", top, 0.395, 0.03, " m");
    near("and set it down at", T.q[0], 0.8, 0.02, " m");
  }
  {
    const W = new C.World();
    W.still.push(ground());
    const [R] = make(C.KITS.balancer(), W);
    let lean = 0;
    run(
      W,
      R,
      "place = 0.5\nwhile True:\n    x = max(-0.3, min(0.3, travelled() - place))\n    drive(6 * tilt() + 0.8 * tilt_rate() + 100 * speed() + 180 * x)\n    wait(0.005)",
      10,
      () => (lean = Math.max(lean, Math.abs(R.body.a)))
    );
    ok(
      "the balancer keeps itself up",
      Math.abs(R.body.a) < 0.1 && Math.abs(R.body.X - 0.5) < 0.05,
      `leant ${((lean * 180) / Math.PI).toFixed(1)}° at most, is at ${R.body.X.toFixed(2)} m, ${kg(R).toFixed(1)} kg`
    );
  }
  {
    const W = new C.World();
    W.still.push(ground());
    const [R] = make(C.KITS.walker(), W);
    ok(
      "the walker has four legs",
      R.legs.length === 4,
      `${kg(R).toFixed(2)} kg`
    );
    const x0 = R.body.X;
    run(
      W,
      R,
      "stride = 0.12\nbeat = 0.8\nlate = [0, 0.5, 0.75, 0.25]\ndef step(leg, p):\n    if p < 0.75:\n        foot(leg, stride * (0.5 - p / 0.75), -0.32)\n    else:\n        u = (p - 0.75) / 0.25\n        foot(leg, stride * (u - 0.5), -0.32 + 0.06 * sin(180 * u))\nwhile True:\n    for i in range(4):\n        step(i + 1, (time() / beat + late[i]) % 1)\n    wait(0.01)",
      8
    );
    // each foot pushes back a stride in 3/4 of a beat
    near("it walks", R.body.X - x0, (8 / 0.6) * 0.12, 0.25, " m");
  }
  {
    // Jansen's machine: 26 bodies, 12 closed loops, one motor
    const W = new C.World();
    W.still.push(ground());
    const all = make(C.KITS.strider(), W),
      [R] = all;
    ok(
      "the walking machine has one way to turn",
      all.length === 1 && R.tree.n - 2 * R.tree.ties.length === 4,
      `${R.tree.bodies.length} bodies, ${R.tree.ties.length} loops`
    );
    run(W, R, "drive(60)", 5);
    let open = 0;
    R.tree.place();
    const at = (b, [x, y]) => [
      b.X + Math.cos(b.a) * x - Math.sin(b.a) * y,
      b.Y + Math.sin(b.a) * x + Math.cos(b.a) * y,
    ];
    for (const q of R.tree.ties) {
      const [ax, ay] = at(q.A, q.a),
        [bx, by] = at(q.B, q.b);
      open = Math.max(open, Math.hypot(ax - bx, ay - by));
    }
    near("its loops stay shut", open * 1000, 0, 0.05, " mm");
    ok("and it walks", R.body.X > 1.5, `${R.body.X.toFixed(2)} m in 5 s`);
  }
  {
    // four bars in a loop, let go: nothing is lost, and the loop stays shut
    const W = new C.World();
    const bar = (x1, y1, x2, y2) => [
      "rbar",
      (x1 + x2) / 2,
      (y1 + y2) / 2,
      {
        w: Math.hypot(x2 - x1, y2 - y1) + 0.04,
        h: 0.04,
        deg: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI,
      },
    ];
    const beside = (b) => ((b[3].layer = "near"), b);
    const [R] = make(
      [
        bar(0, 0, 0.5, 0),
        ["bolt", 0.25, 0, {}],
        bar(0, 0, 0.15, 0.2),
        beside(bar(0.15, 0.2, 0.55, 0.35)),
        bar(0.5, 0, 0.55, 0.35),
        ["hinge", 0, 0, {}],
        ["hinge", 0.15, 0.2, {}],
        ["hinge", 0.55, 0.35, {}],
        ["hinge", 0.5, 0, {}],
      ],
      W
    );
    const E0 = R.tree.energy(9.81);
    let open = 0;
    go(W, 3, 1 / 2000, () => {
      const q = R.tree.ties[0],
        e = (b, [x, y]) => [
          b.X + Math.cos(b.a) * x - Math.sin(b.a) * y,
          b.Y + Math.sin(b.a) * x + Math.cos(b.a) * y,
        ],
        [a, b] = [e(q.A, q.a), e(q.B, q.b)];
      open = Math.max(open, Math.hypot(a[0] - b[0], a[1] - b[1]));
    });
    ok(
      "a loop of bars has one way to move",
      R.tree.n - 2 === 1,
      `${R.tree.n} − 2`
    );
    ok("and stays shut", open < 2e-4, `${(open * 1e3).toFixed(3)} mm`);
    R.tree.place();
    let K = 0;
    for (const b of R.tree.bodies)
      K += 0.5 * b.m * (b.vx ** 2 + b.vy ** 2) + 0.5 * b.I * b.w ** 2;
    near(
      "its energy after 3 s",
      R.tree.energy(9.81),
      E0,
      0.03 * Math.max(K, 1),
      " J"
    );
  }
  {
    // an arm of five joints, made up here: the hand goes where it is told
    const W = new C.World(),
      list = [
        ["rbar", 0, 0.1, { w: 0.2, h: 0.2, mat: "steel" }],
        ["bolt", 0, 0.05, {}],
        ["rbattery", -0.05, 0.1, { volts: 24, Wh: 100 }],
        ["brain", 0.05, 0.1, {}],
      ];
    for (let i = 0; i < 5; i++)
      list.push(
        ["rbar", 0.2 * i + 0.1, 0.18, { w: 0.24, h: 0.04, wall: 0.004 }],
        ["hingemotor", 0.2 * i, 0.18, { top: 60 - 10 * i, rate: 4 }]
      );
    list.push(["rmagnet", 1, 0.18, { F: 50 }]);
    const [R] = make(list, W),
      c = run(W, R, "move_hand(0.5, 0.6)\nmove_hand(0.3, 0.7)\nprint(1)", 6),
      [x, y] = R.handLocal();
    ok(
      "five joints: the program ends",
      c.state === "done",
      c.error?.text ?? ""
    );
    near("five joints: hand x", x, 0.3, 0.012, " m");
    near("five joints: hand y", y, 0.7, 0.012, " m");
  }
  {
    // nothing runs without a battery; what is not joined falls apart
    const W = new C.World();
    W.still.push(ground());
    const [R] = make(
      C.KITS.rover().filter(([t]) => t !== "rbattery"),
      W
    );
    run(W, R, "drive(100)", 1);
    ok("no battery, no motion", Math.abs(R.body.vx) < 1e-3);
    ok(
      "a rover without wheel motors is three things",
      make(
        C.KITS.rover().filter(([t]) => t !== "wheelmotor"),
        new C.World()
      ).length === 3
    );
  }
  return bad;
}
