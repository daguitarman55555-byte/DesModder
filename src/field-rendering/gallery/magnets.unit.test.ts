import { canonicalIdentifier, renameIdentifier } from "../identifiers";
import { compileExpression } from "../sim/strictEvaluate";
import { parseStrictExpression } from "../sim/strictParse";
import { FIELD_GALLERY } from "./index";
import { MAGNET_PARAMETERS, magnetEdges } from "./magnet-field";

const preset = FIELD_GALLERY.find((p) => p.id === "magnets")!;

function compiled(latex: string, params: ReadonlyMap<string, number>) {
  const env = { functions: new Map(), scalars: new Set(params.keys()) };
  const parsed = parseStrictExpression(latex, env);
  if (!parsed.ok) throw new Error(`${parsed.error}: ${latex}`);
  const f = compileExpression(parsed.expr, parsed.program, {
    degreeMode: false,
  });
  return (x: number, y: number) => f({ x, y, time: 0, params }, []);
}

/** Every slider at its default, but for `set`. */
const reader = (set: Record<string, number> = {}) => {
  const values = new Map(preset.variables!.map((v) => [v.name, v.value]));
  return (name: string) => {
    const value = set[name] ?? values.get(name);
    if (value === undefined) throw new Error(`no slider ${name}`);
    return value;
  };
};

/** The field the shader is given, for those sliders. */
function shaderField(set: Record<string, number> = {}) {
  const at = MAGNET_PARAMETERS.at(0, reader(set));
  const params = new Map(
    MAGNET_PARAMETERS.names.map((n, i) => [canonicalIdentifier(n), at[i]])
  );
  const [fx, fy] = [preset.xLatex, preset.yLatex].map((l) =>
    compiled(l, params)
  );
  return (x: number, y: number) => [fx(x, y), fy(x, y)];
}

/** The same field, each edge cut into points of charge. */
function summed(edges: ReturnType<typeof magnetEdges>, x: number, y: number) {
  const out = [0, 0];
  const n = 4000;
  for (const { from, to, charge } of edges)
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const d = [
        x - from[0] - t * (to[0] - from[0]),
        y - from[1] - t * (to[1] - from[1]),
      ];
      const r = Math.hypot(d[0], d[1]);
      out[0] += (charge * d[0]) / (2 * n * r ** 3);
      out[1] += (charge * d[1]) / (2 * n * r ** 3);
    }
  return out;
}

const POINTS = [
  [0, 0.9],
  [1.2, 1.5],
  [-5, 2],
  [-7, -3],
] as const;

test.each([1, 2, 5, 6, 7])(
  "the shader's field of shape %i is its edges' own",
  (shape) => {
    const set = { "S_{m1}": shape, "T_{m1}": 0.7, "X_{m1}": -3.5 };
    const field = shaderField(set);
    for (const [x, y] of POINTS) {
      const want = summed(magnetEdges(reader(set)), x, y);
      const size = Math.hypot(...want);
      const got = field(x, y);
      expect(Math.abs(got[0] - want[0]) / size).toBeLessThan(1e-3);
      expect(Math.abs(got[1] - want[1]) / size).toBeLessThan(1e-3);
    }
  }
);

test("no shape has a net pole, however many sides it is drawn with", () => {
  for (let shape = 1; shape <= 7; shape++)
    for (const sides of [4, 6, 12]) {
      const edges = magnetEdges(reader({ "S_{m1}": shape }), sides);
      const net = edges.reduce((sum, e) => sum + e.charge, 0);
      expect(Math.abs(net)).toBeLessThan(1e-9);
    }
});

test("far off, every shape fades as a dipole does: 1/r³", () => {
  for (let shape = 1; shape <= 7; shape++) {
    const field = shaderField({ "S_{m1}": shape, "X_{m1}": 0 });
    const ratio = Math.hypot(...field(600, 0)) / Math.hypot(...field(1200, 0));
    expect(ratio).toBeGreaterThan(7.9);
    expect(ratio).toBeLessThan(8.1);
  }
});

test("six magnets of the most sides still fit, and stay finite", () => {
  const set = Object.fromEntries([
    ["N_{m}", 6],
    ...[1, 2, 3, 4, 5, 6].map((i) => [`S_{m${i}}`, 4]),
  ]) as Record<string, number>;
  const at = MAGNET_PARAMETERS.at(0, reader(set));
  expect(at).toHaveLength(MAGNET_PARAMETERS.names.length);
  for (const [x, y] of POINTS)
    expect(shaderField(set)(x, y).every(Number.isFinite)).toBe(true);
});

test("its helpers cannot meet a name of the user's", () => {
  const sliders = new Set(preset.variables!.map((v) => v.name));
  for (const { latex, key } of preset.scene!) {
    const name = /^([A-Za-z](?:_\{\w+\})?)(?:\\left\([^=]*\\right\))?=/.exec(
      latex
    )?.[1];
    // An equation in x and y, and the one name there for the user to use.
    if (name === undefined || name === "y" || name === "B_{mag}") continue;
    expect([key, name]).toEqual([key, expect.stringMatching(/vt\}$/)]);
    expect(sliders.has(name)).toBe(false);
  }
});

test("every name it reads is a slider of its own or a helper it defines", () => {
  const known = new Set(preset.variables!.map((v) => v.name));
  for (const { latex } of preset.scene!) {
    const name = /^([A-Za-z]_\{\w+\})/.exec(latex)?.[1];
    if (name !== undefined) known.add(name);
  }
  const read = [
    ...preset.scene!.flatMap((item) => [
      item.latex,
      item.click ?? "",
      item.colorLatex ?? "",
      String(item.pointSize ?? ""),
      String(item.pointOpacity ?? ""),
    ]),
    preset.ticker!.handlerLatex,
  ].flatMap((l) => l.match(/\\[A-Za-z]+|[A-Za-z]_\{\w+\}/g) ?? []);
  expect(
    [...new Set(read)].filter((n) => !n.startsWith("\\") && !known.has(n))
  ).toEqual([]);
});

describe("on Desmos 3D, one bar magnet", () => {
  const params = new Map(
    preset.space.variables!.map((v) => [canonicalIdentifier(v.name), v.value])
  );
  const at = (latex: string, z: number) =>
    compiled(renameIdentifier(latex, "z", `\\left(${z}\\right)`), params);

  test("its field agrees with its faces' charge, summed", () => {
    for (const [x, y, z] of [
      [2.5, 0.3, 0],
      [1.5, 1.2, 0],
      [0.4, 1.1, 0.9],
    ]) {
      const out = [0, 0, 0];
      const n = 100;
      const step = 0.8 / n;
      for (const sign of [-1, 1])
        for (let j = 0; j < n; j++)
          for (let k = 0; k < n; k++) {
            const d = [
              x - sign * 1.5,
              y - (-0.4 + (j + 0.5) * step),
              z - (-0.4 + (k + 0.5) * step),
            ];
            const r = Math.hypot(...d);
            for (let a = 0; a < 3; a++)
              out[a] += ((sign * d[a]) / (r * r * r)) * step * step;
          }
      const { xLatex, yLatex, zLatex } = preset.space;
      [xLatex, yLatex, zLatex].forEach((latex, a) => {
        expect(at(latex, z)(x, y)).toBeCloseTo(out[a], 4);
      });
    }
  });

  test("is nothing on the magnet, and finite in line with its edges", () => {
    const { xLatex, yLatex, zLatex } = preset.space;
    expect(at(xLatex, 0)(1.5, 0.4)).toBe(0);
    for (const latex of [xLatex, yLatex, zLatex])
      expect(Number.isFinite(at(latex, 2)(1.5, 0.4))).toBe(true);
  });
});
