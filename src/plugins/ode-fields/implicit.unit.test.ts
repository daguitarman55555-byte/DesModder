import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import { compileEquation, type Equation } from "./equation";
import { traceBranch } from "./implicit-trace";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

const implicit = () => {
  const eq = compileEquation(
    String.raw`\left(y'\right)^{3}+xy'-y=\sin\left(xy'\right)`,
    cfg
  );
  if (!eq) throw Error("not an ODE");
  expect(eq.kind).toBe("bounded-implicit");
  return eq;
};

test("Newton from a nearby slope finds the same root as the search", () => {
  const eq = implicit();
  const { values } = eq.sample(-4, [0.5]);
  expect(values.length).toBeGreaterThan(1);
  for (const root of values) {
    const side = eq.side(-4, [0.5], root);
    expect(eq.follow(-4, [0.5], root + 0.02, side)).toBeCloseTo(root, 9);
    // And a step along x keeps it, as tracing does.
    const next = eq.sample(-3.99, [0.5]).values;
    const near = next.reduce((a, b) =>
      Math.abs(b - root) < Math.abs(a - root) ? b : a
    );
    expect(eq.follow(-3.99, [0.5], root, side)).toBeCloseTo(near, 9);
  }
});

test("neighbouring roots have opposite sides, so Newton never swaps them", () => {
  const eq = implicit();
  const { values } = eq.sample(-4, [0.5]);
  const sides = values.map((r) => eq.side(-4, [0.5], r));
  for (let i = 1; i < sides.length; i++) expect(sides[i]).toBe(-sides[i - 1]);
  // Started between two roots but asked for the first one's side, Newton
  // either lands on it or gives up; it never returns the second.
  const [a, b] = values;
  const got = eq.follow(-4, [0.5], (a + b) / 2, sides[0]);
  if (Number.isFinite(got)) expect(got).toBeCloseTo(a, 9);
});

// The curve ends where it meets something, and says what (implicit-trace.ts).
const opts = {
  rtol: 1e-7,
  atol: 1e-9,
  maxStep: 20 / 160,
  maxSteps: 6000,
  maxMilliseconds: 2000,
  maxMagnitude: 1e4,
};
const traceFrom = (
  eq: Equation,
  at: number,
  y: number,
  p: number,
  to: number
) => {
  const initial = eq.sample(at, [y]).values;
  const branch = initial.findIndex((r) => Math.abs(r - p) < 1e-6);
  expect(branch).toBeGreaterThanOrEqual(0);
  return traceBranch(eq, at, [y], branch, initial, to, opts);
};

test("y(0) = 1 runs into a cusp at x ≈ −1.4284 and ends there", () => {
  const eq = implicit();
  expect(eq.implicitSlope).toBe(true);
  const trace = traceFrom(eq, 0, 1, 1, -10);
  expect(trace.reason).toBe("cusp");
  const end = trace.points.at(-1)!;
  // GPT's slope-chart value, x* = −1.4283915166; at this tolerance the
  // end is within 10⁻⁵, and at 10⁻¹¹ within 2·10⁻⁶.
  expect(end.x).toBeCloseTo(-1.4283915166, 4);
  expect(end.state[0]).toBeCloseTo(0, 5);
  // A few thousand evaluations, not a time limit's worth.
  expect(trace.evaluations).toBeLessThan(5000);
  // Every point is on a solution: x stays monotone, so y(x) is a function.
  for (let i = 1; i < trace.points.length; i++)
    expect(trace.points[i].x).toBeLessThan(trace.points[i - 1].x);
});

test("Clairaut: the line stops where it touches the envelope, never jumps", () => {
  const eq = compileEquation(String.raw`y=xy'+\left(y'\right)^{2}`, cfg)!;
  expect(eq.implicitSlope).toBe(true);
  const left = traceFrom(eq, 0, 1, 1, -6);
  expect(left.reason).toBe("slopes-meet");
  const end = left.points.at(-1)!;
  expect(end.x).toBeCloseTo(-2, 3);
  for (const pt of left.points) expect(pt.state[0]).toBeCloseTo(pt.x + 1, 6);
  // The other way the line meets nothing.
  const right = traceFrom(eq, 0, 1, 1, 6);
  expect(right.reason).toBe("complete");
});

test("an ordinary y′ = f(x, y) is traced as before", () => {
  const eq = compileEquation("y'=y", cfg)!;
  expect(eq.implicitSlope).toBe(false);
  const trace = traceFrom(eq, 0, 1, 1, 2);
  expect(trace.reason).toBe("complete");
  expect(trace.points.at(-1)!.state[0]).toBeCloseTo(Math.exp(2), 5);
});
