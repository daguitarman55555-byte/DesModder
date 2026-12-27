// Substances of phases-core.js against measured values that the table does not hold.
//   node docs/mockups/mechanics-builder/check-phases.mjs
import { createRequire } from "module";
const C = createRequire(import.meta.url)("./phases-core.js");
let ok = 0,
  bad = 0;
const is = (name, seen, answer, within) => {
  const off = Math.abs(seen - answer) / (Math.abs(answer) || 1),
    right = off <= within;
  right ? ok++ : bad++;
  console.log(
    right ? "ok " : "BAD",
    `${name}: ${+seen.toPrecision(5)}, measured ${answer}`
  );
};
// Pressures at the triple point. The vapour is taken as an ideal gas with one heat capacity: that is
// worth some 5 %, and more for hydrogen, whose molecules stop turning in the cold.
for (const [k, P, w] of [["water", 611.66, 0.06], ["nitrogen", 12520, 0.08], ["argon", 68890, 0.04], ["oxygen", 146, 0.15], ["ammonia", 6060, 0.06], ["chlorine", 1390, 0.1], ["bromine", 5800, 0.1], ["iodine", 12100, 0.1], ["hydrogen", 7040, 0.31], ["methane", 11700, 0.08], ["neon", 43370, 0.06], ["xenon", 81700, 0.05]]) is(`${k}: triple point, Pa`, C.S[k].Pt, P, w); // prettier-ignore
const Tb = (k, P) => C.at(k, P).Tb;
is("water boils on Everest (33.7 kPa), K", Tb("water", 33700), 344.8, 0.003);
is("water boils at 2 atm, K", Tb("water", 202650), 393.6, 0.004);
is("dry ice at 1 atm, K", Tb("co2", 101325), 194.7, 0.01);
is("dry ice at 1 atm has no liquid", +C.at("co2", 101325).dry, 1, 0);
is("SF6 goes straight to gas, K", Tb("sf6", 101325), 209.3, 0.01);
is("ice at −20 °C, vapour, Pa", C.vapour("water", 253.15), 103.2, 0.08);
is("water at 20 °C, vapour, Pa", C.vapour("water", 293.15), 2339, 0.05);
is("mercury at 25 °C, vapour, Pa", C.vapour("mercury", 298.15), 0.246, 0.2);
// what falls apart when
const hot = (k, i, want) => {
  let lo = 500,
    hi = 5e4;
  for (let n = 0; n < 60; n++) {
    const T = (lo + hi) / 2;
    if (C.apart(C.S[k], T, 101325)[i] < want) lo = T;
    else hi = T;
  }
  return lo;
};
is("half of the hydrogen is atoms, K", hot("hydrogen", 0, 0.5), 3800, 0.12);
is("half of the nitrogen is atoms, K", hot("nitrogen", 0, 0.5), 6800, 0.15);
is("half of the argon is ions, K", hot("argon", 1, 0.5), 15000, 0.12);
// there and back again, through every phase
let worst = 0,
  falls = 0;
for (const k in C.S)
  for (const P of [10, 2000, 101325, 1e6]) {
    let was = -1;
    const top = C.energy(k, 30000, P);
    for (let i = 0; i <= 400; i++) {
      const h = top * (i / 400) ** 3,
        s = C.state(k, h, P);
      if (s.T < was - 1e-9) falls++;
      was = s.T;
      if (Math.abs(s.s + s.l + s.g - 1) > 1e-9) falls++;
    }
    for (const T of [40, 250, 700, 5000, 20000]) {
      const A = C.at(k, P);
      if (Math.abs(T - A.Tb) < 1 || Math.abs(T - A.Tm) < 1) continue;
      worst = Math.max(
        worst,
        Math.abs(C.state(k, C.energy(k, T, P), P).T / T - 1)
      );
    }
  }
is("more heat is never colder, and the shares add up", falls, 0, 0);
is("energy and temperature agree, worst", worst, 0, Infinity);
if (worst > 0.004) {
  bad++;
  console.log("BAD", worst);
}
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
