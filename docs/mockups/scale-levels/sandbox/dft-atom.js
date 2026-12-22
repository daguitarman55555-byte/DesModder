/*
 * One atom of any element from its nuclear charge alone: the Kohn–Sham equations
 * in the local density approximation, solved on a radial grid. Hartree atomic
 * units. dft-mol.js builds molecules out of what this finds.
 *
 * Heavy atoms need relativity. It enters as the scalar ZORA kinetic energy
 *   T = p · K p / 2,   K = 1 / (1 − V/2c²),
 * which turns into the ordinary p²/2 where the potential is weak.
 */
const DFTAtom = (() => {
  const CL = 137.035999084; // speed of light
  /** exchange and correlation per electron and its potentials (Slater; VWN5) */
  const vwn = (x, A, x0, b, c) => {
    const X = x * x + b * x + c,
      X0 = x0 * x0 + b * x0 + c,
      Q = Math.sqrt(4 * c - b * b),
      at = Math.atan(Q / (2 * x + b)),
      e =
        A *
        (Math.log((x * x) / X) +
          ((2 * b) / Q) * at -
          ((b * x0) / X0) *
            (Math.log((x - x0) ** 2 / X) + ((2 * (b + 2 * x0)) / Q) * at)),
      // de/dx, simplified
      d = (A * (2 * (c * (x - x0) - b * x * x0))) / (x * (x - x0) * X);
    return [e, d];
  };
  const CX = -0.75 * Math.cbrt(3 / Math.PI);
  /** [energy per electron, v up, v down] at spin densities a, b */
  function xc(a, b, out) {
    const n = a + b;
    if (n < 1e-20) return (out[0] = out[1] = out[2] = 0), out;
    const c3 = Math.cbrt(n),
      z = (a - b) / n,
      x = Math.sqrt(Math.cbrt(3 / (4 * Math.PI)) / c3),
      p = vwn(x, 0.0310907, -0.10498, 3.72744, 12.9352);
    let ex = CX * c3,
      ec = p[0],
      dx = p[1],
      dz = 0,
      va = (4 / 3) * ex,
      vb = va;
    if (Math.abs(z) > 1e-12) {
      const u = Math.cbrt(1 + z),
        v = Math.cbrt(Math.max(0, 1 - z)),
        k = 1 / (2 * Math.cbrt(2) - 2),
        f = (u * (1 + z) + v * (1 - z) - 2) * k,
        fz = (4 / 3) * (u - v) * k,
        f2 = (8 / 9) * k,
        q = vwn(x, 0.01554535, -0.325, 7.06042, 18.0578),
        s = vwn(x, -1 / (6 * Math.PI ** 2), -0.0047584, 1.13107, 13.0045),
        z3 = z * z * z,
        z4 = z3 * z;
      va *= u;
      vb *= v;
      ex *= (u * (1 + z) + v * (1 - z)) / 2;
      ec = p[0] + (s[0] * f * (1 - z4)) / f2 + (q[0] - p[0]) * f * z4;
      dx = p[1] + (s[1] * f * (1 - z4)) / f2 + (q[1] - p[1]) * f * z4;
      dz =
        (s[0] / f2) * (fz * (1 - z4) - 4 * z3 * f) +
        (q[0] - p[0]) * (fz * z4 + 4 * z3 * f);
    }
    const base = ec - (x * dx) / 6;
    out[0] = ex + ec;
    out[1] = va + base + (1 - z) * dz;
    out[2] = vb + base - (1 + z) * dz;
    return out;
  }

  /** a radial grid, even in ln r */
  function mesh(Z, n = 1200, far = 40) {
    const r0 = 1e-6 / Z,
      h = Math.log(far / r0) / (n - 1),
      r = new Float64Array(n);
    for (let i = 0; i < n; i++) r[i] = r0 * Math.exp(i * h);
    return { r, h, n };
  }
  /** ∫ f dr on it, to fourth order; f is given times r already */
  const quad = (f, h) => {
    const n = f.length;
    let s = 0;
    for (let i = 0; i < n; i++) s += f[i];
    const e = [-5 / 8, 1 / 6, -1 / 24]; // Gregory's end corrections
    for (let k = 0; k < 3; k++) s += e[k] * (f[k] + f[n - 1 - k]);
    return s * h;
  };
  /** Coulomb potential of a spherical density: q(r)/r + ∫ outside */
  function hartree(G, rho) {
    const { r, h, n } = G,
      v = new Float64Array(n),
      a = new Float64Array(n),
      b = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      b[i] = 4 * Math.PI * rho[i] * r[i] * r[i];
      a[i] = b[i] * r[i];
    }
    // cumulative integrals, fourth order
    const run = (f, i) => {
      const p = i > 0 ? f[i - 1] : f[i],
        q = i < n - 2 ? f[i + 2] : f[i + 1];
      return i > 0 && i < n - 2
        ? (h / 24) * (-p + 13 * f[i] + 13 * f[i + 1] - q)
        : (h / 2) * (f[i] + f[i + 1]);
    };
    let q = a[0] / 3;
    v[0] = q / r[0];
    for (let i = 0; i < n - 1; i++) {
      q += run(a, i);
      v[i + 1] = q / r[i + 1];
    }
    let o = 0;
    for (let i = n - 2; i >= 0; i--) {
      o += run(b, i);
      v[i] += o;
    }
    return v;
  }
  /** one bound state: nodes and l given; R normalised, ∫R²r²dr = 1 */
  function bound(G, V, l, nodes, rel, guess) {
    const { r, h, n } = G,
      k = new Float64Array(n).fill(1),
      base = new Float64Array(n).fill((l + 0.5) ** 2);
    if (rel) {
      const lk = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        k[i] = 1 / (1 - V[i] / (2 * CL * CL));
        lk[i] = Math.log(k[i]) / 2;
      }
      for (let i = 0; i < n; i++) {
        const j = Math.max(2, Math.min(n - 3, i)),
          d =
            (lk[j - 2] - 8 * lk[j - 1] + 8 * lk[j + 1] - lk[j + 2]) / (12 * h),
          dd =
            (-lk[j - 2] +
              16 * lk[j - 1] -
              30 * lk[j] +
              16 * lk[j + 1] -
              lk[j + 2]) /
            (12 * h * h);
        base[i] = dd + (0.5 + d) ** 2 + l * (l + 1);
      }
    }
    const y = new Float64Array(n),
      f = new Float64Array(n);
    let lo = 0,
      // in a box a level may lie a little above zero while the atom settles
      hi = r[n - 1] < 30 ? 4 : 0;
    for (let i = 0; i < n; i++)
      lo = Math.min(lo, V[i] + (k[i] * (l + 0.5) ** 2) / (2 * r[i] * r[i]));
    let e = guess < 0 ? guess : Math.max(lo / 2, -1),
      R = null;
    for (let it = 0; it < 200; it++) {
      let turn = -1;
      for (let i = 0; i < n; i++) {
        f[i] = base[i] + (2 * r[i] * r[i] * (V[i] - e)) / k[i];
        if (f[i] < 0) turn = i;
      }
      if (turn < 5) {
        lo = e;
        e = (lo + hi) / 2;
        if (hi - lo < 1e-9) return null;
        continue;
      }
      turn = Math.min(turn, r[n - 1] < 30 ? n - Math.round(0.5 / h) : n - 6);
      const c = (h * h) / 12,
        w = (i) => 1 - c * f[i];
      y[0] = 1e-12;
      y[1] = y[0] * Math.exp(h * Math.sqrt(Math.max(f[0], 1e-6)));
      let got = 0;
      for (let i = 1; i < turn; i++) {
        y[i + 1] = ((12 - 10 * w(i)) * y[i] - w(i - 1) * y[i - 1]) / w(i + 1);
        if (y[i + 1] * y[i] < 0) got++;
        if (Math.abs(y[i + 1]) > 1e200)
          for (let j = 0; j <= i + 1; j++) y[j] *= 1e-200;
      }
      if (got !== nodes) {
        got > nodes ? (hi = e) : (lo = e);
        e = (lo + hi) / 2;
        if (hi - lo < 1e-12) return null;
        continue;
      }
      const at = y[turn];
      // where the tail is negligible
      let end = n - 1,
        S = 0;
      for (let i = turn; i < n; i++) {
        S += h * Math.sqrt(Math.max(0, f[i]));
        if (S > 45) {
          end = i;
          break;
        }
      }
      y.fill(0, end + 1);
      y[end] = 1e-20;
      y[end - 1] = y[end] * Math.exp(h * Math.sqrt(Math.max(1e-6, f[end])));
      if (end === n - 1) {
        y[end] = 0; // a wall at the edge of the grid
        y[end - 1] = 1e-20;
      }
      for (let i = end - 1; i > turn; i--)
        y[i - 1] = ((12 - 10 * w(i)) * y[i] - w(i + 1) * y[i + 1]) / w(i - 1);
      const s = at / y[turn];
      for (let i = turn; i <= end; i++) y[i] *= s;
      let N = 0;
      const g = new Float64Array(n);
      for (let i = 0; i < n; i++) g[i] = (y[i] * y[i] * r[i] * r[i]) / k[i];
      N = quad(g, h);
      // Cooley's correction from the kink where the two halves meet
      const i = turn,
        kink =
          w(i + 1) * y[i + 1] + w(i - 1) * y[i - 1] - (12 - 10 * w(i)) * y[i],
        de = (-kink * y[i]) / (2 * h * N);
      if (de > 0) lo = Math.max(lo, e);
      else hi = Math.min(hi, e);
      const next = e + de;
      if (Math.abs(de) < 1e-11 * Math.max(1, Math.abs(e))) {
        R = new Float64Array(n);
        const q = 1 / Math.sqrt(N);
        for (let j = 0; j < n; j++) R[j] = (q * y[j]) / Math.sqrt(k[j] * r[j]);
        return { e: next, R, l, n: nodes + l + 1 };
      }
      e = next > lo && next < hi ? next : (lo + hi) / 2;
    }
    return null;
  }

  /** shells in the order they fill (Madelung), each [n, l] */
  const ORDER = [];
  for (let s = 1; s <= 8; s++)
    for (let l = Math.floor((s - 1) / 2); l >= 0; l--) ORDER.push([s - l, l]);
  function madelung(N) {
    const out = [];
    for (const [n, l] of ORDER) {
      if (N <= 0) break;
      const f = Math.min(N, 4 * l + 2);
      out.push({ n, l, f });
      N -= f;
    }
    return out;
  }
  /**
   * The atom, made self-consistent. conf: [{n, l, f}] or left out, and then the
   * open shells share their electrons so that the lowest levels are full.
   */
  function atom(Z, opt = {}) {
    const { q = 0, rel = Z > 18, conf, wall, tol = 1e-8 } = opt,
      G = mesh(Z, opt.points ?? 1200, wall ?? 40),
      { r, h, n } = G,
      N = Z - q;
    let occ = (conf ?? madelung(N)).map((o) => ({ ...o }));
    const Vn = r.map((x) => -Z / x);
    // Thomas–Fermi start
    let V = r.map((x) => {
      const t = x * Math.cbrt(Z) * 1.1295;
      const u = Math.sqrt(t);
      const phi =
        1 /
        (1 +
          0.02747 * u +
          t *
            (1.243 - 0.1486 * u + t * (0.2302 + 0.007298 * u + 0.006944 * t)));
      return -Math.max(Z * phi, 1 + q) / x;
    });
    const out = [0, 0, 0];
    let E = 0,
      orb = [],
      rho,
      past = [];
    for (let it = 0; it < 200; it++) {
      orb = occ.map((o, i) => {
        const b = bound(G, V, o.l, o.n - o.l - 1, rel, orb[i]?.e);
        return b && { ...b, f: o.f };
      });
      if (orb.some((o) => !o)) return null;
      rho = new Float64Array(n);
      let sum = 0;
      for (const o of orb) {
        sum += o.f * o.e;
        for (let i = 0; i < n; i++)
          rho[i] += (o.f * o.R[i] * o.R[i]) / (4 * Math.PI);
      }
      const vh = hartree(G, rho),
        vx = new Float64Array(n),
        W = new Float64Array(n),
        a = new Float64Array(n),
        b = new Float64Array(n),
        c = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        xc(rho[i] / 2, rho[i] / 2, out);
        vx[i] = out[1];
        W[i] = Vn[i] + vh[i] + vx[i];
        const m = 4 * Math.PI * rho[i] * r[i] ** 3;
        a[i] = m * V[i];
        b[i] = m * (Vn[i] + vh[i] / 2);
        c[i] = m * out[0];
      }
      const kin = sum - quad(a, h),
        E1 = kin + quad(b, h) + quad(c, h);
      // Anderson mixing on r·V
      const F = W.map((w, i) => (w - V[i]) * r[i]);
      past.push([V.map((v, i) => v * r[i]), F]);
      if (past.length > 6) past.shift();
      const err = Math.sqrt(
        quad(
          F.map((x, i) => x * x * r[i]),
          h
        )
      );
      if (err < tol) {
        E = E1;
        break;
      }
      const next = anderson(past, 0.35);
      V = next.map((x, i) => x / r[i]);
      E = E1;
    }
    return { Z, q, G, V, rho, orb, E, occ, rel };
  }
  /** the next guess from the last few: the mix whose error is smallest */
  function anderson(past, mix) {
    const m = past.length - 1,
      [x, F] = past[m];
    const A = [],
      y = [];
    const dot = (a, b) => {
      let s = 0;
      for (let i = 0; i < a.length; i++) s += a[i] * b[i];
      return s;
    };
    const dF = [],
      dX = [];
    for (let i = 0; i < m; i++) {
      dF.push(F.map((v, j) => v - past[i][1][j]));
      dX.push(x.map((v, j) => v - past[i][0][j]));
    }
    for (let i = 0; i < m; i++) {
      A.push(dF.map((d) => dot(dF[i], d)));
      A[i][i] *= 1 + 1e-10;
      y.push(dot(dF[i], F));
    }
    const c = solve(A, y);
    return x.map((v, j) => {
      let s = v + mix * F[j];
      for (let i = 0; i < m; i++) s -= c[i] * (dX[i][j] + mix * dF[i][j]);
      return s;
    });
  }
  function solve(A, b) {
    const n = b.length;
    A = A.map((r, i) => [...r, b[i]]);
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let j = i + 1; j < n; j++)
        if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      [A[i], A[p]] = [A[p], A[i]];
      if (!A[i][i]) continue;
      for (let j = i + 1; j < n; j++) {
        const k = A[j][i] / A[i][i];
        for (let c = i; c <= n; c++) A[j][c] -= k * A[i][c];
      }
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let s = A[i][n];
      for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j];
      x[i] = A[i][i] ? s / A[i][i] : 0;
    }
    return x;
  }
  return {
    atom,
    xc,
    mesh,
    quad,
    hartree,
    bound,
    madelung,
    anderson,
    solve,
    CL,
  };
})();
if (typeof module !== "undefined") module.exports = DFTAtom;
