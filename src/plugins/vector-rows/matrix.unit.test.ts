import { describe, expect, test } from "@jest/globals";
import {
  axisLabels,
  inlineDeterminants,
  type Entries,
  describeHessian,
  marchingSquares,
  readDrawn,
  readMatrixRow,
  sliderValues,
  subXY,
  tickStep,
} from "./matrix";
import { validPlacement } from "./placement";

const L = String.raw;

describe("matrix rows", () => {
  test("a 2×2 matrix, with and without x and y inside", () => {
    expect(readMatrixRow(L`A=\begin{bmatrix}1&k\\0&1\end{bmatrix}`)).toEqual({
      kind: "matrix",
      name: "A",
      entries: [
        ["1", "k"],
        ["0", "1"],
      ],
      varies: false,
    });
    const z = readMatrixRow(L`A=\begin{bmatrix}x&-y\\y&x\end{bmatrix}`);
    expect(z).toMatchObject({ kind: "matrix", varies: true });
    // \exp and \max hold an x that is not the variable.
    expect(
      readMatrixRow(
        L`B=\begin{bmatrix}\exp\left(1\right)&0\\0&\max\left(1,2\right)\end{bmatrix}`
      )
    ).toMatchObject({ varies: false });
  });
  test("only 2×2: a vector or a 3×3 is not one", () => {
    expect(readMatrixRow(L`A=\begin{bmatrix}1&2\end{bmatrix}`)).toBeUndefined();
    expect(
      readMatrixRow(L`A=\begin{bmatrix}1&2&3\\4&5&6\\7&8&9\end{bmatrix}`)
    ).toBeUndefined();
  });
  test("J(A), H(f) and products", () => {
    expect(readMatrixRow(L`J\left(A\right)`)).toEqual({
      kind: "jacobian",
      of: "A",
    });
    expect(readMatrixRow(L`H\left(f\right)`)).toEqual({
      kind: "hessian",
      fn: "f",
    });
    expect(readMatrixRow(L`A\overrightarrow{v}`)).toEqual({
      kind: "timesVector",
      A: "A",
      v: "v",
    });
    expect(readMatrixRow(L`B\left(1,1\right)`)).toEqual({
      kind: "timesPoint",
      A: "B",
      p: "1",
      q: "1",
    });
    expect(readMatrixRow("BA")).toEqual({ kind: "product", A: "B", B: "A" });
    expect(readMatrixRow(L`y=x`)).toBeUndefined();
  });
});

describe("what a matrix moves", () => {
  test("y = f(x), x = g(y) and f(x) = …", () => {
    expect(readDrawn(L`y=\sin x`)).toEqual({
      kind: "explicit",
      of: "x",
      body: L`\sin x`,
    });
    expect(readDrawn("x=y^{2}")).toEqual({
      kind: "explicit",
      of: "y",
      body: "y^{2}",
    });
    expect(readDrawn(L`f\left(x\right)=x^{2}`)).toEqual({
      kind: "explicit",
      of: "x",
      body: "x^{2}",
    });
  });
  test("lines are drawn; sliders and definitions are not", () => {
    expect(readDrawn("y=-2")).toEqual({
      kind: "explicit",
      of: "x",
      body: "-2",
    });
    expect(readDrawn("k=1")).toBeUndefined();
    expect(readDrawn(L`\alpha=2`)).toBeUndefined();
    expect(readDrawn("a=b+1")).toBeUndefined();
    expect(readDrawn(L`f\left(x,y\right)=x^{2}+y`)).toBeUndefined();
  });
  test("points, parametric curves and implicit curves", () => {
    expect(readDrawn(L`\left(2,1\right)`)).toEqual({
      kind: "point",
      a: "2",
      b: "1",
    });
    expect(readDrawn(L`\left(2+\cos t,\sin t\right)`)).toEqual({
      kind: "parametric",
      a: L`2+\cos t`,
      b: L`\sin t`,
    });
    expect(readDrawn("x^{2}+y^{2}=4")).toEqual({
      kind: "implicit",
      latex: "x^{2}+y^{2}=4",
    });
    expect(readDrawn(L`\left(x-2\right)^{2}+y^{2}=0.5`)).toEqual({
      kind: "implicit",
      latex: L`\left(x-2\right)^{2}+y^{2}=0.5`,
    });
    expect(readDrawn(L`\left(1,2\right)+\left(3,4\right)`)).toBeUndefined();
  });
  test("x and y swapped at once, not inside names", () => {
    expect(subXY(L`x^{2}+\exp\left(y\right)`, "(Y)", "(X)")).toBe(
      L`(Y)^{2}+\exp\left((X)\right)`
    );
  });
  test("slider values, but never x or y", () => {
    expect(sliderValues(["k=1", "w=-2.5", "y=3", "a=b"])).toEqual({
      k: 1,
      w: -2.5,
    });
  });
});

describe("the bent plane", () => {
  test("ticks 1, 2 or 5 times a power of ten", () => {
    expect(tickStep(1.6)).toBe(2);
    expect(tickStep(0.3)).toBeCloseTo(0.5);
    expect(tickStep(1)).toBe(1);
    expect(tickStep(7)).toBe(10);
  });
  test("one number per spot; a fold shares one, naming its axis", () => {
    const square = (x: number, y: number) => [x * x - y * y, 2 * x * y];
    const labels = axisLabels(square, 2, 4);
    const texts = labels.map((l) => l.text);
    // x = ±2 both land on 4, y = ±2 on −4; ±4 likewise.
    expect(texts).toContain("x = ±2");
    expect(texts).toContain("y = ±2");
    expect(texts).toContain("0");
    // Without a fold every number keeps its own spot.
    const shear = (x: number, y: number) => [x + y, y];
    expect(axisLabels(shear, 1, 2).map((l) => l.text)).toEqual([
      "−2",
      "−2",
      "−1",
      "−1",
      "0",
      "1",
      "1",
      "2",
      "2",
    ]);
  });
  test("a circle traced by marching squares lies on the circle", () => {
    const seg = marchingSquares(
      (x, y) => x * x + y * y - 4,
      { left: -3, right: 3, bottom: -3, top: 3 },
      60
    );
    expect(seg.x1.length).toBeGreaterThan(40);
    for (let i = 0; i < seg.x1.length; i++) {
      expect(Math.hypot(seg.x1[i], seg.y1[i])).toBeCloseTo(2, 1);
      expect(Math.hypot(seg.x2[i], seg.y2[i])).toBeCloseTo(2, 1);
    }
  });
});

describe("the Hessian's line", () => {
  test("minimum, saddle and away from a critical point", () => {
    // f = x³ − 3x + y²: H = [6x 0; 0 2], ∇f = (3x² − 3, 2y).
    expect(describeHessian([6, 0, 2, 0, 0])).toContain("local minimum");
    expect(describeHessian([-6, 0, 2, 0, 0])).toContain("saddle point");
    expect(describeHessian([2.4, 0, 2, -2.5, 1.6])).toBe(
      "at p: λ = 2.4, 2, a bowl: curves up every way"
    );
  });
});

describe("a matrix row's settings", () => {
  test("switched on, with its point p, read back from a saved graph", () => {
    expect(validPlacement({ transform: true, point: [1, 0.6] })).toEqual({
      transform: true,
      point: [1, 0.6],
    });
    expect(validPlacement({ transform: "yes", point: [1, "a"] })).toEqual({});
  });
});

describe("det of a matrix of expressions", () => {
  test("is written out, because Desmos has no matrix of x", () => {
    const m = new Map<string, Entries>([
      [
        "A",
        [
          ["a", "b"],
          ["c", "d"],
        ],
      ],
    ]);
    expect(inlineDeterminants(L`\int\det\left(A\right)dx`, m)).toBe(
      L`\int\left(\left(a\right)\left(d\right)-\left(b\right)\left(c\right)\right)dx`
    );
    expect(inlineDeterminants(L`\det\left(B\right)`, m)).toBe(
      L`\det\left(B\right)`
    );
  });
});
