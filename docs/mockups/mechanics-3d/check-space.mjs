// The 3D core against answers that are known without it.
//   node docs/mockups/mechanics-3d/check-space.mjs
import { createRequire } from "module";
import { readFileSync } from "fs";
import vm from "vm";
const Space = createRequire(import.meta.url)("./bodies.js");
let ok = 0,
  bad = 0;
const is = (name, right, ...seen) => {
  if (right) ok++;
  else bad++;
  console.log(right ? "ok " : "BAD", name, ...seen);
};
const size = (a) => Math.hypot(...a);

{
  // thrown, and turning about its middle axis: it flips, again and again. Jacobi's elliptic
  // functions say when.
  const I = [1, 2, 3],
    W = Space.world([{ parent: -1, joint: "free", at: [0, 0, 5], m: 2, I }]);
  const w = [0.01, 2, 0.02];
  W.u.set([1, 0, 4, ...w]);
  const E2 = I.reduce((s, x, i) => s + x * w[i] ** 2, 0),
    L2 = I.reduce((s, x, i) => s + (x * w[i]) ** 2, 0),
    // the formulas are for L² > 2E I2; otherwise the first and third axes change places
    [a, b, c] = L2 > E2 * I[1] ? I : [I[2], I[1], I[0]],
    rate = Math.sqrt(((c - b) * (L2 - E2 * a)) / (a * b * c)),
    k2 = ((b - a) * (E2 * c - L2)) / ((c - b) * (L2 - E2 * a));
  let x = 1,
    y = Math.sqrt(1 - k2);
  for (let i = 0; i < 40; i++) [x, y] = [(x + y) / 2, Math.sqrt(x * y)];
  const period = (4 * (Math.PI / (2 * x))) / rate;
  const h = 1 / 2000,
    at0 = W.books([1 * 0, 0, 5]),
    cross0 = [];
  const spin = () => Space.back(W.pose()[0].R, W.pose()[0].w)[1];
  let was = spin(),
    n = 0;
  while (cross0.length < 3 && n < 200000) {
    W.step(h);
    n++;
    const now = spin();
    if (was * now < 0) cross0.push((n - 1 + was / (was - now)) * h);
    was = now;
  }
  const seen = cross0[2] - cross0[0];
  is(
    "a thrown handle flips when Jacobi says",
    Math.abs(seen / period - 1) < 1e-6,
    seen,
    period
  );
  const t = n * h,
    c1 = W.pose()[0].c,
    far = size(Space.sub(c1, [t, 0, 5 + 4 * t - (9.81 * t * t) / 2]));
  is("its middle flies on the parabola", far < 1e-8 * t * t * 5, far);
  const s = W.pose()[0],
    Lnow = Space.app(
      s.R,
      Space.back(s.R, s.w).map((v, i) => v * I[i])
    ),
    L0 = w.map((v, i) => v * I[i]);
  is(
    "its turning stays the same arrow",
    size(Space.sub(Lnow, L0)) < 1e-8,
    size(Space.sub(Lnow, L0))
  );
  is(
    "its energy is kept",
    Math.abs(W.books().E / at0.E - 1) < 1e-9,
    W.books().E / at0.E - 1
  );
}
{
  // a top that goes round without nodding: A cosθ Ω² − C s Ω + m g l = 0
  const m = 0.5,
    l = 0.1,
    C = 8e-4,
    A0 = 6e-4,
    A = A0 + m * l * l,
    th = 0.5,
    s = 250,
    g = 9.81,
    b = C * s,
    Om =
      (b - Math.sqrt(b * b - 4 * A * Math.cos(th) * m * g * l)) /
      (2 * A * Math.cos(th));
  const W = Space.world(
    [
      {
        parent: -1,
        joint: "ball",
        at: [0, 0, 0],
        mid: [0, 0, l],
        m,
        I: [A0, A0, C],
      },
    ],
    g
  );
  W.q.set(Space.about([0, 1, 0], th));
  // total turning: Ω about the vertical, and what is left to make s about the top's own axis
  const own = [Math.sin(th), 0, Math.cos(th)],
    w = Space.add([0, 0, Om], Space.mul(own, s - Om * Math.cos(th)));
  W.u.set(w);
  const T = 2,
    go = (N) => {
      W.q.set(Space.about([0, 1, 0], th));
      W.u.set(w);
      let nod = 0,
        turned = 0,
        last = 0;
      for (let i = 0; i < T * N; i++) {
        if (!W.step(1 / N)) nod = NaN;
        const c = W.pose()[0].c,
          a = Math.atan2(c[1], c[0]);
        nod = Math.max(nod, Math.abs(Math.acos(c[2] / l) - th));
        turned += Math.atan2(Math.sin(a - last), Math.cos(a - last));
        last = a;
      }
      return [nod, Math.abs(turned / T / Om - 1)];
    },
    big = go(8000),
    small = go(16000);
  is("a steady top does not nod", small[0] < 1e-8, small[0]);
  is("and goes round at the rate of theory", small[1] < 1e-7, small[1]);
  is(
    "what is left is the step: half of it, 16 times less",
    [0, 1].every((k) => Math.abs(big[k] / small[k] - 16) < 0.5),
    big[0] / small[0],
    big[1] / small[1]
  );
}
{
  // the flat builder's own double pendulum, against the same one with parallel hinges in space
  const E = vm.runInThisContext(
    `(()=>{${readFileSync(new URL("../mechanics-builder/engine.js", import.meta.url), "utf8")};return MechEngine})()`
  );
  const part = (id, type, parent, props) => ({
      id,
      type,
      ...(parent && { parent }),
      props: {
        ...Object.fromEntries(
          Object.entries(E.PARTS[type].props).map(([k, s]) => [k, s.def])
        ),
        ...props,
      },
    }),
    P = E.program(
      E.derive(
        [
          part("a", "anchor", 0, { x: 0, y: 2 }),
          part("r", "rod", "a", { l: 0.8, m: 1, mr: 0.6 }),
          part("s", "rod", "r", { l: 0.5, m: 0.5, mr: 0.4 }),
        ],
        9.81,
        { air: 0, wind: 0, collide: false }
      )
    ),
    q = Float64Array.from([0.9, -0.4]),
    w = Float64Array.from([0, 1]);
  // a bob at the end of an even rod, as one body
  const rod = (parent, l, m, mr, at) => {
      const c = (m * l + (mr * l) / 2) / (m + mr),
        I = m * (l - c) ** 2 + (mr * l * l) / 12 + mr * (l / 2 - c) ** 2;
      return {
        parent,
        joint: "hinge",
        axis: [0, -1, 0],
        at,
        mid: [0, 0, -c],
        m: m + mr,
        I: [I, I, 0],
      };
    },
    W = Space.world([
      rod(-1, 0.8, 1, 0.6, [0, 0, 2]),
      rod(0, 0.5, 0.5, 0.4, [0, 0, -0.8]),
    ]);
  // there each angle is from the vertical, here from the rod before
  W.q.set([0.9, -0.4 - 0.9]);
  W.u.set([0, 1]);
  const h = 1 / 2880;
  let far = 0;
  for (let i = 0; i < 2 * 2880; i++) {
    P.rk4(q, w, h);
    W.step(h);
    far = Math.max(
      far,
      Math.abs(W.q[0] - q[0]),
      Math.abs(W.q[0] + W.q[1] - q[1])
    );
  }
  is("in a plane it is the flat builder", far < 1e-8, far);
}
{
  // hinges across one another, a ball joint and a branch: nothing is known but the books
  const W = Space.world([
    {
      parent: -1,
      joint: "hinge",
      axis: [0, 1, 0],
      at: [0, 0, 2],
      mid: [0, 0, -0.4],
      m: 1,
      I: [0.05, 0.05, 0.01],
    },
    {
      parent: 0,
      joint: "hinge",
      axis: [1, 0, 0],
      at: [0, 0, -0.8],
      mid: [0.1, 0, -0.3],
      m: 0.7,
      I: [0.03, 0.02, 0.01],
    },
    {
      parent: 1,
      joint: "ball",
      at: [0, 0, -0.6],
      mid: [0, 0.05, -0.2],
      m: 0.4,
      I: [0.01, 0.012, 0.004],
    },
    {
      parent: 0,
      joint: "ball",
      at: [0, 0, -0.4],
      mid: [0.2, 0, 0],
      m: 0.3,
      I: [0.004, 0.01, 0.009],
    },
  ]);
  W.q[0] = 1.2;
  W.q[1] = 0.7;
  W.u.set([0, 2, 1, -3, 4, 2, 1, 5]);
  const drift = (h) => {
    const q = W.q.slice(),
      u = W.u.slice(),
      E0 = W.books().E;
    let d = 0;
    for (let i = 0; i < 4 / h - 0.5; i++) {
      W.step(h);
      d = Math.max(d, Math.abs(W.books().E - E0));
    }
    W.q.set(q);
    W.u.set(u);
    return d;
  };
  const one = drift(1 / 500),
    two = drift(1 / 1000);
  is("a crooked tree keeps its energy", two < 1e-5, two);
  is(
    "and a step half as long errs at least 14 times less",
    one / two > 14,
    one / two
  );
  const n = 20000,
    t = performance.now();
  for (let i = 0; i < n; i++) W.step(1e-5);
  console.log(
    `    ${(((performance.now() - t) / n) * 1000).toFixed(1)} µs a step for ${W.nu} speeds, not made fast yet`
  );
}
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
