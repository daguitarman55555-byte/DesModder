import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import {
  componentOf,
  extendRun,
  profileAt,
  readEvolution,
  readEvolutionData,
  sampleProfile,
  startRun,
  systemDomains,
  timedUnknown,
  type EvolutionData,
  type Method,
} from "./pde";
import { hll, spectrum } from "./shocks";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const L = String.raw;

/** Reads a system's rows as the plugin does, and solves it to T. */
function solveSystem(
  equations: string[],
  data: string[],
  T: number,
  range: [number, number],
  method: Method = "auto"
) {
  const unknowns = equations.map((l) => timedUnknown(l)!);
  const evs = equations.map((l) => {
    const ev = readEvolution(
      l,
      cfg,
      new Map(),
      unknowns.filter((u) => u !== timedUnknown(l))
    );
    if (!ev || "error" in ev) throw Error(ev?.error ?? `not read: ${l}`);
    return ev;
  });
  const datas: EvolutionData[] = evs.map(() => ({ boundaries: [] }));
  for (const row of data) {
    const c = evs.findIndex((ev) => readEvolutionData(row, ev, cfg, new Map()));
    if (c < 0) throw Error(`not data: ${row}`);
    const d = readEvolutionData(row, evs[c], cfg, new Map())!;
    if ("error" in d) throw Error(d.error);
    if (d.what === "initial") datas[c].initial = d;
    else if (d.what === "boundary") datas[c].boundaries.push(d.boundary);
  }
  const domains = systemDomains(datas, 1, { x: range, y: [0, 0] });
  const run = startRun(evs, datas, domains, T / 20, method);
  for (let k = 0; k < 4000 && !run.stopped && run.t < T; k++)
    extendRun(evs, run, domains, T, 1000);
  const at = profileAt(run, T)!;
  return {
    run,
    part: (c: number) => componentOf(run, at, c),
    value: (c: number, x: number) =>
      sampleProfile(run, componentOf(run, at, c), x, 0),
  };
}

describe("a system's waves", () => {
  test("eigenvalues bound the waves, a complex pair widened", () => {
    const [a, b] = spectrum(Float64Array.of(2, 1, 0, 1, 3, 1, 0, 1, 4), 3);
    expect(a).toBeCloseTo(3 - Math.sqrt(3), 8);
    expect(b).toBeCloseTo(3 + Math.sqrt(3), 8);
    expect(spectrum(Float64Array.of(0, -1, 1, 0), 2)).toEqual([-1, 1]);
    // Euler's gas in ρ, u, p: u − c, u, u + c with c² = γp/ρ.
    const [rho, u, p] = [0.5, 0.3, 0.8];
    const c = Math.sqrt((1.4 * p) / rho);
    const [lo, hi] = spectrum(
      Float64Array.of(u, rho, 0, 0, u, 1 / rho, 0, 1.4 * p, u),
      3
    );
    expect(lo).toBeCloseTo(u - c, 8);
    expect(hi).toBeCloseTo(u + c, 8);
  });
  test("HLL upwinds fully when every wave goes one way", () => {
    const AdU = Float64Array.of(3, -1);
    const dU = Float64Array.of(1, 1);
    const minus = new Float64Array(2);
    const plus = new Float64Array(2);
    hll(0.5, 2, AdU, dU, minus, plus);
    const plain = (a: Float64Array) => [...a].map((v) => v + 0);
    expect(plain(minus)).toEqual([0, 0]);
    expect(plain(plus)).toEqual([3, -1]);
    hll(-2, -0.5, AdU, dU, minus, plus);
    expect(plain(minus)).toEqual([3, -1]);
    expect(plain(plus)).toEqual([0, 0]);
  });
});

describe("shallow water", () => {
  // A shock from h = 2 down to h = 1 at rest, g = 1: Rankine–Hugoniot
  // gives u = √(3/4) behind it and the speed s = √3.
  const uL = Math.sqrt(3 / 4);
  const s = Math.sqrt(3);
  const h0 = L`h\left(x,0\right)=\frac{3}{2}-\frac{1}{2}\tanh\left(20x\right)`;
  const edges = (a: string, b: string) => [
    L`${a}_{x}\left(-4,t\right)=0`,
    L`${a}_{x}\left(6,t\right)=0`,
    L`${b}_{x}\left(-4,t\right)=0`,
    L`${b}_{x}\left(6,t\right)=0`,
  ];
  test("in h and hu, a conservation law: the shock moves at its true speed", () => {
    const { run, part, value } = solveSystem(
      [
        L`h_{t}=-m_{x}`,
        L`m_{t}=-\left(\frac{2m}{h}m_{x}-\frac{m^{2}}{h^{2}}h_{x}+hh_{x}\right)`,
      ],
      [
        h0,
        L`m\left(x,0\right)=${2 * uL}\left(\frac{1}{2}-\frac{1}{2}\tanh\left(20x\right)\right)`,
        ...edges("h", "m"),
      ],
      1.5,
      [-4, 6]
    );
    expect(run.stopped).toBeUndefined();
    expect(run.used).toBe("godunov");
    expect(run.why).toMatch(/conservation laws for h, m/);
    expect(value(0, 1.8)).toBeCloseTo(2, 1);
    expect(value(0, 3.4)).toBeCloseTo(1, 2);
    const h = part(0);
    const i = run.xs.findIndex((_, k) => h[k] < 1.5);
    expect(Math.abs(run.xs[i] - s * 1.5)).toBeLessThan(0.1);
    // No new extreme.
    expect(Math.max(...h)).toBeLessThan(2 + 1e-3);
    expect(Math.min(...h)).toBeGreaterThan(1 - 1e-3);
  });
  test("in h and u, conservation laws too, but for u: a slower shock", () => {
    const { run, part } = solveSystem(
      [
        L`h_{t}=-\left(uh_{x}+hu_{x}\right)`,
        L`u_{t}=-\left(uu_{x}+h_{x}\right)`,
      ],
      [
        h0,
        L`u\left(x,0\right)=${uL}\left(\frac{1}{2}-\frac{1}{2}\tanh\left(20x\right)\right)`,
        ...edges("h", "u"),
      ],
      1.5,
      [-4, 6]
    );
    expect(run.stopped).toBeUndefined();
    expect(run.used).toBe("godunov");
    // h_t + (hu)_x = 0 and u_t + (u²/2 + h)_x = 0: conserving u instead of
    // hu, its shocks are not water's.
    expect(run.why).toMatch(/conservation laws for h, u/);
    const h = part(0);
    const i = run.xs.findIndex((_, k) => h[k] < 1.5);
    expect(Math.abs(run.xs[i] - s * 1.5)).toBeGreaterThan(0.05);
  });
});

describe("Euler's gas", () => {
  test("Sod's tube in ρ, u, p: the shock, the contact, no new extreme", () => {
    const { run, part, value } = solveSystem(
      [
        L`r_{t}=-\left(ur_{x}+ru_{x}\right)`,
        L`u_{t}=-\left(uu_{x}+\frac{p_{x}}{r}\right)`,
        L`p_{t}=-\left(up_{x}+1.4pu_{x}\right)`,
      ],
      [
        L`r\left(x,0\right)=0.5625-0.4375\tanh\left(80\left(x-0.5\right)\right)`,
        L`u\left(x,0\right)=0`,
        L`p\left(x,0\right)=0.55-0.45\tanh\left(80\left(x-0.5\right)\right)`,
        L`r_{x}\left(0,t\right)=0`,
        L`r_{x}\left(1,t\right)=0`,
        L`u\left(0,t\right)=0`,
        L`u\left(1,t\right)=0`,
        L`p_{x}\left(0,t\right)=0`,
        L`p_{x}\left(1,t\right)=0`,
      ],
      0.2,
      [0, 1]
    );
    expect(run.stopped).toBeUndefined();
    expect(run.used).toBe("godunov");
    // γp u_x is not the slope of any flux: not in conservation form.
    expect(run.why).toMatch(/not in conservation form/);
    // Exact: ρ = 1 left of the rarefaction, 0.426 behind the contact (at
    // 0.685), 0.266 behind the shock (at 0.850), 0.125 past it.
    expect(value(0, 0.1)).toBeCloseTo(1, 2);
    expect(value(0, 0.6)).toBeCloseTo(0.426, 1);
    expect(value(0, 0.78)).toBeCloseTo(0.266, 1);
    expect(value(0, 0.95)).toBeCloseTo(0.125, 2);
    const rho = part(0);
    expect(Math.max(...rho)).toBeLessThan(1 + 1e-3);
    expect(Math.min(...rho)).toBeGreaterThan(0.125 - 1e-3);
  });
});
