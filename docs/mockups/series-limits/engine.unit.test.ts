import "../../../src/tests/run_calc_for_tests";
import { init, solve } from "./engine.ts";
import { buildConfigFromGlobals, parseLatex } from "../../../text-mode-core";
import { evaluate } from "../../../src/symbolic";
const cases = require("./cases.json");
const c = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
init(window.Desmos, c);
const cfg = buildConfigFromGlobals(window.Desmos, c);
test.each(cases)("$name", ({ latex, rows, value, contains, name }) => {
  const r = solve(latex, rows);
  expect(r?.label).toBe("Exact");
  if (contains) expect(r?.answer).toContain(contains);
  if (value !== undefined) {
    const expected =
      name === "dilog-derivative"
        ? (72 * (1 - Math.log(2))) /
          (12 + Math.PI ** 2 - 6 * Math.log(2) ** 2) ** 2
        : value;
    expect(evaluate(parseLatex(cfg, r!.answer), {})).toBeCloseTo(expected, 10);
  }
});
test("unknown sums do not acquire a proof from samples", () =>
  expect(
    solve(String.raw`\sum_{n=1}^{\infty}\sin\left(n^{n}\right)`)?.label
  ).toBe("Undecided"));
test("negative powers of zero are undefined", () =>
  expect(solve(String.raw`\sum_{n=-1}^{\infty}0^{n}`)?.label).toBe(
    "Undecided"
  ));
test("ordinary expressions remain native", () =>
  expect(solve("y=x^{2}")).toBeUndefined());
test("unmatched ODE data does not trigger the theorem", () =>
  expect(
    solve(cases[11].latex, [cases[11].rows[0], "y(1)=1"])?.answer
  ).not.toBe("1"));
