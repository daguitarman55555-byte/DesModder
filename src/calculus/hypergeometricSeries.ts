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
  functionCall,
  divide,
  expand,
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
 * For the general form, enough that a class one power in six apart (the
 * x⁶ of ∫sin(x³)) still has the ten coefficients a fit needs.
 */
const GENERAL_COEFFICIENTS = 80;
const GENERAL_STEPS = [1, 2, 3, 4, 5, 6, 7, 8];

/**
 * A closed form of ∫ f, from its series, or undefined. The caller checks it.
 */
export function elementaryFromSeries(
  f: Node,
  variable: string
): Node | undefined {
  return fromSeries(f, variable, false);
}

/**
 * As {@link elementaryFromSeries}, but a series that is no elementary
 * function is still written exactly, as b₀·x^m·ₚF_q(α; β; c·xˢ) through
 * the catalogue's hyp_{pq}: ∫sin(x³) is x⁴/4·₁F₂(⅔; 3/2, 5/3; −x⁶/4).
 */
export function hypergeometricFromSeries(
  f: Node,
  variable: string
): Node | undefined {
  return fromSeries(f, variable, true);
}

function fromSeries(
  f: Node,
  variable: string,
  general: boolean
): Node | undefined {
  let series: { v: number; c: Q.Rational[] };
  try {
    series = rationalCoefficients(
      f,
      variable,
      general ? GENERAL_COEFFICIENTS : COEFFICIENTS
    );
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
  return recognise(a, variable, general);
}

/** Σ a[n] xⁿ in closed form, or undefined. */
export function recognise(
  a: Q.Rational[],
  variable: string,
  general = false
): Node | undefined {
  for (const step of general ? GENERAL_STEPS : [1, 2, 3, 4]) {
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
        variable,
        general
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
  variable: string,
  general: boolean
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
  // c = leading coefficient of P over Q's (Q monic).
  const c = fit.p[fit.p.length - 1];
  const x = id(variable);
  const z = multiply(rationalNode(c), power(x, number(step)));
  const valueAt = (poly: Q.Rational[], k: number) =>
    poly.reduceRight(
      (total, coefficient) =>
        Q.add(Q.multiply(total, Q.rational(BigInt(k))), coefficient),
      Q.ZERO
    );
  // A series that is a known one less its first terms, 1 − J₀(x) say,
  // is found by running the ratio backwards: b₋ⱼ = b₋ⱼ₊₁/ρ(−j), the
  // parameters each one lower, and the terms added taken off again.
  let [first] = b;
  const added: Node[] = [];
  for (let back = 0; back <= 2 && offset - back * step >= 0; back++) {
    if (back > 0) {
      const q = valueAt(fit.q, -back);
      const p = valueAt(fit.p, -back);
      if (Q.isZero(q) || Q.isZero(p)) return undefined;
      first = Q.divide(first, Q.divide(p, q));
      added.push(
        multiply(rationalNode(first), power(x, number(offset - back * step)))
      );
    }
    const shift = Q.rational(BigInt(back));
    // The pFq's own k! is (1)ₖ/k!, so 1 joins the numerator parameters.
    const A = [...alphas.map((a) => Q.subtract(a, shift)), Q.ONE];
    const B = betas.map((beta) => Q.subtract(beta, shift));
    for (let i = A.length - 1; i >= 0; i--) {
      const j = B.findIndex((beta) => Q.equals(beta, A[i]));
      if (j >= 0) {
        A.splice(i, 1);
        B.splice(j, 1);
      }
    }
    const closed = elementaryPFQ(A, B, c, step, x, z);
    if (closed === undefined) continue;
    const whole = multiply(
      multiply(rationalNode(first), power(x, number(offset - back * step))),
      closed
    );
    return tidy(
      added.reduce<Node>((total, term) => subtract(total, term), whole)
    );
  }
  return general ? generalPFQ(b[0], offset, alphas, betas, x, z) : undefined;
}

/**
 * b₀·x^offset·ₚF_q(α, 1; β; z) as a call to hyp_{pq}, the parameters
 * common to both lists cancelled; undefined beyond the catalogue's shapes
 * (p, q ≤ 3, p ≤ q + 1) or where a lower parameter is a pole.
 */
function generalPFQ(
  first: Q.Rational,
  offset: number,
  alphas: Q.Rational[],
  betas: Q.Rational[],
  x: Node,
  z: Node
): Node | undefined {
  const A = [...alphas, Q.ONE];
  const B = [...betas];
  for (let i = A.length - 1; i >= 0; i--) {
    const j = B.findIndex((beta) => Q.equals(beta, A[i]));
    if (j >= 0) {
      A.splice(i, 1);
      B.splice(j, 1);
    }
  }
  const [p, q] = [A.length, B.length];
  if (p > 3 || q > 3 || p > q + 1 || (p === 0 && q === 0)) return undefined;
  if (B.some((beta) => Q.isInteger(beta) && !(beta.n > 0n))) return undefined;
  const call = functionCall(
    id(`hyp_${p}${q}`),
    ...A.map(rationalNode),
    ...B.map(rationalNode),
    z
  );
  return tidy(
    multiply(multiply(rationalNode(first), power(x, number(offset))), call)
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
    // 0F1(;n+1;∓w²/4) = n!(2/w)ⁿ J_n(w) or I_n(w), for any whole n.
    if (Q.isInteger(B[0]) && !Q.isNegative(Q.subtract(B[0], Q.ONE))) {
      const n = Number(B[0].n) - 1;
      let nFactorial = 1n;
      for (let i = 2n; i <= BigInt(n); i++) nFactorial *= i;
      // W = q·x^{step/2}, so n!(2/W)ⁿ = n!2ⁿ/qⁿ · x^{−n·step/2}.
      const q = exactSquareRoot(
        Q.isNegative(c)
          ? Q.multiply(c, Q.rational(-4n))
          : Q.multiply(c, Q.rational(4n))
      )!;
      const scale = Q.divide(
        Q.rational(nFactorial * 2n ** BigInt(n)),
        Q.pow(q, BigInt(n))
      );
      return multiply(
        multiply(rationalNode(scale), power(x, number((-n * step) / 2))),
        functionCall(id(four.negative ? "BesselJ" : "BesselI"), number(n), W)
      );
    }
    return undefined;
  }
  // 1F2(½;3/2,3/2;∓w²/4) = Si(w)/w or Shi(w)/w.
  if (same(A, [half]) && same(B, [threeHalves, threeHalves])) {
    const four = w(Q.multiply(c, Q.rational(4n)));
    if (four === undefined) return undefined;
    return divide(call(four.negative ? "Si" : "Shi", four.node), four.node);
  }
  // (s+1)F(s)(1,…,1;2,…,2;z) = Li_s(z)/z, the polylogarithms defined here.
  const s = B.length;
  if (
    s >= 2 &&
    s <= 4 &&
    A.length === s + 1 &&
    A.every((a) => Q.equals(a, Q.ONE)) &&
    B.every((b) => Q.equals(b, Q.rational(2n)))
  )
    return divide(call(`Li_${s}`, z), z);
  if (same(B, [threeHalves])) {
    const sq = w(c);
    if (sq === undefined) return undefined;
    const W = sq.node;
    if (same(A, [half, Q.ONE]))
      return divide(call(sq.negative ? "arctan" : "arctanh", W), W);
    if (same(A, [half, half]))
      return divide(call(sq.negative ? "arcsinh" : "arcsin", W), W);
    // 1F1(½;3/2;∓w²) = √π erf(w)/(2w) or √π erfi(w)/(2w).
    if (same(A, [half]))
      return divide(
        multiply(call("sqrt", id("pi")), call(sq.negative ? "erf" : "erfi", W)),
        multiply(number(2), W)
      );
  }
  // 3F2(½,½,1;3/2,3/2;−w²) = Ti₂(w)/w.
  if (same(A, [half, half, Q.ONE]) && same(B, [threeHalves, threeHalves])) {
    const sq = w(c);
    if (sq?.negative) return divide(call("Ti_2", sq.node), sq.node);
  }
  return undefined;
}

/**
 * P(k)/Q(k) with Q monic and both of degree at most 4, fitted to the
 * ratios exactly and confirmed on all of them; coefficients low first.
 */
function fitRatio(
  ratios: Q.Rational[]
): { p: Q.Rational[]; q: Q.Rational[] } | undefined {
  const shapes: [number, number][] = [];
  for (let total = 0; total <= 2 * MAX_DEGREE; total++)
    for (let dp = 0; dp <= MAX_DEGREE; dp++)
      if (total - dp >= 0 && total - dp <= MAX_DEGREE)
        shapes.push([dp, total - dp]);
  for (const [dp, dq] of shapes) {
    if (dp + 1 + dq + 3 > ratios.length) continue;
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

/** Powers of x gathered: x⁶·(2/x)³ is 8x³. */
function tidy(node: Node): Node {
  try {
    return fold(expand(node).node);
  } catch {
    return fold(node);
  }
}

/** The most degree a term ratio's top or bottom is fitted with. */
const MAX_DEGREE = 4;

/**
 * −roots of a polynomial (the α in k + α), all of them rational, found
 * among the small fractions a/d and divided out one by one; undefined when
 * some root is not such a fraction.
 */
function rootsShifted(coefficients: Q.Rational[]): Q.Rational[] | undefined {
  let poly = [...coefficients];
  const alphas: Q.Rational[] = [];
  const valueAt = (p: Q.Rational[], r: Q.Rational) =>
    p.reduceRight((total, c) => Q.add(Q.multiply(total, r), c), Q.ZERO);
  while (poly.length > 1) {
    let root: Q.Rational | undefined;
    for (let d = 1n; d <= 6n && root === undefined; d++)
      for (let a = 0n; a <= 24n * d && root === undefined; a++)
        for (const candidate of [Q.rational(-a, d), Q.rational(a, d)])
          if (Q.isZero(valueAt(poly, candidate))) {
            root = candidate;
            break;
          }
    if (root === undefined) return undefined;
    // Synthetic division by (k − root).
    const quotient: Q.Rational[] = new Array(poly.length - 1);
    let carry = Q.ZERO;
    for (let i = poly.length - 1; i >= 1; i--) {
      carry = Q.add(poly[i], Q.multiply(carry, root));
      quotient[i - 1] = carry;
    }
    poly = quotient;
    alphas.push(Q.negate(root));
  }
  return alphas;
}
