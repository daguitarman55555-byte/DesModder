// Many bodies at once. The engine looks closely only at pairs that are near one another, and works
// their forces out in a routine of its own: is that the same motion as asking every pair, always?
//   node docs/mockups/mechanics-builder/check-crowd.mjs
import { readFileSync } from "fs";
import vm from "vm";
const src = readFileSync(new URL("./engine.js", import.meta.url), "utf8"),
  load = (s) => vm.runInThisContext(`(() => {${s};return MechEngine})()`);
let ok = 0,
  bad = 0;
const is = (name, right, ...seen) => {
  if (right) ok++;
  else bad++;
  console.log(right ? "ok " : "BAD", name, ...seen);
};
const swap = (s, a, b) => {
  if (s.split(a).length !== 2) throw new Error(`not once in engine.js: ${a}`);
  return s.replace(a, b);
};
const E = load(src),
  // the same engine, asking all the pairs at every instant
  All = load(
    swap(swap(src, "touch.length < 4", "true"), "gap2(i) > 0.05", "false")
  );
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  R = (a, b) => a + (b - a) * rnd();

// ---- the two routines, bit for bit
{
  const num = {
    add: (a, b) => a + b,
    sub: (a, b) => a - b,
    mul: (a, b) => a * b,
    div: (a, b) => a / b,
    sqrt: Math.sqrt,
    atan2: Math.atan2,
    sincos: (a) => [Math.sin(a), Math.cos(a)],
    c: (x) => x,
    n: (x) => x,
  };
  let off = 0,
    hits = 0;
  const N = 40000;
  for (let i = 0; i < N; i++) {
    const kind = Math.floor(R(0, 4)),
      a = R(0, 6.3),
      size = R(0.05, 0.4),
      deps = [0, 1, 2].slice(0, 1 + Math.floor(R(0, 3))),
      far = size + (rnd() < 0.7 ? R(-0.05, 0.03) : R(-0.3, 0.5)),
      spec = {
        R: size,
        n: kind === 1 ? [Math.cos(a), Math.sin(a)] : null,
        m: R(0.01, 20),
        mu: R(0, 1),
        e: R(0, 1),
        deps,
        armed: rnd() < 0.9,
        v0: rnd() < 0.8 ? R(0, 20) : undefined,
        ...(kind === 2 && { box: [R(0.1, 0.5), R(0.1, 0.5)] }),
        ...(kind === 3 && { inside: true }),
        ...(rnd() < 0.2 && { hard: R(600, 4000) }),
        ...(rnd() < 0.2 && { law: (v) => 1 / (1 + v) }),
      },
      vals = Float64Array.from([
        far * Math.cos(a),
        far * Math.sin(a),
        ...deps.flatMap(() => [R(-1, 1), R(-1, 1)]),
      ]),
      w =
        rnd() < 0.9 ? Float64Array.from([R(-5, 5), R(-5, 5), R(-5, 5)]) : null;
    const s1 = { ...spec },
      s2 = { ...spec },
      g1 = [0, 0, 0],
      g2 = new Float64Array(3),
      with_ = rnd() < 0.8,
      [U, lost] = E.contactTerms(num, [s1], vals, w, with_ ? g1 : null);
    E.contactNumbers([s2], vals, w, with_ ? g2 : null, [0]);
    if (U) hits++;
    if (
      U !== E.pressed.U ||
      lost !== E.pressed.lost ||
      g1.some((x, j) => x !== g2[j]) ||
      s1.armed !== s2.armed ||
      s1.v0 !== s2.v0 ||
      JSON.stringify(s1.hit) !== JSON.stringify(s2.hit)
    )
      off++;
  }
  is(
    `${N} pairs in both routines, ${hits} of them pressed`,
    !off,
    off,
    "differ"
  );
}

// ---- whole machines, near pairs only against all pairs
let id = 0;
const part = (type, parent, props = {}) => ({
  id: `p${id++}`,
  type,
  ...(parent && { parent }),
  props: {
    ...Object.fromEntries(
      Object.entries(E.PARTS[type].props).map(([k, s]) => [k, s.def])
    ),
    ...props,
  },
});
const start = {};
const put = (b, slot, q, w = 0) => (start[`${b.id}:${slot}`] = { q, w });
const scenes = {
  "a heap of 24 balls": () => [
    part("ground"),
    ...Array.from({ length: 24 }, (_, i) => {
      const b = part("ball", 0, { m: R(0.2, 3) });
      put(b, "x", (i % 6) * 0.3 + R(0, 0.05));
      put(b, "y", 0.4 + 0.3 * Math.floor(i / 6));
      return b;
    }),
  ],
  "a ball at 45 m/s into a heap": () => {
    const list = [
      part("ground"),
      ...Array.from({ length: 11 }, (_, i) => {
        const b = part("ball");
        put(b, "x", (i % 4) * 0.25);
        put(b, "y", 0.11 + 0.25 * Math.floor(i / 4));
        return b;
      }),
    ];
    const b = part("ball");
    put(b, "x", -8);
    put(b, "y", 0.2, 1);
    start[`${b.id}:x`].w = 45;
    return [...list, b];
  },
  "8 double pendulums side by side": () =>
    Array.from({ length: 8 }, (_, i) => {
      const a = part("anchor", 0, { x: 0.8 * i, y: 2 }),
        r = part("rod", a.id, { l: 0.8, m: 1 }),
        s = part("rod", r.id, { l: 0.5, m: 0.5 });
      put(r, "th", R(-2, 2), R(-3, 3));
      put(s, "th", R(-2, 2), R(-3, 3));
      return [a, r, s];
    }).flat(),
};
for (const [name, make] of Object.entries(scenes)) {
  const parts = make();
  const run = (Eng) => {
    const sys = Eng.derive(structuredClone(parts), 9.81, {
        air: 0,
        wind: 0,
        collide: true,
      }),
      P = Eng.program(sys),
      get = (k) =>
        sys.coords.map((c) => start[`${c.part}:${c.slot}`]?.[k] ?? 0),
      q = Float64Array.from(get("q")),
      w = Float64Array.from(get("w")),
      o = new Float64Array(3);
    P.aux(q, w, o);
    const E0 = o[0],
      seen = [],
      from = performance.now();
    let sum = 0,
      lost = 0;
    for (let i = 0; i < 2 * 1440; i++) {
      const [a, b] = P.rk4(q, w, 1 / 1440);
      sum += a - b;
      lost += b;
      if (i % 144 === 0) seen.push(...q);
    }
    P.aux(q, w, o);
    return {
      seen,
      lost,
      off: Math.abs(o[0] - E0 - sum),
      ms: performance.now() - from,
      pairs: sys.contacts.length,
    };
  };
  const a = run(E),
    b = run(All),
    // a heap doubles any difference, the last bit too, many times a second: the first half second
    near = a.seen.slice(0, a.seen.length / 4),
    far = Math.max(...near.map((x, i) => Math.abs(x - b.seen[i])));
  is(
    `${name}: the same as with all ${a.pairs} pairs`,
    far < 1e-9 && a.lost > 0,
    far,
    `${a.ms.toFixed(0)} ms, not ${b.ms.toFixed(0)}`
  );
  is(
    `${name}: the books close`,
    a.off < 1e-3 * a.lost + 1e-3,
    a.off,
    "J of",
    a.lost
  );
}
console.log(ok, "right,", bad, "wrong");
process.exit(bad ? 1 : 0);
