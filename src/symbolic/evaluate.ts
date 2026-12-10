/**
 * A small numeric evaluator over the same syntax tree the symbolic code works
 * on.
 *
 * It exists to check the symbolic code's claims. An antiderivative is a claim
 * that differentiating it returns the integrand, and a solved differential
 * equation is a claim that substituting it satisfies the equation — both are
 * checkable at a handful of points in a few microseconds, and neither is
 * checkable by looking at the LaTeX.
 *
 * That check is worth having because the failure mode here is not a crash. A
 * wrong antiderivative produces a perfectly plausible curve that quietly
 * disagrees with the slope field it came from, and the reader has no way to
 * tell which of the two is lying.
 *
 * Deliberately not Desmos's evaluator. Desmos has one and it is better than
 * this, but reaching it means creating a `HelperExpression` and waiting for an
 * observer to fire — asynchronous, and far too slow to run over a grid of
 * sample points while somebody is typing.
 */
import type { Node } from "./tree";
import { specialFunction } from "./special";

export type Bindings = Readonly<Record<string, number>>;

export const FUNCTIONS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  cot: (x) => 1 / Math.tan(x),
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  arccot: (x) => Math.PI / 2 - Math.atan(x),
  arcsec: (x) => Math.acos(1 / x),
  arccsc: (x) => Math.asin(1 / x),
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  // The reciprocal hyperbolics, which the derivative table emits and JavaScript
  // does not provide. Without them a correct derivative of tanh evaluates to
  // NaN and the numeric check passes by never having tested anything.
  coth: (x) => 1 / Math.tanh(x),
  sech: (x) => 1 / Math.cosh(x),
  csch: (x) => 1 / Math.sinh(x),
  arcsinh: Math.asinh,
  arccosh: Math.acosh,
  arctanh: Math.atanh,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  sqrt: Math.sqrt,
  abs: Math.abs,
  sign: Math.sign,
  // The unit step, typed by name for the transforms. One at 0, as Desmos's
  // own piecewise {x ≥ 0: 1, 0} would be.
  heaviside: (x) => (Number.isNaN(x) ? NaN : x >= 0 ? 1 : 0),
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};

/**
 * The value of the tree under the given bindings, or `NaN` for anything it
 * cannot evaluate.
 *
 * `NaN` rather than a thrown error because every caller is sampling: a point
 * where the expression is undefined is ordinary — `ln(x)` left of zero, a
 * denominator at its pole — and it should skip that point rather than abandon
 * the check.
 */
const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028,
  771.32342877765313, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

/**
 * The gamma function, by Lanczos (g = 7) with reflection below ½: about
 * fifteen digits in double precision. The GPU's copy in `latexToGLSL.ts` uses
 * Stirling instead, because Lanczos's cancelling coefficients are what single
 * precision cannot afford; here they cost nothing.
 */
export function gamma(z: number): number {
  if (z <= 0 && Number.isInteger(z)) return NaN;
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  const w = z - 1;
  const t = w + 7.5;
  let [a] = LANCZOS;
  for (let i = 1; i < LANCZOS.length; i += 1) a += LANCZOS[i] / (w + i);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, w + 0.5) * Math.exp(-t) * a;
}

/**
 * Desmos's nCr: the product formula at whole numbers, which stays exact past
 * where Γ's ratio would round, and Γ(n+1)/(Γ(k+1)Γ(n−k+1)) elsewhere.
 */
function choose(n: number, k: number): number {
  if (Number.isInteger(n) && Number.isInteger(k)) {
    if (k < 0 || (n >= 0 && k > n)) return 0;
    let out = 1;
    for (let i = 0; i < k; i++) out = (out * (n - i)) / (i + 1);
    return out;
  }
  return gamma(n + 1) / (gamma(k + 1) * gamma(n - k + 1));
}

export function evaluate(node: Node, bindings: Bindings): number {
  switch (node.type) {
    case "Constant":
      return node.value;
    case "Identifier": {
      if (node.symbol === "pi") return Math.PI;
      if (node.symbol === "e") return Math.E;
      return bindings[node.symbol] ?? NaN;
    }
    case "Negative":
      return -evaluate(node.arg, bindings);
    case "FunctionCall": {
      const fn = FUNCTIONS[node.callee.symbol];
      if (fn !== undefined && node.args.length === 1)
        return fn(evaluate(node.args[0], bindings));
      // Desmos's mod(a, b) takes the sign of b: a − b⌊a/b⌋.
      if (node.callee.symbol === "mod" && node.args.length === 2) {
        const a = evaluate(node.args[0], bindings);
        const b = evaluate(node.args[1], bindings);
        return a - b * Math.floor(a / b);
      }
      if (node.args.length === 2) {
        const [a, b] = node.args.map((arg) => evaluate(arg, bindings));
        switch (node.callee.symbol) {
          case "logbase":
            return Math.log(a) / Math.log(b);
          case "nthroot":
            // An odd root of a negative number is real, as in Desmos.
            return a < 0 && Math.abs(b % 2) === 1
              ? -Math.pow(-a, 1 / b)
              : Math.pow(a, 1 / b);
          case "max":
            return Math.max(a, b);
          case "min":
            return Math.min(a, b);
        }
      }
      if (node.callee.symbol === "nCr" && node.args.length === 2)
        return choose(
          evaluate(node.args[0], bindings),
          evaluate(node.args[1], bindings)
        );
      // Γ, ψ, Li₂, Si, Ei and the rest (special.ts), looked up at call time
      // because that module imports gamma from this one.
      const special = specialFunction(incompleteName(node));
      if (special === undefined || special.arity !== node.args.length)
        return NaN;
      return special.evaluate(
        ...node.args.map((arg) => evaluate(arg, bindings))
      );
    }
    case "Factorial": {
      // Desmos's factorial is Γ(z+1) at every z, and a field pasted from a CAS
      // reaches it as exactly that: Γ(2j−π+1) arrives as (2j−π)!. Whole
      // numbers keep the exact product; (−1)! and the other poles are
      // undefined, as they are in Desmos.
      const value = evaluate(node.arg, bindings);
      if (Number.isInteger(value)) {
        if (value < 0) return NaN;
        let total = 1;
        for (let i = 2; i <= value; i += 1) total *= i;
        return total;
      }
      return gamma(value + 1);
    }
    case "Norm":
      // |u| typed with bars; the scalar case is all a check meets.
      return Math.abs(evaluate(node.arg, bindings));
    case "RepeatedOperator": {
      // A finite sum or product. Needed because a series antiderivative *is*
      // one of these, and a check that cannot evaluate the answer is not a
      // check at all.
      // Desmos rounds the bounds (measured 2026-10-14: an upper bound of 2.5
      // sums to 3, a lower bound of 0.5 starts at 1), which Math.round does.
      const start = Math.round(evaluate(node.start, bindings));
      const end = Math.round(evaluate(node.end, bindings));
      if (!Number.isFinite(start) || !Number.isFinite(end)) return NaN;
      const isSum = node.name === "Sum";
      let total = isSum ? 0 : 1;
      for (let i = start; i <= end; i += 1) {
        const value = evaluate(node.expression, {
          ...bindings,
          [node.index.symbol]: i,
        });
        if (isSum) total += value;
        else total *= value;
      }
      return total;
    }
    case "Piecewise": {
      // Desmos's own rule: the first true condition wins, and a condition
      // that cannot be evaluated is not true. A missing "otherwise" arrives
      // as an undefined constant, which is NaN here, as it is in Desmos.
      const holds =
        node.condition === true || conditionHolds(node.condition, bindings);
      return evaluate(holds ? node.consequent : node.alternate, bindings);
    }
    case "BinaryOperator": {
      const left = evaluate(node.left, bindings);
      const right = evaluate(node.right, bindings);
      switch (node.name) {
        case "Add":
          return left + right;
        case "Subtract":
          return left - right;
        case "Multiply":
        case "CrossMultiply":
          return left * right;
        case "Divide":
          return left / right;
        case "Exponent":
          return Math.pow(left, right);
      }
      return NaN;
    }
    default:
      return NaN;
  }
}

const COMPARE: Record<string, (a: number, b: number) => boolean> = {
  "<": (a, b) => a < b,
  "<=": (a, b) => a <= b,
  "=": (a, b) => a === b,
  ">=": (a, b) => a >= b,
  ">": (a, b) => a > b,
};

/**
 * Whether a piecewise condition holds: one comparison, or a chain like
 * `0 < x < 1` where every link must hold. Anything unevaluable is false.
 */
export function conditionHolds(condition: Node, bindings: Bindings): boolean {
  const links: [Node, string, Node][] =
    condition.type === "Comparator"
      ? [[condition.left, condition.operator, condition.right]]
      : condition.type === "ComparatorChain"
        ? condition.symbols.map((symbol, i) => [
            condition.args[i],
            symbol,
            condition.args[i + 1],
          ])
        : [];
  if (links.length === 0) return false;
  return links.every(([left, operator, right]) =>
    (COMPARE[operator] ?? (() => false))(
      evaluate(left, bindings),
      evaluate(right, bindings)
    )
  );
}

/**
 * The derivative of `node` with respect to `variable` at a point, by a central
 * difference.
 *
 * The step is scaled to the point rather than fixed, because a fixed step is
 * both too coarse near zero and too fine far from it. The cube root of machine
 * epsilon is the standard choice for a central difference: it balances the
 * truncation error, which falls as h², against the cancellation error, which
 * grows as 1/h.
 */
export function numericDerivative(
  node: Node,
  variable: string,
  bindings: Bindings
): number {
  const at = bindings[variable];
  const h = 6.06e-6 * Math.max(1, Math.abs(at));
  const forward = evaluate(node, { ...bindings, [variable]: at + h });
  const backward = evaluate(node, { ...bindings, [variable]: at - h });
  return (forward - backward) / (2 * h);
}

/**
 * The second derivative at a point, by the central three-point formula.
 *
 * The step is the fourth root of machine epsilon rather than the cube root the
 * first derivative uses, because cancellation is worse here: the formula
 * subtracts three values of comparable size and divides by h², so too small a
 * step loses more precision than the extra truncation error costs.
 */
export function numericSecondDerivative(
  node: Node,
  variable: string,
  bindings: Bindings
): number {
  const at = bindings[variable];
  const h = 1.22e-4 * Math.max(1, Math.abs(at));
  const forward = evaluate(node, { ...bindings, [variable]: at + h });
  const middle = evaluate(node, bindings);
  const backward = evaluate(node, { ...bindings, [variable]: at - h });
  return (forward - 2 * middle + backward) / (h * h);
}

/**
 * Whether two functions agree at a spread of sample points.
 *
 * Points where either side is undefined are skipped rather than counted as
 * disagreement, and the whole check fails if too few usable points remain —
 * otherwise an expression undefined almost everywhere would pass by never being
 * tested. The tolerance is relative, because these are compared against a
 * central difference whose own error grows with the magnitude of the answer.
 */
export function agreesOnSamples(
  left: (bindings: Bindings) => number,
  right: (bindings: Bindings) => number,
  samples: readonly Bindings[],
  tolerance = 1e-4
): boolean {
  return compareOnSamples(left, right, samples, tolerance).verdict === "agree";
}

/**
 * {@link agreesOnSamples}, with the reason when it is not agreement. A
 * boolean hid the difference between "they differ" and "there was nowhere
 * to compare them": ∫√(x−100) had every sample outside its domain, and a
 * deliberately wrong antiderivative got the same `false` as a right one
 * (2026-11-24 review). The caller must treat the three differently.
 */
export function compareOnSamples(
  left: (bindings: Bindings) => number,
  right: (bindings: Bindings) => number,
  samples: readonly Bindings[],
  tolerance = 1e-4,
  needed = Math.ceil(samples.length / 3)
): { verdict: "agree" | "disagree" | "insufficient"; checked: number } {
  let checked = 0;
  for (const bindings of samples) {
    const a = left(bindings);
    const b = right(bindings);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    checked += 1;
    const scale = Math.max(1, Math.abs(a), Math.abs(b));
    if (Math.abs(a - b) > tolerance * scale)
      return { verdict: "disagree", checked };
  }
  return { verdict: checked >= needed ? "agree" : "insufficient", checked };
}

/**
 * A call's special-function symbol, with Γ(a, x) and γ(a, x), as the
 * textbook writes the incomplete gamma functions, read as Gamma_inc and
 * gamma_inc: Γ with one argument is the gamma function and γ alone is
 * Euler's constant.
 */
export function incompleteName(node: {
  callee: { symbol: string };
  args: readonly unknown[];
}): string {
  const { symbol } = node.callee;
  if (node.args.length === 2 && (symbol === "Gamma" || symbol === "gamma"))
    return `${symbol}_inc`;
  return symbol;
}
