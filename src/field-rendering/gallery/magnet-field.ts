/**
 * The Magnets preset's field, for the picture the plugin draws: the flow in
 * Majestic mode, and anywhere without a graph.
 *
 * On the graph Desmos works the field out itself, from lists of edges (see
 * `magnets.ts`). A shader has no lists, and a sum over every edge the shapes
 * can have would be 120 terms, so here the edges are worked out on the CPU
 * whenever a slider moves and handed over as `POOL` of them. Few shapes need
 * more; when they do, the round ones are drawn with fewer sides, which is
 * the same field but for the space right beside them.
 *
 * An edge of a uniformly magnetised body carries a uniform charge: M·n a
 * unit length, positive where the field leaves. The field of a charged
 * segment is exact, from the distances r and q to its ends:
 * g/((r+q)² − L²) · (a/r + b/q), with a and b the vectors from its ends.
 */
import type { ClockParameters } from "./types";

const R = String.raw;

export const MAX_MAGNETS = 6;
export const MAX_CORNERS = 8;
/** What a magnet's shape slider means, from 1. */
export const MAGNET_SHAPES = [
  "bar",
  "horseshoe",
  "disc",
  "ring",
  "coil",
  "polygon",
  "dipole",
] as const;

type Read = (name: string) => number;
type Point = readonly [number, number];
/** From a charged edge's start to its end, and its charge over its length. */
export interface MagnetEdge {
  from: Point;
  to: Point;
  charge: number;
}

/** Edges the shader sums: two for each of six bars. */
const POOL = 12;

/** The outline's edges, counterclockwise round the material. */
function outline(shape: number, a: number, b: number, read: Read, n: number) {
  const inner = 0.8 * a - Math.min(1.5 * b, 0.5 * a);
  const edge = (from: Point, to: Point): [Point, Point] => [from, to];
  const circle = (r: number, turn: 1 | -1) =>
    Array.from({ length: n }, (_, k) => {
      const at = (side: number): Point => {
        const t = ((2 * k + side * turn) * Math.PI) / n;
        return [r * Math.cos(t), r * Math.sin(t)];
      };
      return edge(at(-1), at(1));
    });
  switch (MAGNET_SHAPES[shape - 1]) {
    case "horseshoe":
      return [edge([a, inner], [a, 0.8 * a]), edge([a, -0.8 * a], [a, -inner])];
    case "disc":
      return circle(a, 1);
    case "ring":
      return [...circle(a, 1), ...circle(Math.max(0.25 * a, a - 1.4 * b), -1)];
    case "polygon": {
      const corner = (k: number): Point => {
        const t = (k * Math.PI) / 4;
        const r = read(`r_{m${(k % MAX_CORNERS) + 1}}`);
        return [r * Math.cos(t), r * Math.sin(t)];
      };
      return Array.from({ length: MAX_CORNERS }, (_, k) =>
        edge(corner(k), corner(k + 1))
      );
    }
    case "dipole":
      return [
        edge([0.12, -0.12], [0.12, 0.12]),
        edge([-0.12, 0.12], [-0.12, -0.12]),
      ];
    default:
      return [edge([a, -b], [a, b]), edge([-a, b], [-a, -b])];
  }
}

/** Every magnet's charged edges, round ones drawn with `sides` sides. */
export function magnetEdges(read: Read, sides = 12): MagnetEdge[] {
  const count = Math.min(MAX_MAGNETS, Math.max(1, Math.round(read("N_{m}"))));
  return Array.from({ length: count }, (_, k) => k + 1).flatMap((i) => {
    const shape = Math.round(read(`S_{m${i}}`));
    const [a, b] = [read(`a_{m${i}}`), read(`b_{m${i}}`)];
    const [x, y, t] = [read(`X_{m${i}}`), read(`Y_{m${i}}`), read(`T_{m${i}}`)];
    const name = MAGNET_SHAPES[shape - 1];
    const placed = ([u, v]: Point): Point => [
      u * Math.cos(t) - v * Math.sin(t) + x,
      u * Math.sin(t) + v * Math.cos(t) + y,
    ];
    return outline(shape, a, b, read, sides).flatMap(([from, to]) => {
      const climb = to[1] - from[1];
      if (Math.abs(climb) < 1e-9) return [];
      // A coil's charge is its turns; a dipole is a tiny strong bar; the
      // horseshoe's lower tip is magnetised the other way.
      const scale =
        name === "coil"
          ? 0.1 * read("n_{turns}")
          : name === "dipole"
            ? 25
            : name === "horseshoe"
              ? Math.sign(from[1])
              : 1;
      return [
        {
          from: placed(from),
          to: placed(to),
          charge: 2 * read(`p_{m${i}}`) * climb * scale,
        },
      ];
    });
  });
}

/** The same, in as many sides as fit the shader's pool. */
function pooledEdges(read: Read): MagnetEdge[] {
  for (const sides of [12, 6, 4]) {
    const edges = magnetEdges(read, sides);
    if (edges.length <= POOL) return edges;
  }
  // Six of the many-sided shapes at once: each as a bar of its own size.
  return magnetEdges((name) => {
    const value = read(name);
    return name.startsWith("S_") && [3, 4, 6].includes(Math.round(value))
      ? 1
      : value;
  });
}

const POOL_NUMBERS = Array.from({ length: POOL }, (_, k) => k + 1);
const EARTH = ["B_{xpvt}", "B_{ypvt}"] as const;
const edgeNames = (k: number) =>
  ["x", "y", "u", "v", "g"].map((c) => `P_{${c}${k}vt}`);

/** The field's numbers, worked out from the sliders and not from the clock. */
export const MAGNET_PARAMETERS: ClockParameters = {
  names: [...POOL_NUMBERS.flatMap(edgeNames), ...EARTH],
  still: true,
  at: (_t, read) => {
    const edges = pooledEdges(read);
    const earth = read("M_{earth}") > 0 ? read("E_{arth}") : 0;
    const angle = read("A_{arth}");
    return [
      ...POOL_NUMBERS.flatMap((k) => {
        const edge = edges[k - 1];
        // One not in use: no charge, and ends apart so nothing divides by 0.
        return edge === undefined
          ? [1000, 1000, 1001, 1000, 0]
          : [...edge.from, ...edge.to, edge.charge];
      }),
      earth * Math.cos(angle),
      earth * Math.sin(angle),
    ];
  },
};

/** One component of the field, as a sum over the pool. */
function component(axis: "x" | "y") {
  const terms = POOL_NUMBERS.map((k) => {
    const [x, y, u, v, g] = edgeNames(k);
    const far = (px: string, py: string) =>
      R`\sqrt{\left(x-${px}\right)^{2}+\left(y-${py}\right)^{2}}`;
    const [r, q] = [far(x, y), far(u, v)];
    const [p1, p2] = axis === "x" ? [x, u] : [y, v];
    return R`\frac{${g}}{\left(${r}+${q}\right)^{2}-\left(${x}-${u}\right)^{2}-\left(${y}-${v}\right)^{2}}\left(\frac{${axis}-${p1}}{${r}}+\frac{${axis}-${p2}}{${q}}\right)`;
  });
  return [...terms, axis === "x" ? EARTH[0] : EARTH[1]].join("+");
}

export const MAGNET_FIELD = { x: component("x"), y: component("y") };
