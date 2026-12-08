/**
 * Substitution by an inner function, with what is left recognised.
 *
 * substitute.ts finds u when dividing by du leaves u written out literally:
 * x·e^{x²}/(2x) is e^{u}. The hard integrals are disguised so that it does
 * not. In
 *
 *     ∫ sech x · arctan(sinh x)² · cos(arcsin(tanh x)²) dx
 *
 * u = arctan(sinh x) and du = sech x dx, but arcsin(tanh x) is u only by an
 * identity (both are the Gudermannian), and nothing literal shows it. In
 * ∫ W(x) ln(x/W)² e^{−ln(x/W)²}/(x(1+W)) dx, ln(x/W(x)) is W(x) itself,
 * since x = We^{W}. In the Lambert, logarithmic and exponential disguises
 * of the benchmark the same thing happens: a piece of the integrand is a
 * simple function of u that is not written as one.
 *
 * So each piece left after dividing by du is tested numerically against
 * the simple functions of u (u, u², u³, 1/u, √u, ln u, e^{±u}, e^{±2u}) as
 * a·φ(u) + b, and replaced when the fit is exact at every sample point with
 * a and b recognisable constants (whole fractions, or fractions of π). What
 * fits nowhere, taken all together, must be a constant: that is du
 * cancelling, however it was written. The integrand in u is then compared
 * with f/u′ at the sample points once more, as a whole.
 *
 * A wrong identification cannot reach the answer: the integral in u is
 * done by the ordinary rules, the substitution is undone, and the caller
 * differentiates the result back against the integrand as written.
 */
import {
  add,
  call,
  dependsOn,
  differentiate,
  divide,
  evaluate,
  fold,
  freshName,
  id,
  mapChildNodes,
  multiply,
  negative,
  nodeCount,
  number,
  power,
  quotientFactors,
  sameTree,
  SymbolicError,
  type Node,
} from "../symbolic";
import { cancelTrigQuotient } from "./trigCancel";
import { candidates } from "./substitute";

export interface InnerSubstitution {
  /** The inner function, in x. */
  u: Node;
  /** The name it has in the new integrand. */
  name: string;
  /** f/u′, written in that name alone. */
  integrand: Node;
}

/** Where the identities are tested: both signs, away from 0 and 1. */
const XS = [
  0.37, 0.61, 0.83, 1.13, 1.47, 1.91, 2.39, 0.23, 0.53, 1.71, 2.83, -0.41,
  -0.77, -1.3,
];
/** Fewer agreeing points than this and nothing is recognised. */
const MIN_POINTS = 5;

/** The simple functions of u a disguised piece is tried as. */
const SHAPES: { phi: (w: Node) => Node; f: (w: number) => number }[] = [
  { phi: (w) => w, f: (w) => w },
  { phi: (w) => power(w, number(2)), f: (w) => w * w },
  { phi: (w) => power(w, number(3)), f: (w) => w * w * w },
  { phi: (w) => divide(number(1), w), f: (w) => 1 / w },
  { phi: (w) => call("sqrt", w), f: Math.sqrt },
  { phi: (w) => call("ln", w), f: Math.log },
  { phi: (w) => power(id("e"), w), f: Math.exp },
  { phi: (w) => power(id("e"), negative(w)), f: (w) => Math.exp(-w) },
  {
    phi: (w) => power(id("e"), multiply(number(2), w)),
    f: (w) => Math.exp(2 * w),
  },
  {
    phi: (w) => power(id("e"), negative(multiply(number(2), w))),
    f: (w) => Math.exp(-2 * w),
  },
  // √(1 + x²) is cosh u for u = arsinh x, √(1 − x²) is sech u for
  // u = artanh x, and so on for the circular substitutions.
  { phi: (w) => call("cosh", w), f: Math.cosh },
  { phi: (w) => call("sinh", w), f: Math.sinh },
  { phi: (w) => call("tanh", w), f: Math.tanh },
  { phi: (w) => call("sech", w), f: (w) => 1 / Math.cosh(w) },
  { phi: (w) => call("cos", w), f: Math.cos },
  { phi: (w) => call("sin", w), f: Math.sin },
  { phi: (w) => call("tan", w), f: Math.tan },
  { phi: (w) => call("sec", w), f: (w) => 1 / Math.cos(w) },
];

/** A whole fraction with a small denominator, or one times π, as a node. */
function recognised(v: number): Node | undefined {
  if (!Number.isFinite(v)) return undefined;
  for (const [unit, node] of [
    [1, undefined],
    [Math.PI, id("pi")],
  ] as const) {
    const r = v / unit;
    for (let q = 1; q <= 12; q++) {
      const p = Math.round(r * q);
      if (Math.abs(r * q - p) < 1e-9 * Math.max(1, Math.abs(r * q))) {
        if (p === 0) return number(0);
        const frac: Node = q === 1 ? number(p) : divide(number(p), number(q));
        return node === undefined ? frac : multiply(frac, node);
      }
    }
  }
  return undefined;
}

interface Samples {
  x: string;
  xs: number[];
  us: number[];
}

/** S as a·φ(u) + b with recognisable a and b, in the name w; or undefined. */
function identify(S: Node, s: Samples, w: Node): Node | undefined {
  const values: number[] = [];
  const us: number[] = [];
  s.xs.forEach((x, i) => {
    const v = evaluate(S, { [s.x]: x });
    if (Number.isFinite(v)) {
      values.push(v);
      us.push(s.us[i]);
    }
  });
  if (values.length < MIN_POINTS) return undefined;
  const near = (a: number, b: number) =>
    Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  // A constant.
  if (values.every((v) => near(v, values[0]))) return recognised(values[0]);
  for (const shape of SHAPES) {
    const ps = us.map(shape.f);
    if (!ps.every(Number.isFinite)) continue;
    // a and b from the two points farthest apart in φ, then checked at all.
    let i = 0;
    let j = 0;
    ps.forEach((p, k) => {
      if (p < ps[i]) i = k;
      if (p > ps[j]) j = k;
    });
    if (ps[j] - ps[i] < 1e-6) continue;
    const a = (values[j] - values[i]) / (ps[j] - ps[i]);
    const b = values[i] - a * ps[i];
    if (!ps.every((p, k) => near(a * p + b, values[k]))) continue;
    const A = recognised(a);
    const B = recognised(b);
    if (A === undefined || B === undefined) continue;
    return fold(add(multiply(A, shape.phi(w)), B));
  }
  return undefined;
}

/** `node` with every piece in x replaced by its function of u, or undefined. */
function rewrite(node: Node, u: Node, s: Samples, w: Node): Node | undefined {
  if (!dependsOn(node, s.x)) return node;
  if (sameTree(node, u)) return w;
  const found = identify(node, s, w);
  if (found !== undefined) return found;
  let failed = false;
  const out = mapChildNodes(node, (child) => {
    const r = rewrite(child, u, s, w);
    if (r === undefined) failed = true;
    return r ?? child;
  });
  return failed || dependsOn(out, s.x) ? undefined : out;
}

/** One candidate u tried; the integrand in its name, or undefined. */
function tryInner(
  node: Node,
  x: string,
  u: Node,
  name: string
): InnerSubstitution | undefined {
  let du: Node;
  try {
    du = fold(differentiate(u, x));
  } catch (error) {
    if (error instanceof SymbolicError) return undefined;
    throw error;
  }
  if (!dependsOn(du, x) && evaluate(du, {}) === 0) return undefined;
  const xs: number[] = [];
  const us: number[] = [];
  for (const v of XS) {
    const uv = evaluate(u, { [x]: v });
    if (Number.isFinite(uv)) {
      xs.push(v);
      us.push(uv);
    }
  }
  if (xs.length < MIN_POINTS) return undefined;
  const s: Samples = { x, xs, us };
  const w = id(name);
  const quotient = fold(divide(node, du));
  const factors: { node: Node; inNumerator: boolean }[] = [];
  quotientFactors(quotient, true, factors);
  let inU: Node = number(1);
  let rest: Node = number(1);
  for (const f of factors) {
    const r = rewrite(f.node, u, s, w);
    if (r !== undefined)
      inU = f.inNumerator ? multiply(inU, r) : divide(inU, r);
    else rest = f.inNumerator ? multiply(rest, f.node) : divide(rest, f.node);
  }
  // What did not rewrite piece by piece must, all together: usually du
  // cancelling as a constant.
  if (dependsOn(rest, x)) {
    const r = identify(rest, s, w);
    if (r === undefined) return undefined;
    inU = multiply(inU, r);
  } else inU = multiply(inU, rest);
  // A shape read as cos u beside one read as sec u: cos²u·sec²u is 1, and
  // the families after this look for u²cos u², not for it times 1.
  const folded = fold(inU);
  const integrand = cancelTrigQuotient(folded) ?? folded;
  if (dependsOn(integrand, x)) return undefined;
  // The whole integrand in u against f/u′, point by point.
  let agreed = 0;
  for (let i = 0; i < xs.length; i++) {
    const want = evaluate(quotient, { [x]: xs[i] });
    if (!Number.isFinite(want)) continue;
    const got = evaluate(integrand, { [name]: us[i] });
    if (!(Math.abs(got - want) <= 1e-8 * Math.max(1, Math.abs(want))))
      return undefined;
    agreed++;
  }
  if (agreed < MIN_POINTS) return undefined;
  return { u, name, integrand };
}

/**
 * Every inner function u of `node` that turns ∫f dx into ∫g(u) du, simplest
 * g first. Empty when there is none.
 */
export function innerSubstitutions(
  node: Node,
  x: string,
  limit = 6
): InnerSubstitution[] {
  const name = freshName(node, ["u", "w", "s", "v"]);
  const found: InnerSubstitution[] = [];
  for (const u of candidates(node, x)) {
    if (u.type === "Identifier") continue;
    const one = tryInner(node, x, u, name);
    if (one !== undefined) found.push(one);
  }
  found.sort((a, b) => nodeCount(a.integrand) - nodeCount(b.integrand));
  return found.slice(0, limit);
}
