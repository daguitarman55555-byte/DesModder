/**
 * Fast and precise evaluation of a derived system.
 *
 * `numeric()` in engine.ts compiled every entry of M, rest, force, D and E
 * into its own function, so each RK4 stage of the 9-coordinate exam board
 * recomputed the same cosines a few hundred times and allocated arrays as it
 * went. Here every harmonic cos(n·q) / sin(n·q) is computed once per call,
 * all outputs share it, the mass matrix is solved by Cholesky in place, and
 * nothing is allocated per step.
 *
 * The same term lists drive a double-double interpreter (dd.ts), used by the
 * precise mode: Gragg–Bulirsch–Stoer extrapolation for the motion, Newton
 * refinement for rest states and Jacobi rotations for normal modes, all at
 * about 32 digits.
 *
 * Magnets: U = (μ0/4π) μa μb (s − 3a²)/s^{5/2}, s = |d|² + ε², a = u·d, with
 * u the moments' common direction. Its gradient is now exact
 * (∇_d U · ∂d/∂q, the position derivatives taken symbolically) where it was
 * a central difference; ε is the magnets' core radius, so two magnets that
 * touch push apart with a finite force and energy is still conserved.
 */
import {
  Expr,
  System,
  d as dExpr,
  add as addExpr,
  sub as subExpr,
  mul as mulExpr,
  sym,
} from "./engine";
import * as D from "./dd";
import type { DD } from "./dd";

type Term = {
  c: readonly [number, number];
  m: Readonly<Record<string, number>>;
  k: "1" | "c" | "s";
  f: Readonly<Record<string, number>>;
};
const termsOf = (e: Expr) => e.terms as unknown as Term[];

const MAG_CORE = 0.05;
/** Coulomb's constant 1/4πε0, CODATA 2018 (N·m²/C²) */
const KE = 8.9875517923e9;

export interface Program {
  n: number;
  np: number;
  /** M (n×n, row-major) and rest (n) at (q, w) */
  dyn(
    q: Float64Array,
    w: Float64Array,
    M: Float64Array,
    rest: Float64Array
  ): void;
  /** [E, D, power in] at (q, w) */
  aux(q: Float64Array, w: Float64Array, out: Float64Array): void;
  /** generalized forces at (q, w) */
  forces(q: Float64Array, w: Float64Array, out: Float64Array): void;
  /** magnet energy alone, for display */
  magnetU(q: Float64Array): number;
  /** q̈ into z; returns false when M is singular */
  accel(q: Float64Array, w: Float64Array, z: Float64Array): boolean;
  /** one RK4 step in place; returns [work in, work lost] */
  rk4(q: Float64Array, w: Float64Array, h: number): [number, number];
  p: Float64Array;
  pdd: DD[];
  sys: System;
  /** double-double versions */
  ddDyn(q: DD[], w: DD[]): { M: DD[][]; rest: DD[]; force: DD[] };
  ddAux(q: DD[], w: DD[]): { E: DD; D: DD; pin: DD };
  ddRestJac(q: DD[]): DD[][];
}

/** Lays out symbols, harmonics and terms once; both evaluators read this. */
function layout(sys: System, exprs: Expr[]) {
  const where = new Map<string, number>();
  const n = sys.coords.length;
  sys.coords.forEach((c, i) => {
    where.set(c.q, i);
    where.set(c.w, n + i);
    where.set(c.z, 2 * n + i);
  });
  sys.params.forEach((p, i) => where.set(p.key, 3 * n + i));
  const at = (s: string) => {
    const v = where.get(s);
    if (v === undefined) throw new Error(`unbound symbol ${s}`);
    return v;
  };
  const harmonics: {
    kind: "c" | "s";
    combo: [number, number][];
    key: string;
  }[] = [];
  const hIndex = new Map<string, number>();
  const harm = (k: "c" | "s", f: Record<string, number>) => {
    const combo = Object.keys(f)
      .map((s) => [at(s), f[s]] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const key = `${k}:${combo.map((x) => x.join("*")).join("+")}`;
    let i = hIndex.get(key);
    if (i === undefined) {
      i = harmonics.length;
      harmonics.push({ kind: k, combo, key });
      hIndex.set(key, i);
    }
    return i;
  };
  const lists = exprs.map((e) =>
    termsOf(e).map((t) => ({
      c: t.c,
      m: Object.keys(t.m).map((s) => [at(s), t.m[s]] as [number, number]),
      h: t.k === "1" ? -1 : harm(t.k, t.f as Record<string, number>),
    }))
  );
  return { harmonics, lists };
}

type Lists = ReturnType<typeof layout>;

/** JS source for Σ terms, reading harmonics as h0, h1, … */
function source(list: Lists["lists"][number], name: (i: number) => string) {
  if (!list.length) return "0";
  return list
    .map((t) => {
      const f: string[] = [];
      const c = t.c[0] / t.c[1];
      if (c !== 1) f.push(String(c));
      for (const [i, pw] of t.m) {
        const v = name(i);
        if (pw === 1) f.push(v);
        else if (pw === -1) f.push(`(1/${v})`);
        else if (pw > 0) f.push(Array(pw).fill(v).join("*"));
        else f.push(`(1/(${Array(-pw).fill(v).join("*")}))`);
      }
      if (t.h >= 0) f.push(`h${t.h}`);
      return f.length ? f.join("*") : "1";
    })
    .join("+");
}

function compileMany(
  sys: System,
  exprs: Expr[],
  args: string,
  assign: (i: number) => string
) {
  const n = sys.coords.length;
  const { harmonics, lists } = layout(sys, exprs);
  const name = (i: number) =>
    i < n
      ? `q[${i}]`
      : i < 2 * n
        ? `w[${i - n}]`
        : i < 3 * n
          ? "0"
          : `p[${i - 3 * n}]`;
  const lines = harmonics.map(
    (h, i) =>
      `const h${i}=Math.${h.kind === "c" ? "cos" : "sin"}(${h.combo
        .map(([s, k]) => (k === 1 ? name(s) : `${k}*${name(s)}`))
        .join("+")});`
  );
  lists.forEach((l, i) => lines.push(`${assign(i)}=${source(l, name)};`));
  return new Function(args, lines.join("\n")) as any;
}

/** A double-double evaluator over the same layout. */
function ddMany(sys: System, exprs: Expr[], pdd: DD[]) {
  const n = sys.coords.length;
  const { harmonics, lists } = layout(sys, exprs);
  const coef = lists.map((l) => l.map((t) => D.frac(t.c[0], t.c[1])));
  return (q: DD[], w: DD[]): DD[] => {
    const val = (i: number): DD =>
      i < n ? q[i] : i < 2 * n ? w[i - n] : i < 3 * n ? D.ZERO : pdd[i - 3 * n];
    const hv = harmonics.map((h) => {
      let arg: DD = D.ZERO;
      for (const [s, k] of h.combo) arg = D.add(arg, D.mulN(val(s), k));
      const [s, c] = D.sincos(arg);
      return h.kind === "c" ? c : s;
    });
    return lists.map((l, li) => {
      let acc: DD = D.ZERO;
      l.forEach((t, ti) => {
        let v = coef[li][ti];
        for (const [s, pw] of t.m) v = D.mul(v, D.powi(val(s), pw));
        if (t.h >= 0) v = D.mul(v, hv[t.h]);
        acc = D.add(acc, v);
      });
      return acc;
    });
  };
}

export function program(sys: System): Program {
  const n = sys.coords.length;
  const p = Float64Array.from(sys.params.map((pp) => pp.value));
  const pdd = sys.params.map((pp) => pp.exact?.() ?? D.fromDecimal(pp.value));

  // ---- magnets: positions and their exact q-derivatives
  const mags = sys.opaque.map((o) => {
    const [ax, ay] = sys.pos.get(o.a)!;
    const [bx, by] = sys.pos.get(o.b)!;
    const dx = subExpr(bx, ax);
    const dy = subExpr(by, ay);
    return {
      o,
      exprs: [
        dx,
        dy,
        ...o.deps.flatMap((i) => [
          dExpr(dx, sys.coords[i].q),
          dExpr(dy, sys.coords[i].q),
        ]),
      ],
      k: (o.kind === "coulomb" ? KE : 1e-7) * o.mu[0] * o.mu[1],
    };
  });
  const magExprs = mags.flatMap((m) => m.exprs);
  const magFn = compileMany(sys, magExprs, "q,w,p,out", (i) => `out[${i}]`);
  const magOut = new Float64Array(magExprs.length || 1);
  /** adds ∂U/∂q into g (if given) and returns U */
  const magnets = (q: Float64Array, g: Float64Array | null) => {
    if (!mags.length) return 0;
    magFn(q, q, p, magOut);
    let U = 0;
    let off = 0;
    for (const m of mags) {
      const dx = magOut[off];
      const dy = magOut[off + 1];
      if (m.o.kind === "coulomb") {
        // U = k qa qb / √s; ∇_d U = −k qa qb d / s^{3/2}
        const s = dx * dx + dy * dy + MAG_CORE * MAG_CORE;
        const rs = Math.sqrt(s);
        U += m.k / rs;
        if (g) {
          const c = -m.k / (s * rs);
          m.o.deps.forEach((i, j) => {
            g[i] +=
              c * (dx * magOut[off + 2 + 2 * j] + dy * magOut[off + 3 + 2 * j]);
          });
        }
        off += m.exprs.length;
        continue;
      }
      const chi = m.o.angle >= 0 ? q[m.o.angle] : 0;
      const ux = Math.cos(chi);
      const uy = Math.sin(chi);
      const a = ux * dx + uy * dy;
      const s = dx * dx + dy * dy + MAG_CORE * MAG_CORE;
      const s52 = s * s * Math.sqrt(s);
      U += (m.k * (s - 3 * a * a)) / s52;
      if (g) {
        const c1 = m.k / s52;
        const c2 = (5 * m.k * (s - 3 * a * a)) / (s52 * s);
        const gx = c1 * (2 * dx - 6 * a * ux) - c2 * dx;
        const gy = c1 * (2 * dy - 6 * a * uy) - c2 * dy;
        m.o.deps.forEach((i, j) => {
          g[i] += gx * magOut[off + 2 + 2 * j] + gy * magOut[off + 3 + 2 * j];
        });
        if (m.o.angle >= 0) {
          const ap = -uy * dx + ux * dy;
          g[m.o.angle] += c1 * -6 * a * ap;
        }
      }
      off += m.exprs.length;
    }
    return U;
  };

  // ---- mechanics
  const upper: Expr[] = [];
  const upIdx: [number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      upper.push(sys.M[i][j]);
      upIdx.push([i, j]);
    }
  const dynFn = compileMany(sys, [...upper, ...sys.rest], "q,w,p,M,r", (i) =>
    i < upper.length
      ? `M[${upIdx[i][0] * n + upIdx[i][1]}]=M[${upIdx[i][1] * n + upIdx[i][0]}]`
      : `r[${i - upper.length}]`
  );
  const E = addExpr(sys.T, sys.V);
  // Σ Q_i q̇_i, built as one expression so it shares the harmonics
  const pin = addExpr(
    ...sys.force.map((f, i) => mulExpr(f, sym(sys.coords[i].w)))
  );
  const auxFn = compileMany(
    sys,
    [E, sys.D, pin],
    "q,w,p,out",
    (i) => `out[${i}]`
  );
  const forceFn = compileMany(sys, sys.force, "q,w,p,out", (i) => `out[${i}]`);

  const M = new Float64Array(n * n);
  const rest = new Float64Array(n);
  const L = new Float64Array(n * n);

  const dyn = (
    q: Float64Array,
    w: Float64Array,
    MM: Float64Array,
    r: Float64Array
  ) => {
    dynFn(q, w, p, MM, r);
    if (mags.length) magnets(q, r);
  };
  const accel = (q: Float64Array, w: Float64Array, z: Float64Array) => {
    dyn(q, w, M, rest);
    // Cholesky M = LLᵀ, then two triangular solves for M z = −rest
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let s = M[i * n + j];
        for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
        if (i === j) {
          if (!(s > 0)) return gaussian(M, rest, z, n);
          L[i * n + i] = Math.sqrt(s);
        } else L[i * n + j] = s / L[j * n + j];
      }
    for (let i = 0; i < n; i++) {
      let s = -rest[i];
      for (let k = 0; k < i; k++) s -= L[i * n + k] * z[k];
      z[i] = s / L[i * n + i];
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = z[i];
      for (let k = i + 1; k < n; k++) s -= L[k * n + i] * z[k];
      z[i] = s / L[i * n + i];
    }
    return true;
  };
  const auxOut = new Float64Array(3);
  const aux = (q: Float64Array, w: Float64Array, out: Float64Array) => {
    auxFn(q, w, p, out);
    if (mags.length) out[0] += magnets(q, null);
  };

  // RK4 scratch
  const k1q = new Float64Array(n),
    k1w = new Float64Array(n);
  const k2q = new Float64Array(n),
    k2w = new Float64Array(n);
  const k3q = new Float64Array(n),
    k3w = new Float64Array(n);
  const k4w = new Float64Array(n);
  const tq = new Float64Array(n),
    tw = new Float64Array(n);
  const rk4 = (
    q: Float64Array,
    w: Float64Array,
    h: number
  ): [number, number] => {
    aux(q, w, auxOut);
    const pin1 = auxOut[2],
      loss1 = 2 * auxOut[1];
    k1q.set(w);
    accel(q, w, k1w);
    for (let i = 0; i < n; i++) {
      tq[i] = q[i] + (h / 2) * w[i];
      tw[i] = w[i] + (h / 2) * k1w[i];
    }
    k2q.set(tw);
    accel(tq, tw, k2w);
    for (let i = 0; i < n; i++) {
      tq[i] = q[i] + (h / 2) * k2q[i];
      tw[i] = w[i] + (h / 2) * k2w[i];
    }
    k3q.set(tw);
    accel(tq, tw, k3w);
    for (let i = 0; i < n; i++) {
      tq[i] = q[i] + h * k3q[i];
      tw[i] = w[i] + h * k3w[i];
    }
    accel(tq, tw, k4w);
    for (let i = 0; i < n; i++) {
      q[i] += (h / 6) * (k1q[i] + 2 * k2q[i] + 2 * k3q[i] + tw[i]);
      w[i] += (h / 6) * (k1w[i] + 2 * k2w[i] + 2 * k3w[i] + k4w[i]);
    }
    aux(q, w, auxOut);
    return [(h / 2) * (pin1 + auxOut[2]), (h / 2) * (loss1 + 2 * auxOut[1])];
  };

  // ---- double-double
  const ddDynFn = ddMany(sys, [...upper, ...sys.rest, ...sys.force], pdd);
  const ddAuxFn = ddMany(sys, [E, sys.D, pin], pdd);
  const ddMagFn = ddMany(sys, magExprs, pdd);
  const CORE2 = D.mul(D.fromDecimal(MAG_CORE), D.fromDecimal(MAG_CORE));
  const ddMagnets = (q: DD[], g: DD[] | null): DD => {
    if (!mags.length) return D.ZERO;
    const out = ddMagFn(q, q);
    let U: DD = D.ZERO;
    let off = 0;
    for (const m of mags) {
      const dx = out[off],
        dy = out[off + 1];
      if (m.o.kind === "coulomb") {
        const s = D.add(D.add(D.mul(dx, dx), D.mul(dy, dy)), CORE2);
        const rs = D.sqrt(s);
        const kk = D.mul(
          D.mul(D.fromDecimal(KE), D.fromDecimal(m.o.mu[0])),
          D.fromDecimal(m.o.mu[1])
        );
        U = D.add(U, D.div(kk, rs));
        if (g) {
          const c = D.neg(D.div(kk, D.mul(s, rs)));
          m.o.deps.forEach((i, j) => {
            g[i] = D.add(
              g[i],
              D.mul(
                c,
                D.add(
                  D.mul(dx, out[off + 2 + 2 * j]),
                  D.mul(dy, out[off + 3 + 2 * j])
                )
              )
            );
          });
        }
        off += m.exprs.length;
        continue;
      }
      const [uy, ux] =
        m.o.angle >= 0 ? D.sincos(q[m.o.angle]) : [D.ZERO, D.ONE];
      const a = D.add(D.mul(ux, dx), D.mul(uy, dy));
      const s = D.add(D.add(D.mul(dx, dx), D.mul(dy, dy)), CORE2);
      const s52 = D.mul(D.mul(s, s), D.sqrt(s));
      const kk = D.mul(
        D.mul(D.frac(1, 1e7), D.fromDecimal(m.o.mu[0])),
        D.fromDecimal(m.o.mu[1])
      );
      const num = D.sub(s, D.mulN(D.mul(a, a), 3));
      U = D.add(U, D.div(D.mul(kk, num), s52));
      if (g) {
        const c1 = D.div(kk, s52);
        const c2 = D.div(D.mulN(D.mul(kk, num), 5), D.mul(s52, s));
        const gx = D.sub(
          D.mul(c1, D.sub(D.mulN(dx, 2), D.mulN(D.mul(a, ux), 6))),
          D.mul(c2, dx)
        );
        const gy = D.sub(
          D.mul(c1, D.sub(D.mulN(dy, 2), D.mulN(D.mul(a, uy), 6))),
          D.mul(c2, dy)
        );
        m.o.deps.forEach((i, j) => {
          g[i] = D.add(
            g[i],
            D.add(
              D.mul(gx, out[off + 2 + 2 * j]),
              D.mul(gy, out[off + 3 + 2 * j])
            )
          );
        });
        if (m.o.angle >= 0) {
          const ap = D.add(D.mul(D.neg(uy), dx), D.mul(ux, dy));
          g[m.o.angle] = D.add(
            g[m.o.angle],
            D.mulN(D.mul(c1, D.mul(a, ap)), -6)
          );
        }
      }
      off += m.exprs.length;
    }
    return U;
  };
  const ddDyn = (q: DD[], w: DD[]) => {
    const out = ddDynFn(q, w);
    const MM: DD[][] = Array.from({ length: n }, () => new Array(n));
    upIdx.forEach(([i, j], k) => (MM[i][j] = MM[j][i] = out[k]));
    const r = out.slice(upper.length, upper.length + n);
    const force = out.slice(upper.length + n);
    if (mags.length) ddMagnets(q, r);
    return { M: MM, rest: r, force };
  };
  const ddAux = (q: DD[], w: DD[]) => {
    const [EE, DDv, P] = ddAuxFn(q, w);
    return {
      E: mags.length ? D.add(EE, ddMagnets(q, null)) : EE,
      D: DDv,
      pin: P,
    };
  };
  // ∂rest/∂q at q̇ = 0, exactly for the normal form; magnets by Richardson
  let jacFn: ((q: DD[], w: DD[]) => DD[]) | null = null;
  const ddRestJac = (q: DD[]) => {
    if (!jacFn)
      jacFn = ddMany(
        sys,
        sys.rest.flatMap((r) => sys.coords.map((c) => dExpr(r, c.q))),
        pdd
      );
    const W = q.map(() => D.ZERO);
    const flat = jacFn(q, W);
    const J = Array.from({ length: n }, (_, i) => flat.slice(i * n, i * n + n));
    if (mags.length) {
      const grad = (qq: DD[]) => {
        const g = qq.map(() => D.ZERO);
        ddMagnets(qq, g);
        return g;
      };
      const deps = new Set(
        mags.flatMap((m) => [...m.o.deps, m.o.angle]).filter((i) => i >= 0)
      );
      for (const j of deps) {
        // Richardson on central differences: h, h/2, h/4 → error h⁶
        const cd = (h: number) => {
          const a = q.slice(),
            b = q.slice();
          a[j] = D.add(a[j], [h, 0]);
          b[j] = D.sub(b[j], [h, 0]);
          const ga = grad(a),
            gb = grad(b);
          return ga.map((v, i) => D.div(D.sub(v, gb[i]), [2 * h, 0]));
        };
        const h = 1e-4;
        const A = cd(h),
          B = cd(h / 2),
          C = cd(h / 4);
        for (let i = 0; i < n; i++) {
          const R1 = D.div(D.sub(D.mulN(B[i], 4), A[i]), [3, 0]);
          const R2 = D.div(D.sub(D.mulN(C[i], 4), B[i]), [3, 0]);
          const R = D.div(D.sub(D.mulN(R2, 16), R1), [15, 0]);
          J[i][j] = D.add(J[i][j], R);
        }
      }
    }
    return J;
  };

  return {
    n,
    np: p.length,
    dyn,
    aux,
    forces: (q, w, out) => forceFn(q, w, p, out),
    magnetU: (q) => magnets(q, null),
    accel,
    rk4,
    p,
    pdd,
    sys,
    ddDyn,
    ddAux,
    ddRestJac,
  };
}

function gaussian(
  M: Float64Array,
  rest: Float64Array,
  z: Float64Array,
  n: number
) {
  const A = Array.from({ length: n }, (_, i) =>
    Array.from(M.subarray(i * n, i * n + n))
  );
  const b = Array.from(rest, (v) => -v);
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++)
      if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    if (Math.abs(A[piv][i]) < 1e-14) {
      z.fill(0);
      return false;
    }
    [A[i], A[piv]] = [A[piv], A[i]];
    [b[i], b[piv]] = [b[piv], b[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * z[c];
    z[i] = s / A[i][i];
  }
  return true;
}

// ---------------------------------------------------------------- precise mode

export function ddCholeskySolve(A: DD[][], b: DD[]): DD[] | null {
  const n = b.length;
  const L: DD[][] = Array.from({ length: n }, () => new Array(n).fill(D.ZERO));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s = D.sub(s, D.mul(L[i][k], L[j][k]));
      if (i === j) {
        if (!(s[0] > 0)) return null;
        L[i][i] = D.sqrt(s);
      } else L[i][j] = D.div(s, L[j][j]);
    }
  const y: DD[] = new Array(n);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s = D.sub(s, D.mul(L[i][k], y[k]));
    y[i] = D.div(s, L[i][i]);
  }
  const x: DD[] = new Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s = D.sub(s, D.mul(L[k][i], x[k]));
    x[i] = D.div(s, L[i][i]);
  }
  return x;
}

/** y = [q, q̇, work in, work lost]; y' in double-double. */
function ddField(P: Program) {
  const n = P.n;
  return (y: DD[]): DD[] => {
    const q = y.slice(0, n),
      w = y.slice(n, 2 * n);
    const { M, rest } = P.ddDyn(q, w);
    const z = ddCholeskySolve(M, rest.map(D.neg)) ?? rest.map(() => D.ZERO);
    const { D: Dv, pin } = P.ddAux(q, w);
    return [...w, ...z, pin, D.mulN(Dv, 2)];
  };
}

/**
 * Gragg–Bulirsch–Stoer: modified-midpoint steps of 2, 4, 6, … substeps,
 * extrapolated to zero step size (Hairer, Nørsett & Wanner, ODE I §II.9).
 * Each column of the tableau gains two orders, so 32 digits is reachable
 * without thousands of tiny steps.
 */
export function ddGBS(
  P: Program,
  y0: DD[],
  T: number,
  tol: number,
  onProgress?: (t: number) => void,
  H0 = 0.02
): { y: DD[]; steps: number; evals: number } {
  const f = ddField(P);
  // a fixed column count with a classic step-size law: the harmonic
  // sequence amplifies roundoff as columns grow, so 8 columns (order 16)
  // is the sweet spot for 32-digit arithmetic
  const seq = [2, 4, 6, 8, 10, 12, 14, 16];
  const K = seq.length - 1;
  let y = y0.slice();
  // time is kept in double-double too: a float64 clock alone would stop
  // ~1e-16 s early or late and cost the last digits of every coordinate
  let t: DD = D.ZERO;
  const TT: DD = [T, 0];
  let H = Math.min(H0, T);
  let steps = 0,
    evals = 0;
  const m = y.length;
  while (D.sub(TT, t)[0] > 0) {
    const left = D.sub(TT, t);
    const last = H >= D.toNumber(left);
    const Hdd: DD = last ? left : [H, 0];
    const tab: DD[][][] = [];
    const f0 = f(y);
    evals++;
    for (let k = 0; k <= K; k++) {
      const nk = seq[k];
      const h: DD = D.div(Hdd, [nk, 0]);
      let zPrev = y.slice();
      let zCur = y.map((v, i) => D.add(v, D.mul(h, f0[i])));
      for (let j = 1; j < nk; j++) {
        const fz = f(zCur);
        evals++;
        const zNext = zPrev.map((v, i) => D.add(v, D.mulN(D.mul(h, fz[i]), 2)));
        zPrev = zCur;
        zCur = zNext;
      }
      const fe = f(zCur);
      evals++;
      const row: DD[][] = [
        zCur.map((v, i) =>
          D.mulN(D.add(D.add(v, zPrev[i]), D.mul(h, fe[i])), 0.5)
        ),
      ];
      for (let j = 1; j <= k; j++) {
        const ratio = (seq[k] / seq[k - j]) ** 2 - 1;
        const above = tab[k - 1][j - 1];
        row.push(
          row[j - 1].map((v, i) =>
            D.add(v, D.div(D.sub(v, above[i]), [ratio, 0]))
          )
        );
      }
      tab.push(row);
    }
    const a = tab[K][K],
      b = tab[K][K - 1];
    let err = 0;
    for (let i = 0; i < m; i++) {
      const scale = Math.max(1, Math.abs(a[i][0]));
      err = Math.max(err, Math.abs(D.toNumber(D.sub(a[i], b[i]))) / scale);
    }
    const grow = Math.min(
      2,
      Math.max(
        0.2,
        0.85 * Math.pow(tol / Math.max(err, 1e-300), 1 / (2 * K + 1))
      )
    );
    if (err <= tol) {
      y = a;
      t = last ? TT : D.add(t, Hdd);
      steps++;
    }
    H = D.toNumber(Hdd) * grow;
    if (onProgress) onProgress(D.toNumber(t));
    if (H < 1e-9) throw new Error("the precise integrator could not converge");
  }
  return { y, steps, evals };
}

/** Rest state by Newton in double-double, started from a float64 one. */
export function ddRest(
  P: Program,
  q0: Float64Array
): { q: DD[]; residual: number } | null {
  const n = P.n;
  let q: DD[] = Array.from(q0, (v) => [v, 0] as DD);
  const W = q.map(() => D.ZERO);
  let residual = Infinity;
  for (let it = 0; it < 12; it++) {
    const r = P.ddDyn(q, W).rest;
    residual = Math.max(...r.map((v) => Math.abs(D.toNumber(v))));
    if (residual < 1e-30) break;
    const J = P.ddRestJac(q);
    // least squares with a whisper of regularization: free coordinates stay put
    const JtJ: DD[][] = Array.from({ length: n }, (_, a) =>
      Array.from({ length: n }, (_, b) => {
        let s: DD = a === b ? [1e-40, 0] : D.ZERO;
        for (let i = 0; i < n; i++) s = D.add(s, D.mul(J[i][a], J[i][b]));
        return s;
      })
    );
    const Jtr = Array.from({ length: n }, (_, a) => {
      let s: DD = D.ZERO;
      for (let i = 0; i < n; i++) s = D.sub(s, D.mul(J[i][a], r[i]));
      return s;
    });
    const step = ddCholeskySolve(JtJ, Jtr);
    if (!step) return null;
    q = q.map((v, i) => D.add(v, step[i]));
  }
  return residual < 1e-24 ? { q, residual } : null;
}

/** ω² of M⁻¹K at a rest state, in double-double (Cholesky + Jacobi). */
export function ddModes(P: Program, q: DD[]): DD[] | null {
  const n = P.n;
  const W = q.map(() => D.ZERO);
  const { M } = P.ddDyn(q, W);
  const K = P.ddRestJac(q);
  const L: DD[][] = Array.from({ length: n }, () => new Array(n).fill(D.ZERO));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = M[i][j];
      for (let k = 0; k < j; k++) s = D.sub(s, D.mul(L[i][k], L[j][k]));
      if (i === j) {
        if (!(s[0] > 0)) return null;
        L[i][i] = D.sqrt(s);
      } else L[i][j] = D.div(s, L[j][j]);
    }
  const Li: DD[][] = Array.from({ length: n }, () => new Array(n).fill(D.ZERO));
  for (let c = 0; c < n; c++)
    for (let i = 0; i < n; i++) {
      let s: DD = i === c ? D.ONE : D.ZERO;
      for (let k = 0; k < i; k++) s = D.sub(s, D.mul(L[i][k], Li[k][c]));
      Li[i][c] = D.div(s, L[i][i]);
    }
  const mm = (A: DD[][], B: DD[][]) =>
    A.map((row) =>
      B[0].map((_, j) =>
        row.reduce((s, v, k) => D.add(s, D.mul(v, B[k][j])), D.ZERO)
      )
    );
  const LiT = Li[0].map((_, j) => Li.map((row) => row[j]));
  const S = mm(mm(Li, K), LiT);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++)
      S[i][j] = S[j][i] = D.mulN(D.add(S[i][j], S[j][i]), 0.5);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) off += S[i][j][0] ** 2;
    if (off < 1e-64) break;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        if (Math.abs(S[a][b][0]) < 1e-40) continue;
        const th = D.div(D.sub(S[b][b], S[a][a]), D.mulN(S[a][b], 2));
        const t = D.div(
          [Math.sign(th[0] || 1), 0],
          D.add(D.abs(th), D.sqrt(D.add(D.mul(th, th), D.ONE)))
        );
        const c = D.div(D.ONE, D.sqrt(D.add(D.mul(t, t), D.ONE)));
        const s = D.mul(t, c);
        for (let k = 0; k < n; k++) {
          const x = S[k][a],
            y = S[k][b];
          S[k][a] = D.sub(D.mul(c, x), D.mul(s, y));
          S[k][b] = D.add(D.mul(s, x), D.mul(c, y));
        }
        for (let k = 0; k < n; k++) {
          const x = S[a][k],
            y = S[b][k];
          S[a][k] = D.sub(D.mul(c, x), D.mul(s, y));
          S[b][k] = D.add(D.mul(s, x), D.mul(c, y));
        }
      }
  }
  return S.map((row, i) => row[i]).sort((x, y) => D.toNumber(D.sub(x, y)));
}
