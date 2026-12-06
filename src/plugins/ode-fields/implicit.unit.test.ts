import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import { compileEquation } from "./equation";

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
