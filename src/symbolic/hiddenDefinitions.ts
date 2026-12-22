/**
 * The whole special-function library, defined where nobody sees it.
 *
 * Each definition is a statement handed straight to Desmos's evaluator
 * (evaluatorStatements.ts): every row can call Γ, Li₃ or W₀, yet nothing is
 * in the expression list, in the saved state, or on the graph. Earlier they
 * went into a secret folder in the graph; that folder is taken out of a
 * graph that still has one, since a function defined twice is an error.
 *
 * A function the user defines in a row of their own is theirs: its hidden
 * definition is withdrawn while the row is there.
 */
import { definitionEntries, SPECIAL_FUNCTIONS } from "./special";
import { rememberByText } from "./remember";
import {
  statementOf,
  type ChangeSet,
  type Evaluator,
  type Statement,
} from "./evaluatorStatements";

/** The id of a hidden definition: its symbol, and which of its lines. */
const ID_PREFIX = "dsm-sf-hidden-";
export const HIDDEN_ID_PREFIX = ID_PREFIX;

interface Entry {
  symbol: string;
  latex: string;
  /** What a row defining the same function starts with, spaces removed. */
  head: string;
}

/** Every definition in dependency order, with its id and head. */
function library(): Map<string, Entry> {
  const out = new Map<string, Entry>();
  const counts = new Map<string, number>();
  for (const { symbol, latex } of definitionEntries(
    SPECIAL_FUNCTIONS.map((f) => f.symbol)
  )) {
    const i = counts.get(symbol) ?? 0;
    counts.set(symbol, i + 1);
    const id = `${ID_PREFIX}${symbol.replace(/[^a-zA-Z0-9]/g, "")}-${i}`;
    const compact = latex.replace(/\s/g, "");
    const head = compact.slice(0, compact.indexOf("\\left(") + 6);
    out.set(id, { symbol, latex, head });
  }
  return out;
}

export class HiddenDefinitions {
  private readonly original: Evaluator["popChangeSet"];
  private readonly wrapped: Evaluator["popChangeSet"];
  private readonly all = library();
  /** The functions of ours a row defines for itself. */
  private readonly definedBy = rememberByText((latex): readonly string[] => {
    const row = latex.replace(/\s/g, "");
    if (!row.includes("=")) return [];
    return [...this.all.values()]
      .filter((entry) => row.startsWith(entry.head))
      .map((entry) => entry.symbol);
  });
  /** What the evaluator holds of ours, by id. */
  private readonly held = new Map<string, Statement>();
  private active = true;

  constructor(
    private readonly evaluator: Evaluator,
    /** The LaTeX of the user's rows, to leave their own definitions alone. */
    private readonly rowLatex: () => string[]
  ) {
    this.original = evaluator.popChangeSet;
    this.wrapped = () => {
      const change = this.original.call(evaluator);
      if (!this.active || !change) return change;
      if (!change.statements && !change.isCompleteState) return change;
      return this.withOurs(change);
    };
    evaluator.popChangeSet = this.wrapped;
    // In now, not at the next edit: a graph loaded with Γ in it evaluates.
    const { changed } = this.diff();
    for (const id of changed) evaluator.addStatement(this.held.get(id)!);
  }

  /** The ids that should be held: all but those a row defines itself. */
  private wanted(): Set<string> {
    const theirs = new Set(this.rowLatex().flatMap(this.definedBy));
    return new Set(
      [...this.all].filter(([, e]) => !theirs.has(e.symbol)).map(([id]) => id)
    );
  }

  private diff() {
    const want = this.wanted();
    const removed = [...this.held.keys()].filter((id) => !want.has(id));
    for (const id of removed) this.held.delete(id);
    const changed: string[] = [];
    for (const id of want)
      if (!this.held.has(id)) {
        this.held.set(id, statementOf(id, { latex: this.all.get(id)!.latex }));
        changed.push(id);
      }
    return { changed, removed };
  }

  private withOurs(change: ChangeSet): ChangeSet {
    const statements: Record<string, Statement> = { ...change.statements };
    const { changed, removed } = this.diff();
    // A whole new state starts the evaluator afresh: everything goes in.
    for (const id of change.isCompleteState ? this.held.keys() : changed)
      statements[id] = this.held.get(id)!;
    if (removed.length)
      queueMicrotask(() => {
        for (const id of removed)
          if (!this.held.has(id)) this.evaluator.removeStatement(id);
      });
    return { ...change, statements };
  }

  stop() {
    this.active = false;
    for (const id of this.held.keys()) this.evaluator.removeStatement(id);
    this.held.clear();
    // Another wrapper may sit above ours: then ours only stops adding.
    if (this.evaluator.popChangeSet === this.wrapped)
      this.evaluator.popChangeSet = this.original;
  }
}
