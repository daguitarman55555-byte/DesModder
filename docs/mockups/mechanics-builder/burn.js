/*
 * What a gas becomes when it burns or bursts, and the wave it sends out.
 *  - Heat, heat capacity and entropy of each product from the molecule itself: its
 *    vibrations, its turning and its lowest electronic levels (statistical mechanics).
 *  - Which products there are at any temperature: the mixture with the least free energy.
 *  - Chapman and Jouguet's rule for the speed of a detonation.
 *  - The blast: Euler's equations for a ball of gas, by finite volumes, with the flame in it.
 * No mixture is listed with its pressure or its speed. check-burn.mjs holds it to measured ones.
 */
/* exported Burn */
var Burn = (() => {
  const Ru = 8.314462618,
    kB = 1.380649e-23,
    hP = 6.62607015e-34,
    NA = 6.02214076e23,
    CM = 1.438776877, // hc/k, K per cm⁻¹
    P0 = 1e5,
    PATM = 101325,
    T0 = 298.15;
  // atoms H, C, N, O; heat of formation at 298 K (kJ/mol); wavenumbers of the vibrations and of the
  // rotation (cm⁻¹), symmetry number, electronic levels [weight, cm⁻¹]
  /* prettier-ignore */
  const SPEC = {
    H2: { el: [2, 0, 0, 0], H: 0, v: [4161], B: [60.85], s: 2 },
    O2: { el: [0, 0, 0, 2], H: 0, v: [1556], B: [1.438], s: 2, e: [[3, 0], [2, 7918], [1, 13195]] },
    N2: { el: [0, 0, 2, 0], H: 0, v: [2330], B: [1.99], s: 2 },
    H2O: { el: [2, 0, 0, 1], H: -241.826, v: [1595, 3657, 3756], B: [27.88, 14.51, 9.28], s: 2 },
    CO2: { el: [0, 1, 0, 2], H: -393.51, v: [667, 667, 1333, 2349], B: [0.3902], s: 2 },
    CO: { el: [0, 1, 0, 1], H: -110.53, v: [2143], B: [1.923], s: 1 },
    OH: { el: [1, 0, 0, 1], H: 37.5, v: [3570], B: [18.53], s: 1, e: [[2, 0], [2, 139]] },
    H: { el: [1, 0, 0, 0], H: 217.998, v: [], B: [], s: 1, e: [[2, 0]] },
    O: { el: [0, 0, 0, 1], H: 249.18, v: [], B: [], s: 1, e: [[5, 0], [3, 158], [1, 227], [5, 15868]] },
    NO: { el: [0, 0, 1, 1], H: 91.3, v: [1876], B: [1.696], s: 1, e: [[2, 0], [2, 121]] },
    N: { el: [0, 0, 1, 0], H: 472.68, v: [], B: [], s: 1, e: [[4, 0], [10, 19227]] },
    // fuels: only ever cold here
    CH4: { el: [4, 1, 0, 0], H: -74.6, fuel: true },
    C3H8: { el: [8, 3, 0, 0], H: -104.7, fuel: true },
    C2H2: { el: [2, 2, 0, 0], H: 227.4, fuel: true },
    C2H4: { el: [4, 2, 0, 0], H: 52.4, fuel: true },
  };
  const W = [1.008, 12.011, 14.007, 15.999];
  for (const s of Object.values(SPEC))
    s.M = s.el.reduce((t, n, i) => t + (n * W[i]) / 1000, 0);
  const HOT = Object.keys(SPEC).filter((k) => !SPEC[k].fuel);
  /** enthalpy above absolute zero, and entropy at 1 bar: J/mol, J/(mol·K) */
  function heat(s, T) {
    let h = 2.5 * T,
      S =
        2.5 +
        Math.log(
          (((2 * Math.PI * (s.M / NA) * kB * T) / hP ** 2) ** 1.5 * kB * T) / P0
        );
    if (s.B.length === 1) {
      h += T;
      S += 1 + Math.log(T / (s.s * CM * s.B[0]));
    } else if (s.B.length === 3) {
      h += 1.5 * T;
      S +=
        1.5 +
        Math.log(
          (Math.sqrt(Math.PI) / s.s) *
            Math.sqrt(T ** 3 / (CM ** 3 * s.B[0] * s.B[1] * s.B[2]))
        );
    }
    for (const v of s.v) {
      const x = (CM * v) / T,
        n = 1 / Math.expm1(x);
      h += CM * v * n;
      S += x * n - Math.log1p(-Math.exp(-x));
    }
    if (s.e) {
      let q = 0,
        u = 0;
      for (const [g, w] of s.e) {
        const b = g * Math.exp((-CM * w) / T);
        q += b;
        u += b * CM * w;
      }
      h += u / q;
      S += Math.log(q) + u / q / T;
    }
    return [h * Ru, S * Ru];
  }
  for (const k of HOT) SPEC[k].h0 = heat(SPEC[k], T0)[0];
  const enthalpy = (s, T) => s.H * 1000 + (s.fuel ? 0 : heat(s, T)[0] - s.h0);

  function solve(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let r = i + 1; r < n; r++)
        if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]];
      [b[i], b[p]] = [b[p], b[i]];
      for (let r = i + 1; r < n; r++) {
        const f = A[r][i] / A[i][i];
        for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
        b[r] -= f * b[i];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c];
      b[i] /= A[i][i];
    }
    return b;
  }
  /** the products of `el` (moles of each atom) at T in the volume V: least free energy */
  function settle(el, T, V, lam) {
    const has = el.map((x, i) => (x > 0 ? i : -1)).filter((i) => i >= 0),
      list = HOT.filter((k) => SPEC[k].el.every((n, i) => !n || el[i] > 0)),
      g = list.map((k) => {
        const [h, S] = heat(SPEC[k], T);
        return (SPEC[k].H * 1000 + h - SPEC[k].h0 - T * S) / (Ru * T);
      }),
      c = Math.log((V * P0) / (Ru * T)),
      tot = has.map((i) => el[i]);
    let L = lam?.slice();
    if (!L) {
      // start where no species holds more atoms than there are
      L = has.map(() => 0);
      for (let k = 0; k < 60; k++)
        list.forEach((s, j) => {
          const a = has.map((i) => SPEC[s].el[i]),
            top = Math.min(
              ...a.map((n, i) => (n ? Math.log(tot[i] / n) : 1e9))
            ),
            now = c - g[j] + a.reduce((t, n, i) => t + n * L[i], 0),
            w = a.reduce((t, n) => t + n * n, 0);
          if (now > top) a.forEach((n, i) => (L[i] -= ((now - top) * n) / w));
        });
    }
    let n,
      ok = false;
    for (let it = 0; it < (lam ? 25 : 200); it++) {
      n = list.map((s, j) =>
        Math.exp(
          Math.min(
            60,
            c - g[j] + has.reduce((t, e, i) => t + SPEC[s].el[e] * L[i], 0)
          )
        )
      );
      const r = has.map(
          (e, i) =>
            tot[i] - list.reduce((t, s, j) => t + SPEC[s].el[e] * n[j], 0)
        ),
        J = has.map((e) =>
          has.map((f) =>
            list.reduce(
              (t, s, j) => t + SPEC[s].el[e] * SPEC[s].el[f] * n[j],
              0
            )
          )
        );
      if (r.every((x, i) => Math.abs(x) < 1e-10 * tot[i])) {
        ok = true;
        break;
      }
      has.forEach((_, i) => (J[i][i] *= 1 + 1e-13));
      const d = solve(J, r),
        big = Math.max(...d.map(Math.abs));
      L = L.map((x, i) => x + d[i] * Math.min(1, 1.5 / big));
    }
    const mol = n.reduce((a, b) => a + b, 0);
    return {
      ok,
      list,
      n,
      L,
      T,
      V,
      mol,
      P: (mol * Ru * T) / V,
      U:
        list.reduce((t, s, j) => t + n[j] * enthalpy(SPEC[s], T), 0) -
        mol * Ru * T,
    };
  }
  /** the same with the energy given, not the temperature */
  function atEnergy(el, U, V, guess = 2800, near = null) {
    let lo = 250,
      hi = 9000,
      T = guess,
      R = null,
      L = near;
    const at = (x) => {
      let A = L && settle(el, x, V, L);
      if (!A?.ok) A = settle(el, x, V, null);
      L = A.L;
      return A;
    };
    for (let i = 0; i < 80; i++) {
      R = at(T);
      const f = R.U - U;
      if (Math.abs(f) < 1e-9 * (Math.abs(U) + 1e3 * R.mol)) break;
      f > 0 ? (hi = T) : (lo = T);
      const d = 0.5,
        s = (at(T + d).U - R.U) / d;
      let N = T - f / s;
      if (!(N > lo && N < hi)) N = (lo + hi) / 2;
      if (Math.abs(N - T) < 1e-7 * T) break;
      T = N;
    }
    return R;
  }
  /** moles of a cold mixture → its state at T and P, and its atoms */
  function cold(mix, T = T0, P = PATM) {
    const el = [0, 0, 0, 0];
    let mol = 0,
      H = 0,
      m = 0,
      cp = 0;
    for (const [k, n] of Object.entries(mix)) {
      const s = SPEC[k];
      s.el.forEach((a, i) => (el[i] += n * a));
      mol += n;
      m += n * s.M;
      H += n * enthalpy(s, T);
      // fuels: near enough for the speed of sound of the cold mixture
      cp +=
        n *
        (s.fuel
          ? { CH4: 35.7, C3H8: 73.6, C2H2: 44, C2H4: 42.9 }[k]
          : (heat(s, T + 1)[0] - heat(s, T - 1)[0]) / 2);
    }
    const V = (mol * Ru * T) / P;
    return {
      el,
      mol,
      m,
      V,
      P,
      T,
      U: H - P * V,
      rho: m / V,
      gam: cp / (cp - mol * Ru),
    };
  }
  const done = new Map();
  /** all that a mixture does: shut in and burnt, and as a detonation */
  function burn(mix) {
    const key = JSON.stringify(mix);
    if (done.has(key)) return done.get(key);
    const c = cold(mix),
      cv = atEnergy(c.el, c.U, c.V),
      // how its pressure falls as it widens, its make-up following
      e = 2e-3,
      w = atEnergy(c.el, cv.U - cv.P * c.V * e, c.V * (1 + e), cv.T, cv.L),
      gb = -Math.log(w.P / cv.P) / Math.log(1 + e);
    // a detonation is the slowest wave that the burnt gas can keep up with
    const wave = (x) => {
      const V = c.V * x;
      // energy across the wave: U = U₀ + ½(P + P₀)(V₀ − V), with P of the state itself
      let U = cv.U + 0.5 * cv.P * (c.V - V),
        R;
      for (let i = 0; i < 60; i++) {
        R = atEnergy(c.el, U, V, R?.T ?? cv.T, R?.L ?? cv.L);
        const N = c.U + 0.5 * (R.P + c.P) * (c.V - V);
        if (Math.abs(N - U) < 1e-7 * Math.abs(R.P * V)) break;
        U = N;
      }
      return { R, D: Math.sqrt((c.V ** 2 * (R.P - c.P)) / (c.V - V) / c.m) };
    };
    let a = 0.45,
      b = 0.68;
    const G = (Math.sqrt(5) - 1) / 2;
    for (let i = 0; i < 22; i++) {
      const p = b - G * (b - a),
        q = a + G * (b - a);
      wave(p).D < wave(q).D ? (b = q) : (a = p);
    }
    const cj = wave((a + b) / 2),
      out = {
        ...c,
        cv,
        gb,
        // heat a kilogram that brings the shut-in gas to its pressure with that γ
        q: (cv.P / (gb - 1) - c.P / (c.gam - 1)) / c.rho,
        cj: { D: cj.D, P: cj.R.P, T: cj.R.T },
        // heat given out if the products cool to room temperature, water as vapour
        heat: lower(mix, c),
      };
    done.set(key, out);
    return out;
  }
  /** heat of burning, J/kg of the mixture */
  function lower(mix, c) {
    const [H, C, N, O] = c.el;
    let o = O,
      h = 0;
    const co2 = Math.min(C, o / 2);
    o -= 2 * co2;
    const w = Math.min(H / 2, o);
    o -= w;
    h = co2 * SPEC.CO2.H + w * SPEC.H2O.H;
    void N;
    const before = Object.entries(mix).reduce(
      (t, [k, n]) => t + n * SPEC[k].H,
      0
    );
    return ((before - h) * 1000) / c.m;
  }

  // ------------------------------------------------------------ the blast
  const CELLS = 240;
  // of shell j, in units of the cell: its volume · 3/4π, and its inner face / 4π
  const SHELL = Float64Array.from(
      { length: CELLS },
      (_, j) => (j + 1) ** 3 - j ** 3
    ),
    FACE = Float64Array.from({ length: CELLS + 1 }, (_, j) => j ** 2);
  /**
   * A ball of gas of radius a in air, as waves going out from its centre. The gas is either
   * already squeezed (P, T: a vessel that gave way) or it burns: a flame that eats its way at
   * `flame` m/s into the gas in front of it, or a detonation at speed D. When the front nears
   * the last cell the net is made twice as wide, so the cost of each doubling is the same.
   */
  class Blast {
    constructor({
      a,
      rho,
      P,
      gam,
      q = 0,
      gb = gam,
      flame = 0,
      D = 0,
      air = {},
    }) {
      const A = { rho: 1.184, P: PATM, gam: 1.4, ...air },
        n = CELLS;
      Object.assign(this, {
        a,
        q,
        gb,
        gu: gam,
        flame,
        D,
        air: A,
        t: 0,
        rf: q ? 0.04 * a : 0,
      });
      this.dr = (1.6 * a) / n;
      this.c0 = Math.sqrt((A.gam * A.P) / A.rho);
      for (const k of ["rho", "mom", "E", "K", "fuel"])
        this[k] = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        // the share of the cell inside the ball, by volume
        const l = i * this.dr,
          r = l + this.dr,
          x = Math.max(0, Math.min(1, (a ** 3 - l ** 3) / (r ** 3 - l ** 3)));
        this.rho[i] = x * rho + (1 - x) * A.rho;
        this.K[i] = x / (gam - 1) + (1 - x) / (A.gam - 1);
        this.E[i] = (x * P) / (gam - 1) + ((1 - x) * A.P) / (A.gam - 1);
        this.fuel[i] = q ? x * rho : 0;
      }
      this.p = new Float64Array(n);
      this.u = new Float64Array(n);
      this.front = a;
      this.look();
    }
    /** speeds and pressures of the first `upto` cells; nothing has reached the others yet */
    look(upto = CELLS) {
      let top = upto < CELLS ? this.calm : 0,
        front = 0,
        live = 0;
      const { rho, mom, E, K, p, u } = this;
      const Pa = this.air.P;
      let calm = 0;
      for (let i = 0; i < upto; i++) {
        u[i] = mom[i] / rho[i];
        p[i] = Math.max(1, (E[i] - 0.5 * rho[i] * u[i] ** 2) / K[i]);
        const c = Math.abs(u[i]) + Math.sqrt(((1 + 1 / K[i]) * p[i]) / rho[i]);
        if (c > top) top = c;
        const off = Math.abs(p[i] - Pa);
        if (off > 1e-13 * Pa || u[i]) live = i;
        else if (c > calm) calm = c;
        if (off > 5e-5 * Pa) front = i;
      }
      if (upto === CELLS) this.calm = calm; // the speed of sound in what is still
      this.live = live;
      this.top = top;
      this.front = (front + 1) * this.dr;
      if (front > CELLS - 8) this.widen();
    }
    widen() {
      const n = CELLS,
        A = this.air,
        rest = {
          rho: A.rho,
          mom: 0,
          E: A.P / (A.gam - 1),
          K: 1 / (A.gam - 1),
          fuel: 0,
        };
      for (const k of Object.keys(rest)) {
        const o = this[k];
        for (let i = 0; i < n; i++) {
          if (2 * i >= n) {
            o[i] = rest[k];
            continue;
          }
          const v = (j) => (j + 1) ** 3 - j ** 3,
            [a, b] = [v(2 * i), v(2 * i + 1)];
          o[i] = (a * o[2 * i] + b * o[2 * i + 1]) / (a + b);
        }
      }
      this.dr *= 2;
      this.look();
    }
    /** what the gas holds beyond the still air it displaced, J; and burnt so far */
    energy() {
      let s = 0;
      for (let i = 0; i < CELLS; i++)
        s +=
          (this.E[i] +
            this.fuel[i] * this.q -
            this.air.P / (this.air.gam - 1)) *
          SHELL[i];
      return ((s * 4) / 3) * Math.PI * this.dr ** 3;
    }
    step(most) {
      const n = CELLS,
        { rho, mom, E, K, fuel, p, u, dr } = this,
        dt = Math.min(most, (0.42 * dr) / Math.max(this.top, this.D)),
        F = (this.F ??= Array.from(
          { length: 5 },
          () => new Float64Array(n + 1)
        )),
        S = (this.S ??= new Float64Array(n + 1)),
        sl = (this.sl ??= Array.from({ length: 5 }, () => new Float64Array(n))),
        prim = [rho, u, p, K, fuel],
        // in one step news travels two cells. Beyond them the gas is at rest at one pressure, where
        // all that these equations do is leave it as it is
        m = Math.min(
          n,
          Math.max(
            this.live,
            this.rf < 1e9 ? Math.floor(this.rf / dr) + 1 : 0
          ) + 4
        );
      // straight lines through the cells, never past either neighbour (van Leer's limiter),
      // carried half a step on (Hancock)
      for (let k = 0; k < 5; k++) {
        const v = prim[k],
          o = sl[k];
        for (let i = 0, e = Math.min(n, m + 1); i < e; i++) {
          const l = i ? v[i] - v[i - 1] : k === 1 ? 2 * v[0] : 0,
            r = i < n - 1 ? v[i + 1] - v[i] : 0;
          if (l * r > 0) {
            const mid = (l + r) / 2;
            o[i] = l > 0 ? Math.min(2 * l, 2 * r, mid) : Math.max(2 * l, 2 * r, mid); // prettier-ignore
          } else o[i] = 0;
        }
      }
      const [sR, sU, sP, sK, sF] = sl,
        h2 = (0.5 * dt) / dr,
        half = 0.5 * dt;
      /** both faces of cell i, half a step on: the inner one in `a`, the outer one in `z` */
      const faces = (i, a, z) => {
        const R = rho[i],
          U = u[i],
          P = p[i],
          k = K[i],
          f = fuel[i],
          g = 1 + 1 / k,
          dR = sR[i],
          dU = sU[i],
          dP = sP[i],
          dK = sK[i],
          dF = sF[i],
          geo = (2 * U) / ((i + 0.5) * dr),
          // what the half step takes off, the same at both faces
          tR = h2 * (U * dR + R * dU),
          gR = half * R * geo,
          tU = h2 * (U * dU + dP / R),
          tP = h2 * (U * dP + g * P * dU),
          gP = half * g * P * geo,
          tK = h2 * U * dK,
          tF = h2 * (U * dF + f * dU),
          gF = half * f * geo;
        for (let q = 0; q < 2; q++) {
          const o = q ? z : a,
            s = q ? 0.5 : -0.5,
            r = R + s * dR - tR - gR,
            e = P + s * dP - tP - gP;
          if (r > 1e-6 && e > 1) {
            o[0] = r;
            o[1] = U + s * dU - tU;
            o[2] = e;
            o[3] = k + s * dK - tK;
            o[4] = Math.max(0, f + s * dF - tF - gF);
          } else {
            o[0] = R;
            o[1] = U;
            o[2] = P;
            o[3] = k;
            o[4] = Math.max(0, f);
          }
        }
      };
      const none = (this.none ??= new Float64Array(5)),
        Rr = (this.R ??= new Float64Array(5)),
        [F0, F1, F2, F3, F4] = F;
      F[1][0] = p[0];
      F[0][0] = F[2][0] = F[4][0] = S[0] = 0;
      let L = (this.L ??= new Float64Array(5)),
        next = (this.N ??= new Float64Array(5));
      faces(0, none, L);
      for (let i = 1; i <= m; i++) {
        if (i < n) faces(i, Rr, next);
        else for (let k = 0; k < 5; k++) Rr[k] = L[k];
        // the three waves that leave the seam (HLLC; Toro)
        const r1 = L[0],
          u1 = L[1],
          p1 = L[2],
          k1 = L[3],
          f1 = L[4],
          r2 = Rr[0],
          u2 = Rr[1],
          p2 = Rr[2],
          k2 = Rr[3],
          f2 = Rr[4],
          c1 = Math.sqrt(((1 + 1 / k1) * p1) / r1),
          c2 = Math.sqrt(((1 + 1 / k2) * p2) / r2),
          s1 = Math.min(u1 - c1, u2 - c2),
          s2 = Math.max(u1 + c1, u2 + c2),
          sm =
            (p2 - p1 + r1 * u1 * (s1 - u1) - r2 * u2 * (s2 - u2)) /
            (r1 * (s1 - u1) - r2 * (s2 - u2)),
          one = sm >= 0,
          r = one ? r1 : r2,
          U = one ? u1 : u2,
          P = one ? p1 : p2,
          k = one ? k1 : k2,
          f = one ? f1 : f2,
          s = one ? s1 : s2,
          e = k * P + 0.5 * r * U * U;
        let q0 = r,
          q1 = r * U,
          q2 = e,
          qf = f,
          extra = 0;
        if (s1 < 0 && s2 > 0) {
          const z = (s - U) / (s - sm);
          q0 = r * z;
          q1 = q0 * sm;
          q2 = z * (e + (sm - U) * r * (sm + P / (r * (s - U))));
          qf = f * z;
          extra = 1;
        }
        const at = extra * s;
        F0[i] = r * U + at * (q0 - r);
        F1[i] = r * U * U + P + at * (q1 - r * U);
        F2[i] = U * (e + P) + at * (q2 - e);
        F4[i] = f * U + at * (qf - f);
        // 1/(γ − 1) rides with the gas, so a seam between two gases makes no false waves (Abgrall)
        F3[i] = extra ? (one ? k1 : k2) : U > 0 ? k1 : k2;
        S[i] = extra ? sm : U;
        [L, next] = [next, L];
      }
      for (let i = 0; i < m; i++) {
        const a = FACE[i],
          b = FACE[i + 1],
          v = SHELL[i] / 3,
          h = dt / dr / v;
        rho[i] = Math.max(1e-6, rho[i] - h * (b * F0[i + 1] - a * F0[i]));
        mom[i] += -h * (b * F1[i + 1] - a * F1[i]) + h * (b - a) * p[i];
        E[i] -= h * (b * F2[i + 1] - a * F2[i]);
        fuel[i] = Math.max(0, fuel[i] - h * (b * F4[i + 1] - a * F4[i]));
        const k = K[i];
        K[i] -= h * (b * S[i + 1] * (F3[i + 1] - k) - a * S[i] * (F3[i] - k));
      }
      // the flame: it moves with the gas just ahead of it, and eats into it besides
      if (this.q && this.rf < 1e9) {
        const i = Math.min(n - 1, Math.floor(this.rf / dr) + 1);
        this.rf += dt * (this.D || u[i] + this.flame);
        let left = 0;
        for (let j = 0; j < n; j++) {
          if (!fuel[j]) continue;
          const x = Math.max(0, Math.min(1, this.rf / dr - j)),
            burnt =
              x >= 1
                ? fuel[j]
                : x > 0
                  ? fuel[j] *
                    Math.min(
                      1,
                      (dt *
                        (this.D || Math.max(this.flame, u[i] + this.flame))) /
                        dr /
                        (1 - x + 1e-9)
                    )
                  : 0;
          if (burnt > 0) {
            E[j] += burnt * this.q;
            // the products hold their heat differently, and no share is counted twice
            const last = 1 / (this.gb - 1);
            K[j] = Math.min(
              last,
              K[j] + (burnt / rho[j]) * (last - 1 / (this.gu - 1))
            );
            fuel[j] -= burnt;
          }
          left += fuel[j] * SHELL[j];
        }
        if (left < 1e-9 * rho[0] * n) this.rf = Infinity;
      }
      this.t += dt;
      this.look(m);
      return dt;
    }
    /** pressure above the still air, and the wind, at a distance r */
    at(r) {
      const x = r / this.dr - 0.5;
      if (x >= CELLS - 1) return [0, 0, this.air.rho];
      const i = Math.max(0, Math.floor(x)),
        f = Math.max(0, x - i),
        g = (v) => v[i] + f * (v[i + 1] - v[i]);
      return [g(this.p) - this.air.P, g(this.u), g(this.rho)];
    }
  }
  return {
    SPEC,
    heat,
    enthalpy,
    settle,
    atEnergy,
    cold,
    burn,
    Blast,
    PATM,
    T0,
  };
})();
if (typeof module !== "undefined") module.exports = Burn;
