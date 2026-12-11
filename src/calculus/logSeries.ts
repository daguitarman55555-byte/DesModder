/**
 * A series antiderivative for integrands with ln x in them, which have no
 * power series about 0: Li₂(x)·Ci(x), sin(x)·ln(x)/x.
 *
 * Ci, Chi and Ei are a logarithm plus an entire function,
 *
 *   Ci(x) = γ + ln x − Cin(x),   Chi(x) = γ + ln x + Chin(x),
 *   Ei(x) = γ + ln x + Ein(x),
 *
 * and erf, erfi are 2/√π times one with rational coefficients. Written so
 * and multiplied out, the integrand is a sum of K·R(x)·(ln x)ʲ: K a
 * constant (γ, √π), R a power series with rational coefficients, j at most
 * two. Each power integrates exactly,
 *
 *   ∫ xⁿ ln x dx  = xᵐ(ln x/m − 1/m²),                m = n + 1,
 *   ∫ xⁿ ln²x dx = xᵐ(ln²x/m − 2 ln x/m² + 2/m³),
 *
 * (ln²x/2 and ln³x/3 for n = −1), so the answer is the series of the
 * antiderivative to the order computed, said to be exactly that.
 */
import {
  add,
  call,
  dependsOn,
  divide,
  expand,
  fold,
  id,
  mapChildNodes,
  multiply,
  number,
  power,
  quotientFactors,
  topLevelTerms,
  type Node,
} from "../symbolic";
import * as Q from "./rational";
import { rationalNode } from "./field";
import {
  CHIN,
  CIN,
  EIN,
  ERF0,
  ERFI0,
  PowerSeriesError,
  rationalCoefficients,
} from "./powerSeries";

export interface LogSeriesAntiderivative {
  sum: Node;
  partial: Node;
  order: number;
}

/** How many non-zero terms the written-out form shows. */
const PARTIAL_TERMS = 4;

/** The split into a logarithm and an entire part, or undefined. */
function rewriteSpecial(node: Node, variable: string): Node {
  const inner = mapChildNodes(node, (child) => rewriteSpecial(child, variable));
  if (inner.type !== "FunctionCall" || inner.args.length !== 1) return inner;
  const [u] = inner.args;
  if (!dependsOn(u, variable)) return inner;
  const name = inner.callee.symbol;
  const twoOverRootPi = divide(number(2), call("sqrt", id("pi")));
  switch (name) {
    case "Ci":
      return add(
        add(id("gamma"), call("ln", u)),
        multiply(number(-1), call(CIN, u))
      );
    case "Chi":
      return add(add(id("gamma"), call("ln", u)), call(CHIN, u));
    case "Ei":
      return add(add(id("gamma"), call("ln", u)), call(EIN, u));
    case "erf":
      return multiply(twoOverRootPi, call(ERF0, u));
    case "erfi":
      return multiply(twoOverRootPi, call(ERFI0, u));
    case "ln": {
      // ln(cx) = ln c + ln x for a positive constant c.
      if (u.type === "Identifier") return inner;
      const factors: { node: Node; inNumerator: boolean }[] = [];
      quotientFactors(fold(u), true, factors);
      const xs = factors.filter((f) => dependsOn(f.node, variable));
      if (
        xs.length !== 1 ||
        !xs[0].inNumerator ||
        xs[0].node.type !== "Identifier"
      )
        return inner;
      let c: Node = number(1);
      for (const f of factors)
        if (f !== xs[0])
          c = f.inNumerator ? multiply(c, f.node) : divide(c, f.node);
      return add(call("ln", c), call("ln", id(variable)));
    }
    default:
      return inner;
  }
}

/**
 * ∫ node in variable as a log-power series to `terms` orders, or undefined
 * when some part has no such series.
 */
export function logSeriesAntiderivative(
  node: Node,
  variable: string,
  terms: number
): LogSeriesAntiderivative | undefined {
  const cap = Math.max(6, terms);
  let expanded: Node;
  try {
    expanded = fold(expand(rewriteSpecial(fold(node), variable)).node);
  } catch {
    return undefined;
  }
  const x = id(variable);
  const lnx = call("ln", x);
  const pieces: { order: number; node: Node }[] = [];
  let order = Infinity;
  for (const { term, negated } of topLevelTerms(expanded)) {
    const factors: { node: Node; inNumerator: boolean }[] = [];
    quotientFactors(term, true, factors);
    let K: Node = number(negated ? -1 : 1);
    let j = 0;
    let R: Node = number(1);
    for (const f of factors) {
      const logs = logPower(f.node, variable);
      if (logs !== undefined && f.inNumerator) {
        j += logs;
        continue;
      }
      if (!dependsOn(f.node, variable))
        K = f.inNumerator ? multiply(K, f.node) : divide(K, f.node);
      else R = f.inNumerator ? multiply(R, f.node) : divide(R, f.node);
    }
    if (j > 2) return undefined;
    let series: { v: number; c: Q.Rational[] };
    try {
      series = rationalCoefficients(fold(R), variable, cap);
    } catch (error) {
      if (error instanceof PowerSeriesError) return undefined;
      throw error;
    }
    order = Math.min(order, series.v + series.c.length + 1);
    series.c.forEach((c, i) => {
      if (Q.isZero(c)) return;
      const n = series.v + i;
      const m = n + 1;
      let F: Node;
      if (m === 0) {
        F = divide(power(lnx, number(j + 1)), number(j + 1));
      } else {
        const mq = Q.rational(BigInt(m));
        const xm = power(x, number(m));
        // xᵐ Σₖ (−1)ᵏ j!/(j−k)! lnʲ⁻ᵏx / mᵏ⁺¹
        let inner: Node = number(0);
        let falling = 1n;
        for (let k = 0; k <= j; k++) {
          if (k > 0) falling *= BigInt(j - k + 1);
          const coefficient = Q.divide(
            Q.rational(k % 2 === 0 ? falling : -falling),
            Q.pow(mq, BigInt(k + 1))
          );
          inner = add(
            inner,
            multiply(rationalNode(coefficient), power(lnx, number(j - k)))
          );
        }
        F = multiply(xm, inner);
      }
      pieces.push({
        order: m,
        node: fold(multiply(K, multiply(rationalNode(c), F))),
      });
    });
  }
  if (!pieces.length || !Number.isFinite(order)) return undefined;
  pieces.sort((a, b) => a.order - b.order);
  const sumOf = (list: Node[]) =>
    list.reduce<Node>((total, piece) => add(total, piece), number(0));
  return {
    sum: fold(sumOf(pieces.map((p) => p.node))),
    partial: fold(sumOf(pieces.slice(0, PARTIAL_TERMS).map((p) => p.node))),
    order,
  };
}

/** k for (ln x)ᵏ, ln x being the logarithm of the variable itself. */
function logPower(n: Node, variable: string): number | undefined {
  const isLn = (m: Node) =>
    m.type === "FunctionCall" &&
    m.callee.symbol === "ln" &&
    m.args.length === 1 &&
    m.args[0].type === "Identifier" &&
    m.args[0].symbol === variable;
  if (isLn(n)) return 1;
  if (
    n.type === "BinaryOperator" &&
    n.name === "Exponent" &&
    isLn(n.left) &&
    n.right.type === "Constant" &&
    Number.isInteger(n.right.value) &&
    n.right.value > 0
  )
    return n.right.value;
  return undefined;
}
