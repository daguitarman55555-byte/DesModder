/**
 * The transforms mock-up's engine: src/calculus/transforms as it is, behind
 * one function the page calls with what was typed.
 *
 * Nothing here computes a transform. What is new is the layer in front:
 * reading `laplace(t^2e^{-t})` or a bare signal with a chip chosen, the
 * graph's sliders as values, and an answer shaped for the page — exact LaTeX
 * where there is some, numerical samples always, and the graph rows that draw
 * both. Every transform draws, closed form or not (Rafael, 2026-12-05).
 */
import {
  buildConfigFromGlobals,
  parseLatex,
  type Aug,
  type Config,
} from "../../../text-mode-core";
import {
  TRANSFORMS,
  transform,
  type TransformAnswer,
  type TransformKind,
} from "../../../src/calculus/transforms";
import type { Distribution } from "../../../src/calculus/transforms/fourier";
import { piecewise } from "../../../src/calculus/transforms/terms";
import { numericValue } from "../../../src/calculus/transforms/ratfunc";
import {
  add,
  fold,
  identifiersIn,
  implicitProducts,
  negative,
  normsToAbs,
  ensureSpecialFunctions,
  evaluate,
  id,
  multiply,
  number,
  replaceIdentifier,
  SPECIAL_FUNCTIONS,
  specialFunctionsIn,
  toLatex,
  withSpecialFunctionNames,
} from "../../../src/symbolic";

type Node = Aug.Latex.AnyChild;

let cfg: Config;
let desmosGlobal: unknown;

export { TRANSFORMS, transform };

/** Every name the page lets you type upright: the transforms, and the two signals. */
export const NAMES = [...TRANSFORMS.map((t) => t.name), "heaviside", "dirac"];

export function init(Desmos: unknown, calc: unknown) {
  desmosGlobal = Desmos;
  cfg = configFor(Desmos, calc);
}

/**
 * Desmos's config, with the functions and Greek letters that are written as
 * commands: the emitter writes \sin and \omega only for names in that list,
 * and \operatorname{omega} otherwise.
 */
const COMMANDS =
  "sin cos tan csc sec cot sinh cosh tanh arcsin arccos arctan ln log exp " +
  "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi rho sigma tau upsilon phi chi psi omega " +
  "Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega";
function configFor(Desmos: unknown, calc: unknown): Config {
  const config = buildConfigFromGlobals(Desmos, calc);
  for (const name of COMMANDS.split(" ")) config.commandNames.add(name);
  return config;
}

/** A MathQuill config that types the transform names, and the special functions'. */
export function withNames<
  T extends { autoOperatorNames?: string; autoCommands?: string },
>(config: T): T {
  const out = withSpecialFunctionNames({ ...config });
  const have = new Set((out.autoOperatorNames ?? "").split(/\s+/));
  const missing = NAMES.filter((n) => !have.has(n));
  if (missing.length)
    out.autoOperatorNames =
      `${out.autoOperatorNames ?? ""} ${missing.join(" ")}`.trim();
  return out;
}

/**
 * As Physics Lab does when enabled: the calculator's own fields learn the
 * names too, and the config the answers are written with knows them.
 */
export function installNames(calc: {
  controller: { getMathquillConfig: (e: unknown) => object };
  getState: () => unknown;
  setState: (s: unknown) => void;
}) {
  const original = calc.controller.getMathquillConfig;
  calc.controller.getMathquillConfig = function (this: unknown, e: unknown) {
    return withNames(original.call(this, e) as { autoOperatorNames?: string });
  };
  calc.setState(calc.getState());
  if (desmosGlobal !== undefined) cfg = configFor(desmosGlobal, calc);
}

/** The locked folder of special-function definitions, once an answer uses one. */
export function defineSpecialFunctionsFor(calc: unknown, latex: string) {
  if (specialFunctionsIn(latex).length === 0) return 0;
  return ensureSpecialFunctions(
    calc as Parameters<typeof ensureSpecialFunctions>[0],
    SPECIAL_FUNCTIONS.map((f) => f.symbol)
  );
}

const emit = (node: Node) => toLatex(cfg, node);

/** Slider values, read from rows of the form a=2. */
export function readValues(latexList: readonly string[]) {
  const values: Record<string, number> = {};
  for (const latex of latexList) {
    const m = /^([a-zA-Z](?:_\{?[a-zA-Z0-9]+\}?)?|\\[a-zA-Z]+)=(.+)$/.exec(
      latex
    );
    if (!m) continue;
    try {
      const name = parseLatex(cfg, m[1]);
      const value = evaluate(parseLatex(cfg, m[2]), {});
      if (name.type === "Identifier" && Number.isFinite(value))
        values[name.symbol] = value;
    } catch {}
  }
  return values;
}

// ---- the graph's LaTeX ----------------------------------------------------------

/** Desmos has no heaviside or dirac: a step it can draw, and a spike it cannot. */
function drawable(node: Node): Node {
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (value === null || typeof value !== "object") return value;
    const n = value as Node;
    if (
      n.type === "FunctionCall" &&
      n.callee.type === "Identifier" &&
      n.callee.symbol === "heaviside"
    ) {
      const [arg] = n.args as Node[];
      return piecewise(
        walk(arg) as Node,
        ">=",
        number(0),
        number(1),
        number(0)
      );
    }
    if (
      n.type === "FunctionCall" &&
      n.callee.type === "Identifier" &&
      n.callee.symbol === "dirac"
    )
      return number(0);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(n)) out[k] = walk(v);
    return out;
  };
  return walk(node) as Node;
}

const asX = (node: Node, v: string) =>
  emit(drawable(v === "x" ? node : replaceIdentifier(node, v, id("x"))));

// Zero with no free letters: a piecewise in t evaluates to its last branch
// when t has no value, and {t>=2: 1, 0} is not zero.
const isZero = (node: Node) =>
  identifiersIn(node).every((n) => n === "pi" || n === "e") &&
  numericValue(node) === 0;

const fmt = (x: number) => {
  if (!Number.isFinite(x)) return "0";
  const r = Number(x.toPrecision(6));
  return Math.abs(r) < 1e-12 ? "0" : String(r);
};

// ---- distributions ---------------------------------------------------------------

const I_POWER = ["", "i", "-", "-i"];

function distributionLatex(d: Distribution, w: string): string {
  const scale = emit(fold(multiply(d.coef, d.factor)));
  const delta =
    d.order === 0 ? "\\delta" : `\\delta^{\\left(${d.order}\\right)}`;
  const at = (point: Node) => {
    const value = numericValue(point);
    const shifted =
      value === 0
        ? emit(id(w))
        : value !== undefined
          ? `${emit(id(w))}${value < 0 ? "+" : "-"}${fmt(Math.abs(value))}`
          : emit(fold(add(id(w), negative(point))));
    return `${delta}\\left(${shifted}\\right)`;
  };
  const sum = d.shifts
    .map(
      (s, i) =>
        `${i === 0 ? (s.sign < 0 ? "-" : "") : s.sign < 0 ? "-" : "+"}${at(s.at)}`
    )
    .join("");
  const front = I_POWER[d.phase];
  const body = d.shifts.length > 1 ? `\\left(${sum}\\right)` : sum;
  return `${front}${scale === "1" ? "" : scale}${body}`;
}

export interface Spike {
  at: number;
  weight: number;
  part: "re" | "im";
}

/**
 * The δ spikes as sticks: each at its point, as tall as its weight, in the
 * real or the imaginary part as i^phase says. A δ′ has no such picture and is
 * left to the formula.
 */
function spikesOf(
  list: Distribution[],
  values: Record<string, number>
): Spike[] {
  const out: Spike[] = [];
  for (const d of list) {
    if (d.order !== 0) continue;
    let scale: number;
    try {
      scale = evaluate(multiply(d.coef, d.factor), values);
    } catch {
      continue;
    }
    const sign = d.phase >= 2 ? -1 : 1;
    const part = d.phase % 2 === 0 ? "re" : "im";
    for (const s of d.shifts) {
      let at: number;
      try {
        at = evaluate(s.at, values);
      } catch {
        continue;
      }
      if (Number.isFinite(at) && Number.isFinite(scale))
        out.push({ at, weight: scale * sign * s.sign, part });
    }
  }
  return out;
}

// ---- reading the request ---------------------------------------------------------

export interface Request {
  kind: TransformKind;
  input: Node;
  from?: string;
  to?: string;
}

/**
 * Laplace and Fourier are written as their script letters, as in a textbook:
 * typing laplace leaves ℒ, and ^-1 on it is the inverse. Desmos's MathQuill
 * has no \mathcal, but takes the letters themselves as characters.
 */
export const LETTERS: Record<string, string> = { laplace: "ℒ", fourier: "ℱ" };

/** The notation a transform is written with in the field. */
export function notation(kind: TransformKind): string {
  for (const [name, letter] of Object.entries(LETTERS)) {
    if (kind === name) return letter;
    if (kind === `inv${name}`) return `${letter}^{-1}`;
  }
  return `\\operatorname{${kind}}`;
}

/** The field's LaTeX with each script letter written back as its operator name. */
export function namesFor(latex: string): string {
  let out = latex;
  for (const [name, letter] of Object.entries(LETTERS))
    out = out
      // The name with ^-1 is the inverse too, if the letter swap missed it.
      .split(`\\operatorname{${name}}^{-1}`)
      .join(`\\operatorname{inv${name}}`)
      .split(`${letter}^{-1}`)
      .join(`\\operatorname{inv${name}}`)
      .split(letter)
      .join(`\\operatorname{${name}}`);
  return out;
}

/** The transform the field starts with, if it names one. */
export function kindOf(latex: string): TransformKind | undefined {
  const m = /^\\operatorname\{([a-z]+)\}\\left\(/.exec(namesFor(latex));
  return m && TRANSFORMS.some((t) => t.kind === m[1])
    ? (m[1] as TransformKind)
    : undefined;
}

/**
 * `laplace(f)`, `ℒ(f)`, `ℒ^{-1}(F)`, `laplace(f, t, s)` or a bare signal with
 * the chip's kind. The optional second and third arguments name the variables.
 */
export function read(latex: string, chip: TransformKind): Request {
  const node = parseLatex(cfg, namesFor(latex)) as Node;
  if (
    node.type === "FunctionCall" &&
    node.callee.type === "Identifier" &&
    NAMES.slice(0, TRANSFORMS.length).includes(node.callee.symbol)
  ) {
    const args = node.args as Node[];
    const name = (n: Node | undefined) =>
      n?.type === "Identifier" ? n.symbol : undefined;
    return {
      kind: node.callee.symbol as TransformKind,
      input: args[0],
      from: name(args[1]),
      to: name(args[2]),
    };
  }
  return { kind: chip, input: node };
}

export interface View {
  kind: TransformKind;
  title: string;
  definition: string;
  symbol: string;
  from: string;
  to: string;
  inputLatex: string;
  /** How the transform is written in the field: ℒ, ℱ^{-1}, \operatorname{ztrans}. */
  notation: string;
  /** The exact answer as one line, when there is one. */
  exact?: string;
  /** Its real and imaginary parts, each in the output variable. */
  exactRe?: string;
  exactIm?: string;
  /** Where it holds on the real axis of the output. */
  range?: [number, number];
  /** Whether the output is a sequence. */
  discreteOut: boolean;
  /** The numbers behind the drawings, for an overlay that is not a row. */
  data: {
    numeric: { x: number; re: number; im: number }[];
    spikes: Spike[];
    /** The exact imaginary part, sampled, when there is one. */
    imCurve: { x: number; y: number }[];
  };
  condition?: string;
  distributions: string[];
  impulses: string[];
  rules: string[];
  substituted: string[];
  refusal?: string;
  check?: { maxError: number; samples: number };
  /** Rows for the graph. */
  rows: {
    id: string;
    latex: string;
    color: string;
    style?: string;
    points?: boolean;
    lines?: boolean;
    hidden?: boolean;
  }[];
  /** Where to look. */
  bounds: { left: number; right: number; bottom: number; top: number };
  ms: number;
}

/** A curve's values at 400 points, NaN where it has none. */
function sampleCurve(
  node: Node,
  v: string,
  values: Record<string, number>,
  lo: number,
  hi: number
): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= 400; i++) {
    const x = lo + ((hi - lo) * i) / 400;
    let y = NaN;
    try {
      y = evaluate(node, { ...values, [v]: x });
    } catch {}
    out.push({ x, y });
  }
  return out;
}

const COLORS = {
  input: "#2d70b3",
  re: "#c74440",
  im: "#6042a6",
  numeric: "#388c46",
};

export function run(
  latex: string,
  chip: TransformKind,
  values: Record<string, number>,
  /** The output variable a row names, as in F(s) = ℒ(…). */
  toOverride?: string,
  /** The graph's visible x-range, which the numerical dots cover. */
  view?: [number, number]
): View {
  const started = performance.now();
  const request = read(latex, chip);
  const answer: TransformAnswer = transform(request.kind, request.input, {
    from: request.from,
    to: request.to ?? toOverride,
    values,
  });
  const { info, from, to, exact } = answer;
  const [a, b] = answer.domain;
  const rows: View["rows"] = [];

  // The signal itself, in the input variable drawn as x; a sequence as
  // points over a list row, n_{tf} = [0...N].
  const N = Math.max(20, Math.round(b));
  const listVar = id("n_tf");
  const overList = (node: Node, v: string) =>
    emit(drawable(replaceIdentifier(node, v, listVar)));
  if (info.discreteIn || info.discreteOut)
    rows.push({
      id: "tf-list",
      latex: `n_{tf}=\\left[0...${N}\\right]`,
      color: COLORS.input,
    });
  rows.push({
    id: "tf-input",
    latex: info.discreteIn
      ? `\\left(n_{tf},${overList(normsToAbs(request.input), from)}\\right)`
      : `y=${asX(normsToAbs(request.input), from)}`,
    color: COLORS.input,
    style: "DASHED",
    points: info.discreteIn,
    hidden: true,
  });

  let exactLatex: string | undefined;
  let distributions: string[] = [];
  let spikes: Spike[] = [];
  const reIsZero = exact ? isZero(exact.re) : true;
  const imIsZero = exact ? isZero(exact.im) : true;
  if (exact) {
    const re = emit(exact.re);
    const im = emit(exact.im);
    exactLatex = imIsZero
      ? re
      : reIsZero
        ? `i\\left(${im}\\right)`
        : `${re}+i\\left(${im}\\right)`;
    distributions = exact.distributions.map((d) => distributionLatex(d, to));
    const [lo, hi] = exact.range ?? [-Infinity, Infinity];
    const left = Math.max(lo, a);
    const right = Math.min(hi, b);
    const restrict = `\\left\\{${fmt(left)}<x<${fmt(right)}\\right\\}`;
    if (info.discreteOut) {
      if (!reIsZero || imIsZero)
        rows.push({
          id: "tf-re",
          latex: `\\left(n_{tf},${overList(exact.re, to)}\\right)`,
          color: COLORS.re,
          points: true,
        });
      if (!imIsZero)
        rows.push({
          id: "tf-im",
          latex: `\\left(n_{tf},${overList(exact.im, to)}\\right)`,
          color: COLORS.im,
          points: true,
        });
    } else {
      // A transform that is only spikes has no smooth part worth a flat line.
      const spikesOnly = reIsZero && imIsZero && exact.distributions.length > 0;
      if ((!reIsZero || imIsZero) && !spikesOnly)
        rows.push({
          id: "tf-re",
          latex: `y=${asX(exact.re, to)}${restrict}`,
          color: COLORS.re,
        });
      if (!imIsZero)
        rows.push({
          id: "tf-im",
          latex: `y=${asX(exact.im, to)}${restrict}`,
          color: COLORS.im,
          style: "DASHED",
        });
    }
    spikes = spikesOf(exact.distributions, values);
    for (const part of ["re", "im"] as const) {
      const list = spikes.filter((s) => s.part === part);
      if (!list.length) continue;
      const xs = `\\left[${list.map((s) => fmt(s.at)).join(",")}\\right]`;
      const ws = `\\left[${list.map((s) => fmt(s.weight)).join(",")}\\right]`;
      const color = part === "re" ? COLORS.re : COLORS.im;
      rows.push({
        id: `tf-spike-${part}`,
        // A parametric stick for each, t from 0 to 1: the API's Desmos has no segment().
        // t·[…], not t[…], which Desmos reads as indexing t.
        latex: `\\left(${xs},t\\cdot${ws}\\right)`,
        color,
        style: part === "im" ? "DASHED" : undefined,
      });
      rows.push({
        id: `tf-spike-tip-${part}`,
        latex: `\\left(${xs},${ws}\\right)`,
        color,
        points: true,
      });
    }
  }

  // The numerical transform, always: points, so it reads as computed.
  // The dots cover what is on screen, inside the region where the transform
  // exists: a fixed range left them stopping at 10 while the curve went on.
  let [from0, to0] = [a, b];
  if (view) {
    // An inverse Laplace transform is a signal that starts at t = 0.
    const [lo, hi] =
      exact?.range ??
      (chip === "invlaplace" ? [0, Infinity] : [-Infinity, Infinity]);
    // Without a closed form the region is not known: the domain's own
    // lower edge stands in for it (a Laplace transform's s > abscissa).
    const floor = Number.isFinite(lo)
      ? lo + 1e-6 * Math.max(1, Math.abs(lo))
      : exact
        ? -Infinity
        : a;
    from0 = Math.max(view[0], floor);
    to0 = Math.min(
      view[1],
      Number.isFinite(hi) ? hi - 1e-6 * Math.max(1, Math.abs(hi)) : Infinity
    );
    if (info.discreteOut) {
      from0 = Math.max(0, Math.ceil(from0));
      to0 = Math.min(from0 + 200, Math.floor(to0));
    }
    if (!(to0 > from0)) [from0, to0] = [a, b];
  }
  const count = info.discreteOut ? Math.round(to0 - from0) + 1 : 64;
  const xs = Array.from({ length: count }, (_, i) =>
    info.discreteOut ? from0 + i : from0 + ((to0 - from0) * (i + 0.5)) / count
  );
  const values2 = xs.map((x) => {
    try {
      return { x, ...answer.numeric(x) };
    } catch {
      return { x, re: NaN, im: NaN };
    }
  });
  const finite = values2.filter(
    (p) => Number.isFinite(p.re) && Number.isFinite(p.im)
  );
  const anyIm = finite.some((p) => Math.abs(p.im) > 1e-9);
  const anyRe = finite.some((p) => Math.abs(p.re) > 1e-9) || !anyIm;
  const list = (key: "re" | "im") =>
    `\\left[${finite.map((p) => `\\left(${fmt(p.x)},${fmt(p[key])}\\right)`).join(",")}\\right]`;
  if (finite.length) {
    if (anyRe)
      rows.push({
        id: "tf-num-re",
        latex: list("re"),
        color: COLORS.numeric,
        points: true,
      });
    if (anyIm)
      rows.push({
        id: "tf-num-im",
        latex: list("im"),
        color: COLORS.numeric,
        points: true,
        style: "OPEN",
      });
  }

  // A view that holds the samples, with a margin.
  // Near the edge of convergence a transform can run off to infinity; the
  // view holds the middle 90% of the samples so the rest of the curve shows.
  const ys = finite
    .flatMap((p) => [...(anyRe ? [p.re] : []), ...(anyIm ? [p.im] : [])])
    .concat(spikes.map((sp) => sp.weight))
    .filter((y) => Math.abs(y) < 1e6)
    .sort((p, q) => p - q);
  const quantile = (u: number) =>
    ys[Math.min(ys.length - 1, Math.floor(u * ys.length))] ?? 0;
  // The extremes count unless they are ten times what the bulk reaches.
  const spread = Math.max(
    Math.abs(quantile(0.1)),
    Math.abs(quantile(0.9)),
    1e-9
  );
  const lo = ys[0] ?? 0;
  const hi = ys[ys.length - 1] ?? 0;
  let bottom = Math.min(0, Math.abs(lo) > 10 * spread ? quantile(0.05) : lo);
  let top = Math.max(0, Math.abs(hi) > 10 * spread ? quantile(0.95) : hi);
  if (top - bottom < 1e-9) {
    top += 1;
    bottom -= 1;
  }
  const pad = (top - bottom) * 0.15;
  const width = b - a;

  return {
    kind: info.kind,
    title: info.title,
    definition: info.definition,
    symbol: info.symbol,
    from,
    to,
    inputLatex: emit(request.input),
    notation: notation(info.kind),
    exact: exactLatex,
    exactRe: exact && !reIsZero ? emit(exact.re) : undefined,
    exactIm: exact && !imIsZero ? emit(exact.im) : undefined,
    range: exact?.range,
    discreteOut: !!info.discreteOut,
    data: {
      numeric: finite,
      spikes,
      imCurve:
        exact && !imIsZero && !info.discreteOut
          ? sampleCurve(
              exact.im,
              to,
              values,
              Math.max(a, exact.range?.[0] ?? -Infinity),
              Math.min(b, exact.range?.[1] ?? Infinity)
            )
          : [],
    },
    condition: exact?.condition,
    distributions,
    impulses: exact?.impulses ?? [],
    rules: exact?.rules ?? [],
    substituted: answer.substituted,
    refusal: answer.refusal,
    check: answer.check,
    rows,
    bounds: {
      left: a - width * 0.08,
      // Room on the right for the panel over the graph.
      right: b + width * 0.6,
      bottom: bottom - pad,
      top: top + pad,
    },
    ms: performance.now() - started,
  };
}

/** The name a transform is typed by, and the variable names it reads. */
export function chips() {
  return TRANSFORMS.map((t) => ({
    kind: t.kind,
    name: t.name,
    title: t.title,
    symbol: t.symbol,
    from: t.from,
    to: t.to,
  }));
}

// ---- transforms in expression rows ------------------------------------------------

export interface RowRequest {
  /** F in F(s) = ℒ(…), when the row names its answer. */
  name?: string;
  variable?: string;
  /** The transform, as typed. */
  call: string;
  kind: TransformKind;
}

/** A row's LHS: F\left(s\right) or F_{1}\left(\omega\right). */
const LHS =
  /^((?:[A-Za-z]|\\[a-zA-Z]+)(?:_\{?[A-Za-z0-9]+\}?)?)\\left\(((?:[a-z]|\\[a-z]+)(?:_\{?[A-Za-z0-9]+\}?)?)\\right\)=(.+)$/;

/**
 * What a row asks for, if it asks for a transform: a bare `ℒ(…)`, or a named
 * answer `F(s) = ℒ(…)`. Anything else is an ordinary row and stays Desmos's.
 */
export function rowRequest(latex: string): RowRequest | undefined {
  const named = LHS.exec(latex);
  const call = named ? named[3] : latex;
  const kind = kindOf(call);
  if (kind === undefined) return undefined;
  // The call must be the whole right-hand side, not ℒ(…) + 1.
  if (!namesFor(call).startsWith(`\\operatorname{${kind}}\\left(`))
    return undefined;
  if (!/\\right\)$/.test(call)) return undefined;
  let variable: string | undefined;
  if (named)
    try {
      const v = parseLatex(cfg, named[2]);
      if (v.type === "Identifier") variable = v.symbol;
    } catch {}
  return { name: named?.[1], variable, call, kind };
}

export interface RowAnswer {
  /** What the row sends to Desmos's evaluator in place of what was typed. */
  statement: string;
  /** Draw the row's own statement as points (a sequence, or numerical values). */
  points: boolean;
  /**
   * What is drawn beside the row's own graph, on an overlay as ODE Fields
   * draws its curves: Desmos draws only statements that have a row, and the
   * list should hold what was typed and nothing else.
   */
  overlay: {
    /** The numerical transform: the check beside a closed form. */
    dots: { x: number; y: number }[];
    imDots: { x: number; y: number }[];
    /** The exact imaginary part, dashed, when the row draws the real part. */
    imCurve: { x: number; y: number }[];
    spikes: Spike[];
  };
  verdict: "exact" | "numeric";
  /** One line for under the row: prose with \( … \) maths in it. */
  status: string;
  /** The answer written out. */
  answer?: string;
  ms: number;
}

/** In Desmos's own variable: x on the axis, unless the row names one. */
function onAxis(latex: string, to: string, variable: string | undefined) {
  try {
    // z(x - 1) is a product, not a call of z: Desmos's parser reads it as
    // a call, and renaming z to x then missed it.
    const node = implicitProducts(
      parseLatex(cfg, latex) as Node,
      new Set([to, ...(variable === undefined ? [] : [variable])])
    );
    // A named row keeps its variable, but still needs heaviside and dirac
    // written as Desmos can draw them, or its curve never appears.
    if (variable !== undefined) return emit(drawable(node));
    return asX(node, to);
  } catch {
    return latex;
  }
}

/** A list written out: [0...40] where the engine used the row n_{tf}. */
const SEQUENCE = "\\left[0...40\\right]";

export function answerRow(
  latex: string,
  values: Record<string, number>,
  window?: [number, number]
): RowAnswer | undefined {
  const request = rowRequest(latex);
  if (!request) return undefined;
  const view = run(
    request.call,
    request.kind,
    values,
    request.variable,
    window
  );
  const v = request.variable;
  const vLatex = v === undefined ? "x" : emit(id(v));
  // An inverse Laplace transform is a signal from t = 0 on: drawn further
  // left, e^{-t}sin 2t ran off the top of the graph.
  const [lo, hi] =
    view.range ??
    (request.kind === "invlaplace" ? [0, Infinity] : [-Infinity, Infinity]);
  const restrictIn = (name: string) =>
    Number.isFinite(lo) || Number.isFinite(hi)
      ? `\\left\\{${Number.isFinite(lo) ? `${fmt(lo)}<` : ""}${name}${Number.isFinite(hi) ? `<${fmt(hi)}` : ""}\\right\\}`
      : "";
  const head =
    request.name !== undefined
      ? `${request.name}\\left(${vLatex}\\right)=`
      : "y=";
  const { numeric, spikes, imCurve } = view.data;
  const re = numeric.map((p) => ({ x: p.x, y: p.re }));
  const im = numeric.map((p) => ({ x: p.x, y: p.im }));
  const anyIm = numeric.some((p) => Math.abs(p.im) > 1e-9);
  const overlay: RowAnswer["overlay"] = {
    dots: [],
    imDots: [],
    imCurve: [],
    spikes,
  };
  let statement = "";
  let points = false;
  const hasSmooth = view.exactRe !== undefined || view.exactIm !== undefined;
  const pointList = (ps: { x: number; y: number }[]) =>
    `\\left[${ps.map((p) => `\\left(${fmt(p.x)},${fmt(p.y)}\\right)`).join(",")}\\right]`;
  if (view.discreteOut && view.exact !== undefined) {
    // A sequence: its values at n = 0, 1, 2, … as points, the list written in.
    statement = (view.rows.find((r) => r.id === "tf-re")?.latex ?? "")
      .split("n_{tf}")
      .join(SEQUENCE);
    points = true;
    if (view.exactIm !== undefined) overlay.imDots = im;
  } else if (view.exactRe !== undefined) {
    // The answer itself is the row's graph, so F(2) works anywhere after.
    statement = `${head}${onAxis(view.exactRe, view.to, v)}${restrictIn(vLatex)}`;
    overlay.dots = re;
    if (view.exactIm !== undefined) {
      overlay.imCurve = imCurve;
      overlay.imDots = im;
    }
  } else if (view.exactIm !== undefined) {
    // Purely imaginary: the row draws the imaginary part.
    statement = `y=${onAxis(view.exactIm, view.to, undefined)}${restrictIn("x")}`;
    overlay.imDots = im;
  } else if (view.exact === undefined) {
    // No closed form: the row draws the numerical transform.
    statement = pointList(
      anyIm && !numeric.some((p) => Math.abs(p.re) > 1e-9) ? im : re
    );
    points = true;
    if (anyIm && numeric.some((p) => Math.abs(p.re) > 1e-9))
      overlay.imDots = im;
  }
  if (!hasSmooth && view.discreteOut) overlay.dots = [];

  // Written in the transform's own variable when the row names none: ℒ⁻¹(t).
  const lhs = `${request.name ?? view.symbol}\\left(${v === undefined ? emit(id(view.to)) : vLatex}\\right)`;
  const parts = [view.exact, ...view.distributions, ...view.impulses].filter(
    (p, i) =>
      p !== undefined &&
      !(
        i === 0 &&
        p === "0" &&
        view.distributions.length + view.impulses.length > 0
      )
  );
  const answer = parts.length
    ? `${lhs}=${parts.join("+").replace(/\+-/g, "-")}`
    : undefined;
  let status: string;
  if (answer !== undefined) {
    const checked = view.check
      ? `checked against the numerical transform (open dots), worst error ${view.check.maxError.toExponential(0)}`
      : view.distributions.length
        ? "δ spikes are drawn as sticks as tall as their weight"
        : "not checked: no numerical value to compare";
    const where = view.condition ? `, for \\(${view.condition}\\)` : "";
    // A capital for a word, not for δ, which would become Δ.
    const lead = /[a-z]/.test(checked.charAt(0))
      ? checked.charAt(0).toUpperCase()
      : checked.charAt(0);
    status = `${lead}${checked.slice(1)}${where}.`;
  } else {
    status = view.refusal ?? "No exact rule reaches this signal.";
  }
  if (view.substituted.length)
    status += ` Uses the graph's value of \\(${view.substituted.join(",")}\\).`;
  return {
    statement,
    points,
    overlay,
    verdict: answer !== undefined ? "exact" : "numeric",
    status,
    answer,
    ms: view.ms,
  };
}
