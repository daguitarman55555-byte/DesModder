import { rewriteNabla } from "./symbolic";
import {
  formatText,
  formatVector,
  groupEnd,
  inT,
  normalizeForms,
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
    // While typed in, vec(a) may be the start of vec(arrow): it waits.
    expect(rewriteTyped(String.raw`vec\left(a\right)`, true)).toBe(
      String.raw`vec\left(a\right)`
    );
    expect(rewriteTyped(String.raw`vec\left(arrow\right)=`, true)).toBe(
      String.raw`\overrightarrow{arrow}=`
    );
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
  test("a sign right after ⟨, as Desmos stores it, is still a field", () => {
    // Desmos writes no space there: this row said "written with angle
    // brackets" (Rafael's screenshot, 2026-12-07).
    expect(
      readRow(
        String.raw`\overrightarrow{f}\left(x,y\right)=\left\langle-x,y\right\rangle`
      )
    ).toMatchObject({ kind: "field", x: "-x", y: "y" });
  });
  test("x and y inside a vector make it a field", () => {
    expect(
      readRow(String.raw`\overrightarrow{r}=\left\langle-x,y\right\rangle`)
    ).toMatchObject({ kind: "field", native: "r_{vec}", x: "-x", y: "y" });
    expect(
      readRow(String.raw`\overrightarrow{r}=\left\langle xy,1\right\rangle`)
    ).toMatchObject({ kind: "field" });
    // Not the x in \exp or \max, not x₁.
    expect(
      readRow(
        String.raw`\overrightarrow{c}=\left\langle x_{1},\max\left(1,\exp\left(2\right)\right)\right\rangle`
      )
    ).toMatchObject({ kind: "vector" });
    expect(
      readRow(String.raw`\overrightarrow{c}=\left\langle1,2\right\rangle`)
    ).toMatchObject({ kind: "vector" });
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

describe("other ways to write a vector", () => {
  const A = (...parts: string[]) =>
    String.raw`\left\langle ${parts.join(",")}\right\rangle`;

  test("hat(i) is typed like vec(v)", () => {
    expect(rewriteTyped(String.raw`3hat\left(i\right)+hat\left(j\right)`)).toBe(
      String.raw`3\hat{i}+\hat{j}`
    );
  });

  test("a one-row matrix is ⟨…⟩; a taller one is left alone", () => {
    expect(
      normalizeForms(
        String.raw`\overrightarrow{v}=\begin{bmatrix}1&-2&a\end{bmatrix}`
      )
    ).toBe(String.raw`\overrightarrow{v}=` + A("1", "-2", "a"));
    // One column reads the same as one row.
    expect(
      normalizeForms(
        String.raw`\overrightarrow{v}=\begin{bmatrix}1\\-2\\\left(a+1\right)\end{bmatrix}`
      )
    ).toBe(
      String.raw`\overrightarrow{v}=` +
        A("1", "-2", String.raw`\left(a+1\right)`)
    );
    const square = String.raw`\begin{bmatrix}1&2\\3&4\end{bmatrix}`;
    expect(normalizeForms(square)).toBe(square);
  });

  test("a sum of unit vectors is one ⟨…⟩, a curve too", () => {
    expect(
      normalizeForms(String.raw`\overrightarrow{v}=3\hat{i}-\hat{j}`)
    ).toBe(String.raw`\overrightarrow{v}=` + A("3", "-1"));
    expect(
      normalizeForms(
        String.raw`\overrightarrow{r}\left(t\right)=\cos t\hat{i}+\sin t\hat{j}+t\hat{k}`
      )
    ).toBe(
      String.raw`\overrightarrow{r}\left(t\right)=` +
        A(String.raw`\cos t`, String.raw`\sin t`, "t")
    );
    // In space a flat sum still has three components.
    expect(normalizeForms(String.raw`\overrightarrow{v}=\hat{i}`, 3)).toBe(
      String.raw`\overrightarrow{v}=` + A("1", "0", "0")
    );
  });

  test("a unit vector inside other algebra becomes its own ⟨…⟩", () => {
    expect(normalizeForms(String.raw`\hat{i}\cdot\overrightarrow{u}`)).toBe(
      A("1", "0") + String.raw`\cdot\overrightarrow{u}`
    );
  });

  test("read as vectors, drawn as Desmos vectors", () => {
    expect(readRow(String.raw`\overrightarrow{v}=2\hat{i}+5\hat{j}`)).toEqual({
      kind: "vector",
      name: "v",
      native: "v_{vec}",
      value: A("2", "5"),
    });
    expect(translate(String.raw`\begin{bmatrix}1&2\end{bmatrix}`)).toBe(
      V("1", "2")
    );
  });

  test("written back in each form", () => {
    expect(formatVector(["1", "-2", "a+b"], "matrix")).toBe(
      String.raw`\begin{bmatrix}1&-2&a+b\end{bmatrix}`
    );
    expect(formatVector(["1", "-2", "a+b"], "hats")).toBe(
      String.raw`\hat{i}-2\hat{j}+\left(a+b\right)\hat{k}`
    );
    expect(formatVector(["0", "3"], "hats")).toBe(String.raw`3\hat{j}`);
    expect(formatText(["1", "−2", "0"], "hats")).toBe("î − 2ĵ");
    expect(formatText(["1", "2"], "matrix")).toBe("[1  2]");
  });

  test("each form read back is the same vector", () => {
    expect(formatVector(["1", "2"], "column")).toBe(
      String.raw`\begin{bmatrix}1\\2\end{bmatrix}`
    );
    for (const form of ["angles", "matrix", "column", "hats"] as const)
      expect(
        normalizeForms(
          String.raw`\overrightarrow{v}=` +
            formatVector(["4", "-1", "x"], form),
          3
        )
      ).toBe(String.raw`\overrightarrow{v}=` + A("4", "-1", "x"));
  });
});

describe("∇ as an operator", () => {
  const op = (name: string, inner: string) =>
    String.raw`\operatorname{${name}}\left(${inner}\right)`;
  test("∇×∇f is curl of grad, innermost first", () => {
    expect(rewriteNabla(String.raw`∇\times∇f`)).toBe(
      op("vcurl", op("vgrad", "f"))
    );
  });
  test("∇·(∇×F⃗) keeps the bracket", () => {
    const F = String.raw`\overrightarrow{F}`;
    expect(rewriteNabla(String.raw`∇\cdot\left(∇\times${F}\right)`)).toBe(
      op("vdiv", String.raw`\left(${op("vcurl", F)}\right)`)
    );
  });
  test("∇²F⃗ is the Laplacian", () => {
    expect(rewriteNabla(String.raw`∇^{2}\overrightarrow{F}`)).toBe(
      op("vlap", String.raw`\overrightarrow{F}`)
    );
  });
  test("∇f(1,2,3) is the gradient at that point", () => {
    expect(rewriteNabla(String.raw`∇f\left(1,2,3\right)`)).toBe(
      op("vat", `${op("vgrad", "f")},1,2,3`)
    );
  });
  test("no ∇, nothing to do", () => {
    expect(rewriteNabla("x+1")).toBeUndefined();
  });
});
