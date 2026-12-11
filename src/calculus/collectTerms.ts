/**
 * Like terms gathered, for an answer that is read: repeated integration by
 * parts leaves erf(x)x²/2 − erf(x)/4 + erf(x)/2 in three places, which a
 * person writes once, (2x² + 1)erf(x)/4.
 *
 * Every term is split into a rational number, a whole power of the
 * variable, and the rest (functions, roots, other letters). Terms with the
 * same rest are one term whose factor is the polynomial of the others, its
 * common denominator taken out. Only the form changes: the caller keeps the
 * original when this is not shorter, and both are the same function.
 */
import {
  add,
  divide,
  evaluate,
  expand,
  fold,
  id,
  multiply,
  negative,
  number,
  power,
  quotientFactors,
  subtract,
  topLevelTerms,
  type Node,
} from "../symbolic";
import * as Q from "./rational";

interface Group {
  rest: { node: Node; inNumerator: boolean }[];
  /** Coefficient of each power of the variable. */
  poly: Map<number, Q.Rational>;
}

/** The same sum with like terms gathered, or undefined if none were. */
export function collectTerms(node: Node, variable: string): Node | undefined {
  let expanded: Node;
  try {
    expanded = fold(expand(node).node);
  } catch {
    return undefined;
  }
  const terms = topLevelTerms(expanded);
  if (terms.length < 2) return undefined;
  const groups = new Map<string, Group>();
  let merged = false;
  for (const { term, negated } of terms) {
    const factors: { node: Node; inNumerator: boolean }[] = [];
    quotientFactors(term, true, factors);
    let c = negated ? Q.rational(-1n) : Q.ONE;
    let degree = 0;
    const rest: { node: Node; inNumerator: boolean }[] = [];
    for (const f of factors) {
      const n = f.node;
      if (n.type === "Constant" && Number.isInteger(n.value)) {
        const q = Q.rational(BigInt(n.value));
        if (Q.isZero(q)) return undefined;
        c = f.inNumerator ? Q.multiply(c, q) : Q.divide(c, q);
        continue;
      }
      const p = powerOfVariable(n, variable);
      if (p !== undefined) {
        degree += f.inNumerator ? p : -p;
        continue;
      }
      rest.push(f);
    }
    if (degree < 0) return undefined;
    const key = rest
      .map((f) => (f.inNumerator ? "*" : "/") + JSON.stringify(f.node))
      .sort()
      .join("");
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, { rest, poly: new Map([[degree, c]]) });
      continue;
    }
    merged = true;
    group.poly.set(degree, Q.add(group.poly.get(degree) ?? Q.ZERO, c));
  }
  if (!merged) return undefined;

  const parts: Node[] = [];
  for (const { rest, poly } of groups.values()) {
    const entries = [...poly.entries()]
      .filter(([, c]) => !Q.isZero(c))
      .sort(([a], [b]) => b - a);
    if (!entries.length) continue;
    // The common denominator out, and the sign of the leading term.
    let lcd = 1n;
    for (const [, c] of entries) lcd = lcm(lcd, c.d);
    const sign = Q.isNegative(entries[0][1]) ? -1n : 1n;
    const scaled = entries.map(
      ([k, c]) => [k, c.n * (lcd / c.d) * sign] as const
    );
    let polynomial: Node | undefined;
    for (const [k, whole] of scaled) {
      const monomial =
        k === 0
          ? number(Number(whole < 0n ? -whole : whole))
          : multiply(
              number(Number(whole < 0n ? -whole : whole)),
              k === 1 ? id(variable) : power(id(variable), number(k))
            );
      polynomial =
        polynomial === undefined
          ? whole < 0n
            ? negative(monomial)
            : monomial
          : whole < 0n
            ? subtract(polynomial, monomial)
            : add(polynomial, monomial);
    }
    let top: Node = polynomial!;
    let bottom: Node = number(Number(lcd));
    for (const f of rest)
      if (f.inNumerator) top = multiply(top, f.node);
      else bottom = multiply(bottom, f.node);
    let part: Node = divide(top, bottom);
    if (sign < 0n) part = negative(part);
    parts.push(part);
  }
  if (!parts.length) return number(0);
  const out = fold(parts.reduce((total, part) => add(total, part)));
  // The same function, at a few points.
  for (const x of [0.37, 1.3, 2.9]) {
    const a = evaluate(node, { [variable]: x });
    const b = evaluate(out, { [variable]: x });
    if (
      Number.isFinite(a) &&
      !(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)))
    )
      return undefined;
  }
  return out;
}

function powerOfVariable(n: Node, variable: string): number | undefined {
  if (n.type === "Identifier" && n.symbol === variable) return 1;
  if (
    n.type === "BinaryOperator" &&
    n.name === "Exponent" &&
    n.left.type === "Identifier" &&
    n.left.symbol === variable &&
    n.right.type === "Constant" &&
    Number.isInteger(n.right.value) &&
    n.right.value > 0
  )
    return n.right.value;
  return undefined;
}

function lcm(a: bigint, b: bigint): bigint {
  const gcd = (x: bigint, y: bigint): bigint => (y === 0n ? x : gcd(y, x % y));
  return (a / gcd(a, b)) * b;
}
