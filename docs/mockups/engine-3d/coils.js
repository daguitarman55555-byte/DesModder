/*
 * An electric motor made of coils, and the car it drives.
 *
 * Twelve teeth carry a coil each, in three groups A, B, C of four; eight magnets sit on the rotor.
 * λ_k(θ) is the magnets' flux through group k, so with currents i_k
 *     v_k − v_n = R i_k + L i_k' + λ_k'(θ) θ',        i_A + i_B + i_C = 0,
 *     J θ'' = Σ i_k λ_k'(θ) − drag − load / gears.
 * The same λ_k' stands in both, so what the wires lose the shaft gains. Six switches join each group
 * to the battery's + or −, twelve thousand times a second; how long each stays on is worked out from
 * the rotor's angle and the driver's foot. Sizes give the flux, the coils' L and R, and J.
 */
const Coils = (() => {
  const { PI, sin, cos, sqrt, abs, min, max, exp, hypot } = Math,
    clamp = (x, a, b) => min(b, max(a, x)),
    MU = 4e-7 * PI;
  const SIZE = {
    teeth: 12,
    pairs: 4, // of magnet poles
    turns: 6, // on each tooth
    wire: [0.003, 0.008], // flat copper
    bore: 0.066, // the stator's inner radius
    gap: 0.001,
    magnet: 0.005, // its thickness
    arc: 0.85, // how much of a pole a magnet covers
    face: (27 * PI) / 180, // of a tooth
    long: 0.14,
    out: 0.112,
    yoke: 0.014,
    neck: 0.017, // a tooth's width
  };
  const S = SIZE,
    p = S.pairs,
    BR = 1.2, // what the magnets keep, in tesla
    MUR = 1.05,
    HM = S.magnet / MUR,
    B0 = (BR * HM) / (HM + S.gap),
    MID = S.bore - S.gap / 2,
    RHO = 1.72e-8 * (1 + 0.0039 * 60), // copper at 80 °C
    SLOT = (2 * PI) / S.teeth;
  // once round a tooth, in metres
  const ROUND = 2 * (S.long + 0.008) + 2 * (S.neck + 0.024),
    R = (RHO * 4 * S.turns * ROUND) / (S.wire[0] * S.wire[1]),
    // the flux a coil makes itself: through its tooth, the gap and the magnet, and a quarter more beside it
    L = (4 * S.turns ** 2 * 1.25 * MU * S.face * MID * S.long) / (S.gap + HM);
  // the magnets' field across the gap: a square wave, whose sharp corners the gap rounds
  const WAVES = [1, 3, 5, 7].map((n) => {
    const B =
      ((4 * B0) / (n * PI)) *
      sin((n * PI * S.arc) / 2) *
      exp((-n * p * S.gap) / S.bore);
    return [
      n * p,
      B,
      B * MID * S.long * (2 / (n * p)) * sin((n * p * S.face) / 2),
    ];
  });
  /** the field at angle a in the gap when the rotor stands at th */
  const field = (a, th) =>
    WAVES.reduce((s, [m, B]) => s + B * cos(m * (a - th)), 0);
  /** the magnets' flux through tooth k, and its slope */
  const through = (k, th) =>
      WAVES.reduce((s, [m, , F]) => s + F * cos(m * (th - k * SLOT)), 0),
    slope = (k, th) =>
      WAVES.reduce((s, [m, , F]) => s - m * F * sin(m * (th - k * SLOT)), 0);
  const TURNS = 4 * S.turns, // of a group
    FLUX = TURNS * WAVES[0][2],
    KT = 1.5 * p * FLUX, // N·m for each ampere of a current that stands square to the magnets
    /** all of tooth k's flux: the magnets' and its own coil's */
    tooth = (k, th, i) => through(k, th) + (L * i[k % 3]) / 1.25 / TURNS;
  const RADIUS = S.bore - S.gap,
    J =
      (PI / 2) * 7850 * (RADIUS - S.magnet) ** 4 * S.long +
      (PI / 2) *
        7500 *
        S.arc *
        (RADIUS ** 4 - (RADIUS - S.magnet) ** 4) *
        S.long;
  // steel in a field that turns: some lost at each turn-over, some to eddies
  const STEEL =
      7650 *
      S.long *
      (PI * (S.out ** 2 - (S.out - S.yoke) ** 2) +
        S.teeth * S.neck * (S.out - S.yoke - S.bore)),
    drag = (w) => {
      const f = (abs(w) * p) / (2 * PI);
      return (
        0.35 +
        (STEEL * 1.4 ** 2 * (0.0217 * f + 4.57e-5 * f * f)) / max(1, abs(w))
      );
    };
  const GEAR = [20, 32],
    RATIO = (GEAR[1] / GEAR[0]) * Motor.FINAL,
    CAR = Motor.CAR,
    MOST = 400, // amperes
    PERIOD = 1 / 12000,
    VOLTS = 350,
    RB = 0.05; // the battery's own resistance

  const make = () => ({
    t: 0,
    th: 0.2,
    w: 0,
    i: [0, 0, 0],
    v: 0,
    on: [0, 0, 0],
    volts: VOLTS,
    amps: 0,
    pedal: 0,
    brake: 0,
    gear: 1,
    T: 0,
    torque: 0,
    sum: [0, 0],
    weak: 0,
    x: 0,
    push: 0,
    slip: 0,
    z: 0,
    vz: 0,
    pitch: 0,
    wp: 0,
    wheel: 0,
    thw: 0,
    thf: 0,
    thd: 0,
    books: { battery: 0, own: 0, wires: 0, work: 0, drag: 0 },
    road: { tyre: 0, air: 0, roll: 0, brake: 0, given: 0 },
  });

  /** what the controller asks of the switches for the next 83 millionths of a second */
  function think(E) {
    const a = p * (E.th + E.w * PERIOD * 0.5),
      we = p * E.w,
      // the currents as the rotor sees them: d along its magnets, q square to them
      see = (x) => [
        (2 / 3) *
          (x[0] * cos(a) +
            x[1] * cos(a - (2 * PI) / 3) +
            x[2] * cos(a + (2 * PI) / 3)),
        (-2 / 3) *
          (x[0] * sin(a) +
            x[1] * sin(a - (2 * PI) / 3) +
            x[2] * sin(a + (2 * PI) / 3)),
      ],
      [d, q] = see(E.i),
      limit = E.volts / sqrt(3);
    // fast: the magnets alone would use up the battery's voltage, so some current pushes against them
    const wantD = -clamp(E.weak, 0, 330),
      wantQ = clamp(
        (E.ask ?? 0) / KT,
        -sqrt(MOST ** 2 - wantD ** 2),
        sqrt(MOST ** 2 - wantD ** 2)
      ),
      band = 1500,
      ed = wantD - d,
      eq = wantQ - q;
    let vd = L * band * ed + E.sum[0] - we * L * q,
      vq = L * band * eq + E.sum[1] + we * (L * d + FLUX);
    const size = hypot(vd, vq),
      k = size > limit ? limit / size : 1;
    E.weak = clamp(E.weak + PERIOD * 72000 * (size / limit - 0.96), 0, 330);
    if (k === 1) {
      E.sum[0] += PERIOD * R * band * 4 * ed;
      E.sum[1] += PERIOD * R * band * 4 * eq;
    }
    vd *= k;
    vq *= k;
    const v = [0, 1, 2].map(
        (j) => vd * cos(a - (j * 2 * PI) / 3) - vq * sin(a - (j * 2 * PI) / 3)
      ),
      mid = (max(...v) + min(...v)) / 2;
    return v.map((x) => clamp(0.5 + (x - mid) / E.volts, 0, 1));
  }
  // the slopes of all three groups at once: every wave is a multiple of the first one's angle
  const E3 = [0, 0, 0],
    TILT = [0, 1, 2].map((k) => [cos(p * k * SLOT), sin(p * k * SLOT)]);
  function slopes(th) {
    const c0 = cos(p * th),
      s0 = sin(p * th);
    for (let k = 0; k < 3; k++) {
      const [ck, sk] = TILT[k],
        c = c0 * ck + s0 * sk,
        s1 = s0 * ck - c0 * sk,
        two = 2 * (2 * c * c - 1), // sin((n+2)a) = 2 cos 2a sin(na) − sin((n−2)a)
        s3 = two * s1 + s1,
        s5 = two * s3 - s1,
        s7 = two * s5 - s3;
      E3[k] =
        -TURNS *
        (WAVES[0][0] * WAVES[0][2] * s1 +
          WAVES[1][0] * WAVES[1][2] * s3 +
          WAVES[2][0] * WAVES[2][2] * s5 +
          WAVES[3][0] * WAVES[3][2] * s7);
    }
    return E3;
  }
  const M = [0, 0, 0];
  /** dt seconds with the switches still: the middle of the step serves both sides, so no energy slips away */
  function step(E, dt) {
    const half = E.th + (E.w * dt) / 2,
      e = slopes(half),
      V = E.volts,
      on = E.on,
      vn = (V * (on[0] + on[1] + on[2]) - E.w * (e[0] + e[1] + e[2])) / 3;
    let T = 0,
      amps = 0;
    for (let k = 0; k < 3; k++) {
      const i0 = E.i[k],
        i1 =
          (i0 * (L - (R * dt) / 2) + dt * (V * on[k] - vn - E.w * e[k])) /
          (L + (R * dt) / 2);
      M[k] = (i0 + i1) / 2;
      E.i[k] = i1;
      T += M[k] * e[k];
      amps += E.on[k] * M[k];
      E.books.wires += R * M[k] ** 2 * dt;
    }
    E.books.work += T * E.w * dt;
    E.books.battery += E.volts * amps * dt;
    E.amps += (amps - E.amps) * min(1, dt * 400);
    E.torque += (T - E.torque) * min(1, dt * 400);
    E.T = T;
    const F = E.push,
      g = RATIO,
      Jall = J + CAR.Jw / (g * g),
      lost = drag(E.w),
      w0 = E.w;
    let w1 = E.w + (dt * (T - (F * CAR.r) / g)) / Jall;
    const dw = (dt * lost) / Jall;
    w1 = abs(w1) <= dw ? 0 : w1 - Math.sign(w1) * dw;
    E.books.drag += lost * abs(w0) * dt;
    E.w = w1;
    E.wheel = E.w / g;
    E.th += dt * w0;
    E.thd += (dt * w0 * GEAR[0]) / GEAR[1];
    E.t += dt;
  }
  /** the switches of one period: each group is on for its share, in the middle of it */
  function run(E, T, each) {
    let left = T;
    while (left > 1e-12) {
      if (!(E.part < PERIOD - 1e-12)) {
        each?.(E, PERIOD);
        E.duty = E.ready ? think(E) : [0, 0, 0];
        E.volts = VOLTS - RB * E.amps;
        E.part = 0;
        // the road is slower: once a period is often enough
        const [F, vs] = Motor.tyre(E, PERIOD);
        E.push = F;
        Motor.travel(E, PERIOD, F, vs);
        // while a switch stands still only these moments matter
        const D = E.duty;
        E.edges = [
          ...D.map((d) => ((1 - d) / 2) * PERIOD),
          ...D.map((d) => ((1 + d) / 2) * PERIOD),
          PERIOD,
        ];
      }
      // to the next moment at which a switch moves
      let next = PERIOD;
      for (const at of E.edges) if (at > E.part + 1e-12 && at < next) next = at;
      const dt = min(left, next - E.part, 3e-5),
        c = E.part + dt / 2;
      for (let k = 0; k < 3; k++)
        E.on[k] = abs(c - PERIOD / 2) < (E.duty[k] * PERIOD) / 2 ? 1 : 0;
      step(E, dt);
      E.part += dt;
      left -= dt;
    }
    return E;
  }
  /** the driver's feet: `go` pulls, `lift` lets it roll, `slow` makes the motor a generator */
  function driver(E) {
    let mode = "off",
      at = 0;
    return {
      get mode() {
        return mode;
      },
      set(m) {
        mode = m;
        at = E.t;
        E.ready = m !== "off";
      },
      act(dt) {
        const s = E.t - at;
        let ask = 0;
        E.brake = 0;
        if (mode === "go") {
          const spin = (E.wheel * CAR.r - E.v) / max(3, E.v);
          ask = 235 * min(1, 0.15 + s * 0.8) * clamp(1.7 - 9 * spin, 0, 1);
        } else if (mode === "creep") ask = 14;
        else if (mode === "slow") {
          ask =
            E.v > 1.2 ? -150 * min(1, s * 1.6) : -150 * max(0, (E.v - 0.2) / 1);
          if (E.v < 0.8) E.brake = 0.35;
        }
        E.ask = (E.ask ?? 0) + clamp(ask - (E.ask ?? 0), -900 * dt, 900 * dt);
        E.pedal = max(0, ask / 235);
      },
    };
  }
  return {
    SIZE,
    B0,
    R,
    L,
    J,
    FLUX,
    KT,
    TURNS,
    WAVES,
    GEAR,
    RATIO,
    VOLTS,
    MOST,
    STEEL,
    field,
    through,
    slope,
    tooth,
    drag,
    make,
    step,
    run,
    driver,
  };
})();
if (typeof module !== "undefined") module.exports = Coils;
