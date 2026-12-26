// Quarks and the Standard Model, at 1 fm (10⁻¹⁵ m). Units inside: GeV, fm, fm/c.
//   Colour: quarks are held by a tube of colour field with a constant pull (the string of the Lund model).
//   A tube with enough energy snaps by pulling a quark and an antiquark out of the vacuum; a short piece
//   becomes two hadrons, picked by spin and phase space (the cluster model). Energy and momentum are kept
//   to about one part in 10⁴.
//   Decays are not a list: the vertices of the Standard Model are tried on whatever is there, and every
//   final state that is lighter than the parent is allowed, with its rate.
//   Masses of hadrons are measured ones where known, and predicted from their quarks elsewhere.
(() => {
  const HC = 0.1973269804, // GeV fm
    HB = 6.582119569e-25, // GeV s
    FMC = 3.3356409519815e-24, // s
    GF = 1.1663788e-5,
    AEM = 1 / 137.035999,
    SW = 0.2315,
    PI = Math.PI,
    R2 = Math.SQRT2,
    SIG = 0.9, // GeV/fm, the tube's pull
    AS = 0.39; // the strong coupling inside a hadron
  // flavours: the mass free (current) and the mass a quark acts with inside mesons and baryons
  const Q = {
    u: { q: 2 / 3, m: 0.00216, me: 0.308, mb: 0.363, up: 1, g: 1 },
    d: { q: -1 / 3, m: 0.0047, me: 0.308, mb: 0.363, up: 0, g: 1 },
    s: { q: -1 / 3, m: 0.0935, me: 0.483, mb: 0.538, up: 0, g: 2 },
    c: { q: 2 / 3, m: 1.273, me: 1.665, mb: 1.71, up: 1, g: 2 },
    b: { q: -1 / 3, m: 4.183, me: 5.005, mb: 5.04, up: 0, g: 3 },
    t: { q: 2 / 3, m: 172.57, me: 172.57, mb: 172.57, up: 1, g: 3 },
  };
  const CKM = {
    ud: 0.97435,
    us: 0.225,
    ub: 0.00369,
    cd: 0.2249,
    cs: 0.9735,
    cb: 0.0418,
    td: 0.0086,
    ts: 0.0411,
    tb: 0.9991,
  };
  const FREE = {
    e: { n: "e⁻", a: "e⁺", q: -1, m: 0.00051099895, L: 1, col: "#2b6cb0" },
    mu: { n: "μ⁻", a: "μ⁺", q: -1, m: 0.1056583755, L: 1, col: "#2c5282" },
    tau: { n: "τ⁻", a: "τ⁺", q: -1, m: 1.77693, L: 1, col: "#2a4365" },
    nue: { n: "ν_e", a: "ν̄_e", q: 0, m: 0, L: 1, col: "#a0aec0" },
    numu: { n: "ν_μ", a: "ν̄_μ", q: 0, m: 0, L: 1, col: "#a0aec0" },
    nutau: { n: "ν_τ", a: "ν̄_τ", q: 0, m: 0, L: 1, col: "#a0aec0" },
    ph: { n: "γ", a: "γ", q: 0, m: 0, L: 0, self: 1, col: "#d69e2e" },
    W: { n: "W⁺", a: "W⁻", q: 1, m: 80.3692, L: 0, col: "#805ad5" },
    Z: { n: "Z", a: "Z", q: 0, m: 91.188, L: 0, self: 1, col: "#6b46c1" },
    H: { n: "H", a: "H", q: 0, m: 125.2, L: 0, self: 1, col: "#c05621" },
  };
  const LEP = [
    ["e", "nue"],
    ["mu", "numu"],
    ["tau", "nutau"],
  ];
  // ------------------------------------------------------------ hadrons from their quarks
  // measured masses (GeV) and lifetimes (s) or widths (GeV, given as negative): PDG 2024, rounded
  const PDG = {
    "ud̄|0": ["π", 0.13957, 2.6033e-8],
    "ud̄|1": ["ρ", 0.77526, -0.1491],
    "us̄|0": ["K", 0.493677, 1.238e-8],
    "us̄|1": ["K*", 0.89167, -0.0514],
    "ds̄|0": ["K", 0.497611, 8.954e-11],
    "ds̄|1": ["K*", 0.89555, -0.0473],
    "cd̄|0": ["D", 1.86966, 1.033e-12],
    "cd̄|1": ["D*", 2.01026, -8.34e-5],
    "cū|0": ["D", 1.86484, 4.103e-13],
    "cū|1": ["D*", 2.00685, -5.5e-5],
    "cs̄|0": ["D_s", 1.96835, 5.012e-13],
    "cs̄|1": ["D_s*", 2.1122, -1e-6],
    "ub̄|0": ["B", 5.27941, 1.638e-12],
    "db̄|0": ["B", 5.27972, 1.517e-12],
    "ub̄|1": ["B*", 5.32475, -1e-6],
    "db̄|1": ["B*", 5.32475, -1e-6],
    "sb̄|0": ["B_s", 5.36693, 1.52e-12],
    "sb̄|1": ["B_s*", 5.4154, -1e-6],
    "cb̄|0": ["B_c", 6.27447, 5.1e-13],
    "cc̄|0": ["η_c", 2.9841, -0.0305],
    "cc̄|1": ["J/ψ", 3.0969, -9.26e-5],
    "bb̄|0": ["η_b", 9.3987, -0.01],
    "bb̄|1": ["Υ", 9.4604, -5.402e-5],
    π0: ["π", 0.1349768, 8.43e-17],
    eta: ["η", 0.547862, -1.31e-6],
    rho0: ["ρ", 0.77526, -0.1474],
    omega: ["ω", 0.78266, -0.00868],
    phi: ["φ", 1.019461, -0.004249],
    "duu|1": ["p", 0.93827208816, Infinity],
    "ddu|1": ["n", 0.93956542052, 878.4],
    "uuu|3": ["Δ", 1.232, -0.117],
    "duu|3": ["Δ", 1.232, -0.117],
    "ddu|3": ["Δ", 1.232, -0.117],
    "ddd|3": ["Δ", 1.232, -0.117],
    "dsu|1": ["Λ", 1.115683, 2.617e-10],
    "suu|1": ["Σ", 1.18937, 8.018e-11],
    "dds|1": ["Σ", 1.197449, 1.479e-10],
    "dsu|3": ["Σ*", 1.3837, -0.036],
    "suu|3": ["Σ*", 1.38283, -0.0362],
    "dds|3": ["Σ*", 1.3872, -0.0394],
    "ssu|1": ["Ξ", 1.31486, 2.9e-10],
    "dss|1": ["Ξ", 1.32171, 1.639e-10],
    "ssu|3": ["Ξ*", 1.5318, -0.0091],
    "dss|3": ["Ξ*", 1.535, -0.0099],
    "sss|3": ["Ω", 1.67245, 8.21e-11],
    "cdu|1": ["Λ_c", 2.28646, 2.026e-13],
    "bdu|1": ["Λ_b", 5.61957, 1.468e-12],
    "cuu|1": ["Σ_c", 2.45397, -0.00189],
    "cdd|1": ["Σ_c", 2.45375, -0.00183],
    "csu|1": ["Ξ_c", 2.46771, 4.53e-13],
    "cds|1": ["Ξ_c", 2.47044, 1.504e-13],
    "css|1": ["Ω_c", 2.6952, 2.73e-13],
    "ccu|1": ["Ξ_cc", 3.6216, 2.56e-13],
    "buu|1": ["Σ_b", 5.81056, -0.005],
    "bdd|1": ["Σ_b", 5.81564, -0.0053],
    "bsu|1": ["Ξ_b", 5.7919, 1.48e-12],
    "bds|1": ["Ξ_b", 5.797, 1.572e-12],
    "bss|1": ["Ω_b", 6.0458, 1.64e-12],
  };
  // some barred letters exist ready-made: one spelling for all
  for (const k of Object.keys(PDG)) PDG[k.normalize("NFD")] = PDG[k];
  // De Rújula, Georgi and Glashow: the quarks' masses and the pull between their spins
  const HYP_M = 4 * 0.308 ** 2 * 0.159,
    HYP_B = 4 * 0.363 ** 2 * 0.05;
  const mesonMass = (a, b, j) => {
    const [m, n] = [Q[a].me, Q[b].me];
    return m + n + ((j ? 0.25 : -0.75) * HYP_M) / (m * n);
  };
  const baryonMass = (f, j) => {
    // the two most alike quarks are paired: with spin 1, or 0 when all differ
    const s = [...f].sort((a, b) => Q[a].mb - Q[b].mb),
      same = s[0] === s[1] ? [0, 1, 2] : s[1] === s[2] ? [1, 2, 0] : null,
      [i, k, l] = same ?? [0, 1, 2],
      m = s.map((x) => Q[x].mb),
      S = j === 3 ? 3.75 : 0.75,
      pair = same || j === 3 ? 0.25 : -0.75,
      rest = (S - 2.25 - 2 * pair) / 4; // each of the other two pairs
    return (
      m[0] +
      m[1] +
      m[2] +
      HYP_B *
        (pair / (m[i] * m[k]) + rest / (m[i] * m[l]) + rest / (m[k] * m[l]))
    );
  };
  const SUPS = { 2: "⁺⁺", 1: "⁺", 0: "⁰", "-1": "⁻", "-2": "⁻⁻" };
  const over = (n) => n[0] + "̄" + n.slice(1); // an antiparticle's bar
  /** a hadron: f = quark flavours; for a meson [quark, antiquark]; anti turns a baryon over */
  function hadron(f, j, anti = false, kind) {
    const meson = f.length === 2;
    let key,
      m,
      flip = false,
      spec;
    if (meson) {
      let [a, b] = f;
      if (a === b && "uds".includes(a)) {
        key = kind ?? (a === "s" ? (j ? "phi" : "eta") : j ? "rho0" : "π0");
        spec = PDG[key];
      } else {
        const direct = `${a}${b}̄|${j}`,
          other = `${b}${a}̄|${j}`;
        // a B meson holds an anti-b, by convention, so the list has one of each pair
        if (PDG[direct]) spec = PDG[(key = direct)];
        else if (PDG[other]) {
          spec = PDG[(key = other)];
          flip = true;
        }
      }
      m = mesonMass(a, b, j);
    } else {
      key = `${[...f].sort().join("")}|${j}`;
      spec = PDG[key];
      m = baryonMass(f, j);
    }
    const q = meson
      ? Q[f[0]].q - Q[f[1]].q
      : (anti ? -1 : 1) * f.reduce((s, x) => s + Q[x].q, 0);
    const ch = SUPS[Math.round(q)] ?? "";
    let name;
    if (spec) {
      const bare = ["p", "n", "η", "ω", "φ", "J/ψ", "Υ", "η_c", "η_b"].includes(
        spec[0]
      );
      name = spec[0];
      const neutral = Math.round(q) === 0 && f[0] !== f[1];
      if (anti || (meson && flip && neutral)) name = over(name);
      if (!bare) name += ch;
    } else
      name = meson
        ? `${f[0]}${f[1]}̄${j ? "*" : ""}${ch}`
        : `${anti ? "anti-" : ""}${f.join("")}${j === 3 ? "*" : ""}${ch}`;
    return {
      k: "had",
      f,
      j,
      anti,
      kind: key,
      name,
      q: Math.round(q),
      m: spec ? spec[1] : m,
      pred: m,
      known: !!spec,
      life: spec ? (spec[2] < 0 ? HB / -spec[2] : spec[2]) : null,
      B: meson ? 0 : anti ? -1 : 1,
      L: 0,
    };
  }
  const mkFree = (k, anti = false) => ({
    k: "free",
    id: k,
    anti: anti && !FREE[k].self,
    name: anti ? FREE[k].a : FREE[k].n,
    q: FREE[k].q * (anti && !FREE[k].self ? -1 : 1),
    m: FREE[k].m,
    B: 0,
    L: FREE[k].L * (anti ? -1 : 1),
  });
  // ------------------------------------------------------------ rates
  const phase = (r) =>
    r >= 1
      ? 0
      : r <= 0
        ? 1
        : 1 - 8 * r ** 2 + 8 * r ** 6 - r ** 8 - 24 * r ** 4 * Math.log(r);
  const pstar = (M, a, b) =>
    M <= a + b
      ? 0
      : Math.sqrt((M * M - (a + b) ** 2) * (M * M - (a - b) ** 2)) / (2 * M);
  /** beta decay of a hadron into one of nearly its own mass: the electron's spectrum summed */
  function beta(D, ml, V2, Z) {
    if (D <= ml) return 0;
    const N = 400;
    let s = 0;
    for (let i = 0; i < N; i++) {
      const E = ml + ((i + 0.5) / N) * (D - ml),
        p = Math.sqrt(E * E - ml * ml),
        eta = (2 * PI * Z * AEM * E) / p,
        F = Z ? eta / (1 - Math.exp(-eta)) : 1;
      s += F * p * E * (D - E) ** 2;
    }
    // (1 + 3 g_A²) from the neutron's own spin coupling; 1.039 for radiation
    return (
      ((GF * GF * V2 * (1 + 3 * 1.2754 ** 2)) / (2 * PI ** 3)) *
      ((s * (D - ml)) / N) *
      1.039
    );
  }
  const FM = {
    π: 0.1302,
    K: 0.1557,
    D: 0.212,
    D_s: 0.2499,
    B: 0.19,
    B_c: 0.43,
  };
  const V2 = (u, d) => (CKM[u + d] ?? 0) ** 2;
  const upOf = Object.keys(Q).filter((k) => Q[k].up),
    dnOf = Object.keys(Q).filter((k) => !Q[k].up);
  /** what a W (real or not, of charge +1 unless neg) can turn into below mass M */
  function fromW(M, neg) {
    const out = [];
    for (const [l, nu] of LEP)
      if (FREE[l].m < M)
        out.push({
          w: 1,
          m: FREE[l].m,
          lep: [mkFree(l, !neg), mkFree(nu, neg)],
        });
    for (const u of upOf)
      for (const d of dnOf) {
        if (u === "t") continue;
        const f = neg ? [d, u] : [u, d],
          h = hadron(f, 0);
        if (h.m < M) out.push({ w: 3 * V2(u, d), m: h.m, f });
      }
    return out;
  }
  /** every way p can decay, with its rate in GeV; `to` holds particles, or ["pair", f] for a quark pair */
  function channels(p) {
    const out = [],
      M = p.m,
      add = (g, ...to) => g > 0 && out.push({ g, to });
    if (p.k === "free") {
      const id = p.id;
      if (id === "mu" || id === "tau") {
        const nu = mkFree(id === "mu" ? "numu" : "nutau", p.anti),
          G = (GF * GF * M ** 5) / (192 * PI ** 3);
        for (const c of fromW(M, !p.anti)) {
          if (c.lep) add(G * phase(c.m / M), nu, ...c.lep);
          else {
            // to a neutrino and one meson: spin 0 or 1, by spin and room
            const js = [0, 1].map((j) => hadron(c.f, j)),
              // 1.2: gluons the quarks pass to each other
              ws = js.map((h, j) => (2 * j + 1) * pstar(M, h.m, 0)),
              S = ws[0] + ws[1];
            js.forEach((h, j) => add((1.2 * G * c.w * ws[j]) / S, nu, h));
          }
        }
      }
      if (id === "W") {
        const G = (GF * M ** 3) / (6 * R2 * PI);
        for (const [l, nu] of LEP)
          add(G, mkFree(l, !p.anti), mkFree(nu, p.anti));
        for (const u of ["u", "c"])
          for (const d of dnOf)
            add(3 * G * V2(u, d) * 1.039, ["pair", p.anti ? [d, u] : [u, d]]);
      }
      if (id === "Z") {
        const G = (GF * M ** 3) / (6 * R2 * PI),
          g = (T, q) => (T - 2 * q * SW) ** 2 + T * T;
        for (const [l, nu] of LEP) {
          add(G * g(-0.5, -1), mkFree(l), mkFree(l, true));
          add(G * g(0.5, 0), mkFree(nu), mkFree(nu, true));
        }
        for (const f of "udscb")
          add(3 * G * g(Q[f].up ? 0.5 : -0.5, Q[f].q) * 1.039, [
            "pair",
            [f, f],
          ]);
      }
      if (id === "H") {
        const G = (GF * M) / (4 * R2 * PI),
          two = (m) => (1 - (4 * m * m) / (M * M)) ** 1.5,
          // quark masses as the Higgs meets them, at its own energy; 1.24: gluons
          run = { b: 2.79, c: 0.62, s: 0.053 };
        for (const f of "bcs")
          add(3 * G * run[f] ** 2 * 1.24, ["pair", [f, f]]);
        for (const l of ["tau", "mu"])
          add(G * FREE[l].m ** 2 * two(FREE[l].m), mkFree(l), mkFree(l, true));
        const R = (x) =>
            ((3 * (1 - 8 * x + 20 * x * x)) / Math.sqrt(4 * x - 1)) *
              Math.acos((3 * x - 1) / (2 * x ** 1.5)) -
            ((1 - x) / (2 * x)) * (2 - 13 * x + 47 * x * x) -
            1.5 * (1 - 6 * x + 4 * x * x) * Math.log(x),
          K = (m, d) =>
            ((3 * GF * GF * m ** 4 * M) / (16 * PI ** 3)) * d * R((m / M) ** 2);
        const neg = Math.random() < 0.5,
          w = mkFree("W", neg),
          z = mkFree("Z");
        // one of them real, the other already turning into something
        const gw = K(FREE.W.m, 1);
        for (const [l, nu] of LEP)
          add(gw * 0.108, w, mkFree(l, neg), mkFree(nu, !neg));
        add(gw * 0.676, w, ["pair", neg ? ["u", "d"] : ["d", "u"]]);
        const gz = K(FREE.Z.m, 7 / 12 - (10 / 9) * SW + (40 / 27) * SW * SW);
        add(gz * 0.2, z, mkFree("nue"), mkFree("nue", true));
        add(gz * 0.1, z, mkFree("mu"), mkFree("mu", true));
        add(gz * 0.7, z, ["pair", ["d", "d"]]);
        // by loops: two gluons (which start a tube) and two photons
        add(((0.1126 ** 2 * GF * M ** 3) / (36 * R2 * PI ** 3)) * 1.65, [
          "pair",
          ["u", "u"],
          "gg",
        ]);
        add(
          ((AEM ** 2 * GF * M ** 3) / (128 * R2 * PI ** 3)) * 6.48 ** 2,
          mkFree("ph"),
          mkFree("ph")
        );
      }
      return out;
    }
    if (p.k !== "had") return out;
    const meson = p.f.length === 2,
      own = meson && p.f[0] === p.f[1];
    // strong: a quark pair from the vacuum splits it in two, flavour by flavour
    const strong = [];
    for (const x of "uds")
      for (const [A, B] of splits(p, x)) {
        const k = pstar(M, A.m, B.m);
        if (k > 0) strong.push({ g: k * k * k, to: [A, B] });
      }
    if (p.j === (meson ? 1 : 3) && strong.length) {
      const S = strong.reduce((a, c) => a + c.g, 0),
        G = p.life ? HB / p.life : 0.1;
      for (const c of strong) add((G * c.g) / S, ...c.to);
      return out;
    }
    if (own && "uds".includes(p.f[0]) && p.j === 0) {
      // the anomaly: a neutral pion's two photons, from α and f_π alone
      add(
        (AEM ** 2 * M ** 3) / (64 * PI ** 3 * 0.0921 ** 2),
        mkFree("ph"),
        mkFree("ph")
      );
      return out;
    }
    if (own) {
      const G = p.life ? HB / p.life : 1e-4;
      if (p.f[0] === "u" || p.f[0] === "d") {
        // ω: three pions
        add(
          G,
          hadron(["u", "d"], 0),
          hadron(["d", "u"], 0),
          hadron(["u", "u"], 0)
        );
        return out;
      }
      if (p.j === 1)
        for (const l of ["e", "mu", "tau"])
          if (2 * FREE[l].m < M) add(0.03 * G, mkFree(l), mkFree(l, true));
      add(0.9 * G, ["pair", [Math.random() < 0.5 ? "u" : "d", null], "gg"]);
      return out;
    }
    // a spin that can still flip gives its energy to a photon
    if (p.j === (meson ? 1 : 3)) {
      const g = hadron(p.f, meson ? 0 : 1, p.anti);
      if (p.f.some((x, i) => x !== p.f[0]) && g.m < M) {
        add(p.life ? HB / p.life : 1e-6, g, mkFree("ph"));
        return out;
      }
    }
    // weak: one quark turns into another through a W
    if (meson && p.j === 0) {
      const [a, b] = p.f,
        [u, d] = Q[a].up ? [a, b] : [b, a];
      if (Q[u].up && !Q[d].up) {
        const f = FM[PDG[p.kind]?.[0]] ?? 0.2;
        for (const [l, nu] of LEP) {
          const x = (FREE[l].m / M) ** 2;
          if (x < 1)
            add(
              (GF * GF * f * f * V2(u, d) * FREE[l].m ** 2 * M * (1 - x) ** 2) /
                (8 * PI),
              mkFree(l, p.q > 0),
              mkFree(nu, p.q < 0)
            );
        }
      }
    }
    p.f.forEach((f, i) => {
      if (!meson && p.f.indexOf(f) !== i) return; // alike quarks are counted together
      const alike = meson ? 1 : p.f.filter((x) => x === f).length,
        isAnti = meson ? i === 1 : p.anti,
        q = Q[f];
      for (const f2 of q.up ? dnOf : upOf) {
        if (Q[f2].me >= q.me && !(f === "d" && f2 === "u")) continue;
        const v = q.up ? V2(f, f2) : V2(f2, f),
          rest = p.f.slice();
        rest[i] = f2;
        // strange particles that turn into others without leptons do so far faster than
        // the quarks alone would, unless the charge forbids it (measured: the ΔI = ½ rule)
        const quick =
          f === "s" && !p.f.some((x) => "cb".includes(x))
            ? meson && p.q
              ? 0.45
              : 200
            : 1;
        // the W carries off the charge the quark loses
        const lost = (q.q - Q[f2].q) * (isAnti ? -1 : 1);
        for (const j of meson ? [0, 1] : [1, 3]) {
          if (j === 1 && !meson && new Set(rest).size === 1) continue;
          const X = hadron(rest, j, p.anti),
            D = M - X.m;
          if (D <= 0) continue;
          const spin = (meson ? 2 * j + 1 : (j + 1) / 2) / (meson ? 4 : 3);
          for (const c of fromW(D, lost < 0)) {
            if (c.lep) {
              const near = D < 0.35 * M && q.me < 1;
              add(
                near
                  ? beta(
                      D,
                      c.m,
                      v,
                      j === (meson ? 0 : 1) && p.q === 0 ? 1 : 0
                    ) *
                      spin *
                      (meson ? 1 : 3)
                  : ((GF * GF * q.me ** 5) / (192 * PI ** 3)) *
                      v *
                      phase(X.m / M) *
                      alike *
                      spin,
                X,
                ...c.lep
              );
            } else {
              const h = hadron(c.f, 0),
                k = pstar(M, X.m, h.m);
              if (k > 0)
                add(
                  ((GF * GF * q.me ** 5) / (192 * PI ** 3)) *
                    v *
                    c.w *
                    quick *
                    alike *
                    spin *
                    ((2 * k) / M),
                  X,
                  h
                );
              // or the W's quarks trade places with the ones left behind; the
              // colours must match, which strange particles manage half the time
              const [x, y] = c.f,
                left = p.f.slice();
              let M1, M2;
              if (meson) {
                M1 = isAnti ? hadron([x, f2], 0) : hadron([f2, y], 0);
                M2 = isAnti ? hadron([p.f[0], y], j) : hadron([x, p.f[1]], j);
              } else {
                left[i] = p.anti ? y : x;
                if (j === 1 && new Set(left).size === 1) continue;
                M1 = p.anti ? hadron([x, f2], 0) : hadron([f2, y], 0);
                M2 = hadron(left, j, p.anti);
              }
              const k2 = pstar(M, M1.m, M2.m);
              if (k2 > 0)
                add(
                  ((GF * GF * q.me ** 5) / (192 * PI ** 3)) *
                    v *
                    c.w *
                    quick *
                    alike *
                    spin *
                    ((2 * k2) / M) *
                    (f === "s" ? 0.5 : 0.1),
                  M1,
                  M2
                );
            }
          }
        }
      }
    });
    return out;
  }
  /** a hadron split by a new pair x x̄: all the ground-state pairs it can become */
  function splits(p, x) {
    if (p.f.length === 2) {
      const [a, b] = p.f,
        A = a === x && "ud".includes(x) ? ["π0", "eta"] : [undefined],
        B = b === x && "ud".includes(x) ? ["π0", "eta"] : [undefined];
      // two alike neutral pions cannot come from spin 1
      return A.flatMap((k) =>
        B.map((l) => [hadron([a, x], 0, false, k), hadron([x, b], 0, false, l)])
      ).filter(
        // two particles that are each their own antiparticle cannot come from this spin
        ([m, n]) => !(a === b && m.f[0] === m.f[1] && n.f[0] === n.f[1])
      );
    }
    const out = [],
      seen = new Set();
    p.f.forEach((f, i) => {
      if (seen.has(f)) return;
      seen.add(f);
      const rest = p.f.slice();
      rest[i] = x;
      if (new Set(rest).size === 1 && rest[0] !== "s") return;
      const j = new Set(rest).size === 1 ? 3 : 1;
      out.push([hadron(rest, j, p.anti), hadron(p.anti ? [x, f] : [f, x], 0)]);
    });
    return out;
  }
  const rateOf = (p) => channels(p).reduce((s, c) => s + c.g, 0);
  const pickW = (list, w) => {
    let r = Math.random() * list.reduce((s, c) => s + w(c), 0);
    for (const c of list) if ((r -= w(c)) <= 0) return c;
    return list[list.length - 1];
  };
  // ------------------------------------------------------------ motion
  const E = (p) => Math.sqrt(p.px * p.px + p.py * p.py + p.m * p.m);
  /** (E, p) seen from a frame where the parent moves with (PE, Px, Py) and mass M */
  function boost(p, PE, Px, Py, M) {
    const e = E(p),
      dot = p.px * Px + p.py * Py,
      k = dot / (M * (PE + M)) + e / M;
    p.px += k * Px;
    p.py += k * Py;
    return p;
  }
  /** masses m flying apart from rest at M: exact for two, flat phase space for three */
  function scatter(M, ms, ang = 2 * PI * Math.random()) {
    if (ms.length === 2) {
      const k = pstar(M, ms[0], ms[1]);
      return [
        [k * Math.cos(ang), k * Math.sin(ang)],
        [-k * Math.cos(ang), -k * Math.sin(ang)],
      ];
    }
    // two of them as one thing of mass w, which then splits: every w weighed by its room
    const [a, b, m3] = ms,
      lo = a + b,
      T = M - lo - m3,
      top = pstar(M, lo, m3) * pstar(M - m3, a, b);
    let w = lo + T / 2;
    for (let i = 0; i < 500; i++) {
      w = lo + T * Math.random();
      if (Math.random() * top < pstar(M, w, m3) * pstar(w, a, b)) break;
    }
    const [P, R] = scatter(M, [w, m3], ang),
      c = 2 * Math.random() - 1,
      two = scatter(
        w,
        [a, b],
        ang + (Math.random() < 0.5 ? 1 : -1) * Math.acos(c)
      ).map((v, i) => {
        const q = boost(
          { px: v[0], py: v[1], m: ms[i] },
          Math.hypot(w, P[0], P[1]),
          P[0],
          P[1],
          w
        );
        return [q.px, q.py];
      });
    return [...two, R];
  }
  const hue = (i, anti) =>
    (anti
      ? ["#0bc5ea", "#d53f8c", "#d69e2e"]
      : ["#e53e3e", "#38a169", "#3182ce"])[i];
  /** quarks inside a hadron, in its own rest frame, moving under the tube and the 1/r pull */
  function inside(p) {
    const n = p.f.length,
      a0 = 2 * PI * Math.random(),
      c0 = Math.floor(3 * Math.random());
    p.in = p.f.map((f, i) => {
      const a = a0 + (2 * PI * i) / n,
        m = n === 2 ? Q[f].me : Q[f].mb,
        r = 0.42 * (0.35 / m) ** 0.35;
      return {
        f,
        anti: n === 2 ? i === 1 : p.anti,
        col: n === 2 ? c0 : i,
        m,
        x: r * Math.cos(a),
        y: r * Math.sin(a),
        px: 0,
        py: 0,
      };
    });
    // start on a round orbit about the shared centre
    const F = tension(p.in).F;
    p.in.forEach((q, i) => {
      const r = Math.hypot(q.x, q.y),
        f = Math.hypot(...F[i]),
        k = (f * r) / 2,
        pt = Math.sqrt(k * (k + Math.sqrt(k * k + q.m * q.m)) * 1.0);
      q.px = (-q.y / r) * pt * 0.8;
      q.py = (q.x / r) * pt * 0.8;
    });
    let sx = 0,
      sy = 0;
    for (const q of p.in) (sx += q.px), (sy += q.py);
    for (const q of p.in) (q.px -= sx / n), (q.py -= sy / n);
    p.V0 = tension(p.in).V;
    return p;
  }
  /** where three tubes meet: the point with the least total length (Fermat's) */
  function junction(q) {
    if (q.length === 2) return [(q[0].x + q[1].x) / 2, (q[0].y + q[1].y) / 2];
    let x = (q[0].x + q[1].x + q[2].x) / 3,
      y = (q[0].y + q[1].y + q[2].y) / 3;
    for (let i = 0; i < 30; i++) {
      let w = 0,
        sx = 0,
        sy = 0;
      for (const a of q) {
        const d = 1 / Math.max(1e-6, Math.hypot(a.x - x, a.y - y));
        w += d;
        sx += d * a.x;
        sy += d * a.y;
      }
      x = sx / w;
      y = sy / w;
    }
    return [x, y];
  }
  /** Cornell's potential: −(4/3)α_s ħc/r and σr (half the first between quarks of a baryon) */
  function tension(q) {
    const F = q.map(() => [0, 0]),
      n = q.length,
      kc = ((n === 2 ? 4 / 3 : 2 / 3) * AS * HC) / 1,
      J = junction(q);
    let V = 0;
    q.forEach((a, i) => {
      const dx = J[0] - a.x,
        dy = J[1] - a.y,
        r = Math.max(1e-6, Math.hypot(dx, dy));
      V += SIG * r;
      F[i][0] += (SIG * dx) / r;
      F[i][1] += (SIG * dy) / r;
      for (let j = i + 1; j < n; j++) {
        const b = q[j],
          ux = b.x - a.x,
          uy = b.y - a.y,
          d2 = ux * ux + uy * uy + 0.0064, // a quark is smeared over about 0.08 fm
          d = Math.sqrt(d2);
        V -= kc / d;
        const f = kc / (d2 * d);
        F[i][0] += f * ux;
        F[i][1] += f * uy;
        F[j][0] -= f * ux;
        F[j][1] -= f * uy;
      }
    });
    return { F, V, J };
  }
  const QK = {
    name: "Quark",
    view: 7e-15,
    o: { rate: 1.2, snap: 1, anti: false, Ecm: 91.2, live: true },
    p: [], // free particles and hadrons: {x, y (fm), px, py (GeV/c)}
    s: [], // long tubes: {q: [end, end]}
    t: 0, // fm/c
    skipped: 0, // s
    E0: 0,
    log: [],
    items: [
      ...[
        ["proton", "Proton", "uud, held by three tubes; drag a quark out"],
        ["neutron", "Neutron", "udd; decays in about 15 minutes"],
        ["pip", "Pion π⁺", "u and an anti-d"],
        ["kp", "Kaon K⁺", "u and an anti-s"],
        ["lam", "Lambda Λ", "uds"],
        ["dpp", "Delta Δ⁺⁺", "uuu, all spins the same way"],
        ["om", "Omega Ω⁻", "sss"],
        ["jpsi", "J/ψ", "c and its antiquark"],
        ["ups", "Upsilon Υ", "b and its antiquark"],
        ["bplus", "B⁺ meson", "u and an anti-b"],
      ].map(([k, name, help]) => ({ k, name, g: "Hadrons", help })),
      ...Object.keys(Q).map((k) => ({
        k: "q" + k,
        name: {
          u: "Up",
          d: "Down",
          s: "Strange",
          c: "Charm",
          b: "Bottom",
          t: "Top",
        }[k],
        g: "Quarks",
        help:
          k === "t"
            ? "a top and its antiquark: they decay before a tube can form"
            : "no quark can be alone: place three, or watch what its tube does",
      })),
      ...[
        ["e", "Electron"],
        ["mu", "Muon"],
        ["tau", "Tau"],
        ["nue", "Electron neutrino"],
        ["numu", "Muon neutrino"],
        ["nutau", "Tau neutrino"],
      ].map(([k, name]) => ({
        k,
        name,
        g: "Leptons",
        help: "drag to throw it",
      })),
      ...[
        ["ph", "Photon"],
        ["W", "W boson"],
        ["Z", "Z boson"],
        ["H", "Higgs boson"],
      ].map(([k, name]) => ({
        k,
        name,
        g: "Force carriers and the Higgs",
        help: "the ones with mass decay at once",
      })),
      {
        k: "ee",
        name: "Electron–positron collision",
        g: "Collisions",
        help: "what comes out is picked by its cross-section",
      },
    ],
    presets: [],
    hadron,
    free: mkFree,
    clock() {
      const r = this.shared || this.o.rate;
      return `1 s on screen = ${r < 1e4 ? r.toFixed(2) : SB.plain(fmtE(r, 2))} fm/c = ${SB.plain(fmtE(r * FMC, 2))} s`;
    },
    env() {
      return [
        {
          label: "what you put in is antimatter",
          check: true,
          k: "anti",
        },
        {
          label: "speed (fm/c per second)",
          min: 0.05,
          max: 10,
          log: true,
          k: "rate",
          f: (v) => v.toFixed(2),
        },
        {
          label: "collision energy (GeV)",
          min: 2,
          max: 160,
          log: true,
          k: "Ecm",
          f: (v) => v.toFixed(1),
        },
        {
          label: "how easily a tube snaps (per fm of it, per fm/c)",
          min: 0,
          max: 4,
          k: "snap",
          f: (v) => v.toFixed(2),
        },
        {
          label: "view width",
          min: 3e-15,
          max: 6e-14,
          log: true,
          k: "view",
          get: () => this.view,
          set: (v) => (this.view = v),
          f: (v) => SB.si(v, "m"),
        },
        { label: "short-lived particles decay", check: true, k: "live" },
        { label: "Skip to the next decay", button: () => this.skip() },
      ];
    },
    clear() {
      this.p = [];
      this.s = [];
      this.t = 0;
      this.skipped = 0;
      this.log = [];
      this.note = "";
      this.E0 = 0;
      this.pull = null;
    },
    say(t) {
      this.log.unshift(t);
      this.log.length = Math.min(this.log.length, 6);
    },
    put(p, x, y, px = 0, py = 0) {
      // nothing without mass can stand still: it goes at the speed of light, whatever its energy
      if (!p.m && !px && !py) px = 0.5;
      Object.assign(p, { x, y, px, py, trail: [] });
      if (p.k === "had") inside(p);
      p.dies = this.lifeOf(p) < 3e-22 ? this.t + this.gone(p) : Infinity;
      this.p.push(p);
      return p;
    },
    lifeOf(p) {
      if (p.life != null) return p.life;
      const g = rateOf(p);
      return (p.life = g > 0 ? HB / g : Infinity);
    },
    /** a random lifetime, in fm/c on the lab's clock */
    gone(p) {
      return ((SB.expo() * this.lifeOf(p)) / FMC) * (p.m ? E(p) / p.m : 1);
    },
    energy() {
      let e = 0;
      for (const p of this.p) e += E(p) + (p.extra ?? 0);
      for (const s of this.s) e += this.tubeE(s).e;
      return e;
    },
    /** a tube's energy and momentum in the lab; its ends live in its own rest frame */
    tubeE(s) {
      const [a, b] = s.q,
        r = Math.hypot(a.x - b.x, a.y - b.y);
      return { e: Math.hypot(s.M, s.px, s.py), px: s.px, py: s.py, r, M: s.M };
    },
    /** where an end is on the screen: moving tubes look shorter along their way */
    seen(s, q) {
      const P = Math.hypot(s.px, s.py);
      if (!P) return { x: s.x + q.x, y: s.y + q.y };
      const ux = s.px / P,
        uy = s.py / P,
        g = Math.hypot(1, P / s.M),
        l = (q.x * ux + q.y * uy) * (1 / g - 1);
      return { x: s.x + q.x + l * ux, y: s.y + q.y + l * uy };
    },
    /** charge of a tube's end */
    endCharge: (a) => (a.anti ? -1 : 1) * a.f.reduce((t, f) => t + Q[f].q, 0),
    totals() {
      let q = 0,
        B = 0,
        L = 0;
      for (const p of this.p) (q += p.q), (B += p.B), (L += p.L);
      for (const s of this.s)
        for (const a of s.q) {
          const k = a.anti ? -1 : 1;
          q += this.endCharge(a);
          B += (k * a.f.length) / 3;
        }
      return [q, B, L].map((v) => Math.round(v * 1e6) / 1e6 + 0);
    },
    place(k, x, y, dx, dy, dragged) {
      const F = 1e15,
        X = x * F,
        Y = y * F,
        an = this.o.anti,
        // the drag's length is a momentum: the whole view is 5 GeV/c
        [px, py] = dragged
          ? [(dx / this.view) * 5, (dy / this.view) * 5]
          : [0, 0],
        H = {
          proton: [["u", "u", "d"], 1],
          neutron: [["u", "d", "d"], 1],
          lam: [["u", "d", "s"], 1],
          dpp: [["u", "u", "u"], 3],
          om: [["s", "s", "s"], 3],
          pip: [["u", "d"], 0],
          kp: [["u", "s"], 0],
          jpsi: [["c", "c"], 1],
          ups: [["b", "b"], 1],
          bplus: [["u", "b"], 0],
        }[k];
      let msg;
      if (H) {
        const [f, j] = H;
        this.put(
          f.length === 2 ? hadron(an ? [f[1], f[0]] : f, j) : hadron(f, j, an),
          X,
          Y,
          px,
          py
        );
      } else if (k === "qt") {
        const ang = Math.atan2(dy, dx) || 0.4,
          m = Q.t.m,
          M = 2 * m + 20;
        this.topPair(X, Y, M, ang);
      } else if (k[0] === "q" && Q[k[1]]) msg = this.loneQuark(k[1], an, X, Y);
      else if (k === "ee") msg = this.collide(X, Y);
      else if (FREE[k]) {
        this.put(mkFree(k, an), X, Y, px, py);
      }
      this.E0 = this.energy();
      return msg;
    },
    /** a quark on its own: joins others left alone nearby, or its tube makes it a partner */
    loneQuark(f, anti, X, Y) {
      const near = this.p.filter(
        (p) => p.open && p.anti === anti && Math.hypot(p.x - X, p.y - Y) < 3
      );
      const o = near[0];
      if (o) {
        o.fs.push(f);
        if (o.fs.length === 3) {
          this.p = this.p.filter((q) => q !== o);
          const same = new Set(o.fs).size === 1;
          this.put(hadron(o.fs, same ? 3 : 1, anti), o.x, o.y);
          this.say(`Three quarks, one of each colour: ${this.p.at(-1).name}`);
        } else
          this.say("Two quarks: one more of the third colour makes a baryon.");
        return;
      }
      this.p.push({
        k: "open",
        open: true,
        name: "a quark waiting for others",
        fs: [f],
        anti,
        x: X,
        y: Y,
        px: 0,
        py: 0,
        m: 0,
        q: 0,
        B: 0,
        L: 0,
        born: this.t,
        trail: [],
      });
      this.say("A quark alone: add two more beside it, or its tube will snap.");
    },
    topPair(X, Y, M, ang) {
      const [v, w] = scatter(M, [Q.t.m, Q.t.m], ang),
        out = [];
      for (const [k, anti] of [
        [v, false],
        [w, true],
      ]) {
        // t → b W, before anything else can happen: Γ = 1.4 GeV
        const W = mkFree("W", anti),
          b = { f: ["b"], anti, m: Q.b.m, col: 0 },
          [pb, pw] = scatter(Q.t.m, [Q.b.m, W.m]),
          Et = Math.hypot(k[0], k[1], Q.t.m);
        Object.assign(b, { x: X, y: Y, px: pb[0], py: pb[1] });
        boost(b, Et, k[0], k[1], Q.t.m);
        Object.assign(W, { px: pw[0], py: pw[1] });
        boost(W, Et, k[0], k[1], Q.t.m);
        this.put(W, X, Y, W.px, W.py);
        out.push(b);
      }
      this.tube(out[0], out[1]);
      this.say(
        "t → b W⁺ and t̄ → b̄ W⁻, in 5 × 10⁻²⁵ s: no hadron had time to form"
      );
    },
    /** two ends with lab momenta, r apart, become a tube at rest in its own frame */
    tube(a, b, r = 0) {
      if (a.f.length === 1 ? a.anti : !a.anti) [a, b] = [b, a];
      const e = E(a) + E(b) + SIG * r,
        px = a.px + b.px,
        py = a.py + b.py,
        M = Math.sqrt(Math.max(0, e * e - px * px - py * py)),
        // its axis, seen from its rest frame
        [u, v] = [a, b].map((q) =>
          boost({ px: q.px, py: q.py, m: q.m }, e, -px, -py, M)
        ),
        ax = Math.atan2(u.py - v.py, u.px - v.px),
        col = a.col ?? b.col ?? Math.floor(3 * Math.random());
      // the same share of its energy stays in the field
      let R = Math.min((r * M) / e, (0.98 * (M - a.m - b.m)) / SIG);
      R = Math.max(R, 1e-3);
      const T = M - SIG * R,
        k = pstar(Math.max(T, a.m + b.m + 1e-9), a.m, b.m),
        eb = Math.hypot(k, b.m),
        share = (eb + (SIG * R) / 2) / M, // the centre of energy stays at 0
        c = Math.cos(ax),
        n = Math.sin(ax),
        end = (q, d, p) => ({
          f: q.f,
          anti: q.anti,
          m: q.m,
          col,
          x: d * c,
          y: d * n,
          px: p * c,
          py: p * n,
        }),
        s = {
          k: "tube",
          name: "Colour tube",
          q: [end(a, share * R, k), end(b, (share - 1) * R, -k)],
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          px,
          py,
          M,
          age: 0,
        };
      this.s.push(s);
      return s;
    },
    /** e⁺e⁻ → a pair of anything, by its tree-level cross-section through a photon and a Z */
    sigma(f) {
      const s = this.o.Ecm ** 2,
        mz2 = FREE.Z.m ** 2,
        D = (s - mz2) ** 2 + mz2 * 2.4955 ** 2,
        re = (s * (s - mz2)) / D,
        ab = (s * s) / D,
        lep = FREE[f],
        q = lep ? lep.q : Q[f].q,
        T = lep ? (lep.q ? -0.5 : 0.5) : Q[f].up ? 0.5 : -0.5,
        k = 1 / (4 * SW * (1 - SW)),
        ve = -0.5 + 2 * SW,
        ae = -0.5,
        vf = T - 2 * q * SW,
        m = lep ? lep.m : Q[f].me;
      if (2 * m >= this.o.Ecm) return 0;
      const beta = Math.sqrt(1 - (4 * m * m) / s);
      return (
        ((4 * PI) / (3 * s * 128 ** 2)) *
        (lep ? 1 : 3) *
        beta *
        ((3 - beta * beta) / 2) *
        // v and a here are twice the usual halves, so k² carries a factor 4 each way
        (q * q -
          2 * q * (2 * ve) * (2 * vf) * (k / 4) * 1 * re * 1 +
          (4 * ve * ve + 4 * ae * ae) *
            (4 * vf * vf + 4 * T * T) *
            (k / 4) ** 2 *
            ab) *
        0.3893793721e9 // to pb
      );
    },
    collide(X, Y) {
      const list = ["mu", "tau", "nue", "numu", "nutau", ..."udscb"],
        f = pickW(
          list.map((f) => [f, this.sigma(f)]),
          (c) => c[1]
        )[0];
      let c;
      do c = 2 * Math.random() - 1;
      while (Math.random() * 2 > 1 + c * c);
      const ang = Math.acos(c) * (Math.random() < 0.5 ? 1 : -1),
        M = this.o.Ecm,
        lep = FREE[f],
        m = lep ? lep.m : Q[f].m,
        [v, w] = scatter(M, [m, m], ang);
      if (lep) {
        this.put(mkFree(f), X, Y, ...v);
        this.put(mkFree(f, true), X, Y, ...w);
      } else
        this.tube(
          { f: [f], anti: false, m, x: X, y: Y, px: v[0], py: v[1] },
          { f: [f], anti: true, m, x: X, y: Y, px: w[0], py: w[1] }
        );
      this.say(
        `e⁺e⁻ at ${M.toFixed(1)} GeV → ${lep ? `${lep.n} ${lep.a}` : `${f} ${f}̄, and a tube between them`}`
      );
    },
    // ---------------------------------------------------------- tubes
    /** a piece of tube with too little energy to stretch on: two hadrons, by spin and room */
    cluster(s) {
      const T = this.tubeE(s),
        [a, b] = s.q,
        opts = [],
        list = (f1, an1, f2) => {
          // a: quark or antidiquark ends; what is added in the middle joins both
          if (f1.length === 1)
            return [0, 1].map((j) => hadron([f1[0], f2[0]], j));
          return [];
        };
      const meson = a.f.length === 1 && b.f.length === 1;
      const kinds = (f, g) =>
        // an up–antiup or down–antidown pair is a mix: pion or eta, rho or omega
        f === g && "ud".includes(f)
          ? [
              hadron([f, g], 0, false, "π0"),
              hadron([f, g], 0, false, "eta"),
              hadron([f, g], 1, false, "rho0"),
              hadron([f, g], 1, false, "omega"),
            ].map((h) => ((h.w = 0.5), h))
          : [0, 1].map((j) => hadron([f, g], j));
      const baryons = (f, anti) =>
        (new Set(f).size === 1 ? [3] : [1, 3]).map((j) => hadron(f, j, anti));
      const add = (A, B, w) => {
        for (const x of A)
          for (const y of B) {
            const k = pstar(T.M, x.m, y.m),
              sp = (h) => (h.f.length === 2 ? 2 * h.j + 1 : h.j + 1);
            if (k > 0)
              opts.push([
                x,
                y,
                w * (x.w ?? 1) * (y.w ?? 1) * sp(x) * sp(y) * k,
              ]);
          }
      };
      for (const [x, w] of [
        ["u", 1],
        ["d", 1],
        ["s", 0.3],
      ]) {
        const A =
            a.f.length === 1 ? kinds(a.f[0], x) : baryons([...a.f, x], true),
          B = b.f.length === 1 ? kinds(x, b.f[0]) : baryons([...b.f, x], false);
        // ends: a is a quark (or antidiquark), b an antiquark (or diquark)
        add(A, B, w);
        if (meson)
          for (const y of ["u", "d"])
            add(
              baryons([a.f[0], x, y], false),
              baryons([b.f[0], x, y], true),
              0.05 * w
            );
      }
      let out;
      if (opts.length) out = pickW(opts, (o) => o[2]).slice(0, 2);
      else {
        // too light for two: one hadron, and a photon takes the rest
        const h = meson
          ? kinds(a.f[0], b.f[0]).sort((x, y) => x.m - y.m)[0]
          : null;
        if (!h || h.m >= T.M) return false;
        out = [h, mkFree("ph")];
      }
      const ax = Math.atan2(a.y - b.y, a.x - b.x) + (Math.random() - 0.5) * 1.2,
        v = scatter(T.M, [out[0].m, out[1].m], ax),
        A = this.seen(s, a),
        B = this.seen(s, b);
      out.forEach((h, i) => {
        const q = boost(
            { px: v[i][0], py: v[i][1], m: h.m },
            T.e,
            T.px,
            T.py,
            T.M
          ),
          at = i ? B : A;
        this.put(h, 0.7 * at.x + 0.3 * s.x, 0.7 * at.y + 0.3 * s.y, q.px, q.py);
      });
      this.s = this.s.filter((q) => q !== s);
      return true;
    },
    /** the least a tube with these ends can weigh */
    floor(a, b) {
      return a.f.length === 1 && b.f.length === 1
        ? hadron([a.f[0], b.f[0]], 0).m
        : 1.15 + [...a.f, ...b.f].reduce((m, f) => m + Q[f].me - 0.308, 0);
    },
    snap(s, T) {
      const [a, b] = s.q,
        di = Math.random() < 0.2 && a.f.length === 1 && b.f.length === 1,
        r = Math.random() * 2.3,
        x = r < 1 ? "u" : r < 2 ? "d" : "s",
        f = di ? [x, Math.random() < 0.5 ? "u" : "d"] : [x],
        m = f.reduce((q, k) => q + Q[k].me, 0) * (di ? 0.9 : 1),
        pt = 0.25 * gauss(),
        mt = Math.hypot(m, pt),
        gap = (2 * mt) / SIG;
      if (gap > 0.9 * T.r) return;
      const ux = (b.x - a.x) / T.r,
        uy = (b.y - a.y) / T.r,
        at = gap / 2 + Math.random() * (T.r - gap),
        mk = (d, anti, k) => ({
          f,
          anti,
          m,
          x: a.x + ux * (at + d),
          y: a.y + uy * (at + d),
          px: -uy * pt * k,
          py: ux * pt * k,
        }),
        // a is a quark (or antidiquark): next to it goes what completes its colour
        na = mk(-gap / 2, !di, 1),
        nb = mk(gap / 2, di, -1),
        mass = (p, q, d) => {
          const e = E(p) + E(q) + SIG * d;
          return Math.sqrt(
            Math.max(0, e * e - (p.px + q.px) ** 2 - (p.py + q.py) ** 2)
          );
        },
        r1 = at - gap / 2,
        r2 = T.r - at - gap / 2;
      if (
        mass(a, na, r1) < this.floor(a, na) + 0.02 ||
        mass(nb, b, r2) < this.floor(nb, b) + 0.02
      )
        return;
      this.s = this.s.filter((q) => q !== s);
      const e = Math.hypot(s.M, s.px, s.py);
      for (const [u, v, d] of [
        [a, na, r1],
        [nb, b, r2],
      ]) {
        const S = this.tube(u, v, d),
          at = this.seen(s, S);
        // from the old tube's frame to the lab
        const p = boost({ px: S.px, py: S.py, m: S.M }, e, s.px, s.py, s.M);
        Object.assign(S, { x: at.x, y: at.y, px: p.px, py: p.py });
        for (const q of S.q) q.col = a.col;
      }
    },
    stepTube(s, dt) {
      // its own clock runs slow by M/E
      const e = Math.hypot(s.M, s.px, s.py),
        h = (dt * s.M) / e,
        [a, b] = s.q;
      s.x += (s.px / e) * dt;
      s.y += (s.py / e) * dt;
      const push = (k) => {
        const dx = b.x - a.x,
          dy = b.y - a.y,
          r = Math.hypot(dx, dy) || 1e-9,
          f = (SIG * k) / r;
        a.px += f * dx;
        a.py += f * dy;
        b.px -= f * dx;
        b.py -= f * dy;
      };
      push(h / 2);
      for (const q of s.q) {
        const e = E(q);
        q.x += (q.px / e) * h;
        q.y += (q.py / e) * h;
      }
      push(h / 2);
      s.age += h;
    },
    // ---------------------------------------------------------- decays
    decay(p) {
      const list = channels(p);
      if (!list.length) return false;
      const c = pickW(list, (q) => q.g),
        e = E(p),
        names = [];
      // a quark pair is one thing with a mass until it is made: then it is a tube
      const parts = c.to.map((q) => {
        if (!Array.isArray(q)) return q;
        const f = [q[1][0], q[1][1] ?? q[1][0]];
        return { pair: f, m: 0, lo: hadron(f, 0).m * 1.02 + 0.3, gg: q[2] };
      });
      const solid = parts.reduce((s, q) => s + (q.pair ? 0 : q.m), 0);
      for (const q of parts)
        if (q.pair)
          q.m =
            parts.length === 1
              ? p.m
              : q.lo + (p.m - solid - q.lo) * Math.sqrt(Math.random()) * 0.95;
      const v =
        parts.length === 1
          ? [[0, 0]]
          : scatter(
              p.m,
              parts.map((q) => q.m)
            );
      this.p = this.p.filter((q) => q !== p);
      parts.forEach((q, i) => {
        const k = boost(
          { px: v[i][0], py: v[i][1], m: q.m },
          e,
          p.px,
          p.py,
          p.m
        );
        if (q.pair) {
          const [f, g] = q.pair,
            ms = [Q[f].m, Q[g].m],
            w = scatter(q.m, ms),
            eq = Math.hypot(q.m, k.px, k.py),
            ends = w.map((o, n) =>
              Object.assign(
                boost({ px: o[0], py: o[1], m: ms[n] }, eq, k.px, k.py, q.m),
                { f: [n ? g : f], anti: !!n, x: p.x, y: p.y }
              )
            );
          this.tube(...ends);
          names.push(q.gg ? "g g" : `${f} ${g}̄`);
        } else {
          this.put(q, p.x, p.y, k.px, k.py);
          names.push(q.name);
        }
      });
      this.say(`${p.name} → ${names.join(" + ")}`);
      return true;
    },
    skip() {
      // the next thing due, each on its own random clock
      let best = null,
        bt = Infinity;
      for (const p of this.p) {
        if (p.open) continue;
        const L = this.lifeOf(p);
        if (!isFinite(L)) continue;
        const t = SB.expo() * L * (p.m ? E(p) / p.m : 1);
        if (t < bt) [bt, best] = [t, p];
      }
      if (!best) {
        this.say("Nothing here can decay.");
        return;
      }
      this.skipped += bt;
      this.decay(best);
    },
    /** a hadron with a quark pulled out: the tube's extra energy, and what it can become */
    stretch(p) {
      return tension(p.in).V - p.V0;
    },
    settle(p, snap) {
      const M = p.m + p.extra,
        opts = [];
      for (const x of "uds")
        for (const [A, B] of splits(p, x)) {
          const k = pstar(M, A.m, B.m);
          if (k > 0) opts.push([A, B, k * (x === "s" ? 0.3 : 1)]);
        }
      if (snap && !opts.length) return false;
      const J = junction(p.in),
        far = p.in.reduce((a, q) =>
          Math.hypot(q.x - J[0], q.y - J[1]) >
          Math.hypot(a.x - J[0], a.y - J[1])
            ? q
            : a
        ),
        ground = hadron(
          p.f,
          p.j,
          p.anti,
          p.f.length === 2 && p.f[0] === p.f[1] && "uds".includes(p.f[0])
            ? p.kind
            : undefined
        ),
        out = opts.length
          ? pickW(opts, (o) => o[2]).slice(0, 2)
          : [ground, mkFree("ph")],
        ang = Math.atan2(J[1] - far.y, J[0] - far.x),
        v = scatter(M, [out[0].m, out[1].m], ang),
        e = Math.hypot(M, p.px, p.py);
      this.p = this.p.filter((q) => q !== p);
      out.forEach((h, i) => {
        const k = boost({ px: v[i][0], py: v[i][1], m: h.m }, e, p.px, p.py, M),
          at = i ? far : { x: J[0], y: J[1] };
        this.put(h, p.x + at.x * 0.8, p.y + at.y * 0.8, k.px, k.py);
      });
      this.pull = null;
      if (this.sel === p) this.sel = null;
      this.say(
        opts.length
          ? `The tube snapped: ${p.name} → ${out[0].name} + ${out[1].name}. No quark came out alone.`
          : `Let go: ${p.name} shed the energy as a photon`
      );
      return true;
    },
    step(dt) {
      const T = dt * (this.shared || this.o.rate),
        // beside slow nuclei the clock runs far faster than quarks turn: what moves inside is a
        // picture of a cloud, and shows at most this much of its motion
        inner = Math.min(T, 0.5),
        n = Math.max(1, Math.ceil(inner / 0.004)),
        h = T / n;
      for (let i = 0; i < n; i++) {
        for (const s of this.s) this.stepTube(s, h);
        for (const p of this.p) {
          if (p.open) continue;
          const e = E(p) + (p.extra ?? 0);
          p.x += (p.px / e) * h;
          p.y += (p.py / e) * h;
          if (p.in && !(this.pull?.p === p)) this.stepIn(p, inner / n);
        }
        this.t += h;
      }
      for (const s of [...this.s]) {
        const E1 = this.tubeE(s);
        if (E1.M < 2.2) {
          if (s.age > 0.6) this.cluster(s);
        } else if (
          Math.random() <
          1 - Math.exp((-this.o.snap * E1.r * T * E1.M) / E1.e)
        )
          this.snap(s, E1);
      }
      if (this.o.live)
        for (const p of [...this.p]) if (this.t > p.dies) this.decay(p);
      for (const p of [...this.p]) {
        // while the next quark is in the hand, the ones put down wait for it
        if (p.open && /^quark:q[a-z]$/.test(tool ?? "")) p.born = this.t;
        if (p.open && this.t - p.born > 3) {
          // nobody came: the tube finds it a partner
          this.p = this.p.filter((q) => q !== p);
          const x = Math.random() < 0.5 ? "u" : "d";
          for (const f of p.fs)
            this.put(hadron(p.anti ? [x, f] : [f, x], 0), p.x, p.y);
          this.say(
            `Its tube snapped, and the vacuum gave it a partner: ${this.p.at(-1).name}`
          );
          this.E0 = this.energy();
        }
      }
      if (this.pull) {
        const { p, at } = this.pull;
        const far = Math.max(...p.in.map((q) => Math.hypot(q.x, q.y)));
        if (
          this.o.snap &&
          far > 1 &&
          Math.random() < 1 - Math.exp(-this.o.snap * far * T)
        )
          this.settle(p, true);
        else if (performance.now() - at > 260) {
          if (p.extra > 0.02) this.settle(p, false);
          else {
            p.extra = 0;
            this.pull = null;
            inside(p);
          }
        }
      }
      // what has left for good
      const W = (this.wide || this.view) * 1e15;
      this.p = this.p.filter((p) => {
        const out = Math.hypot(p.x, p.y) > 2.2 * W;
        if (out) this.E0 -= E(p) + (p.extra ?? 0);
        return !out;
      });
      this.s = this.s.filter((s) => {
        const out = Math.hypot(s.x, s.y) > 3 * W;
        if (out) this.E0 -= this.tubeE(s).e;
        return !out;
      });
      for (const p of this.p) {
        p.trail.push([p.x, p.y]);
        if (p.trail.length > 90) p.trail.shift();
      }
    },
    stepIn(p, h) {
      const q = p.in,
        F = tension(q).F;
      q.forEach((a, i) => {
        a.px += (F[i][0] * h) / 2;
        a.py += (F[i][1] * h) / 2;
        const e = E(a);
        a.x += (a.px / e) * h;
        a.y += (a.py / e) * h;
      });
      const G = tension(q).F;
      q.forEach((a, i) => {
        a.px += (G[i][0] * h) / 2;
        a.py += (G[i][1] * h) / 2;
      });
      // a gluon passes now and then, and two quarks trade colours
      if (Math.random() < h * 0.8) {
        if (q.length === 3) {
          const i = Math.floor(3 * Math.random()),
            j = (i + 1) % 3;
          [q[i].col, q[j].col] = [q[j].col, q[i].col];
        } else q[0].col = q[1].col = Math.floor(3 * Math.random());
      }
    },
    pick(x, y, s) {
      const X = x * 1e15,
        Y = y * 1e15,
        S = s / 1e15;
      this.grab = null;
      let best = null,
        bd = Infinity;
      for (const p of this.p) {
        if (p.in)
          p.in.forEach((q, i) => {
            const d = Math.hypot(p.x + q.x - X, p.y + q.y - Y);
            // the ball itself: far off, where three lie within a finger's width, the whole is held
            if (
              S > 34 &&
              d < Math.max(9, Math.min(17, 0.15 * S)) / S &&
              d < bd
            ) {
              [best, bd] = [p, d];
              this.grab = i;
            }
          });
        const d = Math.hypot(p.x - X, p.y - Y);
        if (d < Math.max(12 / S, p.in ? 0.75 : 0) && best !== p && d < bd) {
          [best, bd] = [p, d];
          this.grab = null;
        }
      }
      return best;
    },
    /** dragging a quark stretches its tube; dragging the rest moves the whole */
    move(p, x, y) {
      const X = x * 1e15,
        Y = y * 1e15;
      if (!this.p.includes(p)) return;
      if (this.grab == null || !p.in) {
        p.x = X;
        p.y = Y;
        return;
      }
      const e1 = p.extra ?? 0;
      p.in[this.grab].x = X - p.x;
      p.in[this.grab].y = Y - p.y;
      p.extra = Math.max(0, this.stretch(p));
      this.E0 += p.extra - e1; // the work of the hand
      this.pull = { p, at: performance.now() };
    },
    remove(p) {
      this.p = this.p.filter((q) => q !== p);
      this.E0 = this.energy();
    },
    dragLabel(dx, dy) {
      return `p = ${((Math.hypot(dx, dy) / this.view) * 5).toFixed(2)} GeV/c`;
    },
    props(p) {
      if (p.open) return [];
      const own =
        p.k === "had"
          ? p.f.length === 2 && p.f[0] === p.f[1]
          : FREE[p.id]?.self; // it is its own antiparticle
      return [
        ...(own
          ? []
          : [
              {
                label: "it is antimatter",
                check: true,
                get: () =>
                  p.k === "had" && p.f.length === 2 ? !!p.over : p.anti,
                set: (v) => {
                  const q =
                    p.k !== "had"
                      ? mkFree(p.id, v)
                      : p.f.length === 2
                        ? hadron([p.f[1], p.f[0]], p.j)
                        : hadron(p.f, p.j, v);
                  Object.assign(p, q, { over: v });
                  if (p.k === "had") inside(p);
                  this.E0 = this.energy();
                },
              },
            ]),
        { label: "Let it decay now", button: () => this.decay(p) },
        {
          label: "Stop it",
          button: () => {
            if (p.m) p.px = p.py = 0;
            this.E0 = this.energy();
          },
        },
      ];
    },
    fieldsOf() {
      const seg = [];
      for (const p of this.p)
        if (p.in) {
          const J = junction(p.in);
          for (const q of p.in) {
            // the field leaves a quark and enters an antiquark
            const a = [p.x + q.x, p.y + q.y],
              b = [p.x + J[0], p.y + J[1]];
            seg.push(q.anti ? [...b, ...a] : [...a, ...b]);
          }
        }
      for (const s of this.s) {
        const [a, b] = s.q.map((q) => this.seen(s, q));
        seg.push([a.x, a.y, b.x, b.y]);
      }
      if (!seg.length) return [];
      return [
        {
          name: "colour field",
          col: "183,121,31",
          f: (x, y) => {
            const X = x * 1e15,
              Y = y * 1e15;
            let fx = 0,
              fy = 0;
            for (const [a, b, c, d] of seg) {
              const [r] = SB.segDist(X, Y, a, b, c, d),
                L = Math.hypot(c - a, d - b) || 1,
                w = Math.exp((-r * r) / (2 * 0.3 ** 2)); // a tube about 0.7 fm across
              fx += ((c - a) / L) * w;
              fy += ((d - b) / L) * w;
            }
            return [fx, fy];
          },
        },
      ];
    },
    draw(c, W, H, s) {
      const P0 = SB.P(W, H, s / 1e15),
        S = s / 1e15,
        band = (a, b, col) => {
          for (const [w, al] of [
            [0.34, 0.12],
            [0.2, 0.2],
            [0.07, 0.55],
          ]) {
            c.strokeStyle = col;
            c.globalAlpha = al;
            c.lineWidth = Math.max(1, w * S);
            c.lineCap = "round";
            c.beginPath();
            c.moveTo(...a);
            c.lineTo(...b);
            c.stroke();
          }
          c.globalAlpha = 1;
        },
        quark = (x, y, f, anti, col, R = 0.13) => {
          const r = Math.max(5, Math.min(15, R * S)),
            k = hue(col, anti);
          c.fillStyle = k;
          c.beginPath();
          c.arc(x, y, r, 0, 7);
          c.fill();
          c.strokeStyle = "#1a202c";
          c.lineWidth = 1;
          c.stroke();
          if (r > 6 && SB.show.labels) {
            c.fillStyle = "#fff";
            c.font = `600 ${Math.round(r * 1.25)}px system-ui`;
            c.textAlign = "center";
            c.fillText(f, x, y + r * 0.42);
            if (anti)
              c.fillRect(
                x - r * 0.35,
                y - r * ("ucs".includes(f) ? 0.42 : 0.68),
                r * 0.7,
                1.3
              );
            c.textAlign = "left";
          }
        };
      for (const p of this.p) {
        if (p.trail.length > 2 && (p.px || p.py)) {
          c.strokeStyle = "rgba(113,128,150,.45)";
          c.lineWidth = 1;
          if (p.id?.startsWith("nu")) c.setLineDash([3, 4]);
          c.beginPath();
          if (p.id === "ph") {
            // a photon leaves a wave
            c.strokeStyle = "rgba(214,158,46,.9)";
            const n = Math.hypot(p.px, p.py) || 1,
              nx = -p.py / n,
              ny = p.px / n;
            p.trail.forEach(([x, y], i) => {
              const w = 0.05 * Math.sin(i * 0.9),
                q = P0(x + nx * w, y + ny * w);
              i ? c.lineTo(...q) : c.moveTo(...q);
            });
          } else
            p.trail.forEach(([x, y], i) =>
              i ? c.lineTo(...P0(x, y)) : c.moveTo(...P0(x, y))
            );
          c.stroke();
          c.setLineDash([]);
        }
      }
      for (const t of this.s) {
        const [a, b] = t.q.map((q) => this.seen(t, q)),
          A = P0(a.x, a.y),
          B = P0(b.x, b.y);
        band(A, B, "#d69e2e");
        for (const e of t.q)
          e.f.forEach((f, i) => {
            const at = this.seen(t, e),
              [x, y] = P0(at.x + 0.12 * i, at.y);
            quark(x, y, f, e.anti, (e.col + i) % 3 || 0);
          });
      }
      const many = this.p.length > 14;
      for (const p of this.p) {
        const [x, y] = P0(p.x, p.y);
        if (p.open) {
          p.fs.forEach((f, i) => quark(x + i * 18, y, f, p.anti, i));
          // its field has nowhere to end
          for (let i = 0; i < 8; i++) {
            const a = (i * PI) / 4;
            band(
              [x, y],
              [x + Math.cos(a) * 34, y + Math.sin(a) * 34],
              "rgba(214,158,46,.5)"
            );
          }
          continue;
        }
        if (p.in) {
          const J = P0(p.x + junction(p.in)[0], p.y + junction(p.in)[1]);
          const R =
            p.extra > 0
              ? 0.3
              : Math.max(...p.in.map((q) => Math.hypot(q.x, q.y)));
          c.fillStyle = "rgba(237,137,54,.10)";
          c.strokeStyle = p === this.sel ? "#3182ce" : "rgba(192,86,33,.45)";
          c.lineWidth = p === this.sel ? 2 : 1;
          if (!(p.extra > 0)) {
            c.beginPath();
            c.arc(x, y, Math.max(7, (R + 0.22) * S), 0, 7);
            c.fill();
            c.stroke();
          }
          for (const q of p.in) band(P0(p.x + q.x, p.y + q.y), J, "#d69e2e");
          for (const q of p.in)
            quark(...P0(p.x + q.x, p.y + q.y), q.f, q.anti, q.col);
          SB.text(
            c,
            p.name,
            x + (R + 0.24) * S * 0.75 + 3,
            y - (R + 0.24) * S * 0.75 - 2,
            "#2d3748",
            many ? 11 : 13
          );
          if (p.extra > 0)
            SB.text(
              c,
              `+${p.extra.toFixed(2)} GeV in the tubes`,
              x + 14,
              y + 30,
              "#9c4221",
              12
            );
        } else {
          const F = FREE[p.id],
            r =
              p.m > 50 ? 13 : p.id.startsWith("nu") || p.id === "ph" ? 3.5 : 6;
          c.fillStyle = F.col;
          c.beginPath();
          c.arc(x, y, r, 0, 7);
          c.fill();
          if (p === this.sel) {
            c.strokeStyle = "#3182ce";
            c.lineWidth = 2;
            c.stroke();
          }
          SB.text(c, p.name, x + r + 3, y - 5, F.col, 13);
        }
      }
      this.log.forEach((t, i) => {
        c.globalAlpha = 1 - i * 0.15;
        SB.text(c, t, 14, 92 + 18 * i, i ? "#4a5568" : "#9c4221", i ? 12 : 14);
      });
      c.globalAlpha = 1;
    },
    /** energy levels of a heavy quark and its antiquark in Cornell's potential */
    levels(f) {
      const kap = 0.52,
        a = 2.34, // GeV⁻¹
        m = f === "b" ? 5.17 : 1.84,
        N = 3000,
        rm = f === "b" ? 14 : 20,
        h = rm / N,
        solve = (l, n) => {
          let lo = -3,
            hi = 4;
          for (let it = 0; it < 50; it++) {
            const e = (lo + hi) / 2;
            // u'' = [m (V − E) + l(l+1)/r²] u, by Numerov; count the nodes
            let u0 = 0,
              u1 = 1e-9,
              nodes = 0;
            const g = (r) =>
              m * (-kap / r + r / (a * a) - e) + (l * (l + 1)) / (r * r);
            let g0 = 0,
              g1 = g(h);
            for (let i = 2; i <= N; i++) {
              const g2 = g(i * h),
                w = (h * h) / 12,
                u2 =
                  (2 * u1 * (1 + 5 * w * g1) - u0 * (1 - w * g0)) /
                  (1 - w * g2);
              if (u2 * u1 < 0) nodes++;
              u0 = u1;
              u1 = u2;
              g0 = g1;
              g1 = g2;
              if (Math.abs(u1) > 1e100) (u1 /= 1e100), (u0 /= 1e100);
            }
            nodes > n ? (hi = e) : (lo = e);
          }
          return (lo + hi) / 2;
        };
      const s1 = solve(0, 0);
      return { d2S: solve(0, 1) - s1, d1P: solve(1, 0) - s1 };
    },
    readout() {
      const [q, B, L] = this.totals(),
        e = this.energy();
      let h = `<h3>Quarks and the Standard Model</h3><table>
        <tr><td>particles · tubes</td><td class="num">${this.p.length} · ${this.s.length}</td></tr>
        <tr><td>energy in view</td><td class="num">${e.toFixed(4)} GeV</td></tr>
        <tr><td>energy gained or lost</td><td class="num">${fmtE(e - this.E0, 1)} GeV</td></tr>
        <tr><td>charge · baryon number · lepton number</td><td class="num">${q} · ${B} · ${L}</td></tr>
        <tr><td>time</td><td class="num">${SB.si(this.t * FMC + this.skipped, "s")}</td></tr></table>`;
      const p = this.p.includes(this.sel) ? this.sel : null;
      if (p && !p.open) {
        const life = this.lifeOf(p),
          ch = channels(p).sort((a, b) => b.g - a.g),
          S = ch.reduce((s, c) => s + c.g, 0),
          name = (t) =>
            Array.isArray(t)
              ? t[2]
                ? "two gluons"
                : `${t[1][0]} ${t[1][1]}̄`
              : t.name,
          merged = new Map();
        for (const c of ch) {
          const k = c.to.map(name).join(" ");
          merged.set(k, (merged.get(k) ?? 0) + c.g);
        }
        h += `<h3><span class="nm">${SB.html(p.name)}</span></h3><table>
          ${
            p.k === "had"
              ? `<tr><td>made of</td><td class="num">${SB.html(p.in.map((q) => q.f + (q.anti ? "̄" : "")).join(" "))}</td></tr>
          <tr><td>mass predicted from its quarks and spins</td><td class="num">${(1000 * p.pred).toFixed(0)} MeV</td></tr>`
              : ""
          }
          <tr><td>mass${p.k === "had" ? (p.known ? " measured" : " used (no measurement here)") : ""}</td><td class="num">${p.m < 1 ? `${+(1000 * p.m).toPrecision(6)} MeV` : `${+p.m.toPrecision(7)} GeV`}</td></tr>
          <tr><td>charge · speed</td><td class="num">${p.q} · ${(Math.hypot(p.px, p.py) / (E(p) || 1)).toFixed(4)} c</td></tr>
          <tr><td>mean life${p.k === "had" && p.known ? " measured" : ""}</td><td class="num">${isFinite(life) ? SB.plain(fmtE(life, 3)) + " s" : "does not decay"}</td></tr>
          ${S && FIRM(p) ? `<tr><td>mean life from the vertices</td><td class="num">${SB.plain(fmtE(HB / S, 3))} s</td></tr>` : ""}</table>`;
        if (merged.size) {
          h += `<h3>What the rules let it become</h3><table>`;
          for (const [k, g] of [...merged].slice(0, 8))
            h += `<tr><td>${SB.html(k)}</td><td class="num">${((100 * g) / S).toPrecision(3)} %</td></tr>`;
          h += `</table>`;
        }
        if (p.k === "had" && p.f[0] === p.f[1] && "cb".includes(p.f[0])) {
          const V = (this.lv ??= {}),
            l = (V[p.f[0]] ??= this.levels(p.f[0])),
            meas = p.f[0] === "c" ? [0.6056, 0.4568] : [0.5722, 0.4551];
          h += `<h3>Its excited states, from the potential alone</h3><table>
            <tr><td>2S above 1S (measured)</td><td class="num">${(1000 * l.d2S).toFixed(0)} (${(1000 * meas[0]).toFixed(0)}) MeV</td></tr>
            <tr><td>1P above 1S (measured)</td><td class="num">${(1000 * l.d1P).toFixed(0)} (${(1000 * meas[1]).toFixed(0)}) MeV</td></tr></table>`;
        }
      }
      return (
        h +
        `<p class="note">Quarks inside a hadron really are a quantum cloud; here they move as particles do under the same forces, to show them. A decay happens only if charge, baryon number, lepton number and energy allow it, and the shares follow each rate. Shares for hadrons are estimates; rates for leptons, W, Z and H are good to a few percent.</p>`
      );
    },
    eqs() {
      const L = [
        [
          "Force between a quark and an antiquark (Cornell)",
          String.raw`V\left(r\right)=-\frac{4}{3}\frac{\alpha_{s}\hbar c}{r}+\sigma r,\qquad\sigma\approx0.9\ \mathrm{GeV/fm}`,
        ],
        [
          "The strong force's own law (QCD)",
          String.raw`\mathcal{L}=-\frac{1}{4}G_{\mu\nu}^{a}G_{a}^{\mu\nu}+\sum_{f}\bar{q}_{f}\left(i\gamma^{\mu}D_{\mu}-m_{f}\right)q_{f}`,
        ],
        [
          "Energy and momentum of a tube with its ends",
          String.raw`E=\sum_{i}\sqrt{p_{i}^{2}c^{2}+m_{i}^{2}c^{4}}+\sigma r,\qquad\frac{d\vec{p}_{i}}{dt}=\pm\sigma\hat{r}`,
        ],
        [
          "Mass of a meson from its quarks",
          String.raw`M=m_{1}+m_{2}+A\frac{\vec{S}_{1}\cdot\vec{S}_{2}}{m_{1}m_{2}}`,
        ],
      ];
      const p = this.p.includes(this.sel) ? this.sel : null;
      if (p?.id === "W" || p?.id === "Z")
        L.push([
          "Rate of W and Z decays",
          String.raw`\Gamma\left(W\to f\bar{f}'\right)=N_{c}\left|V_{ff'}\right|^{2}\frac{G_{F}m_{W}^{3}}{6\sqrt{2}\pi},\qquad\Gamma\left(Z\to f\bar{f}\right)=N_{c}\frac{G_{F}m_{Z}^{3}}{6\sqrt{2}\pi}\left(g_{V}^{2}+g_{A}^{2}\right)`,
        ]);
      else if (p?.id === "H")
        L.push([
          "Rate of the Higgs into fermions",
          String.raw`\Gamma\left(H\to f\bar{f}\right)=N_{c}\frac{G_{F}m_{f}^{2}m_{H}}{4\sqrt{2}\pi}\left(1-\frac{4m_{f}^{2}}{m_{H}^{2}}\right)^{3/2}`,
        ]);
      else
        L.push([
          "Rate of a decay through a W",
          String.raw`\Gamma=\frac{G_{F}^{2}m^{5}}{192\pi^{3}}\left|V\right|^{2}I\left(\frac{m'}{m}\right),\qquad\tau=\frac{\hbar}{\Gamma}`,
        ]);
      return L;
    },
  };
  // rates worked out from first principles well enough to set beside a measurement
  const FIRM = (p) =>
    p.k === "free" || ["ddu|1", "π0", "ud̄|0"].includes(p.kind);
  QK.presets = [
    [
      "A proton, a neutron and a pion (drag a quark out)",
      () => {
        QK.clear();
        QK.view = 7e-15;
        QK.o.rate = 0.35;
        QK.put(hadron(["u", "u", "d"], 1), -1.6, 0);
        QK.put(hadron(["u", "d", "d"], 1), 1.3, 0.6);
        QK.put(hadron(["u", "d"], 0), 0.6, -1.4);
        QK.E0 = QK.energy();
      },
    ],
    [
      "Two jets: a tube snaps again and again",
      () => {
        QK.clear();
        QK.view = 2.6e-14;
        QK.o.rate = 2;
        QK.tube(
          { f: ["u"], anti: false, m: Q.u.m, x: 0, y: 0, px: 12, py: 3 },
          { f: ["u"], anti: true, m: Q.u.m, x: 0, y: 0, px: -12, py: -3 }
        );
        QK.say("e⁺e⁻ → u ū, and a tube between them");
        QK.E0 = QK.energy();
      },
    ],
    [
      "A neutron decays (press Skip)",
      () => {
        QK.clear();
        QK.view = 7e-15;
        QK.o.rate = 0.6;
        QK.sel = QK.put(hadron(["u", "d", "d"], 1), 0, 0);
        QK.E0 = QK.energy();
      },
    ],
    [
      "A Higgs boson decays (press Skip)",
      () => {
        QK.clear();
        QK.view = 2.6e-14;
        QK.o.rate = 2;
        QK.sel = QK.put(mkFree("H"), 0, 0);
        QK.E0 = QK.energy();
      },
    ],
    [
      "A top quark and its antiquark",
      () => {
        QK.clear();
        QK.view = 3e-14;
        QK.o.rate = 2;
        QK.topPair(0, 0, 365, 0.5);
        QK.E0 = QK.energy();
      },
    ],
    [
      "Charm and bottom: levels from the potential",
      () => {
        QK.clear();
        QK.view = 5e-15;
        QK.o.rate = 0.35;
        QK.put(hadron(["b", "b"], 1), 1, 0);
        QK.sel = QK.put(hadron(["c", "c"], 1), -1, 0);
        QK.E0 = QK.energy();
      },
    ],
    [
      "One of every kind",
      () => {
        QK.clear();
        QK.view = 9e-15;
        QK.o.rate = 0.35;
        QK.o.live = false;
        ["e", "mu", "tau"].forEach((k, i) =>
          QK.put(mkFree(k), -3.6, 1.6 - i * 0.9)
        );
        ["nue", "numu", "nutau"].forEach((k, i) =>
          QK.put(mkFree(k), -2.6, 1.6 - i * 0.9)
        );
        ["ph", "W", "Z", "H"].forEach((k, i) =>
          QK.put(mkFree(k), 3.4, 1.7 - i * 0.9)
        );
        QK.put(hadron(["u", "d", "s"], 1), -0.9, 1);
        QK.put(hadron(["c", "s"], 0), 0.8, 1);
        QK.put(hadron(["d", "b"], 0), -0.9, -1);
        QK.put(hadron(["s", "s", "s"], 3), 0.8, -1);
        QK.E0 = QK.energy();
      },
    ],
  ];
  QK.make = { hadron, mkFree, channels, rateOf, HB };
  SB.quark = QK;
})();
