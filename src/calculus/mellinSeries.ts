/**
 * ∫₀^∞ xᵐ K(x) dx for a kernel K that is a rational function of e^{−ax}:
 * 1/cosh x, 1/(1 + 2cosh x), tanh-type and Bose–Fermi kernels and the
 * like.
 *
 * The method. With q = e^{−ax}, K = R(q) for a rational R that vanishes
 * at q = 0, so K = Σ_{k≥1} c_k e^{−kax}. Integrating term by term,
 *
 *     ∫₀^∞ xᵐ e^{−kax} dx = m!/(ka)^{m+1},
 *
 * so the integral is m!/a^{m+1} · Σ c_k/k^{m+1}. When R's poles are roots
 * of unity c_k is periodic, which is proved here rather than observed: c_k
 * satisfies the linear recurrence of R's denominator, so if c_{k+N} = c_k
 * for as many consecutive k as that recurrence is long (past the
 * numerator's degree), it holds for every k. The sum is then a Dirichlet
 * L-value, closed by dirichletSeries.ts or refused.
 *
 * Over the whole line, an even integrand is twice its half.
 */
import {
  dependsOn,
  divide,
  evaluate,
  fold,
  id,
  mapChildNodes,
  multiply,
  number,
  quotientFactors,
  type Node,
} from "../symbolic";
import * as Q from "./rational";
import { periodicDirichletSum, periodOf } from "./dirichletSeries";
import type { Bound } from "./definite";

type Poly = Q.Rational[];

const trim = (p: Poly): Poly => {
  const out = [...p];
  while (out.length > 1 && Q.isZero(out[out.length - 1])) out.pop();
  return out;
};

function polyAdd(a: Poly, b: Poly): Poly {
  const out: Poly = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    out.push(Q.add(a[i] ?? Q.ZERO, b[i] ?? Q.ZERO));
  return trim(out);
}

function polyMul(a: Poly, b: Poly): Poly {
  const out: Poly = Array.from(
    { length: a.length + b.length - 1 },
    () => Q.ZERO
  );
  a.forEach((x, i) =>
    b.forEach((y, j) => {
      out[i + j] = Q.add(out[i + j], Q.multiply(x, y));
    })
  );
  return trim(out);
}

const polyNeg = (a: Poly): Poly => a.map(Q.negate);

interface RF {
  num: Poly;
  den: Poly;
}

const rfMul = (a: RF, b: RF): RF => ({
  num: polyMul(a.num, b.num),
  den: polyMul(a.den, b.den),
});
const rfAdd = (a: RF, b: RF): RF => ({
  num: polyAdd(polyMul(a.num, b.den), polyMul(b.num, a.den)),
  den: polyMul(a.den, b.den),
});
const rfInv = (a: RF): RF | undefined =>
  a.num.every(Q.isZero) ? undefined : { num: a.den, den: a.num };

function rfPow(a: RF, n: number): RF | undefined {
  if (!Number.isInteger(n) || Math.abs(n) > 40) return undefined;
  let out: RF = { num: [Q.ONE], den: [Q.ONE] };
  for (let i = 0; i < Math.abs(n); i++) out = rfMul(out, a);
  return n < 0 ? rfInv(out) : out;
}

/** The node as a rational function of q with rational coefficients. */
function toRF(node: Node, q: string): RF | undefined {
  switch (node.type) {
    case "Constant": {
      const r = Q.fromNumber(node.value);
      return r && { num: [r], den: [Q.ONE] };
    }
    case "Identifier":
      return node.symbol === q
        ? { num: [Q.ZERO, Q.ONE], den: [Q.ONE] }
        : undefined;
    case "Negative": {
      const a = toRF(node.arg, q);
      return a && { num: polyNeg(a.num), den: a.den };
    }
    case "BinaryOperator": {
      const a = toRF(node.left, q);
      if (node.name === "Exponent") {
        const n = evaluate(node.right, {});
        return a && rfPow(a, n);
      }
      const b = toRF(node.right, q);
      if (!a || !b) return undefined;
      if (node.name === "Add") return rfAdd(a, b);
      if (node.name === "Subtract")
        return rfAdd(a, { num: polyNeg(b.num), den: b.den });
      if (node.name === "Multiply") return rfMul(a, b);
      if (node.name === "Divide") {
        const inv = rfInv(b);
        return inv && rfMul(a, inv);
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

/** The rate r when the node is r·x exactly, read from two samples and checked. */
function rateOf(node: Node, x: string): number | undefined {
  const at = (v: number) => evaluate(node, { [x]: v });
  const r = at(1);
  if (!Number.isFinite(r) || r === 0) return undefined;
  for (const v of [0, 0.5, 2, -1.5])
    if (Math.abs(at(v) - r * v) > 1e-12 * Math.max(1, Math.abs(r * v)))
      return undefined;
  return r;
}

/** Every exponential rate in the kernel: arguments of e^…, exp, the hyperbolics. */
const HYPERBOLIC = new Set([
  "cosh",
  "sinh",
  "tanh",
  "sech",
  "csch",
  "coth",
  "exp",
]);

function ratesIn(node: Node, x: string, out: number[]): boolean {
  if (!dependsOn(node, x)) return true;
  if (node.type === "FunctionCall" && HYPERBOLIC.has(node.callee.symbol)) {
    const r = rateOf(node.args[0], x);
    if (r === undefined) return false;
    out.push(r);
    return true;
  }
  if (
    node.type === "BinaryOperator" &&
    node.name === "Exponent" &&
    node.left.type === "Identifier" &&
    node.left.symbol === "e"
  ) {
    const r = rateOf(node.right, x);
    if (r === undefined) return false;
    out.push(r);
    return true;
  }
  if (node.type === "Identifier") return false;
  let ok = true;
  mapChildNodes(node, (child) => {
    if (ok) ok = ratesIn(child, x, out);
    return child;
  });
  return ok;
}

/** The kernel with every e^{rx} written as q^{−r/a}; undefined if x is left. */
function inQ(node: Node, x: string, a: number, q: string): Node | undefined {
  const Qp = (n: number): Node => {
    const k = Math.round(n);
    if (k === 0) return number(1);
    const p: Node =
      Math.abs(k) === 1
        ? id(q)
        : {
            type: "BinaryOperator",
            name: "Exponent",
            left: id(q),
            right: number(Math.abs(k)),
          };
    return k > 0 ? p : divide(number(1), p);
  };
  const cosh = (n: number) =>
    divide(
      fold({ type: "BinaryOperator", name: "Add", left: Qp(-n), right: Qp(n) }),
      number(2)
    );
  const sinh = (n: number) =>
    divide(
      fold({
        type: "BinaryOperator",
        name: "Subtract",
        left: Qp(-n),
        right: Qp(n),
      }),
      number(2)
    );
  const walk = (n: Node): Node => {
    if (!dependsOn(n, x)) return n;
    if (n.type === "FunctionCall" && HYPERBOLIC.has(n.callee.symbol)) {
      const k = rateOf(n.args[0], x)! / a;
      switch (n.callee.symbol) {
        case "exp":
          return Qp(-k);
        case "cosh":
          return cosh(k);
        case "sinh":
          return sinh(k);
        case "tanh":
          return divide(sinh(k), cosh(k));
        case "coth":
          return divide(cosh(k), sinh(k));
        case "sech":
          return divide(number(1), cosh(k));
        default:
          return divide(number(1), sinh(k));
      }
    }
    if (
      n.type === "BinaryOperator" &&
      n.name === "Exponent" &&
      n.left.type === "Identifier" &&
      n.left.symbol === "e"
    )
      return Qp(-rateOf(n.right, x)! / a);
    return mapChildNodes(n, walk);
  };
  const out = walk(node);
  return dependsOn(out, x) ? undefined : out;
}

/** The power series coefficients c₀ … c_K of num/den, den(0) ≠ 0. */
function seriesOf(rf: RF, K: number): Q.Rational[] | undefined {
  let { num, den } = rf;
  // Common powers of q out of both.
  while (
    num.length > 1 &&
    den.length > 1 &&
    Q.isZero(num[0]) &&
    Q.isZero(den[0])
  ) {
    num = num.slice(1);
    den = den.slice(1);
  }
  if (Q.isZero(den[0])) return undefined;
  const c: Q.Rational[] = [];
  for (let k = 0; k <= K; k++) {
    let v = num[k] ?? Q.ZERO;
    for (let j = 1; j <= Math.min(k, den.length - 1); j++)
      v = Q.subtract(v, Q.multiply(den[j], c[k - j]));
    c.push(Q.divide(v, den[0]));
  }
  return c;
}

const factorialOf = (n: number) => {
  let out = 1;
  for (let k = 2; k <= n; k++) out *= k;
  return out;
};

/**
 * ∫ xᵐK(x) over (0, ∞), or over the whole line for an even integrand, as
 * a node with the method in words; undefined when it is not of this kind
 * or its L-value has no closed form.
 */
export function mellinSeries(
  f: Node,
  x: string,
  lower: Bound,
  upper: Bound
): { node: Node; method: string } | undefined {
  const fromZero = lower.kind === "finite" && lower.value === 0;
  const wholeLine = lower.kind === "infinite" && lower.sign === -1;
  if (!(fromZero || wholeLine) || upper.kind !== "infinite" || upper.sign !== 1)
    return undefined;
  let scale = 1;
  if (wholeLine) {
    // Even: twice the half line. Checked at sample points.
    for (const v of [0.3, 0.7, 1.3, 2.9])
      if (
        Math.abs(evaluate(f, { [x]: v }) - evaluate(f, { [x]: -v })) >
        1e-12 * Math.max(1, Math.abs(evaluate(f, { [x]: v })))
      )
        return undefined;
    scale = 2;
  }
  const factors: { node: Node; inNumerator: boolean }[] = [];
  quotientFactors(fold(f), true, factors);
  let m = 0;
  let constant: Node = number(1);
  let kernel: Node = number(1);
  for (const { node, inNumerator } of factors) {
    if (!dependsOn(node, x)) {
      constant = inNumerator
        ? multiply(constant, node)
        : divide(constant, node);
      continue;
    }
    let p: number | undefined;
    if (node.type === "Identifier" && node.symbol === x) p = 1;
    else if (
      node.type === "BinaryOperator" &&
      node.name === "Exponent" &&
      node.left.type === "Identifier" &&
      node.left.symbol === x &&
      !dependsOn(node.right, x)
    )
      p = evaluate(node.right, {});
    if (p !== undefined) m += inNumerator ? p : -p;
    else kernel = inNumerator ? multiply(kernel, node) : divide(kernel, node);
  }
  if (!Number.isInteger(m) || m < 0 || m > 12) return undefined;
  const rates: number[] = [];
  if (!ratesIn(kernel, x, rates) || rates.length === 0) return undefined;
  // a: the largest rate every rate is a whole multiple of.
  const fr = rates.map((r) => Q.fromNumber(Math.abs(r)));
  if (fr.some((r) => r === undefined)) return undefined;
  const gcd = (u: bigint, v: bigint): bigint => (v === 0n ? u : gcd(v, u % v));
  const lcm = (u: bigint, v: bigint) => (u / gcd(u, v)) * v;
  const top = fr.reduce((g, r) => gcd(g, r!.n), 0n);
  const bottom = fr.reduce((l, r) => lcm(l, r!.d), 1n);
  const a = Number(top) / Number(bottom);
  const R = inQ(kernel, x, a, "q_{ms}");
  const rf = R && toRF(fold(R), "q_{ms}");
  if (!rf) return undefined;
  const terms = 80;
  const c = seriesOf(rf, terms);
  if (!c || !Q.isZero(c[0])) return undefined;
  const tail = c.slice(1);
  const N = periodOf(tail);
  if (N === undefined) return undefined;
  // Periodic for good: past the numerator, over a full recurrence length.
  const span = rf.num.length + rf.den.length + N + 2;
  if (tail.length < span + N) return undefined;
  const s = m + 1;
  const L = periodicDirichletSum(tail.slice(0, N), s);
  if (L === undefined) return undefined;
  const front = (scale * factorialOf(m)) / a ** s;
  const frontQ = Q.fromNumber(front);
  if (!frontQ) return undefined;
  const frontNode =
    frontQ.d === 1n
      ? number(Number(frontQ.n))
      : divide(number(Number(frontQ.n)), number(Number(frontQ.d)));
  return {
    node: multiply(constant, multiply(frontNode, L)),
    method: `Expanding the kernel in powers of e^{−${a === 1 ? "" : a}x} (its coefficients repeat with period ${N}) and integrating term by term: ∫₀^∞ x^${m}e^{−kx}dx = ${m}!/k^${s}, so the integral is a Dirichlet L-value at ${s}, closed by Bernoulli polynomials.${wholeLine ? " The integrand is even, so the whole line is twice the half." : ""}`,
  };
}
