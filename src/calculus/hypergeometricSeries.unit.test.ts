import { recognise, elementaryFromSeries } from "./hypergeometricSeries";
import * as Q from "./rational";
import {
  call,
  divide,
  evaluate,
  id,
  multiply,
  number,
  power,
  add,
} from "../symbolic";

/** a[n] from a function's values: the coefficients of known series. */
const coefficients = (f: (n: number) => Q.Rational, count = 30) =>
  Array.from({ length: count }, (_, n) => f(n));
const fact = (n: number): bigint => (n <= 1 ? 1n : BigInt(n) * fact(n - 1));
const agree = (
  node: ReturnType<typeof recognise>,
  g: (x: number) => number
) => {
  expect(node).toBeDefined();
  for (const x of [0.1, 0.3, 0.45])
    expect(evaluate(node!, { x })).toBeCloseTo(g(x), 10);
};

describe("series read as elementary functions", () => {
  test("e^x", () =>
    agree(
      recognise(
        coefficients((n) => Q.rational(1n, fact(n))),
        "x"
      ),
      Math.exp
    ));
  test("1/(1 - x)", () =>
    agree(
      recognise(
        coefficients(() => Q.ONE),
        "x"
      ),
      (x) => 1 / (1 - x)
    ));
  test("sin x", () =>
    agree(
      recognise(
        coefficients((n) =>
          n % 2 ? Q.rational(((n - 1) / 2) % 2 ? -1n : 1n, fact(n)) : Q.ZERO
        ),
        "x"
      ),
      Math.sin
    ));
  test("cos x + sinh x, class by class", () =>
    agree(
      recognise(
        coefficients((n) =>
          n % 2
            ? Q.rational(1n, fact(n))
            : Q.rational((n / 2) % 2 ? -1n : 1n, fact(n))
        ),
        "x"
      ),
      (x) => Math.cos(x) + Math.sinh(x)
    ));
  test("arctan x", () =>
    agree(
      recognise(
        coefficients((n) =>
          n % 2 ? Q.rational(((n - 1) / 2) % 2 ? -1n : 1n, BigInt(n)) : Q.ZERO
        ),
        "x"
      ),
      Math.atan
    ));
  test("-ln(1 - x)", () =>
    agree(
      recognise(
        coefficients((n) => (n ? Q.rational(1n, BigInt(n)) : Q.ZERO)),
        "x"
      ),
      (x) => -Math.log(1 - x)
    ));
  test("arcsin x", () =>
    agree(
      elementaryFromSeries(
        power(
          add(number(1), multiply(number(-1), power(id("x"), number(2)))),
          divide(number(-1), number(2))
        ),
        "x"
      ),
      Math.asin
    ));
  test("∫ x e^{x^2} is e^{x^2}/2 − 1/2", () =>
    agree(
      elementaryFromSeries(
        multiply(id("x"), call("exp", power(id("x"), number(2)))),
        "x"
      ),
      (x) => Math.exp(x * x) / 2 - 1 / 2
    ));
  test("Li_2's own series is read as Li_2", () =>
    agree(
      recognise(
        coefficients((n) => (n ? Q.rational(1n, BigInt(n * n)) : Q.ZERO)),
        "x"
      ),
      (x) => {
        let total = 0;
        for (let k = 1; k < 400; k++) total += x ** k / (k * k);
        return total;
      }
    ));
  test("x^2 J_1(x) from its series", () =>
    expect(
      JSON.stringify(
        recognise(
          coefficients((n) => {
            // x²J₁(x) = Σ (−1)ᵐ x^{2m+3} / (2^{2m+1} m!(m+1)!)
            if (n < 3 || n % 2 === 0) return Q.ZERO;
            const m = (n - 3) / 2;
            return Q.rational(
              m % 2 ? -1n : 1n,
              2n ** BigInt(2 * m + 1) * fact(m) * fact(m + 1)
            );
          }),
          "x"
        )
      )
    ).toContain("BesselJ"));
  test("1/(k^2 + 1) is no function of the table's", () =>
    expect(
      recognise(
        coefficients((n) => Q.rational(1n, BigInt(n * n + 1))),
        "x"
      )
    ).toBeUndefined());
});
