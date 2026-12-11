/**
 * ∫|g| for a periodic g, a trigonometric function of linear arguments with
 * infinitely many sign changes, as one formula continuous everywhere.
 *
 * |g| has a period P, read off the arguments' rates and then halved as far
 * as |g| allows. In one window (c, c + P) whose ends are not roots, g
 * changes sign at finitely many points r, all rational multiples of π (a
 * root found any other way is no exact answer, and the method refuses). On
 * the window the formula of byExactSignChanges is continuous:
 *
 *   H(t) = sign(g)·G(t) − Σᵣ s⁺ᵣ·G(r)·sign(t − r),
 *
 * G an antiderivative of g, s⁺ᵣ the sign just after r. A whole window adds
 * A = H(c + P) − H(c), so with k = ⌊(x − c)/P⌋ windows passed,
 *
 *   F(x) = A·k + H(x − kP)
 *
 * meets itself at every window's end: F(c + (k+1)P) from the left is
 * A·k + H(c + P) = A·(k + 1) + H(c).
 */
import {
  add,
  call,
  dependsOn,
  divide,
  evaluate,
  fold,
  functionCall,
  id,
  mapChildNodes,
  multiply,
  number,
  replaceIdentifier,
  replaceSubtree,
  subtract,
  visit,
  type Node,
} from "../symbolic";
import { linearIn } from "./integrate";
import * as Q from "./rational";
import { rationalNode } from "./field";
import { exactConstant } from "./definite";
import { toNode as exactNode } from "./exact";

const TRIG = new Set(["sin", "cos", "tan", "sec", "csc", "cot"]);

/** The antiderivative of `node`, which has `bars` = |g| in it, or undefined. */
export function periodicBarsIntegral(
  node: Node,
  bars: Node,
  g: Node,
  variable: string,
  integrate: (integrand: Node, variable: string) => Node
): Node | undefined {
  const base = basePeriod(node, variable);
  if (base === undefined) return undefined;
  const value = (n: Node, x: number) => evaluate(n, { [variable]: x });
  const at = (x: number) => value(g, x);
  const period = shortestPeriod(node, base, variable);
  const P = period.value;

  // Started just short of 0, so a root at 0 is between samples.
  const roots = rootsOver(at, -0.0123 * P, P);
  if (roots === undefined) return undefined;
  const smooth = fold(replaceSubtree(node, bars, g));
  const G = integrate(smooth, variable);
  const x = id(variable);
  if (roots.length === 0) {
    const s = Math.sign(at(P / 2));
    return s > 0 ? G : fold(multiply(number(-1), G));
  }

  // The window starts at a root, c, so the other roots are inside it and
  // the sign of g there is s₁ times a flip at each: σ(t) = s₁ Πⱼ sign(t − rⱼ).
  const [c] = roots;
  const inside = roots
    .slice(1)
    .filter((r) => Q.toNumber(r) < Q.toNumber(Q.add(c, period.overPi)));
  const pi = (q: Q.Rational) => fold(multiply(rationalNode(q), id("pi")));
  const signAfter = (r: number) => Math.sign(at(r + 1e-6 * Math.max(1, P)));
  const exactAt = (n: Node): Node => {
    const folded = fold(n);
    try {
      const exact = exactConstant(folded);
      return exact ? exactNode(exact) : folded;
    } catch {
      return folded;
    }
  };

  const s1 = signAfter(Q.toNumber(c) * Math.PI);
  let sigma: Node = number(s1);
  for (const r of inside)
    sigma = multiply(sigma, call("sign", subtract(x, pi(r))));
  let H: Node = multiply(sigma, G);
  for (const r of inside) {
    const rNode = pi(r);
    const Gr = exactAt(replaceIdentifier(G, variable, rNode));
    if (!Number.isFinite(evaluate(Gr, {}))) return undefined;
    const s = signAfter(Q.toNumber(r) * Math.PI);
    H = subtract(
      H,
      multiply(multiply(number(s), Gr), call("sign", subtract(x, rNode)))
    );
  }
  H = fold(H);
  const cNode = pi(c);
  const Pnode = pi(period.overPi);
  // H at both ends of the window; F starts each window at A per window.
  const H0 = exactAt(replaceIdentifier(H, variable, cNode));
  const A = exactAt(
    subtract(replaceIdentifier(H, variable, pi(Q.add(c, period.overPi))), H0)
  );
  if (!Number.isFinite(evaluate(A, {})) || !Number.isFinite(evaluate(H0, {})))
    return undefined;
  const k = call("floor", divide(subtract(x, cNode), Pnode));
  // x − kP, written as the place in the window: c + mod(x − c, P).
  const t = fold(
    add(cNode, functionCall(id("mod"), subtract(x, cNode), Pnode))
  );
  return fold(
    add(multiply(A, k), subtract(replaceIdentifier(H, variable, t), H0))
  );
}

/**
 * 2π over the greatest common rate of every trigonometric argument, as a
 * rational multiple of π; undefined unless the variable appears only in
 * such arguments, each linear with a rational rate.
 */
function basePeriod(node: Node, variable: string): Q.Rational | undefined {
  const rates: Q.Rational[] = [];
  let other = false;
  const walk = (n: Node) => {
    if (!dependsOn(n, variable)) return;
    if (
      n.type === "FunctionCall" &&
      TRIG.has(n.callee.symbol) &&
      n.args.length === 1
    ) {
      const line = linearIn(n.args[0], variable);
      const rate = line && Q.fromNumber(evaluate(line.a, {}));
      if (
        rate === undefined ||
        Q.isZero(rate) ||
        line === undefined ||
        !exactRational(line.a)
      )
        other = true;
      else rates.push(rate);
      return;
    }
    if (n.type === "Identifier") {
      other = true;
      return;
    }
    visitChildren(n, walk);
  };
  walk(node);
  if (other || !rates.length) return undefined;
  // gcd of rationals: gcd of numerators over lcm of denominators.
  let num = 0n;
  let den = 1n;
  for (const r of rates) {
    num = gcd(num, r.n < 0n ? -r.n : r.n);
    den = (den / gcd(den, r.d)) * r.d;
  }
  return Q.divide(Q.rational(2n * den), Q.rational(num));
}

function visitChildren(n: Node, on: (child: Node) => void) {
  mapChildNodes(n, (child) => {
    on(child);
    return child;
  });
}

/** Whether the rate was written as a rational number. */
function exactRational(n: Node): boolean {
  let ok = true;
  visit(n, (child) => {
    if (child.type === "Identifier") ok = false;
  });
  return ok;
}

/** The base period divided by the most it can be, |node| still repeating. */
function shortestPeriod(
  node: Node,
  base: Q.Rational,
  variable: string
): { overPi: Q.Rational; value: number } {
  const samples = [0.13, 0.71, 1.37, 2.03, 2.89, 4.11, 5.3, 6.07];
  for (let m = 12; m >= 2; m--) {
    const overPi = Q.divide(base, Q.rational(BigInt(m)));
    const P = Q.toNumber(overPi) * Math.PI;
    const repeats = samples.every((s) => {
      const a = Math.abs(evaluate(node, { [variable]: s }));
      const b = Math.abs(evaluate(node, { [variable]: s + P }));
      return Math.abs(a - b) <= 1e-9 * Math.max(1, a);
    });
    if (repeats) return { overPi, value: P };
  }
  return { overPi: base, value: Q.toNumber(base) * Math.PI };
}

/**
 * The sign changes of g in [0, P), each as a rational multiple of π, or
 * undefined when one is not.
 */
function rootsOver(
  g: (x: number) => number,
  from: number,
  P: number
): Q.Rational[] | undefined {
  const steps = 2048;
  const out: Q.Rational[] = [];
  let x0 = from;
  let y0 = g(x0);
  for (let i = 1; i <= steps; i++) {
    const x1 = from + (P * i) / steps;
    const y1 = g(x1);
    const s0 = Math.sign(y0);
    const s1 = Math.sign(y1);
    if (
      s0 !== 0 &&
      s1 !== 0 &&
      s0 !== s1 &&
      Number.isFinite(y0) &&
      Number.isFinite(y1)
    ) {
      let lo = x0;
      let hi = x1;
      for (let j = 0; j < 80; j++) {
        const mid = (lo + hi) / 2;
        if (Math.sign(g(mid)) === s0) lo = mid;
        else hi = mid;
      }
      const r = (lo + hi) / 2;
      const q = rationalMultipleOfPi(r);
      if (q === undefined) return undefined;
      // A pole (tan) changes sign too, and no antiderivative is continuous
      // across it: refused.
      if (!(Math.abs(g(r)) < 1e-6)) return undefined;
      out.push(q);
    }
    x0 = x1;
    y0 = y1;
  }
  return out;
}

function rationalMultipleOfPi(r: number): Q.Rational | undefined {
  const t = r / Math.PI;
  for (let d = 1; d <= 360; d++) {
    const n = Math.round(t * d);
    if (Math.abs(t - n / d) < 1e-9) return Q.rational(BigInt(n), BigInt(d));
  }
  return undefined;
}

function gcd(a: bigint, b: bigint): bigint {
  return b === 0n ? a : gcd(b, a % b);
}
