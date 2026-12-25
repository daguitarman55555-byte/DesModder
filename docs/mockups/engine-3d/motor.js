/*
 * A four-cylinder petrol engine and the car it drives, from the gas in the cylinders to the road.
 *
 * Crank, pistons and rods have one coordinate, the crank's angle θ. Lagrange's equation for it is
 *     J(θ) θ'' + ½ J'(θ) θ'² = Σ (p − p₀) A s'(θ) − friction − clutch + starter,
 * where J(θ) holds every part that moves with it. Each cylinder is a gas with its own mass and
 * energy: first law, flow through the valves, burning over some 50° of crank, heat to the walls.
 * What flows out of one place flows into the next, so mass, fuel and energy can be counted.
 */
const Motor = (() => {
  const { PI, sin, cos, sqrt, abs, min, max } = Math,
    D = PI / 180,
    clamp = (x, a, b) => min(b, max(a, x));

  // ---------------------------------------------------------------- sizes, in metres and kilograms
  const SIZE = {
    bore: 0.086,
    r: 0.043, // half the stroke
    l: 0.143, // the rod between its two eyes
    squeeze: 10, // largest volume over smallest
    mPiston: 0.42, // with its pin and rings
    mRod: 0.55,
    toG: 0.043, // from the crank pin to the rod's middle of mass
    IRod: 0.0019,
    Jcrank: 0.045,
    Jfly: 0.11, // flywheel and clutch cover
    space: 0.096, // from one cylinder to the next
    lift: 0.008,
    base: 0.022, // the round part of a cam
    lobe: 130 * D, // of the cam's own turn
    inOpen: 340 * D, // after the top where it fires
    exOpen: 120 * D,
    dIn: 0.033,
    dEx: 0.028,
    throttle: 0.052,
  };
  const S = SIZE,
    A = (PI / 4) * S.bore ** 2,
    SWEPT = A * 2 * S.r,
    VC = SWEPT / (S.squeeze - 1),
    P0 = 101325,
    T0 = 293,
    R = 287,
    HEAT = 44e6, // J in a kilogram of petrol
    MIX = 14.7, // kg of air for each kg of petrol
    WALL = 430;
  // cylinder 1 is at the front; they fire 1, 3, 4, 2
  const PIN = [0, PI, PI, 0],
    FIRE = [0, 3 * PI, PI, 2 * PI];

  // ---------------------------------------------------------------- the crank's geometry
  /** the piston pin's height over the crank's axis, and its first two slopes over the angle a of the pin */
  function slider(a) {
    const s = sin(a),
      c = cos(a),
      q = sqrt(S.l ** 2 - (S.r * s) ** 2),
      q1 = (-(S.r ** 2) * s * c) / q;
    return {
      z: S.r * c + q,
      z1: -S.r * s + q1,
      z2: -S.r * c - (S.r ** 2 * (c * c - s * s) + q1 * q1) / q,
      q,
      q1,
    };
  }
  const PINS = [0, 0, 0, 0], // the pins' heights and slopes, as inertia() last found them
    SLOPE = [0, 0, 0, 0];
  /** the moment of everything that moves with the crank, its slope, and the slope of its weight's energy */
  function inertia(th) {
    let J = S.Jcrank + S.Jfly,
      J1 = 0,
      G = 0;
    const k = S.toG / S.l;
    for (let i = 0; i < 4; i++) {
      const a = th + PIN[i],
        s = sin(a),
        c = cos(a),
        { z, z1, z2, q, q1 } = slider(a);
      PINS[i] = z;
      SLOPE[i] = z1;
      // the rod's middle lies k of the way from the crank pin to the piston pin
      const y1 = (1 - k) * S.r * c,
        y2 = -(1 - k) * S.r * s,
        g1 = (1 - k) * -S.r * s + k * z1,
        g2 = (1 - k) * -S.r * c + k * z2,
        // its lean b: sin b = r sin a / l
        b1 = (S.r * c) / q,
        b2 = (-S.r * s - b1 * q1) / q;
      J +=
        S.mPiston * z1 * z1 + S.mRod * (y1 * y1 + g1 * g1) + S.IRod * b1 * b1;
      J1 +=
        2 *
        (S.mPiston * z1 * z2 + S.mRod * (y1 * y2 + g1 * g2) + S.IRod * b1 * b2);
      G += 9.81 * (S.mPiston * z1 + S.mRod * g1);
    }
    return { J, J1, G };
  }
  const volume = (a) => VC + A * (S.r + S.l - slider(a).z);

  // ---------------------------------------------------------------- valves
  /** how far a cam lifts, u being its own turn since it began to; and the slope over that turn */
  function lift(u) {
    const h = S.lobe / 2,
      x = u / h - 1;
    if (abs(x) >= 1) return [0, 0];
    const k = 1 - x * x;
    return [S.lift * k * k, (-4 * S.lift * k * x) / h];
  }
  const turn = (x) => x - 4 * PI * Math.floor(x / (4 * PI));
  /** where a cylinder is in its four strokes: 0 at the top where it fires, to 4π */
  const stroke = (th, i) => turn(th - FIRE[i]);
  const valve = (th, i, out) =>
    lift(turn(stroke(th, i) - (out ? S.exOpen : S.inOpen)) / 2)[0];
  const open = (h, d) => 2 * 0.65 * min(PI * d * h, 0.85 * (PI / 4) * d * d);

  // ---------------------------------------------------------------- gas
  // energy of a kilogram: its heat capacity grows with the temperature
  const C0 = 680,
    C1 = 0.17,
    energy = (T) => C0 * T + (C1 / 2) * T * T,
    heatOf = (u) => (sqrt(C0 * C0 + 2 * C1 * u) - C0) / C1,
    enthalpy = (T) => energy(T) + R * T;
  /** kg/s through an opening from (p, T) to the lower pressure q */
  function through(area, p, T, q) {
    const g = 1.35,
      crit = (2 / (g + 1)) ** (g / (g - 1)),
      psi = (x) =>
        sqrt(((2 * g) / (g - 1)) * (x ** (2 / g) - x ** ((g + 1) / g)));
    let x = max(q / p, crit),
      f;
    // a small difference pushes slowly: the root's endless slope at none is taken off
    if (x > 0.99) f = (psi(0.99) * (1 - x)) / 0.01;
    else f = psi(x);
    return ((area * p) / sqrt(R * T)) * f;
  }
  /** the share of the fuel that has burnt, y of the way through the burning (Wiebe) */
  const burnt = (y) => (y <= 0 ? 0 : 1 - Math.exp(-5 * min(y, 1.2) ** 3));
  const BURN = 52 * D,
    spark = (w) => clamp(9 + (w * 9.549) / 260, 9, 30) * D;
  /** torque that rubbing and the pumps take (Heywood's fit for such engines), in N·m */
  const rub = (w) => {
    const n = abs(w * 9.549) / 1000;
    return ((0.97 + 0.15 * n + 0.05 * n * n) * 1e5 * 4 * SWEPT) / (4 * PI);
  };

  // ---------------------------------------------------------------- gears, tyres, car
  const TEETH = {
      input: [21, 31],
      pairs: [
        [15, 37],
        [22, 30],
        [27, 25],
        null, // the fourth joins the two shafts
        [33, 19],
      ],
      final: [11, 41],
    },
    ratio = (g) => {
      if (!g) return 0;
      const p = TEETH.pairs[g - 1];
      return p ? ((TEETH.input[1] / TEETH.input[0]) * p[1]) / p[0] : 1;
    },
    FINAL = TEETH.final[1] / TEETH.final[0];
  const CAR = {
    m: 780,
    Iy: 780,
    cda: 0.62,
    roll: 0.012,
    r: 0.3,
    Jw: 1.6, // the two driven wheels, with what turns with them
    a: 1.2, // from the middle of mass to the front axle, and to the rear one
    b: 1.2,
    h: 0.46,
    k: [30e3, 34e3],
    c: [2600, 2900],
    mu: 1.05,
    grip: 14, // how steeply the tyre's force begins, over its slip
    relax: 0.25,
    clutch: 330,
  };

  function make() {
    const air = energy(T0);
    const E = {
      t: 0,
      n: 0,
      th: 0.4,
      w: 0,
      gas: PIN.map((_, i) => {
        const m = (P0 * volume(0.4 + PIN[i])) / (R * T0);
        return { m, U: m * air, f: 0, f0: 0, x: 0, lit: false, p: P0, T: T0 };
      }),
      pipe: { V: 0.0028, m: (P0 * 0.0028) / (R * T0), f: 0 },
      out: { T: T0 },
      gear: 0,
      wg: 0, // the clutch disc and the gearbox's first shaft
      wheel: 0, // the driven wheels
      thw: 0,
      thf: 0,
      thg: 0,
      thd: 0, // the shaft to the rear axle
      x: 0,
      v: 0,
      slip: 0, // how far the tyre is stretched where it touches the road
      z: 0,
      vz: 0,
      pitch: 0,
      wp: 0,
      // what the driver does
      gas0: 0,
      pedal: 0, // 0 to 1: the throttle
      clutch: 0, // 0 to 1: how hard it is pressed together
      brake: 0,
      starter: false,
      spark: true,
      Tc: 0,
      torque: 0,
      books: { fuel: 0, in: 0, out: 0, wall: 0, work: 0, rub: 0, start: 0 },
      road: { clutch: 0, tyre: 0, air: 0, roll: 0, brake: 0, given: 0 },
    };
    E.pipe.U = E.pipe.m * air;
    return E;
  }

  const flow = { dm: 0, dU: 0, df: 0 };
  /** one opening between two gases: what leaves the one enters the other */
  function pass(area, p1, T1, f1, p2, T2, f2, dt) {
    if (area <= 0) return void (flow.dm = flow.dU = flow.df = 0);
    const on = p1 >= p2,
      dm = dt * (on ? through(area, p1, T1, p2) : -through(area, p2, T2, p1));
    flow.dm = dm;
    flow.dU = dm * enthalpy(on ? T1 : T2);
    flow.df = dm * (on ? f1 : f2);
  }

  /** the engine and the car, dt seconds on */
  function step(E, dt) {
    const B = E.books,
      P = E.pipe;
    // the throttle's plate turns; a small gap stays for idling
    const plate = (PI / 4) * S.throttle ** 2,
      gap =
        plate * (0.004 + 0.996 * (1 - cos((clamp(E.pedal, 0, 1) * PI) / 2)));
    let pT = heatOf(P.U / P.m),
      pp = (P.m * R * pT) / P.V;
    const share = 1 / (1 + MIX);
    pass(0.8 * gap, P0, T0, share, pp, pT, P.f / P.m, dt);
    B.in += flow.dU;
    B.inFuel = (B.inFuel ?? 0) + flow.df;
    let mP = P.m + flow.dm,
      uP = P.U + flow.dU,
      fP = P.f + flow.df;
    const { J, J1, G } = inertia(E.th);
    let torque = 0;
    const next = E.th + E.w * dt;
    for (let i = 0; i < 4; i++) {
      const g = E.gas[i],
        V = VC + A * (S.r + S.l - PINS[i]),
        c = stroke(E.th, i),
        T = heatOf(g.U / g.m),
        p = (g.m * R * T) / V,
        fr = g.f / g.m;
      g.p = p;
      g.T = T;
      let dm = 0,
        dU = 0,
        df = 0;
      pass(open(valve(E.th, i, false), S.dIn), pp, pT, P.f / P.m, p, T, fr, dt);
      dm += flow.dm;
      dU += flow.dU;
      df += flow.df;
      mP -= flow.dm;
      uP -= flow.dU;
      fP -= flow.df;
      pass(open(valve(E.th, i, true), S.dEx), p, T, fr, P0, E.out.T, 0, dt);
      dm -= flow.dm;
      dU -= flow.dU;
      df -= flow.df;
      B.out += flow.dU;
      B.outFuel = (B.outFuel ?? 0) + flow.df;
      if (flow.dm > 0) E.out.T += (T - E.out.T) * min(1, flow.dm / 2e-4);
      // burning: what is in there when the spark comes burns along Wiebe's curve
      const lead = spark(E.w),
        since = c > 3 * PI ? c - 4 * PI + lead : c + lead;
      if (since >= 0 && since < 0.6 && !g.lit && E.spark && E.w > 5) {
        g.lit = true;
        g.f0 = g.f;
        g.x = 0;
      }
      if (g.lit) {
        const x = burnt(since / BURN),
          now = clamp(0.96 * g.f0 * (x - g.x), 0, g.f + df);
        g.x = max(g.x, x);
        df -= now;
        dU += now * HEAT;
        B.fuel += now * HEAT;
        if (since > 1.25 * BURN) g.lit = false;
      }
      // heat to the walls (Hohenberg)
      const speed = (abs(E.w) * 2 * S.r) / PI;
      // it changes slowly beside a step, so it is worked out at every fourth
      if (g.h === undefined || (E.n + i) % 4 === 0)
        g.h =
          130 *
          V ** -0.06 *
          (p / 1e5) ** 0.8 *
          T ** -0.4 *
          (speed + 1.4) ** 0.8;
      const q =
        g.h *
        (2.3 * A + (4 * (V - VC)) / S.bore) *
        (T - (E.w > 1 ? WALL : T0)) *
        dt;
      dU -= q;
      B.wall += q;
      // work: the volume after the step is known, and so is the pressure on the way, nearly
      const V2 = VC + A * (S.r + S.l - slider(next + PIN[i]).z),
        // squeezed without loss over the step, p V^n stays
        n = 1 + R / (C0 + C1 * T),
        mean =
          abs(V2 / V - 1) < 1e-9
            ? p
            : (p * V * (1 - (V / V2) ** (n - 1))) / (n - 1) / (V2 - V),
        work = mean * (V2 - V);
      dU -= work;
      B.work += work;
      torque +=
        abs(E.w * dt) > 1e-9
          ? (work - P0 * (V2 - V)) / (E.w * dt)
          : (p - P0) * A * -SLOPE[i];
      g.m += dm;
      g.U += dU;
      g.f = max(0, g.f + df);
    }
    P.m = mP;
    P.U = uP;
    P.f = max(0, fP);
    // the starter: a motor whose torque falls with its speed
    const start = E.starter ? max(0, 95 * (1 - E.w / 33)) : 0,
      Tr = rub(E.w);
    E.torque += (torque - Tr - E.torque) * min(1, dt * 12);
    // ------------------------------------------------ clutch, gears, tyre and road
    const g = ratio(E.gear) * FINAL,
      Jin = 0.012, // the disc and the shafts that turn with it
      Jg = g ? Jin + CAR.Jw / (g * g) : Jin;
    const [F, vs] = tyre(E, dt);
    const back = -F * CAR.r, // on the driven wheels
      drive = g ? back / g : -0.02 * E.wg, // the same, felt at the clutch
      ae = (torque + start - 0.5 * J1 * E.w ** 2 - G) / J;
    let w1 = E.w + dt * ae;
    // rubbing can stop the engine, and does not turn it back
    const dw = (dt * Tr) / J;
    w1 = abs(w1) <= dw ? 0 : w1 - Math.sign(w1) * dw;
    B.rub += Tr * abs(E.w) * dt;
    B.start += start * E.w * dt;
    // the clutch gives what makes both sides turn alike, up to what it can hold
    const cap = CAR.clutch * clamp(E.clutch, 0, 1),
      w2 = E.wg + (dt * drive) / Jg,
      Tc = clamp((w1 - w2) / dt / (1 / J + 1 / Jg), -cap, cap);
    E.Tc += (Tc - E.Tc) * min(1, dt * 12);
    const w0 = E.w,
      g0 = E.wg;
    E.w = w1 - (dt * Tc) / J;
    E.wg = w2 + (dt * Tc) / Jg;
    const Q = E.road;
    Q.clutch += (Tc * (w0 + E.w - g0 - E.wg) * dt) / 2;
    Q.given += (Tc * (g0 + E.wg) * dt) / 2;
    if (g) E.wheel = E.wg / g;
    else E.wheel += (dt * back) / CAR.Jw;
    travel(E, dt, F, vs);
    E.thg += dt * E.wg;
    E.thd += dt * E.wheel * FINAL;
    // the same angle as was used for the gas, so that the work counted is the work done
    E.th = next;
    E.t += dt;
    E.n++;
    return E;
  }
  /** the driving tyres: their push on the road, and how fast they slip */
  function tyre(E, dt) {
    const vs = E.wheel * CAR.r - E.v;
    // stretched by the slip, and it gives way as it rolls on
    E.slip += dt * (vs - (abs(E.v) * E.slip) / CAR.relax);
    const most = CAR.mu * load(E)[1],
      stretch = (CAR.grip * E.slip) / CAR.relax,
      F = most * sin(1.5 * Math.atan(stretch)) + 900 * vs * (abs(stretch) < 1);
    return [clamp(F, -most, most), vs];
  }
  /** the car itself: pushed by its tyres, held back by air, rolling and brakes, on its springs */
  function travel(E, dt, F, vs) {
    const Q = E.road,
      Fb =
        E.brake > 0
          ? E.v > 0.02
            ? E.brake * 0.9 * CAR.m * 9.81
            : clamp(E.v * 2e3, -4e3, 4e3)
          : 0,
      Fa = 0.5 * 1.2 * CAR.cda * E.v * abs(E.v),
      Fr = CAR.roll * CAR.m * 9.81 * Math.tanh(E.v / 0.1);
    Q.tyre += F * vs * dt;
    Q.air += Fa * E.v * dt;
    Q.roll += Fr * E.v * dt;
    Q.brake += Fb * E.v * dt;
    const acc = (F - Fa - Fr - Fb) / CAR.m,
      [Nf, Nr] = load(E);
    E.acc = acc;
    E.v += dt * acc;
    // the nose rises when the tyres push it from below its middle
    E.vz += dt * ((Nf + Nr) / CAR.m - 9.81);
    E.wp += (dt * (Nf * CAR.a - Nr * CAR.b + CAR.m * acc * CAR.h)) / CAR.Iy;
    E.z += dt * E.vz;
    E.pitch += dt * E.wp;
    E.x += dt * E.v;
    E.thw += dt * E.wheel;
    E.thf += (dt * E.v) / CAR.r;
  }
  /** what presses the front and the rear axle on the road */
  function load(E) {
    const at = [E.z + E.pitch * CAR.a, E.z - E.pitch * CAR.b],
      go = [E.vz + E.wp * CAR.a, E.vz - E.wp * CAR.b],
      own = [
        (CAR.m * 9.81 * CAR.b) / (CAR.a + CAR.b),
        (CAR.m * 9.81 * CAR.a) / (CAR.a + CAR.b),
      ];
    return [0, 1].map((i) =>
      max(0, own[i] - CAR.k[i] * at[i] - CAR.c[i] * go[i])
    );
  }
  /** many steps: `fine` is the most degrees of crank in one */
  function run(E, T, each, fine = 0.8) {
    let left = T;
    while (left > 1e-12) {
      const dt = min(left, 4e-5, (fine * D) / max(1, abs(E.w)));
      each?.(E, dt);
      step(E, dt);
      left -= dt;
    }
    return E;
  }
  /** changes gear: the ring that joins them brings the first shaft to the new speed */
  function shift(E, g) {
    E.gear = g;
    if (g) E.wg = E.wheel * ratio(g) * FINAL;
  }
  /** a driver: idles, pulls away, changes gear when the engine is fast, and stops */
  function driver(E) {
    let mode = "off",
      at = 0,
      trim = 0.1,
      to = 0;
    return {
      get mode() {
        return mode;
      },
      set(m) {
        mode = m;
        at = E.t;
      },
      act(dt) {
        const s = E.t - at,
          rpm = E.w * 9.549;
        if (mode === "off") return void (E.pedal = 0);
        if (mode === "start") {
          E.starter = rpm < 450;
          if (rpm > 600) mode = "idle";
        } else E.starter = false;
        // keeps it turning at 900 a minute when nothing is asked of it
        trim = clamp(trim + dt * 0.00035 * (900 - rpm), 0.02, 0.3);
        const idle = clamp(trim + 0.00035 * (900 - rpm), 0.0, 0.4);
        if (mode === "start" || mode === "idle") {
          E.pedal = idle;
          E.clutch = 0;
        } else if (mode === "go") {
          if (E.gear === 0) shift(E, 1);
          // the clutch comes in as the engine can bear it
          const want = rpm > 5900 && E.gear < 5;
          if (want) {
            mode = "shift";
            at = E.t;
            to = E.gear + 1;
          }
          // eases off when the wheels spin
          const spin = (E.wheel * CAR.r - E.v) / max(3, E.v);
          E.pedal = min(1, 0.32 + 0.5 * s) * clamp(1.6 - 8 * spin, 0.05, 1);
          const slip = E.w - E.wg;
          if (E.gear === 1 && slip > 3 && E.clutch < 1)
            E.clutch = clamp(
              E.clutch + dt * (rpm > 2200 ? 0.55 : -0.5),
              0,
              0.75
            );
          else E.clutch = min(1, E.clutch + dt * 3);
        } else if (mode === "shift") {
          E.pedal = 0;
          E.clutch = max(0, E.clutch - dt * 12);
          if (s > 0.16 && E.gear !== to) shift(E, to);
          if (s > 0.28) {
            mode = "go";
            at = E.t - 0.4;
            E.clutch = 0.1;
          }
        } else if (mode === "cruise") {
          E.pedal = clamp(0.22 + 0.06 * (this.speed - E.v), 0, 1);
          E.clutch = min(1, E.clutch + dt * 5);
        } else if (mode === "stop") {
          E.brake = E.v > 0.05 ? min(0.55, s) : 0.3;
          E.clutch = rpm < 1300 ? 0 : E.clutch;
          E.pedal = E.clutch ? 0 : idle;
          if (E.v < 0.05 && E.gear) shift(E, 0);
        }
        if (mode !== "stop") E.brake = 0;
      },
      speed: 20,
    };
  }
  return {
    SIZE,
    CAR,
    PIN,
    FIRE,
    TEETH,
    FINAL,
    A,
    SWEPT,
    VC,
    P0,
    R,
    HEAT,
    slider,
    inertia,
    volume,
    lift,
    valve,
    stroke,
    energy,
    heatOf,
    through,
    ratio,
    rub,
    make,
    step,
    run,
    shift,
    driver,
    load,
    spark,
    tyre,
    travel,
  };
})();
if (typeof module !== "undefined") module.exports = Motor;
