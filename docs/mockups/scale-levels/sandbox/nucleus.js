// Nuclei: protons, neutrons and nuclei at their true sizes (R = 1.2 A^⅓ fm). Charged ones move under
// relativistic Coulomb forces between every pair; neutrons fly straight. Reactions happen on contact,
// or through the Coulomb barrier with the WKB tunnelling probability at closest approach. Every
// reaction and decay is balanced exactly: energy (rest masses from AME2020, kinetic, Coulomb) and
// momentum, so a Q value is never put in by hand. Slow neutrons react inside a disc whose area is the
// measured cross-section (1/v law), which is far bigger than the nucleus.
(() => {
  const UM = 931.49410242,
    MEM = 0.51099895,
    KE2 = 1.43996448, // e²/4πε₀, MeV·fm
    // 1/r, and inside half a femtometre what a ball of charge has there: its slope is the force
    // that kick() gives, or two protons born on one spot would gain energy from nothing
    over = (r) => (r > 0.5 ? 1 / r : (0.75 - r * r) / 0.25),
    HC = 197.3269804, // ħc, MeV·fm
    FMC = 3.33564095198e-24; // one fm/c in seconds
  const Y = YEAR;
  // atomic masses (u, AME2020); half-lives (s, NUBASE2020)
  const NU = {
    n: {
      name: "neutron",
      Z: 0,
      A: 1,
      u: 1.00866491595,
      half: 609.8,
      mode: "b-",
      d: "H1",
    },
    H1: { name: "proton", Z: 1, A: 1, u: 1.00782503223 },
    H2: { name: "deuteron ²H", Z: 1, A: 2, u: 2.01410177812 },
    H3: {
      name: "triton ³H",
      Z: 1,
      A: 3,
      u: 3.01604928132,
      half: 12.32 * Y,
      mode: "b-",
      d: "He3",
    },
    He3: { name: "helium-3", Z: 2, A: 3, u: 3.01602932197 },
    He4: { name: "α (helium-4)", Z: 2, A: 4, u: 4.00260325413 },
    Li6: { name: "lithium-6", Z: 3, A: 6, u: 6.0151228874 },
    Li7: { name: "lithium-7", Z: 3, A: 7, u: 7.0160034366 },
    Be8: {
      name: "beryllium-8",
      Z: 4,
      A: 8,
      u: 8.0053051,
      half: 8.19e-17,
      mode: "2a",
    },
    Be9: { name: "beryllium-9", Z: 4, A: 9, u: 9.012183065 },
    B10: { name: "boron-10", Z: 5, A: 10, u: 10.01293695 },
    B11: { name: "boron-11", Z: 5, A: 11, u: 11.00930536 },
    C12: { name: "carbon-12", Z: 6, A: 12, u: 12 },
    C14: {
      name: "carbon-14",
      Z: 6,
      A: 14,
      u: 14.0032419884,
      half: 5700 * Y,
      mode: "b-",
      d: "N14",
    },
    N14: { name: "nitrogen-14", Z: 7, A: 14, u: 14.00307400443 },
    O16: { name: "oxygen-16", Z: 8, A: 16, u: 15.99491461957 },
    O17: { name: "oxygen-17", Z: 8, A: 17, u: 16.9991317565 },
    Al27: { name: "aluminium-27", Z: 13, A: 27, u: 26.98153853 },
    P30: {
      name: "phosphorus-30",
      Z: 15,
      A: 30,
      u: 29.97831375,
      half: 149.9,
      mode: "b+",
      d: "Si30",
    },
    Si30: { name: "silicon-30", Z: 14, A: 30, u: 29.97377014 },
    Co60: {
      name: "cobalt-60",
      Z: 27,
      A: 60,
      u: 59.9338163,
      half: 5.2714 * Y,
      mode: "b-",
      d: "Ni60",
    },
    Ni60: { name: "nickel-60", Z: 28, A: 60, u: 59.9307859 },
    Kr92: {
      name: "krypton-92",
      Z: 36,
      A: 92,
      u: 91.926173094,
      half: 1.84,
      mode: "b-",
      d: "Rb92",
    },
    Rb92: {
      name: "rubidium-92",
      Z: 37,
      A: 92,
      u: 91.919728,
      half: 4.48,
      mode: "stop",
    },
    Ba141: {
      name: "barium-141",
      Z: 56,
      A: 141,
      u: 140.914403,
      half: 18.27 * 60,
      mode: "b-",
      d: "La141",
    },
    La141: {
      name: "lanthanum-141",
      Z: 57,
      A: 141,
      u: 140.910963,
      half: 3.92 * 3600,
      mode: "stop",
    },
    Au197: { name: "gold-197", Z: 79, A: 197, u: 196.96656879 },
    Au198: {
      name: "gold-198",
      Z: 79,
      A: 198,
      u: 197.9682437,
      half: 2.6941 * 86400,
      mode: "b-",
      d: "Hg198",
    },
    Hg198: { name: "mercury-198", Z: 80, A: 198, u: 197.9667686 },
    Po210: {
      name: "polonium-210",
      Z: 84,
      A: 210,
      u: 209.9828736,
      half: 138.376 * 86400,
      mode: "a",
      d: "Pb206",
    },
    Pb206: { name: "lead-206", Z: 82, A: 206, u: 205.9744653 },
    Th231: {
      name: "thorium-231",
      Z: 90,
      A: 231,
      u: 231.0363043,
      half: 25.52 * 3600,
      mode: "b-",
      d: "Pa231",
    },
    Th234: {
      name: "thorium-234",
      Z: 90,
      A: 234,
      u: 234.0436014,
      half: 24.1 * 86400,
      mode: "b-",
      d: "Pa234",
    },
    U235: {
      name: "uranium-235",
      Z: 92,
      A: 235,
      u: 235.0439301,
      half: 7.04e8 * Y,
      mode: "a",
      d: "Th231",
    },
    U236: {
      name: "uranium-236",
      Z: 92,
      A: 236,
      u: 236.0455682,
      half: 2.342e7 * Y,
      mode: "a",
      d: "Th232",
    },
    U238: {
      name: "uranium-238",
      Z: 92,
      A: 238,
      u: 238.0507884,
      half: 4.468e9 * Y,
      mode: "a",
      d: "Th234",
    },
    U239: {
      name: "uranium-239",
      Z: 92,
      A: 239,
      u: 239.0542933,
      half: 23.45 * 60,
      mode: "b-",
      d: "Np239",
    },
    Np239: {
      name: "neptunium-239",
      Z: 93,
      A: 239,
      u: 239.052939,
      half: 2.356 * 86400,
      mode: "b-",
      d: "Pu239",
    },
  };
  const OWN = new Set(Object.keys(NU));
  Object.assign(NU, SB.more?.nucleus.nuclides);
  for (const v of Object.values(NU)) {
    v.M = v.u * UM - v.Z * MEM; // the bare nucleus
    v.R = v.A === 1 ? 0.85 : 1.2 * Math.cbrt(v.A);
  }
  // channels on contact; thermal neutron cross-sections (barns) with a fast-neutron floor
  const RX = {
    "n+U235": [
      {
        out: ["Ba141", "Kr92", "n", "n", "n"],
        sig: 584.3,
        fast: 1.2,
        fission: true,
      },
      { out: ["U236", "g"], sig: 98.8, fast: 0.1 },
    ],
    "n+U238": [{ out: ["U239", "g"], sig: 2.68, fast: 0.07 }],
    "n+B10": [{ out: ["Li7", "He4"], sig: 3837, fast: 0.5 }],
    "n+Li6": [{ out: ["H3", "He4"], sig: 940, fast: 0.2 }],
    "n+He3": [{ out: ["H3", "H1"], sig: 5333, fast: 0.8 }],
    "n+H1": [{ out: ["H2", "g"], sig: 0.3326, fast: 0.0001 }],
    "n+N14": [{ out: ["C14", "H1"], sig: 1.83, fast: 0.02 }],
    "n+Au197": [{ out: ["Au198", "g"], sig: 98.65, fast: 0.1 }],
    "H2+H3": [{ out: ["He4", "n"] }],
    "H2+H2": [{ out: ["He3", "n"] }, { out: ["H3", "H1"] }],
    "H2+He3": [{ out: ["He4", "H1"] }],
    "H1+Li7": [{ out: ["He4", "He4"] }],
    "H1+Li6": [{ out: ["He3", "He4"] }],
    "H1+B11": [{ out: ["He4", "Be8"] }],
    "Be9+He4": [{ out: ["C12", "n"] }],
    "He4+N14": [{ out: ["O17", "H1"] }],
    "Al27+He4": [{ out: ["P30", "n"] }],
  };
  const ELASTIC = {
    H1: 20.49,
    H2: 3.39,
    C12: 4.75,
    O16: 3.76,
    U235: 15,
    U238: 9.28,
    Au197: 7.9,
    B10: 2.2,
    Li6: 0.7,
  }; // barns
  const names = new Map();
  const key = (a, b) => {
    let of = names.get(a);
    if (!of) names.set(a, (of = new Map()));
    let k = of.get(b);
    if (!k)
      of.set(
        b,
        (k = [a, b]
          .sort((x, y) => (x === "n" ? -1 : y === "n" ? 1 : x < y ? -1 : 1))
          .join("+"))
      );
    return k;
  };
  for (const [k, v] of Object.entries(SB.more?.nucleus.reactions ?? {}))
    RX[key(...k.split("+"))] = v;
  // the electron's mean share of Q, from the allowed shape
  const meanShare = (Q) => {
    let a = 0,
      b = 0;
    for (let i = 0.5; i < 200; i++) {
      const T = (Q * i) / 200,
        w = Math.sqrt(T * T + 2 * T * MEM) * (T + MEM) * (Q - T) ** 2;
      a += w * T;
      b += w;
    }
    return a / b / Q;
  };
  /** a momentum (MeV/c) in a frame that moves at (bx, by) of light's speed, as seen from here */
  const boosted = (qx, qy, m, bx, by) => {
    const b2 = bx * bx + by * by,
      gam = 1 / Math.sqrt(1 - b2),
      f =
        b2 > 0
          ? ((gam - 1) * (bx * qx + by * qy)) / b2 + gam * Math.hypot(m, qx, qy)
          : 0;
    return [qx + f * bx, qy + f * by];
  };
  const E_SITE = 25e-6; // MeV: about what it takes to knock an atom out of its place in a solid
  const sprites = {};
  Look.onchange(() => Object.keys(sprites).forEach((k) => delete sprites[k]));
  function sprite(k) {
    // the nucleus drawn once from packed nucleons, then scaled
    if (sprites[k]) return sprites[k];
    const N = NU[k],
      px = 8,
      R = N.R + 0.85,
      cv = document.createElement("canvas");
    cv.width = cv.height = Math.ceil(2 * R * px);
    const g = cv.getContext("2d"),
      pts = pack(N.A, N.Z, 7 + N.A * 31 + N.Z).sort((a, b) => a.p[2] - b.p[2]);
    for (const q of pts)
      ball(
        g,
        cv.width / 2 + q.p[0] * px,
        cv.height / 2 - q.p[1] * px,
        0.85 * px,
        q.proton ? "#feb2b2" : "#e2e8f0",
        q.proton ? "#c53030" : "#718096"
      );
    return (sprites[k] = { cv, R });
  }
  const NC = {
    name: "Nucleus",
    view: 6e-14,
    o: { auto: true, warp: 1e-21, tunnel: true, hold: true },
    b: [],
    em: [],
    flashes: [],
    log: [],
    t: 0,
    esc: 0,
    items: [
      ...[
        "n",
        "H1",
        "H2",
        "H3",
        "He3",
        "He4",
        "Li6",
        "Li7",
        "Be9",
        "B10",
        "B11",
        "C12",
        "C14",
        "N14",
        "O16",
        "Al27",
        "Co60",
        "Au197",
        "Po210",
        "U235",
        "U238",
        ...Object.keys(NU).filter((k) => !OWN.has(k)),
      ].map((k) => ({
        k,
        name: NU[k].name,
        g:
          NU[k].A <= 4
            ? "Light"
            : NU[k].A <= 30
              ? "Medium"
              : NU[k].A <= 150
                ? "Heavy"
                : "Heaviest",
        help: `${NU[k].half ? `half-life ${SB.span(NU[k].half)}; ` : "stable; "}tap: at rest; drag: thrown (energy from the length)`,
      })),
      {
        k: "emit",
        name: "Particle source",
        g: "Tools",
        help: "a steady stream; set what and how fast",
      },
    ],
    clock() {
      return `1 s on screen = ${SB.si(this.warp() * (this.pace ?? 1), "s")}${this.o.auto ? " (follows the fastest)" : ""}${SB.late(this)}`;
    },
    warp() {
      if (this.shared) return this.shared; // one clock with the particles beside them (cross.js)
      if (!this.o.auto) return this.o.warp;
      let v = 0;
      for (const p of this.b)
        v = Math.max(v, Math.hypot(p.px, p.py) / this.En(p));
      return v > 1e-9 ? (this.view / 1e-15 / (5 * v)) * FMC : this.o.warp;
    },
    env() {
      return [
        { label: "clock follows the fastest particle", check: true, k: "auto" },
        ...(this.o.auto
          ? []
          : [
              {
                label: "time warp",
                min: 1e-24,
                max: 1e-15,
                log: true,
                k: "warp",
                f: (v) => SB.si(v, "s") + "/s",
              },
            ]),
        {
          label: "view width",
          min: 1e-14,
          max: 5e-12,
          log: true,
          get: () => this.view,
          set: (v) => (this.view = v),
          f: (v) => SB.si(v, "m"),
        },
        {
          label: "tunnelling through the Coulomb barrier",
          check: true,
          k: "tunnel",
        },
        {
          label: "nuclei placed at rest are held by the solid around them",
          check: true,
          k: "hold",
        },
        { label: "Skip ahead to the next decay", button: () => this.skip() },
      ];
    },
    clear() {
      this.b = [];
      this.em = [];
      this.flashes = [];
      this.log = [];
      this.t = 0;
      this.esc = 0;
      this.E0 = null;
      this.pairs = new Map();
    },
    En(p) {
      return Math.sqrt(p.M * p.M + p.px * p.px + p.py * p.py);
    },
    add(k, x, y, KE = 0, ang = 0) {
      const N = NU[k],
        pm = Math.sqrt(KE * KE + 2 * KE * N.M),
        p = {
          k,
          Z: N.Z,
          A: N.A,
          M: N.M,
          R: N.R,
          x,
          y,
          px: pm * Math.cos(ang),
          py: pm * Math.sin(ang),
          id: Math.random(),
        };
      if (N.half && N.mode !== "stop")
        p.tD = this.t + (N.half / Math.LN2) * SB.expo();
      // a target in a real solid sits among electrons and neighbours that hold it; bare, it would fly off its neighbours
      if (KE === 0 && k !== "n" && this.o.hold) p.held = true;
      this.b.push(p);
      this.E0 = null;
      return p;
    },
    dragLabel(dx, dy) {
      return `KE = ${SB.si(this.dragKE(dx, dy) * 1e6, "eV")}`;
    },
    dragKE(dx, dy) {
      return (
        10 ** (-8 + 10 * Math.min(1, Math.hypot(dx, dy) / (this.view / 2)))
      ); // 10 meV to 100 MeV
    },
    place(k, x, y, dx, dy, dragged) {
      const X = x / 1e-15,
        Yy = y / 1e-15,
        ang = Math.atan2(dy, dx);
      if (k === "emit")
        this.em.push({
          k,
          x: X,
          y: Yy,
          ang: dragged ? ang : 0,
          sp: "He4",
          KE: 5,
          rate: 2,
          w: 0,
          acc: 0,
        });
      else
        this.add(
          k,
          X,
          Yy,
          dragged ? this.dragKE(dx, dy) : k === "n" ? 0.0253e-6 : 0,
          dragged ? ang : 0
        );
    },
    U(list) {
      let U = 0;
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++)
          if (list[i].Z && list[j].Z)
            U +=
              KE2 *
              list[i].Z *
              list[j].Z *
              over(Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y));
      return U;
    },
    energy() {
      return this.b.reduce((s, p) => s + this.En(p), 0) + this.U(this.b);
    },
    // -------------------------------------------------- reactions with exact energy and momentum
    /** the split of what comes out: phase space for three bodies, exact two-body kinematics for the last two */
    react(parents, outs, opts = {}) {
      const others = this.b.filter((p) => !parents.includes(p)),
        E1 =
          parents.reduce((s, p) => s + this.En(p), 0) +
          this.U(parents) +
          others.reduce(
            (s, o) =>
              s +
              parents.reduce(
                (t, p) =>
                  t +
                  (p.Z && o.Z
                    ? KE2 * p.Z * o.Z * over(Math.hypot(p.x - o.x, p.y - o.y))
                    : 0),
                0
              ),
            0
          );
      let Px = parents.reduce((s, p) => s + p.px, 0),
        Py = parents.reduce((s, p) => s + p.py, 0);
      const Mt = parents.reduce((s, p) => s + p.M, 0),
        cx = parents.reduce((s, p) => s + p.M * p.x, 0) / Mt,
        cy = parents.reduce((s, p) => s + p.M * p.y, 0) / Mt;
      const extra = [];
      let budget = E1;
      // neutrons from fission: a Maxwellian (T = 1.3 MeV) each, flying off evenly
      const ks = outs.filter((k) => k !== "n" || !opts.fission);
      if (opts.fission)
        for (const k of outs.filter((k) => k === "n")) {
          const T =
              -1.3 *
              (Math.log(1 - Math.random()) +
                Math.log(1 - Math.random()) *
                  Math.cos((Math.PI * Math.random()) / 2) ** 2),
            a = Math.random() * 2 * Math.PI,
            pm = Math.sqrt(T * T + 2 * T * NU.n.M),
            q = {
              k: "n",
              Z: 0,
              A: 1,
              M: NU.n.M,
              R: NU.n.R,
              x: cx + 3 * Math.cos(a),
              y: cy + 3 * Math.sin(a),
              px: pm * Math.cos(a),
              py: pm * Math.sin(a),
              id: Math.random(),
              tD: this.t + (NU.n.half / Math.LN2) * SB.expo(),
            };
          extra.push(q);
          budget -= this.En(q);
          Px -= q.px;
          Py -= q.py;
        }
      // a third product goes off first, with its share of phase space: ∝ √(x(1 − x)) of the most it can have
      for (const k of ks.splice(2)) {
        const N = NU[k],
          rest = ks.reduce((s, q) => s + (q === "g" ? 0 : NU[q].M), 0),
          a = Math.random() * 2 * Math.PI,
          far = 1.5 * (N.R + ks.reduce((s, q) => s + (NU[q]?.R ?? 0), 0)),
          q = {
            k,
            Z: N.Z,
            A: N.A,
            M: N.M,
            R: N.R,
            x: cx + far * Math.cos(a),
            y: cy + far * Math.sin(a),
            id: Math.random(),
          },
          // the push it still has from everything around it, and the push of the two that are left
          lift =
            this.U([q, ...others, ...extra]) - this.U([...others, ...extra]),
          Zs = ks.map((j) => NU[j]?.Z ?? 0),
          Z2 = Zs.reduce((s, z) => s + z, 0),
          // what the last two keep as pushes: with this one, with each other and with the rest
          pair =
            (KE2 * N.Z * Z2) / far +
            (KE2 * Zs[0] * Zs[1]) /
              ks.reduce((s, j) => s + (NU[j]?.R ?? 0), 0.5) +
            this.U([{ x: cx, y: cy, Z: Z2 }, ...others]) -
            this.U(others),
          W = Math.sqrt(Math.max(0, budget * budget - Px * Px - Py * Py)),
          free = W - rest - N.M - lift - pair;
        if (!(free > 0)) return false;
        let x;
        do x = Math.random();
        while (Math.random() > 2 * Math.sqrt(x * (1 - x)));
        const T = (x * free * rest) / (rest + N.M),
          pm = Math.sqrt(T * T + 2 * T * N.M);
        [q.px, q.py] = boosted(
          pm * Math.cos(a),
          pm * Math.sin(a),
          N.M,
          Px / budget,
          Py / budget
        );
        if (N.half && N.mode !== "stop")
          q.tD = this.t + (N.half / Math.LN2) * SB.expo();
        extra.push(q);
        budget -= this.En(q) + lift;
        Px -= q.px;
        Py -= q.py;
      }
      const near = others.concat(extra.filter((q) => q.Z));
      const [k1, k2] = ks,
        m1 = k1 === "g" ? 0 : NU[k1].M,
        m2 = k2 === "g" ? 0 : NU[k2].M,
        Z1 = k1 === "g" ? 0 : NU[k1].Z,
        Z2 = k2 === "g" ? 0 : NU[k2].Z,
        axis = Math.random() * 2 * Math.PI,
        ux = Math.cos(axis),
        uy = Math.sin(axis);
      let d = (k1 === "g" ? 0 : NU[k1].R) + (k2 === "g" ? 0 : NU[k2].R);
      if (opts.sep) d = opts.sep;
      for (let tries = 0; tries < 40; tries++) {
        const f1 = m2 / (m1 + m2 || 1),
          f2 = m1 / (m1 + m2 || 1),
          a = { x: cx - ux * d * f1, y: cy - uy * d * f1, Z: Z1 },
          b = { x: cx + ux * d * f2, y: cy + uy * d * f2, Z: Z2 },
          Uo =
            (Z1 && Z2 ? (KE2 * Z1 * Z2) / d : 0) +
            near.reduce(
              (s, o) =>
                s +
                (o.Z
                  ? KE2 *
                    o.Z *
                    ((Z1 ? Z1 * over(Math.hypot(a.x - o.x, a.y - o.y)) : 0) +
                      (Z2 ? Z2 * over(Math.hypot(b.x - o.x, b.y - o.y)) : 0))
                  : 0),
              0
            ),
          E = budget - Uo,
          W2 = E * E - Px * Px - Py * Py;
        if (isFinite(W2) && W2 > 0 && Math.sqrt(W2) >= m1 + m2) {
          // two-body split in the centre-of-mass frame, along the axis they were placed on, then boosted
          const W = Math.sqrt(W2),
            ps =
              Math.sqrt(
                Math.max(0, (W * W - (m1 + m2) ** 2) * (W * W - (m1 - m2) ** 2))
              ) /
              (2 * W),
            [p1x, p1y] = boosted(-ps * ux, -ps * uy, m1, Px / E, Py / E),
            [p2x, p2y] = boosted(ps * ux, ps * uy, m2, Px / E, Py / E);
          this.b = others.concat(extra);
          const made = [];
          for (const [k, q, qx, qy] of [
            [k1, a, p1x, p1y],
            [k2, b, p2x, p2y],
          ]) {
            if (k === "g") {
              this.esc += Math.hypot(qx, qy);
              this.flashes.push({
                x: q.x,
                y: q.y,
                ang: Math.atan2(qy, qx),
                t: 0.8,
                kind: "g",
                E: Math.hypot(qx, qy),
              });
              continue;
            }
            const N = NU[k],
              p = {
                k,
                Z: N.Z,
                A: N.A,
                M: N.M,
                R: N.R,
                x: q.x,
                y: q.y,
                px: qx,
                py: qy,
                id: Math.random(),
              };
            if (N.half && N.mode !== "stop")
              p.tD = this.t + (N.half / Math.LN2) * SB.expo();
            this.b.push(p);
            made.push(p);
          }
          const Q =
            parents.reduce((s, p) => s + p.M, 0) -
            ks.reduce((s, k) => s + (k === "g" ? 0 : NU[k].M), 0) -
            extra.reduce((s, q) => s + q.M, 0);
          this.log.unshift(
            `${opts.label ?? parents.map((p) => NU[p.k].name).join(" + ")} → ${[...ks, ...extra.map((q) => q.k)].map((k) => (k === "g" ? "γ" : NU[k].name)).join(" + ")}: Q = ${Q.toFixed(3)} MeV`
          );
          this.log.length = Math.min(this.log.length, 7);
          this.flashes.push({ x: cx, y: cy, t: 0.9, kind: "boom" });
          // what is left of a nucleus in a solid does not get far in it
          if (opts.solid || (k2 === "g" && parents.some((p) => p.held)))
            for (const p of made)
              if (p.A > 4) Object.assign(p, { solid: true, home: [cx, cy] });
          return true;
        }
        d *= 1.3;
      }
      return false; // not enough energy: below threshold
    },
    decay(p) {
      const N = NU[p.k];
      if (N.mode === "a")
        this.react([p], [N.d, "He4"], {
          sep:
            (KE2 * NU[N.d].Z * 2) /
            Math.max(0.5, N.M - NU[N.d].M - NU.He4.M - 0.05),
          label: `${N.name} α decay`,
          solid: p.held || p.solid,
        });
      else if (N.mode === "2a")
        this.react([p], ["He4", "He4"], {
          sep: 3.2,
          label: "beryllium-8 splits",
        });
      else if (N.mode === "b-" || N.mode === "b+") {
        // three bodies: the electron's energy from the allowed shape p·E·(Q − T)², directions at random, recoil balances
        const D = NU[N.d],
          Q = N.M - D.M - MEM;
        let T;
        do T = Math.random() * Q;
        while (
          Math.random() * Q * Q * (Q + MEM) * Math.sqrt(Q * Q + 2 * Q * MEM) >
          Math.sqrt(T * T + 2 * T * MEM) * (T + MEM) * (Q - T) ** 2
        );
        const pe = Math.sqrt(T * T + 2 * T * MEM),
          a1 = Math.random() * 2 * Math.PI,
          a2 = Math.random() * 2 * Math.PI,
          // where the nucleus rests: the neutrino takes just what electron and recoil leave it
          Er = N.M - T - MEM,
          Enu =
            (Er * Er - D.M * D.M - pe * pe) /
            (2 * (Er + pe * Math.cos(a1 - a2))),
          rx = -(pe * Math.cos(a1) + Enu * Math.cos(a2)),
          ry = -(pe * Math.sin(a1) + Enu * Math.sin(a2)),
          kick = Math.hypot(D.M, rx, ry) - D.M;
        const E0 = this.energy(),
          En = this.En(p);
        // seen from here the nucleus was moving, and all three go with it
        let [px, py] = boosted(rx, ry, D.M, p.px / En, p.py / En);
        if (p.held && kick < E_SITE) px = py = 0;
        else if (p.held)
          Object.assign(p, { held: false, solid: true, home: [p.x, p.y] });
        Object.assign(p, {
          k: N.d,
          Z: D.Z,
          A: D.A,
          M: D.M,
          R: D.R,
          px,
          py,
        });
        p.tD =
          D.half && D.mode !== "stop"
            ? this.t + (D.half / Math.LN2) * SB.expo()
            : undefined;
        // what the electron and the neutrino carry away, and the solid; the push on the other nuclei counts
        this.esc += E0 - this.energy();
        this.flashes.push(
          {
            x: p.x,
            y: p.y,
            ang: a1,
            t: 0.8,
            kind: N.mode === "b-" ? "e" : "e+",
            E: T,
          },
          { x: p.x, y: p.y, ang: a2, t: 0.8, kind: "nu", E: Enu }
        );
        this.log.unshift(
          `${N.name} β${N.mode === "b-" ? "⁻" : "⁺"} decay → ${D.name}: electron ${(T * 1000).toFixed(1)} keV, Q = ${Q.toFixed(4)} MeV`
        );
        this.log.length = Math.min(this.log.length, 7);
      }
    },
    sigma(k, n, E) {
      // the neutron's reaction cross-section on k at kinetic energy E (MeV), in fm²: 1/v law, floored by the fast value
      const ch = RX[key("n", k)] ?? [];
      return ch.map((c) => ({
        c,
        s:
          100 *
          Math.max(c.fast, c.sig * Math.sqrt(0.0253e-6 / Math.max(E, 1e-12))),
      }));
    },
    wkb(a, b, r) {
      // tunnelling at closest approach r: exp(−2∫ √(2μ(V_eff − E)) dr / ħc) from contact out to r
      const mu = (a.M * b.M) / (a.M + b.M),
        Rt = a.R + b.R,
        vx = a.px / this.En(a) - b.px / this.En(b),
        vy = a.py / this.En(a) - b.py / this.En(b),
        dx = a.x - b.x,
        dy = a.y - b.y,
        L = mu * Math.abs(dx * vy - dy * vx),
        V = (s) => (KE2 * a.Z * b.Z) / s + (L * L) / (2 * mu * s * s),
        E = V(r) + 0.5 * mu * ((dx * vx + dy * vy) / r) ** 2;
      if (r <= Rt) return 1;
      let I = 0;
      const n = 200;
      for (let i = 0; i < n; i++) {
        // r = r_turn − (r_turn − R) s², which takes the square root out of the end point
        const s = (i + 0.5) / n,
          rr = r - (r - Rt) * s * s,
          dr = 2 * (r - Rt) * s;
        I += (Math.sqrt(Math.max(0, 2 * mu * (V(rr) - E))) * dr) / n;
      }
      return Math.exp((-2 * I) / HC);
    },
    // -------------------------------------------------- stepping
    step(dtR) {
      const T = (dtR * this.warp()) / FMC; // fm/c this frame
      for (const e of this.em) {
        e.acc += dtR * e.rate;
        while (e.acc >= 1) {
          e.acc -= 1;
          const off = (Math.random() - 0.5) * e.w;
          this.add(
            e.sp,
            e.x - Math.sin(e.ang) * off,
            e.y + Math.cos(e.ang) * off,
            e.KE,
            e.ang
          );
        }
      }
      if (this.E0 == null) this.E0 = this.energy() + this.esc;
      let left = T,
        it = 0;
      const t0 = performance.now();
      while (left > 0 && this.b.length) {
        // the clock runs slower instead of the page stuttering
        // (among many nuclei one step is long, so it looks at the clock after each)
        if (
          (it++ & (this.b.length > 30 ? 0 : 7)) ===
            (this.b.length > 30 ? 0 : 7) &&
          it > 1 &&
          performance.now() - t0 > (SB.slice ?? 14)
        )
          break;
        let h = left;
        const C = this.b.filter((p) => p.Z);
        for (const p of C) {
          const E = this.En(p);
          p.vx = p.px / E;
          p.vy = p.py / E;
        }
        for (let i = 0; i < C.length; i++)
          for (let j = i + 1; j < C.length; j++) {
            const a = C[i],
              b = C[j];
            if (a.held && b.held) continue; // neither moves: no step limit from this pair
            const r = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2),
              v = Math.sqrt((a.vx - b.vx) ** 2 + (a.vy - b.vy) ** 2),
              mu = a.held ? b.M : b.held ? a.M : (a.M * b.M) / (a.M + b.M);
            h = Math.min(
              h,
              (0.03 * r) / (v + 1e-9),
              0.03 * Math.sqrt((r * r * r * mu) / (KE2 * a.Z * b.Z))
            );
          }
        for (const p of this.b)
          if (!p.Z)
            h = Math.min(
              h,
              Math.max(0.5, 0.2 * this.nearR(p)) /
                (Math.hypot(p.px, p.py) / this.En(p) + 1e-12)
            );
        h = Math.min(left, Math.max(h, 1e-4));
        this.kick(C, h / 2);
        for (const p of this.b) {
          const E = this.En(p);
          p.ox = p.x;
          p.oy = p.y;
          p.x += (p.px / E) * h;
          p.y += (p.py / E) * h;
        }
        this.kick(C, h / 2);
        left -= h;
        this.t += h * FMC;
        this.contacts();
      }
      this.ran = this.b.length ? T - left : T;
      if (T > 0) SB.kept(this, this.ran / T);
      // decays whose time has come, and particles that left
      for (const p of [...this.b])
        if (p.tD !== undefined && this.t >= p.tD && this.b.includes(p))
          this.decay(p);
      const lim = (3 * (this.wide || this.view)) / 1e-15;
      for (const p of [...this.b])
        if (Math.abs(p.x) > lim || Math.abs(p.y) > lim) {
          if (p.solid) {
            this.stop(p);
            continue;
          }
          this.esc +=
            this.En(p) +
            this.U([p, ...this.b.filter((o) => o !== p)]) -
            this.U(this.b.filter((o) => o !== p));
          this.b = this.b.filter((o) => o !== p);
        }
      // a short trail per moving particle, so paths and deflections can be seen
      for (const p of this.b) {
        if (p.held) continue;
        (p.tr ??= []).push(p.x, p.y);
        if (p.tr.length > 120) p.tr.splice(0, 2);
      }
      for (const f of this.flashes) f.t -= dtR;
      this.flashes = this.flashes.filter((f) => f.t > 0);
    },
    /**
     * A recoiling nucleus of 0.1 MeV gets some tens of nanometres into a solid and stays there, ten
     * thousand times further than this view is wide. So the view goes with it: it is drawn where it began.
     */
    stop(p) {
      const E = this.energy();
      [p.x, p.y] = p.home;
      Object.assign(p, { px: 0, py: 0, held: true, solid: false, tr: [] });
      this.esc += E - this.energy();
      this.log.unshift(
        `${NU[p.k].name} came to rest in the solid a little further on; the view went with it`
      );
      this.log.length = Math.min(this.log.length, 7);
    },
    nearR(p) {
      let r = Infinity;
      for (const o of this.b)
        if (o !== p && o.Z) r = Math.min(r, Math.hypot(o.x - p.x, o.y - p.y));
      return r;
    },
    kick(C, h) {
      for (let i = 0; i < C.length; i++)
        for (let j = i + 1; j < C.length; j++) {
          const a = C[i],
            b = C[j],
            dx = a.x - b.x,
            dy = a.y - b.y,
            r2 = Math.max(dx * dx + dy * dy, 0.25), // two nuclei placed on one spot: contact handles them, this only avoids ∞
            f = (KE2 * a.Z * b.Z) / (r2 * Math.sqrt(r2));
          if (!a.held) {
            a.px += f * dx * h;
            a.py += f * dy * h;
          }
          if (!b.held) {
            b.px -= f * dx * h;
            b.py -= f * dy * h;
          }
        }
    },
    contacts() {
      const B = this.b;
      for (let i = 0; i < B.length; i++)
        for (let j = i + 1; j < B.length; j++) {
          const a = B[i],
            b = B[j];
          // a reaction gives a new list: only then may one of the two be gone
          if (this.b !== B && (!this.b.includes(a) || !this.b.includes(b)))
            continue;
          const neutron = !a.Z || !b.Z;
          if (neutron) {
            // a neutron: did its path this step pass inside the cross-section disc?
            const [n, t] = !a.Z ? [a, b] : [b, a];
            if (!n.ox && n.ox !== 0) continue;
            const E = this.En(n) - n.M;
            // the wide cross-sections of slow neutrons are the same all along a free path
            if (n.E0 !== E) {
              n.E0 = E;
              n.S0 = new Map();
              n.met ??= new Map(); // those it has just passed, and within what distance
            }
            let of = n.S0.get(t.k);
            if (!of) {
              const S = this.sigma(t.k, n, E),
                sr = S.reduce((s, x) => s + x.s, 0),
                sel =
                  100 *
                  (ELASTIC[t.k] ?? (2 * Math.PI * (t.R + 0.85) ** 2) / 100 / 1);
              of = { S, sr, sel };
              // how far away it can still do something
              of.far = Math.sqrt(Math.max(sr, t.Z ? sel : 0) / Math.PI);
              n.S0.set(t.k, of);
            }
            const { S, sr, sel } = of,
              was = n.met.get(t.id);
            if (was === undefined) {
              // out of its reach all along this step's path?
              const far = of.far + Math.abs(n.x - n.ox) + Math.abs(n.y - n.oy);
              if (
                !of.far ||
                Math.abs(t.x - n.x) > far ||
                Math.abs(t.y - n.y) > far
              )
                continue;
            }
            const [d] = SB.segDist(t.x, t.y, n.ox, n.oy, n.x, n.y);
            if (was && d > 1.2 * was) n.met.delete(t.id);
            if (n.met.has(t.id)) continue;
            if (sr > 0 && d < Math.sqrt(sr / Math.PI)) {
              let r = Math.random() * sr;
              for (const x of S)
                if ((r -= x.s) <= 0) {
                  if (
                    !this.react([n, t], x.c.out, {
                      fission: x.c.fission,
                      sep: x.c.fission
                        ? (KE2 * NU[x.c.out[0]].Z * NU[x.c.out[1]].Z) / 165
                        : undefined,
                    })
                  )
                    n.met.set(t.id, Math.sqrt(sr / Math.PI));
                  break;
                }
              continue;
            }
            if (t.Z !== 0 && d < Math.sqrt(sel / Math.PI)) {
              this.scatter(n, t);
              n.met.set(t.id, Math.sqrt(sel / Math.PI));
            }
            continue;
          }
          const dx = a.x - b.x,
            dy = a.y - b.y,
            r = Math.sqrt(dx * dx + dy * dy);
          // neither touching nor near enough to tunnel, now or by the next step
          if (r > 120 && r > a.R + b.R) continue;
          const vr =
              (dx * (a.px / this.En(a) - b.px / this.En(b)) +
                dy * (a.py / this.En(a) - b.py / this.En(b))) /
              r,
            k = key(a.k, b.k),
            ch = RX[k],
            pk = a.id + b.id;
          if (r < a.R + b.R) {
            if (
              ch &&
              this.react([a, b], ch[Math.floor(Math.random() * ch.length)].out)
            )
              continue;
            this.scatter(a, b);
            continue;
          }
          // closest approach: roll the tunnelling probability once per pass
          const prev = this.pairs.get(pk);
          this.pairs.set(pk, vr);
          if (
            ch &&
            this.o.tunnel &&
            prev !== undefined &&
            prev < 0 &&
            vr >= 0 &&
            r < 60
          ) {
            const P = this.wkb(a, b, r);
            a.lastP = b.lastP = P;
            if (
              Math.random() < P &&
              this.react(
                [a, b],
                ch[Math.floor(Math.random() * ch.length)].out,
                {
                  label: `tunnelled (P = ${fmtE(P, 2).replace(/<\/?sup>/g, "")}): ${NU[a.k].name} + ${NU[b.k].name}`,
                }
              )
            )
              this.tunnels = (this.tunnels ?? 0) + 1;
          }
        }
    },
    scatter(a, b) {
      // elastic: in the centre-of-mass frame the momentum turns to a random direction (hard contact: reflects along the line of centres)
      const Px = a.px + b.px,
        Py = a.py + b.py,
        E = this.En(a) + this.En(b),
        W = Math.sqrt(E * E - Px * Px - Py * Py),
        ps =
          Math.sqrt(
            Math.max(0, (W * W - (a.M + b.M) ** 2) * (W * W - (a.M - b.M) ** 2))
          ) /
          (2 * W),
        bx = Px / E,
        by = Py / E;
      let ang;
      if (!a.Z || !b.Z) ang = Math.random() * 2 * Math.PI;
      else ang = Math.atan2(a.y - b.y, a.x - b.x);
      a.held = b.held = false; // a knock-on: the struck nucleus is torn out of its place
      [a.px, a.py] = boosted(
        ps * Math.cos(ang),
        ps * Math.sin(ang),
        a.M,
        bx,
        by
      );
      [b.px, b.py] = boosted(
        -ps * Math.cos(ang),
        -ps * Math.sin(ang),
        b.M,
        bx,
        by
      );
    },
    /**
     * What a visible amount of the nuclei here does: each kind with its half-life,
     * Q value and the heat of one decay (a neutrino takes its share away), and how
     * many neutrons one thermal neutron makes among them (2.43 a fission).
     */
    sample() {
      const kinds = new Map();
      let fis = 0,
        cap = 0;
      for (const p of this.b) {
        if (!p.Z) continue;
        const N = NU[p.k];
        for (const c of RX[key("n", p.k)] ?? [])
          c.fission ? (fis += c.sig) : (cap += c.sig);
        let k = kinds.get(p.k);
        if (!k) {
          k = { k: p.k, name: N.name, A: N.A, count: 0 };
          if (N.half && N.d) {
            const D = NU[N.d];
            k.half = N.half;
            k.mode = N.mode;
            k.Q = N.M - D.M - (N.mode === "a" ? NU.He4.M : MEM);
            k.heat = N.mode === "a" ? k.Q : k.Q * meanShare(k.Q);
          }
          kinds.set(p.k, k);
        }
        k.count++;
      }
      return {
        kinds: [...kinds.values()],
        kinf: fis ? (2.43 * fis) / (fis + cap) : 0,
      };
    },
    skip() {
      // jump the clock to the next decay; what is moving fast has long left by then
      const next = Math.min(...this.b.map((p) => p.tD ?? Infinity));
      if (!isFinite(next)) return;
      const dt = next - this.t;
      for (const p of [...this.b])
        if (
          (Math.hypot(p.px, p.py) / this.En(p)) * (dt / FMC) >
          (3 * (this.wide || this.view)) / 1e-15
        ) {
          if (p.solid) {
            this.stop(p);
            continue;
          }
          this.esc += this.En(p);
          this.b = this.b.filter((o) => o !== p);
        }
      this.E0 = null;
      this.t = next;
      this.log.unshift(`skipped ${SB.span(dt)} ahead`);
      this.log.length = Math.min(this.log.length, 7);
    },
    // -------------------------------------------------- editing and drawing
    pick(x, y, s) {
      const X = x / 1e-15,
        Yy = y / 1e-15,
        tol = 14 / (s * 1e-15);
      let best = null,
        bd = tol;
      for (const p of [...this.em, ...this.b]) {
        const d = Math.hypot(p.x - X, p.y - Yy) - (p.R ?? 0);
        if (d < bd) [bd, best] = [d, p];
      }
      return best;
    },
    move(p, x, y) {
      p.x = x / 1e-15;
      p.y = y / 1e-15;
      p.tr = [];
      this.E0 = null;
    },
    remove(p) {
      this.b = this.b.filter((o) => o !== p);
      this.em = this.em.filter((o) => o !== p);
      this.E0 = null;
    },
    props(p) {
      if (p.k === "emit")
        return [
          {
            label: "particle",
            select: this.items.filter((i) => NU[i.k]).map((i) => [i.k, i.name]),
            get: () => p.sp,
            set: (v) => (p.sp = v),
          },
          {
            label: "kinetic energy",
            min: 1e-8,
            max: 200,
            log: true,
            get: () => p.KE,
            set: (v) => (p.KE = v),
            f: (v) => SB.si(v * 1e6, "eV"),
          },
          {
            label: "aim",
            min: -180,
            max: 180,
            step: 1,
            get: () => (p.ang * 180) / Math.PI,
            set: (v) => (p.ang = (v * Math.PI) / 180),
            f: (v) => v.toFixed(0) + "°",
          },
          {
            label: "beam width",
            min: 0,
            max: 400,
            get: () => p.w,
            set: (v) => (p.w = v),
            f: (v) => v.toFixed(0) + " fm",
          },
          {
            label: "particles per second",
            min: 0.2,
            max: 20,
            log: true,
            get: () => p.rate,
            set: (v) => (p.rate = v),
            f: (v) => v.toFixed(1),
          },
        ];
      return [
        {
          label: "kinetic energy",
          min: 1e-9,
          max: 500,
          log: true,
          get: () => this.En(p) - p.M,
          set: (v) => {
            const a = Math.atan2(p.py, p.px) || 0,
              pm = Math.sqrt(v * v + 2 * v * p.M);
            p.px = pm * Math.cos(a);
            p.py = pm * Math.sin(a);
            p.held = false;
            this.E0 = null;
          },
          f: (v) => SB.si(v * 1e6, "eV"),
        },
        {
          label: "direction",
          min: -180,
          max: 180,
          step: 1,
          get: () => (Math.atan2(p.py, p.px) * 180) / Math.PI,
          set: (v) => {
            const pm = Math.hypot(p.px, p.py);
            p.px = pm * Math.cos((v * Math.PI) / 180);
            p.py = pm * Math.sin((v * Math.PI) / 180);
          },
          f: (v) => v.toFixed(0) + "°",
        },
        {
          label: "held by the solid around it",
          check: true,
          get: () => !!p.held,
          set: (v) => (p.held = v),
        },
        ...(NU[p.k].half && NU[p.k].mode !== "stop"
          ? [{ label: "Decay it now", button: () => this.decay(p) }]
          : []),
      ];
    },
    fieldsOf() {
      const Q = this.b.filter((p) => p.Z);
      if (!Q.length) return [];
      return [
        {
          name: "electric field of the nuclei",
          col: FIELD_E,
          f: (X, Y) => {
            const x = X * 1e15,
              y = Y * 1e15;
            let fx = 0,
              fy = 0;
            for (const p of Q) {
              const dx = x - p.x,
                dy = y - p.y,
                r = Math.max(Math.hypot(dx, dy), 1e-3),
                R = Math.max(p.R, 0.85), // a uniform ball of charge inside
                e = (KE2 * p.Z) / Math.max(r, R) ** 3;
              fx += e * dx;
              fy += e * dy;
            }
            return [fx, fy];
          },
        },
      ];
    },
    draw(c, W, H, s) {
      const P = (x, y) => [W / 2 + x * 1e-15 * s, H / 2 - y * 1e-15 * s],
        fm = s * 1e-15;
      const hasN = this.b.some((p) => !p.Z);
      for (const p of this.b) {
        const [x, y] = P(p.x, p.y);
        if (hasN && p.Z && RX[key("n", p.k)]) {
          // the disc a slow neutron has to hit: its cross-section, not the nucleus
          const n = this.b.find((q) => !q.Z),
            sr = this.sigma(p.k, n, this.En(n) - n.M).reduce(
              (t, x) => t + x.s,
              0
            );
          c.setLineDash([3, 3]);
          c.strokeStyle = "rgba(47,133,90,.5)";
          c.beginPath();
          c.arc(x, y, Math.sqrt(sr / Math.PI) * fm, 0, 7);
          c.stroke();
          c.setLineDash([]);
        }
      }
      for (const p of this.b)
        if (p.tr?.length > 3) {
          c.strokeStyle = p.Z ? "rgba(197,48,48,.45)" : "rgba(113,128,150,.5)";
          c.lineWidth = 1.2;
          c.beginPath();
          for (let i = 0; i < p.tr.length; i += 2)
            c.lineTo(...P(p.tr[i], p.tr[i + 1]));
          c.stroke();
        }
      for (const e of this.em) {
        const [x, y] = P(e.x, e.y);
        c.save();
        c.translate(x, y);
        c.rotate(-e.ang);
        c.fillStyle = e === this.sel ? "#3182ce" : "#2d3748";
        c.fillRect(-16, -6, 16, 12);
        c.restore();
        SB.text(
          c,
          `${NU[e.sp].name} ${SB.si(e.KE * 1e6, "eV")}`,
          x - 16,
          y - 10,
          "#4a5568",
          11
        );
      }
      for (const p of this.b) {
        const [x, y] = P(p.x, p.y);
        if (p.A === 1) {
          const r = Math.max(2.5, 0.85 * fm);
          SB.disc(
            c,
            x,
            y,
            r,
            p.Z ? ["#feb2b2", "#c53030"] : ["#e2e8f0", "#718096"],
            p === this.sel ? "#3182ce" : null
          );
        } else {
          const { cv, R } = sprite(p.k),
            size = Math.max(p.A >= 20 ? 14 : 9, 2 * R * fm);
          c.drawImage(cv, x - size / 2, y - size / 2, size, size);
          if (p === this.sel) {
            c.strokeStyle = "#3182ce";
            c.lineWidth = 2;
            c.beginPath();
            c.arc(x, y, size / 2 + 3, 0, 7);
            c.stroke();
          }
        }
        if (p === this.sel || this.b.length < 12 || p.A >= 20)
          SB.text(
            c,
            NU[p.k].name,
            x + Math.max(6, p.R * fm) + 3,
            y - 3,
            "#2d3748",
            10
          );
      }
      for (const f of this.flashes) {
        const [x, y] = P(f.x, f.y);
        c.globalAlpha = Math.min(1, f.t * 1.4);
        if (f.kind === "boom") {
          c.strokeStyle = "#dd6b20";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(x, y, 50 * (1 - f.t), 0, 7);
          c.stroke();
        } else {
          const L = 200 * (1 - f.t / 0.8) + 10,
            col = {
              g: "#6b46c1",
              e: "#2b6cb0",
              "e+": "#c53030",
              nu: "#a0aec0",
            }[f.kind];
          c.strokeStyle = col;
          c.lineWidth = 1.5;
          c.setLineDash(f.kind === "nu" ? [2, 3] : []);
          c.beginPath();
          if (f.kind === "g")
            for (let u = 0; u <= L; u += 2)
              c.lineTo(
                x + Math.cos(f.ang) * u - Math.sin(f.ang) * 3 * Math.sin(u / 3),
                y - Math.sin(f.ang) * u - Math.cos(f.ang) * 3 * Math.sin(u / 3)
              );
          else {
            c.moveTo(x, y);
            c.lineTo(x + Math.cos(f.ang) * L, y - Math.sin(f.ang) * L);
          }
          c.stroke();
          c.setLineDash([]);
          SB.text(
            c,
            `${{ g: "γ", e: "e⁻", "e+": "e⁺", nu: "ν" }[f.kind]} ${SB.si(f.E * 1e6, "eV")}`,
            x + Math.cos(f.ang) * L,
            y - Math.sin(f.ang) * L,
            col,
            10
          );
        }
        c.globalAlpha = 1;
      }
    },
    eqs() {
      const kinds = this.b.map((p) => NU[p.k]),
        mode = (...ms) =>
          kinds.some((n) => n.half && n.mode !== "stop" && ms.includes(n.mode)),
        charged = this.b.filter((p) => p.Z).length > 1,
        L = [];
      if (charged)
        L.push([
          "Push between nuclei (Coulomb)",
          String.raw`\frac{d\vec{p}_{i}}{dt}=\sum_{j\ne i}\frac{Z_{i}Z_{j}e^{2}}{4\pi\varepsilon_{0}}\frac{\vec{r}_{ij}}{r_{ij}^{3}},\qquad\vec{v}=\frac{\vec{p}c^{2}}{E}`,
        ]);
      L.push(
        [
          "Energy of a reaction, from the masses",
          String.raw`Q=\left(\sum m_{\mathrm{before}}-\sum m_{\mathrm{after}}\right)c^{2},\qquad E^{2}=\left(pc\right)^{2}+\left(mc^{2}\right)^{2}`,
        ],
        [
          "How two products share it (total energy W)",
          String.raw`p\,c=\frac{\sqrt{\left[W^{2}-\left(m_{1}+m_{2}\right)^{2}c^{4}\right]\left[W^{2}-\left(m_{1}-m_{2}\right)^{2}c^{4}\right]}}{2W}`,
        ],
        ["Size of a nucleus", String.raw`R=1.2\,A^{1/3}\ \mathrm{fm}`]
      );
      if (charged && this.o.tunnel)
        L.push([
          "Tunnelling through the push (WKB)",
          String.raw`P=\exp\left(-\frac{2}{\hbar}\int_{R}^{r_{\mathrm{turn}}}\sqrt{2\mu\left(V\left(r\right)-E\right)}\,dr\right)`,
        ]);
      if (kinds.some((n) => n.Z === 0))
        L.push([
          "Target a slow neutron sees (the 1/v law)",
          String.raw`\sigma\left(E\right)=\sigma_{\mathrm{th}}\sqrt{\frac{0.0253\ \mathrm{eV}}{E}}`,
        ]);
      if (mode("a", "2a", "b-", "b+"))
        L.push([
          "Radioactive decay",
          String.raw`N\left(t\right)=N_{0}\,2^{-t/T_{1/2}}`,
        ]);
      if (mode("b-", "b+"))
        L.push([
          "Beta decay: the electron's share of Q",
          String.raw`\frac{dN}{dT}\propto p\,E\left(Q-T\right)^{2},\qquad E=T+m_{e}c^{2}`,
        ]);
      return L;
    },
    readout() {
      const E = this.energy(),
        bal = this.E0 == null ? 0 : E + this.esc - this.E0,
        cnt = {};
      for (const p of this.b) cnt[p.k] = (cnt[p.k] ?? 0) + 1;
      let h = `<h3>Nuclei, built by you</h3><table>
        <tr><td>here now</td><td class="num" style="white-space:normal">${
          Object.entries(cnt)
            .map(([k, n]) => `${n} ${NU[k].name}`)
            .join(", ") || "nothing"
        }</td></tr>
        <tr><td>time</td><td class="num">${SB.span(this.t)}</td></tr>
        <tr><td>energy balance (rest + kinetic + Coulomb + carried off − start)</td><td class="num">${fmtE(bal, 2)} MeV</td></tr>
        ${this.tunnels ? `<tr><td>reactions by tunnelling</td><td class="num">${this.tunnels}</td></tr>` : ""}</table>`;
      if (this.log.length)
        h += `<h3>What happened</h3><p class="note">${this.log.join("<br>")}</p>`;
      const p = this.b.includes(this.sel) ? this.sel : null;
      if (p) {
        const N = NU[p.k],
          Bnd = N.A > 1 ? (N.Z * NU.H1.u + (N.A - N.Z) * NU.n.u - N.u) * UM : 0,
          K = this.En(p) - p.M;
        h += `<h3>${N.name}</h3><table>
          <tr><td>$Z$, $A$ · radius $1.2\\,A^{1/3}$</td><td class="num">${N.Z}, ${N.A} · ${N.R.toFixed(2)} fm</td></tr>
          <tr><td>nuclear mass</td><td class="num">${N.M.toFixed(4)} MeV/c²</td></tr>
          <tr><td>binding energy per nucleon</td><td class="num">${N.A > 1 ? (Bnd / N.A).toFixed(4) + " MeV" : "—"}</td></tr>
          <tr><td>held in a solid</td><td class="num">${p.held ? "yes" : "no, free"}</td></tr>
          <tr><td>half-life</td><td class="num">${N.half ? SB.span(N.half, 4) : "stable"}</td></tr>
          <tr><td>kinetic energy · speed</td><td class="num">${SB.si(K * 1e6, "eV")} · ${(Math.hypot(p.px, p.py) / this.En(p)).toPrecision(4)} c</td></tr>
          ${p.lastP !== undefined ? `<tr><td>last tunnelling chance (WKB)</td><td class="num">${fmtE(p.lastP, 2)}</td></tr>` : ""}</table>`;
      }
      return (
        h +
        `<p class="note">Masses from AME2020 (atomic, less the electrons), so every Q value comes out of the masses. Coulomb forces are exact and relativistic; the strong force is a contact rule, which is the honest limit of a picture like this. A reaction's products share their energy exactly; when a real reaction has many outcomes (fission has hundreds), the textbook one is shown.</p>`
      );
    },
  };
  NC.clear();
  NC.presets = [
    [
      "D + T fusion",
      () => {
        NC.clear();
        NC.view = 6e-14;
        NC.add("H3", 4, 0);
        NC.add("H2", -20, 0.6, 1.0, 0);
      },
    ],
    [
      "A neutron splits uranium-235",
      () => {
        NC.clear();
        NC.view = 6e-13;
        NC.add("U235", 0, 0);
        NC.add("n", -230, 15, 0.0253e-6, 0);
      },
    ],
    [
      "Chain reaction, with water's protons to slow neutrons",
      () => {
        NC.clear();
        NC.view = 4e-12;
        for (let i = 0; i < 6; i++)
          NC.add(
            "U235",
            (Math.random() - 0.5) * 3000,
            (Math.random() - 0.5) * 2000
          );
        for (let i = 0; i < 30; i++)
          NC.add(
            "H1",
            (Math.random() - 0.5) * 3600,
            (Math.random() - 0.5) * 2400
          );
        NC.add("n", -1700, 0, 0.0253e-6, 0);
      },
    ],
    [
      "Rutherford: α particles bounce off gold",
      () => {
        NC.clear();
        NC.view = 2.4e-13;
        NC.add("Au197", 0, 0);
        NC.em.push({
          k: "emit",
          x: -110,
          y: 0,
          ang: 0,
          sp: "He4",
          KE: 5,
          rate: 2.5,
          w: 120,
          acc: 0,
        });
      },
    ],
    [
      "Chadwick 1932: α + beryllium-9 → carbon-12 + neutron",
      () => {
        NC.clear();
        NC.view = 6e-14;
        NC.add("Be9", 4, 0);
        NC.add("He4", -24, 0.3, 5.3, 0);
      },
    ],
    [
      "Rutherford 1919: α + nitrogen-14 → oxygen-17 + proton",
      () => {
        NC.clear();
        NC.view = 6e-14;
        NC.add("N14", 4, 0);
        NC.add("He4", -24, 0.2, 7.7, 0);
      },
    ],
    [
      "Cockcroft–Walton: protons split lithium-7 by tunnelling",
      () => {
        NC.clear();
        NC.view = 6e-14;
        NC.add("Li7", 0, 0);
        NC.em.push({
          k: "emit",
          x: -26,
          y: 0,
          ang: 0,
          sp: "H1",
          KE: 0.5,
          rate: 6,
          w: 1.5,
          acc: 0,
        });
      },
    ],
    [
      "Boron-10 catches a slow neutron",
      () => {
        NC.clear();
        NC.view = 1.6e-12;
        NC.add("B10", 0, 0);
        NC.add("n", -700, 10, 0.0253e-6, 0);
      },
    ],
    [
      "Polonium-210 α decay (skip ahead)",
      () => {
        NC.clear();
        NC.view = 2e-13;
        for (let i = 0; i < 3; i++) NC.add("Po210", (i - 1) * 45, 0);
      },
    ],
  ];
  NC.sizeOf = (k) => NU[k]?.R * 1e-15;
  SB.nucleus = NC;
})();
