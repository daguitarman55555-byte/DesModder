/* The robots' bodies against things known exactly. Run by check-robots.mjs */
import { createRequire } from "module";
const require = createRequire(import.meta.url),
  C = require("./robot-core.js"),
  L = require("./robot-lang.js");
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
  {
    // the rover's top speed from its motor: K n ω = V − r i, i set by rolling friction
    const W = new C.World();
    W.still.push(ground());
    const R = new C.Robot("rover", { noise: 0 }, 0, 0, W);
    W.trees.push(R.tree);
    R.motors.forEach((M) => (M.duty = 1));
    go(W, 4, 1 / 2000, () => R.act(1 / 2000));
    const m = R.tree.bodies.reduce((s, b) => s + b.m, 0),
      M = R.motors[0],
      Kn = M.K * M.n,
      drag = (m * 9.81 * 0.012 * R.p.R) / 2,
      om = (R.V - (drag * M.r) / Kn) / (Kn + (M.brush * M.r) / Kn);
    near("a rover's top speed", R.body.vx, om * R.p.R, 0.01, " m/s");
  }
  {
    // the arm carries a box along a straight line
    const W = new C.World();
    W.still.push(ground());
    const R = new C.Robot("arm", { noise: 0 }, 0, 0, W);
    W.trees.push(R.tree);
    const T = C.loose({ w: 0.08, h: 0.08, m: 2, mu: 0.5, x: 0.5, y: 0.04 });
    W.trees.push(T);
    const h = 1 / 2000,
      chip = new L.Chip(
        L.compile(
          L.parse(
            "grip(0)\nmove_hand(0.5, 0.05)\ngrip(60)\nmove_hand(0.5, 0.4)\nw = weight()\nmove_hand(0.8, 0.12)\ngrip(0)\nmove_hand(0.6, 0.4)\nprint(w)"
          ),
          C.API("arm")
        ),
        (n, a, c) => R.call(n, a, c)
      );
    let top = 0;
    go(W, 9, h, (t) => {
      chip.run(t, h);
      R.plan(h);
      R.act(h);
      top = Math.max(top, T.q[1]);
    });
    ok(
      "the arm's program ends",
      chip.state === "done" && !chip.error,
      chip.error?.text ?? chip.out.join("|")
    );
    near("it lifted the box", top, 0.39, 0.03, " m");
    near("and set it down at", T.q[0], 0.8, 0.02, " m");
  }
  return bad;
}
