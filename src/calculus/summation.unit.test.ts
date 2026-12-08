import "../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals, parseLatex } from "../../text-mode-core";
import { evaluate, toLatex } from "../symbolic";
import { implicitProducts } from "./integrate";
import { withFunctionNames } from "../plugins/vector-rows/calculus";
import { SumError, sumInClosedForm } from "./summation";

// The coverage catalogue's fifty series, each with a reference value.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const problems = require("../../docs/coverage/problems/series.cjs") as {
  id: string;
  rows: string[];
  check: {
    kind: "const" | "fn";
    value?: number;
    vars?: string[];
    points?: number[][];
    domain?: [number, number][];
    ref?: (...xs: number[]) => number;
  };
}[];

const L = String.raw;
const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = withFunctionNames(buildConfigFromGlobals(window.Desmos, calc));

function sum(latex: string) {
  const tree = parseLatex(cfg, latex);
  if (tree.type !== "RepeatedOperator") throw new Error("not a sum");
  const upper =
    tree.end.type === "Identifier" && tree.end.symbol === "infty"
      ? "infinity"
      : tree.end;
  const n = tree.index.symbol;
  return sumInClosedForm(
    implicitProducts(tree.expression, n),
    n,
    evaluate(tree.start, {}),
    upper
  );
}

/** Ones this cannot sum, and why that is right. */
const REFUSED: Record<string, string> = {};

describe("the catalogue's series", () => {
  for (const p of problems) {
    test(p.id, () => {
      if (REFUSED[p.id]) {
        expect(() => sum(p.rows[0])).toThrow(SumError);
        return;
      }
      const answer = sum(p.rows[0]);
      const { check } = p;
      if (check.kind === "const") {
        expect(evaluate(answer.value, {})).toBeCloseTo(check.value!, 8);
        return;
      }
      const vars = check.vars ?? ["x"];
      const [lo, hi] = check.domain?.[0] ?? [-0.5, 0.5];
      const points =
        check.points ?? [0.13, 0.5, 0.82].map((f) => [lo + f * (hi - lo)]);
      for (const xs of points) {
        const bind = Object.fromEntries(vars.map((v, i) => [v, xs[i]]));
        expect(evaluate(answer.value, bind)).toBeCloseTo(check.ref!(...xs), 8);
      }
    });
  }
});

describe("closed forms read as a textbook writes them", () => {
  const shown = (latex: string) => toLatex(cfg, sum(latex).value);
  test("ζ(2k) is a rational multiple of π^{2k}; ζ(3) stays ζ(3)", () => {
    expect(shown(L`\sum_{n=1}^{\infty}\frac{1}{n^{6}}`)).toBe(
      L`\frac{\pi^{6}}{945}`
    );
    expect(shown(L`\sum_{n=1}^{\infty}\frac{1}{n^{3}}`)).toBe(
      L`\zeta\left(3\right)`
    );
  });
  test("Gauss's digamma theorem gathers π√3 and one logarithm", () => {
    expect(shown(L`\sum_{n=0}^{\infty}\frac{\left(-1\right)^{n}}{3n+1}`)).toBe(
      L`\frac{\pi\sqrt{3}}{9}+\frac{\ln\left(2\right)}{3}`
    );
  });
  test("Fourier sums are periodic through mod", () => {
    expect(shown(L`\sum_{n=1}^{\infty}\frac{\sin\left(nx\right)}{n}`)).toBe(
      L`\frac{\pi-\operatorname{mod}\left(x,2\pi\right)}{2}`
    );
  });
  test("a fitted finite sum says it is not proved", () => {
    const a = sum(L`\sum_{k=0}^{n}\operatorname{nCr}\left(n,k\right)^{2}`);
    expect(a.proved).toBe(false);
    expect(sum(L`\sum_{k=1}^{n}k^{3}`).proved).toBe(true);
  });
});

describe("Bessel's series, the ₀F₁", () => {
  test("Σ1/(n!)² is I₀(2)", () => {
    const answer = sum(L`\sum_{n=0}^{\infty}\frac{1}{\left(n!\right)^{2}}`);
    expect(toLatex(cfg, answer.value)).toContain("BesselI");
    // The row installs the definition it draws with.
    expect(answer.uses).toContain("BesselI");
  });
  test("Σ(−1)ⁿ/(n!(n+1)!) is J₁(2), and a later start drops terms", () => {
    const J1 = 0.5767248077568734;
    expect(
      evaluate(
        sum(
          L`\sum_{n=0}^{\infty}\frac{\left(-1\right)^{n}}{n!\left(n+1\right)!}`
        ).value,
        {}
      )
    ).toBeCloseTo(J1, 12);
    expect(
      evaluate(
        sum(
          L`\sum_{n=1}^{\infty}\frac{\left(-1\right)^{n}}{n!\left(n+1\right)!}`
        ).value,
        {}
      )
    ).toBeCloseTo(J1 - 1, 12);
  });
});

describe("refusals", () => {
  test.each([
    [L`\sum_{n=1}^{\infty}\frac{1}{n}`, /diverges/],
    [L`\sum_{n=1}^{\infty}\frac{n}{n+1}`, /diverges/],
    [L`\sum_{n=1}^{\infty}\frac{\sin\left(nx\right)}{n^{2}}`, /Clausen/],
    [L`\sum_{n=1}^{\infty}3^{n}`, /diverges/],
  ])("%s", (latex, why) => {
    expect(() => sum(latex)).toThrow(why);
  });
});
