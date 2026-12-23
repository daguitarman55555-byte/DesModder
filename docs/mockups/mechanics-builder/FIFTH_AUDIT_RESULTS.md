# Fifth review: what was done

Run on 23 December 2026. Baseline: `a24246c3`. Candidate: the commit that adds this file. The review's `graph_edges.cjs`: 3 right and 4 wrong before, 7 right now. Its `previous_acceptance.cjs` (11) and `fourth_edges.cjs` (9) are right before and after. `phase.cjs`: the 48 command streams are the same as those of its reference.

## What was wrong, and is not any more

| Finding                                  | Before                                                          | Now                                                                                  |
| ---------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| G-CACHE-CLIPPED-BLOCK, G-CACHE-RING-CLIP | a spike just after the time shown was drawn at its edge         | only what lies in the time shown is drawn                                            |
| G-XY-GAP-BRIDGE                          | one probe against another: a line went across a missing reading | broken there; at rest every reading is drawn, not one in several                     |
| G-XY-JOINT-MARKER                        | the dot could be at no place at all                             | at the last time both were read, or no dot                                           |
| Axes                                     | taking a probe off moved the axes to other probes               | they stay with their probes; when one of the two goes, it says what is drawn instead |
| The run before                           | thinned to every third reading: gaps and spikes could be lost   | of each stretch its lowest, highest and any gap are kept                             |
| Numbers at rest                          | up to 8 pictures old when paused                                | all worked out anew for the picture at rest                                          |

## Speed

The review's patch speeds up the line of a phase plot. In the page that line was not what took the time: with a full minute of readings it was the mean, effective value and frequency, from 172 800 readings for each probe. Their integrals over each 8 readings are now kept. They agree with the sums over every reading to 1 part in 10¹¹ (120 random records, with gaps).

"A spring and its graphs", 8 probes, the full 60 s shown, 1280×720, 4 s each, before-now-now-before, headless Chrome with the graphics card on, i7-1185G7. Work a picture, in ms:

| Shown                     | Average before | Average now | p95 before | p95 now  |
| ------------------------- | -------------- | ----------- | ---------- | -------- |
| over time                 | 6.98, 6.46     | 4.07, 3.94  | 15.9, 15.1 | 7.9, 7.8 |
| one against the other     | 5.23, 5.19     | 2.55, 2.47  | 13.3, 13.0 | 4.9, 4.6 |
| paused (an earlier build) | 4.64, 3.99     | 0.60, 0.59  | 11.0, 9.4  | 0.8, 0.8 |

At rest nothing is drawn again until something changes. Saving 180 000 readings of 8 probes: the longest wait between pictures was 305 ms and is 114 ms, and saving takes 0.5 s instead of 0.3 s.

**Atwood's slow picture.** One picture in 45 s took 33 ms: the one in which a block lands or its rope goes slack. It comes once for each such event and not at random. (Corrected in `SIXTH_AUDIT_RESULTS.md`: almost all of it was Desmos drawing again what had not changed, not compiling. That is mended.)

## New

Cursors; Step; "Are the steps small enough?"; energy put in and energy balance error as things to measure; the number of each line on the line itself; probes at one place under one mark.

For 1 kg on 10⁴ N/m the step check gives 4.81 µm and 483 µm/s after 4 s. The exact motion says the same.

## Not done

- **RC overlay.** A formula for one circuit only. A general one would solve any linear circuit exactly.
- **Undo for Clear, recent parts, a filter of parts that fit.** Not started.
- **Travel between levels.** The review asks for a design only.
- Firefox, Safari, a real touch screen and a 10-minute run were not tested.

## To run

`node check-graphs.mjs` (36), `check-parts` (72), `check-stuff` (163), `check-precise` (5), `check-robots`, `check-robots-body`, `check-clear` (268 pairs).
