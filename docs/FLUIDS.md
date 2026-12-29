# Fluids

A button of its own in the calculator (2026-12-28), with three sections:

- **Water**: a tank of water standing on the graph paper. Seven scenes, and
  anything can be pushed through it with the pointer.
- **Wind tunnel** and **Stirred box**: moved here from Vector Tools
  (`FLUID_TAB.md`). They need Vector Tools switched on, and the section says so
  and offers to do it when it is off.

Only one fluid is on the paper at a time: starting one stops the other.

| Water                             | Wind tunnel                                   | Stirred box                                   |
| --------------------------------- | --------------------------------------------- | --------------------------------------------- |
| ![water](assets/fluids-water.png) | ![wind tunnel](assets/fluids-wind-tunnel.png) | ![stirred box](assets/fluids-stirred-box.png) |

## How the water is built

| Part              | Where                                     | What it does                                                   |
| ----------------- | ----------------------------------------- | -------------------------------------------------------------- |
| The solver        | `water/flip.js`, `water/gpu-flip.js`      | particles carry the water, a grid keeps its volume (FLIP/APIC) |
| Its worker        | `water/solver.inline.ts`                  | solves in a thread of its own, sends finished pictures         |
| What stands in it | `water/graphShapes.ts`, `water/solids.js` | graphs read from Desmos, as distances and open faces           |
| The clock         | `water/Player.ts`                         | which two pictures to draw, and how far between them           |
| The drawing       | `water/WaterView.ts`                      | surface, bending of the graph behind, foam, faint light        |
| What joins them   | `water/WaterSession.ts`                   | the canvas on the paper, the pointer, saved settings, recovery |

The solver never runs on the page's own thread, so it cannot slow Desmos down.
The page only draws: it puts the water between two solved pictures at the
time this frame shows. A slow solver therefore makes slower motion, not
stutter, which is what **Auto** speed picks: real time where the computer can,
otherwise the fastest slow motion it can keep up.

The worker's code reaches the browser as text, because an extension's script
in a page cannot load a second file. `loaders/esbuild-plugin-inline.mjs` turns
every `*.inline.ts` file into that text.

Cells are 1 cm (Normal, on the processor) or 5 mm (Fine, on the graphics
card). The user picks neither solver.

If the worker fails or the graphics card drops it, the scene begins again by
itself, twice at most, and the panel says so.

The two solver files are the liquid bench's (`docs/mockups/flip-bench`), where
`water.cjs` scores them against experiments; a change to one belongs in both, except what stands in the water: the bench
knows only a disc.

## Graphs in the water

![an ellipse turning in still water](assets/fluids-graphs.png)

Curves stand in the water as thin walls and shaded regions as solids:
functions, implicit equations and inequalities, parametric and polar curves,
polygons and a table's lines. The panel can switch that off.

Nothing is worked out twice. Desmos keeps the points of every curve and the
outline of every region it has drawn, and those are read, when Desmos has
drawn something anew and at no other time.

- **Distances.** The outlines become a signed distance on the corners of the
  solver's cells. A curve is a wall two cells thick, since water leaks through
  a thinner one.
- **Faces partly open** (Batty, Bertails and Bridson 2007). A slope cuts cells
  instead of filling them, so water slides on it and does not hang on steps.
- **Slivers.** The open corner of a cell beside a solid often holds no
  particle. Counted as air it had no pressure, and still water streamed into
  it at 20 cm/s; it counts as water where most of its opening is to water.
- **Pockets without air.** Water shut in between solids has nowhere to go, so
  the correction that keeps its volume had no solution there and threw
  particles five cells, through the wall. A run of hours showed it, not the
  short checks. It now gives way a little and moves none by over a quarter of
  a cell: of 4707 particles under a bowl, all 4707 are there after 8 s, where
  1300 more had come through.
- **A curve that closes on water** with no way out asks for the impossible, and
  drove some of it to 30 m/s. With graphs in the tank no face of the grid
  passes 6 m/s; falling the tank's height gives 3.4.
- **One curve.** Nothing is drawn over the user's graph. The solver works ahead
  of the screen, so a moving curve used to be drawn twice: by Desmos where it
  is, and by the water where the water had it, up to 16 pixels apart. Now
  Desmos draws its own curve, with its own colours, from the points it had at
  the moment the shown water is at (`water/HeldCurves.ts`). Paused or stopped,
  the curve is Desmos's again.
- **Motion.** Every outline carries the time it is due, and the solver takes it
  there point by point (`water/morph.js`), through all the places Desmos drew
  it in. Mixing two maps of distances instead put a fast wall up to 46 mm off;
  this is within 0.1 mm. How fast the distance falls is how fast the surface
  pushes. No step takes a wall further than half a cell, or water passes it.
  Desmos samples a curve anew as it moves, with more points or fewer, so the
  points of functions are paired by where they are, not by their number.
- **Up to the line.** The solver keeps water a cell off a curve, and behind one
  that moves off a little more. No air could get in there, and it is less than
  the solver can tell, so the water is drawn up to the line.
- **Appearing.** A curve typed while the water runs did not come from anywhere,
  so it pushes with no speed. Counted as a wall flown in from eight cells off,
  it threw 7700 particles at 4 m/s.
- **Even steps.** The pressure sets out from the last step's, scaled by the
  lengths of the two. After a sliver of a step that was hundreds of times too
  much, so no step is a sliver and the scale is at most 4.
- **Playing sliders keep the water's time.** Where the water runs in slow
  motion a slider went on by the clock, and hit it as many times too fast.

| Check                                                | CPU, 1 cm      | GPU, 5 mm      | Exact |
| ---------------------------------------------------- | -------------- | -------------- | ----- |
| Pull down a slope of 10°, 30°, 40°, over g sin       | 0.99 0.98 0.99 | 1.00 0.99 0.99 | 1     |
| Still water in a bowl, median speed                  | 0.12 cm/s      | 0.04 cm/s      | 0     |
| Still water over a disc, median speed                | 0.06 cm/s      | 0.06 cm/s      | 0     |
| Particles that pass a wall pushed at 36 cm/s for 4 s | 0 of 5814      | 0 of 24272     | 0     |

Water and a curve on the move agree on the screen within 0.1 to 0.2 pixels,
and 1 pixel at worst, whether a slider plays or the curve is moved by hand.
Drawing it costs the page about 0.7 ms a frame for the water and 0.4 ms each
time Desmos draws its curve again.

A step with a still shape costs 10% more than one without at 1 cm. At 5 mm the
pressure takes a third longer beside a graph: the coarser grids cannot see a
thin wall, and too short a solve let go jets of 5 m/s.

## How long it holds

Fourteen modes ran 30 minutes each by the clock in a browser, six and then
eight at a time: no broken cell, half of all frames in the screen's own time
(16.7 or 17.9 ms), 99% within 20.7 ms, and no more memory at the end than at
the start but for a moving solid in the tunnel (63 to 72 MB; its sped-up run
swings between 58 and 98 MB and does not climb). Six of the nine water runs kept real time. The paddle ran at
a quarter, Fine at two thirds, and water that is pulled about without end at a
seventh of it, on a computer busy with seven other browsers.

Sped up, the tunnel and the box ran a full 24 hours of flow with no broken
cell, a solid moving through the tunnel included. That shows the numbers do not drift apart. It does not show a browser
open for 24 hours.

## Not built

- Surface tension, and air trapped under water.
- Points as solids, floating things that the water moves, and shapes in 3D.

## Slow computers, busy computers

`Player.ts` keeps the solved pictures 0.16 s ahead of the screen (0.07 s while
something is pulled through the water, which is also how late the disc
answers). A solver that is fast enough still answers 50 to 130 ms late now and
then on a busy computer; with a reserve of four pictures that was a visible
wait, and every wait slowed the playback further, down to 1/64. Now a wait
makes the reserve longer, and only what steps cost sets the speed: slower at
once, faster when the room for it has lasted.

The first six steps are not counted, because the browser is still compiling
the solver, and nothing moves until eight have been timed.
