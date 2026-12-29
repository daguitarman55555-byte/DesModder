import { addSketch, GraphShapes, type Branch } from "./graphShapes";

const FRAME = { x: 1, y: 2, metre: 2 };

function shapesOf(...branches: Branch[]) {
  const shapes: { fills: Float32Array[]; walls: Float32Array[] } = {
    fills: [],
    walls: [],
  };
  addSketch(shapes, branches, FRAME);
  return {
    fills: shapes.fills.map((f) => [...f]),
    walls: shapes.walls.map((w) => [...w]),
  };
}

test("a curve is a wall, in the tank's metres", () => {
  expect(
    shapesOf({ branchMode: 2, operator: "=", segments: [[1, 2, 3, 6]] })
  ).toEqual({ fills: [], walls: [[0, 0, 1, 2]] });
});

test("a hidden line and a lone point are nothing", () => {
  expect(
    shapesOf(
      {
        branchMode: 2,
        operator: "=",
        lineOpacity: 0,
        segments: [[1, 2, 3, 6]],
      },
      { branchMode: 3, segments: [[[1, 1]] as any] }
    )
  ).toEqual({ fills: [], walls: [] });
});

test("an inequality is the side it fills, and not its edge as well", () => {
  const { fills, walls } = shapesOf(
    { branchMode: 2, operator: "<", segments: [[1, 2, 3, 6]] },
    { branchMode: 2, operator: "!=", segments: [[1, 2, 3, 6]] }
  );
  expect(walls).toEqual([]);
  expect(fills).toEqual([[0, 0, 1, 2, 1, -1000, 0, -1000]]);
});

test("a polygon is its outline once", () => {
  const triangle = [3, 2, 5, 2, 5, 4];
  expect(
    shapesOf(
      { branchMode: 7, fillOpacity: 0.4, segments: [triangle] },
      { branchMode: 5, segments: [triangle] }
    )
  ).toEqual({ fills: [[1, 0, 2, 0, 2, 1]], walls: [] });
});

test("a polar curve comes as angle and radius", () => {
  const { walls } = shapesOf({
    branchMode: 6,
    operator: "=",
    segments: [[0, 2, Math.PI / 2, 4]],
  });
  [0.5, -1, -0.5, 1].forEach((v, i) => expect(walls[0][i]).toBeCloseTo(v));
});

test("the graph is only read again where Desmos has drawn it anew", () => {
  const curve: Branch = {
    branchMode: 2,
    operator: "=",
    segments: [[1, 2, 3, 6]],
  };
  const sketches: Record<string, { branches: Branch[] }> = {
    mine: { branches: [curve] },
    plugin: { branches: [curve] },
    gone: { branches: [curve] },
  };
  const graph = new GraphShapes({
    getGrapher: () => ({ graphSketches: sketches }),
    getItemModel: (id: string) =>
      ({ mine: {}, plugin: { secret: true } })[id as "mine" | "plugin"],
  });
  expect(graph.read(FRAME)?.walls.length).toBe(1);
  expect(graph.read(FRAME)).toBeUndefined();
  sketches.mine = { branches: [curve] };
  expect(graph.read(FRAME)).toBeDefined();
  expect(graph.read({ ...FRAME, x: 0 })).toBeDefined();
});
