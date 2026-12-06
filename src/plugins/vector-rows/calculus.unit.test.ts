import { definitionsOf, forDesmos, readCalculusRow } from "./calculus";

test("ln|u| plotted as ln(|u|), which Desmos accepts", () => {
  expect(forDesmos(String.raw`\ln\left|x\right|-\ln\left|x+1\right|`)).toBe(
    String.raw`\ln\left(\left|x\right|\right)-\ln\left(\left|x+1\right|\right)`
  );
});

describe("reading derivative rows", () => {
  test("f′(x) and f″(x), which Desmos draws itself", () => {
    expect(readCalculusRow(String.raw`f'\left(x\right)`)).toEqual({
      kind: "derivative",
      fn: "f",
      order: 1,
      native: true,
    });
    expect(readCalculusRow(String.raw`g_{1}''\left(x\right)`)).toEqual({
      kind: "derivative",
      fn: "g_{1}",
      order: 2,
      native: true,
    });
  });

  test("d/dx f(x), drawn by Desmos", () => {
    expect(
      readCalculusRow(String.raw`\frac{d}{dx}f\left(x\right)`)
    ).toMatchObject({ kind: "derivative", fn: "f", native: true });
  });

  test("df/dx and d²f/dx², which Desmos refuses alone", () => {
    expect(readCalculusRow(String.raw`\frac{df}{dx}`)).toEqual({
      kind: "derivative",
      fn: "f",
      order: 1,
      native: false,
    });
    expect(readCalculusRow(String.raw`\frac{d^{2}f}{dx^{2}}`)).toMatchObject({
      order: 2,
      native: false,
    });
  });

  test("d/dx of an expression", () => {
    expect(
      readCalculusRow(String.raw`\frac{d}{dx}\left(x^{2}\sin x\right)`)
    ).toEqual({
      kind: "derivativeOf",
      body: String.raw`\left(x^{2}\sin x\right)`,
    });
  });
});

describe("reading unbounded integrals", () => {
  test("empty bound boxes, or none", () => {
    expect(readCalculusRow(String.raw`\int_{ }^{ }x\cos xdx`)).toEqual({
      kind: "antiderivative",
      integrand: String.raw`x\cos x`,
      variable: "x",
    });
    expect(readCalculusRow(String.raw`\int e^{-t}t\ dt`)).toEqual({
      kind: "antiderivative",
      integrand: "e^{-t}t",
      variable: "t",
    });
  });

  test("an integral with bounds is Desmos's own", () => {
    expect(readCalculusRow(String.raw`\int_{0}^{1}xdx`)).toBeUndefined();
    expect(readCalculusRow(String.raw`\int_{ }^{ }dx`)).toBeUndefined();
  });

  test("other rows are not read", () => {
    expect(readCalculusRow(String.raw`y=x^{2}`)).toBeUndefined();
    expect(readCalculusRow(String.raw`f\left(x\right)=x`)).toBeUndefined();
  });
});

test("the graph's functions, by name", () => {
  const defs = definitionsOf([
    String.raw`f\left(x\right)=x^{2}`,
    String.raw`g\left(t\right)=\sin t`,
    "a=2",
  ]);
  expect(defs.get("f")).toEqual({ variable: "x", body: "x^{2}" });
  expect(defs.get("g")).toEqual({ variable: "t", body: String.raw`\sin t` });
  expect(defs.has("a")).toBe(false);
});
