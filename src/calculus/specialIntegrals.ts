/**
 * Antiderivatives written with special functions, for integrands that have
 * no elementary one.
 *
 * `∫ eˣ/x dx` has no elementary antiderivative (nonElementary.ts proves the
 * shapes), but it has an exact one: Ei(x). Every function used here is
 * defined in Desmos by src/symbolic/special.ts, so the answer graphs with its
 * real notation, and `evaluate` knows each one, so the answer is checked by
 * differentiating it back like any other.
 *
 * The shapes, for linear arguments and a constant multiple c:
 *
 * - e^{ax+b}/(px+q) = (e^{b−aq/p}/p)·Ei(a(px+q)/p)
 * - sin(ax)/x = Si(ax), cos(ax)/x = Ci(|a|x), sinh(ax)/x = Shi(ax),
 *   cosh(ax)/x = Chi(|a|x)
 * - 1/ln(ax+b) = li(ax+b)/a
 * - e^{−kx²} = (√π/(2√k))·erf(√k x), e^{kx²} = (√π/(2√k))·erfi(√k x)
 * - sin(kx²) = √(π/(2k))·S(√(2k/π)x), cos(kx²) the same with C (Fresnel)
 * - ln(1 + ax)/x = −Li₂(−ax)
 *
 * A sum is answered term by term when every term is either elementary or one
 * of these.
 */
import {
  add,
  call,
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
  quotientFactors,
  topLevelTerms,
  constantValue,
  freshName,
  mapChildNodes,
  replaceIdentifier,
  replaceSubtree,
  sameTree,
  subtract,
  visit,
  type Node,
} from "../symbolic";
import { coefficientsIn } from "./integrate";

export interface SpecialAntiderivative {
  value: Node;
  /** The special functions it is written with, by symbol. */
  uses: string[];
  /** Set when one integration by parts came first. */
  byParts?: boolean;
}

/**
 * Exact polynomial coefficients as numbers, or undefined. Shapes were read
 * from samples (x = 0, 1, 2.5), which a polynomial built to agree there
 * passes, and a NaN residual compared false and passed too (2026-11-24
 * review). Coefficients may be any constant, π included.
 */
function coefficients(node: Node, variable: string): number[] | undefined {
  const parts = coefficientsIn(fold(node), variable, 8);
  if (parts === undefined) return undefined;
  const out: number[] = [];
  for (const part of parts) {
    const folded = fold(part);
    if (dependsOn(folded, variable)) return undefined;
    const v = evaluate(folded, {});
    if (!Number.isFinite(v)) return undefined;
    out.push(v);
  }
  while (out.length > 0 && out[out.length - 1] === 0) out.pop();
  return out;
}

/** `a` when the node is exactly `a·x + b` with a ≠ 0, with `b`. */
function linear(node: Node, variable: string) {
  const c = coefficients(node, variable);
  if (c === undefined || c.length !== 2) return undefined;
  return { a: c[1], b: c[0] };
}

/** `k` when the node is exactly `k·x²`. */
function pureSquare(node: Node, variable: string): number | undefined {
  const c = coefficients(node, variable);
  if (c === undefined || c.length !== 3 || c[0] !== 0 || c[1] !== 0)
    return undefined;
  return c[2];
}

const num = (v: number): Node => (v < 0 ? negative(number(-v)) : number(v));

/** v as p/q when it is a fraction with a small denominator, else a decimal. */
function exact(v: number): Node {
  for (let q = 1; q <= 1000; q++) {
    const p = Math.round(v * q);
    if (Math.abs(v * q - p) < 1e-9 * Math.max(1, Math.abs(v * q)))
      return q === 1 ? num(p) : divide(num(p), number(q));
  }
  return num(v);
}

function exponent(node: Node): Node | undefined {
  if (
    node.type === "BinaryOperator" &&
    node.name === "Exponent" &&
    node.left.type === "Identifier" &&
    node.left.symbol === "e"
  )
    return node.right;
  if (node.type === "FunctionCall" && node.callee.symbol === "exp")
    return node.args[0];
  return undefined;
}

/** One term: a constant times a shape, or undefined. */
function oneTerm(
  node: Node,
  variable: string
): SpecialAntiderivative | undefined {
  const factors: { node: Node; inNumerator: boolean }[] = [];
  quotientFactors(fold(node), true, factors);
  let constant: Node = number(1);
  const top: Node[] = [];
  const bottom: Node[] = [];
  for (const f of factors) {
    if (!dependsOn(f.node, variable))
      constant = f.inNumerator
        ? multiply(constant, f.node)
        : divide(constant, f.node);
    else (f.inNumerator ? top : bottom).push(f.node);
  }
  const shaped =
    shape(top, bottom, variable) ?? gammaShape(top, bottom, variable);
  if (shaped === undefined) return undefined;
  return { value: fold(multiply(constant, shaped.value)), uses: shaped.uses };
}

/**
 * xˢ e^{kx+b} with k < 0 and s not a whole number (Special-01): with
 * c = −k, t = cx turns it into the tail of Γ's integral,
 *
 *   ∫ xˢ e^{−cx+b} dx = −e^{b} c^{−(s+1)} Γ(s+1, cx),
 *
 * the upper incomplete gamma function. Whole s is elementary and half-whole
 * s is erf plus elementary, both found by the shapes before this one.
 */
function gammaShape(
  top: Node[],
  bottom: Node[],
  variable: string
): SpecialAntiderivative | undefined {
  let s = 0;
  let rate: { a: number; b: number } | undefined;
  const powerOf = (n: Node): number | undefined => {
    if (n.type === "Identifier" && n.symbol === variable) return 1;
    if (
      n.type === "FunctionCall" &&
      n.callee.symbol === "sqrt" &&
      n.args.length === 1 &&
      n.args[0].type === "Identifier" &&
      n.args[0].symbol === variable
    )
      return 0.5;
    if (
      n.type === "BinaryOperator" &&
      n.name === "Exponent" &&
      n.left.type === "Identifier" &&
      n.left.symbol === variable &&
      !dependsOn(n.right, variable)
    ) {
      const p = evaluate(fold(n.right), {});
      return Number.isFinite(p) ? p : undefined;
    }
    return undefined;
  };
  for (const f of top) {
    const e = exponent(f);
    if (e !== undefined) {
      if (rate) return undefined;
      rate = linear(e, variable);
      if (!rate) return undefined;
      continue;
    }
    const p = powerOf(f);
    if (p === undefined) return undefined;
    s += p;
  }
  for (const f of bottom) {
    const p = powerOf(f);
    if (p === undefined) return undefined;
    s -= p;
  }
  if (!rate || !(rate.a < 0) || Number.isInteger(2 * s)) return undefined;
  const c = -rate.a;
  const x = id(variable);
  const order = exact(s + 1);
  const value = negative(
    multiply(
      multiply(
        rate.b === 0 ? number(1) : call("exp", exact(rate.b)),
        c === 1 ? number(1) : power(exact(c), negative(order))
      ),
      functionCall("Gamma", order, c === 1 ? x : multiply(exact(c), x))
    )
  );
  return { value, uses: ["Gamma_inc"] };
}

function shape(
  top: Node[],
  bottom: Node[],
  variable: string
): SpecialAntiderivative | undefined {
  const x = id(variable);
  // Over a linear denominator.
  if (top.length === 1 && bottom.length === 1) {
    const den = linear(bottom[0], variable);
    const [t] = top;
    if (den !== undefined) {
      const { a: p, b: q } = den;
      const ex = exponent(t);
      if (ex !== undefined) {
        const e = linear(ex, variable);
        if (e !== undefined) {
          // ∫ e^{ax+b}/(px+q) = e^{b − aq/p}/p · Ei(a(px+q)/p)
          const shift = e.b - (e.a * q) / p;
          const frontNode =
            shift === 0
              ? divide(number(1), num(p))
              : divide(power(id("e"), num(shift)), num(p));
          return {
            value: multiply(
              frontNode,
              call("Ei", multiply(num(e.a / p), bottom[0]))
            ),
            uses: ["Ei"],
          };
        }
      }
      if (
        q === 0 &&
        t.type === "FunctionCall" &&
        t.args.length === 1 &&
        ["sin", "cos", "sinh", "cosh"].includes(t.callee.symbol)
      ) {
        const w = linear(t.args[0], variable);
        if (w !== undefined && w.b === 0) {
          // ∫ g(ax)/(px) = (1/p)·G(ax); the cosines are even, so |a|.
          const name = { sin: "Si", cos: "Ci", sinh: "Shi", cosh: "Chi" }[
            t.callee.symbol
          ]!;
          // Ci and Chi are defined for positive arguments only, while
          // cos(ax)/x lives on both sides of 0: Ci(|ax|) differentiates
          // to cos(ax)/x on each (2026-11-24 review: Ci(x) at x = −1).
          const even = t.callee.symbol === "cos" || t.callee.symbol === "cosh";
          const rate = even ? Math.abs(w.a) : w.a;
          const argument = multiply(num(rate), x);
          return {
            value: divide(
              call(name, even ? call("abs", argument) : argument),
              num(p)
            ),
            uses: [name],
          };
        }
      }
      if (
        q === 0 &&
        t.type === "FunctionCall" &&
        t.callee.symbol === "ln" &&
        t.args.length === 1
      ) {
        // ∫ ln(1 + ax)/(px) = −Li₂(−ax)/p
        const inner = linear(t.args[0], variable);
        if (inner !== undefined && inner.b === 1)
          return {
            value: negative(
              divide(call("Li_2", multiply(num(-inner.a), x)), num(p))
            ),
            uses: ["Li_2"],
          };
      }
    }
  }
  // 1/ln(ax + b)
  if (top.length === 0 && bottom.length === 1) {
    const [l] = bottom;
    if (l.type === "FunctionCall" && l.callee.symbol === "ln") {
      const inner = linear(l.args[0], variable);
      if (inner !== undefined)
        return {
          value: divide(call("li", l.args[0]), num(inner.a)),
          uses: ["li"],
        };
    }
  }
  if (top.length === 1 && bottom.length === 0) {
    const [t] = top;
    // e^{kx²}
    const ex = exponent(t);
    if (ex !== undefined) {
      const k = pureSquare(ex, variable);
      if (k !== undefined) {
        const front = divide(
          power(id("pi"), divide(number(1), number(2))),
          multiply(
            number(2),
            power(num(Math.abs(k)), divide(number(1), number(2)))
          )
        );
        const name = k < 0 ? "erf" : "erfi";
        return {
          value: multiply(
            front,
            call(
              name,
              multiply(power(num(Math.abs(k)), divide(number(1), number(2))), x)
            )
          ),
          uses: [name],
        };
      }
    }
    // sin(kx²), cos(kx²), k > 0: Fresnel.
    if (
      t.type === "FunctionCall" &&
      (t.callee.symbol === "sin" || t.callee.symbol === "cos") &&
      t.args.length === 1
    ) {
      const k = pureSquare(t.args[0], variable);
      if (k !== undefined && k > 0) {
        const name = t.callee.symbol === "sin" ? "FresnelS" : "FresnelC";
        const half = divide(number(1), number(2));
        // √(π/(2k)) · F(√(2k/π) x)
        return {
          value: multiply(
            power(divide(id("pi"), num(2 * k)), half),
            call(name, multiply(power(divide(num(2 * k), id("pi")), half), x))
          ),
          uses: [name],
        };
      }
    }
  }
  return moreShapes(top, bottom, variable);
}

/** n when the node is the variable to an integer power n. */
function powerOfX(node: Node, variable: string): number | undefined {
  if (node.type === "Identifier" && node.symbol === variable) return 1;
  if (
    node.type === "BinaryOperator" &&
    node.name === "Exponent" &&
    node.left.type === "Identifier" &&
    node.left.symbol === variable &&
    !dependsOn(node.right, variable)
  ) {
    const n = evaluate(fold(node.right), {});
    return Number.isInteger(n) ? n : undefined;
  }
  return undefined;
}

const isCallOf = (node: Node, names: readonly string[]) =>
  node.type === "FunctionCall" &&
  node.args.length === 1 &&
  names.includes(node.callee.symbol);

/** The highest power a reduction formula is run down from. */
const MAX_POWER = 12;

/**
 * The families the shapes above start, run down by a reduction formula to
 * the one special function each ends in, and a few single shapes besides.
 * Every answer is differentiated back by the caller before it is used.
 *
 * - e^{ax+b}/xⁿ = −e^{ax+b}/((n−1)xⁿ⁻¹) + a/(n−1) ∫e^{ax+b}/xⁿ⁻¹  → Ei
 * - sin(ax)/xⁿ, cos(ax)/xⁿ, each to the other one power down       → Si, Ci
 * - x²ᵐ e^{kx²} = x²ᵐ⁻¹e^{kx²}/(2k) − (2m−1)/(2k) ∫x²ᵐ⁻² e^{kx²}  → erf, erfi
 * - e^{kx²+bx+c}, the square completed                               → erf, erfi
 * - 1/ln²x = −x/ln x + li(x)                                         → li
 * - ln x/(q(1−x)) = Li₂(1−x)/q                                       → Li₂
 */
function moreShapes(
  top: Node[],
  bottom: Node[],
  variable: string
): SpecialAntiderivative | undefined {
  const x = id(variable);
  if (top.length === 1 && bottom.length === 1) {
    const [t] = top;
    const n = powerOfX(bottom[0], variable);
    if (n !== undefined && n >= 2 && n <= MAX_POWER) {
      const ex = exponent(t);
      const e = ex && linear(ex, variable);
      if (e) return expOverPower(t, e.a, n, variable);
      if (isCallOf(t, ["sin", "cos"]) && t.type === "FunctionCall") {
        const w = linear(t.args[0], variable);
        if (w !== undefined && w.b === 0)
          return trigOverPower(
            t.callee.symbol as "sin" | "cos",
            w.a,
            n,
            variable
          );
      }
    }
    // ln x / (q − qx)
    if (
      t.type === "FunctionCall" &&
      t.callee.symbol === "ln" &&
      t.args.length === 1 &&
      t.args[0].type === "Identifier" &&
      t.args[0].symbol === variable
    ) {
      const den = linear(bottom[0], variable);
      if (den !== undefined && den.b !== 0 && Math.abs(den.a + den.b) < 1e-12)
        return {
          value: divide(call("Li_2", add(number(1), negative(x))), num(den.b)),
          uses: ["Li_2"],
        };
    }
  }
  // 1/ln²x
  if (top.length === 0 && bottom.length === 1) {
    const [b] = bottom;
    if (
      b.type === "BinaryOperator" &&
      b.name === "Exponent" &&
      isCallOf(b.left, ["ln"]) &&
      b.left.type === "FunctionCall" &&
      b.left.args[0].type === "Identifier" &&
      b.left.args[0].symbol === variable &&
      !dependsOn(b.right, variable) &&
      evaluate(fold(b.right), {}) === 2
    )
      return {
        value: add(negative(divide(x, call("ln", x))), call("li", x)),
        uses: ["li"],
      };
  }
  // xⁿ e^{kx²}, n even
  if (top.length === 2 && bottom.length === 0) {
    for (const [i, j] of [
      [0, 1],
      [1, 0],
    ]) {
      const ex = exponent(top[i]);
      const n = powerOfX(top[j], variable);
      if (ex === undefined || n === undefined) continue;
      const k = pureSquare(ex, variable);
      if (k !== undefined && n % 2 === 0 && n >= 2 && n <= MAX_POWER)
        return gaussMoment(top[i], k, n, variable);
    }
  }
  // e^{kx² + bx + c}: the square completed, then erf or erfi.
  if (top.length === 1 && bottom.length === 0) {
    const ex = exponent(top[0]);
    const c = ex && coefficients(ex, variable);
    if (c && c.length === 3 && c[2] !== 0 && (c[1] !== 0 || c[0] !== 0)) {
      const [, , k] = c;
      const h = c[1] / (2 * k);
      const m = c[0] - (c[1] * c[1]) / (4 * k);
      const half = divide(number(1), number(2));
      const root = power(num(Math.abs(k)), half);
      const name = k < 0 ? "erf" : "erfi";
      const front = divide(
        multiply(power(id("e"), num(m)), power(id("pi"), half)),
        multiply(number(2), root)
      );
      return {
        value: multiply(front, call(name, multiply(root, add(x, num(h))))),
        uses: [name],
      };
    }
  }
  return familyShapes(top, bottom, variable);
}

/**
 * The families a substitution lands on in the hard integrals (the 40-case
 * benchmark, docs/coverage/benchmark), each by the theorem that closes it:
 *
 * - e^{ax+b}/((p₁x+q₁)(p₂x+q₂)…), distinct roots: partial fractions, then
 *   each piece is Ei.
 * - xⁿ ln(1 − c·e^{ax+b}): ln(1 − Z) = −Li₁(Z) and dLiₛ(Z)/dx = a·Liₛ₋₁(Z),
 *   so ∫xⁿLiₛ(Z) = xⁿLiₛ₊₁(Z)/a − (n/a)∫xⁿ⁻¹Liₛ₊₁(Z): the polylogarithm
 *   ladder, up to Li₄.
 * - x·Jₙ(ax)² = (x²/2)(Jₙ(ax)² − Jₙ₋₁(ax)Jₙ₊₁(ax)): Lommel's integral.
 * - arctan(ax)/x = Ti₂(ax), the inverse tangent integral.
 * - x²ᵐ cos(kx²) and x²ᵐ sin(kx²), by parts down to Fresnel C and S.
 */
function familyShapes(
  top: Node[],
  bottom: Node[],
  variable: string
): SpecialAntiderivative | undefined {
  const x = id(variable);
  // e^{ax+b} over several distinct linear factors.
  if (top.length === 1 && bottom.length >= 2) {
    const ex = exponent(top[0]);
    const lines = bottom.map((b) => linear(b, variable));
    if (
      ex !== undefined &&
      linear(ex, variable) !== undefined &&
      lines.every((l) => l !== undefined)
    ) {
      const roots = lines.map((l) => -l.b / l.a);
      const distinct = roots.every((r, i) =>
        roots.every((s, j) => i === j || Math.abs(r - s) > 1e-12)
      );
      if (distinct) {
        let total: Node = number(0);
        const uses = new Set<string>();
        for (let i = 0; i < bottom.length; i++) {
          // 1/Π(pⱼx + qⱼ) = Σ cᵢ/(pᵢx + qᵢ), cᵢ = 1/Π_{j≠i}(pⱼrᵢ + qⱼ).
          let c = 1;
          lines.forEach((l, j) => {
            if (j !== i) c /= l.a * roots[i] + l.b;
          });
          const piece = shape([top[0]], [bottom[i]], variable);
          if (piece === undefined) return undefined;
          piece.uses.forEach((u) => uses.add(u));
          total = add(total, multiply(exact(c), piece.value));
        }
        return { value: fold(total), uses: [...uses] };
      }
    }
  }
  // xⁿ ln(1 − c·e^{ax+b}).
  if (bottom.length === 0 && (top.length === 1 || top.length === 2)) {
    const logAt = top.findIndex((t) => isCallOf(t, ["ln"]));
    const n =
      top.length === 1 ? 0 : powerOfX(top[1 - logAt] ?? number(0), variable);
    if (logAt >= 0 && n !== undefined && n >= 0 && n <= 2) {
      const log = top[logAt];
      const Z = log.type === "FunctionCall" ? oneMinus(log.args[0]) : undefined;
      const rate = Z && exponentialRate(Z, variable);
      if (Z !== undefined && rate !== undefined) {
        const li = (s: number) => call(`Li_${s}`, Z);
        // ∫ xᵏ Liₛ(Z) dx
        const ladder = (k: number, s: number): Node =>
          k === 0
            ? divide(li(s + 1), exact(rate))
            : add(
                divide(multiply(power(x, number(k)), li(s + 1)), exact(rate)),
                negative(multiply(exact(k / rate), ladder(k - 1, s + 1)))
              );
        const uses = Array.from({ length: n + 1 }, (_, k) => `Li_${k + 2}`);
        // ln(1 − Z) = −Li₁(Z)
        return { value: fold(negative(ladder(n, 1))), uses };
      }
    }
  }
  // x·Jₙ(ax)²
  if (bottom.length === 0 && top.length === 2) {
    for (const [i, j] of [
      [0, 1],
      [1, 0],
    ]) {
      const sq = top[i];
      if (
        powerOfX(top[j], variable) !== 1 ||
        sq.type !== "BinaryOperator" ||
        sq.name !== "Exponent" ||
        evaluate(fold(sq.right), {}) !== 2 ||
        sq.left.type !== "FunctionCall" ||
        sq.left.callee.symbol !== "BesselJ" ||
        sq.left.args.length !== 2
      )
        continue;
      const [order, arg] = sq.left.args;
      const n = evaluate(fold(order), {});
      const scaled = linear(arg, variable);
      if (!Number.isInteger(n) || scaled === undefined || scaled.b !== 0)
        continue;
      const J = (k: number) => functionCall("BesselJ", number(k), arg);
      // J₋ₙ = (−1)ⁿJₙ, so J₋₁J₁ is −J₁².
      const below = n === 0 ? negative(J(1)) : J(n - 1);
      return {
        value: fold(
          multiply(
            divide(power(x, number(2)), number(2)),
            add(power(J(n), number(2)), negative(multiply(below, J(n + 1))))
          )
        ),
        uses: ["BesselJ"],
      };
    }
  }
  // arctan(ax)/x
  if (top.length === 1 && bottom.length === 1 && isCallOf(top[0], ["arctan"])) {
    const [t] = top;
    const inner = t.type === "FunctionCall" && linear(t.args[0], variable);
    if (inner && inner.b === 0 && powerOfX(bottom[0], variable) === 1)
      return {
        value: call("Ti_2", t.type === "FunctionCall" ? t.args[0] : x),
        uses: ["Ti_2"],
      };
  }
  // x²ᵐ cos(kx²), x²ᵐ sin(kx²)
  if (bottom.length === 0 && top.length === 2) {
    for (const [i, j] of [
      [0, 1],
      [1, 0],
    ]) {
      const t = top[i];
      const n = powerOfX(top[j], variable);
      if (
        n === undefined ||
        n < 2 ||
        n % 2 !== 0 ||
        n > MAX_POWER ||
        t.type !== "FunctionCall" ||
        !isCallOf(t, ["sin", "cos"])
      )
        continue;
      const k = pureSquare(t.args[0], variable);
      if (k === undefined || k <= 0) continue;
      return fresnelMoment(t.callee.symbol as "sin" | "cos", k, n, variable);
    }
  }
  return undefined;
}

/** Z for the argument 1 − Z of a logarithm. */
function oneMinus(node: Node): Node {
  return fold(add(number(1), negative(node)));
}

/** a when Z is a constant times e^{ax+b}, else undefined. */
function exponentialRate(Z: Node, variable: string): number | undefined {
  const factors: { node: Node; inNumerator: boolean }[] = [];
  quotientFactors(fold(Z), true, factors);
  let rate: number | undefined;
  for (const f of factors) {
    if (!dependsOn(f.node, variable)) continue;
    const ex = exponent(f.node);
    const l = ex && linear(ex, variable);
    if (!l || rate !== undefined) return undefined;
    rate = f.inNumerator ? l.a : -l.a;
  }
  return rate;
}

/** ∫ x²ᵐ sin(kx²) or cos(kx²), by parts down to Fresnel. */
function fresnelMoment(
  f: "sin" | "cos",
  k: number,
  n: number,
  variable: string
): SpecialAntiderivative | undefined {
  const x = id(variable);
  const phase = multiply(exact(k), power(x, number(2)));
  const g = call(f, phase);
  if (n === 0) return shape([g], [], variable);
  const other = f === "sin" ? "cos" : "sin";
  const below = fresnelMoment(other, k, n - 2, variable);
  if (below === undefined) return undefined;
  // ∫x^{n}cos = x^{n−1}sin/(2k) − (n−1)/(2k)∫x^{n−2}sin;
  // ∫x^{n}sin = −x^{n−1}cos/(2k) + (n−1)/(2k)∫x^{n−2}cos.
  const sign = f === "cos" ? 1 : -1;
  return {
    value: add(
      multiply(
        exact(sign / (2 * k)),
        multiply(power(x, number(n - 1)), call(other, phase))
      ),
      multiply(exact((-sign * (n - 1)) / (2 * k)), below.value)
    ),
    uses: below.uses,
  };
}

/** ∫ E/xⁿ, E = e^{ax+b}, by reduction down to Ei. */
function expOverPower(
  E: Node,
  a: number,
  n: number,
  variable: string
): SpecialAntiderivative | undefined {
  const x = id(variable);
  if (n === 1) return shape([E], [x], variable);
  const below = expOverPower(E, a, n - 1, variable);
  if (below === undefined) return undefined;
  return {
    value: add(
      negative(divide(E, multiply(number(n - 1), power(x, number(n - 1))))),
      multiply(num(a / (n - 1)), below.value)
    ),
    uses: below.uses,
  };
}

/** ∫ sin(ax)/xⁿ or cos(ax)/xⁿ, each by reduction to the other. */
function trigOverPower(
  f: "sin" | "cos",
  a: number,
  n: number,
  variable: string
): SpecialAntiderivative | undefined {
  const x = id(variable);
  const g = call(f, multiply(num(a), x));
  if (n === 1) return shape([g], [x], variable);
  const other = f === "sin" ? "cos" : "sin";
  const below = trigOverPower(other, a, n - 1, variable);
  if (below === undefined) return undefined;
  // d/dx sin(ax) = a cos(ax); d/dx cos(ax) = −a sin(ax).
  const sign = f === "sin" ? 1 : -1;
  return {
    value: add(
      negative(divide(g, multiply(number(n - 1), power(x, number(n - 1))))),
      multiply(num((sign * a) / (n - 1)), below.value)
    ),
    uses: below.uses,
  };
}

/** ∫ xⁿ e^{kx²}, n even, by reduction down to erf or erfi. */
function gaussMoment(
  E: Node,
  k: number,
  n: number,
  variable: string
): SpecialAntiderivative | undefined {
  const x = id(variable);
  if (n === 0) return shape([E], [], variable);
  const below = gaussMoment(E, k, n - 2, variable);
  if (below === undefined) return undefined;
  return {
    value: add(
      divide(multiply(power(x, number(n - 1)), E), exact(2 * k)),
      multiply(exact(-(n - 1) / (2 * k)), below.value)
    ),
    uses: below.uses,
  };
}

/**
 * An antiderivative in special functions, or undefined. `elementary` is the
 * ordinary integrator, for the terms of a sum that need no special function;
 * passed in so this module does not import it.
 */
export function specialAntiderivative(
  node: Node,
  variable: string,
  elementary: (term: Node) => Node | undefined
): SpecialAntiderivative | undefined {
  return (
    termByTerm(node, variable, elementary) ??
    byPartsOnce(node, variable, elementary) ??
    rootOfLogarithm(node, variable, elementary)
  );
}

/** The L of √L or L^{k/2} (k odd) that depends on the variable, or undefined. */
function rootRadicand(node: Node, variable: string): Node | undefined {
  let found: Node | undefined;
  visit(node, (n) => {
    if (found) return;
    let inner: Node | undefined;
    if (
      n.type === "FunctionCall" &&
      n.callee.symbol === "sqrt" &&
      n.args.length === 1
    )
      [inner] = n.args;
    if (n.type === "BinaryOperator" && n.name === "Exponent") {
      const k = constantValue(n.right);
      if (k !== undefined && Number.isInteger(2 * k) && !Number.isInteger(k))
        inner = n.left;
    }
    if (inner && dependsOn(inner, variable)) found = inner;
  });
  return found;
}

/**
 * A root of a linear function of ln x, rationalised: v = √(α ln x + β) gives
 * x = e^{(v² − β)/α} and dx = (2v/α)·x dv, so the root is a plain v and the
 * logarithm a plain v². ∫√(−ln t) dt becomes −2∫v²e^{−v²} dv, the Gaussian
 * moment, which reduces to erf; v = √(−ln t) is put back afterwards. The same
 * substitution answers every half-integer power of a logarithm — the
 * incomplete gamma function at half-integer order is erf plus elementary
 * terms — without a new special function.
 */
function rootOfLogarithm(
  node: Node,
  variable: string,
  elementary: (term: Node) => Node | undefined
): SpecialAntiderivative | undefined {
  const L = rootRadicand(node, variable);
  if (L === undefined) return undefined;
  const lnx = call("ln", id(variable));
  const s = freshName(node, ["s", "s_1"]);
  const inS = replaceSubtree(L, lnx, id(s));
  if (dependsOn(inS, variable)) return undefined;
  const line = linear(inS, s);
  if (line === undefined) return undefined;
  const { a: alpha, b: beta } = line;
  const v = freshName(node, ["v", "v_1"]);
  const V = id(v);
  const logOfV = divide(
    subtract(power(V, number(2)), exact(beta)),
    exact(alpha)
  );
  // e^{−β/α}·e^{v²/α}, the constant split off: the Gaussian shapes want a
  // pure k·v² in the exponent.
  const xOfV =
    beta === 0
      ? call("exp", divide(power(V, number(2)), exact(alpha)))
      : multiply(
          call("exp", exact(-beta / alpha)),
          call("exp", divide(power(V, number(2)), exact(alpha)))
        );
  const rooted = (n: Node): Node => {
    if (
      n.type === "FunctionCall" &&
      n.callee.symbol === "sqrt" &&
      sameTree(n.args[0], L)
    )
      return V;
    if (
      n.type === "BinaryOperator" &&
      n.name === "Exponent" &&
      sameTree(n.left, L)
    ) {
      const k = constantValue(n.right);
      if (k !== undefined && Number.isInteger(2 * k))
        return power(V, exact(2 * k));
    }
    return mapChildNodes(n, rooted);
  };
  let g = replaceSubtree(rooted(node), lnx, logOfV);
  g = replaceIdentifier(g, variable, xOfV);
  const inV = fold(
    multiply(g, multiply(divide(multiply(number(2), V), exact(alpha)), xOfV))
  );
  const found =
    termByTerm(inV, v, elementary) ?? byPartsOnce(inV, v, elementary);
  if (found === undefined) return undefined;
  // Back to x: v² is L itself, so e^{c·v²} reads as a power of x, and the
  // remaining v is the root.
  const back = replaceSubtree(found.value, power(V, number(2)), L);
  const unlogged = (n: Node): Node => {
    const arg = exponent(n);
    if (arg !== undefined) {
      const folded = fold(arg);
      // e^{c ln x} = xᶜ: what e^{−v²} becomes once v² is ln x again.
      const c = linear(replaceSubtree(folded, lnx, id(s)), s);
      if (
        c !== undefined &&
        c.b === 0 &&
        !dependsOn(replaceSubtree(folded, lnx, id(s)), variable)
      )
        return c.a === 1 ? id(variable) : power(id(variable), exact(c.a));
    }
    return mapChildNodes(n, unlogged);
  };
  return {
    value: fold(unlogged(fold(replaceIdentifier(back, v, call("sqrt", L))))),
    uses: found.uses,
  };
}

/** Factors whose derivative is simpler than they are: the u of LIATE. */
const PARTS_U = new Set(["ln", "log", "arctan", "arcsin", "arccos"]);

/**
 * Special functions integrated by parts with u the function itself: its
 * derivative is elementary, so ∫ erf x dx = x erf x + e^{−x²}/√π and the
 * like need nothing special in what is left.
 */
const SPECIAL_U = new Set([
  "erf",
  "erfi",
  "erfc",
  "Si",
  "Ci",
  "Shi",
  "Chi",
  "Ei",
  "li",
  "FresnelS",
  "FresnelC",
  "Li_2",
  "Li_3",
  "Li_4",
  "Ti_2",
]);

/**
 * One integration by parts, with the integral that is left done by the
 * shapes above: ∫e^{−x} ln x dx = −e^{−x} ln x + ∫e^{−x}/x dx, and the last
 * is Ei(−x). Without it the integrand was refused as a quotient it is not,
 * because nothing elementary finishes it (UPGRADE_ROADMAP, the refusal that
 * names the wrong reason).
 *
 * u is a logarithm or inverse trigonometric factor, dv the rest, which must
 * integrate elementarily; ∫v du must then be a special shape (or elementary
 * term by term with at least one special). The caller checks the answer by
 * differentiating it back.
 */
/** How many integrations by parts deep one term may go. */
const MAX_PARTS_DEPTH = 2;

function byPartsOnce(
  node: Node,
  variable: string,
  elementary: (term: Node) => Node | undefined,
  partsDepth = 0
): SpecialAntiderivative | undefined {
  const factors: { node: Node; inNumerator: boolean }[] = [];
  quotientFactors(fold(node), true, factors);
  const at = factors.findIndex(
    (f) =>
      f.inNumerator &&
      f.node.type === "FunctionCall" &&
      (PARTS_U.has(f.node.callee.symbol) ||
        SPECIAL_U.has(f.node.callee.symbol)) &&
      dependsOn(f.node, variable)
  );
  if (at < 0) return undefined;
  const u = factors[at].node;
  const uSpecial =
    u.type === "FunctionCall" && SPECIAL_U.has(u.callee.symbol)
      ? u.callee.symbol
      : undefined;
  let dv: Node = number(1);
  factors.forEach((f, i) => {
    if (i === at) return;
    dv = f.inNumerator ? multiply(dv, f.node) : divide(dv, f.node);
  });
  // ∫ ln x alone is the integrator's; ∫ erf x alone is this rule's.
  if (!dependsOn(dv, variable) && uSpecial === undefined) return undefined;
  const v = elementary(fold(dv));
  if (v === undefined) return undefined;
  const du = differentiate(u, variable);
  const left = fold(multiply(v, du));
  const rest = termByTerm(left, variable, elementary, partsDepth + 1);
  if (rest !== undefined)
    return {
      value: fold(add(multiply(u, v), negative(rest.value))),
      uses: uSpecial ? [...new Set([uSpecial, ...rest.uses])] : rest.uses,
      byParts: true,
    };
  // u special: what is left may well be elementary.
  if (uSpecial === undefined) return undefined;
  const plain = elementary(left);
  if (plain === undefined) return undefined;
  return {
    value: fold(add(multiply(u, v), negative(plain))),
    uses: [uSpecial],
    byParts: true,
  };
}

/**
 * Each term by a special shape, by parts with a special factor, or
 * elementarily; special when at least one term was. A term by parts is how
 * a second integration of erf goes: ∫(x erf x + e^{−x²}/√π) dx needs
 * x erf x by parts beside a Gaussian.
 */
function termByTerm(
  node: Node,
  variable: string,
  elementary: (term: Node) => Node | undefined,
  partsDepth = 0
): SpecialAntiderivative | undefined {
  const terms = topLevelTerms(fold(node));
  let total: Node = number(0);
  const uses = new Set<string>();
  let special = false;
  for (const { term, negated } of terms) {
    const found =
      oneTerm(term, variable) ??
      ((terms.length > 1 || partsDepth > 0) && partsDepth < MAX_PARTS_DEPTH
        ? byPartsOnce(term, variable, elementary, partsDepth)
        : undefined);
    let value: Node;
    if (found !== undefined) {
      special = true;
      found.uses.forEach((u) => uses.add(u));
      ({ value } = found);
    } else {
      const plain = elementary(term);
      if (plain === undefined) return undefined;
      value = plain;
    }
    total = add(total, negated ? negative(value) : value);
  }
  return special ? { value: fold(total), uses: [...uses] } : undefined;
}
