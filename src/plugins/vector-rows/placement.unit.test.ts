import {
  arrowStyleOf,
  attachedVector,
  curveOfRow,
  dragStep,
  numberLatex,
  roundTo,
  tailLatex,
  validPlacement,
} from "./placement";

describe("placement read back", () => {
  test("keeps only what makes sense", () => {
    expect(validPlacement(undefined)).toEqual({});
    expect(
      validPlacement({ tail: [1, 2], direction: "tangent", length: "unit" })
    ).toEqual({ tail: [1, 2], direction: "tangent", length: "unit" });
    expect(
      validPlacement({ tail: [1, "x"], on: "3", direction: "sideways" })
    ).toEqual({});
    expect(validPlacement({ on: "3", at: 1.5 })).toEqual({ on: "3", at: 1.5 });
  });

  test("a field's arrows: direction only and row colour unless saved", () => {
    expect(arrowStyleOf(validPlacement({}))).toEqual({
      length: "direction",
      color: "row",
      opacity: "solid",
    });
    const saved = validPlacement({
      arrowLength: "magnitude",
      arrowColor: "direction",
      arrowOpacity: "magnitude",
    });
    expect(arrowStyleOf(saved)).toEqual({
      length: "magnitude",
      color: "direction",
      opacity: "magnitude",
    });
    expect(
      validPlacement({ arrowLength: 2, arrowColor: "red", arrowOpacity: true })
    ).toEqual({});
  });
});

describe("curves a vector can sit on", () => {
  test("y = …, f(x) = … and parametrics; not regions", () => {
    expect(curveOfRow("y=x^{2}")?.body).toBe(
      String.raw`\left(s_{vrp},s_{vrp}^{2}\right)`
    );
    expect(curveOfRow(String.raw`y=\exp\left(x\right)`)?.body).toBe(
      String.raw`\left(s_{vrp},\exp\left(s_{vrp}\right)\right)`
    );
    expect(curveOfRow(String.raw`f\left(x\right)=\sin x`)?.body).toBe(
      String.raw`\left(s_{vrp},f\left(s_{vrp}\right)\right)`
    );
    const p = curveOfRow(String.raw`\left(\cos t,\sin t\right)`, {
      min: "0",
      max: String.raw`2\pi`,
    });
    expect(p).toMatchObject({
      body: String.raw`\left(\cos s_{vrp},\sin s_{vrp}\right)`,
      lo: "0",
      hi: String.raw`2\pi`,
      shown: "t",
    });
    expect(curveOfRow("y<x")).toBeUndefined();
    expect(curveOfRow("y=y+x")).toBeUndefined();
    expect(curveOfRow(String.raw`\left(1,2\right)`)).toBeUndefined();
  });
});

describe("attached vectors", () => {
  const c = "c_{vrp1}";
  test("as typed is the typed vector", () => {
    expect(attachedVector(c, "1", "typed", "unit", "R")).toBe("R");
  });
  test("tangent and normal come from the curve's derivative", () => {
    const d = String.raw`c_{vrp1}'\left(1\right)`;
    const t = String.raw`\operatorname{vector}\left(\left(0,0\right),${d}\right)`;
    expect(attachedVector(c, "1", "tangent", "derivative", "R")).toBe(t);
    expect(attachedVector(c, "1", "tangent", "unit", "R")).toBe(
      String.raw`\frac{${t}}{\left|${t}\right|}`
    );
    expect(attachedVector(c, "1", "normal", "typed", "R")).toContain(
      String.raw`\left(-${d}.y,${d}.x\right)`
    );
    expect(attachedVector(c, "1", "normal", "typed", "R")).toMatch(
      /^\\left\|R\\right\|\\frac/
    );
  });
  test("a tail is a point or a place on a curve", () => {
    expect(tailLatex({})).toBe(String.raw`\left(0,0\right)`);
    expect(tailLatex({ tail: [1.5, -2] })).toBe(
      String.raw`\left(1.5,-2\right)`
    );
    expect(tailLatex({ on: "3", at: 2 }, c)).toBe(
      String.raw`c_{vrp1}\left(2\right)`
    );
  });
});

describe("numbers", () => {
  test("written without dust or exponents", () => {
    expect(numberLatex(0.1 + 0.2)).toBe("0.3");
    expect(numberLatex(1e-15)).toBe("0");
    expect(numberLatex(1.5e-7)).toBe("0.00000015");
  });
  test("drags round to what a pixel can show", () => {
    expect(dragStep(0.03)).toBe(0.01);
    expect(dragStep(0.5)).toBe(0.1);
    expect(roundTo(1.23456, 0.01)).toBe(1.23);
    expect(roundTo(-0.30000000000000004, 0.1)).toBe(-0.3);
  });
});
