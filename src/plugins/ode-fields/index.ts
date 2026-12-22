import { PluginController } from "../PluginController";
import {
  buildConfigFromGlobals,
  parseRootLatex,
  parseLatex,
} from "../../../text-mode-core";
import {
  compileEquation,
  compileExpression,
  constantOf,
  identifiersOf,
  lineSlopeOf,
  parseInitialCondition,
  startsVertical,
  type Equation,
  type Definitions,
  type InitialCondition,
} from "./equation";
import { normalizeODE, derivativeSymbol } from "./notation";
import { splitStarts } from "./starts";
import { EvaluatorBridge, type Evaluator } from "./evaluator-bridge";
import { traceLineField, type Trace } from "./integrator";
import { DERIVATIVE, isPlainRow } from "./plain";
import { everyRowIs, NOTHING_TO_READ } from "../../symbolic/remember";
import { traceBranch } from "./implicit-trace";
import {
  cyclesOf,
  equilibria,
  sameCycle,
  trajectory,
  type Bounds,
  type Cycle,
  type Equilibrium,
  type PlanarSystem,
  type Trajectory,
} from "./system";
import { config, type Settings } from "./config";
import { exactSolution, residualOf, type Exact } from "./exact";
import { solveSecondOrder } from "../../calculus/odeExact2";
import { solvePDE } from "../../calculus/pdeExact";
import { differentiate, evaluate, logBarsForDesmos } from "../../symbolic";
import type { Config } from "../../../text-mode-core";
import type { ActionButton } from "../../core-plugins/expr-action-buttons";
import "./style.less";
import { RowStatus, type RowBadge } from "./RowStatus";
import {
  colourRange,
  resolve,
  ROW_ONLY,
  validRowSettings,
  withChange,
  type Resolved,
  type RowSettings,
} from "./row-settings";
import { RowMenu, type MenuKind } from "./row-menu";
import type { Roots } from "./polynomial";
import {
  numberLatex,
  parseValueQuery,
  parseSolveQuery,
  rootsOf,
  SOLUTION_NAME,
  completeValues,
  shootSlope,
  solutionAt,
  type ValueQuery,
} from "./values";
import { recognizeDecimal } from "../../calculus/recognize";
import { toLatex } from "../../symbolic/latex";
import type { Inserter } from "../PluginController";
import type { ItemModel } from "#globals";
import { releaseNotation, useNotation } from "../../symbolic/notationInstall";
import {
  releaseSpecialFunctions,
  useSpecialFunctions,
} from "../../symbolic/graphInstall";
import { toDesmosNotation } from "../../symbolic/desmosNotation";
import {
  domainOf,
  extendRun,
  partialsIn,
  profileAt,
  readEvolution,
  readEvolutionData,
  sampleProfile,
  systemDomains,
  systemCarriesWaves,
  systemsOf,
  rowUnknown,
  componentOf,
  startRun,
  METHOD_NAMES,
  subscriptForm,
  type Domain,
  type Evolution,
  type EvolutionData,
  type Run,
} from "./pde";
import {
  failed,
  foldProfile,
  inlineData,
  readData,
  readPDE,
  solve as solveCharacteristics,
  type Data,
  type PDE,
  type Solution,
} from "./characteristics";
import { css, heatColor } from "./colors";
import {
  goursatProfile,
  readGoursat,
  readGoursatData,
  type Goursat,
  type GoursatData,
} from "./goursat";
import {
  characteristics3D,
  evolution3D,
  secondOrder3D,
  type Box,
} from "./view3d";
import type { Row3D } from "./desmos3d";

interface Row {
  id: string;
  latex: string;
  color: string;
  hidden: boolean;
  folderId?: string;
}
/** A starting point typed in the ODE's own row: `y' = x + y {1, 0}`. */
interface InlineStart {
  at: number;
  values: number[];
  condition: InitialCondition;
}
interface Field {
  row: Row;
  equation: Equation;
  conditions: { row: Row; condition: InitialCondition }[];
  inline: InlineStart[];
}
/** Two rows `x' = …`, `y' = …` read as one planar system in t. */
interface SystemField {
  /** In list order. */
  rows: [Row, Row];
  system: PlanarSystem;
  /** The time the field is drawn at: a `t` slider's value, else 0. */
  time: number;
  starts: { row: Row; x: number; y: number }[];
  /** What the row's line calls it, when not a system in t: Phase plane. */
  label?: string;
}
/**
 * A PDE row and the rows below it that give its data. Two kinds: an
 * evolution equation solved by the method of lines (pde.ts), or a
 * first-order equation solved by characteristics (characteristics.ts).
 */
type PDEField =
  | {
      kind: "evolution";
      /** The row's line before the draw adds where it stands. */
      base?: string;
      row: Row;
      ev: Evolution;
      data: EvolutionData;
      dataRows: Row[];
      /**
       * Rows solved together, u_t = … and v_t = … reading each other: every
       * member's field, this one among them, the first leading.
       */
      system?: { members: EvolutionField[] };
    }
  | {
      kind: "first";
      base?: string;
      row: Row;
      pde: PDE & { inline?: string };
      data?: Data;
      dataRows: Row[];
    }
  | {
      /** u_xt = F(x, t) with u on two lines (goursat.ts). */
      kind: "goursat";
      base?: string;
      row: Row;
      pde: Goursat;
      /** u on t = t₀. */
      g?: GoursatData;
      /** u on x = x₀. */
      h?: GoursatData;
      dataRows: Row[];
    };
type EvolutionField = Extract<PDEField, { kind: "evolution" }>;
/** The views a row's line offers, by the row's kind. */
export const VIEWS = {
  ode2: ["Solution", "Phase plane"],
  // A root search per screen cell is the slow part of an implicit field.
  implicit: ["Field and curves", "Curve only"],
  evolution: ["Curve at t", "x–t heatmap"],
  first: ["Characteristics", "Curve at t"],
} as const;
interface Status {
  text: string;
  error: boolean;
  /** For a value row: the constant its decimal was recognised as. */
  matches?: string;
}

/** Recognised constants as plain text for the row's line: \frac{\pi}{2} as π/2. */
function plainMath(latex: string): string {
  let s = latex.replace(/\\left|\\right/g, "");
  for (let k = 0; k < 4; k++)
    s = s
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)")
      .replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
      .replace(/\^\{([^{}]*)\}/g, "^($1)");
  return s
    .replace(/\\pi/g, "π")
    .replace(/\\cdot/g, "·")
    .replace(/\\ln/g, "ln")
    .replace(/\\(?:operatorname\{([a-zA-Z]+)\}|([a-zA-Z]+))/g, "$1$2")
    .replace(/\(([A-Za-z0-9.π]+)\)/g, "$1")
    .replace(/[{}]/g, "");
}
/**
 * One initial value's curves, integrated once and drawn on every frame after.
 *
 * GPT's draft integrated every curve on every frame, under a wall-clock budget.
 * That made a pan cost one full integration per curve per frame, and made where
 * a curve ended depend on how busy the machine was, so it could flicker while
 * panning. A trace now covers three screen widths, and is redone only when the
 * view leaves that range or the zoom moves by a factor of two, which is when
 * the step cap and growth bound chosen for the old view stop fitting.
 */
interface CachedTraces {
  key: string;
  left: number;
  right: number;
  /** Per branch, the backward and forward halves. */
  branches: Trace[][];
  /**
   * What is drawn, when it is not `branches`: the integral curve through a
   * vertical tangent, by arc length.
   */
  drawn?: Trace[][];
}
/** A system trajectory, cached like a single ODE's curve. */
interface CachedTrajectory {
  key: string;
  region: Bounds;
  traj: Trajectory;
}
/**
 * A system's equilibria and cycles. Found after the field is drawn, never
 * before it, and kept on screen until a new view's are ready.
 */
interface Analysis {
  key: string;
  equilibria?: Equilibrium[];
  cycles?: Cycle[];
  run?: () => void;
}
/** Something on the graph with a label shown on hover. */
interface Feature {
  /** Screen points: one for an equilibrium, a polyline for a cycle. */
  points: [number, number][];
  lines: string[];
}
/**
 * A field's slopes, sampled on a grid fixed to the graph rather than to the
 * screen, at one scale. A pan reuses every cell still on screen and samples
 * only the new edge; an implicit equation, which costs a root search per
 * cell, used to search them all again on every frame of a pan.
 */
interface SlopeCache {
  /** The cell size in graph units, dx and dy, as a key. */
  scale: string;
  cells: Map<number, Roots>;
}
/** Cells kept per field before the cache starts over. */
const CACHE_CELLS = 400_000;
/** Fields this dense are allowed: a mark every 4 px on a laptop screen. */
const MAX_MARKS = 40_000;
/** Sampling time a frame may spend; what is left waits for the next frame. */
const SAMPLE_BUDGET_MS = 40;

interface Mark {
  px: number;
  py: number;
  /** Unit direction on screen. */
  ux: number;
  uy: number;
  /** How fast the field is here, for the speed options. */
  speed: number;
}

/** A number for a label: four figures, no trailing zeros, no −0. */
const short = (v: number) =>
  Math.abs(v) < 1e-9 ? "0" : String(Number(v.toPrecision(4)));

/** How a PDE run steps: the method, its steps, and why Auto took it. */
const stepping = (run: Run) =>
  run.used
    ? `${METHOD_NAMES[run.used]}, ${run.steps} step${run.steps === 1 ? "" : "s"}${run.why ? ` (${run.why})` : ""}`
    : "";

export default class ODEFields extends PluginController<Settings> {
  static id = "ode-fields" as const;
  static enabledByDefault = true;
  static config = config;
  private bridge?: EvaluatorBridge;
  private unsubscribe?: () => void;
  private canvas?: HTMLCanvasElement;
  private observer?: ResizeObserver;
  private hoverTarget?: Document;
  private timer?: ReturnType<typeof setTimeout>;
  private frame?: number;
  private active = false;
  private signature = "";
  private fields: Field[] = [];
  /** Rows such as y(3.76): the solution's value asked for, by row id. */
  private queries = new Map<
    string,
    { row: Row; field: Field; query: ValueQuery }
  >();
  /** Rows such as f(x) = c: an equation in the solution, solved for x. */
  private solves = new Map<
    string,
    { row: Row; field: Field; residual: string }
  >();
  /** What each value row evaluates as: its number, once known. */
  private readonly answers = new Map<
    string,
    { key: string; latex: string; status: Status }
  >();
  /**
   * One HelperExpression per point typed, so Desmos evaluates c as it would
   * anywhere: Γ, sliders, degrees. Kept, as a helper has no documented
   * teardown (Vector Tools keeps its own the same way).
   */
  private readonly points = new Map<
    string,
    {
      helper: {
        numericValue: number;
        observe: (e: string, cb: () => void) => void;
      };
    }
  >();
  private answerTimer?: ReturnType<typeof setTimeout>;
  /** Per field, so a rescan that builds new fields starts afresh. */
  private readonly slopes = new WeakMap<Field, SlopeCache>();
  private systems: SystemField[] = [];
  private pdes: PDEField[] = [];
  /** Fields drawn as a phase plane instead: their rows' ids. */
  private phase = new Set<string>();
  /** The pencil's menu, when one is open. */
  private menu?: RowMenu;
  /** Solved PDEs, by row id, kept while their key holds. */
  private readonly runs = new Map<
    string,
    { key: string; run: Run; domain: Domain }
  >();
  private readonly characteristicRuns = new Map<
    string,
    { key: string; view: Bounds; sol: Solution }
  >();
  /** On /3d: the helper rows drawn, and what they were drawn from. */
  private helpers3d = new Set<string>();
  private key3d = "";
  private dataSignature = "";
  private offscreen?: HTMLCanvasElement;
  private statuses = new Map<string, Status>();
  private owned = new Set<string>();
  private readonly traces = new Map<string, CachedTraces>();
  private readonly trajectories = new Map<string, CachedTrajectory>();
  private readonly analyses = new Map<string, Analysis>();
  private analysisTimer?: ReturnType<typeof setTimeout>;
  private features: Feature[] = [];
  private hovered?: Feature;
  private pointer?: [number, number];
  /** Exact solutions by initial-value row, keyed like the traces they were checked on. */
  private readonly exact = new Map<string, { key: string; result?: Exact }>();
  private exactQueue: (() => void)[] = [];
  private exactHandle?: number;
  private context?: {
    cfg: Config;
    definitions: Definitions;
    degreeMode: boolean;
  };
  /** Public diagnostics for reproducible integration tests and troubleshooting. */
  diagnostics = {
    fields: 0,
    segments: 0,
    curves: 0,
    traceReasons: [] as Trace["reason"][],
    renderMilliseconds: 0,
    systems: [] as {
      names: [string, string];
      trajectories: number;
      equilibria: { x: number; y: number; kind: string }[];
      cycles: { period: number; stability: string }[];
    }[],
  };

  afterEnable() {
    // ∇, ∂, ⌊⌋ typed by name, on 3D too: a PDE row is typed there as well.
    useNotation("ode-fields", this.calc);
    // Exact solutions name W₀, erf, Bessel functions: defined, hidden.
    useSpecialFunctions("ode-fields", this.calc);
    this.active = true;
    this.scan();
    const evaluator = this.cc.evaluator as unknown as Evaluator;
    const bridgeable =
      typeof evaluator?.popChangeSet === "function" && !!evaluator.changeSets;
    if (!bridgeable && this.cc.is3dProduct()) {
      // On /3d the rows still draw; Desmos only shows its own error on them.
      this.unsubscribe = this.cc.subscribeToChanges(() => this.schedule());
      this.schedule();
      return;
    }
    if (!bridgeable) {
      this.active = false;
      this.cc.showToast({
        message:
          "ODE Fields could not connect to this Desmos evaluator version.",
      });
      return;
    }
    this.bridge = new EvaluatorBridge(
      evaluator,
      (id) => this.owned.has(id),
      () => this.scan(),
      // As 1·value: Desmos shows no "= …" beside a bare number.
      (id) => {
        const latex = this.answers.get(id)?.latex;
        return latex ? `1\\cdot${latex}` : undefined;
      }
    );
    this.bridge.resend(this.owned);
    this.unsubscribe = this.cc.subscribeToChanges(() => this.schedule());
    this.calc.observe("graphpaperBounds.odeFields", () => this.requestDraw());
    this.schedule();
  }
  afterConfigChange() {
    this.signature = "";
    this.schedule();
  }
  afterHandleDispatchedAction() {
    this.schedule();
  }
  private schedule() {
    if (!this.active || this.timer !== undefined) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.scan();
      this.requestDraw();
      this.menu?.refresh();
    }, 60);
  }
  private rows(): Row[] {
    const expressions = this.calc.getExpressions() as unknown as {
      type?: string;
      id: string;
      latex?: string;
      color?: string;
      hidden?: boolean;
      folderId?: string;
    }[];
    const hiddenFolders = new Set(
      expressions
        .filter((e) => e.type === "folder" && e.hidden)
        .map((e) => e.id)
    );
    return expressions.flatMap((e) =>
      e.type === "expression" &&
      typeof e.latex === "string" &&
      !e.id.startsWith("ode3d-")
        ? [
            {
              id: e.id,
              // ⌊x⌋ and its kin read as Desmos's floor(x), as Desmos reads them.
              latex: toDesmosNotation(e.latex),
              color: e.color ?? "#2d70b3",
              hidden:
                e.hidden === true ||
                (e.folderId !== undefined && hiddenFolders.has(e.folderId)),
              folderId: e.folderId,
            },
          ]
        : []
    );
  }
  private scan() {
    if (!this.active) return;
    const nothing = everyRowIs(isPlainRow, this.cc);
    if (nothing && this.signature === NOTHING_TO_READ) return;
    const rows = nothing ? [] : this.rows();
    const degreeMode = this.calc.settings.degreeMode === true;
    const signature = nothing
      ? NOTHING_TO_READ
      : JSON.stringify([
          rows,
          degreeMode,
          this.settings.slopeLimit,
          // A row's own settings, the pencil's, change what it draws.
          rows.map((r) => this.dsm.metadata?.getDsmItemModel(r.id)?.odeFields),
        ]);
    if (signature === this.signature) return;
    this.signature = signature;
    // What a PDE's solution depends on: every row but the t slider, which
    // only says which time to show.
    this.dataSignature = JSON.stringify([
      rows
        .filter((r) => !/^t=[^=]*$/.test(r.latex.replace(/\s/g, "")))
        .map((r) => r.latex),
      degreeMode,
    ]);
    // Every cached key carries the old signature, so none can be reused.
    this.traces.clear();
    this.trajectories.clear();
    this.analyses.clear();
    const cfg = buildConfigFromGlobals(Desmos, this.calc);
    const definitions: Definitions = new Map();
    this.context = { cfg, definitions, degreeMode };
    this.exact.clear();
    const oldOwned = this.owned;
    this.owned = new Set();
    this.statuses = new Map();
    this.fields = [];
    this.systems = [];
    this.pdes = [];
    this.phase = new Set();
    // Nothing in the list to draw: it need not be parsed to say so.
    if (nothing) {
      this.queries = new Map();
      this.solves = new Map();
      this.finishScan(oldOwned);
      return;
    }
    // Starting points typed after an equation are not part of it.
    const split = new Map(rows.map((r) => [r.id, splitStarts(r.latex)]));
    const latexOf = (row: Row) => split.get(row.id)!.latex;
    // Definitions use Desmos's native parser; reserve coordinates and ODE rows.
    for (const row of rows) {
      try {
        if (normalizeODE(latexOf(row))) continue;
        const node = parseRootLatex(cfg, row.latex);
        if (
          node.type === "Assignment" &&
          !["x", "y"].includes(node.left.symbol)
        )
          definitions.set(node.left.symbol, { args: [], body: node.right });
        // y(π) = 0 parses as a definition with π for its parameter; Desmos
        // refuses that, and here it is an initial value.
        if (
          node.type === "FunctionDefinition" &&
          !node.argSymbols.some((a) => ["pi", "e", "tau"].includes(a.symbol))
        )
          definitions.set(node.symbol.symbol, {
            args: node.argSymbols.map((a) => a.symbol),
            body: node.definition,
          });
      } catch {
        /* Incomplete ordinary rows stay with Desmos. */
      }
    }
    this.scanPDEs(rows, cfg, definitions);
    const inSystem = this.scanSystems(
      rows.filter((r) => !this.owned.has(r.id)),
      latexOf,
      split,
      cfg,
      definitions
    );
    for (const row of rows) {
      if (inSystem.has(row.id) || this.owned.has(row.id)) continue;
      // Initial arguments may be exact constants or graph parameters. Check
      // them before interpreting y'(a) as a new independent-variable choice.
      try {
        if (parseInitialCondition(row.latex, cfg, definitions)) continue;
      } catch {
        // A free argument such as x belongs to an ODE, not an initial value.
      }
      try {
        const equation = compileEquation(
          latexOf(row),
          cfg,
          definitions,
          degreeMode,
          this.settingsFor(row.id).slopeLimit
        );
        if (!equation) continue;
        const field: Field = { row, equation, conditions: [], inline: [] };
        this.fields.push(field);
        this.owned.add(row.id);
        const startError = this.readInlineStarts(
          field,
          split.get(row.id)!.starts,
          cfg,
          definitions
        );
        this.statuses.set(row.id, {
          text:
            startError ??
            (equation.order > 1 && !field.inline.length
              ? `Order ${equation.order} · add ${equation.order} initial values to draw a curve`
              : equation.kind === "bounded-implicit"
                ? `Implicit ODE · incomplete slope search within ±${this.settingsFor(row.id).slopeLimit}`
                : "ODE · slope field"),
          error: startError !== undefined,
        });
      } catch (error) {
        if (/['′’]|\\frac\{d|\\dot|\\ddot|dy\/dx/.test(row.latex)) {
          this.owned.add(row.id);
          this.statuses.set(row.id, {
            text:
              error instanceof Error
                ? error.message
                : "Could not read this ODE.",
            error: true,
          });
        }
      }
    }
    for (const row of rows) {
      if (this.owned.has(row.id)) continue;
      try {
        const condition = parseInitialCondition(row.latex, cfg, definitions);
        if (!condition) continue;
        const candidates = this.fields.filter(
          (f) =>
            f.equation.dependent === condition.dependent &&
            f.row.folderId === row.folderId
        );
        if (!candidates.length) continue;
        const preceding = candidates.filter(
          (f) => rows.indexOf(f.row) < rows.indexOf(row)
        );
        const owner =
          preceding.at(-1) ??
          (candidates.length === 1 ? candidates[0] : undefined);
        this.owned.add(row.id);
        if (!owner) {
          this.statuses.set(row.id, {
            text: "Place this initial condition below its ODE.",
            error: true,
          });
          continue;
        }
        owner.conditions.push({ row, condition });
        this.statuses.set(row.id, {
          text: `Initial value · linked to ${owner.equation.dependent}`,
          error: false,
        });
      } catch {
        /* Ordinary function equations remain native. */
      }
    }
    for (const field of this.fields) this.phasePlane(field);
    // y(c) under an ODE: the solution's value there.
    this.queries = new Map();
    for (const row of rows) {
      if (this.owned.has(row.id)) continue;
      const query = parseValueQuery(row.latex);
      if (!query || definitions.has(query.dependent)) continue;
      const candidates = this.fields.filter(
        (f) =>
          f.equation.dependent === query.dependent &&
          f.row.folderId === row.folderId &&
          rows.indexOf(f.row) < rows.indexOf(row)
      );
      const owner = candidates.at(-1);
      if (!owner) continue;
      this.owned.add(row.id);
      this.queries.set(row.id, { row, field: owner, query });
      this.statuses.set(row.id, {
        text: "Value of the solution · waiting for the point's value",
        error: false,
      });
    }
    // An equation in f(x) and x under an ODE in f: solved for x.
    this.solves = new Map();
    for (const row of rows) {
      if (this.owned.has(row.id)) continue;
      const owner = this.fields
        .filter(
          (f) =>
            f.row.folderId === row.folderId &&
            rows.indexOf(f.row) < rows.indexOf(row) &&
            !definitions.has(f.equation.dependent)
        )
        .at(-1);
      if (!owner) continue;
      const { dependent, independent } = owner.equation;
      const residual = parseSolveQuery(row.latex, dependent, independent);
      if (!residual) continue;
      this.owned.add(row.id);
      this.solves.set(row.id, { row, field: owner, residual });
      this.statuses.set(row.id, {
        text: `Solved for ${independent} · waiting for the exact solution`,
        error: false,
      });
    }
    this.finishScan(oldOwned);
  }

  /** Hands Desmos the rows whose owner changed, and draws. */
  private finishScan(oldOwned: ReadonlySet<string>) {
    this.scheduleAnswers();
    const changed = new Set(
      [...oldOwned, ...this.owned].filter(
        (id) => oldOwned.has(id) !== this.owned.has(id)
      )
    );
    this.bridge?.resend(changed);
    this.requestDraw();
  }

  /**
   * A single ODE's starts typed in its own row. An order-n equation takes
   * n + 1 numbers: `{x₀, y₀}` for y′, `{x₀, y₀, y′₀}` for y″.
   */
  private readInlineStarts(
    field: Field,
    starts: string[][],
    cfg: Config,
    definitions: Definitions
  ): string | undefined {
    const { order, dependent } = field.equation;
    for (const entries of starts) {
      if (entries.length !== order + 1)
        return order === 1
          ? `A starting point is two numbers, {x, ${dependent}}, such as {1, 0}.`
          : `An order-${order} equation starts from ${order + 1} numbers: {x, ${dependent}, ${dependent}′${order > 2 ? ", …" : ""}}.`;
      try {
        const numbers = entries.map((e) => constantOf(e, cfg, definitions));
        field.inline.push({
          at: numbers[0],
          values: numbers.slice(1),
          condition: {
            dependent,
            order: 0,
            at: numbers[0],
            value: numbers[1],
            atLatex: entries[0],
            valueLatex: entries[1],
          },
        });
      } catch (error) {
        return error instanceof Error ? error.message : "Not a number.";
      }
    }
    return undefined;
  }

  /**
   * PDE rows and the data rows below each. A row with ∂ or ∇ is a PDE even
   * when it cannot be read, so it says why; a row in bare subscripts, u_{t},
   * is one only when it reads as one, since u_{1} = 3 is an ordinary row.
   */
  private scanPDEs(rows: Row[], cfg: Config, definitions: Definitions) {
    // A start or edge in three arguments, u(x, y, 0) or u(a, y, t), below a
    // row puts its ∇ in the plane even when the row has no y of its own.
    const PLANE_DATA = /^\\?[a-zA-Z]+\\left\([^,]+,[^,]+,(0|t)\\right\)=/;
    const planeBelow = (row: Row) =>
      rows
        .slice(rows.indexOf(row) + 1)
        .some((r) => r.folderId === row.folderId && PLANE_DATA.test(r.latex));
    // PDE rows by folder: those reading one another's unknowns are one
    // system, u_t = … and v_t = … solved together, or steady rows such as
    // u_xx + u_yy = v and v_xx + v_yy = f.
    const timed = new Map<
      string,
      { row: Row; latex: string; unknown: string }[]
    >();
    for (const row of rows) {
      if (!row.latex.includes("=")) continue;
      const latex = subscriptForm(row.latex, planeBelow(row)) ?? row.latex;
      const unknown = rowUnknown(latex);
      if (!unknown) continue;
      const folder = row.folderId ?? "";
      timed.set(folder, [
        ...(timed.get(folder) ?? []),
        { row, latex, unknown },
      ]);
    }
    const partners = new Map<string, { others: string[]; plane: boolean }>();
    for (const list of timed.values())
      for (const group of systemsOf(list, cfg)) {
        if (group.length < 2) continue;
        const members = group.map((i) => list[i]);
        const plane = members.some(
          (m) => planeBelow(m.row) || /_\{?[xt]*y/.test(m.latex)
        );
        for (const m of members)
          partners.set(m.row.id, {
            others: members
              .map((o) => o.unknown)
              .filter((u) => u !== m.unknown),
            plane,
          });
      }
    for (const row of rows) {
      // A PDE is an equation. ∂f/∂x or ∇f alone is an expression to work
      // out (Vector Rows does), not a PDE that cannot be read.
      if (!row.latex.includes("=")) continue;
      const partner = partners.get(row.id);
      const symbols = subscriptForm(
        row.latex,
        Boolean(partner?.plane) || planeBelow(row)
      );
      const latex = symbols ?? row.latex;
      if (!symbols && !partialsIn(latex).some((p) => p.vars.length)) continue;
      const fail = (text: string) => {
        if (!symbols) return;
        this.owned.add(row.id);
        this.statuses.set(row.id, { text, error: true });
      };
      // u_xt = F(x, t): not an evolution equation, and easier than one.
      const goursat = readGoursat(latex, cfg, definitions);
      if (goursat) {
        this.owned.add(row.id);
        if ("error" in goursat)
          this.statuses.set(row.id, { text: goursat.error, error: true });
        else
          this.pdes.push({ kind: "goursat", row, pde: goursat, dataRows: [] });
        continue;
      }
      const ev = readEvolution(
        latex,
        cfg,
        definitions,
        partner?.others,
        partner?.plane
      );
      if (ev && "error" in ev) {
        fail(ev.error);
        continue;
      }
      // First order on a line: characteristics when they apply, which are
      // exact along each curve and show shocks; the grid only when not.
      const firstOrder =
        ev &&
        !ev.others.length &&
        ev.dims === 1 &&
        ev.timeOrder === 1 &&
        ev.spaceOrder === 1;
      if (ev && !(firstOrder && !failed(readPDE(latex, cfg, definitions)))) {
        this.pdes.push({
          kind: "evolution",
          row,
          ev,
          data: { boundaries: [] },
          dataRows: [],
        });
        this.owned.add(row.id);
        continue;
      }
      const pde = readPDE(latex, cfg, definitions);
      if (failed(pde)) {
        fail(pde.error);
        continue;
      }
      const field: PDEField = { kind: "first", row, pde, dataRows: [] };
      if (pde.inline) {
        const data = inlineData(pde, pde.inline, cfg, definitions);
        if (failed(data)) {
          this.owned.add(row.id);
          this.statuses.set(row.id, { text: data.error, error: true });
          continue;
        }
        field.data = data;
      }
      this.pdes.push(field);
      this.owned.add(row.id);
    }
    // Data rows: u(x, 0) = f(x) and the ends, linked to the PDE above them.
    for (const row of rows) {
      if (this.owned.has(row.id)) continue;
      const above = this.pdes.filter(
        (p) =>
          p.row.folderId === row.folderId &&
          rows.indexOf(p.row) < rows.indexOf(row)
      );
      for (const field of above.reverse()) {
        if (field.kind === "goursat") {
          const { unknown } = field.pde;
          const d = readGoursatData(row.latex, unknown, cfg, definitions);
          if (!d) continue;
          this.owned.add(row.id);
          field.dataRows.push(row);
          if ("error" in d)
            this.statuses.set(row.id, { text: d.error, error: true });
          else {
            if (d.line === "t") field.g = d;
            else field.h = d;
            this.statuses.set(row.id, {
              text: `Data on ${d.line} = ${d.at} · linked to the PDE in ${unknown}`,
              error: false,
            });
          }
          break;
        }
        if (field.kind === "evolution") {
          const d = readEvolutionData(row.latex, field.ev, cfg, definitions);
          if (!d) continue;
          this.owned.add(row.id);
          field.dataRows.push(row);
          if ("error" in d) {
            this.statuses.set(row.id, { text: d.error, error: true });
          } else {
            if (d.what === "initial") field.data.initial = d;
            else if (d.what === "velocity") field.data.velocity = d.f;
            else if (d.what === "circle")
              (field.data.circles ??= []).push(d.circle);
            else field.data.boundaries.push(d.boundary);
            this.statuses.set(row.id, {
              text: `${d.what === "circle" ? `Boundary value on the circle r = ${short(d.circle.R)}` : d.what === "boundary" ? "Boundary value" : "Initial value"} · linked to the PDE in ${field.ev.unknown}`,
              error: false,
            });
          }
          break;
        }
        const d = readData(
          subscriptForm(row.latex) ?? row.latex,
          field.pde,
          cfg,
          definitions
        );
        if (!d) continue;
        this.owned.add(row.id);
        field.dataRows.push(row);
        if (failed(d))
          this.statuses.set(row.id, { text: d.error, error: true });
        else {
          field.data = d;
          this.statuses.set(row.id, {
            text: `Initial value · linked to the PDE in ${field.pde.unknown}`,
            error: false,
          });
        }
        break;
      }
    }
    // Members of one system share it, so they run once, together.
    const evolutions = this.pdes.filter(
      (f): f is EvolutionField => f.kind === "evolution"
    );
    for (const field of evolutions) {
      if (!field.ev.others.length || field.system) continue;
      const system = {
        members: evolutions.filter(
          (f) =>
            f.row.folderId === field.row.folderId &&
            f.ev.dims === field.ev.dims &&
            (f === field || field.ev.others.includes(f.ev.unknown))
        ),
      };
      for (const f of system.members) f.system = system;
    }
    for (const field of this.pdes) {
      const unknown =
        field.kind === "evolution" ? field.ev.unknown : field.pde.unknown;
      if (field.kind === "evolution") {
        const { ev, data } = field;
        const space = ev.dims === 1 ? "x" : "x, y";
        if (!data.initial && ev.inline)
          try {
            const f = compileExpression(
              ev.inline,
              cfg,
              ev.dims === 1 ? ["x"] : ["x", "y"],
              definitions
            );
            data.initial = { f: (x, y) => f({ x, y }), latex: ev.inline };
          } catch (e) {
            this.statuses.set(field.row.id, {
              text: (e as Error).message,
              error: true,
            });
            continue;
          }
        const missing =
          ev.timeOrder === 0
            ? data.boundaries.length || data.circles?.length
              ? ""
              : `give its edges below it, as ${unknown}(0, y) = … and ${unknown}(x, 1) = …`
            : !data.initial
              ? `add ${unknown}(${space}, 0) = … below it`
              : ev.timeOrder === 2 && !data.velocity
                ? `${unknown}_t(${space}, 0) = 0 assumed; add a row to change it`
                : "";
        const kind =
          ev.timeOrder === 0
            ? "steady equation in x and y, solved numerically by relaxation"
            : `${ev.timeOrder === 1 ? "evolution" : "wave-type"} equation${ev.dims === 2 ? " in x and y" : ""}, solved numerically by the method of lines`;
        const names = field.system?.members.map((f) => f.ev.unknown);
        const what = names
          ? `system in ${names.join(", ")}${ev.dims === 2 ? " in x and y" : ""}, solved together numerically ${ev.timeOrder === 0 ? "by relaxation" : "by the method of lines"}`
          : kind;
        field.base = `PDE · ${what}${missing ? ` · ${missing}` : ""}`;
      } else if (field.kind === "goursat") {
        const { g, h } = field;
        const missing = !g
          ? `add ${unknown}(x, 0) = … below it`
          : !h
            ? `add ${unknown}(0, t) = … below it`
            : "";
        // The two lines meet at (x₀, t₀), and there the data must agree.
        if (g && h) {
          const a = g.f(h.at);
          const b = h.f(g.at);
          if (Math.abs(a - b) > 1e-9 * (1 + Math.abs(a))) {
            this.statuses.set(field.row.id, {
              text: `The data disagree where the lines meet: ${unknown}(${h.at}, ${g.at}) is ${short(a)} on one and ${short(b)} on the other.`,
              error: true,
            });
            continue;
          }
        }
        field.base = `PDE · mixed derivative, a Goursat problem: ${unknown}_xt integrated in t and in x from the data on two lines${missing ? ` · ${missing}` : ""}`;
      } else
        field.base = `PDE · first order, ${field.pde.kind}, solved numerically along its characteristics${field.data ? "" : ` · add ${unknown}(${field.pde.names[0]}, 0) = … below it`}`;
      this.statuses.set(field.row.id, { text: field.base, error: false });
      this.queuePDEExact(field, cfg, definitions);
    }
  }

  /**
   * A second-order initial value problem's exact solution, after the draw.
   * As for a PDE, only a found one is kept.
   */
  private queueSecondOrderExact(
    ids: readonly string[],
    eq: Equation,
    x0: number,
    values: readonly number[],
    boundary?: { x: number; y: number }
  ) {
    const key = JSON.stringify([eq.latex, x0, values, boundary]);
    const [id] = ids;
    if (this.exact.get(id)?.key === key) return;
    const entry: { key: string; result?: Exact } = { key };
    for (const each of ids) this.exact.set(each, entry);
    this.exactQueue.push(() => {
      const { context } = this;
      if (this.exact.get(id) !== entry || !context) return;
      try {
        // Sliders, a = 3, stay letters: the answer is live in them, and
        // their values only choose the case and check it.
        const parameters: Record<string, number> = {};
        for (const [name, def] of context.definitions)
          if (!def.args.length && def.body.type === "Constant")
            parameters[name] = def.body.value;
        const residual = residualOf(
          context.cfg,
          eq,
          context.definitions,
          Object.keys(parameters)
        );
        if (!residual) throw new Error("no residual");
        const answer = solveSecondOrder(context.cfg, {
          parameters,
          residual,
          names: {
            x: eq.independent,
            y: eq.dependent,
            y1: derivativeSymbol(1),
            y2: derivativeSymbol(2),
          },
          x0,
          y0: values[0],
          y1: values[1],
          boundary,
        });
        entry.result = {
          ok: true,
          kind: "explicit",
          latex: logBarsForDesmos(
            `${eq.dependent}=${toLatex(context.cfg, answer.value)}`
          ),
          method: answer.method,
          checked: [x0, x0],
          unique: true,
        };
      } catch {
        for (const each of ids) this.exact.delete(each);
      }
    });
    this.runExactQueue();
  }

  /**
   * The PDE's exact solution, looked for after the draw like an ODE's. Only a
   * found one is kept: a PDE with no formula is the numerical solver's to
   * draw, and saying so on every row would be noise.
   */
  private queuePDEExact(
    field: PDEField,
    cfg: Config,
    definitions: Definitions
  ) {
    if (field.kind === "evolution" && field.system) return;
    const equation =
      field.kind === "evolution" ? field.ev.latex : field.pde.latex;
    const data = field.dataRows.map((r) => r.latex);
    if (field.kind === "evolution" && field.ev.inline)
      data.push(`${field.ev.unknown}\\left(x,0\\right)=${field.ev.inline}`);
    if (!data.length) return;
    const values: Record<string, number> = {};
    for (const [name, def] of definitions)
      if (!def.args.length) {
        const v = evaluate(def.body, {});
        if (Number.isFinite(v)) values[name] = v;
      }
    const key = JSON.stringify([equation, data, values]);
    const { id } = field.row;
    if (this.exact.get(id)?.key === key) return;
    const entry: { key: string; result?: Exact } = { key };
    this.exact.set(id, entry);
    this.exactQueue.push(() => {
      if (this.exact.get(id) !== entry) return;
      try {
        const answer = solvePDE(cfg, { equation, data, values });
        entry.result = {
          ok: true,
          kind: "explicit",
          latex: logBarsForDesmos(answer.latex),
          method: answer.method,
          checked: [0, 0],
          unique: true,
        };
      } catch {
        this.exact.delete(id);
      }
    });
    this.runExactQueue();
  }

  /** The view a row's line has chosen, or its kind's first. */
  viewOf(id: string, kind: keyof typeof VIEWS): string {
    const chosen = this.rowSettings(id).view;
    return chosen && (VIEWS[kind] as readonly string[]).includes(chosen)
      ? chosen
      : VIEWS[kind][0];
  }
  /** The view a row's line shows as chosen. */
  currentView(id: string): string | undefined {
    const views = this.viewsFor(id);
    if (!views) return undefined;
    const chosen = this.rowSettings(id).view;
    return chosen && views.includes(chosen) ? chosen : views[0];
  }
  /** Saved with the row, like the pencil's settings. */
  setView(id: string, view: string) {
    const views = this.viewsFor(id);
    this.changeRow(id, { view: view === views?.[0] ? undefined : view });
  }

  /** What a row changed from the plugin's settings, checked. */
  rowSettings(id: string): RowSettings {
    return validRowSettings(this.dsm.metadata?.getDsmItemModel(id)?.odeFields);
  }
  /** The settings a row draws with: the plugin's, then its own. */
  settingsFor(id: string): Resolved {
    return resolve(this.settings, this.rowSettings(id));
  }
  /**
   * Change a row's own settings; undefined puts one back to the default.
   * With `reset` the change replaces them all: {} removes every one.
   */
  changeRow(id: string, change: RowSettings, reset = false) {
    const next = reset
      ? validRowSettings(change)
      : withChange(this.settings, this.rowSettings(id), change);
    const odeFields = Object.keys(next).length ? { ...next } : undefined;
    const dispatch = () =>
      this.cc.dispatch({
        type: "dsm-manage-metadata-update-for-expr",
        id,
        obj: { odeFields },
      });
    // From a tap this is outside any dispatch; if not, after it.
    if (this.dispatching()) setTimeout(dispatch, 0);
    else dispatch();
  }

  /**
   * "Use for all": the row's own settings become the plugin's, so every row
   * without its own follows them, in every graph. The row then has only
   * what is its alone, its x range, pinned colours and view.
   */
  useAsDefaults(id: string) {
    const over = this.rowSettings(id);
    const rowOnly: RowSettings = {};
    for (const [key, value] of Object.entries(over)) {
      if ((ROW_ONLY as readonly string[]).includes(key))
        Object.assign(rowOnly, { [key]: value });
      else this.dsm.setPluginSetting("ode-fields", key, value);
    }
    this.changeRow(id, rowOnly, true);
  }

  /**
   * Field, curves or both. An implicit row's line has its own switch for
   * curves only, which is the same choice: one setting, shown in both.
   */
  showOf(id: string): Resolved["show"] {
    const field = this.fields.find((f) => f.row.id === id);
    if (
      field?.equation.kind === "bounded-implicit" &&
      this.viewOf(id, "implicit") === "Curve only"
    )
      return "curves";
    return this.settingsFor(id).show;
  }
  setShow(id: string, show: Resolved["show"]) {
    const field = this.fields.find((f) => f.row.id === id);
    if (field?.equation.kind === "bounded-implicit")
      this.changeRow(id, {
        show: show === "curves" ? undefined : show,
        view: show === "curves" ? "Curve only" : undefined,
      });
    else this.changeRow(id, { show });
  }

  /** Which menu the pencil opens for a row, if it has one. */
  menuKind(id: string): MenuKind | undefined {
    if (!this.statuses.has(id)) return undefined;
    const field = this.fields.find((f) => f.row.id === id);
    if (field)
      return field.equation.order === 1
        ? field.equation.kind === "bounded-implicit"
          ? "implicit"
          : "ode"
        : "ode-higher";
    if (this.systems.some((s) => s.rows[0].id === id)) return "system";
    const pde = this.pdes.find((p) => p.row.id === id);
    if (pde?.kind === "evolution")
      return pde.ev.timeOrder === 0
        ? "pde-steady"
        : pde.ev.dims === 2
          ? "pde-plane"
          : "pde-line";
    return undefined;
  }
  /** The row's number in the list, as Desmos shows it. */
  rowNumber(id: string): number {
    const index = this.calc.getExpressions().findIndex((e) => e.id === id);
    return index + 1;
  }
  /** Open or close the pencil's menu for a row, by its pencil. */
  toggleMenu(id: string, anchor: HTMLElement) {
    if (this.menu?.id === id) {
      this.closeMenu();
      return;
    }
    this.closeMenu();
    this.menu = new RowMenu(this, id, anchor);
  }
  closeMenu() {
    this.menu?.destroy();
    this.menu = undefined;
  }
  /** Whether a row's menu is open: its pencil shows pressed. */
  menuOpenFor(id: string) {
    return this.menu?.id === id;
  }
  /** The views a row offers, if it offers a choice. */
  viewsFor(id: string): readonly string[] | undefined {
    const field = this.fields.find((f) => f.row.id === id);
    if (field && field.equation.order === 2 && this.autonomous(field))
      return VIEWS.ode2;
    if (
      field?.equation.order === 1 &&
      field.equation.kind === "bounded-implicit"
    )
      return VIEWS.implicit;
    const pde = this.pdes.find((p) => p.row.id === id);
    if (pde?.kind === "evolution")
      return pde.ev.dims === 1 ? VIEWS.evolution : undefined;
    if (pde?.kind === "first" && pde.pde.names[1] === "t") return VIEWS.first;
    return undefined;
  }
  /** Whether a row offers adding a t slider: a time view and no t. */
  wantsSlider(id: string): boolean {
    const pde = this.pdes.find((p) => p.row.id === id);
    if (!pde || (pde.kind === "evolution" && pde.ev.timeOrder === 0))
      return false;
    // A Goursat row has one view: the curve at t.
    if (pde.kind === "goursat") return !this.context?.definitions.has("t");
    return (
      this.viewOf(id, pde.kind) === "Curve at t" &&
      !this.context?.definitions.has("t")
    );
  }
  addSlider() {
    const slider: Parameters<typeof this.calc.setExpression>[0] = {
      id: "ode-t-slider",
      latex: "t=0",
      sliderBounds: { min: "0", max: "5", step: "" },
    };
    this.calc.setExpression(slider);
  }

  /** x does not appear: then (y, y′) alone fixes y″, and the plane is exact. */
  private autonomous(field: Field): boolean {
    const eq = field.equation;
    if (eq.order !== 2) return false;
    for (const [y, v] of [
      [0.37, -0.81],
      [1.3, 0.6],
      [-0.9, 1.7],
    ]) {
      const a = eq.sample(0.41, [y, v]).values;
      const b = eq.sample(2.93, [y, v]).values;
      if (a.length !== b.length) return false;
      if (a.some((s, i) => Math.abs(s - b[i]) > 1e-12 * (1 + Math.abs(s))))
        return false;
    }
    return true;
  }

  /**
   * A second-order ODE with no x, drawn in its phase plane when its line says
   * so: (y, y′) moves by (y′, y″), a planar system, drawn as one with its
   * equilibria and cycles. Its starts are the initial values (y₀, y′₀).
   */
  private phasePlane(field: Field) {
    const { row, equation: eq } = field;
    if (
      this.viewOf(row.id, "ode2") !== "Phase plane" ||
      !this.autonomous(field)
    )
      return;
    this.phase.add(row.id);
    const prime = `${eq.dependent}′`;
    const system: PlanarSystem = {
      names: [eq.dependent, prime],
      f: (y, v) => {
        const roots = eq.sample(0, [y, v]).values;
        return [v, roots.length === 1 ? roots[0] : NaN];
      },
      autonomous: true,
    };
    const starts: SystemField["starts"] = field.inline
      .filter((s) => s.values.length === 2)
      .map((s) => ({ row, x: s.values[0], y: s.values[1] }));
    for (const { row: r, condition } of field.conditions) {
      if (condition.order !== 0) continue;
      const slope = field.conditions.find(
        (c) => c.condition.order === 1 && c.condition.at === condition.at
      );
      if (slope)
        starts.push({ row: r, x: condition.value, y: slope.condition.value });
    }
    this.systems.push({
      rows: [row, row],
      system,
      time: 0,
      starts,
      label: `Phase plane · ${eq.dependent} across, ${prime} up`,
    });
    this.statuses.set(row.id, {
      text: `Phase plane · ${eq.dependent} across, ${prime} up`,
      error: false,
    });
  }

  /**
   * Pairs derivative rows into planar systems, and returns the rows used.
   *
   * Two rows pair when one uses the other's variable, as in `x' = y`,
   * `y' = -x`, or when they are `x'` and `y'`: an `x'` row says x is a
   * function of time, so the pair is a system even uncoupled, like the
   * saddle `x' = x`, `y' = -y`. Alone, `y' = -x` is still a single ODE in
   * y(x).
   */
  private scanSystems(
    rows: Row[],
    latexOf: (row: Row) => string,
    split: Map<string, ReturnType<typeof splitStarts>>,
    cfg: Config,
    definitions: Definitions
  ): Set<string> {
    const used = new Set<string>();
    const candidates = rows.flatMap((row) => {
      // Spaces are meaningful: Desmos writes `\alpha x`, not `\alphax`.
      const latex = latexOf(row).trim();
      for (const re of DERIVATIVE) {
        const m = re.exec(latex);
        if (!m) continue;
        let mentions: Set<string>;
        try {
          mentions = identifiersOf(m[2], cfg);
        } catch {
          mentions = new Set();
        }
        return [{ row, name: m[1], rhs: m[2], mentions }];
      }
      return [];
    });
    for (let i = 0; i < candidates.length; i++) {
      const a = candidates[i];
      if (used.has(a.row.id)) continue;
      const b = candidates.find(
        (b, j) =>
          j > i &&
          !used.has(b.row.id) &&
          b.row.folderId === a.row.folderId &&
          b.name !== a.name &&
          (a.mentions.has(b.name) ||
            b.mentions.has(a.name) ||
            [a.name, b.name].sort().join() === "x,y")
      );
      if (!b) continue;
      used.add(a.row.id);
      used.add(b.row.id);
      this.owned.add(a.row.id);
      this.owned.add(b.row.id);
      // x is across and y up whatever their order; otherwise the first row's
      // variable is across.
      const [h, v] = b.name === "x" && a.name === "y" ? [b, a] : [a, b];
      const names: [string, string] = [h.name, v.name];
      const fail = (message: string) => {
        for (const row of [a.row, b.row])
          this.statuses.set(row.id, { text: message, error: true });
      };
      let system: PlanarSystem;
      try {
        const variables = [...names, "t"];
        const fh = compileExpression(
          h.rhs,
          cfg,
          variables,
          definitions,
          this.context!.degreeMode
        );
        const fv = compileExpression(
          v.rhs,
          cfg,
          variables,
          definitions,
          this.context!.degreeMode
        );
        const env: Record<string, number> = {};
        system = {
          names,
          f: (x, y, t) => {
            env[names[0]] = x;
            env[names[1]] = y;
            env.t = t;
            return [fh(env), fv(env)];
          },
          autonomous: !a.mentions.has("t") && !b.mentions.has("t"),
        };
      } catch (error) {
        fail(error instanceof Error ? error.message : "Could not read it.");
        continue;
      }
      let time = 0;
      if (!system.autonomous && definitions.get("t")?.args.length === 0)
        try {
          time = constantOf("t", cfg, definitions);
        } catch {
          /* An unusable t slider leaves the field at t = 0. */
        }
      const field: SystemField = {
        rows: [a.row, b.row],
        system,
        time,
        starts: [],
      };
      let startError: string | undefined;
      for (const row of field.rows)
        for (const entries of split.get(row.id)!.starts) {
          if (entries.length !== 2) {
            startError = `A system starts from a point {${names[0]}, ${names[1]}}, such as {1, 0}.`;
            continue;
          }
          try {
            const [x, y] = entries.map((e) => constantOf(e, cfg, definitions));
            field.starts.push({ row, x, y });
          } catch (error) {
            startError =
              error instanceof Error ? error.message : "Not a number.";
          }
        }
      this.systems.push(field);
      const what = `System in t · ${names[0]} across, ${names[1]} up`;
      const when = system.autonomous
        ? ""
        : ` · field drawn at t = ${short(time)}`;
      for (const row of field.rows)
        this.statuses.set(row.id, {
          text: startError ?? `${what}${when}`,
          error: startError !== undefined,
        });
    }
    return used;
  }

  private requestDraw() {
    if (!this.active || this.frame !== undefined) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      this.draw();
    });
  }
  private mount() {
    const graph = document.querySelector<HTMLCanvasElement>(
      "canvas.dcg-graph-inner"
    );
    if (!graph?.parentElement) return;
    if (this.canvas?.parentElement === graph.parentElement) return;
    this.canvas?.remove();
    this.observer?.disconnect();
    this.unhover();
    this.canvas = document.createElement("canvas");
    this.canvas.className = "dsm-ode-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    graph.parentElement.append(this.canvas);
    this.observer = new ResizeObserver(() => this.requestDraw());
    this.observer.observe(graph.parentElement);
    // The canvas lets every pointer event through to Desmos, and Desmos's
    // own layers over the graph are not inside the canvas's parent, so the
    // pointer is watched on the document, without catching anything.
    this.hoverTarget = document;
    document.addEventListener("pointermove", this.onPointerMove, {
      capture: true,
      passive: true,
    });
  }
  private unhover() {
    this.hoverTarget?.removeEventListener("pointermove", this.onPointerMove, {
      capture: true,
    });
    this.hoverTarget = undefined;
    this.hovered = undefined;
  }
  private readonly onPointerMove = (e: PointerEvent) => {
    const rect = this.canvas?.getBoundingClientRect();
    if (!rect) return;
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    this.pointer = [px, py];
    const inside = px >= 0 && py >= 0 && px <= rect.width && py <= rect.height;
    const hit = inside ? this.featureAt(px, py) : undefined;
    const same =
      hit && this.hovered
        ? sameFeature(hit, this.hovered)
        : hit === this.hovered;
    if (!same) {
      this.hovered = hit;
      this.requestDraw();
    }
  };
  /** The labelled feature under the pointer: equilibria first, then cycles. */
  featureAt(px: number, py: number): Feature | undefined {
    let best: Feature | undefined;
    let bestDistance = Infinity;
    for (const feature of this.features) {
      const { points } = feature;
      let d = Infinity;
      if (points.length === 1)
        d = Math.hypot(points[0][0] - px, points[0][1] - py) - 4;
      else
        for (let i = 1; i < points.length; i++)
          d = Math.min(d, segmentDistance(points[i - 1], points[i], px, py));
      if (d < 8 && d < bestDistance) {
        best = feature;
        bestDistance = d;
      }
    }
    return best;
  }

  /** The 3D calculator's box: its view's x, y and z ranges. */
  private box3D(): Box {
    const settings = this.calc.settings as unknown as Record<string, unknown>;
    const range = (lo: string, hi: string): [number, number] => {
      const a = Number(settings[lo]);
      const b = Number(settings[hi]);
      return Number.isFinite(a) && Number.isFinite(b) && b > a
        ? [a, b]
        : [-10, 10];
    };
    const view = (
      this.calc as unknown as {
        graphpaperBounds?: {
          mathCoordinates?: {
            left: number;
            right: number;
            bottom: number;
            top: number;
          };
        };
      }
    ).graphpaperBounds?.mathCoordinates;
    return {
      x:
        view && view.right > view.left
          ? [view.left, view.right]
          : range("xmin", "xmax"),
      y:
        view && view.top > view.bottom
          ? [view.bottom, view.top]
          : range("ymin", "ymax"),
      z: range("zmin", "zmax"),
    };
  }

  /**
   * On /3d: each row's picture as Desmos rows of its own, rebuilt only when
   * the rows, the box or the t slider change.
   */
  private draw3D() {
    const box = this.box3D();
    const t = this.sliderT();
    const key = JSON.stringify([this.signature, box, t]);
    if (key === this.key3d) return;
    this.key3d = key;
    const out: Row3D[] = [];
    const prefix = (rows: Row3D[]) =>
      rows.map((r) => ({ ...r, id: `ode3d-${r.id}` }));
    this.fields.forEach((field, i) => {
      const { row, equation: eq } = field;
      if (row.hidden) return;
      if (eq.order !== 2) {
        this.statuses.set(row.id, {
          text: `Order ${eq.order} ODE · the 3D calculator draws second-order equations, as arrows in (x, ${eq.dependent}, ${eq.dependent}′); slope fields are drawn on the 2D calculator`,
          error: false,
        });
        return;
      }
      const starts = field.inline.map((s) => ({ at: s.at, values: s.values }));
      for (const { condition } of field.conditions) {
        if (condition.order !== 0) continue;
        const slope = field.conditions.find(
          (c) => c.condition.order === 1 && c.condition.at === condition.at
        );
        if (slope)
          starts.push({
            at: condition.at,
            values: [condition.value, slope.condition.value],
          });
      }
      out.push(...prefix(secondOrder3D(`o${i}`, eq, starts, row.color, box)));
      const d = eq.dependent;
      this.statuses.set(row.id, {
        text: `3D direction field · arrows (1, ${d}′, ${d}″) at (x, ${d}, z = ${d}′)${
          starts.length
            ? ` · ${starts.length} solution${starts.length > 1 ? "s" : ""}, numerical`
            : ` · add ${d}(a) and ${d}′(a) to draw a solution`
        }`,
        error: false,
      });
    });
    // A system's members share one run per draw; each draws its unknown.
    const runs = new Map<string, Run>();
    this.pdes.forEach((field, i) => {
      const status = this.statuses.get(field.row.id);
      if (field.row.hidden || status?.error) return;
      if (field.kind === "evolution") {
        const members = field.system?.members;
        if (members?.some((f) => !f.data.initial && f.ev.timeOrder)) return;
        if (!field.data.initial && field.ev.timeOrder) return;
        const { rows, note } = evolution3D(
          `p${i}`,
          field.ev,
          field.data,
          field.row.color,
          box,
          t,
          members && {
            evs: members.map((f) => f.ev),
            datas: members.map((f) => f.data),
            c: members.indexOf(field),
            runs,
          }
        );
        out.push(...prefix(rows));
        this.statuses.set(field.row.id, {
          text: `${field.base ?? "PDE"} · ${note}`,
          error: false,
        });
      } else if (field.kind === "first" && field.data) {
        out.push(
          ...prefix(characteristics3D(`p${i}`, field.pde, field.data, box))
        );
        this.statuses.set(field.row.id, {
          text: `${field.base ?? "PDE"} · each characteristic at the height of the ${field.pde.unknown} it carries`,
          error: false,
        });
      }
    });
    const ids = new Set(out.map((r) => r.id));
    const stale = [...this.helpers3d].filter((id) => !ids.has(id));
    if (stale.length) this.calc.removeExpressions(stale.map((id) => ({ id })));
    if (out.length)
      this.calc.setExpressions(
        out as unknown as Parameters<typeof this.calc.setExpressions>[0]
      );
    this.helpers3d = ids;
    this.cc.updateViews();
  }

  private draw() {
    if (this.cc.is3dProduct()) {
      this.draw3D();
      return;
    }
    const started = performance.now();
    if (!this.owned.size) {
      this.unhover();
      this.canvas?.remove();
      this.canvas = undefined;
      return;
    }
    this.mount();
    const { canvas } = this;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const view = this.cc.getViewState();
    if (
      view.xAxisScale === "logarithmic" ||
      view.yAxisScale === "logarithmic"
    ) {
      for (const field of this.fields)
        this.statuses.set(field.row.id, {
          text: "ODE Fields currently requires linear graph axes.",
          error: true,
        });
      return;
    }
    const b = this.calc.graphpaperBounds.mathCoordinates;
    const sx = width / (b.right - b.left);
    const sy = height / (b.top - b.bottom);
    const X = (x: number) => (x - b.left) * sx;
    const Y = (y: number) => (b.top - y) * sy;
    this.diagnostics = {
      fields: this.fields.length + this.systems.length + this.pdes.length,
      segments: 0,
      curves: 0,
      traceReasons: [],
      renderMilliseconds: 0,
      systems: [],
    };
    this.features = [];
    // Increasing spacing on very large screens bounds total work without
    // changing slopes. It was 1600 marks, which floored the spacing near
    // 21 px on a laptop whatever the setting said.
    const spacingOf = (s: Resolved) =>
      Math.max(s.spacing, Math.sqrt((width * height) / MAX_MARKS));
    const halfOf = (s: Resolved) => Math.min(s.length, spacingOf(s) * 0.8) / 2;
    let samplingLeft = false;
    const sampleStart = performance.now();
    for (const field of this.fields) {
      if (field.row.hidden || this.phase.has(field.row.id)) continue;
      if (performance.now() - started > 250) {
        this.statuses.set(field.row.id, {
          text: "Render budget reached · hide other ODEs or increase segment spacing",
          error: true,
        });
        continue;
      }
      const eq = field.equation;
      const s = this.settingsFor(field.row.id);
      const spacing = spacingOf(s);
      const half = halfOf(s);
      ctx.lineWidth = s.lineWidth;
      let undefinedCount = 0;
      let degenerateCount = 0;
      let unresolvedCount = 0;
      const status = this.statuses.get(field.row.id)!;
      const show = this.showOf(field.row.id);
      const curveOnly = eq.order === 1 && show === "curves";
      const fieldOnly = eq.order === 1 && show === "field";
      if (curveOnly) {
        if (!status.error)
          status.text = `${eq.kind === "bounded-implicit" ? "Implicit ODE · the curves only, each slope found from the last" : "ODE · the curves only, no field"}${
            field.inline.length ||
            field.conditions.some(
              (c) => !c.row.hidden && c.condition.order === 0
            )
              ? ""
              : ` · add ${eq.dependent}(0) = … below it`
          }`;
      } else if (eq.order === 1) {
        const marks: Mark[] = [];
        // The grid is fixed to the graph: cell (i, j) is centred on
        // ((i + ½)dx, (j + ½)dy) whatever is on screen.
        const dx = spacing / sx;
        const dy = spacing / sy;
        const scale = `${dx.toPrecision(12)},${dy.toPrecision(12)}`;
        let cache = this.slopes.get(field);
        if (!cache || cache.scale !== scale || cache.cells.size > CACHE_CELLS) {
          cache = { scale, cells: new Map() };
          this.slopes.set(field, cache);
        }
        const i0 = Math.floor(b.left / dx - 0.5);
        const i1 = Math.ceil(b.right / dx);
        const j0 = Math.floor(b.bottom / dy - 0.5);
        const j1 = Math.ceil(b.top / dy);
        for (let i = i0; i <= i1; i++)
          for (let j = j0; j <= j1; j++) {
            const x = (i + 0.5) * dx;
            const y = (j + 0.5) * dy;
            const px = (x - b.left) * sx;
            const py = (b.top - y) * sy;
            if (px < 0 || px > width || py < 0 || py > height) continue;
            // Cantor-free key: i and j stay well inside ±2^25.
            const key = (i + 33554432) * 67108864 + (j + 33554432);
            let roots = cache.cells.get(key);
            if (roots === undefined) {
              if (performance.now() - sampleStart > SAMPLE_BUDGET_MS) {
                // The rest is sampled over the next frames.
                samplingLeft = true;
                continue;
              }
              roots = eq.sample(x, [y]);
              cache.cells.set(key, roots);
            }
            if (roots.status === "all") degenerateCount++;
            if (roots.status === "unresolved") unresolvedCount++;
            if (!roots.values.length) undefinedCount++;
            for (const slope of roots.values) {
              const angle = Math.atan2(-sy * slope, sx);
              // A single equation has no speed; its steepness stands in.
              marks.push({
                px,
                py,
                ux: Math.cos(angle),
                uy: Math.sin(angle),
                speed: Math.hypot(1, slope),
              });
            }
          }
        this.drawMarks(ctx, marks, field.row.color, half, false, s);
        if (!status.error)
          status.text = samplingLeft
            ? "ODE · filling in the slope field"
            : eq.kind === "bounded-implicit"
              ? `Implicit ODE · incomplete slope search within ±${s.slopeLimit}`
              : unresolvedCount
                ? "ODE · some slopes could not be resolved numerically"
                : degenerateCount
                  ? "ODE · undetermined directions omitted"
                  : undefinedCount
                    ? "ODE · points without a defined real slope omitted"
                    : `ODE · ${eq.independent}, ${eq.dependent} slope field`;
      } else if (!status.error)
        // Starts in the row or initial-value rows below it both draw curves.
        status.text =
          field.inline.length ||
          field.conditions.some((c) => !c.row.hidden && c.condition.order === 0)
            ? `Order ${eq.order} ODE`
            : `Order ${eq.order} · add ${eq.order} initial values to draw a curve`;
      ctx.globalAlpha = 1;
      if (fieldOnly) {
        if (!status.error) status.text += " · the field only, no curves";
        continue;
      }
      for (const { row, condition } of field.conditions) {
        if (row.hidden || condition.order !== 0) continue;
        if (performance.now() - started > 250) {
          this.statuses.set(row.id, {
            text: "Curve budget reached · hide other initial values",
            error: true,
          });
          continue;
        }
        // Orders 0…n at this point; a missing y′ can come from y⁽ⁿ⁾.
        const known: (number | undefined)[] = [condition.value];
        const linked = [row.id];
        let valid = true;
        for (let order = 1; order <= eq.order; order++) {
          const matches = field.conditions.filter(
            (c) =>
              !c.row.hidden &&
              c.condition.order === order &&
              c.condition.at === condition.at
          );
          if (matches.length > 1) valid = false;
          known.push(matches[0]?.condition.value);
          if (matches.length === 1) linked.push(matches[0].row.id);
        }
        let values = valid
          ? completeValues(eq, condition.at, known)
          : undefined;
        // Two values y(x₀), y(x₁) and no slope: a boundary value problem,
        // drawn from the first by the slope that reaches the second.
        let boundary: { x: number; y: number } | undefined;
        const ends = field.conditions.filter(
          (c) => !c.row.hidden && c.condition.order === 0
        );
        if (
          !values &&
          valid &&
          eq.order === 2 &&
          ends.length === 2 &&
          ends[0].condition.at !== ends[1].condition.at &&
          !field.conditions.some((c) => !c.row.hidden && c.condition.order > 0)
        ) {
          const [first, other] = ends;
          if (first.row.id !== row.id) {
            this.statuses.set(row.id, {
              text: "Boundary value · the curve is drawn from the other one",
              error: false,
            });
            continue;
          }
          const slope = shootSlope(
            eq,
            condition.at,
            condition.value,
            other.condition.at,
            other.condition.value
          );
          if (slope === undefined) {
            this.statuses.set(row.id, {
              text: "No single solution meets both boundary values: none, or infinitely many",
              error: true,
            });
            continue;
          }
          values = [condition.value, slope];
          boundary = { x: other.condition.at, y: other.condition.value };
          linked.push(other.row.id);
        }
        if (!values) {
          this.statuses.set(row.id, {
            text: `Needs derivatives through order ${eq.order - 1} at this point.`,
            error: true,
          });
          continue;
        }
        const outcome = this.drawCurve(
          ctx,
          X,
          Y,
          b,
          eq,
          row.id,
          row.color,
          condition.at,
          values,
          s
        );
        this.statuses.set(row.id, outcome);
        if (outcome.cached && eq.order === 1)
          this.queueExact(row.id, eq, condition, outcome.cached);
        else if (
          eq.order === 1 &&
          eq.implicitSlope &&
          outcome.traces?.branches.length === 2
        )
          // Two slopes, as (y′)² = 4y has: the answer given is the principal
          // root's branch, y′ = +√…, the one with the larger slope.
          this.queueExact(
            row.id,
            eq,
            condition,
            outcome.traces,
            largestSlope(eq.sample(condition.at, [condition.value]).values)
          );
        else if (eq.order === 2)
          // The equation's own row shows it too, when this is its one curve.
          this.queueSecondOrderExact(
            field.conditions.length === eq.order
              ? [...linked, field.row.id]
              : linked,
            eq,
            condition.at,
            values,
            boundary
          );
      }
      if (status.error) continue;
      // Starts typed in the row itself: their outcome joins the row's own.
      const outcomes = field.inline.map((start, k) =>
        this.drawCurve(
          ctx,
          X,
          Y,
          b,
          eq,
          `${field.row.id}#${k}`,
          field.row.color,
          start.at,
          start.values,
          s
        )
      );
      const failed = outcomes.find((o) => o.error);
      if (failed) {
        this.statuses.set(field.row.id, failed);
      } else if (outcomes.length) {
        status.text =
          outcomes.length === 1
            ? `${status.text} · ${outcomes[0].text}`
            : `${status.text} · ${outcomes.length} curves`;
        const only = outcomes[0].cached;
        if (outcomes.length === 1 && only && eq.order === 1)
          this.queueExact(field.row.id, eq, field.inline[0].condition, only);
      }
    }
    for (const field of this.pdes)
      if (!field.row.hidden) this.drawPDE(ctx, field, b, width, height);
    for (const field of this.systems) {
      const s = this.settingsFor(field.rows[0].id);
      this.drawSystem(ctx, field, b, halfOf(s), s);
    }
    this.drawHover(ctx, width, height);
    this.diagnostics.renderMilliseconds = performance.now() - started;
    // Cells not sampled yet in this frame: the next frame does more of them,
    // so a dense or implicit field appears over a few frames instead of the
    // page freezing until all of it is done.
    if (samplingLeft) this.requestDraw();
  }

  /**
   * Field marks, of one length unless the speed options say otherwise.
   *
   * Rafael's choice (2026-12-04): plain slope marks of one length by default;
   * length and shade by speed, and arrows, are options. Speed is ranked on a
   * log scale between this view's 10th and 90th percentiles, because a
   * field's speed spans decades: the triple rings go as r⁶.
   */
  private drawMarks(
    ctx: CanvasRenderingContext2D,
    marks: Mark[],
    color: string,
    half: number,
    arrows: boolean,
    s: Resolved
  ) {
    const { speedLength, speedColor, opacity } = s;
    const speeds = marks
      .map((m) => m.speed)
      .filter((s) => s > 0 && Number.isFinite(s))
      .sort((p, q) => p - q);
    const lo = speeds[Math.floor(0.1 * (speeds.length - 1))];
    const hi = speeds[Math.floor(0.9 * (speeds.length - 1))];
    const level = (s: number) =>
      !(s > 0)
        ? 0
        : !(hi > lo)
          ? 1
          : Math.min(1, Math.max(0, Math.log(s / lo) / Math.log(hi / lo)));
    // Eight shades, each stroked once: a stroke per mark would be slow.
    const bins: number[][] = Array.from({ length: 8 }, () => []);
    for (const m of marks) {
      const l = level(m.speed);
      const len = half * (speedLength ? 0.25 + 0.75 * l : 1);
      const lines = bins[speedColor ? Math.round(l * 7) : 7];
      const tx = m.px + m.ux * len;
      const ty = m.py + m.uy * len;
      lines.push(m.px - m.ux * len, m.py - m.uy * len, tx, ty);
      if (arrows) {
        const head = Math.min(5, len * 0.8);
        for (const turn of [0.45, -0.45]) {
          const c = Math.cos(turn);
          const s = Math.sin(turn);
          lines.push(
            tx,
            ty,
            tx - head * (m.ux * c - m.uy * s),
            ty - head * (m.ux * s + m.uy * c)
          );
        }
      }
      this.diagnostics.segments++;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = s.lineWidth;
    bins.forEach((lines, i) => {
      if (!lines.length) return;
      ctx.globalAlpha = opacity * (speedColor ? 0.15 + (0.85 * i) / 7 : 1);
      ctx.beginPath();
      for (let k = 0; k < lines.length; k += 4) {
        ctx.moveTo(lines[k], lines[k + 1]);
        ctx.lineTo(lines[k + 2], lines[k + 3]);
      }
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  /** One start's curves for a single ODE, and what the row should say. */
  private drawCurve(
    ctx: CanvasRenderingContext2D,
    X: (x: number) => number,
    Y: (y: number) => number,
    b: Bounds,
    eq: Equation,
    id: string,
    color: string,
    at: number,
    values: number[],
    s: Resolved
  ): Status & { cached?: CachedTraces; traces?: CachedTraces } {
    const initialRoots = eq.sample(at, values);
    if (!initialRoots.values.length && !this.startsVertical(eq, at, values, s))
      return {
        text: "No isolated real direction at this initial point.",
        error: true,
      };
    const cached = this.tracesFor(id, eq, at, values, b, s);
    const reasons: string[] = [];
    const ends: { reason: string; x: number; y: number }[] = [];
    (cached.drawn ?? cached.branches).forEach((halves, branch) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = s.curveWidth;
      ctx.setLineDash(branch ? [7, 4] : []);
      for (const trace of halves) {
        this.diagnostics.traceReasons.push(trace.reason);
        // Leaving the screen by a thousand screen heights is where the
        // trace was told to stop, not a failure of the solution: the
        // draft reported it as "curve stopped".
        if (trace.reason !== "growth-limit") reasons.push(trace.reason);
        const end = trace.points[trace.points.length - 1];
        ends.push({ reason: trace.reason, x: end.x, y: end.state[0] });
        ctx.beginPath();
        trace.points.forEach((point, i) =>
          i
            ? ctx.lineTo(X(point.x), Y(point.state[0]))
            : ctx.moveTo(X(point.x), Y(point.state[0]))
        );
        ctx.stroke();
      }
      this.diagnostics.curves++;
    });
    ctx.setLineDash([]);
    // A cusp, or where two slopes meet, is a place on the curve, not a
    // failure: marked with a ring.
    ctx.lineWidth = 2;
    for (const end of ends)
      if (end.reason === "cusp" || end.reason === "slopes-meet") {
        ctx.beginPath();
        ctx.arc(X(end.x), Y(end.y), 5, 0, 2 * Math.PI);
        ctx.stroke();
      }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(X(at), Y(values[0]), 4, 0, 2 * Math.PI);
    ctx.fill();
    // Closing up and leaving the traced area are where an integral curve
    // is meant to end. An integral curve winding onto a cycle never closes
    // exactly, so it runs until its step budget, which is an expected end
    // for it too.
    const normal = cached.drawn
      ? ["complete", "closed", "left-view", "step-limit", "equilibrium"]
      : ["complete"];
    const stopped = reasons.find((r) => !normal.includes(r));
    const closed = reasons.includes("closed");
    const settles = reasons.includes("equilibrium");
    const end = ends.find((e) => e.reason === stopped);
    const where = end ? `(${short(end.x)}, ${short(end.y)})` : "";
    const stops: Record<string, string> = {
      cusp: `Curve ends at a cusp at ${where}: two slopes meet and the solution turns back, so y(x) stops there`,
      "slopes-meet": `Curve stops at ${where}, where two slopes meet: more than one solution goes on from there, so none is assumed`,
      vertical: `Curve stops at ${where}, where its slope passes ±${s.slopeLimit}`,
      domain: `Curve stops at ${where}: no real slope past there`,
      "step-underflow": `Curve stops at ${where}: the steps shrank to nothing there`,
      "time-limit": `Curve stopped at ${where}: out of time, not a property of the solution`,
      "step-limit": `Curve stopped at ${where}: out of steps, not a property of the solution`,
    };
    return {
      text: stopped
        ? stopped === "cusp" || stopped === "slopes-meet"
          ? stops[stopped]
          : `${stops[stopped] ?? `Curve stopped: ${stopped.replace(/-/g, " ")}`} · no continuation assumed`
        : cached.drawn
          ? `Integral curve${closed ? ", a closed loop" : settles ? ", ending at an equilibrium" : ""} · followed through vertical tangents, where y is not a function of x`
          : cached.branches.length > 1
            ? "Numerical curves · separate slope branches"
            : "Numerical solution · uniqueness not certified",
      error: false,
      cached: cached.branches.length === 1 ? cached : undefined,
      traces: cached,
    };
  }

  /**
   * A planar system: its field, its trajectories with time's direction, and
   * once found, its equilibria and cycles, labelled on hover.
   */
  private drawSystem(
    ctx: CanvasRenderingContext2D,
    field: SystemField,
    b: Bounds,
    half: number,
    s: Resolved
  ) {
    const [first] = field.rows;
    if (field.rows.every((r) => r.hidden)) return;
    const { canvas } = ctx;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const sx = width / (b.right - b.left);
    const sy = height / (b.top - b.bottom);
    const X = (x: number) => (x - b.left) * sx;
    const Y = (y: number) => (b.top - y) * sy;
    const { system, time } = field;
    const spacing = Math.max(s.spacing, Math.sqrt((width * height) / 1600));
    const marks: Mark[] = [];
    for (let px = spacing / 2; px < width; px += spacing)
      for (let py = spacing / 2; py < height; py += spacing) {
        const [u, v] = system.f(b.left + px / sx, b.top - py / sy, time);
        const su = sx * u;
        const sv = -sy * v;
        const screen = Math.hypot(su, sv);
        if (!(screen > 0) || !Number.isFinite(screen)) continue;
        marks.push({
          px,
          py,
          ux: su / screen,
          uy: sv / screen,
          speed: Math.hypot(u, v),
        });
      }
    if (!first.hidden && s.show !== "curves")
      this.drawMarks(ctx, marks, first.color, half, s.marks === "arrows", s);

    // Trajectories: the future solid with heads along it, the past lighter.
    const w = b.right - b.left;
    const h = b.top - b.bottom;
    const region = {
      left: b.left - w,
      right: b.right + w,
      bottom: b.bottom - h,
      top: b.top + h,
    };
    const trajectories: Trajectory[] = [];
    const stops: string[] = [];
    field.starts.forEach((start, k) => {
      if (start.row.hidden) return;
      const id = `${field.rows[0].id}~${k}`;
      const key = JSON.stringify([
        this.signature,
        s.tolerance,
        start.x,
        start.y,
        Math.round(Math.log2(w)),
        Math.round(Math.log2(h)),
      ]);
      let cached = this.trajectories.get(id);
      if (
        cached?.key !== key ||
        cached.region.left > b.left ||
        cached.region.right < b.right ||
        cached.region.bottom > b.bottom ||
        cached.region.top < b.top
      ) {
        cached = {
          key,
          region,
          traj: trajectory(
            system,
            start.x,
            start.y,
            0,
            b,
            region,
            10 ** -s.tolerance
          ),
        };
        this.trajectories.set(id, cached);
      }
      const { traj } = cached;
      trajectories.push(traj);
      for (const end of [traj.forwardEnd, traj.backwardEnd])
        if (!["complete", "domain", "step-limit"].includes(end))
          stops.push(end);
      // Field only: the trajectories are still followed, for the cycles
      // they find, but not drawn.
      if (s.show === "field") return;
      const line = (points: { x: number; y: number }[]) => {
        ctx.beginPath();
        points.forEach((p, i) =>
          i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))
        );
        ctx.stroke();
      };
      ctx.strokeStyle = start.row.color;
      ctx.fillStyle = start.row.color;
      ctx.lineWidth = s.curveWidth;
      // Choice 4 was left to me: the past is drawn, lighter, so a whole orbit
      // shows while the way time runs stays plain.
      ctx.globalAlpha = 0.35;
      line(traj.backward);
      ctx.globalAlpha = 1;
      line(traj.forward);
      this.arrowheads(
        ctx,
        traj.forward.map((p) => [X(p.x), Y(p.y)])
      );
      ctx.beginPath();
      ctx.arc(X(start.x), Y(start.y), 4, 0, 2 * Math.PI);
      ctx.fill();
      this.diagnostics.curves++;
    });

    // Equilibria and cycles: from the last finished analysis, while a new
    // one for this view waits for the panning to stop.
    const { id } = first;
    const key = JSON.stringify([
      this.signature,
      Math.round(Math.log2(w)),
      Math.round(Math.log2(h)),
      Math.round((4 * b.left) / w),
      Math.round((4 * b.bottom) / h),
      [...this.trajectories.entries()]
        .filter(([k]) => k.startsWith(`${id}~`))
        .map(([, c]) => c.key),
    ]);
    let analysis = this.analyses.get(id);
    if (analysis?.key !== key) {
      const area = {
        left: b.left - w / 4,
        right: b.right + w / 4,
        bottom: b.bottom - h / 4,
        top: b.top + h / 4,
      };
      const view = { ...b };
      const next: Analysis = {
        key,
        equilibria: analysis?.equilibria,
        cycles: analysis?.cycles,
      };
      next.run = () => {
        next.run = undefined;
        next.equilibria = equilibria(system, area);
        const cycles: Cycle[] = [];
        const scale = Math.hypot(w, h);
        for (const traj of trajectories)
          for (const c of cyclesOf(system, traj, view))
            if (!cycles.some((d) => sameCycle(d.points, c.points, scale)))
              cycles.push(c);
        next.cycles = cycles;
      };
      analysis = next;
      this.analyses.set(id, next);
      this.scheduleAnalysis();
    }
    const found = analysis.equilibria ?? [];
    const cycles = analysis.cycles ?? [];
    for (const cycle of cycles) {
      const points = cycle.points.map(
        ([x, y]) => [X(x), Y(y)] as [number, number]
      );
      ctx.strokeStyle = first.color;
      ctx.lineWidth = 3;
      ctx.setLineDash(
        cycle.stability === "repelling"
          ? [8, 5]
          : cycle.stability === "semi-stable"
            ? [2, 4]
            : []
      );
      ctx.beginPath();
      points.forEach(([px, py], i) =>
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)
      );
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      this.features.push({
        points: [...points, points[0]],
        lines: [
          `${cycle.stability[0].toUpperCase()}${cycle.stability.slice(1)} cycle`,
          `period ${short(cycle.period)}`,
        ],
      });
    }
    for (const e of found) {
      if (e.x < b.left || e.x > b.right || e.y < b.bottom || e.y > b.top)
        continue;
      this.equilibriumMarker(ctx, X(e.x), Y(e.y), e.kind, first.color);
      this.features.push({
        points: [[X(e.x), Y(e.y)]],
        lines: [
          `${e.kind[0].toUpperCase()}${e.kind.slice(1)} at (${short(e.x)}, ${short(e.y)})`,
          e.decidedBy === "linearisation"
            ? e.eigen
            : `${e.eigen} · decided by trajectories nearby`,
        ],
      });
    }
    this.diagnostics.systems.push({
      names: system.names,
      trajectories: trajectories.length,
      equilibria: found.map(({ x, y, kind }) => ({ x, y, kind })),
      cycles: cycles.map(({ period, stability }) => ({ period, stability })),
    });
    const base = this.statuses.get(first.id);
    if (base && !base.error) {
      const parts = [
        field.label ??
          `System in t · ${system.names[0]} across, ${system.names[1]} up`,
      ];
      if (!system.autonomous)
        parts.push(`field drawn at t = ${short(field.time)}`);
      if (stops.length)
        parts.push(
          `a trajectory stopped: ${stops[0].replace(/-/g, " ")} · no continuation assumed`
        );
      if (analysis.equilibria) {
        const n = found.length;
        const m = cycles.length;
        const counts = [
          n ? `${n} equilibri${n === 1 ? "um" : "a"}` : "",
          m ? `${m} cycle${m === 1 ? "" : "s"}` : "",
        ].filter(Boolean);
        if (counts.length)
          parts.push(`${counts.join(", ")}; hover a marker to name it`);
      } else if (system.autonomous) parts.push("looking for equilibria");
      for (const row of field.rows)
        this.statuses.set(row.id, { text: parts.join(" · "), error: false });
    }
  }

  /** The t slider's value, when the graph has one. */
  private sliderT(): number | undefined {
    const { context } = this;
    if (!context || context.definitions.get("t")?.args.length !== 0)
      return undefined;
    try {
      return constantOf("t", context.cfg, context.definitions);
    } catch {
      return undefined;
    }
  }

  private drawPDE(
    ctx: CanvasRenderingContext2D,
    field: PDEField,
    b: Bounds,
    width: number,
    height: number
  ) {
    const status = this.statuses.get(field.row.id);
    if (!status || status.error) return;
    if (field.kind === "first") {
      this.drawCharacteristics(ctx, field, b, width, height);
      return;
    }
    if (field.kind === "goursat") {
      this.drawGoursat(ctx, field, b, width, height);
      return;
    }
    const { row, ev, data } = field;
    const members = field.system?.members ?? [field];
    const c = members.indexOf(field);
    const [lead] = members;
    if (ev.timeOrder && members.some((f) => !f.data.initial)) return;
    const view = this.viewOf(row.id, "evolution");
    const s = this.settingsFor(row.id);
    const tSlider = this.sliderT();
    const w = b.right - b.left;
    const h = b.top - b.bottom;
    const sx = width / w;
    const sy = height / h;
    const X = (x: number) => (x - b.left) * sx;
    const Y = (y: number) => (b.top - y) * sy;
    // Edges given fence the region. An open line runs a screen-width past
    // each side, where nothing yet has arrived; an open plane is the screen,
    // rounded so a small pan keeps the solution.
    const unit = 2 ** Math.round(Math.log2(w));
    const round = (lo: number, hi: number): [number, number] => [
      Math.floor(lo / unit) * unit,
      Math.ceil(hi / unit) * unit,
    ];
    // Waves leave through open edges: a layer half the margin deep takes
    // them out past the screen. The plane then runs a quarter screen past
    // each side for it; diffusion alone keeps the screen.
    const evs = members.map((f) => f.ev);
    const waves = ev.timeOrder !== 0 && systemCarriesWaves(evs);
    const m = ev.dims === 2 && waves ? 0.25 : 0;
    const fallback: { x: [number, number]; y: [number, number] } =
      ev.dims === 1
        ? { x: round(b.left - w, b.right + w), y: [0, 0] }
        : {
            x: round(b.left - m * w, b.right + m * w),
            y: round(b.bottom - m * h, b.top + m * h),
          };
    const sponge = waves
      ? ev.dims === 1
        ? w / 2
        : m * Math.min(w, h)
      : undefined;
    const domains = (
      field.system
        ? systemDomains(
            members.map((f) => f.data),
            ev.dims,
            fallback
          )
        : [domainOf(data, ev.dims, fallback)]
    ).map((d) => ({ ...d, sponge }));
    const domain = domains[c];
    const steady = ev.timeOrder === 0;
    const needed = steady
      ? 0
      : view === "x–t heatmap" && ev.dims === 1
        ? Math.max(0, b.top)
        : Math.max(0, tSlider ?? 0);
    const every = steady
      ? 0
      : 2 ** Math.ceil(Math.log2(Math.max(1, needed) / 256));
    // A system steps as its first row's Solving setting says.
    const { solver } = this.settingsFor(lead.row.id);
    const key = JSON.stringify([this.dataSignature, domains, every, solver]);
    let entry = this.runs.get(lead.row.id);
    if (entry?.key !== key) {
      entry = {
        key,
        run: startRun(
          evs,
          members.map((f) => f.data),
          domains,
          every,
          solver
        ),
        domain,
      };
      this.runs.set(lead.row.id, entry);
    }
    const { run } = entry;
    // Each member drawn extends the run; together they keep one budget.
    extendRun(evs, run, domains, needed, 25 / members.length);
    const part = (p: Float64Array | undefined) => p && componentOf(run, p, c);
    const pending =
      !run.stopped && (steady ? !run.settled : run.t < needed - 1e-9);
    if (pending) this.requestDraw();
    const u = ev.unknown;
    const parts = [field.base ?? "PDE"];
    const open = domain.circles
      ? 0
      : domain.edges
          .slice(0, ev.dims)
          .flat()
          .filter((e) => !e).length;
    if (ev.dims === 2) {
      const t = steady ? 0 : Math.min(tSlider ?? 0, run.t);
      const profile = part(profileAt(run, t));
      if (profile) this.drawPlane(ctx, run, profile, b, width, height, u, s);
      if (steady)
        parts.push(
          pending
            ? `relaxing, sweep ${run.steps}`
            : `settled after ${run.steps} sweeps; colour is ${u}`
        );
      else
        parts.push(
          tSlider === undefined
            ? `${u}(x, y, 0) as colour; add a t slider to move in time`
            : `${u}(x, y, ${short(t)}) as colour`
        );
      if (!steady && pending) parts.push(`solving, now at t = ${short(run.t)}`);
      if (!steady && run.used) parts.push(stepping(run));
      if (run.stopped)
        parts.push(
          `stopped${steady ? "" : ` at t = ${short(run.stopped.t)}`}: ${run.stopped.reason}`
        );
      if (open)
        parts.push(
          domain.sponge
            ? `${open} edge${open === 1 ? "" : "s"} open (no row given): waves leave past the screen instead of reflecting`
            : `${open} edge${open === 1 ? "" : "s"} open (no row given): the slope across ${open === 1 ? "it" : "them"} is taken as 0`
        );
      this.statuses.set(row.id, { text: parts.join(" · "), error: false });
      return;
    }
    if (view === "x–t heatmap")
      this.drawHeatmap(ctx, run, b, width, height, u, s, c);
    else {
      const t = Math.min(tSlider ?? 0, run.t);
      const line = (values: Float64Array) => {
        ctx.beginPath();
        let pen = false;
        values.forEach((v, i) => {
          const px = X(run.xs[i]);
          const py = Y(v);
          if (!Number.isFinite(py) || Math.abs(py) > 1e5) pen = false;
          else if (pen) ctx.lineTo(px, py);
          else {
            ctx.moveTo(px, py);
            pen = true;
          }
        });
        ctx.stroke();
      };
      ctx.strokeStyle = row.color;
      if (s.start === "dashed") {
        ctx.lineWidth = Math.max(1, s.curveWidth * 0.6);
        ctx.globalAlpha = 0.45;
        ctx.setLineDash([6, 5]);
        line(componentOf(run, run.snapshots[0], c));
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = s.curveWidth;
      const profile = part(profileAt(run, t));
      if (profile) line(profile);
      this.diagnostics.curves++;
      parts.push(
        tSlider === undefined
          ? `${u} at t = 0${s.start === "dashed" ? ", dashed" : ""}; add a t slider to move in time`
          : `${u}(x, ${short(t)})${s.start === "dashed" ? " solid, the start dashed" : ""}`
      );
    }
    if (pending) parts.push(`solving, now at t = ${short(run.t)}`);
    if (run.used) parts.push(stepping(run));
    if (run.stopped)
      parts.push(
        `stopped at t = ${short(run.stopped.t)}: ${run.stopped.reason}`
      );
    if (domain.periodic) parts.push("the ends joined");
    else if (open)
      parts.push(
        (open === 1
          ? "one end given; the other is open, a screen away"
          : "no ends given: the line is open, its ends a screen away") +
          (domain.sponge ? ", where waves leave instead of reflecting" : "")
      );
    this.statuses.set(row.id, { text: parts.join(" · "), error: false });
  }

  /**
   * A Goursat row: u(x, t) at the slider's t, from the data by quadrature
   * (goursat.ts), so it draws whether or not a formula is found.
   */
  private drawGoursat(
    ctx: CanvasRenderingContext2D,
    field: Extract<PDEField, { kind: "goursat" }>,
    b: Bounds,
    width: number,
    height: number
  ) {
    const { row, pde, g, h } = field;
    if (!g || !h) return;
    const s = this.settingsFor(row.id);
    const tSlider = this.sliderT();
    const t = tSlider ?? g.at;
    const count = Math.max(2, Math.ceil(width / 2));
    const step = (b.right - b.left) / (count - 1);
    const xs = Array.from({ length: count }, (_, i) => b.left + i * step);
    const values = goursatProfile(pde.F, g, h, xs, t);
    const X = (x: number) => ((x - b.left) / (b.right - b.left)) * width;
    const Y = (y: number) => ((b.top - y) / (b.top - b.bottom)) * height;
    ctx.strokeStyle = row.color;
    ctx.lineWidth = s.curveWidth;
    ctx.beginPath();
    let pen = false;
    values.forEach((v, i) => {
      const py = Y(v);
      if (!Number.isFinite(py) || Math.abs(py) > 1e5) pen = false;
      else if (pen) ctx.lineTo(X(xs[i]), py);
      else {
        ctx.moveTo(X(xs[i]), py);
        pen = true;
      }
    });
    ctx.stroke();
    this.diagnostics.curves++;
    const u = pde.unknown;
    const where =
      tSlider === undefined
        ? `${u} at t = ${short(t)}; add a t slider to move in time`
        : `${u}(x, ${short(t)})`;
    this.statuses.set(row.id, {
      text: `${field.base ?? "PDE"} · ${where}`,
      error: false,
    });
  }

  /** u over the plane at one time: colour per screen cell, with a scale. */
  private drawPlane(
    ctx: CanvasRenderingContext2D,
    run: Run,
    profile: Float64Array,
    b: Bounds,
    width: number,
    height: number,
    name: string,
    s: Resolved
  ) {
    const cols = Math.min(320, Math.ceil(width / 3));
    const rowsN = Math.min(240, Math.ceil(height / 3));
    const w = b.right - b.left;
    const h = b.top - b.bottom;
    const values = new Float64Array(cols * rowsN);
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = 0; j < rowsN; j++) {
      const y = b.top - ((j + 0.5) / rowsN) * h;
      for (let i = 0; i < cols; i++) {
        const v = sampleProfile(
          run,
          profile,
          b.left + ((i + 0.5) / cols) * w,
          y
        );
        values[j * cols + i] = v;
        if (Number.isFinite(v)) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
      }
    }
    if (!(hi >= lo)) return;
    [lo, hi] = colourRange(s, lo, hi);
    const off = (this.offscreen ??= document.createElement("canvas"));
    off.width = cols;
    off.height = rowsN;
    const g = off.getContext("2d")!;
    const image = g.createImageData(cols, rowsN);
    const alpha = Math.round(255 * s.heatOpacity);
    for (let k = 0; k < values.length; k++) {
      const v = values[k];
      if (!Number.isFinite(v)) continue;
      const [r, gg, bb] = heatColor((v - lo) / (hi - lo));
      image.data.set([r, gg, bb, alpha], 4 * k);
    }
    g.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, width, height);
    this.colorScale(ctx, width, lo, hi, name);
  }

  /**
   * u over x and t at once: x across, t up, colour for u, one pixel block per
   * screen cell, blended between the stored times. The t slider's time is a
   * line across it, and a scale in the corner gives the colours' values.
   */
  private drawHeatmap(
    ctx: CanvasRenderingContext2D,
    run: Run,
    b: Bounds,
    width: number,
    height: number,
    name: string,
    s: Resolved,
    /** In a system, which unknown. */
    c = 0
  ) {
    const cols = Math.min(320, Math.ceil(width / 3));
    const rowsN = Math.min(240, Math.ceil(height / 3));
    const w = b.right - b.left;
    const h = b.top - b.bottom;
    const dx = run.xs[1] - run.xs[0];
    const [x0] = run.xs;
    const n = run.xs.length;
    const values = new Float64Array(cols * rowsN).fill(NaN);
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = 0; j < rowsN; j++) {
      const t = b.top - ((j + 0.5) / rowsN) * h;
      if (t < 0 || t > run.t) continue;
      const whole = profileAt(run, t);
      if (!whole) continue;
      const profile = componentOf(run, whole, c);
      for (let i = 0; i < cols; i++) {
        const x = b.left + ((i + 0.5) / cols) * w;
        const k = (x - x0) / dx;
        if (k < 0 || k > n - 1) continue;
        const a = Math.floor(k);
        const v =
          a >= n - 1
            ? profile[n - 1]
            : profile[a] + (k - a) * (profile[a + 1] - profile[a]);
        values[j * cols + i] = v;
        if (Number.isFinite(v)) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
      }
    }
    if (!(hi >= lo)) return;
    [lo, hi] = colourRange(s, lo, hi);
    const off = (this.offscreen ??= document.createElement("canvas"));
    off.width = cols;
    off.height = rowsN;
    const g = off.getContext("2d")!;
    const image = g.createImageData(cols, rowsN);
    const alpha = Math.round(255 * s.heatOpacity);
    for (let k = 0; k < values.length; k++) {
      const v = values[k];
      if (!Number.isFinite(v)) continue;
      const [r, gg, bb] = heatColor((v - lo) / (hi - lo));
      image.data.set([r, gg, bb, alpha], 4 * k);
    }
    g.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, width, height);
    const tSlider = this.sliderT();
    if (tSlider !== undefined && tSlider >= b.bottom && tSlider <= b.top) {
      const py = ((b.top - tSlider) / h) * height;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
      ctx.stroke();
    }
    this.colorScale(ctx, width, lo, hi, `${name}, t up`);
  }

  /** The colours' values, top right: low on the left, high on the right. */
  private colorScale(
    ctx: CanvasRenderingContext2D,
    width: number,
    lo: number,
    hi: number,
    label: string
  ) {
    // Clear of the toolbar Desmos keeps down the right edge.
    const x = width - 250;
    const y = 12;
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = "#fff";
    ctx.fillRect(x - 8, y - 6, 186, 44);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = css(heatColor(i / 159));
      ctx.fillRect(x + i, y, 1.5, 10);
    }
    ctx.fillStyle = "#222";
    ctx.font = "12px Arial, sans-serif";
    ctx.fillText(short(lo), x, y + 24);
    const high = short(hi);
    ctx.fillText(high, x + 160 - ctx.measureText(high).width, y + 24);
    ctx.fillText(label, x + 80 - ctx.measureText(label).width / 2, y + 35);
  }

  /**
   * A first-order PDE: its characteristics in the (x, t) plane, coloured by
   * the u each carries; or the solution at the t slider's time, which past
   * the breaking time is the fold, several values of u at one x.
   */
  private drawCharacteristics(
    ctx: CanvasRenderingContext2D,
    field: Extract<PDEField, { kind: "first" }>,
    b: Bounds,
    width: number,
    height: number
  ) {
    const { row, pde, data } = field;
    if (!data) return;
    const w = b.right - b.left;
    const h = b.top - b.bottom;
    const sx = width / w;
    const sy = height / h;
    const X = (x: number) => (x - b.left) * sx;
    const Y = (y: number) => (b.top - y) * sy;
    const view =
      pde.names[1] === "t" ? this.viewOf(row.id, "first") : "Characteristics";
    const key = JSON.stringify([
      this.dataSignature,
      Math.round(Math.log2(w)),
      Math.round(Math.log2(h)),
    ]);
    let entry = this.characteristicRuns.get(row.id);
    if (
      entry?.key !== key ||
      entry.view.left > b.left ||
      entry.view.right < b.right ||
      entry.view.bottom > b.bottom ||
      entry.view.top < b.top
    ) {
      // Solved for this view, which traces feet a screen each side of it;
      // kept while the view stays within half a screen of where it was.
      entry = {
        key,
        view: {
          left: b.left - w / 2,
          right: b.right + w / 2,
          bottom: b.bottom - h / 2,
          top: b.top + h / 2,
        },
        sol: solveCharacteristics(pde, data, { ...b }),
      };
      this.characteristicRuns.set(row.id, entry);
    }
    const { sol } = entry;
    const parts = [field.base ?? "PDE"];
    if (sol.error) {
      this.statuses.set(row.id, { text: sol.error, error: true });
      return;
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of sol.chars)
      for (const p of c.points)
        if (Number.isFinite(p.u)) {
          lo = Math.min(lo, p.u);
          hi = Math.max(hi, p.u);
        }
    if (hi === lo) hi = lo + 1;
    if (view === "Characteristics") {
      // Twelve colours, each stroked once.
      const bins: number[][] = Array.from({ length: 12 }, () => []);
      for (const c of sol.chars)
        for (let i = 1; i < c.points.length; i++) {
          const p = c.points[i - 1];
          const q = c.points[i];
          const k = Math.min(
            11,
            Math.max(0, Math.floor(((p.u - lo) / (hi - lo)) * 12))
          );
          if (!Number.isFinite(k)) continue;
          bins[k].push(X(p.h), Y(p.v), X(q.h), Y(q.v));
        }
      ctx.lineWidth = 1.8;
      bins.forEach((lines, k) => {
        ctx.strokeStyle = css(heatColor((k + 0.5) / 12));
        ctx.beginPath();
        for (let i = 0; i < lines.length; i += 4) {
          ctx.moveTo(lines[i], lines[i + 1]);
          ctx.lineTo(lines[i + 2], lines[i + 3]);
        }
        ctx.stroke();
      });
      this.diagnostics.curves += sol.chars.length;
      this.colorScale(
        ctx,
        width,
        lo,
        hi,
        `${pde.unknown} carried along each curve`
      );
      parts.push(
        `${sol.chars.length} characteristics, ${pde.names[0]} across, ${pde.names[1]} up`
      );
    } else {
      const t = this.sliderT() ?? 0;
      ctx.strokeStyle = row.color;
      ctx.lineWidth = 2.5;
      for (const piece of foldProfile(sol, t)) {
        ctx.beginPath();
        piece.forEach((p, i) =>
          i ? ctx.lineTo(X(p.h), Y(p.u)) : ctx.moveTo(X(p.h), Y(p.u))
        );
        ctx.stroke();
      }
      this.diagnostics.curves++;
      parts.push(
        this.sliderT() === undefined
          ? `${pde.unknown} at t = 0; add a t slider to move in time`
          : `${pde.unknown}(${pde.names[0]}, ${short(t)})`
      );
    }
    if (sol.breaking && sol.breaking.v > 0)
      parts.push(
        `the characteristics first cross at t = ${short(sol.breaking.v)}; past it ${pde.unknown} has several values, the fold`
      );
    this.statuses.set(row.id, { text: parts.join(" · "), error: false });
  }

  /** Heads along a path in its direction of travel, every 150 pixels. */
  private arrowheads(
    ctx: CanvasRenderingContext2D,
    points: [number, number][]
  ) {
    let next = 60;
    let travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      const d = Math.hypot(bx - ax, by - ay);
      if (!(d > 0)) continue;
      for (; travelled + d >= next; next += 150) {
        const s = (next - travelled) / d;
        const px = ax + s * (bx - ax);
        const py = ay + s * (by - ay);
        const ux = (bx - ax) / d;
        const uy = (by - ay) / d;
        ctx.beginPath();
        ctx.moveTo(px + 6 * ux, py + 6 * uy);
        ctx.lineTo(px - 5 * ux - 4.5 * uy, py - 5 * uy + 4.5 * ux);
        ctx.lineTo(px - 5 * ux + 4.5 * uy, py - 5 * uy - 4.5 * ux);
        ctx.closePath();
        ctx.fill();
      }
      travelled += d;
      if (next > 2 * (ctx.canvas.clientWidth + ctx.canvas.clientHeight)) break;
    }
  }

  /**
   * Filled attracts, hollow repels, half-filled is a saddle, a ring round a
   * dot is a center: the mock-up's markers.
   */
  private equilibriumMarker(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    kind: string,
    color: string
  ) {
    const r = 5.5;
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(px, py, r, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = color;
    if (/^(stable|attracting)/.test(kind)) {
      ctx.fill();
    } else if (kind.includes("saddle")) {
      ctx.beginPath();
      ctx.arc(px, py, r, Math.PI / 2, (3 * Math.PI) / 2);
      ctx.closePath();
      ctx.fill();
    } else if (kind === "center") {
      ctx.beginPath();
      ctx.arc(px, py, 2, 0, 2 * Math.PI);
      ctx.fill();
    } else if (!/^(unstable|repelling)/.test(kind)) {
      ctx.setLineDash([2, 2]);
    }
    ctx.beginPath();
    ctx.arc(px, py, r, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** The hovered feature's label, beside the pointer. */
  private drawHover(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ) {
    const feature =
      this.hovered && this.features.find((f) => sameFeature(f, this.hovered!));
    if (!feature) {
      this.hovered = undefined;
      return;
    }
    this.hovered = feature;
    const [ax, ay] =
      feature.points.length === 1
        ? feature.points[0]
        : (this.pointer ?? feature.points[0]);
    ctx.font = "13px Arial, sans-serif";
    const lineHeight = 17;
    const boxW =
      Math.max(...feature.lines.map((l) => ctx.measureText(l).width)) + 16;
    const boxH = feature.lines.length * lineHeight + 10;
    let x = ax + 12;
    let y = ay - boxH - 8;
    if (x + boxW > width) x = ax - boxW - 12;
    if (y < 0) y = ay + 12;
    if (y + boxH > height) y = height - boxH;
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#999";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, 4);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#222";
    feature.lines.forEach((line, i) =>
      ctx.fillText(line, x + 8, y + 5 + lineHeight * (i + 1) - 4)
    );
  }

  /**
   * Equilibria and cycles once the view has settled: 150 ms after the last
   * change, so a pan does not search the plane on every frame.
   */
  private scheduleAnalysis() {
    if (this.analysisTimer !== undefined) clearTimeout(this.analysisTimer);
    this.analysisTimer = setTimeout(() => {
      this.analysisTimer = undefined;
      for (const analysis of this.analyses.values()) analysis.run?.();
      this.requestDraw();
      this.cc.updateViews();
    }, 150);
  }

  /**
   * What the plugin made of each row, on the row's own action strip.
   *
   * GPT's draft wrote these as lines inside Desmos's expression rows. Physics
   * Lab chose not to add to Desmos's row DOM, and the fork already has a
   * place for a plugin to speak to one row: the action buttons Pin Expressions
   * uses. The message is the tooltip and the accessible name; tapping shows it
   * as a toast. An exact solution gets a second button that adds it to the
   * graph, which is Physics Lab's "Add to graph" convention.
   */
  actionButtons: ActionButton[] = [
    {
      tooltip: "ode-fields-name",
      label: (m) => this.statusText(m.id),
      buttonClass: "dsm-ode-status-button",
      iconClass: "dcg-icon-scientific",
      predicate: (m) =>
        this.statuses.has(m.id) && !this.statuses.get(m.id)!.error,
      onTap: (m) => this.cc.showToast({ message: this.statusText(m.id) }),
    },
    {
      tooltip: "ode-fields-name",
      label: (m) => this.statusText(m.id),
      buttonClass: "dsm-ode-status-button dsm-ode-error",
      iconClass: "dcg-icon-error",
      predicate: (m) => this.statuses.get(m.id)?.error === true,
      onTap: (m) => this.cc.showToast({ message: this.statusText(m.id) }),
    },
    {
      tooltip: "ode-fields-name",
      label: (m) => {
        const exact = this.exact.get(m.id)?.result;
        return exact?.ok ? `Add the exact solution: ${exact.latex}` : "";
      },
      buttonClass: "dsm-ode-add-exact",
      iconClass: "dcg-icon-plus",
      predicate: (m) => this.exact.get(m.id)?.result?.ok === true,
      onTap: (m) => this.addExact(m.id),
    },
  ];

  /** Whether Desmos is mid-dispatch, when making a helper would throw. */
  private dispatching() {
    const { dispatcher } = this.cc as unknown as {
      dispatcher?: { isDispatching?: () => boolean };
    };
    return dispatcher?.isDispatching?.() === true;
  }

  private scheduleAnswers() {
    if (this.answerTimer !== undefined) return;
    this.answerTimer = setTimeout(() => {
      this.answerTimer = undefined;
      this.answerQueries();
    }, 0);
  }

  /**
   * The exact solution found for the start at x₀, as something to evaluate:
   * y or one of its derivatives at a point, undefined where it is not finite.
   */
  private exactFormula(
    field: Field,
    at: number
  ):
    | { latex: string; at: (x: number, order: number) => number | undefined }
    | undefined {
    const { context } = this;
    if (!context) return undefined;
    for (const { row, condition } of field.conditions) {
      if (condition.order !== 0 || condition.at !== at) continue;
      const result = this.exact.get(row.id)?.result;
      if (!result?.ok || result.kind !== "explicit") continue;
      // y = f(x), with any restriction braces dropped.
      const rhs = result.latex
        .replace(/^[^=]*=/, "")
        .replace(/(\\left\\\{[^}]*\\right\\\})+$/, "");
      try {
        const { independent } = field.equation;
        const base = parseLatex(context.cfg, rhs);
        const derivatives = [base];
        return {
          latex: result.latex,
          at: (x, order) => {
            while (derivatives.length <= order)
              derivatives.push(
                differentiate(derivatives[derivatives.length - 1], independent)
              );
            const v = evaluate(derivatives[order], { [independent]: x });
            return Number.isFinite(v) ? v : undefined;
          },
        };
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  /** The field's one complete start: in its row, or in rows below it. */
  private startOf(field: Field): { at: number; values: number[] } | undefined {
    const { order } = field.equation;
    const inline = field.inline.find((s) => s.values.length === order);
    if (inline) return { at: inline.at, values: inline.values };
    const shown = field.conditions.filter((c) => !c.row.hidden);
    for (const { condition } of shown.filter((c) => c.condition.order === 0)) {
      const known = Array.from(
        { length: order + 1 },
        (_, k) =>
          shown.find(
            (c) => c.condition.order === k && c.condition.at === condition.at
          )?.condition.value
      );
      const values = completeValues(field.equation, condition.at, known);
      if (values) return { at: condition.at, values };
    }
    return undefined;
  }

  /**
   * Each value row's number: c as Desmos evaluates it, the solution
   * integrated to c, and the decimal read back as a constant where its
   * digits are enough to say so.
   */
  private answerQueries() {
    if (!this.active || !this.context) return;
    if (this.dispatching()) {
      this.scheduleAnswers();
      return;
    }
    const changed: string[] = [];
    for (const [id, { field, query }] of this.queries) {
      let point = this.points.get(query.argLatex);
      if (!point) {
        const helper = this.calc.HelperExpression({
          latex: query.argLatex,
        }) as unknown as {
          numericValue: number;
          observe: (e: string, cb: () => void) => void;
        };
        point = { helper };
        this.points.set(query.argLatex, point);
        helper.observe("numericValue", () => this.scheduleAnswers());
      }
      const target = point.helper.numericValue;
      const start = this.startOf(field);
      const eq = field.equation;
      const name = `${eq.dependent}${"′".repeat(query.order)}`;
      const exact = start && this.exactFormula(field, start.at);
      const key = JSON.stringify([
        field.row.latex,
        start,
        target,
        query.order,
        exact?.latex,
      ]);
      const previous = this.answers.get(id);
      if (previous?.key === key) {
        if (previous.status) this.statuses.set(id, previous.status);
        continue;
      }
      let status: Status;
      let latex = "";
      if (!start)
        status = {
          text: `Value of the solution · the ODE needs ${eq.order} initial value${eq.order > 1 ? "s" : ""} at one point first`,
          error: true,
        };
      else if (!Number.isFinite(target))
        status = {
          text: "Value of the solution · waiting for the point's value; it must be a number",
          error: false,
        };
      else {
        // The exact solution, where there is one: no integration to c at
        // all, so y(1000) is as quick and as sure as y(1).
        const fromExact = exact?.at(target, query.order);
        const r =
          fromExact !== undefined
            ? { value: fromExact, error: 0 }
            : solutionAt(eq, start.at, start.values, target, query.order);
        if ("reason" in r)
          status = {
            text: `Cannot read ${name} there: ${r.reason}`,
            error: true,
          };
        else {
          latex = numberLatex(r.value);
          // As many digits as the two runs agree on, and no more.
          const digits = Math.max(
            3,
            Math.min(
              13,
              Math.floor(
                -Math.log10(
                  Math.max(r.error, 1e-15) / Math.max(Math.abs(r.value), 1e-300)
                )
              )
            )
          );
          const recognised = recognizeDecimal(r.value.toPrecision(digits));
          const matches = recognised
            ? plainMath(toLatex(this.context.cfg, recognised.node))
            : undefined;
          status = {
            text:
              `${name}(${Number(target.toPrecision(10))}) = ${r.value.toPrecision(digits)} · ` +
              (fromExact !== undefined
                ? `from the exact solution ${exact!.latex}`
                : `numerical value of the solution, the two integrations agreeing to ${r.error.toExponential(0)}`) +
              (matches ? ` · matches ${matches}` : ""),
            error: false,
            matches,
          };
        }
      }
      this.statuses.set(id, status);
      this.answers.set(id, { key, latex, status });
      changed.push(id);
    }
    for (const [id, { field, residual }] of this.solves) {
      const start = this.startOf(field);
      const exact = start && this.exactFormula(field, start.at);
      const key = JSON.stringify([
        field.row.latex,
        start,
        residual,
        exact?.latex,
      ]);
      const previous = this.answers.get(id);
      if (previous?.key === key) {
        this.statuses.set(id, previous.status);
        continue;
      }
      const status = this.solveStatus(field, residual, start, exact);
      this.statuses.set(id, status);
      this.answers.set(id, { key, latex: "", status });
      changed.push(id);
    }
    if (changed.length) {
      this.bridge?.resend(changed);
      this.cc.updateViews();
    }
  }

  /**
   * An equation row's x: every root within 20 of x₀ of the residual with the
   * exact solution put in for f(x), the one nearest x₀ first.
   */
  private solveStatus(
    field: Field,
    residual: string,
    start: { at: number; values: number[] } | undefined,
    exact: ReturnType<ODEFields["exactFormula"]>
  ): Status {
    const { independent: x, dependent } = field.equation;
    const head = `Solved for ${x}`;
    if (!start)
      return {
        text: `${head} · the ODE needs its initial values at one point first`,
        error: true,
      };
    if (!exact)
      return {
        text: `${head} · waiting for the exact solution of ${dependent}; an equation in ${dependent}(${x}) is solved from it`,
        error: false,
      };
    if (!this.context) return { text: head, error: false };
    let node;
    try {
      node = parseLatex(this.context.cfg, residual);
    } catch {
      return { text: `${head} · the row could not be read`, error: true };
    }
    const g = (v: number) => {
      const f = exact.at(v, 0);
      return f === undefined
        ? NaN
        : evaluate(node, { [x]: v, [SOLUTION_NAME]: f });
    };
    if (
      !Number.isFinite(g(start.at + 0.123)) &&
      !Number.isFinite(g(start.at + 0.77))
    )
      return {
        text: `${head} · the row has names other than ${x} and ${dependent}(${x})`,
        error: true,
      };
    const [lo, hi] = [start.at - 20, start.at + 20];
    const roots = rootsOf(g, lo, hi).sort(
      (a, b) => Math.abs(a - start.at) - Math.abs(b - start.at)
    );
    if (!roots.length)
      return {
        text: `${head} · no ${x} in [${lo}, ${hi}] solves it, by the exact solution ${exact.latex}`,
        error: true,
      };
    const show = (v: number) => {
      const r = Math.round(v);
      return Math.abs(v - r) < 1e-9
        ? String(r)
        : String(Number(v.toPrecision(10)));
    };
    const [best] = roots;
    const recognised = recognizeDecimal(best.toPrecision(12));
    const matches = recognised
      ? plainMath(toLatex(this.context.cfg, recognised.node))
      : undefined;
    const others = roots
      .slice(1)
      .sort((a, b) => a - b)
      .slice(0, 6)
      .map(show);
    return {
      text:
        `${head} · ${x} = ${show(best)}, the root nearest ${x}₀ = ${start.at}, from the exact solution ${exact.latex}` +
        (others.length
          ? ` · ${roots.length} roots in [${lo}, ${hi}]; the others: ${others.join(", ")}${roots.length > 7 ? ", …" : ""}`
          : "") +
        (matches && matches !== show(best) ? ` · matches ${matches}` : ""),
      error: false,
      matches,
    };
  }

  /** The line under a row (RowStatus.tsx), for rows this plugin reads. */
  rowStatus(model: ItemModel): Inserter {
    if (!this.active) return undefined;
    return () => RowStatus(this, () => model.id);
  }

  /** What a row's line shows: a short verdict, the whole status behind it. */
  badgeFor(id: string): RowBadge | undefined {
    const status = this.statuses.get(id);
    if (!status) return undefined;
    const text = this.statusText(id);
    if (status.error)
      return { label: "Error", kind: "error", text, canAdd: false };
    const exact = this.exact.get(id);
    if (exact?.result?.ok)
      return { label: "Exact", kind: "exact", text, canAdd: true };
    if (exact && !exact.result)
      return { label: "Solving…", kind: "pending", text, canAdd: false };
    if (
      /Numerical solution|numerical value|\d+ curves\b|solved numerically/.test(
        status.text
      )
    )
      return {
        label: "Numerical",
        kind: "numeric",
        text,
        canAdd: false,
        constant: status.matches,
      };
    // What the row is, in the status's own first words: Initial value,
    // Order 2 ODE, Implicit ODE, Slope field.
    const [head] = status.text.split(" · ");
    return {
      label: head === "ODE" ? "Slope field" : head,
      kind: "info",
      text,
      canAdd: false,
    };
  }

  showStatus(id: string) {
    this.cc.showToast({ message: this.statusText(id) });
  }

  addExactFor(id: string) {
    this.addExact(id);
  }

  /** The row's diagnostic, with the exact solution's outcome where there is one. */
  statusText(id: string): string {
    const status = this.statuses.get(id);
    if (!status) return "";
    const exact = this.exact.get(id);
    if (!exact) return status.text;
    if (!exact.result) return `${status.text} · looking for an exact solution`;
    const { result } = exact;
    if (!result.ok)
      return `${status.text} · no exact solution: ${result.reason}`;
    const kind =
      result.kind === "equilibrium"
        ? "Equilibrium solution"
        : result.kind === "relation"
          ? "Exact solution as a relation; its graph can include other branches"
          : "Exact solution";
    const unique = result.unique
      ? ""
      : " · not unique here: the equation is not Lipschitz at this point, so other solutions can leave it";
    return `${kind}, checked against the equation and the numerical curve: ${result.latex}${unique}`;
  }

  private addExact(id: string) {
    const result = this.exact.get(id)?.result;
    const row = this.rows().find((r) => r.id === id);
    if (!result?.ok || !row) return;
    this.calc.setExpression({
      id: `ode-exact-${id}`,
      latex: result.latex,
      color: row.color,
      lineStyle: "DASHED",
    });
  }

  /**
   * Solves exactly after the draw, never before it.
   *
   * The numerical field and curve are already on screen when this runs. The
   * solver is synchronous, so the work goes to an idle callback one row at a
   * time, and a result is kept until the traces it was checked against
   * change.
   */
  private queueExact(
    id: string,
    eq: Equation,
    condition: InitialCondition,
    traces: CachedTraces,
    branch = 0
  ) {
    const key = `${traces.key}#${branch}`;
    const existing = this.exact.get(id);
    if (existing?.key === key) return;
    const entry: { key: string; result?: Exact } = { key };
    this.exact.set(id, entry);
    this.exactQueue.push(() => {
      const { context } = this;
      if (this.exact.get(id) !== entry || !context) return;
      try {
        entry.result = exactSolution(
          context.cfg,
          eq,
          context.definitions,
          condition,
          traces.branches[branch],
          context.degreeMode,
          traces.branches.length > 1
            ? eq.sample(condition.at, [condition.value]).values[branch]
            : undefined
        );
      } catch (error) {
        entry.result = {
          ok: false,
          reason: error instanceof Error ? error.message : "solver error",
        };
      }
    });
    this.runExactQueue();
  }

  private runExactQueue() {
    if (this.exactHandle !== undefined || !this.exactQueue.length) return;
    // setTimeout, not requestIdleCallback: an idle callback can wait for
    // seconds on a busy page, and the answer is wanted soon, just not before
    // the plot.
    this.exactHandle = window.setTimeout(() => {
      this.exactHandle = undefined;
      this.exactQueue.shift()?.();
      if (this.exactQueue.length) this.runExactQueue();
      else {
        this.cc.updateViews();
        // A value row may read the solution just found.
        this.scheduleAnswers();
      }
    }, 0);
  }

  /**
   * The curves through one initial value, from the cache when it still covers
   * the view.
   *
   * The budget is a step count, not milliseconds, so the same equation draws
   * the same curve on every machine and every frame. The draft's 35 ms limit
   * is kept only as a backstop against a pathological right-hand side, and a
   * trace it cuts short is cached like any other rather than retried per frame.
   */
  private tracesFor(
    id: string,
    eq: Equation,
    at: number,
    values: number[],
    b: { left: number; right: number; top: number; bottom: number },
    s: Resolved
  ): CachedTraces {
    const width = b.right - b.left;
    const height = Math.max(1, Math.abs(b.top), Math.abs(b.bottom));
    const key = JSON.stringify([
      this.signature,
      s.tolerance,
      s.slopeLimit,
      s.throughVertical,
      s.xFrom,
      s.xTo,
      at,
      values,
      Math.round(Math.log2(width)),
      Math.round(Math.log2(height)),
    ]);
    // A row's own x range holds whatever the view; otherwise the curves
    // run a screen past each edge, and are traced again when panned past.
    const old = this.traces.get(id);
    if (
      old?.key === key &&
      (s.xFrom !== undefined || old.left <= b.left) &&
      (s.xTo !== undefined || old.right >= b.right)
    )
      return old;
    const left = Math.min(at, s.xFrom ?? b.left - width);
    const right = Math.max(at, s.xTo ?? b.right + width);
    const initial = eq.sample(at, values);
    const branches: Trace[][] = [];
    for (let branch = 0; branch < initial.values.length; branch++) {
      // Never silently jump onto another branch at a fold or singular point:
      // traceBranch follows one slope by Newton, ends a curve at a cusp, and
      // stops where two slopes meet.
      const opts = {
        rtol: 10 ** -s.tolerance,
        atol: 10 ** (-s.tolerance - 2),
        maxStep: width / 160,
        maxSteps: 6000,
        maxMilliseconds: 60,
        maxMagnitude: height * 1000,
      };
      const half = (to: number) =>
        traceBranch(
          eq,
          at,
          values,
          branch,
          initial.values,
          to,
          opts,
          s.slopeLimit
        );
      branches.push([half(left), half(right)]);
    }
    const traces: CachedTraces = { key, left, right, branches };
    // A first-order, single-slope curve that stopped at a vertical tangent is
    // followed on as an integral curve of the field, if the setting allows.
    // The y(x) halves are kept: they are what the exact solution is checked
    // against, because a formula y = Y(x) can only describe that part.
    // A start exactly on a vertical tangent has no y(x) curve at all: a point
    // on a cycle where it turns, such as (1, 0) on the unit circle.
    const stoppedAtVertical =
      this.startsVertical(eq, at, values, s) ||
      branches[0]?.some((half) =>
        ["domain", "step-underflow", "vertical"].includes(half.reason)
      );
    if (
      s.throughVertical &&
      eq.order === 1 &&
      initial.values.length <= 1 &&
      stoppedAtVertical
    ) {
      const lineSlope = (x: number, y: number) => lineSlopeOf(eq, x, y);
      const span = Math.hypot(width, b.top - b.bottom);
      const opts = {
        rtol: 10 ** -s.tolerance,
        atol: 10 ** (-s.tolerance - 2),
        maxStep: span / 200,
        maxSteps: 6000,
        maxLength: 40 * span,
        box: {
          left,
          right,
          bottom: b.bottom - (b.top - b.bottom),
          top: b.top + (b.top - b.bottom),
        },
        closeTolerance: span / 2000,
      };
      // A line field has no direction of time, so a cycle is stable traced
      // one way round and unstable the other: on the repelling ring r = 2 of
      // the triple-ring field, one sense drifts off before it closes. Either
      // sense closing is the cycle.
      const forward = traceLineField(lineSlope, at, values[0], 1, opts);
      const backward =
        forward.reason === "closed"
          ? undefined
          : traceLineField(lineSlope, at, values[0], -1, opts);
      traces.drawn = [
        !backward
          ? [forward]
          : backward.reason === "closed"
            ? [backward]
            : [backward, forward],
      ];
    }
    this.traces.set(id, traces);
    return traces;
  }

  /** Whether a row's initial value starts an integral curve on a vertical. */
  private startsVertical(
    eq: Equation,
    at: number,
    values: number[],
    s: Resolved
  ) {
    return s.throughVertical && startsVertical(eq, at, values);
  }

  afterDisable() {
    this.closeMenu();
    if (this.helpers3d.size)
      this.calc.removeExpressions([...this.helpers3d].map((id) => ({ id })));
    this.helpers3d.clear();
    this.key3d = "";
    this.runs.clear();
    this.characteristicRuns.clear();
    this.traces.clear();
    this.trajectories.clear();
    this.analyses.clear();
    this.active = false;
    this.bridge?.stop(this.owned);
    this.bridge = undefined;
    // After the bridge, which wrapped the evaluator after the notation did:
    // unwrapped in the opposite order, each finds its own wrapper on top.
    releaseSpecialFunctions("ode-fields");
    releaseNotation("ode-fields");
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.calc.unobserve("graphpaperBounds.odeFields");
    if (this.timer !== undefined) clearTimeout(this.timer);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    if (this.analysisTimer !== undefined) clearTimeout(this.analysisTimer);
    this.timer = undefined;
    this.frame = undefined;
    this.analysisTimer = undefined;
    this.observer?.disconnect();
    this.unhover();
    this.canvas?.remove();
    this.canvas = undefined;
    this.owned.clear();
    this.statuses.clear();
    this.exact.clear();
    this.exactQueue = [];
    if (this.exactHandle !== undefined) clearTimeout(this.exactHandle);
    this.exactHandle = undefined;
    this.signature = "";
  }
}

/** Distance from a point to a segment, in pixels. */
/** Which of the start's slopes is largest: branch k starts on slope k. */
function largestSlope(slopes: readonly number[]): number {
  return slopes.indexOf(Math.max(...slopes));
}

function segmentDistance(
  [ax, ay]: [number, number],
  [bx, by]: [number, number],
  px: number,
  py: number
) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const s = len
    ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len))
    : 0;
  return Math.hypot(ax + s * dx - px, ay + s * dy - py);
}

/** The same feature in a new frame: same label, same place. */
function sameFeature(a: Feature, b: Feature) {
  return (
    a.lines.join() === b.lines.join() &&
    Math.hypot(
      a.points[0][0] - b.points[0][0],
      a.points[0][1] - b.points[0][1]
    ) < 1
  );
}
