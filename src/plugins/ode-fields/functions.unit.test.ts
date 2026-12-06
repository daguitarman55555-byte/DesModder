import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import { compileEquation } from "./equation";
import { toDesmosNotation } from "../../symbolic/desmosNotation";
import { integrate } from "./quadrature";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
/** The slope y′ of a first-order row at (x, y), as a row is read. */
const slope = (latex: string, x: number, y: number) => {
  const eq = compileEquation(toDesmosNotation(latex), cfg);
  if (!eq) throw Error(`Not an ODE: ${latex}`);
  return eq.sample(x, [y]).values[0];
};

// Rafael (2026-12-05): any ODE graphs, with Γ, transforms, binomials and such.
test.each([
  [String.raw`y'=\operatorname{nCr}\left(5,2\right)y`, 1, 1, 10],
  [String.raw`y'=\binom{5}{2}y`, 1, 1, 10],
  [String.raw`y'=\operatorname{nPr}\left(5,2\right)`, 0, 0, 20],
  [String.raw`y'=\Gamma\left(x\right)`, 0.5, 0, Math.sqrt(Math.PI)],
  [String.raw`y'=\left(x\right)!`, 3, 0, 6],
  [String.raw`y'=\operatorname{mod}\left(x,3\right)`, -1, 0, 2],
  [String.raw`y'=\max\left(x,y\right)`, 1, 2, 2],
  [String.raw`y'=\min\left(\left[x,y,-4\right]\right)`, 1, 2, -4],
  [String.raw`y'=\operatorname{gcd}\left(12,18\right)`, 0, 0, 6],
  [String.raw`y'=\left[1,2,3\right]\left[2\right]`, 0, 0, 2],
  // π(x + 5) multiplies, as in Desmos.
  [String.raw`y'=\pi\left(x+5\right)`, 1, 0, 6 * Math.PI],
  [String.raw`y'=y\left(x+1\right)`, 1, 3, 6],
  [
    String.raw`y'=\sum_{n=1}^{5}\frac{\sin\left(nx\right)}{n}`,
    1,
    0,
    [1, 2, 3, 4, 5].reduce((s, n) => s + Math.sin(n) / n, 0),
  ],
  [String.raw`y'=\prod_{n=1}^{3}\left(x-n\right)`, 5, 0, 24],
  [String.raw`y'=\int_{0}^{x}2sds`, 3, 0, 9],
  [
    String.raw`y'=\int_{0}^{\infty}e^{-s^{2}}ds+y`,
    0,
    1,
    Math.sqrt(Math.PI) / 2 + 1,
  ],
  // ℒ(t²)(s) = 2/s³; ℱ(e^{−t²})(ω) = √π e^{−ω²/4}; ℒ⁻¹(1/(s²+1)) = sin t.
  [String.raw`y'=ℒ\left(t^{2}\right)\left(x\right)`, 2, 0, 0.25],
  [
    String.raw`y'=ℱ\left(e^{-t^{2}}\right)\left(x\right)`,
    1,
    0,
    Math.sqrt(Math.PI) * Math.exp(-0.25),
  ],
  [
    String.raw`y'=ℒ^{-1}\left(\frac{1}{s^{2}+1}\right)\left(x\right)`,
    1,
    0,
    Math.sin(1),
  ],
  [
    String.raw`y'=ℒ\left(\frac{\sin\left(t\right)}{t}\right)\left(x\right)`,
    1,
    0,
    Math.PI / 4,
  ],
])("%s at (%d, %d)", (latex, x, y, expected) => {
  expect(slope(latex, x, y)).toBeCloseTo(expected, 8);
});

test("a transform is a function until it is given a point", () => {
  expect(() => compileEquation(String.raw`y'=ℒ\left(t\right)`, cfg)).toThrow(
    /give it a point/
  );
});

test("the quadrature: smooth, half-line, whole line", () => {
  expect(integrate(Math.sin, 0, Math.PI)).toBeCloseTo(2, 12);
  expect(integrate((x) => Math.exp(-x), 0, Infinity)).toBeCloseTo(1, 9);
  expect(integrate((x) => 1 / (1 + x * x), -Infinity, Infinity)).toBeCloseTo(
    Math.PI,
    9
  );
});
