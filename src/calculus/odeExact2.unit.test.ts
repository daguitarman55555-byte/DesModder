import "../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals, parseLatex } from "../../text-mode-core";
import {
  evaluate,
  number,
  replaceIdentifier,
  subtract,
  toLatex,
  type Node,
} from "../symbolic";
import { solveSecondOrder } from "./odeExact2";

import { airy } from "../symbolic/special";

// The coverage catalogue's second-order initial value problems.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const problems = require("../../docs/coverage/problems/odes.cjs") as {
  id: string;
  rows: string[];
  check: { exact?: (x: number) => number };
}[];

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const parse = (s: string) => parseLatex(cfg, s);

/** The row with y″ and y′ as the plugin names them, and its data. */
function read(rows: readonly string[]) {
  const values: Record<string, number> = {};
  const rest = rows.filter((r) => {
    const m = /^([a-zA-Z])=(-?\d+)$/.exec(r);
    if (m) values[m[1]] = Number(m[2]);
    return !m;
  });
  const [eq, a, b] = rest;
  const named = eq.replace(/y''/g, "q_{dsmode2}").replace(/y'/g, "q_{dsmode1}");
  const [l, r] = named.split("=");
  let residual: Node = subtract(parse(l), parse(r));
  for (const [k, v] of Object.entries(values))
    residual = replaceIdentifier(residual, k, number(v));
  const data = (row: string) => {
    const m = /\\left\((.+)\\right\)=(.+)$/.exec(row)!;
    return [evaluate(parse(m[1]), {}), evaluate(parse(m[2]), {})];
  };
  const [x0, y0] = data(a);
  const [xb, y1] = data(b);
  // y(x₁) instead of y′(x₀): a boundary value problem.
  if (!b.startsWith("y'"))
    return { residual, x0, y0, y1: NaN, boundary: { x: xb, y: y1 } };
  return { residual, x0, y0, y1 };
}

/** Ones this cannot solve exactly, and why that is right. */
const REFUSED = new Set<string>([]);

/**
 * Not yet: the integrator cannot do the integral the method needs. Each test
 * expects the refusal, so it fails once the gap closes and should move up.
 */
const GAPS = new Set<string>([]);

const second = problems.filter(
  (p) => p.rows.some((r) => r.includes("y''")) && !REFUSED.has(p.id)
);

describe("second-order catalogue ODEs", () => {
  for (const p of second)
    test(p.id, () => {
      const input = read(p.rows);
      if (GAPS.has(p.id)) {
        expect(() =>
          solveSecondOrder(cfg, {
            ...input,
            names: { x: "x", y: "y", y1: "q_dsmode1", y2: "q_dsmode2" },
          })
        ).toThrow();
        return;
      }
      const { value } = solveSecondOrder(cfg, {
        ...input,
        names: { x: "x", y: "y", y1: "q_dsmode1", y2: "q_dsmode2" },
      });
      for (const dx of [0.05, 0.2, 0.35]) {
        const x = input.x0 + dx;
        const want = p.check.exact?.(x);
        if (want === undefined) continue;
        expect(evaluate(value, { x })).toBeCloseTo(want, 6);
      }
    });
});

describe("constant coefficients written in sliders stay letters", () => {
  const names = { x: "x", y: "y", y1: "q_dsmode1", y2: "q_dsmode2" };
  const L = String.raw;
  const solve = (lhs: string, k: number, y0: number, y1: number) =>
    solveSecondOrder(cfg, {
      residual: parse(lhs),
      names,
      x0: 0,
      y0,
      y1,
      parameters: { k },
    }).value;

  test("y″ + k²y = 0 is cos(kx), live in k", () => {
    const v = solve(L`q_{dsmode2}+k^{2}y`, 3, 1, 0);
    expect(toLatex(cfg, v)).toContain("k");
    for (const x of [0.2, 0.7])
      expect(evaluate(v, { k: 3, x })).toBeCloseTo(Math.cos(3 * x), 10);
  });

  test("y″ − k²y = 0 has the real roots ±k", () => {
    const v = solve(L`q_{dsmode2}-k^{2}y`, 2, 1, 0);
    expect(toLatex(cfg, v)).toContain("k");
    for (const x of [0.2, 0.7])
      expect(evaluate(v, { k: 2, x })).toBeCloseTo(Math.cosh(2 * x), 10);
  });

  test("y″ + 2ky′ + k²y = 0, the double root −k", () => {
    const v = solve(L`q_{dsmode2}+2kq_{dsmode1}+k^{2}y`, 1.5, 1, 0);
    for (const x of [0.2, 0.7])
      expect(evaluate(v, { k: 1.5, x })).toBeCloseTo(
        (1 + 1.5 * x) * Math.exp(-1.5 * x),
        10
      );
  });
});

describe("dailyintegral's second-order DEs", () => {
  const names = { x: "x", y: "y", y1: "q_dsmode1", y2: "q_dsmode2" };
  const L = String.raw;

  test("easy: f″ + 2f = f′ + 1 gives ½ + e^{x/2}sin(√7x/2)/√7, no decimals", () => {
    const residual = subtract(
      parse(L`q_{dsmode2}+2y`),
      parse(L`q_{dsmode1}+1`)
    );
    const r = solveSecondOrder(cfg, {
      residual,
      names,
      x0: 0,
      y0: 0.5,
      y1: 0.5,
    });
    const want = (x: number) =>
      0.5 + (Math.exp(x / 2) * Math.sin((Math.sqrt(7) * x) / 2)) / Math.sqrt(7);
    for (const x of [0.3, 1, 2.2])
      expect(evaluate(r.value, { x })).toBeCloseTo(want(x), 10);
    expect(JSON.stringify(r.value)).not.toMatch(/2\.645/);
  });

  test("medium: y″ + e^{−x}y′ − y = e^{−x}cosh x is exact with μ = eˣ", () => {
    const residual = subtract(
      parse(L`q_{dsmode2}+e^{-x}q_{dsmode1}-y`),
      parse(L`e^{-x}\cosh\left(x\right)`)
    );
    // y″(0) = 0 fixes y′(0) = 2 through the equation.
    const r = solveSecondOrder(cfg, { residual, names, x0: 0, y0: 1, y1: 2 });
    expect(r.method).toMatch(/integrating factor/);
    const h = 1e-4;
    const y = (x: number) => evaluate(r.value, { x });
    for (const x of [0.4, 1.3]) {
      const y1 = (y(x + h) - y(x - h)) / (2 * h);
      const y2 = (y(x + h) - 2 * y(x) + y(x - h)) / (h * h);
      expect(y2 + Math.exp(-x) * y1 - y(x)).toBeCloseTo(
        Math.exp(-x) * Math.cosh(x),
        5
      );
    }
  });
});

describe("a change of the independent variable to Airy's equation", () => {
  const names = { x: "x", y: "y", y1: "q_dsmode1", y2: "q_dsmode2" };
  const L = String.raw;
  // Benchmark O08: s = arsinh x makes it y_ss = s·y.
  const O08 = L`q_{dsmode2}+\frac{x}{1+x^{2}}q_{dsmode1}-\frac{\operatorname{arcsinh}\left(x\right)}{1+x^{2}}y`;

  test("O08 is Ai and Bi of arsinh x, constants in Γ", () => {
    const { value } = solveSecondOrder(cfg, {
      residual: parse(O08),
      names,
      x0: 0,
      y0: 1,
      y1: 0,
    });
    const latex = toLatex(cfg, value);
    expect(latex).toContain("Ai");
    expect(latex).toContain("Bi");
    // Against the Airy functions themselves: π(Bi′(0)Ai(s) − Ai′(0)Bi(s)).
    for (const x of [0.3, 1, 2]) {
      const s = Math.asinh(x);
      const [ai, , bi] = airy(s);
      const want = Math.PI * (0.448288357353826 * ai + 0.258819403792807 * bi);
      expect(evaluate(value, { x })).toBeCloseTo(want, 9);
    }
  });

  test("y″ − x y = 0 from x₀ = 1 is Airy's own equation", () => {
    const { value } = solveSecondOrder(cfg, {
      residual: parse(L`q_{dsmode2}-xy`),
      names,
      x0: 1,
      y0: 2,
      y1: -1,
    });
    const h = 1e-4;
    for (const x of [1.3, 2]) {
      const y = evaluate(value, { x });
      const ypp =
        (evaluate(value, { x: x + h }) -
          2 * y +
          evaluate(value, { x: x - h })) /
        (h * h);
      expect(ypp).toBeCloseTo(x * y, 4);
    }
    expect(evaluate(value, { x: 1 })).toBeCloseTo(2, 9);
  });
});
