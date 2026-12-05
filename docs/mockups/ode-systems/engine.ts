/**
 * The ODE systems mock-up's engine. Bundled by build.mjs into engine.js.
 *
 * What is real: rows are read by Desmos's own parser and compiled by ODE
 * Fields' compiler (`compileExpression`), and every trajectory is ODE
 * Fields' Dormand–Prince integrator (`traceIVP`). What is new, and what the
 * mock-up is for: a system of two rows `x' = …, y' = …`, read as a planar
 * system with a direction of time, its equilibria found and classified, and
 * its closed orbits found and called attracting or repelling. Those are
 * exactly what a single slope y' = ẏ/ẋ cannot show.
 */
import {
  buildConfigFromGlobals,
  parseRootLatex,
  type Config,
} from "../../../text-mode-core";
import {
  compileExpression,
  type Definitions,
} from "../../../src/plugins/ode-fields/equation";
import {
  cyclesOf,
  trajectory as base,
  type Cycle,
  type Trajectory as Base,
  type Vec,
} from "../../../src/plugins/ode-fields/system";

// Since 2026-12-04 the analysis is the plugin's own (system.ts): the mock-up
// keeps only its row reader and its page.
export {
  crossings,
  closedOrbit,
  equilibria,
  type Cycle,
  type Equilibrium,
  type Vec,
} from "../../../src/plugins/ode-fields/system";

export interface System {
  /** The two state variables, in row order: horizontal, then vertical. */
  names: [string, string];
  f: (x: number, y: number, t: number) => Vec;
  /** Whether t appears: then the field changes with time. */
  autonomous: boolean;
  initial: { x: number; y: number; t: number; row: number }[];
  /** Per row: what it was read as, or why it was not. */
  rows: { kind: string; error?: string }[];
}

let cfg: Config | undefined;
/** Desmos's parser configuration, from the page's calculator. */
export function init(desmos: never, calc: never) {
  cfg = buildConfigFromGlobals(desmos, calc);
}
const config = () => {
  if (!cfg) throw Error("Call init first.");
  return cfg;
};

// A derivative row's left side, as Desmos stores it: x', \dot{x}, dx/dt.
export const DERIVATIVE = [
  /^([a-zA-Z])'\s*=(.+)$/,
  /^\\dot\{([a-zA-Z])\}\s*=(.+)$/,
  /^\\frac\{d([a-zA-Z])\}\{dt\}\s*=(.+)$/,
];
const POINT = /^\\left\((.+),(.+)\\right\)$/;
const VALUE_AT = /^([a-zA-Z])\\left\((.+)\\right\)=(.+)$/;

/** A plain number row value: `1`, `-0.5`, `\frac{1}{2}`, `\pi`. */
function constant(latex: string, definitions: Definitions): number {
  const value = compileExpression(latex, config(), [], definitions)({});
  if (!Number.isFinite(value)) throw Error(`Not a number: ${latex}`);
  return value;
}

/** Reads the rows as one planar system. */
export function readSystem(latexes: string[]): System | { error: string } {
  const rows: System["rows"] = latexes.map(() => ({ kind: "" }));
  const derivatives: { name: string; rhs: string; row: number }[] = [];
  const definitions: Definitions = new Map();
  const rest: number[] = [];
  latexes.forEach((raw, i) => {
    // Spaces are meaningful: Desmos writes `\alpha x`, not `\alphax`.
    const latex = raw.trim();
    if (!latex) return;
    for (const re of DERIVATIVE) {
      const m = re.exec(latex);
      if (m) {
        derivatives.push({ name: m[1], rhs: m[2], row: i });
        rows[i].kind = "derivative";
        return;
      }
    }
    rest.push(i);
  });
  if (derivatives.length !== 2)
    return {
      error:
        derivatives.length < 2
          ? "A planar system needs two rows, like x' = … and y' = …."
          : "Only two-variable systems are mocked up here.",
    };
  const names: [string, string] = [derivatives[0].name, derivatives[1].name];
  if (names[0] === names[1]) return { error: "The two rows need two names." };
  // Sliders and functions first, so initial values may use them. Read as the
  // plugin reads them, by Desmos's own parser.
  for (const i of rest) {
    try {
      const node = parseRootLatex(config(), latexes[i]);
      if (
        node.type === "Assignment" &&
        ![...names, "t"].includes(node.left.symbol)
      ) {
        definitions.set(node.left.symbol, { args: [], body: node.right });
        rows[i].kind = "slider";
      }
      if (node.type === "FunctionDefinition") {
        definitions.set(node.symbol.symbol, {
          args: node.argSymbols.map((a) => a.symbol),
          body: node.definition,
        });
        rows[i].kind = "function";
      }
    } catch {
      /* Not a definition. */
    }
  }
  const initial: System["initial"] = [];
  const pending = new Map<number, Partial<Record<string, number>>>();
  for (const i of rest) {
    if (rows[i].kind) continue;
    const latex = latexes[i].trim();
    try {
      const point = POINT.exec(latex);
      if (point) {
        initial.push({
          x: constant(point[1], definitions),
          y: constant(point[2], definitions),
          t: 0,
          row: i,
        });
        rows[i].kind = "initial point";
        continue;
      }
      const at = VALUE_AT.exec(latex);
      if (at && names.includes(at[1])) {
        const t0 = constant(at[2], definitions);
        const entry = pending.get(t0) ?? {};
        entry[at[1]] = constant(at[3], definitions);
        entry.row ??= i;
        pending.set(t0, entry);
        rows[i].kind = "initial value";
        continue;
      }
      rows[i] = { kind: "other", error: "Not read as part of the system." };
    } catch (e) {
      rows[i] = { kind: "initial", error: (e as Error).message };
    }
  }
  for (const [t0, entry] of pending) {
    if (entry[names[0]] === undefined || entry[names[1]] === undefined) {
      rows[entry.row!] = {
        kind: "initial value",
        error: `Needs both ${names[0]}(${t0}) and ${names[1]}(${t0}).`,
      };
      continue;
    }
    initial.push({
      x: entry[names[0]]!,
      y: entry[names[1]]!,
      t: t0,
      row: entry.row!,
    });
  }
  const variables = [...names, "t"];
  let fx: (v: Record<string, number>) => number;
  let fy: (v: Record<string, number>) => number;
  try {
    fx = compileExpression(
      derivatives[0].rhs,
      config(),
      variables,
      definitions
    );
    fy = compileExpression(
      derivatives[1].rhs,
      config(),
      variables,
      definitions
    );
  } catch (e) {
    return { error: (e as Error).message };
  }
  const env: Record<string, number> = {};
  const f = (x: number, y: number, t: number): Vec => {
    env[names[0]] = x;
    env[names[1]] = y;
    env.t = t;
    return [fx(env), fy(env)];
  };
  const autonomous = !derivatives.some((d) =>
    /(^|[^a-zA-Z\\])t([^a-zA-Z]|$)/.test(d.rhs)
  );
  return { names, f, autonomous, initial, rows };
}

export interface Bounds {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export interface Trajectory extends Base {
  /** A closed orbit the trajectory is on, or tends to. */
  cycles: Cycle[];
}

/**
 * The plugin's trajectory, within three views, with the cycles it is on or
 * tends to.
 */
export function trajectory(
  sys: System,
  x0: number,
  y0: number,
  t0: number,
  b: Bounds
): Trajectory {
  const w = b.right - b.left;
  const h = b.top - b.bottom;
  const region = {
    left: b.left - w,
    right: b.right + w,
    bottom: b.bottom - h,
    top: b.top + h,
  };
  const traj = base(sys, x0, y0, t0, b, region);
  return { ...traj, cycles: cyclesOf(sys, traj, b) };
}
