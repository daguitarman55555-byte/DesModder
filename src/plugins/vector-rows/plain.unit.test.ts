import { FIELD_GALLERY } from "../../field-rendering/gallery";
import { isPlainRow } from "./plain";

const { raw } = String;

test.each([
  raw`\overrightarrow{v}=\left\langle1,2\right\rangle`,
  "u=<1,2>",
  raw`vec\left(v\right)`,
  raw`A=\begin{bmatrix}1&2\\3&4\end{bmatrix}`,
  raw`\det\left(A\right)`,
  raw`∇f`,
  raw`\int x^{2}dx`,
  raw`\frac{d}{dx}x^{2}`,
])("%s is for Vector Rows to read", (latex) => {
  expect(isPlainRow(latex)).toBe(false);
});

test.each(["a=3", raw`y=x^{2}`, raw`P_{1}=\left(1,2\right)`])(
  "%s is not",
  (latex) => {
    expect(isPlainRow(latex)).toBe(true);
  }
);

// What makes dragging one as quick as without the plugin.
test("the magnets preset is plain Desmos, every row", () => {
  const { variables, scene } = FIELD_GALLERY.find((p) => p.id === "magnets")!;
  const rows = [
    ...variables!.map((v) => `${v.name}=${v.value}`),
    ...scene!.map((item) => item.latex),
  ];
  expect(rows.filter((latex) => !isPlainRow(latex))).toEqual([]);
});
