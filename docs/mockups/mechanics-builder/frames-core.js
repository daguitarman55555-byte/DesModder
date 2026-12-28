/*
 * Bars, beams, ropes and joints that may close loops: linkages, trusses, strings,
 * soft bodies. One method for all of them.
 *
 * The coordinates are the places of the joints. A straight bar's kinetic energy is
 * exact in them: T = m/6 (|v_a|² + v_a·v_b + |v_b|²). Every bar stretches as its
 * material does, so no bar is a special case and too many bars do no harm.
 *
 * One step finds the places at its end from Newton's law at its middle, with the force
 * of a bar taken as N = k((l₀+l₁)/2 − L) along r₀+r₁ (Simo, Tarnow; Gonzalez). Its work
 * is then exactly the energy the bar stores, whatever the step: energy and turning
 * momentum are kept to rounding. N is solved for beside the places, so steel is no
 * harder than rubber.
 */
const FrameCore = (() => {
  const { max, min, sqrt, abs } = Math;
  /** √(a² + b² + c²): Math.hypot guards against numbers there are none of here, and takes seven times as long */
  const hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c);
  /** nodes {x, y, vx, vy, m, hold: 0 free | 1 slides along `ang` | 2 fixed, ang, R} */
  /** F, how a triangle {n: three nodes, G: their slopes at rest} is stretched and turned */
  const grow = ({ n, G }, X) => {
    let [a, b, c, d] = [0, 0, 0, 0];
    for (let i = 0; i < 3; i++) {
      const x = X[2 * n[i]],
        y = X[2 * n[i] + 1];
      a += x * G[2 * i];
      b += x * G[2 * i + 1];
      c += y * G[2 * i];
      d += y * G[2 * i + 1];
    }
    return [a, b, c, d];
  };
  /** the same, written into out: no list is made and thrown away */
  const grown = (q, X, out) => {
    const { n, G } = q,
      i = 2 * n[0],
      j = 2 * n[1],
      k = 2 * n[2];
    out[0] = X[i] * G[0] + X[j] * G[2] + X[k] * G[4];
    out[1] = X[i] * G[1] + X[j] * G[3] + X[k] * G[5];
    out[2] = X[i + 1] * G[0] + X[j + 1] * G[2] + X[k + 1] * G[4];
    out[3] = X[i + 1] * G[1] + X[j + 1] * G[3] + X[k + 1] * G[5];
    return out;
  };
  const F1 = new Float64Array(4),
    col = new Float64Array(8);
  /** energy of a change of area J; it has no bottom at J → 0, so nothing folds over */
  const swell = (q, J) => {
    const l = Math.log(J);
    return (0.5 * q.lam * l - q.mu) * l;
  };
  /** all ω² of K u = ω² M u, from the lowest; with `shapes`, [ω², u] of each. Uses up K and M */
  function pencil(K, M, shapes) {
    const n = K.length,
      V =
        shapes &&
        Array.from({ length: n }, (_, i) => {
          const v = new Float64Array(n);
          v[i] = 1;
          return v;
        });
    // M = LLᵀ, then L⁻¹ K L⁻ᵀ
    for (let j = 0; j < n; j++)
      for (let i = j; i < n; i++) {
        let s = M[i][j];
        for (let k = 0; k < j; k++) s -= M[i][k] * M[j][k];
        M[i][j] = i === j ? sqrt(max(s, 1e-30)) : s / M[j][j];
      }
    for (let c = 0; c < n; c++)
      for (let i = 0; i < n; i++) {
        let s = K[i][c];
        for (let k = 0; k < i; k++) s -= M[i][k] * K[k][c];
        K[i][c] = s / M[i][i];
      }
    for (let c = 0; c < n; c++)
      for (let i = 0; i < n; i++) {
        let s = K[c][i];
        for (let k = 0; k < i; k++) s -= M[i][k] * K[c][k];
        K[c][i] = s / M[i][i];
      }
    for (let sweep = 0; sweep < 40; sweep++) {
      let off = 0,
        on = 0;
      for (let i = 0; i < n; i++) {
        on += K[i][i] ** 2;
        for (let j = 0; j < i; j++) off += K[i][j] ** 2;
      }
      if (off < 1e-26 * on) break;
      for (let p = 0; p < n; p++)
        for (let q = p + 1; q < n; q++) {
          const x = K[p][q];
          if (x * x < 1e-34 * abs(K[p][p] * K[q][q])) continue;
          const th = (K[q][q] - K[p][p]) / (2 * x),
            t = (Math.sign(th) || 1) / (abs(th) + sqrt(th * th + 1)),
            c = 1 / sqrt(t * t + 1),
            s = t * c;
          for (let k = 0; k < n; k++) {
            const u = K[k][p],
              v = K[k][q];
            K[k][p] = c * u - s * v;
            K[k][q] = s * u + c * v;
          }
          // the turns themselves, one after the other: V's rows become the shapes
          if (V) {
            const P = V[p],
              Q = V[q];
            for (let k = 0; k < n; k++) {
              const u = P[k],
                v = Q[k];
              P[k] = c * u - s * v;
              Q[k] = s * u + c * v;
            }
          }
          const P = K[p],
            Q = K[q];
          for (let k = 0; k < n; k++) {
            const u = P[k],
              v = Q[k];
            P[k] = c * u - s * v;
            Q[k] = s * u + c * v;
          }
        }
    }
    if (!V) return K.map((row, i) => row[i]).sort((a, b) => a - b);
    return V.map((y, i) => {
      // u = L⁻ᵀ y
      for (let j = n - 1; j >= 0; j--) {
        let s = y[j];
        for (let k = j + 1; k < n; k++) s -= M[k][j] * y[k];
        y[j] = s / M[j][j];
      }
      return [K[i][i], y];
    }).sort((a, b) => a[0] - b[0]);
  }
  class Body {
    constructor(nodes, sticks, bends, tris = []) {
      Object.assign(this, { nodes, sticks, bends, tris });
      Object.assign(this, { t: 0, Win: 0, Wloss: 0 });
      const n = nodes.length;
      // neighbours share a row in the matrix; numbering them outwards keeps it thin
      const near = Array.from({ length: n }, () => new Set());
      const tie = (l) => {
        for (const i of l) for (const j of l) if (i !== j) near[i].add(j);
      };
      for (const s of sticks) tie([s.a, s.b]);
      for (const b of bends) tie(b.w.map((e) => e[0]));
      for (const q of tris) tie(q.n);
      const order = [],
        seen = new Uint8Array(n);
      const spread = (from) => {
        const list = [from],
          mark = new Set(list);
        for (let h = 0; h < list.length; h++)
          for (const j of [...near[list[h]]].sort(
            (a, b) => near[a].size - near[b].size
          ))
            if (!mark.has(j)) {
              mark.add(j);
              list.push(j);
            }
        return list;
      };
      for (let i = 0; i < n; i++)
        if (!seen[i]) {
          const far = spread(spread(i).at(-1));
          for (const j of far) {
            seen[j] = 1;
            order.push(j);
          }
        }
      // each node's free directions
      this.d = new Int32Array(2 * n).fill(-1);
      this.e = new Float64Array(4 * n);
      let k = 0;
      for (const i of order) {
        const p = nodes[i],
          a = p.hold === 1 ? p.ang : 0;
        this.e.set(
          [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)],
          4 * i
        );
        if (p.hold !== 2) this.d[2 * i] = k++;
        if (!p.hold) this.d[2 * i + 1] = k++;
      }
      this.n = k;
      let b = 1;
      for (let i = 0; i < n; i++)
        for (const j of [i, ...near[i]])
          for (const p of [2 * i, 2 * i + 1])
            for (const q of [2 * j, 2 * j + 1])
              if (this.d[p] >= 0 && this.d[q] >= 0)
                b = max(b, abs(this.d[p] - this.d[q]));
      this.keep = [];
      this.b = b;
      // how far each row of the matrix reaches, with what elimination fills in: past it all is zero
      this.far = Int32Array.from({ length: k }, (_, i) => i);
      for (let i = 0; i < n; i++)
        for (const j of [i, ...near[i]])
          for (const p of [2 * i, 2 * i + 1])
            for (const q of [2 * j, 2 * j + 1]) {
              const [I, J] = [this.d[p], this.d[q]];
              if (I >= 0 && J > this.far[I]) this.far[I] = J;
            }
      for (let i = 0; i < k; i++)
        for (let j = i + 1; j <= this.far[i]; j++)
          if (this.far[j] < this.far[i]) this.far[j] = this.far[i];
      this.w = 2 * b + 1;
      this.A = new Float64Array(k * this.w);
      this.M = new Float64Array(k * this.w);
      this.r = new Float64Array(k);
      this.x0 = new Float64Array(2 * n);
      this.x1 = new Float64Array(2 * n);
      this.v = new Float64Array(2 * n);
      this.f = new Float64Array(2 * n);
      this.g = new Float64Array(2 * n); // steady forces
      this.mass = new Float64Array(n);
      for (let i = 0; i < n; i++)
        this.addK(this.M, i, i, nodes[i].m, 0, 0, nodes[i].m);
      for (const s of sticks) {
        const m = s.m / 3;
        this.addK(this.M, s.a, s.a, m, 0, 0, m);
        this.addK(this.M, s.b, s.b, m, 0, 0, m);
        this.addK(this.M, s.a, s.b, m / 2, 0, 0, m / 2);
        this.addK(this.M, s.b, s.a, m / 2, 0, 0, m / 2);
        this.mass[s.a] += s.m / 2;
        this.mass[s.b] += s.m / 2;
        s.N ??= 0;
      }
      nodes.forEach((p, i) => {
        this.mass[i] += p.m;
        this.x1.set([p.x, p.y], 2 * i);
        if (p.hold !== 2) this.v.set([p.vx ?? 0, p.vy ?? 0], 2 * i);
        if (p.hold === 1) {
          const [c, s] = [this.e[4 * i], this.e[4 * i + 1]],
            u = c * this.v[2 * i] + s * this.v[2 * i + 1];
          this.v.set([c * u, s * u], 2 * i);
        }
      });
    }
    /** a 2×2 block, turned into the two nodes' free directions */
    addK(A, i, j, xx, xy, yx, yy) {
      if (this.kept && A === this.A) return; // the matrix of a moment ago still serves
      const { d, e, w, b } = this;
      if (e[4 * i] === 1 && e[4 * j] === 1) {
        // both free along x and y: nothing to turn
        const I = d[2 * i],
          J = d[2 * j],
          I2 = d[2 * i + 1],
          J2 = d[2 * j + 1];
        if (I >= 0) {
          const at = I * w + b - I;
          if (J >= 0) A[at + J] += xx;
          if (J2 >= 0) A[at + J2] += xy;
        }
        if (I2 >= 0) {
          const at = I2 * w + b - I2;
          if (J >= 0) A[at + J] += yx;
          if (J2 >= 0) A[at + J2] += yy;
        }
        return;
      }
      for (let p = 0; p < 2; p++) {
        const I = d[2 * i + p];
        if (I < 0) continue;
        const a = e[4 * i + 2 * p],
          c = e[4 * i + 2 * p + 1],
          u = a * xx + c * yx,
          v = a * xy + c * yy;
        for (let q = 0; q < 2; q++) {
          const J = d[2 * j + q];
          if (J >= 0)
            A[I * w + J - I + b] +=
              u * e[4 * j + 2 * q] + v * e[4 * j + 2 * q + 1];
        }
      }
    }
    /** a pair of ends pulled apart: +K on the diagonal, −K beside it */
    addPair(a, b, xx, xy, yx, yy) {
      const A = this.A;
      this.addK(A, a, a, xx, xy, yx, yy);
      this.addK(A, b, b, xx, xy, yx, yy);
      this.addK(A, a, b, -xx, -xy, -yx, -yy);
      this.addK(A, b, a, -xx, -xy, -yx, -yy);
    }
    /** solves A x = r in place, by elimination inside the band */
    solve() {
      const { A, r, n, w, b, far } = this;
      for (let i = 0; i < n; i++) {
        const row = i * w + b,
          p = 1 / A[row],
          top = far[i] + 1,
          wide = top - i;
        for (let j = i + 1; j < top; j++) {
          const at = j * w + i - j + b;
          let f = A[at];
          if (f === 0) continue;
          f *= p;
          A[at] = f; // kept, to answer other questions with the same matrix
          for (let c = 1; c < wide; c++) A[at + c] -= f * A[row + c];
          r[j] -= f * r[i];
        }
      }
      for (let i = n - 1; i >= 0; i--) {
        let s = r[i];
        for (let c = 1, e = far[i] - i; c <= e; c++)
          s -= A[i * w + b + c] * r[i + c];
        r[i] = s / A[i * w + b];
      }
    }
    /** the same with a matrix that solve() has already worked through: far less work */
    again() {
      const { A, r, n, w, b, far } = this;
      for (let i = 0; i < n; i++) {
        const f = r[i];
        if (f !== 0)
          for (let j = i + 1, e = far[i]; j <= e; j++)
            r[j] -= A[j * w + i - j + b] * f;
      }
      for (let i = n - 1; i >= 0; i--) {
        const row = i * w + b;
        let s = r[i];
        for (let c = 1, e = far[i] - i; c <= e; c++) s -= A[row + c] * r[i + c];
        r[i] = s / A[row];
      }
    }
    /**
     * How the nodes in the list give way to a blow on one of them, once a step is solved. That step
     * solves A δx = F, A = 2M/h² + K, and turns δx into δv = 2 δx/h; a blow p is F = p/h.
     */
    yields(list) {
      const { A, n, w, b, d, e, far } = this,
        k = 2 * list.length,
        C = new Float64Array(k * k),
        r = new Float64Array(n),
        q = 2 / (this.keptH * this.keptH);
      for (let c = 0; c < k; c++) {
        const i = list[c >> 1],
          x = c & 1;
        r.fill(0);
        let any = false;
        for (let p = 0; p < 2; p++)
          if (d[2 * i + p] >= 0) {
            r[d[2 * i + p]] = e[4 * i + 2 * p + x];
            any = true;
          }
        if (!any) continue;
        for (let j = 0; j < n; j++)
          if (r[j])
            for (let m = j + 1, t = far[j]; m <= t; m++)
              r[m] -= A[m * w + j - m + b] * r[j];
        for (let j = n - 1; j >= 0; j--) {
          let s = r[j];
          for (let m = j + 1, t = far[j]; m <= t; m++)
            s -= A[j * w + m - j + b] * r[m];
          r[j] = s / A[j * w + b];
        }
        list.forEach((o, m) => {
          for (let p = 0; p < 2; p++) {
            const I = d[2 * o + p];
            if (I < 0) continue;
            C[2 * m * k + c] += q * e[4 * o + 2 * p] * r[I];
            C[(2 * m + 1) * k + c] += q * e[4 * o + 2 * p + 1] * r[I];
          }
        });
      }
      return C;
    }
    /** all that a step changes, to try one and take it back */
    remember() {
      return {
        x: this.x1.slice(),
        v: this.v.slice(),
        s: this.sticks.map((s) => ({ ...s })),
        o: { t: this.t, Win: this.Win, Wloss: this.Wloss },
        down: this.nodes.map((p) => ({ ...p })),
        b: this.bends.map((q) => ({ ...q })),
        q: this.tris.map((q) => ({ ...q })),
      };
    }
    recall(K) {
      this.x1.set(K.x);
      this.v.set(K.v);
      this.sticks.forEach((s, i) => Object.assign(s, K.s[i]));
      this.nodes.forEach((s, i) => Object.assign(s, K.down[i]));
      this.bends.forEach((s, i) => Object.assign(s, K.b[i]));
      this.tris.forEach((s, i) => Object.assign(s, K.q[i]));
      Object.assign(this, K.o);
    }
    /** the share of place i that is below the surface of a pool {x0, x1, y0, top} */
    under(i, p) {
      const x = this.x1[2 * i],
        y = this.x1[2 * i + 1],
        size = Math.sqrt(
          this.mass[i] / ((this.rho?.[i] ?? 7850) * (this.thick ?? 0.05))
        );
      if (x < p.x0 || x > p.x1 || y < p.y0 - 0.05) return 0;
      return max(0, min(1, (p.top - y) / (size || 1e-9) + 0.5));
    }
    /** the sides of a soft body that look outwards, as pairs of places counter-clockwise */
    skin() {
      if (this.outer) return this.outer;
      const all = new Map();
      for (const { n } of this.tris)
        n.forEach((a, k) =>
          all.set(`${a},${n[(k + 1) % 3]}`, [a, n[(k + 1) % 3]])
        );
      return (this.outer = [...all.values()].filter(
        ([a, b]) => !all.has(`${b},${a}`)
      ));
    }
    /** its own weight, and air that moves past its bars */
    loads({ g = 9.81, air = 0, wind = 0, at = null, pools = [] }) {
      const { g: G, mass, v, x1: X } = this;
      for (let i = 0; i < mass.length; i++) {
        G[2 * i] = 0;
        G[2 * i + 1] = -mass[i] * g;
      }
      this.airW = 0;
      if (this.ext) {
        for (let i = 0; i < G.length; i++) G[i] += this.ext[i];
      }
      // a soft block in a liquid; its bars are looked at by themselves (soaked)
      for (const p of this.tris.length ? pools : [])
        for (let i = 0; i < mass.length; i++) {
          const s = this.under(i, p);
          if (!s) continue;
          // what it pushes aside lifts it, and the liquid holds it back
          const V = (s * mass[i]) / (this.rho?.[i] ?? 7850),
            c =
              0.55 * p.rho * V ** (2 / 3) * hypot(v[2 * i], v[2 * i + 1]) +
              1e-6;
          G[2 * i + 1] += p.rho * g * V - c * v[2 * i + 1];
          G[2 * i] -= c * v[2 * i];
          this.air = true;
        }
      if (at) this.soaked(at, g);
      if (!(air > 0)) return;
      // the wind presses on the side of a soft block that it blows at
      for (const [a, b] of this.tris.length ? this.skin() : []) {
        const dx = X[2 * b] - X[2 * a],
          dy = X[2 * b + 1] - X[2 * a + 1],
          l = hypot(dx, dy) || 1,
          F0 = at?.(
            (X[2 * a] + X[2 * b]) / 2,
            (X[2 * a + 1] + X[2 * b + 1]) / 2
          ),
          [wx, wy] = F0 ? F0.v : [wind, 0],
          un =
            ((wx - (v[2 * a] + v[2 * b]) / 2) * dy +
              ((v[2 * a + 1] + v[2 * b + 1]) / 2 - wy) * dx) /
            l;
        if (un >= 0 || F0?.wet) continue; // out of the block is (dy, −dx)
        const F =
          (0.5 * (F0?.rho ?? air) * 1.1 * (this.thick ?? 0.05) * un * un) / 2;
        for (const i of [a, b]) {
          G[2 * i] -= F * dy;
          G[2 * i + 1] += F * dx;
        }
      }
      for (const s of this.sticks) {
        if (!s.wide) continue;
        const dx = X[2 * s.b] - X[2 * s.a],
          dy = X[2 * s.b + 1] - X[2 * s.a + 1],
          l = hypot(dx, dy) || 1;
        for (const i of [s.a, s.b]) {
          if (at?.(X[2 * i], X[2 * i + 1])) continue; // not in this air
          // the flow across the bar pushes it; along it, hardly
          const un = (-(wind - v[2 * i]) * dy - v[2 * i + 1] * dx) / l,
            F = 0.5 * air * 1.1 * s.wide * 0.5 * l * abs(un) * un;
          G[2 * i] += (-F * dy) / l;
          G[2 * i + 1] += (F * dx) / l;
        }
      }
      this.air = true;
    }
    /**
     * What is in a tub or a tunnel (`at` gives the fluid of a place: rho, eta and its speed v): it is
     * lifted by the weight of what it pushes aside, and rubs against what flows across it.
     */
    soaked(at, g) {
      const { g: G, mass, v, x1: X } = this;
      for (const s of this.sticks) {
        if (!s.wide) continue;
        const dx = X[2 * s.b] - X[2 * s.a],
          dy = X[2 * s.b + 1] - X[2 * s.a + 1],
          l = hypot(dx, dy) || 1;
        for (const i of [s.a, s.b]) {
          const F = at(X[2 * i], X[2 * i + 1]);
          if (!F) continue;
          G[2 * i + 1] += (F.rho * (s.vol ?? 0) * g) / 2;
          const nx = -dy / l,
            ny = dx / l,
            un = (F.v[0] - v[2 * i]) * nx + (F.v[1] - v[2 * i + 1]) * ny,
            c = 0.5 * F.rho * 1.1 * s.wide * 0.5 * l * abs(un),
            // a thick fluid stops a light bar, and does not throw it back
            f = (c * un) / (1 + (c * (this.hA || 1 / 480)) / mass[i]);
          G[2 * i] += f * nx;
          G[2 * i + 1] += f * ny;
        }
      }
    }
    /** one step; world: {g, air, wind, floors: [{nx, ny, d, mu, lo, hi}], pull} */
    step(h, world, deep = 0) {
      const { x1, v, sticks } = this,
        K = (this.keep[deep] ??= {
          x: new Float64Array(x1.length),
          v: new Float64Array(x1.length),
          s: new Float64Array(2 * sticks.length),
        });
      K.x.set(x1);
      K.v.set(v);
      sticks.forEach((s, i) => {
        K.s[2 * i] = s.L1 ?? s.L;
        K.s[2 * i + 1] = s.N;
      });
      const how = this.once(h, world, deep);
      if (how !== "again") return how;
      // it did not settle on an answer: go back, and take two shorter steps
      x1.set(K.x);
      v.set(K.v);
      sticks.forEach((s, i) => {
        s.L1 = K.s[2 * i];
        s.N = K.s[2 * i + 1];
      });
      return (
        this.step(h / 2, world, deep + 1) && this.step(h / 2, world, deep + 1)
      );
    }
    once(h, world, deep) {
      const { x0, x1, v, f, g: G, d, e, r, A, M, n, w, b, nodes, mass } = this,
        N2 = 2 * nodes.length;
      this.loads(world);
      this.hA = h;
      if (!n) return true;
      x0.set(x1);
      const floors = this.near(world.floors ?? [], h);
      for (let i = 0; i < N2; i++)
        if (nodes[i >> 1].hold !== 2) x1[i] += h * v[i];
      // a support that a hand carries along, at no more than 3 m/s
      for (let i = 0; i < nodes.length; i++) {
        const { to } = nodes[i];
        if (!to) continue;
        const dx = to[0] - x0[2 * i],
          dy = to[1] - x0[2 * i + 1],
          q = min(1, (3 * h) / (hypot(dx, dy) || 1));
        x1[2 * i] += q * dx;
        x1[2 * i + 1] += q * dy;
        this.touched = true;
      }
      // and one that is fastened to a floor that moves goes with it
      for (let i = 0; i < nodes.length; i++) {
        const { to, vel } = nodes[i];
        if (!vel || to) continue;
        // its speed goes evenly from one to the other: a jump would be a blow to the bars on it
        const on = this.t + h / 2 - vel[4];
        x1[2 * i] += h * (vel[0] + on * vel[2]);
        x1[2 * i + 1] += h * (vel[1] + on * vel[3]);
        this.touched = true;
      }
      this.late = world.late ?? 0;
      for (const s of this.sticks) {
        const dx = x0[2 * s.b] - x0[2 * s.a],
          dy = x0[2 * s.b + 1] - x0[2 * s.a + 1];
        s.l0 = hypot(dx, dy);
        s.L0 = s.L1 ?? s.L;
        s.L1 = s.beat
          ? s.L *
            (1 +
              s.beat.A *
                Math.sin(2 * Math.PI * s.beat.f * (this.t + h) + s.beat.ph))
          : s.L;
        if (s.spin) {
          // which way "across" is, half a step on
          const mx = dx + (h / 2) * (v[2 * s.b] - v[2 * s.a]),
            my = dy + (h / 2) * (v[2 * s.b + 1] - v[2 * s.a + 1]),
            l = hypot(mx, my) || 1;
          s.px = -my / l;
          s.py = mx / l;
        }
      }
      const pulls = (world.pull ?? []).filter((p) => p.body === this);
      let last = Infinity;
      // A soft body has a big matrix, which hardly changes from one step to the next. What must
      // vanish is worked out anew each round, so an old matrix gives the same answer; it only takes
      // more rounds, each far cheaper. Once they close in by less than five times, it is renewed
      const soft = this.tris.length && !this.sticks.length;
      this.kept = soft && abs(this.keptH / h - 1) < 0.08;
      this.fresh = 0;
      for (let it = 0; it < (soft ? 24 : 14); it++) {
        this.round = it;
        const mh = 2 / (h * h);
        if (!this.kept) for (let i = 0; i < A.length; i++) A[i] = mh * M[i];
        f.set(G);
        for (const F of floors) if (F.own) F.fx = F.fy = F.fm = 0;
        for (const s of this.sticks) this.stick(s, h);
        for (const q of this.bends) this.bend(q, h);
        for (const q of this.tris)
          if (!this.tri(q, h)) {
            x1.set(x0);
            return deep < 6 ? "again" : false;
          }
        for (let i = 0; i < nodes.length; i++) {
          if (nodes[i].hold === 2) continue;
          let hit = false;
          for (const F of floors) hit = this.floor(i, F, h) || hit;
          nodes[i].down = hit;
        }
        for (const pull of pulls) {
          const i = pull.i,
            full = mass[i] * 900 + 40,
            // strong enough to lift all of it, and not so strong as to smash it
            most = 30 * (this.heavy ??= mass.reduce((a, b) => a + b, 0)) + 20,
            far = hypot(x0[2 * i] - pull.x, x0[2 * i + 1] - pull.y),
            k = full * min(1, most / (full * far + 1e-12)),
            c = 2 * sqrt(full * mass[i]);
          for (const [q, to] of [
            [2 * i, pull.x],
            [2 * i + 1, pull.y],
          ])
            f[q] -= k * ((x0[q] + x1[q]) / 2 - to) + (c * (x1[q] - x0[q])) / h;
          const kk = k / 2 + c / h;
          this.addK(A, i, i, kk, 0, 0, kk);
        }
        // what is left over in Newton's law at mid-step
        for (let i = 0; i < nodes.length; i++)
          for (let p = 0; p < 2; p++) {
            const I = d[2 * i + p];
            if (I >= 0)
              r[I] =
                e[4 * i + 2 * p] * f[2 * i] +
                e[4 * i + 2 * p + 1] * f[2 * i + 1];
          }
        this.inertia(h);
        const old = this.kept;
        if (old) this.again();
        else {
          this.solve();
          this.keptH = h;
        }
        let big = 0;
        for (let i = 0; i < nodes.length; i++) {
          let dx = 0,
            dy = 0;
          for (let p = 0; p < 2; p++) {
            const I = d[2 * i + p];
            if (I < 0) continue;
            dx += e[4 * i + 2 * p] * r[I];
            dy += e[4 * i + 2 * p + 1] * r[I];
          }
          x1[2 * i] += dx;
          x1[2 * i + 1] += dy;
          big = max(big, abs(dx), abs(dy));
        }
        this.its = it + 1;
        if (!(big < 1e6)) {
          this.keptH = 0;
          x1.set(x0);
          return deep < 6 ? "again" : false;
        }
        for (const s of this.sticks) this.tension(s, h);
        if (old) {
          // what is still wrong is at most this
          const q = it ? big / last : 1;
          if (big < 1e-10 || (q < 0.2 && big * q < 1e-10)) {
            last = 0;
            break;
          }
          if (it && q > 0.2) {
            this.kept = false;
            this.fresh = it + 1;
          }
          last = big;
          continue;
        }
        // each round squares what was wrong: past 1e-7 of a soft body the next is rounding
        if (
          big < (this.tris.length ? 1e-7 : 1e-11) ||
          (big < 1e-9 && big > last / 4)
        ) {
          last = 0;
          break;
        }
        // where it rubs, an old matrix will do only once the slip is known to a part of 2 mm/s
        if (
          soft &&
          it &&
          big < 0.3 * last &&
          (big < 2e-4 * h || !nodes.some((p) => p.down))
        )
          this.kept = true;
        last = big;
      }
      if (last > 1e-7 && deep < 6) return "again";
      const acc = (this.acc ??= new Float64Array(N2));
      for (let i = 0; i < N2; i++) {
        const is = (2 * (x1[i] - x0[i])) / h - v[i];
        acc[i] = (is - v[i]) / h;
        v[i] = is;
      }
      for (let i = 0; i < nodes.length; i++)
        if (nodes[i].hold === 2) v[2 * i] = v[2 * i + 1] = 0;
      // what lies on a floor that can be shifted pushes at it
      for (const F of floors)
        if (F.own) {
          F.own.J[0] += F.fx * h;
          F.own.J[1] += F.fy * h;
          F.own.m += F.fm * h;
        }
      this.books(h, pulls.length);
      this.t += h;
      return true;
    }
    /** how far from its diagonal the mass has anything: nowhere in a soft body, whose nodes carry it */
    reach() {
      const { M, n, w, b } = this;
      let m = 0;
      for (let i = 0; i < n; i++)
        for (let c = 0; c < w; c++) if (M[i * w + c]) m = max(m, abs(c - b));
      return m;
    }
    /** the floors it could touch in this step: near its box, a little larger than it moves */
    near(floors, h) {
      const { x1, v, nodes } = this;
      if (floors.length < 3) return floors;
      let l = 1e300,
        r = -1e300,
        d = 1e300,
        u = -1e300,
        far = 0;
      for (let i = 0; i < nodes.length; i++) {
        const x = x1[2 * i],
          y = x1[2 * i + 1];
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < d) d = y;
        if (y > u) u = y;
        far = max(
          far,
          h * (abs(v[2 * i]) + abs(v[2 * i + 1])),
          nodes[i].R ?? 0
        );
      }
      far = 2 * far + 0.05;
      const cx = (l + r) / 2,
        cy = (d + u) / 2,
        a = (r - l) / 2 + far,
        c = (u - d) / 2 + far;
      return floors.filter((F) => {
        const up = F.nx * cx + F.ny * cy - F.d,
          on = F.ny * cx - F.nx * cy;
        return (
          up < abs(F.nx) * a + abs(F.ny) * c &&
          on + abs(F.ny) * a + abs(F.nx) * c > F.lo &&
          on - abs(F.ny) * a - abs(F.nx) * c < F.hi
        );
      });
    }
    /** r −= M (2/h²)(x₁ − x₀ − h v₀), row by row of the band */
    inertia(h) {
      const { M, r, n, w, b, d, e, x0, x1, v, nodes } = this,
        u = (this.u ??= new Float64Array(n)),
        m = (this.wideM ??= this.reach()),
        q = 2 / (h * h);
      for (let i = 0; i < nodes.length; i++) {
        const dx = x1[2 * i] - x0[2 * i] - h * v[2 * i],
          dy = x1[2 * i + 1] - x0[2 * i + 1] - h * v[2 * i + 1];
        for (let p = 0; p < 2; p++) {
          const I = d[2 * i + p];
          if (I >= 0)
            u[I] = q * (e[4 * i + 2 * p] * dx + e[4 * i + 2 * p + 1] * dy);
        }
      }
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let j = max(0, i - m), t = min(n - 1, i + m); j <= t; j++)
          s += M[i * w + j - i + b] * u[j];
        r[i] -= s;
      }
    }
    /** N the stretch at mid-step asks for, and how it grows with l₁ */
    law(s, l1, h) {
      const { k, l0 } = s,
        L = (s.L0 + s.L1) / 2;
      if (s.slack && (l0 < s.L0 || l1 < s.L1)) {
        const a = max(0, l0 - s.L0),
          c = max(0, l1 - s.L1),
          D = l1 - l0;
        if (!a && !c) return [0, 0];
        let N = k * ((a + c) / 2),
          K = k / 2;
        if (abs(D) > 1e-9 * s.L) {
          N = (0.5 * k * (c * c - a * a)) / D;
          K = (k * c - N) / D;
        }
        // its own friction, which can hold it back but never push
        const F = (s.c * (c - a)) / h;
        return N + F > 0 ? [N + F, c ? K + s.c / h : K] : [0, 0];
      }
      const N = k * ((l0 + l1) / 2 - L) + (s.c * (l1 - l0)) / h;
      // a taut rope that shortens fast goes limp before its friction could push
      return s.slack && N < 0 ? [0, 0] : [N, k / 2 + s.c / h];
    }
    stick(s, h) {
      const { x0, x1, f } = this,
        { a, b } = s,
        rx = x1[2 * b] - x1[2 * a],
        ry = x1[2 * b + 1] - x1[2 * a + 1],
        l1 = hypot(rx, ry) || 1e-12,
        sum = s.l0 + l1,
        ux = (rx + x0[2 * b] - x0[2 * a]) / sum,
        uy = (ry + x0[2 * b + 1] - x0[2 * a + 1]) / sum,
        ex = rx / l1,
        ey = ry / l1,
        [want, K] = this.law(s, l1, h),
        N = s.slack ? want : s.N;
      s.ex = ex;
      s.ey = ey;
      s.lp = l1;
      // the force once N is what the law asks for at these places
      f[2 * a] += want * ux;
      f[2 * a + 1] += want * uy;
      f[2 * b] -= want * ux;
      f[2 * b + 1] -= want * uy;
      const t = N / sum;
      this.addPair(
        a,
        b,
        K * ux * ex + t * (1 - ux * ex),
        K * ux * ey - t * ux * ey,
        K * uy * ex - t * uy * ex,
        K * uy * ey + t * (1 - uy * ey)
      );
      if (s.spin) {
        const vx = (rx - x0[2 * b] + x0[2 * a]) / h,
          vy = (ry - x0[2 * b + 1] + x0[2 * a + 1]) / h,
          om = (vx * s.px + vy * s.py) / s.l0,
          S = s.spin;
        let T,
          D = 0;
        if (S.T !== undefined)
          T = S.T; // a motor of the circuit says how hard
        else {
          D = S.max / (0.02 * abs(S.om) + 0.02);
          T = D * (S.om - om);
          if (abs(T) > S.max) {
            T = Math.sign(T) * S.max;
            D = 0;
          }
        }
        S.now = T;
        S.is = om;
        const F = T / s.l0;
        f[2 * b] += F * s.px;
        f[2 * b + 1] += F * s.py;
        f[2 * a] -= F * s.px;
        f[2 * a + 1] -= F * s.py;
        // a rotor on the same shaft is carried along
        const q = D / (s.l0 * s.l0 * h);
        if (q)
          this.addPair(
            a,
            b,
            q * s.px * s.px,
            q * s.px * s.py,
            q * s.px * s.py,
            q * s.py * s.py
          );
      }
    }
    /** the bar's force after the places have moved: a straight-line guess from the last */
    tension(s, h) {
      const { x1 } = this;
      const rx = x1[2 * s.b] - x1[2 * s.a],
        ry = x1[2 * s.b + 1] - x1[2 * s.a + 1];
      s.N = s.slack
        ? this.law(s, hypot(rx, ry), h)[0]
        : this.law(s, s.lp, h)[0] +
          this.law(s, s.lp, h)[1] *
            ((rx - s.lp * s.ex) * s.ex + (ry - s.lp * s.ey) * s.ey);
    }
    /** ½c|Σ Wᵢrᵢ − t|², with Wᵢ a turn and a scale: bending, and joints that hold an angle */
    bend(q, h) {
      const { x0, x1, f, A } = this,
        { c, w, tx, ty } = q,
        D = (c * q.tau) / h;
      let X = -tx,
        Y = -ty,
        U = 0,
        V = 0;
      for (const [i, a, b] of w) {
        const mx = (x0[2 * i] + x1[2 * i]) / 2,
          my = (x0[2 * i + 1] + x1[2 * i + 1]) / 2,
          dx = x1[2 * i] - x0[2 * i],
          dy = x1[2 * i + 1] - x0[2 * i + 1];
        X += a * mx - b * my;
        Y += b * mx + a * my;
        U += a * dx - b * dy;
        V += b * dx + a * dy;
      }
      q.X = X;
      q.Y = Y;
      const Fx = c * X + D * U,
        Fy = c * Y + D * V,
        K = c / 2 + D;
      for (const [i, a, b] of w) {
        f[2 * i] -= a * Fx + b * Fy;
        f[2 * i + 1] -= -b * Fx + a * Fy;
        for (const [j, p, s] of w) {
          const u = K * (a * p + b * s),
            z = K * (b * p - a * s);
          this.addK(A, i, j, u, z, -z, u);
        }
      }
    }
    /**
     * A triangle of soft material (neo-Hookean): W = ½μ(|F|² − 2 − 2 ln J) + ½λ ln²J.
     * |F|² and J are of second degree in the places, so with F̄ at mid-step the stress
     * P = μF̄ + π cof F̄, π = ΔU/ΔJ, does exactly the work that W grows by. Its loss is
     * a stress η ΔE/h on the strain E, which only ever takes energy out.
     */
    tri(q, h) {
      const { x0, x1, f, A } = this,
        { n, G, V, mu, lam } = q,
        // where the step started does not change while it is being solved
        F0 = (q.F0 ??= new Float64Array(4));
      if (this.round === 0) grown(q, x0, F0);
      grown(q, x1, F1);
      const J0 = F0[0] * F0[3] - F0[1] * F0[2],
        J1 = F1[0] * F1[3] - F1[1] * F1[2];
      if (!(J1 > 0)) return false;
      const a = (F0[0] + F1[0]) / 2,
        b = (F0[1] + F1[1]) / 2,
        c = (F0[2] + F1[2]) / 2,
        d = (F0[3] + F1[3]) / 2,
        D = J1 - J0,
        slope = (J) => (lam * Math.log(J) - mu) / J;
      let p, dp;
      if (abs(D) > 1e-5) {
        p = (swell(q, J1) - swell(q, J0)) / D;
        dp = (slope(J1) - p) / D;
      } else {
        // the same by its series, where the difference would be mostly rounding
        const J = (J0 + J1) / 2,
          l = Math.log(J);
        dp = (lam * (1 - l) + mu) / (J * J);
        p = slope(J) + (D * D * (lam * (2 * l - 3) - 2 * mu)) / (24 * J ** 3);
        dp = dp / 2;
      }
      const e = q.eta / h;
      // strain at the end less strain at the start
      const xx = (F1[0] ** 2 + F1[2] ** 2 - F0[0] ** 2 - F0[2] ** 2) / 2,
        yy = (F1[1] ** 2 + F1[3] ** 2 - F0[1] ** 2 - F0[3] ** 2) / 2,
        xy =
          (F1[0] * F1[1] + F1[2] * F1[3] - F0[0] * F0[1] - F0[2] * F0[3]) / 2;
      q.lost = V * e * (xx * xx + yy * yy + 2 * xy * xy);
      q.J = J1;
      const Pa = mu * a + p * d + e * (a * xx + b * xy),
        Pb = mu * b - p * c + e * (a * xy + b * yy),
        Pc = mu * c - p * b + e * (c * xx + d * xy),
        Pd = mu * d + p * a + e * (c * xy + d * yy);
      for (let i = 0; i < 3; i++) {
        const g = G[2 * i],
          k = G[2 * i + 1];
        f[2 * n[i]] -= V * (Pa * g + Pb * k);
        f[2 * n[i] + 1] -= V * (Pc * g + Pd * k);
      }
      if (this.kept) return true;
      for (let j = 0; j < 3; j++) {
        const g = G[2 * j],
          k = G[2 * j + 1];
        for (let s = 0; s < 2; s++) {
          // node j moves along x or y: F₁ changes by (g, k) in that row
          const A1 = s ? 0 : g,
            B1 = s ? 0 : k,
            C1 = s ? g : 0,
            D1 = s ? k : 0,
            dJ = dp * (F1[3] * A1 - F1[2] * B1 - F1[1] * C1 + F1[0] * D1),
            sx = F1[0] * A1 + F1[2] * C1,
            sy = F1[1] * B1 + F1[3] * D1,
            sz = (F1[0] * B1 + F1[1] * A1 + F1[2] * D1 + F1[3] * C1) / 2;
          col[4 * s] =
            (mu * A1 + p * D1) / 2 +
            dJ * d +
            e * (a * sx + b * sz + (A1 * xx + B1 * xy) / 2);
          col[4 * s + 1] =
            (mu * B1 - p * C1) / 2 -
            dJ * c +
            e * (a * sz + b * sy + (A1 * xy + B1 * yy) / 2);
          col[4 * s + 2] =
            (mu * C1 - p * B1) / 2 -
            dJ * b +
            e * (c * sx + d * sz + (C1 * xx + D1 * xy) / 2);
          col[4 * s + 3] =
            (mu * D1 + p * A1) / 2 +
            dJ * a +
            e * (c * sz + d * sy + (C1 * xy + D1 * yy) / 2);
        }
        for (let i = 0; i < 3; i++) {
          const u = V * G[2 * i],
            v = V * G[2 * i + 1];
          this.addK(
            A,
            n[i],
            n[j],
            u * col[0] + v * col[1],
            u * col[4] + v * col[5],
            u * col[2] + v * col[3],
            u * col[6] + v * col[7]
          );
        }
      }
      return true;
    }
    floor(i, F, h) {
      const { x0, x1, f, mass, A } = this,
        R = this.nodes[i].R ?? 0,
        { nx, ny } = F,
        // where a floor that moves is at the end of this step, and where it was at its start
        d1 = F.d - (F.vn ?? 0) * this.late,
        g1 = nx * x1[2 * i] + ny * x1[2 * i + 1] - d1 - R,
        g0 = nx * x0[2 * i] + ny * x0[2 * i + 1] - d1 + (F.vn ?? 0) * h - R;
      if (g1 >= 0 && g0 >= 0) return false;
      const s = ny * x0[2 * i] - nx * x0[2 * i + 1];
      if (s < F.lo || s > F.hi || g0 < -(R + (F.thick ?? 1e9))) return false;
      // inside a box only the nearest side pushes
      if (F.box)
        for (const o of F.box)
          if (o.nx * x0[2 * i] + o.ny * x0[2 * i + 1] - o.d - R > g0)
            return false;
      const k = mass[i] * 2.5e5,
        a = max(0, -g0),
        z = max(0, -g1),
        D = g1 - g0;
      let N, K;
      if (abs(D) > 1e-12) {
        N = (-0.5 * k * (z * z - a * a)) / D;
        K = (N - k * z) / D;
      } else {
        N = (k * (a + z)) / 2;
        K = k / 2;
      }
      // the faster it goes in, the more it loses, from nothing at first touch (Hunt, Crossley)
      const more = 1 - (1.5 * D) / h;
      K = K * more + (1.5 * N) / h;
      N *= more;
      if (N <= 0) return false;
      const ux = x1[2 * i] - x0[2 * i],
        uy = x1[2 * i + 1] - x0[2 * i + 1],
        vt = (-ny * ux + nx * uy) / h - (F.vt ?? 0),
        slip = hypot(vt, 2e-3),
        // rubbing μN against the slip, smooth through rest
        w = vt / slip,
        s1 = F.mu * w,
        // Which way it rubs is found beside the place, as an unknown of its own held within ±1 (the
        // primal-dual Newton of Chan, Golub and Mulet). The slope then goes by itself from the
        // chord, which never overshoots, to the true one. The force is the same with any slope
        at =
          (this.rub ??= new WeakMap()).get(F) ??
          new Float64Array(3 * this.nodes.length),
        o = 3 * i,
        dual =
          this.round > this.fresh && at[o + 2]
            ? max(-1, min(1, at[o] + at[o + 2] * (vt - at[o + 1])))
            : 0,
        rise = max(0, 1 - dual * w) / slip,
        T = (F.mu * N * rise) / h,
        tx = -ny,
        ty = nx;
      this.rub.set(F, at);
      at[o] = w;
      at[o + 1] = vt;
      at[o + 2] = rise;
      f[2 * i] += N * (nx - s1 * tx);
      f[2 * i + 1] += N * (ny - s1 * ty);
      if (F.own) {
        F.fx -= N * (nx - s1 * tx);
        F.fy -= N * (ny - s1 * ty);
        F.fm += mass[i];
      }
      this.addK(
        A,
        i,
        i,
        K * (nx - s1 * tx) * nx + T * tx * tx,
        K * (nx - s1 * tx) * ny + T * tx * ty,
        K * (ny - s1 * ty) * nx + T * ty * tx,
        K * (ny - s1 * ty) * ny + T * ty * ty
      );
      return true;
    }
    /** what drives put in, what damping takes out */
    books(h, pull) {
      const { x0, x1 } = this;
      // what others push into it, or take
      if (this.ext)
        for (let i = 0; i < x1.length; i++)
          this.Win += this.ext[i] * (x1[i] - x0[i]);
      this.touched ||= !!pull || this.nodes.some((p) => p.down) || !!this.air;
      for (const s of this.sticks) {
        if (s.beat) this.Win -= s.N * (s.L1 - s.L0);
        if (s.slack && s.c) {
          // what it took from the motion and no longer holds
          const was = max(0, s.l0 - s.L0),
            is = max(0, s.lp - s.L1);
          this.Wloss += s.N * (s.lp - s.l0) - (s.k * (is * is - was * was)) / 2;
        } else if (s.c) this.Wloss += (s.c * (s.lp - s.l0) ** 2) / h;
        if (s.spin) this.Win += s.spin.now * s.spin.is * h;
      }
      for (const q of this.tris) this.Wloss += q.lost;
      for (const q of this.bends)
        if (q.tau) {
          let U = 0,
            V = 0;
          for (const [i, a, b] of q.w) {
            const dx = x1[2 * i] - x0[2 * i],
              dy = x1[2 * i + 1] - x0[2 * i + 1];
            U += a * dx - b * dy;
            V += b * dx + a * dy;
          }
          this.Wloss += (q.c * q.tau * (U * U + V * V)) / h;
        }
    }
    energy(g = 9.81) {
      const { x1: X, v, nodes } = this;
      let T = 0,
        V = 0;
      nodes.forEach((p, i) => {
        T += 0.5 * p.m * (v[2 * i] ** 2 + v[2 * i + 1] ** 2);
        V += this.mass[i] * g * X[2 * i + 1];
      });
      for (const s of this.sticks) {
        const { a, b } = s;
        for (const q of [0, 1]) {
          const p = v[2 * a + q],
            r = v[2 * b + q];
          T += (s.m / 6) * (p * p + p * r + r * r);
        }
        const l = hypot(X[2 * b] - X[2 * a], X[2 * b + 1] - X[2 * a + 1]),
          x = l - (s.L1 ?? s.L);
        V += 0.5 * s.k * (s.slack ? max(0, x) : x) ** 2;
      }
      for (const q of this.bends) {
        let x = -q.tx,
          y = -q.ty;
        for (const [i, a, b] of q.w) {
          x += a * X[2 * i] - b * X[2 * i + 1];
          y += b * X[2 * i] + a * X[2 * i + 1];
        }
        V += 0.5 * q.c * (x * x + y * y);
      }
      for (const q of this.tris) {
        const [a, b, c, d] = grow(q, X),
          J = a * d - b * c;
        V +=
          q.V *
          (0.5 * q.mu * (a * a + b * b + c * c + d * d - 2) + swell(q, J));
      }
      return [T, V];
    }
    /**
     * What its support gives a held node: [across, up, turning], from Newton's law for that node.
     * All that pulls on it counts: bars, bends (so the shear of a clamped beam), a motor, weight, air.
     */
    support(i, g = 9.81) {
      const { x1: X, nodes, acc } = this,
        k = 2 * i;
      let x = this.t > 0 ? -this.g[k] : 0,
        y = this.t > 0 ? -this.g[k + 1] : this.mass[i] * g,
        turn = 0;
      if (acc) {
        x += nodes[i].m * acc[k];
        y += nodes[i].m * acc[k + 1];
      }
      for (const s of this.sticks) {
        if (s.a !== i && s.b !== i) continue;
        const o = 2 * (s.a === i ? s.b : s.a),
          dx = X[o] - X[k],
          dy = X[o + 1] - X[k + 1],
          l = hypot(dx, dy) || 1;
        x -= (s.N * dx) / l;
        y -= (s.N * dy) / l;
        if (acc) {
          x += s.m * (acc[k] / 3 + acc[o] / 6);
          y += s.m * (acc[k + 1] / 3 + acc[o + 1] / 6);
        }
        if (s.spin) {
          const F = ((s.a === i ? 1 : -1) * (s.spin.now ?? 0)) / l;
          x += F * (s.px ?? 0);
          y += F * (s.py ?? 0);
        }
      }
      for (const q of this.bends) {
        const at = q.w.find((e) => e[0] === i);
        if (!at) continue;
        let bx = -q.tx,
          by = -q.ty;
        for (const [j, a, b] of q.w) {
          bx += a * X[2 * j] - b * X[2 * j + 1];
          by += b * X[2 * j] + a * X[2 * j + 1];
        }
        x += q.c * (at[1] * bx + at[2] * by);
        y += q.c * (at[1] * by - at[2] * bx);
        // a clamp: the way the bar points against the way it is held
        if (q.w.length === 2 && q.w[0][0] === i)
          turn += q.c * ((bx + q.tx) * q.ty - (by + q.ty) * q.tx);
      }
      if (nodes[i].hold === 1) {
        // a rail pushes across itself only
        const nx = this.e[4 * i + 2],
          ny = this.e[4 * i + 3],
          N = x * nx + y * ny;
        [x, y] = [N * nx, N * ny];
      }
      // what is only rounding, beside the rest, is nothing
      const least = 1e-7 * (abs(x) + abs(y));
      return [abs(x) < least ? 0 : x, abs(y) < least ? 0 : y, turn];
    }
    /** how stiff it is where it stands, as a full matrix, and its mass likewise */
    matrices() {
      const { A, M, n, w, b, f } = this;
      this.kept = false;
      this.keptH = this.round = 0;
      A.fill(0);
      f.fill(0);
      this.x0.set(this.x1);
      for (const s of this.sticks) {
        s.l0 = hypot(
          this.x1[2 * s.b] - this.x1[2 * s.a],
          this.x1[2 * s.b + 1] - this.x1[2 * s.a + 1]
        );
        s.L0 = s.L1 = s.L;
        // a limp rope holds nothing, so it gives no stiffness either
        if (s.slack && s.l0 < s.L * (1 - 1e-9)) continue;
        const c = s.c,
          spin = s.spin,
          slack = s.slack;
        s.c = 0;
        s.spin = null;
        s.slack = false;
        s.N = s.k * (s.l0 - s.L);
        this.stick(s, 1);
        Object.assign(s, { c, spin, slack });
      }
      for (const q of this.bends) {
        const { tau } = q;
        q.tau = 0;
        this.bend(q, 1);
        q.tau = tau;
      }
      for (const q of this.tris) this.tri({ ...q, eta: 0 }, 1);
      const K = [],
        Q = [];
      for (let i = 0; i < n; i++) {
        K.push(new Float64Array(n));
        Q.push(new Float64Array(n));
        for (let j = max(0, i - b); j <= min(n - 1, i + b); j++) {
          K[i][j] = 2 * A[i * w + j - i + b]; // the tangent of a mid-step force is half of it
          Q[i][j] = M[i * w + j - i + b];
        }
      }
      return [K, Q];
    }
    /** it lets itself down to where it rests: Newton on the forces, no motion */
    settle(world) {
      const { x1, x0, f, r, A, n, d, e, nodes } = this;
      this.v.fill(0);
      this.kept = false; // each round has a matrix, and a start, of its own
      this.keptH = this.round = 0;
      this.loads(world);
      for (let it = 0; it < 60; it++) {
        A.fill(0);
        f.set(this.g);
        x0.set(x1);
        for (const s of this.sticks) {
          s.l0 = hypot(
            x1[2 * s.b] - x1[2 * s.a],
            x1[2 * s.b + 1] - x1[2 * s.a + 1]
          );
          s.L0 = s.L1 = s.L;
          const { spin } = s;
          s.spin = null;
          s.N = this.law(s, s.l0, 1e30)[0];
          this.stick(s, 1e30);
          s.spin = spin;
        }
        for (const q of this.bends) this.bend(q, 1e30);
        for (const q of this.tris) if (!this.tri(q, 1e30)) return false;
        for (let i = 0; i < A.length; i++) A[i] *= 2;
        let big = 0;
        for (let i = 0; i < nodes.length; i++)
          for (let p = 0; p < 2; p++) {
            const I = d[2 * i + p];
            if (I >= 0)
              r[I] =
                e[4 * i + 2 * p] * f[2 * i] +
                e[4 * i + 2 * p + 1] * f[2 * i + 1];
          }
        this.solve();
        for (let i = 0; i < n; i++) big = max(big, abs(r[i]));
        if (!(big < 1e3)) return false;
        const q = min(1, 0.05 / big);
        for (let i = 0; i < nodes.length; i++)
          for (let p = 0; p < 2; p++) {
            const I = d[2 * i + p];
            if (I < 0) continue;
            x1[2 * i] += q * e[4 * i + 2 * p] * r[I];
            x1[2 * i + 1] += q * e[4 * i + 2 * p + 1] * r[I];
          }
        if (big < 1e-10) return true;
      }
      return false;
    }
    /**
     * Its own tones: K u = ω² M u, by Jacobi's turns; [ω², …] from the lowest. With `shapes`, how
     * each moves too: {w2, u}, u being [x, y] of every node, the largest of them 1 long.
     */
    tones(shapes = false) {
      const [K, M] = this.matrices(),
        all = pencil(K, M, shapes);
      return shapes ? all.map(([w2, y]) => ({ w2, u: this.shape(y) })) : all;
    }
    /**
     * Its few lowest tones, of a body too large for all of them: `many` shapes at once are bent by
     * their own inertia again and again (Bathe's subspace iteration). A shift σ keeps a body that
     * nothing holds from flying off. Also `top`, about its highest ω².
     */
    lowest(many = 5) {
      const [K, M] = this.matrices(),
        { n, b } = this,
        p = min(n, 2 * many + 6),
        times = (Q, x) => {
          const y = new Float64Array(n);
          for (let i = 0; i < n; i++) {
            let s = 0;
            for (let j = max(0, i - b), t = min(n - 1, i + b); j <= t; j++)
              s += Q[i][j] * x[j];
            y[i] = s;
          }
          return y;
        },
        dot = (x, y) => {
          let s = 0;
          for (let i = 0; i < n; i++) s += x[i] * y[i];
          return s;
        };
      let top = 0;
      for (let i = 0; i < n; i++) top = max(top, K[i][i] / M[i][i]);
      // K + σM = LLᵀ; a body that would rather fall over needs a larger σ
      let L = null;
      for (let sigma = 1e-7 * top; !L; sigma *= 10) {
        L = K.map((r, i) => r.map((x, j) => x + sigma * M[i][j]));
        for (let j = 0; j < n && L; j++)
          for (let i = j, t = min(n - 1, j + b); i <= t; i++) {
            let s = L[i][j];
            for (let k = max(0, i - b); k < j; k++) s -= L[i][k] * L[j][k];
            if (i > j) L[i][j] = s / L[j][j];
            else if (s > 0) L[i][j] = sqrt(s);
            else {
              L = null;
              break;
            }
          }
        if (sigma > 1e3 * top) return { top, list: [] };
      }
      let X = Array.from({ length: p }, (_, c) =>
          Float64Array.from({ length: n }, (_, i) =>
            Math.sin((c + 1) * (i + 1) * 0.7390851 + c * c)
          )
        ),
        was = null;
      for (let it = 0; it < 80; it++) {
        const Y = X.map((x) => {
          const y = times(M, x);
          for (let i = 0; i < n; i++) {
            let s = y[i];
            for (let k = max(0, i - b); k < i; k++) s -= L[i][k] * y[k];
            y[i] = s / L[i][i];
          }
          for (let i = n - 1; i >= 0; i--) {
            let s = y[i];
            for (let k = i + 1, t = min(n - 1, i + b); k <= t; k++)
              s -= L[k][i] * y[k];
            y[i] = s / L[i][i];
          }
          const l = sqrt(dot(y, y)) || 1;
          return y.map((q) => q / l);
        });
        const KY = Y.map((y) => times(K, y)),
          MY = Y.map((y) => times(M, y)),
          turn = pencil(
            Y.map((x) => Float64Array.from(KY, (y) => dot(x, y))),
            Y.map((x) => Float64Array.from(MY, (y) => dot(x, y))),
            true
          );
        X = turn.map(([, z]) => {
          const x = new Float64Array(n);
          for (let c = 0; c < p; c++)
            for (let i = 0; i < n; i++) x[i] += z[c] * Y[c][i];
          return x;
        });
        const now = turn.map(([w2]) => w2);
        const still =
          was &&
          now
            .slice(0, many + 3)
            .every((x, i) => abs(x - was[i]) < 1e-9 * abs(x) + 1e-12 * top);
        was = now;
        if (still) break;
      }
      return {
        top,
        list: X.slice(0, many + 3).map((x, i) => ({
          w2: was[i],
          u: this.shape(x),
        })),
      };
    }
    /** from the free directions back to x and y of every node, the largest of them 1 long */
    shape(y) {
      const { nodes, d, e } = this,
        u = new Float64Array(2 * nodes.length);
      let big = 0;
      for (let a = 0; a < nodes.length; a++) {
        for (let p = 0; p < 2; p++) {
          const I = d[2 * a + p];
          if (I < 0) continue;
          u[2 * a] += e[4 * a + 2 * p] * y[I];
          u[2 * a + 1] += e[4 * a + 2 * p + 1] * y[I];
        }
        big = max(big, hypot(u[2 * a], u[2 * a + 1]));
      }
      return u.map((x) => x / (big || 1));
    }
    /**
     * Ways it can move with every bar as long as it is and every beam as straight, and `spare`: how
     * many of its conditions (one a bar, one an angle that is kept) the others already hold. Without
     * welds that many bars could go.
     */
    freedom() {
      const rows = [];
      const row = (l) => {
        const R = new Float64Array(this.n);
        for (const [i, x, y] of l)
          for (let p = 0; p < 2; p++) {
            const I = this.d[2 * i + p];
            if (I >= 0)
              R[I] += this.e[4 * i + 2 * p] * x + this.e[4 * i + 2 * p + 1] * y;
          }
        rows.push(R);
      };
      const X = this.x1;
      for (const s of this.sticks)
        if (!s.slack && !s.soft) {
          const x = X[2 * s.b] - X[2 * s.a],
            y = X[2 * s.b + 1] - X[2 * s.a + 1],
            l = hypot(x, y) || 1;
          row([
            [s.a, -x / l, -y / l],
            [s.b, x / l, y / l],
          ]);
        }
      // An angle that is kept is one condition: across the bar. Along it, the bend only says once
      // more what the bars' lengths say already
      for (const q of this.bends) {
        const [i] = q.w[0],
          [j] = q.w.at(-1),
          l = hypot(X[2 * j] - X[2 * i], X[2 * j + 1] - X[2 * i + 1]) || 1,
          x = (X[2 * i + 1] - X[2 * j + 1]) / l,
          y = (X[2 * j] - X[2 * i]) / l;
        row(q.w.map(([k, a, b]) => [k, a * x + b * y, a * y - b * x]));
      }
      const all = rows.length;
      let rank = 0;
      for (let c = 0; c < this.n && rank < all; c++) {
        let p = rank;
        for (let i = rank + 1; i < all; i++)
          if (abs(rows[i][c]) > abs(rows[p][c])) p = i;
        if (abs(rows[p][c]) < 1e-7) continue;
        [rows[p], rows[rank]] = [rows[rank], rows[p]];
        const P = rows[rank];
        for (let i = rank + 1; i < all; i++) {
          const m = rows[i][c] / P[c];
          if (m) for (let j = c; j < this.n; j++) rows[i][j] -= m * P[j];
        }
        rank++;
      }
      return {
        ways: this.n - rank,
        spare: all - rank,
        welded: this.bends.some((q) => q.weld),
      };
    }
  }
  return { Body };
})();
if (typeof module !== "undefined") module.exports = FrameCore;
