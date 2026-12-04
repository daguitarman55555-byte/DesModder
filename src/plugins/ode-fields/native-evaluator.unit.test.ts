import "../../tests/run_calc_for_tests";
import type { Calc } from "#globals";
import { EvaluatorBridge, type Evaluator } from "./evaluator-bridge";
import { serialize, deserialize } from "v8";

test("native evaluator accepts masked rows while preserving the calculator state", async () => {
  // jsdom lacks this browser primitive; v8 preserves numeric values, maps and
  // typed arrays rather than using a lossy JSON clone for worker messages.
  globalThis.structuredClone = <T>(value: T): T =>
    deserialize(serialize(value));
  const telemetry = jest
    .spyOn(XMLHttpRequest.prototype, "send")
    .mockImplementation(() => {});
  const calc = window.Desmos.GraphingCalculator(
    document.getElementById("graph-container")!
  ) as Calc;
  const evaluator = calc.controller.evaluator as unknown as Evaluator;
  const bridge = new EvaluatorBridge(
    evaluator,
    (id) => id === "ode-native" || id === "ic-native",
    () => {}
  );
  calc.setExpressions([
    { id: "ode-native", latex: "y'=x-y" },
    { id: "ic-native", latex: "y(1)=2" },
  ]);
  await new Promise<void>((resolve) =>
    calc.controller.evaluator.notifyWhenSynced(resolve)
  );
  const model = calc.controller.getItemModel("ic-native");
  expect(model?.type).toBe("expression");
  if (model?.type !== "expression") throw Error("Missing expression");
  expect(model.formula).toBeDefined();
  expect(model.error).toBeFalsy();
  expect(calc.getExpressions().find((e) => e.id === "ic-native")).toMatchObject(
    { latex: "y(1)=2" }
  );
  bridge.stop(["ode-native", "ic-native"]);
  await new Promise<void>((resolve) =>
    calc.controller.evaluator.notifyWhenSynced(resolve)
  );
  expect(
    calc.getExpressions().find((e) => e.id === "ode-native")
  ).toMatchObject({ latex: "y'=x-y" });
  calc.destroy();
  telemetry.mockRestore();
}, 15000);
