/**
 * What a preset's graph draws for itself where the extension is not, kept off
 * while it is.
 *
 * A row in the graph says 1, "draw them yourself"; a saved graph carries it to
 * whoever opens it. Here the calculator is handed 0 for that row in place of
 * what it says, so the two are never drawn over each other, and nothing in
 * the graph has to be changed back before it is saved.
 */
import type {
  Evaluator,
  Statement,
} from "../../../symbolic/evaluatorStatements";

export class NativeSwitch {
  private readonly original: Evaluator["popChangeSet"] | undefined;
  private readonly wrapped: Evaluator["popChangeSet"] | undefined;
  private active = false;

  constructor(
    private readonly evaluator: Evaluator | undefined,
    private readonly id: string,
    private readonly off: string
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
      const row = change?.statements?.[this.id];
      if (!this.active || !change || typeof row?.latex !== "string")
        return change;
      return {
        ...change,
        statements: {
          ...change.statements,
          [this.id]: { ...row, latex: this.off },
        },
      };
    };
    evaluator.popChangeSet = this.wrapped;
    this.resend();
  }

  /** Has the calculator read the row again, if the graph has it. */
  private resend() {
    const held: Record<string, Statement> | undefined =
      this.evaluator?.changeSets?.cumulativeChangeSet?.statements;
    const row = held?.[this.id];
    if (row !== undefined) this.evaluator!.addStatement(row);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    // Another wrapper may sit above ours: then ours only passes things on.
    if (this.evaluator!.popChangeSet === this.wrapped)
      this.evaluator!.popChangeSet = this.original!;
    this.resend();
  }
}
