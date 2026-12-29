# Water in 3D, mock-up

A tank you can turn, with a ball to pull through the water and any surface
standing in it, still or moving. The Fluids section in
Desmos's 3D calculator grew from it and runs on the same solver
(`docs/FLUIDS.md`); this page is where it is checked by numbers.

Serve the repository (`npx http-server .`) and open `docs/mockups/water-3d/` in a
browser with WebGPU (Chrome and Edge have it on Windows and Mac).

| File            | What it holds                                                                         |
| --------------- | ------------------------------------------------------------------------------------- |
| `solver.js`\*   | the water: particles and a staggered grid, all on the graphics card                   |
| `equation.js`\* | an equation as a solid, for the graphics card and the page                            |
| `look.js`\*     | the picture: refraction, froth, light thrown on the floor                             |
| `index.html`    | scenes, solids, the ball, speed, detail, paper                                        |
| `check.mjs`     | the numbers below: `node check.mjs [rest dam slosh still floor mass ball thick cost]` |

\* in `src/plugins/fluids/tank/`.

## Surfaces in the water

The box takes an equation in x, y, z and t, z up as in Desmos: `z = f(x, y, t)`
is solid below, a surface such as `x^2 + y^2 + z^2 = 1` inside. Nothing else is
told to the solver. How far off the surface is, which way it faces and how fast
it moves come from the equation, to first order, in every cell and every step.

- Faces are open in part, by the area a plane cuts from them.
- What a moving surface sweeps of a cell, the water has to leave. Its speed is
  taken once a cell: once a face, a ball written as an equation pushed the
  water with 0.63 of what it should.
- Water beside a surface goes along it. Without that the smallest openings let
  go drops at 11 m/s.
- The picture draws the water up to the surface, and throws the light on it.

## How it compares (cells of 1.56 cm)

| Check                                  | Ours                     | Should be         |
| -------------------------------------- | ------------------------ | ----------------- |
| Period of the first wave in a box      | 1.405 s                  | 1.398 s           |
| Height lost each half swing            | about 1 %                | under that        |
| Still water after 10 s, typical speed  | 4 mm/s                   | 0                 |
| Dam break, the front's place           | 8 to 22 % ahead          | Martin & Moyce    |
| A ball stirred for 20 s                | nothing lost, none in it | the same          |
| A ball set moving, over ρVU²/4         | 1.10 to 1.12             | 1, more in a tank |
| The same ball as an equation           | 1.02 to 1.06             | the same          |
| Moving floors for 8 s                  | none in them, none lost  | the same          |
| Still water over a level floor, a ball | 0.2 and 0.4 mm/s         | 0                 |
| Still water over a slope, a bumpy one  | 14 and 8 mm/s            | 0                 |

The dam break's front runs ahead by about the same time throughout, as the 2D
bench's does by 8 %: the experiment's gate took time to open and its floor
rubs, and neither is in here.

## What it took

- **Where the surface is.** Pressure is nought at the surface, which lies
  between two cell centres. A line drawn between how full the two are is up to
  0.07 of a cell out, and its slope a quarter. The sum of the two gives the
  place exactly for a flat surface. With the line a wave lost 5 % each half
  swing and still water kept moving; the 2D solvers have the same cure now.
- **Evening particles out by moving them**, not by a velocity
  (Kugelstadt, Longva, Thuerey and Bender 2019).

## Cost

RTX 5080, shared with other work, everything a 1500 by 900 picture needs:

| Detail | Particles | Water, a sixtieth of a second | Picture |
| ------ | --------- | ----------------------------- | ------- |
| Normal | 142,000   | 2.6 ms                        | 0.4 ms  |
| Fine   | 474,000   | 6.5 ms                        | 1.2 ms  |
| Finest | 1,134,000 | 35 ms (slower than real time) | 2.8 ms  |

Where the card cannot keep up the water slows down; pictures never queue.

## Not built

The
air (wind tunnel and stirred box) in 3D; a way without WebGPU; surface
tension; a ball that floats. Still water creeps where its edge lies on a slope.
