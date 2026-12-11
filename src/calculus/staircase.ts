/**
 * Integrands with a step in them: ⌊u⌋, ⌈u⌉ and mod(u, m) for a linear u,
 * times anything that integrates.
 *
 * On each step ⌊u⌋ is a constant n, so the integrand is a polynomial in n
 * whose coefficients are functions of x:
 *
 *   f = Σⱼ nʲ cⱼ(x),   and on that step   F = Σⱼ nʲ Cⱼ(x) − S(n),
 *
 * Cⱼ an antiderivative of cⱼ. S makes F continuous where one step meets the
 * next. At xₖ, where u = k, the pieces for k − 1 and k must agree, so
 *
 *   S(k) − S(k − 1) = D(k) = Σⱼ (kʲ − (k − 1)ʲ) Cⱼ(xₖ),
 *
 * whichever way u runs. That is summation by parts (Abel's), and S is the
 * indefinite sum of D, in closed form from summation.ts: S(n) = Σₖ₌₁ⁿ D(k),
 * checked to satisfy the difference equation at negative n too. ⌈u⌉ is
 * ⌊u⌋ + 1 and mod(u, m) is u − m⌊u/m⌋ everywhere but on the steps, which no
 * integral sees.
 */
import {
  add,
  call,
  dependsOn,
  divide,
  evaluate,
  expand,
  fold,
  id,
  mapChildNodes,
  multiply,
  number,
  power,
  replaceIdentifier,
  replaceSubtree,
  sameTree,
  subtract,
  visit,
  type Node,
} from "../symbolic";
import { coefficientsIn, linearIn } from "./integrate";
import { sumInClosedForm } from "./summation";

const N = "n_{stair}";
const K = "k_{stair}";

/** The highest power of the step's value that is integrated. */
const MAX_POWER = 4;

/** ⌈u⌉ and mod(u, m) written with ⌊⌋, which integrates the same. */
function asFloors(node: Node, variable: string): Node {
  const inner = mapChildNodes(node, (child) => asFloors(child, variable));
  if (inner.type !== "FunctionCall" || !dependsOn(inner, variable))
    return inner;
  const name = inner.callee.symbol;
  if (name === "ceil" && inner.args.length === 1)
    return add(call("floor", inner.args[0]), number(1));
  if (
    name === "mod" &&
    inner.args.length === 2 &&
    !dependsOn(inner.args[1], variable)
  ) {
    const [u, m] = inner.args;
    return subtract(u, multiply(m, call("floor", divide(u, m))));
  }
  return inner;
}

/**
 * The continuous antiderivative of an integrand with one ⌊u⌋ (u linear, in
 * any power and beside anything `integrate` can do), or undefined.
 */
export function staircaseIntegral(
  node: Node,
  variable: string,
  integrate: (integrand: Node, variable: string) => Node
): Node | undefined {
  const written = asFloors(node, variable);
  const steps: Node[] = [];
  visit(written, (child) => {
    if (
      child.type === "FunctionCall" &&
      child.callee.symbol === "floor" &&
      child.args.length === 1 &&
      dependsOn(child, variable)
    )
      steps.push(child);
  });
  const [floorCall] = steps;
  if (floorCall?.type !== "FunctionCall") return undefined;
  const [u] = floorCall.args;
  for (const other of steps)
    if (
      other.type !== "FunctionCall" ||
      !sameTree(fold(u), fold(other.args[0]))
    )
      return undefined;
  const line = linearIn(u, variable);
  if (line === undefined) return undefined;
  const slope = evaluate(line.a, {});
  if (!Number.isFinite(slope) || slope === 0) return undefined;

  const stepped = fold(replaceSubtree(written, floorCall, id(N)));
  if (dependsOnStep(stepped, variable)) return undefined;
  const coefficients = coefficientsIn(fold(expand(stepped).node), N, MAX_POWER);
  if (coefficients === undefined) return undefined;

  // xₖ, where u = k.
  const at = fold(divide(subtract(id(K), line.b), line.a));
  const pieces: Node[] = [];
  const jumps: Node[] = [];
  coefficients.forEach((c, j) => {
    const folded = fold(c);
    if (folded.type === "Constant" && folded.value === 0) return;
    const C = integrate(folded, variable);
    pieces.push(multiply(power(id(N), number(j)), C));
    if (j === 0) return;
    const rise = subtract(
      power(id(K), number(j)),
      power(subtract(id(K), number(1)), number(j))
    );
    jumps.push(multiply(rise, replaceIdentifier(C, variable, at)));
  });
  if (!pieces.length) return undefined;

  let F: Node = pieces.reduce((total, piece) => add(total, piece));
  if (jumps.length) {
    const D = fold(expand(jumps.reduce((t, piece) => add(t, piece))).node);
    let S: Node;
    try {
      S = fold(sumInClosedForm(D, K, 1, id(N)).value);
    } catch {
      return undefined;
    }
    // The difference equation at every whole n, not only n ≥ 1.
    for (let n = -3; n <= 4; n++) {
      const value = (m: number) => evaluate(S, { [N]: m });
      const want = evaluate(D, { [K]: n });
      const got = value(n) - value(n - 1);
      if (!(Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want))))
        return undefined;
    }
    F = subtract(F, S);
  }
  return fold(replaceIdentifier(F, N, floorCall));
}

/** Whether the variable is still inside a step after ⌊u⌋ became n. */
function dependsOnStep(node: Node, variable: string): boolean {
  let found = false;
  visit(node, (child) => {
    if (
      child.type === "FunctionCall" &&
      ["floor", "ceil", "round", "mod", "sign"].includes(child.callee.symbol) &&
      dependsOn(child, variable)
    )
      found = true;
  });
  return found;
}
