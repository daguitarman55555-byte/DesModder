/**
 * Derivatives of any order.
 *
 * Differentiating a tree again and again does not scale: the product and
 * quotient rules copy their operands, nothing collects like terms, and
 * measured 2026-12-07 the eighth derivative of √x printed to 370 000
 * characters, the twelfth of eˣ sin x overflowed the stack, and tan x
 * passed 400 000 characters by the fifteenth.
 *
 * Here an expression is a sum of monomials c·K₁^{e₁}·K₂^{e₂}… over
 * kernels: x, a constant, eᵘ, aᵘ, f(u) for a named f, or a sum P raised to
 * a rational power. The set is closed under differentiation (sin u gives
 * cos u·u′, (1+x²)^{−1} gives −2x(1+x²)^{−2}, tan u gives sec²u·u′, sec u
 * gives sec u tan u·u′), so every derivative is again such a sum, and like
 * monomials merge at each step. The size then grows with the number of
 * distinct monomials, not with the number of times the rules were applied.
 *
 * Coefficients are exact rationals; a constant that is not one (π, ln 3)
 * is a kernel whose derivative is 0.
 */
import * as Q from "./rational";
import { asQPoly } from "./expRational";
import {
  call,
  dependsOn,
  fold,
  id,
  number,
  toLatex,
  type Node,
} from "../symbolic";
import { buildConfig } from "../../text-mode-core";

type Rational = Q.Rational;

type Kernel =
  | { kind: "x" }
  | { kind: "const"; node: Node }
  | { kind: "exp"; arg: Poly }
  /** a^{u} for a constant a > 0 other than e. */
  | { kind: "cpow"; base: Node; arg: Poly }
  | { kind: "fn"; name: string; arg: Poly }
  /** A sum that is not a single monomial, so it is raised as a whole. */
  | { kind: "base"; poly: Poly };

interface Term {
  coeff: Rational;
  /** Kernel index → exponent; never a zero exponent. */
  powers: Map<number, Rational>;
}

/** Monomial key → term. */
export type Poly = Map<string, Term>;

export class Unsupported extends Error {}

const KEY_CFG = buildConfig({});

/** Every kernel met, numbered, with its derivative once worked out. */
class Ring {
  readonly kernels: Kernel[] = [];
  private readonly index = new Map<string, number>();
  private readonly derivatives = new Map<number, Poly>();

  constructor(readonly variable: string) {}

  kernel(k: Kernel): number {
    const key = this.kernelKey(k);
    let i = this.index.get(key);
    if (i === undefined) {
      i = this.kernels.length;
      this.kernels.push(k);
      this.index.set(key, i);
    }
    return i;
  }

  private kernelKey(k: Kernel): string {
    switch (k.kind) {
      case "x":
        return "x";
      case "const":
        return `c:${toLatex(KEY_CFG, k.node)}`;
      case "exp":
        return `e(${polyKey(k.arg)})`;
      case "cpow":
        return `p:${toLatex(KEY_CFG, k.base)}(${polyKey(k.arg)})`;
      case "fn":
        return `f:${k.name}(${polyKey(k.arg)})`;
      case "base":
        return `b(${polyKey(k.poly)})`;
    }
  }

  // ---- building -----------------------------------------------------------

  constant(q: Rational): Poly {
    return Q.isZero(q) ? new Map() : single({ coeff: q, powers: new Map() });
  }

  of(k: Kernel, exponent: Rational = Q.ONE): Poly {
    return single({
      coeff: Q.ONE,
      powers: new Map([[this.kernel(k), exponent]]),
    });
  }

  /** P^r: exponents multiplied for a monomial, the sum kept whole otherwise. */
  power(p: Poly, r: Rational): Poly {
    if (Q.isZero(r)) return this.constant(Q.ONE);
    if (p.size === 0) {
      if (Q.isNegative(r)) throw new Unsupported("Division by zero.");
      return new Map();
    }
    const [first] = p.values();
    // (x²)^{1/2} is |x|, not x: exponents multiply only where no even power
    // meets a root.
    const evenUnderRoot =
      !Q.isInteger(r) &&
      p.size === 1 &&
      [...first.powers.values()].some((e) => e.n % 2n === 0n);
    if (p.size === 1 && !evenUnderRoot) {
      const [t] = p.values();
      const coeff = Q.isInteger(r) ? Q.pow(t.coeff, r.n) : undefined;
      if (coeff !== undefined || Q.isOne(t.coeff)) {
        const powers = new Map<number, Rational>();
        for (const [k, e] of t.powers) powers.set(k, Q.multiply(e, r));
        return single({ coeff: coeff ?? Q.ONE, powers });
      }
      // (c·m)^r with c^r irrational: c^r is a constant kernel.
      const rest = this.power(single({ coeff: Q.ONE, powers: t.powers }), r);
      const c = this.of({
        kind: "const",
        node: binop("Exponent", rationalNode(t.coeff), rationalNode(r)),
      });
      return mul(c, rest);
    }
    if (Q.isInteger(r) && r.n > 0n && r.n <= 12n) {
      let out = this.constant(Q.ONE);
      for (let i = 0n; i < r.n; i++) out = mul(out, p);
      return out;
    }
    return this.of({ kind: "base", poly: p }, r);
  }

  /** A tree as a sum of monomials; Unsupported for what has no place here. */
  from(node: Node): Poly {
    const v = this.variable;
    if (!dependsOn(node, v)) {
      if (node.type === "Constant") {
        const q = Q.fromNumber(node.value);
        if (q !== undefined) return this.constant(q);
      }
      if (node.type === "Negative")
        return scale(this.from(node.arg), Q.rational(-1n));
      const folded = fold(node);
      if (folded.type === "Constant") {
        const q = Q.fromNumber(folded.value);
        if (q !== undefined) return this.constant(q);
      }
      return this.of({ kind: "const", node: folded });
    }
    switch (node.type) {
      case "Identifier":
        return this.of({ kind: "x" });
      case "Negative":
        return scale(this.from(node.arg), Q.rational(-1n));
      case "Seq":
        if (node.args.length === 1) return this.from(node.args[0]);
        break;
      case "Norm":
        return this.fn("abs", this.from(node.arg));
      case "BinaryOperator": {
        const { left, right } = node;
        switch (node.name) {
          case "Add":
            return plus(this.from(left), this.from(right));
          case "Subtract":
            return plus(
              this.from(left),
              scale(this.from(right), Q.rational(-1n))
            );
          case "Multiply":
          case "CrossMultiply":
            return mul(this.from(left), this.from(right));
          case "Divide":
            return mul(
              this.from(left),
              this.power(this.from(right), Q.rational(-1n))
            );
          case "Exponent":
            return this.exponent(left, right);
        }
        break;
      }
      case "FunctionCall": {
        const name = node.callee.symbol;
        const { args } = node;
        if (args.length === 2 && name === "logbase")
          return mul(
            this.fn("ln", this.from(args[0])),
            this.power(this.from(call("ln", args[1])), Q.rational(-1n))
          );
        if (args.length === 2 && name === "nthroot") {
          const n = fold(args[1]);
          const q = n.type === "Constant" ? Q.fromNumber(n.value) : undefined;
          if (q === undefined) break;
          return this.power(this.from(args[0]), Q.divide(Q.ONE, q));
        }
        if (args.length !== 1) break;
        const u = this.from(args[0]);
        if (name === "sqrt") return this.power(u, Q.rational(1n, 2n));
        if (name === "exp") return this.exp(u);
        if (name in RULES) return this.fn(name, u);
        break;
      }
    }
    throw new Unsupported(`This cannot be differentiated to any order yet.`);
  }

  private exponent(left: Node, right: Node): Poly {
    const v = this.variable;
    if (left.type === "Identifier" && left.symbol === "e")
      return this.exp(this.from(right));
    if (!dependsOn(right, v)) {
      const r = fold(right);
      const q =
        r.type === "Constant" ? Q.fromNumber(r.value) : rationalOfNode(r);
      if (q !== undefined) return this.power(this.from(left), q);
      // x^π: e^{π ln x}.
      return this.exp(mul(this.from(r), this.fn("ln", this.from(left))));
    }
    if (!dependsOn(left, v)) {
      const arg = this.from(right);
      if (arg.size === 0) return this.constant(Q.ONE);
      return this.of({ kind: "cpow", base: fold(left), arg });
    }
    // u^v = e^{v ln u}.
    return this.exp(mul(this.from(right), this.fn("ln", this.from(left))));
  }

  exp(u: Poly): Poly {
    if (u.size === 0) return this.constant(Q.ONE);
    return this.of({ kind: "exp", arg: u });
  }

  fn(name: string, u: Poly): Poly {
    return this.of({ kind: "fn", name, arg: u });
  }

  // ---- differentiating -----------------------------------------------------

  derivative(p: Poly): Poly {
    let out: Poly = new Map();
    for (const t of p.values()) {
      for (const [k, e] of t.powers) {
        const dk = this.kernelDerivative(k);
        if (dk.size === 0) continue;
        const rest = new Map(t.powers);
        const lowered = Q.subtract(e, Q.ONE);
        if (Q.isZero(lowered)) rest.delete(k);
        else rest.set(k, lowered);
        const front = single({ coeff: Q.multiply(t.coeff, e), powers: rest });
        out = plus(out, mul(front, dk));
      }
    }
    return this.expandBases(out);
  }

  /**
   * A sum raised to a positive whole power, multiplied out: 8x² − 2(x²+1)
   * is 6x² − 2 only once (x²+1) is opened, and the next derivative is
   * smaller for it.
   */
  private expandBases(p: Poly): Poly {
    let out: Poly = new Map();
    for (const t of p.values()) {
      let term: Poly = single({ coeff: t.coeff, powers: new Map() });
      for (const [k, e] of t.powers) {
        const kernel = this.kernels[k];
        if (
          kernel.kind === "base" &&
          Q.isInteger(e) &&
          e.n > 0n &&
          e.n <= 12n
        ) {
          for (let i = 0n; i < e.n; i++) term = mul(term, kernel.poly);
        } else
          term = mul(term, single({ coeff: Q.ONE, powers: new Map([[k, e]]) }));
      }
      out = plus(out, term);
    }
    return out;
  }

  private kernelDerivative(i: number): Poly {
    const known = this.derivatives.get(i);
    if (known) return known;
    const k = this.kernels[i];
    let d: Poly;
    switch (k.kind) {
      case "x":
        d = this.constant(Q.ONE);
        break;
      case "const":
        d = new Map();
        break;
      case "exp":
        d = mul(this.of(k), this.derivative(k.arg));
        break;
      case "cpow":
        d = mul(
          mul(this.of(k), this.of({ kind: "const", node: call("ln", k.base) })),
          this.derivative(k.arg)
        );
        break;
      case "base":
        d = this.derivative(k.poly);
        break;
      case "fn": {
        const rule = RULES[k.name];
        const outer = rule(this, k.arg);
        d = outer.size === 0 ? outer : mul(outer, this.derivative(k.arg));
        break;
      }
    }
    this.derivatives.set(i, d);
    return d;
  }

  // ---- back to a tree --------------------------------------------------------

  toNode(p: Poly): Node {
    if (p.size === 0) return number(0);
    const terms = [...p.values()];
    // What every term shares, factored out: e^{x}(x + 30), not
    // xe^{x} + 30e^{x}; (1+x²)^{−3}(…) for a quotient.
    const common = new Map<number, Rational>();
    for (const [k, e] of terms[0].powers) {
      let least = e;
      let everywhere = true;
      for (const t of terms.slice(1)) {
        const f = t.powers.get(k);
        if (f === undefined) {
          everywhere = false;
          break;
        }
        if (Q.compare(f, least) < 0) least = f;
      }
      if (everywhere && terms.length > 1) common.set(k, least);
    }
    let factored: Poly = new Map();
    for (const t of terms) {
      const powers = new Map(t.powers);
      for (const [k, e] of common) {
        const left = Q.subtract(powers.get(k)!, e);
        if (Q.isZero(left)) powers.delete(k);
        else powers.set(k, left);
      }
      factored = plus(factored, single({ coeff: t.coeff, powers }));
    }
    // Over a common denominator the leftover (x²+1)ᵏ are multiplied out:
    // 24 − 240x² + 120x⁴, not 384x⁴ − 288x²(x²+1) + 24(x²+1)².
    const inner = [...this.expandBases(factored).values()];
    // Highest power of x first, as a polynomial is written.
    const xIndex = this.kernels.findIndex((k) => k.kind === "x");
    const degree = (t: Term) =>
      xIndex < 0 ? 0 : Q.toNumber(t.powers.get(xIndex) ?? Q.ZERO);
    inner.sort((a, b) => degree(b) - degree(a));
    // A positive term first, so the sum does not open with a minus.
    const lead = inner.findIndex((t) => !Q.isNegative(t.coeff));
    if (lead > 0) inner.unshift(...inner.splice(lead, 1));
    let sum: Node | undefined;
    for (const t of inner) {
      const negative = Q.isNegative(t.coeff);
      const body = this.monomial(
        negative ? Q.negate(t.coeff) : t.coeff,
        t.powers
      );
      sum =
        sum === undefined
          ? negative
            ? { type: "Negative", arg: body }
            : body
          : binop(negative ? "Subtract" : "Add", sum, body);
    }
    if (common.size === 0) return sum!;
    if (inner.length === 1) {
      const powers = new Map(inner[0].powers);
      for (const [k, e] of common) powers.set(k, e);
      return this.monomial(inner[0].coeff, powers);
    }
    // (above · sum) / below, one fraction: the shared positive powers in
    // front, the shared negative ones underneath.
    const above = new Map([...common].filter(([, e]) => !Q.isNegative(e)));
    const below = new Map(
      [...common]
        .filter(([, e]) => Q.isNegative(e))
        .map(([k, e]) => [k, Q.negate(e)] as [number, Rational])
    );
    const top = above.size ? mulNodes(this.monomial(Q.ONE, above), sum!) : sum!;
    return below.size ? binop("Divide", top, this.monomial(Q.ONE, below)) : top;
  }

  private monomial(coeff: Rational, powers: Map<number, Rational>): Node {
    const top: Node[] = [];
    const bottom: Node[] = [];
    const entries = [...powers].sort(
      ([a], [b]) => this.order(a) - this.order(b)
    );
    for (const [k, e] of entries) {
      const negative = Q.isNegative(e);
      const size = negative ? Q.negate(e) : e;
      (negative ? bottom : top).push(this.raised(k, size));
    }
    const num = coeff.n < 0n ? -coeff.n : coeff.n;
    const den = coeff.d;
    if (num !== 1n || top.length === 0) top.unshift(number(Number(num)));
    if (den !== 1n) bottom.unshift(number(Number(den)));
    const product = (nodes: Node[]) => nodes.reduce((a, b) => mulNodes(a, b));
    const above = product(top);
    return bottom.length ? binop("Divide", above, product(bottom)) : above;
  }

  /** Constants first, then x, then the rest, as a product is written. */
  private order(k: number): number {
    const { kind } = this.kernels[k];
    return kind === "const" ? 0 : kind === "x" ? 1 : 2 + k / 1e6;
  }

  private raised(k: number, e: Rational): Node {
    const kernel = this.kernels[k];
    const base = this.kernelNode(kernel);
    if (Q.isOne(e)) return base;
    if (e.n === 1n && e.d === 2n) return call("sqrt", base);
    if (kernel.kind === "fn" && Q.isInteger(e))
      // sin²x is written sin(x)², which the emitter reads as (sin x)².
      return binop("Exponent", base, number(Number(e.n)));
    return binop("Exponent", base, rationalNode(e));
  }

  private kernelNode(k: Kernel): Node {
    switch (k.kind) {
      case "x":
        return id(this.variable);
      case "const":
        return k.node;
      case "exp":
        return binop("Exponent", id("e"), this.toNode(k.arg));
      case "cpow":
        return binop("Exponent", k.base, this.toNode(k.arg));
      case "fn":
        return call(k.name, this.toNode(k.arg));
      case "base":
        // The emitter brackets a sum under a power or in a product itself.
        return this.toNode(k.poly);
    }
  }
}

/** f′(u) as a sum of monomials, for each named function. */
const RULES: Record<string, (r: Ring, u: Poly) => Poly> = {
  sin: (r, u) => r.fn("cos", u),
  cos: (r, u) => neg(r.fn("sin", u)),
  tan: (r, u) => r.power(r.fn("sec", u), Q.rational(2n)),
  sec: (r, u) => mul(r.fn("sec", u), r.fn("tan", u)),
  csc: (r, u) => neg(mul(r.fn("csc", u), r.fn("cot", u))),
  cot: (r, u) => neg(r.power(r.fn("csc", u), Q.rational(2n))),
  sinh: (r, u) => r.fn("cosh", u),
  cosh: (r, u) => r.fn("sinh", u),
  tanh: (r, u) => r.power(r.fn("sech", u), Q.rational(2n)),
  sech: (r, u) => neg(mul(r.fn("sech", u), r.fn("tanh", u))),
  csch: (r, u) => neg(mul(r.fn("csch", u), r.fn("coth", u))),
  coth: (r, u) => neg(r.power(r.fn("csch", u), Q.rational(2n))),
  ln: (r, u) => r.power(u, Q.rational(-1n)),
  log: (r, u) =>
    mul(
      r.power(u, Q.rational(-1n)),
      r.of({ kind: "const", node: call("ln", number(10)) }, Q.rational(-1n))
    ),
  arcsin: (r, u) => r.power(oneMinusSquare(r, u), Q.rational(-1n, 2n)),
  arccos: (r, u) => neg(r.power(oneMinusSquare(r, u), Q.rational(-1n, 2n))),
  arctan: (r, u) => r.power(onePlusSquare(r, u), Q.rational(-1n)),
  arccot: (r, u) => neg(r.power(onePlusSquare(r, u), Q.rational(-1n))),
  arcsinh: (r, u) => r.power(onePlusSquare(r, u), Q.rational(-1n, 2n)),
  arccosh: (r, u) =>
    r.power(plus(mul(u, u), r.constant(Q.rational(-1n))), Q.rational(-1n, 2n)),
  arctanh: (r, u) => r.power(oneMinusSquare(r, u), Q.rational(-1n)),
  arcsec: (r, u) =>
    mul(
      r.power(r.fn("abs", u), Q.rational(-1n)),
      r.power(plus(mul(u, u), r.constant(Q.rational(-1n))), Q.rational(-1n, 2n))
    ),
  arccsc: (r, u) =>
    neg(
      mul(
        r.power(r.fn("abs", u), Q.rational(-1n)),
        r.power(
          plus(mul(u, u), r.constant(Q.rational(-1n))),
          Q.rational(-1n, 2n)
        )
      )
    ),
  abs: (r, u) => r.fn("sign", u),
  sign: () => new Map(),
  floor: () => new Map(),
  ceil: () => new Map(),
  erf: (r, u) => mul(twoOverRootPi(r), r.exp(neg(mul(u, u)))),
  erfc: (r, u) => neg(mul(twoOverRootPi(r), r.exp(neg(mul(u, u))))),
  erfi: (r, u) => mul(twoOverRootPi(r), r.exp(mul(u, u))),
  Si: (r, u) => mul(r.fn("sin", u), r.power(u, Q.rational(-1n))),
  Ci: (r, u) => mul(r.fn("cos", u), r.power(u, Q.rational(-1n))),
  Shi: (r, u) => mul(r.fn("sinh", u), r.power(u, Q.rational(-1n))),
  Chi: (r, u) => mul(r.fn("cosh", u), r.power(u, Q.rational(-1n))),
  Ei: (r, u) => mul(r.exp(u), r.power(u, Q.rational(-1n))),
  li: (r, u) => r.power(r.fn("ln", u), Q.rational(-1n)),
};

const twoOverRootPi = (r: Ring) =>
  r.of({
    kind: "const",
    node: binop("Divide", number(2), call("sqrt", id("pi"))),
  });
const oneMinusSquare = (r: Ring, u: Poly) =>
  plus(r.constant(Q.ONE), neg(mul(u, u)));
const onePlusSquare = (r: Ring, u: Poly) => plus(r.constant(Q.ONE), mul(u, u));

// ---- polynomial arithmetic ------------------------------------------------------

function termKey(powers: Map<number, Rational>): string {
  return [...powers]
    .sort(([a], [b]) => a - b)
    .map(([k, e]) => `${k}^${e.n}/${e.d}`)
    .join("*");
}

function polyKey(p: Poly): string {
  return [...p]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, t]) => `${t.coeff.n}/${t.coeff.d}·${k}`)
    .join("+");
}

function single(t: Term): Poly {
  return new Map([[termKey(t.powers), t]]);
}

function plus(a: Poly, b: Poly): Poly {
  const out = new Map(a);
  for (const [k, t] of b) {
    const existing = out.get(k);
    if (!existing) out.set(k, t);
    else {
      const coeff = Q.add(existing.coeff, t.coeff);
      if (Q.isZero(coeff)) out.delete(k);
      else out.set(k, { coeff, powers: existing.powers });
    }
  }
  return out;
}

function scale(p: Poly, q: Rational): Poly {
  if (Q.isZero(q)) return new Map();
  const out: Poly = new Map();
  for (const [k, t] of p)
    out.set(k, { coeff: Q.multiply(t.coeff, q), powers: t.powers });
  return out;
}

const neg = (p: Poly) => scale(p, Q.rational(-1n));

function mul(a: Poly, b: Poly): Poly {
  let out: Poly = new Map();
  for (const s of a.values())
    for (const t of b.values()) {
      const powers = new Map(s.powers);
      for (const [k, e] of t.powers) {
        const sum = Q.add(powers.get(k) ?? Q.ZERO, e);
        if (Q.isZero(sum)) powers.delete(k);
        else powers.set(k, sum);
      }
      out = plus(out, single({ coeff: Q.multiply(s.coeff, t.coeff), powers }));
    }
  return out;
}

// ---- small helpers --------------------------------------------------------------

function binop(
  name: "Add" | "Subtract" | "Multiply" | "Divide" | "Exponent",
  left: Node,
  right: Node
): Node {
  return { type: "BinaryOperator", name, left, right };
}

const mulNodes = (a: Node, b: Node) => binop("Multiply", a, b);

function rationalNode(q: Rational): Node {
  const top = number(Number(q.n < 0n ? -q.n : q.n));
  const body = q.d === 1n ? top : binop("Divide", top, number(Number(q.d)));
  return q.n < 0n ? { type: "Negative", arg: body } : body;
}

/** p/q written as a fraction of whole numbers, or −(p/q). */
function rationalOfNode(node: Node): Rational | undefined {
  if (node.type === "Negative") {
    const inner = rationalOfNode(node.arg);
    return inner && Q.negate(inner);
  }
  if (node.type === "Constant") return Q.fromNumber(node.value);
  if (node.type === "BinaryOperator" && node.name === "Divide") {
    const a = rationalOfNode(node.left);
    const b = rationalOfNode(node.right);
    return a && b && !Q.isZero(b) ? Q.divide(a, b) : undefined;
  }
  return undefined;
}

/**
 * The n-th derivative of `node` in `variable`, any n, as a tree. Throws
 * Unsupported for a form outside the kernels (a piecewise, an integral).
 */
export function nthDerivative(
  node: Node,
  variable: string,
  n: number,
  maxTerms = 3000
): Node {
  const ring = new Ring(variable);
  let p = ring.from(node);
  for (let k = 0; k < n; k++) {
    p = ring.derivative(p);
    if (p.size === 0) break;
    // Compositions grow like Faà di Bruno's sum: e^{sin x}'s 75th
    // derivative has 740 terms and took 7 s. Past this it is no answer.
    if (p.size > maxTerms)
      throw new Unsupported(
        `Derivative ${k + 1} already has ${p.size} terms, too many to show; the order asked for is ${n}.`
      );
  }
  return ring.toNode(p);
}

/** For tests: how many monomials the n-th derivative has. */
export function sizeOfNthDerivative(
  node: Node,
  variable: string,
  n: number
): number {
  const ring = new Ring(variable);
  let p = ring.from(node);
  for (let k = 0; k < n; k++) p = ring.derivative(p);
  return p.size;
}

// ---- the n-th derivative as a formula in n ---------------------------------------

/**
 * dⁿ/dxⁿ as a formula in the order N (a letter, or any expression), for
 * the families that have one: e^{ax+b}, c^{ax+b}, sin, cos, sinh and cosh
 * of ax+b, (ax+b)^p, ln(ax+b), arctan(ax+b), 1/(x² + s²), and sums,
 * constant multiples and products with a polynomial of these, the last by
 * Leibniz's rule Σ C(N,k) P^{(k)} g^{(N−k)}, which stops at k = deg P.
 * Valid for N ≥ 1. Undefined for anything else: a composition such as
 * e^{sin x} has no formula of this kind (Faà di Bruno's is a sum over
 * partitions of N).
 */
export function nthDerivativeFormula(
  node: Node,
  variable: string,
  N: Node
): Node | undefined {
  const formula = formulaOf(node, variable, N);
  return formula && fold(formula);
}

function formulaOf(node: Node, v: string, N: Node): Node | undefined {
  if (!dependsOn(node, v)) return number(0);
  switch (node.type) {
    case "Identifier":
      // x: 1 at N = 1, then 0. The power family says so.
      return powerFormula(number(1), number(0), number(1), N);
    case "Negative": {
      const inner = formulaOf(node.arg, v, N);
      return inner && { type: "Negative", arg: inner };
    }
    case "Seq":
      return node.args.length === 1 ? formulaOf(node.args[0], v, N) : undefined;
    case "BinaryOperator": {
      const { left, right } = node;
      switch (node.name) {
        case "Add":
        case "Subtract": {
          const a = formulaOf(left, v, N);
          const b = formulaOf(right, v, N);
          return a && b && binop(node.name, a, b);
        }
        case "Multiply":
        case "CrossMultiply":
          return productFormula(left, right, v, N);
        case "Divide": {
          if (!dependsOn(right, v)) {
            const a = formulaOf(left, v, N);
            return a && binop("Divide", a, right);
          }
          if (!dependsOn(left, v)) {
            const q = reciprocalFormula(right, v, N);
            return q && binop("Multiply", left, q);
          }
          return undefined;
        }
        case "Exponent":
          return exponentFormula(left, right, v, N);
      }
      return undefined;
    }
    case "FunctionCall": {
      if (node.args.length !== 1) return undefined;
      const lin = linear(node.args[0], v);
      if (!lin) return undefined;
      const [a, b] = lin;
      const [u] = node.args;
      const aN = binop("Exponent", a, N);
      const halfTurns = binop(
        "Divide",
        binop("Multiply", N, id("pi")),
        number(2)
      );
      switch (node.callee.symbol) {
        case "exp":
          return binop("Multiply", aN, call("exp", u));
        case "sin":
        case "cos":
          // sin⁽ⁿ⁾(u) = sin(u + nπ/2): each derivative a quarter turn.
          return binop(
            "Multiply",
            aN,
            call(node.callee.symbol, binop("Add", u, halfTurns))
          );
        case "sinh":
        case "cosh": {
          // (eᵘ ∓ (−1)ⁿe⁻ᵘ)/2.
          const sign = binop("Exponent", number(-1), N);
          const back = binop(
            "Multiply",
            sign,
            binop("Exponent", id("e"), { type: "Negative", arg: u })
          );
          const front = binop("Exponent", id("e"), u);
          const both = binop(
            node.callee.symbol === "sinh" ? "Subtract" : "Add",
            front,
            back
          );
          return binop("Multiply", binop("Divide", aN, number(2)), both);
        }
        case "sqrt":
          return powerFormula(
            a,
            b,
            binop("Divide", number(1), number(2)),
            N,
            v
          );
        case "ln":
          // (−1)ⁿ⁻¹(n−1)! aⁿ/uⁿ.
          return binop(
            "Divide",
            binop(
              "Multiply",
              binop(
                "Multiply",
                binop("Exponent", number(-1), binop("Subtract", N, number(1))),
                { type: "Factorial", arg: binop("Subtract", N, number(1)) }
              ),
              aN
            ),
            binop("Exponent", u, N)
          );
        case "arctan":
          // (−1)ⁿ⁻¹(n−1)! sin(n·arccot u)/(1+u²)^{n/2} · aⁿ.
          return binop(
            "Multiply",
            aN,
            binop(
              "Divide",
              binop(
                "Multiply",
                binop(
                  "Multiply",
                  binop(
                    "Exponent",
                    number(-1),
                    binop("Subtract", N, number(1))
                  ),
                  { type: "Factorial", arg: binop("Subtract", N, number(1)) }
                ),
                call("sin", binop("Multiply", N, call("arccot", u)))
              ),
              binop(
                "Exponent",
                binop("Add", number(1), binop("Exponent", u, number(2))),
                binop("Divide", N, number(2))
              )
            )
          );
      }
      return undefined;
    }
  }
  return undefined;
}

function exponentFormula(
  base: Node,
  exponent: Node,
  v: string,
  N: Node
): Node | undefined {
  if (!dependsOn(exponent, v)) {
    const lin = linear(base, v);
    if (lin) return powerFormula(lin[0], lin[1], exponent, N, v);
    // (x² + s²)^{−1}.
    if (constantOf(exponent) === -1) return reciprocalFormula(base, v, N);
    return undefined;
  }
  if (dependsOn(base, v)) return undefined;
  const lin = linear(exponent, v);
  if (!lin) return undefined;
  const [a] = lin;
  const whole = binop("Exponent", base, exponent);
  // c^{ax+b}: (a ln c)ⁿ c^{ax+b}; for c = e, aⁿ e^{ax+b}.
  const rate =
    base.type === "Identifier" && base.symbol === "e"
      ? a
      : binop("Multiply", a, call("ln", base));
  return binop("Multiply", binop("Exponent", rate, N), whole);
}

/** 1/Q for Q = x² + s², s² > 0: (−1)ⁿ n! sin((n+1)arccot(x/s))/(s(x²+s²)^{(n+1)/2}). */
function reciprocalFormula(q: Node, v: string, N: Node): Node | undefined {
  const lin = linear(q, v);
  if (lin) return powerFormula(lin[0], lin[1], number(-1), N, v);
  const poly = asQPoly(q, v);
  if (!poly || poly.length !== 3 || !Q.isZero(poly[1])) return undefined;
  const lead = Q.toNumber(poly[2]);
  const c = Q.toNumber(poly[0]);
  if (!(lead > 0 && c > 0)) return undefined;
  const s2 = c / lead;
  const s = Number.isInteger(Math.sqrt(s2))
    ? number(Math.sqrt(s2))
    : call("sqrt", rationalNode(Q.divide(poly[0], poly[2])));
  const x = id(v);
  const n1 = binop("Add", N, number(1));
  const body = binop(
    "Divide",
    binop(
      "Multiply",
      binop("Multiply", binop("Exponent", number(-1), N), {
        type: "Factorial",
        arg: N,
      }),
      call("sin", binop("Multiply", n1, call("arccot", binop("Divide", x, s))))
    ),
    binop(
      "Multiply",
      s,
      binop(
        "Exponent",
        binop(
          "Add",
          binop("Exponent", x, number(2)),
          binop("Exponent", s, number(2))
        ),
        binop("Divide", n1, number(2))
      )
    )
  );
  return lead === 1 ? body : binop("Divide", body, rationalNode(poly[2]));
}

/**
 * (ax+b)^p: aⁿ·p(p−1)⋯(p−n+1)·(ax+b)^{p−n}, the falling product written
 * as ∏, which is 0 past a whole p as it should be.
 */
function powerFormula(a: Node, b: Node, p: Node, N: Node, v = "x"): Node {
  const u =
    constantOf(b) === 0
      ? constantOf(a) === 1
        ? id(v)
        : binop("Multiply", a, id(v))
      : binop(
          "Add",
          constantOf(a) === 1 ? id(v) : binop("Multiply", a, id(v)),
          b
        );
  const scaled = (out: Node) =>
    constantOf(a) === 1 ? out : binop("Multiply", binop("Exponent", a, N), out);
  // (ax+b)^{−m}: (−1)ⁿ(m+n−1)!/((m−1)!(ax+b)^{m+n}), factorials, no ∏.
  const m = constantOf(p);
  if (m !== undefined && Number.isInteger(m) && m < 0) {
    const k = -m;
    let below = 1;
    for (let i = 2; i < k; i++) below *= i;
    const top = binop("Multiply", binop("Exponent", number(-1), N), {
      type: "Factorial",
      arg: k === 1 ? N : binop("Add", N, number(k - 1)),
    });
    const power = binop(
      "Exponent",
      u,
      k === 0 ? N : binop("Add", N, number(k))
    );
    return scaled(
      binop(
        "Divide",
        top,
        below === 1 ? power : binop("Multiply", number(below), power)
      )
    );
  }
  const j = id("j");
  const falling: Node = {
    type: "RepeatedOperator",
    name: "Product",
    index: j,
    start: number(0),
    end: binop("Subtract", N, number(1)),
    expression: binop("Subtract", p, j),
  };
  const out = binop(
    "Multiply",
    falling,
    binop("Exponent", u, binop("Subtract", p, N))
  );
  return scaled(out);
}

/** Leibniz: P·g with P a polynomial, Σ_{k=0}^{deg P} C(N,k) P^{(k)} g^{(N−k)}. */
function productFormula(
  left: Node,
  right: Node,
  v: string,
  N: Node
): Node | undefined {
  if (!dependsOn(left, v)) {
    const r = formulaOf(right, v, N);
    return r && binop("Multiply", left, r);
  }
  if (!dependsOn(right, v)) {
    const l = formulaOf(left, v, N);
    return l && binop("Multiply", l, right);
  }
  for (const [P, g] of [
    [left, right],
    [right, left],
  ]) {
    const poly = asQPoly(P, v);
    if (!poly || poly.length - 1 > 12) continue;
    const degree = poly.length - 1;
    let sum: Node | undefined;
    for (let k = 0; k <= degree; k++) {
      const gk = formulaOf(g, v, k === 0 ? N : binop("Subtract", N, number(k)));
      if (!gk) {
        sum = undefined;
        break;
      }
      // C(N, k) = N(N−1)⋯(N−k+1)/k!.
      let choose: Node = number(1);
      for (let i = 0; i < k; i++)
        choose = binop(
          "Multiply",
          choose,
          i === 0 ? N : binop("Subtract", N, number(i))
        );
      // The 1/k! goes into P^{(k)}: (x³/2)″ = 3x, not 6x/2.
      let factorial = 1;
      for (let i = 2; i <= k; i++) factorial *= i;
      const Pk =
        k === 0
          ? P
          : nthDerivative(binop("Divide", P, number(factorial)), v, k);
      const term = binop("Multiply", binop("Multiply", choose, Pk), gk);
      sum = sum === undefined ? term : binop("Add", sum, term);
    }
    if (sum) return sum;
  }
  return undefined;
}

/** ax + b as [a, b], a ≠ 0, both free of x. */
function linear(node: Node, v: string): [Node, Node] | undefined {
  const poly = asQPoly(node, v);
  if (poly && poly.length === 2 && !Q.isZero(poly[1]))
    return [rationalNode(poly[1]), rationalNode(poly[0])];
  return undefined;
}

function constantOf(node: Node): number | undefined {
  const f = fold(node);
  if (f.type === "Constant") return f.value;
  if (f.type === "Negative" && f.arg.type === "Constant") return -f.arg.value;
  return undefined;
}
