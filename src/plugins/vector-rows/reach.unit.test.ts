/**
 * Integrals and derivatives rows reached once they could not: repeated
 * integration written dxⁿ, the fundamental theorem under d/dx, steps,
 * periodic bars, and special functions integrated by parts.
 */
import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import { definitionsOf, readCalculusRow, workOutCalculus } from "./calculus";
import { rewriteTyped } from "./syntax";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const L = String.raw;
const result = (latex: string) =>
  workOutCalculus(readCalculusRow(latex)!, definitionsOf([]), cfg);

describe("rows that reach further", () => {
  test.each([
    // ∫ f dxⁿ: n integrations, a constant from each.
    [L`\int\sin x dx^{2}`, L`-\sin\left(x\right)+C_{1}x+C_{2}`],
    [
      L`\int\operatorname{erf}\left(x\right)dx^{2}`,
      L`\frac{\left(2x^{2}+1\right)\operatorname{erf}\left(x\right)}{4}+\frac{x\exp\left(-x^{2}\right)}{2\sqrt{\pi}}+C_{1}x+C_{2}`,
    ],
    // d/dx ∫: the fundamental theorem, with the chain rule on a bound.
    [
      L`\frac{d}{dx}\left(\int_{ }^{ }\left|\tan\left(x\right)\right|dx\right)`,
      L`\left|\tan\left(x\right)\right|`,
    ],
    [
      L`\frac{d}{dx}\int_{0}^{x^{2}}\sin\left(t^{2}\right)dt`,
      L`2\sin\left(x^{4}\right)x`,
    ],
    // Steps, by summation by parts.
    [
      L`\int x\operatorname{floor}\left(x\right)dx`,
      L`\frac{\left(6x^{2}-1\right)\operatorname{floor}\left(x\right)}{12}-\frac{\left(\operatorname{floor}\left(x\right)\right)^{3}}{6}-\frac{\left(\operatorname{floor}\left(x\right)\right)^{2}}{4}+C`,
    ],
    [L`\int_{0}^{3}x\operatorname{floor}\left(x\right)dx`, L`\frac{13}{2}`],
    // A periodic |g|: whole periods counted, the rest from a root.
    [
      L`\int\left|\sin\left(x\right)\cos\left(x\right)\right|dx`,
      L`\frac{\operatorname{floor}\left(\frac{2x}{\pi}\right)}{2}+\frac{\left(\sin\left(\operatorname{mod}\left(x,\frac{\pi}{2}\right)\right)\right)^{2}}{2}+C`,
    ],
    [
      L`\int_{0}^{2\pi}\left|\sin\left(x\right)\cos\left(x\right)\right|dx`,
      "2",
    ],
    // Special functions by parts.
    [
      L`\int\operatorname{Ti}_{2}\left(x\right)dx`,
      L`\operatorname{Ti}_{2}\left(x\right)x-x\arctan\left(x\right)+\frac{\ln\left(x^{2}+1\right)}{2}+C`,
    ],
  ])("%s", (row, want) => expect(result(row).latex).toBe(want));

  test.each([
    L`\int\operatorname{mod}\left(x,1\right)dx`,
    L`\int x\operatorname{ceil}\left(2x\right)dx`,
    L`\int e^{x}\operatorname{floor}\left(x\right)dx`,
    L`\int\left|\sin x+\cos x\right|dx`,
    L`\int\operatorname{Li}_{2}\left(x\right)dx`,
    L`\int\operatorname{Li}_{3}\left(x\right)dx`,
  ])("%s is symbolic", (row) => expect(result(row).label).toBe("Symbolic"));
});

describe("a vector needs no name", () => {
  test.each([
    ["<1,2>", L`\left\langle 1,2\right\rangle`],
    ["u=<1,2>", L`u=\left\langle 1,2\right\rangle`],
    ["x<1,y>2", "x<1,y>2"],
  ])("%s", (typed, want) => expect(rewriteTyped(typed)).toBe(want));
});
