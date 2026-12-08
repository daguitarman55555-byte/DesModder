/**
 * Integrals as members of general families, reached by differentiating a
 * generating integral in its parameter.
 *
 * A handful of integrals with free parameters are known in closed form:
 *
 *     ∫e^{αx} dx           = e^{αx}/α
 *     ∫e^{αx} cos θ dx     = e^{αx}(α cos θ + b sin θ)/(α² + b²),   θ = bx + c
 *     ∫e^{αx} sin θ dx     = e^{αx}(α sin θ − b cos θ)/(α² + b²)
 *     ∫x^σ dx              = x^{σ+1}/(σ + 1)
 *
 * and differentiating under the integral sign in the parameter reaches the
 * rest of each family: ∂/∂α brings down a factor x, ∂/∂σ a factor ln x. So
 *
 *     ∫xⁿ e^{ax} sin(bx + c) dx = ∂ⁿ/∂αⁿ [the sine one] at α = a,
 *     ∫x^s lnᵐx dx              = ∂ᵐ/∂σᵐ [x^{σ+1}/(σ + 1)] at σ = s,
 *
 * for every n and m, and for a, b, c, s numbers or letters alike. A whole
 * family is one formula, the way a table of integrals states it: x²e^{ax}
 * comes out for every a at once, and with a = 3 it is the same formula with
 * 3 put in. No integration by parts is repeated n times, and no constant is
 * fitted: each is what the derivative makes it.
 *
 * Where a formula divides by a parameter expression, α² + b² or σ + 1, the
 * answer holds where that is not zero, and says so; at s = −1 the power
 * family is replaced by its limit, ∫lnᵐx/x dx = lnᵐ⁺¹x/(m + 1).
 */
import {
  add,
  call,
  constantValue,
  dependsOn,
  differentiate,
  divide,
  expand,
  fold,
  id,
  multiply,
  negative,
  number,
  power,
  replaceIdentifier,
  subtract,
  topLevelTerms,
  type Node,
} from "../symbolic";

export interface FamilyIntegral {
  value: Node;
  /** Which family, said the way a table says it. */
  family: string;
  /** What the parameters must avoid, as text: "a² + b² ≠ 0". */
  assumes?: string;
}

/** u = p·x + q with p, q free of x, or undefined. */
function linear(u: Node, x: string): { p: Node; q: Node } | undefined {
  let p: Node;
  try {
    p = fold(differentiate(u, x));
  } catch {
    return undefined;
  }
  if (dependsOn(p, x)) return undefined;
  const q = fold(replaceIdentifier(u, x, number(0)));
  return { p, q };
}

const isZero = (n: Node) => constantValue(n) === 0;

/** The factors of a product, each with the power it appears to. */
function factorsOf(
  node: Node,
  out: { base: Node; k: Node }[] = [],
  k: Node = number(1)
): { base: Node; k: Node }[] {
  if (node.type === "Negative") {
    out.push({ base: number(-1), k: number(1) });
    factorsOf(node.arg, out, k);
  } else if (node.type === "BinaryOperator" && node.name === "Multiply") {
    factorsOf(node.left, out, k);
    factorsOf(node.right, out, k);
  } else if (node.type === "BinaryOperator" && node.name === "Divide") {
    factorsOf(node.left, out, k);
    factorsOf(node.right, out, fold(negative(k)));
  } else if (
    node.type === "BinaryOperator" &&
    node.name === "Exponent" &&
    !(node.left.type === "Identifier" && node.left.symbol === "e")
  ) {
    factorsOf(node.left, out, fold(multiply(k, node.right)));
  } else out.push({ base: node, k });
  return out;
}

interface Shape {
  coefficient: Node;
  /** The power of x: a number or a letter. */
  xPower: Node;
  /** e^{rate·x}, the rate free of x. */
  rate?: Node;
  /** One cos or sin of bx + c. */
  wave?: { kind: "sin" | "cos"; arg: Node; b: Node };
  /** The power of ln x. */
  logs: number;
}

/** The term as c·x^s·e^{ax}·(sin|cos)(bx + c)·lnᵐx, or undefined. */
function shapeOf(term: Node, x: string): Shape | undefined {
  const shape: Shape = { coefficient: number(1), xPower: number(0), logs: 0 };
  let rate: Node = number(0);
  for (const { base, k } of factorsOf(term)) {
    if (!dependsOn(base, x)) {
      if (!dependsOn(k, x)) {
        shape.coefficient = multiply(shape.coefficient, power(base, k));
        continue;
      }
      // b^{px + q} = e^{(px + q) ln b}: an exponential of rate p ln b.
      const l = linear(k, x);
      if (!l) return undefined;
      const lnb = call("ln", base);
      rate = fold(add(rate, multiply(l.p, lnb)));
      shape.coefficient = multiply(shape.coefficient, power(base, l.q));
      continue;
    }
    if (dependsOn(k, x)) return undefined;
    if (base.type === "Identifier" && base.symbol === x) {
      shape.xPower = fold(add(shape.xPower, k));
      continue;
    }
    if (
      base.type === "BinaryOperator" &&
      base.name === "Exponent" &&
      base.left.type === "Identifier" &&
      base.left.symbol === "e"
    ) {
      const l = linear(fold(multiply(k, base.right)), x);
      if (!l) return undefined;
      rate = fold(add(rate, l.p));
      shape.coefficient = multiply(shape.coefficient, power(id("e"), l.q));
      continue;
    }
    if (base.type !== "FunctionCall" || base.args.length !== 1)
      return undefined;
    const name = base.callee.symbol;
    const [u] = base.args;
    const n = constantValue(k);
    if ((name === "sin" || name === "cos") && n === 1 && !shape.wave) {
      const l = linear(u, x);
      if (!l || isZero(l.p)) return undefined;
      shape.wave = { kind: name, arg: u, b: l.p };
      continue;
    }
    if (
      name === "ln" &&
      u.type === "Identifier" &&
      u.symbol === x &&
      n !== undefined &&
      Number.isInteger(n) &&
      n > 0
    ) {
      shape.logs += n;
      continue;
    }
    return undefined;
  }
  if (!isZero(rate)) shape.rate = rate;
  return shape;
}

const binomial = (n: number, k: number) => {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
};
const factorialRatio = (n: number, k: number) => {
  // n!/(n − k)!
  let r = 1;
  for (let i = 0; i < k; i++) r *= n - i;
  return r;
};

/**
 * (a − ib)ᵏ = R − iI, as two polynomials in a and b. The binomial theorem;
 * with numbers for a and b they fold to numbers.
 */
function conjugatePower(a: Node, b: Node, k: number): { R: Node; I: Node } {
  let R: Node = number(0);
  let I: Node = number(0);
  for (let j = 0; j <= k; j++) {
    const c = binomial(k, j) * (j % 4 === 0 || j % 4 === 1 ? 1 : -1);
    const term = multiply(
      number(c),
      multiply(power(a, number(k - j)), power(b, number(j)))
    );
    // (−ib)ʲ = (−i)ʲbʲ: real for even j, −i times real for odd j.
    if (j % 2 === 0) R = add(R, term);
    else I = add(I, term);
  }
  return { R: fold(R), I: fold(I) };
}

/** A sum of terms, folded, zero for none. */
const sum = (terms: Node[]) =>
  terms.length ? fold(terms.reduce((s, t) => add(s, t))) : number(0);

/**
 * One term's integral, by its family. The n-th parameter derivative is
 * written out by Leibniz's rule rather than taken n times, which gives the
 * table's form:
 *
 *     ∂ⁿ/∂zⁿ (e^{zx}/z) = e^{zx} Σₖ (−1)ᵏ n!/(n−k)! x^{n−k} / z^{k+1},
 *
 * with z = a + ib, 1/z^{k+1} = (a − ib)^{k+1}/(a² + b²)^{k+1}, and the cosine
 * and sine members its real and imaginary parts; and in the same way
 *
 *     ∂ᵐ/∂sᵐ (x^{s+1}/(s+1)) = x^{s+1} Σₖ (−1)ᵏ m!/(m−k)! ln^{m−k}x / (s+1)^{k+1}.
 */
function termIntegral(shape: Shape, x: string): FamilyIntegral | undefined {
  const X = id(x);
  const n = constantValue(shape.xPower);
  if (shape.rate !== undefined || shape.wave !== undefined) {
    if (shape.logs || n === undefined || !Number.isInteger(n) || n < 0)
      return undefined;
    const a = shape.rate ?? number(0);
    const terms: Node[] = [];
    let family: string;
    let assumes: string | undefined;
    if (!shape.wave) {
      for (let k = 0; k <= n; k++)
        terms.push(
          divide(
            multiply(
              number((k % 2 ? -1 : 1) * factorialRatio(n, k)),
              power(X, number(n - k))
            ),
            power(a, number(k + 1))
          )
        );
      family = "∫xⁿe^{ax}dx = ∂ⁿ/∂aⁿ (e^{ax}/a)";
      if (constantValue(a) === undefined) assumes = "a ≠ 0";
    } else {
      const { kind, arg, b } = shape.wave;
      const cos = call("cos", arg);
      const sin = call("sin", arg);
      const norm = fold(add(power(a, number(2)), power(b, number(2))));
      for (let k = 0; k <= n; k++) {
        const { R, I } = conjugatePower(a, b, k + 1);
        const wave =
          kind === "cos"
            ? add(multiply(R, cos), multiply(I, sin))
            : subtract(multiply(R, sin), multiply(I, cos));
        terms.push(
          divide(
            multiply(
              multiply(
                number((k % 2 ? -1 : 1) * factorialRatio(n, k)),
                power(X, number(n - k))
              ),
              wave
            ),
            power(norm, number(k + 1))
          )
        );
      }
      family = `∫xⁿe^{ax}${kind}(bx + c)dx = ∂ⁿ/∂aⁿ of ∫e^{ax}${kind}(bx + c)dx`;
      if (constantValue(norm) === undefined) assumes = "a² + b² ≠ 0";
    }
    const exponential = shape.rate
      ? power(id("e"), fold(multiply(shape.rate, X)))
      : number(1);
    return {
      value: fold(
        multiply(shape.coefficient, multiply(exponential, sum(terms)))
      ),
      family,
      assumes,
    };
  }
  // The power–logarithm family.
  const m = shape.logs;
  const lnx = call("ln", X);
  if (n === -1)
    return {
      value: fold(
        multiply(
          shape.coefficient,
          // ∫dx/x = ln|x|, on both sides of 0; with a power of ln x in the
          // integrand, x > 0 already.
          m === 0
            ? call("ln", call("abs", X))
            : divide(power(lnx, number(m + 1)), number(m + 1))
        )
      ),
      family: "∫lnᵐx/x dx = lnᵐ⁺¹x/(m + 1)",
    };
  const s1 = fold(add(shape.xPower, number(1)));
  const terms: Node[] = [];
  for (let k = 0; k <= m; k++)
    terms.push(
      divide(
        multiply(
          number((k % 2 ? -1 : 1) * factorialRatio(m, k)),
          power(lnx, number(m - k))
        ),
        power(s1, number(k + 1))
      )
    );
  return {
    value: fold(
      multiply(shape.coefficient, multiply(power(X, s1), sum(terms)))
    ),
    family: "∫x^s lnᵐx dx = ∂ᵐ/∂sᵐ (x^{s+1}/(s + 1))",
    assumes: n === undefined ? "s ≠ −1" : undefined,
  };
}

/**
 * ∫f dx term by term, each term a member of one of the families, or
 * undefined when a term is not.
 */
export function integrateByFamily(
  f: Node,
  x: string
): FamilyIntegral | undefined {
  const opened = fold(expand(f).node);
  let total: Node | undefined;
  const families = new Set<string>();
  const assumptions = new Set<string>();
  for (const { term, negated } of topLevelTerms(opened)) {
    const shape = shapeOf(term, x);
    if (!shape) return undefined;
    const r = termIntegral(shape, x);
    if (!r) return undefined;
    families.add(r.family);
    if (r.assumes) assumptions.add(r.assumes);
    const v = negated ? negative(r.value) : r.value;
    total = total ? add(total, v) : v;
  }
  if (!total) return undefined;
  return {
    value: fold(total),
    family: [...families].join("; "),
    assumes: assumptions.size ? [...assumptions].join(", ") : undefined,
  };
}
