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
])("%s alone is not", (latex) => {
  expect(isPlainRow(latex)).toBe(true);
});

// What makes dragging one as quick as without the plugin.
test("the magnets preset is plain Desmos, every row", () => {
  const { variables, scene } = FIELD_GALLERY.find((p) => p.id === "magnets")!;
  const rows = [
    ...variables!.map((v) => `${v.name}=${v.value}`),
    ...scene!.map((item) => item.latex),
  ];
  expect(rows.filter((latex) => !isPlainRow(latex))).toEqual([]);
});
