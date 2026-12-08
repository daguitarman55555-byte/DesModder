import {
  definitionsOf,
  differentiatesBack,
  forDesmos,
  readCalculusRow,
} from "./calculus";
import { integrateWithMethod } from "../../calculus/integrate";
import { AugBuilders } from "../../../text-mode-core";

// Working rows out needs Desmos's parser: docs/mockups/vector-rows/calculus-live.cjs.
test("ln|u| plotted as ln(|u|), which Desmos accepts", () => {
  expect(forDesmos(String.raw`\ln\left|x\right|-\ln\left|x+1\right|`)).toBe(
    String.raw`\ln\left(\left|x\right|\right)-\ln\left(\left|x+1\right|\right)`
  );
});

test("operatorname{ln} in bars too: ODE Fields writes it that way", () => {
  expect(
    forDesmos(
      String.raw`\sqrt{\left(1+2\operatorname{ln}\left|x\right|\right)x^{2}}`
    )
  ).toBe(
    String.raw`\sqrt{\left(1+2\operatorname{ln}\left(\left|x\right|\right)\right)x^{2}}`
  );
  // Already bracketed, or not a log: left alone.
  const done = String.raw`\ln\left(\left|x\right|\right)+\left|x\right|`;
  expect(forDesmos(done)).toBe(done);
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

describe("reading integrals", () => {
  test("empty bound boxes, or none", () => {
    expect(readCalculusRow(String.raw`\int_{ }^{ }x\cos xdx`)).toEqual({
      kind: "integral",
      body: String.raw`x\cos x`,
      layers: [{ variable: "x" }],
    });
    expect(readCalculusRow(String.raw`\int e^{-t}t\ dt`)).toEqual({
      kind: "integral",
      body: "e^{-t}t",
      layers: [{ variable: "t" }],
    });
  });

  test("with bounds", () => {
    expect(readCalculusRow(String.raw`\int_{0}^{1}x^{2}dx`)).toEqual({
      kind: "integral",
      body: "x^{2}",
      layers: [{ variable: "x", lower: "0", upper: "1" }],
    });
  });

  test("nested: the ∫ signs outermost first, the differentials innermost first", () => {
    expect(readCalculusRow(String.raw`\int_{0}^{1}\int_{0}^{x}xydydx`)).toEqual(
      {
        kind: "integral",
        body: "xy",
        layers: [
          { variable: "y", lower: "0", upper: "x" },
          { variable: "x", lower: "0", upper: "1" },
        ],
      }
    );
    expect(
      readCalculusRow(String.raw`\int_{ }^{ }\int_{ }^{ }xy\ dx\ dy`)
    ).toMatchObject({ layers: [{ variable: "x" }, { variable: "y" }] });
  });

  test("not an integral of anything", () => {
    expect(readCalculusRow(String.raw`\int_{ }^{ }dx`)).toBeUndefined();
    expect(readCalculusRow(String.raw`\int_{0}^{ }xdx`)).toBeUndefined();
    expect(readCalculusRow(String.raw`\int\int xdx`)).toBeUndefined();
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

test("a right antiderivative near a pole is not read as wrong", () => {
  // dailyintegral, medium, 2026-12-07: (1 − tan x)/(1 − sin x) is 6·10⁻⁴
  // from a pole at x = −230.9, one of the check points.
  const { binop, functionCall, id, number } = AugBuilders;
  const x = id("x");
  const f = binop(
    "Divide",
    binop("Subtract", number(1), functionCall(id("tan"), x)),
    binop("Subtract", number(1), functionCall(id("sin"), x))
  );
  const F = integrateWithMethod(f, "x").value;
  expect(differentiatesBack(F, f, "x")).toBe("agree");
  expect(differentiatesBack(functionCall(id("sin"), x), f, "x")).toBe(
    "disagree"
  );
});

describe("reading limit rows", () => {
  test("lim typed as a name, at a point, from a side, at infinity", () => {
    expect(
      readCalculusRow(
        String.raw`\operatorname{lim}_{x\to0}\frac{\sin\left(3x\right)}{x}`
      )
    ).toEqual({
      kind: "limit",
      variable: "x",
      to: "0",
      side: "both",
      body: String.raw`\frac{\sin\left(3x\right)}{x}`,
    });
    expect(
      readCalculusRow(String.raw`\lim_{x\to0^{+}}x\ln\left(x\right)`)
    ).toMatchObject({ to: "0", side: "right" });
    expect(readCalculusRow(String.raw`\lim_{t\to1^-}t`)).toMatchObject({
      variable: "t",
      to: "1",
      side: "left",
    });
    expect(
      readCalculusRow(String.raw`\operatorname{lim}_{n\to-\infty}e^{n}`)
    ).toMatchObject({ to: String.raw`-\infty`, side: "both" });
  });

  test("not a limit without where it goes, or without a body", () => {
    expect(
      readCalculusRow(String.raw`\operatorname{lim}_{x}x`)
    ).toBeUndefined();
    expect(readCalculusRow(String.raw`\lim_{x\to0}`)).toBeUndefined();
  });
});

test("I(t) = ∫ between bounds is read, and a ∫ without bounds is not", () => {
  expect(
    readCalculusRow(
      String.raw`I\left(t\right)=\int_{0}^{1}\frac{x^{t}-1}{\ln\left(x\right)}dx`
    )
  ).toMatchObject({
    kind: "integral",
    layers: [{ variable: "x", lower: "0", upper: "1" }],
    defines: { fn: "I", variable: "t" },
  });
  expect(
    readCalculusRow(String.raw`F\left(t\right)=\int_{ }^{ }x^{t}dx`)
  ).toBeUndefined();
});
