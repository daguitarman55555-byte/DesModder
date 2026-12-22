import type {
  ChangeSet,
  Evaluator,
  Statement,
} from "../../../symbolic/evaluatorStatements";
import { NativeSwitch } from "./nativeSwitch";

const row = { id: "switch", latex: "n=1" };

function evaluatorWith(statements: Record<string, Statement>) {
  let pending: ChangeSet | null = { statements };
  const evaluator: Evaluator = {
    popChangeSet: () => {
      const change = pending;
      pending = null;
      return change;
    },
    addStatement: (s) => {
      pending = { statements: { ...pending?.statements, [s.id]: s } };
    },
    removeStatement: () => {},
    changeSets: { cumulativeChangeSet: { statements } },
  };
  return evaluator;
}

test("hands the calculator the row as off, and the rest as they are", () => {
  const other = { id: "a", latex: "a=1" };
  const evaluator = evaluatorWith({ switch: row, a: other });
  const native = new NativeSwitch(evaluator, new Map([["switch", "n=0"]]));
  expect(evaluator.popChangeSet()?.statements).toEqual({
    switch: { ...row, latex: "n=0" },
    a: other,
  });
  native.stop();
  // Read again, so the graph's own lines come on without the plugin.
  expect(evaluator.popChangeSet()?.statements?.switch.latex).toBe("n=1");
});

test("leaves a graph without the row, and an unknown evaluator, alone", () => {
  const evaluator = evaluatorWith({ a: { id: "a", latex: "a=1" } });
  const native = new NativeSwitch(evaluator, new Map([["switch", "n=0"]]));
  expect(evaluator.popChangeSet()?.statements).toEqual({
    a: { id: "a", latex: "a=1" },
  });
  native.stop();
  expect(() => new NativeSwitch(undefined, new Map()).stop()).not.toThrow();
});

test("a row is read again only when what stands in for it changes", () => {
  const other = { id: "a", latex: "a=1" };
  const evaluator = evaluatorWith({ switch: row, a: other });
  const native = new NativeSwitch(evaluator, new Map([["switch", "n=0"]]));
  evaluator.popChangeSet();
  native.set(new Map([["switch", "n=0"]]));
  expect(evaluator.popChangeSet()).toBeNull();
  native.set(new Map([["a", "a=2"]]));
  expect(evaluator.popChangeSet()?.statements).toEqual({
    switch: row,
    a: { ...other, latex: "a=2" },
  });
});
