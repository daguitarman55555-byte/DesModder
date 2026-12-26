// Space: N-body gravity with general relativity. Every massive body pulls every other; test particles
// (rings, dust, spacecraft) feel gravity but pull nothing. Light things and light itself move on exact
// Schwarzschild geodesics; heavy pairs get the first post-Newtonian terms and lose energy to gravitational
// waves (2.5PN). Planets that hit each other turn into rubble that holds together by its own gravity;
// dark matter is a halo that pulls and is drawn. Compact bodies that touch merge.
(() => {
  const MS = 1.98847e30,
    RS = 6.957e8;
  const T = {
    sun: {
      name: "Sun-like star",
      m: MS,
      R: RS,
      col: ["#fff7c2", "#f6ad1d"],
      kind: "star",
      g: "Stars",
    },
    red: {
      name: "Red dwarf",
      m: 0.122 * MS,
      R: 0.154 * RS,
      col: ["#ffb199", "#c53030"],
      kind: "star",
      g: "Stars",
    },
    blue: {
      name: "Blue giant",
      m: 17.5 * MS,
      R: 7.4 * RS,
      col: ["#e6f0ff", "#4c7bd9"],
      kind: "star",
      g: "Stars",
    },
    wd: {
      name: "White dwarf",
      m: 1.02 * MS,
      R: 5.8e6,
      col: ["#ffffff", "#a0aec0"],
      kind: "compact",
      g: "Stars",
    },
    ns: {
      name: "Neutron star",
      m: 1.4 * MS,
      R: 1.2e4,
      col: ["#e9d8fd", "#6b46c1"],
      kind: "compact",
      g: "Stars",
    },
    bh: {
      name: "Black hole (10 M☉)",
      m: 10 * MS,
      R: 0,
      col: ["#2d3748", "#000"],
      kind: "bh",
      g: "Stars",
    },
    sgr: {
      name: "Giant black hole (4.3 million M☉)",
      m: 4.3e6 * MS,
      R: 0,
      col: ["#2d3748", "#000"],
      kind: "bh",
      g: "Stars",
    },
    jup: {
      name: "Jupiter",
      m: 1.89813e27,
      R: 6.9911e7,
      col: ["#f6e0c2", "#b7791f"],
      kind: "planet",
      g: "Planets",
    },
    sat: {
      name: "Saturn",
      m: 5.6832e26,
      R: 5.8232e7,
      col: ["#fbf0d0", "#c9a227"],
      kind: "planet",
      g: "Planets",
    },
    merc: {
      name: "Mercury",
      m: 3.3011e23,
      R: 2.4397e6,
      col: ["#e2e8f0", "#8a7a68"],
      kind: "planet",
      g: "Planets",
    },
    theia: {
      name: "Theia (Mars-sized)",
      m: 6.4e23,
      R: 3.4e6,
      col: ["#fbd38d", "#c05621"],
      kind: "planet",
      g: "Planets",
    },
    earth: {
      name: "Earth",
      m: 5.9722e24,
      R: 6.371e6,
      col: ["#bee3f8", "#2b6cb0"],
      kind: "planet",
      g: "Planets",
    },
    mars: {
      name: "Mars",
      m: 6.4169e23,
      R: 3.3895e6,
      col: ["#fbb6a0", "#c05621"],
      kind: "planet",
      g: "Planets",
    },
    moon: {
      name: "Moon",
      m: 7.342e22,
      R: 1.7374e6,
      col: ["#edf2f7", "#718096"],
      kind: "moon",
      g: "Planets",
    },
    ceres: {
      name: "Ceres (dwarf planet)",
      m: 9.38e20,
      R: 4.697e5,
      col: ["#e2e8f0", "#4a5568"],
      kind: "moon",
      g: "Small bodies",
    },
    rock: {
      name: "Asteroid (1 km)",
      m: 1.36e12,
      R: 500,
      col: ["#cbd5e0", "#4a5568"],
      kind: "small",
      g: "Small bodies",
    },
    comet: {
      name: "Comet (Halley-like)",
      m: 2.2e14,
      R: 5500,
      col: ["#e6fffa", "#319795"],
      kind: "small",
      g: "Small bodies",
    },
  };
  Object.assign(T, SB.more?.space); // catalog.js: real bodies by name
  const BH_RS = (m) => (2 * G * m) / (C * C);
  const isBH = (p) => T[p.k]?.kind === "bh";
  const C2 = C * C,
    LY = 9.4607304725808e15,
    KPC = 3.0856775814914e19;
  const len = (m) => {
      const a = Math.abs(m);
      return a > 0.1 * LY && a < 1e25
        ? `${SB.si(m / LY, "ly")}`
        : SB.si(m, "m");
    },
    span = (t) =>
      t < 60
        ? SB.si(t, "s")
        : t < 5400
          ? `${(t / 60).toPrecision(3)} min`
          : t < 172800
            ? `${(t / 3600).toPrecision(3)} h`
            : t < 2 * YEAR
              ? `${(t / 86400).toPrecision(4)} days`
              : t < 1e6 * YEAR
                ? `${+(t / YEAR).toPrecision(4)} years`
                : `${+(t / YEAR / 1e6).toPrecision(4)} million years`;
  // spread-out matter: its mass within r (in units of m), and its potential −G m u(r)
  const angle = (a) => {
      const d = (Math.abs(a) * 180) / Math.PI;
      return d >= 1
        ? `${d.toPrecision(4)}°`
        : d * 3600 >= 1
          ? `${(d * 3600).toPrecision(4)}″`
          : `${SB.si(d * 3600, "″")}`;
    },
    ROCKY = (m) => 6.371e6 * Math.cbrt(m / 5.9722e24),
    // from the coolest gas in a disc (0) to the hottest (1)
    glow = (u) =>
      `hsl(${(4 + 34 * u).toFixed(0)},${(65 + 35 * u).toFixed(0)}%,${(28 + 26 * u).toFixed(0)}%)`;
  // where dense stars give way: Chandrasekhar's mass less what general relativity and carbon
  // burning take off it, and about the most that neutrons hold up
  const M_CH = 1.38 * MS,
    M_NS = 2.2 * MS,
    isWD = (p) => p.k === "wd" || p.k === "siriusB",
    isNS = (p) => T[p.k]?.kind === "compact" && !isWD(p),
    // Nauenberg's fit: a heavier white dwarf is a smaller one
    R_WD = (m) => {
      const x = Math.cbrt(m / (1.454 * MS)) ** 2;
      return 7.83e6 * Math.sqrt(Math.max(0.02, 1 / x - x));
    };
  const NFW = Math.log(11) - 10 / 11; // the halo's m is what lies inside ten scale radii
  const SOFT = {
    halo: {
      // Navarro, Frenk and White: ρ ∝ 1 / (r/a)(1 + r/a)²
      in: (r, a) => {
        const x = r / a;
        return (
          (x < 1e-3
            ? (x * x) / 2 - (2 * x ** 3) / 3
            : Math.log1p(x) - x / (1 + x)) / NFW
        );
      },
      u: (r, a) => Math.log1p(r / a) / Math.max(r, 1e-30) / NFW,
    },
    ejecta: {
      // what an explosion throws out: an even ball, a its edge
      in: (r, a) => Math.min(1, (r / a) ** 3),
      u: (r, a) => (r < a ? (3 - (r / a) ** 2) / (2 * a) : 1 / r),
    },
    disc: {
      // a Miyamoto–Nagai disc, in its own plane
      in: (r, a) => r ** 3 / (r * r + a * a) ** 1.5,
      u: (r, a) => 1 / Math.sqrt(r * r + a * a),
    },
  };
  // surface temperatures, K
  const HOT = {
    sun: 5772,
    red: 2992,
    blue: 28000,
    wd: 25000,
    siriusA: 9845,
    vega: 9600,
    acenA: 5804,
    acenB: 5207,
    proxima: 2992,
    barnard: 3195,
    trappist: 2566,
    arcturus: 4286,
    aldebaran: 3900,
    betel: 3500,
    rigel: 12100,
    siriusB: 25000,
  };
  /** the share of a disc of radius a that one of radius b hides, their middles d apart */
  const covered = (a, b, d) => {
    if (d >= a + b) return 0;
    if (d <= Math.abs(a - b)) return Math.min(1, (b / a) ** 2);
    const u = Math.acos((d * d + a * a - b * b) / (2 * d * a)),
      v = Math.acos((d * d + b * b - a * a) / (2 * d * b));
    return (
      (a * a * (u - Math.sin(2 * u) / 2) + b * b * (v - Math.sin(2 * v) / 2)) /
      (Math.PI * a * a)
    );
  };
  const SP = {
    name: "Space",
    view: 1.1e9,
    o: {
      warp: 2,
      auto: true,
      merge: true,
      roche: true,
      rubble: true,
      gr: true,
      trails: true,
      curve: false,
    },
    rays: [], // beams of light
    disks: [], // gas spiralling into something
    g: null, // rubble: flat arrays
    gw: 0, // energy sent off as gravitational waves
    b: [], // bodies {m, R, x, y, vx, vy, t (template), test, split, trail, name, eng}
    t: 0,
    heat: 0,
    inside: 0,
    plunges: [], // pairs of holes on their last way in: {pair, t, r, angle, rate, orbit}
    held: null, // {E, gw}: the books as they were when the first of them began
    E0: 0,
    items: [
      ...Object.entries(T).map(([k, v]) => ({
        k,
        name: v.name,
        g: v.g,
        help: `${SB.si(v.m, "kg")}; tap for a circular orbit, drag to throw`,
      })),
      {
        k: "craft",
        name: "Spacecraft",
        g: "Small bodies",
        help: "a test mass with an engine (set its thrust)",
      },
      {
        k: "binary",
        name: "Binary star",
        g: "Groups",
        help: "two Sun-like stars on a circular mutual orbit",
      },
      {
        k: "ring",
        name: "Ring of debris",
        g: "Groups",
        help: "60 test particles on circular orbits around the nearest big body",
      },
      {
        k: "dust",
        name: "Dust cloud",
        g: "Groups",
        help: "120 test particles; drag to give it a velocity",
      },
      {
        k: "beam",
        name: "Beam of light",
        g: "Light and gas",
        help: "15 parallel rays; drag to aim. They bend by general relativity",
      },
      {
        k: "disk",
        name: "Accretion disc",
        g: "Light and gas",
        help: "gas spiralling into the nearest big body, coloured by its temperature",
      },
      {
        k: "halo",
        name: "Dark matter halo",
        g: "Galaxies",
        help: "10¹² M☉ nobody can see; drawn here because it pulls",
      },
      {
        k: "disc",
        name: "Galaxy's stars",
        g: "Galaxies",
        help: "6×10¹⁰ M☉ in a disc, with 300 marked stars",
      },
      {
        k: "trojan",
        name: "Trojans at L4 and L5",
        g: "Groups",
        help: "test particles 60° ahead of and behind the second-heaviest body",
      },
    ],
    presets: [],
    clock() {
      return `1 s on screen = ${span(this.o.warp * (this.pace ?? 1) * 86400)}${SB.late(this)}`;
    },
    env() {
      return [
        {
          label: "time that passes in a second",
          min: 1e-10,
          max: 1e12,
          log: true,
          k: "warp",
          f: (v) => span(v * 86400),
        },
        {
          label: "view width",
          min: 1e4,
          max: 1e22,
          log: true,
          k: "view",
          get: () => this.view,
          set: (v) => (this.view = v),
          f: len,
        },
        { label: "tap gives a circular orbit", check: true, k: "auto" },
        {
          label: "general relativity",
          check: true,
          get: () => this.o.gr,
          set: (v) => {
            this.o.gr = v;
            this.plunges = [];
            this.held = null;
            this.E0 = this.energy() + this.heat;
            this.gw = 0;
          },
        },
        { label: "bodies that touch merge", check: true, k: "merge" },
        {
          label: "planets that collide turn to rubble",
          check: true,
          k: "rubble",
        },
        { label: "rotation curve", check: true, k: "curve" },
        { label: "Roche limit tears bodies apart", check: true, k: "roche" },
        { label: "trails", check: true, k: "trails" },
      ];
    },
    clear() {
      this.b = [];
      this.t = 0;
      this.plunges = [];
      this.held = null;
      this.heat = this.inside = 0;
      this.E0 = 0;
      this.gw = 0;
      this.rays = [];
      this.disks = [];
      this.g = null;
      this.note = "";
      this.o.curve = false;
    },
    massive() {
      return this.b.filter((p) => !p.test);
    },
    attractor(x, y, skip, list = this.b) {
      // the body whose pull is strongest here
      let best = null,
        bg = 0;
      for (const p of list)
        if (!p.test && p !== skip) {
          const r2 = (p.x - x) ** 2 + (p.y - y) ** 2 + 1,
            all = p.m / r2;
          if (all <= bg) continue;
          const g = p.soft ? all * this.within(p, Math.sqrt(r2)) : all;
          if (g > bg) [bg, best] = [g, p];
        }
      return best;
    },
    /** the share of p's mass inside r: all of it, unless p is spread out */
    within: (p, r) => (p.soft ? SOFT[p.soft].in(r, p.a) : 1),
    addSoft(kind, m, a, x, y) {
      const p = {
        k: kind,
        soft: kind,
        name: {
          halo: "Dark matter halo",
          disc: "Galaxy's stars",
          ejecta: "Thrown-out gas",
        }[kind],
        m,
        a,
        R: 0,
        x,
        y,
        vx: 0,
        vy: 0,
        test: false,
        split: false,
        trail: [],
      };
      this.b.push(p);
      return p;
    },
    /** marked stars on circular orbits, more of them where the disc is dense */
    stars(p, n) {
      for (let i = 0; i < n; i++) {
        // the disc's mass inside r is r³/(r²+a²)^1.5: turned round for r
        const u = (0.03 + 0.94 * Math.random()) ** (2 / 3),
          r = p.a * Math.sqrt(u / (1 - u)),
          a = Math.random() * 2 * Math.PI;
        if (r > 6 * p.a) continue;
        const q = {
          k: "dust",
          name: "star",
          star: true,
          m: 0,
          R: 0,
          x: p.x + r * Math.cos(a),
          y: p.y + r * Math.sin(a),
          vx: 0,
          vy: 0,
          test: true,
          trail: [],
        };
        this.b.push(q);
        this.onCircle(q, p);
      }
    },
    /** a circular orbit in the pull of everything together */
    onCircle(q, c) {
      let g = 0;
      const dx = q.x - c.x,
        dy = q.y - c.y,
        r = Math.hypot(dx, dy);
      for (const b of this.massive()) {
        const ex = b.x - q.x,
          ey = b.y - q.y,
          d = Math.hypot(ex, ey) + 1e-9;
        g -=
          (((G * b.m * this.within(b, d)) / d ** 3) * (ex * dx + ey * dy)) / r;
      }
      const v = Math.sqrt(Math.max(0, g * r));
      q.vx = c.vx - (v * dy) / r;
      q.vy = c.vy + (v * dx) / r;
    },
    add(k, x, y, vx = 0, vy = 0, extra = {}) {
      const t = T[k],
        p = {
          k,
          name: t.name,
          m: t.m,
          R: isBH({ k }) ? BH_RS(t.m) : t.R,
          x,
          y,
          vx,
          vy,
          test: false,
          split: true,
          trail: [],
          ...extra,
        };
      this.b.push(p);
      return p;
    },
    /**
     * The first body sets the picture: a star with room for its planets, a planet with room for its moons,
     * and a clock at which one round in the middle of it takes about a quarter of a minute.
     */
    suit(t) {
      if (this.b.length || this.disks.length) return;
      const v = t.kind === "star" ? 640 * t.R : Math.max(170 * t.R, 3e7);
      this.glide = Math.max(1e4, v);
      this.o.warp = 2 * (v / 1.1e9) ** 1.5 * Math.sqrt(5.97e24 / t.m);
    },
    /** the wheel: this place is as wide as the way between the stars, so it zooms by itself first */
    zoom(f) {
      const v = Math.max(3e7, Math.min(Math.max(3e13, this.view), (this.glide ?? this.view) * f)); // prettier-ignore
      if (Math.abs(v / this.view - 1) < 1e-3) return false;
      this.glide = null;
      this.view = v;
      return true;
    },
    fit() {
      const far = Math.max(...this.b.map((p) => Math.max(Math.abs(p.x), 1.8 * Math.abs(p.y)) + p.R)); // prettier-ignore
      if (far > 0 && isFinite(far)) this.glide = 2.4 * far;
    },
    circular(p, A, sign = 1) {
      // a circular two-body orbit about A; A is nudged so the pair's momentum is unchanged
      if (!A) return;
      const dx = p.x - A.x,
        dy = p.y - A.y,
        r = Math.hypot(dx, dy) || 1,
        M = A.m * this.within(A, r) + (p.test ? 0 : p.m),
        v = Math.sqrt((G * M) / r),
        ux = (-dy / r) * sign,
        uy = (dx / r) * sign,
        f = p.test ? 1 : A.m / M;
      // inside the light ring, 1.5 r_s, nothing can circle: it starts at rest and falls
      if (!A.soft && r <= 1.5 * BH_RS(M)) {
        p.vx = A.vx;
        p.vy = A.vy;
        this.note = `nothing can circle this close to ${A.name}: there even light only just does`;
        return;
      }
      p.vx = A.vx + ux * v * f;
      p.vy = A.vy + uy * v * f;
      if (!p.test) {
        A.vx -= ux * v * (1 - f);
        A.vy -= uy * v * (1 - f);
      }
    },
    dragLabel(dx, dy) {
      return `v = ${SB.si(Math.hypot(...this.dragVel(dx, dy)), "m/s")} relative to the nearest big body`;
    },
    dragVel(dx, dy) {
      const A = this.massive().reduce(
          (m, p) => (!m || p.m > m.m ? p : m),
          null
        ),
        vref = A ? Math.sqrt((G * A.m) / (this.view / 4)) : 1000;
      return [(dx / (this.view / 4)) * vref, (dy / (this.view / 4)) * vref];
    },
    place(k, x, y, dx, dy, dragged) {
      const A = this.attractor(x, y),
        [vx, vy] = dragged ? this.dragVel(dx, dy) : [0, 0],
        base = A ? [A.vx, A.vy] : [0, 0];
      if (T[k]) {
        this.suit(T[k]);
        const p = this.add(k, x, y, base[0] + vx, base[1] + vy);
        if (!dragged && this.o.auto) this.circular(p, A);
      } else if (k === "craft") {
        const p = {
          k,
          name: "Spacecraft",
          m: 1000,
          R: 5,
          x,
          y,
          vx: base[0] + vx,
          vy: base[1] + vy,
          test: true,
          trail: [],
          thrust: 0,
          dv: 0,
        };
        this.b.push(p);
        if (!dragged && this.o.auto) this.circular(p, A);
      } else if (k === "binary") {
        const a = this.view / 8,
          v = Math.sqrt((G * 2 * MS) / a) / 2;
        this.add("sun", x - a / 2, y, base[0] + vx, base[1] + vy - v);
        this.add("sun", x + a / 2, y, base[0] + vx, base[1] + vy + v);
      } else if (k === "ring") {
        const C0 = A ?? { x: 0, y: 0, vx: 0, vy: 0, m: 0 },
          r0 = Math.max(Math.hypot(x - C0.x, y - C0.y), (A?.R ?? 0) * 1.5);
        for (let i = 0; i < 60; i++) {
          const r = r0 * (0.92 + 0.16 * Math.random()),
            a = Math.random() * 2 * Math.PI,
            p = {
              k: "dust",
              name: "ring particle",
              m: 0,
              R: 0,
              x: C0.x + r * Math.cos(a),
              y: C0.y + r * Math.sin(a),
              vx: 0,
              vy: 0,
              test: true,
              trail: [],
            };
          this.b.push(p);
          if (A) this.circular(p, A);
        }
      } else if (k === "dust") {
        for (let i = 0; i < 120; i++) {
          const r = (this.view / 40) * Math.sqrt(Math.random()),
            a = Math.random() * 2 * Math.PI;
          this.b.push({
            k: "dust",
            name: "dust grain",
            m: 0,
            R: 0,
            x: x + r * Math.cos(a),
            y: y + r * Math.sin(a),
            vx: base[0] + vx,
            vy: base[1] + vy,
            test: true,
            trail: [],
          });
        }
      } else if (k === "beam")
        this.rays.push({
          k,
          name: "Beam of light",
          x,
          y,
          ang: dragged ? Math.atan2(dy, dx) : 0,
          w: this.view * 0.35,
          n: 15,
        });
      else if (k === "disk") {
        if (!A) return "Place something for the gas to fall into first.";
        this.addDisk(A, Math.hypot(x - A.x, y - A.y));
      } else if (k === "halo") this.addSoft("halo", 1e12 * MS, 16 * KPC, x, y);
      else if (k === "disc") {
        const p = this.addSoft("disc", 6e10 * MS, 3.6 * KPC, x, y);
        this.stars(p, 300);
      } else if (k === "trojan") {
        const M = this.massive().sort((a, b) => b.m - a.m);
        if (M.length < 2)
          return "Place two big bodies first (a star and a planet).";
        const [P0, P1] = M,
          dx0 = P1.x - P0.x,
          dy0 = P1.y - P0.y,
          dvx = P1.vx - P0.vx,
          dvy = P1.vy - P0.vy;
        for (const s of [1, -1])
          for (let i = 0; i < 15; i++) {
            const a = (s * Math.PI) / 3 + (Math.random() - 0.5) * 0.12,
              c = Math.cos(a),
              sn = Math.sin(a),
              f = 1 + (Math.random() - 0.5) * 0.02;
            this.b.push({
              k: "dust",
              name: "Trojan asteroid",
              m: 0,
              R: 0,
              x: P0.x + f * (c * dx0 - sn * dy0),
              y: P0.y + f * (sn * dx0 + c * dy0),
              vx: P0.vx + c * dvx - sn * dvy,
              vy: P0.vy + sn * dvx + c * dvy,
              test: true,
              trail: [],
            });
          }
      }
      this.E0 = this.energy() + this.heat;
    },
    /** energy of a pair, less the two kinetic energies */
    pairE(a, b) {
      const dx = b.x - a.x,
        dy = b.y - a.y,
        r = Math.max(1, Math.hypot(dx, dy));
      if (a.soft || b.soft) {
        const [p, q] = !b.soft || (a.soft && a.a > b.a) ? [a, b] : [b, a];
        return -G * p.m * q.m * SOFT[p.soft].u(r, p.a);
      }
      const M = a.m + b.m,
        gm = (G * M) / r;
      let E = (-G * a.m * b.m) / r;
      if (this.o.gr) {
        const mu = (a.m * b.m) / M,
          eta = mu / M,
          vx = b.vx - a.vx,
          vy = b.vy - a.vy,
          v2S = vx * vx + vy * vy,
          rd = (dx * vx + dy * vy) / r;
        if (eta < 1e-5) {
          // exact on a geodesic: E = mu c^2 (f dt/dtau - 1), written to keep its digits
          const w = (2 * gm) / C2,
            f = Math.max(1e-6, 1 - w),
            q = (rd * rd) / (f * C2) + (v2S - rd * rd) / C2,
            k = Math.sqrt(Math.max(1e-12, f - q));
          return mu * ((C2 * (q - w * f)) / (k * (f + k)) - v2S / 2);
        }
        // the same two parts as the force, in its harmonic coordinates (see acc)
        const rh = Math.max(r - (G * M) / C2, 1e-3 * r),
          gh = (G * M) / rh,
          vt2 = (v2S - rd * rd) * (rh / r) ** 2,
          v2 = rd * rd + vt2,
          g = Math.min(gh / C2, 1 - 1e-6),
          f = (1 - g) / (1 + g),
          q = (rd * rd) / (f * C2) + ((1 + g) ** 2 * vt2) / C2,
          k = Math.sqrt(Math.max(1e-12, f - q));
        return (
          mu * ((C2 * (q - (f * 2 * g) / (1 + g))) / (k * (f + k)) - v2S / 2) +
          ((mu * eta) / C2) * (0.5 * gh * (v2 + rd * rd) - 1.125 * v2 * v2)
        );
      }
      return E;
    },
    energy() {
      const M = this.massive();
      let E = 0;
      for (let i = 0; i < M.length; i++) {
        const a = M[i];
        E += 0.5 * a.m * (a.vx * a.vx + a.vy * a.vy);
        for (let j = i + 1; j < M.length; j++) E += this.pairE(a, M[j]);
      }
      return E + (this.g ? this.rubbleEnergy() : 0);
    },
    /*
     * The part of energy() that hangs on these bodies: their motion, what they are to each other and
     * to all the rest. When some bodies become others and nothing else changes, the difference of
     * two shares is the whole difference, without counting every pair in the sky again.
     */
    share(set) {
      let E = 0;
      const rest = this.massive().filter((p) => !set.includes(p));
      for (let i = 0; i < set.length; i++) {
        const a = set[i];
        E += 0.5 * a.m * (a.vx * a.vx + a.vy * a.vy);
        for (let j = i + 1; j < set.length; j++) E += this.pairE(a, set[j]);
        for (const b of rest) E += this.pairE(a, b);
        if (this.g)
          for (let k = 0; k < this.g.n; k++)
            E -=
              (G * a.m * this.g.m[k]) /
              Math.max(1, Math.hypot(a.x - this.g.x[k], a.y - this.g.y[k]));
      }
      return E;
    },
    /**
     * What b's gravity does to something small at (dx, dy) from b moving at (vx, vy)
     * past it: the exact geodesic of Schwarzschild's metric in coordinate time. It
     * holds for light too. Spread-out matter gets the weak-field form.
     */
    pull(b, dx, dy, vx, vy, out) {
      const r2 = Math.max(dx * dx + dy * dy, 1),
        r = Math.sqrt(r2),
        gm = G * b.m * (b.soft ? this.within(b, r) : 1),
        nx = dx / r,
        ny = dy / r;
      if (!this.o.gr) {
        out[0] -= (gm / r2) * nx;
        out[1] -= (gm / r2) * ny;
        return;
      }
      const vr = vx * nx + vy * ny,
        vt = -vx * ny + vy * nx;
      if (b.soft) {
        const k = gm / r2,
          s = (vx * vx + vy * vy) / C2;
        out[0] += k * (-nx * (1 + s) + (4 * vr * vx) / C2);
        out[1] += k * (-ny * (1 + s) + (4 * vr * vy) / C2);
        return;
      }
      const rs = (2 * gm) / C2,
        f = Math.max(1e-6, 1 - rs / r),
        ar =
          (-gm * f) / r2 +
          (3 * gm * vr * vr) / (C2 * r2 * f) -
          (rs * vt * vt) / r2,
        at = (rs * vr * vt) / (r2 * f);
      out[0] += ar * nx - at * ny;
      out[1] += ar * ny + at * nx;
    },
    acc(M) {
      // accelerations of every body from the massive ones (no softening)
      const o = [0, 0];
      for (const p of this.b) {
        p.ax = 0;
        p.ay = 0;
      }
      this.gwP = 0;
      for (let i = 0; i < M.length; i++) {
        const a = M[i];
        for (let j = i + 1; j < M.length; j++) {
          const b = M[j],
            dx = b.x - a.x,
            dy = b.y - a.y,
            m = a.m + b.m;
          if (a.soft || b.soft) {
            const [p, q] = !b.soft || (a.soft && a.a > b.a) ? [a, b] : [b, a];
            o[0] = o[1] = 0;
            this.pull(p, q.x - p.x, q.y - p.y, q.vx - p.vx, q.vy - p.vy, o);
            q.ax += o[0];
            q.ay += o[1];
            p.ax -= (o[0] * q.m) / p.m;
            p.ay -= (o[1] * q.m) / p.m;
            continue;
          }
          const r2 = Math.max(dx * dx + dy * dy, 1),
            r = Math.sqrt(r2);
          let ax = (-G * m * dx) / (r2 * r), // b's acceleration as seen from a
            ay = (-G * m * dy) / (r2 * r);
          if (this.o.gr) {
            const eta = (a.m * b.m) / (m * m),
              vx = b.vx - a.vx,
              vy = b.vy - a.vy;
            if (eta < 1e-5) {
              // the lighter one is as good as a test body: exact
              const s = a.m > b.m ? 1 : -1;
              o[0] = o[1] = 0;
              this.pull({ m, soft: null }, s * dx, s * dy, s * vx, s * vy, o);
              ax = s * o[0];
              ay = s * o[1];
            } else {
              /*
               * The sheet's distances are Schwarzschild's, as for light companions: a ring of radius
               * r is 2πr round. The formula below is in harmonic ones, r_h = r − GM/c². So place and
               * speed are turned into those, and the pull back: the angle and ṙ are the same in both.
               */
              const nx = dx / r,
                ny = dy / r,
                rh = Math.max(r - (G * m) / C2, 1e-3 * r),
                gm = (G * m) / rh,
                rd = vx * nx + vy * ny,
                turn = (vy * nx - vx * ny) / r, // the angle's rate
                vt = turn * rh,
                v2 = rd * rd + vt * vt,
                g = Math.min(gm / C2, 1 - 1e-6),
                // Kidder, Will and Wiseman: Schwarzschild's exact pull (harmonic
                // coordinates) plus the first-order terms of two comparable masses
                A =
                  gm * (-(4 + 3 * g + g * g) / (1 + g) ** 3 - 2 * eta) +
                  (1 + 3 * eta) * v2 -
                  ((g * (2 - g)) / (1 - g * g) + 1.5 * eta) * rd * rd,
                B = (2 * eta - (4 - 2 * g) / (1 - g * g)) * rd,
                k1 = -gm / rh / C2,
                // the push back from the waves they send out
                k2 = ((8 / 5) * eta * gm * gm) / rh / (C2 * C2 * C),
                P = rd * (3 * v2 + (17 / 3) * gm),
                Q = -(v2 + 3 * gm);
              // along the line and across it, first there and then here
              const an = -gm / rh + k1 * (A + B * rd) + k2 * (P + Q * rd),
                at = (k1 * B + k2 * Q) * vt,
                spin = (at - 2 * rd * turn) / rh, // the angle's second rate
                arS = an + (rh - r) * turn * turn,
                atS = r * spin + 2 * rd * turn;
              ax = arS * nx - atS * ny;
              ay = arS * ny + atS * nx;
              this.gwP +=
                ((8 / 15) *
                  eta *
                  eta *
                  m *
                  gm ** 3 *
                  (12 * v2 - 11 * rd * rd)) /
                rh /
                (C2 * C2 * C);
            }
          }
          b.ax += (a.m / m) * ax;
          b.ay += (a.m / m) * ay;
          a.ax -= (b.m / m) * ax;
          a.ay -= (b.m / m) * ay;
        }
      }
      for (const p of this.b)
        if (p.test) {
          o[0] = o[1] = 0;
          for (const b of M)
            this.pull(b, p.x - b.x, p.y - b.y, p.vx - b.vx, p.vy - b.vy, o);
          p.ax += o[0];
          p.ay += o[1];
        }
      this.engines();
    },
    /** what a spacecraft's engine adds, along the way it goes round what holds it */
    engines() {
      for (const p of this.b)
        if (p.thrust) {
          const A = this.attractor(p.x, p.y),
            rvx = p.vx - (A?.vx ?? 0),
            rvy = p.vy - (A?.vy ?? 0),
            v = Math.hypot(rvx, rvy) || 1;
          p.ax += (p.thrust * rvx) / v; // prograde
          p.ay += (p.thrust * rvy) / v;
        }
    },
    /** how fast a body's own clock runs, next to one far away */
    /** what starlight makes of a body: taken in over its shadow, let out all round, through its air */
    warmth(p) {
      const S = this.lightAt(p.name);
      if (!(S > 0)) return null;
      const known = {
          Earth: [0.306, 0.853],
          Moon: [0.11, 0],
          Mars: [0.25, 0.02],
          Venus: [0.77, 148],
          Titan: [0.265, 0.8],
          Mercury: [0.088, 0],
        }[p.name],
        [A, tau] = known ?? [0.3, 0];
      return {
        S,
        known: !!known,
        T: (((S * (1 - A)) / (4 * 5.670374419e-8)) * (1 + 0.75 * tau)) ** 0.25,
      };
    },
    /** W/m² on a body from every star whose surface is known, less what stands before it */
    lightAt(name) {
      const p = this.b.find((q) => q.name === name);
      if (!p || !this.b.some((q) => HOT[q.k] && q !== p)) return null;
      let sum = 0;
      for (const s of this.b) {
        const Ts = HOT[s.k];
        if (!Ts || s === p) continue;
        const dx = s.x - p.x,
          dy = s.y - p.y,
          d = Math.hypot(dx, dy),
          rs = s.R / d;
        let open = 1;
        for (const o of this.b) {
          if (o === s || o === p) continue;
          const u = o.x - p.x,
            v = o.y - p.y,
            l = Math.hypot(u, v);
          if (l >= d || u * dx + v * dy <= 0) continue;
          open -= covered(
            rs,
            o.R / l,
            Math.asin(Math.min(1, Math.abs(u * dy - v * dx) / (l * d)))
          );
        }
        sum += 5.670374419e-8 * Ts ** 4 * rs * rs * Math.max(0, open);
      }
      return sum;
    },
    clockRate(p) {
      let phi = 0,
        A = null,
        best = 0;
      for (const b of this.massive()) {
        if (b === p) continue;
        const r = Math.max(1, Math.hypot(b.x - p.x, b.y - p.y)),
          u = b.soft ? G * b.m * SOFT[b.soft].u(r, b.a) : (G * b.m) / r;
        phi += u;
        if (u > best) [best, A] = [u, b];
      }
      if (!A) return 1;
      const dx = p.x - A.x,
        dy = p.y - A.y,
        r = Math.hypot(dx, dy) || 1,
        vx = p.vx - A.vx,
        vy = p.vy - A.vy,
        vr = (vx * dx + vy * dy) / r,
        f = Math.max(1e-9, 1 - (2 * phi) / C2);
      return Math.sqrt(
        Math.max(
          0,
          f - (vr * vr) / (f * C2) - (vx * vx + vy * vy - vr * vr) / C2
        )
      );
    },
    hstep(M) {
      // the step size: a small fraction of the shortest two-body free-fall time
      let h = Infinity;
      for (let i = 0; i < M.length; i++)
        for (let j = i + 1; j < M.length; j++) {
          const a = M[i],
            b = M[j],
            r = Math.hypot(a.x - b.x, a.y - b.y),
            v = Math.hypot(a.vx - b.vx, a.vy - b.vy);
          if (a.soft || b.soft) {
            const w = Math.max(r, a.soft ? a.a : 0, b.soft ? b.a : 0);
            h = Math.min(h, 0.02 * Math.sqrt(w ** 3 / (G * (a.m + b.m))));
            continue;
          }
          h = Math.min(
            h,
            0.01 * Math.sqrt((r * r * r) / (G * (a.m + b.m))),
            (0.05 * r) / (v + 1e-30)
          );
        }
      for (const p of M) if (p.grow) h = Math.min(h, (0.05 * p.a) / p.grow);
      for (const p of this.b)
        if (p.test && M.length) {
          const A = this.attractor(p.x, p.y, null, M);
          if (A) {
            const r = Math.hypot(p.x - A.x, p.y - A.y);
            // near a horizon things change over r/c
            if (this.o.gr && r < 60 * BH_RS(A.m))
              h = Math.min(h, (0.04 * r) / C);
            // not all of a soft body's mass lies within r. If all of it would not make the step
            // shorter, there is no need to work out how much does
            const k = (4e-4 * r * r * r) / (G * A.m);
            if (k < h * h) {
              const q = this.within(A, r);
              h = Math.min(h, Math.sqrt(k / (q + 1e-30)));
            }
          }
        }
      return h;
    },
    step(dt) {
      if (!this.b.length && !this.g) return;
      if (this.g) return this.stepRubble(dt);
      for (const p of this.b) this.belowLight(p); // thrown by hand, it may ask for more
      this.contacts(); // something just placed on top of a body merges with it before any force is taken
      if (this.g) return;
      let left = dt * this.o.warp * 86400,
        n = 0;
      const w1 = 1 / (2 - 2 ** (1 / 3)),
        w0 = 1 - 2 * w1;
      const all = left,
        t0 = performance.now();
      while (left > 0) {
        this.fate();
        const M = this.massive();
        const h = Math.min(left, this.hstep(M));
        for (const p of this.b) p.r0 = this.rdot(p);
        if (this.o.gr) this.rk4(M, h);
        else
          // fourth-order Yoshida: three kick-drift-kick steps of w1, w0, w1
          for (const w of [w1, w0, w1]) {
            this.acc(M);
            for (const p of this.b) {
              p.vx += (p.ax * w * h) / 2;
              p.vy += (p.ay * w * h) / 2;
              p.x += p.vx * w * h;
              p.y += p.vy * w * h;
            }
            this.acc(M);
            for (const p of this.b) {
              p.vx += (p.ax * w * h) / 2;
              p.vy += (p.ay * w * h) / 2;
            }
          }
        for (const p of this.b) {
          if (p.thrust) p.dv += p.thrust * h;
          if (p.k === "dust") continue;
          p.tau = (p.tau ?? 0) + h * this.clockRate(p);
          p.age = (p.age ?? 0) + h;
          this.periapsis(p, h);
        }
        for (const d of this.disks) this.stepDisk(d, h);
        this.spread(h);
        left -= h;
        this.t += h;
        for (const p of this.b) this.belowLight(p);
        if (this.plunges.length) {
          for (const d of this.plunges) this.fallIn(d, h);
          this.plunges = this.plunges.filter((d) => !d.off);
          this.settle();
        }
        this.contacts();
        if (this.g) break;
        // past 14 ms of work the clock slows for this frame rather than the page stuttering
        if (
          ++n % (this.b.length > 60 ? 1 : 8) === 0 &&
          performance.now() - t0 > (SB.slice ?? 14)
        )
          break;
      }
      // a collision hands the rest of the frame to the rubble, which is not lateness
      if (all > 0) SB.kept(this, this.g ? 1 : 1 - left / all);
      if (this.o.trails)
        for (const p of this.b) {
          if (p.test && p.k === "dust") continue;
          p.trail.push(
            this.plunges.some((d) => d.pair.includes(p))
              ? [p.x, p.y, true] // led, not solved
              : [p.x, p.y]
          );
          if (p.trail.length > 600) p.trail.shift();
        }
    },
    /**
     * The last plunge of two holes. No closed law moves them here, and the series above would throw
     * them apart. So they are led: about their centre of mass, the turning going from the last stable
     * orbit's rate to that of the new hole's ringing, in some 60 GM/c³. This is a picture of the
     * plunge; its energy and the hole that is left come from full solutions (merge).
     */
    fallIn(d, h) {
      const [a, b] = d.pair;
      // one of the two is gone
      if (!this.led(d)) return (d.off = true);
      const m = a.m + b.m,
        unit = (G * m) / (C2 * C), // the time light takes past half a horizon
        end = 0.97 * (a.R + b.R);
      const u0 = Math.min(1, d.t / (60 * unit));
      d.t += h;
      const u = Math.min(1, d.t / (60 * unit)),
        last = (Math.sign(d.rate) * 0.27) / unit,
        w = d.rate + (last - d.rate) * u * u,
        r = end + (d.r - end) * (1 - u * u),
        rate = u < 1 ? (-2 * (d.r - end) * u) / (60 * unit) : 0; // dr/dt of the same path
      // the rate summed exactly, so that long steps turn them as far as short ones: u² until u = 1, then 1
      d.angle +=
        d.rate * h +
        (last - d.rate) *
          ((60 * unit * (u ** 3 - u0 ** 3)) / 3 + h - 60 * unit * (u - u0));
      // their centre of mass goes on as it went
      const [U, V] = d.go,
        X = (d.mid[0] += U * h),
        Y = (d.mid[1] += V * h),
        [x, y] = [r * Math.cos(d.angle), r * Math.sin(d.angle)];
      for (const [p, k] of [
        [a, -b.m / m],
        [b, a.m / m],
      ])
        Object.assign(p, {
          x: X + k * x,
          y: Y + k * y,
          vx: U + k * ((rate * x) / r - w * y),
          vy: V + k * ((rate * y) / r + w * x),
        });
    },
    /** when no pair is on its last way in any more, the books are open again */
    settle() {
      if (!this.held || this.plunges.length) return;
      const gone = this.held.E - this.energy();
      this.gw = this.held.gw;
      this.heat += gone;
      this.inside += gone;
      this.held = null;
    },
    /** are the two holes that a plunge began with still there? */
    led({ pair: [a, b] }) {
      return this.b.includes(a) && this.b.includes(b);
    },
    /** no body outruns light, whatever a throw or a coarse step says */
    belowLight(p) {
      const v2 = p.vx * p.vx + p.vy * p.vy;
      if (v2 < C2) return;
      if (!isFinite(v2 + p.x + p.y) && p.X !== undefined)
        // the step made no sense, inside a horizon say: take it back
        return Object.assign(p, { x: p.X, y: p.Y, vx: 0, vy: 0 });
      const k = (0.999 * C) / Math.sqrt(v2);
      p.vx *= k;
      p.vy *= k;
    },
    /** Runge and Kutta's fourth-order step: the forces depend on speed here */
    rk4(M, h) {
      const B = this.b;
      for (const p of B)
        Object.assign(p, {
          X: p.x,
          Y: p.y,
          U: p.vx,
          V: p.vy,
          sx: 0,
          sy: 0,
          su: 0,
          sv: 0,
        });
      let W = 0;
      for (const [w, next] of [
        [1, 0.5],
        [2, 0.5],
        [2, 1],
        [1, 0],
      ]) {
        this.acc(M);
        W += w * this.gwP;
        for (const p of B) {
          p.sx += w * p.vx;
          p.sy += w * p.vy;
          p.su += w * p.ax;
          p.sv += w * p.ay;
          if (next) {
            p.x = p.X + next * h * p.vx;
            p.y = p.Y + next * h * p.vy;
            p.vx = p.U + next * h * p.ax;
            p.vy = p.V + next * h * p.ay;
          }
        }
      }
      for (const p of B) {
        p.x = p.X + (h / 6) * p.sx;
        p.y = p.Y + (h / 6) * p.sy;
        p.vx = p.U + (h / 6) * p.su;
        p.vy = p.V + (h / 6) * p.sv;
      }
      this.gw += (W * h) / 6;
    },
    rdot(p) {
      if (p.k === "dust" || p.soft) return 0;
      const A = (p.A = this.attractor(p.x, p.y, p));
      return A ? (p.x - A.x) * (p.vx - A.vx) + (p.y - A.y) * (p.vy - A.vy) : 0;
    },
    /** how far the closest point has turned from one orbit to the next */
    periapsis(p, h) {
      const A = p.A;
      if (!A || !(p.r0 < 0)) return;
      const x = p.x - A.x,
        y = p.y - A.y,
        vx = p.vx - A.vx,
        vy = p.vy - A.vy,
        now = x * vx + y * vy;
      if (now < 0) return;
      const mu = G * (A.m + (p.test ? 0 : p.m)),
        r = Math.hypot(x, y),
        L = x * vy - y * vx,
        part = now / (now - p.r0);
      let ang;
      if (mu / (r * C2) < 1e-5)
        // weak field: the Laplace–Runge–Lenz vector points at it
        ang = Math.atan2(-vx * L - (mu * y) / r, vy * L - (mu * x) / r);
      else ang = Math.atan2(y, x) - (part * h * L) / (r * r);
      if (p.peri !== undefined && p.periA === A) {
        let d = ang - p.peri;
        d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
        if (L < 0) d = -d;
        if (mu / (r * C2) > 1e-3 && d < 0) d += 2 * Math.PI;
        p.turn = d;
        p.turns = (p.turns ?? 0) + 1;
        p.turnSum = (p.turnSum ?? 0) + d;
      }
      p.peri = ang;
      p.periA = A;
    },
    // -------------------------------------------------- gas that spirals in
    addDisk(A, r) {
      const inner = isBH(A) ? 1.5 * A.R * 2 : A.R * 1.05,
        d = {
          k: "disk",
          name: "Accretion disc",
          A,
          out: Math.max(r, 2 * inner),
          in: inner,
          rate: 0.1, // of Eddington's limit
          alpha: 0.1,
          thick: 0.1,
          gas: [],
        };
      for (let i = 0; i < 500; i++) d.gas.push(this.parcel(d, Math.random()));
      this.disks.push(d);
      return d;
    },
    parcel(d, u) {
      // steady inflow at dr/dt ∝ r^−½ leaves as many parcels at r as r^½ dr
      const r = (d.in ** 1.5 + u * (d.out ** 1.5 - d.in ** 1.5)) ** (2 / 3);
      return [r, Math.random() * 2 * Math.PI];
    },
    stepDisk(d, h) {
      if (!this.b.includes(d.A)) {
        const near = this.attractor(d.A.x, d.A.y);
        if (!near) return;
        d.A = near;
      }
      const mu = G * d.A.m;
      for (const g of d.gas) {
        const om = Math.sqrt(mu / g[0] ** 3);
        g[1] += om * h;
        // Shakura and Sunyaev: viscosity α c_s H makes it drift in
        const drift = 1.5 * d.alpha * d.thick ** 2 * Math.sqrt(mu) * h;
        g[0] = Math.max(0, g[0] ** 1.5 - 1.5 * drift) ** (2 / 3);
        if (g[0] < d.in) Object.assign(g, this.parcel(d, 1));
      }
    },
    diskNumbers(d) {
      const M = d.A.m,
        edd = (4 * Math.PI * G * M * 1.67262e-27 * C) / 6.6524587e-29,
        eff = isBH(d.A) ? 1 - Math.sqrt(8 / 9) : (G * M) / (2 * d.in * C2),
        L = d.rate * edd,
        flow = L / (eff * C2),
        T = (r) =>
          (((3 * G * M * flow) / (8 * Math.PI * 5.670374419e-8 * r ** 3)) *
            Math.max(0, 1 - Math.sqrt(d.in / r))) **
          0.25;
      return { edd, eff, L, flow, T };
    },
    // -------------------------------------------------- light
    /** one ray, by the same geodesic as everything else; null if a hole keeps it */
    trace(x, y, ang, M) {
      const pts = [[x, y]],
        o = [0, 0],
        far = 1.2 * this.view;
      // light's speed here, by the coordinates of someone far away
      let vx = Math.cos(ang),
        vy = Math.sin(ang),
        k = 1 / C2;
      for (const b of M) {
        if (b.soft || !this.o.gr) continue;
        const dx = x - b.x,
          dy = y - b.y,
          r = Math.hypot(dx, dy),
          f = Math.max(1e-6, 1 - BH_RS(b.m) / r),
          c = (vx * dx + vy * dy) / r;
        k += ((c * c) / (f * f) + (1 - c * c) / f - 1) / C2;
      }
      const v0 = 1 / Math.sqrt(k);
      vx *= v0;
      vy *= v0;
      const a0 = Math.atan2(vy, vx);
      let turned = 0,
        last = a0;
      const A = (X, Y, U, V) => {
        o[0] = o[1] = 0;
        if (this.o.gr)
          for (const b of M) this.pull(b, X - b.x, Y - b.y, U, V, o);
        return [o[0], o[1]];
      };
      for (let n = 0; n < 1500; n++) {
        let near = this.view / 25;
        for (const b of M) {
          const r = Math.hypot(x - b.x, y - b.y);
          near = Math.min(near, 0.06 * Math.max(r, b.soft ? b.a : 0));
          if (!b.soft && r < (isBH(b) ? 1.02 * b.R : b.R))
            return { pts, turned, hit: b };
        }
        const h = near / C,
          [a1, b1] = A(x, y, vx, vy),
          [a2, b2] = A(
            x + (h / 2) * vx,
            y + (h / 2) * vy,
            vx + (h / 2) * a1,
            vy + (h / 2) * b1
          ),
          [a3, b3] = A(
            x + (h / 2) * vx + ((h * h) / 4) * a1,
            y + (h / 2) * vy + ((h * h) / 4) * b1,
            vx + (h / 2) * a2,
            vy + (h / 2) * b2
          ),
          [a4, b4] = A(
            x + h * vx + ((h * h) / 2) * a2,
            y + h * vy + ((h * h) / 2) * b2,
            vx + h * a3,
            vy + h * b3
          );
        x += h * vx + ((h * h) / 6) * (a1 + a2 + a3);
        y += h * vy + ((h * h) / 6) * (b1 + b2 + b3);
        vx += (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
        vy += (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
        const a = Math.atan2(vy, vx);
        turned +=
          a - last - 2 * Math.PI * Math.round((a - last) / (2 * Math.PI));
        last = a;
        pts.push([x, y]);
        if (Math.abs(x) > far || Math.abs(y) > far) break;
      }
      return { pts, turned, hit: null };
    },
    // -------------------------------------------------- rubble
    /** two bodies become grains: each keeps its mass, place, size and speed */
    shatter(list) {
      const tot = list.reduce((s, p) => s + p.m, 0),
        old = this.g,
        // one size of grain for all, so that light and heavy pieces mix fairly
        n0 = old ? 0 : 420,
        grains = [];
      for (const p of list) {
        const n = Math.max(24, Math.round((old ? 420 : n0) * (p.m / tot))),
          d = p.R * Math.sqrt((2 * Math.PI) / (Math.sqrt(3) * n)),
          spots = [];
        const w = Math.ceil(p.R / d) + 2;
        for (let j = -w; j <= w; j++)
          for (let i = -w; i <= w; i++)
            spots.push([d * (i + (j & 1) / 2), (d * j * Math.sqrt(3)) / 2]);
        spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
        const use = spots.slice(0, n),
          cx = use.reduce((s, q) => s + q[0], 0) / n,
          cy = use.reduce((s, q) => s + q[1], 0) / n,
          col = T[p.k]?.col[1] ?? "#4a5568";
        for (const [x, y] of use)
          grains.push({
            x: p.x + x - cx,
            y: p.y + y - cy,
            vx: p.vx,
            vy: p.vy,
            m: p.m / n,
            R: d / 2,
            // stiff enough that the middle of such a body gives by a tenth
            w2: ((n * G * p.m) / p.R ** 3) * 1.6,
            col,
          });
      }
      const n = grains.length + (old?.n ?? 0),
        g = { n, col: [...(old?.col ?? []), ...grains.map((q) => q.col)] };
      for (const k of ["x", "y", "vx", "vy", "m", "R", "w2"]) {
        g[k] = new Float64Array(n);
        if (old) g[k].set(old[k].subarray(0, old.n));
        grains.forEach((q, i) => (g[k][(old?.n ?? 0) + i] = q[k]));
      }
      g.ax = new Float64Array(n);
      g.ay = new Float64Array(n);
      g.loss = 0;
      this.g = g;
      this.b = this.b.filter((p) => !list.includes(p));
    },
    /** gravity between all grains, and the push where two touch */
    rubbleForces(damp) {
      const { n, x, y, vx, vy, m, R, w2, ax, ay } = this.g;
      ax.fill(0);
      ay.fill(0);
      let P = 0,
        U = 0;
      for (let i = 0; i < n; i++) {
        const xi = x[i],
          yi = y[i],
          mi = m[i];
        let sx = 0,
          sy = 0;
        for (let j = i + 1; j < n; j++) {
          const dx = x[j] - xi,
            dy = y[j] - yi,
            r2 = dx * dx + dy * dy,
            D = R[i] + R[j];
          let f;
          if (r2 >= D * D) {
            const r = Math.sqrt(r2);
            f = G / (r2 * r);
            U -= (G * mi * m[j]) / r;
          } else {
            // overlapping: gravity as inside a ball, and a spring with friction
            const r = Math.max(Math.sqrt(r2), 1e-3 * D),
              mu = (mi * m[j]) / (mi + m[j]),
              k = mu * Math.max(w2[i], w2[j]),
              gap = D - r;
            f = G / (D * D * D);
            U +=
              0.5 * k * gap * gap -
              (G * mi * m[j] * (3 * D * D - r2)) / (2 * D ** 3);
            const ux = vx[j] - vx[i],
              uy = vy[j] - vy[i],
              vn = (ux * dx + uy * dy) / r,
              c = damp * 2 * 0.35 * Math.sqrt(k * mu),
              F = k * gap - c * vn,
              // sliding rubs too, half as hard
              tx = ux - (vn * dx) / r,
              ty = uy - (vn * dy) / r,
              q = 0.5 * c;
            P += c * vn * vn + q * (tx * tx + ty * ty);
            const fx = (F * dx) / r - q * tx,
              fy = (F * dy) / r - q * ty;
            sx -= fx / mi;
            sy -= fy / mi;
            ax[j] += fx / m[j];
            ay[j] += fy / m[j];
          }
          sx += f * m[j] * dx;
          sy += f * m[j] * dy;
          ax[j] -= f * mi * dx;
          ay[j] -= f * mi * dy;
        }
        ax[i] += sx;
        ay[i] += sy;
      }
      // the bodies that are still whole
      const M = this.massive();
      for (const b of this.b) {
        const { x: bx, y: by, m: bm, soft } = b;
        let qx = 0,
          qy = 0;
        // a test body only feels the grains: they do not feel it
        if (b.test && !soft)
          for (let i = 0; i < n; i++) {
            const dx = bx - x[i],
              dy = by - y[i],
              r2 = Math.max(1, dx * dx + dy * dy),
              k = (G * m[i]) / (r2 * Math.sqrt(r2));
            qx -= k * dx;
            qy -= k * dy;
          }
        else
          for (let i = 0; i < n; i++) {
            const dx = bx - x[i],
              dy = by - y[i],
              r = Math.max(1, Math.sqrt(dx * dx + dy * dy)),
              k = (soft ? G * this.within(b, r) : G) / (r * r * r);
            ax[i] += k * bm * dx;
            ay[i] += k * bm * dy;
            qx -= k * m[i] * dx;
            qy -= k * m[i] * dy;
            if (!b.test) U -= (G * bm * m[i]) / r;
          }
        for (const a of M) {
          if (a === b) continue;
          const dx = a.x - bx,
            dy = a.y - by,
            r = Math.max(1, Math.sqrt(dx * dx + dy * dy)),
            k = (G * a.m * (a.soft ? this.within(a, r) : 1)) / (r * r * r);
          qx += k * dx;
          qy += k * dy;
        }
        b.ax = qx;
        b.ay = qy;
      }
      this.engines();
      this.g.P = P;
      this.g.U = U;
    },
    rubbleEnergy() {
      const g = this.g;
      this.rubbleForces(1);
      let K = 0;
      for (let i = 0; i < g.n; i++)
        K += 0.5 * g.m[i] * (g.vx[i] ** 2 + g.vy[i] ** 2);
      return K + g.U;
    },
    stepRubble(dt) {
      const g = this.g,
        t0 = performance.now();
      let left = dt * this.o.warp * 86400,
        h = Infinity;
      for (let i = 0; i < g.n; i++) h = Math.min(h, 0.12 / Math.sqrt(g.w2[i]));
      const all = left;
      // the last step ended with the forces this one begins with, unless something was moved
      const mark = () => {
        let q = this.b.length;
        for (const b of this.b) q += b.x * 1.7 + b.y * 0.3 + b.m;
        for (let i = 0; i < g.n; i++) q += g.x[i] * 1.7 + g.y[i] * 0.3;
        return q;
      };
      if (g.mark !== mark()) this.rubbleForces(1);
      while (left > 0) {
        const s = Math.min(h, left),
          P0 = g.P;
        for (let i = 0; i < g.n; i++) {
          g.vx[i] += (g.ax[i] * s) / 2;
          g.vy[i] += (g.ay[i] * s) / 2;
          g.x[i] += g.vx[i] * s;
          g.y[i] += g.vy[i] * s;
        }
        for (const b of this.b) {
          b.vx += (b.ax * s) / 2;
          b.vy += (b.ay * s) / 2;
          b.x += b.vx * s;
          b.y += b.vy * s;
        }
        this.rubbleForces(1);
        for (let i = 0; i < g.n; i++) {
          g.vx[i] += (g.ax[i] * s) / 2;
          g.vy[i] += (g.ay[i] * s) / 2;
        }
        for (const b of this.b) {
          b.vx += (b.ax * s) / 2;
          b.vy += (b.ay * s) / 2;
          if (b.thrust) b.dv += b.thrust * s;
        }
        this.heat += ((P0 + g.P) * s) / 2;
        left -= s;
        this.t += s;
        if (performance.now() - t0 > Math.min(7, SB.slice ?? 7)) break;
      }
      if (all > 0) SB.kept(this, 1 - left / all);
      g.mark = mark();
      this.sweep();
      if (this.o.trails)
        for (const b of this.b)
          if (b.k !== "dust") {
            b.trail.push([b.x, b.y]);
            if (b.trail.length > 600) b.trail.shift();
          }
    },
    /** a whole body that meets rubble: a planet breaks up too, a star swallows it */
    sweep() {
      const g = this.g;
      for (const b of [...this.b]) {
        if (b.soft) continue;
        const hit = [],
          { x, y, R } = g,
          { x: bx, y: by, R: bR } = b;
        for (let i = 0; i < g.n; i++)
          if ((x[i] - bx) ** 2 + (y[i] - by) ** 2 < (bR + R[i]) ** 2)
            hit.push(i);
        if (!hit.length) continue;
        if (b.test) {
          this.b = this.b.filter((q) => q !== b);
          continue;
        }
        const E1 = this.energy();
        if (["planet", "moon"].includes(T[b.k]?.kind) && g.n < 900) {
          this.shatter([b]);
          this.E0 += this.energy() - E1;
          return;
        }
        for (const i of hit) {
          const m = b.m + g.m[i];
          b.vx = (b.m * b.vx + g.m[i] * g.vx[i]) / m;
          b.vy = (b.m * b.vy + g.m[i] * g.vy[i]) / m;
          b.x = (b.m * b.x + g.m[i] * g.x[i]) / m;
          b.y = (b.m * b.y + g.m[i] * g.y[i]) / m;
          b.m = m;
          if (isBH(b)) b.R = BH_RS(m);
        }
        const gone = new Set(hit);
        for (const k of ["x", "y", "vx", "vy", "m", "R", "w2", "ax", "ay"])
          g[k] = g[k].filter((_, i) => !gone.has(i));
        g.col = g.col.filter((_, i) => !gone.has(i));
        g.n -= hit.length;
        if (!g.n) this.g = null;
        this.heat += E1 - this.energy();
        return;
      }
    },
    /** what holds together: groups of touching grains, heaviest first */
    clumps() {
      const g = this.g,
        up = Array.from({ length: g.n }, (_, i) => i),
        root = (i) => {
          while (up[i] !== i) i = up[i] = up[up[i]];
          return i;
        };
      for (let i = 0; i < g.n; i++)
        for (let j = i + 1; j < g.n; j++)
          if (
            (g.x[i] - g.x[j]) ** 2 + (g.y[i] - g.y[j]) ** 2 <
            (1.15 * (g.R[i] + g.R[j])) ** 2
          )
            up[root(i)] = root(j);
      const by = new Map();
      for (let i = 0; i < g.n; i++) {
        const k = root(i),
          q = by.get(k) ?? { n: 0, m: 0, x: 0, y: 0, vx: 0, vy: 0 };
        q.n++;
        q.m += g.m[i];
        for (const c of ["x", "y", "vx", "vy"]) q[c] += g.m[i] * g[c][i];
        by.set(k, q);
      }
      const out = [...by.values()].sort((a, b) => b.m - a.m);
      for (const q of out) for (const c of ["x", "y", "vx", "vy"]) q[c] /= q.m;
      const A = out[0];
      for (const q of out.slice(1)) {
        const dx = q.x - A.x,
          dy = q.y - A.y,
          vx = q.vx - A.vx,
          vy = q.vy - A.vy,
          mu = G * (A.m + q.m),
          r = Math.hypot(dx, dy),
          E = (vx * vx + vy * vy) / 2 - mu / r,
          L = dx * vy - dy * vx,
          e = Math.sqrt(Math.max(0, 1 + (2 * E * L * L) / (mu * mu)));
        q.free = E >= 0;
        q.low = (L * L) / mu / (1 + e); // its closest approach
      }
      return out;
    },
    contacts() {
      // one meal can bring the next within reach
      while (this.meet() && !this.g);
    },
    /** what touches now; true when two bodies became one */
    meet() {
      let ate = false;
      const M = this.massive();
      // test particles that hit a body are absorbed
      if (M.length)
        this.b = this.b.filter(
          (p) =>
            !p.test ||
            !M.some(
              (b) =>
                Math.hypot(p.x - b.x, p.y - b.y) <
                Math.max(isBH(b) ? 1.05 * b.R : b.R, 1)
            )
        );
      for (let i = 0; i < M.length; i++)
        for (let j = i + 1; j < M.length; j++) {
          const a = M[i],
            b = M[j];
          if (!this.b.includes(a) || !this.b.includes(b)) continue;
          if (a.soft || b.soft) continue;
          const r = Math.hypot(a.x - b.x, a.y - b.y),
            solid = (p) =>
              ["planet", "moon"].includes(T[p.k]?.kind) && p.m > 1e18;
          if (
            this.o.merge &&
            this.o.rubble &&
            r < a.R + b.R &&
            solid(a) &&
            solid(b) &&
            Math.min(a.m, b.m) > Math.max(a.m, b.m) / 60
          ) {
            const E =
              (0.5 * a.m * b.m * ((a.vx - b.vx) ** 2 + (a.vy - b.vy) ** 2)) /
              (a.m + b.m);
            this.shatter([a, b]);
            this.note = `${b.name} hit ${a.name} with ${SB.si(E, "J")}: both are rubble now, held by their own gravity`;
            this.heat = this.inside = 0;
            this.E0 = this.energy();
            this.hitAt = this.t;
            return;
          }
          if (this.o.gr && this.o.merge && isBH(a) && isBH(b)) {
            // inside the last stable orbit, 6GM/c², the series in v/c that moves them says nothing
            // about energy any more: the count waits here until they are one
            const near = r < 3 * (a.R + b.R);
            if (
              near &&
              !this.plunges.some(
                (d) => d.pair.includes(a) || d.pair.includes(b)
              )
            ) {
              const mu = (a.m * b.m) / (a.m + b.m),
                mean = (k) => (a.m * a[k] + b.m * b[k]) / (a.m + b.m),
                x = b.x - a.x,
                y = b.y - a.y,
                u = b.vx - a.vx,
                v = b.vy - a.vy;
              this.held ??= { E: this.energy(), gw: this.gw };
              this.plunges.push({
                pair: [a, b], // these two and no others, however close another comes
                mid: ["x", "y"].map(mean),
                go: ["vx", "vy"].map(mean),
                orbit: Math.min(
                  0,
                  0.5 * mu * (u * u + v * v) - (G * a.m * b.m) / r
                ),
                t: 0,
                r,
                angle: Math.atan2(y, x),
                rate: (x * v - y * u) / (r * r),
              });
            }
          }
          if (this.o.merge && r < a.R + b.R) {
            this.merge(a, b);
            ate = true;
          } else if (this.o.roche) {
            const [s, B] = a.m < b.m ? [a, b] : [b, a];
            if (
              s.split &&
              !isBH(s) &&
              T[s.k]?.kind !== "compact" &&
              // near a star of its own size a body is a partner, but a hole or a dead star is small
              // enough to come close to and tear at any size
              s.m < B.m / (isBH(B) || T[B.k]?.kind === "compact" ? 1 : 30) &&
              s.m > 1e18 &&
              r < 2.44 * s.R * Math.cbrt(B.m / s.m)
            )
              this.tear(s);
          }
        }
      return ate;
    },
    // -------------------------------------------------- explosions
    /** stars that can no longer hold themselves up */
    fate() {
      for (const p of [...this.b]) {
        if (p.boom <= this.t) {
          delete p.boom;
          this.collapse(p);
        } else if (isWD(p) && p.m >= M_CH) this.ignite(p);
        else if (isNS(p) && p.m > M_NS) {
          const E1 = this.energy();
          Object.assign(p, { k: "bh", name: "Black hole", R: BH_RS(p.m) });
          this.heat += E1 - this.energy();
          this.note = `more than neutrons can hold up: ${SB.si(p.m / MS, "M☉")} falls into a black hole`;
        }
      }
    },
    /** p comes apart: m of it flies out with the energy E, and rest stays */
    explode(p, m, E, rest) {
      const E1 = this.energy();
      this.b = this.b.filter((q) => q !== p);
      if (rest) this.b.push({ ...p, trail: [], ...rest });
      const g = this.addSoft("ejecta", m, p.R, p.x, p.y);
      // each layer coasts: speed in step with its distance, so ½∫v² dm = (3/10) m v²
      Object.assign(g, {
        vx: p.vx,
        vy: p.vy,
        grow: Math.min(0.9 * C, Math.sqrt((10 * E) / (3 * m))),
        a0: p.R,
        E,
        born: this.t,
      });
      if (this.sel === p) this.sel = g;
      this.heat += E1 - this.energy();
      return g;
    },
    /** a white dwarf past the limit: its carbon and oxygen burn through in about a second */
    ignite(p) {
      // half to nickel, a third to silicon and its neighbours, less what bound it together
      const burnt = (p.m / MS) * (0.5 * 1.56e44 + 0.35 * 1.24e44),
        E = Math.max(2e43, burnt - 5e43);
      const g = this.explode(p, p.m, E);
      this.note = `type Ia supernova: ${SB.si(p.m / MS, "M☉")} of carbon and oxygen burn, nothing is left, the gas leaves at ${SB.si(g.grow, "m/s")}`;
    },
    /** the iron core of a heavy star falls in */
    collapse(p) {
      if (p.m >= 25 * MS) {
        const E1 = this.energy();
        Object.assign(p, { k: "bh", name: "Black hole", R: BH_RS(p.m) });
        this.heat += E1 - this.energy();
        this.note = `the core falls in and the rest follows: a black hole, and hardly any explosion`;
        return;
      }
      const m = 1.4 * MS,
        g = this.explode(p, p.m - m, 1.2e44, {
          k: "ns",
          name: "Neutron star",
          m,
          R: 1.2e4,
        });
      this.note = `supernova: ${SB.si(g.m / MS, "M☉")} leave at ${SB.si(g.grow, "m/s")}; ${SB.si((0.6 * G * m * m) / 1.2e4, "J")} went out as neutrinos, 200 times more`;
    },
    /** thrown-out gas gets wider, and its wind meets what is in the way */
    spread(h) {
      if (!this.b.some((p) => p.grow)) return;
      const E1 = this.energy();
      let far = 0;
      for (const p of this.b) far = Math.max(far, Math.hypot(p.x, p.y));
      for (const g of this.b.filter((p) => p.grow)) {
        g.a += g.grow * h;
        const rho = (3 * g.m) / (4 * Math.PI * g.a ** 3);
        for (const p of [...this.b]) {
          if (p.soft || p.test || !(p.R > 0)) continue;
          const dx = p.x - g.x,
            dy = p.y - g.y,
            r = Math.hypot(dx, dy);
          if (r > g.a || r < g.a0) continue;
          const wx = g.vx + (g.grow * dx) / g.a - p.vx,
            wy = g.vy + (g.grow * dy) / g.a - p.vy,
            w = Math.hypot(wx, wy),
            A = Math.PI * p.R * p.R,
            k = (rho * w * A * h) / p.m,
            f = k / (1 + k);
          p.vx += wx * f;
          p.vy += wy * f;
          if (!["planet", "moon", "small"].includes(T[p.k]?.kind)) continue;
          p.hot = (p.hot ?? 0) + 0.5 * rho * w ** 3 * A * h;
          const bound = (0.6 * G * p.m * p.m) / p.R;
          if (p.hot > bound) {
            this.b = this.b.filter((q) => q !== p);
            g.m += p.m;
            this.note = `${p.name} boils away: the gas brought it more energy than its own gravity holds, ${SB.si(bound, "J")}`;
          }
        }
        // so thin that what is left inside no longer feels it
        if (g.a > 30 * Math.max(far, this.view))
          this.b = this.b.filter((q) => q !== g);
      }
      this.heat += E1 - this.energy();
    },
    merge(a, b) {
      const E1 = this.share([a, b]),
        m = a.m + b.m,
        [big, small] = a.m >= b.m ? [a, b] : [b, a];
      const c = {
        ...big,
        trail: big.trail,
        m,
        x: (a.m * a.x + b.m * b.x) / m,
        y: (a.m * a.y + b.m * b.y) / m,
        vx: (a.m * a.vx + b.m * b.vx) / m,
        vy: (a.m * a.vy + b.m * b.vy) / m,
      };
      if (isBH(big) || isBH(small))
        Object.assign(c, {
          k: isBH(big) ? big.k : "bh",
          name: "Black hole",
          R: BH_RS(m),
        });
      else if (isWD(big)) c.R = R_WD(m);
      else if (!isNS(big)) c.R = big.R * Math.cbrt(m / big.m); // the bigger body's density
      c.split = a.split && b.split;
      this.b = this.b.filter((p) => p !== a && p !== b);
      this.b.push(c);
      if (this.sel === a || this.sel === b) this.sel = c;
      const fall = this.plunges.find(
        (d) => d.pair.includes(a) && d.pair.includes(b)
      );
      if (fall) {
        // the rest from full solutions of Einstein's equations: what two holes without spin send off
        // on their whole way in is a share of their mass that hangs on ν = m₁m₂/M² alone (Jiménez-
        // Forteza and others 2017; the first term is a small body's at the last stable orbit)
        const nu = (a.m * b.m) / (m * m),
          part =
            (1 - Math.sqrt(8) / 3) * nu +
            0.5635376058 * nu ** 2 -
            0.8661680065 * nu ** 3 +
            3.181941595 * nu ** 4;
        c.m = m * (1 - part);
        c.R = BH_RS(c.m);
        // some of it is gone already: what the orbit had lost by then. Waves never bring any back
        const rest = Math.max(0, part * m * C2 + fall.orbit);
        this.plunges = this.plunges.filter((d) => d !== fall);
        const all = this.held;
        all.gw += rest;
        all.E -= rest;
        this.settle();
        this.note = `two black holes are one: ${((part * m) / MS).toPrecision(3)} M☉ of their mass, ${(100 * part).toFixed(1)} %, went out as gravitational waves`;
        return;
      }
      // what they had against each other is heat; the pull between them is inside the one body now
      const gone = E1 - this.share([c]),
        hit = (0.5 * a.m * b.m * ((a.vx - b.vx) ** 2 + (a.vy - b.vy) ** 2)) / m;
      this.heat += gone;
      this.inside += gone - hit;
      this.note = `${small.name} hit ${big.name}: ${SB.si(hit, "J")} of impact energy`;
    },
    tear(s) {
      const E1 = this.share([s]),
        k = 12,
        rf = s.R / Math.cbrt(k),
        from = this.b.length - 1;
      this.b = this.b.filter((p) => p !== s);
      for (let i = 0; i < k; i++) {
        const a = (2 * Math.PI * i) / k;
        this.b.push({
          ...s,
          name: `${s.name} fragment`,
          m: s.m / k,
          R: rf,
          x: s.x + 1.8 * s.R * Math.cos(a),
          y: s.y + 1.8 * s.R * Math.sin(a),
          split: false,
          trail: [],
        });
      }
      // the pull that held it together is between the pieces now: that is no heat
      const gone = E1 - this.share(this.b.slice(from));
      this.heat += gone;
      this.inside += gone;
      this.note = `${s.name} crossed the Roche limit and broke into ${k} pieces`;
    },
    pick(x, y, s) {
      let best = null,
        bd = 14 / s;
      for (const p of this.b) {
        const d = Math.hypot(p.x - x, p.y - y) - Math.max(p.R, 0);
        if (d < bd && (!p.test || p.k === "craft")) [bd, best] = [d, p];
      }
      if (best) return best;
      for (const q of this.rays)
        if (Math.hypot(q.x - x, q.y - y) < 18 / s) return q;
      for (const d of this.disks)
        if (Math.hypot(d.A.x - x, d.A.y - y) < d.out) return d;
      return null;
    },
    move(p, x, y) {
      if (p.k === "disk") return;
      p.x = x;
      p.y = y;
      p.trail = [];
      this.E0 = this.energy() + this.heat;
    },
    remove(p) {
      this.b = this.b.filter((q) => q !== p);
      this.rays = this.rays.filter((q) => q !== p);
      this.disks = this.disks.filter((q) => q !== p && q.A !== p);
      this.E0 = this.energy() + this.heat;
    },
    /** how fast and which way: seen from what holds it, as orbits are written down */
    going(p) {
      let A = this.attractor(p.x, p.y, p);
      // a planet is not timed from its moon
      if (A && !p.test && A.m < p.m) A = null;
      const u = () => A?.vx ?? 0,
        w = () => A?.vy ?? 0,
        fast = () => Math.hypot(p.vx - u(), p.vy - w()),
        way = () =>
          fast() > 0 ? Math.atan2(p.vy - w(), p.vx - u()) : (p.aim ?? 0),
        go = (v, a) => {
          p.aim = a;
          p.vx = u() + v * Math.cos(a);
          p.vy = w() + v * Math.sin(a);
          this.belowLight(p);
          this.E0 = this.energy() + this.heat;
        };
      return [
        {
          label: A ? `speed, seen from ${A.name}` : "speed",
          min: 1,
          max: 2.9e8,
          log: true,
          get: () => Math.max(1, fast()),
          set: (v) => go(v, way()),
          f: (v) => SB.si(v, "m/s", 4),
        },
        {
          label: "direction (° from the right, turning left)",
          min: -180,
          max: 180,
          get: () => (way() * 180) / Math.PI,
          set: (v) => go(fast(), (v * Math.PI) / 180),
          f: (v) => `${v.toFixed(1)}°`,
        },
      ];
    },
    props(p) {
      if (p.k === "beam")
        return [
          {
            label: "direction (°)",
            min: -180,
            max: 180,
            get: () => (p.ang * 180) / Math.PI,
            set: (v) => (p.ang = (v * Math.PI) / 180),
            f: (v) => v.toFixed(0),
          },
          {
            label: "width of the beam",
            min: 1e3,
            max: 1e13,
            log: true,
            k: "w",
            f: (v) => SB.si(v, "m"),
          },
          { label: "rays", min: 1, max: 41, step: 1, k: "n", f: (v) => v },
        ];
      if (p.k === "disk")
        return [
          {
            label: "brightness, of the Eddington limit",
            min: 1e-6,
            max: 1,
            log: true,
            k: "rate",
            f: (v) => v.toPrecision(2),
          },
          {
            label: "viscosity α",
            min: 0.01,
            max: 0.5,
            k: "alpha",
            f: (v) => v.toFixed(2),
          },
          {
            label: "thickness $H/r$",
            min: 0.01,
            max: 0.3,
            k: "thick",
            f: (v) => v.toFixed(2),
          },
        ];
      if (p.soft === "ejecta") return [];
      if (p.soft)
        return [
          {
            label:
              p.soft === "halo"
                ? "mass inside ten scale radii"
                : "mass of the stars",
            min: 1e36,
            max: 1e44,
            log: true,
            get: () => p.m,
            set: (v) => {
              p.m = v;
              this.E0 = this.energy() + this.heat;
            },
            f: (v) => `${SB.si(v / MS, "M☉")}`,
          },
          {
            label: "scale radius",
            min: 1e18,
            max: 1e22,
            log: true,
            get: () => p.a,
            set: (v) => {
              p.a = v;
              this.E0 = this.energy() + this.heat;
            },
            f: len,
          },
        ];
      if (p.k === "craft")
        return [
          {
            label: "engine thrust (prograde, m/s²)",
            min: 0,
            max: 50,
            k: "thrust",
            get: () => p.thrust,
            set: (v) => (p.thrust = v),
            f: (v) => v.toFixed(2),
          },
          ...this.going(p),
          {
            label: "Put it on a circular orbit",
            button: () => this.circular(p, this.attractor(p.x, p.y, p)),
          },
        ];
      return [
        {
          label: "mass",
          min: 1e10,
          max: 1e40,
          log: true,
          get: () => p.m,
          set: (v) => {
            p.m = v;
            if (isBH(p)) p.R = BH_RS(v);
            if (isWD(p)) p.R = R_WD(v);
            this.E0 = this.energy() + this.heat;
          },
          f: (v) => SB.si(v, "kg"),
        },
        {
          label: "radius",
          min: 1,
          max: 1e10,
          log: true,
          get: () => p.R,
          set: (v) => {
            if (!isBH(p)) p.R = v;
          },
          f: (v) => SB.si(v, "m"),
        },
        ...this.going(p),
        {
          label: "Put it on a circular orbit",
          button: () => {
            this.circular(p, this.attractor(p.x, p.y, p));
            this.E0 = this.energy() + this.heat;
          },
        },
        ...(["planet", "moon", "small"].includes(T[p.k]?.kind)
          ? [
              {
                label: `Stand on it: g = ${((G * p.m) / p.R ** 2).toPrecision(3)} m/s²`,
                button: () => window.standOn?.((G * p.m) / p.R ** 2, p.name),
              },
            ]
          : []),
        ...(T[p.k]?.kind === "star" && p.m >= 8 * MS
          ? [
              {
                label: "Its core gives way now (supernova)",
                button: () => this.collapse(p),
              },
            ]
          : []),
        {
          label: "Stop it (zero velocity)",
          button: () => {
            p.vx = p.vy = 0;
            this.E0 = this.energy() + this.heat;
          },
        },
      ];
    },
    orbit(p) {
      const A = this.attractor(p.x, p.y, p);
      if (!A) return null;
      const rx = p.x - A.x,
        ry = p.y - A.y,
        vx = p.vx - A.vx,
        vy = p.vy - A.vy,
        r = Math.hypot(rx, ry),
        v2 = vx * vx + vy * vy,
        mu = G * (A.m * this.within(A, r) + (p.test ? 0 : p.m)),
        a = 1 / (2 / r - v2 / mu),
        h = rx * vy - ry * vx,
        e = Math.sqrt(
          Math.max(0, 1 + (h * h * (v2 / 2 - mu / r) * 2) / (mu * mu))
        );
      return {
        A,
        r,
        a,
        e,
        v: Math.sqrt(v2),
        vesc: Math.sqrt((2 * mu) / r),
        P: a > 0 ? 2 * Math.PI * Math.sqrt((a * a * a) / mu) : Infinity,
        roche: p.m ? 2.44 * p.R * Math.cbrt(A.m / p.m) : 0,
      };
    },
    fieldsOf() {
      const M = this.g ? [...this.massive(), ...this.clumps()] : this.massive();
      if (!M.length) return [];
      for (const q of M) q.R ??= 0;
      return [
        {
          name: "gravity g",
          col: FIELD_G,
          f: (x, y) => {
            let gx = 0,
              gy = 0;
            for (const b of M) {
              const dx = b.x - x,
                dy = b.y - y,
                r2 = dx * dx + dy * dy;
              if (r2 < b.R * b.R) continue; // inside the body
              const d = Math.sqrt(r2),
                k = (G * b.m * this.within(b, d)) / (r2 * d);
              gx += k * dx;
              gy += k * dy;
            }
            return [gx, gy];
          },
        },
      ];
    },
    draw(c, W, H, s) {
      const P = SB.P(W, H, s);
      this.drawUnder(c, P, s);
      for (const p of this.b)
        if (p.trail.length > 1 && this.o.trails) {
          c.strokeStyle = p.test
            ? "rgba(113,128,150,.35)"
            : "rgba(74,85,104,.45)";
          c.lineWidth = 1;
          c.beginPath();
          p.trail.forEach(([x, y, led], i) =>
            i && !led ? c.lineTo(...P(x, y)) : c.moveTo(...P(x, y))
          );
          c.stroke();
          if (!p.trail.some((q) => q[2])) continue;
          // the last plunge is a picture of one, and looks like it
          c.setLineDash([3, 3]);
          c.strokeStyle = "#dd6b20";
          c.lineWidth = 1.5;
          c.beginPath();
          p.trail.forEach(([x, y, led], i) =>
            i && led ? c.lineTo(...P(x, y)) : c.moveTo(...P(x, y))
          );
          c.stroke();
          c.setLineDash([]);
        }
      const sel = this.sel && this.b.includes(this.sel) ? this.sel : null;
      if (sel && !sel.test) {
        const o = this.orbit(sel);
        if (o && o.roche > 0 && !isBH(o.A) && !o.A.soft && !sel.soft) {
          const [ax, ay] = P(o.A.x, o.A.y);
          c.setLineDash([4, 4]);
          c.strokeStyle = "#c53030";
          c.beginPath();
          c.arc(ax, ay, o.roche * s, 0, 7);
          c.stroke();
          c.setLineDash([]);
          SB.text(
            c,
            `Roche limit for ${sel.name}`,
            ax + o.roche * s * 0.71,
            ay - o.roche * s * 0.71,
            "#c53030",
            11
          );
        }
      }
      for (const p of this.b) {
        const [x, y] = P(p.x, p.y);
        if (p.soft) {
          if (p === sel) {
            c.strokeStyle = "#3182ce";
            c.setLineDash([4, 4]);
            c.beginPath();
            c.arc(x, y, p.a * s, 0, 7);
            c.stroke();
            c.setLineDash([]);
          }
          SB.text(
            c,
            p.name,
            x + p.a * s * 0.75,
            y - p.a * s * 0.75,
            { halo: "#6b46c1", disc: "#744210", ejecta: "#c05621" }[p.soft],
            11
          );
          continue;
        }
        if (p.star) {
          c.fillStyle = "#b7791f";
          c.fillRect(x - 1, y - 1, 2.4, 2.4);
          continue;
        }
        if (p.test && p.k !== "craft") {
          c.fillStyle = "#4a5568";
          c.fillRect(x - 1, y - 1, 2, 2);
          continue;
        }
        if (p.k === "craft") {
          c.fillStyle = "#2d3748";
          c.beginPath();
          c.moveTo(x + 6, y);
          c.lineTo(x - 4, y - 4);
          c.lineTo(x - 4, y + 4);
          c.fill();
          if (p.thrust) SB.arrow(c, x - 4, y, x - 14, y, "#dd6b20");
          continue;
        }
        const t = T[p.k] ?? T.rock,
          min = { star: 6, compact: 4, bh: 5, planet: 4, moon: 3, small: 2 }[
            t.kind
          ],
          r = Math.max(p.R * s, min);
        if (isBH(p)) {
          c.strokeStyle = "#dd6b20";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(x, y, r + 3, 0, 7);
          c.stroke();
          if (p.R * s > 5 && this.o.gr) {
            // where light can circle, and the last stable orbit
            c.lineWidth = 1;
            c.setLineDash([4, 4]);
            for (const [k, col, t] of [
              [1.5, "#dd6b20", "light can circle here"],
              [3, "#718096", "last stable orbit"],
            ]) {
              c.strokeStyle = col;
              c.beginPath();
              c.arc(x, y, k * p.R * s, 0, 7);
              c.stroke();
              if (p.R * s > 18)
                SB.text(
                  c,
                  t,
                  x + k * p.R * s * 0.72,
                  y + k * p.R * s * 0.72 + 8,
                  col,
                  10
                );
            }
            c.setLineDash([]);
          }
        }
        SB.disc(c, x, y, r, t.col, p === sel ? "#3182ce" : null);
        if (p === sel || this.b.filter((q) => !q.test).length < 9)
          SB.text(c, p.name, x + r + 5, y - 4, "#2d3748", 11);
      }
      for (const { pair } of this.plunges) {
        const [x, y] = P(pair[0].x, pair[0].y),
          [X, Y] = P(pair[1].x, pair[1].y);
        SB.text(
          c,
          "illustrated plunge: drawn, not solved",
          (x + X) / 2 - 90,
          Math.max(y, Y) + 34 + pair[0].R * s,
          "#dd6b20",
          11
        );
      }
      if (this.note) SB.text(c, this.note, 12, H - 40, "#9c4221", 12);
      if (this.o.curve) this.drawCurve(c, W, H);
    },
    /** what lies behind the bodies: the halo, the galaxy, gas, rubble, light */
    drawUnder(c, P, s) {
      const [W0, H0] = P(0, 0).map((v) => 2 * v);
      const fill = (p, rgb, top, rho, ext) => {
        const [x, y] = P(p.x, p.y),
          g = c.createRadialGradient(x, y, 0, x, y, ext * s);
        for (let i = 0; i <= 12; i++) {
          const u = (i / 12) ** 1.5;
          g.addColorStop(
            u,
            `rgba(${rgb},${(top * rho(u * ext) * (1 - u)).toFixed(3)})`
          );
        }
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, ext * s, 0, 7);
        c.fill();
      };
      if (SB.show.fields)
        for (const p of this.b)
          if (p.soft === "halo")
            // shade by the root of the density, so the thin outskirts show too
            fill(
              p,
              "107,70,193",
              0.45,
              (r) =>
                Math.min(
                  1,
                  0.5 / Math.sqrt((r / p.a) * (1 + r / p.a) ** 2 + 0.05)
                ),
              10 * p.a
            );
      for (const p of this.b)
        if (p.soft === "ejecta") {
          const [x, y] = P(p.x, p.y),
            R = p.a * s,
            thin = Math.min(1, (0.15 * this.view) / p.a) ** 0.5, // it thins as it spreads
            g = c.createRadialGradient(x, y, 0, x, y, R);
          g.addColorStop(0, `rgba(255,244,214,${0.85 * thin})`);
          g.addColorStop(0.6, `rgba(246,173,85,${0.6 * thin})`);
          g.addColorStop(0.93, `rgba(221,107,32,${0.45 * thin})`);
          g.addColorStop(1, "rgba(197,48,48,0)");
          c.fillStyle = g;
          c.beginPath();
          c.arc(x, y, R, 0, 7);
          c.fill();
          // the flash goes ahead of the gas
          const L = C * (this.t - p.born) * s;
          if (L < 2 * Math.hypot(W0, H0)) {
            c.strokeStyle = "rgba(214,158,46,.8)";
            c.lineWidth = 2;
            c.beginPath();
            c.arc(x, y, L, 0, 7);
            c.stroke();
          }
        }
      for (const p of this.b)
        if (p.soft === "disc")
          fill(
            p,
            "214,158,46",
            0.7,
            (r) => 1 / (1 + (r / p.a) ** 2) ** 1.25,
            5 * p.a
          );
      for (const d of this.disks) {
        const N = this.diskNumbers(d),
          top = N.T((49 / 36) * d.in);
        for (const [r, a] of d.gas) {
          const [x, y] = P(d.A.x + r * Math.cos(a), d.A.y + r * Math.sin(a));
          c.fillStyle = glow(N.T(r) / top);
          c.beginPath();
          c.arc(x, y, 2.2, 0, 7);
          c.fill();
        }
      }
      if (this.g) {
        const g = this.g;
        for (let i = 0; i < g.n; i++) {
          const [x, y] = P(g.x[i], g.y[i]);
          c.fillStyle = g.col[i];
          c.beginPath();
          c.arc(x, y, Math.max(1.3, g.R[i] * s * 1.04), 0, 7);
          c.fill();
        }
      }
      const M = this.massive();
      for (const q of this.rays) {
        const nx = -Math.sin(q.ang),
          ny = Math.cos(q.ang);
        q.turned = [];
        for (let i = 0; i < q.n; i++) {
          const o = q.n > 1 ? (i / (q.n - 1) - 0.5) * q.w : 0,
            R = this.trace(q.x + nx * o, q.y + ny * o, q.ang, M);
          q.turned.push([o, R.turned, R.hit]);
          c.strokeStyle = R.hit ? "rgba(197,48,48,.7)" : "rgba(214,158,46,.9)";
          c.lineWidth = 1.3;
          c.beginPath();
          R.pts.forEach(([x, y], k) =>
            k ? c.lineTo(...P(x, y)) : c.moveTo(...P(x, y))
          );
          c.stroke();
        }
        const [x, y] = P(q.x, q.y);
        SB.arrow(
          c,
          x,
          y,
          x + 26 * Math.cos(q.ang),
          y - 26 * Math.sin(q.ang),
          "#b7791f"
        );
      }
    },
    /** speed against distance: with everything, and with what shines only */
    drawCurve(c, W, H) {
      const M = this.massive(),
        A = M.find((p) => p.soft === "disc") ?? M.find((p) => p.soft) ?? M[0];
      if (!A) return;
      const w = Math.min(280, W * 0.45),
        h = 130,
        x0 = 46,
        y0 = H - 66,
        R = this.view / 2,
        v = (r, list) => {
          let g = 0;
          for (const b of list)
            if (b === A || b.soft) g += (G * b.m * this.within(b, r)) / (r * r);
          return Math.sqrt(g * r);
        },
        lum = M.filter((p) => p.soft !== "halo"),
        N = 80,
        all = [],
        lit = [];
      for (let i = 1; i <= N; i++) {
        all.push(v((R * i) / N, M));
        lit.push(v((R * i) / N, lum));
      }
      const top = 1.15 * Math.max(...all, ...lit);
      c.fillStyle = "rgba(255,255,255,.9)";
      c.fillRect(4, y0 - h - 16, w + 52, h + 42);
      c.fillStyle = "#b7791f";
      for (const p of this.b)
        if (p.star) {
          const dx = p.x - A.x,
            dy = p.y - A.y,
            r = Math.hypot(dx, dy),
            u = ((p.vy - A.vy) * dx - (p.vx - A.vx) * dy) / r;
          if (r < R && u > 0 && u < top)
            c.fillRect(x0 + (r / R) * w - 1, y0 - (u / top) * h - 1, 2, 2);
        }
      for (const [L, col, t] of [
        [lit, "#718096", "from what shines"],
        [all, "#6b46c1", "with dark matter"],
      ]) {
        c.strokeStyle = col;
        c.lineWidth = 1.8;
        c.beginPath();
        L.forEach((u, i) =>
          c[i ? "lineTo" : "moveTo"](x0 + ((i + 1) / N) * w, y0 - (u / top) * h)
        );
        c.stroke();
        if (L === lit || lum.length < M.length)
          SB.text(c, t, x0 + w - 92, y0 - (L[N - 1] / top) * h - 6, col, 10);
      }
      c.strokeStyle = "#2d3748";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x0, y0 - h);
      c.lineTo(x0, y0);
      c.lineTo(x0 + w, y0);
      c.stroke();
      SB.text(
        c,
        `${(top / 1000).toPrecision(3)} km/s`,
        8,
        y0 - h - 4,
        "#2d3748",
        10
      );
      SB.text(c, `distance r, to ${len(R)}`, x0, y0 + 15, "#2d3748", 10);
    },
    readout() {
      const M = this.massive(),
        E = this.held?.E ?? this.energy(),
        gw = this.held?.gw ?? this.gw,
        bal = E + this.heat + gw - this.E0;
      let px = 0,
        py = 0,
        L = 0;
      for (const p of M) {
        px += p.m * p.vx;
        py += p.m * p.vy;
        L += p.m * (p.x * p.vy - p.y * p.vx);
      }
      let h = `<h3>Space, built by you</h3><table>
        <tr><td>massive bodies · test particles</td><td class="num">${M.length} · ${this.b.length - M.length}</td></tr>
        <tr><td>time</td><td class="num">${span(this.t)}</td></tr>
        <tr><td>energy $E$ (kinetic + gravity)</td><td class="num">${SB.si(E, "J")}</td></tr>
        <tr><td>impact and tidal heat</td><td class="num">${SB.si(this.heat - this.inside, "J")}</td></tr>${this.inside ? `<tr><td>now inside bodies, as their own pull or mass</td><td class="num">${SB.si(this.inside, "J")}</td></tr>` : ""}${this.held ? `<tr><td colspan="2">the last plunge: this path is drawn, not solved, and the energies wait until the two are one</td></tr>` : ""}
        ${gw ? `<tr><td>sent off as gravitational waves</td><td class="num">${SB.si(gw, "J")}</td></tr>` : ""}
        <tr><td>balance, (all of these $-\\,E_{0}$) $/\\left|E_{0}\\right|$</td><td class="num">${this.E0 ? fmtE(bal / Math.abs(this.E0), 1) : "—"}</td></tr>
        <tr><td>total momentum</td><td class="num">${SB.si(Math.hypot(px, py), "kg m/s")}</td></tr></table>`;
      if (this.g) {
        const L = this.clumps(),
          A = L[0],
          rest = L.slice(1),
          sum = (f) => rest.filter(f).reduce((a, q) => a + q.m, 0),
          up = rest.filter((q) => !q.free && q.low > 1.05 * ROCKY(A.m)),
          moon = up.reduce((a, q) => (q.m > (a?.m ?? 0) ? q : a), null);
        h += `<h3>Rubble</h3><table>
          <tr><td>grains · pieces</td><td class="num">${this.g.n} · ${L.length}</td></tr>
          <tr><td>biggest piece</td><td class="num">${SB.si(A.m, "kg")} (${(A.m / 5.9722e24).toFixed(3)} Earths)</td></tr>
          <tr><td>in orbit round it</td><td class="num">${(sum((q) => up.includes(q)) / 7.342e22).toFixed(2)} Moons</td></tr>
          <tr><td>will fall back</td><td class="num">${(sum((q) => !q.free && !up.includes(q)) / 7.342e22).toFixed(2)} Moons</td></tr>
          <tr><td>flying away for good</td><td class="num">${(sum((q) => q.free) / 7.342e22).toFixed(2)} Moons</td></tr>
          ${moon ? `<tr><td>biggest piece in orbit</td><td class="num">${(moon.m / 7.342e22).toFixed(2)} Moons</td></tr>` : ""}</table>`;
      }
      for (const q of this.rays) {
        const out = (q.turned ?? []).filter((t) => !t[2]);
        if (!out.length) continue;
        const best = out.reduce((a, t) =>
          Math.abs(t[1]) > Math.abs(a[1]) ? t : a
        );
        h += `<h3>Light</h3><table><tr><td>most a ray that got away was turned</td><td class="num">${angle(Math.abs(best[1]))}</td></tr>
          <tr><td>rays swallowed or blocked</td><td class="num">${q.turned.length - out.length} of ${q.turned.length}</td></tr></table>`;
      }
      for (const d of this.disks) {
        const N = this.diskNumbers(d);
        h += `<h3>Accretion disc</h3><table>
          <tr><td>inner edge</td><td class="num">${SB.si(d.in, "m")}</td></tr>
          <tr><td>power it shines with</td><td class="num">${SB.si(N.L, "W")}</td></tr>
          <tr><td>share of the gas's $mc^{2}$ it turns to light</td><td class="num">${(100 * N.eff).toPrecision(3)} %</td></tr>
          <tr><td>gas it takes in</td><td class="num">${SB.si(N.flow, "kg/s")}</td></tr>
          <tr><td>hottest ring</td><td class="num">${SB.si(N.T((49 / 36) * d.in), "K")}</td></tr></table>`;
      }
      const p = this.sel && this.b.includes(this.sel) ? this.sel : null,
        o = p && this.orbit(p),
        warm =
          p && ["planet", "moon", "small"].includes(T[p.k]?.kind)
            ? this.warmth(p)
            : null;
      if (warm)
        h += `<h3>${p.name} is warmed</h3><table>
          <tr><td>starlight $S$ on it now</td><td class="num">${SB.si(warm.S, "W/m²")}</td></tr>
          <tr><td>${warm.known ? "mean temperature of its surface" : "mean temperature, if it throws back 30 % and has no air"}</td><td class="num">${warm.T.toFixed(0)} K</td></tr></table>
          <p class="note">$T=\\left(\\frac{S\\left(1-A\\right)}{4\\sigma}\\left(1+\\frac{3}{4}\\tau\\right)\\right)^{\\frac{1}{4}}$</p>`;
      if (o && this.o.gr) {
        const e2 = 1 - o.e * o.e,
          mu = G * (o.A.m + (p.test ? 0 : p.m)),
          lag = 1 - this.clockRate(p),
          eta = p.test ? 0 : (p.m * o.A.m) / (p.m + o.A.m) ** 2;
        h += `<h3>${p.name}: relativity</h3><table>
          ${o.a > 0 && !o.A.soft ? `<tr><td>closest point turns each orbit, by $\\frac{6\\pi GM}{c^{2}a\\left(1-e^{2}\\right)}$</td><td class="num">${angle((6 * Math.PI * mu) / (C2 * o.a * e2))}</td></tr>` : ""}
          ${p.turns ? `<tr><td>measured over ${p.turns} orbit${p.turns > 1 ? "s" : ""}</td><td class="num">${angle(p.turnSum / p.turns)}</td></tr>` : ""}
          <tr><td>its clock runs slow by</td><td class="num">${lag < 0.01 ? `${SB.si(lag * 86400, "s")} a day` : `${(100 * lag).toPrecision(3)} %`}</td></tr>
          ${p.age ? `<tr><td>time passed for it · far away</td><td class="num">${span(p.tau)} · ${span(p.age)}</td></tr>` : ""}
          ${eta > 1e-5 && o.a > 0 && !o.A.soft ? `<tr><td>waves would bring them together in</td><td class="num">${span(((5 / 256) * C ** 5 * o.a ** 4 * e2 ** 3.5) / (mu ** 3 * eta) / (1 + (73 / 24) * o.e ** 2 + (37 / 96) * o.e ** 4))}</td></tr>` : ""}</table>`;
      }
      if (o)
        h += `<h3>${p.name}</h3><table>
          <tr><td>orbits</td><td class="num">${o.A.name}</td></tr>
          <tr><td>distance · speed</td><td class="num">${SB.si(o.r, "m")} · ${SB.si(o.v, "m/s")}</td></tr>
          <tr><td>escape speed here</td><td class="num">${SB.si(o.vesc, "m/s")}</td></tr>
          <tr><td>semi-major axis · eccentricity</td><td class="num">${o.a > 0 ? SB.si(o.a, "m") : "unbound"} · ${o.e.toFixed(4)}</td></tr>
          <tr><td>Kepler period $2\\pi\\sqrt{\\frac{a^{3}}{GM}}$</td><td class="num">${isFinite(o.P) ? SB.si(o.P / 86400, "days") : "—"}</td></tr>
          ${p.k === "craft" ? `<tr><td>$\\Delta v$ spent</td><td class="num">${SB.si(p.dv, "m/s")}</td></tr>` : ""}</table>`;
      return (
        h +
        `<p class="note">${
          this.o.gr
            ? "Light bodies and light follow exact paths in Schwarzschild's curved space around each mass. Pairs of heavy bodies get the first correction to Newton and lose energy to gravitational waves; that is good until they are a few of their own radii apart, so what two black holes send off in their last plunge is taken from full solutions of Einstein's equations instead. Spin is left out."
            : "Newton's gravity between every pair, exact $1/r^{2}$."
        } Merges keep mass and momentum, and the energy they lose is counted as heat, so the balance should stay near zero. Rubble is a flat slice of grains that pull, push and rub on each other.</p>`
      );
    },
  };
  SP.presets = [
    [
      "Earth and Moon",
      () => {
        SP.clear();
        SP.view = 1.1e9;
        SP.o.warp = 2;
        const e = SP.add("earth", 0, 0);
        const m = SP.add("moon", 3.844e8, 0);
        SP.circular(m, e);
        SP.E0 = SP.energy();
      },
    ],
    [
      "Two white dwarfs collide: a type Ia supernova",
      () => {
        SP.clear();
        SP.view = 2.2e10;
        SP.o.warp = 0.003;
        SP.add("wd", -1.5e8, 0);
        SP.add("wd", 1.5e8, 0);
        const M = 2 * T.wd.m,
          round = (k, r, a) => {
            const v = Math.sqrt((G * M) / r);
            return SP.add(
              k,
              r * Math.cos(a),
              r * Math.sin(a),
              -v * Math.sin(a),
              v * Math.cos(a)
            );
          };
        round("sun", 5e9, 2.4);
        round("jup", 8.5e9, -0.5);
        SP.E0 = SP.energy();
      },
    ],
    [
      "A heavy star explodes and its companion escapes",
      () => {
        SP.clear();
        SP.view = 1.6e11;
        SP.o.warp = 0.25;
        const A = SP.add("blue", 0, 0),
          B = SP.add("sun", 3e10, 0),
          v = Math.sqrt((G * (A.m + B.m)) / 3e10),
          f = B.m / (A.m + B.m);
        A.vy = -v * f;
        B.vy = v * (1 - f);
        A.boom = 1.2 * 86400;
        SP.E0 = SP.energy();
      },
    ],
    [
      "Sun, Earth, Mars, Jupiter and the asteroid belt",
      () => {
        SP.clear();
        SP.view = 1.7e12;
        SP.o.warp = 60;
        const S = SP.add("sun", 0, 0),
          AU = 1.495978707e11;
        for (const [k, a] of [
          ["earth", 1],
          ["mars", 1.524],
          ["jup", 5.204],
        ])
          SP.circular(SP.add(k, a * AU, 0), S);
        SP.place("ring", 2.7 * AU, 0, 0, 0, false);
        SP.place("trojan", 0, 0, 0, 0, false);
        SP.E0 = SP.energy();
      },
    ],
    [
      "Binary star with a planet around both",
      () => {
        SP.clear();
        SP.view = 6e11;
        SP.o.warp = 20;
        SP.place("binary", 0, 0, 0, 0, false);
        const p = SP.add("earth", 2.2e11, 0);
        SP.circular(p, { x: 0, y: 0, vx: 0, vy: 0, m: 2 * MS });
        SP.E0 = SP.energy();
      },
    ],
    [
      "A black hole tears a star apart",
      () => {
        SP.clear();
        SP.view = 3e10;
        SP.o.warp = 0.3;
        SP.add("bh", 0, 0);
        const s = SP.add("sun", -1.2e10, 0.6e10);
        const r = Math.hypot(1.2e10, 0.6e10),
          v = Math.sqrt((2 * G * 10 * MS) / r) * 0.42;
        s.vx = v;
        s.vy = -0.15 * v;
        SP.E0 = SP.energy();
      },
    ],
    [
      "Saturn's rings and a moon",
      () => {
        SP.clear();
        SP.view = 6e8;
        SP.o.warp = 0.3;
        const s = SP.add("sat", 0, 0);
        for (const r of [7.5e7, 1e8, 1.3e8])
          SP.place("ring", r, 0, 0, 0, false);
        const m = SP.add("moon", 2.4e8, 0);
        SP.circular(m, s);
        SP.E0 = SP.energy();
      },
    ],
    [
      "A spacecraft slingshots past Jupiter",
      () => {
        SP.clear();
        SP.view = 4e9;
        SP.o.warp = 3;
        SP.add("jup", 0, 0);
        SP.b.push({
          k: "craft",
          name: "Spacecraft",
          m: 1000,
          R: 5,
          x: -1.8e9,
          y: -3e8,
          vx: 1.2e4,
          vy: 0,
          test: true,
          trail: [],
          thrust: 0,
          dv: 0,
        });
        SP.E0 = SP.energy();
      },
    ],
    [
      "Mercury's orbit turns (relativity)",
      () => {
        SP.clear();
        SP.view = 1.8e11;
        SP.o.warp = 20;
        const S = SP.add("sun", 0, 0),
          a = 5.790905e10,
          e = 0.20563,
          m = SP.add("merc", a * (1 - e), 0),
          mu = G * (S.m + m.m),
          v = Math.sqrt((mu * (1 + e)) / (a * (1 - e)));
        m.vy = (v * S.m) / (S.m + m.m);
        S.vy = (-v * m.m) / (S.m + m.m);
        SP.E0 = SP.energy();
        SP.sel = m;
      },
    ],
    [
      "A black hole bends light",
      () => {
        SP.clear();
        SP.view = 9e5;
        SP.o.warp = 1e-8;
        SP.add("bh", 0, 0);
        SP.rays.push({
          k: "beam",
          name: "Beam of light",
          x: -4.2e5,
          y: 0,
          ang: 0,
          w: 4.2e5,
          n: 29,
        });
      },
    ],
    [
      "A star on a rosette round the giant black hole",
      () => {
        SP.clear();
        SP.view = 1.1e12;
        SP.o.warp = 0.05;
        const B = SP.add("sgr", 0, 0),
          rp = 1.1e11,
          e = 0.6,
          s = SP.add("wd", rp, 0);
        s.vy = Math.sqrt((G * B.m * (1 + e)) / rp);
        SP.E0 = SP.energy();
        SP.sel = s;
      },
    ],
    [
      "Two black holes spiral in",
      () => {
        SP.clear();
        SP.view = 1.6e6;
        SP.o.warp = 6e-7;
        const r = 5.2e5,
          M = 20 * MS,
          g = (G * M) / (r * C2),
          // the speed that makes a circle of it
          v =
            Math.sqrt(
              (((G * M) / r) * ((1 - g) / (1 + g) ** 3 - 0.5 * g)) /
                (1 - 1.75 * g)
            ) / 2;
        SP.add("bh", -r / 2, 0, 0, -v);
        SP.add("bh", r / 2, 0, 0, v);
        SP.E0 = SP.energy();
      },
    ],
    [
      "Gas spirals into a black hole",
      () => {
        SP.clear();
        SP.view = 9e5;
        SP.o.warp = 1e-7;
        SP.addDisk(SP.add("bh", 0, 0), 4e5);
      },
    ],
    [
      "Why galaxies need dark matter",
      () => {
        SP.clear();
        SP.view = 2.2e21;
        SP.o.warp = 1.4e10;
        SP.addSoft("halo", 1e12 * MS, 16 * KPC, 0, 0);
        SP.stars(SP.addSoft("disc", 6e10 * MS, 3.6 * KPC, 0, 0), 500);
        SP.o.curve = true;
        SP.E0 = SP.energy();
      },
    ],
    [
      "How the Moon was made",
      () => {
        SP.clear();
        SP.view = 1.3e8;
        SP.o.warp = 0.05;
        const e = SP.add("earth", 0, 0),
          t = SP.add("theia", 0, 0),
          D = 1.35 * (e.R + t.R),
          M = e.m + t.m,
          // a grazing hit at 55°, a little faster than their escape speed
          v = 1.1 * Math.sqrt((2 * G * M) / (e.R + t.R)),
          b = Math.sin((55 * Math.PI) / 180) * (e.R + t.R),
          vD = Math.sqrt(v * v - 2 * G * M * (1 / (e.R + t.R) - 1 / D)),
          y = (b * v) / vD,
          x = Math.sqrt(D * D - y * y);
        Object.assign(t, {
          x: (-x * e.m) / M,
          y: (y * e.m) / M,
          vx: (vD * e.m) / M,
        });
        Object.assign(e, {
          x: (x * t.m) / M,
          y: (-y * t.m) / M,
          vx: (-vD * t.m) / M,
        });
        SP.E0 = SP.energy();
      },
    ],
  ];
  SP.eqs = () => [
    ...(SP.o.gr
      ? [
          [
            "Curved space around a mass (Schwarzschild)",
            String.raw`c^{2}\,d\tau^{2}=\left(1-\frac{r_{s}}{r}\right)c^{2}\,dt^{2}-\frac{dr^{2}}{1-\frac{r_{s}}{r}}-r^{2}\,d\varphi^{2},\quad r_{s}=\frac{2GM}{c^{2}}`,
          ],
          [
            "Two heavy bodies (first correction and waves)",
            String.raw`\begin{aligned}\ddot{\vec{r}}&=-\frac{GM}{r^{2}}\left(A\,\hat{n}+B\,\frac{\vec{v}}{c}\right)+\vec{a}_{\mathrm{waves}},\qquad\gamma=\frac{GM}{c^{2}r}\\A&=\frac{1-\gamma}{\left(1+\gamma\right)^{3}}-2\eta\gamma+\left(1+3\eta\right)\frac{v^{2}}{c^{2}}-\left[\frac{\gamma\left(2-\gamma\right)}{1-\gamma^{2}}+\frac{3\eta}{2}\right]\frac{\dot{r}^{2}}{c^{2}}\\B&=-\left[\frac{4-2\gamma}{1-\gamma^{2}}-2\eta\right]\frac{\dot{r}}{c}\end{aligned}`,
          ],
          [
            "Turn of the closest point in one orbit",
            String.raw`\Delta\varphi=\frac{6\pi GM}{c^{2}a\left(1-e^{2}\right)}`,
          ],
          [
            "Light passing at a distance b",
            String.raw`\alpha\approx\frac{4GM}{c^{2}b},\qquad b_{\mathrm{capture}}=\frac{3\sqrt{3}}{2}r_{s}`,
          ],
          [
            "Power sent off as gravitational waves",
            String.raw`P=\frac{8}{15}\frac{G^{3}M^{2}\mu^{2}}{c^{5}r^{4}}\left(12v^{2}-11\dot{r}^{2}\right)`,
          ],
        ]
      : [
          [
            "Newton's gravity",
            String.raw`\ddot{\vec{r}}_{i}=\sum_{j\ne i}Gm_{j}\frac{\vec{r}_{j}-\vec{r}_{i}}{\left|\vec{r}_{j}-\vec{r}_{i}\right|^{3}}`,
          ],
        ]),
    ...(SP.b.some((p) => p.grow)
      ? [
          [
            "Gas that coasts out of an explosion",
            String.raw`v\left(r\right)=\frac{r}{t},\qquad\rho=\frac{3M}{4\pi\left(v_{0}t\right)^{3}},\qquad E=\frac{3}{10}Mv_{0}^{2}`,
          ],
          [
            "The heaviest white dwarf (Chandrasekhar)",
            String.raw`M_{\mathrm{Ch}}\approx5.83\left(\frac{Z}{A}\right)^{2}M_{\odot}\approx1.4\,M_{\odot}`,
          ],
          [
            "Whether a companion on a circle stays",
            String.raw`\frac{\Delta M}{M_{1}+M_{2}}<\frac{1}{2}`,
          ],
        ]
      : []),
    ...(SP.b.some((p) => p.soft === "halo" || p.soft === "disc")
      ? [
          [
            "Dark matter's density, and orbital speed",
            String.raw`\rho\left(r\right)=\frac{\rho_{0}}{\frac{r}{a}\left(1+\frac{r}{a}\right)^{2}},\qquad v\left(r\right)=\sqrt{\frac{G\,M\left(<r\right)}{r}}`,
          ],
        ]
      : []),
    ...(SP.disks.length
      ? [
          [
            "Heat of a thin disc",
            String.raw`\sigma T^{4}=\frac{3GM\dot{M}}{8\pi r^{3}}\left(1-\sqrt{\frac{r_{\mathrm{in}}}{r}}\right)`,
          ],
        ]
      : []),
    ...(SP.g
      ? [
          [
            "Two grains that overlap by δ",
            String.raw`\vec{F}=\left(k\delta-\gamma v_{n}\right)\hat{n}-\frac{\gamma}{2}\vec{v}_{t}-\frac{Gm_{1}m_{2}}{D^{3}}\vec{r}`,
          ],
        ]
      : []),
  ];
  /** a part's colour, for the list of parts */
  SP.look = (k) => T[k]?.col;
  SP.sizeOf = (k) => T[k]?.R;
  SB.space = SP;
})();
