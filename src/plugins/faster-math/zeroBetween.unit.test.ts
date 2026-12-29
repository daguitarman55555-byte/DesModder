import { zeroBetween } from "./zeroBetween";

/** Halving until the two are neighbours, as Desmos does. */
function halving(a: number, b: number, f: (x: number) => number) {
  const below = f(a) < 0;
  for (;;) {
    const m = a > 0 === b > 0 ? a + 0.5 * (b - a) : 0.5 * (a + b);
    if (m === a || m === b) return Math.abs(f(a)) <= Math.abs(f(b)) ? a : b;
    if (f(m) < 0 === below) a = m;
    else b = m;
  }
}

describe("zeroBetween", () => {
  test.each<[string, (x: number) => number, number, number, number]>([
    ["a wave", (x) => Math.sin(3 * x + 1), 0.5, 1.1, 14],
    ["a line", (x) => x - 0.7, 0.1, 2, 8],
    ["e^x − 3", (x) => Math.exp(x) - 3, 0.3, 2, 20],
    ["a jump", (x) => Math.floor(x) - 1.5, 1.2, 2.3, 75],
  ])("the same neighbours as halving: %s", (_, f, a, b, most) => {
    let count = 0;
    const g = (x: number) => {
      count++;
      return f(x);
    };
    const found = zeroBetween(a, f(a), b, f(b), g);
    expect(found![0]).toBe(halving(a, b, f));
    expect(found![1]).toBe(f(found![0]));
    expect(count).toBeLessThanOrEqual(most);
  });
  test("exactly zero, also at 0", () => {
    const f = (x: number) => x * x - 4;
    expect(zeroBetween(1.3, f(1.3), 2.9, f(2.9), f)).toEqual([2, 0]);
    expect(zeroBetween(-1, Math.sin(-1), 2, Math.sin(2), Math.sin)).toEqual([
      0, 0,
    ]);
  });
  test("nothing where f is undefined on the way", () => {
    const f = (x: number) => (Math.abs(x - 1.5) < 0.4 ? NaN : x - 1.5);
    expect(zeroBetween(1, f(1), 2, f(2), f)).toBeNull();
  });
  test("left to Desmos without a change of sign", () => {
    expect(zeroBetween(1, 2, 3, 4, (x) => x)).toBeUndefined();
  });
});
