import "../../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import {
  goursatProfile,
  readGoursat,
  readGoursatData,
  type GoursatData,
} from "./goursat";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const none = new Map();

describe("the Goursat problem u_xt = F(x, t)", () => {
  test("reads u_xt = F, and leaves rows with u_t or u_xx to others", () => {
    const read = readGoursat("u_{xt}=x+t", cfg, none);
    expect(read && "F" in read && read.F(2, 3)).toBeCloseTo(5, 12);
    expect(readGoursat("u_{t}=u_{xx}", cfg, none)).toBeUndefined();
    expect(readGoursat("u_{xt}+u_{t}=0", cfg, none)).toBeUndefined();
  });

  test("refuses u in F, which this does not solve", () => {
    const read = readGoursat("u_{xt}=u", cfg, none);
    expect(read && "error" in read && read.error).toMatch(/may not contain/);
  });

  test("reads data on t = 0 and on x = 0", () => {
    const g = readGoursatData(
      String.raw`u\left(x,0\right)=\sin x`,
      "u",
      cfg,
      none
    ) as GoursatData;
    const h = readGoursatData(
      String.raw`u\left(0,t\right)=t`,
      "u",
      cfg,
      none
    ) as GoursatData;
    expect(g.line).toBe("t");
    expect(h.line).toBe("x");
    expect(g.f(1)).toBeCloseTo(Math.sin(1), 12);
  });

  test("u_xt = 1 with u(x, 0) = sin x, u(0, t) = t is xt + sin x + t", () => {
    const g: GoursatData = { line: "t", at: 0, f: Math.sin };
    const h: GoursatData = { line: "x", at: 0, f: (t) => t };
    const xs = Array.from({ length: 41 }, (_, i) => -2 + i * 0.1);
    const u = goursatProfile(() => 1, g, h, xs, 0.7);
    xs.forEach((x, i) =>
      expect(u[i]).toBeCloseTo(x * 0.7 + Math.sin(x) + 0.7, 9)
    );
  });

  test("a source in x and t, with x₀ off the grid", () => {
    // u_xt = 2x·cos t, u(x, 0) = x², u(0.35, t) = 0.1225: u = x² + (x² − 0.1225)sin t.
    const g: GoursatData = { line: "t", at: 0, f: (x) => x * x };
    const h: GoursatData = { line: "x", at: 0.35, f: () => 0.1225 };
    const xs = Array.from({ length: 401 }, (_, i) => -1 + i * 0.005);
    const u = goursatProfile((x, t) => 2 * x * Math.cos(t), g, h, xs, 1.1);
    xs.forEach((x, i) =>
      expect(u[i]).toBeCloseTo(x * x + (x * x - 0.1225) * Math.sin(1.1), 4)
    );
  });
});
