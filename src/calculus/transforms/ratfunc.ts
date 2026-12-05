/**
 * Rational functions with exact rational coefficients, for the transforms.
 *
 * Every transform of an exponential-polynomial signal is a rational function
 * (times delay factors), and every inverse starts from one. Written as trees
 * they come out of the table formulas as sums of fractions, `1/(s+1) −
 * 1/(s+2)`; as coefficient lists they add, cancel and print in one normal form,
 * `1/((s+1)(s+2))`. The arithmetic is over the rationals with BigInt, never
 * floating point, so a cancellation is a cancellation and not a 1e-17.
 */
import * as Q from "../rational";
import { RATIONALS as F, rationalNode } from "../field";
import {
  degreeOf,
  factorise,
  polyDivide,
  polyGcd,
  polyMultiply,
  trim,
} from "../partialFractions";
import {
  add,
  divide,
  evaluate,
  id,
  multiply,
  negative,
  number,
  power,
  subtract,
  type Node,
} from "../../symbolic";

export type QPoly = Q.Rational[];
export interface RatFunc {
  num: QPoly;
  den: QPoly;
}

const ZERO_POLY: QPoly = [];
export const constPoly = (q: Q.Rational): QPoly => trim(F, [q]);

export function addPoly(a: QPoly, b: QPoly): QPoly {
  const out: QPoly = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    out.push(Q.add(a[i] ?? Q.ZERO, b[i] ?? Q.ZERO));
  return trim(F, out);
}
export const scalePoly = (p: QPoly, q: Q.Rational): QPoly =>
  trim(
    F,
    p.map((c) => Q.multiply(c, q))
  );
export const mulPoly = (a: QPoly, b: QPoly): QPoly =>
  a.length === 0 || b.length === 0 ? ZERO_POLY : trim(F, polyMultiply(F, a, b));

/** p(−x): the odd coefficients change sign. */
export const reflectPoly = (p: QPoly): QPoly =>
  p.map((c, k) => (k % 2 ? Q.negate(c) : c));

export function reduce(r: RatFunc): RatFunc | undefined {
  const num = trim(F, r.num);
  const den = trim(F, r.den);
  if (den.length === 0) return undefined;
  if (num.length === 0) return { num: [], den: [Q.ONE] };
  const g = polyGcd(F, num, den);
  if (degreeOf(F, g) <= 0) return { num, den };
  return {
    num: trim(F, polyDivide(F, num, g).quotient),
    den: trim(F, polyDivide(F, den, g).quotient),
  };
}

export const ratAdd = (a: RatFunc, b: RatFunc) =>
  reduce({
    num: addPoly(mulPoly(a.num, b.den), mulPoly(b.num, a.den)),
    den: mulPoly(a.den, b.den),
  });
export const ratMul = (a: RatFunc, b: RatFunc) =>
  reduce({ num: mulPoly(a.num, b.num), den: mulPoly(a.den, b.den) });
export const ratNeg = (a: RatFunc): RatFunc => ({
  num: scalePoly(a.num, Q.rational(-1n)),
  den: a.den,
});
export const ratDiv = (a: RatFunc, b: RatFunc) =>
  b.num.length === 0
    ? undefined
    : reduce({ num: mulPoly(a.num, b.den), den: mulPoly(a.den, b.num) });

export const isZeroRat = (r: RatFunc) => r.num.length === 0;

/**
 * The node as a rational function of `variable`, exactly, or undefined when it
 * is not one with rational coefficients (a π, a letter, a root).
 */
export function ratFromNode(node: Node, variable: string): RatFunc | undefined {
  switch (node.type) {
    case "Constant": {
      const q = Q.fromNumber(node.value);
      return q && { num: constPoly(q), den: [Q.ONE] };
    }
    case "Identifier":
      return node.symbol === variable
        ? { num: [Q.ZERO, Q.ONE], den: [Q.ONE] }
        : undefined;
    case "Negative": {
      const inner = ratFromNode(node.arg, variable);
      return inner && ratNeg(inner);
    }
    case "BinaryOperator": {
      const l = ratFromNode(node.left, variable);
      if (l === undefined) return undefined;
      if (node.name === "Exponent") {
        const n = node.right.type === "Constant" ? node.right.value : NaN;
        if (!Number.isInteger(n) || Math.abs(n) > 24) return undefined;
        let out: RatFunc | undefined = { num: [Q.ONE], den: [Q.ONE] };
        for (let i = 0; i < Math.abs(n) && out; i++) out = ratMul(out, l);
        return out && n < 0 ? ratDiv({ num: [Q.ONE], den: [Q.ONE] }, out) : out;
      }
      const r = ratFromNode(node.right, variable);
      if (r === undefined) return undefined;
      switch (node.name) {
        case "Add":
          return ratAdd(l, r);
        case "Subtract":
          return ratAdd(l, ratNeg(r));
        case "Multiply":
        case "CrossMultiply":
          return ratMul(l, r);
        case "Divide":
          return ratDiv(l, r);
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

/** A polynomial written highest power first, signs as signs. */
export function polyNode(p: QPoly, variable: string): Node {
  const terms: { node: Node; negative: boolean }[] = [];
  for (let k = p.length - 1; k >= 0; k--) {
    const c = p[k];
    if (Q.isZero(c)) continue;
    const magnitude = Q.isNegative(c) ? Q.negate(c) : c;
    const x =
      k === 0
        ? undefined
        : k === 1
          ? id(variable)
          : power(id(variable), number(k));
    const node =
      x === undefined
        ? rationalNode(magnitude)
        : Q.isOne(magnitude)
          ? x
          : multiply(rationalNode(magnitude), x);
    terms.push({ node, negative: Q.isNegative(c) });
  }
  if (terms.length === 0) return number(0);
  let out = terms[0].negative ? negative(terms[0].node) : terms[0].node;
  for (const t of terms.slice(1))
    out = t.negative ? subtract(out, t.node) : add(out, t.node);
  return out;
}

const lcm = (a: bigint, b: bigint) => (a / gcd(a, b)) * b;
function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}

/** The polynomial scaled to integer coefficients with no common factor. */
function primitive(p: QPoly): { poly: QPoly; scale: Q.Rational } {
  let L = 1n;
  for (const c of p) L = lcm(L, c.d);
  let G = 0n;
  for (const c of p) G = gcd(G, (c.n * L) / c.d);
  if (G === 0n) return { poly: p, scale: Q.ONE };
  const scale = Q.rational(G, L);
  return { poly: p.map((c) => Q.divide(c, scale)), scale };
}

/**
 * The denominator as a product of its factors, where they are all integral:
 * `(s+1)^2(s^2+4)` rather than `s^4+2s^3+5s^2+8s+4`. Otherwise expanded.
 */
function denominatorNode(den: QPoly, variable: string): Node {
  const factored = factorise(den);
  if (factored === undefined || factored.field.key !== "Q")
    return polyNode(den, variable);
  const parts: Node[] = [];
  // s first, then (s − 2) before (s + 2), quadratics last, as a table does.
  const order = (f: (typeof factored.factors)[number]) =>
    f.kind === "linear" ? -Q.toNumber(f.root as Q.Rational) : Infinity;
  const sorted = [...factored.factors].sort((x, y) => {
    const [a, b] = [order(x), order(y)];
    if (a === 0 || b === 0) return a === 0 ? (b === 0 ? 0 : -1) : 1;
    return a - b;
  });
  for (const f of sorted) {
    let base: QPoly;
    if (f.kind === "linear") {
      const r = f.root as Q.Rational;
      if (!Q.isInteger(r)) return polyNode(den, variable);
      base = [Q.negate(r), Q.ONE];
    } else {
      const b = f.b as Q.Rational;
      const c = f.c as Q.Rational;
      if (!Q.isInteger(b) || !Q.isInteger(c)) return polyNode(den, variable);
      base = [c, b, Q.ONE];
    }
    const node = polyNode(base, variable);
    parts.push(
      f.multiplicity === 1 ? node : power(node, number(f.multiplicity))
    );
  }
  if (parts.length === 1 && parts[0].type !== "BinaryOperator") return parts[0];
  return parts.reduce((a, b) => multiply(a, b));
}

/**
 * The rational function as it would be written: an integral numerator over an
 * integral, factored denominator, with any fraction left in front.
 */
export function ratToNode(r: RatFunc, variable: string): Node {
  const reduced = reduce(r) ?? r;
  if (reduced.num.length === 0) return number(0);
  // The denominator made integral and primitive with a positive lead; the
  // numerator carries the scale.
  const d = primitive(reduced.den);
  let lead = d.poly[d.poly.length - 1];
  let den = d.poly;
  let num = reduced.num.map((c) => Q.divide(c, d.scale));
  if (Q.isNegative(lead)) {
    den = den.map(Q.negate);
    num = num.map(Q.negate);
    lead = Q.negate(lead);
  }
  const n = primitive(num);
  let front = n.scale;
  let top = n.poly;
  // A numerator whose leading coefficient is negative is written with the
  // sign in front.
  if (Q.isNegative(top[top.length - 1])) {
    top = top.map(Q.negate);
    front = Q.negate(front);
  }
  const topNode = polyNode(top, variable);
  const body =
    degreeOf(F, den) === 0
      ? Q.isOne(den[0])
        ? topNode
        : divide(topNode, rationalNode(den[0]))
      : divide(topNode, denominatorNode(den, variable));
  if (Q.isOne(front)) return body;
  if (Q.equals(front, Q.rational(-1n))) return negative(body);
  // A whole number in front multiplies the numerator; a fraction stays
  // outside it.
  if (
    Q.isInteger(front) &&
    body.type === "BinaryOperator" &&
    body.name === "Divide"
  )
    return divide(
      polyNode(scalePoly(top, front), variable),
      (body as { right: Node }).right
    );
  return multiply(rationalNode(front), body);
}

export function evalRat(r: RatFunc, x: number): number {
  const ev = (p: QPoly) =>
    p.reduceRight((acc, c) => acc * x + Q.toNumber(c), 0);
  return ev(r.num) / ev(r.den);
}

/** The value of a constant node, π and e included, or undefined. */
export function numericValue(node: Node): number | undefined {
  const v = evaluate(node, {});
  return Number.isFinite(v) ? v : undefined;
}
