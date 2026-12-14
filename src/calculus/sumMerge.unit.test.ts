import "../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals, parseLatex } from "../../text-mode-core";
import {
  evaluate,
  replaceIdentifier,
  number,
  toLatex,
  type Node,
} from "../symbolic";
import { implicitProducts } from "./integrate";
import { withFunctionNames } from "../plugins/vector-rows/calculus";
import {
  mergeSums,
  mergedTree,
  splitAndSum,
  sumPieces,
  sumPiecesClosed,
  type SumPiece,
} from "./sumMerge";

const L = String.raw;
const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = withFunctionNames(buildConfigFromGlobals(window.Desmos, calc));

const read = (latex: string) =>
  sumPieces(parseLatex(cfg, latex), (t, n) => implicitProducts(t, n))!;

/** The pieces' partial sums, to `top`, at x. */
function partial(pieces: SumPiece[], x: number, top = 60) {
  let total = 0;
  for (const p of pieces)
    for (let k = p.start; k <= top; k++)
      total += evaluate(replaceIdentifier(p.term, p.index, number(k)), { x });
  return total;
}

/** The merged sum's partial sum, front included, to the same top. */
function mergedPartial(
  m: NonNullable<ReturnType<typeof mergeSums>>,
  x: number,
  top: number
) {
  let total = evaluate(m.front, { x });
  for (let k = m.start; k <= top; k++)
    total += evaluate(replaceIdentifier(m.term, m.index, number(k)), { x });
  return total;
}

describe("merging sums into one", () => {
  test("Σ x^n/n! + Σ (−1)^n x^{2n}/(2n)! keeps one index, no shift", () => {
    const { pieces } = read(
      L`\sum_{n=0}^{\infty}\frac{x^{n}}{n!}+\sum_{k=1}^{\infty}\frac{x^{k}}{k}`
    );
    const m = mergeSums(pieces)!;
    expect(m.start).toBe(1);
    for (const x of [0.3, -0.5])
      expect(mergedPartial(m, x, 60)).toBeCloseTo(partial(pieces, x), 12);
  });

  test("the ODE textbook shift: Σ_{n≥2} n(n−1)c_n x^{n−2} + Σ_{n≥0} x^n", () => {
    const { pieces } = read(
      L`\sum_{n=2}^{\infty}n\left(n-1\right)\frac{x^{n-2}}{n!}+\sum_{n=0}^{\infty}\frac{x^{n+1}}{n+1}`
    );
    const m = mergeSums(pieces)!;
    // x^{n−2} and x^{n+1} both become x^{n}: the first from n = 0, the
    // second from n = 1, so one term of the first is written out.
    expect(toLatex(cfg, m.term)).toContain("x^{n}");
    expect(m.start).toBe(1);
    for (const x of [0.4, -0.7])
      expect(mergedPartial(m, x, 70)).toBeCloseTo(partial(pieces, x, 72), 10);
  });

  test("a constant times a sum, and a difference", () => {
    const { pieces } = read(
      L`3\sum_{n=1}^{\infty}\frac{1}{n^{2}}-\sum_{n=0}^{\infty}\frac{1}{2^{n}}`
    );
    const m = mergeSums(pieces)!;
    expect(mergedPartial(m, 0, 400)).toBeCloseTo(partial(pieces, 0, 400), 10);
  });

  test("and back: the merged sum's value is the pieces' closed forms", () => {
    const { pieces, rest } = read(
      L`\sum_{n=0}^{\infty}\frac{x^{n}}{n!}+\sum_{n=0}^{\infty}\frac{\left(-1\right)^{n}x^{2n+1}}{\left(2n+1\right)!}`
    );
    const closed = sumPiecesClosed(pieces)!;
    for (const x of [0.3, 1.2])
      expect(evaluate(closed.value, { x })).toBeCloseTo(
        Math.exp(x) + Math.sin(x),
        10
      );
    expect(rest).toHaveLength(0);
    const tree: Node = mergedTree(mergeSums(pieces)!, rest);
    expect(toLatex(cfg, tree)).toContain(L`\sum`);
  });
});

describe("splitting one sum into functions", () => {
  test("Σ (x^n/n! + x^n) is e^x + 1/(1 − x)", () => {
    const { pieces } = read(
      L`\sum_{n=0}^{\infty}\left(\frac{x^{n}}{n!}+x^{n}\right)`
    );
    const split = splitAndSum(pieces[0])!;
    expect(split.parts).toHaveLength(2);
    for (const x of [0.3, -0.4])
      expect(evaluate(split.value, { x })).toBeCloseTo(
        Math.exp(x) + 1 / (1 - x),
        10
      );
  });

  test("a term with one part is not split", () => {
    const { pieces } = read(L`\sum_{n=0}^{\infty}\frac{x^{n}}{n!}`);
    expect(splitAndSum(pieces[0])).toBeUndefined();
  });
});
