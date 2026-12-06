/**
 * Derivatives and antiderivatives typed straight into rows (Rafael's
 * notation, 2026-12-06): with f(x) = … defined, f′(x), d/dx f(x) and df/dx
 * show the simplified symbolic derivative under the row, and an integral
 * without bounds, ∫ x cos x dx, shows its antiderivative.
 *
 * The answers come from Physics Lab's own engines: the differentiator, whose
 * every step is a rule, and the integrator, whose answer is differentiated
 * back on sample points before it is shown. An antiderivative that does not
 * check is never shown.
 *
 * Every row draws, whether or not a formula is found (Rafael, 2026-12-05):
 *   f′(x), d/dx f(x)   Desmos draws these itself;
 *   df/dx              Desmos refuses it alone, so it is drawn as f′(x);
 *   ∫ f dx             the antiderivative with C = 0 when one is found, and
 *                      otherwise Desmos's own ∫ₐˣ f(t) dt, numerically.
 */
import { parseLatex, type Config } from "../../../text-mode-core";
import { differentiate } from "../../calculus/differentiate";
import {
  describeMethod,
  implicitProducts,
  integrateWithMethod,
  IntegrationError,
  NonElementaryError,
} from "../../calculus/integrate";
import {
  compareOnSamples,
  evaluate,
  identifiersIn,
  normsToAbs,
  toLatex,
  type Bindings,
  type Node,
} from "../../symbolic";
import { groupEnd, renameVariable } from "./syntax";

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
  | { kind: "derivativeOf"; body: string }
  /** ∫ … dx without bounds. */
  | { kind: "antiderivative"; integrand: string; variable: string };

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
/** An integral whose bound boxes are empty or absent, ending in d and a letter. */
const UNBOUNDED =
  /^\\int(?:_\{\s*\}\^\{\s*\}|\^\{\s*\}_\{\s*\}|\s)?(?![_^])(.+?)(?:\\[,;: ]|\s)*d([a-z])$/;

/** What a row asks for, if it is a derivative or an unbounded integral. */
export function readCalculusRow(raw: string): CalculusRow | undefined {
  const latex = raw.trim();
  let m = PRIMES.exec(latex);
  if (m)
    return { kind: "derivative", fn: m[1], order: m[2].length, native: true };
  if ((m = D_DX_CALL.exec(latex)))
    return { kind: "derivative", fn: m[1], order: 1, native: true };
  if ((m = DF_DX.exec(latex)))
    return { kind: "derivative", fn: m[1], order: 1, native: false };
  if ((m = D2F_DX2.exec(latex)))
    return { kind: "derivative", fn: m[1], order: 2, native: false };
  if ((m = D_DX.exec(latex))) return { kind: "derivativeOf", body: m[1] };
  if ((m = UNBOUNDED.exec(latex)) && m[1].trim() !== "")
    return { kind: "antiderivative", integrand: m[1].trim(), variable: m[2] };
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

export interface CalculusResult {
  label: "Derivative" | "Antiderivative";
  /** The answer, as LaTeX; absent when none was found. */
  latex?: string;
  /** Why it is right, or why there is none. */
  note: string;
  /** What Desmos draws in the row's place; absent when it draws the row. */
  plot?: string;
}

/** Points to differentiate back on, out to ±1000 so far domains are reached. */
const CHECK_POINTS = [
  0.31, 0.77, 1.4, 2.3, 3.7, -0.6, -2.9, 7.3, 13.1, 27.9, 55.5, 104.2, 210.7,
  509.3, -12.7, -55.1, -230.9, -745.3,
];
const CONSTANTS = new Set(["pi", "e", "tau", "infty"]);

/** Bindings for every other letter: a slider's value is not needed to check. */
function parameters(node: Node, variable: string): Bindings {
  return Object.fromEntries(
    identifiersIn(node)
      .filter((n) => n !== variable && !CONSTANTS.has(n))
      .map((n, i) => [n, 1.3 + 0.4 * i])
  );
}

/** Whether F′ = f on the sample points, by a central difference. */
export function differentiatesBack(F: Node, f: Node, variable: string) {
  const fixed = parameters(f, variable);
  return compareOnSamples(
    (b) => {
      const x = b[variable];
      const h = 1e-5 * Math.max(1, Math.abs(x));
      return (
        (evaluate(F, { ...b, [variable]: x + h }) -
          evaluate(F, { ...b, [variable]: x - h })) /
        (2 * h)
      );
    },
    (b) => evaluate(f, b),
    CHECK_POINTS.map((x) => ({ ...fixed, [variable]: x })),
    1e-3,
    4
  ).verdict;
}

/** The plugin's integration letter: Desmos refuses ∫ over a defined name. */
const DUMMY = "t_{vri}";

function derivativeOf(
  cfg: Config,
  body: string,
  variable: string,
  order: number
): string {
  let tree = implicitProducts(parseLatex(cfg, body), variable);
  for (let k = 0; k < order; k++)
    tree = differentiate(cfg, tree, variable).result;
  return toLatex(cfg, tree);
}

/**
 * Desmos's own names for the functions it knows. The config read from
 * Desmos's editor lists only its auto-commands (π, √ …), so without these
 * the answers come out as \operatorname{sin}\left(x\right) where Desmos
 * writes \sin\left(x\right).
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

function withFunctionNames(cfg: Config): Config {
  return {
    ...cfg,
    commandNames: new Set([...cfg.commandNames, ...FUNCTION_NAMES]),
  };
}

/**
 * An answer as a Desmos row accepts it: Desmos refuses ln|x| ("use
 * parentheses around the argument"), so the plotted copy reads ln(|x|).
 */
export function forDesmos(latex: string): string {
  let out = latex;
  for (let i = out.indexOf("\\ln\\left|"); i >= 0; ) {
    const open = i + "\\ln".length;
    const end = groupEnd(out, open);
    if (end < 0) break;
    out =
      out.slice(0, open) +
      String.raw`\left(${out.slice(open, end)}\right)` +
      out.slice(end);
    i = out.indexOf("\\ln\\left|", end);
  }
  return out;
}

export function workOutCalculus(
  row: CalculusRow,
  definitions: Definitions,
  desmosConfig: Config
): CalculusResult {
  const cfg = withFunctionNames(desmosConfig);
  if (row.kind === "derivativeOf") {
    try {
      return {
        label: "Derivative",
        latex: derivativeOf(cfg, row.body, "x", 1),
        note: "Proved: each step one differentiation rule.",
      };
    } catch (error) {
      return { label: "Derivative", note: messageOf(error) };
    }
  }
  if (row.kind === "derivative") {
    const primes = "'".repeat(row.order);
    // Desmos's own f′(x) draws every df/dx, formula or not.
    const plot = row.native
      ? undefined
      : String.raw`y=${row.fn}${primes}\left(x\right)`;
    const definition = definitions.get(row.fn);
    if (!definition)
      return {
        label: "Derivative",
        note: `Define ${row.fn}(x) = … in a row to see its derivative.`,
        plot,
      };
    try {
      const body = renameVariable(definition.body, definition.variable, "x");
      return {
        label: "Derivative",
        latex: derivativeOf(cfg, body, "x", row.order),
        note: "Proved: each step one differentiation rule.",
        plot,
      };
    } catch (error) {
      return { label: "Derivative", note: messageOf(error), plot };
    }
  }
  return antiderivative(row.integrand, row.variable, cfg);
}

function antiderivative(
  integrandLatex: string,
  variable: string,
  cfg: Config
): CalculusResult {
  // Drawn in x whatever letter it was typed in.
  const inX = (latex: string) => renameVariable(latex, variable, "x");
  let integrand: Node | undefined;
  let why = "";
  try {
    integrand = normsToAbs(
      implicitProducts(parseLatex(cfg, integrandLatex), variable)
    );
    const found = integrateWithMethod(integrand, variable);
    const checked = differentiatesBack(found.value, integrand, variable);
    // An answer that does not differentiate back is wrong somewhere.
    if (checked === "disagree")
      why =
        "An antiderivative was found, but it does not differentiate back to the integrand, so it is not shown.";
    else {
      const F = toLatex(cfg, found.value);
      return {
        label: "Antiderivative",
        latex: `${F}+C`,
        note:
          (checked === "agree"
            ? "Proved, checked by differentiating back. "
            : "Proved; no sample point to check it on. ") +
          `${sentence(describeMethod(found.techniques))} Drawn with C = 0.`,
        plot: `y=${forDesmos(inX(F))}`,
      };
    }
  } catch (error) {
    if (!(error instanceof IntegrationError)) why = messageOf(error);
    else
      why =
        error instanceof NonElementaryError
          ? `No elementary antiderivative (it needs ${error.special}).`
          : error.message;
  }
  // No formula: Desmos integrates it numerically, from a point where the
  // integrand is defined, so the curve is always there.
  const from = startPoint(integrand, variable);
  const t = renameVariable(integrandLatex, variable, DUMMY);
  return {
    label: "Antiderivative",
    note: `${why} Drawn numerically: the area from ${from} to x.`,
    plot: String.raw`y=\int_{${from}}^{x}${t}d${DUMMY}`,
  };
}

/** 0 unless the integrand is undefined there (1/x, ln x), then 1. */
function startPoint(integrand: Node | undefined, variable: string): number {
  if (!integrand) return 0;
  try {
    const value = evaluate(integrand, {
      ...parameters(integrand, variable),
      [variable]: 0,
    });
    return Number.isFinite(value) ? 0 : 1;
  } catch {
    return 0;
  }
}

/** A phrase ended as a sentence: "Integration by parts" gets its full stop. */
function sentence(text: string): string {
  const t = text.trim();
  return t === "" || /[.!?]$/.test(t) ? t : `${t}.`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
