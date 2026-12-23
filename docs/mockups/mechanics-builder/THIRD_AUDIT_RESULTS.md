# Third audit: what was done

Run on 22 December 2026, on top of commit `f70eb97c`. "Audit harness" is the package's own `audit_educational.cjs`; on `f70eb97c` it gave 3 right and 8 wrong, now 11 right. The other scripts are in this repository.

| Task                                         | Expected                                        | Now                                                                                                                   | How it was tested                                                                      |
| -------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Q-X-TRUNCATED, Q-X-NONCANONICAL              | refused, nothing changed                        | refused: "its points do not lie along its box"                                                                        | ran: audit harness, `check-saves.mjs`                                                  |
| Q-DX-SCALED                                  | refused, nothing changed                        | refused: "its cells do not fill its box"                                                                              | ran: both                                                                              |
| Q-WAVE-NAN                                   | refused, nothing changed                        | refused, in every level's lists, infinite numbers too                                                                 | ran: both                                                                              |
| Q-VERSION                                    | missing, or a whole number from 1 to the newest | text, null, true, −1, 0, ½ and 2 are refused, in level files and system files                                         | ran: `check-saves.mjs`; `"1"` for a system file in the page                            |
| Q-CHECKPOINT-CONTROL                         | goes on as if never saved                       | 50 steps end in the same bits, saved on the way or not                                                                | ran: `check-saves.mjs`                                                                 |
| G-WINDOW                                     | mean ¾, rms √(7/12), from ½ to 1                | the same to 10⁻¹²                                                                                                     | ran: `check-graphs.mjs`; the page passes its window                                    |
| G-NO-COVERAGE, G-DUPLICATE-TIME, G-NONFINITE | no mean, rms or frequency                       | none                                                                                                                  | ran: audit harness, `check-graphs.mjs`                                                 |
| G-GAP-FREQUENCY                              | none from two rises with a gap between          | none                                                                                                                  | ran: `check-graphs.mjs`                                                                |
| G-RESUME-EXACT                               | 1, –, 3, 4, 5                                   | the same                                                                                                              | ran: audit harness, `check-graphs.mjs`                                                 |
| G-FIRST-SAMPLE                               | nothing before the first reading                | nothing                                                                                                               | ran: `check-graphs.mjs`                                                                |
| G-CONTROL-LINEAR, G-RESAMPLE-CONTROL         | as before                                       | as before                                                                                                             | ran: both                                                                              |
| G-VELOCITY                                   | 0.001 m/s at 10⁹ m                              | 0.001, by formula instead of a difference                                                                             | ran: `check-graphs.mjs`                                                                |
| G-SESSION                                    | a refused file changes nothing                  | time, motion, voltages, graphs, play, choice and undo come back the same                                              | ran in the page: spring, RC filter, rover, exam cart, with an early and a late failure |
| P-REFERENCE                                  | matched figures                                 | below                                                                                                                 | ran                                                                                    |
| UI-REFERENCE                                 | 1280 × 720, keys and touch                      | height of the graphs by arrows, mouse and touch; parts placed by Enter, and by a tap on the shelf and one on the page | ran, with simulated touch in Chrome                                                    |

## Speed

One laptop (Core i7-1185G7, Iris Xe), headless Chrome with the real graphics chip, 1280 × 720, 5 s each, on a 60 Hz clock. "Before" is `7d17f73b`, the last version without graphs. Work is the time spent in our own frame; 16.7 ms is all there is.

| Scene           | Probes | p50 / p95 / p99 (ms) | slowest 1 % | over 33 ms | work (ms) | simulated s per s |
| --------------- | ------ | -------------------- | ----------- | ---------- | --------- | ----------------- |
| Exam cart       | before | 16.7 / 16.9 / 17.0   | 58.8 fps    | 0          | 5.3       | 1.00              |
|                 | 0      | 16.7 / 16.9 / 17.1   | 58.4 fps    | 0          | 5.5       | 1.00              |
|                 | 1      | 16.7 / 16.9 / 17.0   | 58.8 fps    | 0          | 6.1       | 1.00              |
|                 | 8      | 16.7 / 16.9 / 17.0   | 58.8 fps    | 0          | 8.2       | 1.00              |
| Triple pendulum | before | 16.6 / 16.9 / 17.0   | 58.0 fps    | 0          | 0.8       | 1.00              |
|                 | 0      | 16.7 / 16.9 / 17.0   | 58.8 fps    | 0          | 0.8       | 1.00              |
|                 | 8      | 16.7 / 16.9 / 17.0   | 58.8 fps    | 0          | 2.5       | 1.00              |

"Four ways to make power" was measured before the last saving in the graphs: 4.1 ms before, 4.2 with no probes, 7.2 with 8, no late frame. The pages used 70 to 130 MB. These are figures of one computer, not a promise for others.

## Found on the way

- "One of every kind" (Nucleus) put its neutrinos and its photon down without momentum. Something without mass cannot stand still, so their speed came out as 0/0 and they vanished. They now fly at the speed of light.
- The README gave the energy factor ¼ of pulleys and gears as if it were their inertia. The engine was right (I = ½mr²).

## Limits

- Bars and robots are read at their own steps, and lie on straight lines between; the list and the CSV say so.
- Mean and rms are exact for the straight lines between readings. For a curve they are off by its bend: 10⁻⁶ of the value for a sine read 1700 times a period.
- A part cannot be dragged off the shelf by touch, since that scrolls the shelf. Two taps place it.
- Not tested: a real touch screen, Safari, Firefox, a screen reader, hours of running.
