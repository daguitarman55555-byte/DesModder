# Review the mechanics builder and its scale levels

You are reviewing two connected HTML mock-ups, and three small ones beside them. They will become a panel of a Desmos browser extension, so faults found now are cheap to fix. Please find what is **wrong**, what is **missing**, and what should be **better**, in that order.

## What it is

A person drags parts onto a plane and they move by real equations.

- **`mechanics-builder/`** is the human scale (1 m): machines with exact Euler–Lagrange equations, circuits up to a CPU and GPU made of gates and a 16-bit computer that plays solitaire, water, wind, room air and heat, optics, bars and ropes, 163 materials, magnetic levitation, explosions, and programmable robots made of ordinary parts.
- **`scale-levels/`** is everything else, one place for each size: Space, Micro (cells and beads in water, a gas in a vacuum chamber that condenses when you cool it), Atoms (molecules, chemistry, atoms and light, a quantum wave) and Nucleus (nuclei and quarks). Beams of charges are parts of the builder; they fly where there is hardly any air, in a vacuum chamber or on the Moon. Rule to check: a setting, such as a temperature, an energy or a size, must never be a separate part or level; report any that still is. The builder opens it in a frame. Levels affect each other only where that happens in reality.

- **`engine-3d/`** is new: a petrol engine and an electric motor made of coils, each built part by part in 3D and driving the same car, from our own equations. Its README lists them.

- **`workshop-3d/`** is new: draw a part and cut it in 3D, open a CAD file (STEP, STL, OBJ, 3MF), join parts and run the machine. It has its own solid kernel, file readers and equation of motion, with no library. Four machines made in it are included: a petrol engine, a cart, planet gears and a walker. Please check volume and inertia of cut parts, the STEP reader against files from real CAD programs (only files written for the tests were tried), and the equation against the motion.

- **The sound** is `acoustics-core.js` (formulas), `acoustics-voices.js` (waves, in a sound thread), `acoustics-takes.js` (21 CC0 recordings, for breaking, splashes and switches) and `acoustics.js`. A struck body rings at its own tones, found by Rayleigh and Ritz from its shape, size and material; every part, all 163 materials and every level is heard. `mechanics-builder/sounds.js` and `scale-levels/sandbox/sounds.js` read the pages. The README there says what is measured and what is only plausible. Please listen: which sound is wrong for what is seen, and which loss factors and loudnesses have better sources?
- **Tools.** `TOOLS.md` has what was measured, and the second round after your review: both faults you found in `check-all.mjs` are mended, `code.cjs` has an index, `deps`, `callers` and `find`, and explosions and the first sounds are much faster with the same digits. Please try to break `code.cjs deps` and `callers` (they go by name and by which file sees which, not by types), and look at the order of work in `ready` and `next` of `acoustics-core.js`, where a second thread finds the tones.

New in this round: substances lie loose on the sheet and are solid, liquid, gas or plasma by their heat and the pressure round them (`phases-core.js`, `phases.js`); a heat pump and an air pump are built from pieces (`pumps.js`); backgrounds are painted by rule (`backdrop.js`); the sounds are rounder (`acoustics-voices.js`); and the 3D workshop has the bar of the 2D sheet (`workshop-3d/shelf.js`). Please check first: the vapour curves and heats of the 29 substances against published ones, the books of mass and energy while something boils in a closed box and a wall is then taken away, the 45 % of Carnot at small and at large differences of temperature, and whether any step can put heat from cold to hot without work.

Before that round: every finding of the eighth review is answered in `EIGHTH_AUDIT_RESULTS.md`. Rods and springs are solid. The vacuum chamber is taken apart: sources, magnets and screens are ordinary parts, its walls stop what moves, and its pressure follows from its pump (`vacuum.js`, `meet.js`). Please try to break these three first.

New in the round before: things float, sink, roll and are blown along; coils act on each other, on magnets and on iron; fields, light, pressure and heat go through the vacuum chamber's wall; engines on one level push on each other. `meet.js`, `mutual.js`, `circuit-fields.js` and `sandbox/cross.js` hold this. Please look for pairs of things that still ignore each other, and for energy that is lost or counted twice where two of them meet.

Start with the two `README.md` files. They state every method, every check already made and every known limit. `CONTENTS.md` says what each file does. `pictures/` shows each level and stills from the build videos.

## Decided already

Please build on these, not against them:

1. Geometry and material set mass, inertia and strength. Nobody types a moment of inertia. A mass or a radius can be typed by itself; the density then follows.
2. Temperature, pressure, light and gravity come from what is in the scene, but the user can still change them.
3. One general, theorem-based method for each kind of problem. No special cases, and no lists standing in for a calculation.
4. Every field that acts is drawn. Particles in fields are markers.
5. A lower level acts on a higher one only through something real. Otherwise it is a button.
6. Robots are collections of parts, with presets.
7. On the exam cart, the nuclear decay and the motor's circuit act on the cart but are seen only when zoomed in or selected.
8. Equations are in textbook LaTeX. Explanations use words a high-school student knows, with the depth behind a control.
9. It must stay at 60 frames a second on an ordinary computer.
10. How the levels below human scale look is a separate, open discussion. Ideas are welcome, but keep them in their own section.

## What to check

**A. Physics and mathematics (most important).** Read the code, not just the README. For each engine, derive the governing equation yourself and compare it with what is computed: signs, factors of 2, units, reference frames, energy and momentum balance, and the range where the approximation holds. Start with these, because they are new or intricate:

| Where                                                               | What to look at                                                                                                                                                                                   |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `robot-core.js`, `robot-touch.js`, `frames-core.js`                 | contact between three solvers: robots by M(q), machines by their own M⁻¹, bars and ropes by the matrix of their implicit step; order of prediction, contact and correction; friction cone         |
| `rays.js`, `room.js`                                                | far-field exchange of radiation, shadows, the nine ground layers, Boussinesq flow with Smagorinsky mixing (Cₛ = 0.35, chosen to match measured plumes)                                            |
| `circuit-core.js`                                                   | nodal analysis, TR-BDF2, the MOSFET step limits, arcs, thermocouples                                                                                                                              |
| `maker.js`, `pc16-core.js`, `pc16.js`, `forge` in `circuit-core.js` | words, formulas and tables turned into gates; the compiler and the Hack-like processor; closed chips run as code made from their own gates, so a clock passed on must still arrive one gate later |
| `hole.js`                                                           | collapse below 9/8 of the Schwarzschild radius, Hawking radiation with MacGibbon's particle count, the last blast                                                                                 |
| `engine.js`, `cart.js`                                              | the exam cart: 19 coordinates, 38 first-order states                                                                                                                                              |
| `burn.js`, `blast.js`, `matter.js`                                  | detonation energy, blast pressure with distance, fracture                                                                                                                                         |
| `levitate-core.js`                                                  | superconductors, diamagnets, eddy currents, spin-stabilised magnets                                                                                                                               |
| `sandbox/chem.js`, `dft-atom.js`, `dft-mol.js`                      | bonds predicted from density functional theory rather than a list                                                                                                                                 |
| `sandbox/cold.js`, `bond.js`                                        | Gross–Pitaevskii and Schrödinger steps: norm, energy, absorbing edges                                                                                                                             |
| `sandbox/nucleus.js`, `quark.js`, `space.js`                        | decay rates, cross-sections, relativistic corrections                                                                                                                                             |

**B. Data.** Check material, element and particle values against published ones (CRC, NIST, PDG, NNDC). Give the source and the value.

**C. Software.** Bugs, races between the workers and the page, growth of memory, slow paths, saved files that would not open again, bad input from an opened file.

**D. Use.** What would stop a first-time user? What takes too many clicks? What is hard to find or badly worded?

The menus are new, so please judge them closely (`ribbon.js`, `side.js`, `index.html`, and the `menu-` pictures). About 170 parts were one long list on the left. They are now a shelf along the top: nine tabs, named groups side by side, a picture and a name on every tile, folding groups, one search (Ctrl+K), and a gallery of 72 examples. The side panel is split into About, Part, Equations and Analysis. Check:

- Is every part under the tab where you would look first? Name each one you would move, and where.
- Are the short names on the tiles clear without the tooltip?
- Is what matters seen first on a small laptop (1280 × 720), and does it work by keyboard alone?
- Compare it with the best tools you know for this many parts, and say what they do better.

The graphs are the newest part (`scope.js`: probes, an oscilloscope, phase portraits, CSV). Check that reading changes nothing, that the times are right for machines, circuits, bars and robots, and that the numbers (mean, rms, frequency) hold for awkward signals.

**E. Additions.** What physics, parts, sensors, examples or links between levels are missing? Rank them by value against effort. For each one, name the governing equation, a method fast enough for 60 fps, and a test with a known answer.

The last audits are answered in `mechanics-builder/THIRD_AUDIT_RESULTS.md`, `FOURTH_AUDIT_RESULTS.md`, `FIFTH_AUDIT_RESULTS.md`, `SIXTH_AUDIT_RESULTS.md`, `SEVENTH_AUDIT_RESULTS.md` and `EIGHTH_AUDIT_RESULTS.md` beside it, with speed before and after, what was not tested and what was left out on purpose. New since the fourth: cursors and a Step button for the graphs, and "Are the steps small enough?" under Analysis. New since the fifth: a light and a dark mode, graphs after 3Blue1Brown, a range for every number (`range.js`), a step that follows the stiffest thing (`stiff.ts`), and black holes that merge. New since the sixth: steps from an energy target (`stepsFor` in `stiff.ts`), near pairs and machines solved apart (`program.ts`), substeps in a hit counted in seconds (`contact.ts`), a plunge for each pair of black holes (`space.js`), and graphs you can zoom, drag, see the whole run of, lay a formula on, and read hits from (`scope.js`, `formula.js`). New since the seventh: the section “Many hands” of `mechanics-builder/README.md` lists it area by area. Please look first at dry friction that holds and lets go (`dryForces` in `contact.ts`, `settle` and `glide` in `program.ts`, the lifted coordinate in `engine.ts`), the same friction as rows for Desmos (`equations.js`), the sparse circuit solver (`circuit-core.js`), heavy loads on soft blocks (`frames-core.js`), overlapping robots (`robot-core.js`), a circuit's own tones (`circuit-modes.js`), fits, spectrum and the Lyapunov exponent (`measure.js`, `chaos.js`), and line up, mirror and typed units (`arrange.js`, `typing.js`). Three more mock-ups stand beside the builder and wait for the owner's judgement: `equations-world/` (a typed equation becomes ground, wall, force, motion or a rate), `mechanics-3d/` (our own derived equations for bodies in space; check the derivation in `derive.js`) and `realistic-mode/` (materials drawn by formula). Touch and phones come last and are optional: the extension cannot run there, so please spend nothing on them. Tests that cut functions out of `scope.js` need its names `INK`, `sign`, `glow`, `hue` and `FONT`.

## What you can run

- `node check-robots.mjs`, `check-robots-body.mjs`, `check-stuff.mjs`, `check-burn.mjs`, `check-maker.mjs`, `check-pc16.mjs`, `check-parts.mjs`, `check-precise.mjs`, `check-formula.mjs`, `check-crowd.mjs`, `check-graphs.mjs`, `check-machines.mjs`, `check-circuits.mjs`, `check-sparse.mjs`, `check-light.mjs`, `check-matter.mjs`, `check-measure.mjs`, `check-chaos.mjs`, `check-answers.mjs` and `check-robots-more.mjs` in `mechanics-builder/`, `node check-world.mjs` in `equations-world/`, `node check-derive.mjs` and `check-space.mjs` in `mechanics-3d/`, `node check-shape.mjs`, `check-files.mjs`, `check-motion.mjs`, `check-equations.mjs` and `check-machine.mjs` in `workshop-3d/`, and `node check-elements.mjs`, `check-saves.mjs` and `check-molecules.mjs` in `scale-levels/sandbox/`. They need no network. `node check-acoustics.mjs` at the top does the formulas of the sound.
- The pages need a local web server and the internet (Desmos and KaTeX load from their own sites). If your environment blocks that, say so and review by reading.

## How to answer

1. **Verdict**: ten lines at most.
2. **Corrections**: a table, most serious first. Columns: file and line, what is wrong, why (the derivation or source), a concrete case that shows it with numbers, the fix, how sure you are. Keep three kinds apart: _I ran it_, _I derived it_, _I suspect it_.
3. **Data errors**: value now, correct value, source.
4. **Improvements** to what exists, ranked.
5. **Additions**, ranked, in the form asked for in E.
6. **How the lower levels look**: ideas only.
7. **Questions for the owner**: only real choices, each with your recommendation.
8. **Not reviewed**: list what you did not read or could not check. Please do not skip this.

If you send code, send small patches against these files with a test each. Do not rewrite whole files. If something looks wrong but a README lists it as a known limit, say whether the limit is acceptable instead of reporting it as a bug.
