import { optimizeLoops } from "./optimizeLoops";
import { mayCancel, PRECISE_HELPERS, precisely } from "./precise";
import { HELPERS } from "./emitSum";
import { parse } from "./ast";

const BuiltIn = {
  pow: (a: number, b: number) =>
    a >= 0 || Number.isInteger(b) ? Math.pow(a, b) : NaN,
  log: Math.log,
  sin: Math.sin,
  cos: Math.cos,
  mod: (a: number, b: number) => a - b * Math.floor(a / b),
  factorial(n: number) {
    let out = 1;
    for (let i = 2; i <= n; i++) out *= i;
    return out;
  },
};

/** A loop from `lo` to `hi`, as Desmos compiles it. */
function build(term: string, start: 0 | 1, lo = 1, hi = "(Infinity)") {
  const source = `var _14,_15,_21,_23;
if((${lo})>${hi}||!isFinite(${hi}-(${lo}))){
_23=(${start});
}else{
_15=(${start});
for(_14=(${lo});_14<=${hi};_14++) {
_21=_15${start ? "*" : "+"}(${term});
if (_14<${hi}) {
_15=_21;
} else {
_23=_21;
}
}
}
return _23;`;
  const make = (outside: string, inner: string) =>
    // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
    new Function("BuiltIn", "_C", `${outside}return function(x){${inner}};`)(
      BuiltIn,
      []
    ) as (x: number) => number;
  const { outside, source: inner } = optimizeLoops(source);
  return { fast: make(outside, inner), plain: () => make("", source), outside };
}
const relative = (a: number, b: number) => Math.abs(a / b - 1);
const { PI, E, exp, log, sinh, sin, tanh, sqrt } = Math;

describe("sums with no last term", () => {
  test.each<[string, string, number, number, number?]>([
    ["1/i²", "(1)/((_14)**2)", 0, PI ** 2 / 6],
    ["1/i^1.1", "(1)/(BuiltIn.pow(_14,(1.1)))", 0, 10.58444846495081],
    [
      "1/(i²+x²)",
      "(1)/(((_14)**2)+((x)**2))",
      3,
      PI / 6 / tanh(3 * PI) - 1 / 18,
    ],
    ["1/(i(i+1))", "(1)/(_14*(_14+(1)))", 0, 1],
    ["1/i − 1/(i+1)", "((1)/_14)-((1)/(_14+(1)))", 0, 1],
    ["ln(i)/i²", "(BuiltIn.log(_14))/((_14)**2)", 0, 0.9375482543158437],
    // Its logarithms are of numbers within 10^−17 of 1.
    ["ln(1−1/i²)", "BuiltIn.log((1)-((1)/((_14)**2)))", 0, -log(2), 2],
    [
      "(−1)^i/√i",
      "(BuiltIn.pow((-1),_14))/(Math.sqrt(_14))",
      0,
      -0.6048986434216304,
    ],
    [
      "x^i/i, slowly",
      "(BuiltIn.pow(x,_14))/_14",
      0.99999,
      -Math.log1p(-0.99999),
    ],
    ["x^i/i, alternating", "(BuiltIn.pow(x,_14))/_14", -0.99, -log(1.99)],
    ["x^i/i!", "(BuiltIn.pow(x,_14))/(BuiltIn.factorial(_14))", 1, E - 1],
    ["i e^−i", "_14*(Math.exp((-_14)))", 0, exp(-1) / (1 - exp(-1)) ** 2],
    ["e^(−i²)", "Math.exp((-((_14)**2)))", 0, 0.386318602413326],
    ["1/(2^i+1)", "(1)/((BuiltIn.pow((2),_14))+(1))", 0, 0.7644997803484442],
    ["sin(ix)/i", "(BuiltIn.sin((_14*x)))/_14", 1, (PI - 1) / 2],
    ["the same near 0", "(BuiltIn.sin((_14*x)))/_14", 1e-9, (PI - 1e-9) / 2],
    ["the same at 0", "(BuiltIn.sin((_14*x)))/_14", 0, 0],
    [
      "the same beside a jump",
      "(BuiltIn.sin((_14*x)))/_14",
      -6.283185307179603,
      (1.69e-14 - PI) / 2,
    ],
    [
      "1/(i²+i√i)",
      "(1)/(((_14)**2)+(_14*(Math.sqrt(_14))))",
      0,
      0.9283658784176364,
    ],
    ["1−cos(x/i)", "(1)-(BuiltIn.cos((x/_14)))", 1, 0.7787585795527584],
    ["sin²(ix)/i²", "((BuiltIn.sin((_14*x)))**2)/((_14)**2)", 1, (PI - 1) / 2],
    ["odd squares", "(BuiltIn.mod(_14,(2)))/((_14)**2)", 0, PI ** 2 / 8],
    ["arctan(1/(2i²))", "Math.atan2(((1)/((2)*((_14)**2))),(1))", 0, PI / 4],
    [
      "1/i² from x on",
      "(_14>=x)?((1)/((_14)**2)):(0)",
      1000,
      1e-3 + 5e-7 + 1 / 6e9 - 1 / 3e16,
    ],
  ])("%s", (_, term, x, want, lo = 1) => {
    const got = build(term, 0, lo).fast(x);
    if (want === 0) expect(got).toBe(0);
    else expect(relative(got, want)).toBeLessThan(2e-15);
  });

  test.each([
    ["1/i", "(1)/_14"],
    ["1/√i", "(1)/(Math.sqrt(_14))"],
    ["i/(i²+1)", "_14/(((_14)**2)+(1))"],
    ["a steady term", "((1)*_14)/(_14+(1))"],
    ["(−1)^i", "BuiltIn.pow((-1),_14)"],
    ["1.0001^i", "BuiltIn.pow((1.0001),_14)"],
    ["sin i", "BuiltIn.sin(_14)"],
    ["a term no method takes", "(BuiltIn.sin(((_14)**2)))/_14"],
    ["one that feeds back", "(BuiltIn.pow(x,_14))*_15"],
  ])("undefined, and at once: %s", (_, term) => {
    expect(build(term, 0).fast(0.5)).toBeNaN();
  });
});

describe("products with no last factor", () => {
  test.each<[string, string, number, number, number?]>([
    ["1+1/i²", "(1)+((1)/((_14)**2))", 0, sinh(PI) / PI],
    ["1−x²/i²", "(1)-(((x)**2)/((_14)**2))", 2.5, sin(2.5 * PI) / (2.5 * PI)],
    ["Wallis", "((4)*((_14)**2))/(((4)*((_14)**2))-(1))", 0, PI / 2],
    ["cos(x/2^i)", "BuiltIn.cos((x/(BuiltIn.pow((2),_14))))", 1, sin(1)],
    ["1−x^i", "(1)-(BuiltIn.pow(x,_14))", 0.5, 0.2887880950866024],
    ["(i³−1)/(i³+1)", "(((_14)**3)-(1))/(((_14)**3)+(1))", 0, 2 / 3, 2],
  ])("%s", (_, term, x, want, lo = 1) => {
    expect(relative(build(term, 1, lo).fast(x), want)).toBeLessThan(3e-15);
  });
  test("undefined where the factors keep changing the total", () => {
    expect(build("(1)+((1)/_14)", 1).fast(0)).toBeNaN();
    expect(build("(2)-((1)/_14)", 1).fast(0)).toBeNaN();
  });
});

describe("long sums by way of simpler ones", () => {
  const terms: [string, string, 0 | 1][] = [
    [
      "sin(ix)cos(1.3ix)/i",
      "((BuiltIn.sin((_14*x)))*(BuiltIn.cos(((1.3)*(_14*x)))))/_14",
      0,
    ],
    [
      "sin(ix)arctan(x/i)",
      "(BuiltIn.sin((_14*x)))*(Math.atan2((x/_14),(1)))",
      0,
    ],
    ["x^i/(i+1.2)", "(BuiltIn.pow(x,_14))/(_14+(1.2))", 0],
    ["mod(i,3)/(i+x²)", "(BuiltIn.mod(_14,(3)))/(_14+((x)**2))", 0],
    ["|100x−i|/(i²+1)", "(Math.abs((((100)*x)-_14)))/(((_14)**2)+(1))", 0],
    ["1/i² from 100x on", "(_14>((100)*x))?((1)/((_14)**2)):(0)", 0],
    ["max(50x,1/i)", "Math.max((x*(50)),((1)/_14))", 0],
    [
      "e^(−i/1000)sin(ix)",
      "(Math.exp((-((0.001)*_14))))*(BuiltIn.sin((_14*x)))",
      0,
    ],
    ["1−x^i/2", "(1)-((0.5)*(BuiltIn.pow(x,_14)))", 1],
    ["(i+x)/(i+1)", "(_14+x)/(_14+(1))", 1],
  ];
  test.each(terms)("%s", (_, term, start) => {
    const { fast, plain } = build(term, start, 1, "(5003)");
    // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
    const one = new Function("BuiltIn", "_14", "x", `return ${term}`);
    for (const x of [-1.02, -0.37, 0, 0.0031, 0.5, 0.9995, 1.43, 3.1]) {
      const want = plain()(x);
      let size = start ? Math.abs(want) : 0;
      if (!start)
        for (let i = 1; i <= 5003; i++) size += Math.abs(one(BuiltIn, i, x));
      if (!Number.isFinite(want)) expect(fast(x)).not.toBeCloseTo(0, 300);
      // Desmos's own rounding is the larger part of this.
      else expect(Math.abs(fast(x) - want)).toBeLessThanOrEqual(3e-13 * size);
    }
  });
  test("√(i²+x²) − i keeps the digits that cancel", () => {
    const { fast } = build(
      "(Math.sqrt((((_14)**2)+((x)**2))))-_14",
      0,
      1,
      "(1000000)"
    );
    let want = 0;
    for (let i = 1e6; i > 0; i--) want += 1 / (sqrt(i * i + 1) + i);
    expect(relative(fast(1), want)).toBeLessThan(1e-13);
  });
});

test("sums of 32 digits", () => {
  const term = parse("(1)-(BuiltIn.cos(((1)/_14)))")!;
  expect(mayCancel(term, "_14")).toBe(true);
  expect(mayCancel(parse("((_14)**2)-_14")!, "_14")).toBe(false);
  expect(PRECISE_HELPERS).toContain("_qa");
  // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
  const f = new Function(
    `${HELPERS}return _14=>${precisely(term, "_14")}[0]`
  )();
  for (const i of [3, 1e3, 1e7, 1e12]) {
    const s = sin(1 / i / 2);
    expect(relative(f(i), 2 * s * s)).toBeLessThan(1e-15);
  }
});

/** All of these were found wrong, or missing, by random formulas. */
describe("found by random formulas", () => {
  const { abs, cos } = Math;
  const total = (f: (i: number) => number, start: 0 | 1, n = 300) => {
    let out: number = start;
    for (let i = 1; i <= n; i++) out = start ? out * f(i) : out + f(i);
    return out;
  };
  test.each<[string, string, (i: number) => number]>([
    [
      "1+e^(−2i+1)",
      "(1)+(Math.exp((((-2)*_14)+(1))))",
      (i) => 1 + exp(1 - 2 * i),
    ],
    ["1+3^(−i)", "(1)+(BuiltIn.pow((3),(-_14)))", (i) => 1 + 3 ** -i],
    [
      "1+2·3^(4−3i)",
      "(1)+((2)*(BuiltIn.pow((3),((4)-((3)*_14)))))",
      (i) => 1 + 2 * 3 ** (4 - 3 * i),
    ],
  ])("a product with a slope that is not 1: %s", (_, term, f) => {
    const { fast } = build(term, 1, 1, "(1500)");
    expect(relative(fast(0), total(f, 1))).toBeLessThan(1e-13);
  });
  test.each<[string, string, (i: number) => number, 0 | 1]>([
    [
      "factors that are 1 now and then",
      "(1)+((BuiltIn.mod(_14,(3)))/(BuiltIn.factorial(_14)))",
      (i) => (i > 150 ? 1 : 1 + (i % 3) / BuiltIn.factorial(i)),
      1,
    ],
    [
      "(−1)^i e^(−i)",
      "(BuiltIn.pow((-1),_14))*(Math.exp((-_14)))",
      (i) => (-1) ** i * exp(-i),
      0,
    ],
    [
      "|cos i|/2^i",
      "(Math.abs(BuiltIn.cos(_14)))/(BuiltIn.pow((2),_14))",
      (i) => abs(cos(i)) / 2 ** i,
      0,
    ],
    [
      "e^(−i^2.2), as Desmos writes it",
      "Math.exp((-((BuiltIn.sign(_14))*(Math.pow((Math.abs(_14)),(2.2))))))",
      (i) => exp(-(i ** 2.2)),
      0,
    ],
  ])("endless: %s", (_, term, f, start) => {
    expect(relative(build(term, start).fast(0), total(f, start))).toBeLessThan(
      1e-14
    );
  });
  test("a condition that may come true later is not trusted", () => {
    const late = "((_14>(200))?((1)/((_14)**2)):((1)/(BuiltIn.pow((2),_14))))";
    expect(build(late, 0).fast(0)).toBeNaN();
  });
});
