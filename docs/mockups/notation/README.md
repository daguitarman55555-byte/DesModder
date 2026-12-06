# Textbook notation, ∂ and ∇: mock-up

Rafael, 2026-12-06: every Desmos function and every name the plugins add,
written as a textbook writes it, with their bugs fixed; and ∂ and ∇ working.
This is roadmap item 4 under "ODE Fields next" in `docs/UPGRADE_ROADMAP.md`.

## Running it

```sh
node docs/mockups/notation/build.mjs     # bundles the engine → engine.js
python -m http.server 8765 --directory docs/mockups
# open http://localhost:8765/notation/
node docs/mockups/notation/shots.cjs     # the checks and pictures
```

It needs the network: the graph is Desmos's public API (v1.13) with its demo
key, which has no `inv`. desmos.com has it, so A⁻¹ is not among the example
rows.

## What was measured first (live desmos.com, 2026-12-06)

Desmos uses MathQuill's basic build. Its editor draws an **empty row** for
`\partial`, `\nabla`, `\lfloor`, `\lceil`, `\mathcal`, `\|`, `\top` and
`\bmod`. The same symbols written as Unicode characters in the LaTeX (∂, ∇,
⌊, ⌈, ℒ, ℱ, ⊤) draw correctly, fractions and superscripts included, and
survive editing. Only the evaluator refuses them ("I don't understand the
'∂' symbol"), and the plugin translates what the evaluator sees anyway. The
characters cannot be typed directly (Desmos drops them), so typed words are
rewritten to them, as `vec(` already is.

## What it does

| Typed                        | The row shows | Worked out                    |
| ---------------------------- | ------------- | ----------------------------- |
| `partial f/partial x`        | ∂f/∂x         | the partial derivative        |
| `nabla f`, `del f`, `grad f` | ∇f            | the gradient, drawn as arrows |
| `div F`                      | ∇·F⃗          | the divergence                |
| `curl F`                     | ∇×F⃗          | the curl (its k̂ part in 2D)   |
| `nabla^2 f`                  | ∇²f           | the Laplacian                 |
| `floor(x)`, `ceil(x)`        | ⌊x⌋, ⌈x⌉      | Desmos's floor, ceil          |
| `sign(x)`                    | sgn x         | Desmos's sign                 |
| `nCr(7,3)`                   | (7 3) stacked | 35                            |

`delta` is not rewritten (`del` only becomes ∇ when no `t` follows).

The panel lists the questions with more than one textbook answer, as chips
that rewrite the Names example, and the names where textbooks agree.

The engine's `toDesmos` (engine.ts) is the prototype of the translation the
plugin would do in its evaluator bridge.
