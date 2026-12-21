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

## Second round (2026-12-21)

Rafael asked for: art closer to the sheets; every component drawn; electric and magnetic fields; fluid motion; analysing part of a system on its own; more parts; and 18+ decimal places. His picks are in the memory note: precise mode; field lines plus live water; all four analysis views; all four groups of new parts.

### Speed and precision

- **Faster live motion.** `program.ts` compiles every output of a system into one function, so each cos/sin is computed once per evaluation. It solves M q̈ = −rest by Cholesky and allocates nothing per step. RK4 runs 2.7× faster on the exam cart, so the live run now takes 2880 steps per second.
- **Precise mode** (in the panel). The same term lists are evaluated in double-double arithmetic (`dd.ts`, about 32 digits) and integrated by Gragg–Bulirsch–Stoer in a Web Worker (`precise-worker.js`).
  - Each run is done twice, with unrelated step sequences. The "places" column is how many decimal places the two runs agree on.
  - Measured:
    - Exam cart, 0.5 s: 26–28 places, energy balance 1×10⁻²⁴ J. The live run gets 11–14 places.
    - Chaotic double pendulum, 1 s: the two runs agree to 21 places.
  - Typed values are read as the decimals typed, not their float64 neighbours. The clock is kept in double-double too.
- **Rest states and modes, precisely.** Newton's method finds the rest state in double-double; the stiffness comes from exact symbolic derivatives, and the modes from Jacobi rotations. For the double pendulum, ω² matches (g/l)(2 ∓ √2) to 31 digits.
- **Exact magnet and charge forces.** Magnets (U_B) and charges (U_E) now have closed-form gradients, ∇U·∂d/∂q, where the magnets used a central difference before. Both use a 5 cm core.

### Drawing and layers

- **Desmos draws** the new parts, wheel spokes that turn, k/c labels, and each motor's series circuit (ε, a zigzag R, coil L, plates C).
- **An overlay canvas** on the same graph paper draws the things that would be too slow as Desmos rows:

  - E field lines; B lines around the magnets; ⊙/⊗ for a uniform B.
  - Current dots and the current in each circuit.
  - Free-body arrows.
  - The isolated "ghost" run.
  - Water: FLIP particles (`../flip-bench/flip.js`) in each tank's own turning, accelerating frame, with the bobs as moving obstacles.

  The water is one-way: the bobs still feel the lumped buoyancy, added-mass and drag terms, which keep the energy accounting exact.

  The overlay draws one frame behind, because Desmos paints a frame after its rows are set. Toggles for each layer sit under the view checkboxes.

### New parts

- Pulley + rope (Atwood); a disk pulley has inertia ¼M.
- Gear pair: disks with inertia ¼(m_a + m_b)r_b², an optional torsion spring, and pendulums on the driven gear.
- Point charges: Coulomb pairs, on a body or fixed.
- Capacitor plates: a uniform E, as the potential −qE·r.
- Coil: a uniform B, through L += ½qB(xẏ − yẋ).

New presets: an Atwood machine with a pendulum, a gear train driving a pendulum, and charges between plates in a magnetic field. Energy balances to 10⁻¹⁰ J or better on all of them.

### Analysing part of a system

Shift-click parts to make a group. The panel then gives four views:

- **Its own equations:** the group's rows of the full system, with every outside coordinate listed as driving it.
- **A free-body diagram:** joint forces = m·a − the known forces. On a free spring pendulum the joint force comes out 0, as it should.
- **Energy flow by connection:** the integral matches the group's energy change to 10⁻⁴ J at frame-rate sampling.
- **Run it alone:** the group cut loose with its mounts held, drawn as a dashed ghost.

## Not yet

- Strings, a gas piston with heat flow, and optics (Rafael picked them; next round).
- Inclines, curved tracks, Coulomb friction and impacts.
- Closed loops; ropes going slack; two-way water forces on the bobs.
- The precise mode's speed: an interpreted double-double evaluator, about 100 s of computing per simulated second on the exam cart.
- 3D.
- Imported geometry.
- Sending equations to graph rows.
- Screenshots: the browser pane was hidden for most of this session, so none are committed yet.
