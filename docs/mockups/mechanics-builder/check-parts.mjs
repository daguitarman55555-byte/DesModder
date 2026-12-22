// Parts that conduct by a law of their own, each in a loop with a battery and 100 Ω: does current
// flow the way it should, and is it the same all the way round?
//   node docs/mockups/mechanics-builder/check-parts.mjs
import { createRequire } from "module";
const need = createRequire(import.meta.url),
  Circuit = need("./circuit-core.js");
globalThis.Maker = need("./maker.js");
// named in optics-parts.js, solved here
for (const t of ["laserd", "photodiode"])
  Circuit.PARTS[t] ??= {
    pins: [
      [-2, 0],
      [2, 0],
    ],
    props: {},
  };
let ok = 0,
  bad = 0;
const is = (name, right, ...seen) => {
  if (right) ok++;
  else {
    bad++;
    console.log("BAD", name, ...seen);
  }
};
/** [current through the part, voltage across it] */
function loop(type, props, eps) {
  const own = Object.entries(Circuit.PARTS[type]?.props ?? {}),
    all = { ...Object.fromEntries(own.map(([k, p]) => [k, p.def])), ...props },
    B = new Circuit.Board(
      [
        { id: "b", type: "battery", props: { eps, r: 0.01 } },
        { id: "r", type: "resistor", props: { R: 100 } },
        { id: "x", type, props: all },
        { id: "g", type: "ground", props: {} },
      ],
      [
        [
          ["b", 0],
          ["r", 0],
        ],
        [
          ["r", 1],
          ["x", 0],
        ],
        [
          ["x", 1],
          ["g", 0],
        ],
        [
          ["b", 1],
          ["g", 0],
        ],
      ],
      { sun: 0, light: () => 0, touched: () => false }
    );
  for (let i = 0; i < 200; i++) B.step(1 / 2880);
  const [, r, x] = B.comps,
    i = B.current(x),
    v = B.v(x);
  is(
    `${type} at ${eps} V: one current all round`,
    Math.abs(i - B.current(r)) < 1e-6 * (1e-3 + Math.abs(i)),
    i,
    B.current(r)
  );
  is(
    `${type} at ${eps} V: Kirchhoff's loop`,
    Math.abs(eps - v - 100.01 * i) < 1e-4,
    eps,
    v,
    i
  );
  return [i, v];
}
for (const [type, props, low, high] of [
  ["diode", {}, 0.4, 0.9],
  ["led", { nm: 630 }, 1.6, 2.3],
  ["led", { nm: 465 }, 2.3, 3.2],
  ["laserd", { nm: 650, I: 0.03, r: 5 }, 1.5, 2.6],
  ["solar", { cells: 1 }, 0.2, 2],
  ["photodiode", { area: 1, cells: 1, r: 0.5 }, 0.2, 2],
]) {
  const [i, v] = loop(type, props, 5);
  is(
    `${type} conducts, at the voltage of its kind`,
    i > 0.01 && v > low && v < high,
    i,
    v
  );
  is(`${type} blocks the other way`, Math.abs(loop(type, props, -2)[0]) < 1e-4);
}
for (const says of [
  "i = 0.02*tanh(v/0.5)",
  "i = 1e-3*(v/12)*abs(v/12)^24",
  "0 0\n0.6 0.001\n0.7 0.02\n1 0.6",
])
  for (const eps of [0.3, 5, 20, -4]) {
    const [i, v] = loop("law", { says }, eps),
      want = Maker.lawOf(says)(v, 0);
    is(`${says} at ${eps} V`, Math.abs(i - want) < 1e-6, i, want);
  }
console.log(ok, "right,", bad, "wrong");
process.exit(bad ? 1 : 0);
