import "../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals } from "../../text-mode-core";
import { evaluate } from "../symbolic";
import { forTesting, solvePDE } from "./pdeExact";

// The benchmark's PDEs (docs/coverage/problems/benchmark.cjs), and for each
// general method a few equations of its kind that are not the benchmark's,
// so a method is tested as a method and not as one answer.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const benchmark = require("../../docs/coverage/problems/benchmark.cjs") as {
  id: string;
  rows: string[];
  check: {
    kind: string;
    vars?: string[];
    t0?: number;
    domain?: [number, number][];
    exact: (x: number, t: number) => number;
  };
}[];

const L = String.raw;
const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

function rowsOf(rows: readonly string[]) {
  const values: Record<string, number> = {};
  const rest: string[] = [];
  for (const row of rows) {
    const m = /^([a-zA-Z])=(-?\d+(?:\.\d+)?)$/.exec(row);
    if (m) values[m[1]] = Number(m[2]);
    else rest.push(row);
  }
  const [equation, ...data] = rest;
  return { equation, data, values };
}

/** The method that solved it, by the start of its description. */
function solved(rows: string[], exact: (x: number, t: number) => number) {
  const answer = solvePDE(cfg, rowsOf(rows));
  for (const x of [0.4, 0.9, 1.7])
    for (const t of [0.15, 0.45])
      expect(evaluate(answer.value, { x, t })).toBeCloseTo(exact(x, t), 7);
  return answer.method;
}

/** A method by a word of its description. */
const method = (word: string) =>
  forTesting.methods.find(([m]) => m.includes(word))!;

const { asinh, exp, log, sin, cos, sqrt } = Math;

describe("benchmark PDEs", () => {
  for (const p of benchmark.filter((b) => /^bm-P0[3-9]$/.test(b.id)))
    test(p.id, () => {
      const answer = solvePDE(cfg, rowsOf(p.rows));
      const [xn, tn] = p.check.vars ?? ["x", "t"];
      const [lo, hi] = p.check.domain?.[1] ?? [0.1, 1.1];
      for (const x of [0.3, 0.9, 1.7])
        for (const f of [0.2, 0.5]) {
          const t = lo + f * (hi - lo);
          expect(evaluate(answer.value, { [xn]: x, [tn]: t })).toBeCloseTo(
            p.check.exact(x, t),
            7
          );
        }
    });
});

describe("Liouville's change of variable", () => {
  test("heat in arsinh x on polynomial data", () => {
    // Krylov finds this one too, in x; either way it is the same answer.
    solved(
      [
        L`u_{t}=\left(1+x^{2}\right)u_{xx}+xu_{x}`,
        L`u\left(x,0\right)=\operatorname{arcsinh}\left(x\right)^{2}`,
      ],
      (x, t) => asinh(x) ** 2 + 2 * t
    );
  });
  test("a constant drift is left for the methods in X", () => {
    // a = x², b = 2x: drift (2x − x)/x = 1, so U_t = U_XX + U_X in ln x.
    solved(
      [
        L`u_{t}=x^{2}u_{xx}+2xu_{x}`,
        L`u\left(x,0\right)=\ln\left(x\right)^{2}`,
      ],
      (x, t) => (log(x) + t) ** 2 + 2 * t
    );
  });
  test("a wave in arsinh x", () => {
    const m = solved(
      [
        L`u_{tt}=\left(1+x^{2}\right)u_{xx}+xu_{x}`,
        L`u\left(x,0\right)=\sin\left(\operatorname{arcsinh}\left(x\right)\right)`,
      ],
      (x, t) => sin(asinh(x)) * cos(t)
    );
    expect(m).toMatch(/Liouville|Krylov|d'Alembert/);
  });
  test("a damped wave keeps its γ", () => {
    solved(
      [
        L`u_{tt}+2u_{t}=4\left(1+x^{2}\right)u_{xx}+4xu_{x}`,
        L`u\left(x,0\right)=\sin\left(\operatorname{arcsinh}\left(x\right)\right)`,
        L`u_{t}\left(x,0\right)=-\sin\left(\operatorname{arcsinh}\left(x\right)\right)`,
      ],
      // T'' + 2T' + 4T = 0, T(0) = 1, T'(0) = −1: e^{−t}cos(√3 t).
      (x, t) => sin(asinh(x)) * exp(-t) * cos(sqrt(3) * t)
    );
  });
  test("a drift that is not constant is refused", () => {
    const [, liouville] = method("Liouville");
    const p = forTesting.readProblem(
      cfg,
      rowsOf([
        L`u_{t}=\left(1+x^{2}\right)u_{xx}`,
        L`u\left(x,0\right)=e^{-x^{2}}`,
      ])
    );
    expect(liouville(p)).toBeUndefined();
  });
});

/** ξ with ξ + tΦ(ξ) = x, by Newton's method. */
function foot(Phi: (v: number) => number, dPhi: (v: number) => number) {
  return (x: number, t: number) => {
    let v = x;
    for (let i = 0; i < 80; i++) v -= (v + t * Phi(v) - x) / (1 + t * dPhi(v));
    return v;
  };
}

describe("characteristics inverted through W or a cubic", () => {
  test("Burgers on exponential data: Lambert's W", () => {
    const m = solved(
      [L`u_{t}+uu_{x}=0`, L`u\left(x,0\right)=e^{x}`],
      (x, t) => {
        // ξ + te^ξ = x, u = e^ξ.
        const xi = foot(exp, exp)(x, t);
        return exp(xi);
      }
    );
    expect(m).toMatch(/Lambert/);
  });
  test("Burgers on cubic data: Cardano, monotone", () => {
    const xi = foot(
      (v) => v ** 3,
      (v) => 3 * v * v
    );
    const m = solved(
      [L`u_{t}+uu_{x}=0`, L`u\left(x,0\right)=x^{3}`],
      (x, t) => xi(x, t) ** 3
    );
    expect(m).toMatch(/Cardano/);
  });
  test("a cubic with a square term is shifted first", () => {
    const Phi = (v: number) => v ** 3 + v * v + v;
    const xi = foot(Phi, (v) => 3 * v * v + 2 * v + 1);
    solved([L`u_{t}+uu_{x}=0`, L`u\left(x,0\right)=x^{3}+x^{2}+x`], (x, t) =>
      Phi(xi(x, t))
    );
  });
  test("Hamilton–Jacobi with exponential data", () => {
    // U_t + U_X² = 0: X = ξ + 2te^ξ, u = e^ξ + te^{2ξ}.
    const xi = foot(
      (v) => 2 * exp(v),
      (v) => 2 * exp(v)
    );
    solved(
      [L`u_{t}+\left(u_{x}\right)^{2}=0`, L`u\left(x,0\right)=e^{x}`],
      (x, t) => {
        const v = xi(x, t);
        return exp(v) + t * exp(2 * v);
      }
    );
  });
  test("Hamilton–Jacobi in arsinh x with a constant term", () => {
    // U_t + U_X²/2 + 1 = 0 in X = arsinh x, data X⁴/4.
    const xi = foot(
      (v) => v ** 3,
      (v) => 3 * v * v
    );
    solved(
      [
        L`u_{t}+\frac{1+x^{2}}{2}\left(u_{x}\right)^{2}+1=0`,
        L`u\left(x,0\right)=\frac{\operatorname{arcsinh}\left(x\right)^{4}}{4}`,
      ],
      (x, t) => {
        const v = xi(asinh(x), t);
        return v ** 4 / 4 + (t * v ** 6) / 2 - t;
      }
    );
  });
  test("a fold ahead (a shock) is left to the numerical solver", () => {
    const [, inverted] = method("Lambert");
    const p = forTesting.readProblem(
      cfg,
      rowsOf([L`u_{t}+uu_{x}=0`, L`u\left(x,0\right)=e^{-x}`])
    );
    expect(inverted(p)).toBeUndefined();
  });
});

describe("polar separation on disks and annuli", () => {
  /** Checked at points of the region, in x and y. */
  function region(
    rows: string[],
    exact: (x: number, y: number) => number,
    points: [number, number][]
  ) {
    const answer = solvePDE(cfg, rowsOf(rows));
    for (const [x, y] of points)
      expect(evaluate(answer.value, { x, y })).toBeCloseTo(exact(x, y), 8);
    expect(answer.method).toMatch(/polar/);
    return answer;
  }
  const inDisk: [number, number][] = [
    [0.1, 0.2],
    [-0.5, 0.3],
    [0.4, -0.6],
  ];
  test("Laplace on a disk of radius 2", () => {
    region(
      [
        L`u_{xx}+u_{yy}=0`,
        L`u\left(2\cos t,2\sin t\right)=\sin\left(2t\right)`,
      ],
      (x, y) => (x * y) / 2,
      inDisk
    );
  });
  test("Poisson with a constant source", () => {
    region(
      [L`u_{xx}+u_{yy}=4`, L`u\left(\cos\theta,\sin\theta\right)=0`],
      (x, y) => x * x + y * y - 1,
      inDisk
    );
  });
  test("modified Helmholtz: I₁", () => {
    // I₁ by its series, for the reference.
    const I1 = (z: number) => {
      let term = z / 2;
      let total = term;
      for (let k = 1; k < 40; k++) {
        term *= (z * z) / 4 / (k * (k + 1));
        total += term;
      }
      return total;
    };
    region(
      [L`u_{xx}+u_{yy}-u=0`, L`u\left(\cos\theta,\sin\theta\right)=\cos\theta`],
      (x, y) => {
        const r = Math.hypot(x, y);
        return (I1(r) / I1(1)) * (x / r);
      },
      inDisk
    );
  });
  test("an annulus needs ln r", () => {
    region(
      [
        L`u_{xx}+u_{yy}=0`,
        L`u\left(\cos\theta,\sin\theta\right)=0`,
        L`u\left(3\cos\theta,3\sin\theta\right)=1`,
      ],
      (x, y) => log(Math.hypot(x, y)) / log(3),
      [
        [1.5, 0.2],
        [-1, 1.4],
      ]
    );
  });
  test("data that is not a sum of modes is left to the numerical solver", () => {
    const [, polar] = method("polar");
    const p = forTesting.readProblem(
      cfg,
      rowsOf([
        L`u_{xx}+u_{yy}=0`,
        L`u\left(\cos\theta,\sin\theta\right)=\left|\sin\theta\right|`,
      ])
    );
    expect(polar(p)).toBeUndefined();
  });
});
