/**
 * Signs and halves, the way a reader writes them.
 *
 * The tables build an answer term by term — a minus from the imaginary part,
 * another from a derivative in the parameter, a half from a cosine's two
 * exponentials — and fold, which is about structure, leaves them where they
 * landed: −(−2ω)/q, −(−a − b), 0.5(πe^{−|ω|}), |−t|. This puts each minus
 * where it belongs and a decimal half under a bar. It changes only how the
 * answer is written: every rewrite is an identity.
 */
import { binop, call, negative, number, type Node } from "../../symbolic";

const isConstant = (n: Node): n is Node & { type: "Constant"; value: number } =>
  n.type === "Constant";

// The name is a literal in the guard so that a failed test rules out that
// operator only, not every BinaryOperator.
type Op = "Add" | "Subtract" | "Multiply" | "Divide";
const isOp = <N extends Op>(
  n: Node,
  name: N
): n is Node & {
  type: "BinaryOperator";
  name: N;
  left: Node;
  right: Node;
} => n.type === "BinaryOperator" && (n as { name: string }).name === name;

/** Whether the node is written with a leading minus that negate can take off. */
function leadsNegative(n: Node): boolean {
  if (n.type === "Negative") return true;
  if (isConstant(n)) return n.value < 0;
  if (isOp(n, "Multiply") || isOp(n, "Divide")) return leadsNegative(n.left);
  return false;
}

/** Whether every term of a sum carries a minus. */
function allNegative(n: Node): boolean {
  if (isOp(n, "Add")) return allNegative(n.left) && allNegative(n.right);
  if (isOp(n, "Subtract"))
    return allNegative(n.left) && !leadsNegative(n.right);
  return leadsNegative(n);
}

/** −n, written without a double sign where one can go. */
function negate(n: Node): Node {
  if (n.type === "Negative") return (n as { arg: Node }).arg;
  if (isConstant(n)) return number(-n.value);
  if ((isOp(n, "Multiply") || isOp(n, "Divide")) && leadsNegative(n.left))
    return binop(
      (n as { name: "Multiply" | "Divide" }).name,
      negate(n.left),
      n.right
    );
  if (allNegative(n)) {
    if (isOp(n, "Add")) return binop("Add", negate(n.left), negate(n.right));
    if (isOp(n, "Subtract")) return binop("Subtract", negate(n.left), n.right);
  }
  // −(a − b) is b − a.
  if (isOp(n, "Subtract")) return binop("Subtract", n.right, n.left);
  return negative(n);
}

/** 1/k for a whole k between 2 and 100, else undefined. */
function reciprocalInteger(value: number): number | undefined {
  const k = 1 / value;
  return Number.isInteger(Math.round(k)) &&
    Math.abs(k - Math.round(k)) < 1e-12 &&
    Math.round(k) >= 2 &&
    Math.round(k) <= 100
    ? Math.round(k)
    : undefined;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** 4·e·k² as 4 and e·k²: the number at the front of a product. */
function leadingConstant(n: Node): { c: number; rest: Node } | undefined {
  if (!isOp(n, "Multiply")) return undefined;
  if (isConstant(n.left)) return { c: n.left.value, rest: n.right };
  const inner = leadingConstant(n.left);
  return inner && { c: inner.c, rest: binop("Multiply", inner.rest, n.right) };
}

/** a/b, with a whole number in front of a reduced against b: 4x/32 as x/8. */
function quotient(left: Node, right: Node): Node {
  const lead = leadingConstant(left);
  if (
    lead !== undefined &&
    isConstant(right) &&
    Number.isInteger(lead.c) &&
    Number.isInteger(right.value) &&
    right.value > 0
  ) {
    const g = gcd(Math.abs(lead.c), right.value);
    if (g > 1) {
      const c = lead.c / g;
      const d = right.value / g;
      const top = c === 1 ? lead.rest : binop("Multiply", number(c), lead.rest);
      return d === 1 ? top : binop("Divide", top, number(d));
    }
  }
  return binop("Divide", left, right);
}

function rewrite(n: Node): Node {
  if (n.type === "Negative") return negate(rewrite((n as { arg: Node }).arg));
  if (n.type === "BinaryOperator") {
    const op = n as {
      name: "Add" | "Subtract" | "Multiply" | "Divide" | "Exponent";
      left: Node;
      right: Node;
    };
    const left = rewrite(op.left);
    const right = rewrite(op.right);
    // A minus in a numerator goes in front of the bar.
    if (op.name === "Divide")
      return leadsNegative(left)
        ? negate(quotient(negate(left), right))
        : quotient(left, right);
    // 0.5·x as x/2: the half came from (e^{iωt} + e^{−iωt})/2.
    if (op.name === "Multiply" && isConstant(left)) {
      const k = reciprocalInteger(left.value);
      if (k !== undefined) return binop("Divide", right, number(k));
    }
    // a + (−b) as a − b.
    if (op.name === "Add" && leadsNegative(right))
      return binop("Subtract", left, negate(right));
    if (op.name === "Subtract" && leadsNegative(right))
      return binop("Add", left, negate(right));
    return binop(op.name, left, right);
  }
  if (n.type === "FunctionCall") {
    const f = n as { callee: Node; args: Node[] };
    const args = f.args.map(rewrite);
    // |−t| is |t|.
    if (
      f.callee.type === "Identifier" &&
      (f.callee as { symbol: string }).symbol === "abs" &&
      args.length === 1 &&
      leadsNegative(args[0])
    )
      return call("abs", negate(args[0]));
    const rebuilt: Node = { ...(n as Node & { type: "FunctionCall" }), args };
    return rebuilt;
  }
  return n;
}

export function tidySigns(node: Node): Node {
  return rewrite(node);
}
