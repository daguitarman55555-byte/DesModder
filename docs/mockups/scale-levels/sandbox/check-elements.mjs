/* Checks elements.js against itself and against measured bonds: node check-elements.mjs */
import { createRequire } from "node:module";
const need = createRequire(import.meta.url),
  E = need("./elements.js"),
  Z = Object.fromEntries(E.T.map((e, i) => [e.k, i + 1]));
let bad = 0;
const say = (ok, t) => {
  if (!ok) bad++;
  console.log(ok ? "ok " : "BAD", t);
};
say(E.T.length === 103, `${E.T.length} elements`);
// Mulliken: (I + A)/2 follows Pauling's scale, 0.336(χM − 0.615) with χM in eV
const off = E.T.map((e) =>
  e.en ? [e.k, 0.374 * ((e.ie + e.ea) / 2) + 0.17 - e.en] : [e.k, 0]
);
const far = off
  .filter(([, d]) => Math.abs(d) > 0.75)
  .map(([k, d]) => `${k} ${d.toFixed(2)}`);
console.log("    far from Mulliken's scale:", far.join(", ") || "none");
for (const e of E.T)
  if (e.melt && e.boil && e.melt >= e.boil)
    say(false, `${e.k} boils before it melts`);
// measured single bonds: length in Å, strength in kJ/mol
const M = [
  ["H", "F", 0.917, 570],
  ["H", "Cl", 1.275, 431],
  ["H", "Br", 1.414, 366],
  ["H", "I", 1.609, 298],
  ["C", "H", 1.09, 413],
  ["N", "H", 1.01, 391],
  ["O", "H", 0.96, 463],
  ["S", "H", 1.34, 366],
  ["Si", "H", 1.48, 323],
  ["P", "H", 1.42, 322],
  ["C", "N", 1.47, 305],
  ["C", "O", 1.43, 358],
  ["C", "F", 1.35, 485],
  ["C", "Cl", 1.77, 339],
  ["C", "Br", 1.94, 285],
  ["C", "I", 2.14, 213],
  ["C", "S", 1.82, 272],
  ["C", "Si", 1.87, 318],
  ["N", "F", 1.36, 283],
  ["N", "Cl", 1.75, 192],
  ["O", "F", 1.41, 190],
  ["O", "Cl", 1.7, 206],
  ["Si", "Cl", 2.02, 381],
  ["Si", "Br", 2.21, 310],
  ["P", "Cl", 2.04, 326],
  ["P", "Br", 2.22, 264],
  ["S", "Cl", 2.01, 255],
  ["Cl", "F", 1.63, 251],
  ["Br", "Cl", 2.14, 216],
  ["I", "Cl", 2.32, 208],
  ["Ge", "Cl", 2.1, 349],
  ["B", "Cl", 1.74, 456],
  ["As", "Cl", 2.16, 322],
];
let dl = 0,
  de = 0,
  wl = [0],
  we = [0];
for (const [a, b, l, e] of M) {
  const p = E.pair(Z[a], Z[b]),
    x = Math.abs(p.length - l) / l,
    y = p.energy ? Math.abs(p.energy - e) / e : 0;
  dl += x / M.length;
  de += y / M.length;
  if (x > wl[0]) wl = [x, a + b];
  if (y > we[0]) we = [y, a + b];
}
const pc = (x) => `${(100 * x).toFixed(1)} %`;
say(
  dl < 0.04,
  `lengths: ${M.length} bonds, off by ${pc(dl)} on average, ${pc(wl[0])} at worst (${wl[1]})`
);
say(
  de < 0.12,
  `strengths: off by ${pc(de)} on average, ${pc(we[0])} at worst (${we[1]})`
);
const kinds = {
  NaCl: "ionic",
  MgO: "ionic",
  CsF: "ionic",
  KBr: "ionic",
  LiF: "ionic",
  AlO: "ionic",
  FeO: "ionic",
  CuZn: "metallic",
  NiTi: "metallic",
  FeCr: "metallic",
  CH: "covalent",
  NCl: "covalent",
  HO: "polar covalent",
  BF: "polar covalent",
  CO: "polar covalent",
  SiC: "polar covalent",
  HCl: "polar covalent",
  GaAs: "covalent",
  CuO: "polar covalent",
};
for (const [k, v] of Object.entries(kinds)) {
  const [a, b] = k.match(/[A-Z][a-z]?/g),
    g = E.pair(Z[a], Z[b]).kind;
  say(g === v, `${k}: ${g}`);
}
const F = {
  "Al O": "Al2O3",
  "Fe O": "Fe2O3 FeO",
  "Na Cl": "NaCl",
  "Ca F": "CaF2",
  "Mg N": "Mg3N2",
  "Ti O": "TiO2 Ti2O3 TiO",
  "H O": "H2O",
  "C O": "CO2 CO",
  "P Cl": "PCl5 PCl3",
  "Si C": "SiC",
  "U F": "UF6 UF4",
  "Xe F": "XeF2 XeF4 XeF6",
};
for (const [k, v] of Object.entries(F)) {
  const [a, b] = k.split(" "),
    n = (x) => (x > 1 ? x : ""),
    g = E.compounds(Z[a], Z[b])
      .map((c) => a + n(c.of[0]) + b + n(c.of[1]))
      .join(" ");
  say(g === v, `${k}: ${g}`);
}
process.exitCode = bad ? 1 : 0;
