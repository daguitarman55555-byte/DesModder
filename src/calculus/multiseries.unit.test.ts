import { AugBuilders } from "../../text-mode-core";
import { evaluate, type Node } from "../symbolic";
import { prepareForLimit } from "./limitPrepare";
import { limitByExpansionOn } from "./multiseries";
import type { Bound } from "./definite";

// No LaTeX parser under jest: the trees are built by hand.
const { binop, functionCall, id, number } = AugBuilders;
const x = id("x");
const n = id("n");
const k = id("k");
const pow = (a: Node, b: Node) => binop("Exponent", a, b);
const sub = (a: Node, b: Node) => binop("Subtract", a, b);
const add = (a: Node, b: Node) => binop("Add", a, b);
const mul = (a: Node, b: Node) => binop("Multiply", a, b);
const div = (a: Node, b: Node) => binop("Divide", a, b);
const fn = (s: string, a: Node) => functionCall(id(s), a);
const INF: Bound = { kind: "infinite", sign: 1 };
const at = (v: number): Bound => ({
  kind: "finite",
  node: number(v),
  value: v,
});
const repeated = (name: "Sum" | "Product", e: Node): Node => ({
  type: "RepeatedOperator",
  name,
  index: k,
  start: number(1),
  end: n,
  expression: e,
});
const S = (e: Node) => repeated("Sum", e);
const P = (e: Node) => repeated("Product", e);
const factorialN: Node = { type: "Factorial", arg: n };
const tail = sub(div(id("pi"), number(2)), fn("arctan", x));

function value(node: Node, v: string, b: Bound) {
  const found = limitByExpansionOn(node, v, b, "both");
  if (!found) return undefined;
  return found.kind === "finite"
    ? evaluate(found.node, { gamma: 0.5772156649015329 })
    : found.sign * Infinity;
}
const inN = (node: Node) => value(prepareForLimit(node, "n", INF), "n", INF);

describe("limits by asymptotic expansion", () => {
  test.each<[string, Node, string, Bound, number]>([
    ["x(π/2 − arctan x) → 1", mul(x, tail), "x", INF, 1],
    [
      "(π/2 − arctan x)^{1/ln x} → 1/e",
      pow(tail, div(number(1), fn("ln", x))),
      "x",
      INF,
      1 / Math.E,
    ],
    [
      "x² sin(1/x)/sin x → 0, by a bounded term",
      div(mul(pow(x, number(2)), fn("sin", div(number(1), x))), fn("sin", x)),
      "x",
      at(0),
      0,
    ],
    [
      "(cos x)^{1/x²} → e^{−1/2}",
      pow(fn("cos", x), div(number(1), pow(x, number(2)))),
      "x",
      at(0),
      Math.exp(-0.5),
    ],
    [
      "(x − sin x)/(x − tan x) → −1/2",
      div(sub(x, fn("sin", x)), sub(x, fn("tan", x))),
      "x",
      at(0),
      -0.5,
    ],
    [
      "x − x² ln(1 + 1/x) → 1/2",
      sub(
        x,
        mul(pow(x, number(2)), fn("ln", add(number(1), div(number(1), x))))
      ),
      "x",
      INF,
      0.5,
    ],
    [
      "((n+1)/(n−1))ⁿ → e²",
      pow(div(add(n, number(1)), sub(n, number(1))), n),
      "n",
      INF,
      Math.E ** 2,
    ],
    ["ln x / x^{0.1} → 0", div(fn("ln", x), pow(x, number(0.1))), "x", INF, 0],
    [
      "x¹⁰e^{−x} → 0",
      mul(pow(x, number(10)), fn("exp", mul(number(-1), x))),
      "x",
      INF,
      0,
    ],
  ])("%s", (_, node, v, b, want) => {
    expect(value(node, v, b)).toBeCloseTo(want, 12);
  });

  test("sec x − tan x at π/2, a pole of both", () => {
    const half: Bound = {
      kind: "finite",
      node: div(id("pi"), number(2)),
      value: Math.PI / 2,
    };
    expect(value(sub(fn("sec", x), fn("tan", x)), "x", half)).toBe(0);
  });

  test("1/x at 0 has two different sides, so no answer", () => {
    expect(value(div(number(1), x), "x", at(0))).toBeUndefined();
  });

  test("a growing exponential is refused, not guessed", () => {
    expect(
      value(div(fn("exp", x), pow(x, number(5))), "x", INF)
    ).toBeUndefined();
  });
});

describe("sums and products in n, in closed form first", () => {
  test.each<[string, Node, number]>([
    [
      "Riemann sum (1/n)Σk²/n² → 1/3",
      mul(div(number(1), n), S(div(pow(k, number(2)), pow(n, number(2))))),
      1 / 3,
    ],
    [
      "H_n − ln n → γ",
      sub(S(div(number(1), k)), fn("ln", n)),
      0.5772156649015329,
    ],
    [
      "ⁿ√(n!)/n → 1/e",
      div(functionCall(id("nthroot"), factorialN, n), n),
      1 / Math.E,
    ],
    ["Σ 1/(n + k) → ln 2", S(div(number(1), add(n, k))), Math.LN2],
    [
      "n(ζ(2) − Σ 1/k²) → 1",
      mul(
        n,
        sub(
          div(pow(id("pi"), number(2)), number(6)),
          S(div(number(1), pow(k, number(2))))
        )
      ),
      1,
    ],
    [
      "ln n! − (n ln n − n + ½ ln n) → ½ ln 2π",
      sub(
        S(fn("ln", k)),
        add(sub(mul(n, fn("ln", n)), n), div(fn("ln", n), number(2)))
      ),
      0.5 * Math.log(2 * Math.PI),
    ],
    ["∏(1 + 1/k)/n → 1", div(P(add(number(1), div(number(1), k))), n), 1],
    [
      "Σ 1/(k(k+1)) → 1, telescoping by partial fractions",
      S(div(number(1), mul(k, add(k, number(1))))),
      1,
    ],
  ])("%s", (_, node, want) => {
    expect(inN(node)).toBeCloseTo(want, 12);
  });

  test("γ stays γ, not a decimal", () => {
    const found = limitByExpansionOn(
      prepareForLimit(sub(S(div(number(1), k)), fn("ln", n)), "n", INF),
      "n",
      INF,
      "both"
    );
    expect(found?.kind).toBe("finite");
    if (found?.kind === "finite")
      expect(JSON.stringify(found.node)).toContain('"gamma"');
  });
});

describe("letters stay letters", () => {
  const a = id("a");
  const b = id("b");
  const at1: Bound = { kind: "finite", node: number(1), value: 1 };
  const atLetters = (
    node: Node,
    v: string,
    bound: Bound,
    ref: (a: number, b: number) => number
  ) => {
    const found = limitByExpansionOn(node, v, bound, "both");
    expect(found?.kind).toBe("finite");
    if (found?.kind !== "finite") return;
    for (const [av, bv] of [
      [1.5, 2.5],
      [3.2, 1.7],
    ])
      expect(evaluate(found.node, { a: av, b: bv })).toBeCloseTo(
        ref(av, bv),
        10
      );
  };
  test("(aˣ − bˣ)/x → ln a − ln b", () =>
    atLetters(
      div(sub(pow(a, x), pow(b, x)), x),
      "x",
      at(0),
      (av, bv) => Math.log(av) - Math.log(bv)
    ));
  test("sin(ax)/sin(bx) → a/b", () =>
    atLetters(
      div(fn("sin", mul(a, x)), fn("sin", mul(b, x))),
      "x",
      at(0),
      (av, bv) => av / bv
    ));
  test("(xᵃ − 1)/(x − 1) → a", () =>
    atLetters(
      div(sub(pow(x, a), number(1)), sub(x, number(1))),
      "x",
      at1,
      (av) => av
    ));
});
