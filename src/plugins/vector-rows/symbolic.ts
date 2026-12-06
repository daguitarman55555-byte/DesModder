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
  fold,
  multiply,
  negative,
  number,
  subtract,
  toLatex,
  type Node,
} from "../../symbolic";
import { nativeName, translate, type Dimensions } from "./syntax";

type Value = { kind: "scalar"; node: Node } | { kind: "vector"; parts: Node[] };

/** The components typed for each vector name, by Desmos identifier. */
export type Definitions = Map<string, string>;

const scalar = (node: Node): Value => ({ kind: "scalar", node });
const vector = (parts: Node[]): Value => ({ kind: "vector", parts });

/** Desmos's identifier symbol for a native name: v_{vec} → v_vec. */
const symbolOf = (native: string) => native.replace(/[{}]/g, "");

class NoRule extends Error {}

/** Folded, then like terms gathered in one order: k+1 in every component. */
const tidy = (node: Node) => fold(collectLikeTerms(fold(node)));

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

function evaluate(node: Node, defs: Map<string, Node[]>): Value {
  const ev = (n: Node) => evaluate(n, defs);
  const asScalar = (v: Value) => {
    if (v.kind !== "scalar") throw new NoRule();
    return v.node;
  };
  switch (node.type) {
    case "Identifier": {
      const parts = defs.get(node.symbol);
      return parts ? vector(parts) : scalar(node);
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
          if (l.kind === "vector" && r.kind === "vector")
            return node.name === "Multiply"
              ? scalar(dot(l.parts, r.parts))
              : vector(cross(l.parts, r.parts));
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
    case "FunctionCall":
      // A function of numbers: its arguments must be numbers too.
      return scalar({
        ...node,
        args: node.args.map((a) => asScalar(ev(a))),
      });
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
  dims: Dimensions
): Map<string, Node[]> {
  const out = new Map<string, Node[]>();
  const pending = new Map(definitions);
  for (let round = 0; round < definitions.size && pending.size; round++)
    for (const [native, value] of [...pending]) {
      try {
        const node = parseRootLatex(
          cfg,
          translate(value, { dims, literal: asPoint })
        ) as Node;
        const v = evaluate(node, out);
        if (v.kind !== "vector") throw new NoRule();
        out.set(symbolOf(native), v.parts.map(fold));
        pending.delete(native);
      } catch {
        // Waits for a name defined later, or never works out.
      }
    }
  return out;
}

/** A row's value worked out symbolically, or undefined when it has no rule. */
export function workOut(
  latex: string,
  definitions: Definitions,
  dims: Dimensions,
  cfg: Config
): Worked | undefined {
  try {
    const defs = resolve(cfg, definitions, dims);
    const node = parseRootLatex(
      cfg,
      translate(latex, { dims, literal: asPoint })
    ) as Node;
    const v = evaluate(node, defs);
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
