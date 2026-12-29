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

## Not covered yet

- Terms that need every one of them: 1/(i+x²), x^(i²), a condition in a term.
- A sum inside a sum: the inner one is improved, the outer one is not.
- Lists, integrals, implicit equations, 3D and huge numbers: nothing yet.
