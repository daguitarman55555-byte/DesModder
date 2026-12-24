// node check-molecules.mjs [folder of another molecules.js] — bonds of fixed length, in every example and in hard moments
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url)),
  from = process.argv[2] ? process.argv[2] + "/" : here;
let good = 0,
  bad = 0;
const ok = (what, yes, saw = "") => {
  yes ? good++ : bad++;
  console.log(yes ? "right" : "WRONG", what, saw);
};
let now = 0;
const c = vm.createContext({
  performance: { now: () => now },
  structuredClone,
  console,
  document: { createElement: () => ({ getContext: () => ({}) }) },
  Path2D: class {},
  ImageData: class {},
});
c.window = c;
c.gauss = () =>
  Math.sqrt(-2 * Math.log(1 - c.dice())) * Math.cos(2 * Math.PI * c.dice());
for (const f of ["core.js", "molecules.js"])
  vm.runInContext(fs.readFileSync(from + f, "utf8"), c, { filename: f });
let seed = 7;
c.dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
vm.runInContext("Math.random = dice", c);
const M = c.SB.molecules,
  finite = () =>
    M.a.every((p) => [p.x, p.y, p.vx, p.vy].every(Number.isFinite)),
  worst = () =>
    Math.max(
      0,
      ...M.mols.flatMap((m) =>
        m.cons.map(([i, j, d]) =>
          Math.abs(Math.hypot(M.a[i].x - M.a[j].x, M.a[i].y - M.a[j].y) / d - 1)
        )
      )
    );
// the examples with bonds that need nothing from the page: each must be there and be run
const WANT = new Set([
  "Salt dissolves in a water droplet (thermostat at 300 K)",
  "A piston squeezes a gas",
  "A chain on a sticky surface",
]);
M.clear();
const usual = { ...M.o };
// ---------------------------------------------------------------- every example with bonds
for (const [name, f] of M.presets) {
  M.clear();
  try {
    M.runPreset ? M.runPreset(f) : f.call(M);
  } catch {
    continue; // its molecules come with catalog.js, which needs the page
  }
  if (!M.mols.some((m) => m.cons.length)) continue;
  WANT.delete(name);
  let least = 1;
  for (let i = 0; i < 60; i++) {
    M.step(1 / 60);
    least = Math.min(least, M.fine ?? 1);
  }
  ok(
    `${name}: ${M.a.length} atoms`,
    finite() && worst() < 1e-6 && !M.stuck,
    `bonds off by ${worst().toExponential(1)}, smallest step ${least}, ${M.t.toFixed(2)} ps`
  );
}
ok("every one of these examples was run", !WANT.size, [...WANT].join(", "));
// ---------------------------------------------------------------- a bond that turns a right angle in one step
const pair = (spin) => {
  M.clear();
  Object.assign(M.o, usual);
  for (const k of ["thermo", "implicit", "ramp"]) M.o[k] = false;
  M.fine = 1;
  M.place("N2", 0, 0, 0, 0);
  const [a, b] = M.a,
    d = M.mols[0].cons[0][2];
  Object.assign(a, { x: 0, y: 0, vx: 0, vy: 0 });
  Object.assign(b, { x: d, y: 0, vx: 0, vy: 0 });
  a.vy = -spin / 2;
  b.vy = spin / 2;
  M.E0 = null;
  return d;
};
for (const turn of [0.3, 1.5, 6, 40]) {
  const d = pair(0);
  const v = (turn * d) / 0.002; // turned by so many radians a usual step
  pair(v);
  const w0 = v;
  for (let i = 0; i < 40; i++) M.step(1 / 60);
  const [a, b] = M.a,
    w = finite() ? Math.hypot(a.vx - b.vx, a.vy - b.vy) : NaN;
  ok(
    `a molecule that turns ${turn} rad a step`,
    finite() && worst() < 1e-6 && Math.abs(w / w0 - 1) < 0.02,
    `speed ${(w / w0).toFixed(5)} of the first, step ${M.fine}, ${M.t.toFixed(4)} ps`
  );
}
// ---------------------------------------------------------------- the function itself
{
  const d = pair(0),
    [a, b] = M.a;
  Object.assign(b, { x: 0, y: 1.1 * d });
  const said = M.shake([
    [0, 0],
    [d, 0],
  ]);
  ok("a right angle is refused, not divided by", said === false && finite());
}
console.log(`${good} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
