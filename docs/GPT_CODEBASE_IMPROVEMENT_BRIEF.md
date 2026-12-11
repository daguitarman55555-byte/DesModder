# How to improve the whole extension's code — research brief

Written 2026-12-11 for GPT (Work, with repository access), at Rafael's
request: _"make a prompt for gpt to research how to improve all of the code
for our extension"_.

Paste everything below the line.

---

You are reviewing a browser extension for the Desmos graphing calculator.
It is a DesModder fork in TypeScript. The repository is
`daguitarman55555-byte/DesModder` and the branch is
`feature/vector-tools-foundation`; its head is `34e81a19` as of 2026-12-11.
It holds about 153 000 lines of TypeScript outside tests. Your job is to find
out how to make **all of it** better: more correct, faster, smaller, easier to
change and better tested. Then rank what you find by payoff for effort.

**Read the code before proposing anything.** Every claim you make needs a
file and line, a command you ran, or a script for the developer to run. Do not
offer a general best-practice list with no evidence from this repository. When
a question needs a real browser to answer, say so and write the script. The
developer will run it and send the numbers back. `scripts/perf/probe.cjs` and
`scripts/coverage-live.cjs` are the existing probes; extend them rather than
starting over.

## Read first, in this order

1. `docs/DEVELOPMENT.md` and `docs/PLUGINS.md`: how the extension is built and
   how a plugin is put together (`PluginController`, `static config`,
   `afterConfigChange`, localization in `localization/en.ftl`).
2. `docs/VECTOR_TOOLS_BRIEFING.md`, especially §5, §6 and §10:
   - §5 is what Desmos, DCGView and WebGL actually allow.
   - §6 lists decisions that look like bugs and are not.
   - §10 is the rules a proposal must satisfy.
3. `docs/VECTOR_TOOLS_ARCHITECTURE.md`, `docs/PHYSICS_LAB_HANDOFF.md`,
   `docs/AUDIO_LAB_HANDOFF.md` and `docs/NATIVE_ODE_FIELDS.md`.
4. `docs/UPGRADE_ROADMAP.md`. It already ranks the known open work. Say which
   items your findings overlap with; do not re-list them as new.
5. `docs/SHARED_SIMPLIFIER_PLAN.md` and
   `docs/CALCULUS_AND_SPECIAL_FUNCTIONS_REVIEW.md`, for the symbolic engine.

## The areas, and their size

| Area                | Where                                           | Lines  | Test files |
| ------------------- | ----------------------------------------------- | ------ | ---------- |
| Calculus engine     | `src/calculus/`                                 | 39 900 | 42         |
| GPU field rendering | `src/field-rendering/`                          | 25 800 | 44         |
| Vector Tools        | `src/plugins/vector-tools/`                     | 20 200 | 11         |
| ODE Fields          | `src/plugins/ode-fields/`                       | 15 400 | 27         |
| Symbolic core       | `src/symbolic/`                                 | 9 600  | 18         |
| Expression rows     | `src/plugins/vector-rows/`                      | 9 300  | 10         |
| Physics Lab         | `src/plugins/physics-lab/`                      | 6 300  | 2          |
| Audio Lab           | `src/plugins/audio-lab/`                        | 5 600  | 8          |
| Upstream DesModder  | the other plugins in `src/plugins/`, `src/*.ts` | rest   | upstream's |

The largest single files:

- `vector-tools/index.ts` (4 600)
- `VectorToolsPanel.tsx` (4 200)
- `ode-fields/index.ts` (3 800)
- `calculus/integrate.ts` (3 300)
- `PhysicsLabSession.ts` (2 800)
- `ode-fields/pde.ts` (2 600)
- `PhysicsLabPanel.tsx` (2 600)
- `vector-tools/model.ts` (2 300)
- `FluidSession.ts` (2 200)
- `vector-rows/index.ts` (2 100)
- `vector-rows/calculus.ts` (2 000)

## Rules a proposal must satisfy

These are the maintainer's. A proposal that breaks one is not useful.

- **It runs in a real desmos.com page inside an extension.** There is no
  server and no external service, and nothing leaves the machine. Chrome
  takes the Manifest V3 build (`npm run build`). Firefox takes Manifest V2.
- **Desmos cannot be taught new notation.** Its parser has no operator
  registry. Everything new is translated into ordinary Desmos LaTeX before
  the evaluator reads it; see `src/symbolic/notationInstall.ts`, which wraps
  `evaluator.popChangeSet`. Desmos internals (`Calc.controller`, `grapher2d`,
  the evaluator's change sets) can change without notice. Fragility there is
  a finding in its own right.
- **Separation between plugins.** One plugin must never import another.
  Shared code goes in a neutral package below both: `src/symbolic`,
  `src/calculus` or `src/field-rendering`. Flag any import that breaks this.
- **Correctness is not negotiable.** These are teaching tools. An answer that
  is not proved is labelled as such or not shown. A faster picture that looks
  different is a regression.
- **General methods, not special cases.** Use one theorem-based method per
  category with exact constants. Per-input tricks are a finding to remove,
  not a pattern to copy.
- **Trade-offs are the maintainer's.** Where an improvement costs something
  (behaviour, a setting, a dependency, bundle size), list the options and what
  each costs. Do not pick one.
- **Evidence is often a picture.** Many bugs here were invisible to
  assertions and obvious in a screenshot. Say which screenshot or live probe
  would prove each change.

## What to research

Cover every area above, upstream plugins included, though they deserve less
depth.

1. **Correctness hazards.** Look for code paths that can give a wrong answer
   silently. Bugs found in the last week show the kind to look for:
   - Desmos reads `Σ(…)·x` and `∏(…)·x` with `x` inside the sum. This put
     an Euler–Maclaurin term inside a product, and `ζ(2,1)` was off by 4e-8.
     Are there other LaTeX builders that emit a sum or product followed by
     a factor?
   - Desmos evaluates every branch of a piecewise. So a recursive
     definition whose base case is `n = start` never ends from a branch not
     taken. Where else does generated Desmos LaTeX depend on lazy
     evaluation?
   - `src/symbolic/special.ts` and `subscriptFamilies.ts` import each other.
     Loading the second first breaks (`SUBSCRIPT_FAMILIES is not
iterable`). Find every import cycle and say which ones are live hazards.
   - The row translator (`variableSubscripts.ts`) also runs over hidden
     definition rows. Their internal names (`k_{sf}`, `j_{sf}`, `t_{sf}`) use
     letters that are now function families. Is that safe, and is there a
     cleaner boundary?
2. **Duplication.**

   - There are two differentiators: `src/calculus/differentiate.ts`, with
     steps, and `src/symbolic/differentiate.ts`.
   - Several simplifiers and folds exist.
   - Physics Lab's mock-up engine is `docs/mockups/*/engine.js`, copied
     across mock-ups.
   - Panels repeat patterns.

   Say what should merge, in what order, and how to prove that nothing
   changed: same answers on the coverage suite in `docs/coverage/` and on
   the unit tests.

3. **Structure of the large files.** For each file over about 2 000 lines,
   propose a split along the lines the code already has. Do not propose a
   rewrite. Say how each split is tested.
4. **Performance**, beyond the GPU drawing already studied in
   `docs/VECTOR_TOOLS_PERFORMANCE_RESEARCH_BRIEF.md` and
   `docs/GPT_EFFICIENCY_AND_GENERAL_CAS_BRIEF.md` (do not repeat those).
   Measure or estimate the cost of:
   - the work done on every Desmos change set: notation translation, row
     context, `schedule()` in `vector-rows`, re-sending statements;
   - repeated parsing;
   - symbolic work on the main thread that could be cached or moved to a
     worker;
   - startup cost, and the size of the content script.
5. **Type safety and robustness.**
   - Find casts to `unknown as`, `any`, and unchecked access to Desmos
     internals.
   - Find renders that dispatch: making a HelperExpression inside a render
     throws and wedges the panel.
   - Find listeners and overlays that are not torn down when a plugin is
     disabled.
6. **Tests.**
   - Physics Lab has 2 test files for 6 300 lines. Which areas carry the
     most risk for the least coverage?
   - Which live-only behaviours (Desmos drawing, MathQuill typing, settings
     toggles) could get a cheap headless puppeteer check? The project already
     drives puppeteer with the built extension loaded.
   - Jest runs slowly under load, and some integration tests flake. Find the
     cause.
7. **Build and tooling.**
   - Chrome MV3 and Firefox MV2 builds, both from esbuild.
   - The pre-commit hook: prettier and eslint on staged files.
   - `npm run lint:types` is the real type check; `tsc -p .` checks nothing.
   - Dead code and unused exports.
   - Dependencies that could be dropped.

## What to deliver

A single Markdown report, `docs/CODEBASE_IMPROVEMENT_REPORT.md`, containing:

1. **A ranked table of findings.** One row per finding: the area; file and
   line; what is wrong or could be better; evidence; the proposed change;
   effort (hours); risk; and how to verify it (test, coverage run or
   screenshot).
2. **The top 10, in detail.** Each with the concrete change. A small patch
   is welcome where it makes the proposal clear. Patches must pass
   `npm run lint:types` and
   `npx jest --config ./jest-config/jest-unit.config.js`.
3. **Decisions for the maintainer.** List every place where a choice is
   needed, with the options and their costs.
4. **Scripts to run.** Every probe the developer should run, with the exact
   command and what number or picture to send back.

Keep the report in plain words. The maintainer reads it to decide what to
build next.
