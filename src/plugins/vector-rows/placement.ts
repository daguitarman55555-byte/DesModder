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
  /** A free tail; the origin when absent. */
  tail?: [number, number];
  /** The row of the curve it is attached to. */
  on?: string;
  /** Where on that curve: its x, or its parameter. */
  at?: number;
  /** Absent means as typed. */
  direction?: "tangent" | "normal" | "acceleration";
  /** Absent means as typed. Only read when attached and not as typed. */
  length?: "unit" | "derivative";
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
  if (Array.isArray(r.tail) && r.tail.length === 2 && r.tail.every(finite))
    out.tail = [r.tail[0], r.tail[1]];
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
    };
  const graph = /^y=(.+)$/.exec(s);
  if (graph && !/(?<![A-Za-z\\])y(?![A-Za-z_])/.test(graph[1]))
    return {
      body: String.raw`\left(${PARAMETER},${renameVariable(graph[1], "x", PARAMETER)}\right)`,
      shown: "x",
    };
  const parametric = /^\\left\((.+)\\right\)$/.exec(s);
  if (parametric && /(?<![A-Za-z\\])t(?![A-Za-z_])/.test(s)) {
    const inside = renameVariable(parametric[1], "t", PARAMETER);
    // Exactly two parts: a point, not a list or a call.
    let depth = 0;
    let commas = 0;
    for (let i = 0; i < inside.length; i++) {
      if (inside.startsWith("\\left", i)) depth++;
      else if (inside.startsWith("\\right", i)) depth--;
      else if (inside[i] === "{") depth++;
      else if (inside[i] === "}") depth--;
      else if (inside[i] === "," && depth === 0) commas++;
    }
    if (commas !== 1) return undefined;
    return {
      body: String.raw`\left(${inside}\right)`,
      lo: orDefault(domain?.min, "0"),
      hi: orDefault(domain?.max, "1"),
      shown: "t",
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
 */
export function attachedVector(
  c: string,
  at: string,
  direction: Direction,
  length: Length,
  typed: string
): string {
  if (direction === "typed") return typed;
  const d = String.raw`${c}'\left(${at}\right)`;
  // Acceleration is c″: for y = f(x), ⟨0, f″(x)⟩; for a parametric curve,
  // the second derivative of its position.
  const along =
    direction === "tangent"
      ? d
      : direction === "acceleration"
        ? String.raw`${c}''\left(${at}\right)`
        : String.raw`\left(-${d}.y,${d}.x\right)`;
  const v = String.raw`\operatorname{vector}\left(\left(0,0\right),${along}\right)`;
  if (length === "derivative") return v;
  const unit = String.raw`\frac{${v}}{\left|${v}\right|}`;
  if (length === "unit") return unit;
  return String.raw`\left|${typed}\right|${unit}`;
}

/** A tail as Desmos reads it: a point, or a place on a curve. */
export function tailLatex(placement: Placement, curve?: string): string {
  if (curve && placement.at !== undefined)
    return String.raw`${curve}\left(${numberLatex(placement.at)}\right)`;
  const [x, y] = placement.tail ?? [0, 0];
  return String.raw`\left(${numberLatex(x)},${numberLatex(y)}\right)`;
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
