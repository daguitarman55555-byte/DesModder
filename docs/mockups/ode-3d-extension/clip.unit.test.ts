import { clipPrimitive } from "./clip";
const b = { xmin: -1, xmax: 1, ymin: -1, ymax: 1, zmin: -1, zmax: 1 };
test("line crossing the box is clipped, not discarded", () =>
  expect(
    clipPrimitive(
      [
        [-2, 0, 0],
        [2, 0, 0],
      ],
      b
    )
  ).toEqual([
    [
      [-1, 0, 0],
      [1, 0, 0],
    ],
  ]));
test("triangle clips to finite triangles inside the box", () => {
  const t = clipPrimitive(
    [
      [-2, 0, 0],
      [2, 0, 0],
      [0, 2, 0],
    ],
    b
  );
  expect(t.length).toBeGreaterThan(0);
  for (const tri of t)
    for (const p of tri) expect(p.every((v) => v >= -1 && v <= 1)).toBe(true);
});
test("undefined and outside geometry is omitted", () => {
  expect(clipPrimitive([[NaN, 0, 0]], b)).toEqual([]);
  expect(
    clipPrimitive(
      [
        [3, 0, 0],
        [4, 0, 0],
      ],
      b
    )
  ).toEqual([]);
});
