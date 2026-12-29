import { compileOnce, liftNumbers } from "./compileOnce";

const BuiltIn = { sin: Math.sin };
/** The text Desmos compiles for y = sin(ax) + a²x + 1/3. */
const text = (a: number) =>
  `var fn = (function(x){"use strict"; return (((BuiltIn.sin(((${a})*x)))+((${a * a})*x))+(0.3333333333333333));});
fn.__meta = __meta;
return fn;
`;

test("each step of a slider gives its own function", () => {
  const steps = [1.01, 1.37, -2, 0, 3, -1.5e-9, 1.01];
  const made = steps.map((a) =>
    compileOnce(text(a), BuiltIn, undefined, [], a)
  );
  made.forEach((f, i) => {
    const a = steps[i];
    expect(f(0.7)).toBe(Math.sin(a * 0.7) + a * a * 0.7 + 1 / 3);
    expect((f as any).__meta).toBe(a);
  });
});

test("the text is the same from step to step", () => {
  const one = liftNumbers(text(1.01), 0);
  const two = liftNumbers(text(1.37), 0);
  expect(one.source).toBe(two.source);
  expect(two.numbers).toEqual([1.37, 1.37 * 1.37, 1 / 3]);
});

test("Desmos's own constants keep their places", () => {
  const src =
    "return function(x){return _C[0][x]+_C[1]*(2.5)*(2.5)+(-1.5e+21)}";
  const constants = [[10, 20], 3];
  const f = compileOnce(src, BuiltIn, undefined, constants, {});
  expect(f(1)).toBe(20 + 18.75 - 1.5e21);
  expect(constants).toHaveLength(2);
});

test("text in quotes is never touched", () => {
  const src = 'return function(x){return "f(1.5)"+(2.5)}';
  expect(liftNumbers(src, 0)).toEqual({ source: src, numbers: [] });
});

test("sums keep their shortcuts, with a slider in them", () => {
  const src = (a: number) => `return function(x){var _4,_14,_15,_21,_23;
_4=Math.round(x);
if((1)>_4||!isFinite(_4-(1))){
_23=(0);
}else{
_15=(0);
for(_14=(1);_14<=_4;_14++) {
_21=_15+((1)/(_14+(${a})));
if (_14<_4) {
_15=_21;
} else {
_23=_21;
}
}
}
return _23;}`;
  for (const a of [0.5, 2.25]) {
    const f = compileOnce(src(a), BuiltIn, undefined, [], {});
    let s = 0;
    for (let i = 3000; i > 0; i--) s += 1 / (i + a);
    expect(f(3000)).toBeCloseTo(s, 13);
    const t = performance.now();
    f(1e13);
    expect(performance.now() - t).toBeLessThan(50);
  }
});
