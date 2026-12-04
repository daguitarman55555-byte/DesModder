import { PluginController } from "../PluginController";
import {
  buildConfigFromGlobals,
  parseRootLatex,
} from "../../../text-mode-core";
import {
  compileEquation,
  lineSlopeOf,
  parseInitialCondition,
  startsVertical,
  type Equation,
  type Definitions,
  type InitialCondition,
} from "./equation";
import { normalizeODE } from "./notation";
import { EvaluatorBridge, type Evaluator } from "./evaluator-bridge";
import { traceIVP, traceLineField, type Trace } from "./integrator";
import { config, type Settings } from "./config";
import { exactSolution, type Exact } from "./exact";
import type { Config } from "../../../text-mode-core";
import type { ActionButton } from "../../core-plugins/expr-action-buttons";
import "./style.less";

interface Row {
  id: string;
  latex: string;
  color: string;
  hidden: boolean;
  folderId?: string;
}
interface Field {
  row: Row;
  equation: Equation;
  conditions: { row: Row; condition: InitialCondition }[];
}
interface Status {
  text: string;
  error: boolean;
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

export default class ODEFields extends PluginController<Settings> {
  static id = "ode-fields" as const;
  static enabledByDefault = true;
  static config = config;
  private bridge?: EvaluatorBridge;
  private unsubscribe?: () => void;
  private canvas?: HTMLCanvasElement;
  private observer?: ResizeObserver;
  private timer?: ReturnType<typeof setTimeout>;
  private frame?: number;
  private active = false;
  private signature = "";
  private fields: Field[] = [];
  private statuses = new Map<string, Status>();
  private owned = new Set<string>();
  private readonly traces = new Map<string, CachedTraces>();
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
  };

  afterEnable() {
    if (this.cc.is3dProduct()) return;
    this.active = true;
    this.scan();
    const evaluator = this.cc.evaluator as unknown as Evaluator;
    if (typeof evaluator.popChangeSet !== "function" || !evaluator.changeSets) {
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
      () => this.scan()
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
      e.type === "expression" && typeof e.latex === "string"
        ? [
            {
              id: e.id,
              latex: e.latex,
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
    const rows = this.rows();
    const degreeMode = this.calc.settings.degreeMode === true;
    const signature = JSON.stringify([
      rows,
      degreeMode,
      this.settings.slopeLimit,
    ]);
    if (signature === this.signature) return;
    this.signature = signature;
    // Every cached key carries the old signature, so none can be reused.
    this.traces.clear();
    const cfg = buildConfigFromGlobals(Desmos, this.calc);
    const definitions: Definitions = new Map();
    this.context = { cfg, definitions, degreeMode };
    this.exact.clear();
    const oldOwned = this.owned;
    this.owned = new Set();
    this.statuses = new Map();
    this.fields = [];
    // Definitions use Desmos's native parser; reserve coordinates and ODE rows.
    for (const row of rows) {
      try {
        if (normalizeODE(row.latex)) continue;
        const node = parseRootLatex(cfg, row.latex);
        if (
          node.type === "Assignment" &&
          !["x", "y"].includes(node.left.symbol)
        )
          definitions.set(node.left.symbol, { args: [], body: node.right });
        if (node.type === "FunctionDefinition")
          definitions.set(node.symbol.symbol, {
            args: node.argSymbols.map((a) => a.symbol),
            body: node.definition,
          });
      } catch {
        /* Incomplete ordinary rows stay with Desmos. */
      }
    }
    for (const row of rows) {
      // Initial arguments may be exact constants or graph parameters. Check
      // them before interpreting y'(a) as a new independent-variable choice.
      try {
        if (parseInitialCondition(row.latex, cfg, definitions)) continue;
      } catch {
        // A free argument such as x belongs to an ODE, not an initial value.
      }
      try {
        const equation = compileEquation(
          row.latex,
          cfg,
          definitions,
          degreeMode,
          this.settings.slopeLimit
        );
        if (!equation) continue;
        this.fields.push({ row, equation, conditions: [] });
        this.owned.add(row.id);
        this.statuses.set(row.id, {
          text:
            equation.order > 1
              ? `Order ${equation.order} · add ${equation.order} initial values to draw a curve`
              : equation.kind === "bounded-implicit"
                ? `Implicit ODE · incomplete slope search within ±${this.settings.slopeLimit}`
                : "ODE · slope field",
          error: false,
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
    const changed = new Set(
      [...oldOwned, ...this.owned].filter(
        (id) => oldOwned.has(id) !== this.owned.has(id)
      )
    );
    this.bridge?.resend(changed);
    this.requestDraw();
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
    this.canvas = document.createElement("canvas");
    this.canvas.className = "dsm-ode-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    graph.parentElement.append(this.canvas);
    this.observer = new ResizeObserver(() => this.requestDraw());
    this.observer.observe(graph.parentElement);
  }
  private draw() {
    const started = performance.now();
    if (!this.owned.size) {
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
      fields: this.fields.length,
      segments: 0,
      curves: 0,
      traceReasons: [],
      renderMilliseconds: 0,
    };
    // Increasing spacing on large screens bounds total work without changing slopes.
    const spacing = Math.max(
      this.settings.spacing,
      Math.sqrt((width * height) / 1600)
    );
    const half = Math.min(this.settings.length, spacing * 0.8) / 2;
    for (const field of this.fields) {
      if (field.row.hidden) continue;
      if (performance.now() - started > 250) {
        this.statuses.set(field.row.id, {
          text: "Render budget reached · hide other ODEs or increase segment spacing",
          error: true,
        });
        continue;
      }
      const eq = field.equation;
      ctx.strokeStyle = field.row.color;
      ctx.lineWidth = this.settings.lineWidth;
      ctx.globalAlpha = this.settings.opacity;
      let undefinedCount = 0;
      let degenerateCount = 0;
      let unresolvedCount = 0;
      if (eq.order === 1) {
        ctx.beginPath();
        let budgetReached = false;
        for (let px = spacing / 2; px < width && !budgetReached; px += spacing)
          for (let py = spacing / 2; py < height; py += spacing) {
            if (performance.now() - started > 150) {
              budgetReached = true;
              break;
            }
            const roots = eq.sample(b.left + px / sx, [b.top - py / sy]);
            if (roots.status === "all") degenerateCount++;
            if (roots.status === "unresolved") unresolvedCount++;
            if (!roots.values.length) undefinedCount++;
            for (const slope of roots.values) {
              const angle = Math.atan2(-sy * slope, sx);
              const dx = half * Math.cos(angle);
              const dy = half * Math.sin(angle);
              ctx.moveTo(px - dx, py - dy);
              ctx.lineTo(px + dx, py + dy);
              this.diagnostics.segments++;
            }
          }
        ctx.stroke();
        const status = this.statuses.get(field.row.id)!;
        status.text = budgetReached
          ? "Partial field · computation budget reached; increase segment spacing"
          : eq.kind === "bounded-implicit"
            ? `Implicit ODE · incomplete slope search within ±${this.settings.slopeLimit}`
            : unresolvedCount
              ? "ODE · some slopes could not be resolved numerically"
              : degenerateCount
                ? "ODE · undetermined directions omitted"
                : undefinedCount
                  ? "ODE · points without a defined real slope omitted"
                  : `ODE · ${eq.independent}, ${eq.dependent} slope field`;
      }
      ctx.globalAlpha = 1;
      for (const { row, condition } of field.conditions) {
        if (row.hidden || condition.order !== 0) continue;
        if (performance.now() - started > 250) {
          this.statuses.set(row.id, {
            text: "Curve budget reached · hide other initial values",
            error: true,
          });
          continue;
        }
        const values = [condition.value];
        let valid = true;
        for (let order = 1; order < eq.order; order++) {
          const matches = field.conditions.filter(
            (c) =>
              !c.row.hidden &&
              c.condition.order === order &&
              c.condition.at === condition.at
          );
          if (matches.length !== 1) {
            valid = false;
            break;
          }
          values.push(matches[0].condition.value);
        }
        if (!valid) {
          this.statuses.set(row.id, {
            text: `Needs derivatives through order ${eq.order - 1} at this point.`,
            error: true,
          });
          continue;
        }
        const initialRoots = eq.sample(condition.at, values);
        if (
          !initialRoots.values.length &&
          !this.startsVertical(eq, condition.at, values)
        ) {
          this.statuses.set(row.id, {
            text: "No isolated real direction at this initial point.",
            error: true,
          });
          continue;
        }
        const cached = this.tracesFor(row.id, eq, condition.at, values, b);
        const reasons: string[] = [];
        (cached.drawn ?? cached.branches).forEach((halves, branch) => {
          ctx.strokeStyle = row.color;
          ctx.lineWidth = 2.5;
          ctx.setLineDash(branch ? [7, 4] : []);
          for (const trace of halves) {
            this.diagnostics.traceReasons.push(trace.reason);
            // Leaving the screen by a thousand screen heights is where the
            // trace was told to stop, not a failure of the solution: the
            // draft reported it as "curve stopped".
            if (trace.reason !== "growth-limit") reasons.push(trace.reason);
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
        ctx.fillStyle = row.color;
        ctx.beginPath();
        ctx.arc(X(condition.at), Y(condition.value), 4, 0, 2 * Math.PI);
        ctx.fill();
        // Closing up and leaving the traced area are where an integral curve
        // is meant to end.
        // An integral curve winding onto a cycle never closes exactly, so it
        // runs until its step budget, which is an expected end for it too.
        const normal = cached.drawn
          ? ["complete", "closed", "left-view", "step-limit", "equilibrium"]
          : ["complete"];
        const stopped = reasons.find((r) => !normal.includes(r));
        const closed = reasons.includes("closed");
        const settles = reasons.includes("equilibrium");
        this.statuses.set(row.id, {
          text: stopped
            ? `Curve stopped: ${stopped.replace(/-/g, " ")} · no continuation assumed`
            : cached.drawn
              ? `Integral curve${closed ? ", a closed loop" : settles ? ", ending at an equilibrium" : ""} · followed through vertical tangents, where y is not a function of x`
              : cached.branches.length > 1
                ? "Numerical curves · separate slope branches"
                : "Numerical solution · uniqueness not certified",
          error: false,
        });
        if (eq.order === 1 && cached.branches.length === 1)
          this.queueExact(row.id, eq, condition, cached);
      }
    }
    this.diagnostics.renderMilliseconds = performance.now() - started;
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
    traces: CachedTraces
  ) {
    const existing = this.exact.get(id);
    if (existing?.key === traces.key) return;
    const entry: { key: string; result?: Exact } = { key: traces.key };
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
          traces.branches[0],
          context.degreeMode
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
      else this.cc.updateViews();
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
    b: { left: number; right: number; top: number; bottom: number }
  ): CachedTraces {
    const width = b.right - b.left;
    const height = Math.max(1, Math.abs(b.top), Math.abs(b.bottom));
    const key = JSON.stringify([
      this.signature,
      this.settings.tolerance,
      at,
      values,
      Math.round(Math.log2(width)),
      Math.round(Math.log2(height)),
    ]);
    const old = this.traces.get(id);
    if (old?.key === key && old.left <= b.left && old.right >= b.right)
      return old;
    const left = Math.min(at, b.left - width);
    const right = Math.max(at, b.right + width);
    const initial = eq.sample(at, values);
    const branches: Trace[][] = [];
    for (let branch = 0; branch < initial.values.length; branch++) {
      // Sorted branches are safe only while their count stays fixed. Never
      // silently jump onto another branch at a fold or singular point.
      const slope = (x: number, state: readonly number[]) => {
        const roots = eq.sample(x, state);
        return roots.values.length === initial.values.length
          ? roots.values[branch]
          : NaN;
      };
      const f = (x: number, state: readonly number[]) => [
        ...state.slice(1),
        slope(x, state),
      ];
      const opts = {
        rtol: 10 ** -this.settings.tolerance,
        atol: 10 ** (-this.settings.tolerance - 2),
        maxStep: width / 160,
        maxSteps: 6000,
        maxMilliseconds: 60,
        maxMagnitude: height * 1000,
        guard: (x: number, state: readonly number[]) =>
          eq.guards(x, state, slope(x, state)),
      };
      branches.push([
        traceIVP(f, at, values, left, opts),
        traceIVP(f, at, values, right, opts),
      ]);
    }
    const traces: CachedTraces = { key, left, right, branches };
    // A first-order, single-slope curve that stopped at a vertical tangent is
    // followed on as an integral curve of the field, if the setting allows.
    // The y(x) halves are kept: they are what the exact solution is checked
    // against, because a formula y = Y(x) can only describe that part.
    // A start exactly on a vertical tangent has no y(x) curve at all: a point
    // on a cycle where it turns, such as (1, 0) on the unit circle.
    const stoppedAtVertical =
      startsVertical(eq, at, values) ||
      branches[0]?.some((half) =>
        ["domain", "step-underflow"].includes(half.reason)
      );
    if (
      this.settings.throughVertical &&
      eq.order === 1 &&
      initial.values.length <= 1 &&
      stoppedAtVertical
    ) {
      const lineSlope = (x: number, y: number) => lineSlopeOf(eq, x, y);
      const span = Math.hypot(width, b.top - b.bottom);
      const opts = {
        rtol: 10 ** -this.settings.tolerance,
        atol: 10 ** (-this.settings.tolerance - 2),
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
  private startsVertical(eq: Equation, at: number, values: number[]) {
    return this.settings.throughVertical && startsVertical(eq, at, values);
  }

  afterDisable() {
    this.traces.clear();
    this.active = false;
    this.bridge?.stop(this.owned);
    this.bridge = undefined;
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.calc.unobserve("graphpaperBounds.odeFields");
    if (this.timer !== undefined) clearTimeout(this.timer);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.timer = undefined;
    this.frame = undefined;
    this.observer?.disconnect();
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
