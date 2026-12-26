// Cells and colloids, 40 µm across, in water. Everything here is overdamped: drag beats inertia by
// a million, so each particle's velocity is (force)/γ plus Brownian kicks of exactly the right size
// (γ = 6πηa, D = kT/γ). Electrophoresis uses Henry's law with Ohshima's f(κa); particles that touch
// stick with probability 1/W, W from the DLVO barrier (Reerink–Overbeek); stuck particles move as one.
(() => {
  const NA = 6.02214076e23,
    MU0 = 4e-7 * Math.PI,
    EPSW = 78.4 * EPS0;
  const etaWater = (T) => 2.414e-5 * 10 ** (247.8 / (T - 140)); // Vogel fit for water, good to ~1% from 0 to 100 °C
  // z is ζ in mV at zI mM of salt (1 where none is given); coat is the soft layer
  // around a living thing, which keeps two bodies apart
  const TY = {
    silica: {
      name: "Silica bead",
      a: 0.5e-6,
      rho: 2000,
      z: -40,
      A: 0.8e-20,
      col: ["#f7fafc", "#a0aec0"],
    },
    ps: {
      name: "Plastic bead",
      a: 0.5e-6,
      rho: 1050,
      z: -50,
      A: 1e-20,
      col: ["#fefcbf", "#d69e2e"],
    },
    amine: {
      name: "Amine bead (+ charge)",
      a: 0.5e-6,
      rho: 1050,
      z: 40,
      A: 1e-20,
      col: ["#fed7d7", "#c53030"],
    },
    gold: {
      name: "Gold nanoparticle",
      a: 50e-9,
      rho: 19300,
      z: -35,
      A: 2.5e-19,
      col: ["#fefcbf", "#b7791f"],
    },
    mag: {
      name: "Magnetic bead",
      a: 0.5e-6,
      rho: 1500,
      z: -30,
      A: 1e-20,
      chi: 1,
      col: ["#e2e8f0", "#2d3748"],
    },
    ecoli: {
      skin: true,
      name: "E. coli",
      a: 0.8e-6,
      rho: 1100,
      z: -30,
      coat: 10e-9,
      A: 0.5e-20,
      swim: 20e-6,
      tumble: 1,
      col: ["#c6f6d5", "#2f855a"],
    },
    mtb: {
      skin: true,
      name: "Magnetotactic bacterium",
      a: 0.6e-6,
      rho: 1100,
      z: -30,
      coat: 10e-9,
      A: 0.5e-20,
      swim: 40e-6,
      mu: 1e-16,
      col: ["#bee3f8", "#2c5282"],
    },
    rbc: {
      skin: true,
      name: "Red blood cell",
      a: 2.8e-6,
      rho: 1100,
      z: -15,
      zI: 154,
      coat: 6e-9,
      A: 0.5e-20,
      draw: 4e-6,
      col: ["#feb2b2", "#c53030"],
    },
    yeast: {
      skin: true,
      name: "Yeast cell",
      a: 2.5e-6,
      rho: 1110,
      z: -20,
      coat: 50e-9,
      A: 0.5e-20,
      col: ["#fefcbf", "#975a16"],
    },
    vesicle: {
      skin: true,
      name: "Lipid vesicle 400 nm",
      a: 0.2e-6,
      rho: 1010,
      z: -30,
      coat: 1e-9,
      A: 0.5e-20,
      col: ["#faf5ff", "#805ad5"],
    },
    virus: {
      name: "Virus 100 nm",
      a: 50e-9,
      rho: 1300,
      z: -20,
      A: 0.5e-20,
      col: ["#e9d8fd", "#6b46c1"],
    },
    protein: {
      name: "Protein 6 nm",
      a: 3e-9,
      rho: 1350,
      z: -10,
      zI: 154,
      A: 0.5e-20,
      col: ["#c4f1f9", "#0987a0"],
    },
  };
  Object.assign(TY, SB.more?.cells.things);
  // cells that burst: spare skin (its area over that of a sphere of the same size, less 1), how fast
  // water crosses it (m/s), and the share of the cell that is not water
  const BURST = {
    rbc: { slack: 0.4, Pf: 2e-4, dry: 0.4 },
    wbc: { slack: 1, Pf: 1e-5, dry: 0.3 },
    hela: { slack: 1, Pf: 1e-5, dry: 0.3 },
    vesicle: { slack: 0, Pf: 5e-5, dry: 0 },
    exosome: { slack: 0, Pf: 5e-5, dry: 0.1 },
    mito: { slack: 0.6, Pf: 1e-4, dry: 0.4 },
  };
  const TEAR = 0.04, // a lipid skin tears when stretched by about 4 %
    VW = 1.8e-5, // m³ of a mole of water
    INSIDE = 154; // mM of salt inside
  /** what a round cell's skin gains in area when its surroundings are pushed outwards by a factor k */
  const stretched = (k) => {
    const e2 = 1 - k ** -6; // half-axes a/k², a k, a k
    if (e2 < 1e-9) return 0;
    const e = Math.sqrt(e2);
    return (k * k * (1 + ((1 - e2) / e) * Math.atanh(e))) / 2 - 1;
  };
  const KIND = SB.more?.cells.tools ?? {}; // made in catalog.js: { flow, force, make, knobs, paint }
  const CE = {
    name: "Cells",
    view: 4e-5,
    o: {
      warp: 1,
      T: 293.15,
      hold: false, // true: a heated bath keeps it at T
      etaW: true,
      eta: 1e-3,
      I: 1,
      rhoF: 998,
      grav: true,
      earthB: false,
      osmosis: false,
    },
    p: [],
    f: [], // fields and walls
    t: 0,
    id: 0,
    dsum: {},
    items: [
      ...Object.entries(TY).map(([k, v]) => ({
        k,
        name: v.name,
        g: v.g
          ? v.g
          : v.swim
            ? "Swimmers"
            : k === "rbc" || k === "yeast"
              ? "Cells"
              : "Particles",
        help: `radius ${SB.si(v.a, "m")}, ζ ${v.z} mV in ${v.zI ?? 1} mM salt`,
      })),
      {
        k: "trap",
        name: "Optical tweezers",
        g: "Tools",
        help: "a focused laser: a Gaussian well that holds a bead",
      },
      {
        k: "elec",
        name: "Electrodes",
        g: "Tools",
        help: "a uniform E field: charged particles drift (electrophoresis)",
      },
      {
        k: "flow",
        name: "Flow channel",
        g: "Tools",
        help: "a parabolic (Poiseuille) flow to the right",
      },
      { k: "wall", name: "Wall", g: "Tools", help: "drag to draw a wall" },
      {
        k: "post",
        name: "Post",
        g: "Tools",
        help: "a round pillar flow and particles go around",
      },
      {
        k: "sugar",
        name: "Sugar source",
        g: "Tools",
        help: "a gradient E. coli swim up (chemotaxis)",
      },
      {
        k: "heat",
        name: "Laser heat spot",
        g: "Tools",
        help: "warms the water: faster jiggling, thermophoresis",
      },
      {
        k: "laserpop",
        name: "Laser bubble",
        g: "Tools",
        help: "a laser flash boils a speck of water: the bubble grows, collapses and tears cells near it",
      },
      {
        k: "magnet",
        name: "Magnet particle",
        g: "Tools",
        help: "a 10 µm NdFeB grain: pulls magnetic beads, steers magnetotactic bacteria",
      },
    ],
    clock() {
      if (this.boom)
        return `1 s on screen = ${SB.si(this.boom.T / 4, "s")}, to see the bubble`;
      return `1 s on screen = ${(this.o.warp * (this.pace ?? 1)).toFixed(2)} s (real time ×${(this.o.warp * (this.pace ?? 1)).toFixed(2)})${SB.late(this)}`;
    },
    eta(T) {
      return this.o.etaW ? etaWater(T) : this.o.eta;
    },
    kappa() {
      // inverse Debye length for a 1:1 salt of ionic strength I (mM = mol/m³)
      return Math.sqrt((2 * NA * QE * QE * this.o.I) / (EPSW * KB * this.o.T));
    },
    env() {
      return [
        {
          label: "time warp",
          min: 0.05,
          max: 20,
          log: true,
          k: "warp",
          f: (v) => v.toFixed(2) + "×",
        },
        {
          label:
            "a heated bath holds the water (else it is as warm as the room)",
          check: true,
          k: "hold",
          set: (v) => {
            this.o.hold = v;
            if (!v) this.o.T = this.room ?? 293.15;
          },
        },
        ...(this.o.hold
          ? [
              {
                label: "the bath is at",
                min: 273.2,
                max: 363,
                k: "T",
                f: (v) => `${(v - 273.15).toFixed(1)} °C`,
              },
            ]
          : []),
        {
          label: "viscosity is water's at this temperature",
          check: true,
          k: "etaW",
        },
        ...(this.o.etaW
          ? []
          : [
              {
                label: "viscosity η",
                min: 1e-4,
                max: 1,
                log: true,
                k: "eta",
                f: (v) => SB.si(v, "Pa s"),
              },
            ]),
        {
          label: "salt (ionic strength)",
          min: 0.01,
          max: 1000,
          log: true,
          k: "I",
          f: (v) =>
            `${SB.si(v * 1e-3, "M")} → Debye ${SB.si(1 / this.kappa(), "m")}`,
        },
        {
          label: "liquid density",
          min: 800,
          max: 1500,
          k: "rhoF",
          f: (v) => v.toFixed(0) + " kg/m³",
        },
        {
          label: `gravity (g = ${env.g.toFixed(2)} m/s²)`,
          check: true,
          k: "grav",
        },
        {
          label: "water crosses the skins of cells (osmosis)",
          check: true,
          k: "osmosis",
        },
        {
          label: "Earth's magnetic field (50 µT, to the right)",
          check: true,
          k: "earthB",
        },
      ];
    },
    clear() {
      this.p = [];
      this.f = [];
      this.t = 0;
      this.dsum = {};
      this.boom = null;
      this.spill = [];
      this.lost = 0;
      this.why = null;
    },
    // -------------------------------------------------- bursting
    burst(q, why) {
      if (q.open === Infinity) return;
      q.open = Infinity;
      q.ghost = true;
      q.swim0 ??= q.swim;
      q.swim = 0;
      this.spill.push({
        x: q.x,
        y: q.y,
        a: q.draw ?? q.a,
        t: this.t,
        c: q.col[1],
      });
      this.lost = (this.lost ?? 0) + 1;
      this.why = why;
    },
    /** water goes where the salt is: v is the cell's volume against its own at rest */
    soak(h) {
      for (const q of this.p) {
        const B = BURST[q.k];
        if (!B || q.ghost) continue;
        const top = ((1 + B.slack) * (1 + TEAR)) ** 1.5,
          best = B.dry + ((1 - B.dry) * INSIDE) / Math.max(1e-3, this.o.I),
          v = (q.vol ??= 1),
          rate =
            ((B.Pf * 3 * (1 + B.slack)) / q.a) *
            VW *
            2 *
            ((INSIDE * (1 - B.dry)) / Math.max(1e-3, v - B.dry) - this.o.I);
        let w = v + rate * h;
        if ((w - best) * (v - best) < 0) w = best;
        q.vol = Math.max(B.dry + 0.02, w);
        if (q.vol > top) this.burst(q, "salt");
      }
    },
    /** a flash of laser light leaves a bubble of vapour R0 wide: Rayleigh and Plesset's equation */
    pop(f) {
      const rho = this.o.rhoF,
        p0 = 101325,
        pv = 2339,
        sg = 0.0728,
        mu = this.eta(this.o.T),
        Rm = f.Rm,
        Rn = 0.12 * Rm, // the gas left in it
        run = [];
      // it opens as it will close, so the growth is the first collapse run backwards
      let R = Rm,
        v = 0,
        t = 0;
      const acc = (R, v) =>
        ((p0 + (2 * sg) / Rn) * (Rn / R) ** 4.2 +
          pv -
          p0 -
          (2 * sg) / R -
          (4 * mu * v) / R) /
          (rho * R) -
        (1.5 * v * v) / R;
      let first = 0,
        top = 0;
      for (let i = 0; i < 4e5 && t < 6 * Rm; i++) {
        const h = Math.min(2e-3 * Rm * 0.1, (0.004 * R) / (Math.abs(v) + 1));
        const a1 = acc(R, v),
          a2 = acc(R + (v * h) / 2, v + (a1 * h) / 2),
          a3 = acc(R + (v * h) / 2 + (a1 * h * h) / 4, v + (a2 * h) / 2),
          a4 = acc(R + v * h + (a2 * h * h) / 2, v + a3 * h);
        const V = v;
        R += v * h + ((a1 + a2 + a3) * h * h) / 6;
        v += ((a1 + 2 * a2 + 2 * a3 + a4) * h) / 6;
        t += h;
        top = Math.max(top, Math.abs(v));
        if (!first && V < 0 && v >= 0) first = t;
        if (i % 8 === 0) run.push([t, R]);
        if (first && t > 3.2 * first) break;
      }
      const up = run.filter((r) => r[0] < first).reverse();
      this.boom = {
        f,
        first,
        top,
        Rm,
        T: first + t,
        t: 0,
        path: [
          ...up.map(([s, r]) => [first - s, r]),
          ...run.map(([s, r]) => [first + s, r]),
        ],
        R: 0,
        home: this.p.map((q) => [q, q.x, q.y]),
      };
      f.done = true;
    },
    /** the water cannot be squeezed, so what lay d away lies (d³ + R³)^⅓ away */
    popping(dt) {
      const B = this.boom;
      B.t += (dt * B.T) / 4;
      const i = B.path.findIndex((r) => r[0] > B.t);
      B.R = i < 0 ? 0 : B.path[i][1];
      for (const [q, x, y] of B.home) {
        const dx = x - B.f.x,
          dy = y - B.f.y,
          d = Math.max(Math.hypot(dx, dy), 0.2 * q.a),
          k = Math.cbrt(1 + (B.R / d) ** 3);
        q.x = B.f.x + dx * k;
        q.y = B.f.y + dy * k;
        const b = BURST[q.k];
        if (b && !q.ghost && stretched(k) > b.slack + TEAR + b.slack * TEAR)
          this.burst(q, "bubble");
      }
      if (i < 0) {
        this.boom = null;
        this.f = this.f.filter((f) => f !== B.f);
      }
    },
    box() {
      return [0.47 * this.view, 0.3 * this.view];
    },
    dragLabel(dx, dy) {
      return SB.si(Math.hypot(dx, dy), "m");
    },
    add(k, x, y) {
      const t = TY[k];
      const q = {
        id: this.id++,
        k,
        ...t,
        x,
        y,
        th: Math.random() * 2 * Math.PI,
        run: true,
        mem: 0,
        root: null,
      };
      q.root = q;
      this.p.push(q);
      return q;
    },
    place(k, x, y, dx, dy, dragged) {
      const L = this.view;
      if (TY[k]) {
        const n = this.many ?? 1;
        for (let i = 0; i < n; i++)
          this.add(
            k,
            x + (n > 1 ? (Math.random() - 0.5) * L * 0.2 : 0),
            y + (n > 1 ? (Math.random() - 0.5) * L * 0.12 : 0)
          );
      } else if (k === "trap") this.f.push({ k, x, y, U0: 40, w: 0.5e-6 });
      else if (k === "elec")
        this.f.push({ k, x, y, w: L * 0.5, h: L * 0.35, E: 1000, shock: 3e5 });
      else if (k === "flow")
        this.f.push({ k, x, y, w: L * 0.94, h: L * 0.25, u: 20e-6 });
      else if (KIND[k]) this.f.push({ k, x, y, ...KIND[k].make(L) });
      else if (k === "post") this.f.push({ k, x, y, r: 2e-6 });
      else if (k === "laserpop")
        this.f.push({ k, x, y, Rm: 0.16 * L, at: this.t + 1.5 * this.o.warp });
      else if (k === "sugar") this.f.push({ k, x, y, c0: 1 });
      else if (k === "heat") this.f.push({ k, x, y, dT: 15 });
      else if (k === "magnet")
        this.f.push({ k, x, y, m: 5e-10, ang: 0, r: 5e-6 });
      else if (k === "wall") {
        const [x2, y2] =
          dragged && Math.hypot(dx, dy) > L * 0.02
            ? [x + dx, y + dy]
            : [x, y + L * 0.2];
        this.f.push({
          k,
          x1: x,
          y1: dragged ? y : y - L * 0.1,
          x2,
          y2: dragged ? y2 : y + L * 0.1,
        });
      }
    },
    // -------------------------------------------------- the fields every particle feels
    Tat(x, y) {
      let T = this.o.T;
      for (const f of this.f)
        if (f.k === "heat")
          T += (f.dT * 2e-6) / Math.max(2e-6, Math.hypot(x - f.x, y - f.y)); // steady heat from a point: ΔT ∝ 1/r
      return T;
    },
    Bat(x, y) {
      let Bx = this.o.earthB ? 50e-6 : 0,
        By = 0;
      for (const f of this.f)
        if (f.k === "magnet") {
          const dx = x - f.x,
            dy = y - f.y,
            r = Math.max(Math.hypot(dx, dy), f.r),
            ux = dx / r,
            uy = dy / r,
            mx = f.m * Math.cos(f.ang),
            my = f.m * Math.sin(f.ang),
            md = mx * ux + my * uy,
            k = 1e-7 / r ** 3;
          Bx += k * (3 * md * ux - mx);
          By += k * (3 * md * uy - my);
        }
      return [Bx, By];
    },
    sugarAt(x, y) {
      let c = 0;
      for (const f of this.f)
        if (f.k === "sugar")
          c += (f.c0 * 2e-6) / Math.max(2e-6, Math.hypot(x - f.x, y - f.y)); // steady diffusion from a point: c ∝ 1/r
      return c;
    },
    henry(a) {
      // Henry's electrophoretic mobility with Ohshima's closed form for f(κa): 1 (Hückel) to 1.5 (Smoluchowski)
      const ka = this.kappa() * a,
        f = 1 + 1 / (2 * (1 + 2.5 / (ka * (1 + 2 * Math.exp(-ka)))) ** 3);
      return (2 * EPSW * f) / (3 * this.eta(this.o.T));
    },
    /** ζ in mV at this salt: it falls in step with −log₁₀ of the concentration,
     * as measured on silica and plastics (Kirby and Hasselbrink, 2004) */
    zeta(q) {
      const p = (mM) => Math.min(4, Math.max(0, 3 - Math.log10(mM)));
      return (q.z * p(this.o.I)) / p(q.zI ?? 1);
    },
    stability(i, j) {
      // DLVO between two types, with R = a₁a₂/(a₁ + a₂): the repulsion of Hogg, Healy
      // and Fuerstenau (each surface holds its potential) less van der Waals with
      // light's delay (Gregory, λ = 100 nm), which starts behind the coats, D = h +
      // coats; W = e^{Umax/kT}/κ(a₁ + a₂) (Reerink and Overbeek)
      const zi = this.zeta(i),
        zj = this.zeta(j),
        key = [i.k, zi, j.k, zj, this.o.I, this.o.T].join("|");
      this.Wc ??= {};
      if (this.Wc[key]) return this.Wc[key];
      const R = (i.a * j.a) / (i.a + j.a),
        k = this.kappa(),
        A = Math.sqrt(i.A * j.A),
        coat = (i.coat ?? 0) + (j.coat ?? 0),
        kT = KB * this.o.T;
      const U = (h) => {
        const x = Math.exp(-k * h),
          D = h + coat;
        return (
          Math.PI *
            EPSW *
            R *
            1e-6 *
            (2 * zi * zj * Math.log((1 + x) / (1 - x)) +
              (zi ** 2 + zj ** 2) * Math.log(1 - x * x)) -
          (A * R) / (6 * D * (1 + 14 * D * 1e7))
        );
      };
      let Um = 0;
      for (let e = -9.5; e < -7; e += 0.01) Um = Math.max(Um, U(10 ** e));
      // a hold weaker than 10 kT is shaken loose again at once
      const W =
        U(10 ** -9.5) > -10 * kT
          ? Infinity
          : Math.max(1, Math.exp(Math.min(700, Um / kT)) / (k * (i.a + j.a)));
      return (this.Wc[key] = { W, Um: Um / kT });
    },
    find(q) {
      while (q.root !== q) q = q.root = q.root.root;
      return q;
    },
    // -------------------------------------------------- one step of overdamped Langevin dynamics
    step(dt) {
      if (this.boom) return this.popping(dt);
      const T0 = dt * this.o.warp;
      const f0 = this.f.find((f) => f.k === "laserpop" && this.t >= f.at);
      if (f0) this.pop(f0);
      if (!this.p.length) {
        this.t += T0;
        return;
      }
      let amin = Infinity;
      for (const q of this.p) if (q.a >= 20e-9) amin = Math.min(amin, q.a);
      const Dmax = (KB * this.o.T) / (6 * Math.PI * this.eta(this.o.T) * amin),
        // a step may carry the smallest of them a quarter of its size, however many that takes
        n = Math.max(1, Math.ceil((2 * Dmax * T0) / (0.25 * amin) ** 2)),
        h = T0 / n;
      // when 14 ms are gone the clock runs slower rather than the page stuttering
      const t0 = performance.now();
      let did = 0;
      while (did < n) {
        this.sub(h);
        this.t += h;
        did++;
        if (performance.now() - t0 > (SB.slice ?? 14)) break;
      }
      if (T0 > 0) SB.kept(this, did / n);
      if (this.o.osmosis) this.soak(did * h);
      for (const f of this.f) if (f.flash > 0) f.flash -= dt;
      for (const q of this.p)
        if (q.open && this.t > q.open) {
          q.open = 0;
          if (q.swim0) q.swim = q.swim0;
        }
    },
    /**
     * A 100 µs pulse. A cell is a ball of salt water in a skin that does not
     * conduct, so the skin at its two poles takes 1.5 a E (Schwan), charged within
     * a microsecond. Past about 1 V it opens. Small cells need a stronger field.
     */
    shock(f) {
      const E = f.shock ?? 3e5;
      f.flash = 0.5;
      for (const q of this.p) {
        if (Math.abs(q.x - f.x) > f.w / 2 || Math.abs(q.y - f.y) > f.h / 2)
          continue;
        q.x += this.henry(q.a) * this.zeta(q) * 1e-3 * E * 1e-4;
        if (!q.skin) continue;
        const V = 1.5 * q.a * E;
        q.V = V;
        if (V < 1) continue;
        // twice that and it stays open; less, and it closes over some seconds
        q.open = V > 2 ? Infinity : this.t + 10;
        q.swim0 ??= q.swim;
        q.swim = 0;
      }
    },
    sub(h) {
      const g = this.o.grav ? env.g : 0,
        kT0 = KB * this.o.T;
      // each particle's own velocity: forces over drag, plus flow, electrophoresis and swimming
      for (const q of this.p) {
        const T = this.Tat(q.x, q.y),
          eta = this.eta(T),
          gam = 6 * Math.PI * eta * q.a,
          V = (4 / 3) * Math.PI * q.a ** 3;
        q.gam = gam;
        q.kT = KB * T;
        let Fx = 0,
          Fy = -(q.rho - this.o.rhoF) * V * g,
          ux = 0,
          uy = 0;
        for (const f of this.f) {
          const dx = q.x - f.x,
            dy = q.y - f.y;
          const K = KIND[f.k];
          if (K) {
            if (f.w && (Math.abs(dx) > f.w / 2 || Math.abs(dy) > f.h / 2))
              continue;
            if (K.flow) {
              const v = K.flow(f, dx, dy, this.t);
              ux += v[0];
              uy += v[1];
            }
            if (K.force) {
              const v = K.force(f, q, dx, dy, kT0, this),
                m = Math.hypot(v[0], v[1]);
              let s = 1;
              if (m > 0) {
                // a stiff hold settles within the step: relax toward it exactly, never past it
                const d = Math.min((m * h) / gam, q.a * 0.05),
                  w = K.force(
                    f,
                    q,
                    dx + (d * v[0]) / m,
                    dy + (d * v[1]) / m,
                    kT0,
                    this
                  ),
                  r = (((m - (w[0] * v[0] + w[1] * v[1]) / m) / d) * h) / gam;
                if (r > 1e-3) s = -Math.expm1(-r) / r;
              }
              Fx += s * v[0];
              Fy += s * v[1];
            }
          } else if (f.k === "trap") {
            const sc = Math.min(1, (q.a / 0.5e-6) ** 3),
              e = Math.exp((-2 * (dx * dx + dy * dy)) / (f.w * f.w)),
              k = (4 * f.U0 * kT0 * sc * e) / (f.w * f.w);
            Fx -= k * dx;
            Fy -= k * dy;
          } else if (
            f.k === "elec" &&
            Math.abs(dx) < f.w / 2 &&
            Math.abs(dy) < f.h / 2
          )
            ux += this.henry(q.a) * this.zeta(q) * 1e-3 * f.E;
          else if (
            f.k === "flow" &&
            Math.abs(dx) < f.w / 2 &&
            Math.abs(dy) < f.h / 2
          )
            ux += f.u * (1 - ((2 * dy) / f.h) ** 2);
          else if (f.k === "heat") {
            // thermophoresis: v = −D_T ∇T, D_T ≈ 0.4 µm²/(s K), a typical colloid value
            const r = Math.max(2e-6, Math.hypot(dx, dy)),
              gT = (f.dT * 2e-6) / (r * r);
            ux += (0.4e-12 * gT * dx) / r;
            uy += (0.4e-12 * gT * dy) / r;
          }
        }
        if (q.chi) {
          // a superparamagnetic bead: F = (Vχ/2μ0) ∇(B²), the gradient taken numerically
          const d = 50e-9,
            B2 = (x, y) => {
              const [a, b] = this.Bat(x, y);
              return a * a + b * b;
            },
            c = (V * q.chi) / (2 * MU0);
          Fx += (c * (B2(q.x + d, q.y) - B2(q.x - d, q.y))) / (2 * d);
          Fy += (c * (B2(q.x, q.y + d) - B2(q.x, q.y - d))) / (2 * d);
        }
        if (q.swim) {
          const Dr = q.kT / (8 * Math.PI * eta * q.a ** 3),
            gr = 8 * Math.PI * eta * q.a ** 3;
          if (q.mu) {
            const [Bx, By] = this.Bat(q.x, q.y);
            q.th +=
              ((q.mu *
                Math.hypot(Bx, By) *
                Math.sin(Math.atan2(By, Bx) - q.th)) /
                gr) *
              h;
          }
          if (q.tumble) {
            // run and tumble; the run lasts longer while the sugar signal rises (a simple chemotaxis memory)
            const c = this.sugarAt(q.x, q.y),
              s = c / (c + 0.3),
              dsdt = (s - q.mem) / 1;
            q.mem += (s - q.mem) * Math.min(1, h);
            const rate = q.run
              ? q.tumble * Math.min(5, Math.max(0.05, Math.exp(-40 * dsdt)))
              : 10;
            if (Math.random() < rate * h) {
              q.run = !q.run;
              if (!q.run)
                q.th +=
                  ((Math.random() < 0.5 ? -1 : 1) *
                    ((68 + 36 * gauss()) * Math.PI)) /
                  180;
            }
          }
          q.th += Math.sqrt(2 * Dr * h) * gauss();
          if (q.run !== false) {
            ux += q.swim * Math.cos(q.th);
            uy += q.swim * Math.sin(q.th);
          }
        }
        q.vx = Fx / gam + ux;
        q.vy = Fy / gam + uy;
      }
      // clusters move as one: velocity weighted by drag, kicks from the total drag
      const groups = new Map();
      for (const q of this.p) {
        const r = this.find(q);
        if (!groups.has(r)) groups.set(r, []);
        groups.get(r).push(q);
      }
      for (const m of groups.values()) {
        let G = 0,
          vx = 0,
          vy = 0,
          kT = 0;
        for (const q of m) {
          G += q.gam;
          vx += q.gam * q.vx;
          vy += q.gam * q.vy;
          kT += q.kT / m.length;
        }
        const s = Math.sqrt((2 * kT * h) / G),
          dx = (vx / G) * h + s * gauss(),
          dy = (vy / G) * h + s * gauss();
        for (const q of m) {
          q.x += dx;
          q.y += dy;
        }
        m.by = [dx, dy];
        if (m.length === 1 && !m[0].swim) {
          const d = (this.dsum[m[0].k] ??= [0, 0]);
          d[0] += dx * dx + dy * dy - ((vx / G) * h) ** 2 - ((vy / G) * h) ** 2;
          d[1] += 4 * h;
        }
      }
      this.contacts(groups);
    },
    /** how far B must back away along (nx, ny) before nothing of it is inside A */
    /** half as wide as it is seen: a red cell is a disc, wider than the ball that sinks as fast */
    wide: (q) => q.draw ?? q.a,
    retreat(A, B, nx, ny) {
      let t = 0;
      for (let again = true, i = 0; again && i < 50; i++) {
        again = false;
        for (const p of A)
          for (const q of B) {
            const x = q.x - p.x + nx * t,
              y = q.y - p.y + ny * t,
              s = this.wide(p) + this.wide(q),
              c = x * x + y * y - s * s;
            if (c >= -1e-9 * s * s) continue;
            const b = x * nx + y * ny;
            t += Math.sqrt(b * b - c) - b;
            again = true;
          }
      }
      return t;
    },
    /** two clusters become one where they first touched, not where the step ended */
    join(groups, ra, rb, nx, ny) {
      const A = groups.get(ra),
        B = groups.get(rb),
        real = (m) => m.filter((q) => q.a >= 20e-9),
        [PA, PB] = [real(A), real(B)],
        G = (m) => m.reduce((s, q) => s + q.gam, 0),
        ux = A.by[0] - B.by[0],
        uy = A.by[1] - B.by[1],
        u = Math.hypot(ux, uy);
      let t = this.retreat(PA, PB, nx, ny);
      if (u > 0) {
        const back = this.retreat(PA, PB, ux / u, uy / u);
        if (back < t) [t, nx, ny] = [back, ux / u, uy / u];
      }
      const fa = G(B) / (G(A) + G(B));
      for (const q of A) {
        q.x -= nx * t * fa;
        q.y -= ny * t * fa;
      }
      for (const q of B) {
        q.x += nx * t * (1 - fa);
        q.y += ny * t * (1 - fa);
      }
      rb.root = ra;
      A.push(...B);
      groups.delete(rb);
    },
    contacts(groups) {
      const [bx, by] = this.box();
      // touching particles: stick with probability 1/W, or are pushed apart
      // sorted from left to right, only near neighbours need a look
      const P = this.p.filter((q) => q.a >= 20e-9).sort((a, b) => a.x - b.x);
      let amax = 0;
      for (const q of P) amax = Math.max(amax, this.wide(q));
      const now = new Set(),
        // pushed apart as we go, they may shift a little from that order
        spare = 0.2 * amax;
      for (let i = 0; i < P.length; i++)
        for (let j = i + 1; j < P.length; j++) {
          let a = P[i],
            b = P[j];
          if (b.x - a.x > this.wide(a) + amax + spare) break;
          if (a.id > b.id) [a, b] = [b, a];
          const dx = b.x - a.x,
            dy = b.y - a.y,
            d = Math.hypot(dx, dy),
            s = this.wide(a) + this.wide(b);
          if (d >= s) continue;
          const ra = this.find(a),
            rb = this.find(b);
          if (ra === rb) continue;
          const key = a.id * 100000 + b.id;
          now.add(key);
          if (
            !this.touch?.has(key) &&
            Math.random() < 1 / this.stability(a, b).W
          ) {
            this.join(groups, ra, rb, d ? dx / d : 1, dy / (d || 1));
            continue;
          }
          const ov = s - d,
            nx = dx / (d || 1),
            ny = dy / (d || 1),
            whole = (m) => m.reduce((s, q) => s + q.gam, 0),
            ga = whole(groups.get(ra)),
            gb = whole(groups.get(rb)),
            fa = gb / (ga + gb),
            fb = ga / (ga + gb);
          for (const q of groups.get(ra)) {
            q.x -= nx * ov * fa;
            q.y -= ny * ov * fa;
          }
          for (const q of groups.get(rb)) {
            q.x += nx * ov * fb;
            q.y += ny * ov * fb;
          }
        }
      this.touch = now;
      // the chamber, walls and posts
      for (const [r, m] of groups) {
        let sx = 0,
          sy = 0;
        for (const q of m) {
          const ra = this.wide(q);
          if (q.x + sx < -bx + ra) sx = -bx + ra - q.x;
          if (q.x + sx > bx - ra) sx = bx - ra - q.x;
          if (q.y + sy < -by + ra) sy = -by + ra - q.y;
          if (q.y + sy > by - ra) sy = by - ra - q.y;
          for (const f of this.f) {
            if (f.k === "post") {
              const dx = q.x + sx - f.x,
                dy = q.y + sy - f.y,
                d = Math.hypot(dx, dy),
                s = f.r + ra;
              if (d < s) {
                sx += (dx / (d || 1)) * (s - d);
                sy += (dy / (d || 1)) * (s - d);
              }
            } else if (f.k === "wall") {
              const [d, qx, qy] = SB.segDist(
                q.x + sx,
                q.y + sy,
                f.x1,
                f.y1,
                f.x2,
                f.y2
              );
              if (d < ra + 0.2e-6) {
                const nx = (q.x + sx - qx) / (d || 1),
                  ny = (q.y + sy - qy) / (d || 1);
                sx += nx * (ra + 0.2e-6 - d);
                sy += ny * (ra + 0.2e-6 - d);
              }
            }
          }
        }
        if (sx || sy)
          for (const q of m) {
            q.x += sx;
            q.y += sy;
          }
      }
    },
    pick(x, y, s) {
      let best = null,
        bd = 14 / s;
      for (const q of [...this.f, ...this.p]) {
        const d =
          q.x1 !== undefined
            ? SB.segDist(x, y, q.x1, q.y1, q.x2, q.y2)[0]
            : Math.hypot(x - q.x, y - q.y) - (q.a ?? 0);
        if (d < bd) [bd, best] = [d, q];
      }
      return best;
    },
    /** twenty more beads or cells like q, with its size, density and charge */
    again(q) {
      const keep = ["a", "rho", "z", "A", "chi"].filter((k) => k in q);
      for (let i = 0; i < 20; i++) {
        const had = this.p.length;
        this.place(
          q.k,
          q.x + (Math.random() - 0.5) * 0.7 * this.view,
          q.y + (Math.random() - 0.5) * 0.4 * this.view,
          0,
          0,
          false
        );
        for (const o of this.p.slice(had)) for (const k of keep) o[k] = q[k];
      }
      this.Wc = {};
    },
    move(q, x, y) {
      if (q.x1 !== undefined) {
        const cx = (q.x1 + q.x2) / 2,
          cy = (q.y1 + q.y2) / 2;
        Object.assign(q, {
          x1: q.x1 + x - cx,
          x2: q.x2 + x - cx,
          y1: q.y1 + y - cy,
          y2: q.y2 + y - cy,
        });
      } else if (q.gam !== undefined || TY[q.k]) {
        const r = this.find(q),
          dx = x - q.x,
          dy = y - q.y;
        for (const o of this.p)
          if (this.find(o) === r) {
            o.x += dx;
            o.y += dy;
          }
      } else {
        q.x = x;
        q.y = y;
      }
    },
    remove(q) {
      if (TY[q.k]) {
        // free its cluster-mates, then drop it
        for (const o of this.p) o.root = o;
        this.p = this.p.filter((o) => o !== q);
      } else this.f = this.f.filter((o) => o !== q);
    },
    props(q) {
      if (TY[q.k])
        return [
          {
            label: "radius",
            min: 1e-9,
            max: 1e-5,
            log: true,
            get: () => q.a,
            set: (v) => {
              q.a = v;
              this.Wc = {};
            },
            f: (v) => SB.si(v, "m"),
          },
          {
            label: "density",
            min: 900,
            max: 20000,
            log: true,
            get: () => q.rho,
            set: (v) => (q.rho = v),
            f: (v) => v.toFixed(0) + " kg/m³",
          },
          {
            label: `zeta potential $\\zeta$ in ${q.zI ?? 1} mM salt`,
            min: -80,
            max: 80,
            step: 1,
            get: () => q.z,
            set: (v) => {
              q.z = v;
              this.Wc = {};
            },
            f: (v) => v.toFixed(0) + " mV",
          },
          ...(q.swim !== undefined
            ? [
                {
                  label: "swimming speed",
                  min: 0,
                  max: 1e-4,
                  get: () => q.swim,
                  set: (v) => (q.swim = v),
                  f: (v) => SB.si(v, "m/s"),
                },
              ]
            : []),
          {
            label: "Free it from its cluster",
            button: () => {
              for (const o of this.p)
                if (this.find(o) === this.find(q)) o.root = o;
            },
          },
        ];
      const L = this.view;
      const sz = [
        {
          label: "width",
          min: L * 0.05,
          max: L,
          log: true,
          get: () => q.w,
          set: (v) => (q.w = v),
          f: (v) => SB.si(v, "m"),
        },
        {
          label: "height",
          min: L * 0.05,
          max: L,
          log: true,
          get: () => q.h,
          set: (v) => (q.h = v),
          f: (v) => SB.si(v, "m"),
        },
      ];
      if (KIND[q.k]) return [...KIND[q.k].knobs(q, L), ...(q.w ? sz : [])];
      if (q.k === "trap")
        return [
          {
            label: "well depth (× kT, for a 1 µm bead)",
            min: 1,
            max: 1000,
            log: true,
            get: () => q.U0,
            set: (v) => (q.U0 = v),
            f: (v) => v.toFixed(0),
          },
          {
            label: "beam waist",
            min: 0.2e-6,
            max: 3e-6,
            log: true,
            get: () => q.w,
            set: (v) => (q.w = v),
            f: (v) => SB.si(v, "m"),
          },
        ];
      if (q.k === "elec")
        return [
          {
            label: "field E (to the right +)",
            min: -2e4,
            max: 2e4,
            step: 10,
            get: () => q.E,
            set: (v) => (q.E = v),
            f: (v) => SB.si(v, "V/m"),
          },
          {
            label: "strength of a shock",
            min: 1e4,
            max: 1e7,
            log: true,
            get: () => q.shock ?? 3e5,
            set: (v) => (q.shock = v),
            f: (v) => SB.si(v, "V/m"),
          },
          { label: "Shock: 100 µs", button: () => this.shock(q) },
          ...sz,
        ];
      if (q.k === "flow")
        return [
          {
            label: "top speed (middle of the channel)",
            min: 0,
            max: 2e-4,
            get: () => q.u,
            set: (v) => (q.u = v),
            f: (v) => SB.si(v, "m/s"),
          },
          ...sz,
        ];
      if (q.k === "post")
        return [
          {
            label: "radius",
            min: 0.3e-6,
            max: 1e-5,
            log: true,
            get: () => q.r,
            set: (v) => (q.r = v),
            f: (v) => SB.si(v, "m"),
          },
        ];
      if (q.k === "heat")
        return [
          {
            label: "warming at its edge",
            min: 0,
            max: 60,
            get: () => q.dT,
            set: (v) => (q.dT = v),
            f: (v) => v.toFixed(1) + " K",
          },
        ];
      if (q.k === "sugar")
        return [
          {
            label: "strength (× the bacteria's K_d)",
            min: 0.05,
            max: 20,
            log: true,
            get: () => q.c0,
            set: (v) => (q.c0 = v),
            f: (v) => v.toFixed(2),
          },
        ];
      if (q.k === "magnet")
        return [
          {
            label: "magnetic moment",
            min: 1e-12,
            max: 1e-8,
            log: true,
            get: () => q.m,
            set: (v) => (q.m = v),
            f: (v) => SB.si(v, "A m²"),
          },
          {
            label: "north points (degrees)",
            min: -180,
            max: 180,
            step: 1,
            get: () => (q.ang * 180) / Math.PI,
            set: (v) => (q.ang = (v * Math.PI) / 180),
            f: (v) => v.toFixed(0) + "°",
          },
        ];
      return [];
    },
    fieldsOf() {
      const L = [],
        el = this.f.filter((f) => f.k === "elec");
      if (el.length)
        L.push({
          name: "electric field E",
          col: FIELD_E,
          f: (x, y) => [
            el.reduce(
              (t, f) =>
                Math.abs(x - f.x) < f.w / 2 && Math.abs(y - f.y) < f.h / 2
                  ? t + f.E
                  : t,
              0
            ),
            0,
          ],
        });
      if (this.o.earthB || this.f.some((f) => f.k === "magnet"))
        L.push({
          name: "magnetic field B",
          col: FIELD_B,
          f: (x, y) => this.Bat(x, y),
        });
      return L;
    },
    draw(c, W, H, s) {
      const P = SB.P(W, H, s),
        [bx, by] = this.box();
      c.fillStyle = "rgba(190,227,248,.18)";
      c.fillRect(...P(-bx, by), 2 * bx * s, 2 * by * s);
      c.strokeStyle = "#a0aec0";
      c.strokeRect(...P(-bx, by), 2 * bx * s, 2 * by * s);
      for (const f of this.f) {
        const sel = f === this.sel;
        if (f.x1 !== undefined) {
          c.strokeStyle = sel ? "#3182ce" : "#2d3748";
          c.lineWidth = 4;
          c.beginPath();
          c.moveTo(...P(f.x1, f.y1));
          c.lineTo(...P(f.x2, f.y2));
          c.stroke();
          continue;
        }
        const [x, y] = P(f.x, f.y);
        if (KIND[f.k]) {
          const w = f.w * s,
            h = f.h * s;
          if (f.w) {
            c.fillStyle = KIND[f.k].tint ?? "rgba(49,130,206,.06)";
            c.fillRect(x - w / 2, y - h / 2, w, h);
            c.strokeStyle = sel ? "#3182ce" : "#cbd5e0";
            c.lineWidth = 1;
            c.strokeRect(x - w / 2, y - h / 2, w, h);
          }
          if (KIND[f.k].flow && SB.show.fields)
            for (let i = -3; i <= 3; i++)
              for (let j = -2; j <= 2; j++) {
                const X = (i * f.w) / 7.5,
                  Y = (j * f.h) / 5.5,
                  v = KIND[f.k].flow(f, X, Y, this.t),
                  m = Math.hypot(...v) || 1,
                  l = Math.min(1, m / (f.u || 1)) * w * 0.055;
                if (l > 1)
                  SB.arrow(
                    c,
                    x + X * s - (v[0] / m) * l,
                    y - Y * s + (v[1] / m) * l,
                    x + X * s + (v[0] / m) * l,
                    y - Y * s - (v[1] / m) * l,
                    "#3182ce",
                    1
                  );
              }
          KIND[f.k].paint?.(c, f, x, y, s, this);
          SB.text(
            c,
            KIND[f.k].name.toLowerCase(),
            x - w / 2 + 4 || x,
            y - h / 2 - 5 || y - 12,
            "#4a5568",
            11
          );
        } else if (f.k === "elec" || f.k === "flow") {
          const w = f.w * s,
            h = f.h * s;
          c.fillStyle =
            f.k === "elec" ? "rgba(214,158,46,.08)" : "rgba(49,130,206,.07)";
          c.fillRect(x - w / 2, y - h / 2, w, h);
          c.strokeStyle = sel ? "#3182ce" : "#cbd5e0";
          c.strokeRect(x - w / 2, y - h / 2, w, h);
          if (f.flash > 0) {
            c.fillStyle = `rgba(124,92,255,${0.6 * f.flash})`;
            c.fillRect(x - w / 2, y - h / 2, w, h);
          }
          if (f.k === "elec") {
            c.fillStyle = "#c53030";
            c.fillRect(x - w / 2 - 4, y - h / 2, 4, h);
            c.fillStyle = "#2b6cb0";
            c.fillRect(x + w / 2, y - h / 2, 4, h);
            SB.text(
              c,
              `E = ${SB.si(f.E, "V/m")}`,
              x - w / 2 + 6,
              y - h / 2 + 14,
              "#975a16",
              11
            );
          } else
            for (let i = -3; i <= 3; i++) {
              const yy = (i / 7) * f.h,
                u = 1 - ((2 * yy) / f.h) ** 2;
              SB.arrow(
                c,
                x - (w * 0.1 * u) / 2,
                y - yy * s,
                x + (w * 0.1 * u) / 2,
                y - yy * s,
                "#3182ce",
                1
              );
            }
        } else if (f.k === "trap") {
          const g = c.createRadialGradient(x, y, 0, x, y, f.w * s * 2);
          g.addColorStop(0, "rgba(229,62,62,.45)");
          g.addColorStop(1, "rgba(229,62,62,0)");
          c.fillStyle = g;
          c.beginPath();
          c.arc(x, y, f.w * s * 2, 0, 7);
          c.fill();
          SB.text(c, "optical trap", x + 8, y - f.w * s * 2, "#c53030", 11);
        } else if (f.k === "post")
          SB.disc(
            c,
            x,
            y,
            f.r * s,
            ["#edf2f7", "#4a5568"],
            sel ? "#3182ce" : null
          );
        else if (f.k === "laserpop") {
          const R = this.boom?.f === f ? this.boom.R * s : 0;
          if (R) {
            const g = c.createRadialGradient(x - R / 3, y - R / 3, 0, x, y, R);
            g.addColorStop(0, "#fff");
            g.addColorStop(0.8, "rgba(235,248,255,.95)");
            g.addColorStop(1, "rgba(99,179,237,.9)");
            c.fillStyle = g;
            c.beginPath();
            c.arc(x, y, R, 0, 7);
            c.fill();
            c.strokeStyle = "#2b6cb0";
            c.lineWidth = 1.5;
            c.stroke();
            SB.text(
              c,
              `${SB.si(this.boom.t, "s")}, ${SB.si(this.boom.R, "m")}`,
              x + R + 6,
              y,
              "#2b6cb0",
              12
            );
          } else {
            c.strokeStyle = sel ? "#3182ce" : "#38a169";
            c.lineWidth = 1.5;
            c.beginPath();
            c.arc(x, y, 6, 0, 7);
            c.moveTo(x - 11, y);
            c.lineTo(x + 11, y);
            c.moveTo(x, y - 11);
            c.lineTo(x, y + 11);
            c.stroke();
            SB.text(c, "laser focus", x + 13, y - 8, "#276749", 11);
          }
        } else if (f.k === "sugar" || f.k === "heat") {
          const col = f.k === "sugar" ? "56,161,105" : "221,107,32";
          for (let r = 4; r > 0; r--) {
            c.fillStyle = `rgba(${col},${0.05 * (5 - r)})`;
            c.beginPath();
            c.arc(x, y, r * 2e-6 * s, 0, 7);
            c.fill();
          }
          SB.text(
            c,
            f.k === "sugar" ? "sugar" : `+${f.dT.toFixed(0)} K`,
            x + 6,
            y - 6,
            `rgb(${col})`,
            11
          );
        } else if (f.k === "magnet") {
          c.save();
          c.translate(x, y);
          c.rotate(-f.ang);
          const r = f.r * s;
          c.fillStyle = "#c53030";
          c.fillRect(0, -r / 2, r, r);
          c.fillStyle = "#2b6cb0";
          c.fillRect(-r, -r / 2, r, r);
          c.restore();
          SB.text(c, "magnet", x + f.r * s + 4, y, "#2d3748", 11);
        }
      }
      // what a burst cell held, spreading by diffusion (haemoglobin: 60 µm² a second)
      this.spill = this.spill.filter((z) => this.t - z.t < 40);
      for (const z of this.spill) {
        const [x, y] = P(z.x, z.y),
          w = Math.sqrt(z.a * z.a + 4 * 6e-11 * (this.t - z.t)),
          R = 2 * w * s,
          g = c.createRadialGradient(x, y, 0, x, y, R);
        c.globalAlpha = Math.min(0.55, 0.55 * (z.a / w) ** 2);
        g.addColorStop(0, z.c);
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, R, 0, 7);
        c.fill();
        c.globalAlpha = 1;
      }
      for (const q of this.p) {
        const [x, y] = P(q.x, q.y),
          r = Math.max(
            1.5,
            (q.draw ?? q.a) *
              // a red cell is a disc: it takes in water by getting rounder first
              Math.cbrt(
                q.vol ? (q.draw ? Math.max(1, q.vol / 1.7) : q.vol) : 1
              ) *
              s
          ),
          stuck =
            this.find(q) !== q || this.p.some((o) => o !== q && o.root === q);
        if (q.swim0 ?? q.swim) {
          c.save();
          c.translate(x, y);
          c.rotate(-q.th);
          c.fillStyle = q.col[1];
          c.beginPath();
          c.ellipse(0, 0, r * 1.5, r * 0.6, 0, 0, 7);
          c.fill();
          c.strokeStyle = q.col[1];
          c.beginPath();
          c.moveTo(-r * 1.5, 0);
          for (let i = 1; i < 8; i++)
            c.lineTo(
              -r * 1.5 - i * r * 0.35,
              Math.sin(i + this.t * 40) * r * 0.25
            );
          c.stroke();
          c.restore();
        } else
          SB.disc(
            c,
            x,
            y,
            r,
            q.ghost ? ["#ffffff", "#e2e8f0"] : q.col,
            q === this.sel ? "#3182ce" : stuck ? "rgba(197,48,48,.5)" : null
          );
        if (q.open) {
          // the pores: at the two poles that face the plates
          for (const side of [0, Math.PI]) {
            c.strokeStyle = "#fff";
            c.lineWidth = Math.max(3, Math.min(8, r * 0.3));
            c.beginPath();
            c.arc(x, y, r, side - 0.55, side + 0.55);
            c.stroke();
            c.strokeStyle = "#7c5cff";
            c.lineWidth = 2;
            c.setLineDash([3, 3]);
            c.beginPath();
            c.arc(x, y, r, side - 0.55, side + 0.55);
            c.stroke();
            c.setLineDash([]);
          }
        }
      }
    },
    eqs() {
      const has = (k) => this.f.some((f) => f.k === k),
        any = (t) => this.p.some(t),
        L = [
          [
            "Motion where drag beats inertia (Langevin)",
            String.raw`\gamma\,\dot{\vec{r}}=\vec{F}+\vec{\xi}\left(t\right),\qquad\gamma=6\pi\eta a`,
          ],
          [
            "Kicks of the water molecules (Einstein)",
            String.raw`\left\langle\xi_{i}\left(t\right)\xi_{j}\left(t'\right)\right\rangle=2\gamma k_{B}T\,\delta_{ij}\,\delta\left(t-t'\right),\qquad D=\frac{k_{B}T}{\gamma}`,
          ],
        ];
      if (this.o.grav)
        L.push([
          "Weight less buoyancy",
          String.raw`\vec{F}=\frac{4}{3}\pi a^{3}\left(\rho-\rho_{f}\right)\vec{g}`,
        ]);
      if (this.p.length > 1)
        L.push([
          "Do two that meet stick? (DLVO)",
          String.raw`\begin{aligned}U\left(h\right)&=\pi\varepsilon R\left[2\zeta_{1}\zeta_{2}\ln\frac{1+e^{-\kappa h}}{1-e^{-\kappa h}}+\left(\zeta_{1}^{2}+\zeta_{2}^{2}\right)\ln\left(1-e^{-2\kappa h}\right)\right]-\frac{AR}{6D\left(1+14D/\lambda\right)}\\R&=\frac{a_{1}a_{2}}{a_{1}+a_{2}},\quad D=h+\delta_{\mathrm{coats}},\quad\lambda=100\ \mathrm{nm}\\W&=\frac{e^{U_{\text{max}}/k_{B}T}}{\kappa\left(a_{1}+a_{2}\right)},\quad P_{\mathrm{stick}}=\frac{1}{W}\end{aligned}`,
        ]);
      if (has("elec"))
        L.push([
          "Drift in an electric field (Henry)",
          String.raw`\vec{v}=\frac{2\varepsilon\zeta}{3\eta}f\left(\kappa a\right)\vec{E},\qquad\kappa^{2}=\frac{2N_{A}e^{2}I}{\varepsilon k_{B}T}`,
        ]);
      if (has("flow"))
        L.push([
          "Flow in a channel (Poiseuille)",
          String.raw`u\left(y\right)=u_{\text{max}}\left[1-\left(\frac{2y}{h}\right)^{2}\right]`,
        ]);
      const said = new Set();
      for (const f of this.f)
        for (const e of KIND[f.k]?.eqs ?? [])
          if (!said.has(e[0])) {
            said.add(e[0]);
            L.push(e);
          }
      if (has("trap"))
        L.push([
          "Optical tweezers",
          String.raw`U\left(r\right)=-U_{0}\,e^{-2r^{2}/w^{2}},\qquad\vec{F}=-\nabla U`,
        ]);
      if (has("heat"))
        L.push([
          "Warm spot, and drift away from the heat",
          String.raw`\Delta T=\Delta T_{0}\frac{r_{0}}{r},\qquad\vec{v}=-D_{T}\nabla T`,
        ]);
      if (has("magnet") && any((q) => q.chi))
        L.push([
          "Pull of a magnet on a magnetic bead",
          String.raw`\vec{F}=\frac{V\chi}{2\mu_{0}}\nabla\left(B^{2}\right)`,
        ]);
      if (any((q) => q.swim))
        L.push([
          "Swimmers: their heading wanders",
          String.raw`\left\langle\Delta\theta^{2}\right\rangle=2D_{r}t,\qquad D_{r}=\frac{k_{B}T}{8\pi\eta a^{3}}`,
        ]);
      if (any((q) => q.mu))
        L.push([
          "A magnetic swimmer turns like a compass",
          String.raw`8\pi\eta a^{3}\,\dot{\theta}=\mu B\sin\left(\theta_{B}-\theta\right)`,
        ]);
      if (has("sugar"))
        L.push([
          "Sugar spreading from a point",
          String.raw`c\left(r\right)=c_{0}\frac{r_{0}}{r}`,
        ]);
      return L;
    },
    readout() {
      const kT = KB * this.o.T,
        eta = this.eta(this.o.T),
        kap = this.kappa();
      const clusters = new Set(this.p.map((q) => this.find(q))).size;
      let h = `<h3>Cells, built by you</h3><table>
        <tr><td>particles · clusters</td><td class="num">${this.p.length} · ${clusters}</td></tr>
        <tr><td>water: $\\eta$ at ${(this.o.T - 273.15).toFixed(1)} °C</td><td class="num">${SB.si(eta, "Pa s")}</td></tr>
        ${this.lost ? `<tr><td>cells burst</td><td class="num">${this.lost}</td></tr>` : ""}
        ${this.boom ? `<tr><td>bubble's widest, and its time to collapse</td><td class="num">${SB.si(this.boom.Rm, "m")}, ${SB.si(this.boom.first, "s")}</td></tr>` : ""}
        <tr><td>Debye length $\\frac{1}{\\kappa}$</td><td class="num">${SB.si(1 / kap, "m")}</td></tr></table>`;
      const q = TY[this.sel?.k] ? this.sel : null;
      if (q) {
        const gam = 6 * Math.PI * eta * q.a,
          D = kT / gam,
          dm = (q.rho - this.o.rhoF) * (4 / 3) * Math.PI * q.a ** 3,
          mu = this.henry(q.a) * this.zeta(q) * 1e-3,
          st = this.stability(q, q),
          dd = this.dsum?.[q.k];
        h += `<h3>${q.name}</h3><table>
          <tr><td>$D=\\frac{k_{B}T}{6\\pi\\eta a}$ (Stokes–Einstein)</td><td class="num">${SB.si(D * 1e12, "µm²/s")}</td></tr>
          ${dd && dd[1] > 0 ? `<tr><td>$D$ measured from the steps taken</td><td class="num">${SB.si((dd[0] / dd[1]) * 1e12, "µm²/s")}</td></tr>` : ""}
          <tr><td>settling speed $\\frac{\\Delta m\\,g}{\\gamma}$</td><td class="num">${SB.si((dm * env.g) / gam, "m/s")}</td></tr>
          <tr><td>sedimentation height $\\frac{k_{B}T}{\\Delta m\\,g}$</td><td class="num">${dm > 0 ? SB.si(kT / (dm * env.g), "m") : "it floats"}</td></tr>
          <tr><td>electrophoretic mobility (Henry)</td><td class="num">${SB.si(mu * 1e8, "")} × 10⁻⁸ m²/(V s)</td></tr>
          <tr><td>$\\zeta$ in this salt</td><td class="num">${this.zeta(q).toFixed(1)} mV</td></tr>
          ${
            q.a < 20e-9
              ? ""
              : `<tr><td>DLVO barrier between two of them</td><td class="num">${st.Um.toFixed(1)} $k_{B}T$</td></tr>
          <tr><td>stability ratio $W$ (1 = every touch sticks)</td><td class="num">${st.W === Infinity ? "never holds" : fmtE(st.W, 2)}</td></tr>`
          }
          <tr><td>Reynolds number at 10 µm/s</td><td class="num">${fmtE((this.o.rhoF * 10e-6 * 2 * q.a) / eta, 2)}</td></tr></table>`;
      }
      return (
        h +
        `<p class="note">Overdamped Langevin dynamics: velocity $\\vec{F}/\\gamma$, plus Gaussian kicks of variance $2D\\,\\Delta t$, exact for each step. Left out, honestly: hydrodynamic interactions between particles, the flow disturbed by posts and walls, and rotation of clusters. Electrophoresis uses Henry's law (thin or thick double layers), sticking uses the DLVO barrier.</p>`
      );
    },
  };
  const bloods = (n) => {
    const [bx, by] = CE.box();
    for (let i = 0, t = 0; i < n && t < 900; t++) {
      const x = (Math.random() - 0.5) * 1.8 * bx,
        y = (Math.random() - 0.5) * 1.8 * by;
      if (CE.p.some((q) => Math.hypot(q.x - x, q.y - y) < 7e-6)) continue;
      CE.add("rbc", x, y);
      i++;
    }
  };
  CE.presets = [
    [
      "Brownian motion: three sizes",
      () => {
        CE.clear();
        CE.o.grav = false;
        for (const [k, n] of [
          ["ps", 8],
          ["vesicle", 10],
          ["virus", 14],
        ])
          for (let i = 0; i < n; i++)
            CE.add(
              k,
              (Math.random() - 0.5) * 3e-5,
              (Math.random() - 0.5) * 2e-5
            );
      },
    ],
    [
      "A laser bubble tears the cells near it",
      () => {
        CE.clear();
        Object.assign(CE.o, { grav: false, I: 154, warp: 1 });
        CE.view = 1.1e-4;
        bloods(45);
        CE.place("laserpop", 0, 0, 0, 0, false);
      },
    ],
    [
      "Red cells burst in water with too little salt",
      () => {
        CE.clear();
        Object.assign(CE.o, { grav: false, I: 60, warp: 1, osmosis: true });
        CE.view = 9e-5;
        bloods(30);
      },
    ],
    [
      "Sedimentation: gold sinks, plastic barely does",
      () => {
        CE.clear();
        CE.o.grav = true;
        CE.o.warp = 5;
        for (let i = 0; i < 15; i++) {
          CE.add(
            "silica",
            -1e-5 + (Math.random() - 0.5) * 1e-5,
            (Math.random() - 0.3) * 2e-5
          );
          CE.add(
            "ps",
            1e-5 + (Math.random() - 0.5) * 1e-5,
            (Math.random() - 0.3) * 2e-5
          );
        }
      },
    ],
    [
      "Salt makes beads clump (DLVO)",
      () => {
        CE.clear();
        CE.o.grav = false;
        CE.o.I = 400;
        CE.o.warp = 4;
        for (let i = 0; i < 60; i++)
          CE.add(
            "ps",
            (Math.random() - 0.5) * 3.4e-5,
            (Math.random() - 0.5) * 2.2e-5
          );
      },
    ],
    [
      "Electrophoresis: + and − beads part ways",
      () => {
        CE.clear();
        CE.o.grav = false;
        CE.f.push({ k: "elec", x: 0, y: 0, w: 3.8e-5, h: 2.3e-5, E: 800 });
        for (let i = 0; i < 12; i++) {
          CE.add(
            "silica",
            (Math.random() - 0.5) * 6e-6,
            (Math.random() - 0.5) * 1.6e-5
          );
          CE.add(
            "amine",
            (Math.random() - 0.5) * 6e-6,
            (Math.random() - 0.5) * 1.6e-5
          );
        }
      },
    ],
    [
      "E. coli swim up a sugar gradient",
      () => {
        CE.clear();
        CE.o.grav = false;
        CE.f.push({ k: "sugar", x: 1.2e-5, y: 0, c0: 1 });
        for (let i = 0; i < 20; i++)
          CE.add(
            "ecoli",
            -1.2e-5 + (Math.random() - 0.5) * 6e-6,
            (Math.random() - 0.5) * 1.6e-5
          );
      },
    ],
    [
      "Magnetotactic bacteria follow a magnet",
      () => {
        CE.clear();
        CE.o.grav = false;
        CE.o.earthB = true;
        CE.f.push({
          k: "magnet",
          x: 1.4e-5,
          y: 0,
          m: 5e-10,
          ang: Math.PI,
          r: 3e-6,
        });
        for (let i = 0; i < 14; i++)
          CE.add(
            "mtb",
            (Math.random() - 0.5) * 2e-5,
            (Math.random() - 0.5) * 2e-5
          );
        for (let i = 0; i < 6; i++)
          CE.add(
            "mag",
            -1.2e-5 + (Math.random() - 0.5) * 4e-6,
            (Math.random() - 0.5) * 1e-5
          );
      },
    ],
    [
      "Optical tweezers hold a bead in a flow",
      () => {
        CE.clear();
        CE.o.grav = false;
        CE.f.push(
          { k: "flow", x: 0, y: 0, w: 3.76e-5, h: 1.6e-5, u: 15e-6 },
          { k: "trap", x: 0, y: 0, U0: 200, w: 0.6e-6 }
        );
        CE.add("silica", 0, 0);
        for (let i = 0; i < 10; i++)
          CE.add(
            "vesicle",
            -1.6e-5 + Math.random() * 8e-6,
            (Math.random() - 0.5) * 1.2e-5
          );
      },
    ],
    [
      "Blood cells and yeast settle past posts",
      () => {
        CE.clear();
        CE.o.grav = true;
        CE.o.warp = 3;
        for (const [x, y] of [
          [-8e-6, -2e-6],
          [6e-6, -4e-6],
          [0, -8e-6],
        ])
          CE.f.push({ k: "post", x, y, r: 2.5e-6 });
        for (let i = 0; i < 5; i++) {
          CE.add(
            "rbc",
            (Math.random() - 0.5) * 3e-5,
            8e-6 + Math.random() * 3e-6
          );
          CE.add(
            "yeast",
            (Math.random() - 0.5) * 3e-5,
            6e-6 + Math.random() * 3e-6
          );
        }
      },
    ],
    [
      "An electric shock opens cells (press Shock)",
      () => {
        CE.clear();
        CE.o.grav = false;
        for (const [k, n] of [
          ["rbc", 5],
          ["yeast", 4],
          ["ecoli", 8],
          ["vesicle", 6],
          ["silica", 4],
        ])
          for (let i = 0; i < n; i++)
            CE.add(
              k,
              (Math.random() - 0.5) * 2.8e-5,
              (Math.random() - 0.5) * 1.5e-5
            );
        const f = {
          k: "elec",
          x: 0,
          y: 0,
          w: 3.6e-5,
          h: 2e-5,
          E: 0,
          shock: 6e5,
        };
        CE.f.push(f);
        CE.sel = f;
      },
    ],
  ];
  /** a part's colour, for the list of parts */
  CE.look = (k) => TY[k]?.col;
  CE.sizeOf = (k) => TY[k] && CE.wide(TY[k]);
  SB.cells = CE;
})();
