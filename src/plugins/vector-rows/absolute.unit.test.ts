/**
 * Derivatives and integrals with absolute values, as rows give them: the
 * derivative of |u| as u·u′/|u|, never sgn, and integrals whose bars are
 * powers or inside a logarithm.
 */
import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import { definitionsOf, readCalculusRow, workOutCalculus } from "./calculus";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const L = String.raw;
const answer = (latex: string) =>
  workOutCalculus(readCalculusRow(latex)!, definitionsOf([]), cfg).latex;

describe("absolute values in rows", () => {
  test.each([
    [L`\frac{d}{dx}\left|x\right|`, L`\frac{x}{\left|x\right|}`],
    [L`\frac{d}{dx}\sqrt{x^{2}}`, L`\frac{x}{\left|x\right|}`],
    [L`\frac{d}{dx}\ln\left|x\right|`, L`\frac{1}{x}`],
    [L`\frac{d}{dx}x\left|x\right|`, L`2\left|x\right|`],
    [L`\frac{d}{dx}\left|x\right|^{3}`, L`3x\left|x\right|`],
    [L`\frac{d}{dx}\frac{1}{\left|x\right|}`, L`-\frac{x}{\left|x\right|^{3}}`],
    [
      L`\frac{d}{dx}\left|x^{2}-1\right|`,
      L`\frac{2x\left(x^{2}-1\right)}{\left|x^{2}-1\right|}`,
    ],
    [L`\int\ln\left|x\right|dx`, L`x\ln\left|x\right|-x+C`],
    [L`\int\left|x\right|^{3}dx`, L`\frac{\left|x\right|x^{3}}{4}+C`],
    [L`\int\frac{\left|x\right|}{x}dx`, L`\left|x\right|+C`],
    [L`\int\frac{1}{x}dx`, L`\ln\left|x\right|+C`],
  ])("%s", (row, want) => expect(answer(row)).toBe(want));
});
