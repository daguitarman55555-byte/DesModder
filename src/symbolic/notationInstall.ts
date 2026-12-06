/**
 * Mathematical notation in Desmos's own rows, switched on for whichever
 * plugins read those rows: ODE Fields, Physics Lab and Vector Tools.
 *
 * - Typing: nabla or grad gives ∇, partial or del gives ∂, nCr( a binomial
 *   (operatorTyping.ts).
 * - Drawing: Desmos's floor(x) and ceil(x) are drawn as ⌊x⌋ and ⌈x⌉, the row
 *   unchanged (notationDisplay.ts).
 * - Reading: the evaluator is handed nCr where a row shows a binomial, and
 *   floor and ceil for ⌊ ⌋ ⌈ ⌉ pasted as characters (desmosNotation.ts); the
 *   row itself, and what is saved, keeps the symbol.
 *
 * Counted as the special functions are (graphInstall.ts): undone only when
 * the last plugin using it is disabled.
 */
import type { Calc } from "#globals";
import { hasNotation, toDesmosNotation } from "./desmosNotation";
import { watchNotationDisplay } from "./notationDisplay";
import { watchOperatorTyping } from "./operatorTyping";

interface Statement {
  latex?: string;
  [key: string]: unknown;
}
interface ChangeSet {
  statements?: Record<string, Statement>;
  [key: string]: unknown;
}
interface Evaluator {
  popChangeSet: () => ChangeSet | null;
  addStatement: (statement: Statement) => void;
  changeSets?: { cumulativeChangeSet?: ChangeSet };
}

const owners = new Set<string>();
let installed: { stop: () => void } | undefined;

/** Every statement the evaluator holds whose row shows notation. */
function withNotation(evaluator: Evaluator): Statement[] {
  const all = evaluator.changeSets?.cumulativeChangeSet?.statements ?? {};
  return Object.values(all).filter(
    (s) => typeof s.latex === "string" && hasNotation(s.latex)
  );
}

function translate(calc: Calc): () => void {
  const evaluator = calc.controller.evaluator as unknown as Evaluator;
  if (typeof evaluator?.popChangeSet !== "function") return () => {};
  let active = true;
  const original = evaluator.popChangeSet;
  const wrapped = () => {
    const change = original.call(evaluator);
    if (!active || !change?.statements) return change;
    let statements: Record<string, Statement> | undefined;
    for (const [id, s] of Object.entries(change.statements))
      if (typeof s.latex === "string" && hasNotation(s.latex)) {
        statements ??= { ...change.statements };
        statements[id] = { ...s, latex: toDesmosNotation(s.latex) };
      }
    return statements ? { ...change, statements } : change;
  };
  evaluator.popChangeSet = wrapped;
  // Rows that already hold a symbol are read again, now translated.
  const resend = () => {
    for (const s of withNotation(evaluator)) evaluator.addStatement(s);
  };
  resend();
  return () => {
    // Another wrapper may sit above ours: then ours only stops translating.
    active = false;
    if (evaluator.popChangeSet === wrapped) evaluator.popChangeSet = original;
    resend();
  };
}

/** Switches the notation on for `owner` (a plugin id). */
export function useNotation(owner: string, calc: Calc) {
  owners.add(owner);
  if (installed !== undefined) return;
  const stopTyping = watchOperatorTyping(document, (id, latex) => {
    const row = calc.getExpressions().find((e) => e.id === id);
    if (row && "latex" in row && row.latex !== latex)
      calc.setExpression({ id, latex });
  });
  const stopDrawing = watchNotationDisplay();
  const stopTranslating = translate(calc);
  installed = {
    stop: () => {
      stopTyping();
      stopDrawing();
      stopTranslating();
    },
  };
}

/** Switches it off for `owner`; the last owner to leave undoes it. */
export function releaseNotation(owner: string) {
  owners.delete(owner);
  if (owners.size > 0 || installed === undefined) return;
  installed.stop();
  installed = undefined;
}
