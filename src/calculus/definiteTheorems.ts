/**
 * Definite integrals with an exact value and no antiderivative to evaluate.
 *
 * `∫₀^∞ (arctan 2x − arctan x)/x dx` has no elementary antiderivative, and is
 * exactly (π/2) ln 2. What finds that value is a theorem about the whole
 * interval, not a primitive. This module tries those theorems, each with its
 * hypotheses checked, from the families in
 * `docs/research/integral-families/GUIDE.md`:
 *
 * - **Symmetry** (F17, F18). An odd integrand on [−L, L] is 0. More
 *   generally, ∫_a^b f = ½∫_a^b (f(x) + f(a+b−x)), and that sum is often far
 *   simpler: a constant (King's rule: ln(1 + tan x) on [0, π/4]), or the
 *   numerator of f when f = N/(1 + k) and k(x)k(a+b−x) = 1 (cos x/(6ˣ + 1)).
 * - **Named results** (F19, F22, F24): ∫₀¹ (x^α − x^β)/ln x, Frullani,
 *   ∫₀^∞ ln(kx)/(x² + a²), the damped sine, ∫₀^π ln(A + B cos x),
 *   ∫₀^∞ ln(1 ± e^{−kx}), and ln sin and ln cos on [0, π/2].
 *
 * Every value is checked against a numerical integration before it is
 * returned. A named result whose hypotheses are checked exactly is reported
 * as proved. A symmetry whose identity could only be checked at sample points
 * says so.
 */
import {
  add,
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
  quotientFactors,
  replaceIdentifier,
  replaceSubtree,
  sameTree,
  subtract,
  topLevelTerms,
  type Node,
} from "../symbolic";
import * as X from "./exact";
import * as Q from "./rational";
import {
  definiteIntegral,
  exactConstant,
  interiorSingularity,
  quadrature,
  type Bound,
} from "./definite";
import { integrate, IntegrationError } from "./integrate";
import { asQPoly } from "./expRational";
import { mellinSeries } from "./mellinSeries";
import { logMoment } from "./logMoments";

export interface TheoremResult {
  exact: X.ExactValue;
  value: number;
  /** The theorem, in the words the panel shows. */
  method: string;
  /** False when an identity it rests on was checked only at sample points. */
  proved: boolean;
}

const SAMPLES = 24;

const at = (b: Bound) => (b.kind === "finite" ? b.value : b.sign * Infinity);

/**
 * `c` when the node is `c·x` for a rational `c`, else undefined.
 *
 * Read off the exact polynomial, not off samples. It used to check x = 0, 1
 * and 3, and `x + x(x−1)(x−3)` agrees with `x` at all three: the
 * 2026-11-24 review fed Frullani such an argument and got ln 2 "proved" for
 * an integral strictly below it.
 */
function rateIn(node: Node, variable: string): number | undefined {
  const poly = asQPoly(node, variable);
  if (poly === undefined || poly.length !== 2) return undefined;
  if (!Q.isZero(poly[0]) || Q.isZero(poly[1])) return undefined;
  return Q.toNumber(poly[1]);
}

/**
 * The value as p/q. The numbers here come out of arithmetic, not typing:
 * ζ(2)'s 1/6 arrives as 0.16666666666666666, which read as a decimal is
 * 8333333333333333/5·10¹⁶ and no exact value at all. So a small
 * denominator that reproduces the double is preferred to the decimal.
 */
function rationalNodeOf(value: number): Node | undefined {
  if (!Number.isFinite(value)) return undefined;
  let q = Q.fromNumber(value);
  for (let d = 1; d <= 5000; d++) {
    const n = Math.round(value * d);
    if (Math.abs(n / d - value) <= 1e-14 * Math.max(1, Math.abs(value))) {
      q = Q.rational(BigInt(n), BigInt(d));
      break;
    }
  }
  if (q === undefined) return undefined;
  const magnitude = number(Math.abs(Number(q.n)));
  const body = q.d === 1n ? magnitude : divide(magnitude, number(Number(q.d)));
  return q.n < 0n ? negative(body) : body;
}

function factorList(node: Node) {
  const out: { node: Node; inNumerator: boolean }[] = [];
  quotientFactors(node, true, out);
  return out;
}

const isCall = (node: Node, name: string) =>
  node.type === "FunctionCall" &&
  node.callee.symbol === name &&
  node.args.length === 1;

const isVariable = (node: Node, variable: string) =>
  node.type === "Identifier" && node.symbol === variable;

/** e^{(something)}: the exponent, or undefined. */
function exponentOf(node: Node): Node | undefined {
  if (
    node.type === "BinaryOperator" &&
    node.name === "Exponent" &&
    node.left.type === "Identifier" &&
    node.left.symbol === "e"
  )
    return node.right;
  if (isCall(node, "exp") && node.type === "FunctionCall") return node.args[0];
  return undefined;
}

function exactOf(node: Node): X.ExactValue | undefined {
  return exactConstant(fold(node));
}

// ---- named results -----------------------------------------------------------

type Named = (
  f: Node,
  variable: string,
  lower: Bound,
  upper: Bound
) => { node: Node; method: string } | undefined;

const isZeroBound = (b: Bound) => b.kind === "finite" && b.value === 0;
const isOneBound = (b: Bound) => b.kind === "finite" && b.value === 1;
const isPlusInfinity = (b: Bound) => b.kind === "infinite" && b.sign === 1;
/** The bound is exactly kπ, as an exact value, not within a tolerance. */
const isMultipleOfPi = (b: Bound, k: number) => {
  if (b.kind !== "finite") return false;
  const value = exactConstant(b.node);
  if (value === undefined) return false;
  const kq = Q.fromNumber(k);
  if (kq === undefined) return false;
  return (
    X.subtract(value, X.multiply(X.PI_VALUE, X.fromRational(kq))).length === 0
  );
};

/** ∫₀¹ Σcᵢx^{pᵢ}/ln x = Σcᵢ ln(pᵢ + 1) when Σcᵢ = 0 (F22, #417). */
const powerOverLog: Named = (f, variable, lower, upper) => {
  if (!isZeroBound(lower) || !isOneBound(upper)) return undefined;
  if (f.type !== "BinaryOperator" || f.name !== "Divide") return undefined;
  if (!isCall(f.right, "ln") || f.right.type !== "FunctionCall")
    return undefined;
  if (!isVariable(f.right.args[0], variable)) return undefined;
  const poly = asQPoly(f.left, variable);
  if (poly === undefined) return undefined;
  let total = Q.ZERO;
  for (const c of poly) total = Q.add(total, c);
  if (!Q.isZero(total)) return undefined;
  let value: Node = number(0);
  poly.forEach((c, p) => {
    if (Q.isZero(c) || p === 0) return;
    value = add(
      value,
      multiply(rationalNodeOf(Q.toNumber(c))!, call("ln", number(p + 1)))
    );
  });
  return {
    node: value,
    method:
      "∫₀¹ (x^p − 1)/ln x dx = ln(p + 1), by differentiating under the integral sign in p; the numerator is a combination of these because its coefficients add up to 0.",
  };
};

/** Frullani: ∫₀^∞ (g(ax) − g(bx))/x = (g(0) − g(∞)) ln(b/a). */
const FRULLANI_TABLE: Record<
  string,
  { atZero: Node; atInfinity: Node } | undefined
> = {
  arctan: { atZero: number(0), atInfinity: divide(id("pi"), number(2)) },
  tanh: { atZero: number(0), atInfinity: number(1) },
};
const frullani: Named = (f, variable, lower, upper) => {
  if (!isZeroBound(lower) || !isPlusInfinity(upper)) return undefined;
  if (f.type !== "BinaryOperator" || f.name !== "Divide") return undefined;
  if (!isVariable(f.right, variable)) return undefined;
  const terms = topLevelTerms(f.left);
  if (terms.length !== 2 || terms[0].negated === terms[1].negated)
    return undefined;
  const [plus, minus] = terms[0].negated ? [terms[1], terms[0]] : terms;
  const read = (term: Node) => {
    // g(kx) for a tabulated g, or e^{−kx}.
    if (term.type === "FunctionCall" && term.args.length === 1) {
      const entry = FRULLANI_TABLE[term.callee.symbol];
      const rate = rateIn(term.args[0], variable);
      if (entry !== undefined && rate !== undefined && rate > 0)
        return { key: term.callee.symbol, rate, ...entry };
    }
    const exponent = exponentOf(term);
    if (exponent !== undefined) {
      const rate = rateIn(exponent, variable);
      if (rate !== undefined && rate < 0)
        return {
          key: "exp",
          rate: -rate,
          atZero: number(1),
          atInfinity: number(0),
        };
    }
    return undefined;
  };
  const p = read(plus.term);
  const m = read(minus.term);
  if (p === undefined || m === undefined || p.key !== m.key) return undefined;
  return {
    node: multiply(
      subtract(p.atZero, p.atInfinity),
      call("ln", divide(rationalNodeOf(m.rate)!, rationalNodeOf(p.rate)!))
    ),
    method:
      "Frullani's theorem: ∫₀^∞ (g(ax) − g(bx))/x dx = (g(0) − g(∞)) ln(b/a), for a, b > 0 and g with limits at 0 and ∞.",
  };
};

/** ∫₀^∞ ln(kx)/(x² + a²) dx = π ln(ka)/(2a) (F22, #424). */
const logOverSquare: Named = (f, variable, lower, upper) => {
  if (!isZeroBound(lower) || !isPlusInfinity(upper)) return undefined;
  if (f.type !== "BinaryOperator" || f.name !== "Divide") return undefined;
  if (!isCall(f.left, "ln") || f.left.type !== "FunctionCall") return undefined;
  const k = rateIn(f.left.args[0], variable);
  const q = asQPoly(f.right, variable);
  if (k === undefined || !(k > 0) || q === undefined) return undefined;
  if (q.length !== 3 || !Q.isZero(q[1]) || !Q.isOne(q[2])) return undefined;
  if (!(q[0].n > 0n)) return undefined;
  const a = power(
    rationalNodeOf(Q.toNumber(q[0]))!,
    divide(number(1), number(2))
  );
  return {
    node: divide(
      multiply(id("pi"), call("ln", multiply(rationalNodeOf(k)!, a))),
      multiply(number(2), a)
    ),
    method:
      "∫₀^∞ ln(kx)/(x² + a²) dx = π ln(ka)/(2a): substituting x = a²/t sends the integral of ln(x/a) to minus itself, so that part is 0.",
  };
};

/** ∫₀^∞ e^{−sx} sin(bx)/x dx = arctan(b/s), s > 0 (F22, #425). */
const dampedSine: Named = (f, variable, lower, upper) => {
  if (!isZeroBound(lower) || !isPlusInfinity(upper)) return undefined;
  const factors = factorList(f);
  if (factors.length !== 3) return undefined;
  let s: number | undefined;
  let b: number | undefined;
  let overX = false;
  let scale = 1;
  for (const factor of factors) {
    const exponent = exponentOf(factor.node);
    if (factor.inNumerator && exponent !== undefined) {
      const rate = rateIn(exponent, variable);
      if (rate !== undefined && rate < 0) s = -rate;
    } else if (
      factor.inNumerator &&
      factor.node.type === "FunctionCall" &&
      factor.node.callee.symbol === "sin"
    )
      b = rateIn(factor.node.args[0], variable);
    else if (!factor.inNumerator && isVariable(factor.node, variable))
      overX = true;
    else if (!dependsOn(factor.node, variable)) {
      const v = evaluate(factor.node, {});
      scale = factor.inNumerator ? scale * v : scale / v;
    }
  }
  if (s === undefined || b === undefined || !overX || scale !== 1)
    return undefined;
  return {
    node: call("arctan", divide(rationalNodeOf(b)!, rationalNodeOf(s)!)),
    method:
      "∫₀^∞ e^{−sx} sin(bx)/x dx = arctan(b/s), for s > 0: its derivative in s is −b/(s² + b²), and it tends to 0 as s → ∞.",
  };
};

/** ∫₀^π ln(A + B cos x) dx = π ln((A + √(A² − B²))/2), A > |B| (F22, #426). */
const logAffineCosine: Named = (f, variable, lower, upper) => {
  if (!isZeroBound(lower) || !isMultipleOfPi(upper, 1)) return undefined;
  if (!isCall(f, "ln") || f.type !== "FunctionCall") return undefined;
  const [inside] = f.args;
  // A + B cos x, read exactly: cos x replaced by a fresh name, nothing else
  // in the variable may be left, and what remains must be linear in it.
  // Three sample points used to decide this, which is not a proof.
  const c = "c_{osx}";
  const inC = replaceSubtree(inside, call("cos", id(variable)), id(c));
  if (dependsOn(inC, variable)) return undefined;
  const poly = asQPoly(inC, c);
  if (poly === undefined || poly.length !== 2) return undefined;
  const A = Q.toNumber(poly[0]);
  const B = Q.toNumber(poly[1]);
  if (!(A > Math.abs(B))) return undefined;
  const root = power(
    rationalNodeOf(A * A - B * B)!,
    divide(number(1), number(2))
  );
  return {
    node: multiply(
      id("pi"),
      call("ln", divide(add(rationalNodeOf(A)!, root), number(2)))
    ),
    method:
      "∫₀^π ln(A + B cos x) dx = π ln((A + √(A² − B²))/2), for A > |B|, by differentiating under the integral sign in A.",
  };
};

/** ∫₀^∞ ln(1 ± e^{−kx}) dx = π²/(12k) or −π²/(6k) (F24). */
const logOneExp: Named = (f, variable, lower, upper) => {
  if (!isZeroBound(lower) || !isPlusInfinity(upper)) return undefined;
  if (!isCall(f, "ln") || f.type !== "FunctionCall") return undefined;
  const terms = topLevelTerms(f.args[0]);
  if (terms.length !== 2) return undefined;
  const one = terms.find(
    (t) =>
      !dependsOn(t.term, variable) && evaluate(t.term, {}) === 1 && !t.negated
  );
  const other = terms.find((t) => t !== one);
  if (one === undefined || other === undefined) return undefined;
  const exponent = exponentOf(other.term);
  if (exponent === undefined) return undefined;
  const rate = rateIn(exponent, variable);
  if (rate === undefined || !(rate < 0)) return undefined;
  const k = rationalNodeOf(-rate)!;
  const piSquared = power(id("pi"), number(2));
  return {
    node: other.negated
      ? negative(divide(piSquared, multiply(number(6), k)))
      : divide(piSquared, multiply(number(12), k)),
    method: other.negated
      ? "∫₀^∞ ln(1 − e^{−kx}) dx = −Li₂(1)/k = −π²/(6k): expand the logarithm as a series in e^{−kx} and integrate term by term."
      : "∫₀^∞ ln(1 + e^{−kx}) dx = −Li₂(−1)/k = π²/(12k): expand the logarithm as a series in e^{−kx} and integrate term by term.",
  };
};

/** ∫₀^{π/2} ln sin = ∫₀^{π/2} ln cos = −(π/2) ln 2 (F19). */
const logSine: Named = (f, variable, lower, upper) => {
  if (!isZeroBound(lower)) return undefined;
  if (!isCall(f, "ln") || f.type !== "FunctionCall") return undefined;
  const [inside] = f.args;
  const trig =
    inside.type === "FunctionCall" &&
    (inside.callee.symbol === "sin" || inside.callee.symbol === "cos") &&
    isVariable(inside.args[0], variable)
      ? inside.callee.symbol
      : undefined;
  if (trig === undefined) return undefined;
  const half = isMultipleOfPi(upper, 0.5);
  const whole = isMultipleOfPi(upper, 1) && trig === "sin";
  if (!half && !whole) return undefined;
  return {
    node: negative(
      multiply(divide(id("pi"), number(half ? 2 : 1)), call("ln", number(2)))
    ),
    method:
      "∫₀^{π/2} ln sin x dx = ∫₀^{π/2} ln cos x dx = −(π/2) ln 2: adding the two gives the integral of ln(sin 2x / 2), which is the same integral again minus (π/2) ln 2.",
  };
};

// ---- Mellin transforms on [0, ∞) ----------------------------------------------

/** n! for small whole n. */
function factorial(n: number): number {
  let out = 1;
  for (let k = 2; k <= n; k++) out *= k;
  return out;
}

/**
 * Γ(s) as a node: (s − 1)! at whole s, a rational times √π at half-integers
 * (Γ(½) = √π, Γ(s + 1) = sΓ(s)), and Γ(s) as written otherwise.
 */
function gammaNode(s: number): Node {
  if (Number.isInteger(s) && s >= 1 && s <= 20) return number(factorial(s - 1));
  const half = s - 0.5;
  if (Number.isInteger(half) && half >= 0 && half <= 20) {
    // Γ(k + ½) = (2k)!/(4ᵏ k!) √π.
    const k = half;
    const c = rationalNodeOf(factorial(2 * k) / (4 ** k * factorial(k)))!;
    return multiply(c, power(id("pi"), divide(number(1), number(2))));
  }
  return call("Gamma", rationalNodeOf(s) ?? number(s));
}

/** B₂ₖ for k = 1…5. */
const BERNOULLI = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66];

/** ζ(s) as a node: rational·π^{s} at even s (Euler), ζ(s) as written otherwise. */
function zetaNode(s: number): Node {
  if (Number.isInteger(s) && s % 2 === 0 && s >= 2 && s <= 10) {
    const k = s / 2;
    // ζ(2k) = (−1)^{k+1} B₂ₖ (2π)^{2k} / (2 (2k)!).
    const c =
      ((-1) ** (k + 1) * BERNOULLI[k - 1] * 2 ** s) / (2 * factorial(s));
    return multiply(rationalNodeOf(c)!, power(id("pi"), number(s)));
  }
  return call("zeta", rationalNodeOf(s) ?? number(s));
}

/** a^{p} for rational a > 0 and p, written plainly. */
function rationalPower(a: number, p: number): Node {
  if (a === 1 || p === 0) return number(1);
  const base = rationalNodeOf(a)!;
  return p === 1 ? base : power(base, rationalNodeOf(p)!);
}

/**
 * ∫₀^∞ c·xᵐ·K(x) dx for the kernels whose Mellin transform is a textbook
 * constant:
 * - e^{−a xⁿ}: Γ((m+1)/n)/(n a^{(m+1)/n}), the Gaussian and Γ integrals
 * - 1/(e^{ax} − 1): Γ(m+1)ζ(m+1)/a^{m+1}, Bose–Einstein
 * - 1/(1 + xⁿ): π/(n sin(π(m+1)/n)), Euler's reflection through β
 * - sin(ax) with m = −1: (π/2)·sign a, Dirichlet
 * - e^{−ax}·ln x with m = 0: (ψ(1) − ln a)/a, where ψ(1) = Γ′(1) = −γ
 */
const mellin: Named = (f, variable, lower, upper) => {
  if (!isZeroBound(lower) || !isPlusInfinity(upper)) return undefined;
  let m = 0;
  const kernels: { node: Node; up: boolean }[] = [];
  const constants: { node: Node; up: boolean }[] = [];
  const xPower = (node: Node): number | undefined => {
    if (isVariable(node, variable)) return 1;
    if (isCall(node, "sqrt") && node.type === "FunctionCall")
      return isVariable(node.args[0], variable) ? 0.5 : undefined;
    if (
      node.type === "BinaryOperator" &&
      node.name === "Exponent" &&
      isVariable(node.left, variable) &&
      !dependsOn(node.right, variable)
    ) {
      const p = evaluate(node.right, {});
      return Number.isFinite(p) ? p : undefined;
    }
    return undefined;
  };
  for (const { node, inNumerator } of factorList(fold(f))) {
    if (!dependsOn(node, variable)) {
      constants.push({ node, up: inNumerator });
      continue;
    }
    const p = xPower(node);
    if (p !== undefined) m += inNumerator ? p : -p;
    else kernels.push({ node, up: inNumerator });
  }
  const c = constants.reduce<Node>(
    (acc, k) => (k.up ? multiply(acc, k.node) : divide(acc, k.node)),
    number(1)
  );
  const s = m + 1;
  const done = (node: Node, method: string) => ({
    node: multiply(c, node),
    method,
  });
  /** −a xⁿ as [a, n], a > 0, n > 0. */
  const monomial = (node: Node): [number, number] | undefined => {
    const poly = asQPoly(node, variable);
    if (poly === undefined) return undefined;
    const nonzero = poly
      .map((q, i) => [Q.toNumber(q), i] as const)
      .filter(([v]) => v !== 0);
    if (nonzero.length !== 1) return undefined;
    const [[v, n]] = nonzero;
    return n > 0 ? [-v, n] : undefined;
  };
  if (kernels.length === 1) {
    const [{ node: K, up }] = kernels;
    const exponent = up ? exponentOf(K) : undefined;
    const mono = exponent && monomial(exponent);
    if (mono && mono[0] > 0 && s > 0) {
      const [a, n] = mono;
      return done(
        divide(gammaNode(s / n), multiply(number(n), rationalPower(a, s / n))),
        "∫₀^∞ xᵐe^{−axⁿ} dx = Γ((m + 1)/n)/(n·a^{(m+1)/n}): substituting t = axⁿ turns it into Euler's integral for Γ."
      );
    }
    // 1/(e^{ax} − 1).
    if (
      !up &&
      K.type === "BinaryOperator" &&
      K.name === "Subtract" &&
      evaluate(K.right, {}) === 1
    ) {
      const e = exponentOf(K.left);
      const rate = e && rateIn(e, variable);
      if (rate !== undefined && rate > 0 && s > 1)
        return done(
          divide(multiply(gammaNode(s), zetaNode(s)), rationalPower(rate, s)),
          "∫₀^∞ xᵐ/(e^{ax} − 1) dx = Γ(m + 1)ζ(m + 1)/a^{m+1}: expanding 1/(e^{ax} − 1) = Σ e^{−kax} gives Γ(m + 1)/(ka)^{m+1} for each k."
        );
    }
    // 1/(1 + xⁿ).
    if (!up) {
      const poly = asQPoly(K, variable);
      if (poly !== undefined && poly.length >= 2) {
        const n = poly.length - 1;
        const plain =
          Q.isOne(poly[0]) &&
          Q.isOne(poly[n]) &&
          poly.slice(1, n).every((q) => Q.isZero(q));
        if (plain && s > 0 && s < n) {
          const angle = rationalNodeOf(s / n)!;
          return done(
            divide(
              id("pi"),
              multiply(number(n), call("sin", multiply(angle, id("pi"))))
            ),
            "∫₀^∞ xᵐ/(1 + xⁿ) dx = π/(n sin(π(m + 1)/n)): t = xⁿ makes it the beta integral B(s, 1 − s) = π/sin πs."
          );
        }
      }
    }
    // sin(ax)/x.
    if (up && m === -1 && isCall(K, "sin") && K.type === "FunctionCall") {
      const rate = rateIn(K.args[0], variable);
      if (rate !== undefined && rate !== 0)
        return done(
          divide(multiply(number(Math.sign(rate)), id("pi")), number(2)),
          "Dirichlet's integral: ∫₀^∞ sin(ax)/x dx = (π/2)·sign a."
        );
    }
  }
  // e^{−ax}·ln x.
  if (kernels.length === 2 && m === 0 && kernels.every((k) => k.up)) {
    const log = kernels.find((k) => isCall(k.node, "ln"));
    const exp = kernels.find((k) => exponentOf(k.node) !== undefined);
    if (
      log?.node.type === "FunctionCall" &&
      isVariable(log.node.args[0], variable) &&
      exp
    ) {
      const rate = rateIn(exponentOf(exp.node)!, variable);
      if (rate !== undefined && rate < 0) {
        const a = -rate;
        const psi1 = call("psi", number(1));
        const top =
          a === 1 ? psi1 : subtract(psi1, call("ln", rationalNodeOf(a)!));
        return done(
          a === 1 ? top : divide(top, rationalNodeOf(a)!),
          "∫₀^∞ e^{−ax} ln x dx = (ψ(1) − ln a)/a, the derivative of Γ(s)/aˢ at s = 1; ψ(1) = Γ′(1) = −γ, the Euler–Mascheroni constant."
        );
      }
    }
  }
  return undefined;
};

/**
 * King's rule: ∫ₐᵇ x·g(x) dx = (a + b)/2 ∫ₐᵇ g(x) dx when g(a + b − x) =
 * g(x). ∫₀^π x sin x/(1 + cos²x) dx = π²/4 this way.
 */
const king: Named = (f, variable, lower, upper) => {
  if (lower.kind !== "finite" || upper.kind !== "finite") return undefined;
  const factors = factorList(fold(f));
  const at = factors.findIndex(
    (k) => k.inNumerator && isVariable(k.node, variable)
  );
  if (at < 0) return undefined;
  const g = factors
    .filter((_, i) => i !== at)
    .reduce<Node>(
      (acc, k) => (k.inNumerator ? multiply(acc, k.node) : divide(acc, k.node)),
      number(1)
    );
  const a = lower.value;
  const b = upper.value;
  const symmetric = [0.13, 0.31, 0.47, 0.71, 0.89].every((t) => {
    const x = a + (b - a) * t;
    const u = evaluate(g, { [variable]: x });
    const v = evaluate(g, { [variable]: a + b - x });
    return Number.isFinite(u) && Math.abs(u - v) <= 1e-10 * (1 + Math.abs(u));
  });
  if (!symmetric) return undefined;
  const inner = exactly(fold(g), variable, lower, upper);
  if (inner === undefined) return undefined;
  return {
    node: multiply(
      divide(add(lower.node, upper.node), number(2)),
      X.toNode(inner)
    ),
    method:
      "King's rule: x ↦ a + b − x leaves g alone, so ∫ x g = ∫ (a + b − x) g, and the integral is (a + b)/2 times ∫ g.",
  };
};

/** Serret: ∫₀¹ ln(1 + x)/(1 + x²) dx = (π/8) ln 2, by x = tan θ and θ ↦ π/4 − θ. */
const serret: Named = (f, variable, lower, upper) => {
  if (!isZeroBound(lower) || !isOneBound(upper)) return undefined;
  const want = (x: number) => Math.log(1 + x) / (1 + x * x);
  const same = [0.1, 0.37, 0.62, 0.9].every(
    (x) => Math.abs(evaluate(f, { [variable]: x }) - want(x)) < 1e-12
  );
  if (!same) return undefined;
  return {
    node: multiply(divide(id("pi"), number(8)), call("ln", number(2))),
    method:
      "Serret's integral: x = tan θ gives ∫₀^{π/4} ln(1 + tan θ) dθ, and θ ↦ π/4 − θ turns ln(1 + tan θ) into ln 2 − ln(1 + tan θ), so twice the integral is (π/4) ln 2.",
  };
};

const NAMED: Named[] = [
  mellin,
  king,
  serret,
  powerOverLog,
  frullani,
  logOverSquare,
  dampedSine,
  logAffineCosine,
  logOneExp,
  logSine,
  mellinSeries,
  logMoment,
];

// ---- symmetry ----------------------------------------------------------------

function samplesIn(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = 1; i <= SAMPLES; i += 1) {
    // Irregular, so a period of the integrand cannot hide between them.
    const t = (i - 0.5 + 0.37 * Math.sin(i * 7.1)) / SAMPLES;
    out.push(a + (b - a) * Math.min(0.999, Math.max(0.001, t)));
  }
  return out;
}

function agreeAt(
  left: (x: number) => number,
  right: (x: number) => number,
  points: number[]
): boolean {
  let checked = 0;
  for (const x of points) {
    const l = left(x);
    const r = right(x);
    if (!Number.isFinite(l) || !Number.isFinite(r)) continue;
    if (Math.abs(l - r) > 1e-9 * Math.max(1, Math.abs(l), Math.abs(r)))
      return false;
    checked += 1;
  }
  return checked >= SAMPLES / 2;
}

/** ∫ of `g` over the bounds exactly, through an antiderivative. */
function exactly(
  g: Node,
  variable: string,
  lower: Bound,
  upper: Bound
): X.ExactValue | undefined {
  try {
    const result = definiteIntegral(
      g,
      integrate(g, variable),
      variable,
      lower,
      upper
    );
    return result.exact;
  } catch (error) {
    // No antiderivative, or a definite value refused: either way, not this.
    if (error instanceof IntegrationError || error instanceof Error)
      return undefined;
    throw error;
  }
}

function bySymmetry(
  f: Node,
  variable: string,
  lower: Bound,
  upper: Bound
): Omit<TheoremResult, "value"> | undefined {
  if (lower.kind !== "finite" || upper.kind !== "finite") return undefined;
  const a = lower.value;
  const b = upper.value;
  const reflected = fold(
    replaceIdentifier(
      f,
      variable,
      subtract(add(lower.node, upper.node), id(variable))
    )
  );
  const fx = (x: number) => evaluate(f, { [variable]: x });
  const fr = (x: number) => evaluate(reflected, { [variable]: x });
  const points = samplesIn(a, b);

  // Odd about the midpoint: f(a+b−x) = −f(x), so the integral is 0.
  if (agreeAt(fr, (x) => -fx(x), points)) {
    const symbolic = sameTree(reflected, fold(negative(f)));
    return {
      exact: X.ZERO,
      method: `The integrand is odd about the middle of the interval, f(${a + b === 0 ? "−x" : "a + b − x"}) = −f(x), so the two halves cancel.${symbolic ? "" : " The symmetry was checked at sample points, not proved."}`,
      proved: symbolic,
    };
  }

  const sum = fold(add(f, reflected));
  const h = (x: number) => fx(x) + fr(x);
  const half = (v: X.ExactValue) =>
    X.multiply(v, X.fromRational(Q.rational(1n, 2n)));

  // King's rule: f(x) + f(a+b−x) is a constant K, so the integral is K(b−a)/2.
  const values = points.map(h).filter(Number.isFinite);
  if (
    values.length >= SAMPLES / 2 &&
    values.every(
      (v) => Math.abs(v - values[0]) < 1e-9 * Math.max(1, Math.abs(v))
    )
  ) {
    for (const point of [
      lower.node,
      upper.node,
      divide(add(lower.node, upper.node), number(2)),
    ]) {
      const K = exactOf(replaceIdentifier(sum, variable, point));
      if (K === undefined || Math.abs(X.toNumber(K) - values[0]) > 1e-9)
        continue;
      const width = exactOf(subtract(upper.node, lower.node));
      if (width === undefined) break;
      return {
        exact: half(X.multiply(K, width)),
        method:
          "King's rule: f(x) + f(a + b − x) is the same constant K everywhere on the interval, and ∫ₐᵇ f = ½∫ₐᵇ (f(x) + f(a + b − x)) dx = K(b − a)/2. The sum was checked to be constant at sample points, not proved.",
        proved: false,
      };
    }
  }

  // f(x) + f(a+b−x) is something that integrates: the sum as folded, or the
  // numerator of f when f = N/(1 + k) with k(x)k(a+b−x) = 1.
  const candidates: Node[] = [];
  if (f.type === "BinaryOperator" && f.name === "Divide")
    candidates.push(f.left);
  candidates.push(sum);
  for (const candidate of candidates) {
    if (!agreeAt(h, (x) => evaluate(candidate, { [variable]: x }), points))
      continue;
    const whole = exactly(candidate, variable, lower, upper);
    if (whole === undefined) continue;
    const symbolic = sameTree(fold(candidate), sum);
    return {
      exact: half(whole),
      method: `Reflection: ∫ₐᵇ f(x) dx = ½∫ₐᵇ (f(x) + f(a + b − x)) dx, and that sum is a function with an antiderivative.${symbolic ? "" : " The sum was matched to it at sample points, not proved."}`,
      proved: symbolic,
    };
  }
  return undefined;
}

// ---- the whole thing ---------------------------------------------------------

/**
 * An exact value for `∫_lower^upper f` from a theorem about the interval, or
 * undefined. Checked numerically before it is returned.
 */
export function theoremDefinite(
  f: Node,
  variable: string,
  lower: Bound,
  upper: Bound
): TheoremResult | undefined {
  const integrand = fold(f);
  let found: Omit<TheoremResult, "value"> | undefined;
  for (const named of NAMED) {
    const hit = named(integrand, variable, lower, upper);
    if (hit === undefined) continue;
    const exact = exactOf(hit.node);
    if (exact === undefined) continue;
    found = { exact, method: hit.method, proved: true };
    break;
  }
  let bySymmetryRule = false;
  if (found === undefined) {
    found = bySymmetry(integrand, variable, lower, upper);
    bySymmetryRule = found !== undefined;
  }
  if (found === undefined) return undefined;
  // Cancelling halves needs each half to converge: 1/x on [−1, 1] is odd
  // and its ordinary improper integral diverges, yet it came back "proved 0"
  // (2026-11-24 review). A symmetry answer needs the integrand to have no
  // singularity inside and the integral to converge numerically.
  if (bySymmetryRule) {
    const fx = (x: number) => evaluate(integrand, { [variable]: x });
    const lo = Math.min(at(lower), at(upper));
    const hi = Math.max(at(lower), at(upper));
    if (
      !Number.isFinite(lo) ||
      !Number.isFinite(hi) ||
      interiorSingularity(fx, lo, hi) ||
      // |f|, not f: an odd pole cancels in the numbers exactly as it does in
      // the false proof, so only absolute convergence is evidence here.
      // Each half on its own, since |f| has a corner at the middle.
      quadrature((x) => Math.abs(fx(x)), lo, (lo + hi) / 2) === undefined ||
      quadrature((x) => Math.abs(fx(x)), (lo + hi) / 2, hi) === undefined
    )
      return undefined;
  }
  const value = X.toNumber(found.exact);
  const a = at(lower);
  const b = at(upper);
  const numeric = quadrature(
    (x) => evaluate(integrand, { [variable]: x }),
    Math.min(a, b),
    Math.max(a, b)
  );
  if (numeric !== undefined) {
    const signed = a <= b ? numeric : -numeric;
    if (Math.abs(signed - value) > 1e-6 * Math.max(1, Math.abs(value)))
      return undefined;
  } else if (!found.proved) return undefined;
  return { ...found, value };
}

/** For tests: the shape readers, which must be exact, not sampled. */
export const forTesting = { rateIn };
