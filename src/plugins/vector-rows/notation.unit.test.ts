// What is worked out (∂f/∂x = 2xy, ∇²f = 0 …) needs Desmos's parser and is
// checked live: docs/mockups/vector-rows/notation-live.cjs. Typing the
// symbols is the shared notation's: src/symbolic/operatorTyping.unit.test.ts.
import { arrowAfterNabla, readNablaRow, scalarDefinitions } from "./notation";

const L = String.raw;

describe("readNablaRow", () => {
  test.each([
    [L`\frac{∂f}{∂x}`, { kind: "partial", fn: "f", by: ["x"] }],
    // As typed: "/" took only the f.
    [L`∂\frac{f}{∂x}`, { kind: "partial", fn: "f", by: ["x"] }],
    [L`\frac{∂^{2}f}{∂x^{2}}`, { kind: "partial", fn: "f", by: ["x", "x"] }],
    [L`\frac{∂^{2}f}{∂x∂y}`, { kind: "partial", fn: "f", by: ["y", "x"] }],
    [
      L`\frac{∂}{∂y}\sin\left(xy\right)`,
      { kind: "partialOf", by: "y", body: L`\sin\left(xy\right)` },
    ],
    ["∇f", { kind: "gradient", fn: "f" }],
    ["∇^{2}g", { kind: "laplacian", fn: "g" }],
    [L`∇\cdot\overrightarrow{F}`, { kind: "divergence", field: "F" }],
    [L`∇\cdot F`, { kind: "divergence", field: "F" }],
    [L`∇\times\overrightarrow{F}`, { kind: "curl", field: "F" }],
    ["∇", { kind: "unknown" }],
  ])("%s", (latex, row) => expect(readNablaRow(latex)).toEqual(row));

  test("rows without ∂ or ∇ are not read", () =>
    expect(readNablaRow(L`\frac{df}{dx}`)).toBeUndefined());
});

test("functions of several letters are found", () =>
  expect([
    ...scalarDefinitions([
      L`f\left(x,y\right)=x^{2}y`,
      L`g\left(t\right)=t`,
      "h=3",
    ]),
  ]).toEqual([
    ["f", { vars: ["x", "y"], body: "x^{2}y" }],
    ["g", { vars: ["t"], body: "t" }],
  ]));

test("the field after ∇· and ∇× gets its arrow", () => {
  expect(arrowAfterNabla(L`∇\cdot F`)).toBe(L`∇\cdot \overrightarrow{F}`);
  expect(arrowAfterNabla(L`∇\times F`)).toBe(L`∇\times \overrightarrow{F}`);
  expect(arrowAfterNabla(L`∇\cdot\overrightarrow{F}`)).toBe(
    L`∇\cdot\overrightarrow{F}`
  );
  expect(arrowAfterNabla(L`∇\cdot Fx`)).toBe(L`∇\cdot Fx`);
});
