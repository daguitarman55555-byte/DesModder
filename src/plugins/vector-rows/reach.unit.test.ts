/**
 * Integrals and derivatives rows reached once they could not: repeated
 * integration written dxⁿ, the fundamental theorem under d/dx, steps,
 * periodic bars, and special functions integrated by parts.
 */
import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import { definitionsOf, readCalculusRow, workOutCalculus } from "./calculus";
import { rewriteTyped } from "./syntax";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const L = String.raw;
const result = (latex: string) =>
  workOutCalculus(readCalculusRow(latex)!, definitionsOf([]), cfg);

describe("rows that reach further", () => {
  test.each([
    // ∫ f dxⁿ: n integrations, a constant from each.
    [L`\int\sin x dx^{2}`, L`-\sin\left(x\right)+C_{1}x+C_{2}`],
    [
      L`\int\operatorname{erf}\left(x\right)dx^{2}`,
      L`\frac{\left(2x^{2}+1\right)\operatorname{erf}\left(x\right)}{4}+\frac{x\exp\left(-x^{2}\right)}{2\sqrt{\pi}}+C_{1}x+C_{2}`,
    ],
    // d/dx ∫: the fundamental theorem, with the chain rule on a bound.
    [
      L`\frac{d}{dx}\left(\int_{ }^{ }\left|\tan\left(x\right)\right|dx\right)`,
      L`\left|\tan\left(x\right)\right|`,
    ],
    [
      L`\frac{d}{dx}\int_{0}^{x^{2}}\sin\left(t^{2}\right)dt`,
      L`2\sin\left(x^{4}\right)x`,
    ],
    // Steps, by summation by parts.
    [
      L`\int x\operatorname{floor}\left(x\right)dx`,
      L`\frac{\left(6x^{2}-1\right)\operatorname{floor}\left(x\right)}{12}-\frac{\left(\operatorname{floor}\left(x\right)\right)^{3}}{6}-\frac{\left(\operatorname{floor}\left(x\right)\right)^{2}}{4}+C`,
    ],
    [L`\int_{0}^{3}x\operatorname{floor}\left(x\right)dx`, L`\frac{13}{2}`],
    // A periodic |g|: whole periods counted, the rest from a root.
    [
      L`\int\left|\sin\left(x\right)\cos\left(x\right)\right|dx`,
      L`\frac{\operatorname{floor}\left(\frac{2x}{\pi}\right)}{2}+\frac{\left(\sin\left(\operatorname{mod}\left(x,\frac{\pi}{2}\right)\right)\right)^{2}}{2}+C`,
    ],
    [
      L`\int_{0}^{2\pi}\left|\sin\left(x\right)\cos\left(x\right)\right|dx`,
      "2",
    ],
    // Special functions by parts.
    [
      L`\int\operatorname{Ti}_{2}\left(x\right)dx`,
      L`\operatorname{Ti}_{2}\left(x\right)x-x\arctan\left(x\right)+\frac{\ln\left(x^{2}+1\right)}{2}+C`,
    ],
  ])("%s", (row, want) => expect(result(row).latex).toBe(want));

  test.each([
    L`\int\operatorname{mod}\left(x,1\right)dx`,
    L`\int x\operatorname{ceil}\left(2x\right)dx`,
    L`\int e^{x}\operatorname{floor}\left(x\right)dx`,
    L`\int\left|\sin x+\cos x\right|dx`,
    L`\int\operatorname{Li}_{2}\left(x\right)dx`,
    L`\int\operatorname{Li}_{3}\left(x\right)dx`,
  ])("%s is symbolic", (row) => expect(result(row).label).toBe("Symbolic"));
});

describe("series with logarithms in them", () => {
  test.each([
    [
      L`\int\operatorname{Li}_{2}\left(x\right)\operatorname{Ci}\left(x\right)dx`,
      L`\frac{\gamma x^{2}}{2}+x^{2}\left(\frac{\ln\left(x\right)}{2}-\frac{1}{4}\right)+\frac{\gamma x^{3}}{12}+\frac{x^{3}\left(\frac{\ln\left(x\right)}{3}-\frac{1}{9}\right)}{4}+\ldots+C`,
    ],
    [
      L`\int\operatorname{Li}_{2}\left(x\right)\sin\left(x\right)dx`,
      L`\frac{x^{3}}{3}+\frac{x^{4}}{16}-\frac{x^{5}}{90}+\frac{x^{6}}{288}+\ldots+C`,
    ],
  ])("%s", (row, want) => {
    const r = result(row);
    expect(r.label).toBe("Series");
    expect(r.latex).toBe(want);
  });
});

describe("Bessel functions of any order, and series read back", () => {
  test.each([
    [
      L`\int x\operatorname{BesselJ}\left(0,x\right)dx`,
      L`x\operatorname{BesselJ}\left(1,x\right)+C`,
    ],
    [
      L`\int\operatorname{BesselJ}\left(1,x\right)dx`,
      L`1-\operatorname{BesselJ}\left(0,x\right)+C`,
    ],
    [
      L`\int x^{3}\operatorname{BesselJ}\left(2,x\right)dx`,
      L`x^{3}\operatorname{BesselJ}\left(3,x\right)+C`,
    ],
    [
      L`\int\operatorname{BesselI}\left(1,x\right)dx`,
      L`\operatorname{BesselI}\left(0,x\right)-1+C`,
    ],
    [
      L`\frac{d}{dx}\operatorname{BesselJ}\left(3,x^{2}\right)`,
      L`\left(\operatorname{BesselJ}\left(2,x^{2}\right)-\operatorname{BesselJ}\left(4,x^{2}\right)\right)x`,
    ],
    [
      L`\int\frac{\operatorname{Li}_{2}\left(x\right)}{x}dx`,
      L`\operatorname{Li}_{3}\left(x\right)+C`,
    ],
    [
      L`\int\frac{\operatorname{Li}_{3}\left(x\right)}{x}dx`,
      L`\operatorname{Li}_{4}\left(x\right)+C`,
    ],
  ])("%s", (row, want) => {
    const r = result(row);
    expect(r.label).toBe("Symbolic");
    expect(r.latex).toBe(want);
  });
});

describe("a vector needs no name", () => {
  test.each([
    ["<1,2>", L`\left\langle 1,2\right\rangle`],
    ["u=<1,2>", L`u=\left\langle 1,2\right\rangle`],
    ["x<1,y>2", "x<1,y>2"],
  ])("%s", (typed, want) => expect(rewriteTyped(typed)).toBe(want));
});

describe("limits as functions, and sums with no formula", () => {
  const among = (latex: string, rows: string[]) =>
    workOutCalculus(readCalculusRow(latex)!, definitionsOf(rows), cfg, 2, rows);

  test("g(x) = lim is the derivative of f, and is drawn", () => {
    expect(
      among(
        L`g\left(x\right)=\lim_{h\to0}\frac{f\left(x+h\right)-f\left(x\right)}{h}`,
        [L`f\left(x\right)=x^{3}+2x`]
      )
    ).toMatchObject({
      label: "Symbolic",
      latex: L`3x^{2}+2`,
      plot: L`g\left(x\right)=3x^{2}+2`,
    });
  });

  test("a limit to a letter", () => {
    const row = L`\lim_{x\to a}\frac{x^{2}-a^{2}}{x-a}`;
    expect(among(row, []).latex).toBe("2a");
    expect(among(row, ["a=3"]).plot).toBe("2a");
  });

  test("a sum with no formula is left to Desmos only if it can take it", () => {
    const finite = L`\sum_{n=1}^{a}\frac{1}{n^{2}+\sqrt{n}}`;
    expect(among(finite, ["a=3"])).toMatchObject({
      label: "Numerical",
      plot: finite,
    });
    expect(among(finite, []).label).toBe("Undecided");
    const endless = L`\sum_{n=1}^{\infty}\frac{1}{n^{2}+\sqrt{n}}`;
    expect(among(endless, []).label).toBe("Undecided");
    (globalThis as any).dsm_faster = {};
    try {
      expect(among(endless, [])).toMatchObject({
        label: "Numerical",
        plot: endless,
      });
    } finally {
      delete (globalThis as any).dsm_faster;
    }
  });
});
