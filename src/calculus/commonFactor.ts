/**
 * A factor every term of a denominator shares, taken out of the sum:
 * x + x√(ln x) is x(1 + √(ln x)).
 *
 * The integrator's substitutions look for g′(x) as a factor, and the 1/x
 * that makes u = ln x work was hidden inside the sum, so
 * (ln x + √(ln x))/(x + x√(ln x)) was refused while the same quotient
 * written over x(1 + √(ln x)) came back as (2/3)(ln x)^{3/2} (dailyintegral,
 * easy, 2026-12-07). Factoring out is an identity, so this can only cost a
 * refusal elsewhere, never a wrong answer.
 */
import {
  fold,
  mapChildNodes,
  multiply,
  number,
  rebuildSum,
  sameTree,
  topLevelTerms,
  type Node,
} from "../symbolic";

/** The factors of a product, flattened; a lone node is its own factor. */
function factorsOf(node: Node): Node[] {
  if (node.type === "BinaryOperator" && node.name === "Multiply")
    return [...factorsOf(node.left), ...factorsOf(node.right)];
  return [node];
}

const product = (list: readonly Node[]): Node =>
  list.length === 0
    ? number(1)
    : list.slice(1).reduce<Node>((a, f) => multiply(a, f), list[0]);

/** `sum` with the factors every term shares taken out, or undefined. */
function factorSum(sum: Node): Node | undefined {
  const terms = topLevelTerms(sum);
  if (terms.length < 2) return undefined;
  const lists = terms.map(({ term }) => factorsOf(term));
  const common: Node[] = [];
  for (const candidate of lists[0]) {
    if (candidate.type === "Constant") continue;
    if (lists.every((l) => l.some((f) => sameTree(f, candidate)))) {
      common.push(candidate);
      for (const l of lists)
        l.splice(
          l.findIndex((f) => sameTree(f, candidate)),
          1
        );
    }
  }
  if (common.length === 0) return undefined;
  const rest = rebuildSum(
    terms.map(({ negated }, i) => ({ value: product(lists[i]), negated }))
  );
  return multiply(product(common), rest);
}

/** Every denominator with its shared factor taken out; `node` when none. */
export function factorDenominators(node: Node): Node {
  const inner = mapChildNodes(node, factorDenominators);
  if (inner.type !== "BinaryOperator" || inner.name !== "Divide") return inner;
  const below = factorSum(inner.right);
  return below === undefined ? inner : { ...inner, right: below };
}

/** The integrand with its denominators factored, or undefined if unchanged. */
export function withDenominatorsFactored(node: Node): Node | undefined {
  const out = factorDenominators(node);
  return out === node ? undefined : fold(out);
}
