import { toDesmosNotation } from "./desmosNotation";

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
