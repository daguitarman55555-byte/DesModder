import { describe, expect, test } from "@jest/globals";
import { latexToPlain, plainMath } from "./plainMath";

describe("plainMath", () => {
  test("braced exponents become superscripts when every character has one", () => {
    expect(plainMath("e^{−sx} and a^{m+1}")).toBe("e⁻ˢˣ and aᵐ⁺¹");
  });
  test("and parentheses when one does not", () => {
    expect(plainMath("n·a^{(m+1)/n}")).toBe("n·a^((m+1)/n)");
    expect(plainMath("e^{−axⁿ}")).toBe("e^(−axⁿ)");
    expect(plainMath("∫₀^{π/2} ln sin x")).toBe("∫₀^(π/2) ln sin x");
  });
  test("braced subscripts", () => {
    expect(plainMath("Li_{2} and x_{n+1}")).toBe("Li₂ and xₙ₊₁");
  });
  test("prose without braces is left alone", () => {
    const s = "Euler–Mascheroni, term-by-term: x² + 1";
    expect(plainMath(s)).toBe(s);
  });
});

describe("latexToPlain", () => {
  test("the substitution the √(−ln t) row named", () => {
    expect(latexToPlain(String.raw`-\ln\left(t\right)`)).toBe("−ln(t)");
  });
  test("fractions, roots, names and symbols", () => {
    expect(latexToPlain(String.raw`\frac{x+1}{2}`)).toBe("(x+1)/2");
    expect(latexToPlain(String.raw`\sqrt{1-x^{2}}`)).toBe("√(1−x^{2})");
    expect(plainMath(latexToPlain(String.raw`\sqrt{1-x^{2}}`))).toBe("√(1−x²)");
    expect(
      latexToPlain(String.raw`\operatorname{arsinh}\left(x\right)\cdot\pi`)
    ).toBe("arsinh(x)·π");
  });
});
