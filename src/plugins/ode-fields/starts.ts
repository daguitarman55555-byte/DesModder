/**
 * Starting points typed in the ODE's own row, after the equation:
 * `y' = x + y {1, 0}` starts a curve at (1, 0), as Rafael chose on
 * 2026-12-04 over a separate `y(1) = 0` row (which still works).
 *
 * Desmos stores a typed brace as `\left\{1,0\right\}`, which is also how a
 * restriction such as `{x > 0}` is written. A brace group is a start only if
 * none of its entries compares anything. Several starts are several groups,
 * `{1,0}{2,1}`, or points in one group, `{(1,0),(2,1)}`.
 */

export interface Split {
  /** The row without its trailing starting points. */
  latex: string;
  /** Each start's entries, as typed, in order. */
  starts: string[][];
}

const OPEN = "\\left\\{";
const CLOSE = "\\right\\}";
// `\le`, but not the `\le` that begins `\left`.
const COMPARES = /[<>=]|\\(?:leq?|geq?|neq?)(?![a-zA-Z])/;

/** Top-level comma-separated parts of a LaTeX fragment. */
export function topLevelParts(latex: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < latex.length; i++) {
    if (latex.startsWith("\\left", i)) {
      depth++;
      i += 5;
      if (latex[i] === "\\") i++;
      continue;
    }
    if (latex.startsWith("\\right", i)) {
      depth--;
      i += 6;
      if (latex[i] === "\\") i++;
      continue;
    }
    const c = latex[i];
    if (c === "\\") {
      // An escaped brace, or a command name: neither changes the depth.
      i++;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === "," && depth === 0) {
      parts.push(latex.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(latex.slice(from));
  return parts.map((p) => p.trim());
}

/** Where the `\left\{` matching a final `\right\}` begins, or -1. */
function matchingOpen(latex: string): number {
  let depth = 0;
  for (let i = latex.length - CLOSE.length; i >= 0; i--) {
    if (latex.startsWith(CLOSE, i)) depth++;
    else if (latex.startsWith(OPEN, i)) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const POINT = /^\\left\((.*)\\right\)$/;

/** A fragment with every `\left…\right` group's inside removed. */
function outer(latex: string): string {
  let out = "";
  let depth = 0;
  for (let i = 0; i < latex.length; i++) {
    if (latex.startsWith("\\left", i) && !/[a-z]/.test(latex[i + 5] ?? "")) {
      depth++;
      i += 5;
      continue;
    }
    if (latex.startsWith("\\right", i)) {
      depth--;
      i += 6;
      continue;
    }
    if (!depth) out += latex[i];
  }
  return out;
}

export function splitStarts(source: string): Split {
  let latex = source.trimEnd();
  const starts: string[][] = [];
  while (latex.endsWith(CLOSE)) {
    const open = matchingOpen(latex);
    if (open <= 0) break;
    const inside = latex.slice(open + OPEN.length, -CLOSE.length);
    const parts = topLevelParts(inside);
    // Only a top-level comparison makes a restriction: a piecewise value
    // inside, as in {{x<0:1,0}}, is still a value.
    if (!parts.length || parts.some((p) => !p || COMPARES.test(outer(p))))
      break;
    const points = parts.map((p) => {
      const m = POINT.exec(p);
      return m ? topLevelParts(m[1]) : undefined;
    });
    const group = points.every((p) => p && p.length > 1)
      ? (points as string[][])
      : [parts];
    starts.unshift(...group);
    latex = latex.slice(0, open).trimEnd();
  }
  return { latex, starts };
}
