/**
 * The derivatives of the subscripted families (subscriptFamilies.ts) in their
 * last argument, the order and any parameters held fixed: each family's own
 * recurrence, as a textbook derives it, so an order that is a letter works as
 * well as a number.
 *
 *   J, Y:  Cₙ′ = (Cₙ₋₁ − Cₙ₊₁)/2        I: Iₙ′ = (Iₙ₋₁ + Iₙ₊₁)/2
 *   K:     Kₙ′ = −(Kₙ₋₁ + Kₙ₊₁)/2
 *   j, y, i:  fₙ′ = fₙ₋₁ − (n+1)fₙ/x     k: kₙ′ = −kₙ₋₁ − (n+1)kₙ/x
 *   Pₙ′ = n(xPₙ − Pₙ₋₁)/(x² − 1)        Qₙ the same
 *   Tₙ′ = nUₙ₋₁    Uₙ′ = ((n+1)Tₙ₊₁ − xUₙ)/(x² − 1)    Heₙ′ = nHeₙ₋₁
 *   Dₙ′ = xDₙ/2 − Dₙ₊₁
 *   Liₛ′ = Liₛ₋₁/x    ψ⁽ⁿ⁾′ = ψ⁽ⁿ⁺¹⁾    ∂ₐζ(s, a) = −sζ(s+1, a)
 *   Wₖ′ = Wₖ/(x(1 + Wₖ))
 *   Hₙ′ = 2nHₙ₋₁   (L_n^α)′ = −L_{n−1}^{α+1}   (C_n^(α))′ = 2αC_{n−1}^(α+1)
 *   Bₙ(x)′ = nBₙ₋₁(x)   Eₙ(x)′ = −Eₙ₋₁(x)   𝐇_ν′ = ν𝐇_ν/x − 𝐇_{ν+1} + (x/2)^ν/(√πΓ(ν+3/2))
 *
 * Used by both differentiators (calculus/differentiate.ts with its steps and
 * symbolic/differentiate.ts). The chain rule is theirs.
 */
import {
  add,
  call,
  power,
  divide,
  functionCall,
  id,
  multiply,
  negative,
  number,
  subtract,
  type Node,
} from "./tree";

const of = (name: string, ...args: Node[]) => functionCall(id(name), ...args);
const one = number(1);
const two = number(2);

/** The derivative's name and formula, for a step's words. */
export interface FamilyDerivative {
  title: string;
  says: string;
  /** f′ at the last argument u. */
  derivative: (u: Node) => Node;
}

/**
 * d/du f(…, u) for a family call, or undefined when f is not one or its
 * order or parameters depend on the variable (`dependsOnVariable`).
 */
export function familyDerivative(
  name: string,
  args: readonly Node[],
  dependsOnVariable: (n: Node) => boolean
): FamilyDerivative | undefined {
  if (args.length < 2) return undefined;
  const fixed = args.slice(0, -1);
  if (fixed.some(dependsOnVariable)) return undefined;
  const [n] = fixed;
  const minus = (k: Node) => subtract(k, one);
  const plus = (k: Node) => add(k, one);
  const same = (k: Node, u: Node) => of(name, k, u);
  switch (name) {
    case "BesselJ":
    case "BesselY":
      return {
        title: "Derivative of a Bessel function",
        says: `${name === "BesselJ" ? "J" : "Y"}_n differentiates to (C_{n−1} − C_{n+1})/2`,
        derivative: (u) =>
          divide(subtract(same(minus(n), u), same(plus(n), u)), two),
      };
    case "BesselI":
      return {
        title: "Derivative of a modified Bessel function",
        says: "I_n differentiates to (I_{n−1} + I_{n+1})/2",
        derivative: (u) =>
          divide(add(same(minus(n), u), same(plus(n), u)), two),
      };
    case "BesselK":
      return {
        title: "Derivative of a modified Bessel function",
        says: "K_n differentiates to −(K_{n−1} + K_{n+1})/2",
        derivative: (u) =>
          negative(divide(add(same(minus(n), u), same(plus(n), u)), two)),
      };
    case "SphJ":
    case "SphY":
    case "SphI":
      return {
        title: "Derivative of a spherical Bessel function",
        says: "f_n differentiates to f_{n−1} − (n+1)f_n/x",
        derivative: (u) =>
          subtract(same(minus(n), u), divide(multiply(plus(n), same(n, u)), u)),
      };
    case "SphK":
      return {
        title: "Derivative of a spherical Bessel function",
        says: "k_n differentiates to −k_{n−1} − (n+1)k_n/x",
        derivative: (u) =>
          subtract(
            negative(same(minus(n), u)),
            divide(multiply(plus(n), same(n, u)), u)
          ),
      };
    case "LegendreP":
    case "LegendreQ":
      return {
        title: "Derivative of a Legendre function",
        says: "P_n differentiates to n(xP_n − P_{n−1})/(x² − 1)",
        derivative: (u) =>
          divide(
            multiply(n, subtract(multiply(u, same(n, u)), same(minus(n), u))),
            subtract(multiply(u, u), one)
          ),
      };
    case "ChebyshevT":
      return {
        title: "Derivative of a Chebyshev polynomial",
        says: "T_n differentiates to nU_{n−1}",
        derivative: (u) => multiply(n, of("ChebyshevU", minus(n), u)),
      };
    case "ChebyshevU":
      return {
        title: "Derivative of a Chebyshev polynomial",
        says: "U_n differentiates to ((n+1)T_{n+1} − xU_n)/(x² − 1)",
        derivative: (u) =>
          divide(
            subtract(
              multiply(plus(n), of("ChebyshevT", plus(n), u)),
              multiply(u, same(n, u))
            ),
            subtract(multiply(u, u), one)
          ),
      };
    case "HermiteHe":
      return {
        title: "Derivative of a Hermite polynomial",
        says: "He_n differentiates to nHe_{n−1}",
        derivative: (u) => multiply(n, same(minus(n), u)),
      };
    case "ParabolicD":
      return {
        title: "Derivative of a parabolic cylinder function",
        says: "D_n differentiates to xD_n/2 − D_{n+1}",
        derivative: (u) =>
          subtract(divide(multiply(u, same(n, u)), two), same(plus(n), u)),
      };
    case "PolyLog":
      return {
        title: "Derivative of a polylogarithm",
        says: "Li_s differentiates to Li_{s−1}/x",
        derivative: (u) => divide(same(minus(n), u), u),
      };
    case "Polygamma":
      return {
        title: "Derivative of a polygamma function",
        says: "ψ^{(n)} differentiates to ψ^{(n+1)}",
        derivative: (u) => same(plus(n), u),
      };
    case "HurwitzZeta":
      return {
        title: "Derivative of the Hurwitz zeta function",
        says: "ζ(s, a) differentiates in a to −sζ(s+1, a)",
        derivative: (u) => negative(multiply(n, same(plus(n), u))),
      };
    case "LambertW":
      return {
        title: "Derivative of the Lambert W function",
        says: "W_k differentiates to W_k/(x(1 + W_k))",
        derivative: (u) =>
          divide(same(n, u), multiply(u, add(one, same(n, u)))),
      };
    case "HermiteH":
      return {
        title: "Derivative of a Hermite polynomial",
        says: "H_n differentiates to 2nH_{n−1}",
        derivative: (u) => multiply(multiply(two, n), same(minus(n), u)),
      };
    case "LaguerreL": {
      const [, a] = fixed;
      return {
        title: "Derivative of a Laguerre polynomial",
        says: "L_n^α differentiates to −L_{n−1}^{α+1}",
        derivative: (u) => negative(of(name, minus(n), plus(a), u)),
      };
    }
    case "GegenbauerC": {
      const [, a] = fixed;
      return {
        title: "Derivative of a Gegenbauer polynomial",
        says: "C_n^(α) differentiates to 2αC_{n−1}^(α+1)",
        derivative: (u) =>
          multiply(multiply(two, a), of(name, minus(n), plus(a), u)),
      };
    }
    case "BernoulliB":
      return {
        title: "Derivative of a Bernoulli polynomial",
        says: "B_n(x) differentiates to nB_{n−1}(x)",
        derivative: (u) => multiply(n, same(minus(n), u)),
      };
    case "ExpIntE":
      return {
        title: "Derivative of the exponential integral",
        says: "E_n(x) differentiates to −E_{n−1}(x)",
        derivative: (u) => negative(same(minus(n), u)),
      };
    // DLMF 11.4.27: (x^{−ν}𝐇_ν)′ = 2^{−ν}/(√π Γ(ν+3/2)) − x^{−ν}𝐇_{ν+1},
    // stepping up so ν stays where the function is defined.
    case "StruveH":
    case "StruveL": {
      const sign = name === "StruveH" ? subtract : add;
      // At a whole order m, Γ(m+3/2) = (2m+1)!!√π/2^{m+1}: the constant is
      // written out, 2^{m+1}/((2m+1)!! π), so the answer has no Γ left in it.
      const m = n.type === "Constant" ? n.value : NaN;
      const whole = Number.isInteger(m) && m >= 0 && m <= 20;
      let doubleFactorial = 1;
      for (let k = 3; k <= 2 * m + 1; k += 2) doubleFactorial *= k;
      const lead = (u: Node) =>
        whole
          ? divide(
              multiply(number(2 ** (m + 1)), power(divide(u, two), n)),
              multiply(number(doubleFactorial), id("pi"))
            )
          : divide(
              power(divide(u, two), n),
              multiply(
                call("sqrt", id("pi")),
                call("Gamma", add(n, divide(number(3), two)))
              )
            );
      return {
        title: "Derivative of a Struve function",
        says: "𝐇_ν differentiates to (ν/x)𝐇_ν − 𝐇_{ν+1} + (x/2)^ν/(√π Γ(ν+3/2)); 𝐋_ν with +𝐋_{ν+1}",
        derivative: (u) =>
          add(
            sign(divide(multiply(n, same(n, u)), u), same(plus(n), u)),
            lead(u)
          ),
      };
    }
    default:
      return undefined;
  }
}
