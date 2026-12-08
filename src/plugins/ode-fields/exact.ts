/**
 * The exact solution through an initial value, and the checks it has to pass
 * before anyone is shown it.
 *
 * The solver is the one Physics Lab uses, moved to `src/calculus` so that both
 * plugins run the same mathematics. It already checks its general solution by
 * substitution. That check is against its own reading of the equation, though,
 * and an initial-value answer has more ways to be wrong than a general one:
 * the constant can be fitted to the wrong branch, a formula can be right on one
 * side of a pole and plotted on both, and dividing by h(y) to separate an
 * equation throws away the equilibria where h(y) = 0.
 *
 * So the particular solution is held against things that did not come from the
 * solver:
 *
 * - the **original row**, compiled independently by `equation.ts`, residual,
 *   denominators and all, with the derivative taken numerically from the
 *   formula;
 * - the **numerical trace** already on screen, point by point;
 * - the **initial value** itself.
 *
 * Its **domain** ends where the formula stops being finite, or passes through
 * a pole, on the way out from x₀. Past that the formula may well continue,
 * which is why the row it adds carries a restriction. The other branch of
 * `y = 1/(1-x)` is a solution of `y' = y²`, but not of the initial value
 * problem through (0, 1).
 *
 * **Equilibria are looked for before solving.** If f(x, y₀) = 0 everywhere
 * checked, y = y₀ is a solution, which is the answer separation loses.
 *
 * Passing all of this is evidence over the range checked, not a proof. A
 * uniqueness check at the point says when other solutions can leave it: then
 * the one shown is one of several, and the diagnostic says so.
 */
import type { Config } from "../../../text-mode-core";
import { parseLatex } from "../../../text-mode-core";
import { solveFirstOrder } from "../../calculus/ode";
import { solveBySymmetry } from "../../calculus/lieSymmetry";
import { tools } from "../../calculus/pdeExact";
import { firstOrderCandidates } from "../../calculus/odeExact1";
import { particularConstant, substitute } from "../../calculus/initial";
import { coefficientsIn, linearIn } from "../../calculus/integrate";
import {
  breakIn,
  solveAcrossBreaks,
  type SideSolver,
} from "../../calculus/piecewise";
import { recognizeDecimal } from "../../calculus/recognize";
import {
  add,
  call,
  dependsOn,
  divide,
  evaluate,
  fold as simplify,
  id,
  multiply,
  negative,
  number,
  power,
  subtract,
  logBarsForDesmos,
  replaceIdentifier,
  toLatex,
  type Node,
} from "../../symbolic";
import { derivativeSymbol } from "./notation";
import {
  expandDefinitions,
  splitEquals,
  transformNames,
  type Definitions,
  type Equation,
  type InitialCondition,
} from "./equation";
import type { Trace } from "./integrator";

export type Exact =
  | {
      ok: true;
      kind: "explicit" | "relation" | "equilibrium";
      /** The row to add to the graph, restriction included. */
      latex: string;
      method: string;
      /** The x-range the formula was checked against the numerical trace on. */
      checked: [number, number];
      /** False when other solutions can leave the initial point. */
      unique: boolean;
    }
  | { ok: false; reason: string };

const refuse = (reason: string): Exact => ({ ok: false, reason });

/**
 * a(y′)² + by′ + c = 0 solved for the root that is `start.slope` at the start:
 * (−b ± √(b² − 4ac))/(2a), the sign chosen there and kept, since the two
 * roots only meet where b² = 4ac, and a curve that reaches that is where the
 * branch ends.
 */
function quadraticRoot(
  residual: Node,
  p: string,
  start: { bind: Record<string, number>; slope: number }
): Node | undefined {
  const c = coefficientsIn(residual, p, 2);
  if (c?.length !== 3) return undefined;
  const [c0, b, a] = c;
  const root = call(
    "sqrt",
    subtract(power(b, number(2)), multiply(number(4), multiply(a, c0)))
  );
  for (const sign of [1, -1]) {
    const f = simplify(
      divide(
        sign > 0 ? subtract(root, b) : negative(add(root, b)),
        multiply(number(2), a)
      )
    );
    const v = evaluate(f, start.bind);
    if (Math.abs(v - start.slope) <= 1e-6 * (1 + Math.abs(v))) return f;
  }
  return undefined;
}

/**
 * The right-hand side f of y' = f, from the normalised row.
 *
 * Any equation linear in y' will do, `x y' = y` as much as `y' = y/x`: the
 * row's two sides are subtracted and solved for y' symbolically. An equation
 * that is not linear in y' has several slopes at a point and no single f;
 * one quadratic in y′ has two, and given a branch's start, its own root is f.
 */
function rightHandSide(
  cfg: Config,
  eq: Equation,
  definitions: Definitions,
  start?: { bind: Record<string, number>; slope: number }
): Node | undefined {
  const sides = splitEquals(eq.latex);
  if (sides.length !== 2) return undefined;
  const p = derivativeSymbol(1);
  const locals = new Set([eq.dependent, eq.independent, p]);
  const residual = expandDefinitions(
    {
      type: "BinaryOperator",
      name: "Subtract",
      left: parseLatex(cfg, transformNames(sides[0])),
      right: parseLatex(cfg, transformNames(sides[1])),
    },
    definitions,
    locals
  );
  const linear = linearIn(residual, p);
  if (!linear) return start && quadraticRoot(residual, p, start);
  const { a, b } = linear;
  if (a.type === "Constant" && a.value === 0) return undefined;
  return simplify({
    type: "Negative",
    arg: { type: "BinaryOperator", name: "Divide", left: b, right: a },
  });
}

/**
 * The row as one residual R = 0 in x, y and the derivative symbols up to
 * its order, the graph's own definitions expanded.
 */
export function residualOf(
  cfg: Config,
  eq: Equation,
  definitions: Definitions,
  /** Names left as letters, as sliders are for an answer live in them. */
  keep: readonly string[] = []
): Node | undefined {
  const sides = splitEquals(eq.latex);
  if (sides.length !== 2) return undefined;
  const locals = new Set([eq.dependent, eq.independent, ...keep]);
  for (let k = 1; k <= eq.order; k++) locals.add(derivativeSymbol(k));
  return expandDefinitions(
    {
      type: "BinaryOperator",
      name: "Subtract",
      left: parseLatex(cfg, transformNames(sides[0])),
      right: parseLatex(cfg, transformNames(sides[1])),
    },
    definitions,
    locals
  );
}

/** x-values along the trace, outward from x₀, with the numerical y there. */
function tracePoints(halves: Trace[]) {
  return halves.flatMap((half) =>
    half.points.map((p) => ({ x: p.x, y: p.state[0] }))
  );
}

/**
 * dY/dx by central differences, halving the step until two estimates agree.
 *
 * One fixed step is wrong beside a pole: at x = 0.9999 for 1/(1-x) a step of
 * 2e-5 is a fifth of the distance to the pole and the quotient is off by
 * percent. Undefined if the estimates never settle, and that x is then not
 * used as evidence either way.
 */
function numericDerivative(
  Y: (x: number) => number,
  x: number
): number | undefined {
  let h = 1e-3 * (1 + Math.abs(x));
  let previous = NaN;
  for (let i = 0; i < 30; i++) {
    const estimate = (Y(x + h) - Y(x - h)) / (2 * h);
    if (!Number.isFinite(estimate)) {
      h /= 2;
      continue;
    }
    if (Math.abs(estimate - previous) <= 1e-7 * (1 + Math.abs(estimate)))
      return estimate;
    previous = estimate;
    h /= 2;
  }
  return undefined;
}

/** `x < 1` or `x > -\pi`, for a domain end found numerically. */
function boundLatex(cfg: Config, value: number): string {
  const recognized = recognizeDecimal(value.toPrecision(12));
  if (recognized) {
    const exact = evaluate(recognized.node, {});
    if (Math.abs(exact - value) <= 1e-9 * Math.max(1, Math.abs(value)))
      return toLatex(cfg, recognized.node);
  }
  // e^{r} with r a simple fraction: 1 + 2 ln x ≥ 0 ends at e^{−1/2}.
  if (value > 0) {
    const r = Math.log(value);
    for (let d = 1; d <= 6; d++) {
      const n = Math.round(r * d);
      if (n !== 0 && Math.abs(r * d - n) < 1e-9 * d) {
        const g =
          d === 1
            ? String(n)
            : `${n < 0 ? "-" : ""}\\frac{${Math.abs(n)}}{${d}}`;
        return `e^{${g}}`;
      }
    }
  }
  return String(Number(value.toPrecision(6)));
}

/**
 * The first x from `from` toward `to` where the row has no single finite
 * slope along the formula, or one far steeper than the formula's own, by
 * bisection.
 */
function singularPoint(
  eq: Equation,
  Y: (x: number) => number,
  from: number,
  to: number
): number | undefined {
  const bad = (x: number) => {
    const y = Y(x);
    if (!Number.isFinite(y)) return true;
    const s = eq.sample(x, [y]).values;
    return s.length !== 1 || !Number.isFinite(s[0]);
  };
  // The trace's last good point can sit just past a singular point such as
  // x = 0 in y′ = (y² + 2xy)/x², which no sampled x hits exactly.
  const near = Math.round(from * 2) / 2;
  if (Math.abs(near - from) < 0.01 && bad(near)) return near;
  const steps = 4000;
  let good = from;
  for (let i = 1; i <= steps; i++) {
    const x = from + ((to - from) * i) / steps;
    if (!bad(x)) {
      good = x;
      continue;
    }
    let [lo, hi] = [good, x];
    for (let n = 0; n < 80; n++) {
      const mid = (lo + hi) / 2;
      if (bad(mid)) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  }
  return undefined;
}

/**
 * Where the formula's interval ends past the last trace point, if it does
 * within the given range: the first point where it is no longer finite, or a
 * pole. Located by bisection.
 *
 * A pole and a zero both change y's sign; what separates them is the size of
 * y beside the change. A crossing through zero is ordinary and the scan goes
 * on past it.
 */
function domainEnd(
  Y: (x: number) => number,
  from: number,
  to: number
): number | undefined {
  const steps = 4000;
  let reference = Y(from);
  if (!Number.isFinite(reference)) return from;
  const scale = 1e6 * (1 + Math.abs(reference));
  let good = from;
  for (let i = 1; i <= steps; i++) {
    const x = from + ((to - from) * i) / steps;
    const y = Y(x);
    const finite = Number.isFinite(y);
    if (finite && Math.sign(y) === Math.sign(reference)) {
      good = x;
      continue;
    }
    // Bisect on whichever property failed.
    const bad = finite
      ? (t: number) => Math.sign(Y(t)) !== Math.sign(reference)
      : (t: number) => !Number.isFinite(Y(t));
    let lo = good;
    let hi = x;
    for (let n = 0; n < 80; n++) {
      const mid = (lo + hi) / 2;
      if (bad(mid)) hi = mid;
      else lo = mid;
    }
    if (!finite || Math.abs(Y(lo)) > scale) return (lo + hi) / 2;
    // A zero: carry on with the new sign.
    reference = y;
    good = x;
  }
  return undefined;
}

/**
 * Whether f is Lipschitz in y at the point, as far as sampling can tell.
 *
 * Picard–Lindelöf needs it for uniqueness. `y' = ∛y` at y = 0 has a difference
 * quotient that grows like δ^{-2/3}, and through (0, 0) it has y = 0 and
 * y = ±(2x/3)^{3/2}, and more besides. A smooth f gives the same quotient at
 * every δ.
 */
function lipschitzAt(eq: Equation, x: number, y: number): boolean {
  const slope = (v: number) => eq.sample(x, [v]).values;
  const quotient = (delta: number) => {
    const at = slope(y);
    const quotients = [y + delta, y - delta].flatMap((v) => {
      const s = slope(v);
      return s.length === 1 && at.length === 1
        ? [Math.abs(s[0] - at[0]) / delta]
        : [];
    });
    return quotients.length ? Math.max(...quotients) : NaN;
  };
  const wide = quotient(1e-2);
  const narrow = quotient(1e-6);
  // No real slope on either side, as for √y at y = 0 from below: it cannot be
  // shown Lipschitz, so uniqueness is not claimed.
  if (!Number.isFinite(narrow)) return false;
  return !(narrow > 100 && narrow > 10 * (Number.isFinite(wide) ? wide : 0));
}

export function exactSolution(
  cfg: Config,
  eq: Equation,
  definitions: Definitions,
  condition: InitialCondition,
  halves: Trace[],
  degreeMode: boolean,
  /** For a row with several slopes: the start slope of the branch traced. */
  startSlope?: number
): Exact {
  if (eq.order !== 1) return refuse("Exact solutions are first-order only.");
  if (eq.differentialForm)
    return refuse("Exact solutions are not tried for differential forms.");
  if (degreeMode)
    return refuse("Exact solutions need the graph in radian mode.");
  const { independent: xName, dependent: yName } = eq;
  const x0 = condition.at;
  const y0 = condition.value;
  const points = tracePoints(halves);
  if (points.length < 2) return refuse("The numerical curve is too short.");
  const checked: [number, number] = [
    Math.min(...points.map((p) => p.x)),
    Math.max(...points.map((p) => p.x)),
  ];
  const unique = lipschitzAt(eq, x0, y0);
  const xs = Array.from(
    { length: 41 },
    (_, i) => checked[0] + ((checked[1] - checked[0]) * i) / 40
  );

  // Equilibria first: y' = 0 at y₀ for every x checked means y = y₀ is a
  // solution, whatever the solver would make of dividing by h(y₀).
  if (
    xs.every((x) =>
      eq.sample(x, [y0]).values.some((slope) => Math.abs(slope) < 1e-12)
    )
  )
    return {
      ok: true,
      kind: "equilibrium",
      latex: `${yName}=${condition.valueLatex}`,
      method: "equilibrium",
      checked,
      unique,
    };

  const locals = new Set([xName, yName]);
  const f = rightHandSide(
    cfg,
    eq,
    definitions,
    startSlope === undefined
      ? undefined
      : { bind: { [xName]: x0, [yName]: y0 }, slope: startSlope }
  );
  if (!f) return refuse("The equation is not linear in the derivative.");
  // "The same curve", not a precision test: the initial value is held to 1e-9
  // and the row's own slopes to 1e-4 below. The trace's global error grows
  // with the problem's conditioning: approaching the pole of y' = y² it
  // reaches 2e-4 relative at y = 10⁴ from a local tolerance of 1e-7. A
  // formula that is wrong, with a misfitted constant or the other branch,
  // is off by order one.
  const tolerance = (y: number) => 1e-3 * (1 + Math.abs(y));
  const node = (latex: string) =>
    expandDefinitions(
      parseLatex(cfg, transformNames(latex)),
      definitions,
      locals
    );
  // For what the general solver cannot finish, Lie's method first: a symmetry
  // of the equation, found rather than guessed, and one quadrature in its
  // canonical coordinates. Then the substitutions it does not cover:
  // Bernoulli, Riccati, ⌊x⌋ in a separable row.
  const fallback = (): Exact | undefined => {
    const lie = bySymmetry();
    if (lie?.ok) return lie;
    for (const c of firstOrderCandidates(
      f,
      { x: xName, y: yName },
      node(condition.atLatex),
      node(condition.valueLatex)
    )) {
      let r: Exact;
      try {
        r = explicit(c.value, c.method);
      } catch {
        continue;
      }
      if (r.ok) return r;
    }
    return undefined;
  };
  // A right-hand side that switches at x = c: each side is an ordinary
  // equation, solved in turn, y carried across the break.
  const cut = breakIn(f, xName);
  if (cut) {
    let method = "";
    const side: SideSolver = (g, a, [b]) => {
      try {
        const sideGeneral = solveFirstOrder(cfg, g, xName, yName);
        if (!sideGeneral.ok || !sideGeneral.solution.tree) return undefined;
        const k = particularConstant(
          cfg,
          sideGeneral.solution,
          a,
          b,
          xName,
          yName
        );
        if (!k.ok) return undefined;
        method ||= sideGeneral.solution.method;
        return simplify(substitute(sideGeneral.solution.tree, "C", k.node));
      } catch {
        return undefined;
      }
    };
    const value = solveAcrossBreaks(
      f,
      xName,
      node(condition.atLatex),
      [node(condition.valueLatex)],
      side,
      (y) => y
    );
    if (value) {
      const r = explicit(
        value,
        `piece by piece, y carried across the break: ${method}`,
        evaluate(cut.at, {})
      );
      if (r.ok) return r;
    }
  }
  let general: ReturnType<typeof solveFirstOrder>;
  try {
    general = solveFirstOrder(cfg, f, xName, yName);
  } catch (error) {
    // ⌊x⌋ has no symbolic derivative, and the general solver differentiates.
    return (
      fallback() ??
      refuse(error instanceof Error ? error.message : String(error))
    );
  }
  if (!general.ok) return fallback() ?? refuse(general.error);
  const constant = particularConstant(
    cfg,
    general.solution,
    node(condition.atLatex),
    node(condition.valueLatex),
    xName,
    yName
  );
  if (!constant.ok) return fallback() ?? refuse(constant.error);
  const { tree, relation } = general.solution;

  if (tree) {
    const r = explicit(
      simplify(substitute(tree, "C", constant.node)),
      general.solution.method
    );
    return r.ok ? r : (fallback() ?? r);
  }
  if (relation) {
    const r = relationResult(relation, constant.node, general.solution.method);
    return r.ok ? r : (fallback() ?? r);
  }
  return (
    fallback() ??
    refuse("The solver gave no form to put the initial value through.")
  );

  function explicit(solution: Node, method: string, kink?: number): Exact {
    const Y = (x: number) => evaluate(solution, { [xName]: x });
    if (!(Math.abs(Y(x0) - y0) <= 1e-9 * (1 + Math.abs(y0))))
      return refuse("The formula misses the initial value.");
    // Against the trace, every accepted point. The last point of a half that
    // stopped early is where the numerical solver gave up near a singularity,
    // and may be off by more than the tolerance.
    // A trace that turns stiff, its slope far larger than its value, is
    // running into a pole or a singular point of the equation. There the
    // trace is what is wrong, not the formula; the interval ends at the last
    // point that agreed, once enough have.
    const cuts: (number | undefined)[] = halves.map(() => undefined);
    for (const [h, half] of halves.entries()) {
      const last =
        half.reason === "complete" ? Infinity : half.points.length - 1;
      for (let i = 0; i < half.points.length; i++) {
        if (i >= last) break;
        const { x, state } = half.points[i];
        const y = Y(x);
        if (
          !Number.isFinite(y) ||
          Math.abs(y - state[0]) > tolerance(state[0])
        ) {
          const slopes = eq.sample(x, [state[0]]).values;
          // ∂f/∂y huge is a singular point too: (y² + 2xy)/x² near x = 0.
          const d = 1e-6 * (1 + Math.abs(state[0]));
          const [up] = eq.sample(x, [state[0] + d]).values;
          const [down] = eq.sample(x, [state[0] - d]).values;
          const lipschitz = Math.abs((up - down) / (2 * d));
          const stiff =
            slopes.length !== 1 ||
            Math.abs(slopes[0]) > 100 * (1 + Math.abs(state[0])) ||
            !(lipschitz < 1e3);
          if (stiff && i >= 5) {
            cuts[h] = half.points[i - 1].x;
            break;
          }
          return refuse(
            "The formula disagrees with the numerical solution, so it is not shown."
          );
        }
      }
    }
    // Against the original row: the formula's derivative, taken numerically,
    // has to be one of the row's slopes at every checked x.
    for (const x of xs) {
      const y = Y(x);
      if (!Number.isFinite(y)) continue;
      // At a break the slope jumps; a difference across it is neither one.
      if (kink !== undefined && Math.abs(x - kink) < 1e-3 * (1 + Math.abs(x)))
        continue;
      const derivative = numericDerivative(Y, x);
      if (derivative === undefined) continue;
      const slopes = eq.sample(x, [y]).values;
      if (
        !slopes.some(
          (s) => Math.abs(s - derivative) <= 1e-4 * (1 + Math.abs(derivative))
        )
      )
        return refuse(
          "The formula does not satisfy the equation as written in the row."
        );
    }
    // The interval of the initial value problem, as far as the traced range.
    const bounds: string[] = [];
    const [backward, forward] = halves;
    const ends = [
      {
        half: backward,
        to: Math.min(checked[0], x0) - (checked[1] - checked[0]),
        less: false,
      },
      {
        half: forward,
        to: Math.max(checked[1], x0) + (checked[1] - checked[0]),
        less: true,
      },
    ];
    for (const [h, { half, to, less }] of ends.entries()) {
      const cut = cuts[h];
      if (!half || (half.reason === "complete" && cut === undefined)) continue;
      const lastX = cut ?? half.points.at(-1)!.x;
      let end = domainEnd(Y, lastX, to);
      // Where the formula goes on but the equation does not: its singular
      // point, as y′ = (y² + 2xy)/x² at x = 0.
      if (end === undefined && cut !== undefined)
        end = singularPoint(eq, Y, lastX, to);
      if (end === undefined) continue;
      bounds.push(
        less
          ? `${xName}<${boundLatex(cfg, end)}`
          : `${xName}>${boundLatex(cfg, end)}`
      );
    }
    // Desmos chains restrictions; a comma inside braces would be a piecewise.
    const restriction = bounds
      .map((bound) => `\\left\\{${bound}\\right\\}`)
      .join("");
    return {
      ok: true,
      kind: "explicit",
      latex: logBarsForDesmos(
        `${yName}=${toLatex(cfg, solution)}${restriction}`
      ),
      method,
      checked,
      unique,
    };
  }

  function bySymmetry(): Exact | undefined {
    // Both names at once, through placeholders, so x↔y swaps cleanly.
    const rename = (n: Node, from: [string, string], to: [string, string]) => {
      let out = n;
      from.forEach((name, i) => {
        out = replaceIdentifier(out, name, id(`t_{${i}lie}`));
      });
      to.forEach((name, i) => {
        out = replaceIdentifier(out, `t_{${i}lie}`, id(name));
      });
      return out;
    };
    let solved;
    try {
      solved = solveBySymmetry(
        rename(f!, [xName, yName], ["x", "y"]),
        node(condition.atLatex),
        node(condition.valueLatex)
      );
    } catch {
      return undefined;
    }
    if (!solved) return undefined;
    const back = (n: Node) => rename(n, ["x", "y"], [xName, yName]);
    if (solved.explicit) {
      const r = explicit(back(solved.explicit), solved.method);
      if (r.ok || solved.periodic) return r;
    }
    return implicitResult(
      back(solved.relation.left),
      back(solved.relation.right),
      solved.method
    );
  }

  /**
   * Φ(x, y) = c through every trace point. The gap is the point's distance
   * from the level set, |Φ − c|/|∇Φ|, held to the tolerance an explicit
   * formula gets. Measured in Φ it would grow without bound near a singular
   * point, where Φ is steep and the trace least accurate (ln x − ln|y/(x + y)|
   * at x = 0.002); measured in y alone it fails where the curve stands
   * vertical, as x = y² does at its nose.
   */
  function implicitResult(left: Node, right: Node, method: string): Exact {
    const c = evaluate(right, {});
    const phi = (x: number, y: number) =>
      evaluate(left, { [xName]: x, [yName]: y });
    for (const { x, y } of points) {
      const value = phi(x, y);
      if (!Number.isFinite(value)) continue;
      const hx = 1e-6 * (1 + Math.abs(x));
      const hy = 1e-6 * (1 + Math.abs(y));
      const gx = (phi(x + hx, y) - phi(x - hx, y)) / (2 * hx);
      const gy = (phi(x, y + hy) - phi(x, y - hy)) / (2 * hy);
      const off = Math.abs(value - c) / Math.hypot(gx, gy);
      if (!(off <= tolerance(y)) && Math.abs(value - c) > 1e-9)
        return refuse("The relation disagrees with the numerical solution.");
    }
    // Solved for y where L can be inverted, √y = x as y = x², and checked
    // as any explicit answer is; the relation stands where it cannot.
    const solvedImplicit = inverted(left, right, method);
    if (solvedImplicit) return solvedImplicit;
    return {
      ok: true,
      kind: "relation",
      latex: logBarsForDesmos(`${toLatex(cfg, left)}=${toLatex(cfg, right)}`),
      method,
      checked,
      unique,
    };
  }

  /**
   * L(y) = R(x) solved for y where L can be inverted, √y = x as y = x², and
   * checked as any explicit answer is; the relation stands where it cannot.
   */
  function inverted(left: Node, right: Node, method: string) {
    if (dependsOn(right, yName)) return undefined;
    const solved = tools.solveFor(left, yName, right);
    if (!solved) return undefined;
    const r = explicit(tools.tidy(solved), method);
    return r.ok ? r : undefined;
  }

  function relationResult(
    relation: { left: Node; right: Node },
    constantNode: Node,
    method: string
  ): Exact {
    // L(y) = R(x) + C. Every trace point has to lie on it.
    const right = simplify({
      type: "BinaryOperator",
      name: "Add",
      left: relation.right,
      right: constantNode,
    });
    const gap = (x: number, y: number) =>
      evaluate(relation.left, { [yName]: y }) - evaluate(right, { [xName]: x });
    for (const { x, y } of points) {
      const value = gap(x, y);
      if (
        Number.isFinite(value) &&
        Math.abs(value) >
          1e-4 * (1 + Math.abs(evaluate(relation.left, { [yName]: y })))
      )
        return refuse("The relation disagrees with the numerical solution.");
    }
    const solved = inverted(relation.left, right, method);
    if (solved) return solved;
    return {
      ok: true,
      kind: "relation",
      latex: logBarsForDesmos(
        `${toLatex(cfg, relation.left)}=${toLatex(cfg, right)}`
      ),
      method,
      checked,
      unique,
    };
  }
}
