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
      for (const b of this.bodies) {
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
          for (let k = 0; k < this.n; k++) {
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
      const { n, M, f, v } = this;
      if (!n) return;
      M.fill(0);
      f.fill(0);
      for (const b of this.bodies) {
        if (b.joint === "fixed") continue;
        const { Jx, Jy, Jw, m, I, F } = b,
          fx = F[0] - m * b.ax,
          fy = F[1] - m * (g + b.ay);
        for (let i = 0; i < n; i++) {
          const x = m * Jx[i],
            y = m * Jy[i],
            w = I * Jw[i];
          f[i] += Jx[i] * fx + Jy[i] * fy + Jw[i] * F[2];
          if (x || y || w)
            for (let j = 0; j <= i; j++)
              M[i * n + j] += x * Jx[j] + y * Jy[j] + w * Jw[j];
        }
      }
      for (const a of this.act) this.drive(a, h);
      // M = L Lᵀ
      const L = this.L;
      for (let i = 0; i < n; i++)
        for (let j = 0; j <= i; j++) {
          let s = M[i * n + j];
          for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
          L[i * n + j] = i === j ? sqrt(s) : s / L[j * n + j];
        }
      this.solve(f);
      for (let i = 0; i < n; i++) v[i] += h * f[i];
    }
    solve(b) {
      const { n, L } = this;
      for (let i = 0; i < n; i++) {
        let s = b[i];
        for (let k = 0; k < i; k++) s -= L[i * n + k] * b[k];
        b[i] = s / L[i * n + i];
      }
      for (let i = n - 1; i >= 0; i--) {
        let s = b[i];
        for (let k = i + 1; k < n; k++) s -= L[k * n + i] * b[k];
        b[i] = s / L[i * n + i];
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

  // ---------------------------------------------------------------- the world
  class World {
    constructor() {
      this.g = 9.81;
      this.trees = [];
      this.still = [];
      this.was = new Map();
      this.touch = [];
      this.t = 0;
      this.rounds = 40;
    }
    /** one row of the contact equations: along (nx, ny) at (x, y), or a twist */
    row(A, B, x, y, nx, ny, twist) {
      const R = { A: null, B: null, k: 0, l: 0 };
      const side = (b, s) => {
        if (b.still || !b.tree.n) return null;
        const T = b.tree,
          J = new Float64Array(T.n),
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
    finish(R, parts) {
      R.p = parts.map(([T, J]) => {
        const W = J.slice();
        T.solve(W);
        for (let i = 0; i < T.n; i++) R.k += J[i] * W[i];
        return { v: T.v, J, W, n: T.n };
      });
      return R;
    }
    step(h) {
      const all = [];
      for (const T of this.trees) {
        T.place();
        for (const b of T.bodies) all.push(b);
      }
      // speeds before, for bounces
      const speed = (b, x, y, nx, ny) =>
        b.still || b.joint === "fixed"
          ? 0
          : (b.vx - b.w * (y - b.Y)) * nx + (b.vy + b.w * (x - b.X)) * ny;
      const found = [];
      const pair = (A, B) => {
        const d = hypot(A.X - B.X, A.Y - B.Y);
        if (d > A.reach + B.reach + 0.02) return;
        const fast =
          0.004 +
          h *
            (abs(A.vx ?? 0) + abs(A.vy ?? 0) + abs(B.vx ?? 0) + abs(B.vy ?? 0));
        A.world.forEach((a, i) =>
          B.world.forEach((b, j) =>
            meet(a, b, fast, (x, y, nx, ny, gap, name) =>
              found.push([
                A,
                B,
                x,
                y,
                nx,
                ny,
                gap,
                `${A.id},${B.id},${i},${j},${name}`,
              ])
            )
          )
        );
      };
      for (let i = 0; i < all.length; i++) {
        const A = all[i];
        if (A.ghost) continue;
        for (const S of this.still) if (A.joint !== "fixed") pair(A, S);
        for (let j = i + 1; j < all.length; j++) {
          const B = all[j];
          if (B.ghost) continue;
          if (A.tree === B.tree) {
            // neighbours are joined by their joint; legs pass beside each other
            if (A.layer !== undefined || B.layer !== undefined) continue;
            if (A.parent === B || B.parent === A || A.parent === B.parent)
              continue;
            if (A.parent?.parent === B || B.parent?.parent === A) continue;
          }
          pair(A, B);
        }
      }
      for (const T of this.trees) T.free(h, this.g);
      const rows = [];
      this.touch.length = 0;
      const next = new Map();
      for (const [A, B, x, y, nx, ny, gap, key] of found) {
        const mu = sqrt(A.mu * B.mu),
          v0 = speed(B, x, y, nx, ny) - speed(A, x, y, nx, ny),
          N = this.row(A, B, x, y, nx, ny),
          F = this.row(A, B, x, y, -ny, nx);
        if (!N.k) continue;
        // apart: it may close the gap and no more. Overlapping: eased out, slowly
        N.want = gap > 0 ? -gap / h : min(0.2, (max(0, -gap - 1e-4) * 0.1) / h);
        const e = min(A.e, B.e);
        if (v0 < -0.2 && v0 * h < -gap) N.want = max(N.want, -e * v0);
        F.mu = mu;
        F.N = N;
        const old = this.was.get(key);
        N.l = old?.[0] ?? 0;
        F.l = old?.[1] ?? 0;
        const c = { A, B, x, y, nx, ny, N, F };
        rows.push(N, F);
        // a tyre flattens a little: its push stands in front of the axle by crr·R
        const roll = max(A.roll ?? 0, B.roll ?? 0);
        if (roll) {
          const R = this.row(A, B, x, y, 0, 0, true);
          R.mu = roll;
          R.N = N;
          R.l = old?.[2] ?? 0;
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
            R.want = gap > 0 ? -gap / h : min(1, (-gap * 0.1) / h);
            rows.push(R);
          }
      for (const R of rows)
        if (R.l)
          for (const s of R.p)
            for (let i = 0; i < s.n; i++) s.v[i] += s.W[i] * R.l;
      // every push depends on the others: go round until they agree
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
      for (const c of this.touch) {
        next.set(c.key, [c.N.l, c.F.l, c.R?.l]);
        c.fn = c.N.l / h;
        c.ft = c.F.l / h;
      }
      this.was = next;
      for (const T of this.trees)
        for (let i = 0; i < T.n; i++) T.q[i] += h * T.v[i];
      this.t += h;
    }
    /** how far a ray gets, and what it meets */
    ray(x, y, dx, dy, far, not) {
      let best = far,
        who = null;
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
            if (t > 0 && t < best) [best, who] = [t, b];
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
                [best, who] = [t, b];
            });
      };
      for (const s of this.still) test(s);
      for (const T of this.trees)
        if (T !== not) for (const b of T.bodies) test(b);
      return [best, who];
    }
  }

  // ---------------------------------------------------------------- the robots
  const rodI = (m, l, w) => (m * (l * l + w * w)) / 12;
  const smooth = (t) => t * t * t * (10 - 15 * t + 6 * t * t);
  /** a loose thing: a box or a ball */
  function loose({ w, h, r, m, mu = 0.5, e = 0.1, x, y, a = 0, ...more }) {
    const T = new Tree("loose");
    T.add({
      joint: "free",
      m,
      I: r ? 0.4 * m * r * r : rodI(m, w, h),
      shapes: [r ? disc(r) : box(w, h)],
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

  const PROPS = {
    rover: { m: 4, L: 0.5, R: 0.09, volts: 12, gear: 30, arm: 0, noise: 1 },
    balancer: { m: 5, L: 0.55, R: 0.1, volts: 12, gear: 20, noise: 1 },
    arm: { l1: 0.55, l2: 0.45, torque: 120, volts: 24, noise: 1 },
    walker: { m: 6, L: 0.6, leg: 0.2, torque: 30, volts: 24, noise: 1 },
  };
  class Robot {
    constructor(kind, props, x, floor, world, hand = "claw") {
      this.kind = kind;
      this.p = { ...PROPS[kind], ...props };
      this.world = world;
      this.handKind = hand;
      this.x0 = x;
      this.floor = floor;
      const T = (this.tree = new Tree(kind));
      T.robot = this;
      this.motors = [];
      this.servos = [];
      this.legs = [];
      this.lamp = 0;
      this.power = 0;
      this.used = 0;
      this.heat = 0;
      this.amps = 0;
      this.travel = 0;
      const p = this.p;
      if (kind === "rover") {
        const H = 0.36 * p.L,
          b = (this.body = T.add({
            joint: "free",
            m: p.m,
            I: rodI(p.m, p.L, H),
            shapes: [box(p.L, H)],
            mu: 0.4,
          }));
        for (const s of [-1, 1])
          this.wheel(b, [s * (p.L / 2 - 0.9 * p.R), -H / 2], 0.05 * p.m);
        this.high = H / 2 + p.R;
        if (p.arm) this.addArm(b, [0.12 * p.L, H / 2 + 0.02], 0.32, 0.28, 30);
      } else if (kind === "balancer") {
        const W = 0.3 * p.L,
          b = (this.body = T.add({
            joint: "free",
            m: p.m,
            I: rodI(p.m, W, p.L),
            shapes: [box(W, p.L)],
            mu: 0.4,
          }));
        this.wheel(b, [0, -p.L / 2 - 0.02], 0.12 * p.m);
        this.high = p.L / 2 + 0.02 + p.R;
      } else if (kind === "arm") {
        const b = (this.body = T.add({
          joint: "fixed",
          home: [x, floor + 0.2],
          m: 20,
          I: 1,
          shapes: [box(0.22, 0.4)],
        }));
        this.high = 0.2;
        this.addArm(b, [0, 0.2], p.l1, p.l2, p.torque);
      } else {
        const b = (this.body = T.add({
          joint: "free",
          m: p.m,
          I: rodI(p.m, p.L, 0.13),
          shapes: [box(p.L, 0.13)],
          mu: 0.4,
        }));
        const l = p.leg;
        for (let i = 0; i < 4; i++) {
          // 1 and 3 at the front, 2 and 4 at the back; 3 and 4 are on the far side
          const at = [(i % 2 ? -1 : 1) * p.L * 0.38, -0.03],
            layer = i < 2 ? 1 : 0;
          const hip = T.add({
            joint: "turn",
            parent: b,
            at,
            c: [l / 2, 0],
            m: 0.45,
            I: rodI(0.45, l, 0.04),
            shapes: [box(l, 0.04)],
            layer,
            ghost: true,
            a0: 0,
          });
          const knee = T.add({
            joint: "turn",
            parent: hip,
            at: [l / 2, 0],
            c: [l * 0.45, 0],
            m: 0.25,
            I: rodI(0.25, l, 0.03),
            shapes: [disc(0.022, l * 0.55, 0)],
            mu: 1,
            layer,
          });
          this.servo(hip, p.torque, 9);
          this.servo(knee, p.torque, 9);
          this.legs.push({ hip, knee, at, x: 0, y: -1.6 * l, down: false });
        }
        this.high = 0.03 + 1.6 * l + 0.022;
      }
      T.ready();
      const q = T.q;
      if (this.body.d === 0) q.set([x, floor + this.high, 0]);
      if (this.arm) {
        const A = this.arm;
        A.now = kind === "arm" ? [0.35, 0.45] : [0.3, 0.42];
        this.aimHand(...A.now);
      }
      for (const L of this.legs) this.aimFoot(L);
      for (const s of this.servos) {
        // links are drawn from the start where their motors hold them
        s.rel = s.goal;
        q[s.of.d] = s.goal + this.angOf(s.of.parent);
        s.of.a = q[s.of.d];
      }
      if (this.arm?.slide) q[this.arm.slide.d] = 0.055;
      T.place();
      this.seed = 1;
    }
    angOf(b) {
      return b.joint === "slide" ? b.parent.a : b.a;
    }
    wheel(b, at, m) {
      const { R, volts, gear } = this.p,
        w = this.tree.add({
          joint: "turn",
          parent: b,
          at,
          m,
          I: 0.7 * m * R * R,
          shapes: [disc(R)],
          mu: 1,
          roll: 0.012 * R,
          wheel: true,
        });
      // a geared direct-current motor: constant K, winding r; its rotor turns `gear` times as fast
      const M = {
        of: w,
        K: 0.02,
        r: 1.2,
        n: gear,
        V: volts,
        duty: 0,
        T: 0,
        D: 0,
        J: 2e-6 * gear * gear,
        brush: 0.004,
      };
      this.tree.act.push(M);
      this.motors.push(M);
      return w;
    }
    servo(of, top, rate, soft = 1) {
      const S = {
        of,
        top,
        rate,
        goal: 0,
        T: 0,
        D: 0,
        J: 0.002,
        kp: top * 14 * soft,
        kd: top * 0.55 * soft,
      };
      this.tree.act.push(S);
      this.servos.push(S);
      return S;
    }
    addArm(base, at, l1, l2, top) {
      const T = this.tree,
        k = l1 / 0.55,
        w = 0.055 * sqrt(k),
        m1 = 3 * k * k,
        m2 = 1.8 * k * k,
        link = (parent, at, l, m, w) =>
          T.add({
            joint: "turn",
            parent,
            at,
            c: [l / 2, 0],
            m,
            I: rodI(m, l, w),
            shapes: [box(l, w)],
            mu: 0.4,
          });
      const a = link(base, at, l1, m1, w),
        b = link(a, [l1 / 2, 0], l2, m2, 0.85 * w),
        lp = 0.07,
        c = T.add({
          joint: "turn",
          parent: b,
          at: [l2 / 2, 0],
          c: [lp / 2, 0],
          m: 0.5,
          I: 0.002,
          shapes: [this.handKind === "magnet" ? box(lp, 0.1) : box(lp, 0.13)],
          mu: 0.5,
          palm: true,
        });
      const A = (this.arm = {
        base,
        at,
        l1,
        l2,
        lp,
        links: [a, b, c],
        grip: 0,
        on: false,
      });
      this.servo(a, top, 4);
      this.servo(b, 0.65 * top, 5);
      this.servo(c, 0.25 * top, 8);
      if (this.handKind === "claw") {
        A.lf = 0.085;
        for (const side of [1, -1])
          A[side > 0 ? "slide" : "other"] = T.add({
            joint: "slide",
            parent: c,
            way: [0, 1],
            side,
            with: side < 0 ? A.slide : null,
            at: [lp / 2, 0],
            c: [A.lf / 2, side * 0.006],
            m: 0.12,
            I: 1e-4,
            shapes: [box(A.lf, 0.012)],
            mu: 1.1,
            stop: side > 0 ? [0.002, 0.058] : undefined,
            finger: true,
          });
        A.push = { of: A.slide, T: 30, D: 160, J: 0.2 };
        T.act.push(A.push);
      }
      A.tip = lp + (this.handKind === "claw" ? A.lf * 0.55 : 0);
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
    /** hand at (x, y): forward of the body's middle, above the floor it stands on, pointing down */
    aimHand(x, y) {
      const [p, q, can, down] = this.bends(x, y);
      this.setArm(p, q, down);
      return can;
    }
    /** directions of upper arm and forearm, the elbow always up */
    bends(x, y) {
      const A = this.arm,
        sx = A.at[0],
        sy = this.high + A.at[1];
      const dy = y + A.tip - sy,
        way = Robot.two(x - sx, dy, A.l1, A.l2, x >= sx ? 1 : -1);
      // behind and below the shoulder: angles go on past half a turn
      if (x < sx && dy < 0) {
        way[0] += 2 * PI;
        way[1] += 2 * PI;
      }
      // the hand turns over with the arm, not back through it
      way[3] = x >= sx ? -PI / 2 : 1.5 * PI;
      return way;
    }
    setArm(p, q, hand) {
      const S = this.servos,
        th = this.body.joint === "fixed" ? 0 : this.body.a;
      S[0].goal = p;
      S[1].goal = q - p;
      S[2].goal = hand - th - q;
    }
    aimFoot(L) {
      const l = this.p.leg,
        [p, q] = Robot.two(L.x, L.y, l, l, L.at[0] > 0 ? -1 : -1);
      const s = this.servos,
        i = s.findIndex((S) => S.of === L.hip);
      s[i].goal = p;
      s[i + 1].goal = q - p;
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
      if (A.slide) {
        const got = new Map();
        for (const c of this.world.touch)
          for (const [f, o] of [
            [c.A, c.B],
            [c.B, c.A],
          ])
            if (f.tree === this.tree && f.finger && o.tree?.kind === "loose") {
              const g = got.get(o) ?? [0, 0];
              g[f.side > 0 ? 0 : 1] += c.fn;
              got.set(o, g);
            }
        for (const [o, g] of got) if (min(...g) > F) [who, F] = [o, min(...g)];
      } else if (A.pull) [who, F] = [A.pull.b, A.pull.F];
      return [who, F];
    }
    /** motors, magnet and battery, just before a step of h */
    act(h) {
      const p = this.p,
        T = this.tree;
      let amps = 2 / p.volts + (this.lamp ? 4 / p.volts : 0),
        heat = 0;
      const V = (this.V = max(0, this.full() - 0.06 * this.amps));
      for (const M of this.motors) {
        const s = T.rel(M),
          n = M.n,
          e = M.K * n * s;
        // V = K n ω + r i; torque K n i. The winding's own delay, under a millisecond, is left out
        M.T = -(M.K * n * M.duty * V) / M.r; // forwards rolls clockwise
        M.D = (M.K * n) ** 2 / M.r + M.brush;
        M.i = (-M.duty * V - e) / M.r;
        amps += max(0, -M.duty * M.i);
        heat += M.r * M.i ** 2;
      }
      for (const S of this.servos) {
        const b = S.of,
          x = T.q[b.d] - this.angOf(b.parent),
          s = T.rel(S);
        // the point it is asked for moves no faster than the motor can turn
        const go = S.goal - S.rel;
        S.rel += max(-S.rate * h, min(S.rate * h, go));
        const D = S.kd + h * S.kp;
        let t = S.kp * (S.rel - x) - D * s;
        // the most it can give falls with speed, as in any electric motor
        const most = S.top * max(0, 1 - max(0, s * sign(t)) / (2.2 * S.rate));
        if (abs(t) > most) {
          S.T = sign(t) * most;
          S.D = 0.02;
          t = S.T;
          S.full = true;
        } else {
          S.T = S.kp * (S.rel - x);
          S.D = D;
          S.full = false;
        }
        S.t = t;
        // 12 A at its greatest torque; what does not lift or speed up is heat
        const i = (12 * abs(t)) / S.top,
          loss = (0.3 * i * i * S.top) / 60;
        amps += max(0, t * s + loss) / p.volts;
        heat += loss;
      }
      const A = this.arm;
      if (A) this.hand(A, h);
      this.amps += (amps - this.amps) * min(1, h / 0.005);
      this.used += amps * h;
      this.heat += heat * h;
      if (this.body.joint !== "fixed") this.travel += this.body.vx * h;
    }
    hand(A, h) {
      if (A.push) {
        A.push.T = A.grip ? -2 * A.grip : 40;
        return;
      }
      A.pull = null;
      const c = A.links[2];
      if (!A.on) return;
      // F = B²A/2µ₀ across the closed gap, falling with the square of what is left of it
      let best = null;
      const X = c.X + cos(c.a) * (A.lp / 2),
        Y = c.Y + sin(c.a) * (A.lp / 2);
      for (const T of this.world.trees)
        for (const b of T.bodies)
          if (b.iron)
            for (const w of b.world) {
              const [px, py, d] = closest(w, X, Y);
              if (d < 0.08 && (!best || d < best.d)) best = { b, px, py, d };
            }
      if (!best) return;
      const F =
          min(best.b.iron, 1) *
          180 *
          (0.006 / (0.006 + max(0, best.d - 0.002))) ** 2,
        b = best.b,
        ux = X - best.px,
        uy = Y - best.py,
        L = hypot(ux, uy),
        [nx, ny] = L > 1e-4 ? [ux / L, uy / L] : [-cos(c.a), -sin(c.a)];
      const give = (q, x, y, s) => {
        q.F[0] += s * F * nx;
        q.F[1] += s * F * ny;
        q.F[2] += s * F * ((x - q.X) * ny - (y - q.Y) * nx);
      };
      give(b, best.px, best.py, 1);
      give(c, X, Y, -1);
      A.pull = { b, F, d: best.d, x: X, y: Y };
    }
    /** the hand along its way, once a millisecond: a straight line, eased at both ends */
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
      for (const L of this.legs) this.aimFoot(L);
    }
    full() {
      // a lithium battery: a little under its name when empty, a little over when full
      return this.p.volts * (1.05 - 0.15 * min(1, this.used / (3600 * 4)));
    }
    handAt() {
      const c = this.arm.links[2],
        l = this.arm.tip - this.arm.lp / 2;
      return [c.X + cos(c.a) * l, c.Y + sin(c.a) * l];
    }
    /** the way it faces, for the range finder: out of its front, level with the body */
    eye(back) {
      const b = this.body,
        w = (this.kind === "balancer" ? 0.15 : 0.5) * this.p.L + 0.004,
        s = back ? -1 : 1;
      const y =
        this.kind === "walker"
          ? 0
          : -0.1 * this.p.L * (this.kind === "rover" ? 1 : 0);
      return [
        b.X + s * w * cos(b.a) - y * sin(b.a),
        b.Y + s * w * sin(b.a) + y * cos(b.a),
        s * cos(b.a),
        s * sin(b.a),
      ];
    }
    /** what programs call; env gives light and the colour of the floor */
    call(name, a, chip, env = {}) {
      const n = (v, lo, hi) => max(lo, min(hi, Number.isFinite(v) ? v : 0)),
        b = this.body,
        A = this.arm;
      switch (name) {
        case "wait":
          return chip.sleep(a[0]), 0;
        case "time":
          return this.world.t;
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
        case "speed": {
          // from the turning of the front wheel, 1024 marks a turn
          const M = this.motors.at(-1);
          return -M.of.w * this.p.R + this.noise(0.002);
        }
        case "travelled": {
          const M = this.motors.at(-1),
            t = (2 * PI) / 1024;
          return -Math.round(M.of.a / t) * t * this.p.R;
        }
        case "distance":
        case "distance_back": {
          const [x, y, dx, dy] = this.eye(name !== "distance"),
            [d] = this.world.ray(x, y, dx, dy, 4, this.tree);
          chip.sleep(0.001);
          this.beam = { d, back: name !== "distance", t: this.world.t };
          return +max(0, d + (d < 4 ? this.noise(0.001) : 0)).toFixed(3);
        }
        case "tilt":
          return -b.a / DEG + this.noise(0.03);
        case "tilt_rate":
          return -b.w / DEG + this.noise(0.1);
        case "bumped":
          return this.world.touch.some(
            (c) =>
              (c.A === b &&
                c.nx * cos(b.a) + c.ny * sin(b.a) > 0.7 &&
                c.fn > 0.5) ||
              (c.B === b &&
                c.nx * cos(b.a) + c.ny * sin(b.a) < -0.7 &&
                c.fn > 0.5)
          );
        case "colour": {
          if (this.kind === "arm") {
            const [d, who] = this.below();
            return d < 0.5 ? (who?.paint ?? 0) : 0;
          }
          return env.floor?.(b.X) ?? 0;
        }
        case "move_hand": {
          const to = [n(a[0], -3, 3), n(a[1], -1, 3)],
            d = hypot(to[0] - A.now[0], to[1] - A.now[1]);
          A.own = undefined;
          A.move = { a: A.now, b: to, t: 0, T: max(0.15, d / 0.75) };
          if (A.now[0] >= A.at[0] !== to[0] >= A.at[0]) {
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
          A.grip = n(a[0], 0, 150);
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
          const [w] = this.held();
          return w ? +(w.m + this.noise(0.004)).toFixed(3) : 0;
        }
        case "iron": {
          const [d, who] = this.below();
          return d < 0.12 && !!who?.iron;
        }
        case "joint": {
          const S = this.servos[Math.round(a[0]) - 1];
          if (!S) return 0;
          if (A) A.own = true;
          S.goal = a[1] * DEG;
          return 0;
        }
        case "angle": {
          const S = this.servos[Math.round(a[0]) - 1];
          return S ? (S.of.a - S.of.parent.a) / DEG : 0;
        }
        case "foot": {
          const L = this.legs[Math.round(a[0]) - 1];
          if (L) [L.x, L.y] = [n(a[1], -0.5, 0.5), n(a[2], -0.5, 0)];
          return 0;
        }
        case "foot_down": {
          const L = this.legs[Math.round(a[0]) - 1];
          return this.world.touch.some(
            (c) => (c.A === L?.knee || c.B === L?.knee) && c.fn > 0.5
          );
        }
      }
      return 0;
    }
    /** what lies in front of the palm */
    below() {
      const c = this.arm.links[2],
        l = this.arm.lp / 2 + 0.001;
      return this.world.ray(
        c.X + cos(c.a) * l,
        c.Y + sin(c.a) * l,
        cos(c.a),
        sin(c.a),
        0.5,
        this.tree
      );
    }
    /** the hand from the robot's own middle and floor */
    handLocal() {
      const [x, y] = this.handAt(),
        b = this.body,
        c = cos(b.a),
        s = sin(b.a),
        dx = x - b.X,
        dy = y - b.Y;
      return [c * dx + s * dy, -s * dx + c * dy + this.high];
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
  /** what each robot can be told: [name, how many values] */
  const every = [
    ["wait", 1],
    ["time", 0],
    ["lamp", 1],
    ["light", 0],
    ["temperature", 0],
    ["battery", 0],
    ["current", 0],
  ];
  const sees = [
    ["distance", 0],
    ["distance_back", 0],
    ["tilt", 0],
    ["tilt_rate", 0],
    ["bumped", 0],
    ["colour", 0],
  ];
  const wheels = [
    ["drive", 1],
    ["speed", 0],
    ["travelled", 0],
  ];
  const hands = (hand) => [
    ["move_hand", 2],
    ["hand_x", 0],
    ["hand_y", 0],
    ...(hand === "magnet" ? [["magnet", 1]] : [["grip", 1]]),
    ["holding", 0],
    ["weight", 0],
    ["iron", 0],
    ["joint", 2],
    ["angle", 1],
  ];
  const API = (kind, props = {}, hand = "claw") =>
    kind === "rover"
      ? [...every, ...wheels, ...sees, ...(props.arm ? hands(hand) : [])]
      : kind === "balancer"
        ? [...every, ...wheels, ...sees]
        : kind === "arm"
          ? [...every, ["colour", 0], ...hands(hand)]
          : [
              ...every,
              ...sees,
              ["foot", 3],
              ["foot_down", 1],
              ["joint", 2],
              ["angle", 1],
            ];
  return { Tree, World, Robot, API, PROPS, fixed, loose, box, disc, meet };
})();
if (typeof module !== "undefined") module.exports = RobotCore;
