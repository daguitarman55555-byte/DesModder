import {
  arrows,
  bandedSurface,
  chunks,
  curve,
  gridTriangles,
  LIST_LIMIT,
  num,
  triangles,
  type Vec3,
} from "./desmos3d";

const count = (latex: string) => (latex.match(/\\left\(/g) ?? []).length;

test("numbers never carry an exponent Desmos would misread", () => {
  expect(num(1.5)).toBe("1.5");
  expect(num(-0)).toBe("0");
  expect(num(1e-12)).toBe("0");
  expect(num(2.5e-7)).toBe("2.5\\cdot10^{-7}");
  expect(num(3.14159265)).toBe("3.14159");
  expect(num(1.23456e25)).toBe("1.23456\\cdot10^{25}");
  expect(num(NaN)).toBe("0/0");
});

test("lists are cut at 10 000", () => {
  const xs = Array.from({ length: 25001 }, (_, i) => i);
  const c = chunks(xs);
  expect(c.map((p) => p.length)).toEqual([10000, 10000, 5001]);
  expect(c.flat()).toEqual(xs);
});

test("a long curve is several rows that meet without a gap", () => {
  const pts: Vec3[] = Array.from({ length: 2 * LIST_LIMIT + 5 }, (_, i) => [
    i,
    0,
    0,
  ]);
  const rows = curve("k", pts, { color: "#000" });
  expect(rows).toHaveLength(3);
  for (const r of rows) expect(count(r.latex)).toBeLessThanOrEqual(LIST_LIMIT);
  // Each piece starts where the last one ended.
  expect(rows[1].latex.startsWith(`\\left[\\left(${LIST_LIMIT - 1},`)).toBe(
    true
  );
  expect(rows.every((r) => r.lines)).toBe(true);
});

test("12 000 arrows are two vector rows over lists of at most 10 000", () => {
  const from: Vec3[] = Array.from({ length: 12000 }, (_, i) => [i, 0, 0]);
  const to: Vec3[] = from.map(([x]) => [x, 1, 0]);
  const rows = arrows("f", from, to, { color: "#c00" });
  const vectors = rows.filter((r) => r.latex.includes("vector"));
  expect(vectors.map((r) => r.latex)).toEqual([
    "\\operatorname{vector}\\left(A_{f0},B_{f0}\\right)",
    "\\operatorname{vector}\\left(A_{f1},B_{f1}\\right)",
  ]);
  const lists = rows.filter((r) => r.hidden);
  expect(lists.map((r) => count(r.latex))).toEqual([10000, 10000, 2000, 2000]);
  expect(() => arrows("f", from, to.slice(1), { color: "#c00" })).toThrow();
});

test("a surface is cut into colour bands, one triangle row per band", () => {
  const { tris, values } = gridTriangles(11, 11, (i, j) => [i, j, i / 10]);
  expect(tris).toHaveLength(200);
  const rows = bandedSurface("s", tris, values, 0, 1, ["#00f", "#0f0", "#f00"]);
  const drawn = rows.filter((r) => r.latex.includes("triangle"));
  expect(drawn.map((r) => r.color)).toEqual(["#00f", "#0f0", "#f00"]);
  expect(triangles("t", tris, { color: "#000" })).toHaveLength(4);
});

test("a grid cell across a cut is left out, so a shock stays a cliff", () => {
  const at = (i: number, j: number): Vec3 => [i, j, i < 5 ? 1 : 0];
  const all = gridTriangles(10, 3, at);
  const cut = gridTriangles(
    10,
    3,
    at,
    undefined,
    (a, b) => Math.abs(a[2] - b[2]) > 0.5
  );
  expect(all.tris.length - cut.tris.length).toBe(4);
});
