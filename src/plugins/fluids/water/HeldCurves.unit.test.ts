import { HeldCurves } from "./HeldCurves";

test("Desmos draws its own curve where the water has it", () => {
  const drawn: unknown[] = [];
  class Layer {
    redrawToCtx(_: unknown, sketches: any) {
      drawn.push([sketches.curve.branches, sketches.curve.color]);
    }
  }
  const layer = new Layer();
  const grapher = {
    graphSketches: { curve: { branches: "at 1", color: "red" } },
    graphsLayer: layer,
    redrawAllLayersSynchronously: () => {
      layer.redrawToCtx(null, grapher.graphSketches);
    },
  };
  const curves = new HeldCurves(() => grapher);
  curves.note(1);
  expect(curves.show(1)).toBe(false);
  grapher.graphSketches.curve = { branches: "at 2", color: "red" };
  curves.note(2);
  grapher.graphSketches.curve = { branches: "at 3", color: "blue" };
  curves.note(3);
  // The water is still at the first, then gets to the second and the last.
  expect(curves.show(1)).toBe(true);
  expect(curves.show(1.4)).toBe(false);
  expect(curves.show(2)).toBe(true);
  expect(curves.show(3)).toBe(true);
  expect(drawn).toEqual([
    ["at 1", "blue"],
    ["at 2", "blue"],
    ["at 3", "blue"],
  ]);
  curves.detach();
  expect(Object.keys(layer)).toEqual([]);
});

test("between two frames a curve is drawn between them", () => {
  const disc = (x: number) => {
    const segment = [];
    for (let k = 0; k <= 20; k++)
      segment.push(
        x + Math.cos((k * Math.PI) / 10),
        Math.sin((k * Math.PI) / 10)
      );
    return [{ branchMode: 7, segments: [segment], color: "red" }];
  };
  let drawn: any;
  const grapher = {
    graphSketches: { disc: { branches: disc(0) } },
    graphsLayer: {
      redrawToCtx(_: unknown, sketches: any) {
        [drawn] = sketches.disc.branches;
      },
    },
    redrawAllLayersSynchronously: () => {
      grapher.graphsLayer.redrawToCtx(null, grapher.graphSketches);
    },
  };
  const curves = new HeldCurves(() => grapher);
  // Far further than its own breadth in a frame.
  [0, 8, 16].forEach((x, k) => {
    grapher.graphSketches.disc = { branches: disc(x) };
    curves.note(k + 1);
  });
  expect(curves.show(1.25, 0.05)).toBe(true);
  expect(drawn.color).toBe("red");
  const xs = drawn.segments[0].filter((_: number, k: number) => k % 2 === 0);
  expect(Math.min(...xs)).toBeCloseTo(1, 6);
  expect(Math.max(...xs)).toBeCloseTo(3, 6);
  expect(curves.show(1.25, 0.05)).toBe(false);
});
