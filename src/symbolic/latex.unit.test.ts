import { bracketBareArguments, logBarsForDesmos } from "./latex";

const L = String.raw;

describe("bare function arguments, bracketed as Desmos reads them", () => {
  test.each([
    [L`\cos x`, L`\cos\left(x\right)`],
    [L`y'=y\ln y`, L`y'=y\ln\left(y\right)`],
    [L`y'+y\cot x=2\cos x`, L`y'+y\cot\left(x\right)=2\cos\left(x\right)`],
    // The whole product that follows, and no further.
    [L`\sin 2x-1`, L`\sin\left(2x\right)-1`],
    [L`\sin xy+1`, L`\sin\left(xy\right)+1`],
    [L`\sin x^{2}x`, L`\sin\left(x^{2}x\right)`],
    [L`\sin\frac{x}{2}`, L`\sin\left(\frac{x}{2}\right)`],
    [L`\sin\pi x`, L`\sin\left(\pi x\right)`],
    // A power on the function stays on it.
    [L`\sin^{2}x`, L`\sin^{2}\left(x\right)`],
    [L`\operatorname{sech}x`, L`\operatorname{sech}\left(x\right)`],
    // Another function ends the argument.
    [L`\sin x\cos y`, L`\sin\left(x\right)\cos\left(y\right)`],
  ])("%s", (typed, read) => {
    expect(bracketBareArguments(typed)).toBe(read);
  });

  test("bracketed arguments, log bases and other commands are left alone", () => {
    for (const s of [
      L`\cos\left(x\right)`,
      L`\log_{2}\left(x\right)`,
      L`\operatorname{floor}\left(x\right)`,
      L`\sqrt{x}+\frac{1}{2}`,
      L`e^{-x}\cosh\left(x\right)`,
    ])
      expect(bracketBareArguments(s)).toBe(s);
  });
});

test("ln|u| gets parentheses, in both spellings", () => {
  expect(logBarsForDesmos(L`\operatorname{ln}\left|x-1\right|`)).toBe(
    L`\operatorname{ln}\left(\left|x-1\right|\right)`
  );
});

test("any named function on bars gets parentheses: arcsec|x|", () => {
  expect(logBarsForDesmos(L`\operatorname{arcsec}\left|x\right|`)).toBe(
    L`\operatorname{arcsec}\left(\left|x\right|\right)`
  );
  expect(logBarsForDesmos(L`2\cdot\left|x\right|`)).toBe(
    L`2\cdot\left|x\right|`
  );
});
