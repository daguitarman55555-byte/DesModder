/**
 * A field row drawn as flow: particles carried along the field, the way
 * Vector Tools draws its own field (Rafael, 2026-12-07). One row at a time,
 * because one overlay canvas carries one field.
 *
 * Everything here is shared, not borrowed from Vector Tools: the overlay and
 * its renderer are src/field-rendering, the compiler is latexToGLSL, and the
 * names a field may use are read from the expression list by
 * scanDefinitions, as Vector Tools reads them.
 */
import { FlowOverlay } from "../../field-rendering/FlowOverlay";
import { DEFAULT_FLOW_OPTIONS } from "../../field-rendering/FlowRenderer";
import { compileFieldComponentToGLSL } from "../../field-rendering/latexToGLSL";
import { scanDefinitions } from "../../field-rendering/environment";
import type { FlowField } from "../../field-rendering/field";
import { identifierLatex } from "../../field-rendering/identifiers";
import type { Calc, ItemModel } from "#globals";

/** The row drawn as flow: its id and its two components as typed. */
export interface FlowRow {
  id: string;
  x: string;
  y: string;
}

interface ValueHelper {
  numericValue: number;
  observe: (event: string, callback: () => void) => void;
  unobserve: (event: string) => void;
}

/** Ids of the plugin's own helper rows, which a field may not read. */
const OWN_ROWS = "dsm-vr";

export class RowFlow {
  private readonly overlay: FlowOverlay;
  /** What is drawing now: the row and the source it was compiled from. */
  private key?: string;
  private readonly helpers = new Map<string, ValueHelper>();
  /** Why the row's flow is not drawn, by row id. */
  readonly errors = new Map<string, string>();

  constructor(
    private readonly calc: Calc,
    onError: (id: string | undefined, message: string | undefined) => void
  ) {
    this.overlay = new FlowOverlay(
      calc,
      {
        onError: (message) => onError(this.drawing, message),
        onRecovered: () => onError(this.drawing, undefined),
      },
      {
        canvasId: "dsm-vector-rows-flow-canvas",
        boundsObserverKey: "graphpaperBounds.dsm-vector-rows-flow",
      }
    );
  }

  private drawing?: string;

  /**
   * Draws `row` as flow, or nothing when it is undefined. Must not run while
   * Desmos is dispatching: a helper made then throws (see
   * desmos-no-dispatch-in-render).
   */
  show(row: FlowRow | undefined, models: readonly ItemModel[]) {
    this.errors.clear();
    if (!row) {
      this.stop();
      return;
    }
    const env = scanDefinitions(models, OWN_ROWS);
    const p = compileFieldComponentToGLSL(row.x, env);
    const q = compileFieldComponentToGLSL(row.y, env);
    if (!p.ok || !q.ok) {
      this.errors.set(
        row.id,
        `Flow: ${p.ok ? (q.ok ? "" : q.error) : p.error}`
      );
      this.stop();
      return;
    }
    const helpers = [...p.helpers];
    for (const h of q.helpers)
      if (!helpers.some((g) => g.name === h.name)) helpers.push(h);
    const field: FlowField = {
      kind: "components",
      p: p.glsl,
      q: q.glsl,
      helpers,
      params: [...new Set([...p.params, ...q.params])],
      usesTime: p.usesTime || q.usesTime,
    };
    const key = JSON.stringify([row.id, field]);
    this.drawing = row.id;
    if (key !== this.key || !this.overlay.isRunning) {
      this.key = key;
      this.overlay.start(field, { ...DEFAULT_FLOW_OPTIONS });
    }
    this.watch(field.params ?? []);
  }

  /** Keeps each slider the field reads current, as it is dragged too. */
  private watch(names: readonly string[]) {
    for (const [name, helper] of this.helpers)
      if (!names.includes(name)) {
        helper.unobserve("numericValue");
        this.helpers.delete(name);
      }
    for (const name of names) {
      if (this.helpers.has(name)) continue;
      const helper = this.calc.HelperExpression({
        latex: identifierLatex(name),
      }) as unknown as ValueHelper;
      helper.observe("numericValue", () => this.push());
      this.helpers.set(name, helper);
    }
    this.push();
  }

  private push() {
    const values = new Map<string, number>();
    for (const [name, helper] of this.helpers)
      if (Number.isFinite(helper.numericValue))
        values.set(name, helper.numericValue);
    this.overlay.setParameters(values);
  }

  stop() {
    for (const helper of this.helpers.values())
      helper.unobserve("numericValue");
    this.helpers.clear();
    this.key = undefined;
    this.drawing = undefined;
    this.overlay.stop();
  }
}
