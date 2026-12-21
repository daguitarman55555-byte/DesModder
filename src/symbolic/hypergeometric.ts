/**
 * The generalized hypergeometric function ₚF_q(a₁…a_p; b₁…b_q; z) for real
 * parameters and real z (Rafael, 2026-12-14: "yes do this and make sure it
 * can be generalized"). Any p ≤ q + 1, by two methods:
 *
 * - **The series** Σ (a)ₖ/(b)ₖ zᵏ/k!, wherever the terms do not cancel
 *   more digits than a double holds.
 * - **The asymptotic expansion** of DLMF §16.11 for large |z| with p ≤ q,
 *   and its convergent form for p = q + 1 beyond |z| = 1: the algebraic
 *   series H (residues at the poles s = −aⱼ − k) and the exponential series
 *   E with the coefficients cₖ of DLMF 16.11.4–5. For negative z, the case
 *   the series cannot reach, E's two conjugate branches add to a real
 *   oscillation.
 *
 * Both are general in p and q; nothing here is tuned to one function. The
 * values are checked against mpmath in hypergeometric.unit.test.ts.
 */
import { gamma } from "./evaluate";

export interface HypResult {
  value: number;
  method: "series" | "asymptotic" | "polynomial";
}

const EPS = 1e-16;

/** Γ(x), or ±∞-safe 1/Γ where Γ has a pole. */
function rgamma(x: number): number {
  if (x <= 0 && Number.isInteger(x)) return 0;
  return 1 / gamma(x);
}

/** A nonpositive whole number: the series stops there. */
function stopsAt(a: readonly number[]): number | undefined {
  let n: number | undefined;
  for (const v of a)
    if (v <= 0 && Number.isInteger(v))
      n = n === undefined ? -v : Math.min(n, -v);
  return n;
}

/**
 * The series, with how many digits its cancellation cost: the largest term
 * over the sum. `undefined` when it does not settle in `limit` terms.
 */
export function hypSeries(
  a: readonly number[],
  b: readonly number[],
  z: number,
  limit = 20000
): { value: number; loss: number } | undefined {
  const last = stopsAt(a);
  let term = 1;
  let sum = 1;
  let biggest = 1;
  let quiet = 0;
  for (let k = 0; k < (last ?? limit); k += 1) {
    let ratio = z / (k + 1);
    for (const v of a) ratio *= v + k;
    for (const v of b) {
      if (v + k === 0) return undefined;
      ratio /= v + k;
    }
    term *= ratio;
    sum += term;
    biggest = Math.max(biggest, Math.abs(term));
    if (!Number.isFinite(sum)) return undefined;
    if (Math.abs(term) <= EPS * Math.abs(sum)) {
      quiet += 1;
      if (quiet >= 3 && Math.abs(ratio) < 1) break;
    } else quiet = 0;
    if (k === limit - 1 && last === undefined) return undefined;
  }
  return { value: sum, loss: biggest / Math.max(Math.abs(sum), 1e-300) };
}

/** κ and ν of DLMF 16.11.3. */
function kappaNu(a: readonly number[], b: readonly number[]) {
  const p = a.length;
  const q = b.length;
  const kappa = q - p + 1;
  const nu =
    a.reduce((s, v) => s + v, 0) - b.reduce((s, v) => s + v, 0) + (q - p) / 2;
  return { kappa, nu };
}

function pochhammer(x: number, n: number): number {
  let out = 1;
  for (let i = 0; i < n; i += 1) out *= x + i;
  return out;
}

/** c₀ … c_{count−1} of DLMF 16.11.4–5, with b_{q+1} = 1. */
export function expansionCoefficients(
  a: readonly number[],
  b: readonly number[],
  count: number
): number[] {
  const { kappa, nu } = kappaNu(a, b);
  const bb = [...b, 1];
  const weights = bb.map((bj, j) => {
    let w = 1;
    for (const al of a) w *= al - bj;
    for (const [l, bl] of bb.entries()) if (l !== j) w /= bl - bj;
    return w;
  });
  const e = (k: number, m: number) =>
    bb.reduce(
      (s, bj, j) =>
        s + pochhammer(1 - nu - kappa * bj + m, kappa + k - m) * weights[j],
      0
    );
  const c = [1];
  for (let k = 1; k < count; k += 1) {
    let s = 0;
    for (let m = 0; m < k; m += 1) s += c[m] * e(k, m);
    c.push(-s / (k * kappa ** kappa));
  }
  return c;
}

/**
 * H_{p,q}(x) of DLMF 16.11.2 at x > 0, each m's series stopped at its
 * smallest term (it diverges for p ≤ q). Needs no two aⱼ a whole number
 * apart, when a pole would be double.
 */
export function algebraicPart(
  a: readonly number[],
  b: readonly number[],
  x: number,
  converges = false
): number {
  let total = 0;
  for (const [m, am] of a.entries()) {
    // Term to term by ratios, since Γ(aₘ + k) overflows past k ≈ 170
    // while the series beyond |z| = 1 can need thousands of terms.
    let t = gamma(am) * x ** -am;
    for (const [l, al] of a.entries()) if (l !== m) t *= gamma(al - am);
    for (const bl of b) t *= rgamma(bl - am);
    let sum = t;
    let previous = Math.abs(t);
    for (let k = 1; k < (converges ? 100000 : 60); k += 1) {
      let ratio = -(am + k - 1) / (k * x);
      for (const [l, al] of a.entries()) if (l !== m) ratio /= al - am - k;
      for (const bl of b) ratio *= bl - am - k;
      t *= ratio;
      if (!converges && Math.abs(t) > previous) break;
      sum += t;
      if (Math.abs(t) <= EPS * Math.abs(sum) && k > 2) break;
      previous = Math.abs(t);
    }
    total += sum;
  }
  return total;
}

/**
 * 2·Re E_{p,q}(x e^{−iπ}) at x > 0: the two exponential branches of
 * DLMF 16.11.8–9, as a real oscillation. R = κ x^{1/κ}, θ = −π/κ.
 */
export function oscillatingPart(
  a: readonly number[],
  b: readonly number[],
  x: number,
  terms = 30
): number {
  const p = a.length;
  const q = b.length;
  const { kappa, nu } = kappaNu(a, b);
  const c = expansionCoefficients(a, b, terms);
  const R = kappa * x ** (1 / kappa);
  const theta = -Math.PI / kappa;
  const scale =
    2 *
    (2 * Math.PI) ** ((p - q) / 2) *
    kappa ** (-nu - 0.5) *
    Math.exp(R * Math.cos(theta));
  let sum = 0;
  let previous = Infinity;
  for (let k = 0; k < terms; k += 1) {
    const t = c[k] * R ** (nu - k);
    if (Math.abs(t) > previous) break;
    previous = Math.abs(t);
    sum += t * Math.cos(R * Math.sin(theta) + (nu - k) * theta);
  }
  return scale * sum;
}

/** Γ(a₁)…Γ(a_p) / Γ(b₁)…Γ(b_q): what the expansions give F times. */
function gammaRatio(a: readonly number[], b: readonly number[]): number {
  let r = 1;
  for (const v of a) r *= gamma(v);
  for (const v of b) r *= rgamma(v);
  return r;
}

/**
 * Whether two upper parameters differ by a whole number (a double pole).
 * Within rounding: 0.4 − 1.4 is −0.9999999999999999 in a double, and taken
 * as not whole it gave ₂F₁(0.4, 1.4; 2.4; −1.52) = 10¹⁵ for 0.787.
 */
export function doublePole(a: readonly number[]): boolean {
  for (let i = 0; i < a.length; i += 1)
    for (let j = i + 1; j < a.length; j += 1) {
      const d = a[i] - a[j];
      if (Math.abs(d - Math.round(d)) <= 1e-9 * Math.max(1, Math.abs(d)))
        return true;
    }
  return false;
}

/** The expansion for z = −x, x large, p ≤ q (DLMF 16.11.7–9). */
export function negativeAsymptotic(
  a: readonly number[],
  b: readonly number[],
  x: number
): number {
  const p = a.length;
  const q = b.length;
  // The residues H always belong to the expansion: DLMF 16.11.9 leaves
  // them out for p ≤ q − 2 as smaller in the limit, but at x = 1000 they
  // were still 0.06 of ₁F₃ (measured against mpmath, 2026-12-14).
  let sum = p > 0 ? algebraicPart(a, b, x) : 0;
  if (p < q) sum += oscillatingPart(a, b, x);
  return sum / gammaRatio(a, b);
}

/**
 * How much cancellation the series may have: at 10⁶ it still held 10⁻¹⁰,
 * better than the expansion at the same |z| (measured 2026-12-14).
 */
const LOSS_LIMIT = 1e6;

/** ₚF_q(a; b; z), real. NaN where it is not defined as a real number. */
export function hypergeometric(
  a: readonly number[],
  b: readonly number[],
  z: number
): HypResult {
  const p = a.length;
  const q = b.length;
  if (b.some((v) => v <= 0 && Number.isInteger(v)))
    return { value: NaN, method: "series" };
  if (stopsAt(a) !== undefined) {
    const s = hypSeries(a, b, z);
    return { value: s ? s.value : NaN, method: "polynomial" };
  }
  if (p > q + 1) return { value: z === 0 ? 1 : NaN, method: "series" };
  if (p === q + 1) {
    if (Math.abs(z) < 1) {
      const s = hypSeries(a, b, z, 200000);
      return { value: s ? s.value : NaN, method: "series" };
    }
    if (z <= -1 && !doublePole(a))
      return {
        value: algebraicPart(a, b, -z, true) / gammaRatio(a, b),
        method: "asymptotic",
      };
    return { value: NaN, method: "series" };
  }
  const s = hypSeries(a, b, z);
  if (s && (s.loss < LOSS_LIMIT || z > 0))
    return { value: s.value, method: "series" };
  if (z < 0 && !(p >= q - 1 && p > 1 && doublePole(a)))
    return { value: negativeAsymptotic(a, b, -z), method: "asymptotic" };
  return { value: s ? s.value : NaN, method: "series" };
}

/** Just the number. */
export function hyp(
  a: readonly number[],
  b: readonly number[],
  z: number
): number {
  return hypergeometric(a, b, z).value;
}
