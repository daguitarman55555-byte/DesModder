// The equations written with letters against the numeric core of bodies.js, which was made another
// way (forces and turning axes, quaternions). Put the same state in both: the same accelerations?
//   node docs/mockups/mechanics-3d/check-derive.mjs
import { createRequire } from "module";
import { readFileSync } from "fs";
import vm from "vm";
globalThis.MechEngine = vm.runInThisContext(
  `(()=>{${readFileSync(new URL("../mechanics-builder/engine.js", import.meta.url), "utf8")};return MechEngine})()`
);
const need = createRequire(import.meta.url),
  Space = need("./bodies.js"),
  Derive = need("./derive.js");
let ok = 0,
  bad = 0,
  seed = 11;
const is = (name, right, ...seen) => {
  if (right) ok++;
  else bad++;
  console.log(right ? "ok " : "BAD", name, ...seen);
};
const R = (a, b) =>
  a + ((b - a) * (seed = (seed * 16807) % 2147483647)) / 2147483647;
const turn = (p, q) => [
  p[0] * q[0] - p[1] * q[1] - p[2] * q[2] - p[3] * q[3],
  p[0] * q[1] + p[1] * q[0] + p[2] * q[3] - p[3] * q[2],
  p[0] * q[2] - p[1] * q[3] + p[2] * q[0] + p[3] * q[1],
  p[0] * q[3] + p[1] * q[2] - p[2] * q[1] + p[3] * q[0],
];
/** Euler's angles, rates and their rates as a quaternion, a turning rate and its rate */
function euler([a, t, s], [da, dt, ds], [aa, at, as]) {
  const z = [0, 0, 1],
    n = [Math.cos(a), Math.sin(a), 0],
    e = [Math.sin(a) * Math.sin(t), -Math.cos(a) * Math.sin(t), Math.cos(t)],
    { add, mul, cross } = Space;
  const wn = mul(z, da), // what turns the axis n, and then e
    we = add(wn, mul(n, dt));
  return {
    q: turn(
      turn(Space.about(z, a), Space.about([1, 0, 0], t)),
      Space.about(z, s)
    ),
    w: add(we, mul(e, ds)),
    al: [
      mul(z, aa),
      mul(n, at),
      mul(cross(wn, n), dt),
      mul(e, as),
      mul(cross(we, e), ds),
    ].reduce(add),
  };
}
const scenes = {
  "one hinge": [
    {
      parent: -1,
      joint: "hinge",
      axis: [0, 1, 0],
      at: [0, 0, 1],
      mid: [0.1, 0, -0.4],
      m: 1.3,
      I: [0.05, 0.06, 0.02],
    },
  ],
  "hinges across one another": [
    {
      parent: -1,
      joint: "hinge",
      axis: [0, 1, 0],
      at: [0, 0, 1],
      mid: [0, 0, -0.4],
      m: 1,
      I: [0.05, 0.05, 0.01],
    },
    {
      parent: 0,
      joint: "hinge",
      axis: [1, 0, 0],
      at: [0, 0, -0.8],
      mid: [0, 0, -0.3],
      m: 0.7,
      I: [0.03, 0.02, 0.01],
    },
  ],
  "a hinge that points nowhere special": [
    {
      parent: -1,
      joint: "hinge",
      axis: [0, 0, 1],
      at: [0, 0, 1],
      mid: [0.3, 0, 0],
      m: 1,
      I: [0.02, 0.05, 0.05],
    },
    {
      parent: 0,
      joint: "hinge",
      axis: [1, 2, -0.5],
      at: [0.6, 0, 0.1],
      mid: [0, 0.2, -0.3],
      m: 0.7,
      I: [0.03, 0.02, 0.01],
    },
  ],
  "a branch": [
    {
      parent: -1,
      joint: "hinge",
      axis: [0, 0, -1],
      at: [0, 0, 1],
      mid: [0, 0, 0],
      m: 1,
      I: [0.05, 0.05, 0.08],
    },
    {
      parent: 0,
      joint: "hinge",
      axis: [0, 1, 0],
      at: [0.5, 0, 0],
      mid: [0, 0, -0.3],
      m: 0.7,
      I: [0.03, 0.03, 0.01],
    },
    {
      parent: 0,
      joint: "hinge",
      axis: [0, 1, 0],
      at: [-0.5, 0, 0],
      mid: [0, 0, -0.2],
      m: 0.4,
      I: [0.02, 0.02, 0.01],
    },
  ],
  "a top": [
    {
      parent: -1,
      joint: "ball",
      at: [0, 0, 0],
      mid: [0, 0, 0.4],
      m: 2,
      I: [0.3, 0.3, 0.5],
    },
  ],
  "a ball joint, nothing alike": [
    {
      parent: -1,
      joint: "ball",
      at: [0, 0, 0],
      mid: [0.1, -0.2, 0.4],
      m: 2,
      I: [0.3, 0.4, 0.5],
    },
  ],
  "a ball joint on a turning arm": [
    {
      parent: -1,
      joint: "hinge",
      axis: [0, 0, 1],
      at: [0, 0, 1],
      mid: [0.2, 0, 0],
      m: 1,
      I: [0.01, 0.03, 0.03],
    },
    {
      parent: 0,
      joint: "ball",
      at: [0.5, 0, 0],
      mid: [0, 0, 0.3],
      m: 0.6,
      I: [0.02, 0.02, 0.03],
    },
  ],
  "a free body that carries a hinge": [
    { parent: -1, joint: "free", at: [0, 0, 1], m: 2, I: [0.1, 0.1, 0.1] },
    {
      parent: 0,
      joint: "hinge",
      axis: [0, 1, 0],
      at: [0, 0, -0.3],
      mid: [0, 0, -0.3],
      m: 0.5,
      I: [0.02, 0.02, 0.01],
    },
  ],
};
for (const [name, bodies] of Object.entries(scenes)) {
  const from = performance.now(),
    S = Derive.derive(bodies),
    ms = performance.now() - from,
    n = S.coords.length,
    W = Space.world(bodies);
  let worst = 0,
    energy = 0,
    sees = false;
  for (let go = 0; go < 20; go++) {
    const q = S.coords.map((c) =>
        c.slot === "\\theta" && n > 2 ? R(0.5, 2.5) : R(-2, 2)
      ),
      w = S.coords.map(() => R(-3, 3)),
      at = new Map([
        ["g", 9.81],
        ...[...S.values].map(([s, v]) => [s, v.value]),
      ]);
    S.coords.forEach((c, i) => (at.set(c.q, q[i]), at.set(c.w, w[i])));
    // the equations are linear in the accelerations
    const with0 = (k) => {
        S.coords.forEach((c, i) => at.set(c.z, i === k ? 1 : 0));
        return S.motion.map((e) => Derive.value(e, at));
      },
      r = with0(-1),
      A = S.coords.map((_, k) => with0(k).map((x, i) => x - r[i])),
      z = MechEngine.solve(
        r.map((_, i) => A.map((col) => col[i])),
        r.map((x) => -x)
      );
    const want = [];
    let i = 0;
    for (const b of W.bodies) {
      if (b.joint === "hinge") {
        W.q[b.q] = q[i];
        W.u[b.u] = w[i];
        want.push(z[i++]);
        continue;
      }
      let [k, u] = [b.q, b.u];
      if (b.joint === "free")
        for (let j = 0; j < 3; j++) {
          W.q[k++] = q[i];
          W.u[u++] = w[i];
          want.push(z[i++]);
        }
      const e = euler(q.slice(i, i + 3), w.slice(i, i + 3), z.slice(i, i + 3));
      W.q.set(e.q, k);
      W.u.set(e.w, u);
      want.push(...e.al);
      i += 3;
    }
    const got = new Float64Array(W.nu);
    W.accel(W.q, W.u, got);
    const size = Math.max(1, ...got.map(Math.abs));
    if (Math.max(...got.map(Math.abs)) > 0.1) sees = true;
    worst = Math.max(worst, ...want.map((x, j) => Math.abs(x - got[j]) / size));
    // the root's fixed place adds a constant to the height
    const T = Derive.value(S.T, at),
      V = Derive.value(S.V, at),
      base =
        bodies.reduce((s, b) => s + b.m, 0) *
        9.81 *
        (bodies[0].joint === "free" ? 0 : bodies[0].at[2]);
    energy = Math.max(
      energy,
      Math.abs(T + V + base - W.books().E) / Math.max(1, T)
    );
  }
  is(
    name,
    sees && worst < 1e-9 && energy < 1e-9,
    `accelerations ${worst.toExponential(1)}, energy ${energy.toExponential(1)}, ${ms.toFixed(0)} ms, ${S.motion.reduce((s, e) => s + e.terms.length, 0)} terms`
  );
}
{
  const b = {
      parent: -1,
      joint: "free",
      at: [0, 0, 1],
      m: 2,
      I: [0.3, 0.4, 0.6],
    },
    W = Space.world([b]),
    S = Derive.thrown(b);
  let worst = 0;
  for (let go = 0; go < 20; go++) {
    const q = Space.about(Space.unit([R(-1, 1), R(-1, 1), R(-1, 1)]), R(0, 6)),
      out = new Float64Array(6);
    W.q.set(q, 3);
    W.u.set([1, 2, 3, R(-5, 5), R(-5, 5), R(-5, 5)]);
    W.accel(W.q, W.u, out);
    const turnOf = Space.ofQuat(q),
      own = Space.back(turnOf, [...W.u.slice(3)]),
      al = Space.back(turnOf, [...out.slice(3)]),
      at = new Map([
        ["g", 9.81],
        ...[...S.values].map(([s, v]) => [s, v.value]),
      ]);
    ["x", "y", "z"].forEach((x, k) => {
      at.set(`\\ddot{${x}}`, out[k]);
      at.set(`\\omega_{${x}}`, own[k]);
      at.set(`\\dot{\\omega}_{${x}}`, al[k]);
    });
    worst = Math.max(
      worst,
      ...S.motion.map((e) => Math.abs(Derive.value(e, at)))
    );
  }
  is("a thrown body, Newton's and Euler's equations", worst < 1e-12, worst);
}
{
  const S = Derive.derive(scenes["a top"]);
  S.motion.forEach((e) => console.log("   ", S.print(e), "= 0"));
}
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
