/**
 * Integrals that are smooth but for their ends, as t^0.3 at 0 or 1/√t. With
 * t = 1/(1 + e^(−π sinh s)) an end is reached so fast that whatever f does
 * there is gone, and adding up at even steps of s doubles the digits each time
 * the step is halved (Takahasi and Mori's double-exponential rule).
 */
type Fn = (t: number) => number;

/** 32 steps for each unit of s, out to where t is 10⁻³⁰⁵. */
const FINEST = 32;
const FURTHEST = Math.floor(FINEST * Math.asinh(702 / Math.PI));
/** How far t is from the nearer end, as a share, and the weight there. */
const NEAR = new Float64Array(FURTHEST + 1);
const WEIGHT = new Float64Array(FURTHEST + 1);
for (let k = 0; k <= FURTHEST; k++) {
  const s = k / FINEST;
  const e = Math.exp(-Math.PI * Math.sinh(s));
  NEAR[k] = e / (1 + e);
  WEIGHT[k] = (Math.PI * Math.cosh(s) * NEAR[k]) / (1 + e);
}

export class RoughEnds {
  private sum = 0;
  private size = 0;

  /** The integral, or NaN if this is no way to find it. */
  of(f: Fn, lo: number, hi: number): number {
    const w = hi - lo;
    this.sum = this.size = 0;
    let step = 8;
    this.addAll(f, lo, hi, 0, step);
    let before = this.sum * step;
    while (step > 1) {
      step /= 2;
      this.addAll(f, lo, hi, step, 2 * step);
      const now = this.sum * step;
      // Not a number, or too much of it so near the end that it is cut off.
      if (Number.isNaN(now)) return NaN;
      // Halving the step again would square what is left.
      // With fewer places than these, too much could hide between them.
      const close = Math.abs(now - before) <= 1e-10 * this.size * step;
      if (close && step <= 2) {
        return (now * w) / FINEST;
      }
      before = now;
    }
    return NaN;
  }

  /** Every `by`-th place from `first` on, to both sides of the middle. */
  private addAll(f: Fn, lo: number, hi: number, first: number, by: number) {
    const w = hi - lo;
    for (const way of [0, 1]) {
      let last = 0;
      let value = 0;
      let k = first === 0 && way === 1 ? by : first;
      for (; k <= FURTHEST; k += by) {
        const t = way === 0 ? lo + w * NEAR[k] : hi - w * NEAR[k];
        if (t === lo || t === hi) {
          // As much as f had last, on the way that is left.
          last = value * WEIGHT[k];
          break;
        }
        const y = f(t);
        value = Math.abs(y);
        const v = y * WEIGHT[k];
        this.sum += v;
        last = Math.abs(v);
        this.size += last;
        if (last <= 1e-19 * this.size && k > FINEST) break;
      }
      if (!(last <= 1e-13 * this.size)) this.sum = NaN;
    }
  }
}
