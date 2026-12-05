import { parseLatex, type Config } from "../../../text-mode-core";
import {
  evaluate,
  differentiate,
  replaceIdentifier,
  visit,
  type Node,
} from "../../symbolic";
import { FUNCTIONS } from "../../symbolic/evaluate";
import { specialFunction } from "../../symbolic/special";
import { normalizeODE, derivativeSymbol, type Notation } from "./notation";
import { realRoots, type Roots } from "./polynomial";

export interface Definition {
  args: string[];
  body: Node;
}
export type Definitions = Map<string, Definition>;
type Environment = Record<string, number>;
type Numeric = (env: Environment) => number;
type Polynomial = Numeric[];
const zero: Numeric = () => 0;
const one: Numeric = () => 1;
const canonical = (s: string) => s.replace(/[{}]/g, "");

/** Inline only graph definitions, with explicit recursion and size limits. */
export function expandDefinitions(
  node: Node,
  definitions: Definitions,
  locals: Set<string>,
  stack: string[] = [],
  budget = { left: 2000 }
): Node {
  if (--budget.left < 0) throw Error("Expanded equation is too large.");
  function expand(n: Node) {
    return expandDefinitions(n, definitions, locals, stack, budget);
  }
  function definition(name: string, args: Node[]): Node | undefined {
    const def = definitions.get(name);
    if (!def || locals.has(name)) return undefined;
    if (stack.includes(name)) throw Error(`Circular definition: ${name}.`);
    if (def.args.length !== args.length)
      throw Error(`Wrong number of arguments for ${name}.`);
    // Resolve globals in the definition's own scope before substituting call
    // arguments. An ODE's independent variable must not capture a graph slider.
    let body = expandDefinitions(
      def.body,
      definitions,
      new Set(def.args),
      [...stack, name],
      budget
    );
    compileNumber(body, new Set(def.args), false, []);
    // Simultaneous substitution avoids capturing another parameter name.
    def.args.forEach((name, i) => {
      body = replaceIdentifier(body, name, {
        type: "Identifier",
        symbol: `dsmarg_${i}_${stack.length}`,
      });
    });
    args.forEach((arg, i) => {
      body = replaceIdentifier(body, `dsmarg_${i}_${stack.length}`, arg);
    });
    return body;
  }
  switch (node.type) {
    case "Identifier":
      return definition(node.symbol, []) ?? node;
    case "Constant":
      return node;
    case "FunctionCall": {
      const args = node.args.map(expand);
      const def = definitions.get(node.callee.symbol);
      if (
        args.length === 1 &&
        (locals.has(node.callee.symbol) || def?.args.length === 0)
      ) {
        return {
          type: "BinaryOperator",
          name: "Multiply",
          left: expand(node.callee),
          right: args[0],
        };
      }
      return definition(node.callee.symbol, args) ?? { ...node, args };
    }
    case "Derivative":
      return expand(differentiate(expand(node.arg), node.variable.symbol));
    case "Prime": {
      const def = definitions.get(node.arg.callee.symbol);
      if (!def || def.args.length !== 1)
        throw Error(
          "An ordinary function derivative needs a function definition."
        );
      let body = expandDefinitions(
        def.body,
        definitions,
        new Set(def.args),
        stack,
        budget
      );
      compileNumber(body, new Set(def.args), false, []);
      for (let i = 0; i < node.order; i++)
        body = differentiate(body, def.args[0]);
      return expand(replaceIdentifier(body, def.args[0], node.arg.args[0]));
    }
    case "BinaryOperator":
    case "Comparator":
    case "Or": {
      const result = {
        ...node,
        left: expand(node.left),
        right: expand(node.right),
      };
      return result as Node;
    }
    case "Negative":
    case "Positive":
    case "Norm":
    case "Factorial":
      return { ...node, arg: expand(node.arg) };
    case "Piecewise": {
      const result = {
        ...node,
        condition: node.condition === true ? true : expand(node.condition),
        consequent: expand(node.consequent),
        alternate: expand(node.alternate),
      };
      return result as Node;
    }
    case "Restriction": {
      const result = {
        ...node,
        condition: node.condition === true ? true : expand(node.condition),
      };
      return result as Node;
    }
    case "ComparatorChain":
      return { ...node, args: node.args.map(expand) };
    default:
      throw Error(`The ODE evaluator does not support ${node.type} yet.`);
  }
}

/** The real n-th root, negative for a negative radicand when n is odd. */
function realRoot(u: number, n: number): number {
  if (u < 0 && Number.isInteger(n) && Math.abs(n) % 2 === 1)
    return -((-u) ** (1 / n));
  return u ** (1 / n);
}

/** p/q when a node is a literal fraction of integers, such as `1/3` or `-2/5`. */
function integerRatio(n: Node): [number, number] | undefined {
  if (n.type === "Negative") {
    const r = integerRatio(n.arg);
    return r && [-r[0], r[1]];
  }
  if (
    n.type === "BinaryOperator" &&
    n.name === "Divide" &&
    n.left.type === "Constant" &&
    n.right.type === "Constant" &&
    Number.isInteger(n.left.value) &&
    Number.isInteger(n.right.value) &&
    n.right.value !== 0
  )
    return n.right.value < 0
      ? [-n.left.value, -n.right.value]
      : [n.left.value, n.right.value];
  return undefined;
}

function compileNumber(
  n: Node,
  locals: Set<string>,
  degreeMode: boolean,
  denominators: Numeric[]
): Numeric {
  const compile = (n: Node) =>
    compileNumber(n, locals, degreeMode, denominators);
  switch (n.type) {
    case "Constant":
      return () => n.value;
    case "Identifier": {
      if (n.symbol === "pi") return () => Math.PI;
      if (n.symbol === "e") return () => Math.E;
      if (!locals.has(n.symbol))
        throw Error(`Define ${n.symbol} in an expression row first.`);
      return (env) => env[n.symbol];
    }
    case "Negative": {
      const a = compile(n.arg);
      return (e) => -a(e);
    }
    case "Positive":
      return compile(n.arg);
    case "Norm": {
      const a = compile(n.arg);
      return (e) => Math.abs(a(e));
    }
    case "FunctionCall": {
      const args = n.args.map(compile);
      const name = n.callee.symbol;
      const fn = FUNCTIONS[name];
      const special = specialFunction(name);
      if (fn && args.length === 1) {
        const factor =
          degreeMode &&
          ["sin", "cos", "tan", "sec", "csc", "cot"].includes(name)
            ? Math.PI / 180
            : 1;
        const output =
          degreeMode &&
          ["arcsin", "arccos", "arctan", "arcsec", "arccsc", "arccot"].includes(
            name
          )
            ? 180 / Math.PI
            : 1;
        return (e) => output * fn(factor * args[0](e));
      }
      if (special && special.arity === args.length)
        return (e) => special.evaluate(...args.map((a) => a(e)));
      // `\sqrt[n]{u}` arrives as nthroot(u, n) and `\log_b u` as
      // logbase(u, b). The draft refused both, and `y' = \sqrt[3]{y}` is the
      // textbook example of a non-unique solution.
      if (name === "nthroot" && args.length === 2) {
        const [u, n] = args;
        return (e) => realRoot(u(e), n(e));
      }
      if (name === "logbase" && args.length === 2) {
        const [u, base] = args;
        return (e) => Math.log(u(e)) / Math.log(base(e));
      }
      throw Error(`Unsupported function in ODE: ${name}.`);
    }
    case "Factorial": {
      const a = compile(n.arg);
      return (e) =>
        evaluate(
          { type: "Factorial", arg: { type: "Constant", value: a(e) } },
          {}
        );
    }
    case "BinaryOperator": {
      const a = compile(n.left);
      const b = compile(n.right);
      switch (n.name) {
        case "Add":
          return (e) => a(e) + b(e);
        case "Subtract":
          return (e) => a(e) - b(e);
        case "Multiply":
        case "CrossMultiply":
          return (e) => a(e) * b(e);
        case "Divide":
          denominators.push(b);
          return (e) => a(e) / b(e);
        case "Exponent": {
          // Desmos reads `(-8)^{1/3}` as −2, a real odd root, where JavaScript
          // gives NaN. Followed when the exponent is written as a fraction of
          // integers with an odd denominator, which is how `y^{1/3}` is typed;
          // a decimal exponent keeps JavaScript's rule.
          const ratio = integerRatio(n.right);
          if (ratio && ratio[1] % 2 !== 0 && ratio[1] !== 1) {
            const [p, q] = ratio;
            return (e) => realRoot(a(e), q) ** p;
          }
          return (e) => a(e) ** b(e);
        }
      }
      break;
    }
    case "Comparator": {
      const a = compile(n.left);
      const b = compile(n.right);
      return (e) =>
        Number(
          n.operator === "<"
            ? a(e) < b(e)
            : n.operator === "<="
              ? a(e) <= b(e)
              : n.operator === ">"
                ? a(e) > b(e)
                : n.operator === ">="
                  ? a(e) >= b(e)
                  : a(e) === b(e)
        );
    }
    case "ComparatorChain": {
      const comparisons = n.symbols.map((operator, i) =>
        compile({
          type: "Comparator",
          operator,
          left: n.args[i],
          right: n.args[i + 1],
        })
      );
      return (e) => Number(comparisons.every((f) => f(e) === 1));
    }
    case "Or": {
      const a = compile(n.left);
      const b = compile(n.right);
      return (e) => Number(a(e) === 1 || b(e) === 1);
    }
    case "Piecewise": {
      const c = n.condition === true ? one : compile(n.condition);
      const a = compile(n.consequent);
      const b = compile(n.alternate);
      return (e) => (c(e) === 1 ? a(e) : b(e));
    }
    case "Restriction": {
      const c = n.condition === true ? one : compile(n.condition);
      return (e) => (c(e) === 1 ? 1 : NaN);
    }
  }
  throw Error(`The ODE evaluator does not support ${n.type} yet.`);
}
function contains(n: Node, symbol: string): boolean {
  if (n.type === "Identifier") return n.symbol === symbol;
  return Object.values(n).some((v) =>
    Array.isArray(v)
      ? v.some(
          (c) =>
            c &&
            typeof c === "object" &&
            "type" in c &&
            contains(c as Node, symbol)
        )
      : v && typeof v === "object" && "type" in v && contains(v as Node, symbol)
  );
}
function product(a: Polynomial, b: Polynomial): Polynomial {
  if (a.length + b.length > 10) throw Error("polynomial-degree");
  return Array.from(
    { length: a.length + b.length - 1 },
    (_, k) => (e: Environment) =>
      a.reduce(
        (s, f, i) =>
          s + (k - i >= 0 && k - i < b.length ? f(e) * b[k - i](e) : 0),
        0
      )
  );
}
function polynomial(
  n: Node,
  p: string,
  compile: (n: Node) => Numeric
): Polynomial | undefined {
  if (!contains(n, p)) return [compile(n)];
  if (n.type === "Identifier" && n.symbol === p) return [zero, one];
  if (n.type === "Negative" || n.type === "Positive") {
    const a = polynomial(n.arg, p, compile);
    return a?.map((f) => (n.type === "Negative" ? (e) => -f(e) : f));
  }
  if (n.type !== "BinaryOperator") return undefined;
  const a = polynomial(n.left, p, compile);
  const b = polynomial(n.right, p, compile);
  if (!a || !b) return undefined;
  if (n.name === "Add" || n.name === "Subtract")
    return Array.from(
      { length: Math.max(a.length, b.length) },
      (_, i) => (e) =>
        (a[i] ?? zero)(e) + (n.name === "Add" ? 1 : -1) * (b[i] ?? zero)(e)
    );
  if (n.name === "Multiply" || n.name === "CrossMultiply") return product(a, b);
  if (n.name === "Divide" && b.length === 1)
    return a.map((f) => (e) => f(e) / b[0](e));
  if (
    n.name === "Exponent" &&
    n.right.type === "Constant" &&
    Number.isInteger(n.right.value) &&
    n.right.value >= 0 &&
    n.right.value <= 8
  ) {
    let result: Polynomial = [one];
    for (let i = 0; i < n.right.value; i++) result = product(result, a);
    return result;
  }
  return undefined;
}

/**
 * One right-hand side as a number function of named variables, compiled as
 * an ODE row's is: Desmos's parser, graph definitions inlined, Desmos's
 * arithmetic. A system `x' = …, y' = …` is one of these per row.
 */
export function compileExpression(
  latex: string,
  cfg: Config,
  variables: readonly string[],
  definitions: Definitions = new Map(),
  degreeMode = false
): (values: Record<string, number>) => number {
  const locals = new Set(variables);
  const node = expandDefinitions(parseLatex(cfg, latex), definitions, locals);
  return compileExpressionTree(node, variables, degreeMode);
}

/** Compile an already expanded, structured-cloneable tree in a worker.
 * Keep the numeric semantics identical to native-row compilation; never ship
 * executable source or recreate Desmos's parser in the worker. */
export function compileExpressionTree(
  node: Node,
  variables: readonly string[],
  degreeMode = false
): (values: Record<string, number>) => number {
  return compileNumber(node, new Set(variables), degreeMode, []);
}

/** Every name a right-hand side uses, as Desmos's parser reads it. */
export function identifiersOf(latex: string, cfg: Config): Set<string> {
  const names = new Set<string>();
  visit(parseLatex(cfg, latex), (node) => {
    if (node.type === "Identifier") names.add(node.symbol);
  });
  return names;
}

/** A constant row value such as `1`, `-\frac{1}{2}`, `\pi` or a slider `a`. */
export function constantOf(
  latex: string,
  cfg: Config,
  definitions: Definitions
): number {
  const value = compileNumber(
    expandDefinitions(parseLatex(cfg, latex), definitions, new Set()),
    new Set(),
    false,
    []
  )({});
  if (!Number.isFinite(value))
    throw Error("Starting values must evaluate to finite numbers.");
  return value;
}

export interface Equation extends Notation {
  kind: "polynomial" | "bounded-implicit";
  sample: (x: number, state: readonly number[]) => Roots;
  guards: (x: number, state: readonly number[], slope: number) => number[];
}
export function compileEquation(
  source: string,
  cfg: Config,
  definitions: Definitions = new Map(),
  degreeMode = false,
  slopeLimit = 32
): Equation | undefined {
  const notation = normalizeODE(
    source,
    new Set(
      [...definitions]
        .filter(([, def]) => def.args.length > 0)
        .map(([name]) => name)
    )
  );
  if (!notation) return undefined;
  const dependent = canonical(notation.dependent);
  const independent = canonical(notation.independent);
  // A defined f'(x) remains an ordinary Desmos derivative.
  if (definitions.has(dependent)) return undefined;
  const sides = notation.latex.split(/=(?!=)/);
  if (sides.length !== 2)
    throw Error(
      "Use one equality for the ODE; piecewise equalities are not supported yet."
    );
  const locals = new Set([
    dependent,
    independent,
    ...Array.from({ length: notation.order }, (_, i) =>
      derivativeSymbol(i + 1)
    ),
  ]);
  const raw: Node = {
    type: "BinaryOperator",
    name: "Subtract",
    left: parseLatex(cfg, sides[0]),
    right: parseLatex(cfg, sides[1]),
  };
  if (degreeMode) {
    let ordinaryDerivative = false;
    for (const tree of [
      raw,
      ...[...definitions.values()].map((def) => def.body),
    ])
      visit(tree, (node) => {
        if (node.type === "Derivative" || node.type === "Prime")
          ordinaryDerivative = true;
      });
    if (ordinaryDerivative)
      throw Error(
        "Ordinary function derivatives inside ODEs currently require radian mode."
      );
  }
  const node = expandDefinitions(raw, definitions, locals);
  const denominators: Numeric[] = [];
  const fn = compileNumber(node, locals, degreeMode, denominators);
  const p = derivativeSymbol(notation.order);
  let coefficients: Polynomial | undefined;
  try {
    coefficients = polynomial(node, p, (n) =>
      compileNumber(n, locals, degreeMode, [])
    );
  } catch (e) {
    if (!(e instanceof Error) || e.message !== "polynomial-degree") throw e;
  }
  function env(x: number, state: readonly number[], slope = 0): Environment {
    const e: Environment = {
      [independent]: x,
      [dependent]: state[0],
      [p]: slope,
    };
    for (let i = 1; i < notation!.order; i++) e[derivativeSymbol(i)] = state[i];
    return e;
  }
  function sample(x: number, state: readonly number[]): Roots {
    const e = env(x, state);
    if (coefficients) {
      const numbers = coefficients.map((f) => f(e));
      if (
        notation?.differentialForm &&
        numbers.length === 2 &&
        numbers[1] === 0 &&
        Number.isFinite(numbers[0]) &&
        numbers[0] !== 0
      )
        return { values: [Infinity], status: "regular" };
      const roots = realRoots(numbers);
      // Keep original restrictions and denominators: multiplying or reducing
      // coefficients must never fill a hole in the user's equation.
      const valid = roots.values.filter((slope) => {
        e[p] = slope;
        return Number.isFinite(fn(e));
      });
      return {
        values: valid,
        status:
          roots.values.length && !valid.length ? "undefined" : roots.status,
      };
    }
    // General transcendental residuals: bounded sign-bracket search, explicitly
    // incomplete. Tangent roots and roots outside the interval may be missed.
    const values: number[] = [];
    const count = 128;
    const at = (slope: number) => {
      e[p] = slope;
      return fn(e);
    };
    for (let i = 0; i < count; i++) {
      let lo = -slopeLimit + (2 * slopeLimit * i) / count;
      let hi = -slopeLimit + (2 * slopeLimit * (i + 1)) / count;
      let a = at(lo);
      const b = at(hi);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      if (a === 0) values.push(lo);
      if (i === count - 1 && b === 0) values.push(hi);
      if (a === 0 || b === 0 || Math.sign(a) === Math.sign(b)) continue;
      for (let n = 0; n < 50; n++) {
        const mid = (lo + hi) / 2;
        const v = at(mid);
        if (!Number.isFinite(v)) break;
        if (v === 0) {
          lo = hi = mid;
          break;
        }
        if (Math.sign(v) === Math.sign(a)) {
          lo = mid;
          a = v;
        } else hi = mid;
      }
      const root = (lo + hi) / 2;
      // Sign changes across poles are not roots.
      if (Math.abs(at(root)) < 1e-8) values.push(root);
    }
    return {
      values: values.filter(
        (v, i, all) => !all.slice(0, i).some((r) => Math.abs(r - v) < 1e-7)
      ),
      status: "unresolved",
    };
  }
  return {
    ...notation,
    dependent,
    independent,
    kind: coefficients ? "polynomial" : "bounded-implicit",
    sample,
    guards: (x, state, slope) =>
      denominators.map((f) => f(env(x, state, slope))),
  };
}

export interface InitialCondition {
  dependent: string;
  order: number;
  at: number;
  value: number;
  /** The point as typed, so an exact solution can use π rather than 3.14159. */
  atLatex: string;
  valueLatex: string;
}
export function parseInitialCondition(
  source: string,
  cfg: Config,
  definitions: Definitions
): InitialCondition | undefined {
  const s = source.replace(/\s|\\left|\\right/g, "").replace(/[′’]/g, "'");
  const match =
    /^([a-zA-Z](?:_\{[a-zA-Z0-9]+\}|_[a-zA-Z0-9])?)('*)\((.+)\)=(.+)$/.exec(s);
  if (!match || definitions.has(canonical(match[1]))) return undefined;
  const numeric = (s: string) =>
    compileNumber(
      expandDefinitions(parseLatex(cfg, s), definitions, new Set()),
      new Set(),
      false,
      []
    )({});
  const at = numeric(match[3]);
  const value = numeric(match[4]);
  if (![at, value].every(Number.isFinite))
    throw Error("Initial conditions must evaluate to finite numbers.");
  return {
    dependent: canonical(match[1]),
    order: match[2].length,
    at,
    value,
    atLatex: match[3],
    valueLatex: match[4],
  };
}

/**
 * The slope of a single-slope first-order row as a line field: a number,
 * ±∞ on a vertical, NaN where no one direction is defined.
 *
 * Exactly on a vertical the row's slope is c/0 or ∞ − ∞ and the row gives
 * nothing. It is a vertical line there if, on both sides, the slope grows
 * like 1/distance: steep, and about ten times steeper ten times closer. A
 * fixed steepness cutoff misses slow verticals, such as (3, 0) on the
 * triple-ring field, where the slope 4·10⁻⁷ away is only 2·10⁵.
 */
export function lineSlopeOf(eq: Equation, x: number, y: number) {
  const roots = eq.sample(x, [y]).values;
  if (roots.length === 1) return roots[0];
  if (roots.length > 1) return NaN;
  const d = 1e-6 * (1 + Math.abs(x));
  const at = (t: number) => {
    const s = eq.sample(t, [y]).values;
    return s.length === 1 ? Math.abs(s[0]) : NaN;
  };
  const vertical = [-1, 1].every((side) => {
    const far = at(x + side * d);
    const near = at(x + (side * d) / 10);
    return far > 1e3 && near > 5 * far;
  });
  return vertical ? Infinity : NaN;
}

/** A first-order initial value placed exactly on a vertical tangent. */
export function startsVertical(eq: Equation, at: number, values: number[]) {
  return (
    eq.order === 1 &&
    values.length === 1 &&
    !eq.sample(at, values).values.length &&
    lineSlopeOf(eq, at, values[0]) === Infinity
  );
}
