# Fluids

A button of its own in the calculator (2026-12-28), with three sections:

- **Liquids**: a tank of water, or any other liquid, standing on the graph
  paper. Seven scenes, and anything can be pushed through it with the pointer.
  In the 3D calculator the graph's own box is the tank.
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

Cells are 1 cm (Normal, on the processor unless the liquid is thick) or 5 mm
(Fine, on the graphics card). The user picks neither solver.

If the worker fails or the graphics card drops it, the scene begins again by
itself, twice at most, and the panel says so.

The two solver files are the liquid bench's (`docs/mockups/flip-bench`), where
`water.cjs` scores them against experiments; a change to one belongs in both, except what stands in the water and how thick
it is: the bench knows only water and a disc.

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
- **Between two frames.** Desmos draws a curve sixty times a second, or ten
  where forty solids move, and the water is mostly between two of those. So is
  the curve now, its points paired as the solver pairs them. Drawn at the nearer
  of the two, the fastest curves were half a frame's way off.
- **One by one.** An outline is found again among the next by the row it comes
  from. One that appears or falls apart used to take the pairing from all of
  them, and circles beside it lagged by 20 pixels while it lasted.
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
and 1 pixel at worst, whether a slider plays or a value is changed by hand, and
whether or not the graph is zoomed meanwhile. What the page pays for both is 0.7
to 0.9 ms a frame, and 1.5 with forty solids.

A step with a still shape costs 10% more than one without at 1 cm. At 5 mm the
pressure takes a third longer beside a graph: the coarser grids cannot see a
thin wall, and too short a solve let go jets of 5 m/s.

## Liquids

`liquids.ts` holds eight (water, milk, olive oil, maple syrup, glycerine, honey,
mercury, lava) and any the user makes, with a name, colour, viscosity, density,
clarity and refractive index. They are kept with the plugin's settings. Gravity
is the Earth's, the Moon's, Mars's, Jupiter's or none. All of it can be changed
while the tank runs.

- How a liquid moves goes by its viscosity over its density, and by gravity. So
  mercury, 13.6 times as heavy as water, runs like water. That is not a
  shortcut: the density cancels where the only other thing about is air.
- Thickness is the full viscous stress, solved for the end of each step after
  the pressure and before a second one. Only so does a thick liquid keep turning
  as one body, cling to walls and pile up. By conjugate gradients on the
  processor; on the graphics card in 2D by Chebyshev's rounds, which take a few
  more but one pass each for seven, having nothing to add up. They leave under
  0.5% of what thickness changes, 2% for lava at steps of 8 ms.
- Rubbing that would spread less than 0.02 of a cell a step is left out: the
  grid blurs more than that. Water, milk and mercury fall there.
- What is thicker than milk is always solved on the graphics card in 2D, where
  there is one: honey takes 2.4 ms a step at Fine, which took the processor 22.
  A tank of water that becomes honey as it runs moves over as it is.

| Check                                             | Ours over exact |
| ------------------------------------------------- | --------------- |
| 2D, swirl dying in a box, 0.001 m²/s, cells 2 cm  | 0.99            |
| the same, 0.01 m²/s, cells 2 cm and 1 cm          | 0.95 0.96       |
| the same, 0.1 m²/s, cells 2 cm                    | 0.93            |
| on the graphics card, 0.001 to 0.1 m²/s           | 0.95 to 1.00    |
| 3D, swirl dying in a pipe, 0.0001 m²/s, two cells | 0.90 0.96       |
| the same, 0.001 m²/s                              | 0.74 0.83       |
| the same, 0.01 m²/s                               | 0.88 0.92       |
| the same, 0.1 m²/s                                | 0.90 0.91       |
| 3D, turning kept by a free blob in 1 s, water     | 0.998           |
| the same, 0.01 and 1 m²/s                         | 0.976 0.94      |

(3D cells of 15.6 and 10.4 mm.)

### Several at once

With _Place a liquid_ chosen, a drag in the tank pours the chosen liquid
(`water/brush.ts`): air under the brush fills with it, and liquid that is there
becomes it. Held still it goes on pouring. A tank takes eight liquids, and
fills to 93%. The tank in 3D
takes them too (to 85%): the pointer is on the upright sheet through its middle
that faces you, and a drag beside the tank still turns the graph.

Each particle bears the number of its liquid. What goes to the grid is momentum
over mass, a push moves a face by one over the density there, and thicknesses
mix by their logarithms, but across an edge liquids slide as the thinnest lets
them. Oil, mercury and lava keep apart from what mixes with water: stirred up,
they part again as drops 3 mm wide would. This runs on the graphics card only.

| Check                                               | Result                     |
| --------------------------------------------------- | -------------------------- |
| Still layers (water/oil, mercury/water, honey/oil…) | stay; 2 to 10 mm/s typical |
| Wave between two layers, period over the exact one  | 1.03 to 1.04 (1 cm cells)  |
| The same at 5 mm cells                              | 1.02                       |
| Heavy on top of light, five pairs                   | all turn over              |
| In 3D: wave between two layers, at 1.6 cm cells     | 1.01, 1.04, 1.03           |
| In 3D: still layers, and four pairs upside down     | stay; all turn over        |
| In 3D: poured, over the brush's own volume          | 1.001                      |

Run `node docs/mockups/water-3d/check.mjs layers pour` for those in 3D. Several
liquids cost more than one: at Normal, water with oil and lava runs at about
0.85 of real time, with mercury in real time.

### No stutter

On an RTX 5080 with nothing else running, frames later than 25 ms while two or
three liquids were poured and splashed: none in 2D and none in 3D, where there
were up to 22 and one of 450 ms. What it took:

- What a second liquid needs is compiled in the background when Place is
  chosen, and used once where nobody sees it.
- In 2D the time went into asking the graphics card, 5 µs for each of 329 draws
  a step, not into its work. A red-black sweep is one draw now, with the same
  sums: 217 draws, 1.08 ms for 1.41.
- The clock took the wait for the card's answer, as long after one step as
  after ten, for part of every step, and chose half speed where whole would do.
- In 3D thickness is solved only near liquid thick enough to show it: 4.8 ms a
  step for 7.2 with lava in the water.
- In 3D the tank knows what a step costs and takes as many as fit in three
  quarters of a frame, so the water slows before a picture is late. Before,
  steps were saved up for the next picture, which made that one later still.

Left alone for minutes, still water over mercury used to stir itself to 2 cm/s
and stay there: a calm tank takes long steps, and the smallest ripple between
the two beats too fast for them. A step is now at most a fifth of a radian of
that beat, and it stays below 0.3 cm/s for the first minute and a half and
below 0.6 after. In 3D that holds only while nothing goes faster than 1 m/s:
splashing water has no such calm to lose.

### Surfaces that move

What a playing slider costs the page a picture, in 3D at Normal, borrowed from
Faster Math's way with lists (`tank/lattice.ts`): the function is compiled once
and given the slider's number, and what follows one axis alone, or one axis and
a sum's term, is worked out once and looked up. The answers are Desmos's to the
last digit.

| Surface                          | Was    | Is     |
| -------------------------------- | ------ | ------ |
| z = a sum of 40 terms in x and y | 5.2 ms | 0.2 ms |
| x² + y² + (z + 2)² = 1 + a       | 8.2 ms | 1.2 ms |

## In 3D

| Part            | Where                 | What it does                                               |
| --------------- | --------------------- | ---------------------------------------------------------- |
| The solver      | `tank/solver.js`      | particles and a grid, all on the graphics card (WebGPU)    |
| The surfaces    | `tank/surfaces.ts`    | Desmos's own compiled functions and meshes, as distances   |
| In the solver   | `tank/drawn.js`       | those distances at two moments, and the way between them   |
| The drawing     | `tank/look.js`        | the liquid over Desmos's picture, bent through its surface |
| What joins them | `tank/TankSession.ts` | the clock, the camera, the canvas, the saved settings      |

The mock-up it grew from (`docs/mockups/water-3d`) runs on the same solver, and
its `check.mjs` holds the numbers.

- `z = f(x, y)` is solid below, likewise `x` and `y`; a sphere or `F = 0` where
  `F` is less than nought; an inequality where it holds; a parametric surface is
  a plate one and a half cells thick. So is any surface with a restriction: cut
  off, it is open, and `x² + y² + z² = 9 {z < 0}` is a bowl that holds water.
- Nothing is drawn over the graph. The liquid is a canvas on top, clear where
  there is none, and what is seen through it is looked up in Desmos's picture of
  the same frame. While a surface moves the water steps only when Desmos has
  drawn it anew, and goes with it through the same span of time.
- A moving `z = f(x, y)` costs the page 0.9 ms a frame at Normal and 1.1 at
  Fine: two numbers a column are sent, and the graphics card does the rest.
  Sending every corner of the grid cost 2.4 and 6.9.

- **Under a roof.** A graph that is solid above the water held on to what
  splashed up against it: a solid lets no water through, away from it neither,
  and 21% of the water hung there. Now the pressure under a roof may push and
  not pull, so the water comes off. Only where air lies somewhere below: a ball
  under water carries along the water it should (1.00 to 1.07 of theory), which
  the first try at this broke and `check.mjs mass` caught.
- **No more than fits.** Under `z = ln(x² + y²)` a scene's usual share of the
  tank was more than the room there is above the graph, and was pressed to the
  ceiling. The water begins in at most half of that room.
- **In order.** Particles that lie together in the tank are kept together in
  memory, sorted half a million at a time every fourth step (`tank/order.js`).
  Unsorted they mixed as the water did, and a step's cost rose from 19 to 53 ms
  within 12 minutes. This was the lag that grew with time.

What four steps, a sixtieth of a second, cost an RTX 5080 (505,000 and
1,765,000 particles, the tank half full):

|           | Normal  | Fine    | Speed at Fine |
| --------- | ------- | ------- | ------------- |
| Water     | 4.9 ms  | 16 ms   | real time     |
| Olive oil | 9.2 ms  | 32.5 ms | about half    |
| Honey     | 10.4 ms | 36.6 ms | 0.44          |
| Lava      | 12 ms   | 46.3 ms | 0.36          |

All run in real time at Normal over a surface that is still. That was with steps
of 1/240 s. They are now as long as the water's speed allows, up to 1/60 s.

What a step costs goes with the particles, not the cells. 96 cells a side, the
Fine tank, is about 1.8 million of them; 128 would take 8 ms a step, too long for
real time, and 1000 a side would need some 100 GB, which no card has. A tank
that _stands for_ one 10, 100 or 1000 m wide costs nothing more: gravity goes down
by that much and thickness by its square, and the same cells solve it.

## Stress

Five rounds in the browser on an RTX 5080, each worse than the last. Late is a
frame that took more than 25 ms, in some 8 s; speed is that of real time.

| Scene                                                            | Was                        | Is                   |
| ---------------------------------------------------------------- | -------------------------- | -------------------- |
| 2D: osmium at 25 times water's weight on "feathers"              | crashed                    | speed 1              |
| 2D: a block closing on the water                                 | speed 0.21                 | 1                    |
| 2D: ten rings of solids and honey on Jupiter                     | speed 0.14                 | 0.5                  |
| 3D: six spheres rising and falling                               | 41 a second                | 60                   |
| 3D: a cut sheet and a cylinder, moving                           | 8 late                     | none                 |
| 3D: a scene begun anew, Normal and Fine                          | stood 0.3 and 0.9 s        | none late            |
| 3D: three liquids at Fine                                        | 15 to 44 late              | none late, speed 0.1 |
| 3D: surfaces typed over one another                              | water at 69,000 m/s        | 14 at most           |
| 3D: gravity changed while a second liquid pours                  | stopped                    | runs                 |
| 3D: a torus with a restriction, moving                           | 5.8 ms of the page a frame | 1.0                  |
| 3D: `x ≤ a`, which Desmos draws as part of the plane             | stopped                    | runs                 |
| 2D: 40 moving solids, 7 liquids, zooming, gravity changing, Fine | speed 0.16                 | 0.16 to 0.26         |
| 3D: 8 moving solids, 7 liquids, gravity changing, Fine           | speed 0.07                 | 0.15                 |
| 3D: everything at once, Normal                                   | speed 0.39                 | 0.5                  |
| 3D: 40 spheres, two liquids, Normal                              | speed 0.3                  | 0.5                  |
| 2D: circles on a playing slider while the graph is zoomed        | holes 51 px off the circle | 0.2 px               |
| 2D: the same, the value set by a program                         | 7 px                       | 0.2 px               |
| 2D: 20 circles among 40 solids, seven liquids, typical and 95%   | 4.2 and 22 px              | 0.4 and 1.6 px       |

The circles under a zoom no number of frames showed, only a film: the shapes went
to the water once the view lay still, and Desmos drew on meanwhile.

What gives where a scene is too much is speed: slow motion, never a late frame.
The page itself held up for 40 ms by something else costs that one frame and
none after it. With `ln(x² + y²) sin(5z + a) = 1` and two more like it a frame in
some 6 s is late: five in three runs without any water, three in three with it.
The page has nothing to do at those moments, so nothing here can mend it. Desmos
alone, with an empty graph, loses one in 1,400.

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

Several liquids at once are held to 2 hours of flow, sped up. Water, oil and
mercury at rest ran 2.8 hours: no broken cell, every particle kept, the volume
within 0.2% and the layers' heights within 0.2 mm once settled. Water, oil and
honey with a disc pulled through them for half of every 20 seconds ran 2 hours:
no broken cell, every particle kept, and the volume 0.1996 m^2 on average in
the first quarter hour and in the last. Before `parting` it slipped by 2.5% in
3.8 hours: two particles on the very same spot have no line to be pushed along,
were left there, and went as one for good, 31 pairs of them after 6 minutes.
With the clock begun
at 24 and at 240 hours nothing broke in 40 seconds. That is too short for the
layers to settle: started a hair apart they still moved at 2 to 19 cm/s from
zero and 7 to 28 from 240 hours, too wide a spread to tell the two apart.

In 3D, water, oil and lava in a tank of 64 cells a side (867,000 particles),
with a ball drawn through them for 8 of every 20 seconds, ran 2 hours: no broken
particle, every one kept, cells 99% full in every quarter hour, and 4.0 to 4.4 ms
a step from the first half hour, when it got the graphics card to itself, to
the end. Its last two readings show a kick, up to 4.9 m/s. That is the test's
own: the ball vanishes at once and the liquid falls into its place, and a tank
half a minute old does the same at the same moment, to 3.9 to 5.3 m/s.

## Not built

- Surface tension, and air trapped under water: drops and bubbles smaller than
  a cell are not to be trusted. Liquids do not freeze or thin when sheared.
- Points as solids, and floating things that the water moves.
- In 3D: a disc to pull through it with the pointer, the wind tunnel and stirred
  box, restrictions this cannot read (the panel says so, and the liquid goes
  through that surface), and a way without WebGPU.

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
