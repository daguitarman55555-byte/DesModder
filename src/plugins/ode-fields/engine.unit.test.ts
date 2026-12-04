import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals, parseLatex } from "../../../text-mode-core";
import {
  compileEquation,
  parseInitialCondition,
  type Definitions,
} from "./equation";
import { normalizeODE } from "./notation";
import { realRoots } from "./polynomial";
import { traceIVP, traceLineField } from "./integrator";
import { exactSolution } from "./exact";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const equation = (s: string, defs?: Definitions, degrees = false) => {
  const eq = compileEquation(s, cfg, defs, degrees);
  if (!eq) throw Error(`Not an ODE: ${s}`);
  return eq;
};
const sample = (s: string, x = 2, y = 1) => equation(s).sample(x, [y]);

describe("native derivative notation", () => {
  test.each([
    "y'=x-y",
    "y′=x-y",
    "y'(x)=x-y",
    "y'\\left(x\\right)=x-y",
    "\\frac{dy}{dx}=x-y",
    "\\frac{d}{dx}y=x-y",
    "\\frac{d}{dx}y(x)=x-y",
    "dy/dx=x-y",
    "y^{(1)}=x-y",
  ])("%s", (s) => expect(sample(s).values).toEqual([1]));
  test("dots bind t rather than silently using x", () => {
    const eq = equation("\\dot{y}=t-y");
    expect(eq.independent).toBe("t");
    expect(eq.sample(3, [1]).values).toEqual([2]);
  });
  test("named dependent functions", () =>
    expect(equation("f'(t)=t-f(t)").sample(3, [1]).values).toEqual([2]));
  test("defined functions keep their ordinary derivative meaning", () => {
    const defs: Definitions = new Map([
      ["f", { args: ["x"], body: parseLatex(cfg, "x^2") }],
    ]);
    expect(compileEquation("f'(x)=2x", cfg, defs)).toBeUndefined();
  });
  test("ordinary expressions are untouched", () =>
    expect(normalizeODE("y=x^2")).toBeUndefined());
  test("mixed variables are refused", () =>
    expect(() => normalizeODE("\\frac{dy}{dx}+\\frac{dy}{dt}=0")).toThrow(
      "Mixed"
    ));
});
describe("first-order equations", () => {
  test.each([
    ["y'=xy", 2],
    ["y'+y=x", 1],
    ["y'=x+y^2", 3],
    ["y'=y(1-y)", 0],
    ["y'=\\sin(x)+y", 1 + Math.sin(2)],
    ["y'=e^x", Math.exp(2)],
    ["y'=\\frac{x+y}{x-y}", 3],
    ["(x+y)y'+x=0", -2 / 3],
    ["y'=\\sqrt{y}", 1],
  ])("%s", (s, expected) =>
    expect(sample(s).values[0]).toBeCloseTo(expected, 12)
  );
  test("both implicit branches", () =>
    expect(sample("(y')^2=y", 0, 4).values).toEqual([-2, 2]));
  test("no real branches", () =>
    expect(sample("(y')^2=y", 0, -1).status).toBe("none"));
  test("differential forms retain vertical directions", () => {
    expect(sample("x dx+y dy=0", 2, 1).values).toEqual([-2]);
    expect(sample("x dx+y dy=0", 2, 0).values).toEqual([Infinity]);
  });
  test("degenerate equations do not invent a zero slope", () =>
    expect(sample("xy'=0", 0, 1).status).toBe("all"));
  test("an inconsistent linear residual has no finite slope", () =>
    expect(sample("xy'=1", 0, 1).status).toBe("none"));
  test("domain holes survive coefficient extraction", () =>
    expect(sample("y'=\\frac{x}{x}", 0, 1).values).toEqual([]));
  test("nonlinear functions of the derivative are explicitly incomplete", () => {
    const eq = equation("\\sin(y')=0");
    expect(eq.kind).toBe("bounded-implicit");
    expect(eq.sample(0, [0]).status).toBe("unresolved");
    expect(
      eq.sample(0, [0]).values.some((v) => Math.abs(v - Math.PI) < 1e-7)
    ).toBe(true);
  });
  test("poles are not roots", () =>
    expect(sample("\\frac{1}{y'}=0").values).toEqual([]));
  test("parameters and functions expand from expression rows", () => {
    const defs: Definitions = new Map([
      ["a", { args: [], body: parseLatex(cfg, "2") }],
      ["f", { args: ["u"], body: parseLatex(cfg, "au^2") }],
    ]);
    expect(equation("y'=f(y)+a", defs).sample(0, [3]).values).toEqual([20]);
  });
  test("undefined parameters produce an actionable error", () =>
    expect(() => equation("y'=ky")).toThrow("Define k"));
  test("ordinary defined derivatives can occur inside an ODE", () => {
    const defs: Definitions = new Map([
      ["f", { args: ["u"], body: parseLatex(cfg, "u^3") }],
    ]);
    expect(equation("y'=f'(x)-y", defs).sample(2, [1]).values).toEqual([11]);
  });
  test("graph definitions keep their own scope", () => {
    const defs: Definitions = new Map([
      ["t", { args: [], body: parseLatex(cfg, "3") }],
      ["a", { args: [], body: parseLatex(cfg, "2t") }],
    ]);
    expect(equation("\\frac{dy}{dt}=a-y", defs).sample(10, [1]).values).toEqual(
      [5]
    );
  });
  test("undefined globals are not captured by ODE coordinates", () => {
    const defs: Definitions = new Map([
      ["f", { args: ["u"], body: parseLatex(cfg, "u+x") }],
    ]);
    expect(() => equation("y'=f(y)", defs)).toThrow("Define x");
  });
  test("piecewise explicit slopes", () => {
    expect(sample("y'=\\left\\{x<0:-1,1\\right\\}", -2, 0).values).toEqual([
      -1,
    ]);
    expect(sample("y'=\\left\\{x<0:-1,1\\right\\}", 2, 0).values).toEqual([1]);
  });
  test("degree mode matches the graph", () =>
    expect(
      equation("y'=\\sin(x)", undefined, true).sample(90, [0]).values[0]
    ).toBeCloseTo(1, 12));
  test("initial values allow exact constants", () =>
    expect(
      parseInitialCondition("y\\left(\\pi\\right)=\\frac{1}{2}", cfg, new Map())
    ).toMatchObject({ dependent: "y", at: Math.PI, value: 0.5, order: 0 }));
});
describe("root isolation", () => {
  test.each([
    [
      [-6, 11, -6, 1],
      [1, 2, 3],
    ],
    [[1, -4, 6, -4, 1], [1]],
    [[0, 0, 0, 1], [0]],
    [
      [4, 0, -5, 0, 1],
      [-2, -1, 1, 2],
    ],
  ])("polynomial %j", (coefficients, roots) => {
    const actual = realRoots(coefficients).values;
    expect(actual).toHaveLength(roots.length);
    roots.forEach((r, i) => expect(actual[i]).toBeCloseTo(r, 7));
  });
  test("small leading terms are not silently removed", () =>
    expect(realRoots([-1, 1e-20]).values[0]).toBeCloseTo(1e20, -6));
});
describe("adaptive integration", () => {
  const options = { rtol: 1e-9, atol: 1e-11, maxStep: 0.1 };
  test.each([[-3], [3]])("linear exact solution at %s", (end) => {
    const result = traceIVP((x, y) => [x - y[0]], 0, [1], end, options);
    expect(result.reason).toBe("complete");
    expect(result.points.at(-1)!.state[0]).toBeCloseTo(
      end - 1 + 2 * Math.exp(-end),
      7
    );
  });
  test("logistic solution", () => {
    const result = traceIVP(
      (_x, y) => [y[0] * (1 - y[0])],
      0,
      [0.5],
      4,
      options
    );
    expect(result.points.at(-1)!.state[0]).toBeCloseTo(
      1 / (1 + Math.exp(-4)),
      8
    );
  });
  test("a denominator guard prevents crossing a pole", () => {
    const result = traceIVP((x) => [1 / x], -1, [0], 1, {
      ...options,
      guard: (x) => [x],
    });
    expect(result.reason).not.toBe("complete");
    expect(result.points.every((p) => p.x < 0)).toBe(true);
  });
  test("finite-time blow-up terminates", () => {
    const result = traceIVP((_x, y) => [y[0] ** 2], 0, [1], 2, {
      ...options,
      maxMagnitude: 1e5,
    });
    expect(result.reason).toBe("growth-limit");
    expect(result.points.at(-1)!.x).toBeLessThan(1);
  });
  test("the work budget is enforced", () =>
    expect(
      traceIVP((_x, y) => [-1e6 * y[0]], 0, [1], 10, {
        ...options,
        maxSteps: 20,
        method: "explicit",
      }).reason
    ).toBe("step-limit"));
  test("the wall-clock budget terminates without claiming a full trace", () => {
    expect(
      traceIVP((_x, y) => y.slice(), 0, [1], 2, {
        ...options,
        maxMilliseconds: 0,
      }).reason
    ).toBe("time-limit");
  });
  test("stiff relaxation follows the known forced solution", () => {
    const result = traceIVP(
      (x, y) => [-1e5 * (y[0] - Math.cos(x)) - Math.sin(x)],
      0,
      [1],
      2,
      { rtol: 1e-7, atol: 1e-9, maxStep: 0.05, method: "stiff" }
    );
    expect(result.reason).toBe("complete");
    expect(result.points.at(-1)!.state[0]).toBeCloseTo(Math.cos(2), 6);
  });
});

describe("higher-order equations after first-order reduction", () => {
  test.each([
    "y''=-y",
    "\\frac{d^{2}y}{dx^{2}}=-y",
    "y^{(2)}=-y",
    "y''(x)=-y(x)",
  ])("%s", (s) => {
    const eq = equation(s);
    expect(eq.order).toBe(2);
    expect(eq.sample(0, [2, 3]).values).toEqual([-2]);
  });
  test("damped oscillator includes the first derivative state", () =>
    expect(equation("y''+2y'+y=0").sample(0, [2, 3]).values).toEqual([-8]));
  test("third and fourth order", () => {
    expect(equation("y'''=y''-y'").sample(0, [0, 2, 3]).values).toEqual([1]);
    expect(equation("y''''=y").sample(0, [2, 0, 0, 0]).values).toEqual([2]);
  });
  test("derivative initial conditions", () =>
    expect(parseInitialCondition("y'(0)=2", cfg, new Map())).toMatchObject({
      dependent: "y",
      order: 1,
      at: 0,
      value: 2,
    }));
  test("harmonic oscillator preserves the analytic trajectory", () => {
    const eq = equation("y''=-y");
    const trace = traceIVP(
      (x, y) => [y[1], eq.sample(x, y).values[0]],
      0,
      [1, 0],
      2 * Math.PI,
      { rtol: 1e-9, atol: 1e-11, maxStep: 0.05 }
    );
    expect(trace.reason).toBe("complete");
    expect(trace.points.at(-1)!.state[0]).toBeCloseTo(1, 8);
    expect(trace.points.at(-1)!.state[1]).toBeCloseTo(0, 8);
  });
});

describe("Desmos's arithmetic where JavaScript's differs", () => {
  // Desmos gives (-8)^{1/3} = -2 and \sqrt[3]{-8} = -2; the integration test
  // measures that against Desmos itself. Below the axis these are the slopes
  // of y' = y^{1/3}, the classic non-unique initial value problem at y = 0.
  test.each([
    String.raw`y'=y^{\frac{1}{3}}`,
    String.raw`y'=\sqrt[3]{y}`,
    String.raw`y'=\left(y\right)^{\frac{1}{3}}`,
  ])("%s has a real slope below the axis", (s) => {
    const [slope] = sample(s, 0, -8).values;
    expect(slope).toBeCloseTo(-2, 12);
  });
  test("an even root of a negative stays undefined", () =>
    expect(sample(String.raw`y'=\sqrt{y}`, 0, -4).values).toEqual([]));
  test("odd numerator and denominator", () =>
    expect(sample(String.raw`y'=y^{\frac{2}{3}}`, 0, -8).values[0]).toBeCloseTo(
      4,
      12
    ));
  test("logarithm to a base", () =>
    expect(sample(String.raw`y'=\log_{2}y`, 0, 8).values[0]).toBeCloseTo(
      3,
      12
    ));
});

test("an integral's dx is not a differential form", () =>
  expect(normalizeODE(String.raw`\int_{0}^{1}xdx+dy`)).toBeUndefined());

describe("no elementary solution: y' = cos(e^{y^2})", () => {
  // Rafael's example. No formula exists, so the curve is the numerical one and
  // its accuracy has to be measured against something independent. The
  // equation is autonomous, so x is a function of y along a solution:
  //   x − x₀ = ∫_{y₀}^{y} ds / cos(e^{s²}),
  // an ordinary integral that composite Simpson's rule settles to ~1e-12 while
  // the integrand stays away from zero. The solution can never reach a zero of
  // cos(e^{y²}), since those are equilibria; it approaches the nearest one.
  const latex = String.raw`y'=\cos\left(e^{y^{2}}\right)`;
  const g = (s: number) => 1 / Math.cos(Math.exp(s * s));
  function simpson(a: number, b: number, n = 20000) {
    const h = (b - a) / n;
    let sum = g(a) + g(b);
    for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * g(a + i * h);
    return (sum * h) / 3;
  }
  /** The plugin's own trace, at the plugin's default tolerance of 1e-7. */
  function trace(y0: number, end = 6) {
    const eq = equation(latex);
    return traceIVP(
      (x, state) => [eq.sample(x, state).values[0]],
      0,
      [y0],
      end,
      { rtol: 1e-7, atol: 1e-9, maxStep: 0.1, maxSteps: 6000 }
    );
  }

  test.each([[0], [1.2], [-0.5]])(
    "from y(0) = %s the curve matches the quadrature",
    (y0) => {
      const result = trace(y0);
      expect(result.reason).toBe("complete");
      let checked = 0;
      for (const { x, state } of result.points) {
        const [y] = state;
        // Where the integrand is large, the solution has nearly reached its
        // equilibrium and x(y) is ill-conditioned; check the rest.
        if (Math.abs(Math.cos(Math.exp(y * y))) < 0.05) continue;
        expect(Math.abs(simpson(y0, y) - x)).toBeLessThan(1e-6);
        checked++;
      }
      expect(checked).toBeGreaterThan(5);
    }
  );

  test("it settles on the equilibrium the field predicts", () => {
    // From y = 0, y' = cos(1) > 0 and y rises to the first zero of
    // cos(e^{y²}): e^{y²} = π/2, y = √(ln(π/2)).
    // The approach is exponential at rate 2y*·π/2 ≈ 2.1, so by x = 20 the
    // remaining gap is far below the tolerance checked.
    const [final] = trace(0, 20).points.at(-1)!.state;
    expect(final).toBeCloseTo(Math.sqrt(Math.log(Math.PI / 2)), 9);
  });

  test("the exact path refuses it, and nothing waits on that", () => {
    const eq = equation(latex);
    const condition = parseInitialCondition(
      String.raw`y\left(0\right)=0`,
      cfg,
      new Map()
    )!;
    const halves = [-3, 3].map((end) =>
      traceIVP((x, state) => [eq.sample(x, state).values[0]], 0, [0], end, {
        rtol: 1e-7,
        atol: 1e-9,
        maxStep: 0.1,
      })
    );
    const result = exactSolution(cfg, eq, new Map(), condition, halves, false);
    expect(result.ok).toBe(false);
  });
});

describe("integral curves through vertical tangents", () => {
  /** The plugin's slope for the line field, ±∞ on a vertical. */
  function lineSlope(latex: string) {
    const eq = equation(latex);
    return (x: number, y: number) => {
      const roots = eq.sample(x, [y]).values;
      if (roots.length === 1) return roots[0];
      const d = 1e-7 * (1 + Math.abs(x));
      const sides = [x - d, x + d].map((t) => eq.sample(t, [y]).values);
      return sides.every((s) => s.length === 1 && Math.abs(s[0]) > 1e6)
        ? Infinity
        : NaN;
    };
  }
  const box = { left: -10, right: 10, bottom: -10, top: 10 };
  const opts = {
    rtol: 1e-9,
    atol: 1e-11,
    maxStep: 0.05,
    maxSteps: 20000,
    maxLength: 100,
    box,
    closeTolerance: 1e-3,
  };

  test("y' = −x/y closes into a circle", () => {
    // As y(x) it stops at (±1, 0), where the slope is vertical.
    const trace = traceLineField(lineSlope("y'=-\\frac{x}{y}"), 0, 1, 1, opts);
    expect(trace.reason).toBe("closed");
    for (const { x, state } of trace.points)
      expect(Math.abs(Math.hypot(x, state[0]) - 1)).toBeLessThan(1e-6);
    // It went all the way round: through both vertical tangents.
    expect(Math.min(...trace.points.map((p) => p.state[0]))).toBeLessThan(
      -0.99
    );
  });

  test("y' = 1/x follows its asymptote and never crosses it", () => {
    const trace = traceLineField(lineSlope("y'=\\frac{1}{x}"), -1, 0, 1, opts);
    expect(trace.reason).toBe("left-view");
    expect(trace.points.every((p) => p.x < 0)).toBe(true);
  });

  test("Rafael's loop field follows the planar system it came from", () => {
    // With u = y − (3/10)sin 2x the row is x' = A x(x²−1) − x u,
    // u' = A u + x²(x²−1), A = ¼(½ − (x²−1)² − 2u²), written as one slope.
    // Integrating that system in time is an independent reference for where
    // the integral curve has to go, vertical tangents included.
    const latex = String.raw`y'=\frac{\frac{1}{4}\left(\frac{1}{2}-\left(x^{2}-1\right)^{2}-2\left(y-\frac{3}{10}\sin\left(2x\right)\right)^{2}\right)\left(y-\frac{3}{10}\sin\left(2x\right)\right)+x^{2}\left(x^{2}-1\right)}{\frac{1}{4}\left(\frac{1}{2}-\left(x^{2}-1\right)^{2}-2\left(y-\frac{3}{10}\sin\left(2x\right)\right)^{2}\right)x\left(x^{2}-1\right)-x\left(y-\frac{3}{10}\sin\left(2x\right)\right)}+\frac{3}{5}\cos\left(2x\right)`;
    const x0 = 0.5;
    const y0 = 0.2;
    const system = (_t: number, [x, u]: readonly number[]) => {
      const A = 0.25 * (0.5 - (x * x - 1) ** 2 - 2 * u * u);
      return [A * x * (x * x - 1) - x * u, A * u + x * x * (x * x - 1)];
    };
    const u0 = y0 - 0.3 * Math.sin(2 * x0);
    const reference = [-1, 1].flatMap((direction) =>
      traceIVP(system, 0, [x0, u0], 40 * direction, {
        rtol: 1e-11,
        atol: 1e-13,
        maxStep: 0.01,
        maxSteps: 200000,
      }).points.map((p) => [
        p.state[0],
        p.state[1] + 0.3 * Math.sin(2 * p.state[0]),
      ])
    );
    const traced = [1, -1].flatMap(
      (sense) =>
        traceLineField(lineSlope(latex), x0, y0, sense as 1 | -1, {
          ...opts,
          rtol: 1e-7,
          atol: 1e-9,
          maxStep: 0.02,
          maxLength: 15,
        }).points
    );
    // The curve does pass vertical tangents: x turns back on itself.
    const xs = traced.map((p) => p.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.5);
    let worst = 0;
    // Every point against every reference sample is quadratic; 300 spread
    // over the whole curve are enough to find a wrong turn anywhere.
    const every = Math.max(1, Math.floor(traced.length / 300));
    for (const { x, state } of traced.filter((_, i) => i % every === 0)) {
      let nearest = Infinity;
      for (const [rx, ry] of reference)
        nearest = Math.min(nearest, Math.hypot(rx - x, ry - state[0]));
      worst = Math.max(worst, nearest);
    }
    // The reference is sampled every ≤ 0.01 in time, so a point between two
    // samples can be up to about half a sample's travel away from both.
    expect(worst).toBeLessThan(5e-3);
  });
});
