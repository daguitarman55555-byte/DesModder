/**
 * The matched layer at a line's open ends, measured against the same grid
 * on an endless line: each case's difference symbols stepped exactly by FFT
 * from the same start, so what is left is what the ends sent back.
 */
import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import {
  extendRun,
  profileAt,
  readEvolution,
  readEvolutionData,
  startRun,
  systemCarriesWaves,
  systemDomains,
  timedUnknown,
  type EvolutionData,
  type Method,
} from "./pde";
import { Fft } from "./fft";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const L = String.raw;

/** 2 × 2 complex matrix as [re00, re01, re10, re11, im00, …]. */
type C2 = number[];
const mul = (a: C2, b: C2): C2 => {
  const out = new Array(8).fill(0);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 2; k++) {
        const ar = a[i * 2 + k];
        const ai = a[4 + i * 2 + k];
        const br = b[k * 2 + j];
        const bi = b[4 + k * 2 + j];
        out[i * 2 + j] += ar * br - ai * bi;
        out[4 + i * 2 + j] += ar * bi + ai * br;
      }
  return out;
};
/** e^{M t} by scaling and squaring a Taylor series. */
function expm(M: C2, t: number): C2 {
  let norm = 0;
  for (const v of M) norm = Math.max(norm, Math.abs(v));
  const sq = Math.max(0, Math.ceil(Math.log2(norm * t * 4 + 1)));
  const A = M.map((v) => (v * t) / 2 ** sq);
  let term: C2 = [1, 0, 0, 1, 0, 0, 0, 0];
  let sum: C2 = [...term];
  for (let k = 1; k < 20; k++) {
    term = mul(term, A).map((v) => v / k);
    sum = sum.map((v, i) => v + term[i]);
  }
  for (let s = 0; s < sq; s++) sum = mul(sum, sum);
  return sum;
}

function solveOpen(
  equations: string[],
  data: string[],
  T: number,
  sponge: number | undefined,
  method: Method,
  start: (x: number) => [number, number],
  symbol: (theta: number, h: number) => C2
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
    const d = readEvolutionData(row, evs[c], cfg, new Map())!;
    if ("error" in d) throw Error(d.error);
    if (d.what === "initial") datas[c].initial = d;
  }
  const domains = systemDomains(datas, 1, { x: [-12, 12], y: [0, 0] }).map(
    (d) => ({ ...d, sponge })
  );
  const run = startRun(evs, datas, domains, T / 40, method);
  const t0 = performance.now();
  for (let k = 0; k < 4000 && !run.stopped && run.t < T; k++)
    extendRun(evs, run, domains, T, 1000);
  const at = profileAt(run, T);
  if (!at) return { big: NaN, ms: 0, run };
  // The same grid on an endless line, exact in time, by FFT on 2^14 points.
  const N = 2 ** 14;
  const h = run.dx;
  const fft = new Fft(N);
  const parts = [0, 1].map(() => [new Float64Array(N), new Float64Array(N)]);
  const mid = N / 2;
  for (let j = 0; j < N; j++) {
    const [u, v] = start(run.xs[0] + (j - mid) * h);
    parts[0][0][j] = u;
    parts[1][0][j] = v;
  }
  for (const [re, im] of parts) fft.transform(re, im, -1);
  for (let q = 0; q < N; q++) {
    // θ for a forward transform with e^{−iθj}: q's frequency, signed.
    const theta = (2 * Math.PI * (q <= N / 2 ? q : q - N)) / N;
    const E = expm(symbol(theta, h), T);
    const [ur, ui, vr, vi] = [
      parts[0][0][q],
      parts[0][1][q],
      parts[1][0][q],
      parts[1][1][q],
    ];
    for (let i = 0; i < 2; i++) {
      const ar = E[i * 2];
      const ai = E[4 + i * 2];
      const br = E[i * 2 + 1];
      const bi = E[4 + i * 2 + 1];
      parts[i][0][q] = ar * ur - ai * ui + br * vr - bi * vi;
      parts[i][1][q] = ar * ui + ai * ur + br * vi + bi * vr;
    }
  }
  for (const [re, im] of parts) fft.transform(re, im, 1);
  let big = 0;
  run.xs.forEach((x, i) => {
    if (Math.abs(x) <= 8)
      for (let c = 0; c < run.k; c++)
        big = Math.max(
          big,
          Math.abs(at[c * run.nx + i] - parts[c][0][mid + i] / N)
        );
  });
  return { big, ms: performance.now() - t0, run };
}

// Each stencil's symbol for e^{iθj}: D⁰ → i sinθ/h, D⁺D⁻ → −4sin²(θ/2)/h²,
// D⁰D⁺D⁻ → its product.
const d1 = (th: number, h: number) => Math.sin(th) / h; // times i
const d2 = (th: number, h: number) => (-4 * Math.sin(th / 2) ** 2) / (h * h);
const cases: [
  string,
  string[],
  string[],
  number,
  Method,
  (x: number) => [number, number],
  (th: number, h: number) => C2,
][] = [
  [
    "wave pair rk4 broad",
    [L`u_{t}=v_{x}`, L`v_{t}=u_{x}`],
    [L`u\left(x,0\right)=e^{-\frac{x^{2}}{4}}`, L`v\left(x,0\right)=0`],
    30,
    "rk4",
    (x) => [Math.exp(-(x * x) / 4), 0],
    (th, h) => [0, 0, 0, 0, 0, d1(th, h), d1(th, h), 0],
  ],
  [
    "wave pair rk4 narrow",
    [L`u_{t}=v_{x}`, L`v_{t}=u_{x}`],
    [L`u\left(x,0\right)=e^{-4x^{2}}`, L`v\left(x,0\right)=0`],
    30,
    "rk4",
    (x) => [Math.exp(-4 * x * x), 0],
    (th, h) => [0, 0, 0, 0, 0, d1(th, h), d1(th, h), 0],
  ],
  [
    "schrodinger packet k=2",
    [L`u_{t}=-v_{xx}`, L`v_{t}=u_{xx}`],
    [
      L`u\left(x,0\right)=e^{-x^{2}}\cos\left(2x\right)`,
      L`v\left(x,0\right)=e^{-x^{2}}\sin\left(2x\right)`,
    ],
    8,
    "auto",
    (x) => [
      Math.exp(-x * x) * Math.cos(2 * x),
      Math.exp(-x * x) * Math.sin(2 * x),
    ],
    (th, h) => [0, -d2(th, h), d2(th, h), 0, 0, 0, 0, 0],
  ],
  [
    "schrodinger slow packet k=0.5",
    [L`u_{t}=-v_{xx}`, L`v_{t}=u_{xx}`],
    [
      L`u\left(x,0\right)=e^{-\frac{x^{2}}{4}}\cos\left(\frac{x}{2}\right)`,
      L`v\left(x,0\right)=e^{-\frac{x^{2}}{4}}\sin\left(\frac{x}{2}\right)`,
    ],
    30,
    "auto",
    (x) => [
      Math.exp(-(x * x) / 4) * Math.cos(x / 2),
      Math.exp(-(x * x) / 4) * Math.sin(x / 2),
    ],
    (th, h) => [0, -d2(th, h), d2(th, h), 0, 0, 0, 0, 0],
  ],
  [
    "airy u_t=-u_xxx",
    [L`u_{t}=-u_{xxx}`, L`v_{t}=-v+0u`],
    [L`u\left(x,0\right)=e^{-x^{2}}`, L`v\left(x,0\right)=0`],
    6,
    "auto",
    (x) => [Math.exp(-x * x), 0],
    // −D⁰D⁺D⁻: −i sinθ/h · d2.
    (th, h) => [0, 0, 0, -1, -d1(th, h) * d2(th, h), 0, 0, 0],
  ],
  [
    "advection-diffusion pair",
    [L`u_{t}=-u_{x}+0.01u_{xx}`, L`v_{t}=-v+0u`],
    [L`u\left(x,0\right)=e^{-\frac{x^{2}}{4}}`, L`v\left(x,0\right)=0`],
    30,
    "auto",
    (x) => [Math.exp(-(x * x) / 4), 0],
    (th, h) => [0.01 * d2(th, h), 0, 0, -1, -d1(th, h), 0, 0, 0],
  ],
];

/** What the ends may send back, from measurements (2026-12-07). */
const LIMIT: Record<string, number> = {
  "wave pair rk4 broad": 1e-5,
  "wave pair rk4 narrow": 2e-5,
  "schrodinger packet k=2": 5e-5,
  "schrodinger slow packet k=0.5": 2e-5,
  "airy u_t=-u_xxx": 3e-3,
  "advection-diffusion pair": 2e-5,
};

test.each(cases)(
  "%s leaves the line",
  (name, eqs, data, T, method, start, symbol) => {
    const open = solveOpen(eqs, data, T, 4, method, start, symbol);
    expect(open.run.stopped).toBeUndefined();
    expect(open.big).toBeLessThan(LIMIT[name]);
  }
);

test("walls send Schrödinger's packet back: what the layer saves", () => {
  const [, , , slow] = cases;
  const [, eqs, data, T, method, start, symbol] = slow;
  const walls = solveOpen(eqs, data, T, undefined, method, start, symbol);
  expect(walls.big).toBeGreaterThan(0.1);
});

test("Schrödinger's pair carries waves; two diffusions do not", () => {
  const read = (rows: string[]) =>
    rows.map((l, _, all) => {
      const ev = readEvolution(
        l,
        cfg,
        new Map(),
        all.map((r) => timedUnknown(r)!).filter((u) => u !== timedUnknown(l))
      );
      if (!ev || "error" in ev) throw Error(`not read: ${l}`);
      return ev;
    });
  expect(systemCarriesWaves(read([L`u_{t}=-v_{xx}`, L`v_{t}=u_{xx}`]))).toBe(
    true
  );
  expect(systemCarriesWaves(read([L`u_{t}=u_{xx}-v`, L`v_{t}=v_{xx}+u`]))).toBe(
    false
  );
});
