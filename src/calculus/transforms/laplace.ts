/**
 * The Laplace transform, its inverse, and the two-sided transform, exactly.
 *
 * Forward, every term of the decomposition (terms.ts) has a closed form:
 *
 *     L{tⁿ e^{at} sin bt} = n!·Im[(X + ib)^{n+1}] / (X² + b²)^{n+1},  X = s − a
 *
 * and its cos, sinh and cosh relatives, which is the n-th derivative rule
 * written out once by the binomial theorem rather than applied n times; a
 * non-integer power gives Γ(p+1)/X^{p+1}, a Gaussian an erfc, a step its delay
 * factor e^{−τs}. Letters stay letters, taken positive, as a table writes them.
 *
 * Inverse, a rational F(s) is split into partial fractions over the smallest
 * exact field (partialFractions.ts) and each piece read off the table
 * backwards; a delay factor becomes a step, written as a Desmos piecewise so
 * the answer can be graphed as it stands. What is not rational is matched
 * against a short table (s^{−p}, 1/√(s²+b²), arctan(b/s)) and otherwise
 * refused, with the numerical inverse still available.
 */
import {
  add,
  call,
  dependsOn,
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
import { coefficientsIn } from "../integrate";
import { differentiate } from "../../symbolic";
import * as Q from "../rational";
import type { Field } from "../field";
import { partialFractionPieces, type Piece } from "../partialFractions";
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

export interface Group {
  /** The delay τ of the group's factor e^{−τs}; zero for none. */
  delay: Node;
  body: Node;
  /** The body as an exact rational function of s, where it is one. */
  rational?: RatFunc;
}

export interface LaplaceResult {
  node: Node;
  groups: Group[];
  /** Re s must exceed this; undefined when a letter decides it. */
  abscissa?: number;
  rules: string[];
}

function binomial(n: number, k: number) {
  let out = 1;
  for (let i = 1; i <= k; i++) out = (out * (n - k + i)) / i;
  return out;
}
const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

/** (X² ± b²)^m over the binomial sum: the closed forms with tⁿ. */
function oscillationFormula(
  kind: "sin" | "cos" | "sinh" | "cosh",
  X: Node,
  b: Node,
  n: number
): Node {
  const m = n + 1;
  const trig = kind === "sin" || kind === "cos";
  const odd = kind === "sin" || kind === "sinh";
  let top: Node | undefined;
  for (let k = odd ? 1 : 0; k <= m; k += 2) {
    // i^k: for trig the sign alternates every two powers.
    const sign = trig ? ((odd ? (k - 1) / 2 : k / 2) % 2 === 0 ? 1 : -1) : 1;
    const coefficient = binomial(m, k) * sign;
    const piece = multiply(
      number(coefficient),
      multiply(power(X, number(m - k)), power(b, number(k)))
    );
    top = top === undefined ? piece : add(top, piece);
  }
  const base = (trig ? add : subtract)(
    power(X, number(2)),
    power(b, number(2))
  );
  return multiply(
    number(factorial(n)),
    divide(top ?? ZERO, power(base, number(m)))
  );
}

interface Contribution {
  delay: Node;
  body: Node;
  abscissa?: number;
}

function termLaplace(
  term: Term,
  t: string,
  s: string,
  rules: Set<string>
): Contribution[] {
  if (term.impulse) {
    rules.add(
      String.raw`\mathcal{L}\left\{\delta\left(t-\tau\right)\right\}=e^{-\tau s}`
    );
    return [{ delay: term.impulse, body: term.coef, abscissa: -Infinity }];
  }
  if (term.delay) {
    // L{f(t)H(t − τ)} = e^{−τs} L{f(t + τ)}.
    rules.add(
      String.raw`\mathcal{L}\left\{f\left(t\right)H\left(t-\tau\right)\right\}=e^{-\tau s}\mathcal{L}\left\{f\left(t+\tau\right)\right\}`
    );
    const shifted = replaceIdentifier(
      termNode({ ...term, delay: undefined }, t),
      t,
      add(id(t), term.delay)
    );
    return decompose(shifted, t).flatMap((inner) =>
      termLaplace(inner, t, s, rules).map((c) => ({
        ...c,
        delay: fold(add(c.delay, term.delay!)),
      }))
    );
  }
  const a = term.growth;
  const X = isZeroNode(a) ? id(s) : subtract(id(s), a);
  const aValue = numericValue(a);
  const p = numericValue(term.power);
  const plain = (body: Node, abscissa = aValue): Contribution[] => [
    { delay: ZERO, body: fold(multiply(term.coef, body)), abscissa },
  ];

  if (term.rest) {
    // J₀(bt): 1/√(X² + b²).
    const r = term.rest;
    if (
      r.type === "FunctionCall" &&
      r.callee.symbol === "BesselJ" &&
      r.args.length === 2 &&
      numericValue(r.args[0]) === 0 &&
      p === 0 &&
      !term.osc &&
      isZeroNode(term.gauss)
    ) {
      const c = coefficientsIn(r.args[1], t, 1);
      if (c && c.length === 2 && isZeroNode(c[0])) {
        rules.add(
          String.raw`\mathcal{L}\left\{J_{0}\left(bt\right)\right\}=\frac{1}{\sqrt{s^{2}+b^{2}}}`
        );
        return plain(
          divide(
            ONE,
            call("sqrt", add(power(X, number(2)), power(c[1], number(2))))
          )
        );
      }
    }
    throw new TransformError(
      `No table entry covers a factor like this one; the numerical transform still works.`
    );
  }

  if (!isZeroNode(term.gauss)) {
    const q = numericValue(term.gauss);
    if (q !== undefined && q > 0)
      throw new TransformError(
        "e^{t²} grows too fast to have a Laplace transform."
      );
    if (p !== 0 || term.osc)
      throw new TransformError(
        "Only a plain Gaussian e^{−ct²} has a table entry here."
      );
    const k = fold(negative(term.gauss));
    rules.add(
      String.raw`\mathcal{L}\left\{e^{-ct^{2}}\right\}=\frac{\sqrt{\pi}}{2\sqrt{c}}e^{\frac{s^{2}}{4c}}\operatorname{erfc}\left(\frac{s}{2\sqrt{c}}\right)`
    );
    return plain(
      multiply(
        divide(call("sqrt", id("pi")), multiply(number(2), call("sqrt", k))),
        multiply(
          power(id("e"), divide(power(X, number(2)), multiply(number(4), k))),
          call("erfc", divide(X, multiply(number(2), call("sqrt", k))))
        )
      ),
      -Infinity
    );
  }

  if (p === undefined)
    throw new TransformError("The power of t must be a number.");
  if (Number.isInteger(p) && p >= 0) {
    if (!term.osc) {
      rules.add(
        String.raw`\mathcal{L}\left\{t^{n}e^{at}\right\}=\frac{n!}{\left(s-a\right)^{n+1}}`
      );
      return plain(divide(number(factorial(p)), power(X, number(p + 1))));
    }
    const { kind, freq } = term.osc;
    rules.add(
      {
        sin: String.raw`\mathcal{L}\left\{e^{at}\sin bt\right\}=\frac{b}{\left(s-a\right)^{2}+b^{2}}`,
        cos: String.raw`\mathcal{L}\left\{e^{at}\cos bt\right\}=\frac{s-a}{\left(s-a\right)^{2}+b^{2}}`,
        sinh: String.raw`\mathcal{L}\left\{e^{at}\sinh bt\right\}=\frac{b}{\left(s-a\right)^{2}-b^{2}}`,
        cosh: String.raw`\mathcal{L}\left\{e^{at}\cosh bt\right\}=\frac{s-a}{\left(s-a\right)^{2}-b^{2}}`,
      }[kind]
    );
    if (p > 0)
      rules.add(
        String.raw`\mathcal{L}\left\{t^{n}f\left(t\right)\right\}=\left(-1\right)^{n}F^{\left(n\right)}\left(s\right)`
      );
    const b = numericValue(freq);
    const shift = kind.endsWith("h") && b !== undefined ? Math.abs(b) : 0;
    return plain(
      oscillationFormula(kind, X, freq, p),
      aValue === undefined ? undefined : aValue + shift
    );
  }
  if (p === -1 && term.osc?.kind === "sin") {
    rules.add(
      String.raw`\mathcal{L}\left\{\frac{\sin bt}{t}\right\}=\arctan\frac{b}{s}`
    );
    return plain(call("arctan", divide(term.osc.freq, X)));
  }
  if (p > -1 && !term.osc) {
    rules.add(
      String.raw`\mathcal{L}\left\{t^{p}\right\}=\frac{\Gamma\left(p+1\right)}{s^{p+1}}`
    );
    return plain(
      divide(call("Gamma", number(p + 1)), power(X, fold(add(term.power, ONE))))
    );
  }
  throw new TransformError(
    p <= -1
      ? `t^{${p}} is not integrable at 0, so this has no Laplace transform.`
      : "A fractional power times an oscillation has no table entry here."
  );
}

function delayKey(delay: Node) {
  const v = numericValue(delay);
  return v !== undefined ? `n:${v}` : JSON.stringify(delay);
}

/** Groups by delay, each body summed and, where it can be, made one fraction. */
function grouped(parts: Contribution[], s: string): Group[] {
  const map = new Map<string, { delay: Node; bodies: Node[] }>();
  for (const part of parts) {
    const key = delayKey(part.delay);
    const entry = map.get(key) ?? { delay: part.delay, bodies: [] };
    entry.bodies.push(part.body);
    map.set(key, entry);
  }
  return [...map.values()]
    .sort((x, y) => (numericValue(x.delay) ?? 0) - (numericValue(y.delay) ?? 0))
    .map(({ delay, bodies }) => {
      const total = fold(bodies.reduce((x, y) => add(x, y)));
      const rational = ratFromNode(total, s);
      return {
        delay,
        body: rational ? ratToNode(rational, s) : total,
        rational,
      };
    });
}

export function joinGroups(groups: Group[], s: string): Node {
  const parts = groups
    .filter((g) => !(g.rational && g.rational.num.length === 0))
    .map((g) =>
      isZeroNode(g.delay)
        ? g.body
        : multiply(power(id("e"), negative(multiply(g.delay, id(s)))), g.body)
    );
  if (parts.length === 0) return ZERO;
  return fold(parts.reduce((x, y) => add(x, y)));
}

export function laplace(f: Node, t: string, s: string): LaplaceResult {
  const rules = new Set<string>();
  const terms = decompose(f, t);
  if (terms.length > 1)
    rules.add(
      String.raw`\mathcal{L}\left\{af+bg\right\}=a\mathcal{L}\left\{f\right\}+b\mathcal{L}\left\{g\right\}`
    );
  const parts = terms.flatMap((term) => termLaplace(term, t, s, rules));
  let abscissa: number | undefined = -Infinity;
  for (const part of parts)
    abscissa =
      abscissa === undefined || part.abscissa === undefined
        ? undefined
        : Math.max(abscissa, part.abscissa);
  const groups = grouped(parts, s);
  return {
    node: joinGroups(groups, s),
    groups,
    abscissa: parts.length === 0 ? -Infinity : abscissa,
    rules: [...rules],
  };
}

// ---- the inverse -----------------------------------------------------------

export interface InverseResult {
  node: Node;
  /** Impulses δ^{(k)}(t − τ), which a graph cannot draw, as LaTeX. */
  impulses: string[];
  rules: string[];
}

/** f(t − τ)H(t − τ), written as a Desmos piecewise. */
function delayed(body: Node, t: string, delay: Node): Node {
  if (isZeroNode(delay)) return body;
  const shifted = fold(replaceIdentifier(body, t, subtract(id(t), delay)));
  return piecewise(id(t), ">=", delay, shifted, ZERO);
}

function sqrtIn<T>(F: Field<T>, value: T): Node {
  const exact = F.sqrt(value);
  return exact !== undefined ? F.toNode(exact) : call("sqrt", F.toNode(value));
}

/** One partial-fraction piece back to the time domain. */
function pieceInverse<T>(
  F: Field<T>,
  piece: Piece<T>,
  t: string,
  rules: Set<string>
): Node {
  const T_ = id(t);
  const { factor, at } = piece;
  if (factor.kind === "linear") {
    rules.add(
      String.raw`\mathcal{L}^{-1}\left\{\frac{1}{\left(s-r\right)^{k}}\right\}=\frac{t^{k-1}e^{rt}}{\left(k-1\right)!}`
    );
    const c = piece.numerator[0] ?? F.zero;
    let out: Node = divide(F.toNode(c), number(factorial(at - 1)));
    if (at > 1) out = multiply(out, power(T_, number(at - 1)));
    if (!F.isZero(factor.root))
      out = multiply(out, power(id("e"), multiply(F.toNode(factor.root), T_)));
    return out;
  }
  // x² + bx + c = (x − α)² + D, D = c − b²/4.
  const B = piece.numerator[0] ?? F.zero;
  const A = piece.numerator[1] ?? F.zero;
  const alpha = F.divide(F.negate(factor.b), F.of(Q.rational(2n)));
  const D = F.subtract(factor.c, F.multiply(alpha, alpha));
  const trig = F.sign(D) > 0;
  const w = sqrtIn(F, trig ? D : F.negate(D));
  const shifted = F.add(B, F.multiply(A, alpha)); // A(s − α) + (B + Aα)
  const [S, Cc] = trig ? ["sin", "cos"] : ["sinh", "cosh"];
  const wt = multiply(w, T_);
  let body: Node;
  if (at === 1) {
    rules.add(
      trig
        ? String.raw`\mathcal{L}^{-1}\left\{\frac{A\left(s-\alpha\right)+B}{\left(s-\alpha\right)^{2}+\beta^{2}}\right\}=e^{\alpha t}\left(A\cos\beta t+\frac{B}{\beta}\sin\beta t\right)`
        : String.raw`\mathcal{L}^{-1}\left\{\frac{A\left(s-\alpha\right)+B}{\left(s-\alpha\right)^{2}-\gamma^{2}}\right\}=e^{\alpha t}\left(A\cosh\gamma t+\frac{B}{\gamma}\sinh\gamma t\right)`
    );
    body = add(
      multiply(F.toNode(A), call(Cc, wt)),
      multiply(divide(F.toNode(shifted), w), call(S, wt))
    );
  } else {
    // Iₖ = L⁻¹{1/(X² ± w²)ᵏ} by the reduction
    //   1/(X²+w²)^{k+1} = [1/(X²+w²)ᵏ − X·X/(X²+w²)^{k+1}]/w²,
    // with L⁻¹{X/(X²+w²)^{k+1}} = t·Iₖ/(2k) (the derivative rule) and a factor
    // X read as d/dt, since t·Iₖ is zero at t = 0. Hyperbolic: the signs flip.
    rules.add(
      String.raw`\mathcal{L}^{-1}\left\{\frac{s}{\left(s^{2}+\beta^{2}\right)^{k+1}}\right\}=\frac{t}{2k}\mathcal{L}^{-1}\left\{\frac{1}{\left(s^{2}+\beta^{2}\right)^{k}}\right\}`
    );
    const I: Node[] = [ZERO, divide(call(S, wt), w)];
    for (let k = 1; k < at; k++) {
      const derivative = differentiate(
        divide(multiply(T_, I[k]), number(2 * k)),
        t
      );
      I.push(
        fold(
          divide(
            trig ? subtract(I[k], derivative) : subtract(derivative, I[k]),
            power(w, number(2))
          )
        )
      );
    }
    const J = divide(multiply(T_, I[at - 1]), number(2 * (at - 1)));
    body = add(multiply(F.toNode(A), J), multiply(F.toNode(shifted), I[at]));
  }
  if (!F.isZero(alpha))
    body = multiply(power(id("e"), multiply(F.toNode(alpha), T_)), body);
  return body;
}

function deltaLatex(order: number, coef: string, t: string, delay: string) {
  const arg = delay === "0" ? t : `${t}-${delay}`;
  const mark =
    order === 0 ? "" : order === 1 ? "'" : order === 2 ? "''" : `^{(${order})}`;
  return `${coef}\\delta${mark}\\left(${arg}\\right)`;
}

/** A non-rational term against the short table. */
function tableInverse(
  term: Node,
  s: string,
  t: string,
  rules: Set<string>
): Node | undefined {
  const pieces = decompose(term, s);
  if (pieces.length !== 1) return undefined;
  const [p] = pieces;
  const T_ = id(t);
  const power_ = numericValue(p.power);
  if (
    !p.rest &&
    !p.osc &&
    power_ !== undefined &&
    power_ < 0 &&
    !Number.isInteger(power_)
  ) {
    // s^{−q} → t^{q−1}/Γ(q).
    const q = -power_;
    rules.add(
      String.raw`\mathcal{L}^{-1}\left\{\frac{1}{s^{q}}\right\}=\frac{t^{q-1}}{\Gamma\left(q\right)}`
    );
    return multiply(
      p.coef,
      divide(power(T_, number(q - 1)), call("Gamma", number(q)))
    );
  }
  if (p.rest && power_ === 0 && !p.osc) {
    const r = p.rest;
    // 1/(s − a)^q, 1/√(s² + b²), arctan(b/s).
    const reciprocalOf =
      r.type === "BinaryOperator" &&
      r.name === "Divide" &&
      numericValue(r.left) === 1
        ? r.right
        : undefined;
    const base = reciprocalOf ?? r;
    let inner: Node | undefined;
    let q: number | undefined;
    if (base.type === "FunctionCall" && base.callee.symbol === "sqrt") {
      [inner] = base.args;
      q = 0.5;
    } else if (base.type === "BinaryOperator" && base.name === "Exponent") {
      inner = base.left;
      q = numericValue(base.right);
    }
    if (reciprocalOf && inner && q !== undefined) {
      const c = coefficientsIn(inner, s, 2);
      if (c && c.length === 2 && numericValue(c[1]) === 1) {
        rules.add(
          String.raw`\mathcal{L}^{-1}\left\{\frac{1}{\left(s-a\right)^{q}}\right\}=\frac{t^{q-1}e^{at}}{\Gamma\left(q\right)}`
        );
        const a = fold(negative(c[0]));
        return multiply(
          p.coef,
          multiply(
            divide(power(T_, number(q - 1)), call("Gamma", number(q))),
            power(id("e"), multiply(a, T_))
          )
        );
      }
      if (
        c &&
        c.length === 3 &&
        q === 0.5 &&
        isZeroNode(c[1]) &&
        numericValue(c[2]) === 1
      ) {
        rules.add(
          String.raw`\mathcal{L}^{-1}\left\{\frac{1}{\sqrt{s^{2}+b^{2}}}\right\}=J_{0}\left(bt\right)`
        );
        return multiply(
          p.coef,
          functionCall("BesselJ", ZERO, multiply(call("sqrt", c[0]), T_))
        );
      }
    }
    if (r.type === "FunctionCall" && r.callee.symbol === "arctan") {
      const [arg] = r.args;
      if (
        arg.type === "BinaryOperator" &&
        arg.name === "Divide" &&
        !dependsOn(arg.left, s)
      ) {
        const c = coefficientsIn(arg.right, s, 1);
        if (
          c &&
          c.length === 2 &&
          isZeroNode(c[0]) &&
          numericValue(c[1]) === 1
        ) {
          rules.add(
            String.raw`\mathcal{L}^{-1}\left\{\arctan\frac{b}{s}\right\}=\frac{\sin bt}{t}`
          );
          return multiply(
            p.coef,
            divide(call("sin", multiply(arg.left, T_)), T_)
          );
        }
      }
    }
  }
  return undefined;
}

export function inverseLaplace(F: Node, s: string, t: string): InverseResult {
  const rules = new Set<string>();
  const impulses: string[] = [];
  // Terms grouped by their delay factor e^{−τs}.
  const groups = new Map<string, { delay: Node; terms: Node[] }>();
  for (const term of decompose(F, s)) {
    if (term.impulse !== undefined || term.delay !== undefined)
      throw new TransformError(
        "A step or an impulse in s is not a transform this inverts."
      );
    const delay = fold(negative(term.growth));
    const when = numericValue(delay);
    if (when !== undefined && when < 0)
      throw new TransformError(
        "A factor e^{as} with a > 0 would be a signal that starts before t = 0."
      );
    const key = delayKey(delay);
    const entry = groups.get(key) ?? { delay, terms: [] };
    entry.terms.push(termNode({ ...term, growth: ZERO }, s));
    groups.set(key, entry);
  }
  if ([...groups.values()].some((g) => !isZeroNode(g.delay)))
    rules.add(
      String.raw`\mathcal{L}^{-1}\left\{e^{-\tau s}F\left(s\right)\right\}=f\left(t-\tau\right)H\left(t-\tau\right)`
    );
  const outputs: Node[] = [];
  for (const { delay, terms } of groups.values()) {
    const total = fold(terms.reduce((x, y) => add(x, y)));
    const rational = ratFromNode(total, s);
    let body: Node | undefined;
    if (rational) {
      const split = partialFractionPieces(rational.num, rational.den);
      if (split === undefined)
        throw new TransformError(
          "The denominator's roots are not exact here (a cubic with no rational root, say); the numerical inverse still works."
        );
      rules.add(
        String.raw`\text{partial fractions, then each piece from the table}`
      );
      const Fd = split.field;
      split.whole.forEach((q, k) => {
        if (Q.isZero(q)) return;
        rules.add(
          String.raw`\mathcal{L}^{-1}\left\{s^{k}\right\}=\delta^{\left(k\right)}\left(t\right)`
        );
        const coef = Q.isOne(q) ? "" : Q.toLatex(q);
        const d = numericValue(delay);
        impulses.push(
          deltaLatex(k, coef, t, d === undefined ? "\\tau" : String(d))
        );
      });
      const parts = split.pieces.map((piece) =>
        pieceInverse(Fd, piece, t, rules)
      );
      body = parts.length ? fold(parts.reduce((x, y) => add(x, y))) : undefined;
    } else {
      const parts: Node[] = [];
      for (const term of terms) {
        const inverse = tableInverse(fold(term), s, t, rules);
        if (inverse === undefined)
          throw new TransformError(
            "No exact inverse: this F(s) is neither a rational function with exact roots nor in the table. The numerical inverse still works."
          );
        parts.push(inverse);
      }
      body = fold(parts.reduce((x, y) => add(x, y)));
    }
    if (body) outputs.push(delayed(body, t, delay));
  }
  return {
    node: outputs.length ? fold(outputs.reduce((x, y) => add(x, y))) : ZERO,
    impulses,
    rules: [...rules],
  };
}

// ---- two-sided -------------------------------------------------------------

export interface BilateralResult extends LaplaceResult {
  /** The strip of convergence, left < Re s < right. */
  strip: [number | undefined, number | undefined];
}

/** Applies a half-line transform on each side of 0. */
export function bilateralLaplace(
  right: Node,
  left: Node,
  t: string,
  s: string
): BilateralResult {
  const R = laplace(right, t, s);
  const Lft = laplace(left, t, s);
  // ∫_{−∞}^0 f(t)e^{−st}dt = L{f(−t)}(−s).
  const leftGroups = Lft.groups.map((g) => {
    const body = fold(replaceIdentifier(g.body, s, negative(id(s))));
    const rational = ratFromNode(body, s);
    return {
      delay: fold(negative(g.delay)),
      body: rational ? ratToNode(rational, s) : body,
      rational,
    };
  });
  const node = fold(add(R.node, joinGroupsSigned(leftGroups, s)));
  const rational = ratFromNode(node, s);
  return {
    node: rational ? ratToNode(rational, s) : node,
    groups: [...R.groups, ...leftGroups],
    abscissa: R.abscissa,
    strip: [R.abscissa, Lft.abscissa === undefined ? undefined : -Lft.abscissa],
    rules: [
      String.raw`\mathcal{B}\left\{f\right\}\left(s\right)=\mathcal{L}\left\{f\left(t\right)\right\}\left(s\right)+\mathcal{L}\left\{f\left(-t\right)\right\}\left(-s\right)`,
      ...new Set([...R.rules, ...Lft.rules]),
    ],
  };
}

function joinGroupsSigned(groups: Group[], s: string): Node {
  return joinGroups(groups, s);
}
