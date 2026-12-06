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

| Typed                                                | What the row becomes                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vec(v)=<3,2>`                                       | `v` with an arrow over it, `= ⟨3, 2⟩`, drawn from the origin, its length under the row. `vec(` becomes the arrow when its `)` is typed; `<…>` becomes ⟨…⟩ when its `>` is typed, so the cursor is already past it.                                                                                                                                                                                 |
| `vec(arrow)=<-2,3>`                                  | One arrow over the whole name (`\overrightarrow`), built as LaTeX's `\rightarrowfill`: a rule of the arrow's stroke weight ending in the math font's own → glyph, the same → Desmos's `\vec` uses. The glyph's weight, height and tip are measured from the font in use. A name narrower than the arrow is centred under it; over names of short letters only (`v`, `arrow`) the arrow sits lower. |
| `vec(F)(x,y)=<-y,x>`                                 | A vector field: an arrow per grid cell in its direction.                                                                                                                                                                                                                                                                                                                                           |
| `vec(r)(t)=<4cos t, 3sin 2t>`                        | A parametric curve, t from 0 to 2π. Any single letter can stand for t.                                                                                                                                                                                                                                                                                                                             |
| `A=[1 1; 0 1]` alone                                 | Transforms the graph: the grid, `y = …` curves, vectors and curves are bent by A and drawn solid; the originals fade. An On/Off switch is in the row's line; Off gives the rows their opacity back.                                                                                                                                                                                                |
| `R·polygon(…)`, `R·vec(v)`                           | R transforms what it multiplies, and no longer transforms the graph. The original fades.                                                                                                                                                                                                                                                                                                           |
| `f'(x)`, `df/dx`, `d/dx f(x)`, with `f(x)=…` defined | The simplified symbolic derivative under the row, from Physics Lab's real differentiator, with its verdict. Desmos refuses `df/dx` by itself; here it is drawn.                                                                                                                                                                                                                                    |
| `∫ x cos x dx`, no bounds                            | The empty bound boxes are hidden until the row is selected. The antiderivative appears under the row, from the real integrator, and is drawn with C = 0.                                                                                                                                                                                                                                           |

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

## Rafael's decisions (2026-12-06)

- Under a matrix that transforms the graph, the originals fade.
- A row the plugin takes over keeps its colour circle, and the circle sets the
  colour of everything the row draws. Desmos puts its error icon there; the
  plugin's evaluator bridge stops the error, so Desmos's own circle stays.
  The public API cannot, so the mock-up draws one with Desmos's own classes:
  tapping it gives Desmos's colours and Hide / Show. Rows Desmos reads itself
  (`R·polygon(…)`) keep Desmos's circle.
- 3-component vectors and fields in x, y, z come later, once the 2D rows are
  right. Here they only say so.
