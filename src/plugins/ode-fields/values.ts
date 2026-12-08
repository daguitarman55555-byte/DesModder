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

/**
 * The n starting values y, y′, …, y⁽ⁿ⁻¹⁾ at one point, from what the rows
 * give there, indexed by order 0…n. All n lower ones given: those. One of
 * them missing but y⁽ⁿ⁾ given: the equation itself fixes the missing one,
 * as dailyintegral's y(0) = 1, y″(0) = 0 fixes y′(0) = 2. Undefined when
 * that leaves no value or more than one.
 */
export function completeValues(
  eq: Equation,
  at: number,
  known: readonly (number | undefined)[]
): number[] | undefined {
  const n = eq.order;
  const lower = known.slice(0, n);
  const missing = Array.from({ length: n }, (_, k) => k).filter(
    (k) => lower[k] === undefined
  );
  if (!missing.length) return lower as number[];
  const top = known[n];
  if (missing.length !== 1 || top === undefined) return undefined;
  const [k] = missing;
  const gap = (v: number) => {
    const state = lower.map((value, i) => (i === k ? v : value!));
    // y⁽ⁿ⁾ is the row's slope: the derivative of the last state entry.
    return eq.residual(at, state, top);
  };
  // Sign changes over a wide grid, each refined by bisection.
  const grid: number[] = [0];
  for (let e = -3; e <= 4; e += 0.05) grid.push(10 ** e, -(10 ** e));
  grid.sort((a, b) => a - b);
  const roots: number[] = [];
  let [prevX, prevY] = [grid[0], gap(grid[0])];
  for (const x of grid.slice(1)) {
    const y = gap(x);
    if (Number.isFinite(prevY) && Number.isFinite(y)) {
      if (y === 0) roots.push(x);
      else if (prevY !== 0 && Math.sign(y) !== Math.sign(prevY)) {
        let [a, b, fa] = [prevX, x, prevY];
        for (let i = 0; i < 200; i++) {
          const m = (a + b) / 2;
          const fm = gap(m);
          if (Math.sign(fm) === Math.sign(fa)) [a, fa] = [m, fm];
          else b = m;
        }
        roots.push((a + b) / 2);
      }
    }
    [prevX, prevY] = [x, y];
  }
  const distinct = roots.filter(
    (r, i) => !roots.slice(0, i).some((s) => Math.abs(s - r) < 1e-9)
  );
  if (distinct.length !== 1) return undefined;
  const [v] = distinct;
  // A whole number or simple fraction that solves it is the value meant.
  for (let d = 1; d <= 12; d++) {
    const r = Math.round(v * d) / d;
    if (Math.abs(r - v) < 1e-9 && Math.abs(gap(r)) < 1e-12) {
      return lower.map((value, i) => (i === k ? r : value!));
    }
  }
  return lower.map((value, i) => (i === k ? v : value!));
}

/**
 * A second-order boundary value problem, y(x₀) = y₀ and y(x₁) = y₁, turned
 * into an initial value problem by shooting: y′(x₀) = s is chosen so the
 * curve from x₀ reaches y₁ at x₁, by the secant method on the miss. For a
 * linear equation the miss is linear in s and the second shot is exact. No
 * slope, or a miss that does not depend on s (y″ + y = 0 from 0 to π, where
 * every curve through the start passes the same point), is undefined: the
 * problem has no solution or infinitely many, and neither is guessed.
 */
export function shootSlope(
  eq: Equation,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): number | undefined {
  if (eq.order !== 2 || x0 === x1) return undefined;
  const f = (x: number, state: readonly number[]) => {
    const roots = eq.sample(x, state).values;
    return [state[1], roots.length === 1 ? roots[0] : NaN];
  };
  const miss = (s: number) => {
    const trace = traceIVP(f, x0, [y0, s], x1, {
      rtol: 1e-11,
      atol: 1e-12,
      maxStep: Math.abs(x1 - x0) / 50,
      maxMilliseconds: 40,
      method: "explicit",
    });
    const end = trace.points.at(-1)!;
    return trace.reason === "complete" ? end.state[0] - y1 : NaN;
  };
  let [a, b] = [0, 1];
  let [fa, fb] = [miss(a), miss(b)];
  for (let i = 0; i < 40; i++) {
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) return undefined;
    if (Math.abs(fb) < 1e-10) break;
    const slope = (fb - fa) / (b - a);
    if (Math.abs(slope) < 1e-9) return undefined;
    [a, fa] = [b, fb];
    b -= fb / slope;
    fb = miss(b);
  }
  if (!(Math.abs(fb) < 1e-8)) return undefined;
  for (let d = 1; d <= 12; d++) {
    const r = Math.round(b * d) / d;
    if (Math.abs(r - b) < 1e-8) return r;
  }
  return b;
}

/** The name f(x) is read as in an equation row, for evaluation. */
export const SOLUTION_NAME = "q_dsmodesol";

/** A name as typed: y, or y_{1} for y_1. */
function nameLatex(name: string): string {
  const [base, sub] = name.split("_");
  return sub === undefined ? base : `${base}_{${sub}}`;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A row such as −f(x)/e^{iπ} = √(e/7)·sin(√7/2) + ½ under an ODE in f(x):
 * an equation in the solution and x, to be solved for x. Returns the
 * residual left − (right) as LaTeX with f(x) written q_{dsmodesol}, or
 * undefined when the row is not one. e^{iπ} is read as −1, Euler's identity,
 * since Desmos has no i outside complex mode. A row f(x) = … is Desmos's own
 * function definition, not a question.
 */
export function parseSolveQuery(
  latex: string,
  dependent: string,
  independent: string
): string | undefined {
  const s = latex.replace(/\s/g, "").replace(/\\ /g, "");
  const sides = s.split("=");
  if (sides.length !== 2 || !sides[0] || !sides[1]) return undefined;
  if (/[<>]|\\(?:le|ge|ne)q?(?![a-zA-Z])/.test(s)) return undefined;
  const f = escapeRegex(nameLatex(dependent));
  const x = escapeRegex(nameLatex(independent));
  const call = `${f}\\\\left\\(${x}\\\\right\\)`;
  if (new RegExp(`^${call}$`).test(sides[0])) return undefined;
  const calls = new RegExp(`(^|[^a-zA-Z\\\\])${call}`, "g");
  if (!calls.test(s)) return undefined;
  // Any other use of the name, as f(2) or f′(x), is not read here.
  const rest = s.replace(calls, "$1");
  if (new RegExp(`(^|[^a-zA-Z\\\\])${f}(?![a-zA-Z_])`).test(rest))
    return undefined;
  const body = s
    .replace(calls, `$1q_{dsmodesol}`)
    .replace(
      /e\^\{(?:i\\pi|\\pii|\\pi i|\\pi\\cdoti|i\\cdot\\pi)\}/g,
      "\\left(-1\\right)"
    );
  const [l, r] = body.split("=");
  return `${l}-\\left(${r}\\right)`;
}

/**
 * Every root of g on [lo, hi], by sign changes on a fine grid, each refined
 * by bisection; a double root that only touches zero is missed.
 */
export function rootsOf(
  g: (x: number) => number,
  lo: number,
  hi: number,
  steps = 8000
): number[] {
  const roots: number[] = [];
  let px = lo;
  let py = g(lo);
  if (py === 0) roots.push(lo);
  for (let i = 1; i <= steps; i++) {
    const x = lo + ((hi - lo) * i) / steps;
    const y = g(x);
    if (Number.isFinite(py) && Number.isFinite(y)) {
      if (y === 0) roots.push(x);
      else if (py !== 0 && Math.sign(y) !== Math.sign(py)) {
        let [a, b, fa] = [px, x, py];
        for (let k = 0; k < 100; k++) {
          const m = (a + b) / 2;
          const fm = g(m);
          if (!Number.isFinite(fm)) break;
          if (Math.sign(fm) === Math.sign(fa)) [a, fa] = [m, fm];
          else b = m;
        }
        // A pole flips the sign too: keep only where g is small.
        const m = (a + b) / 2;
        if (Math.abs(g(m)) < 1e-6 * (1 + Math.abs(py) + Math.abs(y)))
          roots.push(m);
      }
    }
    [px, py] = [x, y];
  }
  return roots;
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
