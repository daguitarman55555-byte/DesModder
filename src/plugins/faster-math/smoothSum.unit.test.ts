import { parse } from "./ast";
import { optimizeLoops } from "./optimizeLoops";
import { polynomial, SMOOTH_HELPERS } from "./smoothSum";

const BuiltIn = {
  pow: (a: number, b: number) =>
    a >= 0 || Number.isInteger(b) ? Math.pow(a, b) : NaN,
  log: Math.log,
  sin: Math.sin,
  cos: Math.cos,
  log_base: (a: number, b: number) => Math.log(a) / Math.log(b),
};

/** A sum from 1 to x of `term` in _14, as Desmos compiles it. */
const source = (term: string, lo = "(1)") => `var _4,_14,_15,_21,_23;
_4=Math.round(n);
if(${lo}>_4||!isFinite(_4-${lo})){
_23=(0);
}else{
_15=(0);
for(_14=${lo};_14<=_4;_14++) {
_21=_15+(${term});
if (_14<_4) {
_15=_21;
} else {
_23=_21;
}
}
}
return _23;`;

/** The rewritten sum, and one that counts how many terms it looks at. */
function build(term: string, lo?: string) {
  const { outside, source: inner } = optimizeLoops(source(term, lo));
  const make = (b: object) =>
    // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
    new Function(
      "BuiltIn",
      "_C",
      `${outside}\nreturn (function(n,x){"use strict"; ${inner}});`
    )(b, []) as (n: number, x: number) => number;
  return { fast: make(BuiltIn), outside };
}

/** The total, with the rounding of every addition kept (Neumaier). */
function total(f: (i: number) => number, n: number, lo = 1) {
  let s = 0;
  let c = 0;
  for (let i = lo; i <= n; i++) {
    const v = f(i);
    const t = s + v;
    c += Math.abs(s) >= Math.abs(v) ? s - t + v : v - t + s;
    s = t;
  }
  return s + c;
}

const terms: [string, string, (i: number, x: number) => number][] = [
  ["1/(i+x²)", "(1)/(_14+((x)**2))", (i, x) => 1 / (i + x ** 2)],
  ["1/(i²+x²)", "(1)/(((_14)**2)+((x)**2))", (i, x) => 1 / (i ** 2 + x ** 2)],
  // Breaks at i = x, right among the terms.
  ["1/(i−x)", "(1)/(_14-x)", (i, x) => 1 / (i - x)],
  [
    "1/((i−x)²+0.01)",
    "(1)/(((_14-x)**2)+(0.01))",
    (i, x) => 1 / ((i - x) ** 2 + 0.01),
  ],
  [
    "1/((i−100x)(i+x))",
    "(1)/((_14-((100)*x))*(_14+x))",
    (i, x) => 1 / ((i - 100 * x) * (i + x)),
  ],
  [
    "√(i+x²)/(i+1)",
    "(Math.sqrt((_14+((x)**2))))/(_14+(1))",
    (i, x) => Math.sqrt(i + x ** 2) / (i + 1),
  ],
  [
    "ln(i+x²)/i²",
    "(BuiltIn.log((_14+((x)**2))))/((_14)**2)",
    (i, x) => Math.log(i + x ** 2) / i ** 2,
  ],
  ["1/i^|x|", "(1)/(BuiltIn.pow(_14,((x)**2)))", (i, x) => i ** -(x ** 2)],
  ["i²x", "((_14)**2)*x", (i, x) => i ** 2 * x],
  ["i/(i³+x)", "_14/(((_14)**3)+x)", (i, x) => i / (i ** 3 + x)],
  [
    "1/(i²−1000ix+5)",
    "(1)/((((_14)**2)-(((1000)*_14)*x))+(5))",
    (i, x) => 1 / (i ** 2 - 1000 * i * x + 5),
  ],
  [
    "1/i^(1+x²)",
    "BuiltIn.pow(_14,(-(((x)**2)+(1))))",
    (i, x) => i ** -(x ** 2 + 1),
  ],
  ["1/(i+x²)^30", "(1)/((_14+((x)**2))**30)", (i, x) => 1 / (i + x ** 2) ** 30],
  [
    "1/(i³−x³+i−x)",
    "(1)/(((((_14)**3)-((x)**3))+_14)-x)",
    (i, x) => 1 / (i ** 3 - x ** 3 + i - x),
  ],
  [
    "the derivative of arctan(x/i²)",
    "((1)/((_14)**2))/((1)+((x/((_14)**2))**2))",
    (i, x) => 1 / i ** 2 / (1 + (x / i ** 2) ** 2),
  ],
  [
    "√(1/i+x²/(i+1))/i",
    "(Math.sqrt((((1)/_14)+(((x)**2)/(_14+(1))))))/_14",
    (i, x) => Math.sqrt(1 / i + x ** 2 / (i + 1)) / i,
  ],
  ["sin(x/i)", "BuiltIn.sin((x/_14))", (i, x) => Math.sin(x / i)],
  ["arctan(x/i)", "Math.atan2((x/_14),(1))", (i, x) => Math.atan(x / i)],
  [
    "e^(x/i) sin(x/(i²+1))",
    "(Math.exp((x/_14)))*(BuiltIn.sin((x/(((_14)**2)+(1)))))",
    (i, x) => Math.exp(x / i) * Math.sin(x / (i ** 2 + 1)),
  ],
  // A spike in the angle, far from where the terms start.
  [
    "sin(1000/((i−70000)²+x²))",
    "BuiltIn.sin(((1000)/(((_14-(70000))**2)+((x)**2))))",
    (i, x) => Math.sin(1000 / ((i - 70000) ** 2 + x ** 2)),
  ],
];

describe("blocks give the total of every term", () => {
  test.each(terms)("%s", (_, term, f) => {
    const { fast, outside } = build(term);
    expect(outside).toContain("_gsum(");
    for (const x of [-7.3, -0.37, 0.61, 1.43, 2.6, 33.3, 517.77, 4321.5])
      for (const n of [300, 5000, 99999]) {
        const want = total((i) => f(i, x), n);
        // How large the terms are together: what rounding is measured by.
        const size = total((i) => Math.abs(f(i, x)), n);
        if (!Number.isFinite(want)) continue;
        expect(Math.abs(fast(n, x) - want) / size).toBeLessThan(2e-15);
      }
  });

  test("waves that never change with x", () => {
    const { fast } = build("(BuiltIn.sin(_14))/_14");
    const { fast: ln2 } = build("(BuiltIn.pow((-1),(_14+(1))))/_14");
    for (const n of [100, 70000, 1e12]) {
      expect(ln2(n, 0)).toBeCloseTo(
        Math.LN2 - (-1) ** n * (1 / (2 * n) - 1 / (4 * n * n)),
        // The next part of this series is 1/(8n⁴).
        8
      );
      if (n > 1e6) {
        expect(fast(n, 0)).toBeCloseTo((Math.PI - 1) / 2, 11);
        expect(ln2(n, 0)).toBeCloseTo(Math.LN2 - 1 / (2 * n), 14);
      }
    }
  });

  test("terms that never change with x", () => {
    const { fast } = build("(1)/((_14)**2)");
    const { fast: harmonic } = build("(1)/_14");
    // From the Euler–Maclaurin series.
    const n = 1e12;
    expect(fast(n, 0)).toBeCloseTo(Math.PI ** 2 / 6 - 1 / n, 15);
    expect(harmonic(n, 0)).toBeCloseTo(
      Math.log(n) + 0.5772156649015329 + 1 / (2 * n),
      13
    );
  });
});

/** The rounding error of a·b (Dekker). */
function lost(a: number, b: number) {
  const split = (v: number) => {
    const c = 134217729 * v;
    return c - (c - v);
  };
  const [x, u] = [split(a), split(b)];
  const [y, v] = [a - x, b - u];
  return x * u - a * b + x * v + y * u + y * v;
}
/** sin and cos of i·x without rounding i·x first. */
const sin = (i: number, x: number) =>
  Math.sin(i * x) + Math.cos(i * x) * lost(i, x);
const cos = (i: number, x: number) =>
  Math.cos(i * x) - Math.sin(i * x) * lost(i, x);

const waves: [string, string, (i: number, x: number) => number][] = [
  ["sin(ix)/i", "(BuiltIn.sin((_14*x)))/_14", (i, x) => sin(i, x) / i],
  [
    "cos(ix+1)/(i²+x²)",
    "(BuiltIn.cos(((_14*x)+(1))))/(((_14)**2)+((x)**2))",
    (i, x) =>
      (cos(i, x) * Math.cos(1) - sin(i, x) * Math.sin(1)) / (i ** 2 + x ** 2),
  ],
  [
    "(−1)^i/(i+x²)",
    "(BuiltIn.pow((-1),_14))/(_14+((x)**2))",
    (i, x) => (-1) ** i / (i + x ** 2),
  ],
  [
    "(−1)^(i+1) sin(ix)/√i",
    "((BuiltIn.pow((-1),(_14+(1))))*(BuiltIn.sin((_14*x))))/(Math.sqrt(_14))",
    (i, x) => ((-1) ** (i + 1) * sin(i, x)) / Math.sqrt(i),
  ],
  // Breaks among the terms, and past the last of them.
  [
    "sin(ix)/((i−2000)²+x²)",
    "(BuiltIn.sin((_14*x)))/(((_14-(2000))**2)+((x)**2))",
    (i, x) => sin(i, x) / ((i - 2000) ** 2 + x ** 2),
  ],
  [
    "sin(ix)/(i−100100.5)",
    "(BuiltIn.sin((_14*x)))/(_14-(100100.5))",
    (i, x) => sin(i, x) / (i - 100100.5),
  ],
];

describe("waves and alternating signs come from the two ends", () => {
  test.each(waves)("%s", (_, term, f) => {
    const { fast, outside } = build(term);
    expect(outside).toContain("r=_gwave(");
    for (const x of [-7.3, -0.37, 0.003, 0.061, 1.43, 2.6, 3.14, 6.28, 33.3])
      for (const n of [300, 1999, 5000, 99999]) {
        const want = total((i) => f(i, x), n);
        const size = total((i) => Math.abs(f(i, x)), n);
        const got = Math.abs(fast(n, x) - want) / size;
        expect(got).toBeLessThan(3e-15);
      }
  });

  test("the sawtooth, from its formula", () => {
    const { fast } = build("(BuiltIn.sin((_14*x)))/_14");
    for (const x of [0.5, 1, 2, 3])
      expect(fast(1e14, x)).toBeCloseTo((Math.PI - x) / 2, 12);
  });
});

test("a million million terms take a few hundred", () => {
  const { fast } = build("(1)/(_14+((x)**2))");
  fast(1e12, 0.5);
  const t = performance.now();
  for (let i = 0; i < 1000; i++) fast(1e12, i / 1000);
  expect(performance.now() - t).toBeLessThan(200);
});

describe("not summed by blocks", () => {
  test.each([
    ["remainders by many", "(BuiltIn.mod(_14,(70)))*x"],
    ["an exponential of the index", "(BuiltIn.pow((_14),_14))/x"],
    ["a break inside a break", "(1)/((1)+(Math.sqrt((_14+x))))"],
    ["steps of no whole length", "(Math.floor((_14/x)))*x"],
    ["a sine inside a break", "(1)/((2)+(BuiltIn.sin((x/_14))))"],
  ])("%s", (_, term) => {
    expect(optimizeLoops(source(term)).source).not.toContain("_gsum(");
    expect(optimizeLoops(source(term)).outside).not.toMatch(/q=_gsum\(/);
  });
});

test("polynomials are read whole", () => {
  const p = polynomial(parse("((_1+(2))*(_1-(3)))*_1")!, "_1")!;
  expect(p.map((c) => c.t === "num" && c.v)).toEqual([0, -6, -1, 1]);
  expect(polynomial(parse("(1)/_1")!, "_1")).toBeUndefined();
});

test("the places are right for every size of block", () => {
  // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
  const rule = new Function(`${SMOOTH_HELPERS}return _grule;`)() as (
    m: number
  ) => Float64Array;
  const sizes = Array.from({ length: 600 }, (_, i) => i + 32);
  for (const m of [...sizes, 4097, 99999]) {
    const r = rule(m);
    for (const k of [0, 2, 10, 20, 30]) {
      let got = 0;
      for (let j = 0; j < 32; j += 2) got += r[j + 1] * r[j] ** k;
      const want = total((i) => ((2 * i + 1 - m) / m) ** k, m - 1, 0);
      expect(Math.abs(got / want - 1)).toBeLessThan(3e-14);
    }
  }
});

test("a total too large for a number is left to Desmos at once", () => {
  const { fast } = build("(BuiltIn.pow(x,_14))/(_14+(1))");
  expect(fast(100000, 3)).toBe(Infinity);
});
