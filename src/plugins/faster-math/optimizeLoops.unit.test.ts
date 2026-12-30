import { optimizeLoops } from "./optimizeLoops";

/** Desmos's own versions, as read from its bundle on 2026-12-29. */
const BuiltIn = {
  pow: (a: number, b: number) =>
    a >= 0 || Number.isInteger(b) ? Math.pow(a, b) : NaN,
  sin: Math.sin,
  cos: Math.cos,
  factorial(n: number) {
    if (!Number.isInteger(n) || n < 0) return n < 0 ? Infinity : NaN;
    let out = 1;
    for (let i = 2; i <= n; i++) out *= i;
    return out;
  },
  nCr(n: number, k: number) {
    if (k < 0 || k > n) return 0;
    let out = 1;
    for (let i = 1; i <= k; i++) out = (out * (n - k + i)) / i;
    return Math.round(out);
  },
};

/** A loop in the exact shape Desmos compiles (captured from the live site). */
function loop(o: {
  lo?: string;
  hi: string;
  body: string;
  carried?: [name: string, first: string, next: string][];
  result?: string;
}) {
  const lo = o.lo ?? "(1)";
  const carried = o.carried ?? [["_15", "(0)", "_21"]];
  const [[, zero]] = carried;
  return `var _4,_14,_15,_21,_23;
_4=Math.round(x);
if(${lo}>${o.hi}||!isFinite(${o.hi}-${lo})){
_23=${zero};
}else{
${carried.map(([n, first]) => `${n}=${first};`).join("\n")}
for(_14=${lo};_14<=${o.hi};_14++) {
${o.body}
if (_14<${o.hi}) {
${carried.map(([n, , next]) => `${n}=${next};`).join("\n")}
} else {
_23=${o.result ?? "_21"};
}
}
}
return _23;`;
}
const sum = (term: string, hi = "_4", lo = "(1)") =>
  loop({ hi, lo, body: `_21=_15+(${term});` });

function compile(source: string) {
  // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
  return new Function("BuiltIn", "_C", source) as any;
}
function build(source: string, args = "x") {
  const { outside, source: inner } = optimizeLoops(source);
  const wrap = (out: string, src: string) =>
    compile(`${out}\nreturn (function(${args}){"use strict"; ${src}});`)(
      BuiltIn,
      []
    ) as (...xs: number[]) => number;
  return { fast: wrap(outside, inner), plain: wrap("", source), outside };
}

const BITS = 700n;
const ONE = 1n << BITS;
/** A double as an exact fixed-point number. */
function exact(x: number): bigint {
  let shift = 0n;
  while (!Number.isInteger(x)) {
    x *= 2;
    shift++;
  }
  return (BigInt(x) << BITS) >> shift;
}
const mul = (a: bigint, b: bigint) => (a * b) >> BITS;
function toNumber(a: bigint): number {
  const sign = a < 0n ? -1 : 1;
  if (a < 0n) a = -a;
  const drop = BigInt(Math.max(0, a.toString(2).length - 60));
  return sign * Number(a >> drop) * 2 ** Number(drop - BITS);
}
const relative = (got: number, want: number) =>
  Math.abs(got - want) / (Math.abs(want) || 1);

const xs = [
  -31.4, -7.3, -2, -1.5, -1, -0.99, -0.3, 0, 0.2, 0.999, 1, 1.5, 3, 12.7, 40,
  163.2,
];

describe("the same totals as Desmos's own loop", () => {
  const cases: Record<string, string> = {
    "sin(x)^i cos(x)^i":
      "(BuiltIn.pow((BuiltIn.sin(x)),_14))*(BuiltIn.pow((BuiltIn.cos(x)),_14))",
    "x^i/i!": "(BuiltIn.pow(x,_14))/(BuiltIn.factorial(_14))",
    "1/i^2": "(1)/((_14)**2)",
    "sin(ix)/i": "(BuiltIn.sin((_14*x)))/_14",
    "e^(-ix)": "Math.exp(((-_14)*x))",
    "cosine series":
      "((BuiltIn.pow((-1),_14))*(BuiltIn.pow(x,((2)*_14))))/(BuiltIn.factorial(((2)*_14)))",
    binomial: "(BuiltIn.nCr((10),_14))*(BuiltIn.pow(x,_14))",
    "x/i!": "x/(BuiltIn.factorial(_14))",
    "i^2 (1/2)^i": "((_14)**2)*(BuiltIn.pow((0.5),_14))",
    "sin(x)/(i+x^2)": "(BuiltIn.sin(x))/(_14+((x)**2))",
    Weierstrass: "(BuiltIn.cos(((Math.pow((3),_14))*x)))/(Math.pow((2),_14))",
    "x^(i/2)": "BuiltIn.pow(x,(_14/(2)))",
    "x^-i": "BuiltIn.pow(x,(-_14))",
    "two parts": "((BuiltIn.pow((0.3),_14))*x)-((BuiltIn.sin(x))/_14)",
  };
  for (const [name, term] of Object.entries(cases))
    test(name, () => {
      const { fast, plain, outside } = build(sum(term, "(30)"));
      expect(outside).not.toBe("");
      for (const x of xs) {
        const want = plain(x);
        const got = fast(x);
        if (!Number.isFinite(want)) continue;
        // Terms far larger than the total cost the plain loop its digits.
        const largest = Math.exp(Math.min(Math.abs(x), 5));
        const loose = name.includes("series") || name === "x^i/i!";
        if (loose && Math.abs(x) > 5) continue;
        expect(relative(got, want)).toBeLessThan(
          1e-13 * (loose ? largest : 1) * (Math.abs(want) < 1e-3 ? 1e3 : 1)
        );
      }
    });

  test("every number of terms, from none", () => {
    for (const [name, term] of Object.entries(cases)) {
      // Past x = 5 its terms cancel, and the plain loop is the one that is off.
      if (name === "cosine series") continue;
      const { fast, plain } = build(sum(term), "x");
      for (let n = -1; n <= 25; n++)
        if (Number.isFinite(plain(n)))
          expect(Math.abs(fast(n) - plain(n))).toBeLessThanOrEqual(
            1e-11 * Math.max(1, Math.abs(plain(n)))
          );
    }
  });
});

describe("closer to the true total than the plain loop", () => {
  test("a geometric sum with ratio next to 1", () => {
    const { fast } = build(sum("BuiltIn.pow(x,_14)", "(100000)"));
    for (const x of [1 - 1e-9, 1 + 3e-12, 0.9999, -0.99999, 1.00001]) {
      const r = exact(x);
      let p = ONE;
      let s = 0n;
      for (let i = 0; i < 100000; i++) {
        p = mul(p, r);
        s += p;
      }
      expect(relative(fast(x), toNumber(s))).toBeLessThan(2e-15);
    }
  });

  test("x^i/i! past where x^i and i! overflow", () => {
    const { fast, plain } = build(
      sum("(BuiltIn.pow(x,_14))/(BuiltIn.factorial(_14))", "(3000)", "(0)")
    );
    for (const x of [500, 699.5]) {
      const r = exact(x);
      let p = ONE;
      let s = ONE;
      for (let i = 1n; i <= 3000n; i++) {
        p = mul(p, r) / i;
        s += p;
      }
      expect(plain(x)).toBeNaN();
      expect(relative(fast(x), toNumber(s))).toBeLessThan(1e-15);
    }
  });

  test("a series whose terms cancel", () => {
    // cos x − 1, whose largest term at x = 30 is 10^12 times the total.
    const { fast, plain } = build(
      sum(
        "((BuiltIn.pow((-1),_14))*(BuiltIn.pow(x,((2)*_14))))/(BuiltIn.factorial(((2)*_14)))",
        "(80)"
      )
    );
    for (const x of [10, 20, 30])
      expect(Math.abs(fast(x) - (Math.cos(x) - 1))).toBeLessThan(1e-15);
    expect(Math.abs(plain(30) - (Math.cos(30) - 1))).toBeGreaterThan(1e-6);
  });

  test("the same with a whole number in each term", () => {
    // Its derivative, −sin x, as Desmos differentiates it.
    const { fast } = build(
      sum(
        "((BuiltIn.pow((-1),_14))*(((2)*_14)*(BuiltIn.pow(x,(((2)*_14)-(1))))))/(BuiltIn.factorial(((2)*_14)))",
        "(80)"
      )
    );
    for (const x of [10, 20, 30])
      expect(Math.abs(fast(x) + Math.sin(x))).toBeLessThan(1e-15);
    // −∫(1 − cos)/x: x^2n/(2n·(2n)!), against the same sum in long arithmetic.
    const { fast: over } = build(
      sum(
        "((BuiltIn.pow((-1),_14))*(BuiltIn.pow(x,((2)*_14))))/(((2)*_14)*(BuiltIn.factorial(((2)*_14))))",
        "(80)"
      )
    );
    let p = ONE;
    let s = 0n;
    for (let n = 1n; n <= 80n; n++) {
      p = (-p * 900n) / ((2n * n - 1n) * (2n * n));
      s += p / (2n * n);
    }
    expect(relative(over(30), toNumber(s))).toBeLessThan(1e-15);
  });

  test("a long sum of sines does not drift", () => {
    const { fast, plain } = build(
      sum("(BuiltIn.sin((_14*x)))/_14", "(100000)")
    );
    for (const x of [0.5, 2, 3.1])
      expect(Math.abs(fast(x) - plain(x))).toBeLessThan(1e-13);
  });
});

test("derivatives of sums, which Desmos carries beside the sum", () => {
  const source = loop({
    hi: "(40)",
    carried: [
      ["_15", "(0)", "_36"],
      ["_16", "(0)", "_37"],
    ],
    body: `_33=BuiltIn.factorial(_14);
_36=_15+((BuiltIn.pow(x,_14))/_33);
_37=((_14*(BuiltIn.pow(x,(_14-(1)))))/_33)+_16;`,
    result: "_37",
  }).replace("var _4", "var _16,_33,_36,_37,_4");
  const { fast, outside } = build(source);
  expect(outside).not.toBe("");
  for (const x of [0.5, 1, 3])
    expect(relative(fast(x), Math.exp(x))).toBeLessThan(1e-14);
});

test("products whose factors do not change are kept", () => {
  const { fast, plain, outside } = build(
    loop({
      hi: "_4",
      carried: [["_15", "(1)", "_21"]],
      body: "_21=_15*((1)+((1)/((_14)**2)));",
    })
  );
  expect(outside).toContain("k.push");
  for (const x of [5, 1000, 3, 0]) expect(fast(x)).toBe(plain(x));
  // sinh(π)/π less what the factors past 70,000 would still add. Desmos's
  // own loop is 1e-14 away.
  const all = (Math.sinh(Math.PI) / Math.PI) * Math.exp(-1 / 70000.5);
  expect(relative(fast(70000), all)).toBeLessThan(1e-15);
});

test("a graph's own variables cannot meet the names used inside", () => {
  const term =
    "((BuiltIn.pow(b,_14))*(BuiltIn.pow(s,_14)))/(BuiltIn.factorial(_14))";
  const { fast, plain } = build(sum(term, "(20)"), "x,b,s");
  expect(relative(fast(0, 0.7, 1.3), plain(0, 0.7, 1.3))).toBeLessThan(1e-15);
});

describe("left exactly as Desmos wrote them", () => {
  const untouched = (src: string) => {
    expect(optimizeLoops(src)).toEqual({ outside: "", source: src });
  };
  test("a condition that never settles", () => {
    untouched(sum("(BuiltIn.sin(_14)>x)?(1):(0)"));
  });
  test("compile-time arithmetic and lists", () => {
    untouched(sum("BuiltIn.MR.mul(x,_14)"));
    untouched(sum("[x,_14]"));
  });
  test("a total that feeds back into its terms", () => {
    untouched(sum("(BuiltIn.pow(x,_14))*_15"));
  });
  test("no loop at all", () => {
    untouched("return BuiltIn.sin(x);");
  });
});

test("ten million terms take no time", () => {
  const { fast } = build(
    sum(
      "(BuiltIn.pow((BuiltIn.sin(x)),_14))*(BuiltIn.pow((BuiltIn.cos(x)),_14))"
    )
  );
  const t = performance.now();
  for (let i = 0; i < 1000; i++) fast(1e7 + i);
  expect(performance.now() - t).toBeLessThan(100);
});

describe("waves with a square inside", () => {
  test.each([
    [
      "(BuiltIn.cos((((_14)**2)*x)))",
      (n: number, x: number) => Math.cos(n * n * x),
    ],
    [
      "((BuiltIn.sin(((((((_14)+(1)))**2)*x)-(_14))))/(_14))",
      (n: number, x: number) => Math.sin((n + 1) ** 2 * x - n) / n,
    ],
  ])("%s", (term, f) => {
    const { fast, outside } = build(sum(term, "(500)"));
    expect(outside).toContain("cw0");
    // With these x the angle itself has no rounding.
    for (const x of [-3.25, 0, 0.375, 1.5, 7.125]) {
      let want = 0;
      for (let n = 1; n <= 500; n++) want += f(n, x);
      expect(Math.abs(fast(x) - want)).toBeLessThan(5e-13);
    }
  });

  test("terms that leave only noise are left to Desmos", () => {
    const term = "(((-1)**(_14))*((x**(_14))/(BuiltIn.factorial(_14))))";
    const { fast, plain } = build(sum(term, "(1500)"));
    expect(fast(30)).toBeCloseTo(Math.exp(-30) - 1, 12);
    expect(fast(300)).toBe(plain(300));
  });
});
