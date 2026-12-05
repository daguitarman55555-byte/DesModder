import { splitStarts, topLevelParts } from "./starts";

describe("starting points typed after the equation", () => {
  test("one start", () => {
    expect(splitStarts(String.raw`y'=x+y\left\{1,0\right\}`)).toEqual({
      latex: "y'=x+y",
      starts: [["1", "0"]],
    });
  });
  test("several groups, and points in one group", () => {
    expect(
      splitStarts(
        String.raw`y'=y\left\{1,0\right\}\left\{-2,\frac{1}{2}\right\}`
      ).starts
    ).toEqual([
      ["1", "0"],
      ["-2", String.raw`\frac{1}{2}`],
    ]);
    expect(
      splitStarts(
        String.raw`x'=y\left\{\left(1,0\right),\left(2,1\right)\right\}`
      )
    ).toEqual({
      latex: "x'=y",
      starts: [
        ["1", "0"],
        ["2", "1"],
      ],
    });
  });
  test("a single point in braces is that point", () => {
    expect(
      splitStarts(String.raw`x'=y\left\{\left(1,0\right)\right\}`).starts
    ).toEqual([["1", "0"]]);
  });
  test("a restriction is not a start", () => {
    const latex = String.raw`y'=x\left\{x>0\right\}`;
    expect(splitStarts(latex)).toEqual({ latex, starts: [] });
    expect(
      splitStarts(String.raw`y'=x\left\{0\le x\le1\right\}`).starts
    ).toEqual([]);
  });
  test("a piecewise right-hand side keeps its braces", () => {
    const latex = String.raw`y'=\left\{x>0:1,-1\right\}`;
    expect(splitStarts(latex)).toEqual({ latex, starts: [] });
  });
  test("entries with their own commas and braces", () => {
    expect(
      topLevelParts(
        String.raw`\operatorname{mod}\left(7,3\right),\sqrt{2},a_{1}`
      )
    ).toEqual([
      String.raw`\operatorname{mod}\left(7,3\right)`,
      String.raw`\sqrt{2}`,
      "a_{1}",
    ]);
  });
  test("a row with no braces is unchanged", () => {
    expect(splitStarts("y'=x")).toEqual({ latex: "y'=x", starts: [] });
  });
});
