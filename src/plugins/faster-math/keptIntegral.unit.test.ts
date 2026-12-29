import { keepIntegral, keepIntegrals } from "./keptIntegral";

/** Stands for Desmos's own: it must hardly be needed. */
let asked = 0;
const quad = (f: (t: number) => number, lo: number, hi: number) => {
  asked++;
  const n = 2000;
  let s = 0;
  for (let i = 0; i < n; i++) s += f(lo + ((hi - lo) * (i + 0.5)) / n);
  return (s * (hi - lo)) / n;
};
function integral(f: (t: number) => number, from: number) {
  const F = keepIntegral(f, quad);
  asked = 0;
  return (x: number) => F(from, x, 0);
}
const { abs, cos, sin, floor, log, exp, atan, PI } = Math;

describe("integrals up to x", () => {
  test.each<[string, (t: number) => number, number, (x: number) => number]>([
    ["sin t", sin, 0, (x) => 2 * sin(x / 2) ** 2],
    ["e^t", exp, 0, Math.expm1],
    [
      "cos 100t",
      (t) => cos(100 * t),
      2,
      (x) => (sin(100 * x) - sin(200)) / 100,
    ],
    [
      "a narrow peak",
      (t) => 1000 / (1 + 1e6 * t * t),
      0,
      (x) => atan(1000 * x),
    ],
    [
      "|sin t|",
      (t) => abs(sin(t)),
      0,
      (x) => {
        const n = floor(abs(x) / PI);
        return Math.sign(x) * (2 * n + 1 - cos(abs(x) - n * PI));
      },
    ],
    [
      "t mod 1",
      (t) => t - floor(t),
      0,
      (x) => {
        const n = floor(x);
        return n / 2 + (x - n) ** 2 / 2;
      },
    ],
    [
      "a jump in no special place",
      (t) => (t > 1.2345 ? 1e6 : 1),
      0,
      (x) => (x > 1.2345 ? 1.2345 + 1e6 * (x - 1.2345) : x),
    ],
  ])("%s", (_, f, from, F) => {
    const G = integral(f, from);
    for (let k = 0; k < 400; k++) {
      const x = -9.97 + k * 0.05;
      const want = F(x);
      expect(abs(G(x) - want)).toBeLessThan(2e-14 * Math.max(1, abs(want)));
    }
    expect(asked).toBe(0);
  });

  test("stops at a pole, and where f is undefined", () => {
    const G = integral((t) => 1 / (t - 1.3), 0);
    expect(G(1.29)).toBeCloseTo(log(0.01 / 1.3), 10);
    expect(G(1.31)).toBeNaN();
    expect(G(5)).toBeNaN();
    const R = integral(Math.sqrt, 1);
    expect(R(0.25)).toBeCloseTo((2 / 3) * (0.125 - 1), 13);
    expect(R(-0.01)).toBeNaN();
    const T = integral(Math.tan, 0);
    expect(T(-1.5)).toBeCloseTo(-log(cos(1.5)), 12);
    expect(T(-1.6)).toBeNaN();
  });

  test("the order in which it is asked makes no difference", () => {
    const f = (t: number) => sin(t * t);
    const [A, B] = [integral(f, 0.1), integral(f, 0.1)];
    const xs = Array.from({ length: 60 }, (_, k) => ((k * 37) % 60) / 7 - 4);
    const a = new Map(xs.map((x) => [x, A(x)]));
    for (const x of [...xs].sort((p, q) => p - q)) expect(B(x)).toBe(a.get(x));
  });

  test("gives up on what no cutting helps", () => {
    let s = 1;
    const G = integral(() => (s = (s * 48271) % 2147483647) / 2147483647, 0);
    expect(G(3)).toBeGreaterThan(1);
    expect(G(3)).toBeLessThan(2);
    expect(asked).toBeGreaterThan(0);
  });
});

describe("the text of a compiled function", () => {
  const body = (f: string, bounds: string) =>
    `var fn = (function(x){"use strict"; return BuiltIn.quad(function(_8) {\nreturn ${f};\n},${bounds});});`;
  test("an integral from a number is kept", () => {
    const { outside, source } = keepIntegrals(
      body("(BuiltIn.sin((_L0*_8)))", "(0),x").replace("_L0", "_C[0]")
    );
    expect(outside).toContain("keepIntegral(function(_8)");
    expect(source).toContain("_Q0((0),x,0)");
  });
  test("so is one between two numbers", () => {
    expect(keepIntegrals(body("(_8)", "(0),(3)")).source).toContain("_Q0(");
  });
  test.each([
    ["f holds x", "(_8*x)", "(0),x"],
    ["both ends move", "(_8)", "x,((x)**2)"],
    ["f is random", "(BuiltIn.random(_8))", "(0),x"],
  ])("left alone: %s", (_, f, bounds) => {
    const source = body(f, bounds);
    expect(keepIntegrals(source)).toEqual({ outside: "", source });
  });
});
