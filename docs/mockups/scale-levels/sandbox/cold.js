// A gas in a vacuum chamber, at any temperature; below T_c it becomes one wave. A few µm wide. Units inside: µm, ms, atoms; every energy is divided by ħ, so it is in 1/ms.
// All the atoms share one wave ψ(x, y), with |ψ|² the atoms per µm². It obeys the Gross–Pitaevskii equation
//   i ψ' = [−(D/2)∇² + V − Ω L_z + g|ψ|² + dipoles + g_q|ψ|³] ψ,   D = ħ/m,
// solved exactly in its parts, one after the other (split step with Fourier transforms, second order in time).
// The trap squeezes the gas flat. Its thickness l is not an input: it is the one with the least energy.
// Vortices, sound, fringes, tunnelling and the supersolid's crystal are never put in by rule; they come out.
(() => {
  const HBAR = 1.054571817e-34,
    U = 1.66053906892e-27,
    KBO = 1.380649e-23,
    A0 = 5.29177210544e-5, // Bohr radius in µm
    PI = Math.PI,
    N = 128,
    M = N * N,
    LOG = 7;
  const SP = {
    Rb85: { name: "Rubidium-85", m: 84.911789738, a: 30, add: 0 },
    Rb: { name: "Rubidium-87", m: 86.909180527, a: 100.4, add: 0 },
    Na: { name: "Sodium-23", m: 22.989769282, a: 52, add: 0 },
    He: { name: "Helium-4 (excited)", m: 4.00260325413, a: 142, add: 0 },
    Dy: { name: "Dysprosium-164", m: 163.929181874, a: 90, add: 130.8 },
  };
  Object.assign(SP, SB.more?.cold.species);
  /*
   * What the air left in the chamber does. A trapped atom that a stray nitrogen molecule passes is thrown
   * out of a trap this shallow by almost any push, so the whole cross-section of their attraction
   * −C₆/r⁶ counts (Massey and Mohr; Landau and Lifshitz: σ = 8.08 (C₆/ħv)^⅖), with C₆ from how easily both
   * are pulled out of shape (Slater and Kirkwood): α in atomic units and the electrons that answer.
   */
  const SOFT = {
    H: [4.5, 1],
    He: [316, 1], // the excited atom
    Li: [164, 1],
    Na: [163, 1],
    K: [290, 1],
    Rb: [319, 1],
    Cs: [401, 1],
    Ca: [157, 2],
    Sr: [197, 2],
    Cr: [78, 2],
    Er: [150, 2],
    Dy: [163, 2],
    Yb: [139, 2],
  };
  /** atoms lost a second, each, in air of P pascal at T kelvin */
  const strays = (sp, P, T) => {
    const [a, n] = SOFT[sp.replace(/\d+/, "")] ?? [200, 1],
      [b, k] = [11.74, 10],
      c6 = ((1.5 * a * b) / (Math.sqrt(a / n) + Math.sqrt(b / k))) * 9.5734e-80,
      v = Math.sqrt((8 * KBO * T) / (PI * 28.0134 * U));
    return (P / (KBO * T)) * 8.08 * (c6 / (HBAR * v)) ** 0.4 * v;
  };
  const LIGHT = SB.more?.cold.lights ?? {}; // shapes of light made in catalog.js
  const ROOM = 293.15e9; // nK
  /** a temperature in nK, in the unit that suits it */
  const fmtT = (v) => SB.si(v * 1e-9, "K");
  const D_of = (k) => (HBAR / (SP[k].m * U)) * 1e9; // m²/s → µm²/ms

  // ------------------------------------------------------------ Fourier transforms, 128 × 128
  // forward leaves the frequencies in bit-reversed order and the inverse takes them so: no reordering
  const rev = new Int32Array(N),
    co = new Float64Array(N / 2),
    si = new Float64Array(N / 2);
  for (let i = 0; i < N; i++)
    for (let b = 0; b < LOG; b++)
      if (i & (1 << b)) rev[i] |= 1 << (LOG - 1 - b);
  for (let i = 0; i < N / 2; i++) {
    co[i] = Math.cos((2 * PI * i) / N);
    si[i] = Math.sin((2 * PI * i) / N);
  }
  const freq = (p) => (rev[p] < N / 2 ? rev[p] : rev[p] - N); // whole waves across the box at slot p
  function fx(R, I, inv) {
    for (let r = 0; r < M; r += N)
      if (!inv)
        for (let h = N / 2, st = 1; h; h >>= 1, st <<= 1)
          for (let q = 0; q < N; q += 2 * h)
            for (let j = 0; j < h; j++) {
              const a = r + q + j,
                b = a + h,
                c = co[j * st],
                s = -si[j * st],
                x = R[a] - R[b],
                y = I[a] - I[b];
              R[a] += R[b];
              I[a] += I[b];
              R[b] = x * c - y * s;
              I[b] = x * s + y * c;
            }
      else
        for (let h = 1, st = N / 2; h < N; h <<= 1, st >>= 1)
          for (let q = 0; q < N; q += 2 * h)
            for (let j = 0; j < h; j++) {
              const a = r + q + j,
                b = a + h,
                c = co[j * st],
                s = si[j * st],
                x = R[b] * c - I[b] * s,
                y = R[b] * s + I[b] * c;
              R[b] = R[a] - x;
              I[b] = I[a] - y;
              R[a] += x;
              I[a] += y;
            }
    if (inv) scale(R, I);
  }
  function fy(R, I, inv) {
    // the same butterflies between whole rows, so memory is read in order
    if (!inv)
      for (let h = N / 2, st = 1; h; h >>= 1, st <<= 1)
        for (let q = 0; q < N; q += 2 * h)
          for (let j = 0; j < h; j++) {
            const c = co[j * st],
              s = -si[j * st],
              A = (q + j) * N,
              B = A + h * N;
            for (let i = 0; i < N; i++) {
              const a = A + i,
                b = B + i,
                x = R[a] - R[b],
                y = I[a] - I[b];
              R[a] += R[b];
              I[a] += I[b];
              R[b] = x * c - y * s;
              I[b] = x * s + y * c;
            }
          }
    else {
      for (let h = 1, st = N / 2; h < N; h <<= 1, st >>= 1)
        for (let q = 0; q < N; q += 2 * h)
          for (let j = 0; j < h; j++) {
            const c = co[j * st],
              s = si[j * st],
              A = (q + j) * N,
              B = A + h * N;
            for (let i = 0; i < N; i++) {
              const a = A + i,
                b = B + i,
                x = R[b] * c - I[b] * s,
                y = R[b] * s + I[b] * c;
              R[b] = R[a] - x;
              I[b] = I[a] - y;
              R[a] += x;
              I[a] += y;
            }
          }
      scale(R, I);
    }
  }
  function scale(R, I) {
    for (let i = 0; i < M; i++) {
      R[i] /= N;
      I[i] /= N;
    }
  }
  /** e^{q²} erfc(q), good to 1.2×10⁻⁷ (Numerical Recipes) */
  const erfcx = (q) => {
    const t = 1 / (1 + 0.5 * q);
    return (
      t *
      Math.exp(
        -1.26551223 +
          t *
            (1.00002368 +
              t *
                (0.37409196 +
                  t *
                    (0.09678418 +
                      t *
                        (-0.18628806 +
                          t *
                            (0.27886807 +
                              t *
                                (-1.13520398 +
                                  t *
                                    (1.48851587 +
                                      t * (-0.82215223 + t * 0.17087277))))))))
      )
    );
  };
  /** how two flat clouds of dipoles standing up act on each other, by wave number (× 4πD·a_dd/√(2π) l) */
  const dip = (k, l) => {
    const q = (k * l) / Math.SQRT2;
    return 2 - 3 * Math.sqrt(PI) * q * erfcx(q);
  };
  const f64 = () => new Float64Array(M);
  const CAM = 3.4; // µm: where the camera stands, for the slits

  const C = {
    name: "Gas",
    view: 1.35e-5,
    o: {
      sp: "Rb",
      a: 100.4, // scattering length, in Bohr radii
      add: 0,
      K3: 0, // atoms lost three at a time, 10⁻²⁸ cm⁶/s
      f: 300, // Hz
      fz: 3000,
      trap: "bowl",
      R: 3.5, // µm, for the box and the ring
      om: 0, // turning rate as a share of the trap's
      oval: 0,
      gam: 0,
      T: 0, // nK
      ramp: 0,
      tilt: 0,
      warp: 1.5, // ms per second
      hue: false,
      edge: false,
      watch: false,
      P: 1e-9, // Pa of air left in the chamber
    },
    Twall: 293.15, // K: the chamber's wall is as warm as what stands around it (join.js)
    S: 12,
    R: f64(),
    I: f64(),
    V: f64(),
    n: f64(),
    P: f64(),
    things: [],
    vort: [],
    t: 0,
    items: [
      {
        k: "cloud",
        name: "Gas",
        g: "Gas",
        help: "tap: 500 more atoms. The first ones are as warm as the room; the gas's temperature is a setting",
      },
      {
        k: "vp",
        name: "Vortex ↺",
        g: "Whirls and steps",
        help: "one quantum of circulation, h/m, anticlockwise",
      },
      {
        k: "vm",
        name: "Vortex ↻",
        g: "Whirls and steps",
        help: "the same, clockwise: it annihilates with the other kind",
      },
      {
        k: "sol",
        name: "Dark soliton",
        g: "Whirls and steps",
        help: "a line where the wave changes sign; it bends and breaks into vortices",
      },
      {
        k: "beam",
        name: "Laser that repels",
        g: "Light",
        help: "a spot that pushes atoms away: drag it through the gas",
      },
      {
        k: "well",
        name: "Laser that attracts",
        g: "Light",
        help: "optical tweezers",
      },
      {
        k: "wall",
        name: "Sheet of light",
        g: "Light",
        help: "a thin barrier: atoms can tunnel through it",
      },
      {
        k: "slits",
        name: "Two slits",
        g: "Light",
        help: "a wall with two gaps",
      },
    ],
    presets: [],
    // ---------------------------------------------------------- numbers that follow from the settings
    get D() {
      return D_of(this.o.sp);
    },
    get w() {
      return (2 * PI * this.o.f) / 1000;
    },
    get wz() {
      return (2 * PI * this.o.fz) / 1000;
    },
    get Om() {
      return this.o.om * this.w;
    },
    /** strengths once the gas is l thick: contact, dipoles, quantum fluctuations */
    str(l) {
      const D = this.D,
        a = this.o.a * A0,
        ad = this.o.add * A0,
        z = Math.sqrt(2 * PI) * l,
        e = ad / Math.max(a, 1e-9);
      return {
        g: (4 * PI * D * a) / z,
        d: (4 * PI * D * ad) / z,
        q: ad
          ? ((32 / (3 * Math.sqrt(PI))) *
              4 *
              PI *
              D *
              a ** 2.5 *
              (1 + 1.5 * e * e) *
              Math.sqrt(0.4)) /
            (PI ** 0.75 * l ** 1.5)
          : 0,
      };
    },
    /** the number of warm atoms goes as T to this power, which the trap's shape sets */
    get pw() {
      return { bowl: 3, ring: 2.5 }[this.o.trap] ?? 2;
    },
    /** critical temperature of an ideal gas in this trap, nK */
    Tc() {
      const { D, w, wz, S, Nall } = this,
        { trap, R } = this.o;
      let k; // k_B T_c / ħ, in 1/ms
      if (trap === "bowl") k = 0.9405 * Math.cbrt(w * w * wz * Nall);
      else if (trap === "ring")
        k =
          ((Nall * w * wz * Math.sqrt(2 * PI * D)) / (1.34149 * 2 * PI * R)) **
          0.4;
      else {
        const A = trap === "box" ? 4 * R * R : S * S;
        k = Math.sqrt((2 * PI * D * wz * Nall) / (1.64493 * A));
      }
      return ((HBAR * k * 1000) / KBO) * 1e9;
    },
    /** k_B T / ħ, in 1/ms */
    get kT() {
      return (KBO * this.o.T * 1e-9) / HBAR / 1000;
    },
    /** friction of the warm atoms on the wave, γ = 12 a² m k_B T / (π ħ²), and what is added by hand */
    get gamma() {
      return Math.min(
        0.1,
        this.o.gam + (12 * (this.o.a * A0) ** 2 * this.kT) / (PI * this.D)
      );
    },
    clear() {
      this.R.fill(0);
      this.I.fill(0);
      this.things = [];
      this.vort = [];
      this.t = 0;
      this.Nc = 0;
      this.Nall = 0;
      this.E0 = null;
      this.key = this.vkey = "";
      this.hits = null;
      this.gun = null;
      this.lost = 0;
      this.nref = 0;
      this.l = Math.sqrt(this.D / this.wz);
      this.fixl = false;
      this.again = null;
      this.struck = 0;
    },
    strays() {
      return strays(this.o.sp, this.o.P, this.Twall);
    },
    /** stray molecules of air throw atoms out, one by one, wave and warm gas alike */
    knocked(h) {
      if (!this.o.P || this.gun) return;
      this.struck =
        (this.struck ?? 0) + this.Nall * -Math.expm1(-this.strays() * h * 1e-3);
      const n = Math.min(this.Nall, Math.floor(this.struck));
      if (!n) return;
      this.struck -= n;
      const left = 1 - n / this.Nall,
        s = Math.sqrt(left);
      this.Nall -= n;
      this.Nc *= left;
      this.lost += n;
      for (let i = 0; i < M; i++) {
        this.R[i] *= s;
        this.I[i] *= s;
      }
      if (this.Nall < 1) return this.clear();
      this.E0 = null; // what they took along is not in the gas's books any more
    },
    // ---------------------------------------------------------- the forces from outside
    shows: new WeakMap(),
    potential() {
      const o = this.o,
        moving = this.things.filter((q) => LIGHT[q.k]?.moves),
        key = JSON.stringify([
          this.S,
          o.trap,
          o.oval,
          o.f,
          o.R,
          o.tilt,
          o.sp,
          this.closed,
          this.things.map((q) => [
            q.x,
            q.y,
            q.x2,
            q.y2,
            q.A,
            q.w,
            q.gap,
            q.d,
            q.ang,
            q.n,
          ]),
        ]);
      if (key === this.vkey && !moving.length) return;
      const dx = this.S / N;
      if (key !== this.vkey) {
        this.vkey = key;
        this.standing(dx);
      }
      // light that stands still is worked out once; only what moves is added anew
      this.V.set(this.V0);
      for (const q of moving) this.shine(this.V, q, dx);
    },
    shine(V, q, dx) {
      const K = LIGHT[q.k];
      if (K?.parts) {
        const key = [q.x, q.y, q.A, q.d, dx].join();
        let S = this.shows.get(q);
        if (S?.key !== key) {
          S = { key, F: [0, 1, 2].map(() => new Float64Array(M)) };
          for (let j = 0; j < N; j++)
            for (let i = 0; i < N; i++)
              K.parts(
                q,
                (i - N / 2) * dx - q.x,
                (j - N / 2) * dx - q.y
              ).forEach((v, c) => (S.F[c][j * N + i] = v));
          this.shows.set(q, S);
        }
        const [A, B, D] = S.F,
          [a, b, d] = K.shares(q, this.t);
        for (let i = 0; i < M; i++) V[i] += a * A[i] + b * B[i] + d * D[i];
        return;
      }
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++)
          V[j * N + i] += this.light(q, (i - N / 2) * dx, (j - N / 2) * dx);
    },
    standing(dx) {
      const o = this.o,
        V = (this.V0 ??= new Float64Array(M)),
        D = this.D,
        w2 = (this.w * this.w) / (2 * D),
        gy = (9.80665 * Math.sin((o.tilt * PI) / 180)) / D,
        top = 40 * Math.max(this.w, 1);
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const x = (i - N / 2) * dx,
            y = (j - N / 2) * dx,
            r = Math.hypot(x, y);
          let v = gy * y;
          if (o.trap === "bowl") v += w2 * (r * r + o.oval * (x * x - y * y));
          else if (o.trap === "ring") v += w2 * (r - o.R) ** 2;
          else if (o.trap === "box")
            v +=
              top *
              (1 / (1 + Math.exp(-(Math.abs(x) - o.R) / 0.08)) +
                1 / (1 + Math.exp(-(Math.abs(y) - o.R) / 0.08)));
          V[j * N + i] = v;
        }
      for (const q of this.things) if (!LIGHT[q.k]?.moves) this.shine(V, q, dx);
    },
    /** what one laser adds at a point */
    light(q, x, y) {
      if (LIGHT[q.k]) return LIGHT[q.k].at(q, x - q.x, y - q.y, this.t);
      if (q.k === "beam" || q.k === "well") {
        const r2 = ((x - q.x) ** 2 + (y - q.y) ** 2) / (q.w * q.w);
        return r2 > 12 ? 0 : q.A * Math.exp(-2 * r2);
      }
      const L = Math.hypot(q.x2 - q.x, q.y2 - q.y) || 1,
        ux = (q.x2 - q.x) / L,
        uy = (q.y2 - q.y) / L,
        s = (x - q.x) * ux + (y - q.y) * uy,
        d = (x - q.x) * -uy + (y - q.y) * ux,
        e = (d * d) / (q.w * q.w);
      if (e > 6 || s < -q.w || s > L + q.w) return 0;
      let v = q.A * Math.exp(-2 * e);
      if (q.k === "slits") {
        const c = s - L / 2;
        for (const side of [-1, 1])
          if (this.closed !== side && !(side < 0 ? q.shutL : q.shutR))
            v *=
              1 -
              1 /
                (1 +
                  Math.exp(
                    (Math.abs(c - (side * q.d) / 2) - q.gap / 2) / 0.03
                  ));
      }
      return v;
    },
    // ---------------------------------------------------------- one step
    kernels(dt, a, b) {
      const key = [dt, a, b, this.Om, this.S, this.o.sp].join();
      if (key === this.key) return;
      this.key = key;
      const D = this.D,
        O = this.Om,
        k0 = (2 * PI) / this.S,
        dx = this.S / N;
      for (const nm of ["xr", "xi", "yr", "yi"]) this[nm] ??= f64();
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const p = j * N + i,
            y = (j - N / 2) * dx,
            x = (i - N / 2) * dx,
            kx = k0 * freq(i),
            ky = k0 * freq(j),
            // L_z = x k_y − y k_x: each half joins the transform it is simple in
            ex = 0.5 * D * kx * kx + O * y * kx,
            ey = 0.5 * D * ky * ky - O * x * ky,
            mx = Math.exp(-a * ex * dt),
            my = Math.exp(-a * ey * dt);
          this.xr[p] = mx * Math.cos(b * ex * dt);
          this.xi[p] = -mx * Math.sin(b * ex * dt);
          this.yr[p] = my * Math.cos(b * ey * dt);
          this.yi[p] = -my * Math.sin(b * ey * dt);
        }
    },
    density() {
      const { R, I, n } = this;
      let s = 0;
      for (let i = 0; i < M; i++) s += n[i] = R[i] * R[i] + I[i] * I[i];
      return s * (this.S / N) ** 2;
    },
    /** the dipoles' push at every point (P), from the density's waves */
    dipoles() {
      const { n } = this;
      this.dr ??= f64();
      this.di ??= f64();
      const { dr, di } = this;
      dr.set(n);
      di.fill(0);
      fx(dr, di);
      fy(dr, di);
      const key = `${this.S},${this.l.toFixed(4)}`;
      if (this.dkey !== key) {
        this.dkey = key;
        this.dk ??= f64();
        const k0 = (2 * PI) / this.S;
        for (let j = 0; j < N; j++)
          for (let i = 0; i < N; i++)
            this.dk[j * N + i] = dip(k0 * Math.hypot(freq(i), freq(j)), this.l);
      }
      this.bins = null;
      const d = this.str(this.l).d,
        dk = this.dk;
      if (this.wantBins) {
        // the density's strength by wave number, for the best thickness
        const B = (this.bins = new Float64Array(N));
        for (let j = 0; j < N; j++)
          for (let i = 0; i < N; i++) {
            const p = j * N + i,
              k = Math.round(Math.hypot(freq(i), freq(j)));
            if (k < N) B[k] += dr[p] * dr[p] + di[p] * di[p];
          }
      }
      for (let i = 0; i < M; i++) {
        dr[i] *= d * dk[i];
        di[i] *= d * dk[i];
      }
      fy(dr, di, true);
      fx(dr, di, true);
      this.P.set(dr);
    },
    /** the thickness with the least energy */
    thickness() {
      if (this.fixl || !this.Nc) return;
      const { n, S } = this,
        dA = (S / N) ** 2;
      let n2 = 0,
        n25 = 0;
      for (let i = 0; i < M; i++) {
        n2 += n[i] * n[i];
        n25 += n[i] * n[i] * Math.sqrt(n[i]);
      }
      n2 *= dA;
      n25 *= dA;
      const Nn = this.Nc,
        D = this.D,
        k0 = (2 * PI) / S,
        E = (l) => {
          const s = this.str(l);
          let e =
            Nn * (D / (4 * l * l) + (this.wz ** 2 * l * l) / (4 * D)) +
            0.5 * s.g * n2 +
            0.4 * s.q * n25;
          if (this.bins) {
            let d = 0;
            for (let k = 0; k < N; k++)
              if (this.bins[k]) d += this.bins[k] * dip(k * k0, l);
            e += (0.5 * s.d * d * dA) / M;
          }
          return e;
        };
      const l0 = Math.sqrt(D / this.wz);
      let a = Math.log(l0 * 0.4),
        b = Math.log(l0 * 12);
      for (let i = 0; i < 26; i++) {
        const c = b - 0.618034 * (b - a),
          d = a + 0.618034 * (b - a);
        if (E(Math.exp(c)) < E(Math.exp(d))) b = d;
        else a = c;
      }
      this.l = Math.exp((a + b) / 2);
    },
    get dt() {
      const k = (PI * N) / this.S;
      // the fastest wave (a corner one, 2 k²) must turn by less than half a turn a step, or rounding noise grows
      return (0.8 * PI) / (this.D * k * k);
    },
    /** turn the wave by the energies that depend only on place, over f of a step */
    half(dt, a, b, f = 0.5) {
      const { R, I, V, n, P } = this,
        s = this.str(this.l),
        dp = this.o.add > 0;
      for (let i = 0; i < M; i++) {
        const d = n[i];
        let v = V[i] + s.g * d;
        if (dp) v += P[i] + s.q * d * Math.sqrt(d);
        const ph = b * v * dt * f,
          c = Math.cos(ph),
          q = Math.sin(ph),
          m = a ? Math.exp(-a * v * dt * f) : 1,
          x = R[i],
          y = I[i];
        R[i] = m * (x * c + y * q);
        I[i] = m * (y * c - x * q);
      }
    },
    /** join: the last step's closing half is still owed, so both halves are taken at once */
    advance(dt, a, b, join = false, more = false) {
      const { R, I } = this;
      this.kernels(dt, a, b);
      this.potential();
      if (!join) {
        this.density();
        if (this.o.add) this.dipoles();
      }
      this.half(dt, a, b, join ? 1 : 0.5);
      const X = () => {
          fx(R, I);
          mul(R, I, this.xr, this.xi);
          fx(R, I, true);
        },
        Y = () => {
          fy(R, I);
          mul(R, I, this.yr, this.yi);
          fy(R, I, true);
        };
      // with turning the two do not commute; taking them in alternate order cancels the error
      if ((this.flip = !this.flip)) X(), Y();
      else Y(), X();
      const now = this.density();
      if (a && now) {
        // damping shrinks the wave within the step: the closing half needs the full number of atoms
        const f = this.Nc / now;
        for (let i = 0; i < M; i++) this.n[i] *= f;
      }
      if (this.o.add) this.dipoles();
      if (!more) this.half(dt, a, b);
    },
    renorm(target) {
      const s = this.density();
      if (!s) return;
      const f = Math.sqrt(target / s);
      for (let i = 0; i < M; i++) {
        this.R[i] *= f;
        this.I[i] *= f;
        this.n[i] *= f * f;
      }
    },
    /** settle into the lowest state: the same equation along imaginary time */
    relax(steps, dt = this.dt) {
      for (let i = 0; i < steps; i++) {
        this.wantBins = i % 10 === 0;
        this.advance(dt, 1, 0);
        this.renorm(this.Nc);
        if (i % 10 === 0) this.thickness();
      }
      this.wantBins = false;
      this.E0 = null;
      this.nref = 0;
    },
    step(dtR) {
      if (!this.Nall) return;
      const o = this.o,
        h = this.dt,
        g = this.gamma,
        a = g / (1 + g * g),
        b = 1 / (1 + g * g),
        t0 = performance.now(),
        want = (dtR * o.warp) / h + (this.left ?? 0),
        n = Math.floor(want);
      this.left = want - n;
      let did = n;
      if (o.cool) {
        // a hundred times colder every second you watch
        const goal = 0.4 * this.Tc();
        o.T = Math.max(goal, o.T * 10 ** (-2 * dtR));
        if (o.T <= goal) o.cool = false;
      }
      if (o.T > 1.5 * this.Tc() && !o.ramp) {
        // no wave to work out: only the warm atoms fly, and the light may move
        for (const q of this.things) this.drive(q, n * h);
        this.potential();
        if (this.Nc > 1) this.renorm((this.Nc = 1));
        this.t += n * h;
        this.knocked(n * h);
        if (this.gun) this.gun = this.hits = null;
        return;
      }
      if (this.E0 == null) {
        this.density();
        this.E0 = this.energy().E;
      }
      const alone = !g && !o.T && !o.ramp && !o.edge && !o.K3;
      let owed = false;
      for (let it = 0; it < n; it++) {
        // the last step that fits in the frame, judged by what one step has cost so far
        const used = performance.now() - t0,
          stop = used + (1.5 * used) / Math.max(1, it) > (this.o.add ? 6 : 8);
        for (const q of this.things) this.drive(q, h);
        this.wantBins = this.count % 8 === 0;
        const more = alone && it < n - 1 && !stop;
        this.advance(h, a, b, owed, more);
        owed = more;
        if (this.wantBins) this.thickness();
        this.count = (this.count ?? 0) + 1;
        this.t += h;
        if (o.ramp) {
          const T = Math.max(0, o.T + o.ramp * h);
          // it cools because atoms leave: each takes (η + 1)kT with it where the mean is 3kT,
          // so T goes as N to the power (η + 1)/3 − 1, with the edge at η = 6
          if (T < o.T && T > 0) {
            const n = this.Nall * (1 - (T / o.T) ** 0.75);
            this.Nall -= n;
            this.lost += n;
          }
          o.T = T;
        }
        if (o.T > 0 || o.ramp) {
          // the share of atoms in the wave follows the temperature; the rest are a warm gas
          const x = Math.max(0, 1 - (o.T / this.Tc()) ** this.pw),
            goal = Math.max(1, this.Nall * x);
          this.Nc += (goal - this.Nc) * (1 - Math.exp(-h / 0.4));
          this.renorm(this.Nc);
        } else if (g) this.renorm(this.Nc);
        if (o.edge) this.leak(h);
        if (o.K3) this.recombine(h);
        if (stop && it < n - 1) {
          did = it + 1; // the clock runs slower instead of the page stuttering
          break;
        }
      }
      if (n) SB.kept(this, did / n);
      this.knocked(did * h);
      if (this.gun) this.shoot();
      if (this.again && this.t > this.again[0]) this.again[1]();
    },
    /** lasers that move by themselves, or chase the finger */
    drive(q, h) {
      if (q.v) {
        const L = q.range;
        q.s = (q.s ?? 0) + q.v * h;
        const u = ((q.s % (4 * L)) + 4 * L) % (4 * L),
          x = u < 2 * L ? u - L : 3 * L - u;
        q.x = q.x0 + x;
      }
      if (q.tx !== undefined) {
        const f = 1 - Math.exp(-h / 0.15),
          dx = (q.tx - q.x) * f,
          dy = (q.ty - q.y) * f;
        q.x += dx;
        q.y += dy;
        if (q.x2 !== undefined) {
          q.x2 += dx;
          q.y2 += dy;
        }
        if (Math.hypot(q.tx - q.x, q.ty - q.y) < 1e-3) delete q.tx;
      }
    },
    /** atoms that reach the rim leave instead of coming back on the other side */
    leak(h) {
      const S = this.S,
        dx = S / N,
        w = S / 9;
      const key = [S, h, !!this.hits].join();
      if (this.mkey !== key) {
        this.mkey = key;
        this.mask ??= f64();
        for (let j = 0; j < N; j++)
          for (let i = 0; i < N; i++) {
            const e =
                S / 2 - Math.max(Math.abs(i - N / 2), Math.abs(j - N / 2)) * dx,
              u = Math.max(0, 1 - e / w),
              y = (j - N / 2) * dx,
              cam = this.hits ? Math.max(0, Math.min(1, (y - CAM) / w)) : 0,
              v = Math.max(u, cam);
            this.mask[j * N + i] = Math.exp(-50 * v * v * h);
          }
      }
      const top = this.hits,
        cell = dx * dx;
      let gone = 0;
      for (let i = 0; i < M; i++) {
        const m = this.mask[i];
        if (m > 0.999999) continue;
        const d = this.R[i] ** 2 + this.I[i] ** 2,
          l = d * (1 - m * m) * cell;
        gone += l;
        if (top && i > (N / 2 + CAM / dx) * N) top.P[i % N] += l; // the far side is the camera
        this.R[i] *= m;
        this.I[i] *= m;
      }
      this.Nc -= gone;
      this.lost += gone;
    },
    /** three at one place: two pair up and all three fly out. dn/dt = −K₃ n³, solved exactly over the step */
    recombine(h) {
      const k = (this.o.K3 * 1e-7) / (Math.sqrt(3) * PI * this.l * this.l),
        cell = (this.S / N) ** 2;
      let gone = 0;
      for (let i = 0; i < M; i++) {
        const d = this.R[i] ** 2 + this.I[i] ** 2;
        if (d < 1) continue;
        const f = 1 / Math.sqrt(1 + 2 * k * h * d * d),
          r = Math.sqrt(f);
        gone += d * (1 - f) * cell;
        this.R[i] *= r;
        this.I[i] *= r;
      }
      this.Nc -= gone;
      this.Nall -= gone;
      this.lost += gone;
    },
    /** one atom after another through the same slits: the same wave each time, a dot where it is found */
    shoot() {
      const H = this.hits,
        G = this.gun,
        tot = H.P.reduce((a, b) => a + b, 0);
      H.due = (H.due ?? 0) + G.per * (tot - (H.seen ?? 0));
      H.seen = tot;
      const many = H.due >= 1;
      for (; H.due >= 1; H.due--) {
        // a place drawn from what has just arrived
        let r = Math.random() * tot,
          i = 0;
        while (i < N - 1 && (r -= H.P[i]) > 0) i++;
        H.bins[i]++;
        H.dots.push([
          (i + Math.random() - N / 2) * (this.S / N),
          Math.random(),
        ]);
        H.all++;
      }
      if (many) {
        H.P.fill(0);
        H.seen = 0;
      }
      if (this.t - G.t0 > G.last) this.fire();
    },
    fire() {
      const G = this.gun;
      G.t0 = this.t;
      G.turn = (G.turn ?? 0) + 1;
      // knowing the slit leaves two separate waves, one per slit, whose counts add
      this.closed = this.o.watch ? (G.turn % 2 ? -1 : 1) : 0;
      this.R.fill(0);
      this.I.fill(0);
      this.Nc = this.Nall = 1;
      this.blob(G.x, G.y, 0, G.v, 1, G.w, G.wy);
      if (this.hits.watch !== this.o.watch)
        this.hits = { bins: new Array(N).fill(0), dots: [], all: 0 };
      Object.assign(this.hits, {
        P: new Float64Array(N),
        due: 0,
        seen: 0,
        watch: this.o.watch,
      });
      if (this.hits.dots.length > 4000) this.hits.dots.splice(0, 1000);
      this.lost = 0;
      this.E0 = null;
      this.nref = 0;
    },
    // ---------------------------------------------------------- measured from the wave
    energy() {
      const { R, I, V, n, P, S } = this,
        dA = (S / N) ** 2,
        s = this.str(this.l),
        D = this.D,
        k0 = (2 * PI) / S;
      this.density();
      if (this.o.add) this.dipoles();
      this.er ??= f64();
      this.ei ??= f64();
      const { er, ei } = this;
      er.set(R);
      ei.set(I);
      fx(er, ei);
      let lx = 0,
        kin = 0;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const p = j * N + i,
            d = er[p] * er[p] + ei[p] * ei[p],
            k = k0 * freq(i);
          kin += 0.5 * D * k * k * d;
          lx -= (j - N / 2) * (S / N) * k * d;
        }
      er.set(R);
      ei.set(I);
      fy(er, ei);
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const p = j * N + i,
            d = er[p] * er[p] + ei[p] * ei[p],
            k = k0 * freq(j);
          kin += 0.5 * D * k * k * d;
          lx += (i - N / 2) * (S / N) * k * d;
        }
      kin *= dA / N;
      const Lz = (lx * dA) / N;
      let pot = 0,
        int = 0,
        r2 = 0,
        tot = 0;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const p = j * N + i,
            d = n[p];
          tot += d;
          pot += V[p] * d;
          int +=
            0.5 * d * (s.g * d + (this.o.add ? P[p] : 0)) +
            0.4 * s.q * d * d * Math.sqrt(d);
          r2 += d * ((i - N / 2) ** 2 + (j - N / 2) ** 2);
        }
      const l = this.l,
        Nn = tot * dA,
        zz = Nn * (D / (4 * l * l) + (this.wz ** 2 * l * l) / (4 * D));
      return {
        kin,
        pot: pot * dA,
        int: int * dA,
        zz,
        Lz,
        N: Nn,
        I: r2 * dA * (S / N) ** 2, // Σ r² over the atoms
        E: kin + pot * dA + int * dA + zz - this.Om * Lz,
      };
    },
    /** whirls: places the phase turns by 2π around, inside the gas */
    whirls() {
      const { R, I, n } = this,
        dx = this.S / N,
        ph = (this.ph ??= f64()),
        L = [],
        lim = 0.12 * this.nref,
        wrap = (x) => x - 2 * PI * Math.round(x / (2 * PI));
      for (let i = 0; i < M; i++) ph[i] = Math.atan2(I[i], R[i]);
      const xi = Math.sqrt(
          this.D /
            2 /
            Math.max(1e-9, this.str(this.l).g * this.nref || this.D / 2)
        ),
        q = Math.max(3, Math.min(8, Math.round((2.5 * xi) / dx)));
      for (let j = q; j < N - q - 1; j++)
        for (let i = q; i < N - q - 1; i++) {
          const p = j * N + i,
            w =
              wrap(ph[p + 1] - ph[p]) +
              wrap(ph[p + 1 + N] - ph[p + 1]) +
              wrap(ph[p + N] - ph[p + 1 + N]) +
              wrap(ph[p] - ph[p + N]);
          if (Math.abs(w) < 1) continue;
          if (
            Math.min(n[p + q], n[p - q], n[p + q * N], n[p - q * N]) > lim &&
            (n[p + q] + n[p - q] + n[p + q * N] + n[p - q * N]) / 4 > 1.6 * lim
          )
            L.push({
              x: (i + 0.5 - N / 2) * dx,
              y: (j + 0.5 - N / 2) * dx,
              q: Math.sign(w),
            });
        }
      return (this.vort = L);
    },
    // ---------------------------------------------------------- putting things in
    each(f) {
      const dx = this.S / N;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++)
          f(j * N + i, (i - N / 2) * dx, (j - N / 2) * dx);
    },
    /** a Gaussian cloud of num atoms, moving */
    blob(x0, y0, vx, vy, num, w = 0.9, wy = w) {
      const A = Math.sqrt(num / (PI * w * wy)),
        D = this.D;
      this.each((p, x, y) => {
        const e = ((x - x0) / w) ** 2 / 2 + ((y - y0) / wy) ** 2 / 2;
        if (e > 30) return;
        const m = A * Math.exp(-e),
          th = (vx * (x - x0) + vy * (y - y0)) / D; // v = D∇θ
        this.R[p] += m * Math.cos(th);
        this.I[p] += m * Math.sin(th);
      });
    },
    twist(x0, y0, q, core) {
      this.each((p, x, y) => {
        const X = x - x0,
          Y = y - y0,
          r = Math.hypot(X, Y),
          th = q * Math.atan2(Y, X),
          m = core ? (r / Math.hypot(r, core * Math.SQRT2)) ** Math.abs(q) : 1,
          a = this.R[p],
          b = this.I[p],
          c = Math.cos(th),
          s = Math.sin(th);
        this.R[p] = m * (a * c - b * s);
        this.I[p] = m * (a * s + b * c);
      });
    },
    xi() {
      return Math.sqrt(
        this.D / (2 * Math.max(1e-6, this.str(this.l).g * this.peak()))
      );
    },
    peak() {
      let m = 0;
      for (let i = 0; i < M; i++) if (this.n[i] > m) m = this.n[i];
      return m;
    },
    place(k, x, y, dx, dy, dragged) {
      x *= 1e6;
      y *= 1e6;
      dx *= 1e6;
      dy *= 1e6;
      this.density();
      const mu = Math.max(4, this.str(this.l).g * this.peak());
      if (k === "cloud") {
        const v = dragged ? 2 : 0,
          o = this.o;
        // what is let in has the room's warmth: cooling it is up to you
        if (!this.Nall) Object.assign(o, { T: ROOM, ramp: 0, cool: false });
        this.Nall = Math.max(this.Nall, 0) + 500;
        const x0 = Math.max(0, 1 - (o.T / this.Tc()) ** this.pw);
        this.blob(x, y, dx * v, dy * v, Math.max(0.01, 500 * x0));
        this.Nc = this.density();
        if (!o.T) this.Nall = this.Nc;
      } else if (k === "vp" || k === "vm") {
        this.twist(x, y, k === "vp" ? 1 : -1, this.xi());
        this.renorm(this.Nc);
      } else if (k === "sol") {
        const L = Math.hypot(dx, dy),
          [ux, uy] = dragged && L > 0.2 ? [dx / L, dy / L] : [0, 1],
          xi = this.xi() * Math.SQRT2;
        this.each((p, X, Y) => {
          const f = Math.tanh(((X - x) * -uy + (Y - y) * ux) / xi);
          this.R[p] *= f;
          this.I[p] *= f;
        });
        this.renorm(this.Nc);
      } else if (LIGHT[k])
        this.things.push({
          k,
          x,
          y,
          v: 0,
          range: 2,
          x0: x,
          ...LIGHT[k].make(mu),
        });
      else if (k === "beam" || k === "well")
        this.things.push({
          k,
          x,
          y,
          A: k === "beam" ? 2 * mu : -mu,
          w: 0.7,
          v: 0,
          range: 2,
          x0: x,
        });
      else {
        const L = Math.hypot(dx, dy),
          [ax, ay, bx, by] =
            dragged && L > 0.5
              ? [x, y, x + dx, y + dy]
              : [x - this.S / 2, y, x + this.S / 2, y];
        this.things.push({
          k,
          x: ax,
          y: ay,
          x2: bx,
          y2: by,
          A: k === "slits" ? 400 : 1.5 * mu,
          w: k === "slits" ? 0.2 : 0.35,
          gap: 0.55,
          d: 2,
        });
      }
      this.E0 = null;
      this.nref = 0;
    },
    pick(x, y, s) {
      x *= 1e6;
      y *= 1e6;
      const tol = 16 / (s * 1e-6);
      let best = null,
        bd = Infinity;
      for (const q of this.things) {
        const d =
          q.x2 === undefined
            ? Math.max(0, Math.hypot(q.x - x, q.y - y) - q.w * 0.7)
            : SB.segDist(x, y, q.x, q.y, q.x2, q.y2)[0];
        if (d < tol && d < bd) [bd, best] = [d, q];
      }
      return best;
    },
    move(q, x, y) {
      const cx = q.x2 === undefined ? q.x : (q.x + q.x2) / 2,
        cy = q.x2 === undefined ? q.y : (q.y + q.y2) / 2;
      q.tx = q.x + x * 1e6 - cx;
      q.ty = q.y + y * 1e6 - cy;
      q.v = 0;
      this.E0 = null;
    },
    remove(q) {
      this.things = this.things.filter((p) => p !== q);
      this.E0 = null;
    },
    props(q) {
      const L = [
        {
          label: "strength",
          min: -300,
          max: 600,
          step: 1,
          k: "A",
          f: (v) => `${((v * 1000) / (2 * PI) / 1000).toFixed(2)} kHz × h`,
        },
        {
          label: "width of the light",
          min: 0.15,
          max: 2.5,
          step: 0.01,
          k: "w",
          f: (v) => v.toFixed(2) + " µm",
        },
      ];
      if (LIGHT[q.k]) L.push(...(LIGHT[q.k].knobs?.(q) ?? []));
      if (q.k === "beam" || q.k === "well" || LIGHT[q.k])
        L.push(
          {
            label: "sweeps from side to side at",
            min: 0,
            max: 8,
            step: 0.05,
            get: () => q.v,
            set: (v) => {
              if (!q.v) {
                q.x0 = q.x;
                q.s = q.range;
              }
              q.v = v;
              this.E0 = null;
            },
            f: (v) => v.toFixed(2) + " mm/s",
          },
          {
            label: "how far it sweeps",
            min: 0.5,
            max: 5,
            step: 0.1,
            k: "range",
            f: (v) => "±" + v.toFixed(1) + " µm",
          }
        );
      if (q.k === "slits")
        L.push(
          {
            label: "distance between the slits",
            min: 0.8,
            max: 5,
            step: 0.05,
            k: "d",
            f: (v) => v.toFixed(2) + " µm",
          },
          {
            label: "width of a slit",
            min: 0.2,
            max: 2,
            step: 0.05,
            k: "gap",
            f: (v) => v.toFixed(2) + " µm",
          },
          { label: "left slit shut", check: true, k: "shutL" },
          { label: "right slit shut", check: true, k: "shutR" }
        );
      return L;
    },
    dragLabel(dx, dy) {
      return `${(Math.hypot(dx, dy) * 2e6).toFixed(1)} mm/s for atoms`;
    },
    clock() {
      return `1 s on screen = ${(this.o.warp * (this.pace ?? 1)).toFixed(2)} ms${SB.late(this)}`;
    },
    env() {
      const re = (k) => (v) => {
        this.o[k] = v;
        this.E0 = null;
      };
      return [
        {
          label: "temperature of the gas",
          min: 1,
          max: 1e12,
          log: true,
          get: () => Math.max(1, this.o.T),
          set: (v) => {
            Object.assign(this.o, {
              T: v < 1.02 ? 0 : v,
              ramp: 0,
              cool: false,
            });
            if (!this.o.T) this.renorm((this.Nc = this.Nall));
            this.E0 = null;
          },
          f: (v) => (v < 1.02 ? "as cold as it gets" : fmtT(v)),
        },
        ...(this.Nall && this.o.T > this.Tc()
          ? [
              {
                label: `Cool it until it is one wave (below ${fmtT(this.Tc())})`,
                button: () => Object.assign(this.o, { cool: true, ramp: 0 }),
              },
            ]
          : []),
        {
          label: "atom",
          select: Object.entries(SP).map(([k, v]) => [k, v.name]),
          get: () => this.o.sp,
          set: (v) => {
            Object.assign(this.o, { sp: v, a: SP[v].a, add: SP[v].add });
            this.E0 = null;
          },
        },
        {
          label: "atoms",
          min: 100,
          max: 1e5,
          log: true,
          get: () => Math.max(100, this.Nall),
          set: (v) => {
            const f = v / this.Nall;
            this.Nall = v;
            this.Nc *= f;
            this.renorm(this.Nc);
            this.E0 = null;
          },
          f: (v) => v.toFixed(0),
        },
        {
          label: "time warp (ms per second)",
          min: 0.1,
          max: 20,
          log: true,
          k: "warp",
          f: (v) => v.toFixed(2),
        },
        {
          label: "how strongly atoms push apart (a_s, in Bohr radii)".replace(
            "a_s",
            "scattering length"
          ),
          min: -60,
          max: 250,
          step: 0.5,
          k: "a",
          set: re("a"),
          f: (v) => `${v.toFixed(1)} a<sub>0</sub>`,
        },
        {
          label: "three that meet leave (10⁻²⁸ cm⁶/s)",
          min: 0,
          max: 1000,
          step: 1,
          k: "K3",
          set: re("K3"),
          f: (v) => v.toFixed(0),
        },
        ...(this.o.sp === "Dy"
          ? [
              {
                label: "atoms act as magnets",
                check: true,
                get: () => this.o.add > 0,
                set: (v) => {
                  this.o.add = v ? SP.Dy.add : 0;
                  this.E0 = null;
                },
              },
            ]
          : []),
        {
          label: "trap",
          select: [
            ["bowl", "bowl"],
            ["ring", "ring"],
            ["box", "box"],
            ["none", "off"],
          ],
          k: "trap",
          set: re("trap"),
        },
        {
          label: "trap frequency",
          min: 10,
          max: 1000,
          log: true,
          k: "f",
          set: re("f"),
          f: (v) => v.toFixed(0) + " Hz",
        },
        {
          label: "squeeze across the plane",
          min: 50,
          max: 20000,
          log: true,
          k: "fz",
          set: re("fz"),
          f: (v) => v.toFixed(0) + " Hz",
        },
        {
          label: "radius of the box or ring",
          min: 1,
          max: 5,
          step: 0.05,
          k: "R",
          set: re("R"),
          f: (v) => v.toFixed(2) + " µm",
        },
        {
          label: "turn the trap (share of its frequency)",
          min: -0.95,
          max: 0.95,
          step: 0.01,
          k: "om",
          set: re("om"),
          f: (v) => v.toFixed(2),
        },
        {
          label: "how oval the bowl is (a grip to turn it by)",
          min: 0,
          max: 0.3,
          step: 0.005,
          k: "oval",
          set: re("oval"),
          f: (v) => v.toFixed(3),
        },
        {
          label: "more friction than the warm atoms give, $\\gamma$",
          min: 0,
          max: 0.1,
          step: 0.001,
          k: "gam",
          set: re("gam"),
          f: (v) => v.toFixed(3),
        },
        {
          label: "shake the trap (+), or let the hottest atoms out (−)",
          min: -100,
          max: 100,
          step: 1,
          k: "ramp",
          f: (v) => v.toFixed(0) + " nK/ms",
        },
        {
          label: "tilt the plane: gravity pulls down the screen",
          min: 0,
          max: 30,
          step: 0.1,
          k: "tilt",
          set: re("tilt"),
          f: (v) => v.toFixed(1) + "°",
        },
        {
          label: "air left in the chamber",
          min: 1e-10,
          max: 1e5,
          log: true,
          k: "P",
          f: (v) =>
            `${SB.si(v, "Pa")}: an atom stays ${SB.span(1 / strays(this.o.sp, v, this.Twall), 2)}`,
        },
        {
          label: "atoms leave at the rim",
          check: true,
          k: "edge",
        },
        { label: "colour shows the wave's phase", check: true, k: "hue" },
        ...(this.gun
          ? [
              {
                label: "watch which slit each atom takes",
                check: true,
                get: () => this.o.watch,
                set: (v) => {
                  this.o.watch = v;
                  this.fire();
                },
              },
            ]
          : []),
      ];
    },
    // ---------------------------------------------------------- the picture
    fieldsOf() {
      if (!this.Nall) return [];
      const dx = this.S / N,
        at = (X, Y) => {
          const i = Math.round((X * 1e6) / dx) + N / 2,
            j = Math.round((Y * 1e6) / dx) + N / 2;
          return i < 2 || j < 2 || i > N - 3 || j > N - 3 ? -1 : j * N + i;
        },
        { R, I, n, V, P } = this,
        lim = 0.04 * this.nref,
        L = [
          {
            name: "flow of the superfluid, v",
            col: "44,90,160",
            f: (X, Y) => {
              const p = at(X, Y);
              if (p < 0 || n[p] < lim) return [0, 0];
              const g = (d) =>
                (this.D *
                  (R[p] * (I[p + d] - I[p - d]) -
                    I[p] * (R[p + d] - R[p - d]))) /
                (2 * dx * n[p]);
              return [g(1), g(N)];
            },
          },
          {
            name: "push of the trap and the light",
            col: "91,75,138",
            f: (X, Y) => {
              const p = at(X, Y);
              return p < 0
                ? [0, 0]
                : [V[p - 1] - V[p + 1], V[p - N] - V[p + N]];
            },
          },
        ];
      if (this.o.add)
        L.push({
          name: "pull between the atoms' magnets",
          col: "192,57,43",
          f: (X, Y) => {
            const p = at(X, Y);
            return p < 0 ? [0, 0] : [P[p - 1] - P[p + 1], P[p - N] - P[p + N]];
          },
        });
      // still gas: no arrows from rounding noise
      return L.filter((F, i) => i || this.moving);
    },
    draw(c, W, H, sm) {
      const s = sm * 1e-6,
        S = this.S,
        PT = (x, y) => [W / 2 + x * s, H / 2 - y * s],
        { R, I, n } = this;
      this.density();
      const pk = this.peak();
      this.nref = this.nref ? this.nref + 0.08 * (pk - this.nref) : pk;
      const nr = this.nref || 1;
      if (!this.img) {
        this.cv = document.createElement("canvas");
        this.cv.width = this.cv.height = N;
        this.cx = this.cv.getContext("2d");
        this.img = this.cx.createImageData(N, N);
      }
      // the warm atoms, spread by their heat (Bose–Einstein, ideal gas)
      const warm = this.o.T > 0 ? Math.max(0, this.Nall - this.Nc) : 0,
        kT = this.kT,
        d = this.img.data;
      let w0 = 0,
        z = 1; // the fugacity: 1 while there is a wave, less above T_c
      if (warm) {
        // Σ over the cells of g₂(z e^{−V/kT}), so the total is right
        const sum = (z) => {
          let t = 0;
          for (let i = 0; i < M; i += 7)
            t += 7 * g2(z * Math.exp(-Math.max(0, this.V[i]) / kT));
          return t * (S / N) ** 2;
        };
        if (this.o.T > this.Tc()) {
          const per = (kT * kT) / (2 * PI * this.D * this.wz); // atoms per µm² for g₂ = 1
          let lo = 0,
            hi = 1;
          if (per * sum(1) > warm)
            for (let i = 0; i < 24; i++) {
              z = (lo + hi) / 2;
              if (per * sum(z) > warm) hi = z;
              else lo = z;
            }
          z = Math.max(z, 1e-6);
        }
        w0 = warm / sum(z);
      }
      const warmAt = (p) => w0 * g2(z * Math.exp(-Math.max(0, this.V[p]) / kT));
      this.warmTop = w0 * g2(z);
      // both are drawn on one scale, so a wave of a few atoms does not look like a full one
      const top = Math.max(nr, this.warmTop),
        hot = this.o.T > this.Tc();
      const flow = [0, 0];
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const p = j * N + i,
            q = 4 * ((N - 1 - j) * N + i),
            u = hot ? 0 : Math.min(1, n[p] / top),
            a = Math.pow(u, 0.6);
          let r, g, b;
          if (this.o.hue) {
            const h = Math.atan2(I[p], R[p]);
            r = 0.55 + 0.42 * Math.cos(h);
            g = 0.5 + 0.38 * Math.cos(h - 2.094);
            b = 0.58 + 0.42 * Math.cos(h + 2.094);
          } else {
            r = 0.62 - 0.55 * u;
            g = 0.8 - 0.58 * u;
            b = 0.95 - 0.42 * u;
          }
          r = 1 - a * (1 - r);
          g = 1 - a * (1 - g);
          b = 1 - a * (1 - b);
          if (warm) {
            const e = 0.55 * Math.sqrt(Math.min(1, warmAt(p) / top));
            g *= 1 - 0.4 * e;
            b *= 1 - 0.85 * e;
          }
          d[q] = 255 * r;
          d[q + 1] = 255 * g;
          d[q + 2] = 255 * b;
          d[q + 3] = 255 * Math.min(1, 1.3 * a + (warm ? 0.6 : 0));
          if (u > 0.05 && i && j && i < N - 1 && j < N - 1) {
            const v =
              R[p] * (I[p + 1] - I[p - 1]) - I[p] * (R[p + 1] - R[p - 1]);
            flow[0] += v * v;
            flow[1] += n[p] * n[p];
          }
        }
      const vv = (Math.sqrt(flow[0] / (flow[1] || 1)) * (this.D * N)) / 2 / S;
      this.moving = !hot && vv > 0.01;
      this.cx.putImageData(this.img, 0, 0);
      // cell centres sit half a cell off the corner
      const [x0, y0] = PT(-S / 2 - S / N / 2, S / 2 - S / N / 2);
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = "high";
      c.drawImage(this.cv, x0, y0, S * s, S * s);
      this.warmDots(c, PT, warm, kT);
      c.strokeStyle = "#e2e8f0";
      c.lineWidth = 1;
      c.strokeRect(...PT(-S / 2, S / 2), S * s, S * s);
      // where the trap's wall reaches the gas's own energy
      const o = this.o;
      c.strokeStyle = "rgba(91,75,138,.55)";
      c.setLineDash([5, 5]);
      c.beginPath();
      if (o.trap === "ring") {
        c.arc(W / 2, H / 2, o.R * s, 0, 7);
      } else if (o.trap === "box")
        c.rect(...PT(-o.R, o.R), 2 * o.R * s, 2 * o.R * s);
      c.stroke();
      c.setLineDash([]);
      for (const q of this.things) {
        const col = q.A > 0 ? "56,161,105" : "197,48,48",
          [X, Y] = PT(q.x, q.y);
        if (q.x2 === undefined) {
          const g = c.createRadialGradient(X, Y, 0, X, Y, q.w * 1.3 * s);
          g.addColorStop(0, `rgba(${col},.75)`);
          g.addColorStop(1, `rgba(${col},0)`);
          c.fillStyle = g;
          c.beginPath();
          c.arc(X, Y, q.w * 1.3 * s, 0, 7);
          c.fill();
          if (q === this.sel) {
            c.strokeStyle = "#3182ce";
            c.lineWidth = 2;
            c.stroke();
          }
        } else {
          const L = Math.hypot(q.x2 - q.x, q.y2 - q.y),
            at = (u) =>
              PT(q.x + ((q.x2 - q.x) * u) / L, q.y + ((q.y2 - q.y) * u) / L),
            cut =
              q.k === "slits"
                ? [-1, 1]
                    .filter(
                      (e) => this.closed !== e && !(e < 0 ? q.shutL : q.shutR)
                    )
                    .map((e) => [
                      L / 2 + (e * q.d) / 2 - q.gap / 2,
                      L / 2 + (e * q.d) / 2 + q.gap / 2,
                    ])
                : [],
            ends = [0, ...cut.flat(), L];
          c.strokeStyle =
            q === this.sel ? "rgba(49,130,206,.8)" : `rgba(${col},.6)`;
          c.lineWidth = Math.max(3, q.w * s);
          c.beginPath();
          for (let i = 0; i < ends.length; i += 2) {
            c.moveTo(...at(ends[i]));
            c.lineTo(...at(ends[i + 1]));
          }
          c.stroke();
        }
      }
      for (const v of this.whirls()) {
        const [X, Y] = PT(v.x, v.y);
        c.strokeStyle = v.q > 0 ? "#c53030" : "#2c5282";
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(X, Y, 6, 0.4, 5.6);
        c.stroke();
        // the arrowhead at the end the flow leaves by
        const e = v.q > 0 ? -0.4 - 0 : 0.4,
          ex = X + 6 * Math.cos(e),
          ey = Y + 6 * Math.sin(e),
          t = v.q > 0 ? -1 : 1;
        c.fillStyle = c.strokeStyle;
        c.beginPath();
        c.moveTo(ex, ey + 4 * t);
        c.lineTo(ex - 3.5, ey - 1.5 * t);
        c.lineTo(ex + 3.5, ey - 1.5 * t);
        c.fill();
      }
      if (this.Om)
        SB.text(
          c,
          `seen turning with the trap, ${((this.Om * 1000) / 2 / PI).toFixed(0)} times a second`,
          12,
          H - 60,
          "#4a5568",
          11
        );
      if (this.hits) {
        // the camera's picture and the count under it
        const [, ty] = PT(0, CAM);
        c.strokeStyle = "#4a5568";
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(PT(-S / 2, 0)[0], ty);
        c.lineTo(PT(S / 2, 0)[0], ty);
        c.stroke();
        c.fillStyle = "#1a202c";
        for (const [x, u] of this.hits.dots)
          c.fillRect(PT(x, 0)[0], ty - 58 - u * 46, 2, 2);
        const mx = Math.max(1, ...this.hits.bins);
        c.fillStyle = "rgba(197,48,48,.45)";
        this.hits.bins.forEach((b, i) => {
          const X = PT((i - N / 2) * (S / N), 0)[0];
          c.fillRect(X, ty - (50 * b) / mx, (S / N) * s, (50 * b) / mx);
        });
        SB.text(
          c,
          `${this.hits.all} atoms found, one at a time`,
          PT(-S / 2, 0)[0] + 6,
          ty - 112,
          "#2d3748",
          11
        );
      }
      if (this.note) SB.text(c, this.note, 12, 70, "#9c4221", 12);
    },
    // ---------------------------------------------------------- the panel
    /** some of the warm atoms, at their real speeds while those can be followed */
    warmDots(c, PT, warm, kT) {
      const { S, D, V, w } = this,
        v = Math.sqrt(kT * D), // √(kT/m), µm/ms
        dt = Math.max(0, this.t - (this.tw ?? this.t)),
        L = (this.dots ??= []),
        dx = S / N,
        cell = (x, y) =>
          Math.max(1, Math.min(N - 2, Math.round(y / dx + N / 2))) * N +
          Math.max(1, Math.min(N - 2, Math.round(x / dx + N / 2)));
      this.tw = this.t;
      const seen = Math.min(1, 1.5 - (v * dt) / (0.04 * S));
      if (!warm || seen <= 0) {
        L.length = 0;
        if (warm)
          SB.text(
            c,
            `atoms fly at ${SB.si(Math.sqrt(3) * v * 1e-3, "m/s")}: too fast to draw one by one`,
            PT(-S / 2, 0)[0] + 10,
            PT(0, -S / 2)[1] - 12,
            "#7b341e",
            11
          );
        return;
      }
      const bell = () =>
        Math.sqrt(-2 * Math.log(1 - Math.random())) *
        Math.cos(2 * PI * Math.random());
      // warmer or colder than a moment ago: they speed up or slow down, and the cloud swells or shrinks
      if (this.vd && this.vd !== v) {
        const wide = (v) => Math.min(v / w, 0.29 * S),
          f = v / this.vd,
          g = this.o.trap === "bowl" ? wide(v) / wide(this.vd) : 1;
        for (const q of L) {
          q[0] *= g;
          q[1] *= g;
          q[2] *= f;
          q[3] *= f;
        }
      }
      this.vd = v;
      const n = Math.round(150 * Math.min(1, warm / this.Nall));
      if (L.length > n) L.length = n;
      while (L.length < n) {
        let x, y;
        for (let k = 0; k < 40; k++) {
          x = (Math.random() - 0.5) * S;
          y = (Math.random() - 0.5) * S;
          if (Math.random() < Math.exp(-Math.max(0, V[cell(x, y)]) / kT)) break;
        }
        L.push([x, y, v * bell(), v * bell()]);
      }
      const m = Math.max(1, Math.min(12, Math.ceil((dt * w) / 0.15))),
        h = dt / m;
      c.fillStyle = `rgba(192,86,33,${0.8 * seen})`;
      c.beginPath();
      for (const q of L) {
        for (let k = 0; k < m; k++) {
          const p = cell(q[0], q[1]),
            a = (h * D) / (2 * dx);
          q[2] -= a * (V[p + 1] - V[p - 1]);
          q[3] -= a * (V[p + N] - V[p - N]);
          for (const i of [0, 1]) {
            q[i] += h * q[i + 2];
            if (Math.abs(q[i]) > S / 2) {
              q[i] = Math.sign(q[i]) * S - q[i];
              q[i + 2] *= -1;
            }
          }
        }
        const [X, Y] = PT(q[0], q[1]);
        c.moveTo(X + 1.7, Y);
        c.arc(X, Y, 1.7, 0, 2 * PI);
      }
      c.fill();
    },
    readout() {
      if (!this.Nall)
        return `<h3>Gas</h3><p class="note">Pick the gas, then tap the view. It comes in at the room's temperature: cool it, and below a few hundred billionths of a kelvin its atoms fall into one wave.</p>`;
      this.density();
      const E = this.energy(),
        o = this.o,
        s = this.str(this.l),
        g = s.g,
        pk = this.peak(),
        cs = Math.sqrt(this.D * g * pk),
        row = (a, b) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`,
        kHz = (v) => `${(v / 2 / PI).toFixed(4)} kHz`,
        open =
          o.gam ||
          o.T ||
          o.ramp ||
          o.edge ||
          o.K3 ||
          this.things.some((q) => q.v);
      let h = row(
        "atoms in the wave" + (o.T ? " · warm" : ""),
        `${o.T > this.Tc() ? 0 : E.N.toFixed(E.N < 10 ? 3 : 0)}${o.T ? ` · ${Math.max(0, this.Nall - this.Nc).toFixed(0)}` : ""}`
      );
      h =
        row(
          "temperature · one wave below",
          `${o.T ? fmtT(o.T) : "under 1 nK"} · ${fmtT(this.Tc())}`
        ) + h;
      if (o.T)
        h += row(
          "speed of a warm atom, $\\sqrt{\\frac{3k_{B}T}{m}}$",
          SB.si(Math.sqrt(3 * this.kT * this.D) * 1e-3, "m/s")
        );
      if (o.T > this.Tc())
        return `<h3>${SP[o.sp].name} gas, ${fmtT(o.T)}</h3><table>${h}${row("time", `${this.t.toFixed(2)} ms`)}</table>
        <p class="note">An ordinary gas: the atoms fly about on their own. ${this.kT > 20 * this.w * 5 ? "It is too warm for the trap to gather it, so it fills the chamber. " : ""}Lower its temperature: below ${fmtT(this.Tc())} the atoms begin to share one wave (Bose–Einstein condensation).</p>`;
      h += row("energy per atom, $\\frac{E}{Nh}$", kHz(E.E / E.N));
      h += row(
        "energy drift since start",
        open
          ? "gas not left alone"
          : fmtE(Math.abs((E.E - this.E0) / (E.E || 1)), 1)
      );
      if (g < 0)
        h += row(
          "they pull: it falls in above about",
          `${((5.85 * this.D) / -g).toFixed(0)} atoms`
        );
      if (g > 0 && !this.gun) {
        h += row("speed of sound at the centre", `${cs.toFixed(2)} mm/s`);
        h += row("healing length $\\xi$", `${this.xi().toFixed(3)} µm`);
      }
      h += row(
        "thickness across the plane, $\\ell$",
        `${this.l.toFixed(3)} µm`
      );
      if (this.vort.length || this.Om) {
        const up = this.vort.filter((v) => v.q > 0).length;
        h += row("vortices ↺ · ↻", `${up} · ${this.vort.length - up}`);
        h += row(
          "angular momentum per atom",
          `${(E.Lz / E.N).toFixed(3)} $\\hbar$`
        );
      }
      if (this.Om) {
        h += row(
          "turning, against a solid's",
          `${((100 * E.Lz * this.D) / (this.Om * E.I)).toFixed(1)} %`
        );
      }
      if (o.trap === "ring")
        h += row("whole turns of phase round the ring", this.winding());
      const wall = this.things.find((q) => q.k === "wall");
      if (wall) {
        const [a, b, ph] = this.sides(wall);
        h += row(
          "atoms on each side of the sheet",
          `${a.toFixed(0)} · ${b.toFixed(0)}`
        );
        h += row("phase difference across it", `${ph.toFixed(3)} rad`);
      }
      const spot = this.things.find((q) => q.k === "beam" && q.v);
      if (spot) {
        h += row(
          "laser's speed ÷ speed of sound",
          (spot.v / (cs || 1)).toFixed(2)
        );
      }
      if (o.add) h += row("peak ÷ dip of the density", this.contrast());
      if ((o.edge || o.K3 || this.lost) && !this.gun)
        h += row("atoms that left", this.lost.toFixed(0));
      if (this.gun) {
        const lam = (2 * PI * this.D) / this.gun.v,
          sl = this.things.find((q) => q.k === "slits");
        h += row(
          "wavelength of one atom, $\\lambda=\\frac{h}{mv}$",
          `${lam.toFixed(3)} µm`
        );
        if (sl)
          h += row(
            "fringe spacing expected, $\\frac{\\lambda L}{d}$",
            `${((lam * (CAM - sl.y)) / sl.d).toFixed(2)} µm`
          );
      }
      h += row("time", `${this.t.toFixed(2)} ms`);
      return `<h3>${SP[o.sp].name} gas, ${o.T ? `${fmtT(o.T)}: part of it is one wave` : "so cold that it is one wave"}</h3><table>${h}</table>
        <p class="note">One wave for every atom (Gross–Pitaevskii), flat because the trap is tight across the plane. Seen from above, so gravity acts only if the plane is tilted. The warm gas is an ideal one: it is drawn and counted, but does not push the wave, and its friction $\\gamma=\\frac{12a^{2}mk_{B}T}{\\pi\\hbar^{2}}$ calms the wave.${o.add ? " Quantum fluctuations are included: without them these droplets would collapse." : ""}</p>`;
    },
    winding() {
      // the phase added up once round the ring
      const m = 200,
        dx = this.S / N;
      let s = 0,
        last = null;
      for (let i = 0; i <= m; i++) {
        const a = (2 * PI * i) / m,
          p =
            (Math.round((this.o.R * Math.sin(a)) / dx) + N / 2) * N +
            Math.round((this.o.R * Math.cos(a)) / dx) +
            N / 2,
          h = Math.atan2(this.I[p], this.R[p]);
        if (last !== null)
          s += h - last - 2 * PI * Math.round((h - last) / (2 * PI));
        last = h;
      }
      return Math.round(s / (2 * PI));
    },
    sides(q) {
      const A = [0, 0, 0, 0],
        c = [0, 0],
        L = Math.hypot(q.x2 - q.x, q.y2 - q.y),
        dA = (this.S / N) ** 2;
      this.each((p, x, y) => {
        const d = ((x - q.x) * -(q.y2 - q.y) + (y - q.y) * (q.x2 - q.x)) / L,
          k = d > 0 ? 1 : 0;
        c[k] += this.n[p] * dA;
        A[2 * k] += this.R[p];
        A[2 * k + 1] += this.I[p];
      });
      const ph = Math.atan2(A[3], A[2]) - Math.atan2(A[1], A[0]);
      return [c[1], c[0], ph - 2 * PI * Math.round(ph / (2 * PI))];
    },
    /** highest density against the lowest between peaks, along the line joining the two highest peaks */
    contrast() {
      const n = this.n,
        L = [];
      for (let j = 3; j < N - 3; j++)
        for (let i = 3; i < N - 3; i++) {
          const p = j * N + i;
          if (n[p] < 0.25 * this.nref) continue;
          let top = true;
          for (let a = -2; a <= 2 && top; a++)
            for (let b = -2; b <= 2; b++)
              if (n[p + a * N + b] > n[p]) top = false;
          if (top) L.push([i, j, n[p]]);
        }
      this.drops = L.length;
      if (L.length < 2) return "one smooth cloud";
      L.sort((a, b) => b[2] - a[2]);
      const [a] = L,
        b = L.slice(1).sort(
          (p, q) =>
            Math.hypot(p[0] - a[0], p[1] - a[1]) -
            Math.hypot(q[0] - a[0], q[1] - a[1])
        )[0];
      let lo = Infinity;
      for (let u = 0; u <= 1; u += 0.02)
        lo = Math.min(
          lo,
          n[
            Math.round(a[1] + (b[1] - a[1]) * u) * N +
              Math.round(a[0] + (b[0] - a[0]) * u)
          ]
        );
      return a[2] / lo < 2
        ? "one smooth cloud"
        : `${(a[2] / lo).toFixed(1)} · ${L.length} droplets`;
    },
    eqs() {
      if (!this.Nall) return [];
      const o = this.o,
        L = [
          [
            "The wave all the atoms share (Gross–Pitaevskii)",
            String.raw`i\hbar\frac{\partial\psi}{\partial t}=\left[-\frac{\hbar^{2}}{2m}\nabla^{2}+V${this.Om ? String.raw`-\Omega\hat{L}_{z}` : ""}${o.a ? String.raw`+g\left|\psi\right|^{2}` : ""}${o.add ? String.raw`+\Phi_{dd}+g_{q}\left|\psi\right|^{3}` : ""}\right]\psi`,
          ],
          [
            "Its flow is the slope of its phase",
            String.raw`\psi=\sqrt{n}\,e^{i\theta},\qquad\vec{v}=\frac{\hbar}{m}\nabla\theta`,
          ],
        ];
      if (o.K3)
        L.push([
          "Three that meet leave; a pull wins above a critical number",
          String.raw`\frac{dn}{dt}=-K_{3}n^{3},\qquad N_{c}\approx\frac{5.85}{\sqrt{8\pi}}\frac{l_{z}}{\left|a_{s}\right|}`,
        ]);
      if (o.a > 0 && !this.gun)
        L.push([
          "How strongly atoms push, and how fast sound goes",
          String.raw`g=\frac{4\pi\hbar^{2}a_{s}}{m}\frac{1}{\sqrt{2\pi}\,l},\qquad c=\sqrt{\frac{gn}{m}},\qquad\xi=\frac{\hbar}{\sqrt{2mgn}}`,
        ]);
      if (this.vort.length || o.trap === "ring" || this.Om)
        L.push([
          "Circulation comes in whole steps",
          String.raw`\oint\vec{v}\cdot d\vec{\ell}=q\frac{h}{m},\quad q\in\mathbb{Z}${this.Om ? String.raw`;\qquad n_{v}=\frac{2\Omega m}{h}` : ""}`,
        ]);
      if (this.gamma)
        L.push([
          "Friction with the warm gas",
          String.raw`\left(i-\gamma\right)\hbar\frac{\partial\psi}{\partial t}=\left(\hat{H}-\mu\right)\psi`,
        ]);
      if (o.T || o.ramp)
        L.push([
          "Share of atoms in the wave",
          {
            bowl: String.raw`\frac{N_{0}}{N}=1-\left(\frac{T}{T_{c}}\right)^{3},\qquad k_{B}T_{c}=\hbar\bar{\omega}\left(\frac{N}{\zeta\left(3\right)}\right)^{1/3}`,
            ring: String.raw`\frac{N_{0}}{N}=1-\left(\frac{T}{T_{c}}\right)^{5/2},\qquad N=\zeta\left(\frac{5}{2}\right)\frac{2\pi R}{\hbar}\sqrt{\frac{mk_{B}T_{c}}{2\pi}}\frac{\left(k_{B}T_{c}\right)^{2}}{\hbar^{2}\omega\omega_{z}}`,
          }[o.trap] ??
            String.raw`\frac{N_{0}}{N}=1-\left(\frac{T}{T_{c}}\right)^{2},\qquad k_{B}T_{c}=\sqrt{\frac{2\pi\hbar^{3}\omega_{z}N}{\zeta\left(2\right)mA}}`,
        ]);
      if (this.things.some((q) => q.k === "wall"))
        L.push([
          "Current through a thin barrier (Josephson)",
          String.raw`I=I_{c}\sin\Delta\theta,\qquad\hbar\frac{d\Delta\theta}{dt}=-\Delta\mu`,
        ]);
      if (this.gun)
        L.push([
          "Where one atom may be found",
          o.watch
            ? String.raw`P\left(x\right)=\left|\psi_{1}\right|^{2}+\left|\psi_{2}\right|^{2}`
            : String.raw`P\left(x\right)=\left|\psi_{1}+\psi_{2}\right|^{2},\qquad\Delta x=\frac{\lambda L}{d},\quad\lambda=\frac{h}{mv}`,
        ]);
      if (this.Nall && !this.gun)
        L.push([
          "Air left in the chamber throws atoms out",
          String.raw`\frac{dN}{dt}=-\frac{P}{k_{B}T_{\mathrm{wall}}}\sigma vN,\qquad\sigma=8.08\left(\frac{C_{6}}{\hbar v}\right)^{2/5}`,
        ]);
      if (o.add)
        L.push([
          "Pull between flat clouds of magnets, by wave number",
          String.raw`\tilde{\Phi}_{dd}\left(k\right)=\frac{4\pi\hbar^{2}a_{dd}}{m\sqrt{2\pi}\,l}\left[2-3\sqrt{\pi}\,q\,e^{q^{2}}\operatorname{erfc}\left(q\right)\right]\tilde{n}\left(k\right),\quad q=\frac{kl}{\sqrt{2}}`,
        ]);
      return L;
    },
  };
  const mul = (R, I, a, b) => {
    for (let i = 0; i < M; i++) {
      const x = R[i];
      R[i] = x * a[i] - I[i] * b[i];
      I[i] = x * b[i] + I[i] * a[i];
    }
  };
  /** Bose's sum Σ zᵏ/k² */
  const bose = (z) => {
    if (z > 0.995) return 1.6449 - (1 - z) * (1 - Math.log(1 - z + 1e-12));
    let s = 0,
      p = z;
    for (let k = 1; k < 14 && p > 1e-6; k++, p *= z) s += p / (k * k);
    return s;
  };
  // it is asked for in every cell of every picture, so it is read from a table; near 1 it is steep
  const G2 = Float64Array.from({ length: 1025 }, (_, i) => bose(i / 1024));
  const g2 = (z) => {
    if (z > 0.97) return bose(z);
    const u = z * 1024,
      i = u | 0;
    return G2[i] + (u - i) * (G2[i + 1] - G2[i]);
  };

  // ------------------------------------------------------------ examples
  /** a gas at rest in its trap, settled */
  const still = (n, S, o = {}, steps = 160) => {
    Object.assign(C.o, o);
    C.S = S;
    C.view = S * 1.12e-6;
    C.clear();
    C.Nc = C.Nall = n;
    const w = Math.max(0.8, S / 6);
    if (C.o.trap === "bowl") C.blob(0, 0, 0, 0, n, w);
    else C.R.fill(Math.sqrt(n) / S);
    C.potential();
    // a first guess where the pushes balance (Thomas–Fermi)
    for (let k = 0; k < 6; k++) {
      C.density();
      C.wantBins = false;
      C.thickness();
      const g = C.str(C.l).g;
      if (!g || C.o.add) break;
      let lo = -50,
        hi = 5000;
      const dA = (S / N) ** 2;
      for (let i = 0; i < 40; i++) {
        const mu = (lo + hi) / 2;
        let t = 0;
        for (let p = 0; p < M; p++) t += Math.max(0, mu - C.V[p]);
        if ((t * dA) / g > n) hi = mu;
        else lo = mu;
      }
      for (let p = 0; p < M; p++) {
        C.R[p] = Math.sqrt(Math.max(0, lo - C.V[p]) / g);
        C.I[p] = 0;
      }
    }
    C.relax(steps);
  };
  C.still = still;
  C.presets = [
    [
      "A spun superfluid fills with vortices",
      () => {
        still(3000, 13);
        // a little roughness, as any real trap has, lets the first whirls in
        C.each((p) => {
          C.R[p] *= 1 + 0.02 * (Math.random() - 0.5);
          C.I[p] += 0.02 * C.R[p] * (Math.random() - 0.5);
        });
        Object.assign(C.o, { om: 0.8, gam: 0.06, oval: 0.05, warp: 3 });
      },
    ],
    [
      "Bosenova: the push turns into a pull",
      () => {
        still(2000, 13, {
          sp: "Rb85",
          a: 30,
          add: 0,
          f: 180,
          K3: 0,
          warp: 0.5,
        });
        // a magnet turned to the right strength changes the sign of the force between the atoms
        C.again = [
          1,
          () => {
            C.again = null;
            Object.assign(C.o, { a: -20, K3: 20, edge: true });
            C.E0 = null;
          },
        ];
      },
    ],
    [
      "Cooling: the atoms fall into one wave",
      () => {
        still(2000, 13, {}, 1);
        // above the critical temperature there is no order: noise
        C.each((p) => {
          C.R[p] = Math.random() - 0.5;
          C.I[p] = Math.random() - 0.5;
        });
        C.Nc = 1;
        C.renorm(1);
        Object.assign(C.o, {
          T: C.Tc() * 1.15,
          ramp: -45,
          gam: 0.08,
          hue: true,
          warp: 1.5,
        });
      },
    ],
    [
      "Two clouds meet and make stripes",
      () => {
        still(1, 24, { a: 5, trap: "none", edge: true, warp: 0.5 }, 0);
        C.R.fill(0);
        C.I.fill(0);
        C.blob(-2.5, 0, 0, 0, 500, 0.45);
        C.blob(2.5, 0, 0, 0, 500, 0.45);
        C.Nc = C.Nall = C.density();
        C.renorm(1000);
        C.Nc = C.Nall = 1000;
        C.E0 = null;
        const R0 = C.R.slice();
        C.again = [
          4,
          () => {
            C.R.set(R0);
            C.I.fill(0);
            C.Nc = 1000;
            C.t = C.lost = 0;
            C.E0 = null;
          },
        ];
      },
    ],
    [
      "A laser dragged through: slow is free, fast sheds vortices",
      () => {
        C.o.trap = "box";
        C.o.R = 5;
        still(4200, 12, { trap: "box", R: 5 }, 120);
        const mu = C.str(C.l).g * C.peak();
        C.things.push({
          k: "beam",
          x: -3.4,
          y: 0,
          x0: 0,
          A: 2 * mu,
          w: 0.8,
          v: 0,
          range: 3.4,
          s: 0,
        });
        C.relax(120);
        Object.assign(C.things[0], { v: 0.55 * Math.sqrt(C.D * mu) });
        C.sel = C.things[0];
        C.o.warp = 1.2;
      },
    ],
    [
      "A current that never stops",
      () => {
        still(2500, 13, { trap: "ring", R: 3.8, f: 500 }, 160);
        C.twist(0, 0, 3, 0);
        C.relax(20);
        C.o.hue = true;
      },
    ],
    [
      "Atoms tunnel back and forth through a sheet of light",
      () => {
        still(1500, 11, { a: 20 }, 60);
        C.things.push({
          k: "wall",
          x: 0,
          y: -5.5,
          x2: 0,
          y2: 5.5,
          A: 27,
          w: 0.55,
        });
        C.relax(260);
        // set one side's phase ahead by a quarter turn: a current starts with nothing pushing it
        C.each((p, x) => {
          if (x > 0) {
            const a = C.R[p];
            C.R[p] = -C.I[p];
            C.I[p] = a;
          }
        });
        Object.assign(C.o, { hue: true, warp: 3 });
      },
    ],
    [
      "One atom, two slits: it takes both",
      () => {
        C.o.trap = "none";
        still(
          1,
          16,
          { trap: "none", a: 0, edge: true, hue: true, warp: 0.8 },
          0
        );
        C.things.push({
          k: "slits",
          x: -8,
          y: -3,
          x2: 8,
          y2: -3,
          A: 400,
          w: 0.2,
          gap: 0.6,
          d: 2,
        });
        C.gun = { x: 0, y: -5.3, v: 7, w: 1.7, wy: 0.75, per: 120, last: 2.6 };
        C.hits = { bins: new Array(N).fill(0), dots: [], all: 0 };
        C.fire();
      },
    ],
    [
      "A supersolid: a crystal that is also superfluid",
      () => {
        solid(92);
        Object.assign(C.o, { om: 0.12, gam: 0.03, warp: 6 });
      },
    ],
    [
      "A dark soliton bends and breaks",
      () => {
        still(3000, 13);
        C.place("sol", 0.2e-6, 0, 0.12e-6, 1e-6, true);
        C.o.warp = 0.8;
      },
    ],
  ];
  /** magnetic atoms: with weak enough pushing apart, the smooth cloud ripples into droplets that share one wave */
  const solid = (a, n = 60000, S = 16, steps = 420) => {
    Object.assign(C.o, { sp: "Dy", a, add: 130.8, f: 53, fz: 130, warp: 8 });
    C.S = S;
    C.view = S * 1.12e-6;
    C.clear();
    C.Nc = C.Nall = n;
    C.l = 1.6;
    // seven droplets as a first guess; the atoms then settle where they like
    C.each((p, x, y) => {
      let m = 0.02 * Math.exp(-(x * x + y * y) / 24);
      for (let i = 0; i < 7; i++) {
        const X = i ? 3.3 * Math.cos((i * PI) / 3) : 0,
          Y = i ? 3.3 * Math.sin((i * PI) / 3) : 0;
        m += Math.exp(-((x - X) ** 2 + (y - Y) ** 2) / 1.2);
      }
      C.R[p] = m;
    });
    C.renorm(n);
    C.relax(steps);
  };
  C.solid = solid;
  C.D_of = D_of;
  // in a file: the wave itself; its density and the traps' potential follow from it
  C.saving = {
    not: [
      "V",
      "V0",
      "n",
      "P",
      "xr",
      "xi",
      "yr",
      "yi",
      "dots",
      "cv",
      "cx",
      "img",
    ].concat(["key", "vkey", "again", "shows"]),
  };
  C.opened = function () {
    this.potential();
    for (let i = 0; i < this.n.length; i++)
      this.n[i] = this.R[i] ** 2 + this.I[i] ** 2;
  };
  SB.cold = C;
})();
