import { nearSolid } from "./GpuD2Q9";

const picture = (rows: string[]) =>
  Uint8Array.from(rows.join(""), (c) => (c === "." ? 0 : Number(c)));

test("marks a solid and the eight cells round it", () => {
  const solid = picture([".....", "..3..", ".....", "....."]);
  const near = picture([".111.", ".111.", ".111.", "....."]);
  expect(nearSolid(solid, 5, 4)).toEqual(near);
});

test("does not wrap round the lattice's sides", () => {
  const solid = picture(["1....", ".....", ".....", "....2"]);
  const near = picture(["11...", "11...", "...11", "...11"]);
  expect(nearSolid(solid, 5, 4)).toEqual(near);
});
