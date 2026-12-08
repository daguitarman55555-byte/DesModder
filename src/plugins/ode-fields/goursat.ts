/**
 * The Goursat problem: u_xt = F(x, t), with u given on a line of constant t
 * and on a line of constant x.
 *
 * It is not an evolution equation (u_t is not given in terms of u), so the
 * method of lines does not apply; it is easier than one. Integrating once
 * in t and once in x,
 *
 *   u(x, t) = g(x) + h(t) − g(x₀) + ∫_{x₀}^{x} ∫_{t₀}^{t} F(r, s) ds dr,
 *
 * where g is u on t = t₀ and h is u on x = x₀; they must agree at the
 * corner. The drawing evaluates this by quadrature, so every such row
 * draws; the exact solution (pdeExact's goursat) is looked for after.
 */
import type { Config } from "../../../text-mode-core";
import {
  compileExpression,
  constantOf,
  splitEquals,
  type Definitions,
} from "./equation";
import { partialsIn } from "./pde";
import { topLevelParts } from "./starts";

export interface Goursat {
  unknown: string;
  /** u_xt as a function of x and t. */
  F: (x: number, t: number) => number;
  latex: string;
}

/** u on one data line: t = at (line "t"), or x = at (line "x"). */
export interface GoursatData {
  line: "t" | "x";
  at: number;
  f: (s: number) => number;
}

const PROBES: [number, number][] = [
  [0.31, 0.73],
  [-1.13, 0.41],
  [2.07, 1.53],
];

/**
 * A row u_xt = F(x, t); undefined when its only derivative is not the
 * mixed one, an error when it is but the row is not of this form.
 */
export function readGoursat(
  latex: string,
  cfg: Config,
  definitions: Definitions
): Goursat | { error: string } | undefined {
  const partials = partialsIn(latex);
  if (!partials.length) return undefined;
  const mixed = (vars: string[]) =>
    vars.length === 2 && vars.includes("x") && vars.includes("t");
  if (!partials.every((p) => mixed(p.vars))) return undefined;
  const [{ unknown }] = partials;
  if (partials.some((p) => p.unknown !== unknown)) return undefined;
  const sides = splitEquals(latex);
  if (sides.length !== 2) return undefined;
  const names = new Set(partials.map((p) => `${unknown}_${p.vars.join("")}`));
  let E: (values: Record<string, number>) => number;
  try {
    E = compileExpression(
      String.raw`\left(${sides[0]}\right)-\left(${sides[1]}\right)`,
      cfg,
      ["x", "t", unknown, ...names],
      definitions
    );
  } catch (e) {
    return { error: (e as Error).message };
  }
  const at = (x: number, t: number, u: number, d: number) => {
    const values: Record<string, number> = { x, t, [unknown]: u };
    for (const n of names) values[n] = d;
    return E(values);
  };
  const close = (a: number, b: number) =>
    Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a) + Math.abs(b));
  for (const [x, t] of PROBES) {
    const e0 = at(x, t, 0, 0);
    const a = at(x, t, 0, 1) - e0;
    if (
      !Number.isFinite(a) ||
      Math.abs(a) < 1e-12 ||
      !close(at(x, t, 0, 2) - e0, 2 * a)
    )
      return {
        error: `Mixed-derivative equations are solved in the form ${unknown}_xt = F(x, t).`,
      };
    if (!close(at(x, t, 1.7, 0), e0))
      return {
        error: `${unknown}_xt = F(x, t) is solved; F may not contain ${unknown} itself.`,
      };
  }
  return {
    unknown,
    latex,
    F: (x, t) => {
      const e0 = at(x, t, 0, 0);
      return -e0 / (at(x, t, 0, 1) - e0);
    },
  };
}

/** u(x, c) = g(x) or u(c, t) = h(t), for the Goursat row in `unknown`. */
export function readGoursatData(
  latex: string,
  unknown: string,
  cfg: Config,
  definitions: Definitions
): GoursatData | { error: string } | undefined {
  const m = /^(\\?[a-zA-Z]+)\\left\((.+)\\right\)=(.+)$/.exec(latex.trim());
  if (!m || m[1].replace(/^\\/, "") !== unknown) return undefined;
  const args = topLevelParts(m[2]).map((s) => s.trim());
  if (args.length !== 2) return undefined;
  const [first, second] = args;
  try {
    if (first === "x" && second !== "t") {
      const f = compileExpression(m[3], cfg, ["x"], definitions);
      return {
        line: "t",
        at: constantOf(second, cfg, definitions),
        f: (x) => f({ x }),
      };
    }
    if (second === "t" && first !== "x") {
      const f = compileExpression(m[3], cfg, ["t"], definitions);
      return {
        line: "x",
        at: constantOf(first, cfg, definitions),
        f: (t) => f({ t }),
      };
    }
  } catch (e) {
    return { error: (e as Error).message };
  }
  return undefined;
}

/** Intervals of the Simpson rule in t. */
const SIMPSON = 32;

/**
 * u(x, t) at each of `xs` (increasing, evenly spaced), by the formula
 * above: Simpson in t for each x, then the trapezoid rule outward from x₀.
 */
export function goursatProfile(
  F: (x: number, t: number) => number,
  g: GoursatData,
  h: GoursatData,
  xs: readonly number[],
  t: number
): number[] {
  const x0 = h.at;
  const t0 = g.at;
  const inner = (x: number) => {
    const step = (t - t0) / SIMPSON;
    if (step === 0) return 0;
    let sum = F(x, t0) + F(x, t);
    for (let i = 1; i < SIMPSON; i++)
      sum += (i % 2 ? 4 : 2) * F(x, t0 + i * step);
    return (sum * step) / 3;
  };
  const corner = g.f(x0);
  const base = h.f(t) - corner;
  // ∫ from x₀ to each x: from x₀ to the nearest grid point, then along.
  const G = xs.map(inner);
  const dx = xs.length > 1 ? xs[1] - xs[0] : 1;
  const k = Math.min(xs.length - 1, Math.max(0, Math.round((x0 - xs[0]) / dx)));
  const Gx0 = inner(x0);
  const integral = new Array<number>(xs.length);
  integral[k] = ((xs[k] - x0) * (Gx0 + G[k])) / 2;
  for (let i = k + 1; i < xs.length; i++)
    integral[i] = integral[i - 1] + (dx * (G[i - 1] + G[i])) / 2;
  for (let i = k - 1; i >= 0; i--)
    integral[i] = integral[i + 1] - (dx * (G[i] + G[i + 1])) / 2;
  return xs.map((x, i) => g.f(x) + base + integral[i]);
}
