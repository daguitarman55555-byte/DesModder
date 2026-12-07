import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import {
  domainOf,
  extendRun,
  profileAt,
  readEvolution,
  readEvolutionData,
  sampleProfile,
  startRun,
  type Evolution,
  type EvolutionData,
  type Method,
} from "./pde";
import { FluxTable } from "./shocks";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const L = String.raw;

/** Solves one row with no edges given, to T. */
function solve(
  equation: string,
  initial: string,
  T: number,
  range: { x: [number, number]; y: [number, number] },
  method: Method = "auto"
) {
  const ev = readEvolution(equation, cfg, new Map()) as Evolution;
  if (!ev || "error" in ev) throw Error(`not read: ${equation}`);
  const d = readEvolutionData(initial, ev, cfg, new Map());
  if (!d || "error" in d || d.what !== "initial") throw Error("no start");
  const data: EvolutionData = { initial: d, boundaries: [] };
  const domain = domainOf(data, ev.dims, range);
  const run = startRun(ev, data, domain, T / 20, method);
  for (let k = 0; k < 4000 && !run.stopped && run.t < T; k++)
    extendRun(ev, run, domain, T, 1000);
  const at = profileAt(run, T)!;
  return {
    run,
    at,
    value: (x: number, y = 0) => sampleProfile(run, at, x, y),
  };
}
const line = { x: [-4, 8] as [number, number], y: [0, 0] as [number, number] };

describe("Godunov's flux", () => {
  const burgers = new FluxTable(200);
  burgers.make(-2, 2, (u) => u);
  test("a shock takes the larger flux, a rarefaction the smaller", () => {
    expect(burgers.godunov(1, 0) - burgers.value(0)).toBeCloseTo(0.5, 3);
    expect(burgers.godunov(0, 1) - burgers.value(0)).toBeCloseTo(0, 6);
  });
  test("a sonic rarefaction takes f at u = 0", () => {
    expect(burgers.godunov(-1, 1) - burgers.value(0)).toBeCloseTo(0, 6);
  });
});

describe("shocks on the grid", () => {
  const step = L`u\left(x,0\right)=\frac{1}{2}-\frac{1}{2}\tanh\left(20x\right)`;
  test("Auto picks Godunov and reads Burgers as a conservation law", () => {
    const { run } = solve(L`u_{t}=-uu_{x}`, step, 0.1, line);
    expect(run.used).toBe("godunov");
    expect(run.why).toMatch(/conservation law/);
  });
  test("Burgers' shock moves at half the jump, the Rankine–Hugoniot speed", () => {
    const { run, at, value } = solve(L`u_{t}=-uu_{x}`, step, 4, line);
    expect(run.stopped).toBeUndefined();
    // The shock from 1 down to 0 moves at (1 + 0)/2: at x = 2 by t = 4.
    expect(value(1.5)).toBeCloseTo(1, 2);
    expect(value(2.5)).toBeCloseTo(0, 2);
    const i = run.xs.findIndex((_, k) => at[k] < 0.5);
    expect(Math.abs(run.xs[i] - 2)).toBeLessThan(0.1);
    // No overshoot either side.
    expect(Math.max(...at)).toBeLessThan(1 + 1e-9);
    expect(Math.min(...at)).toBeGreaterThan(-1e-9);
  });
  test("a coefficient in x is no conservation law; it is still solved", () => {
    const { run, value } = solve(
      L`u_{t}=-\left(1+0x\right)u_{x}`,
      L`u\left(x,0\right)=e^{-x^{2}}`,
      2,
      line
    );
    expect(run.why).toMatch(/conservation law/);
    expect(value(2)).toBeCloseTo(1, 1);
    const moved = solve(
      L`u_{t}=-\frac{x+5}{5}u_{x}`,
      L`u\left(x,0\right)=e^{-x^{2}}`,
      1,
      line
    );
    expect(moved.run.used).toBe("godunov");
    expect(moved.run.why).toMatch(/Lax–Friedrichs/);
    // Along x′ = (x + 5)/5 from 0: x = 5(e^{t/5} − 1).
    const peak = 5 * (Math.exp(1 / 5) - 1);
    expect(moved.value(peak)).toBeGreaterThan(0.95);
  });
  test("u_t + u_x² = 0 from |x|: Hopf–Lax's answer", () => {
    // u = x²/4t inside |x| ≤ 2t, |x| − t outside.
    const { run, value } = solve(
      L`u_{t}=-u_{x}^{2}`,
      L`u\left(x,0\right)=\left|x\right|`,
      1,
      { x: [-6, 6], y: [0, 0] }
    );
    expect(run.used).toBe("godunov");
    expect(value(0)).toBeCloseTo(0, 1);
    expect(value(1)).toBeCloseTo(0.25, 1);
    expect(value(3)).toBeCloseTo(2, 2);
  });
  test("u_t + u_x² = 0 from −|x| keeps its kink", () => {
    // u = −|x| − t.
    const { value } = solve(
      L`u_{t}=-u_{x}^{2}`,
      L`u\left(x,0\right)=-\left|x\right|`,
      1,
      { x: [-6, 6], y: [0, 0] }
    );
    expect(value(0)).toBeCloseTo(-1, 1);
    expect(value(2)).toBeCloseTo(-3, 2);
  });
  test("Burgers in the plane: the front moves without new wiggles", () => {
    const { run, at, value } = solve(
      L`u_{t}=-u\left(u_{x}+u_{y}\right)`,
      L`u\left(x,y,0\right)=\frac{1}{2}-\frac{1}{2}\tanh\left(10\left(x+y\right)\right)`,
      2,
      { x: [-3, 3], y: [-3, 3] }
    );
    expect(run.used).toBe("godunov");
    expect(run.why).toMatch(/conservation law/);
    expect(Math.max(...at)).toBeLessThan(1 + 1e-9);
    expect(Math.min(...at)).toBeGreaterThan(-1e-9);
    // The jump from 1 to 0 across x + y = c: the flux along (1, 1) is u²,
    // so c moves at (1² − 0²)/(1 − 0) = 1, to x + y = 2 by t = 2.
    expect(value(0.75, 0.75)).toBeCloseTo(1, 1);
    expect(value(1.25, 1.25)).toBeCloseTo(0, 1);
  });
});
