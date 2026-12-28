/**
 * Variable subscripts, and ΔT as one name, in Desmos's rows.
 *
 * Desmos refuses a subscript that is not letters and digits ("Subscripts may
 * only contain letters and digits"), and reads J_n as one name, not J of
 * order n (measured live, 2026-12-10). Each row is translated before the
 * evaluator reads it; the row itself, and what is saved, keep what was
 * typed:
 *
 * - a sequence: a row a_n = 1/n! or a_n = a_{n−1} + a_{n−2}, with rows such
 *   as a_0 = 1 for its first terms (at any index), is the function a(n), its
 *   given terms first; a_k, a_{n+1}, a_5 anywhere else are a(k), a(n+1), a(5);
 * - a list: c = [1, 2, 3] gives c_3 = c[3], Desmos's own indexing;
 * - a family: J_n(x) is BesselJ(n, x), and P_n, P_n^m, P_n^{(a,b)}, Q_n, T_n,
 *   U_n, He_n, D_n, Y_n, I_n, K_n, j_n, y_n, i_n, k_n, Li_s, Ti_s, χ_s, W_k,
 *   θ_n, F_n, ψ^{(n)}, ζ(s, a) and (x)_n likewise (subscriptFamilies.ts);
 * - ΔT, Δσ: one name, Δ_T and Δ_{sigma} to Desmos; when nothing defines it
 *   and T_f and T_i (or T_2 and T_1) are defined, it is T_f − T_i.
 *
 * A name the graph defines itself always wins: with a row T_1 = 300, T_1 is
 * that, never the Chebyshev T of order 1.
 */
import {
  familyNumber,
  familyPolynomial,
  polynomialLatex,
  rationalLatex,
  rationalOf,
} from "./familyPolynomials";

/** Switched in the Vector Rows settings. */
let subscriptsOn = true;
let deltaOn = true;
export function setVariableSubscripts(on: boolean) {
  subscriptsOn = on;
}
export function setDeltaNames(on: boolean) {
  deltaOn = on;
}
export const variableSubscriptsOn = () => subscriptsOn;

/** What the rows define, read from all of them. */
export interface SubscriptContext {
  /** Every name a row defines: `a`, `a_{0}`, `\Delta_{T}`, `f`. */
  names: Set<string>;
  /** Sequences by name, with their index letter and given terms. */
  sequences: Map<string, { index: string; given: number[] }>;
  lists: Set<string>;
}

const EMPTY: SubscriptContext = {
  names: new Set(),
  sequences: new Map(),
  lists: new Set(),
};
let current: SubscriptContext = EMPTY;
/** The context the evaluator's rows last gave; the calculus rows read it. */
export const currentContext = () => current;
export function setContext(context: SubscriptContext) {
  current = context;
}

const GREEK = new Set(
  (
    "alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi " +
    "pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega " +
    "Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega"
  ).split(" ")
);

/** Names special.ts defines with a subscript of their own. */
const SPECIAL_SUBSCRIPTED = new Set([
  "\\operatorname{Li}_{2}",
  "\\operatorname{Li}_{3}",
  "\\operatorname{Li}_{4}",
  "\\operatorname{Ti}_{2}",
  "W_{0}",
  "E_{ML}",
]);

/** Family letter → the function Desmos is handed, for a call f_n(x). */
const FAMILIES: Record<string, string> = {
  J: "BesselJ",
  Y: "BesselY",
  I: "BesselI",
  K: "BesselK",
  j: "SphJ",
  y: "SphY",
  i: "SphI",
  k: "SphK",
  Q: "LegendreQ",
  T: "ChebyshevT",
  U: "ChebyshevU",
  He: "HermiteHe",
  // As the catalogue and the printer write it, upright (2026-12-14 audit).
  "\\operatorname{He}": "HermiteHe",
  D: "ParabolicD",
  W: "LambertW",
  "\\operatorname{Li}": "PolyLog",
  "\\operatorname{Ti}": "InvTanInt",
  "\\chi": "LegendreChi",
  "\\theta": "JacobiTheta",
  Struve: "StruveH",
  StruveL: "StruveL",
};

/**
 * Number sequences written bare, by the letter's shape (Rafael, 2026-12-14):
 * with a call the letter is the function, bare it is the sequence, as F_n
 * already was.
 */
const BARE: Record<string, string> = {
  F: "Fib",
  H: "Harmonic",
  L: "Lucas",
  E: "EulerNum",
  C: "Catalan",
  B: "BernoulliNum",
};

/**
 * Full names that can be typed for every family (Rafael, 2026-12-14): each
 * reads as its letter, and the row draws it short, in its own notation.
 * `kind` says which shape the name stands for.
 */
export const NAMED: Record<
  string,
  { letter: string; kind: "call" | "bare" | "both"; short: string }
> = {
  BesselJ: { letter: "J", kind: "call", short: "J" },
  BesselY: { letter: "Y", kind: "call", short: "Y" },
  BesselI: { letter: "I", kind: "call", short: "I" },
  BesselK: { letter: "K", kind: "call", short: "K" },
  Legendre: { letter: "P", kind: "call", short: "P" },
  LegendreQ: { letter: "Q", kind: "call", short: "Q" },
  Jacobi: { letter: "P", kind: "call", short: "P" },
  ChebyshevT: { letter: "T", kind: "call", short: "T" },
  ChebyshevU: { letter: "U", kind: "call", short: "U" },
  Hermite: { letter: "H", kind: "call", short: "H" },
  HermiteHe: { letter: "He", kind: "call", short: "He" },
  Laguerre: { letter: "L", kind: "call", short: "L" },
  Gegenbauer: { letter: "C", kind: "call", short: "C" },
  ExpIntE: { letter: "E", kind: "call", short: "E" },
  Bernoulli: { letter: "B", kind: "both", short: "B" },
  Harmonic: { letter: "H", kind: "bare", short: "H" },
  Lucas: { letter: "L", kind: "bare", short: "L" },
  Euler: { letter: "E", kind: "bare", short: "E" },
  Catalan: { letter: "C", kind: "bare", short: "C" },
  Fibonacci: { letter: "F", kind: "bare", short: "F" },
  PolyLog: { letter: "\\operatorname{Li}", kind: "call", short: "Li" },
  LambertW: { letter: "W", kind: "call", short: "W" },
  Struve: { letter: "Struve", kind: "call", short: "𝐇" },
  StruveL: { letter: "StruveL", kind: "call", short: "𝐋" },
};
/** The names above, typeable as sin is while variable subscripts are on. */
export const TYPED_FAMILY_NAMES = Object.keys(NAMED);

/** The shared letters with a call: H_n(x) Hermite, E_n(x), B_n(x). */
const SHARED_CALLS: Record<string, string> = {
  H: "HermiteH",
  E: "ExpIntE",
  B: "BernoulliB",
};

/** Every function the translation hands Desmos, for the parser's names. */
export const FAMILY_FUNCTION_NAMES = [
  ...new Set([
    ...Object.values(FAMILIES),
    "LegendreP",
    "AssocLegendre",
    "JacobiP",
    "Fib",
    "Poch",
    "Polygamma",
    "HurwitzZeta",
    "HermiteH",
    "LaguerreL",
    "GegenbauerC",
    "BernoulliB",
    "ExpIntE",
    "StruveH",
    "StruveL",
    ...Object.values(BARE),
  ]),
];

// ---- reading LaTeX ------------------------------------------------------------

/** The index just past the group that opens at `i` (`{` … `}`). */
function braceEnd(s: string, i: number): number {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "\\") {
      j++;
      continue;
    }
    if (s[j] === "{") depth++;
    else if (s[j] === "}" && --depth === 0) return j + 1;
  }
  return -1;
}

/** The index just past the `\right…` matching the `\left` at `i`. */
function leftEnd(s: string, i: number): number {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s.startsWith("\\left", j) && !/[a-zA-Z]/.test(s[j + 5] ?? "")) {
      depth++;
      j += 5;
    } else if (s.startsWith("\\right", j) && !/[a-zA-Z]/.test(s[j + 6] ?? "")) {
      depth--;
      j += 6;
      // The bracket itself: one character, or \} or \rangle.
      if (s[j] === "\\") while (/[a-zA-Z}]/.test(s[j + 1] ?? "")) j++;
      if (depth === 0) return j + 1;
    }
  }
  return -1;
}

/**
 * The call that opens at `i`: what is inside, and the index just past it.
 * Typed rows have \left( \right); pasted ones and Calc.setExpression may
 * have plain brackets, which Desmos reads the same way.
 */
function readCall(
  s: string,
  i: number
): { inner: string; end: number } | undefined {
  if (s.startsWith("\\left(", i)) {
    const end = leftEnd(s, i);
    return end > 0 ? { inner: s.slice(i + 6, end - 7), end } : undefined;
  }
  if (s[i] !== "(") return undefined;
  // A \left( … \right) inside counts once at each end, so it balances.
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "(") depth++;
    else if (s[j] === ")" && --depth === 0)
      return { inner: s.slice(i + 1, j), end: j + 1 };
  }
  return undefined;
}

/** Top-level arguments of `a,b,c` (commas outside any bracket). */
function splitArgs(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let j = 0; j < s.length; j++) {
    if (s.startsWith("\\left", j)) depth++;
    else if (s.startsWith("\\right", j)) depth--;
    else if (s[j] === "{" || s[j] === "(") depth++;
    else if (s[j] === "}" || s[j] === ")") depth--;
    else if (s[j] === "," && depth === 0) {
      out.push(s.slice(start, j));
      start = j + 1;
    }
  }
  out.push(s.slice(start));
  return out;
}

/** The row's defined name, as written: `a_{0}`, `f`, `\Delta_{T}`. */
function definedName(latex: string): string | undefined {
  const m =
    /^\s*((?:\\operatorname\{[a-zA-Z]+\}|\\[a-zA-Z]+|[a-zA-Z])(?:_\{[a-zA-Z0-9]+\}|_[a-zA-Z0-9])?)(?:\\left\(|\(|=)/.exec(
      latex
    );
  if (!m) return undefined;
  const name = m[1].replace(/_([a-zA-Z0-9])$/, "_{$1}");
  // A bracket must be a definition f(x) = …, not a product y = …
  if (!latex.includes("=")) return undefined;
  return name;
}

/** Whether a row defines a function, f(x) = … or f_n(x) = …, by its bracket. */
function definesFunction(latex: string): boolean {
  return /^[^=]*\(/.test(latex);
}

/** Letters standing alone (not in a command, not a subscript). */
function freeLetters(latex: string): Set<string> {
  const stripped = latex
    .replace(/\\operatorname\{[a-zA-Z]+\}/g, " ")
    .replace(/_\{[^{}]*\}/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ");
  return new Set(stripped.match(/[a-zA-Z]/g) ?? []);
}

/** The context of a graph's rows. */
export function contextOf(rows: readonly string[]): SubscriptContext {
  const names = new Set<string>();
  const lists = new Set<string>();
  const definitions: { name: string; latex: string }[] = [];
  for (const latex of rows) {
    const name = definedName(deltaToName(latex, EMPTY));
    if (!name) continue;
    names.add(name);
    definitions.push({ name, latex });
    const rhs = latex.slice(latex.indexOf("=") + 1).trim();
    if (!name.includes("_") && rhs.startsWith("\\left[")) lists.add(name);
  }
  const sequences = new Map<string, { index: string; given: number[] }>();
  for (const { name, latex } of definitions) {
    const m = /^(.*)_\{([a-zA-Z])\}$/.exec(name);
    // f_n(x) = x^n is a function named f_n, with n a slider, as in Desmos.
    if (!m || definesFunction(latex)) continue;
    const [, base, index] = m;
    // a_n works beside a slider n: a(n) = … shadows it, and a_n anywhere
    // else is a(n) at the slider's value, the same number as before.
    if ("xyz".includes(index) || names.has(base)) continue;
    const rhs = latex.slice(latex.indexOf("=") + 1);
    // a_n = … must use n, or itself: v_x = 3 is a name, not a sequence.
    if (!freeLetters(rhs).has(index) && !rhs.includes(`${base}_{`)) continue;
    sequences.set(base, { index, given: [] });
  }
  for (const [base, sequence] of sequences) {
    names.delete(`${base}_{${sequence.index}}`);
    for (const name of names) {
      const given = new RegExp(`^${escape(base)}_\\{(\\d+)\\}$`).exec(name);
      if (given) sequence.given.push(Number(given[1]));
    }
    sequence.given.sort((a, b) => a - b);
  }
  return { names, sequences, lists };
}

const escape = (s: string) => s.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

/** A key that changes when anything the translation reads changes. */
export function contextKey(context: SubscriptContext): string {
  return JSON.stringify([
    [...context.names].sort((a, b) => a.localeCompare(b)),
    [...context.sequences].sort(([a], [b]) => a.localeCompare(b)),
    [...context.lists].sort((a, b) => a.localeCompare(b)),
  ]);
}

// ---- translating ----------------------------------------------------------------

/** Whether a row could need translating at all. */
export function mayTranslate(latex: string): boolean {
  return (
    (subscriptsOn && /_\{|_[a-zA-Z0-9]|\\psi\^|\\zeta\\left\(/.test(latex)) ||
    (deltaOn && latex.includes("\\Delta"))
  );
}

/**
 * Whether a row defines a sequence, a_n = …: a definition, never drawn
 * (Desmos would plot a(n) = … as y = a(x), between the terms).
 */
export function isSequenceDefinition(
  latex: string,
  context: SubscriptContext = current
): boolean {
  if (!subscriptsOn) return false;
  const m = /^(.*)_\{([a-zA-Z])\}$/.exec(definedName(latex) ?? "");
  return !!m && context.sequences.get(m[1])?.index === m[2];
}

/** A row as Desmos is to read it. */
export function translateRow(
  latex: string,
  context: SubscriptContext = current
): string {
  let out = deltaOn ? deltaToName(latex, context) : latex;
  if (!subscriptsOn) return out;
  // The defining row of a sequence: a_n = … is a(n) = {n = 0: a_0, …}.
  const name = definedName(out);
  const m = name && /^(.*)_\{([a-zA-Z])\}$/.exec(name);
  const sequence = m ? context.sequences.get(m[1]) : undefined;
  if (m && sequence && sequence.index === m[2]) {
    const [, base, n] = m;
    const rhs = rewrite(out.slice(out.indexOf("=") + 1), context);
    const recursive = rhs.includes(`${base}\\left(`);
    const cases = sequence.given.map((k) => `${n}=${k}:${base}_{${k}}`);
    const last = sequence.given[sequence.given.length - 1];
    const formula =
      recursive && last !== undefined
        ? `${n}>${last}:\\left\\{\\operatorname{mod}\\left(${n},1\\right)=0:${rhs}\\right\\}`
        : rhs;
    out = `${base}\\left(${n}\\right)=${
      cases.length ? `\\left\\{${[...cases, formula].join(",")}\\right\\}` : rhs
    }`;
    return out;
  }
  const eq = out.indexOf("=");
  // A defined name keeps its left side as typed: a_0 = 1 stays a_0.
  if (name && eq > 0 && !name.includes("\\Delta"))
    return out.slice(0, eq + 1) + rewrite(out.slice(eq + 1), context);
  return rewrite(out, context);
}

/** Every subscript in `s` read as an index where it is one. */
function rewrite(s: string, context: SubscriptContext): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    // A name: \operatorname{Li}, \theta, a letter (He as one).
    let name: string | undefined;
    let end = i;
    if (s.startsWith("\\operatorname{", i)) {
      end = s.indexOf("}", i) + 1;
      name = s.slice(i, end);
    } else if (s[i] === "\\") {
      const word = /^\\([a-zA-Z]+)/.exec(s.slice(i))?.[1] ?? "";
      end = i + 1 + word.length;
      if (word === "left" && s[end] === "(") {
        // (x)_n, the rising factorial.
        const close = leftEnd(s, i);
        if (close > 0 && s[close] === "_" && s[close + 1] === "{") {
          const subEnd = braceEnd(s, close + 1);
          const inner = s.slice(end + 1, close - 7);
          const sub = s.slice(close + 2, subEnd - 1);
          out += `\\operatorname{Poch}\\left(${rewrite(inner, context)},${rewrite(sub, context)}\\right)`;
          i = subEnd;
          continue;
        }
      }
      if (GREEK.has(word)) name = s.slice(i, end);
      else {
        out += s.slice(i, end);
        i = end;
        continue;
      }
    } else if (/[a-zA-Z]/.test(s[i])) {
      const previous = out[out.length - 1] ?? "";
      if (s.startsWith("He_{", i) && !/[a-zA-Z]/.test(previous)) {
        name = "He";
        end = i + 2;
      } else {
        name = s[i];
        end = i + 1;
      }
    }
    if (name === undefined) {
      out += s[i];
      i++;
      continue;
    }
    const replaced = afterName(s, name, end, context);
    if (replaced) {
      out += replaced.text;
      i = replaced.end;
    } else {
      out += s.slice(i, end);
      i = end;
    }
  }
  return out;
}

/** What follows a name: its subscript, superscript and call, translated. */
function afterName(
  s: string,
  typedName: string,
  at: number,
  context: SubscriptContext
): { text: string; end: number } | undefined {
  let name = typedName;
  let i = at;
  let sub: string | undefined;
  if (s[i] === "_") {
    if (s[i + 1] === "{") {
      const close = braceEnd(s, i + 1);
      if (close < 0) return undefined;
      sub = s.slice(i + 2, close - 1);
      i = close;
    } else if (/[a-zA-Z0-9]/.test(s[i + 1] ?? "")) {
      sub = s[i + 1];
      i += 2;
    }
  }
  let sup: string | undefined;
  let afterSup = i;
  if (s[i] === "^" && s[i + 1] === "{") {
    const close = braceEnd(s, i + 1);
    if (close > 0) {
      sup = s.slice(i + 2, close - 1);
      afterSup = close;
    }
  }
  const callAt = sup === undefined ? i : afterSup;
  let args: string[] | undefined;
  let afterCall = callAt;
  const called = readCall(s, callAt);
  if (called) {
    args = splitArgs(called.inner);
    afterCall = called.end;
  }
  const r = (x: string) => rewrite(x, context);
  const call = (f: string, ...xs: string[]) =>
    `\\operatorname{${f}}\\left(${xs.map(r).join(",")}\\right)`;

  // ψ^{(n)}(x) and ζ(s, a) have no subscript.
  if (sub === undefined) {
    if (
      name === "\\psi" &&
      sup !== undefined &&
      /^\\left\(.*\\right\)$/.test(sup) &&
      args?.length === 1
    )
      return {
        text: call("Polygamma", sup.slice(6, -7), args[0]),
        end: afterCall,
      };
    if (name === "\\zeta" && sup === undefined && args?.length === 2)
      return { text: call("HurwitzZeta", args[0], args[1]), end: afterCall };
    return undefined;
  }
  // A typed full name (Hermite_n(x), Catalan_n) reads as its letter; the
  // graph's own names do not shadow it, since it was spelt out.
  const typed = /^\\operatorname\{([a-zA-Z]+)\}$/.exec(name)?.[1];
  const named = typed !== undefined ? NAMED[typed] : undefined;
  const bare = args === undefined;
  if (named) {
    if (named.kind === "call" && bare) return undefined;
    if (named.kind === "bare" && !bare) return undefined;
    name = named.letter;
  } else {
    const full = `${name}_{${sub}}`;
    if (/^[a-zA-Z0-9]+$/.test(sub) && context.names.has(full)) return undefined;
    if (SPECIAL_SUBSCRIPTED.has(full)) return undefined;
    // The graph's own sequences and lists come before any family.
    if (context.sequences.has(name))
      return { text: `${name}\\left(${r(sub)}\\right)`, end: i };
    if (context.lists.has(name))
      return { text: `${name}\\left[${r(sub)}\\right]`, end: i };
  }
  if (args === undefined) {
    // F_{net}, C_{max}, H_{sfh}: a word is a name, never an index.
    if (!named && /^[a-zA-Z]{2,}$/.test(sub)) return undefined;
    const sequence = BARE[name];
    // Anything after (F_n², a power) stays where it is.
    return sequence ? { text: call(sequence, sub), end: i } : undefined;
  }
  // L_n^α(x) and C_n^{(α)}(x): the superscript is a parameter, not a power.
  const parameter = (x: string) => /^\\left\((.*)\\right\)$/.exec(x)?.[1] ?? x;
  if (name === "L")
    return {
      text: call(
        "LaguerreL",
        sub,
        sup === undefined ? "0" : parameter(sup),
        ...args
      ),
      end: afterCall,
    };
  if (name === "C")
    return sup === undefined
      ? undefined
      : {
          text: call("GegenbauerC", sub, parameter(sup), ...args),
          end: afterCall,
        };
  if (name === "P") {
    if (sup === undefined)
      return { text: call("LegendreP", sub, ...args), end: afterCall };
    const pair = /^\\left\((.*)\\right\)$/.exec(sup);
    const ab = pair && splitArgs(pair[1]);
    if (ab?.length === 2)
      return {
        text: call("JacobiP", sub, ab[0], ab[1], ...args),
        end: afterCall,
      };
    return { text: call("AssocLegendre", sub, sup, ...args), end: afterCall };
  }
  const family = FAMILIES[name] ?? SHARED_CALLS[name];
  if (!family) return undefined;
  // W_0 is special.ts's own; W_{-1} and W_k go to the branches.
  const value = call(family, sub, ...args);
  if (sup === undefined) return { text: value, end: afterCall };
  // J_n^2(x) is (J_n(x))², as a course writes it.
  return { text: `\\left(${value}\\right)^{${r(sup)}}`, end: afterCall };
}

// ---- ΔT -----------------------------------------------------------------------------

/** `\Delta T` → `\Delta_{T}`, `\Delta\sigma` → `\Delta_{sigma}`; T_f − T_i where undefined. */
function deltaToName(latex: string, context: SubscriptContext): string {
  if (!latex.includes("\\Delta")) return latex;
  if (context.names.has("\\Delta")) return latex;
  return latex.replace(
    /\\Delta(?![a-zA-Z_])\s*(?:\\([a-zA-Z]+)|([a-zA-Z]))(?:_\{([a-zA-Z0-9]+)\})?/g,
    (
      whole,
      greek: string | undefined,
      letter: string | undefined,
      sub = ""
    ) => {
      if (greek !== undefined && !GREEK.has(greek)) return whole;
      const letterName = greek ?? letter!;
      const name = `\\Delta_{${letterName}${sub}}`;
      if (context === EMPTY || context.names.has(name)) return name;
      const base = greek !== undefined ? `\\${greek}` : letter!;
      const of = (k: string) => `${base}_{${sub}${k}}`;
      for (const [last, first] of [
        ["f", "i"],
        ["2", "1"],
      ])
        if (context.names.has(of(last)) && context.names.has(of(first)))
          return `\\left(${of(last)}-${of(first)}\\right)`;
      return name;
    }
  );
}

// ---- answers shown as a course writes them ---------------------------------------------

/** How each function reads, #1 … for its arguments. */
const TEXTBOOK: Record<string, string> = {
  BesselJ: "J_{#1}\\left(#2\\right)",
  BesselY: "Y_{#1}\\left(#2\\right)",
  BesselI: "I_{#1}\\left(#2\\right)",
  BesselK: "K_{#1}\\left(#2\\right)",
  SphJ: "j_{#1}\\left(#2\\right)",
  SphY: "y_{#1}\\left(#2\\right)",
  SphI: "i_{#1}\\left(#2\\right)",
  SphK: "k_{#1}\\left(#2\\right)",
  LegendreP: "P_{#1}\\left(#2\\right)",
  LegendreQ: "Q_{#1}\\left(#2\\right)",
  AssocLegendre: "P_{#1}^{#2}\\left(#3\\right)",
  JacobiP: "P_{#1}^{\\left(#2,#3\\right)}\\left(#4\\right)",
  ChebyshevT: "T_{#1}\\left(#2\\right)",
  ChebyshevU: "U_{#1}\\left(#2\\right)",
  HermiteHe: "He_{#1}\\left(#2\\right)",
  ParabolicD: "D_{#1}\\left(#2\\right)",
  PolyLog: "\\operatorname{Li}_{#1}\\left(#2\\right)",
  InvTanInt: "\\operatorname{Ti}_{#1}\\left(#2\\right)",
  LegendreChi: "\\chi_{#1}\\left(#2\\right)",
  Polygamma: "\\psi^{\\left(#1\\right)}\\left(#2\\right)",
  HurwitzZeta: "\\zeta\\left(#1,#2\\right)",
  LambertW: "W_{#1}\\left(#2\\right)",
  JacobiTheta: "\\theta_{#1}\\left(#2,#3\\right)",
  Fib: "F_{#1}",
  Poch: "\\left(#1\\right)_{#2}",
  HermiteH: "H_{#1}\\left(#2\\right)",
  LaguerreL: "L_{#1}^{#2}\\left(#3\\right)",
  GegenbauerC: "C_{#1}^{\\left(#2\\right)}\\left(#3\\right)",
  BernoulliB: "B_{#1}\\left(#2\\right)",
  ExpIntE: "E_{#1}\\left(#2\\right)",
  StruveH: "\\operatorname{Struve}_{#1}\\left(#2\\right)",
  StruveL: "\\operatorname{StruveL}_{#1}\\left(#2\\right)",
  Harmonic: "H_{#1}",
  Lucas: "L_{#1}",
  EulerNum: "E_{#1}",
  Catalan: "C_{#1}",
  BernoulliNum: "B_{#1}",
};

/** An answer's internal names written back as the textbook does. */
export function toTextbook(latex: string): string {
  let out = latex;
  if (deltaOn)
    out = out.replace(
      /\\Delta_\{([a-zA-Z]+)([0-9]*)\}/g,
      (_, n: string, d: string) =>
        `\\Delta ${n.length > 1 && GREEK.has(n) ? `\\${n}` : n}${d ? `_{${d}}` : ""}`
    );
  if (!subscriptsOn) return out;
  for (let guard = 0; guard < 50; guard++) {
    const m = /\\operatorname\{([a-zA-Z]+)\}\\left\(/.exec(out);
    let found = false;
    let from = 0;
    let match = m;
    while (match) {
      const at = from + match.index;
      const template = TEXTBOOK[match[1]];
      if (template) {
        const open = at + match[0].length - 6;
        const close = leftEnd(out, open);
        const args = splitArgs(out.slice(open + 6, close - 7));
        if (close > 0 && template.split(/#\d/).length - 1 === args.length) {
          const text = template.replace(
            /#(\d)/g,
            (_, k: string) => args[Number(k) - 1]
          );
          out = out.slice(0, at) + text + out.slice(close);
          found = true;
          break;
        }
      }
      from = at + match[0].length;
      match = /\\operatorname\{([a-zA-Z]+)\}\\left\(/.exec(out.slice(from));
    }
    if (!found) break;
  }
  // L_n^0 is the ordinary Laguerre polynomial, written L_n.
  return out.replace(/(L_\{[^{}]*\})\^\{0\}/g, "$1");
}

// ---- a whole-number order written out ---------------------------------------------------

const EXPANDABLE =
  /\\operatorname\{(LegendreP|ChebyshevT|ChebyshevU|HermiteHe|HermiteH|LaguerreL|GegenbauerC|BernoulliB|Poch|Fib|Lucas|Catalan|Harmonic|EulerNum|BernoulliNum)\}\\left\(/;

/**
 * P_3(x), L_2^{1/2}(x), H_5, C_{10} and (x)_3 with a whole-number order
 * written out exactly (familyPolynomials.ts), so a calculus row integrates
 * and simplifies them. Orders past 60 stay as they are.
 */
export function expandFixedOrders(latex: string): string {
  let out = latex;
  for (let guard = 0; guard < 50; guard++) {
    const m = EXPANDABLE.exec(out);
    if (!m) break;
    const open = m.index + m[0].length - 6;
    const close = leftEnd(out, open);
    if (close < 0) break;
    const args = splitArgs(out.slice(open + 6, close - 7));
    const [, family] = m;
    const order = Number(args[family === "Poch" ? 1 : 0]);
    let text: string | undefined;
    if (Number.isInteger(order) && order >= 0 && order <= 60) {
      if (args.length === 1) {
        const value = familyNumber(family, order);
        if (value) text = rationalLatex(value);
      } else if (family === "Poch" && args.length === 2) {
        const x = expandFixedOrders(args[0]);
        text =
          order === 0
            ? "1"
            : Array.from({ length: order }, (_, k) =>
                k === 0 ? `\\left(${x}\\right)` : `\\left(${x}+${k}\\right)`
              ).join("");
      } else {
        const params = args.slice(1, -1).map(rationalOf);
        if (params.every((p) => p !== undefined)) {
          const poly = familyPolynomial(family, order, params);
          if (poly)
            text = polynomialLatex(
              poly,
              expandFixedOrders(args[args.length - 1])
            );
        }
      }
    }
    // Not written out: hidden from this search by a marker, put back after.
    out =
      out.slice(0, m.index) +
      (text ?? `\\operatorname{${family}}` + out.slice(open, close)) +
      out.slice(close);
  }
  return out.replace(//g, "");
}
