/**
 * Sums and products up to a variable end, in closed form, for limits.
 *
 * A sum `Σ_{k=a}^{N} f(k)` whose end runs to infinity is a function of `N`,
 * and the limit needs that function. For the two classes every course meets
 * the function is known exactly, constant included:
 *
 * - `f` rational in `k`. The polynomial part sums by Faulhaber's formula
 *   (Bernoulli numbers). Each partial fraction `A/(k − r)ᵐ` sums to digamma
 *   or Hurwitz zeta values:
 *
 *       Σ_{k=a}^{N} 1/(k − r)   = ψ(N − r + 1) − ψ(a − r),
 *       Σ_{k=a}^{N} 1/(k − r)ᵐ  = ζ(m, a − r) − ζ(m, N − r + 1),   m ≥ 2,
 *
 *   so `H_N = ψ(N + 1) + γ` with γ itself, not 0.5772….
 * - `f = ln R(k)`, `R` rational: `Σ ln(k − r) = ln Γ(N − r + 1) − ln Γ(a − r)`,
 *   and a product is the exponential of the sum of its logarithms.
 *
 * The expansion (multiseries.ts) then knows ψ, ζ(m, ·) and ln Γ at infinity
 * to any order: Stirling, the digamma series, Euler–Maclaurin for ζ(m, ·).
 */
import {
  add,
  call,
  dependsOn,
  divide,
  evaluate,
  fold,
  functionCall,
  id,
  multiply,
  number,
  power,
  subtract,
  type Node,
} from "../symbolic";
import * as Q from "./rational";
import { factorise, partialFractionPieces } from "./partialFractions";
import { coefficientsIn } from "./integrate";

const q = (n: number | bigint, d: number | bigint = 1) =>
  Q.rational(BigInt(n), BigInt(d));
const qNode = (r: Q.Rational): Node =>
  r.d === 1n
    ? number(Number(r.n))
    : divide(number(Number(r.n)), number(Number(r.d)));
const total = (nodes: Node[]): Node =>
  nodes.length ? nodes.reduce((x, y) => add(x, y)) : number(0);

/** Bernoulli numbers with B₁ = +½, the convention Faulhaber's formula uses. */
function bernoulliPlus(m: number): Q.Rational[] {
  const B: Q.Rational[] = [Q.ONE];
  for (let k = 1; k <= m; k++) {
    let s = Q.ZERO;
    let binom = Q.ONE;
    for (let j = 0; j < k; j++) {
      s = Q.add(s, Q.multiply(binom, B[j]));
      binom = Q.divide(Q.multiply(binom, q(k + 1 - j)), q(j + 1));
    }
    B.push(Q.negate(Q.divide(s, q(k + 1))));
  }
  if (m >= 1) B[1] = q(1, 2);
  return B;
}

/** `Σ_{k=1}^{M} kᵖ` as a polynomial node in M. */
function faulhaber(p: number, M: Node): Node {
  const B = bernoulliPlus(p);
  const out: Node[] = [];
  let binom = Q.ONE; // C(p+1, j)
  for (let j = 0; j <= p; j++) {
    const c = Q.divide(Q.multiply(binom, B[j]), q(p + 1));
    if (!Q.isZero(c)) out.push(multiply(qNode(c), power(M, number(p + 1 - j))));
    binom = Q.divide(Q.multiply(binom, q(p + 1 - j)), q(j + 1));
  }
  return total(out);
}

/** `Σ_{k=a}^{N} P(k)` for a polynomial with rational coefficients. */
function polynomialSum(P: Q.Rational[], a: number, N: Node): Node {
  const out: Node[] = [];
  P.forEach((c, p) => {
    if (Q.isZero(c)) return;
    let lower = Q.ZERO; // Σ_{k=1}^{a−1} kᵖ
    for (let k = 1; k < a; k++) lower = Q.add(lower, Q.pow(q(k), BigInt(p)));
    // Σ_{k=a}^{N}: from 1 minus the start, and k = 0 counts only for p = 0.
    const head =
      p === 0 ? multiply(qNode(c), add(N, qNode(q(1 - a)))) : undefined;
    if (head) out.push(head);
    else
      out.push(
        multiply(
          qNode(c),
          subtract(faulhaber(p, N), qNode(a >= 1 ? lower : Q.ZERO))
        )
      );
    if (p > 0 && a <= 0) {
      // Terms k = a … 0 were left out by starting Faulhaber at 1.
      let extra = Q.ZERO;
      for (let k = a; k <= 0; k++) extra = Q.add(extra, Q.pow(q(k), BigInt(p)));
      out.push(qNode(Q.multiply(c, extra)));
    }
  });
  return total(out);
}

type QPoly = Q.Rational[];

const polyAdd = (p: QPoly, r: QPoly): QPoly =>
  Array.from({ length: Math.max(p.length, r.length) }, (_, i) =>
    Q.add(p[i] ?? Q.ZERO, r[i] ?? Q.ZERO)
  );
function polyMul(p: QPoly, r: QPoly): QPoly {
  const out: QPoly = Array.from(
    { length: p.length + r.length - 1 },
    () => Q.ZERO
  );
  p.forEach((x, i) =>
    r.forEach((y, j) => {
      out[i + j] = Q.add(out[i + j], Q.multiply(x, y));
    })
  );
  return out;
}
const polyNeg = (p: QPoly) => p.map(Q.negate);

/**
 * A rational function of k with rational coefficients as numerator and
 * denominator polynomials: 1 + 1/k is (k + 1)/k. Undefined for anything
 * else, a letter besides k included.
 */
function fractionOf(node: Node, k: string): [QPoly, QPoly] | undefined {
  if (!dependsOn(node, k)) {
    const value = evaluate(node, {});
    const r = Number.isFinite(value) ? Q.fromNumber(value) : undefined;
    return r && [[r], [Q.ONE]];
  }
  switch (node.type) {
    case "Identifier":
      return [[Q.ZERO, Q.ONE], [Q.ONE]];
    case "Negative": {
      const inner = fractionOf(node.arg, k);
      return inner && [polyNeg(inner[0]), inner[1]];
    }
    case "BinaryOperator": {
      const l = fractionOf(node.left, k);
      if (!l) return undefined;
      if (node.name === "Exponent") {
        const e = evaluate(node.right, {});
        if (
          dependsOn(node.right, k) ||
          !Number.isInteger(e) ||
          Math.abs(e) > 12
        )
          return undefined;
        let top: QPoly = [Q.ONE];
        let bottom: QPoly = [Q.ONE];
        for (let i = 0; i < Math.abs(e); i++) {
          top = polyMul(top, l[0]);
          bottom = polyMul(bottom, l[1]);
        }
        return e >= 0 ? [top, bottom] : [bottom, top];
      }
      const r = fractionOf(node.right, k);
      if (!r) return undefined;
      switch (node.name) {
        case "Add":
          return [
            polyAdd(polyMul(l[0], r[1]), polyMul(r[0], l[1])),
            polyMul(l[1], r[1]),
          ];
        case "Subtract":
          return [
            polyAdd(polyMul(l[0], r[1]), polyNeg(polyMul(r[0], l[1]))),
            polyMul(l[1], r[1]),
          ];
        case "Multiply":
          return [polyMul(l[0], r[0]), polyMul(l[1], r[1])];
        case "Divide":
          return [polyMul(l[0], r[1]), polyMul(l[1], r[0])];
        default:
          return undefined;
      }
    }
    default:
      return undefined;
  }
}

/**
 * `Σ_{k=a}^{N} A/(Bk + C)` with A, B, C free of k but not of other letters:
 * the Riemann sums of 1/x, Σ 1/(n + k) → ln 2.
 */
function symbolicLinearSum(
  f: Node,
  k: string,
  a: number,
  N: Node
): Node | undefined {
  const e = fold(f);
  if (
    e.type !== "BinaryOperator" ||
    e.name !== "Divide" ||
    dependsOn(e.left, k)
  )
    return undefined;
  const line = coefficientsIn(e.right, k, 1);
  if (!line || line.length !== 2) return undefined;
  const [C, B] = line;
  const shift = divide(C, B);
  return multiply(
    divide(e.left, B),
    subtract(
      call("psi", add(add(N, shift), number(1))),
      call("psi", add(number(a), shift))
    )
  );
}

/** `Σ_{k=a}^{N} f(k)` for f rational in k, or undefined. */
function rationalSum(f: Node, k: string, a: number, N: Node): Node | undefined {
  const fraction = fractionOf(fold(f), k);
  if (!fraction) return symbolicLinearSum(f, k, a, N);
  const [P, R] = fraction;
  const split = partialFractionPieces(P, R);
  if (!split) return undefined;
  const F = split.field;
  const out: Node[] = [];
  if (split.whole.length) out.push(polynomialSum(split.whole, a, N));
  for (const piece of split.pieces) {
    const { factor } = piece;
    if (factor.kind !== "linear") return undefined;
    // A / (k − r)ᵐ, the numerator a constant over a linear factor.
    const A = F.toNode(piece.numerator[0] ?? F.zero);
    const r = F.toNode(factor.root);
    const m = piece.at;
    const shiftedEnd = add(subtract(N, r), number(1));
    const shiftedStart = fold(subtract(number(a), r));
    // A pole inside the range is a sum that is not defined.
    const start = F.toNumber(factor.root);
    if (Number.isInteger(start) && start >= a) return undefined;
    const value =
      m === 1
        ? subtract(call("psi", shiftedEnd), call("psi", shiftedStart))
        : subtract(
            functionCall(id("zeta"), number(m), shiftedStart),
            functionCall(id("zeta"), number(m), shiftedEnd)
          );
    out.push(multiply(A, value));
  }
  return total(out);
}

/** `Σ_{k=a}^{N} ln R(k)` for R rational in k with positive factors. */
function logSum(arg: Node, k: string, a: number, N: Node): Node | undefined {
  const fraction = fractionOf(fold(arg), k);
  if (!fraction) return undefined;
  const out: Node[] = [];
  const count = add(subtract(N, number(a)), number(1));
  for (const [P0, sign] of [
    [fraction[0], 1],
    [fraction[1], -1],
  ] as const) {
    const P = [...P0];
    while (P.length > 1 && Q.isZero(P[P.length - 1])) P.pop();
    if (P.length === 1) {
      if (Q.isNegative(P[0]) || Q.isZero(P[0])) return undefined;
      out.push(
        multiply(number(sign), multiply(count, call("ln", qNode(P[0]))))
      );
      continue;
    }
    const factored = factorise(P);
    if (!factored) return undefined;
    const F = factored.field;
    if (F.sign(factored.leading) <= 0) return undefined;
    out.push(
      multiply(
        number(sign),
        multiply(count, call("ln", F.toNode(factored.leading)))
      )
    );
    for (const factor of factored.factors) {
      if (factor.kind !== "linear") return undefined;
      // ln(k − r) over k = a … N needs a − r > 0.
      if (a - F.toNumber(factor.root) <= 0) return undefined;
      const r = F.toNode(factor.root);
      const value = subtract(
        call("lnGamma", add(subtract(N, r), number(1))),
        call("lnGamma", fold(subtract(number(a), r)))
      );
      out.push(multiply(number(sign * factor.multiplicity), value));
    }
  }
  return total(out);
}

/**
 * `Σ_{k=a}^{N} f(k)` or `∏_{k=a}^{N} f(k)` in closed form, factors free of k
 * taken out first; undefined when f is outside both classes.
 */
export function closedSumOrProduct(
  kind: "Sum" | "Product",
  f: Node,
  k: string,
  a: number,
  N: Node
): Node | undefined {
  if (kind === "Product") {
    const e = fold(f);
    if (e.type === "Identifier" && e.symbol === k && a === 1) {
      const factorial: Node = { type: "Factorial", arg: N };
      return factorial;
    }
    const logs = logSum(e, k, a, N);
    return logs && power(id("e"), logs);
  }
  const e = fold(f);
  if (e.type === "Negative") {
    const inner = closedSumOrProduct("Sum", e.arg, k, a, N);
    return inner && multiply(number(-1), inner);
  }
  if (
    e.type === "BinaryOperator" &&
    (e.name === "Add" || e.name === "Subtract")
  ) {
    const left = closedSumOrProduct("Sum", e.left, k, a, N);
    const right = left && closedSumOrProduct("Sum", e.right, k, a, N);
    if (left && right)
      return e.name === "Add" ? add(left, right) : subtract(left, right);
  }
  if (
    e.type === "BinaryOperator" &&
    (e.name === "Multiply" || e.name === "Divide")
  ) {
    if (!dependsOn(e.right, k)) {
      const inner = closedSumOrProduct("Sum", e.left, k, a, N);
      if (inner)
        return e.name === "Multiply"
          ? multiply(inner, e.right)
          : divide(inner, e.right);
    }
    if (e.name === "Multiply" && !dependsOn(e.left, k)) {
      const inner = closedSumOrProduct("Sum", e.right, k, a, N);
      if (inner) return multiply(e.left, inner);
    }
  }
  if (!dependsOn(e, k))
    return multiply(e, add(subtract(N, number(a)), number(1)));
  if (
    e.type === "FunctionCall" &&
    e.callee.symbol === "ln" &&
    e.args.length === 1
  )
    return logSum(e.args[0], k, a, N);
  return rationalSum(e, k, a, N);
}

export const forTesting = { faulhaber, bernoulliPlus };
