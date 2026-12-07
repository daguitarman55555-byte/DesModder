/** These probe current routing limits, not the mathematical results of all 400 tasks. */
import { readMatrixRow } from "../../../src/plugins/vector-rows/matrix";
import { readRow } from "../../../src/plugins/vector-rows/syntax";
import { normalizeODE } from "../../../src/plugins/ode-fields/notation";
const L = String.raw;
test("existing 2x2 matrix route works (negative gap control)", () => {
  expect(readMatrixRow(L`A=\begin{bmatrix}1&0\\0&1\end{bmatrix}`)?.kind).toBe(
    "matrix"
  );
});
test.each([3, 4, 5, 8])(
  "%i-square matrix cannot enter present row route",
  (n) => {
    const body = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? "1" : "0")).join("&")
    ).join("\\\\");
    expect(
      readMatrixRow(`A=\\begin{bmatrix}${body}\\end{bmatrix}`)
    ).toBeUndefined();
  }
);
test("four-component vector lacks the native vector row route", () => {
  expect(
    readRow(L`\overrightarrow{v}=\left\langle1,2,3,4\right\rangle`, 3)?.kind
  ).toBe("unsupported");
});
test("scalar order five is refused rather than misread", () => {
  expect(() => normalizeODE("y'''''=y")).toThrow("1 through 4");
});
test("scalar fourth order still works (negative gap control)", () => {
  expect(normalizeODE("y''''=y")?.order).toBe(4);
});
