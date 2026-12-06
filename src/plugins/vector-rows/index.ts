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
  type Dimensions,
  type VectorRow,
} from "./syntax";
import { definitionsOf, workOut, type Worked } from "./symbolic";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import {
  attachedVector,
  curveOfRow,
  dragStep,
  numberLatex,
  orDefault,
  PARAMETER,
  roundTo,
  tailLatex,
  validPlacement,
  type Curve,
  type Direction,
  type Length,
  type Placement,
} from "./placement";
import { watchArrows } from "./arrow";
import { RowLine, type LineInfo } from "./RowLine";
import "./style.less";

interface Row {
  id: string;
  latex: string;
  hidden: boolean;
  index: number;
  domain?: { min?: string; max?: string };
}

interface Helper {
  listValue?: number[];
  observe: (event: string, cb: () => void) => void;
}

/** A name's companion identifier: v_{vec} → v_{vrt}, its tail. */
const companion = (native: string, tag: string) =>
  native.replace("_{vec", `_{${tag}`);

/** Typed in rows as operator names: vec(v), proj(u,v), unit(v), angle(u,v). */
const OPERATOR_NAMES = ["vec", "proj", "unit", "angle", "cross"];

const SAMPLES = 200;

/** ⟨a, b⟩ as numbers, when that is exactly what was typed. */
function literal(value: string): [number, number] | undefined {
  const v = value.trim();
  if (!v.startsWith("\\left\\langle") || groupEnd(v, 0) !== v.length)
    return undefined;
  const inside = v.slice("\\left\\langle".length, -"\\right\\rangle".length);
  const parts = splitTop(inside).map((p) => Number(p.replace(/\s/g, "")));
  return parts.length === 2 && parts.every(Number.isFinite)
    ? [parts[0], parts[1]]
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
  offset: [number, number];
  tail: [number, number];
}

export default class VectorRows extends PluginController {
  static id = "vector-rows" as const;
  static enabledByDefault = true;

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
  private extras = new Map<string, Extra>();
  /** Curves a vector can be attached to, by row id. */
  private readonly curves = new Map<string, { k: number; curve: Curve }>();
  /** Each curve row's number in the plugin's names, kept for good. */
  private readonly curveNumbers = new Map<string, number>();
  /** Live changes while dragging, written to the row when the drag ends. */
  private readonly overrides = new Map<
    string,
    Placement & { value?: [number, number] }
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
    this.stopArrows = watchArrows();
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
    const wrapped = function (this: unknown, e: unknown) {
      const config = original.call(this, e);
      const have = new Set((config.autoOperatorNames ?? "").split(/\s+/));
      const missing = OPERATOR_NAMES.filter((n) => !have.has(n));
      if (missing.length)
        config.autoOperatorNames =
          `${config.autoOperatorNames ?? ""} ${missing.join(" ")}`.trim();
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
    const rows = this.expressionRows();
    const bounds = this.calc.graphpaperBounds?.mathCoordinates;
    const signature = JSON.stringify([
      rows,
      rows.map((r) => this.dsm.metadata?.getDsmItemModel(r.id)?.vectorRows),
      [...this.overrides],
      bounds && [bounds.left, bounds.right, bounds.bottom, bounds.top],
    ]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.rows = rows;
    this.reads.clear();
    for (const row of rows) {
      const read = readRow(row.latex, this.dims);
      if (read) this.reads.set(row.id, { row, read });
    }
    // Attaching and dragging are on the flat graph only, so far.
    if (this.dims === 2) this.findCurves();
    else this.curves.clear();
    this.workOutRows();
    const statements = new Map<string, string>();
    const extras = new Map<string, Extra>();
    for (const { row, read } of this.reads.values())
      statements.set(row.id, this.translateRow(row, read, extras));
    for (const [id, { k, curve }] of this.curves) {
      extras.set(`dsm-vr-curve-${id}`, {
        latex: String.raw`c_{vrp${k}}\left(${PARAMETER}\right)=${curve.body}`,
      });
      const lo = curve.lo ?? numberLatex(bounds?.left ?? -10);
      const hi = curve.hi ?? numberLatex(bounds?.right ?? 10);
      extras.set(`dsm-vr-lo-${id}`, { latex: `l_{vrp${k}}=${lo}` });
      extras.set(`dsm-vr-hi-${id}`, { latex: `h_{vrp${k}}=${hi}` });
    }
    this.statements = statements;
    this.extras = extras;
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
    const definitions = definitionsOf(reads.map(({ read }) => read));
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
      const worked = workOut(value, definitions, this.dims, cfg);
      if (worked) this.worked.set(row.id, worked);
    }
  }

  /** The curves vectors can be attached to: every other row that draws one. */
  private findCurves() {
    this.curves.clear();
    for (const row of this.rows) {
      const read = this.reads.get(row.id)?.read;
      let curve: Curve | undefined;
      if (read?.kind === "curve") {
        const part = (c: string) =>
          renameVariable(translateLatex(c), read.parameter, PARAMETER);
        curve = {
          body: String.raw`\left(${part(read.x)},${part(read.y)}\right)`,
          lo: orDefault(row.domain?.min, "0"),
          hi: orDefault(row.domain?.max, "1"),
          shown: read.parameter,
        };
      } else if (!read) curve = curveOfRow(row.latex, row.domain);
      if (!curve) continue;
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
        // In space a vector is drawn from the origin, for now.
        const placement = space ? {} : this.livePlacement(row.id);
        const value = placement.value
          ? String.raw`\left\langle ${numberLatex(placement.value[0])},${numberLatex(placement.value[1])}\right\rangle`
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
            raw
          );
        }
        extras.set(`dsm-vr-def-${row.id}`, {
          latex: `${read.native}=${definition}`,
        });
        extras.set(`dsm-vr-tail-${row.id}`, {
          latex: `${tail}=${space ? O : tailLatex(placement, c)}`,
        });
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
        extras.set(`dsm-vr-def-${row.id}`, {
          latex: String.raw`${read.native}\left(x,y\right)=\operatorname{vector}\left(${O},\left(${translate(read.x)},${translate(read.y)}\right)\right)`,
        });
        const g = this.grid();
        extras.set(`dsm-vr-grid-${row.id}`, { latex: `${grid}=${g.latex}` });
        extras.set(`dsm-vr-step-${row.id}`, {
          latex: `${step}=${numberLatex(g.step)}`,
        });
        const v = String.raw`${read.native}\left(${grid}.x,${grid}.y\right)`;
        return String.raw`\operatorname{vector}\left(${grid},${grid}+0.8${step}\frac{${v}}{\max\left(\left|${v}\right|\right)}\right)`;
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

  // ---- outside the evaluator: typing, geometry mode, helpers --------------

  private update() {
    if (!this.active || !this.bridge) return;
    if (this.dispatching()) {
      this.schedule();
      return;
    }
    // Typing: vec(v) becomes v⃗, <a,b> becomes ⟨a,b⟩.
    for (const row of this.expressionRows()) {
      const next = rewriteTyped(row.latex);
      if (next !== row.latex)
        this.calc.setExpression({ id: row.id, latex: next });
    }
    this.read();
    // The 3D calculator has vectors already; the graphing one needs its
    // evaluator in geometry mode for them.
    this.bridge.setGeometry(this.dims === 2 && this.reads.size > 0);
    this.bridge.setExtras(this.extras);
    if (!this.resent) {
      this.resent = true;
      this.bridge.resend(this.reads.keys());
    }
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
      for (const axis of ["x", "y"]) this.helper(this.samplesLatex(k, axis));
      this.helper(this.rangeLatex(k));
    }
  }

  private valuesLatex(native: string) {
    const t = companion(native, "vrt");
    const axes = this.dims === 3 ? ["x", "y", "z"] : ["x", "y"];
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
    const xs = this.helpers.get(this.samplesLatex(c.k, "x"))?.listValue;
    const ys = this.helpers.get(this.samplesLatex(c.k, "y"))?.listValue;
    const range = this.helpers.get(this.rangeLatex(c.k))?.listValue;
    return xs && ys && range?.length === 2 && xs.length === ys.length
      ? { xs, ys, lo: range[0], hi: range[1] }
      : undefined;
  }

  // ---- the line under a row -----------------------------------------------

  rowStatus(model: ItemModel): Inserter {
    if (!this.active) return undefined;
    return () => RowLine(this, () => model.id);
  }

  lineFor(id: string): LineInfo | undefined {
    const entry = this.reads.get(id);
    if (!entry) return undefined;
    const { read } = entry;
    if (read.kind === "unsupported")
      return { label: "Not yet", error: read.message };
    if (read.kind === "curve") return { label: "Vector curve" };
    if (read.kind === "field") return { label: "Vector field" };
    const exact = this.worked.get(id)?.latex;
    if (read.kind === "expression")
      return { label: "Vector expression", exact };
    const values = this.valuesOf(id);
    const placement = this.livePlacement(id);
    const on = placement.on ? this.curves.get(placement.on) : undefined;
    const curveRow = on && this.rows.find((r) => r.id === placement.on);
    const info: LineInfo = { label: "Vector", exact };
    if (values) {
      const name = read.name.replace(/_\{(.*)\}/, "$1");
      info.values = `⟨${values.n.map(shown).join(", ")}⟩   |${name}| = ${shown(Math.hypot(...values.n))}`;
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

  /** Off its curve, the tail staying where it was. */
  detach(id: string) {
    const values = this.valuesOf(id);
    const p = this.placementOf(id);
    this.writePlacement(id, {
      tail: values ? [values.t[0], values.t[1]] : p.tail,
    });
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

  /** The closest sampled point of these curves to `p`, in pixels. */
  private nearestOnCurves(p: [number, number], ids: string[]) {
    let best: { id: string; at: number; d: number; shown: string } | undefined;
    for (const id of ids) {
      const c = this.curves.get(id);
      const samples = this.samplesOf(id);
      if (!c || !samples) continue;
      const row = this.rows.find((r) => r.id === id);
      if (!row || row.hidden) continue;
      const { xs, ys, lo, hi } = samples;
      for (let i = 0; i < xs.length; i++) {
        if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) continue;
        const d = this.distance([xs[i], ys[i]], p);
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
    const override = this.overrides.get(drag.id);
    this.overrides.delete(drag.id);
    const entry = this.reads.get(drag.id);
    if (!override || entry?.read.kind !== "vector") {
      this.schedule();
      return;
    }
    if (override.value) {
      const [a, b] = override.value;
      this.calc.setExpression({
        id: drag.id,
        latex: String.raw`\overrightarrow{${entry.read.name}}=\left\langle ${numberLatex(a)},${numberLatex(b)}\right\rangle`,
      });
    } else {
      const { value: _value, ...placement } = override;
      const next: Placement = { ...this.placementOf(drag.id), ...placement };
      if (next.on === undefined) {
        delete next.on;
        delete next.at;
      } else delete next.tail;
      this.writePlacement(
        drag.id,
        Object.fromEntries(
          Object.entries(next).filter(([, v]) => v !== undefined)
        ) as Placement
      );
    }
  };

  afterDisable() {
    this.active = false;
    this.drag = undefined;
    this.overrides.clear();
    this.setCursor(undefined);
    document.removeEventListener("pointerdown", this.onPointerDown, true);
    document.removeEventListener("mousedown", this.onBlocked, true);
    document.removeEventListener("touchstart", this.onBlocked, true);
    document.removeEventListener("pointermove", this.onPointerMove, true);
    document.removeEventListener("pointerup", this.onPointerUp, true);
    document.removeEventListener("pointercancel", this.onPointerUp, true);
    this.bridge?.stop([...this.reads.keys()]);
    this.bridge = undefined;
    this.restoreMathquill?.();
    this.restoreMathquill = undefined;
    this.stopArrows?.();
    this.stopArrows = undefined;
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
