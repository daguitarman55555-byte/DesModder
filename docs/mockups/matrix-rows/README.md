# Mock-up: matrices that move the graph, J(A) and H(f)

Rafael, 2026-12-06: "Push, then matrices", then "make sure we can do
jacobians and hessians and whatnot" and "that they actually twist space".
After the first version he decided:

- no map rows: a matrix may hold x and y ("a matrix with functions inside");
- the Jacobian is written J(A), the Hessian H(f);
- a matrix moves every row, and only one matrix at a time;
- once it is on, only the transformed plane is shown;
- every graphed function is transformed, curves given by an equation too.

A real Desmos graph (public API v1.13, demo key) with a thin layer in
`index.html` doing what the Vector Rows plugin would. The Jacobian and
Hessian formulas come from the real differentiator in `src/symbolic`,
bundled into `engine.js` by `build.mjs`. Everything on the graph is drawn
by Desmos from helper rows the layer writes.

```
node docs/mockups/matrix-rows/build.mjs
python -m http.server 8765 --directory docs/mockups
# open http://localhost:8765/matrix-rows/
node docs/mockups/matrix-rows/shots.cjs   # pictures, and every helper checked
```

## What a row means

| Row               | What happens                                                                                                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `A = [a b; c d]`  | Switch on / off under it. On, it moves (x, y) to A(x, y)·(x, y): every row, the grid and the axes; the originals and Desmos's own grid go. Switching one matrix on switches any other off. ▶ Again replays the slide in. |
| `A = [x −y; y x]` | entries with x and y bend the plane: this one is squaring, (x² − y², 2xy)                                                                                                                                                 |
| `A v⃗`, `A(p, q)` | worked out on the line; drawn, and moved too when a matrix is on                                                                                                                                                          |
| `BA`              | the product, "A first, then B" (numbers only for now)                                                                                                                                                                     |
| `J(A)`            | the Jacobian of (x, y) ↦ A·(x, y), symbolic, with det; at a draggable p: a square, what A makes of it (red), what J(A) at p makes of it (dashed blue)                                                                     |
| `H(f)`            | the Hessian, symbolic; at p: curvature directions (blue up, red down), the quadratic-form conic, min / max / saddle where ∇f = 0                                                                                          |

"Apply J(p) / H(p) to the graph" makes the matrix at p the one in force.

## How each kind of row is moved

- `y = f(x)`, `x = g(y)`, parametric curves, points, vectors: carried
  forward through the matrix by Desmos, live.
- A curve given only by an equation, under a matrix of numbers: through the
  inverse matrix, by Desmos, live.
- The same under a matrix with x and y inside: there is no inverse to write
  down, and Newton steps nested in Desmos are refused ("Definitions are
  nested too deeply", even three). So the curve is traced in JavaScript
  (marching squares, `implicitSegments` in engine.ts) and Desmos carries
  the short pieces through the matrix, live under its sliders and the slide.

## Found while building it

- `θ` cannot be a slider (Desmos keeps it for polar graphs).
- Static MathQuill cannot draw `bmatrix`: lines draw a grid of entries.
- `g(x) = …` helper rows must be hidden, or Desmos draws them;
  `F(x, y) = [levels]` redefines F instead of drawing contours.
- API v1.13 has no `segment`; a parametric over lists does it, and bends.
- `y = 2` must not be read as a slider.

## Slide, and the coordinates on the bent plane

Rafael, 2026-12-06: "Slide, jump when slide animation becomes expensive",
and the coordinates should still be readable on the transformed grid.

- Switching a matrix on slides everything from where it was over 1.2 s.
  Two frames slower than 70 ms and it jumps to the end, and that graph then
  jumps straight away until its rows change. Measured headless: the shear
  and swirl slide to the end; with every frame held 150 ms, it jumps after
  the second.
- The bent axes carry numbers where (k, 0) and (0, k) landed, spaced as
  Desmos spaces its own (1, 2 or 5 times a power of ten, about ten across).
  Where a fold sends several to one spot they share a label that names its
  axis: squaring sends x = ±2 to 4 and y = ±2 to −4.
