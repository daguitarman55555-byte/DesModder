/**
 * Exact solutions of second-order initial value problems, y(x₀) and y′(x₀)
 * given, for the ODE rows the first-order solver leaves numerical.
 *
 * - **Linear**, y″ + P y′ + Q y = F: a basis of the homogeneous equation from
 *   constant coefficients (the characteristic roots), Euler–Cauchy (the
 *   indicial roots), or polynomial solutions (Legendre, Hermite, Chebyshev,
 *   Laguerre and the like, with reduction of order for a second one); the
 *   forcing by variation of parameters; the constants by Cramer's rule, so
 *   they stay exact.
 * - **y missing**, y″ = G(x, y′): first order in v = y′, then integrated.
 * - **x missing**, y″ = G(y, y′): v dv/dy = G, then dy/dx = v(y).
 *
 * The first-order steps are separable or linear. Every answer is checked
 * against the equation and both initial values before it is returned.
 */
import type { Config } from "../../text-mode-core";
import * as Q from "./rational";
import { integrate } from "./integrate";
import { solveAcrossBreaks } from "./piecewise";
import { tools } from "./pdeExact";
import { cancelExponentials, firstOrder, integrateX } from "./odeExact1";
import {
  add,
  call,
  constantValue,
  dependsOn,
  differentiate,
  divide,
  evaluate,
  fold,
  functionCall,
  id,
  multiply,
  negative,
  number,
  power,
  replaceIdentifier,
  subtract,
  visit,
  type Node,
} from "../symbolic";

const L = String.raw;
const { tidy, signedAt, dropAbs, rationalOf, surdLatex, template } = tools;

export class ODE2Error extends Error {}

/** The row as residual R(x, Y, Y1, Y2) = 0, with its two initial values. */
export interface ODE2Input {
  residual: Node;
  /** The row's own names for x, y, y′ and y″. */
  names: { x: string; y: string; y1: string; y2: string };
  x0: number;
  y0: number;
  y1: number;
  /** Slider values: the names stay letters in the answer. */
  parameters?: Record<string, number>;
  /**
   * A boundary value problem: y(x) = y here instead of y′(x₀) = y1. The
   * general solution's two constants are fitted to the two values.
   */
  boundary?: { x: number; y: number };
}

/**
 * The values of the graph's sliders while a problem is solved. A slider stays
 * a letter in the answer, which is then live in it; its value only decides
 * which case applies and checks the answer.
 */
let parameters: Record<string, number> = {};
const at = (node: Node, bind: Record<string, number>) =>
  evaluate(node, { ...parameters, ...bind });
const hasParameters = (node: Node) =>
  Object.keys(parameters).some((name) => dependsOn(node, name));
const X = "x";

/** A number as a node: rational, or a rational multiple of π. */
function numNode(cfg: Config, v: number): Node {
  const r = rationalOf(v);
  if (r) return template(cfg, Q.toLatex(r));
  const k = rationalOf(v / Math.PI);
  if (k) return template(cfg, L`${Q.toLatex(k)}\pi`);
  // A surd: v² rational, as √7 in W = √7/2·e^{x}.
  const s = rationalOf(v * v);
  if (s && !Q.isNegative(s)) {
    const root = template(cfg, surdLatex(s));
    return v < 0 ? negative(root) : root;
  }
  return number(v);
}

const q = (r: Q.Rational) => L`\left(${Q.toLatex(r)}\right)`;

const eAt = (node: Node, x0: Node) => fold(replaceIdentifier(node, X, x0));

// ---- the homogeneous basis --------------------------------------------------

/** The roots of λ² + Pλ + Qc as two functions of X. */
function rootBasis(
  P: Q.Rational,
  Qc: Q.Rational,
  euler: boolean
): [string, string] {
  // Euler–Cauchy writes e^{rX} as X^r and X as ln X.
  const alpha = Q.divide(Q.negate(P), Q.rational(2n));
  const disc = Q.subtract(Q.multiply(alpha, alpha), Qc);
  const exp = (r: Q.Rational) =>
    Q.isZero(r) ? "1" : euler ? L`X^{${Q.toLatex(r)}}` : L`e^{${q(r)}X}`;
  const lin = euler ? L`\ln\left(X\right)` : "X";
  if (Q.isZero(disc)) return [exp(alpha), L`${lin}${exp(alpha)}`];
  const root = Q.isNegative(disc) ? Q.negate(disc) : disc;
  const w = Math.sqrt(Q.toNumber(root));
  const wq = rationalOf(w);
  if (!Q.isNegative(disc) && wq)
    return [exp(Q.add(alpha, wq)), exp(Q.subtract(alpha, wq))];
  const [c, s] = Q.isNegative(disc) ? [L`\cos`, L`\sin`] : [L`\cosh`, L`\sinh`];
  const arg = L`${surdLatex(root)}${lin}`;
  return [
    L`${exp(alpha)}${c}\left(${arg}\right)`,
    L`${exp(alpha)}${s}\left(${arg}\right)`,
  ];
}

function constantOf(node: Node): Q.Rational | undefined {
  if (dependsOn(node, X) || hasParameters(node)) return undefined;
  return rationalOf(constantValue(node) ?? at(node, {}));
}

/** Polynomial solutions of a₂y″ + a₁y′ + a₀y = 0, up to degree 8. */
function polynomialSolutions(a2: Node, a1: Node, a0: Node): Node[] {
  const D = 9;
  const xs = Array.from({ length: 16 }, (_, i) => -0.93 + (1.86 * i) / 15);
  const rows = xs.map((x) => {
    const A2 = at(a2, { x });
    const A1 = at(a1, { x });
    const A0 = at(a0, { x });
    return Array.from(
      { length: D },
      (_, k) =>
        A2 * k * (k - 1) * x ** Math.max(k - 2, 0) * (k >= 2 ? 1 : 0) +
        A1 * k * x ** Math.max(k - 1, 0) * (k >= 1 ? 1 : 0) +
        A0 * x ** k
    );
  });
  // Row reduction; the free columns give the null space.
  const m = rows.map((r) => [...r]);
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < D && row < m.length; col++) {
    let best = row;
    for (let r = row + 1; r < m.length; r++)
      if (Math.abs(m[r][col]) > Math.abs(m[best][col])) best = r;
    if (Math.abs(m[best][col]) < 1e-9) continue;
    [m[row], m[best]] = [m[best], m[row]];
    const lead = m[row][col];
    for (let j = 0; j < D; j++) m[row][j] /= lead;
    for (let r = 0; r < m.length; r++)
      if (r !== row && m[r][col] !== 0) {
        const f = m[r][col];
        for (let j = 0; j < D; j++) m[r][j] -= f * m[row][j];
      }
    pivots.push(col);
    row++;
  }
  const out: Node[] = [];
  for (let free = 0; free < D; free++) {
    if (pivots.includes(free)) continue;
    const c = new Array<number>(D).fill(0);
    c[free] = 1;
    pivots.forEach((pc, r) => (c[pc] = -m[r][free]));
    let poly: Node | undefined;
    let ok = true;
    c.forEach((v, k) => {
      if (Math.abs(v) < 1e-10) return;
      const r = rationalOf(v);
      if (!r) {
        ok = false;
        return;
      }
      const term = multiply(numberQ(r), power(id(X), number(k)));
      poly = poly ? add(poly, term) : term;
    });
    if (ok && poly) out.push(fold(poly));
  }
  return out;
}

function numberQ(r: Q.Rational): Node {
  return divide(number(Number(r.n)), number(Number(r.d)));
}

// The first-order steps live in odeExact1.

// ---- methods ---------------------------------------------------------------

interface Problem {
  cfg: Config;
  R: Node;
  x0: Node;
  y0: Node;
  y1: Node;
  /** y(x₁) = y₁ in place of y′(x₀), for a boundary value problem. */
  boundary?: { x: Node; y: Node };
}

function linear(p: Problem): Node | undefined {
  const { R } = p;
  const names = ["Y", "Y1", "Y2"];
  const coef = names.map((k) => fold(differentiate(R, k)));
  if (coef.some((c) => names.some((k) => dependsOn(c, k)))) return undefined;
  const [a0, a1, a2] = coef;
  if (constantValue(a2) === 0) return undefined;
  const s = fold(names.reduce((n, k) => replaceIdentifier(n, k, number(0)), R));
  const P = fold(divide(a1, a2));
  const Qc = fold(divide(a0, a2));
  const F = fold(divide(negative(s), a2));
  let basis: Node[] | undefined;
  const Pq = constantOf(P);
  const Qq = constantOf(Qc);
  const lettered =
    !Pq || !Qq
      ? !dependsOn(P, X) &&
        !dependsOn(Qc, X) &&
        (hasParameters(P) || hasParameters(Qc))
      : false;
  if (lettered)
    basis = letteredBasis(P, Qc, constantValue(F) === 0 ? p.x0 : undefined);
  else if (Pq && Qq) {
    // Translation invariant: written in x − x₀, so the constants stay simple.
    // Not with forcing: e^{x−1}·e^{x} would not cancel inside the integrals.
    const shift = constantValue(F) === 0 ? fold(subtract(id(X), p.x0)) : id(X);
    basis = rootBasis(Pq, Qq, false).map((s2) =>
      replaceIdentifier(template(p.cfg, s2), "X", shift)
    );
  } else {
    const xp = constantOf(fold(multiply(id(X), P)));
    const xq = constantOf(fold(multiply(power(id(X), number(2)), Qc)));
    const eulerOk =
      [0.7, 1.9].every((v) => {
        const a = at(P, { x: v }) * v;
        const b = at(Qc, { x: v }) * v * v;
        return (
          xp &&
          xq &&
          Math.abs(a - Q.toNumber(xp)) < 1e-9 &&
          Math.abs(b - Q.toNumber(xq)) < 1e-9
        );
      }) &&
      xp &&
      xq;
    const normal = eulerOk ? undefined : normalForm(p, P, Qc);
    let bessel: BesselFit | undefined;
    if (eulerOk)
      basis = rootBasis(Q.subtract(xp, Q.ONE), xq, true).map((s2) =>
        replaceIdentifier(template(p.cfg, s2), "X", id(X))
      );
    else if (normal) basis = normal;
    else if ((bessel = besselFit(p, P, Qc))) {
      if (constantValue(F) === 0 && !p.boundary)
        return besselSolution(p, bessel);
      basis = besselBasis(bessel);
    } else {
      const polys = polynomialSolutions(a2, a1, a0);
      // Homogeneous data on one polynomial solution: a multiple of it.
      if (constantValue(F) === 0 && !p.boundary) {
        const x0 = at(p.x0, {});
        const [v0, v1] = [at(p.y0, {}), at(p.y1, {})];
        for (const y1 of polys) {
          const d1 = fold(differentiate(y1, X));
          const [a, b] = [at(y1, { x: x0 }), at(d1, { x: x0 })];
          const k = Math.abs(a) > 1e-12 ? v0 / a : v1 / b;
          if (
            Math.abs(k * a - v0) < 1e-9 * (1 + Math.abs(v0)) &&
            Math.abs(k * b - v1) < 1e-9 * (1 + Math.abs(v1))
          ) {
            const r = rationalOf(k);
            if (r) return multiply(template(p.cfg, Q.toLatex(r)), y1);
          }
        }
      }
      if (polys.length === 0 && constantValue(F) === 0 && !p.boundary) {
        const changed = liouvilleForm(p, P, Qc);
        if (changed) return changed;
      }
      if (polys.length >= 2) basis = polys.slice(0, 2);
      else if (polys.length === 1) {
        const [y1] = polys;
        try {
          const mu = tidy(
            power(id("e"), negative(dropAbs(integrate(P, X), X)))
          );
          const y2 = fold(
            multiply(y1, integrate(tidy(divide(mu, power(y1, number(2)))), X))
          );
          basis = [y1, y2];
        } catch {
          basis = [y1, y1];
        }
      }
    }
  }
  if (!basis) return undefined;
  const [y1, y2] = basis.map((b) => tidy(b));
  let yp: Node = number(0);
  const guessed =
    Pq && Qq && constantValue(F) !== 0
      ? undetermined(p.cfg, P, Qc, F)
      : undefined;
  if (guessed) yp = guessed;
  else if (constantValue(F) !== 0) {
    // Abel: W = k·e^{−∫P}, so cos² + sin² never reaches the integrator.
    const raw = subtract(
      multiply(y1, differentiate(y2, X)),
      multiply(y2, differentiate(y1, X))
    );
    const c = at(p.x0, {});
    const near = [c - 0.3, c - 0.1, c, c + 0.1, c + 0.3, c + 0.5];
    const abel = tidy(
      power(id("e"), negative(dropAbs(integrate(P, X), X, near)))
    );
    const k = at(raw, { x: c + 0.1 }) / at(abel, { x: c + 0.1 });
    const W = tidy(multiply(numNode(p.cfg, k), abel));
    const vop = (u: Node) =>
      integrateX(cancelExponentials(tidy(divide(multiply(u, F), W)), X), X);
    const I1 = vop(y2);
    const I2 = vop(y1);
    yp = tidy(subtract(multiply(y2, I2), multiply(y1, I1)));
  }
  const d = (n: Node) => fold(differentiate(n, X));
  const r0 = fold(subtract(p.y0, eAt(yp, p.x0)));
  const r1 = fold(subtract(p.y1, eAt(d(yp), p.x0)));
  if (y1 === y2) {
    // One polynomial solution: enough when the data is a multiple of it.
    const c = divide(r0, eAt(y1, p.x0));
    return add(yp, multiply(c, y1));
  }
  const a = eAt(y1, p.x0);
  const b = eAt(y2, p.x0);
  // The second condition: the slope at x₀, or the value at x₁.
  const B = p.boundary;
  const c = B ? eAt(y1, B.x) : eAt(d(y1), p.x0);
  const e = B ? eAt(y2, B.x) : eAt(d(y2), p.x0);
  if (B) {
    const r = fold(subtract(B.y, eAt(yp, B.x)));
    const det = at(subtract(multiply(a, e), multiply(b, c)), {});
    // y(x₀) and y(x₁) fix nothing when the two points are a half-period
    // apart and the basis vanishes at both: no solution, or infinitely many.
    if (!(Math.abs(det) > 1e-12)) return undefined;
    const C1 = numNode(
      p.cfg,
      at(subtract(multiply(r0, e), multiply(b, r)), {}) / det
    );
    const C2 = numNode(
      p.cfg,
      at(subtract(multiply(a, r), multiply(c, r0)), {}) / det
    );
    return add(yp, add(multiply(C1, y1), multiply(C2, y2)));
  }
  const det = subtract(multiply(a, e), multiply(b, c));
  const C1 = tidy(divide(subtract(multiply(r0, e), multiply(b, r1)), det));
  const C2 = tidy(divide(subtract(multiply(a, r1), multiply(c, r0)), det));
  return add(yp, add(multiply(C1, y1), multiply(C2, y2)));
}

/**
 * y″ + Py′ + Qy = 0 with P and Q constants written in sliders: the family
 * e^{rx} gives P(r)e^{rx} = (r² + Pr + Q)e^{rx}, so r is a root of
 * r² + Pr + Q, here written in the letters. Which case holds, oscillating,
 * two real roots or one double root, is read from the sliders' values; the
 * answer is the formula for that case, live in the sliders within it.
 */
function letteredBasis(P: Node, Qc: Node, x0?: Node): Node[] {
  const t = x0 ? fold(subtract(id(X), x0)) : id(X);
  const alpha = fold(divide(negative(P), number(2)));
  const D = tidy(subtract(divide(power(P, number(2)), number(4)), Qc));
  const d = at(D, {});
  const e = (r: Node) => power(id("e"), multiply(r, t));
  const root = (u: Node) => signedAt(tidy(call("sqrt", u)), parameters);
  if (Math.abs(d) < 1e-12) return [e(alpha), multiply(t, e(alpha))];
  if (d > 0) {
    const w = root(D);
    return [e(fold(add(alpha, w))), e(fold(subtract(alpha, w)))];
  }
  const w = root(tidy(negative(D)));
  return [
    multiply(e(alpha), call("cos", multiply(w, t))),
    multiply(e(alpha), call("sin", multiply(w, t))),
  ];
}

/**
 * The normal form: y = m·u with m = e^{−½∫P} removes the y′ term, leaving
 * u″ + I u = 0 with the invariant I = Q − P′/2 − P²/4. When I is a constant,
 * or k/x², u has the constant-coefficient or Euler–Cauchy basis and
 * y = m·u. Bessel's equation of order ½ is the textbook case: P = 1/x,
 * I = 1, so y = (A cos x + B sin x)/√x.
 */
function normalForm(p: Problem, P: Node, Qc: Node): Node[] | undefined {
  const c = at(p.x0, {});
  const near = [c - 0.3, c - 0.1, c, c + 0.1, c + 0.3, c + 0.5];
  const m = tidy(
    power(
      id("e"),
      negative(divide(dropAbs(integrate(P, X), X, near), number(2)))
    )
  );
  const I = fold(
    subtract(
      subtract(Qc, divide(differentiate(P, X), number(2))),
      divide(power(P, number(2)), number(4))
    )
  );
  const xs = [c + 0.1, c + 0.37, c + 0.71];
  const steady = (scale: (x: number) => number) => {
    const ks = xs.map((x) => at(I, { x }) * scale(x));
    return ks.every((k) => Math.abs(k - ks[0]) <= 1e-9 * (1 + Math.abs(k)))
      ? rationalOf(ks[0])
      : undefined;
  };
  const k = steady(() => 1);
  const kEuler = k ? undefined : steady((x) => x * x);
  if (!k && !kEuler) return undefined;
  const basis = k
    ? rootBasis(Q.ZERO, k, false)
    : rootBasis(Q.negate(Q.ONE), kEuler!, true);
  return basis.map((s) =>
    fold(multiply(m, replaceIdentifier(template(p.cfg, s), "X", id(X))))
  );
}

/**
 * Bessel's equation behind a gauge and a change of variable. In normal form,
 * y = m·u with m = e^{−½∫P}, the equation is u″ + I u = 0. The functions
 * √(ψ/ψ′)·Z_ν(λψ), Z_ν solving Bessel's equation of order ν, satisfy exactly
 * that equation when
 *
 *   I = ψ′²·(λ² − (ν² − ¼)/ψ²) + ½{ψ, x},
 *
 * {ψ, x} = ψ‴/ψ′ − (3/2)(ψ″/ψ′)² the Schwarzian derivative (Liouville's
 * transformation of a normal form). So for a candidate ψ, K = (I − ½{ψ, x})/ψ′²
 * must be α + β/ψ², and then λ² = α, ν² = ¼ − β. The candidates come from
 * the equation: x, the argument of each logarithm in it, x^a with 2a the
 * constant x(xh′)′/h for h = x(x²I)′, and e^{bx} with 2b = I″/I′.
 *
 * For ν not a whole number the basis is m√(ψ/ψ′)·J_{±ν}(λψ) (I_{±ν} when
 * α < 0), which avoids Y_ν: J_ν and J_{−ν} are independent then, their
 * Wronskian −2 sin(νπ)/(πz). A whole ν needs Y_ν and is left to the other
 * methods. Benchmark O09 is ψ = ln x, ν = ⅓, λ = 1, m√(ψ/ψ′) = eˣ.
 */
interface BesselFit {
  /** m√(ψ/ψ′), the factor in front. */
  gauge: Node;
  /** λψ, the Bessel functions' argument. */
  z: Node;
  nu: Q.Rational;
  family: "BesselJ" | "BesselI";
}

function besselFit(p: Problem, P: Node, Qc: Node): BesselFit | undefined {
  if (hasParameters(P) || hasParameters(Qc)) return undefined;
  const c = at(p.x0, {});
  const xs = [c, c + 0.13, c + 0.41, c + 0.77, c + 1.1];
  const I = fold(
    subtract(
      subtract(Qc, divide(differentiate(P, X), number(2))),
      divide(power(P, number(2)), number(4))
    )
  );
  const d = (n: Node) => fold(differentiate(n, X));
  const steady = (n: Node) => {
    const vs = xs.map((x) => at(n, { x }));
    return vs.every(
      (v) =>
        Number.isFinite(v) && Math.abs(v - vs[0]) <= 1e-9 * (1 + Math.abs(v))
    )
      ? rationalOf(vs[0])
      : undefined;
  };
  const candidates = new Map<string, Node>([["x", id(X)]]);
  const lnArgs = (n: Node) =>
    visit(n, (child) => {
      if (
        child.type === "FunctionCall" &&
        child.callee.symbol === "ln" &&
        child.args.length === 1 &&
        dependsOn(child.args[0], X)
      )
        candidates.set(JSON.stringify(child), child);
    });
  lnArgs(P);
  lnArgs(Qc);
  try {
    const h = fold(
      multiply(id(X), d(fold(multiply(power(id(X), number(2)), I))))
    );
    const twoA = steady(fold(divide(multiply(id(X), d(h)), h)));
    if (twoA && !Q.isZero(twoA)) {
      const a = Q.divide(twoA, Q.rational(2n));
      if (!Q.isOne(a)) candidates.set("power", power(id(X), numberQ(a)));
    }
  } catch {
    // No power of x.
  }
  try {
    const dI = d(I);
    const twoB = steady(fold(divide(d(dI), dI)));
    if (twoB && !Q.isZero(twoB))
      candidates.set(
        "exp",
        power(id("e"), multiply(numberQ(Q.divide(twoB, Q.rational(2n))), id(X)))
      );
  } catch {
    // No exponential.
  }
  for (const psi of candidates.values()) {
    let d1: Node;
    let d2: Node;
    let d3: Node;
    try {
      d1 = d(psi);
      d2 = d(d1);
      d3 = d(d2);
    } catch {
      continue;
    }
    const ps = xs.map((x) => at(psi, { x }));
    if (!ps.every((v) => v > 0)) continue;
    const K = xs.map((x) => {
      const [a1, a2, a3] = [d1, d2, d3].map((n) => at(n, { x }));
      const schwarz = a3 / a1 - 1.5 * (a2 / a1) ** 2;
      return (at(I, { x }) - schwarz / 2) / a1 ** 2;
    });
    const s = ps.map((v) => 1 / (v * v));
    const beta = (K[1] - K[0]) / (s[1] - s[0]);
    const alpha = K[0] - beta * s[0];
    const fits = K.every(
      (k, i) =>
        Number.isFinite(k) &&
        Math.abs(alpha + beta * s[i] - k) <= 1e-8 * (1 + Math.abs(k))
    );
    if (!fits || Math.abs(alpha) < 1e-10) continue;
    const alphaQ = rationalOf(alpha);
    const nu2 = rationalOf(0.25 - beta);
    if (!alphaQ || !nu2 || Q.isNegative(nu2)) continue;
    const nuQ = rationalOf(Math.sqrt(Q.toNumber(nu2)));
    // A whole order needs Y_ν; half a whole one is the trigonometric case
    // the normal form already writes.
    if (
      !nuQ ||
      Q.isInteger(nuQ) ||
      Q.isInteger(Q.multiply(nuQ, Q.rational(2n)))
    )
      continue;
    const lam = Q.isNegative(alphaQ) ? Q.negate(alphaQ) : alphaQ;
    const Z = Q.isNegative(alphaQ) ? "BesselI" : "BesselJ";
    const near = [c - 0.1, ...xs];
    // m√(ψ/ψ′) = e^{∫(−P/2 + ψ′/(2ψ) − ψ″/(2ψ′))}, integrated so that the
    // logarithms cancel where they can.
    const logDerivative = tidy(
      add(
        negative(divide(P, number(2))),
        subtract(
          divide(d1, multiply(number(2), psi)),
          divide(d2, multiply(number(2), d1))
        )
      )
    );
    let gauge: Node;
    try {
      gauge = tidy(
        power(id("e"), dropAbs(integrate(logDerivative, X), X, near))
      );
    } catch {
      const m = power(
        id("e"),
        negative(divide(dropAbs(integrate(P, X), X, near), number(2)))
      );
      gauge = tidy(multiply(m, call("sqrt", divide(psi, d1))));
    }
    const lamPsi = Q.isOne(lam)
      ? psi
      : multiply(template(p.cfg, surdLatex(lam)), psi);
    return { gauge, z: lamPsi, nu: nuQ, family: Z };
  }
  return undefined;
}

const besselOf = (f: BesselFit, order: Q.Rational, z: Node) =>
  functionCall(id(f.family), numberOrNegative(order), z);

function besselBasis(f: BesselFit): Node[] {
  return [f.nu, Q.negate(f.nu)].map((r) =>
    fold(multiply(f.gauge, besselOf(f, r, f.z)))
  );
}

/**
 * The initial value problem on a Bessel basis, its constants by the
 * Wronskian rather than by a determinant of four Bessel values:
 * W(Z_ν, Z_{−ν})(z) = −2 sin(νπ)/(πz) for J and for I alike, and
 * Z′_μ(z) = Z_{μ−1}(z) − (μ/z)Z_μ(z). With Z(z₀) = a and Z′(z₀) = b read
 * off y(x₀), y′(x₀) through the gauge, Z = C₁Z_ν + C₂Z_{−ν} with
 * C₁ = (aZ′_{−ν} − bZ_{−ν})/W and C₂ = (bZ_ν − aZ′_ν)/W at z₀.
 */
function besselSolution(p: Problem, f: BesselFit): Node {
  const d = (n: Node) => fold(differentiate(n, X));
  const g0 = eAt(f.gauge, p.x0);
  const z0 = eAt(f.z, p.x0);
  const a = tidy(divide(p.y0, g0));
  const b = tidy(
    divide(
      subtract(p.y1, multiply(eAt(d(f.gauge), p.x0), a)),
      multiply(g0, eAt(d(f.z), p.x0))
    )
  );
  const Z = (mu: Q.Rational) => besselOf(f, mu, z0);
  const dZ = (mu: Q.Rational) =>
    subtract(
      Z(Q.subtract(mu, Q.ONE)),
      multiply(divide(numberOrNegative(mu), z0), Z(mu))
    );
  const { nu } = f;
  const minus = Q.negate(nu);
  const sine = Math.sin(Q.toNumber(nu) * Math.PI);
  // 1/W = −πz₀/(2 sin νπ).
  const overW = negative(
    divide(multiply(id("pi"), z0), numNode(p.cfg, 2 * sine))
  );
  const C1 = tidy(
    multiply(overW, subtract(multiply(a, dZ(minus)), multiply(b, Z(minus))))
  );
  const C2 = tidy(
    multiply(overW, subtract(multiply(b, Z(nu)), multiply(a, dZ(nu))))
  );
  return multiply(
    f.gauge,
    add(
      multiply(C1, besselOf(f, nu, f.z)),
      multiply(C2, besselOf(f, minus, f.z))
    )
  );
}

function numberOrNegative(r: Q.Rational): Node {
  return Q.isNegative(r) ? negative(numberQ(Q.negate(r))) : numberQ(r);
}

/**
 * A change of the independent variable, s = φ(x) with φ′ = e^{−∫P}, turns
 * y″ + Py′ + Qy = 0 into y_ss + J y = 0 with J = Q/φ′² (the y_s term is
 * gone, since φ″ + Pφ′ = 0). When J, read at the curve's points, is
 * α + βs:
 *
 * - β = 0: constant coefficients in s, y = A cos(√α s) + B sin(√α s) or the
 *   exponentials;
 * - β ≠ 0: y_ss = (as + b)y with a = −β, b = −α, Airy's equation in
 *   z = a^{1/3}(s + b/a), y = A·Ai(z) + B·Bi(z).
 *
 * Benchmark O08 is the second: y″ + x/(1+x²)y′ − arsinh x/(1+x²)y = 0 has
 * φ = arsinh x and J = −s. The constants come from the Wronskian
 * Ai·Bi′ − Ai′·Bi = 1/π, and at z = 0 from Ai(0), Ai′(0), Bi(0), Bi′(0) in Γ.
 */
function liouvilleForm(p: Problem, P: Node, Qc: Node): Node | undefined {
  const c = at(p.x0, {});
  const near = [c - 0.3, c - 0.1, c, c + 0.1, c + 0.3, c + 0.5];
  let mu: Node;
  let phi: Node;
  try {
    mu = tidy(power(id("e"), negative(dropAbs(integrate(P, X), X, near))));
    phi = fold(integrate(mu, X));
  } catch {
    return undefined;
  }
  // s is measured from x₀, so the constants are values at s = 0.
  phi = fold(subtract(phi, eAt(phi, p.x0)));
  const xs = [c + 0.13, c + 0.41, c + 0.77, c + 1.1];
  const J = xs.map((x) => at(Qc, { x }) / at(mu, { x }) ** 2);
  const S = xs.map((x) => at(phi, { x }));
  if (![...J, ...S].every(Number.isFinite)) return undefined;
  const beta = (J[1] - J[0]) / (S[1] - S[0]);
  const alpha = J[0] - beta * S[0];
  const fits = xs.every(
    (_, i) =>
      Math.abs(alpha + beta * S[i] - J[i]) <= 1e-8 * (1 + Math.abs(J[i]))
  );
  if (!fits) return undefined;
  const a = rationalOf(Math.abs(beta) < 1e-10 ? 0 : -beta);
  const b = rationalOf(-alpha);
  if (!a || !b) return undefined;
  const t = (n: string) => template(p.cfg, n);
  if (Q.isZero(a)) {
    // Constant coefficients in s: the ordinary basis, then the data.
    const basis = rootBasis(Q.ZERO, Q.negate(b), false).map((s2) =>
      fold(replaceIdentifier(t(s2), "X", phi))
    );
    const [y1, y2] = basis;
    const d = (n: Node) => fold(differentiate(n, X));
    const [u, v, w, z] = [
      eAt(y1, p.x0),
      eAt(y2, p.x0),
      eAt(d(y1), p.x0),
      eAt(d(y2), p.x0),
    ];
    const det = subtract(multiply(u, z), multiply(v, w));
    const C1 = tidy(
      divide(subtract(multiply(p.y0, z), multiply(v, p.y1)), det)
    );
    const C2 = tidy(
      divide(subtract(multiply(u, p.y1), multiply(w, p.y0)), det)
    );
    return add(multiply(C1, y1), multiply(C2, y2));
  }
  const cube = Math.cbrt(Q.toNumber(a));
  const cubeR = rationalOf(cube);
  const cubeNode = cubeR
    ? numberQ(cubeR)
    : power(numberQ(a), divide(number(1), number(3)));
  const shift = Q.divide(b, a);
  const zNode = fold(
    multiply(cubeNode, Q.isZero(shift) ? phi : add(phi, numberQ(shift)))
  );
  const z0 = at(zNode, { x: c });
  // dy/dz at x₀ = y′(x₀)/z′(x₀), z′ = a^{1/3}φ′.
  const v = fold(divide(p.y1, multiply(cubeNode, eAt(mu, p.x0))));
  const atZero = Math.abs(z0) < 1e-12;
  const value = (name: string) =>
    atZero
      ? t(
          {
            Ai: L`\frac{1}{3^{\frac{2}{3}}\Gamma\left(\frac{2}{3}\right)}`,
            Aip: L`-\frac{1}{3^{\frac{1}{3}}\Gamma\left(\frac{1}{3}\right)}`,
            Bi: L`\frac{1}{3^{\frac{1}{6}}\Gamma\left(\frac{2}{3}\right)}`,
            Bip: L`\frac{3^{\frac{1}{6}}}{\Gamma\left(\frac{1}{3}\right)}`,
          }[name]!
        )
      : call(name, eAt(zNode, p.x0));
  const A = tidy(
    multiply(
      id("pi"),
      subtract(multiply(p.y0, value("Bip")), multiply(v, value("Bi")))
    )
  );
  const B = tidy(
    multiply(
      id("pi"),
      subtract(multiply(v, value("Ai")), multiply(p.y0, value("Aip")))
    )
  );
  return add(multiply(A, call("Ai", zNode)), multiply(B, call("Bi", zNode)));
}

/**
 * Undetermined coefficients, for constant P and Q: a particular solution as a
 * combination of F, its derivatives, and those times x and x² (resonance),
 * the coefficients fitted and kept only when they come out rational. Gives
 * y = ½ where variation of parameters gives ½(sin² + cos²).
 */
function undetermined(
  cfg: Config,
  P: Node,
  Qc: Node,
  F: Node
): Node | undefined {
  const derivs: Node[] = [F];
  for (let k = 0; k < 5; k++) derivs.push(fold(differentiate(derivs[k], X)));
  const family: Node[] = [];
  const xs = Array.from({ length: 24 }, (_, i) => -0.9 + 0.083 * i);
  const columns: number[][] = [];
  const Lof = (u: Node) => {
    const u1 = fold(differentiate(u, X));
    const u2 = fold(differentiate(u1, X));
    return add(u2, add(multiply(P, u1), multiply(Qc, u)));
  };
  for (const power_ of [0, 1, 2])
    for (const g of derivs) {
      const u = power_ ? fold(multiply(power(id(X), number(power_)), g)) : g;
      const col = xs.map((x) => at(u, { x }));
      if (!col.every(Number.isFinite)) return undefined;
      // Keep it only when it is new: Gram–Schmidt against those kept.
      const r = [...col];
      for (const c of columns) {
        const dot = c.reduce((s, v, i) => s + v * r[i], 0);
        c.forEach((v, i) => (r[i] -= dot * v));
      }
      const norm = Math.hypot(...r);
      if (norm < 1e-8 * (1 + Math.hypot(...col))) continue;
      columns.push(r.map((v) => v / norm));
      family.push(u);
    }
  if (family.length > 12) return undefined;
  // Least squares for Σ cᵢ L[uᵢ] = F, by normal equations.
  const Lcols = family.map((u) => {
    const Lu = Lof(u);
    return xs.map((x) => at(Lu, { x }));
  });
  const rhs = xs.map((x) => at(F, { x }));
  const n = family.length;
  const A = Lcols.map((ci) => [
    ...Lcols.map((cj) => ci.reduce((s, v, i) => s + v * cj[i], 0)),
    ci.reduce((s, v, i) => s + v * rhs[i], 0),
  ]);
  for (let col = 0; col < n; col++) {
    let best = col;
    for (let r = col + 1; r < n; r++)
      if (Math.abs(A[r][col]) > Math.abs(A[best][col])) best = r;
    if (Math.abs(A[best][col]) < 1e-12) return undefined;
    [A[col], A[best]] = [A[best], A[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = A[r][col] / A[col][col];
      for (let j = col; j <= n; j++) A[r][j] -= f * A[col][j];
    }
  }
  let yp: Node | undefined;
  for (let i = 0; i < n; i++) {
    const c = A[i][n] / A[i][i];
    if (Math.abs(c) < 1e-10) continue;
    const r = rationalOf(c);
    if (!r) return undefined;
    const term = multiply(template(cfg, Q.toLatex(r)), family[i]);
    yp = yp ? add(yp, term) : term;
  }
  if (!yp) return undefined;
  const check = fold(subtract(Lof(yp), F));
  if (
    xs.some(
      (x) => Math.abs(at(check, { x })) > 1e-8 * (1 + Math.abs(at(F, { x })))
    )
  )
    return undefined;
  return tidy(yp);
}

/**
 * An integrating factor μ that makes a₂y″ + a₁y′ + a₀y = F exact:
 * (μa₂)″ − (μa₁)′ + μa₀ = 0. Then μa₂y′ + (μa₁ − (μa₂)′)y = ∫μF + C is
 * first order and linear. dailyintegral's y″ + e^{−x}y′ − y = e^{−x}cosh x
 * is exact with μ = eˣ.
 */
function exactness(p: Problem): Node | undefined {
  const { R } = p;
  const names = ["Y", "Y1", "Y2"];
  const coef = names.map((k) => fold(differentiate(R, k)));
  if (coef.some((c) => names.some((k) => dependsOn(c, k)))) return undefined;
  const [a0, a1, a2] = coef;
  if (constantValue(a2) === 0) return undefined;
  const F = fold(
    negative(names.reduce((n, k) => replaceIdentifier(n, k, number(0)), R))
  );
  const d = (n: Node) => fold(differentiate(n, X));
  const x0 = at(p.x0, {});
  const samples = [x0 - 0.4, x0 - 0.15, x0 + 0.1, x0 + 0.35, x0 + 0.6];
  const candidates = [
    "1",
    "e^{x}",
    "e^{-x}",
    "x",
    "x^{2}",
    L`\frac{1}{x}`,
    "e^{2x}",
    "e^{-2x}",
  ];
  for (const muLatex of candidates) {
    const mu = template(p.cfg, muLatex);
    const m2 = fold(multiply(mu, a2));
    const m1 = fold(multiply(mu, a1));
    const adj = fold(add(subtract(d(d(m2)), d(m1)), multiply(mu, a0)));
    const vals = samples.map((x) => at(adj, { x }));
    if (!vals.every((v) => Number.isFinite(v) && Math.abs(v) < 1e-9)) continue;
    // μ = 1 with a₂′ = a₁ is exact too, but then the equation is already a
    // derivative; either way the first integral is the same formula.
    const b = fold(subtract(m1, d(m2)));
    let rhs: Node;
    try {
      const I = integrate(tidy(multiply(mu, F)), X);
      const C = fold(
        subtract(
          add(multiply(eAt(m2, p.x0), p.y1), multiply(eAt(b, p.x0), p.y0)),
          eAt(I, p.x0)
        )
      );
      rhs = add(I, C);
    } catch {
      continue;
    }
    // y′ = (rhs − b y) / (μa₂), y(x₀) = y₀.
    const slope = fold(divide(subtract(rhs, multiply(b, id("Y"))), m2));
    try {
      const y = firstOrder(tidy(slope), X, "Y", p.x0, p.y0);
      if (y) return y;
    } catch {
      continue;
    }
  }
  return undefined;
}

/** y″ = G: the equation solved for y″, when it is linear in it. */
function solvedForY2(R: Node): Node | undefined {
  const a2 = fold(differentiate(R, "Y2"));
  if (dependsOn(a2, "Y2") || constantValue(a2) === 0) return undefined;
  return fold(divide(negative(replaceIdentifier(R, "Y2", number(0))), a2));
}

function missingY(p: Problem): Node | undefined {
  if (dependsOn(p.R, "Y")) return undefined;
  const G = solvedForY2(p.R);
  if (!G) return undefined;
  const V = firstOrder(replaceIdentifier(G, "Y1", id("v")), X, "v", p.x0, p.y1);
  if (!V) return undefined;
  const K = integrate(signedAt(tidy(V), { x: at(p.x0, {}) }), X);
  return add(p.y0, subtract(K, eAt(K, p.x0)));
}

function missingX(p: Problem): Node | undefined {
  if (dependsOn(p.R, X)) return undefined;
  const G = solvedForY2(p.R);
  if (!G) return undefined;
  // v dv/dY = G(Y, v), v(y₀) = y′(x₀).
  const slope = fold(divide(replaceIdentifier(G, "Y1", id("v")), id("v")));
  let V = firstOrder(slope, "Y", "v", p.y0, p.y1);
  if (!V) return undefined;
  const y0 = at(p.y0, {});
  const want = at(p.y1, {});
  if (Math.abs(at(V, { Y: y0 }) - want) > 1e-9 * (1 + Math.abs(want)))
    V = negative(V);
  // √(Y⁴) is |Y|², on the branch through the start: Y².
  return firstOrder(signedAt(tidy(V), { Y: y0 }), X, "Y", p.x0, p.y0);
}

function verifies(p: Problem, y: Node): boolean {
  let y1: Node;
  let y2: Node;
  let D1: (x: number) => number;
  let D2: (x: number) => number;
  let tol = 1e-7;
  try {
    y1 = fold(differentiate(y, X));
    y2 = fold(differentiate(y1, X));
    D1 = (x) => at(y1, { x });
    D2 = (x) => at(y2, { x });
  } catch {
    // ln|x| has no symbolic derivative here: differences, Richardson-
    // extrapolated, and a looser tolerance to match.
    const Y = (x: number) => at(y, { x });
    const d1 = (x: number, h: number) => (Y(x + h) - Y(x - h)) / (2 * h);
    const d2 = (x: number, h: number) =>
      (Y(x + h) - 2 * Y(x) + Y(x - h)) / (h * h);
    D1 = (x) => (4 * d1(x, 5e-4) - d1(x, 1e-3)) / 3;
    D2 = (x) => (4 * d2(x, 1e-3) - d2(x, 2e-3)) / 3;
    tol = 1e-5;
  }
  const x0 = at(p.x0, {});
  const close = (a: number, b: number, t = tol) =>
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a - b) <= t * (1 + Math.abs(b));
  if (!close(at(y, { x: x0 }), at(p.y0, {}), 1e-7)) return false;
  if (p.boundary) {
    const xb = at(p.boundary.x, {});
    if (!close(at(y, { x: xb }), at(p.boundary.y, {}), 1e-7)) return false;
  } else if (!close(D1(x0), at(p.y1, {}))) return false;
  let finite = 0;
  for (const dx of [-0.25, -0.1, 0.1, 0.25, 0.4]) {
    const x = x0 + dx;
    const bind = {
      x,
      Y: at(y, { x }),
      Y1: D1(x),
      Y2: D2(x),
    };
    if (![bind.Y, bind.Y1, bind.Y2].every(Number.isFinite)) continue;
    finite++;
    const scale = Math.max(
      Math.abs(bind.Y),
      Math.abs(bind.Y1),
      Math.abs(bind.Y2)
    );
    if (!close(at(p.R, bind) / (1 + scale), 0)) return false;
  }
  return finite >= 3;
}

const METHODS: [string, (p: Problem) => Node | undefined][] = [
  [
    "as a linear equation: a basis of solutions, the forcing by variation of parameters",
    linear,
  ],
  [
    "made exact by an integrating factor μ, then first order and linear",
    exactness,
  ],
  ["with y missing: first order in y′, then integrated", missingY],
  ["with x missing: v dv/dy = y″ for v = y′, then dy/dx = v", missingX],
];

/** The exact solution y(x), checked; throws ODE2Error when none is found. */
export function solveSecondOrder(
  cfg: Config,
  input: ODE2Input
): { value: Node; method: string } {
  const { names } = input;
  let R = input.residual;
  for (const [from, to] of [
    [names.y2, "Y2"],
    [names.y1, "Y1"],
    [names.y, "Y"],
    [names.x, X],
  ])
    if (from !== to) R = replaceIdentifier(R, from, id(to));
  const p: Problem = {
    cfg,
    R: fold(R),
    x0: numNode(cfg, input.x0),
    y0: numNode(cfg, input.y0),
    y1: numNode(cfg, input.y1),
    boundary: input.boundary && {
      x: numNode(cfg, input.boundary.x),
      y: numNode(cfg, input.boundary.y),
    },
  };
  const before = parameters;
  parameters = input.parameters ?? {};
  const named = (value: Node) =>
    names.x === X ? value : replaceIdentifier(value, X, id(names.x));
  try {
    const found = solveProblem(p);
    if (found) return { value: named(found.value), method: found.method };
    // Forcing that switches at a point: each side on its own, y and y′
    // carried across the break.
    if (!p.boundary) {
      let method = "";
      const value = solveAcrossBreaks(
        p.R,
        X,
        p.x0,
        [p.y0, p.y1],
        (R, x0, [y0, y1]) => {
          const side = solveProblem({ ...p, R: fold(R), x0, y0, y1 });
          method ||= side?.method ?? "";
          return side?.value;
        },
        (y) => fold(differentiate(y, X))
      );
      if (value)
        return {
          value: named(value),
          method: `piece by piece, y and y′ carried across the break: ${method}`,
        };
    }
  } finally {
    parameters = before;
  }
  throw new ODE2Error("no exact method fits this second-order equation");
}

function solveProblem(p: Problem): { value: Node; method: string } | undefined {
  for (const [method, solve] of METHODS) {
    let value: Node | undefined;
    try {
      value = solve(p);
      if (!value) continue;
      value = tidy(signedAt(value, parameters));
    } catch {
      continue;
    }
    if (verifies(p, value)) return { value, method };
  }
  return undefined;
}

export const forTesting = { methods: METHODS, verifies, numNode };
