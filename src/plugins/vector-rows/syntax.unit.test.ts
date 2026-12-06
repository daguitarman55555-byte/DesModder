import {
  groupEnd,
  inT,
  nativeName,
  readRow,
  rewriteTyped,
  splitTop,
  translate,
} from "./syntax";

const V = (a: string, b: string) =>
  String.raw`\operatorname{vector}\left(\left(0,0\right),\left(${a},${b}\right)\right)`;

describe("typing", () => {
  test("vec(name) becomes the arrowed name, in either form MathQuill leaves", () => {
    expect(rewriteTyped(String.raw`vec\left(v\right)`)).toBe(
      String.raw`\overrightarrow{v}`
    );
    expect(rewriteTyped(String.raw`\operatorname{vec}\left(AB\right)`)).toBe(
      String.raw`\overrightarrow{AB}`
    );
    expect(rewriteTyped(String.raw`vec\left(v_{1}\right)`)).toBe(
      String.raw`\overrightarrow{v_{1}}`
    );
    // Not inside another word.
    expect(rewriteTyped(String.raw`avec\left(v\right)`)).toBe(
      String.raw`avec\left(v\right)`
    );
  });
  test("<a,b> becomes angle brackets where a vector can start", () => {
    expect(rewriteTyped(String.raw`vec\left(w\right)=<1,-3>`)).toBe(
      String.raw`\overrightarrow{w}=\left\langle 1,-3\right\rangle`
    );
    expect(rewriteTyped(String.raw`\overrightarrow{u}+<1,2>\cdot<3,4>`)).toBe(
      String.raw`\overrightarrow{u}+\left\langle 1,2\right\rangle\cdot\left\langle 3,4\right\rangle`
    );
  });
  test("inequalities stay inequalities", () => {
    for (const latex of [
      "y<3",
      "a<b<c",
      String.raw`y<\sin x`,
      String.raw`\left\{x<1,x>2\right\}`,
    ])
      expect(rewriteTyped(latex)).toBe(latex);
  });
});

describe("reading a row", () => {
  test("a vector, a curve, a field", () => {
    expect(
      readRow(String.raw`\overrightarrow{v}=\left\langle 3,2\right\rangle`)
    ).toEqual({
      kind: "vector",
      name: "v",
      native: "v_{vec}",
      value: String.raw`\left\langle 3,2\right\rangle`,
    });
    expect(
      readRow(
        String.raw`\overrightarrow{r}\left(s\right)=\left\langle \cos s,\sin2s\right\rangle`
      )
    ).toMatchObject({
      kind: "curve",
      native: "r_{vec}",
      parameter: "s",
      x: String.raw`\cos s`,
      y: String.raw`\sin2s`,
    });
    expect(
      readRow(
        String.raw`\overrightarrow{F}\left(x,y\right)=\left\langle -y,x\right\rangle`
      )
    ).toMatchObject({ kind: "field", native: "F_{vec}", x: "-y", y: "x" });
  });
  test("a vector defined from others is still a vector", () => {
    expect(
      readRow(String.raw`\overrightarrow{w}=2\overrightarrow{v}`)
    ).toMatchObject({ kind: "vector", value: String.raw`2\overrightarrow{v}` });
  });
  test("anything else using a vector is an expression", () => {
    expect(readRow(String.raw`\overrightarrow{u}+\overrightarrow{v}`)).toEqual({
      kind: "expression",
      value: String.raw`\overrightarrow{u}+\overrightarrow{v}`,
    });
    expect(readRow("y=x^{2}")).toBeUndefined();
  });
  test("three components wait for 3D, and say so", () => {
    expect(
      readRow(String.raw`\overrightarrow{v}=\left\langle 1,2,3\right\rangle`)
    ).toMatchObject({ kind: "unsupported" });
    expect(
      readRow(
        String.raw`\overrightarrow{F}\left(x,y,z\right)=\left\langle 1,2,3\right\rangle`
      )
    ).toMatchObject({ kind: "unsupported" });
  });
});

describe("translating", () => {
  test("names and angle brackets", () => {
    expect(nativeName("v")).toBe("v_{vec}");
    expect(nativeName("arrow")).toBe("a_{vecrrow}");
    expect(nativeName("v_{1}")).toBe("v_{vec1}");
    expect(
      translate(String.raw`\overrightarrow{u}+\left\langle 1,2\right\rangle`)
    ).toBe(String.raw`u_{vec}+${V("1", "2")}`);
  });
  test("a name after a command stays its own token", () => {
    expect(
      translate(String.raw`\overrightarrow{u}\cdot\overrightarrow{v}`)
    ).toBe(String.raw`u_{vec}\cdot v_{vec}`);
  });
  test("nested brackets, innermost first", () => {
    expect(
      translate(
        String.raw`\left\langle \left(1+2\right),\left|\left\langle 3,4\right\rangle\right|\right\rangle`
      )
    ).toBe(
      V(String.raw`\left(1+2\right)`, String.raw`\left|${V("3", "4")}\right|`)
    );
  });
  test("proj, unit and angle become their formulas", () => {
    const u = String.raw`\left(u_{vec}\right)`;
    const v = String.raw`\left(v_{vec}\right)`;
    expect(
      translate(
        String.raw`\operatorname{proj}\left(\overrightarrow{u},\overrightarrow{v}\right)`
      )
    ).toBe(String.raw`\left(\frac{${u}\cdot${v}}{${v}\cdot${v}}${v}\right)`);
    expect(translate(String.raw`unit\left(\overrightarrow{u}\right)`)).toBe(
      String.raw`\left(\frac{${u}}{\left|${u}\right|}\right)`
    );
    expect(
      translate(
        String.raw`\operatorname{angle}\left(\overrightarrow{u},\overrightarrow{v}\right)`
      )
    ).toBe(
      String.raw`\arccos\left(\frac{${u}\cdot${v}}{\left|${u}\right|\left|${v}\right|}\right)`
    );
  });
  test("Desmos's own three-point angle is left alone", () => {
    const own = String.raw`\operatorname{angle}\left(A,B,C\right)`;
    expect(translate(own)).toBe(own);
  });
  test("calls inside calls", () => {
    const out = translate(
      String.raw`\operatorname{proj}\left(\operatorname{unit}\left(\overrightarrow{u}\right),\overrightarrow{v}\right)`
    );
    expect(out).not.toMatch(/proj|unit/);
    expect(out).toContain(String.raw`\frac{\left(u_{vec}\right)}`);
  });
});

describe("in space", () => {
  test("three components are a vector, a curve in 3D", () => {
    expect(
      readRow(String.raw`\overrightarrow{v}=\left\langle 1,2,3\right\rangle`, 3)
    ).toMatchObject({ kind: "vector", native: "v_{vec}" });
    expect(
      readRow(
        String.raw`\overrightarrow{r}\left(t\right)=\left\langle \cos t,\sin t,t\right\rangle`,
        3
      )
    ).toMatchObject({ kind: "curve", z: "t" });
  });
  test("vectors start at the 3D origin; two components lie flat", () => {
    expect(
      translate(String.raw`\left\langle 1,2\right\rangle`, { dims: 3 })
    ).toBe(
      String.raw`\operatorname{vector}\left(\left(0,0,0\right),\left(1,2,0\right)\right)`
    );
  });
  test("cross(a, b) is the 3D calculator's ×", () => {
    expect(
      translate(
        String.raw`\operatorname{cross}\left(\overrightarrow{u},\overrightarrow{w}\right)`,
        { dims: 3 }
      )
    ).toBe(
      String.raw`\left(\left(u_{vec}\right)\times\left(w_{vec}\right)\right)`
    );
  });
});

describe("helpers", () => {
  test("groups and their parts", () => {
    const s = String.raw`\left(a,\left(b,c\right)\right)+1`;
    expect(groupEnd(s, 0)).toBe(s.length - 2);
    expect(splitTop(String.raw`a,\left(b,c\right),\frac{1}{2}`)).toEqual([
      "a",
      String.raw`\left(b,c\right)`,
      String.raw`\frac{1}{2}`,
    ]);
    expect(groupEnd(String.raw`\left\langle 1,2\right\rangle`, 0)).toBe(29);
  });
  test("a curve's letter becomes t, and only that letter", () => {
    expect(inT(String.raw`\cos s+\sin s`, "s")).toBe(String.raw`\cos t+\sin t`);
    expect(inT(String.raw`s\cdot\operatorname{sign}\left(s\right)`, "s")).toBe(
      String.raw`t\cdot\operatorname{sign}\left(t\right)`
    );
  });
});
