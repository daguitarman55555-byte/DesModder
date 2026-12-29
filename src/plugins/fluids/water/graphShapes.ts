/**
 * What Desmos has drawn, as solids for the water. Desmos keeps every curve's
 * points and every region's outline once it has drawn them, so nothing is
 * worked out twice: functions, implicit equations, parametric and polar curves,
 * inequalities, polygons and tables' lines all come the same way.
 */
import type { Shapes } from "./messages";

/** The parts read of Desmos's sketch of an expression (grapher2d). */
export interface Branch {
  branchMode: number;
  operator?: string;
  segments: readonly ArrayLike<number>[];
  fillOpacity?: number;
  lineOpacity?: number;
}

/** What a branch's points are, by Desmos's branchMode. */
const X_OF_Y = 1;
const Y_OF_X = 2;
const PARAMETRIC = 5;
const POLAR = 6;
const OUTLINE = 7;
const IMPLICIT = 8;
const CURVES = new Set([X_OF_Y, Y_OF_X, PARAMETRIC, POLAR, IMPLICIT]);

/** From the graph's units to the tank's metres. */
export interface Frame {
  x: number;
  y: number;
  metre: number;
}

/** Further than anything is seen from the tank, in metres. */
const AWAY = 1e3;

function points(segment: ArrayLike<number>, mode: number, frame: Frame) {
  const out: number[] = [];
  for (let k = 0; k + 1 < segment.length; k += 2) {
    let x = segment[k];
    let y = segment[k + 1];
    if (mode === POLAR) [x, y] = [y * Math.cos(x), y * Math.sin(x)];
    x = (x - frame.x) / frame.metre;
    y = (y - frame.y) / frame.metre;
    if (Number.isFinite(x) && Number.isFinite(y)) out.push(x, y);
  }
  return out;
}

/** The side of a curve that an inequality fills, closed far away. */
function side(curve: number[], mode: number, less: boolean, frame: Frame) {
  const [x0, y0] = curve;
  const [x1, y1] = curve.slice(-2);
  const far = less ? -AWAY : AWAY;
  if (mode === Y_OF_X) return [...curve, x1, far, x0, far];
  if (mode === X_OF_Y) return [...curve, far, y1, far, y0];
  if (mode !== POLAR) return undefined;
  const inside = [...curve, -frame.x / frame.metre, -frame.y / frame.metre];
  const a = AWAY;
  // All but the inside: a hole in everything.
  return less ? inside : [-a, -a, a, -a, a, a, -a, a, NaN, NaN, ...inside];
}

/** Adds an expression's sketch: filled where it is filled, else its curve. */
export function addSketch(
  shapes: Pick<Shapes, "fills" | "walls">,
  branches: readonly Branch[],
  frame: Frame
) {
  const drawn = branches.filter(({ segments }) => segments.length > 0);
  const outlines = drawn.filter((b) => b.branchMode === OUTLINE);
  for (const { segments } of outlines)
    for (const segment of segments) {
      const outline = points(segment, OUTLINE, frame);
      if (outline.length >= 6) shapes.fills.push(new Float32Array(outline));
    }
  if (outlines.length > 0) return;
  const sides = drawn.filter((b) => /^[<>]/.test(b.operator ?? ""));
  for (const { segments, branchMode, operator } of sides)
    for (const segment of segments) {
      const curve = points(segment, branchMode, frame);
      if (curve.length < 4) continue;
      const fill = side(curve, branchMode, operator!.startsWith("<"), frame);
      if (fill) shapes.fills.push(new Float32Array(fill));
    }
  if (sides.length > 0) return;
  for (const { segments, branchMode, lineOpacity, operator } of drawn) {
    if (!CURVES.has(branchMode) || operator === "!=" || lineOpacity === 0)
      continue;
    for (const segment of segments) {
      const curve = points(segment, branchMode, frame);
      if (curve.length >= 4) shapes.walls.push(new Float32Array(curve));
    }
  }
}

interface Grapher {
  graphSketches?: Record<string, { branches?: readonly Branch[] } | undefined>;
}
export interface Paper {
  getGrapher: () => unknown;
  getItemModel: (id: any) => unknown;
}

/** Looks at the graph every frame, and works only where it has changed. */
export class GraphShapes {
  private seen: unknown[] = [];

  constructor(private readonly paper: Paper) {}

  forget() {
    this.seen = [];
  }

  /** The shapes on the graph where they are new, else nothing. */
  read(frame: Frame): Pick<Shapes, "fills" | "walls" | "names"> | undefined {
    const sketches = (this.paper.getGrapher() as Grapher | undefined)
      ?.graphSketches;
    const found: (readonly Branch[])[] = [];
    const ids: string[] = [];
    for (const id in sketches) {
      const branches = sketches[id]?.branches;
      if (!branches?.length) continue;
      const item = this.paper.getItemModel(id) as
        | { secret?: boolean }
        | undefined;
      if (!item || item.secret) continue;
      found.push(branches);
      ids.push(id);
    }
    const now = [frame.x, frame.y, frame.metre, ...found];
    if (
      now.length === this.seen.length &&
      now.every((part, i) => part === this.seen[i])
    )
      return undefined;
    this.seen = now;
    const names = { fills: [] as string[], walls: [] as string[] };
    const shapes = { fills: [], walls: [], names };
    found.forEach((branches, k) => {
      addSketch(shapes, branches, frame);
      // One that falls in more pieces than before is not what it was.
      for (const kind of ["fills", "walls"] as const) {
        const first = names[kind].length;
        const count = shapes[kind].length - first;
        for (let m = 0; m < count; m++)
          names[kind].push(`${ids[k]}/${m}/${count}`);
      }
    });
    return shapes;
  }
}
