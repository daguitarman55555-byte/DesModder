import "../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals, parseLatex } from "../../text-mode-core";
import {
  differentiate,
  divide,
  evaluate,
  fold,
  negative,
  number,
  replaceIdentifier,
  subtract,
  type Node,
} from "../symbolic";
import { solveBySymmetry } from "./lieSymmetry";
import { firstOrderCandidates } from "./odeExact1";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const problems = require("../../docs/coverage/problems/odes.cjs") as {
  id: string;
  rows: string[];
}[];

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const parse = (s: string) => parseLatex(cfg, s);
const L = String.raw;

/** y′ = f from a row linear in y′, with y′ typed as y'. */
function slopeOf(row: string): Node {
  const [l, r] = row.replace(/y'/g, "p").split("=");
  const R = subtract(parse(l), parse(r));
  const a = fold(differentiate(R, "p"));
  return fold(negative(divide(replaceIdentifier(R, "p", number(0)), a)));
}

/** A candidate that meets the equation and the initial value near x₀. */
function solves(f: Node, x0: number, y0: number, value: Node): boolean {
  const y = (x: number) => evaluate(value, { x });
  if (Math.abs(y(x0) - y0) > 1e-8 * (1 + Math.abs(y0))) return false;
  let finite = 0;
  for (const dx of [-0.2, -0.07, 0.07, 0.2, 0.33]) {
    const x = x0 + dx;
    const h = 1e-5;
    const slope = (y(x + h) - y(x - h)) / (2 * h);
    const want = evaluate(f, { x, y: y(x) });
    if (!Number.isFinite(slope) || !Number.isFinite(want)) continue;
    finite++;
    if (Math.abs(slope - want) > 1e-5 * (1 + Math.abs(want))) return false;
  }
  return finite >= 3;
}

/** The plugin's order: a Lie symmetry, then the substitutions it misses. */
function solve(row: string, x0: number, y0: number) {
  const f = slopeOf(row);
  const lie = solveBySymmetry(f, number(x0), number(y0));
  const candidates = [
    ...(lie?.explicit ? [{ value: lie.explicit, method: lie.method }] : []),
    ...firstOrderCandidates(f, { x: "x", y: "y" }, number(x0), number(y0)),
  ];
  return candidates.find((c) => solves(f, x0, y0, c.value));
}

/** The catalogue rows whose substitution this module is for. */
const CASES: [string, string, number, number][] = [
  ["ode-02 Bernoulli n = 3", L`y'+y=xy^{3}`, 0, 1],
  ["ode-29 Bernoulli n = ½", L`y'-y=x\sqrt{y}`, 0, 1],
  ["ode-38 Bernoulli, variable coefficients", L`xy'+y=x^{3}y^{2}`, 1, 1],
  ["ode-04 homogeneous", L`y'=\frac{x^{2}+y^{2}}{xy}`, 1, 2],
  ["ode-47 homogeneous", L`y'=\frac{x}{y}+\frac{y}{x}`, 1, 1],
  ["ode-41 homogeneous Riccati", L`y'=\frac{y^{2}+2xy}{x^{2}}`, 1, 1],
  ["ode-08 u = x + y", L`y'=\sin\left(x+y\right)`, 0, 0],
  ["ode-27 Riccati with 2/x", L`y'=-y^{2}+\frac{2}{x^{2}}`, 1, 1],
];

describe("first-order rows: a symmetry, or a substitution it misses", () => {
  test.each(CASES)("%s", (_, row, x0, y0) => {
    expect(solve(row, x0, y0)).toBeDefined();
  });
});

describe("dailyintegral, hard DE: ⌊x⌋ in a separable row", () => {
  test("y(1000) = 999/1001, by the telescoping sum of arctangents", () => {
    const row = L`y'=\left(1+y^{2}\right)\arctan\left(\frac{1}{\operatorname{floor}\left(x\right)^{2}+\operatorname{floor}\left(x\right)+1}\right)`;
    const c = solve(row, 1, 0);
    expect(c).toBeDefined();
    expect(evaluate(c!.value, { x: 1000 })).toBeCloseTo(999 / 1001, 12);
    // Between whole numbers too: the part interval is counted.
    expect(evaluate(c!.value, { x: 2.5 })).toBeCloseTo(
      Math.tan(Math.atan(2) - Math.PI / 4 + 0.5 * Math.atan(1 / 7)),
      12
    );
  });
});

test("the catalogue has the rows these name", () => {
  for (const [name] of [...CASES, ["ode-31"]])
    expect(problems.some((p) => name.startsWith(p.id))).toBe(true);
});

test("ode-31 shifted homogeneous: the answer is only implicit, so no explicit y", () => {
  // Moved to X = x + 1, Y = y − 2 it is homogeneous, but ∫(1 − v)/(1 + v²)
  // gives arctan v − ½ln(1 + v²) = ln X + C, which no y = … solves.
  expect(solve(String.raw`y'=\frac{x+y+1}{x-y+3}`, 0, 0)).toBeUndefined();
});
