# Coverage audit and interpretation

Date: 2026-12-07. Baseline: `aabbdfc` on `feature/vector-tools-foundation`; full SHA in catalogue.json. The branch was fetched before finalizing this audit. The initial checkout at fbe4967 was stale; the updated baseline includes the live-tested series/limits mock-up, typed lim, row Feynman integration, determinant expressions, vector/field pencils and field flow. These existing features are not counted as missing by themselves.

## What the 400 entries mean

Each entry is a distinct **problem contract**: mathematical operation, generalized inputs, assumptions, desired output and acceptance oracle. These are research specifications for expanding coverage. They are not 400 worked solutions, ready-to-paste Desmos rows, or 400 independently reproduced bugs. The acceptance oracle states what a future test must check; the proposed method has not been implemented by this research task.

The catalogue contains exactly 50 integrals, 50 derivatives, 50 limits, 50 series, 50 ODEs, 50 PDEs, 50 vector problems and 50 matrix problems. No entry merely changes numerical coefficients of another. Some contracts share mathematical machinery: pseudoinverse and least squares can share SVD; ODEs and PDEs can share implicit stepping; stochastic integration and Itô differentiation share stochastic calculus. “Distinct” does not mean mathematically disjoint or requiring 400 unrelated algorithms.

A feature is counted against its **full generalized contract**, not the easiest special instance. A numerical curve is not an exact symbolic family; a Cartesian gradient is not a metric-aware gradient; a local ODE trace is not a global boundary-value solution. Existing special cases must be retained as positive controls when building new tests.

## Evidence strength

| Status                              | Count | Meaning                                                                                                                                                                                                                                                             |
| ----------------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| row_interface_gap                   |    52 | All 50 arbitrary-size matrix tasks require an input/operation path beyond the current 2×2 plane-map reader. VEC-01 requires n≥4, and ODE-49 requires order≥5. Representative route rejection is tested. This does not mean all 52 mathematical tasks were executed. |
| source_scoped_generalization_target |   348 | Inspected engines do not establish the full requested contract. Missing specialized semantics, certification, topology, geometry or parameter scope is the target. These are not individually reproduced solver failures.                                           |

It would be misleading to claim 400 confirmed failures from eight probes. A stronger claim needs a new adapter and test for each problem. Some of the 348 may already have more partial support elsewhere in the fork than the inspected paths show. Their evidence_files list tells the implementer where to begin; it is not an exhaustive proof of absence throughout the repository.

## Concrete source evidence

- `src/plugins/vector-rows/matrix.ts:104`: matrix input rows require exactly two rows with two entries. The newly added determinant route operates on that matrix model. General rectangular matrices, n≥3 factorizations and matrix functions require a broader representation.
- `src/plugins/vector-rows/syntax.ts:498`: graph vector rows are two or three components, with calculator-dependent restrictions. Higher-dimensional algebra should work without pretending every vector can be drawn directly in 3D.
- `src/plugins/ode-fields/notation.ts:31`: orders above four are explicitly refused. The probe verifies order five is refused and order four remains accepted.
- `src/calculus/transforms/fourier.ts:350`: a real-axis pole needing a principal-value integral is explicitly refused in that transform route. This is direct evidence for a semantics gap, not evidence that ordinary improper integration is absent.
- `src/calculus/limit.ts:189`: findLimit receives a scalar node, one variable and a bound/side. The catalogue asks for additional notions such as uniform limits, cluster sets, weak/operator limits and stochastic convergence; these need an explicit type and topology.
- `src/symbolic/differentiate.ts`: scalar AST differentiation has named-function rules and explicit refusals. A functional derivative, a distributional derivative and a matrix Fréchet derivative are different mathematical objects and cannot be introduced by simply adding a spelling.
- `src/calculus/fractional.ts`: several fractional derivative definitions already exist. The targets deliberately ask for variable order, operator-domain definitions, or fractional _equation solving_, not basic constant-order differentiation again.
- `src/plugins/ode-fields/implicit-trace.ts`: implicit first-order branch following already changes parametrization near folds and stops at ambiguous continuations. ODE-38 asks for the **complete local branch graph**, which is beyond following one branch. Existing fold handling must not be described as absent.
- `src/plugins/ode-fields/pde.ts`, `stiff.ts`, `shocks.ts`: structured-grid evolution, higher spatial orders, stiff stepping, conservation-law systems and boundary treatments already exist. The PDE targets demand new geometry, constraints, solution concepts or nonlocal/phase-space objects rather than renaming an existing heat equation.

source-manifest.json stores full-commit URLs and SHA-256 hashes for the inspected files. Source comments can lag implementation; the audit uses explicit restrictions where available and labels broader inferences accordingly.

## Tests actually run

`gap-probes.log`: eight passing Jest tests against the current source. Four representative matrix sizes (3,4,5,8) are rejected; a 2×2 control is accepted; a four-component vector row is unsupported; order five is refused; order four is accepted. These are read-only probes of existing behavior, not newly implemented features.

`validation.json`: generated count checks, unique IDs/titles/problem forms and category totals. Semantic distinctness was reviewed editorially; string uniqueness cannot prove it.

No 400-case mathematical solver run, browser acceptance, full fork test suite or performance benchmark was performed. No screenshot was fabricated. This research adds no production solver behavior.

## How to generalize safely

For every entry, first support the stated admissible family, then widen only when the proof or numerical method permits it. Keep symbolic parameters until branch, sign, rank, domain and convergence decisions require assumptions. Explicitly retain exceptional parameter sets. Distinguish ordinary, principal-value, finite-part, weak, stochastic and regularized answers.

A minimal future test set per entry should include: one admissible nontrivial instance; one singular/boundary or incompatible-data instance; one parameter limit connecting it to an existing covered case; and a metamorphic check based on the entry's acceptance oracle. A request for all solutions must not be passed by returning one branch. When input is ill-posed, a precise refusal is correct coverage.

Do not use a decimal match or integer-relation search alone to label an answer Exact. Use a theorem with domain assumptions, a symbolic certificate, or retain a Conjecture label. Numerical PDE/ODE solutions require tolerance and domain/time extent; they are not global existence theorems. Some advanced problems may have no general closed form, no unique solution, or no finite terminating decision algorithm.

For arbitrary functions, kernels, domains, probability laws or operators, certification presumes an explicit computable representation and the regularity/positivity/tail witnesses required by the method. The program must not invent those witnesses. When they are unavailable it should return an exact representation, a clearly scoped numerical estimate, or an unresolved result.

Additional artifact checks: all 400 JSON records and Markdown entries have the required fields; the offline viewer inline JavaScript passes Node syntax checking. The viewer was not rendered in a browser during this research pass.
