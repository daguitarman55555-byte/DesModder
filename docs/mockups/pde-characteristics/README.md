# First-order PDE mock-up

ODE Fields solving a first-order PDE a u_x + b u_t = c by characteristics,
on a real Desmos graph. Step 2 of widening ODE support (2026-12-04), after
planar systems: first-order PDEs, then 1+1D evolution PDEs, then Laplace and
Poisson. Built to decide how PDEs should be typed and drawn before they go
into the plugin.

## Running it

```sh
node docs/mockups/pde-characteristics/build.mjs     # bundles engine.ts → engine.js
python -m http.server 8765 --directory docs/mockups
# open http://localhost:8765/pde-characteristics/
node docs/mockups/pde-characteristics/shots.cjs     # every example, with numbers
```

It needs the network, because the graph comes from Desmos's public API with
its demo key.

## What is real and what is mock-up

These parts are real:

- the graph;
- Desmos's parser;
- the engine, `src/plugins/ode-fields/characteristics.ts`, which already
  lives in the plugin and has 19 unit tests against closed forms
  (`characteristics.unit.test.ts`).

These parts are mock-up:

- the rows on the left, which stand in for native rows;
- the settings box;
- the findings box. In the plugin, its contents would be hover labels and
  the row's status line, as for systems.

## How a PDE is read

- **The equation.** Type it with subscripts: `u_t + u u_x = 0`.
  - The two subscripts name the axes. t (or y) goes up.
  - The unknown may be a Greek letter: `ρ_t + (1 − 2ρ) ρ_x = 0`.
- **Must be first order in the derivatives.**
  - This is checked numerically: F(p, q) must equal F(0, 0) + a p + b q at
    four test points.
  - So `u_x² + u_t² = 1` is refused by name. That is the fully nonlinear
    kind, which needs Charpit's equations, and those are not built.
- **Its kind.** The page sorts each PDE as linear, semilinear or
  quasilinear. It is a conservation law u_t + f(u)\_x = 0 if c = 0 and a/b
  depends on u alone.
- **The data.** Give it in either of two ways:
  - after the equation in braces, as Rafael chose for ODE starting points:
    `u_t + u u_x = 0 {e^{-x²}}`. A piecewise value inside the braces, like
    `{{x<0:1,0}}`, is still data, not a restriction;
  - as its own row: `u(x, 0) = g(x)`, or `u(0, t) = h(t)` for data on a
    vertical line.

## What it shows

- **Characteristic curves** from the data line, with the data line drawn
  thick.
- **Colour by u.** Wherever no characteristic carries u, the colour comes
  from the shock solution.
- **The breaking point:** where neighbouring characteristics first meet.
  - The variational equation finds it, to within 1e-5.
  - If the data jumps, the curves cross at once. It then says so and marks
    the jump on the data line.
- **Where curves meet, a choice:**
  - **Shock (physical).** The entropy solution, from the Lax–Oleinik
    formula. This is exact: no time-stepping smears the shock. It shows:
    - shock curves, drawn thick;
    - fans (rarefactions), as dashed rays;
    - each shock's jump and its Rankine–Hugoniot speed.
  - **Fold (every curve).** Every characteristic carries on, so u takes
    several values. Overlapping colour shows the fold.
- **The profile u(x) at t.** A time slider and a play button run it.
  - In shock mode, the fold is drawn faintly behind the shock. You can see
    that the shock cuts the S-curve where the two areas it cuts off are
    equal.

## Measured (shots.cjs and the unit tests, 2026-12-04)

| Example                                 | Found                                | Known                   |
| --------------------------------------- | ------------------------------------ | ----------------------- |
| Transport u_t + 2u_x = 0                | u = g(x − 2t) within 1e-7            | exact                   |
| Spreading u_t + x u_x = 0               | u = g(x e^{−t}) within 1e-7          | exact                   |
| Decay u_t + u_x = −u                    | u = g(x − t) e^{−t} within 1e-7      | exact                   |
| Rays x u_x + y u_y = u, u(x, 1) = sin x | u = y sin(x/y) within 1e-7           | exact                   |
| Burgers, e^{−x²}                        | breaks at t = 1.165822, x = 1.414214 | √(e/2), √2              |
| Burgers, e^{−x²}, at t = 3              | one shock; ∫u dx = √π within 2e-3    | mass conserved          |
| Burgers, jump down 1 → 0                | shock at x = t/2 within 1e-6         | Rankine–Hugoniot ½      |
| Burgers, jump up 0 → 1                  | u = x/t within 1e-6                  | the fan                 |
| Traffic, ρ = 0.25 then 1                | shock at −0.25 t within 1e-6         | 1 − ρL − ρR             |
| u_t + u² u_x = 0                        | refused: inflection point            | convex-hull rule needed |

Each example recomputes in 150–520 ms in headless Chrome. That counts
181 characteristics, the shock curves, and the colour raster.

## What the mock-up found wrong in its own first version

- **Straight lines between the integrator's points were off by 3e-5.** They
  are now cubic Hermite curves using the field's own slopes.
- **The trapezoid rule for ∫g moved shocks by 0.008 when the data
  jumps.** Adaptive Simpson now integrates piecewise data exactly.
- **A steep but unbroken wave was called a shock.** Its feet spread far
  apart, but u stays continuous. Now only a real jump in u counts.
- **A grid foot just across a data jump took the wrong side's value.** That
  painted the fan's edge in the wrong colour. Now a foot counts only if
  Newton converges on it.
- **A jump in the data was reported as breaking at t ≈ 0.1,** after the
  curves' first σ-steps. It is now found in the data, on the data line.

## Open choices for Rafael

1. **Data.** Should the braces after the equation, `{e^{-x^2}}`, be the
   advertised way, as for ODE starting points? Or the separate row
   `u(x, 0) = …`, which can also give data on x = 0? Both work in the
   mock-up.
2. **What the graph shows first:**
   - the x–t plane, with characteristics and colour;
   - or the profile u(x), moving with a t slider. In the plugin, the
     profile could be a real Desmos curve.
3. **Where characteristics meet:**
   - default to the shock, which is what water and traffic do;
   - or default to the fold, which is what the equation literally says.
     The other one becomes a setting.
4. **Colour by u:** on or off by default?

## Not built

- **Fully nonlinear equations** such as |∇u| = 1, the eikonal equation.
  They need Charpit's equations.
- **Shocks for a flux with an inflection point,** such as Buckley–Leverett.
  That needs the convex-hull construction.
- **Data on a curve** rather than a line.
- **Initial data and boundary data together,** on a quarter plane.
- **A shock rule for a balance law with a source,** such as
  u_t + u u_x = −u. It is drawn as a fold, and the page says why.
