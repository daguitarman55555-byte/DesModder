# Native ODE Fields — experimental build

This adds ODE Fields to the existing DesModder fork. Equations and initial
conditions belong in normal Desmos expression rows. Plotting starts on load and
on edits; opening a panel is never required. The existing DesModder settings menu
contains appearance and accuracy controls under Utilities → ODE Fields. Field
and curve colors follow their expression rows.

## Install the packaged Chrome build

1. Extract `desmodder-native-ode-fields-beta.zip`.
2. Disable your other DesModder installation for the test; both builds patch the
   same calculator and should not run together.
3. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**,
   and select the extracted `extension` directory containing `manifest.json`.
4. Reload an ordinary Desmos Graphing Calculator tab. ODE Fields is enabled by
   default in this build. The build is intended for desktop Chrome/Chromium,
   not the iPhone Desmos app.

## Try these native expression rows

| ODE row        | Initial-value rows  | Expected result                                                  |
| -------------- | ------------------- | ---------------------------------------------------------------- |
| `y'=x-y`       | `y(0)=1`            | Field and a numerical curve approaching `y=x-1` to the right     |
| `dy/dx=y(1-y)` | `y(0)=1/2`          | Logistic field and curve; use a native fraction for `dy/dx`      |
| `(y')^2=y`     | `y(0)=1`            | Two slope branches where `y>0`; traces stop at a branch merger   |
| `y'=1/x`       | `y(-1)=0`           | The curve stops before the pole rather than connecting across it |
| `y''=-y`       | `y(0)=1`, `y'(0)=0` | A cosine-like numerical curve; no fabricated first-order field   |
| `y''+2y'+y=0`  | `y(0)=1`, `y'(0)=0` | Damped second-order solution                                     |

Use LaTeX `\frac{dy}{dx}`, `\frac{d}{dx}y`, or primes in the native editor.
The notation layer also recognizes named dependent functions, dots with time
variable `t`, higher Leibniz derivatives, and `y^{(n)}` through order four.
Not every imaginable spelling is accepted. A function already defined in another
row keeps its ordinary derivative meaning.

An initial condition links to the nearest preceding ODE with the same dependent
variable in the same folder. Multiple `y(x0)=y0` rows create multiple trajectories.
For higher order, supply all derivatives below the equation's order at the same
initial point. Ambiguous duplicate derivative values are refused.

## Implemented mathematics

- First-order explicit equations and equations linear in the derivative, without
  requiring separability or an elementary antiderivative.
- Polynomial residuals in the highest derivative through degree eight, with
  numerical real-root isolation using derivative critical points and brackets.
- Differential forms `M dx + N dy = 0` in `x,y`; vertical field directions are
  retained. A vertical curve is not representable as a single-valued `y(x)` trace.
- Bounded sign-bracket searches for nonpolynomial implicit residuals. These are
  always labelled incomplete: tangent roots or roots outside the search interval
  can be missed.
- Adaptive Dormand–Prince 5(4) curves, with a two-stage L-stable SDIRK fallback
  after the explicit solver exhausts its budget. SDIRK uses Newton iteration,
  numerical Jacobians, pivoted elimination, and step doubling.
- Scalar higher-order ODEs through order four, reduced to first-order state
  systems. Plotting their solution curves requires the corresponding initial
  state. Coupled systems and phase-portrait controls are not implemented yet.
- Expression parameters, expanded user functions, supported scalar special
  functions, and Desmos degree/radian settings. Nested ordinary function
  derivatives currently require radian mode.

## Boundaries of this build

This is **not** a claim that every first-order ODE works flawlessly.

- Root isolation and local integration errors use floating-point arithmetic,
  not interval certificates. Ill-conditioned roots and long chaotic trajectories
  are not certified.
- An IVP may have no solution or infinitely many solutions. The displayed curve
  is not a uniqueness proof. Delayed departures from a non-Lipschitz equilibrium
  are not exhaustively enumerated.
- Branches are followed by sorted root order while the root count stays fixed.
  Traces stop at detected root-count changes. Singular branch switching is not
  resolved or exhaustively classified.
- Denominator guards block detected poles; unrestricted pathological
  discontinuities cannot be reliably located by finite sampling. Piecewise
  equalities, integrals, sums/products, lists, fractional/delay equations,
  differential-algebraic systems, and unsupported syntax are not general solvers.
- This version uses the ordinary linear 2D graph viewport. Nonlinear axis scales
  are not supported. Three-dimensional Desmos is not enabled for this plugin.
- Work and time budgets terminate expensive traces and mark incomplete rendering.
  Computation is currently on the page thread; a dedicated worker and measured
  Iris Xe performance remain follow-up work. There is no claimed 60 FPS benchmark.
- The bridge depends on Desmos internal evaluator methods. It changes only
  outgoing copies, preserving original LaTeX in models, save state and undo.
  Disabling the plugin resubmits the originals. Compatibility must be checked
  whenever Desmos changes those internals.

## Validation

The automated suite uses Desmos's downloaded native parser, analytic solutions,
known polynomial roots, mocked canvas rendering, an evaluator bridge harness,
and the actual native evaluator running in jsdom with a structured-clone polyfill.
It checks automatic drawing with settings never opened, parameter edits, source
preservation, disabling, and restoration of ordinary expressions.

Commands:

```sh
npm ci
npm run test:unit -- --runInBand src/plugins/ode-fields
npm run lint:types
npm run build
```

A complete real-browser installation test was **not** completed in the build
environment: Chromium could not create its required process socket. Unit tests
and successful packaging do not replace that test. Before declaring a stable
release, verify typing, undo/redo, save/reload, folder hiding, graph resizing,
native style menus, and coexistence with the other fork plugins in desktop Chrome.

## Review on merge into the foundation branch (2026-12-04)

GPT Work's draft was merged as it was, then reviewed against a real Desmos in
the integration harness. `ode-fields.int.test.ts` is now that missing browser
test. It runs alongside the Physics Lab and Vector Tools suites, which still
pass, and it writes the `docs/assets/ode-fields-*.png` pictures.

The mathematics held up in the browser: the field, both branches of
`(y')^2 = y`, the logistic and second-order curves are right in the pictures,
and Desmos reports no error on any ODE row. What the browser showed that jsdom
could not:

- **Every ODE row had a −10…10 slider.** The evaluator was handed `y=0` in
  place of each ODE row, which Desmos reads as a definition of y. It is now
  handed a blank statement.
- **Curves were re-integrated on every frame of a pan**, under a wall-clock
  limit. That made panning cost a full integration per curve, and let where a
  curve ended depend on machine load. Traces are now cached over three screen
  widths and redone only when the view leaves that range or the zoom changes by
  a factor of two. Step counts, not milliseconds, bound the work.
- **A curve leaving the screen was reported as "Curve stopped".** The growth
  bound is where the trace was told to stop, so it is no longer a failure.
- **Desmos's arithmetic.** `\sqrt[3]{y}` and `\log_b` were refused, and
  `y^{1/3}` was NaN below the axis. Desmos gives −2 for `\sqrt[3]{-8}` and for
  `(-8)^{1/3}`, which the integration test measures. Both now follow Desmos, so
  the textbook non-unique problem `y' = \sqrt[3]{y}` draws.
- **An integral's `dx`** could make a row look like a differential form. Rows
  with `\int` are no longer taken over.

## Exact solutions, and diagnostics on the action strip (2026-12-04)

Decided with GPT Work and Rafael: the solver moves down, and ODE Fields stays
its own plugin.

**The calculus engine is `src/calculus/`.** It was Physics Lab's `symbolic/`.
All 40 files moved as renames, since none depended on Physics Lab. Physics Lab
and ODE Fields now run the same solver.

**Exact solutions never block plotting.** The field and the numerical curve
draw first. The solve runs afterwards, one initial value per timer tick, and
its result is kept until the traces it was checked on change. `exact.ts`
accepts a particular solution only after these checks:

- it meets the initial value to 1e-9;
- its derivative, by converging central differences, is one of the original
  row's slopes, as compiled by `equation.ts` and not by the solver;
- it matches the numerical trace to 1e-3 relative. That says "same curve";
  the trace's own error grows near a blow-up.

Its domain ends at a pole or where the formula stops being finite, so the
added row carries a restriction: `y' = y²` through (0, 1) adds
`y=\frac{1}{1-x}\left\{x<1\right\}`. Equilibria are looked for before solving,
which keeps the y = y₀ solutions that separation divides away. When f is not
Lipschitz at the point, the diagnostic says other solutions can leave it.
That catches `y' = \sqrt[3]{y}` at the origin. It is a warning, not a list of
the other solutions: those are not enumerated.

**With no formula, the curve is still the accurate one.** `y' = cos(e^{y²})`
has no elementary solution. Its curve is checked against the independent
quadrature x(y) = ∫ dy / cos(e^{y²}) to 1e-6. It settles on the predicted
equilibrium √ln(π/2) to nine decimals. Where |y| ≳ 2, that field oscillates
faster than the mark spacing and the marks alias. The curves do not use the
marks.

**Diagnostics are on the row's action strip**, the
`expr-action-buttons` convention Pin Expressions uses, in edit-list mode. The
message is the tooltip and the accessible name, and tapping shows it as a
toast. A row with an exact solution gets a + that adds it as a dashed row in
the row's colour, which is Physics Lab's "Add to graph". Nothing is added to
Desmos's row DOM any more. The trade-off is discoverability: a diagnostic is
one click away (the wrench) rather than always visible.

**Curves through vertical tangents.** Rafael's test field is a planar system
written as one slope. With u = y − (3/10)sin 2x it is x′ = A x(x²−1) − x u,
u′ = A u + x²(x²−1), with A = ¼(½ − (x²−1)² − 2u²). Its denominator vanishes
along whole curves, and as y(x) problems its solutions end at every vertical
tangent. When a first-order, single-slope curve stops there, it is now
followed on as an integral curve of the slope field, by arc length. The
direction of travel is carried through each step, so the curve turns at the
fold instead of stopping. That draws the circles of `y' = −x/y` and the loops
of that field. On `y' = 1/x` it follows the asymptote without crossing it. Past
a vertical tangent y is no longer a function of x, so this is behind the
setting "Follow curves through vertical tangents", default on. The y(x) part
is still what an exact formula is checked against. The test is independent:
the traced curve stays within 5e-3 of the planar system's own trajectory,
integrated in time to 1e-11. See `docs/assets/ode-fields-loop-field.png`.

## Five stress fields (2026-12-04)

GPT Work sent five planar systems written as one slope: a four-leaf clover
limit cycle, a triple-ring vortex, a sinusoidal vortex lattice, a circular
vortex dipole and a quadruple spiral attractor. `gallery.fixtures.ts` holds
them with their systems and invariants. `gallery.int.test.ts` draws them live
(`docs/assets/ode-fields-gallery-*.png`), and `gallery.unit.test.ts` checks
every curve against its system integrated in time to 1e-11, and against each
exact invariant (G = 1 on the clover, r = 1, 2, 3, H constant on the lattice,
the dipole's circles x² + (y − C)² = C² − 1 and its solution y = 0).

They found three things the earlier fields had not:

- **An initial value on a vertical tangent was refused.** `y(1)=0` on the
  clover and `y(r)=0` on each ring are points where the cycle turns, so the
  row has no finite slope there. A start where the slope grows like
  1/distance on both sides now begins an integral curve. A fixed steepness
  cutoff missed (3, 0), where the slope 4·10⁻⁷ away is only 2·10⁵.
- **Curves went through equilibria.** A spiral into a focus has finite arc
  length, so the trace reached each focus of the quadruple spiral and came out
  on another trajectory. An integral curve now ends where it curls tighter
  than the close tolerance, or where the line field's doubled angle winds
  round a small circle about the point, which is a node, saddle or focus
  inside it.
- **Cycles have an unstable sense.** A line field has no time direction, so
  a cycle is stable traced one way and unstable the other. On the repelling
  ring r = 2 one sense drifted off before closing. Both senses are tried now,
  and either closing is the cycle.

GPT's note stands: a slope field cannot show the direction of circulation,
or whether a cycle attracts or repels. Those belong to the planar system, not
to the row. Showing them would need a system row (ẋ, ẏ), which is not built.

Still open:

- **Second-order exact solutions.** `solveSecondOrder` exists, but
  `particularConstant` fits one constant and these need two.
- **Parameters are inlined.** A slider value appears as its number in the added
  formula, not as its name.
- **The field is drawn on a 2D canvas**, not the shared WebGL renderer. That
  renderer would first need row colours and several branches at a point, and
  a measured gain.

## Starting points in the row, and planar systems (2026-12-04)

Built from the mock-up in `docs/mockups/ode-systems`, with Rafael's answers
to its five open choices:

1. **Starting points are typed in the ODE's own row**, after the equation:
   `y' = x + y {0, 1}` starts a curve at (0, 1). Several are `{1,0}{2,1}` or
   `{(1,0),(2,1)}`. An order-n equation takes n + 1 numbers,
   `{x₀, y₀, y′₀, …}`. A brace group whose entries compare anything, such as
   `{x > 0}`, is still a restriction. Separate `y(0) = 1` rows still work.
2. **The field is plain slope marks by default**, for systems too. Arrows
   are a setting ("Field marks for systems").
3. **Every mark has one length by default.** "Length by speed" and "Shade by
   speed" are settings. Speed is ranked on a log scale between the view's
   10th and 90th percentiles, because a field's speed spans decades. A single
   equation has no speed, so its steepness √(1 + y′²) stands in.
4. **A trajectory's past is drawn lighter.** Rafael left this one to me. The
   whole orbit shows, and the way time runs stays plain from the heads on the
   future part.
5. **Labels show on hover**, for equilibria and cycles. The pointer is
   watched on the document, because Desmos's own layers over the graph are not
   inside the overlay canvas's parent.

Two derivative rows form one system in t when either uses the other's
variable (`x' = y`, `y' = -x`), or when they are `x'` and `y'`. The second
rule catches an uncoupled pair such as the saddle `x' = x`, `y' = -y`. A lone
`y' = -x` is still a single ODE in y(x). x runs across and y up, whatever the
order of the rows. If `t` appears in a row, the field is drawn at the value of
a `t` slider, or at t = 0, and the row says which.

The analysis is the mock-up's, moved into `system.ts`, and the mock-up now
imports it:

- Equilibria are found by Newton's method from a grid and classified by the
  linearisation. Where the linearisation cannot decide, trajectories run
  round the point decide.
- Cycles are found where a trajectory's section crossings converge. Each is
  called attracting, repelling, semi-stable or neutral by perturbing it.

The field and trajectories draw first. Equilibria and cycles are searched
150 ms after the view stops changing. The last results stay on screen while a
new search waits.

| Live test (`systems.int.test.ts`)   | Checked                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `y'=x+y{0,1` typed key by key       | Desmos stores `\left\{0,1\right\}`; the curve draws; the exact solution with e^{x} is found and checked |
| Van der Pol                         | attracting cycle, period within 10⁻³ of 6.663287; one unstable spiral; label on hover                   |
| Triple rings, arrows, speed options | r = 1 and 3 attracting, r = 2 repelling, each kept once                                                 |
| `x'=x`, `y'=-y`                     | paired; one saddle; `y'=-y` alone stays a single ODE                                                    |
| Lotka–Volterra with sliders         | center at (3, 2) within 10⁻⁶                                                                            |

Screenshots: `docs/assets/ode-fields-inline-start.png`,
`ode-fields-system-vdp.png`, `ode-fields-system-vdp-hover.png`,
`ode-fields-system-rings-speed.png`, `ode-fields-system-lotka-volterra.png`.

Not built yet:

- Clicking the graph to add a trajectory, which the mock-up has.
- Initial times other than 0 for a system's start.
- Systems of more than two equations, and phase portraits of higher-order
  equations.
- Moving the analysis to a worker. A search costs 11–140 ms in the mock-up,
  and 780 ms for the rings' trajectories, once per settled view.

## First-order PDEs by characteristics: engine and mock-up (2026-12-04)

This is step 2 of widening ODE support. The engine is
`src/plugins/ode-fields/characteristics.ts`. Nothing in the plugin calls it
yet: the mock-up `docs/mockups/pde-characteristics` is there to settle how
PDEs are typed and drawn first. Its README lists the examples, the measured
numbers and four open choices.

- **Reading.** A row such as `u_{t}+uu_{x}=0` is read as a u_x + b u_t = c.
  - It is checked to be first order in the derivatives, and refused by name
    when it is not.
  - It is sorted as linear, semilinear or quasilinear.
  - It is recognised as a conservation law when c = 0 and a/b depends on u
    alone.
- **Data.** Give it either way:
  - typed after the equation, `{e^{-x^2}}`, as for ODE starts. `starts.ts`
    now treats only a top-level comparison as a restriction, so piecewise
    data inside braces stays data;
  - as a row `u(x,0)=…` or `u(0,t)=…`.
- **Characteristics.** Dormand–Prince traces them in screen-normalised
  arclength and resamples them by cubic Hermite.
- **Breaking.** The variational equation finds where the curves first meet.
  A jump in the data is located in the data itself, on the data line.
- **Shocks.** They come from the Lax–Oleinik formula, for a convex or
  concave flux, with G = ∫g by adaptive Simpson. Shocks and fans are found
  exactly. A flux with an inflection point is refused by name.

Unit tests: 19 in `characteristics.unit.test.ts`, against closed forms:

- transport, stretching, decay, and rays in (x, y), all within 1e-7;
- Burgers breaking at √(e/2), x = √2;
- shock speed ½, the fan u = x/t, and the traffic queue's −0.25, all within
  1e-6;
- mass conservation after the shock.

Screenshots are `docs/assets/pde-*.png`.
