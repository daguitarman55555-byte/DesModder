# Mock-up: the mechanics builder

Rafael asked for this on 2026-12-21: build physical systems by dragging parts onto the plane, edit them, simulate them, and get the Euler–Lagrange equations and everything else that can be derived. The spec is `docs/MECHANICS_BUILDER_SPEC.md`.

Open it with the `mockups` server in `.claude/launch.json`, at `http://localhost:8765/mechanics-builder/`. The engine is `src/mechanics`, which the extension uses too. If you change it, rebuild with `node docs/mockups/mechanics-builder/build.mjs`.

## What it does

- **The shelf** (`ribbon.js`). All parts stand along the top: a tab for each kind, its parts in named
  groups side by side, each a picture with its name. One kind shows at a time, always in the same place.
  A group with no room folds into one tile that opens downwards. ▴ folds the whole shelf away; a tab then
  lets it down until a part is taken. Drag a part, or click it to put it in the nearest free place.
  **Ctrl+K** searches parts and examples. **Examples** is a gallery; its pictures are in `thumbs/`, made by
  `make-thumbs.cjs` (run it again after adding an example).
- **The side panel** (`side.js`) has four tabs: About, Part, Equations, Analysis. Choosing a part shows it,
  and letting go brings back what was there. Equations are written only while they are looked at.
- **Parts**, dragged from the shelf onto the graph:

  - pivot;
  - cart: on a flat track, or in a circular bowl when you give it a bowl radius;
  - sliding mass: a sprung mass riding on a cart, along the cart's x or y;
  - rod + bob, and spring + bob (an elastic pendulum);
  - spring–damper: between two carts, or between a cart and a wall;
  - magnet pair: between two bobs;
  - DC motor with its R–L–(C) circuit: drives a cart's wheels.

  Each part attaches to what it is dropped near.

- **Editing.** Click a part to edit it: sizes, masses, stiffnesses, damping, mount points, and the water properties of a bob (displaced mass, added mass, drag). Derived values are shown read-only, for example a chassis's inertia M(w²+h²)/12 from its outline.
- **Moving** (`move.js`). Everything that was put somewhere can be picked up again, by the point it is grabbed at. The ground is taken by its line or its hatching and lifts what stands on it; a cart stays level until it is clearly pulled up or down; a bowl is taken by its wall, a field box by its middle or a corner, a rod by its top to hang it on something else, or with Alt to change its length. Nothing is pushed into the ground. Arrow keys nudge, Shift+arrow goes further, Ctrl+C, X, V and D copy a part with all that hangs on it. The simulation pauses while a part is held.
- **Mass and size, each on its own** (`hole.js`). Typing a mass leaves the radius alone; "mass and size" puts them back together at the material's own density. Gas in a shell takes the pressure its mass asks for, with the push of squeezed electrons above 1000 kg/m³. Below 9/8 of its Schwarzschild radius (Buchdahl) a ball falls in: the page follows as free fall seen from far off, the hole gives off Hawking radiation with MacGibbon's count of particles, takes in the light and air round it, and ends in a blast of all the mass it still had. The fall itself gives no blast (Birkhoff). Left out: spin, charge, the light of what falls in, and secondary heating by the blast.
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

- **Cart in a bowl (final exam):** see "The complete exam cart" below.
- **Double pendulum, triple pendulum:** the modes match √(g/l·(2∓√2)).
- **Pendulum on a sprung cart; elastic pendulum; motor-driven crane** (sheet 2, with the cable as an elastic link); **coupled carts with pendulums.**

## Second round (2026-12-21)

Rafael asked for: art closer to the sheets; every component drawn; electric and magnetic fields; fluid motion; analysing part of a system on its own; more parts; and 18+ decimal places. His picks are in the memory note: precise mode; field lines plus live water; all four analysis views; all four groups of new parts.

### Speed and precision

- **Faster live motion.** `program.ts` compiles every output of a system into one function, so each cos/sin is computed once per evaluation. It solves M q̈ = −rest by Cholesky and allocates nothing per step. RK4 runs 2.7× faster on the exam cart, so the live run now takes 2880 steps per second.
- **Precise mode** (in the panel). The same term lists are evaluated in double-double arithmetic (`dd.ts`, about 32 digits) and integrated by Gragg–Bulirsch–Stoer in a Web Worker (`precise-worker.js`).
  - Each run is done twice, with unrelated step sequences. Since 2026-12-22 the second run has a tolerance a thousand times looser (10⁻²² against 10⁻²⁵): two equally strict runs can share an error, and then agree on wrong digits. The "places" column is how many decimal places the two runs agree on.
  - Measured:
    - The earlier 9-coordinate exam cart, 0.5 s: 26–28 places, energy balance 1×10⁻²⁴ J. The live run gets 11–14 places.
    - Chaotic double pendulum, 1 s: the two runs agree to 21 places.
  - Typed values are read as the decimals typed, not their float64 neighbours. The clock is kept in double-double too.
- **Rest states and modes, precisely.** Newton's method finds the rest state in double-double; the stiffness comes from exact symbolic derivatives, and the modes from Jacobi rotations. For the double pendulum, ω² matches (g/l)(2 ∓ √2) to 31 digits.
- **Exact magnet and charge forces.** Magnets (U_B) and charges (U_E) now have closed-form gradients, ∇U·∂d/∂q, where the magnets used a central difference before. Both use a 5 cm core.

### Drawing and layers

- **Desmos draws** the graph paper and anything that stands still. Everything that moves is painted on the overlay canvas: re-analysing moving rows held the exam cart to 7 frames a second.
- **An overlay canvas** on the same graph paper draws the things that would be too slow as Desmos rows:

  - E field lines; B lines around the magnets; ⊙/⊗ for a uniform B.
  - Current dots and the current in each circuit.
  - Free-body arrows.
  - The isolated "ghost" run.
  - Water: FLIP particles (`../flip-bench/flip.js`) in each tank's own turning, accelerating frame, with the bobs as moving obstacles.

  The water is one-way: the bobs still feel the lumped buoyancy, added-mass and drag terms, which keep the energy accounting exact.

  Toggles for each layer sit under the view checkboxes.

### New parts

- Pulley + rope (Atwood); a disk pulley (I = ½MR²) adds ¼Mẏ² to the kinetic energy, ẏ being the rope's speed.
- Gear pair: two disks that add ¼(m_a + m_b)r_b²ψ̇² to the kinetic energy (each I = ½mr²), an optional torsion spring, and pendulums on the driven gear.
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

## Third round: ropes and the TM sheet style (2026-12-21)

Rafael sent a German _Technische Mechanik_ exam sketch: m₁ in a channel carrying two guide pulleys, m₂ sprung to it, a disk m₄ on a spring from the ceiling, m₃ in a vertical guide, and two ropes tying them together. He asked for everything styled after it, accurate, and all of it moving. Similar sheets are in the KIT TM3/Dynamik exams and the Stuttgart _Analytische Mechanik_ exercises.

- **Rope** (a general part). It runs from a start, over any number of guide pulleys or disks, to an end. The end can be a body, a point on a block, or a point on a disk's rim, with the rope wound onto the disk.
  - **Length:** the true belt length, made of the tangent lines between circles plus the wrapped arcs. A belt over a unit pulley comes out at exactly 4 + π.
  - **Potential:** ½(EA/L₀)⟨L − L₀⟩₊² while taut, plus damping c·L̇.
  - **Rope forces:** from the envelope theorem (a pulley feels T(u_out − u_in)). They match the slope of the energy to 9 digits.
  - **Slack:** the rope can go slack. It is then drawn dashed.
  - **Precise mode:** works, with a double-double `atan2`. Two step sizes agree to 25–27 places on the sheet's preset.
- **Guide pulley:** massless, the textbook _Umlenkrolle_. It sits on a pivot or rides on a block.
- **Disk bobs:** a pendulum or spring bob with radius R > 0 becomes a disk that turns. It gets its own angle φ, and T gains ¼mR²φ̇².
- **Sheet style.** Fixed channels are drawn as hatched guides. A pin support has a wall, and the e₁/e₂ frame is drawn at that point. Blocks have sizes. Dimension lines show x₁ (it follows the block) and D. Numbering skips fixed things, so the bodies read m₁…m₄ as on the sheet.
- **Preset:** "Rope, pulleys and a disk on a spring (exam sheet)". Energy balances to 3×10⁻⁴ J over 6 s. The worst moments, about 6×10⁻³ J, come where a rope snaps between slack and taut, since that change is not smooth.
- **Rope tool:** drop "Rope" on its start, click each pulley or disk it runs over, then its end, and press Enter. The way it turns at each stop is worked out from the clicks, and it is tied unstretched as drawn.

## Settings are not parts (2026-12-22)

Rafael: something like "very cold" is a temperature, not a thing. So the superconductor has a temperature:
raise it past 92 K and the magnet drops, lower it and the magnet is caught where it is then. Nitrogen, oxygen,
helium and water each have one page in the materials library, and the page's temperature says whether you see
the gas, the liquid or the ice. A hollow lens is a lens whose radii have the other signs, a foil has a metal,
and one particle source fires any particle.

## Level switch

Rafael picked a level switch in the builder (2026-12-21). The bar along the top has one button a scale, Space · Human · Micro · Atoms · Nucleus, one place each. Human is this builder; ion beams are part of it, in a **vacuum chamber** you put on the same plane (`vacuum.js`). Any other button opens the scale-levels mock-up over it in build mode, zoomed there with the powers-of-ten animation. Each of those levels has 16–22 parts to place and interact (see `../scale-levels/README.md`). Zooming back to the human level, from the bar or inside that page, hides it again and leaves the builder as it was.

## The complete exam cart (2026-12-21)

Rafael asked for the full cart: every component present, working and moving, at 60 fps. The preset now has every coordinate of Part I of Rafael's solution: 18 mechanical ones and the charge, so 38 states.

- **Chassis:** bowl angle, suspension height, pitch, two rolling wheels.
- **Motor:** its housing on springs (two directions), the rotor, and the series RLC circuit.
- **Drive:** rotor, torsion spring, two gears on a sprung carrier, shaft spring, wheels.
- **Middle:** m_c between two springs, struck by the recoil impulse every 8 s.
- **Tank:** on springs below it and beside it, with live water and two magnets that swing, stretch and turn.

**Rebuilt from the shelf's own pieces (2026-12-23).** The cart used to have a drawing of its own that traced the
exam's picture. That is gone. It is now 14 ordinary parts placed in `cart.js`, and `rig.js` draws every sliding mass,
motor, gear pair, tank and sprung cart in the exam's style, whoever put it there. The walls are straight and the
gears reach the wheels by a shaft, a pair of bevel gears and the differential. A motor's rotor is as wide as its
own radius (0.714 m; its mass was changed so that its inertia is the same). `check-clear.mjs` runs the cart and measures the room between
every two solid things in it and to the bowl. New on the shelf: a **water tank**; sliding masses have a width and a height.

Where things are: `cart.js` places the parts, `rig.js` draws them, `tank-fluid.js` and `tank-worker.js` run the water in a Web Worker.

Measured on Rafael's computer, in a visible Chrome window of 1487 by 788:

- 59–60 fps (7 before) with every field drawn: 3 to 5 frames late out of about 415; an empty page has 0 or 1. Heavy work elsewhere on the computer still shows as uneven frames.
- Labels that lean with the cart are drawn once and kept as small pictures. Drawing letters at a new angle each frame took it down to about 40 fps.
- The energy balance closes to about 10⁻⁸ J.
- Precise mode over 0.1 s: two unrelated runs agree to 24–28 decimal places, and the energy balance is 1.4×10⁻²⁴ J. It took a minute.
- At 960 and 2880 steps a second, φ after 20 s agrees to 4×10⁻¹².

### Each part on its own level (`closer.js`)

From further off the cart shows only what its small parts do: the rotor turns, `m_c` is kicked. Click a
part or zoom in and it opens: the series circuit in its box, one nucleus of the foil on `m_c`, the motor's
and the magnets' labels. A button then goes down to the thing itself: polonium nuclei on the Nucleus
level, copper and iron atoms on the Atoms level, water molecules at the room's temperature. Each kick
is 10²⁰ decays, and one of the nuclei down there decays with it. What you built on a level stays.

### Every field in the motor and its circuit

Rafael noticed that the motor showed no field from its coils. `motor-field.js` now draws these in every motor, not only the cart's:

- **Stator field** (blue): exact 2D lines from the N face to the S face, bent by the coil's own field as it turns.
- **Coil field** (green): the loops of the two windings. They turn with the rotor, brighten with the current, and reverse when the supply reverses or the commutator swaps the loop, so the coil's N and S swap too.
- **Inductor** (green) and **capacitor** (red): B around L, E between the plates of C, each following i and Q.

How strong the coil's field is against the stator's is not chosen by eye. The model's 𝓛 gives the coil L·i of its own flux and K of the stator's, and the drawing uses that ratio.

The motor's torque is K·i, the average over a turn, as in Rafael's solution. The drawing is a cross-section with the housing taken as iron, so the motor's field stays inside it.

Every force in Part I of the solution was checked off against the model: springs, dampers, buoyancy, added mass, water drag, the magnets' energy, the motor's coupling and the recoil.

Choices to know about:

- The exam gives no numbers. Sizes follow its drawing; masses and springs were chosen so that everything visibly moves.
- The supply alternates. A battery in series with a capacitor pushes once and stops. Set the motor's frequency to 0 for the battery.
- The magnets' field shows only the loops that stay near them, drawn densely. They are exact lines of the total field.
- Dragging the cart is limited to ±0.7 rad, where the chassis would leave the rim.
- Pendulum angles are measured from the world's vertical.
- Part II is left out (wheels slipping or lifting, gear play, dry friction, heat, hysteresis): the exam does not give the inputs it needs.

## Contact, friction, leaks (2026-12-21)

- **Pulley.** While the rope is taut and nothing touches, one coordinate `s` and
  its exact equation run. When a block is about to land or meet the rim, or the
  rope would have to push, `pulley.js` hands the same positions and velocities to
  two free blocks, a disk and a rope that only pulls. A light block jams at the
  rim; a much heavier partner drags it over the top.
- **Collisions button**, on by default (`contact.ts`): ground, pulley rims, bobs,
  carts, sliding masses, channel ends, coil springs' closed length, and the tank's
  walls. A contact is a stiff one-sided spring with Hunt-Crossley damping, whose
  constant is solved so the bounce is the one asked for at any speed; the
  integrator takes 12 substeps while a hit is near. Two carts with e = 0.6 leave at
  0.4000 and 2.2000 m/s, as momentum says.
- **Resistances.** Viscous (as before), rolling `C_rr`, static and sliding dry
  friction, dry bearing torque, rope grip on a pulley, quadratic air drag plus
  Stokes' term, wind, and drag in water. Each checked against its textbook result.
  Dry friction at rest creeps by up to 2 mm/s near its limit instead of locking.
- **Water** leaves through a hole or over the rim, pools in the bowl and slows the
  wheels; the cart gets lighter, buoyancy falls and the jet pushes back.
- **Recoil** comes from real nuclear masses and a count of decays.
- **Switches** for labels, E, B, flow markers, water, current and forces.

Still idealised: pendulum rods and a bob on its own cart pass in front of each
other (they hang in different planes); blocks do not tip or spin; only balls
break (see Materials below); a bob feels the water as lumped buoyancy, added mass
and drag.

## Bars, tracks, spin and waves (2026-12-22)

- **Joints and bars** (`frames-core.js`, `frames.js`). Bars, beams, ropes, coil springs,
  actuators and cranks between joints; closed loops allowed. The step is an exact
  energy-momentum midpoint rule: a four-bar linkage keeps its energy to 2e-12 over 20 s.
  A bar breaks by buckling (Euler) or by its strength. _Its own tones_ gives the
  frequencies. Rigid frames start settled under their load.
- **Soft blocks and slopes.** Triangles of neo-Hookean rubber; contact with friction.
  They touch slopes, the ground and each other. Bars and joints lie on them too.
- **Tracks** (`extra.js`). Things that slide or roll on a slope, an arc, a cycloid or a
  loop, slip when the grip is not enough, and leave the track when it stops pushing.
- **Spinning bodies in 3D.** The block that flips, and a top under gravity.
- **Wave tanks.** Slits, a moving source, a mirror, a slower layer.
- **Strained solids.** Plane stress around holes, slots, notches and arches.
- **Links between levels** (`links.js`). A coil whose field bends the ions of the Beam
  level and a cup that turns the ions it catches into a current; a flow cell for Cells;
  a coil that holds the trapped gas of the Micro level; sunlight from the star of the Space level; the
  speed of sound from the gas of Molecules.

## 163 materials (2026-12-22)

- `stuff.ts` holds the long table, `matter.ts` the first list and the formulas. Balls,
  bobs, bars, beams, wires, cores, tubs and the ground all choose from it. Values are
  typed from handbook knowledge, not copied from one source.
- `node check-stuff.mjs` checks the table with laws that tie its columns together:
  density from the crystal's cell (within 2.5 %, alloys and magnets 6 %), Dulong and
  Petit, Wiedemann and Franz, gases by molar mass, γ and Eucken's relation, and the
  angles of folded molecules. Four entries differ for a known reason, listed there.
- **Atoms** (`atoms.ts`, `library.js`). Measured cells for the crystals; molecules and
  polymer chains folded from their bonds; a net without order for glass. Mixtures
  (concrete, bone, granite …) have no picture.
- **Magnetism.** Round magnets are exact dipoles that turn; iron is magnetised up to its
  saturation; every conductor feels eddy currents. Iron does not magnetise iron.
- **What fills the world.** Any gas or liquid: drag, viscosity, lift and the mass
  dragged along. A ball of gas is a balloon in 13 µm of rubber.

## Explosions (2026-12-22)

`burn.js` works out what a gas does when it burns or bursts, `blast.js` puts it on the
page. Nothing in it is a list of explosions: the numbers come from the molecules.

- **Burning.** Heat and entropy of each molecule from its rotation, vibration and
  electronic levels; the products are the mixture with the least Gibbs energy at that
  temperature and pressure; the Chapman and Jouguet condition gives the detonation.
  `node check-burn.mjs` compares with published values: detonation speeds within 0.5 %,
  pressures and shut-in temperatures within about 2 %.
- **The wave.** The Euler equations in a sphere, 240 cells. They keep the energy to
  6 digits. The push on a body is the pressure round it plus the drag of the wind.
- **What goes off.** Hydrogen, methane or propane mixed with air or oxygen; a shell
  (glass, steel, aluminium, acrylic) filled until its wall gives way.
- **What lights it.** A fuse, a burner, an arc, a lightning bolt, or another ball's fire.
- The clock slows while a wave crosses (World settings).

Limits: each blast is a sphere, so bodies cast no shadow and walls other than the ground
do not reflect; the echo is added to the wave, which is too weak close to a strong blast;
no blasts inside liquids; the flame is smooth, so real, wrinkled ones are faster; far weak
peaks come out 6–20 % low; the pieces' share of the energy assumes the gas pushes until
the shell is twice its size. With the air turned off for motion, the wave still crosses
ordinary air.

## Robots (2026-12-22)

A robot is whatever pieces are joined together. Bars, plates and wheels are cut from any material;
welds, hinges and motors join what lies under them; a battery, a computer and sensors are screwed on.
The ready made robots are lists of the same pieces: take one apart, or start from one bar. Files: `robot-lang.js` (language, compiler, processor), `robot-core.js`
(how they move), `robots.js` (parts, drawing, examples), `robot-edit.js` (the editor).

**The program.** One text, three views: blocks to drag together, the text (a small part of Python:
`if`, `while`, `for … in range`, functions, lists), and the machine code. The text is compiled to
real RISC-V instructions (RV32I, multiplication and 64-bit fractions) and an emulated chip with
256 KB of memory runs them, 16 million a second in the robot's own time. Sensors, motors and maths
functions are system calls. A change in any view starts the program again; undo takes it back.
Mistakes name their line in plain words, and the running line is lit in all three views.

| Piece                                                       | What it adds to the program                         |
| ----------------------------------------------------------- | --------------------------------------------------- |
| Wheel motor                                                 | `drive`, `motor`, `speed`, `travelled`              |
| Hinge motor                                                 | `joint`, `angle`; two in a row to the floor: `foot` |
| Slide motor; two that face each other make a gripper        | `slide`, `slid`, `grip`, `holding`, `weight`        |
| Lifting magnet                                              | `magnet`, `holding`, `weight`                       |
| Range finder, colour eye, tilt sensor, bumper, lamp         | `distance`, `look`, `colour`, `iron`, `tilt`, …     |
| Hinge (with a spring or not), weld, bolt, battery, computer | none: they hold it together or let it run           |

Ready made: rover, rover with an arm, balancing robot, robot arm, walking robot, and Theo Jansen's
walking machine: 34 bars, twelve closed loops, one motor. A program that asks for something the robot
has no part for says which part is missing.

**Building.** Drop a piece, click it, drag its ends to stretch and turn it. Joints jump to the ends of
bars and the middles of wheels. Dragging moves the whole robot; a piece chosen first moves alone.
Pieces lie on the near side, in the middle or on the far side, and sides pass each other.

Things to stand on and to move: floors, walls and ramps, boxes and balls of any solid from the
materials list (its density, friction, and whether a magnet lifts it), and colours on the floor.

**The small computer** is a circuit part: four pins that measure volts (10 bits), eight that give
0 to 5 V, any share of the time. With it come a motor driver, a knob and a range finder that sees
the robots.

**How they move.** Each robot is a tree of rigid parts in its own joint angles, so joints cannot
drift apart: `M(q) q̈ + c + G = τ + Σ JᵀF`, solved every 1/2000 s with the exact mass matrix.
Bars may form closed loops: the pushes that keep them shut are solved exactly with the rest,
`(G M⁻¹ Gᵀ) λ = −gap/h − G v`, and every later push goes through what is left of `M⁻¹`. Contacts push but
never pull, with friction up to μN (projected Gauss–Seidel). Wheel motors follow
`V = Knω + Ri`, joint motors have a greatest torque that falls with speed, and the battery's
voltage drops under load. Nothing is animated: an arm that is asked for too much sags.

**Checked** (`node check-robots.mjs`): instruction encodings against the RISC-V tables; 400 random
sums equal to the last bit; a falling rod's top speed, a sliding box, a rolling ball, a stack of ten
and the rover's top speed against their formulas; a four-bar loop keeps its energy to 0.2 % in 3 s and stays
shut to 0.01 mm; the scale in the hand weighs 2 kg as 2.02; momentum in free flight with an error that halves
with the step.

**Robots among machines (`robot-touch.js`).** Robots, boxes and balls push carts, blocks, bobs, bars, ropes
and soft blocks, and are pushed back. Each of those keeps its own equations: a push `J` changes its motion by
its own `M⁻¹Jᵀ`, with `M(q)` from a machine's equations, or the matrix of a bar's own implicit step. Eyes see
them too. Checked: momentum of a box and a cart, angular momentum of a ball and a bob, to four digits; a box on
a pinned steel bar bends it 9 mm, as beam theory with the pull in the bar gives. Not solid: the joints, springs
and gears of the machines, and a cart's wheels.

**Limits.** Motion is in the plane, so left and right wheels act together and the walker cannot fall
sideways. Contacts are first order in the step. The motor winding's delay is left out in the robots
(it is kept in circuits). The driver is seen as the average of its switching. The clock of the program stops with the simulation when a page is too busy to keep up.

## Surroundings made by what is in them (2026-12-22, `room.js`)

Temperature is not typed in. Every part gives the heat it sheds to the air where it stands: resistors,
windings and batteries their `i²R`, a lamp the part of its light that its glass keeps, bars and tubs
what the air takes from their surface, flames, robots, and machines what they lose by rubbing. The air
carries that heat, warm air rises, and each part feels the air at its own place: a lamp, a
thermoelectric generator, a bar, a gas cylinder, a tub, a robot's thermometer, a windmill. Thermometers
that touch nothing read the air. In a closed room the pressure rises too, and pushes on pistons.

The world around follows from its bodies. Choose a planet under **World**, or stand on one in the space
level: gravity is `GM/R²`, sunlight `L/4πd²` less what its air stops, the temperature outside is where
light taken in equals heat let out through a grey air, and the density of the air is `PM/RT`. For Earth,
Mars, Venus and Titan that gives 288, 211, 737 and 94 K. Typing over a number makes it a room again.

On the other levels: planets show the warmth their stars give them; a dish of cells is as warm as the
room, unless a heated bath holds it; molecules already measure theirs from their motion; an ultracold
gas cools because its hottest atoms leave, and so has fewer of them.

**Heat as light (`rays.js`).** Warm bodies shine on each other, `ε₁ε₂σ(T₁⁴ − T₂⁴)(A₁/4)(A₂/4)/πd²`, lamps and
flames shine on what is near, and a box in between casts a shadow. Sunlight warms the ground, whose heat goes
down in nine layers and up into the air. Checked: two tubs exchange what the formula says to 3·10⁻⁵, and the
skin of sunlit concrete follows the half-space `2q√(t/π)/√(kρc)`.

**Method.** Boussinesq flow in a slice of air (1 m deep unless changed) on a grid of about 64 by 45,
pressure by successive over-relaxation, heat by limited fluxes. **Checked:** heat given = heat held +
heat gone, to 10⁻¹³; the speed of a plume goes as the cube root of its power from 50 to 3200 W.

**Limits.** The flow is flat. Whirls smaller than a cell are Smagorinsky's `νₜ = (CₛΔ)²|S|`, with `Cₛ = 0.35`
chosen so that a plume's mean speed is about 2 `B^⅓`, as measured in turbulent plumes: it comes out 1.9 to 2.4.
A room starts at 20 °C. Only bars, tubs, thermometers, ice baths and the ground take in light, and drag uses one
air density for the whole board. The air is not heated by blasts, only by flames.

## Quick to use (`ease.js`)

- Double-click (or `/`) adds a part where you point. Right-click: what can be done.
- One undo and redo for machines and circuits together. Copy, cut, paste, arrows.
- Drag a number's name sideways to change it. Hover shows live values.
- _File_ keeps systems in the browser or in a file, with everything on the other levels that
  were opened or are used (`../scale-levels/sandbox/save.js`). `?` lists the keys.
- _Watch it being built_ (`assemble.js`), on every example: its parts go on one at a time from
  their place on the shelf, with their numbers in the panel; chips first, from the gates up.
  Each step is a real system that _Play_ runs. `record-assembly.cjs` films it.
- The exam cart is put together the same way: its 14 real parts, one by one.
- **Joining** (`joints.js`): while a part is held, the places it can go to light up, the one it
  will take turns green and shows the part there, and when it is let go a bolt turns in, a pin goes
  through or a hook closes. `Joints.find` is the one rule for what takes hold of what: it draws the
  preview and it places the part.

## Graphs (`scope.js`, 2026-12-22)

**Graphs** opens a strip under the page. Press **+ Probe** and then a part or a wire; or use **Measure** in
a part's panel, or right-click → Measure it. Up to 8 probes: place, velocity, angle and its rate, tension,
length, voltage, current, power, temperature, turning, and the energies of all machines together.

- **When it reads.** After every step of the physics, with that step's own time (960 to 2880 a second).
  Bars and robots take steps of their own just after; they are read there and laid between those times
  on straight lines. What is worked out once a picture (water, gas) says so, and so do the others, in the list and in the CSV.
  Where nothing was read there is a gap: nothing is made up before the first reading or across a missing one.
- **Views.** Over time, one lane for each unit; **hold still**, a sweep that starts where the first
  probe rises through its middle; **phase plot**, one probe over another. After Reset the run
  before stays behind, pale. Choose which probe goes up and which across. Point at a graph to read it. **CSV**
  gives every reading still kept. Drag the top edge, or use the arrow keys on it, for the height.
- **Numbers.** Over exactly the time that is shown, cut between readings where its edges fall. Mean and rms
  are integrals over time, not averages of samples. The frequency is counted from the first rise through
  the middle to the last, within unbroken stretches. With gaps it says for how much of the time shown
  there were readings. "Now" is the last reading in the picture; when that is an older one, its time is given.
- **Velocity** of a machine part is (∂r/∂q)·q̇, differentiated by formula.
- **The energies** are those of the machines in one set of equations: not circuits, water, gas, bars or robots.
- **Moving about.** The wheel goes in and out of time; on the numbers at the left, or with Shift, of the
  values. A drag moves along. **Now**, or a double click, goes back to the latest, at the width that was picked.
- **Kept:** the last 180,000 readings, and of all older ones the lowest and highest of each stretch, so that
  **whole run** shows everything since the start in the same memory. Where it changes from one to the other the
  graph has a dashed line. Saving a system saves its probes, not what they read.
- **+ Formula** (`formula.js`) draws a function of t, or of the probes by number: `1.2 - 4.905t^2`, `p1 - p2`.
  It reads the words itself and never runs them as a program. `node check-formula.mjs`.
- **Marks** at the foot of the graph are hits above 0.05 m/s. Point at one: what met what, how fast, and the
  share of the speed it kept.
- **Cursors** puts two times, A and B, on the graph. Drag them, or use the arrow keys. Every probe then says how much it changed between them and how fast on average, and says so if readings are missing between.
- **Step**, or the full stop key, moves everything on by 10 ms and stops.
- **Look**: after 3Blue1Brown's films, on black in dark mode and on white in light mode. A cursor stands on a reading, never between two.
- **Are the steps small enough?** (under Analysis) runs the machines from now with the page's step, half of it and a quarter, beside the page. It gives an error only where halving makes the difference about 16 times smaller, as it must for this method, and where nothing touched, slipped or went slack. Elsewhere it gives only the difference it saw.
- **+ Probe** on an empty place (`field-probe.js`) reads what is felt there: E⃗ and B⃗ with their arrows, the air, or the pressure in a tank.
- **Energy** shows bars of what each part holds: ½mv² and what is stored above the least so far. What belongs to no one part (magnets, ropes, contacts) has a row of its own.
- **Clear** turns into **Undo** for 15 s.
- **Checked.** `node check-graphs.mjs`: the numbers against closed forms. 1 kg on 4 N/m against x = cos 2t: 6×10⁻¹⁴ m off after 9 s, frequency right to 10 digits.
  A capacitor of 400 µF filling through 1000 Ω: 2 µV off. A robot's wheel: its velocity adds up to its
  way to 5 digits. 4000 steps of the exam cart with 8 probes end in the same bits as without.

## Light and dark, and what a number may be (2026-12-23)

- One button by the levels (`../scale-levels/look.js`). Everything is drawn once, in ink on white; in dark the page turns it. A colour that has to be seen as it is goes through `Look.own`, a picture through `Look.picture`.
- **Every property has a range** (`range.js`): its own, or that of its unit. A value outside is brought back and the page says so. Files are treated the same.
- **The step follows the machine** (`stiff.ts`): small enough that the fastest swing in it loses at most a ten-thousandth of its energy a minute. Where that is more work than a picture has time for, the sheet's clock slows down and says so; where it is out of reach it stops and says why.
- **Large builds** (`program.ts`): the distance of every pair of bodies is asked only now and then, and at each step only that of the pairs that could meet before the next time. Machines that do not hang together are solved apart. `node check-crowd.mjs` compares this with asking every pair: no place differs by more than 10⁻⁹ m in the first quarter of its run.
- The least bounce is 0.01: below that the damping of a hit has no end.

## Files

- A system file is checked before anything changes, and one that fails half way puts back what was there,
  levels too. Systems kept in the browser go the same way. `../scale-levels/sandbox/save-check.js` is the
  check for the levels; `node ../scale-levels/sandbox/check-saves.mjs`.
- Rotors, wheels and magnets have a mass and a radius; the inertia follows (½mr² for a disk, ⅓mR² for a
  windmill's blades). Files from when it was typed open with a disk of the same inertia. A robot's motor
  keeps the reflected inertia of its data sheet.
- **By keyboard:** Tab to the shelf, arrows, Enter to place. A rope is tied by clicks, or by arrows and
  Space, then Enter; Esc lets go.
- **Rods and springs are solid** (2026-12-25). A ball or a bob of another machine meets them along their
  whole length: a rod is as wide as it is drawn, a coil too, and a coil's wire has no grip. Not yet: two
  rods that cross, the corners of a cart, and parts that hang on one another. A pendulum still swings
  through a cart.
- **Pasting** puts things at the nearest place where they are clear of all others, or into a tub or a
  chamber if that is where the pointer is and they fit. Robots are moved along their floor.
- **Precise mode's “places”** are those on which two runs agree: strong evidence, not a proof. Typed values
  are exact decimals; the start is the live state's 16-digit numbers. `node check-precise.mjs` compares it
  with closed forms, a pendulum from 1 rad among them: 21 places right where it claims 19.

## Not yet

- Graphs of the levels, and of water and gas between two pictures.

- The precise mode's speed: an interpreted double-double evaluator, about 10 minutes of computing per simulated second on the complete exam cart.
- 3D machines here (only free spinning bodies are 3D). Their own mock-up is `../mechanics-3d`.
- Imported geometry.
- Tried in Chromium and Firefox, not in Safari.

## Circuits

Drag electrical parts onto the graph and drag from pin to pin. `circuit-core.js`
solves them (nodal analysis, TR-BDF2 in time, Newton for diodes and
transistors); `circuit.js` is the editor and the tie to the machines.

- **Wires.** Let go on a pin, on another wire (joins them) or on empty space (a
  dot to go on from). Shift takes a whole group D0, D1, D2… at once. _Named
  wires_ with the same name are one wire.
- **Chips** (`chips.js`). _+ New chip_ opens an empty sheet with pins A and B in and Q out;
  _+ In_ and _+ Out_ add more. Click an in-pin to switch it on; the panel shows the truth
  table, and says when it is a known gate's, so the chip can be drawn as one. Zoom out, or
  _Done_, and the sheet closes into a chip with those pins, ready for the next one. Zoom in on
  any chip, or double-click it, and its sheet opens, running. Changing one changes every copy.
  Chips stay in the browser. Shift-drag a box round parts and _Make a chip_ does it the other
  way round: what nothing in the group drives becomes an input.
- **Make a part…** (`maker.js`, `maker-ui.js`). Say what a new part does and its circuit is
  found, drawn and placed. For on and off: words (_8-bit adder_, _counter to 9_), formulas
  (`{carry, S} = A + B`, `N <= N + 1` for what changes with the clock), or a table with x for
  either. Tables are made as small as they can be (Quine–McCluskey, exact while that is
  quick), equal gates are shared, and mistakes are named by line. For how a part conducts: a
  formula `i = …` in v and t, or measured points; Newton's method uses its measured slope.
  _Change what it does…_ edits the words again; editing the gates by hand drops the words.
- **From its table.** A chip without memory can be worked out from its truth table, so that
  thousands run. The copy that is open always runs its real parts. Off unless ticked: a table
  knows on and off, not how much current an output can give.
- **Keys.** R turns, Ctrl+D copies, Delete deletes, Ctrl+Z undoes.
- **Machines.** A motor turns its own flywheel or anything in the mechanics that
  turns or rolls. It adds K·i, its rotor's inertia and its friction to that
  coordinate, and gets back its speed: pushed from outside it is a generator.
- **Power.** Batteries, AC, generators, a water wheel (under a tap or a leaking
  tank), solar cells (the _sun_ box, and lamps nearby as 1/r²), and plutonium
  heat through a thermocouple with its Peltier cooling.
- **Sparks.** A coil's current cannot stop at once: an opened switch reaches
  3 kV across its 1 mm gap, the air breaks down, and the arc burns off the
  coil's energy.

Logic runs on events: a gate is looked at only when an input changed, so a
processor costs what changes in it.

Idealised: gates run from a hidden 5 V supply (outputs behind 100 Ω); wires have
no resistance; the dots in a wire move with the logarithm of its current; a
water wheel meets each drop once, without a splash; motor and mechanics swap
torque and speed once a step (2880 a second). The precise mode leaves circuits
out.

### CPU, computer and GPU

Five presets in `circuit-chips.js`. _Watch it being built_ draws every chip from
the first gate up, then puts them together.

- **A gate made of transistors.** Two MOSFETs and a resistor, powered by a water
  wheel and a battery: NAND, beside the ready-made one. The solver limits a
  MOSFET's steps as SPICE does; without that, a pair with a free middle never settled.
- **A computer from one gate (NAND).** The CPU below with every gate, latch and flip-flop
  made of NANDs, 982 of them, and the NAND of two MOSFETs: 3661 parts. It shows the same
  numbers as the ready-made gates. Zoom in: register, memory cell, flip-flop, latch, NAND,
  transistors. Its memories and the drivers that share the bus are ready made.
- **CPU made of gates.** 8 bits, one bus, after the SAP-1 of Malvino and Ben
  Eater: 1160 parts. Fetch takes two steps; the control chip looks up the rest
  by instruction, step and flags. Instructions: NOP, LDA, ADD, SUB, STA, LDI,
  JMP, JC, JZ, JI (jump if the input is on), OTM (to the machine port), OUT,
  HLT. The low four bits are the address.
- **Computer that runs a hoist.** That CPU as one chip, with memory, a dot
  screen, two sensors, and a transistor, relay and motor that lift a load. A
  water wheel charges the motor's batteries.
- **GPU made of gates.** After tiny-gpu: 6939 parts. A dispatcher hands out the
  8 × 8 dots four at a time, one scheduler steps through a 12-instruction
  kernel, four lanes run it in lockstep, and the memory controller writes one
  dot a tick.

- **A computer that plays solitaire** (`pc16.js`, `pc16-core.js`). 16 bits, after the Hack
  machine of _nand2tetris_: a processor made of gates that does one instruction a tick, 8192
  words of program, 8192 of memory, a keypad, and a colour screen of 192 × 144 dots that can
  be touched. The screen is built from a dot up: three flip-flops and three LEDs; 64 dots a
  tile; 24 × 18 tiles; and a control that writes a letter's eight lines. The game (Klondike,
  one card at a time) is written in the robots' language and compiled to 3358 instructions.
  Click the ROM to read it, change it, or load another program. No recursion, whole numbers
  only.

**Fast chips.** A closed chip made only of gates and flip-flops is turned into code made from
those same gates (as Verilator does), and turned back, with its bits, when it is opened. It
gives the same signals tick for tick. The closed glass is one memory until it is opened: 82 944
flip-flops are otherwise too many. About 70 000 ticks a second in the page.

Checked: `check-maker.mjs` (every made circuit against its formula), `check-pc16.mjs` (the
compiler, and whole games played by the rules), 1333 random instructions against a plain emulator, 17 GPU pictures
against the formula, dot for dot.

The program memory and the control store are ready-made memories, as on Eater's
boards; everything else is gates and flip-flops. Loading a preset sets its own
chips back to how they came.

### Devices between levels

`circuit-levels.js`. Nothing is linked by hand: each device is a real
instrument, and what is on the lower level decides what it does.

- **Geiger counter.** Its sample is made of the nuclei on the Nucleus level.
  Pulses come at random at the rate λN times the share of directions that meet
  the window, less α that stop in the air and 100 µs of blindness after each.
- **Gas tube.** Electrons cross it with the energy eV and hit the atoms on the
  Atoms level. Every line's strength comes from that level's cross-sections and
  branching ratios. That level's electron gun follows the tube.
- **Photodiode.** One electron for each photon caught.
- **Nuclear heat generator, fuel “what is on the Nucleus level”.** Decay heat,
  plus a chain reaction: k from the thermal cross-sections of those nuclei, less
  leakage from a core of that size, less the **control rod** beside it, with
  delayed neutrons and a reactivity that falls as it heats. Too much and it
  melts.

Checked: 885 counts in 40 s against 865 ± 29; no light below 10.2 V in hydrogen;
no light at 30 V from helium ions, which need 40.8 V; the hot side's heat
balances to 0.2 %; boron-10 stops the reactor.

Left out: a second collision of the same electron, wavelengths silicon handles
unevenly, the γ rays a counter would also see now and then, and slowing neutrons
down (the core counts them as slow already).

### Water and wind

**Pipes** (`pipes.js`). Hoses are drawn like wires. Each joint has one total pressure
(pressure, speed and height together), and all joints are solved at once by Newton's method,
with the inertia of the water in the pipes. Friction is Darcy and Weisbach's, with the factor
of Colebrook and White. Tanks, water main, intake, pipe, valve, one-way valve, gear pump,
venturi tube, glass tubes, gauge, flow meter, nozzle and water lift. The pump sits in a
circuit and in the water at once; a jet turns the old water turbine, fills tubs and wets
circuits.

| Checked against                          | Known       | Here        |
| ---------------------------------------- | ----------- | ----------- |
| Friction factor at Re 10⁵, smooth        | 0.01799     | 0.01799     |
| Jet as wide as its hose, with its losses | 5.64363 m/s | 5.64175 m/s |
| Water swinging between two tanks         | 7.545 s     | 7.546 s     |
| Pump: shaft power against water power    | 7.9361 W    | 7.9361 W    |

**Flow tunnel** (`tunnel-worker.js`, `wind.js`). The Navier–Stokes equations in two
dimensions, off the page's thread: lattice Boltzmann, 36 000 cells, Reynolds numbers from 1 to
1000, six bodies. Drag, lift and the wake's beat are measured, not looked up. Against the
published cylinder in a channel (Schäfer and Turek, Re 100): beat 0.302 (0.295 to 0.305), top
drag 3.28 (3.22 to 3.24). Re 20: drag 5.76
(5.58).

**Wind turbine**. Its torque comes from the blades, ring by ring (blade element momentum
theory). It takes 45.5 % of the wind at best; 59.3 % is the limit for any wheel.

**What falls into it** (`meet.js`). A tub, a tank and a tunnel are part of the same world as
the rest. Balls, bobs, the blocks of a pulley, bars, robots, crates and broken pieces are held by their walls,
float, sink and are carried by the flow. The liquid rises by what is put into it and runs over
the rim. What the rubbing takes warms the tub, a tap's cold water cools it, and gas cylinders,
bars and resistors in it lose their heat to the liquid and not to the air. A jet pushes what it
hits. The air that leaves a tunnel blows on through the room. The arrows on a chosen ball show
what the water and the wall do.

$$m\,\frac{dv}{dt} = \ldots + (\rho - \rho_{\text{air}})Vg - \tfrac{1}{2}\rho C_d A|u|u - 6\pi\eta r u - \tfrac{1}{2}\rho V\,\frac{du}{dt}$$

| Checked against                         | Known     | Here      |
| --------------------------------------- | --------- | --------- |
| Pine ball, share of it under water      | 0.5009    | 0.5019    |
| Rise of the water in the tank           | 5.245 mm  | 5.256 mm  |
| Speed at which a glass ball sinks       | 1.294 m/s | 1.297 m/s |
| Tap into a hot tub, temperature reached | 342.04 K  | 342.01 K  |

Left out: the tunnel does not feel what is dropped into it; carts and
sliding masses do not meet tubs; motors on a robot count as having no volume; a bar floats but does not raise the level; water in pipes and tanks
has no temperature; tubs stand fixed. How fast waves calm a floating ball is an estimate.

Water is incompressible here: no water hammer. Where the pressure falls so low that it would boil, the page says so.

## Lightning and shocks

`circuit-lightning.js`. A charged dome or a storm cloud lets go when the air
breaks down, and the bolt grows by the dielectric breakdown model: Laplace's
equation is solved again as the channel grows, and each step goes at random,
weighted by the square of the field. What it hits is never chosen.

- **Dome.** C = 4πε₀R. The field at its surface sets when it goes; a gap needs
  0.5 MV/m on average to be crossed, or it only glows and leaks.
- **Cloud.** The charge is yours to set; peak current 10.6 Q^0.7 kA.
- **Lightning rod.** Puts the charge into the circuit on its pin.

Checked: a rod took 60 of 60 bolts; without it 19 of 60 hit the cart and the
rest the ground. A 5 C bolt put 5.000 C through the rod's resistor. Each spark
from the 30 cm dome carries 24.6 µC and 9.04 J.

On the other levels: electrodes on the Micro level can give a 100 µs shock that
opens membranes past 1.5 a E = 1 V. Atoms already lose electrons to strong
fields and to fast electrons, which is how a spark starts. A beam runs in a
vacuum, and a bond or a nucleus has no air to break down, so they have none.

Left out: a bolt sees carts, bobs, blocks and rods, all as if earthed, but not
bare wires; it does not heat or push what it hits; and its current is spread
over half a millisecond.

### Magnetic levitation

`levitate-core.js` is the physics, `levitate.js` the benches (shelf group
"Levitation"). Each bench is a few centimetres wide, drawn larger, with its scale.
Pull the magnet and let go; the hand is a spring, so what holds the magnet pulls
back. Click a bench for its values and equations.

| Bench          | What holds the magnet                                                 | Checked against                                                                |
| -------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Superconductor | the mirror image of the dipole; with pinning also a frozen image      | 3μ₀m²(1 + cos²θ)/64πz⁴ to 9 digits; stiffness 3μ₀m²/16πz₀⁵, half that sideways |
| Graphite       | −χ/(2 + χ) of a mirror image, from two sheets, under a lifting magnet | with χ = 0 it sticks to a sheet                                                |
| Moving copper  | images that sink at w = 2/μ₀σd (Maxwell)                              | Reitz's lift and drag within 0.3 %, 3 to 60 m/s                                |
| Servo          | a coil with resistance and inductance, steered by the height          | falls when switched off                                                        |
| Spinning top   | a disk with a hole, and the spin                                      | floats between about 18 and 40 turns/s, not at 15 or 60                        |

One integrator runs them all: a dipole on a symmetric top in three dimensions.
Energy drifts by about 10⁻⁹ in a second where nothing takes it.

Limits: the floating magnet is a point dipole, which is rough when it is closer
to a surface than its own size. Pinning is perfect (no flux creep, no critical
current). The copper counts as thin.

The servo has two pins. With nothing joined it runs on its own supply; with wires it
can give its coil no more volts than they bring, and it draws the watts the coil
takes (3.2 W to hold still). At 24 V it catches the magnet from 18 mm, at 12 V from
22 mm, at 7 V only from 29 mm, one below where it holds.

### Parts of one kind and those of another (`mutual.js`, `check-mutual.cjs`)

Coils, magnets on machines, levitation benches, domes and beam chambers act on one
another by their fields. Distances are true ones: a bench or a chamber is drawn
larger, but a centimetre in it counts as a centimetre from its middle on.

- A magnet by a coil: λ = m·b, with b the coil's field for an ampere. The push is
  i ∂λ/∂q and the voltage dλ/dt, so what the swing loses the wire's heat gains
  (0.01 % over 3 s). Iron is drawn to a coil whichever way its current goes.
- A bench's magnet feels all that is outside and pulls back on the machines'
  magnets. A field past 100(1 − T/T_c)^1.5 T ends the superconductor.
- A vacuum chamber is a place with a pressure, which a pump keeps and which can be
  let up to that of the room. Its gas slows a beam (Bethe), turns it (screened
  Rutherford) and stops slow particles. Steel walls keep electric fields and light
  out, glass lets them in, both let magnetic fields through. What the beam brings
  warms the wall, the wall the room, and a hot enough wall melts and lets air in.

**Beams are parts** (2026-12-25, `check-vacuum.cjs`). A source, a magnet, a pair of
plates or a screen is a part of the plane like a battery: chosen, moved, copied
and deleted by itself, wherever it stands. The chamber is only a closed box with a
pump, and a vacuum only a place where the pressure is low:

- V dP/dt = −S (P − P_pump) while the pump runs, C (P_room − P) once it is open.
  60 L/s empty 23.5 L from 101 kPa to 7.5 kPa in a second.
- On the open plane the air is the room's, and a beam ends in it at once. Stand on
  the Moon, and it flies with no chamber at all.
- Its walls are solid for balls, bobs, bars and robots, from within and without.
  In it nothing is lifted or slowed by air: a balloon that rises beside it falls in it.
- A ball or a bob in the way of a beam stops it and is pushed by it.
- What stands in a chamber goes with it when it is moved, copied or deleted. Files
  from before open as parts.

Limits: a beam has its own slow clock, one for each chamber and one for the open
plane. It does not go from one of these into another. Bars, robots and parts of a
circuit do not stop it, only balls, bobs and hanging blocks do. Wires go through
the walls. Fields that lie in the page push a beam out of the page, which is only
given as a reading. The beam does not push back on what bends it (about 10⁻¹⁰ N for
a microampere). A chamber is 40 cm wide and drawn 16 times as large, so a ball in
it is as large as it is drawn.

## Materials, breaking and short circuits (2026-12-22)

`matter.ts` holds a table of measured properties (metals, alloys, brittle solids,
liquids) and the formulas that use them; `matter.js` is the page side. The table
is measured, not predicted: strength, toughness and conductivity of a real sample
depend on its flaws, so no first-principles value would be honest here.

- **Balls** of any material fall, roll and hit. The bounce follows from Thornton's
  formula and the yield speed (steel 0.138 m/s; Johnson gives 0.14).
- **Breaking.** Hertz gives the force of the hit, 2.8 F/(πd²) the pull inside, and
  Weibull's law the strength for that size. Above it, Grady's formula sets the size
  of the pieces and K²(1 − ν²)/E the energy of the cracks. A 20 cm glass ball
  breaks on concrete above 12.9 m/s, ice above 1.6 m/s; metals and rubber do not.
- **Books.** Over the whole breaking preset 0.5 J of 69,207 J go missing, and two
  glass balls that shatter in free space keep their momentum to 14 digits. Pieces
  push back on carts, bobs and other balls, can break again, and mend on Reset.
- **Liquids.** A tub, filled by hand or by a tap, joins every bare pin below its
  surface. The conductances come from Laplace's equation on a grid, and each metal
  pin needs about 1.5 V before water splits (Tafel's law). Sea water blows a 0.35 A
  fuse where tap water leaks 6 mA. Liquids poured together mix.
- **Bars** carry current and heat along 20 slices, glow, melt, and make a voltage
  where two metals meet: a type E pair gives 6.04 mV from 0 to 100 °C (measured
  6.32). **Coils** take a core; its demagnetising factor limits the gain.

- **The exam cart** takes part too: balls and pieces land on its chassis and in its
  bowl, push it along and turn it, and stay in the bowl. Three rubber balls dropped in
  leave 0.17 J of 45,000 J unaccounted for.
- **Rock** yields at a third of its indentation hardness (granite 2 GPa, concrete
  200 MPa), so a hard ball bounces off it instead of sinking in.
- **Precise mode** cannot step across a hit, where the force has a corner. It says when
  the hit comes and is exact up to there.

Limits: at most about 160 pieces are drawn, each standing for several real ones;
dents are booked as heat but not drawn; the ground does not chip; circuits are drawn
large, 25 cm a grid step, and the water between pins counts at that size; a wetted logic gate that is
shorted from output to input flips at every step, as a ring oscillator would, only
far slower than a real one.

## Equations of every circuit part (2026-12-22)

`laws.js` holds the law each circuit part obeys, as LaTeX. A selected part shows
its own; a page with a circuit and no machine shows Kirchhoff's two laws and one
entry for each kind of part on it. They are the laws `circuit-core.js` solves, so
a change there needs the same change here. Formulas inside notes and labels are
written `$…$` and set by `mathIn()`.

## The gas cylinder

`gas.js`: a piston on a real gas (second virial coefficient from the Lennard-Jones force),
a heater, and a switch the piston works. Filled from the Atoms level, it shares one
temperature with it, both ways.

## Light

`optics.js` traces rays, `optics-parts.js` has the 29 parts, their looks and ten examples.

- Real shapes: a lens is two arcs of glass, a prism a triangle. So spherical and colour
  errors are there without anyone adding them.
- Real glass: eight materials with their makers' Sellmeier coefficients.
- Every surface splits a ray by Fresnel's formulas, for both directions of the electric
  field, total reflection and its delay included.
- A ray carries a complex amplitude and its path length. Waves of one laser that run on
  the same line are added as waves, with the laser's coherence length. Interferometers,
  half-mirrors and circular light need no special case.
- White light is 36 colours in Planck's shares. Colours are the eye's (Wyman, Sloan and
  Shirley 2013), taking the lamp itself for white.
- Each source keeps its own picture. It is traced again only when something that stands
  still has changed, or when a moving thing is in one of its beams or comes into one. In a
  crowded scene light gets about 4 ms a frame, the oldest picture first, so a beam may be a
  few frames late.

It works with the rest: photodiodes, solar cells and light-dependent resistors feel beams;
bobs, carts and balls stop them; water in a tub bends them; laser diodes, crystals and
moving mirrors take their voltage from the circuit; and the lamp collimator sends out
exactly the lines of the atoms on the Atoms level.

Checked: energy at a surface to 1e-15, Malus to 6 digits, Michelson against cos² to 6
digits, an isolator that passes one way and stops the other, slit and grating angles, the
rainbow's 42.295° for red, the focus of a thick lens, eight refractive indices.

Left out: the pattern of slits is the far one; beams have no width of their own; glass
does not absorb gradually.

## Many things at once (2026-12-22)

The buttons sit in a bar over the graph, the numbers in a box that folds, and one drawing
error no longer stops the page. Measured with drawing in software, so slower than a real
screen: five examples on one page run at 55 frames a second. Ten run at 27, up from 7. What
made the difference: light as above, only the circuits that hold a lamp or a hot bar are
factored again, and a levitating magnet feels its images by the exact dipole force instead
of six fields.

## Known answers

`node check-answers.mjs` and `node check-page.cjs http://localhost:8766/` build textbook problems and compare them with
the formula. `node check-files.cjs http://localhost:8766/` saves and opens every example, and damages a file in nine ways.
Other words for parts, for the search only, are in `also.js`.

## Big sheets

- The search (Ctrl+K) also finds what is on the sheet: “resistor 3”, “100 Ω”, “rod 12”. Press one and the view glides there.
- **Equations**: a sum breaks between its terms, and one with more than 16 shows the first 12 with a button for the rest. A mass matrix of 7 or more coordinates is shown block by block, one for each group that shares a motion.

## Your equations, to copy

- Point at any equation and press **Copy**: it goes to the clipboard as LaTeX. Marking equations with the mouse and Ctrl+C does the same.
- **Copy as LaTeX** takes all equations of motion that are shown, their equals signs in line.
- **Copy for Desmos** takes rows that run: the values, the accelerations solved for, a drawing, and a step in time. Paste them into an empty line of a Desmos graph and press the arrow on the last row. The step also uses the acceleration before, so its error falls with the square of the step. Charges, pairs of magnets, air, wind, open switches and dry friction are in them. Collisions are not, and the panel says so. Slack ropes, loosened winches, loose magnets, two frictions in one machine and motors driven by a circuit cannot be written this way: the button then gives the reason.
- A **circuit** has its own: the current balance at each joint and the law of each part, with its names and values. Point at a line and the parts it is about light up. `check-circuit-equations.cjs` puts the running engine's numbers into them.
- Choose one part or several and press **E**: only their equations are shown, as they are in the system or on their own, as if nothing else were on the sheet.

## Choosing many things

- Hold Shift and drag a box, or press **S** (the Select button) and drag. Shift+click adds or takes away one. Ctrl+A takes all, Escape lets go.
- Drag any chosen thing and all of them move, machines and circuit parts together. Delete, Ctrl+C, X, V and D work on all of them.
- The Part tab shows each property they share, with one box that sets it for all.

`check-select.cjs` does all of this with a real mouse and keyboard, and has Desmos work out the pasted rows.

## Many hands (2026-12-24)

Every part was placed, run and compared with paper, area by area. New since then:

**Machines** (`contact.ts`, `engine.ts`, `program.ts` in `src/mechanics`; `check-machines.mjs`, `check-random.mjs`, `check-machines-page.cjs`)

- Dry friction holds exactly until what is asked of it passes μₛN, and the step is cut at the instant something stops or lets go. Its load N is Lagrange's equation for lifting the part straight off its surface, so it follows what swings on top. Example: **A block that rides on a shaking cart**.
- Every force on a chosen part is an arrow with its name, and together they make m·a (to 10⁻¹⁵ on 11 examples; bodies in water are left out).
- The accelerations are solved without loops, passing over what is always nothing: the exam cart's step takes 35 µs, not 55, and one with dry friction 17 µs, not 103.
- A ball with a bounce of 0 lies still, and its energy adds up (`dampOf`).
- The rows for Desmos write the same friction, its load and its effect on that load. In a real Desmos calculator they agree with the engine to between 6×10⁻⁶ and 3×10⁻⁵ m.

**Interface** (`arrange.js`, `typing.js`; `check-interface.cjs`)

- A number box takes units, commas, fractions, π and powers: `20 cm`, `5,2`, `π/6`. What it cannot read it refuses in words.
- Line up, even gaps, turn and mirror as one, and lock. Keys R, M and L. Robots and linkages keep their shape when moved.
- Undo brings back the sheet that an example or a file replaced. The empty sheet offers where to begin. The side panel can be made wider.

**Levels** (`check-levels.cjs`)

- Undo and redo on every level, values typed in the unit that is shown, and a speed and direction for every body in space.
- Energy is kept where it was not: close protons, three products of one reaction, decay beside another nucleus. The quantum wave no longer comes back round the edge of its box.
- 80 things put at random into space took 10 to 15 s, and now take 0.3 s. While a level lies over the builder, nothing under it is painted; the machines there go on, to the same last bit.

**Circuits** (`circuit-modes.js`, `circuit-notes.js`; `check-circuits.mjs`, `check-circuits.cjs`, `check-sparse.mjs`)

- **Coils act on what is near** (`circuit-fields.js`). Two coils share flux by where they stand (mutual inductance), a magnet of a machine that moves makes a voltage in a coil and is pushed back by its current, iron is drawn in, a charged dome pushes on charges. The same change of flux with place gives both the voltage and the force, so what one side loses the other gains. Not yet: the field of plain wires, and coils on robots, on levitation or on the vacuum chamber's beam.
- Heat goes into what a part stands in: under the liquid of a tub it warms the liquid. Light from lamps, LEDs, flames, gas tubes and the sun stops at walls and roofs before it reaches a light sensor or a solar cell.
- The solver passes over what is nothing, and works out again only what changed. A ladder of 400 joints takes 200 times less arithmetic, a grid of 400 takes 26 times less. Small circuits gain 1.5 to 4 times. Against exact fractions, on resistances from 10⁻⁹ to 10⁹ Ω, it is right to 10⁻¹², where the old way was off by 8×10⁻⁴.

- **How it answers in time**, in the Equations tab: each time constant and swing, what an alternating source feels (impedance, phase, rms current, mean power) and its current at every other frequency. All of it comes from the solver's own matrix.
- The Live box says where the circuit's energy went, and in plain words what is wrong: a short circuit, two sources or two outputs that fight, an LED or lamp with too much current. A real one would burn out; here it is only said.
- A two-pin part dropped on a wire goes into it. A chosen part says what it is doing.
- A motor's own flywheel is solved together with its current, so a very light one no longer runs away.

**Structures, water and gas** (`check-fluids.cjs`)

- Forces at the supports of a chosen frame, with the turning force of a clamp. Bars, joints and trusses lie on soft blocks, whatever they weigh: the push is solved with the step, and touching never adds energy. Very heavy ones run in slow motion, and the page says so.
- Tanks, tubs, the standpipe and the gas cylinder always stand upright.
- The tunnel says how much of its height the body fills. A beat is only given when there is one.

**Matter** (`check-matter.mjs`)

- Metals grow when warm. New part: **Bimetal switch** (thermostat, breaker, flasher).
- Flames need oxygen. Open tubs dry and cool, and boil where their vapour presses as hard as the air: 100 °C here, 71.5 °C at a third of the pressure.
- Shells burst by the difference between inside and outside. A black hole can show how light goes past it.

**Light and beams** (`check-light.mjs`)

- A chosen lens or curved mirror shows its foci, F. **Put it on the beam** moves a part onto the nearest beam, square to it.
- The beam's clock now tells the time that really passed: when there is too much to do, it says that it is slowed. Chamber walls stop what hits them. Charges that repel keep their energy (3×10⁻⁴).

**Robots** (`check-robots-more.mjs`, `check-robots-page.cjs`)

- Sums follow Python: `7 // 2`, `-7 % 3`, and dividing by 0 stops on that line with a message. `time()` counts from the start of the program, and `bumped()` is the plate itself.
- **Step** runs one line and only as much of the world as it takes. **Words** lists all that this robot knows. Each sensor block shows its value.
- Robots put into each other part gently; they used to fly off at up to 114 m/s. What the cells give is found again as motion, height and heat: to 1 % for a rover, 1.7 % for the walker.
- Blocks can be copied, given another “or if” and removed. A chosen robot shows its centre of mass, its weight and what the ground gives back.

**Graphs and analysis** (`measure.js`, `chaos.js`; `check-measure.mjs`, `check-chaos.mjs`, `check-graphs-page.cjs`)

- **Fit** puts a line, parabola, exponential, sine or dying sine through what is shown, each number with its standard error. **Spectrum** shows its frequencies. **Copy** gives a table for Desmos or a spreadsheet: up to 500 rows, of which Desmos keeps 6 columns.
- Cursors give the mean slope and the area between them.
- **How far ahead can it be known?** runs two starts a ten-millionth apart and says how fast they part (the largest Lyapunov exponent, with its error), with a Poincaré section.

**Beside the builder**, each a mock-up of its own, nothing of them in the builder yet:

- `../equations-world/`: a typed equation, or a row from Desmos, becomes ground, wall, force, motion or a rate of change (`check-world.mjs`).
- `../mechanics-3d/`: spinning bodies in space, from equations we derive ourselves and can copy (`check-derive.mjs`, `check-space.mjs`).
- `../realistic-mode/`: materials that look like themselves, drawn by formula.

**Known limits**: balls do not roll or spin in the machine engine. Block against block, and robots against blocks, still touch with a fixed stiffness. Motors joined to machines follow one step late. Precise mode is slow (about 30 s) when μₛ and μₖ differ.

## Sound (2026-12-25)

**Sound off** at the lower right turns it on; **Captions** says in words what is heard. GPT made a first version;
this is the third, in which every part, every material and every level has a sound of its own.
`../acoustics-core.js` has the formulas, `../acoustics-voices.js` makes the waves in a sound thread,
`../acoustics-takes.js` has the few recordings, `../acoustics.js` plays, and `sounds.js` reads this page.

- **A blow** rings at the tones of the body itself: Rayleigh and Ritz with powers of x, y, z, one method for a ball,
  a block and a rod, solid or hollow. Size, shape, density, stiffness, Poisson's ratio, how lossy the material is,
  its temperature, where it is hit and whether something holds it all count, and so does what hits it. How long the
  two touch (Hertz) decides which tones are woken. A small ball of steel or glass only clicks: its tones lie above
  what an ear hears.
- **What is put down by hand**, or given another material, is struck once so that it can be heard: all 163 materials
  and all parts of circuits, water, light and robots, also what is silent in use (a lens, a resistor).
- **What goes on**: rubbing by its watts, wheels, hinges, springs, bars that creak, gears by the teeth that are drawn,
  motors by poles and slots, coils at twice the mains, pumps, water by its speed and its bubbles (Minnaert), wind by
  its eddies, flames, arcs, and thunder from the lightning's own path, each metre of it by its distance.
- **Recordings** only where no formula of ours is good: glass, stones and wood that break, a splash, switches, a
  relay, distant thunder. All are public domain (CC0); the file names each and where it is from.
- **The way to the ear**, which is before the middle of the page: fainter as 1/r, late by r/c, Doppler, less in thin
  air, nothing on the Moon, held back by the wall of a closed chamber.
- **The other levels are a translation**, and their captions say so: no ear could hear an atom, and space is empty.
  The heavier a thing the lower its tone, and the harder it is pushed the louder.

In slow motion machines sound as slow as they look; a struck part keeps its pitch. It only listens: the same machines
give the same digits with it on and off. `node ../check-acoustics.mjs` checks the formulas (against Lamb, Leissa, Euler,
Hertz, Minnaert) and the pitch of the waves; `node ../check-sounds.cjs http://localhost:8766/` the pages, every part and
material. `../record-sound.cjs` films picture and sound together.

It costs 0.2 to 0.8 ms a picture. The tones of each new shape take 20 to 30 ms once, so a sheet full of new shapes can
stop for a quarter of a second when it is first heard.

Not measured, only plausible: how lossy most materials are, how loud one kind of sound is beside another (real ones
differ a million times, so loudness goes as a root), the shape of a part that has none on the sheet (a resistor is a
small block), the poles of the builder's motors, the gearing of robots' motors. Not yet: echoes from the scene, sound
through the ground, the true outline of a part drawn in the workshop. Nobody has judged it by ear yet: it was checked by its spectrum.

## Solid, liquid, gas and plasma, in the open

`phases-core.js` holds 29 substances: heat contents, melting and boiling heats, vapour curves (Clausius and
Clapeyron through measured points) and ions (Saha). `phases.js` moves loose lumps of them on the sheet; `phases-draw.js`
draws liquid, crystals, frost, steam, fog and glow. Which state a lump is in is never set: it follows from its heat
and from the pressure round it, so ice in an emptied box boils, and dry ice never melts.

`pumps.js` adds the parts to move heat and air with: compressor, coil, narrow valve, air pump, hose end, hob and
plasma torch. A heat pump is three kinds of them joined in a ring; which coil is cold follows from its place in it. A box
of walls is emptied by a hose end that hangs in it.

Simplified, and said on the page: a lump lies 1 mm deep into the page, so its changes take seconds instead of
minutes; heat passes faster than in life; a heat pump reaches 45 % of Carnot. `node check-phases.mjs` checks the
numbers, `node check-open.cjs` the page: melting, boiling, the two pumps, the books of mass and energy.

`backdrop.js` paints the backgrounds (World). They are only seen: no scene changes what the air or the ground do.
