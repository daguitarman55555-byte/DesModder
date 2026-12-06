/** Keep original LaTeX in models/undo/save, but prevent Desmos from plotting
 * y(1)=2 as y=2 or interpreting an ODE as an ordinary function definition.
 * Wrap the evaluator's outgoing change set, not its cached source statements. */
interface Statement {
  id: string;
  latex?: string;
  type?: string;
  shouldGraph?: boolean;
  [key: string]: unknown;
}
interface ChangeSet {
  statements?: Record<string, Statement>;
  [key: string]: unknown;
}
export interface Evaluator {
  popChangeSet: () => ChangeSet | null;
  addStatement: (statement: Statement) => void;
  changeSets: { cumulativeChangeSet?: ChangeSet };
}
/**
 * What Desmos evaluates in place of a row this plugin draws: a graph that
 * draws nothing, y = 0 on the empty set x < x.
 *
 * Not `y=0`: Desmos reads that as a definition of y and gives the row a
 * −10…10 slider, which the first live screenshot showed on every ODE row.
 * Not blank, as it was: a blank statement is not graphable, so the row lost
 * its icon, and with it the menu where its colour and style are changed,
 * which ODE Fields draws with (Rafael could not recolour a curve). Measured on
 * desmos.com 2026-12-05: graphable, no value shown, no slider, nothing drawn.
 */
export const STAND_IN = String.raw`y=0\left\{x<x\right\}`;
export class EvaluatorBridge {
  private readonly original: Evaluator["popChangeSet"];
  private readonly wrapped: Evaluator["popChangeSet"];
  private active = true;
  constructor(
    private readonly evaluator: Evaluator,
    private readonly owns: (id: string) => boolean,
    private readonly refresh: () => void,
    /**
     * What a row evaluates as, in place of the stand-in: a value row such as
     * y(3.76) is handed its number, so Desmos shows it as it shows any value.
     */
    private readonly statementFor: (id: string) => string | undefined = () =>
      undefined
  ) {
    this.original = evaluator.popChangeSet;
    this.wrapped = () => {
      const change = this.original.call(evaluator);
      if (!this.active || !change?.statements) return change;
      this.refresh();
      const statements = { ...change.statements };
      for (const [id, statement] of Object.entries(statements)) {
        if (typeof statement.latex === "string" && this.owns(id))
          statements[id] = {
            ...statement,
            latex: this.statementFor(id) ?? STAND_IN,
          };
      }
      return { ...change, statements };
    };
    evaluator.popChangeSet = this.wrapped;
  }
  resend(ids: Iterable<string>) {
    const statements =
      this.evaluator.changeSets.cumulativeChangeSet?.statements;
    for (const id of ids)
      if (statements?.[id]) this.evaluator.addStatement(statements[id]);
  }
  stop(ids: Iterable<string>) {
    this.active = false;
    if (this.evaluator.popChangeSet === this.wrapped)
      this.evaluator.popChangeSet = this.original;
    this.resend(ids);
  }
}
