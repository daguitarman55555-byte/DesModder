import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import {
  componentOf,
  extendRun,
  profileAt,
  readEvolution,
  readEvolutionData,
  rowUnknown,
  sampleProfile,
  startRun,
  subscriptForm,
  systemDomains,
  systemsOf,
  timedUnknown,
  unknownsRead,
  type Evolution,
  type EvolutionData,
  type Method,
  type Run,
} from "./pde";
import { evolution3D } from "./view3d";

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
  method: Method = "auto"
) {
  const latex = equations.map((e) => subscriptForm(e) ?? e);
  const unknowns = latex.map((l) => rowUnknown(l)!);
  const plane = latex.some((l) => /_\{?[xt]*y/.test(l));
  const evs = latex.map((l) => {
    const ev = readEvolution(
      l,
      cfg,
      new Map(),
      unknowns.filter((u) => u !== rowUnknown(l)),
      plane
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
    else if (d.what === "velocity") datas[c].velocity = d.f;
    else if (d.what === "boundary") datas[c].boundaries.push(d.boundary);
  }
  const domains = systemDomains(datas, evs[0].dims, {
    x: [-1, 1],
    y: [-1, 1],
  });
  // A steady system (T = 0) relaxes until it settles.
  const steady = evs[0].timeOrder === 0;
  const run = startRun(evs, datas, domains, steady ? 0 : T / 50, method);
  for (
    let k = 0;
    k < 4000 && !run.stopped && (steady ? !run.settled : run.t < T);
    k++
  )
    extendRun(evs, run, domains, T, 1000);
  const at = profileAt(run, T)!;
  return {
    run,
    evs,
    datas,
    value: (c: number, x: number, y = 0) =>
      sampleProfile(run, componentOf(run, at, c), x, y),
  };
}

describe("reading systems", () => {
  test("a row's own unknown is the one differentiated in t", () => {
    expect(timedUnknown(L`u_{t}=u_{xx}-uv^{2}`)).toBe("u");
    expect(unknownsRead(L`u_{t}=u_{xx}-uv^{2}`, cfg, ["u", "v", "w"])).toEqual([
      "v",
    ]);
  });
  test("rows that read one another are one system", () => {
    const groups = systemsOf(
      [
        { latex: L`u_{t}=u_{xx}+v`, unknown: "u" },
        { latex: L`w_{t}=w_{xx}`, unknown: "w" },
        { latex: L`v_{t}=-v`, unknown: "v" },
      ],
      cfg
    );
    expect(groups).toEqual([[0, 2], [1]]);
  });
  test("an unknown with no row of its own says what to add", () => {
    const ev = readEvolution(L`u_{t}=v_{xx}`, cfg, new Map());
    expect(ev && "error" in ev && ev.error).toMatch(/v_t = …/);
    const two = readEvolution(L`u_{t}=v_{t}`, cfg, new Map(), ["v"]);
    expect(two && "error" in two && two.error).toMatch(/own row/);
  });
  test("a row with no space derivative still belongs to its system", () => {
    const ev = readEvolution(L`v_{t}=u-v`, cfg, new Map(), ["u"]) as Evolution;
    expect(ev.others).toEqual(["u"]);
  });
});

const methods: Method[] = ["rk4", "cn", "etdrk4"];

describe("systems against exact solutions", () => {
  test.each(methods)(
    "a wave as two first-order rows on joined ends, %s",
    (method) => {
      // u = v = sin(x + t).
      const { run, value } = solveSystem(
        [L`u_{t}=v_{x}`, L`v_{t}=u_{x}`],
        [
          L`u\left(x,0\right)=\sin\left(x\right)`,
          L`v\left(x,0\right)=\sin\left(x\right)`,
          L`u\left(0,t\right)=u\left(2\pi,t\right)`,
        ],
        1,
        method
      );
      expect(run.stopped).toBeUndefined();
      expect(run.used).toBe(method);
      for (const x of [0.5, 2, 4])
        for (const c of [0, 1])
          expect(value(c, x)).toBeCloseTo(Math.sin(x + 1), 3);
    }
  );
  test.each(methods)("coupled decay between walls, %s", (method) => {
    // u = e^{−t} cos t sin x, v = e^{−t} sin t sin x.
    const { run, value } = solveSystem(
      [L`u_{t}=u_{xx}-v`, L`v_{t}=v_{xx}+u`],
      [
        L`u\left(x,0\right)=\sin\left(x\right)`,
        L`v\left(x,0\right)=0`,
        L`u\left(0,t\right)=0`,
        L`u\left(\pi,t\right)=0`,
        L`v\left(0,t\right)=0`,
        L`v\left(\pi,t\right)=0`,
      ],
      1,
      method
    );
    expect(run.stopped).toBeUndefined();
    const x = Math.PI / 2;
    expect(value(0, x)).toBeCloseTo(Math.exp(-1) * Math.cos(1), 4);
    expect(value(1, x)).toBeCloseTo(Math.exp(-1) * Math.sin(1), 4);
  });
  test("each unknown keeps its own edges", () => {
    // u held at 0 and π; v insulated at both: v = 1 + e^{−t} cos x.
    const { value } = solveSystem(
      [L`u_{t}=u_{xx}`, L`v_{t}=v_{xx}+0u`],
      [
        L`u\left(x,0\right)=\sin\left(x\right)`,
        L`v\left(x,0\right)=1+\cos\left(x\right)`,
        L`u\left(0,t\right)=0`,
        L`u\left(\pi,t\right)=0`,
        L`v_{x}\left(0,t\right)=0`,
        L`v_{x}\left(\pi,t\right)=0`,
      ],
      1,
      "cn"
    );
    expect(value(0, Math.PI / 2)).toBeCloseTo(Math.exp(-1), 3);
    expect(value(1, 0)).toBeCloseTo(1 + Math.exp(-1), 3);
  });
});

describe("Gray–Scott in the plane", () => {
  const rows = [
    L`u_{t}=0.2\left(u_{xx}+u_{yy}\right)-uv^{2}+0.04\left(1-u\right)`,
    L`v_{t}=0.1\left(v_{xx}+v_{yy}\right)+uv^{2}-0.1v`,
  ];
  const data = [
    L`u\left(x,y,0\right)=1-\frac{1}{2}e^{-\left(x^{2}+y^{2}\right)}`,
    L`v\left(x,y,0\right)=\frac{1}{4}e^{-\left(x^{2}+y^{2}\right)}`,
    L`u_{x}\left(-5,y,t\right)=0`,
    L`u_{x}\left(5,y,t\right)=0`,
    L`u_{y}\left(x,-5,t\right)=0`,
    L`u_{y}\left(x,5,t\right)=0`,
  ];
  test("the three methods agree on the spot as it spreads", () => {
    const [a, b, c] = methods.map((m) => solveSystem(rows, data, 5, m));
    for (const r of [a, b, c]) expect(r.run.stopped).toBeUndefined();
    for (const [x, y] of [
      [0, 0],
      [1, 0.5],
      [2.5, -1],
    ])
      for (const k of [0, 1]) {
        expect(b.value(k, x, y)).toBeCloseTo(a.value(k, x, y), 3);
        expect(c.value(k, x, y)).toBeCloseTo(a.value(k, x, y), 3);
      }
  });
  test("u = 1, v = 0 stays put", () => {
    const { value } = solveSystem(
      rows,
      [L`u\left(x,y,0\right)=1`, L`v\left(x,y,0\right)=0`, ...data.slice(2)],
      5
    );
    expect(value(0, 1, 1)).toBeCloseTo(1, 9);
    expect(value(1, 1, 1)).toBeCloseTo(0, 9);
  });
});

describe("systems in 3D", () => {
  test("each row draws its own unknown from one shared run", () => {
    const { evs, datas } = solveSystem(
      [L`u_{t}=u_{xx}-v`, L`v_{t}=v_{xx}+u`],
      [
        L`u\left(x,0\right)=\sin\left(x\right)`,
        L`v\left(x,0\right)=0`,
        L`u\left(0,t\right)=0`,
        L`u\left(\pi,t\right)=0`,
        L`v\left(0,t\right)=0`,
        L`v\left(\pi,t\right)=0`,
      ],
      0.1
    );
    const runs = new Map<string, Run>();
    const box = {
      x: [0, Math.PI] as [number, number],
      y: [0, 1] as [number, number],
      z: [-1, 1] as [number, number],
    };
    const drawn = [0, 1].map((c) =>
      evolution3D(`p${c}`, evs[c], datas[c], "#000", box, undefined, {
        evs,
        datas,
        c,
        runs,
      })
    );
    expect(runs.size).toBe(1);
    const [run] = runs.values();
    expect(run.k).toBe(2);
    expect(run.stopped).toBeUndefined();
    expect(drawn[0].note).toMatch(/surface u\(x, t\)/);
    expect(drawn[1].note).toMatch(/surface v\(x, t\)/);
    for (const d of drawn) expect(d.rows.length).toBeGreaterThan(0);
  });
});

describe("systems second order in t", () => {
  // u_tt = u_xx − (u − v), v_tt = v_xx − (v − u) between held walls, from
  // u = sin x, v_t = sin x: s = u + v and d = u − v are each one mode, of
  // frequency 1 and √3.
  const rows = [
    L`u_{tt}=u_{xx}-\left(u-v\right)`,
    L`v_{tt}=v_{xx}-\left(v-u\right)`,
  ];
  const data = [
    L`u\left(x,0\right)=\sin\left(x\right)`,
    L`u_{t}\left(x,0\right)=0`,
    L`u\left(0,t\right)=0`,
    L`u\left(\pi,t\right)=0`,
    L`v\left(x,0\right)=0`,
    L`v_{t}\left(x,0\right)=\sin\left(x\right)`,
    L`v\left(0,t\right)=0`,
    L`v\left(\pi,t\right)=0`,
  ];
  const r3 = Math.sqrt(3);
  const s = (t: number) => Math.cos(t) + Math.sin(t);
  const d = (t: number) => Math.cos(r3 * t) - Math.sin(r3 * t) / r3;
  test.each(methods)(
    "coupled waves against the exact solution, %s",
    (method) => {
      const T = 2;
      const { run, value } = solveSystem(rows, data, T, method);
      expect(run.stopped).toBeUndefined();
      expect(run.used).toBe(method);
      for (const x of [0.7, Math.PI / 2, 2.4]) {
        expect(value(0, x)).toBeCloseTo(((s(T) + d(T)) / 2) * Math.sin(x), 3);
        expect(value(1, x)).toBeCloseTo(((s(T) - d(T)) / 2) * Math.sin(x), 3);
      }
    }
  );
  test("ETDRK4 is exact in time on the coupled waves: the coupling is N", () => {
    const T = 2;
    const a = solveSystem(rows, data, T, "etdrk4");
    const b = solveSystem(rows, data, T, "rk4");
    for (const x of [0.7, 2.4])
      for (const c of [0, 1])
        expect(a.value(c, x)).toBeCloseTo(b.value(c, x), 5);
  });
  test("rows of different orders in t are refused, and say why", () => {
    const { run } = solveSystem(
      [L`u_{t}=u_{xx}+v`, L`v_{tt}=v_{xx}+u`],
      [
        L`u\left(x,0\right)=\sin\left(x\right)`,
        L`v\left(x,0\right)=0`,
        L`v_{t}\left(x,0\right)=0`,
      ],
      1
    );
    expect(run.stopped?.reason).toMatch(/all second order/);
  });
});

describe("steady systems", () => {
  const S = L`\sin\left(x\right)\sin\left(y\right)`;
  const walls = (u: string) => [
    `${u}\\left(0,y\\right)=0`,
    `${u}\\left(\\pi,y\\right)=0`,
    `${u}\\left(x,0\\right)=0`,
    `${u}\\left(x,\\pi\\right)=0`,
  ];
  const at = [
    [Math.PI / 2, Math.PI / 2],
    [1, 2],
    [2.2, 0.7],
  ];
  const s = (x: number, y: number) => Math.sin(x) * Math.sin(y);
  test("a coupled pair: u = sin x sin y, v = 2u", () => {
    const { run, value } = solveSystem(
      [L`u_{xx}+u_{yy}=u+v-5${S}`, L`v_{xx}+v_{yy}=u+v-7${S}`],
      [...walls("u"), ...walls("v")],
      0
    );
    expect(run.stopped).toBeUndefined();
    expect(run.settled).toBe(true);
    for (const [x, y] of at) {
      expect(value(0, x, y)).toBeCloseTo(s(x, y), 3);
      expect(value(1, x, y)).toBeCloseTo(2 * s(x, y), 3);
    }
  });
  test("the biharmonic equation, split: Δu = v, Δv = 4 sin x sin y", () => {
    const { run, value } = solveSystem(
      [L`u_{xx}+u_{yy}=v`, L`v_{xx}+v_{yy}=4${S}`],
      [...walls("u"), ...walls("v")],
      0
    );
    expect(run.settled).toBe(true);
    for (const [x, y] of at) {
      expect(value(0, x, y)).toBeCloseTo(s(x, y), 3);
      expect(value(1, x, y)).toBeCloseTo(-2 * s(x, y), 3);
    }
  });
  test("nonlinear coupling: Δu = uv − …, Δv = −v − …", () => {
    const { run, value } = solveSystem(
      [
        L`u_{xx}+u_{yy}=uv-\left(${S}\right)^{2}-2${S}`,
        L`v_{xx}+v_{yy}=-v-${S}`,
      ],
      [...walls("u"), ...walls("v")],
      0
    );
    expect(run.settled).toBe(true);
    for (const [x, y] of at) {
      expect(value(0, x, y)).toBeCloseTo(s(x, y), 3);
      expect(value(1, x, y)).toBeCloseTo(s(x, y), 3);
    }
  });
  test("an unknown with no row of its own says to add a steady one", () => {
    const row = L`u_{xx}+u_{yy}=v_{xx}`;
    const ev = readEvolution(subscriptForm(row, true) ?? row, cfg, new Map());
    expect(ev && "error" in ev && ev.error).toMatch(/v_xx \+ v_yy/);
  });
  test("rows that read one another are one steady system", () => {
    const rows = [L`u_{xx}+u_{yy}=v`, L`v_{xx}+v_{yy}=1`].map((l) => ({
      latex: subscriptForm(l) ?? l,
      unknown: rowUnknown(subscriptForm(l) ?? l)!,
    }));
    expect(rows.map((r) => r.unknown)).toEqual(["u", "v"]);
    expect(systemsOf(rows, cfg)).toEqual([[0, 1]]);
  });
});
