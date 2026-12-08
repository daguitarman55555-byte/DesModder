/**
 * ∂ and ∇ typed into rows (Rafael, 2026-12-06): with f(x, y) = … and
 * F⃗(x, y) = ⟨…⟩ defined, ∂f/∂x, ∂²f/∂x∂y, ∂/∂x(…), ∇f, ∇²f, ∇·F⃗ and ∇×F⃗
 * are worked out symbolically under the row. ∇f, and ∇×F⃗ in space, are
 * drawn as the fields they are; a scalar answer is drawn only in space, as
 * a surface: on the plane, the formula only (Rafael's choice).
 *
 * The symbols themselves are the shared notation's (src/symbolic/
 * notationInstall.ts): partial, del or par typed gives ∂, nabla or grad ∇,
 * div ∇·, curl ∇×. The row holds the characters, which Desmos draws but its
 * evaluator refuses, so the plugin hands the evaluator its answer instead.
 */
import { parseLatex, type Config } from "../../../text-mode-core";
import { implicitProducts } from "../../calculus/integrate";
import {
  add,
  call,
  differentiate,
  divide,
  fold,
  multiply,
  identifiersIn,
  number,
  subtract,
  toLatex,
  visit,
  type Node,
} from "../../symbolic";
import { forDesmos, withFunctionNames, type CalculusLabel } from "./calculus";

const L = String.raw;

/**
 * The field's name after ∇· or ∇× gets its arrow, once the row is left:
 * rewriting the row being typed in would throw its cursor to the end.
 */
export function arrowAfterNabla(latex: string): string {
  return latex.replace(
    /(∇\\(?:cdot|times) ?)([A-Z])(?![a-zA-Z_])/g,
    L`$1\overrightarrow{$2}`
  );
}

// ---- ∂ and ∇ ----------------------------------------------------------------

const FN = L`[A-Za-z](?:_\{[A-Za-z0-9]+\})?`;
const VAR = "[xyz]";

/** A ∂ or ∇ row, read. */
export type NablaRow =
  /** ∂f/∂x, ∂²f/∂x², ∂²f/∂x∂y: `by` innermost first. */
  | { kind: "partial"; fn: string; by: string[] }
  /** ∂/∂x (anything) */
  | { kind: "partialOf"; body: string; by: string }
  | { kind: "gradient"; fn: string }
  | { kind: "laplacian"; fn: string }
  | { kind: "divergence"; field: string }
  | { kind: "curl"; field: string }
  /** D_{⟨a,b⟩}f: the rate of change of f along a direction, ∇f·û. */
  | { kind: "directional"; fn: string; direction: string[] }
  /** Has ∂ or ∇, but in no form above. */
  | { kind: "unknown" };

export function readNablaRow(raw: string): NablaRow | undefined {
  const directional = new RegExp(
    L`^D_\{\\left\\langle(.+)\\right\\rangle\}(${FN})$`
  ).exec(raw.replace(/\\[,;: ]|\s+/g, ""));
  if (directional)
    return {
      kind: "directional",
      fn: directional[2],
      direction: directional[1].split(","),
    };
  if (!/[∂∇]/.test(raw)) return undefined;
  // ∂f/∂x while it is typed: "/" took only the f as the fraction's top.
  const s = raw.replace(/\\[,;: ]|\s+/g, "").replace(/∂\\frac\{/g, L`\frac{∂`);
  let m: RegExpExecArray | null;
  if ((m = new RegExp(L`^\\frac\{∂(${FN})\}\{∂(${VAR})\}$`).exec(s)))
    return { kind: "partial", fn: m[1], by: [m[2]] };
  if (
    (m = new RegExp(
      L`^\\frac\{∂\^\{2\}(${FN})\}\{∂(${VAR})(?:\^\{2\}|∂(${VAR}))\}$`
    ).exec(s))
  )
    // ∂²f/∂x∂y is ∂/∂x of ∂f/∂y: the right-hand letter goes first.
    return { kind: "partial", fn: m[1], by: [m[3] ?? m[2], m[2]] };
  if ((m = new RegExp(L`^\\frac\{∂\}\{∂(${VAR})\}(.+)$`).exec(s)))
    return { kind: "partialOf", body: m[2], by: m[1] };
  if ((m = new RegExp(L`^∇\^\{2\}(${FN})$`).exec(s)))
    return { kind: "laplacian", fn: m[1] };
  // F⃗, or F while the row is still being typed in.
  const ARROW = L`(?:\\overrightarrow\{(${FN})\}|([A-Z](?:_\{[A-Za-z0-9]+\})?))`;
  if ((m = new RegExp(L`^∇\\cdot${ARROW}$`).exec(s)))
    return { kind: "divergence", field: m[1] ?? m[2] };
  if ((m = new RegExp(L`^∇\\times${ARROW}$`).exec(s)))
    return { kind: "curl", field: m[1] ?? m[2] };
  if ((m = new RegExp(`^∇(${FN})$`).exec(s)))
    return { kind: "gradient", fn: m[1] };
  return { kind: "unknown" };
}

/** f(x, y) = …: the graph's functions of several letters. */
export type Scalars = ReadonlyMap<string, { vars: string[]; body: string }>;

export function scalarDefinitions(latexList: readonly string[]): Scalars {
  const out = new Map<string, { vars: string[]; body: string }>();
  const DEF = new RegExp(L`^(${FN})\\left\(([a-z](?:,[a-z])*)\\right\)=(.+)$`);
  for (const latex of latexList) {
    const m = DEF.exec(latex.trim());
    if (m && !out.has(m[1]))
      out.set(m[1], { vars: m[2].split(","), body: m[3] });
  }
  return out;
}

export interface NablaResult {
  label: CalculusLabel | "Not yet";
  /** A scalar answer, as LaTeX. */
  latex?: string;
  /** A vector answer's components, as LaTeX: drawn as a field. */
  parts?: string[];
  /** Why there is no answer. */
  error?: string;
  /** What the evaluator draws for a scalar answer, if anything. */
  plot?: string;
}

const CONSTANTS = new Set(["pi", "e", "tau"]);

/**
 * A ∂ or ∇ row worked out. `fields` maps a field's name to its components;
 * the letters are x, y on the plane and x, y, z in space.
 */
export function workOutNabla(
  row: NablaRow,
  scalars: Scalars,
  fields: ReadonlyMap<string, readonly string[]>,
  desmosConfig: Config,
  dims: 2 | 3
): NablaResult {
  const cfg = withFunctionNames(desmosConfig);
  const axes = dims === 3 ? ["x", "y", "z"] : ["x", "y"];
  const tree = (body: string) => {
    let t = parseLatex(cfg, inline(body, scalars));
    for (const v of axes) t = implicitProducts(t, v);
    return t;
  };
  const d = (node: Node, v: string) => fold(differentiate(node, v));
  const emit = (n: Node) => toLatex(cfg, n);
  const scalar = (name: string) => {
    const def = scalars.get(name);
    if (!def) {
      const vars = axes.join(", ");
      throw new Error(`Define ${name}(${vars}) = … in a row first.`);
    }
    return tree(def.body);
  };
  const field = (name: string) => {
    const parts = fields.get(name);
    if (!parts) throw new Error(`Define the field ${name}⃗(x, y) = ⟨…⟩ first.`);
    const out = parts.map(tree);
    while (out.length < axes.length) out.push(number(0));
    return out;
  };
  const one = (n: Node): NablaResult => {
    const folded = fold(n);
    const latex = emit(folded);
    const free = identifiersIn(folded).filter((l) => !CONSTANTS.has(l));
    let callsFunction = false;
    visit(folded, (c) => {
      if (c.type === "FunctionCall") callsFunction = true;
    });
    const exact = free.length === 0 && !callsFunction;
    // On the plane, the formula only (Rafael); in space, the surface.
    const plot =
      dims === 3 && !exact && free.every((l) => l === "x" || l === "y")
        ? `z=${forDesmos(latex)}`
        : undefined;
    return { label: exact ? "Exact" : "Symbolic", latex, plot };
  };
  const vector = (nodes: Node[]): NablaResult => ({
    label: "Symbolic",
    parts: nodes.map((n) => emit(fold(n))),
  });
  try {
    switch (row.kind) {
      case "unknown":
        return {
          label: "Not yet",
          error: "Write ∂f/∂x, ∂/∂x(…), ∇f, ∇²f, ∇·F⃗ or ∇×F⃗.",
        };
      case "partial": {
        let t = scalar(row.fn);
        for (const v of row.by) t = d(t, v);
        return one(t);
      }
      case "partialOf":
        return one(d(tree(row.body), row.by));
      case "gradient": {
        const f = scalar(row.fn);
        return vector(axes.map((v) => d(f, v)));
      }
      case "directional": {
        const f = scalar(row.fn);
        const u = row.direction.map(tree);
        if (u.length !== axes.length)
          throw new Error(
            `The direction needs ${axes.length} components, one per letter ${axes.join(", ")}.`
          );
        // ∇f·u/|u|: the direction counts, its length does not.
        const length = call(
          "sqrt",
          u.map((c) => multiply(c, c)).reduce((a, b) => add(a, b))
        );
        const along = axes
          .map((v, i) => multiply(d(f, v), u[i]))
          .reduce((a, b) => add(a, b));
        return one(divide(along, length));
      }
      case "laplacian": {
        const f = scalar(row.fn);
        return one(axes.map((v) => d(d(f, v), v)).reduce((a, b) => add(a, b)));
      }
      case "divergence": {
        const F = field(row.field);
        return one(axes.map((v, i) => d(F[i], v)).reduce((a, b) => add(a, b)));
      }
      case "curl": {
        const [P, Q, R] = field(row.field);
        const k = subtract(d(Q, "x"), d(P, "y"));
        // On the plane, the k̂ component: how fast the field turns.
        if (dims === 2) return one(k);
        return vector([
          subtract(d(R, "y"), d(Q, "z")),
          subtract(d(P, "z"), d(R, "x")),
          k,
        ]);
      }
    }
  } catch (error) {
    return {
      label: "Not yet",
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** f(x, y) inside a body, with f defined in those letters, as its formula. */
function inline(body: string, scalars: Scalars): string {
  let out = body;
  for (const [name, { vars, body: formula }] of scalars) {
    const call = L`${name}\left(${vars.join(",")}\right)`;
    out = out.split(call).join(L`\left(${formula}\right)`);
  }
  return out;
}
