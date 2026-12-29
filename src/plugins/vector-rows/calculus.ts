/**
 * Derivatives and integrals typed straight into rows (Rafael's notation,
 * 2026-12-06): with f(x) = … defined, f′(x), d/dx f(x) and df/dx show the
 * simplified derivative under the row; ∫ x cos x dx shows its
 * antiderivative; ∫₀¹ x² dx its exact value; and integrals nest,
 * ∫∫ xy dx dy, with or without bounds on each.
 *
 * Each answer carries one word and nothing else (Rafael, 2026-12-06):
 *   Exact      a number, worked out exactly;
 *   Symbolic   a formula: a derivative, an antiderivative;
 *   Series     a Taylor series about 0, when no closed form exists;
 *   Numerical  no formula at all: Desmos works it out numerically.
 *
 * An antiderivative is looked for in elementary functions first, then in
 * special functions (Ei, Si, erf, li, Li₂ …, defined in the graph so they
 * draw), then as a series, and each one found is differentiated back on
 * sample points before it is shown. One that does not check is never shown.
 *
 * Every row draws (Rafael, 2026-12-05):
 *   f′(x), d/dx f(x)   Desmos draws these itself;
 *   df/dx              Desmos refuses it alone, so it is drawn as f′(x);
 *   ∫ f dx             the antiderivative with C = 0 when one is found, and
 *                      otherwise Desmos's own ∫ₐˣ f(t) dt, numerically;
 *   ∫ₐᵇ f dx           Desmos's own.
 */
import {
  parseLatex as parseDesmos,
  type Config,
} from "../../../text-mode-core";
import {
  differentiate,
  implicitDerivative,
} from "../../calculus/differentiate";
import {
  nthDerivative,
  nthDerivativeFormula,
  Unsupported as HighOrderUnsupported,
} from "../../calculus/highOrder";
import {
  assumingGenericExponents,
  implicitProducts,
  integrate,
  integrateWithMethod,
  IntegrationError,
  withIntegrationBudget,
} from "../../calculus/integrate";
import { seriesFallback } from "../../calculus/seriesSum";
import { collectTerms } from "../../calculus/collectTerms";
import {
  elementaryFromSeries,
  hypergeometricFromSeries,
} from "../../calculus/hypergeometricSeries";
import {
  expandFixedOrders,
  FAMILY_FUNCTION_NAMES,
  mayTranslate,
  translateRow,
} from "../../symbolic/variableSubscripts";
import {
  add as exactAdd,
  negate as exactNegate,
  toNode as exactNode,
  ZERO as EXACT_ZERO,
} from "../../calculus/exact";
import {
  definiteIntegral,
  exactConstant,
  type Bound,
  type Limit,
} from "../../calculus/definite";
import { findLimit } from "../../calculus/limit";
import { prepareForLimit } from "../../calculus/limitPrepare";
import { limitByExpansionOn } from "../../calculus/multiseries";
import { sumInClosedForm, type SumAnswer } from "../../calculus/summation";
import {
  mergeSums,
  mergedTree,
  splitAndSum,
  sumPieces,
  sumPiecesClosed,
} from "../../calculus/sumMerge";
import { theoremDefinite } from "../../calculus/definiteTheorems";
import {
  agreesUnderTheSign,
  byFeynman,
  parametersOf,
  partial,
  underTheSign,
  type Integrator,
} from "../../calculus/feynman";
import { specialAntiderivative } from "../../calculus/specialIntegrals";
import { innerSubstitutions } from "../../calculus/innerSubstitution";
import { factorSignChanges } from "../../calculus/signChanges";
import {
  add,
  call,
  compareOnSamples,
  divide,
  DESMOS_AUTO_COMMANDS,
  DESMOS_OPERATOR_NAMES,
  SHORT_OPERATOR_NAMES,
  evaluate,
  fold,
  id,
  identifiersIn,
  multiply,
  normsToAbs,
  number,
  replaceIdentifier,
  replaceSubtree,
  subtract,
  toLatex,
  visit,
  type Bindings,
  type Node,
  logBarsForDesmos,
  mapChildNodes,
  negative,
} from "../../symbolic";
import { latexToPlain } from "../../symbolic/plainMath";
import { askSympy, toSympyTree } from "../../cas/sympy";
import type { SympyRequest } from "../../cas/protocol";
import { renameVariable, STAND_IN } from "./syntax";

/** One ∫ of a row, innermost first: its letter and its bounds, if any. */
export interface Layer {
  variable: string;
  lower?: string;
  upper?: string;
}

export type CalculusRow =
  /** f′(x), f″(x), d/dx f(x), df/dx: a defined function's derivative. */
  | {
      kind: "derivative";
      fn: string;
      order: number;
      /** Whether Desmos draws the row itself; df/dx it refuses. */
      native: boolean;
    }
  /** d/dx (…): the derivative of what is written, which Desmos draws. */
  | {
      kind: "derivativeOf";
      body: string;
      /** dⁿ/dxⁿ: the order as typed, a number or a slider's letter. */
      order?: string;
    }
  /** f′(a) or (f⁻¹)′(a): a defined function's derivative at a point. */
  | {
      kind: "derivativeAt";
      fn: string;
      order: number;
      at: string;
      inverse: boolean;
    }
  /** ∫ … dx, nested or not, each with bounds or without. */
  | {
      kind: "integral";
      body: string;
      layers: Layer[];
      /**
       * I(t) = ∫_a^b … dx: a function defined by an integral between
       * bounds, which Desmos evaluates itself; its answer is shown only.
       */
      defines?: { fn: string; variable: string };
    }
  /** lim_{x→a} …, from one side with a⁺ or a⁻, or at ±∞. */
  | {
      kind: "limit";
      variable: string;
      /** Where it goes, as typed: 0, \frac{\pi}{2}, \infty, -\infty. */
      to: string;
      side: "both" | "left" | "right";
      body: string;
      /** f(x)= or y= in front: the limit as a function of its other letters. */
      defines?: string;
    }
  /** Σ_{n=a}^{∞} …, or Σ_{k=a}^{N} … with a letter in N. */
  | { kind: "sum"; latex: string };

const FN = String.raw`[A-Za-z](?:_\{[A-Za-z0-9]+\})?`;
const PRIMES = new RegExp(String.raw`^(${FN})('+)\\left\(x\\right\)$`);
const D_DX_CALL = new RegExp(
  String.raw`^\\frac\{d\}\{dx\}(${FN})\\left\(x\\right\)$`
);
const DF_DX = new RegExp(String.raw`^\\frac\{d(${FN})\}\{dx\}$`);
const D2F_DX2 = new RegExp(
  String.raw`^\\frac\{d\^\{2\}(${FN})\}\{dx\^\{2\}\}$`
);
const D_DX = /^\\frac\{d\}\{dx\}(.+)$/;
/** dⁿ/dxⁿ (…), n a number or a slider's letter. */
const DN_DX = /^\\frac\{d\^\{([a-z]|\d+)\}\}\{dx\^\{\1\}\}(.+)$/;
/** f^{(n)}(x): the n-th derivative of a defined f, n a number or a letter. */
const F_N = new RegExp(
  String.raw`^(${FN})\^\{\\left\(([a-z]|\d+)\\right\)\}\\left\(x\\right\)$`
);
/** f′(2), f″(a): a derivative at a point. */
const PRIMES_AT = new RegExp(String.raw`^(${FN})('+)\\left\((.+)\\right\)$`);
/** (f⁻¹)′(2): the inverse function's derivative at a point. */
const INVERSE_AT = new RegExp(
  String.raw`^\\left\((${FN})\^\{-1\}\\right\)'\\left\((.+)\\right\)$`
);
/** The last differential of an integrand: d and a letter, spaces before. */
const DIFFERENTIAL = /(?:\\[,;: ]|\s)*d([a-z])(?:\\[,;: ]|\s)*$/;
/** dxⁿ at the end of an integrand: integrated n times. */
const REPEATED =
  /(?:\\[,;: ]|\s)*d([a-z])\^(?:\{(\d+)\}|(\d))(?:\\[,;: ]|\s)*$/;

/** What a row asks for, if it is a derivative or an integral. */
export function readCalculusRow(raw: string): CalculusRow | undefined {
  const latex = raw.trim();
  // J_2(x), P_n(x): a family of functions, not a name the graph defines, so
  // its derivative is worked out rather than left to Desmos.
  const family = (fn: string) => {
    const call = String.raw`${fn}\left(x\right)`;
    return mayTranslate(call) && translateRow(call) !== call;
  };
  let m = PRIMES.exec(latex);
  if (m && family(m[1]))
    return {
      kind: "derivativeOf",
      body: String.raw`${m[1]}\left(x\right)`,
      order: String(m[2].length),
    };
  if (m)
    return { kind: "derivative", fn: m[1], order: m[2].length, native: true };
  if ((m = D_DX_CALL.exec(latex)) && family(m[1]))
    return { kind: "derivativeOf", body: String.raw`${m[1]}\left(x\right)` };
  if (m) return { kind: "derivative", fn: m[1], order: 1, native: true };
  if ((m = DF_DX.exec(latex)))
    return { kind: "derivative", fn: m[1], order: 1, native: false };
  if ((m = D2F_DX2.exec(latex)))
    return { kind: "derivative", fn: m[1], order: 2, native: false };
  if ((m = D_DX.exec(latex))) return { kind: "derivativeOf", body: m[1] };
  if ((m = DN_DX.exec(latex)))
    return { kind: "derivativeOf", body: m[2], order: m[1] };
  if ((m = F_N.exec(latex)))
    return {
      kind: "derivativeOf",
      body: String.raw`${m[1]}\left(x\right)`,
      order: m[2],
    };
  if ((m = INVERSE_AT.exec(latex)))
    return {
      kind: "derivativeAt",
      fn: m[1],
      order: 1,
      at: m[2],
      inverse: true,
    };
  if ((m = PRIMES_AT.exec(latex)))
    return {
      kind: "derivativeAt",
      fn: m[1],
      order: m[2].length,
      at: m[3],
      inverse: false,
    };
  return (
    readSum(latex) ??
    readLimit(latex) ??
    readIntegral(latex) ??
    readDefinedIntegral(latex)
  );
}

/**
 * Σ to ∞, or to a bound with a letter in it: the sums Desmos cannot do.
 * Between two numbers Desmos adds the terms itself, so the row is left to it.
 */
function readSum(latex: string): CalculusRow | undefined {
  if (!latex.startsWith("\\sum_")) return undefined;
  const sub = script(latex, "\\sum_".length);
  if (!sub || !/^[a-z]\s*=/.test(sub.text.trim())) return undefined;
  let at = sub.end;
  while (latex[at] === " ") at++;
  if (latex[at] !== "^") return undefined;
  const sup = script(latex, at + 1);
  if (!sup) return undefined;
  const upper = sup.text.trim();
  if (
    upper !== "\\infty" &&
    !/[a-zA-Z]/.test(upper.replace(/\\[a-zA-Z]+/g, ""))
  )
    return undefined;
  if (!latex.slice(sup.end).trim()) return undefined;
  return { kind: "sum", latex };
}

/** I(t) = ∫_a^b f dx, every ∫ with its bounds. */
function readDefinedIntegral(latex: string): CalculusRow | undefined {
  const m = DEFINITION.exec(latex);
  if (!m?.[3].trim().startsWith("\\int")) return undefined;
  const read = readIntegral(m[3].trim());
  if (read?.kind !== "integral") return undefined;
  if (read.layers.some((l) => l.lower === undefined)) return undefined;
  return { ...read, defines: { fn: m[1], variable: m[2] } };
}

/** y = or f(x) =, in front of a limit. */
const LIMIT_DEFINES = new RegExp(
  String.raw`^(?:y|${FN}(?:\\left\((?:${FN})(?:,(?:${FN}))*\\right\))?)\s*=\s*(?=\\lim|\\operatorname\{lim\})`
);

/** lim typed as a name (li then m), or pasted as \lim. */
const LIM = /^(?:\\lim|\\operatorname\{lim\})\s*_/;

/** lim_{x→a} f: the letter, where it goes, from which side, and f. */
function readLimit(typed: string): CalculusRow | undefined {
  const defines = LIMIT_DEFINES.exec(typed)?.[0];
  const latex = typed.slice(defines?.length ?? 0);
  const m = LIM.exec(latex);
  if (!m) return undefined;
  const sub = script(latex, m[0].length);
  if (!sub) return undefined;
  const head = /^([a-z])\s*(?:\\to|\\rightarrow|→)\s*(.+)$/.exec(
    sub.text.trim()
  );
  if (!head) return undefined;
  let to = head[2].trim();
  let side: "both" | "left" | "right" = "both";
  // 0^{+} or 0^+: from the right; 0^{-}: from the left.
  const oneSide = /^(.+?)\^\{?([+-])\}?$/.exec(to);
  if (oneSide) {
    to = oneSide[1].trim();
    side = oneSide[2] === "+" ? "right" : "left";
  }
  const body = latex.slice(sub.end).trim();
  if (!to || !body) return undefined;
  const row = { kind: "limit" as const, variable: head[1], to, side, body };
  return defines === undefined ? row : { ...row, defines };
}

/**
 * ∫_a^b ∫_c^d f dy dx: the ∫ signs in front, outermost first, and the
 * differentials behind, innermost first, paired off from the inside out.
 */
function readIntegral(latex: string): CalculusRow | undefined {
  const outerFirst: { lower?: string; upper?: string }[] = [];
  let at = 0;
  while (latex.startsWith("\\int", at)) {
    at += "\\int".length;
    const bounds: { lower?: string; upper?: string } = {};
    for (let k = 0; k < 2; k++) {
      while (latex[at] === " ") at++;
      const mark = latex[at];
      if (mark !== "_" && mark !== "^") break;
      const read = script(latex, at + 1);
      if (!read) return undefined;
      if (read.text.trim() !== "")
        bounds[mark === "_" ? "lower" : "upper"] = read.text.trim();
      at = read.end;
    }
    // Both bounds or neither: ∫_0 f dx is not an integral of anything.
    if ((bounds.lower === undefined) !== (bounds.upper === undefined))
      return undefined;
    outerFirst.push(bounds);
  }
  if (!outerFirst.length) return undefined;
  let body = latex.slice(at);
  // ∫ f dxⁿ: f integrated n times, as one ∫ with n differentials.
  const repeated = REPEATED.exec(body);
  if (
    repeated &&
    outerFirst.length === 1 &&
    outerFirst[0].lower === undefined
  ) {
    const times = Number(repeated[2] ?? repeated[3]);
    const inner = body.slice(0, repeated.index).trim();
    if (times < 1 || times > 8 || inner === "") return undefined;
    return {
      kind: "integral",
      body: inner,
      layers: Array.from({ length: times }, () => ({ variable: repeated[1] })),
    };
  }
  const innerFirst: string[] = [];
  while (innerFirst.length < outerFirst.length) {
    const m = DIFFERENTIAL.exec(body);
    if (!m) return undefined;
    // Read from the end, so the outermost comes off first.
    innerFirst.unshift(m[1]);
    body = body.slice(0, m.index);
  }
  body = body.trim();
  if (body === "") return undefined;
  const layers = innerFirst.map((variable, k) => ({
    variable,
    ...outerFirst[outerFirst.length - 1 - k],
  }));
  return { kind: "integral", body, layers };
}

/** A sub- or superscript: {…} or one character. */
function script(latex: string, at: number) {
  if (latex[at] !== "{") {
    const one = /^(\\[a-zA-Z]+|[^\s\\])/.exec(latex.slice(at))?.[0];
    return one === undefined ? undefined : { text: one, end: at + one.length };
  }
  let depth = 0;
  for (let i = at; i < latex.length; i++) {
    if (latex[i] === "\\") i++;
    else if (latex[i] === "{") depth++;
    else if (latex[i] === "}" && --depth === 0)
      return { text: latex.slice(at + 1, i), end: i + 1 };
  }
  return undefined;
}

/** The graph's one-variable function definitions: f(x) = …, g(t) = …. */
export type Definitions = ReadonlyMap<
  string,
  { variable: string; body: string }
>;

const DEFINITION = new RegExp(
  String.raw`^(${FN})\\left\(([a-z])\\right\)=(.+)$`
);

export function definitionsOf(latexList: readonly string[]): Definitions {
  const out = new Map<string, { variable: string; body: string }>();
  for (const latex of latexList) {
    const m = DEFINITION.exec(latex.trim());
    if (m && !out.has(m[1])) out.set(m[1], { variable: m[2], body: m[3] });
  }
  return out;
}

export type CalculusLabel =
  | "Exact"
  | "Symbolic"
  | "Series"
  | "Numerical"
  /** A limit proved not to exist: the sides differ, or it oscillates. */
  | "No limit"
  /** A limit that exists from one side, where both were asked for. */
  | "One side"
  /** A limit the engine could not decide; Desmos has no lim to fall back on. */
  | "Undecided";

export interface CalculusResult {
  label: CalculusLabel;
  /** The answer, as LaTeX; absent when none was found. */
  latex?: string;
  /** Only when nothing can be shown: what is missing. */
  note?: string;
  /** What Desmos draws in the row's place; absent when it draws the row. */
  plot?: string;
  /** Special functions the plot calls, to be defined alongside it. */
  uses?: string[];
}

/** Points to differentiate back on, out to ±1000 so far domains are reached. */
const CHECK_POINTS = [
  0.31, 0.77, 1.4, 2.3, 3.7, -0.6, -2.9, 7.3, 13.1, 27.9, 55.5, 104.2, 210.7,
  509.3, -12.7, -55.1, -230.9, -745.3,
];
const CONSTANTS = new Set(["pi", "e", "tau", "infty"]);

const EXPANSION_NOTE =
  "Asymptotic expansion: written in powers of the distance to the limit point (and its logarithm), the leading term decides.";

/** Letters that are not called as functions and are not π or e. */
function freeLetters(node: Node): string[] {
  const callees = new Set<string>();
  visit(node, (child) => {
    if (child.type === "FunctionCall") callees.add(child.callee.symbol);
  });
  return identifiersIn(node).filter(
    (n) => !CONSTANTS.has(n) && !callees.has(n)
  );
}

/** Bindings for every other letter: a slider's value is not needed to check. */
function parameters(node: Node, variable: string): Bindings {
  return Object.fromEntries(
    freeLetters(node)
      .filter((n) => n !== variable)
      .map((n, i) => [n, 1.3 + 0.4 * i])
  );
}

/**
 * Whether F′ = f on the sample points, by a central difference with one
 * Richardson step.
 *
 * The step is small and the estimate fourth-order because a periodic
 * integrand has poles at every size of x: at x = −230.9, (1 − tan x)/
 * (1 − sin x) is 6·10⁻⁴ from one, and a step of 10⁻⁵|x| straddled it, so a
 * right antiderivative read as wrong and the row fell back to Numerical
 * (dailyintegral, medium, 2026-12-07). The tolerance is unchanged.
 */
export function differentiatesBack(
  F: Node,
  f: Node,
  variable: string,
  points: readonly number[] = CHECK_POINTS
) {
  const fixed = parameters(f, variable);
  return compareOnSamples(
    (b) => {
      const x = b[variable];
      const central = (h: number) =>
        (evaluate(F, { ...b, [variable]: x + h }) -
          evaluate(F, { ...b, [variable]: x - h })) /
        (2 * h);
      const h = 1e-7 * Math.max(1, Math.abs(x));
      return (4 * central(h / 2) - central(h)) / 3;
    },
    (b) => evaluate(f, b),
    points
      .map((x) => ({ ...fixed, [variable]: x }))
      .filter((b) => !jumpsAt(f, b, variable)),
    1e-3,
    4
  ).verdict;
}

/**
 * Whether f steps at the point: x⌈2x⌉ at x = 55.5, where no derivative of
 * the antiderivative is the integrand's value, from either side.
 */
function jumpsAt(f: Node, b: Bindings, variable: string): boolean {
  const x = b[variable];
  // A jump does not shrink with the step; a slope does, tenfold.
  const across = (d: number) =>
    evaluate(f, { ...b, [variable]: x + d }) -
    evaluate(f, { ...b, [variable]: x - d });
  try {
    const d = 1e-6 * Math.max(1, Math.abs(x));
    const wide = Math.abs(across(d));
    const narrow = Math.abs(across(d / 10));
    const size = Math.max(1, Math.abs(evaluate(f, b)));
    return wide > 1e-9 * size && narrow > 0.5 * wide;
  } catch {
    return false;
  }
}

/** The plugin's integration letters: Desmos refuses ∫ over a defined name. */
const DUMMIES = ["t_{vri}", "s_{vri}", "u_{vri}", "w_{vri}"];

/** dⁿ/dxⁿ's order: as typed, or the value of a slider row n = 4. */
function orderOf(
  typed: string | undefined,
  rows: readonly string[]
): number | undefined {
  if (typed === undefined) return 1;
  if (/^\d+$/.test(typed)) return Number(typed);
  for (const raw of rows) {
    const m = new RegExp(`^${typed}=(\\d+)$`).exec(raw.replace(/\s/g, ""));
    if (m) return Number(m[1]);
  }
  return undefined;
}

/**
 * f′(a), and (f⁻¹)′(a) = 1/f′(b) where f(b) = a: the inverse function
 * theorem, with b found where f crosses a. Exact when the value is.
 */
function derivativeAt(
  cfg: Config,
  row: Extract<CalculusRow, { kind: "derivativeAt" }>,
  definitions: Definitions
): CalculusResult {
  const definition = definitions.get(row.fn);
  if (!definition)
    return {
      label: "Numerical",
      note: `Define ${row.fn}(x) = … in a row to see its derivative.`,
    };
  try {
    const v = definition.variable;
    const f = inlineDefinitions(
      cfg,
      implicitProducts(parseLatex(cfg, definition.body), v),
      definitions
    );
    let d = f;
    for (let k = 0; k < row.order; k++) d = differentiate(cfg, d, v).result;
    const point = parseLatex(cfg, row.at);
    let value: Node;
    if (!row.inverse) value = fold(replaceIdentifier(d, v, point));
    else {
      const a = evaluate(point, {});
      const g = (x: number) => evaluate(f, { [v]: x }) - a;
      const b = crossing(g);
      if (b === undefined)
        return {
          label: "Numerical",
          note: `${row.fn} never reaches ${row.at}, so its inverse is not defined there.`,
        };
      // A crossing at a whole number is that number, exactly.
      const bNode =
        Math.abs(Math.round(b) - b) < 1e-9 ? number(Math.round(b)) : number(b);
      value = fold({
        type: "BinaryOperator",
        name: "Divide",
        left: number(1),
        right: replaceIdentifier(d, v, bNode),
      });
    }
    const exact = exactConstant(value);
    if (exact) return { label: "Exact", latex: toLatex(cfg, exactNode(exact)) };
    return { label: "Symbolic", latex: toLatex(cfg, value) };
  } catch (error) {
    return { label: "Numerical", note: messageOf(error) };
  }
}

/** Where g changes sign, scanning out from 0, refined by bisection. */
function crossing(g: (x: number) => number): number | undefined {
  const steps = [0];
  for (let r = 0.25; r <= 1000; r *= 1.25) steps.push(r, -r);
  for (const x of steps) if (g(x) === 0) return x;
  let previous = 0;
  for (let r = 0.05; r <= 1000; r *= 1.1) {
    for (const [lo, hi] of [
      [previous, r],
      [-r, -previous],
    ]) {
      if (
        Number.isFinite(g(lo)) &&
        Number.isFinite(g(hi)) &&
        g(lo) * g(hi) < 0
      ) {
        let a = lo;
        let b = hi;
        for (let i = 0; i < 200; i++) {
          const m = (a + b) / 2;
          if (g(a) * g(m) <= 0) b = m;
          else a = m;
        }
        return (a + b) / 2;
      }
    }
    previous = r;
  }
  return undefined;
}

/** Where a row's top-level = is, or −1. */
function equalsAt(latex: string): number {
  let depth = 0;
  for (let i = 0; i < latex.length; i++) {
    const c = latex[i];
    if (c === "{" || latex.startsWith("\\left", i)) depth++;
    else if (c === "}" || latex.startsWith("\\right", i)) depth--;
    else if (c === "=" && depth === 0) return i;
  }
  return -1;
}

/**
 * dy/dx (or d²y/dx²) when y is not a function of x: a curve given by x(t)
 * and y(t), by r(θ), or by an equation in x and y. Parametric:
 * dy/dx = y′(t)/x′(t), and d²y/dx² = (d/dt dy/dx)/x′(t). Polar: x = r cos θ,
 * y = r sin θ, the same with θ for t. Implicit: −F_x/F_y, and for the
 * second derivative the total derivative of that with y′ put back in.
 */
function curveDerivative(
  cfg: Config,
  order: number,
  definitions: Definitions,
  rows: readonly string[]
): CalculusResult | undefined {
  if (order > 2) return undefined;
  const parse = (s: string, v: string) =>
    implicitProducts(parseLatex(cfg, s), v);
  const d = (n: Node, v: string) => differentiate(cfg, n, v).result;
  const ratio = (dy: Node, dx: Node, t: string) => {
    const first = fold({
      type: "BinaryOperator",
      name: "Divide",
      left: dy,
      right: dx,
    });
    if (order === 1) return first;
    return fold({
      type: "BinaryOperator",
      name: "Divide",
      left: d(first, t),
      right: dx,
    });
  };
  const shown = (node: Node): CalculusResult => ({
    label: "Symbolic",
    latex: toLatex(cfg, node),
  });
  const xd = definitions.get("x");
  const yd = definitions.get("y");
  if (xd && yd && xd.variable === yd.variable && xd.variable !== "x") {
    const t = xd.variable;
    const X = parse(xd.body, t);
    const Y = parse(yd.body, t);
    return shown(ratio(d(Y, t), d(X, t), t));
  }
  if (yd) return undefined;
  for (const raw of rows) {
    const latex = raw.trim();
    const polar = /^r=(.+)$/.exec(latex);
    if (polar) {
      const R = parse(polar[1], "theta");
      const th = id("theta");
      const dR = d(R, "theta");
      const mul = (a: Node, b: Node): Node => ({
        type: "BinaryOperator",
        name: "Multiply",
        left: a,
        right: b,
      });
      const plus = (a: Node, b: Node): Node => ({
        type: "BinaryOperator",
        name: "Add",
        left: a,
        right: b,
      });
      const dx = subtract(mul(dR, call("cos", th)), mul(R, call("sin", th)));
      const dy = plus(mul(dR, call("sin", th)), mul(R, call("cos", th)));
      return shown(ratio(dy, dx, "theta"));
    }
  }
  for (const raw of rows) {
    const latex = raw.trim();
    const at = equalsAt(latex);
    if (at < 0) continue;
    const leftText = latex.slice(0, at);
    if (/^[a-zA-Z](?:_\{[^}]*\})?(?:\\left\(.*\\right\))?$/.test(leftText))
      continue;
    let left: Node, right: Node;
    try {
      left = parseLatex(cfg, leftText);
      right = parseLatex(cfg, latex.slice(at + 1));
    } catch {
      continue;
    }
    const names = new Set([...identifiersIn(left), ...identifiersIn(right)]);
    if (!names.has("x") || !names.has("y")) continue;
    const first = implicitDerivative(cfg, left, right, "x", "y").result;
    if (order === 1) return shown(first);
    // y″ = G_x + G_y·G, where G = y′ as a function of x and y.
    const second = fold({
      type: "BinaryOperator",
      name: "Add",
      left: d(first, "x"),
      right: {
        type: "BinaryOperator",
        name: "Multiply",
        left: d(first, "y"),
        right: first,
      },
    });
    return shown(second);
  }
  return undefined;
}

/**
 * Calls of functions defined in other rows replaced by their bodies:
 * h(x) = sin(g(x)) with g(x) = x² + 1 differentiates as sin(x² + 1).
 */
function inlineDefinitions(
  cfg: Config,
  node: Node,
  definitions: Definitions,
  depth = 0
): Node {
  if (depth > 6 || !definitions.size) return node;
  let changed = false;
  const walk = (n: Node): Node => {
    if (n.type === "FunctionCall" && n.args.length === 1) {
      const def = definitions.get(n.callee.symbol);
      if (def) {
        changed = true;
        const body = implicitProducts(parseLatex(cfg, def.body), def.variable);
        return replaceIdentifier(body, def.variable, walk(n.args[0]));
      }
    }
    if (n.type === "Negative") return { ...n, arg: walk(n.arg) };
    if (n.type === "FunctionCall") return { ...n, args: n.args.map(walk) };
    if (n.type === "BinaryOperator")
      return { ...n, left: walk(n.left), right: walk(n.right) };
    return n;
  };
  const out = walk(node);
  return changed ? inlineDefinitions(cfg, out, definitions, depth + 1) : out;
}

function derivativeOf(
  cfg: Config,
  body: string,
  variable: string,
  order: number,
  definitions?: Definitions
): string {
  let tree = implicitProducts(parseLatex(cfg, body), variable);
  if (definitions) tree = inlineDefinitions(cfg, tree, definitions);
  // Past the first, a collected sum of monomials (highOrder.ts): rules
  // applied to a tree again and again swell past use by the eighth.
  if (order >= 2) {
    try {
      return toLatex(cfg, nthDerivative(tree, variable, order));
    } catch (error) {
      if (!(error instanceof HighOrderUnsupported)) throw error;
      if (error.message.includes("terms, too many")) throw error;
    }
  }
  for (let k = 0; k < order; k++)
    tree = differentiate(cfg, tree, variable).result;
  return toLatex(cfg, tree);
}

/**
 * dⁿ/dxⁿ of an integral, by the fundamental theorem: d/dx ∫ f dx is f, and
 * d/dx ∫_{a(x)}^{b(x)} f(t) dt is f(b)·b′ − f(a)·a′ (an integrand with x
 * in it as well is left to differentiation under the sign elsewhere).
 * Undefined when the body is not one ∫ of either kind.
 */
function fundamentalTheorem(
  cfg: Config,
  body: string,
  order: number,
  definitions: Definitions
): string | undefined {
  let inside = body.trim();
  const wrapped = /^\\left\((.*)\\right\)$/s.exec(inside);
  if (wrapped?.[1].trim().startsWith("\\int")) inside = wrapped[1].trim();
  if (!inside.startsWith("\\int")) return undefined;
  const read = readIntegral(inside);
  if (read?.kind !== "integral" || read.layers.length !== 1) return undefined;
  const [{ variable, lower, upper }] = read.layers;
  if (lower === undefined || upper === undefined) {
    if (variable !== "x") return undefined;
    return derivativeOf(cfg, read.body, "x", order - 1, definitions);
  }
  if (variable === "x") return undefined;
  let f = implicitProducts(parseLatex(cfg, read.body), variable);
  f = inlineDefinitions(cfg, f, definitions);
  if (identifiersIn(f).includes("x")) return undefined;
  const at = (bound: string) => {
    const b = implicitProducts(parseLatex(cfg, bound), "x");
    return multiply(
      replaceIdentifier(f, variable, b),
      differentiate(cfg, b, "x").result
    );
  };
  let tree: Node = fold(subtract(at(upper), at(lower)));
  for (let k = 1; k < order; k++) tree = differentiate(cfg, tree, "x").result;
  return toLatex(cfg, tree);
}

/** dⁿ/dxⁿ as a formula in the letter n, where the function has one. */
function derivativeFormula(
  cfg: Config,
  body: string,
  letter: string,
  definitions: Definitions
): string | undefined {
  let tree = implicitProducts(parseLatex(cfg, body), "x");
  tree = inlineDefinitions(cfg, tree, definitions);
  const formula = nthDerivativeFormula(tree, "x", id(letter));
  return formula && toLatex(cfg, formula);
}

/**
 * Desmos's own names for the functions it knows, and the special functions'
 * names. The config read from Desmos's editor lists only its auto-commands
 * (π, √ …), so without these the answers come out as
 * \operatorname{sin}\left(x\right) where Desmos writes \sin\left(x\right),
 * and Ei as the product E·i.
 */
const FUNCTION_NAMES = [
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "sinh",
  "cosh",
  "tanh",
  "arcsin",
  "arccos",
  "arctan",
  "ln",
  "log",
  "exp",
];

export function withFunctionNames(cfg: Config): Config {
  return {
    ...cfg,
    operatorNames: new Set([
      ...cfg.operatorNames,
      ...DESMOS_OPERATOR_NAMES,
      ...FAMILY_FUNCTION_NAMES,
      ...SHORT_OPERATOR_NAMES,
    ]),
    commandNames: new Set([
      ...cfg.commandNames,
      ...FUNCTION_NAMES,
      ...DESMOS_AUTO_COMMANDS,
    ]),
  };
}

/**
 * A row's LaTeX as a tree. Desmos's parser refuses ln|x| as it refuses the
 * row ("use parentheses around the argument"), while a course writes it
 * that way, so the bars get their brackets first.
 */
function parseLatex(cfg: Config, latex: string) {
  // J_n(x), a_n, ΔT … read as the evaluator reads them (variableSubscripts.ts).
  const read = mayTranslate(latex)
    ? expandFixedOrders(translateRow(latex))
    : latex;
  return parseDesmos(cfg, logBarsForDesmos(read));
}

/**
 * An answer as a Desmos row accepts it: Desmos refuses ln|x| ("use
 * parentheses around the argument"), so the plotted copy reads ln(|x|).
 */
export function forDesmos(latex: string): string {
  return logBarsForDesmos(latex);
}

export function workOutCalculus(
  row: CalculusRow,
  definitions: Definitions,
  desmosConfig: Config,
  dims: 2 | 3 = 2,
  rows: readonly string[] = []
): CalculusResult {
  const cfg = withFunctionNames(desmosConfig);
  if (row.kind === "derivativeAt") return derivativeAt(cfg, row, definitions);
  if (row.kind === "derivativeOf") {
    try {
      // A letter order: the formula in that letter, good for every order
      // at once; a slider row then picks one. Without a formula, the
      // slider's value is the order.
      if (row.order && !/^\d+$/.test(row.order)) {
        const formula = derivativeFormula(
          cfg,
          row.body,
          row.order,
          definitions
        );
        if (formula) return { label: "Symbolic", latex: formula };
      }
      const order = orderOf(row.order, rows);
      if (order === undefined)
        return {
          label: "Numerical",
          note: `This function has no formula in ${row.order}. Give ${row.order} a whole-number value in a row, such as ${row.order}=4.`,
        };
      const theorem = fundamentalTheorem(cfg, row.body, order, definitions);
      const latex =
        theorem ?? derivativeOf(cfg, row.body, "x", order, definitions);
      // Desmos draws d/dx rows itself, except with bars in them: it refuses
      // d/dx ln|x| and misreads d/dx x|x|, so it draws the answer instead.
      return {
        label: "Symbolic",
        latex,
        ...(theorem !== undefined || row.body.includes("\\left|")
          ? { plot: `y=${forDesmos(latex)}` }
          : {}),
      };
    } catch (error) {
      return { label: "Numerical", note: messageOf(error) };
    }
  }
  if (row.kind === "derivative") {
    const primes = "'".repeat(row.order);
    // Desmos's own f′(x) draws every df/dx, formula or not.
    const plot = row.native
      ? undefined
      : String.raw`y=${row.fn}${primes}\left(x\right)`;
    const definition = definitions.get(row.fn);
    // dy/dx of a curve: y is a function of t or θ, or not a function at all.
    if (row.fn === "y" && !row.native && definition?.variable !== "x") {
      try {
        const curve = curveDerivative(cfg, row.order, definitions, rows);
        if (curve) return curve;
      } catch (error) {
        return { label: "Numerical", note: messageOf(error) };
      }
    }
    if (!definition)
      return {
        label: "Numerical",
        note: `Define ${row.fn}(x) = … in a row to see its derivative.`,
        plot,
      };
    const leibniz = underTheSignRow(cfg, definition, row.order);
    if (leibniz) return { ...leibniz, plot };
    try {
      const body = renameVariable(definition.body, definition.variable, "x");
      return {
        label: "Symbolic",
        latex: derivativeOf(cfg, body, "x", row.order, definitions),
        plot,
      };
    } catch (error) {
      return { label: "Numerical", note: messageOf(error), plot };
    }
  }
  if (row.kind === "limit") return limitRow(row, cfg, definitions, rows);
  if (row.kind === "sum")
    return numericSum(row.latex, sumRow(row.latex, cfg), rows, cfg);
  const result = integral(row.body, row.layers, cfg, dims);
  // I(t) = ∫…: Desmos evaluates the definition itself; the row only shows.
  if (row.defines) delete result.plot;
  return result;
}

/**
 * I′(t) for I(t) = ∫_a^b f(x, t) dx: differentiated under the integral sign
 * (Leibniz's rule, the first step of Feynman's technique), ∫_a^b ∂f/∂t dx,
 * in x as derivative rows are written. Checked against a numerical
 * integration at several t; undefined when it does not apply or agree.
 */
function underTheSignRow(
  cfg: Config,
  definition: { variable: string; body: string },
  order: number
): CalculusResult | undefined {
  const read = readIntegral(definition.body.trim());
  if (read?.kind !== "integral" || read.layers.length !== 1) return undefined;
  const [layer] = read.layers;
  const p = definition.variable;
  if (
    layer.lower === undefined ||
    layer.upper === undefined ||
    layer.variable === p
  )
    return undefined;
  try {
    const f = normsToAbs(
      implicitProducts(parseLatex(cfg, read.body), layer.variable)
    );
    const lower = boundOf(cfg, layer.lower);
    const upper = boundOf(cfg, layer.upper);
    if (lower?.kind !== "finite" || upper?.kind !== "finite") return undefined;
    const G = underTheSign(
      f,
      layer.variable,
      lower.node,
      upper.node,
      p,
      feynmanIntegrator,
      order
    );
    if (
      !G ||
      !agreesUnderTheSign(
        G,
        partial(f, p, order),
        layer.variable,
        lower.value,
        upper.value,
        p,
        0
      )
    )
      return undefined;
    return {
      label: "Symbolic",
      latex: toLatex(cfg, replaceIdentifier(G, p, id("x"))),
      note: `Differentiated under the integral sign in ${p} (Leibniz's rule, the first step of Feynman's technique), then integrated in ${layer.variable}. Checked numerically.`,
    };
  } catch {
    return undefined;
  }
}

// ---- limits -------------------------------------------------------------

/**
 * lim_{x→a} f by the limit engine (src/calculus/limit.ts): exact where it
 * proves a value, "No limit" where it proves there is none, and Undecided
 * otherwise. Desmos has no lim, so the row hands it the value to show, or a
 * stand-in, and never the typed row, which it would mark as an error.
 */
function limitRow(
  row: Extract<CalculusRow, { kind: "limit" }>,
  cfg: Config,
  definitions: Definitions,
  rows: readonly string[]
): CalculusResult {
  const defined = new Set(definedLetters(rows));
  /** What Desmos draws: a number, or a curve where only x is left open. */
  const drawn = (latex: string, letters: string[]) =>
    row.defines !== undefined
      ? row.defines + forDesmos(latex)
      : letters.every((l) => l === "x" || defined.has(l))
        ? forDesmos(latex)
        : STAND_IN;
  let { variable } = row;
  const undecided = (note: string): CalculusResult => ({
    label: "Undecided",
    note,
    plot: STAND_IN,
  });
  let body: Node;
  let original: Node;
  let at: Bound;
  try {
    // ⌊u⌋ and ⌈u⌉ as Desmos's floor and ceil, which the parser reads.
    const typed = row.body
      .replace(/\\left\\lfloor/g, String.raw`\operatorname{floor}\left(`)
      .replace(/\\right\\rfloor/g, String.raw`\right)`)
      .replace(/\\left\\lceil/g, String.raw`\operatorname{ceil}\left(`)
      .replace(/\\right\\rceil/g, String.raw`\right)`);
    original = normsToAbs(
      inlineDefinitions(
        cfg,
        implicitProducts(parseLatex(cfg, typed), variable),
        definitions
      )
    );
    body = original;
    const infinity = /^([+-])?\\infty$/.exec(row.to);
    if (infinity) at = { kind: "infinite", sign: infinity[1] === "-" ? -1 : 1 };
    else {
      const node = parseLatex(cfg, row.to);
      const value = safeEvaluate(node, {});
      if (Number.isFinite(value)) at = { kind: "finite", node, value };
      else if (identifiersIn(node).includes(variable))
        return undecided(
          `${variable} cannot go to something with ${variable}.`
        );
      else {
        // To a letter, as in lim_{h→x}: measured from there, it goes to 0.
        const from = ["t", "s", "u", "v", "w"].find(
          (l) => !identifiersIn(body).includes(l) && l !== variable
        )!;
        original = replaceIdentifier(original, variable, add(node, id(from)));
        body = original;
        variable = from;
        at = { kind: "finite", node: number(0), value: 0 };
      }
    }
    body = prepareForLimit(body, variable, at);
  } catch (error) {
    return undecided(messageOf(error));
  }
  // When the engine cannot decide: the asymptotic expansion, then letters.
  const fallback = (): CalculusResult => {
    // The general method: expand in powers of the distance to the limit
    // point and its logarithm, read the leading term. Exact by construction,
    // letters kept as letters.
    const found = limitByExpansionOn(body, variable, at, row.side);
    if (!found)
      return undecided("Not decided: none of the limit methods settles it.");
    if (found.kind === "infinite")
      return {
        label: "Exact",
        latex: found.sign > 0 ? String.raw`\infty` : String.raw`-\infty`,
        note: EXPANSION_NOTE,
        plot: STAND_IN,
      };
    const latex = toLatex(cfg, found.node);
    const letters = identifiersIn(found.node).filter(
      (l) => !CONSTANTS.has(l) && l !== "gamma"
    );
    // A sum or product replaced by its closed form: checked against the
    // original at a large n, so a wrong closed form cannot pass silently.
    if (body !== original && at.kind === "infinite") {
      const want = safeEvaluate(found.node, {});
      const got = safeEvaluate(original, { [variable]: 4000 * at.sign });
      if (
        Number.isFinite(got) &&
        Math.abs(got - want) > 1e-2 * Math.max(1, Math.abs(want))
      )
        return undecided(
          "Not decided: the expansion and the numbers disagree."
        );
    }
    return {
      label: letters.length ? "Symbolic" : "Exact",
      latex,
      note: EXPANSION_NOTE,
      plot: drawn(latex, letters),
    };
  };
  let answer;
  try {
    ({ answer } = findLimit(body, variable, at, row.side));
  } catch {
    return fallback();
  }
  const shown = (limit: Limit) =>
    limit.kind === "infinite"
      ? limit.sign > 0
        ? String.raw`\infty`
        : String.raw`-\infty`
      : toLatex(cfg, exactNode(limit.value));
  const plotOf = (limit: Limit) =>
    limit.kind === "finite"
      ? (row.defines ?? "") + forDesmos(shown(limit))
      : STAND_IN;
  switch (answer.kind) {
    case "value": {
      const result: CalculusResult = {
        label: "Exact",
        latex: shown(answer.limit),
        plot: plotOf(answer.limit),
      };
      if (row.side === "both" && answer.side !== undefined)
        result.note = `Only from the ${answer.side > 0 ? "right" : "left"}: the function is not defined on the other side.`;
      return result;
    }
    case "one-side-only":
      return {
        label: "One side",
        latex: shown(answer.limit),
        note: answer.missing,
        plot: plotOf(answer.limit),
      };
    case "sides-differ":
      return {
        label: "No limit",
        // No \text: the line's static math drops it (measured 2026-12-07).
        latex: String.raw`${shown(answer.left)}\ne ${shown(answer.right)}`,
        note: "From the left and from the right, it tends to different values.",
        plot: STAND_IN,
      };
    case "oscillates":
      return {
        label: "No limit",
        note: "It keeps oscillating, between values that stay apart.",
        plot: STAND_IN,
      };
    case "no-approach":
      return { label: "No limit", note: answer.reason, plot: STAND_IN };
    case "unknown":
      return fallback();
  }
}

/** The letters given a value in a row of their own: a = 2. */
export const definedLetters = (rows: readonly string[]) =>
  rows.flatMap((latex) => {
    const m = LETTER_ROW.exec(latex.trim());
    return m ? [m[1]] : [];
  });
const LETTER_ROW = new RegExp(String.raw`^(${FN})\s*=`);

// ---- sums ---------------------------------------------------------------

/**
 * A Σ no method has a formula for is left to Desmos, where every letter in it
 * has a value. An endless one only Faster Math teaches it to work out
 * (plugins/faster-math); without that it could only show an error.
 */
function numericSum(
  latex: string,
  result: CalculusResult,
  rows: readonly string[],
  cfg: Config
): CalculusResult {
  if (result.label !== "Undecided") return result;
  const endless = latex.includes("\\infty");
  if (endless && !("dsm_faster" in globalThis)) return result;
  const defined = new Set(["x", ...definedLetters(rows)]);
  try {
    const tree = parseLatex(cfg, latex);
    if (tree.type !== "RepeatedOperator") return result;
    // Not the names of functions, as in √n.
    const known = new Set([tree.index.symbol, ...CONSTANTS]);
    visit(tree, (n) => {
      if (n.type === "FunctionCall") known.add(n.callee.symbol);
    });
    const letters = [tree.start, tree.end, tree.expression]
      .flatMap((n) => identifiersIn(n))
      .filter((l) => !known.has(l));
    if (!letters.every((l) => defined.has(l))) return result;
  } catch {
    return result;
  }
  return {
    label: "Numerical",
    note: endless
      ? "No formula found, so the total itself is worked out. It is undefined where the sum does not settle."
      : "No formula found, so Desmos adds the terms.",
    plot: latex,
  };
}

/**
 * Σ in closed form by the summation engine (src/calculus/summation.ts), which
 * checks every answer against partial sums before it is shown. A finite sum
 * whose closed form was fitted, not derived, says so.
 */
function sumRow(latex: string, cfg: Config): CalculusResult {
  const refuse = (note: string): CalculusResult => ({
    label: "Undecided",
    note,
    plot: STAND_IN,
  });
  try {
    const tree = parseLatex(cfg, latex);
    if (tree.type !== "RepeatedOperator" || tree.name !== "Sum")
      return severalSums(tree, cfg) ?? refuse("This is not a sum.");
    const n = tree.index.symbol;
    const a = safeEvaluate(tree.start, {});
    if (!Number.isInteger(a))
      return refuse("The sum needs to start at a whole number.");
    const upper =
      tree.end.type === "Identifier" && tree.end.symbol === "infty"
        ? "infinity"
        : tree.end;
    const term = normsToAbs(implicitProducts(tree.expression, n));
    let answer;
    try {
      answer = sumInClosedForm(term, n, a, upper);
    } catch (error) {
      // No method for the whole term: summed part by part, each a
      // function of its own.
      const split = splitAndSum({ index: n, start: a, end: upper, term });
      if (!split) throw error;
      const parts = split.parts.map((part) =>
        mergedTree({ ...part, front: number(0) }, [])
      );
      return closedSums(
        cfg,
        parts.reduce((t, p) => add(t, p)),
        split
      );
    }
    const shown = toLatex(cfg, answer.value);
    const constant = !freeLetters(answer.value).length;
    return {
      label: constant && answer.proved ? "Exact" : "Symbolic",
      latex: shown,
      note: answer.proved
        ? `By ${answer.method}. Checked against the partial sums.`
        : `Found by fitting the first values (${answer.method}) and checked on thirty more; not proved.`,
      plot: forDesmos(shown),
      uses: answer.uses,
    };
  } catch (error) {
    return refuse(messageOf(error));
  }
}

// ---- integrals ---------------------------------------------------------

interface Found {
  value: Node;
  kind: "closed" | "series";
  uses: string[];
}

const SERIES_TERMS = 20;

/**
 * An antiderivative of `f` in `v`: elementary, then in special functions,
 * then a Taylor series about 0. Undefined when there is none of the three.
 */
function antiderivative(f: Node, v: string): Found | undefined {
  // A definite row asks twice, once for the antiderivative and once from
  // beyondAntiderivatives, and a refusal can take seconds to reach.
  const key = `${v}|${JSON.stringify(f)}`;
  if (FOUND.has(key)) return FOUND.get(key);
  const found = searchAntiderivative(f, v);
  if (FOUND.size > 64) FOUND.clear();
  FOUND.set(key, found);
  return found;
}

/** Antiderivatives already searched for, refusals included. */
const FOUND = new Map<string, Found | undefined>();

function searchAntiderivative(f: Node, v: string): Found | undefined {
  const closed = closedAntiderivative(f, v, 0);
  if (closed) return closed;
  // The series may be an elementary function the rules missed: its term
  // ratio read as a hypergeometric function, then checked by
  // differentiating it back.
  try {
    const recognised = elementaryFromSeries(f, v);
    // More points inside [−1, 1], where a polylogarithm is real.
    if (
      recognised &&
      differentiatesBack(recognised, f, v, [
        ...CHECK_POINTS,
        0.13,
        0.52,
        -0.21,
        -0.88,
        0.93,
      ]) === "agree"
    )
      return { value: recognised, kind: "closed", uses: [] };
  } catch {
    // On to the general form.
  }
  // No elementary function: the same series is still exact as a
  // generalized hypergeometric function, checked the same way.
  try {
    const general = hypergeometricFromSeries(f, v);
    if (general && differentiatesBack(general, f, v) === "agree") {
      const uses = [
        ...new Set(
          [...JSON.stringify(general).matchAll(/"symbol":"(hyp_\d\d)"/g)].map(
            (m) => m[1]
          )
        ),
      ];
      return { value: general, kind: "closed", uses };
    }
  } catch {
    // On to the series itself.
  }
  try {
    const series = seriesFallback(f, v, SERIES_TERMS);
    if (series) return { value: series.sum, kind: "series", uses: [] };
  } catch {
    // Nothing: numerical.
  }
  return undefined;
}

/**
 * How many inner substitutions deep a closed form is looked for: one
 * undoes a disguise, two a disguise inside a disguise; more is a search
 * that refuses slowly.
 */
const MAX_INNER_DEPTH = 2;

/**
 * How much work (nodes folded) the special-function search may do; the
 * inner-substitution search gets twice this. Shorter than the elementary
 * budget: these run after the rules have refused, and a row should still
 * answer within seconds.
 */
const SIDE_SEARCH_WORK = 12_000_000;

/**
 * A closed antiderivative: elementary, then in special functions, then by
 * an inner substitution (innerSubstitution.ts) whose integral in u is one
 * of those. Undefined when none of them finishes.
 */
function closedAntiderivative(
  f: Node,
  v: string,
  depth: number
): Found | undefined {
  try {
    const found = integrateWithMethod(f, v);
    if (differentiatesBack(found.value, f, v) !== "disagree")
      return { value: found.value, kind: "closed", uses: [] };
  } catch (error) {
    if (!(error instanceof IntegrationError)) return undefined;
  }
  try {
    const special = withIntegrationBudget(SIDE_SEARCH_WORK, () =>
      specialAntiderivative(f, v, (term) => {
        try {
          return integrate(term, v);
        } catch {
          return undefined;
        }
      })
    );
    if (special && differentiatesBack(special.value, f, v) !== "disagree")
      return { value: special.value, kind: "closed", uses: special.uses };
  } catch {
    // On to a substitution.
  }
  if (depth >= MAX_INNER_DEPTH) return undefined;
  return withIntegrationBudget<Found | undefined>(2 * SIDE_SEARCH_WORK, () => {
    let substitutions;
    try {
      substitutions = innerSubstitutions(f, v);
    } catch {
      return undefined;
    }
    for (const s of substitutions) {
      const inner = closedAntiderivative(s.integrand, s.name, depth + 1);
      if (!inner) continue;
      const value = fold(replaceIdentifier(inner.value, s.name, s.u));
      if (differentiatesBack(value, f, v) === "agree")
        return { value, kind: "closed", uses: inner.uses };
    }
    return undefined;
  });
}

/** The same with the first few terms written out, for reading. */
function seriesPartial(f: Node, v: string): Node | undefined {
  try {
    return seriesFallback(f, v, SERIES_TERMS)?.partial;
  } catch {
    return undefined;
  }
}

/** Stands for ∞ as a sum's end until the LaTeX is written. */
/**
 * A row of several Σ (and anything added to them): written as one Σ, the
 * indices shifted to a common power of x and the first terms peeled off
 * (sumMerge.ts), then summed, each Σ by its own method. Undefined when the
 * row holds no Σ.
 */
function severalSums(tree: Node, cfg: Config): CalculusResult | undefined {
  const read = sumPieces(tree, (t, n) => normsToAbs(implicitProducts(t, n)));
  if (!read) return undefined;
  const merged = mergeSums(read.pieces);
  const one = merged && mergedTree(merged, read.rest);
  const closed = sumPiecesClosed(read.pieces);
  if (!closed) {
    if (!one) return undefined;
    return {
      label: "Symbolic",
      latex: toLatex(cfg, one),
      note: "Written as one sum; no closed form for every part.",
      plot: STAND_IN,
    };
  }
  const value = fold(
    read.rest.reduce<Node>((total, r) => add(total, r), closed.value)
  );
  return closedSums(cfg, one ?? tree, { value, answers: closed.answers });
}

/** `sums = value`, labelled and drawn as a single sum's answer is. */
function closedSums(
  cfg: Config,
  sums: Node,
  closed: { value: Node; answers: SumAnswer[] }
): CalculusResult {
  const shown = toLatex(cfg, closed.value);
  const proved = closed.answers.every((a) => a.proved);
  const constant = !freeLetters(closed.value).length;
  return {
    label: constant && proved ? "Exact" : "Symbolic",
    latex: `${toLatex(cfg, sums)}=${shown}`,
    note: `Each sum by its own method (${[...new Set(closed.answers.map((a) => a.method))].join("; ")}), checked against the partial sums.`,
    plot: forDesmos(shown),
    uses: [...new Set(closed.answers.flatMap((a) => a.uses))],
  };
}

const ENDLESS = 987654321;

/**
 * The series as a formula, every Σ running to ∞ (Rafael, 2026-12-14: "show
 * the infinite series formula = first couple of terms"). Undefined when a
 * part is only a truncated series, which has no general term to show.
 */
function seriesFormula(cfg: Config, f: Node, v: string): string | undefined {
  try {
    const found = seriesFallback(f, v, SERIES_TERMS);
    if (!found || found.order !== undefined) return undefined;
    const end: Node = { type: "Constant", value: ENDLESS };
    const endless = (node: Node): Node =>
      node.type === "RepeatedOperator" && node.name === "Sum"
        ? { ...node, end }
        : node.type === "BinaryOperator"
          ? { ...node, left: endless(node.left), right: endless(node.right) }
          : node.type === "Negative"
            ? { ...node, arg: endless(node.arg) }
            : node;
    const latex = toLatex(cfg, endless(found.sum));
    if (!latex.includes(String(ENDLESS))) return undefined;
    return latex.split(`{${ENDLESS}}`).join(String.raw`{\infty}`);
  } catch {
    return undefined;
  }
}

/** A bound as the definite-integral theorems take it; undefined if not a number. */
function boundOf(cfg: Config, latex: string): Bound | undefined {
  const infinity = /^([+-])?\\infty$/.exec(latex.trim());
  if (infinity) return { kind: "infinite", sign: infinity[1] === "-" ? -1 : 1 };
  const node = parseLatex(cfg, latex);
  const value = safeEvaluate(node, {});
  return Number.isFinite(value) ? { kind: "finite", node, value } : undefined;
}

/**
 * The integrator for Feynman's technique: closed forms only, and xⁿ for a
 * symbolic n by the power rule, which the technique's numerical check
 * guards (feynman.ts).
 */
const feynmanIntegrator: Integrator = (f, v) =>
  assumingGenericExponents(() => {
    const found = antiderivative(f, v);
    return found?.kind === "closed" ? found.value : undefined;
  });

/**
 * Where u(x) goes at a bound, approached from inside the interval: its
 * value there, exactly as u(b), or its limit, finite or infinite.
 * Undefined when the numbers do not settle.
 */
function boundThrough(
  u: Node,
  x: string,
  b: Bound,
  inward: 1 | -1
): Bound | undefined {
  const at = (v: number) => evaluate(u, { [x]: v });
  if (b.kind === "finite") {
    const v = at(b.value);
    if (Number.isFinite(v) && Math.abs(v) < 1e9)
      return {
        kind: "finite",
        node: fold(replaceIdentifier(u, x, b.node)),
        value: v,
      };
  }
  const near =
    b.kind === "finite"
      ? [1e-6, 1e-9, 1e-12].map((e) => b.value + inward * e)
      : [1e4, 1e8, 1e12].map((e) => b.sign * e);
  const vs = near.map(at);
  // Overflow is itself the answer: e^x at x = 10⁴ is +∞ in floating point.
  if (
    vs.every((v) => !Number.isNaN(v)) &&
    vs.slice(1).every((v) => Math.abs(v) === Infinity) &&
    Math.sign(vs[1]) === Math.sign(vs[2])
  )
    return { kind: "infinite", sign: vs[2] > 0 ? 1 : -1 };
  if (!vs.every(Number.isFinite)) return undefined;
  const [, v2, v3] = vs;
  // Growing without bound: past 10 and still climbing at each step.
  if (
    Math.abs(v3) > 10 &&
    Math.abs(v3) > Math.abs(v2) + 1 &&
    Math.sign(v2) === Math.sign(v3)
  )
    return { kind: "infinite", sign: v3 > 0 ? 1 : -1 };
  // A finite limit at an infinite bound: recognised as a fraction of π.
  if (b.kind === "infinite" && Math.abs(v3 - v2) < 1e-9) {
    const node = piFraction(v3);
    if (node) return { kind: "finite", node, value: v3 };
  }
  return undefined;
}

/** v as p/q or (p/q)π with q ≤ 12, else undefined. */
function piFraction(v: number): Node | undefined {
  for (const [unit, tail] of [
    [1, undefined],
    [Math.PI, "pi"],
  ] as const) {
    for (let q = 1; q <= 12; q++) {
      const p = Math.round((v / unit) * q);
      if (Math.abs((v / unit) * q - p) < 1e-9) {
        const frac = divide(number(p), number(q));
        return fold(tail ? multiply(frac, id(tail)) : frac);
      }
    }
  }
  return undefined;
}

const boundValue = (b: Bound) =>
  b.kind === "finite" ? b.value : b.sign * Infinity;

/**
 * ∫_a^b f dx by an inner substitution (innerSubstitution.ts) whose integral
 * in u, between u(a) and u(b), a theorem settles: ∫₀^∞ arsinh⁴x/(1 + x²)
 * is ∫₀^∞ u⁴/cosh u by u = arsinh x.
 */
function substitutedTheorem(
  cfg: Config,
  f: Node,
  x: string,
  lower: Bound,
  upper: Bound
) {
  let found;
  try {
    found = innerSubstitutions(f, x);
  } catch {
    return undefined;
  }
  for (const s of found) {
    const a = boundThrough(s.u, x, lower, 1);
    const b = boundThrough(s.u, x, upper, -1);
    if (!a || !b) continue;
    const flipped = boundValue(a) > boundValue(b);
    let theorem;
    try {
      theorem = flipped
        ? theoremDefinite(s.integrand, s.name, b, a)
        : theoremDefinite(s.integrand, s.name, a, b);
    } catch {
      // One candidate's theorem failing says nothing about the next.
      continue;
    }
    if (!theorem) continue;
    const exact = flipped ? exactNegate(theorem.exact) : theorem.exact;
    return {
      ...theorem,
      exact,
      value: flipped ? -theorem.value : theorem.value,
      method: `Substituting u = ${latexToPlain(toLatex(cfg, s.u))}. ${theorem.method}`,
    };
  }
  return undefined;
}

/**
 * ∫_a^b of an integrand with bars, |h|: the interval cut where h changes
 * sign, found exactly (factorSignChanges), |h| read as h or −h on each
 * piece, and the pieces' exact values added (Rafael, 2026-12-10:
 * ∫_{−∞}^{∞} |erf(x)e^{−x²}| dx, which is √π/2). Each piece is the
 * fundamental theorem with its limits, so an infinite end or a singular
 * one is as for any integral. Undefined when a sign change cannot be
 * located exactly or a piece has no closed antiderivative.
 */
function byAbsolutePieces(
  cfg: Config,
  f: Node,
  variable: string,
  lower: Bound,
  upper: Bound
): CalculusResult | undefined {
  const bars: Node[] = [];
  visit(f, (n) => {
    if (n.type === "FunctionCall" && n.callee.symbol === "abs") bars.push(n);
  });
  if (bars.length === 0) return undefined;
  const at = (b: Bound) => (b.kind === "finite" ? b.value : b.sign * Infinity);
  const a = at(lower);
  const b = at(upper);
  if (!(a < b)) return undefined;
  const cuts: { node: Node; value: number }[] = [];
  for (const bar of bars) {
    if (bar.type !== "FunctionCall") return undefined;
    const changes = factorSignChanges(bar.args[0], variable);
    if (changes === undefined) return undefined;
    for (const c of changes)
      if (
        c.value > a &&
        c.value < b &&
        !cuts.some((k) => Math.abs(k.value - c.value) < 1e-12)
      )
        cuts.push(c);
  }
  cuts.sort((p, q) => p.value - q.value);
  const edges: Bound[] = [
    lower,
    ...cuts.map(
      (c): Bound => ({ kind: "finite", node: c.node, value: c.value })
    ),
    upper,
  ];
  // A point inside each piece, where the signs are read.
  const inside = (l: number, r: number) =>
    Number.isFinite(l) && Number.isFinite(r)
      ? (l + r) / 2
      : Number.isFinite(l)
        ? l + 1
        : Number.isFinite(r)
          ? r - 1
          : 0;
  let total = EXACT_ZERO;
  for (let i = 0; i + 1 < edges.length; i++) {
    const x0 = inside(at(edges[i]), at(edges[i + 1]));
    let piece = f;
    for (const bar of bars) {
      if (bar.type !== "FunctionCall") return undefined;
      const sign = Math.sign(evaluate(bar.args[0], { [variable]: x0 }));
      if (!(sign === 1 || sign === -1)) return undefined;
      piece = replaceSubtree(
        piece,
        bar,
        sign > 0 ? bar.args[0] : multiply(number(-1), bar.args[0])
      );
    }
    piece = fold(piece);
    const F = antiderivative(piece, variable);
    if (F?.kind !== "closed") return undefined;
    let result;
    try {
      result = definiteIntegral(
        piece,
        F.value,
        variable,
        edges[i],
        edges[i + 1]
      );
    } catch {
      return undefined;
    }
    if (result.exact === undefined) return undefined;
    total = exactAdd(total, result.exact);
  }
  // No note: the answer speaks for itself (Rafael, 2026-12-10).
  return {
    label: "Exact",
    latex: toLatex(cfg, exactNode(total)),
  };
}

/**
 * ∫_a^b f dx that no antiderivative finishes: a theorem about the interval
 * when f has no parameter (src/calculus/definiteTheorems.ts, which also has
 * the named results Feynman's technique proves), and Feynman's technique
 * itself when it has one. Undefined when neither settles it.
 */
function beyondAntiderivatives(
  body: string,
  layer: Layer,
  cfg: Config
): CalculusResult | undefined {
  const { variable } = layer;
  let f: Node;
  let lower: Bound | undefined;
  let upper: Bound | undefined;
  try {
    f = normsToAbs(implicitProducts(parseLatex(cfg, body), variable));
    lower = boundOf(cfg, layer.lower!);
    upper = boundOf(cfg, layer.upper!);
  } catch {
    return undefined;
  }
  if (!lower || !upper) return undefined;
  if (parametersOf(f, variable).length === 0) {
    const split = byAbsolutePieces(cfg, f, variable, lower, upper);
    if (split) return split;
    // The fundamental theorem with limits: F at an infinite bound, or at a
    // bound where F has no value (ln 0 in ∫₀¹ √x ln x), is its one-sided
    // limit there. Γ(4) = ∫₀^∞ x³e^{−x} = 6 this way.
    const F = antiderivative(f, variable);
    if (F?.kind === "closed") {
      try {
        const result = definiteIntegral(f, F.value, variable, lower, upper);
        if (result.exact !== undefined)
          return {
            label: "Exact",
            latex: toLatex(cfg, exactNode(result.exact)),
            note: result.improper
              ? "An improper integral: the antiderivative's limits at the ends."
              : undefined,
          };
        if (result.diverges !== undefined)
          return {
            label: "Exact",
            latex:
              result.diverges === 1
                ? "\\infty"
                : result.diverges === -1
                  ? "-\\infty"
                  : "\\text{diverges}",
            note: "The integral diverges.",
          };
      } catch {
        // Not settled by limits: the theorems below may still apply.
      }
    }
    let theorem;
    try {
      theorem =
        theoremDefinite(f, variable, lower, upper) ??
        substitutedTheorem(cfg, f, variable, lower, upper);
    } catch {
      return undefined;
    }
    if (!theorem) return undefined;
    return {
      label: "Exact",
      latex: toLatex(cfg, exactNode(theorem.exact)),
      note: theorem.proved
        ? theorem.method
        : `${theorem.method} The identity it rests on was checked at sample points.`,
    };
  }
  if (lower.kind !== "finite" || upper.kind !== "finite") return undefined;
  let found;
  try {
    found = byFeynman(f, variable, lower.node, upper.node, feynmanIntegrator);
  } catch {
    return undefined;
  }
  if (!found) return undefined;
  const p = found.parameter;
  return {
    label: "Symbolic",
    latex: toLatex(cfg, found.value),
    note: `By Feynman's technique: differentiated in ${p} under the integral sign, integrated in ${variable}, then integrated back in ${p} from ${p} = ${found.from}. Checked numerically at several values of ${p}.`,
  };
}

function integral(
  body: string,
  layers: readonly Layer[],
  cfg: Config,
  dims: 2 | 3
): CalculusResult {
  const unbounded = layers.filter((l) => l.lower === undefined);
  const definite = unbounded.length === 0;
  // Infinite bounds are left to Desmos, which integrates them numerically.
  const infinite = layers.some((l) =>
    [l.lower, l.upper].some((b) => b?.includes("\\infty"))
  );
  const numerical = (): CalculusResult => ({
    label: "Numerical",
    plot: definite ? undefined : numericPlot(body, layers, cfg, dims),
  });
  // One ∫ between bounds that no antiderivative finishes.
  const beyond = () =>
    layers.length === 1 && definite
      ? beyondAntiderivatives(body, layers[0], cfg)
      : undefined;
  if (infinite) return beyond() ?? numerical();
  // Bars between bounds: the pieces between sign changes, each exact, read
  // better than F(b) − F(a) with sgn(ln(1/e)) left in it.
  if (definite && layers.length === 1 && body.includes("\\left|")) {
    const pieces = beyond();
    if (pieces?.label === "Exact") return pieces;
  }

  let tree: Node;
  try {
    tree = parseLatex(cfg, body);
    for (const { variable } of layers) tree = implicitProducts(tree, variable);
    tree = normsToAbs(tree);
  } catch {
    return numerical();
  }
  const integrand = tree;

  let series = false;
  const uses = new Set<string>();
  let shown: Node | undefined;
  let formula: string | undefined;
  for (const layer of layers) {
    const found = antiderivative(tree, layer.variable);
    if (!found) return beyond() ?? numerical();
    if (found.kind === "series") {
      series = true;
      // One unbounded ∫ in series reads best as its first few terms.
      if (layers.length === 1 && !definite) {
        shown = seriesPartial(tree, layer.variable);
        formula = seriesFormula(cfg, tree, layer.variable);
      }
    }
    found.uses.forEach((u) => uses.add(u));
    if (layer.lower === undefined || layer.upper === undefined) {
      tree = found.value;
      continue;
    }
    let lower: Node, upper: Node;
    try {
      lower = parseLatex(cfg, layer.lower);
      upper = parseLatex(cfg, layer.upper);
    } catch {
      return numerical();
    }
    tree = zeroAtZero(
      fold(
        subtract(
          replaceIdentifier(found.value, layer.variable, upper),
          replaceIdentifier(found.value, layer.variable, lower)
        )
      )
    );
  }

  const constant = Number.isFinite(safeEvaluate(tree, {}));
  // F(b) − F(a) in its simplest exact form: sin 2π is 0, and
  // 3π/2 + sin(2π)/4 − 3π/4 − sin(π)/4 is 3π/4.
  if (definite && constant && !series) {
    tree = constantSteps(tree);
    const exact = exactConstant(tree);
    if (exact) tree = exactNode(exact);
    else {
      // F(b) − F(a) with no exact value is often F where it has none:
      // erf(√(−ln 0)) in ∫₀¹√(−ln t)dt, which a double evaluates to 1 and
      // which is no answer to show. Its one-sided limit is (Rafael,
      // 2026-12-08); the limits are taken where one ∫ allows it.
      const limited = beyond();
      if (limited && limited.label !== "Numerical") return limited;
    }
  }
  if (definite) {
    // A number from an antiderivative is right only where the integrand has
    // no pole between the bounds: compare with quadrature to be sure.
    if (constant) {
      const check = quadrature(integrand, layers, cfg);
      const value = safeEvaluate(tree, {});
      if (
        check === undefined ||
        Math.abs(check - value) > 1e-2 * Math.max(1, Math.abs(value))
      )
        return beyond() ?? numerical();
    } else if (!Number.isFinite(sampleAnywhere(tree)))
      return beyond() ?? numerical();
  }

  // Like terms gathered where that is shorter: (2x² + 1)erf(x)/4, not
  // erf(x)x²/2 − erf(x)/4 + erf(x)/2.
  if (!definite && !shown && unbounded.length) {
    const gathered = collectTerms(tree, unbounded[0].variable);
    if (gathered && toLatex(cfg, gathered).length < toLatex(cfg, tree).length)
      tree = gathered;
  }
  // A series between bounds is a long finite sum: its value reads better.
  const latex =
    series && definite && constant
      ? String.raw`\approx ${Number(safeEvaluate(tree, {}).toPrecision(10))}`
      : toLatex(cfg, shown ?? tree);
  const label: CalculusLabel = series
    ? "Series"
    : definite && constant
      ? "Exact"
      : "Symbolic";
  const result: CalculusResult = {
    label,
    latex: definite
      ? latex
      : shown
        ? String.raw`${formula ? `${formula}+${constantsOf(unbounded)}=` : ""}${latex}+\ldots+${constantsOf(unbounded)}`
        : `${latex}+${constantsOf(unbounded)}`,
  };
  if (uses.size) result.uses = [...uses];
  if (!definite) {
    // A series is drawn as the integral itself: any finite number of its
    // terms runs off to ±∞ a little way out (∫sin(x³)dx past |x| ≈ 2.6,
    // measured 2026-12-14), while the antiderivative stays bounded.
    const plot = series
      ? layers.length === 1
        ? quadraturePlot(body, layers[0], cfg, dims)
        : numericPlot(body, layers, cfg, dims)
      : plotFor(
          toLatex(cfg, tree),
          unbounded.map((l) => l.variable),
          dims
        );
    if (plot) result.plot = plot;
  }
  return result;
}

/**
 * The constants n integrations in one letter leave: C₁xⁿ⁻¹ + … + Cₙ, one
 * per integration, each integrated along with the rest. In different
 * letters, one C stands for whatever function of the others it is.
 */
function constantsOf(unbounded: readonly Layer[]): string {
  const n = unbounded.length;
  const v = unbounded[0]?.variable;
  if (n < 2 || unbounded.some((l) => l.variable !== v)) return "C";
  return Array.from({ length: n }, (_, i) => {
    const p = n - 1 - i;
    const x = p === 0 ? "" : p === 1 ? v : `${v}^{${p}}`;
    return `C_{${i + 1}}${x}`;
  }).join("+");
}

/**
 * ⌊c⌋, ⌈c⌉ and mod(a, b) at numbers, worked out: F(b) − F(a) for a
 * staircase or a periodic |g| has ⌊4⌋ and mod(2π, π/2) in it, which the
 * exact reader does not know. A whole number is taken only when the
 * argument folds to one; otherwise only when it is far from a step.
 */
function constantSteps(node: Node): Node {
  const walk = (n: Node): Node => {
    const inner = mapChildNodes(n, walk);
    if (inner.type !== "FunctionCall" || freeLetters(inner).length)
      return inner;
    const name = inner.callee.symbol;
    const floorOf = (arg: Node): Node | undefined => {
      const folded = fold(arg);
      if (folded.type === "Constant" && Number.isInteger(folded.value))
        return folded;
      const v = safeEvaluate(folded, {});
      if (!Number.isFinite(v) || Math.abs(v - Math.round(v)) < 1e-6)
        return undefined;
      return number(Math.floor(v));
    };
    if (name === "floor" && inner.args.length === 1)
      return floorOf(inner.args[0]) ?? inner;
    if (name === "ceil" && inner.args.length === 1) {
      const f = floorOf(negative(inner.args[0]));
      return f ? fold(negative(f)) : inner;
    }
    if (name === "mod" && inner.args.length === 2) {
      const [a, b] = inner.args;
      const f = floorOf(divide(a, b));
      return f ? fold(subtract(a, multiply(b, f))) : inner;
    }
    return inner;
  };
  return fold(walk(node));
}

/** Functions that vanish at 0, which the folder does not know. */
const ZERO_AT_ZERO = [
  "erf",
  "erfi",
  "Si",
  "Shi",
  "FresnelS",
  "FresnelC",
  "arcsin",
  "arctan",
  "sinh",
  "tanh",
];

/** erfi(0) − … read as − …: a bound of 0 leaves these behind. */
function zeroAtZero(node: Node): Node {
  let out = node;
  for (const name of ZERO_AT_ZERO)
    out = replaceSubtree(out, call(name, number(0)), number(0));
  return out === node ? node : fold(out);
}

/** A formula in free letters, as y = … on the plane and z = … in space. */
function plotFor(
  latex: string,
  letters: readonly string[],
  dims: 2 | 3
): string | undefined {
  const free = [...new Set(letters)];
  const axes = dims === 2 ? ["x"] : ["x", "y"];
  if (free.length > axes.length) return undefined;
  // Drawn in x (and y) whatever letters it was typed in.
  let out = latex;
  const keep = free.every((l) => axes.includes(l));
  if (!keep) {
    free.forEach((l, i) => (out = renameVariable(out, l, `q_{vrz${i}}`)));
    free.forEach((_, i) => (out = renameVariable(out, `q_{vrz${i}}`, axes[i])));
  }
  return `${dims === 2 ? "y" : "z"}=${forDesmos(out)}`;
}

/**
 * Desmos's own numerical integral in the row's place: each unbounded ∫ runs
 * from a point where the integrand is defined up to its letter.
 */
function numericPlot(
  body: string,
  layers: readonly Layer[],
  cfg: Config,
  dims: 2 | 3
): string | undefined {
  let inner = body;
  for (const [k, layer] of layers.entries()) {
    const dummy = DUMMIES[k];
    if (!dummy) return undefined;
    const from = layer.lower ?? String(startPoint(body, layer.variable, cfg));
    const to = layer.upper ?? layer.variable;
    inner = String.raw`\int_{${from}}^{${to}}${renameVariable(inner, layer.variable, dummy)}d${dummy}`;
  }
  return plotFor(
    inner,
    layers.filter((l) => l.lower === undefined).map((l) => l.variable),
    dims
  );
}

/** Five-point Gauss–Legendre on [0, 1]: nodes, then weights. */
const GL5_ON_01: readonly (readonly [number, number])[] = [
  [0.04691007703066802, 0.11846344252809454],
  [0.23076534494715845, 0.23931433524968324],
  [0.5, 0.28444444444444444],
  [0.7692346550528415, 0.23931433524968324],
  [0.953089922969332, 0.11846344252809454],
];
const QUADRATURE_PANELS = 300;

/**
 * One unbounded ∫ drawn as a fixed quadrature Desmos sums over lists:
 * 300 panels of five-point Gauss–Legendre from the start point to the
 * letter. Desmos's own ∫ with a variable bound hangs the page on an
 * oscillating integrand such as sin(t³) (measured 2026-12-14); this costs
 * 1500 evaluations a point and stays accurate while a panel holds less than
 * about one oscillation.
 */
function quadraturePlot(
  body: string,
  layer: Layer,
  cfg: Config,
  dims: 2 | 3
): string | undefined {
  const [dummy] = DUMMIES;
  const v = layer.variable;
  const from = String(startPoint(body, v, cfg));
  const inner = renameVariable(body, v, dummy);
  const n = QUADRATURE_PANELS;
  const span = String.raw`\left(${v}-${from}\right)`;
  const terms = GL5_ON_01.map(([node, weight]) => {
    const at = String.raw`\left(${from}+\frac{${span}\left(\left[0...${n - 1}\right]+${node}\right)}{${n}}\right)`;
    return String.raw`${weight}\operatorname{total}\left(${inner.split(dummy).join(at)}\right)`;
  });
  return plotFor(
    String.raw`\frac{${span}}{${n}}\left(${terms.join("+")}\right)`,
    [v],
    dims
  );
}

/** 0 unless the integrand is undefined there (1/x, ln x), then 1. */
function startPoint(body: string, variable: string, cfg: Config): number {
  try {
    const node = parseLatex(cfg, body);
    const value = evaluate(node, {
      ...parameters(node, variable),
      [variable]: 0,
    });
    return Number.isFinite(value) ? 0 : 1;
  } catch {
    return 0;
  }
}

function safeEvaluate(node: Node, bindings: Bindings): number {
  try {
    return evaluate(node, bindings);
  } catch {
    return NaN;
  }
}

/** The value at some ordinary point, to catch a result that is nowhere defined. */
function sampleAnywhere(node: Node): number {
  const free = freeLetters(node);
  for (const at of [0.37, 1.3, -0.81, 2.9]) {
    const value = safeEvaluate(
      node,
      Object.fromEntries(free.map((n, i) => [n, at + 0.11 * i]))
    );
    if (Number.isFinite(value)) return value;
  }
  return NaN;
}

/** Gauss–Legendre nodes and weights on [−1, 1], ten points. */
const GL_X = [
  0.1488743389816312, 0.4333953941292472, 0.6794095682990244,
  0.8650633666889845, 0.9739065285171717,
];
const GL_W = [
  0.2955242247147529, 0.2692667193099963, 0.219086362515982, 0.1494513491505806,
  0.0666713443086881,
];

/**
 * The integral by nested Gauss–Legendre quadrature, outermost first, each
 * inner bound evaluated at the outer letters. No end point is ever
 * evaluated, so ln x from 0 is fine; a pole inside makes it disagree.
 */
function quadrature(
  integrand: Node,
  layers: readonly Layer[],
  cfg: Config
): number | undefined {
  let bounds: { lower: Node; upper: Node; variable: string }[];
  try {
    bounds = [...layers].reverse().map((l) => ({
      variable: l.variable,
      lower: parseLatex(cfg, l.lower!),
      upper: parseLatex(cfg, l.upper!),
    }));
  } catch {
    return undefined;
  }
  const panels = [16, 6, 3][bounds.length - 1];
  if (panels === undefined) return undefined;
  const level = (i: number, b: Bindings): number => {
    if (i === bounds.length) return evaluate(integrand, b);
    const { lower, upper, variable } = bounds[i];
    const lo = evaluate(lower, b);
    const hi = evaluate(upper, b);
    const width = (hi - lo) / panels;
    let total = 0;
    for (let p = 0; p < panels; p++) {
      const mid = lo + (p + 0.5) * width;
      for (let j = 0; j < GL_X.length; j++)
        for (const s of [-1, 1]) {
          const at = mid + (s * GL_X[j] * width) / 2;
          total +=
            ((GL_W[j] * width) / 2) * level(i + 1, { ...b, [variable]: at });
        }
    }
    return total;
  };
  try {
    const value = level(0, {});
    return Number.isFinite(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ---- SymPy, where the engine gives up -------------------------------------

/**
 * The row's answer from SymPy, where the engine above gave up (Rafael,
 * 2026-12-14: "a hybrid so that sympy covers what we don't"): asked once
 * in the background, and `onAnswer` redraws when it comes. Only an answer
 * that checks numerically is shown, as with the engine's own, and with no
 * note saying where it came from (Rafael, 2026-12-14).
 * Undefined: nothing to add, the engine's result stands.
 */
export function withSympy(
  row: CalculusRow,
  result: CalculusResult,
  desmosConfig: Config,
  dims: 2 | 3,
  onAnswer: () => void
): CalculusResult | undefined {
  const gaveUp =
    result.label === "Numerical" ||
    result.label === "Undecided" ||
    result.label === "Series";
  if (!gaveUp) return undefined;
  const cfg = withFunctionNames(desmosConfig);
  let question: SympyQuestion | undefined;
  try {
    question = sympyQuestion(row, cfg);
  } catch {
    return undefined;
  }
  if (!question) return undefined;
  const asked = askSympy(question.request, onAnswer);
  if (!asked || asked.state !== "answered") return undefined;
  const answer = fold(asked.answer);
  if (!question.check(answer)) return undefined;
  const constant = !freeLetters(answer).length;
  const latex = toLatex(cfg, answer);
  if (question.request.op === "integrate" && !question.request.lower) {
    const plot = plotFor(latex, [question.request.var], dims);
    return {
      label: "Symbolic",
      latex: `${latex}+C`,
      ...(plot ? { plot } : {}),
    };
  }
  return {
    label: constant ? "Exact" : "Symbolic",
    latex,
    plot: result.plot ?? STAND_IN,
  };
}

interface SympyQuestion {
  request: SympyRequest;
  /** Whether SymPy's answer agrees with the row numerically. */
  check: (answer: Node) => boolean;
}

function sympyQuestion(
  row: CalculusRow,
  cfg: Config
): SympyQuestion | undefined {
  if (row.kind === "integral" && row.layers.length === 1) {
    const [layer] = row.layers;
    const v = layer.variable;
    const f = normsToAbs(implicitProducts(parseLatex(cfg, row.body), v));
    const expr = toSympyTree(f);
    if (!expr) return undefined;
    if (layer.lower === undefined || layer.upper === undefined)
      return {
        request: { op: "integrate", expr, var: v },
        check: (F) => differentiatesBack(F, f, v) === "agree",
      };
    const lower = parseLatex(cfg, layer.lower);
    const upper = parseLatex(cfg, layer.upper);
    const lo = toSympyTree(lower);
    const hi = toSympyTree(upper);
    if (!lo || !hi) return undefined;
    return {
      request: { op: "integrate", expr, var: v, lower: lo, upper: hi },
      check: (value) => {
        const exact = safeEvaluate(value, {});
        const numeric = numericIntegral(
          f,
          v,
          safeEvaluate(lower, {}),
          safeEvaluate(upper, {})
        );
        return (
          Number.isFinite(exact) &&
          numeric !== undefined &&
          Math.abs(exact - numeric) <= 1e-6 * Math.max(1, Math.abs(exact))
        );
      },
    };
  }
  if (row.kind === "limit") {
    if (row.defines !== undefined) return undefined;
    const typed = row.body
      .replace(/\\left\\lfloor/g, String.raw`\operatorname{floor}\left(`)
      .replace(/\\right\\rfloor/g, String.raw`\right)`)
      .replace(/\\left\\lceil/g, String.raw`\operatorname{ceil}\left(`)
      .replace(/\\right\\rceil/g, String.raw`\right)`);
    const v = row.variable;
    const f = normsToAbs(implicitProducts(parseLatex(cfg, typed), v));
    const expr = toSympyTree(f);
    const infinity = /^([+-])?\\infty$/.exec(row.to);
    const toNode = infinity
      ? infinity[1] === "-"
        ? negative(id("infty"))
        : id("infty")
      : parseLatex(cfg, row.to);
    const to = toSympyTree(toNode);
    if (!expr || !to) return undefined;
    const side = row.side === "left" ? "-" : row.side === "right" ? "+" : "+-";
    const a = infinity
      ? infinity[1] === "-"
        ? -Infinity
        : Infinity
      : safeEvaluate(toNode, {});
    return {
      request: { op: "limit", expr, var: v, to, side },
      check: (value) => limitChecks(f, v, a, row.side, value),
    };
  }
  if (row.kind === "sum") {
    const tree = parseLatex(cfg, row.latex);
    if (tree.type !== "RepeatedOperator" || tree.name !== "Sum")
      return undefined;
    const n = tree.index.symbol;
    const term = normsToAbs(implicitProducts(tree.expression, n));
    const expr = toSympyTree(term);
    const lower = toSympyTree(tree.start);
    const upper = toSympyTree(tree.end);
    if (!expr || !lower || !upper) return undefined;
    const start = safeEvaluate(tree.start, {});
    const end =
      tree.end.type === "Identifier" && tree.end.symbol === "infty"
        ? Infinity
        : safeEvaluate(tree.end, {});
    return {
      request: { op: "sum", expr, var: n, lower, upper },
      check: (value) => sumChecks(term, n, start, end, value),
    };
  }
  return undefined;
}

/**
 * ∫ₐᵇ f by Gauss–Legendre panels, the infinite ends mapped in by
 * x = a + t/(1 − t): a check, not an answer.
 */
function numericIntegral(
  f: Node,
  v: string,
  a: number,
  b: number
): number | undefined {
  if (Number.isNaN(a) || Number.isNaN(b)) return undefined;
  if (a > b) {
    const flipped = numericIntegral(f, v, b, a);
    return flipped === undefined ? undefined : -flipped;
  }
  const X = [
    0.1834346424956498, 0.525532409916329, 0.7966664774136267,
    0.9602898564975363,
  ];
  const W = [
    0.362683783378362, 0.3137066458778873, 0.2223810344533745,
    0.1012285362903763,
  ];
  // x(t) on t ∈ [0, 1] and dx/dt.
  let map: (t: number) => [number, number];
  if (Number.isFinite(a) && Number.isFinite(b))
    map = (t) => [a + (b - a) * t, b - a];
  else if (Number.isFinite(a)) map = (t) => [a + t / (1 - t), 1 / (1 - t) ** 2];
  else if (Number.isFinite(b)) map = (t) => [b - (1 - t) / t, 1 / t ** 2];
  else
    map = (t) => {
      const s = 2 * t - 1;
      return [s / (1 - s * s), (2 * (1 + s * s)) / (1 - s * s) ** 2];
    };
  const value = (panels: number) => {
    let total = 0;
    for (let p = 0; p < panels; p++) {
      const mid = (p + 0.5) / panels;
      for (let i = 0; i < 4; i++)
        for (const s of [-1, 1]) {
          const t = mid + (s * X[i]) / (2 * panels);
          const [x, dx] = map(t);
          const y = safeEvaluate(f, { [v]: x }) * dx;
          if (!Number.isFinite(y)) return NaN;
          total += (W[i] * y) / (2 * panels);
        }
    }
    return total;
  };
  const coarse = value(256);
  const fine = value(512);
  if (!Number.isFinite(fine)) return undefined;
  // Agreement between the two is what makes it a check.
  return Math.abs(coarse - fine) <= 1e-7 * Math.max(1, Math.abs(fine))
    ? fine
    : undefined;
}

function limitChecks(
  f: Node,
  v: string,
  a: number,
  side: "both" | "left" | "right",
  value: Node
): boolean {
  const target =
    value.type === "Identifier" && value.symbol === "infty"
      ? Infinity
      : value.type === "Negative" &&
          value.arg.type === "Identifier" &&
          value.arg.symbol === "infty"
        ? -Infinity
        : safeEvaluate(value, {});
  if (Number.isNaN(target)) return false;
  const sides = side === "both" ? [-1, 1] : side === "left" ? [-1] : [1];
  for (const s of Number.isFinite(a) ? sides : [Math.sign(a)]) {
    const points = [1e-3, 1e-4, 1e-5, 1e-6].map((h) =>
      Number.isFinite(a) ? a + s * h * Math.max(1, Math.abs(a)) : s / h ** 2
    );
    const values = points.map((x) => safeEvaluate(f, { [v]: x }));
    if (values.some((y) => Number.isNaN(y))) return false;
    if (!Number.isFinite(target)) {
      // Growing past every bound, the right way.
      if (
        !values.every(
          (y, i) =>
            i === 0 ||
            (Math.sign(y) === Math.sign(target) &&
              Math.abs(y) >= Math.abs(values[i - 1]))
        )
      )
        return false;
      continue;
    }
    const errors = values.map((y) => Math.abs(y - target));
    const last = errors[errors.length - 1];
    if (last > 1e-3 * Math.max(1, Math.abs(target)) || last > errors[0] + 1e-12)
      return false;
  }
  return true;
}

function sumChecks(
  term: Node,
  n: string,
  start: number,
  end: number,
  value: Node
): boolean {
  const target = safeEvaluate(value, {});
  if (!Number.isFinite(target) || !Number.isInteger(start)) return false;
  const partial = (N: number) => {
    let total = 0;
    for (let k = start; k <= N; k++) total += safeEvaluate(term, { [n]: k });
    return total;
  };
  if (Number.isFinite(end))
    return (
      Math.abs(partial(end) - target) <= 1e-9 * Math.max(1, Math.abs(target))
    );
  const near = Math.abs(partial(start + 20000) - target);
  const nearer = Math.abs(partial(start + 40000) - target);
  return (
    Number.isFinite(near) &&
    nearer <= 1e-3 * Math.max(1, Math.abs(target)) &&
    nearer <= near + 1e-12
  );
}
