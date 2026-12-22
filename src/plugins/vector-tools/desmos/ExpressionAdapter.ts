import type { Calc } from "#globals";
import type {
  ExpressionState,
  FolderState,
  GraphState,
  ItemState,
  Ticker,
} from "graph-state/state";

const VALID_ID = /^[A-Za-z][A-Za-z0-9_]*$/;
const VALID_COLOR = /^#(?:[\dA-Fa-f]{3}|[\dA-Fa-f]{6})$/;

export interface GeneratedExpressionSpec {
  id: string;
  latex: string;
  /** A note rather than an expression: these words, and no LaTeX. */
  note?: string;
  color?: string;
  colorLatex?: string;
  hidden?: boolean;
  secret?: boolean;
  folderId?: string;
  lineWidth?: string;
  pointSize?: string;
  lines?: boolean;
  points?: boolean;
  /** A slider for a definition `name=value`, between these bounds. */
  slider?: { min: string; max: string; step?: string };
  /**
   * For a slider: a rewrite keeps the value already in the graph, if the row
   * there still defines the same name, rather than putting the default back.
   */
  keepValue?: boolean;
  /**
   * The rest of how Desmos draws it, written as the graph state has it: a
   * preset's objects need fills, labels and parameter ranges the field's own
   * expressions never did.
   */
  style?: Pick<
    ExpressionState,
    | "lineStyle"
    | "lineOpacity"
    | "pointOpacity"
    | "fill"
    | "fillOpacity"
    | "showLabel"
    | "label"
    | "labelSize"
    | "labelOrientation"
    | "dragMode"
    | "clickableInfo"
    | "parametricDomain"
    | "parametricDomain3Du"
    | "parametricDomain3Dv"
  >;
}

export interface GeneratedFolderSpec {
  id: string;
  title: string;
  collapsed?: boolean;
  /**
   * The folder's own switch, its icon in the expression list: hidden, it
   * hides everything in it, and pressing the icon shows them, rows that are
   * hidden on their own staying hidden.
   */
  hidden?: boolean;
  /**
   * Write `hidden` even over a folder already in the graph: for one whose
   * icon follows a switch that the same write sets back to its default.
   */
  resetHidden?: boolean;
}

export interface GeneratedItemSnapshot {
  id: string;
  type: "expression" | "folder" | "table" | "text" | "image";
  latex?: string;
  hidden?: boolean;
  secret?: boolean;
  colorLatex?: string;
  folderId?: string;
}

/** A ticker to install alongside a generated field. */
export interface GeneratedTickerSpec {
  handlerLatex: string;
  minStepLatex: string;
}

interface DesmosExpressionAdapter {
  applyGeneratedSet: (
    namespace: string,
    folder: GeneratedFolderSpec | readonly GeneratedFolderSpec[],
    expressions: readonly GeneratedExpressionSpec[],
    options?: {
      ticker?: GeneratedTickerSpec | null;
      knownIDs?: readonly string[];
    }
  ) => void;
  removeGeneratedSet: (
    namespace: string,
    ownedIDs: readonly string[],
    clearTicker?: boolean
  ) => { strays: number };
  getTicker: () => Ticker | undefined;
  expressionExists: (id: string) => boolean;
  getGeneratedItems: (namespace: string) => GeneratedItemSnapshot[];
}

/**
 * The single calculator boundary used by Vector Tools.
 *
 * Every write goes through `getState`/`setState`, which is the only public
 * Desmos API that round-trips the properties a generated field needs. In
 * particular `setExpression` silently drops `folderId` and `colorLatex`, and
 * the `set-item-colorLatex` action is not handled by current Desmos builds, so
 * a field written through them renders in one flat color outside any folder.
 *
 * Writing the whole set in a single `setState` also makes generation atomic and
 * undoable, and keeps a regenerated field at its existing position in the
 * expression list instead of jumping to the end.
 */
export class CalculatorExpressionAdapter implements DesmosExpressionAdapter {
  constructor(private readonly calc: Calc) {}

  /** The graph's ticker, for a caller that has to decide whether it owns it. */
  getTicker(): Ticker | undefined {
    return this.calc.getState().expressions.ticker;
  }

  /**
   * @param options.ticker `undefined` leaves the graph's ticker alone, `null`
   * clears it, and an object installs it. Three states rather than two because a
   * field that does not animate must not disturb a ticker the user set up for
   * something else, and "no ticker wanted" and "clear the ticker" are different
   * intentions. Whether installing one is allowed is the caller's decision — a
   * ticker is graph-level, so this cannot tell ownership from the namespace.
   *
   * @param options.knownIDs every ID the caller's generator can produce, which
   * is not the same as the IDs it is writing now. One of them missing from
   * `expressions` means it is no longer wanted and should go; an ID in the
   * namespace that is *not* in this list belongs to somebody else.
   */
  applyGeneratedSet(
    namespace: string,
    folderOrFolders: GeneratedFolderSpec | readonly GeneratedFolderSpec[],
    expressions: readonly GeneratedExpressionSpec[],
    options: {
      ticker?: GeneratedTickerSpec | null;
      knownIDs?: readonly string[];
    } = {}
  ) {
    const { ticker, knownIDs } = options;
    // Several for a preset whose parts each have a folder; each folder is
    // written with its own expressions after it, in the order given.
    const folders: readonly GeneratedFolderSpec[] = Array.isArray(
      folderOrFolders
    )
      ? folderOrFolders
      : [folderOrFolders as GeneratedFolderSpec];
    if (folders.length === 0)
      throw new Error("A generated set needs a folder.");
    assertValidID(namespace, "generated namespace");
    for (const folder of folders) {
      assertFolderSpec(folder);
      assertWithinNamespace(folder.id, namespace, "generated folder");
    }
    const folderIDs = new Set(folders.map((f) => f.id));
    for (const expression of expressions) {
      assertExpressionSpec(expression);
      assertWithinNamespace(expression.id, namespace, "generated expression");
      if (
        expression.folderId !== undefined &&
        !folderIDs.has(expression.folderId)
      )
        throw new Error(
          `Generated expression ${expression.id} must live in the generated folder.`
        );
    }
    const duplicate = firstDuplicate([
      ...folders.map((f) => f.id),
      ...expressions.map((e) => e.id),
    ]);
    if (duplicate !== undefined)
      throw new Error(`Generated ID ${duplicate} is used twice in one field.`);

    const state = this.calc.getState();
    const owned: ItemState[] = [];
    const others: ItemState[] = [];
    for (const item of state.expressions.list) {
      (isWithinNamespace(item.id, namespace) ? owned : others).push(item);
    }
    assertOwnedItemsAreReplaceable(
      owned,
      folders,
      expressions,
      new Set(knownIDs ?? [])
    );

    const insertionIndex = firstOwnedIndex(state.expressions.list, namespace);
    // A folder already in the graph keeps whatever the user left it as:
    // a rewrite (a palette change rewrites the arrows) must not fold one
    // they opened to read, or hide one they switched on.
    const folderItem = (folder: GeneratedFolderSpec) => {
      const existing = owned.find((item) => item.id === folder.id) as
        | FolderState
        | undefined;
      return folderState(
        existing === undefined
          ? folder
          : {
              ...folder,
              collapsed: existing.collapsed,
              ...(folder.hidden === undefined || folder.resetHidden === true
                ? {}
                : { hidden: existing.hidden ?? false }),
            }
      );
    };
    const write = (spec: GeneratedExpressionSpec): ItemState =>
      spec.note === undefined
        ? expressionState(keptValue(spec, owned))
        : {
            type: "text",
            id: spec.id,
            text: spec.note,
            ...(spec.folderId === undefined ? {} : { folderId: spec.folderId }),
          };
    const generated: ItemState[] = folders.flatMap((folder, i) => [
      folderItem(folder),
      ...expressions
        .filter((e) =>
          // Those in no folder follow the first, as they always have.
          e.folderId === undefined ? i === 0 : e.folderId === folder.id
        )
        .map(write),
    ]);
    state.expressions.list =
      insertionIndex === undefined
        ? [...others, ...generated]
        : [
            ...others.slice(0, insertionIndex),
            ...generated,
            ...others.slice(insertionIndex),
          ];
    if (ticker === null) delete state.expressions.ticker;
    else if (ticker !== undefined) {
      state.expressions.ticker = { ...ticker, playing: true, open: true };
    }
    this.setState(state);
  }

  /**
   * Removes exactly the items this field generated, and nothing else.
   *
   * `ownedIDs` rather than the namespace alone, because sharing a prefix is not
   * the same as being ours: an expression the user named
   * `vector_tools_vf_default_scratch` matches the namespace and was being
   * deleted along with the field. Anything left inside the namespace afterwards
   * is reported back rather than removed, so a stray item survives Remove and
   * the caller can say it is still there.
   */
  removeGeneratedSet(
    namespace: string,
    ownedIDs: readonly string[],
    clearTicker = false
  ) {
    assertValidID(namespace, "generated namespace");
    const removable = new Set(
      ownedIDs.filter((id) => isWithinNamespace(id, namespace))
    );
    const state = this.calc.getState();
    const remaining = state.expressions.list.filter(
      (item) => !removable.has(item.id)
    );
    const strays = remaining.filter((item) =>
      isWithinNamespace(item.id, namespace)
    ).length;
    const removedTicker = clearTicker && state.expressions.ticker !== undefined;
    if (remaining.length === state.expressions.list.length && !removedTicker) {
      return { strays };
    }
    state.expressions.list = remaining;
    // A ticker is graph-level, so removing the expressions would otherwise
    // leave one running against a variable that no longer exists.
    if (removedTicker) delete state.expressions.ticker;
    this.setState(state);
    return { strays };
  }

  expressionExists(id: string) {
    assertValidID(id, "expression ID");
    return this.calc.controller.getItemModel(id)?.type === "expression";
  }

  getGeneratedItems(namespace: string): GeneratedItemSnapshot[] {
    assertValidID(namespace, "generated namespace");
    return this.calc
      .getState()
      .expressions.list.filter((item) => isWithinNamespace(item.id, namespace))
      .map((item) => {
        const expression = item as ExpressionState;
        return {
          id: item.id,
          type: item.type,
          latex: item.type === "expression" ? expression.latex : undefined,
          hidden:
            item.type === "expression"
              ? (expression.hidden ?? false)
              : undefined,
          secret: item.secret ?? false,
          colorLatex:
            item.type === "expression" ? expression.colorLatex : undefined,
          folderId: item.type === "folder" ? undefined : (item as any).folderId,
        };
      });
  }

  private setState(state: GraphState) {
    this.calc.setState(state, { allowUndo: true });
  }
}

/** `spec`, with the graph's own value if it asks to keep one. */
function keptValue(
  spec: GeneratedExpressionSpec,
  owned: readonly ItemState[]
): GeneratedExpressionSpec {
  if (spec.keepValue !== true) return spec;
  const current = owned.find((item) => item.id === spec.id);
  if (current?.type !== "expression") return spec;
  const latex = current.latex ?? "";
  const name = spec.latex.slice(0, spec.latex.indexOf("=") + 1);
  return name !== "" && latex.startsWith(name) && latex.length > name.length
    ? { ...spec, latex }
    : spec;
}

function folderState(spec: GeneratedFolderSpec): FolderState {
  const folder: FolderState = {
    type: "folder",
    id: spec.id,
    title: spec.title,
  };
  if (spec.collapsed !== undefined) folder.collapsed = spec.collapsed;
  if (spec.hidden !== undefined) folder.hidden = spec.hidden;
  return folder;
}

function expressionState(spec: GeneratedExpressionSpec): ExpressionState {
  const expression: ExpressionState = {
    type: "expression",
    id: spec.id,
    latex: spec.latex,
    color: spec.color ?? "#2d70b3",
    hidden: spec.hidden ?? false,
  };
  if (spec.folderId !== undefined) expression.folderId = spec.folderId;
  if (spec.colorLatex !== undefined) expression.colorLatex = spec.colorLatex;
  if (spec.secret !== undefined) expression.secret = spec.secret;
  if (spec.lineWidth !== undefined) expression.lineWidth = spec.lineWidth;
  if (spec.pointSize !== undefined) expression.pointSize = spec.pointSize;
  if (spec.lines !== undefined) expression.lines = spec.lines;
  if (spec.points !== undefined) expression.points = spec.points;
  if (spec.style !== undefined) Object.assign(expression, spec.style);
  if (spec.slider !== undefined) {
    expression.slider = {
      hardMin: true,
      hardMax: true,
      min: spec.slider.min,
      max: spec.slider.max,
      ...(spec.slider.step !== undefined ? { step: spec.slider.step } : {}),
    };
  }
  return expression;
}

/**
 * Refuse to overwrite anything in the namespace that this field does not
 * already own, so a stray user item that happens to share the prefix is
 * reported instead of silently deleted.
 */
function assertOwnedItemsAreReplaceable(
  owned: readonly ItemState[],
  folders: readonly GeneratedFolderSpec[],
  expressions: readonly GeneratedExpressionSpec[],
  known: ReadonlySet<string>
) {
  const expected = new Map<string, "folder" | "expression" | "text">([
    ...folders.map((f) => [f.id, "folder"] as const),
    ...expressions.map(
      (e) => [e.id, e.note === undefined ? "expression" : "text"] as const
    ),
  ]);
  for (const item of owned) {
    const expectedType = expected.get(item.id);
    if (expectedType === undefined) {
      // Two different things look the same here, and only one of them is safe
      // to delete. An ID this generator can produce but this plan left out is
      // ours and no longer wanted — the curve after its checkbox is cleared,
      // `f_function` after switching off gradient mode — and the rebuild below
      // is how it goes. Anything else shares the prefix by coincidence and is
      // somebody's own expression, which is what used to be deleted silently.
      if (known.has(item.id)) continue;
      throw new Error(
        `${item.id} is not part of this field, but shares its namespace. Rename or remove it, or rename the field, and try again.`
      );
    }
    if (item.type !== expectedType) {
      throw new Error(
        `Generated ID ${item.id} is already used by a ${item.type}.`
      );
    }
  }
}

function firstOwnedIndex(items: readonly ItemState[], namespace: string) {
  let seenOthers = 0;
  for (const item of items) {
    if (isWithinNamespace(item.id, namespace)) return seenOthers;
    seenOthers++;
  }
  return undefined;
}

function firstDuplicate(ids: readonly string[]) {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) return id;
    seen.add(id);
  }
  return undefined;
}

function assertFolderSpec(spec: GeneratedFolderSpec) {
  assertValidID(spec.id, "folder ID");
  if (spec.title.trim().length === 0) {
    throw new Error("Generated folder title must not be empty.");
  }
}

function assertExpressionSpec(spec: GeneratedExpressionSpec) {
  assertValidID(spec.id, "expression ID");
  assertValidIDMaybe(spec.folderId, "folder ID");
  if (spec.note === undefined && spec.latex.trim().length === 0) {
    throw new Error("Generated expression LaTeX must not be empty.");
  }
  if (spec.color !== undefined && !VALID_COLOR.test(spec.color)) {
    throw new Error("Generated expression color must be a hex color.");
  }
}

function assertValidIDMaybe(value: string | undefined, label: string) {
  if (value !== undefined) assertValidID(value, label);
}

function assertValidID(value: string, label: string) {
  if (!VALID_ID.test(value)) {
    throw new Error(`${label} must be a valid Desmos identifier.`);
  }
}

function assertWithinNamespace(id: string, namespace: string, label: string) {
  if (!isWithinNamespace(id, namespace)) {
    throw new Error(`${label} ${id} is outside the ${namespace} namespace.`);
  }
}

function isWithinNamespace(id: string, namespace: string) {
  return id === namespace || id.startsWith(`${namespace}_`);
}
