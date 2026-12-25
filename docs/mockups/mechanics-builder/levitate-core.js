/*
 * Magnetic levitation: the physics, without any drawing (circuit-core.js is the
 * same idea for circuits). SI units, three dimensions, z up, the slab's top at
 * z = 0.
 *
 * The floater is a small magnet: a dipole m along the axis n of a symmetric top.
 *   m dv/dt = ∇(m·B) + mg        dn/dt = L × n / I₁        dL/dt = m × B
 * Everything that holds it up is a source of B, so one integrator does them all:
 *   coils and disk magnets   current loops, exact (elliptic integrals by the AGM)
 *   a superconductor         the mirror image of the dipole
 *   a diamagnet              that image times −χ/(2 + χ)
 *   flux pinning             a second image, frozen where it was cooled
 *                            (Kordyuk, J. Appl. Phys. 83, 610, 1998)
 *   a conducting sheet       images that sink away at w = 2/(μ₀σd)
 *                            (Maxwell 1872; the steady force is Reitz's, 1970)
 */
const Lev = (() => {
  const MU0 = 4e-7 * Math.PI;
  const K = 1e-7; // μ₀/4π

  /** field of a dipole at s with moment m, added to out */
  function dipole(out, r, sx, sy, sz, mx, my, mz) {
    const x = r[0] - sx,
      y = r[1] - sy,
      z = r[2] - sz,
      r2 = x * x + y * y + z * z,
      i3 = K / (r2 * Math.sqrt(r2)),
      a = (3 * (mx * x + my * y + mz * z)) / r2;
    out[0] += i3 * (a * x - mx);
    out[1] += i3 * (a * y - my);
    out[2] += i3 * (a * z - mz);
  }
  /** force on a dipole m n at (x, y, z) from the dipole T, added to F */
  function pull(F, x, y, z, m, nx, ny, nz, T) {
    x -= T[0];
    y -= T[1];
    z -= T[2];
    const [, , , mx, my, mz] = T,
      r2 = x * x + y * y + z * z,
      c = (3 * K * m) / (r2 * r2 * Math.sqrt(r2)),
      a = nx * x + ny * y + nz * z,
      b = mx * x + my * y + mz * z,
      d = nx * mx + ny * my + nz * mz - (5 * a * b) / r2;
    F[0] += c * (a * mx + b * nx + d * x);
    F[1] += c * (a * my + b * ny + d * y);
    F[2] += c * (a * mz + b * nz + d * z);
  }
  /** complete elliptic integrals K(m), E(m) by the arithmetic–geometric mean */
  const KE = new Float64Array(2);
  function ellip(m) {
    let a = 1,
      b = Math.sqrt(1 - m),
      c = Math.sqrt(m),
      p = 0.5,
      s = p * m;
    // the error is squared at each turn: past 1e-8 it is below the last digit
    while (c > 1e-8) {
      c = (a - b) / 2;
      const g = Math.sqrt(a * b);
      a = (a + b) / 2;
      b = g;
      p *= 2;
      s += p * c * c;
    }
    KE[0] = Math.PI / (2 * a);
    KE[1] = KE[0] * (1 - s);
  }
  /** field of a level current loop, radius a, centred on (cx, 0, cz) */
  function loop(out, r, cx, cz, a, I) {
    const x = r[0] - cx,
      y = r[1],
      z = r[2] - cz,
      rho = Math.sqrt(x * x + y * y),
      q = (a + rho) ** 2 + z * z,
      d = (a - rho) ** 2 + z * z;
    if (rho === 0) {
      // on the axis by its own formula: the one below takes two nearly equal numbers from each other
      out[2] += (MU0 * I * a * a) / (2 * q ** 1.5);
      return;
    }
    ellip((4 * a * rho) / q);
    const Kk = KE[0],
      Ek = KE[1],
      c = (MU0 * I) / (2 * Math.PI * Math.sqrt(q));
    out[2] += c * (Kk + ((a * a - rho * rho - z * z) / d) * Ek);
    if (rho > 1e-9 * a) {
      const b =
        ((c * z) / rho) * (-Kk + ((a * a + rho * rho + z * z) / d) * Ek);
      out[0] += (b * x) / rho;
      out[1] += (b * y) / rho;
    }
  }
  /**
   * The same field together with how it changes from place to place, for the pull on a small
   * magnet: G gets ∂xBx, ∂yBy, ∂zBz, ∂xBy, ∂xBz, ∂yBz. Off the wire B has neither sources nor
   * whirls, so ∂zBρ = ∂ρBz and ∂ρBρ = −Bρ/ρ − ∂zBz: two derivatives give all. They come from
   * m K′ = (E/(1 − m) − K)/2 and m E′ = (E − K)/2.
   */
  function loopAnd(out, G, r, cx, cz, a, I) {
    const x = r[0] - cx,
      y = r[1],
      z = r[2] - cz,
      rho = Math.sqrt(x * x + y * y);
    let Bz, P, Z, D;
    if (rho < 2e-3 * a) {
      // close to the axis by the series in ρ: the formula would take equal numbers from each other
      const s = a * a + z * z,
        z2 = (z * z) / s,
        c = (MU0 * I * a * a) / (2 * s * Math.sqrt(s)),
        c1 = (-3 * c * z) / s,
        c2 = (c * (15 * z2 - 3)) / s,
        c3 = (c * z * (45 - 105 * z2)) / (s * s),
        c4 = (c * (45 - 630 * z2 + 945 * z2 * z2)) / (s * s),
        p = rho * rho;
      Bz = c - (p * c2) / 4 + (p * p * c4) / 64;
      P = -c1 / 2 + (p * c3) / 16;
      Z = c1 - (p * c3) / 4;
      D = (-rho * c2) / 2 + (p * rho * c4) / 16;
    } else {
      const q = (a + rho) ** 2 + z * z,
        d = (a - rho) ** 2 + z * z;
      ellip((4 * a * rho) / q);
      const Kk = KE[0],
        Ek = KE[1],
        c = (MU0 * I) / (2 * Math.PI * Math.sqrt(q)),
        g = (a * a - rho * rho - z * z) / d,
        mK = ((Ek * q) / d - Kk) / 2,
        mE = (Ek - Kk) / 2,
        u = 1 / rho - (2 * (a + rho)) / q,
        sum = Kk + g * Ek;
      Bz = c * sum;
      P =
        ((c * z) / (rho * rho)) *
        (-Kk + ((a * a + rho * rho + z * z) / d) * Ek);
      Z = -c * z * (sum / q + (2 * (1 + g) * Ek) / d + (2 * (mK + g * mE)) / q);
      D =
        c *
        ((-sum * (a + rho)) / q +
          ((-2 * rho + 2 * g * (a - rho)) / d) * Ek +
          (mK + g * mE) * u);
    }
    const ex = rho ? x / rho : 1,
      ey = rho ? y / rho : 0,
      A = -P - Z;
    out[0] += P * x;
    out[1] += P * y;
    out[2] += Bz;
    G[0] += ex * ex * A + ey * ey * P;
    G[1] += ey * ey * A + ex * ex * P;
    G[2] += Z;
    G[3] += ex * ey * (A - P);
    G[4] += ex * D;
    G[5] += ey * D;
  }
  /** a flat magnet Br, height h, as n loops round its rim (and round its hole) */
  function diskLoops({ x = 0, z, Br, R, h, hole = 0 }, n = 5) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const at = z + ((i + 0.5) / n - 0.5) * h,
        I = (Br * h) / MU0 / n;
      out.push([x, at, R, I]);
      if (hole > 0) out.push([x, at, hole, -I]);
    }
    return out;
  }

  class World {
    /**
     * body: { Br, R, h, rho, spin } a disk magnet, or { m, M, I1, I3, spin }
     * loops: [[x, z, radius, amps]], fixed
     * slab:  { kind: "super" | "pinned" | "dia" | "sheet", chi, sigma, d, v }
     *        top: the height of a second such sheet above
     * servo: { z, R, N, ohm, henry, kp, kd, gain, aim, vmax }
     * more:  drag (N·s/m), wobble (1/s), fade (1/s, of the spin),
     *        rigid (on a carriage: it does not turn), guide (N/m, sideways),
     *        room [half width, height], hand [x, z],
     *        outer { B, G }: the field of what stands around the bench, and its slopes xx, yy, zz, xz
     */
    constructor({ body, loops = [], slab, servo, g = 9.81, ...more }) {
      Object.assign(this, { loops, slab, servo, g, drag: 0 }, more);
      const b = body;
      if (b.m === undefined) {
        const V = Math.PI * b.R ** 2 * b.h;
        this.M = V * (b.rho ?? 7500) + (b.extra ?? 0);
        this.m = (b.Br * V) / MU0;
        this.R = b.R;
        this.h = b.h;
        this.I3 = 0.5 * this.M * b.R ** 2;
        this.I1 = this.M * (b.R ** 2 / 4 + b.h ** 2 / 12);
      } else Object.assign(this, b);
      this.spin = b.spin ?? 0;
      this.s = new Float64Array(12); // r, v, n, L
      this.t = 0;
      this.i = 0; // servo current
      this.trail = [];
      this.put([0, 0, 0.03], [0, 0, 1]);
      this.work = [0, 1, 2, 3, 4].map(() => new Float64Array(12));
    }
    put(r, n, v = [0, 0, 0]) {
      const k = Math.hypot(...n);
      this.s.set([...r, ...v, ...n.map((x) => x / k)]);
      for (let i = 0; i < 3; i++)
        this.s[9 + i] = this.I3 * this.spin * this.s[6 + i];
      this.trail = [];
      this.last = null;
      this.path = [];
    }
    /** cool the superconductor here: the flux through it now stays */
    cool() {
      this.frozen = Array.from(this.s.subarray(0, 9));
    }
    /** strength of the mirror image: 1 for a superconductor */
    get mirror() {
      const S = this.slab;
      if (!S || S.kind === "sheet" || S.warm) return 0;
      return S.kind === "dia" ? -S.chi / (2 + S.chi) : 1;
    }
    /** speed at which images sink through the sheet */
    get w() {
      return 2 / (MU0 * this.slab.sigma * this.slab.d);
    }
    /** the field at r of everything but the floater, whose state is s */
    field(r, s, out = [0, 0, 0], own = true, far = true, rings = true) {
      if (rings)
        for (const [x, z, a, I] of this.loops) loop(out, r, x, z, a, I);
      if (rings && this.servo && this.i) {
        const c = this.servo;
        loop(out, r, c.x ?? 0, c.z, c.R, c.N * this.i);
      }
      const m = this.m,
        k = this.mirror;
      if (k && own)
        dipole(
          out,
          r,
          s[0],
          s[1],
          -s[2],
          k * m * s[6],
          k * m * s[7],
          -k * m * s[8]
        );
      if (k && own && this.slab.top)
        dipole(
          out,
          r,
          s[0],
          s[1],
          2 * this.slab.top - s[2],
          k * m * s[6],
          k * m * s[7],
          -k * m * s[8]
        );
      const f = this.slab?.kind === "pinned" && !this.slab.warm && this.frozen;
      if (f) dipole(out, r, f[0], f[1], -f[2], -m * f[6], -m * f[7], m * f[8]);
      if (far && this.slab?.kind === "sheet")
        for (const T of this.images(s))
          dipole(out, r, T[0], T[1], T[2], T[3], T[4], T[5]);
      return out;
    }
    /** the sheet's answer: old images, and the change since the last step */
    images(s) {
      const L = this.last;
      if (!L) return this.trail;
      const N = this.mirrorOf(s);
      return [...this.trail, N, [L[0], L[1], L[2], -L[3], -L[4], -L[5]]];
    }
    mirrorOf(s) {
      const m = this.m;
      return [s[0], s[1], -s[2], m * s[6], m * s[7], -m * s[8]];
    }
    /** m times the gradient of the field along n, the sources standing still */
    force(s = this.s) {
      const F = [0, 0, 0],
        { m, slab, mirror: k } = this,
        servo = this.servo && this.i;
      const B = (this.ringB ??= [0, 0, 0]);
      B[0] = B[1] = B[2] = 0;
      if (this.loops.length || servo) {
        const r = [s[0], s[1], s[2]],
          G = (this.ringG ??= new Float64Array(6)).fill(0);
        for (const [x, z, a, I] of this.loops) loopAnd(B, G, r, x, z, a, I);
        if (servo) {
          const c = this.servo;
          loopAnd(B, G, r, c.x ?? 0, c.z, c.R, c.N * this.i);
        }
        F[0] += m * (G[0] * s[6] + G[3] * s[7] + G[4] * s[8]);
        F[1] += m * (G[3] * s[6] + G[1] * s[7] + G[5] * s[8]);
        F[2] += m * (G[4] * s[6] + G[5] * s[7] + G[2] * s[8]);
      }
      // images are dipoles: exactly
      const on = (x, y, z, a, b, c) =>
        pull(F, s[0], s[1], s[2], m, s[6], s[7], s[8], [x, y, z, a, b, c]);
      if (k) {
        const [a, b, c] = [k * m * s[6], k * m * s[7], -k * m * s[8]];
        on(s[0], s[1], -s[2], a, b, c);
        if (slab.top) on(s[0], s[1], 2 * slab.top - s[2], a, b, c);
      }
      if (this.outer) {
        const [xx, yy, zz, xz] = this.outer.G;
        F[0] += m * (xx * s[6] + xz * s[8]);
        F[1] += m * yy * s[7];
        F[2] += m * (xz * s[6] + zz * s[8]);
      }
      const f = slab?.kind === "pinned" && !slab.warm && this.frozen;
      if (f) on(f[0], f[1], -f[2], -m * f[6], -m * f[7], m * f[8]);
      if (slab?.kind === "sheet")
        for (const T of this.images(s))
          pull(F, s[0], s[1], s[2], m, s[6], s[7], s[8], T);
      return F;
    }
    deriv(s, d) {
      const m = this.m,
        F = this.force(s);
      for (let i = 0; i < 3; i++) {
        d[i] = s[3 + i];
        d[3 + i] = (F[i] - this.drag * s[3 + i]) / this.M;
      }
      d[5] -= this.g;
      if (this.guide) {
        d[3] -=
          (this.guide * s[0] + 2 * Math.sqrt(this.guide * this.M) * s[3]) /
          this.M;
        d[4] -= (this.guide * s[1]) / this.M;
      }
      if (this.hand) {
        const k = 2500; // a hand: a stiff, well damped spring, 8 Hz
        d[3] += k * (this.hand[0] - s[0]) - 90 * s[3];
        d[4] -= k * s[1] + 90 * s[4];
        d[5] += k * (this.hand[1] - s[2]) - 90 * s[5];
      }
      if (this.rigid) return d.fill(0, 6);
      const [bx, by, bz] = this.ringB,
        B = this.field([s[0], s[1], s[2]], s, [bx, by, bz], true, true, false),
        [nx, ny, nz] = [s[6], s[7], s[8]],
        [lx, ly, lz] = [s[9], s[10], s[11]];
      if (this.outer && !this.held)
        for (let i = 0; i < 3; i++) B[i] += this.outer.B[i];
      d[6] = (ly * nz - lz * ny) / this.I1;
      d[7] = (lz * nx - lx * nz) / this.I1;
      d[8] = (lx * ny - ly * nx) / this.I1;
      d[9] = m * (ny * B[2] - nz * B[1]);
      d[10] = m * (nz * B[0] - nx * B[2]);
      d[11] = m * (nx * B[1] - ny * B[0]);
    }
    /**
     * Maxwell's sinking images. While the magnet goes from A to C (seen from the
     * sheet, which may run under it) the sheet keeps the difference as a pair of
     * images. Counting a stretch once whole and once in halves, 4/3 of the halves
     * less 1/3 of the whole, leaves an error of fourth order. Old images are deep
     * and matter only coarsely, so the stretches grow with depth: some dozens of
     * images do for the whole past.
     */
    sink(h) {
      const S = this.slab,
        w = this.w,
        v = S.v ?? 0,
        H = (this.path ??= []),
        z2 = 2 * Math.max(this.s[2], 0.001);
      this.last = this.mirrorOf(this.s);
      this.clock = (this.clock ?? 0) + h;
      H.push([this.clock, this.last]);
      const age = (i) => this.clock - H[i][0];
      // out of reach once it has sunk, or been carried off, far enough
      const off = Math.hypot(w, v);
      let old = 0;
      while (old < H.length - 1 && off * age(old) > 6 * z2) old++;
      if (old > 200) H.splice(0, old), (old = 0);
      this.trail = [];
      const put = (i, k, deep) => {
        const P = H[i][1];
        this.trail.push([
          P[0] + v * age(i),
          P[1],
          P[2] - deep * w,
          k * P[3],
          k * P[4],
          k * P[5],
        ]);
      };
      for (let c = H.length - 1; c > old; ) {
        const a = age(c),
          far = z2 + w * a,
          long = Math.min((0.3 * far) / w, (0.35 * far) / Math.abs(v || 1e-9));
        let e = c - 1;
        if (c - 2 >= old && age(c - 2) - a <= long) e = c - 2;
        while (c - e > 1 && e - 2 >= old && age(e - 2) - a <= long) e -= 2;
        // an even number of steps has a middle; a single step is cut by hand
        const b = age(e);
        if (c - e === 1) {
          const C = H[c][1],
            A = H[e][1],
            m = (a + b) / 2;

          put(c, -1 / 3, m);
          put(e, 1 / 3, m);
          put(c, 4 / 3, (a + m) / 2);
          put(e, -4 / 3, (m + b) / 2);
          const M = C.map((x, i) => (x + A[i]) / 2);
          for (const [k, deep] of [
            [-4 / 3, (a + m) / 2],
            [4 / 3, (m + b) / 2],
          ])
            this.trail.push([
              M[0] + v * m,
              M[1],
              M[2] - deep * w,
              k * M[3],
              k * M[4],
              k * M[5],
            ]);
        } else {
          const n = (c + e) >> 1,
            m = age(n);
          put(c, -1 / 3, (a + b) / 2);
          put(e, 1 / 3, (a + b) / 2);
          put(c, 4 / 3, (a + m) / 2);
          put(n, -4 / 3, (a + m) / 2);
          put(n, 4 / 3, (m + b) / 2);
          put(e, -4 / 3, (m + b) / 2);
        }
        c = e;
      }
    }
    step(h) {
      const { s, work } = this,
        [a, b, c, d, y] = work;
      if (this.servo) this.steer(h);
      if (this.outer) {
        // a field so strong that the magnet would swing in it faster than the steps holds it in line
        const B = this.outer.B,
          b = Math.hypot(...B);
        this.held = !this.rigid && (this.m * b) / this.I1 > (0.5 / h) ** 2;
        if (this.held)
          for (let i = 0; i < 3; i++) {
            s[6 + i] = B[i] / b;
            s[9 + i] = 0;
          }
      }
      if (this.slab?.kind === "sheet") this.last ??= this.mirrorOf(s);
      this.deriv(s, a);
      for (let i = 0; i < 12; i++) y[i] = s[i] + (h / 2) * a[i];
      this.deriv(y, b);
      for (let i = 0; i < 12; i++) y[i] = s[i] + (h / 2) * b[i];
      this.deriv(y, c);
      for (let i = 0; i < 12; i++) y[i] = s[i] + h * c[i];
      this.deriv(y, d);
      for (let i = 0; i < 12; i++)
        s[i] += (h / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i]);
      const k = 1 / Math.hypot(s[6], s[7], s[8]);
      for (let i = 6; i < 9; i++) s[i] *= k;
      if (this.wobble || this.fade) {
        const l3 = s[9] * s[6] + s[10] * s[7] + s[11] * s[8],
          a = Math.exp(-(this.wobble ?? 0) * h),
          b = Math.exp(-(this.fade ?? 0) * h);
        for (let i = 0; i < 3; i++)
          s[9 + i] = a * (s[9 + i] - l3 * s[6 + i]) + b * l3 * s[6 + i];
      }
      if (this.room) this.walls();
      if (this.slab?.kind === "sheet") this.sink(h);
      this.t += h;
    }
    /** half its height as it lies now */
    get half() {
      const c = Math.abs(this.s[8]);
      return (this.h / 2) * c + this.R * Math.sqrt(Math.max(0, 1 - c * c));
    }
    /** what it can touch: the slab, the sheet above, the edge of the bench */
    walls() {
      const s = this.s,
        e = this.half,
        lo = e,
        hi = (this.slab?.top ?? this.room[1]) - e,
        x = this.room[0] - this.R;
      this.down = s[2] <= lo + 1e-5;
      if (s[2] < lo || s[2] > hi) {
        s[2] = s[2] < lo ? lo : hi;
        s[5] *= -0.2;
        // it lands flat on a face, and rubs
        for (const i of [3, 4]) s[i] *= 0.98;
        for (const i of [9, 10, 11]) s[i] *= 0.98;
      }
      if (Math.abs(s[0]) > x) {
        s[0] = Math.sign(s[0]) * x;
        s[3] *= -0.3;
      }
    }
    /** a step short enough for the images, which matter over the height alone */
    pace(h) {
      const S = this.slab;
      if (S?.kind !== "sheet") return h;
      const z = Math.max(this.s[2], 0.001);
      return Math.max(
        1 / 24000,
        Math.min(h, (0.1 * z) / this.w, (0.2 * z) / Math.abs(S.v || 1e-9))
      );
    }
    /** the current that would hold it still at height z under the coil */
    holding(z) {
      const c = this.servo,
        h = 1e-6,
        f = (at) => {
          const o = [0, 0, 0];
          loop(o, [c.x ?? 0, 0, at], c.x ?? 0, c.z, c.R, c.N);
          return o[2];
        };
      return (this.M * this.g) / ((this.m * (f(z + h) - f(z - h))) / (2 * h));
    }
    /** a height sensor sets the coil's voltage; the coil has R and L */
    steer(h) {
      const c = this.servo,
        i0 = this.holding(c.aim),
        want = i0 + c.kp * (c.aim - this.s[2]) - c.kd * this.s[5],
        // enough volts to reach that current, as far as the supply goes
        V = c.off
          ? 0
          : Math.max(
              -c.vmax,
              Math.min(c.vmax, want * c.ohm + (want - this.i) * c.gain)
            ),
        k = Math.exp((-c.ohm * h) / c.henry);
      this.i = this.i * k + (V / c.ohm) * (1 - k);
      this.volts = V;
    }
    energy() {
      const s = this.s,
        n = [s[6], s[7], s[8]],
        L = [s[9], s[10], s[11]],
        l3 = L[0] * n[0] + L[1] * n[1] + L[2] * n[2],
        l2 = L[0] ** 2 + L[1] ** 2 + L[2] ** 2,
        dot = (B) => this.m * (B[0] * n[0] + B[1] * n[1] + B[2] * n[2]),
        r = [s[0], s[1], s[2]],
        out = this.outer?.B ?? [0, 0, 0],
        fixed = dot(this.field(r, s, [0, 0, 0], false)) + dot(out),
        all = dot(this.field(r, s)) + dot(out);
      return (
        0.5 * this.M * (s[3] ** 2 + s[4] ** 2 + s[5] ** 2) +
        this.M * this.g * s[2] +
        (l2 - l3 * l3) / (2 * this.I1) +
        (l3 * l3) / (2 * this.I3) -
        fixed -
        // its own image moves with it, so it stores half
        (all - fixed) / 2
      );
    }
  }
  return { MU0, World, loop, loopAnd, dipole, ellip, diskLoops };
})();
if (typeof module !== "undefined") module.exports = Lev;
