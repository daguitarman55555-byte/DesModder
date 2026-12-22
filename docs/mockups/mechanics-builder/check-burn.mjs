/* Holds burn.js to measured and published values: node check-burn.mjs */
import { createRequire } from "node:module";
const B = createRequire(import.meta.url)("./burn.js");
let bad = 0;
const near = (t, x, y, tol) => {
  const ok = Math.abs(x - y) <= tol * Math.abs(y);
  if (!ok) bad++;
  console.log(ok ? "ok " : "BAD", t, x.toPrecision(5), "expected", y);
};
// entropies at 298 K and 1 bar, J/(mol K); H(2000) − H(298), kJ/mol (JANAF)
for (const [k, S, h] of [
  ["H2", 130.68, 52.95],
  ["O2", 205.15, 59.18],
  ["N2", 191.61, 56.14],
  ["H2O", 188.83, 72.79],
  ["CO2", 213.79, 91.44],
  ["CO", 197.66, 56.74],
  ["OH", 183.7, 53.76],
  ["NO", 210.76, 57.86],
  ["O", 161.06, 35.71],
]) {
  near(`${k} entropy`, B.heat(B.SPEC[k], 298.15)[1], S, 0.004);
  near(
    `${k} heat to 2000 K`,
    (B.enthalpy(B.SPEC[k], 2000) - B.enthalpy(B.SPEC[k], 298.15)) / 1000,
    h,
    0.016
  );
}
const air = 3.76;
// Chapman–Jouguet speed (m/s) and pressure (atm); shut in, temperature (K) and pressure (atm): Caltech's tables, NASA CEA
for (const [t, mix, D, P, T, Pv] of [
  ["H2 + O2", { H2: 2, O2: 1 }, 2841, 18.8, 3508, 9.6],
  ["H2 + air", { H2: 2, O2: 1, N2: air }, 1971, 15.6, 2755, 8.1],
  ["CH4 + O2", { CH4: 1, O2: 2 }, 2391, 29.3, 3580, 14.8],
  ["CH4 + air", { CH4: 1, O2: 2, N2: 2 * air }, 1802, 17.2, 2590, 8.9],
  ["C3H8 + air", { C3H8: 1, O2: 5, N2: 5 * air }, 1800, 18.3, 2632, 9.4],
  ["C2H2 + O2", { C2H2: 1, O2: 2.5 }, 2425, 33.8, 0, 17.0],
]) {
  const t0 = performance.now(),
    r = B.burn(mix),
    ms = performance.now() - t0;
  near(`${t} detonation speed`, r.cj.D, D, 0.01);
  near(`${t} detonation pressure`, r.cj.P / B.PATM, P, 0.03);
  // for acetylene the published temperature at hand is the detonation's
  if (T) near(`${t} shut-in temperature`, r.cv.T, T, 0.015);
  else near(`${t} detonation temperature`, r.cj.T, 4214, 0.015);
  near(`${t} shut-in pressure`, r.cv.P / B.PATM, Pv, 0.03);
  console.log(
    `    ${ms.toFixed(0)} ms, heat ${(r.heat / 1e6).toFixed(2)} MJ/kg, gamma ${r.gb.toFixed(3)}`
  );
}
// a point explosion: r = 1.033 (E t²/ρ)^(1/5) for γ = 1.4 (Sedov, Taylor)
{
  const E = 1e6,
    a = 0.02,
    V = (4 / 3) * Math.PI * a ** 3,
    b = new B.Blast({ a, rho: 1.184, P: (E * 0.4) / V, gam: 1.4 });
  const e0 = b.energy();
  while (b.front < 0.5) b.step(1);
  near(
    "point explosion's front",
    b.front,
    1.033 * ((E * b.t ** 2) / 1.184) ** 0.2,
    0.05
  );
  near("its energy kept", b.energy(), e0, 0.002);
}
// the peak of a weak pulse is blunted by the net (a net four times finer gives 6 to 20 % more);
// the push it gives, pressure times time, is not (0.5 %)
{
  const r = B.burn({ H2: 2, O2: 1 }),
    t0 = performance.now();
  for (const [t, o] of [
    ["flame 10.5 m/s", { flame: 10.5 }],
    ["detonation", { D: r.cj.D }],
  ]) {
    const b = new B.Blast({
        a: 0.15,
        rho: r.rho,
        P: r.P,
        gam: r.gam,
        q: r.q,
        gb: r.gb,
        ...o,
      }),
      e0 = b.energy();
    let k = 0,
      best = 0,
      inside = 0;
    while (b.front < 6 && k < 40000) {
      b.step(1);
      k++;
      inside = Math.max(inside, b.p[4]);
      best = Math.max(best, b.at(1)[0]);
    }
    near(`${t}: energy kept`, b.energy(), e0, 0.01);
    console.log(
      `    ${k} steps, ${(performance.now() - t0).toFixed(0)} ms, ${(best / 1000).toFixed(1)} kPa at 1 m, inside ${(inside / B.PATM).toFixed(1)} atm, t ${(b.t * 1000).toFixed(1)} ms`
    );
  }
}
process.exitCode = bad ? 1 : 0;
