/**
 * The solution's value at a point, for a row such as y(3.76) under an ODE
 * with its initial values: dailyintegral's problem asks for
 * y(tan(Γ²(¼)/(4√(2π)))) and the answer is e.
 *
 * Integrated far more tightly than the drawn curve, whose tolerance is set
 * for the eye, and twice, at two tolerances: the gap between the two runs is
 * the error reported beside the value. A start with more than one slope
 * branch is refused rather than one picked, as the drawn curve does.
 */
import type { Equation } from "./equation";
import { traceIVP } from "./integrator";

/** A row asking for a value: y(c), y′(c), with no = in it. */
export interface ValueQuery {
  dependent: string;
  order: number;
  /** The point as typed, for Desmos to evaluate. */
  argLatex: string;
}

/** `y\left(c\right)` or `y'\left(c\right)`, else undefined. */
export function parseValueQuery(latex: string): ValueQuery | undefined {
  const s = latex.replace(/\s/g, "").replace(/[′’]/g, "'");
  // The name, its primes, then one bracket that runs to the end of the row.
  const match =
    /^([a-zA-Z](?:_\{[a-zA-Z0-9]+\}|_[a-zA-Z0-9])?)('*)\\left\((.+)\\right\)$/.exec(
      s
    );
  if (!match) return undefined;
  const [, name, primes, arg] = match;
  // y(a)=b is an initial value, y(x)<2 an inequality: not a question.
  if (/[=<>]|\\(?:le|ge|ne)q?(?![a-zA-Z])/.test(arg)) return undefined;
  // The bracket must be one group: y(1)(2) is a product.
  let depth = 0;
  for (let i = 0; i < arg.length; i++) {
    if (arg.startsWith("\\left", i)) depth++;
    else if (arg.startsWith("\\right", i) && --depth < 0) return undefined;
  }
  if (depth !== 0) return undefined;
  return {
    dependent: name.replace(/[{}]/g, ""),
    order: primes.length,
    argLatex: arg,
  };
}

/** A number as Desmos LaTeX: 1e-20 as 1\times10^{-20}. */
export function numberLatex(value: number): string {
  const text = String(value);
  const [mantissa, exponent] = text.split("e");
  return exponent === undefined
    ? text
    : `${mantissa}\\times10^{${Number(exponent)}}`;
}

export interface SolutionValue {
  /** y, or the derivative the row asked for, at the point. */
  value: number;
  /** |difference| between a tight run and a tighter one. */
  error: number;
}

function run(
  eq: Equation,
  at: number,
  values: readonly number[],
  target: number,
  rtol: number
): number[] | string {
  const initial = eq.sample(at, values);
  if (initial.values.length !== 1)
    return initial.values.length
      ? "several slope branches start here"
      : "no real slope at the initial point";
  const slope = (x: number, state: readonly number[]) => {
    const roots = eq.sample(x, state);
    return roots.values.length === 1 ? roots.values[0] : NaN;
  };
  const trace = traceIVP(
    (x, state) => [...state.slice(1), slope(x, state)],
    at,
    values,
    target,
    {
      rtol,
      atol: rtol * 1e-2,
      maxStep: Math.max(Math.abs(target - at) / 50, 1e-9),
      maxSteps: 200_000,
      maxMilliseconds: 400,
      maxMagnitude: 1e12,
      guard: (x, state) => eq.guards(x, state, slope(x, state)),
    }
  );
  const last = trace.points.at(-1);
  if (
    trace.reason !== "complete" ||
    !last ||
    Math.abs(last.x - target) > 1e-12 * Math.max(1, Math.abs(target))
  )
    return `the solution stops before reaching it (${trace.reason.replace(/-/g, " ")})`;
  // The state is y, y′, …; one more derivative is the equation's own slope.
  return [...last.state, slope(last.x, last.state)];
}

/** y⁽ᵏ⁾(target), or why it cannot be read. */
export function solutionAt(
  eq: Equation,
  at: number,
  values: readonly number[],
  target: number,
  order = 0
): SolutionValue | { reason: string } {
  if (order > eq.order) return { reason: "past the equation's own order" };
  if (target === at && order < values.length)
    return { value: values[order], error: 0 };
  const tight = run(eq, at, values, target, 1e-12);
  if (typeof tight === "string") return { reason: tight };
  const looser = run(eq, at, values, target, 1e-10);
  const value = tight[order];
  const error =
    typeof looser === "string" ? NaN : Math.abs(looser[order] - value);
  if (!Number.isFinite(value)) return { reason: "the value is not finite" };
  return { value, error };
}
