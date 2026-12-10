/**
 * Symbols in a row that Desmos draws but cannot read, written back as the
 * functions Desmos knows before its evaluator sees them.
 *
 * Desmos's MathQuill draws ⌊x⌋ and ⌈x⌉ as characters, but `\lfloor` blanks
 * the row, and the characters themselves are "Sorry, I don't understand the
 * '⌊' symbol" (both measured 2026-12-05). `\binom{n}{k}` draws as a binomial
 * and evaluates to nothing. So the row keeps the symbol, which is what the
 * reader sees and what is saved, and the evaluator is handed floor(x),
 * ceil(x) and nCr(n, k).
 *
 * A pair that does not balance is left as it is: Desmos then says what it
 * does not understand, which is the truth while it is being typed.
 */

const PAIRS: readonly [string, string, string][] = [
  ["⌊", "⌋", "floor"],
  ["⌈", "⌉", "ceil"],
];

/** A matrix's name followed by ^T: its transpose (Rafael, 2026-12-06). */
const TRANSPOSE = /([A-Z](?:_\{[A-Za-z0-9]+\})?)\^\{T\}/g;

/**
 * Whether `latex` holds anything {@link toDesmosNotation} rewrites.
 * `matrices` names the graph's matrices, whose ^T is a transpose and not a
 * power of some T.
 */
export function hasNotation(
  latex: string,
  matrices: ReadonlySet<string> = new Set()
): boolean {
  if (/[⌊⌋⌈⌉]|\\binom|\\[Gg]amma\\left\(/.test(latex)) return true;
  return [...latex.matchAll(TRANSPOSE)].some((m) => matrices.has(m[1]));
}

/** The matrix rows' names, A = [ … ], in `latexList`: none if T is defined. */
export function matrixNames(latexList: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const raw of latexList) {
    const latex = raw.trim();
    if (/^T(?:\\left\(.*\\right\))?=/.test(latex)) return new Set();
    const m = /^([A-Z](?:_\{[A-Za-z0-9]+\})?)=\\begin\{bmatrix\}/.exec(latex);
    if (m) out.add(m[1]);
  }
  return out;
}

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

function binomials(latex: string): string {
  let out = "";
  let i = 0;
  for (;;) {
    const at = latex.indexOf("\\binom", i);
    if (at < 0) return out + latex.slice(i);
    const topEnd = groupEnd(latex, at + 6);
    const bottomEnd = topEnd < 0 ? -1 : groupEnd(latex, topEnd);
    if (bottomEnd < 0) return out + latex.slice(i);
    const top = binomials(latex.slice(at + 7, topEnd - 1));
    const bottom = binomials(latex.slice(topEnd + 1, bottomEnd - 1));
    out += `${latex.slice(i, at)}\\operatorname{nCr}\\left(${top},${bottom}\\right)`;
    i = bottomEnd;
  }
}

/** Every pair whose opening and closing marks balance, nested or not. */
function balanced(latex: string, open: string, close: string): boolean {
  let depth = 0;
  for (const c of latex) {
    if (c === open) depth++;
    else if (c === close && --depth < 0) return false;
  }
  return depth === 0;
}

const INCOMPLETE = /\\(Gamma|gamma)\\left\(/g;

/**
 * Γ(a, x) and γ(a, x), the incomplete gamma functions as the textbook
 * writes them, as the hidden Γ_inc and γ_inc (special.ts): only a call with
 * two arguments at its top level, so Γ(z) stays the gamma function and γ
 * alone Euler's constant.
 */
function incompleteGammas(latex: string): string {
  return latex.replace(INCOMPLETE, (match, name: string, at: number) => {
    let depth = 0;
    let commas = 0;
    for (let i = at + match.length; i < latex.length; i++) {
      if (latex.startsWith("\\left", i)) {
        depth++;
        i += 4;
      } else if (latex.startsWith("\\right", i)) {
        if (depth === 0) break;
        depth--;
        i += 5;
      } else if (latex[i] === "{") depth++;
      else if (latex[i] === "}") depth--;
      else if (latex[i] === "," && depth === 0) commas++;
    }
    return commas === 1 ? `\\${name}_{inc}\\left(` : match;
  });
}

/** `latex` with ⌊…⌋, ⌈…⌉ and \binom{n}{k} as Desmos's own functions. */
export function toDesmosNotation(
  latex: string,
  matrices: ReadonlySet<string> = new Set()
): string {
  if (!hasNotation(latex, matrices)) return latex;
  let s = incompleteGammas(binomials(latex)).replace(
    TRANSPOSE,
    (m, name: string) =>
      matrices.has(name)
        ? String.raw`\operatorname{transpose}\left(${name}\right)`
        : m
  );
  for (const [open, close, name] of PAIRS)
    if (s.includes(open) && balanced(s, open, close))
      s = s
        .split(open)
        .join(`\\operatorname{${name}}\\left(`)
        .split(close)
        .join("\\right)");
  return s;
}
