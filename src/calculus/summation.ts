/**
 * Sums in closed form: Σ_{n=a}^{∞} and Σ_{k=a}^{N} with a letter for N.
 *
 * Desmos sums only between numbers, so ∞ and a letter bound get nothing from
 * it. Every method here is one of the textbook theorems, and it decides from
 * the shape of the term which one applies. It never matches a decimal against
 * a list of constants: a numerical partial sum only checks the answer, after
 * a method has produced it, and an answer that fails the check is refused.
 *
 * ## The families
 *
 * **Rational terms** R(n). Partial fractions over Q. A linear piece
 * c/(n − r) sums to −c·ψ(a − r) once the coefficients of 1/n cancel, and
 * Gauss's digamma theorem gives ψ at a rational point in π, logarithms
 * and cosines. A repeated piece c/(n − r)^m is a Hurwitz ζ(m, a − r): exact
 * at whole and half-whole points, with ζ(2k) from the Bernoulli numbers. A
 * quadratic piece with complex roots is the imaginary part of ψ at a complex
 * point, which is closed (coth, tanh) where the real part is 0 or ½.
 *
 * **Alternating terms** (−1)ⁿR(n). Paired, R(a + 2k) − R(a + 2k + 1), which
 * is rational again.
 *
 * **Geometric terms** R(n)·zⁿ. The polynomial part is θ^j applied to
 * z^a/(1 − z), where θ = z d/dz. A piece 1/(n + β)^m is a polylogarithm,
 * −ln(1 − z) or Li₂. At half-whole β it is artanh or arctan.
 *
 * **Exponential terms** P(n)·zⁿ/(kn + s)!. Multisection of e^w: the residue
 * class s mod k is (1/k)Σ_j e^{w cos θ_j} cos(w sin θ_j − sθ_j). That gives
 * cos, cosh, sin and sinh for k = 2, and P(n) acts as P(θ).
 *
 * **Fourier terms** R(n)·uⁿ·cos(nθ + φ). The real and imaginary parts of a
 * geometric series in u e^{iθ}. At u = 1, Σ cos(nθ)/n^{2k} and
 * Σ sin(nθ)/n^{2k+1} are Bernoulli polynomials in θ mod 2π.
 *
 * **Telescoping**: Σ ln R(n) is the logarithm of a product of Γ values, and
 * Σ arctan(1/(An² + Bn + C)) is arctan g(n + 1) − arctan g(n) for a linear g.
 *
 * **The binomial series**: Σ C(2n, n)zⁿ = (1 − 4z)^{−½}, and its reciprocal.
 *
 * **Finite sums** to a letter N. Faulhaber, by exact interpolation of the
 * partial sums, and telescoping rational terms. θ on (z^a − z^{N+1})/(1 − z)
 * handles P(k)z^k. Any other term whose partial sums have a rational ratio
 * S(N+1)/S(N) gets a product of factorials. That one is fitted to the first
 * values, checked on more, and said to be fitted.
 */
import * as Q from "./rational";
import { specialFunction } from "../symbolic/special";
import { rationalNode as qNode, surdNode } from "./field";
import { factorise, partialFractionPieces } from "./partialFractions";
import {
  addPoly,
  mulPoly,
  ratFromNode,
  ratToNode,
  reduce,
  scalePoly,
  type QPoly,
  type RatFunc,
} from "./transforms/ratfunc";
import { coefficientsIn } from "./integrate";
import {
  add,
  call,
  constantValue,
  dependsOn,
  collectLikeTerms,
  differentiate,
  divide,
  evaluate,
  expand,
  fold,
  functionCall,
  id,
  identifiersIn,
  mapChildNodes,
  multiply,
  nodeCount,
  negative,
  number,
  power,
  rationalOf,
  rebuildSum,
  replaceIdentifier,
  splitRationalCoefficient,
  subtract,
  topLevelTerms,
  visit,
  type Node,
} from "../symbolic";

export class SumError extends Error {}

export interface SumAnswer {
  value: Node;
  /** Which theorem gave it, in words. */
  method: string;
  /** Special functions the value calls (ζ, Li₂, Γ, ψ). */
  uses: string[];
  /** False for a closed form fitted to values rather than derived. */
  proved: boolean;
}

const PI = id("pi");
const q = (n: number | bigint, d: number | bigint = 1) =>
  Q.rational(BigInt(n), BigInt(d));
const total = (nodes: Node[]): Node =>
  nodes.length ? nodes.reduce((x, y) => add(x, y)) : number(0);
const Z_SYMBOL = "z_{sum}";
const W_SYMBOL = "w_{sum}";
const U_SYMBOL = "N_{sum}";

// ---- reading the term -----------------------------------------------------

interface Parts {
  /** n-free factors, multiplied. */
  coefficient: Node;
  /** The rational part in n, numerator over denominator. */
  rational: RatFunc;
  /** zⁿ, from every base^{αn+β}; undefined when there is none. */
  z?: Node;
  /** 1/(kn + s)! in the denominator. */
  factorial?: { k: number; s: number };
  /** A second 1/(n + s)!, as in 1/(n!)²: the ₀F₁, Bessel's series. */
  factorial2?: { k: number; s: number };
  /** cos(θn + φ) or sin(θn + φ), at most one. */
  trig?: { fn: "cos" | "sin"; theta: Node; phase: Node };
  /** C(2n, n) to the power ±1. */
  central?: 1 | -1;
}

function linearIn(node: Node, n: string): [Node, Node] | undefined {
  const c = coefficientsIn(node, n, 1);
  if (!c || c.length > 2) return undefined;
  const [c0, c1 = number(0)] = c;
  if (dependsOn(c0, n) || dependsOn(c1, n)) return undefined;
  return [fold(c0), fold(c1)];
}

const wholeOf = (node: Node): number | undefined => {
  const v = constantValue(fold(node));
  return v !== undefined && Number.isInteger(v) ? v : undefined;
};

/** The term as a product of the pieces above, or undefined. */
function partsOf(term: Node, n: string): Parts | undefined {
  const parts: Parts = {
    coefficient: number(1),
    rational: { num: [Q.ONE], den: [Q.ONE] },
  };
  const zFactors: Node[] = [];
  const scale = (node: Node, sign: number) => {
    parts.coefficient =
      sign > 0
        ? multiply(parts.coefficient, node)
        : divide(parts.coefficient, node);
  };
  const ratTimes = (r: RatFunc, sign: number): boolean => {
    const next = reduce(
      sign > 0
        ? {
            num: mulPoly(parts.rational.num, r.num),
            den: mulPoly(parts.rational.den, r.den),
          }
        : {
            num: mulPoly(parts.rational.num, r.den),
            den: mulPoly(parts.rational.den, r.num),
          }
    );
    if (!next) return false;
    parts.rational = next;
    return true;
  };

  const walk = (node: Node, sign: number): boolean => {
    if (!dependsOn(node, n)) {
      scale(node, sign);
      return true;
    }
    switch (node.type) {
      case "Negative":
        scale(number(-1), 1);
        return walk(node.arg, sign);
      case "BinaryOperator": {
        if (node.name === "Multiply" || node.name === "CrossMultiply")
          return walk(node.left, sign) && walk(node.right, sign);
        if (node.name === "Divide")
          return walk(node.left, sign) && walk(node.right, -sign);
        if (node.name === "Exponent") {
          const { left: base, right: exponent } = node;
          if (!dependsOn(base, n)) {
            const lin = linearIn(exponent, n);
            if (!lin) return false;
            const [c0, c1] = lin;
            scale(power(base, c0), sign);
            zFactors.push(power(base, sign > 0 ? c1 : negative(c1)));
            return true;
          }
          if (dependsOn(exponent, n)) return false;
          const k = wholeOf(exponent);
          if (k === undefined) return false;
          if (base.type === "Factorial" && k === -2 * sign)
            return walk(base, -1) && walk(base, -1);
          if (base.type === "Factorial" || isCentral(base, n)) {
            if (Math.abs(k) !== 1) return false;
            return walk(base, sign * k);
          }
          break;
        }
        break;
      }
      case "Factorial": {
        const lin = linearIn(node.arg, n);
        if (!lin || sign > 0 || parts.factorial2) return false;
        const k = wholeOf(lin[1]);
        const s = wholeOf(lin[0]);
        if (k === undefined || s === undefined || k < 1) return false;
        if (parts.factorial) parts.factorial2 = { k, s };
        else parts.factorial = { k, s };
        return true;
      }
      case "FunctionCall": {
        const name = node.callee.symbol;
        if ((name === "cos" || name === "sin") && sign > 0 && !parts.trig) {
          const lin = linearIn(node.args[0], n);
          if (!lin) return false;
          parts.trig = { fn: name, theta: lin[1], phase: lin[0] };
          return true;
        }
        if (isCentral(node, n) && parts.central === undefined) {
          parts.central = sign > 0 ? 1 : -1;
          return true;
        }
        return false;
      }
    }
    const r = ratFromNode(node, n);
    return r !== undefined && ratTimes(r, sign);
  };
  if (!walk(term, 1)) return undefined;
  parts.coefficient = fold(parts.coefficient);
  if (zFactors.length)
    parts.z = fold(zFactors.reduce((a, b) => multiply(a, b)));
  return parts;
}

/** nCr(2n, n). */
function isCentral(node: Node, n: string): boolean {
  if (node.type !== "FunctionCall" || node.callee.symbol !== "nCr")
    return false;
  if (node.args.length !== 2) return false;
  const top = linearIn(node.args[0], n);
  const bottom = linearIn(node.args[1], n);
  return (
    !!top &&
    !!bottom &&
    constantValue(top[0]) === 0 &&
    constantValue(top[1]) === 2 &&
    constantValue(bottom[0]) === 0 &&
    constantValue(bottom[1]) === 1
  );
}

// ---- exact values ---------------------------------------------------------

/** cos(πt), exactly where it is a surd. */
function cosPi(t: Q.Rational): Node {
  // t mod 2, into [0, 2).
  const two = q(2);
  let r = Q.subtract(
    t,
    Q.multiply(two, q(Q.floorSplit(Q.divide(t, two)).whole))
  );
  if (Q.compare(r, Q.ONE) > 0) r = Q.subtract(two, r);
  const table: [Q.Rational, Node][] = [
    [q(0), number(1)],
    [q(1, 6), divide(call("sqrt", number(3)), number(2))],
    [q(1, 4), divide(call("sqrt", number(2)), number(2))],
    [q(1, 3), divide(number(1), number(2))],
    [q(1, 2), number(0)],
    [q(2, 3), negative(divide(number(1), number(2)))],
    [q(3, 4), negative(divide(call("sqrt", number(2)), number(2)))],
    [q(5, 6), negative(divide(call("sqrt", number(3)), number(2)))],
    [q(1), number(-1)],
  ];
  const hit = table.find(([k]) => Q.equals(k, r));
  return hit ? hit[1] : call("cos", multiply(qNode(r), PI));
}
const sinPi = (t: Q.Rational) => cosPi(Q.subtract(q(1, 2), t));

/** cot(πt) for 0 < t < 1, with the root on top. */
function cotPi(t: Q.Rational): Node {
  const r3 = call("sqrt", number(3));
  const table: [Q.Rational, Node][] = [
    [q(1, 6), r3],
    [q(1, 4), number(1)],
    [q(1, 3), divide(r3, number(3))],
    [q(1, 2), number(0)],
    [q(2, 3), negative(divide(r3, number(3)))],
    [q(3, 4), number(-1)],
    [q(5, 6), negative(r3)],
  ];
  const hit = table.find(([k]) => Q.equals(k, t));
  return hit ? hit[1] : call("cot", multiply(qNode(t), PI));
}

/** ψ(f) + γ for 0 < f ≤ 1, by Gauss's digamma theorem. */
function digammaPlusGamma(f: Q.Rational): Node {
  if (Q.isOne(f)) return number(0);
  const p = f.n;
  const qq = f.d;
  const out: Node[] = [
    negative(call("ln", number(Number(2n * qq)))),
    negative(multiply(divide(PI, number(2)), cotPi(f))),
  ];
  for (let k = 1n; 2n * k <= qq - 1n; k++)
    out.push(
      multiply(
        number(2),
        multiply(cosPi(q(2n * k * p, qq)), call("ln", sinPi(q(k, qq))))
      )
    );
  return total(out);
}

/** Bernoulli numbers B_0 … B_m, exactly. */
function bernoulli(m: number): Q.Rational[] {
  const B: Q.Rational[] = [Q.ONE];
  for (let k = 1; k <= m; k++) {
    let s = Q.ZERO;
    for (let j = 0; j < k; j++)
      s = Q.add(s, Q.multiply(q(binomial(k + 1, j)), B[j]));
    B.push(Q.negate(Q.divide(s, q(k + 1))));
  }
  return B;
}

function binomial(n: number, k: number): bigint {
  let r = 1n;
  for (let i = 0; i < k; i++) r = (r * BigInt(n - i)) / BigInt(i + 1);
  return r;
}
const factorialBig = (n: number) => {
  let r = 1n;
  for (let i = 2; i <= n; i++) r *= BigInt(i);
  return r;
};

/** ζ(m) for m ≥ 2: a rational multiple of π^m when m is even. */
function zeta(m: number, uses: Set<string>): Node {
  if (m % 2) {
    uses.add("zeta");
    return call("zeta", number(m));
  }
  const B = bernoulli(m)[m];
  // ζ(2k) = (−1)^{k+1} B_{2k} (2π)^{2k} / (2 (2k)!)
  const k = m / 2;
  let c = Q.divide(Q.multiply(B, q(2n ** BigInt(m))), q(2n * factorialBig(m)));
  if (k % 2 === 0) c = Q.negate(c);
  return multiply(qNode(c), power(PI, number(m)));
}

/** ζ(m, s) for s > 0 whole or half-whole. */
function hurwitz(m: number, s: Q.Rational, uses: Set<string>): Node {
  const { whole, frac } = Q.floorSplit(s);
  if (Q.isZero(frac)) {
    // ζ(m) − Σ_{j=1}^{s−1} j^{−m}
    let finite = Q.ZERO;
    for (let j = 1n; j < whole; j++)
      finite = Q.add(finite, Q.pow(q(1, j), BigInt(m)));
    return subtract(zeta(m, uses), qNode(finite));
  }
  if (Q.equals(frac, q(1, 2))) {
    // ζ(m, ½) = (2^m − 1)ζ(m), then down to ζ(m, s).
    let finite = Q.ZERO;
    for (let j = 0n; j < whole; j++)
      finite = Q.add(
        finite,
        Q.pow(Q.divide(Q.ONE, Q.add(q(j), frac)), BigInt(m))
      );
    return subtract(multiply(number(2 ** m - 1), zeta(m, uses)), qNode(finite));
  }
  throw new SumError(
    `ζ(${m}, ${Q.toNumber(s)}) has no closed form this knows.`
  );
}

/** Im ψ(x + iy), y = √(y2), for x whole or half-whole. */
function imDigamma(x: Q.Rational, y2: Q.Rational): Node {
  const y = surdNode(y2);
  const { whole, frac } = Q.floorSplit(x);
  let base: Node;
  let start: Q.Rational;
  if (Q.isZero(frac)) {
    // Im ψ(1 + iy) = −1/(2y) + (π/2)coth(πy)
    base = add(
      negative(divide(number(1), multiply(number(2), y))),
      multiply(divide(PI, number(2)), call("coth", multiply(PI, y)))
    );
    start = Q.ONE;
  } else if (Q.equals(frac, q(1, 2))) {
    base = multiply(divide(PI, number(2)), call("tanh", multiply(PI, y)));
    start = q(1, 2);
  } else throw new SumError("ψ at this complex point has no closed form.");
  void whole;
  // Im ψ(t + 1 + iy) = Im ψ(t + iy) − y/(t² + y²), stepped from start to x.
  let correction = Q.ZERO;
  for (let t = start; Q.compare(t, x) < 0; t = Q.add(t, Q.ONE))
    correction = Q.subtract(
      correction,
      Q.divide(Q.ONE, Q.add(Q.multiply(t, t), y2))
    );
  for (let t = x; Q.compare(t, start) < 0; t = Q.add(t, Q.ONE))
    correction = Q.add(
      correction,
      Q.divide(Q.ONE, Q.add(Q.multiply(t, t), y2))
    );
  return Q.isZero(correction)
    ? base
    : add(base, multiply(qNode(correction), y));
}

// ---- polynomials and rational functions -------------------------------------

/** R(αk + β). */
function composeLinear(
  r: RatFunc,
  alpha: Q.Rational,
  beta: Q.Rational
): RatFunc {
  const comp = (p: QPoly): QPoly => {
    let out: QPoly = [];
    for (let j = p.length - 1; j >= 0; j--)
      out = addPoly(mulPoly(out, [beta, alpha]), [p[j]]);
    return out;
  };
  return reduce({ num: comp(r.num), den: comp(r.den) }) ?? r;
}

const evalPoly = (p: QPoly, x: Q.Rational) =>
  p.reduceRight((acc, c) => Q.add(Q.multiply(acc, x), c), Q.ZERO);

const derivPoly = (p: QPoly): QPoly =>
  p.slice(1).map((c, i) => Q.multiply(c, q(i + 1)));

/** θ = z d/dz on a rational function of z. */
function thetaRat(r: RatFunc): RatFunc {
  const num = addPoly(
    mulPoly(derivPoly(r.num), r.den),
    scalePoly(mulPoly(r.num, derivPoly(r.den)), q(-1))
  );
  return (
    reduce({
      num: mulPoly([Q.ZERO, Q.ONE], num),
      den: mulPoly(r.den, r.den),
    }) ?? r
  );
}

/** θ^j on an expression in `symbol`. */
function thetaNode(node: Node, symbol: string, times: number): Node {
  let out = node;
  for (let i = 0; i < times; i++)
    out = fold(multiply(id(symbol), differentiate(out, symbol)));
  return out;
}

const isZeroRat = (r: RatFunc) => r.num.length === 0;

// ---- the families ----------------------------------------------------------

type Pieces = NonNullable<ReturnType<typeof partialFractionPieces>>;

function piecesOf(r: RatFunc): Pieces {
  if (r.den.length <= 1)
    return {
      field: undefined as never,
      whole: scalePoly(r.num, Q.divide(Q.ONE, r.den[0] ?? Q.ONE)),
      pieces: [],
    };
  const split = partialFractionPieces(r.num, r.den);
  if (!split) throw new SumError("The denominator does not factor exactly.");
  return split;
}

interface LinearPiece {
  root: Q.Rational;
  m: number;
  c: Q.Rational;
}
interface QuadPiece {
  b: Q.Rational;
  c: Q.Rational;
  p: Q.Rational;
  qq: Q.Rational;
}

function readPieces(split: Pieces): {
  linear: LinearPiece[];
  quad: QuadPiece[];
} {
  const linear: LinearPiece[] = [];
  const quad: QuadPiece[] = [];
  if (split.pieces.length && split.field.key !== "Q")
    throw new SumError("The denominator's roots are irrational.");
  for (const piece of split.pieces) {
    const num = piece.numerator as Q.Rational[];
    if (piece.factor.kind === "linear") {
      linear.push({
        root: piece.factor.root as Q.Rational,
        m: piece.at,
        c: num[0] ?? Q.ZERO,
      });
    } else {
      if (piece.at !== 1)
        throw new SumError("A repeated quadratic factor is not summed here.");
      quad.push({
        b: piece.factor.b as Q.Rational,
        c: piece.factor.c as Q.Rational,
        p: num[0] ?? Q.ZERO,
        qq: num[1] ?? Q.ZERO,
      });
    }
  }
  return { linear, quad };
}

/** Σ_{n≥a} R(n). */
function rationalSeries(r: RatFunc, a: number, uses: Set<string>): Node {
  const split = piecesOf(r);
  if (split.whole.some((c) => !Q.isZero(c)))
    throw new SumError("The terms do not go to 0: the series diverges.");
  const { linear, quad } = readPieces(split);
  let harmonic = Q.ZERO;
  for (const l of linear) if (l.m === 1) harmonic = Q.add(harmonic, l.c);
  for (const k of quad) harmonic = Q.add(harmonic, k.qq);
  if (!Q.isZero(harmonic))
    throw new SumError("The terms fall off like 1/n: the series diverges.");
  const out: Node[] = [];
  const A = q(a);
  for (const l of linear) {
    const s = Q.subtract(A, l.root);
    if (Q.compare(s, Q.ZERO) <= 0 && Q.isInteger(s))
      throw new SumError(
        "A term of the sum is undefined: a pole at a whole n."
      );
    if (Q.compare(s, Q.ZERO) <= 0)
      throw new SumError("A root lies right of the start; not summed here.");
    if (l.m === 1) {
      // −c ψ(s); ψ(k + f) = ψ(f) + Σ_{j<k} 1/(f + j), γ cancels.
      const { whole, frac } = Q.floorSplit(s);
      const f = Q.isZero(frac) ? Q.ONE : frac;
      const k = Q.isZero(frac) ? whole - 1n : whole;
      let finite = Q.ZERO;
      for (let j = 0n; j < k; j++)
        finite = Q.add(finite, Q.divide(Q.ONE, Q.add(f, q(j))));
      out.push(
        multiply(qNode(Q.negate(l.c)), add(digammaPlusGamma(f), qNode(finite)))
      );
    } else out.push(multiply(qNode(l.c), hurwitz(l.m, s, uses)));
  }
  for (const k of quad) {
    if (!Q.isZero(k.qq))
      throw new SumError(
        "A quadratic piece with an n on top is not summed here."
      );
    // n² + bn + c = (n − u)² + v²
    const u = Q.divide(Q.negate(k.b), q(2));
    const v2 = Q.subtract(k.c, Q.multiply(u, u));
    if (Q.compare(v2, Q.ZERO) <= 0)
      throw new SumError("The denominator's roots are irrational.");
    // p/((n−u)² + v²) summed from a: (p/v) Im ψ(a − u + iv).
    out.push(
      multiply(
        divide(qNode(k.p), surdNode(v2)),
        imDigamma(Q.subtract(A, u), v2)
      )
    );
  }
  return total(out);
}

/** Σ_{n≥a} (−1)ⁿ R(n), paired into a rational series. */
function alternatingSeries(r: RatFunc, a: number, uses: Set<string>): Node {
  const even = composeLinear(r, q(2), q(a));
  const odd = composeLinear(r, q(2), q(a + 1));
  const paired = reduce({
    num: addPoly(
      mulPoly(even.num, odd.den),
      scalePoly(mulPoly(odd.num, even.den), q(-1))
    ),
    den: mulPoly(even.den, odd.den),
  });
  if (!paired) throw new SumError("Could not pair the terms.");
  const value = isZeroRat(paired) ? number(0) : rationalSeries(paired, 0, uses);
  return a % 2 ? negative(value) : value;
}

/** z = K·s^p for one letter s, or K alone. */
function monomial(z: Node): { K: Node; s?: string; p: number } | undefined {
  const letters = identifiersIn(z).filter((x) => x !== "pi" && x !== "e");
  if (letters.length === 0) return { K: z, p: 0 };
  if (letters.length > 1) return undefined;
  const [s] = letters;
  for (let p = 1; p <= 8; p++) {
    const K = fold(divide(z, power(id(s), number(p))));
    if (!dependsOn(K, s)) return { K, s, p };
  }
  return undefined;
}

/** Σ_{n≥a} R(n) zⁿ, z ≠ ±1. */
function geometricSeries(
  r: RatFunc,
  z: Node,
  a: number,
  uses: Set<string>
): Node {
  const split = piecesOf(r);
  const { linear, quad } = readPieces(split);
  if (quad.length)
    throw new SumError("A quadratic factor below zⁿ is not summed here.");
  const out: Node[] = [];
  // Polynomial part: Σ w_j θ^j [ζ^a/(1 − ζ)].
  if (split.whole.some((c) => !Q.isZero(c))) {
    let G: RatFunc =
      a >= 0
        ? { num: [...Array(a).fill(Q.ZERO), Q.ONE], den: [Q.ONE, q(-1)] }
        : {
            num: [Q.ONE],
            den: mulPoly([...Array(-a).fill(Q.ZERO), Q.ONE], [Q.ONE, q(-1)]),
          };
    let sum: RatFunc = { num: [], den: [Q.ONE] };
    split.whole.forEach((w, j) => {
      if (j > 0) G = thetaRat(G);
      if (Q.isZero(w)) return;
      sum =
        reduce({
          num: addPoly(
            mulPoly(sum.num, G.den),
            scalePoly(mulPoly(G.num, sum.den), w)
          ),
          den: mulPoly(sum.den, G.den),
        }) ?? sum;
    });
    out.push(replaceIdentifier(ratToNode(sum, Z_SYMBOL), Z_SYMBOL, z));
  }
  for (const l of linear) {
    const beta = Q.negate(l.root);
    if (Q.isInteger(beta)) {
      const j0 = a + Number(beta.n);
      if (j0 < 1) throw new SumError("A term of the sum is undefined.");
      let li: Node;
      if (l.m === 1) li = negative(call("ln", subtract(number(1), z)));
      else if (l.m === 2) {
        uses.add("Li_2");
        li = call("Li_2", z);
      } else throw new SumError(`Li_${l.m} is not available.`);
      const finite: Node[] = [];
      for (let j = 1; j < j0; j++)
        finite.push(divide(power(z, number(j)), number(j ** l.m)));
      out.push(
        multiply(
          qNode(l.c),
          multiply(power(z, qNode(Q.negate(beta))), subtract(li, total(finite)))
        )
      );
      continue;
    }
    if (Q.equals(Q.floorSplit(beta).frac, q(1, 2)) && l.m === 1) {
      // Σ zⁿ/(n + h + ½) = 2 z^{−h} [A(z) − Σ_{m<a+h} z^m/(2m+1)]
      const h = Number(Q.floorSplit(beta).whole);
      const m0 = a + h;
      if (m0 < 0) throw new SumError("A term of the sum is undefined.");
      const mono = monomial(z);
      if (!mono || mono.p % 2) throw new SumError("√z is not a monomial here.");
      const k = constantValue(mono.K);
      if (k === undefined || k === 0)
        throw new SumError("The sign of z is unknown.");
      const w = fold(
        multiply(
          call("sqrt", number(Math.abs(k)) as Node),
          mono.s ? power(id(mono.s), number(mono.p / 2)) : number(1)
        )
      );
      const wExact = fold(
        multiply(
          call("sqrt", k > 0 ? mono.K : negative(mono.K)),
          mono.s ? power(id(mono.s), number(mono.p / 2)) : number(1)
        )
      );
      void w;
      const Az = divide(call(k > 0 ? "arctanh" : "arctan", wExact), wExact);
      const finite: Node[] = [];
      for (let j = 0; j < m0; j++)
        finite.push(divide(power(z, number(j)), number(2 * j + 1)));
      out.push(
        multiply(
          qNode(Q.multiply(q(2), l.c)),
          multiply(power(z, number(-h)), subtract(Az, total(finite)))
        )
      );
      continue;
    }
    throw new SumError(
      "A root of the denominator is not summed against zⁿ here."
    );
  }
  return total(out);
}

/** Σ_{m ≡ s (k)} σ^{(m−s)/k} w^m/m!, in `W_SYMBOL`. */
function multisection(k: number, s: number, negativeRatio: boolean): Node {
  const w = id(W_SYMBOL);
  const r = ((s % k) + k) % k;
  const E = id("e");
  if (k === 1)
    return negativeRatio
      ? multiply(number(s % 2 ? -1 : 1), power(E, negative(w)))
      : power(E, w);
  if (k === 2 && !negativeRatio) return call(r ? "sinh" : "cosh", w);
  if (k === 2 && negativeRatio) {
    // cos(w − sπ/2): cos w for s ≡ 0 (4), sin w for 1, −cos w for 2, −sin w for 3.
    const m4 = ((s % 4) + 4) % 4;
    const base = call(m4 % 2 ? "sin" : "cos", w);
    return m4 >= 2 ? negative(base) : base;
  }
  const terms: Node[] = [];
  for (let j = 0; j < k; j++) {
    const t = q(2 * j + (negativeRatio ? 1 : 0), k); // θ_j/π
    terms.push(
      multiply(
        power(id("e"), multiply(w, cosPi(t))),
        call(
          "cos",
          subtract(
            multiply(w, sinPi(t)),
            multiply(multiply(number(s), qNode(t)), PI)
          )
        )
      )
    );
  }
  return divide(total(terms), number(k));
}

/**
 * Σ_{n≥a} C zⁿ/((n + p)!(n + q)!), whose term ratio z/((n + p + 1)(n + q + 1))
 * makes it a ₀F₁. With m = n + p and ν = q − p ≥ 0,
 * Σ_{m≥0} z^m/(m!(m + ν)!) = z^{−ν/2} I_ν(2√z) for z > 0, and
 * w^{−ν/2} J_ν(2√w) for z = −w < 0: the defining series of the Bessel
 * functions. A start past m = 0 takes the first terms off, exactly.
 */
function besselSeries(parts: Parts, a: number): Node {
  const [f1, f2] = [parts.factorial!, parts.factorial2!];
  const { rational } = parts;
  if (
    f1.k !== 1 ||
    f2.k !== 1 ||
    rational.num.length !== 1 ||
    rational.den.length !== 1 ||
    !Q.isOne(Q.divide(rational.num[0], rational.den[0]))
  )
    throw new SumError("Only zⁿ/((n + p)!(n + q)!) is a Bessel series here.");
  const p = Math.min(f1.s, f2.s);
  const nu = Math.abs(f1.s - f2.s);
  const z = parts.z ?? number(1);
  const zv = constantValue(fold(z));
  if (zv === undefined || zv === 0)
    throw new SumError("A Bessel series needs a known z ≠ 0.");
  const from = a + p;
  if (from < 0) throw new SumError("A factorial of a negative number.");
  const w = zv > 0 ? z : fold(negative(z));
  const bessel = functionCall(
    zv > 0 ? "BesselI" : "BesselJ",
    number(nu),
    multiply(number(2), call("sqrt", w))
  );
  let full: Node = multiply(power(w, number(-nu / 2)), bessel);
  const fact = (m: number) => {
    let r = 1;
    for (let i = 2; i <= m; i++) r *= i;
    return r;
  };
  for (let m = 0; m < from; m++)
    full = subtract(
      full,
      divide(power(z, number(m)), number(fact(m) * fact(m + nu)))
    );
  return multiply(parts.coefficient, multiply(power(z, number(-p)), full));
}

/** Σ_{n≥a} C P(n) zⁿ/(kn + s)!. */
function exponentialSeries(
  term: Node,
  n: string,
  r: RatFunc,
  z: Node | undefined,
  k: number,
  s: number,
  a: number
): Node {
  if (r.den.length > 1 || (r.den[0] && !Q.isOne(r.den[0]))) {
    const split = piecesOf(r);
    if (split.pieces.length)
      throw new SumError(
        "A rational factor beside the factorial is not summed here."
      );
  }
  const P = scalePoly(r.num, Q.divide(Q.ONE, r.den[0] ?? Q.ONE));
  // n = (m − s)/k: P as a polynomial in m.
  const Pm = composeLinear({ num: P, den: [Q.ONE] }, q(1, k), q(-s, k)).num;
  let wNode: Node = number(1);
  let negativeRatio = false;
  if (z) {
    const mono = monomial(z);
    if (!mono) throw new SumError("zⁿ is not a monomial in one letter.");
    const K = constantValue(mono.K);
    if (K === undefined || K === 0)
      throw new SumError("The sign of z is unknown.");
    negativeRatio = K < 0;
    if (mono.p % k)
      throw new SumError(
        "The power of the letter does not match the factorial."
      );
    const absK = K > 0 ? mono.K : negative(mono.K);
    wNode = fold(
      multiply(
        k === 1 ? absK : power(absK, divide(number(1), number(k))),
        mono.s ? power(id(mono.s), number(mono.p / k)) : number(1)
      )
    );
  }
  const E = multisection(k, s, negativeRatio);
  const parts: Node[] = [];
  Pm.forEach((c, j) => {
    if (!Q.isZero(c)) parts.push(multiply(qNode(c), thetaNode(E, W_SYMBOL, j)));
  });
  let full: Node = replaceIdentifier(total(parts), W_SYMBOL, wNode);
  if (s) full = multiply(power(wNode, number(-s)), full);
  const n0 = -Math.floor(s / k);
  if (a < n0) throw new SumError("A factorial of a negative number appears.");
  const before: Node[] = [];
  for (let j = n0; j < a; j++) before.push(termAt(term, n, j));
  return before.length ? subtract(full, total(before)) : full;
}

/** θ mod 2π, as Desmos's mod(θ, 2π). */
function reduced(theta: Node): Node {
  const v = constantValue(fold(theta));
  if (v !== undefined && v >= 0 && v < 2 * Math.PI) return theta;
  return functionCall("mod", theta, multiply(number(2), PI));
}

/** Σ_{n≥1} R(n) uⁿ e^{inθ}: [real, imaginary]. */
function fourierCore(
  r: RatFunc,
  u: Node | undefined,
  theta: Node
): [Node | undefined, Node | undefined] {
  const split = piecesOf(r);
  const { linear, quad } = readPieces(split);
  if (quad.length)
    throw new SumError("A quadratic factor beside cos(nθ) is not summed here.");
  const re: Node[] = [];
  const im: Node[] = [];
  let reOpen = true;
  let imOpen = true;
  const cosT = call("cos", theta);
  const sinT = call("sin", theta);
  if (split.whole.some((c) => !Q.isZero(c))) {
    if (!u)
      throw new SumError("The terms do not go to 0: the series diverges.");
    const U = id(Z_SYMBOL);
    const D = add(
      subtract(number(1), multiply(multiply(number(2), U), cosT)),
      power(U, number(2))
    );
    // From n = 0; the n = 0 term is W(0) on the real side.
    const C0 = divide(subtract(number(1), multiply(U, cosT)), D);
    const S0 = divide(multiply(U, sinT), D);
    split.whole.forEach((w, j) => {
      if (Q.isZero(w)) return;
      re.push(multiply(qNode(w), thetaNode(C0, Z_SYMBOL, j)));
      im.push(multiply(qNode(w), thetaNode(S0, Z_SYMBOL, j)));
    });
    if (!Q.isZero(split.whole[0] ?? Q.ZERO))
      re.push(negative(qNode(split.whole[0])));
  }
  for (const l of linear) {
    if (!Q.isZero(l.root))
      throw new SumError("Only powers of 1/n are summed beside cos(nθ).");
    if (u) {
      if (l.m !== 1)
        throw new SumError("Σ uⁿcos(nθ)/n^m needs Li_m at a complex point.");
      const U = id(Z_SYMBOL);
      const D = add(
        subtract(number(1), multiply(multiply(number(2), U), cosT)),
        power(U, number(2))
      );
      re.push(multiply(qNode(l.c), multiply(number(-0.5), call("ln", D))));
      im.push(
        multiply(
          qNode(l.c),
          call(
            "arctan",
            divide(multiply(U, sinT), subtract(number(1), multiply(U, cosT)))
          )
        )
      );
      continue;
    }
    const t = reduced(theta);
    if (l.m === 1) {
      re.push(
        multiply(
          qNode(l.c),
          negative(
            call(
              "ln",
              multiply(
                number(2),
                call("abs", call("sin", divide(theta, number(2))))
              )
            )
          )
        )
      );
      im.push(multiply(qNode(l.c), divide(subtract(PI, t), number(2))));
      continue;
    }
    // Bernoulli: Σ cos(nt)/n^{2k}, Σ sin(nt)/n^{2k+1} on [0, 2π]:
    // (−1)^{k−1}/(2·m!) Σ_j C(m, j) B_j (2π)^j t^{m−j}.
    const { m } = l;
    const B = bernoulli(m);
    let scaleQ = Q.multiply(l.c, Q.divide(Q.ONE, q(2n * factorialBig(m))));
    if ((Math.floor(m / 2) - 1) % 2) scaleQ = Q.negate(scaleQ);
    const T = id(U_SYMBOL);
    const poly: { value: Node; negated: boolean }[] = [];
    for (let j = 0; j <= m; j++) {
      if (Q.isZero(B[j])) continue;
      const c = Q.multiply(
        scaleQ,
        Q.multiply(q(binomial(m, j) * 2n ** BigInt(j)), B[j])
      );
      const magnitude = Q.isNegative(c) ? Q.negate(c) : c;
      let value: Node = qNode(magnitude);
      if (j) value = multiply(value, j === 1 ? PI : power(PI, number(j)));
      if (m - j)
        value = multiply(value, m - j === 1 ? T : power(T, number(m - j)));
      poly.push({ value: fold(value), negated: Q.isNegative(c) });
    }
    const value = replaceIdentifier(rebuildSum(poly), U_SYMBOL, t);
    // The other parity is a Clausen function, which has no closed form.
    if (m % 2 === 0) {
      re.push(value);
      imOpen = false;
    } else {
      im.push(value);
      reOpen = false;
    }
  }
  const done = (nodes: Node[], open: boolean) => {
    if (!open) return undefined;
    const node = total(nodes);
    return u ? replaceIdentifier(node, Z_SYMBOL, u) : node;
  };
  return [done(re, reOpen), done(im, imOpen)];
}

function fourierSeries(term: Node, n: string, parts: Parts, a: number): Node {
  const trig = parts.trig!;
  let { theta } = trig;
  let u = parts.z;
  if (u) {
    const v = constantValue(u);
    if (v !== undefined) {
      if (v < 0) {
        theta = add(theta, PI);
        u = fold(negative(u));
      }
      if (Math.abs(constantValue(u)!) === 1) u = undefined;
      else if (Math.abs(constantValue(u)!) > 1)
        throw new SumError("|u| > 1: the series diverges.");
    }
  }
  const [Cn, Sn] = fourierCore(parts.rational, u, theta);
  const { phase } = trig;
  const zeroPhase = constantValue(fold(phase)) === 0;
  const need = (x: Node | undefined) => {
    if (!x) throw new SumError("This is a Clausen function: no closed form.");
    return x;
  };
  const cp = call("cos", phase);
  const sp = call("sin", phase);
  let full: Node;
  if (trig.fn === "cos")
    full = zeroPhase
      ? need(Cn)
      : subtract(multiply(cp, need(Cn)), multiply(sp, need(Sn)));
  else
    full = zeroPhase
      ? need(Sn)
      : add(multiply(sp, need(Cn)), multiply(cp, need(Sn)));
  // From n = 1 to n = a.
  const value = multiply(parts.coefficient, full);
  const adjust: Node[] = [];
  for (let j = 1; j < a; j++) adjust.push(termAt(term, n, j));
  if (a < 1) {
    if (piecesOf(parts.rational).pieces.length)
      throw new SumError("The term at n = 0 is undefined.");
    for (let j = a; j < 1; j++) adjust.push(negative(termAt(term, n, j)));
  }
  return adjust.length ? subtract(value, total(adjust)) : value;
}

/** Σ_{n≥a} ln R(n): the logarithm of a product of Γ values. */
function logSeries(arg: Node, n: string, a: number): Node {
  const r = ratFromNode(arg, n);
  if (!r) throw new SumError("The logarithm's argument is not rational in n.");
  const roots: { r: Q.Rational; e: number }[] = [];
  const lead: Q.Rational[] = [];
  for (const [poly, e] of [
    [r.num, 1],
    [r.den, -1],
  ] as const) {
    if (poly.length <= 1) {
      lead.push(poly[0] ?? Q.ZERO);
      continue;
    }
    const f = factorise(poly);
    if (!f || f.field.key !== "Q" || f.factors.some((x) => x.kind !== "linear"))
      throw new SumError("The product's factors are not rational.");
    lead.push(f.leading as Q.Rational);
    for (const x of f.factors)
      if (x.kind === "linear")
        roots.push({ r: x.root as Q.Rational, e: e * x.multiplicity });
  }
  const degree = (p: QPoly) => p.length - 1;
  if (degree(r.num) !== degree(r.den) || !Q.equals(lead[0], lead[1]))
    throw new SumError("The factors do not go to 1: the product diverges.");
  let first = Q.ZERO;
  for (const x of roots) first = Q.add(first, Q.multiply(q(x.e), x.r));
  if (!Q.isZero(first))
    throw new SumError(
      "The factors go to 1 like 1 + c/n: the product diverges."
    );
  // ∏_{n≥a} ∏(n − r_i)^{e_i} = ∏ Γ(a − r_i)^{−e_i}
  let rational = Q.ONE;
  const gammas = new Map<string, { f: Q.Rational; e: number }>();
  for (const x of roots) {
    const s = Q.subtract(q(a), x.r);
    if (Q.compare(s, Q.ZERO) <= 0)
      throw new SumError("A factor of the product is 0 or undefined.");
    const { whole, frac } = Q.floorSplit(s);
    const f = Q.isZero(frac) ? Q.ONE : frac;
    const k = Q.isZero(frac) ? whole - 1n : whole;
    // Γ(f + k) = Γ(f) ∏_{j<k} (f + j)
    for (let j = 0n; j < k; j++)
      rational = Q.multiply(rational, Q.pow(Q.add(f, q(j)), BigInt(-x.e)));
    const key = Q.toLatex(f);
    const g = gammas.get(key) ?? { f, e: 0 };
    g.e -= x.e;
    gammas.set(key, g);
  }
  let product: Node = qNode(rational);
  for (const { f, e } of gammas.values()) {
    if (e === 0 || Q.isOne(f)) continue;
    const G = Q.equals(f, q(1, 2)) ? call("sqrt", PI) : call("Gamma", qNode(f));
    product = multiply(product, power(G, number(e)));
  }
  return call("ln", product);
}

/**
 * Σ_{n≥a} arctan(1/(An² + Bn + C)), when it telescopes; with an upper end U,
 * the finite Σ_{n=a}^{U} = arctan(g(U + 1)) − arctan(g(a)), which is what
 * ∫ arctan(1/(⌊x⌋² + ⌊x⌋ + 1)) dx needs.
 */
function arctanSeries(arg: Node, n: string, a: number, U?: Node): Node {
  const r = ratFromNode(arg, n);
  if (!r || r.num.length !== 1 || r.den.length !== 3)
    throw new SumError("Only arctan(k/(quadratic)) telescopes here.");
  const [k] = r.num;
  const [C, B, A] = r.den.map((c) => Q.divide(c, k));
  // 1/f = p n² + (p + 2q) n + (1 + q² + pq)/p for g(n) = pn + q.
  const p = A;
  const qq = Q.divide(Q.subtract(B, A), q(2));
  const want = Q.divide(
    Q.add(Q.ONE, Q.add(Q.multiply(qq, qq), Q.multiply(p, qq))),
    p
  );
  if (!Q.equals(want, C))
    throw new SumError("The arctangents do not telescope with a linear g.");
  const sign = Q.isNegative(p) ? -1 : 1;
  const g = Q.add(Q.multiply(p, q(a)), qq);
  const exact = Q.isZero(g)
    ? number(0)
    : Q.equals(g, Q.ONE)
      ? divide(PI, number(4))
      : Q.equals(g, q(-1))
        ? negative(divide(PI, number(4)))
        : call("arctan", qNode(g));
  if (U) {
    const top = add(multiply(qNode(p), add(U, number(1))), qNode(qq));
    return subtract(call("arctan", top), exact);
  }
  return subtract(multiply(number(sign), divide(PI, number(2))), exact);
}

/** Σ_{n≥a} C(2n, n)^{±1} zⁿ. */
function centralSeries(parts: Parts, term: Node, n: string, a: number): Node {
  const R = parts.rational;
  if (R.num.length !== 1 || R.den.length !== 1 || !Q.equals(R.num[0], R.den[0]))
    throw new SumError("Only C(2n, n)zⁿ alone is summed here.");
  const z = parts.z ?? number(1);
  let full: Node;
  if (parts.central === 1)
    full = divide(
      number(1),
      call("sqrt", subtract(number(1), multiply(number(4), z)))
    );
  else {
    const v = constantValue(fold(z));
    if (v === undefined || v <= 0 || v >= 4)
      throw new SumError("Σ zⁿ/C(2n, n) is summed here for 0 < z < 4.");
    const four = fold(subtract(number(4), z));
    const half = fold(divide(call("sqrt", z), number(2)));
    const h = constantValue(half);
    const arcsin =
      h === 0.5
        ? divide(PI, number(6))
        : h === 1
          ? divide(PI, number(2))
          : call("arcsin", half);
    full = add(
      divide(number(4), four),
      divide(
        multiply(multiply(number(4), call("sqrt", z)), arcsin),
        multiply(four, call("sqrt", four))
      )
    );
  }
  const before: Node[] = [];
  for (let j = 0; j < a; j++) before.push(termAt(term, n, j));
  const scaled = multiply(parts.coefficient, full);
  return before.length ? subtract(scaled, total(before)) : scaled;
}

// ---- finite sums -----------------------------------------------------------

/** Σ_{k=a}^{U} of a term with rational and geometric parts. */
function finiteSum(
  term: Node,
  k: string,
  a: number,
  U: Node
): Node | undefined {
  const parts = partsOf(term, k);
  if (
    parts === undefined ||
    parts.factorial !== undefined ||
    parts.trig !== undefined ||
    parts.central !== undefined
  )
    return undefined;
  const coef = parts.coefficient;
  const { z } = parts;
  const zv = z ? constantValue(z) : 1;
  const split = piecesOf(parts.rational);
  const { linear, quad } = readPieces(split);
  if (quad.length)
    throw new SumError(
      "A quadratic factor: harmonic-type sums are not closed."
    );
  const out: Node[] = [];
  if (z && zv !== 1) {
    if (linear.length)
      throw new SumError("A rational factor beside z^k is not summed here.");
    const Zs = id(Z_SYMBOL);
    const G = divide(
      subtract(power(Zs, number(a)), power(Zs, add(U, number(1)))),
      subtract(number(1), Zs)
    );
    split.whole.forEach((w, j) => {
      if (!Q.isZero(w)) out.push(multiply(qNode(w), thetaNode(G, Z_SYMBOL, j)));
    });
    return multiply(coef, replaceIdentifier(total(out), Z_SYMBOL, z));
  }
  // Faulhaber: the partial sums of the polynomial part, interpolated.
  if (split.whole.some((c) => !Q.isZero(c))) {
    const d = split.whole.length - 1;
    const xs: Q.Rational[] = [];
    const ys: Q.Rational[] = [];
    let s = Q.ZERO;
    xs.push(q(a - 1));
    ys.push(s);
    for (let j = a; j <= a + d; j++) {
      s = Q.add(s, evalPoly(split.whole, q(j)));
      xs.push(q(j));
      ys.push(s);
    }
    out.push(
      replaceIdentifier(
        ratToNode({ num: lagrange(xs, ys), den: [Q.ONE] }, U_SYMBOL),
        U_SYMBOL,
        U
      )
    );
  }
  // Telescoping classes: Σ c_i = 0 among roots that differ by whole numbers.
  const classes = new Map<string, LinearPiece[]>();
  for (const l of linear) {
    if (l.m !== 1)
      throw new SumError("Σ 1/k^m to N is a generalized harmonic number.");
    const key = Q.toLatex(Q.floorSplit(Q.negate(l.root)).frac);
    classes.set(key, [...(classes.get(key) ?? []), l]);
  }
  for (const group of classes.values()) {
    let s = Q.ZERO;
    for (const l of group) s = Q.add(s, l.c);
    if (!Q.isZero(s))
      throw new SumError(
        "Σ 1/k to N is a harmonic number: no elementary closed form."
      );
    // 1/(k − r): with s_i = a − r_i, Σ_k = ψ(U + 1 − r_i) − ψ(a − r_i).
    const base = group.reduce(
      (m, l) => (Q.compare(Q.negate(l.root), m) < 0 ? Q.negate(l.root) : m),
      Q.negate(group[0].root)
    );
    for (const l of group) {
      const offset = Q.subtract(Q.negate(l.root), base);
      for (let j = Q.ZERO; Q.compare(j, offset) < 0; j = Q.add(j, Q.ONE)) {
        const shift = Q.add(base, j);
        // c [1/(U + 1 + shift) − 1/(a + shift)]
        const at = Q.add(q(a), shift);
        if (Q.isZero(at)) throw new SumError("A term of the sum is undefined.");
        out.push(
          multiply(
            qNode(l.c),
            subtract(
              divide(number(1), add(U, qNode(Q.add(Q.ONE, shift)))),
              qNode(Q.divide(Q.ONE, at))
            )
          )
        );
      }
    }
  }
  return multiply(coef, total(out));
}

function lagrange(xs: Q.Rational[], ys: Q.Rational[]): QPoly {
  let out: QPoly = [];
  for (let i = 0; i < xs.length; i++) {
    let basis: QPoly = [Q.ONE];
    let denom = Q.ONE;
    for (let j = 0; j < xs.length; j++) {
      if (j === i) continue;
      basis = mulPoly(basis, [Q.negate(xs[j]), Q.ONE]);
      denom = Q.multiply(denom, Q.subtract(xs[i], xs[j]));
    }
    out = addPoly(out, scalePoly(basis, Q.divide(ys[i], denom)));
  }
  return out;
}

/**
 * S(N) = Σ_{k=a}^{N} t(k, N) as a product of factorials, from the ratio
 * S(N + 1)/S(N) fitted as a rational function. Fitted, so not proved.
 */
function fittedFiniteSum(
  term: Node,
  k: string,
  a: number,
  N: string
): Node | undefined {
  const S: number[] = [];
  for (let m = 0; m <= 40; m++) {
    let s = 0;
    for (let j = a; j <= m; j++) s += evaluate(term, { [k]: j, [N]: m });
    S.push(s);
  }
  if (S.some((s) => !Number.isFinite(s) || s === 0)) return undefined;
  const ratio = (m: number) => S[m + 1] / S[m];
  // ratio(m) = (α2 m² + α1 m + α0)/(m² + β1 m + β0), solved on five points.
  for (const deg of [0, 1, 2]) {
    const unknowns = 2 * deg + 1;
    const rows: number[][] = [];
    for (let m = 1; m <= unknowns; m++) {
      const r = ratio(m);
      // Σ α_i m^i − r Σ_{i<deg} β_i m^i = r m^deg
      const row: number[] = [];
      for (let i = 0; i <= deg; i++) row.push(m ** i);
      for (let i = 0; i < deg; i++) row.push(-r * m ** i);
      row.push(r * m ** deg);
      rows.push(row);
    }
    const sol = solveDense(rows);
    if (!sol) continue;
    const alpha = sol.slice(0, deg + 1).map(nearRational);
    const beta = [...sol.slice(deg + 1).map(nearRational), Q.ONE];
    if (alpha.some((x) => !x) || beta.some((x) => !x)) continue;
    const num = alpha as Q.Rational[];
    const den = beta as Q.Rational[];
    let ok = true;
    for (let m = 0; m < 39 && ok; m++) {
      const want =
        Q.toNumber(evalPoly(num, q(m))) / Q.toNumber(evalPoly(den, q(m)));
      ok = Math.abs(want - ratio(m)) <= 1e-9 * Math.max(1, Math.abs(ratio(m)));
    }
    if (!ok) continue;
    const top = rootsOf(num);
    const bottom = rootsOf(den);
    if (!top || !bottom) continue;
    // S(N) = S(0) K^N ∏ Γ(N + a_i)/Γ(a_i) / ∏ Γ(N + b_j)/Γ(b_j), with
    // roots −a_i of the top and −b_j of the bottom.
    let K = Q.divide(num[num.length - 1], den[den.length - 1]);
    const S0 = Q.fromNumber(Math.round(S[0] * 1e9) / 1e9);
    if (!S0) continue;
    const Nn = id(N);
    const factorial = (arg: Node): Node => ({ type: "Factorial", arg });
    let value: Node = qNode(S0);
    const gamma = (shift: Q.Rational, e: number) => {
      // Γ(N + s)/Γ(s) as (N + s − 1)!/(s − 1)!; at s = ½, by Legendre's
      // duplication, 4^N Γ(N + ½)/Γ(½) = (2N)!/N!.
      const ratio = Q.equals(shift, q(1, 2))
        ? divide(factorial(multiply(number(2), Nn)), factorial(Nn))
        : divide(
            factorial(add(Nn, qNode(Q.subtract(shift, Q.ONE)))),
            factorial(qNode(Q.subtract(shift, Q.ONE)))
          );
      if (Q.equals(shift, q(1, 2)))
        K = e > 0 ? Q.divide(K, q(4)) : Q.multiply(K, q(4));
      value = e > 0 ? multiply(value, ratio) : divide(value, ratio);
    };
    top.forEach((s) => gamma(s, 1));
    bottom.forEach((s) => gamma(s, -1));
    if (!Q.isOne(K)) value = multiply(value, power(qNode(K), Nn));
    return value;
  }
  return undefined;
}

/** −roots of a polynomial over Q, when they are all rational. */
function rootsOf(p: QPoly): Q.Rational[] | undefined {
  if (p.length <= 1) return [];
  const f = factorise(p);
  if (!f || f.field.key !== "Q" || f.factors.some((x) => x.kind !== "linear"))
    return undefined;
  const out: Q.Rational[] = [];
  for (const x of f.factors)
    if (x.kind === "linear")
      for (let i = 0; i < x.multiplicity; i++)
        out.push(Q.negate(x.root as Q.Rational));
  return out;
}

function nearRational(x: number): Q.Rational | undefined {
  for (let d = 1; d <= 64; d++) {
    const n = Math.round(x * d);
    if (Math.abs(n / d - x) < 1e-9 * Math.max(1, Math.abs(x))) return q(n, d);
  }
  return undefined;
}

function solveDense(rows: number[][]): number[] | undefined {
  const n = rows.length;
  const m = rows.map((r) => [...r]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++)
      if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return undefined;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let j = c; j <= n; j++) m[r][j] -= f * m[c][j];
    }
  }
  return m.map((r, i) => r[n] / r[i]);
}

// ---- checking ----------------------------------------------------------------

/** Σ_{n≥a} f(n) numerically: averaged partial sums, Richardson in 1/N. */
export function numericSeries(
  f: (n: number) => number,
  a: number
): { value: number; error: number } | undefined {
  const marks = [500, 1000, 2000, 4000, 8000, 16000, 32000, 64000];
  const averaged: number[] = [];
  let s = 0;
  let n = a;
  let tiny = 0;
  for (const mark of marks) {
    for (; n <= a + mark; n++) {
      const t = f(n);
      if (!Number.isFinite(t)) return undefined;
      s += t;
      // Forty terms in a row below rounding: done, before a factorial in
      // the term overflows.
      tiny = Math.abs(t) <= 1e-17 * Math.max(1, Math.abs(s)) ? tiny + 1 : 0;
      if (tiny >= 40 && n - a > 60) return { value: s, error: 0 };
    }
    averaged.push(s - f(a + mark) / 2);
    if (
      Math.abs(f(a + mark)) < 1e-18 * Math.max(1, Math.abs(s)) &&
      averaged.length >= 2
    )
      return { value: s, error: 0 };
  }
  let table = averaged;
  for (let level = 1; level <= 3; level++) {
    const factor = 2 ** level;
    table = table
      .slice(1)
      .map((x, i) => (factor * x - table[i]) / (factor - 1));
  }
  const last = table[table.length - 1];
  const prev = table[table.length - 2];
  // Richardson assumes a smooth tail; an oscillating one (sin n/n) it
  // amplifies, and then the plain partial sum is the better estimate.
  const raw = averaged[averaged.length - 1];
  // The widest swing over the last three marks: two marks can agree by luck.
  const rawError = Math.max(
    ...averaged.slice(-4, -1).map((x) => Math.abs(raw - x))
  );
  return Math.abs(last - prev) <= rawError
    ? { value: last, error: Math.abs(last - prev) }
    : { value: raw, error: rawError };
}

function checksOut(
  value: Node,
  term: Node,
  n: string,
  a: number,
  letters: string[]
): boolean {
  const samples = letters.length
    ? [0.3, -0.45, 0.6, -0.2, 0.1, -0.05, 0.15, 1.3, 2.2, 0.85]
    : [NaN];
  let agreed = 0;
  for (const x of samples) {
    const bind = letters.length ? { [letters[0]]: x } : {};
    const est = numericSeries((k) => evaluate(term, { ...bind, [n]: k }), a);
    if (!est || !Number.isFinite(est.value)) continue;
    const got = evaluate(value, bind);
    if (!Number.isFinite(got)) return false;
    const tol = Math.max(1e-7 * (1 + Math.abs(got)), 20 * est.error);
    if (tol > 1e-2 * (1 + Math.abs(got))) continue;
    if (Math.abs(got - est.value) > tol) return false;
    agreed++;
  }
  return agreed >= Math.min(2, samples.length);
}

// ---- tidying ---------------------------------------------------------------

/** The letters of a tree, without function names, π or e. */
function lettersOf(node: Node): string[] {
  const callees = new Set<string>();
  visit(node, (child) => {
    if (child.type === "FunctionCall") callees.add(child.callee.symbol);
  });
  return identifiersIn(node).filter(
    (x) => !callees.has(x) && x !== "pi" && x !== "e" && x !== "infty"
  );
}

/** X as ∏ p^{e_p}, exactly, for X built from whole numbers, ×, ÷, √, powers. */
function primeExponents(node: Node): Map<bigint, Q.Rational> | undefined {
  const r = rationalOf(node);
  if (r !== undefined) {
    if (r.n <= 0) return undefined;
    const out = new Map<bigint, Q.Rational>();
    const factor = (value: bigint, sign: 1n | -1n) => {
      let v = value;
      for (let p = 2n; p * p <= v; p++) {
        if (p > 100000n) return false;
        while (v % p === 0n) {
          out.set(p, Q.add(out.get(p) ?? Q.ZERO, q(sign)));
          v /= p;
        }
      }
      if (v > 1n) out.set(v, Q.add(out.get(v) ?? Q.ZERO, q(sign)));
      return true;
    };
    if (!factor(BigInt(r.n), 1n) || !factor(BigInt(r.d), -1n)) return undefined;
    return out;
  }
  const merge = (
    a: Map<bigint, Q.Rational>,
    b: Map<bigint, Q.Rational>,
    k: Q.Rational
  ) => {
    const out = new Map(a);
    for (const [p, e] of b)
      out.set(p, Q.add(out.get(p) ?? Q.ZERO, Q.multiply(k, e)));
    return out;
  };
  if (node.type === "BinaryOperator") {
    if (node.name === "Multiply" || node.name === "Divide") {
      const l = primeExponents(node.left);
      const r2 = primeExponents(node.right);
      if (!l || !r2) return undefined;
      return merge(l, r2, node.name === "Multiply" ? Q.ONE : q(-1));
    }
    if (node.name === "Exponent") {
      const k = rationalOf(node.right);
      const base = primeExponents(node.left);
      if (!k || !base) return undefined;
      return merge(new Map(), base, q(k.n, k.d));
    }
  }
  if (
    node.type === "FunctionCall" &&
    node.callee.symbol === "sqrt" &&
    node.args.length === 1
  ) {
    const inner = primeExponents(node.args[0]);
    return inner && merge(new Map(), inner, q(1, 2));
  }
  return undefined;
}

/** Every c·ln(X) of constant X gathered into one logarithm. */
function combineLogs(node: Node): Node {
  const exponents = new Map<bigint, Q.Rational>();
  const others: { value: Node; negated: boolean }[] = [];
  let logs = 0;
  for (const { term, negated } of topLevelTerms(node)) {
    const { coefficient, rest } = splitRationalCoefficient(term);
    const inside =
      rest.type === "FunctionCall" &&
      rest.callee.symbol === "ln" &&
      rest.args.length === 1
        ? primeExponents(rest.args[0])
        : undefined;
    if (!inside) {
      others.push({ value: term, negated });
      continue;
    }
    logs++;
    const c = Q.multiply(q(coefficient.n, coefficient.d), q(negated ? -1 : 1));
    for (const [p, e] of inside)
      exponents.set(p, Q.add(exponents.get(p) ?? Q.ZERO, Q.multiply(c, e)));
  }
  if (logs === 0) return node;
  let lcm = 1n;
  for (const e of exponents.values()) {
    const g = gcdBig(lcm, e.d);
    lcm = (lcm / g) * e.d;
  }
  let inner = Q.ONE;
  for (const [p, e] of exponents) {
    const k = Q.multiply(e, q(lcm));
    inner = Q.multiply(inner, Q.pow(q(p), k.n));
  }
  if (!Q.isOne(inner)) {
    const below = Q.compare(inner, Q.ONE) < 0;
    let log: Node = call("ln", qNode(below ? Q.divide(Q.ONE, inner) : inner));
    if (lcm !== 1n) log = divide(log, number(Number(lcm)));
    others.push({ value: log, negated: below });
  }
  return rebuildSum(others);
}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x;
}

/** A constant answer, multiplied out, gathered, its logarithms as one. */
function tidy(node: Node): Node {
  const folded = fold(node);
  const gathered = fold(collectLikeTerms(folded));
  const candidates = [gathered, fold(combineLogs(gathered))];
  if (!lettersOf(folded).length)
    candidates.push(
      fold(combineLogs(fold(collectLikeTerms(fold(expand(folded).node)))))
    );
  // The shortest that is still the same number at a few points.
  const letters = lettersOf(folded);
  const same = (x: Node) =>
    [0.37, 0.61, -0.23].every((v) => {
      const bind = letters.length ? { [letters[0]]: v } : {};
      const a = evaluate(folded, bind);
      const b = evaluate(x, bind);
      return (
        (!Number.isFinite(a) && !Number.isFinite(b)) ||
        Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a))
      );
    });
  let best = folded;
  for (const c of candidates)
    if (nodeCount(c) <= nodeCount(best) && same(c)) best = c;
  return best;
}

/** The term at a whole n, with nCr and factorials of numbers worked out. */
function termAt(term: Node, n: string, j: number): Node {
  const work = (node: Node): Node => {
    const inner = mapChildNodes(node, work);
    if (
      (inner.type === "Factorial" ||
        (inner.type === "FunctionCall" && inner.callee.symbol === "nCr")) &&
      !lettersOf(inner).length
    ) {
      const v = evaluate(inner, {});
      if (Number.isSafeInteger(v)) return number(v);
    }
    return inner;
  };
  return fold(work(replaceIdentifier(term, n, number(j))));
}

// ---- entry point -----------------------------------------------------------

/**
 * Σ_{n=a}^{upper} term. `upper` is "infinity" for a series. Throws SumError
 * with the reason when no method applies or the check fails.
 */
export function sumInClosedForm(
  term: Node,
  n: string,
  a: number,
  upper: Node | "infinity"
): SumAnswer {
  const uses = new Set<string>();
  const letters = lettersOf(term).filter((x) => x !== n);
  if (letters.length > 1)
    throw new SumError("More than one letter besides the index.");
  if (upper !== "infinity") return finite(term, n, a, upper, letters);
  let value: Node | undefined;
  let method = "";
  // ln R(n) and arctan(f(n)), times a constant.
  const head = stripConstant(term, n);
  if (head.inner.type === "FunctionCall" && head.inner.args.length === 1) {
    const name = head.inner.callee.symbol;
    const [arg] = head.inner.args;
    if (name === "ln") {
      value = multiply(head.factor, logSeries(arg, n, a));
      method = "the logarithm of an infinite product, Γ values";
    } else if (name === "arctan") {
      value = multiply(head.factor, arctanSeries(arg, n, a));
      method = "telescoping arctangents";
    }
  }
  if (!value) {
    const parts = partsOf(term, n);
    if (!parts) throw new SumError("This term's shape has no method here.");
    const zv = parts.z && constantValue(parts.z);
    if (parts.central) {
      value = centralSeries(parts, term, n, a);
      method = "the binomial series";
    } else if (parts.trig) {
      value = fourierSeries(term, n, parts, a);
      method = "a geometric series in e^{iθ} (Fourier)";
    } else if (parts.factorial2) {
      value = besselSeries(parts, a);
      method = "the ₀F₁ series of the Bessel functions";
    } else if (parts.factorial) {
      value = multiply(
        parts.coefficient,
        exponentialSeries(
          divideOut(term, parts.coefficient),
          n,
          parts.rational,
          parts.z,
          parts.factorial.k,
          parts.factorial.s,
          a
        )
      );
      method = "multisection of the exponential series";
    } else if (!parts.z || zv === 1) {
      value = multiply(
        parts.coefficient,
        rationalSeries(parts.rational, a, uses)
      );
      method = "partial fractions, digamma at rational points";
    } else if (zv === -1) {
      value = multiply(
        parts.coefficient,
        alternatingSeries(parts.rational, a, uses)
      );
      method = "pairing the alternating terms, then partial fractions";
    } else {
      if (zv !== undefined && Math.abs(zv) > 1)
        throw new SumError("|z| > 1: the series diverges.");
      value = multiply(
        parts.coefficient,
        geometricSeries(parts.rational, parts.z, a, uses)
      );
      method = "θ = z d/dz on the geometric series, and polylogarithms";
    }
  }
  value = tidy(value);
  if (!checksOut(value, term, n, a, letters))
    throw new SumError("The closed form did not match the partial sums.");
  // Every special function in the answer, so the row installs its definition.
  visit(value, (node) => {
    if (node.type === "FunctionCall" && specialFunction(node.callee.symbol))
      uses.add(node.callee.symbol);
  });
  return { value, method, uses: [...uses], proved: true };
}

function divideOut(term: Node, c: Node): Node {
  return constantValue(c) === 1 ? term : fold(divide(term, c));
}

function stripConstant(term: Node, n: string): { factor: Node; inner: Node } {
  if (term.type === "Negative") {
    const r = stripConstant(term.arg, n);
    return { factor: negative(r.factor), inner: r.inner };
  }
  if (term.type === "BinaryOperator" && term.name === "Multiply") {
    if (!dependsOn(term.left, n))
      return { factor: term.left, inner: term.right };
    if (!dependsOn(term.right, n))
      return { factor: term.right, inner: term.left };
  }
  if (
    term.type === "BinaryOperator" &&
    term.name === "Divide" &&
    !dependsOn(term.right, n)
  )
    return { factor: divide(number(1), term.right), inner: term.left };
  return { factor: number(1), inner: term };
}

function finite(
  term: Node,
  k: string,
  a: number,
  upper: Node,
  letters: string[]
): SumAnswer {
  const upperLetters = lettersOf(upper);
  const dependsOnUpper = upperLetters.some((u) => dependsOn(term, u));
  let value: Node | undefined;
  let proved = true;
  let method = "";
  if (!dependsOnUpper) {
    try {
      value = finiteSum(term, k, a, upper);
      method = "Faulhaber, telescoping, or θ on a finite geometric sum";
    } catch (error) {
      if (!(error instanceof SumError)) throw error;
    }
    const head = stripConstant(term, k);
    if (
      !value &&
      head.inner.type === "FunctionCall" &&
      head.inner.callee.symbol === "arctan" &&
      head.inner.args.length === 1
    ) {
      try {
        value = multiply(
          head.factor,
          arctanSeries(head.inner.args[0], k, a, upper)
        );
        method = "telescoping arctangents";
      } catch (error) {
        if (!(error instanceof SumError)) throw error;
      }
    }
  }
  if (!value && upperLetters.length === 1 && upper.type === "Identifier") {
    value = fittedFiniteSum(term, k, a, upper.symbol);
    proved = false;
    method = "fitted: S(N+1)/S(N) is rational, so S is a product of factorials";
  }
  if (!value) throw new SumError("No closed form for this finite sum.");
  value = tidy(value);
  // Checked against the sum itself at N = a … a + 30, letters at samples.
  const others = letters.filter((x) => !upperLetters.includes(x));
  for (const x of others.length ? [0.37, 1.9, -0.6] : [NaN]) {
    for (let N = a; N <= a + 30; N++) {
      const bind: Record<string, number> = others.length
        ? { [others[0]]: x }
        : {};
      for (const u of upperLetters) bind[u] = N;
      const upperValue = evaluate(upper, bind);
      let s = 0;
      for (let j = a; j <= upperValue; j++)
        s += evaluate(term, { ...bind, [k]: j });
      const got = evaluate(value, bind);
      if (!Number.isFinite(s)) continue;
      if (!(Math.abs(got - s) <= 1e-8 * Math.max(1, Math.abs(s))))
        throw new SumError("The closed form did not match the partial sums.");
    }
  }
  return { value, method, uses: [], proved };
}

export const forTesting = { partsOf, digammaPlusGamma, bernoulli };
