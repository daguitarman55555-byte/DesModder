# Sixth review and physics atlas: what was done

Run on 23 December 2026. Baseline: `a24246c3` for speed, `b9a51771` for behaviour. Candidate: the commit that adds this file. The review's `test.cjs`: 1 right and 4 wrong before, 5 right now. It cuts functions out of `scope.js`, which now also use `INK`, `sign`, `glow`, `hue` and `FONT`: those names must be supplied to it, or it stops with "INK is not defined".

## What the review found

| Finding                          | Before                                                      | Now                                                                                             |
| -------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Cursors between readings         | a change worked out from numbers rounded or placed wrongly  | A and B stand on the nearest readings; the change is the plain difference of the two            |
| Both cursors on one reading      | a rate divided by nothing                                   | "Same sample, at … s"                                                                           |
| A cursor whose readings are gone | no word about it                                            | it says so, and a press on the graph brings it back                                             |
| Step                             | could play on, or lose time when something was behind       | exactly 10 ms of the sheet's time for each press, over as many pictures as it needs             |
| "Are the steps small enough?"    | checked with a rate of its own                              | uses the rate of the page, names it, and says when there is too little to judge                 |
| Bounce near 0                    | the damping had no end                                      | 0.01 is the least, and the label says so                                                        |
| Molecules that spin fast (atlas) | the bond correction could divide by almost nothing and hang | the step is taken back and halved; `check-molecules.mjs`: 8 right, bonds off by 5×10⁻¹¹ at most |
| Atom's box (atlas)               |                                                             | not a fault: the energies move by about 10⁻¹⁰ when the wall is moved from 40 to 120             |

**A correction to the fifth results.** They said that Atwood's slow picture came from compiling equations. It did not: 19.9 of its 22 ms were Desmos drawing again things that had not changed. Only rows that changed are sent now. Slowest picture in 7 s, before-now-before-now: 40, 27, 47, 34 ms.

## Found by looking further

Each level's 139 examples were run, then parts were placed and changed at random (about 2,800 acts in the builder), and then every number of each of the 210 parts on the builder's shelf was set to 0, 10⁻⁹, 2.5, 10⁶ and −3.

| What                                                               | Before                                                                | Now                                                                                         |
| ------------------------------------------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Two black holes meet                                               | the post-Newtonian series threw them apart; energy 10 to 21 times off | they merge. 3.17 M☉ (4.8 %) leave as waves for GW150914; about 3.1 were measured            |
| A black hole and a star                                            | the star was swallowed whole, with heat below zero                    | torn into 12 pieces; heat is only what the hits and the tide gave                           |
| A soft block given another size                                    | some corners stayed at the old size: infinite energy                  | stands where it stood; balance 10⁻¹² J at 9 sizes up to 1 m                                 |
| 10⁶ address bits, screen columns, gear radii, friction             | the page hung                                                         | every property has a least and a greatest value (`range.js`), and it says so when it is met |
| Very strong friction or springs                                    | "The motion blew up"                                                  | the step follows the fastest rate in the machine (`stiff.ts`, spectral radius by Gelfand)   |
| Copper sheet at 1000 m/s                                           | 1.1 s a picture                                                       | 39 ms, and the sheet's clock slows with it                                                  |
| NaN in a crank's panel, "Infinity times over", ⟨E⟩ of an empty box | shown                                                                 | not shown                                                                                   |

Checks with known answers:

- A pendulum in very strong friction follows tan(θ/2) = tan(θ₀/2) e^(−mglt/b). For b = 10⁴ N·m·s after 2 s: 0.997527777, exact 0.997527499. (The formula leaves out the inertia.)
- 1 kg on 10⁶ N/m: energy off by 1 part in 10⁴ after 2 s. With 4000 steps a second it was 1 part in 40; the page takes 12 000 now.
- Bounce typed and measured: 0.25 → 0.246, 0.5 → 0.497, 0.8 → 0.799, 1 → 1.000.

What the merger is and is not: up to the last stable orbit the holes follow the first post-Newtonian correction and the push back of the waves. The last plunge is led along a smooth path, a picture and not a solution. The energy that leaves is a fit to full solutions for holes without spin (Jiménez-Forteza and others, 2017). The balance after GW150914 is 3 % of E₀, and 25 % for the smaller pair, whose E₀ is small.

## Look

- **Light and dark**, one button for the builder and the levels. The cart keeps its ink drawing: white on black in dark. Colours that mean something (light, stars, wires' glow) stay what they are.
- **Graphs after 3Blue1Brown's Manim**: black ground, its colours, thin axes, thick lines, a glow at the newest reading, numbers on discs. The light mode has darker steps of the same colours. Neighbouring lines were checked for colour-blind readers in both.
- It costs nothing measurable. Work a picture, old, light, dark: exam cart 2.5–2.7, 2.6–2.9, 2.6 ms; a spring and its graphs 0.73, 0.58, 0.6 ms.

## Not done, not tested

- On a phone the page is the desktop page made small. It has no layout of its own.
- Firefox, Safari (whose canvas has no `filter`), a real touch screen and a 10-minute run were not tested.
- The film of the cart being built still shows the light look.
- Undo for Clear, recent parts, a filter of parts that fit, and the atlas's ideas for new pictures: not started.

## To run

`check-graphs` (36), `check-parts` (72), `check-maker` (5258), `check-pc16` (2117), `check-stuff` (163), `check-precise` (5), `check-robots`, `check-robots-body`, `check-burn`, `check-clear` (268 pairs); in `scale-levels/sandbox/`: `check-elements`, `check-saves` (136), `check-molecules` (8).
