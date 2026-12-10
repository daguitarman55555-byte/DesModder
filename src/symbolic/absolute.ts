/**
 * Products with an absolute value in them, simplified by the one identity
 * that holds for every real u: u^{2k} = |u|^{2k}.
 *
 * Where a product has |u| in it, each whole power of u beside it is split
 * into |u|^{2k} and at most one u, the powers of |u| are added, and an even
 * total is written back as a power of u. So the derivatives of
 * absolute values come out as a course writes them:
 *
 *   x·x/|x| = |x|,   3|x|²·x/|x| = 3x|x|,   |x|² = x²,
 *
 * and x/|x| stays as it is, undefined at 0 as the derivative of |x| is.
 */
import { fold } from "./fold";
import {
  binop,
  mapChildNodes,
  number,
  quotientFactors,
  sameTree,
  type Node,
} from "./tree";

/**
 * |u| arrives two ways: typed, as a Norm node, and from a rule, as abs(u).
 * Both are read, and written back as the Norm a typed one is, so the fold
 * sees |x| + |x| as twice one thing.
 */
const absArg = (n: Node): Node | undefined =>
  n.type === "Norm"
    ? n.arg
    : n.type === "FunctionCall" &&
        n.callee.symbol === "abs" &&
        n.args.length === 1
      ? n.args[0]
      : undefined;
const norm = (u: Node): Node => {
  const out: Node = { type: "Norm", arg: u };
  return out;
};

/** `node` as base^n with n a whole number, n = 1 for a bare factor. */
function wholePower(node: Node): { base: Node; n: number } {
  if (
    node.type === "BinaryOperator" &&
    node.name === "Exponent" &&
    node.right.type === "Constant"
  ) {
    const n = Number(node.right.value);
    if (Number.isInteger(n)) return { base: node.left, n };
  }
  return { base: node, n: 1 };
}

export function simplifyAbsolutes(node: Node): Node {
  return fold(rewrite(node));
}

function rewrite(node: Node): Node {
  const inner = mapChildNodes(node, rewrite);
  // |u|^{2k} on its own: u^{2k}.
  if (
    inner.type === "BinaryOperator" &&
    inner.name === "Exponent" &&
    absArg(inner.left) !== undefined &&
    inner.right.type === "Constant" &&
    Number(inner.right.value) % 2 === 0
  )
    return binop("Exponent", absArg(inner.left)!, inner.right);
  const single = absArg(inner);
  if (single !== undefined && inner.type === "FunctionCall")
    return norm(single);
  if (
    inner.type !== "BinaryOperator" ||
    (inner.name !== "Multiply" && inner.name !== "Divide")
  )
    return inner;
  const factors: { node: Node; inNumerator: boolean }[] = [];
  quotientFactors(inner, true, factors);
  const powers = factors.map((f) => {
    const { base, n } = wholePower(f.node);
    return { base, n: f.inNumerator ? n : -n, used: false };
  });
  const bases = powers.flatMap((p) => {
    const u = absArg(p.base);
    return u === undefined ? [] : [u];
  });
  if (bases.length === 0) return inner;
  let changed = false;
  let out: Node[] = [];
  let below: Node[] = [];
  const put = (base: Node, n: number) => {
    if (n === 0) return;
    const term =
      Math.abs(n) === 1 ? base : binop("Exponent", base, number(Math.abs(n)));
    (n > 0 ? out : below).push(term);
  };
  const seen: Node[] = [];
  for (const u of bases) {
    if (seen.some((s) => sameTree(s, u))) continue;
    seen.push(u);
    let absN = 0;
    let plainN = 0;
    let plainCount = 0;
    for (const p of powers) {
      if (p.used) continue;
      const inside = absArg(p.base);
      if (inside !== undefined && sameTree(inside, u)) {
        absN += p.n;
        p.used = true;
      } else if (sameTree(p.base, u)) {
        plainN += p.n;
        plainCount++;
        p.used = true;
      }
    }
    // u^m = |u|^{m − r}·u^r with r = m mod 2 in {0, 1}.
    const r = ((plainN % 2) + 2) % 2;
    const total = absN + plainN - r;
    if (plainCount > 0 || total % 2 === 0) changed = true;
    if (total % 2 === 0) put(u, total + r);
    else {
      put(u, r);
      put(norm(u), total);
    }
  }
  if (!changed) return inner;
  // The other factors first: 3x|x|, not 3(x|x|) behind the rest.
  const [mergedOut, mergedBelow] = [out, below];
  [out, below] = [[], []];
  for (const p of powers) if (!p.used) put(p.base, p.n);
  out.push(...mergedOut);
  below.push(...mergedBelow);
  const product = (list: Node[]) =>
    list.length === 0
      ? number(1)
      : list.reduce((a, b) => binop("Multiply", a, b));
  return below.length === 0
    ? product(out)
    : binop("Divide", product(out), product(below));
}
