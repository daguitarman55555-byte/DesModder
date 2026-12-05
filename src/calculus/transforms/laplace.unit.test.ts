/**
 * Every exact transform here is checked twice: against the answer a table
 * prints, and against the transform computed numerically from its defining
 * integral, which is the check that would notice a wrong table entry.
 */
import "../../tests/run_calc_for_tests";
import {
  buildConfig,
  buildConfigFromGlobals,
  parseLatex,
} from "../../../text-mode-core";
import { evaluate, toLatex, type Node } from "../../symbolic";
import { inverseLaplace, laplace } from "./laplace";
import { halfLine, talbot, cevaluate, c, besselJ } from "./numeric";

const calc = window.Desmos.GraphingCalculator(document.createElement("div"));
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const parse = (latex: string) => parseLatex(cfg, latex);
const emitCfg = buildConfig({
  commandNames:
    "sin cos tan sec csc cot ln log exp sqrt sinh cosh tanh arcsin arccos arctan",
});
const emit = (node: Node) => toLatex(emitCfg, node);

function numericLaplace(f: Node, s: number, breaks: number[] = []) {
  return halfLine((t) => evaluate(f, { t }) * Math.exp(-s * t), breaks);
}

const forward: [string, string, number[]][] = [
  ["1", String.raw`\frac{1}{s}`, []],
  ["t^{2}", String.raw`\frac{2}{s^{3}}`, []],
  [String.raw`e^{-3t}`, String.raw`\frac{1}{s+3}`, []],
  [String.raw`\sin\left(2t\right)`, String.raw`\frac{2}{s^{2}+4}`, []],
  [String.raw`\cos\left(2t\right)`, String.raw`\frac{s}{s^{2}+4}`, []],
  [String.raw`te^{-t}`, String.raw`\frac{1}{\left(s+1\right)^{2}}`, []],
  [
    String.raw`e^{-t}\sin\left(3t\right)`,
    String.raw`\frac{3}{s^{2}+2s+10}`,
    [],
  ],
  [
    String.raw`t\sin\left(t\right)`,
    String.raw`\frac{2s}{\left(s^{2}+1\right)^{2}}`,
    [],
  ],
  [
    String.raw`\sinh\left(2t\right)`,
    String.raw`\frac{2}{\left(s-2\right)\left(s+2\right)}`,
    [],
  ],
  [
    String.raw`\sin\left(t\right)^{2}`,
    String.raw`\frac{2}{s\left(s^{2}+4\right)}`,
    [],
  ],
  [String.raw`\cos\left(t+1\right)`, "", []],
  [String.raw`\sqrt{t}`, "", []],
  [String.raw`\frac{\sin\left(t\right)}{t}`, "", []],
  [String.raw`\left\{t>2:1,0\right\}`, "", [2]],
  [String.raw`\left\{1<t<3:t,0\right\}`, "", [1, 3]],
  [String.raw`e^{-t^{2}}`, "", []],
];

describe("Laplace transform", () => {
  test.each(forward)("L{%s}", (f, expected, breaks) => {
    const node = parse(f);
    const result = laplace(node, "t", "s");
    if (expected) expect(emit(result.node)).toBe(expected);
    const edge = Math.max(0, result.abscissa ?? 0);
    for (const s of [0.7, 1.3, 2.9].map((x) => x + edge)) {
      const exact = evaluate(result.node, { s });
      expect(exact).toBeCloseTo(numericLaplace(node, s, breaks), 7);
    }
  });

  test("letters stay letters", () => {
    const result = laplace(
      parse(String.raw`e^{at}\sin\left(bt\right)`),
      "t",
      "s"
    );
    for (const [a, b, s] of [
      [0.5, 2, 3],
      [-1, 1.5, 0.5],
    ])
      expect(evaluate(result.node, { a, b, s })).toBeCloseTo(
        b / ((s - a) ** 2 + b ** 2),
        10
      );
  });
});

const inverse: [string, string][] = [
  [String.raw`\frac{1}{s+3}`, String.raw`e^{-3t}`],
  [String.raw`\frac{2}{s^{2}+4}`, String.raw`\sin\left(2t\right)`],
  [String.raw`\frac{1}{\left(s+1\right)\left(s+2\right)}`, ""],
  [String.raw`\frac{s+1}{s^{2}+2s+5}`, ""],
  [String.raw`\frac{1}{s^{2}\left(s+1\right)}`, ""],
  [String.raw`\frac{1}{\left(s^{2}+1\right)^{2}}`, ""],
  [String.raw`\frac{1}{s^{2}-2}`, ""],
  [String.raw`\frac{1}{s^{4}+4}`, ""],
  [String.raw`\frac{1}{\sqrt{s}}`, ""],
];

describe("inverse Laplace transform", () => {
  test.each(inverse)("L⁻¹{%s}", (F, expected) => {
    const node = parse(F);
    const result = inverseLaplace(node, "s", "t");
    if (expected) expect(emit(result.node)).toBe(expected);
    for (const t of [0.4, 1.1, 2.6, 3.3]) {
      const numeric = talbot((s) => cevaluate(node, { s }), t);
      expect(evaluate(result.node, { t })).toBeCloseTo(numeric, 5);
    }
  });

  test("forward then back is the identity", () => {
    const f = parse(String.raw`t^{2}e^{-t}\cos\left(2t\right)+3`);
    const back = inverseLaplace(laplace(f, "t", "s").node, "s", "t");
    for (const t of [0.3, 1, 2.2])
      expect(evaluate(back.node, { t })).toBeCloseTo(evaluate(f, { t }), 9);
  });
});

test("J0 from its transform", () => {
  const result = inverseLaplace(
    parse(String.raw`\frac{1}{\sqrt{s^{2}+1}}`),
    "s",
    "t"
  );
  for (const t of [0.4, 2.5])
    expect(evaluate(result.node, { t })).toBeCloseTo(besselJ(0, t), 10);
});

test("a delay becomes a step", () => {
  const result = inverseLaplace(
    parse(String.raw`\frac{e^{-2s}}{s^{2}}`),
    "s",
    "t"
  );
  expect(evaluate(result.node, { t: 1 })).toBe(0);
  expect(evaluate(result.node, { t: 3.5 })).toBeCloseTo(1.5, 12);
});

test("complex evaluator", () => {
  const z = cevaluate(parse("s^{2}+1"), { s: c(0, 1) });
  expect(z.re).toBeCloseTo(0, 12);
});
