/**
 * A vector row worked out symbolically: v⃗ × w⃗ shown as ⟨1, −a, ab⟩, not
 * only drawn. Rafael (2026-12-06): the 3D calculator already has a cross
 * product, "you just have to make it work symbolically".
 *
 * Desmos computes numbers. This reads the same row as algebra: each vector
 * name stands for the components typed for it, and the operations are the
 * textbook ones on those components, folded by the shared simplifier
 * (src/symbolic). Sums, differences, scalar multiples, dot (·) and cross
 * (×) products, |v| and .x/.y/.z all have a component rule; proj, unit and
 * angle arrive already written in those terms (syntax.ts, translate). What
 * has no rule, a vector inside sin, say, gives no symbolic form, and the
 * row is still drawn by Desmos.
 */
import { parseRootLatex, type Config } from "../../../text-mode-core";
import {
  add,
  call,
  divide,
  collectLikeTerms,
  differentiate,
  fold,
  id,
  multiply,
  negative,
  number,
  pythagorean,
  replaceIdentifier,
  subtract,
  toLatex,
  type Node,
} from "../../symbolic";
import { groupEnd, nativeName, translate, type Dimensions } from "./syntax";

type Value = { kind: "scalar"; node: Node } | { kind: "vector"; parts: Node[] };

/** The components typed for each vector name, by Desmos identifier. */
export type Definitions = Map<string, string>;

const scalar = (node: Node): Value => ({ kind: "scalar", node });
const vector = (parts: Node[]): Value => ({ kind: "vector", parts });

/** Desmos's identifier symbol for a native name: v_{vec} → v_vec. */
const symbolOf = (native: string) => native.replace(/[{}]/g, "");

class NoRule extends Error {}

/**
 * Folded, like terms gathered in one order (k+1 in every component), and
 * sin²u + cos²u read as 1 wherever that makes it shorter.
 */
const tidy = (node: Node) => pythagorean(fold(collectLikeTerms(fold(node))));

/**
 * Everything a row can name besides plain vectors: vector functions r⃗(t),
 * fields F⃗(x, y, z), scalar functions f(x, y), points A = (1, 2, 3), and a
 * way to integrate. All of it read as components, so every operation on
 * them is the textbook one done component by component.
 */
interface Env {
  vectors: Map<string, Node[]>;
  curves: Map<string, { parameter: string; parts: Node[] }>;
  fields: Map<string, { variables: string[]; parts: Node[] }>;
  functions: Map<string, { parameters: string[]; body: Node }>;
  points: Map<string, Node[]>;
  /** ∫_a^b f dt exactly, by the calculus rows' integrator; LaTeX in and out. */
  integrate?: (latex: string) => string | undefined;
  cfg: Config;
  dims: Dimensions;
}

// ---- ∇ as an operator ---------------------------------------------------------

const NABLA_OPERATORS = ["vgrad", "vdiv", "vcurl", "vlap", "vat"];

/** The braces group starting at `start` ({…}): the index just past it. */
function braceEnd(latex: string, start: number): number {
  let depth = 0;
  for (let i = start; i < latex.length; i++) {
    if (latex[i] === "\\") {
      i++;
      continue;
    }
    if (latex[i] === "{") depth++;
    if (latex[i] === "}" && --depth === 0) return i + 1;
  }
  return latex.length;
}

/**
 * ∇ written as operator calls the evaluator knows: ∇f → grad f, ∇·F → div F,
 * ∇×F → curl F, ∇²u → the Laplacian, each applied to what follows it — a
 * name, a bracket, or another ∇ — and ∇f(1, 2, 3) as ∇f evaluated there.
 * Innermost first, so ∇·(∇×F) and ∇×∇f need no special cases.
 */
export function rewriteNabla(latex: string): string | undefined {
  const OPEN = String.raw`\left(`;
  const CLOSE = String.raw`\right)`;
  const OPERATOR = String.raw`\operatorname`;
  const ARROW = String.raw`\overrightarrow`;
  let s = latex.replace(/\\nabla ?/g, "∇");
  if (!s.includes("∇")) return undefined;
  let i: number;
  while ((i = s.lastIndexOf("∇")) >= 0) {
    let j = i + 1;
    let op = "vgrad";
    for (const [token, name] of [
      ["^{2}", "vlap"],
      [String.raw`\times`, "vcurl"],
      [String.raw`\cdot`, "vdiv"],
    ] as const)
      if (s.startsWith(token, j)) {
        op = name;
        j += token.length;
        break;
      }
    while (s[j] === " ") j++;
    let end: number;
    let isName = false;
    if (s.startsWith(OPEN, j)) end = groupEnd(s, j);
    else if (s.startsWith(`${OPERATOR}{`, j)) {
      end = braceEnd(s, j + OPERATOR.length);
      if (s.startsWith(OPEN, end)) end = groupEnd(s, end);
    } else if (s.startsWith(`${ARROW}{`, j)) {
      end = braceEnd(s, j + ARROW.length);
      isName = true;
    } else if (/[A-Za-z]/.test(s[j] ?? "")) {
      end = j + 1;
      if (s.startsWith("_{", end)) end = braceEnd(s, end + 1);
      isName = true;
    } else return undefined;
    let call = `${OPERATOR}{${op}}${OPEN}${s.slice(j, end)}${CLOSE}`;
    // ∇f(1, 2, 3): the gradient, at that point.
    if (isName && s.startsWith(OPEN, end)) {
      const close = groupEnd(s, end);
      const args = s.slice(end + OPEN.length, close - CLOSE.length);
      call = `${OPERATOR}{vat}${OPEN}${call},${args}${CLOSE}`;
      end = close;
    }
    s = s.slice(0, i) + call + s.slice(end);
  }
  return s;
}

const coordinates = (dims: Dimensions) =>
  dims === 3 ? ["x", "y", "z"] : ["x", "y"];

/** `node` with each variable replaced at once, so no value is replaced again. */
function substitute(node: Node, variables: string[], values: Node[]): Node {
  let out = node;
  variables.forEach((v, i) => {
    out = replaceIdentifier(out, v, id(`v_{sub${i}}`));
  });
  variables.forEach((_, i) => {
    out = replaceIdentifier(out, `v_sub${i}`, values[i]);
    out = replaceIdentifier(out, `v_{sub${i}}`, values[i]);
  });
  return out;
}

function pad(parts: Node[], n: number) {
  const out = [...parts];
  while (out.length < n) out.push(number(0));
  return out;
}

function dot(a: Node[], b: Node[]): Node {
  const n = Math.max(a.length, b.length);
  const [x, y] = [pad(a, n), pad(b, n)];
  return x
    .map((ai, i) => multiply(ai, y[i]))
    .reduce((sum, term) => add(sum, term));
}

function cross(a: Node[], b: Node[]): Node[] {
  const [a1, a2, a3] = pad(a, 3);
  const [b1, b2, b3] = pad(b, 3);
  return [
    subtract(multiply(a2, b3), multiply(a3, b2)),
    subtract(multiply(a3, b1), multiply(a1, b3)),
    subtract(multiply(a1, b2), multiply(a2, b1)),
  ];
}

function hasVector(node: Node, defs: Map<string, Node[]>): boolean {
  if (node.type === "Identifier") return defs.has(node.symbol);
  if (node.type === "Seq") return true;
  for (const value of Object.values(node))
    if (value && typeof value === "object") {
      const children = Array.isArray(value) ? value : [value];
      for (const child of children)
        if (
          child &&
          typeof child === "object" &&
          "type" in child &&
          hasVector(child as Node, defs)
        )
          return true;
    }
  return false;
}

/** The arguments of a call, a single vector spread into its components. */
function argumentsOf(args: Node[], env: Env, count: number): Node[] {
  if (args.length === 1 && count > 1) {
    const v = evaluate(args[0], env);
    if (v.kind === "vector") return pad(v.parts, count);
  }
  return args.map((a) => {
    const v = evaluate(a, env);
    if (v.kind !== "scalar") throw new NoRule();
    return v.node;
  });
}

const componentwise = (v: Value, f: (n: Node) => Node): Value =>
  v.kind === "vector" ? vector(v.parts.map(f)) : scalar(f(v.node));

function derivativeOf(node: Node, variable: string, order = 1): Node {
  let out = node;
  for (let i = 0; i < order; i++) out = fold(differentiate(out, variable));
  return out;
}

function nablaOperator(name: string, args: Node[], env: Env): Value {
  const xs = coordinates(env.dims);
  const d = (n: Node, c: string) => derivativeOf(n, c);
  const v = evaluate(args[0], env);
  switch (name) {
    case "vgrad":
      if (v.kind !== "scalar") throw new NoRule();
      return vector(xs.map((c) => d(v.node, c)));
    case "vdiv":
      if (v.kind !== "vector") throw new NoRule();
      return scalar(
        pad(v.parts, xs.length)
          .slice(0, xs.length)
          .map((p, i) => d(p, xs[i]))
          .reduce((a, b) => add(a, b))
      );
    case "vcurl": {
      if (v.kind !== "vector") throw new NoRule();
      const [P, Q, R] = pad(v.parts, 3);
      if (env.dims === 2) return scalar(subtract(d(Q, "x"), d(P, "y")));
      return vector([
        subtract(d(R, "y"), d(Q, "z")),
        subtract(d(P, "z"), d(R, "x")),
        subtract(d(Q, "x"), d(P, "y")),
      ]);
    }
    case "vlap":
      return componentwise(v, (n) =>
        xs.map((c) => derivativeOf(n, c, 2)).reduce((a, b) => add(a, b))
      );
    case "vat": {
      const at = argumentsOf(args.slice(1), env, xs.length);
      return componentwise(v, (n) => substitute(n, xs.slice(0, at.length), at));
    }
  }
  throw new NoRule();
}

function evaluate(node: Node, env: Env): Value {
  const defs = env.vectors;
  const ev = (n: Node) => evaluate(n, env);
  const asScalar = (v: Value) => {
    if (v.kind !== "scalar") throw new NoRule();
    return v.node;
  };
  switch (node.type) {
    case "Identifier": {
      const parts = defs.get(node.symbol);
      if (parts) return vector(parts);
      // AB⃗ between two named points: B − A.
      const between = /^([A-Z])_vec([A-Z])$/.exec(node.symbol);
      const from = between && env.points.get(between[1]);
      const to = between && env.points.get(between[2]);
      if (from && to) {
        const n = Math.max(from.length, to.length);
        const [a, b] = [pad(from, n), pad(to, n)];
        return vector(b.map((bi, i) => subtract(bi, a[i])));
      }
      // A field or function named bare, as ∇ applies it: its formula.
      const field = env.fields.get(node.symbol);
      if (field)
        return vector(
          field.parts.map((p) =>
            substitute(
              p,
              field.variables,
              field.variables.map((v) => id(v))
            )
          )
        );
      const fn = env.functions.get(node.symbol);
      if (fn?.parameters.every((p) => coordinates(env.dims).includes(p)))
        return scalar(fn.body);
      if (env.curves.has(node.symbol)) throw new NoRule();
      return scalar(node);
    }
    case "Seq":
      if (node.args.length !== 2 && node.args.length !== 3) throw new NoRule();
      return vector(node.args.map((a) => asScalar(ev(a))));
    case "Negative": {
      const v = ev(node.arg);
      return v.kind === "vector"
        ? vector(v.parts.map((p) => negative(p)))
        : scalar(negative(v.node));
    }
    case "Norm": {
      const v = ev(node.arg);
      return v.kind === "vector"
        ? scalar(call("sqrt", dot(v.parts, v.parts)))
        : scalar({ ...node, arg: v.node });
    }
    case "BinaryOperator": {
      const l = ev(node.left);
      const r = ev(node.right);
      switch (node.name) {
        case "Add":
        case "Subtract": {
          const op = node.name === "Add" ? add : subtract;
          if (l.kind === "scalar" && r.kind === "scalar")
            return scalar(op(l.node, r.node));
          if (l.kind === "vector" && r.kind === "vector") {
            const n = Math.max(l.parts.length, r.parts.length);
            const [a, b] = [pad(l.parts, n), pad(r.parts, n)];
            return vector(a.map((ai, i) => op(ai, b[i])));
          }
          throw new NoRule();
        }
        case "Multiply":
        case "CrossMultiply": {
          if (l.kind === "scalar" && r.kind === "scalar")
            return scalar(multiply(l.node, r.node));
          if (l.kind === "scalar" && r.kind === "vector")
            return vector(r.parts.map((p) => multiply(l.node, p)));
          if (l.kind === "vector" && r.kind === "scalar")
            return vector(l.parts.map((p) => multiply(p, r.node)));
          if (l.kind === "vector" && r.kind === "vector") {
            if (node.name === "Multiply") return scalar(dot(l.parts, r.parts));
            // In the plane a × b is the number a₁b₂ − a₂b₁.
            if (l.parts.length === 2 && r.parts.length === 2)
              return scalar(cross(l.parts, r.parts)[2]);
            return vector(cross(l.parts, r.parts));
          }
          throw new NoRule();
        }
        case "Divide":
          if (r.kind !== "scalar") throw new NoRule();
          return l.kind === "scalar"
            ? scalar(divide(l.node, r.node))
            : vector(l.parts.map((p) => divide(p, r.node)));
        case "Exponent":
          return scalar({
            ...node,
            left: asScalar(l),
            right: asScalar(r),
          });
      }
      throw new NoRule();
    }
    case "DotAccess": {
      const v = ev(node.object);
      const prop =
        node.property.type === "Identifier" ? node.property.symbol : "";
      const i = ["x", "y", "z"].indexOf(prop);
      if (v.kind !== "vector" || i < 0) throw new NoRule();
      return scalar(pad(v.parts, 3)[i]);
    }
    case "OrderedPairAccess": {
      const v = ev(node.point);
      if (v.kind !== "vector") throw new NoRule();
      return scalar(v.parts[node.index === "x" ? 0 : 1]);
    }
    case "FunctionCall": {
      const name = node.callee.symbol;
      if (NABLA_OPERATORS.includes(name))
        return nablaOperator(name, node.args, env);
      const curve = env.curves.get(name);
      if (curve) {
        const [t] = argumentsOf(node.args, env, 1);
        return vector(
          curve.parts.map((p) => substitute(p, [curve.parameter], [t]))
        );
      }
      const field = env.fields.get(name);
      if (field) {
        const at = argumentsOf(node.args, env, field.variables.length);
        return vector(
          field.parts.map((p) => substitute(p, field.variables, at))
        );
      }
      const fn = env.functions.get(name);
      if (fn) {
        const at = argumentsOf(node.args, env, fn.parameters.length);
        return scalar(substitute(fn.body, fn.parameters, at));
      }
      // A function of numbers: its arguments must be numbers too.
      return scalar({
        ...node,
        args: node.args.map((a) => asScalar(ev(a))),
      });
    }
    case "Prime": {
      // r⃗′(t), r⃗″(t), f′(x): differentiated, then evaluated at the argument.
      const name = node.arg.callee.symbol;
      const curve = env.curves.get(name);
      if (curve) {
        const [t] = argumentsOf(node.arg.args, env, 1);
        return vector(
          curve.parts.map((p) =>
            substitute(
              derivativeOf(p, curve.parameter, node.order),
              [curve.parameter],
              [t]
            )
          )
        );
      }
      const fn = env.functions.get(name);
      if (fn && fn.parameters.length === 1) {
        const [x] = argumentsOf(node.arg.args, env, 1);
        const [p] = fn.parameters;
        return scalar(
          substitute(derivativeOf(fn.body, p, node.order), [p], [x])
        );
      }
      throw new NoRule();
    }
    case "Derivative":
      return componentwise(ev(node.arg), (n) =>
        derivativeOf(n, node.variable.symbol)
      );
    case "Integral": {
      // Component by component, each an exact definite integral.
      const integrand = ev(node.integrand);
      const lower = asScalar(ev(node.start));
      const upper = asScalar(ev(node.end));
      const one = (f: Node): Node => {
        if (!env.integrate) throw new NoRule();
        const latex = toLatex(env.cfg, {
          ...node,
          integrand: tidy(f),
          start: lower,
          end: upper,
        });
        const found = env.integrate(latex);
        if (found === undefined) throw new NoRule();
        return parseRootLatex(env.cfg, found) as Node;
      };
      return componentwise(integrand, one);
    }
    default:
      if (hasVector(node, defs)) throw new NoRule();
      return scalar(node);
  }
}

/** The plain-point reading of ⟨…⟩ the symbolic parse wants. */
const asPoint = (parts: string[]) =>
  String.raw`\left(${parts.join(",")}\right)`;

export interface Worked {
  /** The result as LaTeX: ⟨…⟩ for a vector, the value for a number. */
  latex: string;
  vector: boolean;
}

/**
 * Every vector's components as trees, each name's own written in the
 * others' terms (w⃗ = 2v⃗ − u⃗ is worked out from u⃗ and v⃗). Names defined
 * twice, or in a loop, are left out.
 */
function resolve(
  cfg: Config,
  definitions: Definitions,
  dims: Dimensions,
  env: Env
): Map<string, Node[]> {
  const out = env.vectors;
  const pending = new Map(definitions);
  for (let round = 0; round < definitions.size && pending.size; round++)
    for (const [native, value] of [...pending]) {
      try {
        const node = parseRootLatex(
          cfg,
          translate(value, { dims, literal: asPoint })
        ) as Node;
        const v = evaluate(node, env);
        if (v.kind !== "vector") throw new NoRule();
        out.set(symbolOf(native), v.parts.map(fold));
        pending.delete(native);
      } catch {
        // Waits for a name defined later, or never works out.
      }
    }
  return out;
}

/** What the other rows of a graph define, as the plugin read them. */
export interface Context {
  /** Vector names to what was typed for them. */
  vectors: Definitions;
  /** r⃗(t) = ⟨…⟩: native name, parameter and components. */
  curves?: { native: string; parameter: string; parts: string[] }[];
  /** F⃗(x, y, z) = ⟨…⟩. */
  fields?: { native: string; variables: string[]; parts: string[] }[];
  /** Every row's LaTeX, for f(x, y) = … and A = (1, 2, 3). */
  latexes?: readonly string[];
  integrate?: (latex: string) => string | undefined;
}

const SCALAR_FUNCTION = /^([a-zA-Z])\\left\(([a-z](?:,[a-z])*)\\right\)=(.+)$/;
const POINT = /^([A-Z])=\\left\((.+)\\right\)$/;

function environment(cfg: Config, context: Context, dims: Dimensions): Env {
  const parse = (latex: string) =>
    parseRootLatex(cfg, translate(latex, { dims, literal: asPoint })) as Node;
  const symbolFor = (latex: string) => {
    const node = parse(latex);
    return node.type === "Identifier" ? node.symbol : latex;
  };
  const env: Env = {
    vectors: new Map(),
    curves: new Map(),
    fields: new Map(),
    functions: new Map(),
    points: new Map(),
    integrate: context.integrate,
    cfg,
    dims,
  };
  const tryAdd = (add: () => void) => {
    try {
      add();
    } catch {
      // A row that does not parse names nothing.
    }
  };
  for (const c of context.curves ?? [])
    tryAdd(() =>
      env.curves.set(symbolOf(c.native), {
        parameter: symbolFor(c.parameter),
        parts: c.parts.map(parse),
      })
    );
  for (const f of context.fields ?? [])
    tryAdd(() =>
      env.fields.set(symbolOf(f.native), {
        variables: f.variables,
        parts: f.parts.map(parse),
      })
    );
  for (const latex of context.latexes ?? []) {
    const trimmed = latex.trim();
    const fn = SCALAR_FUNCTION.exec(trimmed);
    if (fn)
      tryAdd(() =>
        env.functions.set(fn[1], {
          parameters: fn[2].split(","),
          body: parse(fn[3]),
        })
      );
    const point = POINT.exec(trimmed);
    if (point)
      tryAdd(() => {
        const node = parse(String.raw`\left(${point[2]}\right)`);
        const v = evaluate(node, env);
        if (v.kind === "vector") env.points.set(point[1], v.parts);
      });
  }
  resolve(cfg, context.vectors, dims, env);
  return env;
}

/** A row's value worked out symbolically, or undefined when it has no rule. */
export function workOut(
  latex: string,
  context: Context,
  dims: Dimensions,
  cfg: Config
): Worked | undefined {
  try {
    const named: Config = {
      ...cfg,
      operatorNames: new Set([...cfg.operatorNames, ...NABLA_OPERATORS]),
    };
    const env = environment(named, context, dims);
    const node = parseRootLatex(
      named,
      translate(rewriteNabla(latex) ?? latex, { dims, literal: asPoint })
    ) as Node;
    const v = evaluate(node, env);
    if (v.kind === "scalar")
      return { latex: toLatex(cfg, tidy(v.node)), vector: false };
    const parts = v.parts.map((p) => toLatex(cfg, tidy(p)));
    return {
      latex: String.raw`\left\langle ${parts.join(",")}\right\rangle`,
      vector: true,
    };
  } catch {
    return undefined;
  }
}

/** The definitions a graph's rows give: name → what was typed for it. */
export function definitionsOf(
  rows: { kind: string; name?: string; value?: string }[]
): Definitions {
  const out: Definitions = new Map();
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.kind !== "vector" || !r.name || r.value === undefined) continue;
    const native = nativeName(r.name);
    if (seen.has(native)) out.delete(native);
    else out.set(native, r.value);
    seen.add(native);
  }
  return out;
}
