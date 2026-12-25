// The largest Lyapunov exponent and the section of chaos.js against cases with a known answer.
//   node docs/mockups/mechanics-builder/check-chaos.mjs
import fs from "fs";
import vm from "vm";
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const { E, chaosRun, chaosSays } = vm.runInThisContext(
  `${read("engine.js")};${read("chaos.js")};({ E: MechEngine, chaosRun, chaosSays })`
);
let good = 0,
  bad = 0;
const is = (name, ok, seen) => {
  ok ? good++ : bad++;
  console.log(ok ? "right " : "WRONG ", name, ok ? "" : JSON.stringify(seen));
};
let id = 0;
const part = (type, props, parent = null, more = {}) => {
  const base = Object.fromEntries(
    Object.entries(E.PARTS[type].props).map(([k, p]) => [k, p.def])
  );
  return {
    id: `p${++id}`,
    type,
    parent,
    props: { ...base, ...props },
    ...more,
  };
};
const machine = (parts) => {
  const sys = E.derive(parts, 9.81, { air: 0, wind: 0, collide: false });
  return {
    sys,
    make: () => E.program(sys),
    at: (p) => sys.coords.findIndex((c) => c.part === p.id),
  };
};
const go = (m, q, w, T, plane, rate = 960) => {
  const r = chaosRun(m.make, { q, w, T, rate, plane });
  return { ...r, says: chaosSays(r.logs) };
};
{
  const cart = part("cart", { M: 2, m: 0, b: 0 }),
    spring = part("spring", { k: 18, s: 0, d: 0, c: 0 }, cart.id),
    free = go(machine([cart, spring]), [1], [0], 200).says;
  is(
    "a cart on a spring: neither grows nor dies",
    free.kind === "none" && Math.abs(free.rate) < 0.01,
    free
  );
  spring.props.c = 1.2;
  const slow = go(machine([cart, spring]), [1], [0], 60).says;
  is(
    "  with friction c it dies at c/2m = 0.3 per second",
    slow.kind === "dies" && Math.abs(slow.rate + 0.3) < 0.01,
    slow
  );
}
// what goes far in one step crosses its plane too: only an angle can jump by a turn
for (const speed of [9, 11, 400]) {
  const cart = part("cart", { M: 1, m: 0, b: 0 }),
    seen = go(machine([cart]), [-0.5], [speed], 1, { i: 0, at: 0 }, 8).cuts;
  is(
    `a cart at ${speed} m/s passes x = 0 once, at ${(0.5 / speed).toFixed(4)} s`,
    seen.length === 1 && Math.abs(seen[0][0] - 0.5 / speed) < 1e-9,
    seen
  );
}
{
  const a = part("anchor", { x: 0, y: 0 }),
    rod = part("rod", { l: 1.5, m: 1 }, a.id),
    m = machine([a, rod]),
    top = go(m, [Math.PI], [0], 9).says;
  const rate = Math.sqrt(9.81 / 1.5);
  is(
    `a pendulum on its head leaves it at √(g/l) = ${rate.toFixed(4)}`,
    Math.abs(top.rate - rate) < 1e-3,
    [top, rate]
  );
  const swing = go(m, [2.5], [0], 200).says;
  is(
    "a pendulum by itself, however wide it swings, is not chaotic",
    swing.kind === "none",
    swing
  );
}
{
  const a = part("anchor", { x: 0, y: 0 }),
    r1 = part("rod", { l: 1, m: 1 }, a.id),
    r2 = part("rod", { l: 1, m: 1 }, r1.id),
    m = machine([a, r1, r2]),
    wild = go(m, [2, 2.5], [0, 0], 300, { i: 1, at: 0, angle: true }),
    calm = go(m, [0.05, 0.05], [0, 0], 300);
  is(
    `two rods thrown high: chaotic (λ = ${wild.says.rate.toFixed(2)} ± ${wild.says.off.toFixed(2)})`,
    wild.says.kind === "grows",
    wild.says
  );
  is("  let go near rest: not", calm.says.kind === "none", calm.says);
  // every cut lies in the plane and has the energy of the start
  const P = m.make(),
    aux = new Float64Array(3),
    H = ([, q, w]) => (
      P.aux(Float64Array.from(q), Float64Array.from(w), aux), aux[0]
    ),
    H0 = H([0, [2, 2.5], [0, 0]]),
    worst = Math.max(
      ...wild.cuts.map((x) =>
        Math.max(Math.abs(Math.sin(x[1][1])), Math.abs(H(x) - H0))
      )
    );
  is(
    `  ${wild.cuts.length} cuts, each in the plane and with the energy of the start (${worst.toExponential(1)} J)`,
    wild.cuts.length > 50 && worst < 1e-3,
    worst
  );
}
{
  // two carts that know nothing of each other: x₂ at every round of x₁ goes as x″ + x = 2 cos(ω₂T₁) x′
  const c1 = part("cart", { M: 1, m: 0, b: 0 }),
    s1 = part("spring", { k: 9, s: 0, d: 0, c: 0 }, c1.id),
    c2 = part("cart", { M: 1, m: 0, b: 0 }),
    s2 = part("spring", { k: 4.7, s: 0, d: 0, c: 0 }, c2.id),
    m = machine([c1, s1, c2, s2]),
    i = m.at(c1),
    j = m.at(c2),
    q = [];
  q[i] = 1;
  q[j] = 0.7;
  const r = go(m, q, [0, 0], 60, { i, at: 0 }),
    T1 = (2 * Math.PI) / 3,
    x = r.cuts.map((c) => c[1][j]),
    k = 2 * Math.cos(Math.sqrt(4.7) * T1);
  let worst = 0;
  for (let n = 1; n < x.length - 1; n++)
    worst = Math.max(worst, Math.abs(x[n + 1] + x[n - 1] - k * x[n]));
  for (let n = 1; n < x.length; n++)
    worst = Math.max(worst, Math.abs(r.cuts[n][0] - r.cuts[n - 1][0] - T1));
  is(
    `a cut in every round, at the moment it passes (${worst.toExponential(1)})`,
    x.length === 28 && worst < 1e-8,
    [x.length, worst]
  );
}
console.log(`${good} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
