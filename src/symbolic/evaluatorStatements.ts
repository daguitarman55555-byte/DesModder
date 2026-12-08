/**
 * Statements handed to Desmos's evaluator directly: defined for every row,
 * yet not in the expression list, not in getState and not drawn unless asked
 * (measured on desmos.com 2026-12-06). Shared by Vector Rows' bridge and the
 * special functions' hidden definitions (hiddenDefinitions.ts).
 */
export interface Statement {
  id: string;
  latex?: string;
  [key: string]: unknown;
}
export interface ChangeSet {
  statements?: Record<string, Statement>;
  isCompleteState?: boolean;
  [key: string]: unknown;
}
export type EvaluatorConfig = Record<string, unknown>;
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
export const BLANK: Omit<Statement, "id"> = {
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

export function statementOf(id: string, extra: Extra): Statement {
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
