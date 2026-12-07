/**
 * Shock-capturing steps for rows first order in space, where the method of
 * lines' central differences ring at a shock and let it move at the wrong
 * speed.
 *
 * A conservation law u_t + f(u)_x + g(u)_y = s takes Godunov's flux: the
 * exact flux of the Riemann problem between the two states at each face,
 * min f over [u_L, u_R] when u_L ≤ u_R and max f over [u_R, u_L] otherwise
 * (Osher's formula, true for any f, convex or not). The faces' states are
 * MUSCL's, the cell's slope limited by minmod, so the scheme is second
 * order where the solution is smooth and never makes a new extremum. Time
 * steps are SSP-RK3's (Shu–Osher), which keep that property for steps up to
 * the forward Euler limit.
 */
import type { Stepper } from "./stiff";

/** The smaller slope when both agree in sign; 0 at an extremum. */
export function minmod(a: number, b: number): number {
  if (a > 0 && b > 0) return a < b ? a : b;
  if (a < 0 && b < 0) return a > b ? a : b;
  return 0;
}

/**
 * f on [lo, hi], tabulated from its slope a = f′ at n + 1 even points by
 * the trapezium rule; f is known up to a constant, which no difference of
 * fluxes sees.
 */
export class FluxTable {
  readonly f: Float64Array;
  readonly a: Float64Array;
  lo = 0;
  hi = 0;
  private du = 1;
  /** The largest |f′| on the table. */
  speed = 0;

  constructor(readonly n = 64) {
    this.f = new Float64Array(n + 1);
    this.a = new Float64Array(n + 1);
  }

  /** Remakes the table on [lo, hi] from the slope `slope(u)`. */
  make(lo: number, hi: number, slope: (u: number) => number) {
    if (!(hi > lo)) hi = lo + 1e-9 * Math.max(1, Math.abs(lo));
    const { n, f, a } = this;
    this.lo = lo;
    this.hi = hi;
    this.du = (hi - lo) / n;
    this.speed = 0;
    for (let k = 0; k <= n; k++) {
      const s = slope(lo + k * this.du);
      a[k] = Number.isFinite(s) ? s : 0;
      this.speed = Math.max(this.speed, Math.abs(a[k]));
    }
    f[0] = 0;
    for (let k = 1; k <= n; k++)
      f[k] = f[k - 1] + (this.du * (a[k - 1] + a[k])) / 2;
  }

  /** f(u), linear between the table's points. */
  value(u: number): number {
    const r = (u - this.lo) / this.du;
    const k = Math.max(0, Math.min(this.n - 1, Math.floor(r)));
    const w = r - k;
    return this.f[k] * (1 - w) + this.f[k + 1] * w;
  }

  /** Godunov's flux between the states either side of a face. */
  godunov(uL: number, uR: number): number {
    const fl = this.value(uL);
    const fr = this.value(uR);
    const lower = uL <= uR;
    const [p, q] = lower ? [uL, uR] : [uR, uL];
    let best = lower ? Math.min(fl, fr) : Math.max(fl, fr);
    const first = Math.max(0, Math.ceil((p - this.lo) / this.du));
    const last = Math.min(this.n, Math.floor((q - this.lo) / this.du));
    for (let k = first; k <= last; k++)
      best = lower ? Math.min(best, this.f[k]) : Math.max(best, this.f[k]);
    return best;
  }
}

/**
 * The eigenvalues of the real m × m matrix A (row-major), as real and
 * imaginary parts: m ≤ 2 in closed form; otherwise the characteristic
 * polynomial by Faddeev–LeVerrier and its roots by Durand–Kerner.
 */
export function eigenvalues(
  A: Float64Array,
  m: number
): { re: Float64Array; im: Float64Array } {
  if (m === 1) return { re: Float64Array.of(A[0]), im: Float64Array.of(0) };
  if (m === 2) {
    const half = (A[0] + A[3]) / 2;
    const det = A[0] * A[3] - A[1] * A[2];
    const disc = half * half - det;
    const r = Math.sqrt(Math.abs(disc));
    return disc >= 0
      ? { re: Float64Array.of(half - r, half + r), im: Float64Array.of(0, 0) }
      : { re: Float64Array.of(half, half), im: Float64Array.of(-r, r) };
  }
  // det(λI − A) = λ^m + c[m−1] λ^{m−1} + … + c[0].
  const c = new Float64Array(m + 1);
  c[m] = 1;
  let M = new Float64Array(m * m);
  for (let k = 1; k <= m; k++) {
    // M_k = A M_{k−1} + c_{m−k+1} I; c_{m−k} = −tr(A M_k)/k.
    const next = new Float64Array(m * m);
    for (let i = 0; i < m; i++)
      for (let j = 0; j < m; j++) {
        let s = 0;
        for (let q = 0; q < m; q++) s += A[i * m + q] * M[q * m + j];
        next[i * m + j] = s + (i === j ? c[m - k + 1] : 0);
      }
    M = next;
    let tr = 0;
    for (let i = 0; i < m; i++)
      for (let q = 0; q < m; q++) tr += A[i * m + q] * M[q * m + i];
    c[m - k] = -tr / k;
  }
  let R = 0;
  for (let k = 0; k < m; k++) R = Math.max(R, Math.abs(c[k]));
  R += 1;
  const zr = new Float64Array(m);
  const zi = new Float64Array(m);
  for (let k = 0; k < m; k++) {
    const a = (2 * Math.PI * k) / m + 0.4;
    zr[k] = R * Math.cos(a);
    zi[k] = R * Math.sin(a);
  }
  for (let it = 0; it < 200; it++) {
    let moved = 0;
    for (let k = 0; k < m; k++) {
      // p(z_k) by Horner.
      let pr = 1;
      let pi = 0;
      for (let q = m - 1; q >= 0; q--) {
        [pr, pi] = [pr * zr[k] - pi * zi[k] + c[q], pr * zi[k] + pi * zr[k]];
      }
      // Π (z_k − z_j), j ≠ k.
      let dr = 1;
      let di = 0;
      for (let j = 0; j < m; j++) {
        if (j === k) continue;
        const er = zr[k] - zr[j];
        const ei = zi[k] - zi[j];
        [dr, di] = [dr * er - di * ei, dr * ei + di * er];
      }
      const dd = dr * dr + di * di;
      if (!(dd > 0)) continue;
      const qr = (pr * dr + pi * di) / dd;
      const qi = (pi * dr - pr * di) / dd;
      zr[k] -= qr;
      zi[k] -= qi;
      moved = Math.max(moved, Math.hypot(qr, qi));
    }
    if (moved <= 1e-12 * R) break;
  }
  for (let k = 0; k < m; k++) if (Math.abs(zi[k]) <= 1e-9 * R) zi[k] = 0;
  return { re: zr, im: zi };
}

/**
 * The interval holding every eigenvalue of A, a complex pair widened by its
 * imaginary part: the slowest and fastest waves a system carries.
 */
export function spectrum(A: Float64Array, m: number): [number, number] {
  const { re, im } = eigenvalues(A, m);
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = 0; k < m; k++) {
    lo = Math.min(lo, re[k] - Math.abs(im[k]));
    hi = Math.max(hi, re[k] + Math.abs(im[k]));
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    // Gershgorin's discs, if the roots did not settle.
    lo = Infinity;
    hi = -Infinity;
    for (let i = 0; i < m; i++) {
      let r = 0;
      for (let j = 0; j < m; j++) if (j !== i) r += Math.abs(A[i * m + j]);
      lo = Math.min(lo, A[i * m + i] - r);
      hi = Math.max(hi, A[i * m + i] + r);
    }
  }
  return [lo, hi];
}

/**
 * HLL's fluctuations at a face, written for a path-conservative scheme
 * (Castro, Gallardo & Parés 2006): with the slowest and fastest waves sL ≤
 * sR and Â·ΔU, the jump in flux between the face's two states, D⁻ goes to
 * the cell on the left and D⁺ = Â·ΔU − D⁻ to the right. For a system in
 * conservation form Â·ΔU is f(U_R) − f(U_L) and these are HLL's flux
 * differences exactly.
 */
export function hll(
  sL: number,
  sR: number,
  AdU: Float64Array,
  dU: Float64Array,
  minus: Float64Array,
  plus: Float64Array
) {
  const l = Math.min(sL, 0);
  const r = Math.max(sR, 0);
  const m = dU.length;
  if (!(r - l > 0)) {
    for (let c = 0; c < m; c++) {
      minus[c] = AdU[c] / 2;
      plus[c] = AdU[c] / 2;
    }
    return;
  }
  for (let c = 0; c < m; c++) {
    minus[c] = (l * (r * dU[c] - AdU[c])) / (r - l);
    plus[c] = AdU[c] - minus[c];
  }
}

export interface ShockSystem {
  n: number;
  /** The space operator: u_t at every point, edges held at 0. */
  rate: (state: Float64Array[], t: number, out: Float64Array[]) => void;
  /** Puts held points back on their edge values. */
  hold: (state: Float64Array[], t: number) => void;
  /**
   * The longest stable forward Euler step from this state, called right
   * after `rate` at it, whose wave speeds it may use.
   */
  stable: (state: Float64Array[], t: number) => number;
}

/** SSP-RK3 at a fraction of the forward Euler limit, which it keeps TVD. */
export class Ssprk3 implements Stepper {
  h: number;
  private readonly k: Float64Array[];
  private readonly u1: Float64Array[];

  constructor(
    private readonly sys: ShockSystem,
    first: number,
    m: number
  ) {
    this.h = first;
    this.k = Array.from({ length: m }, () => new Float64Array(sys.n));
    this.u1 = Array.from({ length: m }, () => new Float64Array(sys.n));
  }

  step(state: Float64Array[], t: number, hMax: number): number | string {
    const { sys, k, u1 } = this;
    // u1 = u + h L(u), L(u) first: its wave speeds set the step.
    sys.rate(state, t, k);
    const limit = 0.9 * sys.stable(state, t);
    const h = Math.min(limit, hMax);
    this.h = limit;
    if (!(h > 1e-12 * Math.max(1, Math.abs(t))))
      return "the step became too small: waves here move too fast for the grid";
    // The unknowns: a layer's memories, if any, are not Godunov's.
    const m = k.length;
    for (let c = 0; c < m; c++)
      for (let i = 0; i < sys.n; i++) u1[c][i] = state[c][i] + h * k[c][i];
    sys.hold(u1, t + h);
    // u2 = ¾u + ¼(u1 + h L(u1)), kept in u1
    sys.rate(u1, t + h, k);
    for (let c = 0; c < m; c++)
      for (let i = 0; i < sys.n; i++)
        u1[c][i] = 0.75 * state[c][i] + 0.25 * (u1[c][i] + h * k[c][i]);
    sys.hold(u1, t + h / 2);
    // u = ⅓u + ⅔(u2 + h L(u2))
    sys.rate(u1, t + h / 2, k);
    let finite = true;
    for (let c = 0; c < m; c++)
      for (let i = 0; i < sys.n; i++) {
        const v = state[c][i] / 3 + (2 / 3) * (u1[c][i] + h * k[c][i]);
        state[c][i] = v;
        if (!Number.isFinite(v)) finite = false;
      }
    sys.hold(state, t + h);
    if (!finite) return "the values became infinite or undefined";
    return h;
  }
}
