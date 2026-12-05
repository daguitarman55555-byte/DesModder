import {
  characteristicSurface,
  colorAt,
  COLOR_STOPS,
  shockSurface,
  vertexNormals,
  zip,
  WALL_STRIPS,
  type P3,
  type ShockSource,
} from "./surface";

const levels = (n: number, top: number) =>
  Array.from({ length: n }, (_, i) => (top * i) / (n - 1));

// Burgers from a jump down 1 → 0: a shock at x = t/2 from the start.
const jump: ShockSource = {
  profile: (v, hs) => ({ u: hs.map((h) => (h < v / 2 ? 1 : 0)) }),
  shocksAt: (v) => (v > 0 ? [{ h: v / 2, left: 1, right: 0 }] : []),
};

// A shock born at t = 1 at x = 0, its jump growing from nothing; before it,
// a continuous ramp, and after it the same ramp with the jump added.
const jumpAt = (v: number) => (v > 1 ? Math.min(1, v - 1) : 0);
const born: ShockSource = {
  profile: (v, hs) => ({
    u: hs.map((h) => Math.tanh(-h) + (h < 0 ? jumpAt(v) : -jumpAt(v))),
  }),
  shocksAt: (v) =>
    v > 1 ? [{ h: 1e-9, left: jumpAt(v), right: -jumpAt(v) }] : [],
};

test("zip joins two rows of different lengths with no gaps", () => {
  const a: P3[] = [0, 1, 2].map((x) => [x, 0, 0]);
  const b: P3[] = [0, 0.5, 1, 1.5, 2].map((x) => [x, 1, 0]);
  const t = zip(a, b);
  expect(t).toHaveLength(a.length + b.length - 2);
  // Every point is used.
  for (const p of [...a, ...b])
    expect(t.some((tri) => tri.includes(p))).toBe(true);
});

test("no sheet triangle crosses the shock, and the walls meet the sheets", () => {
  const { sheets, walls } = shockSurface(jump, -2, 3, levels(20, 2), 50);
  for (const tri of sheets) {
    // A triangle spans two rows; on each, its points sit on one side of
    // that row's shock, or on it.
    // (A data jump's shock starts a hair above t = 0, at x = 5e-9.)
    const sides = tri.map((p) =>
      Math.sign(Math.round((p[0] - p[1] / 2) * 1e6))
    );
    expect(sides.includes(1) && sides.includes(-1)).toBe(false);
  }
  const sheetPoints = new Set(sheets.flat().map((p) => p.join()));
  // Every wall's top and bottom corner is a sheet corner: watertight at the
  // cliff. (Its strips' inner corners lie on the wall alone.)
  for (const p of walls.flat())
    if (p[1] > 0 && (p[2] === 0 || p[2] === 1))
      expect(sheetPoints.has(p.join())).toBe(true);
  // The cliff is the full jump: top 1, bottom 0, at x = t/2.
  const tops = walls.flat().filter((p) => p[1] === 2);
  expect(Math.max(...tops.map((p) => p[2]))).toBe(1);
  expect(Math.min(...tops.map((p) => p[2]))).toBe(0);
  for (const p of tops) expect(p[0]).toBeCloseTo(1, 12);
  // In strips: no wall triangle spans more than a strip of the jump, so a
  // triangle coloured by its mean height is close to its own height.
  for (const t of walls) {
    const us = t.map((p) => p[2]);
    expect(Math.max(...us) - Math.min(...us)).toBeLessThan(
      1 / WALL_STRIPS + 1e-12
    );
  }
});

test("a shock born mid-way starts as a wall of no height", () => {
  const { sheets, walls } = shockSurface(born, -2, 2, levels(41, 3), 60);
  expect(sheets.length).toBeGreaterThan(0);
  // The wall's height on each row it reaches, all its strips together.
  const byRow = new Map<number, number[]>();
  for (const p of walls.flat())
    byRow.set(p[1], [...(byRow.get(p[1]) ?? []), p[2]]);
  const heights = [...byRow.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, us]) => Math.max(...us) - Math.min(...us));
  // The wall, at its birth, has no height; later it grows to 2.
  expect(heights[0]).toBeLessThan(0.2);
  expect(Math.max(...heights)).toBeCloseTo(2, 6);
  // No sheet before birth crosses x = 0 with a jump: the sheet is continuous.
  for (const tri of sheets) {
    const us = tri.map((p) => p[2]);
    expect(Math.max(...us) - Math.min(...us)).toBeLessThan(0.5);
  }
});

test("normals of a tilted plane are its own normal, at every vertex", () => {
  const a: P3[] = [0, 1, 2].map((x) => [x, 0, x]);
  const b: P3[] = [0, 1, 2].map((x) => [x, 1, x]);
  const n = vertexNormals(zip(a, b), [1, 1, 1]);
  for (let i = 0; i < n.length; i += 3) {
    expect(n[i]).toBeCloseTo(-Math.SQRT1_2, 12);
    expect(n[i + 1]).toBeCloseTo(0, 12);
    expect(n[i + 2]).toBeCloseTo(Math.SQRT1_2, 12);
  }
  // A box ten times as long in x is squeezed to fit: the same slope looks
  // ten times as steep, and is shaded so.
  const m = vertexNormals(zip(a, b), [10, 1, 1]);
  expect(m[2]).toBeCloseTo(1 / Math.hypot(1, 10), 12);
});

test("the colour map blends between its stops", () => {
  expect(colorAt(0)).toEqual(COLOR_STOPS[0]);
  expect(colorAt(1)).toEqual(COLOR_STOPS[COLOR_STOPS.length - 1]);
  const half = colorAt(0.5 / (COLOR_STOPS.length - 1));
  for (let k = 0; k < 3; k++)
    expect(half[k]).toBeCloseTo(
      (COLOR_STOPS[0][k] + COLOR_STOPS[1][k]) / 2,
      12
    );
});

// Burgers, f(u) = u²/2, so c(u) = u.
const burgersJump = {
  ...jump,
  g: (s: number) => (s < 0 ? 1 : 0),
  speed: (u: number) => u,
};

test("characteristics end where they meet the shock", () => {
  const f = characteristicSurface(burgersJump, -2, 3, 0, 2, true);
  expect(f).toBeDefined();
  const step = 2 / 100;
  f!.g.forEach((_, i) => {
    const s = f!.s0 + i * f!.ds;
    // From the left at speed 1 it meets x = t/2 at t = -2s; from the right,
    // standing still, at t = 2s; beyond t = 2, never.
    const exact = Math.min(2, 2 * Math.abs(s));
    if (s + f!.c[i] * exact >= -2 && Math.abs(s) > 2 * f!.ds)
      expect(Math.abs(f!.T[i] - exact)).toBeLessThan(2 * step);
  });
});

test("a jump that opens a fan is not a characteristic surface", () => {
  const up = {
    profile: (v: number, hs: number[]) => ({ u: hs.map(() => 0) }),
    shocksAt: () => [],
    g: (s: number) => (s < 0 ? 0 : 1),
    speed: (u: number) => u,
  };
  expect(characteristicSurface(up, -2, 3, 0, 2, true)).toBeUndefined();
});

test("the fold keeps every characteristic for the whole time", () => {
  const f = characteristicSurface(
    { ...burgersJump, g: (s: number) => Math.exp(-s * s) },
    -3,
    3,
    0,
    4,
    false
  );
  expect(f!.T.every((t) => t === 4)).toBe(true);
  // Its samples reach as far as a characteristic can come from: speed 1
  // for time 4.
  // (The fastest speed is sampled, so to within the sampling.)
  expect(f!.s0).toBeCloseTo(-3 - 4, 2);
});
