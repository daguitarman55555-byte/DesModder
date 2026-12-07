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

export interface ShockSystem {
  n: number;
  /** The space operator: u_t at every point, edges held at 0. */
  rate: (state: Float64Array[], t: number, out: Float64Array[]) => void;
  /** Puts held points back on their edge values. */
  hold: (state: Float64Array[], t: number) => void;
  /** The longest stable forward Euler step from this state. */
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
    const limit = 0.9 * sys.stable(state, t);
    const h = Math.min(limit, hMax);
    this.h = limit;
    if (!(h > 1e-12 * Math.max(1, Math.abs(t))))
      return "the step became too small: waves here move too fast for the grid";
    const m = state.length;
    // u1 = u + h L(u)
    sys.rate(state, t, k);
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
