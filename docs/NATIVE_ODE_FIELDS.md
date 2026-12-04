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
