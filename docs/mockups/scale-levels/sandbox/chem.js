// Chemistry, 1.6 nm across: any elements, and what they make of each other. There is no list of
// compounds. Atoms close enough to share electrons are handed to dft-mol.js, which solves the
// Kohn–Sham equations for all their electrons; the forces that come out move the atoms until they
// rest (or keep moving, if asked to). Everything the panel says about a compound is worked out.
// The solving runs in background threads, so the page never waits for it.
(() => {
  const BOHR = A0, // m
    EV = 27.211386245988,
    ANG = 1e-10 / A0, // bohr per ångström
    AMU = 1822.888486, // electron masses
    DEBYE = 2.541746,
    AUT = 2.4188843265857e-17, // s
    AUF = 5.14220674763e11; // V/m
  const SYM =
    "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr".split(
      " "
    );
  const NAME =
    "Hydrogen Helium Lithium Beryllium Boron Carbon Nitrogen Oxygen Fluorine Neon Sodium Magnesium Aluminium Silicon Phosphorus Sulfur Chlorine Argon Potassium Calcium Scandium Titanium Vanadium Chromium Manganese Iron Cobalt Nickel Copper Zinc Gallium Germanium Arsenic Selenium Bromine Krypton Rubidium Strontium Yttrium Zirconium Niobium Molybdenum Technetium Ruthenium Rhodium Palladium Silver Cadmium Indium Tin Antimony Tellurium Iodine Xenon Caesium Barium Lanthanum Cerium Praseodymium Neodymium Promethium Samarium Europium Gadolinium Terbium Dysprosium Holmium Erbium Thulium Ytterbium Lutetium Hafnium Tantalum Tungsten Rhenium Osmium Iridium Platinum Gold Mercury Thallium Lead Bismuth Polonium Astatine Radon Francium Radium Actinium Thorium Protactinium Uranium Neptunium Plutonium Americium Curium Berkelium Californium Einsteinium Fermium Mendelevium Nobelium Lawrencium".split(
      " "
    );
  // standard atomic weights (CIAAW), or the longest-lived isotope
  const MASS = [
    1.008, 4.0026, 6.94, 9.0122, 10.81, 12.011, 14.007, 15.999, 18.998, 20.18,
    22.99, 24.305, 26.982, 28.085, 30.974, 32.06, 35.45, 39.95, 39.098, 40.078,
    44.956, 47.867, 50.942, 51.996, 54.938, 55.845, 58.933, 58.693, 63.546,
    65.38, 69.723, 72.63, 74.922, 78.971, 79.904, 83.798, 85.468, 87.62, 88.906,
    91.224, 92.906, 95.95, 97, 101.07, 102.91, 106.42, 107.87, 112.41, 114.82,
    118.71, 121.76, 127.6, 126.9, 131.29, 132.91, 137.33, 138.91, 140.12,
    140.91, 144.24, 145, 150.36, 151.96, 157.25, 158.93, 162.5, 164.93, 167.26,
    168.93, 173.05, 174.97, 178.49, 180.95, 183.84, 186.21, 190.23, 192.22,
    195.08, 196.97, 200.59, 204.38, 207.2, 208.98, 209, 210, 222, 223, 226, 227,
    232.04, 231.04, 238.03, 237, 244, 243, 247, 247, 251, 252, 257, 258, 259,
    262,
  ];
  SB.chemMass = MASS; // read by cross.js
  const kind = (Z) => {
    if ([2, 10, 18, 36, 54, 86].includes(Z)) return "Noble gases";
    if ([3, 11, 19, 37, 55, 87].includes(Z)) return "Alkali metals";
    if ([4, 12, 20, 38, 56, 88].includes(Z)) return "Alkaline earths";
    if ([9, 17, 35, 53, 85].includes(Z)) return "Halogens";
    if (Z >= 57 && Z <= 71) return "Lanthanides";
    if (Z >= 89 && Z <= 103) return "Actinides";
    if ([1, 6, 7, 8, 15, 16, 34].includes(Z)) return "Non-metals";
    if ([5, 14, 32, 33, 51, 52].includes(Z)) return "Metalloids";
    if ([13, 31, 49, 50, 81, 82, 83, 84].includes(Z)) return "Other metals";
    return "Transition metals";
  };
  const GROUPS = {
    "Non-metals": "#2f855a",
    Halogens: "#0f766e",
    Metalloids: "#6b7280",
    "Noble gases": "#7c3aed",
    "Alkali metals": "#c2410c",
    "Alkaline earths": "#b7791f",
    "Transition metals": "#3b6ea5",
    "Other metals": "#4a5568",
    Lanthanides: "#a21caf",
    Actinides: "#9f1239",
  };
  const OWN = {
    1: "#8a94a6",
    6: "#2d3748",
    7: "#2b52c8",
    8: "#c53030",
    9: "#3f9142",
    17: "#2f8f4e",
    16: "#b7950b",
    15: "#c05621",
    79: "#b8860b",
    29: "#b45f3c",
  };
  const colour = (Z) => OWN[Z] ?? GROUPS[kind(Z)];
  const lighter = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${[16, 8, 0]
      .map((s) => {
        const v = (n >> s) & 255;
        return Math.round(v + (255 - v) * 0.62);
      })
      .join()})`;
  };
  const DIG = (n) => [...String(n)].map((d) => "₀₁₂₃₄₅₆₇₈₉"[d]).join("");
  // the order names are written in: metals, then these from left to right (IUPAC)
  const ORDER =
    "Rn Xe Kr Ar Ne He B Si C Sb As P N H Te Se S At I Br Cl O F".split(" ");
  function formula(Zs) {
    const n = new Map();
    for (const z of Zs) n.set(z, (n.get(z) ?? 0) + 1);
    const metals = [...n.keys()].some((z) => !ORDER.includes(SYM[z - 1])),
      rank = (z) =>
        // a hydroxide is written OH
        metals && z === 1 && n.has(8)
          ? 99
          : n.has(6) && n.has(1) && (z === 6 || z === 1)
            ? z === 6
              ? -20
              : -10 // carbon and hydrogen first when both are there
            : ORDER.includes(SYM[z - 1])
              ? ORDER.indexOf(SYM[z - 1])
              : // the wider the atom, the more willingly it gives electrons away
                -100 - radius(z);
    return [...n]
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .map(([z, k]) => SYM[z - 1] + (k > 1 ? DIG(k) : ""))
      .join("");
  }
  // where the outermost s or p shell is densest, from this very method; filled in when needed
  const rad = new Map();
  function radius(Z) {
    if (!rad.has(Z)) {
      const a = DFTAtom.atom(Z, { wall: 14, points: 700, tol: 1e-4 }),
        o = a.orb.filter((x) => x.l < 2),
        top = Math.max(...o.map((x) => x.n)),
        f = o.filter((x) => x.n === top).at(-1);
      let b = 0,
        r = 1;
      for (let i = 0; i < a.G.n; i++) {
        const v = (f.R[i] * a.G.r[i]) ** 2;
        if (v > b) [b, r] = [v, a.G.r[i]];
      }
      rad.set(Z, r);
    }
    return rad.get(Z);
  }

  // ---------------------------------------------------------------- threads
  const pool = {
    size: Math.max(2, Math.min(5, (navigator.hardwareConcurrency ?? 4) - 2)),
    free: [],
    made: 0,
    queue: [],
    wait: new Map(),
    id: 0,
    /** live(): is the answer still wanted? asked when its turn comes */
    run(job, data, live) {
      return new Promise((ok, no) => {
        this.queue.push({ id: ++this.id, job, data, ok, no, live });
        this.next();
      });
    },
    next() {
      while (this.queue.length) {
        // its molecule was changed while it waited: nobody will read the answer
        if (this.queue[0].live && !this.queue[0].live()) {
          this.queue.shift().ok(null);
          continue;
        }
        let w = this.free.pop();
        if (!w) {
          if (this.made >= this.size) return;
          this.made++;
          w = new Worker("sandbox/dft-worker.js");
          w.onmessage = ({ data }) => {
            const J = this.wait.get(data.id);
            this.wait.delete(data.id);
            this.free.push(w);
            data.error ? J.no(Error(data.error)) : J.ok(data.out);
            this.next();
          };
          // a thread that dies takes its question with it: that one is told, the next gets a new thread
          w.onerror = w.onmessageerror = (e) => {
            e.preventDefault?.();
            w.terminate();
            w.lost = true;
            this.made--;
            this.free = this.free.filter((f) => f !== w);
            for (const [id, J] of this.wait)
              if (J.w === w) {
                this.wait.delete(id);
                J.no(Error("the calculation stopped before it had finished"));
              }
            this.next();
          };
        }
        const J = this.queue.shift();
        J.w = w;
        this.wait.set(J.id, J);
        w.postMessage({ id: J.id, job: J.job, ...J.data });
      }
    },
  };

  const LIMIT = 9; // atoms a molecule may have here
  let serial = 1;
  // pictures belong to the page, not to what was built: a molecule that held one could not be written down
  const PICS = new WeakMap();
  const B = {
    name: "Chemistry",
    view: 1.6e-9,
    o: {
      motion: false,
      dt: 0.5,
      yaw: 0,
      tip: 0,
      cloud: true,
      pull: true,
    },
    atoms: [],
    mols: [],
    t: 0,
    epoch: 0,
    items: SYM.map((s, i) => ({
      k: s,
      name: s,
      g: kind(i + 1),
      help: `${NAME[i]}: Z = ${i + 1}, ${MASS[i]} u`,
    })),
    clear() {
      this.atoms = [];
      this.mols = [];
      this.t = 0;
      this.epoch++;
      pool.queue.length = 0;
    },
    /** from a file, or one step back: what was being solved then is solved again from where it stood */
    opened() {
      this.held = null;
      this.mols = this.mols.filter(Boolean); // files from before could lose one
      for (const m of this.mols)
        if (m.state === "solving" || (m.state === "settled" && !m.ion))
          m.state = "new";
      for (const a of this.atoms) serial = Math.max(serial, a.id + 1);
      this.regroup();
    },
    /** z: metres out of the page, for whole molecules placed at a known shape */
    place(k, x, y, _dx, _dy, _dragged, z) {
      const Z = SYM.indexOf(k) + 1,
        X = x / BOHR,
        Y = y / BOHR,
        Zz = z / BOHR;
      for (const a of this.atoms)
        if (Math.hypot(a.x - X, a.y - Y, z === undefined ? 0 : a.z - Zz) < 0.5)
          return "Two nuclei cannot be put in one place.";
      const a = {
        k,
        id: serial++,
        Z,
        name: NAME[Z - 1],
        x: X,
        y: Y,
        // a hair off the plane, so that a shape in three dimensions can open up
        z: z === undefined ? (Math.random() - 0.5) * 0.16 : Zz,
        v: [0, 0, 0],
      };
      a.sx = a.x;
      a.sy = a.y;
      a.sz = a.z;
      this.atoms.push(a);
      this.regroup();
      return a;
    },
    /** how near two atoms must be to feel each other's electrons, in Bohr radii */
    reach: (Z1, Z2) => 1.75 * (radius(Z1) + radius(Z2)) + 0.6,
    /** atoms within reach of each other are one problem */
    regroup() {
      const home = new Map(
          this.mols.flatMap((m) => (m.key ? m.atoms.map((a) => [a, m]) : []))
        ),
        left = new Set(this.atoms),
        out = [];
      while (left.size) {
        const [a] = left,
          g = [a];
        left.delete(a);
        for (let i = 0; i < g.length; i++)
          for (const b of [...left])
            if (
              Math.hypot(g[i].x - b.x, g[i].y - b.y, g[i].z - b.z) <
              // once together, they are let go only when well apart
              this.reach(g[i].Z, b.Z) *
                (home.get(g[i]) === home.get(b) && home.get(b) ? 1.45 : 1)
            ) {
              g.push(b);
              left.delete(b);
            }
        out.push(g.sort((p, q) => p.id - q.id));
      }
      const was = new Map(this.mols.map((m) => [m.key, m]));
      this.mols = out.map((g) => {
        const key = g.map((a) => a.id).join();
        return (
          was.get(key) ?? {
            key,
            atoms: g,
            state: "new",
            run: 0,
            hist: [],
            name: formula(g.map((a) => a.Z)),
          }
        );
      });
    },
    start(m) {
      m.run++;
      m.state = "solving";
      m.bfgs = null;
      m.count = 0;
      m.at = m.pace = 0;
      m.pack = null;
      m.unsure = 0;
      m.fine = null;
      m.vib = null;
      m.ion = null;
      if (m.atoms.length > LIMIT) {
        m.state = "big";
        return;
      }
      this.cycle(m, m.run, this.epoch).catch((e) => {
        m.state = "failed";
        m.why = e.message;
      });
    },
    /** named by what is bonded to what: two molecules side by side get two names */
    christen(m) {
      const O = m.R.order,
        left = new Set(m.atoms.keys()),
        names = [];
      while (left.size) {
        const [i] = left,
          g = [i];
        left.delete(i);
        for (const a of g)
          for (const b of [...left])
            if (O[a][b] > 0.35) {
              g.push(b);
              left.delete(b);
            }
        names.push(formula(g.map((a) => m.atoms[a].Z)));
      }
      m.name = names.join(" + ");
    },
    places: (m) => m.atoms.map((a) => [a.Z, a.x, a.y, a.z]),
    alive(m, run, epoch) {
      return epoch === this.epoch && m.run === run && this.mols.includes(m);
    },
    /** solve, find the forces, move; until it rests */
    async cycle(m, run, epoch) {
      const live = () => this.alive(m, run, epoch);
      for (;;) {
        // paused, or another level on the screen: wait
        while (performance.now() - this.seen > 400 && this.alive(m, run, epoch))
          await new Promise((r) => setTimeout(r, 100));
        const atoms = this.places(m),
          R = await pool.run("solve", { atoms, start: m.pack }, live);
        if (!this.alive(m, run, epoch)) return;
        m.pack = R.pack;
        m.R = R;
        this.christen(m);
        m.bind = (R.free - R.E) * EV;
        const n = atoms.length;
        if (n === 1) return this.finish(m, run, epoch);
        // every free coordinate to whichever thread is idle
        const jobs = [];
        for (let a = 0; a < n - 1; a++)
          for (let i = 0; i < 3; i++) jobs.push([a, i]);
        const parts = Math.min(pool.size, jobs.length),
          split = Array.from({ length: parts }, (_, k) =>
            jobs.filter((_, j) => j % parts === k)
          ),
          got = await Promise.all(
            split.map((jobs) =>
              pool.run("pull", { atoms, pack: R.pack, jobs, h: 0.02 }, live)
            )
          );
        if (!this.alive(m, run, epoch)) return;
        let F = atoms.map(() => [0, 0, 0]);
        split.forEach((js, k) =>
          js.forEach(([a, i], j) => {
            F[a][i] = got[k][j];
            F[n - 1][i] -= got[k][j];
          })
        );
        F = DFTMol.inner(atoms, F);
        m.F = F;
        m.count++;
        const now = performance.now();
        if (m.at) m.pace = (now - m.at) / 1000;
        m.at = now;
        m.top = Math.max(...F.map((f) => Math.hypot(...f)));
        // electrons that did not settle give no energy worth keeping, and forces only to go on with
        if (R.ok !== false) m.hist.push([m.count, m.bind]);
        else if (this.o.motion) m.unsure = (m.unsure ?? 0) + 1;
        if (m.hist.length > 200) m.hist.shift();
        if (this.o.motion) {
          this.verlet(m, F);
          continue;
        }
        if (m.top < 1.2e-3 || (m.count > 12 && m.top < 3e-3) || m.count > 60) {
          m.rough = m.top > 3e-3;
          return this.finish(m, run, epoch);
        }
        this.relax(m, F, R.E);
        if (this.apart(m)) return;
      }
    },
    /** newton's step with a stiffness learned on the way (BFGS) */
    relax(m, F, E) {
      const N = 3 * F.length,
        x = m.atoms.flatMap((a) => [a.x, a.y, a.z]),
        g = F.flat().map((f) => -f);
      let S = m.bfgs;
      if (!S) {
        S = m.bfgs = { H: null, r: 0.35 };
      } else {
        const s = x.map((v, i) => v - S.x[i]),
          y = g.map((v, i) => v - S.g[i]),
          sy = s.reduce((t, v, i) => t + v * y[i], 0);
        // trust the model as far as it has foretold the energy
        if (E > S.E + 1e-5) S.r = Math.max(0.05, S.r * 0.5);
        else S.r = Math.min(0.6, S.r * 1.3);
        if (sy > 1e-8) {
          const H = S.H,
            Hy = H.map((r) => r.reduce((t, v, j) => t + v * y[j], 0)),
            yHy = y.reduce((t, v, i) => t + v * Hy[i], 0);
          for (let i = 0; i < N; i++)
            for (let j = 0; j < N; j++)
              H[i][j] +=
                ((1 + yHy / sy) * s[i] * s[j] - Hy[i] * s[j] - s[i] * Hy[j]) /
                sy;
        }
      }
      if (!S.H) S.H = x.map((_, i) => x.map((_, j) => (i === j ? 1.6 : 0)));
      let d = S.H.map((r) => -r.reduce((t, v, j) => t + v * g[j], 0));
      if (d.reduce((t, v, i) => t + v * g[i], 0) > 0) d = g.map((v) => -v);
      let big = 0;
      for (let a = 0; a < N; a += 3)
        big = Math.max(big, Math.hypot(d[a], d[a + 1], d[a + 2]));
      const k = big > S.r ? S.r / big : 1;
      Object.assign(S, { x, g, E });
      this.shift(
        m,
        d.map((v) => v * k)
      );
    },
    /** real motion: velocity Verlet, a step of dt femtoseconds */
    verlet(m, F) {
      const h = (this.o.dt * 1e-15) / AUT;
      m.atoms.forEach((a, i) => {
        const M = MASS[a.Z - 1] * AMU;
        for (let k = 0; k < 3; k++) {
          const f = F[i][k];
          if (m.old) a.v[k] += (h * (m.old[i][k] + f)) / (2 * M);
        }
      });
      m.old = F;
      m.kin =
        m.atoms.reduce(
          (s, a) =>
            s +
            (MASS[a.Z - 1] * AMU * (a.v[0] ** 2 + a.v[1] ** 2 + a.v[2] ** 2)) /
              2,
          0
        ) * EV;
      m.time = (m.time ?? 0) + this.o.dt;
      this.shift(
        m,
        m.atoms.flatMap((a, i) =>
          a.v.map(
            (v, k) => h * v + (h * h * F[i][k]) / (2 * MASS[a.Z - 1] * AMU)
          )
        )
      );
    },
    shift(m, d) {
      m.atoms.forEach((a, i) => {
        a.x += d[3 * i];
        a.y += d[3 * i + 1];
        a.z += d[3 * i + 2];
      });
    },
    /** it may have fallen into pieces, or met something */
    apart(m) {
      const key = m.key;
      this.regroup();
      return !this.mols.some((x) => x.key === key);
    },
    turn() {
      const a = (this.o.yaw * Math.PI) / 180,
        b = (this.o.tip * Math.PI) / 180,
        [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
      // the screen's right, up and towards us, as directions in space
      return [
        [ca, 0, -sa],
        [sa * sb, cb, ca * sb],
        [sa * cb, -sb, ca * cb],
      ];
    },
    /** a flash of light strips q electrons from every atom: bare charges fly apart (Coulomb explosion) */
    strip(m, q) {
      m.run++;
      m.state = "blown";
      m.R = m.fine = m.map = m.vib = m.ion = null;
      m.time = 0;
      m.atoms.forEach((a) => {
        a.Q = Math.min(q, a.Z);
        a.v = [0, 0, 0];
      });
      m.E0 = this.push(m).U;
      m.name += ", stripped";
    },
    push(m) {
      const F = m.atoms.map(() => [0, 0, 0]);
      let U = 0;
      for (let i = 0; i < F.length; i++)
        for (let j = 0; j < i; j++) {
          const a = m.atoms[i],
            b = m.atoms[j],
            d = [a.x - b.x, a.y - b.y, a.z - b.z],
            r = Math.hypot(...d),
            u = (a.Q * b.Q) / r;
          U += u;
          d.forEach((x, k) => {
            F[i][k] += (u * x) / (r * r);
            F[j][k] -= (u * x) / (r * r);
          });
        }
      return { F, U };
    },
    /** real time: 8 fs a second, in atomic units */
    fly(m, dt) {
      const T = (dt * 8e-15) / AUT,
        n = Math.max(20, Math.ceil(T / 0.25)),
        h = T / n;
      let { F } = this.push(m);
      const kick = () =>
        m.atoms.forEach((a, i) => {
          for (let k = 0; k < 3; k++)
            a.v[k] += (h * F[i][k]) / (2 * MASS[a.Z - 1] * AMU);
        });
      for (let s = 0; s < n; s++) {
        kick();
        for (const a of m.atoms) {
          a.x += h * a.v[0];
          a.y += h * a.v[1];
          a.z += h * a.v[2];
        }
        ({ F } = this.push(m));
        kick();
      }
      m.F = F;
      m.time += dt * 8;
      for (const a of m.atoms) [a.sx, a.sy, a.sz] = [a.x, a.y, a.z];
    },
    centre: (m) =>
      [0, 1, 2].map(
        (k) =>
          m.atoms.reduce((s, a) => s + a["xyz"[k]] * MASS[a.Z - 1], 0) /
          m.atoms.reduce((s, a) => s + MASS[a.Z - 1], 0)
      ),
    /** at rest: once more on a finer grid, with a picture of the electrons */
    async finish(m, run, epoch) {
      m.state = "settled";
      const live = () => this.alive(m, run, epoch),
        c = this.centre(m),
        atoms = this.places(m).map(([Z, x, y, z]) => [
          Z,
          x - c[0],
          y - c[1],
          z - c[2],
        ]);
      const reach = Math.max(...atoms.map((a) => Math.hypot(a[1], a[2], a[3]))),
        R0 = reach + 5.5,
        n = 56,
        turn = this.turn(),
        map = {
          x0: -R0,
          y0: -R0,
          d: (2 * R0) / (n - 1),
          nx: n,
          ny: n,
          turn,
        };
      const R = await pool.run(
        "solve",
        {
          atoms,
          start: m.pack,
          fine: true,
          map,
        },
        live
      );
      if (!this.alive(m, run, epoch)) return;
      m.fine = R;
      m.R = R;
      this.christen(m);
      m.bind = (R.free - R.E) * EV;
      m.map = R.map;
      m.mapTurn = JSON.stringify([this.o.yaw, this.o.tip]);
      // take one electron away, and add one
      const [plus, E0, minus] = await Promise.all(
        [1, 0, -1].map((charge) => pool.run("ion", { atoms, charge }, live))
      );
      if (!this.alive(m, run, epoch)) return;
      const ev = (a, b) => (a === null || b === null ? null : (a - b) * EV);
      m.ion = { take: ev(plus, E0), give: ev(E0, minus) };
    },
    /** the vibrations: how the forces change when each atom is moved */
    async vibrate(m) {
      const run = m.run,
        epoch = this.epoch;
      m.vib = { share: 0 };
      const c = this.centre(m),
        atoms = this.places(m).map(([Z, x, y, z]) => [
          Z,
          x - c[0],
          y - c[1],
          z - c[2],
        ]),
        n = atoms.length,
        N = 3 * n,
        h = 0.03,
        K = new Float64Array(N * N);
      let done = 0;
      await Promise.all(
        // the last atom's column follows from the others: moved together, nothing pulls
        Array.from({ length: 2 * (N - 3) }, async (_, q) => {
          const i = q >> 1,
            s = q % 2 ? -1 : 1,
            X = atoms.map((a) => [...a]);
          X[Math.floor(i / 3)][1 + (i % 3)] += s * h;
          const F = await pool.run("column", { atoms: X, start: m.fine.pack });
          F.flat().forEach((f, j) => (K[i * N + j] -= (s * f) / (2 * h)));
          if (m.vib) m.vib.share = ++done / (2 * (N - 3));
        })
      );
      if (!this.alive(m, run, epoch) || !m.vib) return;
      for (let i = 0; i < N - 3; i++)
        for (let j = 0; j < N; j++)
          K[(N - 3 + (i % 3)) * N + j] -= K[i * N + j];
      const w = atoms.flatMap((a) =>
          [0, 0, 0].fill(1 / Math.sqrt(MASS[a[0] - 1] * AMU))
        ),
        D = new Float64Array(N * N);
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++)
          D[i * N + j] = ((K[i * N + j] + K[j * N + i]) / 2) * w[i] * w[j];
      // moving and turning as a whole costs nothing: take those directions out
      const rigid = [];
      for (let k = 0; k < 6; k++) {
        const v = new Float64Array(N);
        atoms.forEach(([, x, y, z], a) => {
          const u =
            k < 3
              ? [0, 1, 2].map((i) => +(i === k))
              : [
                  [0, -z, y],
                  [z, 0, -x],
                  [-y, x, 0],
                ][k - 3];
          for (let i = 0; i < 3; i++) v[3 * a + i] = u[i] / w[3 * a + i];
        });
        const big = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
        for (const r of rigid) {
          const d = v.reduce((s, x, i) => s + x * r[i], 0);
          for (let i = 0; i < N; i++) v[i] -= d * r[i];
        }
        const l = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
        if (l > 1e-2 * big && l > 1e-6) rigid.push(v.map((x) => x / l));
      }
      for (const r of rigid) {
        const Dr = new Float64Array(N);
        for (let i = 0; i < N; i++)
          for (let j = 0; j < N; j++) Dr[i] += D[i * N + j] * r[j];
        const rr = r.reduce((s, x, i) => s + x * Dr[i], 0);
        for (let i = 0; i < N; i++)
          for (let j = 0; j < N; j++)
            D[i * N + j] += r[i] * r[j] * rr - r[i] * Dr[j] - Dr[i] * r[j];
      }
      const [e, U] = DFTMol.eigh(D, N),
        modes = [];
      for (let k = 0; k < N; k++)
        if (Math.abs(e[k]) > 1e-9)
          modes.push({
            // cm⁻¹; an imaginary one is a way downhill
            f: Math.sign(e[k]) * Math.sqrt(Math.abs(e[k])) * 219474.6314,
            u: Array.from({ length: N }, (_, i) => U[k * N + i] * w[i]),
          });
      m.vib = { modes, show: modes.length - 1 };
    },

    // ---------------------------------------------------------------- the page's side
    step(dt) {
      this.t += dt;
      this.seen = performance.now();
      for (const m of this.mols) if (m.state === "new") this.start(m);
      // the picture glides to where the last answer put each atom
      for (const m of this.mols)
        if (m.state === "blown" && m.time < 90) this.fly(m, Math.min(dt, 0.05));
      const k = 1 - Math.exp(-dt * 7);
      for (const a of this.atoms) {
        if (a === this.held) continue;
        a.sx += k * (a.x - a.sx);
        a.sy += k * (a.y - a.sy);
        a.sz += k * (a.z - a.sz);
      }
    },
    onScreen(a, m) {
      const c = m ? this.centre(m) : [a.x, a.y, a.z],
        [r, u, f] = this.turn();
      let d = [a.sx - c[0], a.sy - c[1], a.sz - c[2]];
      const v = m?.vib?.modes?.[m.vib.show];
      if (v) {
        const i = 3 * m.atoms.indexOf(a),
          big = Math.max(...v.u.map(Math.abs)),
          s = (0.45 * Math.sin(this.t * 7)) / big;
        d = d.map((x, k) => x + s * v.u[i + k]);
      }
      const dot = (p) => d[0] * p[0] + d[1] * p[1] + d[2] * p[2];
      return [(c[0] + dot(r)) * BOHR, (c[1] + dot(u)) * BOHR, dot(f)];
    },
    molOf(a) {
      return this.mols.find((m) => m.atoms.includes(a));
    },
    pick(x, y) {
      let best = null,
        bd = Infinity;
      for (const a of this.atoms) {
        const [X, Y] = this.onScreen(a, this.molOf(a)),
          d = Math.hypot(X - x, Y - y) / BOHR;
        if (d < 1.3 && d < bd) [best, bd] = [a, d];
      }
      return best;
    },
    move(a, x, y) {
      const m = this.molOf(a);
      if (this.held !== a) {
        // while it is in the hand nothing is solved
        this.held = a;
        if (m) m.run++;
      }
      const [X, Y] = this.onScreen(a, m),
        [r, u] = this.turn(),
        dx = x / BOHR - X / BOHR,
        dy = y / BOHR - Y / BOHR;
      ["x", "y", "z"].forEach((k, i) => {
        a[k] += dx * r[i] + dy * u[i];
        a["s" + k] = a[k];
      });
      a.v = [0, 0, 0];
      clearTimeout(this.let);
      this.let = setTimeout(() => {
        this.held = null;
        for (const q of this.mols) if (q.atoms.includes(a)) q.key = "";
        this.regroup();
      }, 350);
    },
    remove(a) {
      this.atoms = this.atoms.filter((x) => x !== a);
      this.regroup();
    },
    dragLabel: () => "",
    clock() {
      if (this.mols.some((m) => m.state === "blown"))
        return "1 s on screen = 8 fs";
      return this.o.motion
        ? `${this.o.dt} fs a step`
        : "sliding to rest, not to scale in time";
    },
    env() {
      const again = () => {
        for (const m of this.mols) {
          m.old = null;
          m.time = 0;
          for (const a of m.atoms) a.v = [0, 0, 0];
          this.start(m);
        }
      };
      const look = (k) => (v) => {
        this.o[k] = v;
        clearTimeout(this.redo);
        this.redo = setTimeout(() => {
          for (const m of this.mols)
            if (
              m.state === "settled" &&
              m.mapTurn !== JSON.stringify([this.o.yaw, this.o.tip])
            )
              this.finish(m, ++m.run, this.epoch);
        }, 400);
      };
      return [
        {
          label: "let the atoms move as they would (slow)",
          check: true,
          k: "motion",
          get: () => this.o.motion,
          set: (v) => {
            this.o.motion = v;
            again();
          },
        },
        {
          label: "a step of that motion",
          min: 0.1,
          max: 3,
          step: 0.1,
          k: "dt",
          f: (v) => v.toFixed(1) + " fs",
        },
        {
          label: "turn",
          min: -180,
          max: 180,
          step: 5,
          get: () => this.o.yaw,
          set: look("yaw"),
          f: (v) => v + "°",
        },
        {
          label: "tip",
          min: -90,
          max: 90,
          step: 5,
          get: () => this.o.tip,
          set: look("tip"),
          f: (v) => v + "°",
        },
        { label: "where the electrons went", check: true, k: "cloud" },
        { label: "forces on the atoms", check: true, k: "pull" },
      ];
    },
    props(a) {
      const m = this.molOf(a),
        L = [
          {
            label: `${NAME[a.Z - 1]}, Z = ${a.Z}, ${MASS[a.Z - 1]} u`,
            note: true,
          },
        ];
      if (m?.fine && m.atoms.length > 1 && m.atoms.length <= 5)
        L.push({
          label: "find its vibrations",
          check: true,
          get: () => !!m.vib,
          set: (v) => {
            if (v && !m.vib)
              this.vibrate(m).catch(() => {
                m.vib = null;
              });
            else if (!v) m.vib = null;
          },
        });
      if (m?.fine && m.atoms.length > 1)
        for (const q of [1, 2, 4])
          L.push({
            label: `Strip ${q} electron${q > 1 ? "s" : ""} from each atom with a laser flash`,
            button: () => this.strip(m, q),
          });
      return L.filter((x) => !x.note);
    },
    fieldsOf() {
      const M = this.mols.filter((m) => m.map && m.state === "settled");
      if (!M.length) return [];
      return [
        {
          name: "E (molecule)",
          col: FIELD_E,
          f: (x, y) => {
            let ex = 0,
              ey = 0;
            for (const m of M) {
              const { x0, y0, d, nx, ny, pot } = m.map,
                c = this.centre(m),
                X = x / BOHR - c[0],
                Y = y / BOHR - c[1],
                i = (X - x0) / d,
                j = (Y - y0) / d;
              if (i > 1 && j > 1 && i < nx - 2 && j < ny - 2) {
                const p = Math.round(j) * nx + Math.round(i);
                // pot is an electron's energy, −V, so its slope is E
                ex += (pot[p + 1] - pot[p - 1]) / (2 * d);
                ey += (pot[p + nx] - pot[p - nx]) / (2 * d);
              } else {
                // far away only the dipole is left
                const [r, u] = this.turn(),
                  mu = m.R.mu,
                  a = mu[0] * r[0] + mu[1] * r[1] + mu[2] * r[2],
                  b = mu[0] * u[0] + mu[1] * u[1] + mu[2] * u[2],
                  r2 = X * X + Y * Y,
                  q = 1 / (r2 * Math.sqrt(r2)),
                  t = (3 * (a * X + b * Y)) / r2;
                ex += q * (t * X - a);
                ey += q * (t * Y - b);
              }
            }
            return [ex * AUF, ey * AUF];
          },
        },
      ];
    },
    picture(m) {
      if (PICS.get(m)?.map === m.map) return PICS.get(m).cv;
      const { nx, ny, sum } = m.map,
        cv = document.createElement("canvas");
      cv.width = nx;
      cv.height = ny;
      const g = cv.getContext("2d"),
        I = g.createImageData(nx, ny);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const v = sum[(ny - 1 - j) * nx + i],
            a = Math.min(1, Math.sqrt(Math.abs(v) / 0.09)),
            k = 4 * (j * nx + i);
          // blue where electrons gathered, orange where they left
          const [r, gg, b] = v > 0 ? [49, 104, 200] : [224, 130, 40];
          I.data.set([r, gg, b, 165 * a], k);
        }
      g.putImageData(I, 0, 0);
      PICS.set(m, { map: m.map, cv });
      return cv;
    },
    draw(c, W, H, s) {
      const P = SB.P(W, H, s),
        px = s * BOHR; // pixels a bohr
      for (const m of this.mols) {
        if (this.o.cloud && m.map && m.state === "settled" && !m.vib?.modes) {
          const { x0, y0, d, nx } = m.map,
            q = this.centre(m),
            size = d * (nx - 1),
            [X, Y] = P((q[0] + x0) * BOHR, (q[1] + y0 + size) * BOHR);
          c.imageSmoothingEnabled = true;
          c.drawImage(this.picture(m), X, Y, size * px, size * px);
        }
      }
      for (const m of this.mols) {
        const at = m.atoms.map((a) => {
          const [x, y, z] = this.onScreen(a, m);
          return [...P(x, y), z, a];
        });
        // bonds, as many lines as electron pairs are shared
        const O = m.R?.order;
        if (O && O.length === at.length)
          for (let i = 0; i < at.length; i++)
            for (let j = 0; j < i; j++) {
              const o = O[i][j];
              if (!(o > 0.25)) continue;
              const [x1, y1] = at[i],
                [x2, y2] = at[j],
                l = Math.hypot(x2 - x1, y2 - y1) || 1,
                n = Math.max(1, Math.round(o)),
                ux = (-(y2 - y1) / l) * px * 0.34,
                uy = ((x2 - x1) / l) * px * 0.34;
              c.strokeStyle = `rgba(45,55,72,${Math.min(0.85, 0.25 + 0.6 * o)})`;
              c.lineWidth = Math.max(1.5, px * 0.16);
              c.beginPath();
              for (let k = 0; k < n; k++) {
                const f = k - (n - 1) / 2;
                c.moveTo(x1 + f * ux, y1 + f * uy);
                c.lineTo(x2 + f * ux, y2 + f * uy);
              }
              c.stroke();
              const len =
                Math.hypot(
                  m.atoms[i].x - m.atoms[j].x,
                  m.atoms[i].y - m.atoms[j].y,
                  m.atoms[i].z - m.atoms[j].z
                ) / ANG;
              if (px > 14 && m.state === "settled" && at.length < 7)
                SB.text(
                  c,
                  `${len.toFixed(3)} Å`,
                  (x1 + x2) / 2 + ux * 3.2,
                  (y1 + y2) / 2 + uy * 3.2 + 4,
                  "#4a5568",
                  11,
                  "center"
                );
            }
        for (const [x, y, , a] of at.sort((p, q) => p[2] - q[2])) {
          const r = px * (0.42 + 0.22 * Math.min(3.6, radius(a.Z)));
          SB.disc(
            c,
            x,
            y,
            r,
            [lighter(colour(a.Z)), colour(a.Z)],
            this.sel === a ? "#d53f8c" : null
          );
          if (SB.show.labels && r > 6) {
            c.fillStyle = "#fff";
            c.font = `600 ${Math.min(17, r * 0.95)}px system-ui`;
            c.textAlign = "center";
            c.fillText(a.k, x, y + Math.min(17, r * 0.95) * 0.36);
          }
          const i = m.atoms.indexOf(a),
            q = m.state === "blown" ? a.Q : m.R?.q?.[i];
          if (q !== undefined && Math.abs(q) > 0.03 && m.atoms.length > 1)
            SB.text(
              c,
              `${q > 0 ? "+" : "−"}${Math.abs(q).toFixed(2)} e`,
              x + r + 3,
              y - r + 2,
              q > 0 ? "#b45309" : "#1d4ed8",
              11
            );
          const F = m.F?.[i];
          if (
            this.o.pull &&
            F &&
            (m.state === "solving" || m.state === "blown") &&
            Math.hypot(...F) > 2e-3
          ) {
            const [e, u] = this.turn(),
              fx = F[0] * e[0] + F[1] * e[1] + F[2] * e[2],
              fy = F[0] * u[0] + F[1] * u[1] + F[2] * u[2],
              n = Math.hypot(fx, fy),
              l = Math.min(60, 14 + 160 * n);
            if (n > 1e-3)
              SB.arrow(c, x, y, x + (l * fx) / n, y - (l * fy) / n, "#c53030");
          }
        }
        const low = Math.max(...at.map((p) => p[1])),
          mid = at.reduce((t, p) => t + p[0], 0) / at.length,
          say = {
            solving: m.count
              ? `solving, step ${m.count}${m.pace > 3 ? `, ${m.pace.toFixed(0)} s a step` : ""}`
              : "solving",
            settled: "",
            blown: `${(m.time ?? 0).toFixed(1)} fs after the flash`,
            failed: "no answer found",
            big: `over ${LIMIT} atoms: too many to solve here`,
          }[m.state];
        SB.text(c, m.name, mid, low + 2.1 * px + 14, "#1a202c", 15, "center");
        if (say)
          SB.text(c, say, mid, low + 2.1 * px + 30, "#718096", 11, "center");
      }
    },
    readout() {
      const row = (a, b) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`;
      if (!this.mols.length)
        return `<p class="note">Put any elements near each other. Nothing here knows which compounds exist: what forms, its shape and its numbers come from solving for the electrons.</p>`;
      const pickd = this.sel && this.molOf(this.sel),
        list = pickd ? [pickd] : this.mols.slice(0, 4);
      return list
        .map((m) => {
          const R = m.R,
            n = m.atoms.length;
          let h = `<h3 class="nm">${m.name}</h3>`;
          if (m.state === "big")
            return `${h}<p class="note">More than ${LIMIT} atoms: too many to solve here.</p>`;
          if (m.state === "failed")
            return `${h}<p class="note">No answer: ${m.why}</p>`;
          if (m.state === "blown") {
            const { U } = this.push(m),
              E = m.atoms.map(
                (a) =>
                  (MASS[a.Z - 1] *
                    AMU *
                    (a.v[0] ** 2 + a.v[1] ** 2 + a.v[2] ** 2) *
                    EV) /
                  2
              ),
              K = E.reduce((t, x) => t + x, 0);
            h += `<table>${row("time since the flash", `${m.time.toFixed(1)} fs`)}`;
            h += row("energy the charges held", `${(m.E0 * EV).toFixed(1)} eV`);
            h += row("already in motion", `${K.toFixed(1)} eV`);
            h += row(
              "energy kept, off by",
              ((K + U * EV) / (m.E0 * EV) - 1).toExponential(0)
            );
            m.atoms.slice(0, 6).forEach((a, i) => {
              h += row(
                `${a.k}<sup>${a.Q > 1 ? a.Q : ""}+</sup>`,
                `${E[i].toFixed(1)} eV, ${SB.si(Math.hypot(...a.v) * 2.18769e6, "m/s")}`
              );
            });
            return `${h}</table><p class="note">Each atom is a point charge at the place it had in the molecule. That is how real experiments read a molecule's shape from its pieces; with few electrons gone the remaining bonds would still hold a little.</p>`;
          }
          if (!R) return `${h}<p class="note">Solving…</p>${this.atSight(m)}`;
          h += "<table>";
          if (n > 1) {
            // the rough grid of the way there is not good enough to quote
            if (m.fine && R.ok !== false) {
              h += row("energy holding it together", `${m.bind.toFixed(2)} eV`);
              h += row(
                "the same for a mole",
                `${(m.bind * 96.4853).toFixed(0)} kJ`
              );
            }
            const b = [];
            for (let i = 0; i < n; i++)
              for (let j = 0; j < i; j++)
                if (R.order[i][j] > 0.25)
                  b.push([
                    `${m.atoms[j].k}–${m.atoms[i].k}`,
                    Math.hypot(
                      m.atoms[i].x - m.atoms[j].x,
                      m.atoms[i].y - m.atoms[j].y,
                      m.atoms[i].z - m.atoms[j].z
                    ) / ANG,
                    R.order[i][j],
                  ]);
            for (const [t, l, o] of b.slice(0, 6))
              h += row(
                `${t}, length and bond order`,
                `${l.toFixed(3)} Å, ${o.toFixed(2)}`
              );
            for (const [t, v] of this.angles(m)) h += row(`angle ${t}`, v);
            h += row(
              "dipole moment",
              `${(Math.hypot(...R.mu) * DEBYE).toFixed(2)} D`
            );
          }
          const s = Math.abs(R.spin);
          h += row(
            "unpaired electrons",
            s < 0.05 ? "none" : `${+s.toFixed(1)}: magnetic`
          );
          if (R.lumo !== undefined)
            h += row(
              "gap between filled and empty levels",
              `${((R.lumo - R.homo) * EV).toFixed(2)} eV`
            );
          if (m.ion) {
            if (m.ion.take > 0)
              h += row("to take an electron", `${m.ion.take.toFixed(2)} eV`);
            h += row(
              "gained by adding one",
              m.ion.give === null
                ? "did not settle"
                : m.ion.give > 0.05
                  ? `${m.ion.give.toFixed(2)} eV`
                  : "nothing"
            );
          }
          if (m.vib?.modes) {
            const Z0 =
              m.vib.modes.reduce((t, x) => t + Math.max(0, x.f), 0) / 2;
            h += row(
              "vibrations",
              m.vib.modes
                .map((x) =>
                  x.f < 0 ? `${(-x.f).toFixed(0)}i` : x.f.toFixed(0)
                )
                .join(", ") + " cm⁻¹"
            );
            h += row(
              "energy it keeps at 0 K",
              `${(Z0 / 8065.544).toFixed(3)} eV`
            );
          } else if (m.vib)
            h += row("vibrations", `${(100 * m.vib.share).toFixed(0)} % done`);
          if (this.o.motion && m.time)
            h += row(
              "time, and energy of motion",
              `${m.time.toFixed(1)} fs, ${(m.kin ?? 0).toFixed(3)} eV`
            );
          h += "</table>";
          if (m.unsure)
            h += `<p class="note">In ${m.unsure} of the ${m.count} steps the electrons did not settle, so the forces of those steps are a guess.</p>`;
          if (m.state === "solving")
            h += `<p class="note">Step ${m.count}: largest force ${m.top ? (m.top * 82.387).toFixed(2) + " nN" : "…"}</p>`;
          else if (R.ok === false)
            h += `<p class="note">The electrons did not settle on one pattern: two of them are too close in energy for this method. The picture is a guess, so no energies are given.</p>`;
          else if (m.rough)
            h += `<p class="note">It had not quite come to rest.</p>`;
          if (R.basis)
            h += `<p class="note">${R.basis} orbitals, ${R.points.toLocaleString("en")} grid points.</p>`;
          return h + this.atSight(m);
        })
        .join("");
    },
    /** measured facts of the elements, and what they alone foretell (elements.js) */
    atSight(m) {
      const row = (a, b) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`,
        sign = (n) => (n > 0 ? "+" : "−") + Math.abs(n),
        kinds = [...new Set(m.atoms.map((a) => a.Z))].sort(
          (a, b) => (Elements.of(a).en ?? 9) - (Elements.of(b).en ?? 9)
        );
      if (kinds.length === 1 && m.atoms.length === 1) {
        const e = Elements.of(kinds[0]);
        return `<p class="note">Measured</p><table>${[
          e.en && row("electronegativity", e.en.toFixed(2)),
          row("takes to lose an electron", `${e.ie.toFixed(2)} eV`),
          row(
            "gains by adding one",
            e.ea === null
              ? "not known"
              : e.ea
                ? `${e.ea.toFixed(3)} eV`
                : "nothing: it cannot hold one more"
          ),
          row("radius in a single bond", `${(e.r / 100).toFixed(2)} Å`),
          e.ox.length && row("usual charges", e.ox.map(sign).join(", ")),
          e.melt && row("melts at", `${e.melt} K`),
          e.boil &&
            row(
              // carbon and arsenic have no liquid at the pressure of air
              e.melt || kinds[0] === 2
                ? "boils at"
                : "turns straight to gas at",
              `${e.boil} K`
            ),
          kinds[0] === 6 && row("melts only above", "10.8 MPa, near 4600 K"),
        ]
          .filter(Boolean)
          .join("")}</table>`;
      }
      let h = "";
      for (let i = 0; i < kinds.length; i++)
        for (
          let j = i;
          j < kinds.length && h.split("<table>").length < 5;
          j++
        ) {
          const [a, b] = [kinds[i], kinds[j]];
          if (a === b && m.atoms.filter((x) => x.Z === a).length < 2) continue;
          // only those that really touch, once the electrons have been solved for
          if (
            m.fine &&
            !m.atoms.some((x, p) =>
              m.atoms.some(
                (y, q) =>
                  p !== q && x.Z === a && y.Z === b && m.R.order[p][q] > 0.25
              )
            )
          )
            continue;
          const p = Elements.pair(a, b),
            made = (p.compounds ?? [])
              .slice(0, 4)
              .map((c) =>
                formula([...Array(c.of[0]).fill(a), ...Array(c.of[1]).fill(b)])
              );
          h += `<table>${row(`<b>${SYM[a - 1]} with ${SYM[b - 1]}</b>`, p.kind === "none" ? "nothing" : p.kind)}`;
          if (p.kind !== "none") {
            if (p.d > 0.05)
              h += row(
                "share of ionic character",
                `${(100 * p.ionic).toFixed(0)} %, ${p.minus} negative`
              );
            h += row("single bond, length", `${p.length.toFixed(2)} Å`);
            if (p.energy)
              h += row(
                "single bond, strength",
                `${(p.energy / 96.485).toFixed(1)} eV, ${p.energy.toFixed(0)} kJ/mol`
              );
            if (made.length)
              h += row("compounds whose charges balance", made.join(", "));
          }
          h += "</table>";
        }
      return (
        h &&
        `<p class="note"><b>At first sight</b>, from the elements alone: lengths within about 2 %, strengths 6 %, for single bonds. Double and triple bonds are shorter and stronger.</p>${h}`
      );
    },
    angles(m) {
      const O = m.R.order,
        n = m.atoms.length,
        out = new Map();
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++)
          for (let k = 0; k < i; k++) {
            if (i === j || k === j || !(O[i][j] > 0.25) || !(O[k][j] > 0.25))
              continue;
            const v = [i, k].map((q) =>
                ["x", "y", "z"].map((c) => m.atoms[q][c] - m.atoms[j][c])
              ),
              c =
                (v[0][0] * v[1][0] + v[0][1] * v[1][1] + v[0][2] * v[1][2]) /
                Math.hypot(...v[0]) /
                Math.hypot(...v[1]),
              t = `${m.atoms[k].k}–${m.atoms[j].k}–${m.atoms[i].k}`;
            if (!out.has(t)) out.set(t, []);
            out
              .get(t)
              .push((Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI);
          }
      return [...out].slice(0, 4).map(([t, a]) => {
        const lo = Math.min(...a),
          hi = Math.max(...a);
        return [
          t,
          hi - lo < 1
            ? `${((lo + hi) / 2).toFixed(1)}°`
            : `${lo.toFixed(1)}° to ${hi.toFixed(1)}°`,
        ];
      });
    },
    eqs() {
      return [
        [
          "Every electron, in the field of the nuclei and of all the others (Kohn–Sham)",
          "\\left(-\\frac{\\hbar^{2}}{2m_{e}}\\nabla^{2}+v_{\\mathrm{nuc}}+v_{\\mathrm{H}}+v_{\\mathrm{xc}}\\right)\\psi_{i}=\\varepsilon_{i}\\psi_{i}",
        ],
        [
          "The density they make, which sets that field again",
          "n\\left(\\vec{r}\\right)=\\sum_{i}f_{i}\\left|\\psi_{i}\\left(\\vec{r}\\right)\\right|^{2},\\qquad\\nabla^{2}v_{\\mathrm{H}}=-\\frac{e^{2}}{\\varepsilon_{0}}n",
        ],
        [
          "Exchange and correlation, from a uniform gas of the same density",
          "E_{\\mathrm{xc}}=\\int n\\,\\varepsilon_{\\mathrm{xc}}\\left(n_{\\uparrow},n_{\\downarrow}\\right)d^{3}r",
        ],
        [
          "What holds it together, with the slope of the density added (RPBE)",
          "D=\\sum_{A}E_{A}-E,\\qquad E_{\\mathrm{xc}}=\\int f\\left(n_{\\uparrow},n_{\\downarrow},\\nabla n_{\\uparrow},\\nabla n_{\\downarrow}\\right)d^{3}r",
        ],
        [
          "At first sight: the strength of a shared bond, from the like ones (Pauling)",
          "D_{AB}\\approx\\sqrt{D_{AA}D_{BB}}+\\left(\\chi_{A}-\\chi_{B}\\right)^{2}\\cdot96.5\\,\\mathrm{kJ/mol}",
        ],
        [
          "At first sight: the share of ionic character",
          "1-e^{-\\left(\\chi_{A}-\\chi_{B}\\right)^{2}/4}",
        ],
        ...(this.mols.some((m) => m.state === "blown")
          ? [
              [
                "Bare charges flying apart",
                "M_{i}\\ddot{\\vec{R}}_{i}=\\sum_{j\\ne i}\\frac{Q_{i}Q_{j}}{4\\pi\\varepsilon_{0}}\\frac{\\vec{R}_{i}-\\vec{R}_{j}}{\\left|\\vec{R}_{i}-\\vec{R}_{j}\\right|^{3}}",
              ],
            ]
          : []),
        [
          "What pulls on nucleus A",
          "\\vec{F}_{A}=-\\frac{\\partial E}{\\partial\\vec{R}_{A}}",
        ],
      ];
    },
  };
  const ring = (k, r, n, Z0, turn = 0) => {
    B.clear();
    B.place(Z0, 0, 0);
    for (let i = 0; i < n; i++) {
      const a = turn + (2 * Math.PI * i) / n;
      B.place(k, r * 1e-10 * Math.cos(a), r * 1e-10 * Math.sin(a));
    }
  };
  B.presets = [
    ["Boron and fluorine", () => ring("F", 1.7, 3, "B", 0.3)],
    [
      "Hydrogen and oxygen",
      () => {
        B.clear();
        B.place("O", 0, 0);
        B.place("H", 1.3e-10, 0.5e-10);
        B.place("H", -1.2e-10, 0.6e-10);
      },
    ],
    ["Carbon and hydrogen", () => ring("H", 1.4, 4, "C", 0.4)],
    [
      "Salt",
      () => {
        B.clear();
        B.place("Na", -1.5e-10, 0);
        B.place("Cl", 1.4e-10, 0.1e-10);
      },
    ],
    [
      "Two of a kind",
      () => {
        B.clear();
        for (const [k, y] of [
          ["N", 3e-10],
          ["O", 0],
          ["He", -3e-10],
        ]) {
          B.place(k, -0.7e-10, y);
          B.place(k, 0.7e-10, y);
        }
      },
    ],
    [
      "Ammonia and hydrogen chloride",
      () => {
        ring("H", 1.05, 3, "N", 1.9);
        B.place("H", 2.1e-10, 0.2e-10);
        B.place("Cl", 3.4e-10, 0.25e-10);
      },
    ],
    [
      "Iron and oxygen",
      () => {
        B.clear();
        B.place("Fe", -0.9e-10, 0);
        B.place("O", 0.9e-10, 0.1e-10);
      },
    ],
    [
      "Gold pair",
      () => {
        B.clear();
        B.place("Au", -1.5e-10, 0);
        B.place("Au", 1.4e-10, 0);
      },
    ],
  ];
  B.sizeOf = (k) => SYM.includes(k) && radius(SYM.indexOf(k) + 1) * BOHR;
  /**
   * Where an atom held at x, y is put down: near another (s: the glass's points to a metre) it goes to
   * where a bond would hold it, a tenth further out, and slides to its rest from there.
   */
  B.meets = (k, x, y, s) => {
    if (!SYM.includes(k)) return null;
    let best = null;
    for (const a of B.atoms) {
      const [X, Y] = B.onScreen(a, B.molOf(a)),
        d = Math.hypot(x - X, y - Y),
        R = (radius(a.Z) + radius(SYM.indexOf(k) + 1)) * BOHR;
      if (d < Math.max(1.9 * R, 30 / s) && !(best?.d < d))
        best = { d, X, Y, R, name: a.k };
    }
    if (!best || best.d < 0.05 * best.R) return null;
    const f =
      Math.max(0.75, Math.min(1.1, best.d / best.R)) * (best.R / best.d);
    return {
      x: best.X + (x - best.X) * f,
      y: best.Y + (y - best.Y) * f,
      to: [best.X, best.Y],
      say: `bonds to ${best.name}`,
    };
  };
  B.look = (k) => {
    const Z = SYM.indexOf(k) + 1;
    return Z ? [lighter(colour(Z)), colour(Z)] : null;
  };
  SB.chem = B;
})();
