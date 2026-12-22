import { FIELD_GALLERY } from "../../field-rendering/gallery";
import { isPlainRow } from "./plain";

const { raw } = String;

test.each([
  "y'=x",
  raw`\frac{dy}{dx}=x-y`,
  raw`\frac{d}{dx}y=x`,
  "y''+y=0",
  "x'=y",
  raw`\dot{x}=y`,
  raw`y'=x\left\{0,1\right\}`,
  "u_{t}=u_{xx}",
  raw`\frac{∂u}{∂t}=∇^{2}u`,
  "u_{x}=u",
  "u=u_{xx}+u_{yy}",
  "u_{xx}+u_{yy}=0",
])("%s is for ODE Fields to read", (latex) => {
  expect(isPlainRow(latex)).toBe(false);
});

test.each([
  "a=3",
  raw`y=\sin\left(x\right)`,
  raw`\frac{d}{dx}\sin\left(x\right)`,
  raw`y\left(0\right)=1`,
  raw`P_{1}=\left[1...10\right]`,
  "Q_{x1}=P_{1}.x",
  "p_{x}=-1.5",
  raw`\left(p_{x},p_{y}\right)`,
  raw`E_{q1}=\frac{1}{p_{x}-X_{q1}}`,
  raw`L_{xvt}=\left[${"1.5,-2,".repeat(1000)}\frac{0}{0}\right]`,
])("%s alone is not", (latex) => {
  expect(isPlainRow(latex)).toBe(true);
});

// What makes dragging one as quick as without the plugin.
test.each(["magnets", "charges"])("the %s preset is plain Desmos", (id) => {
  const { variables, scene } = FIELD_GALLERY.find((p) => p.id === id)!;
  const rows = [
    ...variables!.map((v) => `${v.name}=${v.value}`),
    ...scene!.map((item) => item.latex),
  ];
  expect(rows.filter((latex) => !isPlainRow(latex))).toEqual([]);
});
