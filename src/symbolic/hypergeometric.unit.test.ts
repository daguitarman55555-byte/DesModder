import { hypergeometric } from "./hypergeometric";
import { hypergeometricHelpers } from "./hypergeometricDesmos";
import { differentiate } from "./differentiate";
import { evaluate } from "./evaluate";
import { binop, functionCall, id, number } from "./tree";
import { readFileSync } from "fs";
import { join } from "path";

interface Case {
  a: number[];
  b: number[];
  z: number;
  v: number;
}
// Read, not imported: the type-checked projects list no JSON.
const reference = JSON.parse(
  readFileSync(join(__dirname, "hypergeometric.reference.json"), "utf8")
) as Case[];

// mpmath 1.3.0 at 30 digits (made 2026-12-14): every p ≤ q + 1 shape up to
// 3F3-sized, z from −10⁵ to 40, both methods.
test.each(reference.map((c) => [JSON.stringify([c.a, c.b, c.z]), c]))(
  "pFq%s matches mpmath",
  (_, c) => {
    const got = hypergeometric(c.a, c.b, c.z);
    const err = Math.abs(got.value - c.v) / Math.max(1, Math.abs(c.v));
    expect([got.method, err < 1e-9 ? "ok" : err]).toEqual([got.method, "ok"]);
  }
);

// The Desmos side is checked live against the same reference (all 309
// within 1e-6, 308 within 1e-8, 2026-12-14); here only that each definition
// is well formed and every name it calls is defined.
test("the Desmos definitions are balanced and complete", () => {
  const defs = hypergeometricHelpers();
  const defined = new Set(defs.map((d) => d.slice(0, d.indexOf("\\left("))));
  for (const d of defs) {
    expect(d.split("\\left").length).toBe(d.split("\\right").length);
    for (const [name] of d.matchAll(/[A-Za-z]_\{hyp\}/g))
      expect(defined).toContain(name);
  }
});

// DLMF 16.3.1, against a central difference.
test("hyp_12 differentiates in z with shifted parameters", () => {
  const x = id("x");
  const f = functionCall(
    id("hyp_12"),
    number(1 / 3),
    number(1.5),
    number(5 / 3),
    binop("Multiply", number(-1), binop("Exponent", x, number(2)))
  );
  const d = differentiate(f, "x");
  const h = 1e-5;
  const at = (v: number) => evaluate(f, { x: v });
  const want = (at(1.3 + h) - at(1.3 - h)) / (2 * h);
  expect(Math.abs(evaluate(d, { x: 1.3 }) - want)).toBeLessThan(1e-7);
});

// The menu's own sample: 0.4 and 1.4 differ by 1 only within rounding. The
// expansion has a double pole there, so no value rather than 10^15.
test("upper parameters a whole number apart within rounding decline", () => {
  const { value } = hypergeometric([0.4, 1.4], [2.4], -1.52);
  expect(value).toBeNaN();
  expect(hypergeometric([0.4, 1.4], [2.4], -0.5).value).toBeCloseTo(
    0.905506,
    4
  );
});
