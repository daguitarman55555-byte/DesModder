/**
 * A signal on t ≥ 0 taken apart into the terms every transform table is
 * written for:
 *
 *     c · tᵖ · e^{at + qt²} · osc(bt) · H(t − τ)      or      c · δ(t − τ)
 *
 * with osc one of sin, cos, sinh, cosh. Sums, products, quotients by
 * constants, powers of sums and shifted angles are all multiplied out here,
 * exactly, so the tables only ever see one of these at a time. Whatever cannot
 * be put in this shape (a 1/(t²+1), a ln t) is kept whole as the term's
 * `rest`, for the few rules that know it, and refused by the others.
 *
 * The step and the impulse have typeable names, `heaviside` and `dirac`, as
 * the special functions do. A Desmos piecewise `{t > 2: g, 0}` is read as the
 * same step, since that is how a step is written on a graph.
 */
import type { Aug } from "../../../text-mode-core";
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
import { numericValue } from "./ratfunc";

export class TransformError extends Error {}

export type OscKind = "sin" | "cos" | "sinh" | "cosh";

export interface Term {
  coef: Node;
  /** The power of t, a constant. */
  power: Node;
  /** a in e^{at}. */
  growth: Node;
  /** q in e^{qt²}. */
  gauss: Node;
  osc?: { kind: OscKind; freq: Node };
  /** The term is switched on at t = delay: H(t − delay). */
  delay?: Node;
  /** The term is c·δ(t − at); every other field is unused. */
  impulse?: Node;
  /** A factor in t of no other shape, kept whole. */
  rest?: Node;
}

const ZERO = number(0);
const ONE = number(1);
export const ONE_TERM: Term = {
  coef: ONE,
  power: ZERO,
  growth: ZERO,
  gauss: ZERO,
};

const isZeroNode = (n: Node) => numericValue(n) === 0;
const sum = (a: Node, b: Node) => fold(add(a, b));
const product = (a: Node, b: Node) => fold(multiply(a, b));

function normalize(term: Term): Term[] {
  const t: Term = {
    ...term,
    coef: fold(term.coef),
    power: fold(term.power),
    growth: fold(term.growth),
    gauss: fold(term.gauss),
  };
  if (isZeroNode(t.coef)) return [];
  if (t.osc) {
    const freq = fold(t.osc.freq);
    const f = numericValue(freq);
    if (f === 0) {
      if (t.osc.kind === "sin" || t.osc.kind === "sinh") return [];
      return [{ ...t, osc: undefined }];
    }
    if (f !== undefined && f < 0) {
      // sin and sinh are odd, cos and cosh even: the frequency is made
      // positive so the tables read it as written.
      const odd = t.osc.kind === "sin" || t.osc.kind === "sinh";
      return [
        {
          ...t,
          coef: odd ? fold(negative(t.coef)) : t.coef,
          osc: { kind: t.osc.kind, freq: fold(negative(freq)) },
        },
      ];
    }
    t.osc = { kind: t.osc.kind, freq };
  }
  return [t];
}

/** The term written back as one expression in `v`. */
export function termNode(term: Term, v: string): Node {
  const t = id(v);
  if (term.impulse)
    return multiply(term.coef, call("dirac", subtract(t, term.impulse)));
  let out: Node = term.coef;
  if (!isZeroNode(term.power)) out = multiply(out, power(t, term.power));
  const exponent = add(
    multiply(term.growth, t),
    multiply(term.gauss, power(t, number(2)))
  );
  if (!isZeroNode(term.growth) || !isZeroNode(term.gauss))
    out = multiply(out, power(id("e"), exponent));
  if (term.osc)
    out = multiply(out, call(term.osc.kind, multiply(term.osc.freq, t)));
  if (term.rest) out = multiply(out, term.rest);
  if (term.delay)
    out = multiply(out, call("heaviside", subtract(t, term.delay)));
  return fold(out);
}

/** sinh(bt) or cosh(bt) as two exponentials, so it can meet another osc. */
function hyperbolicAsExponentials(term: Term): Term[] {
  const osc = term.osc!;
  const half = product(number(0.5), term.coef);
  const sign = osc.kind === "sinh" ? -1 : 1;
  return [
    ...normalize({
      ...term,
      osc: undefined,
      coef: half,
      growth: sum(term.growth, osc.freq),
    }),
    ...normalize({
      ...term,
      osc: undefined,
      coef: sign < 0 ? fold(negative(half)) : half,
      growth: fold(subtract(term.growth, osc.freq)),
    }),
  ];
}

/** Product of two terms: one or two terms (a product of oscillations splits). */
function multiplyTerms(a: Term, b: Term, v: string): Term[] {
  if (a.impulse && b.impulse)
    throw new TransformError("A product of two impulses has no meaning.");
  if (a.impulse !== undefined || b.impulse !== undefined) {
    const [imp, other] = a.impulse ? [a, b] : [b, a];
    // f(t)·δ(t − τ) = f(τ)·δ(t − τ).
    const at = replaceIdentifier(termNode(other, v), v, imp.impulse!);
    return normalize({ ...imp, coef: product(imp.coef, at) });
  }
  if (a.osc && b.osc) {
    if (a.osc.kind.endsWith("h"))
      return hyperbolicAsExponentials(a).flatMap((x) => multiplyTerms(x, b, v));
    if (b.osc.kind.endsWith("h"))
      return hyperbolicAsExponentials(b).flatMap((x) => multiplyTerms(a, x, v));
    // Product to sum.
    const base = multiplyTerms(
      { ...a, osc: undefined },
      { ...b, osc: undefined },
      v
    );
    const p = a.osc.freq;
    const q = b.osc.freq;
    const diff = fold(subtract(p, q));
    const total = sum(p, q);
    const half = (t: Term, c: number, kind: OscKind, freq: Node) =>
      normalize({
        ...t,
        coef: product(number(c), t.coef),
        osc: { kind, freq },
      });
    return base.flatMap((t) => {
      const ka = a.osc!.kind;
      const kb = b.osc!.kind;
      if (ka === "sin" && kb === "sin")
        return [...half(t, 0.5, "cos", diff), ...half(t, -0.5, "cos", total)];
      if (ka === "cos" && kb === "cos")
        return [...half(t, 0.5, "cos", diff), ...half(t, 0.5, "cos", total)];
      // sin p cos q = (sin(p+q) + sin(p−q))/2.
      const [s, c] = ka === "sin" ? [p, q] : [q, p];
      return [
        ...half(t, 0.5, "sin", sum(s, c)),
        ...half(t, 0.5, "sin", fold(subtract(s, c))),
      ];
    });
  }
  let delay = a.delay ?? b.delay;
  if (a.delay && b.delay) {
    const x = numericValue(a.delay);
    const y = numericValue(b.delay);
    if (x === undefined || y === undefined)
      throw new TransformError(
        "Two steps with letters for their times: which comes first is not known."
      );
    delay = x >= y ? a.delay : b.delay;
  }
  return normalize({
    coef: product(a.coef, b.coef),
    power: sum(a.power, b.power),
    growth: sum(a.growth, b.growth),
    gauss: sum(a.gauss, b.gauss),
    osc: a.osc ?? b.osc,
    delay,
    rest:
      a.rest && b.rest ? fold(multiply(a.rest, b.rest)) : (a.rest ?? b.rest),
  });
}

export function multiplyLists(a: Term[], b: Term[], v: string): Term[] {
  const out: Term[] = [];
  for (const x of a) for (const y of b) out.push(...multiplyTerms(x, y, v));
  return out;
}

const constantTerm = (c: Node): Term[] => normalize({ ...ONE_TERM, coef: c });
const restTerm = (r: Node): Term[] => [{ ...ONE_TERM, rest: r }];

/** `{t > a: g, h}` as g·H(t − a) + h·(1 − H(t − a)), and its chain forms. */
function piecewiseAsSteps(node: Node & { type: "Piecewise" }, v: string): Node {
  const alternate =
    node.alternate.type === "Constant" && Number.isNaN(node.alternate.value)
      ? ZERO
      : node.alternate;
  if (node.condition === true) return node.consequent;
  const indicator = conditionAsSteps(node.condition as Node, v);
  if (indicator === undefined)
    throw new TransformError(
      "Only conditions on t, such as t > 2 or 1 < t < 3, become steps."
    );
  return add(
    multiply(node.consequent, indicator),
    multiply(alternate, subtract(ONE, indicator))
  );
}

function conditionAsSteps(cond: Node, v: string): Node | undefined {
  const step = (left: Node, op: string, right: Node): Node | undefined => {
    // left op right, linear in t: d = left − right, and d > 0 is H(d).
    // (On the left half of the line t has become −t, so the condition is
    // read as an expression, not as the letter t alone.)
    const d = subtract(left, right);
    const c = coefficientsIn(d, v, 1);
    if (c === undefined || c.length !== 2) return undefined;
    return op.startsWith(">")
      ? call("heaviside", d)
      : call("heaviside", negative(d));
  };
  if (cond.type === "Comparator")
    return step(cond.left, cond.operator, cond.right);
  if (cond.type === "ComparatorChain") {
    let out: Node | undefined;
    for (let i = 0; i < cond.symbols.length; i++) {
      const s = step(cond.args[i], cond.symbols[i], cond.args[i + 1]);
      if (s === undefined) return undefined;
      out = out === undefined ? s : multiply(out, s);
    }
    return out;
  }
  return undefined;
}

/** H(c₁t + c₀) on t ≥ 0. */
function stepTerms(arg: Node, v: string): Term[] {
  const c = coefficientsIn(arg, v, 1);
  if (c === undefined || c.length !== 2)
    throw new TransformError("A step's argument must be linear in t.");
  const slope = fold(c[1]);
  const at = fold(negative(divide(c[0], slope)));
  const sign = numericValue(slope) ?? 1;
  const when = numericValue(at);
  if (sign > 0) {
    if (when !== undefined && when <= 0) return constantTerm(ONE);
    return [{ ...ONE_TERM, delay: at }];
  }
  // H(τ − t): on until τ.
  if (when !== undefined && when <= 0) return [];
  return [...constantTerm(ONE), { ...ONE_TERM, coef: number(-1), delay: at }];
}

function oscTerms(kind: OscKind, arg: Node, v: string): Term[] {
  const c = coefficientsIn(arg, v, 1);
  if (c === undefined) return restTerm(call(kind, arg));
  const freq = fold(c[1] ?? ZERO);
  const phase = fold(c[0]);
  const osc = (k: OscKind, coef: Node) =>
    normalize({ ...ONE_TERM, coef, osc: { kind: k, freq } });
  if (isZeroNode(phase)) return osc(kind, ONE);
  // The angle-addition formulas, so the phase becomes coefficients.
  const cp = call(kind.endsWith("h") ? "cosh" : "cos", phase);
  const sp = call(kind.endsWith("h") ? "sinh" : "sin", phase);
  switch (kind) {
    case "sin":
      return [...osc("sin", cp), ...osc("cos", sp)];
    case "cos":
      return [...osc("cos", cp), ...osc("sin", negative(sp))];
    case "sinh":
      return [...osc("sinh", cp), ...osc("cosh", sp)];
    case "cosh":
      return [...osc("cosh", cp), ...osc("sinh", sp)];
  }
}

function exponentialTerms(exponent: Node, v: string): Term[] {
  const c = coefficientsIn(exponent, v, 2);
  if (c === undefined) return restTerm(power(id("e"), exponent));
  return normalize({
    ...ONE_TERM,
    coef: isZeroNode(c[0]) ? ONE : power(id("e"), c[0]),
    growth: c[1] ?? ZERO,
    gauss: c[2] ?? ZERO,
  });
}

function reciprocal(list: Term[], node: Node): Term[] {
  if (list.length === 1) {
    const [t] = list;
    if (!t.osc && !t.delay && !t.impulse && !t.rest)
      return normalize({
        coef: divide(ONE, t.coef),
        power: negative(t.power),
        growth: negative(t.growth),
        gauss: negative(t.gauss),
      });
  }
  return restTerm(divide(ONE, node));
}

/**
 * The signal as a list of terms, on t ≥ 0 (so |t| is t and sign t is 1).
 */
export function decompose(node: Node, v: string): Term[] {
  if (!dependsOn(node, v)) return constantTerm(node);
  switch (node.type) {
    case "Identifier":
      return normalize({ ...ONE_TERM, power: ONE });
    case "Negative":
      return decompose(node.arg, v).flatMap((t) =>
        normalize({ ...t, coef: negative(t.coef) })
      );
    case "Piecewise":
      return decompose(piecewiseAsSteps(node, v), v);
    case "Norm":
      return absTerms(node.arg, node, v);
    case "FunctionCall": {
      const name = node.callee.symbol;
      const [arg] = node.args;
      switch (name) {
        case "sin":
        case "cos":
        case "sinh":
        case "cosh":
          return oscTerms(name, arg, v);
        case "exp":
          return exponentialTerms(arg, v);
        case "sqrt":
          return arg.type === "Identifier" && arg.symbol === v
            ? normalize({ ...ONE_TERM, power: number(0.5) })
            : restTerm(node);
        case "abs":
          return absTerms(arg, node, v);
        case "sign": {
          const c = coefficientsIn(arg, v, 1);
          const s = c && numericValue(c[1] ?? ZERO);
          if (c && c.length === 2 && isZeroNode(c[0]) && s !== undefined)
            return constantTerm(number(Math.sign(s)));
          return restTerm(node);
        }
        case "heaviside":
          return stepTerms(arg, v);
        case "dirac": {
          const c = coefficientsIn(arg, v, 1);
          if (c === undefined || c.length !== 2)
            throw new TransformError(
              "An impulse's argument must be linear in t."
            );
          const slope = numericValue(c[1]);
          const at = fold(negative(divide(c[0], c[1])));
          const when = numericValue(at);
          // δ(ct − τ) = δ(t − τ/c)/|c|; outside t ≥ 0 it is nothing.
          if (when !== undefined && when < 0) return [];
          return [
            {
              ...ONE_TERM,
              coef:
                slope === undefined
                  ? divide(ONE, c[1])
                  : number(1 / Math.abs(slope)),
              impulse: at,
            },
          ];
        }
      }
      return restTerm(node);
    }
    case "BinaryOperator": {
      const { left, right } = node;
      switch (node.name) {
        case "Add":
          return [...decompose(left, v), ...decompose(right, v)];
        case "Subtract":
          return [
            ...decompose(left, v),
            ...decompose(right, v).flatMap((t) =>
              normalize({ ...t, coef: negative(t.coef) })
            ),
          ];
        case "Multiply":
        case "CrossMultiply":
          return multiplyLists(decompose(left, v), decompose(right, v), v);
        case "Divide": {
          const top = decompose(left, v);
          if (!dependsOn(right, v))
            return top.flatMap((t) =>
              normalize({ ...t, coef: divide(t.coef, right) })
            );
          const bottom = decompose(right, v);
          // A sum below is not split: 1/(t+1) is one rest factor.
          return multiplyLists(top, reciprocal(bottom, right), v);
        }
        case "Exponent": {
          if (left.type === "Identifier" && left.symbol === "e")
            return exponentialTerms(right, v);
          if (!dependsOn(right, v)) {
            if (left.type === "Identifier" && left.symbol === v)
              return normalize({ ...ONE_TERM, power: right });
            const n = numericValue(right);
            if (n !== undefined && Number.isInteger(n) && n > 0 && n <= 12) {
              const base = decompose(left, v);
              let out: Term[] = constantTerm(ONE);
              for (let i = 0; i < n; i++) out = multiplyLists(out, base, v);
              return out;
            }
            if (n !== undefined && Number.isInteger(n) && n < 0 && n >= -12) {
              const base = decompose(left, v);
              let out: Term[] = constantTerm(ONE);
              for (let i = 0; i < -n; i++) out = multiplyLists(out, base, v);
              const whole = power(left, number(-n));
              return reciprocal(out, whole);
            }
            return restTerm(node);
          }
          if (!dependsOn(left, v)) {
            // b^{L(t)} = e^{L(t)·ln b}.
            return exponentialTerms(multiply(right, call("ln", left)), v);
          }
          return restTerm(node);
        }
      }
      return restTerm(node);
    }
  }
  return restTerm(node);
}

/** |ct| on t ≥ 0 is |c|t; any other absolute value stays whole. */
function absTerms(arg: Node, node: Node, v: string): Term[] {
  const c = coefficientsIn(arg, v, 1);
  const k =
    c && c.length === 2 && isZeroNode(c[0]) ? numericValue(c[1]) : undefined;
  if (k === undefined) return restTerm(node);
  return normalize({ ...ONE_TERM, coef: number(Math.abs(k)), power: ONE });
}

/**
 * The whole-line signal as two half-line signals: f(t) for t ≥ 0 and f(−t)
 * for t ≥ 0, with |t|, sign t and the steps read on each side.
 */
export function halves(node: Node, v: string): { right: Node; left: Node } {
  const map = (n: Node, side: 1 | -1): Node => {
    if (n.type === "FunctionCall") {
      const name = n.callee.symbol;
      if ((name === "abs" || name === "sign") && n.args.length === 1) {
        const c = coefficientsIn(n.args[0], v, 1);
        if (c && c.length === 2 && isZeroNode(c[0])) {
          const k = numericValue(c[1]);
          if (k !== undefined) {
            if (name === "sign") return number(side * Math.sign(k));
            return multiply(number(Math.abs(k)), id(v));
          }
        }
      }
    }
    if (n.type === "Norm") return map(functionCall("abs", n.arg), side);
    const out: Record<string, unknown> = {};
    for (const key in n) {
      const value = (n as unknown as Record<string, unknown>)[key];
      if (Array.isArray(value))
        out[key] = value.map((x) =>
          x && typeof x === "object" && "type" in x ? map(x as Node, side) : x
        );
      else if (value && typeof value === "object" && "type" in value)
        out[key] = map(value as Node, side);
      else out[key] = value;
    }
    const mapped = out as unknown as Node;
    if (mapped.type === "Identifier" && mapped.symbol === v && side < 0)
      return negative(id(v));
    return mapped;
  };
  return { right: map(node, 1), left: map(node, -1) };
}

/** `{left op right: then, otherwise}`, as Desmos writes a piecewise. */
export function piecewise(
  left: Node,
  operator: "=" | ">=" | ">" | "<=" | "<",
  right: Node,
  then: Node,
  otherwise: Node
): Node {
  const node: Aug.Latex.Piecewise = {
    type: "Piecewise",
    condition: { type: "Comparator", operator, left, right },
    consequent: then,
    alternate: otherwise,
  };
  return node;
}
