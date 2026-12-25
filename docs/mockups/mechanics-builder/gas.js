/*
 * A gas in a cylinder: a heater under it, a weight on its piston, and a switch the
 * piston opens on its way up. The gas is either named here or whatever is on the
 * Molecules level, and then the two share one temperature, both ways, because they
 * are one gas seen at two sizes.
 *
 * Pressure is the virial equation of state. Its second coefficient comes from the
 * molecules' own Lennard-Jones forces, by the exact series (Hirschfelder, Curtiss and
 * Bird), so nothing is fitted. Heat capacity is translation, rotation, and Einstein's
 * formula for each vibration.
 */
const GasCylinder = (() => {
  const R = 8.314462618,
    NA = 6.02214076e23,
    P0 = 101325,
    ROOM = 293.15;
  // eps/k (K) and sigma (nm) as on the Atoms level; for N2 and O2, one ball in
  // place of two (Hirschfelder). m: g/mol, rot: turning freedoms, vib: [cm⁻¹, how many]
  const KINDS = {
    He: { name: "helium", e: 10.21, s: 0.2556, m: 4.0026, rot: 0, Tb: 4.2 },
    Ne: { name: "neon", e: 35.6, s: 0.2749, m: 20.18, rot: 0, Tb: 27.1 },
    Ar: { name: "argon", e: 119.8, s: 0.3405, m: 39.948, rot: 0, Tb: 87.3 },
    Kr: { name: "krypton", e: 171, s: 0.36, m: 83.798, rot: 0, Tb: 119.9 },
    Xe: { name: "xenon", e: 221, s: 0.41, m: 131.293, rot: 0, Tb: 165.1 },
    N2: {
      name: "nitrogen",
      e: 95.05,
      s: 0.3698,
      m: 28.014,
      rot: 2,
      vib: [[2330, 1]],
      Tb: 77.4,
    },
    O2: {
      name: "oxygen",
      e: 117.5,
      s: 0.358,
      m: 31.998,
      rot: 2,
      vib: [[1556, 1]],
      Tb: 90.2,
    },
    CH4: {
      name: "methane",
      e: 148,
      s: 0.373,
      m: 16.043,
      rot: 3,
      vib: [
        [1306, 3],
        [1534, 2],
        [2917, 1],
        [3019, 3],
      ],
      Tb: 111.7,
    },
  };
  // B/b₀ = Σ bⱼ T*^−(j/2 + 1/4), bⱼ = −2^(j + 1/2) Γ(j/2 − 1/4) / 4 j!
  const SERIES = (() => {
    const G = [-4.901666809860711, 3.625609908221908]; // Γ(−1/4), Γ(1/4)
    for (let j = 2; j < 70; j++) G[j] = G[j - 2] * ((j - 2) / 2 - 0.25);
    let f = Math.SQRT2 / 4;
    return G.map((g, j) => {
      if (j) f *= 2 / j;
      return -f * g;
    });
  })();
  /** second virial coefficient (m³/mol), and T B′ and T² B″, of a mixture */
  function virial(mix, T) {
    const out = [0, 0, 0];
    for (const [a, xa] of mix)
      for (const [b, xb] of mix) {
        const A = KINDS[a],
          C = KINDS[b],
          e = Math.sqrt(A.e * C.e),
          s = ((A.s + C.s) / 2) * 1e-9,
          k = xa * xb * ((2 * Math.PI) / 3) * NA * s ** 3,
          t = T / e;
        for (let j = 0; j < SERIES.length; j++) {
          const p = j / 2 + 0.25,
            v = k * SERIES[j] * t ** -p;
          out[0] += v;
          out[1] -= p * v;
          out[2] += p * (p + 1) * v;
          if (j > 6 && Math.abs(v) < 1e-14 * Math.abs(out[0])) break;
        }
      }
    return out;
  }
  /** heat capacity and energy of a mole of the thin gas */
  function thin(mix, T) {
    let c = 0,
      u = 0;
    for (const [k, x] of mix) {
      const K = KINDS[k];
      c += x * R * (1.5 + K.rot / 2);
      u += x * R * (1.5 + K.rot / 2) * T;
      for (const [cm, n] of K.vib ?? []) {
        const th = 1.438776877 * cm,
          y = th / T;
        if (y > 600) continue;
        const z = Math.expm1(y);
        c += (x * n * R * y * y * (z + 1)) / (z * z);
        u += (x * n * R * th) / z;
      }
    }
    return [c, u];
  }
  /** pressure, (∂P/∂T)_V, heat capacity at fixed volume and energy of n moles */
  function state(mix, n, T, V) {
    const [B, B1, B2] = virial(mix, T),
      [c, u] = thin(mix, T),
      d = n / V;
    return {
      B,
      P: R * T * d * (1 + B * d),
      dP: R * d * (1 + (B + B1) * d),
      C: n * (c - R * d * (2 * B1 + B2)),
      U: n * (u - R * T * d * B1),
    };
  }
  const area = (p) => Math.PI * (p.rad / 100) ** 2;
  const TALL = 0.2, // the cylinder is 20 cm high inside
    LOW = 0.002;
  /** where the piston rests at temperature T */
  function rest(p, mix, T, g) {
    const A = area(p),
      P = P0 + (p.load * g) / A,
      n = p.n / 1000;
    let V = (n * R * T) / P;
    for (let i = 0; i < 30; i++)
      V = ((n * R * T) / P) * (1 + (virial(mix, T)[0] * n) / V);
    return Math.max(LOW, Math.min(TALL, V / A));
  }
  /**
   * A step that takes the slopes where it arrives (Alexander's two-stage method, second order): what
   * is quicker than the step then dies away in it, as it does in truth.
   */
  function ahead(f, y, h) {
    const G = 1 - Math.SQRT1_2,
      stage = (from) => {
        // z = from + Gh f(z), by Newton
        let z = from.slice();
        for (let it = 0; it < 30; it++) {
          const F = f(...z),
            r = z.map((q, i) => q - from[i] - G * h * F[i]),
            J = [[], [], []];
          for (let j = 0; j < 3; j++) {
            const e = 1e-6 * [0.1, 1, 300][j],
              w = z.slice();
            w[j] += e;
            const W = f(...w);
            for (let i = 0; i < 3; i++)
              J[i][j] = (i === j ? 1 : 0) - (G * h * (W[i] - F[i])) / e;
          }
          const det = (a, b, c) =>
              a[0] * (b[1] * c[2] - b[2] * c[1]) -
              a[1] * (b[0] * c[2] - b[2] * c[0]) +
              a[2] * (b[0] * c[1] - b[1] * c[0]),
            D = det(...J),
            d = [0, 1, 2].map(
              (k) =>
                det(...J.map((R, i) => R.map((q, j) => (j === k ? r[i] : q)))) /
                D
            );
          // the gas may not be squeezed through nothing, nor cooled past it, on the way
          const s = Math.min(
            1,
            d[0] > 0 ? (0.5 * Math.max(1e-3, z[0])) / d[0] : 1,
            d[2] > 0 ? (0.5 * z[2]) / d[2] : 1
          );
          z = z.map((q, i) => q - s * d[i]);
          if (Math.abs(d[0]) < 1e-12 && Math.abs(d[2]) < 1e-8) break;
        }
        return f(...z);
      },
      a = stage(y),
      b = stage(y.map((q, i) => q + (1 - G) * h * a[i]));
    return y.map((q, i) => q + h * ((1 - G) * a[i] + G * b[i]));
  }
  /** one step: M ẍ = (P − P₀)A − Mg − cẋ, and C Ṫ = heat − T(∂P/∂T)V̇ */
  function step(S, p, mix, watts, g, h) {
    const A = area(p),
      n = p.n / 1000,
      push = (x, T) =>
        ((state(mix, n, T, Math.max(1e-3, x) * A).P - (S.out ?? P0)) * A) /
          p.load -
        g,
      // against a stop, and pressed to it: it stands there, and does no work on the gas
      rests =
        S.hand === undefined &&
        S.v === 0 &&
        (S.x >= TALL ? push(S.x, S.T) > 0 : S.x <= LOW && push(S.x, S.T) < 0),
      held = S.hand !== undefined || rests,
      f = (x, v, T) => {
        const Z = state(mix, n, T, Math.max(1e-3, x) * A);
        return [
          v,
          held ? 0 : ((Z.P - (S.out ?? P0)) * A - p.c * v) / p.load - g,
          (watts - p.leak * (T - (S.air ?? ROOM)) - T * Z.dP * A * v) / Z.C,
        ];
      };
    let { x, v, T } = S;
    if (S.hand !== undefined)
      v = Math.max(-1.5, Math.min(1.5, 25 * (S.hand - x)));
    // How fast the quickest thing in it goes: friction on a light piston, the spring that the gas
    // is, heat through the wall. A step much longer than that must look ahead, or it blows up
    const Z = state(mix, n, T, Math.max(1e-3, x) * A),
      quick = Math.max(
        held ? 0 : p.c / p.load,
        !held
          ? Math.sqrt(
              ((T * Z.dP * Z.dP * A * A) / Z.C +
                (Z.P * A) / Math.max(1e-3, x)) /
                p.load
            )
          : 0,
        p.leak / Z.C
      );
    if (h * quick > 0.5) [S.x, S.v, S.T] = ahead(f, [x, v, T], h);
    else {
      const a = f(x, v, T),
        b = f(x + (h / 2) * a[0], v + (h / 2) * a[1], T + (h / 2) * a[2]),
        c = f(x + (h / 2) * b[0], v + (h / 2) * b[1], T + (h / 2) * b[2]),
        d = f(x + h * c[0], v + h * c[1], T + h * c[2]),
        sum = (i) => (h / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i]);
      S.x = x + sum(0);
      S.v = v + sum(1);
      S.T = T + sum(2);
    }
    S.shed = (S.shed ?? 0) + h * p.leak * (T - (S.air ?? ROOM));
    // the stops: it lands on them and stays
    if (S.x > TALL || S.x < LOW) {
      // it stops there, and so does the squeezing: from where it was to the stop, with no heat
      const to = S.x > TALL ? TALL : LOW,
        d = (to - x) / 8,
        warm = (y, T) => {
          const Q = state(mix, n, T, y * A);
          return (-T * Q.dP * A) / Q.C;
        };
      S.T = T + (h * (watts - p.leak * (T - (S.air ?? ROOM)))) / Z.C;
      for (let i = 0; i < 8; i++) {
        const y = x + i * d,
          k = warm(y, S.T);
        S.T += d * warm(y + d / 2, S.T + (d / 2) * k);
      }
      S.x = to;
      if (S.x === TALL ? S.v > 0 : S.v < 0) S.v = 0;
    }
    const low = Math.max(...mix.map(([k]) => KINDS[k].Tb));
    S.wet = S.T < low;
    if (S.wet) S.T = low;
  }
  return { KINDS, virial, thin, state, rest, step, area, TALL, ROOM, P0, R };
})();

Object.assign(Circuit.PARTS, {
  gascyl: {
    name: "Gas cylinder",
    pins: [
      [-5, -3],
      [-5, -5],
      [5, 2],
      [5, 0],
    ],
    names: ["heater", "heater", "switch", "switch"],
    group: "Sources",
    props: Object.fromEntries(
      [
        ["n", "gas", "mmol", 10, 0.1],
        ["load", "weight on the piston", "kg", 1, 0.01],
        ["rad", "piston's radius", "cm", 3, 0.5],
        ["R", "heater", "Ω", 10, 1e-3],
        ["leak", "heat lost through the wall", "W/K", 0.15, 0],
        ["c", "piston's friction", "N·s/m", 6, 0],
        ["lim", "switch opens above", "cm", 10, 0],
        ["play", "and closes this much lower", "cm", 0.5, 0.01],
      ].map(([k, label, unit, value, min]) => [
        k,
        { label, unit, def: value, min },
      ])
    ),
  },
});

/** the gas in a cylinder, as [kind, share] */
function gasMix(c) {
  if (!c.props.level) return [[c.props.gas ?? "Ar", 1]];
  const M = levelsNow()?.molecules,
    count = {};
  let all = 0;
  for (const m of M?.mols ?? [])
    if (GasCylinder.KINDS[m.k]) {
      count[m.k] = (count[m.k] ?? 0) + 1;
      all++;
    }
  return Object.entries(count).map(([k, n]) => [k, n / all]);
}
const cylinders = () => ckt.comps.filter((c) => c.type === "gascyl");
function gasState(c) {
  const S = stateOf(c) ?? (c.S ??= {});
  if (S.x === undefined) {
    const mix = gasMix(c);
    S.T = S.air ?? GasCylinder.ROOM;
    S.v = 0;
    S.shut ??= true;
    if (!mix.length) return null;
    S.x = GasCylinder.rest(c.props, mix, S.T, g);
  }
  return S;
}
function stepGas(dt) {
  if (!(dt > 0)) return;
  let level = null;
  for (const c of cylinders()) {
    const S = gasState(c),
      mix = S && gasMix(c);
    if (!mix?.length) continue;
    const b = ckt.at?.get(c.id),
      v = b?.n && ckt.board ? ckt.board.v(b) : 0,
      p = c.props;
    // one gas, two sizes: what is done to its temperature there happens here
    const M = p.level && !level ? levelsNow()?.molecules : null;
    if (M) {
      level = c;
      if (S.sent !== undefined && Math.abs(M.o.T - S.sent) > 1e-6) S.T = M.o.T;
    }
    S.out = Room.press();
    const n = Math.max(1, Math.ceil(dt / 5e-4));
    for (let i = 0; i < n; i++)
      GasCylinder.step(S, p, mix, (v * v) / p.R, g, dt / n);
    if (!Number.isFinite(S.T + S.x)) S.x = undefined;
    if (M) {
      M.o.thermo = true;
      M.o.T = S.sent = S.T;
    }
    const high = p.lim / 100,
      shut = S.shut ? S.x < high : S.x < high - p.play / 100;
    if (shut !== S.shut) {
      S.shut = shut;
      ckt.board?.changed();
    }
  }
}
// ---------------------------------------------------------------- the picture
/** heights inside the drawing, in grid steps: the floor, and steps a metre */
const GAS_FLOOR = -3.4,
  GAS_UP = 36,
  GAS_W = 3.2;
function drawGas(c, X, Y, k) {
  const o = octx,
    S = gasState(c),
    p = c.props,
    x = S?.x ?? 0.05,
    T = S?.T ?? GasCylinder.ROOM,
    mix = S ? gasMix(c) : [],
    y = (u) => Y - u * k,
    top = GAS_FLOOR + x * GAS_UP,
    hot = Math.max(-1, Math.min(1, (T - GasCylinder.ROOM) / 250));
  o.save();
  // the leads
  o.strokeStyle = INK;
  o.lineWidth = Math.max(1, k * 0.09);
  o.beginPath();
  for (const [a, b] of [
    [-3, -3],
    [-5, -5],
  ]) {
    o.moveTo(X - 5 * k, y(a));
    o.lineTo(X - 4.2 * k, y(a));
    o.lineTo(X - 4.2 * k, y(b === -3 ? -4 : -4.6));
    o.lineTo(X - 2.6 * k, y(b === -3 ? -4 : -4.6));
  }
  // the heater's coil
  o.moveTo(X - 2.6 * k, y(-4));
  for (let i = 0; i <= 12; i++)
    o.lineTo(X + (-2.6 + (i * 5.2) / 12) * k, y(i % 2 ? -3.75 : -4.15));
  o.lineTo(X + 2.6 * k, y(-4.6));
  o.lineTo(X - 2.6 * k, y(-4.6));
  o.stroke();
  const b = ckt.at?.get(c.id),
    v = b?.n && ckt.board ? Math.abs(ckt.board.v(b)) : 0,
    glowing = Math.min(1, (v * v) / p.R / 25);
  if (glowing > 0.02) {
    o.save();
    o.strokeStyle = `rgba(229,62,62,${glowing})`;
    o.shadowColor = "#f6ad55";
    o.shadowBlur = k * glowing;
    o.beginPath();
    for (let i = 0; i <= 12; i++)
      o.lineTo(X + (-2.6 + (i * 5.2) / 12) * k, y(i % 2 ? -3.75 : -4.15));
    o.stroke();
    o.restore();
  }
  // the gas: blue when colder than the room, red when hotter
  const gas = o.createLinearGradient(0, y(top), 0, y(GAS_FLOOR)),
    tint =
      hot >= 0
        ? [235 + 15 * hot, 244 - 70 * hot, 255 - 115 * hot]
        : [235 + 60 * hot, 244 + 20 * hot, 255];
  gas.addColorStop(0, `rgb(${tint.map((t) => Math.min(255, t + 6)).join()})`);
  gas.addColorStop(1, `rgb(${tint.join()})`);
  o.fillStyle = gas;
  o.fillRect(X - GAS_W * k, y(top), 2 * GAS_W * k, (top - GAS_FLOOR) * k);
  drawGasDots(c, S, mix, X, y, top, k);
  // the wall
  o.strokeStyle = "#4a5568";
  o.lineWidth = Math.max(2, 0.28 * k);
  o.lineJoin = "round";
  o.beginPath();
  o.moveTo(
    X - (GAS_W + 0.14) * k,
    y(GAS_FLOOR + GasCylinder.TALL * GAS_UP + 0.9)
  );
  o.lineTo(X - (GAS_W + 0.14) * k, y(GAS_FLOOR - 0.14));
  o.lineTo(X + (GAS_W + 0.14) * k, y(GAS_FLOOR - 0.14));
  o.lineTo(
    X + (GAS_W + 0.14) * k,
    y(GAS_FLOOR + GasCylinder.TALL * GAS_UP + 0.9)
  );
  o.stroke();
  // the piston, its rod and the weight
  const steel = o.createLinearGradient(X - GAS_W * k, 0, X + GAS_W * k, 0);
  steel.addColorStop(0, "#a0aec0");
  steel.addColorStop(0.35, "#edf2f7");
  steel.addColorStop(1, "#718096");
  o.fillStyle = steel;
  o.strokeStyle = INK;
  o.lineWidth = 1;
  const box = (cx, y0, w, h) => {
    o.beginPath();
    o.rect(X + (cx - w / 2) * k, y(y0 + h), w * k, h * k);
    o.fill();
    o.stroke();
  };
  box(0, top, 2 * GAS_W - 0.06, 0.6);
  box(0, top + 0.6, 0.5, 0.7);
  o.fillStyle = "#4a5568";
  const wide = Math.min(4.6, 1.6 * Math.cbrt(p.load) + 0.8);
  box(0, top + 1.3, wide, Math.min(1.8, 0.9 * Math.cbrt(p.load) + 0.3));
  // the switch: a lever at the height where the piston opens it
  const at = GAS_FLOOR + (p.lim / 100) * GAS_UP,
    sx = X + (GAS_W + 0.28) * k;
  o.strokeStyle = S?.shut === false ? "#a0aec0" : "#2f855a";
  o.lineWidth = Math.max(1, k * 0.09);
  o.beginPath();
  for (const [pin, near] of [
    [2, 0.35],
    [0, -0.35],
  ]) {
    o.moveTo(X + 5 * k, y(pin));
    o.lineTo(X + 4.3 * k, y(pin));
    o.lineTo(X + 4.3 * k, y(at + near));
    o.lineTo(X + 4 * k, y(at + near));
  }
  o.moveTo(X + 4 * k, y(at - 0.35));
  o.lineTo(X + (S?.shut === false ? 3.65 : 4) * k, y(at + 0.35));
  o.stroke();
  o.setLineDash([3, 3]);
  o.beginPath();
  o.moveTo(sx, y(at));
  o.lineTo(X - GAS_W * k, y(at));
  o.stroke();
  o.setLineDash([]);
  if (ckt.sel.has(c.id)) {
    o.strokeStyle = "#d53f8c";
    o.lineWidth = 2;
    o.strokeRect(X - 5 * k, Y - 7 * k, 10 * k, 12.2 * k);
  }
  if (layers.labels && k > 4) {
    o.fillStyle = INK;
    o.textAlign = "center";
    o.textBaseline = "alphabetic";
    o.font = `600 ${Math.min(13, k)}px system-ui`;
    const names = mix.map(([q]) => GasCylinder.KINDS[q].name).join(" + ");
    o.fillText(
      mix.length
        ? `${names}, ${T.toFixed(0)} K`
        : p.level
          ? "no gas on the Atoms level"
          : "",
      X,
      Y + 6 * k
    );
  }
  o.restore();
}
const gasDots = new Map();
/** a few dozen of its molecules, at speeds drawn from Maxwell's law */
function drawGasDots(c, S, mix, X, y, top, k) {
  if (!S || !mix.length || k < 2.5) return;
  const N = 46,
    now = performance.now();
  let D = gasDots.get(c.id);
  if (!D) {
    const G = () =>
      Math.sqrt(-2 * Math.log(1 - Math.random())) *
      Math.cos(2 * Math.PI * Math.random());
    D = {
      t: now,
      list: Array.from({ length: N }, () => ({
        x: Math.random(),
        h: Math.random(),
        u: G(),
        w: G(),
        r: Math.random(),
      })),
    };
    gasDots.set(c.id, D);
  }
  const dt = playing ? Math.min(0.05, (now - D.t) / 1000) * speed : 0;
  D.t = now;
  const W = 2 * GAS_W - 0.3,
    H = Math.max(0.05, top - GAS_FLOOR - 0.3),
    o = octx,
    col = { He: "#d53f8c", Ne: "#e53e3e", Ar: "#3182ce", Kr: "#38a169" };
  Object.assign(col, { Xe: "#805ad5", N2: "#434190", O2: "#c53030" });
  for (const d of D.list) {
    let a = 0,
      kind = mix[mix.length - 1][0];
    for (const [q, s] of mix)
      if ((a += s) > d.r) {
        kind = q;
        break;
      }
    // slowed ten-million-fold, but in the right proportion to √(T/m)
    const q = 5.2 * Math.sqrt(((S.T / 293) * 40) / GasCylinder.KINDS[kind].m);
    d.x += (d.u * q * dt) / W;
    d.h += (d.w * q * dt) / H;
    if (d.x < 0 || d.x > 1) {
      d.u = -d.u;
      d.x = Math.min(1, Math.max(0, d.x));
    }
    if (d.h < 0 || d.h > 1) {
      d.w = -d.w;
      d.h = Math.min(1, Math.max(0, d.h));
    }
    o.fillStyle = col[kind] ?? "#4a5568";
    o.beginPath();
    o.arc(
      X + (d.x - 0.5) * W * k,
      y(GAS_FLOOR + 0.15 + d.h * H),
      Math.max(1.3, 0.13 * k),
      0,
      7
    );
    o.fill();
  }
}
SYM.gascyl = (c) => {
  // the small one in the list of parts
  c.moveTo(-1.1, 1.2);
  c.lineTo(-1.1, -0.8);
  c.lineTo(1.1, -0.8);
  c.lineTo(1.1, 1.2);
  c.rect(-1, 0.2, 2, 0.3);
  c.rect(-0.5, 0.75, 1, 0.5);
  line(c, 0, 0.5, 0, 0.75);
  line(c, -1, -1.2, -0.5, -1, 0, -1.2, 0.5, -1, 1, -1.2);
};
CKT_HELP.gascyl =
  "Heat the gas and it lifts the weight. Drag the piston: squeezing the gas warms it. Its switch is closed until the piston passes the dashed line. Give it the gas on the Atoms level and both share one temperature: heat either, and the other follows.";
MATTER_EQS.gascyl = [
  [
    "The molecules' pushes, with a first correction for their size and pull",
    String.raw`P=\frac{nRT}{V}\left(1+\frac{n\,B\left(T\right)}{V}\right)`,
  ],
  [
    "That correction comes from the force between two of them",
    String.raw`B\left(T\right)=-2\pi N_{A}\int_{0}^{\infty}\left(e^{-\frac{u\left(r\right)}{k_{B}T}}-1\right)r^{2}\,dr`,
  ],
  [
    "and that force from the energy between them (Lennard-Jones)",
    String.raw`u\left(r\right)=4\varepsilon\left(\frac{\sigma^{12}}{r^{12}}-\frac{\sigma^{6}}{r^{6}}\right)`,
  ],
  ["The piston", String.raw`M\ddot{x}=\left(P-P_{0}\right)A-Mg-c\dot{x}`],
  [
    "Heat in, heat lost to the room, and the work the gas does",
    String.raw`C_{V}\frac{dT}{dt}=\frac{V_{h}^{2}}{R_{h}}-G\left(T-T_{0}\right)-T\left(\frac{\partial P}{\partial T}\right)_{V}\frac{dV}{dt}`,
  ],
  [
    "Temperature is how fast they move",
    String.raw`\left\langle\frac{1}{2}m\left|\vec{v}\right|^{2}\right\rangle=\frac{3}{2}k_{B}T`,
  ],
];
/** pulling the piston by hand */
function grabGas(c, m) {
  if (c.type !== "gascyl") return false;
  const S = gasState(c),
    y = (m.y - c.y) / ckt.u,
    x = (m.x - c.x) / ckt.u;
  if (!S || Math.abs(x) > GAS_W) return false;
  const top = GAS_FLOOR + S.x * GAS_UP;
  if (y < top - 0.3 || y > top + 3) return false;
  c.grip = y - top;
  return true;
}
function moveGas(c, m) {
  const h = ((m.y - c.y) / ckt.u - c.grip - GAS_FLOOR) / GAS_UP;
  gasState(c).hand = Math.max(0.002, Math.min(GasCylinder.TALL, h));
  return true;
}
function gasPanel(c, box, button, row) {
  if (c.type !== "gascyl") return;
  const el = document.createElement("select"),
    now = c.props.level ? "level" : (c.props.gas ?? "Ar");
  for (const [k, K] of Object.entries(GasCylinder.KINDS))
    el.append(new Option(K.name, k, false, k === now));
  el.append(
    new Option("what is on the Atoms level", "level", false, now === "level")
  );
  el.onchange = () => {
    remember();
    c.props.level = el.value === "level" ? 1 : undefined;
    if (el.value !== "level") c.props.gas = el.value;
    const S = stateOf(c);
    if (S) S.x = S.sent = undefined;
    editedCircuit();
    renderPanel();
  };
  row("filled with", el);
  if (c.props.level)
    button(box, "Go to its molecules", () => window.goLevel("molecules"));
}
function gasLive(c, S, lines) {
  if (c.type !== "gascyl") return;
  if (c.props.level && !levelsNow()) lines.push("the lower level is loading");
  const mix = gasMix(c);
  if (S?.x === undefined || !mix.length) return;
  const p = c.props,
    A = GasCylinder.area(p),
    V = S.x * A,
    Z = GasCylinder.state(mix, p.n / 1000, S.T, V),
    m = mix.reduce((s, [k, x]) => s + x * GasCylinder.KINDS[k].m, 0) / 1000;
  lines.push(
    `gas      ${S.T.toFixed(1)} K, ${(Z.P / 1000).toFixed(2)} kPa`,
    `volume   ${(V * 1e6).toFixed(1)} cm³, piston at ${(S.x * 100).toFixed(2)} cm`,
    `ideal    ${(100 * ((Z.P / ((p.n / 1000) * 8.314462618 * S.T)) * V - 1)).toFixed(3)} % off the ideal gas`,
    `molecules ${Math.sqrt((3 * 8.314462618 * S.T) / m).toFixed(0)} m/s (rms)`,
    `switch   ${S.shut ? "closed" : "open"}`
  );
  // the gas by its molecules' own room: the next corrections are no longer small
  const full = mix.reduce(
    (s, [k, x]) =>
      s +
      (x * 2 * Math.PI * 6.02214076e23 * (GasCylinder.KINDS[k].s * 1e-9) ** 3) /
        3,
    0
  );
  if ((full * p.n) / 1000 / V > 0.2)
    lines.push("squeezed so tight that this pressure is only a rough guess");
  if (S.wet) lines.push("it would turn liquid here; held at its boiling point");
}

CIRCUIT_PRESETS["A gas lifts a weight, molecule by molecule"] = () => {
  drawing(
    [
      ["b", "battery", 0, -9, { eps: 15, r: 0.2 }],
      ["m", "ammeter", 0, 9, {}],
      ["y", "gascyl", 0, 0, { level: 1, lim: 10.5, play: 1.5 }],
      ["j1", "label", -7, -9],
      ["j2", "label", 7, -9],
      ["j3", "label", 7, 9],
      ["j4", "label", -7, 9],
    ],
    [
      ["b.0", "j1.0"],
      ["j1.0", "y.1"],
      ["y.0", "j4.0"],
      ["j4.0", "m.0"],
      ["m.1", "j3.0"],
      ["j3.0", "y.2"],
      ["y.3", "j2.0"],
      ["j2.0", "b.1"],
    ]
  );
  whenLevels((L) => {
    const M = L.molecules;
    M.clear();
    for (let i = 0; i < 36; i++)
      M.addMol(
        "Ar",
        -4 + (i % 6) * 1.6,
        -4 + Math.floor(i / 6) * 1.6,
        0,
        0,
        0,
        293
      );
    M.o.thermo = true;
  });
  presetNote = {
    title: "A gas lifts a weight, molecule by molecule",
    html: `The cylinder is filled with what is on the <b>Atoms</b> level. It is one gas seen at two sizes, so it has one temperature.
      <ul><li>The battery heats it, it swells, and the piston rises. At the dashed line the piston opens its own switch, the gas cools, and it sinks again: an engine that runs itself.</li>
      <li>Go to its molecules: they speed up and slow down with it. Set their temperature there and come back: the piston has moved.</li>
      <li>Drag the piston down quickly: the gas gets hot with no heater at all.</li></ul>`,
  };
  return [-3.4, 3.4, -2.9, 2.8];
};
