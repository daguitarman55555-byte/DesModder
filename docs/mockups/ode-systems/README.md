# ODE systems mock-up

ODE Fields reading two rows `x' = …`, `y' = …` as one planar system, on a
real Desmos graph. Built 2026-12-04 to decide how systems should look and
behave before they go into the plugin. It answers GPT Work's note on the five
stress fields: a single slope y' = ẏ/ẋ cannot show the direction of time, or
whether a cycle attracts or repels. A system can.

## Running it

```sh
node docs/mockups/ode-systems/build.mjs        # bundles engine.ts → engine.js
python -m http.server 8765 --directory docs/mockups
# open http://localhost:8765/ode-systems/
node docs/mockups/ode-systems/shots.cjs        # every example, with numbers
```

Or start the `mockups` entry in `.claude/launch.json`. It needs the network:
the graph is Desmos's public API with its demo key, which is also why it
cannot be published as an artifact.

## What is real and what is mock-up

Real: the graph, Desmos's parser, ODE Fields' compiler (`compileExpression`,
added to `equation.ts` for this) and its Dormand–Prince integrator. Every
number below comes from them.

Mock-up: the expression list on the left stands in for native rows, which
the plugin already takes over through its evaluator bridge. The findings box
would not exist in the plugin: findings would be point labels on the graph
and the row's action strip.

## What it shows

- **Arrows with a direction of time**, shaded by speed or scaled by it, or the
  slope marks a single y′ row gives, for comparison.
- **Trajectories** forward in time, the past lighter, heads along them.
  Click the graph to start one. The play button moves a dot along each.
- **Equilibria**, found by Newton from a grid and classified by the
  linearisation: filled attracts, hollow repels, half-filled is a saddle, a
  ring round a dot is a center. Where the linearisation cannot decide (a
  linear center, or a degenerate point), trajectories started round it do.
- **Closed orbits**, found where a trajectory's crossings of a section
  converge, with their period, and called attracting, repelling, semi-stable
  or neutral by perturbing them. Solid attracts, dashed repels.
- **Non-autonomous systems** (t in a row): the field is drawn at the time
  slider's t, and there are no fixed equilibria.

## Measured (shots.cjs, 2026-12-04)

| Example          | Found                                                                                     | Known                               |
| ---------------- | ----------------------------------------------------------------------------------------- | ----------------------------------- |
| Damped pendulum  | stable spirals at 2kπ, λ = −0.125 ± 0.992i; saddles at ±π                                 | same                                |
| Van der Pol μ=1  | unstable spiral at 0; attracting cycle, period 6.66329                                    | period 6.663287                     |
| Lotka–Volterra   | center at (3, 2), λ = ±0.775i (by trajectories); saddle at 0; orbit neutral, period 8.946 | (γ/δ, α/β) = (3, 2); √(αγ) = 0.7746 |
| Clover           | origin repelling, degenerate (by trajectories); attracting cycle, period 2.474            | repelling origin; G = 1 attracts    |
| Triple rings     | unstable spiral at 0, λ = 36 ± 20i; r = 1, 3 attracting, r = 2 repelling, period 0.31416  | 2π/20 = 0.314159                    |
| Quadruple spiral | 4 stable spirals λ = −2 ± 2i, 4 saddles, unstable spiral at 0 λ = 1 ± i                   | same                                |
| Forced Duffing   | no equilibria; field drawn at t                                                           | —                                   |

What the mock-up found wrong in its own first version, before any plugin
code: a spiral into a focus has converging section crossings too (now a cycle
needs a size); straight-chord crossings on Van der Pol's sharp bends were off
by 3e-4 and hid its convergence (now cubic Hermite); every ring has the same
period, so cycles are told apart by position; Newton stops at many points
round a degenerate root (now clustered); a wall-clock limit cut the fast
rings short (now a step budget).

Recompute times in headless Chrome: 11–140 ms, 780 ms for the rings, whose
trajectories use their full 20 000 steps turning at 20 rad per unit time. The
plugin would need the trace cache it already has, and probably a worker.

## Rafael's answers (2026-12-04), now built into the plugin

1. Initial values are typed in the ODE's own row: `y' = … {1, 0}`.
2. Slope marks by default; arrows are a setting.
3. One length by default; length and shade by speed are settings.
4. The past (left to me): drawn lighter.
5. Labels on hover.

See "Starting points in the row, and planar systems" in
`docs/NATIVE_ODE_FIELDS.md`. The mock-up's analysis moved into
`src/plugins/ode-fields/system.ts`, which `engine.ts` now imports.
