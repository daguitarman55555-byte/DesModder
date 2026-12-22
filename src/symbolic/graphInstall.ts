/**
 * The special functions, switched on in the calculator for whichever
 * plugins use them: Vector Rows, ODE Fields, Physics Lab and Vector Tools.
 *
 * Two things, both needed for Γ(0.5) typed into the expression list to be
 * √π rather than an error:
 *
 * - The expression list learns the names. Typing E then i writes
 *   \operatorname{Ei}, Gamma writes Γ. Without this, a definition like
 *   Ei(z) = … survives being pasted but breaks into E·i the first time its
 *   line is edited.
 * - The whole library is defined in the evaluator, all the time
 *   (hiddenDefinitions.ts): any row can call any of them, and none of it
 *   is in the expression list, the saved graph or the drawing.
 *
 * Shared rather than owned by one plugin, because a field in Vector Tools
 * and a curve in Physics Lab read the same graph. The install is counted:
 * it is undone only when the last plugin using it is disabled, so turning
 * Physics Lab off does not take Γ away from a field that is drawing it.
 */
import type { Calc } from "#globals";
import {
  SPECIAL_FUNCTIONS_FOLDER_ID,
  withSpecialFunctionNames,
} from "./special";
import type { Evaluator } from "./evaluatorStatements";
import { HiddenDefinitions } from "./hiddenDefinitions";

type MathquillConfig = Calc["controller"]["getMathquillConfig"];

interface Installed {
  calc: Calc;
  original: MathquillConfig;
  wrapped: MathquillConfig;
  stop: () => void;
}

const owners = new Set<string>();
let installed: Installed | undefined;

/** Switches the special functions on for `owner` (a plugin id). */
export function useSpecialFunctions(owner: string, calc: Calc) {
  owners.add(owner);
  if (installed !== undefined) return;
  const cc = calc.controller;
  const original = cc.getMathquillConfig;
  const wrapped: MathquillConfig = function (this: unknown, e) {
    return withSpecialFunctionNames(original.call(this, e));
  };
  cc.getMathquillConfig = wrapped;
  installed = { calc, original, wrapped, stop: watch(calc) };
}

/** Switches them off for `owner`; the last owner to leave undoes it all. */
export function releaseSpecialFunctions(owner: string) {
  owners.delete(owner);
  if (owners.size > 0 || installed === undefined) return;
  const { calc, original, wrapped, stop } = installed;
  // Only our own wrapper is undone: another plugin that wrapped it since
  // (custom-mathquill-config does) keeps its chain.
  if (calc.controller.getMathquillConfig === wrapped)
    calc.controller.getMathquillConfig = original;
  stop();
  installed = undefined;
}

/**
 * The library defined in the evaluator for as long as it is installed, and
 * the folder an older version put in the graph taken out: with both, every
 * function would be defined twice. The folder is removed shortly after a
 * change rather than during it (a state change inside Desmos's own dispatch
 * throws), and never while a line has the cursor.
 */
function watch(calc: Calc): () => void {
  const { evaluator } = calc.controller as unknown as {
    evaluator?: Evaluator;
  };
  const usable =
    typeof evaluator?.popChangeSet === "function" &&
    typeof evaluator.addStatement === "function" &&
    typeof evaluator.removeStatement === "function";
  const hidden = usable
    ? new HiddenDefinitions(evaluator, () =>
        // The models, not getExpressions: that copies every row out, and this
        // is asked at each change to the list.
        calc.controller
          .getAllItemModels()
          .flatMap((e) =>
            "latex" in e && typeof e.latex === "string" ? [e.latex] : []
          )
      )
    : undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    timer = undefined;
    // Keyboard focus in an expression line, not Desmos's notion of a
    // selected item, which outlives Escape.
    if (document.activeElement?.closest(".dcg-expressionitem")) return;
    if (typeof calc.getState !== "function") return;
    const state = calc.getState();
    const list = state.expressions.list as { id: string; folderId?: string }[];
    const old = (e: { id: string; folderId?: string }) =>
      e.id === SPECIAL_FUNCTIONS_FOLDER_ID ||
      e.folderId === SPECIAL_FUNCTIONS_FOLDER_ID;
    if (!list.some(old)) return;
    state.expressions.list = list.filter((e) => !old(e)) as never;
    calc.setState(state, { allowUndo: true });
  };
  const schedule = () => {
    if (timer !== undefined) return;
    timer = setTimeout(check, 400);
  };
  const unsubscribe = calc.controller.subscribeToChanges(schedule);
  // Leaving a line changes nothing in the graph, so it is watched on its own.
  document.addEventListener("focusout", schedule);
  schedule();
  return () => {
    unsubscribe();
    document.removeEventListener("focusout", schedule);
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    hidden?.stop();
  };
}
