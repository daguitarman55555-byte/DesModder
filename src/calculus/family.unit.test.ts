import "../tests/run_calc_for_tests";
import { describe, expect, it } from "@jest/globals";
import { buildConfigFromGlobals, parseLatex } from "../../text-mode-core";
import { differentiate, evaluate, fold, toLatex } from "../symbolic";
import { integrateByFamily } from "./family";
import { integrateWithMethod } from "./integrate";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const parse = (s: string) => parseLatex(cfg, s);
const L = String.raw;

/** Letters held at values away from where a family divides by zero. */
const PARAMS = { a: 0.7, b: 1.3, c: 0.4, s: 0.6 };

const CASES = [
  L`x^{2}e^{ax}\sin\left(bx\right)`,
  L`x^{3}e^{ax}`,
  L`xe^{ax}\cos\left(bx+c\right)`,
  L`x^{s}\ln\left(x\right)^{2}`,
  L`\frac{\ln\left(x\right)^{3}}{x}`,
  L`xe^{x}\sin x`,
  L`x^{2}e^{x}\cos x`,
  L`x\ln\left(x\right)^{2}`,
  L`\frac{\ln\left(x\right)}{x^{2}}`,
  L`e^{2x}\sin\left(3x\right)`,
  L`x^{4}\sin\left(2x\right)`,
  L`\left(x^{2}+1\right)e^{-x}`,
];

describe("integrals as members of general families", () => {
  it.each(CASES)("%s", (latex) => {
    const f = parse(latex);
    const F = integrateByFamily(f, "x");
    // eslint-disable-next-line no-console
    console.log(
      latex,
      "\n ",
      F && toLatex(cfg, F.value),
      "\n ",
      F?.family,
      F?.assumes ?? ""
    );
    expect(F).toBeDefined();
    const dF = fold(differentiate(F!.value, "x"));
    for (const x of [0.4, 0.9, 1.7])
      expect(evaluate(dF, { ...PARAMS, x })).toBeCloseTo(
        evaluate(f, { ...PARAMS, x }),
        9
      );
  });

  it("refuses what is not in a family", () => {
    expect(integrateByFamily(parse(L`e^{x^{2}}`), "x")).toBeUndefined();
    expect(integrateByFamily(parse(L`\frac{e^{x}}{x}`), "x")).toBeUndefined();
    expect(integrateByFamily(parse(L`x^{s}e^{x}`), "x")).toBeUndefined();
  });
});

describe("the integrator answers a family with letters by its formula", () => {
  it.each([
    [L`x^{2}e^{ax}\sin\left(bx\right)`],
    [L`x^{3}e^{kx}`],
    [L`x2^{x}`],
    [L`x^{2}\cos\left(\omega x\right)`],
  ])("%s", (latex) => {
    const f = parse(latex);
    const r = integrateWithMethod(f, "x");
    const dF = fold(differentiate(r.value, "x"));
    const at = { a: 0.7, b: 1.3, k: -0.8, omega: 2.1 };
    for (const x of [0.4, 0.9, 1.7])
      expect(evaluate(dF, { ...at, x })).toBeCloseTo(
        evaluate(f, { ...at, x }),
        9
      );
  });
});
