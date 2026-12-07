# Infinite series and limits in Desmos rows — build brief for a mock-up

Written 2026-12-07 for GPT (Work, with repository access), at Rafael's
request. What he asked for, in his words:

> also we need to add infinite series and limits, so make a prompt for gpt to
> create a mock up of that

> make sure that all answers for problems give exact constants and can also
> be worked symbolically

The occasion was nine dailyintegral.com problems typed into Desmos with the
extension. Two of them need exactly what this brief is about:

- `f(x) = Σ_{n=1}^{∞} (Li₂((1+x)/(1−x)) − Li₂(1/(1−x)))ⁿ`; find `f′(−1)`.
  Desmos refuses the row ("Summation bounds must be finite numbers").
- `y′/(1+y²) = arctan(1/(⌊x⌋²+⌊x⌋+1))`, `y(1) = 0`; find `lim_{x→∞} y(x)`.
  No row can ask for a limit at all.

Paste everything below the line.

---

You are building a **mock-up** for a DesModder fork in TypeScript:
repository `daguitarman55555-byte/DesModder`, branch
`feature/vector-tools-foundation`. Build on the commit named in the message
that sends you this brief, or on the branch tip if none is named.

The mock-up adds **limits and infinite series typed into ordinary Desmos
expression rows**, answered under the row, exactly when an exact answer
exists, and drawn. Claude, working in the repository, will clean the result
up and move it into the `vector-rows` plugin. So clarity, honest
measurements and a ledger of what you verified matter more than polish.

Rafael judges a big feature from a small interactive mock-up that really
behaves: real rows on a real Desmos graph, real answers from the real
engines, not pictures of what it would look like.

## The direction this must follow

- **Everything is typed in rows.** The goal is to remove tabs: no panel, no
  tab, no dialog. A limit or a sum is a row, like `∫` and `d/dx` already are
  (`src/plugins/vector-rows/calculus.ts`). Settings for a row live behind the
  pencil next to its badge; "Use for all" makes them the new default.
- **Research-grade engine, AP-level words.** Decide with proofs, beyond what
  the College Board asks. Explain simply, with the depth one tap away.
- **Exact first, and never a false exact.** The badge under a row is one of
  Exact, Symbolic, Series or Numerical (see `CalculusLabel` in
  `src/plugins/vector-rows/calculus.ts`). Exact means proved. A value
  recognised from digits (`src/calculus/recognize.ts`, PSLQ) is a candidate:
  it may be shown as "matches", never as Exact, unless a proof backs it.
- **Always graphable.** Every row draws something: the partial sums against
  n, the function near the point of the limit, and the answer as a line.
- **Desmos's LaTeX format** for anything written back into the graph:
  `\left(…\right)`, `x^{2}`, never `x^2`. There is a test for it.
- **Textbook notation**: `Li₂`, `ζ`, `Γ`, `⌊x⌋`. Names Desmos lacks are
  added as Ei and Si already are: see `docs/mockups/notation/README.md` and
  the header of `src/symbolic/operatorTyping.ts`.

## Read first

1. `docs/VECTOR_TOOLS_BRIEFING.md` §5, §6 and §10: what Desmos allows,
   decisions that look like bugs and are not, and the rules a change meets.
2. `src/plugins/vector-rows/calculus.ts` and `index.ts`: how a derivative or
   an integral row is read, worked out, labelled and drawn today, including
   the hidden helper rows that define Si for Desmos.
3. The engines. They exist and are tested; reuse them, don't rewrite them:
   - `src/calculus/limit.ts`: `findLimit`, limits decided with proofs, one
     side at a time, with floor, sign and piecewise handled per side.
   - `src/calculus/limitSteps.ts`: the routes a textbook would take
     (L'Hôpital, standard limits, leading terms), each step at three depths.
   - `src/calculus/definite.ts`: `limitOf`, `seriesLimit`, improper
     integrals.
   - `src/calculus/asymptotic.ts`: limits at infinity, growth comparison.
   - `src/calculus/powerSeries.ts`, `series.ts`, `seriesSum.ts`: Taylor
     coefficients and general terms.
   - `src/calculus/recognize.ts`, `pslq.ts`, `specialConstants.ts`: digits
     back to constants; γ, ζ(3), Catalan's G with Desmos definitions.
   - `src/calculus/specialValues.ts`: known values of special functions.
4. `docs/UPGRADE_ROADMAP.md`, Physics Lab "Next upgrades" items 1 and 2: the
   Series and Sums tabs planned before the tabs were dropped. Their content
   is what these rows should do.
5. `docs/mockups/notation/`: the shape of a mock-up here (`engine.ts`,
   `build.mjs` to bundle it, `index.html` on Desmos's public API,
   `shots.cjs` for checks and pictures).

## Measure Desmos first

Before designing, measure on desmos.com/calculator and record it in the
README:

- what `\sum_{n=1}^{\infty}` does in a row, and whether typing `infinity`
  or `inf` in a bound gives `\infty`;
- what `\lim_{x\to\infty}` does: can it be typed at all (MathQuill command,
  `autoCommands`, or must a typed word be rewritten, as `nabla` is)? Does
  it survive editing, save and reload?
- whether `x\to a` and `n\to\infty` can be typed, and how they are stored;
- how large a finite sum Desmos evaluates before it slows, so the mock-up
  knows when partial sums need acceleration.

## What the rows do

### Infinite series

`\sum_{n=1}^{\infty} a_n` in a row:

1. **Closed form when one exists, proved.** In order:
   - geometric `Σ rⁿ`, including the problem above, where `r` is a
     function of x: the sum is `r/(1−r)` **with its condition `|r| < 1`
     stated and checked**, and the row then defines a function Desmos can
     differentiate;
   - telescoping sums, including `arctan` differences:
     `Σ arctan(1/(n²+n+1)) = Σ (arctan(n+1) − arctan n) = π/2 − π/4`;
   - p-series and ζ values, `Σ 1/n² = π²/6`;
   - power series of known functions (`Σ xⁿ/n! = eˣ`), through
     `series.ts` in reverse;
   - hypergeometric terms by Gosper's algorithm, when time allows.
2. **Convergence, named and proved** when there is no closed form: ratio,
   root, integral, comparison, alternating series. The test that decides is
   named in plain words under the row, its proof one tap away.
3. **The value anyway**, by acceleration (Euler–Maclaurin, Richardson,
   Levin), with the digits it is sure of, read back by the recogniser as a
   "matches" candidate.
4. **Divergence said plainly**, with the test that proves it.
5. **Drawn**: the partial sums `S_N` against N, and the limit as a line.

### Limits

`\lim_{x\to a} f(x)`, `x→a⁺`, `x→a⁻`, `x→∞`, `n→∞` in a row:

1. The value from `findLimit`, Exact when proved, with "does not exist"
   and "one side only" kept distinct, as `limit.ts` keeps them.
2. The route, from `limitSteps.ts`, one tap away, in AP words.
3. **Limits of things defined in other rows**, which the problem needs:
   - a function `f(x) = …` defined in another row;
   - **an ODE's solution**, `lim_{x→∞} y(x)` with `y` from an ODE Fields
     row (`src/plugins/ode-fields`). There it should try exact first: a
     separable equation `y′/g(y) = h(x)` gives `G(y) = ∫ h`, and the limit
     is `G⁻¹(∫₁^∞ h)`; with `h` a step function of `⌊x⌋` that integral is
     the series above. When no exact route exists, the value comes from the
     numerical solution, labelled Numerical, with how far it was integrated.
4. **Drawn**: the function near `a`, the approach marked, the limit as a
   point or a horizontal line.

## Test cases with known answers

Each must give the answer shown, and the label shown. They were checked
with mpmath to 20 digits on 2026-12-07.

| Row                                                                    | Answer                                            | Label |
| ---------------------------------------------------------------------- | ------------------------------------------------- | ----- |
| `Σ_{n=1}^{∞} (1/2)ⁿ`                                                   | 1                                                 | Exact |
| `Σ_{n=1}^{∞} 1/n²`                                                     | π²/6                                              | Exact |
| `Σ_{n=1}^{∞} arctan(1/(n²+n+1))`                                       | π/4                                               | Exact |
| `Σ_{n=1}^{∞} 1/n`                                                      | diverges (integral test)                          | Exact |
| `Σ_{n=1}^{∞} 1/n³`                                                     | ζ(3) ≈ 1.2020569                                  | Exact |
| `Σ_{n=1}^{∞} (−1)ⁿ⁺¹/n`                                                | ln 2                                              | Exact |
| `f(x) = Σ_{n=1}^{∞} (Li₂((1+x)/(1−x)) − Li₂(1/(1−x)))ⁿ`, then `f′(−1)` | `72(1−ln 2)/(12+π²−6 ln²2)²` ≈ 0.0612851303671916 | Exact |
| `lim_{x→0} sin(3x)/sin(5x)`                                            | 3/5                                               | Exact |
| `lim_{x→0⁺} x ln x`                                                    | 0                                                 | Exact |
| `lim_{x→∞} (1+1/x)ˣ`                                                   | e                                                 | Exact |
| `lim_{x→0} sin(1/x)`                                                   | does not exist (oscillates)                       | Exact |
| `lim_{x→∞} y(x)` with `y′/(1+y²) = arctan(1/(⌊x⌋²+⌊x⌋+1))`, `y(1) = 0` | 1                                                 | Exact |

For the Li₂ problem: at x = −1, `Li₂(0) = 0` and `Li₂(1/2) = π²/12 − ln²2/2`,
so the ratio is `r = ln²2/2 − π²/12 ≈ −0.5822` and `|r| < 1`; with
`f = r/(1−r)`, `f′ = r′/(1−r)²` and `r′(−1) = (1 − ln 2)/2`. Desmos has no
Li₂: say how you define it for Desmos (`specialConstants.ts` shows the
pattern), and whether `specialValues.ts` already knows `Li₂(1/2)`.

## What to deliver

- `docs/mockups/series-limits/`: `engine.ts`, `build.mjs`, `index.html`,
  `shots.cjs`, `README.md`, in the shape of `docs/mockups/notation/`.
- `index.html` shows a Desmos graph with the table's rows already typed in,
  each answered and drawn, and lets Rafael type new ones.
- `shots.cjs` checks every row of the table against its answer and label,
  and saves a picture of each.
- The README records what you measured in Desmos, the design decisions with
  their reasons, what is left, and a **ledger**: for every claim, whether
  you ran it or only read the code.

Your container has blocked websites and extensions in Chromium before, and
could not run npm test or tsc. If it still can't, don't claim anything ran.
Write the scripts, mark the claims as read-only in the ledger, and the
developer runs every script on the real page.

Don't decide trade-offs for Rafael. Where there is a real choice, such as
what a typed `lim` should become, or whether a Numerical answer belongs
under a row that asked for an exact one, build the one you recommend, and
list the others with what each costs.
