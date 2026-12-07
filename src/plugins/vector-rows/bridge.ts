/**
 * Between Desmos's expression list and its evaluator: the rows keep what was
 * typed (undo, saving, sharing see \overrightarrow{v}=⟨3,2⟩), and the
 * evaluator is handed the translation. ODE Fields does the same for its rows
 * (ode-fields/evaluator-bridge.ts); this one adds two things.
 *
 * - Hidden statements. A vector's name is defined at the origin, where
 *   Desmos's vector arithmetic works ("To use + you must start vectors at
 *   the origin"), while the row draws it wherever its tail is. The
 *   definition is a statement the evaluator holds that is not a row: not in
 *   the list, not in getState, not drawn (shouldGraph false), still defined
 *   for every row (measured on desmos.com 2026-12-06).
 * - Geometry mode. Desmos's graphing calculator refuses vector() unless its
 *   evaluator runs as the geometry calculator's does. Every other kind of row
 *   evaluated identically in that mode, measured row by row (sliders,
 *   implicit, polar, parametric, lists, regressions' errors, matrices,
 *   calculus). It is switched on only while the graph has a vector row.
 */
interface Statement {
  id: string;
  latex?: string;
  [key: string]: unknown;
}
interface ChangeSet {
  statements?: Record<string, Statement>;
  isCompleteState?: boolean;
  [key: string]: unknown;
}
type EvaluatorConfig = Record<string, unknown>;
export interface Evaluator {
  popChangeSet: () => ChangeSet | null;
  addStatement: (statement: Statement) => void;
  removeStatement: (id: string) => void;
  readEvaluatorConfig?: () => EvaluatorConfig;
  syncEvaluatorConfig?: () => void;
  changeSets: { cumulativeChangeSet?: ChangeSet };
}

/** A statement the plugin adds: a definition, or a drawing of its own. */
export interface Extra {
  latex: string;
  /** Drawn, in the row's colour; definitions are not. */
  graph?: { color: string; hidden: boolean; [style: string]: unknown };
}

/**
 * Every field Desmos sends with a statement (read from one on desmos.com),
 * so a statement that is not a row looks to the evaluator like one that is.
 */
const BLANK: Omit<Statement, "id"> = {
  type: "statement",
  latex: "",
  label: "",
  color: "#000000",
  extendTo3D: false,
  pointStyle: "POINT",
  lineStyle: "SOLID",
  arrowMode: "DEFAULT",
  dragMode: "NONE",
  labelSize: "",
  labelOrientation: "default",
  suppressTextOutline: false,
  pointOutline: false,
  interactiveLabel: false,
  editableLabelMode: "NONE",
  residualVariable: "",
  regressionParameters: {},
  isLogModeRegression: false,
  showLabel: false,
  showAngleLabel: false,
  shouldGraph: false,
  slider: {
    min: "",
    max: "",
    softMin: "-10",
    softMax: "10",
    step: "",
    isPlayingOnce: false,
  },
  strictIntersection: false,
  isInConstructionsFolder: false,
  inference: {
    significance: { show: false },
    confidence: { show: false },
    chiSquare: { showTable: false, showExpected: true },
  },
  connectToNotebook: false,
  notebookTokenLatex: "",
  polarDomain: { min: "", max: "" },
  parametricDomain: { min: "", max: "" },
  parametricDomain3Du: { min: "", max: "" },
  parametricDomain3Dv: { min: "", max: "" },
  parametricDomain3Dr: { min: "", max: "" },
  parametricDomain3Dphi: { min: "", max: "" },
  cdf: {
    show: false,
    bound1: "",
    bound2: "",
    p: "",
    tails: "inner",
    compute: "p",
  },
  plotType: "pdf",
  showSummary: false,
  colorLatex: "",
  description: "",
  fillOpacity: "",
  surfaceOpacity: "",
  lineOpacity: "",
  pointOpacity: "",
  pointSize: "",
  movablePointSize: "",
  lineWidth: "",
  resolution: "",
  labelAngle: "",
  vizProps: {
    breadth: "",
    axisOffset: "",
    alignedAxis: "x",
    showBoxplotOutliers: true,
    binAlignment: "center",
    dotplotXMode: "exact",
    histogramMode: "",
  },
  clickableInfo: { enabled: false, latex: "" },
  index: 100000,
};

function statementOf(id: string, extra: Extra): Statement {
  const { graph } = extra;
  return {
    ...BLANK,
    id,
    latex: extra.latex,
    ...(graph
      ? {
          ...graph,
          shouldGraph: !graph.hidden,
          hidden: undefined,
        }
      : {}),
  };
}

export class VectorBridge {
  private readonly originalPop: Evaluator["popChangeSet"];
  private readonly wrappedPop: Evaluator["popChangeSet"];
  private readonly originalRead?: () => EvaluatorConfig;
  private readonly wrappedRead?: () => EvaluatorConfig;
  private active = true;
  private geometry = false;
  /** What the evaluator holds of the plugin's own, by id: its key. */
  private readonly extras = new Map<
    string,
    { key: string; statement: Statement }
  >();

  constructor(
    private readonly evaluator: Evaluator,
    /** What a row the plugin reads evaluates as; undefined if not its. */
    private readonly statementFor: (id: string) => string | undefined,
    /** Read the rows again before the evaluator sees them. */
    private readonly refresh: () => void,
    /** The plugin's own statements, as the rows just read need them. */
    private readonly extrasNow: () => Map<string, Extra>,
    /**
     * A whole new state replaces everything the evaluator held, helper
     * expressions too: theirs stop updating (measured live 2026-12-06: a
     * vector's numbers stayed those of the graph before setBlank).
     */
    private readonly onCompleteState: () => void = () => {}
  ) {
    this.originalPop = evaluator.popChangeSet;
    this.wrappedPop = () => {
      const change = this.originalPop.call(evaluator);
      if (!this.active || !change) return change;
      if (!change.statements && !change.isCompleteState) return change;
      if (change.isCompleteState) this.onCompleteState();
      this.refresh();
      const statements: Record<string, Statement> = {
        ...change.statements,
      };
      for (const [id, s] of Object.entries(change.statements ?? {})) {
        if (typeof s?.latex !== "string") continue;
        const latex = this.statementFor(id);
        if (latex !== undefined) statements[id] = { ...s, latex };
      }
      // The definitions a row uses go in with it, so it is never evaluated
      // against a name not yet defined. A whole new state (setState, undo
      // past a load) starts the evaluator afresh: all of them go in.
      const { changed, removed } = this.diff(this.extrasNow());
      for (const id of change.isCompleteState ? this.extras.keys() : changed)
        statements[id] = this.extras.get(id)!.statement;
      // Removed in the next change set: harmless meanwhile, as nothing
      // that is left uses them.
      if (removed.length)
        queueMicrotask(() => {
          for (const id of removed)
            if (!this.extras.has(id)) this.evaluator.removeStatement(id);
        });
      return { ...change, statements };
    };
    evaluator.popChangeSet = this.wrappedPop;
    if (typeof evaluator.readEvaluatorConfig === "function") {
      const read = evaluator.readEvaluatorConfig;
      this.originalRead = read;
      this.wrappedRead = () => {
        const config = read.call(evaluator);
        return this.active && this.geometry
          ? {
              ...config,
              evaluationMode: "geometry",
              forceEnableGeometryFunctions: true,
            }
          : config;
      };
      evaluator.readEvaluatorConfig = this.wrappedRead;
    }
  }

  /** What changed against what the evaluator holds, now recorded as held. */
  private diff(next: Map<string, Extra>) {
    const removed: string[] = [];
    const changed: string[] = [];
    for (const id of [...this.extras.keys()])
      if (!next.has(id)) {
        this.extras.delete(id);
        removed.push(id);
      }
    for (const [id, extra] of next) {
      const key = JSON.stringify(extra);
      if (this.extras.get(id)?.key === key) continue;
      this.extras.set(id, { key, statement: statementOf(id, extra) });
      changed.push(id);
    }
    return { changed, removed };
  }

  /** Whether Desmos's vector() can be used here at all. */
  get supported() {
    return this.wrappedRead !== undefined;
  }

  /** Geometry mode on or off; Desmos re-evaluates when it changes. */
  setGeometry(on: boolean) {
    if (on === this.geometry) return;
    this.geometry = on;
    this.evaluator.syncEvaluatorConfig?.();
  }

  /** The plugin's own statements: only what changed is sent. */
  setExtras(next: Map<string, Extra>) {
    const { changed, removed } = this.diff(next);
    for (const id of removed) this.evaluator.removeStatement(id);
    for (const id of changed)
      this.evaluator.addStatement(this.extras.get(id)!.statement);
  }

  /** One statement of the plugin's own, sent at once: a slide's frame. */
  setExtra(id: string, extra: Extra) {
    const key = JSON.stringify(extra);
    if (this.extras.get(id)?.key === key) return;
    this.extras.set(id, { key, statement: statementOf(id, extra) });
    this.evaluator.addStatement(this.extras.get(id)!.statement);
  }

  /** Rows read again, as the evaluator holds them, now translated. */
  resend(ids: Iterable<string>) {
    const statements =
      this.evaluator.changeSets.cumulativeChangeSet?.statements;
    for (const id of ids)
      if (statements?.[id]) this.evaluator.addStatement(statements[id]);
  }

  stop(ids: Iterable<string>) {
    this.setExtras(new Map());
    this.setGeometry(false);
    this.active = false;
    // Another wrapper may sit above ours: then ours only stops translating.
    if (this.evaluator.popChangeSet === this.wrappedPop)
      this.evaluator.popChangeSet = this.originalPop;
    if (
      this.originalRead &&
      this.evaluator.readEvaluatorConfig === this.wrappedRead
    )
      this.evaluator.readEvaluatorConfig = this.originalRead;
    this.resend(ids);
  }
}
