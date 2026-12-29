/** @jest-environment node */
import { pack, packGraphs, unpack, unpackGraphs } from "./packBranches";

const empty = () => ({ zeros: { x: [], y: [] } });

const curves = (n: number, more: (i: number) => object = () => ({})) =>
  Array.from({ length: n }, (_, i) => ({
    segments:
      i % 7 === 3
        ? []
        : [
            [i, 0, -0, i / 3],
            [1, 2, 3, 4, 5, 6],
          ],
    color: "#c74440",
    lineWidth: 2.5,
    listIndex: i,
    poi: empty(),
    ...more(i),
  }));

test("Curves come out as they went in", () => {
  const list = curves(100, (i) => ({ lineWidth: i % 5, label: undefined }));
  const packed = pack(list)!;
  expect(packed.shared.color).toBe("#c74440");
  expect(packed.columns.lineWidth).toHaveLength(100);
  expect(unpack(structuredClone(packed))).toEqual(list);
});

test("A list too short or too mixed is sent as Desmos sends it", () => {
  expect(pack(curves(5))).toBeUndefined();
  const mixed = curves(100, (i) => (i === 60 ? { fill: true } : {}));
  expect(pack(mixed)).toBeUndefined();
  const odd = curves(100);
  (odd[50] as any).segments = { not: "a list" };
  expect(pack(odd)).toBeUndefined();
});

test("Points of interest are kept when there are any", () => {
  const list = curves(40);
  (list[9].poi.zeros.x as number[]).push(4);
  (list[9].poi.zeros.y as number[]).push(0);
  const graphs = { a: list, b: curves(3), c: undefined };
  const expected = structuredClone(graphs);
  const { graphChanges } = packGraphs({ graphChanges: graphs as any });
  expect(graphChanges!.a.dsmPacked).toBe(true);
  expect(unpackGraphs(structuredClone(graphChanges))).toEqual(expected);
});
