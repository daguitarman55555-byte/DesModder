/**
 * Whether a power series is an elementary function in disguise.
 *
 * When the integrator finds no closed form, the antiderivative is written
 * as a series. Sometimes the integrator only missed it: the series is then
 * the Maclaurin series of something elementary, and saying so is the
 * better answer. The test is the classical one. A series Σ bₖ zᵏ whose
 * term ratio bₖ₊₁/bₖ is a rational function of k is hypergeometric,
 *
 *   bₖ₊₁/bₖ = c·Π(k + αᵢ)/Π(k + βⱼ)   ⇒   Σ bₖ zᵏ = b₀·pFq(α, 1; β; c z),
 *
 * and a few pFq are elementary functions, read off the parameters once
 * those common to both lists cancel:
 *
 *   0F0(;;z) = eᶻ                 1F0(a;;z) = (1 − z)⁻ᵃ
 *   0F1(;½;−w²/4) = cos w         0F1(;3/2;−w²/4) = sin(w)/w   (cosh, sinh)
 *   2F1(1,1;2;z) = −ln(1 − z)/z   1F1(1;2;z) = (eᶻ − 1)/z
 *   2F1(½,1;3/2;−w²) = arctan(w)/w      (artanh for +w²)
 *   2F1(½,½;3/2;w²) = arcsin(w)/w       (arsinh for −w²)
 *
 * The ratio is fitted to the computed coefficients and confirmed on every
 * one of the rest; the caller then differentiates the closed form back to
 * the integrand, so a fit can never become a wrong answer. Coefficients
 * that fall in residue classes (odd powers only, say) are recognised class
 * by class and added.
 */
import {
  add,
  call,
  divide,
  id,
  multiply,
  negative,
  number,
  power,
  subtract,
  fold,
  type Node,
} from "../symbolic";
import * as Q from "./rational";
import { exactSquareRoot, rationalNode } from "./field";
import { PowerSeriesError, rationalCoefficients } from "./powerSeries";

/** How many coefficients are computed: enough to fit and then to confirm. */
const COEFFICIENTS = 36;

/**
 * A closed form of ∫ f, from its series, or undefined. The caller checks it.
 */
export function elementaryFromSeries(
  f: Node,
  variable: string
): Node | undefined {
  let series: { v: number; c: Q.Rational[] };
  try {
    series = rationalCoefficients(f, variable, COEFFICIENTS);
  } catch (error) {
    if (error instanceof PowerSeriesError) return undefined;
    throw error;
  }
  if (series.v < 0) return undefined;
  // a[n] for the antiderivative: f's coefficient of xⁿ⁻¹ over n.
  const a: Q.Rational[] = [Q.ZERO];
  for (let n = 1; n <= series.v + series.c.length; n++) {
    const c = series.c[n - 1 - series.v] ?? Q.ZERO;
    a.push(n - 1 < series.v ? Q.ZERO : Q.divide(c, Q.rational(BigInt(n))));
  }
  return recognise(a, variable);
}

/** Σ a[n] xⁿ in closed form, or undefined. */
export function recognise(a: Q.Rational[], variable: string): Node | undefined {
  for (const step of [1, 2, 3, 4]) {
    const parts: Node[] = [];
    let ok = true;
    for (let r = 0; r < step && ok; r++) {
      const cls: Q.Rational[] = [];
      for (let n = r; n < a.length; n += step) cls.push(a[n]);
      const first = cls.findIndex((c) => !Q.isZero(c));
      if (first < 0) continue;
      const closed = oneClass(
        cls.slice(first),
        r + first * step,
        step,
        variable
      );
      if (closed === undefined) ok = false;
      else parts.push(closed);
    }
    if (ok && parts.length)
      return fold(parts.reduce((total, part) => add(total, part)));
  }
  return undefined;
}

/** x^offset Σₖ b[k] x^{step·k} in closed form, b[0] ≠ 0. */
function oneClass(
  b: Q.Rational[],
  offset: number,
  step: number,
  variable: string
): Node | undefined {
  if (b.length < 10) return undefined;
  if (b.some((c, k) => k > 0 && Q.isZero(c) && !b.slice(k).every(Q.isZero)))
    return undefined;
  // A polynomial: every coefficient after some point zero.
  const ratios: Q.Rational[] = [];
  for (let k = 0; k + 1 < b.length && !Q.isZero(b[k + 1]); k++)
    ratios.push(Q.divide(b[k + 1], b[k]));
  if (ratios.length < 8) return undefined;
  const fit = fitRatio(ratios);
  if (fit === undefined) return undefined;
  const alphas = rootsShifted(fit.p);
  const betas = rootsShifted(fit.q);
  if (alphas === undefined || betas === undefined) return undefined;
  // c = leading coefficient of P over Q's (Q monic). The pFq's own k!
  // is (1)ₖ/k!, so 1 joins the numerator parameters.
  const c = fit.p[fit.p.length - 1];
  const A = [...alphas, Q.ONE];
  const B = [...betas];
  for (let i = A.length - 1; i >= 0; i--) {
    const j = B.findIndex((beta) => Q.equals(beta, A[i]));
    if (j >= 0) {
      A.splice(i, 1);
      B.splice(j, 1);
    }
  }
  const x = id(variable);
  const z = multiply(rationalNode(c), power(x, number(step)));
  const closed = elementaryPFQ(A, B, c, step, x, z);
  if (closed === undefined) return undefined;
  return multiply(
    multiply(rationalNode(b[0]), power(x, number(offset))),
    closed
  );
}

const half = Q.rational(1n, 2n);
const threeHalves = Q.rational(3n, 2n);
const same = (list: Q.Rational[], want: Q.Rational[]) =>
  list.length === want.length &&
  [...list]
    .sort(Q.compare)
    .every((q, i) => Q.equals(q, [...want].sort(Q.compare)[i]));

/** pFq(A; B; z) for z = c·x^step, when it is one of the table's. */
function elementaryPFQ(
  A: Q.Rational[],
  B: Q.Rational[],
  c: Q.Rational,
  step: number,
  x: Node,
  z: Node
): Node | undefined {
  if (!A.length && !B.length) return call("exp", z);
  if (A.length === 1 && !B.length)
    return power(subtract(number(1), z), rationalNode(Q.negate(A[0])));
  if (same(A, [Q.ONE]) && same(B, [Q.rational(2n)]))
    return divide(subtract(call("exp", z), number(1)), z);
  if (same(A, [Q.ONE, Q.ONE]) && same(B, [Q.rational(2n)]))
    return divide(negative(call("ln", subtract(number(1), z))), z);
  // w with z = ±w²/4 (0F1) or z = ±w² (2F1), w = q·x^{step/2}.
  const w = (scale: Q.Rational) => {
    if (step % 2 !== 0) return undefined;
    const q = exactSquareRoot(Q.isNegative(scale) ? Q.negate(scale) : scale);
    if (q === undefined) return undefined;
    return {
      node: multiply(rationalNode(q), power(x, number(step / 2))),
      negative: Q.isNegative(scale),
    };
  };
  if (!A.length && B.length === 1) {
    const four = w(Q.multiply(c, Q.rational(4n)));
    if (four === undefined) return undefined;
    const W = four.node;
    if (Q.equals(B[0], half)) return call(four.negative ? "cos" : "cosh", W);
    if (Q.equals(B[0], threeHalves))
      return divide(call(four.negative ? "sin" : "sinh", W), W);
    return undefined;
  }
  if (same(B, [threeHalves])) {
    const sq = w(c);
    if (sq === undefined) return undefined;
    const W = sq.node;
    if (same(A, [half, Q.ONE]))
      return divide(call(sq.negative ? "arctan" : "arctanh", W), W);
    if (same(A, [half, half]))
      return divide(call(sq.negative ? "arcsinh" : "arcsin", W), W);
  }
  return undefined;
}

/**
 * P(k)/Q(k) with Q monic and both of degree at most 2, fitted to the
 * ratios exactly and confirmed on all of them; coefficients low first.
 */
function fitRatio(
  ratios: Q.Rational[]
): { p: Q.Rational[]; q: Q.Rational[] } | undefined {
  for (const [dp, dq] of [
    [0, 0],
    [1, 1],
    [0, 1],
    [1, 0],
    [2, 2],
    [0, 2],
    [1, 2],
    [2, 1],
    [2, 0],
  ]) {
    const unknowns = dp + 1 + dq;
    // ρₖ·(q₀ + … + kᵈ) − (p₀ + … ) = 0, Q monic: one row per k.
    const rows: Q.Rational[][] = [];
    for (let k = 0; k < unknowns; k++) {
      const K = Q.rational(BigInt(k));
      const row: Q.Rational[] = [];
      for (let i = 0; i <= dp; i++) row.push(Q.negate(Q.pow(K, BigInt(i))));
      for (let i = 0; i < dq; i++)
        row.push(Q.multiply(ratios[k], Q.pow(K, BigInt(i))));
      row.push(Q.negate(Q.multiply(ratios[k], Q.pow(K, BigInt(dq)))));
      rows.push(row);
    }
    const solution = solve(rows);
    if (solution === undefined) continue;
    const p = solution.slice(0, dp + 1);
    const q = [...solution.slice(dp + 1), Q.ONE];
    if (Q.isZero(p[dp])) continue;
    const evaluateAt = (coefficients: Q.Rational[], k: bigint) =>
      coefficients.reduce(
        (total, coefficient, i) =>
          Q.add(
            total,
            Q.multiply(coefficient, Q.pow(Q.rational(k), BigInt(i)))
          ),
        Q.ZERO
      );
    const holds = ratios.every((rho, k) => {
      const qk = evaluateAt(q, BigInt(k));
      return (
        !Q.isZero(qk) && Q.equals(rho, Q.divide(evaluateAt(p, BigInt(k)), qk))
      );
    });
    if (holds) return { p, q };
  }
  return undefined;
}

/** Gaussian elimination on [M | rhs] rows, exactly; undefined if singular. */
function solve(rows: Q.Rational[][]): Q.Rational[] | undefined {
  const n = rows.length;
  const m = rows.map((r) => [...r]);
  for (let col = 0; col < n; col++) {
    const pivot = m.findIndex((r, i) => i >= col && !Q.isZero(r[col]));
    if (pivot < 0) return undefined;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let i = 0; i < n; i++) {
      if (i === col || Q.isZero(m[i][col])) continue;
      const factor = Q.divide(m[i][col], m[col][col]);
      for (let j = col; j <= n; j++)
        m[i][j] = Q.subtract(m[i][j], Q.multiply(factor, m[col][j]));
    }
  }
  return m.map((r, i) => Q.divide(r[n], r[i]));
}

/** −roots of a polynomial of degree ≤ 2 (the α in k + α), if rational. */
function rootsShifted(coefficients: Q.Rational[]): Q.Rational[] | undefined {
  const degree = coefficients.length - 1;
  if (degree === 0) return [];
  if (degree === 1) return [Q.divide(coefficients[0], coefficients[1])];
  const [c0, c1, c2] = coefficients;
  const disc = Q.subtract(
    Q.multiply(c1, c1),
    Q.multiply(Q.rational(4n), Q.multiply(c2, c0))
  );
  const root = exactSquareRoot(disc);
  if (root === undefined) return undefined;
  const twoA = Q.multiply(Q.rational(2n), c2);
  // α = −r = (c1 ∓ √D)/(2c2).
  return [
    Q.divide(Q.add(c1, root), twoA),
    Q.divide(Q.subtract(c1, root), twoA),
  ];
}
