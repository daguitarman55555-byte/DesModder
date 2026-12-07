import "../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals } from "../../text-mode-core";
import { evaluate } from "../symbolic";
import { PDEError, solvePDE } from "./pdeExact";

// The coverage catalogue's fifty PDEs, each with a known exact solution.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const problems = require("../../docs/coverage/problems/pdes.cjs") as {
  id: string;
  rows: string[];
  check: {
    vars?: string[];
    domain?: [number, number][];
    exact: (x: number, t: number) => number;
  };
}[];

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

/** A row c = 3 is a number the graph defines; the PDE row has a u_ in it. */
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

/** Ones this cannot solve exactly, and why that is right. */
const REFUSED: Record<string, string> = {};

describe("the catalogue's PDEs", () => {
  for (const p of problems) {
    test(p.id, () => {
      if (REFUSED[p.id]) {
        expect(() => solvePDE(cfg, rowsOf(p.rows))).toThrow(PDEError);
        return;
      }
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
  }
});
