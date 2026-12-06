/**
 * The notation mock-up's engine: the real differentiator and LaTeX emitter
 * from src/, and the two things the mock-up is for.
 *
 * 1. `toDesmos`: a row written in textbook notation (⌊x⌋, (n k), sin⁻¹x,
 *    Aᵀ, ∂f/∂x, ∇f …) turned into what Desmos's evaluator accepts. Desmos's
 *    editor shows these symbols as plain Unicode characters (measured
 *    2026-12-06: `\partial`, `\nabla`, `\lfloor` draw an empty row, but ∂,
 *    ∇ and ⌊ typed into the LaTeX draw as they should), so the row keeps
 *    the textbook form and only the evaluator sees the translation.
 * 2. `vectorCalculus`: ∂ and ∇ worked out symbolically.
 */
import {
  buildConfigFromGlobals,
  parseLatex,
  type Config,
} from "../../../text-mode-core";
import { differentiate, fold, toLatex, type Node } from "../../../src/symbolic";
import { withFunctionNames } from "../../../src/plugins/vector-rows/calculus";

export * from "../calculus-tab/engine";

let cfg: Config;

export function initNotation(Desmos: unknown, calc: unknown) {
  cfg = withFunctionNames(buildConfigFromGlobals(Desmos, calc));
}

// ---- textbook notation to Desmos ------------------------------------------

/** The index just past a balanced {…} starting at `at`. */
function braceEnd(s: string, at: number): number {
  let depth = 0;
  for (let i = at; i < s.length; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i + 1;
  }
  return -1;
}

/** ⌊…⌋ and ⌈…⌉, innermost first, as Desmos's floor and ceil. */
function brackets(s: string, open: string, close: string, name: string) {
  for (let guard = 0; guard < 50; guard++) {
    const end = s.indexOf(close);
    if (end < 0) return s;
    const start = s.lastIndexOf(open, end);
    if (start < 0) return s;
    s =
      s.slice(0, start) +
      String.raw`\operatorname{${name}}\left(${s.slice(start + 1, end)}\right)` +
      s.slice(end + 1);
  }
  return s;
}

/** \cmd{a}{b} → replace(a, b), every occurrence. */
function twoArgs(
  s: string,
  cmd: string,
  replace: (a: string, b: string) => string
) {
  for (let i = s.indexOf(cmd); i >= 0; i = s.indexOf(cmd)) {
    const a0 = i + cmd.length;
    const a1 = braceEnd(s, a0);
    const b1 = a1 < 0 ? -1 : braceEnd(s, a1);
    if (b1 < 0) return s;
    s =
      s.slice(0, i) +
      replace(s.slice(a0 + 1, a1 - 1), s.slice(a1 + 1, b1 - 1)) +
      s.slice(b1);
  }
  return s;
}

const TRIG = ["sin", "cos", "tan", "sec", "csc", "cot"];
const HYP = ["sinh", "cosh", "tanh", "sech", "csch", "coth"];
const OPERAND = String.raw`(\\left\(.*?\\right\)|[A-Za-z0-9.]+(?:_\{[^{}]*\})?)`;

/** The names the plugins add, written as a textbook writes them. */
export const SPECIAL_SPELLINGS: [textbook: string, desmos: string][] = [
  [String.raw`\operatorname{B}\left(`, String.raw`\operatorname{Beta}\left(`],
  [
    String.raw`\operatorname{S}\left(`,
    String.raw`\operatorname{FresnelS}\left(`,
  ],
  [
    String.raw`\operatorname{C}\left(`,
    String.raw`\operatorname{FresnelC}\left(`,
  ],
  [
    String.raw`\operatorname{K}\left(`,
    String.raw`\operatorname{EllipticK}\left(`,
  ],
];

export function toDesmos(
  latex: string,
  matrices: ReadonlySet<string> = new Set()
): string {
  let s = latex;
  s = brackets(s, "⌊", "⌋", "floor");
  s = brackets(s, "⌈", "⌉", "ceil");
  // sgn x and tr A, bare, as textbooks write them: Desmos wants (…).
  s = s.replace(
    /\\operatorname\{(sgn|tr)\}([A-Za-z0-9](?:_\{[^{}]*\})?)/g,
    (_m, f, arg) => String.raw`\operatorname{${f}}\left(${arg}\right)`
  );
  s = s.replace(/\\operatorname\{sgn\}/g, String.raw`\operatorname{sign}`);
  s = twoArgs(
    s,
    "\\binom",
    (n, k) => String.raw`\operatorname{nCr}\left(${n},${k}\right)`
  );
  s = s.replace(
    /\{\}_\{([^{}]*)\}([PC])_\{([^{}]*)\}/g,
    (_m, n, which, k) =>
      String.raw`\operatorname{n${which}r}\left(${n},${k}\right)`
  );
  for (const f of HYP)
    s = s
      .split(String.raw`\operatorname{${f}}^{-1}`)
      .join(String.raw`\operatorname{arc${f}}`)
      .split(String.raw`\${f}^{-1}`)
      .join(String.raw`\operatorname{arc${f}}`);
  for (const f of TRIG)
    s = s.split(String.raw`\${f}^{-1}`).join(String.raw`\arc${f}`);
  s = s.replace(
    new RegExp(OPERAND + String.raw`\\operatorname\{mod\}` + OPERAND, "g"),
    (_m, a, b) => String.raw`\operatorname{mod}\left(${a},${b}\right)`
  );
  s = s.replace(/\\operatorname\{tr\}/g, String.raw`\operatorname{trace}`);
  for (const name of matrices) {
    s = s
      .split(`${name}^{T}`)
      .join(String.raw`\operatorname{transpose}\left(${name}\right)`)
      .split(`${name}^{⊤}`)
      .join(String.raw`\operatorname{transpose}\left(${name}\right)`)
      .split(`${name}^{-1}`)
      .join(String.raw`\operatorname{inv}\left(${name}\right)`);
  }
  for (const [book, desmos] of SPECIAL_SPELLINGS)
    s = s.split(book).join(desmos);
  // J_ν(x) → BesselJ(ν, x)
  s = s.replace(
    /J_\{([^{}]*)\}\\left\(/g,
    (_m, nu) => String.raw`\operatorname{BesselJ}\left(${nu},`
  );
  return s;
}

// ---- ∂ and ∇ ----------------------------------------------------------------

export type Answer =
  | { kind: "scalar"; latex: string; desmos: string }
  | { kind: "vector"; latex: string; parts: string[] }
  | { kind: "error"; message: string };

/** A body in x and y, with defined functions already substituted. */
function d(body: string, ...vars: string[]): Node {
  let tree = parseLatex(cfg, body);
  for (const v of vars) tree = differentiate(tree, v);
  return fold(tree);
}

const emit = (n: Node) => toLatex(cfg, n);

/**
 * What a ∂ or ∇ row asks for, worked out. `defs` maps f to its body in x, y
 * and F to its two components.
 */
export function vectorCalculus(
  latex: string,
  scalars: ReadonlyMap<string, string>,
  fields: ReadonlyMap<string, [string, string]>
): Answer | undefined {
  const s = latex.replace(/\s+/g, "");
  const FN = String.raw`([A-Za-z](?:_\{[A-Za-z0-9]+\})?)`;
  const VAR = "([xyz])";
  let m: RegExpExecArray | null;
  const scalar = (name: string) => {
    const body = scalars.get(name);
    if (body === undefined) throw new Error(`Define ${name}(x,y) = … first.`);
    return body;
  };
  const field = (name: string) => {
    const parts = fields.get(name);
    if (parts === undefined)
      throw new Error(`Define the field ${name}(x,y) = ⟨…⟩ first.`);
    return parts;
  };
  const one = (n: Node): Answer => {
    const l = emit(n);
    return { kind: "scalar", latex: l, desmos: l };
  };
  try {
    // ∂f/∂x
    if ((m = new RegExp(`^\\\\frac\\{∂${FN}\\}\\{∂${VAR}\\}$`).exec(s)))
      return one(d(scalar(m[1]), m[2]));
    // ∂²f/∂x², ∂²f/∂x∂y
    if (
      (m = new RegExp(
        `^\\\\frac\\{∂\\^\\{2\\}${FN}\\}\\{∂${VAR}(?:\\^\\{2\\}|∂${VAR})\\}$`
      ).exec(s))
    )
      return one(d(scalar(m[1]), m[3] ?? m[2], m[2]));
    // ∂/∂x (expression)
    if ((m = new RegExp(`^\\\\frac\\{∂\\}\\{∂${VAR}\\}(.+)$`).exec(s)))
      return one(d(m[2], m[1]));
    // ∇²f
    if ((m = new RegExp(`^∇\\^\\{2\\}${FN}$`).exec(s))) {
      const f = scalar(m[1]);
      return one(
        fold(parseLatex(cfg, `${emit(d(f, "x", "x"))}+${emit(d(f, "y", "y"))}`))
      );
    }
    const ARROW = String.raw`\\overrightarrow\{${FN}\}`;
    // ∇·F
    if ((m = new RegExp(`^∇\\\\cdot${ARROW}$`).exec(s))) {
      const [P, Q] = field(m[1]);
      return one(
        fold(parseLatex(cfg, `${emit(d(P, "x"))}+${emit(d(Q, "y"))}`))
      );
    }
    // ∇×F, in the plane its k̂ component
    if ((m = new RegExp(`^∇\\\\times${ARROW}$`).exec(s))) {
      const [P, Q] = field(m[1]);
      return one(
        fold(parseLatex(cfg, `${emit(d(Q, "x"))}-${emit(d(P, "y"))}`))
      );
    }
    // ∇f
    if ((m = new RegExp(`^∇${FN}$`).exec(s))) {
      const f = scalar(m[1]);
      const parts = [emit(d(f, "x")), emit(d(f, "y"))];
      return {
        kind: "vector",
        latex: String.raw`\left\langle ${parts[0]},${parts[1]}\right\rangle`,
        parts,
      };
    }
  } catch (error) {
    return {
      kind: "error",
      message: error instanceof Error ? error.message : String(error),
    };
  }
  return undefined;
}
