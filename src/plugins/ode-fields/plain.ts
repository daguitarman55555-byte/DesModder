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
import { isNumberList, rememberByText } from "../../symbolic/remember";
import { normalizeODE } from "./notation";
import { partialsIn, subscriptForm } from "./pde";
import { splitStarts } from "./starts";

/** One equation of a system: x' = …, ẋ = … or dx/dt = …. */
export const DERIVATIVE = [
  /^([a-zA-Z])'\s*=(.+)$/,
  /^\\dot\{([a-zA-Z])\}\s*=(.+)$/,
  /^\\frac\{d([a-zA-Z])\}\{dt\}\s*=(.+)$/,
];

/** A name with a subscript of its own, defined: E_{qvt} = …, H_{1}(x) = …. */
const DEFINES_NAME =
  /^(?:\\[a-zA-Z]+|[a-zA-Z])_(?:\{[a-zA-Z0-9]+\}|[a-zA-Z0-9])(?:\\left\([^=]*\\right\))?=/;
/** A slider named as a slope: p_{x} = 0, a point's x. */
const SLOPE_SLIDER =
  /^(?:\\[a-zA-Z]+|[a-zA-Z])_(?:\{[xyt]\}|[xyt])=-?(?:\d+\.?\d*|\.\d+)$/;

/**
 * Whether what reads as a derivative in a row, p_{x}, can only be a name.
 *
 * A PDE is an equation, and says more of its unknown than one slope's value.
 * Nor is it the definition of another name: E_{q} = p_{x} - 1 says what E_q
 * is, and nothing about p. The electric charges' probe is (p_{x}, p_{y}), and
 * had all of their 290 rows read again at each frame of a drag.
 */
function partialsAreNames(latex: string) {
  const row = latex.replace(/\s/g, "");
  if (!row.includes("=")) return true;
  if (SLOPE_SLIDER.test(row)) return true;
  const defined = DEFINES_NAME.exec(row)?.[0];
  return defined !== undefined && partialsIn(defined).length === 0;
}

const readsPlain = rememberByText((typed) => {
  const latex = toDesmosNotation(typed);
  if (/∂|∇/.test(latex)) return false;
  if (subscriptForm(latex) !== undefined) return false;
  if (partialsIn(latex).length > 0 && !partialsAreNames(latex)) return false;
  const equation = splitStarts(latex).latex;
  if (DERIVATIVE.some((re) => re.test(equation.trim()))) return false;
  try {
    return normalizeODE(equation) === undefined;
  } catch {
    return false;
  }
});

export const isPlainRow = (latex: string) =>
  isNumberList(latex) || readsPlain(latex);
