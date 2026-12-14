import { hypergeometric } from "./hypergeometric";
import { hypergeometricHelpers } from "./hypergeometricDesmos";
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
