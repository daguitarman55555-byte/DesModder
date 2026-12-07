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
 *   is. The error compares the step with a second-order exponential step
 *   from the same stages.
 */

/** The semi-discrete system: the grid, the rates, the held points. */
export interface System {
  nx: number;
  ny: number;
  /** Points: nx·ny. */
  n: number;
  /** Arrays in the state: [u]; [u, u_t] when second; [u, v, …] a system. */
  m: number;
  /** One unknown, second order in t: the state is [u, u_t]. */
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
  for (const a of arrays) for (const v of a) s = Math.max(s, Math.abs(v));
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
   * are interleaved point by point, (point, unknown) at point·m + unknown,
   * so the matrix stays banded.
   */
  readonly J: Band;
  /** Unknowns interleaved in J: 1 for one row (u_tt included), m a system. */
  readonly mj: number;
  /** ∂u_tt/∂u_t at each point: u_t enters a point's rate only there. */
  readonly Jv: Float64Array;
  private readonly groups: number[][] = [];
  private readonly bumped: Float64Array[];
  private readonly out: Float64Array[];

  constructor(private readonly sys: System) {
    const { nx, ny, n, periodic, reach } = sys;
    const [rx, ry] = reach;
    const mj = sys.second ? 1 : sys.m;
    this.mj = mj;
    const N = mj * n;
    this.J = band(
      N,
      periodic ? N - 1 : Math.min(N - 1, mj * (rx + ry * nx) + mj - 1)
    );
    this.Jv = new Float64Array(n);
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
              // u_tt's rates are the second array's.
              const rates = sys.second ? 1 : to;
              if (held[sys.second ? 0 : to][r]) continue;
              const p = r * mj + to;
              J.a[p * J.w + q - p + J.b] = (out[rates][r] - base[rates][r]) / e;
            }
        }
      }
    if (sys.second) {
      for (let i = 0; i < sys.n; i++) bumped[1][i] += eps(state[1][i]);
      sys.rate(bumped, t, out);
      for (let i = 0; i < sys.n; i++)
        this.Jv[i] = held[0][i]
          ? 0
          : (out[1][i] - base[1][i]) / eps(state[1][i]);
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
    // δu − hθ δv = ru, δv − hθ(J δu + Jv δv) = rv: eliminate δu.
    const [ru, rv] = x;
    multiply(this.jac.J, ru, scratch);
    for (let i = 0; i < sys.n; i++) rv[i] += ht * scratch[i];
    solve(M, rv);
    for (let i = 0; i < sys.n; i++) if (!sys.held[0][i]) ru[i] += ht * rv[i];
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
              sys.held[c][i] && (c === 0 || !sys.second)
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
export type Reflect = "odd" | "even";

/** The constant-coefficient linear part ETDRK4 takes exactly. */
export interface Linear {
  /** u's own coefficient. */
  u: number;
  /** Each derivative's coefficient (by subscript): only those L takes. */
  d: Partial<Record<string, number>>;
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

/** Inverts a small dense matrix by Gauss–Jordan with partial pivoting. */
function invert(A: Float64Array, n: number): Float64Array {
  const a = Float64Array.from(A);
  const inv = new Float64Array(n * n);
  for (let i = 0; i < n; i++) inv[i * n + i] = 1;
  for (let k = 0; k < n; k++) {
    let best = k;
    for (let i = k + 1; i < n; i++)
      if (Math.abs(a[i * n + k]) > Math.abs(a[best * n + k])) best = i;
    if (best !== k)
      for (let j = 0; j < n; j++) {
        [a[k * n + j], a[best * n + j]] = [a[best * n + j], a[k * n + j]];
        [inv[k * n + j], inv[best * n + j]] = [
          inv[best * n + j],
          inv[k * n + j],
        ];
      }
    const pivot = a[k * n + k];
    for (let j = 0; j < n; j++) {
      a[k * n + j] /= pivot;
      inv[k * n + j] /= pivot;
    }
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const f = a[i * n + k];
      if (f === 0) continue;
      for (let j = 0; j < n; j++) {
        a[i * n + j] -= f * a[k * n + j];
        inv[i * n + j] -= f * inv[k * n + j];
      }
    }
  }
  return inv;
}

/**
 * One axis between walls: the points the transform moves (held edges are
 * not among them), its modes (sines at an odd edge, cosines at an even one,
 * quarter waves when the two differ) and u_xx's eigenvalue on each.
 */
interface Axis {
  first: number;
  count: number;
  V: Float64Array;
  inverse: Float64Array;
  /** u_xx's eigenvalue on each mode. */
  mu: Float64Array;
}
function axis(points: number, d: number, [lo, hi]: [Reflect, Reflect]): Axis {
  if (points === 1)
    return {
      first: 0,
      count: 1,
      V: Float64Array.of(1),
      inverse: Float64Array.of(1),
      mu: Float64Array.of(0),
    };
  const N = points - 1;
  const first = lo === "odd" ? 1 : 0;
  const last = hi === "odd" ? N - 1 : N;
  const count = last - first + 1;
  const quarter = lo !== hi;
  const mode = (k: number, i: number) => {
    const theta =
      ((quarter ? k + 0.5 : k + (lo === "odd" ? 1 : 0)) * Math.PI) / N;
    return {
      theta,
      v: lo === "odd" ? Math.sin(theta * i) : Math.cos(theta * i),
    };
  };
  const V = new Float64Array(count * count);
  const mu = new Float64Array(count);
  for (let k = 0; k < count; k++) {
    mu[k] = (-4 * Math.sin(mode(k, 0).theta / 2) ** 2) / (d * d);
    for (let r = 0; r < count; r++) V[r * count + k] = mode(k, first + r).v;
  }
  return { first, count, V, inverse: invert(V, count), mu };
}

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

type Pair = [Float64Array, Float64Array];

/**
 * One unknown's modes: the transform that diagonalises its linear part,
 * the eigenvalues λ, and ETDRK4's coefficients for a step.
 */
class Modes {
  /** Modes. */
  readonly K: number;
  readonly lr: Float64Array;
  readonly li: Float64Array;
  /** The coefficients for the step they were made for. */
  private made = NaN;
  readonly co: Record<
    "E" | "E2" | "Q" | "f1" | "f2" | "f3" | "g1" | "g2",
    Pair
  >;
  readonly forward: (
    x: Float64Array,
    re: Float64Array,
    im: Float64Array
  ) => void;
  readonly back: (re: Float64Array, im: Float64Array, x: Float64Array) => void;
  readonly buf: Record<string, Pair> = {};
  /** Ones, for a term with no coefficient. */
  readonly one: Pair;

  constructor(sys: System, lin: Linear) {
    const { nx, ny, n } = sys;
    const pair = (): Pair => [new Float64Array(n), new Float64Array(n)];
    const c = (k: string) => lin.d[k] ?? 0;
    if (sys.periodic) {
      // The discrete Fourier transform on the joined line; each
      // difference's symbol at θ = 2πk/n.
      this.K = nx;
      const cos = Float64Array.from({ length: nx }, (_, j) =>
        Math.cos((2 * Math.PI * j) / nx)
      );
      const sin = Float64Array.from({ length: nx }, (_, j) =>
        Math.sin((2 * Math.PI * j) / nx)
      );
      this.forward = (x, re, im) => {
        for (let k = 0; k < nx; k++) {
          let sr = 0;
          let si = 0;
          for (let j = 0, q = 0; j < nx; j++, q += k) {
            if (q >= nx) q -= nx;
            sr += x[j] * cos[q];
            si -= x[j] * sin[q];
          }
          re[k] = sr;
          im[k] = si;
        }
      };
      this.back = (re, im, x) => {
        for (let j = 0; j < nx; j++) {
          let s = 0;
          for (let k = 0, q = 0; k < nx; k++, q += j) {
            if (q >= nx) q -= nx;
            s += re[k] * cos[q] - im[k] * sin[q];
          }
          x[j] = s / nx;
        }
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
      const X = axis(nx, lin.dx, ex);
      const Y = axis(ny, lin.dy, ey);
      this.K = X.count * Y.count;
      const cx = X.count;
      const cy = Y.count;
      const tmp = new Float64Array(this.K);
      const dense = new Float64Array(this.K);
      // out = A · grid · Bᵀ over the free rectangle, row by row.
      const apply2 = (
        grid: Float64Array,
        A: Float64Array,
        B: Float64Array,
        out: Float64Array
      ) => {
        for (let q = 0; q < cy; q++) {
          const row = q * cx;
          for (let r = 0; r < cx; r++) {
            let s = 0;
            const a = r * cx;
            for (let i = 0; i < cx; i++) s += A[a + i] * grid[row + i];
            tmp[row + r] = s;
          }
        }
        out.fill(0, 0, this.K);
        for (let q = 0; q < cy; q++) {
          const row = q * cx;
          for (let j = 0; j < cy; j++) {
            const b = B[q * cy + j];
            if (b === 0) continue;
            const from = j * cx;
            for (let r = 0; r < cx; r++) out[row + r] += b * tmp[from + r];
          }
        }
      };
      this.forward = (x, re, im) => {
        for (let q = 0; q < cy; q++)
          for (let r = 0; r < cx; r++)
            dense[q * cx + r] = x[(q + Y.first) * nx + r + X.first];
        apply2(dense, X.inverse, Y.inverse, re);
        im.fill(0);
      };
      this.back = (re, _im, x) => {
        apply2(re, X.V, Y.V, dense);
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
    this.co = {
      E: pair(),
      E2: pair(),
      Q: pair(),
      f1: pair(),
      f2: pair(),
      f3: pair(),
      g1: pair(),
      g2: pair(),
    };
    for (const k of ["u", "a", "b", "c", "Nu", "Na", "Nb", "Nc", "u1", "e"])
      this.buf[k] = pair();
    this.one = [new Float64Array(n).fill(1), new Float64Array(n)];
  }

  coefficients(h: number) {
    if (h === this.made) return;
    this.made = h;
    const { E, E2, Q, f1, f2, f3, g1, g2 } = this.co;
    const ph = new Float64Array(6);
    const set = (to: Pair, k: number, r: number, i: number) => {
      to[0][k] = r;
      to[1][k] = i;
    };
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

  /** N̂ = T(rate) − λ x̂, for a state whose transform is xh. */
  nonlinear(rate: Float64Array, xh: Pair, out: Pair) {
    this.forward(rate, out[0], out[1]);
    for (let k = 0; k < this.K; k++) {
      out[0][k] -= this.lr[k] * xh[0][k] - this.li[k] * xh[1][k];
      out[1][k] -= this.lr[k] * xh[1][k] + this.li[k] * xh[0][k];
    }
  }

  /** to = Σ coefficient·vector over the terms, as complex numbers. */
  combine(to: Pair, terms: [Pair, Pair, number][]) {
    for (let k = 0; k < this.K; k++) {
      let r = 0;
      let i = 0;
      for (const [c, v, s] of terms) {
        r += s * (c[0][k] * v[0][k] - c[1][k] * v[1][k]);
        i += s * (c[0][k] * v[1][k] + c[1][k] * v[0][k]);
      }
      to[0][k] = r;
      to[1][k] = i;
    }
  }
}

export class Etdrk4 implements Stepper {
  /** Per unknown. */
  private readonly modes: Modes[];
  private readonly f: Float64Array[];
  private readonly g: Float64Array[];

  constructor(
    private readonly sys: System,
    lins: Linear[],
    public h: number
  ) {
    this.modes = lins.map((lin) => new Modes(sys, lin));
    this.f = zeros(sys.m, sys.n);
    this.g = zeros(sys.m, sys.n);
  }

  step(state: Float64Array[], t: number, hMax: number): number | string {
    const { sys, modes, f } = this;
    const m = modes.length;
    const stage = () => state.map((u) => Float64Array.from(u));
    const [xa, xb, xc, x1] = [stage(), stage(), stage(), stage()];
    sys.rate(state, t, f);
    modes.forEach((md, c) => {
      md.forward(state[c], md.buf.u[0], md.buf.u[1]);
      md.nonlinear(f[c], md.buf.u, md.buf.Nu);
    });
    /** Each unknown's x̂ back on the grid at time s, edges held. */
    const at = (key: string, x: Float64Array[], s: number) => {
      modes.forEach((md, c) => md.back(md.buf[key][0], md.buf[key][1], x[c]));
      sys.hold(x, s);
    };
    /** The rates at x, and each unknown's N̂ from them. */
    const N = (x: Float64Array[], s: number, key: string, into: string) => {
      sys.rate(x, s, f);
      modes.forEach((md, c) => md.nonlinear(f[c], md.buf[key], md.buf[into]));
    };
    for (let tries = 0; tries < 60; tries++) {
      const h = Math.min(this.h, hMax);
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
      for (let c = 0; c < m; c++) {
        const g = this.g[c];
        g.fill(0);
        modes[c].back(modes[c].buf.e[0], modes[c].buf.e[1], g);
        let finite = true;
        for (const v of x1[c]) if (!Number.isFinite(v)) finite = false;
        // Each unknown against its own size: v may be far smaller than u.
        const scale = Math.max(size([state[c]]), size([x1[c]]));
        err = Math.max(
          err,
          finite ? size([g]) / (RTOL * scale + 1e-300) : Infinity
        );
      }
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
