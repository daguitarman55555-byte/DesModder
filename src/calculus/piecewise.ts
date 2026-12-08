/**
 * An initial value problem whose equation changes at a point: forcing
 * {x < 1: 1, 0}, a switch turned off. On each side of the break the equation
 * is an ordinary one; the solution is solved on the side holding the start,
 * carried across the break by continuity of y and its derivatives below the
 * order (the equation's top derivative is the only one that jumps), and the
 * other side is solved from there as a new initial value problem.
 *
 * One method for every order and every solver: the side solver is passed in.
 * A side that has a break of its own is split again, so a forcing with several
 * pieces is a chain of these.
 */
import {
  conditionHolds,
  dependsOn,
  divide,
  number,
  evaluate,
  fold,
  replaceIdentifier,
  replaceSubtree,
  visit,
  type Node,
} from "../symbolic";

type PiecewiseNode = Node & { type: "Piecewise" };

export interface Break {
  /** Where the equation changes, free of x. */
  at: Node;
  node: PiecewiseNode;
  /** The equation where the condition holds, and where it does not. */
  holds: Node;
  fails: Node;
}

/**
 * The first piecewise in `R` whose condition is one comparison of x with a
 * number, x < c, c ≥ x and the like, the alternate not missing. Undefined
 * for anything else: a condition in y is a switch the solution itself flips,
 * not a break at a known x.
 */
export function breakIn(R: Node, x: string): Break | undefined {
  let found: Break | undefined;
  visit(R, (n) => {
    if (found !== undefined || n.type !== "Piecewise") return;
    if (n.condition === true) return;
    const c = n.condition as Node;
    if (c.type !== "Comparator" || c.operator === "=") return;
    const sides = [c.left, c.right];
    const free = sides.filter((s) => !dependsOn(s, x));
    const bare = sides.filter((s) => s.type === "Identifier" && s.symbol === x);
    if (free.length !== 1 || bare.length !== 1) return;
    if (!Number.isFinite(evaluate(free[0], {}))) return;
    const missing =
      n.alternate.type === "Constant" && Number.isNaN(n.alternate.value);
    if (missing) return;
    found = {
      at: free[0],
      node: n as PiecewiseNode,
      holds: replaceSubtree(R, n, n.consequent),
      fails: replaceSubtree(R, n, n.alternate),
    };
  });
  return found;
}

/**
 * A carried value with no letters in it that is a simple fraction, written as
 * one: 1 − cos π is 2. A value in a slider's letter has no value without
 * the slider bound, so it stays as it is.
 */
function settled(value: Node): Node {
  const v = evaluate(value, {});
  for (let d = 1; d <= 12; d++) {
    const n = Math.round(v * d);
    if (Math.abs(n / d - v) < 1e-12 * (1 + Math.abs(v)))
      return d === 1 ? number(n) : divide(number(n), number(d));
  }
  return value;
}

/** A side solver: the explicit y(x) of R = 0 with y, y′, … at x₀. */
export type SideSolver = (
  R: Node,
  x0: Node,
  values: readonly Node[]
) => Node | undefined;

/**
 * The solution across every break in R, as a Desmos piecewise whose first
 * branch is the start's side; undefined when R has no break or a side has no
 * solution. `derivative` gives y′ of a side's solution, for carrying y′ on.
 */
export function solveAcrossBreaks(
  R: Node,
  x: string,
  x0: Node,
  values: readonly Node[],
  solve: SideSolver,
  derivative: (y: Node) => Node
): Node | undefined {
  const cut = breakIn(R, x);
  if (!cut) return undefined;
  const whole: SideSolver = (r, a, v) =>
    breakIn(r, x)
      ? solveAcrossBreaks(r, x, a, v, solve, derivative)
      : solve(r, a, v);
  const startHolds = conditionHolds(cut.node.condition as Node, {
    [x]: evaluate(x0, {}),
  });
  const [here, there] = startHolds
    ? [cut.holds, cut.fails]
    : [cut.fails, cut.holds];
  const first = whole(here, x0, values);
  if (!first) return undefined;
  // y, y′, … at the break: continuous there, so the start's side gives them.
  const carried: Node[] = [];
  let d = first;
  for (let k = 0; k < values.length; k++) {
    carried.push(settled(fold(replaceIdentifier(d, x, cut.at))));
    if (k + 1 < values.length) d = derivative(d);
  }
  if (!carried.every((v) => Number.isFinite(evaluate(v, {})))) return undefined;
  const second = whole(there, cut.at, carried);
  if (!second) return undefined;
  const joined: PiecewiseNode = {
    ...cut.node,
    consequent: startHolds ? first : second,
    alternate: startHolds ? second : first,
  };
  return joined;
}
