import "../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals } from "../../text-mode-core";
import { evaluate } from "../symbolic";
import { forTesting, solvePDE } from "./pdeExact";

// The benchmark's PDEs (docs/coverage/problems/benchmark.cjs), and for each
// general method a few equations of its kind that are not the benchmark's,
// so a method is tested as a method and not as one answer.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const benchmark = require("../../docs/coverage/problems/benchmark.cjs") as {
  id: string;
  rows: string[];
  check: {
    kind: string;
    vars?: string[];
    t0?: number;
    domain?: [number, number][];
    exact: (x: number, t: number) => number;
  };
}[];

const L = String.raw;
const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

function rowsOf(rows: readonly string[]) {
  const values: Record<string, number> = {};
  const rest: string[] = [];
  for (const row of rows) {
    const m = /^([a-zA-Z])=(-?\d+(?:\.\d+)?)$/.exec(row);
    if (m) values[m[1]] = Number(m[2]);
    else rest.push(row);
  }
  const [equation, ...data] = rest;
  return { equation, data, values };
}

/** The method that solved it, by the start of its description. */
function solved(rows: string[], exact: (x: number, t: number) => number) {
  const answer = solvePDE(cfg, rowsOf(rows));
  for (const x of [0.4, 0.9, 1.7])
    for (const t of [0.15, 0.45])
      expect(evaluate(answer.value, { x, t })).toBeCloseTo(exact(x, t), 7);
  return answer.method;
}

/** A method by a word of its description. */
const method = (word: string) =>
  forTesting.methods.find(([m]) => m.includes(word))!;

const { asinh, exp, log, sin, cos, sqrt } = Math;

describe("benchmark PDEs", () => {
  for (const p of benchmark.filter((b) => /^bm-P0[56]$/.test(b.id)))
    test(p.id, () => {
      const answer = solvePDE(cfg, rowsOf(p.rows));
      const [xn, tn] = p.check.vars ?? ["x", "t"];
      const [lo, hi] = p.check.domain?.[1] ?? [0.1, 1.1];
      for (const x of [0.3, 0.9, 1.7])
        for (const f of [0.2, 0.5]) {
          const t = lo + f * (hi - lo);
          expect(evaluate(answer.value, { [xn]: x, [tn]: t })).toBeCloseTo(
            p.check.exact(x, t),
            7
          );
        }
    });
});

describe("Liouville's change of variable", () => {
  test("heat in arsinh x on polynomial data", () => {
    // Krylov finds this one too, in x; either way it is the same answer.
    solved(
      [
        L`u_{t}=\left(1+x^{2}\right)u_{xx}+xu_{x}`,
        L`u\left(x,0\right)=\operatorname{arcsinh}\left(x\right)^{2}`,
      ],
      (x, t) => asinh(x) ** 2 + 2 * t
    );
  });
  test("a constant drift is left for the methods in X", () => {
    // a = x², b = 2x: drift (2x − x)/x = 1, so U_t = U_XX + U_X in ln x.
    solved(
      [
        L`u_{t}=x^{2}u_{xx}+2xu_{x}`,
        L`u\left(x,0\right)=\ln\left(x\right)^{2}`,
      ],
      (x, t) => (log(x) + t) ** 2 + 2 * t
    );
  });
  test("a wave in arsinh x", () => {
    const m = solved(
      [
        L`u_{tt}=\left(1+x^{2}\right)u_{xx}+xu_{x}`,
        L`u\left(x,0\right)=\sin\left(\operatorname{arcsinh}\left(x\right)\right)`,
      ],
      (x, t) => sin(asinh(x)) * cos(t)
    );
    expect(m).toMatch(/Liouville|Krylov|d'Alembert/);
  });
  test("a damped wave keeps its γ", () => {
    solved(
      [
        L`u_{tt}+2u_{t}=4\left(1+x^{2}\right)u_{xx}+4xu_{x}`,
        L`u\left(x,0\right)=\sin\left(\operatorname{arcsinh}\left(x\right)\right)`,
        L`u_{t}\left(x,0\right)=-\sin\left(\operatorname{arcsinh}\left(x\right)\right)`,
      ],
      // T'' + 2T' + 4T = 0, T(0) = 1, T'(0) = −1: e^{−t}cos(√3 t).
      (x, t) => sin(asinh(x)) * exp(-t) * cos(sqrt(3) * t)
    );
  });
  test("a drift that is not constant is refused", () => {
    const [, liouville] = method("Liouville");
    const p = forTesting.readProblem(
      cfg,
      rowsOf([
        L`u_{t}=\left(1+x^{2}\right)u_{xx}`,
        L`u\left(x,0\right)=e^{-x^{2}}`,
      ])
    );
    expect(liouville(p)).toBeUndefined();
  });
});
