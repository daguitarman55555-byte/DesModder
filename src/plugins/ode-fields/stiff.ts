/**
 * Time steppers for stiff PDE rows: Crank–Nicolson and ETDRK4, each with
 * its own adaptive step.
 *
 * Both step the same semi-discrete system RK4 steps (pde.ts): u on the
 * grid, each point's rate from the same finite differences and the same
 * edge rules. So the three methods differ only in time, and agree as their
 * steps shrink. A step is accepted when an estimate of its error is below
 * RTOL of the solution's size; otherwise it is retried shorter. Accepted
 * steps grow again as far as the estimate allows.
 *
 * - Crank–Nicolson (the trapezoidal rule) is implicit: stable whatever the
 *   step on diffusion, second order, any equation and any edges. Each step
 *   is a Newton solve with the Jacobian of the rates, built by finite
 *   differences a few columns at a time (columns whose stencils do not
 *   overlap share one evaluation). It rings next to sharp data, as the
 *   trapezoidal rule does not damp the fastest modes, so the first two
 *   steps are backward Euler (Rannacher's start). The error is Milne's
 *   estimate against an explicit Adams–Bashforth 2 predictor, filtered
 *   through the Newton matrix so stiff modes that are already damped do not
 *   count (Shampine).
 * - ETDRK4 (Cox–Matthews, with Kassam–Trefethen's care at small hλ) solves
 *   the stiff linear part exactly and the rest by a fourth-order
 *   Runge–Kutta: u_t = L u + N(u, t). L is the part of the equation with
 *   constant coefficients that a fast transform diagonalises: on joined
 *   ends any constant-coefficient derivative, by the discrete Fourier
 *   transform; between walls the even derivatives (u_xx, u_xxxx, u_yy), by
 *   sine and cosine series that meet each edge's rule. N is whatever is
 *   left, computed as the rate minus L u, so the split is exact whatever L
 *   is. A u_tt row is first order in [u, u_t], and its L is a 2×2 block on
 *   each mode, [[0, 1], [λ, −γ]] for u_tt = c²u_xx + bu − γu_t + …, whose
 *   φ-functions come from its two eigenvalues (Modes.blocks). The error
 *   compares the step with a second-order exponential step from the same
 *   stages.
 */

/** The semi-discrete system: the grid, the rates, the held points. */
import { Fft, Trig, type Reflect } from "./fft";

export interface System {
  nx: number;
  ny: number;
  /** Points: nx·ny. */
  n: number;
  /** Arrays in the state: [u]; [u, u_t] when second; [u, v, …] a system. */
  m: number;
  /**
   * Second order in t: the state is [u₁ … u_k, (u₁)_t … (u_k)_t], one row
   * or a system, and m = 2k.
   */
  second: boolean;
  /** The state's time derivative; held points get 0. */
  rate: (state: Float64Array[], t: number, out: Float64Array[]) => void;
  /** Per state array, 1 where a value edge holds the point. */
  held: Uint8Array[];
  /** Sets the held points of each unknown to its edge values at t. */
  hold: (state: Float64Array[], t: number) => void;
  /** How many grid points a rate reads along x and along y. */
  reach: [number, number];
  periodic: boolean;
}

export interface Stepper {
  /** The step it would take next, if nothing cut it short. */
  h: number;
  /**
   * One accepted step from t, no longer than hMax, made in place: its
   * length, or why it cannot go on.
   */
  step: (state: Float64Array[], t: number, hMax: number) => number | string;
}

/** Each step's error, relative to the solution's size. */
export const RTOL = 1e-6;
const TOO_SMALL = "the step became too small: the error estimate never settled";

function size(arrays: Float64Array[]) {
  let s = 0;
  for (const a of arrays)
    for (const x of a) {
      const v = Math.abs(x);
      if (v > s || Number.isNaN(v)) s = v;
    }
  return s;
}
const zeros = (m: number, n: number) =>
  Array.from({ length: m }, () => new Float64Array(n));
const copyInto = (to: Float64Array[], from: Float64Array[]) =>
  from.forEach((a, c) => to[c].set(a));
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/** The next step after one of length h with the given error, of order p. */
function nextStep(h: number, preferred: number, err: number, p: number) {
  // A step cut short to land on a snapshot says little about the step it
  // was cut from.
  if (h < 0.5 * preferred) return preferred;
  const grow = err > 0 ? 0.9 * err ** (-1 / p) : 2;
  return h * clamp(grow, 0.2, 2);
}

// ---------------------------------------------------------------- matrices

/**
 * A banded matrix, row-major with 2b + 1 entries a row; b = n − 1 is a full
 * one (joined ends wrap round the corners).
 */
interface Band {
  n: number;
  b: number;
  w: number;
  a: Float64Array;
}
const band = (n: number, b: number): Band => ({
  n,
  b,
  w: 2 * b + 1,
  a: new Float64Array(n * (2 * b + 1)),
});

/**
 * LU without pivoting, in place. The matrices here are I − hθJ, whose
 * symmetric part is positive definite for any equation that does not grow
 * on its own, where elimination without pivoting is stable. A pivot that
 * vanishes anyway says the step is too long for this equation.
 */
function factor(M: Band): boolean {
  const { n, b, w, a } = M;
  for (let k = 0; k < n; k++) {
    const pivot = a[k * w + b];
    if (!(Math.abs(pivot) > 1e-12)) return false;
    const end = Math.min(n - 1, k + b);
    for (let i = k + 1; i <= end; i++) {
      const ik = i * w + k - i + b;
      if (a[ik] === 0) continue;
      const l = a[ik] / pivot;
      a[ik] = l;
      const ri = i * w - i + b;
      const rk = k * w - k + b;
      for (let j = k + 1; j <= end; j++) a[ri + j] -= l * a[rk + j];
    }
  }
  return true;
}

function solve(M: Band, x: Float64Array) {
  const { n, b, w, a } = M;
  for (let i = 0; i < n; i++) {
    let s = x[i];
    const r = i * w - i + b;
    for (let k = Math.max(0, i - b); k < i; k++) s -= a[r + k] * x[k];
    x[i] = s;
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = x[i];
    const r = i * w - i + b;
    const end = Math.min(n - 1, i + b);
    for (let j = i + 1; j <= end; j++) s -= a[r + j] * x[j];
    x[i] = s / a[r + i];
  }
}

function multiply(M: Band, x: Float64Array, out: Float64Array) {
  const { n, b, w, a } = M;
  for (let i = 0; i < n; i++) {
    let s = 0;
    const r = i * w - i + b;
    const end = Math.min(n - 1, i + b);
    for (let j = Math.max(0, i - b); j <= end; j++) s += a[r + j] * x[j];
    out[i] = s;
  }
}

// ---------------------------------------------------------- the Jacobian

/**
 * The Jacobian of the rates, a few columns at a time: columns whose
 * stencils share no row are moved together, coloured greedily.
 */
class Jacobian {
  /**
   * ∂(u_t or u_tt)/∂u, held rows and columns left out. A system's unknowns
   * are interleaved point by point, (point, unknown) at point·mj + unknown,
   * so the matrix stays banded.
   */
  readonly J: Band;
  /** Unknowns interleaved in J: m, or m/2 second order in t. */
  readonly mj: number;
  /**
   * ∂u_tt/∂u_t at each (point, unknown), interleaved as J: a row's own u_t
   * enters its rate only at the point itself, and no row reads another's.
   */
  readonly Jv: Float64Array;
  private readonly groups: number[][] = [];
  private readonly bumped: Float64Array[];
  private readonly out: Float64Array[];

  constructor(private readonly sys: System) {
    const { nx, ny, n, periodic, reach } = sys;
    const [rx, ry] = reach;
    const mj = sys.second ? sys.m / 2 : sys.m;
    this.mj = mj;
    const N = mj * n;
    this.J = band(
      N,
      periodic ? N - 1 : Math.min(N - 1, mj * (rx + ry * nx) + mj - 1)
    );
    this.Jv = new Float64Array(mj * n);
    this.bumped = zeros(sys.m, n);
    this.out = zeros(sys.m, n);
    const colour = new Int32Array(n).fill(-1);
    const near = (i: number, j: number, di: number, dj: number) => {
      const found: number[] = [];
      for (let b = -dj; b <= dj; b++)
        for (let a = -di; a <= di; a++) {
          let p = i + a;
          const q = j + b;
          if (periodic) p = (p + nx) % nx;
          if (p < 0 || p >= nx || q < 0 || q >= ny) continue;
          found.push(q * nx + p);
        }
      return found;
    };
    this.rows = (c) => near(c % nx, Math.floor(c / nx), rx, ry);
    for (let c = 0; c < n; c++) {
      const taken = new Set<number>();
      for (const d of near(c % nx, Math.floor(c / nx), 2 * rx, 2 * ry))
        if (colour[d] >= 0) taken.add(colour[d]);
      let k = 0;
      while (taken.has(k)) k++;
      colour[c] = k;
      (this.groups[k] ??= []).push(c);
    }
  }

  /** The rows a column's value reaches. */
  private readonly rows: (c: number) => number[];

  /** Builds J (and Jv) at the state, whose rates are `base`. */
  build(state: Float64Array[], t: number, base: Float64Array[]) {
    const { sys, J, bumped, out, mj } = this;
    const { held } = sys;
    J.a.fill(0);
    copyInto(bumped, state);
    const eps = (v: number) => 1.5e-8 * (1 + Math.abs(v));
    for (const group of this.groups)
      for (let from = 0; from < mj; from++) {
        const col = bumped[from];
        for (const c of group) col[c] += eps(state[from][c]);
        sys.rate(bumped, t, out);
        for (const c of group) {
          const e = eps(state[from][c]);
          col[c] = state[from][c];
          if (held[from][c]) continue;
          const q = c * mj + from;
          for (const r of this.rows(c))
            for (let to = 0; to < mj; to++) {
              // u_tt's rates are in the second half.
              const rates = sys.second ? mj + to : to;
              if (held[to][r]) continue;
              const p = r * mj + to;
              J.a[p * J.w + q - p + J.b] = (out[rates][r] - base[rates][r]) / e;
            }
        }
      }
    if (sys.second) {
      // Every u_t at once: each reaches only its own row at its own point.
      for (let c = 0; c < mj; c++)
        for (let i = 0; i < sys.n; i++)
          bumped[mj + c][i] += eps(state[mj + c][i]);
      sys.rate(bumped, t, out);
      for (let c = 0; c < mj; c++)
        for (let i = 0; i < sys.n; i++)
          this.Jv[i * mj + c] = held[c][i]
            ? 0
            : (out[mj + c][i] - base[mj + c][i]) / eps(state[mj + c][i]);
    }
  }
}

// ------------------------------------------------------- Crank–Nicolson

export class CrankNicolson implements Stepper {
  /** Accepted steps; the first two are backward Euler. */
  private k = 0;
  private hBefore = 0;
  private readonly f0: Float64Array[];
  private readonly fBefore: Float64Array[];
  private readonly f1: Float64Array[];
  private readonly p: Float64Array[];
  private readonly w: Float64Array[];
  private readonly r: Float64Array[];
  private readonly y0: Float64Array[];
  private readonly jac: Jacobian;
  private readonly M: Band;
  /** hθ the matrix is factored for; 0 when it is not. */
  private factoredFor = 0;
  /** Accepted steps since the Jacobian was built; −1 before it is. */
  private age = -1;
  /** Newton iterations the last solve took: many say the Jacobian is stale. */
  private iterations = 0;
  /** The state f0 holds the rates of. */
  private known?: { u: Float64Array; t: number };
  private readonly scratch: Float64Array;
  private readonly scratchU: Float64Array;
  private readonly scratchJ: Float64Array;

  constructor(
    private readonly sys: System,
    public h: number
  ) {
    const { m, n } = sys;
    [this.f0, this.fBefore, this.f1, this.p, this.w, this.r, this.y0] =
      Array.from({ length: 7 }, () => zeros(m, n));
    this.jac = new Jacobian(sys);
    this.M = band(this.jac.J.n, this.jac.J.b);
    this.scratch = new Float64Array(this.jac.J.n);
    this.scratchU = new Float64Array(this.jac.J.n);
    this.scratchJ = new Float64Array(this.jac.J.n);
  }

  /** M = I − hθJ, or for u_tt the reduced I − (hθ)²J − hθ·Jv. */
  private refactor(ht: number) {
    const { M, jac, sys } = this;
    const { J, Jv } = jac;
    for (let i = 0; i < M.a.length; i++)
      M.a[i] = sys.second ? -ht * ht * J.a[i] : -ht * J.a[i];
    for (let i = 0; i < M.n; i++)
      M.a[i * M.w + M.b] += 1 - (sys.second ? ht * Jv[i] : 0);
    this.factoredFor = factor(M) ? ht : 0;
    return this.factoredFor !== 0;
  }

  /** Solves the Newton system in place: x ← (I − hθF′)⁻¹ x. */
  private apply(x: Float64Array[], ht: number) {
    const { sys, M, scratch } = this;
    if (sys.m === 1) {
      solve(M, x[0]);
      return;
    }
    if (!sys.second) {
      // A system: interleave, solve, and back.
      const { m, n } = sys;
      for (let c = 0; c < m; c++)
        for (let i = 0; i < n; i++) scratch[i * m + c] = x[c][i];
      solve(M, scratch);
      for (let c = 0; c < m; c++)
        for (let i = 0; i < n; i++) x[c][i] = scratch[i * m + c];
      return;
    }
    // δu − hθ δv = ru, δv − hθ(J δu + Jv δv) = rv: eliminate δu. Each
    // unknown's u and u_t interleaved point by point, as in J.
    const { mj } = this.jac;
    const { n } = sys;
    const { scratchU: ru, scratchJ: Jru } = this;
    const rv = scratch;
    for (let c = 0; c < mj; c++)
      for (let i = 0; i < n; i++) {
        ru[i * mj + c] = x[c][i];
        rv[i * mj + c] = x[mj + c][i];
      }
    multiply(this.jac.J, ru, Jru);
    for (let q = 0; q < M.n; q++) rv[q] += ht * Jru[q];
    solve(M, rv);
    for (let c = 0; c < mj; c++)
      for (let i = 0; i < n; i++) {
        const q = i * mj + c;
        x[mj + c][i] = rv[q];
        x[c][i] = sys.held[c][i] ? ru[q] : ru[q] + ht * rv[q];
      }
  }

  step(state: Float64Array[], t: number, hMax: number): number | string {
    const { sys, f0, p, w, r, y0 } = this;
    const { m, n } = sys;
    if (this.known?.u !== state[0] || this.known.t !== t) {
      sys.rate(state, t, f0);
      this.known = { u: state[0], t };
    }
    copyInto(y0, state);
    for (let tries = 0; tries < 60; tries++) {
      const h = Math.min(this.h, hMax);
      if (!(h > 1e-12 * Math.max(1, Math.abs(t)))) return TOO_SMALL;
      const theta = this.k < 2 ? 1 : 0.5;
      const ht = h * theta;
      const t1 = t + h;
      // The predictor: forward Euler, or Adams–Bashforth 2 with unequal steps.
      const ratio = theta === 1 ? 0 : h / this.hBefore;
      for (let c = 0; c < m; c++)
        for (let i = 0; i < n; i++)
          p[c][i] =
            y0[c][i] +
            (theta === 1
              ? h * f0[c][i]
              : (h / 2) *
                ((2 + ratio) * f0[c][i] - ratio * this.fBefore[c][i]));
      sys.hold(p, t1);
      copyInto(w, p);
      // A new Jacobian when Newton slowed on the old one; a new
      // factorisation when the step moved far from the one it was made for.
      const stale = this.age < 0 || (this.age > 0 && this.iterations > 3);
      if (stale || Math.abs(ht / this.factoredFor - 1) > 0.25) {
        if (stale) {
          this.jac.build(y0, t, f0);
          this.age = 0;
          this.iterations = 0;
        }
        if (!this.refactor(ht)) {
          this.h = h / 4;
          continue;
        }
      }
      const scale = Math.max(size(y0), 1e-300);
      let converged = false;
      let last = Infinity;
      for (let it = 0; it < 8; it++) {
        sys.rate(w, t1, this.f1);
        for (let c = 0; c < m; c++)
          for (let i = 0; i < n; i++)
            r[c][i] =
              sys.held[c][i] && (!sys.second || c < this.jac.mj)
                ? 0
                : -(
                    w[c][i] -
                    y0[c][i] -
                    h * ((1 - theta) * f0[c][i] + theta * this.f1[c][i])
                  );
        this.apply(r, ht);
        let moved = 0;
        let finite = true;
        for (let c = 0; c < m; c++)
          for (let i = 0; i < n; i++) {
            w[c][i] += r[c][i];
            moved = Math.max(moved, Math.abs(r[c][i]));
            if (!Number.isFinite(w[c][i])) finite = false;
          }
        sys.hold(w, t1);
        if (!finite) break;
        if (moved <= 0.03 * RTOL * Math.max(scale, size(w))) {
          converged = true;
          this.iterations = it + 1;
          break;
        }
        // Not shrinking fast enough: a fresh Jacobian, or a shorter step.
        if (it > 1 && moved > 0.5 * last) break;
        last = moved;
      }
      if (!converged) {
        if (this.age > 0) {
          this.jac.build(y0, t, f0);
          this.age = 0;
          if (!this.refactor(ht)) this.h = h / 4;
        } else this.h = h / 4;
        continue;
      }
      sys.rate(w, t1, this.f1);
      // Milne's estimate: the trapezoidal rule's error is −h³u‴/12 and
      // Adams–Bashforth 2's 5h³u‴/12 (equal steps); backward Euler's −h²u″/2
      // and forward Euler's h²u″/2.
      const share = theta === 1 ? 0.5 : 1 / (3 * (1 + this.hBefore / h));
      for (let c = 0; c < m; c++)
        for (let i = 0; i < n; i++) r[c][i] = share * (w[c][i] - p[c][i]);
      if (this.factoredFor === ht) this.apply(r, ht);
      const err = size(r) / (RTOL * Math.max(scale, size(w)) + 1e-300);
      const order = theta === 1 ? 2 : 3;
      if (!(err <= 1)) {
        this.h = h * clamp(0.9 * err ** (-1 / order), 0.1, 0.5);
        continue;
      }
      copyInto(state, w);
      copyInto(this.fBefore, f0);
      copyInto(f0, this.f1);
      this.known = { u: state[0], t: t1 };
      this.hBefore = h;
      this.k++;
      this.age++;
      this.h = nextStep(h, this.h, err, order);
      return h;
    }
    return TOO_SMALL;
  }
}

// --------------------------------------------------------------- ETDRK4

/** How an edge reflects for the transform: odd at a held value, else even. */
export type { Reflect };

/** The constant-coefficient linear part ETDRK4 takes exactly. */
export interface Linear {
  /** u's own coefficient. */
  u: number;
  /** Each derivative's coefficient (by subscript): only those L takes. */
  d: Partial<Record<string, number>>;
  /** u_t's coefficient in a u_tt row: −γ for a damping γ. */
  ut?: number;
  dx: number;
  dy: number;
  /** Walls: per axis, the low and high edges' reflection. */
  edges?: [[Reflect, Reflect], [Reflect, Reflect]];
}

/** Which derivatives a transform can take into L. */
export const TAKEN = {
  periodic: ["x", "xx", "xxx", "xxxx"],
  walls: ["xx", "xxxx", "yy"],
};

/** φ1, φ2, φ3 at a complex z: (e^z − 1)/z and so on, with care near 0. */
function phis(zr: number, zi: number, out: Float64Array) {
  const r = Math.hypot(zr, zi);
  if (r < 1) {
    // Σ z^j / (j + k)!, for k = 1, 2, 3.
    for (let k = 1; k <= 3; k++) {
      let pr = 1;
      let pi = 0;
      let fact = 1;
      for (let q = 2; q <= k; q++) fact *= q;
      let sr = 1 / fact;
      let si = 0;
      for (let j = 1; j < 24; j++) {
        [pr, pi] = [pr * zr - pi * zi, pr * zi + pi * zr];
        fact *= j + k;
        sr += pr / fact;
        si += pi / fact;
      }
      out[2 * k - 2] = sr;
      out[2 * k - 1] = si;
    }
    return;
  }
  const ez = Math.exp(zr);
  let pr = ez * Math.cos(zi) - 1;
  let pi = ez * Math.sin(zi);
  const d = zr * zr + zi * zi;
  let fact = 1;
  for (let k = 1; k <= 3; k++) {
    // φ_k = (φ_{k−1} − 1/(k−1)!) / z.
    const qr = (pr * zr + pi * zi) / d;
    const qi = (pi * zr - pr * zi) / d;
    out[2 * k - 2] = qr;
    out[2 * k - 1] = qi;
    fact *= k;
    pr = qr - 1 / fact;
    pi = qi;
  }
}

/** e^z, φ1, φ2, φ3 at z, as re/im pairs. */
function basis(zr: number, zi: number, out: Float64Array) {
  const e = Math.exp(zr);
  out[0] = e * Math.cos(zi);
  out[1] = e * Math.sin(zi);
  phis(zr, zi, out.subarray(2));
}

/**
 * Eigenvalues closer than this take the contour: the plain quotient loses
 * a factor of about 1/gap to cancellation, 16 units in the last place here.
 */
const CLOSE = 1 / 8;
/** The contour's most points; most pairs need fewer (dividedBasis). */
const CONTOUR = 64;

/**
 * The divided differences f[z1, z2] of e^z, φ1, φ2, φ3, which with f(z1)
 * give f of a 2×2 matrix whose eigenvalues are z1 and z2:
 * f(Z) = f(z1) I + f[z1, z2] (Z − z1 I), the Newton form of Sylvester's
 * formula, valid when Z cannot be diagonalised too (z1 = z2, f[z, z] =
 * f′(z)). Apart, (f(z1) − f(z2))/(z1 − z2) loses only a factor of about
 * 1/|z1 − z2| to cancellation. Close (CLOSE), that grows without bound, so
 * it is Kassam–Trefethen's contour integral instead:
 * f[z1, z2] = (1/2πi)∮ f(w) / ((w − z1)(w − z2)) dw on the circle of radius
 * 1 round their midpoint, by the trapezoidal rule, which converges
 * geometrically, with M points enough for 10⁻¹⁷. A
 * circle round eigenvalues far apart would need a radius where e^w is
 * huge, so the contour is kept to the close pairs, where Kassam and
 * Trefethen use it.
 */
function dividedBasis(
  z1r: number,
  z1i: number,
  z2r: number,
  z2i: number,
  f1: Float64Array,
  out: Float64Array,
  scratch: Float64Array
) {
  const dr = z1r - z2r;
  const di = z1i - z2i;
  const gap = Math.hypot(dr, di);
  if (gap >= CLOSE) {
    basis(z2r, z2i, scratch);
    const d2 = dr * dr + di * di;
    for (let q = 0; q < 8; q += 2) {
      const nr = f1[q] - scratch[q];
      const ni = f1[q + 1] - scratch[q + 1];
      out[q] = (nr * dr + ni * di) / d2;
      out[q + 1] = (ni * dr - nr * di) / d2;
    }
    return;
  }
  const cr = (z1r + z2r) / 2;
  const ci = (z1i + z2i) / 2;
  // (Δ/2)², Δ = z1 − z2.
  const hr = (dr * dr - di * di) / 4;
  const hi = (2 * dr * di) / 4;
  out.fill(0);
  // The trapezoid's error on the unit circle is f's own Taylor terms past
  // the M-th, about 1/M! (20 points), and the poles', (gap/2)^M: each
  // under 10⁻¹⁷.
  const M = Math.min(
    CONTOUR,
    Math.max(20, Math.ceil(39.2 / Math.log(2 / Math.max(gap, 1e-300))))
  );
  for (let j = 0; j < M; j++) {
    const th = (2 * Math.PI * (j + 0.5)) / M;
    const er = Math.cos(th);
    const ei = Math.sin(th);
    basis(cr + er, ci + ei, scratch);
    // weight = e^{iθ} / (e^{2iθ} − (Δ/2)²), the radius being 1.
    const br = Math.cos(2 * th) - hr;
    const bi = Math.sin(2 * th) - hi;
    const b2 = br * br + bi * bi;
    const wr = (er * br + ei * bi) / b2;
    const wi = (ei * br - er * bi) / b2;
    for (let q = 0; q < 8; q += 2) {
      out[q] += (scratch[q] * wr - scratch[q + 1] * wi) / M;
      out[q + 1] += (scratch[q] * wi + scratch[q + 1] * wr) / M;
    }
  }
}

type Pair = [Float64Array, Float64Array];
/** One modal array per component: [û], or [û, v̂] for u_tt. */
type Vec = Pair[];
/** A block's matrix of modal arrays, row by row: 1×1, or 2×2 for u_tt. */
type Mat = Pair[][];
type Coefficients = Record<
  "E" | "E2" | "Q" | "f1" | "f2" | "f3" | "g1" | "g2",
  Mat
>;
/** Each coefficient as a combination of e^z, φ1, φ2, φ3 (times h). */
const RECIPES: [keyof Coefficients, boolean, number[]][] = [
  // [name, at hL/2, weights of e^z, φ1, φ2, φ3 (φ's times h)]
  ["E", false, [1, 0, 0, 0]],
  ["E2", true, [1, 0, 0, 0]],
  ["Q", true, [0, 0.5, 0, 0]],
  ["f1", false, [0, 1, -3, 4]],
  ["f2", false, [0, 0, 1, -2]],
  ["f3", false, [0, 0, -1, 4]],
  ["g1", false, [0, 1, 0, 0]],
  ["g2", false, [0, 0, 1, 0]],
];

/**
 * One unknown's modes: the transform that diagonalises its linear part,
 * the eigenvalues λ, and ETDRK4's coefficients for a step. A row first
 * order in t has one number per mode. A u_tt row is first order in
 * [u, u_t], and each mode is a 2×2 block [[0, 1], [λ, −γ]]: the transform
 * that diagonalises u's space part leaves u_t's damping on the same mode.
 */
class Modes {
  /** Modes. */
  readonly K: number;
  readonly lr: Float64Array;
  readonly li: Float64Array;
  /** Components a mode carries: 1, or 2 for [u, u_t]. */
  readonly s: 1 | 2;
  /** u_t's coefficient in a block. */
  private readonly ut: number;
  /** The coefficients for the last step asked for. */
  co!: Coefficients;
  /** Coefficients by step: a few step lengths recur. */
  private readonly made = new Map<number, Coefficients>();
  readonly forward: (
    x: Float64Array,
    re: Float64Array,
    im: Float64Array
  ) => void;
  readonly back: (re: Float64Array, im: Float64Array, x: Float64Array) => void;
  readonly buf: Record<string, Vec> = {};
  /** The identity, for a term with no coefficient. */
  readonly one: Mat;

  constructor(sys: System, lin: Linear, s: 1 | 2 = 1) {
    const { nx, ny, n } = sys;
    this.s = s;
    this.ut = lin.ut ?? 0;
    const pair = (): Pair => [new Float64Array(n), new Float64Array(n)];
    const c = (k: string) => lin.d[k] ?? 0;
    if (sys.periodic) {
      // The discrete Fourier transform on the joined line, by FFT; each
      // difference's symbol at θ = 2πk/n.
      this.K = nx;
      const fft = new Fft(nx);
      const sr = new Float64Array(nx);
      const si = new Float64Array(nx);
      this.forward = (x, re, im) => {
        for (let j = 0; j < nx; j++) {
          re[j] = x[j];
          im[j] = 0;
        }
        fft.transform(re, im, -1);
      };
      this.back = (re, im, x) => {
        sr.set(re.subarray(0, nx));
        si.set(im.subarray(0, nx));
        fft.transform(sr, si, 1);
        for (let j = 0; j < nx; j++) x[j] = sr[j] / nx;
      };
      this.lr = new Float64Array(nx);
      this.li = new Float64Array(nx);
      const h = lin.dx;
      for (let k = 0; k < nx; k++) {
        const th = (2 * Math.PI * k) / nx;
        const s2 = Math.sin(th / 2) ** 2;
        this.lr[k] =
          lin.u -
          (4 * s2 * c("xx")) / h ** 2 +
          (16 * s2 * s2 * c("xxxx")) / h ** 4;
        this.li[k] =
          (Math.sin(th) * c("x")) / h +
          ((Math.sin(2 * th) - 2 * Math.sin(th)) * c("xxx")) / h ** 3;
      }
    } else {
      const [ex, ey] = lin.edges ?? [
        ["even", "even"],
        ["even", "even"],
      ];
      const X = new Trig(nx, lin.dx, ex);
      const Y = new Trig(ny, lin.dy, ey);
      this.K = X.count * Y.count;
      const cx = X.count;
      const cy = Y.count;
      const dense = new Float64Array(this.K);
      const colA = new Float64Array(cy);
      const colB = new Float64Array(cy);
      // Sines and cosines along each line, two lines to an FFT.
      const both = (toModes: boolean) => {
        for (let q = 0; q < cy; q += 2)
          X.pair(
            toModes,
            dense.subarray(q * cx, (q + 1) * cx),
            q + 1 < cy ? dense.subarray((q + 1) * cx, (q + 2) * cx) : undefined
          );
        if (cy === 1) return;
        for (let r = 0; r < cx; r += 2) {
          const two = r + 1 < cx;
          for (let q = 0; q < cy; q++) {
            colA[q] = dense[q * cx + r];
            if (two) colB[q] = dense[q * cx + r + 1];
          }
          Y.pair(toModes, colA, two ? colB : undefined);
          for (let q = 0; q < cy; q++) {
            dense[q * cx + r] = colA[q];
            if (two) dense[q * cx + r + 1] = colB[q];
          }
        }
      };
      this.forward = (x, re, im) => {
        for (let q = 0; q < cy; q++)
          for (let r = 0; r < cx; r++)
            dense[q * cx + r] = x[(q + Y.first) * nx + r + X.first];
        both(true);
        re.set(dense);
        im.fill(0);
      };
      this.back = (re, _im, x) => {
        dense.set(re.subarray(0, this.K));
        both(false);
        for (let q = 0; q < cy; q++)
          for (let r = 0; r < cx; r++)
            x[(q + Y.first) * nx + r + X.first] = dense[q * cx + r];
      };
      this.lr = new Float64Array(this.K);
      this.li = new Float64Array(this.K);
      for (let q = 0; q < Y.count; q++)
        for (let r = 0; r < X.count; r++)
          this.lr[q * X.count + r] =
            lin.u +
            c("xx") * X.mu[r] +
            c("xxxx") * X.mu[r] ** 2 +
            c("yy") * Y.mu[q];
    }
    this.n = n;
    for (const k of ["u", "a", "b", "c", "Nu", "Na", "Nb", "Nc", "u1", "e"])
      this.buf[k] = Array.from({ length: s }, pair);
    this.one = Array.from({ length: s }, (_, i) =>
      Array.from({ length: s }, (_, j): Pair => {
        const p = pair();
        if (i === j) p[0].fill(1);
        return p;
      })
    );
  }

  private readonly n: number;

  coefficients(h: number) {
    const known = this.made.get(h);
    if (known) {
      this.co = known;
      return;
    }
    const { s } = this;
    const mat = (): Mat =>
      Array.from({ length: s }, () =>
        Array.from(
          { length: s },
          (): Pair => [new Float64Array(this.n), new Float64Array(this.n)]
        )
      );
    const co = Object.fromEntries(
      RECIPES.map(([name]) => [name, mat()])
    ) as Coefficients;
    if (s === 1) this.scalars(h, co);
    else this.blocks(h, co);
    if (this.made.size >= 8) this.made.delete(this.made.keys().next().value!);
    this.made.set(h, co);
    this.co = co;
  }

  private scalars(h: number, co: Coefficients) {
    const ph = new Float64Array(6);
    const set = (to: Mat, k: number, r: number, i: number) => {
      to[0][0][0][k] = r;
      to[0][0][1][k] = i;
    };
    const { E, E2, Q, f1, f2, f3, g1, g2 } = co;
    for (let k = 0; k < this.K; k++) {
      const zr = h * this.lr[k];
      const zi = h * this.li[k];
      const e = Math.exp(zr);
      set(E, k, e * Math.cos(zi), e * Math.sin(zi));
      const e2 = Math.exp(zr / 2);
      set(E2, k, e2 * Math.cos(zi / 2), e2 * Math.sin(zi / 2));
      phis(zr / 2, zi / 2, ph);
      set(Q, k, (h / 2) * ph[0], (h / 2) * ph[1]);
      phis(zr, zi, ph);
      const [p1r, p1i, p2r, p2i, p3r, p3i] = ph;
      set(f1, k, h * (p1r - 3 * p2r + 4 * p3r), h * (p1i - 3 * p2i + 4 * p3i));
      set(f2, k, h * (p2r - 2 * p3r), h * (p2i - 2 * p3i));
      set(f3, k, h * (4 * p3r - p2r), h * (4 * p3i - p2i));
      set(g1, k, h * p1r, h * p1i);
      set(g2, k, h * p2r, h * p2i);
    }
  }

  /**
   * Each mode's block hL = h[[0, 1], [λ, γ']] (γ' = u_t's coefficient):
   * its eigenvalues z = h(γ'/2 ± √(γ'²/4 + λ)), and each coefficient
   * f(hL) = f(z1) I + f[z1, z2](hL − z1 I) (dividedBasis), at hL and hL/2.
   */
  private blocks(h: number, co: Coefficients) {
    const at = new Float64Array(8);
    const dd = new Float64Array(8);
    const scratch = new Float64Array(8);
    const g = this.ut;
    for (let k = 0; k < this.K; k++) {
      // √(g²/4 + λ), principal.
      const ar = (g * g) / 4 + this.lr[k];
      const ai = this.li[k];
      const mod = Math.hypot(ar, ai);
      let sr = Math.sqrt((mod + ar) / 2);
      let si = Math.sqrt(Math.max(0, (mod - ar) / 2));
      if (ai < 0) si = -si;
      if (!Number.isFinite(sr)) sr = 0;
      for (const half of [false, true]) {
        const t = half ? h / 2 : h;
        const z1r = t * (g / 2 + sr);
        const z1i = t * si;
        const z2r = t * (g / 2 - sr);
        const z2i = -t * si;
        basis(z1r, z1i, at);
        dividedBasis(z1r, z1i, z2r, z2i, at, dd, scratch);
        for (const [name, onHalf, w] of RECIPES) {
          if (onHalf !== half) continue;
          // The function's value at z1 and its divided difference; the φ's
          // come times h, e^z alone.
          let fr = w[0] * at[0];
          let fi = w[0] * at[1];
          let Dr = w[0] * dd[0];
          let Di = w[0] * dd[1];
          for (let q = 1; q < 4; q++) {
            fr += h * w[q] * at[2 * q];
            fi += h * w[q] * at[2 * q + 1];
            Dr += h * w[q] * dd[2 * q];
            Di += h * w[q] * dd[2 * q + 1];
          }
          // tL − z1 I = [[−z1, t], [tλ, tγ' − z1]].
          const M = co[name];
          const put = (i: number, j: number, r: number, im: number) => {
            M[i][j][0][k] = r;
            M[i][j][1][k] = im;
          };
          put(0, 0, fr - (Dr * z1r - Di * z1i), fi - (Dr * z1i + Di * z1r));
          put(0, 1, t * Dr, t * Di);
          const lr = t * this.lr[k];
          const li = t * this.li[k];
          put(1, 0, Dr * lr - Di * li, Dr * li + Di * lr);
          const br = t * g - z1r;
          const bi = -z1i;
          put(1, 1, fr + (Dr * br - Di * bi), fi + (Dr * bi + Di * br));
        }
      }
    }
  }

  /** Each component's transform into x̂. */
  load(xs: Float64Array[], xh: Vec) {
    xs.forEach((x, q) => this.forward(x, xh[q][0], xh[q][1]));
  }

  /** N̂ = T(rate) − L x̂, for a state whose transform is xh. */
  nonlinear(rates: Float64Array[], xh: Vec, out: Vec) {
    rates.forEach((r, q) => this.forward(r, out[q][0], out[q][1]));
    const { lr, li } = this;
    const [o0] = out;
    const [x0] = xh;
    if (this.s === 1) {
      for (let k = 0; k < this.K; k++) {
        o0[0][k] -= lr[k] * x0[0][k] - li[k] * x0[1][k];
        o0[1][k] -= lr[k] * x0[1][k] + li[k] * x0[0][k];
      }
      return;
    }
    // [u, v]' = [[0, 1], [λ, γ']] [u, v] + N.
    const [, o1] = out;
    const [, x1] = xh;
    const g = this.ut;
    for (let k = 0; k < this.K; k++) {
      o0[0][k] -= x1[0][k];
      o0[1][k] -= x1[1][k];
      o1[0][k] -= lr[k] * x0[0][k] - li[k] * x0[1][k] + g * x1[0][k];
      o1[1][k] -= lr[k] * x0[1][k] + li[k] * x0[0][k] + g * x1[1][k];
    }
  }

  /** to = Σ scale·M v over the terms, M a block per mode. */
  combine(to: Vec, terms: [Mat, Vec, number][]) {
    const { s, K } = this;
    for (let i = 0; i < s; i++) {
      const [tr, ti] = to[i];
      for (let k = 0; k < K; k++) {
        let r = 0;
        let im = 0;
        for (const [M, v, sc] of terms)
          for (let j = 0; j < s; j++) {
            const [cr, ci] = M[i][j];
            const [vr, vi] = v[j];
            r += sc * (cr[k] * vr[k] - ci[k] * vi[k]);
            im += sc * (cr[k] * vi[k] + ci[k] * vr[k]);
          }
        tr[k] = r;
        ti[k] = im;
      }
    }
  }
}

export class Etdrk4 implements Stepper {
  /** Per unknown: its modes, and which state arrays they carry. */
  private readonly modes: Modes[];
  private readonly parts: number[][];
  private readonly f: Float64Array[];
  private readonly g: Float64Array[];

  /**
   * One Linear per unknown. Second order in t, the state is
   * [u₁ … u_k, (u₁)_t … (u_k)_t], and unknown c's block is arrays c and
   * c + k; first order, unknown c is array c.
   */
  constructor(
    private readonly sys: System,
    lins: Linear[],
    public h: number
  ) {
    const k = lins.length;
    this.parts = lins.map((_, c) => (sys.second ? [c, c + k] : [c]));
    this.modes = lins.map((lin) => new Modes(sys, lin, sys.second ? 2 : 1));
    this.f = zeros(sys.m, sys.n);
    this.g = zeros(sys.m, sys.n);
  }

  step(state: Float64Array[], t: number, hMax: number): number | string {
    const { sys, modes, f, parts } = this;
    const pick = (xs: Float64Array[], c: number) => parts[c].map((p) => xs[p]);
    const stage = () => state.map((u) => Float64Array.from(u));
    const [xa, xb, xc, x1] = [stage(), stage(), stage(), stage()];
    sys.rate(state, t, f);
    modes.forEach((md, c) => {
      md.load(pick(state, c), md.buf.u);
      md.nonlinear(pick(f, c), md.buf.u, md.buf.Nu);
    });
    /** Each unknown's x̂ back on the grid at time s, edges held. */
    const at = (key: string, x: Float64Array[], s: number) => {
      modes.forEach((md, c) =>
        parts[c].forEach((p, q) =>
          md.back(md.buf[key][q][0], md.buf[key][q][1], x[p])
        )
      );
      sys.hold(x, s);
    };
    /** The rates at x, and each unknown's N̂ from them. */
    const N = (x: Float64Array[], s: number, key: string, into: string) => {
      sys.rate(x, s, f);
      modes.forEach((md, c) =>
        md.nonlinear(pick(f, c), md.buf[key], md.buf[into])
      );
    };
    for (let tries = 0; tries < 60; tries++) {
      // Steps on a ladder of quarter powers of 2, so the coefficients of
      // a few lengths serve the whole run; a step that reaches the next
      // snapshot lands on it.
      const h =
        hMax <= this.h ? hMax : 2 ** (Math.floor(4 * Math.log2(this.h)) / 4);
      if (!(h > 1e-12 * Math.max(1, Math.abs(t)))) return TOO_SMALL;
      for (const md of modes) {
        md.coefficients(h);
        const { E2, Q } = md.co;
        const { u, a, Nu } = md.buf;
        md.combine(a, [
          [E2, u, 1],
          [Q, Nu, 1],
        ]);
      }
      at("a", xa, t + h / 2);
      N(xa, t + h / 2, "a", "Na");
      for (const md of modes) {
        const { E2, Q } = md.co;
        md.combine(md.buf.b, [
          [E2, md.buf.u, 1],
          [Q, md.buf.Na, 1],
        ]);
      }
      at("b", xb, t + h / 2);
      N(xb, t + h / 2, "b", "Nb");
      // c = E2 a + Q (2 Nb − Nu)
      for (const md of modes) {
        const { E2, Q } = md.co;
        md.combine(md.buf.c, [
          [E2, md.buf.a, 1],
          [Q, md.buf.Nb, 2],
          [Q, md.buf.Nu, -1],
        ]);
      }
      at("c", xc, t + h);
      N(xc, t + h, "c", "Nc");
      for (const md of modes) {
        const { E, f1, f2, f3, g1, g2 } = md.co;
        const { u, Nu, Na, Nb, Nc, u1, e } = md.buf;
        md.combine(u1, [
          [E, u, 1],
          [f1, Nu, 1],
          [f2, Na, 2],
          [f2, Nb, 2],
          [f3, Nc, 1],
        ]);
        // The second-order step from the same stages: E u + g1 Nu + g2 (Nc − Nu).
        md.combine(e, [
          [md.one, u1, 1],
          [E, u, -1],
          [g1, Nu, -1],
          [g2, Nc, -1],
          [g2, Nu, 1],
        ]);
      }
      at("u1", x1, t + h);
      let err = 0;
      modes.forEach((md, c) =>
        parts[c].forEach((p, q) => {
          const g = this.g[p];
          g.fill(0);
          md.back(md.buf.e[q][0], md.buf.e[q][1], g);
          let finite = true;
          for (const v of x1[p]) if (!Number.isFinite(v)) finite = false;
          // Each array against its own size: v may be far smaller than u.
          const scale = Math.max(size([state[p]]), size([x1[p]]));
          err = Math.max(
            err,
            finite ? size([g]) / (RTOL * scale + 1e-300) : Infinity
          );
        })
      );
      if (!(err <= 1)) {
        this.h =
          h *
          clamp(Number.isFinite(err) ? 0.9 * err ** (-1 / 3) : 0.25, 0.1, 0.5);
        continue;
      }
      copyInto(state, x1);
      this.h = nextStep(h, this.h, err, 3);
      return h;
    }
    return TOO_SMALL;
  }
}
