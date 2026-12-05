# ODE / PDE 3D — standalone extension mock-up

This is a **desktop validation candidate**, not a verified release. It bundles
as an unpacked Manifest V3 extension without DesModder. Browser execution is
blocked in the Work container; Claude must run the supplied scripts on the real
page before calling the extension complete. See LEDGER.md.

## Build and install

From the fork, on `feature/ode-3d-extension-mockup`:

```sh
npm ci
node docs/mockups/ode-3d-extension/build.mjs
```

In Chrome's Extensions page, enable Developer mode and load
`docs/mockups/ode-3d-extension/extension`. Disable DesModder for this standalone
test. Open `https://www.desmos.com/3d`. Choose a renderer explicitly; none is
chosen for Rafael. Type derivative and starting-point rows, or choose a menu
example. The example menu adds its own rows; it does not delete your rows.
Existing incompatible equation sets are reported rather than silently replaced.

The packaged ZIP has the same directory structure, with the built extension
included. Rebuilding its source requires the repository's existing engines.

## Reading the pictures

- Three state variables: space curves, directional marks, moving dots at equal
  time intervals, equilibrium markers and eigenvalues in the findings panel.
  The finite-time largest Lyapunov estimate is **not a proof of chaos**.
- Two state variables: `(x(t),y(t),t)`, plus a light phase-plane projection.
  A center becomes a helix; Van der Pol winds toward a repeating oscillation;
  a damped spring contracts; a forced oscillator distinguishes different times.
- PDE: the floor axes are the two independent variables and height is u.
  Fold triangles join only existing characteristic samples at matched signed
  steps. Shock-mode smooth cells are cut at detected shocks, with separate
  cliff walls. Wall interiors visualize a jump, not intermediate solutions.
  Grey characteristics continue the fold and may cross after breaking.
- The black PDE profile follows the time control. The breaking marker uses
  the engine's breaking coordinates and a sampled profile height.
- Partial derivatives of a named scalar draw a sampled derivative surface.
  If the original scalar has z as an argument, it is evaluated on z=0; the
  panel states that restriction. Gradients draw arrows in the full 3D box.

Every menu example states a takeaway. The menu includes separate examples for ∇ and ∂.
Lorenz has a separate two-starts example with an initial separation of 10⁻⁶.

## Architecture and constraints

`read.ts` uses Desmos's parser, the existing systems derivative-row matcher,
PDE mock-up reader, ODE compiler, and starting-point splitter. It sends expanded
syntax trees, never executable source, to a worker. `compute.ts` calls the
existing system3 and characteristics engines. A new job terminates the previous
worker; old replies and old native submissions are discarded by generation.

The only production change is `compileExpressionTree`, exposing the same
numeric compiler to structured-cloned trees. Numerical algorithms are unchanged.
The planar mock-up exports its existing row matcher for reuse.

Generated rows have a session-specific prefix and `secret: true`; removal owns
only those IDs. Literal geometry is submitted in small pieces with a task yield
between rows. No dispatch occurs in a renderer. Source ODE/PDE rows retain their
LaTeX; the existing evaluator bridge masks outgoing copies with blank statements.
No server or external computation service is used. The extension fetches only
its packaged worker resource; Desmos itself still uses its normal network.

## Renderer comparison — no default selected

| Mode      | Implementation                                                    | Trade-off                                                                      | Measured here |
| --------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------- |
| Native    | Desmos curves, vector lists, banded triangles                     | Native surface occlusion and graph persistence; evaluator/typesetting cost     | Not run       |
| Canvas 2D | Current Desmos camera, depth-sorted projected geometry            | CPU work; painter sorting cannot correctly resolve every intersecting triangle | Not run       |
| WebGL     | One overlay context, depth buffer, batches by color and primitive | Correct depth among own opaque triangles; no user's surface depth              | Not run       |
| Hybrid    | Native static geometry, overlay moving dots/profile               | Native tubes and overlay dots may differ by pixels                             | Not run       |

Overlay geometry is clipped to the current math box. It does not appear in
Desmos exports and does not hide behind user surfaces. The existing depth-copy
approach could be integrated, but is **not implemented here**. WebGL uses simple
lines and triangles rather than shaded tubes. No 60 FPS or 100 ms guarantee is
claimed before desktop measurements. Secret rows may or may not suppress all
MathQuill typesetting: that is an explicit benchmark, not an assumed fact.

## Desktop verification

```sh
node docs/mockups/ode-3d-extension/shots.cjs
node docs/mockups/ode-3d-extension/typing-check.cjs
node docs/mockups/ode-3d-extension/probe-native.cjs
```

Set `CHROME_PATH` if Puppeteer does not find your Chrome for Testing binary;
set `HEADFUL=1` to watch the run. `shots.cjs` loads only this extension, walks
all examples and four renderers, fits the example box, saves
`docs/assets/ode-3d-<index>-<renderer>.png`, and writes `timings.json`.
Read the screenshots: a nonempty canvas is not evidence of correct geometry.
Also repeat PDE cases in shock mode with the panel selector.

Timings distinguish worker build cost, synchronous submission cost, evaluator
completion, two additional animation frames, and dragging frame intervals.
**Evaluator completion plus two frames is not a proven GPU draw-completion
signal.** The screenshots are the visual evidence. The native probe compares
visible literals, secret literals, a collapsed folder, zipped numeric lists,
tables and formula-built lists, stopping escalation after a >100 ms submission.
It leaves unsupported API variants as errors in its output rather than inventing
successes. Precision/curvature/interpolating-polynomial and per-element-color
comparisons remain outstanding.

Run automated checks with the repository's Jest configuration. When network is
unavailable, use `check-offline.cjs`, which explicitly uses the existing cached
Desmos build and records its SHA-256 rather than pretending it is current.

## Operators: what is possible and what costs remain unknown

There is no new Desmos evaluator operator registry. We read symbol rows ourselves.
The prototype offers palette insertion and explicit commands: choose symbol
entry, type `\grad ` / `\nabla ` for ∇ or `\par ` / `\del ` for ∂. Space or
Enter commits a command. Ordinary `gradient`, `parabola`, and `del` are unchanged.
This avoids silently converting products of variables. Bare-word autocorrection
is **not installed**. Live retention through edits and saved state must pass the
key-by-key test; insertion alone is not sufficient evidence.

| Meaning route                     | Expression row                                                               | Saving / recipient without extension                                                   | Cost                                                          |
| --------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Native rewrite                    | Keep source symbol row; emit hidden ordinary derivatives and vector geometry | Generated native rows persist; source symbols can error without extension              | Native evaluator and typesetting; not measured                |
| Own symbolic compiler (prototype) | Source retained; evaluator copy masked; findings in panel                    | Source survives; overlay needs extension; generated native geometry remains a snapshot | Worker compilation and sampling; browser latency not measured |

`operators.ts` includes native derivative and gradient rewrite builders, tested
as strings. The **native derivative-evaluation route is not wired into the UI**;
the working code path is symbolic differentiation followed by the selected
renderer. PDEs and symbolic operators currently require radian mode. Partial/PDE rewriting intentionally accepts a bounded canonical
fraction syntax and refuses unsupported partial notation. Mixed second partials,
divergence, curl, Laplacian, Vector Tools integration, and aliases beyond the
explicit commands remain follow-up work. A proposed Vector Tools integration
would consume the same differentiated AST components without cross-plugin calls.

## Completion gate / open choices

Rafael retains the renderer default, symbol trigger policy, native rewrite versus
own evaluation, and the depth-copy trade-off. This candidate cannot be marked
complete until the desktop run establishes real row entry, symbol retention,
rendering, save/reload, removal preserving user rows, and measured costs.
Known implementation gaps above are not hidden behind a successful build.
