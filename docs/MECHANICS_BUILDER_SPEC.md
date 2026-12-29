# Mechanics builder: spec

Rafael asked for this on 2026-12-21. He wants to build physical systems by dragging parts onto the plane, edit their sizes and properties, simulate them, and get every equation that can be derived. Euler–Lagrange equations come first. The reference targets are his four sheets: the pulley-and-disk system, the crane cart, and the two "Physics Final Exam" boards. For the last board, his solution is a written report (`Physics_Final_Boss.tex`, kept in his Downloads zip, not in the repo).

The mock-up comes before any build, as usual: `docs/mockups/mechanics-builder/`.

## Rafael's decisions (2026-12-21)

1. **Audience:** general engineering, not only AP.
2. **2D first.** 3D comes later, on the same engine.
3. **Imported geometry sets the physical properties:** mass, centre of mass, inertia, and anything else that can be derived from it.
4. **It is its own panel.** It is not broken into rows like Physics Lab and Vector Tools.
5. **Output:** everything that can be derived.

## One method for everything

There is one method, not one trick per system. It is the one Rafael's solution uses:

- **Generalized coordinates _q_.** Each joint adds its own: a pin gives θ, a slider gives x, an elastic link gives r and θ. A circuit loop adds a charge Q.
- **Lagrangian L = T − V,** built part by part:
  - each mass adds ½m|v|², each rotating body adds ½Iω²;
  - each spring, gravity, magnet pair and capacitor adds to V;
  - each inductor adds ½LQ̇²;
  - a motor adds the coupling term KαQ̇.
- **Rayleigh dissipation D:** dampers, resistors, viscous bearings and fluid drag.
- **Generalized forces Qᵢ:** applied forces, voltage sources and torques, each projected through its Jacobian ∂r/∂qᵢ.
- **Constraints:**
  - inextensible ropes and gears are holonomic;
  - rolling is non-holonomic;
  - a closed loop of joints is solved with Lagrange multipliers, so the constraint forces themselves are an output.
- **Events:**
  - impacts, a rope going slack and stick–slip friction switch the equations;
  - impulses (the nuclear recoil on the exam board) change velocities through q̇⁺ = q̇⁻ + M⁻¹J.

From this the engine writes
d/dt ∂L/∂q̇ − ∂L/∂q + ∂D/∂q̇ = Q,
which is the same as M(q)q̈ + C(q, q̇) + ∇V + ∇D = Q. It simulates that, and it shows every equation along the way.

### Exact algebra for planar mechanisms

The kinematics of planar linkages is always a trigonometric polynomial: sums of products of lengths, velocities and sin/cos of the joint angles. The engine keeps every expression in an exact normal form, a polynomial whose coefficients multiply a single harmonic cos(n·q) or sin(n·q) with integer n. Products of sines and cosines are turned into sums. This has two consequences:

- sin²θ + cos²θ cancels exactly;
- cos θ₁ cos θ₂ + sin θ₁ sin θ₂ becomes cos(θ₁ − θ₂).

So the equations come out in their textbook form, with no general simplifier needed. Measured 2026-12-21: on the double pendulum, the general CAS in `src/symbolic` gave correct equations, but left sin²+cos² and uncancelled terms in them. Square roots (a spring between two arbitrary moving points) fall outside the normal form, and those terms go to `src/symbolic`.

## What can be simulated, by tier

| Tier                           | How it runs                                      | Parts                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A: exact ODE/DAE**           | Lagrangian above                                 | Point masses, rods with mass, rigid bodies of any shape, pendulums (also elastic or with a changing length), carts, inclines, curved tracks and bowls, pulleys and ropes, gears and differentials, rolling wheels, linear and nonlinear springs, torsion springs, dampers, Coulomb friction, DC motors, RLC circuits, dipole magnets, buoyancy and added mass (lumped), lumped heat capacity and conduction |
| **B: fields (PDE)**            | the GPU solvers already in `src/field-rendering` | Vibrating strings and standing waves, beams, fluid–structure (the FLIP solver), heat in a body, E and B fields around charges                                                                                                                                                                                                                                                                               |
| **C: events and closed forms** | an event, or a formula plus a picture            | Nuclear decay recoil (an impulse), photoelectric emission and energy levels, thin lenses and mirrors (ray tracing), quasi-static gas cycles                                                                                                                                                                                                                                                                 |

How the reference sheets map onto the tiers:

- **Pulleys and rolling disk:** all tier A.
- **Crane cart:** all tier A. The cable length is a coordinate.
- **Exam board 1:**
  - tier A: the mechanics, the motor and the circuits;
  - tier B: the string's harmonics and the Venturi flow;
  - tier C: the photoelectric cell, the lens and mirror, the nuclear decay and the energy levels.
- **Exam board 2:** tier A for the reduced model in Rafael's solution. Its water tank can be the tier A lumped model or the tier B fluid.

## What is derived (decision 5)

- **The model itself:** coordinates, T, V, D, L, the generalized forces, and each Euler–Lagrange equation in the form M q̈ + … = Q.
- **Matrices:** the mass matrix M(q), the Christoffel terms, and the first-order state form ẏ = f(y).
- **Energy and conservation:**
  - the Hamiltonian H(q, p) and Hamilton's equations;
  - the energy E, and its balance dE/dt = (power in) − 2D;
  - the momentum of each cyclic coordinate (one with ∂L/∂q = 0), which is conserved;
  - the constraint forces, from the multipliers.
- **Near an equilibrium:**
  - the equilibria, solved exactly when possible and numerically otherwise;
  - the linearization (M, B, K);
  - the normal modes and their frequencies;
  - stability, from the eigenvalues.
- **Simulation and outputs:** the numerical trajectory, phase portraits, Poincaré sections for chaotic systems, and any quantity sent to the graph as a row.

## Imported geometry (decision 3)

- **2D (SVG, DXF):** each closed outline becomes a polygon. Green's theorem gives its area, centroid and second moment of area exactly. With a density these become mass, centre of mass and moment of inertia about any pivot. Holes subtract.
- **3D (STL, OBJ, glTF):** each triangle with the origin forms a tetrahedron. Summing over them (the divergence theorem) gives the volume, the centroid and the full inertia tensor. Its eigenvectors are the principal axes. The mesh is simplified for drawing only, never for these numbers.
- **What "editing" covers:**
  - in scope: scale, the dimensions of primitives, material (density, elasticity, friction), and attachment points and joints;
  - out of scope: sculpting the mesh itself. That is a CAD program.

## How it is drawn

- **Drawing:** the panel owns the model and the solver, and the parts are painted on a canvas over Desmos's graph paper.
  - The first plan was that Desmos draws, from lists pushed to it each frame. The mock-up tried it: one cart of rows took 60 ms a picture. The canvas takes about 0.1 ms.
  - What stays Desmos's own: the paper and its axes, the equations in the panel, and whatever is sent to the graph.
- **Equations:** they show in the panel. "Send to graph" writes the whole machine as rows in a folder, which run in plain Desmos for anyone, without the extension. Single equations are copied as LaTeX; a single quantity as a row is still to come.
- **Dragging:**
  - a part follows the pointer through its own coordinates (inverse kinematics), so dragging a bob sets θ;
  - while time runs, the pointer pulls it like a hand, by a spring with a damper, and all that hangs on it answers (Rafael, 2026-12-26);
  - while time stands still it is only put elsewhere, and starts from there.

## Gates

0. **Mock-up** (built 2026-12-21, `docs/mockups/mechanics-builder`): 2D, drawn in the style of Rafael's sheets.
   - Parts: pivot, cart (flat or in a bowl), sliding mass, rod and elastic pendulum (with water: buoyancy, added mass, drag), spring–damper, magnet pair, DC motor with RLC, and a recoil impulse.
   - Presets include the reduced exam-board cart.
   - It shows live Euler–Lagrange equations, energy balance and modes, and parts can be dragged.
1. Panel plugin with the trig-polynomial engine in `src/`, with unit tests against hand-derived equations.
   - **Begun 2026-12-28.** The engine is `src/mechanics`; the mock-up is built from the same files. The plugin is `src/plugins/mechanics-builder`.
   - In it: pivot, rod and bob, spring and bob, cart, sliding block, spring–damper, ball, ground, and since the second group pulley with blocks, guide pulley, rope and gear, with hits and friction between them; since the third group circuits and motors; since the fourth bars and joints; twenty-five examples; play, reset, undo; dragging; every value of a part; energy books; Lagrange's equations; rows for the graph. A machine is kept in the plugin's settings, not in the saved graph.
   - A pulley's rope is one coordinate until a block lands or the rope goes slack (`src/mechanics/pulley.ts`); from there both blocks fly, tied by a rope that can only pull, until Reset.
   - A rope laid by hand winds onto a wheel and lifts off it without a jump in its length, and remembers how many turns it has made. Rows for the graph cannot hold such a rope, and the plugin says so.
   - **No part brings another** (Rafael, 2026-12-28). A cart is free: it falls, rolls on its wheels, tilts and runs off an edge. One on a level rail is a kind of its own, and the examples use it. A block can be loose, and a spring holds any two things.
   - **Ground** (`src/mechanics/curve.ts`) is a level floor, a straight piece, or a line drawn by hand, made of arcs that join smoothly; a place that is there twice is a corner. Either end can go on for ever. It is met from both sides.
   - **Trails:** each part can leave one, for as many seconds as is asked for, or for ever.
   - **Circuits and motors** (third group, 2026-12-28; `src/mechanics/circuit.ts`): wire, batteries and alternating voltage, resistor, lamp, fuse, capacitor, coil, switches and relay, diode and LED, transistors, meters, motor, earth. Each button opens its kinds.
     - Wires go from pin to pin, by two clicks or a drag, and keep to right angles. R turns a part. A click works a switch.
     - A motor put on a gear, a pulley, a cart or a pivoted rod turns it, and is a generator when it is turned itself. Its rotor is part of the machine's Lagrangian, and its current is in the circuit's equations, which the panel writes by Kirchhoff's laws.
     - One set of energy books for both: what the batteries give, what the parts hold and what turns to heat.
     - Rows for the graph hold a circuit whose parts all obey straight laws, by its exact step. Lamps, diodes, LEDs, transistors and relays do not, and the plugin says so.
     - Still in the mock-up only: logic, chips, solar cells, heat generators, and coils that share their flux.
   - **Bars and joints** (fourth group, 2026-12-28; `src/mechanics/frame.ts`, `frames.ts`): joints that are free, held, on a rail at any tilt, stiff, or with a weight; bars of eight materials, beams that bend, hanging ropes, coil springs, rams, cranks with a motor of their own. They may close loops, which the Lagrangian machine cannot.
     - A joint has its x and y, and each bar a condition on them. Every frame is a body of its own, stepped beside the machine at up to 960 steps a second, with the clock, the ground, the hand and the energy books in common.
     - A bar goes from place to place by clicks, and the next one goes on from there until Escape. A joint let go on another becomes one with it. A drag makes the bars as long as they are drawn then.
     - A circuit's motor put on a bar with one pinned end turns it, and is turned by it.
     - Bars are tinted red where they are pulled and blue where pushed, the more the nearer they are to giving way. They do not break yet: that comes with the materials.
     - Rows for the graph (`frame-rows.ts`) work out the bars' forces by elimination. A crank goes round evenly in them. Slack ropes, bending beams, rubber and the air on bars cannot be sent, and the plugin says so. A frame that is rigid is only drawn.
     - Bars meet the ground with their joints, and nothing else: they go through carts, blocks, balls and each other, and cannot be tied to the parts of the first shelf.
     - Tested against the pendulum's period, the slider-crank, a truss, a clamped beam and a motor's run-up by hand, and row by row against the solver.
   - Not yet: a rod does not hit a block, a channel does not stop a loose block, and a spring cannot hold a pulley's block.
   - Hard hits of a block on a hilly ground: in 90 random falls at most 0.13 J was unaccounted for.
   - Not possible yet: a rope tied to a pulley's own block or to a gear.
   - Tested by hand-derived equations for the double pendulum, the cart with a pendulum, the elastic pendulum, the Atwood machine with a heavy pulley and the gear pair, and live in Desmos.
   - Still in the mock-up only, to be carried over group by group: the rest of electronics, materials and breaking, water, wind and other fields, heat and phases, magnets and charges, robots, sounds, the graphs over time, and the other levels.
2. Closed loops and multipliers: four-bar linkage, piston, pulleys and ropes.
3. Contacts, friction and events: impacts, slack ropes, rolling, stick–slip.
4. Bodies from imported 2D geometry, and inclines and bowls drawn as curves.
5. Tier B coupling: strings, then the fluid tank.
6. Tier C parts.
7. 3D.

## Open questions for Rafael

- **Name:** "Mechanics builder" is a working title. The scope is wider than mechanics.
- **Default integrator:** a symplectic one (energy stays bounded; better for chaos and long runs) or an adaptive RK45 (more accurate for short runs, with dissipation). Both will exist; the question is which one is on by default.
- **Running without the plugin:** built (`src/mechanics/desmos-rows.ts`). It goes in slow motion, about 2 ms a step at a tick a picture, and without hits.
