// The formulas behind the sounds against known answers.   node docs/mockups/check-acoustics.mjs
import { createRequire } from "node:module";
const A = createRequire(import.meta.url)("./acoustics-core.js");
let right = 0,
  wrong = 0;
const is = (what, got, want, tol) => {
  const ok = Math.abs(got - want) <= tol * Math.abs(want || 1);
  ok ? right++ : wrong++;
  console.log(ok ? "ok " : "BAD", what, +got.toPrecision(5), "answer", want);
};
const steel = A.stuff("steel"),
  glass = A.stuff("glass"),
  rubber = A.stuff("rubber");
// A free steel bar 1 m long and 1 cm thick: f1 = 3.5608·(d/4)·√(E/ρ)/L² = 44.9 Hz
is("lowest tone of a steel bar", A.tones(steel, { long: 1, thick: 0.01 })[0], 44.93, 2e-3); // prettier-ignore
is("its second over its first", A.tones(steel, { long: 1, thick: 0.01 })[1] / A.tones(steel, { long: 1, thick: 0.01 })[0], 2.7565, 1e-3); // prettier-ignore
// Lamb: the lowest tone of a sphere is a twist, ωa/c_t = 2.501. Steel 1 cm across: c_t = 3142 m/s
is("lowest tone of a 1 cm steel ball", A.tones(steel, { a: 0.005 })[0], 250120, 5e-3); // prettier-ignore
is("twice as big rings an octave lower", A.tones(glass, { a: 0.1 })[0] / A.tones(glass, { a: 0.2 })[0], 2, 1e-12); // prettier-ignore
// Hertz: a steel ball of 1 cm on a steel plate at 1 m/s, against m ẍ = −(4/3)E*√R x^1.5 step by step
{
  const m = (4 / 3) * Math.PI * 0.005 ** 3 * 7850,
    t = (v) => A.touching(steel, steel, m, 0.005, v),
    K = ((4 / 3) * Math.sqrt(0.005) * steel.E) / (2 * (1 - steel.nu ** 2));
  let x = 0,
    u = 1,
    T = 0;
  for (const h = 1e-9; T === 0 || x > 0; T += h) {
    u -= (h * K * Math.max(0, x) ** 1.5) / m;
    x += h * u;
  }
  is(
    "contact time of a steel ball, µs",
    t(1) * 1e6,
    +(T * 1e6).toFixed(3),
    2e-3
  );
  is("32 times faster halves it", t(1) / t(32), 2, 1e-9);
  is("rubber touches much longer", +(A.touching(rubber, steel, m, 0.005, 1) > 20 * t(1)), 1, 0); // prettier-ignore
}
// the spectrum of a half sine against its integral
for (const [f, tau] of [
  [100, 1e-3],
  [500, 1e-3],
  [900, 1e-3],
  [2600, 1e-3],
]) {
  let c = 0,
    s = 0,
    n = 20000;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * tau,
      F = Math.sin((Math.PI * t) / tau);
    c += (F * Math.cos(2 * Math.PI * f * t) * tau) / n;
    s += (F * Math.sin(2 * Math.PI * f * t) * tau) / n;
  }
  is(`a push of 1 ms wakes ${f} Hz`, A.woken(f, tau), Math.hypot(c, s) / ((2 * tau) / Math.PI), 1e-5); // prettier-ignore
}
{
  const top = (v) =>
    A.hit({ one: glass, other: glass, mass: 1, v, a: 0.05 }).thump.f;
  is("a harder hit is brighter, as v^⅕", top(32) / top(1), 2, 1e-9);
}
is("speed of sound at 20 °C", A.speed(293.15), 343.2, 1e-3);
const ear = { x: 0, y: 0, far: 10, half: 10 };
{
  const still = A.path({ x: 0, y: 0 }, ear);
  is("ten metres come late by, s", still.late, 0.02914, 1e-3);
  is("gain straight ahead", still.gain, 1, 1e-12);
  is("three times as far, a third", A.path({ x: 10 * Math.sqrt(8), y: 0 }, ear).gain, 1 / 3, 1e-9); // prettier-ignore
  // far to the side, going away at a tenth of the speed of sound
  is("Doppler, going away", A.path({ x: 1e6, y: 0, vx: 34.32 }, ear).shift, 1 / 1.1, 1e-3); // prettier-ignore
  is("Doppler, coming", A.path({ x: 1e6, y: 0, vx: -34.32 }, ear).shift, 1 / 0.9, 1e-3); // prettier-ignore
  is("no air, no sound", A.path({ x: 0, y: 0 }, ear, { P: 0 }).gain, 0, 0);
  is("a tenth of the air", A.path({ x: 0, y: 0 }, ear, { P: 10132.5 }).gain, 0.1, 1e-9); // prettier-ignore
}
{
  // mass law: 10 mm of steel, 78.5 kg/m² at 500 Hz: 20·log(π f m/ρc) = 49.5 dB
  const d = A.path({ x: 0, y: 0, wall: { m2: 78.5, air: 1 } }, ear);
  is("10 mm of steel at 500 Hz, dB", -20 * Math.log10(A.through(500, d.dull)), 49.5, 5e-3); // prettier-ignore
}
is("four cylinders at 3000 turns a minute, Hz", A.firing(100 * Math.PI, 4), 100, 1e-12); // prettier-ignore
is("12 teeth and 8 magnets jerk 24 times a turn", A.motor(2 * Math.PI, 4, 12).cogs, 24, 1e-12); // prettier-ignore
is("wire of 2 mm in wind of 10 m/s sings, Hz", A.wind(10, 0.002).f, 1000, 1e-12); // prettier-ignore
console.log(`${right} right, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
