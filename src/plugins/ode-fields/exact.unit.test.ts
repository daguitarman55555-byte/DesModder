import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import {
  compileEquation,
  parseInitialCondition,
  type Definitions,
} from "./equation";
import { exactSolution } from "./exact";
import { traceIVP } from "./integrator";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

/** The plugin's own path: compile the row, trace both ways, then solve. */
function solve(
  ode: string,
  initial: string,
  range = 6,
  { degrees = false, definitions = new Map() as Definitions } = {}
) {
  const eq = compileEquation(ode, cfg, definitions, degrees)!;
  const condition = parseInitialCondition(initial, cfg, definitions)!;
  const slope = (x: number, state: readonly number[]) => {
    const roots = eq.sample(x, state);
    return roots.values.length === 1 ? roots.values[0] : NaN;
  };
  const opts = {
    rtol: 1e-7,
    atol: 1e-9,
    maxStep: range / 80,
    maxSteps: 6000,
    maxMagnitude: 1e4,
    guard: (x: number, state: readonly number[]) =>
      eq.guards(x, state, slope(x, state)),
  };
  const f = (x: number, state: readonly number[]) => [slope(x, state)];
  const halves = [-range, range].map((end) =>
    traceIVP(f, condition.at, [condition.value], condition.at + end, opts)
  );
  return exactSolution(cfg, eq, definitions, condition, halves, degrees);
}

describe("exact solutions through an initial value", () => {
  test("linear: agrees with the trace and the row", () => {
    const result = solve("y'=x-y", "y\\left(0\\right)=1");
    expect(result).toMatchObject({ ok: true, kind: "explicit", unique: true });
    if (!result.ok) return;
    expect(result.latex).toBe("y=x-1+2e^{-x}");
  });

  test("an exact initial point stays exact", () => {
    const result = solve("y'=y", "y\\left(\\pi\\right)=1");
    expect(result.ok && result.latex).toBe("y=e^{x-\\pi}");
  });

  test("a pole ends the interval, and the row says so", () => {
    // y = 1/(1-x): the branch past x = 1 solves y' = y² but not this problem.
    const result = solve("y'=y^{2}", "y\\left(0\\right)=1", 4);
    expect(result).toMatchObject({ ok: true, kind: "explicit" });
    if (!result.ok) return;
    expect(result.latex).toContain("\\left\\{x<1\\right\\}");
  });

  test.each([
    ["y\\left(0\\right)=0", "y=0"],
    ["y\\left(0\\right)=1", "y=1"],
  ])("logistic equilibrium %s is found, not divided away", (initial, latex) => {
    const result = solve("y'=y\\left(1-y\\right)", initial);
    expect(result).toMatchObject({ ok: true, kind: "equilibrium", latex });
  });

  test("y' = cube root of y through the origin is not unique", () => {
    const result = solve("y'=\\sqrt[3]{y}", "y\\left(0\\right)=0");
    // y = 0 is a solution; so are ±(2x/3)^{3/2}, and the diagnostic says so.
    expect(result).toMatchObject({
      ok: true,
      kind: "equilibrium",
      latex: "y=0",
      unique: false,
    });
  });

  test("a smooth equation is unique", () => {
    const result = solve("y'=x-y", "y\\left(0\\right)=1");
    expect(result).toMatchObject({ ok: true, unique: true });
  });

  test("what the solver cannot integrate is reported, not hidden", () => {
    // Away from 0, y' = ∛y is unique, but y^{-1/3} is beyond the integrator.
    // The numerical curve still draws; only the formula is missing.
    const result = solve("y'=\\sqrt[3]{y}", "y\\left(0\\right)=1", 2);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("integrated");
  });

  test("a negative starting value keeps its branch", () => {
    // y dy = x dx gives y² = x² + C; through (0, -2) the answer is the lower
    // half. Whatever form it comes back in, it has passed the trace check.
    const result = solve("y'=\\frac{x}{y}", "y\\left(0\\right)=-2", 3);
    expect(result.ok).toBe(true);
  });

  test("parameters from other rows are used", () => {
    const definitions: Definitions = new Map([
      ["k", { args: [], body: { type: "Constant", value: 3 } }],
    ]);
    const result = solve("y'=ky", "y\\left(0\\right)=2", 1, { definitions });
    expect(result.ok && result.latex).toBe("y=2e^{3x}");
  });

  test.each([
    ["\\left(y'\\right)^{2}=y", "y\\left(0\\right)=1", "linear"],
    ["y'=\\sin\\left(xy\\right)", "y\\left(0\\right)=1", ""],
  ])("%s is refused rather than guessed", (ode, initial, reason) => {
    const result = solve(ode, initial, 2);
    expect(result.ok).toBe(false);
    if (!result.ok && reason) expect(result.reason).toContain(reason);
  });

  test("degree mode is refused", () =>
    expect(
      solve("y'=\\sin\\left(x\\right)", "y\\left(0\\right)=1", 2, {
        degrees: true,
      }).ok
    ).toBe(false));
});
