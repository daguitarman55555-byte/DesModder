# Series and limits: native-row mock-up

Built against DesModder feature/vector-tools-foundation at fbe4967 on 2026-12-07. This is an executable prototype, not a production plugin or a universal symbolic solver. Production engines are unchanged.

Open index.html with internet access for Desmos's own calculator script. engine.js is already bundled. The source imports the fork's parser, symbolic differentiator, exact constants, limit engine, calculus mock-up and evaluator bridge; rebuilding requires this repository. There is no answer lookup table in the solver: cases.json supplies test inputs and expected answers only.

## Verified here

`test-log.txt` records 16 passing Jest tests using the downloaded native Desmos parser in jsdom: all twelve supplied examples and four refusal/source-routing checks. Exact constants are checked numerically to ten decimal places as regression tests; the adapter's theorem explanations, not those comparisons, justify the mathematical identities. `build.mjs` completed successfully with esbuild. These checks are not a full TypeScript type check.

The dilogarithm derivative comes from differentiating the geometric closed form and simplifying exact special values. Its emitted expression is an expanded equivalent of 72(1−ln2)/(12+π²−6ln²2)². Li₂(1/2) is already known to the fork. The shared special-function installer supplies Li₂ to Desmos as an integral when needed.

The floor-forced ODE example uses a deliberately narrow theorem recognizer. The accumulated angle is arctan(floor x)−π/4 plus the fractional interval's contribution; it tends to π/4 without meeting a tangent pole. This is not a general ODE asymptotic solver. Integer forcing jumps are interpreted piecewise, not as a classical differentiable solution at every integer.

## Use and verification

From the repository root:

```sh
node docs/mockups/series-limits/build.mjs
node node_modules/jest/bin/jest.js --config docs/mockups/series-limits/jest.config.json --runInBand docs/mockups/series-limits/engine.unit.test.ts
node docs/mockups/series-limits/shots.cjs
```

Set CHROME_PATH to a working Chrome executable if needed. The screenshot runner loads the real calculator, checks each answer and label, checks original source preservation, reloads saved state and writes docs/assets/series-limits-<case>.png. It records end-to-end case latency, not renderer FPS. It must finish without errors before the live mock-up is accepted.

## Reading the graph

Each recognized row receives its result and a “Why” disclosure. Series draw finite partial-sum points and, when known, their sum as a horizontal line. Finite samples never establish convergence. Limits draw the approach expression and a horizontal limit line when finite. Oscillation has no fabricated line. “One side only” is separate from a two-sided answer. Ordinary expressions remain Desmos expressions.

The pencil disclosure changes the number of partial sums drawn (1–300). Reset restores the session default; “Use for all series” updates that default. These settings are currently session-only. Original input LaTeX stays in the graph model: replacements and plots are evaluator copies. Special functions use the fork's existing helper-definition installer.

## Coverage and boundaries

Implemented sum families: geometric, integer p-series from one, the alternating harmonic series, the specified arctangent telescoping family, and the nonzero-term divergence test. Parameterized geometric sums carry |r|<1. A derivative of a geometric function starting at one uses its local closed form. Generic limits delegate to the existing calculus engine, including ordinary function dependencies.

Not implemented: a general ratio/root/comparison-test search, arbitrary telescoping discovery, general parameter-domain certification, arbitrary ODE limits or numerical ODE asymptotic estimates, all special-function identities, transfinite/generalized summation, and proof generation for every possible expression. Unknown sums are explicitly Undecided. A numeric estimate agreeing with a named constant does not establish exact equality. Arbitrary expressions cannot be promised a universal terminating solver.

Some theorem recognition is intentionally syntactic and may refuse equivalent notation. Geometric derivative neighborhood reasoning assumes the ratio is continuous there; the adapter's floating-point domain precheck is not an interval certificate. This prototype needs domain-certification work before claiming all accepted input combinations are rigorous. No engine changes were made.

The ODE source and initial-condition rows themselves are not consumed by this standalone adapter: they may show native errors even though the dependent limit is solved. Full ODE Fields coexistence is still required. Limit approach curves referring to custom functions may also require evaluator definitions; arbitrary dependency graph routing is unfinished.

## Evidence ledger

| Claim                                               | Evidence                             | Status                                                                 |
| --------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------- |
| All twelve requested answers and labels             | engine.unit.test.ts, test-log.txt    | Run in jsdom, passed                                                   |
| Four guard/routing cases                            | same                                 | Run, passed                                                            |
| Browser bundle builds                               | build.mjs                            | Run, passed                                                            |
| Live calculator appearance and plots                | shots.cjs                            | Ran 2026-12-07: answers right, layout and plotting issues listed above |
| Screenshot for each feature                         | docs/assets/series-limits-<case>.png | Produced 2026-12-07                                                    |
| Browser launch                                      | shots.cjs                            | Works on Rafael's machine                                              |
| Real-key typing of lim, infinity and arrow commands | none                                 | Not verified; no new keyboard aliases installed                        |
| Save/reload and source preservation live            | shots.cjs                            | Script written, not run successfully                                   |
| Cursor safety, row layout, removal cleanup          | source inspection                    | Not live tested                                                        |
| UI responsiveness on Rafael's Iris Xe laptop        | none                                 | Not measured                                                           |
| Full type check / full fork regression suite        | none                                 | Not run for this prototype                                             |

## Checked live, 2026-12-07

Rebuilt from engine.ts in this repository (the zip's bundle was not used); the 16 jsdom tests pass against the tree at 4dd10801. shots.cjs then ran in Chrome against the live calculator: all twelve cases reach their label and value, the typed LaTeX is preserved, a saved state reloads, and there are no page errors. Screenshots are docs/assets/series-limits-<case>.png; browser-results.json has the timings (about 150–200 ms a case, 1.3–1.6 s for the first case and for the dilogarithm).

shots.cjs had a race: it waited for `results.target` to read Exact, which the previous case's answer already did, so the harmonic series was checked against π/4. It now clears the results before each case.

What the screenshots show and the tests cannot:

- The answer block is cut off at the left of the row: "Exact" shows as "ct", "Why" as "hy", "Symbolic" as "bolic".
- The telescoping series draws nothing: no partial-sum points, no y = π/4.
- On the Li₂ row, the |r| < 1 condition is printed as raw LaTeX text, and the closed form shows a stray ^1.
- `\lim` is not a Desmos command, so the limit rows show "li m" with the arrow as a subscript.
- The ODE limit's source rows are not read (as noted above). The answer 1 comes from a recognizer that matches that one equation and y(1) = 0 as text, and the telescoping, alternating and p = 2 answers are text matches too. These are recognizers for the supplied examples rather than general methods.

## Choices still open

Native lim typing versus an explicit insertion action: an insertion action avoids changing ordinary word typing; automatic commands need real-key collision tests. Exact-only answers versus numerical estimates beneath unresolved rows: estimates should carry a tolerance and method and must never be relabelled Exact. Session-only plot settings versus graph-persisted metadata: persistence needs integration with the fork's established state format. No production default was changed.

This package completes the current answer-adapter prototype and its reproducible tests. It does not complete the entire attached brief or establish that any series and limit works. Browser acceptance, general ODE dependencies, richer convergence proofs, typing checks and persistent row settings remain explicit work items.
