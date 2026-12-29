# Water in 3D, mock-up

A tank you can turn, with a ball to pull through the water. It is the first
step of the 3D version of Fluids: it really simulates, but it is a page of its
own and not in Desmos yet.

Serve the folder (`npx http-server docs/mockups/water-3d`) and open it in a
browser with WebGPU (Chrome and Edge have it on Windows and Mac).

| File         | What it holds                                                       |
| ------------ | ------------------------------------------------------------------- |
| `solver.js`  | the water: particles and a staggered grid, all on the graphics card |
| `look.js`    | the picture: refraction, froth, light thrown on the floor           |
| `index.html` | scenes, the ball, speed, detail, paper                              |
| `check.mjs`  | the numbers below: `node check.mjs [rest dam slosh ball cost]`      |

## How it compares (cells of 1.56 cm)

| Check                                 | Ours                     | Should be      |
| ------------------------------------- | ------------------------ | -------------- |
| Period of the first wave in a box     | 1.405 s                  | 1.398 s        |
| Height lost each half swing           | about 1 %                | under that     |
| Still water after 10 s, typical speed | 4 mm/s                   | 0              |
| Dam break, the front's place          | 8 to 22 % ahead          | Martin & Moyce |
| A ball stirred for 20 s               | nothing lost, none in it | the same       |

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

In Desmos's own 3D view, with its camera; the graph's surfaces as solids; the
air (wind tunnel and stirred box) in 3D; a way without WebGPU; surface
tension; a ball that floats.
