/**
 * Emitting a tree as the LaTeX a person would have written.
 *
 * The Aug emitter is correct and literal, which is the right default for a
 * round trip and the wrong one for an answer somebody reads. Three differences
 * matter enough to fix, and all are applied only to trees the symbolic layer
 * built — never to anything the user typed.
 *
 * `\cdot` before a name is dropped, so a solution reads `2y` rather than
 * `2\cdot y`. That is safe because juxtaposition means multiplication and nothing
 * else before a letter or a command. The dot stays before a digit, where
 * `2\cdot 3` must not become `23`.
 *
 * Absolute value is written with bars. Aug has no node for `|x|`, so it leaves
 * the emitter as `\operatorname{abs}\left(x\right)` — which Desmos does parse,
 * and which nobody writing `∫dx/x = ln|x| + C` would recognise as the answer to
 * their question. Every logarithm this plugin produces has one inside it.
 *
 * And the parentheses a function call puts around an argument that is already
 * delimited are removed, so that comes out as `\ln|x|` rather than `\ln(|x|)`.
 *
 * Every one of these walks `\left`/`\right` pairs rather than matching a
 * regular expression. The naive version breaks the moment an argument contains
 * a bracket of its own — `abs(f(x))` would close at f's bracket and leave the
 * rest of the expression outside the bars, producing something that still
 * parses and quietly means something else.
 */
import { Aug, latexTreeToString, type Config } from "../../text-mode-core";

type Node = Aug.Latex.AnyChild;

const LEFT = "\\left";
const RIGHT = "\\right";

/**
 * The index of the `\right` matching a `\left` whose delimiter ends at `from`,
 * or -1 if the string is unbalanced.
 */
function matchingRight(latex: string, from: number): number {
  let depth = 1;
  let cursor = from;
  while (cursor < latex.length) {
    if (latex.startsWith(LEFT, cursor)) {
      depth += 1;
      cursor += LEFT.length;
    } else if (latex.startsWith(RIGHT, cursor)) {
      depth -= 1;
      if (depth === 0) return cursor;
      cursor += RIGHT.length;
    } else {
      cursor += 1;
    }
  }
  return -1;
}

const ABS_OPEN = `\\operatorname{abs}${LEFT}(`;

/** Rewrites `\operatorname{abs}\left(…\right)` as `\left|…\right|`. */
export function absToBars(latex: string): string {
  let result = latex;
  let index = result.indexOf(ABS_OPEN);
  while (index >= 0) {
    const start = index + ABS_OPEN.length;
    const close = matchingRight(result, start);
    // An unbalanced string is left exactly as it is: a half-applied conversion
    // is worse than the verbose form it was meant to replace.
    if (close < 0) return result;
    const inner = result.slice(start, close);
    result =
      result.slice(0, index) +
      `${LEFT}|${inner}${RIGHT}|` +
      result.slice(close + RIGHT.length + 1);
    index = result.indexOf(ABS_OPEN, index);
  }
  return result;
}

/**
 * Drops `\left(…\right)` whose entire content is one already-delimited group,
 * which is what a function call puts around an absolute value.
 */
export function dropRedundantParens(latex: string): string {
  let result = latex;
  let index = result.indexOf(`${LEFT}(${LEFT}|`);
  while (index >= 0) {
    const innerStart = index + LEFT.length + 1;
    const outerClose = matchingRight(result, innerStart);
    const innerClose = matchingRight(result, innerStart + LEFT.length + 1);
    // Only when the inner group is the whole of the outer one. `(|a|+1)` has
    // its parens for a reason and must keep them.
    if (
      outerClose < 0 ||
      innerClose < 0 ||
      innerClose + RIGHT.length + 1 !== outerClose
    ) {
      index = result.indexOf(`${LEFT}(${LEFT}|`, index + 1);
      continue;
    }
    result =
      result.slice(0, index) +
      result.slice(innerStart, outerClose) +
      result.slice(outerClose + RIGHT.length + 1);
    index = result.indexOf(`${LEFT}(${LEFT}|`);
  }
  return result;
}

/**
 * `\ln\left|u\right|` as `\ln\left(\left|u\right|\right)`, which Desmos
 * accepts: it refuses a log whose argument is in bars alone ("Use
 * parentheses around the argument of 'ln'"). For LaTeX that Desmos will
 * evaluate or draw; the barred form stays the one to read.
 */
export function logBarsForDesmos(latex: string): string {
  let out = latex;
  // Every named function, not only ln: arcsec|x| is refused the same way.
  const names = ["ln", "log", ...BARE_FUNCTIONS].join("|");
  const open = new RegExp(
    String.raw`\\(?:${names}|operatorname\{(?:${names})\})(?=\\left\|)`,
    "g"
  );
  let match: RegExpExecArray | null;
  while ((match = open.exec(out))) {
    const start = match.index + match[0].length;
    const close = matchingRight(out, start + LEFT.length + 1);
    if (close < 0) break;
    const end = close + RIGHT.length + 1;
    out = `${out.slice(0, start)}${LEFT}(${out.slice(start, end)}${RIGHT})${out.slice(end)}`;
    open.lastIndex = end;
  }
  return out;
}

const BARE_FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "sinh",
  "cosh",
  "tanh",
  "sech",
  "csch",
  "coth",
  "arcsin",
  "arccos",
  "arctan",
  "arcsec",
  "arccsc",
  "arccot",
  "ln",
  "log",
  "exp",
]);
/** Commands that are a factor on their own: \pi, \theta, …. */
const NOT_A_FACTOR = new Set(["left", "right", "cdot", "times", "div", "frac"]);

/**
 * `\cos x` as `\cos\left(x\right)`: a function's argument typed without
 * brackets, bracketed the way live Desmos reads it. The argument is the
 * whole product that follows (`\sin 2x` is sin(2x), `y\ln y` is y·ln(y)), and
 * ends at +, −, =, a comma, a closing bracket or another function
 * (bareArgumentEnd in field-rendering, measured 2026-10-03). Text-mode-core's
 * parser reads `\cos x` as one name, `cosx`. Anything it cannot place is
 * left as typed.
 */
export function bracketBareArguments(latex: string): string {
  let out = "";
  let i = 0;
  const skipSpaces = (at: number) => {
    let j = at;
    while (latex[j] === " ") j++;
    return j;
  };
  /** The index after a balanced {…} starting at `at`, or -1. */
  const braced = (at: number) => {
    if (latex[at] !== "{") return -1;
    let depth = 0;
    for (let j = at; j < latex.length; j++) {
      if (latex[j] === "{") depth++;
      else if (latex[j] === "}" && --depth === 0) return j + 1;
    }
    return -1;
  };
  /** After `^{…}` or `^c` at `at`, else `at`. */
  const exponent = (at: number) => {
    if (latex[at] !== "^") return at;
    if (latex[at + 1] === "{") return braced(at + 1);
    return /[A-Za-z0-9]/.test(latex[at + 1] ?? "") ? at + 2 : -1;
  };
  /** One factor at `at`: its end and whether it was a letter, or undefined. */
  const factor = (
    at: number,
    afterLetter: boolean
  ): { end: number; letter: boolean } | undefined => {
    const rest = latex.slice(at);
    const num = /^\d*\.?\d+/.exec(rest);
    if (num) return { end: at + num[0].length, letter: false };
    const letter = /^[A-Za-z](?:_\{[A-Za-z0-9]+\}|_[A-Za-z0-9])?/.exec(rest);
    if (letter) return { end: at + letter[0].length, letter: true };
    if (rest.startsWith("\\frac")) {
      const a = braced(at + 5);
      const b = a < 0 ? -1 : braced(a);
      return b < 0 ? undefined : { end: b, letter: false };
    }
    if (rest.startsWith("\\left(")) {
      if (afterLetter) return undefined;
      const close = matchingRight(latex, at + LEFT.length + 1);
      return close < 0
        ? undefined
        : { end: close + RIGHT.length + 1, letter: false };
    }
    const command = /^\\([A-Za-z]+)/.exec(rest);
    if (
      command &&
      !BARE_FUNCTIONS.has(command[1]) &&
      !NOT_A_FACTOR.has(command[1]) &&
      command[1] !== "operatorname" &&
      command[1] !== "sqrt"
    )
      return { end: at + command[0].length, letter: true };
    return undefined;
  };
  while (i < latex.length) {
    const head = /^\\(?:operatorname\{([A-Za-z]+)\}|([A-Za-z]+))/.exec(
      latex.slice(i)
    );
    const name = head && (head[1] ?? head[2]);
    if (!head || !name || !BARE_FUNCTIONS.has(name)) {
      out += head ? head[0] : latex[i];
      i += head ? head[0].length : 1;
      continue;
    }
    let j = i + head[0].length;
    // \sin^{2}x: the power belongs to the function.
    const powered = exponent(j);
    if (powered < 0) {
      out += head[0];
      i = j;
      continue;
    }
    j = powered;
    const argStart = skipSpaces(j);
    if (
      latex.startsWith("\\left(", argStart) ||
      latex[argStart] === "_" ||
      argStart >= latex.length
    ) {
      out += latex.slice(i, j);
      i = j;
      continue;
    }
    // The product that follows.
    let k = argStart;
    let afterLetter = false;
    // The end of the last whole factor: a dangling \cdot is not taken.
    let argEnd = -1;
    for (;;) {
      const f = factor(k, afterLetter);
      if (!f) break;
      const end = exponent(f.end);
      if (end < 0) break;
      argEnd = end;
      afterLetter = f.letter && end === f.end;
      k = skipSpaces(end);
      if (
        latex.startsWith("\\cdot", k) &&
        !/[A-Za-z]/.test(latex[k + 5] ?? "")
      ) {
        k = skipSpaces(k + 5);
        afterLetter = false;
      } else if (latex[k] === "/") {
        k = skipSpaces(k + 1);
        afterLetter = false;
      }
    }
    if (argEnd < 0) {
      out += latex.slice(i, j);
      i = j;
      continue;
    }
    const arg = latex.slice(argStart, argEnd);
    out += `${latex.slice(i, j)}${LEFT}(${bracketBareArguments(arg)}${RIGHT})`;
    i = argEnd;
  }
  return out;
}

/** A tree as readable Desmos LaTeX. */
export function toLatex(cfg: Config, node: Node): string {
  return dropRedundantParens(
    absToBars(
      latexTreeToString(cfg, bracketFractionPowers(node))
        // After a command the dot becomes a space: dropped, \pi\cdot e
        // would be \pie, one unknown command, not π times e.
        .replace(/(\\[A-Za-z]+)\\cdot (?=[A-Za-z])/g, "$1 ")
        .replace(/\\cdot (?=[A-Za-z\\])/g, "")
    )
  );
}

/**
 * A fraction raised to a power, in brackets: `(y/x)²` rather than
 * `\frac{y}{x}^{2}`. Desmos reads both the same way, but the second puts the
 * exponent against the denominator for anyone reading it, and
 * `-\frac{1}{x}^{2}` looks like −1/x² when it means −(1/x)².
 */
function bracketFractionPowers(node: Node): Node {
  switch (node.type) {
    case "BinaryOperator": {
      const left = bracketFractionPowers(node.left);
      const right = bracketFractionPowers(node.right);
      // A function raised to a power likewise: `(\ln x)^{2}`. Desmos reads
      // `\ln\left(x\right)^{2}` as that, but on screen it is ln(x)², which
      // reads as ln(x²), and ∫ln(x)/x dx = (ln x)²/2 looked wrong for it. A
      // root's or a modulus's own bracket already says where the power goes.
      const calledPower =
        left.type === "FunctionCall" &&
        left.callee.symbol !== "sqrt" &&
        left.callee.symbol !== "abs";
      if (
        node.name === "Exponent" &&
        ((left.type === "BinaryOperator" && left.name === "Divide") ||
          calledPower)
      )
        return {
          ...node,
          left: { type: "Seq", parenWrapped: true, args: [left] },
          right,
        };
      return { ...node, left, right };
    }
    case "Negative":
      return { ...node, arg: bracketFractionPowers(node.arg) };
    case "FunctionCall":
      return { ...node, args: node.args.map(bracketFractionPowers) };
    default:
      return node;
  }
}
