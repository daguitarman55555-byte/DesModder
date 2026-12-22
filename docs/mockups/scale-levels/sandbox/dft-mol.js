/*
 * Molecules from first principles: spin-polarised Kohn–Sham density functional
 * theory with every electron, in atomic units. Nothing here knows what compounds
 * exist. Input: nuclear charges and places. Output: the energy and the electrons.
 *
 * After Delley's DMol (J. Chem. Phys. 92, 508, 1990): the orbitals are sums of
 * numerical atomic orbitals, integrals run over Becke's fuzzy cells, and the
 * electrostatic potential comes from each cell's multipoles. All energies are
 * differences from the free atoms, so the huge core energies cancel first.
 */
const DFTMol = (() => {
  const A = typeof DFTAtom !== "undefined" ? DFTAtom : require("./dft-atom.js");
  const PI4 = 4 * Math.PI;

  // ------------------------------------------------------ real spherical harmonics
  const NORM = [];
  for (let l = 0; l <= 8; l++) {
    NORM.push([]);
    for (let m = 0; m <= l; m++) {
      let f = 1;
      for (let i = l - m + 1; i <= l + m; i++) f *= i;
      NORM[l].push(Math.sqrt((((2 * l + 1) / PI4) * (m ? 2 : 1)) / f));
    }
  }
  // the same functions climb in l by Ȳ(l+1) = z·UP·Ȳ(l) − DOWN·Ȳ(l−1), already normalised;
  // laid out in the order ylm walks them, for the largest L
  const TOP = 8,
    UP = new Float64Array((TOP + 1) ** 2),
    DOWN = new Float64Array((TOP + 1) ** 2),
    FIRST = new Float64Array(TOP + 1);
  for (let m = 0, pmm = 1; m <= TOP; pmm *= 2 * m + 1, m++) {
    FIRST[m] = NORM[m][m] * pmm;
    for (let l = m; l < TOP; l++) {
      const k = m * (TOP + 1) + l,
        q = NORM[l + 1][m] / (l - m + 1);
      UP[k] = ((2 * l + 1) * q) / NORM[l][m];
      if (l > m) DOWN[k] = ((l + m) * q) / NORM[l - 1][m];
    }
  }
  /** Y_lm for l ≤ L at the unit vector (x, y, z), at l² + l + m */
  function ylm(L, x, y, z, out) {
    let c = 1,
      s = 0;
    for (let m = 0; m <= L; m++) {
      let p0 = 0,
        p1 = FIRST[m];
      for (let l = m, k = m * (TOP + 1) + m; l <= L; l++, k++) {
        const i = l * l + l;
        if (m) out[i - m] = p1 * s;
        out[i + m] = p1 * c;
        const p2 = UP[k] * z * p1 - DOWN[k] * p0;
        p0 = p1;
        p1 = p2;
      }
      const t = c * x - s * y;
      s = s * x + c * y;
      c = t;
    }
    return out;
  }
  /** all of them for one direction of the grid, worked out once */
  const harmonics = (q) =>
    (q.Y ??= ylm(TOP, q[0], q[1], q[2], new Float64Array((TOP + 1) ** 2)));
  function gaussLegendre(n) {
    const x = [],
      w = [];
    for (let i = 0; i < n; i++) {
      let t = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5)),
        d;
      for (let k = 0; k < 50; k++) {
        let a = 1,
          b = t;
        for (let j = 2; j <= n; j++)
          [a, b] = [b, ((2 * j - 1) * t * b - (j - 1) * a) / j];
        d = (n * (t * b - a)) / (t * t - 1);
        const s = b / d;
        t -= s;
        if (Math.abs(s) < 1e-15) break;
      }
      x.push(t);
      w.push(2 / ((1 - t * t) * d * d));
    }
    return [x, w];
  }
  const spheres = new Map();
  /** directions and weights exact for l ≤ 2n − 1 */
  function sphere(n) {
    if (spheres.has(n)) return spheres.get(n);
    const [x, w] = gaussLegendre(n),
      out = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 2 * n; j++) {
        const f = ((j + 0.25 + 0.5 * (i % 2)) * Math.PI) / n,
          s = Math.sqrt(1 - x[i] ** 2);
        out.push([
          s * Math.cos(f),
          s * Math.sin(f),
          x[i],
          (w[i] * Math.PI) / n,
        ]);
      }
    spheres.set(n, out);
    return out;
  }

  // ------------------------------------------------------ an element's data, once
  /** four-point interpolation on a grid even in ln r */
  function at(f, G, r) {
    const u = Math.log(r / G.r[0]) / G.h;
    if (u <= 0) return f[0];
    if (u >= G.n - 1) return 0;
    const i = Math.max(1, Math.min(G.n - 3, Math.floor(u))),
      t = u - i;
    return (
      (-t * (t - 1) * (t - 2) * f[i - 1]) / 6 +
      ((t + 1) * (t - 1) * (t - 2) * f[i]) / 2 -
      ((t + 1) * t * (t - 2) * f[i + 1]) / 2 +
      ((t + 1) * t * (t - 1) * f[i + 2]) / 6
    );
  }
  const WALL = 14;
  const peak = (G, R) => {
    let b = 0,
      k = 0;
    for (let i = 0; i < G.n; i++) {
      const v = (R[i] * G.r[i]) ** 2;
      if (v > b) [b, k] = [v, i];
    }
    return G.r[k];
  };
  const isValence = (o, orb) => {
    const top = Math.max(...orb.filter((x) => x.l < 2).map((x) => x.n));
    return (
      o.n === top ||
      (o.l === 2 && o.n === top - 1 && o.e > -0.7) ||
      (o.l === 3 && o.e > -0.7)
    );
  };
  const elements = new Map();
  function element(Z, alone = false) {
    // H⁻ is twice as wide as H: a lone hydrogen gets one soft function for it
    const soft = alone && Z === 1,
      key = soft ? "H alone" : Z;
    if (elements.has(key)) return elements.get(key);
    const rel = Z > 18,
      a = A.atom(Z, { rel, wall: WALL }),
      { G, V, orb, rho } = a,
      fns = [];
    // an orbital and its kinetic energy density, Tχ = (ε − V)χ
    const add = (R, l, e, V, occ = 0) =>
      fns.push({ R, l, T: R.map((x, i) => (e - V[i]) * x), occ });
    for (const o of orb) add(o.R, o.l, o.e, V, o.f);
    const val = orb.filter((o) => isValence(o, orb));
    let nv = 0;
    for (const o of val) nv += o.f;
    if (Z > 1) {
      // the ion's orbitals are tighter: a second size for every valence shell
      const conf = orb.map(({ n, l, f }) => ({ n, l, f }));
      let q = Math.min(2, nv);
      if (Z === 2) q = 1;
      let left = q;
      for (const o of [...conf].sort((x, y) => y.n - x.n || y.l - x.l)) {
        const t = Math.min(left, o.f);
        o.f -= t;
        left -= t;
      }
      const ion = A.atom(Z, { rel, wall: WALL, q, conf });
      for (const o of val) {
        const i = A.bound(ion.G, ion.V, o.l, o.n - o.l - 1, rel);
        if (i) add(i.R, o.l, i.e, ion.V);
      }
      const ls = new Set(val.map((o) => o.l)),
        top = Math.max(...val.map((o) => o.n));
      if (!ls.has(1) && Z > 2) {
        const i = A.bound(ion.G, ion.V, 1, top - 2, rel);
        if (i) add(i.R, 1, i.e, ion.V);
      }
    }
    const hydrogenic = (l, z) => {
      const n = l + 1,
        R = G.r.map((r) => r ** l * Math.exp((-z * r) / n));
      let s = A.quad(
        R.map((x, i) => x * x * G.r[i] ** 3),
        G.h
      );
      s = 1 / Math.sqrt(s);
      add(
        R.map((x) => x * s),
        l,
        (-z * z) / (2 * n * n),
        G.r.map((r) => -z / r)
      );
    };
    if (Z === 1) hydrogenic(0, 1.4);
    if (soft) hydrogenic(0, 0.5);
    const outer = val.filter((o) => o.l < 2).at(-1),
      rp = peak(G, outer.R),
      lp = Math.min(3, Math.max(...val.map((o) => o.l), Z > 2 ? 1 : 0) + 1);
    // functions of the next l let the atom lean; two sizes suit every row
    for (const k of Z > 2 ? [1, 1.8] : [1.5])
      hydrogenic(lp, (lp + 1) ** 2 / (k * rp));
    // the electrostatic potential of the neutral atom, felt by an electron
    const vh = A.hartree(G, rho),
      es = vh.map((v, i) => (v - Z / G.r[i]) * G.r[i]);
    // how its spins line up when it is free: Hund's first rule
    let odd = 0;
    for (const o of orb) odd += Math.min(o.f, 4 * o.l + 2 - o.f);
    const X = {
      Z,
      G,
      fns,
      rho,
      es,
      rp,
      orb,
      nv,
      pol: odd / Z,
      core: Z - nv,
      E: a.E,
    };
    X.nb = fns.reduce((s, f) => s + 2 * f.l + 1, 0);
    X.lm = Math.max(...fns.map((f) => f.l));
    elements.set(key, X);
    return X;
  }

  // ------------------------------------------------------ dense symmetric matrices
  /** eigenvalues ascending and vectors (rows) of a symmetric matrix */
  function eigh(M, n) {
    const z = Float64Array.from(M),
      d = new Float64Array(n),
      e = new Float64Array(n);
    for (let i = n - 1; i > 0; i--) {
      const l = i - 1;
      let h = 0,
        scale = 0;
      if (l > 0) {
        for (let k = 0; k <= l; k++) scale += Math.abs(z[i * n + k]);
        if (scale === 0) e[i] = z[i * n + l];
        else {
          for (let k = 0; k <= l; k++) {
            z[i * n + k] /= scale;
            h += z[i * n + k] ** 2;
          }
          let f = z[i * n + l];
          const g = f >= 0 ? -Math.sqrt(h) : Math.sqrt(h);
          e[i] = scale * g;
          h -= f * g;
          z[i * n + l] = f - g;
          f = 0;
          for (let j = 0; j <= l; j++) {
            z[j * n + i] = z[i * n + j] / h;
            let g = 0;
            for (let k = 0; k <= j; k++) g += z[j * n + k] * z[i * n + k];
            for (let k = j + 1; k <= l; k++) g += z[k * n + j] * z[i * n + k];
            e[j] = g / h;
            f += e[j] * z[i * n + j];
          }
          const hh = f / (h + h);
          for (let j = 0; j <= l; j++) {
            const f = z[i * n + j],
              g = (e[j] -= hh * f);
            for (let k = 0; k <= j; k++)
              z[j * n + k] -= f * e[k] + g * z[i * n + k];
          }
        }
      } else e[i] = z[i * n + l];
      d[i] = h;
    }
    d[0] = e[0] = 0;
    for (let i = 0; i < n; i++) {
      if (d[i])
        for (let j = 0; j < i; j++) {
          let g = 0;
          for (let k = 0; k < i; k++) g += z[i * n + k] * z[k * n + j];
          for (let k = 0; k < i; k++) z[k * n + j] -= g * z[k * n + i];
        }
      d[i] = z[i * n + i];
      z[i * n + i] = 1;
      for (let j = 0; j < i; j++) z[j * n + i] = z[i * n + j] = 0;
    }
    // columns to rows, so that the rotations run along memory
    const v = new Float64Array(n * n);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) v[j * n + i] = z[i * n + j];
    for (let i = 1; i < n; i++) e[i - 1] = e[i];
    e[n - 1] = 0;
    for (let l = 0; l < n; l++)
      for (let it = 0; it < 60; it++) {
        let m = l;
        for (; m < n - 1; m++) {
          const dd = Math.abs(d[m]) + Math.abs(d[m + 1]);
          if (Math.abs(e[m]) <= 1.2e-16 * dd) break;
        }
        if (m === l) break;
        let g = (d[l + 1] - d[l]) / (2 * e[l]),
          r = Math.hypot(g, 1);
        g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
        let s = 1,
          c = 1,
          p = 0,
          i = m - 1;
        for (; i >= l; i--) {
          let f = s * e[i];
          const b = c * e[i];
          e[i + 1] = r = Math.hypot(f, g);
          if (r === 0) {
            d[i + 1] -= p;
            e[m] = 0;
            break;
          }
          s = f / r;
          c = g / r;
          g = d[i + 1] - p;
          r = (d[i] - g) * s + 2 * c * b;
          p = s * r;
          d[i + 1] = g + p;
          g = c * r - b;
          const x = (i + 1) * n,
            y = i * n;
          for (let k = 0; k < n; k++) {
            f = v[x + k];
            v[x + k] = s * v[y + k] + c * f;
            v[y + k] = c * v[y + k] - s * f;
          }
        }
        if (r === 0 && i >= l) continue;
        d[l] -= p;
        e[l] = g;
        e[m] = 0;
      }
    const idx = [...d.keys()].sort((a, b) => d[a] - d[b]),
      V = new Float64Array(n * n);
    idx.forEach((i, k) => V.set(v.subarray(i * n, i * n + n), k * n));
    return [Float64Array.from(idx, (i) => d[i]), V];
  }
  function mul(X, Y, a, b, c) {
    const R = new Float64Array(a * c);
    for (let i = 0; i < a; i++)
      for (let k = 0; k < b; k++) {
        const x = X[i * b + k];
        if (x) for (let j = 0; j < c; j++) R[i * c + j] += x * Y[k * c + j];
      }
    return R;
  }
  const trans = (X, a, b) => {
    const R = new Float64Array(a * b);
    for (let i = 0; i < a; i++)
      for (let j = 0; j < b; j++) R[j * a + i] = X[i * b + j];
    return R;
  };
  const dot = (a, b) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  };

  // ------------------------------------------------------ the molecule on its grid
  /** atoms: [[Z, x, y, z]] in bohr */
  function setup(atoms, { nr = 45, na = 13, L = 5 } = {}) {
    const els = atoms.map((a) => element(a[0], atoms.length === 1)),
      NA = atoms.length,
      far = (i, j) =>
        Math.hypot(
          atoms[i][1] - atoms[j][1],
          atoms[i][2] - atoms[j][2],
          atoms[i][3] - atoms[j][3]
        ),
      px = [],
      py = [],
      pz = [],
      wt = [],
      part = [],
      // the direction each point has from its own atom, and which atom that is
      way = [],
      home = [],
      shells = [];
    const Rij = atoms.map((_, i) => atoms.map((_, j) => far(i, j)));
    // where the wall between two cells stands: by the atoms' own sizes
    const shift = atoms.map((_, i) =>
      atoms.map((_, j) => {
        if (i === j) return 0;
        const x = Math.sqrt(els[i].rp / els[j].rp),
          u = (x - 1) / (x + 1);
        return Math.max(-0.45, Math.min(0.45, u / (u * u - 1 || 1)));
      })
    );
    const d = new Float64Array(NA),
      P = new Float64Array(NA);
    const cell = (x, y, z, own) => {
      for (let i = 0; i < NA; i++) {
        d[i] = Math.hypot(x - atoms[i][1], y - atoms[i][2], z - atoms[i][3]);
        P[i] = 1;
      }
      for (let i = 1; i < NA; i++)
        for (let j = 0; j < i; j++) {
          let m = (d[i] - d[j]) / Rij[i][j];
          m += shift[i][j] * (1 - m * m);
          for (let k = 0; k < 3; k++) m = 1.5 * m - 0.5 * m * m * m;
          P[i] *= 0.5 * (1 - m);
          P[j] *= 0.5 * (1 + m);
        }
      let s = 0;
      for (let i = 0; i < NA; i++) s += P[i];
      return P[own] / s;
    };
    for (let A0 = 0; A0 < NA; A0++) {
      const el = els[A0],
        n = nr + Math.round(6 * Math.log2(1 + el.Z / 10)),
        size = Math.max(0.5, el.rp),
        list = [];
      for (let k = 1; k <= n; k++) {
        const t = (k * Math.PI) / (n + 1),
          x = Math.cos(t),
          // Treutler and Ahlrichs' map, M4
          ln = Math.log(2 / (1 - x)) / Math.LN2,
          r = size * (1 + x) ** 0.6 * ln,
          dr =
            size *
            ((0.6 * ln) / (1 + x) ** 0.4 +
              (1 + x) ** 0.6 / ((1 - x) * Math.LN2)),
          wr = (Math.PI / (n + 1)) * Math.sin(t) * dr * r * r;
        if (r > WALL) continue;
        const pts = sphere(
            // dense where atoms meet, sparse near the nucleus and far out
            r < 0.25 * size
              ? 4
              : r < 0.5 * size
                ? 7
                : r < size || r > 5 * size
                  ? na - 4
                  : na
          ),
          first = px.length,
          mine = [];
        for (const q of pts) {
          const X = atoms[A0][1] + r * q[0],
            Y = atoms[A0][2] + r * q[1],
            Zz = atoms[A0][3] + r * q[2],
            p = NA > 1 ? cell(X, Y, Zz, A0) : 1;
          // a point that is all but wholly another atom's says nothing
          if (p < 1e-9) continue;
          mine.push(q);
          px.push(X);
          py.push(Y);
          pz.push(Zz);
          wt.push(p * wr * q[3]);
          part.push(p);
          way.push(q);
          home.push(A0);
        }
        list.push({ k, r, first, pts: mine });
      }
      shells.push({ list, n, size });
    }
    const np = px.length,
      nb = els.reduce((s, e) => s + e.nb, 0),
      rhoA = els.map(() => new Float64Array(np)),
      vA = els.map(() => new Float64Array(np)),
      rs = els.map(() => new Float64Array(np));
    els.forEach((el, a) => {
      const [, X0, Y0, Z0] = atoms[a];
      for (let p = 0; p < np; p++) {
        const r = Math.max(
          1e-9,
          Math.hypot(px[p] - X0, py[p] - Y0, pz[p] - Z0)
        );
        rs[a][p] = r;
        if (r >= WALL) continue;
        rhoA[a][p] = at(el.rho, el.G, r);
        vA[a][p] = at(el.es, el.G, r) / r;
      }
    });
    const w = Float64Array.from(wt),
      v0 = new Float64Array(np),
      rho0 = new Float64Array(np),
      m0 = new Float64Array(np);
    els.forEach((el, a) => {
      for (let p = 0; p < np; p++) {
        v0[p] += vA[a][p];
        rho0[p] += rhoA[a][p];
      }
    });
    const M = {
      atoms,
      // which atom each function belongs to
      own: els.flatMap((e, a) => new Array(e.nb).fill(a)),
      els,
      np,
      nb,
      w,
      px,
      py,
      pz,
      part: Float64Array.from(part),
      way,
      home,
      shells,
      rs,
      rhoA,
      v0,
      rho0,
      m0,
      L,
      N: atoms.reduce((s, a) => s + a[0], 0),
    };
    // overlap and kinetic energy
    [M.S, M.T] = basis(M);
    // the free atoms put together: their occupations, spins as if free
    M.P0 = new Float64Array(nb * nb);
    M.Pm = new Float64Array(nb * nb);
    let c = 0;
    els.forEach((el) => {
      for (const f of el.fns) {
        const k = 2 * f.l + 1,
          o = f.occ / k;
        for (let m = 0; m < k; m++, c++) {
          M.P0[c * nb + c] = o;
          M.Pm[c * nb + c] = Math.min(o, 2 - o);
        }
      }
    });
    // electrostatics and exchange–correlation of the atoms brought together
    let pair = 0,
      x0 = 0;
    const o = [0, 0, 0];
    for (let a = 0; a < NA; a++)
      for (let p = 0; p < np; p++) {
        const n = rhoA[a][p];
        if (!n) continue;
        pair += 0.5 * w[p] * n * (v0[p] - vA[a][p]);
        x0 += w[p] * n * A.xc(n / 2, n / 2, o)[0];
      }
    for (let a = 0; a < NA; a++)
      for (let b = 0; b < NA; b++)
        if (a !== b && Rij[a][b] < WALL)
          pair -=
            (0.5 * els[a].Z * at(els[b].es, els[b].G, Rij[a][b])) / Rij[a][b];
    M.pair = pair;
    M.x0 = x0;
    M.t0 = dot(M.P0, M.T);
    return M;
  }
  // points worked on at a time, few enough for all functions to stay in the cache
  const BLOCK = 256,
    LINE = 8 * BLOCK;
  /**
   * The two inner loops, two numbers at once (WebAssembly SIMD, put together here
   * byte by byte). gram: eight sums ∫ g x, two rows of g against four of x.
   * mix: y += c₀x₀ + c₁x₁ + c₂x₂ + c₃x₃.
   */
  const FAST = (() => {
    const leb = (n) => {
        const o = [];
        do {
          const b = n & 127;
          n >>= 7;
          o.push(n ? b | 128 : b);
        } while (n);
        return o;
      },
      get = (i) => [0x20, i],
      set = (i) => [0x21, i],
      simd = (op) => [0xfd, ...leb(op)],
      load = (off, op = 0) => [...simd(op), op ? 3 : 4, ...leb(off)],
      store = (off) => [...simd(11), 4, ...leb(off)],
      ADD = simd(240),
      MUL = simd(242),
      at = (base, p) => [...get(base), ...get(p), 0x6a],
      loop = (p, body) => [
        ...[0x03, 0x40],
        ...body,
        ...get(p),
        ...[
          0x41,
          16,
          0x6a,
          0x22,
          p,
          0x41,
          ...[0x80, 0x10],
          0x49,
          0x0d,
          0,
          0x0b,
        ],
      ];
    // locals: 0 g, 1 x, 2 out, 3 p, 4–11 sums, 12 13 the rows of g, 14 one of x
    const gram = [
      ...loop(3, [
        ...at(0, 3),
        ...load(0),
        ...set(12),
        ...at(0, 3),
        ...load(LINE),
        ...set(13),
        ...[0, 1, 2, 3].flatMap((k) => [
          ...at(1, 3),
          ...load(k * LINE),
          ...set(14),
          ...[0, 1].flatMap((q) => [
            ...get(4 + 4 * q + k),
            ...get(12 + q),
            ...get(14),
            ...MUL,
            ...ADD,
            ...set(4 + 4 * q + k),
          ]),
        ]),
      ]),
      ...Array.from({ length: 8 }, (_, k) => [
        ...get(2),
        ...get(4 + k),
        ...store(16 * k),
      ]).flat(),
    ];
    // locals: 0 c, 1 x, 2 y, 3 p, 4–7 the coefficients
    const mix = [
      ...[0, 1, 2, 3].flatMap((k) => [
        ...get(0),
        ...load(8 * k, 10),
        ...set(4 + k),
      ]),
      ...loop(3, [
        ...at(2, 3),
        ...at(2, 3),
        ...load(0),
        ...[0, 1, 2, 3].flatMap((k) => [
          ...at(1, 3),
          ...load(k * LINE),
          ...get(4 + k),
          ...MUL,
          ...ADD,
        ]),
        ...store(0),
      ]),
    ];
    const part = (id, b) => [id, ...leb(b.length), ...b],
      code = (vecs, b) => {
        const f = [2, 1, 0x7f, vecs, 0x7b, ...b, 0x0b];
        return [...leb(f.length), ...f];
      },
      word = (t) => [t.length, ...[...t].map((c) => c.charCodeAt(0))],
      bytes = [
        ...[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0],
        ...part(1, [1, 0x60, 3, 0x7f, 0x7f, 0x7f, 0]),
        ...part(3, [2, 0, 0]),
        ...part(5, [1, 0, 32]),
        ...part(7, [
          ...[3, ...word("mem"), 2, 0],
          ...[...word("gram"), 0, 0],
          ...[...word("mix"), 0, 1],
        ]),
        ...part(10, [2, ...code(11, gram), ...code(4, mix)]),
      ];
    return new WebAssembly.Instance(
      new WebAssembly.Module(new Uint8Array(bytes))
    ).exports;
  })();
  // The memory: scraps, two lines, room for one block of products, then every basis
  // function on every point, block by block. It holds one molecule at a time and is
  // used again for the next, which spares the computer from finding it anew.
  let held = null;
  const LINE1 = 32,
    G = LINE1 + 2 * BLOCK,
    wide = (nb) => 4 * Math.ceil(nb / 4) * BLOCK,
    view = () => new Float64Array(FAST.mem.buffer);
  /** adds ∫ g x over one block; X where its functions start */
  function sums(F, X, nb, H, half) {
    for (let i = 0; i < nb; i += 2) {
      const end = half ? Math.min(nb, i + 2) : nb;
      for (let j = 0; j < end; j += 4) {
        FAST.gram(8 * (G + i * BLOCK), 8 * (X + j * BLOCK), 0);
        const m = Math.min(4, nb - j);
        for (let q = 0; q < m; q++) {
          H[i * nb + j + q] += F[2 * q] + F[2 * q + 1];
          if (i + 1 < nb) H[i * nb + nb + j + q] += F[8 + 2 * q] + F[9 + 2 * q];
        }
      }
    }
  }
  const even = (H, nb) => {
    for (let i = 0; i < nb; i++)
      for (let j = 0; j < i; j++)
        H[i * nb + j] = H[j * nb + i] = (H[i * nb + j] + H[j * nb + i]) / 2;
    return H;
  };
  /** all functions on all points, with their overlaps and kinetic energies */
  function basis(M) {
    const { atoms, els, nb, np, w, px, py, pz, rs, way, home } = M,
      size = wide(nb),
      blocks = Math.ceil(np / BLOCK),
      need = 8 * (G + 2 * size + blocks * size) - FAST.mem.buffer.byteLength;
    if (need > 0) FAST.mem.grow(Math.ceil(need / 65536));
    const F = view(),
      S = new Float64Array(nb * nb),
      T = new Float64Array(nb * nb),
      t = new Float64Array(size),
      y = new Float64Array(81);
    held = M;
    for (let b = 0; b < blocks; b++) {
      const p0 = b * BLOCK,
        n = Math.min(BLOCK, np - p0),
        X = G + 2 * size + b * size;
      F.fill(0, X, X + size);
      t.fill(0);
      let base = 0;
      els.forEach((el, a) => {
        const [, X0, Y0, Z0] = atoms[a],
          { r, h, n: N } = el.G,
          lm = el.lm;
        for (let p = 0; p < n; p++) {
          const d = rs[a][p0 + p];
          if (d >= WALL) continue;
          const Y =
            home[p0 + p] === a
              ? harmonics(way[p0 + p])
              : ylm(
                  lm,
                  (px[p0 + p] - X0) / d,
                  (py[p0 + p] - Y0) / d,
                  (pz[p0 + p] - Z0) / d,
                  y
                );
          const u = Math.max(0, Math.log(d / r[0]) / h),
            i = Math.max(1, Math.min(N - 3, Math.floor(u))),
            q = u - i,
            c0 = (-q * (q - 1) * (q - 2)) / 6,
            c1 = ((q + 1) * (q - 1) * (q - 2)) / 2,
            c2 = (-(q + 1) * q * (q - 2)) / 2,
            c3 = ((q + 1) * q * (q - 1)) / 6;
          let c = base * BLOCK + p;
          for (const f of el.fns) {
            const R =
                c0 * f.R[i - 1] +
                c1 * f.R[i] +
                c2 * f.R[i + 1] +
                c3 * f.R[i + 2],
              K =
                c0 * f.T[i - 1] +
                c1 * f.T[i] +
                c2 * f.T[i + 1] +
                c3 * f.T[i + 2],
              l2 = f.l * f.l;
            for (let m = 0; m < 2 * f.l + 1; m++, c += BLOCK) {
              F[X + c] = R * Y[l2 + m];
              t[c] = K * Y[l2 + m];
            }
          }
        }
        base += el.nb;
      });
      for (let i = 0; i < nb; i++)
        for (let p = 0, o = i * BLOCK; p < BLOCK; p++)
          F[G + o + p] = p < n ? w[p0 + p] * F[X + o + p] : 0;
      sums(F, X, nb, S, true);
      for (let i = 0; i < nb; i++)
        for (let p = 0, o = i * BLOCK; p < BLOCK; p++)
          F[G + o + p] = p < n ? w[p0 + p] * t[o + p] : 0;
      sums(F, X, nb, T, false);
    }
    for (let i = 0; i < nb; i++)
      for (let j = 0; j < i; j++) S[j * nb + i] = S[i * nb + j];
    return [S, even(T, nb)];
  }
  /** ∫ χᵢ v χⱼ */
  function matrix(M, v) {
    if (held !== M) basis(M);
    const { nb, np, w } = M,
      size = wide(nb),
      F = view(),
      k = new Float64Array(BLOCK),
      H = new Float64Array(nb * nb);
    for (let p0 = 0, X = G + 2 * size; p0 < np; p0 += BLOCK, X += size) {
      for (let p = 0; p < BLOCK; p++)
        k[p] = p0 + p < np ? w[p0 + p] * v[p0 + p] : 0;
      for (let i = 0; i < nb; i++)
        for (let p = 0, g = G + i * BLOCK, x = X + i * BLOCK; p < BLOCK; p++)
          F[g + p] = k[p] * F[x + p];
      sums(F, X, nb, H, true);
    }
    for (let i = 0; i < nb; i++)
      for (let j = 0; j < i; j++) H[j * nb + i] = H[i * nb + j];
    return H;
  }
  /** the density of orbitals C (rows) with occupations f */
  function density(M, C, f) {
    if (held !== M) basis(M);
    const { nb, np } = M,
      rho = new Float64Array(np),
      size = wide(nb),
      F = view();
    for (let p0 = 0, X = G + 2 * size; p0 < np; p0 += BLOCK, X += size) {
      const n = Math.min(BLOCK, np - p0);
      for (let k = 0; k < f.length; k++) {
        if (f[k] < 1e-10) continue;
        F.fill(0, LINE1, LINE1 + BLOCK);
        for (let i = 0; i < nb; i += 4) {
          for (let q = 0; q < 4; q++) F[q] = i + q < nb ? C[k * nb + i + q] : 0;
          FAST.mix(0, 8 * (X + i * BLOCK), 8 * LINE1);
        }
        for (let p = 0; p < n; p++)
          rho[p0 + p] += f[k] * F[LINE1 + p] * F[LINE1 + p];
      }
    }
    return rho;
  }
  /** Coulomb potential of δ, whose total charge is spread over cells' multipoles */
  function coulomb(M, delta) {
    const { np, L, shells, part, rs, px, py, pz, atoms, way, home } = M,
      out = new Float64Array(np),
      nl = (L + 1) ** 2,
      sum = new Float64Array(nl),
      y = new Float64Array(81);
    // asked again for the same places: keep the harmonics, if they fit in 48 MB
    const far =
        (M.asked = (M.asked ?? 0) + 1) > 1 && np * atoms.length * nl < 6e6,
      fresh = far && !M.far;
    if (fresh) M.far = atoms.map(() => new Float64Array(np * nl));
    M.mom = [];
    M.pots = [];
    shells.forEach(({ list, n, size }, a) => {
      // the density's harmonics on each shell, against the shell's number
      const rl = Array.from({ length: nl }, () => new Float64Array(n + 2));
      for (const { k, first, pts } of list) {
        sum.fill(0);
        for (let i = 0; i < pts.length; i++) {
          const Y = harmonics(pts[i]),
            q = delta[first + i] * part[first + i] * pts[i][3];
          for (let j = 0; j < nl; j++) sum[j] += q * Y[j];
        }
        for (let j = 0; j < nl; j++) rl[j][k] = sum[j];
      }
      // onto a grid even in ln r, where both integrals are easy
      const G = MESH,
        shellOf = (r) => {
          // invert the map by bisection: r falls as k grows
          let lo = 0,
            hi = n + 1;
          for (let i = 0; i < 40; i++) {
            const t = (lo + hi) / 2,
              x = Math.cos((t * Math.PI) / (n + 1)),
              q = (size * (1 + x) ** 0.6 * Math.log(2 / (1 - x))) / Math.LN2;
            q > r ? (lo = t) : (hi = t);
          }
          return (lo + hi) / 2;
        };
      const key = `${n}|${size}`;
      if (!pos.has(key)) pos.set(key, G.r.map(shellOf));
      const u = pos.get(key),
        pot = new Float64Array(G.n * nl);
      const mom = [];
      for (let l = 0; l <= L; l++)
        for (let m = 0; m < 2 * l + 1; m++) {
          const f = rl[l * l + m],
            g = new Float64Array(G.n);
          for (let i = 0; i < G.n; i++) {
            const k = Math.max(1, Math.min(n - 2, Math.floor(u[i]))),
              t = u[i] - k;
            g[i] =
              (-t * (t - 1) * (t - 2) * f[k - 1]) / 6 +
              ((t + 1) * (t - 1) * (t - 2) * f[k]) / 2 -
              ((t + 1) * t * (t - 2) * f[k + 1]) / 2 +
              ((t + 1) * t * (t - 1) * f[k + 2]) / 6;
          }
          const v = new Float64Array(G.n),
            c = PI4 / (2 * l + 1);
          let s = 0,
            prev = 0;
          for (let i = 0; i < G.n; i++) {
            const y = g[i] * G.pow(l + 3)[i];
            if (i) s += (G.h / 2) * (prev + y);
            prev = y;
            v[i] = c * s * G.pow(-l - 1)[i];
          }
          mom.push(c * s);
          s = 0;
          prev = 0;
          for (let i = G.n - 1; i >= 0; i--) {
            const y = g[i] * G.pow(2 - l)[i];
            if (i < G.n - 1) s += (G.h / 2) * (prev + y);
            prev = y;
            v[i] += c * s * G.pow(l)[i];
          }
          for (let i = 0; i < G.n; i++) pot[i * nl + l * l + m] = v[i];
        }
      M.mom.push(mom);
      M.pots.push(pot);
      const [, X, Yy, Z] = atoms[a],
        r = rs[a],
        inv = 1 / G.h,
        l0 = Math.log(G.r[0]);
      for (let p = 0; p < np; p++) {
        const d = r[p];
        let Y = y,
          b = 0;
        if (home[p] === a) Y = harmonics(way[p]);
        else if (far && !fresh) {
          Y = M.far[a];
          b = p * nl;
        } else {
          ylm(L, (px[p] - X) / d, (py[p] - Yy) / d, (pz[p] - Z) / d, y);
          if (fresh) for (let j = 0; j < nl; j++) M.far[a][p * nl + j] = y[j];
        }
        let s = 0;
        const x = (Math.log(d) - l0) * inv;
        if (x >= G.n - 1) {
          let q = 1 / d;
          for (let l = 0; l <= L; l++, q /= d)
            for (let j = l * l; j < (l + 1) ** 2; j++)
              s += mom[j] * q * Y[b + j];
        } else {
          const i = Math.max(1, Math.min(G.n - 3, Math.floor(x))),
            t = x - i,
            a0 = (-t * (t - 1) * (t - 2)) / 6,
            a1 = ((t + 1) * (t - 1) * (t - 2)) / 2,
            a2 = (-(t + 1) * t * (t - 2)) / 2,
            a3 = ((t + 1) * t * (t - 1)) / 6;
          const o = (i - 1) * nl;
          for (let j = 0; j < nl; j++)
            s +=
              Y[b + j] *
              (a0 * pot[o + j] +
                a1 * pot[o + nl + j] +
                a2 * pot[o + 2 * nl + j] +
                a3 * pot[o + 3 * nl + j]);
        }
        out[p] += s;
      }
    });
    return out;
  }
  /** potential energy of an electron at any point, for a solved molecule */
  function potential(M, x, y, z) {
    const { atoms, els, L } = M,
      Y = potential.Y,
      G = MESH;
    let s = 0;
    atoms.forEach(([, X, Q, Z], a) => {
      const d = Math.max(1e-6, Math.hypot(x - X, y - Q, z - Z)),
        el = els[a];
      if (d < WALL) s += at(el.es, el.G, d) / d;
      ylm(L, (x - X) / d, (y - Q) / d, (z - Z) / d, Y);
      const u = Math.log(d / G.r[0]) / G.h;
      if (u >= G.n - 1)
        for (let l = 0, q = 1 / d; l <= L; l++, q /= d)
          for (let j = l * l; j < (l + 1) ** 2; j++)
            s += M.mom[a][j] * q * Y[j];
      else {
        const i = Math.max(0, Math.min(G.n - 2, Math.floor(u))),
          t = Math.max(0, u - i),
          nl = (L + 1) ** 2,
          v = M.pots[a];
        for (let j = 0; j < nl; j++)
          s += Y[j] * ((1 - t) * v[i * nl + j] + t * v[i * nl + nl + j]);
      }
    });
    return s;
  }
  potential.Y = new Float64Array(81);
  /** at points [[x, y, z]]: how much denser the electrons are than in free atoms */
  function gathered(R, pts) {
    const { atoms, els, nb } = R.M,
      out = new Float32Array(pts.length),
      c = new Float64Array(nb),
      Y = new Float64Array(81),
      // valence only: the cores do not change, and would only add noise
      use = [0, 1].flatMap((s) => {
        const f = s ? R.occ.fb : R.occ.fa,
          o = [];
        for (let k = 0; k < f.length; k++)
          if (f[k] > 1e-6)
            o.push([f[k], R.lev[s][1].subarray(k * nb, k * nb + nb)]);
        return o;
      });
    pts.forEach(([x, y, z], p) => {
      let i = 0,
        free = 0;
      els.forEach((el, a) => {
        const dx = x - atoms[a][1],
          dy = y - atoms[a][2],
          dz = z - atoms[a][3],
          r = Math.max(1e-9, Math.hypot(dx, dy, dz));
        if (r >= WALL) {
          c.fill(0, i, i + el.nb);
          i += el.nb;
          return;
        }
        free += at(el.rho, el.G, r);
        ylm(4, dx / r, dy / r, dz / r, Y);
        for (const f of el.fns) {
          const v = at(f.R, el.G, r);
          for (let m = 0; m < 2 * f.l + 1; m++) c[i++] = v * Y[f.l * f.l + m];
        }
      });
      let n = 0;
      for (const [f, C] of use) {
        const v = dot(C, c);
        n += f * v * v;
      }
      out[p] = n - free;
    });
    return out;
  }
  const pos = new Map();
  const MESH = (() => {
    const n = 220,
      a = 1e-4,
      h = Math.log(22 / a) / (n - 1),
      r = Float64Array.from({ length: n }, (_, i) => a * Math.exp(i * h)),
      kept = new Map();
    return {
      n,
      h,
      r,
      /** r to a whole power, worked out once */
      pow(k) {
        let v = kept.get(k);
        if (!v) kept.set(k, (v = r.map((x) => x ** k)));
        return v;
      },
    };
  })();

  /** energy and potentials of a pair of spin densities */
  function functional(M, up, dn, tr) {
    const { np, w, rho0, v0 } = M,
      d = new Float64Array(np),
      va = new Float64Array(np),
      vb = new Float64Array(np),
      o = [0, 0, 0];
    for (let p = 0; p < np; p++) d[p] = up[p] + dn[p] - rho0[p];
    const vd = coulomb(M, d);
    let e = 0,
      x = 0;
    for (let p = 0; p < np; p++) {
      A.xc(up[p], dn[p], o);
      x += w[p] * (up[p] + dn[p]) * o[0];
      e += w[p] * d[p] * (v0[p] + vd[p] / 2);
      va[p] = v0[p] + vd[p] + o[1];
      vb[p] = v0[p] + vd[p] + o[2];
    }
    return { E: tr - M.t0 + M.pair + e + x - M.x0, va, vb, d };
  }

  /** electrons into levels of both spins, a little blurred so that ties share */
  function fill(ea, eb, N, kT) {
    const all = [...ea, ...eb];
    let lo = Math.min(...all) - 1,
      hi = Math.max(...all) + 1;
    const f = (e, m) => {
      const x = (e - m) / kT;
      return x > 40 ? 0 : x < -40 ? 1 : 1 / (1 + Math.exp(x));
    };
    for (let i = 0; i < 100; i++) {
      const m = (lo + hi) / 2;
      let s = 0;
      for (const e of all) s += f(e, m);
      s > N ? (hi = m) : (lo = m);
    }
    const mu = (lo + hi) / 2;
    let TS = 0;
    for (const e of all) {
      const x = f(e, mu);
      if (x > 1e-12 && x < 1 - 1e-12)
        TS -= kT * (x * Math.log(x) + (1 - x) * Math.log(1 - x));
    }
    return {
      mu,
      TS,
      fa: Float64Array.from(ea, (e) => f(e, mu)),
      fb: Float64Array.from(eb, (e) => f(e, mu)),
    };
  }
  function orth(M) {
    const { nb, S } = M,
      [s, U] = eigh(S, nb),
      keep = [];
    for (let i = 0; i < nb; i++) if (s[i] > 1e-5) keep.push(i);
    const X = new Float64Array(keep.length * nb);
    keep.forEach((i, k) => {
      for (let j = 0; j < nb; j++)
        X[k * nb + j] = U[i * nb + j] / Math.sqrt(s[i]);
    });
    return [X, keep.length];
  }
  /**
   * The self-consistent electrons. opt: { charge, spin (start from paired spins
   * when 0), kT, tol, start }
   */
  function solve(atoms, opt = {}) {
    const M = atoms.np ? atoms : setup(atoms, opt);
    let R;
    // one that will not settle is tried again with warmer electrons
    for (const kT of [opt.kT ?? 0.002, 0.006, 0.012]) {
      R = attempt(M, { ...opt, kT, start: kT > 0.002 ? null : opt.start });
      if (R.steps !== undefined || opt.steps) break;
    }
    // a free atom with an open shell may be lower with its electrons in separate
    // orbitals than shared evenly round the sphere: try both
    if (M.atoms.length === 1 && !opt.steps && !opt.start) {
      const Q = attempt(M, { ...opt, kT: opt.kT ?? 0.002, tilt: 0.02 });
      if (Q.steps !== undefined && (R.steps === undefined || Q.E < R.E)) R = Q;
    }
    return R;
  }
  function attempt(M, opt) {
    const { nb, S, T } = M,
      N = M.N - (opt.charge ?? 0),
      kT = opt.kT,
      [X, m] = orth(M),
      Xt = trans(X, m, nb),
      hist = [];
    let up, dn, tr, F;
    if (opt.start) {
      ({ up, dn, tr } = carry(opt.start, M));
    } else {
      // the free atoms side by side, each with its spins lined up
      const dens = (s) => {
        const C = new Float64Array(nb * nb),
          f = new Float64Array(nb);
        for (let i = 0; i < nb; i++) {
          C[i * nb + i] = 1;
          f[i] = (M.P0[i * nb + i] + s * M.Pm[i * nb + i]) / 2;
        }
        return density(M, C, f);
      };
      const s = opt.spin === 0 ? 0 : 1;
      up = dens(s);
      dn = dens(-s);
      tr = M.t0;
    }
    let E = Infinity,
      hot,
      R;
    const lim = opt.steps ?? 75;
    for (let it = 0; it < lim; it++) {
      F = functional(M, up, dn, tr);
      const H = [F.va, F.vb].map((v) => {
        const h = matrix(M, v);
        for (let i = 0; i < h.length; i++) h[i] += T[i];
        return h;
      });
      let err = 1;
      if (it === 25 || it === 46) hist.length = 0;
      if (R) {
        // Pulay's error: H and the density should commute
        const es = H.map((h, s) => {
          const HP = mul(mul(h, R.P[s], nb, nb, nb), S, nb, nb, nb),
            D = new Float64Array(nb * nb);
          for (let i = 0; i < nb; i++)
            for (let j = 0; j < nb; j++)
              D[i * nb + j] = HP[i * nb + j] - HP[j * nb + i];
          return mul(mul(X, D, m, nb, nb), Xt, m, nb, m);
        });
        err = Math.sqrt((dot(es[0], es[0]) + dot(es[1], es[1])) / m);
        hist.push([[...H], es]);
        if (hist.length > 8) hist.shift();
        if (hist.length > 1) {
          const k = hist.length,
            B = Array.from({ length: k + 1 }, () => new Array(k + 1).fill(-1)),
            b = new Array(k + 1).fill(0);
          B[k][k] = 0;
          b[k] = -1;
          for (let i = 0; i < k; i++)
            for (let j = 0; j < k; j++)
              B[i][j] =
                dot(hist[i][1][0], hist[j][1][0]) +
                dot(hist[i][1][1], hist[j][1][1]);
          const z = B[k - 1][k - 1] || 1;
          for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) B[i][j] /= z;
          const c = A.solve(B, b);
          for (const s of [0, 1]) {
            const h = new Float64Array(nb * nb);
            for (let i = 0; i < k; i++) {
              const g = hist[i][0][s];
              for (let q = 0; q < h.length; q++) h[q] += c[i] * g[q];
            }
            H[s] = h;
          }
        }
      }
      const done =
        !(hot > kT * 1.01) &&
        Math.abs(F.E - E) < (opt.tol ?? 1e-6) &&
        err < 2e-3;
      E = F.E;
      if (done) {
        R.err = err;
        R.steps = it;
        break;
      }
      let whole = null;
      const lev = H.map((h) => {
        const [e, U] = eigh(mul(mul(X, h, m, nb, nb), Xt, m, nb, m), m);
        return [e, mul(U, X, m, m, nb)];
      });
      // open d and f shells swap levels at the edge: blur them more until they
      // settle, and for good if they never do
      const blur = it > 45 ? 0.01 : it > 24 ? 0.005 : opt.start ? kT : 0,
        // an odd electron has to be told which way to point, or it stays half and half
        lean = it < 3 && Math.round(N) % 2 && opt.spin !== 0 ? 0.05 : 0,
        tilt = it < 4 ? (opt.tilt ?? 0) : 0;
      // what the levels may still be warmed by on the way
      const warm = opt.start || tilt ? 0 : 0.02 * 0.6 ** it;
      hot = blur > kT ? 0 : warm;
      const o = fill(
          lev[0][0].map((e, k) => e - lean + tilt * k),
          lev[1][0].map((e, k) => e + tilt * k),
          N,
          Math.max(kT, blur, warm)
        ),
        fs = [o.fa, o.fb];
      // whole electrons, each kept in the orbital most like the one it was in
      if (opt.tilt && it >= 3)
        for (const s of [0, 1]) {
          const f = fs[s],
            count = Math.round(f.reduce((a, b) => a + b, 0)),
            like = new Float64Array(m);
          if (R.whole?.[s]) {
            const CS = mul(lev[s][1], S, m, nb, nb),
              O = mul(
                CS,
                trans(R.whole[s], R.whole[s].length / nb, nb),
                m,
                nb,
                R.whole[s].length / nb
              ),
              q = R.whole[s].length / nb;
            for (let k = 0; k < m; k++)
              for (let j = 0; j < q; j++) like[k] += O[k * q + j] ** 2;
          } else for (let k = 0; k < m; k++) like[k] = f[k] - 1e-6 * k;
          const top = [...like.keys()].sort((a, b) => like[b] - like[a]),
            n = R.whole?.[s] ? R.whole[s].length / nb : count;
          f.fill(0);
          const C = new Float64Array(n * nb);
          top.slice(0, n).forEach((k, i) => {
            f[k] = 1;
            C.set(lev[s][1].subarray(k * nb, k * nb + nb), i * nb);
          });
          (whole ??= [])[s] = C;
        }
      if (opt.tilt && it >= 3) o.TS = 0;
      const P = fs.map((f, s) => {
        const C = lev[s][1],
          p = new Float64Array(nb * nb);
        for (let k = 0; k < m; k++)
          if (f[k] > 1e-10)
            for (let i = 0; i < nb; i++) {
              const c = f[k] * C[k * nb + i];
              if (c)
                for (let j = 0; j < nb; j++) p[i * nb + j] += c * C[k * nb + j];
            }
        return p;
      });
      up = density(M, lev[0][1], o.fa);
      dn = density(M, lev[1][1], o.fb);
      tr = dot(P[0], T) + dot(P[1], T);
      R = { P, lev, occ: o, mu: o.mu, whole };
    }
    return Object.assign(R, { M, E, up, dn, F, N });
  }

  /** S to the power ±1/2 */
  function root(S, n, k) {
    const [s, U] = eigh(S, n),
      W = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      const f = Math.max(s[i], 1e-9) ** k;
      for (let j = 0; j < n; j++) W[i * n + j] = f * U[i * n + j];
    }
    return mul(trans(U, n, n), W, n, n, n);
  }
  /**
   * The energy at nearby places with the electrons carried along but not solved
   * again: the energy is stationary, so what that neglects is of second order and
   * cancels between the two sides of a difference.
   */
  function carried(R, atoms, opt) {
    const M = setup(atoms, opt),
      c = carry(R, M);
    return functional(M, c.up, c.dn, c.tr).E;
  }
  /** what another geometry, or another thread, needs of a solution */
  function pack(R) {
    const { nb, atoms } = R.M,
      half = root(R.M.S, nb, 0.5),
      C = [],
      f = [];
    for (const s of [0, 1]) {
      const o = s ? R.occ.fb : R.occ.fa;
      let k = o.length;
      while (k && o[k - 1] < 1e-9) k--;
      C.push(mul(R.lev[s][1].subarray(0, k * nb), half, k, nb, nb));
      f.push(o.slice(0, k));
    }
    return { atoms, nb, C, f, TS: R.occ.TS };
  }
  /** those electrons on a new set of places, made orthonormal there */
  function carry(R, M) {
    const K = R.M ? (R.kit ??= pack(R)) : R,
      { nb, T } = M,
      back = root(M.S, nb, -0.5),
      out = { tr: 0 };
    ["up", "dn"].forEach((name, s) => {
      const f = K.f[s],
        k = f.length,
        C = mul(K.C[s], back, k, nb, nb),
        CT = mul(C, T, k, nb, nb);
      for (let i = 0; i < k; i++)
        out.tr +=
          f[i] *
          dot(
            CT.subarray(i * nb, i * nb + nb),
            C.subarray(i * nb, i * nb + nb)
          );
      out[name] = density(M, C, f);
    });
    return out;
  }
  /** what would push or spin the whole molecule is only the grid's error: take it out */
  function inner(atoms, F) {
    const n = atoms.length,
      c = [1, 2, 3].map((k) => atoms.reduce((s, a) => s + a[k], 0) / n),
      dirs = [];
    for (let k = 0; k < 6; k++) {
      const v = atoms.flatMap((a) => {
        const [x, y, z] = [a[1] - c[0], a[2] - c[1], a[3] - c[2]];
        return k < 3
          ? [0, 1, 2].map((i) => +(i === k))
          : [
              [0, -z, y],
              [z, 0, -x],
              [-y, x, 0],
            ][k - 3];
      });
      const big = Math.sqrt(dot(v, v));
      for (const d of dirs) {
        const q = dot(v, d);
        d.forEach((x, i) => (v[i] -= q * x));
      }
      const l = Math.sqrt(dot(v, v));
      if (l > 1e-3 * big && l > 1e-6) dirs.push(v.map((x) => x / l));
    }
    const f = F.flat();
    for (const d of dirs) {
      const q = dot(f, d);
      d.forEach((x, i) => (f[i] -= q * x));
    }
    return F.map((_, a) => f.slice(3 * a, 3 * a + 3));
  }
  /** forces in hartree a bohr; flat: the atoms stay in the plane z = 0 */
  function forces(R, { flat = true, h = 0.02, ...opt } = {}) {
    const { atoms } = R.M,
      F = atoms.map(() => [0, 0, 0]);
    if (atoms.length < 2) return F;
    for (let a = 0; a < atoms.length; a++)
      for (let i = 0; i < (flat ? 2 : 3); i++) {
        // the last atom takes what balances the others
        if (a === atoms.length - 1) {
          for (let b = 0; b < a; b++) F[a][i] -= F[b][i];
          continue;
        }
        const e = [1, -1].map((s) => {
          const X = atoms.map((x) => [...x]);
          X[a][i + 1] += s * h;
          return carried(R, X, opt);
        });
        F[a][i] = (e[1] - e[0]) / (2 * h);
      }
    return F;
  }

  /**
   * Exchange and correlation a volume, with how fast the density changes taken into
   * account: Perdew, Burke and Ernzerhof (1996), with the exchange of Hammer, Hansen
   * and Nørskov (RPBE, 1999), which overbinds molecules less. a, b: the spin densities; ga, gb, g:
   * the squared slopes of each and of their sum.
   */
  function pbe(a, b, ga, gb, g) {
    const n = a + b,
      third = 1 / 3,
      mu = 0.2195149727645171,
      kappa = 0.804;
    let e = 0;
    for (const [d, q] of [
      [2 * a, 4 * ga],
      [2 * b, 4 * gb],
    ]) {
      if (d < 1e-14) continue;
      const kf = (3 * Math.PI ** 2 * d) ** third,
        s2 = q / (2 * kf * d) ** 2;
      e +=
        ((-0.75 * kf) / Math.PI) *
        (d / 2) *
        (1 + kappa * (1 - Math.exp((-mu * s2) / kappa)));
    }
    // the uniform gas (Perdew and Wang 1992)
    const rs = (3 / (PI4 * n)) ** third,
      z = Math.max(-1, Math.min(1, (a - b) / n)),
      G = (A, a1, b1, b2, b3, b4) => {
        const x = Math.sqrt(rs);
        return (
          -2 *
          A *
          (1 + a1 * rs) *
          Math.log(1 + 1 / (2 * A * x * (b1 + x * (b2 + x * (b3 + x * b4)))))
        );
      },
      e0 = G(0.0310907, 0.2137, 7.5957, 3.5876, 1.6382, 0.49294),
      e1 = G(0.01554535, 0.20548, 14.1189, 6.1977, 3.3662, 0.62517),
      ac = -G(0.0168869, 0.11125, 10.357, 3.6231, 0.88026, 0.49671),
      f = ((1 + z) ** (4 / 3) + (1 - z) ** (4 / 3) - 2) / (2 ** (4 / 3) - 2),
      ec = e0 + (ac * f * (1 - z ** 4)) / 1.709921 + (e1 - e0) * f * z ** 4,
      phi = ((1 + z) ** (2 / 3) + (1 - z) ** (2 / 3)) / 2,
      gam = (1 - Math.LN2) / Math.PI ** 2,
      be = 0.06672455060314922,
      kf = (3 * Math.PI ** 2 * n) ** third,
      t2 = g / (4 * phi ** 2 * ((4 * kf) / Math.PI) * n * n),
      Q = be / gam / Math.expm1(-ec / (gam * phi ** 3)),
      H =
        gam *
        phi ** 3 *
        Math.log(
          1 + ((be / gam) * t2 * (1 + Q * t2)) / (1 + Q * t2 + Q * Q * t2 * t2)
        );
    return e + n * (ec + H);
  }
  /** what that adds to the energy of a solved molecule, its density left alone */
  function gradients(R) {
    const { M } = R,
      { np, w, rs, up, dn } = { ...M, up: R.up, dn: R.dn },
      near = new Float64Array(np).fill(1e9);
    for (const r of rs)
      for (let p = 0; p < np; p++) near[p] = Math.min(near[p], r[p]);
    const h = near.map((r) => Math.min(0.01, 0.02 * r)),
      g = [0, 1, 2].map(() => new Float64Array(np)),
      axes = ["px", "py", "pz"],
      kept = [0, 1].map((s) => {
        const f = s ? R.occ.fb : R.occ.fa;
        let k = f.length;
        while (k && f[k - 1] < 1e-10) k--;
        return [R.lev[s][1].subarray(0, k * M.nb), f.subarray(0, k)];
      });
    axes.forEach((ax, i) => {
      const d = [1, -1].map((s) => {
        const N = { ...M, [ax]: M[ax].map((x, p) => x + s * h[p]) };
        N.rs = M.atoms.map(([, X, Y, Z]) =>
          Float64Array.from({ length: np }, (_, p) =>
            Math.max(1e-9, Math.hypot(N.px[p] - X, N.py[p] - Y, N.pz[p] - Z))
          )
        );
        return kept.map(([C, f]) => density(N, C, f));
      });
      for (let p = 0; p < np; p++) {
        const a = (d[0][0][p] - d[1][0][p]) / (2 * h[p]),
          b = (d[0][1][p] - d[1][1][p]) / (2 * h[p]);
        g[0][p] += a * a;
        g[1][p] += b * b;
        g[2][p] += (a + b) ** 2;
      }
    });
    const o = [0, 0, 0];
    let e = 0;
    for (let p = 0; p < np; p++) {
      const n = up[p] + dn[p];
      if (n < 1e-12) continue;
      A.xc(up[p], dn[p], o);
      e += w[p] * (pbe(up[p], dn[p], g[0][p], g[1][p], g[2][p]) - n * o[0]);
    }
    return e;
  }

  /** a free atom's energy: the lowest of its ways to fill an open shell */
  function free(Z, opt, slopes) {
    const M = setup([[Z, 0, 0, 0]], opt);
    let E = Infinity;
    for (const tilt of [0, 0.02, -0.02]) {
      const R = tilt
        ? attempt(M, { ...opt, kT: 0.002, tilt })
        : solve(M, { ...opt });
      if (R.steps !== undefined)
        E = Math.min(E, R.E + (slopes ? gradients(R) : 0));
    }
    return E;
  }

  /** what the electrons say: charges, bond orders, dipole, gap, spin */
  function props(R) {
    const { M, up, dn, F, P, lev, occ } = R,
      { np, nb, w, rhoA, rho0, els, atoms, S, own } = M,
      q = els.map((_, a) => {
        let s = 0;
        for (let p = 0; p < np; p++)
          if (rho0[p] > 1e-14) s -= (w[p] * F.d[p] * rhoA[a][p]) / rho0[p];
        return s;
      }),
      mu = [0, 0, 0];
    let spin = 0,
      count = 0;
    for (let p = 0; p < np; p++) {
      const d = w[p] * F.d[p];
      mu[0] -= d * M.px[p];
      mu[1] -= d * M.py[p];
      mu[2] -= d * M.pz[p];
      spin += w[p] * (up[p] - dn[p]);
      count += w[p] * (up[p] + dn[p]);
    }
    const PS = P.map((p) => mul(p, S, nb, nb, nb)),
      order = atoms.map(() => atoms.map(() => 0));
    for (let i = 0; i < nb; i++)
      for (let j = 0; j < nb; j++)
        if (own[i] !== own[j])
          order[own[i]][own[j]] +=
            2 *
            (PS[0][i * nb + j] * PS[0][j * nb + i] +
              PS[1][i * nb + j] * PS[1][j * nb + i]);
    const levels = [];
    for (const s of [0, 1])
      lev[s][0].forEach((e, k) =>
        levels.push([e, s ? occ.fb[k] : occ.fa[k], s, k])
      );
    levels.sort((a, b) => a[0] - b[0]);
    const homo = levels.filter((l) => l[1] > 0.5).at(-1)?.[0],
      lumo = levels.find((l) => l[1] <= 0.5)?.[0];
    return { q, mu, spin, count, order, levels, homo, lumo };
  }
  return {
    carried,
    pack,
    carry,
    inner,
    gradients,
    free,
    attempt,
    potential,
    gathered,
    forces,
    setup,
    solve,
    props,
    element,
    ylm,
    sphere,
    eigh,
    functional,
    density,
    matrix,
    orth,
    mul,
    trans,
    dot,
    fill,
  };
})();
if (typeof module !== "undefined") module.exports = DFTMol;
