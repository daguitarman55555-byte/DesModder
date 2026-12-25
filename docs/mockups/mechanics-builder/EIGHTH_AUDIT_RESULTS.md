# Eighth review: what was done

Run on 25 December 2026. Before: `3b9c9902`. After: the commit that adds this file.

## What the review found

All of its findings were real. Its own scripts were run before and after.

| Finding                                                   | Before                       | Now                                                                                                                                                                     |
| --------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0: `2*10-3` typed as arithmetic                          | 0.002                        | 17. Only the sign for "times" is rewritten; the grammar for arithmetic does the rest. `2e-3` and `2×10^-3` are still 0.002                                              |
| P0: a 700 Hz tone read 1901 times a second                | 324.0 Hz                     | 700.0000 Hz, amplitude 1.0000. Even readings are kept as they are and turned by Bluestein's transform, for any number of them. The graph says up to which X it can tell |
| P1: a cart that could touch something, but does not       | 0.256 % of its energy in 2 s | 3.3×10⁻⁶ and 10⁻⁸ in the reviewer's two cases. The rate is that of the machine without its contacts                                                                     |
| P1: the curve and the numbered lines have two amplitudes  | 0.337 and 0.746 for 1        | one scale for both                                                                                                                                                      |
| P1: the circuit is ahead when the machine stops in a step | up to one step               | the machine finishes that step first; the circuit is not moved on twice                                                                                                 |
| P1: a rate that could not be found counted as none        | NaN became the usual rate    | the clock stops before the first step and the page says why. The rate is looked at again while nothing touches                                                          |
| P1: `1e308 km` in a box of metres                         | Infinity                     | refused; the old value stays                                                                                                                                            |
| P2: a cut through a place that is no angle                | missed when it goes by fast  | the rule for a full turn is for angles only                                                                                                                             |
| P2: a plunge drawn in ten steps or in one                 | 0.081 rad apart half way     | the angle is integrated exactly                                                                                                                                         |

The seventh report said "bit for bit" where 10⁻⁹ m was tried; it now says what was tried.

The review's `regression.cjs` still marks 2 of its 17 lines: it reads one line of the spectrum an eighth to a quarter of a line beside a tone. There a Hann window shows less than the whole amplitude, by its own shape. The peak that the page reports is 1.0000.

## Also new since that zip

- **Rods and springs are solid** (`engine.ts`, `contact.ts`). Balls and bobs of other machines bounce off them along their whole length. `check-machines.mjs` counts the energy.
- `check-crowd.mjs` found a fault in that before it was finished: a bob that began inside the end of another rod was thrown out of its side, with 114 J from nowhere. What begins inside now has to come out first.
- **What is pasted lies in a free place**, the nearest there is (`Arrange.clear`; `check-paste.cjs`).
- **The vacuum chamber is taken apart** (`vacuum.js`, `check-vacuum.cjs`). See the README, "Beams are parts".
- **A 3D workshop** for parts of one's own and CAD files (`../workshop-3d/`).

## Not done, and why

- WebAssembly, a worker for the spectrum, one ledger of energy for each machine, an overlay for grip and slip: proposals, not faults. They wait for Rafael.
- A machine and a circuit in one step that can be taken back as a whole: the clock is right now, but a step that is refused half way is finished, not undone.
- Timing with the window in front, and on the reviewer's laptop: not done here.
