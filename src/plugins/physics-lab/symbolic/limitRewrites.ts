/**
 * Two limits the engine (`limit.ts`) does not reach on its own, each turned
 * into one it does, or into a formula it can check.
 *
 * ## A parameter: sin(ax)/x → a
 *
 * The engine decides with exact numbers, so a letter it has no value for
 * stops it. A parametric limit at a finite point is done here by L'Hôpital's
 * rule on the tree itself: while numerator and denominator both fold to 0 at
 * the point, for every value of the parameters (they fold to the constant 0,
 * which is structural, not sampled), each is differentiated. Once the
 * denominator is not 0 there, the quotient of the two at the point is the
 * limit, wherever that denominator is not 0 — the case split the answer
 * states. The formula is then held to the engine's own proved limit at
 * several values of the parameters, and refused if they disagree.
 *
 * ## An iterated logarithm: ln(ln x)/ln x → 0
 *
 * When x appears only through ln x, t = ln x turns the limit into one in t:
 * x → ∞ is t → ∞, and x → 0⁺ is t → −∞. ln(ln x)/ln x is ln t/t, which the
 * engine's growth rules settle. This is the slot `ln ln t` would need on the
 * growth scale, reached by a change of variable instead (UPGRADE_ROADMAP,
 * limits still unknown).
 */
import {
  asRatio,
  call,
  dependsOn,
  differentiate,
  divide,
  evaluate,
  fold,
  freshName,
  id,
  identifiersIn,
  replaceIdentifier,
  replaceSubtree,
  visit,
  constantValue,
  type Node,
} from "../../../symbolic";
import type { Bound } from "./definite";
import { findLimit, type LimitSide } from "./limit";
import * as X from "./exact";

export interface ParametricLimit {
  /** The limit as a formula in the parameters. */
  value: Node;
  parameters: string[];
  /** How many times L'Hôpital's rule was applied. */
  applications: number;
  /** The denominator at the point; the formula holds where it is not 0. */
  condition?: Node;
  /** Parameter values at which the engine's proved limit agreed. */
  checkedAt: Record<string, number>[];
  /**
   * Whether the formula is claimed for every value of the letters. Only
   * when everything in the expression is defined on the whole real line;
   * otherwise it holds where the expression is defined near the point.
   */
  everyValue: boolean;
  /** Sampled values with no real approach to the point, e.g. a = 7. */
  noApproachAt: Record<string, number>[];
}

/**
 * Functions defined, and smooth, at every real argument. Anything else (a
 * root, a logarithm, a power with a fractional exponent, a pole) can have no
 * real values near the point for some values of the letters: the
 * 2026-11-24 review found a limit claimed "for every a" with no real
 * approach at all at a = 7.
 */
const TOTAL = new Set([
  "sin",
  "cos",
  "exp",
  "sinh",
  "cosh",
  "tanh",
  "arctan",
  "arcsinh",
  "abs",
  "erf",
]);

function definedEverywhere(node: Node, variable: string): boolean {
  let ok = true;
  visit(node, (child) => {
    if (!ok) return;
    if (child.type === "FunctionCall" && !TOTAL.has(child.callee.symbol))
      ok = false;
    if (child.type === "BinaryOperator" && child.name === "Exponent") {
      const n = constantValue(child.right);
      if (n === undefined || !Number.isInteger(n) || n < 0) {
        // e^{u} is fine; anything else to a non-whole power is not.
        const eBase =
          child.left.type === "Identifier" && child.left.symbol === "e";
        if (!eBase) ok = false;
      }
    }
  });
  // Divisions inside the numerator or denominator could vanish for some
  // value of a letter; only the one top-level bar is accounted for.
  const ratio = asRatio(fold(node));
  for (const side of [ratio.numerator, ratio.denominator])
    visit(side, (child) => {
      if (
        child.type === "BinaryOperator" &&
        child.name === "Divide" &&
        !dependsOn(child.right, variable) &&
        constantValue(child.right) === undefined
      )
        ok = false;
    });
  return ok;
}

/** Whole numbers and halves in [−10, 10], 0 and 1 included. */
const GRID = Array.from({ length: 41 }, (_, i) => -10 + i / 2);

const NOT_PARAMETERS = new Set(["e", "pi", "tau"]);

function parametersOf(node: Node, variable: string): string[] {
  const callees = new Set<string>();
  visit(node, (child) => {
    if (child.type === "FunctionCall") callees.add(child.callee.symbol);
  });
  return [...new Set(identifiersIn(node))].filter(
    (name) =>
      name !== variable && !NOT_PARAMETERS.has(name) && !callees.has(name)
  );
}

const isZero = (node: Node) => constantValue(fold(node)) === 0;

export function parametricLimit(
  node: Node,
  variable: string,
  at: Bound,
  side: LimitSide
): ParametricLimit | undefined {
  if (at.kind !== "finite") return undefined;
  const parameters = parametersOf(node, variable);
  if (parameters.length === 0 || parameters.length > 3) return undefined;
  const ratio = asRatio(fold(node));
  let top = ratio.numerator;
  let bottom = ratio.denominator;
  const atPoint = (n: Node) => fold(replaceIdentifier(n, variable, at.node));
  let applications = 0;
  let value: Node | undefined;
  let condition: Node | undefined;
  for (; applications <= 3; applications++) {
    const t = atPoint(top);
    const b = atPoint(bottom);
    if (isZero(t) && isZero(b)) {
      if (applications === 3) return undefined;
      // A derivative this does not know (floor, a special function) is a
      // refusal of this route, not an error out of the whole limit:
      // (sin(ax) + ⌊x⌋)/x threw "The derivative of floor is not known".
      try {
        top = differentiate(top, variable);
        bottom = differentiate(bottom, variable);
      } catch {
        return undefined;
      }
      continue;
    }
    if (isZero(b) || dependsOn(t, variable) || dependsOn(b, variable))
      return undefined;
    value = fold(divide(t, b));
    if (constantValue(b) === undefined) condition = b;
    break;
  }
  if (value === undefined || applications === 0) return undefined;

  // Held to the engine's proved limits with numbers in place of the letters,
  // over a grid of whole numbers and halves, each letter offset from the
  // next so that two letters are not always equal. A disagreement anywhere
  // refuses the formula; a value with no approach is recorded and said.
  const checkedAt: Record<string, number>[] = [];
  const noApproachAt: Record<string, number>[] = [];
  for (let i = 0; i < GRID.length; i++) {
    const bindings: Record<string, number> = {};
    parameters.forEach((p, j) => {
      bindings[p] = GRID[(i + 7 * j) % GRID.length];
    });
    let numeric = node;
    for (const p of parameters)
      numeric = replaceIdentifier(numeric, p, {
        type: "Constant",
        value: bindings[p],
      });
    const found = findLimit(numeric, variable, at, side).answer;
    if (found.kind === "no-approach" || found.kind === "one-side-only") {
      noApproachAt.push(bindings);
      continue;
    }
    const expected = evaluate(value, bindings);
    if (found.kind !== "value") continue;
    if (found.limit.kind !== "finite" || !Number.isFinite(expected)) {
      // The formula says nothing finite where the limit is a number, or
      // the other way round: only allowed where the stated condition fails.
      if (condition !== undefined && evaluate(condition, bindings) === 0)
        continue;
      return undefined;
    }
    const got = X.toNumber(found.limit.value);
    if (Math.abs(got - expected) > 1e-9 * Math.max(1, Math.abs(expected)))
      return undefined;
    checkedAt.push(bindings);
  }
  if (checkedAt.length < 4) return undefined;
  const everyValue =
    noApproachAt.length === 0 && definedEverywhere(node, variable);
  return {
    value,
    parameters,
    applications,
    condition,
    checkedAt,
    everyValue,
    noApproachAt,
  };
}

/**
 * Where a parametric limit holds, in words, for the panel and the Calculus
 * tab alike: every value only when nothing in it can be undefined, and
 * otherwise where the expression is defined near the point, with any value
 * found to have no approach named.
 */
export function parametricScope(
  found: ParametricLimit,
  emit: (node: Node) => string
): string {
  const names = found.parameters.join(", ");
  const parts: string[] = [];
  if (found.everyValue && found.condition === undefined)
    return `It holds for every value of ${names}.`;
  if (found.everyValue)
    return `It holds wherever ${emit(found.condition!)} ≠ 0.`;
  parts.push(
    `It holds for the values of ${names} where the expression is defined near the point${found.condition === undefined ? "" : ` and ${emit(found.condition)} ≠ 0`}.`
  );
  if (found.noApproachAt.length > 0) {
    const shown = found.noApproachAt
      .slice(0, 3)
      .map((b) =>
        Object.entries(b)
          .map(([k, v]) => `${k} = ${v}`)
          .join(", ")
      )
      .join("; ");
    parts.push(`There is no real approach at all at ${shown}.`);
  }
  return parts.join(" ");
}

export interface LogSubstitution {
  /** The expression in t = ln x. */
  node: Node;
  name: string;
  at: Bound;
}

/**
 * The limit rewritten in t = ln x, when x appears only through ln x and the
 * approach is to ∞ or to 0 from the right.
 */
export function logSubstitution(
  node: Node,
  variable: string,
  at: Bound,
  side: LimitSide
): LogSubstitution | undefined {
  let target: Bound;
  if (at.kind === "infinite" && at.sign > 0)
    target = { kind: "infinite", sign: 1 };
  else if (at.kind === "finite" && at.value === 0 && side === "right")
    target = { kind: "infinite", sign: -1 };
  else return undefined;
  const name = freshName(node, ["t", "u", "s"]);
  const replaced = fold(
    replaceSubtree(node, call("ln", id(variable)), id(name))
  );
  if (dependsOn(replaced, variable) || !dependsOn(replaced, name))
    return undefined;
  // Only worth it when the logarithm was nested: ln x/x is already the
  // engine's, and would come back unchanged in all but name.
  let nested = false;
  visit(replaced, (child) => {
    if (
      child.type === "FunctionCall" &&
      child.args.some((arg) => dependsOn(arg, name))
    )
      nested = true;
  });
  if (!nested) return undefined;
  return { node: replaced, name, at: target };
}
