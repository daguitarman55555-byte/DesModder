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
import { tools } from "./pdeExact";
import {
  add,
  constantValue,
  dependsOn,
  differentiate,
  divide,
  evaluate,
  fold,
  id,
  multiply,
  negative,
  number,
  power,
  replaceIdentifier,
  subtract,
  type Node,
} from "../symbolic";

const L = String.raw;
const { tidy, solveFor, dropAbs, rationalOf, surdLatex, template, separate } =
  tools;

export class ODE2Error extends Error {}

/** The row as residual R(x, Y, Y1, Y2) = 0, with its two initial values. */
export interface ODE2Input {
  residual: Node;
  /** The row's own names for x, y, y′ and y″. */
  names: { x: string; y: string; y1: string; y2: string };
  x0: number;
  y0: number;
  y1: number;
}

const at = (node: Node, bind: Record<string, number>) => evaluate(node, bind);
const X = "x";

/** A number as a node: rational, or a rational multiple of π. */
function numNode(cfg: Config, v: number): Node {
  const r = rationalOf(v);
  if (r) return template(cfg, Q.toLatex(r));
  const k = rationalOf(v / Math.PI);
  if (k) return template(cfg, L`${Q.toLatex(k)}\pi`);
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
  if (dependsOn(node, X)) return undefined;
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

// ---- first order -----------------------------------------------------------

/** a/(b/c) as ac/b and (a/b)/c as a/(bc), so 1/(1/v) integrates as v. */
function flat(node: Node): Node {
  if (node.type !== "BinaryOperator") return node;
  const left = flat(node.left);
  const right = flat(node.right);
  if (node.name === "Divide") {
    if (right.type === "BinaryOperator" && right.name === "Divide")
      return flat(fold(divide(multiply(left, right.right), right.left)));
    if (left.type === "BinaryOperator" && left.name === "Divide")
      return flat(fold(divide(left.left, multiply(left.right, right))));
  }
  return { ...node, left, right };
}

/** y′ = F(x, y), y(x₀) = y₀: linear, or separable. */
function firstOrder(
  F: Node,
  xs: string,
  ys: string,
  x0: Node,
  y0: Node
): Node | undefined {
  const atX0 = (n: Node) => fold(replaceIdentifier(n, xs, x0));
  const dF = fold(differentiate(F, ys));
  if (!dependsOn(dF, ys)) {
    const P = fold(negative(dF));
    const f = fold(replaceIdentifier(F, ys, number(0)));
    const c = at(x0, {});
    const near = [c - 0.3, c - 0.1, c, c + 0.1, c + 0.3, c + 0.5];
    const M = tidy(power(id("e"), dropAbs(integrate(P, xs), xs, near)));
    let top: Node = multiply(y0, atX0(M));
    if (constantValue(f) !== 0) {
      const I = integrate(tidy(multiply(M, f)), xs);
      top = add(top, subtract(I, atX0(I)));
    }
    return divide(top, M);
  }
  const parts = separate(F, xs, ys);
  if (!parts) return undefined;
  const G = integrate(flat(fold(divide(number(1), parts.Qt))), ys);
  const H = integrate(parts.P, xs);
  const rhs = add(fold(replaceIdentifier(G, ys, y0)), subtract(H, atX0(H)));
  return solveFor(G, ys, rhs);
}

// ---- methods ---------------------------------------------------------------

interface Problem {
  cfg: Config;
  R: Node;
  x0: Node;
  y0: Node;
  y1: Node;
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
  if (Pq && Qq) {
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
    if (eulerOk)
      basis = rootBasis(Q.subtract(xp, Q.ONE), xq, true).map((s2) =>
        replaceIdentifier(template(p.cfg, s2), "X", id(X))
      );
    else {
      const polys = polynomialSolutions(a2, a1, a0);
      // Homogeneous data on one polynomial solution: a multiple of it.
      if (constantValue(F) === 0) {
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
  if (constantValue(F) !== 0) {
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
    const I1 = integrate(tidy(divide(multiply(y2, F), W)), X);
    const I2 = integrate(tidy(divide(multiply(y1, F), W)), X);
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
  const c = eAt(d(y1), p.x0);
  const e = eAt(d(y2), p.x0);
  const det = subtract(multiply(a, e), multiply(b, c));
  const C1 = tidy(divide(subtract(multiply(r0, e), multiply(b, r1)), det));
  const C2 = tidy(divide(subtract(multiply(a, r1), multiply(c, r0)), det));
  return add(yp, add(multiply(C1, y1), multiply(C2, y2)));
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
  const K = integrate(tidy(V), X);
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
  return firstOrder(tidy(V), X, "Y", p.x0, p.y0);
}

function verifies(p: Problem, y: Node): boolean {
  let y1: Node;
  let y2: Node;
  try {
    y1 = fold(differentiate(y, X));
    y2 = fold(differentiate(y1, X));
  } catch {
    return false;
  }
  const x0 = at(p.x0, {});
  const close = (a: number, b: number) =>
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a - b) <= 1e-7 * (1 + Math.abs(b));
  if (!close(at(y, { x: x0 }), at(p.y0, {}))) return false;
  if (!close(at(y1, { x: x0 }), at(p.y1, {}))) return false;
  let finite = 0;
  for (const dx of [-0.25, -0.1, 0.1, 0.25, 0.4]) {
    const x = x0 + dx;
    const bind = {
      x,
      Y: at(y, { x }),
      Y1: at(y1, { x }),
      Y2: at(y2, { x }),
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
  };
  for (const [method, solve] of METHODS) {
    let value: Node | undefined;
    try {
      value = solve(p);
      if (!value) continue;
      value = tidy(value);
    } catch {
      continue;
    }
    if (verifies(p, value))
      return {
        value: names.x === X ? value : replaceIdentifier(value, X, id(names.x)),
        method,
      };
  }
  throw new ODE2Error("no exact method fits this second-order equation");
}

export const forTesting = { methods: METHODS, verifies, numNode };
