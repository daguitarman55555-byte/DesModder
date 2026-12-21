# Mock-up: the mechanics builder

Rafael asked for this on 2026-12-21: build physical systems by dragging parts onto the plane, edit them, simulate them, and get the Euler–Lagrange equations and everything else that can be derived. The spec is `docs/MECHANICS_BUILDER_SPEC.md`.

Open it with the `mockups` server in `.claude/launch.json`, at `http://localhost:8765/mechanics-builder/`. If you change `engine.ts`, rebuild with `node docs/mockups/mechanics-builder/build.mjs`.

## What it does

- **Parts**, dragged from the left onto the graph:

  - pivot;
  - cart: on a flat track, or in a circular bowl when you give it a bowl radius;
  - sliding mass: a sprung mass riding on a cart, along the cart's x or y;
  - rod + bob, and spring + bob (an elastic pendulum);
  - spring–damper: between two carts, or between a cart and a wall;
  - magnet pair: between two bobs;
  - DC motor with its R–L–(C) circuit: drives a cart's wheels.

  Each part attaches to what it is dropped near.

- **Editing.** Click a part to edit it: sizes, masses, stiffnesses, damping, mount points, and the water properties of a bob (displaced mass, added mass, drag). Derived values are shown read-only, for example a chassis's inertia M(w²+h²)/12 from its outline.
- **Dragging.** Drag a bob, a sliding mass, a cart or a pivot. The simulation pauses, the part follows the pointer through its own coordinates, and on release it runs from there.
- **The look follows Rafael's sheets:**
  - black line art and grey masses;
  - hatched ceilings, ground, walls and bowl;
  - looped coil springs and dashpots;
  - dashed verticals with θ and φ arcs;
  - a g arrow.
- **The panel derives, live, for whatever is built:**
  - the coordinates, T, V, D and 𝓛;
  - the generalized momenta;
  - each Euler–Lagrange equation;
  - the mass matrix;
  - H and dH/dt, and the momenta that are conserved;
  - the small-oscillation frequencies about a stable rest state.
- **Live readout:** the energy balance H − H₀ − (work in) + (losses). It stays near 10⁻¹⁰ J on conservative systems.

## The engine

The engine keeps every expression in an exact normal form: polynomial × cos/sin(integer combination of angles). Products of trig functions become sums. So the double pendulum comes out exactly as a textbook writes it:

> l₁²(m₁+m₂)θ̈₁ + l₁l₂m₂cos(θ₁−θ₂)θ̈₂ + l₁l₂m₂sin(θ₁−θ₂)θ̇₂² + gl₁(m₁+m₂)sin θ₁ = 0

The repo's general CAS gave correct but untidy forms; this was measured 2026-12-21. Mount points are symbols (ξ, η) like the s-vectors in Rafael's report. Decimals would print as 9/20.

The magnets' 1/d³ energy is outside the normal form. It is kept as U_B, and ∂U_B/∂q is taken numerically.

## Presets

- **Cart in a bowl (final exam):** the reduced model of Rafael's solution to his exam sheet. It has 9 coordinates and 18 states:

  - bowl angle φ with a turning chassis;
  - motor in a series RLC loop (coupling K·ν·φ·Q̇, ν = R/r_w);
  - three sprung masses;
  - an elastic double pendulum in water: buoyancy, plus added mass and drag relative to the water moving with the cart;
  - a magnet pair;
  - **Fire recoil impulse** on the control mass, applying q̇⁺ = q̇⁻ + M⁻¹J.

  Measured: over 4 s the energy balance closes to 1.8×10⁻⁴ J against 156 J of motor input, at 7× real time.

  Left out, as the panel says: suspension and pitch, motor mounts, the gear train and torsion spring, turning magnets, sloshing water, and the non-ideal Part II effects.

- **Double pendulum, triple pendulum:** the modes match √(g/l·(2∓√2)).
- **Pendulum on a sprung cart; elastic pendulum; motor-driven crane** (sheet 2, with the cable as an elastic link); **coupled carts with pendulums.**

## Not yet

- Pulleys, ropes, gears, inclines and closed loops; these are gates 2–4 of the spec.
- 3D.
- Imported geometry.
- Sending equations to graph rows.
- Screenshots: the browser pane was hidden for most of this session, so none are committed yet.
