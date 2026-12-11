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

/**
 * A Desmos message with the plugin's identifiers named as the user typed
 * them: 'v_{vec}' is v⃗, v_{vrt} is v⃗'s tail, c_{vrp1} the curve it is on.
 */
export function friendlyMessage(message: string): string {
  return message
    .replace(
      // Desmos writes q_{vec} as q_vec in its messages.
      /([A-Za-z])_\{?vec([A-Za-z]*)([0-9]*)\}?/g,
      (_, first: string, rest: string, sub: string) =>
        `${first}${rest}${sub ? `_${sub}` : ""}⃗`
    )
    .replace(
      /([A-Za-z])_\{?vr[trgs]([A-Za-z]*)([0-9]*)\}?/g,
      (_, first: string, rest: string, sub: string) =>
        `${first}${rest}${sub ? `_${sub}` : ""}⃗ (drawn by Vector Rows)`
    )
    .replace(/[a-z]_\{?vrp[0-9]*\}?/g, "a curve's point");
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

// ---- other ways to write a vector -----------------------------------------

/**
 * How a vector is written: ⟨a, b, c⟩, a one-row matrix [a b c], a
 * one-column matrix, or a sum of the unit vectors a î + b ĵ + c k̂. All are
 * read alike; the form only says how a row shows it.
 */
export type Form = "angles" | "matrix" | "column" | "hats";

const BEGIN = "\\begin{bmatrix}";
const END = "\\end{bmatrix}";
const HAT = /\\hat\{([ijk])\}/;
const BASIS = ["i", "j", "k"];

/**
 * Depth-aware scan: calls `at` for every top-level character index, and
 * stops when it returns true.
 */
function scanTop(s: string, at: (i: number) => unknown) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s.startsWith("\\left", i) || s.startsWith("\\begin", i)) depth++;
    else if (s.startsWith("\\right", i) || s.startsWith("\\end", i)) depth--;
    else if (s[i] === "{") depth++;
    else if (s[i] === "}") depth--;
    else if (depth === 0 && at(i) === true) return;
  }
}

/** The end of the bmatrix starting at `start`, just past its \end{bmatrix}. */
function matrixEnd(s: string, start: number): number {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s.startsWith(BEGIN, i)) depth++;
    else if (s.startsWith(END, i) && --depth === 0) return i + END.length;
  }
  return -1;
}

/**
 * The entries of a matrix's inside when it is a vector: one row [a b c] or
 * one column [a; b; c], with two entries or more. Undefined for anything
 * squarer, which stays Desmos's matrix.
 */
function vectorEntries(inside: string): string[] | undefined {
  const grid: string[][] = [[]];
  let from = 0;
  const cut = (i: number, newRow: boolean, width: number) => {
    grid[grid.length - 1].push(inside.slice(from, i).trim());
    if (newRow) grid.push([]);
    from = i + width;
  };
  scanTop(inside, (i) => {
    // The second backslash of \\ is not the start of another.
    if (i < from) return;
    if (inside.startsWith("\\\\", i)) cut(i, true, 2);
    else if (inside[i] === "&") cut(i, false, 1);
  });
  cut(inside.length, false, 0);
  if (grid.length === 1 && grid[0].length >= 2) return grid[0];
  if (grid.length >= 2 && grid.every((row) => row.length === 1))
    return grid.map((row) => row[0]);
  return undefined;
}

/**
 * `a\hat{i}+b\hat{j}+c\hat{k}` as its components, when that is all it is:
 * every term a coefficient times one unit vector. 2 parts unless k̂ is used
 * or the graph is in space.
 */
function hatComponents(s: string, dims: Dimensions): string[] | undefined {
  if (!HAT.test(s)) return undefined;
  const terms: string[] = [];
  let from = 0;
  scanTop(s, (i) => {
    if ((s[i] === "+" || s[i] === "-") && i > 0) {
      terms.push(s.slice(from, i));
      from = i;
    }
  });
  terms.push(s.slice(from));
  const sums: string[][] = [[], [], []];
  for (const raw of terms) {
    const term = raw.trim();
    const m = /^(.*?)(?:\\cdot)?\s*\\hat\{([ijk])\}$/.exec(term);
    if (!m || HAT.test(m[1])) return undefined;
    let coefficient = m[1].trim();
    if (coefficient === "" || coefficient === "+") coefficient += "1";
    else if (coefficient === "-") coefficient = "-1";
    sums[BASIS.indexOf(m[2])].push(coefficient);
  }
  const join = (cs: string[]) =>
    cs.length === 0
      ? "0"
      : cs
          .map((c, i) =>
            i === 0 ? c.replace(/^\+/, "") : /^[+-]/.test(c) ? c : `+${c}`
          )
          .join("");
  const size = dims === 3 || sums[2].length > 0 ? 3 : 2;
  return sums.slice(0, size).map(join);
}

const angles = (parts: string[]) =>
  String.raw`\left\langle ${parts.join(",")}\right\rangle`;

/**
 * A row with its vectors in the plugin's one notation, ⟨…⟩: one-row
 * matrices and unit-vector sums turned into angle brackets. A whole side
 * that is a sum of unit vectors becomes one ⟨…⟩, so r(t) = cos t î + sin t ĵ
 * is a curve; a unit vector anywhere else becomes its own ⟨…⟩.
 */
export function normalizeForms(latex: string, dims: Dimensions = 2): string {
  let out = latex;
  // One-row matrices, innermost last-first, as replaceGroups does.
  for (let guard = 0; guard < 50; guard++) {
    let start = out.lastIndexOf(BEGIN);
    let replaced = false;
    while (start >= 0) {
      const end = matrixEnd(out, start);
      const entries =
        end > 0 &&
        vectorEntries(out.slice(start + BEGIN.length, end - END.length));
      if (entries) {
        out = out.slice(0, start) + angles(entries) + out.slice(end);
        replaced = true;
        break;
      }
      // lastIndexOf(…, -1) still finds a match at 0: stop there instead.
      start = start === 0 ? -1 : out.lastIndexOf(BEGIN, start - 1);
    }
    if (!replaced) break;
  }
  if (!HAT.test(out)) return out;
  // A whole side of `=` that is a unit-vector sum.
  let eq = -1;
  scanTop(out, (i) => {
    if (out[i] === "=") {
      eq = i;
      return true;
    }
  });
  const lhs = out.slice(0, eq + 1);
  const whole = hatComponents(out.slice(eq + 1), dims);
  if (whole) return lhs + angles(whole);
  const unit = (b: string) => {
    const n = dims === 3 || b === "k" ? 3 : 2;
    return angles(
      Array.from({ length: n }, (_, i) => (BASIS[i] === b ? "1" : "0"))
    );
  };
  return out.replace(new RegExp(HAT.source, "g"), (_, b: string) => unit(b));
}

/** A coefficient needs brackets before î when it is a sum, not a product. */
function coefficient(c: string): string | undefined {
  const t = c.trim();
  if (t === "0") return undefined;
  if (t === "1") return "";
  if (t === "-1") return "-";
  let sum = false;
  scanTop(t, (i) => {
    if ((t[i] === "+" || t[i] === "-") && i > 0) sum = true;
    return sum;
  });
  return sum ? paren(t) : t;
}

/** The form a row was typed in: what it shows until another is chosen. */
export function typedForm(latex: string): Form {
  if (/\\hat\{[ijk]\}/.test(latex)) return "hats";
  const start = latex.indexOf(BEGIN);
  if (start < 0) return "angles";
  const end = matrixEnd(latex, start);
  const inside = latex.slice(start + BEGIN.length, end - END.length);
  return end > 0 && inside.includes("\\\\") ? "column" : "matrix";
}

/** Components written in `form`, as Desmos LaTeX. */
export function formatVector(parts: string[], form: Form = "angles"): string {
  if (form === "matrix")
    return String.raw`\begin{bmatrix}${parts.join("&")}\end{bmatrix}`;
  if (form === "column")
    return String.raw`\begin{bmatrix}${parts.join("\\\\")}\end{bmatrix}`;
  if (form === "angles" || parts.length > 3) return angles(parts);
  const terms = parts
    .map((p, i) => {
      const c = coefficient(p);
      return c === undefined ? undefined : String.raw`${c}\hat{${BASIS[i]}}`;
    })
    .filter((t): t is string => t !== undefined);
  if (terms.length === 0) return String.raw`0\hat{i}`;
  return terms
    .map((t, i) => (i > 0 && !t.startsWith("-") ? `+${t}` : t))
    .join("");
}

/** Components written in `form` as plain text, for the line under a row. */
export function formatText(parts: string[], form: Form = "angles"): string {
  if (form === "matrix") return `[${parts.join("  ")}]`;
  if (form === "column") return `[${parts.join("; ")}]`;
  if (form === "angles" || parts.length > 3) return `⟨${parts.join(", ")}⟩`;
  const units = ["î", "ĵ", "k̂"];
  const terms: string[] = [];
  parts.forEach((p, i) => {
    if (p === "0") return;
    const negative = p.startsWith("−") || p.startsWith("-");
    const size = negative ? p.slice(1) : p;
    const body = `${size === "1" ? "" : size}${units[i]}`;
    if (terms.length === 0) terms.push(negative ? `−${body}` : body);
    else terms.push(negative ? `− ${body}` : `+ ${body}`);
  });
  return terms.length ? terms.join(" ") : "0";
}

// ---- typing ---------------------------------------------------------------

/**
 * What a row becomes as it is typed: vec(v) becomes the arrowed name when
 * its ) is typed, and <…> becomes ⟨…⟩ when its > is typed, so the cursor is
 * already past both (measured key by key in the mock-up, probe-typing.cjs).
 *
 * < … > is only read as brackets where a vector can start: after =, an
 * operator, an opening bracket or a comma, and with a comma inside. y<3 and
 * a<b<c stay inequalities.
 *
 * In the row being typed in, Desmos closes vec( at once, so vec(a) already
 * reads as finished while "arrow" is half typed (Rafael, 2026-12-06): there
 * the name gets its arrow only once something follows the ).
 */
export function rewriteTyped(latex: string, typing = false): string {
  let out = latex.replace(
    new RegExp(
      String.raw`(?:\\operatorname\{vec\}|(?<![A-Za-z\\])vec)\\left\((${NAME})\\right\)` +
        (typing ? "(?=.)" : ""),
      "g"
    ),
    String.raw`\overrightarrow{$1}`
  );
  // hat(i), hat(j), hat(k): the unit vectors, typed the way vec(v) is.
  out = out.replace(
    /(?:\\operatorname\{hat\}|(?<![A-Za-z\\])hat)\\left\(([ijk])\\right\)/g,
    String.raw`\hat{$1}`
  );
  // ⟨…⟩ is read in a row that already has vectors in it, or as a whole
  // row, <1,2>, or a whole right side, u=<1,2>: a vector needs no name.
  if (
    !/\\overrightarrow|\\langle/.test(out) &&
    !/^(?:[^<>=]*=)?<[^<>]*,[^<>]*>$/.test(out.trim())
  )
    return out;
  for (let guard = 0; guard < 20; guard++) {
    const m =
      /(^|=|\+|-|\\cdot|\\left\(|\\left\\langle ?|,)<([^<>]*,[^<>]*)>/.exec(
        out
      );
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
  | {
      kind: "field";
      name: string;
      native: string;
      x: string;
      y: string;
      z?: string;
    }
  /** Anything else that uses a vector: drawn or shown as Desmos does. */
  | { kind: "expression"; value: string }
  /** Read as a vector row, but not one that can be drawn yet. */
  | { kind: "unsupported"; message: string };

const DEFINITION = new RegExp(String.raw`^\\overrightarrow\{(${NAME})\}=(.+)$`);
const FUNCTION = new RegExp(
  String.raw`^\\overrightarrow\{(${NAME})\}\\left\(([^()]*)\\right\)=(.+)$`
);
// Desmos writes no space before a sign: ⟨−x, y⟩ is \left\langle-x,y….
const ANGLES = /^\\left\\langle ?(.*)\\right\\rangle$/;

/** The parts of ⟨…⟩ when that is all `value` is. */
export function components(value: string): string[] | undefined {
  const trimmed = value.trim();
  if (!trimmed.startsWith("\\left\\langle")) return undefined;
  if (groupEnd(trimmed, 0) !== trimmed.length) return undefined;
  const m = ANGLES.exec(trimmed);
  return m ? splitTop(m[1]) : undefined;
}

/**
 * Whether a row is the plugin's: it uses a vector name, ⟨…⟩ or a unit
 * vector. A one-row matrix alone is Desmos's matrix, M = [1 2]; it is read
 * as a vector only in a row that is already a vector row.
 */
export function isVectorRow(latex: string): boolean {
  return /\\overrightarrow\{|\\left\\langle|\\hat\{[ijk]\}/.test(latex);
}

/**
 * Whether `latex` uses one of the letters in `axes` as a variable: not the
 * x in \exp or \operatorname{max}, not x_{1}. Letters side by side, as in
 * xy, are a product in Desmos and count.
 */
function usesAxis(latex: string, axes: string): boolean {
  const bare = latex.replace(/\\operatorname\{[^}]*\}|\\[A-Za-z]+/g, " ");
  return new RegExp(`[${axes}](?!_)`).test(bare);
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
  if (!isVectorRow(raw)) return undefined;
  // The arrow over the call too, a⃗(t) typed as \overrightarrow{a(t)}: the
  // same vector function.
  const latex = normalizeForms(raw.trim(), dims).replace(
    /^\\overrightarrow\{([A-Za-z])\\left\(([^()]*)\\right\)\}=/,
    String.raw`\overrightarrow{$1}\left($2\right)=`
  );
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
    if (dims === 2 && args.join() === "x,y" && parts.length === 2)
      return {
        kind: "field",
        name,
        native: nativeName(name),
        x: parts[0],
        y: parts[1],
      };
    if (dims === 3 && args.join() === "x,y,z" && parts.length === 3)
      return {
        kind: "field",
        name,
        native: nativeName(name),
        x: parts[0],
        y: parts[1],
        z: parts[2],
      };
    return {
      kind: "unsupported",
      message:
        dims === 3
          ? args.length >= 2
            ? "A field in space is in x, y and z, with three components: F(x, y, z) = ⟨P, Q, R⟩."
            : "A vector function takes one letter, as r(t), or x, y and z, as F(x, y, z)."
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
    // r⃗ = ⟨−x, y⟩: x and y inside make it a field, as if r⃗(x, y) had been
    // written; Desmos alone said "Too many variables" (Rafael, 2026-12-07).
    const axes = dims === 3 ? "xyz" : "xy";
    if (parts && parts.length === dims && parts.some((p) => usesAxis(p, axes)))
      return {
        kind: "field",
        name,
        native: nativeName(name),
        x: parts[0],
        y: parts[1],
        ...(dims === 3 ? { z: parts[2] } : {}),
      };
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
  let out = normalizeForms(latex, dims).replace(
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
