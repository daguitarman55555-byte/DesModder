/**
 * The methods taught for GPT's benchmark integrals (docs/coverage/benchmark):
 * an inner substitution identified by shape, the polylogarithm and Bessel
 * families, Mellin transforms read as periodic Dirichlet series, and log
 * moments from derivatives of Γ.
 */
import "../tests/run_calc_for_tests";
import { describe, expect, test } from "@jest/globals";
import { buildConfigFromGlobals, AugBuilders } from "../../text-mode-core";
import {
  definitionsOf,
  readCalculusRow,
  workOutCalculus,
} from "../plugins/vector-rows/calculus";
import { evaluate, type Node } from "../symbolic";
import { polylog, ti2 } from "../symbolic/special";
import type { Bound } from "./definite";
import { periodicDirichletSum, periodOf } from "./dirichletSeries";
import { innerSubstitutions } from "./innerSubstitution";
import { logMoment } from "./logMoments";
import { mellinSeries } from "./mellinSeries";
import * as Q from "./rational";

const { binop, functionCall, id, number } = AugBuilders;
const x = id("x");
const add = (a: Node, b: Node) => binop("Add", a, b);
const sub = (a: Node, b: Node) => binop("Subtract", a, b);
const mul = (a: Node, b: Node) => binop("Multiply", a, b);
const div = (a: Node, b: Node) => binop("Divide", a, b);
const pow = (a: Node, b: Node) => binop("Exponent", a, b);
const fn = (name: string, arg: Node) => functionCall(id(name), arg);
const neg = (a: Node): Node => ({ type: "Negative", arg: a });
const e = (a: Node) => pow(id("e"), a);

const ZERO: Bound = { kind: "finite", node: number(0), value: 0 };
const INF: Bound = { kind: "infinite", sign: 1 };
const q = (n: number) => Q.rational(BigInt(n));

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);

const CATALAN = 0.915965594177219;
const GAMMA = 0.5772156649015329;

describe("special values", () => {
  test("Li₂(½) = π²/12 − ln²2/2, Li₃(1) = ζ(3), Li₄(−1) = −7π⁴/720", () => {
    expect(polylog(2, 0.5)).toBeCloseTo(
      Math.PI ** 2 / 12 - Math.LN2 ** 2 / 2,
      12
    );
    expect(polylog(3, 1)).toBeCloseTo(1.2020569031595942, 12);
    expect(polylog(4, -1)).toBeCloseTo((-7 * Math.PI ** 4) / 720, 12);
  });

  test("Ti₂(1) is Catalan's constant, and Ti₂ is odd", () => {
    expect(ti2(1)).toBeCloseTo(CATALAN, 12);
    expect(ti2(-0.4)).toBeCloseTo(-ti2(0.4), 14);
  });
});

describe("periodic Dirichlet series", () => {
  test("a period is found only when every term given repeats", () => {
    expect(periodOf([1, 0, -1, 0, 1, 0, -1, 0, 1, 0, -1, 0].map(q))).toBe(4);
    expect(periodOf([1, 2, 3, 4, 5, 6].map(q))).toBeUndefined();
  });

  test("Leibniz: 1 − 1/3 + 1/5 − … = π/4", () => {
    const sum = periodicDirichletSum([1, 0, -1, 0].map(q), 1)!;
    expect(evaluate(sum, {})).toBeCloseTo(Math.PI / 4, 12);
  });

  test("η(2) = π²/12, and β(3) = π³/32", () => {
    expect(evaluate(periodicDirichletSum([1, -1].map(q), 2)!, {})).toBeCloseTo(
      Math.PI ** 2 / 12,
      12
    );
    expect(
      evaluate(periodicDirichletSum([1, 0, -1, 0].map(q), 3)!, {})
    ).toBeCloseTo(Math.PI ** 3 / 32, 12);
  });

  test("β(2) is Catalan's constant, which has no closed form of this kind", () => {
    expect(periodicDirichletSum([1, 0, -1, 0].map(q), 2)).toBeUndefined();
  });
});

describe("Mellin transforms by series", () => {
  test("∫₀^∞ x/(eˣ + 1) dx = π²/12", () => {
    const f = div(x, add(e(x), number(1)));
    const r = mellinSeries(f, "x", ZERO, INF)!;
    expect(evaluate(r.node, {})).toBeCloseTo(Math.PI ** 2 / 12, 12);
  });

  test("∫₀^∞ x³/sinh x dx = π⁴/8", () => {
    const f = div(pow(x, number(3)), fn("sinh", x));
    const r = mellinSeries(f, "x", ZERO, INF)!;
    expect(evaluate(r.node, {})).toBeCloseTo(Math.PI ** 4 / 8, 10);
  });
});

describe("log moments", () => {
  test("∫₀^∞ e^{−x} ln x dx = −γ", () => {
    const r = logMoment(mul(e(neg(x)), fn("ln", x)), "x", ZERO, INF)!;
    expect(evaluate(r.node, {})).toBeCloseTo(-GAMMA, 12);
  });

  test("∫₀^∞ e^{−x²} ln²x dx = √π(γ + 2ln2)²/8 + π^{5/2}/16", () => {
    const f = mul(e(neg(pow(x, number(2)))), pow(fn("ln", x), number(2)));
    const r = logMoment(f, "x", ZERO, INF)!;
    const expected =
      (Math.sqrt(Math.PI) * (GAMMA + 2 * Math.LN2) ** 2) / 8 +
      Math.PI ** 2.5 / 16;
    expect(evaluate(r.node, {})).toBeCloseTo(expected, 10);
  });

  test("Frullani: ∫₀^∞ (e^{−x} − e^{−2x})/x dx = ln 2", () => {
    const f = div(sub(e(neg(x)), e(neg(mul(number(2), x)))), x);
    const r = logMoment(f, "x", ZERO, INF)!;
    expect(evaluate(r.node, {})).toBeCloseTo(Math.LN2, 12);
  });
});

describe("inner substitution", () => {
  test("e^{x}cos(eˣ) is cos u with u = eˣ", () => {
    const found = innerSubstitutions(mul(e(x), fn("cos", e(x))), "x");
    expect(found.length).toBeGreaterThan(0);
    const [best] = found;
    expect(evaluate(best.u, { x: 0.7 })).toBeCloseTo(Math.exp(0.7), 12);
  });
});

/** The row's answer, worked out as the panel does. */
function answer(row: string) {
  const read = readCalculusRow(row)!;
  return workOutCalculus(read, definitionsOf([row]), cfg, 2, [row]);
}

describe("benchmark rows, end to end", () => {
  test("A03: an erf through the Lambert W, found by substituting u = ln(x/W)", () => {
    const W = "W_{0}\\left(x\\right)";
    const r = answer(
      `\\int\\frac{${W}\\ln\\left(\\frac{x}{${W}}\\right)^{2}}{x\\left(1+${W}\\right)}e^{-\\ln\\left(\\frac{x}{${W}}\\right)^{2}}dx`
    );
    expect(r.label).toBe("Symbolic");
    expect(r.latex).toContain("\\operatorname{erf}");
  });

  test("A06: partial fractions in ln(1 + x²), then Ei", () => {
    const r = answer(
      "\\int\\frac{2x\\left(1+x^{2}\\right)}{\\ln\\left(1+x^{2}\\right)\\left(1+\\ln\\left(1+x^{2}\\right)\\right)}dx"
    );
    expect(r.label).toBe("Symbolic");
    expect(r.latex).toContain("\\operatorname{Ei}");
  });

  test("A08: arctan(√L)/√L integrates to an inverse tangent integral", () => {
    const r = answer(
      "\\int\\frac{\\ln\\left(\\ln\\left(1+x\\right)\\right)}{4\\left(1+x\\right)\\sqrt{\\ln\\left(1+x\\right)}\\left(1+\\ln\\left(1+x\\right)\\right)}dx"
    );
    expect(r.label).toBe("Symbolic");
    expect(r.latex).toContain("\\operatorname{Ti}_{2}");
  });

  test("A10: u = arcsin(tanh x) leaves u²cos u², a Fresnel moment, once cos²u·sec²u cancels", () => {
    const r = answer(
      "\\int\\operatorname{sech}\\left(x\\right)\\arctan\\left(\\sinh\\left(x\\right)\\right)^{2}\\cos\\left(\\arcsin\\left(\\tanh\\left(x\\right)\\right)^{2}\\right)dx"
    );
    expect(r.label).toBe("Symbolic");
    expect(r.latex).toContain("\\operatorname{FresnelS}");
  });

  test("D08: u = √(eˣ − 1) turns it into a log moment of e^{−u²}", () => {
    const r = answer(
      "\\int_{0}^{\\infty}\\frac{e^{x+1-e^{x}}\\ln\\left(e^{x}-1\\right)^{2}}{8\\sqrt{e^{x}-1}}dx"
    );
    expect(r.label).toBe("Exact");
    expect(r.latex).toContain("\\gamma");
    expect(r.note).toContain("Substituting u");
  });
});
