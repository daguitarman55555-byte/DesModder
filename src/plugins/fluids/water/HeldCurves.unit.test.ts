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
