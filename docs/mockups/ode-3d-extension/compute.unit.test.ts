import "../../../src/tests/run_calc_for_tests";
import { read } from "./read";
import { compute } from "./compute";
import { examples } from "./examples";
const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
test.each(examples.map((e, i) => [e.name, i] as const))(
  "%s produces finite geometry",
  (_name, i) => {
    const ex = examples[i];
    const input: any = read(
      window.Desmos as never,
      calc as never,
      ex.rows.map((latex, k) => ({ id: String(k), latex }))
    );
    input.autonomous = false;
    const [xmin, xmax, ymin, ymax, zmin, zmax] = ex.box;
    const out: any[] = [];
    compute(
      {
        id: 1,
        input,
        box: { xmin, xmax, ymin, ymax, zmin, zmax },
        duration: 2,
        density: 6,
        arrows: 0,
        resolution: 8,
        time: 1,
        fold: "fold",
      },
      (v) => out.push(v)
    );
    const scene = out.find((v) => v.scene)?.scene;
    expect(scene).toBeDefined();
    expect(
      scene.curves.length + scene.triangles.length + scene.arrows.length
    ).toBeGreaterThan(0);
    for (const a of scene.arrows)
      for (const p of a) expect(p.every(Number.isFinite)).toBe(true);
    for (const c of scene.curves)
      for (const p of c.points) expect(p.every(Number.isFinite)).toBe(true);
    for (const t of scene.triangles)
      for (const p of t) expect(p.every(Number.isFinite)).toBe(true);
  },
  30000
);
test("center lifted in time lies on a cylinder with z=t", () => {
  const ex = examples.find((e) => e.name === "Center in time")!,
    input: any = read(
      window.Desmos as never,
      calc as never,
      ex.rows.map((latex, k) => ({ id: String(k), latex }))
    );
  let scene: any;
  compute(
    {
      id: 1,
      input,
      box: { xmin: -3, xmax: 3, ymin: -3, ymax: 3, zmin: 0, zmax: 10 },
      duration: 2,
      density: 6,
      arrows: 0,
      resolution: 8,
      time: 1,
      fold: "fold",
    },
    (v) => {
      scene = v.scene;
    }
  );
  for (const [x, y, z] of scene.curves[0].points) {
    expect(x * x + y * y).toBeCloseTo(4, 7);
    expect(z).toBeGreaterThanOrEqual(0);
  }
  expect(scene.curves[0].points.at(-1)[2]).toBeCloseTo(2, 8);
});
test("gradient directions agree with the analytic quadratic gradient", () => {
  const input: any = read(
    window.Desmos as never,
    calc as never,
    examples
      .find((e) => e.name === "Gradient arrows")!
      .rows.map((latex, i) => ({ id: String(i), latex }))
  );
  let scene: any;
  compute(
    {
      id: 1,
      input,
      box: { xmin: -3, xmax: 3, ymin: -3, ymax: 3, zmin: -3, zmax: 3 },
      duration: 1,
      density: 4,
      arrows: 4,
      resolution: 8,
      time: 0,
      fold: "fold",
    },
    (v) => {
      scene = v.scene;
    }
  );
  for (const [a, b] of scene.arrows) {
    const f = [2 * a[0], 2 * a[1], -2 * a[2]],
      d = b.map((v: number, i: number) => v - a[i]);
    expect(
      d.reduce((s: number, v: number, i: number) => s + v * f[i], 0)
    ).toBeGreaterThan(0);
  }
});
