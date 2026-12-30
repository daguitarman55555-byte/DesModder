# Upgrade roadmap: Physics Lab, Vector Tools, Audio Lab

Written after the tightening pass of 2026-09-25. It covers what an audit of
each engine turned up but did not fix, and what the plugins could do next.
Items are ranked within each section by payoff for effort. Anything marked
**decision** is a trade-off for Rafael, not something to be settled in code.

What the pass itself fixed is in `PHYSICS_LAB_HANDOFF.md` ("The tightening
pass"), and in the commits from `1aa6b26e` onwards.

**Refreshed 2026-11-17.** Every item below was checked against the code and
the commits since. Only two had moved: matrix fields, done as the Matrix tab,
and the conservative check, already noted. The rest stand as written. Work
that began after the roadmap has its own sections at the end: the Fluid tab,
Vector Tools on Desmos 3D, the presets and AP demos, the CAS engine, and
code health from the graphify map (`CLAUDE.md`).

---

## Physics Lab

### Found in the audit, not yet fixed

1. **Answers that are right but hard to read.** The differentiator's quotient
   rule output is left unsimplified: `x/(1+x²)^{3/2}` differentiates to a
   fraction over `((1+x²)^{3/2})²` rather than `(1−2x²)/(1+x²)^{5/2}`.
   `√(x²+1)³` comes back `3(x²+1)x/√(x²+1)`, not `3x√(x²+1)`. The cause in
   both is that the fold does not treat `√u` and `u^{1/2}` as the same base
   when cancelling. The fix is to cancel powers of a common base with
   rational exponents across the bar, including roots.
2. **Like terms that are spelled differently.** `4eˣ/(e^{2x}+1) − 3eˣ/(e^{2x}+1)`
   is not collected (seen in `∫sech³x`). `collectLikeTerms` matches on
   identical trees, so it needs a coefficient-splitting pass that sees through
   a numerator coefficient.
3. **Refusals that name the wrong reason.** `∫e^{−x} ln x` says "a quotient
   with the variable above and below" when the true answer is that it needs
   Ei(−x). The non-elementary classifier should run parts once before giving
   up.
4. **Integrals still refused.** Examples:

   - `cos 2x/(sin x + cos x)`, which needs factoring then a cancellation;
   - `√(4x²+4x+2)`, which needs a trigonometric substitution with a scaled
     square;
   - `|sin x|`, which is piecewise periodic;
   - `floor(x)`.

   Also, `1/(x√(x²+2x))` succeeds through a half-angle detour: it is right,
   but it should be `−√(x²+2x)/x`.

5. **Limits still unknown.**
   - `ln(ln x)/ln x`: iterated logarithms need a `ln ln t` slot on the
     scale, or the full Gruntz algorithm.
   - `x(2 + sin x) − x`: a bounded factor inside a sum.
   - `floor(1/x)·x` at 0⁺: squeeze with floor's bounds.
6. **Derivatives of step functions.** `floor`, `ceil` and `sign` are refused.
   Their derivative is 0 away from the jumps, which could be said with a
   domain note, the same way `|x|` gets one.
7. **Oscillatory improper integrals.** `∫₀^∞ sin x/x dx = π/2` does not
   settle under the double-exponential rules. The Ooura–Mori rule for
   Fourier-type integrals, or summing between zeros with Richardson or Levin
   acceleration, would add it.

### Next upgrades

1. **A Series tab.** It would do two things:

   - Taylor polynomials with a proved remainder bound (Lagrange form, bounded
     on an interval).
   - Convergence tests that name themselves (ratio, root, integral,
     comparison, alternating), each shown with its proof, the way the Limit
     tab shows routes.

   `powerSeries.ts` and the limit engine already do the hard parts.

2. **A Sums tab.** Closed forms by Gosper's algorithm for hypergeometric
   terms. For the rest, the digits would come from convergence acceleration
   (Euler–Maclaurin, Richardson) and be read back by the recogniser. This is
   exactly how `Σ1/n³ = ζ(3)` would be found and shown.
3. **Limits with parameters.** For example, `sin(ax)/x → a`, with the case
   split on `a = 0` stated (research Q6).
4. **Second-order ODEs, further.** Four additions:
   - variation of parameters, for any forcing whose integrals exist;
   - Cauchy–Euler equations;
   - reduction of order;
   - the Laplace transform, as a method with steps.
5. **Exact equations and Riccati.** `M dx + N dy = 0` with `M_y = N_x`, and
   an integrating factor in x or y alone when one exists. Riccati, given one
   solution.
6. **Heavy work off the main thread.** Quadrature, recognition, and the
   growth-race engine run synchronously today. The panel stays responsive
   only because each is sliced or debounced. A Web Worker would let the tab
   show a result as it arrives, with no slicing.
7. **Physical constants with units.** G, c, h, k_B and N_A, with units
   carried through, as a catalog rather than as recogniser targets. This was
   option 3 of the constants question.
8. **Practice problems from route templates** (research Q8).

---

## Vector Tools

### Found in the audit

1. **decision — Undefined values on the GPU.**
   - The compiler clamps where Desmos is undefined: `ln` of a non-positive
     number becomes `ln(10⁻¹²) ≈ −27.6`, `√` of a negative becomes 0, and
     `arcsin` outside [−1, 1] is clamped.
   - So the live arrows draw a large false arrow where the generated Desmos
     field draws nothing.
   - Piecewise branches now produce a real undefined (a NaN, which the field
     reads as no arrow). The same could be done for these three, but it
     changes what users see near every logarithm. The current clamping may
     also be deliberate for the flow's particles.
2. The shader's division guard, `vtDiv`, is a documented choice for poles and
   was left alone.

### Next upgrades (the agreed roadmap order)

1. **Divergence and curl on the GPU.** The exact half is done: `∇·F` and
   `∇×F` are in the Field tab, and so is the conservative check. What
   remains is the coloured overlay: a full-screen pass with central
   differences and a signed saturating ramp,
   `sign(d)·(1 − e^{−|d|/scale})`, on a diverging palette centred at zero.
2. **Nullclines and equilibria** (roadmap item 4). `P = 0` and `Q = 0` as
   generated implicit curves, with their intersections as the critical
   points.
3. **Classifying equilibria.** Four symbolic derivatives give the Jacobian at
   each critical point. Its eigenvalues give saddle, node, spiral or centre,
   and its eigenvectors can be drawn. This is the biggest linear-algebra
   payoff, and it follows almost for free from 1 and 2.
4. **A potential function for a conservative field.** The check exists. Showing
   `f` itself needs an integrator, and the only one is Physics Lab's. Moving
   the integrator into `src/symbolic` (neutral, below both plugins, as the
   differentiator already is) would allow it without a cross-plugin
   dependency. **decision**: this is a large move of shared code.
5. **Click-to-seed streamlines, and line integral convolution** (roadmap
   item 7).
6. **A cursor probe.** P, Q, |V|, angle, divergence and curl at the pointer,
   through a hidden helper expression.
7. ~~**Matrix fields.**~~ **Done**, as more than this: the Matrix tab
   (`392ebc35`, `c8a724eb`) applies any map to the whole graph, drawn
   exactly or as a redrawn grid. Eigenvectors drawn on the field remain for
   item 3.
8. **Sums with constant bounds on the GPU**, unrolled in the shader, so that
   `Σ_{k=1}^{5} …` fields animate.

---

## Audio Lab

### Fixed in this pass

The dominant frequency and the components are refined with a parabola
through log magnitudes, which is seven times more accurate on the Blackman
window than the linear fit it replaced.

### Next upgrades

1. **Pitch as well as dominant frequency.** The loudest bin of a sung or
   played note is often a harmonic, so "dominant frequency" jumps octaves.
   A fundamental-frequency estimator would give a stable pitch, reported
   beside the dominant peak rather than replacing it. The McLeod pitch
   method and YIN are both cheap on the time-domain buffer already captured.
2. **Tempo in BPM.** Autocorrelate the onset envelope that `OnsetDetector`
   already produces, and lock the beat phase to it.
3. **Loudness as people hear it.** An approximation of ITU-R BS.1770 K-weighted
   loudness (LUFS) would replace RMS. RMS weights bass as heavily as the
   presence region, which is not how loudness is heard.
4. **Chroma and key.** Twelve pitch-class energies folded from the spectrum,
   as a `C_{hroma}` list, with the Krumhansl key estimate.
5. **Bass resolution.** At 2048 points, bins are 23 Hz apart, which is
   coarse below 100 Hz. A second, longer analyser for the bass band (or
   zero-padding) would fix that, at the cost of latency in that band only.
6. **Timbre.** Spectral rolloff and flatness, or a few MFCCs, as live
   variables. Flatness also separates a tone from noise better than peak
   prominence does.

---

## Cross-cutting

1. **One Web Worker for the symbolic engines**, shared by any plugin that
   needs heavy exact work.
2. **Probe suites as permanent tests.** The audit's probes (hundreds of
   integrals, limits, derivatives and ODEs, each checked independently)
   caught the wrong answers here. Pinning the whole list, as
   `coverage.unit.test.ts` and `limit.coverage.unit.test.ts` already do for
   theirs, would keep them caught.

---

## Fluid tab (added 2026-11-17)

Built and live: the wind tunnel, the stirred box, moving solids
(`FLUID_TAB.md`). The research rounds behind it are in
`VECTOR_TOOLS_FLUID_RESEARCH_BRIEF.md` and
`VECTOR_TOOLS_FLUID_RESEARCH_FOLLOWUPS.md`.

### The air-flow plan (`VECTOR_TOOLS_AIRFLOW_PLAN.md`)

1. ~~A time budget per frame.~~ **Done** (`96ec93e4`): the 1024-cell case
   went from 6 to 33 fps at the same physics per second.
2. **Survive a lost GPU context.** `FluidOverlay` still tells the user to
   restart. It should rebuild the lattice from the last state held on the
   CPU.
3. **Auto that keeps acting**: halve again at every Mach crossing, and roll
   back to the last valid state on a NaN instead of stopping.
4. **A collision model for under-resolved, high-Re flow**: regularised,
   cumulant or KBC, chosen on the cylinder benchmarks and the thin plate.
   This is the research step, worth a GPT round.
5. **Start at the speed Auto settles on**: 0.05, unless step 4 makes 0.1
   safe.
6. **decision — fast inflow**: real time at lower accuracy, or accurate in
   slow motion.

### The liquid

The mock-up (`docs/mockups/liquid-mockup.html`) is real water in real time,
and the port to the tab is ready to start. It waits on three answers from
Rafael:

- whether "too fast" meant the playback or the water;
- whether bubbles start on;
- whether to run a GPT round on energy decay, 2D dissipation and surface
  tension.

### Later

Gate 7 onward: 3D flow, on the camera match in `DESMOS_3D_CAMERA.md`.

---

## Vector Tools on Desmos 3D (added 2026-11-17)

Built (`VECTOR_TOOLS_3D_BUILD_PLAN.md` §7), including gradient fields and
arrows on a surface. Left:

1. **A drag by eye on a real GPU.** Every alignment check so far is
   headless, so this needs a person at a screen.
2. **decision — the five open questions** in the build plan's §5: arrow
   length, undefined points, implicit surfaces, translucent surfaces, and
   Desmos's terms on private fields. Each keeps its default until answered.

---

## Presets and AP demos (added 2026-11-17)

1. **The Capacitor preset's upgrade** is wanted but not specified yet.
2. **The PhET survey** (`VECTOR_TOOLS_PHET_SURVEY.md`) ranks more AP Physics
   2 and C demos than are built. AP Physics 1 was cut on 2026-11-07.

---

## The CAS engine (added 2026-11-17)

**Decided 2026-12-14: hybrid, and built** (`858b7021`). Rafael: "can you do
a hybrid so that sympy covers what we dont? just make it work perfectly".

- Our engine answers first. A calculus row it leaves as Numerical, Series
  or Undecided is asked of SymPy once, in the background (`src/cas`,
  `public/cas`).
- SymPy runs on Pyodide in an offscreen document's worker in Chrome, and
  from the background page in Firefox. A cold start answered in 4.3 s.
- Every answer is checked numerically before it is shown. Trees cross as
  JSON in our own function names, never as text that is evaluated.
- The Vector Rows setting "Ask SymPy when stuck" turns it off.
- **Where the files come from (decided 2026-12-14):** not git, and not
  CalcForge. Pyodide 0.27.7 is an exact npm devDependency, checked by
  package-lock's integrity hash. The build fetches the SymPy 1.14.0 and
  mpmath 1.3.0 wheels from PyPI (`scripts/vendor-sympy.mjs`) and refuses
  any file whose SHA-256 is not the one PyPI publishes. Before the switch,
  the CalcForge copies were compared with these releases: identical byte
  for byte, with only the test files left out.

Left:

- **Firefox is untested.**
- `cas.py` has a `dsolve` operation that ODE Fields does not ask yet.
- Transforms do not use SymPy yet.

---

## Code health, from the graphify map (added 2026-11-17)

`python -m graphify query "…"` answers where things live; `GRAPH_REPORT.md`
in `graphify-out/` has the numbers below. A dead-code sweep already removed
eight unused exports (`a76935f7`).

1. **Eighteen two-file import cycles.** Nine run through
   `physics-lab/symbolic/integrate.ts` and its technique files. A registry
   that the techniques add themselves to would break them all. Three more
   are panel ↔ index, in Physics Lab, Vector Tools and Video Creator.
2. **`VectorTools` is the most connected class**: 227 links, bridging about
   twenty clusters. Moving each tab's logic into its own session, as
   `FluidSession` and `MatrixSession` already are, would shrink it.
3. **Three modules with weak cohesion**: `fold()` (0.05), `definite.ts`
   (0.04) and `evaluate` (0.02). Their parts hardly use each other, which
   suggests several modules in one.
4. **A guard test for `onRedraw3dResults`.** It is the one private Desmos
   3D field in the build plan's §6 that no integration test names; the
   other four are covered by `camera3d.int.test.ts`, `vector3d.int.test.ts`
   and `vector-tools.int.test.ts`.
5. **Type-check before a push.** CI's lint job runs `tsc --build`, but the
   pre-commit hook does not, and esbuild never type-checks. So `1f30a3dc`
   built and committed cleanly while failing the type check (fixed in
   `81c3294e`). Running `npm run lint:types` before pushing would catch the
   next one locally.

## ODE Fields next (added 2026-12-06)

The order agreed after GPT's PDE research (`GPT_PDE_GENERAL_SOLVER_BRIEF.md`).
The four wrong-answer bugs it found are fixed (`07300b1a`).

1. **Implicit curves stop at what they meet** (done, `472c5e1d`). Tracing
   (y′)³ + xy′ − y = sin(xy′) from y(0) = 1 runs into a cusp at
   x ≈ −1.4284. It used to run out of time there. Trace by slope near such
   points, end the curve at the cusp and name it, and give every stop its
   own reason.
2. **The pencil menu** (built 2026-12-06). A pencil on each ODE, system and
   evolution-PDE row opens that row's own settings (`row-menu.ts`), saved in
   `dsm-metadata` under the row's id as only what differs from the plugin's
   settings (`row-settings.ts`); the row line's view choice is saved there
   too. Pinned and centred colour ranges are separate choices. Checked live
   by `docs/mockups/edit-menu/menu-live.cjs`: drawing, save and restore,
   undo, Reset, Escape. Left:
   - "Use for all rows of this kind": built. Rafael chose that it becomes
     the plugin's settings, the default for every row that has not set its
     own (`useAsDefaults` in `row-menu.ts`).
   - PDE domain, grid size and boundary type per row (the mock-up's
     Domain tab); first-order PDEs (characteristics) and /3d have no menu.
   - Colour the field by y with a gradient (the mock-up's Colour tab).
   - Not yet tried: dark mode, a phone-sized screen, saving to an account.
3. **Stiff solvers: Crank–Nicolson and ETDRK4** (done 2026-12-06,
   `stiff.ts`). Rafael: "do both and make it adaptable". Both step with
   their own adaptive step. A row's pencil (Solving tab) picks Auto, RK4,
   Crank–Nicolson or ETDRK4, and the status line names the method used and
   why Auto took it. Auto: RK4 when it isn't stiff, ETDRK4 when the stiff
   part is constant-coefficient linear (Fourier on joined ends, sine/cosine
   between walls), Crank–Nicolson otherwise. Checked live by
   `docs/mockups/pde-solvers/solvers-live.cjs`. Left:

   - Snapshots still cap every step at the snapshot spacing (T/256 in the
     app). Steps past a snapshot, with the snapshot interpolated, would let
     the stiff methods take far longer steps. Not built: cubic Hermite
     interpolation overshoots on stiff modes (−14 times the start for
     hλ = 100), and the exact alternatives cost something.
     `docs/PDE_SNAPSHOT_STEPPING_OPTIONS.md` lays out five options for
     Rafael to choose from.
   - The transforms are O(n²) matrix products, not FFTs. They're fine at 241
     points on a line and 61×61 in the plane, but the plane is no faster
     than RK4 there.
   - ETDRK4 for u_tt: built 2026-12-14. Each mode of [u, u_t] is a 2×2
     block [[0, 1], [λ, −γ]] (λ from c²u_xx, u_xxxx, bu; γ the damping
     u_t's coefficient gives), so ETDRK4 asked for on a wave no longer
     falls back to Crank–Nicolson, and Auto takes it for a stiff wave such
     as a beam u_tt = −u_xxxx. A block's φ-functions come from its two
     eigenvalues: f(Z) = f(z₁)I + f[z₁, z₂](Z − z₁I). Far apart, the
     divided difference is the plain quotient; closer than 1, it is
     Kassam–Trefethen's contour integral on the unit circle round their
     midpoint, 64 points (a circle round eigenvalues far apart would meet
     e^w too large to cancel). A linear wave is exact in time: a standing
     wave matches the grid's own frequency to 10⁻⁹, where Crank–Nicolson
     is 6·10⁻⁵ off; a forced, critically damped mode, all contour, to
     1.6·10⁻¹¹ (2·10⁻² with 3 contour points instead). Checked live by
     `solvers-live.cjs` (`docs/assets/pde-solver-beam-tt.png`,
     `pde-solver-wave-etdrk4.png`); that script now reads the numerical
     status, which an exact solution's line hides.

   **Systems, open edges, shocks** (done 2026-12-07). Rafael: "Gray–Scott
   systems edges and then shocks". Checked live by
   `docs/mockups/pde-solvers/systems-live.cjs`.

   - Systems: rows in a folder that read each other's unknowns
     (u_t = …v…, v_t = …u…) are solved together by any of the four methods,
     with one shared range and each unknown's own edges. Each row draws its
     own unknown; hide one to see the other. Left: systems in 3D, systems
     second order in t, steady systems, and Godunov for systems (it needs
     a Riemann solver per system).
   - Systems second order in t (built 2026-12-14): rows u_tt = …v…,
     v_tt = …u… in a folder, by any of RK4, Crank–Nicolson and ETDRK4,
     each unknown with its own u_t(x, 0) row and its own outgoing open
     edges. The state is [u₁ … u_k, (u₁)_t … (u_k)_t]; ETDRK4 gives each
     unknown its own 2×2 blocks and leaves the coupling to N, and
     Crank–Nicolson's reduced Newton solve interleaves the unknowns as for
     first-order systems. Two coupled waves u_tt = u_xx − (u − v),
     v_tt = v_xx − (v − u) match their exact solution (u ± v at frequencies
     1 and √3) by all three methods, and live
     (`docs/assets/pde-system-coupled-waves.png`). A system mixing first and
     second order in t stops and says so. Left: such mixed systems, and
     rows reading another unknown's u_t (the slots hold only values and
     space derivatives). Building this showed the 2×2 blocks' contour
     costing 24 ms per new step length: the plain quotient now serves
     down to a gap of 1/8 (it loses only about 1/gap), and the contour
     takes as many points as 10⁻¹⁷ needs (20 to 64), six times faster for
     the same 1.6·10⁻¹¹.
   - Steady systems (built 2026-12-14): rows with no t that read one
     another, u_xx + u_yy = v and v_xx + v_yy = f, in a folder, each with
     its own edge rows. A steady row's unknown is the first it
     differentiates. They relax by points in blocks: at each point one
     Newton step on all the rows at once, in all the unknowns there (a
     k × k Jacobian by differences), overshot by Laplace's ω; one row is
     the old scalar step exactly. Checked against exact solutions
     (u = sin x sin y): a coupled linear pair, the biharmonic equation
     split in two, and a pair coupled through uv. Each settles in 200 to
     540 sweeps at about 20 ms a sweep for two unknowns on 61×61, so 4 to
     11 s. Left: ω is Laplace's, not the system's; the nonlinear pair is
     slowest for it. Multigrid would make every steady run fast. Not
     tried: a system whose coupling makes it indefinite
     (Helmholtz-like); relaxation need not converge there, and the run
     would stop as diverged or unsettled after 4000 sweeps. Mixing steady
     and timed rows stops and says so.
   - Open edges that let waves out. A u_tt row's open edge is an outgoing
     condition u_t ± c u_n = 0, with c read from the row. On a line it is
     exact, and a pulse leaves with under 1% coming back. A row first
     order in t that carries waves (u_x, u_xxx, or a system like
     u_t = v_x) gets a damping layer in the off-screen margin instead. The
     plane runs a quarter screen past each side for this. Diffusion alone
     keeps insulated open edges. Left: a damping layer sends back about a
     tenth of a wave longer than itself; a PML would not, but needs each
     equation's structure.
   - Shocks: a row alone, first order in t and in space, is solved by
     Godunov's scheme (`shocks.ts`), and Auto picks it. A conservation law
     u_t + f(u)\_x + g(u)\_y = s gets the exact Godunov flux, MUSCL with
     minmod, and SSP-RK3, so shocks move at the Rankine–Hugoniot speed.
     Any other row is read as Hamilton–Jacobi and solved by local
     Lax–Friedrichs on ENO slopes, which keeps kinks sharp. On a line,
     first-order rows still go to characteristics first; the grid takes
     them only when characteristics can't, and the plane always does.
   - Gray–Scott in the plane is slow: about 0.1 s per ETDRK4 step on 61×61,
     so a pattern at t = 300 takes about a minute. FFTs instead of the
     dense transforms would help most.

   **FFTs, systems in 3D, Godunov for systems, a matched layer** (done
   2026-12-07). Rafael: "complete all of these".

   - Speed. Profiled first: the transforms were 30% of a Gray–Scott step,
     rebuilding ETDRK4's coefficients whenever the step changed 20%, and
     evaluating the equation most of the rest. Now:
     - `fft.ts` is a mixed-radix FFT (radix 2, 3, 4, 5 butterflies), with
       sine and cosine modes along each wall axis, two grid lines per FFT.
     - Steps sit on a ladder of quarter powers of 2, and their coefficients
       are cached.
     - Each equation gets its own variable object.
       Gray–Scott to t = 60 on 61×61: 19.7 s → 7.6 s, about 2.6× faster. The
       equation's evaluation is now the main cost; compiling rows to plain
       functions would be the next step, if Desmos's page allows it.
   - Systems in 3D: each row draws its own unknown's surface from one
     shared run per draw, on a line (u(x, t)) and in the plane (u(x, y) at
     the t slider).
   - Godunov for systems: two or more rows first order in t and space,
     linear in their space derivatives (any hyperbolic system typed in
     quasi-linear form). The scheme is HLL with MUSCL-minmod and SSP-RK3,
     path-conservative (Castro, Gallardo & Parés 2006). Wave speeds are
     the eigenvalues of the flux Jacobian, probed from the rows. Rows in
     conservation form reduce to plain HLL flux differences: shallow water
     typed in h and hu moves its shock at the Rankine–Hugoniot speed √3.
     The status names which quantities the rows conserve. Shallow water in
     h and u also conserves, but it conserves u instead of hu, so its
     shocks are not water's; which quantities to conserve is physics, not
     something the scheme can know. Sod's tube in ρ, u, p is not in
     conservation form: its shock lands close, and the status says how to
     make it exact. Left:
     - Typing a flux's derivative directly, ∂ₓ(m²/h + gh²/2). Today the rows
       must be expanded by hand.
     - Godunov for systems is slow: 3 to 9 s for 241 points on a line.
       Each face costs about 30 evaluations of the rows. In the plane it
       would be slower still.
   - A perfectly matched layer at a line's open ends, for rows first order
     in t (convolutional PML, every derivative a chain of D⁺/D⁻/D⁰ links,
     each with a memory). It is measured against the same grid on an
     endless line, stepped exactly by FFT (`pml.unit.test.ts`):

     | case                           | damping layer | PML      |
     | ------------------------------ | ------------- | -------- |
     | wave pair u_t = v_x, v_t = u_x | 2.5·10⁻⁵      | 1.0·10⁻⁶ |
     | Schrödinger, k = 2             | 7.0·10⁻²      | 1.3·10⁻⁵ |
     | Schrödinger, slow packet       | 0.26          | 4.4·10⁻⁶ |
     | Airy u_t = −u_xxx              | 8.2·10⁻²      | 8.5·10⁻⁴ |

     A pair like Schrödinger's carries waves with no odd derivative. It
     used to get no open edge at all; now the system's symbol says it
     carries waves (`systemCarriesWaves`). Settings come from the
     measurements:

     - first derivatives alone: σ = 20c/L with no frequency shift;
     - any second difference: σ = 10c/L, with α = σ/20 on its links.
       A line with the layer steps by Crank–Nicolson rather than ETDRK4,
       because the memories' x-dependent decay is no constant-coefficient
       part. Left: the plane keeps the damping layer, since there the
       memories would be up to eight arrays per unknown.

4. **Correct mathematical notation for every function.** Rafael, 2026-12-06:
   "the renaming every single function desmos has and the ones we added so
   it has the correct mathematical notation, as well as fixing any bugs with
   those". Go through every Desmos built-in and every name the plugins add
   (Γ, ℒ, ℱ, nCr and so on). Each must be typeable, display in textbook
   notation, and evaluate correctly; fix what doesn't. Mock up the
   notations first. Checked 2026-12-14 by `specialFunctions.int.test.ts`:
   every function in the catalogue, typed into a row, agrees with our
   evaluator. That check found upright Heₙ refused and the lower γ(a, x)
   off for a < 1, and both are fixed (`cd799606`). The function menu Rafael
   asked for is mocked up in `docs/mockups/function-menu`, with four
   choices left for him. Done 2026-12-06: the shared notation (β, ⌊x⌋, stacked
   binomial, S(x)/C(x), A^T, ∂ and ∇ rows), and from it matrix rows that
   move the graph with J(A) and H(f) (`ae00612b`,
   `docs/mockups/matrix-rows`). Left from matrices: products of matrices
   with x or y inside, 3×3 and the 3D calculator.

## Exact methods for the benchmark's missing rows (added 2026-12-14)

Four general methods, one per category, each checked numerically before
its answer is shown and falling back to the numerical solution when it
doesn't apply. The coverage harness marks eight of the nine missing rows
covered live (benchmark 27/40), plus six new catalogue rows (ode-51, ode-52,
pde-51 … pde-54).

- **Liouville's change of variable** (`48378195`, P05, P06, pde-51, pde-52):
  a 1D heat or wave equation with a(x)u_xx + b(x)u_x becomes constant-
  coefficient in X = ∫dx/√a when the drift (b − a′/2)/√a is constant.
- **Characteristics inverted through W or Cardano** (`836ce39e`, P03, P04,
  pde-53): X = ξ + tΦ(ξ) is solved for the foot ξ when Φ is Ae^{kξ} + B or a
  monotone cubic, for quasilinear and Hamilton–Jacobi rows. The answer is
  written {t = 0: data, formula}, the formula being 0/0 at t = 0.
- **Polar separation** (`da061609`, P07–P09, pde-54): boundary rows on circles,
  u(R cos θ, R sin θ) = h(θ), for Laplace, Poisson and Helmholtz on a disk or
  annulus. Fourier modes with rational coefficients; rⁿ, r⁻ⁿ, ln r, Jₙ or Iₙ
  across. The plugin now reads such rows and relaxes inside the circles
  when there is no exact answer.
- **A gauge and change of variable to Bessel's equation** (O09, ode-51,
  ode-52). Its code went in with `3113754c` (the systems-of-waves commit
  picked it up from the index by accident). For non-integer ν, the
  constants come from the Wronskian of J±ν.

Left:

- **O10**, the coupled system with a logistic radius. The plugin has no
  exact path for systems, and the harness has no check for them. The general
  method would be rotational symmetry: z′ = [f(t, |z|²) + i g(t, |z|²)]z
  separates into s′ = 2sf(t, s) for s = |z|² and θ′ = g. It needs a way to
  show an exact (x(t), y(t)) on a system row first.
- Bessel with integer or half-integer ν (needs Yₙ, or is elementary), and
  Y-type answers for boundary-value problems.
- Polar separation with non-rational Fourier coefficients, or with data
  given on a θ-sector.

## Later: a multigraph view (added 2026-12-21)

Rafael, "for future reference", and not before the function menu is
finished: split the graph into 2, 4, and up to as many panes as can still
be read. Each pane can run its own mode: regular 2D, 3D, geometry, complex,
and a new multivariable analysis mode (a function of two variables in 3D
beside its gradient and more). A mock-up comes first.

## Faster Math (added 2026-12-29)

How it works and what is measured is in `FASTER_MATH.md`. Times are for one
slider step on this PC. What has no time has not been measured yet.

### Build

1. **Huge numbers in rows.** 10^(300!) down to 10^(−300!), shown like
   `3.1415926536×10^{300^{300}}`. In steps:
   1. A number kept as sign, digits and a tower of exponents, with + − × ÷,
      powers, logarithms, roots and comparisons, saying how many digits are true.
   2. Rows: `π·10^(300^300)`, `300!`, `2^(10^6)` and variables that hold them.
   3. Sums, products and factorials of huge numbers, and lists of them.
   4. Functions that pass through huge values and come back, as `e^x/e^(x−1)` at
      x = 1000, on the graph.
   5. Later, if wanted: axes that zoom past 10^300.
2. **More true digits.** 30 or more in a row on request, for sums that cancel,
   such as cos x's series at x = 100, where ordinary numbers keep none.
3. **Integrals with a formula, found by the CAS.** It is already in the
   extension. A checked formula would take the place of the adding up.
4. **Double integrals** as one problem, not one inside the other.
5. **Sums and integrals in 3D and implicit equations** checked for every
   shortcut the ordinary curves have.
6. **A small mark on a row** that says when a value is not certain, as with a
   jump that may have been missed.

### Make faster

1. **A sum inside a sum.** Only the inner one is improved: 50 × 50 terms of
   `sin(nx + am)/(n + m)` take 130 ms (Desmos 799). Where the term splits into a
   part for n and one for m, it is two single sums.
2. **3D surfaces of integrals and sums.** `∫₀ˣ sin(at + yt²) dt` takes 618 ms
   (4,733), 20 sheets of `sin(ax + ky)` 320 ms (472).
3. **3D surfaces that bend or jump a lot,** as `sin(x + 20y)` (25 to 29 ms, from
   35 to 38) and `floor(ax)`, which gained a tenth.
4. **100 or more separate curves.** Half the time is the page redrawing rows
   that did not change.
5. **Curves with very many jumps,** as `Σ mod(nx, a)` (280 ms, as in Desmos). The
   places of the jumps are known from the formula, as they now are in integrals.
6. **Bell curves to ∞,** `∫ e^(−at² + xt) dt`: 147 ms (190). It has a formula.
7. **Two waves at once to ∞,** as `sin(t)cos(xt)/t²`, and `sin(t²)`.
8. **Σ cos(n²x) and the like** use half the time of Desmos. Several terms side
   by side, or the graphics card, could take more off.
9. **Lists of curves with a power,** `sin(ax)^[1...100]`: 32 ms (72).

### Fix

1. **Slower than Desmos.** Up to twice as slow in a random search: a few products
   and sums with `mod`, and some that run up to x. `Σ` with `mod(i, x)` and a
   power is about 17% slower. Only the worst one found has been looked into.
2. **Jumps that can be missed.** With x as an end, as in
   `∫₀ˣ (floor(at) − floor(bt)) dt`, and in floors of a curve, as `floor(t²)`.
3. **Digits lost beside a jump** in the older integral rule, from about the 9th,
   next to much larger values.
4. **`(t − t)/c` with c undefined** gives 0 and should be undefined.
5. **Firefox:** there is no record of this plugin being tried there.
