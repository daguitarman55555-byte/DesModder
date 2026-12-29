# Faster Math

How the `faster-math` plugin makes Desmos's own calculations quicker and more
accurate, what it covers, and what comes next. Asked for by Rafael on
2026-12-29.

## What he decided

- Only shortcuts that are exact, apart from ordinary rounding.
- Someone without the extension may see the slow graph, or undefined for a
  huge number. Saved equations are never changed.
- Huge numbers (to 10^(300!)) in rows first, not on the axes, shown like
  `3.1415926536×10^{300^{300}}`.
- Order after sums: lists, implicit equations, 3D, ordinary curves.
- His aim is under a nanosecond a process and 10,000× everywhere. That is not
  reachable as such: a nanosecond is about four steps of a processor, less than
  one sine. It is reached, and passed, only where the work itself can be
  avoided, as in the table below.

## How it works

Desmos compiles every function to JavaScript text, for curves, single values
and derivatives alike. One replacement sends that text through
`optimizeLoops`. A Σ or Π always compiles to a loop of one fixed shape; where
its terms are understood, a function that finds the total another way goes in
front. The original loop stays below it, and runs whenever the shortcut does
not answer with a finite number. Any loop not understood is left alone.

| Terms                             | What replaces adding them one by one        |
| --------------------------------- | ------------------------------------------- |
| r^i                               | the closed formula, accurate next to r = 1  |
| powers, factorials, binomials     | each term from the last, in double-double   |
| the same, once the rest is dust   | stops when the tail is provably below 2^-56 |
| sin(ai+b), cos(ai+b)              | a rotation, set right every 16 terms        |
| nothing but i (Σ 1/i², Π(1−1/i²)) | a running total kept between calls          |
| a part that does not change       | worked out once, before the loop            |

## Measured

One evaluation, in Node, 2026-12-29:

| Sum               | 1,000 terms    | 100,000 terms   |
| ----------------- | -------------- | --------------- |
| sin^i(x) cos^i(x) | 21.9 µs → 0.12 | 1,706 µs → 0.09 |
| 1/i²              | 0.82 µs → 0.05 | 79.5 µs → 0.05  |
| x^i/i³            | 20.7 µs → 1.5  | 1,627 µs → 1.9  |
| sin(ix)/i         | 8.6 µs → 3.1   | 828 µs → 307    |
| 1/(i+x²)          | no shortcut    | no shortcut     |

Drawing y = Σ sin^i(x) cos^i(x), i = 1 to x, over 0…1000 in Desmos: over 5 s
(stopped there) without it, 0.26 s with it, where y = x took 0.20 s in the
same test.

## Lists

A list of curves was worked out, sent to the page and drawn one curve at a
time, with a fresh function compiled for each. Now:

1. The formula is compiled once, with the place in the list as an argument.
   Whatever depends only on the place is worked out once for each curve.
2. A curve that is a straight line is recognised from its formula, so only
   its two ends are worked out. The first two are still drawn by Desmos's own
   code, and the rest are made directly only if ours match those exactly.
3. The worker sends all the numbers as single blocks, not an object a curve.
4. The page compiles a curve's function only if it is traced, and draws
   opaque lines 64 to a stroke. See-through lines still go one at a time,
   since they must darken where they cross.
5. Building any curve point by point remembers where the last points lie on
   the screen instead of working it out up to five times.

The limit is 1,000,000 numbers a list, up from 10,000. Past that Desmos's own
message shows. A graph with a longer list shows that message to someone
without the extension.

A field of arrows drawn by Desmos itself, `(X+12tU/n, Y+12tV/n)`, moving its
slider without stopping, in headless Chrome on an RTX 5080:

| Arrows | Updates a second before | After                                 |
| ------ | ----------------------- | ------------------------------------- |
| 900    | 13                      | 46                                    |
| 10,000 | 1.0                     | 22 to 24                              |
| 40,000 | not allowed             | 6.5 to 8.5, page still at 60 a second |

Checked against untouched Desmos on 600 lists (60 formulas, five styles,
degrees and radians): 588 are the same to the last digit, 12 differ in the
16th digit, in sums that take a shortcut.

## Not covered yet

- Terms that need every one of them: 1/(i+x²), x^(i²), a condition in a term.
- A sum inside a sum: the inner one is improved, the outer one is not.
- Integrals, implicit equations, 3D and huge numbers: nothing yet.
- Lists of curves that are not straight lines gain much less: 300 sines went
  from 294 to 238 ms a step.
