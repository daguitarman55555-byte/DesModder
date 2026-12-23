# Fourth audit: what was done

Run on 22 and 23 December 2026. Baseline: `eaddbca0`. Candidate: the commit that adds this file. "Audit harness" is the package's `fourth_edges.cjs`: 3 right and 6 wrong before, 9 right now. Its `previous_acceptance.cjs` gave 11 of 11 before and after.

## The six findings

| Case                 | Before                                                  | Now                                                                                                    |
| -------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Q-LEDGER-SUM         | a whole particle plus half of one absorbed was opened   | refused, nothing changed                                                                               |
| Q-HISTORY-SUM        | shares of 1.5 after a measurement were opened           | refused, nothing changed                                                                               |
| Q-CLOCK-OWE          | whole steps still owed moved the clock on opening       | refused: what is owed must be less than one step; and no level's clock may move while a file is opened |
| Q-CLOCK-LEFT         | −1 steps left out was opened                            | refused: a whole number, 0 or more                                                                     |
| G-COVERAGE-REQUESTED | "all of it" when a third of the shown time had readings | the share is of the time shown: "read for 33 % of the time shown"                                      |
| G-LATEST-WINDOW      | "now" could be a reading outside the picture            | the last reading inside it, with its time when that is not now: "at 5 s"                               |

The two graph cases were questions of meaning, and this is the meaning chosen. The means and extremes were right and are the same as before.

**Tolerance.** Wave and absorbed shares may add up to 1 + 10⁻⁶; an honest run stays far below that.

**Older files.** Before files had a version, a measurement could leave the counters of the wave before it. Such a file still opens: its wave is kept and its counters start anew. A file with a version gets no such pass.

## Speed: what was slow

1. **One very long formula.** The exam cart's energy is a sum of 26 000 characters. A browser never makes a function that long fast: 68 µs each time. It is now added up in short pieces, term after term in the same order: 1.7 µs.
2. **Energy worked out four times a step** for the probes H, T and V. Now once for each.
3. **Every reading walked through for every line, every picture.** The lowest and highest of every 8 readings are kept, so a line passes through the same extremes on every half pixel.
4. **All numbers beside the graphs worked out in one picture**, seven times a second. That was the peak. Now one probe a picture.
5. The air's pressure sweeps no longer work out the same outflow 24 times, and the water's picture keeps its memory.

No feature, step, reading or tolerance was given up.

## Speed: before and after

Core i7-1185G7, Iris Xe, Windows 11, plugged in, "High performance". Chrome/131.0.6778.264, headless with the real graphics chip, 1280 × 720, 60 Hz clock. Nothing else was run on purpose. Each figure is 3 runs of 20 s after warm-up, before and now in turn. Work is the time in our own frame, in ms; a late frame came after more than 33.4 ms.

| Scene                                    | Probes | mean before → now | p95        | p99        | late frames | simulated s per s |
| ---------------------------------------- | ------ | ----------------- | ---------- | ---------- | ----------- | ----------------- |
| A spring and its graphs                  | 8      | 3.83 → 1.91       | 13.2 → 4.1 | 13.8 → 4.6 | 0 → 0       | 1.000 → 1.000     |
| Double pendulum (chaotic)                | 8      | 2.71 → 1.81       | 7.8 → 3.4  | 8.2 → 3.7  | 0 → 0       | 1.000 → 1.000     |
| Triple pendulum                          | 8      | 2.73 → 1.85       | 7.8 → 3.4  | 8.2 → 3.7  | 1 → 0       | 0.989 → 1.000     |
| An oscilloscope on a filter              | 8      | 2.31 → 1.81       | 5.3 → 3.3  | 5.6 → 3.7  | 0 → 0       | 1.000 → 1.000     |
| Atwood machine with a pendulum (sheet 1) | 8      | 4.32 → 3.24       | 9.7 → 4.8  | 10.1 → 5.9 | 1 → 3       | 1.000 → 1.000     |
| Cart in a bowl (final exam)              | 0      | 4.64 → 4.24       | 5.4 → 4.8  | 6.9 → 6.1  | 0 → 0       | 1.000 → 1.000     |
| Cart in a bowl (final exam)              | 8      | 6.03 → 5.07       | 9.9 → 6.3  | 11.4 → 8.4 | 0 → 0       | 1.000 → 1.000     |

With no probes, from an earlier run. The graphs changed once more after it (point 4), which these do not use:

| Scene                                    | Probes | mean before → now | p95       | p99       | late frames | simulated s per s |
| ---------------------------------------- | ------ | ----------------- | --------- | --------- | ----------- | ----------------- |
| A spring and its graphs                  | 0      | 0.54 → 0.52       | 0.7 → 0.7 | 0.9 → 0.9 | 0 → 0       | 1.000 → 1.000     |
| Double pendulum (chaotic)                | 0      | 0.58 → 0.58       | 0.7 → 0.8 | 0.9 → 0.9 | 1 → 0       | 0.990 → 1.000     |
| Triple pendulum                          | 0      | 0.62 → 0.62       | 0.8 → 0.8 | 0.9 → 0.9 | 0 → 0       | 1.000 → 1.000     |
| An oscilloscope on a filter              | 0      | 0.68 → 0.69       | 0.9 → 0.9 | 1.1 → 1.2 | 0 → 0       | 1.000 → 1.000     |
| Atwood machine with a pendulum (sheet 1) | 0      | 1.99 → 1.86       | 2.4 → 2.4 | 3.3 → 3.4 | 0 → 0       | 1.000 → 1.000     |

- **The peaks fell most**: with 8 probes, p95 went from 5 to 13 ms down to 3 to 6 ms.
- **Small scenes without probes are as they were.** They took about half a millisecond and still do.
- **The Atwood machine is not better in its worst frame**: 33 ms before, 35 ms now, and 3 late frames of 3 382 against 1 of 3 396. It is there without probes too. Not looked into further.
- The headless clock gave about 57 frames a second to both versions, so these runs compare work, not the frame rate on a screen.

**Ten minutes** of the exam cart with 8 probes, memory after a forced clean-up:

| Minute | memory (MB) | work p50 / p95 / p99 (ms) | late | simulated s per s |
| ------ | ----------- | ------------------------- | ---- | ----------------- |
| 0      | 23.4        | –                         | –    | –                 |
| 1      | 25.3        | 5.3 / 6.3 / 8             | 0    | 0.9999            |
| 2      | 19.3        | 5.2 / 6.1 / 7.5           | 0    | 0.9998            |
| 3      | 19.3        | 5.2 / 6.1 / 7.4           | 0    | 1.0002            |
| 4      | 18.9        | 5.3 / 6.1 / 7             | 0    | 0.9999            |
| 5      | 19.3        | 5.3 / 6.1 / 7.3           | 0    | 0.9999            |
| 6      | 18.9        | 5.2 / 6.1 / 6.8           | 0    | 0.9998            |
| 7      | 19          | 5.2 / 6.1 / 7             | 0    | 0.9999            |
| 8      | 19          | 5.2 / 6 / 6.8             | 0    | 1                 |
| 9      | 19.2        | 5.2 / 6.1 / 6.7           | 0    | 0.9998            |
| 10     | 19.2        | 5.2 / 6 / 6.7             | 0    | 0.9999            |

## Is anything different?

- **The same bits.** 240 frames in both versions, with up to 8 probes: positions, speeds, energies, voltages, the air's books and every reading in the CSV. Nine scenes: exam cart, triple pendulum, spring, oscilloscope, heated air, wind and battery, Atwood machine, rope and pulleys, rover. The rover had no probes.
- **One scene cannot be compared**: "Four ways to make power" differs from itself between two runs of the same version, as it did before. Its numbers were close, not equal.
- **The rover** repeats to the last bit only while the computer has nothing else to do, in either version: its robots get a fixed time in each frame. When quiet, 8 of 8 runs were the same.
- **The lines**: 20 random ones, with gaps and past the end of the memory, drawn as if from every reading (`check-graphs.mjs`).

## Commands

- `node fourth_edges.cjs <mockups>`: 9 of 9. `node previous_acceptance.cjs <mockups>`: 11 of 11.
- In `mechanics-builder`: `node check-graphs.mjs` 25 right, `check-parts` 72, `check-stuff` 163 materials, `check-maker` 5258, `check-pc16` 2117, `check-precise` 5; `check-burn` and `check-robots` finish without a fault.
- In `scale-levels/sandbox`: `node check-saves.mjs` 136 right.
- In the page: all 87 builder examples; all 129 level examples (945 saved levels), none refused and no clock moved on opening; refused files in 4 scenes leave the session as it was.

The scripts that drive the page and the timings are not in the repository.

## Not tested, and open

1. Safari, Firefox and a real touch screen. Touch was simulated in Chrome.
2. Other computers. These are one laptop's figures.
3. The rare long frame of the Atwood machine.
4. When four browsers ran at once, the exam cart took 0.8 s to load, over the 0.7 s limit of our own sweep. Alone it takes 0.15 to 0.17 s, as before.

**Push?** Recommended: the four strict findings are closed and nothing measured got worse apart from point 3. Nothing is pushed until the owner says so.

## Raw output of the audit harness

Before:

```jsonl
{"id":"G-RANDOM-CLIP-GAPS","pass":true,"actual":{"observed":400,"fail":0,"worst":4.440892098500626e-16},"expected":{"fail":0}}
{"id":"G-COVERAGE-REQUESTED","pass":false,"actual":{"part":1,"mean":3},"expected":{"requestedWindowFraction":0.3333333333333333,"mean":3,"note":"either show full requested coverage or distinctly label within stored horizon"}}
{"id":"G-LATEST-WINDOW","pass":false,"actual":{"now":1,"min":0,"max":0.5,"mean":0.25},"expected":{"latest":"should identify timestamp, not suggest 1 occurs in [0,.5]","min":0,"max":0.5,"mean":0.25}}
{"id":"Q-LEDGER-SUM","pass":false,"actual":{"error":null,"preserved":false,"norm":1.0000000000000002,"absM":0.5,"conditionalTotal":1.5000000000000002,"owe":0,"left":0,"t":0},"expected":{"rejectAndPreserve":true,"reason":"unit norm plus absorption .5 cannot represent one ensemble"}}
{"id":"Q-CLOCK-OWE","pass":false,"actual":{"error":null,"preserved":false,"norm":1.0000000000000018,"absM":0,"conditionalTotal":1.0000000000000018,"owe":0,"left":0,"t":0.02},"expected":{"rejectAndPreserve":true,"reason":"whole owed steps violate fractional remainder invariant and must not advance on open"}}
{"id":"Q-CLOCK-LEFT","pass":false,"actual":{"error":null,"preserved":false,"norm":1.0000000000000002,"absM":0,"conditionalTotal":1.0000000000000002,"owe":0,"left":-1,"t":0},"expected":{"rejectAndPreserve":true,"reason":"cumulative omitted steps cannot be negative"}}
{"id":"Q-ABSORPTION-CONTROL","pass":true,"actual":{"err":null,"norm":0.7500000000000003,"absM":0.25,"total":1.0000000000000004},"expected":{"norm":0.75,"absM":0.25,"total":1}}
{"id":"Q-MEASUREMENT-CONTROL","pass":true,"actual":{"err":null,"history":1,"ledger":{"w":0.7500000000000007,"L":0,"R":0,"M":0.25,"other":-3.330669073875471e-16,"times":1}},"expected":{"history":1}}
{"id":"Q-HISTORY-SUM","pass":false,"actual":{"err":null,"preserved":false,"history":1.5000000000000004},"expected":{"rejectAndPreserve":true}}
{"pass":3,"fail":6,"total":9,"classification":"G-COVERAGE-REQUESTED and G-LATEST-WINDOW are UI semantics investigations; four Q failures are strict gates."}
```

After:

```jsonl
{"id":"G-RANDOM-CLIP-GAPS","pass":true,"actual":{"observed":400,"fail":0,"worst":4.440892098500626e-16},"expected":{"fail":0}}
{"id":"G-COVERAGE-REQUESTED","pass":true,"actual":{"part":0.3333333333333333,"mean":3},"expected":{"requestedWindowFraction":0.3333333333333333,"mean":3,"note":"either show full requested coverage or distinctly label within stored horizon"}}
{"id":"G-LATEST-WINDOW","pass":true,"actual":{"now":0,"min":0,"max":0.5,"mean":0.25},"expected":{"latest":"should identify timestamp, not suggest 1 occurs in [0,.5]","min":0,"max":0.5,"mean":0.25}}
{"id":"Q-LEDGER-SUM","pass":true,"actual":{"error":"its wave and what was absorbed are more than one particle","preserved":true,"norm":1.0000000000000002,"absM":0,"conditionalTotal":1.0000000000000002,"owe":0,"left":0,"t":0},"expected":{"rejectAndPreserve":true,"reason":"unit norm plus absorption .5 cannot represent one ensemble"}}
{"id":"Q-CLOCK-OWE","pass":true,"actual":{"error":"its clock is damaged","preserved":true,"norm":1.0000000000000002,"absM":0,"conditionalTotal":1.0000000000000002,"owe":0,"left":0,"t":0},"expected":{"rejectAndPreserve":true,"reason":"whole owed steps violate fractional remainder invariant and must not advance on open"}}
{"id":"Q-CLOCK-LEFT","pass":true,"actual":{"error":"its clock is damaged","preserved":true,"norm":1.0000000000000002,"absM":0,"conditionalTotal":1.0000000000000002,"owe":0,"left":0,"t":0},"expected":{"rejectAndPreserve":true,"reason":"cumulative omitted steps cannot be negative"}}
{"id":"Q-ABSORPTION-CONTROL","pass":true,"actual":{"err":null,"norm":0.7500000000000003,"absM":0.25,"total":1.0000000000000004},"expected":{"norm":0.75,"absM":0.25,"total":1}}
{"id":"Q-MEASUREMENT-CONTROL","pass":true,"actual":{"err":null,"history":1,"ledger":{"w":0.7500000000000007,"L":0,"R":0,"M":0.25,"other":-3.330669073875471e-16,"times":1}},"expected":{"history":1}}
{"id":"Q-HISTORY-SUM","pass":true,"actual":{"err":"its measurements add up to more than one particle","preserved":true,"history":1},"expected":{"rejectAndPreserve":true}}
{"pass":9,"fail":0,"total":9,"classification":"G-COVERAGE-REQUESTED and G-LATEST-WINDOW are UI semantics investigations; four Q failures are strict gates."}
```
