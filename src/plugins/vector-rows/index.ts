/**
 * Vector Rows: vectors typed into Desmos's own expression list, in the
 * notation Rafael chose (2026-12-06): vec(v)=<3,2> shows as v⃗ = ⟨3, 2⟩
 * and draws an arrow in the row's colour. Vectors add, scale, dot and
 * measure as on paper; proj, unit and angle are the plugin's own names.
 * A vector's tip and tail drag on the graph; its tail can be attached to a
 * curve and dragged along it, pointing as typed, along the tangent or
 * along the normal.
 *
 * How: syntax.ts translates a row into Desmos's own geometry vectors,
 * bridge.ts hands the evaluator the translation while the row keeps what was
 * typed, and placement.ts says where each vector is drawn from. 2D only:
 * three components wait for the 3D calculator, and the row says so.
 */
import { setSympyEnabled } from "../../cas/sympy";
import { PluginController, type Inserter } from "../PluginController";
import type { ItemModel } from "#globals";
import { VectorBridge, type Evaluator, type Extra } from "./bridge";
import {
  groupEnd,
  inT,
  readRow,
  renameVariable,
  rewriteTyped,
  splitTop,
  STAND_IN,
  translate as translateLatex,
  components,
  formatText,
  formatVector,
  friendlyMessage,
  typedForm,
  type Dimensions,
  type Form,
  type VectorRow,
} from "./syntax";
import { definitionsOf, workOut, type Context, type Worked } from "./symbolic";
import { buildConfigFromGlobals, type Config } from "../../../text-mode-core";
import {
  attachedVector,
  curveOfRow,
  dragStep,
  numberLatex,
  orDefault,
  PARAMETER,
  roundTo,
  tailLatex,
  tailPoint,
  validPlacement,
  arrowStyleOf,
  type ArrowStyle,
  type Curve,
  type Direction,
  type Length,
  type Placement,
} from "./placement";
import { watchArrows } from "./arrow";
import { isPlainRow } from "./plain";
import {
  everyRowIs,
  NOTHING_TO_READ,
  rememberByText,
} from "../../symbolic/remember";
import {
  definedLetters,
  definitionsOf as functionDefinitions,
  readCalculusRow,
  workOutCalculus,
  withSympy,
  type CalculusResult,
  type CalculusRow,
} from "./calculus";
import { SPECIAL_CONSTANTS } from "../../calculus/specialConstants";
import {
  refreshSubscripts,
  releaseNotation,
  useNotation,
} from "../../symbolic/notationInstall";
import {
  setDeltaNames,
  setVariableSubscripts,
} from "../../symbolic/variableSubscripts";
import { type Config as RowsConfig, configList } from "./config";
import {
  releaseSpecialFunctions,
  useSpecialFunctions,
} from "../../symbolic/graphInstall";
import { toDesmosNotation } from "../../symbolic/desmosNotation";
import { rewriteCurveIntegral, type CurveRange } from "./curveIntegral";
import {
  Scene3DLayer,
  type SceneProbe3D,
} from "../../field-rendering/Scene3DLayer";
import type { MathQuillConfig } from "../../components/desmosComponents";
import { RowLine, type LineInfo } from "./RowLine";
import {
  arrowAfterNabla,
  readNablaRow,
  scalarDefinitions,
  workOutNabla,
  type NablaResult,
  type NablaRow,
} from "./notation";
import {
  buildMatrixLayer,
  MatrixEngine,
  inlineDeterminants,
  readMatrixRow,
  type Entries,
  type ChipAction,
  type MatrixLayer,
  type MatrixRead,
} from "./matrix";
import { DrawOrder } from "./draw-order";
import { RowFlow } from "./flow";
import { VectorRowMenu } from "./row-menu";
import {
  claimsLinearAlgebra,
  linearDefinitions,
  workOutLinearAlgebra,
  type LinearDefinitions,
  type LinearResult,
} from "./linear-algebra";
import { paletteLatex } from "../../field-rendering/palettes";
import "./style.less";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface Row {
  id: string;
  latex: string;
  hidden: boolean;
  index: number;
  color: string;
  domain?: { min?: string; max?: string };
}

/**
 * Rafael, 2026-12-06: switching a matrix on slides everything from where it
 * was, but jumps to the end instead when the slide gets slow: two frames
 * slower than this many milliseconds.
 */
const SLOW_FRAME = 70;
const SLIDE_MS = 1200;

interface Helper {
  listValue?: number[];
  observe: (event: string, cb: () => void) => void;
}

/** A name's companion identifier: v_{vec} → v_{vrt}, its tail. */
const companion = (native: string, tag: string) =>
  native.replace("_{vec", `_{${tag}`);

/** Typed in rows as operator names: vec(v), proj(u,v), unit(v), angle(u,v). */
// lim: typed li then m, it is the limit, worked out in the row (Rafael,
// 2026-12-07).
const OPERATOR_NAMES = ["vec", "proj", "unit", "angle", "cross", "lim"];

const SAMPLES = 200;

/** ⟨a, b⟩ or ⟨a, b, c⟩ as numbers, when that is exactly what was typed. */
function literal(value: string): number[] | undefined {
  const v = value.trim();
  if (!v.startsWith("\\left\\langle") || groupEnd(v, 0) !== v.length)
    return undefined;
  const inside = v.slice("\\left\\langle".length, -"\\right\\rangle".length);
  const parts = splitTop(inside).map((p) => Number(p.replace(/\s/g, "")));
  return (parts.length === 2 || parts.length === 3) &&
    parts.every(Number.isFinite)
    ? parts
    : undefined;
}

/** A number for the line under a row: four figures, a true minus sign. */
function shown(v: number): string {
  const r = Math.abs(v) < 1e-10 ? 0 : Number(v.toPrecision(4));
  return String(r).replace("-", "−");
}

/** A step of 1, 2 or 5 times a power of ten near `raw`. */
function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

type Part = "tip" | "tail";

interface Drag {
  id: string;
  part: Part;
  /** Tail minus where the pointer went down, in math units. */
  offset: number[];
  tail: number[];
}

/** The 3D calculator's box, read from its settings. */
interface Box {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

export default class VectorRows extends PluginController<RowsConfig> {
  static id = "vector-rows" as const;
  static enabledByDefault = true;
  static config = configList;

  afterConfigChange() {
    setVariableSubscripts(this.settings.variableSubscripts);
    setDeltaNames(this.settings.deltaNames);
    setSympyEnabled(this.settings.sympyFallback);
    refreshSubscripts();
    this.schedule();
  }

  private active = false;
  private bridge?: VectorBridge;
  private unsubscribe?: () => void;
  private stopArrows?: () => void;
  private restoreMathquill?: () => void;
  private timer?: ReturnType<typeof setTimeout>;
  private frame?: number;
  private signature = "";
  private resent = false;

  private rows: Row[] = [];
  private readonly reads = new Map<string, { row: Row; read: VectorRow }>();
  private statements = new Map<string, string>();
  /** A field row's arrows' colour and opacity, beside its statement. */
  private styles = new Map<string, Record<string, string>>();
  private styling = new Map<string, Record<string, string>>();
  private extras = new Map<string, Extra>();
  /** Curves a vector can be attached to, by row id. */
  private readonly curves = new Map<string, { k: number; curve: Curve }>();
  /** Each curve row's number in the plugin's names, kept for good. */
  private readonly curveNumbers = new Map<string, number>();
  /** Live changes while dragging, written to the row when the drag ends. */
  private readonly overrides = new Map<
    string,
    Placement & { value?: number[] }
  >();
  /**
   * HelperExpressions by LaTeX: a vector's numbers, a curve's samples. Kept,
   * as a helper has no documented teardown; their LaTeX names companions,
   * so there is one per vector and two per curve, not one per edit.
   */
  private readonly helpers = new Map<string, Helper>();
  /** Rows given a default domain already, so a cleared one stays cleared. */
  private readonly domained = new Set<string>();
  private drag?: Drag;
  /** 3 on the 3D calculator, where Desmos's vectors need no geometry mode. */
  private dims: Dimensions = 2;
  /** Each row's value worked out symbolically, where it has a rule. */
  private readonly worked = new Map<string, Worked>();
  private hover?: Part;
  /** Grab handles on tips and tails in space, where Desmos drags nothing. */
  private layer3d?: Scene3DLayer;
  private fieldStyle?: HTMLStyleElement;
  /** Derivative and unbounded-integral rows, read this pass. */
  private readonly calculusRows = new Map<
    string,
    { row: Row; calculus: CalculusRow }
  >();
  private calculusResults = new Map<string, CalculusResult>();
  private calculusCache = new Map<string, CalculusResult>();
  /** Worked vector rows by what they depend on: integrals are slow. */
  private workedCache = new Map<string, Worked | null>();
  /** ∂ and ∇ rows, read this pass, and what they work out to. */
  private readonly nablaRows = new Map<string, { row: Row; nabla: NablaRow }>();
  private nablaResults = new Map<string, NablaResult>();
  private nablaCache = new Map<string, NablaResult>();
  /** Matrix, J(A), H(f) and product rows, read this pass. */
  private readonly matrixReads = new Map<string, MatrixRead>();
  /** A⁻¹, det, eigenvalues, e^{At} … of any size, read this pass. */
  private readonly linearRows = new Map<string, string>();
  private linearResults = new Map<string, LinearResult>();
  private linearCache = new Map<string, LinearResult>();
  private matrixLayer?: MatrixLayer;
  private matrixEngine?: MatrixEngine;
  /** How far the slide into a matrix has got: 1 once it is in. */
  private slideS = 1;
  private slideFrame?: number;
  /** The rows of a graph whose slide was slow: it jumps from then on. */
  private slowRows?: string;
  /** Where a J(A) or H(f) row's p is while it is dragged. */
  private readonly pointOverrides = new Map<string, [number, number]>();
  private pointDrag?: string;
  /** Desmos's grid and axes as they were before a matrix hid them. */
  private planeSettings?: Record<string, boolean>;
  /** Rows whose statement the plugin replaces, as last sent. */
  private claimed = new Set<string>();
  /** What the 2D grapher draws: the plugin's drawings in, moved rows out. */
  private drawOrder?: DrawOrder;
  /** The one field row drawn as flow, on the graphing calculator. */
  private flow?: RowFlow;
  /** Why the flow overlay stopped drawing, by row id. */
  private readonly flowFailures = new Map<string, string>();
  /** Rows to send again once the next pass has translated them. */
  private readonly resendNext = new Set<string>();
  /** The pencil's menu, open for one row at a time. */
  private menu?: VectorRowMenu;

  afterEnable() {
    this.dims = this.cc.is3dProduct() ? 3 : 2;
    const evaluator = this.cc.evaluator as unknown as Evaluator;
    if (
      typeof evaluator?.popChangeSet !== "function" ||
      typeof evaluator.addStatement !== "function" ||
      !evaluator.changeSets
    ) {
      this.cc.showToast({
        message: "Vector Rows could not connect to this Desmos version.",
      });
      return;
    }
    this.active = true;
    this.read();
    this.bridge = new VectorBridge(
      evaluator,
      (id) => this.statements.get(id),
      (id) => this.styles.get(id),
      () => this.read(),
      () => this.extras,
      () => {
        this.helpers.clear();
        this.schedule();
      }
    );
    if (!this.bridge.supported) {
      this.bridge.stop([]);
      this.bridge = undefined;
      this.active = false;
      this.cc.showToast({
        message: "Vector Rows needs a newer Desmos: its vectors are missing.",
      });
      return;
    }
    this.installNames();
    document.documentElement.classList.add("dsm-vr-on");
    this.stopArrows = watchArrows();
    // ∂ and ∇ typed by name, ⌊x⌋ drawn for floor(x) …: the shared notation.
    setVariableSubscripts(this.settings.variableSubscripts);
    setDeltaNames(this.settings.deltaNames);
    useNotation("vector-rows", this.calc);
    // Γ, Li₃, W₀ and the rest: typeable, and defined (hidden) for every row
    // and every answer.
    useSpecialFunctions("vector-rows", this.calc);
    this.unsubscribe = this.cc.subscribeToChanges(() => this.schedule());
    this.calc.observe("graphpaperBounds.vectorRows", () => this.schedule());
    document.addEventListener("pointerdown", this.onPointerDown, true);
    document.addEventListener("mousedown", this.onBlocked, true);
    document.addEventListener("touchstart", this.onBlocked, {
      capture: true,
      passive: false,
    });
    document.addEventListener("pointermove", this.onPointerMove, true);
    document.addEventListener("pointerup", this.onPointerUp, true);
    document.addEventListener("pointercancel", this.onPointerUp, true);
    this.schedule();
  }

  afterHandleDispatchedAction() {
    this.schedule();
  }

  /** vec, proj, unit and angle become typeable names, as sin is. */
  private installNames() {
    const cc = this.cc as unknown as {
      getMathquillConfig: (e: unknown) => { autoOperatorNames?: string };
    };
    const original = cc.getMathquillConfig;
    // Asked for every row's math at every redraw.
    const withNames = rememberByText((names) => {
      const have = new Set(names.split(/\s+/));
      const missing = OPERATOR_NAMES.filter((n) => !have.has(n));
      return `${names} ${missing.join(" ")}`.trim();
    });
    const wrapped = function (this: unknown, e: unknown) {
      const config = original.call(this, e);
      config.autoOperatorNames = withNames(config.autoOperatorNames ?? "");
      return config;
    };
    cc.getMathquillConfig = wrapped;
    this.restoreMathquill = () => {
      if (cc.getMathquillConfig === wrapped) cc.getMathquillConfig = original;
    };
  }

  private schedule() {
    if (!this.active || this.timer !== undefined) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.update();
    }, 30);
  }

  /** Whether Desmos is mid-dispatch, when making a helper would throw. */
  private dispatching() {
    const { dispatcher } = this.cc as unknown as {
      dispatcher?: { isDispatching?: () => boolean };
    };
    return dispatcher?.isDispatching?.() === true;
  }

  // ---- reading the rows ---------------------------------------------------

  private expressionRows(): Row[] {
    const all = this.calc.getExpressions() as unknown as {
      type?: string;
      id: string;
      latex?: string;
      hidden?: boolean;
      folderId?: string;
      color?: string;
      parametricDomain?: { min?: string; max?: string };
    }[];
    const hiddenFolders = new Set(
      all.filter((e) => e.type === "folder" && e.hidden).map((e) => e.id)
    );
    return all.flatMap((e, index) =>
      e.type === "expression" && typeof e.latex === "string"
        ? [
            {
              id: e.id,
              latex: e.latex,
              hidden:
                e.hidden === true ||
                (e.folderId !== undefined && hiddenFolders.has(e.folderId)),
              index,
              color: e.color ?? "#000000",
              domain: e.parametricDomain,
            },
          ]
        : []
    );
  }

  placementOf(id: string): Placement {
    return validPlacement(this.dsm.metadata?.getDsmItemModel(id)?.vectorRows);
  }

  /** The rows read, and what the evaluator should be handed for them. */
  private read() {
    if (!this.active) return;
    const nothing = everyRowIs(isPlainRow, this.cc);
    if (nothing && this.signature === NOTHING_TO_READ) return;
    const rows = nothing ? [] : this.expressionRows();
    const bounds = this.calc.graphpaperBounds?.mathCoordinates;
    const signature = nothing
      ? NOTHING_TO_READ
      : JSON.stringify([
          rows,
          rows.map((r) => this.dsm.metadata?.getDsmItemModel(r.id)?.vectorRows),
          [...this.overrides],
          [...this.pointOverrides],
          this.dims === 3
            ? this.box()
            : bounds && [bounds.left, bounds.right, bounds.bottom, bounds.top],
        ]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.rows = rows;
    this.reads.clear();
    this.calculusRows.clear();
    this.nablaRows.clear();
    this.matrixReads.clear();
    this.linearRows.clear();
    const linear = linearDefinitions(
      rows.map((r) => toDesmosNotation(r.latex))
    );
    // Matrices with x or y in them, whose det(A) Desmos cannot take.
    const varying = new Map<string, Entries>();
    if (this.dims === 2)
      for (const row of rows) {
        const m = readMatrixRow(toDesmosNotation(row.latex));
        if (m?.kind === "matrix" && m.varies) varying.set(m.name, m.entries);
      }
    /** Rows with det(A) written out: what Desmos is handed for them. */
    const written = new Map<string, string>();
    // ∫ over a curve row, ∫_{r⃗} f ds and the rest, is the integral in t it
    // stands for, over the range the curve's row draws (curveIntegral.ts).
    const curveRanges = new Map<string, CurveRange>();
    for (const row of rows) {
      const read = readRow(toDesmosNotation(row.latex), this.dims);
      if (read?.kind !== "curve") continue;
      curveRanges.set(read.name, {
        parameter: read.parameter,
        parts: [read.x, read.y, ...(read.z === undefined ? [] : [read.z])],
        lo: orDefault(row.domain?.min, "0"),
        hi: orDefault(row.domain?.max, String.raw`2\pi`),
      });
    }
    for (const row of rows) {
      const nabla = readNablaRow(row.latex);
      if (nabla) {
        this.nablaRows.set(row.id, { row, nabla });
        continue;
      }
      // ⌊x⌋ and the stacked binomial read as Desmos's floor(x) and nCr.
      let latex = toDesmosNotation(row.latex);
      const matrix = this.dims === 2 ? readMatrixRow(latex) : undefined;
      const inlined = inlineDeterminants(latex, varying);
      if (claimsLinearAlgebra(latex, matrix, linear) && inlined === latex) {
        this.linearRows.set(row.id, latex);
        continue;
      }
      if (matrix) {
        this.matrixReads.set(row.id, matrix);
        continue;
      }
      if (inlined !== latex) written.set(row.id, (latex = inlined));
      const alongCurve = rewriteCurveIntegral(latex, curveRanges);
      if (alongCurve !== undefined) written.set(row.id, (latex = alongCurve));
      const read = readRow(latex, this.dims);
      if (read) this.reads.set(row.id, { row, read });
      else {
        const calculus = readCalculusRow(latex);
        if (calculus) this.calculusRows.set(row.id, { row, calculus });
      }
    }
    this.findCurves();
    this.workOutRows();
    const statements = new Map<string, string>();
    const extras = new Map<string, Extra>();
    this.styling = new Map();
    for (const { row, read } of this.reads.values())
      statements.set(row.id, this.translateRow(row, read, extras));
    let n = 0;
    for (const [id, result] of this.workOutNablaRows()) {
      const { row } = this.nablaRows.get(id)!;
      n++;
      if (result.parts) {
        // ∇f, and ∇×F⃗ in space: drawn as the field they are.
        const [x, y, z] = result.parts;
        const field: VectorRow = {
          kind: "field",
          name: `n${n}`,
          native: `D_{vecn${n}}`,
          x,
          y,
          ...(z === undefined ? {} : { z }),
        };
        statements.set(id, this.translateRow(row, field, extras));
      } else statements.set(id, result.plot ?? STAND_IN);
    }
    const constants = new Set<string>();
    for (const [id, result] of this.workOutCalculusRows()) {
      if (result.plot) statements.set(id, result.plot);
      // An answer such as −γ: its constant defined, so the row evaluates.
      for (const c of SPECIAL_CONSTANTS) {
        const name = c.definition.slice(0, c.definition.indexOf("="));
        if (
          new RegExp(`${escapeRegex(name)}(?![a-zA-Z])`).test(
            result.latex ?? ""
          )
        )
          constants.add(c.definition);
      }
    }
    // Desmos has no inverse or eigenvalues: it is handed the number where
    // the answer is one, and nothing to draw otherwise.
    for (const [id, result] of this.workOutLinearRows(linear))
      statements.set(id, result.plot ?? STAND_IN);
    // Special functions an answer draws with are always defined, hidden
    // (symbolic/hiddenDefinitions.ts), so nothing is added for them here.
    // Unless the graph has its own γ: the user's letter wins.
    [...constants].forEach((latex, i) => {
      const name = latex.slice(0, latex.indexOf("="));
      const defined = this.rows.some((r) =>
        r.latex.replace(/\s/g, "").startsWith(`${name}=`)
      );
      if (!defined) extras.set(`dsm-vr-sc-${i}`, { latex });
    });
    for (const [id, { k, curve }] of this.curves) {
      extras.set(`dsm-vr-curve-${id}`, {
        latex: String.raw`c_{vrp${k}}\left(${PARAMETER}\right)=${curve.body}`,
      });
      const lo = curve.lo ?? numberLatex(bounds?.left ?? -10);
      const hi = curve.hi ?? numberLatex(bounds?.right ?? 10);
      extras.set(`dsm-vr-lo-${id}`, { latex: `l_{vrp${k}}=${lo}` });
      extras.set(`dsm-vr-hi-${id}`, { latex: `h_{vrp${k}}=${hi}` });
    }
    this.matrixLayer = this.buildMatrices(bounds);
    if (this.matrixLayer) {
      for (const [id, latex] of this.matrixLayer.statements)
        statements.set(id, latex);
      for (const [id, extra] of this.matrixLayer.extras) extras.set(id, extra);
    }
    // A row with det(A) written out that nothing above drew: Desmos gets the
    // written-out row, a function of x it can draw or a number it can show.
    for (const [id, latex] of written)
      if (!statements.has(id)) statements.set(id, latex);
    this.statements = statements;
    this.styles = this.styling;
    this.extras = extras;
  }

  /**
   * Matrices, J(A) and H(f): their lines, and when one is switched on, the
   * whole graph moved by it (matrix.ts).
   */
  private buildMatrices(
    bounds:
      | { left: number; right: number; bottom: number; top: number }
      | undefined
  ): MatrixLayer | undefined {
    if (!this.matrixReads.size || !bounds) return undefined;
    if (!this.matrixEngine) {
      try {
        this.matrixEngine = new MatrixEngine(
          buildConfigFromGlobals(Desmos, this.calc)
        );
      } catch {
        return undefined;
      }
    }
    const read = new Set([
      ...this.reads.keys(),
      ...this.nablaRows.keys(),
      ...this.calculusRows.keys(),
    ]);
    const vectors = [];
    const curves = [];
    const fields = [];
    for (const { row, read: r } of this.reads.values()) {
      if (r.kind === "vector")
        vectors.push({
          id: row.id,
          name: r.name,
          native: r.native,
          tail: companion(r.native, "vrt"),
          hidden: row.hidden,
          color: row.color,
        });
      else if (r.kind === "curve" && !row.hidden) {
        const parts = [r.x, r.y].map((c) =>
          inT(translateLatex(c, { dims: 2 }), r.parameter)
        );
        curves.push({
          id: row.id,
          color: row.color,
          parts,
          domain: {
            min: orDefault(row.domain?.min, "0"),
            max: orDefault(row.domain?.max, String.raw`2\pi`),
          },
        });
      } else if (r.kind === "field" && !row.hidden) {
        const grid = companion(r.native, "vrg");
        const step = companion(r.native, "vrs");
        const v = String.raw`${r.native}\left(${grid}.x,${grid}.y\right)`;
        fields.push({
          id: row.id,
          color: row.color,
          grid,
          end: String.raw`${grid}+0.8${step}\frac{${v}}{\max\left(\left|${v}\right|\right)}`,
        });
      }
    }
    let active: string | undefined;
    const points = new Map<string, [number, number]>();
    for (const id of this.matrixReads.keys()) {
      const placement = this.placementOf(id);
      if (placement.transform && active === undefined) active = id;
      const p = this.pointOverrides.get(id) ?? placement.point;
      if (p?.length === 2) points.set(id, [p[0], p[1]]);
    }
    return buildMatrixLayer({
      rows: this.rows
        .filter((r) => !read.has(r.id))
        .map((r) => ({ ...r, latex: toDesmosNotation(r.latex) })),
      matrices: this.matrixReads,
      vectors,
      curves,
      fields,
      active,
      s: this.slideS,
      points,
      bounds,
      engine: this.matrixEngine,
    });
  }

  /** What the line under a matrix row says, with Desmos's numbers in. */
  private matrixLine(id: string): LineInfo | undefined {
    const line = this.matrixLayer?.lines.get(id);
    if (!line) return undefined;
    const values = line.watch
      ? this.helpers.get(line.watch)?.listValue
      : undefined;
    const said =
      values && line.describe ? line.describe([...values]) : undefined;
    const note = [line.note, said?.note].filter(Boolean).join(" · ");
    return {
      label: line.label,
      error: line.error,
      on: line.transforming,
      matrix: said?.matrix ?? line.matrix,
      after: line.after,
      note: note || undefined,
      chips: line.chips?.map((c) => ({ ...c })),
    };
  }

  /** A chip on a matrix row's line pressed. */
  matrixChip(id: string, action: ChipAction) {
    if (action === "again") {
      this.slideIn();
      return;
    }
    const on = this.placementOf(id).transform === true;
    // One transform at a time: switching one on switches the others off.
    for (const other of this.matrixReads.keys()) {
      const p = this.placementOf(other);
      if (other !== id && p.transform) {
        const { transform: _t, ...rest } = p;
        this.writePlacement(other, rest);
      }
    }
    const { transform: _t, ...rest } = this.placementOf(id);
    this.writePlacement(id, on ? rest : { ...rest, transform: true });
    if (!on) this.slideIn();
    else this.stopSlide(1);
  }

  private stopSlide(s: number) {
    if (this.slideFrame !== undefined) cancelAnimationFrame(this.slideFrame);
    this.slideFrame = undefined;
    this.setSlide(s);
  }

  private setSlide(s: number) {
    this.slideS = s;
    const slide = this.matrixLayer?.slide;
    if (!slide) return;
    const extra = { latex: slide.latex(s) };
    this.extras.set(slide.id, extra);
    this.bridge?.setExtra(slide.id, extra);
  }

  /** s from 0 to 1: everything slides from where it was, or jumps if slow. */
  private slideIn() {
    const rowsKey = JSON.stringify(this.rows.map((r) => r.latex));
    if (this.slowRows === rowsKey) {
      this.stopSlide(1);
      return;
    }
    this.stopSlide(0);
    const t0 = performance.now();
    let last = t0;
    let slow = 0;
    const step = (now: number) => {
      this.slideFrame = undefined;
      if (!this.active) return;
      if (now - last > SLOW_FRAME && now - t0 > 2 * SLOW_FRAME) slow++;
      last = now;
      if (slow >= 2) {
        this.slowRows = rowsKey;
        this.setSlide(1);
        return;
      }
      const u = Math.min(1, (now - t0) / SLIDE_MS);
      this.setSlide(0.5 - 0.5 * Math.cos(Math.PI * u));
      if (u < 1) this.slideFrame = requestAnimationFrame(step);
    };
    this.slideFrame = requestAnimationFrame(step);
  }

  /**
   * The plugin's drawings into the grapher's draw order, the bent plane
   * under the rows, and the rows a matrix moved out of it.
   */
  private placeDrawings() {
    if (this.dims !== 2) return;
    if (!this.drawOrder) {
      const grapher = (this.cc as unknown as { grapher2d?: unknown })
        .grapher2d as ConstructorParameters<typeof DrawOrder>[0] | undefined;
      if (typeof grapher?.setDrawLayers !== "function") return;
      this.drawOrder = new DrawOrder(grapher);
    }
    const under: string[] = [];
    const over: string[] = [];
    for (const [id, extra] of this.extras)
      if (extra.graph && !extra.graph.hidden)
        (id.startsWith("dsm-vr-m-grid") ? under : over).push(id);
    this.drawOrder.set(under, over, this.matrixLayer?.hide ?? new Set());
  }

  /** Desmos's own grid and axes hidden while a matrix moves the plane. */
  private showPlane(transformed: boolean) {
    const settings = this.calc.settings as unknown as Record<string, unknown>;
    const update = (s: Record<string, boolean>) =>
      (
        this.calc as unknown as {
          updateSettings: (s: Record<string, boolean>) => void;
        }
      ).updateSettings(s);
    if (transformed && !this.planeSettings) {
      const was = {
        showGrid: settings.showGrid !== false,
        showXAxis: settings.showXAxis !== false,
        showYAxis: settings.showYAxis !== false,
      };
      // All three off: a graph saved while transformed, hidden by the
      // plugin itself. Switching off then shows them.
      this.planeSettings = Object.values(was).some(Boolean)
        ? was
        : { showGrid: true, showXAxis: true, showYAxis: true };
      update({ showGrid: false, showXAxis: false, showYAxis: false });
    } else if (!transformed && this.planeSettings) {
      update(this.planeSettings);
      this.planeSettings = undefined;
    }
  }

  /** What vector and ∇ rows can name: vectors, curves, fields, rows, ∫. */
  private vectorContext(cfg: Config) {
    const reads = [...this.reads.values()];
    const vectors = definitionsOf(reads.map(({ read }) => read));
    const curves = [];
    const fields = [];
    for (const { read } of reads) {
      if (read.kind === "curve")
        curves.push({
          native: read.native,
          parameter: read.parameter,
          parts: [read.x, read.y, ...(read.z === undefined ? [] : [read.z])],
        });
      if (read.kind === "field")
        fields.push({
          native: read.native,
          variables: read.z === undefined ? ["x", "y"] : ["x", "y", "z"],
          parts: [read.x, read.y, ...(read.z === undefined ? [] : [read.z])],
        });
    }
    const latexes = this.rows.map((r) => r.latex);
    const functions = functionDefinitions(latexes);
    const { dims } = this;
    const integrate = (latex: string) => {
      const row = readCalculusRow(latex);
      if (!row) return undefined;
      const result = workOutCalculus(row, functions, cfg, dims, latexes);
      return result.label === "Exact" || result.label === "Symbolic"
        ? result.latex
        : undefined;
    };
    const context: Context = { vectors, curves, fields, latexes, integrate };
    const contextKey = JSON.stringify([
      [...vectors],
      curves,
      fields,
      latexes,
      dims,
    ]);
    return { context, contextKey };
  }

  /**
   * Each vector and expression row worked out symbolically. Only shown where
   * it says more than the row: not for a vector typed as ⟨…⟩ itself.
   */
  private workOutRows() {
    this.worked.clear();
    const reads = [...this.reads.values()];
    if (!reads.length) return;
    let cfg;
    try {
      cfg = buildConfigFromGlobals(Desmos, this.calc);
    } catch {
      return;
    }
    const { context, contextKey } = this.vectorContext(cfg);
    const { dims } = this;
    const kept = new Map<string, Worked | null>();
    for (const { row, read } of reads) {
      const value =
        read.kind === "vector"
          ? read.value
          : read.kind === "expression"
            ? read.value
            : undefined;
      if (value === undefined) continue;
      // ⟨k, 1⟩ worked out is ⟨k, 1⟩ again: nothing to add.
      if (read.kind === "vector" && components(value)) continue;
      const key = `${value}|${contextKey}`;
      const worked = this.workedCache.has(key)
        ? this.workedCache.get(key)
        : (workOut(value, context, dims, cfg) ?? null);
      kept.set(key, worked ?? null);
      if (worked) this.worked.set(row.id, worked);
    }
    this.workedCache = kept;
  }

  /**
   * Each derivative and unbounded-integral row worked out, kept until its
   * row or the function it differentiates changes: the integrator is too
   * slow to run on every read, and reads come on every drag frame.
   */
  private workOutCalculusRows(): Map<string, CalculusResult> {
    const out = new Map<string, CalculusResult>();
    if (!this.calculusRows.size) return out;
    let cfg;
    try {
      cfg = buildConfigFromGlobals(Desmos, this.calc);
    } catch {
      return out;
    }
    const latexes = this.rows.map((r) => r.latex);
    const definitions = functionDefinitions(latexes);
    const kept = new Map<string, CalculusResult>();
    for (const [id, { calculus }] of this.calculusRows) {
      const key = JSON.stringify([
        calculus,
        this.dims,
        calculus.kind === "derivative" ? definitions.get(calculus.fn) : null,
        // dy/dx of a parametric, polar or implicit curve reads other rows,
        // f′(2) reads f's and any function it calls, dⁿ/dxⁿ reads n's row.
        (calculus.kind === "derivative" && calculus.fn === "y") ||
        calculus.kind === "derivativeAt" ||
        calculus.kind === "derivativeOf"
          ? latexes
          : calculus.kind === "limit"
            ? [
                definedLetters(latexes),
                ...[...definitions].filter(([f]) => calculus.body.includes(f)),
              ]
            : calculus.kind === "sum"
              ? definedLetters(latexes)
              : null,
      ]);
      const result =
        this.calculusCache.get(key) ??
        workOutCalculus(calculus, definitions, cfg, this.dims, latexes);
      kept.set(key, result);
      // Where the engine gave up, SymPy's checked answer, once it comes.
      const sympy = withSympy(calculus, result, cfg, this.dims, () => {
        // Nothing in the graph changed: read the rows again regardless.
        this.signature = "";
        this.resendNext.add(id);
        this.schedule();
      });
      out.set(id, sympy ?? result);
    }
    this.calculusCache = kept;
    this.calculusResults = out;
    return out;
  }

  /**
   * Each linear-algebra row worked out, kept until it or a matrix or
   * function it names changes: reads come on every drag frame.
   */
  private workOutLinearRows(
    defs: LinearDefinitions
  ): Map<string, LinearResult> {
    const out = new Map<string, LinearResult>();
    this.linearResults = out;
    if (!this.linearRows.size) return out;
    let cfg;
    try {
      cfg = buildConfigFromGlobals(Desmos, this.calc);
    } catch {
      return out;
    }
    const kept = new Map<string, LinearResult>();
    const context = JSON.stringify([
      [...defs.matrices],
      [...defs.scalars],
      [...defs.maps],
    ]);
    for (const [id, latex] of this.linearRows) {
      const key = JSON.stringify([latex, context]);
      const result =
        this.linearCache.get(key) ?? workOutLinearAlgebra(latex, defs, cfg);
      kept.set(key, result);
      out.set(id, result);
    }
    this.linearCache = kept;
    return out;
  }

  /**
   * Each ∂ and ∇ row worked out, kept until it or what it differentiates
   * changes: reads come on every drag frame.
   */
  private workOutNablaRows(): Map<string, NablaResult> {
    const out = new Map<string, NablaResult>();
    this.nablaResults = out;
    if (!this.nablaRows.size) return out;
    let cfg;
    try {
      cfg = buildConfigFromGlobals(Desmos, this.calc);
    } catch {
      return out;
    }
    const scalars = scalarDefinitions(this.rows.map((r) => r.latex));
    const fields = new Map<string, string[]>();
    for (const { read } of this.reads.values())
      if (read.kind === "field")
        fields.set(read.name, [read.x, read.y, ...(read.z ? [read.z] : [])]);
    const kept = new Map<string, NablaResult>();
    for (const [id, { row, nabla }] of this.nablaRows) {
      const key = JSON.stringify([
        nabla,
        nabla.kind === "unknown" ? row.latex : null,
        this.dims,
        [...scalars],
        [...fields],
      ]);
      const result =
        this.nablaCache.get(key) ??
        (nabla.kind === "unknown"
          ? this.nablaByOperators(row.latex, cfg)
          : workOutNabla(nabla, scalars, fields, cfg, this.dims));
      kept.set(key, result);
      out.set(id, result);
    }
    this.nablaCache = kept;
    return out;
  }

  /**
   * A ∇ row in no fixed form — ∇×∇f, ∇·(∇×F), ∇f(1, 2, 3)·û — worked out
   * with ∇ as an operator on whatever follows it.
   */
  private nablaByOperators(latex: string, cfg: Config): NablaResult {
    const { context } = this.vectorContext(cfg);
    const worked = workOut(latex, context, this.dims, cfg);
    if (!worked) return { label: "Not yet" };
    const parts = components(worked.latex);
    return parts
      ? { label: "Exact", parts }
      : { label: "Exact", latex: worked.latex };
  }

  /** The curves vectors can be attached to: every other row that draws one. */
  private findCurves() {
    this.curves.clear();
    for (const row of this.rows) {
      const read = this.reads.get(row.id)?.read;
      let curve: Curve | undefined;
      if (read?.kind === "curve") {
        const part = (c: string) =>
          renameVariable(
            translateLatex(c, { dims: this.dims }),
            read.parameter,
            PARAMETER
          );
        const parts = [read.x, read.y, ...(read.z ? [read.z] : [])].map(part);
        if (this.dims === 3 && parts.length === 2) parts.push("0");
        curve = {
          body: String.raw`\left(${parts.join(",")}\right)`,
          lo: orDefault(row.domain?.min, "0"),
          hi: orDefault(row.domain?.max, "1"),
          shown: read.parameter,
          size: parts.length as 2 | 3,
        };
      } else if (!read) curve = curveOfRow(row.latex, row.domain);
      // In space, y = f(x) is a surface: only curves in three coordinates.
      if (!curve || curve.size !== this.dims) continue;
      let k = this.curveNumbers.get(row.id);
      if (k === undefined) {
        k = this.curveNumbers.size + 1;
        this.curveNumbers.set(row.id, k);
      }
      this.curves.set(row.id, { k, curve });
    }
  }

  /** The placement in force: the row's, then what a drag has changed. */
  private livePlacement(id: string) {
    return { ...this.placementOf(id), ...this.overrides.get(id) };
  }

  private translateRow(
    row: Row,
    read: VectorRow,
    extras: Map<string, Extra>
  ): string {
    const space = this.dims === 3;
    const O = space
      ? String.raw`\left(0,0,0\right)`
      : String.raw`\left(0,0\right)`;
    const translate = (latex: string) =>
      translateLatex(latex, { dims: this.dims });
    switch (read.kind) {
      case "vector": {
        const placement = this.livePlacement(row.id);
        const value = placement.value
          ? String.raw`\left\langle ${placement.value.map(numberLatex).join(",")}\right\rangle`
          : read.value;
        const typed = translate(value);
        const on = placement.on ? this.curves.get(placement.on) : undefined;
        const c = on ? `c_{vrp${on.k}}` : undefined;
        const direction: Direction = on
          ? (placement.direction ?? "typed")
          : "typed";
        const length: Length = placement.length ?? "typed";
        const tail = companion(read.native, "vrt");
        const raw = companion(read.native, "vrr");
        let definition = typed;
        if (c && direction !== "typed") {
          extras.set(`dsm-vr-raw-${row.id}`, { latex: `${raw}=${typed}` });
          definition = attachedVector(
            c,
            numberLatex(placement.at ?? 0),
            direction,
            length,
            raw,
            this.dims
          );
        }
        extras.set(`dsm-vr-def-${row.id}`, {
          latex: `${read.native}=${definition}`,
        });
        const from =
          c && placement.at !== undefined
            ? tailLatex(placement, c)
            : placement.tail?.length === this.dims
              ? tailPoint(placement.tail)
              : O;
        extras.set(`dsm-vr-tail-${row.id}`, { latex: `${tail}=${from}` });
        return String.raw`\operatorname{vector}\left(${tail},${tail}+${read.native}\right)`;
      }
      case "curve": {
        const parts = [read.x, read.y, ...(read.z ? [read.z] : [])].map(
          translate
        );
        if (space && parts.length === 2) parts.push("0");
        extras.set(`dsm-vr-def-${row.id}`, {
          latex: String.raw`${read.native}\left(${read.parameter}\right)=\operatorname{vector}\left(${O},\left(${parts.join(",")}\right)\right)`,
        });
        return String.raw`\left(${parts.map((p) => inT(p, read.parameter)).join(",")}\right)`;
      }
      case "field": {
        const grid = companion(read.native, "vrg");
        const step = companion(read.native, "vrs");
        const inputs = space ? "x,y,z" : "x,y";
        const parts = [read.x, read.y, ...(read.z ? [read.z] : [])]
          .map(translate)
          .join(",");
        extras.set(`dsm-vr-def-${row.id}`, {
          latex: String.raw`${read.native}\left(${inputs}\right)=\operatorname{vector}\left(${O},\left(${parts}\right)\right)`,
        });
        const g = space ? this.grid3D() : this.grid();
        extras.set(`dsm-vr-grid-${row.id}`, { latex: `${grid}=${g.latex}` });
        extras.set(`dsm-vr-step-${row.id}`, {
          latex: `${step}=${numberLatex(g.step)}`,
        });
        // Drawn as flow by the overlay instead: no arrows.
        if (!space && this.placementOf(row.id).draw === "flow")
          return String.raw`\left[\right]`;
        const at = space
          ? `${grid}.x,${grid}.y,${grid}.z`
          : `${grid}.x,${grid}.y`;
        const v = String.raw`${read.native}\left(${at}\right)`;
        const len = companion(read.native, "vrl");
        extras.set(`dsm-vr-len-${row.id}`, {
          latex: String.raw`${len}=\left|${v}\right|`,
        });
        const p = this.placementOf(row.id);
        // Every arrow the same length by default, showing the field's
        // direction only (Rafael, 2026-12-08): one pole, as in ⟨y!, Γ(xy)⟩,
        // can no longer shrink every other arrow to nothing. Its size is an
        // option, in the arrows' length, colour or opacity.
        const sized =
          p.arrowLength === "magnitude" ||
          p.arrowColor === "magnitude" ||
          p.arrowOpacity === "magnitude";
        const style: Record<string, string> = {};
        const shade = companion(read.native, "vrq");
        if (p.arrowColor === "direction") {
          const paint = companion(read.native, "vrc");
          const angle = companion(read.native, "vra");
          const part = (i: number, tag: string) => {
            const f = companion(read.native, tag);
            extras.set(`dsm-vr-${tag}-${row.id}`, {
              latex: String.raw`${f}\left(${inputs}\right)=${translate([read.x, read.y][i])}`,
            });
            return String.raw`${f}\left(${at}\right)`;
          };
          extras.set(`dsm-vr-paint-${row.id}`, {
            latex: String.raw`${paint}\left(t\right)=${paletteLatex("direction-hue", "t", numberLatex)}`,
          });
          extras.set(`dsm-vr-angle-${row.id}`, {
            latex: String.raw`${angle}=\operatorname{mod}\left(\frac{\arctan\left(${part(1, "vry")},${part(0, "vrx")}\right)}{2\pi},1\right)`,
          });
          style.colorLatex = String.raw`${paint}\left(${angle}\right)`;
        } else if (p.arrowColor === "magnitude") {
          const paint = companion(read.native, "vrc");
          extras.set(`dsm-vr-paint-${row.id}`, {
            latex: String.raw`${paint}\left(t\right)=${paletteLatex("spectral", "t", numberLatex)}`,
          });
          style.colorLatex = String.raw`${paint}\left(${shade}\right)`;
        }
        if (p.arrowOpacity === "magnitude")
          style.lineOpacity = String.raw`0.15+0.85${shade}`;
        this.styling.set(row.id, style);
        const unit = String.raw`\operatorname{vector}\left(${grid},${grid}+0.8${step}\frac{${v}}{${len}}\right)`;
        if (!sized) return unit;
        // Each vector's size as a number from 0 to 1. |v|/max|v| let one
        // pole decide it: in ⟨y!, Γ(xy)⟩, Γ is undefined at 0, −1 … and
        // passes 10¹⁰⁰ in the corner. Undefined lengths are left out, and an
        // ordinary field (longest within 4× the 90th percentile) keeps the
        // linear scale; a field whose lengths span orders of magnitude is
        // compressed as ln(1 + |v|/m), m the median, so a longer arrow is
        // still a larger vector.
        const scale = shade;
        // 0 < L < 10³⁰⁰ keeps the finite lengths: L > 0 alone kept Γ's
        // undefined values at the negative integers, and the scale with them.
        const finite = String.raw`${len}\left[0<${len}<10^{300}\right]`;
        const top = String.raw`\max\left(${finite}\right)`;
        const q = String.raw`\operatorname{quantile}\left(${finite},0.9\right)`;
        const m = String.raw`\operatorname{quantile}\left(${finite},0.5\right)`;
        const log = (x: string) =>
          String.raw`\ln\left(1+\frac{${x}}{${m}}\right)`;
        extras.set(`dsm-vr-scale-${row.id}`, {
          latex: String.raw`${scale}=\left\{${top}\le4${q}:\frac{${len}}{${top}},\frac{${log(len)}}{${log(top)}}\right\}`,
        });
        if (p.arrowLength !== "magnitude") return unit;
        return String.raw`\operatorname{vector}\left(${grid},${grid}+0.8${step}\frac{${scale}}{${len}}${v}\right)`;
      }
      case "expression":
        return translate(read.value);
      case "unsupported":
        return STAND_IN;
    }
  }

  /** Where a field's arrows start: a grid over the screen, about 18 across. */
  private grid() {
    const b = this.calc.graphpaperBounds?.mathCoordinates ?? {
      left: -10,
      right: 10,
      bottom: -10,
      top: 10,
    };
    const step = niceStep((b.right - b.left) / 18);
    const x0 = Math.ceil(b.left / step) * step;
    const y0 = Math.ceil(b.bottom / step) * step;
    const n = Math.max(0, Math.floor((b.right - x0) / step));
    const m = Math.max(0, Math.floor((b.top - y0) / step));
    const s = numberLatex(step);
    return {
      step,
      latex: String.raw`\left(${numberLatex(x0)}+${s}i,${numberLatex(y0)}+${s}j\right)\operatorname{for}i=\left[0,...,${n}\right],j=\left[0,...,${m}\right]`,
    };
  }

  /** The 3D calculator's box, from its settings; ±10 where unset. */
  private box(): Box {
    const settings = this.calc.settings as unknown as Record<string, unknown>;
    const range = (lo: string, hi: string): [number, number] => {
      const a = Number(settings[lo]);
      const b = Number(settings[hi]);
      return Number.isFinite(a) && Number.isFinite(b) && b > a
        ? [a, b]
        : [-10, 10];
    };
    return {
      x: range("xmin", "xmax"),
      y: range("ymin", "ymax"),
      z: range("zmin", "zmax"),
    };
  }

  /**
   * A field's arrows in space: a grid through the box, 7 a side, so 343
   * arrows. Denser hides the shape behind its own arrowheads.
   */
  private grid3D() {
    const b = this.box();
    const step = niceStep(
      Math.max(b.x[1] - b.x[0], b.y[1] - b.y[0], b.z[1] - b.z[0]) / 7
    );
    const start = (r: [number, number]) => Math.ceil(r[0] / step) * step;
    const count = (r: [number, number]) =>
      Math.max(0, Math.floor((r[1] - start(r)) / step));
    const s = numberLatex(step);
    const [x0, y0, z0] = [start(b.x), start(b.y), start(b.z)].map(numberLatex);
    return {
      step,
      latex: String.raw`\left(${x0}+${s}i,${y0}+${s}j,${z0}+${s}k\right)\operatorname{for}i=\left[0,...,${count(b.x)}\right],j=\left[0,...,${count(b.y)}\right],k=\left[0,...,${count(b.z)}\right]`,
    };
  }

  // ---- outside the evaluator: typing, geometry mode, helpers --------------

  private update() {
    if (!this.active || !this.bridge) return;
    if (this.dispatching()) {
      this.schedule();
      return;
    }
    // Typing: vec(v) becomes v⃗, <a,b> becomes ⟨a,b⟩.
    // ∇·F gets F's arrow once the row is left: rewriting the row being
    // typed in throws its cursor to the end.
    const typing = this.calc.focusedMathQuill
      ? this.cc.getSelectedItem()?.id
      : undefined;
    const rows = everyRowIs(isPlainRow, this.cc) ? [] : this.expressionRows();
    for (const row of rows) {
      if (isPlainRow(row.latex)) continue;
      const typed = rewriteTyped(row.latex, row.id === typing);
      const next = row.id === typing ? typed : arrowAfterNabla(typed);
      if (next !== row.latex)
        this.calc.setExpression({ id: row.id, latex: next });
    }
    this.read();
    // The 3D calculator has vectors already; the graphing one needs its
    // evaluator in geometry mode for them.
    const gradients = [...this.nablaResults.values()].some((r) => r.parts);
    const layer = this.matrixLayer;
    this.bridge.setGeometry(
      this.dims === 2 &&
        (this.reads.size > 0 || gradients || layer?.usesVectors === true)
    );
    this.bridge.setExtras(this.extras);
    if (!this.resent) {
      this.resent = true;
      this.bridge.resend([
        ...this.reads.keys(),
        ...this.calculusRows.keys(),
        ...this.linearRows.keys(),
        ...this.nablaRows.keys(),
        ...this.matrixReads.keys(),
      ]);
    }
    // A row claimed or let go because of another row (A(1, 1) once A is a
    // matrix) is sent again, translated or as typed.
    const claimed = new Set(this.statements.keys());
    const changed = [
      ...[...claimed].filter((id) => !this.claimed.has(id)),
      ...[...this.claimed].filter((id) => !claimed.has(id)),
    ];
    this.claimed = claimed;
    changed.push(...this.resendNext);
    this.resendNext.clear();
    if (changed.length) this.bridge.resend(changed);
    this.placeDrawings();
    this.showPlane(layer?.on === true);
    for (const line of layer?.lines.values() ?? [])
      if (line.watch) this.helper(line.watch);
    for (const { row, read } of this.reads.values()) {
      // A curve's own letter runs from 0 to 2π unless the row says else.
      if (
        read.kind === "curve" &&
        !this.domained.has(row.id) &&
        !row.domain?.min?.trim() &&
        !row.domain?.max?.trim()
      ) {
        this.domained.add(row.id);
        this.calc.setExpression({
          id: row.id,
          parametricDomain: { min: "0", max: String.raw`2\pi` },
        } as unknown as Parameters<typeof this.calc.setExpression>[0]);
      }
      if (read.kind === "vector") this.helper(this.valuesLatex(read.native));
    }
    for (const { k } of this.curves.values()) {
      for (const axis of this.axes()) this.helper(this.samplesLatex(k, axis));
      this.helper(this.rangeLatex(k));
    }
    if (this.dims === 3) this.placeHandles3D();
    this.hideFieldValues();
    this.updateFlow();
    this.menu?.refresh();
  }

  // ---- the pencil -----------------------------------------------------------

  menuOpenFor(id: string) {
    return this.menu?.id === id;
  }

  toggleMenu(id: string, pencil: HTMLElement) {
    const open = this.menu?.id === id;
    this.closeMenu();
    if (!open) this.menu = new VectorRowMenu(this, id, pencil);
    this.requestViews();
  }

  closeMenu() {
    if (!this.menu) return;
    this.menu.destroy();
    this.menu = undefined;
    this.requestViews();
  }

  rowNumber(id: string) {
    const row = this.rows.find((r) => r.id === id);
    return row ? row.index + 1 : 0;
  }

  /** Where a free vector's tail is: as evaluated, else as saved, else 0. */
  tailOf(id: string): number[] {
    return (
      this.valuesOf(id)?.t ??
      this.placementOf(id).tail ??
      new Array<number>(this.dims).fill(0)
    );
  }

  /** A free vector's tail, typed in the pencil's menu. */
  setTail(id: string, tail: number[]) {
    if (tail.length !== this.dims) return;
    this.writePlacement(id, { ...this.placementOf(id), tail: [...tail] });
  }

  /** The field row chosen as flow, drawn by the overlay; none, stopped. */
  private updateFlow() {
    let chosen: { id: string; x: string; y: string } | undefined;
    if (this.dims === 2)
      for (const { row, read } of this.reads.values())
        if (
          read.kind === "field" &&
          !row.hidden &&
          this.placementOf(row.id).draw === "flow"
        ) {
          chosen = { id: row.id, x: read.x, y: read.y };
          break;
        }
    if (!chosen && !this.flow) return;
    this.flow ??= new RowFlow(this.calc, (id, message) => {
      if (id === undefined) return;
      if (message) this.flowFailures.set(id, message);
      else this.flowFailures.delete(id);
      this.schedule();
    });
    this.flow.show(chosen, this.cc.getAllItemModels());
  }

  /**
   * A field row as arrows or as flow. Flow is one row at a time: choosing
   * it on one row gives every other its arrows back.
   */
  setDraw(id: string, draw: "arrows" | "flow") {
    if (draw === "flow")
      for (const [other, { read }] of this.reads)
        if (
          other !== id &&
          read.kind === "field" &&
          this.placementOf(other).draw === "flow"
        ) {
          const { draw: _, ...rest } = this.placementOf(other);
          this.writePlacement(other, rest);
          this.resendNext.add(other);
        }
    const { draw: _, ...rest } = this.placementOf(id);
    this.writePlacement(id, draw === "flow" ? { ...rest, draw } : rest);
    // The row's statement changes between arrows and none: sent again once
    // the next pass has translated it.
    this.resendNext.add(id);
  }

  /**
   * A field row evaluates to the list of its arrows, which Desmos shows as
   * "315 element list" under it: true, but about the plugin's drawing, not
   * the field typed. Hidden for field rows only.
   */
  private hideFieldValues() {
    const ids = [
      ...[...this.reads]
        .filter(([, { read }]) => read.kind === "field")
        .map(([id]) => id),
      // A ∂ or ∇ row's answer is on the line under it.
      ...this.nablaRows.keys(),
    ];
    const css = ids
      .map(
        (id) =>
          `.dcg-expressionitem[expr-id="${CSS.escape(id)}"] .dcg-evaluation-container{display:none}`
      )
      .join("\n");
    if (!css) {
      this.fieldStyle?.remove();
      this.fieldStyle = undefined;
      return;
    }
    if (!this.fieldStyle) {
      this.fieldStyle = document.createElement("style");
      this.fieldStyle.dataset.dsm = "vector-rows-fields";
      document.head.appendChild(this.fieldStyle);
    }
    if (this.fieldStyle.textContent !== css) this.fieldStyle.textContent = css;
  }

  private axes() {
    return this.dims === 3 ? ["x", "y", "z"] : ["x", "y"];
  }

  private valuesLatex(native: string) {
    const t = companion(native, "vrt");
    const axes = this.axes();
    const parts = [
      ...axes.map((a) => `${native}.${a}`),
      ...axes.map((a) => `${t}.${a}`),
    ];
    return String.raw`\left[${parts.join(",")}\right]`;
  }

  private samplesLatex(k: number, axis: string) {
    const l = `l_{vrp${k}}`;
    const h = `h_{vrp${k}}`;
    return String.raw`c_{vrp${k}}\left(${l}+\left(${h}-${l}\right)\frac{\left[0,...,${SAMPLES}\right]}{${SAMPLES}}\right).${axis}`;
  }

  private rangeLatex(k: number) {
    return String.raw`\left[l_{vrp${k}},h_{vrp${k}}\right]`;
  }

  private helper(latex: string): Helper {
    let helper = this.helpers.get(latex);
    if (!helper) {
      helper = this.calc.HelperExpression({ latex }) as unknown as Helper;
      this.helpers.set(latex, helper);
      helper.observe("listValue", () => this.requestViews());
    }
    return helper;
  }

  private requestViews() {
    if (this.frame !== undefined) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      if (this.active) this.cc.updateViews();
    });
  }

  /** A vector's components and tail, as Desmos last evaluated them. */
  valuesOf(id: string) {
    const read = this.reads.get(id)?.read;
    if (read?.kind !== "vector") return undefined;
    const v = this.helpers.get(this.valuesLatex(read.native))?.listValue;
    const d = this.dims;
    if (v?.length !== 2 * d || !v.every(Number.isFinite)) return undefined;
    return { n: v.slice(0, d), t: v.slice(d) };
  }

  private samplesOf(id: string) {
    const c = this.curves.get(id);
    if (!c) return undefined;
    const lists = this.axes().map(
      (axis) => this.helpers.get(this.samplesLatex(c.k, axis))?.listValue
    );
    const range = this.helpers.get(this.rangeLatex(c.k))?.listValue;
    const [xs] = lists;
    if (!xs || range?.length !== 2) return undefined;
    if (lists.some((l) => l?.length !== xs.length)) return undefined;
    // Each sample as a point: (x, y) or (x, y, z).
    const points = xs.map((_, i) => lists.map((l) => l![i]));
    return { points, lo: range[0], hi: range[1] };
  }

  // ---- the line under a row -----------------------------------------------

  rowStatus(model: ItemModel): Inserter {
    if (!this.active) return undefined;
    return () => RowLine(this, () => model.id);
  }

  /**
   * The calculator's own MathQuill settings, for the answers under rows:
   * without them a static view refuses \begin{bmatrix} and shows nothing.
   */
  answerConfig(): MathQuillConfig {
    return this.cc.getMathquillConfig({});
  }

  lineFor(id: string): LineInfo | undefined {
    const entry = this.reads.get(id);
    if (!entry)
      return (
        this.matrixLine(id) ??
        this.calculusLine(id) ??
        this.linearLine(id) ??
        this.nablaLine(id)
      );
    const { read } = entry;
    if (read.kind === "unsupported")
      return { label: "Not yet", error: read.message };
    const placement = this.livePlacement(id);
    const form: Form = placement.form ?? typedForm(entry.row.latex);
    // Desmos's own complaint, in the names the user typed.
    const analysis = (
      this.calc.expressionAnalysis as Record<
        string,
        { isError?: boolean; errorMessage?: string } | undefined
      >
    )[id];
    // A row Desmos cannot evaluate (r⃗(t) with t free, ∫ of a vector) may
    // still be worked out symbolically; then that is the answer.
    const workedFirst = this.worked.get(id)?.latex;
    if (analysis?.isError && analysis.errorMessage && workedFirst === undefined)
      return {
        label: "Vector",
        error: friendlyMessage(analysis.errorMessage),
      };
    if (read.kind === "curve") return { label: "Vector curve", form };
    if (read.kind === "field") {
      const arrows = arrowStyleOf(placement);
      if (this.dims === 3) return { label: "Vector field", form, arrows };
      const flow = placement.draw === "flow" && !entry.row.hidden;
      const error = this.flow?.errors.get(id) ?? this.flowFailures.get(id);
      return {
        label: "Vector field",
        form,
        draw: placement.draw ?? "arrows",
        ...(placement.draw === "flow" ? {} : { arrows }),
        ...(flow && error ? { error } : {}),
      };
    }
    const worked = this.worked.get(id)?.latex;
    const parts = worked === undefined ? undefined : components(worked);
    const exact = parts ? formatVector(parts, form) : worked;
    if (read.kind === "expression")
      return { label: "Vector expression", exact, form };
    const values = this.valuesOf(id);
    const on = placement.on ? this.curves.get(placement.on) : undefined;
    const curveRow = on && this.rows.find((r) => r.id === placement.on);
    const info: LineInfo = { label: "Vector", exact, form };
    if (values) {
      const name = read.name.replace(/_\{(.*)\}/, "$1");
      info.values = `${formatText(values.n.map(shown), form)}   |${name}| = ${shown(Math.hypot(...values.n))}`;
      if (!on && values.t.some((c) => c !== 0))
        info.tail = `from (${values.t.map(shown).join(", ")})`;
    }
    if (on && curveRow) {
      info.attached = `on row ${curveRow.index + 1} at ${on.curve.shown} = ${shown(placement.at ?? 0)}`;
      info.direction = placement.direction ?? "typed";
      info.length = placement.length ?? "typed";
    }
    return info;
  }

  /** A derivative or integral: Exact, Symbolic, Series or Numerical. */
  private calculusLine(id: string): LineInfo | undefined {
    const result = this.calculusResults.get(id);
    if (!this.calculusRows.has(id) || !result) return undefined;
    return { label: result.label, exact: result.latex, note: result.note };
  }

  /** A⁻¹, det, eigenvalues …: the answer, or why there is none yet. */
  private linearLine(id: string): LineInfo | undefined {
    const result = this.linearResults.get(id);
    if (!this.linearRows.has(id) || !result) return undefined;
    if (!result.latex) return { label: "Not yet", error: result.note };
    return { label: result.label, exact: result.latex };
  }

  /** A ∂ or ∇ row: its answer, a formula or a vector, or what is missing. */
  private nablaLine(id: string): LineInfo | undefined {
    const result = this.nablaResults.get(id);
    // A ∂ still being typed, or one in an equation another plugin reads,
    // such as ∂T/∂t = ∇²T: no line. A hint there read as a parse error
    // (Rafael, 2026-12-07).
    if (
      !result ||
      (this.nablaRows.get(id)?.nabla.kind === "unknown" &&
        result.label === "Not yet")
    )
      return undefined;
    if (result.error) return { label: result.label, error: result.error };
    const exact = result.parts
      ? String.raw`\left\langle ${result.parts.join(",")}\right\rangle`
      : result.latex;
    return { label: result.label, exact };
  }

  private writePlacement(id: string, next: Placement) {
    const vectorRows = Object.keys(next).length ? { ...next } : undefined;
    const dispatch = () =>
      this.cc.dispatch({
        type: "dsm-manage-metadata-update-for-expr",
        id,
        obj: { vectorRows },
      });
    if (this.dispatching()) setTimeout(dispatch, 0);
    else dispatch();
    this.schedule();
  }

  setDirection(id: string, direction: Direction) {
    const p = this.placementOf(id);
    this.writePlacement(id, {
      ...p,
      direction: direction === "typed" ? undefined : direction,
    });
  }

  setLength(id: string, length: Length) {
    const p = this.placementOf(id);
    this.writePlacement(id, {
      ...p,
      length: length === "typed" ? undefined : length,
    });
  }

  /** A field's arrows: their length, colour or opacity. */
  setArrows(id: string, change: ArrowStyle) {
    const p = this.placementOf(id);
    const next = { ...p };
    if (change.length !== undefined)
      next.arrowLength =
        change.length === "magnitude" ? "magnitude" : undefined;
    if (change.color !== undefined)
      next.arrowColor = change.color === "row" ? undefined : change.color;
    if (change.opacity !== undefined)
      next.arrowOpacity =
        change.opacity === "magnitude" ? "magnitude" : undefined;
    this.writePlacement(id, next);
    // Its colour is not in its LaTeX: the statement is sent again.
    this.resendNext.add(id);
  }

  /** Off its curve, the tail staying where it was. */
  detach(id: string) {
    const values = this.valuesOf(id);
    const p = this.placementOf(id);
    this.writePlacement(id, {
      tail: values ? [...values.t] : p.tail,
      ...(p.form ? { form: p.form } : {}),
    });
  }

  /**
   * How the row shows its vector: ⟨…⟩, [ … ] or a sum of î, ĵ, k̂. A row
   * defined by its components is rewritten in the new form too, so what is
   * typed and what is shown agree.
   */
  setForm(id: string, form: Form) {
    const p = this.placementOf(id);
    // Kept even for ⟨…⟩: a row typed with î shows ⟨…⟩ once that is chosen.
    this.writePlacement(id, { ...p, form });
    const entry = this.reads.get(id);
    if (!entry) return;
    const { row, read } = entry;
    let parts: string[] | undefined;
    if (read.kind === "vector") parts = components(read.value);
    else if (read.kind === "curve" || read.kind === "field")
      parts = [read.x, read.y, ...(read.z === undefined ? [] : [read.z])];
    const eq = row.latex.indexOf("=");
    if (!parts || eq < 0) return;
    const latex = row.latex.slice(0, eq + 1) + formatVector(parts, form);
    const write = () => this.calc.setExpression({ id, latex });
    if (this.dispatching()) setTimeout(write, 0);
    else write();
  }

  // ---- dragging -----------------------------------------------------------

  private graphRect() {
    return document
      .querySelector("canvas.dcg-graph-inner")
      ?.getBoundingClientRect();
  }

  private toMath(e: PointerEvent): [number, number] | undefined {
    const rect = this.graphRect();
    const b = this.calc.graphpaperBounds?.mathCoordinates;
    if (!rect || !b || !rect.width || !rect.height) return undefined;
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (px < 0 || py < 0 || px > rect.width || py > rect.height)
      return undefined;
    return [
      b.left + (px / rect.width) * (b.right - b.left),
      b.top - (py / rect.height) * (b.top - b.bottom),
    ];
  }

  /** Math units per screen pixel, across and up. */
  private perPixel(): [number, number] {
    const rect = this.graphRect();
    const b = this.calc.graphpaperBounds?.mathCoordinates;
    if (!rect || !b) return [1, 1];
    return [(b.right - b.left) / rect.width, (b.top - b.bottom) / rect.height];
  }

  /** Pixel distance between two math points. */
  private distance(a: readonly number[], b: readonly number[]) {
    const [sx, sy] = this.perPixel();
    return Math.hypot((a[0] - b[0]) / sx, (a[1] - b[1]) / sy);
  }

  /** The vector handle under the pointer: a tip first, then a tail or shaft. */
  private hit(p: [number, number]): { id: string; part: Part } | undefined {
    let best: { id: string; part: Part; d: number } | undefined;
    for (const [id, { row, read }] of this.reads) {
      if (read.kind !== "vector" || row.hidden) continue;
      const v = this.valuesOf(id);
      if (!v) continue;
      const tip = [v.t[0] + v.n[0], v.t[1] + v.n[1]];
      const placement = this.livePlacement(id);
      const tipFree =
        (placement.direction === undefined || !placement.on) &&
        literal(read.value) !== undefined;
      const dTip = this.distance(tip, p);
      if (tipFree && dTip < 10 && (!best || dTip < best.d))
        best = { id, part: "tip", d: dTip };
      // The shaft, by its closest point.
      const [sx, sy] = this.perPixel();
      const ax = v.t[0] / sx;
      const ay = v.t[1] / sy;
      const bx = tip[0] / sx;
      const by = tip[1] / sy;
      const qx = p[0] / sx;
      const qy = p[1] / sy;
      const len = (bx - ax) ** 2 + (by - ay) ** 2;
      const s = len
        ? Math.max(
            0,
            Math.min(1, ((qx - ax) * (bx - ax) + (qy - ay) * (by - ay)) / len)
          )
        : 0;
      const dShaft = Math.hypot(
        ax + s * (bx - ax) - qx,
        ay + s * (by - ay) - qy
      );
      if (dShaft < 6 && (!best || (best.part !== "tip" && dShaft < best.d)))
        best = { id, part: "tail", d: dShaft };
    }
    return best && { id: best.id, part: best.part };
  }

  private setCursor(part: Part | undefined, dragging = false) {
    const html = document.documentElement.classList;
    html.toggle("dsm-vr-grab", part !== undefined && !dragging);
    html.toggle("dsm-vr-grabbing", dragging);
  }

  private readonly onPointerDown = (e: PointerEvent) => {
    if (!this.active || this.dims !== 2 || e.button !== 0) return;
    const p = this.toMath(e);
    if (!p) return;
    const target = e.target as Element | null;
    if (!target?.closest?.(".dcg-graph-outer, .dcg-grapher")) return;
    // A J(A) or H(f) row's point p.
    const handle = this.matrixLayer?.handles.find(
      (h) => this.distance(h.at, p) < 10
    );
    if (handle) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.pointDrag = handle.id;
      this.drag = { id: handle.id, part: "tail", offset: [0, 0], tail: [0, 0] };
      this.setCursor("tail", true);
      return;
    }
    const hit = this.hit(p);
    if (!hit) return;
    const v = this.valuesOf(hit.id);
    if (!v) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.drag = {
      id: hit.id,
      part: hit.part,
      offset: [v.t[0] - p[0], v.t[1] - p[1]],
      tail: [v.t[0], v.t[1]],
    };
    this.setCursor(hit.part, true);
  };

  /** Desmos's own mouse and touch handlers see nothing of a drag. */
  private readonly onBlocked = (e: Event) => {
    if (this.drag) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    if (!this.active || this.dims !== 2) return;
    const p = this.toMath(e);
    if (!this.drag) {
      const part = p ? this.hit(p)?.part : undefined;
      if (part !== this.hover) {
        this.hover = part;
        this.setCursor(part);
      }
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!p) return;
    if (this.pointDrag) {
      const [sx, sy] = this.perPixel();
      this.pointOverrides.set(this.pointDrag, [
        roundTo(p[0], dragStep(sx)),
        roundTo(p[1], dragStep(sy)),
      ]);
      this.read();
      this.bridge?.setExtras(this.extras);
      this.requestViews();
      return;
    }
    const { id, part } = this.drag;
    const [sx, sy] = this.perPixel();
    const stepX = dragStep(sx);
    const stepY = dragStep(sy);
    const override = { ...this.overrides.get(id) };
    if (part === "tip") {
      const [tx, ty] = this.drag.tail;
      override.value = [roundTo(p[0] - tx, stepX), roundTo(p[1] - ty, stepY)];
    } else {
      const target: [number, number] = [
        p[0] + this.drag.offset[0],
        p[1] + this.drag.offset[1],
      ];
      const placement = this.livePlacement(id);
      const attachedTo = placement.on;
      const near = this.nearestOnCurves(
        target,
        attachedTo ? [attachedTo] : [...this.curves.keys()]
      );
      const keep = attachedTo ? 40 : 12;
      if (near && near.d < keep) {
        override.on = near.id;
        override.at = near.shown === "x" ? roundTo(target[0], stepX) : near.at;
        override.tail = undefined;
      } else {
        override.on = undefined;
        override.at = undefined;
        override.tail = [roundTo(target[0], stepX), roundTo(target[1], stepY)];
      }
    }
    this.overrides.set(id, override);
    this.read();
    this.bridge?.setExtras(this.extras);
    this.requestViews();
  };

  /**
   * The closest sampled point of these curves to `p`: in pixels on the flat
   * graph, in space as a share of the box's longest side.
   */
  private nearestOnCurves(p: readonly number[], ids: string[]) {
    let best: { id: string; at: number; d: number; shown: string } | undefined;
    const side = this.boxSide();
    const measure = (q: number[]) =>
      this.dims === 3
        ? Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / side
        : this.distance(q, p);
    for (const id of ids) {
      const c = this.curves.get(id);
      const samples = this.samplesOf(id);
      if (!c || !samples) continue;
      const row = this.rows.find((r) => r.id === id);
      if (!row || row.hidden) continue;
      const { points, lo, hi } = samples;
      for (let i = 0; i < points.length; i++) {
        if (!points[i].every(Number.isFinite)) continue;
        const d = measure(points[i]);
        if (!best || d < best.d)
          best = {
            id,
            d,
            shown: c.curve.shown,
            at:
              Number.isFinite(lo) && Number.isFinite(hi)
                ? Number((lo + ((hi - lo) * i) / SAMPLES).toPrecision(6))
                : 0,
          };
      }
    }
    return best;
  }

  private readonly onPointerUp = (e: PointerEvent) => {
    const { drag } = this;
    if (!drag) return;
    this.drag = undefined;
    this.setCursor(undefined);
    e.preventDefault();
    e.stopImmediatePropagation();
    const point = this.pointDrag;
    if (point) {
      this.pointDrag = undefined;
      const at = this.pointOverrides.get(point);
      this.pointOverrides.delete(point);
      if (at)
        this.writePlacement(point, { ...this.placementOf(point), point: at });
      return;
    }
    this.commit(drag.id);
  };

  /** A drag's live changes written to the row: its value, or its tail. */
  private commit(id: string) {
    const override = this.overrides.get(id);
    this.overrides.delete(id);
    const entry = this.reads.get(id);
    if (!override || entry?.read.kind !== "vector") {
      this.schedule();
      return;
    }
    if (override.value) {
      this.calc.setExpression({
        id,
        latex: String.raw`\overrightarrow{${entry.read.name}}=${formatVector(
          override.value.map(numberLatex),
          this.placementOf(id).form
        )}`,
      });
    } else {
      const { value: _value, ...placement } = override;
      const next: Placement = { ...this.placementOf(id), ...placement };
      if (next.on === undefined) {
        delete next.on;
        delete next.at;
      } else delete next.tail;
      this.writePlacement(
        id,
        Object.fromEntries(
          Object.entries(next).filter(([, v]) => v !== undefined)
        ) as Placement
      );
    }
  }

  // ---- dragging in space --------------------------------------------------

  /** The box's longest side, the unit nearness is judged by in space. */
  private boxSide() {
    const b = this.box();
    return Math.max(b.x[1] - b.x[0], b.y[1] - b.y[0], b.z[1] - b.z[0]);
  }

  /**
   * A tip and a tail handle for each shown vector. Desmos 3D drags no point
   * of its own, so the shared scene layer takes the press, moves the handle
   * in the plane facing the viewer, and lets go; the row is written once,
   * on release, as on the flat graph.
   */
  private placeHandles3D() {
    this.layer3d ??= new Scene3DLayer(this.calc);
    const probes: SceneProbe3D[] = [];
    const point = (v: readonly number[]) =>
      v.length === 3 ? ([v[0], v[1], v[2]] as const) : undefined;
    for (const [id, { row, read }] of this.reads) {
      if (read.kind !== "vector" || row.hidden) continue;
      const placement = this.livePlacement(id);
      const tipFree =
        (placement.direction === undefined || !placement.on) &&
        literal(read.value) !== undefined;
      probes.push({
        at: () => {
          const v = this.valuesOf(id);
          return v && point(v.t);
        },
        move: (to) => this.moveTail3D(id, to),
        release: () => this.commit(id),
      });
      if (tipFree)
        probes.push({
          at: () => {
            const v = this.valuesOf(id);
            return v && point(v.t.map((t, i) => t + v.n[i]));
          },
          move: (to) => {
            const v = this.valuesOf(id);
            if (!v) return;
            const step = dragStep(this.boxSide() / 600);
            this.moveLive(id, {
              value: to.map((c, i) => roundTo(c - v.t[i], step)),
            });
          },
          release: () => this.commit(id),
        });
    }
    this.layer3d.set([], probes);
  }

  /** A tail dragged in space: onto a curve when near one, else free. */
  private moveTail3D(id: string, to: readonly number[]) {
    const step = dragStep(this.boxSide() / 600);
    const attachedTo = this.livePlacement(id).on;
    const near = this.nearestOnCurves(
      to,
      attachedTo ? [attachedTo] : [...this.curves.keys()]
    );
    // A twenty-fifth of the box takes hold; a tenth lets go.
    const keep = attachedTo ? 0.1 : 0.04;
    this.moveLive(
      id,
      near && near.d < keep
        ? { on: near.id, at: near.at, tail: undefined }
        : {
            on: undefined,
            at: undefined,
            tail: to.map((c) => roundTo(c, step)),
          }
    );
  }

  /** A drag's change shown at once, written to the row on release. */
  private moveLive(id: string, change: Placement & { value?: number[] }) {
    this.overrides.set(id, { ...this.overrides.get(id), ...change });
    this.read();
    this.bridge?.setExtras(this.extras);
    this.requestViews();
  }

  afterDisable() {
    this.active = false;
    document.documentElement.classList.remove("dsm-vr-on");
    this.layer3d?.stop();
    this.layer3d = undefined;
    this.fieldStyle?.remove();
    this.fieldStyle = undefined;
    this.drag = undefined;
    this.overrides.clear();
    this.pointDrag = undefined;
    this.pointOverrides.clear();
    if (this.slideFrame !== undefined) cancelAnimationFrame(this.slideFrame);
    this.slideFrame = undefined;
    this.slideS = 1;
    this.showPlane(false);
    this.drawOrder?.stop();
    this.drawOrder = undefined;
    this.flow?.stop();
    this.flow = undefined;
    this.menu?.destroy();
    this.menu = undefined;
    this.matrixLayer = undefined;
    this.claimed = new Set();
    this.setCursor(undefined);
    document.removeEventListener("pointerdown", this.onPointerDown, true);
    document.removeEventListener("mousedown", this.onBlocked, true);
    document.removeEventListener("touchstart", this.onBlocked, true);
    document.removeEventListener("pointermove", this.onPointerMove, true);
    document.removeEventListener("pointerup", this.onPointerUp, true);
    document.removeEventListener("pointercancel", this.onPointerUp, true);
    this.bridge?.stop([
      ...this.reads.keys(),
      ...this.calculusRows.keys(),
      ...this.linearRows.keys(),
      ...this.matrixReads.keys(),
    ]);
    this.bridge = undefined;
    // Wrapped after installNames, so undone before it.
    releaseSpecialFunctions("vector-rows");
    this.restoreMathquill?.();
    this.restoreMathquill = undefined;
    this.stopArrows?.();
    this.stopArrows = undefined;
    releaseNotation("vector-rows");
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.calc.unobserve("graphpaperBounds.vectorRows");
    if (this.timer !== undefined) clearTimeout(this.timer);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.timer = undefined;
    this.frame = undefined;
    this.signature = "";
    this.resent = false;
    this.reads.clear();
    this.statements.clear();
    this.extras.clear();
  }
}
