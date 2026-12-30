import { exactArea, exactAreas } from "./exactArea";
import { movingIntegral } from "./movingIntegral";

const { abs, cos, exp, floor, sin, sqrt, PI } = Math;
const none = () => NaN;

describe("integrals whose f changes with x", () => {
  test("take few values of f, and stay exact", () => {
    let count = 0;
    const F = movingIntegral(none);
    let calls = 0;
    const f = (x: number) => (t: number) => {
      count++;
      return sin(x * t);
    };
    for (let x = 1; x < 10; x += 0.01) {
      calls++;
      const got = F(f(x), 0, 20);
      expect(abs(got - (1 - cos(20 * x)) / x)).toBeLessThan(1e-13);
    }
    expect(count / calls).toBeLessThan(400);
  });
  test("jumps that move are found again each time", () => {
    const F = movingIntegral(none);
    for (let x = 0.2; x < 9; x += 0.013) {
      const u = 3 * x;
      const n = floor(u);
      const want = ((n * (n - 1)) / 2 + (u - n) * n) / x;
      expect(abs(F((t) => floor(x * t), 0, 3) - want)).toBeLessThan(1e-13);
    }
  });
  test("a narrow peak that wanders is followed", () => {
    const F = movingIntegral(none);
    for (let x = 1; x < 9; x += 0.01) {
      const got = F((t) => exp(-1e4 * (t - x) ** 2), 0, 10);
      if (x > 1.2) expect(abs(got / (sqrt(PI) / 100) - 1)).toBeLessThan(1e-12);
    }
  });
  test("Desmos does what it does better, and all that has no end", () => {
    let asked = 0;
    const F = movingIntegral((_, a, b) => {
      asked++;
      return b - a;
    });
    for (let i = 0; i < 30; i++) F((t) => abs(t - 0.3), 0, 1);
    expect(asked).toBe(30);
    expect(F(sin, 0, Infinity)).toBe(Infinity);
  });
  test("ends where f is not smooth, and ends at infinity", () => {
    const F = movingIntegral(none);
    const G = movingIntegral(none);
    const both = movingIntegral(none);
    for (let x = 0.1; x < 6; x += 0.05) {
      const g = F((t) => t ** x * exp(-t), 0, Infinity);
      const h = G((t) => t ** (x - 1) * exp(-t), 0, Infinity);
      expect(abs(g / (x * h) - 1)).toBeLessThan(1e-13);
      const all = both((t) => exp(-t * t + x * t), -Infinity, Infinity);
      expect(abs(all / (sqrt(PI) * exp((x * x) / 4)) - 1)).toBeLessThan(1e-13);
    }
  });
  test("f may hold the same integral", () => {
    const F = movingIntegral((f, a, b) => f((a + b) / 2) * (b - a));
    const g = (x: number): number =>
      x <= 0 ? 1 : F(() => g(floor(x) - 1), 0, 1);
    expect(g(4)).toBe(1);
  });
});

describe("integrals with a formula", () => {
  const A = exactAreas(Math);
  const area = (f: string, x: number, a: number, b: number) => {
    const { sum, given } = exactArea(`\nreturn ${f};\n`, "_8")!;
    const names = given.map((_, i) => `g${i + 1}`);
    // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
    return new Function(
      "A,c,h,x",
      `const [${names.join()}]=[${given.join()}];return ${sum};`
    )(A, (a + b) / 2, (b - a) / 2, x);
  };
  test.each<[string, (x: number, t: number) => number]>([
    ["(BuiltIn.sin(((x)*_8)))", (x, t) => (x ? -cos(x * t) / x : 0)],
    [
      "((_8)*(BuiltIn.cos(((x)*_8))))",
      (x, t) => (x ? cos(x * t) / x ** 2 + (t * sin(x * t)) / x : t ** 2 / 2),
    ],
    [
      "((_8)*(Math.exp(((x)*_8))))",
      (x, t) => (x ? exp(x * t) * (t / x - 1 / x ** 2) : t ** 2 / 2),
    ],
    ["(((_8)+(x))**3)", (x, t) => (t + x) ** 4 / 4],
    ["((Math.pow((2),(_8)))/(3))", (_, t) => 2 ** t / Math.LN2 / 3],
    ["((x)-((_8)*(2)))", (x, t) => x * t - t * t],
  ])("%s", (f, F) => {
    for (const x of [0, 0.4, -3, 7])
      for (const [a, b] of [
        [0, 2],
        [-1, 0.5],
        [3, 1],
      ]) {
        const want = F(x, b) - F(x, a);
        const size = 1 + abs(F(x, b)) + abs(F(x, a));
        expect(abs(area(f, x, a, b) - want) / size).toBeLessThan(2e-14);
      }
  });
  test.each<[string, number, number, number, number]>([
    ["((_8)**4)", 0, 0, 2, 32 / 5],
    ["(Math.pow(_8,(x)))", -0.7, 0, 3, 3 ** 0.3 / 0.3],
    ["((2)/(BuiltIn.sqrt(((_8)+(x)))))", 1, 0, 3, 4],
    ["((1)/_8)", 0, 1, exp(2), 2],
    ["((1)/((_8)**2))", 0, 1, 4, 0.75],
    ["((1)/_8)", 0, -1, 1, NaN],
    ["((1)/((_8)**2))", 0, 0, 1, NaN],
  ])("%s with x = %d, from %d to %d", (f, x, a, b, want) => {
    const got = area(f, x, a, b);
    if (Number.isNaN(want)) expect(got).toBeNaN();
    else expect(got).toBeCloseTo(want, 14);
  });
  test("keep their digits where x is next to 0", () => {
    const x = 1e-9;
    expect(area("(BuiltIn.sin(((x)*_8)))", x, 0, 2) / 2e-9).toBeCloseTo(1, 14);
  });
  test.each([
    "(_8**_8)",
    "(BuiltIn.sin(((_8)**2)))",
    "((_8)/(BuiltIn.sin(_8)))",
  ])("none for %s", (f) =>
    expect(exactArea(`\nreturn ${f};\n`, "_8")).toBeUndefined()
  );
});
