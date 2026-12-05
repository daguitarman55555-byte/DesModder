/**
 * First-order PDEs by characteristics, against solutions known in closed
 * form. Every example here is in the mock-up (docs/mockups/pde-characteristics).
 */
import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import {
  entropy,
  failed,
  foldProfile,
  inlineData,
  readData,
  readPDE,
  shockCurves,
  solve,
  type Bounds,
  type Data,
  type PDE,
} from "./characteristics";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

function pde(latex: string) {
  const read = readPDE(latex, cfg);
  if (failed(read)) throw Error(read.error);
  return read;
}
function data(p: PDE & { inline?: string }, row?: string): Data {
  const d = row ? readData(row, p, cfg) : inlineData(p, p.inline!, cfg);
  if (!d || failed(d)) throw Error(d ? d.error : "not data");
  return d;
}
const VIEW: Bounds = { left: -3, right: 5, bottom: -0.3, top: 3 };
const gauss = (x: number) => Math.exp(-x * x);

/** The largest error of the fold profile at v = T against `exact`. */
function worst(
  p: PDE,
  d: Data,
  view: Bounds,
  T: number,
  exact: (h: number) => number
) {
  const sol = solve(p, d, view);
  const pieces = foldProfile(sol, T);
  let err = 0;
  let n = 0;
  for (const piece of pieces)
    for (const q of piece) {
      if (q.h < view.left || q.h > view.right) continue;
      err = Math.max(err, Math.abs(q.u - exact(q.h)));
      n++;
    }
  expect(n).toBeGreaterThan(15);
  return { err, sol, pieces };
}

describe("reading", () => {
  test("Burgers: quasilinear, a conservation law with speed u", () => {
    const p = pde(String.raw`u_{t}+uu_{x}=0\left\{e^{-x^{2}}\right\}`);
    expect(p.names).toEqual(["x", "t"]);
    expect(p.kind).toBe("quasilinear");
    expect(p.speed!(0.7)).toBeCloseTo(0.7, 12);
    expect(p.inline).toBe("e^{-x^{2}}");
  });
  test("x u_x + y u_y = u: linear, in (x, y)", () => {
    const p = pde(String.raw`xu_{x}+yu_{y}=u`);
    expect(p.names).toEqual(["x", "y"]);
    expect(p.kind).toBe("linear");
    expect(p.speed).toBeUndefined();
  });
  test("a Greek unknown: ρ_t + (1 − 2ρ) ρ_x = 0", () => {
    const p = pde(String.raw`\rho_{t}+\left(1-2\rho\right)\rho_{x}=0`);
    expect(p.unknown).toBe("rho");
    expect(p.speed!(0.25)).toBeCloseTo(0.5, 12);
    const d = data(
      p,
      String.raw`\rho\left(x,0\right)=\left\{x<0:0.25,1\right\}`
    );
    expect(d.g(-1)).toBe(0.25);
  });
  test("piecewise data typed after the equation", () => {
    const p = pde(
      String.raw`u_{t}+uu_{x}=0\left\{\left\{x<0:1,0\right\}\right\}`
    );
    const d = data(p);
    expect([d.g(-1), d.g(1)]).toEqual([1, 0]);
  });
  test("fully nonlinear is refused by name", () => {
    const r = readPDE(String.raw`u_{x}^{2}+u_{t}^{2}=1`, cfg);
    expect(failed(r) && r.error).toContain("first power");
  });
  test("one partial derivative is not a PDE", () => {
    const r = readPDE(String.raw`u_{t}=u`, cfg);
    expect(failed(r) && r.error).toContain("both partial derivatives");
  });
  test("data along a characteristic cannot be carried off it", () => {
    const p = pde(String.raw`u_{x}+0u_{t}=0\left\{x\right\}`);
    expect(solve(p, data(p), VIEW).error).toContain("runs along");
  });
});

describe("linear, against closed forms", () => {
  test("transport u_t + 2u_x = 0: u = g(x − 2t)", () => {
    const p = pde(String.raw`u_{t}+2u_{x}=0\left\{e^{-x^{2}}\right\}`);
    const { err, sol } = worst(p, data(p), VIEW, 1, (h) => gauss(h - 2));
    expect(err).toBeLessThan(1e-7);
    expect(sol.breaking).toBeUndefined();
  });
  test("stretching u_t + x u_x = 0: u = g(x e^{−t})", () => {
    const p = pde(String.raw`u_{t}+xu_{x}=0`);
    const d = data(p, String.raw`u\left(x,0\right)=e^{-x^{2}}`);
    const { err } = worst(p, d, VIEW, 1, (h) => gauss(h * Math.exp(-1)));
    expect(err).toBeLessThan(1e-7);
  });
  test("decay u_t + u_x = −u: u = g(x − t) e^{−t}", () => {
    const p = pde(String.raw`u_{t}+u_{x}=-u\left\{e^{-x^{2}}\right\}`);
    const { err } = worst(
      p,
      data(p),
      VIEW,
      1.5,
      (h) => gauss(h - 1.5) * Math.exp(-1.5)
    );
    expect(err).toBeLessThan(1e-7);
  });
  test("x u_x + y u_y = u with u(x, 1) = sin x: u = y sin(x/y)", () => {
    const p = pde(String.raw`xu_{x}+yu_{y}=u`);
    const d = data(p, String.raw`u\left(x,1\right)=\sin x`);
    const view = { left: -4, right: 4, bottom: 0.2, top: 3 };
    const { err } = worst(p, d, view, 2, (h) => 2 * Math.sin(h / 2));
    expect(err).toBeLessThan(1e-7);
  });
});

describe("Burgers u_t + u u_x = 0", () => {
  const p = pde(String.raw`u_{t}+uu_{x}=0\left\{e^{-x^{2}}\right\}`);
  const d = data(p);
  test("breaks at t = √e/√2 = 1.165822, at x = √2", () => {
    const sol = solve(p, d, VIEW);
    expect(sol.breaking).toBeDefined();
    expect(Math.abs(sol.breaking!.v - Math.sqrt(Math.E / 2))).toBeLessThan(
      1e-5
    );
    expect(Math.abs(sol.breaking!.h - Math.SQRT2)).toBeLessThan(1e-3);
    expect(Math.abs(sol.breaking!.foot - Math.SQRT1_2)).toBeLessThan(1e-3);
  });
  test("before breaking, the shock solution is the characteristics' one", () => {
    const ent = entropy(p, d, VIEW);
    if (failed(ent)) throw Error(ent.error);
    expect(ent.flux).toBe("convex");
    const sol = solve(p, d, VIEW);
    const [piece] = foldProfile(sol, 0.8);
    const inView = piece.filter((q) => q.h > -2 && q.h < 4);
    const { u } = ent.profile(
      0.8,
      inView.map((q) => q.h)
    );
    const err = Math.max(...inView.map((q, i) => Math.abs(q.u - u[i])));
    expect(err).toBeLessThan(1e-7);
    expect(
      ent.shocksAt(
        0.8,
        inView.map((q) => q.h)
      )
    ).toEqual([]);
  });
  test("after breaking: one shock, and ∫u dx = √π is kept", () => {
    const ent = entropy(p, d, VIEW);
    if (failed(ent)) throw Error(ent.error);
    const hs = Array.from({ length: 4001 }, (_, i) => -4 + (12 * i) / 4000);
    const { u } = ent.profile(3, hs);
    let mass = 0;
    for (let i = 1; i < hs.length; i++)
      mass += ((u[i] + u[i - 1]) / 2) * (hs[i] - hs[i - 1]);
    expect(Math.abs(mass - Math.sqrt(Math.PI))).toBeLessThan(2e-3);
    const shocks = ent.shocksAt(3, hs);
    expect(shocks).toHaveLength(1);
    // Rankine–Hugoniot for Burgers: the jump goes from high to low.
    expect(shocks[0].left).toBeGreaterThan(shocks[0].right);
    const curves = shockCurves(ent, d, VIEW, solve(p, d, VIEW).breaking);
    expect(curves).toHaveLength(1);
    // The shock starts where the characteristics first meet.
    expect(Math.abs(curves[0][0].v - Math.sqrt(Math.E / 2))).toBeLessThan(1e-5);
  });
  test("a jump down is a shock at speed ½", () => {
    const q = pde(
      String.raw`u_{t}+uu_{x}=0\left\{\left\{x<0:1,0\right\}\right\}`
    );
    const ent = entropy(q, data(q), VIEW);
    if (failed(ent)) throw Error(ent.error);
    const hs = Array.from({ length: 401 }, (_, i) => -1 + (3 * i) / 400);
    const [shock] = ent.shocksAt(2, hs);
    expect(Math.abs(shock.h - 1)).toBeLessThan(1e-6);
    expect(ent.at(0.5, 2).u).toBe(1);
    expect(ent.at(1.5, 2).u).toBe(0);
  });
  test("a jump folds at once, on the data line, at the jump", () => {
    const q = pde(
      String.raw`u_{t}+uu_{x}=0\left\{\left\{x<0:1,0\right\}\right\}`
    );
    const { breaking } = solve(q, data(q), VIEW);
    expect(breaking?.atOnce).toBe(true);
    expect(breaking!.v).toBe(0);
    expect(Math.abs(breaking!.h)).toBeLessThan(1e-9);
  });
  test("a jump up is a fan: u = x/t", () => {
    const q = pde(
      String.raw`u_{t}+uu_{x}=0\left\{\left\{x<0:0,1\right\}\right\}`
    );
    const ent = entropy(q, data(q), VIEW);
    if (failed(ent)) throw Error(ent.error);
    for (const x of [0.3, 0.5, 0.7])
      expect(Math.abs(ent.at(x, 1).u - x)).toBeLessThan(1e-6);
    const { fan } = ent.profile(1, [-0.5, 0.5, 1.5]);
    expect(fan).toEqual([false, true, false]);
    expect(ent.shocksAt(1, [-1, -0.5, 0, 0.5, 1, 1.5])).toEqual([]);
  });
});

describe("traffic ρ_t + (1 − 2ρ) ρ_x = 0, a concave flux", () => {
  test("a queue's back edge moves backward at speed 1 − ρL − ρR", () => {
    const p = pde(String.raw`\rho_{t}+\left(1-2\rho\right)\rho_{x}=0`);
    const d = data(
      p,
      String.raw`\rho\left(x,0\right)=\left\{x<0:0.25,1\right\}`
    );
    const ent = entropy(p, d, VIEW);
    if (failed(ent)) throw Error(ent.error);
    expect(ent.flux).toBe("concave");
    const hs = Array.from({ length: 401 }, (_, i) => -2 + (3 * i) / 400);
    const [shock] = ent.shocksAt(2, hs);
    // 1 − 0.25 − 1 = −0.25: at t = 2 the back of the queue is at x = −0.5,
    // though every car moves forward at 1 − ρ ≥ 0.
    expect(Math.abs(shock.h + 0.5)).toBeLessThan(1e-6);
    expect(shock.left).toBe(0.25);
    expect(shock.right).toBe(1);
    // The shock starts on the data line, at the jump, where the curves cross
    // at once: a characteristic from just left of 0 must not slip under it.
    const [curve] = shockCurves(ent, d, VIEW, solve(p, d, VIEW).breaking);
    expect(curve[0].v).toBe(0);
    expect(Math.abs(curve[0].h)).toBeLessThan(1e-3);
  });
});

test("a flux with an inflection is refused by name", () => {
  const p = pde(String.raw`u_{t}+u^{2}u_{x}=0`);
  const d = data(p, String.raw`u\left(x,0\right)=\left\{x<0:-1,1\right\}`);
  const ent = entropy(p, d, VIEW);
  expect(failed(ent) && ent.error).toContain("inflection");
});
