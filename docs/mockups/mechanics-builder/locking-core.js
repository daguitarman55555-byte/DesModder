/*
 * What solid things do in a magnetic field, whatever they are and wherever they stand: the physics
 * without any drawing. There is one law for all of them.
 *
 * A thing is cut into cells, each with an even magnetisation M. The field that the cells make at each
 * other is that of evenly magnetised boxes, averaged over a cell (Newell, Williams and Dunlop, J. Geophys.
 * Res. 98, 9551, 1993), so with H the field from outside:
 *   anything that is magnetised    M = χ (H − N M)
 *   a superconductor               χ = −1 for every change since it became one: M = −(1 − N)⁻¹ (H − H₀)
 *                                  H₀ is what it had in it then (pinned flux), or 0 if it expels all of it
 *   a metal                        currents J = ∇ × M, held back by its resistance (Faraday):
 *                                  μ₀ d/dt[(1 − N) M + H] = −ρ ∇ × ∇ × M
 * Levitation, locking, magnetic brakes and the pull on iron all follow from this. SI units; the plane of
 * the page is z = 0, and everything is alike in front of it and behind, so half of the cells are enough.
 */
const Magnetism = (() => {
  const MU0 = 4e-7 * Math.PI,
    { abs, sqrt, atan, asinh, log, max, min, round, cbrt, PI } = Math,
    hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c); // seven times as fast as Math's

  // ---------------------------------------------------------------- one box in the field of another
  const as = (a, b) => (b > 0 ? asinh(a / b) : 0),
    at = (a, b) => (b ? atan(a / b) : 0);
  function f(x, y, z) {
    const X = x * x, Y = y * y, Z = z * z, R = sqrt(X + Y + Z); // prettier-ignore
    return (
      (y / 2) * (Z - X) * as(y, sqrt(X + Z)) +
      (z / 2) * (Y - X) * as(z, sqrt(X + Y)) -
      x * y * z * at(y * z, x * R) +
      ((2 * X - Y - Z) * R) / 6
    );
  }
  function g(x, y, z) {
    const X = x * x, Y = y * y, Z = z * z, R = sqrt(X + Y + Z); // prettier-ignore
    return (
      x * y * z * as(z, sqrt(X + Y)) +
      (y / 6) * (3 * Z - Y) * as(x, sqrt(Y + Z)) +
      (x / 6) * (3 * Z - X) * as(y, sqrt(X + Z)) -
      ((z * Z) / 6) * at(x * y, z * R) -
      ((z * Y) / 2) * at(x * z, y * R) -
      ((z * X) / 2) * at(y * z, x * R) -
      (x * y * R) / 3
    );
  }
  const W = [1, -2, 1];
  const twice = (F, x, y, z, a, b, c) => {
    let s = 0;
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 3; k++)
          s += W[i] * W[j] * W[k] * F(x + (i - 1) * a, y + (j - 1) * b, z + (k - 1) * c); // prettier-ignore
    return s / (4 * PI * a * b * c);
  };
  /** [xx, yy, zz, xy, xz, yz] of N between two boxes a × b × c that are (x, y, z) apart: H = −N M */
  function between(x, y, z, a, b, c) {
    const r2 = x * x + y * y + z * z,
      s = max(a, b, c);
    if (r2 > (9 * s) ** 2) {
      // far off each is a dipole, and the sums above would lose their digits
      const k = (a * b * c) / (4 * PI * r2 * sqrt(r2)),
        q = (3 * k) / r2;
      return [k - q * x * x, k - q * y * y, k - q * z * z, -q * x * y, -q * x * z, -q * y * z]; // prettier-ignore
    }
    return [
      -twice(f, x, y, z, a, b, c),
      -twice(f, y, x, z, b, a, c),
      -twice(f, z, y, x, c, b, a),
      -twice(g, x, y, z, a, b, c),
      -twice(g, x, z, y, a, c, b),
      -twice(g, y, z, x, b, c, a),
    ];
  }

  // ---------------------------------------------------------------- shapes
  /** the inverse of a symmetric matrix that is positive (Cholesky) */
  function invert(A, n) {
    const L = Float64Array.from(A);
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < j; k++) {
        const v = L[j * n + k];
        if (v) for (let i = j; i < n; i++) L[i * n + j] -= L[i * n + k] * v;
      }
      const d = L[j * n + j];
      if (!(d > 0)) throw new Error("not positive");
      const s = 1 / sqrt(d);
      for (let i = j; i < n; i++) L[i * n + j] *= s;
    }
    const X = new Float64Array(n * n); // the inverse of L, by rows
    for (let i = 0; i < n; i++) {
      const di = 1 / L[i * n + i];
      for (let k = 0; k < i; k++) {
        const v = L[i * n + k];
        if (v) for (let j = 0; j <= k; j++) X[i * n + j] -= v * X[k * n + j];
      }
      for (let j = 0; j < i; j++) X[i * n + j] *= di;
      X[i * n + i] = di;
    }
    const out = new Float64Array(n * n);
    for (let k = 0; k < n; k++)
      for (let i = 0; i <= k; i++) {
        const v = X[k * n + i];
        if (v) for (let j = 0; j <= k; j++) out[i * n + j] += v * X[k * n + j];
      }
    return out;
  }
  const known = new Map();
  /**
   * The cells of a box w × h × d, or of a ball {r}: in all proportions the same, so they are worked out for a
   * thing one metre wide. `many`: about how many cells in the half that is counted.
   */
  function shape(S, many) {
    const big = S.r ? 2 * S.r : max(S.w, S.h, S.d),
      [w, h, d] = S.r
        ? [1, 1, 1]
        : [S.w, S.h, S.d].map((v) => +(v / big).toPrecision(4)),
      name = [w, h, d, !!S.r, many].join();
    let G = known.get(name);
    if (!G) {
      const a = cbrt((w * h * d) / (2 * many)),
        n = [w, h].map((v) => max(1, round(v / a)));
      n.push(2 * max(1, round(d / a / 2)));
      if (S.r) n.fill(2 * max(1, round(1 / a / 2)));
      let [a1, b1, c1] = [w / n[0], h / n[1], d / n[2]];
      const at = [];
      for (let i = 0; i < n[0]; i++)
        for (let j = 0; j < n[1]; j++)
          for (let k = n[2] / 2; k < n[2]; k++) {
            const p = [(i + 0.5) * a1 - w / 2, (j + 0.5) * b1 - h / 2, (k + 0.5) * c1 - d / 2]; // prettier-ignore
            if (!S.r || hypot(...p) < 0.5) at.push(p);
          }
      if (S.r) {
        // as much of it as the ball has
        const s = cbrt(PI / 6 / (2 * at.length * a1 * b1 * c1));
        for (const p of at) for (let i = 0; i < 3; i++) p[i] *= s;
        a1 *= s;
        b1 *= s;
        c1 *= s;
      }
      G = {
        at,
        size: [a1, b1, c1],
        n: at.length,
        V: a1 * b1 * c1,
        K: new Map(),
      };
      known.set(name, G);
      if (known.size > 40) known.delete(known.keys().next().value);
    }
    return { G, big };
  }
  /** N of a shape, folded: a cell stands for itself and for its mirror image behind the page */
  function whole(G) {
    if (G.N) return G.N;
    const n = 3 * G.n,
      N = (G.N = new Float64Array(n * n)),
      seen = new Map(),
      get = (x, y, z) => {
        const k = [x, y, z].map((v, i) => round(v / G.size[i])).join();
        let v = seen.get(k);
        if (!v) seen.set(k, (v = between(x, y, z, ...G.size)));
        return v;
      };
    G.at.forEach((p, i) =>
      G.at.forEach((q, j) => {
        if (j > i) return;
        const A = get(p[0] - q[0], p[1] - q[1], p[2] - q[2]),
          B = get(p[0] - q[0], p[1] - q[1], p[2] + q[2]),
          // the image has the same Mx and My, and the opposite Mz
          m = [
            [A[0] + B[0], A[3] + B[3], A[4] - B[4]],
            [A[3] + B[3], A[1] + B[1], A[5] - B[5]],
            [A[4] + B[4], A[5] + B[5], A[2] - B[2]],
          ];
        for (let u = 0; u < 3; u++)
          for (let v = 0; v < 3; v++) {
            N[(3 * i + u) * n + 3 * j + v] = m[u][v];
            N[(3 * j + v) * n + 3 * i + u] = m[u][v];
          }
      })
    );
    return N;
  }
  /** −(1/χ + N)⁻¹, for something diamagnetic: what a field makes of it; for χ > 0 (1/χ + N)⁻¹ */
  function answer(G, chi) {
    const key = `x${chi}`;
    let K = G.K.get(key);
    if (!K) {
      const N = whole(G),
        n = 3 * G.n,
        s = chi < 0 ? -1 : 1,
        A = N.map((v) => s * v);
      for (let i = 0; i < n; i++) A[i * n + i] += abs(1 / chi);
      K = invert(A, n);
      if (s < 0) for (let i = 0; i < K.length; i++) K[i] = -K[i];
      G.K.set(key, K);
    }
    return K;
  }
  /**
   * A metal's currents through one step: [P, Q] with M' = P M − Q ΔH. `k` = ρ h / (μ₀ a²) for a thing that is
   * a metres wide. ∇ × M between two cells that touch is what jumps along their common face.
   */
  function currents(G, k) {
    const key = `c${k.toPrecision(3)}`;
    let K = G.K.get(key);
    if (K) return K;
    const N = whole(G),
      n = 3 * G.n,
      I = N.map((v) => -v),
      R = new Float64Array(n * n),
      where = new Map(G.at.map((p, i) => [p.map((v, u) => round((2 * v) / G.size[u])).join(), i])); // prettier-ignore
    for (let i = 0; i < n; i++) I[i * n + i] += 1;
    G.at.forEach((p, i) => {
      const at = p.map((v, u) => round((2 * v) / G.size[u]));
      for (let u = 0; u < 3; u++)
        for (const s of [1, -1]) {
          const q = [...at];
          q[u] += 2 * s;
          const image = u === 2 && q[2] < 0; // the cell behind the page
          if (image) q[2] = -q[2];
          const j = where.get(q.join()),
            c = k / G.size[u] ** 2;
          for (let v = 0; v < 3; v++) {
            if (v === u) continue;
            // to the edge of the thing it is half a cell, and there is nothing past that
            const e = 3 * i + v;
            R[e * n + e] += j === undefined ? 2 * c : c;
            if (j !== undefined) R[e * n + 3 * j + v] -= c;
          }
        }
    });
    const A = I.map((v, i) => v + R[i]),
      Q = invert(A, n),
      P = new Float64Array(n * n);
    for (let i = 0; i < n; i++)
      for (let m = 0; m < n; m++) {
        const v = Q[i * n + m];
        if (v) for (let j = 0; j < n; j++) P[i * n + j] += v * I[m * n + j];
      }
    K = { P, Q, R };
    for (const o of G.K.keys()) if (o[0] === "c" && G.K.size > 6) G.K.delete(o);
    G.K.set(key, K);
    return K;
  }
  const times = (K, x, y) => {
    const n = x.length;
    for (let i = 0, k = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += K[k++] * x[j];
      y[i] = s;
    }
    return y;
  };

  // ---------------------------------------------------------------- things
  const EDGE = 1 / sqrt(12); // two points an axis have the spread of an even cell
  class Thing {
    /** `S`: {w, h, d} or {r}, m; `kind`: "super" | "metal" | "matter" | "magnet" */
    constructor(S, kind, o = {}) {
      const { G, big } = shape(S, o.many ?? (kind === "magnet" ? 12 : 110));
      Object.assign(this, { kind, G, big, x: 0, y: 0, a: 0, ...o });
      const n = 3 * G.n;
      this.M = new Float64Array(n); // A/m, in its own axes
      this.H = new Float64Array(n); // what is there from outside
      this.H0 = new Float64Array(n); // what was there when it became a superconductor
      this.was = null;
      this.thin = S.r ?? min(S.w, S.h, S.d); // m
      this.V = 2 * G.V * big ** 3; // of a cell with its image
      if (kind === "magnet")
        for (let i = 0; i < G.n; i++) this.M[3 * i + 1] = o.Ms;
      this.place();
    }
    /** its cells on the page: x, y, z and the two halves of each along x and y */
    place(x = this.x, y = this.y, a = this.a) {
      Object.assign(this, { x, y, a });
      const c = Math.cos(a),
        s = Math.sin(a),
        { at, size, n } = this.G,
        b = this.big,
        P = (this.P ??= new Float64Array(12 * n)); // four points a cell: x, y, z
      const u = EDGE * size[0] * b,
        v = EDGE * size[1] * b;
      for (let i = 0; i < n; i++)
        for (let k = 0; k < 4; k++) {
          const X = at[i][0] * b + (k & 1 ? u : -u),
            Y = at[i][1] * b + (k & 2 ? v : -v),
            o = 12 * i + 3 * k;
          P[o] = x + c * X - s * Y;
          P[o + 1] = y + s * X + c * Y;
          P[o + 2] = at[i][2] * b;
        }
      return this;
    }
    /** the field of dipoles [x, y, mx, my, z?, mz?], each with its image, and of anything even, read at its cells */
    feel(dipoles, more) {
      const { H, P, G } = this,
        c = Math.cos(this.a),
        s = Math.sin(this.a);
      for (let i = 0; i < G.n; i++) {
        let hx = 0,
          hy = 0,
          hz = 0;
        for (let k = 0; k < 4; k++) {
          const o = 12 * i + 3 * k,
            px = P[o],
            py = P[o + 1],
            pz = P[o + 2];
          for (const D of dipoles) {
            const dx = px - D[0],
              dy = py - D[1],
              z = D[4] || 0;
            for (let t = z ? -1 : 1; t < 2; t += 2) {
              const dz = pz - t * z,
                r2 = dx * dx + dy * dy + dz * dz + 1e-12,
                q = 1 / (r2 * sqrt(r2)),
                w = z ? t * D[5] : 0,
                e = (3 * (D[2] * dx + D[3] * dy + w * dz) * q) / r2;
              hx += e * dx - D[2] * q;
              hy += e * dy - D[3] * q;
              hz += e * dz - w * q;
            }
          }
          if (more) {
            const B = more(px, py);
            hx += 1e7 * B[0];
            hy += 1e7 * B[1];
          }
        }
        const q = 1 / (16 * PI);
        H[3 * i] = q * (c * hx + s * hy);
        H[3 * i + 1] = q * (c * hy - s * hx);
        H[3 * i + 2] = q * hz;
      }
      return this;
    }
    /** a superconductor from now on: what is in it stays (`pins`) or is pushed out */
    freeze(pins) {
      pins ? this.H0.set(this.H) : this.H0.fill(0);
      this.last = null;
    }
    /**
     * Pinned flux holds only as much current as Jc: each change of the field goes in from the outside to a depth
     * ΔH/Jc, counted from where the change last turned round (Bean 1962). So a little of it slips at every swing,
     * the loss grows as the cube of the swing, and what is locked comes to rest.
     */
    creep() {
      const { H, H0 } = this,
        b = this.last,
        most = this.Jc * this.thin;
      if (!b) {
        this.last = Float64Array.from(H);
        this.turned = Float64Array.from(H);
        return;
      }
      const { turned } = this;
      for (let i = 0; i < H.length; i++) {
        const d = H[i] - b[i];
        if (d * (b[i] - turned[i]) < 0) turned[i] = b[i];
        H0[i] += min(1, abs(H[i] - turned[i]) / most) * d;
        b[i] = H[i];
      }
    }
    /**
     * How the push on a magnet of these dipoles round (x, y) changes as the magnet moves, with its own answer
     * to the move: K of F = F₀ − K Δ, nine numbers in rows, for (x, y, angle) and (F_x, F_y, torque).
     */
    stiffness(dipoles, x, y) {
      const { H, M, kind } = this,
        n = H.length,
        keep = [Float64Array.from(H), Float64Array.from(M)],
        dM = new Float64Array(n),
        out = new Array(9).fill(0);
      for (let w = 0; w < 3; w++) {
        const e = w < 2 ? 1e-4 : 1e-3,
          moved = (s) => {
            const c = w === 2 ? Math.cos(s * e) : 1,
              z = w === 2 ? Math.sin(s * e) : 0;
            return dipoles.map(([a, b, p, q, ...more]) => [
              x + c * (a - x) - z * (b - y) + (w === 0 ? s * e : 0),
              y + z * (a - x) + c * (b - y) + (w === 1 ? s * e : 0),
              c * p - z * q,
              z * p + c * q,
              ...more,
            ]);
          },
          [up, down] = [moved(1), moved(-1)];
        if (kind === "super" || (kind === "matter" && abs(this.chi) > 1e-3)) {
          this.feel([...up, ...down.map(([a, b, p, q, z, r]) => [a, b, -p, -q, z, -r || 0])]); // prettier-ignore
          times(answer(this.G, kind === "super" ? -1 : this.chi), H, dM);
        }
        for (const [list, s] of [
          [up, 1],
          [down, -1],
        ]) {
          for (let i = 0; i < n; i++) M[i] = keep[1][i] + (s * dM[i]) / 2;
          const at =
            w === 2 ? [x, y] : [x + (w ? 0 : s * e), y + (w ? s * e : 0)];
          for (const d of list) {
            const [fx, fy, turn] = this.push(d[0], d[1], d[2], d[3], d[4], d[5]), // prettier-ignore
              k = (s * (d[4] ? 2 : 1)) / (2 * e);
            out[w] -= k * fx;
            out[3 + w] -= k * fy;
            out[6 + w] -=
              k * (turn + (d[0] - at[0]) * fy - (d[1] - at[1]) * fx);
          }
        }
      }
      H.set(keep[0]);
      M.set(keep[1]);
      return out;
    }
    /** its magnetisation in the field that it feels; `dt` only matters to a metal */
    respond(dt) {
      const { H, H0, M, G } = this,
        n = H.length;
      this.t ??= new Float64Array(n);
      if (this.kind === "super") {
        if (this.Jc) this.creep();
        for (let i = 0; i < n; i++) this.t[i] = H[i] - H0[i];
        times(answer(G, -1), this.t, M);
      } else if (this.kind === "matter") {
        if (abs(this.chi) < 1e-3)
          for (let i = 0; i < n; i++) M[i] = this.chi * H[i];
        else times(answer(G, this.chi), H, M);
        // no more than it can bear
        const most = this.Ms ?? Infinity;
        if (most < Infinity)
          for (let i = 0; i < n; i += 3) {
            const m = hypot(M[i], M[i + 1], M[i + 2]);
            if (m > most) for (let k = 0; k < 3; k++) M[i + k] *= most / m;
          }
      } else if (this.kind === "metal") {
        if (!this.was) {
          this.was = Float64Array.from(H);
          return this;
        }
        this.owe = (this.owe ?? 0) + dt;
        const h = 1 / 120,
          k = round(this.owe / h);
        if (k < 1) return this;
        this.owe -= k * h;
        const { P, Q, R } = currents(G, (this.rho * h) / (MU0 * this.big ** 2)),
          a = (this.u ??= new Float64Array(n)),
          b = (this.v ??= new Float64Array(n));
        for (let i = 0; i < n; i++)
          this.t[i] = (H[i] - this.was[i]) / min(k, 8);
        times(Q, this.t, b);
        this.heat ??= 0;
        for (let j = 0; j < min(k, 8); j++) {
          times(P, M, a);
          for (let i = 0; i < n; i++) M[i] = a[i] - b[i];
          // what the resistance takes: μ₀ V M·R M in each step
          times(R, M, a);
          let w = 0;
          for (let i = 0; i < n; i++) w += a[i] * M[i];
          this.heat += MU0 * this.V * w;
        }
        this.was.set(H);
      }
      return this;
    }
    /** its cells as dipoles on the page: [x, y, mx, my, z, mz] in pairs, of A·m² each */
    dipoles() {
      const { G, M, P } = this,
        c = Math.cos(this.a),
        s = Math.sin(this.a),
        out = [];
      for (let i = 0; i < G.n; i++) {
        const mx = (this.V / 2) * M[3 * i],
          my = (this.V / 2) * M[3 * i + 1];
        out.push([
          (P[12 * i] + P[12 * i + 9]) / 2,
          (P[12 * i + 1] + P[12 * i + 10]) / 2,
          c * mx - s * my,
          s * mx + c * my,
          P[12 * i + 2],
          (this.V / 2) * M[3 * i + 2],
        ]);
      }
      return out;
    }
    /**
     * What it does to a dipole (mx, my) at (x, y), z in front of the page and as much behind it:
     * [Fx, Fy, torque] on the dipole, and the field there [Bx, By].
     */
    push(x, y, mx, my, z = 0, mz = 0) {
      const { G, M, P } = this,
        c = Math.cos(this.a),
        s = Math.sin(this.a),
        k0 = (1e-7 * this.V) / 8; // an eighth: four points, in front and behind
      let bx = 0, by = 0, fx = 0, fy = 0; // prettier-ignore
      for (let i = 0; i < G.n; i++) {
        const ax = k0 * (c * M[3 * i] - s * M[3 * i + 1]),
          ay = k0 * (s * M[3 * i] + c * M[3 * i + 1]),
          az = k0 * M[3 * i + 2];
        for (let k = 0; k < 4; k++) {
          const o = 12 * i + 3 * k,
            dx = x - P[o],
            dy = y - P[o + 1];
          for (let t = -1; t < 2; t += 2) {
            const dz = z - t * P[o + 2],
              r2 = dx * dx + dy * dy + dz * dz + 1e-12,
              q = 1 / (r2 * sqrt(r2)),
              a = ax * dx + ay * dy + t * az * dz,
              e = (3 * q) / r2,
              m = mx * dx + my * dy + mz * dz,
              am = ax * mx + ay * my + t * az * mz;
            bx += e * a * dx - q * ax;
            by += e * a * dy - q * ay;
            const w = am - (5 * a * m) / r2;
            fx += e * (a * mx + m * ax + w * dx);
            fy += e * (a * my + m * ay + w * dy);
          }
        }
      }
      return [fx, fy, mx * by - my * bx, bx, by];
    }
  }
  return { Thing, between, MU0, shape };
})();
if (typeof module !== "undefined") module.exports = Magnetism;
