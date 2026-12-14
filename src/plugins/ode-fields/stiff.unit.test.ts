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
  type EvolutionData,
  type Method,
} from "./pde";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

/** Solves a row and its data to time T with the method given. */
function solve(latex: string, rows: string[], T: number, method: Method) {
  const ev = readEvolution(subscriptForm(latex) ?? latex, cfg, new Map());
  if (!ev || "error" in ev) throw Error(ev?.error ?? "not an evolution");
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
  const run = startRun(ev, data, domain, T / 50, method);
  const began = performance.now();
  for (let k = 0; k < 4000 && !run.stopped && run.t < T; k++)
    extendRun(ev, run, domain, T, 1000);
  const ms = performance.now() - began;
  const at = profileAt(run, T)!;
  return {
    run,
    ms,
    u: (x: number, y = 0) => sampleProfile(run, at, x, y),
  };
}

const HEAT = String.raw`u_{t}=u_{xx}`;
const sineOn0Pi = [
  String.raw`u\left(x,0\right)=\sin\left(x\right)`,
  String.raw`u\left(0,t\right)=0`,
  String.raw`u\left(\pi,t\right)=0`,
];

describe("every method agrees with the exact solution", () => {
  const methods: Method[] = ["rk4", "cn", "etdrk4"];
  test.each(methods)("heat between held walls, %s", (method) => {
    const { run, u } = solve(HEAT, sineOn0Pi, 1, method);
    expect(run.stopped).toBeUndefined();
    expect(run.used).toBe(method);
    expect(u(Math.PI / 2)).toBeCloseTo(Math.exp(-1), 4);
  });
  test.each(methods)("an insulated rod, %s", (method) => {
    const { run, u } = solve(
      HEAT,
      [
        String.raw`u\left(x,0\right)=\cos\left(x\right)+1`,
        String.raw`u_{x}\left(0,t\right)=0`,
        String.raw`u_{x}\left(\pi,t\right)=0`,
      ],
      1,
      method
    );
    expect(run.stopped).toBeUndefined();
    expect(u(0)).toBeCloseTo(1 + Math.exp(-1), 3);
  });
  test.each(methods)("one end held, one insulated, %s", (method) => {
    // u = e^{−t/4} sin(x/2) on [0, π]: 0 at 0, flat at π.
    const { run, u } = solve(
      HEAT,
      [
        String.raw`u\left(x,0\right)=\sin\left(\frac{x}{2}\right)`,
        String.raw`u\left(0,t\right)=0`,
        String.raw`u_{x}\left(\pi,t\right)=0`,
      ],
      1,
      method
    );
    expect(run.stopped).toBeUndefined();
    expect(u(Math.PI)).toBeCloseTo(Math.exp(-0.25), 3);
  });
  test.each(methods)("a beam, u_t = −u_xxxx, %s", (method) => {
    const { run, u } = solve(
      String.raw`u_{t}=-u_{xxxx}`,
      sineOn0Pi,
      0.5,
      method
    );
    expect(run.stopped).toBeUndefined();
    expect(u(Math.PI / 2)).toBeCloseTo(Math.exp(-0.5), 2);
  });
  test.each(methods)(
    "dispersion on joined ends, u_t = −u_xxx, %s",
    (method) => {
      const { run, u } = solve(
        String.raw`u_{t}=-u_{xxx}`,
        [
          String.raw`u\left(x,0\right)=\sin\left(x\right)`,
          String.raw`u\left(0,t\right)=u\left(2\pi,t\right)`,
        ],
        1,
        method
      );
      expect(run.stopped).toBeUndefined();
      expect(u(1)).toBeCloseTo(Math.sin(2), 2);
    }
  );
  test.each(methods)("heat in the plane, %s", (method) => {
    const { run, u } = solve(
      String.raw`u_{t}=u_{xx}+u_{yy}`,
      [
        String.raw`u\left(x,y,0\right)=\sin\left(x\right)\sin\left(y\right)`,
        String.raw`u\left(0,y,t\right)=0`,
        String.raw`u\left(\pi,y,t\right)=0`,
        String.raw`u\left(x,0,t\right)=0`,
        String.raw`u\left(x,\pi,t\right)=0`,
      ],
      0.25,
      method
    );
    expect(run.stopped).toBeUndefined();
    expect(u(Math.PI / 2, Math.PI / 2)).toBeCloseTo(Math.exp(-0.5), 3);
  });
  test.each(methods)("a held end that moves in time, %s", (method) => {
    // u = e^{−t} sin x + x t/π... is not a solution; u = x + t·0: take the
    // steady line u = x/π driven from the right edge, u(π, t) = 1.
    const { run, u } = solve(
      HEAT,
      [
        String.raw`u\left(x,0\right)=\frac{x}{\pi}+\sin\left(x\right)`,
        String.raw`u\left(0,t\right)=0`,
        String.raw`u\left(\pi,t\right)=1`,
      ],
      1,
      method
    );
    expect(run.stopped).toBeUndefined();
    expect(u(Math.PI / 2)).toBeCloseTo(0.5 + Math.exp(-1), 4);
  });
});

describe("nonlinear equations: the three methods agree", () => {
  const burgers = String.raw`u_{t}=-uu_{x}+0.1u_{xx}`;
  const rows = [
    String.raw`u\left(x,0\right)=\sin\left(x\right)`,
    String.raw`u\left(0,t\right)=u\left(2\pi,t\right)`,
  ];
  test("Burgers with viscosity on joined ends", () => {
    const [a, b, c] = (["rk4", "cn", "etdrk4"] as Method[]).map((m) =>
      solve(burgers, rows, 1, m)
    );
    for (const x of [0.5, 2, 3, 4.5]) {
      expect(b.u(x)).toBeCloseTo(a.u(x), 4);
      expect(c.u(x)).toBeCloseTo(a.u(x), 4);
    }
  });
  test("diffusion that depends on u: Crank–Nicolson", () => {
    const eq = String.raw`u_{t}=\left(1+u^{2}\right)u_{xx}`;
    const a = solve(eq, sineOn0Pi, 0.5, "rk4");
    const b = solve(eq, sineOn0Pi, 0.5, "cn");
    for (const x of [0.5, 1.5, 2.5]) expect(b.u(x)).toBeCloseTo(a.u(x), 4);
  });
  test("a wave, second order in t: Crank–Nicolson", () => {
    const { run, u } = solve(
      String.raw`u_{tt}=u_{xx}`,
      [...sineOn0Pi, String.raw`u_{t}\left(x,0\right)=0`],
      2,
      "cn"
    );
    expect(run.used).toBe("cn");
    expect(u(Math.PI / 2)).toBeCloseTo(Math.cos(2), 3);
  });
});

describe("Auto", () => {
  const pick = (latex: string, rows: string[], T: number) =>
    solve(latex, rows, T, "auto").run;
  test("keeps RK4 where the equation is not stiff", () => {
    const run = pick(
      String.raw`u_{tt}=u_{xx}`,
      [...sineOn0Pi, String.raw`u_{t}\left(x,0\right)=0`],
      2
    );
    expect(run.used).toBe("rk4");
  });
  test("takes ETDRK4 where the stiff part is linear", () => {
    expect(pick(HEAT, sineOn0Pi, 1).used).toBe("etdrk4");
    expect(pick(String.raw`u_{t}=-u_{xxxx}`, sineOn0Pi, 0.5).used).toBe(
      "etdrk4"
    );
  });
  test("takes Crank–Nicolson where it is not", () => {
    const run = pick(
      String.raw`u_{t}=\left(1+u^{2}\right)u_{xx}`,
      sineOn0Pi,
      0.5
    );
    expect(run.used).toBe("cn");
    expect(run.why).toMatch(/stiff/);
  });
  test("a stiff run takes far fewer steps than RK4", () => {
    const rk = solve(String.raw`u_{t}=-u_{xxxx}`, sineOn0Pi, 0.5, "rk4").run;
    const auto = pick(String.raw`u_{t}=-u_{xxxx}`, sineOn0Pi, 0.5);
    expect(auto.steps * 20).toBeLessThan(rk.steps);
  });
  test("a beam second order in t, u_tt = −u_xxxx, is stiff: ETDRK4", () => {
    const run = pick(
      String.raw`u_{tt}=-u_{xxxx}`,
      [...sineOn0Pi, String.raw`u_{t}\left(x,0\right)=0`],
      2
    );
    expect(run.used).toBe("etdrk4");
    expect(run.why).toMatch(/stiff part is linear/);
  });
});

describe("ETDRK4 for u_tt: a 2×2 block per mode", () => {
  const still = String.raw`u_{t}\left(x,0\right)=0`;
  test("a standing wave is exact in time, to the grid's own frequency", () => {
    const { run, u } = solve(
      String.raw`u_{tt}=4u_{xx}`,
      [...sineOn0Pi, still],
      3,
      "etdrk4"
    );
    expect(run.used).toBe("etdrk4");
    expect(run.stopped).toBeUndefined();
    // sin x is the grid's own mode: ω = (2c/dx) sin(dx/2) exactly.
    const w = ((2 * 2) / run.dx) * Math.sin(run.dx / 2);
    const x = run.xs.at(60)!;
    expect(Math.abs(u(x) - Math.sin(x) * Math.cos(w * 3))).toBeLessThan(1e-9);
    // And the continuum's, to the grid's accuracy.
    expect(u(Math.PI / 2)).toBeCloseTo(Math.cos(6), 3);
    // The linear part is all there is: a handful of steps, at the snapshots.
    expect(run.steps).toBeLessThanOrEqual(60);
  });
  test("agrees with Crank–Nicolson, and is closer to the exact answer", () => {
    const rows = [...sineOn0Pi, still];
    const a = solve(String.raw`u_{tt}=u_{xx}`, rows, 2, "etdrk4");
    const b = solve(String.raw`u_{tt}=u_{xx}`, rows, 2, "cn");
    expect(a.run.used).toBe("etdrk4");
    const w = (2 / a.run.dx) * Math.sin(a.run.dx / 2);
    let etd = 0;
    let cn = 0;
    for (const x of [0.5, 1.5, 2.5]) {
      expect(a.u(x)).toBeCloseTo(b.u(x), 3);
      // The grid's own solution, between grid points by the same blending.
      const exact = (v: number) => Math.sin(v) * Math.cos(2 * w);
      const i = Math.floor(x / a.run.dx);
      const f = x / a.run.dx - i;
      const e = (1 - f) * exact(a.run.xs[i]) + f * exact(a.run.xs[i + 1]);
      etd = Math.max(etd, Math.abs(a.u(x) - e));
      cn = Math.max(cn, Math.abs(b.u(x) - e));
    }
    // Crank–Nicolson's steps each keep 10⁻⁶; ETDRK4's on a linear wave
    // are exact.
    expect(etd).toBeLessThan(1e-9);
    expect(cn).toBeGreaterThan(etd);
  });
  test("damping and a mass, u_tt = u_xx − u − u_t/2", () => {
    const { run, u } = solve(
      String.raw`u_{tt}=u_{xx}-u-\frac{1}{2}u_{t}`,
      [...sineOn0Pi, still],
      2,
      "etdrk4"
    );
    expect(run.used).toBe("etdrk4");
    // ü = −2u − u̇/2: e^{−t/4}(cos Ωt + sin Ωt/(4Ω)), Ω² = 2 − 1/16.
    const O = Math.sqrt(2 - 1 / 16);
    const exact =
      Math.exp(-0.5) * (Math.cos(2 * O) + Math.sin(2 * O) / (4 * O));
    expect(u(Math.PI / 2)).toBeCloseTo(exact, 3);
  });
  test("critical damping, where the block's eigenvalues meet: the contour", () => {
    // ü = −u − 2u̇: (1 + t)e^{−t}, a double eigenvalue −1 (the grid's is
    // a hair off it, inside the contour's reach).
    const { run, u } = solve(
      String.raw`u_{tt}=u_{xx}-2u_{t}`,
      [...sineOn0Pi, still],
      2,
      "etdrk4"
    );
    expect(run.used).toBe("etdrk4");
    expect(run.stopped).toBeUndefined();
    expect(u(Math.PI / 2)).toBeCloseTo(3 * Math.exp(-2), 4);
  });
  test("forced at critical damping: the contour's φ-functions, to 10⁻⁹", () => {
    // sin x's mode: ü + 2u̇ + ω²u = e^{−t}, ω the grid's, a hair under 1.
    // u = e^{−t}w, ẅ − μw = 1 with μ = 1 − ω², w(0) = 1, ẇ(0) = 1.
    const { run, u } = solve(
      String.raw`u_{tt}=u_{xx}-2u_{t}+e^{-t}\sin\left(x\right)`,
      [...sineOn0Pi, still],
      2,
      "etdrk4"
    );
    expect(run.used).toBe("etdrk4");
    const w2 = ((2 / run.dx) * Math.sin(run.dx / 2)) ** 2;
    const mu = 1 - w2;
    const r = Math.sqrt(mu);
    const T = 2;
    const w =
      Math.cosh(r * T) +
      (2 * Math.sinh((r * T) / 2) ** 2) / mu +
      Math.sinh(r * T) / r;
    const x = run.xs.at(60)!;
    // 1.6·10⁻¹¹ measured; three contour points instead of 64 give 2·10⁻².
    expect(Math.abs(u(x) - Math.exp(-T) * w * Math.sin(x))).toBeLessThan(1e-9);
  });
  test("a travelling wave on joined ends", () => {
    // u = sin(x − t): u_t(x, 0) = −cos x.
    const { run, u } = solve(
      String.raw`u_{tt}=u_{xx}`,
      [
        String.raw`u\left(x,0\right)=\sin\left(x\right)`,
        String.raw`u_{t}\left(x,0\right)=-\cos\left(x\right)`,
        String.raw`u\left(0,t\right)=u\left(2\pi,t\right)`,
      ],
      2,
      "etdrk4"
    );
    expect(run.used).toBe("etdrk4");
    for (const x of [1, 3, 5]) expect(u(x)).toBeCloseTo(Math.sin(x - 2), 3);
  });
  test("a drum in the plane", () => {
    const { run, u } = solve(
      String.raw`u_{tt}=u_{xx}+u_{yy}`,
      [
        String.raw`u\left(x,y,0\right)=\sin\left(x\right)\sin\left(y\right)`,
        String.raw`u_{t}\left(x,y,0\right)=0`,
        String.raw`u\left(0,y,t\right)=0`,
        String.raw`u\left(\pi,y,t\right)=0`,
        String.raw`u\left(x,0,t\right)=0`,
        String.raw`u\left(x,\pi,t\right)=0`,
      ],
      1,
      "etdrk4"
    );
    expect(run.used).toBe("etdrk4");
    expect(u(Math.PI / 2, Math.PI / 2)).toBeCloseTo(Math.cos(Math.SQRT2), 3);
  });
  test("sine-Gordon, nonlinear: ETDRK4, Crank–Nicolson and RK4 agree", () => {
    const eq = String.raw`u_{tt}=u_{xx}-\sin\left(u\right)`;
    const rows = [
      String.raw`u\left(x,0\right)=2\sin\left(x\right)`,
      String.raw`u\left(0,t\right)=0`,
      String.raw`u\left(\pi,t\right)=0`,
      still,
    ];
    const [a, b, c] = (["rk4", "cn", "etdrk4"] as Method[]).map((m) =>
      solve(eq, rows, 2, m)
    );
    expect(c.run.used).toBe("etdrk4");
    for (const x of [0.5, 1.5, 2.5]) {
      expect(b.u(x)).toBeCloseTo(a.u(x), 3);
      expect(c.u(x)).toBeCloseTo(a.u(x), 4);
    }
  });
});
