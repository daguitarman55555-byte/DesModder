/**
 * Rows about matrices of any size, worked out exactly (calculus/
 * linearAlgebra.ts): A⁻¹, Aᵀ, Aⁿ, det, tr, rank, rref, adj, eigenvalues,
 * det(A − λI), e^{At}, √A, QR, Hessian and Jacobian, and any sum, product
 * or quotient of those, typed the way a textbook writes them.
 *
 * Matrices are defined by bmatrix rows, `A = [⋯]` or `R(θ) = [⋯]`, of any
 * size. Desmos holds numeric bmatrix rows itself but has no inverse, no
 * eigenvalues and no matrix of expressions, so a row that asks for one is
 * answered on its line and hidden from Desmos.
 *
 * The expression language is read here, not by Desmos's parser, which has no
 * matrix values: a small recursive-descent reader over the row's LaTeX in
 * which a letter is a matrix when a row defines it as one, I is the identity
 * of whatever size it meets, and every other letter is a scalar.
 */
import { parseLatex, type Config } from "../../../text-mode-core";
import {
  add,
  call,
  divide,
  id,
  identifiersIn,
  multiply,
  negative,
  number,
  replaceIdentifier,
  toLatex,
  type Node,
} from "../../symbolic";
import {
  LinearAlgebraError,
  adjugate,
  cols,
  determinant,
  eigenvalues,
  hessian,
  identity,
  integerPower,
  inverse,
  jacobian,
  matrixFunction,
  orthonormalColumns,
  plus,
  rank,
  rows,
  rref,
  scale,
  tidy,
  times,
  trace,
  transpose,
  type Matrix,
} from "../../calculus/linearAlgebra";
import { implicitProducts } from "../../calculus/integrate";
import { withFunctionNames, type CalculusLabel } from "./calculus";
import { groupEnd, splitTop } from "./syntax";
import type { MatrixRead } from "./matrix";
import { power } from "../../symbolic/tree";

const L = String.raw;

// ---- definitions -------------------------------------------------------------

export interface MatrixDefinition {
  params: string[];
  entries: string[][];
}

export interface LinearDefinitions {
  matrices: Map<string, MatrixDefinition>;
  /** f(x, y) = … */
  scalars: Map<string, { vars: string[]; body: string }>;
  /** T⃗(r, θ) = ⟨…⟩ */
  maps: Map<string, { vars: string[]; parts: string[] }>;
}

const NAME = L`([A-Za-z](?:_\{[A-Za-z0-9]+\})?)`;
const PARAMS = L`\\left\(([^()]*)\\right\)`;
const BMATRIX = L`\\begin\{bmatrix\}(.*)\\end\{bmatrix\}`;

/** Splits bmatrix contents into rows of entries: & and \\ at the top level. */
export function bmatrixEntries(inner: string): string[][] {
  const out: string[][] = [[]];
  let depth = 0;
  let start = 0;
  const push = (end: number) =>
    out[out.length - 1].push(inner.slice(start, end).trim());
  for (let i = 0; i < inner.length; i++) {
    if (inner.startsWith("\\left", i)) depth++;
    else if (inner.startsWith("\\right", i)) depth--;
    else if (inner[i] === "{") depth++;
    else if (inner[i] === "}") depth--;
    else if (depth === 0 && inner[i] === "&") {
      push(i);
      start = i + 1;
    } else if (depth === 0 && inner.startsWith("\\\\", i)) {
      push(i);
      out.push([]);
      start = i + 2;
      i++;
    }
  }
  push(inner.length);
  return out;
}

const paramList = (s: string) =>
  s
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

export function linearDefinitions(
  latexList: readonly string[]
): LinearDefinitions {
  const matrices = new Map<string, MatrixDefinition>();
  const scalars = new Map<string, { vars: string[]; body: string }>();
  const maps = new Map<string, { vars: string[]; parts: string[] }>();
  for (const raw of latexList) {
    const latex = raw.trim();
    let m = new RegExp(`^${NAME}(?:${PARAMS})?=${BMATRIX}$`).exec(latex);
    if (m) {
      const entries = bmatrixEntries(m[3]);
      if (
        entries.every((r) => r.length === entries[0].length && r.every(Boolean))
      )
        matrices.set(m[1], { params: m[2] ? paramList(m[2]) : [], entries });
      continue;
    }
    m = new RegExp(
      L`^\\overrightarrow\{${NAME}\}${PARAMS}=\\left\\langle(.*)\\right\\rangle$`
    ).exec(latex);
    if (m) {
      maps.set(m[1], {
        vars: paramList(m[2]),
        parts: splitTop(m[3]).map((s) => s.trim()),
      });
      continue;
    }
    m = new RegExp(`^${NAME}${PARAMS}=(.+)$`).exec(latex);
    if (m && !scalars.has(m[1]))
      scalars.set(m[1], { vars: paramList(m[2]), body: m[3] });
  }
  return { matrices, scalars, maps };
}

const OPERATORS = [
  "eigenvalues",
  "rank",
  "rref",
  "tr",
  "adj",
  "QR",
  "Hessian",
  "Jacobian",
  "det",
];
const OPERATOR = new RegExp(
  L`\\det|\\operatorname\{(?:${OPERATORS.join("|")})\}|\\begin\{bmatrix\}`
);

/** Whether a row asks for linear algebra: an operator, or a defined matrix. */
export function isLinearAlgebraRow(
  latex: string,
  defs: LinearDefinitions
): boolean {
  const s = latex.trim();
  if (
    !s ||
    /^[A-Za-z](?:_\{[A-Za-z0-9]+\})?(?:\\left\([^()]*\\right\))?=/.test(s)
  )
    return false;
  // f⃗ = [y!  Γ(xy)]: a vector written with brackets, which the vector rows
  // read as ⟨y!, Γ(xy)⟩. Claimed here it was "cannot read \overrightar…"
  // (Rafael, 2026-12-08).
  const vector =
    /^\\overrightarrow\{[^{}]+\}(?:\\left\([^()]*\\right\))?=\\begin\{bmatrix\}(.*)\\end\{bmatrix\}$/.exec(
      s
    );
  if (vector && !vector[1].includes("\\begin{bmatrix}")) return false;
  if (OPERATOR.test(s)) return true;
  // Names are single letters, so AB, uv and At name them side by side;
  // only the letters of commands (\det, \operatorname{tr}) are not names.
  const bare = s
    .replace(/\\operatorname\{[^{}]*\}/g, " ")
    .replace(/\\[A-Za-z]+/g, " ");
  for (const name of defs.matrices.keys())
    if (
      new RegExp(
        L`${name.replace(/[{}]/g, "\\$&")}${name.includes("_") ? "" : "(?!_)"}`
      ).test(bare)
    )
      return true;
  return false;
}

const twoByTwo = (defs: LinearDefinitions, name: string) => {
  const m = defs.matrices.get(name);
  return (
    m?.entries.length === 2 && m.entries[0].length === 2 && !m.params.length
  );
};

/**
 * Whether this layer answers the row, given what matrix.ts read in it. The
 * plane-moving matrices keep their own rows (A⃗v, A(x, y), AB of 2×2s, J(A),
 * H(f)); anything else about matrices is worked out here.
 */
export function claimsLinearAlgebra(
  latex: string,
  matrix: MatrixRead | undefined,
  defs: LinearDefinitions
): boolean {
  if (!isLinearAlgebraRow(latex, defs)) return false;
  if (!matrix) return true;
  if (matrix.kind === "product")
    return !(twoByTwo(defs, matrix.A) && twoByTwo(defs, matrix.B));
  if (matrix.kind === "timesVector" || matrix.kind === "timesPoint")
    return !twoByTwo(defs, matrix.A);
  return false;
}

// ---- values -------------------------------------------------------------------------

type Value =
  | { kind: "scalar"; v: Node }
  /** A matrix, times a scalar not yet multiplied in (kept for e^{At}). */
  | { kind: "matrix"; m: Matrix; factor?: Node }
  /** I, times a scalar: its size is whatever it meets. */
  | { kind: "identity"; factor?: Node }
  | { kind: "list"; items: Node[] };

const scalar = (v: Node): Value => ({ kind: "scalar", v });
const matrix = (m: Matrix): Value =>
  rows(m) === 1 && cols(m) === 1 ? scalar(m[0][0]) : { kind: "matrix", m };

class Unread extends LinearAlgebraError {}

function entriesOf(v: Value, size?: number): Matrix {
  if (v.kind === "matrix") return v.factor ? scale(v.m, v.factor) : v.m;
  if (v.kind === "identity") {
    if (size === undefined) throw new Unread("I without a size");
    return v.factor ? scale(identity(size), v.factor) : identity(size);
  }
  throw new LinearAlgebraError("a matrix was expected here");
}

function sum(a: Value, b: Value, sign: 1 | -1): Value {
  if (a.kind === "scalar" && b.kind === "scalar")
    return scalar(tidy(sign > 0 ? add(a.v, b.v) : add(a.v, negative(b.v))));
  if (a.kind === "list" || b.kind === "list")
    throw new LinearAlgebraError("cannot add a list");
  if (a.kind === "scalar" || b.kind === "scalar")
    throw new LinearAlgebraError("cannot add a number to a matrix");
  const size =
    a.kind === "matrix"
      ? rows(a.m)
      : b.kind === "matrix"
        ? rows(b.m)
        : undefined;
  return matrix(plus(entriesOf(a, size), entriesOf(b, size), sign));
}

function product(a: Value, b: Value): Value {
  if (a.kind === "list" || b.kind === "list")
    throw new LinearAlgebraError("cannot multiply a list");
  if (a.kind === "scalar" && b.kind === "scalar")
    return scalar(tidy(multiply(a.v, b.v)));
  if (a.kind === "identity" || b.kind === "identity") {
    const I = (a.kind === "identity" ? a : b) as {
      kind: "identity";
      factor?: Node;
    };
    const other = a.kind === "identity" ? b : a;
    if (other.kind === "scalar" || other.kind === "identity") {
      const k = other.kind === "scalar" ? other.v : (other.factor ?? number(1));
      const f = I.factor ? tidy(multiply(I.factor, k)) : k;
      return { kind: "identity", factor: f };
    }
    return I.factor ? product(scalar(I.factor), other) : other;
  }
  if (a.kind === "scalar" || b.kind === "scalar") {
    const [s, m] = a.kind === "scalar" ? [a.v, b] : [(b as { v: Node }).v, a];
    if (m.kind !== "matrix")
      throw new LinearAlgebraError("a matrix was expected");
    // A letter stays outside, so e^{At} sees A and t apart.
    const numeric = identifiersIn(s).length === 0;
    if (numeric) return matrix(scale(entriesOf(m), s));
    return {
      kind: "matrix",
      m: m.m,
      factor: m.factor ? tidy(multiply(m.factor, s)) : s,
    };
  }
  return matrix(times(entriesOf(a), entriesOf(b)));
}

// ---- reading ------------------------------------------------------------------------

const GREEK =
  /^\\(alpha|beta|gamma|delta|epsilon|theta|lambda|mu|nu|phi|psi|omega|rho|sigma|tau)(?![a-zA-Z])/;

class Reader {
  i = 0;
  constructor(
    readonly s: string,
    readonly defs: LinearDefinitions,
    readonly cfg: Config
  ) {}

  done() {
    return this.i >= this.s.length;
  }

  skip() {
    for (;;) {
      const m = /^(?:\s+|\\[,;: ]|\\ )/.exec(this.s.slice(this.i));
      if (!m) return;
      this.i += m[0].length;
    }
  }

  peek(t: string) {
    this.skip();
    return this.s.startsWith(t, this.i);
  }

  eat(t: string) {
    if (!this.peek(t)) return false;
    this.i += t.length;
    return true;
  }

  /** The contents of a {…} group. */
  brace(): string {
    this.skip();
    if (this.s[this.i] !== "{") {
      // ^2, a single character.
      const c = this.s[this.i++];
      if (c === undefined) throw new Unread("a group was expected");
      return c;
    }
    let depth = 0;
    const start = this.i + 1;
    for (; this.i < this.s.length; this.i++) {
      if (this.s[this.i] === "{") depth++;
      else if (this.s[this.i] === "}" && --depth === 0)
        return this.s.slice(start, this.i++);
    }
    throw new Unread("an unclosed group");
  }

  /** The contents of \left( … \right). */
  parens(): string {
    this.skip();
    if (!this.s.startsWith("\\left(", this.i))
      throw new Unread("( was expected");
    const end = groupEnd(this.s, this.i);
    const inner = this.s.slice(
      this.i + "\\left(".length,
      end - "\\right)".length
    );
    this.i = end;
    return inner;
  }

  sub(latex: string): Value {
    return read(latex, this.defs, this.cfg);
  }

  expression(): Value {
    let left = this.term();
    for (;;) {
      if (this.eat("+")) left = sum(left, this.term(), 1);
      else if (this.eat("-")) left = sum(left, this.term(), -1);
      else return left;
    }
  }

  term(): Value {
    let left = this.factor();
    for (;;) {
      this.skip();
      if (
        this.done() ||
        this.peek("+") ||
        this.peek("-") ||
        this.peek("\\right")
      )
        return left;
      this.eat("\\cdot") || this.eat("\\times");
      left = product(left, this.factor());
    }
  }

  factor(): Value {
    if (this.eat("-")) {
      const v = this.factor();
      return product(scalar(number(-1)), v);
    }
    const base = this.primary();
    if (!this.eat("^")) return base;
    return raise(base, this.brace(), this);
  }

  primary(): Value {
    this.skip();
    const rest = this.s.slice(this.i);
    let m: RegExpExecArray | null;
    if ((m = /^\d+(?:\.\d+)?/.exec(rest))) {
      this.i += m[0].length;
      return scalar(number(Number(m[0])));
    }
    if (rest.startsWith("\\left(")) return this.sub(this.parens());
    if (this.eat("\\frac")) {
      const top = this.sub(this.brace());
      const bottom = this.sub(this.brace());
      return quotient(top, bottom);
    }
    if (this.eat("\\sqrt")) {
      const v = this.sub(this.brace());
      if (v.kind === "scalar") return scalar(tidy(call("sqrt", v.v)));
      return matrix(matrixFunction(entriesOf(v), { kind: "sqrt" }));
    }
    if ((m = new RegExp(`^${BMATRIX.replace("(.*)", "(.*?)")}`).exec(rest))) {
      this.i += m[0].length;
      return matrix(this.entries(bmatrixEntries(m[1])));
    }
    if (this.eat("\\det") || this.eat("\\operatorname{det}"))
      return scalar(determinant(entriesOf(this.sub(this.parens()))));
    if ((m = /^\\operatorname\{([A-Za-z]+)\}/.exec(rest))) {
      this.i += m[0].length;
      return this.operator(m[1]);
    }
    if (rest.startsWith("e^")) {
      this.i += 2;
      const exponent = this.sub(this.brace());
      if (exponent.kind === "scalar")
        return scalar(tidy(call("exp", exponent.v)));
      if (exponent.kind !== "matrix")
        throw new LinearAlgebraError("e to a list");
      return matrix(
        matrixFunction(exponent.m, {
          kind: "exp",
          scale: exponent.factor ?? number(1),
        })
      );
    }
    if ((m = GREEK.exec(rest))) {
      this.i += m[0].length;
      return scalar(id(m[1]));
    }
    if ((m = new RegExp(`^${NAME}`).exec(rest))) {
      this.i += m[0].length;
      const [, name] = m;
      const def = this.defs.matrices.get(name);
      if (def) {
        if (!def.params.length) return matrix(this.entries(def.entries));
        const args = splitTop(this.parens()).map((a) => this.scalarOf(a));
        if (args.length !== def.params.length)
          throw new LinearAlgebraError(
            `${name} takes ${def.params.length} arguments`
          );
        return matrix(
          this.entries(def.entries).map((r) =>
            r.map((e) =>
              tidy(
                def.params.reduce(
                  (acc, p, k) => replaceIdentifier(acc, symbolOf(p), args[k]),
                  e
                )
              )
            )
          )
        );
      }
      if (name === "I") return { kind: "identity" };
      return scalar(id(name.replace(/_\{(.*)\}/, "_$1")));
    }
    throw new Unread(`cannot read “${rest.slice(0, 12)}”`);
  }

  operator(name: string): Value {
    if (name === "Hessian" || name === "Jacobian") {
      const arg = this.parens().trim();
      const target = /^(?:\\overrightarrow\{)?([A-Za-z])\}?$/.exec(arg)?.[1];
      if (name === "Hessian") {
        const f = target && this.defs.scalars.get(target);
        if (!f)
          throw new LinearAlgebraError(
            `no function ${arg} to take the Hessian of`
          );
        return matrix(hessian(this.node(f.body), f.vars.map(symbolOf)));
      }
      const T = target && this.defs.maps.get(target);
      if (!T)
        throw new LinearAlgebraError(`no map ${arg} to take the Jacobian of`);
      return matrix(
        jacobian(
          T.parts.map((p) => this.node(p)),
          T.vars.map(symbolOf)
        )
      );
    }
    const v = this.sub(this.parens());
    const m = entriesOf(v);
    switch (name) {
      case "det":
        return scalar(determinant(m));
      case "tr":
        return scalar(trace(m));
      case "rank":
        return scalar(number(rank(m)));
      case "rref":
        return matrix(rref(m));
      case "adj":
        return matrix(adjugate(m));
      case "QR":
        return matrix(orthonormalColumns(m));
      case "eigenvalues":
        return { kind: "list", items: eigenvalues(m).map((e) => e.node) };
      default:
        throw new Unread(`no operator ${name}`);
    }
  }

  /** A matrix entry or an argument, as a node. */
  node(latex: string): Node {
    let t = parseLatex(withFunctionNames(this.cfg), latex);
    for (const v of ["x", "y", "z", "t", "r"]) t = implicitProducts(t, v);
    return t;
  }

  scalarOf(latex: string): Node {
    const v = this.sub(latex);
    if (v.kind !== "scalar")
      throw new LinearAlgebraError("a number was expected");
    return v.v;
  }

  entries(e: string[][]): Matrix {
    return e.map((r) => r.map((x) => tidy(this.node(x))));
  }
}

/** The symbol a parameter's LaTeX parses to: θ is theta, a_{1} is a_1. */
function symbolOf(param: string): string {
  const greek = GREEK.exec(param);
  if (greek) return greek[1];
  return param.replace(/_\{(.*)\}/, "_$1");
}

function quotient(top: Value, bottom: Value): Value {
  if (bottom.kind !== "scalar")
    throw new LinearAlgebraError("cannot divide by a matrix");
  if (top.kind === "scalar") return scalar(tidy(divide(top.v, bottom.v)));
  if (top.kind === "list") throw new LinearAlgebraError("cannot divide a list");
  return matrix(
    entriesOf(top).map((r) => r.map((e) => tidy(divide(e, bottom.v))))
  );
}

function raise(base: Value, exponent: string, reader: Reader): Value {
  const e = exponent.trim();
  if (base.kind === "scalar") {
    const p = reader.sub(e);
    if (p.kind !== "scalar")
      throw new LinearAlgebraError("a number to a matrix power");
    return scalar(tidy(binopPower(base.v, p.v)));
  }
  if (base.kind !== "matrix")
    throw new LinearAlgebraError("cannot raise this to a power");
  const m = entriesOf(base);
  if (e === "T") return matrix(transpose(m));
  if (e === "-1") return matrix(inverse(m));
  if (/^-?\d+$/.test(e)) return matrix(integerPower(m, Number(e)));
  const p = reader.sub(e);
  if (p.kind !== "scalar")
    throw new LinearAlgebraError("a matrix to a matrix power");
  return matrix(matrixFunction(m, { kind: "power", n: p.v }));
}

const binopPower = power;

function read(latex: string, defs: LinearDefinitions, cfg: Config): Value {
  const reader = new Reader(latex, defs, cfg);
  const value = reader.expression();
  reader.skip();
  if (!reader.done())
    throw new Unread(
      `cannot read past “${latex.slice(reader.i, reader.i + 12)}”`
    );
  return value;
}

// ---- answers -------------------------------------------------------------------------

export function matrixLatex(m: Matrix, cfg: Config): string {
  return L`\begin{bmatrix}${m.map((r) => r.map((e) => toLatex(cfg, e)).join("&")).join(L`\\`)}\end{bmatrix}`;
}

const free = (nodes: Node[]) =>
  nodes.some((n) =>
    [...identifiersIn(n)].some((s) => !["pi", "e"].includes(s))
  );

export interface LinearResult {
  label: CalculusLabel | "Not yet";
  latex?: string;
  note?: string;
  /** What Desmos is handed in the row's place: the number, when it is one. */
  plot?: string;
}

/** A linear-algebra row worked out: its answer, or why there is none. */
export function workOutLinearAlgebra(
  latex: string,
  defs: LinearDefinitions,
  cfg: Config
): LinearResult {
  try {
    const value = read(latex.trim(), defs, cfg);
    switch (value.kind) {
      case "scalar": {
        const shown = toLatex(cfg, value.v);
        return free([value.v])
          ? { label: "Symbolic", latex: shown }
          : { label: "Exact", latex: shown, plot: shown };
      }
      case "matrix": {
        const m = entriesOf(value);
        return {
          label: free(m.flat()) ? "Symbolic" : "Exact",
          latex: matrixLatex(m, cfg),
        };
      }
      case "list":
        return {
          label: free(value.items) ? "Symbolic" : "Exact",
          latex: L`\left[${value.items.map((n) => toLatex(cfg, n)).join(",")}\right]`,
        };
      case "identity":
        return { label: "Exact", latex: "I" };
    }
  } catch (error) {
    if (error instanceof LinearAlgebraError)
      return { label: "Not yet", note: error.message };
    return { label: "Not yet", note: String(error) };
  }
}
