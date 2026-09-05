/**
 * Derivative notation people actually write, kept on screen and understood.
 *
 * Desmos accepts exactly two spellings of a derivative, `\frac{d}{dx}f(x)` and
 * `f'(x)`, so the notation a multivariable calculus course is written in cannot
 * be typed into it. Two facts, both established against a real Desmos, decide
 * how that is fixed:
 *
 *  - `\partial` and `\nabla` render as **nothing at all** — Desmos's MathQuill
 *    build has no such symbol. The literal Unicode characters `∂` and `∇` do
 *    render, correctly and at the right size.
 *  - Neither character parses. Desmos calls both an unrecognized symbol.
 *
 * So a row can show the notation or evaluate, never both — unless the notation
 * is only ever *drawn*. `par` becomes an ordinary `d`, making `par/par x` into
 * `\frac{d}{dx}`, which is Desmos's own derivative operator and evaluates like
 * any other; the `d` glyphs are then painted as `∂` by a stylesheet, so the
 * text and the model never disagree. `grad` has no such operator underneath and
 * stays notation-only, as the character `∇`.
 *
 * Either way the plugin reads the row, works out the derivative symbolically,
 * and reports it separately. The Desmos error a recognized row raises — an
 * unparseable `∇`, or a partial that is not a graphable equation on its own —
 * is suppressed for exactly the rows recognized here.
 *
 * ## Why `par` and not `del`
 *
 * The trigger words go into MathQuill's `autoOperatorNames`, which converts on
 * the shortest match: a `del` trigger fires the moment those three letters are
 * typed, so `delta` becomes `\operatorname{del}ta` and the Greek letter can no
 * longer be typed at all. `par` shadows nothing Desmos or DesModder reserves.
 */

/** Injected into `autoOperatorNames`, so typing them makes one token. */
export const NOTATION_TRIGGERS = ["par", "grad"] as const;

export const PARTIAL = "∂";
export const NABLA = "∇";

/**
 * A single-letter name with an optional subscript, which is what Desmos allows
 * as an identifier. `\ ` is MathQuill's escaped space, which turns up after an
 * operator name.
 */
const NAME = String.raw`([a-zA-Z](?:_\{[a-zA-Z0-9]+\})?)`;
const SPACE = String.raw`(?:\\ |\s)*`;

/**
 * A typed trigger, and what it stands for.
 *
 * `par` becomes an ordinary `d`, so `par/par x` is literally `\frac{d}{dx}` —
 * Desmos's real derivative operator, which evaluates, graphs, and composes. It
 * is only *drawn* as `∂`; see `partialGlyphSpans`.
 */
const TRIGGER_TOKEN = /\\operatorname\{(par|grad)\}(?:\\ )?/g;
const GLYPH_FOR: Record<string, string> = { par: "d", grad: NABLA };

/** One trigger token, and the glyph written over it. */
interface Edit {
  at: number;
  removed: number;
  added: number;
}

/** The result of swapping every trigger in a row for what it stands for. */
export interface Substitution {
  latex: string;
  /**
   * Where a cursor at `index` in the original latex belongs afterwards.
   *
   * The substitution is applied to a field the user may be typing in, and
   * MathQuill puts the cursor at the end of whatever latex it is handed. Left
   * alone that throws the user out of the fraction denominator they were half
   * way through filling, so the position is carried across by hand.
   */
  mapIndex: (index: number) => number;
}

/**
 * Turns the typed trigger tokens into the characters they stand for.
 *
 * MathQuill can only produce `\operatorname{par}` from a typed word — its
 * operator-name list cannot emit a character — so the glyph substitution
 * happens here instead. Returns undefined when there was nothing to change.
 */
export function substitute(latex: string): Substitution | undefined {
  const edits: Edit[] = [];
  let next = "";
  let read = 0;
  TRIGGER_TOKEN.lastIndex = 0;
  for (
    let match = TRIGGER_TOKEN.exec(latex);
    match !== null;
    match = TRIGGER_TOKEN.exec(latex)
  ) {
    const glyph = GLYPH_FOR[match[1]];
    next += latex.slice(read, match.index) + glyph;
    edits.push({
      at: match.index,
      removed: match[0].length,
      added: glyph.length,
    });
    read = match.index + match[0].length;
  }
  if (edits.length === 0) return undefined;
  next += latex.slice(read);
  return { latex: next, mapIndex: (index) => mapIndex(edits, index) };
}

/** The substituted latex alone, for callers with no cursor to carry. */
export function substituteGlyphs(latex: string): string | undefined {
  return substitute(latex)?.latex;
}

function mapIndex(edits: readonly Edit[], index: number) {
  let delta = 0;
  for (const edit of edits) {
    // Edits are in ascending order, so the first one starting at or after the
    // cursor means nothing further can move it.
    if (edit.at >= index) break;
    if (edit.at + edit.removed <= index) {
      delta += edit.added - edit.removed;
      continue;
    }
    // The cursor was inside the token that has just been replaced, so it has
    // no exact destination. The end of the glyph is where the user was headed.
    return edit.at + delta + edit.added;
  }
  return index + delta;
}

/** `d/dx <body>` — the real operator, which is drawn as `∂/∂x`. */
const REAL_PARTIAL_OPERATOR = new RegExp(
  String.raw`^${SPACE}\\frac\{${SPACE}d${SPACE}\}\{${SPACE}d${NAME}${SPACE}\}(.+)$`
);

/** What a recognized row is asking for. */
export type DerivativeRow =
  | {
      kind: "partial";
      /** The variable being differentiated with respect to. */
      variable: string;
      /** The expression being differentiated, as LaTeX. */
      body: string;
    }
  | { kind: "gradient"; body: string };

/** Looks up the parameter names of a user-defined function, e.g. f -> [x, y]. */
export type ArgumentLookup = (name: string) => readonly string[] | undefined;

/** `∂/∂x <body>`, the operator form. */
const PARTIAL_OPERATOR = new RegExp(
  String.raw`^${SPACE}\\frac\{${SPACE}${PARTIAL}${SPACE}\}\{${SPACE}${PARTIAL}${SPACE}${NAME}${SPACE}\}(.+)$`
);

/** `∂f/∂x` and `df/dx`, the Leibniz forms, which name a function instead. */
const LEIBNIZ = new RegExp(
  String.raw`^${SPACE}\\frac\{${SPACE}(?:${PARTIAL}|d)${NAME}${SPACE}\}\{${SPACE}(?:${PARTIAL}|d)${NAME}${SPACE}\}${SPACE}$`
);

/** `∇f(x,y)` or `∇` applied to an expression. */
const GRADIENT = new RegExp(String.raw`^${SPACE}${NABLA}${SPACE}(.+)$`);

/**
 * Reads a row as derivative notation, or returns undefined if it is not.
 *
 * A Leibniz form names a function but not its arguments, so it needs
 * `lookupArguments` to find what `f` was defined with. An undefined function is
 * not recognized at all: calling it with guessed arguments would silently
 * answer a different question than the one asked.
 */
export function recognizeRow(
  latex: string,
  lookupArguments: ArgumentLookup
): DerivativeRow | undefined {
  const real = REAL_PARTIAL_OPERATOR.exec(latex);
  if (real !== null) {
    return { kind: "partial", variable: real[1], body: real[2] };
  }

  // The `∂` spelling is still read, so a row written before this became a real
  // operator, or pasted from elsewhere, is still understood.
  const operator = PARTIAL_OPERATOR.exec(latex);
  if (operator !== null) {
    return { kind: "partial", variable: operator[1], body: operator[2] };
  }

  const leibniz = LEIBNIZ.exec(latex);
  if (leibniz !== null) {
    const [, functionName, variable] = leibniz;
    const args = lookupArguments(functionName);
    if (args !== undefined && args.length > 0) {
      return {
        kind: "partial",
        variable,
        body: `${functionName}\\left(${args.join(",")}\\right)`,
      };
    }
    return undefined;
  }

  const gradient = GRADIENT.exec(latex);
  if (gradient !== null) return { kind: "gradient", body: gradient[1] };

  return undefined;
}

/** Whether a row carries notation Desmos cannot evaluate but this can read. */
export function hasNotationGlyph(latex: string) {
  return latex.includes(PARTIAL) || latex.includes(NABLA);
}

/**
 * A cheap test for whether a row is worth reading properly.
 *
 * `recognizeRow` has to look up function definitions, which means parsing the
 * whole expression list, and this runs after every keystroke in every row. The
 * `d` Leibniz form carries no special character, so the glyph test alone would
 * miss `df/dx` — but a leading `\frac{d` is enough to rule out almost
 * everything else.
 */
export function mightBeDerivativeNotation(latex: string) {
  return hasNotationGlyph(latex) || /^\s*\\frac\{\s*d/.test(latex);
}

/** The class that makes a `d` glyph draw as `∂`. */
export const PARTIAL_GLYPH_CLASS = "dsm-vector-tools-partial-d";

/**
 * The class that marks a row as notation this plugin has taken responsibility
 * for, which is what removes its error triangle.
 *
 * The triangle has to go for every recognized row, in every state, including
 * the moment between the keystroke and the evaluation that raises the error.
 * `hide-errors` cannot do that: its flag is bookkeeping in the graph's
 * metadata, applied a render later, and even then it only fades the triangle to
 * half opacity rather than removing it. A class on the row and a stylesheet
 * rule take it away outright, with no state in which it can appear.
 */
export const NOTATION_ROW_CLASS = "dsm-vector-tools-notation-row";

/**
 * The `d` glyphs of a `d/dx` fraction inside a rendered row, so they can be
 * drawn as `∂`.
 *
 * The row's LaTeX stays `\frac{d}{dx}`, which is what makes it a real Desmos
 * operator; only the paint changes. CSS cannot do this alone because it cannot
 * match on text content, and rewriting the text would leave MathQuill and the
 * model disagreeing — so the elements are found here and the drawing is left to
 * a stylesheet.
 */
export function partialGlyphSpans(root: Element): Element[] {
  const found: Element[] = [];
  for (const fraction of root.querySelectorAll(".dcg-mq-fraction")) {
    const numerator = fraction.querySelector(".dcg-mq-numerator");
    const denominator = fraction.querySelector(".dcg-mq-denominator");
    if (numerator === null || denominator === null) continue;
    // Exactly `d` over `d<something>` is the derivative shape. Anything else is
    // an ordinary fraction that must keep its own letters.
    if (numerator.textContent?.trim() !== "d") continue;
    if (!/^d\S/.test(denominator.textContent?.trim() ?? "")) continue;
    const numeratorGlyph = numerator.querySelector("var");
    const denominatorGlyph = denominator.querySelector("var");
    if (numeratorGlyph !== null) found.push(numeratorGlyph);
    if (denominatorGlyph?.textContent === "d") found.push(denominatorGlyph);
  }
  return found;
}
