/**
 * The integral transforms, each with an exact answer where one exists and a
 * numerical one always, and the two checked against each other.
 *
 * The numerical value is not a fallback bolted on: it is what makes every
 * transform graphable whether or not it has a closed form (Rafael,
 * 2026-12-05), and it is the independent check on every closed form, sampled
 * over the output's own domain before the answer is called proved.
 *
 * Letters stay letters where a table writes them that way (the Laplace,
 * Mellin and Hankel transforms, the forward Z transform). Where the answer's
 * shape depends on their values (partial fractions, the Fourier split, the
 * inverses), their values are taken from the graph, and the answer says so.
 */
import {
  add,
  dependsOn,
  fold,
  evaluate,
  identifiersIn,
  implicitProducts,
  normsToAbs,
  number,
  replaceIdentifier,
  type Node,
} from "../../symbolic";
import { inverseLaplace, laplace, bilateralLaplace } from "./laplace";
import {
  fourier,
  fourierCosSin,
  inverseFourier,
  type Distribution,
} from "./fourier";
import { hankel, hilbert, inverseZ, mellin, zTransform } from "./others";
import { decompose, halves, termNode, TransformError } from "./terms";
import {
  besselJ,
  cevaluate,
  decayEdge,
  expSinh,
  gaussPanels,
  halfLine,
  inverseZNumeric,
  oscillatoryWholeLine,
  oscillatoryTail,
  slowHalfLine,
  talbot,
  type C,
} from "./numeric";
import { numericValue, ratFromNode } from "./ratfunc";
import { tidySigns } from "./signs";
import * as Q from "../rational";

export { TransformError };

export type TransformKind =
  | "laplace"
  | "invlaplace"
  | "bilaplace"
  | "fourier"
  | "invfourier"
  | "fouriercos"
  | "fouriersin"
  | "ztrans"
  | "invztrans"
  | "mellin"
  | "hankel"
  | "hilbert";

export interface TransformInfo {
  kind: TransformKind;
  /** The typeable operator name. */
  name: string;
  title: string;
  /** Symbol and definition, as LaTeX. */
  symbol: string;
  definition: string;
  from: string;
  to: string;
  /** Sampled at whole numbers only. */
  discreteIn?: boolean;
  discreteOut?: boolean;
}

export const TRANSFORMS: readonly TransformInfo[] = [
  {
    kind: "laplace",
    name: "laplace",
    title: "Laplace",
    symbol: String.raw`\mathcal{L}`,
    definition: String.raw`F\left(s\right)=\int_{0}^{\infty}f\left(t\right)e^{-st}dt`,
    from: "t",
    to: "s",
  },
  {
    kind: "invlaplace",
    name: "invlaplace",
    title: "Inverse Laplace",
    symbol: String.raw`\mathcal{L}^{-1}`,
    definition: String.raw`f\left(t\right)=\frac{1}{2\pi i}\int_{\gamma-i\infty}^{\gamma+i\infty}F\left(s\right)e^{st}ds`,
    from: "s",
    to: "t",
  },
  {
    kind: "bilaplace",
    name: "bilaplace",
    title: "Two-sided Laplace",
    symbol: String.raw`\mathcal{B}`,
    definition: String.raw`F\left(s\right)=\int_{-\infty}^{\infty}f\left(t\right)e^{-st}dt`,
    from: "t",
    to: "s",
  },
  {
    kind: "fourier",
    name: "fourier",
    title: "Fourier",
    symbol: String.raw`\mathcal{F}`,
    definition: String.raw`F\left(\omega\right)=\int_{-\infty}^{\infty}f\left(t\right)e^{-i\omega t}dt`,
    from: "t",
    to: "omega",
  },
  {
    kind: "invfourier",
    name: "invfourier",
    title: "Inverse Fourier",
    symbol: String.raw`\mathcal{F}^{-1}`,
    definition: String.raw`f\left(t\right)=\frac{1}{2\pi}\int_{-\infty}^{\infty}F\left(\omega\right)e^{i\omega t}d\omega`,
    from: "omega",
    to: "t",
  },
  {
    kind: "fouriercos",
    name: "fouriercos",
    title: "Fourier cosine",
    symbol: String.raw`\mathcal{F}_{c}`,
    definition: String.raw`F_{c}\left(\omega\right)=\int_{0}^{\infty}f\left(t\right)\cos\left(\omega t\right)dt`,
    from: "t",
    to: "omega",
  },
  {
    kind: "fouriersin",
    name: "fouriersin",
    title: "Fourier sine",
    symbol: String.raw`\mathcal{F}_{s}`,
    definition: String.raw`F_{s}\left(\omega\right)=\int_{0}^{\infty}f\left(t\right)\sin\left(\omega t\right)dt`,
    from: "t",
    to: "omega",
  },
  {
    kind: "ztrans",
    name: "ztrans",
    title: "Z",
    symbol: String.raw`\mathcal{Z}`,
    definition: String.raw`X\left(z\right)=\sum_{n=0}^{\infty}x\left[n\right]z^{-n}`,
    from: "n",
    to: "z",
    discreteIn: true,
  },
  {
    kind: "invztrans",
    name: "invztrans",
    title: "Inverse Z",
    symbol: String.raw`\mathcal{Z}^{-1}`,
    definition: String.raw`x\left[n\right]=\frac{1}{2\pi i}\oint X\left(z\right)z^{n-1}dz`,
    from: "z",
    to: "n",
    discreteOut: true,
  },
  {
    kind: "mellin",
    name: "mellin",
    title: "Mellin",
    symbol: String.raw`\mathcal{M}`,
    definition: String.raw`F\left(s\right)=\int_{0}^{\infty}t^{s-1}f\left(t\right)dt`,
    from: "t",
    to: "s",
  },
  {
    kind: "hankel",
    name: "hankel",
    title: "Hankel (order 0)",
    symbol: String.raw`\mathcal{H}_{0}`,
    definition: String.raw`F\left(k\right)=\int_{0}^{\infty}f\left(r\right)J_{0}\left(kr\right)r\,dr`,
    from: "r",
    to: "k",
  },
  {
    kind: "hilbert",
    name: "hilbert",
    title: "Hilbert",
    symbol: String.raw`\mathcal{H}`,
    definition: String.raw`\left(\mathcal{H}f\right)\left(x\right)=\frac{1}{\pi}\operatorname{p.v.}\int_{-\infty}^{\infty}\frac{f\left(t\right)}{x-t}dt`,
    from: "t",
    to: "x",
  },
];

export const transformInfo = (kind: TransformKind) =>
  TRANSFORMS.find((t) => t.kind === kind)!;

export interface ExactAnswer {
  re: Node;
  /** Zero for a real answer. */
  im: Node;
  distributions: Distribution[];
  /** Impulses in an inverse Laplace answer, as LaTeX. */
  impulses: string[];
  rules: string[];
  /** Where it holds, as LaTeX, when that is known. */
  condition?: string;
  /** Where it holds on the real axis of the output, lo < x < hi. */
  range?: [number, number];
}

export interface TransformAnswer {
  info: TransformInfo;
  /** The input variable actually used and the output's. */
  from: string;
  to: string;
  exact?: ExactAnswer;
  /** Why there is no exact answer. */
  refusal?: string;
  /** Letters replaced by the graph's values to reach the exact answer. */
  substituted: string[];
  /** The numerical transform at a point of the output variable. */
  numeric: (x: number) => C;
  /** The output range worth graphing. */
  domain: [number, number];
  /** Exact against numerical, where both exist. */
  check?: { maxError: number; samples: number };
}

const ZERO = number(0);

function substitute(
  node: Node,
  values: Record<string, number>,
  keep: string
): { node: Node; used: string[] } {
  let out = node;
  const used: string[] = [];
  for (const name of identifiersIn(node)) {
    if (name === keep || name === "pi" || name === "e") continue;
    const v = values[name];
    if (v === undefined) continue;
    out = replaceIdentifier(out, name, number(v));
    used.push(name);
  }
  return { node: out, used };
}

/** Points where the signal jumps, so the quadrature splits there. */
function breaksOf(f: Node, v: string): number[] {
  try {
    const { right, left } = halves(f, v);
    const out: number[] = [];
    for (const [side, sign] of [
      [right, 1],
      [left, -1],
    ] as const)
      for (const term of decompose(side, v)) {
        const d = term.delay && numericValue(term.delay);
        if (d !== undefined && d !== null && d > 0) out.push(sign * d);
      }
    return out;
  } catch {
    return [];
  }
}

function exactFor(
  kind: TransformKind,
  f: Node,
  from: string,
  to: string
): ExactAnswer {
  const base = { im: ZERO, distributions: [], impulses: [] as string[] };
  switch (kind) {
    case "laplace": {
      const r = laplace(f, from, to);
      return {
        ...base,
        re: r.node,
        rules: r.rules,
        condition:
          r.abscissa === undefined
            ? undefined
            : r.abscissa === -Infinity
              ? String.raw`\text{all }s`
              : String.raw`\operatorname{Re}s>${round(r.abscissa)}`,
        range: r.abscissa === undefined ? undefined : [r.abscissa, Infinity],
      };
    }
    case "invlaplace": {
      const r = inverseLaplace(f, from, to);
      return {
        ...base,
        re: r.node,
        impulses: r.impulses,
        rules: r.rules,
        condition: String.raw`t>0`,
      };
    }
    case "bilaplace": {
      const { right, left } = halves(f, from);
      const r = bilateralLaplace(right, left, from, to);
      const [lo, hi] = r.strip;
      if (lo !== undefined && hi !== undefined && lo >= hi)
        throw new TransformError(
          "The two halves converge on strips that do not meet: no two-sided transform."
        );
      return {
        ...base,
        re: r.node,
        rules: r.rules,
        condition:
          lo === undefined || hi === undefined
            ? undefined
            : `${lo === -Infinity ? "" : `${round(lo)}<`}\\operatorname{Re}s${hi === Infinity ? "" : `<${round(hi)}`}`,
        range: lo === undefined || hi === undefined ? undefined : [lo, hi],
      };
    }
    case "fourier": {
      const r = fourier(f, from, to);
      return { ...base, ...r };
    }
    case "invfourier": {
      const r = inverseFourier(f, from, to);
      return { ...base, ...r };
    }
    case "fouriercos":
    case "fouriersin": {
      const r = fourierCosSin(
        f,
        from,
        to,
        kind === "fouriercos" ? "cos" : "sin"
      );
      return { ...base, ...r };
    }
    case "ztrans": {
      const r = zTransform(f, from, to);
      return {
        ...base,
        re: r.node,
        rules: r.rules,
        condition:
          r.radius === undefined
            ? undefined
            : String.raw`\left|z\right|>${round(r.radius)}`,
        range: r.radius === undefined ? undefined : [r.radius, Infinity],
      };
    }
    case "invztrans": {
      const r = inverseZ(f, from, to);
      return {
        ...base,
        re: r.node,
        rules: r.rules,
        condition: String.raw`n=0,1,2,\ldots`,
      };
    }
    case "mellin": {
      const r = mellin(f, from, to);
      const [lo, hi] = r.strip ?? [-Infinity, Infinity];
      return {
        ...base,
        re: r.node,
        rules: r.rules,
        range: [lo, hi],
        condition: `${lo === -Infinity ? "" : `${round(lo)}<`}\\operatorname{Re}s${hi === Infinity ? "" : `<${round(hi)}`}`,
      };
    }
    case "hankel": {
      const r = hankel(f, from, to);
      return { ...base, re: r.node, rules: r.rules, condition: "k>0" };
    }
    case "hilbert": {
      const r = hilbert(f, from);
      return {
        ...base,
        re: replaceIdentifier(r.node, from, { type: "Identifier", symbol: to }),
        rules: r.rules,
      };
    }
  }
}

const round = (x: number) => String(Number(x.toPrecision(6)));

/** The numerical transform, from its defining integral or sum. */
function numericFor(
  kind: TransformKind,
  f: Node,
  from: string
): (x: number) => C {
  const at = (v: number) => evaluate(f, { [from]: v });
  const breaks = breaksOf(f, from);
  const real = (x: number): C => ({ re: x, im: 0 });
  switch (kind) {
    case "laplace":
      return (s) => real(halfLine((t) => at(t) * Math.exp(-s * t), breaks));
    case "bilaplace":
      return (s) =>
        real(
          halfLine((t) => at(t) * Math.exp(-s * t), breaks) +
            halfLine(
              (t) => at(-t) * Math.exp(s * t),
              breaks.map((b) => -b)
            )
        );
    case "invlaplace": {
      // Delays are taken out first: the Talbot contour cannot carry e^{−τs}.
      let groups: { delay: number; body: Node }[] = [{ delay: 0, body: f }];
      try {
        const map = new Map<number, Node[]>();
        for (const term of decompose(f, from)) {
          const d = numericValue(term.growth);
          if (
            d === undefined ||
            term.impulse !== undefined ||
            term.delay !== undefined
          )
            throw new Error();
          map.set(-d, [
            ...(map.get(-d) ?? []),
            termNode({ ...term, growth: ZERO }, from),
          ]);
        }
        groups = [...map.entries()].map(([delay, nodes]) => ({
          delay,
          body: nodes.reduce((a, b) => add(a, b)),
        }));
      } catch {
        // One group, as typed.
      }
      return (t) =>
        real(
          groups.reduce(
            (sum, g) =>
              t > g.delay
                ? sum +
                  talbot((s) => cevaluate(g.body, { [from]: s }), t - g.delay)
                : sum,
            0
          )
        );
    }
    case "fourier":
      return (w) => oscillatoryWholeLine(at, w, breaks) ?? { re: NaN, im: NaN };
    case "invfourier":
      return (t) => {
        const r = oscillatoryWholeLine(at, -t, breaks);
        return r
          ? { re: r.re / (2 * Math.PI), im: r.im / (2 * Math.PI) }
          : { re: NaN, im: NaN };
      };
    case "fouriercos":
    case "fouriersin":
      return (w) => {
        const r = oscillatoryWholeLine(at, w, breaks, 0);
        if (!r) return { re: NaN, im: NaN };
        return real(kind === "fouriercos" ? r.re : -r.im);
      };
    case "ztrans":
      return (z) => {
        let sum = 0;
        for (let n = 0; n < 200000; n++) {
          const term = at(n) * z ** -n;
          if (!Number.isFinite(term)) return real(NaN);
          sum += term;
          if (n > 20 && Math.abs(term) < 1e-16 * Math.max(1, Math.abs(sum)))
            return real(sum);
        }
        return real(NaN);
      };
    case "invztrans": {
      const R = poleRadius(f, from) * 1.25 + 0.25;
      return (n) =>
        real(
          n < 0
            ? 0
            : inverseZNumeric(
                (z) => cevaluate(f, { [from]: z }),
                Math.round(n),
                R
              )
        );
    }
    case "mellin":
      return (s) => {
        const g = (u: number) => Math.exp(s * u) * at(Math.exp(u));
        return real(expSinh(g, 0) + expSinh((u) => g(-u), 0));
      };
    case "hankel":
      return (k) => {
        const g = (r: number) => at(r) * besselJ(0, k * r) * r;
        const edge = decayEdge((r) => at(Math.abs(r)) * Math.abs(r), 1, 1e-12);
        const L = Math.min(edge, 60);
        const panels = Math.min(20000, Math.max(32, Math.ceil(L * (k + 1))));
        const core = gaussPanels(g, 0, L, panels);
        // J₀'s zeros are π/k apart far out: a slow decay is summed as a tail.
        return real(
          edge > 60 ? core + oscillatoryTail(g, L, Math.PI / k) : core
        );
      };
    case "hilbert":
      return (x) =>
        real(
          slowHalfLine((tau) => (at(x - tau) - at(x + tau)) / tau) / Math.PI
        );
  }
}

/** A bound on |pole| from the denominator's coefficients (Cauchy). */
function poleRadius(X: Node, z: string): number {
  const r = ratFromNode(X, z);
  if (r === undefined || r.den.length < 2) return 1;
  const lead = Math.abs(Q.toNumber(r.den[r.den.length - 1]));
  let m = 0;
  for (const c of r.den.slice(0, -1))
    m = Math.max(m, Math.abs(Q.toNumber(c)) / lead);
  return 1 + m;
}

/**
 * The stretch of the output's real axis worth graphing: the default window,
 * moved inside the region where the transform converges when that is known.
 */
function domainFor(
  kind: TransformKind,
  range?: [number, number]
): [number, number] {
  const fallback: Record<TransformKind, [number, number]> = {
    laplace: [0.05, 10],
    bilaplace: [-5, 5],
    invlaplace: [0, 10],
    fourier: [-10, 10],
    invfourier: [-10, 10],
    hilbert: [-10, 10],
    fouriercos: [0, 10],
    fouriersin: [0, 10],
    hankel: [0, 10],
    ztrans: [1.05, 7],
    invztrans: [0, 30],
    mellin: [0.05, 0.95],
  };
  if (!range) return fallback[kind];
  const [lo, hi] = range;
  const width = kind === "ztrans" ? 6 : 10;
  if (Number.isFinite(lo) && Number.isFinite(hi)) {
    const pad = (hi - lo) * 0.02;
    return [lo + pad, hi - pad];
  }
  if (Number.isFinite(lo)) {
    const start = kind === "ztrans" ? Math.max(0, lo) : lo;
    return [start + 0.05, start + width];
  }
  if (Number.isFinite(hi)) return [hi - width, hi - 0.05];
  return fallback[kind];
}

export interface TransformOptions {
  /** The input variable; the table's default when not given. */
  from?: string;
  to?: string;
  /** The graph's slider values, for letters. */
  values?: Record<string, number>;
}

export function transform(
  kind: TransformKind,
  input: Node,
  options: TransformOptions = {}
): TransformAnswer {
  const info = transformInfo(kind);
  const values = options.values ?? {};
  // As Physics Lab reads every input: |t| as abs, and n(0.5) as a product
  // when n is a value, not a function.
  const letters = new Set(
    identifiersIn(input).filter((name) => name.length === 1 || name in values)
  );
  const f = normsToAbs(implicitProducts(input, letters));
  const from = options.from ?? guessVariable(f, info.from);
  const to = options.to ?? info.to;
  let exact: ExactAnswer | undefined;
  let refusal: string | undefined;
  let substituted: string[] = [];
  const reason = (error: TransformError) =>
    error.message === "NEEDS_NUMBERS"
      ? "The exact answer needs every letter to have a value."
      : error.message === "NOT_RATIONAL"
        ? "No exact rule reaches this signal; the numerical transform still works."
        : error.message;
  try {
    exact = tidy(exactFor(kind, f, from, to));
  } catch (error) {
    if (!(error instanceof TransformError)) throw error;
    refusal = reason(error);
    // Whatever the reason, the graph's values for the letters may be what
    // the exact route needs: partial fractions and signs need numbers.
    const s = substitute(f, values, from);
    if (s.used.length) {
      try {
        exact = tidy(exactFor(kind, s.node, from, to));
        substituted = s.used;
        refusal = undefined;
      } catch (again) {
        if (!(again instanceof TransformError)) throw again;
        refusal = reason(again);
      }
    }
  }
  // The numerical transform always uses the graph's values.
  const numericInput = substitute(f, values, from).node;
  const numeric = numericFor(kind, numericInput, from);
  const domain = domainFor(kind, exact?.range);
  const answer: TransformAnswer = {
    info,
    from,
    to,
    exact,
    refusal,
    substituted,
    numeric,
    domain,
  };
  if (exact)
    answer.check = compare(
      exact,
      numeric,
      domain,
      values,
      to,
      !!info.discreteOut
    );
  return answer;
}

/**
 * The tables build answers term by term, and a sign can come out twice:
 * fold collects, and tidySigns puts each minus where a reader writes it:
 * 2w/q rather than -(-2w)/q, b - a rather than -(a - b).
 */
function tidy(exact: ExactAnswer): ExactAnswer {
  return {
    ...exact,
    re: tidySigns(fold(exact.re)),
    im: tidySigns(fold(exact.im)),
  };
}

/** The free letter the signal is a function of, when the default is absent. */
function guessVariable(f: Node, preferred: string): string {
  if (dependsOn(f, preferred)) return preferred;
  const free = identifiersIn(f).filter((n) => n !== "pi" && n !== "e");
  return free.length === 1 ? free[0] : preferred;
}

/** The exact answer at a point, with the graph's values for its letters. */
export function exactAt(
  exact: ExactAnswer,
  to: string,
  x: number,
  values: Record<string, number> = {}
): C {
  const b = { ...values, [to]: x };
  return { re: evaluate(exact.re, b), im: evaluate(exact.im, b) };
}

function compare(
  exact: ExactAnswer,
  numeric: (x: number) => C,
  [a, b]: [number, number],
  values: Record<string, number>,
  to: string,
  discrete: boolean
): { maxError: number; samples: number } | undefined {
  const xs = discrete
    ? [0, 1, 2, 3, 5, 8, 13]
    : [0.13, 0.29, 0.47, 0.61, 0.83].map((u) => a + (b - a) * u * 0.6);
  let maxError = 0;
  let samples = 0;
  for (const x of xs) {
    const e = exactAt(exact, to, x, values);
    const n = numeric(x);
    if (![e.re, e.im, n.re, n.im].every(Number.isFinite)) continue;
    const scale = Math.max(1, Math.hypot(e.re, e.im));
    maxError = Math.max(maxError, Math.hypot(e.re - n.re, e.im - n.im) / scale);
    samples++;
  }
  return samples ? { maxError, samples } : undefined;
}

/** Samples for a graph: the exact answer where there is one, else the numerical. */
export function samples(
  answer: TransformAnswer,
  count = 160,
  values: Record<string, number> = {}
) {
  const [a, b] = answer.domain;
  const xs = answer.info.discreteOut
    ? Array.from({ length: Math.round(b - a) + 1 }, (_, i) => a + i)
    : Array.from({ length: count }, (_, i) => a + ((b - a) * i) / (count - 1));
  return xs.map((x) => {
    const v = answer.exact
      ? exactAt(answer.exact, answer.to, x, values)
      : answer.numeric(x);
    return { x, re: v.re, im: v.im };
  });
}
