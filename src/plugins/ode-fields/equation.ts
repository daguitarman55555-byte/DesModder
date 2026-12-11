import { parseLatex, type Config } from "../../../text-mode-core";
import {
  bracketBareArguments,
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
import { integrate } from "./quadrature";
import {
  TRANSFORMS,
  transform,
  type TransformKind,
} from "../../calculus/transforms";

/**
 * ℒ, ℱ and their inverses written back as operator names, which Desmos's
 * parser reads as functions: ℒ^{-1}(F)(t) as invlaplace(F)(t). Bare
 * arguments such as cos x are bracketed first: the parser reads them as one
 * name, cosx.
 */
export function transformNames(latex: string): string {
  let out = bracketBareArguments(latex);
  for (const [letter, name] of [
    ["ℒ", "laplace"],
    ["ℱ", "fourier"],
  ])
    out = out
      .split(`${letter}^{-1}`)
      .join(`\\operatorname{inv${name}}`)
      .split(`\\operatorname{${name}}^{-1}`)
      .join(`\\operatorname{inv${name}}`)
      .split(letter)
      .join(`\\operatorname{${name}}`);
  return out;
}
const parse = (cfg: Config, latex: string) =>
  parseLatex(cfg, transformNames(latex));
const TRANSFORM_NAMES = new Set(TRANSFORMS.map((t) => t.name));

/**
 * Desmos's two-argument functions. nCr and nPr take any real arguments, as
 * Desmos's do, through Γ; whole numbers keep the exact product.
 */
function choose(n: number, k: number) {
  if (Number.isInteger(n) && Number.isInteger(k)) {
    if (k < 0 || (n >= 0 && k > n)) return 0;
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return r;
  }
  return gammaOf(n + 1) / (gammaOf(k + 1) * gammaOf(n - k + 1));
}
const gammaOf = (z: number) =>
  evaluate({ type: "Factorial", arg: { type: "Constant", value: z - 1 } }, {});
function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a;
}
const TWO_ARGUMENTS: Record<string, (a: number, b: number) => number> = {
  nCr: choose,
  nPr: (n, k) =>
    Number.isInteger(n) && Number.isInteger(k) && k >= 0 && k <= n
      ? Array.from({ length: k }, (_, i) => n - i).reduce((p, v) => p * v, 1)
      : gammaOf(n + 1) / gammaOf(n - k + 1),
  // Desmos's mod takes the divisor's sign: mod(−1, 3) = 2.
  mod: (a, b) => a - b * Math.floor(a / b),
  max: Math.max,
  min: Math.min,
  gcd,
  lcm: (a, b) => {
    const g = gcd(a, b);
    return g ? Math.abs(Math.round(a) * Math.round(b)) / g : 0;
  },
  arctan: Math.atan2,
  round: (a, n) => Math.round(a * 10 ** n) / 10 ** n,
};
const MANY_ARGUMENTS: Record<string, (...a: number[]) => number> = {
  max: Math.max,
  min: Math.min,
  gcd: (...a) => a.reduce(gcd),
  lcm: (...a) => a.reduce((p, v) => TWO_ARGUMENTS.lcm(p, v)),
  total: (...a) => a.reduce((s, v) => s + v, 0),
  mean: (...a) => a.reduce((s, v) => s + v, 0) / a.length,
};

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
      // A transform's input is a function of its own variable (t for ℒ),
      // which a graph slider of that name must not capture.
      if (TRANSFORM_NAMES.has(node.callee.symbol)) {
        const kind = node.callee.symbol as TransformKind;
        const from =
          node.args[1]?.type === "Identifier"
            ? node.args[1].symbol
            : TRANSFORMS.find((t) => t.kind === kind)!.from;
        return {
          ...node,
          args: node.args.map((a) =>
            expandDefinitions(
              a,
              definitions,
              new Set([...locals, from]),
              stack,
              budget
            )
          ),
        };
      }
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
    case "List": {
      const list: Node = { ...node, args: node.args.map(expand) };
      return list;
    }
    case "ListAccess": {
      const access: Node = {
        ...node,
        list: expand(node.list),
        index: expand(node.index),
      };
      return access;
    }
    // Σ, Π and ∫ bind their own variable: a slider named n or s outside
    // is not the index inside.
    case "RepeatedOperator": {
      const inner = new Set([...locals, node.index.symbol]);
      return {
        ...node,
        start: expand(node.start),
        end: expand(node.end),
        expression: expandDefinitions(
          node.expression,
          definitions,
          inner,
          stack,
          budget
        ),
      };
    }
    case "Integral": {
      if (node.differential.type !== "Identifier")
        throw Error("An integral needs a d and a variable, as in ds.");
      const inner = new Set([...locals, node.differential.symbol]);
      return {
        ...node,
        start: expand(node.start),
        end: expand(node.end),
        integrand: expandDefinitions(
          node.integrand,
          definitions,
          inner,
          stack,
          budget
        ),
      };
    }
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
      if (n.symbol === "infty") return () => Infinity;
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
      // max([a, b, c]), total([…]): a written list is its elements.
      const listed =
        n.args.length === 1 && n.args[0].type === "List"
          ? n.args[0].args
          : n.args;
      const name = n.callee.symbol;
      if (TRANSFORM_NAMES.has(name))
        throw Error(
          `${name === "laplace" ? "ℒ" : name === "fourier" ? "ℱ" : name}(f) is a function: give it a point, as in ${name === "laplace" ? "ℒ" : name}(f)(x).`
        );
      const args = listed.map(compile);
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
      const two = TWO_ARGUMENTS[name];
      if (two && args.length === 2) {
        const [a, b] = args;
        return (e) => two(a(e), b(e));
      }
      const many = MANY_ARGUMENTS[name];
      if (many && args.length >= 1)
        return (e) => many(...args.map((a) => a(e)));
      // π(x + 5), or k(x + 1) with k a number or a local, is a product, as
      // Desmos reads it, not a call.
      if (args.length === 1) {
        let value: Numeric | undefined;
        try {
          value = compile({ ...n.callee, type: "Identifier", symbol: name });
        } catch {
          value = undefined;
        }
        if (value) {
          const [arg] = args;
          const v = value;
          return (e) => v(e) * arg(e);
        }
      }
      throw Error(`Unsupported function in ODE: ${name}.`);
    }
    case "ListAccess": {
      // [a, b, c][k], counted from 1 as Desmos counts.
      if (n.list.type !== "List")
        throw Error("Only a written list can be indexed inside an ODE.");
      const items = n.list.args.map(compile);
      const index = compile(n.index);
      return (e) => {
        const k = Math.round(index(e));
        return k >= 1 && k <= items.length ? items[k - 1](e) : NaN;
      };
    }
    case "RepeatedOperator": {
      const index = n.index.symbol;
      const inner = new Set([...locals, index]);
      const body = compileNumber(n.expression, inner, degreeMode, []);
      const from = compile(n.start);
      const to = compile(n.end);
      const isSum = n.name === "Sum";
      return (e) => {
        // Desmos rounds the bounds.
        const a = Math.round(from(e));
        const b = Math.round(to(e));
        if (!Number.isFinite(a) || !Number.isFinite(b) || b - a > 1e5)
          return NaN;
        const saved = e[index];
        let total = isSum ? 0 : 1;
        for (let i = a; i <= b; i++) {
          e[index] = i;
          total = isSum ? total + body(e) : total * body(e);
        }
        e[index] = saved;
        return total;
      };
    }
    case "Integral": {
      if (n.differential.type !== "Identifier")
        throw Error("An integral needs a d and a variable, as in ds.");
      const variable = n.differential.symbol;
      const inner = new Set([...locals, variable]);
      const body = compileNumber(n.integrand, inner, degreeMode, []);
      const from = compile(n.start);
      const to = compile(n.end);
      return (e) => {
        const saved = e[variable];
        const value = integrate(
          (s) => {
            e[variable] = s;
            return body(e);
          },
          from(e),
          to(e)
        );
        e[variable] = saved;
        return value;
      };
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
      // ℒ(f)(s): Desmos's parser reads the point as a product.
      if (
        n.name === "Multiply" &&
        n.left.type === "FunctionCall" &&
        TRANSFORM_NAMES.has(n.left.callee.symbol)
      )
        return compileTransform(
          n.left.callee.symbol as TransformKind,
          n.left.args,
          compile(n.right),
          locals,
          degreeMode
        );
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
/** Splits at every `=` outside braces and brackets. */
export function splitEquals(latex: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < latex.length; i++) {
    const c = latex[i];
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth--;
    else if (c === "=" && depth === 0 && latex[i + 1] !== "=") {
      parts.push(latex.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(latex.slice(from));
  return parts;
}

/** The output variable of a transform inside a row, never a user's name. */
const POINT = "dsmtransformpoint";

/**
 * ℒ(f)(s) and its kin inside an ODE or PDE: the exact transform, found once
 * here, when there is one; else the numerical transform at each point. Only
 * a real value is a slope, so a complex one is NaN, a point with no slope.
 */
function compileTransform(
  kind: TransformKind,
  args: Node[],
  point: Numeric,
  locals: Set<string>,
  degreeMode: boolean
): Numeric {
  const [input, fromNode] = args;
  if (!input) throw Error("A transform needs a function to transform.");
  const from = fromNode?.type === "Identifier" ? fromNode.symbol : undefined;
  const answer = transform(kind, input, { from, to: POINT });
  const real = (re: number, im: number) =>
    Math.abs(im) <= 1e-9 * (1 + Math.abs(re)) ? re : NaN;
  const inner = new Set([...locals, POINT]);
  if (answer.exact) {
    try {
      const re = compileNumber(answer.exact.re, inner, degreeMode, []);
      const im = compileNumber(answer.exact.im, inner, degreeMode, []);
      return (e) => {
        e[POINT] = point(e);
        return real(re(e), im(e));
      };
    } catch {
      /* An answer this evaluator cannot read: the numerical transform. */
    }
  }
  const free = [...identifiersIn(input)].filter(
    (name) => name !== answer.from && name !== "pi" && name !== "e"
  );
  if (free.length)
    throw Error(
      `This transform has no closed form, and its numerical value needs ${free.join(", ")} to be a number.`
    );
  // The same points recur (a slope field's grid, a curve's steps): kept.
  const memo = new Map<number, number>();
  return (e) => {
    const s = point(e);
    let v = memo.get(s);
    if (v === undefined) {
      const c = answer.numeric(s);
      v = real(c.re, c.im);
      if (memo.size > 20000) memo.clear();
      memo.set(s, v);
    }
    return v;
  };
}

function identifiersIn(n: Node): Set<string> {
  const names = new Set<string>();
  visit(n, (node) => {
    if (node.type === "Identifier") names.add(node.symbol);
  });
  return names;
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
  const node = expandDefinitions(parse(cfg, latex), definitions, locals);
  return compileNumber(node, locals, degreeMode, []);
}

/**
 * How `latex` depends on the name `p`, read from its syntax tree rather than
 * from sample values, which a term such as sin(4πp) can fool by vanishing at
 * every sample: "absent"; "nonlinear" when it is not visibly a·p + b with a
 * and b free of p (products of two terms with p, p inside a function, p in a
 * denominator or a power); else the names its coefficient a depends on. A
 * term that is linear only after cancelling, such as p² − p² + p, is called
 * nonlinear: refusing is safe, solving the wrong equation is not.
 */
export function dependenceOn(
  latex: string,
  cfg: Config,
  variables: readonly string[],
  definitions: Definitions,
  p: string
): "absent" | "nonlinear" | { coefficient: Set<string> } {
  const node = expandDefinitions(
    parse(cfg, latex),
    definitions,
    new Set(variables)
  );
  if (!contains(node, p)) return "absent";
  /** The names the coefficient of p uses, or undefined if not affine. */
  const affine = (n: Node): Set<string> | undefined => {
    if (!contains(n, p)) return new Set();
    if (n.type === "Identifier") return new Set();
    if (n.type === "Negative" || n.type === "Positive") return affine(n.arg);
    if (n.type !== "BinaryOperator") return undefined;
    const withL = contains(n.left, p);
    const withR = contains(n.right, p);
    if (n.name === "Add" || n.name === "Subtract") {
      const a = affine(n.left);
      const b = affine(n.right);
      return a && b ? new Set([...a, ...b]) : undefined;
    }
    if (n.name === "Multiply" || n.name === "CrossMultiply") {
      if (withL && withR) return undefined;
      const inner = affine(withL ? n.left : n.right);
      const factor = identifiersIn(withL ? n.right : n.left);
      return inner && new Set([...inner, ...factor]);
    }
    if (n.name === "Divide" && !withR) {
      const inner = affine(n.left);
      return inner && new Set([...inner, ...identifiersIn(n.right)]);
    }
    return undefined;
  };
  const coefficient = affine(node);
  return coefficient ? { coefficient } : "nonlinear";
}

/** Every name a right-hand side uses, as Desmos's parser reads it. */
export function identifiersOf(latex: string, cfg: Config): Set<string> {
  const names = new Set<string>();
  visit(parse(cfg, latex), (node) => {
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
    expandDefinitions(parse(cfg, latex), definitions, new Set()),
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
  /**
   * The highest derivative near `guess` by Newton's method, a handful of
   * evaluations instead of a full search, or NaN when it does not settle or
   * lands on a root whose ∂F/∂y⁽ⁿ⁾ has the other sign than `side`: between
   * two simple roots that sign alternates, so the next root over is never
   * taken for this one.
   */
  follow: (
    x: number,
    state: readonly number[],
    guess: number,
    side: number
  ) => number;
  /** The sign of ∂F/∂y⁽ⁿ⁾ at a slope, which tells neighbouring roots apart. */
  side: (x: number, state: readonly number[], slope: number) => number;
  guards: (x: number, state: readonly number[], slope: number) => number[];
  /** F(x, y, …, y⁽ⁿ⁾) itself: 0 on a solution. */
  residual: (x: number, state: readonly number[], slope: number) => number;
  /**
   * Whether y⁽ⁿ⁾ enters other than linearly, as in (y′)² = 4y or
   * sin(y′) = x: then slopes can meet and part, and a curve can end in a cusp.
   */
  implicitSlope: boolean;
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
  // The equation's own =, not one inside braces: Σ_{n=1} has one.
  const sides = splitEquals(notation.latex);
  // No equals sign: an expression such as d/dx J_2(x), worked out by the
  // calculus rows, not an equation to solve.
  if (sides.length === 1) return undefined;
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
    left: parse(cfg, sides[0]),
    right: parse(cfg, sides[1]),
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
  const slopeOf = (e: Environment, slope: number) => {
    const h = 1e-7 * (1 + Math.abs(slope));
    e[p] = slope + h;
    const up = fn(e);
    e[p] = slope - h;
    return (up - fn(e)) / (2 * h);
  };
  function side(x: number, state: readonly number[], slope: number) {
    return Math.sign(slopeOf(env(x, state), slope));
  }
  function follow(
    x: number,
    state: readonly number[],
    guess: number,
    want: number
  ) {
    const e = env(x, state);
    let s = guess;
    for (let n = 0; n < 8; n++) {
      e[p] = s;
      const r = fn(e);
      const d = slopeOf(e, s);
      if (!Number.isFinite(r) || !Number.isFinite(d) || d === 0) return NaN;
      const step = r / d;
      s -= step;
      if (Math.abs(step) <= 1e-11 * (1 + Math.abs(s))) {
        e[p] = s;
        if (!(Math.abs(fn(e)) < 1e-8) || Math.abs(s) > slopeLimit) return NaN;
        return Math.sign(slopeOf(e, s)) === want ? s : NaN;
      }
    }
    return NaN;
  }
  return {
    ...notation,
    dependent,
    independent,
    kind: coefficients ? "polynomial" : "bounded-implicit",
    sample,
    follow,
    side,
    guards: (x, state, slope) =>
      denominators.map((f) => f(env(x, state, slope))),
    residual: (x, state, slope) => fn(env(x, state, slope)),
    implicitSlope: !coefficients || coefficients.length > 2,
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
      expandDefinitions(parse(cfg, s), definitions, new Set()),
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
