import { onLattice } from "./lattice";

const line = (n: number, from: number, step: number) =>
  Float64Array.from({ length: n }, (_, i) => from + i * step);
const [xs, ys, zs] = [line(9, -2, 0.55), line(7, -3, 0.9), line(5, -1, 0.6)];

/** The code as Desmos runs it, a point at a time. */
function plainly(source: string) {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
  const make = new Function(
    "BuiltIn",
    `return function (x, y, z) { ${source} };`
  );
  const f = make({
    ...Object.fromEntries(
      ["sin", "cos", "sign", "pow", "log"].map((n) => [n, (Math as any)[n]])
    ),
  });
  const out: number[] = [];
  for (const y of ys)
    for (const z of zs) for (const x of xs) out.push(f(x, y, z));
  return new Float32Array(out);
}
const sum = (a: number, term: string) =>
  `var _21,_22,_32,_34;\nif((1)>(40)||!isFinite((40)-(1))){\n_34=(0);\n}else{\n_22=(0);\nfor(_21=(1);_21<=(40);_21++) {\n_32=_22+(${term});\nif (_21<(40)) {\n_22=_32;\n} else {\n_34=_32;\n}\n}\n}\nreturn (_34-(${a}));`;

test.each([
  "return ((BuiltIn.sin((x+(1.8))))-(2));",
  "return ((0.2)-(((BuiltIn.sin(((3)*x)))*(BuiltIn.cos(((3)*y))))+(BuiltIn.cos((z+(0.3))))));",
  "return ((x>(0.3))?((BuiltIn.sign(x))*(Math.pow((Math.abs(x)),(0.3333333333333333)))):(BuiltIn.log((y+(3)))));",
  "return (BuiltIn.sin((x*y)))+((z)**(2.5))+((x)**2);",
  "return (-0.25);",
  "return ((x)+(1e-7))/(-2.5e+3);",
  sum(
    0.7,
    "((BuiltIn.sin(((_21*x)+(0.3))))*(BuiltIn.cos((_21*y))))/((_21)**2)"
  ),
  sum(-2, "(BuiltIn.pow((BuiltIn.sin(x)),_21))*(0.3)"),
  sum(1.5, "BuiltIn.sin((_21*(x+z)))"),
  "if(x>(0.5)){return (1);}\nreturn (BuiltIn.sin(y));",
])("the same numbers as Desmos's own code: %s", (source) => {
  const got = onLattice(source, ["y", "z", "x"], [ys, zs, xs]);
  expect([...got]).toEqual([...plainly(source)]);
});

test("a slider's next number is not answered with its last", () => {
  const at = (a: number) =>
    onLattice(`return (BuiltIn.sin((x+(${a}))));`, ["x"], [xs])[3];
  expect(at(0.5)).toBeCloseTo(Math.sin(xs[3] + 0.5), 6);
  expect(at(0.75)).toBeCloseTo(Math.sin(xs[3] + 0.75), 6);
});

test("what is not known here is refused", () => {
  expect(() => onLattice("return BuiltIn.unheard(x);", ["x"], [xs])).toThrow();
});
