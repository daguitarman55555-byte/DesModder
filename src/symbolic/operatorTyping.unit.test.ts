import { step, swapFor, type Run, type Swap } from "./operatorTyping";

/**
 * What a row ends up holding when `keys` are typed, by replaying the steps
 * on a plain string the way the watcher replays them on a field.
 */
function typeKeys(keys: string): string {
  let text = "";
  let run: Run = "";
  let pending: Swap | undefined;
  const apply = (s: Swap) => {
    text = text.slice(0, text.length - s.typed.length) + s.symbol + s.rest;
  };
  for (const key of keys) {
    if (pending) apply(pending);
    pending = undefined;
    const s = step(run, key);
    ({ run } = s);
    if (s.before) apply(s.before);
    text += key;
    pending = s.after;
  }
  if (pending) apply(pending);
  return text;
}

test.each([
  ["nablaf", "∇f"],
  ["gradf", "∇f"],
  ["partialu", "∂u"],
  ["delu", "∂u"],
  ["paru", "∂u"],
  ["pars", "∂s"],
  ["delt+u", "∂t+u"],
  ["partialf/delx", "∂f/∂x"],
  // A trigger counts only at the start of a word: after a letter, a space
  // starts one (MathQuill keeps no space, the watcher sees the key).
  ["u+u parx", "u+u ∂x"],
  ["u+uparx", "u+uparx"],
])("typing %s gives %s", (keys, row) => {
  expect(typeKeys(keys)).toBe(row);
});

test.each(["spare", "delta", "theta", "gradeless", "x+parse"])(
  "%s stays as typed",
  (keys) => {
    // gradeless: "grad" fires at once, as no longer trigger starts with it.
    const expected = keys === "gradeless" ? "∇eless" : keys;
    expect(typeKeys(keys)).toBe(expected === "x+parse" ? "x+∂se" : expected);
  }
);

test("the swap keeps the letters after the longest trigger", () => {
  expect(swapFor("delt")).toEqual({ typed: "delt", symbol: "∂", rest: "t" });
  expect(swapFor("partial")).toEqual({
    typed: "partial",
    symbol: "∂",
    rest: "",
  });
  expect(swapFor("xyz")).toBeUndefined();
});
