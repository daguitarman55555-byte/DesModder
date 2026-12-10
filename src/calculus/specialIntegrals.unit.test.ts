/**
 * Antiderivatives in special functions, each checked by differentiating it
 * back, which works because `evaluate` knows every special function.
 */
import { specialAntiderivative } from "./specialIntegrals";
import { integrate } from "./integrate";
import {
  agreesOnSamples,
  evaluate,
  numericDerivative,
  type Node,
} from "../symbolic";
import { AugBuilders } from "../../text-mode-core";

const { binop, functionCall, id, number } = AugBuilders;
const x = id("x");
const add = (a: Node, b: Node) => binop("Add", a, b);
const sub = (a: Node, b: Node) => binop("Subtract", a, b);
const mul = (a: Node, b: Node) => binop("Multiply", a, b);
const div = (a: Node, b: Node) => binop("Divide", a, b);
const pow = (a: Node, b: Node) => binop("Exponent", a, b);
const fn = (name: string, arg: Node) => functionCall(id(name), arg);
const neg = (a: Node): Node => ({ type: "Negative", arg: a });

const elementary = (term: Node) => {
  try {
    return integrate(term, "x");
  } catch {
    return undefined;
  }
};

function check(integrand: Node, uses: string, samples = [0.4, 0.9, 1.6, 2.7]) {
  const found = specialAntiderivative(integrand, "x", elementary);
  expect(found).toBeDefined();
  expect(found!.uses).toContain(uses);
  expect(
    agreesOnSamples(
      (b) => numericDerivative(found!.value, "x", b),
      (b) => evaluate(integrand, b),
      samples.map((s) => ({ x: s })),
      1e-6
    )
  ).toBe(true);
}

describe("special-function antiderivatives", () => {
  test("eˣ/x = Ei(x)", () => check(div(pow(id("e"), x), x), "Ei"));
  test("e^{2x+1}/(3x − 1) through Ei", () =>
    check(
      div(
        pow(id("e"), add(mul(number(2), x), number(1))),
        sub(mul(number(3), x), number(1))
      ),
      "Ei",
      [0.6, 1, 2]
    ));
  test("sin(3x)/x = Si(3x)", () =>
    check(div(fn("sin", mul(number(3), x)), x), "Si"));
  test("cos x / x = Ci(x)", () => check(div(fn("cos", x), x), "Ci"));
  test("1/ln x = li(x)", () =>
    check(div(number(1), fn("ln", x)), "li", [1.5, 2, 3]));
  test("e^{−x²} through erf", () =>
    check(pow(id("e"), neg(pow(x, number(2)))), "erf"));
  test("e^{x²} through erfi", () =>
    check(pow(id("e"), pow(x, number(2))), "erfi"));
  test("sin(x²) through the Fresnel S", () =>
    check(fn("sin", pow(x, number(2))), "FresnelS"));
  test("ln(1 + x)/x = −Li₂(−x)", () =>
    check(div(fn("ln", add(number(1), x)), x), "Li_2"));
  test("(eˣ − 1)/x: Ei(x) − ln|x|, a special term and an elementary one", () => {
    // Split as eˣ/x − 1/x.
    check(sub(div(pow(id("e"), x), x), div(number(1), x)), "Ei");
  });
});

describe("whole families, by reduction", () => {
  test("eˣ/x² and e^{2x}/x⁴ through Ei", () => {
    check(div(pow(id("e"), x), pow(x, number(2))), "Ei");
    check(div(pow(id("e"), mul(number(2), x)), pow(x, number(4))), "Ei");
  });
  test("sin x/x² through Ci, cos(2x)/x³ through Ci", () => {
    check(div(fn("sin", x), pow(x, number(2))), "Ci");
    check(div(fn("cos", mul(number(2), x)), pow(x, number(3))), "Ci");
  });
  test("x² e^{−x²} and x⁴ e^{−x²} through erf", () => {
    const g = pow(id("e"), neg(pow(x, number(2))));
    check(mul(pow(x, number(2)), g), "erf");
    check(mul(pow(x, number(4)), g), "erf");
  });
  test("e^{−x² + 2x}: the square completed", () =>
    check(pow(id("e"), add(neg(pow(x, number(2))), mul(number(2), x))), "erf"));
  test("1/ln²x = −x/ln x + li(x)", () =>
    check(div(number(1), pow(fn("ln", x), number(2))), "li", [1.5, 2, 3, 4]));
  test("ln x/(1 − x) = Li₂(1 − x)", () =>
    check(div(fn("ln", x), sub(number(1), x)), "Li_2", [0.3, 0.6, 2, 3]));
});

describe("the special functions themselves, by parts", () => {
  test("∫ erf x = x erf x + e^{−x²}/√π", () => check(fn("erf", x), "erf"));
  test("∫ Si x = x Si x + cos x", () => check(fn("Si", x), "Si"));
  test("∫ Ei x = x Ei x − eˣ", () => check(fn("Ei", x), "Ei"));
});

describe("one integration by parts first", () => {
  test("e^{−x} ln x = Ei(−x) − e^{−x} ln x", () => {
    const integrand = mul(pow(id("e"), neg(x)), fn("ln", x));
    check(integrand, "Ei");
    expect(specialAntiderivative(integrand, "x", elementary)?.byParts).toBe(
      true
    );
  });
  test("eˣ ln x = eˣ ln x − Ei(x)", () =>
    check(mul(pow(id("e"), x), fn("ln", x)), "Ei"));
});

describe("the cosine integrals on both sides of 0", () => {
  // 2026-11-24 review: Ci(x) was emitted for cos x/x, and Ci is defined for
  // positive arguments only. Ci(|x|) differentiates back on each side.
  test("cos x/x and cosh x/x checked at negative x too", () => {
    check(div(fn("cos", x), x), "Ci", [-2.1, -0.7, 0.6, 1.9]);
    check(div(fn("cosh", x), x), "Chi", [-2.1, -0.7, 0.6, 1.9]);
  });
});

describe("half-integer powers of a logarithm, by v = √(α ln x + β)", () => {
  const ln = fn("ln", x);
  const inside = [0.15, 0.4, 0.7, 0.9];
  test("√(−ln x) = x√(−ln x) − (√π/2) erf(√(−ln x))", () =>
    check(fn("sqrt", neg(ln)), "erf", inside));
  test("(−ln x)^{3/2} reduces one step further", () =>
    check(pow(neg(ln), number(1.5)), "erf", inside));
  test("1/√(−ln x)", () => check(pow(neg(ln), number(-0.5)), "erf", inside));
  test("√(ln x) for x > 1, through erfi", () =>
    check(fn("sqrt", ln), "erfi", [1.3, 2, 3.5, 6]));
  test("√(2 ln x + 1)", () =>
    check(fn("sqrt", add(mul(number(2), ln), number(1))), "erfi", [1, 1.8, 3]));
});

describe("the incomplete gamma function (Special-01)", () => {
  test("x^{1/3}e^{-2x} through Γ(4/3, 2x)", () =>
    check(
      mul(
        pow(x, div(number(1), number(3))),
        pow(id("e"), neg(mul(number(2), x)))
      ),
      "Gamma_inc"
    ));
  test("e^{-x}/x^{0.7} through Γ(0.3, x)", () =>
    check(div(pow(id("e"), neg(x)), pow(x, number(0.7))), "Gamma_inc"));
  test("√x e^{-x} is left to the substitution that gives erf", () => {
    const found = specialAntiderivative(
      mul(fn("sqrt", x), pow(id("e"), neg(x))),
      "x",
      elementary
    );
    expect(found?.uses ?? []).not.toContain("Gamma_inc");
  });
});
