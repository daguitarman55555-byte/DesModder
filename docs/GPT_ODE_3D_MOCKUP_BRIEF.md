# ODEs and PDEs on the Desmos 3D calculator — build brief for a mock-up extension

Written 2026-12-05 for GPT (Work, with repository access), at Rafael's
request. What he asked for, in his words:

> can you also add the odes/pdes on the 3d graphing calculator?

> 3d desmos has its own vector() function drawing a vector from coordinate a
> to coordinate b, you might be able to utilize that but there is a 10000 list
> limit so you can only put 10000 coordinates into a single vector

> if it's not efficient you should also try drawing them on the cpu, like the
> 3d vector fields

> if necessary, ask gpt to make a mockup extension just for this […] so all
> you have to do is clean it up and make it more efficient

> also ask gpt if we can create our own operators like nabla and del so we
> can create custom functions like partial derivatives and gradients (kind of
> like how you added the Ei function and such, add the nabla symbol and the
> del symbol so that if you type nabla/grad and del/par they appear and then
> some system like the ode system picks it up on the expression list and
> evaluates it as it should be evaluated)

Paste everything below the line.

---

You are building a **mock-up browser extension** for a DesModder fork in
TypeScript: repository `daguitarman55555-byte/DesModder`, branch
`feature/vector-tools-foundation`. Build on the commit named in the message
that sends you this brief, or on the branch tip if none is named. It draws
ordinary and partial differential equations on **desmos.com/3d**.

The engines exist, are tested, and are not your job. Your job is everything
between them and the 3D graph:

- reading rows;
- drawing, in two ways that can be switched and timed against each other;
- a small panel.

Claude, working in the repository, will clean the result up, make it fast,
and move it into the plugin. So clarity and measured trade-offs matter more
than polish.

**Read the code before writing any.** The numbers below were measured in
headless Chrome on the developer's laptop: Windows 11, an i7-1185G7, and Iris
Xe integrated graphics. Check them; don't trust them.

Your container has blocked websites and extensions in Chromium before, and
could not run npm test or tsc. If it still can't, don't claim anything ran.
Write the scripts, and say in a ledger what is verified only by reading. The
developer runs every script on the real page.

## Read first, in this order

1. `docs/VECTOR_TOOLS_BRIEFING.md`. Read three sections:
   - §5: what Desmos, DCGView and WebGL actually allow;
   - §6: decisions that look like bugs and are not, so don't undo them;
   - §10: the rules a change must satisfy.
2. `docs/VECTOR_TOOLS_3D_BUILD_PLAN.md` §1, and the header comments of:
   - `src/field-rendering/Overlay3D.ts`: where an overlay canvas must go on
     the 3D page, and why it draws inside Desmos's `onRedraw3dResults`;
   - `src/field-rendering/camera3d.ts`: the camera Desmos hands back with
     every redraw, and `projectToScreen`;
   - `src/field-rendering/Arrow3DRenderer.ts`: 3D arrows drawn by us, one
     WebGL draw call;
   - `docs/mockups/vector-3d-arrows/overlay.ts`: the same thing as a
     mock-up, with occlusion against Desmos's own surfaces.
3. `docs/NATIVE_ODE_FIELDS.md`: what ODE Fields is and how its rows read.
   Its latest sections cover:
   - planar systems;
   - typed starting points;
   - first-order PDEs by characteristics.
4. The engines you will call:
   - `src/plugins/ode-fields/system3.ts`: systems x′, y′, z′:
     - `trajectory3`: Dormand–Prince, rtol 1e-9;
     - `atEqualTimes`, for a dot that moves at the true speed;
     - `equilibria3`, with eigenvalues and a classification in plain words;
     - `lyapunov`: the largest exponent, by Benettin's method.
       Tests: `system3.unit.test.ts`. Lorenz's equilibria and eigenvalues
       come out exact, and λ₁ ≈ 0.906.
   - `src/plugins/ode-fields/system.ts`: planar systems x′, y′:
     - `trajectory`;
     - `equilibria`;
     - `closedOrbit` and `cyclesOf`: limit cycles with their period and
       stability.
   - `src/plugins/ode-fields/characteristics.ts`: first-order PDEs
     a u_x + b u_t = c:
     - `readPDE`, `inlineData` and `readData`;
     - `solve`: characteristics, folds, and the breaking point;
     - `entropy`: the exact Lax–Oleinik solution, with shocks and fans;
     - `shockCurves`;
     - `foldProfile`.
       Tests: `characteristics.unit.test.ts`.
   - `src/plugins/ode-fields/desmos3d.ts`: native Desmos 3D rows:
     - `curve`: point lists with lines on, drawn as tubes;
     - `arrows`: `vector(A, B)` on lists;
     - `triangles`, `bandedSurface` and `gridTriangles`.
       Every list is cut at 10 000. Tests: `desmos3d.unit.test.ts`.
5. The two 2D mock-ups these follow: `docs/mockups/ode-systems/` and
   `docs/mockups/pde-characteristics/`. Each has a README, an `engine.ts`
   that reads rows with Desmos's own parser (`text-mode-core`'s
   `parseRootLatex` plus ODE Fields' `compileExpression`), and a
   `shots.cjs`. Read both READMEs, then reuse their row readers. Don't
   write new parsers.

## What to draw

There are three readings of "ODEs and PDEs in 3D". The mock-up does all
three, and each has examples you can pick from a menu.

### A. Systems in three variables

Three rows: `x' = …`, `y' = …`, `z' = …`. Starting points are typed as
`(x₀, y₀, z₀)` rows, or in braces after a row, the way the 2D systems
mock-up takes them.

What it shows:

- trajectories as curves in space, with arrowheads along them showing the
  direction of time;
- a time bar that moves a dot along each trajectory at its true speed;
- equilibria as points, with their classification and eigenvalues on hover
  or in the panel;
- the largest Lyapunov exponent: chaotic or not, in plain words;
- optionally, the field's arrows on a 3D grid.

Examples:

- Lorenz (σ = 10, ρ = 28, β = 8/3);
- Rössler (a = b = 0.2, c = 5.7);
- a linear spiral saddle;
- **two starts 10⁻⁶ apart on Lorenz**, which come apart. This is the
  chaos demo, and its takeaway is "close starts, different futures".

Every example needs a stated takeaway (the house rule for demos).

### B. Planar systems with time as the third axis

Rows `x' = …`, `y' = …`. Each trajectory is drawn as (x(t), y(t), t),
with the phase plane faint on the floor.

- A center becomes a helix.
- A limit cycle becomes a tube that every curve winds onto.
- A non-autonomous system, with t in the rows, shows why its phase curves
  cross in 2D but not here.

Examples: a center, Van der Pol (μ = 1), a damped spring, and a forced
oscillator.

### C. The solution surface of a first-order PDE

`u_t + u u_x = 0 {e^{-x^2}}` and the rest of the PDE mock-up's examples,
drawn as the surface z = u(x, t) over the x–t floor.

- **Fold mode.** The surface traced by the characteristics,
  (h(foot, s), v(foot, s), u). It overhangs after breaking, because u has
  three values there.
- **Shock mode.** The entropy solution, as a surface with a vertical cliff
  at the shock. Don't stretch triangles down the cliff: `gridTriangles`
  takes a `cut` for this.
- The characteristic curves drawn on the surface.
- The breaking point marked.
- The profile at the time bar's t as a curve on the surface.

Colour by u, using `BANDS` in `desmos3d.ts`.

## The two ways to draw, and what is measured so far

The mock-up draws every picture in both ways. A switch in the panel picks
one, and a heads-up shows the cost of each:

- the time to build;
- the time the page is blocked;
- the frame rate while the view is dragged.

### Native

These are Desmos rows. Desmos draws them, so they:

- hide behind the user's own surfaces;
- export with the graph;
- work with Desmos's own sliders.

Use `desmos3d.ts`.

Measured with `docs/mockups/ode-3d/probe-speed.cjs`, on the public API's
`Desmos.Calculator3D` (v1.11, demo key):

| How the arrows were sent                          | Arrows | Page blocked by setExpressions | Dragging, fps (worst frame) |
| ------------------------------------------------- | -----: | -----------------------------: | --------------------------: |
| Literal numbers, expression list shown            |    300 |                         344 ms |                59.8 (25 ms) |
| Literal numbers, expression list shown            |   1000 |                        2585 ms |                58.7 (40 ms) |
| Literal numbers, expression list off (`?panel=0`) |   1000 |                           6 ms |                56.3 (31 ms) |
| Literal numbers, expression list off              |   3000 |                           6 ms |                49.9 (39 ms) |
| Built by Desmos from a formula, list off          |   1000 |                           8 ms |                59.4 (34 ms) |
| Built by Desmos from a formula, list off          |   8000 |                          13 ms |                44.8 (43 ms) |
| Built by Desmos from a formula, three lists       |  27000 |                          16 ms |                30.5 (47 ms) |

An earlier run, with the expression list shown, took 3.6 s to set 1000
literal arrows. It then took **66 s** to set 3000, with the page frozen
throughout. Screenshots: `docs/assets/ode-3d-probe-*.png`.

Notes on the table:

- **The 27 000 row understates the cost.** Its grid spans ±20 × ±25 × 0–50,
  but the default view shows ±5, so most of the arrows were outside the view.
  Measure again with the box fitted to the grid.
- **When drawing finishes was not measured.** The probe watched
  `grapher3d.redrawResult`, which is null on the public API (see below), so
  it never fired. Desmos evaluates in a worker, so setExpressions returning
  is not the end of the work. Find a real "drawn" signal.

What follows from these numbers:

- **The cost of a big literal list is the expression list typesetting it,
  not Desmos's parser.** With the list off, 3000 literal arrows block for
  6 ms.
  - On desmos.com/3d the user's expression list is always shown. So the
    mock-up must keep its big rows from ever being typeset. Ways to try:
    - `secret` rows in a collapsed folder;
    - rows DesModder hides;
    - one short row that refers to a list defined some other way.
  - Measure which of these really stops the typesetting. This is the most
    important thing the mock-up finds out.
- **Lists Desmos builds from a formula avoid sending numbers at all.**
  Examples:
  - a grid by list comprehension: `[(…) for i=[0...k-1], j=…, m=…]`;
  - arrows as `vector(A, A + F(A)/|F(A)|)`, where F is the user's own
    right-hand side.
    This works for field arrows, but **not for trajectories**: those are
    numbers our integrator made.
- **Other things to measure,** and to mention in the README if they help.
  Can a curve be sent as numbers in a form Desmos parses faster? Candidates:
  - `setExpressions` with a table (a `type: "table"` with columns);
  - lists of plain numbers zipped as `(X, Y, Z)`;
  - shorter numbers (fewer digits);
  - fewer points per curve (resampled by curvature);
  - a parametric curve through an interpolating polynomial.
    Measure each; don't guess.
- **Colour.** A per-triangle colour list did not colour triangles one by
  one. Hence one row per colour band. Check that this is still true, and
  check whether `colorLatex` with a list does better on curves or vectors.

### Our own overlay, drawn by us ("on the CPU, like the 3D vector fields")

This is a canvas laid over Desmos's 3D canvas. It draws from the camera
Desmos reports for each frame. This is how Vector Tools 3D draws its arrows,
streamlines and glow cloud:

- `Overlay3D` places the canvas, and hooks `onRedraw3dResults`;
- `camera3d.ts` reads the camera.

Build both kinds:

- **Canvas 2D.** Project with `projectToScreen` and painter's-sort by depth.
  This is the simplest, and the "CPU" Rafael means. Measure how many
  segments and triangles it holds at 60 fps while dragging.
- **WebGL**, one context, in the style of `Arrow3DRenderer`, for when
  Canvas 2D is too slow. Reuse `docs/mockups/vector-3d-arrows/gl.ts`'s
  helpers.

What an overlay can't do, and the native rows can: be hidden behind the
user's own surfaces. The Vector Tools mock-up fakes that with a depth copy
of those surfaces ("Occlusion: hide / fade"); say whether that carries
over. An overlay also doesn't export with the graph.

On the public API page, `calc.controller.grapher3d` exists, but its
`redrawResult` is **null**. Its keys include:

- `webglLayer`;
- `viewportController`;
- `lastRenderedWorldRotation`;
- `screen`;
- `redrawTickCount`.

On desmos.com/3d itself, with the extension loaded, `redrawResult.camera`
is there. `camera3d.fixtures.ts` holds three such cameras that were
captured live. So build the overlay for desmos.com/3d. If you also find
where the public API keeps its camera, say where.

### The hybrid to try

Some things that look like a natural split:

- **native for few and permanent things:** equilibria, a handful of
  trajectories, a PDE surface at modest resolution, and field arrows built
  by formula;
- **the overlay for many or moving things:** a dense family of
  trajectories, the moving dots while playing, and a fine surface.

Measure whether that split holds up, and where its seams show, for example
a native tube and an overlay dot that disagree by a pixel.

**Don't pick the default.** List the options with their measured costs.
The choice is Rafael's.

## What to deliver

A zip containing, under `docs/mockups/ode-3d-extension/`:

1. **An unpacked Manifest V3 extension** that loads on
   `https://www.desmos.com/3d*` and works on its own, without DesModder
   loaded. It has:
   - a content script reaching `Calc` the way DesModder's does (read how the
     fork injects into the page);
   - a small floating panel with:
     - an example menu;
     - native / Canvas 2D / WebGL / hybrid;
     - fold / shock for PDEs;
     - a time bar with play;
     - density controls (trajectories, arrows per side, surface
       resolution);
     - the heads-up of costs;
     - the findings (equilibria, eigenvalues, Lyapunov exponent, breaking
       point, shock speeds).
   - Rows are read from the user's own expression list, so typing a new
     system redraws it.
   - A build script bundles it with esbuild, the way the mock-ups'
     `build.mjs` do, importing the engines from `src/plugins/ode-fields/`
     unchanged. If an engine needs a change, make it in `src/` with a test,
     and say why.
2. **`shots.cjs`.** A puppeteer script the developer runs. It loads the
   built extension (see `docs/mockups/vector-3d-arrows/probe-desmos3d.cjs`
   for how), steps through every example in every renderer, saves a
   screenshot of each to `docs/assets/ode-3d-*.png`, and prints a timing
   table.
3. **`README.md`**, in the style of the other mock-ups' READMEs:
   - what is real and what is mock-up;
   - how each picture is read;
   - the measured table (left for the developer to fill in where you could
     not run it);
   - the open choices for Rafael;
   - what is not built.
4. **A ledger.** For each claim, say whether it was run, and where, or only
   read.

## Rules

- It runs in a real desmos.com page inside an extension: no server, no
  external service, nothing sent off the machine.
- Desmos's evaluator can't be taught new notation
  (`Desmos.Private.Parser` has no operator registry). What _can_ be
  changed is what the user is able to type, and what we read: see Part 2.
  Read rows with the fork's parser, as the 2D mock-ups do.
- **No dispatch inside a render.** Creating Desmos expressions dispatches.
  Doing it inside DCGView's render throws, and wedges the panel. Defer it,
  and check `isDispatching()`.
- **No list longer than 10 000.**
- Desmos's LaTeX in any row you write is canonical:
  - `\left(…\right)`;
  - `x^{2}`;
  - `\operatorname{vector}`, `\operatorname{triangle}`;
  - no exponents like `1e-7` (`desmos3d.ts`'s `num` does this).
- **Rows you add must not wreck the user's graph.**
  - Mark them `secret` and keep them in one folder or with one id prefix,
    so they can all be removed.
  - Never overwrite or delete the user's rows.
  - Never block the page for more than about 100 ms at a time. Build big
    lists in pieces over several frames, or in a worker.
- **Correctness is not negotiable.** These are teaching tools.
  - A picture that is fast and wrong is a regression.
  - Anything not proved, such as a fold surface drawn past where the
    characteristics stop, is labelled as such, or not shown.
- **Explain in plain words.** The audience is an AP student. The engine
  underneath is research-grade, and its depth sits behind a control.
- **Evidence is a picture.** For each feature, say which screenshot proves
  it.
- **Don't make product decisions.** Where you would, list the options and
  what each costs.

---

# Part 2 — our own operators: ∇ (nabla, grad) and ∂ (del, partial)

This is a separate question. Answer it with research, a design, and a
working prototype inside the same mock-up extension.

Rafael wants to type `nabla` (or `grad`) and get ∇, and to type `del` (or
`par`) and get ∂, in the ordinary Desmos expression list. Rows using them
should then mean what they mean in mathematics. Some system like ODE
Fields, which already picks its rows out of the expression list, would
read them and evaluate them. Cases:

- ∂f/∂x;
- ∂²f/∂x∂y;
- ∇f, the gradient, as a vector;
- ∇·F, the divergence;
- ∇×F, the curl;
- ∇²f, the Laplacian;
- PDEs written with ∂, such as ∂u/∂t + u ∂u/∂x = 0. This is the
  characteristics engine's input, in the notation of a textbook rather than
  the subscripts it takes now.

## What already exists to build on

**Special functions** (Ei, Si, Ci, li, Γ, ψ, ζ and others) are made
typeable by wrapping Desmos's `getMathquillConfig`:

- their names go into MathQuill's `autoOperatorNames`;
- Greek words go into `autoCommands`;
- typed key by key, `Ei` becomes `\operatorname{Ei}` and stays that way when
  the line is edited.

They are then defined as hidden, secret, readonly rows that Desmos itself
evaluates. Read:

- `src/symbolic/graphInstall.ts`: the install, counted per owner;
- `src/symbolic/special.ts`: the catalogue, and `ensureSpecialFunctions`;
- `src/plugins/custom-mathquill-config/index.ts`;
- the watcher in `src/plugins/physics-lab/index.ts`;
- `scripts/check-special-functions.cjs`.

Lessons that were measured, not guessed:

- A pasted `\operatorname{Ei}` that wasn't typeable turned back into the
  letters E·i the moment the line was edited.
- A single-letter name broke every `+C`.
- `setState` while the user types steals the cursor. `setExpressions`
  doesn't, but it drops a folder's `secret`.
- Test with real key events, typed one key at a time. Text inserted in one
  go is ignored by MathQuill.

**Rows Desmos can't evaluate.** ODE Fields reads rows such as `y' = …` and
`u_t + u u_x = 0` out of the expression list itself, through the fork's
parser (`text-mode-core`, `compileExpression`), and draws them. See
`src/plugins/ode-fields/index.ts`.

## The difference from Ei

∇ and ∂ are **symbols**, not function names.

- Find out whether MathQuill as Desmos configures it will:
  - produce `\nabla` and `\partial` from typed words;
  - keep them through editing;
  - lay out `\frac{\partial f}{\partial x}`.
- Then find out what Desmos's parser does with them. It may raise an
  error, which ODE Fields can tolerate, as it does for its own rows. It
  may silently misread them. That would be worse: say which.
- **Check what typing does to the user's ordinary words.** `del`, `par`
  and `grad` are letters people type: `grad` inside `gradient`, `par`
  inside `parabola`, and d·e·l as a product of variables. Is there a
  trigger that turns them into symbols without breaking ordinary typing?
  Options to compare:
  - a backslash command (`\nabla`);
  - a palette key;
  - only inside our own rows;
  - only while a plugin is on.

## Two ways the meaning could reach the graph

- **Rewrite into Desmos.** Desmos already differentiates: `\frac{d}{dx}`
  of an expression in several variables treats the others as constants.
  So ∂f/∂x could become hidden rows that Desmos evaluates and plots
  natively:
  - the gradient becomes a point or a vector;
  - the divergence becomes a sum of `d/dx` terms.
    Find out what that costs, what breaks, and whether it works in 3D, so
    that ∇f can be drawn with `vector()`.
- **Read and evaluate it ourselves,** as ODE Fields does. The symbolic
  derivative is in `src/symbolic/` and Physics Lab. The rows are drawn by
  our renderers.

For each, give:

- what the user sees in the expression list (the row's own result or
  error);
- whether it survives save and reload, and sharing to someone without the
  extension;
- the cost in typing latency;
- how it interacts with Vector Tools, whose fields could then be written
  ∇φ.

## Deliver for Part 2

- A written answer: can it be done, which way, and what it costs.
- A prototype in the mock-up extension: typing produces ∇ and ∂, and at
  least ∂f/∂x, ∇f (drawn as 3D arrows) and the ∂-form of the Burgers
  equation work end to end.
- Unit tests for the reading and the rewriting.
- A puppeteer script that types with real key events and screenshots the
  result.
- The open choices for Rafael: the trigger words and the two ways above.
  Don't choose.
