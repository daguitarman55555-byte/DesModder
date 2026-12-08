/**
 * sin²u + cos²u = 1, used as a normal form rather than a pattern.
 *
 * A sum that is a polynomial in sin u and cos u has one canonical form with
 * every power of sin u below 2: replace sin²u by 1 − cos²u, multiply out,
 * gather like terms. Two forms of the same polynomial reduce to the same
 * thing, so the identity is found wherever it hides — √(sin²t + cos²t + 1)
 * is √2, and 4sin²t + 4cos²t is 4 — without a list of shapes to match.
 * The hyperbolic pair does the same with cosh²u = 1 + sinh²u.
 *
 * The reduced form is kept only where it is shorter: a normal form is for
 * deciding equality, and sin²x alone reads better than 1 − cos²x.
 */
import { expand, tidySums } from "./expand";
import { fold } from "./fold";
import {
  call,
  multiply,
  nodeCount,
  number,
  power,
  subtract,
  add,
  type Node,
} from "./tree";

const REDUCTIONS: Record<string, (u: Node) => Node> = {
  sin: (u) => subtract(number(1), power(call("cos", u), number(2))),
  cosh: (u) => add(number(1), power(call("sinh", u), number(2))),
};

function reducePowers(node: Node): { node: Node; changed: boolean } {
  let changed = false;
  const walk = (n: Node): Node => {
    if (
      n.type === "BinaryOperator" &&
      n.name === "Exponent" &&
      n.left.type === "FunctionCall" &&
      n.left.args.length === 1 &&
      REDUCTIONS[n.left.callee.symbol] &&
      n.right.type === "Constant" &&
      Number.isInteger(n.right.value) &&
      n.right.value >= 2
    ) {
      changed = true;
      const square = REDUCTIONS[n.left.callee.symbol](n.left.args[0]);
      const rest = n.right.value - 2;
      return rest === 0
        ? square
        : multiply(power(n.left, number(rest)), square);
    }
    if (n.type === "BinaryOperator")
      return { ...n, left: walk(n.left), right: walk(n.right) };
    if (n.type === "Negative") return { ...n, arg: walk(n.arg) };
    return n;
  };
  return { node: walk(node), changed };
}

const isSum = (n: Node) =>
  n.type === "BinaryOperator" && (n.name === "Add" || n.name === "Subtract");

/** The expression with every sum put in Pythagorean normal form where shorter. */
export function pythagorean(node: Node): Node {
  const walk = (n: Node): Node => {
    let current: Node = n;
    if (n.type === "BinaryOperator")
      current = { ...n, left: walk(n.left), right: walk(n.right) };
    else if (n.type === "Negative") current = { ...n, arg: walk(n.arg) };
    else if (n.type === "FunctionCall")
      current = { ...n, args: n.args.map(walk) };
    if (!isSum(current)) return current;
    const reduced = reducePowers(current);
    if (!reduced.changed) return current;
    try {
      const normal = fold(tidySums(expand(reduced.node).node));
      return nodeCount(normal) < nodeCount(current) ? normal : current;
    } catch {
      return current;
    }
  };
  return fold(walk(node));
}
