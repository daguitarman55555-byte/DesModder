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

/** Whether `latex` holds anything {@link toDesmosNotation} rewrites. */
export function hasNotation(latex: string): boolean {
  return /[⌊⌋⌈⌉]|\\binom/.test(latex);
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

/** `latex` with ⌊…⌋, ⌈…⌉ and \binom{n}{k} as Desmos's own functions. */
export function toDesmosNotation(latex: string): string {
  if (!hasNotation(latex)) return latex;
  let s = binomials(latex);
  for (const [open, close, name] of PAIRS)
    if (s.includes(open) && balanced(s, open, close))
      s = s
        .split(open)
        .join(`\\operatorname{${name}}\\left(`)
        .split(close)
        .join("\\right)");
  return s;
}
