import { describe, expect, test } from "@jest/globals";
import { byFeynman, underTheSign } from "./feynman";
import { quadrature } from "./definite";
import { assumingGenericExponents, integrate } from "./integrate";
import { evaluate, toLatex } from "../symbolic";
import { Aug, AugBuilders, buildConfig } from "../../text-mode-core";

const { binop, functionCall, id, number } = AugBuilders;
type Node = Aug.Latex.AnyChild;
const cfg = buildConfig({ commandNames: "sin cos tan ln exp sqrt arctan" });
const emit = (n: Node) => toLatex(cfg, n);
const x = id("x");
const t = id("t");
const fn = (name: string, arg: Node) => functionCall(id(name), arg);
const sub = (a: Node, b: Node) => binop("Subtract", a, b);
const div = (a: Node, b: Node) => binop("Divide", a, b);
const pow = (a: Node, b: Node) => binop("Exponent", a, b);
const mul = (a: Node, b: Node) => binop("Multiply", a, b);
const add = (a: Node, b: Node) => binop("Add", a, b);

const integrator = (f: Node, v: string) => {
  try {
    return assumingGenericExponents(() => integrate(f, v));
  } catch {
    return undefined;
  }
};

describe("Feynman's technique", () => {
  test("∫₀¹ (xᵗ − 1)/ln x dx = ln(t + 1), from t = 0", () => {
    const f = div(sub(pow(x, t), number(1)), fn("ln", x));
    const found = byFeynman(f, "x", number(0), number(1), integrator);
    expect(found?.parameter).toBe("t");
    expect(found?.from).toBe(0);
    for (const s of [0.5, 2, 7])
      expect(evaluate(found!.value, { t: s })).toBeCloseTo(Math.log(s + 1), 9);
    // I′(t), the step under the sign: 1/(t + 1).
    expect(evaluate(found!.derivative, { t: 3 })).toBeCloseTo(1 / 4, 12);
  });

  test("a harder one is answered only where it agrees with the numbers", () => {
    // ∫₀¹ ln(1 + t²x²)/(1 + x²) dx: ∂f/∂t integrates in x, and the way back
    // in t needs arctan and logarithms of t together. Whatever comes back
    // must be the integral; refusing is allowed, guessing is not.
    const f = div(
      fn("ln", add(number(1), mul(pow(t, number(2)), pow(x, number(2))))),
      add(number(1), pow(x, number(2)))
    );
    const found = byFeynman(f, "x", number(0), number(1), integrator);
    if (found)
      for (const s of [0.5, 2]) {
        const numeric = quadrature((v) => evaluate(f, { t: s, x: v }), 0, 1)!;
        expect(evaluate(found.value, { t: s })).toBeCloseTo(numeric, 6);
      }
  });

  test("a second derivative under the sign: ∫₀¹ xᵗ ln²x dx = 2/(t + 1)³", () => {
    const f = div(sub(pow(x, t), number(1)), fn("ln", x));
    const second = underTheSign(
      f,
      "x",
      number(0),
      number(1),
      "t",
      integrator,
      2
    );
    expect(evaluate(second!, { t: 1 })).toBeCloseTo(-1 / 4, 10);
    expect(emit(second!)).toContain("t+1");
  });

  test("an integrand with no parameter is not its business", () => {
    const f = div(sub(pow(x, number(2)), number(1)), fn("ln", x));
    expect(byFeynman(f, "x", number(0), number(1), integrator)).toBeUndefined();
  });
});
