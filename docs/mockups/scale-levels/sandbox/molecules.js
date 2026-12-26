// Molecules: classical molecular dynamics in a 10 nm box, in the units MD codes use (nm, ps, u, kJ/mol).
// Every pair of atoms in different molecules feels Lennard-Jones (Lorentz–Berthelot mixing) and
// Coulomb, summed over all pairs with no cutoff. Molecules are rigid where real ones nearly are
// (bond lengths held by RATTLE), chains bend with a harmonic angle. Walls push with a smooth WCA
// repulsion, so energy is kept; hot and cold walls are thin Langevin layers at their own temperature.
(() => {
  const kB = 0.00831446261815324, // kJ/mol/K
    KCOUL = 138.935458, // kJ/mol nm / e²
    VNM = 96.4853321; // 1 V/nm on a charge e, in kJ/mol/nm
  const AT = {
    He: { s: 0.2556, e: 0.0849, m: 4.0026, col: ["#fff5f7", "#d53f8c"] },
    Ne: { s: 0.2749, e: 0.296, m: 20.18, col: ["#fff5f5", "#e53e3e"] },
    Ar: { s: 0.3405, e: 0.9961, m: 39.948, col: ["#ebf8ff", "#3182ce"] },
    Kr: { s: 0.36, e: 1.4218, m: 83.798, col: ["#f0fff4", "#38a169"] },
    Xe: { s: 0.41, e: 1.8375, m: 131.293, col: ["#faf5ff", "#805ad5"] },
    CH4: { s: 0.373, e: 1.2305, m: 16.043, col: ["#f7fafc", "#4a5568"] },
    Na: { s: 0.2439, e: 0.36585, m: 22.99, q: 1, col: ["#fffaf0", "#dd6b20"] },
    Cl: {
      s: 0.4478,
      e: 0.14891,
      m: 35.453,
      q: -1,
      col: ["#f0fff4", "#2f855a"],
    },
    N: { s: 0.331, e: 0.29932, m: 14.007, col: ["#ebf4ff", "#434190"] },
    O: { s: 0.302, e: 0.4074, m: 15.999, col: ["#fff5f5", "#c53030"] },
    Ow: {
      s: 0.315061,
      e: 0.636386,
      m: 15.9994,
      q: -0.834,
      col: ["#fff5f5", "#e53e3e"],
    },
    Hw: { s: 0.04, e: 0.192, m: 1.008, q: 0.417, col: ["#ffffff", "#a0aec0"] },
    // Mercedes-Benz water (Ben-Naim; Silverstein, Haymet and Dill): a disc with three arms that bond,
    // the model of water made for flat worlds. Lengths from the real hydrogen bond, energy set by ice's 273 K
    Wm: {
      s: 0.7 * 0.276,
      e: 0.1 * 13.5,
      m: 18.015,
      I: 0.0178, // u nm²: water's own, about the axis out of its plane
      col: ["#ebf8ff", "#3182ce"],
    },
    // Kob and Andersen's two atoms (a nickel–phosphorus alloy): they like each other more than themselves
    KA: { s: 0.222, e: 7.77, m: 58.69, col: ["#edf2f7", "#4a5568"] },
    KB: { s: 0.1954, e: 3.885, m: 30.97, col: ["#feebc8", "#dd6b20"] },
    CH3: { s: 0.375, e: 0.81482, m: 15.035, col: ["#f7fafc", "#2d3748"] },
    CH2: { s: 0.395, e: 0.38246, m: 14.027, col: ["#f7fafc", "#4a5568"] },
  };
  Object.assign(AT, SB.more?.molecules.atoms);
  SB.crowdKinds = AT; // read by cross.js
  const deg = Math.PI / 180;
  const HB = { e: 13.5, r: 0.276, w: 0.085 }; // the arms' bond: depth, length, and how exact it must be
  // energy to take one electron off (eV), and the weights of ion and atom (for Saha's law)
  const ION = {
    He: [24.587, 2, 1],
    Ne: [21.565, 6, 1],
    Ar: [15.76, 6, 1],
    Kr: [14.0, 6, 1],
    Xe: [12.13, 6, 1],
  };
  const TY = Object.keys(AT),
    NT = TY.length,
    TI = Object.fromEntries(TY.map((k, i) => [k, i]));
  // every pair of kinds once: σ², 24ε, 4ε, qq
  const PAIR = new Float64Array(4 * NT * NT);
  TY.forEach((a, i) =>
    TY.forEach((b, j) => {
      let sg = (AT[a].s + AT[b].s) / 2,
        ep = Math.sqrt(AT[a].e * AT[b].e);
      if (a + b === "KAKB" || a + b === "KBKA") [sg, ep] = [0.1776, 11.655];
      const o = 4 * (i * NT + j);
      PAIR[o] = sg * sg;
      PAIR[o + 1] = 24 * ep;
      PAIR[o + 2] = 4 * ep;
      PAIR[o + 3] = KCOUL * (AT[a].q ?? 0) * (AT[b].q ?? 0);
    })
  );
  function chain(n) {
    const at = [],
      cons = [],
      ang = [];
    for (let i = 0; i < n; i++) {
      at.push([
        i === 0 || i === n - 1 ? "CH3" : "CH2",
        i * 0.154 * Math.sin(57 * deg),
        i % 2 ? 0.154 * Math.cos(57 * deg) : 0,
      ]);
      if (i) cons.push([i - 1, i, 0.154]);
      if (i > 1) ang.push([i - 2, i - 1, i, 114 * deg, 519.65]);
    }
    return { at, cons, ang };
  }
  const MOL = {
    He: { name: "Helium", at: [["He", 0, 0]] },
    Ne: { name: "Neon", at: [["Ne", 0, 0]] },
    Ar: { name: "Argon", at: [["Ar", 0, 0]] },
    Kr: { name: "Krypton", at: [["Kr", 0, 0]] },
    Xe: { name: "Xenon", at: [["Xe", 0, 0]] },
    CH4: { name: "Methane", at: [["CH4", 0, 0]] },
    Na: { name: "Sodium ion Na⁺", at: [["Na", 0, 0]] },
    Cl: { name: "Chloride ion Cl⁻", at: [["Cl", 0, 0]] },
    N2: {
      name: "Nitrogen N₂",
      at: [
        ["N", -0.055, 0],
        ["N", 0.055, 0],
      ],
      cons: [[0, 1, 0.11]],
    },
    O2: {
      name: "Oxygen O₂",
      at: [
        ["O", -0.0605, 0],
        ["O", 0.0605, 0],
      ],
      cons: [[0, 1, 0.121]],
    },
    H2O: {
      name: "Water (rigid TIP3P)",
      at: [
        ["Ow", 0, 0],
        [
          "Hw",
          0.09572 * Math.sin(52.26 * deg),
          0.09572 * Math.cos(52.26 * deg),
        ],
        [
          "Hw",
          -0.09572 * Math.sin(52.26 * deg),
          0.09572 * Math.cos(52.26 * deg),
        ],
      ],
      cons: [
        [0, 1, 0.09572],
        [0, 2, 0.09572],
        [1, 2, 0.15139],
      ],
    },
    Wm: { name: "Flat water (three-armed)", at: [["Wm", 0, 0]] },
    KA: { name: "Nickel (glass alloy)", at: [["KA", 0, 0]] },
    KB: { name: "Phosphorus (glass alloy)", at: [["KB", 0, 0]] },
    C10: { name: "Decane chain", ...chain(10) },
    NaCl: {
      name: "Na⁺Cl⁻ ion pair",
      at: [
        ["Na", -0.14, 0],
        ["Cl", 0.14, 0],
      ],
    },
  };
  for (const [k, v] of Object.entries(SB.more?.molecules.mols ?? {}))
    MOL[k] = v.n ? { ...v, ...chain(v.n) } : v;
  const sign = (c, t, x, y) => {
    c.font = "bold 11px system-ui";
    c.textAlign = "center";
    c.fillStyle = "#fff";
    c.fillText(t, x, y + 4);
    c.textAlign = "left";
  };
  // hydrogen and chlorine: which pair turns into which, the energy taken in and the height of the hill
  // (kJ/mol; bond energies at 0 K: H₂ 432.1, Cl₂ 239.2, HCl 427.8)
  const REACT = {};
  for (const [a, b, c, d, dE, Ea] of [
    ["Clat", "H2", "HCl", "Hat", 4.3, 19],
    ["Hat", "Cl2", "HCl", "Clat", -188.6, 5],
    ["Hat", "HCl", "H2", "Clat", -4.3, 14.7],
    ["Clat", "HCl", "Cl2", "Hat", 188.6, 193.6],
  ]) {
    REACT[a + b] = { a: c, b: d, dE, Ea };
    REACT[b + a] = { a: d, b: c, dE, Ea };
  }
  // ways a molecule holds energy inside: two turns, and what of its vibration is awake near 2000 K
  const INNER = { H2: 2.6, Cl2: 4, HCl: 3.3 };
  const gammaR = (k) => {
    // Marsaglia and Tsang
    if (k < 1) return gammaR(k + 1) * Math.random() ** (1 / k);
    const d = k - 1 / 3,
      c = 1 / Math.sqrt(9 * d);
    for (;;) {
      const x = gauss(),
        v = (1 + c * x) ** 3;
      if (
        v > 0 &&
        Math.log(1 - Math.random()) < 0.5 * x * x + d - d * v + d * Math.log(v)
      )
        return d * v;
    }
  };
  /**
   * Energy of two that meet (Lennard-Jones and Coulomb); push is then −dU/dr ÷ r.
   * grow < 1: one of them was just put down here, perhaps on top of the other, and its hard middle is
   * still soft, as when free energies are worked out, so that they part without a bang.
   * soft: a quantum particle is a cloud, not a point; soft is the square of its size.
   */
  let push = 0;
  function meets(w, dx, dy, dz, er) {
    const { s2, e, qq, grow, soft } = w,
      d2 = dx * dx + dy * dy + dz * dz,
      r2 = Math.max(d2, 0.36 * s2),
      c2 = soft ? d2 + soft : r2;
    let energy = 0;
    push = 0;
    if (qq) {
      energy = qq / (Math.sqrt(c2) * er);
      push = energy / c2;
      // nearer than the cap the push falls evenly to zero, and the energy is that push's own
      if (!soft) energy += 0.5 * push * (r2 - d2);
    }
    if (!e) return energy;
    if (grow < 1) {
      const B = d2 / s2 + 1.5 * (1 - grow),
        s6 = 1 / (B * B * B);
      push += (6 * e * grow * s6 * (2 * s6 - 1)) / (B * s2);
      return energy + e * grow * s6 * (s6 - 1);
    }
    const q2 = s2 / r2,
      s6 = q2 * q2 * q2,
      f = (6 * e * s6 * (2 * s6 - 1)) / r2;
    push += f;
    return energy + e * s6 * (s6 - 1) + 0.5 * f * (r2 - d2);
  }
  /** what two kinds are to each other; null when they feel nothing */
  function pairOf(a, b) {
    const w = {
      s2: ((a.s + b.s) / 2) ** 2,
      e: 4 * Math.sqrt(a.e * b.e),
      qq: KCOUL * (a.q ?? 0) * (b.q ?? 0),
      grow: (a.grow ?? 1) * (b.grow ?? 1),
      soft: (a.soft ?? 0) + (b.soft ?? 0),
    };
    return w.e || w.qq ? w : null;
  }
  const MO = {
    name: "Molecules",
    view: 1.2e-8,
    o: {
      warp: 2,
      T: 300,
      thermo: false,
      bath: false,
      implicit: false,
      Ex: 0,
      Ey: 0,
      gexp: 0,
      hist: true,
      ramp: 0,
      plasma: true,
      phase: true,
      curve: false,
    },
    a: [], // atoms {t, x, y, vx, vy, fx, fy, mol}
    mols: [], // {k, atoms: [indices into a], cons, ang, excl: Set}
    walls: [],
    t: 0,
    items: [
      ...Object.entries(MOL).map(([k, v]) => ({
        k,
        name: v.name,
        g:
          v.g ??
          (["He", "Ne", "Ar", "Kr", "Xe"].includes(k)
            ? "Noble gases"
            : ["Na", "Cl", "NaCl", "KA", "KB"].includes(k)
              ? "Ions and metals"
              : "Molecules"),
        help: `tap: one, at the set temperature; drag: thrown`,
      })),
      {
        k: "crystal",
        name: "Argon crystal (19 atoms)",
        g: "Noble gases",
        help: "a cold hexagonal cluster: heat it and watch it melt",
      },
      {
        k: "wall",
        name: "Wall",
        g: "Walls",
        help: "drag to draw; it can hold a temperature, and atoms can stick to it",
      },
      {
        k: "hot",
        name: "Hot wall",
        g: "Walls",
        help: "a wall at its own temperature, hotter",
      },
      {
        k: "cold",
        name: "Cold wall",
        g: "Walls",
        help: "a wall at its own temperature, colder",
      },
      {
        k: "divider",
        name: "Divider with a hole",
        g: "Walls",
        help: "effusion: light atoms get through faster",
      },
      {
        k: "piston",
        name: "Piston",
        g: "Walls",
        help: "the lid becomes a heavy piston pressed by an outside pressure",
      },
      {
        k: "sticky",
        name: "Sticky surface (graphite-like)",
        g: "Walls",
        help: "attracts atoms: they stick and slide (adsorption)",
      },
    ],
    clock() {
      return `1 s on screen = ${(this.o.warp * (this.pace ?? 1)).toFixed(2)} ps${SB.late(this)}`;
    },
    env() {
      return [
        {
          label: "time warp (ps per second)",
          min: 0.1,
          max: 30,
          log: true,
          k: "warp",
          f: (v) => v.toFixed(2),
        },
        {
          label:
            "how hot the molecules you add are (and the thermostat, if on)",
          min: 10,
          max: 40000,
          log: true,
          k: "T",
          f: (v) => v.toFixed(0) + " K",
        },
        {
          label:
            "implicit water: charges screened by εr = 78.4, friction from each ion's measured diffusion",
          check: true,
          k: "implicit",
        },
        {
          label: "thermostat on (else energy is conserved)",
          check: true,
          k: "thermo",
        },
        {
          label: "rings by phase: solid blue, glass purple, liquid teal",
          check: true,
          k: "phase",
        },
        { label: "energy against temperature", check: true, k: "curve" },
        {
          label: "noble gases ionise when hot (Saha's law)",
          check: true,
          k: "plasma",
        },
        ...(this.o.thermo
          ? [
              {
                label: "heat (+) or cool (−) it, K per ps",
                min: -30,
                max: 30,
                step: 0.1,
                k: "ramp",
                f: (v) => (Math.abs(v) < 0.05 ? "off" : v.toFixed(1)),
              },
              {
                label:
                  "thermostat on neutral atoms only (ions feel only collisions)",
                check: true,
                k: "bath",
              },
            ]
          : []),
        {
          label: "electric field, sideways",
          min: -3,
          max: 3,
          step: 0.01,
          k: "Ex",
          f: (v) => v.toFixed(2) + " V/nm",
        },
        {
          label: "electric field, up",
          min: -3,
          max: 3,
          step: 0.01,
          k: "Ey",
          f: (v) => v.toFixed(2) + " V/nm",
        },
        {
          label: "gravity, × 10^k (real g does nothing you can see here)",
          min: 0,
          max: 15,
          step: 1,
          k: "gexp",
          f: (v) => `g × 10^${v.toFixed(0)}`,
        },
        { label: "speed histogram", check: true, k: "hist" },
        ...(this.mols.some((m) => m.k === "Cl2")
          ? [
              {
                label: "Flash of blue light: splits some chlorine",
                button: () => this.flash(),
              },
            ]
          : []),
      ];
    },
    clear() {
      this.a = [];
      this.mols = [];
      this.t = 0;
      this.walls = this.boxWalls();
      this.E0 = null;
      this.pres = [];
      this.vsum = {};
      this.curvePts = [];
      this.kappa = 0;
      this.settle = 0;
      this.vh = null;
      this.met = null;
      this.fine = 1;
      this.stuck = false;
      this.flashAt = this.flashed = this.count = this.bound = 0;
    },
    boxWalls() {
      const L = 5;
      return [
        { x1: -L, y1: -L, x2: L, y2: -L, bottom: true },
        { x1: L, y1: -L, x2: L, y2: L },
        { x1: L, y1: L, x2: -L, y2: L, lid: true },
        { x1: -L, y1: L, x2: -L, y2: -L },
      ];
    },
    dragLabel(dx, dy) {
      return `v = ${(Math.hypot(dx, dy) * 1e9 * 400).toFixed(0)} m/s`;
    },
    // -------------------------------------------------- placing
    addMol(k, x, y, vx, vy, ang = Math.random() * 2 * Math.PI, T = this.o.T) {
      const M = MOL[k],
        c = Math.cos(ang),
        s = Math.sin(ang),
        idx = [];
      const pos = M.at.map(([t, px, py]) => [
        t,
        x + c * px - s * py,
        y + s * px + c * py,
      ]);
      for (const [t, px, py] of pos)
        for (const b of this.a) {
          const sg = (AT[t].s + AT[b.t].s) / 2;
          // no closer than 0.95σ, where the LJ energy is under 2ε: an overlap would heat the gas by tens of kJ/mol
          if (Math.hypot(px - b.x, py - b.y) < 0.95 * sg) return false;
        }
      for (const [t, px, py] of pos)
        for (const w of this.walls)
          if (SB.segDist(px, py, w.x1, w.y1, w.x2, w.y2)[0] < 0.9 * AT[t].s)
            return false;
      for (const [t, px, py] of pos) {
        const sd = Math.sqrt((kB * T) / AT[t].m);
        idx.push(this.a.length);
        this.a.push({
          t,
          x: px,
          y: py,
          vx: vx + sd * gauss(),
          vy: vy + sd * gauss(),
          fx: 0,
          fy: 0,
          mol: this.mols.length,
          ...(INNER[t] ? { in: kB * T * gammaR(INNER[t] / 2) } : {}),
          ...(AT[t].I
            ? {
                th: Math.random() * 2 * Math.PI,
                w: Math.sqrt((kB * T) / AT[t].I) * gauss(),
                tq: 0,
              }
            : {}),
        });
      }
      // exclusions: atoms joined by three bonds or fewer (1-2, 1-3, 1-4, as TraPPE does) do not feel each other's LJ and Coulomb
      const cons = M.cons ?? [],
        excl = new Set(),
        nb = idx.map(() => []);
      for (const [i, j] of cons) {
        nb[i].push(j);
        nb[j].push(i);
      }
      for (let i = 0; i < idx.length; i++) {
        const seen = new Map([[i, 0]]),
          q = [i];
        while (q.length) {
          const u = q.shift();
          if (seen.get(u) >= 3) continue;
          for (const w of nb[u])
            if (!seen.has(w)) seen.set(w, seen.get(u) + 1), q.push(w);
        }
        for (const j of seen.keys())
          if (j !== i) excl.add(idx[i] * 65536 + idx[j]);
      }
      if (M.cons && k !== "NaCl")
        for (let i = 0; i < idx.length; i++)
          for (let j = 0; j < idx.length; j++)
            if (i !== j && !M.ang) excl.add(idx[i] * 65536 + idx[j]);
      this.mols.push({
        k,
        idx,
        cons: cons.map(([i, j, d]) => [idx[i], idx[j], d]),
        ang: (M.ang ?? []).map(([i, j, l, t0, kk]) => [
          idx[i],
          idx[j],
          idx[l],
          t0,
          kk,
        ]),
        excl,
      });
      this.rattleV();
      return true;
    },
    place(k, x, y, dx, dy, dragged) {
      x *= 1e9;
      y *= 1e9;
      const vx = dragged ? dx * 1e9 * 0.4 : 0,
        vy = dragged ? dy * 1e9 * 0.4 : 0;
      if (MOL[k]) {
        for (let tries = 0; tries < 40; tries++)
          if (
            this.addMol(
              k,
              x + (tries ? (Math.random() - 0.5) * 0.8 : 0),
              y + (tries ? (Math.random() - 0.5) * 0.8 : 0),
              vx,
              vy
            )
          )
            break;
      } else if (k === "crystal") {
        const d = 2 ** (1 / 6) * AT.Ar.s;
        for (let i = -2; i <= 2; i++)
          for (let j = -2; j <= 2; j++) {
            const px = (i + j / 2) * d,
              py = (j * d * Math.sqrt(3)) / 2;
            if (Math.hypot(px, py) < 2.1 * d)
              this.addMol("Ar", x + px, y + py, vx, vy, 0, 1);
          }
      } else if (k === "piston") {
        const lid = this.walls.find((w) => w.lid);
        if (lid) Object.assign(lid, { piston: true, M: 2000, v: 0, Pext: 0.5 });
        for (const w of this.walls) {
          // the side walls grow upward so the piston can rise
          if (w.x1 === 5 && w.x2 === 5) w.y2 = 15;
          if (w.x1 === -5 && w.x2 === -5) w.y1 = 15;
        }
      } else {
        const [x2, y2] =
          dragged && Math.hypot(dx, dy) > 1.2e-10
            ? [x + dx * 1e9, y + dy * 1e9]
            : k === "divider"
              ? [x, 5]
              : [x + 2, y];
        if (k === "divider") {
          const g = 0.9;
          this.walls.push(
            { x1: x, y1: -5, x2: x, y2: y - g / 2, div: true },
            { x1: x, y1: y + g / 2, x2: x, y2: 5, div: true }
          );
        } else
          this.walls.push({
            x1: x,
            y1: y,
            x2,
            y2,
            T: k === "hot" ? 900 : k === "cold" ? 60 : undefined,
            sticky: k === "sticky",
          });
        // a wall cannot be built through matter: molecules it would cut are taken out
        const nw =
          k === "divider" ? this.walls.slice(-2) : this.walls.slice(-1);
        // one at a time: removing a molecule renumbers the rest
        const cuts = (m) =>
          m.idx.some((i) =>
            nw.some(
              (w) =>
                SB.segDist(
                  this.a[i].x,
                  this.a[i].y,
                  w.x1,
                  w.y1,
                  w.x2,
                  w.y2
                )[0] <
                0.9 * AT[this.a[i].t].s
            )
          );
        for (let m = this.mols.find(cuts); m; m = this.mols.find(cuts))
          this.remove(m);
      }
      this.E0 = null;
    },
    // -------------------------------------------------- forces
    forces() {
      const A = this.a,
        n = A.length;
      let U = 0;
      for (const p of A) {
        p.fx = 0;
        p.fy = 0;
      }
      // flat arrays: the pair loop is where the time goes
      if (!this.B || this.B.length < 5 * n)
        this.B = new Float64Array(5 * n + 500);
      const B = this.B,
        X = 0,
        Y = n,
        FX = 2 * n,
        FY = 3 * n,
        K = 4 * n;
      for (let i = 0; i < n; i++) {
        B[X + i] = A[i].x;
        B[Y + i] = A[i].y;
        B[FX + i] = B[FY + i] = 0;
        B[K + i] = 4 * TI[A[i].t];
        if (A[i].tq !== undefined) A[i].tq = 0;
      }
      const ions = this.kappa > 0,
        water = 4 * TI.Wm,
        er = this.o.implicit ? 78.4 : 1;
      for (let i = 0; i < n; i++) {
        const xi = B[X + i],
          yi = B[Y + i],
          row = B[K + i] * NT,
          a = A[i],
          ex = this.mols[a.mol].excl,
          bound = ex.size > 0;
        let fx = 0,
          fy = 0;
        for (let j = i + 1; j < n; j++) {
          if (bound && a.mol === A[j].mol && ex.has(i * 65536 + j)) continue;
          const dx = xi - B[X + j],
            dy = yi - B[Y + j],
            o = row + B[K + j],
            s2 = PAIR[o],
            d2 = dx * dx + dy * dy,
            r2 = d2 > 0.36 * s2 ? d2 : 0.36 * s2, // below 0.6σ only if something was dropped on top: cap, don't explode
            q2 = s2 / r2,
            s6 = q2 * q2 * q2;
          let f = (PAIR[o + 1] * s6 * (2 * s6 - 1)) / r2; // −dU/dr ÷ r
          U += PAIR[o + 2] * s6 * (s6 - 1);
          if (PAIR[o + 3]) {
            const e = PAIR[o + 3] / (Math.sqrt(r2) * er);
            U += e;
            f += e / r2;
          } else if (ions && a.ion && A[j].ion) {
            // ions in a cloud of free electrons: Coulomb's push, screened (Debye)
            const r = Math.sqrt(r2),
              e = (KCOUL / r) * Math.exp(-this.kappa * r);
            U += e;
            f += (e * (1 + this.kappa * r)) / r2;
          }
          // nearer than the cap the push falls evenly to zero, and the energy is that push's own
          if (r2 > d2) U += 0.5 * f * (r2 - d2);
          if (B[K + i] === water && B[K + j] === water && r2 < 0.16)
            U += this.arms(a, A[j], i, j, dx, dy, Math.sqrt(r2), B, FX, FY);
          fx += f * dx;
          fy += f * dy;
          B[FX + j] -= f * dx;
          B[FY + j] -= f * dy;
        }
        B[FX + i] += fx;
        B[FY + i] += fy;
      }
      for (let i = 0; i < n; i++) {
        A[i].fx = B[FX + i];
        A[i].fy = B[FY + i];
      }
      // chain angles: U = ½k(θ − θ₀)²
      for (const m of this.mols)
        for (const [i, j, l, t0, k] of m.ang) {
          const a = A[i],
            b = A[j],
            c = A[l],
            ux = a.x - b.x,
            uy = a.y - b.y,
            vx = c.x - b.x,
            vy = c.y - b.y,
            lu = Math.hypot(ux, uy),
            lv = Math.hypot(vx, vy),
            cs = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv))),
            th = Math.acos(cs),
            sn = Math.max(1e-9, Math.sin(th)),
            dU = k * (th - t0);
          U += 0.5 * k * (th - t0) ** 2;
          // dθ/da = −(v̂ − cosθ û)/(|u| sinθ)
          const fax = (dU * (vx / lv - (cs * ux) / lu)) / (lu * sn),
            fay = (dU * (vy / lv - (cs * uy) / lu)) / (lu * sn),
            fcx = (dU * (ux / lu - (cs * vx) / lv)) / (lv * sn),
            fcy = (dU * (uy / lu - (cs * vy) / lv)) / (lv * sn);
          a.fx += fax;
          a.fy += fay;
          c.fx += fcx;
          c.fy += fcy;
          b.fx -= fax + fcx;
          b.fy -= fay + fcy;
        }
      // walls
      let wallF = 0;
      for (const w of this.walls) {
        w.F = 0;
        const x0 = Math.min(w.x1, w.x2) - 1.2,
          x1 = Math.max(w.x1, w.x2) + 1.2,
          y0 = Math.min(w.y1, w.y2) - 1.2,
          y1 = Math.max(w.y1, w.y2) + 1.2;
        for (const p of A) {
          if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue; // out of reach
          const [d, qx, qy] = SB.segDist(p.x, p.y, w.x1, w.y1, w.x2, w.y2),
            nx = (p.x - qx) / (d || 1),
            ny = (p.y - qy) / (d || 1);
          const sw = 0.5 * AT[p.t].s + 0.05,
            rc = 1.122462 * sw;
          if (d < rc) {
            const dc = Math.max(d, 0.6 * sw), // a wall drawn through an atom pushes it out hard, not infinitely
              s6 = (sw / dc) ** 6,
              f = (24 * s6 * (2 * s6 - 1)) / dc; // WCA with ε = 1 kJ/mol
            U += 4 * s6 * (s6 - 1) + 1;
            p.fx += f * nx;
            p.fy += f * ny;
            w.F += f;
          }
          if (w.sticky && d < 1.2) {
            // a 9-3 wall: U = ε[(2/15)(σ/d)⁹ − (σ/d)³], ε = 6 kJ/mol, σ = 0.34 nm, shifted to zero at 1.2 nm
            const e = 6,
              s = 0.34,
              u = (dd) => e * ((2 / 15) * (s / dd) ** 9 - (s / dd) ** 3);
            U += u(Math.max(d, 0.15)) - u(1.2);
            const dd = Math.max(d, 0.15),
              f =
                e * (((18 / 15) * s ** 9) / dd ** 10 - (3 * s ** 3) / dd ** 4);
            p.fx += f * nx;
            p.fy += f * ny;
          }
        }
      }
      // field plates of the lit atoms act on every charge between them; the work they do is counted
      if (this.zones?.length) {
        const work = (p, x, y, q) => {
          let f = 0;
          for (const z of this.zones)
            if (Math.abs(x - z.x) < z.w / 2 && Math.abs(y - z.y) < z.h / 2)
              f += q * z.E * VNM;
          if (this.E0 != null && p.zy !== undefined)
            this.E0 += 0.5 * (p.zf + f) * (y - p.zy);
          p.zy = y;
          p.zf = f;
          return f;
        };
        for (const p of A) if (AT[p.t].q) p.fy += work(p, p.x, p.y, AT[p.t].q);
        for (const m of this.guests ?? [])
          m.sy = m.q ? work(m, m.x, m.y, m.q) : 0;
      }
      // outside fields
      const g = 9.80665e-15 * 10 ** this.o.gexp;
      for (const p of A) {
        const t = AT[p.t];
        if (t.q) {
          p.fx += t.q * this.o.Ex * VNM;
          p.fy += t.q * this.o.Ey * VNM;
          U -= t.q * (this.o.Ex * p.x + this.o.Ey * p.y) * VNM;
        }
        p.fy -= t.m * g;
        U += t.m * g * p.y;
      }
      const lid = this.walls.find((w) => w.piston);
      if (lid) U += lid.Pext * 10 * lid.y1 + lid.M * g * lid.y1;
      this.Uown = U;
      this.among();
    },
    /**
     * Solved molecules and lit atoms that move among the crowd (cross.js): each push has its answer.
     * Kept apart from the crowd's own forces, for a bare charge needs many short steps where the crowd
     * needs one, and there are few of them.
     */
    among() {
      const G = this.guests ?? [],
        A = this.a,
        er = this.o.implicit ? 78.4 : 1;
      let U = 0;
      if (G.length) for (const p of A) p.gx = p.gy = 0;
      for (const g of G) g.fx = g.fy = 0;
      G.forEach((g, k) => {
        for (const q of g.sites) {
          const gx = g.x + q.dx,
            gy = g.y + q.dy;
          const row = (q.with ??= {}); // by kind of the crowd's atoms
          let fx = 0,
            fy = 0,
            kind,
            w;
          for (const p of A) {
            if (p.t !== kind) {
              kind = p.t;
              if (row[kind] === undefined) row[kind] = pairOf(AT[kind], q);
              w = row[kind];
            }
            if (!w) continue;
            const dx = p.x - gx,
              dy = p.y - gy;
            U += meets(w, dx, dy, q.z, er);
            p.gx += push * dx;
            p.gy += push * dy;
            fx -= push * dx;
            fy -= push * dy;
          }
          g.fx += fx;
          g.fy += fy;
          for (let l = k + 1; l < G.length; l++)
            for (const p of G[l].sites) {
              const w = pairOf(p, q);
              if (!w) continue;
              const dx = G[l].x + p.dx - gx,
                dy = G[l].y + p.dy - gy;
              U += meets(w, dx, dy, p.z - q.z, er);
              G[l].fx += push * dx;
              G[l].fy += push * dy;
              g.fx -= push * dx;
              g.fy -= push * dy;
            }
          if (!g.free) continue;
          for (const w of this.walls) {
            const [d, qx, qy] = SB.segDist(gx, gy, w.x1, w.y1, w.x2, w.y2),
              sw = 0.5 * q.s + 0.05;
            if (d >= 1.122462 * sw) continue;
            const dc = Math.max(d, 0.6 * sw),
              s6 = (sw / dc) ** 6,
              f = (24 * s6 * (2 * s6 - 1)) / dc;
            U += 4 * s6 * (s6 - 1) + 1;
            g.fx += (f * (gx - qx)) / (d || 1);
            g.fy += (f * (gy - qy)) / (d || 1);
          }
        }
      });
      this.U = this.Uown + U;
    },
    /** everything goes on for h, in as many parts as the guests need (Tuckerman's two time steps) */
    glide(guests, h) {
      const n = this.cut(guests),
        s = h / n,
        kick = () => {
          for (const p of this.a) {
            const m = AT[p.t].m;
            p.vx += ((p.gx ?? 0) / m) * (s / 2);
            p.vy += ((p.gy ?? 0) / m) * (s / 2);
          }
          for (const g of guests)
            if (g.free) {
              g.vx += (g.fx / g.m) * (s / 2);
              g.vy += (g.fy / g.m) * (s / 2);
            }
        };
      for (let i = 0; i < n; i++) {
        if (i) this.among();
        if (i) kick();
        kick();
        for (const p of this.a) {
          p.x += p.vx * s;
          p.y += p.vy * s;
        }
        for (const g of guests)
          if (g.free) {
            g.x += g.vx * s;
            g.y += g.vy * s;
          }
      }
      return s;
    },
    /** the bond between two waters' arms: deep only when both point along the line between them */
    arms(a, b, i, j, dx, dy, r, B, FX, FY) {
      const gr = (r - HB.r) / (HB.w * HB.r);
      if (Math.abs(gr) > 5) return 0;
      const ux = -dx / r, // from a to b
        uy = -dy / r,
        w2 = HB.w * HB.w,
        // the arm of each that points best; the others are far down their bell curves
        best = (th, sx, sy) => {
          const at = Math.atan2(sy, sx),
            k = Math.round((at - th) / (120 * deg)),
            g = th + k * 120 * deg - at;
          return [Math.cos(g), Math.sin(g)];
        },
        [ca, sa] = best(a.th, ux, uy),
        [cb, sb] = best(b.th, -ux, -uy),
        ga = (ca - 1) / w2,
        gb = (cb - 1) / w2,
        g = Math.exp(
          -0.5 * (gr * gr + (ca - 1) ** 2 / w2 + (cb - 1) ** 2 / w2)
        ),
        U = -HB.e * g,
        // F = −∂U: along the line, and across it from the angles
        fr = (-U * gr) / (HB.w * HB.r), // pulls when stretched
        ta = -U * ga * sa, // −∂U/∂(angle of a), from cos′ = −sin
        tb = -U * gb * sb;
      a.tq += ta;
      b.tq += tb;
      // the line turns when either moves sideways: the torques need this couple
      const ft = (ta + tb) / r,
        fx = fr * ux - ft * uy,
        fy = fr * uy + ft * ux;
      B[FX + i] += fx;
      B[FY + i] += fy;
      B[FX + j] -= fx;
      B[FY + j] -= fy;
      return U;
    },
    /** Saha: how many noble atoms are ions at this temperature and crowding */
    ionise() {
      const N = this.a.filter((p) => ION[p.t]);
      if (!N.length || !this.o.plasma) {
        for (const p of N) p.ion = false;
        this.kappa = 0;
        return;
      }
      const T = this.o.thermo ? this.o.T : this.temperature(),
        kT = (1.380649e-23 * T) / 1.602176634e-19, // eV
        lid = this.walls.find((w) => w.piston),
        area = 10 * ((lid ? lid.y1 : 5) + 5),
        n3 = (N.length / area) ** 1.5 * 1e27, // the flat crowd as thick as its atoms are far apart
        lam =
          (2 * Math.PI * 9.1093837e-31 * 1.380649e-23 * T) ** 1.5 /
          6.62607015e-34 ** 3;
      this.sahaX = {};
      let ne = 0;
      for (const t of new Set(N.map((p) => p.t))) {
        const [I, gi, g0] = ION[t],
          S = (((2 * gi) / g0) * lam * Math.exp(-I / kT)) / n3,
          x = S > 1e8 ? 1 : (-S + Math.sqrt(S * S + 4 * S)) / 2;
        this.sahaX[t] = x;
        for (const p of N)
          if (p.t === t) {
            // a few change at a time, at rates that settle to that share
            if (
              p.ion ? Math.random() < 0.05 * (1 - x) : Math.random() < 0.05 * x
            )
              p.ion = !p.ion;
            if (p.ion) ne++;
          }
      }
      const n = (ne / N.length) * n3;
      this.kappa = n
        ? Math.sqrt(
            (n * 1.602176634e-19 ** 2) / (8.8541878e-12 * 1.380649e-23 * T)
          ) * 1e-9
        : 0;
    },
    /** each molecule's surroundings: how many neighbours, and how regular */
    phases() {
      const A = this.mols.map((m) => this.a[m.idx[0]]),
        cnt = { solid: 0, glass: 0, liquid: 0, gas: 0, ion: 0 },
        look = this.t - (this.lookT ?? -9) >= 4; // every 4 ps: who still has the same neighbours?
      if (look || this.lookT > this.t) this.lookT = this.t;
      A.forEach((p) => {
        p.nb = 0;
        p.c6 = p.s6 = 0;
        if (look) p.near = [];
      });
      for (let i = 0; i < A.length; i++)
        for (let j = i + 1; j < A.length; j++) {
          const p = A[i],
            q = A[j],
            wt = p.t === "Wm" && q.t === "Wm",
            sg = wt ? HB.r * 0.86 : (AT[p.t].s + AT[q.t].s) / 2,
            dx = q.x - p.x,
            dy = q.y - p.y;
          if (dx * dx + dy * dy > (1.42 * sg) ** 2) continue;
          const k = (wt ? 3 : 6) * Math.atan2(dy, dx),
            c = Math.cos(k),
            s = Math.sin(k),
            f = wt ? -1 : 1; // three arms: seen from the other side the sign turns
          p.nb++;
          q.nb++;
          if (look) p.near.push(q), q.near.push(p);
          p.c6 += c;
          p.s6 += s;
          q.c6 += f * c;
          q.s6 += f * s;
        }
      for (const p of A) {
        const o = p.nb ? Math.hypot(p.c6, p.s6) / p.nb : 0,
          need = p.t === "Wm" ? 3 : 4;
        if (look) {
          const lost = (p.was ?? []).filter((q) => !p.near.includes(q)).length;
          p.still = p.was?.length && lost < 1 ? (p.still ?? 0) + 1 : 0;
          p.was = p.near;
        }
        p.ph = p.ion
          ? "ion"
          : p.nb >= need && p.nb <= (p.t === "Wm" ? 3 : 7) && o > 0.8
            ? "solid"
            : p.nb >= (p.t === "Wm" ? 2 : 3)
              ? p.still > 1
                ? "glass" // in disorder, yet nobody has changed places
                : "liquid"
              : "gas";
      }
      for (const p of A) cnt[p.ph]++;
      this.cnt = cnt;
      return cnt;
    },
    /**
     * Puts the bonds back to their lengths along where they pointed before the step. False when it
     * cannot: a bond that turned by nearly a right angle in one step has no such way back, and
     * dividing by that angle's cosine would lose the atoms. The step is then taken again, shorter.
     */
    shake(old) {
      let off = 0; // the largest share by which a bond's squared length is wrong
      for (let it = 0; it < 60; it++) {
        let ok = true;
        off = 0;
        for (const m of this.mols)
          for (const [i, j, d] of m.cons) {
            const a = this.a[i],
              b = this.a[j],
              rx = a.x - b.x,
              ry = a.y - b.y,
              diff = rx * rx + ry * ry - d * d;
            off = Math.max(off, Math.abs(diff) / (d * d));
            if (Math.abs(diff) < 1e-10 * d * d) continue;
            ok = false;
            const ox = old[i][0] - old[j][0],
              oy = old[i][1] - old[j][1],
              along = rx * ox + ry * oy;
            if (!(along > 0.05 * d * d)) return false;
            const ia = 1 / AT[a.t].m,
              ib = 1 / AT[b.t].m,
              g = diff / (2 * (ia + ib) * along);
            a.x -= g * ox * ia;
            a.y -= g * oy * ia;
            b.x += g * ox * ib;
            b.y += g * oy * ib;
            a.vx -= (g * ox * ia) / this.dt;
            a.vy -= (g * oy * ia) / this.dt;
            b.vx += (g * ox * ib) / this.dt;
            b.vy += (g * oy * ib) / this.dt;
          }
        if (ok) return true;
      }
      return off < 1e-6;
    },
    rattleV() {
      for (let it = 0; it < 60; it++) {
        let ok = true;
        for (const m of this.mols)
          for (const [i, j, d] of m.cons) {
            const a = this.a[i],
              b = this.a[j],
              rx = a.x - b.x,
              ry = a.y - b.y,
              ia = 1 / AT[a.t].m,
              ib = 1 / AT[b.t].m,
              k =
                (rx * (a.vx - b.vx) + ry * (a.vy - b.vy)) / (d * d * (ia + ib));
            if (Math.abs(k) < 1e-12) continue;
            ok = false;
            a.vx -= k * rx * ia;
            a.vy -= k * ry * ia;
            b.vx += k * rx * ib;
            b.vy += k * ry * ib;
          }
        if (ok) break;
      }
    },
    // -------------------------------------------------- hydrogen and chlorine
    /** blue light: each photon (3.76 eV) that a chlorine molecule takes splits it */
    flash(share = 0.25) {
      this.flashed = 1;
      const spare = 362.8 - 239.2,
        list = this.mols.filter((m) => m.k === "Cl2");
      let n = Math.max(1, Math.round(share * list.length));
      const pair = (t, x, y, skip) => {
        let U = 0;
        for (const b of this.a) {
          if (b === skip) continue;
          const o = 4 * (TI[t] * NT + TI[b.t]),
            q = (PAIR[o] / ((x - b.x) ** 2 + (y - b.y) ** 2)) ** 3;
          U += PAIR[o + 2] * q * (q - 1);
        }
        return U;
      };
      for (const m of list) {
        if (!n) break;
        const p = this.a[m.idx[0]],
          was = pair("Cl2", p.x, p.y, p);
        for (let i = 0; i < 12; i++) {
          const g = Math.random() * 2 * Math.PI,
            u = [Math.cos(g), Math.sin(g)],
            d = 0.19,
            at = [1, -1].map((s) => [p.x + s * d * u[0], p.y + s * d * u[1]]);
          if (at.some((q) => Math.max(...q.map(Math.abs)) > 4.75)) continue;
          const o = 4 * (TI.Clat * NT + TI.Clat),
            q = (PAIR[o] / (4 * d * d)) ** 3,
            dU =
              pair("Clat", ...at[0], p) +
              pair("Clat", ...at[1], p) +
              PAIR[o + 2] * q * (q - 1) -
              was;
          if (dU > 25) continue;
          // the photon's spare energy, and what the molecule held, drive the halves apart
          const w = Math.sqrt((spare + (p.in ?? 0) - dU) / AT.Clat.m),
            [vx, vy] = [p.vx, p.vy];
          Object.assign(p, {
            t: "Clat",
            x: at[0][0],
            y: at[0][1],
            vx: vx + w * u[0],
            vy: vy + w * u[1],
          });
          delete p.in;
          m.k = "Clat";
          this.a.push({
            t: "Clat",
            x: at[1][0],
            y: at[1][1],
            vx: vx - w * u[0],
            vy: vy - w * u[1],
            fx: 0,
            fy: 0,
            mol: this.mols.length,
          });
          this.mols.push({
            k: "Clat",
            idx: [this.a.length - 1],
            cons: [],
            ang: [],
            excl: new Set(),
          });
          this.E0 += spare;
          n--;
          break;
        }
      }
      this.forces();
    },
    /**
     * Meetings that count: two that come within reach of each other for the first time. With enough speed
     * along the line between them they react; otherwise one in five shares its energy between
     * flight and inner motion (Borgnakke and Larsen). Energy and momentum stay the same to the last digit.
     */
    react() {
      const A = this.a,
        near = new Set();
      let done = false;
      for (let i = 0; i < A.length; i++) {
        const a = A[i];
        if (!INNER[a.t] && a.t !== "Hat" && a.t !== "Clat") continue;
        for (let j = i + 1; j < A.length; j++) {
          const b = A[j];
          if (!INNER[b.t] && b.t !== "Hat" && b.t !== "Clat") continue;
          const dx = b.x - a.x,
            dy = b.y - a.y,
            r2 = dx * dx + dy * dy,
            s2 = PAIR[4 * (TI[a.t] * NT + TI[b.t])];
          if (r2 > 1.1 * s2) continue;
          const id = i * 65536 + j;
          near.add(id);
          if (this.met?.has(id)) continue;
          const r = Math.sqrt(r2),
            u = [dx / r, dy / r],
            w = [b.vx - a.vx, b.vy - a.vy],
            vr = w[0] * u[0] + w[1] * u[1];
          if (vr >= 0) continue;
          const ma = AT[a.t].m,
            mb = AT[b.t].m,
            mu = (ma * mb) / (ma + mb),
            K = 0.5 * mu * (w[0] ** 2 + w[1] ** 2),
            all = K + (a.in ?? 0) + (b.in ?? 0),
            R = REACT[a.t + b.t],
            cm = [
              (ma * a.vx + mb * b.vx) / (ma + mb),
              (ma * a.vy + mb * b.vy) / (ma + mb),
            ];
          let E = all,
            dir = [w[0] / Math.hypot(...w), w[1] / Math.hypot(...w)];
          if (R && 0.5 * mu * vr * vr > R.Ea) {
            const U0 = this.U,
              was = [a.t, b.t];
            [a.t, b.t] = [R.a, R.b];
            this.forces();
            E = all - R.dE - (this.U - U0);
            if (E <= 0) {
              [a.t, b.t] = was;
              this.forces();
              continue;
            }
            this.mols[a.mol].k = a.t;
            this.mols[b.mol].k = b.t;
            this.bound = (this.bound ?? 0) + R.dE;
            this.E0 -= R.dE;
            this.count = (this.count ?? 0) + 1;
            done = true;
            const g = (Math.random() - 0.5) * Math.PI;
            dir = [
              u[0] * Math.cos(g) - u[1] * Math.sin(g),
              u[1] * Math.cos(g) + u[0] * Math.sin(g),
            ];
          } else if (Math.random() > 0.2 || !(INNER[a.t] || INNER[b.t]))
            continue;
          const x = gammaR(1),
            p = INNER[a.t] ? gammaR(INNER[a.t] / 2) : 0,
            q = INNER[b.t] ? gammaR(INNER[b.t] / 2) : 0,
            f = E / (x + p + q),
            Ma = AT[a.t].m,
            Mb = AT[b.t].m,
            v = Math.sqrt((2 * f * x * (Ma + Mb)) / (Ma * Mb));
          a.vx = cm[0] - (v * dir[0] * Mb) / (Ma + Mb);
          a.vy = cm[1] - (v * dir[1] * Mb) / (Ma + Mb);
          b.vx = cm[0] + (v * dir[0] * Ma) / (Ma + Mb);
          b.vy = cm[1] + (v * dir[1] * Ma) / (Ma + Mb);
          for (const [o, e] of [
            [a, p],
            [b, q],
          ])
            if (e) o.in = f * e;
            else delete o.in;
        }
      }
      this.met = near;
      return done;
    },
    // -------------------------------------------------- velocity Verlet with RATTLE, dt = 2 fs
    step(dtR) {
      this.fine ??= 1; // how much of the usual step a hard moment leaves
      this.dt = 0.002 * this.fine;
      const guests = this.guests ?? [];
      if (!this.a.length && guests.length < 2) return;
      if (this.flashAt && this.t >= this.flashAt) {
        this.flashAt = 0;
        this.flash();
      }
      const chain = this.a.some((p) => p.t === "Hat" || p.t === "Clat");
      if (chain) {
        // light atoms thrown out by a reaction are fast: no step may carry one past a neighbour
        let v2 = 1;
        for (const p of this.a) v2 = Math.max(v2, p.vx * p.vx + p.vy * p.vy);
        this.dt = Math.min(0.002, 0.008 / Math.sqrt(v2)) * this.fine;
      }
      if (this.flashed > 0) this.flashed -= dtR;
      // time too short for a step waits for the next frame
      const want = (dtR * this.o.warp + (this.owe ?? 0)) / this.dt,
        n = Math.floor(want + 1e-9),
        lid = this.walls.find((w) => w.piston);
      if (this.E0 == null) {
        this.forces();
        this.E0 = this.energy();
      }
      const t0 = performance.now(),
        bonds = this.mols.some((m) => m.cons.length);
      this.owe = Math.max(0, want - n) * this.dt; // in ps: the step may change
      const h = this.dt;
      let did = n;
      for (let it = 0; it < n; it++) {
        // the clock slows down instead of the page stuttering
        if (it > 0 && performance.now() - t0 > Math.min(10, SB.slice ?? 10)) {
          did = it;
          break;
        }
        const old = bonds
            ? this.a.map((p) => [p.x, p.y, p.vx, p.vy, p.w, p.th])
            : null,
          lidWas = lid && [lid.v, lid.y1],
          were = guests.map((g) => [g.x, g.y, g.vx, g.vy]);
        for (const p of this.a) {
          const m = AT[p.t].m;
          p.vx += (p.fx / m) * (h / 2);
          p.vy += (p.fy / m) * (h / 2);
          if (!guests.length) {
            p.x += p.vx * h;
            p.y += p.vy * h;
          }
          if (p.w !== undefined) {
            p.w += (p.tq / AT[p.t].I) * (h / 2);
            p.th += p.w * h;
          }
        }
        let last = 0; // the short step whose closing half is still owed
        if (guests.length) {
          for (const g of guests)
            if (g.free) g.vy += ((g.sy ?? 0) / g.m) * (h / 2);
          last = this.glide(guests, h);
        }
        if (lid) {
          // the piston: M ÿ = (push of the atoms) − P_ext·L − M g
          const a =
            (lid.F - lid.Pext * 10) / lid.M - 9.80665e-15 * 10 ** this.o.gexp;
          lid.v += (a * h) / 2;
          lid.y1 = lid.y2 = lid.y1 + lid.v * h;
        }
        if (bonds && !this.shake(old)) {
          // nothing of this step stands, neither place nor speed nor clock
          guests.forEach((g, i) => ([g.x, g.y, g.vx, g.vy] = were[i]));
          this.a.forEach((p, i) => {
            const o = old[i];
            [p.x, p.y, p.vx, p.vy] = o;
            if (p.w !== undefined) [, , , , p.w, p.th] = o;
          });
          if (lid) [lid.v, lid.y1] = [lidWas[0], (lid.y2 = lidWas[1])];
          if (guests.length) this.among();
          this.forces();
          this.fine /= 2;
          this.easy = 0;
          this.stuck = this.fine < 1e-4;
          if (this.stuck) this.fine = 1e-4;
          did = it;
          break;
        }
        this.stuck = false;
        if (this.fine < 1 && ++this.easy >= 50) {
          this.fine = Math.min(1, 2 * this.fine);
          this.easy = 0;
        }
        this.forces();
        for (const p of this.a) {
          const m = AT[p.t].m;
          p.vx += (p.fx / m) * (h / 2);
          p.vy += (p.fy / m) * (h / 2);
          if (last) {
            p.vx += (p.gx / m) * (last / 2);
            p.vy += (p.gy / m) * (last / 2);
          }
          if (p.w !== undefined) p.w += (p.tq / AT[p.t].I) * (h / 2);
        }
        for (const g of guests)
          if (g.free) {
            g.vx += (g.fx / g.m) * (last / 2);
            g.vy += (g.fy / g.m) * (last / 2) + ((g.sy ?? 0) / g.m) * (h / 2);
            // the water or the heat bath around the crowd is around them too
            const xi = this.o.implicit
              ? (6 * Math.PI * 8.9e-4 * g.r * 1e-9 * 1e-12) / (g.m * U)
              : this.o.thermo
                ? 1
                : 0;
            if (xi) {
              const c = Math.exp(-xi * h),
                s = Math.sqrt(((kB * this.o.T) / g.m) * (1 - c * c));
              g.vx = c * g.vx + s * gauss();
              g.vy = c * g.vy + s * gauss();
            }
          }
        if (lid)
          lid.v +=
            ((lid.F - lid.Pext * 10) / lid.M -
              9.80665e-15 * 10 ** this.o.gexp) *
            (h / 2);
        // thermostats: hot and cold walls are thin Langevin layers; the global one is optional
        let touched = false;
        for (const w of this.walls)
          if (w.T)
            for (const p of this.a)
              if (SB.segDist(p.x, p.y, w.x1, w.y1, w.x2, w.y2)[0] < 0.6)
                this.langevin(p, w.T, 5, h), (touched = true);
        // the global thermostat: friction 1/ps, or 20/ps while a freshly built system settles; with "bath" only neutral
        // atoms feel it, so ions are slowed by collisions with them rather than by the thermostat
        if (this.o.implicit) {
          // implicit water: each atom feels the friction its measured diffusion constant implies, γ = kT/(mD) (Einstein),
          // so drift in a field obeys v = qE·D/kT and a free ion spreads as ⟨x²⟩ = 2Dt per axis
          for (const p of this.a)
            this.langevin(p, this.o.T, this.gammaOf(p.t), h);
          // counted only away from the walls, where nothing but the field and the water acts
          for (const p of this.a)
            if (AT[p.t].q && Math.abs(p.x) < 3.8 && Math.abs(p.y) < 3.8) {
              (this.vsum ??= {})[p.t] ??= [0, 0];
              this.vsum[p.t][0] += p.vx * h;
              this.vsum[p.t][1] += h;
            }
        } else if (this.o.thermo)
          for (const p of this.a)
            if (!this.o.bath || !AT[p.t].q)
              this.langevin(
                p,
                this.o.T,
                this.t < (this.settle ?? 0) ? 20 : 1,
                h
              );
        this.rattleV();
        // a reaction may have made something faster: the step is chosen anew
        if (chain && this.react()) {
          this.t += h;
          did = it + 1;
          break;
        }
        if (this.o.thermo && this.o.ramp)
          this.o.T = Math.min(40000, Math.max(5, this.o.T + this.o.ramp * h));
        this.t += h;
        const bot = this.walls.find((w) => w.bottom),
          top = this.walls.find((w) => w.lid);
        if (bot && top) this.pres.push((bot.F + top.F) / 20); // force per length on the floor and the lid
        if (this.pres.length > 5000) this.pres.shift();
      }
      if (n) SB.kept(this, did / n);
      if ((this.tick = (this.tick ?? 0) + 1) % 6 === 0) {
        this.ionise();
        this.phases();
        if (this.o.curve && this.t > (this.settle ?? 0)) {
          const T = this.temperature(),
            P = (this.curvePts ??= []);
          P.push([
            T,
            this.U / this.mols.length +
              (kB * T * this.dof()) / 2 / this.mols.length,
          ]);
          if (P.length > 3000) P.splice(0, 1);
        }
      }
      this.open =
        this.walls.some((w) => w.T) || this.o.thermo || this.o.implicit;
    },
    /** in how many parts a step must be taken so that none of the guests goes far in one */
    cut(guests) {
      let far = 0;
      for (const g of guests)
        if (g.free)
          far = Math.max(
            far,
            Math.hypot(g.vx, g.vy) * this.dt,
            (Math.hypot(g.fx, g.fy) / g.m) * this.dt ** 2
          );
      return Math.min(40, Math.max(1, Math.ceil(far / 0.003)));
    },
    Dwater(t) {
      // diffusion in water at 25 °C, nm²/ps: Na⁺ and Cl⁻ measured (CRC); others from Stokes–Einstein with radius σ/2
      const meas = { Na: 1.334e-3, Cl: 2.032e-3 };
      return (
        meas[t] ??
        (AT[t].D && AT[t].D * 1e-3) ??
        ((KB * this.o.T) / (6 * Math.PI * 8.9e-4 * (AT[t].s / 2) * 1e-9)) * 1e6
      );
    },
    gammaOf(t) {
      return (kB * this.o.T) / (AT[t].m * this.Dwater(t));
    },
    langevin(p, T, xi, h) {
      const m = AT[p.t].m,
        c = Math.exp(-xi * h),
        s = Math.sqrt(((kB * T) / m) * (1 - c * c));
      p.vx = c * p.vx + s * gauss();
      p.vy = c * p.vy + s * gauss();
      if (p.w !== undefined)
        p.w =
          c * p.w + Math.sqrt(((kB * T) / AT[p.t].I) * (1 - c * c)) * gauss();
    },
    energy() {
      let K = 0;
      for (const p of this.a)
        K +=
          0.5 * AT[p.t].m * (p.vx * p.vx + p.vy * p.vy) +
          (p.w ? 0.5 * AT[p.t].I * p.w * p.w : 0) +
          (p.in ?? 0);
      for (const g of this.guests ?? [])
        if (g.free) K += 0.5 * g.m * (g.vx * g.vx + g.vy * g.vy);
      const lid = this.walls.find((w) => w.piston);
      if (lid) K += 0.5 * lid.M * lid.v * lid.v;
      this.K = K;
      return K + this.U;
    },
    dof() {
      let n = 2 * this.a.length;
      for (const m of this.mols) n -= m.cons.length;
      for (const p of this.a) if (p.w !== undefined) n++;
      return n;
    },
    temperature() {
      const dof = this.dof();
      let K = 0;
      for (const p of this.a)
        K +=
          0.5 * AT[p.t].m * (p.vx * p.vx + p.vy * p.vy) +
          (p.w ? 0.5 * AT[p.t].I * p.w * p.w : 0);
      return dof > 0 ? (2 * K) / (dof * kB) : 0;
    },
    // -------------------------------------------------- picking and editing
    pick(x, y, s) {
      x *= 1e9;
      y *= 1e9;
      const tol = 14 / (s * 1e-9);
      let best = null,
        bd = tol;
      for (const w of this.walls) {
        const d = SB.segDist(x, y, w.x1, w.y1, w.x2, w.y2)[0];
        if (d < bd) [bd, best] = [d, w];
      }
      for (const m of this.mols)
        for (const i of m.idx) {
          const d = Math.hypot(this.a[i].x - x, this.a[i].y - y);
          if (d < bd) [bd, best] = [d, m];
        }
      return best;
    },
    move(o, x, y) {
      x *= 1e9;
      y *= 1e9;
      if (o.idx) {
        const a0 = this.a[o.idx[0]],
          dx = x - a0.x,
          dy = y - a0.y;
        for (const i of o.idx) {
          this.a[i].x += dx;
          this.a[i].y += dy;
        }
      } else {
        const cx = (o.x1 + o.x2) / 2,
          cy = (o.y1 + o.y2) / 2;
        Object.assign(o, {
          x1: o.x1 + x - cx,
          x2: o.x2 + x - cx,
          y1: o.y1 + y - cy,
          y2: o.y2 + y - cy,
        });
      }
      this.E0 = null;
    },
    remove(o) {
      if (o.idx) {
        const gone = new Set(o.idx),
          map = new Map(),
          keep = [];
        this.a.forEach((p, i) => {
          if (!gone.has(i)) {
            map.set(i, keep.length);
            keep.push(p);
          }
        });
        const mols = this.mols.filter((m) => m !== o);
        this.a = [];
        this.mols = [];
        const saved = keep;
        for (const m of mols) {
          const atoms = m.idx.map((i) => saved[map.get(i)]);
          const M = MOL[m.k],
            idx = [];
          for (const p of atoms) {
            idx.push(this.a.length);
            this.a.push({ ...p, mol: this.mols.length });
          }
          const off = (i) => idx[m.idx.indexOf(i)];
          const excl = new Set();
          for (const key of m.excl)
            excl.add(off(Math.floor(key / 65536)) * 65536 + off(key % 65536));
          this.mols.push({
            k: m.k,
            idx,
            cons: m.cons.map(([i, j, d]) => [off(i), off(j), d]),
            ang: m.ang.map(([i, j, l, t0, k]) => [
              off(i),
              off(j),
              off(l),
              t0,
              k,
            ]),
            excl,
          });
        }
      } else this.walls = this.walls.filter((w) => w !== o);
      this.E0 = null;
    },
    props(o) {
      if (o.idx) {
        return [
          {
            label: "Heat it up (×2 its speed)",
            button: () => {
              for (const i of o.idx) {
                this.a[i].vx *= 2;
                this.a[i].vy *= 2;
              }
              this.rattleV();
              this.E0 = null;
            },
          },
          {
            label: "Stop it",
            button: () => {
              for (const i of o.idx) this.a[i].vx = this.a[i].vy = 0;
              this.E0 = null;
            },
          },
        ];
      }
      if (o.piston)
        return [
          {
            label: "outside pressure on the piston",
            min: 0,
            max: 30,
            get: () => o.Pext,
            set: (v) => {
              o.Pext = v;
              this.E0 = null;
            },
            f: (v) =>
              `${v.toFixed(2)} kJ/mol/nm² = ${(v * 1.66054).toFixed(2)} mN/m`,
          },
          {
            label: "piston mass",
            min: 100,
            max: 1e5,
            log: true,
            get: () => o.M,
            set: (v) => (o.M = v),
            f: (v) => SB.si(v, "u"),
          },
        ];
      return [
        {
          label: "holds a temperature of its own",
          check: true,
          get: () => !!o.T,
          set: (v) => {
            o.T = v ? 300 : undefined;
            this.E0 = null;
          },
        },
        ...(o.T
          ? [
              {
                label: "wall temperature",
                min: 10,
                max: 3000,
                log: true,
                get: () => o.T,
                set: (v) => (o.T = v),
                f: (v) => v.toFixed(0) + " K",
              },
            ]
          : []),
        {
          label: "atoms stick to it (as to graphite)",
          check: true,
          get: () => !!o.sticky,
          set: (v) => {
            o.sticky = v;
            this.E0 = null;
          },
        },
      ];
    },
    fieldsOf() {
      const Q = this.a.filter((p) => AT[p.t].q),
        { Ex, Ey } = this.o;
      if (!Q.length && !Ex && !Ey) return [];
      const k = KCOUL / VNM / (this.o.implicit ? 78.4 : 1); // V nm per charge e
      return [
        {
          name: `electric field E${Q.length ? ", averaged over recent frames" : ""}`,
          col: FIELD_E,
          avg: true,
          f: (X, Y) => {
            const x = X * 1e9,
              y = Y * 1e9;
            let fx = Ex,
              fy = Ey;
            for (const p of Q) {
              const dx = x - p.x,
                dy = y - p.y,
                r2 = dx * dx + dy * dy + 0.01, // blunt inside an atom, 0.1 nm
                e = (k * AT[p.t].q) / (r2 * Math.sqrt(r2));
              fx += e * dx;
              fy += e * dy;
            }
            return [fx, fy];
          },
        },
      ];
    },
    draw(c, W, H, sm) {
      const s = sm * 1e-9,
        P = (x, y) => [W / 2 + x * s, H / 2 - y * s];
      for (const w of this.walls) {
        c.strokeStyle =
          w === this.sel
            ? "#3182ce"
            : w.T
              ? w.T > this.o.T
                ? "#e53e3e"
                : "#3182ce"
              : w.sticky
                ? "#2d3748"
                : "#4a5568";
        c.lineWidth = w.piston ? 7 : w.sticky ? 5 : w.T ? 4 : 2.5;
        c.setLineDash(w.sticky ? [3, 2] : []);
        c.beginPath();
        c.moveTo(...P(w.x1, w.y1));
        c.lineTo(...P(w.x2, w.y2));
        c.stroke();
        c.setLineDash([]);
        if (w.piston) {
          const [x, y] = P(0, w.y1);
          SB.arrow(c, x, y - 34, x, y - 6, "#2d3748");
          SB.text(
            c,
            `piston, P_ext = ${(w.Pext * 1.66054).toFixed(2)} mN/m`,
            x + 8,
            y - 16,
            "#2d3748",
            11
          );
        }
        if (w.T)
          SB.text(
            c,
            `${w.T.toFixed(0)} K`,
            ...P((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2),
            w.T > this.o.T ? "#c53030" : "#2b6cb0",
            11
          );
      }
      if (this.flashed > 0) {
        c.fillStyle = `rgba(99,179,237,${0.45 * this.flashed})`;
        c.fillRect(0, 0, ...(SB.scr ?? [W, H]).slice(0, 2));
      }
      for (const m of this.mols) {
        for (const [i, j] of m.cons) {
          c.strokeStyle = "#718096";
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(...P(this.a[i].x, this.a[i].y));
          c.lineTo(...P(this.a[j].x, this.a[j].y));
          c.stroke();
        }
        for (const i of m.idx) {
          const p = this.a[i],
            t = AT[p.t];
          const [X, Y] = P(p.x, p.y);
          if (p.th !== undefined) {
            // water's three arms
            c.strokeStyle = "#2b6cb0";
            c.lineWidth = 2;
            c.beginPath();
            for (let k = 0; k < 3; k++) {
              const g = p.th + k * 120 * deg;
              c.moveTo(X, Y);
              c.lineTo(
                X + Math.cos(g) * 0.5 * HB.r * s,
                Y - Math.sin(g) * 0.5 * HB.r * s
              );
            }
            c.stroke();
          }
          SB.disc(
            c,
            X,
            Y,
            (t.s / 2) * s,
            p.ion ? ["#fed7e2", "#b83280"] : t.col,
            m === this.sel ? "#3182ce" : null
          );
          if (this.o.phase && i === m.idx[0] && p.ph && this.mols.length > 8) {
            const col = {
              solid: "#2c5282",
              glass: "#805ad5",
              liquid: "#38b2ac",
              ion: "#b83280",
            }[p.ph];
            if (col) {
              c.strokeStyle = col;
              c.lineWidth = 2;
              c.beginPath();
              c.arc(X, Y, Math.max(2, (t.s / 2) * s + 1), 0, 7);
              c.stroke();
            }
          }
          if (p.ion && t.s * s > 9) sign(c, "+", X, Y);
          if (t.q && t.s > 0.2)
            sign(c, t.q > 0 ? "+" : "−", P(p.x, p.y)[0], P(p.x, p.y)[1]);
        }
      }
      if (this.o.curve) this.drawCurve(c, W, H);
      if (this.o.hist && this.a.length > 8) {
        // speeds of the commonest atom against the 2D Maxwell–Boltzmann law at the measured temperature
        const cnt = {};
        for (const p of this.a) cnt[p.t] = (cnt[p.t] ?? 0) + 1;
        const t = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0],
          m = AT[t].m,
          T = this.temperature(),
          vmax = 4 * Math.sqrt((kB * T) / m),
          nb = 24,
          bins = new Array(nb).fill(0);
        for (const p of this.a)
          if (p.t === t)
            bins[
              Math.min(nb - 1, Math.floor((Math.hypot(p.vx, p.vy) / vmax) * nb))
            ]++;
        this.vh = (this.vh ?? bins).map((v, i) => 0.97 * v + 0.03 * bins[i]);
        const x0 = 10,
          y0 = (SB.scr?.[1] ?? H) - 146,
          w = 236,
          hh = 90;
        SB.hist(
          c,
          x0,
          y0,
          w,
          hh,
          this.vh,
          "#8cc4d6",
          `${t} speeds vs Maxwell–Boltzmann, ${T.toFixed(0)} K`
        );
        const N = cnt[t],
          dv = vmax / nb,
          mx = Math.max(1, ...this.vh);
        c.strokeStyle = SB.INK.red;
        c.lineWidth = 2;
        c.beginPath();
        for (let i = 0; i <= 60; i++) {
          const v = (i / 60) * vmax,
            f =
              ((N * dv * m * v) / (kB * T)) *
              Math.exp((-m * v * v) / (2 * kB * T));
          c.lineTo(x0 + (i / 60) * w, y0 + hh - ((hh - 16) * f) / mx);
        }
        c.stroke();
      }
    },
    /** energy a molecule holds against temperature: a jump is a change of phase */
    drawCurve(c, W, H) {
      if (SB.scr) [W, H] = SB.scr;
      const L = this.curvePts ?? [];
      if (L.length < 3) return;
      const x0 = this.o.hist ? 312 : 56,
        y0 = H - 68,
        w = Math.min(230, W - x0 - 110),
        h = 90;
      let [a, b, lo, hi] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const [T, u] of L) {
        a = Math.min(a, T);
        b = Math.max(b, T);
        lo = Math.min(lo, u);
        hi = Math.max(hi, u);
      }
      b = Math.max(b, a + 1);
      hi = Math.max(hi, lo + 0.1);
      SB.paper(c, x0 - 48, y0 - h - 20, w + 62, h + 42);
      c.strokeStyle = SB.INK.axis;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x0, y0 - h);
      c.lineTo(x0, y0);
      c.lineTo(x0 + w, y0);
      c.stroke();
      // averaged in slices of temperature, so the steps show through the jitter
      const n = 44,
        bin = Array.from({ length: n }, () => [0, 0]);
      c.fillStyle = "rgba(0,121,160,.3)";
      for (const [T, u] of L) {
        const f = (T - a) / (b - a);
        c.fillRect(x0 + f * w - 1, y0 - ((u - lo) / (hi - lo)) * h - 1, 2, 2);
        const k = Math.min(n - 1, Math.floor(f * n));
        bin[k][0] += u;
        bin[k][1]++;
      }
      c.strokeStyle = SB.INK.red;
      c.lineWidth = 2;
      c.beginPath();
      bin.forEach(([u, m], k) => {
        if (m > 2)
          c.lineTo(
            x0 + ((k + 0.5) / n) * w,
            y0 - ((u / m - lo) / (hi - lo)) * h
          );
      });
      c.stroke();
      SB.note(
        c,
        "energy per molecule (kJ/mol)",
        x0 - 40,
        y0 - h - 5,
        SB.INK.text,
        13
      );
      SB.note(
        c,
        hi.toFixed(1),
        x0 - 4,
        y0 - h + 12,
        SB.INK.number,
        12,
        "right"
      );
      SB.note(c, lo.toFixed(1), x0 - 4, y0, SB.INK.number, 12, "right");
      SB.note(c, `T: ${a.toFixed(0)} K`, x0, y0 + 14, SB.INK.number, 12);
      SB.note(
        c,
        `${b.toFixed(0)} K`,
        x0 + w,
        y0 + 14,
        SB.INK.number,
        12,
        "right"
      );
    },
    sides() {
      // with a divider: how many of each kind are on each side (Graham's law: rate ∝ 1/√m)
      const d = this.walls.find((w) => w.div);
      if (!d) return "";
      const c = {};
      for (const m of this.mols) {
        const x = this.a[m.idx[0]].x,
          k = MOL[m.k].name;
        c[k] ??= [0, 0];
        c[k][x < d.x1 ? 0 : 1]++;
      }
      return Object.entries(c)
        .map(
          ([k, [l, r]]) =>
            `<tr><td>${k}: left · right of the divider</td><td class="num">${l} · ${r}</td></tr>`
        )
        .join("");
    },
    drift() {
      // ions in implicit water with a field: measured mean speed along E against Nernst–Einstein v = qE·D/kT
      if (!this.o.implicit || !this.o.Ex || !this.vsum) return "";
      let h = "";
      for (const [t, [sx, st]] of Object.entries(this.vsum)) {
        if (st <= 0) continue;
        const v =
          (AT[t].q * this.o.Ex * VNM * this.Dwater(t)) / (kB * this.o.T);
        h += `<tr><td>${t === "Na" ? "Na⁺" : t === "Cl" ? "Cl⁻" : t} drift: measured · $v=\\frac{qED}{k_{B}T}$</td><td class="num">${(sx / st).toFixed(4)} · ${v.toFixed(4)} nm/ps</td></tr>`;
      }
      if (h)
        h += `<tr><td colspan="2" class="note">The law is for a lone ion; here they run a little slower because opposite charges pull back on each other (the relaxation effect of Debye–Hückel–Onsager).</td></tr>`;
      return h;
    },
    readout() {
      if (!this.a.length)
        return `<h3>Molecules, built by you</h3><p class="note">Pick a molecule on the left, then tap inside the box.</p>`;
      const E = this.energy(),
        T = this.temperature(),
        lid = this.walls.find((w) => w.piston),
        area = 10 * ((lid ? lid.y1 : 5) + 5),
        Pw = this.pres.length
          ? this.pres.reduce((a, b) => a + b, 0) / this.pres.length
          : 0,
        nmol = this.mols.length;
      return `<h3>Molecules, built by you</h3><table>
        <tr><td>molecules · atoms</td><td class="num">${nmol} · ${this.a.length}</td></tr>
        <tr><td>temperature (from $\\frac{1}{2}mv^{2}$, per degree of freedom)</td><td class="num">${T.toFixed(1)} K</td></tr>
        <tr><td>energy $E$ (kinetic + LJ + Coulomb + walls + fields)</td><td class="num">${(E / nmol).toFixed(4)} kJ/mol per molecule</td></tr>
        <tr><td>energy drift since start</td><td class="num">${this.open ? "heat bath on" : fmtE(Math.abs((E - this.E0) / (this.K || 1)), 1) + " of KE"}</td></tr>
        ${this.count ? `<tr><td>reactions so far · heat they gave</td><td class="num">${this.count} · ${(-this.bound).toFixed(0)} kJ/mol</td></tr>` : ""}
        <tr><td>wall pressure (2D: force per length)</td><td class="num">${(Pw * 1.66054).toFixed(3)} mN/m</td></tr>
        <tr><td>ideal gas $\\frac{Nk_{B}T}{A}$</td><td class="num">${(((nmol * kB * T) / area) * 1.66054).toFixed(3)} mN/m</td></tr>
        ${this.cnt && nmol > 8 ? `<tr><td>solid · glass · liquid · gas${this.cnt.ion ? " · ions" : ""}</td><td class="num">${["solid", "glass", "liquid", "gas", ...(this.cnt.ion ? ["ion"] : [])].map((k) => `${((100 * this.cnt[k]) / nmol).toFixed(0)} %`).join(" · ")}</td></tr>` : ""}
        ${this.o.thermo ? `<tr><td>thermostat set to</td><td class="num">${this.o.T.toFixed(0)} K</td></tr>` : ""}
        ${
          this.cnt?.ion
            ? Object.entries(this.sahaX)
                .map(
                  ([t, x]) =>
                    `<tr><td>${t} ionised, by Saha's law</td><td class="num">${(100 * x).toPrecision(3)} %</td></tr>`
                )
                .join("") +
              `<tr><td>Debye length: how far a charge is felt</td><td class="num">${(1 / this.kappa).toPrecision(3)} nm</td></tr>`
            : ""
        }
        <tr><td>time</td><td class="num">${this.t.toFixed(2)} ps</td></tr>${this.stuck ? `<tr><td colspan="2" class="note">The clock stands still: two atoms meet too hard for any step this can take. Cool them, or start again.</td></tr>` : ""}${this.sides()}${this.drift()}</table>
        <p class="note">Classical MD in a plane (a 2D slice of the real thing, so pressure is a force per length). Parameters: noble gases from viscosity data, methane, N₂, O₂ and alkanes from TraPPE, water rigid TIP3P (CHARMM), ions Joung–Cheatham. All pairs, no cutoff, dt = 2 fs. Atoms are classical: fine for these heavy atoms at room temperature, wrong for helium below about 20 K. A flat world melts and boils sooner than ours: argon near 48 K here, 84 K in space. Nothing tells a molecule its phase; the colours only read off its neighbours.</p>`;
    },
    eqs() {
      const L = [
        [
          "Force between two atoms (Lennard-Jones)",
          String.raw`U\left(r\right)=4\varepsilon\left[\left(\frac{\sigma}{r}\right)^{12}-\left(\frac{\sigma}{r}\right)^{6}\right],\qquad m\ddot{\vec{r}}=-\nabla U`,
        ],
        [
          "Speeds in a flat gas (Maxwell–Boltzmann)",
          String.raw`f\left(v\right)=\frac{mv}{k_{B}T}\,e^{-\frac{mv^{2}}{2k_{B}T}},\qquad\frac{f_{d}}{2}k_{B}T=\left\langle K\right\rangle`,
        ],
      ];
      if (this.a.some((p) => AT[p.t].q))
        L.push([
          "Force between charges (Coulomb)",
          String.raw`U\left(r\right)=\frac{1}{4\pi\varepsilon_{0}\varepsilon_{r}}\frac{q_{1}q_{2}}{r}`,
        ]);
      if (this.o.thermo || this.o.implicit)
        L.push([
          "Heat bath (Langevin)",
          String.raw`m\dot{\vec{v}}=\vec{F}-m\xi\vec{v}+\sqrt{2m\xi k_{B}T}\,\vec{\eta}\left(t\right)`,
        ]);
      if (this.a.some((p) => p.t === "Wm"))
        L.push([
          "Bond between two water arms",
          String.raw`U_{\mathrm{HB}}=-\varepsilon_{\mathrm{HB}}\,G\left(r-r_{\mathrm{HB}}\right)G\left(\hat{\imath}\cdot\hat{u}-1\right)G\left(\hat{\jmath}\cdot\hat{u}+1\right),\quad G\left(x\right)=e^{-\frac{x^{2}}{2w^{2}}}`,
        ]);
      if (this.a.some((p) => p.t === "Hat" || p.t === "Clat"))
        L.push(
          [
            "A chain that feeds itself",
            String.raw`\mathrm{Cl}+\mathrm{H_{2}}\to\mathrm{HCl}+\mathrm{H},\qquad\mathrm{H}+\mathrm{Cl_{2}}\to\mathrm{HCl}+\mathrm{Cl}+189\,\mathrm{kJ/mol}`,
          ],
          [
            "Which meetings react: speed along the line between them",
            String.raw`\frac{1}{2}\mu v_{r}^{2}>E_{a},\qquad\mu=\frac{m_{1}m_{2}}{m_{1}+m_{2}}`,
          ]
        );
      if (this.cnt?.ion)
        L.push(
          [
            "Share of atoms ionised (Saha)",
            String.raw`\frac{x^{2}}{1-x}=\frac{1}{n}\frac{2g_{+}}{g_{0}}\left(\frac{2\pi m_{e}k_{B}T}{h^{2}}\right)^{3/2}e^{-\frac{I}{k_{B}T}}`,
          ],
          [
            "Push between ions in a plasma (Debye)",
            String.raw`U\left(r\right)=\frac{e^{2}}{4\pi\varepsilon_{0}r}e^{-r/\lambda_{D}},\qquad\lambda_{D}=\sqrt{\frac{\varepsilon_{0}k_{B}T}{n_{e}e^{2}}}`,
          ]
        );
      return L;
    },
  };
  MO.clear();
  const fill = (k, n, x0, x1, y0, y1, T) => {
    for (let i = 0; i < n; i++)
      for (let t = 0; t < 30; t++)
        if (
          MO.addMol(
            k,
            x0 + Math.random() * (x1 - x0),
            y0 + Math.random() * (y1 - y0),
            0,
            0,
            undefined,
            T
          )
        )
          break;
  };
  /** a close-packed block, w atoms wide and h high */
  const block = (k, w, h, d, T) => {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        MO.addMol(
          k,
          (i - (w - 1) / 2 + (j & 1) / 2 - 0.25) * d,
          ((j - (h - 1) / 2) * d * Math.sqrt(3)) / 2,
          0,
          0,
          0,
          T
        );
  };
  /** flat ice: rings of six, every arm holding another's */
  const ice = (w, h) => {
    const d = HB.r;
    for (let i = -w; i <= w; i++)
      for (let j = -h; j <= h; j++)
        for (const up of [0, 1]) {
          const x = d * Math.sqrt(3) * (i + (j & 1) / 2),
            y = d * (1.5 * j + up);
          if (Math.hypot(x, y - d / 2) > 1.75) continue;
          if (MO.addMol("Wm", x, y, 0, 0, 0, 60))
            MO.a.at(-1).th = up ? -Math.PI / 2 : Math.PI / 2;
        }
  };
  MO.presets = [
    [
      "Argon gas",
      () => {
        MO.clear();
        MO.o.thermo = false;
        fill("Ar", 70, -4.6, 4.6, -4.6, 4.6, 300);
      },
    ],
    [
      "Light sets off hydrogen and chlorine",
      () => {
        MO.clear();
        MO.o.thermo = false;
        MO.o.warp = 5;
        fill("H2", 60, -4.7, 4.7, -4.7, 4.7, 300);
        fill("Cl2", 60, -4.6, 4.6, -4.6, 4.6, 300);
        MO.flashAt = 1.5;
      },
    ],
    [
      "Effusion: helium escapes faster than xenon",
      () => {
        MO.clear();
        MO.walls.push(
          { x1: 0, y1: -5, x2: 0, y2: -0.45, div: true },
          { x1: 0, y1: 0.45, x2: 0, y2: 5, div: true }
        );
        fill("He", 30, -4.6, -0.5, -4.6, 4.6, 300);
        fill("Xe", 30, -4.6, -0.5, -4.6, 4.6, 300);
      },
    ],
    [
      "Heat flows from a hot wall to a cold one",
      () => {
        MO.clear();
        MO.walls.push(
          { x1: -4.7, y1: -4.7, x2: -4.7, y2: 4.7, T: 900 },
          { x1: 4.7, y1: -4.7, x2: 4.7, y2: 4.7, T: 60 }
        );
        fill("Ar", 80, -4.4, 4.4, -4.6, 4.6, 300);
      },
    ],
    [
      "Salt dissolves in a water droplet (thermostat at 300 K)",
      () => {
        // liquid density, not a vapour: molecules on a 0.31 nm grid filling a 2 nm disc; the ions' hydration
        // energy (hundreds of kJ/mol) would boil a small droplet, so the thermostat carries the heat away
        MO.clear();
        MO.o.T = 300;
        MO.o.thermo = true;
        MO.settle = MO.t + 2; // strong friction for the first 2 ps carries off the packing and hydration heat
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 2; j++)
            MO.addMol(
              (i + j) % 2 ? "Na" : "Cl",
              -0.3 + i * 0.29,
              -0.15 + j * 0.29,
              0,
              0,
              0,
              1
            );
        for (let x = -2; x <= 2; x += 0.31)
          for (let y = -2; y <= 2; y += 0.31)
            if (
              Math.hypot(x, y) < 2 &&
              (Math.abs(x) > 0.55 || Math.abs(y) > 0.4)
            )
              MO.addMol("H2O", x, y, 0, 0, undefined, 300);
      },
    ],
    // resting on a 160 K wall (argon melts at 84 K): heat enters through its bottom row
    [
      "An argon crystal melts on a hot plate",
      () => {
        MO.clear();
        MO.walls.push({ x1: -4.8, y1: -4.6, x2: 4.8, y2: -4.6, T: 160 });
        MO.place("crystal", 0, -3.53e-9, 0, 0, false);
      },
    ],
    [
      "A piston squeezes a gas",
      () => {
        MO.clear();
        fill("N2", 45, -4.6, 4.6, -4.6, 4.6, 300);
        MO.place("piston", 0, 0, 0, 0, false);
        MO.walls.find((w) => w.piston).Pext = 3;
      },
    ],
    [
      "A chain on a sticky surface",
      () => {
        MO.clear();
        MO.walls.push({ x1: -4.9, y1: -3, x2: 4.9, y2: -3, sticky: true });
        MO.addMol("C10", -0.7, 0, 0, 0, 0.2, 300);
        fill("Ar", 20, -4.5, 4.5, 0, 4.6, 300);
      },
    ],
    [
      "Salt ions drift apart in a field (implicit water)",
      () => {
        MO.clear();
        MO.o.implicit = true;
        MO.o.Ex = 1;
        MO.o.warp = 4;
        fill("Na", 10, -2, 2, -4, 4, 300);
        fill("Cl", 10, -2, 2, -4, 4, 300);
      },
    ],
    [
      "Argon melts, then boils",
      () => {
        MO.clear();
        block("Ar", 9, 14, 2 ** (1 / 6) * AT.Ar.s * 0.99, 18);
        Object.assign(MO.o, {
          thermo: true,
          T: 18,
          ramp: 0.7,
          curve: true,
          warp: 8,
          hist: false,
        });
      },
    ],
    [
      "A vapour condenses and freezes",
      () => {
        MO.clear();
        MO.o.warp = 8;
        fill("Ar", 120, -4.6, 4.6, -4.6, 4.6, 110);
        Object.assign(MO.o, {
          thermo: true,
          T: 110,
          ramp: -0.8,
          curve: true,
          hist: false,
        });
      },
    ],
    [
      "A glass: cooled too fast to line up",
      () => {
        MO.clear();
        // two kinds of atom, 65 to 35, melted first; then cooled hundreds of times faster than any metal in a mould
        const n = 15,
          d = 0.232;
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++)
            MO.addMol(
              Math.random() < 0.65 ? "KA" : "KB",
              (i - (n - 1) / 2 + (j & 1) / 2) * d,
              (j - (n - 1) / 2) * d * 0.9,
              0,
              0,
              0,
              1500
            );
        Object.assign(MO.o, {
          thermo: true,
          T: 900,
          ramp: -25,
          curve: true,
          warp: 8,
          hist: false,
        });
        MO.view = 6e-9;
      },
    ],
    [
      "Ice: open rings of six melt",
      () => {
        MO.clear();
        ice(6, 5);
        Object.assign(MO.o, {
          thermo: true,
          T: 200,
          ramp: 4,
          curve: true,
          warp: 4,
          hist: false,
        });
        MO.view = 6e-9;
      },
    ],
    [
      "Plasma: argon heated until it loses electrons",
      () => {
        MO.clear();
        fill("Ar", 50, -4.6, 4.6, -4.6, 4.6, 6000);
        Object.assign(MO.o, {
          thermo: true,
          T: 6000,
          ramp: 5000,
          warp: 0.4,
          hist: false,
        });
      },
    ],
  ];
  /** a part's colour, for the list of parts */
  MO.look = (k) => AT[MOL[k]?.at[0][0]]?.col;
  MO.sizeOf = (k) => 0.5e-9 * AT[MOL[k]?.at[0][0]]?.s;
  SB.molecules = MO;
})();
