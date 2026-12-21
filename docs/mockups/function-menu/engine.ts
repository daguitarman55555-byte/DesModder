/**
 * The function menu mock-up's engine (Rafael, 2026-12-07: "a function menu
 * that shows how to type each function and variable, all the special
 * functions, and a graph when hovering"). Everything here comes from the
 * real catalogue in src/: the names, the notation, the domains, the
 * evaluators that draw the hover graphs, and the Desmos definitions that
 * make an inserted row work.
 */
import {
  ensureSpecialFunctions,
  SPECIAL_FUNCTIONS,
  withSpecialFunctionNames,
  type SpecialFunction,
} from "../../../src/symbolic";
import { useNotation } from "../../../src/symbolic/notationInstall";
import { useSpecialFunctions } from "../../../src/symbolic/graphInstall";
import { toTextbook } from "../../../src/symbolic/variableSubscripts";

/**
 * The calculator set up as the extension sets up Desmos (Rafael,
 * 2026-12-21: inserted rows showed BesselJ(2, x), not J₂(x)): the library
 * defined out of sight, the names typeable, and the notation layer, so rows
 * draw J_n(x), β(a, b) and ₚF_q and typed textbook forms evaluate. Once per
 * page, as in the extension.
 */
export function extension(calc: unknown) {
  type C = Parameters<typeof useNotation>[1];
  useSpecialFunctions("function-menu", calc as C);
  useNotation("function-menu", calc as C);
}
export { toTextbook };

export interface MenuEntry {
  symbol: string;
  name: string;
  category: string;
  /** The textbook form, as LaTeX: J_{n}\left(x\right). */
  textbook: string;
  /** What to type, key by key: J_n(x). */
  keys: string;
  /** A row Desmos evaluates: the evaluator's name, with sample orders. */
  example?: string;
  /** The textbook form with #1, #2 … for the arguments. */
  template?: string;
  /** The call alone, over the textbook's letters, to type into a row. */
  call?: string;
  /** The name a row calls: \operatorname{BesselJ}. */
  callee?: string;
  /** The same, in the textbook form a row shows with the extension. */
  exampleTextbook?: string;
  domain?: string;
  arity: number;
  /** The arguments held fixed in the preview, all but `vary`. */
  fixed: number[];
  /** The argument the preview runs along: the last, or sn(u, m)'s u. */
  vary: number;
  /** A sequence: its last argument is a whole number, drawn as dots. */
  discrete: boolean;
}

const CATEGORIES: [RegExp, string][] = [
  [
    /^(Gamma|Gamma_r|Beta|Gamma_inc|gamma_inc|psi|Polygamma|Poch)$/,
    "Gamma family",
  ],
  [
    /^(zeta|HurwitzZeta|Li_\d|PolyLog|Ti_2|InvTanInt|LegendreChi)$/,
    "Zeta and polylogarithms",
  ],
  [
    /^(erf|erfc|erfi|Si|Ci|Shi|Chi|Ei|li|ExpIntE|FresnelS|FresnelC)$/,
    "Error and exponential integrals",
  ],
  [/^(Bessel|Sph|Ai|Bi|Aip|Bip|Struve)/, "Bessel, Airy and Struve"],
  [
    /^(LegendreP|LegendreQ|AssocLegendre|JacobiP|Chebyshev|Hermite|LaguerreL|GegenbauerC|BernoulliB|ParabolicD)/,
    "Orthogonal polynomials",
  ],
  [/^(EllipticK|sn|cn|dn|JacobiTheta)$/, "Elliptic functions"],
  [/^(W_0|LambertW|E_ML)$/, "Lambert W and Mittag-Leffler"],
  [/^(BernoulliNum|EulerNum|Catalan|Harmonic|Lucas|Fib)$/, "Number sequences"],
];

function categoryOf(symbol: string): string {
  for (const [pattern, name] of CATEGORIES)
    if (pattern.test(symbol)) return name;
  return "Other";
}

/** The parameters a definition is written over: (n,x) of BesselY(n,x)=…. */
function parametersOf(f: SpecialFunction): string[] | undefined {
  const own = f.definitions.find((d) => {
    const lhs = d.split("=")[0];
    return /\\left\(([a-z](?:_\{[a-z]+\})?,?)+\\right\)$/.test(lhs);
  });
  if (!own) return undefined;
  const lhs = own.split("=")[0];
  const inside = /\\left\(([^()]*)\\right\)$/.exec(lhs)?.[1];
  return inside?.split(",");
}

/** The evaluator's name as it is written on a definition's left. */
function definedName(f: SpecialFunction, arity: number): string | undefined {
  for (const d of f.definitions) {
    const lhs = d.split("=")[0];
    const m = /^(.*)\\left\(([^()]*)\\right\)$/.exec(lhs);
    if (m && m[2].split(",").length === arity) return m[1];
  }
  return undefined;
}

/** Letter-by-letter typing of a LaTeX form. */
export function keysOf(latex: string): string {
  let s = latex
    .replace(/\\left\(/g, "(")
    .replace(/\\right\)/g, ")")
    .replace(/\\left\|/g, "|")
    .replace(/\\right\|/g, "|")
    .replace(/\\operatorname\{([^{}]*)\}/g, "$1")
    .replace(/\\mathcal\{([^{}]*)\}/g, "$1")
    .replace(/\\mathbf\{([^{}]*)\}/g, "$1");
  for (let i = 0; i < 4; i++)
    s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "$1/($2)");
  return s
    .replace(/_\{([^{}]*)\}/g, "_$1")
    .replace(/\^\{([^{}]*)\}/g, "^$1")
    .replace(/\\([a-zA-Z]+)/g, "$1")
    .replace(/\s+/g, "");
}

const ORDER_LETTERS = ["n", "m", "a", "b"];

/**
 * The textbook letters where the catalogue still writes the evaluator's
 * name: with variable subscripts on, J_n(x) and I_n(x) are typed as is.
 */
const TEXTBOOK: Record<string, string> = {
  BesselJ: "J_{#1}\\left(#2\\right)",
  BesselI: "I_{#1}\\left(#2\\right)",
  StruveH: "\\mathbf{H}_{#1}\\left(#2\\right)",
  StruveL: "\\mathbf{L}_{#1}\\left(#2\\right)",
};

/** Typed as a name, drawn short: Struve_ν(x) becomes 𝐇_ν(x) in a row. */
const TYPED: Record<string, string> = {
  StruveH: "Struve_{#1}\\left(#2\\right)",
  StruveL: "StruveL_{#1}\\left(#2\\right)",
};

/** Words drawn upright, as operator names: li, FresnelS, sn. */
export function upright(latex: string): string {
  return latex.replace(
    /(?<![\\a-zA-Z{])([A-Za-z]{2,})(?=\\left\(|_|\^)/g,
    "\\operatorname{$1}"
  );
}

/** Plotted along another argument than the last, as textbooks plot them. */
const VARY: Record<string, number> = { sn: 0, cn: 0, dn: 0, JacobiTheta: 1 };

function entryOf(f: SpecialFunction): MenuEntry | undefined {
  if (f.arity === 0 || !f.notation) return undefined;
  const parameters = parametersOf(f);
  // F_n, B_n, (a)_n: the last argument is a subscript, so a whole number.
  const discrete = f.notation.includes(`_{#${f.arity}}`);
  const vary = VARY[f.symbol] ?? f.arity - 1;
  // ₚF_q's are a₁ … a_p and b₁ … b_q, as the textbook writes them.
  const pq = /^hyp_(\d)(\d)$/.exec(f.symbol);
  const hypLetters = pq
    ? [
        ...Array.from({ length: Number(pq[1]) }, (_, i) => `a_{${i + 1}}`),
        ...Array.from({ length: Number(pq[2]) }, (_, i) => `b_{${i + 1}}`),
      ]
    : undefined;
  const letters = Array.from({ length: f.arity }, (_, i) =>
    hypLetters && i !== vary
      ? hypLetters[i]
      : i === vary
        ? discrete
          ? "n"
          : "x"
        : (parameters?.[i]?.replace(/_\{.*\}/, "") ?? ORDER_LETTERS[i])
  );
  const notation = upright(TEXTBOOK[f.symbol] ?? f.notation);
  const fillIn = (template: string, args: string[]) =>
    args.reduce((s, a, i) => s.split(`#${i + 1}`).join(a), template);
  const fill = (args: string[]) => fillIn(notation, args);
  const textbook = fill(letters);
  const held = Array.from({ length: f.arity }, (_, i) => i).filter(
    (i) => i !== vary
  );
  const fixed = held.map((i) => {
    const s = f.sample?.[i];
    return s !== undefined && Number.isFinite(s) ? s : 2;
  });
  const at = (v: string) => {
    const args = fixed.map((x) => String(Number(x.toPrecision(4))));
    args.splice(vary, 0, v);
    return args;
  };
  // A built-in (erf) has no definition: its own name works.
  const callee = definedName(f, f.arity) ?? `\\operatorname{${f.symbol}}`;
  return {
    symbol: f.symbol,
    name: f.name,
    category: categoryOf(f.symbol),
    textbook,
    keys: keysOf(TYPED[f.symbol] ? fillIn(TYPED[f.symbol], letters) : textbook),
    example: discrete
      ? `\\left(n,${callee}\\left(${at("n").join(",")}\\right)\\right)\\operatorname{for}n=\\left[0...12\\right]`
      : `y=${callee}\\left(${at("x").join(",")}\\right)`,
    call: `${callee}\\left(${letters.join(",")}\\right)`,
    template: notation,
    callee,
    exampleTextbook: discrete
      ? `\\left(n,${fill(at("n"))}\\right)`
      : `y=${fill(at("x"))}`,
    domain: f.domain,
    arity: f.arity,
    fixed,
    vary,
    discrete,
  };
}

export const MENU: MenuEntry[] = SPECIAL_FUNCTIONS.map(entryOf).filter(
  (e): e is MenuEntry => e !== undefined
);

/**
 * The preview's range: the first of these where the function is defined
 * at most points. Found, not listed per function: Li₂ needs x ≤ 1, K needs
 * −1 < k < 1, W₋₁ needs −1/e ≤ x < 0.
 */
const RANGES: [number, number][] = [
  [-6, 6],
  [0, 8],
  [-3, 1],
  [-1, 1],
  [-1 / Math.E, 0],
];

export function previewRange(entry: MenuEntry): [number, number] {
  if (entry.discrete) return [0, 12];
  let best = RANGES[0];
  let most = -1;
  for (const range of RANGES) {
    const finite = samples(entry, ...range, 60).filter(([, y]) =>
      Number.isFinite(y)
    ).length;
    // Poles on sample points cost a few: only a clearly better range wins.
    if (finite > most + 15) {
      most = finite;
      best = range;
    }
  }
  return best;
}

/** The preview: argument `vary` from a to b, the others as fixed. */
export function samples(
  entry: Pick<MenuEntry, "symbol" | "fixed" | "vary">,
  a: number,
  b: number,
  count = 240
): [number, number][] {
  const { symbol, vary } = entry;
  const f = SPECIAL_FUNCTIONS.find((s) => s.symbol === symbol);
  if (!f) return [];
  const out: [number, number][] = [];
  for (let i = 0; i <= count; i++) {
    const x = a + ((b - a) * i) / count;
    let y = NaN;
    try {
      const args = [...entry.fixed];
      args.splice(vary, 0, x);
      y = f.evaluate(...args);
    } catch {
      y = NaN;
    }
    out.push([x, y]);
  }
  return out;
}

/**
 * What the extension does when the special functions are on: their names
 * become typeable, and a row that calls one brings the definitions in.
 */
export function install(calc: {
  controller: { getMathquillConfig: (e: unknown) => object };
  getState: () => unknown;
  setState: (s: unknown) => void;
}) {
  const original = calc.controller.getMathquillConfig;
  calc.controller.getMathquillConfig = function (this: unknown, e: unknown) {
    return withSpecialFunctionNames(original.call(this, e));
  };
  calc.setState(calc.getState());
}

export function defineAll(calc: unknown) {
  return ensureSpecialFunctions(
    calc as Parameters<typeof ensureSpecialFunctions>[0],
    SPECIAL_FUNCTIONS.map((f) => f.symbol)
  );
}

/** The textbook form at given arguments: J_{2}\left(1.5\right). */
export function textbookAt(entry: MenuEntry, values: string[]): string {
  return values.reduce(
    (s, v, i) => s.split(`#${i + 1}`).join(v),
    entry.template ?? ""
  );
}
