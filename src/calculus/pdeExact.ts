/**
 * Exact solutions of a PDE row and the data rows under it.
 *
 * The numerical solvers in ode-fields draw every PDE they can read; this
 * looks for the formula behind the picture. Several methods are tried, each
 * one a textbook method stated generally, and every answer is checked before
 * it is shown: the equation's residual at points off the data line, and the
 * data on it. Of the answers that pass, the shortest is kept.
 *
 * - **Krylov.** For a linear equation u_t = L u + f, or u_tt + γu_t = L u + f,
 *   with L a linear operator in x: apply L to the data until the functions
 *   repeat themselves. When they span a finite space, L is a matrix on it and
 *   the PDE is a linear ODE system with constant coefficients, solved exactly
 *   through the factored characteristic polynomial. Heat, wave, telegraph,
 *   Klein–Gordon, advection–diffusion, reaction terms, sources, polynomial and
 *   exponential data, Euler operators like x²u_xx, a time factor u_t = φ(t)Lu,
 *   and Laplace's equation with Cauchy data on y = 0 are all this one method.
 * - **Characteristics.** a u_t + b u_x = F(x, t, u) with a separable speed:
 *   the foot of the characteristic by inverting ∫dx/p = ∫q dt, then u along
 *   it, linear in u or Bernoulli.
 * - **d'Alembert** for u_tt = c²u_xx with any data that can be integrated.
 * - **The heat kernel** on e^{quadratic} data, with drift and reaction.
 * - **Liouville's change of variable** X = ∫dx/√a for u_t or u_tt =
 *   a(x)u_xx + b(x)u_x + …, when it leaves constant coefficients in X.
 * - **Nonlinear:** u_t + c(u)u_x = 0 with linear data (c quadratic in u),
 *   Hamilton–Jacobi u_t + H(u_x) = 0 with quadratic data, viscous Burgers by
 *   the Cole–Hopf transform, and Goursat's u_xt = F with data on two lines.
 * - **Characteristics inverted** for u_t + F(u)k(x)u_x = 0 and
 *   u_t + A(x)u_x² = 0: in the coordinate that makes the speed depend on u
 *   alone, the foot of X = ξ + tΦ(ξ) through Lambert's W or Cardano.
 * - **Polar separation** for Laplace, Poisson and Helmholtz on a disk or an
 *   annulus with data on its circles, u(R cos θ, R sin θ) = h(θ).
 */
import type { Config } from "../../text-mode-core";
import { parseLatex } from "../../text-mode-core";
import * as Q from "./rational";
import { factorise } from "./partialFractions";
import { integrate, linearIn } from "./integrate";
import { specialAntiderivative } from "./specialIntegrals";
import { besselJ } from "../symbolic/special";
import {
  add,
  collectLikeTerms,
  constantValue,
  dependsOn,
  differentiate,
  divide,
  evaluate,
  expand,
  fold,
  id,
  identifiersIn,
  mapChildNodes,
  multiply,
  negative,
  nodeCount,
  normsToAbs,
  number,
  power,
  rationalNode,
  rebuildSum,
  replaceIdentifier,
  subtract,
  toLatex,
  topLevelTerms,
  visit,
  call,
  cancelPowers,
  type Node,
} from "../symbolic";

const L = String.raw;

export class PDEError extends Error {}

export interface PDEAnswer {
  /** u in the row's own space and time letters. */
  value: Node;
  /** As a graph row, u_{exact}(x, t) = …, a name that leaves u alone. */
  latex: string;
  method: string;
}

/** The PDE row and its data rows as typed, and the numbers the graph names. */
export interface PDERows {
  equation: string;
  data: readonly string[];
  values?: Readonly<Record<string, number>>;
}

/**
 * The equation as E = 0 in canonical names: U for u, and U followed by its
 * derivative letters, x for space and T for time (Ux, UT, Uxx, UxT, UTT).
 */
interface Problem {
  cfg: Config;
  u: string;
  x: string;
  t: string;
  E: Node;
  /** The derivative names in E, U itself not among them. */
  keys: string[];
  g?: Node;
  h?: Node;
  t0: number;
  edge?: { x0: number; k: Node };
  /** Steady data on circles: u(R cos θ, R sin θ) = h(θ). */
  circles?: Circle[];
}

interface Circle {
  R: number;
  /** The row's angle letter, and h in it. */
  theta: string;
  h: Node;
}

/** A row's (A, B) as (R cos θ, R sin θ): R and θ's letter, or undefined. */
function circleOf(A: Node, B: Node): { R: number; theta: string } | undefined {
  const letters = lettersOf(A);
  if (letters.length !== 1 || lettersOf(B).join() !== letters[0])
    return undefined;
  const [theta] = letters;
  const R = at(A, { [theta]: 0 });
  if (!(R > 0)) return undefined;
  const fits = [0.3, 1.1, 2.5, 4.2].every(
    (v) =>
      Math.abs(at(A, { [theta]: v }) - R * Math.cos(v)) < 1e-12 * (1 + R) &&
      Math.abs(at(B, { [theta]: v }) - R * Math.sin(v)) < 1e-12 * (1 + R)
  );
  return fits ? { R, theta } : undefined;
}

const orderIn = (key: string, letter: "x" | "T") =>
  [...key.slice(1)].filter((c) => c === letter).length;

// ---- reading ---------------------------------------------------------------

function sidesOf(latex: string): [string, string] {
  let depth = 0;
  for (let i = 0; i < latex.length; i++) {
    const ch = latex[i];
    if (ch === "{" || ch === "(") depth++;
    else if (ch === "}" || ch === ")") depth--;
    else if (ch === "=" && depth === 0)
      return [latex.slice(0, i), latex.slice(i + 1)];
  }
  throw new PDEError("the row needs an = sign");
}

function calleesOf(node: Node): Set<string> {
  const out = new Set<string>();
  visit(node, (child) => {
    if (child.type === "FunctionCall") out.add(child.callee.symbol);
  });
  return out;
}

/** The letters of an expression, function names and e, π left out. */
function lettersOf(node: Node): string[] {
  const callees = calleesOf(node);
  return identifiersIn(node).filter(
    (s) => !callees.has(s) && s !== "e" && s !== "pi"
  );
}

const SUBSCRIPT = /^([a-zA-Z])_\{?([a-z]+)\}?$/;
const DATA = /^([a-zA-Z])(?:_\{?([a-z])\}?)?\\left\((.+?),(.+)\\right\)=(.+)$/;
const NUMBER = /^-?\d+(?:\.\d+)?$/;

function readProblem(cfg: Config, rows: PDERows): Problem {
  const values = rows.values ?? {};
  const parse = (latex: string): Node => {
    const raw = parseLatex(cfg, latex);
    return raw;
  };
  const named = (node: Node): Node => {
    let out = node;
    for (const name of lettersOf(node))
      if (values[name] !== undefined && name !== "x" && name !== "t")
        out = replaceIdentifier(out, name, number(values[name]));
    return out;
  };
  const [left, right] = sidesOf(rows.equation);
  let E: Node = subtract(parse(left), parse(right));
  const names = lettersOf(E);
  const subs = names
    .map((n) => SUBSCRIPT.exec(n))
    .filter((m): m is RegExpExecArray => m !== null);
  if (!subs.length) throw new PDEError("no partial derivative such as u_t");
  const [[, u]] = subs;
  if (subs.some((m) => m[1] !== u)) throw new PDEError("one unknown at a time");
  const letters = subs.flatMap((m) => [...m[2]]);
  const t = letters.includes("t") ? "t" : "y";
  const x = "x";
  if (letters.some((c) => c !== x && c !== t))
    throw new PDEError("derivatives in x and one more letter only");
  for (const name of names) {
    const m = SUBSCRIPT.exec(name);
    if (m && m[1] === u) {
      const key =
        "U" +
        "x".repeat([...m[2]].filter((c) => c === x).length) +
        "T".repeat([...m[2]].filter((c) => c === t).length);
      E = replaceIdentifier(E, name, id(key));
    } else if (name === u) E = replaceIdentifier(E, name, id("U"));
  }
  E = fold(named(E));
  const unknown = lettersOf(E).filter(
    (s) => s !== x && s !== t && !/^U[xT]*$/.test(s)
  );
  if (unknown.length)
    throw new PDEError(`${unknown[0]} has no value on the graph`);
  const keys = lettersOf(E).filter((s) => /^U[xT]+$/.test(s));
  const p: Problem = { cfg, u, x, t, E, keys, t0: 0 };
  for (const row of rows.data) {
    const m = DATA.exec(row.trim());
    if (!m || m[1] !== u) continue;
    const [, , d, a, b, rhs] = m;
    const value = fold(named(parse(rhs)));
    if (a === x && NUMBER.test(b)) {
      p.t0 = Number(b);
      if (!d) p.g = value;
      else if (d === t) p.h = value;
    } else if (NUMBER.test(a) && b === t && !d)
      p.edge = { x0: Number(a), k: value };
    else if (!d) {
      let circle: { R: number; theta: string } | undefined;
      try {
        circle = circleOf(fold(named(parse(a))), fold(named(parse(b))));
      } catch {
        circle = undefined;
      }
      if (circle) (p.circles ??= []).push({ ...circle, h: value });
    }
  }
  return p;
}

// ---- small tools -----------------------------------------------------------

const at = (node: Node, bind: Record<string, number>) => evaluate(node, bind);

function rationalOf(v: number, limit = 2000): Q.Rational | undefined {
  if (!Number.isFinite(v)) return undefined;
  for (let d = 1; d <= limit; d++) {
    const n = Math.round(v * d);
    if (Math.abs(n / d - v) <= 1e-9 * Math.max(1, Math.abs(v)))
      return Q.rational(BigInt(n), BigInt(d));
  }
  return undefined;
}

const qNum = (r: Q.Rational) => Q.toNumber(r);

/** √r for a rational r ≥ 0, as k√m / d with m square-free. */
function surdLatex(r: Q.Rational): string {
  const top = r.n * r.d;
  let k = 1n;
  let m = top;
  for (let f = 2n; f * f <= m; f++)
    while (m % (f * f) === 0n) {
      m /= f * f;
      k *= f;
    }
  let { d } = r;
  const g = gcd(k, d);
  k /= g;
  d /= g;
  const root =
    m === 1n ? String(k) : `${k === 1n ? "" : String(k)}\\sqrt{${m}}`;
  return d === 1n ? root : `\\frac{${root}}{${d}}`;
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x;
}

/** A number as LaTeX: rational, or rational times one of the given surds. */
function niceLatex(
  v: number,
  surds: readonly { latex: string; value: number }[]
): string | undefined {
  const r = rationalOf(v);
  if (r) return Q.toLatex(r);
  for (const s of surds) {
    const k = rationalOf(v / s.value);
    if (k) return `${Q.toLatex(k)}\\cdot ${s.latex}`;
    const j = rationalOf(v * s.value);
    if (j) return `\\frac{${Q.toLatex(j)}}{${s.latex}}`;
  }
  return undefined;
}

/**
 * A formula written with s for τ and X for x. Desmos reads `s\left(…\right)`
 * as a call of a function s, so a product sign goes between them first.
 */
function template(cfg: Config, latex: string): Node {
  // Not the s that ends a command such as \cos.
  return parseLatex(
    cfg,
    latex.replace(/(^|[^a-zA-Z\\])([sX])\\left\(/g, "$1$2\\cdot\\left(")
  );
}

/** |a| as a where a is positive along the line, as in ln|1 + eˣ|. */
/**
 * The branch through a point: |u| as ±u and √(u²ᵏ) as (±u)ᵏ, each sign the
 * one u has there. Along a solution through the point nothing under the bars
 * changes sign, so this is that solution's formula, not an approximation.
 */
function signedAt(node: Node, point: Record<string, number>): Node {
  const inner = mapChildNodes(node, (child) => signedAt(child, point));
  const sign = (u: Node) => Math.sign(at(u, point));
  if (inner.type === "FunctionCall" && inner.args.length === 1) {
    const [u] = inner.args;
    if (inner.callee.symbol === "abs") {
      if (sign(u) > 0) return u;
      if (sign(u) < 0) return negative(u);
    }
    if (
      inner.callee.symbol === "sqrt" &&
      u.type === "BinaryOperator" &&
      u.name === "Exponent"
    ) {
      const n = constantValue(u.right);
      const s = sign(u.left);
      if (n !== undefined && n > 0 && n % 2 === 0 && s !== 0) {
        const half = power(u.left, number(n / 2));
        return s > 0 || (n / 2) % 2 === 0 ? half : negative(half);
      }
    }
  }
  return inner;
}

function dropAbs(
  node: Node,
  x: string,
  near: readonly number[] = [-3, -1.2, -0.3, 0, 0.4, 1.1, 2.5, 4]
): Node {
  const inner = mapChildNodes(node, (child) => dropAbs(child, x, near));
  if (
    inner.type === "FunctionCall" &&
    inner.callee.symbol === "abs" &&
    near.every((v) => at(inner.args[0], { [x]: v }) > 0)
  )
    return inner.args[0];
  return inner;
}

function logOf(term: Node): { k: number; of: Node } | undefined {
  if (
    term.type === "FunctionCall" &&
    term.callee.symbol === "ln" &&
    term.args.length === 1
  )
    return { k: 1, of: term.args[0] };
  if (term.type === "Negative") {
    const l = logOf(term.arg);
    return l && { k: -l.k, of: l.of };
  }
  if (term.type === "BinaryOperator") {
    if (term.name === "Multiply") {
      const c = constantValue(term.left);
      const l = c === undefined ? undefined : logOf(term.right);
      if (c !== undefined && l) return { k: c * l.k, of: l.of };
      const c2 = constantValue(term.right);
      const l2 = c2 === undefined ? undefined : logOf(term.left);
      if (c2 !== undefined && l2) return { k: c2 * l2.k, of: l2.of };
    }
    if (term.name === "Divide") {
      const c = constantValue(term.right);
      const l = c === undefined ? undefined : logOf(term.left);
      if (c !== undefined && c !== 0 && l) return { k: l.k / c, of: l.of };
    }
  }
  return undefined;
}

/** e^{k ln B + rest} as B^k e^{rest}: what solving along a line leaves. */
function expLogs(node: Node): Node {
  const inner = mapChildNodes(node, expLogs);
  if (
    inner.type !== "BinaryOperator" ||
    inner.name !== "Exponent" ||
    inner.left.type !== "Identifier" ||
    inner.left.symbol !== "e"
  )
    return inner;
  let exponent = inner.right;
  if (calleesOf(exponent).has("ln"))
    try {
      exponent = fold(expand(exponent).node);
    } catch {
      // Left as it was.
    }
  const kept: { value: Node; negated: boolean }[] = [];
  let factor: Node | undefined;
  for (const { term, negated } of topLevelTerms(exponent)) {
    const log = logOf(term);
    if (!log) {
      kept.push({ value: term, negated });
      continue;
    }
    const k = negated ? -log.k : log.k;
    const piece = k === 1 ? log.of : power(log.of, number(k));
    factor = factor ? multiply(factor, piece) : piece;
  }
  if (!factor) return inner;
  return kept.length
    ? multiply(factor, power(id("e"), rebuildSum(kept)))
    : factor;
}

const PROBES = [0.37, 0.71, 1.23];

/** The shortest of a few rewrites that is still the same function. */
/** (ab)ⁿ as aⁿbⁿ for a whole n, so (4x)²/16 can cancel to x². */
function spreadPowers(node: Node): Node {
  const inner = mapChildNodes(node, spreadPowers);
  if (
    inner.type !== "BinaryOperator" ||
    inner.name !== "Exponent" ||
    !Number.isInteger(constantValue(inner.right))
  )
    return inner;
  const base =
    inner.left.type === "Seq" && inner.left.args.length === 1
      ? inner.left.args[0]
      : inner.left;
  if (base.type !== "BinaryOperator") return inner;
  if (base.name !== "Multiply" && base.name !== "Divide") return inner;
  const make = base.name === "Multiply" ? multiply : divide;
  return make(
    spreadPowers(power(base.left, inner.right)),
    spreadPowers(power(base.right, inner.right))
  );
}

function tidy(node: Node): Node {
  const first = fold(expLogs(fold(node)));
  const candidates = [first];
  const tryAdd = (make: () => Node) => {
    try {
      candidates.push(make());
    } catch {
      // A rewrite that fails is just not a candidate.
    }
  };
  tryAdd(() => fold(collectLikeTerms(first)));
  tryAdd(() => fold(cancelPowers(first)));
  if (nodeCount(first) < 400) {
    tryAdd(() => fold(collectLikeTerms(fold(expand(first).node))));
    tryAdd(() =>
      fold(collectLikeTerms(fold(expand(fold(spreadPowers(first))).node)))
    );
  }
  const letters = lettersOf(first);
  const bind = (v: number) =>
    Object.fromEntries(letters.map((s, i) => [s, v + 0.17 * i]));
  const same = (c: Node) =>
    PROBES.every((v) => {
      const a = at(first, bind(v));
      const b = at(c, bind(v));
      return (
        (!Number.isFinite(a) && !Number.isFinite(b)) ||
        Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a))
      );
    });
  let best = first;
  for (const c of candidates)
    if (nodeCount(c) < nodeCount(best) && same(c)) best = c;
  return best;
}

/** Solves node(x) = rhs for x by peeling one operation at a time. */
function solveFor(node: Node, x: string, rhs: Node): Node | undefined {
  if (node.type === "Identifier" && node.symbol === x) return rhs;
  if (!dependsOn(node, x)) return undefined;
  if (node.type === "Negative") return solveFor(node.arg, x, negative(rhs));
  if (node.type === "FunctionCall" && node.args.length === 1) {
    const [arg] = node.args;
    const inverse: Record<string, (r: Node) => Node> = {
      ln: (r) => power(id("e"), r),
      exp: (r) => call("ln", r),
      arctan: (r) => call("tan", r),
      tan: (r) => call("arctan", r),
      // The principal branch; callers check the result against the start.
      sin: (r) => call("arcsin", r),
      arcsin: (r) => call("sin", r),
      cos: (r) => call("arccos", r),
      arccos: (r) => call("cos", r),
      sinh: (r) => call("arcsinh", r),
      arcsinh: (r) => call("sinh", r),
      tanh: (r) => call("arctanh", r),
      arctanh: (r) => call("tanh", r),
      sqrt: (r) => power(r, number(2)),
      abs: (r) => r,
    };
    const inv = inverse[node.callee.symbol];
    return inv ? solveFor(arg, x, inv(rhs)) : undefined;
  }
  if (node.type !== "BinaryOperator") return undefined;
  const { left, right } = node;
  const inLeft = dependsOn(left, x);
  if (inLeft && dependsOn(right, x)) {
    // (ax + b)/(cx + d) = w, a Möbius map: x = (b − dw)/(cw − a).
    const top = node.name === "Divide" ? linearIn(left, x) : undefined;
    const bottom = top && linearIn(right, x);
    if (top && bottom)
      return divide(
        subtract(top.b, multiply(bottom.b, rhs)),
        subtract(multiply(bottom.a, rhs), top.a)
      );
    // cx/√(αx² + β) = w with β > 0, the inverse of a tangent or sine
    // substitution: x has w's sign, so x = (w/c)√(β/(1 − αw²/c²)).
    if (
      node.name === "Divide" &&
      top &&
      constantValue(top.b) === 0 &&
      right.type === "FunctionCall" &&
      right.callee.symbol === "sqrt"
    ) {
      const [q] = right.args;
      const qAt = (v: number) => at(q, { [x]: v });
      const beta = qAt(0);
      const alpha = qAt(1) - beta;
      if (
        beta > 0 &&
        [2, -1.5, 0.5].every(
          (v) => Math.abs(qAt(v) - (alpha * v * v + beta)) < 1e-9
        )
      ) {
        const a = rationalOf(alpha);
        const b = rationalOf(beta);
        if (!a || !b) return undefined;
        const w = divide(rhs, top.a);
        // Over one root, so the integral of the result is a substitution.
        return divide(
          multiply(
            w,
            call("sqrt", rationalNode({ n: Number(b.n), d: Number(b.d) }))
          ),
          call(
            "sqrt",
            subtract(
              number(1),
              multiply(
                rationalNode({ n: Number(a.n), d: Number(a.d) }),
                power(w, number(2))
              )
            )
          )
        );
      }
    }
    return undefined;
  }
  switch (node.name) {
    case "Add":
      return inLeft
        ? solveFor(left, x, subtract(rhs, right))
        : solveFor(right, x, subtract(rhs, left));
    case "Subtract":
      return inLeft
        ? solveFor(left, x, add(rhs, right))
        : solveFor(right, x, subtract(left, rhs));
    case "Multiply":
      return inLeft
        ? solveFor(left, x, divide(rhs, right))
        : solveFor(right, x, divide(rhs, left));
    case "Divide":
      return inLeft
        ? solveFor(left, x, multiply(rhs, right))
        : solveFor(right, x, divide(left, rhs));
    case "Exponent":
      if (inLeft)
        return solveFor(left, x, power(rhs, divide(number(1), right)));
      if (left.type === "Identifier" && left.symbol === "e")
        return solveFor(right, x, call("ln", rhs));
      return solveFor(right, x, divide(call("ln", rhs), call("ln", left)));
    default:
      return undefined;
  }
}

const zeroed = (node: Node, names: readonly string[]) =>
  fold(names.reduce((n, s) => replaceIdentifier(n, s, number(0)), node));

const coefficient = (E: Node, key: string) => fold(differentiate(E, key));

const freeOf = (node: Node, names: readonly string[]) =>
  names.every((s) => !dependsOn(node, s));

const U_NAMES = (p: Problem) => ["U", ...p.keys];

/** Least squares by modified Gram–Schmidt, grown one column at a time. */
class Span {
  q: number[][] = [];
  r: number[][] = [];
  coords(v: readonly number[]): { c: number[]; residual: number } {
    const w = [...v];
    const proj: number[] = [];
    for (const qk of this.q) {
      const d = dot(qk, w);
      proj.push(d);
      for (let i = 0; i < w.length; i++) w[i] -= d * qk[i];
    }
    const n = this.q.length;
    const c = new Array<number>(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let s = proj[i];
      for (let j = i + 1; j < n; j++) s -= this.r[j][i] * c[j];
      c[i] = s / this.r[i][i];
    }
    const size = Math.sqrt(dot(v, v)) || 1;
    return { c, residual: Math.sqrt(dot(w, w)) / size };
  }
  /** Adds v; false when it is already (nearly) in the span. */
  add(v: readonly number[], tol = 1e-9): boolean {
    const w = [...v];
    const col: number[] = [];
    for (const qk of this.q) {
      const d = dot(qk, w);
      col.push(d);
      for (let i = 0; i < w.length; i++) w[i] -= d * qk[i];
    }
    const norm = Math.sqrt(dot(w, w));
    if (norm <= tol * (Math.sqrt(dot(v, v)) || 1)) return false;
    col.push(norm);
    this.q.push(w.map((a) => a / norm));
    this.r.push(col);
    return true;
  }
}

const dot = (a: readonly number[], b: readonly number[]) =>
  a.reduce((s, v, i) => s + v * b[i], 0);

// ---- linear equations: the Krylov method -----------------------------------

const XS = [
  0.15, 0.4, 0.62, 0.9, 1.13, 1.37, 1.7, 1.95, 2.3, 2.6, 2.95, 3.3, 3.7, 4.1,
];

interface Operator {
  /** L u = Σ coef · ∂ˣ^order u, each coef in x only. */
  terms: { order: number; coef: Node }[];
}

function applyOperator(op: Operator, f: Node, x: string): Node {
  const top = Math.max(...op.terms.map((t) => t.order));
  const derivatives = [f];
  for (let k = 1; k <= top; k++)
    derivatives.push(fold(differentiate(derivatives[k - 1], x)));
  let total: Node | undefined;
  for (const term of op.terms) {
    const piece = multiply(term.coef, derivatives[term.order]);
    total = total ? add(total, piece) : piece;
  }
  return tidy(total ?? number(0));
}

function samplesOf(f: Node, x: string): number[] | undefined {
  const v = XS.map((s) => at(f, { [x]: s }));
  return v.every(Number.isFinite) ? v : undefined;
}

/**
 * The time ODE w' = A w, w(0) = w0, solved exactly: the characteristic
 * polynomial of A factored over Q gives the time functions, and each output
 * component is fitted to them from exact numerical values of w(τ).
 */
function evolve(
  A: Q.Rational[][],
  w0: Q.Rational[],
  outputs: number
): TimePiece[] {
  const N = A.length;
  // Faddeev–LeVerrier over Q.
  const I = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? Q.ONE : Q.ZERO))
    );
  const mul = (X: Q.Rational[][], Y: Q.Rational[][]) =>
    X.map((row) =>
      Y[0].map((_, j) =>
        row.reduce((s, v, k) => Q.add(s, Q.multiply(v, Y[k][j])), Q.ZERO)
      )
    );
  const c: Q.Rational[] = new Array<Q.Rational>(N + 1).fill(Q.ZERO);
  c[N] = Q.ONE;
  let M = I(N).map((row) => row.map(() => Q.ZERO));
  for (let k = 1; k <= N; k++) {
    const AM = mul(A, M);
    M = AM.map((row, i) =>
      row.map((v, j) => (i === j ? Q.add(v, c[N - k + 1]) : v))
    );
    const AMk = mul(A, M);
    let trace = Q.ZERO;
    for (let i = 0; i < N; i++) trace = Q.add(trace, AMk[i][i]);
    c[N - k] = Q.negate(Q.divide(trace, Q.rational(BigInt(k))));
  }
  const factored = factorise(c);
  if (!factored || factored.field.key !== "Q")
    throw new PDEError("the time behaviour needs roots this cannot write");
  // Roots with their multiplicities; ±r paired as cosh and sinh.
  const roots = new Map<string, { r: Q.Rational; m: number }>();
  const quads: { b: Q.Rational; c: Q.Rational; m: number }[] = [];
  for (const f of factored.factors)
    if (f.kind === "linear") {
      const r = f.root as Q.Rational;
      const key = Q.toLatex(r);
      const old = roots.get(key);
      if (old) old.m += f.multiplicity;
      else roots.set(key, { r, m: f.multiplicity });
    } else {
      const b = f.b as Q.Rational;
      const cc = f.c as Q.Rational;
      const old = quads.find((q) => Q.equals(q.b, b) && Q.equals(q.c, cc));
      if (old) old.m += f.multiplicity;
      else quads.push({ b, c: cc, m: f.multiplicity });
    }
  const fns: { latex: string; f: (s: number) => number }[] = [];
  const surds: { latex: string; value: number }[] = [];
  const scaled = (r: Q.Rational, v: string) =>
    Q.isOne(r)
      ? v
      : Q.equals(r, Q.negate(Q.ONE))
        ? `-${v}`
        : `${Q.toLatex(r)}${v}`;
  const expOf = (r: Q.Rational) => (Q.isZero(r) ? "" : `e^{${scaled(r, "s")}}`);
  const powOf = (k: number) => (k === 0 ? "" : k === 1 ? "s" : `s^{${k}}`);
  const used = new Set<string>();
  for (const [key, { r, m }] of roots) {
    if (used.has(key)) continue;
    const minus = Q.toLatex(Q.negate(r));
    const partner = roots.get(minus);
    // −r waits for r, which writes the pair as cosh and sinh.
    if (Q.isNegative(r) && partner?.m === m) continue;
    if (!Q.isZero(r) && Q.compare(r, Q.ZERO) > 0 && partner?.m === m) {
      used.add(key);
      used.add(minus);
      const w = qNum(r);
      const arg = scaled(r, "s");
      for (let k = 0; k < m; k++) {
        fns.push({
          latex: `${powOf(k)}\\cosh\\left(${arg}\\right)`,
          f: (s) => s ** k * Math.cosh(w * s),
        });
        fns.push({
          latex: `${powOf(k)}\\sinh\\left(${arg}\\right)`,
          f: (s) => s ** k * Math.sinh(w * s),
        });
      }
      continue;
    }
    used.add(key);
    const w = qNum(r);
    for (let k = 0; k < m; k++)
      fns.push({
        latex: `${powOf(k)}${expOf(r)}` || "1",
        f: (s) => s ** k * Math.exp(w * s),
      });
  }
  for (const { b, c: cc, m } of quads) {
    // s² + bs + c: −b/2 ± √(b²/4 − c).
    const alpha = Q.divide(Q.negate(b), Q.rational(2n));
    const disc = Q.subtract(Q.multiply(alpha, alpha), cc);
    const complex = Q.isNegative(disc);
    const radicand = complex ? Q.negate(disc) : disc;
    const beta = Math.sqrt(qNum(radicand));
    const betaLatex = surdLatex(radicand);
    surds.push({ latex: betaLatex, value: beta });
    const a = qNum(alpha);
    const [cosName, sinName] = complex ? ["cos", "sin"] : ["cosh", "sinh"];
    const [cosF, sinF] = complex
      ? [Math.cos, Math.sin]
      : [Math.cosh, Math.sinh];
    for (let k = 0; k < m; k++) {
      const head = `${powOf(k)}${expOf(alpha)}`;
      fns.push({
        latex: `${head}\\${cosName}\\left(${betaLatex}s\\right)`,
        f: (s) => s ** k * Math.exp(a * s) * cosF(beta * s),
      });
      fns.push({
        latex: `${head}\\${sinName}\\left(${betaLatex}s\\right)`,
        f: (s) => s ** k * Math.exp(a * s) * sinF(beta * s),
      });
    }
  }
  // Exact values of w(τ) at a few times, fitted by the time functions.
  const An = A.map((row) => row.map(qNum));
  const wn = w0.map(qNum);
  const rho = Math.max(
    1,
    ...An.map((row) => row.reduce((s, v) => s + Math.abs(v), 0))
  );
  const T = Math.min(1, 3 / rho);
  const count = 2 * fns.length + 6;
  const times = Array.from({ length: count }, (_, j) => (T * j) / (count - 1));
  const states = times.map((s) => {
    const E = expm(An, s);
    return E.map((row) => dot(row, wn));
  });
  const span = new Span();
  for (const fn of fns)
    if (!span.add(times.map(fn.f), 1e-12))
      throw new PDEError("the time functions are not independent");
  const out: TimePiece[] = fns.map((fn) => ({
    latex: fn.latex,
    coefs: [],
    surds,
  }));
  for (let i = 0; i < outputs; i++) {
    const { c: kappa, residual } = span.coords(states.map((w) => w[i]));
    if (residual > 1e-7) throw new PDEError("the time fit does not close");
    kappa.forEach((k, j) => out[j].coefs.push(k));
  }
  return out;
}

/** One time function of s, and its weight on each basis function of x. */
interface TimePiece {
  latex: string;
  coefs: number[];
  surds: { latex: string; value: number }[];
}

function expm(A: number[][], s: number): number[][] {
  const n = A.length;
  const norm = Math.max(
    0,
    ...A.map((r) => r.reduce((a, v) => a + Math.abs(v * s), 0))
  );
  const j = norm > 0.5 ? Math.ceil(Math.log2(norm / 0.5)) : 0;
  const h = s / 2 ** j;
  const X = A.map((r) => r.map((v) => v * h));
  const ident = (): number[][] =>
    Array.from({ length: n }, (_, a) =>
      Array.from({ length: n }, (_, b) => (a === b ? 1 : 0))
    );
  const mm = (P: number[][], R: number[][]) =>
    P.map((row) =>
      R[0].map((_, b) => row.reduce((acc, v, k) => acc + v * R[k][b], 0))
    );
  let E = ident();
  let term = ident();
  for (let k = 1; k <= 24; k++) {
    term = mm(term, X).map((r) => r.map((v) => v / k));
    E = E.map((r, a) => r.map((v, b) => v + term[a][b]));
  }
  for (let k = 0; k < j; k++) E = mm(E, E);
  return E;
}

interface LinearForm {
  order: 1 | 2;
  op: Operator;
  /** u_tt + γ u_t, for order 2. */
  gamma: Q.Rational;
  /** The source f(x), or undefined. */
  f?: Node;
  /** τ: t − t₀, or ∫φ from t₀ for u_t = φ(t) L u. */
  tau: Node;
}

/** u_t = φ(t)Lu + f or u_tt + γu_t = Lu + f, read off E. */
function linearForm(p: Problem): LinearForm | undefined {
  const { E, x, t } = p;
  const names = U_NAMES(p);
  const coef = new Map<string, Node>();
  for (const key of names) {
    const a = coefficient(E, key);
    if (!freeOf(a, names)) return undefined;
    coef.set(key, a);
  }
  if (p.keys.some((k) => orderIn(k, "T") > 0 && orderIn(k, "x") > 0))
    return undefined;
  const order = p.keys.includes("UTT") ? 2 : p.keys.includes("UT") ? 1 : 0;
  if (order === 0 || p.keys.some((k) => orderIn(k, "T") > 2)) return undefined;
  const lead = coef.get(order === 2 ? "UTT" : "UT")!;
  const source = zeroed(E, names);
  const spatial = names.filter((k) => orderIn(k, "T") === 0);
  let terms = spatial.map((k) => ({
    order: orderIn(k, "x"),
    coef: fold(divide(negative(coef.get(k)!), lead)),
  }));
  let f: Node | undefined = fold(divide(negative(source), lead));
  if (constantValue(f) === 0) f = undefined;
  let gamma = Q.ZERO;
  if (order === 2 && coef.has("UT")) {
    const g = fold(divide(coef.get("UT")!, lead));
    const r = rationalOf(constantValue(g) ?? NaN);
    if (!r) return undefined;
    gamma = r;
  }
  let tau: Node = fold(subtract(id(t), number(p.t0)));
  const timed = terms.filter((term) => dependsOn(term.coef, t));
  if (timed.length || (f && dependsOn(f, t))) {
    // u_t = φ(t) L₀ u: one factor of t shared by every term.
    if (order !== 1 || (f && dependsOn(f, t))) return undefined;
    const probe = timed[0].coef;
    const x1 = 1.3;
    const at1 = at(probe, { [x]: x1, [t]: 1 });
    if (!Number.isFinite(at1) || at1 === 0) return undefined;
    const phi = fold(
      divide(replaceIdentifier(probe, x, number(x1)), number(at1))
    );
    const ok = terms.every((term) =>
      [0.6, 1.7].every((tt) => {
        const ratio = (xx: number) =>
          at(term.coef, { [x]: xx, [t]: tt }) / at(phi, { [t]: tt });
        return [0.4, 1.9].every(
          (xx) =>
            Math.abs(ratio(xx) - at(term.coef, { [x]: xx, [t]: 1 })) <=
            1e-9 * (1 + Math.abs(ratio(xx)))
        );
      })
    );
    if (!ok) return undefined;
    terms = terms.map((term) => ({
      order: term.order,
      coef: fold(replaceIdentifier(term.coef, t, number(1))),
    }));
    const Phi = integrate(phi, t);
    tau = fold(subtract(Phi, replaceIdentifier(Phi, t, number(p.t0))));
  }
  terms = terms.filter((term) => constantValue(term.coef) !== 0);
  if (!terms.length) return undefined;
  return { order, op: { terms }, gamma, f, tau };
}

/** The Krylov solve of a linear form with data g (and h). */
function krylovSolve(
  p: Problem,
  form: LinearForm,
  g: Node,
  h: Node | undefined
): Node {
  const { x } = p;
  const span = new Span();
  const basis: Node[] = [];
  const queue: Node[] = [g];
  if (h) queue.push(h);
  if (form.f) queue.push(form.f);
  while (queue.length) {
    const next = queue.shift()!;
    const v = samplesOf(next, x);
    if (!v) throw new PDEError("the data is not finite on the line");
    if (!span.add(v)) continue;
    basis.push(next);
    if (basis.length > 8 || nodeCount(next) > 300)
      throw new PDEError("L keeps making new functions of x from the data");
    queue.push(applyOperator(form.op, next, x));
  }
  const coordsOf = (node: Node | undefined): Q.Rational[] => {
    if (!node) return basis.map(() => Q.ZERO);
    const v = samplesOf(node, x);
    if (!v) throw new PDEError("not finite");
    const { c, residual } = span.coords(v);
    if (residual > 1e-8) throw new PDEError("outside the span");
    return c.map((value) => {
      const r = rationalOf(value);
      if (!r) throw new PDEError("L has a coefficient that is not rational");
      return r;
    });
  };
  const n = basis.length;
  const columns = basis.map((b) => coordsOf(applyOperator(form.op, b, x)));
  const Mx = (i: number, j: number) => columns[j][i];
  const G = coordsOf(g);
  const H = coordsOf(h);
  const F = form.f ? coordsOf(form.f) : undefined;
  const size = (form.order === 2 ? 2 * n : n) + (F ? 1 : 0);
  const A = Array.from({ length: size }, () =>
    new Array<Q.Rational>(size).fill(Q.ZERO)
  );
  const w0 = new Array<Q.Rational>(size).fill(Q.ZERO);
  const z = size - 1;
  for (let i = 0; i < n; i++) {
    w0[i] = G[i];
    if (form.order === 1) {
      for (let j = 0; j < n; j++) A[i][j] = Mx(i, j);
      if (F) A[i][z] = F[i];
    } else {
      w0[n + i] = H[i];
      A[i][n + i] = Q.ONE;
      for (let j = 0; j < n; j++) A[n + i][j] = Mx(i, j);
      A[n + i][n + i] = Q.negate(form.gamma);
      if (F) A[n + i][z] = F[i];
    }
  }
  if (F) w0[z] = Q.ONE;
  const pieces = evolve(A, w0, n);
  let total: Node | undefined;
  for (const piece of pieces) {
    let space: Node | undefined;
    piece.coefs.forEach((k, i) => {
      if (Math.abs(k) < 1e-11) return;
      const latex = niceLatex(k, piece.surds);
      if (latex === undefined)
        throw new PDEError("a coefficient is not a recognisable number");
      const term = multiply(parseLatex(p.cfg, latex), basis[i]);
      space = space ? add(space, term) : term;
    });
    if (!space) continue;
    const time = replaceIdentifier(
      parseLatex(p.cfg, piece.latex),
      "s",
      form.tau
    );
    const term = multiply(time, tidy(space));
    total = total ? add(total, term) : term;
  }
  return total ?? number(0);
}

function krylov(p: Problem): Node | undefined {
  if (!p.g) return undefined;
  const form = linearForm(p);
  if (!form) return undefined;
  return krylovSolve(p, form, p.g, form.order === 2 ? p.h : undefined);
}

// ---- d'Alembert and the heat kernel ----------------------------------------

/** ∫f dx, elementary or, failing that, in erf, Si, Ei and the like. */
function antiderivative(f: Node, x: string): Node {
  try {
    return integrate(f, x);
  } catch (error) {
    const special = specialAntiderivative(f, x, (term) => {
      try {
        return integrate(term, x);
      } catch {
        return undefined;
      }
    });
    if (special) return special.value;
    throw error;
  }
}

function dalembert(p: Problem): Node | undefined {
  const form = linearForm(p);
  if (!form || form.order !== 2 || !p.g || form.f) return undefined;
  if (!Q.isZero(form.gamma)) return undefined;
  const [term] = form.op.terms;
  if (form.op.terms.length !== 1 || term.order !== 2) return undefined;
  const c2 = rationalOf(constantValue(term.coef) ?? NaN);
  if (!c2 || Q.compare(c2, Q.ZERO) <= 0) return undefined;
  const c = parseLatex(p.cfg, surdLatex(c2));
  const { x } = p;
  const ct = multiply(c, form.tau);
  const shifted = (f: Node, sign: 1 | -1) =>
    replaceIdentifier(f, x, sign > 0 ? add(id(x), ct) : subtract(id(x), ct));
  let u: Node = divide(add(shifted(p.g, -1), shifted(p.g, 1)), number(2));
  if (p.h && constantValue(p.h) !== 0) {
    const H = antiderivative(p.h, x);
    u = add(
      u,
      divide(subtract(shifted(H, 1), shifted(H, -1)), multiply(number(2), c))
    );
  }
  return u;
}

/** ln g as c₂x² + c₁x + c₀ when g is e^{quadratic}. */
function gaussianExponent(g: Node, x: string): Q.Rational[] | undefined {
  const lg = (v: number) => Math.log(at(g, { [x]: v }));
  const c0 = lg(0);
  const c1 = (lg(1) - lg(-1)) / 2;
  const c2 = (lg(1) + lg(-1)) / 2 - c0;
  const fits = [0.5, 1.7, -0.8, 2.3].every(
    (v) =>
      Math.abs(lg(v) - (c2 * v * v + c1 * v + c0)) <=
      1e-9 * (1 + Math.abs(lg(v)))
  );
  if (!fits) return undefined;
  const qs = [c0, c1, c2].map((v) => rationalOf(v));
  return qs.every((r) => r !== undefined) ? qs : undefined;
}

function heatKernel(p: Problem): Node | undefined {
  const form = linearForm(p);
  if (!form || form.order !== 1 || !p.g || form.f) return undefined;
  const k: Record<number, Q.Rational> = {};
  for (const term of form.op.terms) {
    if (term.order > 2) return undefined;
    const r = rationalOf(constantValue(term.coef) ?? NaN);
    if (!r) return undefined;
    k[term.order] = r;
  }
  const kappa = k[2];
  if (!kappa || Q.compare(kappa, Q.ZERO) <= 0) return undefined;
  const exponent = gaussianExponent(p.g, p.x);
  if (!exponent || Q.isZero(exponent[2])) return undefined;
  const [c0, c1, c2] = exponent.map((r) => `\\left(${Q.toLatex(r)}\\right)`);
  const v = Q.toLatex(k[1] ?? Q.ZERO);
  const r = Q.toLatex(k[0] ?? Q.ZERO);
  const K = Q.toLatex(kappa);
  const xi = L`\left(X+\left(${v}\right)s\right)`;
  const D = L`\left(1-4\left(${K}\right)${c2}s\right)`;
  const latex = L`e^{\left(${r}\right)s}${D}^{-\frac{1}{2}}e^{\frac{${c2}${xi}^{2}+${c1}${xi}+${c0}+\left(${K}\right)s\left(${c1}^{2}-4${c0}${c2}\right)}{${D}}}`;
  const node = template(p.cfg, latex);
  return replaceIdentifier(
    replaceIdentifier(node, "X", id(p.x)),
    "s",
    form.tau
  );
}

// ---- Liouville's change of variable ------------------------------------------

/** f(f⁻¹(u)) = u, for the pairs where that holds wherever f⁻¹ is defined. */
const UNDOES: Record<string, string> = {
  arcsinh: "sinh",
  sinh: "arcsinh",
  arctanh: "tanh",
  tanh: "arctanh",
  tan: "arctan",
  sin: "arcsin",
  cos: "arccos",
  cosh: "arccosh",
  ln: "exp",
};

/** arcsinh(sinh u) as u, and the like: what a change of variable leaves. */
function cancelInverses(node: Node): Node {
  const inner = mapChildNodes(node, cancelInverses);
  if (
    inner.type === "FunctionCall" &&
    inner.args.length === 1 &&
    inner.args[0].type === "FunctionCall" &&
    inner.args[0].args.length === 1 &&
    UNDOES[inner.callee.symbol] === inner.args[0].callee.symbol
  )
    return inner.args[0].args[0];
  return inner;
}

/** Where the data and the checks look: x from 0.3 to 2.1. */
const DATA_XS = [0.3, 0.35, 0.8, 0.9, 1.3, 1.6, 1.9, 2.1];

/**
 * a as κ·â, κ the rational constant factors, and 1/√â written factor by
 * factor: u^{2k} as ±u^k with the sign u has where the data is, anything else
 * under a root. Undefined when a is not positive there.
 */
function rootSplit(
  a: Node,
  x: string
): { kappa: Q.Rational; hat: Node; overRoot: Node } | undefined {
  if (!DATA_XS.every((v) => at(a, { [x]: v }) > 0)) return undefined;
  const factors: { node: Node; up: boolean }[] = [];
  const collect = (node: Node, up: boolean) => {
    if (node.type === "BinaryOperator" && node.name === "Multiply") {
      collect(node.left, up);
      collect(node.right, up);
    } else if (node.type === "BinaryOperator" && node.name === "Divide") {
      collect(node.left, up);
      collect(node.right, !up);
    } else factors.push({ node, up });
  };
  collect(a, true);
  let kappa = Q.ONE;
  let hat: Node = number(1);
  let overRoot: Node = number(1);
  for (const { node, up } of factors) {
    const c = constantValue(node);
    if (c !== undefined) {
      const r = rationalOf(c);
      if (!r) return undefined;
      kappa = up ? Q.multiply(kappa, r) : Q.divide(kappa, r);
      continue;
    }
    hat = up ? multiply(hat, node) : divide(hat, node);
    let root: Node = call("sqrt", node);
    if (node.type === "BinaryOperator" && node.name === "Exponent") {
      const n = constantValue(node.right);
      if (n !== undefined && Number.isInteger(n) && n % 2 === 0) {
        const signs = DATA_XS.map((v) => Math.sign(at(node.left, { [x]: v })));
        if (signs.some((s) => s !== signs[0] || s === 0)) return undefined;
        root = power(node.left, number(n / 2));
        if (signs[0] < 0 && (n / 2) % 2 === 1) root = negative(root);
      }
    }
    overRoot = up ? divide(overRoot, root) : multiply(overRoot, root);
  }
  if (Q.compare(kappa, Q.ZERO) <= 0) return undefined;
  return { kappa, hat: fold(hat), overRoot: fold(overRoot) };
}

/**
 * Liouville's change of variable for u_t = a(x)u_xx + b(x)u_x + cu + f(x),
 * and for u_tt + γu_t on the same right side. With a = κâ and X = ∫dx/√â,
 * u_x = U_X/√â and the chain rule gives
 *
 *   a u_xx + b u_x = κ U_XX + ((b − a′/2)/√â) U_X,
 *
 * so when that drift is a constant the equation in X has constant
 * coefficients: the heat, wave and Krylov methods solve it there, on the
 * data carried over by x = X⁻¹, and the answer comes back through X(x).
 * Benchmark P05, u_t = (1 + x²)u_xx + xu_x, is the heat equation in
 * X = arsinh x; P06, u_tt = c²(x²u_xx + xu_x), the wave equation in ln x.
 */
function liouville(p: Problem): Node | undefined {
  const { E, x, t, g } = p;
  if (!g) return undefined;
  const form = linearForm(p);
  if (!form) return undefined;
  if (U_NAMES(p).some((k) => dependsOn(coefficient(E, k), t))) return undefined;
  if (form.f && dependsOn(form.f, t)) return undefined;
  const coef = (order: number) =>
    form.op.terms.find((term) => term.order === order)?.coef ?? number(0);
  if (form.op.terms.some((term) => term.order > 2)) return undefined;
  const a = coef(2);
  if (!dependsOn(a, x)) return undefined;
  const c = coef(0);
  if (dependsOn(c, x)) return undefined;
  const split = rootSplit(a, x);
  if (!split) return undefined;
  const { kappa, overRoot } = split;
  let phi: Node;
  try {
    phi = tidy(dropAbs(integrate(tidy(overRoot), x), x, DATA_XS));
  } catch {
    return undefined;
  }
  // The drift (b − a′/2)/√â, which must be a constant.
  const drift = fold(
    multiply(
      subtract(coef(1), divide(fold(differentiate(a, x)), number(2))),
      overRoot
    )
  );
  const ds = DATA_XS.map((v) => at(drift, { [x]: v }));
  if (ds.some((d) => Math.abs(d - ds[0]) > 1e-9 * (1 + Math.abs(d))))
    return undefined;
  const dq = rationalOf(Math.abs(ds[0]) < 1e-12 ? 0 : ds[0]);
  if (!dq) return undefined;
  const X = "X";
  const back = solveFor(phi, x, id(X));
  if (!back) return undefined;
  /** f(x) as a function of X, then written in the letter x again. */
  const carried = (f: Node) =>
    replaceIdentifier(
      cancelInverses(fold(replaceIdentifier(f, x, back))),
      X,
      id(x)
    );
  const q = (r: Q.Rational) => parseLatex(p.cfg, Q.toLatex(r));
  let rhs: Node = multiply(q(kappa), id("Uxx"));
  if (!Q.isZero(dq)) rhs = add(rhs, multiply(q(dq), id("Ux")));
  if (constantValue(c) !== 0) rhs = add(rhs, multiply(c, id("U")));
  if (form.f) rhs = add(rhs, carried(form.f));
  let lhs: Node = id(form.order === 2 ? "UTT" : "UT");
  if (form.order === 2 && !Q.isZero(form.gamma))
    lhs = add(lhs, multiply(q(form.gamma), id("UT")));
  const E2 = fold(subtract(lhs, rhs));
  const sub: Problem = {
    ...p,
    E: E2,
    keys: lettersOf(E2).filter((s) => /^U[xT]+$/.test(s)),
    g: carried(g),
    h: p.h && carried(p.h),
    edge: undefined,
  };
  let best: Node | undefined;
  for (const solve of [krylov, heatKernel, dalembert]) {
    let v: Node | undefined;
    try {
      v = solve(sub);
      if (!v) continue;
      v = tidy(v);
    } catch {
      continue;
    }
    if (!verifies(sub, v)) continue;
    const answer = replaceIdentifier(v, x, phi);
    if (!best || nodeCount(answer) < nodeCount(best)) best = answer;
  }
  return best;
}

// ---- first order: characteristics ------------------------------------------

/** b(x, t) as P(x)·Q(t), when it separates. */
function separate(
  b: Node,
  x: string,
  t: string
): { P: Node; Qt: Node } | undefined {
  if (!dependsOn(b, t)) return { P: b, Qt: number(1) };
  if (!dependsOn(b, x)) return { P: number(1), Qt: b };
  // A product whose factors each hold one letter splits as written, so no
  // constant such as arctan(1/3) is left over in the t part.
  const factors: { node: Node; up: boolean }[] = [];
  const collect = (node: Node, up: boolean) => {
    if (node.type === "BinaryOperator" && node.name === "Multiply") {
      collect(node.left, up);
      collect(node.right, up);
    } else if (node.type === "BinaryOperator" && node.name === "Divide") {
      collect(node.left, up);
      collect(node.right, !up);
    } else if (node.type === "Negative") {
      factors.push({ node: number(-1), up });
      collect(node.arg, up);
    } else factors.push({ node, up });
  };
  collect(b, true);
  if (factors.every((f) => !dependsOn(f.node, x) || !dependsOn(f.node, t))) {
    const join = (keep: (f: { node: Node }) => boolean) =>
      factors
        .filter(keep)
        .reduce<Node>(
          (acc, f) => (f.up ? multiply(acc, f.node) : divide(acc, f.node)),
          number(1)
        );
    return {
      P: fold(join((f) => !dependsOn(f.node, t))),
      Qt: fold(join((f) => dependsOn(f.node, t))),
    };
  }
  for (const [xs, ts] of [
    [1, 1],
    [2, 2],
    [1, 2],
  ]) {
    const bs = at(b, { [x]: xs, [t]: ts });
    if (!Number.isFinite(bs) || bs === 0) continue;
    const ok = [
      [0.4, 0.7, 1.6, 1.3],
      [2.1, 0.3, 0.9, 1.8],
    ].every(([x1, t1, x2, t2]) => {
      const lhs = at(b, { [x]: x1, [t]: t1 }) * at(b, { [x]: x2, [t]: t2 });
      const rhs = at(b, { [x]: x1, [t]: t2 }) * at(b, { [x]: x2, [t]: t1 });
      return Math.abs(lhs - rhs) <= 1e-9 * (1 + Math.abs(lhs));
    });
    if (!ok) return undefined;
    return {
      P: fold(replaceIdentifier(b, t, number(ts))),
      Qt: fold(divide(replaceIdentifier(b, x, number(xs)), number(bs))),
    };
  }
  return undefined;
}

function characteristics(p: Problem): Node | undefined {
  const { E, x, t, g } = p;
  if (!g || p.keys.some((k) => k !== "Ux" && k !== "UT")) return undefined;
  if (!p.keys.includes("UT")) return undefined;
  const aT = coefficient(E, "UT");
  const aX = coefficient(E, "Ux");
  if (!freeOf(aT, U_NAMES(p)) || !freeOf(aX, U_NAMES(p))) return undefined;
  const R = zeroed(E, ["UT", "Ux"]);
  const F = fold(divide(negative(R), aT));
  const b = fold(divide(aX, aT));
  const parts = separate(b, x, t);
  if (!parts) return undefined;
  const G = normsToAbs(integrate(fold(divide(number(1), parts.P)), x));
  const T = integrate(parts.Qt, t);
  const X = "X";
  const GX = replaceIdentifier(G, x, id(X));
  /** Where the characteristic through (x, t) is at time s. */
  const along = (s: Node) => {
    const foot = solveFor(
      GX,
      X,
      add(subtract(G, T), replaceIdentifier(T, t, s))
    );
    if (!foot) throw new PDEError("the characteristics cannot be inverted");
    return fold(foot);
  };
  const foot = along(number(p.t0));
  const g0 = replaceIdentifier(g, x, foot);
  if (!dependsOn(F, "U")) return linearAlong(p, F, undefined, g0, along);
  const dF = coefficient(F, "U");
  if (!dependsOn(dF, "U"))
    return linearAlong(p, zeroed(F, ["U"]), dF, g0, along);
  // du/dt = k uⁿ along the characteristic: Bernoulli.
  if (dependsOn(F, x) || dependsOn(F, t)) return undefined;
  const k = at(F, { U: 1 });
  const n = Math.log2(at(F, { U: 2 }) / k);
  if (!Number.isInteger(n) || n < 2) return undefined;
  if (Math.abs(at(F, { U: 3 }) - k * 3 ** n) > 1e-9 * Math.abs(k * 3 ** n))
    return undefined;
  const tau = fold(subtract(id(t), number(p.t0)));
  const kq = rationalOf(k);
  if (!kq) return undefined;
  const kNode = parseLatex(p.cfg, Q.toLatex(kq));
  if (n === 2)
    return divide(g0, subtract(number(1), multiply(multiply(kNode, tau), g0)));
  return power(
    subtract(
      power(g0, number(1 - n)),
      multiply(number(n - 1), multiply(kNode, tau))
    ),
    divide(number(1), number(1 - n))
  );
}

/** du/dt = c u + d along the characteristic, by an integrating factor. */
function linearAlong(
  p: Problem,
  d: Node,
  c: Node | undefined,
  g0: Node,
  along: (s: Node) => Node
): Node {
  const { x, t } = p;
  const S = "s";
  const path = along(id(S));
  const onPath = (f: Node) =>
    fold(replaceIdentifier(replaceIdentifier(f, t, id(S)), x, path));
  const atS = (f: Node, s: Node) => replaceIdentifier(f, S, s);
  const t0 = number(p.t0);
  let K: Node | undefined;
  if (c && constantValue(c) !== 0) K = integrate(onPath(c), S);
  let u: Node = K
    ? multiply(g0, power(id("e"), subtract(atS(K, id(t)), atS(K, t0))))
    : g0;
  if (constantValue(d) !== 0) {
    const ds = onPath(d);
    const integrand = K ? multiply(ds, power(id("e"), negative(K))) : ds;
    const J = integrate(fold(integrand), S);
    let part: Node = subtract(atS(J, id(t)), atS(J, t0));
    if (K) part = multiply(power(id("e"), atS(K, id(t))), part);
    u = add(u, part);
  }
  return u;
}

// ---- nonlinear ---------------------------------------------------------------

/** a and b of g = ax + b, when g is linear. */
function linearData(g: Node, x: string): [number, number] | undefined {
  const b = at(g, { [x]: 0 });
  const a = at(g, { [x]: 1 }) - b;
  const ok = [0.7, 2.3, -1.4].every(
    (v) =>
      Math.abs(at(g, { [x]: v }) - (a * v + b)) <=
      1e-9 * (1 + Math.abs(a * v + b))
  );
  return ok ? [a, b] : undefined;
}

/** k₀ + k₁s + k₂s² through f, when f is a quadratic in s. */
function quadraticIn(
  f: (s: number) => number
): [number, number, number] | undefined {
  const k0 = f(0);
  const k1 = (f(1) - f(-1)) / 2;
  const k2 = (f(1) + f(-1)) / 2 - k0;
  const ok = [2, -1.5, 0.6, 3].every(
    (s) =>
      Math.abs(f(s) - (k0 + k1 * s + k2 * s * s)) <= 1e-9 * (1 + Math.abs(f(s)))
  );
  return ok ? [k0, k1, k2] : undefined;
}

const qLatex = (v: number) => {
  const r = rationalOf(v);
  if (!r) throw new PDEError("a coefficient is not rational");
  return `\\left(${Q.toLatex(r)}\\right)`;
};

/** u_t + c(u) u_x = 0 with linear data: u = g(x − c(u)τ), solved for u. */
function quasilinear(p: Problem): Node | undefined {
  const { E, x, t, g } = p;
  if (
    !g ||
    p.keys.length !== 2 ||
    !p.keys.includes("UT") ||
    !p.keys.includes("Ux")
  )
    return undefined;
  const aT = coefficient(E, "UT");
  const c = fold(divide(coefficient(E, "Ux"), aT));
  if (!freeOf(aT, U_NAMES(p)) || dependsOn(aT, x) || dependsOn(aT, t))
    return undefined;
  if (!dependsOn(c, "U") || !freeOf(c, ["Ux", "UT", x, t])) return undefined;
  if (constantValue(zeroed(E, ["UT", "Ux"])) !== 0) return undefined;
  const ks = quadraticIn((s) => at(c, { U: s }));
  const data = linearData(g, x);
  if (!ks || !data) return undefined;
  const [alpha, beta] = data;
  const [k0, k1, k2] = ks;
  // ατk₂u² + (1 + ατk₁)u + ατk₀ − αx − β = 0, the root that is g at τ = 0.
  const a = qLatex(alpha);
  const A = L`${a}${qLatex(k2)}s`;
  const B = L`\left(1+${a}${qLatex(k1)}s\right)`;
  const C = L`\left(${a}${qLatex(k0)}s-${a}X-${qLatex(beta)}\right)`;
  const latex =
    k2 === 0
      ? L`\frac{-${C}}{${B}}`
      : L`\frac{-2${C}}{${B}+\sqrt{${B}^{2}-4${A}${C}}}`;
  const node = template(p.cfg, latex);
  const tau = fold(subtract(id(t), number(p.t0)));
  return replaceIdentifier(replaceIdentifier(node, "X", id(x)), "s", tau);
}

/** u_t + H(u_x) = 0, H quadratic without a linear term, quadratic data. */
function hamiltonJacobi(p: Problem): Node | undefined {
  const { E, x, t, g } = p;
  if (
    !g ||
    p.keys.length !== 2 ||
    !p.keys.includes("UT") ||
    !p.keys.includes("Ux")
  )
    return undefined;
  const aT = coefficient(E, "UT");
  if (!freeOf(aT, [...U_NAMES(p), x, t])) return undefined;
  const H = fold(divide(zeroed(E, ["UT"]), aT));
  if (!freeOf(H, ["U", "UT", x, t])) return undefined;
  const hs = quadraticIn((s) => at(H, { Ux: s }));
  const gs = quadraticIn((s) => at(g, { [x]: s }));
  if (!hs || !gs || hs[2] === 0 || hs[1] !== 0) return undefined;
  const [n0, , k] = hs;
  const [c, b, a] = gs;
  const D = L`\left(1+4${qLatex(k)}${qLatex(a)}s\right)`;
  const latex = L`\frac{${qLatex(a)}X^{2}+${qLatex(b)}X-${qLatex(k)}${qLatex(b)}^{2}s}{${D}}+${qLatex(c)}-${qLatex(n0)}s`;
  const node = template(p.cfg, latex);
  const tau = fold(subtract(id(t), number(p.t0)));
  return replaceIdentifier(replaceIdentifier(node, "X", id(x)), "s", tau);
}

/** u_t + k u u_x = ν u_xx by Cole–Hopf: u = −2ν φ_x / (kφ), φ_t = ν φ_xx. */
function coleHopf(p: Problem): Node | undefined {
  const { E, x, t, g } = p;
  const want = ["UT", "Ux", "Uxx"];
  if (!g || p.keys.length !== 3 || !want.every((k) => p.keys.includes(k)))
    return undefined;
  const aT = coefficient(E, "UT");
  const aXX = coefficient(E, "Uxx");
  const aX = coefficient(E, "Ux");
  const fixed = [...U_NAMES(p), x, t];
  if (!freeOf(aT, fixed) || !freeOf(aXX, fixed)) return undefined;
  if (!freeOf(aX, ["Ux", "UT", "Uxx", x, t])) return undefined;
  if (constantValue(zeroed(E, want)) !== 0) return undefined;
  const k1 = at(aX, { U: 1 });
  if (
    k1 === 0 ||
    Math.abs(at(aX, { U: 2 }) - 2 * k1) > 1e-12 ||
    at(aX, { U: 0 }) !== 0
  )
    return undefined;
  const nu = -at(aXX, {}) / at(aT, {});
  const kappa = k1 / at(aT, {});
  const nuQ = rationalOf(nu);
  const kQ = rationalOf(kappa);
  if (!nuQ || !kQ || nu <= 0) return undefined;
  const nuNode = parseLatex(p.cfg, Q.toLatex(nuQ));
  const kNode = parseLatex(p.cfg, Q.toLatex(kQ));
  const Fv = dropAbs(integrate(fold(multiply(kNode, g)), x), x);
  const F0 = fold(replaceIdentifier(Fv, x, number(0)));
  const phi0 = tidy(
    power(
      id("e"),
      divide(negative(subtract(Fv, F0)), multiply(number(2), nuNode))
    )
  );
  const form: LinearForm = {
    order: 1,
    op: { terms: [{ order: 2, coef: nuNode }] },
    gamma: Q.ZERO,
    tau: fold(subtract(id(t), number(p.t0))),
  };
  const phi = tidy(krylovSolve(p, form, phi0, undefined));
  const phiX = fold(differentiate(phi, x));
  return divide(
    multiply(multiply(number(-2), nuNode), phiX),
    multiply(kNode, phi)
  );
}

// ---- characteristics inverted through W or a cubic ---------------------------

/**
 * g as G(φ(x)): a part of g that is αφ + β (α, β rational) becomes αX + β;
 * failing that, x = φ⁻¹(X) is put in and f(f⁻¹(·)) cancelled. Undefined when
 * x is left over. The answer is in X.
 */
function inCoordinate(g: Node, phi: Node, x: string): Node | undefined {
  const X = "X";
  const phis = DATA_XS.map((v) => at(phi, { [x]: v }));
  const swap = (node: Node): Node => {
    if (!dependsOn(node, x)) return node;
    const vs = DATA_XS.map((v) => at(node, { [x]: v }));
    if (vs.every(Number.isFinite)) {
      const alpha = (vs[1] - vs[0]) / (phis[1] - phis[0]);
      const beta = vs[0] - alpha * phis[0];
      const fits = vs.every(
        (v, i) =>
          Math.abs(alpha * phis[i] + beta - v) <= 1e-9 * (1 + Math.abs(v))
      );
      const a = fits ? rationalOf(alpha) : undefined;
      const b = fits
        ? rationalOf(Math.abs(beta) < 1e-12 ? 0 : beta)
        : undefined;
      if (a && b && !Q.isZero(a)) {
        const aX = Q.isOne(a) ? id(X) : multiply(numberOf(a), id(X));
        return Q.isZero(b) ? aX : add(aX, numberOf(b));
      }
    }
    return mapChildNodes(node, swap);
  };
  let G: Node | undefined = fold(swap(g));
  if (dependsOn(G, x)) {
    const back = solveFor(phi, x, id(X));
    G = back && cancelInverses(fold(replaceIdentifier(g, x, back)));
  }
  if (!G || dependsOn(G, x)) return undefined;
  const same = DATA_XS.every((v, i) => {
    const want = at(g, { [x]: v });
    return (
      Math.abs(at(G, { [X]: phis[i] }) - want) <= 1e-9 * (1 + Math.abs(want))
    );
  });
  return same ? G : undefined;
}

const numberOf = (r: Q.Rational): Node =>
  rationalNode({ n: Number(r.n), d: Number(r.d) });

/** c₀ + c₁v + c₂v² + c₃v³ through f, each rational, or undefined. */
function cubicIn(f: (v: number) => number): Q.Rational[] | undefined {
  const c0 = f(0);
  const m = (f(1) - f(-1)) / 2;
  const c2 = (f(1) + f(-1)) / 2 - c0;
  const c3 = (f(2) - c0 - 4 * c2 - 2 * m) / 6;
  const c1 = m - c3;
  const fits = [0.5, -1.7, 3.1, 1.3].every((v) => {
    const want = f(v);
    return (
      Number.isFinite(want) &&
      Math.abs(c0 + c1 * v + c2 * v * v + c3 * v ** 3 - want) <=
        1e-9 * (1 + Math.abs(want))
    );
  });
  if (!fits) return undefined;
  const qs = [c0, c1, c2, c3].map((c) =>
    rationalOf(Math.abs(c) < 1e-12 ? 0 : c)
  );
  const out: Q.Rational[] = [];
  for (const r of qs) {
    if (!r) return undefined;
    out.push(r);
  }
  return out;
}

/** A e^{kv} + B through f, each rational, or undefined. */
function exponentialIn(
  f: (v: number) => number
): { A: Q.Rational; k: Q.Rational; B: Q.Rational } | undefined {
  const d = (v: number) => f(v + 1) - f(v);
  const ratio = d(1) / d(0);
  if (!(ratio > 0) || Math.abs(ratio - 1) < 1e-9) return undefined;
  const k = Math.log(ratio);
  const A = d(0) / (ratio - 1);
  const B = f(0) - A;
  const fits = [0.5, -1.7, 2.3, -0.4].every((v) => {
    const want = f(v);
    return (
      Number.isFinite(want) &&
      Math.abs(A * Math.exp(k * v) + B - want) <= 1e-9 * (1 + Math.abs(want))
    );
  });
  if (!fits) return undefined;
  const [kq, Aq, Bq] = [k, A, B].map((c) =>
    rationalOf(Math.abs(c) < 1e-12 ? 0 : c)
  );
  return kq && Aq && Bq ? { A: Aq, k: kq, B: Bq } : undefined;
}

/**
 * The foot ξ of the characteristic through (X, s), from X = ξ + sΦ(ξ), as a
 * formula in X and s. Φ is read from samples:
 *
 * - Φ = Ae^{kξ} + B, kA > 0: with Y = X − Bs, kξ + kAs·e^{kξ} = kY, so
 *   ξ = Y − W₀(kAs·e^{kY})/k, Lambert's W on its principal branch, which is
 *   the only one since the argument is positive;
 * - Φ a polynomial of degree ≤ 3: linear, the quadratic root that is X at
 *   s = 0, or for a cubic, Cardano's formula in the monotone case. Shifted to
 *   η³ + pη + q = 0 with p > 0 for every s > 0 (c₃ > 0 and 3c₃c₁ ≥ c₂²),
 *   the one real root is η = −2√(p/3)·sinh(⅓ arsinh((3q/2p)√(3/p))).
 *
 * Anything else, or a fold where the map ξ ↦ X stops being one to one, is
 * left to the numerical solver.
 */
function footOf(cfg: Config, Phi: (v: number) => number): Node | undefined {
  const r = (q: Q.Rational) => `\\left(${Q.toLatex(q)}\\right)`;
  const cs = cubicIn(Phi);
  if (cs) {
    const [c0, c1, c2, c3] = cs;
    if (Q.isZero(c3) && Q.isZero(c2))
      return template(cfg, L`\frac{X-${r(c0)}s}{1+${r(c1)}s}`);
    if (Q.isZero(c3)) {
      const A = L`${r(c2)}s`;
      const B = L`\left(1+${r(c1)}s\right)`;
      const C = L`\left(${r(c0)}s-X\right)`;
      return template(cfg, L`\frac{-2${C}}{${B}+\sqrt{${B}^{2}-4${A}${C}}}`);
    }
    const three = Q.rational(3n);
    if (
      Q.isNegative(c3) ||
      Q.compare(Q.multiply(three, Q.multiply(c3, c1)), Q.multiply(c2, c2)) < 0
    )
      return undefined;
    // a₃ξ³ + a₂ξ² + a₁ξ + a₀ = 0 with ξ = η − a₂/(3a₃).
    const a3 = L`${r(c3)}s`;
    const a2 = L`${r(c2)}s`;
    const a1 = L`\left(1+${r(c1)}s\right)`;
    const a0 = L`\left(${r(c0)}s-X\right)`;
    const p = L`\frac{3${a3}${a1}-\left(${a2}\right)^{2}}{3\left(${a3}\right)^{2}}`;
    const q = L`\frac{2\left(${a2}\right)^{3}-9${a3}${a2}${a1}+27\left(${a3}\right)^{2}${a0}}{27\left(${a3}\right)^{3}}`;
    const shift = Q.isZero(c2) ? "" : L`-\frac{${r(c2)}}{3${r(c3)}}`;
    const P = L`\left(${p}\right)`;
    return template(
      cfg,
      L`-2\sqrt{\frac{${P}}{3}}\sinh\left(\frac{1}{3}\operatorname{arcsinh}\left(\frac{3\left(${q}\right)}{2${P}}\sqrt{\frac{3}{${P}}}\right)\right)${shift}`
    );
  }
  const ex = exponentialIn(Phi);
  if (!ex) return undefined;
  const { A, k, B } = ex;
  if (Q.compare(Q.multiply(A, k), Q.ZERO) <= 0) return undefined;
  const Y = Q.isZero(B) ? "X" : L`\left(X-${r(B)}s\right)`;
  const kA = Q.multiply(k, A);
  const z = L`${r(kA)}se^{${r(k)}${Y}}`;
  return template(
    cfg,
    Q.isOne(k)
      ? L`${Y}-W_{0}\left(${z}\right)`
      : L`${Y}-\frac{W_{0}\left(${z}\right)}{${r(k)}}`
  );
}

/** e^{a − W(z)} as e^a·W(z)/z, and e^{a + W(z)} as e^a·z/W(z). */
function expOfLambert(node: Node): Node {
  const inner = mapChildNodes(node, expOfLambert);
  if (
    inner.type !== "BinaryOperator" ||
    inner.name !== "Exponent" ||
    inner.left.type !== "Identifier" ||
    inner.left.symbol !== "e"
  )
    return inner;
  const kept: { value: Node; negated: boolean }[] = [];
  const lambert: { w: Node; z: Node; minus: boolean }[] = [];
  let factor: Node | undefined;
  for (const { term, negated } of topLevelTerms(inner.right)) {
    const plain = term.type === "Negative" ? term.arg : term;
    const minus = negated !== (term.type === "Negative");
    if (
      plain.type === "FunctionCall" &&
      plain.callee.symbol === "W_0" &&
      plain.args.length === 1
    ) {
      const [z] = plain.args;
      lambert.push({ w: plain, z, minus });
      const piece = minus ? divide(plain, z) : divide(z, plain);
      factor = factor ? multiply(factor, piece) : piece;
    } else kept.push({ value: term, negated });
  }
  if (!factor) return inner;
  if (!kept.length) return factor;
  const rest = rebuildSum(kept);
  // e^a·W(z)/z with z = c·e^a: the e^a cancels, as in W₀(te^X)/t.
  const [only] = lambert;
  if (lambert.length === 1 && only.minus) {
    const { w, z } = only;
    const plain = tidy(fold(multiply(z, power(id("e"), negative(rest)))));
    if (!calleesOf(plain).has("exp") && nodeCount(plain) < nodeCount(z))
      return divide(w, plain);
  }
  return multiply(power(id("e"), rest), factor);
}

/**
 * Characteristics whose foot needs inverting, in a coordinate that makes the
 * speed a function of u alone. Two equations reach the same inversion:
 *
 * - u_t + F(u)k(x)u_x = 0. With X = ∫dx/k, U_t + F(U)U_X = 0; U is constant
 *   on X = ξ + sF(G(ξ)), so u = G(ξ).
 * - u_t + A(x)u_x² + n = 0, A = κâ > 0. With X = ∫dx/√â, U_t + κU_X² + n = 0;
 *   on the characteristic p = G′(ξ), X = ξ + 2κsG′(ξ), and
 *   u = G(ξ) + s(κG′(ξ)² − n).
 *
 * G is the data written in X, s = t − t₀, and ξ is footOf's. Benchmark P03,
 * u_t + u/(1 + 3x²)·u_x = 0 with u(x, 0) = e^{x+x³}, is the first with
 * X = x + x³ and Φ = e^ξ, inverted through W; P04, u_t + (1 + x²)u_x²/2 = 0
 * with u(x, 0) = arsinh⁴x/4, the second with X = arsinh x and Φ = ξ³, a
 * monotone cubic.
 */
function invertedCharacteristics(p: Problem): Node | undefined {
  const { E, x, t, g } = p;
  if (!g || p.keys.length !== 2 || !p.keys.includes("UT")) return undefined;
  if (!p.keys.includes("Ux")) return undefined;
  const aT = coefficient(E, "UT");
  if (!freeOf(aT, [...U_NAMES(p), x, t])) return undefined;
  const rest = fold(divide(zeroed(E, ["UT"]), aT));
  if (dependsOn(rest, t)) return undefined;
  const s = fold(subtract(id(t), number(p.t0)));
  const finish = (
    phi: Node,
    Phi: (G: Node) => (v: number) => number,
    value: (G: Node, xi: Node) => Node
  ): Node | undefined => {
    const G = inCoordinate(g, phi, x);
    if (!G) return undefined;
    const xi = footOf(p.cfg, Phi(G));
    if (!xi) return undefined;
    const u = replaceIdentifier(expOfLambert(fold(value(G, xi))), "X", phi);
    // W₀(sz)/s and Cardano's root are 0/0 at s = 0, where u is the data:
    // the continuous extension, written as the row's first case.
    const atStart = DATA_XS.every((v) =>
      Number.isFinite(at(u, { [x]: v, s: 0 }))
    );
    const after = replaceIdentifier(u, "s", s);
    if (atStart) return after;
    const shape = template(p.cfg, L`\left\{t=0:1,0\right\}`);
    if (shape.type !== "Piecewise" || shape.condition === true)
      return undefined;
    const { condition } = shape;
    if (condition.type !== "Comparator") return undefined;
    const piecewise: Node = {
      ...shape,
      condition: { ...condition, left: id(t), right: number(p.t0) },
      consequent: g,
      alternate: after,
    };
    return piecewise;
  };
  const atX = (G: Node, v: number) => at(G, { X: v });
  if (!dependsOn(rest, "U")) {
    // Hamilton–Jacobi: rest = A(x)·Ux² + n.
    const A = fold(
      divide(differentiate(differentiate(rest, "Ux"), "Ux"), number(2))
    );
    if (!freeOf(A, U_NAMES(p)) || !dependsOn(rest, "Ux")) return undefined;
    const n = zeroed(rest, ["Ux"]);
    if (dependsOn(n, x)) return undefined;
    const linear = fold(differentiate(rest, "Ux"));
    if (DATA_XS.some((v) => Math.abs(at(linear, { [x]: v, Ux: 0 })) > 1e-12))
      return undefined;
    if (
      !DATA_XS.every(
        (v) =>
          Math.abs(
            at(rest, { [x]: v, Ux: 1.7 }) -
              at(A, { [x]: v }) * 1.7 ** 2 -
              at(n, { [x]: v })
          ) <
          1e-9 * (1 + Math.abs(at(rest, { [x]: v, Ux: 1.7 })))
      )
    )
      return undefined;
    const split = rootSplit(A, x);
    if (!split) return undefined;
    const kappa = numberOf(split.kappa);
    let phi: Node;
    try {
      phi = tidy(dropAbs(integrate(tidy(split.overRoot), x), x, DATA_XS));
    } catch {
      return undefined;
    }
    const k2 = 2 * Q.toNumber(split.kappa);
    return finish(
      phi,
      (G) => {
        const dG = fold(differentiate(G, "X"));
        return (v) => k2 * atX(dG, v);
      },
      (G, xi) => {
        const dG = replaceIdentifier(fold(differentiate(G, "X")), "X", xi);
        const at0 = replaceIdentifier(G, "X", xi);
        const gain = subtract(multiply(kappa, power(dG, number(2))), n);
        return add(at0, multiply(id("s"), gain));
      }
    );
  }
  // Quasilinear: rest = c(x, U)·Ux with c = k(x)F(U).
  const c = fold(divide(rest, id("Ux")));
  if (
    !freeOf(c, ["Ux", "UT"]) ||
    dependsOn(fold(differentiate(rest, "Ux")), "Ux")
  )
    return undefined;
  if (constantValue(zeroed(rest, ["Ux"])) !== 0) return undefined;
  const parts = separate(c, x, "U");
  if (!parts) return undefined;
  const k = parts.P;
  const ks = DATA_XS.map((v) => at(k, { [x]: v }));
  if (
    !ks.every(
      (v) => Number.isFinite(v) && v !== 0 && Math.sign(v) === Math.sign(ks[0])
    )
  )
    return undefined;
  let phi: Node;
  try {
    phi = dependsOn(k, x)
      ? tidy(dropAbs(integrate(fold(divide(number(1), k)), x), x, DATA_XS))
      : fold(divide(id(x), k));
  } catch {
    return undefined;
  }
  const F = parts.Qt;
  return finish(
    phi,
    (G) => (v) => at(F, { U: atX(G, v) }),
    (G, xi) => replaceIdentifier(G, "X", xi)
  );
}

// ---- polar separation on disks and annuli --------------------------------------

interface Mode {
  n: number;
  c: Q.Rational;
  d: Q.Rational;
}

/**
 * f(θ) as Σ cₙ cos nθ + dₙ sin nθ, each coefficient rational, from 64
 * samples; undefined unless those modes give f back between the samples
 * (data that is not a trigonometric polynomial).
 */
function fourierModes(f: (th: number) => number): Mode[] | undefined {
  const N = 64;
  const vals = Array.from({ length: N }, (_, k) => f((2 * Math.PI * k) / N));
  if (!vals.every(Number.isFinite)) return undefined;
  const out: Mode[] = [];
  for (let n = 0; n < N / 2; n++) {
    let c = 0;
    let d = 0;
    vals.forEach((v, k) => {
      const a = (2 * Math.PI * n * k) / N;
      c += v * Math.cos(a);
      d += v * Math.sin(a);
    });
    c *= (n === 0 ? 1 : 2) / N;
    d *= 2 / N;
    const cq = rationalOf(Math.abs(c) < 1e-10 ? 0 : c);
    const dq = rationalOf(Math.abs(d) < 1e-10 ? 0 : d);
    if (!cq || !dq) return undefined;
    if (!Q.isZero(cq) || !Q.isZero(dq)) out.push({ n, c: cq, d: dq });
  }
  const back = (th: number) =>
    out.reduce(
      (s, m) =>
        s +
        Q.toNumber(m.c) * Math.cos(m.n * th) +
        Q.toNumber(m.d) * Math.sin(m.n * th),
      0
    );
  const ok = [0.37, 1.9, 3.3, 5.1].every((th) => {
    const want = f(th);
    return Math.abs(back(th) - want) <= 1e-9 * (1 + Math.abs(want));
  });
  return ok ? out : undefined;
}

/** Re (x + iy)ⁿ and Im (x + iy)ⁿ, r^n cos nθ and r^n sin nθ, as LaTeX. */
function harmonicLatex(n: number, x: string, y: string): [string, string] {
  const re: string[] = [];
  const im: string[] = [];
  let binom = 1;
  for (let k = 0; k <= n; k++) {
    if (k > 0) binom = (binom * (n - k + 1)) / k;
    const sign = k % 4 === 2 || k % 4 === 3 ? -1 : 1;
    const pow = (v: string, e: number) =>
      e === 0 ? "" : e === 1 ? v : `${v}^{${e}}`;
    const mono = `${pow(x, n - k)}${pow(y, k)}` || "1";
    const c = sign * binom;
    const term = `${c < 0 ? "-" : "+"}${Math.abs(c) === 1 && mono !== "1" ? "" : Math.abs(c)}${mono === "1" ? "" : mono}`;
    (k % 2 === 0 ? re : im).push(term);
  }
  const join = (ts: string[]) =>
    ts.length ? ts.join("").replace(/^\+/, "") : "0";
  return [join(re), join(im)];
}

/** (√u)^{2k} as u^k, which a radial formula in r = √(x² + y²) leaves. */
function rootPowers(node: Node): Node {
  const inner = mapChildNodes(node, rootPowers);
  if (
    inner.type === "BinaryOperator" &&
    inner.name === "Exponent" &&
    inner.left.type === "FunctionCall" &&
    inner.left.callee.symbol === "sqrt"
  ) {
    const n = constantValue(inner.right);
    if (n !== undefined && Number.isInteger(n) && n % 2 === 0)
      return n === 2
        ? inner.left.args[0]
        : power(inner.left.args[0], number(n / 2));
  }
  return inner;
}

/**
 * A solution V of ΔV = F, and V's value on a circle of radius R as a node
 * (radial part) plus a function of θ (the rest). F's terms must each be
 * radial, f(r), or a polynomial in x and y:
 *
 * - radial: (rV′)′ = r f, so V′ = (1/r)∫₀ʳ ρf(ρ)dρ, smooth at 0, and V = ∫V′;
 * - a polynomial P homogeneous of degree m: Q = Σₖ αₖ r^{2k+2} ΔᵏP with
 *   α₀ = 1/(4(m+1)), αₖ = −αₖ₋₁/(4(k+1)(m−k+1)), since in the plane
 *   Δ(r^{2a}h) = 4a(a+m′)r^{2a−2}h + r^{2a}Δh for h of degree m′.
 */
function poissonParticular(
  cfg: Config,
  F: Node,
  x: string,
  y: string
): { V: Node; radialAt: (R: number) => Node; rest: Node } | undefined {
  const r2 = add(power(id(x), number(2)), power(id(y), number(2)));
  const radial: Node[] = [];
  const poly: Node[] = [];
  const isRadial = (term: Node) =>
    [
      [0.3, 0.4],
      [-0.7, 0.2],
      [0.5, -0.9],
    ].every(([a, b]) => {
      const v = at(term, { [x]: a, [y]: b });
      const w = at(term, { [x]: Math.hypot(a, b), [y]: 0 });
      return Number.isFinite(v) && Math.abs(v - w) <= 1e-10 * (1 + Math.abs(v));
    });
  const degreeOf = (term: Node): number | undefined => {
    const ms = [
      [0.7, 0.4],
      [-0.3, 1.1],
    ].map(([a, b]) => {
      const v = at(term, { [x]: a, [y]: b });
      return Math.log2(at(term, { [x]: 2 * a, [y]: 2 * b }) / v);
    });
    const m = Math.round(ms[0]);
    return ms.every((v) => Math.abs(v - m) < 1e-9) && m >= 0 ? m : undefined;
  };
  const isPolynomial = (term: Node): boolean => {
    let ok = true;
    visit(term, (n) => {
      if (n.type === "Identifier") ok &&= n.symbol === x || n.symbol === y;
      else if (n.type === "BinaryOperator" && n.name === "Exponent") {
        const k = constantValue(n.right);
        ok &&= k !== undefined && Number.isInteger(k) && k >= 0;
      } else if (n.type === "BinaryOperator" && n.name === "Divide")
        ok &&= !dependsOn(n.right, x) && !dependsOn(n.right, y);
      else if (n.type === "FunctionCall") ok = false;
    });
    return ok;
  };
  /** F's terms, a sign in front of a sum handed to each. */
  const spread = (node: Node, minus: boolean): void => {
    if (node.type === "Negative") {
      spread(node.arg, !minus);
      return;
    }
    if (
      node.type === "BinaryOperator" &&
      (node.name === "Add" || node.name === "Subtract")
    ) {
      spread(node.left, minus);
      spread(node.right, node.name === "Subtract" ? !minus : minus);
      return;
    }
    const signed = minus ? negative(node) : node;
    (isPolynomial(node) ? poly : radial).push(signed);
  };
  spread(F, false);
  if (radial.length && !isRadial(radial.reduce((a, b) => add(a, b))))
    return undefined;
  const r = "r";
  let Vr: Node = number(0);
  if (radial.length) {
    const T = fold(
      replaceIdentifier(
        replaceIdentifier(
          radial.reduce((a, b) => add(a, b)),
          y,
          number(0)
        ),
        x,
        id(r)
      )
    );
    try {
      const I1 = antiderivative(fold(multiply(id(r), T)), r);
      const I = fold(subtract(I1, replaceIdentifier(I1, r, number(0))));
      Vr = antiderivative(tidy(divide(I, id(r))), r);
    } catch {
      return undefined;
    }
  }
  // Monomials grouped by degree, each group solved by the series above.
  const byDegree = new Map<number, Node>();
  if (poly.length) {
    const P = fold(expand(poly.reduce((a, b) => add(a, b))).node);
    for (const { term, negated } of topLevelTerms(P)) {
      const m = degreeOf(term);
      if (m === undefined) return undefined;
      const signed = negated ? negative(term) : term;
      const old = byDegree.get(m);
      byDegree.set(m, old ? add(old, signed) : signed);
    }
  }
  const laplacian = (f: Node) =>
    fold(
      add(
        differentiate(differentiate(f, x), x),
        differentiate(differentiate(f, y), y)
      )
    );
  let Qp: Node = number(0);
  for (const [m, Pm] of byDegree) {
    let alpha = Q.rational(1n, BigInt(4 * (m + 1)));
    let D = fold(Pm);
    for (let k = 0; constantValue(D) !== 0 && k <= m; k++) {
      if (k > 0)
        alpha = Q.divide(
          Q.negate(alpha),
          Q.rational(BigInt(4 * (k + 1) * (m - k + 1)))
        );
      Qp = add(
        Qp,
        multiply(multiply(numberOf(alpha), power(r2, number(k + 1))), D)
      );
      D = laplacian(D);
    }
  }
  const rho = call("sqrt", r2);
  const Vxy = rootPowers(fold(replaceIdentifier(Vr, r, rho)));
  void cfg;
  return {
    V: fold(add(Vxy, Qp)),
    radialAt: (R) => fold(replaceIdentifier(Vr, r, number(R))),
    rest: fold(Qp),
  };
}

/**
 * Steady problems on a disk or an annulus with data on the circles,
 * a(u_xx + u_yy) + bu + f = 0, by separation of variables in polar
 * coordinates. The data on each circle is a sum of Fourier modes cₙ cos nθ +
 * dₙ sin nθ; each mode separates, and the radial factor is
 *
 * - Laplace (b = 0): rⁿ on the disk (regular at 0), A rⁿ + B r⁻ⁿ on the
 *   annulus, A + B ln r for n = 0, each fixed by a 2×2 system per mode;
 * - Helmholtz (Δu + k²u = 0) on the disk: Jₙ(kr)/Jₙ(kR), or Iₙ for
 *   Δu − k²u = 0, refused when some Jₙ(kR) = 0 (k² an eigenvalue: no
 *   solution, or many);
 * - Poisson (a source): a particular solution first, poissonParticular's,
 *   and the harmonic correction to the data that remains.
 *
 * rⁿ cos nθ and rⁿ sin nθ are written as Re and Im of (x + iy)ⁿ, so the
 * answer is in the row's own x and y. Benchmark P07 is Laplace on 1 < r < 2,
 * P08 Poisson on the unit disk, P09 Helmholtz with J₂ and J₃.
 */
function polarSeparation(p: Problem): Node | undefined {
  const { E, x, t: y, circles } = p;
  if (!circles?.length || circles.length > 2 || p.g) return undefined;
  const names = U_NAMES(p);
  if (p.keys.length !== 2 || !p.keys.includes("Uxx") || !p.keys.includes("UTT"))
    return undefined;
  const coef = (k: string) => coefficient(E, k);
  const a = coef("Uxx");
  if (!freeOf(a, [...names, x, y]) || !freeOf(coef("U"), [...names, x, y]))
    return undefined;
  const av = at(a, {});
  if (!av || Math.abs(at(coef("UTT"), {}) - av) > 1e-12 * Math.abs(av))
    return undefined;
  const lambda = at(coef("U"), {}) / av;
  const F = fold(divide(negative(zeroed(E, names)), a));
  const forced = constantValue(F) !== 0;
  const [inner, outer] = [...circles].sort((c1, c2) => c1.R - c2.R);
  const annulus = circles.length === 2;
  if (annulus && Math.abs(inner.R - outer.R) < 1e-12) return undefined;
  if (lambda !== 0 && (forced || annulus)) return undefined;
  const { cfg } = p;
  const part = forced ? poissonParticular(cfg, F, x, y) : undefined;
  if (forced && !part) return undefined;
  const r2L = L`\left(${x}^{2}+${y}^{2}\right)`;
  const t = (latex: string) => template(cfg, latex);
  /** The data less the particular solution, in modes, and its constant. */
  const dataOf = (c: Circle) => {
    const rest = part?.rest;
    const modes = fourierModes((th) => {
      const xy = { [x]: c.R * Math.cos(th), [y]: c.R * Math.sin(th) };
      return at(c.h, { [c.theta]: th }) - (rest ? at(rest, xy) : 0);
    });
    const extra = part ? negative(part.radialAt(c.R)) : undefined;
    return modes && { modes, extra };
  };
  const one = dataOf(annulus ? inner : circles[0]);
  const two = annulus ? dataOf(outer) : undefined;
  if (!one || (annulus && !two)) return undefined;
  const Rq = (c: Circle) => rationalOf(c.R);
  const terms: Node[] = part ? [part.V] : [];
  const modeOf = (ms: Mode[], n: number): [Q.Rational, Q.Rational] => {
    const m = ms.find((k) => k.n === n);
    return m ? [m.c, m.d] : [Q.ZERO, Q.ZERO];
  };
  const ns = new Set([...one.modes, ...(two?.modes ?? [])].map((m) => m.n));
  if (part) ns.add(0);
  const constant = (q: Q.Rational, extra?: Node) =>
    extra ? fold(add(numberOf(q), extra)) : numberOf(q);
  if (!annulus) {
    const [c] = circles;
    const R = Rq(c);
    if (!R) return undefined;
    const k = Math.sqrt(Math.abs(lambda));
    const kq = lambda === 0 ? undefined : rationalOf(lambda);
    if (lambda !== 0) {
      if (!kq) return undefined;
      // Unique only if k² is no Dirichlet eigenvalue: Jₙ(kR) ≠ 0 for every
      // n, and Jₙ has no zero below n, so n < kR are all to look at.
      if (lambda > 0)
        for (let n = 0; n <= Math.ceil(k * c.R); n++)
          if (Math.abs(besselJ(n, k * c.R)) < 1e-9) return undefined;
    }
    const kL =
      kq &&
      L`\left(${surdLatex(Q.compare(kq, Q.ZERO) < 0 ? Q.negate(kq) : kq)}\right)`;
    const Z = lambda > 0 ? "BesselJ" : "BesselI";
    for (const n of [...ns].sort((p1, p2) => p1 - p2)) {
      const [cn, dn] = modeOf(one.modes, n);
      const [H, K] = harmonicLatex(n, x, y);
      if (n === 0 && lambda === 0) {
        terms.push(constant(cn, one.extra));
        continue;
      }
      const combo = L`\left(${Q.toLatex(cn)}\left(${H}\right)+${Q.toLatex(dn)}\left(${K}\right)\right)`;
      if (lambda === 0) {
        terms.push(t(L`\frac{${combo}}{${Q.toLatex(Q.pow(R, BigInt(n)))}}`));
        continue;
      }
      const radial = L`\frac{\operatorname{${Z}}\left(${n},${kL}\sqrt{${r2L}}\right)}{\operatorname{${Z}}\left(${n},${kL}\cdot${Q.toLatex(R)}\right)${n ? L`${r2L}^{\frac{${n}}{2}}` : ""}}`;
      terms.push(t(L`${combo}${radial}`));
    }
  } else {
    const R1 = Rq(inner);
    const R2 = Rq(outer);
    if (!R1 || !R2) return undefined;
    for (const n of [...ns].sort((p1, p2) => p1 - p2)) {
      const [c1, d1] = modeOf(one.modes, n);
      const [c2, d2] = modeOf(two!.modes, n);
      if (n === 0) {
        // A + B ln r: B = (c₂ − c₁)/ln(R₂/R₁), A = c₁ − B ln R₁.
        const v1 = constant(c1, one.extra);
        const v2 = constant(c2, two!.extra);
        const B = divide(
          subtract(v2, v1),
          call("ln", numberOf(Q.divide(R2, R1)))
        );
        const A = subtract(v1, multiply(B, call("ln", numberOf(R1))));
        terms.push(
          fold(add(A, multiply(divide(B, number(2)), call("ln", t(r2L)))))
        );
        continue;
      }
      // A Rⁿ + B R⁻ⁿ = c on each circle; rⁿ⁻ⁿ cos nθ = Re(x+iy)ⁿ/r²ⁿ.
      const N = BigInt(n);
      const [p1, m1] = [Q.pow(R1, N), Q.pow(Q.divide(Q.ONE, R1), N)];
      const [p2, m2] = [Q.pow(R2, N), Q.pow(Q.divide(Q.ONE, R2), N)];
      const det = Q.subtract(Q.multiply(p1, m2), Q.multiply(m1, p2));
      const solve = (v1: Q.Rational, v2: Q.Rational) => ({
        A: Q.divide(Q.subtract(Q.multiply(v1, m2), Q.multiply(v2, m1)), det),
        B: Q.divide(Q.subtract(Q.multiply(p1, v2), Q.multiply(p2, v1)), det),
      });
      const [H, K] = harmonicLatex(n, x, y);
      for (const [v1, v2, poly] of [
        [c1, c2, H],
        [d1, d2, K],
      ] as const) {
        if (Q.isZero(v1) && Q.isZero(v2)) continue;
        const { A, B } = solve(v1, v2);
        terms.push(
          t(
            L`\left(${poly}\right)\left(${Q.toLatex(A)}+\frac{${Q.toLatex(B)}}{${r2L}^{${n}}}\right)`
          )
        );
      }
    }
  }
  if (!terms.length) return number(0);
  return terms.reduce((s, term) => add(s, term));
}

/** u_xt = F with u on t = t₀ and on x = x₀. */
function goursat(p: Problem): Node | undefined {
  const { E, x, t, g, edge } = p;
  if (!g || !edge || p.keys.length !== 1 || p.keys[0] !== "UxT")
    return undefined;
  const a = coefficient(E, "UxT");
  if (!freeOf(a, U_NAMES(p))) return undefined;
  const F = fold(divide(negative(zeroed(E, U_NAMES(p))), a));
  let double: Node | undefined;
  if (constantValue(F) !== 0) {
    const Fs = replaceIdentifier(replaceIdentifier(F, t, id("s")), x, id("r"));
    const I1 = integrate(Fs, "s");
    const inner = fold(
      subtract(
        replaceIdentifier(I1, "s", id(t)),
        replaceIdentifier(I1, "s", number(p.t0))
      )
    );
    const I2 = integrate(inner, "r");
    double = subtract(
      replaceIdentifier(I2, "r", id(x)),
      replaceIdentifier(I2, "r", number(edge.x0))
    );
  }
  const corner = fold(replaceIdentifier(g, x, number(edge.x0)));
  const u = subtract(add(g, edge.k), corner);
  return double ? add(u, double) : u;
}

// ---- checking ------------------------------------------------------------------

/**
 * The formula after the start: u itself, or for {t = t₀: g, f} (a formula
 * whose value at t₀ is its continuous extension) the f.
 */
function afterStart(value: Node): Node {
  return value.type === "Piecewise" && value.alternate.type !== "Piecewise"
    ? value.alternate
    : value;
}

function verifies(p: Problem, value: Node): boolean {
  const { x, t } = p;
  const body = afterStart(value);
  const derivatives = new Map<string, Node>([["U", body]]);
  try {
    for (const key of p.keys) {
      let d = body;
      for (let i = 0; i < orderIn(key, "x"); i++) d = fold(differentiate(d, x));
      for (let i = 0; i < orderIn(key, "T"); i++) d = fold(differentiate(d, t));
      derivatives.set(key, d);
    }
  } catch {
    return false;
  }
  const close = (a: number, b: number, scale: number) =>
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a - b) <= 1e-7 * (1 + scale);
  for (const xv of [0.35, 0.8, 1.3, 1.9])
    for (const tau of [0.07, 0.21, 0.38]) {
      const bind: Record<string, number> = { [x]: xv, [t]: p.t0 + tau };
      let scale = 0;
      for (const [key, node] of derivatives) {
        bind[key] = at(node, bind);
        if (!Number.isFinite(bind[key])) return false;
        scale = Math.max(scale, Math.abs(bind[key]));
      }
      if (!close(at(p.E, bind), 0, scale)) return false;
    }
  for (const xv of [0.3, 0.9, 1.6, 2.1]) {
    const bind = { [x]: xv, [t]: p.t0 };
    if (p.g) {
      const want = at(p.g, bind);
      if (!close(at(value, bind), want, Math.abs(want))) return false;
    }
    if (p.h) {
      const ut = fold(differentiate(body, t));
      const want = at(p.h, bind);
      if (!close(at(ut, bind), want, Math.abs(want))) return false;
    }
  }
  if (p.edge)
    for (const tau of [0.2, 0.7]) {
      const bind = { [x]: p.edge.x0, [t]: p.t0 + tau };
      const want = at(p.edge.k, bind);
      if (!close(at(value, bind), want, Math.abs(want))) return false;
    }
  for (const { R, theta, h } of p.circles ?? [])
    for (const th of [0.3, 1.4, 2.6, 4, 5.5]) {
      const want = at(h, { [theta]: th });
      const bind = { [x]: R * Math.cos(th), [t]: R * Math.sin(th) };
      if (!close(at(value, bind), want, Math.abs(want))) return false;
    }
  return true;
}

const METHODS: [string, (p: Problem) => Node | undefined][] = [
  [
    "by the Krylov method: L applied to the data until it repeats, then the time ODEs solved exactly",
    krylov,
  ],
  ["along the characteristics", characteristics],
  ["by d'Alembert's formula", dalembert],
  ["by the heat kernel on Gaussian data", heatKernel],
  [
    "by Liouville's change of variable X = ∫dx/√a(x), which leaves constant coefficients",
    liouville,
  ],
  ["along the characteristics, solving u = g(x − c(u)t) for u", quasilinear],
  ["by a quadratic ansatz for the Hamilton–Jacobi equation", hamiltonJacobi],
  [
    "along the characteristics, their foot found by inverting X = ξ + tΦ(ξ) through Lambert's W or Cardano's formula",
    invertedCharacteristics,
  ],
  ["by the Cole–Hopf transform to the heat equation", coleHopf],
  ["by integrating u_xt twice from the two data lines", goursat],
  [
    "by separation of variables in polar coordinates: Fourier modes on the circles, rⁿ, ln r or Bessel functions across",
    polarSeparation,
  ],
];

/**
 * The exact solution of a PDE row with its data, checked against the
 * equation and the data. Throws PDEError when no method gives one.
 */
export function solvePDE(cfg: Config, rows: PDERows): PDEAnswer {
  const p = readProblem(cfg, rows);
  if (!p.g && !p.edge && !p.circles)
    throw new PDEError("add the data below the row");
  const found: { value: Node; method: string }[] = [];
  let reason: string | undefined;
  for (const [method, solve] of METHODS) {
    let value: Node | undefined;
    try {
      value = solve(p);
    } catch (error) {
      if (error instanceof PDEError) reason ??= error.message;
      continue;
    }
    if (!value) continue;
    try {
      value = tidy(value);
    } catch {
      continue;
    }
    if (verifies(p, value)) found.push({ value, method });
  }
  if (!found.length)
    throw new PDEError(reason ?? "no exact method fits this equation and data");
  const best = found.reduce((a, b) =>
    nodeCount(b.value) < nodeCount(a.value) ? b : a
  );
  return {
    value: best.value,
    latex: L`${p.u}_{exact}\left(${p.x},${p.t}\right)=${toLatex(cfg, best.value)}`,
    method: best.method,
  };
}

export const forTesting = {
  readProblem,
  methods: METHODS,
  verifies,
  tidy,
};

/** The pieces the ODE solver shares: rewriting, inverting, recognising. */
export const tools = {
  tidy,
  solveFor,
  signedAt,
  dropAbs,
  rationalOf,
  surdLatex,
  template,
  separate,
  lettersOf,
};
