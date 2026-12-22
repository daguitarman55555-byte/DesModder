// Checks the table of materials against laws that tie its columns together.
//   node docs/mockups/mechanics-builder/check-stuff.mjs
import fs from "fs";
import vm from "vm";
const box = {};
vm.createContext(box);
vm.runInContext(
  fs.readFileSync(new URL("engine.js", import.meta.url), "utf8") +
    ";this.M=MechEngine",
  box
);
const { Matter, Atoms } = box.M,
  L = Matter.MATERIALS;
// known to differ, and why
const WHY = {
  graphite: "sold with a fifth of it pores",
  wc: "with cobalt between its grains",
  castiron: "with flakes of light graphite",
  NH3: "a polar molecule passes its spin energy on less easily",
};
let bad = 0;
const say = (ok, t) => {
  const why = !ok && WHY[t.split(":")[0]];
  if (why) return process.argv.includes("-v") && console.log("  ", t, "—", why);
  if (!ok) bad++;
  if (!ok || process.argv.includes("-v")) console.log(ok ? "  " : "✗ ", t);
};
// 1. density from the cell
for (const [k, c] of Object.entries(Atoms.CELLS)) {
  const d = Atoms.cellDensity(c, k === "ice" ? 2 : 0),
    off = d / L[k].rho - 1,
    room = L[k].kind === "alloy" || L[k].grp === "Magnets" ? 0.06 : 0.025;
  say(
    Math.abs(off) < room,
    `${k}: cell ${d.toFixed(0)}, table ${L[k].rho} (${(100 * off).toFixed(1)} %), ${c.atoms.length} atoms, closest ${Atoms.closest(c).toFixed(2)} Å`
  );
  say(Atoms.closest(c) > 1.1, `${k}: two atoms too close, ${Atoms.closest(c)}`);
}
for (const [k, a] of Object.entries(L)) {
  const c = Atoms.CELLS[k];
  // 2. Dulong and Petit: about 3R per mole of atoms
  if (a.kind === "metal" && c && k !== "Be") {
    const C = (a.c * Atoms.WEIGHT[c.atoms[0].el]) / 1000;
    say(
      C > 21 && C < 31,
      `${k}: heat capacity ${C.toFixed(1)} J/(mol·K), 24.9`
    );
  }
  // 3. Wiedemann and Franz: k ρ / T ≈ 2.44e-8
  if (a.kind === "metal") {
    const W = (a.k * a.re) / 293.15;
    say(
      W > 1.9e-8 && W < 4.4e-8,
      `${k}: Lorenz number ${W.toExponential(2)}, 2.44e-8`
    );
  }
  // 4. gases: molar mass, heat capacity from γ, conduction from viscosity (Eucken)
  if (a.kind === "gas") {
    if (k !== "air") {
      const M = /^\[[A-Z][a-z]\]$/.test(Atoms.SMILES[k])
        ? Atoms.WEIGHT[Atoms.SMILES[k].slice(1, -1)]
        : Atoms.molarMass(Atoms.SMILES[k]);
      say(
        Math.abs(M / a.Mw - 1) < 0.002,
        `${k}: ${M.toFixed(3)} g/mol, table ${a.Mw}`
      );
    }
    const cp = ((a.gam / (a.gam - 1)) * 8.314462618) / (a.Mw / 1000);
    say(
      Math.abs(cp / a.c - 1) < 0.08,
      `${k}: c_p from γ ${cp.toFixed(0)}, table ${a.c}`
    );
    const e = (a.k * a.Mw) / 1000 / (a.eta * 8.314462618),
      eu = 2.5 * 1.5 + 1.32 * ((a.c * a.Mw) / 1000 / 8.314462618 - 2.5);
    say(
      Math.abs(e / eu - 1) < 0.16,
      `${k}: conduction ${e.toFixed(2)} R η/M, Eucken ${eu.toFixed(2)}`
    );
  }
  if (!a.grp) say(false, `${k}: no group`);
  for (const f of ["rho", "E", "re", "k", "c", "Tm"])
    if (!(a[f] > 0)) say(false, `${k}: ${f} is ${a[f]}`);
  if (!c && !Atoms.LIKE[k] && !Atoms.GLASSY.has(k) && !Atoms.SMILES[k])
    say(true, `${k}: no picture of its atoms`);
}
// 5. molecules fold to their measured angles
const deg = (s, i, a, b) => {
  const v = [a, b].map((j) =>
      s.atoms[j].at.map((x, d) => x - s.atoms[i].at[d])
    ),
    n = v.map((p) => Math.hypot(...p));
  return (
    (Math.acos(v[0].reduce((t, x, d) => t + x * v[1][d], 0) / n[0] / n[1]) *
      180) /
    Math.PI
  );
};
for (const [t, i, a, b, want] of [
  ["O", 0, 1, 2, 104.5],
  ["N", 0, 1, 2, 106.7],
  ["C", 0, 1, 2, 109.5],
  ["O=C=O", 1, 0, 2, 180],
  ["CC(=O)C", 1, 0, 3, 117],
  ["c1ccccc1", 1, 0, 2, 120],
  ["CCC", 1, 0, 2, 112],
]) {
  const got = deg(Atoms.fold(t), i, a, b);
  say(
    Math.abs(got - want) < 6.5,
    `${t}: angle ${got.toFixed(1)}°, measured ${want}°`
  );
}
console.log(`${Object.keys(L).length} materials, ${bad} wrong`);
process.exitCode = bad ? 1 : 0;
