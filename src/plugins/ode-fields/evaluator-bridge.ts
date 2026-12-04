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
export class EvaluatorBridge {
  private readonly original: Evaluator["popChangeSet"];
  private readonly wrapped: Evaluator["popChangeSet"];
  private active = true;
  constructor(
    private readonly evaluator: Evaluator,
    private readonly owns: (id: string) => boolean,
    private readonly refresh: () => void
  ) {
    this.original = evaluator.popChangeSet;
    this.wrapped = () => {
      const change = this.original.call(evaluator);
      if (!this.active || !change?.statements) return change;
      this.refresh();
      const statements = { ...change.statements };
      for (const [id, statement] of Object.entries(statements)) {
        if (typeof statement.latex === "string" && this.owns(id))
          // Blank, not `y=0`: Desmos analyses `y=0` as a definition of y and
          // gives the row a −10…10 slider, which the jsdom tests could not see
          // and the first live screenshot showed on every ODE row.
          statements[id] = { ...statement, latex: "", shouldGraph: false };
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
