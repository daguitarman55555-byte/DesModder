# Everything typed in rows: mock-up

The plan is to remove the plugin tabs. Vectors, vector fields, parametric
curves, matrices, derivatives and integrals are typed straight into Desmos's
expression rows, and each row's pencil holds its settings. These are Rafael's
choices of notation (2026-12-06), on a real Desmos graph, so they can be judged
before anything is built.

## Running it

```sh
node docs/mockups/expression-rows/build.mjs     # bundles the engine → engine.js
python -m http.server 8765 --directory docs/mockups
# open http://localhost:8765/expression-rows/
node docs/mockups/expression-rows/shots.cjs     # the checks and pictures
```

It needs the network: the graph is Desmos's public API (v1.13) with its demo
key. The buttons at the bottom right load three example scenes. They are only
there for judging; they are not part of the design.

## What it does

| Typed                                                | What the row becomes                                                                                                                                                                                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `vec(v)=<3,2>`                                       | `v` with an arrow over it, `= ⟨3, 2⟩`, drawn from the origin, its length under the row. `vec(` becomes the arrow when its `)` is typed; `<…>` becomes ⟨…⟩ when its `>` is typed, so the cursor is already past it.                                           |
| `vec(arrow)=<-2,3>`                                  | One arrow over the whole name (`\overrightarrow`), not over each letter. The tip is a thin open LaTeX-style tip drawn in CSS, in em, in place of Desmos's large filled ➤. Over names of short letters only (`v`, `arrow`) the arrow sits lower, as in LaTeX. |
| `vec(F)(x,y)=<-y,x>`                                 | A vector field: an arrow per grid cell in its direction.                                                                                                                                                                                                     |
| `vec(r)(t)=<4cos t, 3sin 2t>`                        | A parametric curve, t from 0 to 2π. Any single letter can stand for t.                                                                                                                                                                                       |
| `A=[1 1; 0 1]` alone                                 | Transforms the graph: the grid, `y = …` curves, vectors and curves are bent by A, drawn dashed. An On/Off switch is in the row's line.                                                                                                                       |
| `R·polygon(…)`, `R·vec(v)`                           | R transforms what it multiplies, and no longer transforms the graph. The original is drawn dashed.                                                                                                                                                           |
| `f'(x)`, `df/dx`, `d/dx f(x)`, with `f(x)=…` defined | The simplified symbolic derivative under the row, from Physics Lab's real differentiator, with its verdict. Desmos refuses `df/dx` by itself; here it is drawn.                                                                                              |
| `∫ x cos x dx`, no bounds                            | The empty bound boxes are hidden until the row is selected. The antiderivative appears under the row, from the real integrator, and is drawn with C = 0.                                                                                                     |

What is real: the Desmos graph, its editor, typing, and every derivative and
integral. What is mock-up: the reading of rows is a few regular expressions in
`index.html`. The plugin would use the shared parser. The drawing uses Desmos
helper rows, because the public API has no `segment()` or `vector()`.

## Measured in Desmos (probe.cjs, probe-typing.cjs, probe-matrix.cjs)

- Desmos's editor draws `\vec{a}`, `\overrightarrow{arrow}` (one arrow over
  the whole name) and `\left\langle 3,4\right\rangle` (angle brackets). Its
  calculator refuses all three, so the plugin must take those rows over, as
  ODE Fields already does.
- Typed key by key, `vec(a)` arrives as the letters `vec\left(a\right)`, and
  `<1,2>` as `<1,2>`. Both can be rewritten as they are typed. Typing `int`
  puts the cursor in the lower bound.
- An unbounded `\int` keeps two empty bound slots marked `dcg-mq-empty`, which
  CSS can hide. Desmos refuses it: "Integrals must have upper and lower
  bounds."
- `\frac{df}{dx}` is refused ("'f' is a function"). `f'(x)` and
  `\frac{d}{dx}f(x)` are drawn by Desmos itself.
- The v1.13 API reads bmatrix and matrix products. It has no `segment()` or
  `vector()`.

## Open questions for Rafael

- A row the plugin takes over loses Desmos's colour circle, because Desmos puts
  its error icon there. In the plugin the evaluator bridge stops the error, so
  the circle would stay. Here the place is blank.
- With a matrix transforming the graph, the originals stay as they were and the
  transformed copies are dashed. Should the originals fade instead?
- 3-component vectors and fields in x, y, z belong on the 3D calculator. Here
  they only say so.
