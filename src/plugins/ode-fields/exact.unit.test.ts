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

  test("forcing switched off at x = 1: each side solved, y carried over", () => {
    const result = solve(
      "y'+y=\\left\\{x<1:1,0\\right\\}",
      "y\\left(0\\right)=0",
      3
    );
    expect(result).toMatchObject({ ok: true, kind: "explicit" });
    if (!result.ok) return;
    expect(result.latex).toContain("x<1");
    expect(result.method).toContain("break");
  });

  test("(y′)² = 4y: the principal branch y′ = 2√y is y = x²", () => {
    const eq = compileEquation(
      "\\left(y'\\right)^{2}=4y",
      cfg,
      new Map(),
      false
    )!;
    const condition = parseInitialCondition(
      "y\\left(1\\right)=1",
      cfg,
      new Map()
    )!;
    const roots = eq.sample(1, [1]).values;
    const k = roots.indexOf(Math.max(...roots));
    const f = (x: number, state: readonly number[]) => [
      eq.follow(x, state, 2 * Math.sqrt(Math.max(state[0], 0)), 1),
    ];
    const opts = { rtol: 1e-9, atol: 1e-11, maxStep: 0.05, maxSteps: 4000 };
    const halves = [0.2, 3].map((end) => traceIVP(f, 1, [1], end, opts));
    const result = exactSolution(
      cfg,
      eq,
      new Map(),
      condition,
      halves,
      false,
      roots[k]
    );
    expect(result).toMatchObject({ ok: true, kind: "explicit" });
    if (!result.ok) return;
    expect(result.latex.startsWith("y=x^{2}")).toBe(true);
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

  test("y' = ∛y through (0, 1) is solved", () => {
    // Refused until 2026-12-07, when the evaluator learned nthroot and the
    // trace check could read the integral of y^{-1/3}: y = (2x/3 + 1)^{3/2}.
    const result = solve("y'=\\sqrt[3]{y}", "y\\left(0\\right)=1", 2);
    expect(result.ok).toBe(true);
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

describe("textbook substitutions, with the interval cut where the trace turns stiff", () => {
  const L = String.raw;
  test.each([
    // Bernoulli n = 3: a pole where x + ½ + ½e^{2x} = 0.
    [L`y'+y=xy^{3}`, L`y\left(0\right)=1`, L`\left\{x>-0.639232\right\}`],
    // Homogeneous: the square root ends at x = e^{−2}.
    [
      L`y'=\frac{x^{2}+y^{2}}{xy}`,
      L`y\left(1\right)=2`,
      L`\left\{x>e^{-2}\right\}`,
    ],
    // Homogeneous Riccati: singular at x = 0, a pole at x = 2.
    [
      L`y'=\frac{y^{2}+2xy}{x^{2}}`,
      L`y\left(1\right)=1`,
      L`\left\{x>0\right\}\left\{x<2\right\}`,
    ],
    [
      L`y'=\frac{x}{y}+\frac{y}{x}`,
      L`y\left(1\right)=1`,
      L`\left\{x>e^{-\frac{1}{2}}\right\}`,
    ],
  ])("%s", (ode, initial, bound) => {
    const result = solve(ode, initial);
    expect(result).toMatchObject({ ok: true, kind: "explicit" });
    if (result.ok) expect(result.latex).toContain(bound);
  });

  test("y′ = sin(x + y) is solved: arctan's branch is kept continuous past u = π", () => {
    expect(solve(L`y'=\sin\left(x+y\right)`, L`y\left(0\right)=0`).ok).toBe(
      true
    );
  });
});
