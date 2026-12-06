import { EvaluatorBridge, STAND_IN, type Evaluator } from "./evaluator-bridge";

test("outgoing ODE and IC statements are masked without modifying saved input", () => {
  const statements = {
    ode: { id: "ode", latex: "y'=x-y", shouldGraph: true },
    initial: { id: "initial", latex: "y(1)=2" },
    normal: { id: "normal", latex: "y=x^2" },
  };
  const original = jest.fn(() => ({ statements }));
  const addStatement = jest.fn();
  const evaluator: Evaluator = {
    popChangeSet: original,
    addStatement,
    changeSets: { cumulativeChangeSet: { statements } },
  };
  const refresh = jest.fn();
  const bridge = new EvaluatorBridge(
    evaluator,
    (id) => id !== "normal",
    refresh
  );
  const outgoing = evaluator.popChangeSet()!;
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(outgoing.statements!.ode.latex).toBe(STAND_IN);
  expect(outgoing.statements!.initial.latex).toBe(STAND_IN);
  expect(outgoing.statements!.normal).toBe(statements.normal);
  expect(statements.ode.latex).toBe("y'=x-y");
  expect(statements.initial.latex).toBe("y(1)=2");
  bridge.stop(["ode", "initial"]);
  expect(evaluator.popChangeSet).toBe(original);
  expect(addStatement).toHaveBeenCalledWith(statements.initial);
  expect(evaluator.popChangeSet()!.statements!.ode.latex).toBe("y'=x-y");
});

test("a later evaluator wrapper remains intact when ODE Fields is disabled", () => {
  const evaluator: Evaluator = {
    popChangeSet: () => ({ statements: { a: { id: "a", latex: "y'=1" } } }),
    addStatement: jest.fn(),
    changeSets: {},
  };
  const bridge = new EvaluatorBridge(
    evaluator,
    () => true,
    () => {}
  );
  const inner = evaluator.popChangeSet;
  const outer = () => inner.call(evaluator);
  evaluator.popChangeSet = outer;
  bridge.stop([]);
  expect(evaluator.popChangeSet).toBe(outer);
  expect(evaluator.popChangeSet()!.statements!.a.latex).toBe("y'=1");
});
