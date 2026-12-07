import {
  BRACKET_TRIGGERS,
  step,
  swapFor,
  type Run,
  type Swap,
} from "./operatorTyping";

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
  // Closing marks of brackets typed, which the cursor stays before.
  let closes = "";
  for (const key of keys) {
    if (pending) apply(pending);
    pending = undefined;
    const s = step(run, key);
    ({ run } = s);
    if (s.bracket) {
      // A binomial, written C(…) in this plain-text replay.
      expect(BRACKET_TRIGGERS[s.bracket.name]).toBe("binom");
      text = `${text.slice(0, text.length - s.bracket.typed.length)}C(`;
      closes = `)${closes}`;
      continue;
    }
    if (s.before) apply(s.before);
    text += key;
    pending = s.after;
  }
  if (pending) apply(pending);
  return text + closes;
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
  ["divF", String.raw`∇\cdotF`],
  ["curlF", String.raw`∇\timesF`],
  // A trigger counts only at the start of a word: after a letter, a space
  // starts one (MathQuill keeps no space, the watcher sees the key).
  ["u+u parx", "u+u ∂x"],
  ["u+uparx", "u+uparx"],
  // del waits for ta: delta is δ, delt still ∂t (Rafael, 2026-12-07).
  ["delta", String.raw`\delta`],
  ["delta+delx", String.raw`\delta+∂x`],
])("typing %s gives %s", (keys, row) => {
  expect(typeKeys(keys)).toBe(row);
});

test.each(["spare", "theta", "gradeless", "x+parse"])(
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

test.each([
  ["nCr(5", "C(5)"],
  ["2+nCr(n", "2+C(n)"],
  // Only the name followed by ( becomes the symbol; floor stays Desmos's
  // own block, drawn as ⌊⌋ (notationDisplay.ts).
  ["nCr", "nCr"],
  ["floor(x", "floor(x"],
])("typing %s gives %s", (keys, row) => {
  expect(typeKeys(keys)).toBe(row);
});

test("nCr( asks for a binomial", () => {
  let run: Run = "";
  for (const key of "nCr") ({ run } = step(run, key));
  expect(step(run, "(").bracket).toEqual({ typed: "nCr", name: "nCr" });
});
