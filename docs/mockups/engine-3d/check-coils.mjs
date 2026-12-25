// The coil motor against what is known from paper.  node check-coils.mjs
import { createRequire } from "module";
const need = createRequire(import.meta.url);
globalThis.Motor = need("./motor.js");
const M = globalThis.Motor,
  C = need("./coils.js");
let ok = 0,
  bad = 0;
const is = (what, got, want, off) => {
  const right = Math.abs(got - want) <= off;
  right ? ok++ : bad++;
  console.log(
    right ? "ok " : "BAD",
    what,
    `${+got.toPrecision(6)} for ${+want.toPrecision(6)}`
  );
};
const S = C.SIZE;
// ------------------------------------------------ field and flux
{
  is(
    "field in the gap under a magnet, T",
    C.B0,
    (1.2 * S.magnet) / (S.magnet + 1.05 * S.gap),
    1e-12
  );
  // the flux of a tooth, by adding up the field over its face
  let far = 0;
  for (const th of [0, 0.1, 0.37, 1.2]) {
    let F = 0;
    const n = 4000,
      r = S.bore - S.gap / 2;
    for (let i = 0; i < n; i++)
      F +=
        (C.field(2 * (Math.PI / 6) + S.face * ((i + 0.5) / n - 0.5), th) *
          r *
          S.long *
          S.face) /
        n;
    far = Math.max(far, Math.abs(F - C.through(2, th)));
  }
  is("flux of a tooth against the field over its face, Wb", far, 0, 1e-9);
  let d = 0;
  for (let th = 0; th < 1.6; th += 0.13)
    d = Math.max(
      d,
      Math.abs(
        (C.through(1, th + 1e-5) - C.through(1, th - 1e-5)) / 2e-5 -
          C.slope(1, th)
      )
    );
  is("its slope against differences", d, 0, 1e-9);
  // the whole way round, teeth and slots: what comes out of the magnets goes back into them
  let sum = 0;
  for (let i = 0; i < 7200; i++)
    sum += C.field((i * Math.PI) / 3600, 0.3) / 7200;
  is("no magnet has one pole: the mean field round the gap, T", sum, 0, 1e-12);
}
// ------------------------------------------------ torque
const at = (E, rpm, ask, T, each) => {
  // a brake holds the speed, as on a test bench
  E.ready = true;
  E.ask = ask;
  const w = rpm / 9.549296585,
    end = E.t + T;
  while (E.t < end - 1e-9) {
    E.w = w;
    E.v = E.wheel = 0;
    C.run(E, 1 / 12000 / 4);
    each?.(E);
  }
  return E;
};
{
  const E = C.make();
  at(E, 1500, 180, 0.06);
  const K = { ...E.books },
    t0 = E.t,
    i0 = E.i.reduce((s, x) => s + x * x, 0);
  at(E, 1500, 180, 0.04);
  const d = (k) => E.books[k] - K[k],
    T = E.t - t0,
    w = 1500 / 9.549296585;
  is("asked for 180 N·m, it gives", d("work") / T / w, 180, 4);
  is(
    "battery = shaft + wires + field, share",
    (d("battery") -
      d("work") -
      d("wires") -
      (C.L / 2) * (E.i.reduce((s, x) => s + x * x, 0) - i0)) /
      d("battery"),
    0,
    1e-10
  );
  const I = 180 / C.KT;
  is(
    "loss in the wires is 3/2 R I², W (ripple adds a little)",
    d("wires") / T,
    1.5 * C.R * I * I,
    0.06 * 1.5 * C.R * I * I
  );
  is("currents add up to nothing", E.i[0] + E.i[1] + E.i[2], 0, 1e-9);
  const share = (rpm, ask) => {
    const E = C.make();
    at(E, rpm, ask, 0.08);
    const K = { ...E.books },
      t = E.t;
    at(E, rpm, ask, 0.04);
    const w = rpm / 9.5493,
      W = E.books.work - K.work;
    return (W - C.drag(w) * w * (E.t - t)) / (E.books.battery - K.battery);
  };
  is(
    "share that reaches the shaft, 3000 rpm, 100 N·m (0.94 to 0.97 when measured, but the loss of the switches is left out here)",
    share(3000, 100),
    0.97,
    0.02
  );
}
// ------------------------------------------------ turned with open coils: a generator
{
  // its voltage between two leads is √3 p λ ω, and the third wave cancels there
  const w = 300;
  let a = 0,
    b = 0;
  const n = 6000;
  for (let i = 0; i < n; i++) {
    const th = (i * Math.PI) / 2 / n,
      u = C.TURNS * w * (C.slope(0, th) - C.slope(1, th));
    a += (2 * u * Math.cos(4 * th)) / n;
    b += (2 * u * Math.sin(4 * th)) / n;
  }
  is(
    "main wave of the voltage between two leads at 300 rad/s, V",
    Math.hypot(a, b),
    Math.sqrt(3) * 4 * C.FLUX * w,
    1e-6
  );
}
// ------------------------------------------------ the limit of the voltage
{
  const E = C.make();
  at(E, 7000, 235, 0.12);
  const K = E.books.work,
    t = E.t;
  at(E, 7000, 235, 0.05);
  const T = (E.books.work - K) / (E.t - t) / (7000 / 9.5493);
  // the most that the circles of voltage and of current allow at this speed
  const we = (4 * 7000) / 9.549296585,
    V = E.volts / Math.sqrt(3);
  let best = 0;
  for (let d = 0; d <= 330; d += 0.5) {
    const q2 = Math.min(
      C.MOST ** 2 - d * d,
      (V / (we * C.L)) ** 2 - (C.FLUX / C.L - d) ** 2
    );
    if (q2 > 0) best = Math.max(best, C.KT * Math.sqrt(q2));
  }
  is(
    "at 7000 rpm it gives nearly the most the voltage allows, N·m",
    T,
    0.93 * best,
    0.09 * best
  );
}
// ------------------------------------------------ in the car
{
  const E = C.make(),
    d = C.driver(E),
    go = (T) => C.run(E, T, (E, dt) => d.act(dt));
  d.set("go");
  let t100 = 0;
  while (!t100 && E.t < 9) {
    go(0.05);
    if (E.v > 27.78) t100 = E.t;
  }
  is("to 100 km/h, s", t100, 5.7, 0.6);
  is("the motor turns as the gears say", E.w / E.wheel, C.RATIO, 1e-9);
  go(1);
  const B = { ...E.books },
    Q = { ...E.road },
    K =
      0.5 * M.CAR.m * E.v ** 2 +
      0.5 * M.CAR.Jw * E.wheel ** 2 +
      0.5 * C.J * E.w ** 2;
  d.set("slow");
  go(5);
  const K1 =
      0.5 * M.CAR.m * E.v ** 2 +
      0.5 * M.CAR.Jw * E.wheel ** 2 +
      0.5 * C.J * E.w ** 2,
    q = (k) => E.road[k] - Q[k],
    b = (k) => E.books[k] - B[k];
  is(
    "slowing down: what the motion loses = shaft + drag + tyre + air + rolling, kJ",
    (K - K1) / 1e3,
    (-b("work") + b("drag") + q("tyre") + q("air") + q("roll") + q("brake")) /
      1e3,
    (0.004 * K) / 1e3
  );
  is(
    "share of the motion that comes back into the battery (real cars: 0.6 to 0.8)",
    -b("battery") / (K - K1),
    0.75,
    0.13
  );
}
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
