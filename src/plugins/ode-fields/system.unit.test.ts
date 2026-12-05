/**
 * The planar-system engine against what is known independently of it: the
 * same numbers the mock-up measured, now held by tests.
 */
import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import { compileExpression } from "./equation";
import {
  cyclesOf,
  equilibria,
  trajectory,
  type Bounds,
  type PlanarSystem,
} from "./system";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

function system(fx: string, fy: string): PlanarSystem {
  const variables = ["x", "y", "t"];
  const f = compileExpression(fx, cfg, variables);
  const g = compileExpression(fy, cfg, variables);
  return {
    names: ["x", "y"],
    f: (x, y, t) => [f({ x, y, t }), g({ x, y, t })],
    autonomous: true,
  };
}
const near = (a: number, b: number, tol: number) =>
  expect(Math.abs(a - b)).toBeLessThan(tol);

describe("planar systems", () => {
  test("Van der Pol μ = 1: one attracting cycle, period 6.663287", () => {
    const sys = system("y", String.raw`\left(1-x^{2}\right)y-x`);
    const view: Bounds = { left: -5, right: 5, bottom: -4, top: 4 };
    const traj = trajectory(sys, 0.5, 0, 0, view);
    const [cycle] = cyclesOf(sys, traj, view);
    expect(cycle.stability).toBe("attracting");
    near(cycle.period, 6.663287, 1e-3);
    const origin = equilibria(sys, view);
    expect(origin).toHaveLength(1);
    expect(origin[0].kind).toBe("unstable spiral");
  });

  test("Lotka–Volterra: a center at (γ/δ, α/β) and a saddle at 0", () => {
    // α = 2/3, β = 1/3, γ = 1, δ = 1/3: the center is at (3, 2).
    const sys = system(
      String.raw`\frac{2}{3}x-\frac{1}{3}xy`,
      String.raw`\frac{1}{3}xy-y`
    );
    const view: Bounds = { left: -1, right: 8, bottom: -1, top: 6 };
    const found = equilibria(sys, view);
    const center = found.find((e) => e.kind === "center")!;
    near(center.x, 3, 1e-6);
    near(center.y, 2, 1e-6);
    expect(center.decidedBy).toBe("trajectories");
    expect(found.find((e) => Math.hypot(e.x, e.y) < 1e-6)!.kind).toBe("saddle");
  });

  test("triple rings: r = 1, 3 attract and r = 2 repels", () => {
    const shared = String.raw`\left(x^{2}+y^{2}-1\right)\left(x^{2}+y^{2}-4\right)\left(x^{2}+y^{2}-9\right)`;
    const sys = system(`-20y-x${shared}`, `20x-y${shared}`);
    const view: Bounds = { left: -4.5, right: 4.5, bottom: -3.7, top: 3.7 };
    const stability = (x0: number) => {
      const traj = trajectory(sys, x0, 0, 0, view);
      return cyclesOf(sys, traj, view).map((c) => ({
        r: Math.hypot(...c.points[0]),
        stability: c.stability,
        period: c.period,
      }));
    };
    // Between the rings, a trajectory runs forward onto an attracting ring
    // and backward onto the repelling one.
    const inner = stability(1.5);
    const ring = (r: number) => inner.find((c) => Math.abs(c.r - r) < 1e-3)!;
    expect(ring(1).stability).toBe("attracting");
    expect(ring(2).stability).toBe("repelling");
    near(ring(1).period, (2 * Math.PI) / 20, 1e-4);
    const outer = stability(2.5);
    expect(outer.find((c) => Math.abs(c.r - 3) < 1e-3)!.stability).toBe(
      "attracting"
    );
  });

  test("damped pendulum: stable spirals at 2kπ, saddles at odd π", () => {
    const sys = system("y", String.raw`-\sin x-\frac{1}{4}y`);
    const found = equilibria(sys, {
      left: -7,
      right: 7,
      bottom: -3,
      top: 3,
    });
    for (const e of found) {
      const k = Math.round(e.x / Math.PI);
      near(e.x, k * Math.PI, 1e-8);
      expect(e.kind).toBe(k % 2 === 0 ? "stable spiral" : "saddle");
    }
    expect(found).toHaveLength(5);
  });

  test("non-autonomous systems have no fixed equilibria", () => {
    const sys = { ...system("y", String.raw`-x+\cos t`), autonomous: false };
    expect(equilibria(sys, { left: -2, right: 2, bottom: -2, top: 2 })).toEqual(
      []
    );
  });
});
