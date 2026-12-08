/**
 * Where a vector row is drawn from, and how it follows a curve.
 *
 * A vector is a direction and a length; where it is drawn is not part of it
 * (⟨3, 2⟩ is the same vector from any tail), so the tail is kept beside the
 * row, in the graph's metadata, not in what was typed. Rafael asked to drag
 * a vector around, attach it to a function and drag it along, and give
 * curves tangent vectors: a tail is a point, or a curve and a place on it,
 * and an attached vector can point the way it typed, along the tangent, or
 * along the normal.
 */
import { renameVariable } from "./syntax";

export type Direction = "typed" | "tangent" | "normal" | "acceleration";
export type Length = "typed" | "unit" | "derivative";

export interface Placement {
  /** A free tail, with z in 3D; the origin when absent. */
  tail?: number[];
  /** The row of the curve it is attached to. */
  on?: string;
  /** Where on that curve: its x, or its parameter. */
  at?: number;
  /** Absent means as typed. */
  direction?: "tangent" | "normal" | "acceleration";
  /** Absent means as typed. Only read when attached and not as typed. */
  length?: "unit" | "derivative";
  /** How the row shows its vector; absent means as it was typed. */
  form?: "angles" | "matrix" | "column" | "hats";
  /** A matrix, J(A) or H(f) row: its transform moves the graph. */
  transform?: true;
  /** A J(A) or H(f) row: where its point p is. */
  point?: number[];
  /**
   * A field row drawn as flowing particles instead of arrows; absent means
   * arrows. One row at a time (Rafael, 2026-12-07).
   */
  draw?: "flow";
  /**
   * A field's arrows. Absent: every arrow the same length, showing only the
   * field's direction (Rafael, 2026-12-08). "magnitude": as long as the
   * vector, compressed logarithmically when the lengths span magnitudes.
   */
  arrowLength?: "magnitude";
  /** Absent: the row's colour. Else by the vector's size, or its direction. */
  arrowColor?: ArrowColor;
  /** Absent: solid. "magnitude": a small vector fades. */
  arrowOpacity?: "magnitude";
}

export type ArrowColor = "row" | "magnitude" | "direction";

/** A field's arrows as the pencil offers them; absent, unchanged. */
export interface ArrowStyle {
  length?: "direction" | "magnitude";
  color?: ArrowColor;
  opacity?: "solid" | "magnitude";
}

export function arrowStyleOf(p: Placement): Required<ArrowStyle> {
  return {
    length: p.arrowLength ?? "direction",
    color: p.arrowColor ?? "row",
    opacity: p.arrowOpacity ?? "solid",
  };
}

/** A row's field as typed, or `fallback` when it is blank. */
export function orDefault(text: string | undefined, fallback: string) {
  const t = text?.trim() ?? "";
  return t === "" ? fallback : t;
}

const finite = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

/** A placement read back from metadata, which a shared graph can fill with anything. */
export function validPlacement(raw: unknown): Placement {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const out: Placement = {};
  if (
    Array.isArray(r.tail) &&
    (r.tail.length === 2 || r.tail.length === 3) &&
    r.tail.every(finite)
  )
    out.tail = [...r.tail];
  if (typeof r.on === "string" && r.on && finite(r.at)) {
    out.on = r.on;
    out.at = r.at;
  }
  if (
    r.direction === "tangent" ||
    r.direction === "normal" ||
    r.direction === "acceleration"
  )
    out.direction = r.direction;
  if (r.length === "unit" || r.length === "derivative") out.length = r.length;
  if (
    r.form === "angles" ||
    r.form === "matrix" ||
    r.form === "column" ||
    r.form === "hats"
  )
    out.form = r.form;
  if (r.transform === true) out.transform = true;
  if (Array.isArray(r.point) && r.point.length === 2 && r.point.every(finite))
    out.point = [...r.point];
  if (r.draw === "flow") out.draw = "flow";
  if (r.arrowLength === "magnitude") out.arrowLength = "magnitude";
  if (r.arrowColor === "magnitude" || r.arrowColor === "direction")
    out.arrowColor = r.arrowColor;
  if (r.arrowOpacity === "magnitude") out.arrowOpacity = "magnitude";
  return out;
}

/** The variable of every curve the plugin defines, unlikely to be a slider's. */
export const PARAMETER = "s_{vrp}";

/** A curve a vector can be attached to: its points as a function of one number. */
export interface Curve {
  /** The point at PARAMETER: \left(x,y\right) in it. */
  body: string;
  /** The parameter's range, as LaTeX; undefined for the screen's x range. */
  lo?: string;
  hi?: string;
  /** What the parameter is called where the row is shown: x, t, θ … */
  shown: string;
  /** Its points' coordinates: 2 on the flat graph, 3 in space. */
  size: 2 | 3;
}

const FUNCTION_ROW =
  /^([A-Za-z](?:_\{[A-Za-z0-9]+\})?)\\left\(x\\right\)=(.+)$/;

/** Whether a row compares, so draws a region, not a curve. */
const COMPARES = /<|>|\\[lg]eq?(?![A-Za-z])/;

/**
 * The curve a row draws, if a vector can be attached to it: y = …x…,
 * f(x) = …, or a parametric (x(t), y(t)).
 */
export function curveOfRow(
  latex: string,
  domain?: { min?: string; max?: string }
): Curve | undefined {
  const s = latex.trim();
  if (COMPARES.test(s)) return undefined;
  const fn = FUNCTION_ROW.exec(s);
  if (fn)
    return {
      body: String.raw`\left(${PARAMETER},${fn[1]}\left(${PARAMETER}\right)\right)`,
      shown: "x",
      size: 2,
    };
  const graph = /^y=(.+)$/.exec(s);
  if (graph && !/(?<![A-Za-z\\])y(?![A-Za-z_])/.test(graph[1]))
    return {
      body: String.raw`\left(${PARAMETER},${renameVariable(graph[1], "x", PARAMETER)}\right)`,
      shown: "x",
      size: 2,
    };
  const parametric = /^\\left\((.+)\\right\)$/.exec(s);
  if (parametric && /(?<![A-Za-z\\])t(?![A-Za-z_])/.test(s)) {
    const inside = renameVariable(parametric[1], "t", PARAMETER);
    // A point's parts, not a list's or a call's.
    let depth = 0;
    let commas = 0;
    for (let i = 0; i < inside.length; i++) {
      if (inside.startsWith("\\left", i)) depth++;
      else if (inside.startsWith("\\right", i)) depth--;
      else if (inside[i] === "{") depth++;
      else if (inside[i] === "}") depth--;
      else if (inside[i] === "," && depth === 0) commas++;
    }
    // Two parts on the flat graph; three is a curve in space.
    if (commas !== 1 && commas !== 2) return undefined;
    return {
      body: String.raw`\left(${inside}\right)`,
      lo: orDefault(domain?.min, "0"),
      hi: orDefault(domain?.max, "1"),
      shown: "t",
      size: commas === 2 ? 3 : 2,
    };
  }
  return undefined;
}

/**
 * A vector attached to curve `c` at `at`: as typed (`typed`, its own value),
 * along the tangent, or along the normal (the tangent turned a quarter turn
 * left), as long as typed, one unit long, or as long as the derivative.
 *
 * The tangent is c′ at `at`: for y = f(x), ⟨1, f′(x)⟩; for a parametric
 * curve, its velocity. Desmos differentiates a point-valued function to a
 * point (measured on desmos.com 2026-12-06), so the vector is built from it.
 *
 * In space no single quarter turn is "left", so the normal there is the
 * principal normal: the part of the acceleration across the velocity,
 * a − (a·v / v·v) v, pointing the way the curve turns. On a helix it points
 * at the axis. Where the curve runs straight it is zero and has no
 * direction; Desmos then draws nothing, which is the truth.
 */
export function attachedVector(
  c: string,
  at: string,
  direction: Direction,
  length: Length,
  typed: string,
  dims: 2 | 3 = 2
): string {
  if (direction === "typed") return typed;
  const origin = dims === 3 ? "0,0,0" : "0,0";
  const vec = (p: string) =>
    String.raw`\operatorname{vector}\left(\left(${origin}\right),${p}\right)`;
  const d = String.raw`${c}'\left(${at}\right)`;
  const dd = String.raw`${c}''\left(${at}\right)`;
  let v: string;
  if (direction === "tangent") v = vec(d);
  // Acceleration is c″: for y = f(x), ⟨0, f″(x)⟩; for a parametric curve,
  // the second derivative of its position.
  else if (direction === "acceleration") v = vec(dd);
  else if (dims === 2) v = vec(String.raw`\left(-${d}.y,${d}.x\right)`);
  else {
    const [vel, acc] = [vec(d), vec(dd)];
    v = String.raw`\left(${acc}-\frac{${acc}\cdot${vel}}{${vel}\cdot${vel}}${vel}\right)`;
  }
  if (length === "derivative") return v;
  const unit = String.raw`\frac{${v}}{\left|${v}\right|}`;
  if (length === "unit") return unit;
  return String.raw`\left|${typed}\right|${unit}`;
}

/** A tail as Desmos reads it: a point, or a place on a curve. */
export function tailLatex(placement: Placement, curve?: string): string {
  if (curve && placement.at !== undefined)
    return String.raw`${curve}\left(${numberLatex(placement.at)}\right)`;
  return tailPoint(placement.tail ?? [0, 0]);
}

/** A point as Desmos LaTeX, in two or three coordinates. */
export function tailPoint(coordinates: readonly number[]): string {
  return String.raw`\left(${coordinates.map(numberLatex).join(",")}\right)`;
}

/** A number as Desmos LaTeX: no exponent, no needless digits. */
export function numberLatex(v: number): string {
  if (!Number.isFinite(v)) return "0";
  const r = Math.abs(v) < 1e-12 ? 0 : v;
  let s = String(Number(r.toPrecision(12)));
  if (s.includes("e")) s = r.toFixed(12).replace(/\.?0+$/, "");
  return s;
}

/**
 * A step that rounds dragged values to what the screen can show: the
 * largest power of ten no bigger than about a pixel and a half.
 */
export function dragStep(unitsPerPixel: number): number {
  return 10 ** Math.floor(Math.log10(Math.max(unitsPerPixel * 1.5, 1e-12)));
}

/** `v` rounded to `step`, without the float dust of v·k/k. */
export function roundTo(v: number, step: number): number {
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  return Number((Math.round(v / step) * step).toFixed(digits));
}
