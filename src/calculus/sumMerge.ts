/**
 * Several Σ written as one, and one Σ split back into functions (Rafael,
 * 2026-12-14: "merge sums, so if you have sum + sum you can write it in
 * just a singular sum, as well as reversing that process to recover
 * functions").
 *
 * Merging is the textbook procedure from series solutions of ODEs:
 *
 *  1. every sum gets the same index;
 *  2. each index is shifted so x appears to the same power in every sum,
 *     Σ_{n≥2} n(n−1)aₙxⁿ⁻² becoming Σ_{k≥0} (k+2)(k+1)a_{k+2}xᵏ;
 *  3. the sums that start lower give up their first terms, written out in
 *     front, until every sum starts at the same index;
 *  4. the terms are added under one Σ, xᵏ factored out.
 *
 * Shifting and peeling change no value, so the merged sum equals the
 * original exactly, term for term. Splitting goes the other way: a Σ of a
 * sum of terms is the sum of the Σ of each, whenever each converges, which
 * {@link splitAndSum} only claims after the summation engine has found
 * (and checked) every part's closed form.
 */
import {
  add,
  constantValue,
  dependsOn,
  fold,
  id,
  identifiersIn,
  multiply,
  negative,
  number,
  power,
  quotientFactors,
  replaceIdentifier,
  sameTree,
  subtract,
  topLevelTerms,
  visit,
  type Node,
} from "../symbolic";
import { coefficientsIn } from "./integrate";
import { SumError, sumInClosedForm, type SumAnswer } from "./summation";

/** One Σ of a row: Σ_{index=start}^{end} term, its sign folded into term. */
export interface SumPiece {
  index: string;
  start: number;
  end: Node | "infinity";
  term: Node;
}

/** The row read as Σ pieces plus whatever else is added to them. */
export interface SumRowParts {
  pieces: SumPiece[];
  /** The terms that are not sums, signs included. */
  rest: Node[];
}

const isSum = (
  node: Node
): node is Extract<Node, { type: "RepeatedOperator" }> =>
  node.type === "RepeatedOperator" && node.name === "Sum";

/**
 * The row's top-level terms, each Σ as a piece (a constant times a Σ
 * too), or undefined when there is no Σ among them.
 */
export function sumPieces(
  tree: Node,
  prepare: (term: Node, index: string) => Node = (t) => t
): SumRowParts | undefined {
  const pieces: SumPiece[] = [];
  const rest: Node[] = [];
  for (const { term, negated } of topLevelTerms(tree)) {
    let node = term;
    let sign = negated;
    if (node.type === "Negative") {
      node = node.arg;
      sign = !sign;
    }
    let factor: Node | undefined;
    if (
      node.type === "BinaryOperator" &&
      node.name === "Multiply" &&
      isSum(node.right) &&
      !identifiersIn(node.left).length
    ) {
      factor = node.left;
      node = node.right;
    }
    if (!isSum(node)) {
      rest.push(negated ? negative(term) : term);
      continue;
    }
    const start = constantValue(fold(node.start));
    if (start === undefined || !Number.isInteger(start)) return undefined;
    const index = node.index.symbol;
    let body = prepare(node.expression, index);
    if (factor) body = multiply(factor, body);
    if (sign) body = negative(body);
    pieces.push({
      index,
      start,
      end:
        node.end.type === "Identifier" && node.end.symbol === "infty"
          ? "infinity"
          : node.end,
      term: body,
    });
  }
  return pieces.length ? { pieces, rest } : undefined;
}

/** The letters of a term other than its index, callees and constants. */
function lettersOf(node: Node, index: string): string[] {
  const callees = new Set<string>();
  visit(node, (child) => {
    if (child.type === "FunctionCall") callees.add(child.callee.symbol);
  });
  return identifiersIn(node).filter(
    (x) =>
      x !== index && !callees.has(x) && x !== "pi" && x !== "e" && x !== "infty"
  );
}

/** term = coefficient·x^{αn+β}, with α and β numbers, or undefined. */
function powerPart(
  term: Node,
  x: string,
  n: string
): { coefficient: Node; alpha: number; beta: number } | undefined {
  const factors: { node: Node; inNumerator: boolean }[] = [];
  quotientFactors(term, true, factors);
  let alpha = 0;
  let beta = 0;
  let top: Node = number(1);
  let bottom: Node = number(1);
  for (const { node, inNumerator } of factors) {
    const sign = inNumerator ? 1 : -1;
    if (!dependsOn(node, x)) {
      if (inNumerator) top = multiply(top, node);
      else bottom = multiply(bottom, node);
      continue;
    }
    let exponent: Node;
    if (node.type === "Identifier" && node.symbol === x) exponent = number(1);
    else if (
      node.type === "BinaryOperator" &&
      node.name === "Exponent" &&
      node.left.type === "Identifier" &&
      node.left.symbol === x &&
      !dependsOn(node.right, x)
    )
      exponent = node.right;
    else return undefined;
    const c = coefficientsIn(exponent, n, 1);
    if (!c || c.length > 2) return undefined;
    const b = constantValue(fold(c[0]));
    const a = c.length > 1 ? constantValue(fold(c[1])) : 0;
    if (a === undefined || b === undefined) return undefined;
    alpha += sign * a;
    beta += sign * b;
  }
  return {
    coefficient: fold(multiply(top, power(bottom, number(-1)))),
    alpha,
    beta,
  };
}

/** The result of merging: peeled terms in front, then one Σ. */
export interface Merged {
  /** The terms written out, already added up (0 when none). */
  front: Node;
  index: string;
  start: number;
  end: Node | "infinity";
  term: Node;
}

/** The whole merged expression, rest and front and Σ, as one tree. */
export function mergedTree(merged: Merged, rest: Node[]): Node {
  const repeated: Extract<Node, { type: "RepeatedOperator" }> = {
    type: "RepeatedOperator",
    name: "Sum",
    index: id(merged.index),
    start: number(merged.start),
    end: merged.end === "infinity" ? id("infty") : merged.end,
    expression: merged.term,
  };
  const sum: Node = repeated;
  const front = [...rest, merged.front].reduce<Node | undefined>(
    (total, t) => (constantValue(t) === 0 ? total : total ? add(total, t) : t),
    undefined
  );
  return front ? add(front, sum) : sum;
}

/**
 * The pieces as one Σ, or undefined when they cannot be: two finite sums
 * with different upper bounds, say, or powers of x that no whole shift
 * lines up. A single piece is returned as it is.
 */
export function mergeSums(pieces: SumPiece[]): Merged | undefined {
  if (!pieces.length) return undefined;
  const [first] = pieces;
  const infinite = first.end === "infinity";
  for (const p of pieces) {
    if ((p.end === "infinity") !== infinite) return undefined;
    if (!infinite && !sameTree(p.end as Node, first.end as Node))
      return undefined;
  }
  // One index for all, not a letter any term already uses.
  const used = new Set(pieces.flatMap((p) => lettersOf(p.term, p.index)));
  const index = [first.index, "n", "k", "m", "j"].find((c) => !used.has(c));
  if (index === undefined) return undefined;
  let aligned = pieces.map((p) => ({
    start: p.start,
    term: replaceIdentifier(p.term, p.index, id(index)),
    coefficient: undefined as Node | undefined,
  }));
  // Shifting the index changes a finite sum's top as well; only series
  // are shifted.
  const letters = [...used];
  let exponent: { alpha: number; beta: number } | undefined;
  if (infinite && letters.length === 1 && pieces.length > 1) {
    const [x] = letters;
    const parts = aligned.map((p) => powerPart(p.term, x, index));
    const [p0] = parts;
    if (
      p0 &&
      p0.alpha !== 0 &&
      parts.every(
        (p) =>
          p &&
          p.alpha === p0.alpha &&
          Number.isInteger((p.beta - p0.beta) / p0.alpha)
      )
    ) {
      // x^{αk+β} with 0 ≤ β < |α|: x^k when α = 1, as a textbook writes
      // it, whatever powers the sums had.
      const step = Math.abs(p0.alpha);
      const beta = ((p0.beta % step) + step) % step;
      exponent = { alpha: p0.alpha, beta };
      aligned = aligned.map((p, i) => {
        const shift = (parts[i]!.beta - beta) / p0.alpha;
        const back = (node: Node) =>
          fold(
            replaceIdentifier(node, index, subtract(id(index), number(shift)))
          );
        return {
          start: p.start + shift,
          term: back(p.term),
          coefficient: back(parts[i]!.coefficient),
        };
      });
    }
  }
  const start = Math.max(...aligned.map((p) => p.start));
  // The first terms of the sums that start lower, written out.
  let front: Node = number(0);
  for (const p of aligned)
    for (let k = p.start; k < start; k++)
      front = add(front, replaceIdentifier(p.term, index, number(k)));
  const k = id(index);
  const term = exponent
    ? multiply(
        fold(
          aligned.map((p) => p.coefficient!).reduce((total, c) => add(total, c))
        ),
        power(
          id(letters[0]),
          fold(add(multiply(number(exponent.alpha), k), number(exponent.beta)))
        )
      )
    : fold(aligned.map((p) => p.term).reduce((total, t) => add(total, t)));
  return { front: fold(front), index, start, end: first.end, term };
}

/** A piece's closed form, or undefined. */
function closedForm(piece: SumPiece): SumAnswer | undefined {
  try {
    return sumInClosedForm(piece.term, piece.index, piece.start, piece.end);
  } catch (error) {
    if (error instanceof SumError) return undefined;
    throw error;
  }
}

/** The closed forms of several pieces added, or undefined if one has none. */
export function sumPiecesClosed(
  pieces: SumPiece[]
): { value: Node; answers: SumAnswer[] } | undefined {
  const answers: SumAnswer[] = [];
  for (const piece of pieces) {
    const answer = closedForm(piece);
    if (!answer) return undefined;
    answers.push(answer);
  }
  return {
    value: fold(
      answers.map((a) => a.value).reduce((total, v) => add(total, v))
    ),
    answers,
  };
}

/**
 * Σ (a + b + …) as Σ a + Σ b + …, each summed in closed form; undefined
 * unless the term has two or more parts and every part sums.
 */
export function splitAndSum(
  piece: SumPiece
): { parts: SumPiece[]; value: Node; answers: SumAnswer[] } | undefined {
  const terms = topLevelTerms(piece.term);
  if (terms.length < 2) return undefined;
  const parts = terms.map(({ term, negated }) => ({
    ...piece,
    term: negated ? negative(term) : term,
  }));
  const closed = sumPiecesClosed(parts);
  return closed && { parts, ...closed };
}
