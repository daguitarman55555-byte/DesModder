import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals, parseLatex } from "../../../text-mode-core";
import { compileEquation } from "./equation";
import {
  numberLatex,
  parseSolveQuery,
  parseValueQuery,
  rootsOf,
  solutionAt,
  SOLUTION_NAME,
} from "./values";
import { evaluate } from "../../symbolic";

test("value rows are y(c) and y′(c), never conditions or products", () => {
  expect(parseValueQuery(String.raw`y\left(3\right)`)).toEqual({
    dependent: "y",
    order: 0,
    argLatex: "3",
  });
  expect(
    parseValueQuery(String.raw`y''\left(\tan\left(1\right)\right)`)
  ).toEqual({
    dependent: "y",
    order: 2,
    argLatex: String.raw`\tan\left(1\right)`,
  });
  expect(parseValueQuery(String.raw`y\left(0\right)=1`)).toBeUndefined();
  expect(parseValueQuery(String.raw`y\left(x<2\right)`)).toBeUndefined();
  expect(
    parseValueQuery(String.raw`y\left(1\right)\left(2\right)`)
  ).toBeUndefined();
  expect(numberLatex(1e-20)).toBe(String.raw`1\times10^{-20}`);
  expect(numberLatex(2.5)).toBe("2.5");
});

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const equation = (s: string) => {
  const eq = compileEquation(s, cfg);
  if (!eq) throw Error(`Not an ODE: ${s}`);
  return eq;
};

test("y' = y from y(0) = 1 is e at 1", () => {
  const r = solutionAt(equation("y'=y"), 0, [1], 1);
  expect("value" in r && r.value).toBeCloseTo(Math.E, 10);
});

test("y'' = -y: sin at 2, and its derivative cos", () => {
  const eq = equation("y''=-y");
  const y = solutionAt(eq, 0, [0, 1], 2);
  const dy = solutionAt(eq, 0, [0, 1], 2, 1);
  expect("value" in y && y.value).toBeCloseTo(Math.sin(2), 10);
  expect("value" in dy && dy.value).toBeCloseTo(Math.cos(2), 10);
});

// dailyintegral's problem. With u = ln y and x = tan θ the equation is
// u_θθ + 2u³ = 0, u(0) = 0, u′(0) = 1, so u = sl θ, the lemniscate sine,
// which is 1 at θ = ϖ/2 = Γ(¼)²/(4√(2π)). So y = e at x = tan(ϖ/2).
test("y(tan(Γ²(¼)/(4√(2π)))) = e for the screenshot's equation", () => {
  const eq = equation(
    String.raw`\left(1+x^{2}\right)^{2}\left(yy''-\left(y'\right)^{2}\right)+2x\left(1+x^{2}\right)yy'+2y^{2}\ln\left(y\right)^{3}=0`
  );
  // Γ(¼) = 3.6256099082219083119…
  const gammaQuarter = 3.625609908221908;
  const halfVarpi = gammaQuarter ** 2 / (4 * Math.sqrt(2 * Math.PI));
  const r = solutionAt(eq, 0, [1, 1], Math.tan(halfVarpi));
  if (!("value" in r)) throw Error(r.reason);
  expect(Math.abs(r.value - Math.E)).toBeLessThan(1e-8);
  expect(r.error).toBeLessThan(1e-7);
  // There y′ = 0: the curve's highest point.
  const dy = solutionAt(eq, 0, [1, 1], Math.tan(halfVarpi), 1);
  expect("value" in dy && Math.abs(dy.value)).toBeLessThan(1e-7);
});

describe("equation rows in f(x), solved for x", () => {
  const L = String.raw;
  const row = L`-\frac{f\left(x\right)}{e^{i\pi}}=\sqrt{\frac{e}{7}}\sin\left(\sqrt{\frac{7}{4}}\right)+\frac{1}{2}`;

  test("dailyintegral's easy DE: e^{iπ} is −1, f(x) the solution, x = 1", () => {
    const residual = parseSolveQuery(row, "f", "x");
    expect(residual).toBeDefined();
    const calc = window.Desmos.GraphingCalculator(
      document.getElementById("graph-container")!
    );
    const cfg = buildConfigFromGlobals(window.Desmos, calc);
    const node = parseLatex(cfg, residual!);
    // f = ½ + e^{x/2} sin(√7 x/2)/√7, the exact solution.
    const f = (x: number) =>
      0.5 + (Math.exp(x / 2) * Math.sin((Math.sqrt(7) * x) / 2)) / Math.sqrt(7);
    const g = (x: number) => evaluate(node, { x, [SOLUTION_NAME]: f(x) });
    const roots = rootsOf(g, -20, 20).sort((a, b) => Math.abs(a) - Math.abs(b));
    expect(roots[0]).toBeCloseTo(1, 12);
  });

  test("definitions, conditions and other uses of f are not equation rows", () => {
    expect(parseSolveQuery(L`f\left(x\right)=x^{2}`, "f", "x")).toBeUndefined();
    expect(parseSolveQuery(L`f\left(0\right)=1`, "f", "x")).toBeUndefined();
    expect(
      parseSolveQuery(L`f\left(x\right)+f'\left(x\right)=1`, "f", "x")
    ).toBeUndefined();
    expect(parseSolveQuery(L`f\left(x\right)<1`, "f", "x")).toBeUndefined();
    expect(parseSolveQuery(L`\frac{f\left(x\right)}{2}=1`, "f", "x")).toBe(
      L`\frac{q_{dsmodesol}}{2}-\left(1\right)`
    );
  });

  test("a pole is not a root", () => {
    expect(rootsOf((x) => 1 / x, -1, 1.3)).toEqual([]);
    expect(rootsOf((x) => x * x - 2, 0, 3)[0]).toBeCloseTo(Math.SQRT2, 12);
  });
});
