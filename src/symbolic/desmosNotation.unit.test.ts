import { hasNotation, matrixNames, toDesmosNotation } from "./desmosNotation";

test.each([
  ["y=⌊x⌋", String.raw`y=\operatorname{floor}\left(x\right)`],
  [
    String.raw`y=⌈\frac{x}{2}⌉`,
    String.raw`y=\operatorname{ceil}\left(\frac{x}{2}\right)`,
  ],
  [
    "⌊⌈x⌉+1⌋",
    String.raw`\operatorname{floor}\left(\operatorname{ceil}\left(x\right)+1\right)`,
  ],
  [String.raw`\binom{5}{2}`, String.raw`\operatorname{nCr}\left(5,2\right)`],
  [
    String.raw`\binom{n+1}{\binom{3}{1}}`,
    String.raw`\operatorname{nCr}\left(n+1,\operatorname{nCr}\left(3,1\right)\right)`,
  ],
  // Unbalanced, as while typing: left for Desmos to report.
  ["y=⌊x", "y=⌊x"],
  ["y=x^{2}", "y=x^{2}"],
])("%s is read as %s", (row, desmos) => {
  expect(toDesmosNotation(row)).toBe(desmos);
});

test("Aᵀ is a transpose only when A is a matrix", () => {
  const matrices = matrixNames([
    String.raw`A=\begin{bmatrix}1&2\\3&4\end{bmatrix}`,
    "B=3",
  ]);
  expect([...matrices]).toEqual(["A"]);
  expect(toDesmosNotation("A^{T}", matrices)).toBe(
    String.raw`\operatorname{transpose}\left(A\right)`
  );
  expect(toDesmosNotation("B^{T}", matrices)).toBe("B^{T}");
  expect(hasNotation("B^{T}", matrices)).toBe(false);
});

test("a defined T makes ^T a power again", () => {
  const matrices = matrixNames([
    String.raw`A=\begin{bmatrix}1&2\\3&4\end{bmatrix}`,
    "T=2",
  ]);
  expect(toDesmosNotation("A^{T}", matrices)).toBe("A^{T}");
});

describe("incomplete gamma, typed as the textbook writes it", () => {
  test("two arguments are the incomplete functions", () => {
    expect(toDesmosNotation(String.raw`\Gamma\left(a,x\right)`)).toBe(
      String.raw`\Gamma_{inc}\left(a,x\right)`
    );
    expect(
      toDesmosNotation(String.raw`\gamma\left(\frac{1}{2},x^{2}\right)+1`)
    ).toBe(String.raw`\gamma_{inc}\left(\frac{1}{2},x^{2}\right)+1`);
  });

  test("one argument is the gamma function; a comma inside stays inside", () => {
    const one = String.raw`\Gamma\left(z\right)+\Gamma\left(\max\left(1,2\right)\right)`;
    expect(toDesmosNotation(one)).toBe(one);
  });
});
