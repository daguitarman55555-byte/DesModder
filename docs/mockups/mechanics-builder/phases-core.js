/*
 * What a substance is at a pressure and an energy: solid, liquid, gas or plasma. One rule for all of
 * them (Rafael, 2026-12-26: "multiple types of liquids and solids and gases and plasma that can phase
 * change as much as we want to"): nothing is told when to melt or boil, it follows from the heat in it.
 *
 *  - h(T) of each phase is a straight line, and what lies between two of them is the latent heat;
 *  - the pressure at which two phases balance comes from that heat (Clausius and Clapeyron), so the
 *    boiling point moves with the air's pressure, and under the triple point there is no liquid;
 *  - hot gas falls apart into atoms by the law of mass action, and atoms into ions by Saha's.
 *
 * Measured handbook values at 1 atm. The heat capacities are held constant: those of cold solids are too
 * large near 0 K. Works in the page and in node.
 */
const PhaseCore = (() => {
  const { exp, log, sqrt, min, max, PI } = Math,
    R = 8.314462618,
    P0 = 101325,
    KB = 1.380649e-23,
    F = 96485.33212;
  /* name, g/mol, melts K, reference K and Pa of its vapour, critical K, heat to melt and to boil kJ/kg,
     c of solid, liquid, gas kJ/(kg K), density of solid and liquid, viscosity mPa s, energy to take a
     molecule apart kJ/mol, its atoms, energy to ionise an atom eV, colours: solid, liquid, gas (null: it
     cannot be seen), plasma */
  /* prettier-ignore */
  const ROWS = {
    water: ["Water", 18.015, 273.15, 373.12, P0, 647.1, 333.6, 2256.5, 2.05, 4.19, 1.87, 917, 998, 1, 927, 3, 13.6, "#d9edf9", "#7db8e6", null, "#ff7ab8"],
    ethanol: ["Alcohol (ethanol)", 46.07, 159, 351.4, P0, 513.9, 108, 846, 1.6, 2.44, 1.6, 1025, 789, 1.2, 3228, 9, 12.9, "#ece6f5", "#d3c4ec", null, "#9ab8ff"],
    acetone: ["Acetone", 58.08, 178.5, 329.2, P0, 508.1, 98.5, 501, 1.65, 2.16, 1.4, 970, 790, 0.32, 3915, 10, 12.7, "#f3f0dc", "#e8dfae", null, "#9ab8ff"],
    ammonia: ["Ammonia", 17.031, 195.4, 239.8, P0, 405.4, 332, 1371, 2.2, 4.6, 2.1, 820, 682, 0.25, 1172, 4, 13.8, "#e9f3f2", "#bfe0dc", null, "#ffa76b"],
    co2: ["Carbon dioxide (dry ice)", 44.01, 216.6, 216.6, 518000, 304.1, 205, 348, 1.3, 2.0, 0.85, 1560, 1100, 0.2, 1609, 3, 12.8, "#f4f7fa", "#d5dee8", null, "#d9e2ff"],
    nitrogen: ["Nitrogen", 28.014, 63.15, 77.36, P0, 126.2, 25.7, 199, 1.6, 2.04, 1.04, 950, 807, 0.16, 945, 2, 14.53, "#eef2ff", "#c9dbf7", null, "#b98cff"],
    oxygen: ["Oxygen", 31.998, 54.36, 90.19, P0, 154.6, 13.9, 213, 1.4, 1.7, 0.92, 1426, 1141, 0.19, 498, 2, 13.62, "#a9cdf5", "#8dbcf0", null, "#ffb0a0"],
    argon: ["Argon", 39.948, 83.81, 87.3, P0, 150.7, 29.5, 161, 0.85, 1.1, 0.52, 1620, 1396, 0.27, 0, 1, 15.76, "#f1eef6", "#ddd6ea", null, "#b06cff"],
    neon: ["Neon", 20.18, 24.56, 27.1, P0, 44.5, 16.6, 86, 1.3, 1.86, 1.03, 1444, 1207, 0.12, 0, 1, 21.56, "#f7efec", "#f0dcd4", null, "#ff5a2c"],
    xenon: ["Xenon", 131.29, 161.4, 165.05, P0, 289.7, 17.5, 96, 0.28, 0.34, 0.158, 3410, 2942, 0.5, 0, 1, 12.13, "#eceffa", "#cfd6f2", null, "#8fb7ff"],
    helium: ["Helium", 4.0026, 0, 4.222, P0, 5.195, 0, 20.7, 4.5, 4.5, 5.19, 125, 125, 0.003, 0, 1, 24.59, "#f3f6f9", "#dbe7f0", null, "#ffd08a"],
    hydrogen: ["Hydrogen", 2.016, 13.8, 20.27, P0, 33.15, 58.5, 446, 2.8, 9.7, 14.3, 86, 70.8, 0.013, 436, 2, 13.6, "#f4f4fb", "#dedff5", null, "#ff6fae"],
    methane: ["Methane", 16.043, 90.69, 111.67, P0, 190.6, 58.7, 511, 2.7, 3.48, 2.2, 494, 422, 0.11, 1663, 5, 12.6, "#eef4ea", "#cfe3c4", null, "#8fb0ff"],
    propane: ["Propane", 44.1, 85.5, 231, P0, 369.9, 80, 426, 1.5, 2.5, 1.6, 730, 581, 0.2, 3996, 11, 11, "#edf0e2", "#d8e0b8", null, "#8fb0ff"],
    chlorine: ["Chlorine", 70.9, 172.2, 239.1, P0, 416.9, 90.4, 288, 0.75, 0.95, 0.48, 2030, 1560, 0.49, 242, 2, 12.97, "#eef0b2", "#d8dc5e", "#c3cf3f", "#a8ff8a"],
    bromine: ["Bromine", 159.8, 265.9, 332, P0, 588, 66, 187.5, 0.47, 0.474, 0.226, 4050, 3120, 0.94, 193, 2, 11.81, "#7c3318", "#93300f", "#b5541f", "#ffb07a"],
    iodine: ["Iodine", 253.8, 386.8, 457.6, P0, 819, 61.7, 164, 0.214, 0.318, 0.145, 4930, 3960, 2, 151, 2, 10.45, "#4a4258", "#5a2a63", "#9a3fc4", "#d59bff"],
    sf6: ["Sulphur hexafluoride (heavy gas)", 146.06, 223.6, 223.6, 231400, 318.7, 34.4, 117, 0.7, 0.9, 0.665, 2500, 1880, 0.3, 1962, 7, 13, "#f0f3f1", "#d3ded7", null, "#8fe0ff"],
    sulfur: ["Sulphur", 256.5, 388.4, 717.8, P0, 1314, 53.6, 290, 0.71, 1.0, 0.66, 2070, 1819, 10, 2128, 8, 10.36, "#f2dc4a", "#d98a1f", "#e3c14f", "#8fa8ff"],
    wax: ["Candle wax", 352, 330, 640, P0, 850, 200, 250, 2.1, 2.4, 2.2, 900, 780, 5, 29780, 77, 12, "#f6f1e3", "#efe2b8", "#e9e2cf", "#ffd36b"],
    mercury: ["Mercury", 200.59, 234.32, 629.9, P0, 1764, 11.4, 294.7, 0.14, 0.1395, 0.1036, 14184, 13534, 1.55, 0, 1, 10.44, "#c2c8cf", "#aeb6bf", null, "#8ad7ff"],
    gallium: ["Gallium", 69.72, 302.9, 2676, P0, 7600, 80.2, 3640, 0.371, 0.41, 0.298, 5910, 6095, 1.9, 0, 1, 6.0, "#bcc6d4", "#c9d1dc", null, "#b7a4ff"],
    sodium: ["Sodium", 22.99, 371, 1156, P0, 2573, 113, 4237, 1.23, 1.38, 0.904, 968, 927, 0.69, 0, 1, 5.14, "#d8d6cf", "#dad7d2", null, "#ffc21c"],
    tin: ["Tin", 118.71, 505.1, 2875, P0, 8500, 59.2, 2490, 0.228, 0.25, 0.175, 7265, 6990, 1.85, 0, 1, 7.34, "#c4c8cc", "#d0d3d7", null, "#b9c8ff"],
    lead: ["Lead", 207.2, 600.6, 2022, P0, 5400, 23, 866, 0.129, 0.147, 0.1, 11340, 10660, 2.6, 0, 1, 7.42, "#6f7480", "#868b96", null, "#b9c8ff"],
    aluminium: ["Aluminium", 26.98, 933.5, 2743, P0, 7900, 397, 10500, 1, 1.18, 0.77, 2700, 2375, 1.3, 0, 1, 5.99, "#c9ced6", "#d5d9df", null, "#cfe0ff"],
    copper: ["Copper", 63.55, 1357.8, 2835, P0, 8300, 205, 4730, 0.43, 0.495, 0.327, 8960, 8020, 4, 0, 1, 7.73, "#c77b4f", "#cf8a5c", null, "#58e6a0"],
    gold: ["Gold", 196.97, 1337.3, 3109, P0, 7250, 63.7, 1645, 0.14, 0.15, 0.105, 19300, 17310, 5, 0, 1, 9.23, "#e0b94a", "#e8c45c", null, "#ffd98a"],
    iron: ["Iron", 55.85, 1811, 3134, P0, 9250, 247, 6090, 0.6, 0.82, 0.37, 7874, 6980, 5.5, 0, 1, 7.9, "#8f959e", "#9aa0a8", null, "#ffe0a8"],
    lava: ["Rock and lava (basalt)", 64, 1400, 3000, P0, 7000, 400, 6000, 1, 1.45, 1, 2900, 2700, 5e4, 0, 1, 8.1, "#5a5452", "#6b5a52", null, "#ffcf9a"],
  };
  const KEYS = ["name","M","Tm","T0","p0","Tc","Lf","Lv","cs","cl","cg","rs","rl","eta","D","n","I","solid","liquid","gas","glow"]; // prettier-ignore
  const S = {};
  for (const k in ROWS) {
    const a = (S[k] = Object.fromEntries(KEYS.map((x, i) => [x, ROWS[k][i]])));
    a.key = k;
    a.nr = Object.keys(S).length;
    a.M /= 1000;
    for (const x of ["Lf", "Lv", "cs", "cl", "cg"]) a[x] *= 1000;
    a.eta /= 1000;
    // energies of each phase from the solid at 0 K, J/kg: c T + what lies under it
    a.hl = (a.cs - a.cl) * a.Tm + a.Lf;
    a.hg = a.hl + (a.cl - a.cg) * a.T0 + a.Lv;
    a.Pt = a.Tm > 0 ? over(a, a.Tm, false) : 0;
  }
  /** the pressure of the vapour over the liquid, or over the solid, Pa: dp/dT = M L(T) p / (R T²) */
  function over(a, T, solid) {
    const part = (h, c, T1, p1) =>
      // L(T) = (a.hg − h) + (a.cg − c) T
      p1 *
      exp(
        (a.M / R) * ((a.hg - h) * (1 / T1 - 1 / T) + (a.cg - c) * log(T / T1))
      );
    return solid ? part(0, a.cs, a.Tm, a.Pt) : part(a.hl, a.cl, a.T0, a.p0);
  }
  /** the pressure at which it stops drying, Pa: over ice below its melting point */
  const vapour = (k, T) => {
    const a = S[k];
    return T <= 0 ? 0 : T >= a.Tc ? Infinity : over(a, T, T < a.Tm);
  };
  /** what share of the molecules is in pieces, and of the atoms in ions */
  function apart(a, T, P) {
    let x = 0;
    if (a.D) {
      // each bond that opens makes one more particle: some 120 J/(mol K) of disorder
      const K = (exp((120 - (a.D * 1000) / (a.n - 1) / T) / R) * P0) / P;
      x = sqrt(K / (1 + K));
    }
    // Saha: x²/(1 − x²) P = 2 (2π mₑ)^{3/2} (kT)^{5/2} / h³ · e^{−I/kT}
    const kT = KB * T,
      s =
        ((2 * (2 * PI * 9.1093837e-31) ** 1.5 * kT ** 2.5) /
          6.62607015e-34 ** 3 /
          P) *
        exp((-a.I * 1.602176634e-19) / kT);
    return [x, sqrt(s / (1 + s)) * (a.D ? x : 1)];
  }
  /** what it takes to get there, J/kg on top of a plain gas */
  function torn(a, T, P) {
    const [x, i] = apart(a, T, P);
    return (
      (a.D * 1000 * x +
        2.5 * R * T * (a.n - 1) * x +
        a.n * i * (a.I * F + 2.5 * R * T)) /
      a.M
    );
  }
  const TOP = 6e4,
    N = 260,
    kept = new Map();
  /** a substance at a pressure: where its phases end, and a table for the hot gas */
  function at(k, P) {
    const a = S[k],
      n = Math.round(log(max(P, 1e-3)) * 40),
      key = `${k}${n}`;
    let A = kept.get(key);
    if (A) return A;
    if (kept.size > 3000) kept.clear();
    P = exp(n / 40);
    const dry = P < a.Pt;
    let lo = 0.3,
      hi = dry ? a.Tm : a.Tc;
    for (let i = 0; i < 44; i++) {
      const T = (lo + hi) / 2;
      if (over(a, T, dry) < P) lo = T;
      else hi = T;
    }
    const Tb = lo;
    A = { a, P, dry, Tb, Tm: dry ? Tb : a.Tm };
    A.h1 = a.cs * A.Tm; // begins to melt, or to go straight into the air
    A.h2 = dry ? A.h1 : a.hl + a.cl * a.Tm;
    A.h3 = dry ? A.h1 : a.hl + a.cl * Tb;
    A.h4 = a.hg + a.cg * Tb;
    kept.set(key, A);
    return A;
  }
  /** the hot gas, only for what gets that hot */
  function table(A) {
    const from = max(A.Tb, 600);
    A.lT = log(TOP / from) / N;
    A.from = from;
    A.H = new Float64Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const T = from * exp(i * A.lT);
      A.H[i] = A.a.hg + A.a.cg * T + torn(A.a, T, A.P);
    }
    return A.H;
  }
  /** energy (J/kg) and pressure → {T, s, l, g, i}: shares that are solid, liquid, gas; ions of its atoms */
  function state(k, h, P, out = {}) {
    const A = at(k, P),
      a = A.a;
    out.i = 0;
    out.x = 0;
    if (h < A.h1) set(out, h / a.cs, 1, 0, 0);
    else if (!A.dry && h < A.h2) {
      const l = (h - A.h1) / (A.h2 - A.h1 || 1);
      set(out, a.Tm, 1 - l, l, 0);
    } else if (!A.dry && h < A.h3) set(out, (h - a.hl) / a.cl, 0, 1, 0);
    else if (h < A.h4) {
      const g = (h - A.h3) / (A.h4 - A.h3 || 1);
      set(out, A.Tb, A.dry ? 1 - g : 0, A.dry ? 0 : 1 - g, g);
    } else {
      let T = (h - a.hg) / a.cg;
      if (T > 600) {
        const H = A.H ?? table(A);
        let lo = 0,
          hi = N;
        if (h <= H[0]) T = min(T, A.from);
        else if (h >= H[N]) T = TOP;
        else {
          while (hi - lo > 1) {
            const m = (lo + hi) >> 1;
            if (H[m] > h) hi = m;
            else lo = m;
          }
          T = A.from * exp((lo + (h - H[lo]) / (H[hi] - H[lo])) * A.lT);
        }
        [out.x, out.i] = apart(a, T, A.P);
      }
      set(out, T, 0, 0, 1);
    }
    return out;
  }
  function set(o, T, s, l, g) {
    o.T = T;
    o.s = s;
    o.l = l;
    o.g = g;
  }
  /** the energy it has at a temperature, J/kg; at a boiling or melting point, before it begins */
  function energy(k, T, P) {
    const A = at(k, P),
      a = A.a;
    if (T <= A.Tm) return a.cs * T;
    if (T <= A.Tb) return a.hl + a.cl * T;
    return a.hg + a.cg * T + (T > 600 ? torn(a, T, A.P) : 0);
  }
  /** what dries off a square metre in a second where the air takes h W/(m² K), kg; as in matter.ts */
  function dries(k, T, P, held, h) {
    const p = vapour(k, T) - held;
    if (!(p > 0) || !(P > 0)) return 0;
    return ((S[k].M * h) / (29.1 * 1.0)) * -log(1 - min(0.95, p / P));
  }
  /** light of a hot body as the eye sees it, [r, g, b, how bright 0…1] */
  function glow(T) {
    const t = min(max(T, 700), 12000) / 100,
      r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332,
      g = t <= 66 ? 99.47 * log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755,
      b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * log(t - 10) - 305.04,
      c = (x) => Math.round(max(0, min(255, x)));
    return [c(r), c(g), c(b), max(0, min(1, (T - 750) / 700))];
  }
  return { S, at, state, energy, vapour, apart, dries, glow, R, P0 };
})();
if (typeof module !== "undefined") module.exports = PhaseCore;
