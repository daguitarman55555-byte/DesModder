/**
 * PDE rows as they are typed: ∂T/∂t = ∇²T, u_tt = c²u_xx, ∂u/∂t + u∂u/∂x = 0.
 *
 * Rafael (2026-12-05): "make sure that you can say something like
 * delT/delt=grad^2T and then the pde will be plotted", and after the mock-up
 * (docs/mockups/higher-order), the heat equation as its solution, a curve
 * T(x) at a t slider or a heatmap over x and t, and first-order PDEs by their
 * characteristics.
 *
 * Every notation is first written in subscripts, u_{t}, u_{xx}, which is the
 * form characteristics.ts reads. Then:
 * - only first derivatives: a first-order PDE, solved by characteristics.
 * - a second x-derivative and a t-derivative: an evolution equation
 *   u_t = F(x, t, u, u_x, u_xx), or u_tt = F(…, u_t) for waves, solved here
 *   by the method of lines: central differences in x, classical Runge–Kutta
 *   in t, with the step kept inside RK4's stability region for the equation
 *   at hand. Numerical, and said so.
 */
import type { Config } from "../../../text-mode-core";
import {
  compileExpression,
  constantOf,
  dependenceOn,
  splitEquals,
  type Definitions,
} from "./equation";
import { splitStarts, topLevelParts } from "./starts";
import {
  CrankNicolson,
  Etdrk4,
  TAKEN,
  type Linear,
  type Reflect,
  type Stepper,
  type System,
} from "./stiff";

const NAME = String.raw`([a-zA-Z]|\\[a-zA-Z]+)`;
const VAR = String.raw`([a-zA-Z])`;

/** The row in subscripts: ∂²u/∂x² as u_{xx}, ∇²u as u_{xx}. */
export function subscriptForm(
  latex: string,
  /** Data rows below in x, y and t say ∇ is in the plane. */
  planeHint = false
): string | undefined {
  if (!/∂|∇/.test(latex)) return undefined;
  let s = latex.replace(/\\left|\\right/g, "").replace(/\s+/g, "");
  const sub = (u: string, vars: string) => {
    const name = u.startsWith("\\") ? u.slice(1) : u;
    return `${u.startsWith("\\") ? "\\" : ""}${name}_{${vars}}`;
  };
  // ∂ⁿu/∂xⁿ, ∂²u/∂x∂y and ∂u/∂x as fractions.
  s = s.replace(
    new RegExp(
      String.raw`\\frac\{∂\^\{?(\d)\}?${NAME}\}\{∂${VAR}\^\{?(\d)\}?\}`,
      "g"
    ),
    (m, n, u, v, k) => (n === k ? sub(u, v.repeat(Number(n))) : m)
  );
  s = s.replace(
    new RegExp(String.raw`\\frac\{∂\^\{?2\}?${NAME}\}\{∂${VAR}∂${VAR}\}`, "g"),
    (_, u: string, a: string, b: string) =>
      sub(u, [a, b].sort((p, q) => p.localeCompare(q)).join(""))
  );
  s = s.replace(
    new RegExp(String.raw`\\frac\{∂${NAME}\}\{∂${VAR}\}`, "g"),
    (_, u, v) => sub(u, v)
  );
  // ∂_x u and ∂_{xx} u.
  s = s.replace(
    new RegExp(String.raw`∂_\{?([a-zA-Z]+)\}?${NAME}`, "g"),
    (_, v, u) => sub(u, v)
  );
  // ∇²u is u_xx on a line and u_xx + u_yy in the plane, which a y anywhere
  // in the row says it is, or no t: ∇²u = 0 is Laplace's equation, not an
  // ODE. |∇u| is |u_x| or √(u_x² + u_y²) the same way.
  const letters = s.replace(/\\[a-zA-Z]+/g, "");
  const plane = planeHint || letters.includes("y") || !letters.includes("t");
  s = s.replace(new RegExp(String.raw`∇\^\{?2\}?${NAME}`, "g"), (_, u) =>
    plane ? `(${sub(u, "xx")}+${sub(u, "yy")})` : sub(u, "xx")
  );
  s = s.replace(
    new RegExp(String.raw`\|∇${NAME}\|(\^\{?2\}?)?`, "g"),
    (_, u, squared) => {
      const sum = plane
        ? `${sub(u, "x")}^{2}+${sub(u, "y")}^{2}`
        : `${sub(u, "x")}^{2}`;
      return squared ? `(${sum})` : `\\sqrt{${sum}}`;
    }
  );
  s = s.replace(new RegExp(String.raw`∇${NAME}`, "g"), (_, u) => sub(u, "x"));
  if (/∂|∇/.test(s)) return undefined;
  // Back to Desmos's brackets, which its parser expects around arguments.
  return s.replace(/\(/g, "\\left(").replace(/\)/g, "\\right)");
}

/** The partial derivatives of one unknown a subscript row uses: u_x, u_xx, u_t. */
export function partialsIn(
  latex: string
): { unknown: string; vars: string[] }[] {
  const found: { unknown: string; vars: string[] }[] = [];
  // One letter or a Greek name: uu_{x} is u times u_x.
  const re = /(\\[a-zA-Z]+|[a-zA-Z])_\{?([a-z]{1,6})\}?/g;
  for (let m = re.exec(latex); m; m = re.exec(latex)) {
    const vars = [...m[2]];
    if (vars.every((v) => "xyt".includes(v)))
      found.push({ unknown: m[1].replace(/^\\/, ""), vars });
  }
  return found;
}

/**
 * Where a PDE's data is given. A value or slope on an edge x = at (axis 0)
 * or y = at (axis 1), varying along the edge (s) and in time; or the two
 * ends of a line tied together, u(a, t) = u(b, t).
 */
export type Boundary =
  | {
      kind: "value" | "slope";
      axis: 0 | 1;
      at: number;
      g: (s: number, t: number) => number;
    }
  | { kind: "periodic"; axis: 0; at: number; other: number };

/** Space derivatives, as subscripts, in the order the solver fills them. */
const LINE = ["x", "xx", "xxx", "xxxx"] as const;
const PLANE = ["x", "y", "xx", "yy", "xy"] as const;
// Fixed slots before the derivatives: x, y, t, u, u_t.
const X = 0;
const Y = 1;
const T = 2;
const U = 3;
const UT = 4;
const D = 5;

export interface Evolution {
  unknown: string;
  /** Space variables: x, or x and y. */
  dims: 1 | 2;
  /**
   * 1: u_t = F. 2: u_tt = F. 0: no time, F = 0 itself, a steady equation such
   * as Laplace's, solved by relaxation over the plane.
   */
  timeOrder: 0 | 1 | 2;
  /** The highest space derivative: up to 4 on a line, 2 in the plane. */
  spaceOrder: number;
  /** The space derivatives in the slots after D, as subscripts. */
  derivs: readonly string[];
  /** The highest time derivative from the slots (steady: the residual). */
  F: (slots: Float64Array) => number;
  latex: string;
  /** Data typed after the row, {f(x)}: u at t = 0. */
  inline?: string;
}

const sym = (u: string, vars: string) => `${u}_${vars}`;
const short = (v: number) => Number(v.toPrecision(3));
const env: Record<string, number> = {};

/**
 * Any PDE in u of x (and y) and t that is linear in its highest time
 * derivative, as every textbook evolution equation is: heat, waves, KdV
 * (u_xxx), beams and Kuramoto–Sivashinsky (u_xxxx), reaction–diffusion,
 * Hamilton–Jacobi (u_t + H(u_x) = 0), and in the plane the heat and wave
 * equations; with no t, a steady equation in x and y such as Laplace's or
 * Poisson's. First-order equations linear in their derivatives go to
 * characteristics.ts first; this takes the rest.
 */
export function readEvolution(
  subscripts: string,
  cfg: Config,
  definitions: Definitions
): Evolution | { error: string } | undefined {
  const { latex, starts } = splitStarts(subscripts);
  const partials = partialsIn(latex);
  if (!partials.length) return undefined;
  const [{ unknown }] = partials;
  if (partials.some((p) => p.unknown !== unknown))
    return {
      error:
        "One unknown at a time: systems of PDEs, such as u and v together, are not solved yet.",
    };
  const count = (vars: string[], v: string) =>
    vars.filter((w) => w === v).length;
  const times = partials.map((p) => count(p.vars, "t"));
  const spaces = partials.map((p) => p.vars.length - count(p.vars, "t"));
  if (partials.some((_, i) => times[i] && spaces[i]))
    return {
      error:
        "Mixed derivatives in time and space, such as u_xt, are not solved yet.",
    };
  const timeOrder = Math.max(...times);
  const spaceOrder = Math.max(...spaces);
  const plane = partials.some((p) => p.vars.includes("y"));
  if (timeOrder > 2)
    return { error: "Time derivatives up to u_tt are solved." };
  if (timeOrder === 0) {
    // No t: a steady equation in the plane, or not one this reads.
    if (!plane || spaceOrder !== 2) return undefined;
  }
  if (spaceOrder === 0) return undefined;
  if (!plane && spaceOrder > 4)
    return { error: "Space derivatives up to u_xxxx are solved." };
  if (plane && spaceOrder > 2)
    return {
      error:
        "In x and y, derivatives up to second order (u_xx, u_yy, u_xy) are solved.",
    };
  const dims = plane ? 2 : 1;
  const derivs: readonly string[] =
    dims === 1
      ? LINE.slice(0, spaceOrder)
      : spaceOrder === 1
        ? ["x", "y"]
        : PLANE;
  const sides = splitEquals(latex);
  if (sides.length !== 2) return { error: "Use one equality." };
  const names = [
    "x",
    "y",
    "t",
    unknown,
    sym(unknown, "t"),
    sym(unknown, "tt"),
    ...derivs.map((d) => sym(unknown, d)),
    // u_yx is u_xy.
    ...(derivs.includes("xy") ? [sym(unknown, "yx")] : []),
  ];
  let R: (e: Record<string, number>) => number;
  try {
    // Desmos's parser reads u_{xx} as the name u_xx.
    R = compileExpression(
      String.raw`\left(${sides[0]}\right)-\left(${sides[1]}\right)`,
      cfg,
      names,
      definitions
    );
  } catch (e) {
    return { error: (e as Error).message };
  }
  const tt = sym(unknown, "tt");
  const ut = sym(unknown, "t");
  /** The residual with the highest time derivative set to w. */
  const residual = (s: Float64Array, w: number) => {
    env.x = s[X];
    env.y = s[Y];
    env.t = s[T];
    env[unknown] = s[U];
    env[ut] = timeOrder === 1 ? w : s[UT];
    env[tt] = timeOrder === 2 ? w : 0;
    for (let k = 0; k < derivs.length; k++) env[names[6 + k]] = s[D + k];
    if (derivs.includes("xy"))
      env[sym(unknown, "yx")] = env[sym(unknown, "xy")];
    return R(env);
  };
  const top = timeOrder ? sym(unknown, "t".repeat(timeOrder)) : "";
  // Whether the equation is linear in its top derivative, and whether that
  // derivative's coefficient is a number, are read from the equation itself:
  // sampled values can agree by accident at every sample.
  let constant: number | undefined;
  if (timeOrder) {
    const shape = dependenceOn(
      String.raw`\left(${sides[0]}\right)-\left(${sides[1]}\right)`,
      cfg,
      names,
      definitions,
      top
    );
    if (shape === "absent")
      return { error: `Nothing to solve for: ${top} does not appear.` };
    if (shape === "nonlinear")
      return {
        error: `${top} must appear to the first power, times a factor without ${top}.`,
      };
    if (!names.some((name) => name !== top && shape.coefficient.has(name))) {
      // Free of x, y, t, u and its derivatives: one number, so each step
      // evaluates the equation once per point instead of twice.
      // Its value is the same at any point; a few, in case one is outside
      // the domain of another term, such as ln(x) at x = 0.
      const probe = new Float64Array(D + derivs.length);
      let c = NaN;
      for (const seed of [0.37, -1.21, 0.83]) {
        for (let k = 0; k < probe.length; k++)
          probe[k] = seed * (1 + 0.31 * k) * (k % 2 ? -1 : 1);
        c = residual(probe, 1) - residual(probe, 0);
        if (Number.isFinite(c)) break;
      }
      if (c === 0 || !Number.isFinite(c))
        return { error: `The factor in front of ${top} is 0 or undefined.` };
      constant = c;
    }
  }
  if (starts.length > 1 || (starts[0] && starts[0].length !== 1))
    return { error: `Type the start as one function: {e^{-x^2}}.` };
  return {
    unknown,
    dims,
    timeOrder: timeOrder as 0 | 1 | 2,
    spaceOrder,
    derivs,
    F: constant
      ? (s) => -residual(s, 0) / constant
      : timeOrder
        ? (s) => {
            const r0 = residual(s, 0);
            return -r0 / (residual(s, 1) - r0);
          }
        : (s) => residual(s, 0),
    latex,
    inline: starts[0]?.[0],
  };
}

export interface EvolutionData {
  /** u at t = 0 (for a steady equation, unused), and u_t at t = 0. */
  initial?: { f: (x: number, y: number) => number; latex: string };
  velocity?: (x: number, y: number) => number;
  boundaries: Boundary[];
}

const DATA = /^(\\?[a-zA-Z]+)(?:_\{?([xyt])\}?)?\\left\((.+)\\right\)=(.+)$/;

/**
 * A data row: u(x, 0) = f(x) and u_t(x, 0) = g(x) start it; u(a, t) = h(t)
 * and u_x(a, t) = h(t) hold an end; u(a, t) = u(b, t) joins the ends. In the
 * plane: u(x, y, 0) = f, u(a, y, t) = h(y, t), u(x, b, t) = h(x, t); for a
 * steady equation, u(a, y) = h(y) and u(x, b) = h(x) along the edges.
 */
export function readEvolutionData(
  source: string,
  ev: Evolution,
  cfg: Config,
  definitions: Definitions
):
  | {
      what: "initial";
      f: (x: number, y: number) => number;
      latex: string;
    }
  | { what: "velocity"; f: (x: number, y: number) => number }
  | { what: "boundary"; boundary: Boundary }
  | { error: string }
  | undefined {
  const latex = (subscriptForm(source) ?? source).trim();
  const m = DATA.exec(latex);
  if (!m || m[1].replace(/^\\/, "") !== ev.unknown) return undefined;
  const [, , sub, inside, body] = m;
  const args = topLevelParts(inside);
  const fn = (vars: string[]) => {
    const f = compileExpression(body, cfg, vars, definitions);
    const e: Record<string, number> = {};
    return (a: number, b: number) => {
      e[vars[0]] = a;
      if (vars[1]) e[vars[1]] = b;
      return f(e);
    };
  };
  const number = (s: string) => constantOf(s, cfg, definitions);
  const edge = (axis: 0 | 1, at: string, vars: string[]) => {
    const g = fn(vars);
    const kind = !sub ? "value" : sub === "xy"[axis] ? "slope" : undefined;
    if (!kind)
      return {
        error: `On an edge where ${"xy"[axis]} is fixed, give ${ev.unknown} or ${ev.unknown}_${"xy"[axis]}.`,
      };
    const boundary: Boundary = { kind, axis, at: number(at), g };
    return { what: "boundary" as const, boundary };
  };
  try {
    const space = ev.dims === 1 ? ["x"] : ["x", "y"];
    const isTime = (s: string) => s === "t";
    if (ev.timeOrder > 0 && args.length === ev.dims + 1) {
      const [a, b] = args;
      const when = args[ev.dims];
      // The start: every space variable free, t a number.
      if (args.slice(0, ev.dims).join() === space.join() && !isTime(when)) {
        if (number(when) !== 0) return { error: "Give the start at t = 0." };
        if (!sub) return { what: "initial", f: fn(space), latex: body };
        if (sub === "t") return { what: "velocity", f: fn(space) };
        return undefined;
      }
      if (!isTime(when)) return undefined;
      if (ev.dims === 1) {
        // u(a, t) = u(b, t): the ends joined.
        const joined = new RegExp(
          String.raw`^\\?${ev.unknown}\\left\((.+),t\\right\)$`
        ).exec(body);
        if (joined && !sub)
          return {
            what: "boundary",
            boundary: {
              kind: "periodic",
              axis: 0,
              at: number(a),
              other: number(joined[1]),
            },
          };
        return edge(0, a, ["t"]);
      }
      if (b === "y") return edge(0, a, ["y", "t"]);
      if (a === "x") return edge(1, b, ["x", "t"]);
      return undefined;
    }
    if (ev.timeOrder === 0 && args.length === 2) {
      const [a, b] = args;
      if (b === "y" && a !== "x") return edge(0, a, ["y"]);
      if (a === "x" && b !== "y") return edge(1, b, ["x"]);
    }
  } catch (e) {
    return { error: (e as Error).message };
  }
  return undefined;
}

export interface Domain {
  x: [number, number];
  /** The plane's y range; absent on a line. */
  y?: [number, number];
  /** Per axis, the low and high edges' data; undefined is an open edge. */
  edges: [
    [Boundary | undefined, Boundary | undefined],
    [Boundary | undefined, Boundary | undefined],
  ];
  /** A line whose ends are joined: u(a, t) = u(b, t). */
  periodic?: boolean;
}

/**
 * The rectangle (or segment) the data rows fence, and which edge each row
 * holds. An axis with fewer than two edges given takes `fallback`'s range,
 * with the given edge, if any, kept as that side.
 */
export function domainOf(
  data: EvolutionData,
  dims: 1 | 2,
  fallback: { x: [number, number]; y: [number, number] }
): Domain {
  const edges: Domain["edges"] = [
    [undefined, undefined],
    [undefined, undefined],
  ];
  const ranges: [number, number][] = [fallback.x, fallback.y];
  const joined = data.boundaries.find((b) => b.kind === "periodic");
  if (joined && joined.kind === "periodic") {
    const lo = Math.min(joined.at, joined.other);
    const hi = Math.max(joined.at, joined.other);
    return { x: [lo, hi], edges, periodic: true };
  }
  for (const axis of [0, 1] as const) {
    if (axis === 1 && dims === 1) break;
    const on = data.boundaries
      .filter((b) => b.axis === axis && b.kind !== "periodic")
      .sort((p, q) => p.at - q.at);
    if (on.length >= 2) {
      ranges[axis] = [on[0].at, on[on.length - 1].at];
      edges[axis] = [on[0], on[on.length - 1]];
    } else if (on.length === 1) {
      const [lo, hi] = ranges[axis];
      const w = hi - lo;
      if (on[0].at <= (lo + hi) / 2) {
        ranges[axis] = [on[0].at, Math.max(hi, on[0].at + w)];
        edges[axis] = [on[0], undefined];
      } else {
        ranges[axis] = [Math.min(lo, on[0].at - w), on[0].at];
        edges[axis] = [undefined, on[0]];
      }
    }
  }
  return {
    x: ranges[0],
    y: dims === 2 ? ranges[1] : undefined,
    edges,
  };
}

/** The solution on a grid, kept at evenly spaced times. */
export interface Run {
  nx: number;
  ny: number;
  xs: Float64Array;
  ys: Float64Array;
  dx: number;
  dy: number;
  /** Snapshot k is u at t = k·every; a steady run keeps one, the latest. */
  every: number;
  snapshots: Float64Array[];
  /** Where it stopped and why, if before the time asked for. */
  stopped?: { t: number; reason: string };
  /** A steady run: whether the relaxation has settled. */
  settled?: boolean;
  /** For extending: the state now and its time (sweeps, when steady). */
  state: Float64Array[];
  t: number;
  steps: number;
  /** The method asked for: Auto picks one when the run starts. */
  method: Method;
  /** The method stepping, once chosen, and why Auto chose it. */
  used?: Used;
  why?: string;
  /** The chosen method's own state: its step, its matrices. */
  stepper?: Stepper;
  /** The grid's rates, built once. */
  semi?: Semi;
  /** RK4's step, from its stability bound. */
  dt?: number;
}

/**
 * How a run steps in time. Auto: RK4 where explicit steps are not much
 * shorter than the snapshots, ETDRK4 where the stiffness is all in a
 * constant-coefficient part a transform takes exactly, Crank–Nicolson for
 * every other stiff equation.
 */
export type Method = "auto" | "rk4" | "cn" | "etdrk4";
export type Used = Exclude<Method, "auto">;
export const METHOD_NAMES: Record<Used, string> = {
  rk4: "RK4",
  cn: "Crank–Nicolson",
  etdrk4: "ETDRK4",
};

/** Points along a line by space order, and across the plane. */
// Explicit steps shrink as dx^order, so higher orders take fewer points: a
// beam's 41 keep t = 1 on [0, π] to about 10⁵ steps.
const LINE_POINTS = [241, 241, 161, 101, 41];
const PLANE_POINTS = 61;

export function startRun(
  ev: Evolution,
  data: EvolutionData,
  domain: Domain,
  every: number,
  method: Method = "auto"
): Run {
  const nx = ev.dims === 1 ? LINE_POINTS[ev.spaceOrder] : PLANE_POINTS;
  const ny = ev.dims === 1 ? 1 : PLANE_POINTS;
  const [x0, x1] = domain.x;
  // Joined ends: the last point would repeat the first.
  const dx = (x1 - x0) / (domain.periodic ? nx : nx - 1);
  const [y0, y1] = domain.y ?? [0, 0];
  const dy = ny > 1 ? (y1 - y0) / (ny - 1) : 1;
  const xs = Float64Array.from({ length: nx }, (_, i) => x0 + i * dx);
  const ys = Float64Array.from({ length: ny }, (_, j) => y0 + j * dy);
  const u = new Float64Array(nx * ny);
  const v = new Float64Array(nx * ny);
  // Data undefined somewhere on the domain is a different problem, not a
  // zero there: the run stops before it starts and says where.
  let undefinedAt: string | undefined;
  const where = (x: number, y: number) =>
    ev.dims === 2 ? `(${short(x)}, ${short(y)})` : `x = ${short(x)}`;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const f = ev.timeOrder ? (data.initial?.f(xs[i], ys[j]) ?? 0) : 0;
      const g = data.velocity?.(xs[i], ys[j]) ?? 0;
      if (!Number.isFinite(f))
        undefinedAt ??= `${ev.unknown} at t = 0 is undefined at ${where(xs[i], ys[j])}`;
      else if (!Number.isFinite(g))
        undefinedAt ??= `${ev.unknown}_t at t = 0 is undefined at ${where(xs[i], ys[j])}`;
      u[k] = Number.isFinite(f) ? f : 0;
      v[k] = Number.isFinite(g) ? g : 0;
    }
  const run: Run = {
    nx,
    ny,
    xs,
    ys,
    dx,
    dy,
    every,
    snapshots: [],
    state: ev.timeOrder === 2 ? [u, v] : [u],
    t: 0,
    steps: 0,
    method,
  };
  holdEdges(run, domain, u, 0);
  if (!undefinedAt)
    for (const [k, x] of [0, nx - 1].entries()) {
      const edge = domain.edges[0][k];
      if (edge && edge.kind !== "periodic")
        for (let j = 0; j < ny && !undefinedAt; j++)
          if (!Number.isFinite(edge.g(ys[j], 0)))
            undefinedAt = `the edge row is undefined at ${where(xs[x], ys[j])}`;
    }
  if (!undefinedAt && ny > 1)
    for (const [k, y] of [0, ny - 1].entries()) {
      const edge = domain.edges[1][k];
      if (edge && edge.kind !== "periodic")
        for (let i = 0; i < nx && !undefinedAt; i++)
          if (!Number.isFinite(edge.g(xs[i], 0)))
            undefinedAt = `the edge row is undefined at ${where(xs[i], ys[y])}`;
    }
  if (undefinedAt) run.stopped = { t: 0, reason: undefinedAt };
  run.snapshots.push(Float64Array.from(u));
  return run;
}

/** Points on a value edge take the edge's value. */
function holdEdges(run: Run, d: Domain, u: Float64Array, t: number) {
  const { nx, ny, xs, ys } = run;
  const [[l, r], [b, top]] = d.edges;
  for (let j = 0; j < ny; j++) {
    if (l?.kind === "value") u[j * nx] = l.g(ys[j], t);
    if (r?.kind === "value") u[j * nx + nx - 1] = r.g(ys[j], t);
  }
  if (ny > 1)
    for (let i = 0; i < nx; i++) {
      if (b?.kind === "value") u[i] = b.g(xs[i], t);
      if (top?.kind === "value") u[(ny - 1) * nx + i] = top.g(xs[i], t);
    }
}
const held = (run: Run, d: Domain, i: number, j: number) => {
  const [[l, r], [b, top]] = d.edges;
  return (
    (i === 0 && l?.kind === "value") ||
    (i === run.nx - 1 && r?.kind === "value") ||
    (run.ny > 1 &&
      ((j === 0 && b?.kind === "value") ||
        (j === run.ny - 1 && top?.kind === "value")))
  );
};

const G = 2;

/**
 * u with two ghost points past every edge, from the edge's rule: a value is
 * an odd reflection (u = g on the edge, u_xx = 0 there for a beam's simple
 * support), a slope an even one tilted by g, an open edge an even one, and
 * joined ends wrap round.
 */
function pad(run: Run, d: Domain, u: Float64Array, t: number, P: Float64Array) {
  const { nx, ny, xs, ys, dx, dy } = run;
  const W = nx + 2 * G;
  const gy = ny > 1 ? G : 0;
  const at = (i: number, j: number) => (j + gy) * W + i + G;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) P[at(i, j)] = u[j * nx + i];
  const [[l, r], [b, top]] = d.edges;
  for (let j = 0; j < ny; j++)
    for (let k = 1; k <= G; k++) {
      const y = ys[j];
      if (d.periodic) {
        P[at(-k, j)] = u[j * nx + nx - k];
        P[at(nx - 1 + k, j)] = u[j * nx + k - 1];
        continue;
      }
      const inL = P[at(k, j)];
      const inR = P[at(nx - 1 - k, j)];
      P[at(-k, j)] =
        l?.kind === "value"
          ? 2 * l.g(y, t) - inL
          : l?.kind === "slope"
            ? inL - 2 * k * dx * l.g(y, t)
            : inL;
      P[at(nx - 1 + k, j)] =
        r?.kind === "value"
          ? 2 * r.g(y, t) - inR
          : r?.kind === "slope"
            ? inR + 2 * k * dx * r.g(y, t)
            : inR;
    }
  if (ny > 1)
    for (let i = -G; i < nx + G; i++)
      for (let k = 1; k <= G; k++) {
        const x = xs[Math.min(nx - 1, Math.max(0, i))];
        const inB = P[at(i, k)];
        const inT = P[at(i, ny - 1 - k)];
        P[at(i, -k)] =
          b?.kind === "value"
            ? 2 * b.g(x, t) - inB
            : b?.kind === "slope"
              ? inB - 2 * k * dy * b.g(x, t)
              : inB;
        P[at(i, ny - 1 + k)] =
          top?.kind === "value"
            ? 2 * top.g(x, t) - inT
            : top?.kind === "slope"
              ? inT + 2 * k * dy * top.g(x, t)
              : inT;
      }
  return at;
}

/** The slots at grid point (i, j): position, time, u, u_t, derivatives. */
function fill(
  ev: Evolution,
  run: Run,
  P: Float64Array,
  at: (i: number, j: number) => number,
  i: number,
  j: number,
  t: number,
  v: Float64Array | undefined,
  s: Float64Array
) {
  const { dx, dy, nx } = run;
  const c = at(i, j);
  const W = nx + 2 * G;
  s[X] = run.xs[i];
  s[Y] = run.ys[j];
  s[T] = t;
  s[U] = P[c];
  s[UT] = v ? v[j * nx + i] : 0;
  const ev1 = ev.derivs;
  for (let k = 0; k < ev1.length; k++) {
    const p = P;
    let value: number;
    switch (ev1[k]) {
      case "x":
        value = (p[c + 1] - p[c - 1]) / (2 * dx);
        break;
      case "xx":
        value = (p[c + 1] - 2 * p[c] + p[c - 1]) / (dx * dx);
        break;
      case "xxx":
        value =
          (p[c + 2] - 2 * p[c + 1] + 2 * p[c - 1] - p[c - 2]) / (2 * dx ** 3);
        break;
      case "xxxx":
        value =
          (p[c + 2] - 4 * p[c + 1] + 6 * p[c] - 4 * p[c - 1] + p[c - 2]) /
          dx ** 4;
        break;
      case "y":
        value = (p[c + W] - p[c - W]) / (2 * dy);
        break;
      case "yy":
        value = (p[c + W] - 2 * p[c] + p[c - W]) / (dy * dy);
        break;
      default:
        // xy
        value =
          (p[c + W + 1] - p[c + W - 1] - p[c - W + 1] + p[c - W - 1]) /
          (4 * dx * dy);
    }
    s[D + k] = value;
  }
}

/** How far each derivative's difference can amplify, per unit coefficient. */
function reach(run: Run, d: string) {
  const { dx, dy } = run;
  switch (d) {
    case "x":
      return 1 / dx;
    case "xx":
      return 4 / (dx * dx);
    case "xxx":
      return 2.6 / dx ** 3;
    case "xxxx":
      return 16 / dx ** 4;
    case "y":
      return 1 / dy;
    case "yy":
      return 4 / (dy * dy);
    default:
      return 1 / (dx * dy);
  }
}

/**
 * The method of lines: u on the grid, each point's rate from F and the
 * finite differences, held points still. Every method steps this.
 */
interface Semi {
  system: System;
  stiffness: (
    state: Float64Array[],
    t: number,
    taken?: { u: number; d: number[] }
  ) => number;
}
function semiDiscrete(ev: Evolution, run: Run, domain: Domain): Semi {
  const { nx, ny } = run;
  const n = nx * ny;
  const W = nx + 2 * G;
  const P = new Float64Array(W * (ny > 1 ? ny + 2 * G : 1));
  const slots = new Float64Array(D + ev.derivs.length);
  const m = run.state.length as 1 | 2;
  const heldMask = new Uint8Array(n);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      heldMask[j * nx + i] = held(run, domain, i, j) ? 1 : 0;
  const rate = (state: Float64Array[], t: number, out: Float64Array[]) => {
    const [u, v] = state;
    const at = pad(run, domain, u, t, P);
    const dv = m === 2 ? out[1] : out[0];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (heldMask[k]) {
          dv[k] = 0;
          if (m === 2) out[0][k] = 0;
          continue;
        }
        fill(ev, run, P, at, i, j, t, v, slots);
        dv[k] = ev.F(slots);
        if (m === 2) out[0][k] = v[k];
      }
  };
  /**
   * How fast F changes with u and each derivative at sampled points, each
   * derivative times how far its difference can amplify: the largest
   * eigenvalue RK4 must resolve. `taken` subtracts coefficients a linear
   * part takes exactly, for what is left.
   */
  const stiffness = (
    state: Float64Array[],
    t: number,
    taken?: { u: number; d: number[] }
  ) => {
    const [u, v] = state;
    const at = pad(run, domain, u, t, P);
    let lambda = 0;
    const stride = Math.max(1, Math.floor(n / 60));
    for (let k = 0; k < n; k += stride) {
      const i = k % nx;
      const j = Math.floor(k / nx);
      fill(ev, run, P, at, i, j, t, v, slots);
      const f0 = ev.F(slots);
      const rate1 = (slot: number, minus = 0) => {
        const h = 1e-4 * (1 + Math.abs(slots[slot]));
        const keep = slots[slot];
        slots[slot] = keep + h;
        const df = (ev.F(slots) - f0) / h;
        slots[slot] = keep;
        return Number.isFinite(df) ? Math.abs(df - minus) : 0;
      };
      let space = rate1(U, taken?.u);
      ev.derivs.forEach(
        (d, q) => (space += rate1(D + q, taken?.d[q]) * reach(run, d))
      );
      const mag =
        ev.timeOrder === 1 ? space : Math.sqrt(space) + (v ? rate1(UT) : 0);
      if (Number.isFinite(mag)) lambda = Math.max(lambda, mag);
    }
    return lambda;
  };
  const system: System = {
    nx,
    ny,
    n,
    m,
    rate,
    held: heldMask,
    hold: (u, t) => holdEdges(run, domain, u, t),
    reach: ny > 1 ? [1, 1] : [ev.derivs.some((d) => d.length > 2) ? 2 : 1, 0],
    periodic: !!domain.periodic,
  };
  return { system, stiffness };
}

/**
 * The coefficients of u and of each derivative, where they are numbers:
 * F's slope in each, at grid points and at points moved off the solution,
 * agreeing everywhere. Whatever L this finds, ETDRK4's split stays exact
 * (N is the rate minus L u); a wrong one would only make it slower.
 */
function linearPart(
  ev: Evolution,
  run: Run,
  domain: Domain,
  t: number
): { u: number; d: number[] } {
  const { nx, ny } = run;
  const n = nx * ny;
  const W = nx + 2 * G;
  const P = new Float64Array(W * (ny > 1 ? ny + 2 * G : 1));
  const slots = new Float64Array(D + ev.derivs.length);
  const at = pad(run, domain, run.state[0], t, P);
  const which = [U, ...ev.derivs.map((_, q) => D + q)];
  const seen = which.map(() => [] as number[]);
  let seed = 12345;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return (2 * seed) / 2147483648 - 1;
  };
  const stride = Math.max(1, Math.floor(n / 30));
  for (let k = 0; k < n; k += stride)
    for (let moved = 0; moved < 3; moved++) {
      fill(ev, run, P, at, k % nx, Math.floor(k / nx), t, undefined, slots);
      if (moved)
        for (const s of which) slots[s] += random() * (1 + Math.abs(slots[s]));
      which.forEach((s, q) => {
        const h = 1e-3 * (1 + Math.abs(slots[s]));
        const keep = slots[s];
        slots[s] = keep + h;
        const up = ev.F(slots);
        slots[s] = keep - h;
        const down = ev.F(slots);
        slots[s] = keep;
        const slope = (up - down) / (2 * h);
        if (Number.isFinite(slope)) seen[q].push(slope);
      });
    }
  const constant = which.map((_, q) => {
    const values = seen[q];
    if (!values.length) return 0;
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    return hi - lo <= 1e-6 * (1 + Math.abs(hi)) ? (lo + hi) / 2 : 0;
  });
  return { u: constant[0], d: constant.slice(1) };
}

/** Auto's pick, or the method asked for where it applies. */
function choose(
  ev: Evolution,
  run: Run,
  domain: Domain,
  stiffness: Semi["stiffness"]
): { used: Used; why?: string; lin?: Linear } {
  const lambda = stiffness(run.state, run.t);
  const explicit = lambda > 0 ? 2.4 / lambda : Infinity;
  const fits = (lin: Linear | undefined) =>
    lin !== undefined &&
    stiffness(run.state, run.t, {
      u: lin.u,
      d: ev.derivs.map((d) => lin.d[d] ?? 0),
    });
  const linear = (): Linear | undefined => {
    if (ev.timeOrder !== 1) return undefined;
    const found = linearPart(ev, run, domain, run.t);
    const taken = domain.periodic ? TAKEN.periodic : TAKEN.walls;
    const d: Linear["d"] = {};
    ev.derivs.forEach((name, q) => {
      if (taken.includes(name) && found.d[q]) d[name] = found.d[q];
    });
    const reflect = (b: Boundary | undefined): Reflect =>
      b?.kind === "value" ? "odd" : "even";
    return {
      u: found.u,
      d,
      dx: run.dx,
      dy: run.dy,
      edges: domain.periodic
        ? undefined
        : [
            [reflect(domain.edges[0][0]), reflect(domain.edges[0][1])],
            [reflect(domain.edges[1][0]), reflect(domain.edges[1][1])],
          ],
    };
  };
  // A small step as 2.31·10⁻⁴, not 0.000231.
  const figure = (v: number) => {
    if (v >= 1e-3) return String(short(v));
    const e = Math.floor(Math.log10(v));
    const sup = [...String(-e)].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]).join("");
    return `${Number((v / 10 ** e).toPrecision(3))}·10⁻${sup}`;
  };
  const ratio = (h: number) =>
    h === Infinity ? "" : `, RK4 would need steps of ${figure(h)}`;
  switch (run.method) {
    case "rk4":
      return { used: "rk4" };
    case "cn":
      return { used: "cn" };
    case "etdrk4": {
      const lin = linear();
      if (!lin)
        return {
          used: "cn",
          why: "ETDRK4 takes equations first order in t; Crank–Nicolson instead",
        };
      return { used: "etdrk4", lin };
    }
    default: {
      if (explicit >= run.every / 4)
        return { used: "rk4", why: "Auto: not stiff" };
      const lin = linear();
      const rest = fits(lin);
      if (lin && rest !== false && (rest === 0 || 2.8 / rest >= run.every / 4))
        return {
          used: "etdrk4",
          why: `Auto: stiff${ratio(explicit)}; the stiff part is linear`,
          lin,
        };
      return { used: "cn", why: `Auto: stiff${ratio(explicit)}` };
    }
  }
}

/**
 * Runs on to time `until`, or for `budget` milliseconds, whichever comes
 * first; call again to go on. The run's method steps (Method, above); RK4's
 * step is as long as its stability allows for this equation here, the
 * implicit and exponential methods' as long as their error estimates allow.
 * Every method lands on each snapshot's time. A steady equation relaxes
 * instead (relax, below).
 */
export function extendRun(
  ev: Evolution,
  run: Run,
  domain: Domain,
  until: number,
  budget = 30
) {
  if (run.stopped !== undefined) return;
  if (ev.timeOrder === 0) {
    relax(ev, run, domain, budget);
    return;
  }
  if (run.t >= until) return;
  const started = performance.now();
  run.semi ??= semiDiscrete(ev, run, domain);
  const { system, stiffness } = run.semi;
  if (!run.used) {
    const { used, why, lin } = choose(ev, run, domain, stiffness);
    run.used = used;
    run.why = why;
    // A first step no longer than a snapshot, nor than a hundred explicit
    // ones; the error estimate takes it from there.
    const lambda = stiffness(run.state, run.t);
    const first = Math.min(run.every, lambda > 0 ? 240 / lambda : Infinity);
    if (used === "cn") run.stepper = new CrankNicolson(system, first);
    if (used === "etdrk4" && lin) run.stepper = new Etdrk4(system, lin, first);
  }
  const { stepper } = run;
  if (stepper) {
    while (run.t < until) {
      if (performance.now() - started > budget) return;
      const nextSnap = run.snapshots.length * run.every;
      const taken = stepper.step(run.state, run.t, nextSnap - run.t);
      if (typeof taken === "string") {
        run.stopped = { t: run.t, reason: taken };
        return;
      }
      run.t += taken;
      run.steps++;
      if (Math.abs(run.t - nextSnap) < 1e-12 * Math.max(1, nextSnap)) {
        run.t = nextSnap;
        run.snapshots.push(Float64Array.from(run.state[0]));
      }
    }
    return;
  }
  const { n } = system;
  const m = run.state.length;
  const stage = () => Array.from({ length: m }, () => new Float64Array(n));
  const [k1, k2, k3, k4, tmp] = [stage(), stage(), stage(), stage(), stage()];
  const { rate } = system;
  const shifted = (s: Float64Array[], k: Float64Array[], c: number) => {
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) tmp[j][i] = s[j][i] + c * k[j][i];
    return tmp;
  };
  const stableStep = (state: Float64Array[], t: number) => {
    const lambda = stiffness(state, t);
    return lambda > 0 ? 2.4 / lambda : run.every / 4;
  };
  let dt = run.dt ?? stableStep(run.state, run.t);
  while (run.t < until) {
    if (performance.now() - started > budget) break;
    if (run.steps % 20 === 0) dt = stableStep(run.state, run.t);
    const nextSnap = run.snapshots.length * run.every;
    const h = Math.min(dt, nextSnap - run.t, run.every);
    const s = run.state;
    const { t } = run;
    rate(s, t, k1);
    rate(shifted(s, k1, h / 2), t + h / 2, k2);
    rate(shifted(s, k2, h / 2), t + h / 2, k3);
    rate(shifted(s, k3, h), t + h, k4);
    let finite = true;
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        const value =
          s[j][i] +
          (h / 6) * (k1[j][i] + 2 * k2[j][i] + 2 * k3[j][i] + k4[j][i]);
        s[j][i] = value;
        if (!Number.isFinite(value)) finite = false;
      }
    run.t = t + h;
    run.steps++;
    holdEdges(run, domain, s[0], run.t);
    if (!finite) {
      // Not "the solution blew up": an undefined value in the data or the
      // equation, or the method failing, look the same from here.
      run.stopped = {
        t: run.t,
        reason: "the values became infinite or undefined",
      };
      return;
    }
    if (dt < 1e-9 * Math.max(1, until)) {
      run.stopped = {
        t: run.t,
        reason:
          "the step became too small: the equation is too stiff here for RK4; Crank–Nicolson, in the row's pencil menu, takes long steps",
      };
      return;
    }
    if (Math.abs(run.t - nextSnap) < 1e-12 * Math.max(1, nextSnap)) {
      run.t = nextSnap;
      run.snapshots.push(Float64Array.from(s[0]));
    }
  }
  run.dt = dt;
}

/**
 * A steady equation F(x, y, u, derivatives) = 0, by nonlinear successive
 * over-relaxation: each point in turn takes the Newton step that zeroes F
 * there, overshot by ω, the optimal ω for Laplace's equation on this grid.
 * Settled when no point moves by more than 10⁻⁹ of the solution's size.
 */
function relax(ev: Evolution, run: Run, domain: Domain, budget: number) {
  if (run.settled) return;
  const started = performance.now();
  const { nx, ny } = run;
  const W = nx + 2 * G;
  const P = new Float64Array(W * (ny + 2 * G));
  const slots = new Float64Array(D + ev.derivs.length);
  const [u] = run.state;
  const omega = 2 / (1 + Math.sin(Math.PI / Math.max(nx, ny)));
  while (performance.now() - started < budget) {
    const at = pad(run, domain, u, 0, P);
    let moved = 0;
    let size = 0;
    // A point whose equation does not change with u there cannot be solved
    // by moving u: unless it already holds, the relaxation is stuck, however
    // still it stands.
    let stuck: { x: number; y: number } | undefined;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        if (held(run, domain, i, j)) continue;
        const c = at(i, j);
        const u0 = P[c];
        fill(ev, run, P, at, i, j, 0, undefined, slots);
        const r0 = ev.F(slots);
        const h = 1e-6 * (1 + Math.abs(u0));
        P[c] = u0 + h;
        fill(ev, run, P, at, i, j, 0, undefined, slots);
        const r1 = ev.F(slots);
        const slope = (r1 - r0) / h;
        const step = (-omega * r0) / slope;
        let next = u0;
        if (Number.isFinite(step)) next = u0 + step;
        else if (!(Math.abs(r0) <= 1e-9))
          stuck ??= { x: run.xs[i], y: run.ys[j] };
        P[c] = next;
        u[j * nx + i] = next;
        moved = Math.max(moved, Math.abs(next - u0));
        size = Math.max(size, Math.abs(next));
      }
    run.steps++;
    run.t = run.steps;
    if (!Number.isFinite(size)) {
      run.stopped = { t: run.steps, reason: "the relaxation diverged" };
      break;
    }
    if (stuck) {
      const where = `(${short(stuck.x)}, ${short(stuck.y)})`;
      run.stopped = {
        t: run.steps,
        reason: `the equation cannot be met at ${where}: it does not change with ${ev.unknown} there`,
      };
      break;
    }
    if (moved <= 1e-9 * (1 + size)) {
      run.settled = true;
      break;
    }
    if (run.steps >= 4000) {
      run.stopped = {
        t: run.steps,
        reason: "not settled after 4000 sweeps; the picture is unfinished",
      };
      break;
    }
  }
  run.snapshots = [Float64Array.from(u)];
}

/**
 * u at time t on the run's grid, between snapshots by linear blending. A
 * steady run has one picture, whatever t.
 */
export function profileAt(run: Run, t: number): Float64Array | undefined {
  if (run.every === 0) return run.snapshots[0];
  const k = t / run.every;
  const i = Math.floor(k);
  if (i < 0 || i >= run.snapshots.length) return undefined;
  const a = run.snapshots[i];
  const b = run.snapshots[i + 1];
  if (!b) {
    if (Math.abs(k - i) < 1e-9) return a;
    // Past the last snapshot, the run's own state is the other end.
    const t0 = i * run.every;
    if (t > run.t || run.t <= t0) return undefined;
    const [now] = run.state;
    const w = (t - t0) / (run.t - t0);
    return a.map((v, j) => v + w * (now[j] - v));
  }
  const w = k - i;
  return a.map((v, j) => v + w * (b[j] - v));
}

/** u at (x, y) on a profile, between grid points bilinearly; NaN outside. */
export function sampleProfile(
  run: Run,
  profile: Float64Array,
  x: number,
  y = 0
): number {
  const fi = (x - run.xs[0]) / run.dx;
  const fj = run.ny > 1 ? (y - run.ys[0]) / run.dy : 0;
  if (fi < 0 || fi > run.nx - 1 || fj < 0 || fj > run.ny - 1) return NaN;
  const i = Math.min(run.nx - 2, Math.floor(fi));
  const a = fi - i;
  const row = (j: number) =>
    profile[j * run.nx + i] +
    a * (profile[j * run.nx + i + 1] - profile[j * run.nx + i]);
  if (run.ny === 1) return row(0);
  const j = Math.min(run.ny - 2, Math.floor(fj));
  const b = fj - j;
  return row(j) + b * (row(j + 1) - row(j));
}
