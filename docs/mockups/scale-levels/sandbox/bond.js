// Quantum, in one dimension: one particle's wavefunction ψ(x, t) under any potential you build from
// pieces. Schrödinger's equation is stepped by the split-step Fourier method (Strang splitting; the
// kinetic part is exact in Fourier space). Packets that reach either edge are absorbed and counted,
// so reflection and transmission are measured; for one simple piece they are checked against the
// exact formula averaged over the packet's own spread of momenta. Atomic units inside.
(() => {
  const EH = 27.211386245988, // Hartree in eV
    TAU = 2.4188843265857e-17, // atomic unit of time, s
    NM = 1e-9 / A0, // a0 per nm
    N = 2048;
  const MASS = {
    e: [1, "electron"],
    mu: [206.768283, "muon"],
    p: [1836.15267343, "proton"],
    n: [1838.68366173, "neutron"],
  };
  const fftPlan = (() => {
    const lev = Math.log2(N),
      cos = new Float64Array(N / 2),
      sin = new Float64Array(N / 2),
      rev = new Uint32Array(N);
    for (let i = 0; i < N / 2; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / N);
      sin[i] = Math.sin((2 * Math.PI * i) / N);
    }
    for (let i = 0; i < N; i++) {
      let r = 0;
      for (let b = 0; b < lev; b++) r |= ((i >> b) & 1) << (lev - 1 - b);
      rev[i] = r;
    }
    return { cos, sin, rev };
  })();
  function fft(re, im, inv) {
    const { cos, sin, rev } = fftPlan;
    for (let i = 0; i < N; i++) {
      const j = rev[i];
      if (j > i) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let size = 2; size <= N; size *= 2) {
      const half = size / 2,
        st = N / size;
      for (let i = 0; i < N; i += size)
        for (let j = 0; j < half; j++) {
          const k = j * st,
            wr = cos[k],
            wi = inv ? sin[k] : -sin[k],
            a = i + j,
            b = a + half,
            tr = re[b] * wr - im[b] * wi,
            ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
    }
    if (inv)
      for (let i = 0; i < N; i++) {
        re[i] /= N;
        im[i] /= N;
      }
  }
  const PIECE = {
    barrier: { name: "Barrier", d: { w: 0.15, V: 6 } },
    well: { name: "Square well", d: { w: 0.6, V: -8 } },
    step: { name: "Step up", d: { V: 3 } },
    harm: { name: "Harmonic well (spring)", d: { hw: 1.5 } },
    morse: { name: "Morse well (a chemical bond)", d: { D: 4.75, a: 19.4 } },
    spike: { name: "Thin spike (nearly a δ)", d: { w: 0.012, V: 80 } },
    dwell: { name: "Double well", d: { w: 0.35, sep: 0.5, V: -6 } },
    atom: { name: "1D atom (soft Coulomb)", d: { Z: 1 } },
    ramp: { name: "Electric field region", d: { w: 2, F: 2 } },
    lattice: {
      name: "Crystal lattice (Kronig–Penney)",
      d: { n: 8, per: 0.25, w: 0.08, V: 5 },
    },
    wall: { name: "Hard wall", d: { w: 0.05, V: 1000 } },
    absorb: { name: "Absorber (a counter)", d: { w: 0.4 } },
    detect: { name: "Detector window", d: { w: 0.3 } },
  };
  Object.assign(PIECE, SB.more?.bond.pieces);
  Object.assign(MASS, SB.more?.bond.masses);
  /** the middles of N equal cells of a box from −L/2 to L/2 */
  const points = (L) =>
    Float64Array.from({ length: N }, (_, i) => -L / 2 + (i + 0.5) * (L / N));
  const EDGE = 0.12; // the share of the box that each absorbing edge takes
  // pieces that jump from one height to another at a point
  const SHARP = new Set(
    "barrier well wall spike step dwell lattice down res tri bounce messy quasi".split(
      " "
    )
  );
  const BO = {
    name: "Bond",
    view: 4e-9,
    o: { warp: 0.5, mass: "e", re: true, pE: 5, pw: 0.1 },
    pieces: [],
    t: 0,
    items: [
      ...Object.entries(PIECE).map(([k, v]) => ({
        k,
        name: v.name,
        g:
          v.g ??
          (["absorb", "detect"].includes(k) ? "Measuring" : "Potential pieces"),
        help: v.help ?? "tap where it goes along the line",
      })),
      {
        k: "packet",
        name: "Wave packet",
        g: "The particle",
        help: "tap: moves to the right with the energy set above; drag: sideways sets its direction and energy",
      },
      {
        k: "ground",
        name: "Ground state of what is here",
        g: "The particle",
        help: "ψ becomes the lowest eigenstate",
      },
      {
        k: "first",
        name: "First excited state",
        g: "The particle",
        help: "ψ becomes the next eigenstate",
      },
      {
        k: "mix",
        name: "Ground + first excited, mixed",
        g: "The particle",
        help: "a superposition: it sloshes, or tunnels back and forth",
      },
    ],
    clock() {
      return `1 s on screen = ${SB.si(this.o.warp * (this.pace ?? 1) * 1e-15, "s")}${SB.late(this)}`;
    },
    env() {
      return [
        {
          label: "time warp (fs per second)",
          min: 0.01,
          max: 1000,
          log: true,
          k: "warp",
          f: (v) => SB.si(v * 1e-15, "s"),
        },
        {
          label: "the particle",
          select: Object.entries(MASS).map(([k, v]) => [k, v[1]]),
          k: "mass",
          reset: false,
          set: (v) => {
            this.o.mass = v;
            this.build();
          },
        },
        {
          label: "box width (resets $\\psi$)",
          min: 0.5e-9,
          max: 40e-9,
          log: true,
          get: () => this.view,
          set: (v) => {
            this.view = v;
            this.grid();
          },
          f: (v) => SB.si(v, "m"),
        },
        { label: "draw $\\mathrm{Re}\\,\\psi$ too", check: true, k: "re" },
      ];
    },
    m() {
      return MASS[this.o.mass][0];
    },
    grid() {
      this.L = this.view / A0;
      this.dx = this.L / N;
      this.x = points(this.L);
      this.re = new Float64Array(N);
      this.im = new Float64Array(N);
      this.fresh();
      this.owe = this.left = 0;
      this.pace = 1;
      this.t = 0;
      this.launched = null;
      this.build();
    },
    clear() {
      this.pieces = [];
      this.grid();
    },
    /*
     * From a file. What counts is the box, the wave on it, the counters and the pieces; the line of
     * points and all that is worked out from it are made again here, never taken from the file.
     * That the wave fits this box was asked before (save-check.js).
     *
     * Files from before versions: a measurement made the wave whole again but let the counters
     * stand, so both together could be more than one particle. The wave is right; such counters
     * tell nothing any more, and start anew.
     */
    opened(old) {
      this.L = this.view / A0;
      this.dx = this.L / N;
      this.x = points(this.L);
      if (old && LevelFile.balance(this.norm(), this)) this.fresh();
      const no = this.pieces.find((p) => !Object.hasOwn(PIECE, p?.k));
      if (no) throw Error("a piece in it is not known here");
      const eig = this.eig;
      this.build();
      this.eig = eig;
    },
    V0(p, x) {
      // one piece's potential in hartree at x (a0); its parameters are in eV and nm
      const X = x / NM - p.x,
        e = (v) => v / EH;
      if (PIECE[p.k].V) return e(PIECE[p.k].V(p, X, this.m()));
      switch (p.k) {
        case "barrier":
        case "well":
        case "wall":
        case "spike":
          return Math.abs(X) < p.w / 2 ? e(p.V) : 0;
        case "step":
          return X > 0 ? e(p.V) : 0;
        case "harm": {
          const w = p.hw / EH; // ħω in hartree, ω in atomic units
          return 0.5 * this.m() * w * w * (X * NM) ** 2;
        }
        case "morse":
          return e(p.D) * (1 - Math.exp((-p.a / 10) * X * 10)) ** 2 - e(p.D);
        case "dwell":
          return Math.abs(Math.abs(X) - p.sep / 2) < p.w / 2 ? e(p.V) : 0;
        case "atom":
          return -p.Z / Math.sqrt((X * NM) ** 2 + 2);
        case "ramp":
          return e(p.F * Math.max(-p.w / 2, Math.min(p.w / 2, X))); // an electron's energy eFx, flat outside the plates
        case "lattice": {
          const u = X / p.per + p.n / 2;
          if (u < 0 || u > p.n) return 0;
          return Math.abs(u - Math.floor(u) - 0.5) * p.per < p.w / 2
            ? e(p.V)
            : 0;
        }
      }
      return 0;
    },
    /*
     * One piece on the whole line. A sharp edge falls somewhere inside a cell; that cell gets the
     * mean over its width, or a barrier would be wrong by up to a cell and a thin one be missed.
     */
    lay(p) {
      if (!SHARP.has(p.k)) return this.x.map((x) => this.V0(p, x));
      const n = 32;
      return this.x.map((x) => {
        const a = this.V0(p, x - 0.4999 * this.dx),
          b = this.V0(p, x + 0.4999 * this.dx);
        if (a === b && !(p.w * NM < this.dx)) return this.V0(p, x);
        let s = 0;
        for (let j = 0; j < n; j++)
          s += this.V0(p, x + ((j + 0.5) / n - 0.5) * this.dx);
        return s / n;
      });
    },
    build() {
      if (!this.x) return;
      this.eig = null; // other pieces, other levels
      const m = this.m();
      this.V = new Float64Array(N);
      for (const p of this.pieces) {
        const v = this.lay(p);
        for (let i = 0; i < N; i++) this.V[i] += v[i];
      }
      if (this.from) for (let i = 0; i < N; i++) this.V[i] += this.from[i];
      /*
       * Absorbers: the box edges always, and any absorber pieces. At the edges it is Manolopoulos's
       * layer (J. Chem. Phys. 117, 9552, 2002): it grows without limit at the edge itself, so no
       * part of the wave passes it and comes in again on the other side to be counted there. In
       * its shape c is fixed by the equation; the layer's width sets the slowest wave, kmin, that
       * it takes with less than a hundredth thrown back.
       */
      this.W = new Float64Array(N);
      this.side = new Int8Array(N);
      const edge = EDGE * this.L,
        c = 2.62206,
        kmin = c / (0.4 * edge),
        y = (u) =>
          (1 - 16 / c ** 3) * u -
          ((1 - 17 / c ** 3) / c ** 2) * u ** 3 +
          4 / (c - u) ** 2 -
          4 / (c + u) ** 2;
      for (let i = 0; i < N; i++) {
        const x = this.x[i],
          d = Math.min(x + this.L / 2, this.L / 2 - x);
        if (d < edge) {
          this.W[i] = ((kmin * kmin) / (2 * m)) * y((c * (edge - d)) / edge);
          this.side[i] = x < 0 ? -1 : 1;
        }
        for (const p of this.pieces)
          if (p.k === "absorb" && Math.abs(x / NM - p.x) < p.w / 2) {
            this.W[i] += 0.1 * (1 - ((2 * (x / NM - p.x)) / p.w) ** 2);
            this.side[i] = 2;
          }
      }
      this.kk = Float64Array.from(
        { length: N },
        (_, j) => (2 * Math.PI * (j < N / 2 ? j : j - N)) / this.L
      );
      this.dt = 0.02 * Math.max(1, Math.sqrt(m));
      const dt = this.dt;
      this.kc = new Float64Array(N);
      this.ks = new Float64Array(N);
      for (let j = 0; j < N; j++) {
        const ph = (-(this.kk[j] ** 2) / (2 * m)) * dt;
        this.kc[j] = Math.cos(ph);
        this.ks[j] = Math.sin(ph);
      }
      this.turns();
      this.wa = Float64Array.from(this.W, (w) => Math.exp((-w * dt) / 2));
    },
    /** how far each point's phase turns in half a step */
    turns() {
      const h = -this.dt / 2;
      this.vc = Float64Array.from(this.V, (v) => Math.cos(v * h));
      this.vs = Float64Array.from(this.V, (v) => Math.sin(v * h));
    },
    /** the charge of what runs on the line, in e */
    charge() {
      return { e: -1, mu: -1, p: 1, n: 0 }[this.o.mass];
    },
    /**
     * Charges that stand beside the line (cross.js) add their Coulomb energy to V, softened as the
     * line's own soft atom is: all = [x, y, z, charge], in a₀ from the middle of the line.
     */
    beside(all) {
      if (!this.x) this.grid();
      const q = this.charge(),
        was = this.from;
      if (!q || !all.length) {
        if (!was) return;
        this.from = null;
        return this.build();
      }
      // smooth on the scale of a₀: worked out at every eighth point, straight in between
      const K = 8,
        n = N / K,
        c = new Float64Array(n + 1);
      for (let i = 0; i <= n; i++) {
        const x = this.x[0] + i * K * this.dx;
        for (const [X, Y, Z, Q] of all)
          c[i] += (q * Q) / Math.sqrt((x - X) ** 2 + Y * Y + Z * Z + 2);
      }
      if (was && c.every((v, i) => Math.abs(v - this.fromC?.[i]) < 1e-7))
        return;
      this.fromC = c;
      this.from = Float64Array.from({ length: N }, (_, i) => {
        const j = Math.floor(i / K),
          f = i / K - j;
        return c[j] * (1 - f) + c[j + 1] * f;
      });
      for (let i = 0; i < N; i++)
        this.V[i] += this.from[i] - (was ? was[i] : 0);
      this.eig = null;
      this.turns();
    },
    halfV() {
      const { re, im, vc, vs, wa, side } = this;
      for (let i = 0; i < N; i++) {
        if (wa[i] < 1) {
          const before = re[i] * re[i] + im[i] * im[i],
            lost = before * (1 - wa[i] * wa[i]) * this.dx;
          if (side[i] === -1) this.absL += lost;
          else if (side[i] === 1) this.absR += lost;
          else this.absM += lost;
        }
        const a = re[i] * vc[i] - im[i] * vs[i],
          b = re[i] * vs[i] + im[i] * vc[i];
        re[i] = a * wa[i];
        im[i] = b * wa[i];
      }
    },
    /*
     * Asked for = done + owed (less than one step) + left out. Only steps that were taken pay the
     * debt; what a frame has no time for is written down in `left`, and the clock says so.
     */
    step(dt) {
      if (!this.re) this.grid();
      const asked = (dt * this.o.warp * 1e-15) / TAU / this.dt;
      // time too short for a whole step is kept for the next frame, so a slow clock still runs true
      this.owe = (this.owe || 0) + asked;
      const steps = Math.floor(this.owe + 1e-9);
      const { re, im, kc, ks } = this;
      const t0 = performance.now();
      let done = 0;
      for (; done < steps; done++) {
        // a frame budget: past 14 ms the clock runs slower rather than the page stuttering
        if ((done & 7) === 7 && performance.now() - t0 > (SB.slice ?? 14))
          break;
        this.halfV();
        fft(re, im, false);
        for (let j = 0; j < N; j++) {
          const a = re[j] * kc[j] - im[j] * ks[j];
          im[j] = re[j] * ks[j] + im[j] * kc[j];
          re[j] = a;
        }
        fft(re, im, true);
        this.halfV();
        this.t += this.dt;
      }
      this.owe = Math.max(0, this.owe - steps);
      this.left = (this.left || 0) + steps - done;
      if (steps) SB.kept(this, done / steps);
    },
    /** a new run: nothing has been absorbed or found yet */
    fresh() {
      this.absL = this.absR = this.absM = 0;
      this.led = null;
    },
    norm() {
      let n = 0;
      for (let i = 0; i < N; i++) n += this.re[i] ** 2 + this.im[i] ** 2;
      return n * this.dx;
    },
    renorm() {
      const n = Math.sqrt(this.norm());
      if (!n) return;
      for (let i = 0; i < N; i++) {
        this.re[i] /= n;
        this.im[i] /= n;
      }
    },
    eigen(k) {
      // the k-th eigenstate of the finite-difference Hamiltonian: Sturm bisection, then inverse iteration
      const m = this.m(),
        d = Float64Array.from(this.V, (v) => v + 1 / (m * this.dx * this.dx)),
        e = -1 / (2 * m * this.dx * this.dx),
        count = (lam) => {
          let c = 0,
            q = d[0] - lam;
          if (q < 0) c++;
          for (let i = 1; i < N; i++) {
            q = d[i] - lam - (e * e) / (q || 1e-300);
            if (q < 0) c++;
          }
          return c;
        };
      let lo = Math.min(...this.V) - 1,
        hi = Math.max(...this.V) + 4 / (m * this.dx * this.dx);
      for (let it = 0; it < 200; it++) {
        const mid = (lo + hi) / 2;
        if (count(mid) > k) hi = mid;
        else lo = mid;
      }
      const lam = (lo + hi) / 2 + 1e-12;
      let v = new Float64Array(N).fill(1);
      for (let it = 0; it < 4; it++) {
        // solve (H − λ)w = v with the Thomas algorithm
        const c2 = new Float64Array(N),
          r = new Float64Array(N);
        let b = d[0] - lam;
        c2[0] = e / b;
        r[0] = v[0] / b;
        for (let i = 1; i < N; i++) {
          b = d[i] - lam - e * c2[i - 1];
          c2[i] = e / b;
          r[i] = (v[i] - e * r[i - 1]) / b;
        }
        for (let i = N - 2; i >= 0; i--) r[i] -= c2[i] * r[i + 1];
        const s = Math.sqrt(r.reduce((a, x) => a + x * x, 0) * this.dx);
        v = r.map((x) => x / s);
      }
      return { E: lam, v };
    },
    dragE(dx) {
      return 40 * (Math.abs(dx) / (this.view / 2)) ** 2; // eV
    },
    dragLabel(dx) {
      return `E = ${this.dragE(dx).toFixed(2)} eV`;
    },
    place(k, x, y, dx, dy, dragged) {
      const X = x / 1e-9;
      if (PIECE[k]) {
        this.pieces.push({ k, x: X, ...structuredClone(PIECE[k].d) });
        this.build();
        if (k === "detect") this.pieces[this.pieces.length - 1].msg = "";
      } else if (k === "packet") {
        const E = dragged ? this.dragE(dx) : this.o.pE,
          dir = dragged ? Math.sign(dx) || 1 : 1;
        this.addPacket(X, this.o.pw, E, dir);
      } else if (k === "ground" || k === "first" || k === "mix") {
        const a = this.eigen(0),
          b = this.eigen(1);
        for (let i = 0; i < N; i++) {
          this.re[i] =
            k === "ground"
              ? a.v[i]
              : k === "first"
                ? b.v[i]
                : (a.v[i] + b.v[i]) / Math.SQRT2;
          this.im[i] = 0;
        }
        this.renorm();
        this.fresh();
        this.eig = [a.E, b.E];
        this.launched = null;
      }
    },
    addPacket(X, s, E, dir) {
      const k0 = dir * Math.sqrt(2 * this.m() * (E / EH)),
        x0 = X * NM,
        sx = s * NM;
      const had = this.norm() > 1e-9;
      for (let i = 0; i < N; i++) {
        const u = (this.x[i] - x0) / sx,
          g = Math.exp((-u * u) / 4),
          ph = k0 * this.x[i];
        this.re[i] += g * Math.cos(ph);
        this.im[i] += g * Math.sin(ph);
      }
      this.renorm();
      this.fresh();
      this.launched = had ? null : { E, k0, sk: 1 / (2 * sx), x0 };
    },
    measure(p) {
      // a position measurement over the window: it clicks with probability ∫|ψ|²; ψ then collapses
      let P = 0;
      const inW = (x) => Math.abs(x / NM - p.x) < p.w / 2;
      for (let i = 0; i < N; i++)
        if (inW(this.x[i])) P += (this.re[i] ** 2 + this.im[i] ** 2) * this.dx;
      const n = this.norm();
      if (!(n > 1e-9)) {
        p.msg = "nothing is left in the box to find";
        return;
      }
      const click = Math.random() < P / n,
        q = click ? P / n : 1 - P / n;
      for (let i = 0; i < N; i++)
        if (inW(this.x[i]) !== click) {
          this.re[i] = 0;
          this.im[i] = 0;
        }
      /*
       * From here on ψ and the counters are about the runs that came out this way: the particle was
       * still there, and was found as it was. What had happened to the others is kept in `led`, as
       * shares of all runs: w is the share that is still being followed.
       */
      const L = (this.led ??= { w: 1, L: 0, R: 0, M: 0, other: 0, times: 0 });
      L.L += L.w * this.absL;
      L.R += L.w * this.absR;
      L.M += L.w * this.absM;
      L.other += L.w * n * (1 - q);
      L.w *= n * q;
      L.times++;
      this.absL = this.absR = this.absM = 0;
      this.renorm();
      p.msg = `${click ? "click: it is here" : "no click: it is elsewhere"} (chance was ${((100 * P) / n).toFixed(1)}%)`;
      this.launched = null;
    },
    expect() {
      const { re, im, x, dx, V } = this;
      let n = 0,
        mx = 0,
        mx2 = 0,
        ev = 0;
      for (let i = 0; i < N; i++) {
        const r = re[i] ** 2 + im[i] ** 2;
        n += r;
        mx += r * x[i];
        mx2 += r * x[i] * x[i];
        ev += r * V[i];
      }
      const R = Float64Array.from(re),
        I = Float64Array.from(im);
      fft(R, I, false);
      let nk = 0,
        mk = 0,
        mk2 = 0;
      for (let j = 0; j < N; j++) {
        const r = R[j] ** 2 + I[j] ** 2,
          k = this.kk[j];
        nk += r;
        mk += r * k;
        mk2 += r * k * k;
      }
      const X = mx / n,
        P = mk / nk;
      return {
        norm: n * dx,
        x: X,
        dx: Math.sqrt(Math.max(0, mx2 / n - X * X)),
        p: P,
        dp: Math.sqrt(Math.max(0, mk2 / nk - P * P)),
        E: mk2 / nk / (2 * this.m()) + ev / n,
      };
    },
    exactT() {
      // one barrier, well, spike or step and one packet: T averaged over the packet's Gaussian momenta
      const P = this.pieces.filter((p) => !["absorb", "detect"].includes(p.k));
      if (
        P.length !== 1 ||
        !this.launched ||
        !["barrier", "well", "spike", "step"].includes(P[0].k)
      )
        return null;
      const p = P[0],
        m = this.m(),
        a = (p.w ?? 0) * NM,
        { k0, sk, x0 } = this.launched,
        // how far the packet starts from the piece, on the side it comes from
        room =
          (k0 > 0 ? p.x * NM - x0 : x0 - p.x * NM) -
          (p.k === "step" ? 0 : a / 2);
      // it has to start clear of the piece and run at it, or there is nothing to compare
      if (!(room > 3 / (2 * sk))) return null;
      // from the high side a step goes down
      const V = (p.k === "step" && k0 < 0 ? -p.V : p.V) / EH;
      let num = 0,
        den = 0;
      for (let i = -400; i <= 400; i++) {
        const k = k0 + (i / 100) * sk,
          w = Math.exp(-0.5 * ((k - k0) / sk) ** 2),
          E = (k * k) / (2 * m);
        if (Math.sign(k) !== Math.sign(k0) || E <= 0) continue;
        let T;
        if (p.k === "step")
          T =
            E > V
              ? (4 * Math.abs(k) * Math.sqrt(2 * m * (E - V))) /
                (Math.abs(k) + Math.sqrt(2 * m * (E - V))) ** 2
              : 0;
        else if (E < V) {
          const ka = Math.sqrt(2 * m * (V - E)) * a;
          T = 1 / (1 + (V * V * Math.sinh(ka) ** 2) / (4 * E * (V - E)));
        } else {
          const qa = Math.sqrt(2 * m * (E - V)) * a;
          T =
            E === V
              ? 1 / (1 + (m * V * a * a) / 2)
              : 1 / (1 + (V * V * Math.sin(qa) ** 2) / (4 * E * (E - V)));
        }
        num += w * T;
        den += w;
      }
      return num / den;
    },
    pick(x, y, s) {
      const X = x / 1e-9;
      let best = null,
        bd = 14 / (s * 1e-9);
      for (const p of this.pieces) {
        const d = Math.abs(p.x - X);
        if (d < bd) [bd, best] = [d, p];
      }
      return best;
    },
    move(p, x) {
      p.x = x / 1e-9;
      this.build();
    },
    remove(p) {
      this.pieces = this.pieces.filter((q) => q !== p);
      this.build();
    },
    props(p) {
      const R = (label, k, min, max, unit, log) => ({
        label,
        min,
        max,
        log,
        get: () => p[k],
        set: (v) => {
          p[k] = v;
          this.build();
        },
        f: (v) => `${+v.toPrecision(4)} ${unit}`,
      });
      const out = [];
      if ("V" in p)
        out.push(
          R(
            "height (negative: a well)",
            "V",
            -50,
            p.k === "wall" ? 5000 : 100,
            "eV"
          )
        );
      if ("w" in p) out.push(R("width", "w", 0.005, 5, "nm", true));
      if ("hw" in p) out.push(R("spacing ħω", "hw", 0.05, 20, "eV", true));
      if ("D" in p)
        out.push(
          R("depth D", "D", 0.1, 20, "eV", true),
          ...("a" in p ? [R("stiffness a", "a", 2, 60, "/nm", true)] : [])
        );
      if ("sep" in p) out.push(R("separation", "sep", 0.05, 3, "nm", true));
      if ("Z" in p) out.push(R("charge Z", "Z", 0.2, 5, "", false));
      if ("F" in p) out.push(R("field", "F", -20, 20, "V/nm", false));
      if ("per" in p)
        out.push(
          R("period", "per", 0.05, 1, "nm", true),
          R("number of cells", "n", 2, 30, "", false)
        );
      for (const [k, ...r] of PIECE[p.k].knobs ?? [])
        out.push(R(r[0], k, ...r.slice(1)));
      if (p.k === "detect")
        out.push({ label: "Measure now", button: () => this.measure(p) });
      return out;
    },
    draw(c, W, H, s) {
      if (!this.re) this.grid();
      const sx = (x) => W / 2 + x * A0 * s,
        base = H * 0.62,
        Vs = this.V,
        vmax = Math.max(
          1,
          ...Array.from(Vs, (v) => Math.min(Math.abs(v) * EH, 60))
        ),
        ev = (H * 0.32) / vmax; // pixels per eV
      // the potential
      c.fillStyle = "rgba(160,174,192,.25)";
      c.strokeStyle = "#4a5568";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(sx(this.x[0]), base);
      for (let i = 0; i < N; i += 2)
        c.lineTo(
          sx(this.x[i]),
          base - Math.max(-60, Math.min(60, Vs[i] * EH)) * ev
        );
      c.lineTo(sx(this.x[N - 1]), base);
      c.fill();
      c.stroke();
      c.strokeStyle = "#cbd5e0";
      c.beginPath();
      c.moveTo(0, base);
      c.lineTo(W, base);
      c.stroke();
      // the force on the electron, −dV/dx: what the slope of the curve does to it
      if (SB.show.fields) {
        const step = Math.max(4, Math.round((26 / (this.dx * A0 * s)) | 0));
        const F = [];
        let mxF = 0;
        for (let i = step; i < N - step; i += step) {
          const f = -(Vs[(i + step / 2) | 0] - Vs[(i - step / 2) | 0]);
          F.push([sx(this.x[i]), f]);
          mxF = Math.max(mxF, Math.abs(f));
        }
        for (const [x, f] of F) {
          const r = 1 + Math.log10(Math.abs(f) / mxF) / 2;
          if (!(r > 0)) continue;
          const l = ((4 + 7 * r) * Math.sign(f)) / 1;
          SB.arrow(
            c,
            x - l,
            base + 10,
            x + l,
            base + 10,
            `rgba(${FIELD_E},.65)`,
            1.4
          );
        }
        if (mxF > 0)
          SB.text(
            c,
            "force −dV/dx on the particle",
            10,
            H - 60,
            `rgb(${FIELD_E})`,
            11
          );
      }
      // absorbing layers
      c.fillStyle = "rgba(197,48,48,.06)";
      for (let i = 0; i < N; i++)
        if (this.W[i] > 0)
          c.fillRect(
            sx(this.x[i]) - 1,
            base - H * 0.4,
            Math.max(1, this.dx * A0 * s) + 1,
            H * 0.5
          );
      // |ψ|² and Re ψ
      let mx = 1e-30;
      for (let i = 0; i < N; i++)
        mx = Math.max(mx, this.re[i] ** 2 + this.im[i] ** 2);
      const ex = this.expect(),
        Eline = base - ex.E * EH * ev,
        amp = H * 0.28;
      c.fillStyle = "rgba(49,130,206,.35)";
      c.strokeStyle = "#2b6cb0";
      c.beginPath();
      c.moveTo(sx(this.x[0]), Eline);
      for (let i = 0; i < N; i++)
        c.lineTo(
          sx(this.x[i]),
          Eline - ((this.re[i] ** 2 + this.im[i] ** 2) / mx) * amp
        );
      c.lineTo(sx(this.x[N - 1]), Eline);
      c.fill();
      c.stroke();
      if (this.o.re) {
        c.strokeStyle = "rgba(197,48,48,.6)";
        c.lineWidth = 1;
        c.beginPath();
        const sm = Math.sqrt(mx);
        for (let i = 0; i < N; i++)
          c.lineTo(sx(this.x[i]), Eline - (this.re[i] / sm) * amp * 0.5);
        c.stroke();
      }
      c.setLineDash([5, 4]);
      c.strokeStyle = "#2b6cb0";
      c.beginPath();
      c.moveTo(0, Eline);
      c.lineTo(W, Eline);
      c.stroke();
      c.setLineDash([]);
      SB.text(
        c,
        `⟨E⟩ = ${(ex.E * EH).toFixed(4)} eV`,
        10,
        Eline - 6,
        "#2b6cb0",
        11
      );
      for (const p of this.pieces) {
        const x = W / 2 + p.x * 1e-9 * s;
        if (p === this.sel) {
          c.strokeStyle = "#3182ce";
          c.lineWidth = 2;
          c.strokeRect(x - 10, base - H * 0.42, 20, H * 0.48);
        }
        if (p.k === "detect" || p.k === "absorb") {
          c.fillStyle =
            p.k === "detect" ? "rgba(56,161,105,.12)" : "rgba(197,48,48,.1)";
          c.fillRect(
            x - (p.w * 1e-9 * s) / 2,
            base - H * 0.42,
            p.w * 1e-9 * s,
            H * 0.5
          );
          SB.text(
            c,
            p.k === "detect"
              ? p.msg || "detector: select it, then Measure"
              : "absorber",
            x - (p.w * 1e-9 * s) / 2,
            base + 24,
            p.k === "detect" ? "#2f855a" : "#c53030",
            11
          );
        }
      }
      SB.text(
        c,
        `${MASS[this.o.mass][1]} · x in nm, energy in eV`,
        10,
        H - 14,
        "#718096",
        11
      );
    },
    eqs() {
      const has = (...ks) => this.pieces.some((p) => ks.includes(p.k)),
        L = [
          [
            "Schrödinger's equation",
            String.raw`i\hbar\frac{\partial\psi}{\partial t}=-\frac{\hbar^{2}}{2m}\frac{\partial^{2}\psi}{\partial x^{2}}+V\left(x\right)\psi`,
          ],
          [
            "Where it can be found",
            String.raw`P\left(a<x<b\right)=\int_{a}^{b}\left|\psi\left(x,t\right)\right|^{2}dx`,
          ],
          [
            "Uncertainty (Heisenberg)",
            String.raw`\Delta x\,\Delta p\ge\frac{\hbar}{2}`,
          ],
        ];
      if (this.launched)
        L.push([
          "The packet it was launched as",
          String.raw`\psi\left(x,0\right)=\frac{1}{\left(2\pi s^{2}\right)^{1/4}}\,e^{-\left(x-x_{0}\right)^{2}/4s^{2}}\,e^{ik_{0}x},\qquad E=\frac{\hbar^{2}k_{0}^{2}}{2m}`,
        ]);
      if (has("barrier", "well", "spike"))
        L.push([
          "Chance of passing a wall of height V and width a",
          String.raw`T=\left[1+\frac{V^{2}\sinh^{2}\left(\kappa a\right)}{4E\left(V-E\right)}\right]^{-1},\qquad\kappa=\frac{\sqrt{2m\left(V-E\right)}}{\hbar}`,
        ]);
      if (has("step"))
        L.push([
          "Chance of passing a step",
          String.raw`T=\frac{4k_{1}k_{2}}{\left(k_{1}+k_{2}\right)^{2}},\qquad k_{2}=\frac{\sqrt{2m\left(E-V\right)}}{\hbar}`,
        ]);
      if (has("harm"))
        L.push([
          "Spring (harmonic oscillator)",
          String.raw`V=\frac{1}{2}m\omega^{2}x^{2},\qquad E_{n}=\hbar\omega\left(n+\frac{1}{2}\right)`,
        ]);
      if (has("morse"))
        L.push([
          "Chemical bond (Morse)",
          String.raw`\begin{aligned}V&=D\left(1-e^{-ax}\right)^{2}-D\\E_{n}&=-D+\hbar\omega\left(n+\frac{1}{2}\right)-\frac{\left[\hbar\omega\left(n+\frac{1}{2}\right)\right]^{2}}{4D},\qquad\omega=a\sqrt{\frac{2D}{m}}\end{aligned}`,
        ]);
      if (has("atom"))
        L.push([
          "Atom on a line (softened Coulomb)",
          String.raw`V=-\frac{1}{4\pi\varepsilon_{0}}\frac{Ze^{2}}{\sqrt{x^{2}+2a_{0}^{2}}}`,
        ]);
      if (has("ramp"))
        L.push(["Electric field on an electron", String.raw`V=eFx`]);
      if (has("lattice"))
        L.push([
          "Crystal: bands of allowed energy (Bloch)",
          String.raw`\psi_{k}\left(x\right)=e^{ikx}u_{k}\left(x\right),\qquad u_{k}\left(x+d\right)=u_{k}\left(x\right)`,
        ]);
      return L;
    },
    readout() {
      if (!this.re) this.grid();
      const e = this.expect(),
        Tx = this.exactT(),
        tot = e.norm + this.absL + this.absR + this.absM,
        // with nothing left in the box there is no mean to speak of
        of = (v, unit = "") => (e.norm > 1e-12 ? v() + unit : "—");
      let h = `<h3>Quantum in 1D, built by you</h3><table>
        ${this.led ? `<tr><td colspan="2"><b>since the last measurement</b></td></tr>` : ""}
        <tr><td>still in the box</td><td class="num">${e.norm.toFixed(6)}</td></tr>
        <tr><td>absorbed at the left · right edge</td><td class="num">${this.absL.toFixed(6)} · ${this.absR.toFixed(6)}</td></tr>
        ${this.absM ? `<tr><td>taken by the absorber</td><td class="num">${this.absM.toFixed(6)}</td></tr>` : ""}
        <tr><td>total probability (should be 1)</td><td class="num">${tot.toFixed(10)}</td></tr>
        <tr><td>$\\left\\langle E\\right\\rangle$</td><td class="num">${of(() => (e.E * EH).toFixed(6), " eV")}</td></tr>
        <tr><td>$\\left\\langle x\\right\\rangle$ · $\\Delta x$</td><td class="num">${of(() => `${(e.x / NM).toFixed(4)} · ${(e.dx / NM).toFixed(4)}`, " nm")}</td></tr>
        <tr><td>$\\frac{\\Delta x\\,\\Delta p}{\\hbar/2}$, never below 1</td><td class="num">${of(() => (2 * e.dx * e.dp).toFixed(4))}</td></tr>
        <tr><td>time</td><td class="num">${SB.si(this.t * TAU, "s")}</td></tr></table>`;
      const l = this.led;
      if (l) {
        const f = (v) => v.toFixed(6),
          L = l.L + l.w * this.absL,
          R = l.R + l.w * this.absR,
          M = l.M + l.w * this.absM;
        h += `<h3>Of all the runs since it was set up</h3><table>
        <tr><td>followed here, still in the box</td><td class="num">${f(l.w * e.norm)}</td></tr>
        <tr><td>absorbed at the left · right edge</td><td class="num">${f(L)} · ${f(R)}</td></tr>
        ${M ? `<tr><td>taken by the absorber</td><td class="num">${f(M)}</td></tr>` : ""}
        <tr><td>came out the other way when measured</td><td class="num">${f(l.other)}</td></tr>
        <tr><td>all of them</td><td class="num">${(l.w * e.norm + L + R + M + l.other).toFixed(10)}</td></tr></table>
        <p class="note">Measured ${l.times === 1 ? "once" : `${l.times} times`}. A measurement leaves only the runs in which the particle was still there and was found as it was, so their chances are counted from 1 again.</p>`;
      }
      if (Tx !== null) {
        const done = this.absL + this.absR > 0.98,
          [side, far] =
            this.launched.k0 > 0 ? ["right", this.absR] : ["left", this.absL];
        h += `<h3>Transmission</h3><table><tr><td>exact, averaged over the packet's momenta</td><td class="num">${Tx.toFixed(6)}</td></tr>
          <tr><td>measured (${side} ÷ both edges)${done ? "" : ", still arriving"}</td><td class="num">${this.absL + this.absR > 0 ? (far / (this.absL + this.absR)).toFixed(6) : "—"}</td></tr></table>`;
      }
      const hp = this.pieces.filter((p) => !["absorb", "detect"].includes(p.k));
      if (hp.length === 1 && hp[0].k === "harm") {
        const a = this.eigen(0),
          b = this.eigen(1);
        h += `<h3>Spring levels $\\left(n+\\frac{1}{2}\\right)\\hbar\\omega$</h3><table><tr><td>ground: exact · computed</td><td class="num">${(hp[0].hw / 2).toFixed(6)} · ${(a.E * EH).toFixed(6)} eV</td></tr><tr><td>first: exact · computed</td><td class="num">${(1.5 * hp[0].hw).toFixed(6)} · ${(b.E * EH).toFixed(6)} eV</td></tr></table>`;
      }
      if (this.eig)
        h += `<p class="note">Lowest two levels here: ${(this.eig[0] * EH).toFixed(5)} and ${(this.eig[1] * EH).toFixed(5)} eV; a mix of them beats with period $\\frac{h}{\\Delta E}$ = ${SB.si(((2 * Math.PI) / (this.eig[1] - this.eig[0])) * TAU, "s")}.</p>`;
      return (
        h +
        `<p class="note">The split-step method keeps total probability exactly (to rounding); the absorbers at the edges count what leaves. One particle in one dimension: two packets placed together are one particle in a superposition, not two particles.</p>`
      );
    },
  };
  BO.presets = [
    [
      "Tunnelling through a barrier",
      () => {
        BO.view = 4e-9;
        BO.o.mass = "e";
        BO.clear();
        BO.pieces.push({ k: "barrier", x: 0.2, w: 0.15, V: 6 });
        BO.build();
        BO.addPacket(-0.9, 0.12, 5, 1);
      },
    ],
    [
      "Bouncing off a step",
      () => {
        BO.view = 4e-9;
        BO.o.mass = "e";
        BO.clear();
        BO.pieces.push({ k: "step", x: 0.2, V: 3 });
        BO.build();
        BO.addPacket(-0.9, 0.12, 4, 1);
      },
    ],
    [
      "A packet swinging in a spring well",
      () => {
        BO.view = 4e-9;
        BO.o.mass = "e";
        BO.clear();
        BO.pieces.push({ k: "harm", x: 0, hw: 1.5 });
        BO.build();
        BO.addPacket(
          -0.5,
          Math.sqrt(1 / (2 * (1.5 / EH))) / NM,
          0.0001,
          1
        ); /* the ground state's own width: a coherent state */
      },
    ],
    [
      "Tunnelling back and forth in a double well",
      () => {
        BO.view = 3e-9;
        BO.o.mass = "e";
        BO.clear();
        BO.pieces.push({ k: "dwell", x: 0, w: 0.35, sep: 0.55, V: -6 });
        BO.build();
        BO.place("mix", 0, 0, 0, 0, false);
        BO.o.warp = 2;
      },
    ],
    [
      "Two barriers: some energies slip through (resonance)",
      () => {
        BO.view = 5e-9;
        BO.o.mass = "e";
        BO.clear();
        BO.pieces.push(
          { k: "barrier", x: -0.15, w: 0.1, V: 5 },
          { k: "barrier", x: 0.15, w: 0.1, V: 5 }
        );
        BO.build();
        BO.addPacket(-1.2, 0.25, 1.65, 1);
      },
    ],
    [
      "Bloch oscillation: a crystal in a field",
      () => {
        BO.view = 12e-9;
        BO.o.mass = "e";
        BO.o.warp = 4;
        BO.clear();
        // its lowest band is 1.23 eV wide, so in 0.5 V/nm it swings 2.5 nm there and back, in
        // T = h/eFd = 23.6 fs. A wider band would carry it out of the crystal before it turned
        BO.pieces.push(
          { k: "lattice", x: 0, n: 26, per: 0.35, w: 0.08, V: 15 },
          { k: "ramp", x: 0, w: 9.1, F: 0.5 }
        );
        BO.build();
        BO.addPacket(0, 0.6, 0.0001, 1);
      },
    ],
    [
      "A bond vibrating (a proton in a Morse well)",
      () => {
        BO.view = 0.6e-9;
        BO.o.mass = "p";
        BO.o.warp = 20;
        BO.clear();
        BO.pieces.push({ k: "morse", x: -0.03, D: 4.75, a: 19.4 });
        BO.build();
        BO.addPacket(-0.015, 0.012, 0.0001, 1);
      },
    ],
    [
      "Where is it? A measurement collapses ψ",
      () => {
        BO.view = 4e-9;
        BO.o.mass = "e";
        BO.clear();
        BO.pieces.push(
          { k: "well", x: 0, w: 1.6, V: -10 },
          { k: "detect", x: 0.4, w: 0.3, msg: "" }
        );
        BO.build();
        BO.place("first", 0, 0, 0, 0, false);
      },
    ],
  ];
  SB.bond = BO;
})();
