/**
 * Logarithmic moments: ∫₀^∞ x^{s−1}(ln x)ᵏ K(x) dx = dᵏ/dsᵏ M(s), the k-th
 * derivative of K's Mellin transform M(s) = ∫₀^∞ x^{s−1}K(x) dx.
 *
 * For a kernel K = Σᵢ cᵢ e^{−aᵢxⁿ} (one n, rational aᵢ > 0),
 *
 *     M(s) = Γ(s/n)/n · Σᵢ cᵢ aᵢ^{−s/n},
 *
 * by t = aᵢxⁿ in Euler's integral. Its derivatives come from Γ's Taylor
 * series, ln Γ(s₀ + ε) = ln Γ(s₀) + Σ ψ^{(m−1)}(s₀)εᵐ/m!, with the
 * polygamma values at whole and half-integer s₀ exact:
 *
 *     ψ(1) = −γ,  ψ(½) = −γ − 2 ln 2,
 *     ψ^{(m)}(1) = (−1)^{m+1} m! ζ(m+1),  ψ^{(m)}(½) = (2^{m+1} − 1)ψ^{(m)}(1),
 *     ψ^{(m)}(s + 1) = ψ^{(m)}(s) + (−1)ᵐ m!/s^{m+1}.
 *
 * At s₀/n = 0 Γ has a pole, and the integral converges only because
 * Σcᵢ = 0 cancels it (Frullani's case): then the product is a power series
 * again and the same reading applies. Everything is exact: γ, ln p, π and
 * ζ(odd) are atoms of exact.ts.
 *
 * Gaussian log-moments, ∫₀^∞ e^{−x²} ln²x dx, and the logarithmic Frullani
 * integral ∫₀^∞ (e^{−2x} − e^{−3x}) ln x/x dx are both this.
 */
import {
  call,
  dependsOn,
  evaluate,
  expand,
  fold,
  id,
  multiply,
  negative,
  number,
  quotientFactors,
  replaceSubtree,
  topLevelTerms,
  type Node,
} from "../symbolic";
import * as X from "./exact";
import * as Q from "./rational";
import { specialValue } from "./specialValues";
import type { Bound } from "./definite";

/** Truncated power series in ε with exact coefficients. */
type Ser = X.ExactValue[];

const K_MAX = 4;

function serMul(a: Ser, b: Ser): Ser {
  const out: Ser = Array.from({ length: K_MAX + 1 }, () => X.ZERO);
  for (let i = 0; i <= K_MAX; i++)
    for (let j = 0; i + j <= K_MAX; j++)
      out[i + j] = X.add(out[i + j], X.multiply(a[i], b[j]));
  return out;
}

const serAdd = (a: Ser, b: Ser): Ser => a.map((v, i) => X.add(v, b[i]));
const serScale = (a: Ser, c: X.ExactValue): Ser =>
  a.map((v) => X.multiply(v, c));

/** exp of a series with no constant term. */
function serExp(a: Ser): Ser {
  let out: Ser = [
    X.fromInteger(1),
    ...Array.from({ length: K_MAX }, () => X.ZERO),
  ];
  let power: Ser = out;
  for (let j = 1; j <= K_MAX; j++) {
    power = serScale(
      serMul(power, a),
      X.fromRational(Q.rational(1n, BigInt(j)))
    );
    out = serAdd(out, power);
  }
  return out;
}

function factorial(n: number): bigint {
  let out = 1n;
  for (let k = 2n; k <= BigInt(n); k++) out *= k;
  return out;
}

/** ψ^{(m)}(q) for whole or half-integer q > 0. */
function polygamma(m: number, q: Q.Rational): X.ExactValue | undefined {
  if (m === 0) return specialValue("psi", [X.fromRational(q)]);
  const zeta = specialValue("zeta", [X.fromInteger(m + 1)]);
  if (zeta === undefined) return undefined;
  const sign = m % 2 === 1 ? 1n : -1n; // (−1)^{m+1}
  const atOne = X.multiply(
    X.fromRational(Q.rational(sign * factorial(m))),
    zeta
  );
  let base: Q.Rational;
  let value: X.ExactValue;
  if (Q.isInteger(q)) {
    base = Q.ONE;
    value = atOne;
  } else if (q.d === 2n) {
    base = Q.rational(1n, 2n);
    value = X.multiply(
      X.fromRational(Q.rational(2n ** BigInt(m + 1) - 1n)),
      atOne
    );
  } else return undefined;
  // Up from the base by ψ^{(m)}(s + 1) = ψ^{(m)}(s) + (−1)ᵐ m!/s^{m+1}.
  const step = m % 2 === 0 ? 1n : -1n;
  for (let s = base; Q.compare(s, q) < 0; s = Q.add(s, Q.ONE))
    value = X.add(
      value,
      X.fromRational(
        Q.divide(Q.rational(step * factorial(m)), Q.pow(s, BigInt(m + 1)))
      )
    );
  return Q.compare(base, q) > 0 ? undefined : value;
}

/** Γ(q + ε/n) as a series in ε, q > 0 whole or half-integer. */
function gammaSeries(q: Q.Rational, n: number): Ser | undefined {
  const g0 = specialValue("Gamma", [X.fromRational(q)]);
  if (g0 === undefined) return undefined;
  const log: Ser = [X.ZERO];
  for (let m = 1; m <= K_MAX; m++) {
    const p = polygamma(m - 1, q);
    if (p === undefined) return undefined;
    // ψ^{(m−1)}(q)(ε/n)ᵐ/m!
    log.push(
      X.multiply(
        p,
        X.fromRational(Q.rational(1n, factorial(m) * BigInt(n) ** BigInt(m)))
      )
    );
  }
  return serScale(serExp(log), g0);
}

/** a^{−(s₀ + ε)/n} as a series in ε. */
function powerSeries(
  a: Q.Rational,
  s0: Q.Rational,
  n: number
): Ser | undefined {
  const lead = X.power(
    X.fromRational(a),
    Q.negate(Q.divide(s0, Q.rational(BigInt(n))))
  );
  const ln = X.logarithm(a);
  if (lead === undefined || ln === undefined) return undefined;
  const rate = X.multiply(ln, X.fromRational(Q.rational(-1n, BigInt(n))));
  const linear: Ser = [
    X.ZERO,
    rate,
    ...Array.from({ length: K_MAX - 1 }, () => X.ZERO),
  ];
  return serScale(serExp(linear), lead);
}

/** c·e^{−a xⁿ} read off a term, checked at several points. */
function exponentialTerm(
  term: Node,
  x: string
): { c: Q.Rational; a: Q.Rational; n: number } | undefined {
  const g = (v: number) => Math.log(Math.abs(evaluate(term, { [x]: v })));
  const sign = Math.sign(evaluate(term, { [x]: 1 }));
  const [g1, g2, g3] = [g(1), g(2), g(3)];
  if (![g1, g2, g3].every(Number.isFinite) || sign === 0) return undefined;
  for (const n of [1, 2]) {
    const a = -(g2 - g1) / (2 ** n - 1);
    if (Math.abs(g3 - g1 + a * (3 ** n - 1)) > 1e-9 * Math.max(1, Math.abs(g3)))
      continue;
    const c = sign * Math.exp(g1 + a);
    const aq = nice(a);
    const cq = nice(c);
    if (!aq || !cq || !(a > 0)) continue;
    // Checked at more points, sign included.
    const ok = [0.4, 1.7, 2.6].every((v) => {
      const want = c * Math.exp(-a * v ** n);
      return (
        Math.abs(evaluate(term, { [x]: v }) - want) <=
        1e-9 * Math.max(1e-300, Math.abs(want))
      );
    });
    if (ok) return { c: cq, a: aq, n };
  }
  return undefined;
}

/** The rational r when the node is r·ln x, checked at sample points. */
function logMultiple(node: Node, x: string): number | undefined {
  const r = evaluate(node, { [x]: Math.E });
  if (!Number.isFinite(r) || r === 0) return undefined;
  for (const v of [0.3, 2, 5])
    if (
      Math.abs(evaluate(node, { [x]: v }) - r * Math.log(v)) >
      1e-10 * Math.max(1, Math.abs(r))
    )
      return undefined;
  return nice(r) ? r : undefined;
}

interface MomentTerm {
  /** The power of x, the power of ln x, and the kernel's n. */
  m: number;
  k: number;
  n: number;
  /** c·e^{−a xⁿ}, c including every constant factor of the term. */
  c: Q.Rational;
  a: Q.Rational;
}

/** One term read as c·xᵐ(ln x)ᵏe^{−a xⁿ}, or undefined. */
function momentTerm(term: Node, x: string): MomentTerm | undefined {
  const factors: { node: Node; inNumerator: boolean }[] = [];
  quotientFactors(fold(term), true, factors);
  let constant = 1;
  let m = 0;
  let k = 0;
  const kernel: Node[] = [];
  for (const { node, inNumerator } of factors) {
    if (!dependsOn(node, x)) {
      const v = evaluate(node, {});
      if (!Number.isFinite(v)) return undefined;
      constant = inNumerator ? constant * v : constant / v;
      continue;
    }
    // xᵖ
    const xp = evaluate(node, { [x]: Math.E });
    const asPower = Math.log(xp);
    if (
      Number.isFinite(asPower) &&
      [0.5, 2, 3].every(
        (v) =>
          Math.abs(evaluate(node, { [x]: v }) - v ** asPower) <
          1e-10 * Math.max(1, v ** asPower)
      )
    ) {
      m += inNumerator ? asPower : -asPower;
      continue;
    }
    // (r ln x)ʲ
    let base = node;
    let j = 1;
    if (
      node.type === "BinaryOperator" &&
      node.name === "Exponent" &&
      !dependsOn(node.right, x)
    ) {
      const e = evaluate(node.right, {});
      if (Number.isInteger(e) && e > 0) {
        base = node.left;
        j = e;
      }
    }
    const r = logMultiple(base, x);
    if (r !== undefined && inNumerator) {
      constant *= r ** j;
      k += j;
      continue;
    }
    if (!inNumerator) return undefined;
    kernel.push(node);
  }
  if (kernel.length === 0) return undefined;
  const t = exponentialTerm(
    kernel.reduce((a, b) => multiply(a, b)),
    x
  );
  const cq = nice(constant);
  if (!t || !cq) return undefined;
  return { m, k, n: t.n, c: Q.multiply(cq, t.c), a: t.a };
}

export function logMoment(
  f: Node,
  x: string,
  lower: Bound,
  upper: Bound
): { node: Node; method: string } | undefined {
  if (!(lower.kind === "finite" && lower.value === 0)) return undefined;
  if (!(upper.kind === "infinite" && upper.sign === 1)) return undefined;
  // Term by term: the powers of x, of ln x and the kernel's n must agree,
  // so the terms share one Mellin variable and their transforms add.
  const parts: MomentTerm[] = [];
  for (const { term, negated } of topLevelTerms(fold(expand(f).node))) {
    const t = momentTerm(term, x);
    if (!t) return undefined;
    const [first] = parts;
    if (first && (first.m !== t.m || first.k !== t.k || first.n !== t.n))
      return undefined;
    parts.push(negated ? { ...t, c: Q.negate(t.c) } : t);
  }
  if (parts.length === 0) return undefined;
  const [{ m, k, n }] = parts;
  if (k > K_MAX - 1) return undefined;
  const mq = nice(m);
  if (!mq) return undefined;
  const s0 = Q.add(mq, Q.ONE);
  const q = Q.divide(s0, Q.rational(BigInt(n)));
  // Without a logarithm only Frullani’s case is new: a plain moment is Γ’s.
  if (k === 0 && !Q.isZero(q)) return undefined;
  // Σ cᵢ aᵢ^{−s/n}
  let G: Ser = Array.from({ length: K_MAX + 1 }, () => X.ZERO);
  for (const { c, a } of parts) {
    const p = powerSeries(a, s0, n);
    if (!p) return undefined;
    G = serAdd(G, serScale(p, X.fromRational(c)));
  }
  let gamma: Ser | undefined;
  if (Q.isZero(q)) {
    // Γ(ε/n) = n·Γ(1 + ε/n)/ε: needs G(0) = 0, then G/ε is a series.
    if (G[0].length !== 0) return undefined;
    gamma = gammaSeries(Q.ONE, n);
    if (!gamma) return undefined;
    gamma = serScale(gamma, X.fromInteger(n));
    G = [...G.slice(1), X.ZERO];
    if (k > K_MAX - 1) return undefined;
  } else if (Q.isNegative(q)) return undefined;
  else gamma = gammaSeries(q, n);
  if (!gamma) return undefined;
  const M = serScale(
    serMul(gamma, G),
    X.fromRational(Q.rational(1n, BigInt(n)))
  );
  const value = X.multiply(M[k], X.fromRational(Q.rational(factorial(k))));
  return {
    node: evaluable(X.toNode(value)),
    method:
      k === 0
        ? `Frullani’s integral: the Mellin transform Γ(s/${n})/${n}·Σ cᵢaᵢ^{−s/${n}} at s = 0, where Γ’s pole is cancelled because Σ cᵢ = 0, leaving −(1/${n})Σ cᵢ ln aᵢ.`
        : `The ${k === 1 ? "first" : k === 2 ? "second" : "third"} derivative in s of the Mellin transform ∫₀^∞ x^{s−1}K(x)dx = Γ(s/${n})/${n}·Σ cᵢaᵢ^{−s/${n}} of the exponential kernel, at s = ${Q.toNumber(s0)}: each ln x is a d/ds, and Γ's derivatives are polygamma values (ψ(1) = −γ, ψ(½) = −γ − 2 ln 2, ψ′ = ζ(2)…).`,
  };
}

/** v as p/q with q ≤ 1000, when it is one to within rounding. */
function nice(v: number): Q.Rational | undefined {
  if (!Number.isFinite(v)) return undefined;
  for (let q = 1; q <= 1000; q++) {
    const p = Math.round(v * q);
    if (Math.abs(v * q - p) < 1e-9 * Math.max(1, Math.abs(v * q)))
      return Q.rational(BigInt(p), BigInt(q));
  }
  return undefined;
}

/**
 * The value with its atoms written as calls that evaluate: γ as −ψ(1),
 * ζ(3) as ζ(3). The exact reduction reads them back as the same atoms.
 */
function evaluable(node: Node): Node {
  let out = replaceSubtree(node, id("gamma"), negative(call("psi", number(1))));
  for (const k of [3, 5, 7])
    out = replaceSubtree(out, id(`zeta_${k}`), call("zeta", number(k)));
  return out;
}
