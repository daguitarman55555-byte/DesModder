/**
 * Systems in three variables against what is known of them: Lorenz's
 * equilibria, their eigenvalues, and its largest Lyapunov exponent.
 */
import {
  atEqualTimes,
  eigenvalues3,
  equilibria3,
  lyapunov,
  trajectory3,
  type System3,
} from "./system3";

// σ = 10, ρ = 28, β = 8/3.
const LORENZ: System3 = {
  names: ["x", "y", "z"],
  f: (x, y, z) => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z],
  autonomous: true,
};
const BOX = { xmin: -25, xmax: 25, ymin: -30, ymax: 30, zmin: 0, zmax: 50 };
const near = (a: number, b: number, tol: number) =>
  expect(Math.abs(a - b)).toBeLessThan(tol);

test("eigenvalues of a 3×3 matrix, real and complex", () => {
  const ev = eigenvalues3([
    [2, 0, 0],
    [0, 0, -3],
    [0, 3, 0],
  ]);
  near(ev[0].re, 2, 1e-12);
  near(ev[1].re, 0, 1e-12);
  near(Math.abs(ev[1].im), 3, 1e-12);
});

test("Lorenz: the origin and C± = (±6√2, ±6√2, 27), classified", () => {
  const eq = equilibria3(LORENZ, BOX);
  expect(eq).toHaveLength(3);
  const origin = eq.find((e) => Math.hypot(...e.at) < 1e-6)!;
  // λ = −8/3 and (−11 ± √1201)/2.
  const ev = origin.eigenvalues.map((e) => e.re);
  near(ev[0], (-11 + Math.sqrt(1201)) / 2, 1e-6);
  near(ev[1], -8 / 3, 1e-6);
  near(ev[2], (-11 - Math.sqrt(1201)) / 2, 1e-6);
  expect(origin.kind).toBe("saddle: 2 directions in, 1 out");
  const c = Math.sqrt((8 / 3) * 27);
  for (const s of [1, -1]) {
    const e = eq.find((q) => Math.sign(q.at[0]) === s)!;
    near(e.at[0], s * c, 1e-8);
    near(e.at[1], s * c, 1e-8);
    near(e.at[2], 27, 1e-8);
    // One real −13.85, and a pair 0.0940 ± 10.19i: barely unstable.
    expect(e.kind).toBe("spiral saddle: 1 direction in, 2 out");
    near(e.eigenvalues[2].re, -13.8546, 1e-3);
    near(e.eigenvalues[0].re, 0.09396, 1e-4);
    near(Math.abs(e.eigenvalues[0].im), 10.1945, 1e-3);
  }
});

test("Lorenz is chaotic: largest Lyapunov exponent ≈ 0.906", () => {
  const lambda = lyapunov(LORENZ, [1, 1, 1], 20, 400);
  near(lambda, 0.9056, 0.03);
});

test("a damped spiral is not: its exponent is negative", () => {
  const spiral: System3 = {
    names: ["x", "y", "z"],
    f: (x, y, z) => [-0.2 * x - y, x - 0.2 * y, -z],
    autonomous: true,
  };
  near(lyapunov(spiral, [1, 0, 1], 5, 40), -0.2, 0.02);
});

test("a trajectory stays on the attractor, and equal times are equal", () => {
  const traj = trajectory3(LORENZ, [1, 1, 1], 0, BOX, 30, 0);
  expect(traj.forwardEnd).toBe("complete");
  const late = traj.forward.filter((p) => p.t > 10);
  expect(Math.max(...late.map((p) => p.z))).toBeLessThan(50);
  const even = atEqualTimes(traj.forward, 0.01);
  near(even[100].t - even[99].t, 0.01, 1e-12);
  near(even.at(-1)!.t, 30, 0.011);
});
