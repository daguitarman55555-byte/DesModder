/**
 * Limits by asymptotic expansion: the general method, not a list of tricks.
 *
 * Every limit is moved to `t → 0⁺` (`x = 1/t` at ∞, `x = a ± t` at a point),
 * and the expression is expanded as a finite sum of terms
 *
 *     c · tᵃ · ℓᵇ,    ℓ = ln(1/t) → ∞,   a, b rational, c an exact constant,
 *
 * plus a stated error `O(tᴬ ℓᴮ)`. The limit is read off the dominant term,
 * and only when that term provably dominates the error; when it does not —
 * the terms cancelled down to the error — the expansion is redone with more
 * terms. So `x(π/2 − arctan x)` is `t⁻¹(t − t³/3 + …) = 1 − t²/3 + …`, the
 * limit is 1, and the 1 is exact because every coefficient is: π, e, γ,
 * logarithms and roots are kept as exact constants, never as decimals.
 *
 * The rules are the ones a textbook expansion uses, each one a theorem:
 *
 * - sums and products term by term; a quotient or a power by factoring out
 *   the dominant term, `u = L(1 + r)` with `r → 0`, and the binomial series;
 * - `ln u = ln c − a ℓ + ln(1 + r)` and `e^{u}` split into the part that
 *   tends to ∞ (only `k·ℓ` is allowed, which is `t^{−k}`; a growing
 *   exponential is a scale of its own and is refused), the constant part and
 *   the small part, which goes into `e^{w}`'s series;
 * - a function of an argument that settles at `c`: Taylor's theorem at `c`,
 *   every coefficient `f⁽ᵏ⁾(c)/k!` computed exactly;
 * - a function of an argument that runs off to infinity: its asymptotic
 *   expansion there — arctan's `±π/2 − arctan(1/u)`, Stirling's series for
 *   ln Γ (Bernoulli numbers, as many as the precision needs), the digamma
 *   expansion for ψ (and so for harmonic numbers), `tanh`, `erf` and `e^{−u}`
 *   flat beyond every power, and `sin u`, `cos u`, `⌊u⌋ − u` merely bounded:
 *   O(1), which is exactly what the squeeze theorem uses.
 *
 * What this refuses rather than guesses: a growing exponential (two of them
 * need Gruntz's comparability classes; `asymptotic.ts` races those), a
 * logarithm of a logarithm, a coefficient whose zero cannot be certified,
 * and a function it has no expansion for at that argument.
 */
import {
  add,
  binop,
  call,
  dependsOn,
  divide,
  evaluate,
  fold,
  id,
  multiply,
  negative,
  number,
  power,
  replaceIdentifier,
  type Node,
} from "../symbolic";
import * as X from "./exact";
import * as Q from "./rational";
import { certainlyZero, exactConstant, type Bound } from "./definite";
import { nthDerivative } from "./highOrder";

class Refused extends Error {}

interface Order {
  a: Q.Rational;
  b: Q.Rational;
}
/**
 * A coefficient: an exact constant, or an expression in the letters a row
 * leaves free ((aˣ − bˣ)/x → ln a − ln b). Letters are generic: a symbolic
 * coefficient is zero when it vanishes at every sample of the letters, and
 * has a sign when it keeps one there.
 */
type Coef = X.ExactValue | { sym: Node };
interface Term extends Order {
  c: Coef;
}
/** `Σ terms + O(err)`; no `err` means the terms are the whole function. */
interface Expansion {
  terms: Term[];
  err?: Order;
}

const q = (n: number, d = 1) => Q.rational(BigInt(n), BigInt(d));
const ZERO_ORDER: Order = { a: Q.ZERO, b: Q.ZERO };

/** Positive when `p` is the larger as t → 0⁺. */
function dominance(p: Order, r: Order): number {
  const byPower = Q.compare(r.a, p.a);
  return byPower !== 0 ? byPower : Q.compare(p.b, r.b);
}
const larger = (p?: Order, r?: Order) =>
  !p ? r : !r ? p : dominance(p, r) >= 0 ? p : r;
const times = (p: Order, r: Order): Order => ({
  a: Q.add(p.a, r.a),
  b: Q.add(p.b, r.b),
});
const isSmall = (o: Order) =>
  Q.compare(o.a, Q.ZERO) > 0 || (Q.isZero(o.a) && Q.isNegative(o.b));
const isBig = (o: Order) =>
  Q.isNegative(o.a) || (Q.isZero(o.a) && Q.compare(o.b, Q.ZERO) > 0);
const isUnit = (o: Order) => Q.isZero(o.a) && Q.isZero(o.b);

// ---- coefficients ------------------------------------------------------------

const NAMED_CONSTANTS = new Set(["pi", "e", "tau", "gamma"]);

/** The letters of a constant expression: identifiers that are not callees. */
function lettersIn(node: Node, out = new Set<string>()): Set<string> {
  if (node.type === "Identifier") {
    if (!NAMED_CONSTANTS.has(node.symbol)) out.add(node.symbol);
    return out;
  }
  if (node.type === "FunctionCall") {
    for (const arg of node.args) lettersIn(arg, out);
    return out;
  }
  for (const value of Object.values(node))
    for (const child of Array.isArray(value) ? value : [value])
      if (child && typeof child === "object" && "type" in child)
        lettersIn(child as Node, out);
  return out;
}

const SAMPLES = [1.37, 2.71, 1.93, 3.17, 1.61, 2.29];
function samples(node: Node): number[] {
  const letters = [...lettersIn(node)];
  return [0, 1, 2].map((shift) =>
    evaluate(
      node,
      Object.fromEntries(
        letters.map((l, i) => [l, SAMPLES[(i + shift) % SAMPLES.length]])
      )
    )
  );
}

const isSym = (c: Coef): c is { sym: Node } => !Array.isArray(c);
const sym = (node: Node): Coef => ({ sym: fold(node) });
const nodeOf = (c: Coef): Node => (isSym(c) ? c.sym : X.toNode(c));
const lift =
  (
    exact: (a: X.ExactValue, b: X.ExactValue) => X.ExactValue,
    build: (a: Node, b: Node) => Node
  ) =>
  (a: Coef, b: Coef): Coef =>
    !isSym(a) && !isSym(b) ? exact(a, b) : sym(build(nodeOf(a), nodeOf(b)));
const C = {
  add: lift(X.add, add),
  mul: lift(X.multiply, multiply),
  neg: (a: Coef): Coef => (isSym(a) ? sym(negative(a.sym)) : X.negate(a)),
  pow(a: Coef, r: Q.Rational): Coef | undefined {
    if (!isSym(a)) return X.power(a, r);
    const exponent = Q.isInteger(r)
      ? number(Number(r.n))
      : divide(number(Number(r.n)), number(Number(r.d)));
    return sym(power(a.sym, exponent));
  },
  /** true, false, or undefined when it cannot be told. */
  isZero(a: Coef): boolean | undefined {
    if (!isSym(a)) return a.length === 0 || certainlyZero(a);
    const values = samples(a.sym);
    if (values.some((v) => !Number.isFinite(v))) return undefined;
    if (values.every((v) => Math.abs(v) < 1e-10)) return true;
    if (values.some((v) => Math.abs(v) > 1e-7)) return false;
    return undefined;
  },
  /** The sign, or undefined when the letters do not fix it. */
  sign(a: Coef): number | undefined {
    if (!isSym(a)) return Math.sign(X.toNumber(a));
    const signs = new Set(samples(a.sym).map(Math.sign));
    return signs.size === 1 ? [...signs][0] : undefined;
  },
  rational: (a: Coef) => (isSym(a) ? undefined : X.asRational(a)),
  number: (a: Coef) => (isSym(a) ? NaN : X.toNumber(a)),
};

// ---- precision -------------------------------------------------------------

/** Terms at or past tᶜᵘᵗ, or with ℓ below ℓ⁻ᶜᵘᵗ, become the error. */
let CUT = q(6);
let LOG_CUT = q(-6);
/** One attempt's wall clock: an expansion that runs away is refused. */
let deadline = Infinity;

function normalize(terms: Term[], err?: Order): Expansion {
  const merged = new Map<string, Term>();
  for (const t of terms) {
    const key = `${t.a.n}/${t.a.d}|${t.b.n}/${t.b.d}`;
    const had = merged.get(key);
    merged.set(key, had ? { ...had, c: C.add(had.c, t.c) } : t);
  }
  let error = err;
  const kept: Term[] = [];
  for (const t of merged.values()) {
    const zero = C.isZero(t.c);
    if (zero === true) continue;
    // A coefficient that may be zero cannot lead: it is error at its order.
    if (zero === undefined) {
      error = larger(error, t);
      continue;
    }
    if (Q.compare(t.a, CUT) >= 0 || Q.compare(t.b, LOG_CUT) < 0) {
      error = larger(error, t);
      continue;
    }
    kept.push(t);
  }
  const survivors = kept
    .filter((t) => !error || dominance(t, error) > 0)
    .sort((s, r) => -dominance(s, r));
  return { terms: survivors, err: error };
}

const constant = (c: Coef): Expansion => normalize([{ c, ...ZERO_ORDER }]);
const ONE = () => constant(X.fromInteger(1));
const isZeroExpansion = (e: Expansion) => !e.terms.length && !e.err;
const leadOrder = (e: Expansion): Order | undefined => e.terms[0] ?? e.err;

function sum(p: Expansion, r: Expansion): Expansion {
  return normalize([...p.terms, ...r.terms], larger(p.err, r.err));
}

function scale(e: Expansion, c: Coef): Expansion {
  if (C.isZero(c) === true) return { terms: [] };
  return normalize(
    e.terms.map((t) => ({ ...t, c: C.mul(t.c, c) })),
    e.err
  );
}

function product(p: Expansion, r: Expansion): Expansion {
  if (Date.now() > deadline) throw new Refused("Out of time.");
  if (isZeroExpansion(p) || isZeroExpansion(r)) return { terms: [] };
  const terms: Term[] = [];
  for (const s of p.terms)
    for (const u of r.terms) terms.push({ c: C.mul(s.c, u.c), ...times(s, u) });
  const lp = leadOrder(p)!;
  const lr = leadOrder(r)!;
  let err: Order | undefined;
  if (p.err) err = larger(err, times(p.err, lr));
  if (r.err) err = larger(err, times(r.err, lp));
  return normalize(terms, err);
}

/** The dominant term, which must be known rather than merely bounded. */
function leading(e: Expansion): Term {
  const [first] = e.terms;
  if (!first) throw new Refused("No term is known to lead.");
  return first;
}

const monomial = (c: Coef, o: Order): Expansion => normalize([{ c, ...o }]);

/** `Σ coef(k) wᵏ` for a small `w`, as far as the precision reaches. */
function series(
  coef: (k: number) => Coef | undefined,
  w: Expansion
): Expansion {
  const c0 = coef(0);
  if (!c0) throw new Refused("No coefficient.");
  let out = constant(c0);
  if (isZeroExpansion(w)) return out;
  const lw = leadOrder(w)!;
  if (!isSmall(lw)) throw new Refused("The series' argument does not vanish.");
  let pw = ONE();
  for (let k = 1; ; k++) {
    pw = product(pw, w);
    if (!pw.terms.length || k > 64) {
      out = normalize(out.terms, larger(out.err, leadOrder(pw)));
      return out;
    }
    const ck = coef(k);
    if (!ck) throw new Refused("No coefficient.");
    out = sum(out, scale(pw, ck));
  }
}

const binomialCoefficients = (r: Q.Rational) => {
  const cache: Q.Rational[] = [Q.ONE];
  return (k: number) => {
    for (let i = cache.length; i <= k; i++)
      cache.push(
        Q.divide(Q.multiply(cache[i - 1], Q.subtract(r, q(i - 1))), q(i))
      );
    return X.fromRational(cache[k]);
  };
};

/** `e` to a rational power. */
function power_(e: Expansion, r: Q.Rational): Expansion {
  if (Q.isZero(r)) return ONE();
  if (isZeroExpansion(e)) {
    if (Q.isNegative(r)) throw new Refused("Division by zero.");
    return e;
  }
  if (!e.terms.length) {
    // Only bounded: a positive power of O(tᵃ) is O(t^{ar}).
    if (Q.isNegative(r) || !Q.isInteger(r))
      throw new Refused("A power of something only bounded.");
    return {
      terms: [],
      err: { a: Q.multiply(e.err!.a, r), b: Q.multiply(e.err!.b, r) },
    };
  }
  const L = leading(e);
  const cr = C.pow(L.c, r);
  if (!cr) throw new Refused("The leading coefficient has no real power.");
  const inverseL = C.pow(L.c, q(-1));
  if (!inverseL) throw new Refused("Division by zero.");
  const rest = sum(
    scale(shift(e, { a: Q.negate(L.a), b: Q.negate(L.b) }), inverseL),
    constant(X.fromInteger(-1))
  );
  const head = monomial(cr, { a: Q.multiply(L.a, r), b: Q.multiply(L.b, r) });
  return product(head, series(binomialCoefficients(r), rest));
}

function shift(e: Expansion, o: Order): Expansion {
  return normalize(
    e.terms.map((t) => ({ ...t, ...times(t, o) })),
    e.err && times(e.err, o)
  );
}

const inverse = (e: Expansion) => power_(e, q(-1));
const negate = (e: Expansion) => scale(e, X.fromInteger(-1));
function sign(c: Coef): number {
  const found = C.sign(c);
  if (found === undefined) throw new Refused("A sign the letters do not fix.");
  return found;
}

// ---- constants ----------------------------------------------------------------

const EULER_GAMMA = 0.5772156649015329;

function exactly(node: Node): Coef {
  if (lettersIn(node).size) return sym(node);
  if (node.type === "Identifier" && node.symbol === "gamma")
    return X.opaque(node, EULER_GAMMA, "\\gamma");
  if (node.type === "FunctionCall") {
    const name = node.callee.symbol;
    // ln Γ(c) is ln of Γ(c), whose special values are known.
    if (name === "lnGamma" && node.args.length === 1)
      return constantOf("ln", exactly(call("Gamma", node.args[0])));
    // ζ(m, j) = ζ(m) − Σ_{i<j} i⁻ᵐ at a positive integer j.
    if (name === "zeta" && node.args.length === 2) {
      const m = evaluate(node.args[0], {});
      const j = evaluate(node.args[1], {});
      if (
        Number.isInteger(m) &&
        m >= 2 &&
        Number.isInteger(j) &&
        j >= 1 &&
        j < 200
      ) {
        let partial = Q.ZERO;
        for (let i = 1; i < j; i++)
          partial = Q.add(partial, Q.divide(Q.ONE, Q.pow(q(i), BigInt(m))));
        return C.add(
          exactly(call("zeta", number(m))),
          X.fromRational(Q.negate(partial))
        );
      }
      throw new Refused("A Hurwitz zeta value with no closed form here.");
    }
  }
  const value = exactConstant(node);
  if (value) return value;
  const numeric = evaluate(node, {});
  if (!Number.isFinite(numeric)) throw new Refused("Not a finite constant.");
  // A constant with no closed form here — arctan 2, γ — kept as itself.
  return X.opaque(node, numeric);
}

const constantOf = (name: string, c: Coef) =>
  name === "exp"
    ? exactly(power(id("e"), nodeOf(c)))
    : exactly(call(name, nodeOf(c)));

// ---- the elementary operations -----------------------------------------------

function logarithm(e: Expansion): Expansion {
  const L = leading(e);
  if (sign(L.c) <= 0) throw new Refused("Logarithm of a non-positive value.");
  if (!Q.isZero(L.b)) throw new Refused("A logarithm of a logarithm.");
  const inverseL = C.pow(L.c, q(-1))!;
  const rest = sum(
    scale(shift(e, { a: Q.negate(L.a), b: Q.ZERO }), inverseL),
    constant(X.fromInteger(-1))
  );
  // ln(c tᵃ) = ln c − a ℓ.
  const head = normalize([
    { c: constantOf("ln", L.c), ...ZERO_ORDER },
    { c: X.fromRational(Q.negate(L.a)), a: Q.ZERO, b: Q.ONE },
  ]);
  const ln1p = (k: number) =>
    k === 0 ? X.ZERO : X.fromRational(Q.divide(k % 2 ? Q.ONE : q(-1), q(k)));
  return sum(head, series(ln1p, rest));
}

const factorials: Q.Rational[] = [Q.ONE];
const inverseFactorial = (k: number) => {
  for (let i = factorials.length; i <= k; i++)
    factorials.push(Q.multiply(factorials[i - 1], q(i)));
  return X.fromRational(Q.divide(Q.ONE, factorials[k]));
};

function exponential(e: Expansion): Expansion {
  if (e.err && !isSmall(e.err))
    throw new Refused("The exponent is known only to within a constant.");
  const big = e.terms.filter((t) => isBig(t));
  const unit = e.terms.find((t) => isUnit(t));
  const small = normalize(
    e.terms.filter((t) => isSmall(t)),
    e.err
  );
  let head = ONE();
  if (big.length) {
    if (Q.isNegative(big[0].a)) {
      // Its leading part runs to −∞ faster than any multiple of ℓ: e^{−1/t}
      // is below every power of t. Towards +∞ it is a scale of its own.
      if (sign(big[0].c) < 0) return { terms: [] };
      throw new Refused("A growing exponential.");
    }
    // Only k·ℓ is a power: e^{kℓ} = t^{−k}.
    const k = big.length === 1 && Q.isOne(big[0].b) && C.rational(big[0].c);
    if (!k) throw new Refused("An exponential of a power of a logarithm.");
    head = monomial(X.fromInteger(1), { a: Q.negate(k), b: Q.ZERO });
  }
  if (unit) head = scale(head, constantOf("exp", unit.c));
  return product(head, series(inverseFactorial, small));
}

// ---- functions -------------------------------------------------------------------

/** Taylor coefficients `f⁽ᵏ⁾(c)/k!`, computed exactly and remembered. */
function taylor(name: string, c: Coef) {
  const x = "x_{taylor}";
  const at = nodeOf(c);
  const derivatives: Node[] = [call(name, id(x))];
  return (k: number): Coef | undefined => {
    try {
      for (let i = derivatives.length; i <= k; i++)
        derivatives.push(nthDerivative(derivatives[i - 1], x, 1));
      const value = exactly(replaceIdentifier(derivatives[k], x, at));
      return C.mul(value, inverseFactorial(k));
    } catch {
      return undefined;
    }
  };
}

/** Bernoulli numbers B₀ … Bₘ. */
const bernoulliCache: Q.Rational[] = [Q.ONE];
function bernoulli(m: number): Q.Rational {
  for (let k = bernoulliCache.length; k <= m; k++) {
    let s = Q.ZERO;
    let binom = Q.ONE; // C(k+1, j)
    for (let j = 0; j < k; j++) {
      s = Q.add(s, Q.multiply(binom, bernoulliCache[j]));
      binom = Q.divide(Q.multiply(binom, q(k + 1 - j)), q(j + 1));
    }
    bernoulliCache.push(Q.negate(Q.divide(s, q(k + 1))));
  }
  return bernoulliCache[m];
}

/** ln Γ(s) for s → +∞: Stirling's series, B₂ⱼ/(2j(2j−1)s^{2j−1}). */
function logGamma(s: Expansion): Expansion {
  const lnS = logarithm(s);
  const half = constant(X.fromRational(q(1, 2)));
  const main = sum(product(sum(s, negate(half)), lnS), negate(s));
  // ½ ln 2π = ½ ln 2 + ½ ln π.
  const halfLn2Pi = X.multiply(
    X.fromRational(q(1, 2)),
    X.add(X.logarithm(q(2))!, X.logarithmOfAtom("pi")!)
  );
  const coef = (k: number) => {
    if (k % 2 === 0) return X.ZERO;
    const j = (k + 1) / 2;
    return X.fromRational(Q.divide(bernoulli(2 * j), q(2 * j * (2 * j - 1))));
  };
  return sum(sum(main, constant(halfLn2Pi)), series(coef, inverse(s)));
}

/** ψ(s) for s → +∞: ln s − 1/(2s) − Σ B₂ⱼ/(2j s^{2j}). */
function digamma(s: Expansion): Expansion {
  const coef = (k: number) => {
    if (k === 0) return X.ZERO;
    if (k === 1) return X.fromRational(q(-1, 2));
    if (k % 2) return X.ZERO;
    return X.fromRational(Q.negate(Q.divide(bernoulli(k), q(k))));
  };
  return sum(logarithm(s), series(coef, inverse(s)));
}

/**
 * ζ(m, s) = Σ_{k≥0} (s + k)⁻ᵐ for s → +∞, by Euler–Maclaurin:
 * s^{1−m}/(m−1) + s⁻ᵐ/2 + Σ B₂ⱼ/(2j)! · m(m+1)…(m+2j−2) · s^{−m−2j+1}.
 */
function hurwitzZeta(m: number, s: Expansion): Expansion {
  const L = leadOrder(s);
  if (!L || !isBig(L) || sign(leading(s).c) < 0)
    throw new Refused("ζ(m, s) away from s → +∞.");
  const coef = (i: number) => {
    if (i === 0) return X.fromRational(q(1, m - 1));
    if (i === 1) return X.fromRational(q(1, 2));
    if (i % 2) return X.ZERO;
    let rising = Q.ONE;
    for (let r = 0; r < i - 1; r++) rising = Q.multiply(rising, q(m + r));
    return X.multiply(
      X.fromRational(Q.multiply(bernoulli(i), rising)),
      inverseFactorial(i)
    );
  };
  return product(power_(s, q(1 - m)), series(coef, inverse(s)));
}

const BOUNDED_OSCILLATING = new Set(["sin", "cos"]);

/** Functions defined as a quotient, for their poles: [numerator, denominator]. */
const QUOTIENTS: Record<string, [string | undefined, string]> = {
  tan: ["sin", "cos"],
  cot: ["cos", "sin"],
  sec: [undefined, "cos"],
  csc: [undefined, "sin"],
  coth: ["cosh", "sinh"],
  csch: [undefined, "sinh"],
};

function functionOf(name: string, s: Expansion): Expansion {
  const lead = leadOrder(s);
  const settles = !lead || !isBig(lead);
  if (settles) {
    if (s.err && !isSmall(s.err))
      throw new Refused("The argument is only known to be bounded.");
    const unit = s.terms.find((t) => isUnit(t));
    const c = unit ? unit.c : X.ZERO;
    const w = sum(s, constant(C.neg(c)));
    if (name === "floor" || name === "ceil" || name === "round") {
      const value = C.number(c);
      if (Number.isNaN(value)) throw new Refused("A jump at a letter.");
      if (Number.isInteger(value) && !isZeroExpansion(w)) {
        const above = sign(leading(w).c) > 0;
        if (name === "round") throw new Refused("Round at an integer.");
        const v =
          name === "floor"
            ? above
              ? value
              : value - 1
            : above
              ? value + 1
              : value;
        return constant(X.fromInteger(v));
      }
      return constant(constantOf(name, c));
    }
    if (name === "sign") {
      if (C.isZero(c) === false) return constant(X.fromInteger(sign(c)));
      if (isZeroExpansion(w)) return constant(X.ZERO);
      return constant(X.fromInteger(sign(leading(w).c)));
    }
    if (name === "abs") {
      const lt = leading(s);
      return sign(lt.c) >= 0 ? s : negate(s);
    }
    // At a pole Taylor's theorem has nothing to say; the quotient it is
    // defined by does: sec x = 1/cos x at π/2 is 1/(−t + …).
    const quotient = QUOTIENTS[name];
    if (quotient) {
      const [top, bottom] = quotient;
      const [value] = samples(call(name, nodeOf(c))).map(Math.abs);
      if (!Number.isFinite(value) || value > 1e12) {
        const numerator = top ? functionOf(top, s) : ONE();
        return product(numerator, inverse(functionOf(bottom, s)));
      }
    }
    return series(taylor(name, c), w);
  }
  // The argument runs off to ±∞.
  const L = leading(s);
  const sg = sign(L.c);
  const flat = Q.isNegative(L.a) || Q.compare(L.b, Q.ONE) > 0;
  switch (name) {
    case "arctan":
      return sum(
        constant(X.multiply(X.PI_VALUE, X.fromRational(q(sg, 2)))),
        negate(functionOf("arctan", inverse(s)))
      );
    case "arccot": {
      const tail = functionOf("arctan", inverse(s));
      const offset = evaluate(call("arccot", number(-1e9)), {});
      return sg > 0 || offset < 1 ? tail : sum(constant(X.PI_VALUE), tail);
    }
    case "tanh": {
      if (flat) return constant(X.fromInteger(sg));
      const E = exponential(scale(s, X.fromInteger(-2 * sg)));
      const one = ONE();
      return scale(
        product(sum(one, negate(E)), inverse(sum(one, E))),
        X.fromInteger(sg)
      );
    }
    case "erf":
      if (Q.isNegative(L.a) || Q.compare(L.b, q(1, 2)) > 0)
        return constant(X.fromInteger(sg));
      throw new Refused("erf of a slowly growing argument.");
    case "erfc":
      if (Q.isNegative(L.a) || Q.compare(L.b, q(1, 2)) > 0)
        return sg > 0 ? { terms: [] } : constant(X.fromInteger(2));
      throw new Refused("erfc of a slowly growing argument.");
    case "sech":
    case "csch":
      if (flat) return { terms: [] };
      break;
    case "sign":
      return constant(X.fromInteger(sg));
    case "abs":
      return sg > 0 ? s : negate(s);
    case "floor":
    case "ceil":
    case "round":
      // u − 1 < ⌊u⌋ ≤ u: the squeeze, as an error term.
      return normalize(s.terms, larger(s.err, ZERO_ORDER));
    case "psi":
      if (sg > 0) return digamma(s);
      break;
    case "lnGamma":
      if (sg > 0) return logGamma(s);
      break;
    case "Gamma":
      if (sg > 0) return exponential(logGamma(s));
      break;
    default:
      if (BOUNDED_OSCILLATING.has(name)) return { terms: [], err: ZERO_ORDER };
  }
  throw new Refused(`No expansion of ${name} at infinity.`);
}

// ---- the expression -----------------------------------------------------------

function expand(node: Node, v: string, base: Expansion): Expansion {
  if (Date.now() > deadline) throw new Refused("Out of time.");
  if (!dependsOn(node, v)) return constant(exactly(node));
  const go = (n: Node) => expand(n, v, base);
  switch (node.type) {
    case "Identifier":
      return base;
    case "Negative":
      return negate(go(node.arg));
    case "Factorial":
      return functionOf("Gamma", sum(go(node.arg), ONE()));
    case "BinaryOperator":
      switch (node.name) {
        case "Add":
          return sum(go(node.left), go(node.right));
        case "Subtract":
          return sum(go(node.left), negate(go(node.right)));
        case "Multiply":
          return product(go(node.left), go(node.right));
        case "Divide":
          return product(go(node.left), inverse(go(node.right)));
        case "Exponent": {
          if (!dependsOn(node.right, v)) {
            const r = C.rational(exactly(node.right));
            if (r) return power_(go(node.left), r);
          }
          if (!dependsOn(node.left, v)) {
            const b = exactly(node.left);
            if (sign(b) <= 0)
              throw new Refused("A power of a non-positive base.");
            return exponential(scale(go(node.right), constantOf("ln", b)));
          }
          return exponential(
            product(go(node.right), logOf(node.left, v, base))
          );
        }
        default:
          throw new Refused(`No expansion for ${node.name}.`);
      }
    case "FunctionCall": {
      const name = node.callee.symbol;
      const { args } = node;
      if (args.length === 2 && name === "nthroot") {
        if (dependsOn(args[1], v))
          return go(power(args[0], binop("Divide", number(1), args[1])));
        const m = C.rational(exactly(args[1]));
        if (!m) throw new Refused("A root of an irrational index.");
        return power_(go(args[0]), Q.divide(Q.ONE, m));
      }
      if (args.length === 2 && name === "zeta") {
        const m = evaluate(args[0], {});
        if (dependsOn(args[0], v) || !Number.isInteger(m) || m < 2)
          throw new Refused("ζ(s, ·) of a non-integer order.");
        return hurwitzZeta(m, go(args[1]));
      }
      if (args.length === 2 && name === "logbase")
        return product(
          logOf(args[0], v, base),
          inverse(logOf(args[1], v, base))
        );
      if (args.length !== 1) throw new Refused(`${name} of several arguments.`);
      const [arg] = args;
      switch (name) {
        case "sqrt":
          return power_(go(arg), q(1, 2));
        case "exp":
          return exponential(go(arg));
        case "ln":
          return logOf(arg, v, base);
        case "log":
          return scale(
            logOf(arg, v, base),
            C.pow(constantOf("ln", X.fromInteger(10)), q(-1))!
          );
        case "sinh":
        case "cosh": {
          const s = go(arg);
          const half = X.fromRational(q(1, 2));
          const plus = exponential(s);
          const minus = exponential(negate(s));
          return scale(
            sum(plus, name === "sinh" ? negate(minus) : minus),
            half
          );
        }
        default:
          return functionOf(name, go(arg));
      }
    }
    default:
      throw new Refused(`No expansion for a ${node.type}.`);
  }
}

/**
 * `ln u`, opened before it is expanded where u itself would not expand:
 * ln Γ(s) by Stirling rather than e^{…} first, ln(uᵛ) as v ln u.
 */
function logOf(node: Node, v: string, base: Expansion): Expansion {
  if (node.type === "Factorial")
    return functionOf("lnGamma", sum(expand(node.arg, v, base), ONE()));
  if (
    node.type === "FunctionCall" &&
    node.callee.symbol === "Gamma" &&
    node.args.length === 1
  )
    return functionOf("lnGamma", expand(node.args[0], v, base));
  if (
    node.type === "BinaryOperator" &&
    node.name === "Exponent" &&
    dependsOn(node.right, v)
  )
    return product(expand(node.right, v, base), logOf(node.left, v, base));
  if (
    node.type === "BinaryOperator" &&
    (node.name === "Multiply" || node.name === "Divide")
  ) {
    // ln(uw) = ln u + ln w when both are positive, which a logarithm of
    // something positive needs only of the factors that are not constants.
    try {
      const left = logOf(node.left, v, base);
      const right = logOf(node.right, v, base);
      return node.name === "Multiply"
        ? sum(left, right)
        : sum(left, negate(right));
    } catch {
      // A negative factor, say: expand the whole.
    }
  }
  if (!dependsOn(node, v)) {
    const c = exactly(node);
    if (sign(c) <= 0) throw new Refused("Logarithm of a non-positive value.");
    return constant(constantOf("ln", c));
  }
  return logarithm(expand(node, v, base));
}

// ---- reading the limit off ----------------------------------------------------

function variableNear(at: Bound, side: 1 | -1): Expansion {
  if (at.kind === "infinite")
    return monomial(X.fromInteger(at.sign), { a: q(-1), b: Q.ZERO });
  return normalize([
    { c: exactly(at.node), ...ZERO_ORDER },
    { c: X.fromInteger(side), a: Q.ONE, b: Q.ZERO },
  ]);
}

/** What an expansion decides: a value (exact, or in the row's letters) or ±∞. */
export type ExpandedLimit =
  | { kind: "finite"; node: Node; exact?: X.ExactValue }
  | { kind: "infinite"; sign: 1 | -1 };

type Read = { kind: "finite"; c: Coef } | { kind: "infinite"; sign: 1 | -1 };

function readOff(e: Expansion): Read | undefined {
  const [L] = e.terms;
  // Nothing known but a vanishing error: 0, which is the squeeze theorem.
  if (!L)
    return !e.err || isSmall(e.err) ? { kind: "finite", c: X.ZERO } : undefined;
  if (isUnit(L)) return { kind: "finite", c: L.c };
  if (isSmall(L)) return { kind: "finite", c: X.ZERO };
  return { kind: "infinite", sign: sign(L.c) as 1 | -1 };
}

function oneSide(
  node: Node,
  v: string,
  at: Bound,
  side: 1 | -1,
  budgetMs: number
): Read | undefined {
  const saved = { CUT, LOG_CUT, deadline };
  deadline = Date.now() + budgetMs;
  try {
    for (const cut of [4, 8, 16, 32]) {
      CUT = q(cut);
      LOG_CUT = q(-cut);
      try {
        const found = readOff(expand(node, v, variableNear(at, side)));
        if (found) return found;
      } catch (e) {
        if (!(e instanceof Refused)) return undefined;
        if (e.message === "Out of time.") return undefined;
        // Refusals that more terms could cure ("no term is known to lead")
        // are worth one more round; the others are not.
        if (!/lead|only bounded|power of something/.test(e.message))
          return undefined;
      }
    }
    return undefined;
  } finally {
    ({ CUT, LOG_CUT, deadline } = saved);
  }
}

function shown(r: Read): ExpandedLimit {
  if (r.kind === "infinite") return r;
  return isSym(r.c)
    ? { kind: "finite", node: r.c.sym }
    : { kind: "finite", node: X.toNode(r.c), exact: r.c };
}

/**
 * The limit of `node` as `v` tends to `at` — from both sides, or the one
 * asked for — or undefined when the expansion cannot decide it. Precision
 * doubles until the leading term is clear of the error.
 */
export function limitByExpansionOn(
  node: Node,
  v: string,
  at: Bound,
  sides: "both" | "left" | "right",
  budgetMs = 1500
): ExpandedLimit | undefined {
  if (at.kind === "infinite") {
    const found = oneSide(node, v, at, 1, budgetMs);
    return found && shown(found);
  }
  if (sides !== "both") {
    const found = oneSide(node, v, at, sides === "right" ? 1 : -1, budgetMs);
    return found && shown(found);
  }
  const right = oneSide(node, v, at, 1, budgetMs);
  const left = right && oneSide(node, v, at, -1, budgetMs);
  if (!right || !left) return undefined;
  if (right.kind === "infinite" || left.kind === "infinite")
    return right.kind === "infinite" &&
      left.kind === "infinite" &&
      left.sign === right.sign
      ? right
      : undefined;
  return C.isZero(C.add(right.c, C.neg(left.c))) === true
    ? shown(right)
    : undefined;
}

export const forTesting = { bernoulli };
