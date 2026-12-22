/**
 * Rows of a preset the calculator is handed as something cheaper than they
 * say, while the extension runs: what the plugin draws in their place, and
 * what is switched off.
 *
 * A saved graph carries the rows as they are to whoever opens it. Here the
 * calculator reads a stand-in for some of them, so nothing in the graph has
 * to be changed back before it is saved.
 */
import type {
  Evaluator,
  Statement,
} from "../../../symbolic/evaluatorStatements";

/** What a row is handed as, by the row's id; undefined for as it is. */
export type StandIns = ReadonlyMap<string, string>;

export class NativeSwitch {
  private readonly original: Evaluator["popChangeSet"] | undefined;
  private readonly wrapped: Evaluator["popChangeSet"] | undefined;
  private active = false;

  constructor(
    private readonly evaluator: Evaluator | undefined,
    private standIns: StandIns
  ) {
    if (
      typeof evaluator?.popChangeSet !== "function" ||
      typeof evaluator.addStatement !== "function"
    )
      return;
    this.active = true;
    this.original = evaluator.popChangeSet;
    this.wrapped = () => {
      const change = this.original!.call(evaluator);
      if (!this.active || !change?.statements) return change;
      let statements: Record<string, Statement> | undefined;
      for (const [id, latex] of this.standIns) {
        const row = change.statements[id];
        if (typeof row?.latex !== "string") continue;
        statements ??= { ...change.statements };
        statements[id] = { ...row, latex };
      }
      return statements === undefined ? change : { ...change, statements };
    };
    evaluator.popChangeSet = this.wrapped;
    this.resend(standIns.keys());
  }

  /** Whether this evaluator could be reached, and still is. */
  get running() {
    return this.active;
  }

  /** Changes what stands in; only rows it changes for are read again. */
  set(next: StandIns) {
    if (!this.active) return;
    const last = this.standIns;
    this.standIns = next;
    this.resend(
      [...new Set([...last.keys(), ...next.keys()])].filter(
        (id) => last.get(id) !== next.get(id)
      )
    );
  }

  /** Has the calculator read these rows again, those the graph has. */
  private resend(ids: Iterable<string>) {
    const held: Record<string, Statement> | undefined =
      this.evaluator?.changeSets?.cumulativeChangeSet?.statements;
    for (const id of ids) {
      const row = held?.[id];
      if (row !== undefined) this.evaluator!.addStatement(row);
    }
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    // Another wrapper may sit above ours: then ours only passes things on.
    if (this.evaluator!.popChangeSet === this.wrapped)
      this.evaluator!.popChangeSet = this.original!;
    this.resend(this.standIns.keys());
  }
}
