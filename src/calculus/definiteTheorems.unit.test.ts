/**
 * Exact definite integrals from theorems about the interval: the book of
 * integrals' F17–F24 exercises that have no antiderivative to evaluate.
 */
import { forTesting, theoremDefinite } from "./definiteTheorems";
import type { Bound } from "./definite";
import { evaluate, type Node } from "../symbolic";
import { AugBuilders } from "../../text-mode-core";

const { binop, functionCall, id, number } = AugBuilders;
const x = id("x");
const pi = id("pi");
const add = (a: Node, b: Node) => binop("Add", a, b);
const sub = (a: Node, b: Node) => binop("Subtract", a, b);
const mul = (a: Node, b: Node) => binop("Multiply", a, b);
const div = (a: Node, b: Node) => binop("Divide", a, b);
const pow = (a: Node, b: Node) => binop("Exponent", a, b);
const fn = (name: string, arg: Node) => functionCall(id(name), arg);
const neg = (a: Node): Node => ({ type: "Negative", arg: a });

const bound = (node: Node): Bound => ({
  kind: "finite",
  node,
  value: evaluate(node, {}),
});
const n = (v: number) => bound(number(v));
const INF: Bound = { kind: "infinite", sign: 1 };

function expectValue(
  f: Node,
  lower: Bound,
  upper: Bound,
  expected: number,
  proved?: boolean
) {
  const result = theoremDefinite(f, "x", lower, upper);
  expect(result).toBeDefined();
  expect(result!.value).toBeCloseTo(expected, 10);
  if (proved !== undefined) expect(result!.proved).toBe(proved);
  return result!;
}

describe("named results", () => {
  test("#417: (x² − x)/ln x on [0, 1] is ln(3/2)", () => {
    expectValue(
      div(sub(pow(x, number(2)), x), fn("ln", x)),
      n(0),
      n(1),
      Math.log(1.5),
      true
    );
  });

  test("#423: Frullani, (arctan 2x − arctan x)/x on [0, ∞) is (π/2) ln 2", () => {
    expectValue(
      div(sub(fn("arctan", mul(number(2), x)), fn("arctan", x)), x),
      n(0),
      INF,
      (Math.PI / 2) * Math.LN2,
      true
    );
  });

  test("Frullani refuses an argument that only looks like c·x at samples", () => {
    // 2026-11-24 review: x + x(x−1)(x−3) agrees with x at 0, 1 and 3, the
    // old sampled check, and Frullani "proved" ln 2 for an integral that is
    // strictly smaller. The shape is now read off the exact polynomial.
    const fake = add(x, mul(mul(x, sub(x, number(1))), sub(x, number(3))));
    const integrand = div(
      sub(pow(id("e"), neg(fake)), pow(id("e"), neg(mul(number(2), x)))),
      x
    );
    expect(forTesting.rateIn(fake, "x")).toBeUndefined();
    expect(forTesting.rateIn(mul(number(3), x), "x")).toBe(3);
    const result = theoremDefinite(integrand, "x", n(0), INF);
    if (result !== undefined) expect(result.value).not.toBeCloseTo(Math.LN2, 6);
  });

  test("an odd integrand with a pole is not 'proved 0': it diverges", () => {
    // 2026-11-24 review: 1/x on [−1, 1] came back proved 0.
    expect(
      theoremDefinite(div(number(1), x), "x", n(-1), n(1))
    ).toBeUndefined();
    expect(
      theoremDefinite(div(number(1), pow(x, number(3))), "x", n(-2), n(2))
    ).toBeUndefined();
    // Odd and bounded is still 0.
    expectValue(fn("sin", pow(x, number(3))), n(-1), n(1), 0);
  });

  test("ln(A + B cos x) is read exactly, not at three points", () => {
    // Agrees with 2 + cos x at π/2, 0, 0.3, 1.1 and 2.4 only by being built to.
    const bump = mul(
      mul(mul(sub(x, number(0.3)), sub(x, number(1.1))), sub(x, number(2.4))),
      mul(x, sub(x, div(pi, number(2))))
    );
    const inside = add(add(number(2), fn("cos", x)), bump);
    const result = theoremDefinite(fn("ln", inside), "x", n(0), bound(pi));
    if (result !== undefined)
      expect(result.method).not.toContain("A + B cos x");
  });

  test("#424: ln x/(x² + 1) on [0, ∞) is 0", () => {
    expectValue(
      div(fn("ln", x), add(pow(x, number(2)), number(1))),
      n(0),
      INF,
      0,
      true
    );
  });

  test("#425: e^{−x} sin x / x on [0, ∞) is π/4", () => {
    expectValue(
      mul(pow(id("e"), neg(x)), div(fn("sin", x), x)),
      n(0),
      INF,
      Math.PI / 4,
      true
    );
  });

  test("#426: ln(2 + cos x) on [0, π]", () => {
    expectValue(
      fn("ln", add(number(2), fn("cos", x))),
      n(0),
      bound(pi),
      Math.PI * Math.log((2 + Math.sqrt(3)) / 2),
      true
    );
  });

  test("ln(1 + e^{−x}) on [0, ∞) is π²/12", () => {
    expectValue(
      fn("ln", add(number(1), pow(id("e"), neg(x)))),
      n(0),
      INF,
      (Math.PI * Math.PI) / 12,
      true
    );
  });

  test("ln sin x on [0, π/2] is −(π/2) ln 2", () => {
    expectValue(
      fn("ln", fn("sin", x)),
      n(0),
      bound(div(pi, number(2))),
      (-Math.PI / 2) * Math.LN2,
      true
    );
  });
});

describe("symmetry", () => {
  test("#409: x√(x² + cos x) on [−1, 1] is odd, so 0", () => {
    expectValue(
      mul(x, fn("sqrt", add(pow(x, number(2)), fn("cos", x)))),
      n(-1),
      n(1),
      0,
      // Proved: x → −x folds to exactly −f, since (−x)² folds to x².
      true
    );
  });

  test("#258: King's rule, ln(1 + tan x) on [0, π/4] is (π/8) ln 2", () => {
    expectValue(
      fn("ln", add(number(1), fn("tan", x))),
      n(0),
      bound(div(pi, number(4))),
      (Math.PI / 8) * Math.LN2,
      false
    );
  });

  test("#329: cos x/(6ˣ + 1) on [−π/4, π/4] is √2/2", () => {
    expectValue(
      div(fn("cos", x), add(pow(number(6), x), number(1))),
      bound(neg(div(pi, number(4)))),
      bound(div(pi, number(4))),
      Math.SQRT1_2
    );
  });

  test("sin³/(sin³ + cos³) on [0, π/2] is π/4", () => {
    const s3 = pow(fn("sin", x), number(3));
    const c3 = pow(fn("cos", x), number(3));
    expectValue(
      div(s3, add(s3, c3)),
      n(0),
      bound(div(pi, number(2))),
      Math.PI / 4
    );
  });

  test("an integrand with no symmetry is left alone", () => {
    expect(
      theoremDefinite(pow(id("e"), pow(x, number(2))), "x", n(0), n(1))
    ).toBeUndefined();
  });
});

describe("Mellin transforms on [0, ∞)", () => {
  const e = (a: Node) => pow(id("e"), a);
  test("Bose: x/(eˣ − 1) is π²/6", () => {
    expectValue(div(x, sub(e(x), number(1))), n(0), INF, Math.PI ** 2 / 6);
  });
  test("x³/(eˣ − 1) is π⁴/15", () => {
    expectValue(
      div(pow(x, number(3)), sub(e(x), number(1))),
      n(0),
      INF,
      Math.PI ** 4 / 15
    );
  });
  test("Gaussian moment: x²e^{−x²} is √π/4", () => {
    expectValue(
      mul(pow(x, number(2)), e(neg(pow(x, number(2))))),
      n(0),
      INF,
      Math.sqrt(Math.PI) / 4
    );
  });
  test("Dirichlet: sin x/x is π/2", () => {
    expectValue(div(fn("sin", x), x), n(0), INF, Math.PI / 2);
  });
  test("1/(1 + x⁴) is π/(2√2)", () => {
    expectValue(
      div(number(1), add(number(1), pow(x, number(4)))),
      n(0),
      INF,
      Math.PI / (2 * Math.SQRT2)
    );
  });
});
