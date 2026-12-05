import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals, parseLatex } from "../../../text-mode-core";
import {
  compileExpression,
  compileExpressionTree,
  expandDefinitions,
} from "./equation";
import { serialize, deserialize } from "v8";
const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
test.each([
  String.raw`\sqrt[3]{x}`,
  String.raw`x^{\frac{1}{3}}`,
  String.raw`\sin(x)+y`,
  String.raw`\log_{2}(y)`,
])("worker tree retains native compiler semantics: %s", (latex) => {
  const tree = expandDefinitions(
    parseLatex(cfg, latex),
    new Map(),
    new Set(["x", "y"])
  );
  const cloned = deserialize(serialize(tree));
  const worker = compileExpressionTree(cloned, ["x", "y"]);
  const native = compileExpression(latex, cfg, ["x", "y"]);
  for (const x of [-8, -1, 0, 1, 8])
    expect(worker({ x, y: 2 })).toBe(native({ x, y: 2 }));
});
test("worker compilation preserves degree mode", () => {
  const tree = parseLatex(cfg, String.raw`\sin(x)`);
  expect(compileExpressionTree(tree, ["x"], true)({ x: 90 })).toBeCloseTo(
    1,
    14
  );
});
test("unknown identifiers are refused before tracing", () => {
  expect(() => compileExpressionTree(parseLatex(cfg, "a+x"), ["x"])).toThrow(
    "Define a"
  );
});
