# Mock-up: matrices, maps, Jacobians and Hessians in rows

Rafael, 2026-12-06: "Push, then matrices", then "make sure we can do
jacobians and hessians and whatnot" and "that they actually twist space".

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

| Row                         | What happens                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `A = [a b; c d]` on its own | transforms the whole graph: curves, points, vectors and a bent copy of the grid; originals fade; Switch off / ▶ Again under the row                    |
| `T(x, y) = (P, Q)`          | a map, round brackets as a point; bends the plane the same way                                                                                          |
| `A v⃗`, `A(p, q)`           | moves only that vector or point; the line gives the result                                                                                              |
| `BA`                        | the product, worked out; "A first, then B"                                                                                                              |
| `J_T`                       | the Jacobian, symbolic, with det; at a draggable p: a square, what T makes of it (red), what J(p) makes of it (dashed blue)                             |
| `H_f`                       | the Hessian, symbolic; at p: the curvature directions (blue up, red down), the quadratic-form ellipse or hyperbola, and min / max / saddle where ∇f = 0 |

"Apply J(p) / H(p) to the graph" turns the matrix at p into a lone matrix.

## Found while building it

- `θ` cannot be a slider in Desmos (it is the polar angle), so a rotation
  needs another letter.
- Static MathQuill cannot draw `bmatrix`: the plugin's lines will need a
  grid of entries between brackets, as here.
- `g(x) = …` helper rows must be hidden, or Desmos draws them;
  `F(x, y) = [levels]` redefines F instead of drawing contours. Write
  `F(x, y) − [levels] = 0`.
- A curve given only by an equation can be moved only through the inverse,
  so that works for matrices, not for a general map T.

## Choices for Rafael (chips on the page)

1. Writing the Jacobian: `J_T`, `DT` or `∂(u, v)/∂(x, y)`.
2. Writing the Hessian: `H_f`, `D²f` or `Hess f`.
3. What a lone matrix or map moves: every row, or only the rows below it.
4. Switching on: slides from where things were, or jumps.
5. The grid under a transform: a bent copy, or left alone.
