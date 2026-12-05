/**
 * First-order PDEs solved by characteristics: a u_x + b u_t = c, where a, b
 * and c may depend on x, t and u. Step 2 of widening ODE Fields (2026-12-04),
 * built first for the mock-up in docs/mockups/pde-characteristics.
 *
 * The method: along the curves dx/ds = a, dt/ds = b the PDE is the ODE
 * du/ds = c, so u is carried from its data line along each curve. Where
 * neighbouring curves meet, u would take two values at once. Each step below
 * is checked in characteristics.unit.test.ts against a solution known in
 * closed form.
 *
 * Where the curves meet, the PDE gives two different answers, which explains
 * the two ways to draw it:
 * - the fold: every characteristic carries on, and u is multi-valued past the
 *   breaking time. This is what the equation literally says.
 * - the shock: for a conservation law u_t + f(u)_x = 0 with a convex or
 *   concave flux, the entropy (weak) solution, which is the physical one.
 *   It comes from the Lax–Oleinik formula, so no time-stepping smears the
 *   shock. A flux with an inflection point, which needs the convex-hull
 *   rule, is refused by name.
 */
import type { Config } from "../../../text-mode-core";
import {
  compileExpression,
  constantOf,
  identifiersOf,
  type Definitions,
} from "./equation";
import { traceIVP } from "./integrator";
import { splitStarts, topLevelParts } from "./starts";
import type { Bounds } from "./system";

export type { Bounds };

export interface PDE {
  /** The unknown, usually u. */
  unknown: string;
  /** Horizontal, then vertical: (x, t), or (x, y). */
  names: [string, string];
  /**
   * a, b, c at once, of (h, v, u): the PDE is a u_h + b u_v = c. One call
   * per point, since the three share the compiled left side.
   */
  abc: (h: number, v: number, u: number) => [number, number, number];
  kind: "linear" | "semilinear" | "quasilinear";
  /**
   * u_v + s(u) u_h = 0, after dividing by b: a conservation law with flux
   * f' = s, the only kind with a shock rule.
   */
  speed?: (u: number) => number;
  /** The equation without starting data typed after it. */
  latex: string;
}

/** u given along one line: v = at (fixed 1), or h = at (fixed 0). */
export interface Data {
  /** Which variable is held fixed on the data line: 0 for h, 1 for v. */
  fixed: 0 | 1;
  at: number;
  g: (s: number) => number;
  latex: string;
}

export type Read<T> = T | { error: string };
export const failed = <T>(r: Read<T> | undefined): r is { error: string } =>
  !!r && typeof r === "object" && "error" in r;

/** Splits at the first top-level `=`. */
function sides(latex: string): [string, string] | undefined {
  let depth = 0;
  for (let i = 0; i < latex.length; i++) {
    if (latex.startsWith("\\left", i)) {
      depth++;
      i += 4;
    } else if (latex.startsWith("\\right", i)) {
      depth--;
      i += 5;
    } else if (latex[i] === "{") depth++;
    else if (latex[i] === "}") depth--;
    else if (latex[i] === "=" && depth === 0)
      return [latex.slice(0, i), latex.slice(i + 1)];
  }
  return undefined;
}

// u_x, or a Greek unknown: Desmos names \rho_{x} "rho_x".
const PARTIAL = /^([a-zA-Z]+)_([a-zA-Z])$/;
// Points to test linearity and dependence on u at. Not round numbers, so a
// coefficient does not vanish there by accident.
const PROBES: [number, number, number][] = [
  [0.31, 0.73, 0.23],
  [-1.13, 0.41, 0.91],
  [2.07, 1.53, -0.61],
  [0.57, -0.83, 1.71],
];

/** Reads a first-order PDE row: `u_{t}+uu_{x}=0`, perhaps with `{g(x)}`. */
export function readPDE(
  source: string,
  cfg: Config,
  definitions: Definitions = new Map()
): Read<PDE & { inline?: string }> {
  const { latex, starts } = splitStarts(source.trim());
  const split = sides(latex);
  if (!split) return { error: "Not an equation." };
  let ids: Set<string>;
  try {
    ids = new Set([
      ...identifiersOf(split[0], cfg),
      ...identifiersOf(split[1], cfg),
    ]);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const partials = [...ids]
    .map((s) => PARTIAL.exec(s))
    .filter((m): m is RegExpExecArray => !!m && !definitions.has(m[0]));
  if (!partials.length) return { error: "No partial derivative like u_x." };
  const [[, unknown]] = partials;
  if (partials.some((m) => m[1] !== unknown))
    return { error: "One unknown at a time: u_x and u_t, not u_x and w_t." };
  const vars = [...new Set(partials.map((m) => m[2]))];
  if (vars.length !== 2)
    return {
      error: `A first-order PDE needs both partial derivatives, like ${unknown}_x and ${unknown}_t.`,
    };
  // The vertical axis is time when there is one.
  const v = vars.includes("t") ? "t" : vars.includes("y") ? "y" : vars[1];
  const h = vars.find((n) => n !== v)!;
  const p = `${unknown}_${h}`;
  const q = `${unknown}_${v}`;
  let F: (env: Record<string, number>) => number;
  try {
    F = compileExpression(
      String.raw`\left(${split[0]}\right)-\left(${split[1]}\right)`,
      cfg,
      [h, v, unknown, p, q],
      definitions
    );
  } catch (e) {
    return { error: (e as Error).message };
  }
  const env: Record<string, number> = {};
  const at = (H: number, V: number, U: number, P: number, Q: number) => {
    env[h] = H;
    env[v] = V;
    env[unknown] = U;
    env[p] = P;
    env[q] = Q;
    return F(env);
  };
  // Linear in the derivatives: F(p, q) = F(0, 0) + a p + b q exactly.
  let checked = 0;
  for (const [H, V, U] of PROBES) {
    const f00 = at(H, V, U, 0, 0);
    const a = at(H, V, U, 1, 0) - f00;
    const b = at(H, V, U, 0, 1) - f00;
    const f = at(H, V, U, 2, -3);
    const g = at(H, V, U, -1.5, 0.5);
    if (![f00, a, b, f, g].every(Number.isFinite)) continue;
    checked++;
    const tol = 1e-9 * (1 + Math.abs(f00) + Math.abs(a) + Math.abs(b));
    if (
      Math.abs(f - (f00 + 2 * a - 3 * b)) > 6 * tol ||
      Math.abs(g - (f00 - 1.5 * a + 0.5 * b)) > 6 * tol
    )
      return {
        error: `${p} and ${q} must appear to the first power, as in a ${p} + b ${q} = c. Fully nonlinear equations such as ${p}² + ${q}² = 1 come later.`,
      };
  }
  if (!checked)
    return { error: "The equation is undefined at every test point." };
  const abc = (H: number, V: number, U: number): [number, number, number] => {
    const f00 = at(H, V, U, 0, 0);
    return [at(H, V, U, 1, 0) - f00, at(H, V, U, 0, 1) - f00, -f00];
  };
  const close = (x: number, y: number) =>
    Math.abs(x - y) <= 1e-9 * (1 + Math.abs(x) + Math.abs(y));
  let quasi = false;
  let affine = true;
  let conservation = true;
  const [H0, V0] = [PROBES[0][0], PROBES[0][1]];
  for (const [H, V, U] of PROBES) {
    const [a0, b0, c0] = abc(H, V, U);
    const [a1, b1, c1] = abc(H, V, U + 0.37);
    const [, , c2] = abc(H, V, U + 0.74);
    if (!close(a0, a1) || !close(b0, b1)) quasi = true;
    if (!close(c1 - c0, c2 - c1)) affine = false;
    // A conservation law: no source, and a speed a/b that depends on u alone.
    const [a2, b2] = abc(H0, V0, U);
    if (!close(c0 / b0, 0) || !close(a0 / b0, a2 / b2)) conservation = false;
  }
  const speed = conservation
    ? (U: number) => {
        const [a, b] = abc(H0, V0, U);
        return a / b;
      }
    : undefined;
  if (starts.length > 1 || (starts[0] && starts[0].length !== 1))
    return {
      error: `Type the data on ${v} = 0 as one function of ${h}: {e^{-${h}^2}}.`,
    };
  return {
    unknown,
    names: [h, v],
    abc,
    kind: quasi ? "quasilinear" : affine ? "linear" : "semilinear",
    speed,
    latex,
    inline: starts[0]?.[0],
  };
}

/** Data typed after the equation, `{g(x)}`: u on the line v = 0. */
export function inlineData(
  pde: PDE,
  latex: string,
  cfg: Config,
  definitions: Definitions = new Map()
): Read<Data> {
  try {
    return {
      fixed: 1,
      at: 0,
      g: one(
        compileExpression(latex, cfg, [pde.names[0]], definitions),
        pde.names[0]
      ),
      latex,
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

const one =
  (f: (env: Record<string, number>) => number, name: string) => (s: number) =>
    f({ [name]: s });

const DATA = /^\\?([a-zA-Z]+)\\left\((.+)\\right\)=(.+)$/;

/**
 * A data row: `u(x, 0) = g(x)` gives u on t = 0; `u(0, t) = h(t)` gives u
 * on x = 0. Undefined when the row is not data for this PDE.
 */
export function readData(
  latex: string,
  pde: PDE,
  cfg: Config,
  definitions: Definitions = new Map()
): Read<Data> | undefined {
  const m = DATA.exec(latex.trim());
  if (!m || m[1] !== pde.unknown) return undefined;
  const args = topLevelParts(m[2]);
  if (args.length !== 2) return undefined;
  const [h, v] = pde.names;
  try {
    if (args[0] === h && args[1] !== v)
      return {
        fixed: 1,
        at: constantOf(args[1], cfg, definitions),
        g: one(compileExpression(m[3], cfg, [h], definitions), h),
        latex: m[3],
      };
    if (args[1] === v && args[0] !== h)
      return {
        fixed: 0,
        at: constantOf(args[0], cfg, definitions),
        g: one(compileExpression(m[3], cfg, [v], definitions), v),
        latex: m[3],
      };
  } catch (e) {
    return { error: (e as Error).message };
  }
  return {
    error: `Give ${pde.unknown} on a line: ${pde.unknown}(${h}, 0) = … or ${pde.unknown}(0, ${v}) = ….`,
  };
}

// ---- characteristics --------------------------------------------------------

export interface CharPoint {
  h: number;
  v: number;
  u: number;
}

export interface Characteristic {
  /** Where it starts on the data line: h, or v when h is fixed. */
  foot: number;
  /**
   * Points at equal steps of σ, the arclength in view units (a view's width
   * across counts 1, its height up counts 1), backward then forward, so that
   * neighbours can be compared index by index. `origin` is the foot's index.
   */
  points: CharPoint[];
  origin: number;
  /** σ runs along the field (1) or against it (−1). */
  orient: number;
}

export interface Fold {
  h: number;
  v: number;
  /** The foot of the characteristic that folds there. */
  foot: number;
  /** Steps of σ from the data line, for a fold found between neighbours. */
  steps?: number;
  /** The two neighbours' feet, for a fold found between them. */
  between?: [number, number];
  /** A jump in the data: the curves cross at once, on the data line. */
  atOnce?: boolean;
}

export interface Solution {
  pde: PDE;
  data: Data;
  view: Bounds;
  /** Every characteristic traced, in order of foot. */
  chars: Characteristic[];
  /** The step in σ between stored points. */
  step: number;
  /** Where neighbouring characteristics first meet: the edge of the fold. */
  folds: Fold[];
  /**
   * The first meeting, forward from the data line: the breaking time when v
   * is time. Refined by the variational equation where the data is smooth.
   */
  breaking?: Fold;
  /** Why no characteristic could start, if none could. */
  error?: string;
}

const SAMPLES_PER_VIEW = 100;

function sizes(view: Bounds) {
  return { W: view.right - view.left, H: view.top - view.bottom };
}

/** The data line's feet that matter: the view's span, and a view each side. */
function feetRange(data: Data, view: Bounds) {
  const { W, H } = sizes(view);
  return data.fixed === 1
    ? [view.left - W, view.right + W]
    : [view.bottom - H, view.top + H];
}

function startOf(data: Data, foot: number): CharPoint {
  return data.fixed === 1
    ? { h: foot, v: data.at, u: data.g(foot) }
    : { h: data.at, v: foot, u: data.g(foot) };
}

/** The unit field d(h, v, u)/dσ, in view units for h and v. */
function field(pde: PDE, view: Bounds) {
  const { W, H } = sizes(view);
  return (h: number, v: number, u: number): [number, number, number] => {
    const [a, b, c] = pde.abc(h, v, u);
    const n = Math.hypot(a / W, b / H);
    return [a / n, b / n, c / n];
  };
}

/**
 * One characteristic through its foot, both ways, resampled at equal σ.
 * `sign` > 0 is the side of the data line the field points into first.
 */
export function characteristic(
  pde: PDE,
  data: Data,
  foot: number,
  view: Bounds,
  reach = 4
): Characteristic | undefined {
  const { W, H } = sizes(view);
  const start = startOf(data, foot);
  if (!Number.isFinite(start.u)) return undefined;
  const [a, b] = pde.abc(start.h, start.v, start.u);
  // Across the data line: b for v fixed, a for h fixed.
  const across = data.fixed === 1 ? b / H : a / W;
  const n = Math.hypot(a / W, b / H);
  if (!(n > 0) || Math.abs(across / n) < 1e-9) return undefined;
  const f = field(pde, view);
  // Orient σ so that it leaves the data line to the positive side of the
  // fixed variable: forward in time for data at t = t0.
  const orient = Math.sign(across);
  // A characteristic is followed until it is a quarter view outside: one
  // that has left the view sideways does not come back into it here.
  const region = {
    left: view.left - W,
    right: view.right + W,
    bottom: view.bottom - H / 4,
    top: view.top + H / 4,
  };
  const step = 1 / SAMPLES_PER_VIEW;
  // Where a and b both vanish the characteristics meet (the origin for
  // x u_x + y u_y = u): stop there rather than spend steps on it.
  const still = (h: number, v: number, u: number) => {
    const [a2, b2] = pde.abc(h, v, u);
    return Math.hypot(a2 / W, b2 / H) < 1e-6 * n ? -1 : 1;
  };
  const run = (dir: number) => {
    const trace = traceIVP(
      (_s, [h, v, u]) => {
        const d = f(h, v, u);
        return [orient * d[0], orient * d[1], orient * d[2]];
      },
      0,
      [start.h, start.v, start.u],
      dir * reach,
      {
        rtol: 1e-9,
        atol: 1e-11,
        // Five samples a step: the Hermite resampling below is accurate to
        // 1e-8 across it, and the trace is five times cheaper.
        maxStep: 5 * step,
        maxSteps: 2000,
        maxMilliseconds: 30,
        method: "explicit",
        guard: (_s, [h, v, u]) => [
          h - region.left,
          region.right - h,
          v - region.bottom,
          region.top - v,
          Number.isFinite(u) ? still(h, v, u) : -1,
        ],
      }
    );
    // Resampled at σ = 0, step, 2 step, … by cubic Hermite interpolation
    // with the field's own slopes: fourth order, as accurate as the
    // integrator. Straight lines between its points were off by 3e-5.
    const out: CharPoint[] = [];
    const pts = trace.points;
    const slope = pts.map((p) => {
      const d = f(p.state[0], p.state[1], p.state[2]);
      return [orient * d[0], orient * d[1], orient * d[2]];
    });
    let k = 1;
    for (let j = 0; ; j++) {
      const s = dir * j * step;
      while (k < pts.length && dir * pts[k].x < dir * s) k++;
      if (k >= pts.length) break;
      const p0 = pts[k - 1];
      const p1 = pts[k];
      const span = p1.x - p0.x;
      const w = span === 0 ? 0 : (s - p0.x) / span;
      const at = (i: number) =>
        hermite(
          p0.state[i],
          slope[k - 1][i],
          p1.state[i],
          slope[k][i],
          w,
          span
        );
      out.push({ h: at(0), v: at(1), u: at(2) });
    }
    if (!out.length) out.push(start);
    return out;
  };
  const forward = run(1);
  const backward = run(-1);
  return {
    foot,
    points: [...backward.slice(1).reverse(), ...forward],
    origin: backward.length - 1,
    orient,
  };
}

/** The cubic through (0, p0) and (1, p1) with slopes d0, d1 per unit `span`. */
function hermite(
  p0: number,
  d0: number,
  p1: number,
  d1: number,
  w: number,
  span: number
) {
  const w2 = w * w;
  const w3 = w2 * w;
  return (
    (2 * w3 - 3 * w2 + 1) * p0 +
    (w3 - 2 * w2 + w) * span * d0 +
    (-2 * w3 + 3 * w2) * p1 +
    (w3 - w2) * span * d1
  );
}

/**
 * Where a characteristic first folds against its neighbours, by the
 * variational equation: the curve's sideways spread J = ∂(h, v)/∂foot × the
 * direction reaches 0. Forward from the data line only. Exact to the
 * integrator's tolerance where the data is smooth.
 */
export function foldOf(
  pde: PDE,
  data: Data,
  foot: number,
  view: Bounds,
  reach = 4
): Fold | undefined {
  const { W, H } = sizes(view);
  const start = startOf(data, foot);
  const e = 1e-6 * (data.fixed === 1 ? W : H);
  const dg = (data.g(foot + e) - data.g(foot - e)) / (2 * e);
  if (!Number.isFinite(start.u) || !Number.isFinite(dg)) return undefined;
  const f = field(pde, view);
  const [a0, b0] = pde.abc(start.h, start.v, start.u);
  const orient = Math.sign(data.fixed === 1 ? b0 : a0);
  if (!orient) return undefined;
  const su = Math.max(1, Math.abs(start.u));
  // State: h, v, u and their derivatives by the foot.
  const rhs = (_s: number, y: readonly number[]): number[] => {
    const [h, v, u, dh, dv, du] = y;
    const d = f(h, v, u);
    const norm = Math.hypot(dh / W, dv / H, du / su) || 1;
    const k = 1e-6 / norm;
    const fp = f(h + k * dh, v + k * dv, u + k * du);
    const fm = f(h - k * dh, v - k * dv, u - k * du);
    return [
      orient * d[0],
      orient * d[1],
      orient * d[2],
      (orient * (fp[0] - fm[0])) / (2 * k),
      (orient * (fp[1] - fm[1])) / (2 * k),
      (orient * (fp[2] - fm[2])) / (2 * k),
    ];
  };
  const initial =
    data.fixed === 1
      ? [start.h, start.v, start.u, 1, 0, dg]
      : [start.h, start.v, start.u, 0, 1, dg];
  // J > 0 at the start, by the orientation; a sign change is a fold.
  const J = (y: readonly number[]) => {
    const d = f(y[0], y[1], y[2]);
    return orient * ((y[3] / W) * (d[1] / H) - (y[4] / H) * (d[0] / W));
  };
  const sign0 = Math.sign(J(initial)) || 1;
  let found: Fold | undefined;
  let last = initial;
  traceIVP(rhs, 0, initial, reach, {
    rtol: 1e-10,
    atol: 1e-12,
    maxStep: 1 / SAMPLES_PER_VIEW,
    maxSteps: 8000,
    maxMilliseconds: 200,
    method: "explicit",
    guard: (_s, y) => [
      y[0] - (view.left - W),
      view.right + W - y[0],
      y[1] - (view.bottom - H),
      view.top + H - y[1],
    ],
    accepted: (_s, y) => {
      const j0 = sign0 * J(last);
      const j1 = sign0 * J(y);
      if (j1 <= 0 && j0 > 0) {
        const w = j0 / (j0 - j1);
        found = {
          h: last[0] + w * (y[0] - last[0]),
          v: last[1] + w * (y[1] - last[1]),
          foot,
        };
        return "complete";
      }
      last = [...y];
      return undefined;
    },
  });
  return found;
}

/** Feet evenly spaced along the data line, `spacing` view widths apart. */
export function solve(
  pde: PDE,
  data: Data,
  view: Bounds,
  spacing = 1 / 60
): Solution {
  const { W, H } = sizes(view);
  const [from, to] = feetRange(data, view);
  const unit = data.fixed === 1 ? W : H;
  const chars: Characteristic[] = [];
  for (let s = from; s <= to + 1e-12; s += spacing * unit) {
    const c = characteristic(pde, data, s, view);
    if (c) chars.push(c);
  }
  const solution: Solution = {
    pde,
    data,
    view,
    chars,
    step: 1 / SAMPLES_PER_VIEW,
    folds: [],
  };
  if (!chars.length) {
    solution.error = `The data line ${data.fixed === 1 ? pde.names[1] : pde.names[0]} = ${data.at} runs along the characteristics there, so it cannot carry ${pde.unknown} off it.`;
    return solution;
  }
  // Discrete folds: neighbours at the same σ, compared across the direction
  // of travel. Their sideways order flips where they have crossed. This
  // catches a jump in the data, where the variational equation sees nothing.
  for (let i = 0; i + 1 < chars.length; i++) {
    const A = chars[i];
    const B = chars[i + 1];
    let sign0 = 0;
    for (let j = 1; ; j++) {
      const ia = A.origin + j;
      const ib = B.origin + j;
      if (ia + 1 >= A.points.length || ib >= B.points.length) break;
      const p = A.points[ia];
      const q = B.points[ib];
      const t0 = A.points[ia - 1];
      const t1 = A.points[ia + 1];
      const cross =
        ((q.h - p.h) / W) * ((t1.v - t0.v) / H) -
        ((q.v - p.v) / H) * ((t1.h - t0.h) / W);
      if (!sign0) {
        sign0 = Math.sign(cross);
        continue;
      }
      if (Math.sign(cross) === -sign0) {
        solution.folds.push({
          h: (p.h + q.h) / 2,
          v: (p.v + q.v) / 2,
          foot: (A.foot + B.foot) / 2,
          steps: j,
          between: [A.foot, B.foot],
        });
        break;
      }
    }
  }
  solution.breaking = firstFold(solution);
  return solution;
}

/** Earliest along the vertical when it is the time, else nearest the line. */
function earlier(data: Data, a: Fold, b: Fold) {
  const da =
    data.fixed === 1 ? Math.abs(a.v - data.at) : Math.abs(a.h - data.at);
  const db =
    data.fixed === 1 ? Math.abs(b.v - data.at) : Math.abs(b.h - data.at);
  return da <= db;
}

function firstFold(sol: Solution): Fold | undefined {
  const { data, pde, view } = sol;
  if (!sol.folds.length) return undefined;
  const best = sol.folds.reduce((a, b) => (earlier(data, a, b) ? a : b));
  const unit =
    data.fixed === 1 ? view.right - view.left : view.top - view.bottom;
  // Neighbours that crossed first may straddle a jump in
  // the data. If the data really jumps between them, the curves cross at
  // once, on the data line, at the jump.
  if (best.between) {
    let [a, b] = best.between;
    for (let k = 0; k < 60 && b - a > 1e-12 * unit; k++) {
      const mid = (a + b) / 2;
      if (
        Math.abs(data.g(mid) - data.g(a)) >= Math.abs(data.g(b) - data.g(mid))
      )
        b = mid;
      else a = mid;
    }
    const jump = (a + b) / 2;
    const e = 1e-9 * unit;
    const size = Math.abs(data.g(jump + e) - data.g(jump - e));
    const scale = Math.abs(data.g(best.between[1]) - data.g(best.between[0]));
    if (size > 0.5 * scale && size > 1e-9)
      return data.fixed === 1
        ? { h: jump, v: data.at, foot: jump, atOnce: true }
        : { h: data.at, v: jump, foot: jump, atOnce: true };
  }
  // Refine on the variational fold, by golden section on the foot.
  const spacing =
    sol.chars.length > 1 ? sol.chars[1].foot - sol.chars[0].foot : unit / 60;
  let lo = best.foot - 2 * spacing;
  let hi = best.foot + 2 * spacing;
  const distance = (foot: number) => {
    const f = foldOf(pde, data, foot, view);
    if (!f) return Infinity;
    return data.fixed === 1 ? Math.abs(f.v - data.at) : Math.abs(f.h - data.at);
  };
  const r = (Math.sqrt(5) - 1) / 2;
  let x1 = hi - r * (hi - lo);
  let x2 = lo + r * (hi - lo);
  let f1 = distance(x1);
  let f2 = distance(x2);
  for (let k = 0; k < 40 && hi - lo > 1e-9 * unit; k++) {
    if (f1 < f2) {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - r * (hi - lo);
      f1 = distance(x1);
    } else {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + r * (hi - lo);
      f2 = distance(x2);
    }
  }
  const refined = foldOf(pde, data, (lo + hi) / 2, view);
  if (!refined) return best;
  return earlier(data, refined, best) ||
    Math.abs(
      (data.fixed === 1 ? refined.v - best.v : refined.h - best.h) /
        (data.fixed === 1 ? view.top - view.bottom : unit)
    ) < 0.05
    ? refined
    : best;
}

/**
 * The fold solution at v = T: every characteristic's crossing of the line,
 * in order of foot. Past the breaking time it doubles back: u multi-valued.
 * Each run of crossings is one piece of curve.
 */
export function foldProfile(sol: Solution, T: number): CharPoint[][] {
  const pieces: CharPoint[][] = [];
  let piece: CharPoint[] = [];
  const f = field(sol.pde, sol.view);
  for (const c of sol.chars) {
    let hit: CharPoint | undefined;
    const pts = c.points;
    for (let j = 1; j < pts.length; j++) {
      const p = pts[j - 1];
      const q = pts[j];
      if ((p.v - T) * (q.v - T) <= 0 && p.v !== q.v) {
        // The crossing on the Hermite cubic between the two, by Newton.
        const dp = f(p.h, p.v, p.u).map((x) => c.orient * x);
        const dq = f(q.h, q.v, q.u).map((x) => c.orient * x);
        const s = sol.step;
        const at = (i: 0 | 1 | 2, w: number) =>
          hermite([p.h, p.v, p.u][i], dp[i], [q.h, q.v, q.u][i], dq[i], w, s);
        let w = (T - p.v) / (q.v - p.v);
        for (let it = 0; it < 8; it++) {
          const e = 1e-6;
          const slope = (at(1, w + e) - at(1, w - e)) / (2 * e);
          if (!(Math.abs(slope) > 1e-14)) break;
          w = Math.max(0, Math.min(1, w - (at(1, w) - T) / slope));
        }
        hit = { h: at(0, w), v: T, u: at(2, w) };
        break;
      }
    }
    if (hit) piece.push(hit);
    else if (piece.length) {
      pieces.push(piece);
      piece = [];
    }
  }
  if (piece.length) pieces.push(piece);
  return pieces;
}

// ---- the entropy solution: Lax–Oleinik --------------------------------------

export interface Entropy {
  /** u at time v and the foot whose characteristic reaches (h, v). */
  at: (h: number, v: number) => { u: number; foot: number };
  /**
   * u along v = T, at each h, by the monotone argmin sweep. `precise` refines
   * each foot between grid points (exact fans); without it, fans are off by
   * up to half a grid step over τ, which is enough for colour.
   */
  profile: (
    T: number,
    hs: number[],
    precise?: boolean
  ) => { u: number[]; foot: number[]; fan: boolean[] };
  /**
   * Shock positions at v = T: where the best foot on either side costs the
   * same, refined by bisection off the grid.
   */
  shocksAt: (
    T: number,
    hs: number[]
  ) => { h: number; left: number; right: number }[];
  /** The flux's shape over the data's values. */
  flux: "convex" | "concave";
}

/**
 * The entropy solution of u_v + s(u) u_h = 0 with u = g on v = v0, for a
 * flux f (f' = s) convex or concave over the data's values, by the
 * Lax–Oleinik formula: u(h, v) comes from the foot y minimising
 * G(y) + τ L((h − y)/τ), with G = ∫g, L the flux's Legendre transform and
 * τ = v − v0. Shocks are where the minimising foot jumps, and fans
 * (rarefactions) where one foot serves a whole range of h.
 */
export function entropy(pde: PDE, data: Data, view: Bounds): Read<Entropy> {
  const s = pde.speed;
  if (!s)
    return {
      error: "Shocks are drawn for conservation laws u_t + f(u)_x = 0 only.",
    };
  if (data.fixed !== 1)
    return {
      error: `Shocks need the data on a line ${pde.names[1]} = constant.`,
    };
  const { W } = sizes(view);
  // The feet: wide enough that every point in view finds its own.
  const n = 3000;
  const y0 = view.left - 3 * W;
  const y1 = view.right + 3 * W;
  const dy = (y1 - y0) / (n - 1);
  const ys = Float64Array.from({ length: n }, (_, i) => y0 + i * dy);
  const gs = ys.map((y) => data.g(y));
  if (!gs.every(Number.isFinite))
    return { error: "The data must be defined along the whole line." };
  let m = Infinity;
  let M = -Infinity;
  for (const g of gs) {
    m = Math.min(m, g);
    M = Math.max(M, g);
  }
  if (M - m < 1e-12) M = m + 1e-12;
  // Is the speed monotone over [m, M]? Then f is convex (rising) or concave.
  const K = 2001;
  const ws = Float64Array.from(
    { length: K },
    (_, i) => m + ((M - m) * i) / (K - 1)
  );
  const ss = ws.map(s);
  if (!ss.every(Number.isFinite))
    return {
      error: "The speed f'(u) must be defined for every value of the data.",
    };
  let rising = 0;
  let falling = 0;
  for (let i = 1; i < K; i++) {
    const d = ss[i] - ss[i - 1];
    if (d > 1e-13 * (1 + Math.abs(ss[i]))) rising++;
    else if (d < -1e-13 * (1 + Math.abs(ss[i]))) falling++;
  }
  if (rising && falling)
    return {
      error:
        "This flux bends both ways over the data's values (an inflection point), so shocks need the convex-hull rule, which is not built yet. Showing the fold.",
    };
  // A concave flux, through w = −u: w_v + s(−w) w_h = 0 has a convex one.
  const sign = falling ? -1 : 1;
  // In w: values W_i rising, speeds S_i rising.
  const Wv = sign > 0 ? ws : ws.map((w) => -w).reverse();
  const Sv = sign > 0 ? ss : Float64Array.from(ss).reverse();
  // f(w) = ∫ s̃, trapezoid on the table.
  const Fv = new Float64Array(K);
  for (let i = 1; i < K; i++)
    Fv[i] = Fv[i - 1] + ((Sv[i] + Sv[i - 1]) / 2) * (Wv[i] - Wv[i - 1]);
  const [smin] = Sv;
  const smax = Sv[K - 1];
  /** The w whose speed is q, clamped to the data's values, by bisection. */
  const wOf = (q: number) => {
    if (q <= smin) return 0;
    if (q >= smax) return K - 1;
    let lo = 0;
    let hi = K - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (Sv[mid] <= q) lo = mid;
      else hi = mid;
    }
    const span = Sv[hi] - Sv[lo];
    return lo + (span > 0 ? (q - Sv[lo]) / span : 0);
  };
  const lerp = (arr: Float64Array, x: number) => {
    const i = Math.min(K - 2, Math.floor(x));
    const f = x - i;
    return arr[i] + f * (arr[i + 1] - arr[i]);
  };
  // L(q) = sup_w (q w − f(w)) = q w* − f(w*).
  const L = (q: number) => {
    const x = wOf(q);
    return q * lerp(Wv, x) - lerp(Fv, x);
  };
  const wAt = (q: number) => lerp(Wv, wOf(q));
  // G(y) = ∫ g̃, by adaptive Simpson per cell: it halves its way onto a jump
  // in the data, so piecewise data integrates exactly. The trapezoid rule was
  // off by half a cell's jump, which moved shocks by 0.008.
  const tol = 1e-13 * (1 + Math.abs(m) + Math.abs(M)) * W;
  const simpson = (a: number, b: number, fa: number, fm: number, fb: number) =>
    ((b - a) / 6) * (fa + 4 * fm + fb);
  const adapt = (
    a: number,
    b: number,
    fa: number,
    fm: number,
    fb: number,
    whole: number,
    depth: number
  ): number => {
    const c = (a + b) / 2;
    const fl = data.g((a + c) / 2);
    const fr = data.g((c + b) / 2);
    const left = simpson(a, c, fa, fl, fm);
    const right = simpson(c, b, fm, fr, fb);
    if (depth <= 0 || Math.abs(left + right - whole) <= 15 * tol)
      return left + right + (left + right - whole) / 15;
    return (
      adapt(a, c, fa, fl, fm, left, depth - 1) +
      adapt(c, b, fm, fr, fb, right, depth - 1)
    );
  };
  const integral = (a: number, b: number) => {
    if (b === a) return 0;
    const fa = data.g(a);
    const fb = data.g(b);
    const fm = data.g((a + b) / 2);
    return adapt(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), 48);
  };
  const G = new Float64Array(n);
  for (let i = 1; i < n; i++)
    G[i] = G[i - 1] + sign * integral(ys[i - 1], ys[i]);
  const v0 = data.at;
  const cost = (h: number, tau: number, i: number) =>
    G[i] + tau * L((h - ys[i]) / tau);
  /** The minimising foot index for h at τ, searched in [lo, hi]. */
  const argmin = (h: number, tau: number, lo: number, hi: number) => {
    // Only feet within the domain of dependence can win.
    const from = Math.max(lo, Math.floor((h - tau * smax - y0) / dy) - 1);
    const to = Math.min(hi, Math.ceil((h - tau * smin - y0) / dy) + 1);
    let best = Math.max(0, Math.min(n - 1, from));
    let bestCost = Infinity;
    for (let i = Math.max(0, from); i <= Math.min(n - 1, to); i++) {
      const c = cost(h, tau, i);
      if (c < bestCost) {
        bestCost = c;
        best = i;
      }
    }
    return best;
  };
  /** G between grid points, integrated the same way: a jump in g is a kink. */
  const Gat = (y: number) => {
    const i = Math.max(0, Math.min(n - 2, Math.floor((y - y0) / dy)));
    return G[i] + sign * integral(ys[i], y);
  };
  /**
   * The best foot between grid points i − 1 and i + 1 (kept within
   * [from, to]), by golden section on the cost with G integrated finely. In
   * a fan the minimum sits on the data's jump, which the grid misses by up to
   * half a step.
   */
  const refine = (
    h: number,
    tau: number,
    i: number,
    from = 0,
    to = n - 1
  ): { y: number; cost: number } => {
    const c = (y: number) => Gat(y) + tau * L((h - y) / tau);
    let lo = ys[Math.max(from, i - 1)];
    let hi = ys[Math.min(to, i + 1)];
    if (!(hi > lo)) return { y: ys[i], cost: c(ys[i]) };
    const r = (Math.sqrt(5) - 1) / 2;
    let x1 = hi - r * (hi - lo);
    let x2 = lo + r * (hi - lo);
    let f1 = c(x1);
    let f2 = c(x2);
    for (let k = 0; k < 40 && hi - lo > 1e-12 * W; k++) {
      if (f1 < f2) {
        hi = x2;
        x2 = x1;
        f2 = f1;
        x1 = hi - r * (hi - lo);
        f1 = c(x1);
      } else {
        lo = x1;
        x1 = x2;
        f1 = f2;
        x2 = lo + r * (hi - lo);
        f2 = c(x2);
      }
    }
    const y = (lo + hi) / 2;
    return { y, cost: c(y) };
  };
  /**
   * u at h from its foot, and whether h is in a fan. Where the foot's own
   * characteristic reaches h, its value is exact. In a fan (rarefaction) no
   * characteristic from the data reaches h, and the speed (h − y)/τ names
   * the value instead.
   */
  const value = (h: number, tau: number, foot: number) => {
    const miss = (y: number) => y + tau * s(data.g(y)) - h;
    if (Math.abs(miss(foot)) < 4 * dy + 1e-9 * W) {
      // Newton on the foot, so smooth regions are exact, not grid-accurate.
      // Only a converged root counts as reaching h: next to a fan, a grid
      // foot on the far side of the data's jump comes close without one, and
      // taking its value painted the fan's edge with the wrong colour.
      let y = foot;
      for (let k = 0; k < 20; k++) {
        const r = miss(y);
        if (Math.abs(r) <= 1e-10 * (W + Math.abs(h))) break;
        const e = 1e-7 * W;
        const d = (miss(y + e) - miss(y - e)) / (2 * e);
        if (!(Math.abs(d) > 1e-12)) break;
        const next = y - r / d;
        if (!(Math.abs(next - foot) < 3 * dy)) break;
        y = next;
      }
      if (Math.abs(miss(y)) <= 1e-9 * (W + Math.abs(h)))
        return { u: data.g(y), fan: false };
    }
    return { u: sign * wAt((h - foot) / tau), fan: true };
  };
  const at = (h: number, v: number) => {
    const tau = v - v0;
    if (tau <= 0) return { u: data.g(h), foot: h };
    const { y } = refine(h, tau, argmin(h, tau, 0, n - 1));
    return { u: value(h, tau, y).u, foot: y };
  };
  const sweep = (T: number, hs: number[]) => {
    const tau = T - v0;
    const idx = new Array<number>(hs.length);
    if (tau <= 0) return { idx, tau };
    // The minimising foot rises with h (Lax–Oleinik), so divide and conquer.
    const solve = (a: number, b: number, lo: number, hi: number) => {
      if (a > b) return;
      const mid = (a + b) >> 1;
      idx[mid] = argmin(hs[mid], tau, lo, hi);
      solve(a, mid - 1, lo, idx[mid]);
      solve(mid + 1, b, idx[mid], hi);
    };
    solve(0, hs.length - 1, 0, n - 1);
    return { idx, tau };
  };
  const profile = (T: number, hs: number[], precise = true) => {
    const { idx, tau } = sweep(T, hs);
    if (tau <= 0)
      return { u: hs.map(data.g), foot: hs.slice(), fan: hs.map(() => false) };
    const foot = hs.map((h, k) =>
      precise ? refine(h, tau, idx[k]).y : ys[idx[k]]
    );
    const values = hs.map((h, k) => value(h, tau, foot[k]));
    return {
      u: values.map((x) => x.u),
      foot,
      fan: values.map((x) => x.fan),
    };
  };
  const shocksAt = (T: number, hs: number[]) => {
    const { idx, tau } = sweep(T, hs);
    const out: { h: number; left: number; right: number }[] = [];
    if (tau <= 0) return out;
    for (let k = 1; k < hs.length; k++) {
      // A shock: the foot jumps by more than the h step could move it.
      const allowed = (hs[k] - hs[k - 1]) / dy + 3;
      if (idx[k] - idx[k - 1] <= allowed) continue;
      const ia = idx[k - 1];
      const ib = idx[k];
      // At the shock the best foot on the left branch and the best on the
      // right cost the same. Bisect on which is cheaper, each refined off the
      // grid, so the shock is placed to the integrator's accuracy rather than
      // the grid's.
      const split = (ia + ib) >> 1;
      const branches = (h: number) => {
        const l = argmin(h, tau, Math.max(0, ia - 3), split);
        const r = argmin(h, tau, split, Math.min(n - 1, ib + 3));
        return {
          left: refine(h, tau, l, Math.max(0, ia - 3), split),
          right: refine(h, tau, r, split, Math.min(n - 1, ib + 3)),
        };
      };
      let a = hs[k - 1];
      let b = hs[k];
      for (let it = 0; it < 50 && b - a > 1e-12 * W; it++) {
        const mid = (a + b) / 2;
        const { left, right } = branches(mid);
        if (left.cost <= right.cost) a = mid;
        else b = mid;
      }
      const h = (a + b) / 2;
      const { left, right } = branches(h);
      const uL = value(h, tau, left.y).u;
      const uR = value(h, tau, right.y).u;
      // Where the wave is steep but has not broken, the feet spread far apart
      // for a small step in h, and u is still continuous. Only a jump in u
      // is a shock.
      if (Math.abs(uL - uR) > 1e-3 * (M - m))
        out.push({ h, left: uL, right: uR });
    }
    return out;
  };
  return { at, profile, shocksAt, flux: sign > 0 ? "convex" : "concave" };
}

/**
 * Shock curves in the (h, v) plane: positions at `levels` times from the
 * data line to the top of the view, linked level to level by nearness. Each
 * curve then starts where its shock does: on the data line if it was there
 * at the first level (a jump in the data), or at the breaking point if it
 * begins next to it. Starting at the first sampled level instead let
 * characteristics slip under the shock's first stretch.
 */
export function shockCurves(
  ent: Entropy,
  data: Data,
  view: Bounds,
  breaking?: Fold,
  levels = 120,
  columns = 400
): { h: number; v: number }[][] {
  const { W } = sizes(view);
  const hs = Array.from(
    { length: columns },
    (_, i) => view.left - 0.2 * W + (1.4 * W * i) / (columns - 1)
  );
  const v0 = Math.max(data.at, view.bottom);
  const curves: { h: number; v: number }[][] = [];
  let open: { h: number; v: number }[][] = [];
  for (let l = 1; l <= levels; l++) {
    const T = v0 + ((view.top - v0) * l) / levels;
    if (T <= data.at) continue;
    const found = ent.shocksAt(T, hs);
    const next: { h: number; v: number }[][] = [];
    for (const s of found) {
      const p = { h: s.h, v: T };
      // Join the open curve nearest, if close enough.
      let best = -1;
      let dist = 0.05 * W;
      open.forEach((c, i) => {
        const d = Math.abs(c.at(-1)!.h - s.h);
        if (d < dist) {
          dist = d;
          best = i;
        }
      });
      if (best >= 0) {
        const [c] = open.splice(best, 1);
        c.push(p);
        next.push(c);
      } else {
        const c = [p];
        curves.push(c);
        next.push(c);
      }
    }
    open = next;
  }
  const dv = (view.top - v0) / levels;
  const kept = curves.filter((c) => c.length > 1);
  for (const c of kept) {
    const [p0, p1] = c;
    if (p0.v <= v0 + 1.5 * dv) {
      const slope = (p1.h - p0.h) / (p1.v - p0.v);
      c.unshift({ h: p0.h - (p0.v - v0) * slope, v: v0 });
    } else if (
      breaking &&
      Math.abs(p0.h - breaking.h) < 0.05 * W &&
      p0.v - breaking.v < 3 * dv &&
      p0.v >= breaking.v
    )
      c.unshift({ h: breaking.h, v: breaking.v });
  }
  return kept;
}
