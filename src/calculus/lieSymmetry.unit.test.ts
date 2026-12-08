import "../tests/run_calc_for_tests";
import { describe, expect, it } from "@jest/globals";
import { buildConfigFromGlobals, parseLatex } from "../../text-mode-core";
import { evaluate, type Node } from "../symbolic";
import { solveBySymmetry } from "./lieSymmetry";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const parse = (s: string) => parseLatex(cfg, s);

/** Φ stays constant along a numerical solution from (x₀, y₀). */
function constantAlong(f: string, left: Node, x0: number, y0: number) {
  const F = parse(f);
  const slope = (x: number, y: number) => evaluate(F, { x, y });
  let x = x0;
  let y = y0;
  const h = 0.002;
  const start = evaluate(left, { x, y });
  for (let i = 0; i < 40; i++) {
    const k1 = slope(x, y);
    const k2 = slope(x + h / 2, y + (h / 2) * k1);
    const k3 = slope(x + h / 2, y + (h / 2) * k2);
    const k4 = slope(x + h, y + h * k3);
    y += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    x += h;
  }
  return Math.abs(evaluate(left, { x, y }) - start);
}

const rows: [string, string, number, number][] = [
  ["translation", String.raw`\sin\left(x+y\right)`, 0, 0],
  ["scaling", String.raw`\frac{y}{x}+\tan\left(\frac{y}{x}\right)`, 1, 1],
  ["shear", String.raw`\frac{y}{x+y^{2}}`, 1, 1],
  ["homogeneous", String.raw`\frac{x^{2}+y^{2}}{xy}`, 1, 2],
  ["shifted", String.raw`\frac{x+y-3}{x-y+1}`, 0, 0],
  ["riccati", String.raw`\frac{y^{2}}{x^{2}}+\frac{y}{x}+1`, 1, 0],
  ["homogeneous riccati", String.raw`\frac{y^{2}+2xy}{x^{2}}`, 1, 1],
  ["logarithmic", String.raw`\frac{y}{x}\ln\left(\frac{y}{x}\right)`, 1, 2],
];

describe("first-order equations by a Lie symmetry", () => {
  it.each(rows)("%s: %s", (_name, f, x0, y0) => {
    const out = solveBySymmetry(parse(f), parse(String(x0)), parse(String(y0)));
    expect(out).toBeDefined();
    if (!out) return;
    expect(constantAlong(f, out.relation.left, x0, y0)).toBeLessThan(1e-6);
  });

  it("solves for y where the relation inverts, on the branch through the start", () => {
    const at = (f: string, x0: number, y0: number, x: number) => {
      const out = solveBySymmetry(
        parse(f),
        parse(String(x0)),
        parse(String(y0))
      );
      return out?.explicit && evaluate(out.explicit, { x });
    };
    // y = x²/(2 − x), by a Möbius inversion of y/(x + y) = x/2.
    expect(at(String.raw`\frac{y^{2}+2xy}{x^{2}}`, 1, 1, 1.5)).toBeCloseTo(
      4.5,
      10
    );
    // y = x arcsin(x sin 1); the bars of ln|sin(y/x)| take their sign at the start.
    expect(
      at(String.raw`\frac{y}{x}+\tan\left(\frac{y}{x}\right)`, 1, 1, 0.5)
    ).toBeCloseTo(0.5 * Math.asin(0.5 * Math.sin(1)), 10);
    // y′ = sin(x + y): π/2 − x + 2arctan(x − 1), on past x = 2 where the
    // half-angle form 2arctan(x/(2 − x)) − x jumps by 2π.
    for (const x of [1, 3, 6])
      expect(at(String.raw`\sin\left(x+y\right)`, 0, 0, x)).toBeCloseTo(
        Math.PI / 2 - x + 2 * Math.atan(x - 1),
        10
      );
  });
});
