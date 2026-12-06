/**
 * Vectors typed into Desmos's own rows (Rafael's notation, 2026-12-06):
 *
 *   vec(v)=<3,2>          a vector, its name under an arrow
 *   vec(r)(t)=<cos t,…>   a parametric curve, in any one letter
 *   vec(F)(x,y)=<-y,x>    a vector field
 *   vec(u)+vec(v), 2vec(v), vec(u)·vec(v), |vec(v)|, proj(vec(u),vec(v)) …
 *
 * Desmos's editor draws \overrightarrow{v} and \left\langle…\right\rangle but
 * its evaluator refuses both, so a row is translated before the evaluator
 * sees it, the row itself keeping what was typed (bridge.ts). The
 * translation is into Desmos's own geometry vectors, vector((0,0),(a,b)),
 * which its graphing calculator draws, adds, scales and dots once its
 * evaluator runs in geometry mode (measured on desmos.com 2026-12-06: every
 * other kind of row evaluated identically in that mode).
 *
 * This is a rewrite of tokens, not a parser: the names, the angle brackets
 * and three functions are replaced, and Desmos parses what results. Its own
 * errors then say what is wrong with the rest.
 */

/** A name under an arrow: v, AB, arrow, v_{1}. */
const NAME = String.raw`[A-Za-z][A-Za-z0-9]*(?:_\{[A-Za-z0-9]+\})?`;
const ARROW = new RegExp(String.raw`\\overrightarrow\{(${NAME})\}`, "g");

/** What Desmos evaluates in place of a row the plugin draws nothing for. */
export const STAND_IN = String.raw`y=0\left\{x<x\right\}`;

/**
 * The Desmos identifier standing for a vector name: v → v_{vec},
 * arrow → a_{vecrrow}, v_{1} → v_{vec1}. One letter and a subscript is all
 * Desmos allows in a name.
 */
export function nativeName(name: string): string {
  const sub = /_\{([A-Za-z0-9]+)\}$/.exec(name)?.[1] ?? "";
  const base = name.replace(/_\{[A-Za-z0-9]+\}$/, "");
  return `${base[0]}_{vec${base.slice(1)}${sub}}`;
}

// ---- balanced groups ------------------------------------------------------

/**
 * The end of the \left…\right group whose \left starts at `start`: the index
 * just past its closing delimiter. \left and \right always pair in Desmos's
 * LaTeX, so counting them is enough.
 */
export function groupEnd(latex: string, start: number): number {
  let depth = 0;
  for (let i = start; i < latex.length; i++) {
    if (latex.startsWith("\\left", i)) {
      depth++;
      i += 4;
    } else if (latex.startsWith("\\right", i)) {
      depth--;
      i += 5;
      if (depth === 0) {
        // Past the delimiter: \rangle, \}, |, ) …
        const rest = latex.slice(i + 1);
        const delim = /^(\\[a-zA-Z]+|\\.|.)/.exec(rest)?.[0] ?? "";
        return i + 1 + delim.length;
      }
    }
  }
  return -1;
}

/** The top-level comma-separated parts of a group's inside. */
export function splitTop(inside: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < inside.length; i++) {
    if (inside.startsWith("\\left", i)) depth++;
    else if (inside.startsWith("\\right", i)) depth--;
    else if (inside[i] === "{") depth++;
    else if (inside[i] === "}") depth--;
    else if (inside[i] === "," && depth === 0) {
      out.push(inside.slice(start, i));
      start = i + 1;
    }
  }
  out.push(inside.slice(start));
  return out.map((p) => p.trim());
}

/**
 * Every group opened by `open` (such as \left\langle), innermost first,
 * replaced by what `replace` makes of its inside.
 */
function replaceGroups(
  latex: string,
  open: string,
  close: string,
  replace: (inside: string) => string
): string {
  let out = latex;
  for (let guard = 0; guard < 200; guard++) {
    // The last opening is innermost-or-later: its inside holds no other.
    const start = out.lastIndexOf(open);
    if (start < 0) break;
    const end = groupEnd(out, start);
    if (end < 0) break;
    const inside = out.slice(start + open.length, end - close.length);
    out = out.slice(0, start) + replace(inside) + out.slice(end);
  }
  return out;
}

/**
 * A function the plugin adds, in either form MathQuill may leave it, with
 * its arguments already translated. Innermost calls first, so proj(unit(a),b)
 * works. `replace` returns undefined to leave a call as it is (Desmos's own
 * three-point angle).
 */
function replaceCalls(
  latex: string,
  name: string,
  replace: (args: string[]) => string | undefined
): string {
  const pattern = new RegExp(
    String.raw`(?:\\operatorname\{${name}\}|(?<![A-Za-z\\])${name})\\left\(`,
    "g"
  );
  let out = latex;
  // Every call, last first: a later call is never inside an earlier one's
  // name, so replacing from the end keeps the earlier indices valid, and an
  // inner call (later in the string) is done before the one around it.
  const starts = [...out.matchAll(pattern)].map((m) => ({
    index: m.index,
    length: m[0].length,
  }));
  for (const { index, length } of starts.reverse()) {
    const open = index + length - "\\left(".length;
    const end = groupEnd(out, open);
    if (end < 0) continue;
    const inside = out.slice(open + "\\left(".length, end - "\\right)".length);
    const replaced = replace(splitTop(inside));
    if (replaced !== undefined)
      out = out.slice(0, index) + replaced + out.slice(end);
  }
  return out;
}

const paren = (s: string) => String.raw`\left(${s}\right)`;

// ---- typing ---------------------------------------------------------------

/**
 * What a row becomes as it is typed: vec(v) becomes the arrowed name when
 * its ) is typed, and <…> becomes ⟨…⟩ when its > is typed, so the cursor is
 * already past both (measured key by key in the mock-up, probe-typing.cjs).
 *
 * < … > is only read as brackets where a vector can start: after =, an
 * operator, an opening bracket or a comma, and with a comma inside. y<3 and
 * a<b<c stay inequalities.
 */
export function rewriteTyped(latex: string): string {
  let out = latex.replace(
    new RegExp(
      String.raw`(?:\\operatorname\{vec\}|(?<![A-Za-z\\])vec)\\left\((${NAME})\\right\)`,
      "g"
    ),
    String.raw`\overrightarrow{$1}`
  );
  if (!/\\overrightarrow|\\langle/.test(out)) return out;
  for (let guard = 0; guard < 20; guard++) {
    const m =
      /(^|=|\+|-|\\cdot|\\left\(|\\left\\langle |,)<([^<>]*,[^<>]*)>/.exec(out);
    if (!m) break;
    out =
      out.slice(0, m.index) +
      `${m[1]}\\left\\langle ${m[2]}\\right\\rangle` +
      out.slice(m.index + m[0].length);
  }
  return out;
}

// ---- reading a row --------------------------------------------------------

/** 2 on the graphing calculator, 3 on the 3D calculator. */
export type Dimensions = 2 | 3;

export type VectorRow =
  /** vec(v)=… : a vector, defined and drawn. */
  | { kind: "vector"; name: string; native: string; value: string }
  /** vec(r)(t)=⟨a,b⟩, or ⟨a,b,c⟩ in 3D : a parametric curve in one letter. */
  | {
      kind: "curve";
      name: string;
      native: string;
      parameter: string;
      x: string;
      y: string;
      z?: string;
    }
  /** vec(F)(x,y)=⟨P,Q⟩ : a field. */
  | { kind: "field"; name: string; native: string; x: string; y: string }
  /** Anything else that uses a vector: drawn or shown as Desmos does. */
  | { kind: "expression"; value: string }
  /** Read as a vector row, but not one that can be drawn yet. */
  | { kind: "unsupported"; message: string };

const DEFINITION = new RegExp(String.raw`^\\overrightarrow\{(${NAME})\}=(.+)$`);
const FUNCTION = new RegExp(
  String.raw`^\\overrightarrow\{(${NAME})\}\\left\(([^()]*)\\right\)=(.+)$`
);
const ANGLES = /^\\left\\langle (.*)\\right\\rangle$/;

/** The parts of ⟨…⟩ when that is all `value` is. */
export function components(value: string): string[] | undefined {
  const trimmed = value.trim();
  if (!trimmed.startsWith("\\left\\langle")) return undefined;
  if (groupEnd(trimmed, 0) !== trimmed.length) return undefined;
  const m = ANGLES.exec(trimmed);
  return m ? splitTop(m[1]) : undefined;
}

/** Whether a row is the plugin's: it uses a vector name or ⟨…⟩. */
export function isVectorRow(latex: string): boolean {
  return /\\overrightarrow\{|\\left\\langle/.test(latex);
}

/** Why `n` components cannot be drawn here, if they cannot. */
function countProblem(n: number, dims: Dimensions): string | undefined {
  if (n === 2 || (n === 3 && dims === 3)) return undefined;
  if (n === 3)
    return "Vectors with three components are drawn on the 3D calculator.";
  return dims === 3
    ? "A vector here has two or three components: ⟨x, y, z⟩."
    : "A vector here has two components: ⟨x, y⟩.";
}

export function readRow(
  raw: string,
  dims: Dimensions = 2
): VectorRow | undefined {
  const latex = raw.trim();
  if (!isVectorRow(latex)) return undefined;
  const fn = FUNCTION.exec(latex);
  if (fn) {
    const [, name, argText, rhs] = fn;
    const args = splitTop(argText).filter(Boolean);
    const parts = components(rhs);
    if (!parts)
      return {
        kind: "unsupported",
        message: "A vector function is written with angle brackets: ⟨…, …⟩.",
      };
    const problem = countProblem(parts.length, dims);
    if (problem) return { kind: "unsupported", message: problem };
    if (args.length === 1 && /^[A-Za-z]$|^\\[a-z]+$/.test(args[0]))
      return {
        kind: "curve",
        name,
        native: nativeName(name),
        parameter: args[0],
        x: parts[0],
        y: parts[1],
        ...(parts.length === 3 ? { z: parts[2] } : {}),
      };
    if (args.join() === "x,y" && parts.length === 2)
      return {
        kind: "field",
        name,
        native: nativeName(name),
        x: parts[0],
        y: parts[1],
      };
    return {
      kind: "unsupported",
      message:
        dims === 3 && args.join() === "x,y,z"
          ? "Fields in space come next; this one is not drawn yet."
          : args.length >= 2
            ? "A field here is in x and y, with two components."
            : "A vector function takes one letter, as r(t), or x and y, as F(x, y).",
    };
  }
  const def = DEFINITION.exec(latex);
  if (def) {
    const [, name, rhs] = def;
    const parts = components(rhs);
    const problem = parts && countProblem(parts.length, dims);
    if (problem) return { kind: "unsupported", message: problem };
    return { kind: "vector", name, native: nativeName(name), value: rhs };
  }
  return { kind: "expression", value: latex };
}

// ---- translating ----------------------------------------------------------

export interface TranslateOptions {
  dims?: Dimensions;
  /**
   * What ⟨…⟩ becomes, from its parts. Desmos's own vector from the origin
   * when absent; the symbolic reading wants a plain point.
   */
  literal?: (parts: string[]) => string;
}

/**
 * A vector expression as Desmos reads it: names to their identifiers, ⟨a,b⟩
 * to vector((0,0),(a,b)), and the plugin's functions to their formulas.
 *
 *   proj(a, b)   the projection of a onto b:  (a·b / b·b) b
 *   unit(a)      a over its length
 *   angle(a, b)  the angle between them, in the graph's angle unit
 *   cross(a, b)  a × b, which the 3D calculator has as an operator
 *
 * Desmos's own angle(A, B, C) takes three points and is left alone. In 3D a
 * vector typed with two components lies in the xy-plane.
 */
export function translate(
  latex: string,
  options: TranslateOptions = {}
): string {
  const dims = options.dims ?? 2;
  const literal =
    options.literal ??
    ((parts: string[]) => {
      const origin = dims === 3 ? "0,0,0" : "0,0";
      const padded = dims === 3 && parts.length === 2 ? [...parts, "0"] : parts;
      return String.raw`\operatorname{vector}\left(\left(${origin}\right),\left(${padded.join(",")}\right)\right)`;
    });
  // After a command (\cdot, \times) a space keeps the name its own token.
  let out = latex.replace(
    ARROW,
    (_, name: string, offset: number, whole: string) =>
      (/\\[A-Za-z]+$/.test(whole.slice(0, offset)) ? " " : "") +
      nativeName(name)
  );
  out = replaceGroups(out, "\\left\\langle", "\\right\\rangle", (inside) =>
    literal(splitTop(inside.trim()))
  );
  out = replaceCalls(out, "proj", (args) => {
    if (args.length !== 2) return undefined;
    const [a, b] = args.map(paren);
    return paren(String.raw`\frac{${a}\cdot${b}}{${b}\cdot${b}}${b}`);
  });
  out = replaceCalls(out, "unit", (args) => {
    if (args.length !== 1) return undefined;
    const a = paren(args[0]);
    return paren(String.raw`\frac{${a}}{\left|${a}\right|}`);
  });
  out = replaceCalls(out, "angle", (args) => {
    if (args.length !== 2) return undefined;
    const [a, b] = args.map(paren);
    return String.raw`\arccos\left(\frac{${a}\cdot${b}}{\left|${a}\right|\left|${b}\right|}\right)`;
  });
  out = replaceCalls(out, "cross", (args) => {
    if (args.length !== 2) return undefined;
    const [a, b] = args.map(paren);
    return paren(String.raw`${a}\times${b}`);
  });
  return out;
}

/** One variable renamed, never a letter inside a word or a command. */
export function renameVariable(
  latex: string,
  from: string,
  to: string
): string {
  if (from === to) return latex;
  const escaped = from.replace(/\\/g, "\\\\");
  return latex.replace(
    new RegExp(`(?<![A-Za-z\\\\])${escaped}(?![A-Za-z_])`, "g"),
    () => to
  );
}

/** A parameter renamed to t, as Desmos draws a parametric curve only in t. */
export function inT(latex: string, parameter: string): string {
  return renameVariable(latex, parameter, "t");
}
