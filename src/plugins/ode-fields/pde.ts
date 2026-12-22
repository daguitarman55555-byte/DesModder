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
  identifiersOf,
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
import {
  eigenvalues,
  FluxTable,
  hll,
  minmod,
  spectrum,
  Ssprk3,
  type ShockSystem,
} from "./shocks";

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
  // The whole subscript: Q_{x1} is a name of the user's, not Q by x.
  const re = /(\\[a-zA-Z]+|[a-zA-Z])_(?:\{([a-z]{1,6})\}|([a-z]{1,6}))/g;
  for (let m = re.exec(latex); m; m = re.exec(latex)) {
    const vars = [...(m[2] ?? m[3])];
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
  /**
   * In a system, the other unknowns this row reads, each with its value and
   * the same derivatives as the row's own in the slots after them.
   */
  others: readonly string[];
}

/**
 * Slots: x, y, t, u, u_t, u's derivatives, then for each other unknown its
 * value and its derivatives.
 */
const slotCount = (derivs: number, others: number) =>
  D + derivs + others * (1 + derivs);
/** Where the k-th other unknown's value is; its derivatives follow. */
const otherSlot = (derivs: number, k: number) => D + derivs + k * (1 + derivs);

const sym = (u: string, vars: string) => `${u}_${vars}`;
const short = (v: number) => Number(v.toPrecision(3));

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
  definitions: Definitions,
  /**
   * The other unknowns of the system this row belongs to: each must have
   * its own row with its own time derivative.
   */
  others: readonly string[] = [],
  /** Another row of the system is in x and y. */
  planeHint = false
): Evolution | { error: string } | undefined {
  const { latex, starts } = splitStarts(subscripts);
  const all = partialsIn(latex);
  if (!all.length) return undefined;
  const count = (vars: string[], v: string) =>
    vars.filter((w) => w === v).length;
  // The row's own unknown is the one differentiated in time.
  const timed = [
    ...new Set(all.filter((p) => p.vars.includes("t")).map((p) => p.unknown)),
  ];
  if (timed.length > 1)
    return {
      error: `One time derivative per row: give ${timed.slice(1).join(", ")} its own row, ${timed[1]}_t = ….`,
    };
  const unknown =
    timed[0] ?? all.find((p) => p.vars.length)?.unknown ?? all[0].unknown;
  const stranger = all.find(
    (p) => p.unknown !== unknown && !others.includes(p.unknown)
  );
  if (stranger)
    return {
      error: `${stranger.unknown} has no row of its own: add ${
        timed.length
          ? `${stranger.unknown}_t = …`
          : `its own equation, ${stranger.unknown}_xx + ${stranger.unknown}_yy = …,`
      } in this folder to solve them together.`,
    };
  const partials = all.filter((p) => p.unknown === unknown);
  // Other unknowns' space derivatives set how many the slots hold.
  const otherOrder = Math.max(
    0,
    ...all.filter((p) => p.unknown !== unknown).map((p) => p.vars.length)
  );
  const times = partials.map((p) => count(p.vars, "t"));
  const spaces = partials.map((p) => p.vars.length - count(p.vars, "t"));
  if (partials.some((_, i) => times[i] && spaces[i]))
    return {
      error:
        "Mixed derivatives in time and space, such as u_xt, are not solved yet.",
    };
  const timeOrder = Math.max(...times);
  const spaceOrder = Math.max(0, otherOrder, ...spaces);
  const plane = planeHint || all.some((p) => p.vars.includes("y"));
  if (timeOrder > 2)
    return { error: "Time derivatives up to u_tt are solved." };
  if (timeOrder === 0) {
    // No t: a steady equation in the plane, or not one this reads.
    if (!plane || spaceOrder !== 2) return undefined;
  }
  // A row of a system may have no space derivative: v_t = u − v.
  if (spaceOrder === 0 && !others.length) return undefined;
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
    ...others.flatMap((o) => [
      o,
      ...derivs.map((d) => sym(o, d)),
      ...(derivs.includes("xy") ? [sym(o, "yx")] : []),
    ]),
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
  // Each name with the slot it reads, built once: this runs per point.
  const bound: [string, number][] = [[unknown, U]];
  const mixed = derivs.indexOf("xy");
  const bind = (u: string, value: number, first: number) => {
    if (u !== unknown) bound.push([u, value]);
    derivs.forEach((d, q) => bound.push([sym(u, d), first + q]));
    if (mixed >= 0) bound.push([sym(u, "yx"), first + mixed]);
  };
  bind(unknown, U, D);
  others.forEach((o, k) => {
    const at = otherSlot(derivs.length, k);
    bind(o, at, at + 1);
  });
  // Its own variables, every name set from the start in one order, so the
  // engine keeps them as a fixed shape instead of a dictionary shared with
  // every other row's names.
  const env: Record<string, number> = { x: 0, y: 0, t: 0 };
  env[ut] = 0;
  env[tt] = 0;
  for (const [name] of bound) env[name] = 0;
  const boundNames = bound.map(([name]) => name);
  const boundSlots = Int32Array.from(bound, ([, slot]) => slot);
  const residual = (s: Float64Array, w: number) => {
    env.x = s[X];
    env.y = s[Y];
    env.t = s[T];
    env[ut] = timeOrder === 1 ? w : s[UT];
    env[tt] = timeOrder === 2 ? w : 0;
    for (let k = 0; k < boundNames.length; k++)
      env[boundNames[k]] = s[boundSlots[k]];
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
      const probe = new Float64Array(
        slotCount(derivs.length, others?.length ?? 0)
      );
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
    others,
  };
}

export interface EvolutionData {
  /** u at t = 0 (for a steady equation, unused), and u_t at t = 0. */
  initial?: { f: (x: number, y: number) => number; latex: string };
  velocity?: (x: number, y: number) => number;
  boundaries: Boundary[];
  /** A steady equation's circles, u(R cos θ, R sin θ) = g(θ). */
  circles?: Circle[];
}

/** u = g(θ) on the circle of radius R about the origin. */
export interface Circle {
  R: number;
  g: (theta: number) => number;
}

/**
 * u(R cos θ, R sin θ) = h(θ): the circle's radius and the data as a function
 * of the angle, whatever letter the row names it with; undefined for a row
 * that is not on a circle about the origin.
 */
function circleRow(
  a: string,
  b: string,
  body: string,
  cfg: Config,
  definitions: Definitions
): Circle | undefined {
  const names = new Set([...identifiersOf(a, cfg), ...identifiersOf(b, cfg)]);
  for (const name of names) {
    let A: (v: Record<string, number>) => number;
    let B: (v: Record<string, number>) => number;
    try {
      A = compileExpression(a, cfg, [name], definitions);
      B = compileExpression(b, cfg, [name], definitions);
    } catch {
      continue;
    }
    const R = A({ [name]: 0 });
    if (!(R > 0)) continue;
    const fits = [0.3, 1.1, 2.5, 4.2].every(
      (v) =>
        Math.abs(A({ [name]: v }) - R * Math.cos(v)) < 1e-9 * (1 + R) &&
        Math.abs(B({ [name]: v }) - R * Math.sin(v)) < 1e-9 * (1 + R)
    );
    if (!fits) continue;
    const h = compileExpression(body, cfg, [name], definitions);
    const e: Record<string, number> = {};
    return {
      R,
      g: (theta) => {
        e[name] = theta;
        return h(e);
      },
    };
  }
  return undefined;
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
  | { what: "circle"; circle: Circle }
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
      if (!sub && ev.dims === 2) {
        const circle = circleRow(a, b, body, cfg, definitions);
        if (circle) return { what: "circle", circle };
      }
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
  /**
   * How far in from each open edge a wave is taken out, so that it leaves
   * rather than reflects; absent, open edges reflect as insulated ones.
   */
  sponge?: number;
  /**
   * A disk or an annulus about the origin, smallest circle first: the square
   * around it is the grid, and every point outside the region is held at
   * the nearest circle's value along its own angle.
   */
  circles?: Circle[];
}

/**
 * Whether a row carries waves, which an open edge must let out: second
 * order in t, or a space derivative of odd order (u_x, u_xxx). Diffusion
 * alone has nothing to reflect, so its open edges stay insulated.
 */
export function carriesWaves(ev: Evolution): boolean {
  if (ev.timeOrder === 2) return true;
  const nd = ev.derivs.length;
  const s = new Float64Array(slotCount(nd, ev.others.length));
  // F's slope in each odd derivative, own or another unknown's, at a few
  // scattered points: any not zero is a wave's.
  const odd: number[] = [];
  ev.derivs.forEach((d, q) => {
    if (d.length % 2 === 0) return;
    odd.push(D + q);
    ev.others.forEach((_, o) => odd.push(otherSlot(nd, o) + 1 + q));
  });
  for (let trial = 0; trial < 4; trial++) {
    s.forEach((_, k) => (s[k] = Math.sin(1.7 * k + 2.3 * trial + 0.4)));
    const f0 = ev.F(s);
    for (const slot of odd) {
      const keep = s[slot];
      s[slot] = keep + 0.5;
      const f1 = ev.F(s);
      s[slot] = keep;
      if (Number.isFinite(f0) && Number.isFinite(f1) && f1 !== f0) return true;
    }
  }
  return false;
}

/**
 * Whether rows solved together carry waves: one of them does alone, or
 * their even derivatives couple them into oscillation, as Schrödinger's
 * u_t = −v_xx, v_t = u_xx do. The second is read from the symbol: with
 * u ∝ e^{ikx}, an even derivative of order p is (ik)^p, real, and the
 * system's matrix of them has a complex eigenvalue (a wave) where the
 * coupling turns, and only real ones (decay) for diffusion.
 */
export function systemCarriesWaves(evs: Evolution[]): boolean {
  if (evs.some(carriesWaves)) return true;
  const m = evs.length;
  if (m < 2 || evs.some((e) => e.timeOrder !== 1)) return false;
  const index = (u: string) => evs.findIndex((e) => e.unknown === u);
  const M = new Float64Array(m * m);
  for (const axis of ["x", "y"])
    for (let trial = 0; trial < 3; trial++) {
      M.fill(0);
      evs.forEach((ev, c) => {
        const nd = ev.derivs.length;
        const s = new Float64Array(slotCount(nd, ev.others.length));
        s.forEach((_, k) => (s[k] = Math.sin(1.7 * k + 2.3 * trial + 0.4)));
        const f0 = ev.F(s);
        ev.derivs.forEach((d, q) => {
          if (d.length % 2 || [...d].some((v) => v !== axis)) return;
          // (ik)^p at k = 1: −1 for second derivatives, 1 for fourth.
          const symbol = d.length % 4 === 2 ? -1 : 1;
          const slope = (slot: number) => {
            const keep = s[slot];
            s[slot] = keep + 0.5;
            const f1 = ev.F(s);
            s[slot] = keep;
            const r = (f1 - f0) / 0.5;
            return Number.isFinite(r) ? r : 0;
          };
          M[c * m + c] += symbol * slope(D + q);
          ev.others.forEach((o, k) => {
            M[c * m + index(o)] += symbol * slope(otherSlot(nd, k) + 1 + q);
          });
        });
      });
      const { im } = eigenvalues(M, m);
      if (im.some((v) => v !== 0)) return true;
    }
  return false;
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
  if (dims === 2 && data.circles?.length) {
    const circles = [...data.circles].sort((p, q) => p.R - q.R);
    const { R } = circles[circles.length - 1];
    return { x: [-R, R], y: [-R, R], edges, circles };
  }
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

/** The unknown a row differentiates in time: u for u_t = …, if any. */
export function timedUnknown(latex: string): string | undefined {
  return partialsIn(latex).find((p) => p.vars.includes("t"))?.unknown;
}

/**
 * A row's own unknown: the one it differentiates in time, or with no t (a
 * steady row, u_xx + u_yy = v) the first it differentiates, as
 * readEvolution takes it.
 */
export function rowUnknown(latex: string): string | undefined {
  const all = partialsIn(latex).filter((p) => p.vars.length);
  return all.find((p) => p.vars.includes("t"))?.unknown ?? all[0]?.unknown;
}

/**
 * Which of `candidates` a row reads, besides its own unknown: in a
 * derivative (v_xx) or by name (u v²), as Desmos's parser reads the row.
 */
export function unknownsRead(
  latex: string,
  cfg: Config,
  candidates: readonly string[]
): string[] {
  const own = rowUnknown(latex);
  const names = new Set(partialsIn(latex).map((p) => p.unknown));
  try {
    for (const side of splitEquals(splitStarts(latex).latex))
      for (const name of identifiersOf(side, cfg))
        names.add(name.replace(/^\\/, ""));
  } catch {
    // A row Desmos cannot parse reads nothing; reading it says why.
  }
  return candidates.filter((c) => c !== own && names.has(c));
}

/**
 * Rows of PDEs grouped into systems: rows reading one another's unknowns
 * (directly or through a third) are solved together. Each group lists row
 * indices, in the order given.
 */
export function systemsOf(
  rows: { latex: string; unknown: string }[],
  cfg: Config
): number[][] {
  const parent = rows.map((_, i) => i);
  const find = (i: number): number =>
    parent[i] === i ? i : (parent[i] = find(parent[i]));
  const unknowns = rows.map((r) => r.unknown);
  rows.forEach((r, i) => {
    for (const other of unknownsRead(r.latex, cfg, unknowns)) {
      const j = unknowns.indexOf(other);
      if (j >= 0) parent[find(i)] = find(j);
    }
  });
  const groups = new Map<number, number[]>();
  rows.forEach((_, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), i]);
  });
  return [...groups.values()];
}

/**
 * A system's domains: one range for every unknown, fenced by any of their
 * edge rows, and each unknown's own edges on it. An unknown with no row on
 * an edge another fences is open there (its slope across taken as 0); ends
 * one unknown joins are joined for all.
 */
export function systemDomains(
  datas: EvolutionData[],
  dims: 1 | 2,
  fallback: { x: [number, number]; y: [number, number] }
): Domain[] {
  const all = domainOf(
    { boundaries: datas.flatMap((d) => d.boundaries) },
    dims,
    fallback
  );
  return datas.map((data) => {
    if (all.periodic)
      return {
        ...all,
        edges: [
          [undefined, undefined],
          [undefined, undefined],
        ],
      };
    const ranges = [all.x, all.y ?? [0, 0]];
    const edges: Domain["edges"] = [
      [undefined, undefined],
      [undefined, undefined],
    ];
    for (const b of data.boundaries) {
      if (b.kind === "periodic") continue;
      const [lo, hi] = ranges[b.axis];
      if (b.at === lo) edges[b.axis][0] = b;
      else if (b.at === hi) edges[b.axis][1] = b;
    }
    return { ...all, edges };
  });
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
  /** Unknowns a snapshot holds, end to end: 1, or a system's count. */
  k: number;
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
 * every other stiff equation; Godunov for a row first order in space,
 * where shocks and kinks form.
 */
export type Method = "auto" | "rk4" | "cn" | "etdrk4" | "godunov";
export type Used = Exclude<Method, "auto">;
export const METHOD_NAMES: Record<Used, string> = {
  rk4: "RK4",
  cn: "Crank–Nicolson",
  etdrk4: "ETDRK4",
  godunov: "Godunov",
};

/** Points along a line by space order, and across the plane. */
// Explicit steps shrink as dx^order, so higher orders take fewer points: a
// beam's 41 keep t = 1 on [0, π] to about 10⁵ steps.
const LINE_POINTS = [241, 241, 161, 101, 41];
const PLANE_POINTS = 61;

/** One row, or every row of a system. */
const listOf = <V>(v: V | V[]): V[] => (Array.isArray(v) ? v : [v]);

/**
 * A system of rows' grid: the finest any of its rows needs. The rows of a
 * system are all first order in t, or all second.
 */
function gridOf(evs: Evolution[]) {
  const order = Math.max(...evs.map((e) => e.spaceOrder));
  return evs[0].dims === 1
    ? { nx: LINE_POINTS[order], ny: 1 }
    : { nx: PLANE_POINTS, ny: PLANE_POINTS };
}

/** The state as a snapshot stores it: u, or every unknown end to end. */
function stored(run: Run): Float64Array {
  if (run.k === 1) return Float64Array.from(run.state[0]);
  const n = run.nx * run.ny;
  const out = new Float64Array(run.k * n);
  for (let c = 0; c < run.k; c++) out.set(run.state[c], c * n);
  return out;
}

/** One unknown's part of a profile: the c-th of a system's. */
export function componentOf(
  run: Run,
  profile: Float64Array,
  c: number
): Float64Array {
  const n = run.nx * run.ny;
  return run.k === 1 ? profile : profile.subarray(c * n, (c + 1) * n);
}

export function startRun(
  evOrSystem: Evolution | Evolution[],
  dataOrSystem: EvolutionData | EvolutionData[],
  domainOrSystem: Domain | Domain[],
  every: number,
  method: Method = "auto"
): Run {
  const evs = listOf(evOrSystem);
  const datas = listOf(dataOrSystem);
  const domains = listOf(domainOrSystem);
  const [ev] = evs;
  const [domain] = domains;
  const { nx, ny } = gridOf(evs);
  const [x0, x1] = domain.x;
  // Joined ends: the last point would repeat the first.
  const dx = (x1 - x0) / (domain.periodic ? nx : nx - 1);
  const [y0, y1] = domain.y ?? [0, 0];
  const dy = ny > 1 ? (y1 - y0) / (ny - 1) : 1;
  const xs = Float64Array.from({ length: nx }, (_, i) => x0 + i * dx);
  const ys = Float64Array.from({ length: ny }, (_, j) => y0 + j * dy);
  // Second order in t, each unknown's u_t at t = 0 too.
  const second = ev.timeOrder === 2;
  const vs = evs.map(() => new Float64Array(nx * ny));
  // Data undefined somewhere on the domain is a different problem, not a
  // zero there: the run stops before it starts and says where.
  let undefinedAt: string | undefined;
  const where = (x: number, y: number) =>
    ev.dims === 2 ? `(${short(x)}, ${short(y)})` : `x = ${short(x)}`;
  const us = evs.map((e, c) => {
    const data = datas[c];
    const u = new Float64Array(nx * ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const f = e.timeOrder ? (data.initial?.f(xs[i], ys[j]) ?? 0) : 0;
        const g = second ? (data.velocity?.(xs[i], ys[j]) ?? 0) : 0;
        if (!Number.isFinite(f))
          undefinedAt ??= `${e.unknown} at t = 0 is undefined at ${where(xs[i], ys[j])}`;
        else if (!Number.isFinite(g))
          undefinedAt ??= `${e.unknown}_t at t = 0 is undefined at ${where(xs[i], ys[j])}`;
        u[k] = Number.isFinite(f) ? f : 0;
        vs[c][k] = Number.isFinite(g) ? g : 0;
      }
    return u;
  });
  const run: Run = {
    nx,
    ny,
    xs,
    ys,
    dx,
    dy,
    every,
    snapshots: [],
    state: second ? [...us, ...vs] : us,
    k: evs.length,
    t: 0,
    steps: 0,
    method,
  };
  evs.forEach((_, c) => {
    const d = domains[c];
    holdEdges(run, d, us[c], 0);
    if (!undefinedAt)
      for (const [k, x] of [0, nx - 1].entries()) {
        const edge = d.edges[0][k];
        if (edge && edge.kind !== "periodic")
          for (let j = 0; j < ny && !undefinedAt; j++)
            if (!Number.isFinite(edge.g(ys[j], 0)))
              undefinedAt = `the edge row is undefined at ${where(xs[x], ys[j])}`;
      }
    if (!undefinedAt && ny > 1)
      for (const [k, y] of [0, ny - 1].entries()) {
        const edge = d.edges[1][k];
        if (edge && edge.kind !== "periodic")
          for (let i = 0; i < nx && !undefinedAt; i++)
            if (!Number.isFinite(edge.g(xs[i], 0)))
              undefinedAt = `the edge row is undefined at ${where(xs[i], ys[y])}`;
      }
  });
  if (undefinedAt) run.stopped = { t: 0, reason: undefinedAt };
  // One state for the whole system: every row first order in t, every
  // row second, or every row steady.
  else if (evs.some((e) => e.timeOrder !== ev.timeOrder))
    run.stopped = {
      t: 0,
      reason: `the rows of a system must all be first order in t, all second order, or all steady (no t); ${evs.find((e) => e.timeOrder !== ev.timeOrder)!.unknown}'s row is not as ${ev.unknown}'s${evs.every((e) => e.timeOrder) ? ": a new unknown for a velocity, v = u_t, makes both first order" : ""}`,
    };
  run.snapshots.push(stored(run));
  return run;
}

/**
 * The sponge's shape on the grid: 0 inside, rising as ((L − depth)/L)² to 1
 * at each open edge, for a layer L = d.sponge deep. Undefined when the
 * domain has no open edge or no sponge.
 */
function spongeShape(run: Run, d: Domain): Float64Array | undefined {
  const L = d.sponge;
  if (!L || d.periodic) return undefined;
  const { nx, ny, xs, ys } = run;
  const ranges = [d.x, d.y ?? [0, 0]];
  const sides: [axis: 0 | 1, end: 0 | 1][] = [];
  for (const axis of [0, 1] as const) {
    if (axis === 1 && ny === 1) break;
    for (const end of [0, 1] as const)
      if (!d.edges[axis][end]) sides.push([axis, end]);
  }
  if (!sides.length) return undefined;
  const shape = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      let most = 0;
      for (const [axis, end] of sides) {
        const p = axis === 0 ? xs[i] : ys[j];
        const depth = Math.abs(p - ranges[axis][end]);
        if (depth < L) most = Math.max(most, ((L - depth) / L) ** 2);
      }
      shape[j * nx + i] = most;
    }
  return shape;
}

/**
 * A perfectly matched layer past each open end of a line, for rows first
 * order in t (Bérenger's layer in its convolutional form, Roden & Gedney
 * 2000, with Kuzuoglu & Mittra's frequency shift α). Inside the layer x is
 * stretched, ∂_x → s/(s + σ(x)) ∂_x in Laplace's s: in time, every link of a
 * derivative becomes its difference plus a memory ψ, ψ_t = −(σ + α)ψ −
 * σ·(the difference). A derivative is a chain of links, D⁻D⁺ for u_xx,
 * D⁰D⁻D⁺ for u_xxx, (D⁻D⁺)² for u_xxxx, D⁰ for u_x: with every ψ = 0 these
 * are exactly the grid's own differences, so the screen is untouched.
 * Stretching is the same coordinate change for any equation, which is why
 * the layer is matched to all of them: no wave reflects where it starts,
 * long or short, and every wave decays inside it. Each memory is one more
 * array of the state, stepped with the rest.
 */
interface Pml {
  /** Memory arrays it adds to the state. */
  count: number;
  /** σ at its strongest, set once the waves' speed is known. */
  sigmaMax: number;
  /** Every derivative is a first one: no second difference anywhere. */
  firstOnly: boolean;
  /**
   * Stretched derivatives of every unknown from the padded arrays, and the
   * memories' rates into out[first …].
   */
  stretch: (
    state: Float64Array[],
    P: Float64Array[],
    out: Float64Array[]
  ) => void;
  /** Unknown d's stretched derivative `name` at the grid's points. */
  field: (d: number, name: string) => Float64Array;
}

/** Each derivative as its links, applied left to right. */
/**
 * σ at its strongest, in waves' speed over the layer's depth, and the
 * frequency shift α as a share of it. Measured against the same grid on an
 * endless line (edges.unit.test.ts): rows with first derivatives alone
 * take 20 with no shift, a pulse leaving 10⁻⁶ of itself; any second
 * difference wants a gentler 10 and α = σ/20 on its links, without which
 * Schrödinger's slow waves, stretched hardest, reflect off the grid.
 */
const PML_STRENGTH = { first: 20, higher: 10 };
const PML_SHIFT = 0.05;

const LINKS: Record<string, string> = {
  x: "c",
  xx: "pm",
  xxx: "pmc",
  xxxx: "pmpm",
};

function linePml(evs: Evolution[], run: Run, domains: Domain[]): Pml {
  const { nx, xs, dx } = run;
  const W = nx + 2 * G;
  const m = evs.length;
  const first = run.state.length;
  const index = (u: string) => evs.findIndex((e) => e.unknown === u);
  // Which derivatives of each unknown any row reads.
  const wanted = evs.map(() => new Set<string>());
  for (const ev of evs) {
    for (const d of ev.derivs) {
      wanted[index(ev.unknown)].add(d);
      for (const o of ev.others) wanted[index(o)].add(d);
    }
  }
  // Every prefix of every chain, once: its memory array and whether it
  // sits between grid points (after a D⁺ not yet undone by a D⁻).
  const nodes = wanted.map((names) => {
    const found = new Map<string, { memory: number; half: boolean }>();
    for (const name of names) {
      const chain = LINKS[name];
      for (let k = 1; k <= chain.length; k++) {
        const path = chain.slice(0, k);
        if (found.has(path)) continue;
        const half =
          [...path].filter((c) => c === "p").length >
          [...path].filter((c) => c === "m").length;
        found.set(path, { memory: -1, half });
      }
    }
    return found;
  });
  let count = 0;
  for (const found of nodes)
    for (const node of found.values()) node.memory = first + count++;
  // σ's shape at the points and halfway between them: 0 inside, rising as
  // ((L − depth)/L)² to 1 at each open end.
  const shapeAt = (x: number, d: Domain) => {
    const L = d.sponge ?? 0;
    let most = 0;
    for (const end of [0, 1] as const) {
      if (d.edges[0][end] !== undefined || !L) continue;
      const depth = Math.abs(x - d.x[end]);
      if (depth < L) most = Math.max(most, ((L - depth) / L) ** 2);
    }
    return most;
  };
  const shapes = domains.map((d) => ({
    whole: Float64Array.from({ length: nx }, (_, i) => shapeAt(xs[i], d)),
    half: Float64Array.from({ length: nx }, (_, i) =>
      shapeAt(xs[0] + (i + 0.5) * dx, d)
    ),
  }));
  // Scratch over the padded line, and the stretched derivatives.
  const values = new Map<string, Float64Array>();
  const raw = new Float64Array(W);
  const fields = wanted.map(
    (names) => new Map([...names].map((name) => [name, new Float64Array(nx)]))
  );
  const pml: Pml = {
    count,
    sigmaMax: 0,
    firstOnly: wanted.every((names) => [...names].every((n) => n === "x")),
    field: (d, name) => fields[d].get(name)!,
    stretch: (state, P, out) => {
      const alpha = pml.sigmaMax * PML_SHIFT;
      for (let d = 0; d < m; d++) {
        values.clear();
        const shape = shapes[d];
        // Each prefix from its parent: index i + G is grid point i.
        const valid = new Map<string, [number, number]>([
          ["", [-G, nx - 1 + G]],
        ]);
        const sorted = [...nodes[d].keys()].sort((a, b) => a.length - b.length);
        for (const path of sorted) {
          const parent = path.slice(0, -1);
          const f = parent ? values.get(parent)! : P[d];
          const [lo, hi] = valid.get(parent)!;
          const op = path[path.length - 1];
          const range: [number, number] =
            op === "p"
              ? [lo, hi - 1]
              : op === "m"
                ? [lo + 1, hi]
                : [lo + 1, hi - 1];
          const v = new Float64Array(W);
          const [from, to] = range;
          for (let i = from; i <= to; i++) {
            const c = i + G;
            raw[c] =
              op === "p"
                ? (f[c + 1] - f[c]) / dx
                : op === "m"
                  ? (f[c] - f[c - 1]) / dx
                  : (f[c + 1] - f[c - 1]) / (2 * dx);
            v[c] = raw[c];
          }
          const { memory, half } = nodes[d].get(path)!;
          const psi = state[memory];
          const rate = out[memory];
          const sigma = half ? shape.half : shape.whole;
          for (let i = 0; i < nx; i++) {
            if (i < from || i > to) {
              rate[i] = 0;
              continue;
            }
            const s = pml.sigmaMax * sigma[i];
            v[i + G] = raw[i + G] + psi[i];
            rate[i] =
              -(s + (path === "c" ? 0 : alpha)) * psi[i] - s * raw[i + G];
          }
          values.set(path, v);
          valid.set(path, range);
        }
        for (const [name, field] of fields[d]) {
          const v = values.get(LINKS[name])!;
          for (let i = 0; i < nx; i++) field[i] = v[i + G];
        }
      }
    },
  };
  return pml;
}

interface Side {
  axis: 0 | 1;
  end: 0 | 1;
  /** The slot of u_xx or u_yy, across this side. */
  slot: number;
}

/** The open sides of a u_tt row that let waves out. */
function outgoingSides(
  run: Run,
  d: Domain,
  on: boolean,
  ev: Evolution
): Side[] {
  if (!on || d.periodic) return [];
  const sides: Side[] = [];
  for (const axis of [0, 1] as const) {
    if (axis === 1 && run.ny === 1) break;
    const q = ev.derivs.indexOf(axis ? "yy" : "xx");
    if (q < 0) continue;
    for (const end of [0, 1] as const)
      if (!d.edges[axis][end]) sides.push({ axis, end, slot: D + q });
  }
  return sides;
}

/**
 * Ghost points past an open side that let a wave out: u_t ± c u_n = 0 on
 * the side makes it a slope edge whose slope is ∓u_t / c, c² read as F's
 * slope in u_nn at each point of the side.
 */
function letOut(
  { axis, end, slot }: Side,
  ev: Evolution,
  run: Run,
  P: Float64Array,
  at: (i: number, j: number) => number,
  t: number,
  v: Float64Array,
  s: Float64Array,
  /** In a system, the other unknowns padded, in the order of ev.others. */
  others?: Float64Array[]
) {
  const { nx, ny } = run;
  const along = axis ? nx : ny;
  const h = axis ? run.dy : run.dx;
  const last = (axis ? ny : nx) - 1;
  const sign = end ? -1 : 1;
  for (let p = 0; p < along; p++) {
    const i = axis ? p : end ? last : 0;
    const j = axis ? (end ? last : 0) : p;
    fill(ev, run, P, at, i, j, t, v, s, others);
    const keep = s[slot];
    const dh = 1e-4 * (1 + Math.abs(keep));
    const f0 = ev.F(s);
    s[slot] = keep + dh;
    const c2 = (ev.F(s) - f0) / dh;
    s[slot] = keep;
    if (!(c2 > 0) || !Number.isFinite(c2)) continue;
    const slope = (sign * v[j * nx + i]) / Math.sqrt(c2);
    for (let k = 1; k <= G; k++) {
      const inside = end ? last - k : k;
      const ghost = end ? last + k : -k;
      const from = axis ? at(i, inside) : at(inside, j);
      const to = axis ? at(i, ghost) : at(ghost, j);
      P[to] = P[from] - sign * 2 * k * h * slope;
    }
  }
}

/**
 * The circle that holds a point outside a disk or an annulus: the outer one
 * past it, the inner one inside the hole; undefined inside the region. The
 * last grid ring is always held, the square's corners with it.
 */
function circleHolding(d: Domain, x: number, y: number): Circle | undefined {
  const { circles } = d;
  if (!circles?.length) return undefined;
  const r = Math.hypot(x, y);
  const outer = circles[circles.length - 1];
  if (r >= outer.R * (1 - 1e-12)) return outer;
  if (circles.length > 1 && r <= circles[0].R * (1 + 1e-12)) return circles[0];
  return undefined;
}

/** Points on a value edge take the edge's value. */
function holdEdges(run: Run, d: Domain, u: Float64Array, t: number) {
  const { nx, ny, xs, ys } = run;
  if (d.circles)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c = circleHolding(d, xs[i], ys[j]);
        if (c) u[j * nx + i] = c.g(Math.atan2(ys[j], xs[i]));
      }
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
  if (d.circles)
    return (
      i === 0 ||
      j === 0 ||
      i === run.nx - 1 ||
      j === run.ny - 1 ||
      !!circleHolding(d, run.xs[i], run.ys[j])
    );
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
  s: Float64Array,
  /** In a system, the other unknowns padded, in the order of ev.others. */
  others?: Float64Array[]
) {
  const { nx } = run;
  const c = at(i, j);
  s[X] = run.xs[i];
  s[Y] = run.ys[j];
  s[T] = t;
  s[U] = P[c];
  s[UT] = v ? v[j * nx + i] : 0;
  differences(ev.derivs, run, P, c, s, D);
  if (others)
    others.forEach((O, k) => {
      const at0 = otherSlot(ev.derivs.length, k);
      s[at0] = O[c];
      differences(ev.derivs, run, O, c, s, at0 + 1);
    });
}

/** The derivatives at padded index c, by central differences, into s from `to`. */
function differences(
  derivs: readonly string[],
  run: Run,
  p: Float64Array,
  c: number,
  s: Float64Array,
  to: number
) {
  const { dx, dy, nx } = run;
  const W = nx + 2 * G;
  for (let k = 0; k < derivs.length; k++) {
    let value: number;
    switch (derivs[k]) {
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
    s[to + k] = value;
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
 * finite differences, held points still. Every method steps this. A system
 * is one state array per unknown, each with its own edges, each point's
 * rate reading the other unknowns there.
 */
interface Semi {
  system: System;
  /**
   * How fast F changes with u and each derivative at sampled points, each
   * derivative times how far its difference can amplify: the largest
   * eigenvalue RK4 must resolve. `taken` subtracts, per unknown, the
   * coefficients a linear part takes exactly, for what is left.
   */
  stiffness: (
    state: Float64Array[],
    t: number,
    taken?: { u: number; d: number[]; ut?: number }[]
  ) => number;
  /** Fills unknown c's slots at point k, for the state at t. */
  filler: (
    c: number,
    state: Float64Array[],
    t: number
  ) => (k: number, s: Float64Array) => void;
}
function semiDiscrete(evs: Evolution[], run: Run, domains: Domain[]): Semi {
  const { nx, ny } = run;
  const n = nx * ny;
  const W = nx + 2 * G;
  const size = W * (ny > 1 ? ny + 2 * G : 1);
  // Second order in t (one row or a system), the state is
  // [u₁ … u_k, (u₁)_t … (u_k)_t]: unknown c's u_t is array k + c.
  const second = evs[0].timeOrder === 2;
  const k0 = evs.length;
  const P = evs.map(() => new Float64Array(size));
  const slots = evs.map(
    (e) => new Float64Array(slotCount(e.derivs.length, e.others.length))
  );
  const others = evs.map((e) =>
    e.others.map((o) => P[evs.findIndex((f) => f.unknown === o)])
  );
  const masks = domains.map((d) => {
    const mask = new Uint8Array(n);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        mask[j * nx + i] = held(run, d, i, j) ? 1 : 0;
    return mask;
  });
  /** Pads every unknown; the index function is the same for all. */
  const padAll = (state: Float64Array[], t: number) => {
    let at = pad(run, domains[0], state[0], t, P[0]);
    for (let c = 1; c < evs.length; c++)
      at = pad(run, domains[c], state[c], t, P[c]);
    return at;
  };
  // Open edges where waves must leave (the domain has a sponge depth).
  // u_tt: each open edge lets the wave out as it arrives, u_t ± c u_n = 0,
  // exact on a line and close in the plane; c² is F's slope in u_nn there.
  // A damping layer instead reflects every wave longer than itself, a
  // tenth of a broad bump's height. First order in t: that layer, as
  // nothing simpler fits every system; σ rises as the square of the depth
  // and pulls the solution back to where it started, u' = F − σ(u − u₀).
  // On a line, first order in t: a perfectly matched layer instead, which
  // lets slow waves out too (linePml). In the plane its memories would be
  // eight arrays an unknown, so the plane keeps the damping layer.
  const leave = !!domains[0].sponge && systemCarriesWaves(evs);
  const pml =
    leave && !second && ny === 1 && !domains[0].periodic
      ? linePml(evs, run, domains)
      : undefined;
  if (pml)
    for (let k = 0; k < pml.count; k++) run.state.push(new Float64Array(n));
  const m = run.state.length;
  const shapes = evs.map((_, c) =>
    leave && !second && !pml ? spongeShape(run, domains[c]) : undefined
  );
  const start = run.state.map((u) => Float64Array.from(u));
  let sigma = 0;
  const sides = evs.map((ev, c) =>
    outgoingSides(run, domains[c], second && leave, ev)
  );
  /** The slots at point i of a line from the layer's stretched derivatives. */
  const stretched = (
    c: number,
    i: number,
    t: number,
    state: Float64Array[]
  ) => {
    const ev = evs[c];
    const s = slots[c];
    const nd = ev.derivs.length;
    s[X] = run.xs[i];
    [s[Y]] = run.ys;
    s[T] = t;
    s[U] = state[c][i];
    s[UT] = 0;
    ev.derivs.forEach((d, q) => (s[D + q] = pml!.field(c, d)[i]));
    ev.others.forEach((o, k) => {
      const d = evs.findIndex((e) => e.unknown === o);
      const base = otherSlot(nd, k);
      s[base] = state[d][i];
      ev.derivs.forEach(
        (name, q) => (s[base + 1 + q] = pml!.field(d, name)[i])
      );
    });
  };
  const rate = (state: Float64Array[], t: number, out: Float64Array[]) => {
    const at = padAll(state, t);
    if (second)
      sides.forEach((own, c) => {
        for (const side of own)
          letOut(
            side,
            evs[c],
            run,
            P[c],
            at,
            t,
            state[k0 + c],
            slots[c],
            others[c]
          );
      });
    if (pml) pml.stretch(state, P, out);
    for (let c = 0; c < evs.length; c++) {
      const ev = evs[c];
      const mask = masks[c];
      const s = slots[c];
      const v = second ? state[k0 + c] : undefined;
      const du = out[c];
      const dv = second ? out[k0 + c] : out[c];
      const shape = sigma ? shapes[c] : undefined;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          if (mask[k]) {
            dv[k] = 0;
            if (second) du[k] = 0;
            continue;
          }
          if (pml) stretched(c, i, t, state);
          else fill(ev, run, P[c], at, i, j, t, v, s, others[c]);
          dv[k] = ev.F(s);
          if (second) du[k] = v![k];
          if (shape) dv[k] -= sigma * shape[k] * (state[c][k] - start[c][k]);
        }
    }
  };
  const filler = (c: number, state: Float64Array[], t: number) => {
    const at = padAll(state, t);
    const v = second ? state[k0 + c] : undefined;
    return (k: number, s: Float64Array) =>
      fill(
        evs[c],
        run,
        P[c],
        at,
        k % nx,
        Math.floor(k / nx),
        t,
        v,
        s,
        others[c]
      );
  };
  const stiffness: Semi["stiffness"] = (state, t, taken) => {
    let lambda = 0;
    const stride = Math.max(1, Math.floor(n / 60));
    evs.forEach((ev, c) => {
      const at = filler(c, state, t);
      const s = slots[c];
      const nd = ev.derivs.length;
      for (let k = 0; k < n; k += stride) {
        at(k, s);
        const f0 = ev.F(s);
        const rate1 = (slot: number, minus = 0) => {
          const h = 1e-4 * (1 + Math.abs(s[slot]));
          const keep = s[slot];
          s[slot] = keep + h;
          const df = (ev.F(s) - f0) / h;
          s[slot] = keep;
          return Number.isFinite(df) ? Math.abs(df - minus) : 0;
        };
        let space = rate1(U, taken?.[c]?.u);
        ev.derivs.forEach(
          (d, q) => (space += rate1(D + q, taken?.[c]?.d[q]) * reach(run, d))
        );
        // Coupling to the other unknowns, their values and derivatives.
        ev.others.forEach((_, o) => {
          const base = otherSlot(nd, o);
          space += rate1(base);
          ev.derivs.forEach(
            (d, q) => (space += rate1(base + 1 + q) * reach(run, d))
          );
        });
        const mag =
          ev.timeOrder === 1
            ? space
            : Math.sqrt(space) +
              (ev.timeOrder === 2 ? rate1(UT, taken?.[c]?.ut) : 0);
        if (Number.isFinite(mag)) lambda = Math.max(lambda, mag);
      }
    });
    return lambda + sigma + (pml?.sigmaMax ?? 0);
  };
  if (pml) {
    // As for the damping layer below: c ≈ λh, and σ so that a wave going in
    // and coming back out loses e^(−2σL/3c) each way, about 10⁻⁶ in all;
    // capped at λ so explicit steps stay as long as they were.
    const lambda = stiffness(run.state, run.t);
    const c = lambda * run.dx;
    const strength = pml.firstOnly ? PML_STRENGTH.first : PML_STRENGTH.higher;
    pml.sigmaMax = Math.min(lambda, (strength * c) / domains[0].sponge!);
  }
  if (shapes.some(Boolean)) {
    // The layer's strength from the fastest wave the grid carries, read
    // off the stiffness: c ≈ λh (λh/2 for u_tt). Attenuation through a
    // layer of depth L is e^(−σL/3c) each way, e^(−10) here both ways;
    // capped at λ so explicit steps stay as long as they were.
    const lambda = stiffness(run.state, run.t);
    const h = ny > 1 ? Math.min(run.dx, run.dy) : run.dx;
    const c = (lambda * h) / (second ? 2 : 1);
    const depth = domains[0].sponge!;
    sigma = Math.min(lambda, (15 * c) / depth);
  }
  const system: System = {
    nx,
    ny,
    n,
    m,
    second,
    rate,
    // The layer's memories are never held.
    held: second
      ? [...masks, ...masks]
      : [...masks, ...run.state.slice(evs.length).map(() => new Uint8Array(n))],
    // Arrays 0 … k − 1 are the unknowns, first or second order alike.
    hold: (state, t) =>
      evs.forEach((_, c) => holdEdges(run, domains[c], state[c], t)),
    reach:
      ny > 1
        ? [1, 1]
        : [evs.some((e) => e.derivs.some((d) => d.length > 2)) ? 2 : 1, 0],
    periodic: !!domains[0].periodic,
  };
  return { system, stiffness, filler };
}

/**
 * The coefficients of u and of each derivative, where they are numbers:
 * F's slope in each, at grid points and at points moved off the solution,
 * agreeing everywhere. Whatever L this finds, ETDRK4's split stays exact
 * (N is the rate minus L u); a wrong one would only make it slower.
 */
function linearPart(
  ev: Evolution,
  n: number,
  at: (k: number, s: Float64Array) => void
): { u: number; d: number[]; ut: number } {
  const slots = new Float64Array(slotCount(ev.derivs.length, ev.others.length));
  // A u_tt row's damping, u_t's coefficient, is the last.
  const second = ev.timeOrder === 2;
  const which = [U, ...ev.derivs.map((_, q) => D + q), ...(second ? [UT] : [])];
  const seen = which.map(() => [] as number[]);
  let seed = 12345;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return (2 * seed) / 2147483648 - 1;
  };
  const stride = Math.max(1, Math.floor(n / 30));
  for (let k = 0; k < n; k += stride)
    for (let moved = 0; moved < 3; moved++) {
      at(k, slots);
      // Every slot moved, the other unknowns' too: a coefficient that
      // depends on v is not constant.
      if (moved)
        for (let s = U; s < slots.length; s++)
          if (s !== UT || second)
            slots[s] += random() * (1 + Math.abs(slots[s]));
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
  return {
    u: constant[0],
    d: constant.slice(1, 1 + ev.derivs.length),
    ut: second ? constant[which.length - 1] : 0,
  };
}

/** A row alone, first order in t and in space: one where shocks form. */
function shockable(evs: Evolution[]): boolean {
  return evs.length === 1 && evs[0].timeOrder === 1 && evs[0].spaceOrder === 1;
}

/**
 * Whether the row is a conservation law u_t + f(u)_x + g(u)_y = s: F linear
 * in u_x and u_y, their coefficients depending on t and u alone. Checked
 * at points of the solution, each moved at random: a coefficient with x in
 * it, or u_x, fails somewhere.
 */
function conservationLaw(
  ev: Evolution,
  n: number,
  at: (k: number, s: Float64Array) => void
): boolean {
  const s = new Float64Array(slotCount(ev.derivs.length, 0));
  const slots = ev.derivs.map((_, q) => D + q);
  let seed = 777;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return (2 * seed) / 2147483648 - 1;
  };
  const slope = (slot: number, d: number) => {
    const keep = s[slot];
    s[slot] = keep + d;
    const up = ev.F(s);
    s[slot] = keep - d;
    const down = ev.F(s);
    s[slot] = keep;
    return { slope: (up - down) / (2 * d), curve: up + down - 2 * ev.F(s) };
  };
  const close = (a: number, b: number) =>
    Math.abs(a - b) <= 1e-6 * (1 + Math.abs(a) + Math.abs(b));
  const stride = Math.max(1, Math.floor(n / 20));
  for (let k = 0; k < n; k += stride) {
    at(k, s);
    const u = s[U];
    for (const slot of slots) {
      const d = 1 + Math.abs(s[slot]);
      const here = slope(slot, d);
      if (!Number.isFinite(here.slope)) return false;
      if (!close(here.curve, 0) && Math.abs(here.curve) > 1e-9 * d)
        return false;
      // Moved in x, y and every derivative, u kept: the same coefficient.
      for (let moved = 0; moved < 2; moved++) {
        const keep = Float64Array.from(s);
        s[X] += random() * (1 + Math.abs(s[X]));
        s[Y] += random() * (1 + Math.abs(s[Y]));
        for (const other of slots)
          s[other] += random() * (1 + Math.abs(s[other]));
        s[U] = u;
        const there = slope(slot, d).slope;
        s.set(keep);
        if (!close(here.slope, there)) return false;
      }
    }
  }
  return true;
}

/**
 * The space operator for a row first order in space, built to carry
 * shocks (shocks.ts): Godunov's flux for a conservation law; for any other
 * row, u_t = F(x, y, t, u, u_x, u_y) read as a Hamilton–Jacobi equation,
 * local Lax–Friedrichs on ENO slopes, whose answer is the viscosity
 * solution: kinks stay sharp, and no new wiggle appears.
 */
function shockOperator(
  ev: Evolution,
  run: Run,
  domain: Domain,
  law: boolean,
  stiffness: (state: Float64Array[], t: number) => number
): ShockSystem {
  const { nx, ny, dx, dy } = run;
  const n = nx * ny;
  const W = nx + 2 * G;
  const plane = ny > 1;
  const P = new Float64Array(W * (plane ? ny + 2 * G : 1));
  const s = new Float64Array(slotCount(ev.derivs.length, 0));
  const px = D;
  const py = D + 1;
  const mask = new Uint8Array(n);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      mask[j * nx + i] = held(run, domain, i, j) ? 1 : 0;
  const tables = [new FluxTable(), new FluxTable()];
  const faces = new Float64Array(Math.max(nx, ny) + 1);
  let speeds = [0, 0];

  /** F's slope in the slot, at s. */
  const slopeIn = (slot: number) => {
    const keep = s[slot];
    const d = 1e-4 * (1 + Math.abs(keep));
    s[slot] = keep + d;
    const up = ev.F(s);
    s[slot] = keep - d;
    const down = ev.F(s);
    s[slot] = keep;
    const r = (up - down) / (2 * d);
    return Number.isFinite(r) ? r : 0;
  };

  const conservative = (u: Float64Array, t: number, out: Float64Array) => {
    const at = pad(run, domain, u, t, P);
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of P) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    // f′ = −∂F/∂u_x (and g′ = −∂F/∂u_y), read where u = w.
    const axes = plane ? 2 : 1;
    for (let axis = 0; axis < axes; axis++)
      tables[axis].make(lo, hi, (w) => {
        s.fill(0);
        s[T] = t;
        s[U] = w;
        return -slopeIn(axis ? py : px);
      });
    speeds = [tables[0].speed, plane ? tables[1].speed : 0];
    // The source: F with u_x = u_y = 0.
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        fill(ev, run, P, at, i, j, t, undefined, s);
        s[px] = 0;
        if (plane) s[py] = 0;
        out[j * nx + i] = ev.F(s);
      }
    /** Faces along a line of cells, value(k) the k-th cell, −2 … m + 1. */
    const sweep = (
      table: FluxTable,
      m: number,
      value: (k: number) => number,
      h: number,
      add: (k: number, r: number) => void
    ) => {
      for (let k = -1; k < m; k++) {
        const a = value(k - 1);
        const b = value(k);
        const c = value(k + 1);
        const d = value(k + 2);
        const uL = b + minmod(b - a, c - b) / 2;
        const uR = c - minmod(c - b, d - c) / 2;
        faces[k + 1] = table.godunov(uL, uR);
      }
      for (let k = 0; k < m; k++) add(k, -(faces[k + 1] - faces[k]) / h);
    };
    for (let j = 0; j < ny; j++)
      sweep(
        tables[0],
        nx,
        (k) => P[at(k, j)],
        dx,
        (k, r) => (out[j * nx + k] += r)
      );
    if (plane)
      for (let i = 0; i < nx; i++)
        sweep(
          tables[1],
          ny,
          (k) => P[at(i, k)],
          dy,
          (k, r) => (out[k * nx + i] += r)
        );
  };

  const hamiltonJacobi = (u: Float64Array, t: number, out: Float64Array) => {
    const at = pad(run, domain, u, t, P);
    let sx = 0;
    let sy = 0;
    /** ENO's one-sided slopes at a point of a line of values. */
    const sides = (v: (k: number) => number, k: number, h: number) => {
      const d2 = (q: number) => v(q + 1) - 2 * v(q) + v(q - 1);
      const minus = (v(k) - v(k - 1)) / h + minmod(d2(k - 1), d2(k)) / (2 * h);
      const plus = (v(k + 1) - v(k)) / h - minmod(d2(k), d2(k + 1)) / (2 * h);
      return [minus, plus];
    };
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        fill(ev, run, P, at, i, j, t, undefined, s);
        const [pm, pp] = sides((k) => P[at(k, j)], i, dx);
        const [qm, qp] = plane ? sides((k) => P[at(i, k)], j, dy) : [0, 0];
        s[px] = pm;
        if (plane) s[py] = (qm + qp) / 2;
        let a = Math.abs(slopeIn(px));
        s[px] = pp;
        a = Math.max(a, Math.abs(slopeIn(px)));
        s[px] = (pm + pp) / 2;
        a = Math.max(a, Math.abs(slopeIn(px)));
        let b = 0;
        if (plane) {
          for (const q of [qm, qp, (qm + qp) / 2]) {
            s[py] = q;
            b = Math.max(b, Math.abs(slopeIn(py)));
          }
        }
        const f = ev.F(s);
        out[j * nx + i] = f + (a * (pp - pm)) / 2 + (b * (qp - qm)) / 2;
        sx = Math.max(sx, a);
        sy = Math.max(sy, b);
      }
    speeds = [sx, sy];
  };

  const rate = (state: Float64Array[], t: number, out: Float64Array[]) => {
    (law ? conservative : hamiltonJacobi)(state[0], t, out[0]);
    for (let k = 0; k < n; k++) if (mask[k]) out[0][k] = 0;
  };
  return {
    n,
    rate,
    hold: (state, t) => holdEdges(run, domain, state[0], t),
    stable: (state, t) => {
      // The speeds the last rate found, which was at this state, and the
      // source's own rate.
      const waves = speeds[0] / dx + (plane ? speeds[1] / dy : 0);
      const source = Math.max(0, stiffness(state, t) - waves);
      const lambda = waves + source;
      // Forward Euler's limit for MUSCL with minmod, and for LLF, is half
      // a cell a step.
      return lambda > 0 ? 0.5 / lambda : run.every;
    },
  };
}

/**
 * A system's rows as functions of the state: F_c at a point with the
 * unknowns' values W and their derivatives along one axis Z, the other
 * axis's derivatives 0. Rows first order in space and linear in their
 * derivatives are u_t = −A(u) u_x − B(u) u_y + s(u), so F_c(W, Z) −
 * F_c(W, 0) is −(A Z)_c.
 */
function systemRows(evs: Evolution[]) {
  const m = evs.length;
  const index = (u: string) => evs.findIndex((e) => e.unknown === u);
  const slots = evs.map(
    (e) => new Float64Array(slotCount(e.derivs.length, e.others.length))
  );
  /** Per row, per unknown: its value's slot and its x and y slopes', or −1. */
  const where = evs.map((ev) => {
    const nd = ev.derivs.length;
    const qx = ev.derivs.indexOf("x");
    const qy = ev.derivs.indexOf("y");
    const value = new Int32Array(m).fill(-1);
    const dx = new Int32Array(m).fill(-1);
    const dy = new Int32Array(m).fill(-1);
    const own = index(ev.unknown);
    value[own] = U;
    if (qx >= 0) dx[own] = D + qx;
    if (qy >= 0) dy[own] = D + qy;
    ev.others.forEach((o, k) => {
      const d = index(o);
      const base = otherSlot(nd, k);
      value[d] = base;
      if (qx >= 0) dx[d] = base + 1 + qx;
      if (qy >= 0) dy[d] = base + 1 + qy;
    });
    return { value, dx, dy };
  });
  const F = (
    c: number,
    x: number,
    y: number,
    t: number,
    W: Float64Array,
    Z: Float64Array | undefined,
    axis: number
  ) => {
    const s = slots[c];
    s.fill(0);
    s[X] = x;
    s[Y] = y;
    s[T] = t;
    const w = where[c];
    const along = axis ? w.dy : w.dx;
    for (let d = 0; d < m; d++) {
      if (w.value[d] >= 0) s[w.value[d]] = W[d];
      if (Z && along[d] >= 0) s[along[d]] = Z[d];
    }
    return evs[c].F(s);
  };
  const Wq = new Float64Array(m);
  const base = new Float64Array(m);
  /**
   * Â·ΔU = ∫₀¹ A(W(σ)) ΔU dσ along the straight path from Wa to Wb, by
   * three-point Gauss: the jump in flux between them for a conservation
   * law, and the path-conservative jump otherwise.
   */
  const jump = (
    x: number,
    y: number,
    t: number,
    Wa: Float64Array,
    Wb: Float64Array,
    dU: Float64Array,
    axis: number,
    out: Float64Array
  ) => {
    out.fill(0);
    for (let q = 0; q < 3; q++) {
      const sigma = GAUSS_X[q];
      for (let d = 0; d < m; d++) Wq[d] = Wa[d] + sigma * (Wb[d] - Wa[d]);
      for (let c = 0; c < m; c++)
        out[c] -=
          GAUSS_W[q] *
          (F(c, x, y, t, Wq, dU, axis) - F(c, x, y, t, Wq, undefined, axis));
    }
  };
  const unit = new Float64Array(m);
  /** A (or B on axis 1) at W, row-major. */
  const matrix = (
    x: number,
    y: number,
    t: number,
    W: Float64Array,
    axis: number,
    A: Float64Array
  ) => {
    for (let c = 0; c < m; c++) base[c] = F(c, x, y, t, W, undefined, axis);
    for (let d = 0; d < m; d++) {
      unit.fill(0);
      unit[d] = 1;
      for (let c = 0; c < m; c++) {
        const v = -(F(c, x, y, t, W, unit, axis) - base[c]);
        A[c * m + d] = Number.isFinite(v) ? v : 0;
      }
    }
  };
  return { m, F, jump, matrix };
}

const GAUSS_X = [0.5 - Math.sqrt(15) / 10, 0.5, 0.5 + Math.sqrt(15) / 10];
const GAUSS_W = [5 / 18, 8 / 18, 5 / 18];

/**
 * Whether Godunov takes the system: two or more rows first order in t and
 * at most first in space, some in space, each linear in the derivatives.
 * Linearity is probed at points of the solution: F(2Z) − F(0) =
 * 2(F(Z) − F(0)) for random slopes Z.
 */
function systemShockable(evs: Evolution[], run: Run): boolean {
  if (evs.length < 2) return false;
  if (evs.some((e) => e.timeOrder !== 1 || e.spaceOrder > 1)) return false;
  if (!evs.some((e) => e.spaceOrder === 1)) return false;
  const rows = systemRows(evs);
  const { m } = rows;
  const n = run.nx * run.ny;
  const W = new Float64Array(m);
  const Z = new Float64Array(m);
  const Z2 = new Float64Array(m);
  let seed = 4242;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return (2 * seed) / 2147483648 - 1;
  };
  const stride = Math.max(1, Math.floor(n / 12));
  for (let k = 0; k < n; k += stride) {
    const x = run.xs[k % run.nx];
    const y = run.ys[Math.floor(k / run.nx)];
    for (let d = 0; d < m; d++) {
      W[d] = run.state[d][k];
      Z[d] = random() * (1 + Math.abs(W[d]));
      Z2[d] = 2 * Z[d];
    }
    for (let axis = 0; axis < (run.ny > 1 ? 2 : 1); axis++)
      for (let c = 0; c < m; c++) {
        const f0 = rows.F(c, x, y, run.t, W, undefined, axis);
        const f1 = rows.F(c, x, y, run.t, W, Z, axis);
        const f2 = rows.F(c, x, y, run.t, W, Z2, axis);
        if (![f0, f1, f2].every(Number.isFinite)) return false;
        const a = f2 - f0;
        const b = 2 * (f1 - f0);
        if (Math.abs(a - b) > 1e-6 * (1 + Math.abs(a) + Math.abs(b)))
          return false;
      }
  }
  return true;
}

/**
 * Whether the system is in conservation form, u_t + f(u)_x + g(u)_y = s:
 * the jump in flux between two states the same along a straight path and
 * along a staircase through each unknown in turn, and the same at another
 * place. Checked between points of the solution and states moved off it.
 */
function systemConserved(evs: Evolution[], run: Run): boolean {
  const rows = systemRows(evs);
  const { m } = rows;
  const n = run.nx * run.ny;
  const Wa = new Float64Array(m);
  const Wb = new Float64Array(m);
  const Wc = new Float64Array(m);
  const Wd = new Float64Array(m);
  const dU = new Float64Array(m);
  const straight = new Float64Array(m);
  const leg = new Float64Array(m);
  const stairs = new Float64Array(m);
  let seed = 99;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const stride = Math.max(1, Math.floor(n / 8));
  for (let k = 0; k < n; k += stride) {
    const x = run.xs[k % run.nx];
    const y = run.ys[Math.floor(k / run.nx)];
    for (let d = 0; d < m; d++) {
      Wa[d] = run.state[d][k];
      // Moved by up to a fifth of its size, keeping its sign.
      Wb[d] = Wa[d] + (0.05 + 0.15 * random()) * (Math.abs(Wa[d]) || 0.1);
      dU[d] = Wb[d] - Wa[d];
    }
    for (let axis = 0; axis < (run.ny > 1 ? 2 : 1); axis++) {
      rows.jump(x, y, run.t, Wa, Wb, dU, axis, straight);
      stairs.fill(0);
      Wc.set(Wa);
      for (let d = 0; d < m; d++) {
        Wd.set(Wc);
        Wd[d] = Wb[d];
        const step = new Float64Array(m);
        step[d] = dU[d];
        rows.jump(x, y, run.t, Wc, Wd, step, axis, leg);
        for (let c = 0; c < m; c++) stairs[c] += leg[c];
        Wc.set(Wd);
      }
      rows.jump(x + 1.37, y - 0.61, run.t, Wa, Wb, dU, axis, leg);
      for (let c = 0; c < m; c++) {
        const size = 1e-6 * (1 + Math.abs(straight[c]));
        if (!(Math.abs(straight[c] - stairs[c]) <= size)) return false;
        if (!(Math.abs(straight[c] - leg[c]) <= size)) return false;
      }
    }
  }
  return true;
}

/**
 * Godunov-type steps for a system first order in space (shallow water,
 * Euler's gas, any hyperbolic system typed in quasi-linear form): MUSCL's
 * minmod slopes for each unknown, HLL's fluctuations at each face with the
 * slowest and fastest waves from the eigenvalues of A on either side, and
 * the path-conservative jump inside each cell (Castro, Gallardo & Parés
 * 2006). For rows in conservation form the sum telescopes to HLL's flux
 * differences, so shocks move at their true speed.
 */
function systemShockOperator(
  evs: Evolution[],
  run: Run,
  domains: Domain[],
  stiffness: (state: Float64Array[], t: number) => number
): ShockSystem {
  const { nx, ny, dx, dy, xs, ys } = run;
  const n = nx * ny;
  const plane = ny > 1;
  const rows = systemRows(evs);
  const { m } = rows;
  const W = nx + 2 * G;
  const P = evs.map(() => new Float64Array(W * (plane ? ny + 2 * G : 1)));
  const masks = domains.map((d) => {
    const mask = new Uint8Array(n);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        mask[j * nx + i] = held(run, d, i, j) ? 1 : 0;
    return mask;
  });
  const longest = Math.max(nx, ny) + 2 * G;
  // A line of cells, −2 … len + 1, each unknown; slopes, wave bounds.
  const V = Array.from({ length: m }, () => new Float64Array(longest));
  const S = Array.from({ length: m }, () => new Float64Array(longest));
  const lo = new Float64Array(longest);
  const hi = new Float64Array(longest);
  const A = new Float64Array(m * m);
  const Wk = new Float64Array(m);
  const UL = new Float64Array(m);
  const UR = new Float64Array(m);
  const dU = new Float64Array(m);
  const AdU = new Float64Array(m);
  const Dm = new Float64Array(m);
  const Dp = new Float64Array(m);
  let speeds = [0, 0];
  const xAt = (i: number) => xs[0] + i * dx;
  const yAt = (j: number) => (plane ? ys[0] + j * dy : ys[0]);

  /**
   * One line of cells: `len` of them, cell k's unknown d at value(d, k),
   * k = −2 … len + 1, its position at place(k); add(d, k, r) adds r to
   * cell k's rate.
   */
  const sweep = (
    len: number,
    value: (d: number, k: number) => number,
    place: (k: number) => [number, number],
    h: number,
    axis: number,
    t: number,
    add: (d: number, k: number, r: number) => void
  ) => {
    const o = G;
    for (let d = 0; d < m; d++)
      for (let k = -G; k < len + G; k++) V[d][k + o] = value(d, k);
    let fastest = 0;
    for (let k = -1; k <= len; k++) {
      for (let d = 0; d < m; d++)
        S[d][k + o] = minmod(
          V[d][k + o] - V[d][k + o - 1],
          V[d][k + o + 1] - V[d][k + o]
        );
      for (let d = 0; d < m; d++) Wk[d] = V[d][k + o];
      const [x, y] = place(k);
      rows.matrix(x, y, t, Wk, axis, A);
      [lo[k + o], hi[k + o]] = spectrum(A, m);
    }
    // Faces k + ½, k = −1 … len − 1.
    for (let k = -1; k < len; k++) {
      for (let d = 0; d < m; d++) {
        UL[d] = V[d][k + o] + S[d][k + o] / 2;
        UR[d] = V[d][k + o + 1] - S[d][k + o + 1] / 2;
        dU[d] = UR[d] - UL[d];
      }
      const [xa, ya] = place(k);
      const [xb, yb] = place(k + 1);
      rows.jump((xa + xb) / 2, (ya + yb) / 2, t, UL, UR, dU, axis, AdU);
      const sL = Math.min(lo[k + o], lo[k + o + 1]);
      const sR = Math.max(hi[k + o], hi[k + o + 1]);
      if (Number.isFinite(sL) && Number.isFinite(sR))
        fastest = Math.max(fastest, Math.abs(sL), Math.abs(sR));
      hll(sL, sR, AdU, dU, Dm, Dp);
      for (let d = 0; d < m; d++) {
        if (k >= 0) add(d, k, -Dm[d] / h);
        if (k + 1 < len) add(d, k + 1, -Dp[d] / h);
      }
    }
    // Inside each cell, from its left face's state to its right's.
    for (let k = 0; k < len; k++) {
      let flat = true;
      for (let d = 0; d < m; d++) {
        UL[d] = V[d][k + o] - S[d][k + o] / 2;
        UR[d] = V[d][k + o] + S[d][k + o] / 2;
        dU[d] = S[d][k + o];
        if (dU[d] !== 0) flat = false;
      }
      if (flat) continue;
      const [x, y] = place(k);
      rows.jump(x, y, t, UL, UR, dU, axis, AdU);
      for (let d = 0; d < m; d++) add(d, k, -AdU[d] / h);
    }
    return fastest;
  };

  const rate = (state: Float64Array[], t: number, out: Float64Array[]) => {
    let at = pad(run, domains[0], state[0], t, P[0]);
    for (let c = 1; c < m; c++) at = pad(run, domains[c], state[c], t, P[c]);
    // The sources: each row with every slope 0.
    for (let k = 0; k < n; k++) {
      for (let d = 0; d < m; d++) Wk[d] = state[d][k];
      const x = xs[k % nx];
      const y = ys[Math.floor(k / nx)];
      for (let c = 0; c < m; c++)
        out[c][k] = rows.F(c, x, y, t, Wk, undefined, 0);
    }
    let sx = 0;
    let sy = 0;
    for (let j = 0; j < ny; j++)
      sx = Math.max(
        sx,
        sweep(
          nx,
          (d, k) => P[d][at(k, j)],
          (k) => [xAt(k), yAt(j)],
          dx,
          0,
          t,
          (d, k, r) => (out[d][j * nx + k] += r)
        )
      );
    if (plane)
      for (let i = 0; i < nx; i++)
        sy = Math.max(
          sy,
          sweep(
            ny,
            (d, k) => P[d][at(i, k)],
            (k) => [xAt(i), yAt(k)],
            dy,
            1,
            t,
            (d, k, r) => (out[d][k * nx + i] += r)
          )
        );
    speeds = [sx, sy];
    for (let c = 0; c < m; c++)
      for (let k = 0; k < n; k++) if (masks[c][k]) out[c][k] = 0;
  };
  return {
    n,
    rate,
    hold: (state, t) =>
      evs.forEach((_, c) => holdEdges(run, domains[c], state[c], t)),
    stable: (state, t) => {
      // The speeds the last rate found, which was at this state.
      const waves = speeds[0] / dx + (plane ? speeds[1] / dy : 0);
      const source = Math.max(0, stiffness(state, t) - waves);
      const lambda = waves + source;
      return lambda > 0 ? 0.5 / lambda : run.every;
    },
  };
}

/** Auto's pick, or the method asked for where it applies. */
function choose(
  evs: Evolution[],
  run: Run,
  domains: Domain[],
  semi: Semi
): { used: Used; why?: string; lins?: Linear[]; law?: boolean } {
  const { stiffness } = semi;
  const system = evs.length > 1;
  const shocks = system ? systemShockable(evs, run) : shockable(evs);
  const law = () =>
    system
      ? systemConserved(evs, run)
      : conservationLaw(
          evs[0],
          run.nx * run.ny,
          semi.filler(0, run.state, run.t)
        );
  const godunov = (auto: boolean) => {
    const conserved = law();
    return {
      used: "godunov" as const,
      law: conserved,
      why: `${auto ? "Auto: first order in space, where shocks form; " : ""}${
        system
          ? conserved
            ? `conservation laws for ${evs.map((e) => e.unknown).join(", ")} as typed (HLL fluxes), so each shock moves at the speed that conserves them; which quantities a shock must conserve is physics, such as h and hu for water`
            : "not in conservation form, so a shock's speed is read along straight paths between states (HLL); rows for conserved quantities, such as h and hu, make it exact"
          : conserved
            ? "a conservation law, so shocks move at their true speed"
            : "read as u_t = F(u_x), kinks kept sharp (local Lax–Friedrichs)"
      }`,
    };
  };
  const lambda = stiffness(run.state, run.t);
  const explicit = lambda > 0 ? 2.4 / lambda : Infinity;
  const n = run.nx * run.ny;
  // A matched layer's memories decay at rates that vary along x, stiffly:
  // no constant-coefficient part takes them, and ETDRK4's explicit rest
  // cannot, so a line with one steps by Crank–Nicolson instead.
  const own = evs.length * (evs[0].timeOrder === 2 ? 2 : 1);
  const layered = run.state.length > own;
  const linear = (): Linear[] | undefined => {
    if (layered) return undefined;
    return evs.map((ev, c) => {
      const domain = domains[c];
      const found = linearPart(ev, n, semi.filler(c, run.state, run.t));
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
        ut: found.ut,
        dx: run.dx,
        dy: run.dy,
        edges: domain.periodic
          ? undefined
          : [
              [reflect(domain.edges[0][0]), reflect(domain.edges[0][1])],
              [reflect(domain.edges[1][0]), reflect(domain.edges[1][1])],
            ],
      };
    });
  };
  const rest = (lins: Linear[]) =>
    stiffness(
      run.state,
      run.t,
      lins.map((lin, c) => ({
        u: lin.u,
        d: evs[c].derivs.map((d) => lin.d[d] ?? 0),
        ut: lin.ut,
      }))
    );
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
    case "godunov":
      return shocks
        ? godunov(false)
        : {
            used: "rk4",
            why: "Godunov takes rows first order in t and in space, linear in their space derivatives; RK4 instead",
          };
    case "rk4":
      return { used: "rk4" };
    case "cn":
      return { used: "cn" };
    case "etdrk4": {
      const lins = linear();
      if (!lins)
        return {
          used: "cn",
          why: "ETDRK4 cannot step the matched layer at the open ends; Crank–Nicolson instead",
        };
      return { used: "etdrk4", lins };
    }
    default: {
      if (shocks) return godunov(true);
      if (explicit >= run.every / 4)
        return { used: "rk4", why: "Auto: not stiff" };
      const lins = linear();
      const left = lins && rest(lins);
      if (lins && (left === 0 || 2.8 / left! >= run.every / 4))
        return {
          used: "etdrk4",
          why: `Auto: stiff${ratio(explicit)}; the stiff part is linear`,
          lins,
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
 * instead (relax, below). A system passes its rows and their domains.
 */
export function extendRun(
  evOrSystem: Evolution | Evolution[],
  run: Run,
  domainOrSystem: Domain | Domain[],
  until: number,
  budget = 30
) {
  const evs = listOf(evOrSystem);
  const domains = listOf(domainOrSystem);
  if (run.stopped !== undefined) return;
  if (evs[0].timeOrder === 0) {
    relax(evs, run, domains, budget);
    return;
  }
  if (run.t >= until) return;
  const started = performance.now();
  run.semi ??= semiDiscrete(evs, run, domains);
  const { system, stiffness } = run.semi;
  if (!run.used) {
    const { used, why, lins, law } = choose(evs, run, domains, run.semi);
    run.used = used;
    run.why = why;
    // A first step no longer than a snapshot, nor than a hundred explicit
    // ones; the error estimate takes it from there.
    const lambda = stiffness(run.state, run.t);
    const first = Math.min(run.every, lambda > 0 ? 240 / lambda : Infinity);
    if (used === "cn") run.stepper = new CrankNicolson(system, first);
    if (used === "etdrk4" && lins)
      run.stepper = new Etdrk4(
        system,
        // The layer's memories have no linear part of their own.
        [
          ...lins,
          ...run.state
            .slice(evs.length * evs[0].timeOrder)
            .map(() => ({ ...lins[0], u: 0, d: {} })),
        ],
        first
      );
    if (used === "godunov")
      run.stepper = new Ssprk3(
        evs.length > 1
          ? systemShockOperator(evs, run, domains, stiffness)
          : shockOperator(evs[0], run, domains[0], !!law, stiffness),
        first,
        evs.length
      );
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
        run.snapshots.push(stored(run));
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
    system.hold(s, run.t);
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
      run.snapshots.push(stored(run));
    }
  }
  run.dt = dt;
}

/**
 * A steady equation F(x, y, u, derivatives) = 0, by nonlinear successive
 * over-relaxation: each point in turn takes the Newton step that zeroes F
 * there, overshot by ω, the optimal ω for Laplace's equation on this grid.
 * A steady system, rows F_c(…, u_1 … u_k, …) = 0, relaxes by points in
 * blocks: at each point one Newton step on all k equations at once, in
 * all k unknowns there (the k × k Jacobian by differences), overshot by
 * the same ω. Block SOR converges where each row's own second derivatives
 * make it elliptic in its own unknown and the coupling does not undo
 * that, as for Laplace's equation; one unknown is the scalar step above.
 * Settled when no point moves by more than 10⁻⁹ of the solution's size.
 */
function relax(evs: Evolution[], run: Run, domains: Domain[], budget: number) {
  if (run.settled) return;
  const started = performance.now();
  const { nx, ny } = run;
  const k = evs.length;
  const W = nx + 2 * G;
  const P = evs.map(() => new Float64Array(W * (ny + 2 * G)));
  const slots = evs.map(
    (ev) => new Float64Array(slotCount(ev.derivs.length, ev.others.length))
  );
  const others = evs.map((e) =>
    e.others.map((o) => P[evs.findIndex((f) => f.unknown === o)])
  );
  const us = run.state.slice(0, k);
  const omega = 2 / (1 + Math.sin(Math.PI / Math.max(nx, ny)));
  /** The residuals at a point, into r. */
  const residuals = (
    at: (i: number, j: number) => number,
    i: number,
    j: number,
    r: Float64Array
  ) => {
    evs.forEach((ev, c) => {
      fill(ev, run, P[c], at, i, j, 0, undefined, slots[c], others[c]);
      r[c] = ev.F(slots[c]);
    });
  };
  const r0 = new Float64Array(k);
  const r1 = new Float64Array(k);
  /** The Jacobian, row-major, and the step. */
  const J = new Float64Array(k * k);
  const step = new Float64Array(k);
  const free = new Uint8Array(k);
  while (performance.now() - started < budget) {
    let at = pad(run, domains[0], us[0], 0, P[0]);
    for (let c = 1; c < k; c++) at = pad(run, domains[c], us[c], 0, P[c]);
    let moved = 0;
    let size = 0;
    // A point whose equations do not change with the unknowns there cannot
    // be solved by moving them: unless they already hold, the relaxation is
    // stuck, however still it stands.
    let stuck: { x: number; y: number; u: string } | undefined;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        let any = false;
        for (let c = 0; c < k; c++) {
          free[c] = held(run, domains[c], i, j) ? 0 : 1;
          any ||= !!free[c];
        }
        if (!any) continue;
        const p = at(i, j);
        residuals(at, i, j, r0);
        // Column d: every equation's change with u_d here; a held u_d's
        // column is the identity, and its equation's row too, so it stays.
        for (let d = 0; d < k; d++) {
          if (!free[d]) {
            for (let c = 0; c < k; c++) J[c * k + d] = c === d ? 1 : 0;
            continue;
          }
          const u0 = P[d][p];
          const h = 1e-6 * (1 + Math.abs(u0));
          P[d][p] = u0 + h;
          residuals(at, i, j, r1);
          P[d][p] = u0;
          for (let c = 0; c < k; c++)
            J[c * k + d] = free[c] ? (r1[c] - r0[c]) / h : c === d ? 1 : 0;
        }
        for (let c = 0; c < k; c++) step[c] = free[c] ? -omega * r0[c] : 0;
        const solved = solveSmall(J, step, k);
        for (let c = 0; c < k; c++) {
          if (!free[c]) continue;
          const u0 = P[c][p];
          let next = u0;
          if (solved && Number.isFinite(step[c])) next = u0 + step[c];
          else if (!(Math.abs(r0[c]) <= 1e-9))
            stuck ??= { x: run.xs[i], y: run.ys[j], u: evs[c].unknown };
          P[c][p] = next;
          us[c][j * nx + i] = next;
          moved = Math.max(moved, Math.abs(next - u0));
          size = Math.max(size, Math.abs(next));
        }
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
        reason:
          k > 1
            ? `the equations cannot be met at ${where}: together they do not change with ${evs.map((e) => e.unknown).join(", ")} there`
            : `the equation cannot be met at ${where}: it does not change with ${stuck.u} there`,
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
  const picture = stored(run);
  const n = nx * ny;
  // Outside a disk or an annulus the held values are scaffolding, not u.
  domains.forEach((domain, c) => {
    if (domain.circles)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const circle = circleHolding(domain, run.xs[i], run.ys[j]);
          if (
            circle &&
            Math.abs(Math.hypot(run.xs[i], run.ys[j]) - circle.R) > 1e-9
          )
            picture[c * n + j * nx + i] = NaN;
        }
  });
  run.snapshots = [picture];
}

/**
 * Solves the k × k system A x = b in place (b becomes x), by elimination
 * with partial pivoting; false when A is singular to working precision.
 */
function solveSmall(A: Float64Array, b: Float64Array, k: number): boolean {
  if (k === 1) {
    b[0] /= A[0];
    return Number.isFinite(b[0]);
  }
  const a = Float64Array.from(A);
  let scale = 0;
  for (const v of a) scale = Math.max(scale, Math.abs(v));
  for (let col = 0; col < k; col++) {
    let best = col;
    for (let r = col + 1; r < k; r++)
      if (Math.abs(a[r * k + col]) > Math.abs(a[best * k + col])) best = r;
    if (!(Math.abs(a[best * k + col]) > 1e-14 * scale)) return false;
    if (best !== col) {
      for (let q = 0; q < k; q++) {
        const tmp = a[col * k + q];
        a[col * k + q] = a[best * k + q];
        a[best * k + q] = tmp;
      }
      const tb = b[col];
      b[col] = b[best];
      b[best] = tb;
    }
    for (let r = col + 1; r < k; r++) {
      const l = a[r * k + col] / a[col * k + col];
      if (l === 0) continue;
      for (let q = col; q < k; q++) a[r * k + q] -= l * a[col * k + q];
      b[r] -= l * b[col];
    }
  }
  for (let r = k - 1; r >= 0; r--) {
    let s = b[r];
    for (let q = r + 1; q < k; q++) s -= a[r * k + q] * b[q];
    b[r] = s / a[r * k + r];
  }
  return true;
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
    const now = stored(run);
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
