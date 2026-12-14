import { fromSympyTree, toSympyTree } from "./sympy";
import type { SympyTree } from "./protocol";
import { differentiatesBack } from "../plugins/vector-rows/calculus";
import { binop, call, evaluate, id, number } from "../symbolic";

const x = id("x");

describe("trees to SymPy", () => {
  test("numbers exactly as typed, quotients as powers", () => {
    expect(toSympyTree(binop("Divide", number(0.1), x))).toEqual([
      "*",
      ["n", "0.1"],
      ["^", ["s", "x"], ["n", "-1"]],
    ]);
  });

  test("calls keep the extension's names; cas.py maps them", () => {
    expect(toSympyTree(call("arctan", x))).toEqual(["f", "arctan", ["s", "x"]]);
  });

  test("what SymPy is not sent: an exponent written 1e-9", () => {
    expect(toSympyTree(number(1e-9))).toBeUndefined();
  });
});

describe("SymPy's answers as trees", () => {
  // SymPy's ∫ x arctan(x)² dx, as the worker sent it (2026-12-14).
  const answer: SympyTree = [
    "+",
    ["*", ["n", "1/2"], ["^", ["f", "arctan", ["s", "x"]], ["n", "2"]]],
    [
      "*",
      ["n", "1/2"],
      ["f", "ln", ["+", ["n", "1"], ["^", ["s", "x"], ["n", "2"]]]],
    ],
    [
      "*",
      ["n", "1/2"],
      ["^", ["s", "x"], ["n", "2"]],
      ["^", ["f", "arctan", ["s", "x"]], ["n", "2"]],
    ],
    ["*", ["n", "-1"], ["s", "x"], ["f", "arctan", ["s", "x"]]],
  ];
  const integrand = binop(
    "Multiply",
    x,
    binop("Exponent", call("arctan", x), number(2))
  );

  test("evaluate as SymPy meant them", () => {
    const F = fromSympyTree(answer);
    const at = 0.7;
    const expected =
      Math.atan(at) ** 2 / 2 +
      Math.log(1 + at * at) / 2 +
      (at * at * Math.atan(at) ** 2) / 2 -
      at * Math.atan(at);
    expect(evaluate(F, { x: at })).toBeCloseTo(expected, 12);
  });

  test("a right answer passes the check, a wrong one does not", () => {
    expect(differentiatesBack(fromSympyTree(answer), integrand, "x")).toBe(
      "agree"
    );
    const wrong: SympyTree = [...answer.slice(0, 4)] as SympyTree;
    expect(differentiatesBack(fromSympyTree(wrong), integrand, "x")).toBe(
      "disagree"
    );
  });

  test("x^(-2) reads as 1/x², a negative term as a difference", () => {
    const F = fromSympyTree([
      "+",
      ["s", "x"],
      ["*", ["n", "-3"], ["^", ["s", "x"], ["n", "-2"]]],
    ]);
    expect(F).toMatchObject({ type: "BinaryOperator", name: "Subtract" });
    expect(evaluate(F, { x: 2 })).toBeCloseTo(2 - 3 / 4, 14);
  });

  test("rationals, and a negative one", () => {
    expect(evaluate(fromSympyTree(["n", "-7/4"]), {})).toBe(-1.75);
  });
});
