/**
 * Derivatives of any order: the collected-monomial engine against the
 * step-by-step rules at low order, against Cauchy's integral formula at
 * high order, and the formulas in n against the engine.
 */
import { differentiate } from "./differentiate";
import {
  nthDerivative,
  nthDerivativeFormula,
  sizeOfNthDerivative,
  Unsupported,
} from "./highOrder";
import { AugBuilders, buildConfig } from "../../text-mode-core";
import { evaluate, toLatex, type Node } from "../symbolic";

const cfg = buildConfig({});
const { binop, functionCall, id, number } = AugBuilders;
const x = id("x");
const mul = (a: Node, b: Node) => binop("Multiply", a, b);
const div = (a: Node, b: Node) => binop("Divide", a, b);
const add = (a: Node, b: Node) => binop("Add", a, b);
const pow = (a: Node, b: Node) => binop("Exponent", a, b);
const fn = (name: string, a: Node) => functionCall(id(name), a);
const ex = (a: Node) => pow(id("e"), a);
const emit = (n: Node) => toLatex(cfg, n);

const FAMILY: [string, Node][] = [
  ["xeˣ", mul(x, ex(x))],
  ["eˣ sin x", mul(fn("sin", x), ex(x))],
  ["tan x", fn("tan", x)],
  ["1/(1+x²)", div(number(1), add(number(1), pow(x, number(2))))],
  ["ln x", fn("ln", x)],
  ["x³ cos 2x", mul(pow(x, number(3)), fn("cos", mul(number(2), x)))],
  ["e^{sin x}", ex(fn("sin", x))],
  ["√x", fn("sqrt", x)],
  ["arctan x", fn("arctan", x)],
  ["erf x", fn("erf", x)],
  ["2ˣ", pow(number(2), x)],
  ["xˣ", pow(x, x)],
];

const close = (a: number, b: number, tol = 1e-9) =>
  Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("agrees with the step-by-step rules through the fourth derivative", () => {
  for (const [, f] of FAMILY) {
    let t = f;
    for (let n = 1; n <= 4; n++) {
      t = differentiate(cfg, t, "x").result;
      const h = nthDerivative(f, "x", n);
      for (const v of [0.3, 0.7, 1.3])
        expect(close(evaluate(h, { x: v }), evaluate(t, { x: v }))).toBe(true);
    }
  }
});

// Values from Cauchy's formula f⁽ⁿ⁾(a) = n!/(2πi)∮ f(z)/(z−a)^{n+1} dz,
// 4096-point trapezoid, worked out 2026-12-07; Desmos gave the same live.
test("high orders match Cauchy's integral formula", () => {
  const tan20 = nthDerivative(fn("tan", x), "x", 20);
  expect(close(evaluate(tan20, { x: 0.119872 }), 941282005977837.5, 1e-8)).toBe(
    true
  );
  const r9 = nthDerivative(FAMILY[3][1], "x", 9);
  expect(close(evaluate(r9, { x: 0.776928 }), -10827.261944236705, 1e-10)).toBe(
    true
  );
  const s10 = nthDerivative(FAMILY[6][1], "x", 10);
  expect(close(evaluate(s10, { x: 0.776928 }), 10174.272317346986, 1e-10)).toBe(
    true
  );
});

test("stays small: the 100th derivative is a few terms, not a tree", () => {
  expect(emit(nthDerivative(FAMILY[0][1], "x", 100))).toBe(
    String.raw`e^{x}\left(x+100\right)`
  );
  expect(sizeOfNthDerivative(FAMILY[1][1], "x", 100)).toBeLessThanOrEqual(2);
  expect(sizeOfNthDerivative(FAMILY[2][1], "x", 100)).toBeLessThanOrEqual(60);
  expect(emit(nthDerivative(FAMILY[3][1], "x", 4))).toBe(
    String.raw`\frac{120x^{4}-240x^{2}+24}{\left(x^{2}+1\right)^{5}}`
  );
});

test("refuses, rather than freezes, past the size limit", () => {
  expect(() => nthDerivative(FAMILY[11][1], "x", 60, 500)).toThrow(Unsupported);
});

describe("formulas in n", () => {
  const CASES: [string, Node][] = [
    ["xeˣ", mul(x, ex(x))],
    ["e^{3x+1}", ex(add(mul(number(3), x), number(1)))],
    ["sin 2x", fn("sin", mul(number(2), x))],
    ["x² sin x", mul(pow(x, number(2)), fn("sin", x))],
    ["ln(2x+1)", fn("ln", add(mul(number(2), x), number(1)))],
    ["√x", fn("sqrt", x)],
    ["1/(x²+4)", div(number(1), add(pow(x, number(2)), number(4)))],
    ["arctan x", fn("arctan", x)],
    ["2ˣ", pow(number(2), x)],
    ["x⁵", pow(x, number(5))],
    ["cosh 2x", fn("cosh", mul(number(2), x))],
    ["1/(3x−1)", div(number(1), add(mul(number(3), x), number(-1)))],
  ];
  test.each(CASES)("%s agrees with the engine for n = 1…8", (_, f) => {
    const F = nthDerivativeFormula(f, "x", id("n"));
    expect(F).toBeDefined();
    for (let n = 1; n <= 8; n++)
      for (const v of [0.4, 1.3])
        expect(
          close(
            evaluate(F!, { x: v, n }),
            evaluate(nthDerivative(f, "x", n), { x: v }),
            1e-7
          )
        ).toBe(true);
  });
  test("read the way a textbook writes them", () => {
    expect(emit(nthDerivativeFormula(CASES[0][1], "x", id("n"))!)).toBe(
      String.raw`xe^{x}+ne^{x}`
    );
    expect(emit(nthDerivativeFormula(CASES[2][1], "x", id("n"))!)).toBe(
      String.raw`2^{n}\operatorname{sin}\left(2x+\frac{n\pi}{2}\right)`
    );
  });
  test("a composition has none", () => {
    expect(
      nthDerivativeFormula(ex(fn("sin", x)), "x", id("n"))
    ).toBeUndefined();
  });
});
