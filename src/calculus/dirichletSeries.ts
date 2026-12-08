/**
 * Σ_{k≥1} c_k/kˢ for periodic c_k and whole s, exactly: the Dirichlet
 * L-values that integrals such as ∫₀^∞ x⁴/cosh x dx and
 * ∫₀^∞ x²/(1 + 2cosh x) dx come down to.
 *
 * The theorem. With period N, write c_k by its finite Fourier transform,
 * c_k = Σⱼ ĉⱼ e^{2πijk/N}. Then
 *
 *     Σ c_k k^{−s} = ĉ₀ ζ(s) + Σ_{j=1}^{N−1} ĉⱼ Liₛ(e^{2πij/N}),
 *
 * and for 0 < x < 1 the polylogarithm at e^{2πix} has one part in closed
 * form, from Liₛ(e^{2πix}) + (−1)ˢLiₛ(e^{−2πix}) = −(2πi)ˢBₛ(x)/s!:
 *
 *     s even:  Σ cos(2πkx)/kˢ = −(−1)^{s/2}(2π)ˢBₛ(x)/(2·s!)
 *     s odd:   Σ sin(2πkx)/kˢ = −(−1)^{(s−1)/2}(2π)ˢBₛ(x)/(2·s!)
 *
 * So the sum closes when c is even and s even (only cosines appear), or c
 * is odd and s odd (only sines), with the cosines at x = ½ allowed in the
 * odd case too, since Liₛ(−1) = −(1 − 2^{1−s})ζ(s). ζ(s) itself is left as
 * ζ(s) at odd s. Anything else is a Clausen value with no such form, and is
 * refused.
 *
 * Everything is exact: c_k and the Bernoulli numbers are rationals, and the
 * cosines and sines of multiples of 2π/N, for N dividing 8 or 12, are
 * rationals times 1, √2 or √3.
 */
import {
  add,
  call,
  divide,
  id,
  multiply,
  number,
  power,
  type Node,
} from "../symbolic";
import * as Q from "./rational";

/** a + b√2 + c√3, exactly. */
interface Alg {
  r: Q.Rational;
  s2: Q.Rational;
  s3: Q.Rational;
}

const ALG_ZERO: Alg = { r: Q.ZERO, s2: Q.ZERO, s3: Q.ZERO };
const half = Q.rational(1n, 2n);

function algAdd(a: Alg, b: Alg): Alg {
  return {
    r: Q.add(a.r, b.r),
    s2: Q.add(a.s2, b.s2),
    s3: Q.add(a.s3, b.s3),
  };
}

function algScale(a: Alg, k: Q.Rational): Alg {
  return {
    r: Q.multiply(a.r, k),
    s2: Q.multiply(a.s2, k),
    s3: Q.multiply(a.s3, k),
  };
}

const isAlgZero = (a: Alg) => Q.isZero(a.r) && Q.isZero(a.s2) && Q.isZero(a.s3);

/** cos of d degrees, d a multiple of 30 or 45. */
function cosDegrees(d: number): Alg | undefined {
  const deg = ((d % 360) + 360) % 360;
  const folded = deg > 180 ? 360 - deg : deg;
  const sign = folded > 90 ? -1n : 1n;
  const acute = folded > 90 ? 180 - folded : folded;
  const s = (r: Q.Rational) => Q.multiply(r, Q.rational(sign));
  switch (acute) {
    case 0:
      return { ...ALG_ZERO, r: s(Q.ONE) };
    case 30:
      return { ...ALG_ZERO, s3: s(half) };
    case 45:
      return { ...ALG_ZERO, s2: s(half) };
    case 60:
      return { ...ALG_ZERO, r: s(half) };
    case 90:
      return ALG_ZERO;
    default:
      return undefined;
  }
}

/** cos(2πt/N) and sin(2πt/N). */
function trig(t: number, N: number): { cos: Alg; sin: Alg } | undefined {
  const d = (360 * t) / N;
  if (!Number.isInteger(d)) return undefined;
  const c = cosDegrees(d);
  const s = cosDegrees(90 - d);
  return c && s && { cos: c, sin: s };
}

/** B₀ … B_n as exact rationals. */
function bernoulliNumbers(n: number): Q.Rational[] {
  const b: Q.Rational[] = [Q.ONE];
  for (let m = 1; m <= n; m++) {
    let sum = Q.ZERO;
    let choose = 1n; // C(m + 1, k)
    for (let k = 0; k < m; k++) {
      sum = Q.add(sum, Q.multiply(Q.rational(choose), b[k]));
      choose = (choose * BigInt(m + 1 - k)) / BigInt(k + 1);
    }
    b.push(Q.negate(Q.divide(sum, Q.rational(BigInt(m + 1)))));
  }
  return b;
}

/** Bₛ(x) at a rational x. */
function bernoulliPolynomial(s: number, x: Q.Rational): Q.Rational {
  const b = bernoulliNumbers(s);
  let total = Q.ZERO;
  let choose = 1n; // C(s, k)
  for (let k = 0; k <= s; k++) {
    total = Q.add(
      total,
      Q.multiply(Q.multiply(Q.rational(choose), b[k]), Q.pow(x, BigInt(s - k)))
    );
    choose = (choose * BigInt(s - k)) / BigInt(k + 1);
  }
  return total;
}

function factorial(n: number): bigint {
  let out = 1n;
  for (let k = 2n; k <= BigInt(n); k++) out *= k;
  return out;
}

function rationalNode(q: Q.Rational): Node {
  const n = Number(q.n);
  const d = Number(q.d);
  const top = number(Math.abs(n));
  const value = d === 1 ? top : divide(top, number(d));
  return n < 0 ? multiply(number(-1), value) : value;
}

/** a + b√2 + c√3 as a node; zero as 0. */
function algNode(a: Alg): Node {
  const terms: Node[] = [];
  const sqrt = (k: number) => call("sqrt", number(k));
  if (!Q.isZero(a.r)) terms.push(rationalNode(a.r));
  if (!Q.isZero(a.s2)) terms.push(multiply(rationalNode(a.s2), sqrt(2)));
  if (!Q.isZero(a.s3)) terms.push(multiply(rationalNode(a.s3), sqrt(3)));
  if (terms.length === 0) return number(0);
  return terms.reduce((x, y) => add(x, y));
}

/**
 * The smallest period N ≤ 12 of c₁, c₂, … (c[0] is c₁), checked over every
 * term given; undefined when there is none.
 */
export function periodOf(c: readonly Q.Rational[]): number | undefined {
  for (let N = 1; N <= 12; N++) {
    if (c.length < 3 * N) return undefined;
    if (c.every((v, k) => k + N >= c.length || Q.equals(v, c[k + N]))) return N;
  }
  return undefined;
}

/**
 * Σ_{k≥1} c_k k^{−s} as a node, for c periodic with period N (`period`
 * holds c₁ … c_N) and whole s ≥ 1; undefined when it has no closed form
 * of this kind.
 */
export function periodicDirichletSum(
  period: readonly Q.Rational[],
  s: number
): Node | undefined {
  const N = period.length;
  if (!Number.isInteger(s) || s < 1 || N < 1) return undefined;
  const cAt = (r: number) => period[(((r - 1) % N) + N) % N];
  // ĉⱼ = (1/N) Σ_{r=1}^{N} c_r e^{−2πijr/N}: real and imaginary parts.
  const re: Alg[] = [];
  const im: Alg[] = [];
  const invN = Q.rational(1n, BigInt(N));
  for (let j = 0; j < N; j++) {
    let a = ALG_ZERO;
    let b = ALG_ZERO;
    for (let r = 1; r <= N; r++) {
      const t = trig(j * r, N);
      if (t === undefined) return undefined;
      a = algAdd(a, algScale(t.cos, cAt(r)));
      b = algAdd(b, algScale(t.sin, Q.negate(cAt(r))));
    }
    re.push(algScale(a, invN));
    im.push(algScale(b, invN));
  }
  // ĉ₀ is real: the mean of c.
  const [mean] = re;
  if (!isAlgZero(mean) && s === 1) return undefined; // ζ(1) diverges
  const even = s % 2 === 0;
  // (2π)ˢ/(2·s!) with its sign.
  const sign = even ? -((-1) ** (s / 2)) : -((-1) ** ((s - 1) / 2));
  const front = Q.divide(
    Q.rational(BigInt(sign) * 2n ** BigInt(s - 1)),
    Q.rational(factorial(s))
  );
  let piPart = ALG_ZERO; // the coefficient of πˢ
  let zetaPart = Q.ZERO; // the coefficient of ζ(s), s odd
  let log2Part = Q.ZERO; // the coefficient of ln 2, s = 1
  for (let j = 1; j < N; j++) {
    const x = Q.rational(BigInt(j), BigInt(N));
    const closed = algScale(
      even ? re[j] : algScale(im[j], Q.rational(-1n)),
      Q.multiply(front, bernoulliPolynomial(s, x))
    );
    piPart = algAdd(piPart, closed);
    // The part with no Bernoulli form must vanish, except Liₛ(−1).
    const open = even ? im[j] : re[j];
    if (isAlgZero(open)) continue;
    if (even || 2 * j !== N) return undefined;
    if (!Q.isZero(open.s2) || !Q.isZero(open.s3)) return undefined;
    // Re Liₛ(−1) = −(1 − 2^{1−s})ζ(s); at s = 1 it is −ln 2.
    if (s === 1) log2Part = Q.subtract(log2Part, open.r);
    else
      zetaPart = Q.subtract(
        zetaPart,
        Q.multiply(
          open.r,
          Q.subtract(Q.ONE, Q.rational(1n, 2n ** BigInt(s - 1)))
        )
      );
  }
  const terms: Node[] = [];
  if (!isAlgZero(piPart))
    terms.push(multiply(algNode(piPart), power(id("pi"), number(s))));
  if (!isAlgZero(mean)) {
    if (!Q.isZero(mean.s2) || !Q.isZero(mean.s3)) return undefined;
    if (even) {
      // ζ(2m) = −(−1)^m (2π)^{2m} B₂ₘ/(2·(2m)!)
      const b = bernoulliNumbers(s)[s];
      terms.push(
        multiply(
          rationalNode(Q.multiply(mean.r, Q.multiply(front, b))),
          power(id("pi"), number(s))
        )
      );
    } else zetaPart = Q.add(zetaPart, mean.r);
  }
  if (!Q.isZero(zetaPart))
    terms.push(multiply(rationalNode(zetaPart), call("zeta", number(s))));
  if (!Q.isZero(log2Part))
    terms.push(multiply(rationalNode(log2Part), call("ln", number(2))));
  if (terms.length === 0) return number(0);
  return terms.reduce((x, y) => add(x, y));
}
