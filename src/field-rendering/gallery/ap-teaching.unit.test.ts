import { AP_TEACHING } from "./ap-teaching";
import { canonicalIdentifier } from "../identifiers";
import { parseStrictExpression } from "../sim/strictParse";
import { compileExpression } from "../sim/strictEvaluate";
function demo(id: string, dim: 2 | 3 = 2) {
  const p = AP_TEACHING.find((p) => p.id === id)!;
  const params = new Map(
    (dim === 3 ? p.space.variables : p.variables)!.map((v) => [
      canonicalIdentifier(v.name),
      v.value,
    ])
  );
  const compile = (latex: string) => {
    const parsed = parseStrictExpression(latex, {
      functions: new Map(),
      scalars: new Set(params.keys()),
    });
    if (!parsed.ok) throw Error(parsed.error);
    const f = compileExpression(parsed.expr, parsed.program, {
      degreeMode: false,
    });
    return (x: number, y: number, time = 0) => f({ x, y, time, params }, []);
  };
  return {
    p,
    params,
    compile,
    x: compile(p.xLatex),
    y: compile(p.yLatex),
    V: compile(p.tint!.latex),
  };
}
const dx = (f: (x: number, y: number) => number, x: number, y: number) =>
  (f(x + 1e-5, y) - f(x - 1e-5, y)) / 2e-5;
const dy = (f: (x: number, y: number) => number, x: number, y: number) =>
  (f(x, y + 1e-5) - f(x, y - 1e-5)) / 2e-5;
test("conductor E is minus grad V, and tangential surface E vanishes", () => {
  const f = demo("ap-conductor");
  for (const [x, y] of [
    [2, 1],
    [-2, 2],
    [0, 3],
  ]) {
    expect(f.x(x, y)).toBeCloseTo(-dx(f.V, x, y), 5);
    expect(f.y(x, y)).toBeCloseTo(-dy(f.V, x, y), 5);
  }
  for (const theta of [0.3, 1, 2]) {
    const x = 1.300001 * Math.cos(theta),
      y = 1.300001 * Math.sin(theta);
    expect(
      -Math.sin(theta) * f.x(x, y) + Math.cos(theta) * f.y(x, y)
    ).toBeCloseTo(0, 5);
  }
  expect(f.x(0, 0)).toBe(0);
});
test("SHM trajectories conserve energy", () => {
  const f = demo("ap-shm");
  for (const [x, y] of [
    [1, 2],
    [-2, 1],
    [3, -1],
  ])
    expect(dx(f.V, x, y) * f.x(x, y) + dy(f.V, x, y) * f.y(x, y)).toBeCloseTo(
      0,
      6
    );
});
test("rigid rotation velocity is tangent and acceleration is convective derivative", () => {
  const f = demo("ap-circular");
  for (const [x, y] of [
    [1, 2],
    [-2, 1],
  ]) {
    expect(x * f.x(x, y) + y * f.y(x, y)).toBeCloseTo(0, 10);
    expect(f.x(x, y) * dx(f.x, x, y) + f.y(x, y) * dy(f.x, x, y)).toBeCloseTo(
      -0.49 * x,
      6
    );
  }
});
test("nozzle is incompressible, tangent to its wall and has constant Bernoulli total", () => {
  const f = demo("ap-nozzle");
  for (const x of [-2, 0, 2]) {
    const y = 0.4,
      u = f.x(x, y),
      v = f.y(x, y);
    expect(dx(f.x, x, y) + dy(f.y, x, y)).toBeCloseTo(0, 6);
    expect(f.V(x, y) + (u * u + v * v) / 2).toBeCloseTo(1.5, 8);
    const wall = 1.7 / (1 + 0.12 * x) - 1e-6;
    expect(f.y(x, wall) / f.x(x, wall)).toBeCloseTo(
      (-1.7 * 0.12) / (1 + 0.12 * x) ** 2,
      5
    );
  }
});
test("induction satisfies Faraday circulation inside and outside the flux cylinder", () => {
  const f = demo("ap-induction");
  for (const r of [1, 3])
    for (const t of [0, 1, 4]) {
      const circulation = 2 * Math.PI * r * f.y(r, 0, t);
      expect(circulation).toBeCloseTo(
        -Math.PI * Math.min(r * r, 4) * 0.6 * Math.cos(0.6 * t),
        9
      );
    }
});
test("projectile acceleration is gravity and its potential gradient agrees", () => {
  const f = demo("ap-projectile");
  expect(f.x(1, 2)).toBe(0);
  expect(f.y(1, 2)).toBe(-2);
  expect(-dy(f.V, 1, 2)).toBeCloseTo(-2, 7);
});
test.each(AP_TEACHING.map((p) => [p.id, p] as const))(
  "%s has genuine explanatory items for the existing mode switch",
  (_, p) => {
    expect(p.scene?.some((s) => s.explains)).toBe(true);
    expect(p.space.scene?.some((s) => s.explains)).toBe(true);
    expect(p.meaning?.quantity).toBeTruthy();
  }
);

test.each([
  "ap-shm",
  "ap-circular",
  "ap-nozzle",
  "ap-conductor",
  "ap-induction",
])("%s contours are tangent to the actual field", (id) => {
  const f = demo(id),
    line = f.p.scene!.find((s) => s.key === "lines")!.latex;
  const mark = String.raw`\cdot\left(`;
  const start = line.indexOf(mark, line.indexOf(mark) + 1) + mark.length;
  const end = line.indexOf(String.raw`\right)\right)=0`);
  const s = f.compile(line.slice(start, end));
  for (const [x, y] of [
    [2, 1],
    [1, 1],
    [-2, 0.5],
  ])
    expect(dx(s, x, y) * f.x(x, y) + dy(s, x, y) * f.y(x, y)).toBeCloseTo(0, 5);
});
