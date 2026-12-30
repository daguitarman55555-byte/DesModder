import { kinksOf } from "./exactArea";
import { movingIntegral } from "./movingIntegral";

const { abs, floor, sin, cos } = Math;
const none = () => NaN;

/** ∫ floor(k·t + c) from a to b, added up step by step. */
function steps(k: number, c: number, a: number, b: number) {
  const F = (u: number) =>
    (floor(u) * (floor(u) - 1)) / 2 + floor(u) * (u - floor(u));
  return (F(k * b + c) - F(k * a + c)) / k;
}

describe("integrals between known jumps", () => {
  test.each([
    ["(Math.floor((x*_8)))", "x,0,1"],
    ["(BuiltIn.mod((_8),(x)))", "1,0,x"],
    ["(Math.abs(((_8)-(x))))", "1,(0-x),Infinity"],
    ["(Math.floor((_8**2)))", undefined],
    ["(BuiltIn.sin(_8))", undefined],
  ])("the places of %s", (f, want) => {
    expect(kinksOf(`\nreturn ${f};\n`, "_8")).toBe(want);
  });

  test("two steps that nearly cancel are not missed", () => {
    const F = movingIntegral(none);
    for (let x = 0.3; x < 4; x += 0.0137) {
      const f = (t: number) => floor(x * t + 2.17) - floor(2.17 * t);
      const got = F(f, 1, 6.1, 0, [x, 2.17, 1, 2.17, 0, 1]);
      const want = steps(x, 2.17, 1, 6.1) - steps(2.17, 0, 1, 6.1);
      expect(abs(got - want)).toBeLessThan(1e-12);
    }
  });

  test("what lies between need not be a line", () => {
    const F = movingIntegral(none);
    const got = F((t) => abs(t - 1) * sin(9 * t), 0, 3, 0, [1, -1, Infinity]);
    const G = (t: number) => ((1 - t) * cos(9 * t)) / 9 + sin(9 * t) / 81;
    expect(got).toBeCloseTo(G(3) - G(1) - (G(1) - G(0)), 14);
  });
});
