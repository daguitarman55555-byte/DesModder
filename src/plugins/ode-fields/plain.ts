/**
 * Whether a row is nothing to ODE Fields: no equation in derivatives, no PDE
 * and no half of a system. A graph of nothing else has no fields for initial
 * values and questions to belong to either, so none of it needs reading.
 *
 * Asked the way the scan asks, only without the graph's definitions: those
 * can make a derivative ordinary, f'(x) of a defined f, but never an ordinary
 * row an equation. A row that cannot be read is not plain: it may be told why.
 */
import { toDesmosNotation } from "../../symbolic/desmosNotation";
import { rememberByText } from "../../symbolic/remember";
import { normalizeODE } from "./notation";
import { partialsIn, subscriptForm } from "./pde";
import { splitStarts } from "./starts";

/** One equation of a system: x' = …, ẋ = … or dx/dt = …. */
export const DERIVATIVE = [
  /^([a-zA-Z])'\s*=(.+)$/,
  /^\\dot\{([a-zA-Z])\}\s*=(.+)$/,
  /^\\frac\{d([a-zA-Z])\}\{dt\}\s*=(.+)$/,
];

export const isPlainRow = rememberByText((typed) => {
  const latex = toDesmosNotation(typed);
  if (/∂|∇/.test(latex)) return false;
  if (subscriptForm(latex) !== undefined) return false;
  if (partialsIn(latex).some((p) => p.vars.length)) return false;
  const equation = splitStarts(latex).latex;
  if (DERIVATIVE.some((re) => re.test(equation.trim()))) return false;
  try {
    return normalizeODE(equation) === undefined;
  } catch {
    return false;
  }
});
