/**
 * Mathematical notation in Desmos's own rows, switched on for whichever
 * plugins read those rows: ODE Fields, Physics Lab and Vector Tools.
 *
 * - Typing: nabla or grad gives ∇, partial or del gives ∂, div ∇·, curl ∇×,
 *   nCr( a binomial (operatorTyping.ts); in lim's subscript, -> is →,
 *   inf ∞, and + or - after the value the side (limitTyping.ts).
 * - Drawing: Desmos's floor(x) and ceil(x) are drawn as ⌊x⌋ and ⌈x⌉, sign
 *   as sgn, trace as tr, FresnelS as S …, the row unchanged
 *   (notationDisplay.ts).
 * - Reading: the evaluator is handed nCr where a row shows a binomial, and
 *   floor and ceil for ⌊ ⌋ ⌈ ⌉ pasted as characters (desmosNotation.ts); the
 *   row itself, and what is saved, keeps the symbol.
 *
 * Counted as the special functions are (graphInstall.ts): undone only when
 * the last plugin using it is disabled.
 */
import type { Calc } from "#globals";
import { hasNotation, matrixNames, toDesmosNotation } from "./desmosNotation";
import { watchNotationDisplay } from "./notationDisplay";
import { watchOperatorTyping } from "./operatorTyping";
import { watchLimitTyping } from "./limitTyping";
import { HIDDEN_ID_PREFIX } from "./hiddenDefinitions";
import {
  contextKey,
  contextOf,
  isSequenceDefinition,
  mayTranslate,
  setContext,
  translateRow,
} from "./variableSubscripts";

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
/** Reads every row again: after variable subscripts are switched. */
let refresh: () => void = () => {};
export const refreshSubscripts = () => refresh();
let installed: { stop: () => void } | undefined;

/** Every statement the evaluator holds whose row shows notation. */
function withNotation(evaluator: Evaluator): Statement[] {
  const all = evaluator.changeSets?.cumulativeChangeSet?.statements ?? {};
  const matrices = matrixNames(latexOf(all));
  return Object.values(all).filter(
    (s) =>
      typeof s.latex === "string" &&
      (hasNotation(s.latex, matrices) || mayTranslate(s.latex))
  );
}

const latexOf = (statements: Record<string, Statement>) =>
  Object.values(statements).flatMap((s) =>
    typeof s.latex === "string" ? [s.latex] : []
  );

function translate(calc: Calc): () => void {
  const evaluator = calc.controller.evaluator as unknown as Evaluator;
  if (typeof evaluator?.popChangeSet !== "function") return () => {};
  let active = true;
  const original = evaluator.popChangeSet;
  let lastKey = "";
  const wrapped = () => {
    const change = original.call(evaluator);
    if (!active || !change?.statements) return change;
    let statements: Record<string, Statement> | undefined;
    const held = evaluator.changeSets?.cumulativeChangeSet?.statements ?? {};
    // Aᵀ is a transpose only for a matrix A: the graph's, and this change's.
    const matrices = matrixNames([
      ...latexOf(held),
      ...latexOf(change.statements),
    ]);
    // a_n, c_3, J_n(x) and ΔT read with every row's definitions in view.
    const context = contextOf(latexOf({ ...held, ...change.statements }));
    setContext(context);
    const key = contextKey(context);
    if (key !== lastKey) {
      // A sequence, list or name came or went: the rows that may use it
      // are read again, through every wrapper, at the next change.
      const first = lastKey === "";
      lastKey = key;
      if (!first) {
        const again = Object.entries(held).filter(
          ([id, s]) =>
            !(id in change.statements!) &&
            typeof s.latex === "string" &&
            mayTranslate(s.latex)
        );
        if (again.length)
          queueMicrotask(() => {
            for (const [, s] of again) evaluator.addStatement(s);
          });
      }
    }
    for (const [id, s] of Object.entries(change.statements)) {
      if (typeof s.latex !== "string") continue;
      // The extension's own hidden definitions are Desmos already; their
      // internal names (k_{sf}, C_{sfe}) are never read as families.
      if (id.startsWith(HIDDEN_ID_PREFIX)) continue;
      let latex = mayTranslate(s.latex)
        ? translateRow(s.latex, context)
        : s.latex;
      if (hasNotation(latex, matrices))
        latex = toDesmosNotation(latex, matrices);
      const sequence = isSequenceDefinition(s.latex, context);
      if (latex !== s.latex || sequence) {
        statements ??= { ...change.statements };
        statements[id] = sequence
          ? { ...s, latex, shouldGraph: false }
          : { ...s, latex };
      }
    }
    return statements ? { ...change, statements } : change;
  };
  refresh = () => {
    const held = evaluator.changeSets?.cumulativeChangeSet?.statements ?? {};
    for (const s of Object.values(held))
      if (
        typeof s.latex === "string" &&
        /_|\\Delta|\\psi|\\zeta|\\left\(/.test(s.latex)
      )
        evaluator.addStatement(s);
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
    refresh = () => {};
    if (evaluator.popChangeSet === wrapped) evaluator.popChangeSet = original;
    resend();
  };
}

/** Switches the notation on for `owner` (a plugin id). */
export function useNotation(owner: string, calc: Calc) {
  owners.add(owner);
  if (installed !== undefined) return;
  const commit = (id: string, latex: string) => {
    const row = calc.getExpressions().find((e) => e.id === id);
    if (row && "latex" in row && row.latex !== latex)
      calc.setExpression({ id, latex });
  };
  const stopTyping = watchOperatorTyping(document, commit);
  const stopLimits = watchLimitTyping(document, commit);
  const stopDrawing = watchNotationDisplay();
  const stopTranslating = translate(calc);
  installed = {
    stop: () => {
      stopTyping();
      stopLimits();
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
