import "../../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals, parseLatex } from "../../../text-mode-core";
import { evaluate } from "../../symbolic";
import { implicitProducts } from "../../calculus/integrate";
import { withFunctionNames } from "./calculus";
import {
  bmatrixEntries,
  isLinearAlgebraRow,
  linearDefinitions,
  workOutLinearAlgebra,
} from "./linear-algebra";

const L = String.raw;
const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = withFunctionNames(buildConfigFromGlobals(window.Desmos, calc));

/** The answer's entries, numerically, with letters bound. */
function values(rows: string[], bindings: Record<string, number> = {}) {
  const defs = linearDefinitions(rows);
  const result = workOutLinearAlgebra(rows[rows.length - 1], defs, cfg);
  if (!result.latex) throw new Error(result.note);
  const inner = result.latex
    .replace(/^\\begin\{bmatrix\}/, "")
    .replace(/\\end\{bmatrix\}$/, "")
    .replace(/^\\left\[/, "")
    .replace(/\\right\]$/, "");
  const parts = result.latex.startsWith(L`\left[`)
    ? inner.split(",")
    : bmatrixEntries(inner).flat();
  return {
    label: result.label,
    // r(sin θ)² is a product here, as Desmos reads it: r is no function.
    values: parts.map((p) => {
      let t = parseLatex(cfg, p);
      for (const v of Object.keys(bindings)) t = implicitProducts(t, v);
      return evaluate(t, bindings);
    }),
  };
}

const M = (name: string, rows: (string | number)[][]) =>
  L`${name}=\begin{bmatrix}${rows.map((r) => r.join("&")).join(L`\\`)}\end{bmatrix}`;

const close = (got: number[], want: number[]) => {
  expect(got.length).toBe(want.length);
  got.forEach((g, i) => expect(g).toBeCloseTo(want[i], 9));
};

describe("linear algebra rows", () => {
  const A3 = M("A", [
    [2, -1, 0],
    [1, 3, 2],
    [0, 1, 4],
  ]);

  test("a 3×3 determinant and inverse, exactly", () => {
    // 2(12 − 2) + 1(4 − 0) = 24
    expect(values([A3, L`\det\left(A\right)`]).values).toEqual([24]);
    const inv = values([A3, L`A^{-1}`]);
    expect(inv.label).toBe("Exact");
    // The adjugate over 24, entry by entry.
    close(
      inv.values,
      [10, 4, -2, -4, 8, -4, 1, -2, 7].map((x) => x / 24)
    );
  });

  test("eigenvalues with surds, smallest first", () => {
    const r = values([
      M("A", [
        [2, 1, 0],
        [1, 2, 1],
        [0, 1, 2],
      ]),
      L`\operatorname{eigenvalues}\left(A\right)`,
    ]);
    close(r.values, [2 - Math.SQRT2, 2, 2 + Math.SQRT2]);
  });

  test("det(A − λI) is the characteristic polynomial in λ", () => {
    const rows = [
      M("A", [
        [1, 2],
        [3, 4],
      ]),
      L`\det\left(A-\lambda I\right)`,
    ];
    for (const l of [0, 1.5, -2])
      expect(values(rows, { lambda: l }).values[0]).toBeCloseTo(
        l * l - 5 * l - 2,
        9
      );
  });

  test("Cayley–Hamilton: A² − 5A − 2I is zero", () => {
    close(
      values([
        M("A", [
          [1, 2],
          [3, 4],
        ]),
        L`A^{2}-5A-2I`,
      ]).values,
      [0, 0, 0, 0]
    );
  });

  test("e^{At} for a rotation generator, and e^N for a nilpotent N", () => {
    const rows = [
      M("A", [
        [0, -1],
        [1, 0],
      ]),
      L`e^{At}`,
    ];
    const t = 0.7;
    close(values(rows, { t }).values, [
      Math.cos(t),
      -Math.sin(t),
      Math.sin(t),
      Math.cos(t),
    ]);
    close(
      values([
        M("N", [
          [0, 1, 2],
          [0, 0, 3],
          [0, 0, 0],
        ]),
        L`e^{N}`,
      ]).values,
      [1, 1, 3.5, 0, 1, 3, 0, 0, 1]
    );
  });

  test("a Jordan block to the power n, and √A", () => {
    const rows = [
      M("J", [
        [2, 1],
        [0, 2],
      ]),
      L`J^{n}`,
    ];
    close(values(rows, { n: 5 }).values, [32, 80, 0, 32]);
    close(
      values([
        M("A", [
          [5, 4],
          [4, 5],
        ]),
        L`\sqrt{A}`,
      ]).values,
      [2, 1, 1, 2]
    );
  });

  test("rref, rank and least squares", () => {
    const aug = M("A", [
      [1, 1, 1, 6],
      [0, 2, 5, -4],
      [2, 5, -1, 27],
    ]);
    close(
      values([aug, L`\operatorname{rref}\left(A\right)`]).values,
      [1, 0, 0, 5, 0, 1, 0, 3, 0, 0, 1, -2]
    );
    expect(
      values([
        M("A", [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
        ]),
        L`\operatorname{rank}\left(A\right)`,
      ]).values
    ).toEqual([2]);
    const ls = [
      M("A", [
        [1, 0],
        [1, 1],
        [1, 2],
      ]),
      M("b", [[6], [0], [0]]),
      L`\left(A^{T}A\right)^{-1}A^{T}b`,
    ];
    close(values(ls).values, [5, -3]);
  });

  test("symbolic entries: a Vandermonde determinant and a rotation product", () => {
    const V = M("V", [
      [1, "a", "a^{2}"],
      [1, "b", "b^{2}"],
      [1, "c", "c^{2}"],
    ]);
    const r = values([V, L`\det\left(V\right)`], { a: 1.5, b: 2.5, c: 4 });
    expect(r.label).toBe("Symbolic");
    expect(r.values[0]).toBeCloseTo((2.5 - 1.5) * (4 - 1.5) * (4 - 2.5), 9);
    const R = L`R\left(\theta\right)=\begin{bmatrix}\cos\theta&-\sin\theta\\\sin\theta&\cos\theta\end{bmatrix}`;
    const rr = values([R, L`R\left(a\right)R\left(b\right)`], {
      a: 0.4,
      b: 0.9,
    });
    close(rr.values, [
      Math.cos(1.3),
      -Math.sin(1.3),
      Math.sin(1.3),
      Math.cos(1.3),
    ]);
  });

  test("a quotient by a 1×1 product is a projection matrix", () => {
    const r = values([M("v", [[1], [2], [2]]), L`\frac{vv^{T}}{v^{T}v}`]);
    close(
      r.values,
      [1, 2, 2, 2, 4, 4, 2, 4, 4].map((x) => x / 9)
    );
  });

  test("Hessian and Jacobian of defined functions", () => {
    const h = values(
      [L`f\left(x,y\right)=x^{3}y`, L`\operatorname{Hessian}\left(f\right)`],
      { x: 1.2, y: 0.7 }
    );
    close(h.values, [6 * 1.2 * 0.7, 3 * 1.44, 3 * 1.44, 0]);
    const T = L`\overrightarrow{T}\left(r,\theta\right)=\left\langle r\cos\theta,r\sin\theta\right\rangle`;
    const j = values(
      [
        T,
        L`\det\left(\operatorname{Jacobian}\left(\overrightarrow{T}\right)\right)`,
      ],
      { r: 1.7, theta: 0.3 }
    );
    expect(j.values[0]).toBeCloseTo(1.7, 9);
  });

  test("which rows are linear algebra", () => {
    const defs = linearDefinitions([A3]);
    expect(isLinearAlgebraRow(L`A^{-1}`, defs)).toBe(true);
    expect(isLinearAlgebraRow(L`\det\left(B\right)`, defs)).toBe(true);
    expect(isLinearAlgebraRow(A3, defs)).toBe(false);
    expect(isLinearAlgebraRow(L`y=x^{2}`, defs)).toBe(false);
    expect(isLinearAlgebraRow(L`\sin\left(x\right)`, defs)).toBe(false);
  });

  test("refusals say why", () => {
    const r = workOutLinearAlgebra(
      L`A^{-1}`,
      linearDefinitions([
        M("A", [
          [1, 2],
          [2, 4],
        ]),
      ]),
      cfg
    );
    expect(r.label).toBe("Not yet");
    expect(r.note).toMatch(/singular/);
  });
});
