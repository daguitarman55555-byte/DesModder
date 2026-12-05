/**
 * Native Desmos 3D expressions for what ODE Fields draws in three
 * dimensions: curves, arrows and coloured surfaces, as rows Desmos itself
 * draws, so they rotate, hide behind surfaces and print like the user's own.
 *
 * - A curve is a list of points with lines on: Desmos draws it as a tube.
 * - An arrow is `vector(A, B)`, Desmos 3D's arrow from A to B; with lists
 *   it draws one arrow per pair.
 * - A surface is `triangle(P, Q, R)` with lists, or a parametric surface.
 *   Coloured by height, it names a coordinate colour row `C = rgb(…z…)`
 *   (`colourMap`), which Desmos evaluates at every pixel: smooth colour on
 *   any surface, triangles included. But `setExpression` silently drops
 *   `colorLatex` (the 2026-12-04 measurement that found "one colour only"
 *   went through it): rows that carry it must be written with
 *   `getState`/`setState`, as Vector Tools does (measured 2026-12-05).
 *   `bandedSurface` is the older fallback, a row per band of equal colour,
 *   for a writer that has only setExpression.
 *
 * Desmos refuses a list longer than 10 000, so every list here is cut into
 * pieces of at most `LIST_LIMIT`, each its own row.
 */
export type Vec3 = readonly [number, number, number];
export type Triangle = readonly [Vec3, Vec3, Vec3];

/** The longest list Desmos accepts. */
export const LIST_LIMIT = 10000;

/** A row for `Calculator3D.setExpressions`. */
export interface Row3D {
  id: string;
  latex: string;
  color?: string;
  hidden?: boolean;
  secret?: boolean;
  lines?: boolean;
  points?: boolean;
  lineWidth?: string;
  pointSize?: string;
  lineOpacity?: string;
  fillOpacity?: string;
  /** Kept only through setState: see the note at the top. */
  colorLatex?: string;
  /** A parametric surface's ranges of u and v. */
  parametricDomain3Du?: { min: string; max: string };
  parametricDomain3Dv?: { min: string; max: string };
}

export interface Style {
  color: string;
  width?: number;
  opacity?: number;
}

/** `items` in pieces of at most `size`. */
export function chunks<T>(items: readonly T[], size = LIST_LIMIT): T[][] {
  if (!(size >= 1)) throw Error("A chunk holds at least one item.");
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

/**
 * A number as Desmos LaTeX: six significant figures, never an exponent,
 * which Desmos would read as e times something.
 */
export function num(x: number): string {
  if (!Number.isFinite(x)) return "0/0";
  if (Math.abs(x) < 1e-9) return "0";
  const s = Number(x.toPrecision(6)).toString();
  if (!s.includes("e")) return s;
  // Small or huge: a power of ten Desmos reads as one.
  const [mantissa, exponent] = s.split("e");
  return `${mantissa}\\cdot10^{${Number(exponent)}}`;
}

export const point = (p: Vec3) =>
  `\\left(${num(p[0])},${num(p[1])},${num(p[2])}\\right)`;

const list = (ps: readonly Vec3[]) =>
  `\\left[${ps.map(point).join(",")}\\right]`;

/** A list name the user is unlikely to have: a capital with a subscript. */
const name = (letter: string, key: string, i: number) =>
  `${letter}_{${key}${i}}`;

/**
 * A curve through `points`, as rows of at most LIST_LIMIT points. Each piece
 * starts on the last point of the one before, so the tube has no gap.
 * `key` is letters and digits, unique per curve: row ids and list names
 * are made from it.
 */
export function curve(
  key: string,
  points: readonly Vec3[],
  style: Style
): Row3D[] {
  const rows: Row3D[] = [];
  for (let start = 0, i = 0; start < points.length - 1; i++) {
    const end = Math.min(points.length, start + LIST_LIMIT);
    rows.push({
      id: `${key}-c${i}`,
      latex: list(points.slice(start, end)),
      color: style.color,
      lines: true,
      points: false,
      lineWidth: String(style.width ?? 2.5),
      lineOpacity: String(style.opacity ?? 1),
      secret: true,
    });
    start = end - 1;
  }
  return rows;
}

/**
 * Arrows from each `from[i]` to `to[i]`, by `vector(A, B)` on lists of at
 * most LIST_LIMIT. The lists are hidden rows; the vector row draws them.
 */
export function arrows(
  key: string,
  from: readonly Vec3[],
  to: readonly Vec3[],
  style: Style
): Row3D[] {
  if (from.length !== to.length) throw Error("Every arrow needs both ends.");
  const rows: Row3D[] = [];
  chunks(from.map((_, i) => i)).forEach((indices, i) => {
    const a = name("A", key, i);
    const b = name("B", key, i);
    rows.push(
      {
        id: `${key}-a${i}`,
        latex: `${a}=${list(indices.map((j) => from[j]))}`,
        hidden: true,
        secret: true,
      },
      {
        id: `${key}-b${i}`,
        latex: `${b}=${list(indices.map((j) => to[j]))}`,
        hidden: true,
        secret: true,
      },
      {
        id: `${key}-v${i}`,
        latex: `\\operatorname{vector}\\left(${a},${b}\\right)`,
        color: style.color,
        lineWidth: String(style.width ?? 2),
        lineOpacity: String(style.opacity ?? 1),
        secret: true,
      }
    );
  });
  return rows;
}

/** Triangles of one colour, by `triangle(P, Q, R)` on lists. */
export function triangles(
  key: string,
  tris: readonly Triangle[],
  style: Style
): Row3D[] {
  const rows: Row3D[] = [];
  chunks(tris).forEach((piece, i) => {
    const [p, q, r] = ["P", "Q", "R"].map((l) => name(l, key, i));
    rows.push(
      ...[p, q, r].map((n, corner) => ({
        id: `${key}-${"pqr"[corner]}${i}`,
        latex: `${n}=${list(piece.map((t) => t[corner]))}`,
        hidden: true,
        secret: true,
      })),
      {
        id: `${key}-t${i}`,
        latex: `\\operatorname{triangle}\\left(${p},${q},${r}\\right)`,
        color: style.color,
        fillOpacity: String(style.opacity ?? 0.8),
        secret: true,
      }
    );
  });
  return rows;
}

/**
 * A surface coloured by a value: its triangles sorted into `colors.length`
 * bands of equal width between `lo` and `hi` by the value at their centre,
 * one set of rows per band that has any.
 */
export function bandedSurface(
  key: string,
  tris: readonly Triangle[],
  values: readonly number[],
  lo: number,
  hi: number,
  colors: readonly string[],
  opacity = 0.85
): Row3D[] {
  const bands: Triangle[][] = colors.map(() => []);
  const span = hi - lo || 1;
  tris.forEach((t, i) => {
    const v = values[i];
    if (!Number.isFinite(v)) return;
    const k = Math.min(
      colors.length - 1,
      Math.max(0, Math.floor(((v - lo) / span) * colors.length))
    );
    bands[k].push(t);
  });
  return bands.flatMap((band, k) =>
    band.length
      ? triangles(`${key}k${k}`, band, { color: colors[k], opacity })
      : []
  );
}

/**
 * A colour map by height, as Desmos's coordinate colour: a row `C = rgb(…z…)`
 * that a surface names as its colour, which Desmos then works out at every
 * pixel from that pixel's own z, so the colour blends smoothly across each
 * triangle, however big. (A formula typed straight into a surface's colour
 * does nothing; it has to be its own row, named.) The map is `stops` spread
 * evenly from `lo` to `hi`, blended linearly: each channel a sum of one
 * "hat" per stop, plain arithmetic with no lists or floor.
 */
export function colourMap(
  key: string,
  lo: number,
  hi: number,
  stops: readonly string[] = BANDS
): { name: string; row: Row3D } {
  if (stops.length < 2) throw Error("A colour map needs two stops.");
  const last = stops.length - 1;
  // Where z falls on the map, 0 to `last`.
  const t = `${last}\\frac{z-${paren(num(lo))}}{${num(hi - lo || 1)}}`;
  const channel = (c: number) =>
    stops
      .map((s, i) => {
        const v = parseInt(s.slice(1 + 2 * c, 3 + 2 * c), 16);
        return `${v}\\max\\left(0,1-\\left|${t}-${i}\\right|\\right)`;
      })
      .join("+");
  // Below lo and above hi, the end colours: the end hats are cut flat there.
  const clamp = (c: number) => {
    const end = (i: number) =>
      parseInt(stops[i].slice(1 + 2 * c, 3 + 2 * c), 16);
    return `\\left\\{${t}<0:${end(0)},${t}>${last}:${end(last)},${channel(c)}\\right\\}`;
  };
  const n = name("C", key, 0);
  return {
    name: n,
    row: {
      id: `${key}-map`,
      latex: `${n}=\\operatorname{rgb}\\left(${[0, 1, 2].map(clamp).join(",")}\\right)`,
      hidden: true,
      secret: true,
    },
  };
}

const paren = (s: string) => (s.startsWith("-") ? `\\left(${s}\\right)` : s);

/**
 * A surface Desmos draws itself from a formula, smoothly, rather than from
 * triangles: (s + c(s)T(s)v, t0 + T(s)v, g(s)) for s along the data and v
 * from 0 to 1, with g, c and T sampled at s0 + i·ds and interpolated
 * linearly in Desmos. Measured 2026-12-05: Desmos reads lists inside a
 * parametric surface and draws it smooth, its edge following T. Coloured
 * by `mapName`, a `colourMap` row, so write with setState.
 */
export function characteristicRows(
  key: string,
  surface: {
    s0: number;
    ds: number;
    g: readonly number[];
    c: readonly number[];
    T: readonly number[];
    t0: number;
  },
  mapName: string,
  opacity = 0.9
): Row3D[] {
  const { s0, ds, t0 } = surface;
  const n = surface.g.length;
  if (n < 2 || surface.c.length !== n || surface.T.length !== n)
    throw Error("A characteristic surface needs matching samples.");
  const hidden = { hidden: true, secret: true };
  const [G, C, T] = ["G", "V", "T"].map((l) => name(l, key, 0));
  const k = name("k", key, 0);
  const I = name("I", key, 0);
  const sample = (a: readonly number[]) =>
    `\\left[${a.map(num).join(",")}\\right]`;
  // u's place on the samples, counted from 1 as Desmos counts lists.
  const place = `\\frac{u-${paren(num(s0))}}{${num(ds)}}+1`;
  const at = (l: string) => `${I}\\left(${l},u\\right)`;
  return [
    { id: `${key}-g`, latex: `${G}=${sample(surface.g)}`, ...hidden },
    { id: `${key}-c`, latex: `${C}=${sample(surface.c)}`, ...hidden },
    { id: `${key}-T`, latex: `${T}=${sample(surface.T)}`, ...hidden },
    {
      id: `${key}-k`,
      latex: `${k}\\left(u\\right)=\\min\\left(\\max\\left(\\operatorname{floor}\\left(${place}\\right),1\\right),${n - 1}\\right)`,
      ...hidden,
    },
    {
      id: `${key}-I`,
      latex: `${I}\\left(A,u\\right)=A\\left[${k}\\left(u\\right)\\right]+\\left(A\\left[${k}\\left(u\\right)+1\\right]-A\\left[${k}\\left(u\\right)\\right]\\right)\\left(${place}-${k}\\left(u\\right)\\right)`,
      ...hidden,
    },
    {
      id: `${key}-surface`,
      latex: `\\left(u+${at(C)}${at(T)}v,${num(t0)}+${at(T)}v,${at(G)}\\right)`,
      color: BANDS[0],
      colorLatex: mapName,
      fillOpacity: String(opacity),
      secret: true,
      parametricDomain3Du: { min: num(s0), max: num(s0 + ds * (n - 1)) },
      parametricDomain3Dv: { min: "0", max: "1" },
    },
  ];
}

/**
 * A surface coloured continuously by height: triangle lists of at most
 * LIST_LIMIT, all naming one `colourMap` row, so Desmos colours every pixel
 * by its own height. The triangle rows carry `colorLatex`: write these rows
 * with setState (see the note at the top).
 */
export function colouredSurface(
  key: string,
  tris: readonly Triangle[],
  lo: number,
  hi: number,
  stops: readonly string[] = BANDS,
  opacity = 0.9
): Row3D[] {
  const hidden = { hidden: true, secret: true };
  const map = colourMap(key, lo, hi, stops);
  const rows: Row3D[] = [map.row];
  chunks(tris).forEach((piece, i) => {
    const [p, q, r] = ["P", "Q", "R"].map((l) => name(l, key, i));
    rows.push(
      ...[p, q, r].map((n, corner) => ({
        id: `${key}-${"pqr"[corner]}${i}`,
        latex: `${n}=${list(piece.map((tri) => tri[corner]))}`,
        ...hidden,
      })),
      {
        id: `${key}-t${i}`,
        latex: `\\operatorname{triangle}\\left(${p},${q},${r}\\right)`,
        color: stops[0],
        colorLatex: map.name,
        fillOpacity: String(opacity),
        secret: true,
      }
    );
  });
  return rows;
}

/**
 * Triangles of a grid of points `at(i, j)`, i < columns, j < rows, two per
 * cell, with the value at each triangle's centre. A cell with an undefined
 * corner is left out, and so is one that `cut` says crosses a break, such
 * as a shock, where the surface should be a cliff of its own.
 */
export function gridTriangles(
  columns: number,
  rowCount: number,
  at: (i: number, j: number) => Vec3 | undefined,
  value: (p: Vec3) => number = (p) => p[2],
  cut?: (a: Vec3, b: Vec3) => boolean
): { tris: Triangle[]; values: number[] } {
  const tris: Triangle[] = [];
  const values: number[] = [];
  const grid: (Vec3 | undefined)[][] = [];
  for (let i = 0; i < columns; i++) {
    grid.push([]);
    for (let j = 0; j < rowCount; j++) grid[i].push(at(i, j));
  }
  const add = (a?: Vec3, b?: Vec3, c?: Vec3) => {
    if (!a || !b || !c) return;
    if (cut && (cut(a, b) || cut(b, c) || cut(c, a))) return;
    tris.push([a, b, c]);
    values.push((value(a) + value(b) + value(c)) / 3);
  };
  for (let i = 0; i + 1 < columns; i++)
    for (let j = 0; j + 1 < rowCount; j++) {
      add(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1]);
      add(grid[i][j], grid[i + 1][j + 1], grid[i][j + 1]);
    }
  return { tris, values };
}

/** Twelve colours from low to high, as the 2D colour-by-u uses. */
export const BANDS = [
  "#3b4cc0",
  "#4f69d9",
  "#6788ee",
  "#84a7fc",
  "#a3c2fe",
  "#c0d4f5",
  "#dddcdc",
  "#f2c8b4",
  "#f7ac8e",
  "#ee8468",
  "#d65244",
  "#b40426",
];
