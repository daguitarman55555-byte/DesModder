/**
 * The Z transform and its inverse, and the Mellin, Hankel and Hilbert
 * transforms, exactly where a table or partial fractions reach.
 *
 * - Z{x}(z) = Σ_{n≥0} x[n] z^{−n}. Each term rⁿ, rⁿcos θn, rⁿsin θn has a
 *   rational transform and nᵏ is the operator (−z d/dz)ᵏ, so the forward
 *   transform of any exponential-polynomial sequence is exact. The inverse
 *   splits X(z)/z into partial fractions, the standard move, because then
 *   each piece times z is a table entry.
 * - M{f}(s) = ∫₀^∞ t^{s−1} f(t) dt: Γ for exponentials and Gaussians, and the
 *   two classical rational entries, 1/(1+t) and 1/(1+t²).
 * - The order-zero Hankel transform ∫₀^∞ f(r) J₀(kr) r dr: the radial Fourier
 *   transform in the plane, for e^{−ar}, e^{−ar}/r, e^{−cr²} and r^{2m}e^{−cr²}.
 * - The Hilbert transform (1/π) p.v.∫ f(τ)/(t−τ) dτ: cos → sin, sin → −cos,
 *   and rational signals by partial fractions, from H{1/(t²+β²)} = t/(β(t²+β²)).
 */
import {
  add,
  call,
  differentiate,
  divide,
  fold,
  functionCall,
  id,
  multiply,
  negative,
  number,
  power,
  replaceIdentifier,
  subtract,
  type Node,
} from "../../symbolic";
import * as Q from "../rational";
import type { Field } from "../field";
import { partialFractionPieces } from "../partialFractions";
import {
  decompose,
  piecewise,
  termNode,
  TransformError,
  type Term,
} from "./terms";
import { numericValue, ratFromNode, ratToNode, type RatFunc } from "./ratfunc";

const ZERO = number(0);
const ONE = number(1);
const isZeroNode = (n: Node) => numericValue(n) === 0;

export interface SimpleResult {
  node: Node;
  rules: string[];
  /** For Z: |z| must exceed this. */
  radius?: number;
  /** For Mellin: lo < Re s < hi. */
  strip?: [number, number];
}

function sqrtIn<T>(F: Field<T>, value: T): Node {
  const exact = F.sqrt(value);
  return exact !== undefined ? F.toNode(exact) : call("sqrt", F.toNode(value));
}

function tidy(node: Node, v: string): Node {
  const folded = fold(node);
  const r = ratFromNode(folded, v);
  return r ? ratToNode(r, v) : folded;
}

// ---- Z ---------------------------------------------------------------------

/** e^{growth}, written as bᵏ when the growth is k·ln b. */
function ratioOf(growth: Node): Node {
  const g = fold(growth);
  const lnArg = (n: Node) =>
    n.type === "FunctionCall" && n.callee.symbol === "ln"
      ? n.args[0]
      : undefined;
  const base = lnArg(g);
  if (base) return base;
  if (g.type === "BinaryOperator" && g.name === "Multiply") {
    const b = lnArg(g.right) ?? lnArg(g.left);
    const k = lnArg(g.right) ? g.left : g.right;
    if (b) return fold(power(b, k));
  }
  return isZeroNode(g) ? ONE : power(id("e"), g);
}

function zTerm(
  term: Term,
  n: string,
  z: string,
  rules: Set<string>
): { node: Node; radius?: number } {
  const Z = id(z);
  if (term.impulse) {
    const k = numericValue(term.impulse);
    if (k === undefined || !Number.isInteger(k))
      throw new TransformError(
        "An impulse in a sequence must sit at a whole n."
      );
    rules.add(
      String.raw`\mathcal{Z}\left\{\delta\left[n-k\right]\right\}=z^{-k}`
    );
    return { node: multiply(term.coef, power(Z, number(-k))), radius: 0 };
  }
  if (term.delay) {
    const k = numericValue(term.delay);
    if (k === undefined) throw new TransformError("NEEDS_NUMBERS");
    const kk = Math.ceil(k - 1e-12);
    rules.add(
      String.raw`\mathcal{Z}\left\{x\left[n\right]H\left[n-k\right]\right\}=z^{-k}\mathcal{Z}\left\{x\left[n+k\right]\right\}`
    );
    const shifted = replaceIdentifier(
      termNode({ ...term, delay: undefined }, n),
      n,
      add(id(n), number(kk))
    );
    let radius: number | undefined = 0;
    const parts = decompose(shifted, n).map((t) => {
      const r = zTerm(t, n, z, rules);
      radius =
        radius === undefined || r.radius === undefined
          ? undefined
          : Math.max(radius, r.radius);
      return r.node;
    });
    return {
      node: multiply(
        power(Z, number(-kk)),
        parts.length ? parts.reduce((a, b) => add(a, b)) : ZERO
      ),
      radius,
    };
  }
  if (term.rest !== undefined || !isZeroNode(term.gauss))
    throw new TransformError(
      "No table entry covers a factor like this one; the numerical transform still works."
    );
  const k = numericValue(term.power);
  if (k === undefined || !Number.isInteger(k) || k < 0)
    throw new TransformError(
      "Only whole powers of n have a Z-transform table entry."
    );
  const r = ratioOf(term.growth);
  const rv = numericValue(r);
  let node: Node;
  let radius = rv === undefined ? undefined : Math.abs(rv);
  if (!term.osc) {
    rules.add(String.raw`\mathcal{Z}\left\{r^{n}\right\}=\frac{z}{z-r}`);
    node = divide(Z, subtract(Z, r));
  } else {
    const theta = term.osc.freq;
    if (term.osc.kind === "sin" || term.osc.kind === "cos") {
      rules.add(
        String.raw`\mathcal{Z}\left\{r^{n}\cos\theta n\right\}=\frac{z\left(z-r\cos\theta\right)}{z^{2}-2rz\cos\theta+r^{2}},\ \mathcal{Z}\left\{r^{n}\sin\theta n\right\}=\frac{rz\sin\theta}{z^{2}-2rz\cos\theta+r^{2}}`
      );
      const den = add(
        subtract(
          power(Z, number(2)),
          multiply(number(2), multiply(r, multiply(Z, call("cos", theta))))
        ),
        power(r, number(2))
      );
      node =
        term.osc.kind === "cos"
          ? divide(
              multiply(Z, subtract(Z, multiply(r, call("cos", theta)))),
              den
            )
          : divide(multiply(r, multiply(Z, call("sin", theta))), den);
    } else {
      rules.add(String.raw`\cosh\theta n=\frac{e^{\theta n}+e^{-\theta n}}{2}`);
      const up = multiply(r, power(id("e"), theta));
      const down = multiply(r, power(id("e"), negative(theta)));
      const sign = term.osc.kind === "cosh" ? add : subtract;
      node = multiply(
        number(0.5),
        sign(divide(Z, subtract(Z, up)), divide(Z, subtract(Z, down)))
      );
      const th = numericValue(theta);
      radius =
        radius === undefined || th === undefined
          ? undefined
          : radius * Math.exp(Math.abs(th));
    }
  }
  if (k > 0)
    rules.add(
      String.raw`\mathcal{Z}\left\{n^{k}x\left[n\right]\right\}=\left(-z\frac{d}{dz}\right)^{k}X\left(z\right)`
    );
  for (let i = 0; i < k; i++)
    node = fold(negative(multiply(Z, differentiate(node, z))));
  return { node: multiply(term.coef, node), radius };
}

export function zTransform(x: Node, n: string, z: string): SimpleResult {
  const rules = new Set<string>();
  let radius: number | undefined = 0;
  const parts = decompose(x, n).map((t) => {
    const r = zTerm(t, n, z, rules);
    radius =
      radius === undefined || r.radius === undefined
        ? undefined
        : Math.max(radius, r.radius);
    return r.node;
  });
  const node = parts.length
    ? tidy(
        parts.reduce((a, b) => add(a, b)),
        z
      )
    : ZERO;
  return { node, rules: [...rules], radius };
}

/** Π_{j<k−1}(n − j)/(k−1)! = C(n, k−1). */
function binomialNode(n: string, k: number): Node {
  let out: Node = ONE;
  let f = 1;
  for (let j = 0; j < k - 1; j++) {
    out = multiply(out, j === 0 ? id(n) : subtract(id(n), number(j)));
    f *= j + 1;
  }
  return f === 1 ? out : divide(out, number(f));
}

export function inverseZ(X: Node, z: string, n: string): SimpleResult {
  const r = ratFromNode(X, z);
  if (r === undefined) throw new TransformError("NEEDS_NUMBERS");
  if (r.num.length > r.den.length)
    throw new TransformError(
      "X(z) grows faster than z: that is a sequence that starts before n = 0."
    );
  // X(z)/z in partial fractions; each piece times z is in the table.
  const split = partialFractionPieces(r.num, [Q.ZERO, ...r.den]);
  if (split === undefined)
    throw new TransformError(
      "The poles are not exact here; the numerical inverse still works."
    );
  const rules = new Set<string>([
    String.raw`\text{partial fractions of }\frac{X\left(z\right)}{z}`,
    String.raw`\mathcal{Z}^{-1}\left\{\frac{z}{\left(z-p\right)^{k}}\right\}=\binom{n}{k-1}p^{n-k+1}`,
  ]);
  const F = split.field;
  const N = id(n);
  const parts: Node[] = [];
  for (const piece of split.pieces) {
    if (piece.factor.kind === "linear") {
      const c = F.toNode(piece.numerator[0] ?? F.zero);
      const p = piece.factor.root;
      if (F.isZero(p)) {
        // z·z^{−k} = z^{1−k}: an impulse at n = k − 1.
        parts.push(piecewise(N, "=", number(piece.at - 1), c, ZERO));
        continue;
      }
      parts.push(
        multiply(
          c,
          multiply(
            binomialNode(n, piece.at),
            power(F.toNode(p), add(N, number(1 - piece.at)))
          )
        )
      );
      continue;
    }
    if (piece.at > 1)
      throw new TransformError(
        "A repeated complex pole pair has no table entry here; the numerical inverse still works."
      );
    const { b, c } = piece.factor;
    const A = piece.numerator[1] ?? F.zero;
    const B = piece.numerator[0] ?? F.zero;
    const half = F.of(Q.rational(1n, 2n));
    const re = F.negate(F.multiply(b, half)); // ρ cos θ
    const D = F.subtract(c, F.multiply(re, re));
    if (F.sign(D) > 0) {
      rules.add(
        String.raw`\frac{z\left(Az+B\right)}{z^{2}-2\rho z\cos\theta+\rho^{2}}\to\rho^{n}\left(A\cos\theta n+\frac{B+A\rho\cos\theta}{\rho\sin\theta}\sin\theta n\right)`
      );
      const rho = sqrtIn(F, c);
      const theta = call("arccos", divide(F.toNode(re), rho));
      const im = sqrtIn(F, D); // ρ sin θ
      const nTheta = multiply(theta, N);
      parts.push(
        multiply(
          power(rho, N),
          add(
            multiply(F.toNode(A), call("cos", nTheta)),
            multiply(
              divide(F.toNode(F.add(B, F.multiply(A, re))), im),
              call("sin", nTheta)
            )
          )
        )
      );
    } else {
      // Two real poles re ± g, irrational.
      const g = sqrtIn(F, F.negate(D));
      const p1 = add(F.toNode(re), g);
      const p2 = subtract(F.toNode(re), g);
      const coef = (p: Node, q: Node) =>
        divide(add(multiply(F.toNode(A), p), F.toNode(B)), subtract(p, q));
      parts.push(
        add(
          multiply(coef(p1, p2), power(p1, N)),
          multiply(coef(p2, p1), power(p2, N))
        )
      );
    }
  }
  return {
    node: parts.length ? fold(parts.reduce((a, b) => add(a, b))) : ZERO,
    rules: [...rules],
  };
}

// ---- Mellin ----------------------------------------------------------------

export function mellin(f: Node, t: string, s: string): SimpleResult {
  const rules = new Set<string>();
  const S = id(s);
  // The strip lo < Re s < hi where every term's integral converges.
  let lo = -Infinity;
  let hi = Infinity;
  const strip = (a: number, b: number) => {
    lo = Math.max(lo, a);
    hi = Math.min(hi, b);
  };
  const parts = decompose(f, t).map((term) => {
    if (term.delay !== undefined || term.impulse !== undefined)
      throw new TransformError(
        "Steps and impulses have no Mellin table entry here; the numerical transform still works."
      );
    const sp = isZeroNode(term.power) ? S : add(S, term.power);
    const p = numericValue(term.power) ?? 0;
    if (term.rest) {
      const r = ratFromNode(term.rest, t);
      if (r && !term.osc && isZeroNode(term.growth) && isZeroNode(term.gauss)) {
        const isOver = (den: number[]) =>
          r.num.length === 1 &&
          r.den.length === den.length &&
          r.den.every((c, i) =>
            Q.equals(
              Q.multiply(c, Q.rational(1n)),
              Q.multiply(r.num[0], Q.rational(BigInt(den[i])))
            )
          );
        if (isOver([1, 1])) {
          strip(-p, 1 - p);
          rules.add(
            String.raw`\mathcal{M}\left\{\frac{1}{1+t}\right\}=\frac{\pi}{\sin\pi s}`
          );
          return multiply(
            term.coef,
            divide(id("pi"), call("sin", multiply(id("pi"), sp)))
          );
        }
        if (isOver([1, 0, 1])) {
          strip(-p, 2 - p);
          rules.add(
            String.raw`\mathcal{M}\left\{\frac{1}{1+t^{2}}\right\}=\frac{\pi}{2\sin\frac{\pi s}{2}}`
          );
          return multiply(
            term.coef,
            divide(
              id("pi"),
              multiply(
                number(2),
                call("sin", divide(multiply(id("pi"), sp), number(2)))
              )
            )
          );
        }
      }
      throw new TransformError(
        "No Mellin table entry covers a factor like this one; the numerical transform still works."
      );
    }
    if (!isZeroNode(term.gauss)) {
      if (term.osc !== undefined || !isZeroNode(term.growth))
        throw new TransformError(
          "Only a plain Gaussian has a Mellin table entry here."
        );
      const c = fold(negative(term.gauss));
      strip(-p, Infinity);
      rules.add(
        String.raw`\mathcal{M}\left\{e^{-ct^{2}}\right\}=\frac{\Gamma\left(\frac{s}{2}\right)}{2c^{\frac{s}{2}}}`
      );
      const half = divide(sp, number(2));
      return multiply(
        term.coef,
        divide(call("Gamma", half), multiply(number(2), power(c, half)))
      );
    }
    if (term.osc) {
      if (!isZeroNode(term.growth) || term.osc.kind.endsWith("h"))
        throw new TransformError(
          "Only sin bt and cos bt alone have a Mellin table entry here."
        );
      strip(term.osc.kind === "sin" ? -1 - p : -p, 1 - p);
      rules.add(
        String.raw`\mathcal{M}\left\{\cos bt\right\}=\frac{\Gamma\left(s\right)\cos\frac{\pi s}{2}}{b^{s}}`
      );
      return multiply(
        term.coef,
        divide(
          multiply(
            call("Gamma", sp),
            call(term.osc.kind, divide(multiply(id("pi"), sp), number(2)))
          ),
          power(term.osc.freq, sp)
        )
      );
    }
    const a = fold(negative(term.growth));
    const av = numericValue(a);
    if (isZeroNode(a) || (av !== undefined && av < 0))
      throw new TransformError(
        "A power of t alone, or a growing exponential, has no Mellin transform."
      );
    strip(-p, Infinity);
    rules.add(
      String.raw`\mathcal{M}\left\{t^{p}e^{-at}\right\}=\frac{\Gamma\left(s+p\right)}{a^{s+p}}`
    );
    return multiply(term.coef, divide(call("Gamma", sp), power(a, sp)));
  });
  if (lo >= hi)
    throw new TransformError(
      "The terms converge on strips that do not meet: no Mellin transform."
    );
  return {
    node: parts.length ? fold(parts.reduce((x, y) => add(x, y))) : ZERO,
    rules: [...rules],
    strip: [lo, hi],
  };
}

// ---- Hankel ----------------------------------------------------------------

export function hankel(f: Node, r: string, k: string): SimpleResult {
  const rules = new Set<string>();
  const K = id(k);
  const parts = decompose(f, r).map((term) => {
    if (
      term.delay !== undefined ||
      term.impulse !== undefined ||
      term.osc !== undefined
    )
      throw new TransformError(
        "No Hankel table entry covers this; the numerical transform still works."
      );
    const p = numericValue(term.power);
    if (term.rest) {
      // 1/√(r² + a²) → e^{−ak}/k.
      const { rest } = term;
      if (
        p === 0 &&
        rest.type === "BinaryOperator" &&
        rest.name === "Divide" &&
        numericValue(rest.left) === 1 &&
        rest.right.type === "FunctionCall" &&
        rest.right.callee.symbol === "sqrt"
      ) {
        const q = ratFromNode(rest.right.args[0], r);
        if (
          q &&
          q.den.length === 1 &&
          q.num.length === 3 &&
          Q.isZero(q.num[1])
        ) {
          const [, , lead] = q.num;
          const a2 = Q.divide(q.num[0], lead);
          rules.add(
            String.raw`\mathcal{H}_{0}\left\{\frac{1}{\sqrt{r^{2}+a^{2}}}\right\}=\frac{e^{-ak}}{k}`
          );
          const a = call("sqrt", ratToNode({ num: [a2], den: [Q.ONE] }, r));
          return multiply(
            divide(
              term.coef,
              call("sqrt", ratToNode({ num: [lead], den: [Q.ONE] }, r))
            ),
            divide(power(id("e"), negative(multiply(a, K))), K)
          );
        }
      }
      throw new TransformError(
        "No Hankel table entry covers a factor like this one; the numerical transform still works."
      );
    }
    if (!isZeroNode(term.gauss)) {
      if (!isZeroNode(term.growth) || p === undefined || p % 2 !== 0 || p < 0)
        throw new TransformError(
          "Only r^{2m}e^{−cr²} has a Hankel table entry here."
        );
      rules.add(
        String.raw`\mathcal{H}_{0}\left\{e^{-cr^{2}}\right\}=\frac{e^{-\frac{k^{2}}{4c}}}{2c},\ r^{2}\to-\frac{\partial}{\partial c}`
      );
      const C = "c_{gauss}";
      let base: Node = divide(
        power(
          id("e"),
          negative(divide(power(K, number(2)), multiply(number(4), id(C))))
        ),
        multiply(number(2), id(C))
      );
      for (let m = 0; m < p / 2; m++) base = negative(differentiate(base, C));
      return multiply(
        term.coef,
        fold(replaceIdentifier(base, C, fold(negative(term.gauss))))
      );
    }
    const a = fold(negative(term.growth));
    if (isZeroNode(a)) {
      if (p === -1) {
        rules.add(
          String.raw`\mathcal{H}_{0}\left\{\frac{1}{r}\right\}=\frac{1}{k}`
        );
        return divide(term.coef, K);
      }
      throw new TransformError(
        "A power of r alone has no Hankel transform as a function."
      );
    }
    const q = add(power(a, number(2)), power(K, number(2)));
    rules.add(
      String.raw`\mathcal{H}_{0}\left\{e^{-ar}\right\}=\frac{a}{\left(a^{2}+k^{2}\right)^{\frac{3}{2}}},\ \mathcal{H}_{0}\left\{\frac{e^{-ar}}{r}\right\}=\frac{1}{\sqrt{a^{2}+k^{2}}}`
    );
    if (p === 0) return multiply(term.coef, divide(a, power(q, number(1.5))));
    if (p === -1) return multiply(term.coef, divide(ONE, call("sqrt", q)));
    if (p === 1)
      return multiply(
        term.coef,
        divide(
          subtract(
            multiply(number(2), power(a, number(2))),
            power(K, number(2))
          ),
          power(q, number(2.5))
        )
      );
    throw new TransformError(
      "Only e^{−ar}, e^{−ar}/r and r·e^{−ar} have Hankel table entries here."
    );
  });
  return {
    node: parts.length ? fold(parts.reduce((x, y) => add(x, y))) : ZERO,
    rules: [...rules],
  };
}

// ---- Hilbert ---------------------------------------------------------------

function rationalHilbert(rf: RatFunc, t: string, rules: Set<string>): Node {
  const split = partialFractionPieces(rf.num, rf.den);
  if (split === undefined)
    throw new TransformError(
      "The poles are not exact here; the numerical transform still works."
    );
  if (split.whole.some((q, k) => k > 0 && !Q.isZero(q)))
    throw new TransformError(
      "A polynomial part grows: no Hilbert transform as a function."
    );
  rules.add(
    String.raw`\mathcal{H}\left\{\frac{1}{t^{2}+\beta^{2}}\right\}=\frac{t}{\beta\left(t^{2}+\beta^{2}\right)},\ \mathcal{H}\left\{\frac{t}{t^{2}+\beta^{2}}\right\}=-\frac{\beta}{t^{2}+\beta^{2}}`
  );
  const F = split.field;
  const parts: Node[] = [];
  for (const piece of split.pieces) {
    if (piece.factor.kind === "linear")
      throw new TransformError(
        "A pole on the real line: the Hilbert transform's integral does not exist there."
      );
    if (piece.at > 2)
      throw new TransformError(
        "A factor cubed or higher has no table entry here."
      );
    const { b, c } = piece.factor;
    const alpha = F.divide(F.negate(b), F.of(Q.rational(2n)));
    const D = F.subtract(c, F.multiply(alpha, alpha));
    if (F.sign(D) <= 0)
      throw new TransformError(
        "A pole on the real line: no Hilbert transform as a function."
      );
    const A = piece.numerator[1] ?? F.zero;
    const B = F.add(piece.numerator[0] ?? F.zero, F.multiply(A, alpha));
    const X = F.isZero(alpha) ? id(t) : subtract(id(t), F.toNode(alpha));
    const beta = "b_{hilbert}";
    const Bt = id(beta);
    const den = add(power(X, number(2)), power(Bt, number(2)));
    let even: Node = divide(X, multiply(Bt, den)); // H{1/(X²+β²)}
    let odd: Node = negative(divide(Bt, den)); // H{X/(X²+β²)}
    if (piece.at === 2) {
      // 1/(X²+β²)² = −(1/2β) ∂β 1/(X²+β²), and H commutes with ∂β.
      const scale = negative(divide(ONE, multiply(number(2), Bt)));
      even = multiply(scale, differentiate(even, beta));
      odd = multiply(scale, differentiate(odd, beta));
    }
    const value = sqrtIn(F, D);
    parts.push(
      replaceIdentifier(
        add(multiply(F.toNode(B), even), multiply(F.toNode(A), odd)),
        beta,
        value
      )
    );
  }
  return parts.length ? fold(parts.reduce((x, y) => add(x, y))) : ZERO;
}

export function hilbert(f: Node, t: string): SimpleResult {
  const rules = new Set<string>();
  const whole = ratFromNode(f, t);
  if (whole && whole.den.length > 1)
    return { node: rationalHilbert(whole, t, rules), rules: [...rules] };
  const rational: Node[] = [];
  const parts: Node[] = [];
  for (const term of decompose(f, t)) {
    if (
      !isZeroNode(term.growth) ||
      !isZeroNode(term.gauss) ||
      term.delay !== undefined ||
      term.impulse
    )
      throw new TransformError(
        "No Hilbert table entry covers this; the numerical transform still works."
      );
    if (term.rest !== undefined || !isZeroNode(term.power)) {
      if (term.osc)
        throw new TransformError(
          "A rational signal times an oscillation has no exact rule here."
        );
      rational.push(termNode(term, t));
      continue;
    }
    if (!term.osc) {
      rules.add(String.raw`\mathcal{H}\left\{c\right\}=0`);
      continue;
    }
    if (term.osc.kind.endsWith("h"))
      throw new TransformError("sinh and cosh grow: no Hilbert transform.");
    rules.add(
      String.raw`\mathcal{H}\left\{\cos bt\right\}=\sin bt,\ \mathcal{H}\left\{\sin bt\right\}=-\cos bt`
    );
    const arg = multiply(term.osc.freq, id(t));
    parts.push(
      multiply(
        term.coef,
        term.osc.kind === "cos" ? call("sin", arg) : negative(call("cos", arg))
      )
    );
  }
  if (rational.length) {
    const r = ratFromNode(fold(rational.reduce((a, b) => add(a, b))), t);
    if (r === undefined) throw new TransformError("NEEDS_NUMBERS");
    parts.push(rationalHilbert(r, t, rules));
  }
  return {
    node: parts.length ? fold(parts.reduce((x, y) => add(x, y))) : ZERO,
    rules: [...rules],
  };
}

export { functionCall };
