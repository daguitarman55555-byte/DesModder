/*
 * The robots' bodies. Each robot is a tree of stiff parts, described by as few numbers as it
 * has ways to move: where the body is, and the direction of every wheel and link. Its joints
 * therefore cannot drift apart. Every step solves
 *
 *     M(q) q̈ + c(q, q̇) + G(q) = τ + Σ Jᵀ f
 *
 * with M and c worked out exactly from the shape; the contact forces f push and never pull,
 * and friction holds up to µ times the push (solved together, by projected Gauss–Seidel).
 * Loose boxes and balls are trees of one part.
 *
 * Runs in the page and in node.
 */
const RobotCore = (() => {
  const { sin, cos, abs, min, max, hypot, sqrt, PI, sign } = Math;
  const DEG = PI / 180;

  // ---------------------------------------------------------------- shapes
  const box = (w, h, x = 0, y = 0) => ({
    pts: [
      [x - w / 2, y - h / 2],
      [x + w / 2, y - h / 2],
      [x + w / 2, y + h / 2],
      [x - w / 2, y + h / 2],
    ],
  });
  const disc = (r, x = 0, y = 0) => ({ r, x, y });
  let NAME = 1;

  /** a chain of parts. The first is free, or fixed to the ground */
  class Tree {
    constructor(kind) {
      this.kind = kind;
      this.bodies = [];
      this.n = 0;
      this.id = NAME++;
      this.act = [];
    }
    /**
     * joint: "free", "fixed", "turn" (direction measured from the ground) or "slide".
     * at: the joint, from the parent's centre of mass; c: this part's centre from the joint.
     */
    add(b) {
      const B = {
        c: [0, 0],
        at: [0, 0],
        mu: 0.5,
        e: 0.1,
        side: 1,
        ...b,
        tree: this,
        i: this.bodies.length,
        X: 0,
        Y: 0,
        a: b.a0 ?? 0,
        id: NAME++,
      };
      B.d = -1;
      if (B.joint === "free") {
        B.d = 0;
        this.n += 3;
      } else if (B.joint === "turn") B.d = this.n++;
      else if (B.joint === "slide") {
        // two fingers may share one slide
        B.d = B.with ? B.with.d : this.n++;
      }
      this.bodies.push(B);
      return B;
    }
    ready() {
      const n = this.n;
      this.q = new Float64Array(n);
      this.v = new Float64Array(n);
      this.M = new Float64Array(n * n);
      this.L = new Float64Array(n * n);
      this.f = new Float64Array(n);
      // the number before each on the way to the root: two limbs share no joint, so their entry in M is
      // zero. Factored from the tips inwards, it stays zero (Featherstone)
      this.up = new Int32Array(n).fill(-1);
      for (const b of this.bodies) {
        const from = b.parent?.last ?? -1;
        b.last = b.joint === "fixed" ? -1 : b.joint === "free" ? 2 : b.d;
        if (b.joint === "free") this.up.set([-1, 0, 1]);
        else if (b.joint !== "fixed" && !b.with) this.up[b.d] = from;
        else if (b.with && this.up[b.d] !== from)
          throw Error("Two parts on one slide need one parent.");
        b.Jx = new Float64Array(n);
        b.Jy = new Float64Array(n);
        b.Jw = new Float64Array(n);
        b.F = [0, 0, 0];
        b.world = b.shapes.map((s) =>
          s.pts
            ? {
                pts: s.pts.map(() => [0, 0]),
                n: s.pts.map(() => [0, 0]),
                src: s,
              }
            : { r: s.r, x: 0, y: 0, src: s }
        );
      }
      return this;
    }
    /** where every part is, how it moves, and what each number does to it */
    place() {
      const { q, v } = this;
      for (const b of this.bodies) {
        const { Jx, Jy, Jw } = b,
          p = b.parent;
        if (b.joint === "free") {
          b.X = q[0];
          b.Y = q[1];
          b.a = q[2];
          Jx[0] = Jy[1] = Jw[2] = 1;
          b.vx = v[0];
          b.vy = v[1];
          b.w = v[2];
          b.ax = b.ay = 0;
        } else if (b.joint === "fixed") {
          [b.X, b.Y] = b.home;
          b.vx = b.vy = b.w = b.ax = b.ay = 0;
        } else {
          const cp = cos(p.a),
            sp = sin(p.a),
            rx = cp * b.at[0] - sp * b.at[1],
            ry = sp * b.at[0] + cp * b.at[1];
          let tx, ty; // from the joint to the centre
          b.px = p.X + rx;
          b.py = p.Y + ry;
          if (b.joint === "turn") {
            const d = b.d;
            b.a = q[d];
            b.w = v[d];
            tx = cos(b.a) * b.c[0] - sin(b.a) * b.c[1];
            ty = sin(b.a) * b.c[0] + cos(b.a) * b.c[1];
            for (let k = 0; k < d; k++) {
              Jx[k] = p.Jx[k] - p.Jw[k] * ry;
              Jy[k] = p.Jy[k] + p.Jw[k] * rx;
            }
            Jx[d] = -ty;
            Jy[d] = tx;
            Jw[d] = 1;
            b.ax = p.ax - p.w * p.w * rx - b.w * b.w * tx;
            b.ay = p.ay - p.w * p.w * ry - b.w * b.w * ty;
          } else {
            const d = b.d,
              ux = b.side * (cp * b.way[0] - sp * b.way[1]),
              uy = b.side * (sp * b.way[0] + cp * b.way[1]);
            b.a = p.a;
            b.w = p.w;
            tx = q[d] * ux + cp * b.c[0] - sp * b.c[1];
            ty = q[d] * uy + sp * b.c[0] + cp * b.c[1];
            const X = rx + tx,
              Y = ry + ty;
            for (let k = 0; k < d; k++) {
              Jx[k] = p.Jx[k] - p.Jw[k] * Y;
              Jy[k] = p.Jy[k] + p.Jw[k] * X;
              Jw[k] = p.Jw[k];
            }
            Jx[d] = ux;
            Jy[d] = uy;
            b.ax = p.ax - p.w * p.w * X - 2 * p.w * v[d] * uy;
            b.ay = p.ay - p.w * p.w * Y + 2 * p.w * v[d] * ux;
          }
          b.X = b.px + tx;
          b.Y = b.py + ty;
          let vx = 0,
            vy = 0;
          for (let k = b.last; k >= 0; k = this.up[k]) {
            vx += Jx[k] * v[k];
            vy += Jy[k] * v[k];
          }
          b.vx = vx;
          b.vy = vy;
        }
        const c = cos(b.a),
          s = sin(b.a);
        let r = 0;
        for (const w of b.world)
          if (w.r !== undefined) {
            w.x = b.X + c * w.src.x - s * w.src.y;
            w.y = b.Y + s * w.src.x + c * w.src.y;
            r = max(r, hypot(w.src.x, w.src.y) + w.r);
          } else {
            w.src.pts.forEach(([x, y], i) => {
              w.pts[i][0] = b.X + c * x - s * y;
              w.pts[i][1] = b.Y + s * x + c * y;
              r = max(r, hypot(x, y));
            });
            outward(w);
          }
        b.reach = r;
      }
    }
    /** M(q) and every force that is not a contact; then the speeds they alone would give */
    free(h, g) {
      const { n, M, f, v, up } = this;
      if (!n) return;
      M.fill(0);
      f.fill(0);
      for (const b of this.bodies) {
        if (b.joint === "fixed") continue;
        const { Jx, Jy, Jw, m, I, F } = b,
          fx = F[0] - m * b.ax,
          fy = F[1] - m * (g + b.ay);
        for (let i = b.last; i >= 0; i = up[i]) {
          const x = m * Jx[i],
            y = m * Jy[i],
            w = I * Jw[i];
          f[i] += Jx[i] * fx + Jy[i] * fy + Jw[i] * F[2];
          if (x || y || w)
            for (let j = i; j >= 0; j = up[j])
              M[i * n + j] += x * Jx[j] + y * Jy[j] + w * Jw[j];
        }
      }
      for (const a of this.act) this.drive(a, h);
      // M = Lᵀ L
      const L = this.L;
      L.set(M);
      for (let k = n - 1; k >= 0; k--) {
        const row = k * n,
          p = 1 / (L[row + k] = sqrt(L[row + k]));
        for (let i = up[k]; i >= 0; i = up[i]) L[row + i] *= p;
        for (let i = up[k]; i >= 0; i = up[i])
          for (let j = i; j >= 0; j = up[j])
            L[i * n + j] -= L[row + i] * L[row + j];
      }
      this.shut = null;
      this.solve(f);
      for (let i = 0; i < n; i++) v[i] += h * f[i];
      if (this.ties?.length) this.close(h);
    }
    /**
     * Hinges that close a loop. G v is how fast their two ends part, and G v = −gap/h shuts them by
     * the end of the step. The pushes that do it, λ, solve (G M⁻¹ Gᵀ) λ = −gap/h − G v. From here on
     * M⁻¹ stands for what is left: M⁻¹ − M⁻¹Gᵀ(G M⁻¹ Gᵀ)⁻¹G M⁻¹, so nothing else can open a loop.
     */
    close(h) {
      const { n, v, up, L } = this,
        m = 2 * this.ties.length;
      // M = Lᵀ L, so G M⁻¹ Gᵀ = Zᵀ Z with Lᵀ Z = Gᵀ; and Z is zero off the way to the two ends
      const C = (this.loop ??= {
        G: new Float64Array(m * n),
        Z: new Float64Array(m * n),
        S: new Float64Array(m * m),
        sum: new Float64Array(n),
        want: new Float64Array(m),
        l: new Float64Array(m),
        at: this.ties.map((q) => {
          const on = new Set();
          for (const b of [q.A, q.B])
            for (let k = b.last; k >= 0; k = up[k]) on.add(k);
          return Int32Array.from([...on].sort((a, b) => b - a));
        }),
        m,
      });
      const { G, Z, S, want } = C;
      for (let t = 0; t < this.ties.length; t++) {
        const { A, B, a, b } = this.ties[t],
          at = C.at[t],
          ax = cos(A.a) * a[0] - sin(A.a) * a[1],
          ay = sin(A.a) * a[0] + cos(A.a) * a[1],
          bx = cos(B.a) * b[0] - sin(B.a) * b[1],
          by = sin(B.a) * b[0] + cos(B.a) * b[1],
          x = 2 * t * n,
          y = x + n;
        for (const i of at) {
          Z[x + i] = G[x + i] = B.Jx[i] - by * B.Jw[i] - A.Jx[i] + ay * A.Jw[i];
          Z[y + i] = G[y + i] = B.Jy[i] + bx * B.Jw[i] - A.Jy[i] - ax * A.Jw[i];
        }
        want[2 * t] = -(B.X + bx - A.X - ax) / h;
        want[2 * t + 1] = -(B.Y + by - A.Y - ay) / h;
        for (const i of at) {
          const p = 1 / L[i * n + i],
            zx = (Z[x + i] *= p),
            zy = (Z[y + i] *= p);
          for (let k = up[i]; k >= 0; k = up[k]) {
            Z[x + k] -= L[i * n + k] * zx;
            Z[y + k] -= L[i * n + k] * zy;
          }
        }
      }
      for (let i = 0; i < m; i++) {
        const at = C.at[i >> 1];
        for (let j = 0; j <= i; j++) {
          let s = 0;
          for (let k = 0; k < at.length; k++)
            s += Z[i * n + at[k]] * Z[j * n + at[k]];
          const d = s;
          for (let k = 0; k < j; k++) s -= S[i * m + k] * S[j * m + k];
          // a hinge the others already hold in place adds nothing
          S[i * m + j] =
            i === j ? (s > 1e-9 * d ? sqrt(s) : Infinity) : s / S[j * m + j];
        }
      }
      this.shut = C;
      this.hold(v, want);
      this.held(v);
    }
    /** M⁻¹ Gᵀ λ, added to b */
    held(b) {
      const { n, L, up } = this,
        { Z, l, m, at, sum } = this.shut;
      sum.fill(0);
      for (let r = 0; r < m; r++)
        for (const i of at[r >> 1]) sum[i] += Z[r * n + i] * l[r];
      for (let i = 0; i < n; i++) {
        let s = sum[i];
        for (let k = up[i]; k >= 0; k = up[k]) s -= L[i * n + k] * sum[k];
        b[i] += sum[i] = s / L[i * n + i];
      }
    }
    /** the pushes in the closing hinges that make G b what is wanted */
    hold(b, want) {
      const { n } = this,
        { G, S, m, at: ways, l } = this.shut;
      for (let r = 0; r < m; r++) {
        let s = want ? want[r] : 0;
        const at = ways[r >> 1];
        for (let i = 0; i < at.length; i++) s -= G[r * n + at[i]] * b[at[i]];
        for (let k = 0; k < r; k++) s -= S[r * m + k] * l[k];
        l[r] = s / S[r * m + r];
      }
      for (let r = m - 1; r >= 0; r--) {
        let s = l[r];
        for (let k = r + 1; k < m; k++) s -= S[k * m + r] * l[k];
        l[r] = s / S[r * m + r];
      }
      return l;
    }
    solve(b) {
      const { n, L, up } = this;
      for (let i = n - 1; i >= 0; i--) {
        if (b[i] === 0) continue;
        const s = (b[i] /= L[i * n + i]);
        for (let k = up[i]; k >= 0; k = up[k]) b[k] -= L[i * n + k] * s;
      }
      for (let i = 0; i < n; i++) {
        let s = b[i];
        for (let k = up[i]; k >= 0; k = up[k]) s -= L[i * n + k] * b[k];
        b[i] = s / L[i * n + i];
      }
      if (this.shut) {
        this.hold(b);
        this.held(b);
      }
    }
    /** how fast a joint moves, seen from its parent */
    rel(a) {
      const b = a.of;
      return b.joint === "slide" ? this.v[b.d] : b.w - b.parent.w;
    }
    /** a motor's push or twist: a.T less a.D times its speed. The part in D is implicit */
    drive(a, h) {
      const { n, M, f } = this,
        b = a.of,
        s = this.rel(a),
        T = a.T - a.D * s;
      a.s = s;
      const r = (k) =>
        b.joint === "slide" ? (k === b.d ? 1 : 0) : b.Jw[k] - b.parent.Jw[k];
      for (let i = 0; i < n; i++) {
        const ri = r(i);
        if (!ri) continue;
        f[i] += ri * T;
        for (let j = 0; j <= i; j++)
          M[i * n + j] += ri * r(j) * (a.J + h * a.D);
      }
    }
    energy(g) {
      let E = 0;
      for (const b of this.bodies)
        if (b.joint !== "fixed")
          E +=
            0.5 * b.m * (b.vx ** 2 + b.vy ** 2) +
            0.5 * b.I * b.w ** 2 +
            b.m * g * b.Y;
      for (const a of this.act) E += 0.5 * a.J * this.rel(a) ** 2;
      return E;
    }
  }
  const outward = (w) => {
    const P = w.pts;
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length],
        L = hypot(b[0] - a[0], b[1] - a[1]) || 1;
      w.n[i][0] = (b[1] - a[1]) / L;
      w.n[i][1] = (a[0] - b[0]) / L;
    }
  };
  /** something that never moves */
  const fixed = (pts, extra = {}) => {
    const w = { pts, n: pts.map(() => [0, 0]) };
    outward(w);
    const X = pts.reduce((s, p) => s + p[0], 0) / pts.length,
      Y = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    return {
      mu: 0.6,
      e: 0.1,
      ...extra,
      world: [w],
      X,
      Y,
      reach: max(...pts.map((p) => hypot(p[0] - X, p[1] - Y))),
      id: NAME++,
      still: true,
    };
  };

  // ---------------------------------------------------------------- what touches what
  /** calls hit(x, y, nx, ny, gap, name): the direction points from A to B */
  function meet(A, B, margin, hit) {
    if (A.r !== undefined && B.r !== undefined) {
      const dx = B.x - A.x,
        dy = B.y - A.y,
        d = hypot(dx, dy) || 1e-9,
        gap = d - A.r - B.r;
      if (gap < margin)
        hit(A.x + (dx / d) * A.r, A.y + (dy / d) * A.r, dx / d, dy / d, gap, 0);
      return;
    }
    if (A.r !== undefined)
      return meet(B, A, margin, (x, y, nx, ny, g, k) =>
        hit(x, y, -nx, -ny, g, k)
      );
    const n = A.pts.length;
    if (B.r !== undefined) {
      // the side it is furthest out from
      let best = -Infinity,
        k = 0;
      for (let i = 0; i < n; i++) {
        const s =
          (B.x - A.pts[i][0]) * A.n[i][0] + (B.y - A.pts[i][1]) * A.n[i][1];
        if (s > best) [best, k] = [s, i];
      }
      if (best - B.r > margin) return;
      const p = A.pts[k],
        q = A.pts[(k + 1) % n],
        L2 = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2,
        t = ((B.x - p[0]) * (q[0] - p[0]) + (B.y - p[1]) * (q[1] - p[1])) / L2;
      let [nx, ny] = A.n[k],
        gap = best - B.r;
      if (best > 0 && (t < 0 || t > 1)) {
        const c = t < 0 ? p : q,
          d = hypot(B.x - c[0], B.y - c[1]) || 1e-9;
        [nx, ny, gap] = [(B.x - c[0]) / d, (B.y - c[1]) / d, d - B.r];
        if (gap > margin) return;
      }
      return hit(B.x - nx * B.r, B.y - ny * B.r, nx, ny, gap, 0);
    }
    // two polygons: the side that keeps them furthest apart, then the other's edge cut to it
    const far = (P, Q) => {
      let best = -Infinity,
        k = 0;
      for (let i = 0; i < P.pts.length; i++) {
        let low = Infinity;
        for (const q of Q.pts)
          low = min(
            low,
            (q[0] - P.pts[i][0]) * P.n[i][0] + (q[1] - P.pts[i][1]) * P.n[i][1]
          );
        if (low > best) [best, k] = [low, i];
      }
      return [best, k];
    };
    const [sa, ia] = far(A, B);
    if (sa > margin) return;
    const [sb, ib] = far(B, A);
    if (sb > margin) return;
    // a small preference keeps the choice from flickering
    const flip = sb > sa + 1e-4,
      P = flip ? B : A,
      Q = flip ? A : B,
      i = flip ? ib : ia,
      [nx, ny] = P.n[i],
      a = P.pts[i],
      b = P.pts[(i + 1) % P.pts.length];
    let j = 0,
      most = Infinity;
    for (let k = 0; k < Q.pts.length; k++) {
      const s = Q.n[k][0] * nx + Q.n[k][1] * ny;
      if (s < most) [most, j] = [s, k];
    }
    const tx = -ny,
      ty = nx,
      lo = a[0] * tx + a[1] * ty,
      hi = b[0] * tx + b[1] * ty,
      [l, u] = lo < hi ? [lo, hi] : [hi, lo];
    let p = Q.pts[j],
      q = Q.pts[(j + 1) % Q.pts.length];
    const at = (r) => r[0] * tx + r[1] * ty;
    const cut = (r, s, w) => {
      const x = at(r),
        y = at(s),
        t = (w - x) / (y - x);
      return [r[0] + t * (s[0] - r[0]), r[1] + t * (s[1] - r[1])];
    };
    const [p0, q0] = [at(p), at(q)];
    if (max(p0, q0) < l || min(p0, q0) > u) {
      // corner past corner: they pass each other
      if (min(abs(max(p0, q0) - l), abs(min(p0, q0) - u)) > margin) return;
    } else {
      const P1 = p,
        Q1 = q;
      if (p0 < l) p = cut(P1, Q1, l);
      if (p0 > u) p = cut(P1, Q1, u);
      if (q0 < l) q = cut(P1, Q1, l);
      if (q0 > u) q = cut(P1, Q1, u);
    }
    for (const [r, name] of [
      [p, 1],
      [q, 2],
    ]) {
      const gap = (r[0] - a[0]) * nx + (r[1] - a[1]) * ny;
      if (gap < margin)
        flip
          ? hit(r[0], r[1], -nx, -ny, gap, name)
          : hit(r[0], r[1], nx, ny, gap, name);
    }
  }

  // ---------------------------------------------------------------- what lies in air or in a liquid
  /** the part of a shape below the height top: [area, middle x, middle y, width across the flow (ux, uy)] */
  function under(w, top, ux, uy) {
    let pts = w.pts;
    if (!pts) {
      if (w.y - w.r >= top) return null;
      if (w.y + w.r <= top) return [PI * w.r * w.r, w.x, w.y, 2 * w.r];
      pts = Array.from({ length: 24 }, (_, i) => [
        w.x + w.r * cos((i * PI) / 12),
        w.y + w.r * sin((i * PI) / 12),
      ]);
    }
    const cut = [];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      if (a[1] < top) cut.push(a);
      if (a[1] < top !== b[1] < top) {
        const t = (top - a[1]) / (b[1] - a[1]);
        cut.push([a[0] + t * (b[0] - a[0]), top]);
      }
    });
    let A = 0,
      X = 0,
      Y = 0,
      lo = Infinity,
      hi = -Infinity;
    cut.forEach((a, i) => {
      const b = cut[(i + 1) % cut.length],
        c = a[0] * b[1] - b[0] * a[1],
        s = a[0] * uy - a[1] * ux;
      A += c / 2;
      X += ((a[0] + b[0]) * c) / 6;
      Y += ((a[1] + b[1]) * c) / 6;
      lo = min(lo, s);
      hi = max(hi, s);
    });
    return A > 1e-12 ? [A, X / A, Y / A, hi - lo] : null;
  }

  // ---------------------------------------------------------------- the world
  class World {
    constructor() {
      this.g = 9.81;
      this.trees = [];
      this.still = [];
      this.close = null; // those of them that something can reach in this frame; null: ask for all
      this.was = new Map();
      this.touch = [];
      this.guests = []; // machines, bars and soft blocks that are close: see robot-touch.js
      this.air = null; // {rho, wind}: what fills the world, and how fast it goes
      this.pools = []; // {x0, x1, y0, top, rho}: the liquid in each tub
      this.sight = []; // and all that an eye can see of them
      this.t = 0;
      this.rounds = 40;
      this.heat = 0; // J, from rubbing and from blows, since the beginning
      this.lent = [];
      this.mixed = new Map(); // pairs that were put into each other, as [one, other]
    }
    /** one row of the contact equations: along (nx, ny) at (x, y), or a twist */
    row(A, B, x, y, nx, ny, twist) {
      const R = { A: null, B: null, k: 0, l: 0 };
      const side = (b, s) => {
        if (b.still || !b.tree.n) return null;
        if (b.push) return b.push(x, y, nx, ny, s, twist);
        const T = b.tree,
          J = this.lend(T.n),
          rx = x - b.X,
          ry = y - b.Y,
          w = twist ? 1 : rx * ny - ry * nx;
        for (let i = 0; i < T.n; i++)
          J[i] = s * (nx * b.Jx[i] + ny * b.Jy[i] + w * b.Jw[i]);
        return [T, J];
      };
      const a = side(A, -1),
        b = side(B, 1);
      const parts =
        a && b && a[0] === b[0]
          ? [[a[0], a[1].map((v, i) => v + b[1][i])]]
          : [a, b].filter(Boolean);
      return this.finish(R, parts);
    }
    /** an array for this step alone; the next step takes it again */
    lend(n) {
      const P = (this.lent[n] ??= { at: 0, all: [] });
      return (P.all[P.at++] ??= new Float64Array(n));
    }
    finish(R, parts) {
      R.p = parts.map(([T, J]) => {
        const W = this.lend(T.n);
        W.set(J);
        T.solve(W);
        for (let i = 0; i < T.n; i++) R.k += J[i] * W[i];
        return { v: T.v, J, W, n: T.n, sum: T.J };
      });
      return R;
    }
    /** the contacts in groups that have no moving thing in common: each group settles by itself */
    apart(rows) {
      const root = new Map(),
        top = (v) => {
          let u = v;
          while (root.get(u) !== u) u = root.get(u);
          root.set(v, u);
          return u;
        };
      for (const R of rows)
        for (const s of R.p) if (!root.has(s.v)) root.set(s.v, s.v);
      if (root.size < 2) return [rows];
      for (const { p } of rows)
        if (p.length > 1) root.set(top(p[0].v), top(p[1].v));
      const out = new Map();
      for (const R of rows) {
        if (!R.p.length) continue;
        const u = top(R.p[0].v),
          L = out.get(u);
        L ? L.push(R) : out.set(u, [R]);
      }
      return out.values();
    }
    /** the pushes one after another, each against the speeds that the others left */
    round(rows) {
      for (let it = 0; it < this.rounds; it++) {
        let most = 0;
        for (let r = 0; r < rows.length; r++) {
          const R = rows[r];
          if (!R.k) continue;
          let v = 0;
          for (const s of R.p) {
            const { J, n } = s,
              u = s.v;
            for (let i = 0; i < n; i++) v += J[i] * u[i];
          }
          let l = R.l + ((R.want ?? 0) - v) / R.k;
          if (R.N) {
            const top = R.mu * R.N.l;
            l = l > top ? top : l < -top ? -top : l;
          } else if (l < 0) l = 0;
          const d = l - R.l;
          if (!d) continue;
          R.l = l;
          most = max(most, d * d * R.k);
          for (const s of R.p) {
            const { W, n } = s,
              u = s.v;
            for (let i = 0; i < n; i++) u[i] += W[i] * d;
          }
        }
        if (most < 1e-14) break;
        this.last = it;
      }
    }
    /**
     * The same rounds with the speeds of the joints left out. How much push r changes the speed at
     * contact k is worked out once, G = Jₖ M⁻¹ Jᵣᵀ, and the rounds then go by these numbers alone.
     * Pays when a robot has more joints than contacts; else it says so and round() does it.
     */
    agree(rows) {
      const m = rows.length,
        on = new Map();
      let plain = 0,
        short = 0;
      for (let r = 0; r < m; r++) {
        if (!rows[r].k) continue;
        for (const s of rows[r].p) {
          let L = on.get(s.v);
          if (!L) on.set(s.v, (L = []));
          L.push(r, s);
          plain += 2 * s.n;
        }
      }
      for (const L of on.values()) short += (L.length * L.length) / 4;
      if (!m || short > 0.6 * plain) return false;
      const from = new Int32Array(m + 1),
        who = new Int32Array(short),
        G = new Float64Array(short),
        v = new Float64Array(m),
        was = new Float64Array(m);
      let at = 0;
      for (let r = 0; r < m; r++) {
        const R = rows[r];
        from[r] = at;
        was[r] = R.l;
        if (!R.k) continue;
        for (const s of R.p) {
          const { J, W, n } = s,
            u = s.v,
            L = on.get(u);
          for (let i = 0; i < n; i++) v[r] += J[i] * u[i];
          for (let c = 0; c < L.length; c += 2) {
            const K = L[c + 1].J;
            let g = 0;
            for (let i = 0; i < n; i++) g += K[i] * W[i];
            who[at] = L[c];
            G[at++] = g;
          }
        }
      }
      from[m] = at;
      for (let it = 0; it < this.rounds; it++) {
        let most = 0;
        for (let r = 0; r < m; r++) {
          const R = rows[r];
          if (!R.k) continue;
          let l = R.l + ((R.want ?? 0) - v[r]) / R.k;
          if (R.N) {
            const top = R.mu * R.N.l;
            l = l > top ? top : l < -top ? -top : l;
          } else if (l < 0) l = 0;
          const d = l - R.l;
          if (!d) continue;
          R.l = l;
          most = max(most, d * d * R.k);
          for (let c = from[r], e = from[r + 1]; c < e; c++)
            v[who[c]] += G[c] * d;
        }
        if (most < 1e-14) break;
        this.last = it;
      }
      for (let r = 0; r < m; r++) {
        const d = rows[r].l - was[r];
        if (d)
          for (const { W, v: u, n } of rows[r].p)
            for (let i = 0; i < n; i++) u[i] += W[i] * d;
      }
      return true;
    }
    /**
     * Air and liquids: what is pushed aside weighs ρgV and lifts by that much, and the flow drags with
     * ½ρC_dA|u|u. What a body pushes aside makes the liquid in the tub stand higher (pool.aside, m³).
     */
    soak(h) {
      const { air, pools } = this;
      for (const p of pools) p.aside = 0;
      if (!air && !pools.length) return;
      const on = (b, L, own) => {
        for (const w of b.world) {
          if (L.x0 !== undefined && !(b.X > L.x0 && b.X < L.x1 && b.Y > L.y0))
            continue;
          const vx = b.vx - (L.wind ?? 0),
            vy = b.vy,
            u = hypot(vx, vy),
            s = under(w, L.top ?? Infinity, u ? vx / u : 1, u ? vy / u : 0);
          if (!s) continue;
          let [A, x, y, wide] = s,
            V,
            side,
            Cd = 1.1;
          if (w.src.sphere) {
            // a cap of height t: V = πt²(3R − t)/3
            const R = w.r,
              t = min(2 * R, (L.top ?? Infinity) - w.y + R);
            V = (PI * t * t * (3 * R - t)) / 3;
            y = w.y - (3 * (2 * R - t) ** 2) / (4 * (3 * R - t));
            side = A;
            Cd = 0.47;
          } else {
            const deep = w.src.deep ?? 0.05;
            V = A * deep * (w.src.full ?? 1);
            side = wide * deep;
          }
          if (L.aside !== undefined) L.aside += V;
          const c = 0.5 * L.rho * Cd * side * u,
            m = b.m ?? 1,
            // at most what stops it within the step
            k = c / (1 + (h * c) / m),
            Fx = -k * vx,
            Fy = L.rho * this.g * V - k * vy,
            // turning is held back by the same flow at half its width
            M =
              (x - b.X) * Fy -
              (y - b.Y) * Fx -
              (0.02 * L.rho * Cd * wide ** 3 * side * abs(b.w) * b.w) /
                (1 + h * abs(b.w));
          own(Fx, Fy, M);
        }
      };
      for (const T of this.trees)
        for (const b of T.bodies)
          if (b.joint !== "fixed")
            for (const L of air ? [air, ...pools] : pools)
              on(b, L, (x, y, m) => {
                b.F[0] += x;
                b.F[1] += y;
                b.F[2] += m;
              });
      // a machine feels the air in its own equations
      for (const T of this.guests)
        if (T.machines)
          for (const b of T.bodies)
            if (b.world[0].src.sphere)
              for (const L of pools)
                on(b, L, (x, y, m) => {
                  const J = new Float64Array(T.n);
                  for (let i = 0; i < T.n; i++)
                    J[i] = h * (x * b.Jx[i] + y * b.Jy[i] + m * b.Jw[i]);
                  T.solve(J);
                  for (let i = 0; i < T.n; i++) T.v[i] += J[i];
                });
    }
    step(h) {
      for (const P of this.lent) if (P) P.at = 0;
      const all = [];
      for (const T of this.trees) {
        T.place();
        // the box round all of it: two that are apart need no look at their parts
        T.from = all.length;
        T.l = T.d = 1e300;
        T.r = T.u = -1e300;
        for (const b of T.bodies) {
          all.push(b);
          const e = b.reach + 0.02 + h * (abs(b.vx ?? 0) + abs(b.vy ?? 0));
          T.l = min(T.l, b.X - e);
          T.r = max(T.r, b.X + e);
          T.d = min(T.d, b.Y - e);
          T.u = max(T.u, b.Y + e);
        }
        T.to = all.length;
      }
      // speeds before, for bounces
      const speed = (b, x, y, nx, ny) =>
        b.still || b.joint === "fixed"
          ? 0
          : (b.vx - b.w * (y - b.Y)) * nx + (b.vy + b.w * (x - b.X)) * ny;
      // a guest's own way through the step, which the pushes come on top of
      const drift = (A, B, x, y, nx, ny, twist) => {
        let s = 0;
        for (const [b, k] of [
          [A, -1],
          [B, 1],
        ])
          if (b.guest) {
            const u = b.drift(x, y);
            s += k * (twist ? u[2] : u[0] * nx + u[1] * ny);
          }
        return s;
      };
      const found = [],
        close = this.close ?? this.still;
      const pair = (A, B) => {
        const dx = A.X - B.X,
          dy = A.Y - B.Y,
          R = A.reach + B.reach + 0.02;
        if (dx * dx + dy * dy > R * R) return;
        const fast =
          0.004 +
          h *
            (abs(A.vx ?? 0) + abs(A.vy ?? 0) + abs(B.vx ?? 0) + abs(B.vy ?? 0));
        const one = A.tree && A.tree === B.tree;
        A.world.forEach((a, i) =>
          B.world.forEach((b, j) =>
            // near, middle and far pieces of one robot pass beside each other
            one && a.src.layer !== b.src.layer
              ? 0
              : meet(a, b, fast, (x, y, nx, ny, gap, name) =>
                  found.push([
                    A,
                    B,
                    x,
                    y,
                    nx,
                    ny,
                    gap,
                    `${A.id},${B.id},${i},${j},${name}`,
                    a.src,
                    b.src,
                  ])
                )
          )
        );
      };
      for (let i = 0; i < all.length; i++) {
        const A = all[i];
        if (A.ghost) continue;
        if (A.joint !== "fixed") {
          for (const S of close) pair(A, S);
          for (const T of this.guests) for (const b of T.bodies) pair(A, b);
        }
        for (let j = i + 1; j < all.length; j++) {
          const B = all[j],
            S = B.tree;
          if (
            S !== A.tree &&
            j === S.from &&
            (S.l > A.tree.r ||
              S.r < A.tree.l ||
              S.d > A.tree.u ||
              S.u < A.tree.d)
          ) {
            j = S.to - 1;
            continue;
          }
          if (B.ghost) continue;
          if (A.tree === B.tree) {
            // neighbours are joined by their joint; what was drawn over each other passes
            if (A.parent === B || B.parent === A) continue;
            if (A.tree.pass?.has(A.i * 1000 + B.i)) continue;
          }
          pair(A, B);
        }
      }
      // machines among bars, soft blocks, slopes and what is bolted down. Between themselves and with
      // the ground they have their own contacts (contact.ts)
      this.guests.forEach((T, i) => {
        if (!T.machines) return;
        for (const b of T.bodies) {
          for (const S of close) if (!S.ground) pair(b, S);
          for (const A of all) if (A.joint === "fixed" && !A.ghost) pair(b, A);
          this.guests.forEach((G, j) => {
            if (j !== i) for (const c of G.bodies) pair(b, c);
          });
        }
      });
      this.untangle(found);
      this.soak(h);
      for (const T of this.trees) T.free(h, this.g);
      const rows = [];
      this.touch.length = 0;
      const next = new Map();
      for (const [A, B, x, y, nx, ny, gap, key, a, b] of found) {
        const mu = sqrt((a?.mu ?? A.mu) * (b?.mu ?? B.mu)),
          v0 = speed(B, x, y, nx, ny) - speed(A, x, y, nx, ny),
          N = this.row(A, B, x, y, nx, ny),
          F = this.row(A, B, x, y, -ny, nx);
        if (!N.k) continue;
        // apart: it may close the gap and no more. Overlapping is put right afterwards, by ease()
        N.want = gap > 0 ? -gap / h : 0;
        const e = min(a?.e ?? A.e, b?.e ?? B.e);
        if (v0 < -0.2 && v0 * h < -gap) N.want = max(N.want, -e * v0);
        F.mu = mu;
        F.N = N;
        if (A.guest || B.guest) {
          N.drift = -drift(A, B, x, y, nx, ny);
          N.want += N.drift;
          F.want = F.drift = -drift(A, B, x, y, -ny, nx);
        }
        const old = this.was.get(key);
        N.l = old?.[0] ?? 0;
        F.l = old?.[1] ?? 0;
        N.gap = gap;
        const c = { A, B, x, y, nx, ny, N, F };
        // the speeds as they met, for the heat
        N.v0 = v0;
        F.v0 = speed(B, x, y, -ny, nx) - speed(A, x, y, -ny, nx);
        rows.push(N, F);
        // a tyre flattens a little: its push stands in front of the axle by crr·R
        const roll = max(a?.roll ?? A.roll ?? 0, b?.roll ?? B.roll ?? 0);
        if (roll) {
          const R = this.row(A, B, x, y, 0, 0, true);
          R.mu = roll;
          R.N = N;
          R.l = old?.[2] ?? 0;
          if (A.guest || B.guest)
            R.want = R.drift = -drift(A, B, x, y, 0, 0, true);
          c.R = R;
          rows.push(R);
        }
        c.key = key;
        this.touch.push(c);
      }
      // the ends of a joint's way
      for (const T of this.trees)
        for (const b of T.bodies)
          if (b.stop) {
            const s = b.joint === "slide",
              x = s ? T.q[b.d] : T.q[b.d] - b.parent.a,
              under = x < b.stop[0] + 0.01,
              over = x > b.stop[1] - 0.01;
            if (!under && !over) continue;
            const J = new Float64Array(T.n),
              w = under ? 1 : -1;
            for (let k = 0; k < T.n; k++)
              J[k] = w * (s ? (k === b.d ? 1 : 0) : b.Jw[k] - b.parent.Jw[k]);
            const R = this.finish({ k: 0, l: 0 }, [[T, J]]),
              gap = under ? x - b.stop[0] : b.stop[1] - x;
            R.want = gap > 0 ? -gap / h : 0;
            R.gap = gap;
            R.stop = true;
            rows.push(R);
          }
      for (const R of rows)
        if (R.l)
          for (const s of R.p)
            for (let i = 0; i < s.n; i++) s.v[i] += s.W[i] * R.l;
      // every push depends on the others: go round until they agree
      for (const own of this.apart(rows)) if (!this.agree(own)) this.round(own);
      for (const c of this.touch) {
        next.set(c.key, [c.N.l, c.F.l, c.R?.l]);
        c.fn = c.N.l / h;
        c.ft = c.F.l / h;
      }
      this.was = next;
      this.heat += this.lost();
      const ease = this.ease(rows, h);
      for (const T of this.guests) T.move(h);
      for (const R of rows)
        for (const s of R.p)
          if (s.sum) for (let i = 0; i < s.n; i++) s.sum[i] += s.J[i] * R.l;
      for (const T of this.trees)
        for (let i = 0; i < T.n; i++) T.q[i] += h * T.v[i];
      if (ease)
        for (const [T, u] of ease)
          for (let i = 0; i < T.n; i++) T.q[i] += h * u[i];
      this.t += h;
    }
    /**
     * Two things that were put into each other touch at many places that push against one another, and
     * no speed obeys them all. No motion leads there: contacts are felt before they close. Until the
     * two are apart they do not touch, and ease() shifts them sideways, which lifts nothing.
     */
    untangle(found) {
      const name = (A, B) => `${A.tree.bodies[0].id},${B.tree.bodies[0].id}`,
        deep = new Map();
      for (const [A, B, , , , , gap] of found) {
        if (!A.tree || !B.tree || A.tree === B.tree) continue;
        if (A.guest || B.guest) continue;
        const k = name(A, B);
        if (gap < (deep.get(k)?.[2] ?? -1e-3))
          deep.set(k, [A.tree, B.tree, gap]);
      }
      for (const [k, [A, B]] of this.mixed)
        if (deep.get(k)?.[0] !== A || deep.get(k)?.[1] !== B)
          this.mixed.delete(k);
      for (const [k, [A, B, gap]] of deep)
        if (gap < -0.005 && !this.mixed.has(k)) this.mixed.set(k, [A, B]);
      if (!this.mixed.size) return;
      let n = 0;
      for (const f of found)
        if (!f[0].tree || !f[1].tree || !this.mixed.has(name(f[0], f[1])))
          found[n++] = f;
      found.length = n;
    }
    /** what the contacts turned into heat in this step, J: each push times the mean of the speeds at which it slid */
    lost() {
      let Q = 0;
      for (const { A, B, N, F, R } of this.touch) {
        const speed = (row) => {
          let v = 0;
          for (const { J, v: u, n } of row.p)
            for (let i = 0; i < n; i++) v += J[i] * u[i];
          return v - (row.drift ?? 0);
        };
        let q = -(N.l * (N.v0 + speed(N)) + F.l * (F.v0 + speed(F))) / 2;
        if (R) q -= R.l * speed(R);
        Q += q;
        // the machine books it as lost, not as work that somebody did on it
        const M = [A, B].find((b) => b.guest && b.tree.machines);
        if (M) M.tree.Q += q;
      }
      return Q;
    }
    /**
     * Things that overlap are moved apart, a tenth of the way in each step and at most 0.2 m/s. This
     * moves them and is not a speed they keep: as a speed it would be energy that nobody gave them.
     */
    ease(rows, h) {
      if (!this.mixed.size && !rows.some((R) => R.gap < -1e-4)) return null;
      const us = new Map(
          this.trees.map((T) => [T.v, [T, new Float64Array(T.n)]])
        ),
        // where no robot is part of it, the machine is what goes out of the way
        guests = new Map(
          this.guests
            .filter((T) => T.machines)
            .map((T) => [T.v, [T, new Float64Array(T.n)]])
        ),
        list = [];
      for (const R of rows) {
        if (R.gap === undefined) continue;
        let v = 0,
          k = 0;
        const p = [],
          own = !R.p.some((s) => us.has(s.v));
        for (const s of R.p) {
          for (let i = 0; i < s.n; i++) v += s.J[i] * s.v[i];
          const u = us.get(s.v) ?? (own && guests.get(s.v));
          if (!u) continue; // a machine or a bar has its own way
          for (let i = 0; i < s.n; i++) k += s.J[i] * s.W[i];
          p.push({ ...s, v: u[1] });
        }
        if (!(k > 1e-12)) continue;
        const want =
          R.gap < 0
            ? min(R.stop ? 1 : 0.2, (max(0, -R.gap - 1e-4) * 0.1) / h)
            : min(0, -(R.gap / h + v));
        list.push({ p, k, l: 0, want });
      }
      for (const [A, B] of this.mixed.values()) {
        const mid = (T) => {
            const m = T.bodies.reduce((s, b) => s + b.m, 0);
            return [T.bodies.reduce((s, b) => s + b.m * b.X, 0) / m, m];
          },
          [xa, ma] = mid(A),
          [xb, mb] = mid(B),
          way = xb < xa ? -1 : 1,
          p = [];
        let k = 0;
        for (const [T, s, m] of [
          [A, -way, ma],
          [B, way, mb],
        ]) {
          // what is bolted to the ground stays
          if (T.bodies[0].joint !== "free") continue;
          const J = new Float64Array(T.n),
            W = new Float64Array(T.n);
          J[0] = s;
          W[0] = s / m;
          k += 1 / m;
          p.push({ v: us.get(T.v)[1], J, W, n: T.n });
        }
        if (k) list.push({ p, k, l: 0, want: 0.2 });
      }
      this.round(list);
      for (const [T, u] of guests.values())
        for (let i = 0; i < T.n; i++) T.d[i] += h * u[i];
      return us.values();
    }
    /** how far a ray gets, and what it meets */
    ray(x, y, dx, dy, far, not) {
      let best = far,
        who = null,
        what = null;
      const test = (b) => {
        for (const w of b.world)
          if (w.r !== undefined) {
            const ox = w.x - x,
              oy = w.y - y,
              m = ox * dx + oy * dy,
              c = ox * ox + oy * oy - w.r * w.r,
              q = m * m - c;
            if (q < 0) continue;
            const t = m - sqrt(q);
            if (t > 0 && t < best) [best, who, what] = [t, b, w];
          } else
            w.pts.forEach((p, i) => {
              const n = w.n[i],
                down = dx * n[0] + dy * n[1];
              if (down >= 0) return;
              const t = ((p[0] - x) * n[0] + (p[1] - y) * n[1]) / down;
              if (t <= 0 || t >= best) return;
              const r = w.pts[(i + 1) % w.pts.length],
                hx = x + t * dx - p[0],
                hy = y + t * dy - p[1],
                L = (r[0] - p[0]) * hx + (r[1] - p[1]) * hy;
              if (L >= 0 && L <= (r[0] - p[0]) ** 2 + (r[1] - p[1]) ** 2)
                [best, who, what] = [t, b, w];
            });
      };
      for (const s of this.still) test(s);
      for (const s of this.sight) test(s);
      for (const T of this.trees)
        if (T !== not) for (const b of T.bodies) test(b);
      return [best, who, what];
    }
  }

  // ---------------------------------------------------------------- the robots
  const rodI = (m, l, w) => (m * (l * l + w * w)) / 12;
  const smooth = (t) => t * t * t * (10 - 15 * t + 6 * t * t);
  /** a loose thing: a box or a ball */
  function loose(what) {
    const { w, h, r, m, mu = 0.5, e = 0.1, x, y, a = 0, into, ...more } = what;
    const T = new Tree("loose");
    T.add({
      joint: "free",
      m,
      I: r ? 0.4 * m * r * r : rodI(m, w, h),
      shapes: [Object.assign(r ? disc(r) : box(w, h), into)],
      mu,
      e,
      roll: r ? 0.002 * r : 0,
      ...more,
    });
    T.ready();
    T.q.set([x, y, a]);
    T.place();
    return T;
  }

  /*
   * A robot is not a thing of its own: it is whatever pieces are joined together. Bars,
   * plates and wheels are its body; joints lie where two of them overlap; everything else
   * (battery, computer, sensors, magnet) is screwed to the piece under it.
   */
  const JOINTS = new Set([
    "weld",
    "bolt",
    "hinge",
    "wheelmotor",
    "hingemotor",
    "slidemotor",
  ]);
  /** what is screwed on: mass, width, height */
  const DEVICES = {
    rbattery: (p) => {
      // lithium cells: 200 Wh and 2.4 kg to the litre
      const m = p.Wh / 200,
        s = sqrt(m / 2400 / 0.06 / 0.6);
      return [m, s, 0.6 * s];
    },
    brain: () => [0.06, 0.09, 0.056],
    eye: () => [0.02, 0.024, 0.036],
    gyro: () => [0.005, 0.03, 0.018],
    bumper: () => [0.02, 0.012, 0.09],
    coloureye: () => [0.01, 0.02, 0.026],
    rmagnet: (p) => [p.F / 360, 0.07, 0.1],
    rlamp: () => [0.02, 0.036, 0.036],
  };
  const LAYER = { near: 1, middle: 0, far: -1 };
  /** what a motor weighs: about 80 N·m to the kilogram for a geared joint */
  const motorMass = (c) =>
    c.type === "hingemotor"
      ? c.props.top / 80
      : c.type === "wheelmotor"
        ? 0.25
        : c.type === "slidemotor"
          ? 0.05 + c.props.F / 2000
          : 0.02;
  /** a drawn part as the core sees it; stuff: its material {rho, mu, e0, mur, Bs} */
  function piece(c, stuff) {
    const p = c.props,
      a = ((p.deg ?? 0) + 90 * (c.r ?? 0)) * DEG,
      out = { c, id: c.id, type: c.type, x: c.x, y: c.y, a, p };
    out.layer = LAYER[p.layer ?? "middle"];
    if (JOINTS.has(c.type)) return Object.assign(out, { joint: true });
    const dev = DEVICES[c.type]?.(p);
    let w, h;
    if (dev) {
      [out.m, w, h] = dev;
      out.device = true;
      out.I = rodI(out.m, w, h);
      Object.assign(out, { mu: 0.4, e: 0.1, roll: 0, iron: 0 });
    } else {
      const s = stuff(c);
      out.mu = s.mu;
      out.e = 0.25 * s.e0;
      out.iron = s.mur > 1.5 ? min(1, s.Bs ?? 1) : 0;
      if (c.type === "rwheel") {
        // a tyre of that thickness; the rest is thin spokes, a tenth of a full disc
        const t = min(p.wall > 0 ? p.wall : p.R, p.R),
          i = p.R - t,
          m1 = s.rho * PI * (p.R ** 2 - i ** 2) * p.wide,
          m2 = 0.1 * s.rho * PI * i * i * p.wide;
        out.m = m1 + m2;
        out.I = 0.5 * m1 * (p.R ** 2 + i ** 2) + 0.5 * m2 * i * i;
        out.r = p.R;
        out.roll = 0.012 * p.R;
      } else {
        ({ w, h } = p);
        const t = p.wall > 0 && 2 * p.wall < min(w, h) ? p.wall : 0,
          A = s.rho * w * h * p.deep,
          B = t ? s.rho * (w - 2 * t) * (h - 2 * t) * p.deep : 0;
        out.m = A - B;
        out.I = rodI(A, w, h) - (t ? rodI(B, w - 2 * t, h - 2 * t) : 0);
        out.roll = 0;
      }
    }
    if (out.r) out.world = { r: out.r, x: c.x, y: c.y };
    else {
      out.w = w;
      out.h = h;
      const k = cos(a),
        q = sin(a);
      out.world = {
        pts: box(w, h).pts.map(([x, y]) => [
          c.x + k * x - q * y,
          c.y + q * x + k * y,
        ]),
        n: [0, 0, 0, 0].map(() => [0, 0]),
      };
      outward(out.world);
    }
    return out;
  }
  const covers = (w, x, y, grow = 1e-6) =>
    w.r !== undefined
      ? hypot(x - w.x, y - w.y) < w.r + grow
      : w.pts.every(
          (p, i) => (x - p[0]) * w.n[i][0] + (y - p[1]) * w.n[i][1] < grow
        );
  /** pieces that hold together, joints with what they join: one list for each robot */
  function gather(list) {
    const up = list.map((_, i) => i),
      root = (i) => (up[i] === i ? i : (up[i] = root(up[i]))),
      solid = list.filter((q) => !q.joint);
    list.forEach((q, i) => {
      if (q.joint) {
        // one on the near side does not reach through to the far side
        q.on = solid.filter(
          (s) =>
            !s.device && q.layer * s.layer >= 0 && covers(s.world, q.x, q.y)
        );
        // and one in the middle leaves the sides alone if two pieces there need it
        const inner = q.layer ? [] : q.on.filter((s) => !s.layer);
        if (inner.length > 1) q.on = inner;
        for (const s of q.on) up[root(list.indexOf(s))] = root(i);
      } else if (q.device) {
        // the piece on top, but not a wheel if there is anything else
        const all = list.filter(
            (s) => !s.joint && !s.device && covers(s.world, q.x, q.y)
          ),
          under = all.findLast((s) => !s.r) ?? all.at(-1);
        q.host = under;
        if (under) up[root(i)] = root(list.indexOf(under));
      }
    });
    const sets = new Map();
    list.forEach((q, i) => {
      const r = root(i);
      if (!sets.has(r)) sets.set(r, []);
      sets.get(r).push(q);
    });
    return [...sets.values()].filter((s) => s.some((q) => !q.joint));
  }

  class Robot {
    /** pieces: one list from gather() */
    constructor(pieces, world) {
      this.pieces = pieces;
      this.world = world;
      this.motors = [];
      this.servos = [];
      this.rails = [];
      this.legs = [];
      this.lamp = 0;
      this.power = 0;
      this.used = 0;
      this.heat = 0;
      this.given = 0;
      this.amps = 0;
      this.travel = 0;
      const of = (t) => pieces.filter((q) => q.type === t);
      this.brain = of("brain")[0] ?? null;
      this.battery = of("rbattery")[0] ?? null;
      this.volts = this.battery?.p.volts ?? 0;
      this.p = { noise: this.brain?.p.noise ?? 1 };
      this.eyes = of("eye");
      this.seers = of("coloureye");
      this.gyro = of("gyro")[0];
      this.bumpers = of("bumper");
      this.magnet = of("rmagnet")[0];
      this.lamps = of("rlamp");
      this.V = this.volts;
      this.build();
      this.find();
      this.seed = 1;
    }
    /** pieces welded together are one body; the joints between bodies make a tree, and close loops */
    build() {
      const solid = this.pieces.filter((q) => !q.joint),
        up = new Map(solid.map((q) => [q, q])),
        root = (q) => (up.get(q) === q ? q : root(up.get(q))),
        join = (a, b) => up.set(root(a), root(b));
      const bolts = [];
      for (const q of this.pieces) {
        if (q.device && q.host) join(q, q.host);
        if (q.type === "weld") q.on.slice(1).forEach((s) => join(s, q.on[0]));
        if (q.type === "bolt") bolts.push(...q.on.slice(-1));
      }
      bolts.slice(1).forEach((s) => join(s, bolts[0]));
      const groups = new Map();
      for (const q of solid) {
        const r = root(q);
        if (!groups.has(r)) groups.set(r, { list: [], links: [] });
        const G = groups.get(r);
        G.list.push(q);
        q.G = G;
      }
      if (bolts[0]) bolts[0].G.fixed = true;
      // motors go into the tree first; what then still closes a loop is a free hinge if it can be
      const up2 = new Map([...groups.values()].map((G) => [G, G])),
        top = (G) => (up2.get(G) === G ? G : top(up2.get(G)));
      this.loops = [];
      this.idle = []; // joints that join nothing
      const joints = this.pieces.filter(
        (q) => q.joint && q.type !== "weld" && q.type !== "bolt"
      );
      joints.sort((a, b) => (a.type === "hinge") - (b.type === "hinge"));
      for (const j of joints) {
        const [a, ...rest] = j.on;
        let any = false;
        const got = new Set([a?.G]);
        for (const b of rest) {
          // pieces that are one already are joined once
          if (got.has(b.G)) continue;
          got.add(b.G);
          any = true;
          const link = { j, a: a.G, b: b.G, pa: a, pb: b };
          if (top(a.G) === top(b.G)) this.loops.push(link);
          else {
            up2.set(top(a.G), top(b.G));
            a.G.links.push(link);
            b.G.links.push(link);
          }
        }
        if (!any) this.idle.push(j);
        // the motor itself rides on the lower piece
        if (a) (a.G.extra ??= []).push([motorMass(j.c), j.x, j.y]);
      }
      for (const G of groups.values()) {
        let m = 0,
          x = 0,
          y = 0;
        const add = [
          ...G.list.map((q) => [q.m, q.x, q.y, q.I]),
          ...(G.extra ?? []),
        ];
        for (const [k, X, Y] of add) {
          m += k;
          x += k * X;
          y += k * Y;
        }
        Object.assign(G, { m, X: x / m, Y: y / m, I: 0 });
        for (const [k, X, Y, I = 0] of add)
          G.I += I + k * ((X - G.X) ** 2 + (Y - G.Y) ** 2);
      }
      const all = [...groups.values()],
        first =
          all.find((G) => G.fixed) ??
          this.brain?.G ??
          all.reduce((s, G) =>
            G.m * (G.list.every((q) => q.r) ? 0.01 : 1) >
            s.m * (s.list.every((q) => q.r) ? 0.01 : 1)
              ? G
              : s
          );
      const T = (this.tree = new Tree("robot"));
      T.robot = this;
      const shapes = (G) =>
        G.list
          .filter((q) => {
            // a device wholly inside its host touches nothing
            if (!q.device || !q.host) return true;
            return !q.world.pts.every(([x, y]) => covers(q.host.world, x, y));
          })
          .map((q) => {
            const s = q.r
              ? disc(q.r, q.x - G.X, q.y - G.Y)
              : { pts: q.world.pts.map(([x, y]) => [x - G.X, y - G.Y]) };
            return Object.assign(s, {
              mu: q.mu,
              e: q.e,
              roll: q.roll,
              iron: q.iron,
              paint: q.p.paint,
              layer: q.layer,
              deep: q.p.deep ?? q.p.wide ?? 0.05,
              // a hollow bar is closed at its ends, a wheel lets the liquid in between its spokes
              full: q.r
                ? 1 - 0.9 * (1 - min(1, (q.p.wall || q.r) / q.r)) ** 2
                : 1,
              piece: q,
            });
          });
      const body = (G, how) => {
        G.b = T.add({
          m: G.m,
          I: G.I,
          shapes: shapes(G),
          G,
          mu: G.list[0].mu,
          e: 0.1,
          iron: max(...G.list.map((q) => q.iron)),
          ...how,
        });
        for (const q of G.list) q.b = G.b;
      };
      body(
        first,
        first.fixed
          ? { joint: "fixed", home: [first.X, first.Y] }
          : { joint: "free" }
      );
      this.body = first.b;
      const queue = [first],
        pairs = new Map();
      while (queue.length) {
        const G = queue.shift();
        for (const L of G.links) {
          const C = L.a === G ? L.b : L.a;
          if (C.b) continue;
          const { j } = L,
            s = L.b === C ? 1 : -1; // the upper piece turns against the lower
          if (j.type === "slidemotor") {
            const way = [s * cos(j.a), s * sin(j.a)],
              // two that slide against each other on one part are geared together: a hand
              twin = pairs
                .get(G)
                ?.find(
                  (o) =>
                    !o.twin && o.way[0] * way[0] + o.way[1] * way[1] < -0.98
                );
            body(C, {
              joint: "slide",
              parent: G.b,
              at: [C.X - G.X, C.Y - G.Y],
              way,
              with: twin?.b,
              stop: twin ? undefined : [0, j.p.way],
            });
            if (twin) {
              twin.twin = C.b;
              C.b.finger = twin.b.finger = true;
              C.b.side = 1;
              C.b.far = true;
            } else {
              const R = { j, b: C.b, way };
              if (!pairs.has(G)) pairs.set(G, []);
              pairs.get(G).push(R);
              this.rails.push(R);
            }
          } else {
            const lim =
              j.p.lo > -180 || j.p.hi < 180
                ? s > 0
                  ? [j.p.lo * DEG, j.p.hi * DEG]
                  : [-j.p.hi * DEG, -j.p.lo * DEG]
                : undefined;
            body(C, {
              joint: "turn",
              parent: G.b,
              at: [j.x - G.X, j.y - G.Y],
              c: [C.X - j.x, C.Y - j.y],
              stop: lim,
            });
            if (j.type === "wheelmotor") {
              // what is round turns, and forwards rolls it to the right
              const out = L.pa.r && !L.pb.r ? L.a : L.b,
                p = j.p,
                M = {
                  j,
                  of: C.b,
                  sg: out === C ? 1 : -1,
                  R: (L.pa.r && !L.pb.r ? L.pa.r : L.pb.r) || 0,
                  K: p.K,
                  r: p.ohm,
                  n: p.gear,
                  duty: 0,
                  T: 0,
                  D: 0,
                  J: 2e-6 * p.gear * p.gear,
                  brush: 0.004,
                };
              T.act.push(M);
              this.motors.push(M);
            } else if (j.type === "hingemotor") {
              const t = j.p.top,
                S = {
                  j,
                  of: C.b,
                  sg: s,
                  top: t,
                  rate: j.p.rate,
                  goal: 0,
                  rel: 0,
                  T: 0,
                  D: 0,
                  J: 0.002,
                  kp: t * 14,
                  kd: t * 0.55,
                };
              T.act.push(S);
              this.servos.push(S);
            } else if (j.p.k > 0 || j.p.c > 0)
              // a spring in the hinge, slack as drawn
              T.act.push({
                j,
                of: C.b,
                spring: j.p.k,
                T: 0,
                D: j.p.c,
                damp: j.p.c,
                J: 0,
              });
          }
          queue.push(C);
        }
      }
      const order = (a, b) =>
        this.pieces.indexOf(a.j) - this.pieces.indexOf(b.j);
      this.motors.sort(order);
      this.servos.sort(order);
      this.rails.sort(order);
      for (const R of this.rails)
        if (R.twin) {
          R.push = { of: R.b, T: 40, D: 160, J: 0.2, F: R.j.p.F };
          R.push.T = -40;
          T.act.push(R.push);
        } else {
          R.goal = R.rel = 0;
          R.act = {
            of: R.b,
            T: 0,
            D: 0,
            J: 0.1,
            top: R.j.p.F,
            kp: R.j.p.F * 60,
            kd: R.j.p.F * 4,
          };
          T.act.push(R.act);
        }
      T.ready();
      if (!first.fixed) T.q.set([first.X, first.Y, 0]);
      T.place();
      // parts drawn over each other lie side by side in depth: they never meet
      T.pass = new Set();
      const B = T.bodies;
      for (let i = 0; i < B.length; i++)
        for (let k = i + 1; k < B.length; k++) {
          let over = false;
          for (const a of B[i].world)
            for (const b of B[k].world)
              meet(a, b, 0, (x, y, nx, ny, gap) => (over ||= gap < -1e-5));
          if (over) T.pass.add(i * 1000 + k);
        }
      T.ties = this.loops
        .filter((L) => L.a.b && L.b.b)
        .map((L) => ({
          A: L.a.b,
          B: L.b.b,
          a: [L.j.x - L.a.X, L.j.y - L.a.Y],
          b: [L.j.x - L.b.X, L.j.y - L.b.Y],
          l: [0, 0],
        }));
      /** a motor that also closes a loop only holds there: said in the panel */
      this.tight = this.loops.filter((L) => L.j.type !== "hinge").length;
    }
    /** what the pieces amount to: an arm with a hand, legs with feet */
    find() {
      const T = this.tree,
        bodyOf = new Map(T.bodies.map((b) => [b, b.G]));
      let low = Infinity;
      for (const b of T.bodies)
        for (const w of b.world)
          if (w.r !== undefined) low = min(low, w.y - w.r);
          else for (const p of w.pts) low = min(low, p[1]);
      this.low = low;
      this.high = this.body.Y - low;
      const servoOf = new Map(this.servos.map((S) => [S.of, S]));
      const chain = (b) => {
        const out = [];
        while (servoOf.has(b)) {
          out.unshift(b);
          b = b.parent;
        }
        return out;
      };
      const at = (b) => [b.px, b.py];
      // a hand: two fingers, or a magnet
      const claw = this.rails.find((R) => R.twin),
        palm = claw?.b.parent ?? this.magnet?.b;
      const links = palm ? chain(palm) : [];
      if (palm) {
        const A = (this.arm = {
          palm,
          links,
          claw,
          base: links[0]?.parent ?? palm,
          grip: 0,
          load: 0,
          on: false,
          own: true,
        });
        let tip, dir;
        if (claw) {
          const [p, q] = [claw.b, claw.twin];
          tip = [(p.X + q.X) / 2, (p.Y + q.Y) / 2];
        } else {
          const m = this.magnet;
          tip = [m.x + cos(m.a) * (m.w / 2), m.y + sin(m.a) * (m.w / 2)];
        }
        if (links.length) {
          const w = at(links.at(-1));
          dir = Math.atan2(tip[1] - w[1], tip[0] - w[0]);
        } else dir = 0;
        // what the hand sees comes before what the body sees
        this.seers.sort((p, q) => (q.b === palm) - (p.b === palm));
        A.at0 = [tip[0] - palm.X, tip[1] - palm.Y];
        A.dir0 = dir;
        if (links.length === 2 || links.length === 3) {
          const p = links.map(at);
          p.push(tip);
          A.S = links.map((b) => servoOf.get(b));
          A.len = [0, 1, 2]
            .slice(0, links.length)
            .map((i) => hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]));
          A.d = A.len.map((_, i) =>
            Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0])
          );
          A.root = [p[0][0] - A.base.X, p[0][1] - low];
          A.l1 = A.len[0];
          A.l2 = A.len[1];
          A.tip = A.len[2] ?? 0;
          // drawn directions counted from the same turn as the ones worked out
          const w = this.bends(tip[0] - p[0][0], tip[1] - low);
          const want = [w[0], w[1], w[3]];
          A.d = A.d.map(
            (d, i) => d + 2 * PI * Math.round((want[i] - d) / (2 * PI))
          );
        } else A.S = links.map((b) => servoOf.get(b));
        A.x0 = links.length ? links[0].px - this.body.X : 0;
        A.now = this.handLocal();
      }
      // a leg: two motors on the way from the body to an end that is no hand and no wheel
      for (const S of this.servos) {
        const hip = S.of;
        if (links.includes(hip) || hip.parent !== this.body) continue;
        const knees = T.bodies.filter((b) => b.parent === hip);
        if (knees.length !== 1 || !servoOf.has(knees[0])) continue;
        const [knee] = knees;
        if (T.bodies.some((b) => b.parent === knee)) continue;
        const h = at(hip),
          k = at(knee);
        let foot = null,
          far = 0;
        for (const q of bodyOf.get(knee).list) {
          if (q.device) continue;
          const ends = q.r
            ? [[q.x, q.y]]
            : [-1, 1].map((s) => [
                q.x + (s * cos(q.a) * q.w) / 2,
                q.y + (s * sin(q.a) * q.w) / 2,
              ]);
          for (const e of ends) {
            const d = hypot(e[0] - k[0], e[1] - k[1]);
            if (d > far) [far, foot] = [d, e];
          }
        }
        if (!foot) continue;
        const l1 = hypot(k[0] - h[0], k[1] - h[1]),
          turn =
            (k[0] - h[0]) * (foot[1] - k[1]) - (k[1] - h[1]) * (foot[0] - k[0]);
        const L = {
          hip,
          knee,
          l1,
          l2: far,
          bend: turn < 0 ? 1 : -1,
          S: [S, servoOf.get(knee)],
          d: [
            Math.atan2(k[1] - h[1], k[0] - h[0]),
            Math.atan2(foot[1] - k[1], foot[0] - k[0]),
          ],
          x: foot[0] - h[0],
          y: foot[1] - h[1],
          own: true,
        };
        const w = Robot.two(L.x, L.y, l1, far, L.bend);
        L.d = L.d.map((d, i) => d + 2 * PI * Math.round((w[i] - d) / (2 * PI)));
        this.legs.push(L);
      }
      // programs count wheels, eyes and joints in the order they were put on
      const front = (e) => cos(e.a) > 0;
      this.ahead = this.eyes.find(front) ?? this.eyes[0];
      this.behind = this.eyes.find((e) => e !== this.ahead && !front(e));
    }
    angOf(b) {
      return b.a;
    }
    /** the two directions that put the wrist at (x, y) from the shoulder, elbow up */
    static two(x, y, l1, l2, bend) {
      const d = hypot(x, y),
        r = min(max(d, abs(l1 - l2) * 1.02 + 1e-6), (l1 + l2) * 0.999),
        a = Math.atan2(y, x),
        k = Math.acos(
          max(-1, min(1, (l1 * l1 + r * r - l2 * l2) / (2 * l1 * r)))
        ),
        e = Math.acos(
          max(-1, min(1, (l1 * l1 + l2 * l2 - r * r) / (2 * l1 * l2)))
        );
      return [
        a + bend * k,
        a + bend * k - bend * (PI - e),
        d <= (l1 + l2) * 0.999 && d >= abs(l1 - l2) * 1.02,
      ];
    }
    /** hand at (x, y): in front of the first joint, above the floor it was drawn on */
    aimHand(x, y) {
      const A = this.arm;
      if (!A.d) return this.reach(x, y);
      const [p, q, can, down] = this.bends(x, y);
      this.setArm(p, q, down);
      return can;
    }
    /** directions of upper arm and forearm, the elbow always up; a third joint points the hand down */
    bends(x, y) {
      const A = this.arm,
        dy = y + A.tip - A.root[1],
        way = Robot.two(x, dy, A.l1, A.l2, x >= 0 ? 1 : -1);
      // behind and below the shoulder: angles go on past half a turn
      if (x < 0 && dy < 0) {
        way[0] += 2 * PI;
        way[1] += 2 * PI;
      }
      // the hand turns over with the arm, not back through it
      way[3] = x >= 0 ? -PI / 2 : 1.5 * PI;
      return way;
    }
    setArm(p, q, hand) {
      const { S, d, base } = this.arm,
        th = base.joint === "fixed" ? 0 : base.a;
      S[0].goal = p - d[0];
      S[1].goal = q - d[1] - S[0].goal;
      if (S[2]) S[2].goal = hand - th - d[2] - (q - d[1]);
    }
    /** any other number of joints: each round turns them all a little toward the place */
    reach(x, y) {
      const A = this.arm,
        n = A.links.length;
      if (!n) return false;
      const base = A.base,
        X0 = A.links[0].at[0],
        Y0 = A.links[0].at[1];
      const want = [
        X0 + x,
        Y0 + y - (A.links[0].py0 ??= A.links[0].py - this.low),
      ];
      let err = 0;
      for (let round = 0; round < 3; round++) {
        // the arm as it is told to be, seen from its base
        const J = [];
        let a = 0,
          px = X0,
          py = Y0;
        const P = [];
        A.links.forEach((b, i) => {
          if (i) {
            const u = A.links[i - 1];
            // from the last joint to this one
            const rx = u.c[0] + b.at[0],
              ry = u.c[1] + b.at[1];
            px += cos(a) * rx - sin(a) * ry;
            py += sin(a) * rx + cos(a) * ry;
          }
          a += A.S[i].goal;
          P.push([px, py]);
        });
        const L = A.links.at(-1),
          tx = L.c[0] + A.at0[0],
          ty = L.c[1] + A.at0[1],
          hx = px + cos(a) * tx - sin(a) * ty,
          hy = py + sin(a) * tx + cos(a) * ty;
        const e = [want[0] - hx, want[1] - hy];
        err = hypot(...e);
        if (err < 1e-6) break;
        const far = min(1, 0.05 / err);
        for (const [jx, jy] of P) J.push([-(hy - jy), hx - jx]);
        // least squares, damped where the arm is stretched out
        let [q, r, s] = [1e-4, 0, 1e-4];
        for (const [u, v] of J) {
          q += u * u;
          r += u * v;
          s += v * v;
        }
        const D = q * s - r * r,
          ex = e[0] * far,
          ey = e[1] * far,
          fx = (s * ex - r * ey) / D,
          fy = (q * ey - r * ex) / D;
        J.forEach(([u, v], i) => (A.S[i].goal += u * fx + v * fy));
      }
      return err < 0.01 && base !== null;
    }
    aimFoot(L) {
      const [p, q] = Robot.two(L.x, L.y, L.l1, L.l2, L.bend);
      L.S[0].goal = p - L.d[0];
      L.S[1].goal = q - L.d[1] - L.S[0].goal;
    }
    noise(size) {
      // two even throws make a bell curve
      const u = () =>
        (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
      return (
        size *
        this.p.noise *
        sqrt(-2 * Math.log(u() + 1e-12)) *
        cos(2 * PI * u())
      );
    }
    /** what the hand has hold of, and with how much force */
    held() {
      const A = this.arm;
      if (!A) return [null, 0];
      let who = null,
        F = 0;
      if (A.claw) {
        const got = new Map();
        for (const c of this.world.touch)
          for (const [f, o] of [
            [c.A, c.B],
            [c.B, c.A],
          ])
            if (
              (f === A.claw.b || f === A.claw.twin) &&
              o.tree &&
              o.tree !== this.tree &&
              o.joint !== "fixed"
            ) {
              const g = got.get(o) ?? [0, 0];
              g[f.far ? 1 : 0] += c.fn;
              got.set(o, g);
            }
        for (const [o, g] of got) if (min(...g) > F) [who, F] = [o, min(...g)];
      } else if (A.pull) [who, F] = [A.pull.b, A.pull.F];
      return [who, F];
    }
    /** is there any power? */
    get alive() {
      return (
        !!this.battery && this.used * this.volts < this.battery.p.Wh * 3600
      );
    }
    /** motors, magnet and battery, just before a step of h */
    act(h) {
      const T = this.tree,
        on = this.alive;
      // the bodies still stand where the last step began: a spring must feel where they are now
      if (T.act.some((a) => a.spring !== undefined)) T.place();
      for (const a of T.act)
        if (a.spring !== undefined) {
          // Newmark's rule with β = ¼, θ ≈ θ₁ + (h/4)(ω₂ − ω₁): steady for a spring of any stiffness,
          // and it neither adds nor takes energy
          const q = T.q[a.of.d] - a.of.parent.a;
          a.T = -a.spring * (q - (h / 4) * T.rel(a));
          a.D = a.damp + (h / 4) * a.spring;
        }
      const full = on ? this.full() : 0,
        V = (this.V = max(0, full - 0.06 * this.amps)),
        // the computer and the lamps take their watts, whatever the volts are
        rest =
          on && V > 0
            ? (this.brain ? 2 : 0) + (this.lamp ? 4 * this.lamps.length : 0)
            : 0;
      let amps = V > 0 ? rest / V : 0,
        // what goes in as current and does not come out as motion is heat
        heat = rest;
      for (const M of this.motors) {
        const s = T.rel(M) * M.sg,
          n = M.n,
          e = M.K * n * s,
          duty = on ? M.duty : 0;
        // V = K n ω + r i; torque K n i. The winding's own delay, under a millisecond, is left out
        M.T = (-M.sg * (M.K * n * duty * V)) / M.r; // forwards rolls clockwise
        M.D = (M.K * n) ** 2 / M.r + M.brush;
        M.i = (-duty * V - e) / M.r;
        const drawn = max(0, -duty * M.i);
        amps += drawn;
        heat += V * drawn - (M.sg * M.T - M.D * s) * s;
      }
      /** a motor that goes to a place: x where it is, s how fast; it lags no more than it must */
      const follow = (S, x, s, most, A) => {
        if (!on) {
          A.T = 0;
          A.D = 0.02 * S.top;
          S.t = 0;
          S.rel = x;
          heat += A.D * s * s;
          return;
        }
        S.rel += max(-S.rate * h, min(S.rate * h, S.goal - S.rel));
        const D = S.kd + h * S.kp,
          kp = S.kp;
        // what a steady load pulls it down by is slowly made up for
        S.sum ??= 0;
        let t = kp * (S.rel - x + S.sum) - D * s;
        if (abs(t) > most(t)) {
          A.T = sign(t) * most(t);
          A.D = 0.02;
          t = A.T;
          S.full = true;
        } else {
          A.T = kp * (S.rel - x + S.sum);
          S.sum = max(-0.15, min(0.15, S.sum + 4 * h * (S.rel - x)));
          A.D = D;
          S.full = false;
        }
        S.t = t;
        // at its greatest push it turns 12 A into heat at the voltage it was wound for
        const i = (12 * abs(t)) / S.top,
          loss = S.slide ? 0.02 * abs(t) : (0.3 * i * i * S.top) / 60;
        const drawn = max(0, t * s + loss);
        if (V > 0) amps += drawn / V;
        heat += drawn - t * s;
      };
      for (const S of this.servos) {
        const b = S.of,
          s = T.rel(S);
        // the most it can give falls with speed, as in any electric motor
        follow(
          S,
          T.q[b.d] - b.parent.a,
          s,
          (t) => S.top * max(0, 1 - max(0, s * sign(t)) / (2.2 * S.rate)),
          S
        );
      }
      for (const R of this.rails)
        if (R.push)
          R.push.T = on ? (this.arm?.grip ? 2 * this.arm.grip : -40) : 0;
        else {
          const a = R.act;
          Object.assign(R, { top: a.top, kp: a.kp, kd: a.kd, rate: 0.3 });
          R.slide = true;
          follow(R, T.q[R.b.d], T.v[R.b.d], () => R.top, a);
        }
      if (this.magnet) this.pullIron(on);
      if (this.arm) this.weigh(h);
      this.amps += (amps - this.amps) * min(1, h / 0.005);
      this.used += amps * h;
      // J that the cells gave, and that became heat: in the cells, the motors, the computer
      this.given += amps * full * h;
      this.heat += (heat + amps * (full - V)) * h;
      if (this.body.joint !== "fixed") this.travel += this.body.vx * h;
    }
    /** how hard the hand pushes up on what it touches, over the last twentieth of a second */
    weigh(h) {
      const A = this.arm,
        mine = (b) =>
          A.claw ? b === A.claw.b || b === A.claw.twin : b === this.magnet.b;
      let F = 0;
      for (const c of this.world.touch) {
        const s = mine(c.A) ? 1 : mine(c.B) ? -1 : 0,
          o = s > 0 ? c.B : c.A;
        if (s && o.tree && o.tree !== this.tree)
          F += s * (c.fn * c.ny + c.ft * c.nx);
      }
      if (A.pull) F += A.pull.Fy;
      A.load += (F - A.load) * min(1, h / 0.05);
    }
    /** the face of the magnet, and the way it looks */
    face() {
      const m = this.magnet,
        [x, y, dx, dy] = this.look(m);
      return [x, y, dx, dy];
    }
    pullIron(on) {
      const A = this.arm;
      A.pull = null;
      if (!A.on || !on) return;
      // F = B²A/2µ₀ across the closed gap, falling with the square of what is left of it
      let best = null;
      const c = this.magnet.b,
        [X, Y, dx, dy] = this.face();
      for (const T of this.world.trees)
        if (T !== this.tree)
          for (const b of T.bodies)
            if (b.iron)
              for (const w of b.world) {
                if (w.src?.iron === 0) continue;
                const [px, py, d] = closest(w, X, Y);
                if (d < 0.08 && (!best || d < best.d)) best = { b, px, py, d };
              }
      if (!best) return;
      const F =
          min(best.b.iron, 1) *
          this.magnet.p.F *
          (0.006 / (0.006 + max(0, best.d - 0.002))) ** 2,
        b = best.b,
        ux = X - best.px,
        uy = Y - best.py,
        L = hypot(ux, uy),
        // pressed together, it pulls straight at its face
        near = max(0, 1 - max(0, best.d) / 0.004),
        wx = (1 - near) * (ux / (L || 1)) - near * dx,
        wy = (1 - near) * (uy / (L || 1)) - near * dy,
        W = hypot(wx, wy) || 1,
        nx = wx / W,
        ny = wy / W;
      const give = (q, x, y, s) => {
        q.F[0] += s * F * nx;
        q.F[1] += s * F * ny;
        q.F[2] += s * F * ((x - q.X) * ny - (y - q.Y) * nx);
      };
      give(b, best.px, best.py, 1);
      give(c, X, Y, -1);
      A.pull = { b, F, Fy: F * ny, d: best.d, x: X, y: Y };
    }
    /** the hand along its way: a straight line, eased at both ends */
    plan(h) {
      const A = this.arm;
      let set = false;
      if (A?.move) {
        const m = A.move;
        m.t += h;
        const k = smooth(min(1, m.t / m.T));
        A.now = [
          m.a[0] + (m.b[0] - m.a[0]) * k,
          m.a[1] + (m.b[1] - m.a[1]) * k,
        ];
        if (m.over) {
          // to the other side: the joints swing over the top, the hand still down
          const [p, q] = m.over;
          const to = (i) => p[i] + (q[i] - p[i]) * k;
          this.setArm(to(0), to(1), to(3));
          set = true;
        }
        if (m.t >= m.T) A.move = null;
      }
      if (A && !A.own && !set) this.aimHand(...A.now);
      for (const L of this.legs) if (!L.own) this.aimFoot(L);
    }
    full() {
      // a lithium battery: a little under its name when empty, a little over when full
      return (
        this.volts *
        (1.05 -
          0.15 * min(1, (this.used * this.volts) / (3600 * this.battery.p.Wh)))
      );
    }
    /** a spot of the drawing, where it has got to: x, y */
    spot(b, x, y) {
      const { X, Y } = b.G,
        c = cos(b.a),
        s = sin(b.a);
      return [b.X + c * (x - X) - s * (y - Y), b.Y + s * (x - X) + c * (y - Y)];
    }
    handAt() {
      const A = this.arm,
        b = A.palm,
        [x, y] = A.at0,
        c = cos(b.a),
        s = sin(b.a);
      return [b.X + c * x - s * y, b.Y + s * x + c * y];
    }
    /** out of the front of a sensor: where, and which way */
    look(e) {
      const a = e.a + e.b.a,
        [x, y] = this.spot(e.b, e.x, e.y),
        l = e.w / 2 + 0.001;
      return [x + cos(a) * l, y + sin(a) * l, cos(a), sin(a)];
    }
    /** what programs call; env gives light and the colour of the floor */
    call(name, a, chip, env = {}) {
      const n = (v, lo, hi) => max(lo, min(hi, Number.isFinite(v) ? v : 0)),
        b = this.body,
        A = this.arm,
        nth = (l) => l[Math.round(a[0]) - 1];
      const range = (e, back) => {
        if (!e) return 4;
        const [x, y, dx, dy] = this.look(e),
          [d] = this.world.ray(x, y, dx, dy, 4, this.tree);
        chip.sleep(0.001);
        this.beam = { d, e, back, t: this.world.t };
        return +max(0, d + (d < 4 ? this.noise(0.001) : 0)).toFixed(3);
      };
      const paint = (e) => {
        if (!e) return 0;
        const [d, who, w, x, y] = this.below(e);
        if (d >= 0.5 || !who) return 0;
        return (
          (w?.src?.paint ?? who.paint) ||
          (who.still ? env.floor?.(x, y) : 0) ||
          0
        );
      };
      const wheel = this.motors.findLast((M) => M.R);
      switch (name) {
        case "wait":
          return chip.sleep(a[0]), 0;
        case "time":
          // since this program began, not since the page did
          return this.world.t - (chip.began ?? 0);
        case "lamp":
          return (this.lamp = a[0] ? 1 : 0);
        case "light":
          return env.light?.(b.X, b.Y) ?? 0;
        case "temperature":
          return (env.heat?.(b.X, b.Y) ?? 293.15) - 273.15;
        case "battery":
          return +this.V.toFixed(2);
        case "current":
          return +this.amps.toFixed(2);
        case "drive":
          this.motors.forEach((M) => (M.duty = n(a[0], -100, 100) / 100));
          return 0;
        case "motor": {
          const M = nth(this.motors);
          if (M) M.duty = n(a[1], -100, 100) / 100;
          return 0;
        }
        case "speed":
          // from the turning of a driven wheel on its axle, 1024 marks a turn
          return -this.tree.rel(wheel) * wheel.sg * wheel.R + this.noise(0.002);
        case "travelled": {
          const t = (2 * PI) / 1024,
            x = (wheel.of.a - wheel.of.parent.a) * wheel.sg;
          return -Math.round(x / t) * t * wheel.R;
        }
        case "distance":
          return range(this.ahead);
        case "distance_back":
          return range(this.behind, true);
        case "look":
          return range(nth(this.eyes));
        case "tilt":
          return -this.gyro.b.a / DEG + this.noise(0.03);
        case "tilt_rate":
          return -this.gyro.b.w / DEG + this.noise(0.1);
        case "bumped":
          return this.bumpers.some((q) => {
            const [x, y, dx, dy] = this.look(q);
            return this.world.touch.some((c) => {
              const s = c.A === q.b ? 1 : c.B === q.b ? -1 : 0;
              if (!s || c.fn < 0.5 || s * (c.nx * dx + c.ny * dy) < 0.7)
                return false;
              // on the plate itself, not somewhere else on that side of the robot
              const along = (c.x - x) * dx + (c.y - y) * dy,
                up = (c.y - y) * dx - (c.x - x) * dy;
              return abs(along) < q.w + 0.004 && abs(up) < q.h / 2 + 0.004;
            });
          });
        case "colour":
          return paint(this.seers[0]);
        case "colour_at":
          return paint(nth(this.seers));
        case "move_hand": {
          if (A.own) A.now = this.handLocal();
          const to = [n(a[0], -9, 9), n(a[1], -9, 9)],
            d = hypot(to[0] - A.now[0], to[1] - A.now[1]);
          A.own = false;
          A.move = { a: A.now, b: to, t: 0, T: max(0.15, d / 0.75) };
          if (A.d && A.now[0] >= 0 !== to[0] >= 0) {
            const p = this.bends(...A.now),
              q = this.bends(...to);
            A.move.over = [p, q];
            A.move.T = max(0.4, abs(q[0] - p[0]) / 1.3, abs(q[1] - p[1]) / 1.6);
          }
          const T = this.world.t + A.move.T + 1;
          chip.hold = () => {
            const [x, y] = this.handLocal();
            return (
              (!A.move && hypot(x - to[0], y - to[1]) < 0.012) ||
              this.world.t > T
            );
          };
          return 0;
        }
        case "hand_x":
          return this.handLocal()[0];
        case "hand_y":
          return this.handLocal()[1];
        case "grip":
          A.grip = n(a[0], 0, A.claw.j.p.F);
          chip.sleep(A.grip ? 0.35 : 0.25);
          return 0;
        case "magnet":
          A.on = !!a[0];
          chip.sleep(0.15);
          return 0;
        case "holding":
          return +this.held()[1].toFixed(1);
        case "weight": {
          // a force cell in the wrist
          const w = A.load / (this.world.g || 9.81) + this.noise(0.004);
          return w > 0.01 ? +w.toFixed(3) : 0;
        }
        case "iron": {
          const [d, who] = this.below(this.seers[0]);
          return d < 0.12 && !!who?.iron;
        }
        case "joint": {
          const S = nth(this.servos);
          if (!S) return 0;
          if (A?.links.includes(S.of)) {
            A.own = true;
            A.move = null;
          }
          for (const L of this.legs) if (L.S.includes(S)) L.own = true;
          S.goal = S.sg * a[1] * DEG;
          return 0;
        }
        case "angle": {
          const S = nth(this.servos);
          return S ? (S.sg * (S.of.a - S.of.parent.a)) / DEG : 0;
        }
        case "slide": {
          const R = nth(this.rails.filter((r) => r.act));
          if (R) R.goal = n(a[1], 0, R.j.p.way);
          return 0;
        }
        case "slid": {
          const R = nth(this.rails.filter((r) => r.act));
          return R ? this.tree.q[R.b.d] : 0;
        }
        case "foot": {
          const L = nth(this.legs);
          if (L) {
            L.own = false;
            [L.x, L.y] = [n(a[1], -5, 5), n(a[2], -5, 5)];
          }
          return 0;
        }
        case "foot_down": {
          const L = nth(this.legs);
          return this.world.touch.some(
            (c) => (c.A === L?.knee || c.B === L?.knee) && c.fn > 0.5
          );
        }
      }
      return 0;
    }
    /** what lies in front of a colour eye: how far, what, which of its shapes, and where */
    below(e) {
      if (!e) return [9, null];
      const [x, y, dx, dy] = this.look(e),
        [d, who, w] = this.world.ray(x, y, dx, dy, 0.5, this.tree);
      return [d, who, w, x + d * dx, y + d * dy];
    }
    /** the hand: in front of the arm's first joint, above the floor it was drawn on */
    handLocal() {
      const [x, y] = this.handAt(),
        b = this.body,
        c = cos(b.a),
        s = sin(b.a),
        dx = x - b.X,
        dy = y - b.Y;
      return [c * dx + s * dy - this.arm.x0, -s * dx + c * dy + this.high];
    }
    /** what this one can be told: [name, how many values]. Each needs its part */
    api() {
      const wheels = this.motors.some((M) => M.R),
        rails = this.rails.some((R) => R.act),
        A = this.arm;
      return [
        ["wait", 1],
        ["time", 0],
        ["battery", 0],
        ["current", 0],
        ["light", 0],
        ["temperature", 0],
        this.lamps.length && ["lamp", 1],
        this.motors.length && ["drive", 1],
        this.motors.length > 1 && ["motor", 2],
        wheels && ["speed", 0],
        wheels && ["travelled", 0],
        this.ahead && ["distance", 0],
        this.behind && ["distance_back", 0],
        this.eyes.length > 1 && ["look", 1],
        this.gyro && ["tilt", 0],
        this.gyro && ["tilt_rate", 0],
        this.bumpers.length && ["bumped", 0],
        this.seers.length && ["colour", 0],
        this.seers.length > 1 && ["colour_at", 1],
        this.seers.length && ["iron", 0],
        A?.links.length && ["move_hand", 2],
        A && ["hand_x", 0],
        A && ["hand_y", 0],
        A?.claw && ["grip", 1],
        this.magnet && ["magnet", 1],
        A && ["holding", 0],
        A && ["weight", 0],
        this.legs.length && ["foot", 3],
        this.legs.length && ["foot_down", 1],
        this.servos.length && ["joint", 2],
        this.servos.length && ["angle", 1],
        rails && ["slide", 2],
        rails && ["slid", 1],
      ].filter(Boolean);
    }
  }
  const closest = (w, x, y) => {
    if (w.r !== undefined) {
      const d = hypot(x - w.x, y - w.y) || 1e-9;
      return [
        w.x + ((x - w.x) / d) * w.r,
        w.y + ((y - w.y) / d) * w.r,
        max(0, d - w.r),
      ];
    }
    let best = [0, 0, Infinity];
    w.pts.forEach((p, i) => {
      const q = w.pts[(i + 1) % w.pts.length],
        ex = q[0] - p[0],
        ey = q[1] - p[1],
        t = max(
          0,
          min(1, ((x - p[0]) * ex + (y - p[1]) * ey) / (ex * ex + ey * ey))
        ),
        X = p[0] + t * ex,
        Y = p[1] + t * ey,
        d = hypot(x - X, y - Y);
      if (d < best[2]) best = [X, Y, d];
    });
    return best;
  };

  // ---------------------------------------------------------------- ready made ones
  /** lists of [type, x, y, props] with the floor at y = 0; nothing in them is special */
  const KITS = {
    rover({ arm = false, hand = "claw", code } = {}) {
      const L = 0.5,
        R = 0.09,
        H = 0.18,
        y = R + H / 2,
        out = [];
      out.push([
        "rbar",
        0,
        y,
        { w: L, h: H, deep: 0.24, wall: 0.003, mat: "Al", paint: "white" },
      ]);
      for (const s of [-1, 1]) {
        // the bumper stands a little further out than they do, or it would never meet a wall
        const x = s * (L / 2 - 0.95 * R);
        out.push(
          ["rwheel", x, R, { R, wide: 0.04, wall: 0.018, layer: "near" }],
          ["wheelmotor", x, R, { gear: 30 }]
        );
      }
      out.push(
        ["rbattery", -0.09, y - 0.03, { volts: 12, Wh: 100 }],
        ["brain", 0.02, y + 0.03, code ? { code } : {}],
        ["gyro", -0.12, y + 0.06, {}],
        ["eye", L / 2 - 0.012, y, {}],
        ["eye", 0.012 - L / 2, y, { deg: 180 }],
        ["coloureye", 0, R + 0.012, { deg: -90 }],
        ["bumper", L / 2 - 1e-4, y - 0.045, {}],
        ["rlamp", 0.17, y + 0.085, {}]
      );
      if (arm) out.push(...ARM(0.06, R + H, 0.32, 0.28, 30, hand, "far"));
      return out;
    },
    balancer({ code } = {}) {
      const L = 0.55,
        R = 0.1,
        y = R + 0.02 + L / 2;
      return [
        [
          "rbar",
          0,
          y - 0.03,
          {
            w: 0.165,
            h: L + 0.06,
            deep: 0.24,
            wall: 0.003,
            mat: "Al",
            paint: "white",
          },
        ],
        ["rwheel", 0, R, { R, wide: 0.08, wall: 0.018, layer: "near" }],
        ["wheelmotor", 0, R, { gear: 20, ohm: 0.6 }],
        ["rbattery", 0, y + 0.14, { volts: 12, Wh: 200 }],
        ["brain", 0, y, code ? { code } : {}],
        ["gyro", 0, y - 0.07, {}],
        ["eye", 0.075, y + 0.08, {}],
        ["eye", -0.075, y + 0.08, { deg: 180 }],
        // screwed to the bar, whose top is at y + L / 2
        ["rlamp", 0, y + L / 2 - 0.008, {}],
      ];
    },
    robarm({ hand = "claw", code } = {}) {
      return [
        [
          "rbar",
          0,
          0.2,
          {
            w: 0.2,
            h: 0.4,
            deep: 0.2,
            wall: 0.006,
            mat: "steel",
            paint: "white",
          },
        ],
        ["bolt", 0, 0.06, {}],
        ["rbattery", 0, 0.15, { volts: 24, Wh: 400 }],
        ["brain", 0, 0.26, code ? { code } : {}],
        ["rlamp", 0.05, 0.32, {}],
        ...ARM(0, 0.4, 0.55, 0.45, 120, hand, "near"),
      ];
    },
    strider: ({ code } = {}) => STRIDER(code),
    walker({ code } = {}) {
      const L = 0.6,
        l = 0.2,
        y = 0.03 + 1.6 * l + 0.022,
        out = [];
      const legs = (list) => {
        for (const i of list) {
          const x = (i % 2 ? -1 : 1) * L * 0.38,
            hy = y - 0.03,
            layer = i < 2 ? "near" : "far",
            [p, q] = Robot.two(0, -1.6 * l, l, l, -1),
            k = [x + l * cos(p), hy + l * sin(p)],
            bar = (a, X, Y, len, h) => [
              "rbar",
              X + (cos(a) * len) / 2,
              Y + (sin(a) * len) / 2,
              {
                w: len + h,
                h,
                deep: 0.03,
                mat: "Al",
                wall: 0.004,
                deg: +(a / DEG).toFixed(4),
                layer,
                paint: "orange",
              },
            ];
          const f = [k[0] + l * cos(q), k[1] + l * sin(q)];
          out.push(
            bar(p, x, hy, l, 0.046),
            bar(q, k[0], k[1], l - 0.01, 0.032),
            ["rwheel", f[0], f[1], { R: 0.022, wide: 0.03, wall: 0, layer }],
            ["weld", f[0] - 0.012 * cos(q), f[1] - 0.012 * sin(q), { layer }],
            ["hingemotor", x, hy, { top: 30, rate: 9, layer }],
            ["hingemotor", k[0], k[1], { top: 30, rate: 9, layer }]
          );
        }
      };
      out.push([
        "rbar",
        0,
        y,
        { w: L, h: 0.13, deep: 0.2, wall: 0.003, mat: "Al", paint: "white" },
      ]);
      legs([0, 1, 2, 3]);
      out.push(
        ["rbattery", -0.12, y, { volts: 24, Wh: 200 }],
        ["brain", 0.05, y, code ? { code } : {}],
        ["gyro", 0.15, y, {}],
        ["eye", L / 2 - 0.012, y + 0.02, {}]
      );
      return out;
    },
  };
  /**
   * One leg of Theo Jansen's walking machines, from the angle of the crank at (0, 0): his thirteen
   * lengths, and the corners where the circles about two known corners meet
   */
  const LEG = {
    a: 38,
    b: 41.5,
    c: 39.3,
    d: 40.1,
    e: 55.8,
    f: 39.4,
    g: 36.7,
    h: 65.7,
    i: 49,
    j: 50,
    k: 61.9,
    l: 7.8,
    m: 15,
  };
  function leg(turned, way, s) {
    const N = Object.fromEntries(
        Object.entries(LEG).map(([k, v]) => [k, v * s])
      ),
      corner = (p, P, q, Q, side) => {
        const dx = q[0] - p[0],
          dy = q[1] - p[1],
          D = hypot(dx, dy),
          u = (P * P - Q * Q + D * D) / (2 * D),
          v = sqrt(P * P - u * u) * side;
        return [p[0] + (u * dx - v * dy) / D, p[1] + (u * dy + v * dx) / D];
      };
    const A = [N.m * cos(turned), N.m * sin(turned)],
      B = [way * N.a, -N.l],
      J = corner(A, N.j, B, N.b, way),
      K = corner(A, N.k, B, N.c, -way),
      D = corner(B, N.d, J, N.e, -way),
      F = corner(D, N.f, K, N.g, way),
      G = corner(K, N.i, F, N.h, -way);
    return { A, B, J, K, D, F, G };
  }
  /** a walking machine: four such legs on one crank, two and two half a turn apart */
  function STRIDER(code) {
    const s = 0.004,
      thick = 0.016,
      t0 = PI / 2,
      A = [LEG.m * s * cos(t0), LEG.m * s * sin(t0)],
      out = [],
      joints = [["wheelmotor", 0, 0, { gear: 60 }]];
    const bar = (p, q, layer, more) =>
      out.push([
        "rbar",
        (p[0] + q[0]) / 2,
        (p[1] + q[1]) / 2,
        {
          w: hypot(q[0] - p[0], q[1] - p[1]) + thick,
          h: thick,
          deep: 0.01,
          wall: 0,
          deg: Math.atan2(q[1] - p[1], q[0] - p[0]) / DEG,
          layer,
          ...more,
        },
      ]);
    /** a stiff triangle: its long side, and a bar from the third corner welded to it */
    const triangle = (P, U, V, layer) => {
      const x = V[0] - U[0],
        y = V[1] - U[1],
        k = max(
          0.3,
          min(0.6, ((P[0] - U[0]) * x + (P[1] - U[1]) * y) / (x * x + y * y))
        ),
        T = [U[0] + k * x, U[1] + k * y];
      bar(U, V, layer, { paint: "orange" });
      bar(P, T, layer, { paint: "orange" });
      joints.push(["weld", ...T, { layer }]);
    };
    out.push([
      "rbar",
      0,
      0,
      { w: 92 * s, h: 26 * s, deep: 0.12, wall: 0.003, paint: "white" },
    ]);
    bar([-A[0], -A[1]], A, "middle", { mat: "steel", deep: 0.012 });
    let low = 0;
    for (const [layer, half] of [
      ["far", PI],
      ["near", 0],
    ]) {
      for (const way of [-1, 1]) {
        const q = leg(t0 + half, way, s);
        bar(q.A, q.J, layer);
        bar(q.A, q.K, layer);
        bar(q.B, q.K, layer);
        bar(q.D, q.F, layer);
        triangle(q.B, q.D, q.J, layer);
        triangle(q.G, q.F, q.K, layer);
        const R = 0.8 * thick;
        out.push(["rwheel", ...q.G, { R, wide: 0.03, wall: 0, layer }]);
        joints.push(["weld", ...q.G, { layer }]);
        for (const n of ["J", "K", "D", "F", "B"])
          joints.push(["hinge", ...q[n], { layer }]);
        low = min(low, q.G[1] - R);
      }
      const e = half ? -1 : 1;
      joints.push(["hinge", e * A[0], e * A[1], { layer }]);
    }
    out.push(
      ...joints,
      ["rbattery", -26 * s, 0, { volts: 12, Wh: 60 }],
      ["brain", 26 * s, 0, code ? { code } : {}],
      ["eye", 45 * s, 0.02, {}],
      ["eye", -45 * s, 0.02, { deg: 180 }]
    );
    return out.map(([type, x, y, p]) => [type, x, y - low, p]);
  }
  /** shoulder, elbow, wrist and a hand, stretched forwards with the elbow up */
  function ARM(x, y, l1, l2, top, hand, layer) {
    const k = l1 / 0.55,
      w = 0.065 * sqrt(k),
      lp = 0.07,
      out = [];
    const reach = 0.62 * (l1 + l2),
      drop = 0.1 * k,
      [p, q] = Robot.two(reach, -drop, l1, l2, 1),
      E = [x + l1 * cos(p), y + l1 * sin(p)],
      W = [E[0] + l2 * cos(q), E[1] + l2 * sin(q)];
    const bar = (a, X, Y, len, h) => [
      "rbar",
      X + (cos(a) * len) / 2,
      Y + (sin(a) * len) / 2,
      {
        w: len + h,
        h,
        deep: 0.07 * sqrt(k),
        wall: 0.004,
        mat: "Al",
        deg: +(a / DEG).toFixed(4),
        layer,
        paint: "orange",
      },
    ];
    out.push(bar(p, x, y, l1, w), bar(q, E[0], E[1], l2, 0.8 * w));
    // the palm hangs from the wrist
    const claw = hand !== "magnet",
      py = W[1] - lp / 2;
    out.push([
      "rbar",
      W[0],
      py,
      {
        w: claw ? 0.13 : 0.06,
        h: lp,
        deep: 0.05,
        wall: 0.004,
        mat: "Al",
        layer,
      },
    ]);
    out.push(
      ["hingemotor", x, y, { top, rate: 4 }],
      ["hingemotor", E[0], E[1], { top: 0.65 * top, rate: 5 }],
      ["hingemotor", W[0], W[1], { top: 0.25 * top, rate: 8 }]
    );
    if (claw) {
      const lf = 0.1;
      for (const s of [-1, 1])
        out.push(
          [
            "rbar",
            W[0] + s * 0.058,
            W[1] - lp - lf / 2 + 0.014,
            { w: 0.012, h: lf, deep: 0.04, wall: 0, mat: "rubber", layer },
          ],
          [
            "slidemotor",
            W[0] + s * 0.058,
            W[1] - lp + 0.007,
            { deg: s > 0 ? 180 : 0, way: 0.05, F: 150 },
          ]
        );
      out.push(["coloureye", W[0], W[1] - lp + 0.01, { deg: -90 }]);
    } else
      out.push(
        ["rmagnet", W[0], W[1] - lp, { deg: -90, F: 180 }],
        ["coloureye", W[0] + 0.02, W[1] - 0.03, { deg: -90 }]
      );
    return out;
  }
  return {
    Tree,
    World,
    Robot,
    KITS,
    JOINTS,
    DEVICES,
    piece,
    gather,
    covers,
    closest,
    fixed,
    loose,
    box,
    disc,
    meet,
  };
})();
if (typeof module !== "undefined") module.exports = RobotCore;
