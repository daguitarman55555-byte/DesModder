// The engine and the car against what is known from paper.  node check-motor.mjs
import { createRequire } from "module";
const M = createRequire(import.meta.url)("./motor.js");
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
const S = M.SIZE;
// ------------------------------------------------ geometry
{
  let z = 0,
    j = 0,
    e = 0;
  const h = 1e-5;
  for (let a = 0.1; a < 6.3; a += 0.37) {
    const [m, o, p] = [a - h, a, a + h].map(M.slider);
    z = Math.max(
      z,
      Math.abs((p.z - m.z) / (2 * h) - o.z1),
      Math.abs((p.z1 - m.z1) / (2 * h) - o.z2)
    );
    j = Math.max(
      j,
      Math.abs(
        (M.inertia(a + h).J - M.inertia(a - h).J) / (2 * h) - M.inertia(a).J1
      )
    );
    // the moment from the places of the parts themselves, moved a little
    const at = (th) =>
      [0, 1, 2, 3].flatMap((i) => {
        const q = th + M.PIN[i],
          y = -S.r * Math.sin(q), // seen from the front
          c = S.r * Math.cos(q),
          top = M.slider(q).z,
          k = S.toG / S.l;
        return [
          [S.mPiston, 0, top],
          [S.mRod, (1 - k) * y, c + k * (top - c)],
          [S.IRod, Math.atan2(-y, top - c), 0],
        ];
      });
    const A = at(a - h),
      B = at(a + h),
      J =
        S.Jcrank +
        S.Jfly +
        A.reduce(
          (s, [m, x, y], i) =>
            s +
            m *
              (((B[i][1] - x) / (2 * h)) ** 2 + ((B[i][2] - y) / (2 * h)) ** 2),
          0
        );
    e = Math.max(e, Math.abs(J - M.inertia(a).J));
  }
  is("the piston's slopes against differences", z, 0, 1e-8);
  is("J against the energy of the parts' own speeds", e, 0, 1e-9);
  is("J' against differences", j, 0, 1e-9);
  is("swept volume, in cm³", 4 * M.SWEPT * 1e6, 1998.2, 0.5);
  is("squeezed to a tenth", M.volume(Math.PI) / M.volume(0), 10, 1e-9);
}
// ------------------------------------------------ order of firing, valves
{
  const order = [0, 1, 2, 3]
    .sort((a, b) => M.FIRE[a] - M.FIRE[b])
    .map((i) => i + 1);
  is("fires 1 3 4 2", +order.join(""), 1342, 0);
  is(
    "each fires with its piston at the top",
    Math.max(...M.FIRE.map((f, i) => M.slider(0).z - M.slider(f + M.PIN[i]).z)),
    0,
    1e-12
  );
  let both = 0;
  for (let c = 0; c < 720; c += 0.5) {
    const th = (c * Math.PI) / 180;
    if (c < 120 || c > 600)
      both += M.valve(th, 0, true) + M.valve(th, 0, false);
  }
  is("both valves shut while it is squeezed and burns", both, 0, 0);
}
// ------------------------------------------------ gas
{
  // choked and unchoked flow against the closed forms
  const g = 1.35,
    A = 1e-4;
  is(
    "choked flow, g/s",
    1e3 * M.through(A, 3e5, 400, 1e5),
    (1e3 *
      A *
      3e5 *
      Math.sqrt(g) *
      (2 / (g + 1)) ** ((g + 1) / (2 * (g - 1)))) /
      Math.sqrt(287 * 400),
    1e-9
  );
  // turned by hand, no spark, no walls: squeezed air follows ∫cv dT/T = −R ln V
  const E = M.make();
  E.spark = false;
  Object.assign(E, { th: Math.PI * 1.35 + 2 * Math.PI, w: 200 });
  // cylinder 1 between its valves
  const c = M.stroke(E.th, 0);
  const V0 = M.volume(E.th);
  const s = E.gas[0];
  s.m = (1e5 * V0) / (287 * 300);
  s.U = s.m * M.energy(300);
  const T1 = (() => {
    let T = 700;
    for (let i = 0; i < 60; i++)
      T -=
        (680 * Math.log(T / 300) +
          0.17 * (T - 300) -
          287 * Math.log(V0 / M.volume(E.th + 0.9))) /
        (680 / T + 0.17);
    return T;
  })();
  const end = E.th + 0.9;
  const was = E.books.wall;
  while (E.th < end - 1e-9) {
    E.w = 200;
    M.step(E, Math.min((end - E.th) / 200, 1e-5));
  }
  const lost = E.books.wall - was;
  is(
    `squeezed without a flame (valves shut at ${((c * 180) / Math.PI).toFixed(0)}°), K`,
    M.heatOf(s.U / s.m),
    T1,
    12
  );
  is("and heat to the walls stays small, J", lost, 0, 12);
}
// ------------------------------------------------ the running engine, held at a speed
const hold = (rpm, pedal, fine) => {
  const E = M.make(),
    w = rpm / 9.549296585;
  E.pedal = pedal;
  E.w = w;
  const turnFor = (n) => {
    const to = E.th + n * 4 * Math.PI;
    while (E.th < to) {
      E.w = w; // a brake holds it at this speed
      M.step(E, (fine * Math.PI) / 180 / w);
    }
  };
  turnFor(12);
  const G = () => E.gas.reduce((s, g) => s + g.U, E.pipe.U),
    K = { ...E.books },
    U0 = G(),
    F0 = E.gas.reduce((s, g) => s + g.f, E.pipe.f),
    t0 = E.t;
  turnFor(6);
  const B = E.books,
    d = (k) => B[k] - K[k],
    work = d("work"),
    cycles = 6;
  return {
    torque: work / (cycles * 4 * Math.PI) - M.rub(w),
    share: (work - M.rub(w) * cycles * 4 * Math.PI) / d("fuel"),
    off:
      (d("fuel") + d("in") - d("out") - d("wall") - work - (G() - U0)) /
      d("fuel"),
    fuelOff:
      (d("inFuel") -
        d("outFuel") -
        d("fuel") / M.HEAT -
        (E.gas.reduce((s, g) => s + g.f, E.pipe.f) - F0)) /
      d("inFuel"),
    fill:
      ((d("inFuel") * 15.7) / cycles / 4 / (M.SWEPT * 1.2041)) * (14.7 / 15.7),
    peak: E.t - t0,
  };
};
{
  const a = hold(3500, 1, 0.8),
    b = hold(3500, 1, 0.4),
    c = hold(3500, 1, 0.2);
  is(
    "full throttle at 3500 a minute, N·m (such engines: 160 to 190)",
    a.torque,
    175,
    15
  );
  // hot gas that splits up again is left out, so it does a little better than a real one
  is(
    "share of the fuel's heat that becomes work, % (real ones: 30 to 37)",
    100 * a.share,
    34,
    4
  );
  is("filled with air, share of its volume (0.8 to 0.95)", a.fill, 0.87, 0.08);
  is("first law over six cycles, share of the fuel's heat", a.off, 0, 1e-9);
  is("fuel in = burnt + out", a.fuelOff, 0, 1e-9);
  is(
    "steps four times finer change the torque by, N·m",
    a.torque - c.torque,
    0,
    1
  );
  is(
    "and halving them closes in",
    Math.abs(b.torque - c.torque) / Math.abs(a.torque - c.torque),
    0.33,
    0.2
  );
  // what rubs, and pumping against most of an atmosphere of vacuum
  const rub = M.rub(3500 / 9.549296585),
    pump = (1e5 * 4 * M.SWEPT) / (4 * Math.PI);
  is(
    "nearly shut throttle: the drag is rubbing and pumping, N·m",
    hold(3500, 0, 0.8).torque,
    -rub - 0.65 * pump,
    0.35 * pump
  );
}
// ------------------------------------------------ gears and the car
{
  const [i, o] = M.TEETH.input;
  M.TEETH.pairs.forEach(
    (p) =>
      p && is(`${p} teeth: the shafts stay as far apart`, p[0] + p[1], i + o, 0)
  );
  const E = M.make(),
    d = M.driver(E),
    go = (T) => M.run(E, T, (E, dt) => d.act(dt));
  d.set("start");
  go(4);
  is("idles, turns a minute", E.w * 9.549, 900, 220);
  d.set("go");
  const kin = () =>
    0.5 * M.CAR.m * E.v ** 2 +
    0.5 *
      (M.CAR.Jw + (E.gear ? 0.012 * (M.ratio(E.gear) * M.FINAL) ** 2 : 0)) *
      E.wheel ** 2;
  go(1.5);
  const K0 = kin(),
    Q = { ...E.road },
    g0 = E.gear;
  go(1);
  if (E.gear === g0) {
    const q = (k) => E.road[k] - Q[k],
      got = kin() - K0,
      paid = q("given") - q("tyre") - q("air") - q("roll");
    is(
      "what the clutch gives = motion + tyre + air + rolling, J",
      got,
      paid,
      0.01 * Math.abs(q("given"))
    );
  }
  let t100 = 0;
  const t0 = E.t - 2.5;
  while (E.t < t0 + 14 && !t100) {
    go(0.1);
    if (E.v > 27.8) t100 = E.t - t0;
  }
  is("to 100 km/h, s (780 kg, 85 kW)", t100, 7.5, 1.5);
  const g = M.ratio(E.gear) * M.FINAL;
  is("the crank turns as the gears say", E.w / E.wheel, g, 0.2);
}
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
