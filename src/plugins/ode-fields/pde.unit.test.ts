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
  subscriptForm,
  type Evolution,
  type EvolutionData,
} from "./pde";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

test("∂ and ∇ as typed become subscripts", () => {
  expect(subscriptForm(String.raw`\frac{∂T}{∂t}=∇^{2}T`)).toBe("T_{t}=T_{xx}");
  expect(
    subscriptForm(String.raw`\frac{∂^{2}u}{∂t^{2}}=c^{2}\frac{∂^{2}u}{∂x^{2}}`)
  ).toBe("u_{tt}=c^{2}u_{xx}");
  expect(subscriptForm(String.raw`\frac{∂u}{∂t}+u\frac{∂u}{∂x}=0`)).toBe(
    "u_{t}+uu_{x}=0"
  );
  expect(subscriptForm(String.raw`\frac{∂u}{∂t}\left(x,0\right)=0`)).toBe(
    String.raw`u_{t}\left(x,0\right)=0`
  );
  // No t: Laplace's equation in the plane.
  expect(subscriptForm(String.raw`∇^{2}u=0`)).toBe(
    String.raw`\left(u_{xx}+u_{yy}\right)=0`
  );
  expect(subscriptForm("y=x")).toBeUndefined();
});

const evolution = (latex: string) => {
  const ev = readEvolution(subscriptForm(latex) ?? latex, cfg, new Map());
  if (!ev || "error" in ev) throw Error(ev?.error ?? "not an evolution");
  return ev;
};
function solveTo(ev: Evolution, rows: string[], T: number) {
  const data: EvolutionData = { boundaries: [] };
  for (const r of rows) {
    const d = readEvolutionData(r, ev, cfg, new Map());
    if (!d || "error" in d) throw Error(d ? d.error : `not data: ${r}`);
    if (d.what === "initial") data.initial = d;
    else if (d.what === "velocity") data.velocity = d.f;
    else if (d.what === "circle") (data.circles ??= []).push(d.circle);
    else data.boundaries.push(d.boundary);
  }
  const domain = domainOf(data, ev.dims, { x: [-1, 1], y: [-1, 1] });
  const run = startRun(ev, data, domain, ev.timeOrder ? T / 50 : 0);
  for (let k = 0; k < 2000 && !run.stopped; k++) {
    if (ev.timeOrder ? run.t >= T : run.settled) break;
    extendRun(ev, run, domain, T, 1000);
  }
  const at = profileAt(run, ev.timeOrder ? T : 0)!;
  return { run, at, u: (x: number, y = 0) => sampleProfile(run, at, x, y) };
}

test("heat: T = e^{−t} sin x on [0, π]", () => {
  const ev = evolution(String.raw`\frac{∂T}{∂t}=∇^{2}T`);
  expect(ev.timeOrder).toBe(1);
  const { u } = solveTo(
    ev,
    [
      String.raw`T\left(x,0\right)=\sin\left(x\right)`,
      String.raw`T\left(0,t\right)=0`,
      String.raw`T\left(\pi,t\right)=0`,
    ],
    1
  );
  // Second order in dx: about 2·10⁻⁵ at 241 points.
  expect(u(Math.PI / 2)).toBeCloseTo(Math.exp(-1), 4);
});

test("wave: u = cos t sin x, from u_t(x, 0) = 0", () => {
  const ev = evolution(String.raw`\frac{∂^{2}u}{∂t^{2}}=\frac{∂^{2}u}{∂x^{2}}`);
  expect(ev.timeOrder).toBe(2);
  const { u } = solveTo(
    ev,
    [
      String.raw`u\left(x,0\right)=\sin\left(x\right)`,
      String.raw`\frac{∂u}{∂t}\left(x,0\right)=0`,
      String.raw`u\left(0,t\right)=0`,
      String.raw`u\left(\pi,t\right)=0`,
    ],
    2
  );
  expect(u(Math.PI / 2)).toBeCloseTo(Math.cos(2), 3);
});

test("an insulated end: u_x = 0 keeps the heat in", () => {
  const ev = evolution(String.raw`T_{t}=T_{xx}`);
  const { run, u } = solveTo(
    ev,
    [
      String.raw`T\left(x,0\right)=\cos\left(x\right)+1`,
      String.raw`T_{x}\left(0,t\right)=0`,
      String.raw`T_{x}\left(\pi,t\right)=0`,
    ],
    1
  );
  // T = 1 + e^{−t} cos x.
  expect(u(0)).toBeCloseTo(1 + Math.exp(-1), 3);
  expect(run.stopped).toBeUndefined();
});

test("a beam, fourth order: u_t = −u_xxxx gives e^{−t} sin x", () => {
  const ev = evolution(String.raw`u_{t}=-u_{xxxx}`);
  expect(ev.spaceOrder).toBe(4);
  const { u } = solveTo(
    ev,
    [
      String.raw`u\left(x,0\right)=\sin\left(x\right)`,
      String.raw`u\left(0,t\right)=0`,
      String.raw`u\left(\pi,t\right)=0`,
    ],
    0.5
  );
  expect(u(Math.PI / 2)).toBeCloseTo(Math.exp(-0.5), 2);
});

test("third order with joined ends: u_t = −u_xxx carries sin x left", () => {
  const ev = evolution(String.raw`u_{t}=-u_{xxx}`);
  const { run, u } = solveTo(
    ev,
    [
      String.raw`u\left(x,0\right)=\sin\left(x\right)`,
      String.raw`u\left(0,t\right)=u\left(2\pi,t\right)`,
    ],
    1
  );
  expect(run.stopped).toBeUndefined();
  // u = sin(x + t).
  expect(u(1)).toBeCloseTo(Math.sin(2), 2);
  expect(u(4)).toBeCloseTo(Math.sin(5), 2);
});

test("nonlinear first order solved on the grid: u_t + u_x² = 0", () => {
  const ev = evolution(String.raw`u_{t}+u_{x}^{2}=0`);
  // u = x − t solves it with slope 1 everywhere.
  const { u } = solveTo(
    ev,
    [
      String.raw`u\left(x,0\right)=x`,
      String.raw`u_{x}\left(0,t\right)=1`,
      String.raw`u_{x}\left(1,t\right)=1`,
    ],
    0.5
  );
  expect(u(0.5)).toBeCloseTo(0, 3);
});

test("heat in the plane: e^{−2t} sin x sin y on [0, π]²", () => {
  const ev = evolution(
    String.raw`\frac{∂u}{∂t}=∇^{2}u`.replace("∇^{2}u", "u_{xx}+u_{yy}")
  );
  expect(ev.dims).toBe(2);
  const { u } = solveTo(
    ev,
    [
      String.raw`u\left(x,y,0\right)=\sin\left(x\right)\sin\left(y\right)`,
      String.raw`u\left(0,y,t\right)=0`,
      String.raw`u\left(\pi,y,t\right)=0`,
      String.raw`u\left(x,0,t\right)=0`,
      String.raw`u\left(x,\pi,t\right)=0`,
    ],
    0.25
  );
  expect(u(Math.PI / 2, Math.PI / 2)).toBeCloseTo(Math.exp(-0.5), 3);
});

test("Laplace: the harmonic x² − y² from its edges", () => {
  const ev = evolution(String.raw`∇^{2}u=0`);
  expect(ev.timeOrder).toBe(0);
  const { run, u } = solveTo(
    ev,
    [
      String.raw`u\left(0,y\right)=-y^{2}`,
      String.raw`u\left(1,y\right)=1-y^{2}`,
      String.raw`u\left(x,0\right)=x^{2}`,
      String.raw`u\left(x,1\right)=x^{2}-1`,
    ],
    0
  );
  expect(run.settled).toBe(true);
  expect(u(0.5, 0.5)).toBeCloseTo(0, 4);
  expect(u(0.8, 0.3)).toBeCloseTo(0.64 - 0.09, 4);
});

test("Laplace on a disk and an annulus, from rows on circles", () => {
  const ev = evolution(String.raw`u_{xx}+u_{yy}=0`);
  const disk = solveTo(
    ev,
    [String.raw`u\left(\cos\theta,\sin\theta\right)=\cos\left(2\theta\right)`],
    0
  );
  expect(disk.run.settled).toBe(true);
  // x² − y² inside; the staircase edge costs a little accuracy.
  expect(disk.u(0.3, 0.2)).toBeCloseTo(0.05, 1);
  expect(disk.u(-0.1, 0.5)).toBeCloseTo(-0.24, 1);
  // Outside the circle is not part of the answer.
  expect(disk.u(0.95, 0.9)).toBeNaN();
  const ring = solveTo(
    ev,
    [
      String.raw`u\left(\cos t,\sin t\right)=0`,
      String.raw`u\left(3\cos t,3\sin t\right)=1`,
    ],
    0
  );
  expect(ring.run.settled).toBe(true);
  expect(ring.u(2, 0)).toBeCloseTo(Math.log(2) / Math.log(3), 1);
  expect(ring.u(0.2, 0.1)).toBeNaN();
});

test("special functions inside a PDE: Γ and a sum", () => {
  const ev = evolution(
    String.raw`T_{t}=\frac{T_{xx}}{\Gamma\left(1\right)}+\sum_{n=1}^{1}0`
  );
  // Slots: x, y, t, u, u_t, then u_x, u_xx.
  expect(ev.F(Float64Array.from([0, 0, 0, 0, 0, 0, 2]))).toBeCloseTo(2, 12);
});

test("refusals say what to change", () => {
  const order = readEvolution("u_{t}=u_{xxxxx}", cfg, new Map());
  expect(order && "error" in order && order.error).toMatch(/u_xxxx/);
  const mixed = readEvolution("u_{t}=u_{xt}", cfg, new Map());
  expect(mixed && "error" in mixed && mixed.error).toMatch(/Mixed/);
  const squared = readEvolution("u_{t}^{2}=u_{xx}", cfg, new Map());
  expect(squared && "error" in squared && squared.error).toMatch(/first power/);
});

// Counterexamples from the 2026-12-06 audit: each once gave a wrong answer
// without a word. Sampled values cannot settle linearity or constancy.
describe("no wrong answers from sampling", () => {
  const slotsWith = (ev: Evolution, d: string, value: number, x = 0) => {
    const s = new Float64Array(5 + ev.derivs.length);
    s[0] = x;
    s[5 + ev.derivs.indexOf(d)] = value;
    return s;
  };

  test("a nonlinear u_t that vanishes at every probe is refused", () => {
    const e = readEvolution(
      String.raw`u_{t}+\sin\left(4\pi u_{t}\right)=u_{xx}`,
      cfg,
      new Map()
    );
    expect(e && "error" in e && e.error).toMatch(/first power/);
  });

  test("a coefficient equal to 1 at the probes still varies with x", () => {
    const ev = evolution(
      String.raw`\left(1+\left(x-0.37\right)\left(x+1.21\right)\left(x-0.83\right)\right)u_{t}=u_{xx}`
    );
    const c = 1 + -0.37 * 1.21 * -0.83;
    expect(ev.F(slotsWith(ev, "xx", 2, 0))).toBeCloseTo(2 / c, 12);
    // A coefficient of parameters only is still one number, and right.
    const k = evolution(String.raw`\frac{u_{t}}{\pi}=3u_{xx}`);
    expect(k.F(slotsWith(k, "xx", 2))).toBeCloseTo(6 * Math.PI, 12);
  });

  test("0 = 1 is never 'settled'", () => {
    const ev = evolution(String.raw`u_{xx}-u_{xx}+u_{yy}-u_{yy}=1`);
    const { run } = solveTo(ev, [], 0);
    expect(run.settled).toBeFalsy();
    expect(run.stopped?.reason).toMatch(/cannot be met/);
  });

  test("starting data undefined on the domain stops the run", () => {
    const ev = evolution("u_{t}=u_{xx}");
    const { run } = solveTo(
      ev,
      [String.raw`u\left(x,0\right)=\ln\left(x\right)`],
      0.1
    );
    expect(run.stopped?.reason).toMatch(/undefined at x = -1/);
    expect(run.t).toBe(0);
  });
});
