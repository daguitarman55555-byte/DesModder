/**
 * Integrals over a curve, written as a textbook writes them, over a curve
 * row the graph already has (Geometry-01 to 03, Density-01):
 *
 *   ∫_{r⃗} f ds        the scalar line integral (mass of a wire of density f)
 *   ∫_{r⃗} F⃗·dr⃗      work, or circulation round a closed curve
 *   ∫_{r⃗} F⃗·n̂ ds     outward flux across a plane curve
 *
 * The curve is the row r⃗(t) = ⟨…⟩, over the range of t its row draws
 * (0 to 2π unless the row says else), so the integral is over exactly the
 * curve on the screen. Each is rewritten as the integral in t it is by
 * definition, which the rest of the plugin already works out exactly:
 *
 *   ∫ f(r⃗(t)) |r⃗′(t)| dt,   ∫ F⃗(r⃗(t))·r⃗′(t) dt,   ∫ F⃗(r⃗(t)) × r⃗′(t) dt,
 *
 * the last the planar cross product F_x y′ − F_y x′, which is F⃗·n̂ |r⃗′| for
 * the normal n̂ to the right of the direction of travel: outward for a curve
 * run anticlockwise. Reversing the curve's range changes the sign of the
 * work and of the flux and not of ∫ f ds, whose |r⃗′| does not see direction.
 */

export interface CurveRange {
  /** The curve's own letter in its row: t, θ … */
  parameter: string;
  /** Its components, in that letter. */
  parts: string[];
  lo: string;
  hi: string;
}

const START =
  /^\\int_\{\\overrightarrow\{([A-Za-z](?:_\{[A-Za-z0-9]+\})?)\}\}(?:\^\{\})?/;

/** The index just past the `{…}` group that opens at `start`, or -1. */
function groupEnd(latex: string, start: number): number {
  if (latex[start] !== "{") return -1;
  let depth = 0;
  for (let i = start; i < latex.length; i++) {
    if (latex[i] === "\\") {
      i++;
      continue;
    }
    if (latex[i] === "{") depth++;
    else if (latex[i] === "}" && --depth === 0) return i + 1;
  }
  return -1;
}

/**
 * `latex` with the coordinates x, y (and z) replaced by `values`, each in
 * brackets. Command names, \operatorname{…} and subscripts are left alone,
 * and xy is two letters, as Desmos reads it.
 */
export function substituteCoordinates(
  latex: string,
  values: Record<string, string>
): string {
  let out = "";
  for (let i = 0; i < latex.length; ) {
    const c = latex[i];
    if (c === "\\") {
      const m = /^\\([A-Za-z]+|.)/.exec(latex.slice(i))!;
      out += m[0];
      i += m[0].length;
      if (m[1] === "operatorname" || m[1] === "overrightarrow") {
        const end = groupEnd(latex, i);
        if (end > 0) {
          out += latex.slice(i, end);
          i = end;
        }
      }
      continue;
    }
    if (/[A-Za-z]/.test(c) && latex[i + 1] === "_") {
      const end =
        latex[i + 2] === "{"
          ? groupEnd(latex, i + 2)
          : Math.min(i + 3, latex.length);
      out += latex.slice(i, end > 0 ? end : i + 2);
      i = end > 0 ? end : i + 2;
      continue;
    }
    if (c in values) {
      out += `\\left(${values[c]}\\right)`;
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

/** A vector-valued body at the curve's points: F⃗(r⃗(t)), or ⟨P,Q⟩ there. */
function atCurve(body: string, curve: CurveRange): string {
  const named = /^\\overrightarrow\{([A-Za-z](?:_\{[A-Za-z0-9]+\})?)\}$/.exec(
    body
  );
  // At the curve's coordinates, one argument each: Desmos's F(x, y) takes
  // two numbers, and F⃗(r⃗(t)) would hand it one point.
  if (named)
    return `\\overrightarrow{${named[1]}}\\left(${curve.parts.map((p) => `\\left(${p}\\right)`).join(",")}\\right)`;
  return coordinatesAt(body, curve);
}

function coordinatesAt(body: string, curve: CurveRange): string {
  const values: Record<string, string> = {};
  ["x", "y", "z"].forEach((axis, i) => {
    if (curve.parts[i] !== undefined) values[axis] = curve.parts[i];
  });
  return substituteCoordinates(body, values);
}

/**
 * The integral in the curve's parameter that a curve integral is, or
 * undefined when `latex` is not one or names no curve of `curves`.
 */
export function rewriteCurveIntegral(
  latex: string,
  curves: ReadonlyMap<string, CurveRange>
): string | undefined {
  const s = latex.trim();
  const start = START.exec(s);
  if (!start) return undefined;
  const [, name] = start;
  const curve = curves.get(name);
  if (!curve) return undefined;
  const rest = s.slice(start[0].length);
  const t = curve.parameter;
  const r = `\\overrightarrow{${name}}`;
  const speed = `\\left|${r}'\\left(${t}\\right)\\right|`;
  const bounds = `\\int_{${curve.lo}}^{${curve.hi}}`;
  const work = new RegExp(
    `^(.+?)\\\\cdot d\\\\overrightarrow\\{${name.replace(/[{}]/g, "\\$&")}\\}$`
  ).exec(rest);
  if (work)
    return `${bounds}${atCurve(work[1], curve)}\\cdot${r}'\\left(${t}\\right)d${t}`;
  const flux = /^(.+?)\\cdot\\hat\{n\}(?:\\ )?ds$/.exec(rest);
  if (flux) {
    if (curve.parts.length !== 2) return undefined;
    // n̂|r⃗′| = ⟨y′, −x′⟩, written out: Desmos cannot take a planar ×.
    const d = (p: string) => `\\frac{d}{d${t}}\\left(${p}\\right)`;
    const [px, py] = curve.parts;
    return `${bounds}${atCurve(flux[1], curve)}\\cdot\\left\\langle${d(py)},-${d(px)}\\right\\rangle d${t}`;
  }
  const scalar = /^(.+?)(?:\\ )?ds$/.exec(rest);
  if (scalar)
    return `${bounds}\\left(${coordinatesAt(scalar[1], curve)}\\right)${speed}d${t}`;
  return undefined;
}
