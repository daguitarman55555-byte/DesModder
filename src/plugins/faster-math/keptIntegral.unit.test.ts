import { keepIntegral, keepIntegrals, sharedIntegral } from "./keptIntegral";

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
    const P = integral((t) => 1 / (t * Math.SQRT2), 0.3);
    // Desmos is asked, and knows that this one has no area.
    P(0);
    expect(asked).toBe(1);
    const S = integral((t) => 1 / Math.sqrt(t), 0);
    expect(S(4)).toBeCloseTo(4, 13);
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

describe("integrals with two fixed ends", () => {
  test("hundreds of jumps are each found directly", () => {
    for (const k of [140, -140]) {
      let count = 0;
      const F = keepIntegral((t) => {
        count++;
        return Math.floor(k * t);
      }, quad);
      // floor(u) from 0 to n is n(n − 1)/2, and from −n to 0 −n(n + 1)/2.
      const want = k > 0 ? (700 * 699) / 2 / 140 : -(700 * 701) / 2 / 140;
      expect(abs(F(0, 5, 2) / want - 1)).toBeLessThan(1e-13);
      expect(count).toBeLessThan(120_000);
    }
  });
  test("one place of the two is enough to share", () => {
    let count = 0;
    const f = (t: number) => {
      count++;
      return sin(t);
    };
    const make = () => sharedIntegral(f, quad, "sin t", []);
    for (let i = 1; i <= 300; i++)
      expect(abs(make()(0, i, 2) - (1 - cos(i)))).toBeLessThan(1e-13);
    // One table for all: the first alone takes over a thousand.
    expect(count).toBeLessThan(20_000);
    for (let i = 1; i <= 299; i++)
      expect(abs(make()(i, 300, 2) - (cos(i) - cos(300)))).toBeLessThan(1e-13);
    expect(count).toBeLessThan(60_000);
  });
  test("other numbers in f get a table of their own", () => {
    const at = (a: number) =>
      sharedIntegral((t) => a * t, quad, "#1 t", [a])(0, 2, 2);
    expect([at(1), at(3), at(1)]).toEqual([2, 6, 2]);
  });
  test("a nearer end asked for later is as exact", () => {
    const F = keepIntegral(exp, quad);
    expect(F(0, 300, 2) / Math.expm1(300)).toBeCloseTo(1, 13);
    expect(F(0, 1e-3, 2) / Math.expm1(1e-3)).toBeCloseTo(1, 13);
  });
  test("what lies past the end has no say", () => {
    const F = keepIntegral((t) => t ** 10001, quad);
    expect(F(0, 1, 2) * 10002).toBeCloseTo(1, 12);
  });
});

describe("the text of a compiled function", () => {
  test("a function that serves each curve of a list keeps areas for each", () => {
    const { outside, source } = keepIntegrals(
      `return BuiltIn.quad(function(_8) {
return ((BuiltIn.sin((((_C[0])[dsm_h0-1])*_8)))**1);
},(0),x);`
    );
    expect(source).toBe("return _Q0((0),x,0,dsm_h0);");
    const texts: string[] = [];
    let count = 0;
    const g = {
      dsm_faster: {
        sharedIntegral: (f: any, q: any, text: string, c: number[]) => {
          texts.push(c.join());
          return sharedIntegral(f, q, text, c);
        },
      },
    };
    const builtIn = { quad, sin: (x: number) => (++count > 0 ? sin(x) : 0) };
    // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
    const f = new Function(
      "self,BuiltIn,_C",
      `${outside}return function(x,dsm_h0){${source}}`
    )(g, builtIn, [[2, 3, 5]]);
    for (const k of [1, 2, 3])
      for (let x = -5; x < 5; x += 0.01) {
        const a = [2, 3, 5][k - 1];
        expect(abs(f(x, k) - (1 - cos(a * x)) / a)).toBeLessThan(1e-14);
      }
    expect(texts).toEqual(["2", "3", "5"]);
    expect(count).toBeLessThan(120_000);
  });
  const body = (f: string, bounds: string) =>
    `var fn = (function(x){"use strict"; return BuiltIn.quad(function(_8) {\nreturn ${f};\n},${bounds});});`;
  test("an integral from a number is kept", () => {
    const { outside, source } = keepIntegrals(
      body("(BuiltIn.tan((_L0*_8)))", "(0),x").replace("_L0", "_C[0]")
    );
    expect(outside).toContain("sharedIntegral(function(_8)");
    expect(source).toContain("_Q0((0),x,0)");
  });
  test("so is one between two numbers", () => {
    const { source } = keepIntegrals(body("(BuiltIn.tan(_8))", "(0),(3)"));
    expect(source).toContain("_Q0(");
  });
  test.each([
    ["f holds x", "(BuiltIn.tan((_8*x)))", "(0),x"],
    ["both ends move", "(BuiltIn.tan(_8))", "x,((x)**2)"],
  ])("only its parts are kept where %s", (_, f, bounds) => {
    expect(keepIntegrals(body(f, bounds)).source).toContain(`_M0(function`);
  });
  test("none is needed where there is a formula", () => {
    const { source } = keepIntegrals(body("(BuiltIn.sin((x*_8)))", "(0),x"));
    expect(source).toMatch(/_A0\(function[^]*,\(0\),x,x\)/);
  });
  test.each([["f is random", "(BuiltIn.random(_8))", "(0),x"]])(
    "left alone: %s",
    (_, f, bounds) => {
      const source = body(f, bounds);
      expect(keepIntegrals(source)).toEqual({ outside: "", source });
    }
  );
});
