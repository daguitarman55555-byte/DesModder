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
// Rayleigh and Ritz against what is known exactly
const ks = (form, nu) => A.ritz(form, nu).modes.map((m) => m.k);
{
  // Lamb's sphere: twists at the roots 2.5011, 3.8647; the first squash at 2.640 for ν = 1/4
  const k = ks({ kind: "ball", size: [1, 1, 1] }, 0.25);
  is("a ball's lowest twist, ωa/c_t", k[0], 2.5011, 1e-4);
  is("a ball's lowest squash", k[1], 2.64, 1e-3);
  is(
    "its next twist",
    k.find((x) => x > 3.8),
    3.8647,
    1e-3
  );
  // a free square plate, a²ω√(ρh/D) = 13.47, 19.60, 24.27 (Leissa): 1 : 40 thick
  const t = 0.05,
    p = ks({ kind: "block", size: [1, 1, t / 2] }, 0.3),
    D = Math.sqrt((2 * 1.3 * t * t) / 12 / (1 - 0.09));
  [13.47, 19.6, 24.27].forEach((x, i) => is(`a square plate's tone ${i + 1}`, (4 * p[i]) / D, x, 0.012)); // prettier-ignore
  // stretching a thin bar: ωL/c_t = π√(2(1+ν))·(half its length over it)
  const r = ks({ kind: "rod", size: [0.1, 0.1, 1] }, 0.3);
  is("a rod's lowest stretch", r.find((x) => x > 2.4), (Math.PI / 2) * Math.sqrt(2.6), 5e-3); // prettier-ignore
  // Euler's bar: 3.5608·(d/4)·√(E/ρ)/L², 1 m long and 1 cm thick
  is("lowest tone of a steel bar, Hz", A.body({ kind: "rod", size: [0.005, 0.005, 0.5] }, steel)[0].f, 44.93, 3e-3); // prettier-ignore
  // a thin shell squashes at a lower tone than a full ball
  is("hollow rings lower", +(ks({ kind: "ball", size: [1, 1, 1], hollow: 0.9 }, 0.3)[0] < 1.5), 1, 0); // prettier-ignore
}
is("twice as big rings an octave lower", A.body({ kind: "ball", size: [0.1, 0.1, 0.1] }, glass)[1].f / A.body({ kind: "ball", size: [0.2, 0.2, 0.2] }, glass)[1].f, 2, 1e-12); // prettier-ignore
is("hot steel rings lower", +(A.stuff({ name: "s", kind: "alloy", rho: 7850, E: 200, nu: 0.3, Tm: 1700 }, "steel", 900).E < 0.9 * steel.E), 1, 0); // prettier-ignore
is("Minnaert: a bubble of 1 mm, Hz", A.bubble(1e-3).f, Math.sqrt((4.2 * 101325 + 6.4 * 72.75) / 998.2) / (2 * Math.PI * 1e-3), 1e-9); // prettier-ignore
// Phillips, Agarwal and Jordan 2018: a bubble 0.71 mm wide was heard at 8.66 kHz; they are off by up to 10 %
is("the bubble of a dripping tap, Hz", A.bubble(0.355e-3).f, 8660, 0.1);
{
  const L = (T, P) => A.liquid(null, "pure", T, P),
    honey = A.liquid({ rho: 1420, eta: 10 }, "honey"),
    stone = { d: 0.06, v: 3, M: 0.3, grain: 2e-3 };
  is("half the pressure, √½ of the tone", A.bubble(0.01, L(293.15, 50662.5)).f / A.bubble(0.01).f, Math.SQRT1_2, 1e-3); // prettier-ignore
  is("a bubble in honey is dead at once", +(A.bubble(1e-3, honey).d > 10 * A.bubble(1e-3).d), 1, 0); // prettier-ignore
  is("a clean ball needs 7 m/s to take air into water", A.entry({ d: 0.02, v: 1, M: 0.03 }).least, 7.26, 1e-3); // prettier-ignore
  is("warm water is thinner: it needs more", +(A.entry({ d: 0.02, v: 1, M: 0.03 }, L(333.15)).least > 13), 1, 0); // prettier-ignore
  is("one that water runs off needs less, m/s", A.entry({ d: 0.02, v: 1, M: 0.03, angle: 110 }).least, 3.43, 0.01); // prettier-ignore
  // a steel rod 10 mm thick, 21.5 g (arXiv 2602.22761): the first sets our constant, the others test it
  const rod = (v) => A.entry({ d: 0.01, v, M: 0.0215, angle: 180 });
  is("the hole behind a rod at 2.5 m/s, Hz", A.bubble(rod(2.506).r).f, 360, 0.05); // prettier-ignore
  is("and at 3 m/s, Hz", A.bubble(rod(3.007).r).f, 312, 0.12);
  is("it closes after, s", rod(2.6).shuts, 0.0546, 0.16);
  const heavy = A.entry({ d: 0.16, v: 3, M: 5, grain: 2e-3 });
  is("a bigger stone sounds lower", +(A.bubble(heavy.r).f < 0.6 * A.bubble(A.entry(stone).r).f), 1, 0); // prettier-ignore
  const [a, b, c] = [7, 7, 8].map((seed) => A.splash(stone, L(), 48000, seed).wave), // prettier-ignore
    top = a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  is("the same seed, the same splash", +a.every((x, i) => x === b[i]), 1, 0);
  is("another seed, another", +a.some((x, i) => x !== c[i]), 1, 0);
  is("as high as can be, and no higher", top, 1, 1e-6);
  for (const [n, liq] of [["honey", honey], ["mercury", A.liquid({ rho: 13534, eta: 1.55e-3 }, "Hg")], ["hot thin air", L(353, 2000)]]) // prettier-ignore
    is(`numbers, in ${n}`, +A.splash(stone, liq).wave.every(Number.isFinite), 1, 0); // prettier-ignore
  // deep, by Rafael's ear, but with more in it than the one boom
  const low = (w, k = Math.exp((-2 * Math.PI * 300) / 48000)) => {
    let [y, z, a, b] = [0, 0, 0, 0];
    for (const x of w) {
      y = k * y + (1 - k) * x;
      z = k * z + (1 - k) * y;
      a += z * z;
      b += x * x;
    }
    return a / b;
  };
  const big = low(A.splash({ d: 0.3, v: 3, M: 36, grain: 2e-3 }).wave);
  is("a splash is deep, and not a boom alone", +(low(a) > 0.3 && low(a) < 0.9 && big > low(a) && big < 0.95), 1, 0); // prettier-ignore
  const t = performance.now();
  for (let i = 0; i < 20; i++) A.splash({ ...stone, v: 8, seed: i });
  is("a splash is made within a picture, ms", +((performance.now() - t) / 20 < 12), 1, 0); // prettier-ignore
}
// what a thing lies on stills it, whatever it is made of (measured: metal 76 ms, glass 64 ms, wood 64 ms)
{
  const form = { kind: "block", size: [0.1, 0.005, 0.075] },
    last = (m, rest) => {
      const M = m.rho * A.volumeOf(form),
        r = A.hit({ one: m, other: steel, mass: M, v: 1, form, face: 1, spot: 1, rest }).ring[0]; // prettier-ignore
      return 6908 * r.die;
    };
  is("a steel plate that lies, ms to 60 dB", last(steel, 1), 75, 0.05);
  is("a glass one", last(glass, 1), 70, 0.08);
  is("on a thread steel outlasts wood by far, on the floor it does not", +(last(steel, 0) > 20 * last(A.stuff("wood"), 0) && last(steel, 1) < 2 * last(A.stuff("wood"), 1)), 1, 0); // prettier-ignore
  is("a steel plate on a thread rings for seconds", +(last(steel, 0) > 2000), 1, 0); // prettier-ignore
}
// how it lies changes how long it rings, never how it was struck; and a tap is the same whatever fell before
{
  const form = { kind: "block", size: [0.1, 0.005, 0.075] },
    M = steel.rho * A.volumeOf(form),
    tap = (o) => A.hit({ one: steel, other: steel, mass: M, v: 1, form, face: 1, spot: 1, ...o }); // prettier-ignore
  is("no jump in the thump as it begins to lie", tap({ rest: 1e-9 }).thump, tap({ rest: 0 }).thump, 1e-6); // prettier-ignore
  is("nor in its tones", tap({ rest: 1e-9 }).ring[0].amp, tap({ rest: 0 }).ring[0].amp, 1e-6); // prettier-ignore
  const all = (at) => ({ ring: A.ringing(form, steel, M, { J: 1, tau: 1e-4, face: 1, spot: A.spotAt(1, at) }) }), // prettier-ignore
    middle = all([0, 0, 0]),
    corner = all([1, 0, 1]);
  is("middle and corner: the same tones", +middle.ring.every((r, i) => r.f === corner.ring[i].f), 1, 0); // prettier-ignore
  is("but not as loud each", +(middle.ring.some((r, i) => Math.abs(r.p / corner.ring[i].p - 1) > 0.5)), 1, 0); // prettier-ignore
  is("both halves of a plate are alike", A.spotAt(1, [0.9, 0, -0.9]), A.spotAt(1, [-0.9, 0, 0.9]), 0); // prettier-ignore
  is("what is not known gives one steady answer", A.spotAt(1, []), 1, 0);
  is("what does not bounce lies", A.lying(2, 0), 1, 0);
  is("without weight nothing lies", A.lying(2, 0.5, 0), 0, 0);
}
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
  const tau = (v) =>
    A.hit({ one: glass, other: glass, mass: 1, v, a: 0.05 }).tau;
  is("a harder hit is shorter, as v^⅕", tau(1) / tau(32), 2, 1e-9);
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
// the generators, by the wave they make
{
  const V = createRequire(import.meta.url)("./acoustics-voices.js"),
    R = 48000,
    play = (m, secs) => {
      const v = V(R),
        [l, r, x] = [new Float32Array(128), new Float32Array(128), []];
      v.tell({ do: "room", room: 0 });
      v.tell(m);
      while (x.length < secs * R) {
        v.run(l, r);
        x.push(...l);
      }
      return x;
    },
    // how much of tone f there is, over the time after the first `from` s
    at = (x, f, from = 0.5) => {
      let a = 0,
        b = 0;
      const i0 = from * R,
        n = x.length - i0;
      for (let i = 0; i < n; i++) {
        const y = (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)) * x[i0 + i];
        a += y * Math.cos((2 * Math.PI * f * i) / R);
        b += y * Math.sin((2 * Math.PI * f * i) / R);
      }
      return Math.hypot(a, b) / n;
    },
    going = (kind, p) => ({ do: "voice", key: "a", kind, p, amp: 1 });
  for (const f of [40, 100, 180]) {
    const x = play(going("exhaust", { f, cyl: 4, load: 0.8, pipe: 2.4 }), 3),
      side = [0.62, 0.87, 1.13, 1.38].map((k) => at(x, k * f));
    is(`an engine of ${f} bangs a second has that tone`, +(at(x, f) > 5 * Math.max(...side)), 1, 0); // prettier-ignore
  }
  const g = play(going("mesh", { f: 700, z1: 20, z2: 60, load: 0.7 }), 2);
  is("teeth at 700 a second have that tone", +(at(g, 700) > 5 * Math.max(at(g, 640), at(g, 770))), 1, 0); // prettier-ignore
  // the grains of a blow: gone after 40 ms, the same for the same seed, and no tone is moved or dies otherwise
  {
    const rough = { amp: 0.18, stir: 0.8, bend: 1.8, lo: 1300, hi: 7200, die: 0.007, per: 3500, seed: 5 }, // prettier-ignore
      blow = (rough, ring = [], more) => play({ do: "strike", tau: 1e-3, thump: 0.2, ring, rough, ...more }, 0.6), // prettier-ignore
      rms = (x, a, b) => Math.sqrt(x.slice(a * R, b * R).reduce((s, v) => s + v * v, 0) / ((b - a) * R)), // prettier-ignore
      ring = [{ f: 1000, amp: 0.5, die: 0.1 }, { f: 2700, amp: 0.3, die: 0.05 }], // prettier-ignore
      [dry, one, same, next] = [blow(null, ring), blow(rough, ring), blow({ ...rough }, ring), blow({ ...rough, seed: 6 }, ring)]; // prettier-ignore
    is("grains are heard at the blow", +(rms(blow(rough), 0, 0.02) > 3e-3), 1, 0); // prettier-ignore
    is("and nothing of them after 40 ms", rms(blow(rough), 0.043, 0.3), 0, 1e-9); // prettier-ignore
    is("the same seed, the same blow", +one.every((v, i) => v === same[i]), 1, 0); // prettier-ignore
    is("another seed, another blow", +one.some((v, i) => Math.abs(v - next[i]) > 0.01), 1, 0); // prettier-ignore
    is("a tone dies as fast with them", at(one, 1000, 0.05) / at(one, 1000, 0.25), at(dry, 1000, 0.05) / at(dry, 1000, 0.25), 5e-3); // prettier-ignore
    is("and stays where it is", +(at(one, 1000, 0.05) > 8 * Math.max(at(one, 970, 0.05), at(one, 1030, 0.05))), 1, 0); // prettier-ignore
    is("tones that come after their blow have none", +(String(blow(rough, ring, { gone: 0.02 })) === String(blow(null, ring, { gone: 0.02 }))), 1, 0); // prettier-ignore
  }
  // a struck tone dies as it should: e^(−t/die)
  const h = play({ do: "strike", tau: 1e-4, ring: [{ f: 1000, amp: 0.5, die: 0.2 }] }, 1), // prettier-ignore
    top = (t) => Math.max(...h.slice(t * R, t * R + 480));
  is("a ring dies by e in its time", top(0.1) / top(0.3), Math.E, 5e-3);
  for (const [k, p] of Object.entries({
    water: { bubbles: 200, r: 2e-3, rush: 0.3, f: 900 },
    wind: { f: 300 },
    rub: { f: 900, tones: [[500, 0.5, 20]], squeak: 1 },
    hum: { f: 100 },
    motor: { turns: 50, field: 4, cogs: 12 },
  })) {
    const x = play(going(k, p), 2),
      rms = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
    is(`${k} is as loud as the others`, +(rms > 0.08 && rms < 0.35), 1, 0);
  }
  // thunder: from a channel 1 km long whose near end is 300 m off, the last comes 2 s after the first
  const bits = Array.from({ length: 200 }, (_, i) => [0, 5 * i, 0, 5 * i + 5]),
    t = A.thunder(bits, { x: 0, y: 0, far: 300 }, 1e5, R);
  is("thunder lasts as long as its channel is deep, s", t.wave.length / R, (Math.hypot(997.5, 300) - 300) / 343.2, 0.03); // prettier-ignore
}
console.log(`${right} right, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
