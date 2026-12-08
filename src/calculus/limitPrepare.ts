/**
 * A limit row written in forms the expansion reads (multiseries.ts):
 * ⁿ√u as u^{1/n}, log_b u as ln u/ln b, and a sum, product or integral
 * whose end is the limit variable by its exact closed form —
 * Σ 1/k = ψ(N + 1) + γ, ∏ k = N!, ∏ f(k) = e^{Σ ln f(k)}, ∫₀¹ xⁿ dx = 1/(n + 1).
 * Nothing here is an approximation: the expansion supplies the asymptotics,
 * Stirling's and the digamma series included, to whatever order it needs.
 */
import {
  call,
  dependsOn,
  divide,
  fold,
  number,
  power,
  replaceIdentifier,
  subtract,
  type Node,
} from "../symbolic";
import type { Bound } from "./definite";
import { sumInClosedForm } from "./summation";
import { closedSumOrProduct } from "./discreteSums";
import { assumingGenericExponents, integrate } from "./integrate";

// ---- preparing -------------------------------------------------------------------

export function prepareForLimit(node: Node, v: string, at: Bound): Node {
  const toInfinity = at.kind === "infinite" && at.sign > 0;
  const walk = (n: Node): Node => {
    switch (n.type) {
      case "Negative":
        return { ...n, arg: walk(n.arg) };
      case "BinaryOperator":
        return { ...n, left: walk(n.left), right: walk(n.right) };
      case "Factorial":
        return { ...n, arg: walk(n.arg) };
      case "FunctionCall": {
        const args = n.args.map(walk);
        const name = n.callee.symbol;
        if (name === "nthroot" && args.length === 2)
          return power(args[0], divide(number(1), args[1]));
        if (name === "logbase" && args.length === 2)
          return divide(call("ln", args[0]), call("ln", args[1]));
        return { ...n, args };
      }
      case "RepeatedOperator":
        if (toInfinity && dependsOn(n.end, v)) {
          const done = sumOrProduct(n);
          if (done) return walk(done);
        }
        return n;
      case "Integral":
        if (dependsOn(n.integrand, v) && n.differential.symbol !== v) {
          const done = definiteInParameter(n);
          if (done) return walk(done);
        }
        return n;
      default:
        return n;
    }
  };
  return walk(node);
}

function sumOrProduct(
  n: Extract<Node, { type: "RepeatedOperator" }>
): Node | undefined {
  const k = n.index.symbol;
  const start = fold(n.start);
  if (start.type !== "Constant" || !Number.isInteger(start.value))
    return undefined;
  const a = start.value;
  const name = n.name === "Product" ? "Product" : "Sum";
  const closed = closedSumOrProduct(name, n.expression, k, a, n.end);
  if (closed) return closed;
  if (name === "Product") return undefined;
  try {
    return sumInClosedForm(fold(n.expression), k, a, n.end).value;
  } catch {
    return undefined;
  }
}

/** ∫_a^b f(t, n) dt with n a letter: the antiderivative, evaluated. */
function definiteInParameter(
  n: Extract<Node, { type: "Integral" }>
): Node | undefined {
  const t = n.differential.symbol;
  try {
    const F = assumingGenericExponents(() => integrate(n.integrand, t));
    const at = (b: Node) => {
      const value = fold(replaceIdentifier(F, t, b));
      // 0^{n+1} at the lower end, n growing: 0.
      return zeroPowers(value);
    };
    return fold(subtract(at(n.end), at(n.start)));
  } catch {
    return undefined;
  }
}

function zeroPowers(n: Node): Node {
  if (
    n.type === "BinaryOperator" &&
    n.name === "Exponent" &&
    n.left.type === "Constant" &&
    n.left.value === 0
  )
    return number(0);
  if (n.type === "BinaryOperator")
    return fold({ ...n, left: zeroPowers(n.left), right: zeroPowers(n.right) });
  if (n.type === "Negative") return fold({ ...n, arg: zeroPowers(n.arg) });
  return n;
}
