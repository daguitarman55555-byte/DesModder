import { type CertainSign, certainSignCode } from "./certainSign";

const BuiltIn = {
  sin: Math.sin,
  tan: Math.tan,
  log: Math.log,
  pow: Math.pow,
  mod: (a: number, b: number) => a - b * Math.floor(a / b),
  sign: Math.sign,
};

function make(body: string) {
  const code = certainSignCode(
    `var fn = (function(x,y){"use strict"; return (${body});});`
  );
  if (code === undefined) return undefined;
  /* eslint-disable no-new-func, @typescript-eslint/no-implied-eval */
  const sign = new Function("BuiltIn", "_E", "_C", code)(BuiltIn, 0, []);
  const f = new Function("BuiltIn", "x", "y", `return ${body}`);
  /* eslint-enable no-new-func, @typescript-eslint/no-implied-eval */
  return {
    sign: sign as CertainSign,
    f: (x: number, y: number) => f(BuiltIn, x, y) as number,
  };
}

/** The same numbers every time. */
function dice() {
  let s = 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

describe("the sign over a rectangle", () => {
  test("is known away from a circle, and not on it", () => {
    const { sign } = make("(((x)**2)+((y)**2))-(4)")!;
    expect(sign(3, 4, 3, 4)).toBe(1);
    expect(sign(-1, 1, -1, 1)).toBe(-1);
    expect(sign(1, 3, 0, 1)).toBe(0);
  });

  test("is not positive where the function may be undefined", () => {
    expect(make("(Math.sqrt(x))+(5)")!.sign(-1, 1, 0, 1)).toBe(0);
    expect(make("(Math.sqrt(x))+(5)")!.sign(-3, -2, 0, 1)).toBe(-1);
    expect(make("(1)/(x)")!.sign(-1, 1, 0, 1)).toBe(0);
    expect(make("BuiltIn.tan(x)")!.sign(1, 2, 0, 1)).toBe(0);
  });

  test("refuses what it cannot read", () => {
    expect(certainSignCode("function(x){return x}")).toBeUndefined();
  });

  test.each([
    "(BuiltIn.sin((x)*(y)))-((0.3)*(Math.cos(x)))",
    "(BuiltIn.tan((x)*(y)))-(1)",
    "(BuiltIn.log(((x)**2)+((y)**2)))-(BuiltIn.sin(x))",
    "(BuiltIn.mod((x)+(y),(3)))-(1)",
    "((x)**3)-((x)*((y)**2))",
    "((1)/(x))+((1)/(y))",
    "(Math.exp(x))-(Math.abs(y))",
    "(Math.floor(x))+((BuiltIn.sign(y))*(x))",
    "Math.max((x)-(y),(Math.sqrt(y))-(2))",
    "(Math.pow(Math.abs(x),(1.5)))-(y)",
  ])("never claims wrongly: %s", (body) => {
    const { sign, f } = make(body)!;
    const roll = dice();
    let claims = 0;
    for (let k = 0; k < 1500; k++) {
      const w = 6 * 2 ** (-8 * roll());
      const x = 12 * roll() - 8;
      const y = 12 * roll() - 8;
      const s = sign(x, x + w, y, y + w);
      if (s === 0) continue;
      claims++;
      for (let j = 0; j < 20; j++) {
        const u = j < 4 ? j % 2 : roll();
        const v = j < 4 ? j >> 1 : roll();
        const at = f(Math.min(x + w, x + u * w), Math.min(y + w, y + v * w));
        if (at > 0 !== s > 0) throw new Error(`${s} but ${at}`);
      }
    }
    // It has to be of use, too.
    expect(claims).toBeGreaterThan(300);
  });
});
