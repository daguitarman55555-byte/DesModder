import { rememberByText } from "./remember";

test("works each text out once, undefined answers too", () => {
  const seen: string[] = [];
  const f = rememberByText((text) => {
    seen.push(text);
    return text === "none" ? undefined : text.length;
  });
  expect([f("ab"), f("none"), f("ab"), f("none")]).toEqual([
    2,
    undefined,
    2,
    undefined,
  ]);
  expect(seen).toEqual(["ab", "none"]);
});

test("does not grow without end", () => {
  let worked = 0;
  const f = rememberByText(() => ++worked, 3);
  for (const text of ["a", "b", "c", "d"]) f(text);
  expect(worked).toBe(4);
  f("d");
  expect(worked).toBe(4);
  f("a");
  expect(worked).toBe(5);
});
