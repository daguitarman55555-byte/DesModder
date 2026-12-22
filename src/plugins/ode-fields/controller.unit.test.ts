import "../../tests/run_calc_for_tests";
import ODEFields from ".";
import type DSM from "#DSM";
import type { Calc } from "#globals";
import { config } from "./config";
import { STAND_IN } from "./evaluator-bridge";
jest.mock("./style.less", () => ({}));

test("native expression edits draw without opening settings; lifecycle restores sources", () => {
  jest.useFakeTimers();
  const realCalc = window.Desmos.GraphingCalculator(
    document.getElementById("graph-container")!
  ) as Calc;
  const rows = [
    { type: "expression", id: "ode", latex: "y'=ax-y", color: "#2d70b3" },
    { type: "expression", id: "ic", latex: "y(0)=1", color: "#c74440" },
    { type: "expression", id: "a", latex: "a=1", color: "#000000" },
  ];
  document.body.innerHTML =
    '<div class="dcg-expressionitem" expr-id="ode"></div><div class="dcg-expressionitem" expr-id="ic"></div><div><canvas class="dcg-graph-inner"></canvas></div>';
  Object.defineProperty(HTMLCanvasElement.prototype, "clientWidth", {
    configurable: true,
    get: () => 600,
  });
  Object.defineProperty(HTMLCanvasElement.prototype, "clientHeight", {
    configurable: true,
    get: () => 400,
  });
  const context = new Proxy({}, { get: () => jest.fn(), set: () => true });
  HTMLCanvasElement.prototype.getContext = (() =>
    context) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  const statements = Object.fromEntries(rows.map((r) => [r.id, { ...r }]));
  const original = () => ({ statements });
  const evaluator = {
    popChangeSet: original,
    addStatement: jest.fn(),
    changeSets: { cumulativeChangeSet: { statements } },
  };
  const unsubscribe = jest.fn();
  const cc = {
    getMathquillConfig: realCalc.controller.getMathquillConfig.bind(
      realCalc.controller
    ),
    is3dProduct: () => false,
    getViewState: () => ({ xAxisScale: "linear", yAxisScale: "linear" }),
    evaluator,
    getAllItemModels: () => rows,
    subscribeToChanges: () => unsubscribe,
    showToast: jest.fn(),
    updateViews: jest.fn(),
  };
  const fakeCalc = {
    controller: cc,
    settings: { degreeMode: false },
    getExpressions: () => rows,
    graphpaperBounds: {
      mathCoordinates: { left: -5, right: 5, bottom: -4, top: 4 },
    },
    observe: jest.fn(),
    unobserve: jest.fn(),
  };
  const settings = Object.fromEntries(config.map((c) => [c.key, c.default]));
  const plugin = new ODEFields(
    { calc: fakeCalc } as unknown as DSM,
    settings as unknown as ODEFields["settings"]
  );
  plugin.afterEnable();
  jest.advanceTimersByTime(100);
  expect(plugin.diagnostics.fields).toBe(1);
  expect(plugin.diagnostics.segments).toBeGreaterThan(100);
  expect(plugin.diagnostics.curves).toBe(1);
  rows[0].latex = "y''=-y";
  rows[2].latex = "a=0";
  rows.push({
    type: "expression",
    id: "initial-derivative",
    latex: "y'(a)=0",
    color: "#c74440",
  });
  plugin.afterHandleDispatchedAction();
  jest.advanceTimersByTime(100);
  expect(plugin.diagnostics.fields).toBe(1);
  expect(plugin.diagnostics.curves).toBe(1);
  expect(plugin.diagnostics.segments).toBe(0);
  rows.pop();
  rows[0].latex = "y'=ax-y";
  rows[2].latex = "a=1";
  plugin.afterHandleDispatchedAction();
  jest.advanceTimersByTime(100);
  // Diagnostics are on the row's action buttons now, not added to its DOM.
  expect(plugin.statusText(rows[0].id)).toContain("ODE");
  expect(document.querySelector(".dsm-ode-status")).toBeNull();
  expect(evaluator.popChangeSet().statements.ic.latex).toBe(STAND_IN);
  expect(rows[1].latex).toBe("y(0)=1");
  // A slider change and an ODE edit work with no panel ever mounted.
  rows[2].latex = "a=2";
  rows[0].latex = "y'=a-y";
  plugin.afterHandleDispatchedAction();
  jest.advanceTimersByTime(100);
  expect(plugin.diagnostics.fields).toBe(1);
  expect(plugin.diagnostics.curves).toBe(1);
  // Turning a row back into ordinary math removes ODE ownership.
  rows[0].latex = "y=x^2";
  plugin.afterHandleDispatchedAction();
  jest.advanceTimersByTime(100);
  expect(document.querySelector(".dsm-ode-canvas")).toBeNull();
  expect(evaluator.popChangeSet().statements.ic.latex).toBe("y(0)=1");
  plugin.afterDisable();
  expect(unsubscribe).toHaveBeenCalled();
  expect(evaluator.popChangeSet).toBe(original);
  expect(fakeCalc.unobserve).toHaveBeenCalledWith("graphpaperBounds.odeFields");
  jest.useRealTimers();
});
