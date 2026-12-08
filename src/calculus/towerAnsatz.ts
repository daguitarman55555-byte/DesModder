/**
 * Undetermined coefficients over the integrand's own functions — the
 * Risch–Norman ("parallel Risch") ansatz, bounded.
 *
 * Every function an integrand is built from — sin u, eᵘ, ln u, arctan u … —
 * has a derivative that is a rational expression in the same functions once
 * the set is closed (sin brings cos, tan brings tan², ln u brings 1/u). So the
 * integrand is a rational function of a finite "tower" x, θ₁ … θₜ, and an
 * elementary antiderivative that needs no new function is a polynomial in that
 * tower. Guessing it as Σ cᵢ·mᵢ over every monomial mᵢ up to a degree bound,
 * differentiating inside the tower and matching coefficients turns integration
 * into a linear system over ℚ. This is what answers
 * ∫(2x e^{x²+2} cos(x³+2) − 3x² e^{x²+2} sin(x³+2)) dx = e^{x²+2} cos(x³+2),
 * a product of two variable factors that neither parts nor a substitution
 * reduces.
 *
 * Soundness does not depend on the tower being algebraically independent:
 * treating sin u and cos u as unrelated letters only makes the identity found
 * stronger than needed, so any solution is a true antiderivative (on the domain
 * where the cleared denominators are nonzero). What independence would buy is
 * completeness, which this does not claim — an answer that needs
 * sin² + cos² = 1, a new logarithm, or a coefficient that is not rational is
 * simply not found, and the caller's refusal stands.
 *
 * Adapted from the derivative-basis discovery in the 2026-12-08 handoff
 * (primitive-memory/algebra.ts and basis.ts): its exact polynomial ring over
 * opaque atoms and its bounded rational elimination are kept; its candidate
 * list (pairs and x·g, x²·g, x³·g over five functions) is replaced by the full
 * monomial ansatz over the closed tower, and its taught memory and worker are
 * left out — the integrator is synchronous and every caller benefits.
 */
import {
  call,
  constantValue,
  evaluate,
  id,
  multiply,
  number,
  numericDerivative,
  power,
  add,
  divide,
  fold,
  type Node,
} from "../symbolic";
import * as Q from "./rational";

/** A tower function and its derivative rule, in the tower itself. */
const FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "cot",
  "sec",
  "csc",
  "exp",
  "ln",
  "arctan",
  "sinh",
  "cosh",
  "tanh",
]);
const MAX_ATOMS = 10;
const MAX_COLUMNS = 90;
const MAX_TERMS = 600;
const MAX_ROWS = 700;
const MAX_POWER = 12;
const BIT_LIMIT = 2048;

class Refused extends Error {}

type Poly = Map<string, Q.Rational>; // monomial key "i,j,j" → coefficient
interface Frac {
  n: Poly;
  d: Poly;
}

interface Atom {
  callee: string; // "x" for the variable
  arg: Node | undefined;
  argFrac: Frac | undefined;
  argKey?: string;
  node: Node;
  derivative?: Frac;
}

const ONE_KEY = "";

function bounded(q: Q.Rational) {
  if (q.n.toString(2).length > BIT_LIMIT || q.d.toString(2).length > BIT_LIMIT)
    throw new Refused("coefficient too large");
  return q;
}

function monomialKey(indices: number[]) {
  return indices
    .slice()
    .sort((a, b) => a - b)
    .join(",");
}
function indicesOf(key: string): number[] {
  return key === ONE_KEY ? [] : key.split(",").map(Number);
}

/** One integrand's ring: its atoms, and arithmetic over them. */
class Tower {
  atoms: Atom[] = [];
  private readonly byKey = new Map<string, number>();
  private work = 0;

  constructor(readonly variable: string) {
    this.atoms.push({
      callee: "x",
      arg: undefined,
      argFrac: undefined,
      node: id(variable),
    });
    this.byKey.set("x", 0);
  }

  private tick() {
    if (++this.work > 400000) throw new Refused("work budget");
  }

  constant(q: Q.Rational): Poly {
    return q.n === 0n ? new Map() : new Map([[ONE_KEY, q]]);
  }
  monomial(indices: number[]): Poly {
    return new Map([[monomialKey(indices), Q.ONE]]);
  }
  add(a: Poly, b: Poly): Poly {
    return this.rawAdd(a, b);
  }
  private rawAdd(a: Poly, b: Poly): Poly {
    const c = new Map(a);
    for (const [k, v] of b) {
      this.tick();
      const t = bounded(Q.add(c.get(k) ?? Q.ZERO, v));
      if (t.n === 0n) c.delete(k);
      else c.set(k, t);
    }
    if (c.size > MAX_TERMS) throw new Refused("polynomial too large");
    return c;
  }
  scale(a: Poly, q: Q.Rational): Poly {
    if (q.n === 0n) return new Map();
    return new Map([...a].map(([k, v]) => [k, bounded(Q.multiply(v, q))]));
  }
  mul(a: Poly, b: Poly): Poly {
    let c: Poly = new Map();
    for (const [i, u] of a)
      for (const [j, v] of b) {
        this.tick();
        const k = monomialKey([...indicesOf(i), ...indicesOf(j)]);
        c = this.rawAdd(c, new Map([[k, bounded(Q.multiply(u, v))]]));
      }
    return this.normal(c);
  }
  /** A monomial in normal form: sec² as a column is 1 + tan². */
  normalMonomial(indices: number[]): Poly {
    return this.normal(this.monomial(indices));
  }
  fracAdd(a: Frac, b: Frac): Frac {
    if (polyKey(a.d) === polyKey(b.d)) return { n: this.add(a.n, b.n), d: a.d };
    return {
      n: this.add(this.mul(a.n, b.d), this.mul(b.n, a.d)),
      d: this.mul(a.d, b.d),
    };
  }
  fracMul(a: Frac, b: Frac): Frac {
    return { n: this.mul(a.n, b.n), d: this.mul(a.d, b.d) };
  }
  lift(p: Poly): Frac {
    return { n: p, d: this.constant(Q.ONE) };
  }

  /** The atom f(arg), registered once per (f, arg). */
  atom(callee: string, arg: Node): Poly {
    return this.monomial([this.register(callee, arg, this.read(arg))]);
  }

  /** The atom with an already-read argument, as an index. */
  private register(callee: string, arg: Node, argFrac: Frac): number {
    const argKey = fracKey(argFrac);
    const key = callee + "(" + argKey + ")";
    let index = this.byKey.get(key);
    if (index === undefined) {
      if (this.atoms.length >= MAX_ATOMS)
        throw new Refused("too many functions");
      index = this.atoms.length;
      this.atoms.push({
        callee,
        arg,
        argFrac,
        argKey,
        node: call(callee, arg),
      });
      this.byKey.set(key, index);
    }
    return index;
  }

  /** The same argument's `callee`, for a relation that needs it. */
  private partner(index: number, callee: string): number {
    const a = this.atoms[index];
    return this.register(callee, a.arg!, a.argFrac!);
  }

  /**
   * One rewrite by a true identity among atoms of one argument, or undefined.
   * Squares go to the partner (sin² → 1 − cos², sec² → 1 + tan²,
   * csc² → 1 + cot², cosh² → 1 + sinh²) and reciprocal pairs cancel
   * (sin·csc = cos·sec = tan·cot = 1). Without these, sec² from the
   * integrand and 1 + tan² from the ansatz's derivative are different
   * letters and nothing matches; with them, both reduce to one normal form.
   * Every rule is an identity, so an answer stays sound whether or not the
   * rewriting is complete.
   */
  private rewrite(indices: number[]): Poly | undefined {
    const SQUARE: Record<string, [string, bigint]> = {
      sin: ["cos", -1n],
      sec: ["tan", 1n],
      csc: ["cot", 1n],
      cosh: ["sinh", 1n],
    };
    const RECIPROCAL: Record<string, string> = {
      sin: "csc",
      cos: "sec",
      tan: "cot",
    };
    for (const i of new Set(indices)) {
      const { callee, argKey } = this.atoms[i];
      const square = SQUARE[callee];
      if (square && indices.filter((j) => j === i).length >= 2) {
        const rest = without(indices, [i, i])!;
        const p = this.partner(i, square[0]);
        // rest · (1 ± partner²)
        return this.rawAdd(
          this.monomial(rest),
          this.scale(this.monomial([...rest, p, p]), Q.rational(square[1]))
        );
      }
      const other = RECIPROCAL[callee];
      if (other) {
        const j = indices.find(
          (k) =>
            this.atoms[k].callee === other && this.atoms[k].argKey === argKey
        );
        if (j !== undefined) return this.monomial(without(indices, [i, j])!);
      }
    }
    return undefined;
  }

  /** `p` with every rewrite applied until none applies. */
  private normal(p: Poly): Poly {
    let out = p;
    for (let round = 0; round < 64; round++) {
      let changed = false;
      for (const [key, c] of out) {
        const replaced = this.rewrite(indicesOf(key));
        if (!replaced) continue;
        const rest = new Map(out);
        rest.delete(key);
        out = this.rawAdd(rest, this.scale(replaced, c));
        changed = true;
        break;
      }
      if (!changed) return out;
    }
    throw new Refused("rewriting did not settle");
  }

  /** A node as a fraction of tower polynomials, or Refused. */
  read(node: Node): Frac {
    this.tick();
    const c = constantValue(node);
    if (c !== undefined) {
      const q = Q.fromNumber(c);
      if (!q) throw new Refused("inexact constant");
      return this.lift(this.constant(q));
    }
    switch (node.type) {
      case "Identifier":
        if (node.symbol === this.variable) return this.lift(this.monomial([0]));
        throw new Refused("a letter other than the variable");
      case "Negative": {
        const a = this.read(node.arg);
        return { n: this.scale(a.n, Q.negate(Q.ONE)), d: a.d };
      }
      case "FunctionCall": {
        const name = node.callee.symbol;
        if (node.args.length !== 1 || !FUNCTIONS.has(name))
          throw new Refused("a function outside the tower");
        return this.lift(this.atom(name, node.args[0]));
      }
      case "BinaryOperator": {
        if (node.name === "Exponent") {
          if (node.left.type === "Identifier" && node.left.symbol === "e")
            return this.lift(this.atom("exp", node.right));
          const k = constantValue(node.right);
          if (
            k === undefined ||
            !Number.isInteger(k) ||
            Math.abs(k) > MAX_POWER
          )
            throw new Refused("a power that is not a small integer");
          const base = this.read(node.left);
          let r = this.lift(this.constant(Q.ONE));
          for (let i = 0; i < Math.abs(k); i++) r = this.fracMul(r, base);
          if (k < 0) {
            if (!r.n.size) throw new Refused("zero to a negative power");
            r = { n: r.d, d: r.n };
          }
          return r;
        }
        const a = this.read(node.left);
        const b = this.read(node.right);
        switch (node.name) {
          case "Add":
            return this.fracAdd(a, b);
          case "Subtract":
            return this.fracAdd(a, {
              n: this.scale(b.n, Q.negate(Q.ONE)),
              d: b.d,
            });
          case "Multiply":
            return this.fracMul(a, b);
          case "Divide":
            if (!b.n.size) throw new Refused("division by zero");
            return this.fracMul(a, { n: b.d, d: b.n });
        }
      }
    }
    throw new Refused("a node outside the tower");
  }

  /** d/dx of a fraction, by the quotient rule over atom derivatives. */
  derive(f: Frac): Frac {
    const dn = this.derivePoly(f.n);
    const dd = this.derivePoly(f.d);
    // (n/d)' = (n'd − nd')/d², over fractions n', d' that carry their own
    // denominators.
    const top = this.fracAdd(this.fracMul(dn, this.lift(f.d)), {
      n: this.scale(this.mul(f.n, dd.n), Q.negate(Q.ONE)),
      d: dd.d,
    });
    return { n: top.n, d: this.mul(top.d, this.mul(f.d, f.d)) };
  }

  derivePoly(p: Poly): Frac {
    let out: Frac = this.lift(new Map());
    for (const [key, coefficient] of p) {
      const indices = indicesOf(key);
      for (let i = 0; i < indices.length; i++) {
        const rest = indices.filter((_, j) => j !== i);
        const da = this.atomDerivative(indices[i]);
        const term = this.fracMul(
          {
            n: this.scale(this.monomial(rest), coefficient),
            d: this.constant(Q.ONE),
          },
          da
        );
        out = this.fracAdd(out, term);
      }
    }
    return out;
  }

  /** The closed-tower derivative rule, chained through the argument. */
  atomDerivative(index: number): Frac {
    const atom = this.atoms[index];
    if (atom.derivative) return atom.derivative;
    if (atom.callee === "x") {
      atom.derivative = this.lift(this.constant(Q.ONE));
      return atom.derivative;
    }
    const arg = atom.arg!;
    const du = this.derive(atom.argFrac!);
    const self = this.monomial([index]);
    const one = this.constant(Q.ONE);
    const minus = (p: Poly) => this.scale(p, Q.negate(Q.ONE));
    let outer: Frac;
    switch (atom.callee) {
      case "sin":
        outer = this.lift(this.atom("cos", arg));
        break;
      case "cos":
        outer = this.lift(minus(this.atom("sin", arg)));
        break;
      case "sinh":
        outer = this.lift(this.atom("cosh", arg));
        break;
      case "cosh":
        outer = this.lift(this.atom("sinh", arg));
        break;
      case "exp":
        outer = this.lift(self);
        break;
      case "tan":
        outer = this.lift(this.add(one, this.mul(self, self)));
        break;
      case "cot":
        outer = this.lift(minus(this.add(one, this.mul(self, self))));
        break;
      case "sec":
        outer = this.lift(this.mul(self, this.atom("tan", arg)));
        break;
      case "csc":
        outer = this.lift(minus(this.mul(self, this.atom("cot", arg))));
        break;
      case "tanh":
        outer = this.lift(this.add(one, minus(this.mul(self, self))));
        break;
      case "ln":
        outer = { n: atom.argFrac!.d, d: atom.argFrac!.n };
        break;
      case "arctan": {
        const u = atom.argFrac!;
        // 1/(1 + u²) = d²/(d² + n²)
        outer = {
          n: this.mul(u.d, u.d),
          d: this.add(this.mul(u.d, u.d), this.mul(u.n, u.n)),
        };
        break;
      }
      default:
        throw new Refused("no derivative rule");
    }
    atom.derivative = this.fracMul(outer, du);
    return atom.derivative;
  }
}

function polyKey(p: Poly) {
  return JSON.stringify(
    [...p]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => [k, v.n.toString(), v.d.toString()])
  );
}
/** A key for an argument; a constant denominator is divided out first. */
function fracKey(f: Frac) {
  if (f.d.size === 1 && f.d.has(ONE_KEY)) {
    const c = f.d.get(ONE_KEY)!;
    return polyKey(new Map([...f.n].map(([k, v]) => [k, Q.divide(v, c)])));
  }
  return polyKey(f.n) + "/" + polyKey(f.d);
}

/** `small` ⊆ `big` as multisets of atom indices; the difference, or undefined. */
function without(big: number[], small: number[]): number[] | undefined {
  const rest = big.slice();
  for (const i of small) {
    const at = rest.indexOf(i);
    if (at < 0) return undefined;
    rest.splice(at, 1);
  }
  return rest;
}

/**
 * The monomials P whose derivative can produce a monomial of `p`: the product
 * rule turns P into terms P/θ · (a monomial of θ′), so each monomial T of the
 * integrand comes from T ÷ μ · θ for an atom θ and a monomial μ of θ′'s
 * numerator dividing T (θ = x, with x′ = 1, gives T·x). This is the support
 * of the ansatz, generated instead of enumerated: the full set of monomials
 * up to the integrand's degree runs to hundreds once chain-rule factors such
 * as cos x in (sin x)′ are counted, and almost all of them can never appear.
 */
function preimages(t: Tower, p: Poly, into: Map<string, number[]>) {
  for (const key of p.keys()) {
    const T = indicesOf(key);
    const add = (m: number[]) => {
      if (m.length) into.set(monomialKey(m), m);
    };
    add([...T, 0]);
    for (let i = 1; i < t.atoms.length; i++)
      for (const mu of t.atomDerivative(i).n.keys()) {
        const rest = without(T, indicesOf(mu));
        if (rest) add([...rest, i]);
      }
  }
}

/** Exact reduced row echelon solve; free unknowns are set to zero. */
function solve(
  A: Q.Rational[][],
  b: Q.Rational[],
  columns: number
): Q.Rational[] | undefined {
  const M = A.map((r, i) => [...r, b[i]]);
  const pivots: number[] = [];
  let row = 0;
  let ops = 0;
  for (let col = 0; col < columns && row < M.length; col++) {
    const pivot = M.findIndex((r, i) => i >= row && r[col].n !== 0n);
    if (pivot < 0) continue;
    [M[row], M[pivot]] = [M[pivot], M[row]];
    const d = M[row][col];
    for (let j = col; j <= columns; j++)
      M[row][j] = bounded(Q.divide(M[row][j], d));
    for (let i = 0; i < M.length; i++)
      if (i !== row && M[i][col].n !== 0n) {
        const c = M[i][col];
        for (let j = col; j <= columns; j++) {
          if (++ops > 2_000_000) throw new Refused("elimination budget");
          M[i][j] = bounded(Q.subtract(M[i][j], Q.multiply(c, M[row][j])));
        }
      }
    pivots.push(col);
    row++;
  }
  for (const r of M)
    if (r.slice(0, columns).every((c) => c.n === 0n) && r[columns].n !== 0n)
      return undefined;
  const result = Array.from({ length: columns }, () => Q.ZERO);
  pivots.forEach((col, i) => (result[col] = M[i][columns]));
  return result;
}

function coefficientNode(q: Q.Rational): Node {
  const limit = BigInt(Number.MAX_SAFE_INTEGER);
  if (q.n > limit || q.n < -limit || q.d > limit)
    throw new Refused("coefficient too large to write");
  const n = number(Number(q.n));
  return q.d === 1n ? n : divide(n, number(Number(q.d)));
}

function monomialNode(t: Tower, indices: number[]): Node {
  const counts = new Map<number, number>();
  for (const i of indices) counts.set(i, (counts.get(i) ?? 0) + 1);
  let out: Node | undefined;
  for (const [i, k] of counts) {
    const base = t.atoms[i].node;
    const f = k === 1 ? base : power(base, number(k));
    out = out === undefined ? f : multiply(out, f);
  }
  return out ?? number(1);
}

/** Whether `answer`′ = `integrand` at sample points, independently of the ring. */
function checks(integrand: Node, answer: Node, variable: string) {
  let compared = 0;
  for (const at of [0.17, 0.43, 0.71, 1.13, 1.37, 2.29, -0.37, -0.89]) {
    const want = evaluate(integrand, { [variable]: at });
    const got = numericDerivative(answer, variable, { [variable]: at });
    // Beside a pole a central difference means nothing; such points are
    // skipped, not counted, and too few left fails the check.
    if (!Number.isFinite(want) || !Number.isFinite(got)) continue;
    if (Math.abs(want) > 1e4) continue;
    if (Math.abs(want - got) > 1e-5 * Math.max(1, Math.abs(want))) return false;
    compared++;
  }
  return compared >= 3;
}

/**
 * ∫ integrand d(variable) as a polynomial in the integrand's closed function
 * tower, or undefined when there is none within the bounds.
 */
export function towerAnsatz(
  integrand: Node,
  variable: string
): Node | undefined {
  try {
    const t = new Tower(variable);
    const target = t.read(integrand);
    // Close the tower: every atom's derivative is registered, which brings in
    // the partners (cos for sin) before the ansatz is chosen.
    for (let i = 0; i < t.atoms.length; i++) t.atomDerivative(i);
    if (t.atoms.length === 1) return undefined; // a rational function: not ours
    // Round one inverts the product rule on the integrand; round two on the
    // derivatives of round one, for the terms that must cancel between them
    // (x e^{x}: e^{x}x′ from x e^{x} is cancelled by the derivative of e^{x}).
    const support = new Map<string, number[]>();
    preimages(t, target.n, support);
    if (support.size > MAX_COLUMNS) return undefined;
    const first = [...support.values()];
    const second = new Map<string, number[]>();
    for (const m of first) preimages(t, t.derivePoly(t.monomial(m)).n, second);
    for (const [k, m] of second) {
      if (support.size >= MAX_COLUMNS) break;
      support.set(k, m);
    }
    const columns = [...support.values()];
    const derivatives = columns.map((m) => t.derivePoly(t.normalMonomial(m)));
    // Clear denominators: equality of fractions is equality of numerators
    // over the product of the distinct denominators.
    const fractions = [target, ...derivatives];
    const denominators = new Map<string, Poly>();
    for (const f of fractions) denominators.set(polyKey(f.d), f.d);
    if (denominators.size > 6) return undefined;
    const numerators = fractions.map((f) => {
      let p = f.n;
      const own = polyKey(f.d);
      for (const [k, d] of denominators) if (k !== own) p = t.mul(p, d);
      return p;
    });
    const keys = [...new Set(numerators.flatMap((p) => [...p.keys()]))];
    if (keys.length > MAX_ROWS) return undefined;
    const A = keys.map((k) =>
      numerators.slice(1).map((p) => p.get(k) ?? Q.ZERO)
    );
    const b = keys.map((k) => numerators[0].get(k) ?? Q.ZERO);
    const coefficients = solve(A, b, columns.length);
    if (!coefficients) return undefined;
    let answer: Node | undefined;
    coefficients.forEach((c, i) => {
      if (c.n === 0n) return;
      const term = Q.isOne(c)
        ? monomialNode(t, columns[i])
        : multiply(coefficientNode(c), monomialNode(t, columns[i]));
      answer = answer === undefined ? term : add(answer, term);
    });
    if (answer === undefined) return undefined;
    const folded = fold(answer);
    return checks(integrand, folded, variable) ? folded : undefined;
  } catch (error) {
    // A fallback after every rule has refused: whatever stops it — a bound,
    // or a shape the evaluator cannot sample — leaves that refusal standing.
    if (error instanceof Error) return undefined;
    throw error;
  }
}
