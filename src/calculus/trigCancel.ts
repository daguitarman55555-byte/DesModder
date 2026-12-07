/**
 * A trigonometric quotient that divides exactly, divided before anything
 * cleverer is tried.
 *
 * `cos 2x/(sin x + cos x)` is `cos x − sin x`, because
 * `cos 2x = cos²x − sin²x = (cos x − sin x)(cos x + sin x)`. Without this the
 * integrator reached it by the tangent half-angle substitution and answered
 * `2/(tan²(x/2)+1) + 2tan(x/2)/(tan²(x/2)+1)`: right, checked, and a page
 * long for what is `sin x + cos x` (UPGRADE_ROADMAP, integrals still refused).
 *
 * Numerator and denominator are read as polynomials in s = sin u and
 * c = cos u for one angle u, with sin 2u = 2sc and cos 2u = c² − s², and the
 * denominator is divided into the numerator exactly, with no use of
 * s² + c² = 1. A remainder means it does not divide, and nothing is done.
 */
import {
  add,
  call,
  constantValue,
  divide,
  fold,
  mapChildNodes,
  multiply,
  nodeCount,
  number,
  power,
  quotientFactors,
  rationalNode,
  rationalOf,
  sameTree,
  visit,
  type Node,
} from "../symbolic";
import * as Q from "./rational";

/**
 * Coefficients keyed by `${power of c},${power of s}`, as exact rationals.
 * They were doubles with a 1e-12 tolerance, so (cos 2x + 10⁻¹³)/(cos x +
 * sin x) "divided" to cos x − sin x and dropped a term that is unbounded
 * near the denominator's zeros (2026-11-24 review). Now a remainder is
 * zero exactly or the quotient is refused, and a constant that is not an
 * exact rational refuses the whole reading.
 */
type Poly = Map<string, Q.Rational>;

/**
 * csc, sec, cot and tan of u written with sin u and cos u. A whole-number
 * power of one is taken through the bar, (1/sin u)² = 1/sin²u, so the
 * factors read as a quotient.
 */
function asSinCos(node: Node): Node {
  const inner = mapChildNodes(node, asSinCos);
  if (
    inner.type === "BinaryOperator" &&
    inner.name === "Exponent" &&
    inner.left.type === "BinaryOperator" &&
    inner.left.name === "Divide" &&
    Number.isInteger(constantValue(inner.right))
  )
    return divide(
      power(inner.left.left, inner.right),
      power(inner.left.right, inner.right)
    );
  if (inner.type !== "FunctionCall" || inner.args.length !== 1) return inner;
  const [u] = inner.args;
  const sin = call("sin", u);
  const cos = call("cos", u);
  switch (inner.callee.symbol) {
    case "csc":
      return divide(number(1), sin);
    case "sec":
      return divide(number(1), cos);
    case "cot":
      return divide(cos, sin);
    case "tan":
      return divide(sin, cos);
    default:
      return inner;
  }
}

const key = (c: number, s: number) => `${c},${s}`;
const parse = (k: string) => k.split(",").map(Number) as [number, number];

function plus(a: Poly, b: Poly, sign: 1 | -1 = 1): Poly {
  const out = new Map(a);
  for (const [k, v] of b) {
    const next = Q.add(out.get(k) ?? Q.ZERO, sign === 1 ? v : Q.negate(v));
    if (Q.isZero(next)) out.delete(k);
    else out.set(k, next);
  }
  return out;
}

function times(a: Poly, b: Poly): Poly {
  let out: Poly = new Map();
  for (const [ka, va] of a)
    for (const [kb, vb] of b) {
      const [ca, sa] = parse(ka);
      const [cb, sb] = parse(kb);
      out = plus(out, new Map([[key(ca + cb, sa + sb), Q.multiply(va, vb)]]));
    }
  return out;
}

const constantPoly = (v: Q.Rational): Poly =>
  Q.isZero(v) ? new Map() : new Map([[key(0, 0), v]]);

/** Highest power of c first, then of s. */
function leading(p: Poly): [number, number, Q.Rational] | undefined {
  let best: [number, number, Q.Rational] | undefined;
  for (const [k, v] of p) {
    const [c, s] = parse(k);
    if (best === undefined || c > best[0] || (c === best[0] && s > best[1]))
      best = [c, s, v];
  }
  return best;
}

function divideExactly(n: Poly, d: Poly): Poly | undefined {
  const lead = leading(d);
  if (lead === undefined) return undefined;
  let rest = n;
  let quotient: Poly = new Map();
  for (let guard = 0; guard < 64 && rest.size > 0; guard++) {
    const top = leading(rest)!;
    const c = top[0] - lead[0];
    const s = top[1] - lead[1];
    if (c < 0 || s < 0) return undefined;
    const term: Poly = new Map([[key(c, s), Q.divide(top[2], lead[2])]]);
    quotient = plus(quotient, term);
    rest = plus(rest, times(term, d), -1);
  }
  if (rest.size !== 0) return undefined;
  // And the check the review asked for, done exactly: quotient × divisor
  // is the numerator, term for term.
  const back = plus(times(quotient, d), n, -1);
  return back.size === 0 ? quotient : undefined;
}

/** A constant as an exact rational: 2, 1/2, 0.25; undefined for 10⁻¹³. */
function exactConstant(node: Node): Q.Rational | undefined {
  const r = rationalOf(node);
  if (r !== undefined) return Q.rational(BigInt(r.n), BigInt(r.d));
  const v = constantValue(node);
  return v === undefined ? undefined : Q.fromNumber(v);
}

/** The node as a polynomial in sin u and cos u, or undefined. */
function toPoly(node: Node, u: Node): Poly | undefined {
  if (constantValue(node) !== undefined || rationalOf(node) !== undefined) {
    const q = exactConstant(node);
    return q === undefined ? undefined : constantPoly(q);
  }
  switch (node.type) {
    case "Negative": {
      const inner = toPoly(node.arg, u);
      return inner && plus(new Map(), inner, -1);
    }
    case "FunctionCall": {
      if (node.args.length !== 1) return undefined;
      const name = node.callee.symbol;
      if (name !== "sin" && name !== "cos") return undefined;
      const [arg] = node.args;
      const s: Poly = new Map([[key(0, 1), Q.ONE]]);
      const c: Poly = new Map([[key(1, 0), Q.ONE]]);
      if (sameTree(fold(arg), u)) return name === "sin" ? s : c;
      if (sameTree(fold(arg), fold(multiply(number(2), u))))
        return name === "sin"
          ? times(constantPoly(Q.rational(2n)), times(s, c))
          : plus(times(c, c), times(s, s), -1);
      return undefined;
    }
    case "BinaryOperator": {
      if (node.name === "Exponent") {
        const n = constantValue(node.right);
        if (n === undefined || !Number.isInteger(n) || n < 0 || n > 8)
          return undefined;
        const base = toPoly(node.left, u);
        if (base === undefined) return undefined;
        let out = constantPoly(Q.ONE);
        for (let i = 0; i < n; i++) out = times(out, base);
        return out;
      }
      if (node.name === "Divide") {
        // Only by an exact constant: anything else is not a polynomial.
        const k = exactConstant(node.right);
        const left = toPoly(node.left, u);
        if (k === undefined || Q.isZero(k) || left === undefined)
          return undefined;
        return times(left, constantPoly(Q.divide(Q.ONE, k)));
      }
      const left = toPoly(node.left, u);
      const right = toPoly(node.right, u);
      if (left === undefined || right === undefined) return undefined;
      if (node.name === "Add") return plus(left, right);
      if (node.name === "Subtract") return plus(left, right, -1);
      if (node.name === "Multiply" || node.name === "CrossMultiply")
        return times(left, right);
      return undefined;
    }
    default:
      return undefined;
  }
}

function coefficientNode(q: Q.Rational): Node | undefined {
  const n = Number(q.n);
  const d = Number(q.d);
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) return undefined;
  return rationalNode({ n, d });
}

function fromPoly(p: Poly, u: Node): Node | undefined {
  let out: Node = number(0);
  for (const [k, v] of p) {
    const [c, s] = parse(k);
    const coefficient = coefficientNode(v);
    if (coefficient === undefined) return undefined;
    let term: Node = coefficient;
    if (c > 0)
      term = multiply(
        term,
        c === 1 ? call("cos", u) : power(call("cos", u), number(c))
      );
    if (s > 0)
      term = multiply(
        term,
        s === 1 ? call("sin", u) : power(call("sin", u), number(s))
      );
    out = add(out, term);
  }
  return fold(out);
}

/** The quotient divided out, or undefined if it does not divide exactly. */
export function cancelTrigQuotient(node: Node): Node | undefined {
  const factors: { node: Node; inNumerator: boolean }[] = [];
  // csc, sec, cot and tan as the quotients of sines and cosines they are,
  // so sin²x csc²x is seen to be sin²x/sin²x = 1. Without it the half-angle
  // substitution answered 2arctan(tan(x/2)) for ∫sin²x csc²x dx, which is x
  // only between the jumps (a dailyintegral problem, 2026-12-07). When
  // folding the rewrite alone already makes it shorter, that is the answer.
  const folded = fold(node);
  const rewritten = fold(asSinCos(node));
  if (nodeCount(rewritten) < nodeCount(folded)) return rewritten;
  quotientFactors(rewritten, true, factors);
  const below = factors.filter((f) => !f.inNumerator);
  if (below.length === 0) return undefined;
  // Every sine and cosine argument is a candidate for the base angle.
  const angles: Node[] = [];
  visit(node, (child) => {
    if (
      child.type === "FunctionCall" &&
      (child.callee.symbol === "sin" || child.callee.symbol === "cos") &&
      child.args.length === 1 &&
      !angles.some((a) => sameTree(a, fold(child.args[0])))
    )
      angles.push(fold(child.args[0]));
  });
  const product = (list: typeof factors) =>
    list.reduce<Node>((a, f) => multiply(a, f.node), number(1));
  for (const u of angles) {
    const n = toPoly(product(factors.filter((f) => f.inNumerator)), u);
    const d = toPoly(product(below), u);
    if (n === undefined || d === undefined) continue;
    // A constant denominator is not a quotient worth dividing.
    if (d.size === 1 && d.has(key(0, 0))) return undefined;
    const q = divideExactly(n, d);
    if (q !== undefined) return fromPoly(q, u);
  }
  return undefined;
}
