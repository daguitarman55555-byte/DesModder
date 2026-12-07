import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import {
  carriesWaves,
  domainOf,
  extendRun,
  profileAt,
  readEvolution,
  readEvolutionData,
  startRun,
  type Domain,
  type Evolution,
  type EvolutionData,
  type Method,
} from "./pde";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const L = String.raw;

function read(latex: string): Evolution {
  const ev = readEvolution(latex, cfg, new Map());
  if (!ev || "error" in ev) throw Error(ev?.error ?? `not read: ${latex}`);
  return ev;
}

/** Solves one row on [−12, 12] with no edges given, to T. */
function solveOpen(
  equation: string,
  initial: string,
  T: number,
  sponge: number | undefined,
  method: Method = "rk4"
) {
  const ev = read(equation);
  const d = readEvolutionData(initial, ev, cfg, new Map());
  if (!d || "error" in d || d.what !== "initial") throw Error("no start");
  const data: EvolutionData = { initial: d, boundaries: [] };
  const domain: Domain = {
    ...domainOf(data, 1, { x: [-12, 12], y: [0, 0] }),
    sponge,
  };
  const run = startRun(ev, data, domain, T / 40, method);
  for (let k = 0; k < 4000 && !run.stopped && run.t < T; k++)
    extendRun(ev, run, domain, T, 1000);
  return { run, at: (t: number) => profileAt(run, t)! };
}
const biggest = (u: Float64Array) => Math.max(...u.map(Math.abs));

describe("open edges", () => {
  test("only rows that carry waves get a sponge", () => {
    expect(carriesWaves(read(L`u_{tt}=u_{xx}`))).toBe(true);
    expect(carriesWaves(read(L`u_{t}=-u_{x}+0.1u_{xx}`))).toBe(true);
    expect(carriesWaves(read(L`u_{t}=-u_{xxx}`))).toBe(true);
    expect(carriesWaves(read(L`u_{t}=u_{xx}`))).toBe(false);
    expect(carriesWaves(read(L`u_{t}=u_{xx}+u\left(1-u\right)`))).toBe(false);
  });

  const pulse = L`u\left(x,0\right)=e^{-4x^{2}}`;
  test.each([
    ["a narrow bump", pulse],
    ["a broad bump", L`u\left(x,0\right)=e^{-\frac{x^{2}}{4}}`],
    ["a short wave", L`u\left(x,0\right)=e^{-x^{2}}\cos\left(4x\right)`],
  ])("%s leaves instead of reflecting", (_, start) => {
    const open = solveOpen(L`u_{tt}=u_{xx}`, start, 30, 4);
    const walls = solveOpen(L`u_{tt}=u_{xx}`, start, 30, undefined);
    expect(open.run.stopped).toBeUndefined();
    // Without it the halves come back off the insulated ends.
    expect(biggest(walls.at(30))).toBeGreaterThan(0.2);
    expect(biggest(open.at(30))).toBeLessThan(0.01);
  });
  test("a speed read from the row: u_tt = 4u_xx", () => {
    const { at } = solveOpen(L`u_{tt}=4u_{xx}`, pulse, 15, 4);
    expect(biggest(at(15))).toBeLessThan(0.01);
  });
  test("inside the screen the wave is untouched until it leaves", () => {
    const { run, at } = solveOpen(
      L`u_{tt}=u_{xx}`,
      L`u\left(x,0\right)=e^{-x^{2}}`,
      3,
      4
    );
    // d'Alembert: half the pulse at x = ±3.
    const i = run.xs.findIndex((x) => x >= 3);
    const x = run.xs[i];
    expect(at(3)[i]).toBeCloseTo(0.5 * Math.exp(-((x - 3) ** 2)), 3);
  });
  test.each(["rk4", "cn"] as Method[])(
    "a moving bump leaves the line, %s",
    (method) => {
      const { run, at } = solveOpen(
        L`u_{t}=-u_{x}+0.01u_{xx}`,
        pulse,
        20,
        4,
        method
      );
      expect(run.stopped).toBeUndefined();
      expect(biggest(at(20))).toBeLessThan(0.01);
    }
  );
  test("a ring leaves the plane", () => {
    const ev = read(L`u_{tt}=u_{xx}+u_{yy}`);
    const d = readEvolutionData(
      L`u\left(x,y,0\right)=e^{-2\left(x^{2}+y^{2}\right)}`,
      ev,
      cfg,
      new Map()
    );
    if (!d || "error" in d || d.what !== "initial") throw Error("no start");
    const data: EvolutionData = { initial: d, boundaries: [] };
    const box: Domain = {
      ...domainOf(data, 2, { x: [-6, 6], y: [-6, 6] }),
      sponge: 1,
    };
    const walls: Domain = { ...box, sponge: undefined };
    const solve = (domain: Domain) => {
      const run = startRun(ev, data, domain, 0.5, "rk4");
      for (let k = 0; k < 4000 && !run.stopped && run.t < 16; k++)
        extendRun(ev, run, domain, 16, 1000);
      return biggest(profileAt(run, 16)!);
    };
    // A ring in the plane thins as 1/√r and has a tail; what stays on the
    // grid with walls is several times what stays with open edges.
    const kept = solve(box);
    expect(kept).toBeLessThan(0.02);
    expect(solve(walls)).toBeGreaterThan(3 * kept);
  });
});
