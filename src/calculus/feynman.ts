/**
 * Feynman's technique: differentiating under the integral sign.
 *
 * I(p) = ∫_a^b f(x, p) dx with no antiderivative in x can still have a
 * closed form. Its derivative is I′(p) = ∫_a^b ∂f/∂p dx (Leibniz's rule,
 * fixed bounds), and ∂f/∂p often does integrate: for (x^p − 1)/ln x it is
 * x^p, so I′(p) = 1/(p + 1). Integrating back in p from a p₀ where the
 * integral is known, here p₀ = 0 where the integrand vanishes, gives
 * I(p) = ln(p + 1). Rafael asked for the technique to be usable in rows
 * (2026-12-07).
 *
 * Leibniz's rule needs ∂f/∂p continuous on the region, which is not checked
 * symbolically. Instead the answer is compared with a numerical integration
 * at several values of p before it is returned, as every other answer of
 * the integrator is checked, and refused if they disagree.
 */
import {
  differentiate,
  evaluate,
  fold,
  identifiersIn,
  mapChildNodes,
  number,
  replaceIdentifier,
  subtract,
  visit,
  type Node,
} from "../symbolic";
import { quadrature } from "./definite";

/** An antiderivative in `v`, or undefined: the caller's integrator. */
export type Integrator = (f: Node, v: string) => Node | undefined;

export interface FeynmanResult {
  /** The parameter differentiated in. */
  parameter: string;
  /** I′(p) = ∫ ∂f/∂p dx, worked out. */
  derivative: Node;
  /** Where I is known, to integrate back from. */
  from: number;
  /** I(p). */
  value: Node;
}

/** Where to start from: values of p that often make the integrand vanish. */
const STARTS = [0, 1, -1, 2, 0.5];

/** Letters that are neither called as functions nor π or e. */
export function parametersOf(f: Node, v: string): string[] {
  const callees = new Set<string>();
  visit(f, (n) => {
    if (n.type === "FunctionCall") callees.add(n.callee.symbol);
  });
  return identifiersIn(f).filter(
    (n) => n !== v && n !== "e" && n !== "pi" && !callees.has(n)
  );
}

/**
 * `F` at a bound. 0 to any power is 0 there: the numerical check after
 * decides whether that power was positive for the values of p that matter.
 */
function at(F: Node, v: string, bound: Node): Node {
  const zeroPowers = (n: Node): Node => {
    const inner = mapChildNodes(n, zeroPowers);
    if (
      inner.type === "BinaryOperator" &&
      inner.name === "Exponent" &&
      inner.left.type === "Constant" &&
      inner.left.value === 0
    )
      return number(0);
    return inner;
  };
  return fold(zeroPowers(fold(replaceIdentifier(F, v, bound))));
}

/** ∂ⁿf/∂pⁿ, folded. */
export function partial(f: Node, p: string, order = 1): Node {
  let g = f;
  for (let k = 0; k < order; k++) g = fold(differentiate(g, p));
  return g;
}

/**
 * ∫_a^b ∂ⁿf/∂pⁿ dx: the integral differentiated n times under the sign, or
 * undefined when the derivative has no antiderivative in x. Not checked
 * here: `byFeynman` checks what it builds from it, and a row showing it
 * checks it with `agreesUnderTheSign`.
 */
export function underTheSign(
  f: Node,
  v: string,
  lower: Node,
  upper: Node,
  p: string,
  integrate: Integrator,
  order = 1
): Node | undefined {
  const G = integrate(partial(f, p, order), v);
  if (G === undefined) return undefined;
  return fold(subtract(at(G, v, upper), at(G, v, lower)));
}

/** Values of p to check at, and the other letters' fixed values. */
function samples(from: number) {
  return [0.37, 0.91, 1.73, 2.6].map((d) => from + d);
}

function bindings(f: Node, v: string, p: string) {
  return Object.fromEntries(
    parametersOf(f, v)
      .filter((n) => n !== p)
      .map((n, i) => [n, 1.3 + 0.4 * i])
  );
}

/**
 * Whether `value`, as a function of p, is ∫_a^b f dx at the sample values
 * of p, by numerical integration. Needs three samples where both exist.
 */
export function agreesUnderTheSign(
  value: Node,
  f: Node,
  v: string,
  a: number,
  b: number,
  p: string,
  from: number
): boolean {
  const fixed = bindings(f, v, p);
  let checked = 0;
  for (const s of samples(from)) {
    const exact = evaluate(value, { ...fixed, [p]: s });
    const numeric = quadrature(
      (x) => evaluate(f, { ...fixed, [p]: s, [v]: x }),
      a,
      b
    );
    if (!Number.isFinite(exact) || numeric === undefined) continue;
    if (Math.abs(exact - numeric) > 1e-6 * Math.max(1, Math.abs(numeric)))
      return false;
    checked++;
  }
  return checked >= 3;
}

/**
 * I(p) = ∫_a^b f dx by Feynman's technique, for each parameter in turn, or
 * undefined. The bounds are numbers; a parameter in a bound is not handled.
 */
export function byFeynman(
  f: Node,
  v: string,
  lower: Node,
  upper: Node,
  integrate: Integrator
): FeynmanResult | undefined {
  const a = evaluate(lower, {});
  const b = evaluate(upper, {});
  if (!Number.isFinite(a) || !Number.isFinite(b)) return undefined;
  for (const p of parametersOf(f, v)) {
    const fixed = bindings(f, v, p);
    const G = underTheSign(f, v, lower, upper, p, integrate);
    if (G === undefined) continue;
    const H = integrate(G, p);
    if (H === undefined) continue;
    for (const from of STARTS) {
      // I(p₀): 0 where the integrand vanishes; else worked out at p₀.
      const atStart = fold(replaceIdentifier(f, p, number(from)));
      const xs = [0.13, 0.29, 0.47, 0.61, 0.83].map((t) => a + t * (b - a));
      const vanishes = xs.every(
        (x) => Math.abs(evaluate(atStart, { ...fixed, [v]: x })) < 1e-12
      );
      let known: Node | undefined;
      if (vanishes) known = number(0);
      else {
        const F = integrate(atStart, v);
        if (F !== undefined)
          known = fold(subtract(at(F, v, upper), at(F, v, lower)));
      }
      if (known === undefined) continue;
      const start = fold(replaceIdentifier(H, p, number(from)));
      if (!Number.isFinite(evaluate(start, fixed))) continue;
      const value = fold(subtract(H, subtract(start, known)));
      if (agreesUnderTheSign(value, f, v, a, b, p, from))
        return { parameter: p, derivative: G, from, value };
    }
  }
  return undefined;
}
