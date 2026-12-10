import { bracketBareArguments } from "../../symbolic/latex";
/** Recognize notation before Desmos tries to interpret an unknown function. */
export const derivativeSymbol = (order: number) => `q_dsmode${order}`;
const marker = (order: number) => `q_{dsmode${order}}`;
const variable = "([a-zA-Z](?:_\\{[a-zA-Z0-9]+\\}|_[a-zA-Z0-9])?)";
export interface Notation {
  latex: string;
  dependent: string;
  independent: string;
  order: number;
  differentialForm?: boolean;
}
export function normalizeODE(
  source: string,
  definedFunctions: ReadonlySet<string> = new Set()
): Notation | undefined {
  if (source.length > 4000)
    throw Error("This equation exceeds the ODE expression limit.");
  if (/q_\{?dsmode/.test(source))
    throw Error("The name q_dsmode is reserved for ODE derivatives.");
  // Before the spaces go, or cos x would run together as one unknown name.
  let s = bracketBareArguments(source)
    .replace(/\s+/g, "")
    .replace(/\\left|\\right/g, "")
    .replace(/[′’]/g, "'");
  let dependent = "";
  let independent = "";
  let order = 0;
  function derivative(dep: string, ind: string, n: number, raw?: string) {
    if (raw !== undefined && definedFunctions.has(dep.replace(/[{}]/g, "")))
      return raw;
    // d/dx x|x| is the derivative of an expression that starts with x, not
    // an unknown function x of x: left as written, as d/dx(sin x) is.
    if (raw !== undefined && dep === ind) return raw;
    if (n < 1 || n > 4)
      throw Error("Supported derivative orders are 1 through 4.");
    if (dependent && dependent !== dep)
      throw Error("Coupled unknown functions need a system solver.");
    if (independent && ind && independent !== ind)
      throw Error("Mixed independent variables are not an ODE.");
    dependent = dep;
    independent = ind || independent;
    order = Math.max(order, n);
    return marker(n);
  }
  // Leibniz, including d²y/dx² and d/dx y(x). Do not rewrite general
  // derivatives such as d/dx(sin(x)): those retain their Desmos meaning.
  s = s.replace(
    new RegExp(
      "\\\\frac\\{d(?:\\^\\{?(\\d+)\\}?)?" +
        variable +
        "\\}\\{d" +
        variable +
        "(?:\\^\\{?(\\d+)\\}?)?\\}",
      "g"
    ),
    (_all, n, dep, ind, m) => {
      if (Number(n ?? 1) !== Number(m ?? 1))
        throw Error("Derivative orders in numerator and denominator differ.");
      return derivative(dep, ind, Number(n ?? 1), _all);
    }
  );
  s = s.replace(
    new RegExp(
      "\\\\frac\\{d\\}\\{d" +
        variable +
        "\\}" +
        variable +
        "(?:\\(" +
        variable +
        "\\))?",
      "g"
    ),
    (_all, ind, dep, arg) => {
      if (arg && arg !== ind)
        throw Error("The function argument and differential must agree.");
      return derivative(dep, ind, 1, _all);
    }
  );
  s = s.replace(
    new RegExp("d" + variable + "\\/d" + variable, "g"),
    (_all, dep, ind) => derivative(dep, ind, 1, _all)
  );
  s = s.replace(
    new RegExp("\\\\(dot|ddot)\\{" + variable + "\\}", "g"),
    (_all, dot, dep) => derivative(dep, "t", dot === "dot" ? 1 : 2, _all)
  );
  s = s.replace(
    new RegExp(variable + "('+)(?:\\(" + variable + "\\))?", "g"),
    (_all, dep, primes, ind) => derivative(dep, ind ?? "", primes.length, _all)
  );
  s = s.replace(
    new RegExp(
      variable + "\\^\\{\\((\\d+)\\)\\}(?:\\(" + variable + "\\))?",
      "g"
    ),
    (_all, dep, n, ind) => derivative(dep, ind ?? "", Number(n), _all)
  );
  let differentialForm = false;
  if (!order && s.includes("dy") && s.includes("dx")) {
    // Differential one-forms M(x,y) dx + N(x,y) dy = 0.
    // Longer words/operators are not reinterpreted as differentials.
    if (s.includes("\\operatorname")) return undefined;
    // An integral's dx is a differential of integration, not a one-form; the
    // draft would have taken over `\int_0^1 x dx + dy` rows and hidden them.
    if (s.includes("\\int")) return undefined;
    s = s.replace(/dy/g, `(${derivative("y", "x", 1)})`).replace(/dx/g, "(1)");
    differentialForm = true;
  }
  if (!order) return undefined;
  independent ||= dependent === "x" ? "t" : "x";
  if (dependent === independent)
    throw Error("Dependent and independent variables must differ.");
  // f(x) becomes the state f, but f(0) is an initial condition, not a state.
  const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  s = s.replace(
    new RegExp(escape(dependent) + "\\(" + escape(independent) + "\\)", "g"),
    dependent
  );
  return {
    latex: s,
    dependent,
    independent,
    order,
    ...(differentialForm ? { differentialForm } : {}),
  };
}
