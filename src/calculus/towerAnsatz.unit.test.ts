import { describe, expect, it } from "@jest/globals";
import {
  add,
  call,
  differentiate,
  evaluate,
  id,
  multiply,
  number,
  numericDerivative,
  power,
  type Node,
} from "../symbolic";
import { IntegrationError, integrateWithMethod, TECHNIQUES } from "./integrate";
import { towerAnsatz } from "./towerAnsatz";

const x = id("x");
const sq = (u: Node) => power(u, number(2));
const cube = (u: Node) => power(u, number(3));

function antiderivativeOf(integrand: Node, answer: Node) {
  for (const at of [0.2, 0.55, 0.9, 1.3]) {
    const want = evaluate(integrand, { x: at });
    const got = numericDerivative(answer, "x", { x: at });
    expect(Math.abs(want - got)).toBeLessThan(
      1e-6 * Math.max(1, Math.abs(want))
    );
  }
}

/**
 * The 48 transfer cases of the 2026-12-08 handoff, rebuilt from its four
 * templates: the derivative of f(u)·g(v) for every ordered pair of distinct
 * inner functions. Before this technique the integrator answered none.
 */
describe("the handoff's product-derivative corpus", () => {
  const templates: [string, (u: Node, v: Node) => Node][] = [
    ["e^u cos v", (u, v) => multiply(call("exp", u), call("cos", v))],
    ["sin u cos v", (u, v) => multiply(call("sin", u), call("cos", v))],
    ["e^u arctan v", (u, v) => multiply(call("exp", u), call("arctan", v))],
    ["ln u cos v", (u, v) => multiply(call("ln", u), call("cos", v))],
  ];
  const inners = [
    add(sq(x), number(2)),
    add(cube(x), number(2)),
    add(call("sin", x), number(2)),
    add(call("exp", x), number(2)),
  ];
  for (const [name, make] of templates)
    for (let i = 0; i < inners.length; i++)
      for (let j = 0; j < inners.length; j++) {
        if (i === j) continue;
        it(`${name}, inner pair ${i}${j}`, () => {
          const integrand = differentiate(make(inners[i], inners[j]), "x");
          const result = integrateWithMethod(integrand, "x");
          antiderivativeOf(integrand, result.value);
        });
      }
});

describe("towerAnsatz", () => {
  it("closes the tower: tan brings 1 + tan², ln brings 1/u", () => {
    for (const primitive of [
      multiply(call("tan", x), call("exp", x)),
      multiply(call("ln", add(sq(x), number(1))), call("arctan", x)),
      multiply(call("sinh", sq(x)), call("cosh", x)),
      multiply(x, multiply(call("exp", call("sin", x)), call("cos", x))),
    ]) {
      const integrand = differentiate(primitive, "x");
      const found = towerAnsatz(integrand, "x");
      expect(found).toBeDefined();
      antiderivativeOf(integrand, found!);
    }
  });

  it("leaves non-elementary integrals refused rather than guessed", () => {
    for (const integrand of [
      call("exp", sq(x)),
      multiply(call("sin", x), power(x, number(-1))),
      call("ln", call("sin", x)),
    ])
      expect(towerAnsatz(integrand, "x")).toBeUndefined();
  });

  it("refuses what is outside the tower instead of misreading it", () => {
    // A letter, a root and an unknown function are all refused.
    expect(towerAnsatz(multiply(id("a"), call("exp", x)), "x")).toBeUndefined();
    expect(
      towerAnsatz(power(x, multiply(number(1), number(0.5))), "x")
    ).toBeUndefined();
    expect(towerAnsatz(call("erf", x), "x")).toBeUndefined();
  });

  it("names itself, and only where no rule answered first", () => {
    const integrand = differentiate(
      multiply(call("exp", sq(x)), call("cos", cube(x))),
      "x"
    );
    expect(integrateWithMethod(integrand, "x").techniques).toEqual([
      TECHNIQUES.ansatz,
    ]);
    // ∫x cos x is parts, as before.
    expect(
      integrateWithMethod(multiply(x, call("cos", x)), "x").techniques
    ).not.toContain(TECHNIQUES.ansatz);
    expect(() => integrateWithMethod(call("exp", sq(x)), "x")).toThrow(
      IntegrationError
    );
  });
});
