import { waveSlope } from "./exactArea";
import { movingIntegral } from "./movingIntegral";

const { PI, abs, cos, exp, sin, sqrt } = Math;
const none = () => NaN;

describe("waves that run to infinity", () => {
  test.each<[string, (x: number, t: number) => number, (x: number) => number]>([
    [
      "cos(xt)/(1+t²)",
      (x, t) => cos(x * t) / (1 + t * t),
      (x) => (PI / 2) * exp(-x),
    ],
    ["sin(xt)/t", (x, t) => sin(x * t) / t, () => PI / 2],
    ["cos(xt)/√t", (x, t) => cos(x * t) / sqrt(t), (x) => sqrt(PI / 2 / x)],
    ["e^(−t) sin(xt)", (x, t) => exp(-t) * sin(x * t), (x) => x / (1 + x * x)],
  ])("%s", (_, f, want) => {
    const F = movingIntegral(none);
    for (let x = 0.01; x < 12; x += 0.07)
      expect(abs(F((t) => f(x, t), 0, Infinity, x) - want(x))).toBeLessThan(
        1e-13 * (1 + want(x))
      );
  });

  test("from −∞ to ∞, also where the wave stands still", () => {
    const F = movingIntegral(none);
    for (const x of [-3, -1e-9, 0, 0.2, 5]) {
      const got = F((t) => cos(x * t) / (1 + t * t), -Infinity, Infinity, x);
      expect(got).toBeCloseTo(PI * exp(-abs(x)), 13);
    }
    // Here t gets to ∞ itself, where cos(xt) is not a number.
    const G = movingIntegral(none);
    const g = (t: number) => (abs(t) > 1e9 ? NaN : 1 / (1 + t * t));
    expect(G(g, -Infinity, Infinity)).toBeNaN();
  });

  test("a wave that keeps its height is left to Desmos", () => {
    let asked = 0;
    const F = movingIntegral(() => ++asked);
    F(sin, 0, Infinity, 1);
    F((t) => sin(t) * (1 + 1 / (1 + t)), 0, Infinity, 1);
    expect(asked).toBe(2);
  });

  test.each([
    ["((BuiltIn.cos((x*_8)))/((1)+((_8)**2)))", "x"],
    ["((BuiltIn.cos(_8))*(BuiltIn.sin((x*_8))))", undefined],
    ["(BuiltIn.cos(((_8)**2)))", undefined],
    ["(Math.exp((-(_8))))", undefined],
  ])("the slope of %s", (f, want) => {
    const got = waveSlope(`\nreturn ${f};\n`, "_8");
    expect(got?.replace(/[()]/g, "")).toBe(want);
  });
});
