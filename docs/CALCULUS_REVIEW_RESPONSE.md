# Response to the calculus engine review (GPT Work, revision efa285f3)

Written 2026-11-24. This answers the review of `docs/CALCULUS_AND_SPECIAL_FUNCTIONS_REVIEW.md`. Each finding is listed with what was done, where, and the test that now holds it. Every fixed finding has a regression test that fails on the old code, except where noted.

Fixes are in four commits: `5e0859ab`, `d7f49975`, `dd133a18` and `07c04e0e`. Unit tests: 3,253 passed. Full integration run: 154 of 156; the two failures (Desmos returning no value for one nCr probe, and a 3D button still disabled) passed when rerun alone.

## Findings

| Finding                                                            | Status                | What changed | Held by                                                              |
| ------------------------------------------------------------------ | --------------------- | ------------ | -------------------------------------------------------------------- |
| Parameter limit claimed "for every a" with no approach at a = 7    | Fixed                 | (1)          | `limitRewrites.unit.test.ts`                                         |
| Frullani "proved" ln 2 for a smaller integral                      | Fixed                 | (2)          | `definiteTheorems.unit.test.ts` (calls `rateIn` directly)            |
| Reflection "proved" ∫₋₁¹ 1/x = 0                                   | Fixed                 | (3)          | `definiteTheorems.unit.test.ts`                                      |
| Fractional shapes read from samples                                | Fixed                 | (4)          | `fractional.unit.test.ts`                                            |
| Fractional order ⅓ became a 16-digit decimal                       | Fixed                 | (5)          | `fractional.unit.test.ts`                                            |
| Trig division in floats, so a 10⁻¹³ remainder vanished             | Fixed                 | (6)          | `techniques.unit.test.ts`                                            |
| Derivative cache keyed by tree only                                | Fixed                 | (7)          | `fractional.unit.test.ts`                                            |
| `limitOf(⌊1−x⁴⌋, 0⁺)` = 1                                          | Fixed                 | (8)          | `definite.unit.test.ts`, `limit.unit.test.ts`                        |
| Verification verdict a boolean, ∫√(x−100) unchecked                | Fixed                 | (9)          | probe (below)                                                        |
| `√x·√x → x` widened the domain                                     | Fixed, conservatively | (10)         | `radicals.unit.test.ts`. **decision** A below                        |
| Step derivatives at tangencies, e.g. ⌊x²⌋ at 0                     | Prose fixed           | (11)         | `differentiate.unit.test.ts`. **decision** B below                   |
| J₃₂(0) = 1, J½(0) = 0.636 on the GPU                               | Fixed                 | (12)         | `fieldFunctions.int.test.ts` "hold relatively". **decision** C below |
| Mittag-Leffler E₁,₁(−30), E₁,₁(100)                                | Fixed                 | (13)         | `special.unit.test.ts`, GPU test                                     |
| CPU Fresnel C(1024), ζ(−12), erfc tail; GPU Beta(20,20) and others | Fixed                 | (14)         | `special.unit.test.ts`, GPU test                                     |
| Graph collisions (α) and a call head read as a definition          | Fixed                 | (15)         | `graphNames.unit.test.ts`                                            |
| Validator exited 0 on failures                                     | Fixed                 | (16)         | `scripts/check-special-functions.cjs` (0 failures now)               |
| x²/√(2x²+3) refused                                                | Fixed                 | (17)         | probe                                                                |
| Ci(x) for cos x/x at x < 0                                         | Fixed                 | (18)         | `specialIntegrals.unit.test.ts`                                      |

Notes on each change:

1. **Parameter limits** (`limitRewrites.ts`)
   - "Every value" is claimed only when every function in the expression is defined on the whole real line, and the grid has no value without an approach.
   - The check grid is now the 41 whole numbers and halves in [−10, 10], not four values. Any disagreement refuses the formula.
   - `fold` writes `√(u²)` as `|u|`. The review's example now returns `|a−7|`, says it holds where the expression is defined, and names a = 7.
   - A derivative the differentiator doesn't know ends this route instead of throwing.
2. **Frullani** (`definiteTheorems.ts`): `rateIn` reads exact polynomial coefficients instead of sampling at x = 0, 1, 3. `ln(A + B cos x)` is read exactly too, and π bounds are compared exactly instead of within 10⁻¹⁴.
3. **Reflection**: a symmetry answer needs no interior singularity, and |f| must integrate on each half. Sampling f itself was not enough, because an odd pole cancels in the numbers just as it does in the false proof.
4. **Fractional shapes**: the rate in e^{bx}, sin(bx) and cos(bx) is read off exact polynomial coefficients. The special-integral shape readers were changed the same way (`specialIntegrals.ts`).
5. **Fractional order**: `exactOrder` reads the order from its LaTeX: `\frac{p}{q}`, an integer, or a decimal, so 0.7 is exactly 7/10. π and √2 stay symbolic.
6. **Trig division** (`trigCancel.ts`): BigInt rationals throughout. The division also checks quotient × divisor = numerator exactly.
7. **Derivative cache**: a WeakMap from tree to a per-variable list, extended rather than rebuilt for higher orders.
8. **Step limits** (`definite.ts`):
   - A step function whose argument lands on a jump is no longer substituted. Its side is proved with `eventualSign`.
   - `sign` and `round` get the same rule.
   - `floor` and `ceil` of exact rationals use BigInt division.
9. **Verdicts**: `compareOnSamples` returns agree, disagree or insufficient.
   - A disagreement is never shown.
   - Insufficient evidence is shown as "Proved, not checked", with a note.
   - Check points run out to ±1000.
   - The panel already refused on disagreement; the Calculus tab now does too.
10. **Radical domains** (`radicals.ts`): a merge that turns an even root into a power without one is kept only when the base is provably positive, as in x² + 1. Otherwise the input comes back unchanged.
11. **Step derivatives**: the prose now says ⌊u⌋ has no derivative only where u _crosses_ a whole number, and that a tangency like x² at 0 has derivative 0.
12. **BesselJ**:
    - The GPU and CPU trapezoid rules size N by the order as well as |z|, up to 128 points on the GPU; the shader returns undefined beyond that.
    - J_n(0) is exact.
    - The GPU and the Desmos definition both return undefined for a fractional order.
13. **Mittag-Leffler**: z < 0 uses the closed form for a = 1 with whole b, and the asymptotic expansion past |z|^{1/a} = 6 (GPU) or 14 (CPU). The switch points come from measured crossovers, checked against erfcx and cos. The CPU series runs in log space, so z = +100 is finite.
14. **Accuracy**:
    - CPU:
      - ζ uses the functional equation below ½, with exact trivial zeros and ζ(0) = −½.
      - erfc uses a continued-fraction tail.
      - Fresnel uses NR's series and continued fraction, with phase reduction.
      - BesselJ uses the sized trapezoid rule.
    - GPU:
      - Beta through log-gamma.
      - ψ reduces its argument before tan(πx).
      - li computes ln z near 1 from z − 1.
      - erfc uses a continued-fraction tail.
      - erfi uses its asymptotic form past 5.
      - Fresnel reduces its phase exactly.
      - The complex reciprocal is scaled.
    - Every value checked in the review's grid now matches its reference to under 5×10⁻¹³ (CPU) and within the GPU test's relative tolerances.
15. **Graph names** (`graphNames.ts`): Greek names are scanned and renamed locally (α to α₁), and a line is a definition only when an `=` follows its head. The shared scanner is untouched, because Vector Tools depends on it.
16. **Validator**: counts missing, non-finite and out-of-tolerance values, prints absolute and relative error, and exits non-zero.
17. **Quotient powers**: `(a/b)ⁿ` now distributes in the trigonometric substitution.
18. **Ci and Chi**: `cos(ax)/x` integrates to Ci(|ax|), and `cosh(ax)/x` to Chi(|ax|).

## Decisions for the maintainer

- **A. Domains after simplifying.** The code now keeps the original form whenever a simplification would widen the domain. The alternative is to show the simplified form with its restriction, for example `x (x ≥ 0)`, and draw it restricted.
- **B. Step-function graphs.** "Add to graph" for d/dx ⌊x⌋ draws y = 0, which fills in the points where there is no derivative. Options:
  - draw it with the jumps excluded (Desmos restrictions); or
  - leave it, with the note.
- **C. BesselJ of real order.** It is now refused (undefined) for a fractional order on the GPU and in the graph, while the CPU computes it by series. Options:
  - keep it refused; or
  - add a real-order algorithm to all three, which is a project of its own.
- **D. Principal values.** ∫₋₁¹ 1/x is reported as divergent. Options:
  - offer a separate, explicitly chosen principal-value operation; or
  - keep ordinary integrals only.
- **E. Audio Lab typing.** Options:

  - install the names only while its panel is open;
  - never install them; or
  - configure only its own editable fields.

  It needs testing with each install order whichever is chosen.

- The review's ranked list (items 1–20) stands as the plan. Its first two items, proof hypotheses and verdicts, and exact coefficients and domains, are largely what these commits did. The rest is not started.

## Not done

- **Degree mode.** The Desmos definitions of Si, Ci, Fresnel and BesselJ integrate sin and cos, so they inherit the graph's angle mode and are wrong in degrees. There's no measured way yet to force radians inside a definition. They should be tested in degree mode, and either rewritten or marked radian-only.
- **Shader edge cases.** The continued fractions still return their last iterate when they run out of steps, with no convergence flag. erfi's asymptotic form is used from 5, which is accurate there but not checked against a driver.
- **Untidy answers.** `∫x²/√(2x²+3)` and `∫√(3x²+5)` are correct but untidy (`2^{−1/2}`, `√3` outside a sum).
- **Engine work** from the review's list:
  - a Taylor certificate for parametric limits;
  - King's rule proved by cross-multiplication;
  - long step intervals split by whole periods;
  - the c ≠ 0 forms of `∫dx/(x√Q)`.
- **Timing method.** `scripts/perf/special-shaders.mjs` does not yet add an empty-shader control, alternate A/B order, or use timer queries.
