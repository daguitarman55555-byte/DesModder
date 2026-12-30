# Faster Math

How the `faster-math` plugin makes Desmos's own calculations quicker and more
accurate, what it covers, and what comes next. Asked for by Rafael on
2026-12-29.

## What he decided

- Only shortcuts that are exact, apart from ordinary rounding.
- Someone without the extension may see the slow graph, or undefined for a huge
  number. Saved equations are never changed.
- Huge numbers (to 10^(300!)) in rows first, not on the axes, shown like
  `3.1415926536×10^{300^{300}}`.
- Order after sums: lists, implicit equations, 3D, ordinary curves (all built),
  then huge numbers in rows.
- His aim is under a nanosecond a process and 10,000× everywhere. That is not
  reachable as such: a nanosecond is about four steps of a processor, less than
  one sine. It is reached, and passed, only where the work itself can be
  avoided, as in the table below.

## How it works

Desmos compiles every function to JavaScript text, for curves, single values and
derivatives alike. One replacement sends that text through `optimizeLoops`. A Σ
or Π always compiles to a loop of one fixed shape; where its terms are
understood, a function that finds the total another way goes in front. The
original loop stays below it, and runs whenever the shortcut does not answer
with a finite number. Any loop not understood is left alone.

| Terms                             | What replaces adding them one by one        |
| --------------------------------- | ------------------------------------------- |
| r^i                               | the closed formula, accurate next to r = 1  |
| powers, factorials, binomials     | each term from the last, in double-double   |
| the same, once the rest is dust   | stops when the tail is provably below 2^-56 |
| sin(ai+b), cos(ai+b)              | a rotation, set right every 16 terms        |
| nothing but i (Σ 1/i², Π(1−1/i²)) | a running total kept between calls          |
| a part that does not change       | worked out once, before the loop            |
| smooth terms, 256 or more of them | 16 well-chosen terms for each long block    |
| a smooth part times a wave or ±1  | the two ends of the sum                     |

### Sums without a formula

`smoothSum.ts`. Over m whole numbers in a row there are 16 places and weights
that give the exact total of any polynomial up to degree 31. A term such as
1/(i+x²) is not a polynomial, but how close it is to one is decided by where it
breaks down in the complex plane, here at i = −x². The code finds those points
from the formula, and uses a block only where they are far enough for the error
to be below ordinary rounding. Near one, terms are added one by one. So this is
a proven bound, not a guess from a few samples: a term whose breaks cannot be
listed is refused, since a spike between the places would be missed.

A smooth part times sin, cos or (−1)^i is summed by parts, which leaves only its
two ends. Near a multiple of 2π, where the wave is slow, blocks are used.

Covered: + − × ÷, powers with an exponent free of i, roots, logarithms, and sin,
cos, tan, exp, sinh, cosh, tanh, arctan, arcsin and arccos where what is inside
them settles, as in sin(x/i).

Also taken, by turning them into the above (`splitSum.ts`):

- sin²(ix), and two or three waves multiplied: a sum of single waves.
- mod(i, m), floor(i/m) and ceil(i/m) for whole m to 12: m sums, one for each
  remainder.
- |x − i|, max, min, sign and conditions such as {i > x}: the sum is cut where
  the answer switches.
- Products with smooth factors: the sum of the logarithms, with each factor
  written 1 + r so that nothing is lost when r is small.

Where a term is a difference that nearly cancels, such as √(i²+x²) − i, the 16
terms are worked out with 32 digits (`precise.ts`). Sums under 256 terms with no
better way are left to Desmos.

### Infinity as the last value

`\sum_{n=1}^{\infty}` and `\prod_{n=1}^{\infty}` work wherever a number does,
with x, sliders and functions. Desmos refuses ∞ there; without the extension
such a row shows its message. Blocks grow until what is left is provably below
the last digit. Desmos's own loop is never run, as it would not end.

A total is given only when the sum settles. Σ 1/n, Σ (−1)^n and Π (1 + 1/n) are
undefined, and so is a sum no method takes, such as Σ sin(n²)/n.

Of 41 endless sums and products with a known answer, 34 have a value, all within
1.1·10^-15 of it, and 7 are rightly undefined. A single value takes 1 to 13 ms
the first time.

### Limits

`f(x) = \lim_{h→0} …` defines a function, a limit may go to a letter (`h → x`),
and it may use functions and sliders from other rows. A sum with no formula now
shows its value instead of "Undecided".

## Measured

One evaluation in Node, in µs, 2026-12-29:

| Sum               | 1,000 terms | 100,000 terms |
| ----------------- | ----------- | ------------- |
| sin^i(x) cos^i(x) | 21.9 → 0.12 | 1,706 → 0.09  |
| 1/i²              | 0.82 → 0.05 | 79.5 → 0.05   |
| x^i/i³            | 20.7 → 1.5  | 1,627 → 1.9   |
| 1/(i+x²)          | 0.74 → 0.18 | 73 → 0.77     |
| 1/(i²+x²)         | 0.76 → 0.60 | 74 → 1.4      |
| √(i+x²)/(i+1)     | 2.2 → 0.92  | 215 → 1.7     |
| 1/i^x             | 11.5 → 3.1  | 1,136 → 4.7   |
| ln(i+x²)/i²       | 5.6 → 1.9   | 545 → 3.5     |
| arctan(x/i)       | 3.8 → 1.4   | 388 → 2.3     |
| sin(ix)/i         | 9.3 → 2.0   | 936 → 2.1     |
| (−1)^i/(i+x²)     | 9.7 → 0.52  | 986 → 0.52    |

Tested to 3·10^-15 of the terms' total size, against sums that keep every
rounding error. For sin(ix)/i that is closer than Desmos's own loop, which
rounds each angle.

Three such sums of 100,000 terms on one graph, in Chrome: 10.4 s to appear
without it and 0.62 s with it. Moving their slider gave no updates at all in 2.5
s without it, and 8.4 a second with it.

One step of a slider, 10,000 terms unless it says otherwise, whole curve worked
out in Node, in ms:

| Sum or product                    | Without | With |
| --------------------------------- | ------- | ---- |
| sin(nx)²/(n²+a)                   | 864     | 20   |
| sin(nx) arctan(ax/n)              | 1,056   | 37   |
| xⁿ/(n+a)                          | 1,019   | 7.3  |
| sin(nx) cos(anx)/n                | 2,420   | 240  |
| abs(x−n)/(n²+a)                   | 36      | 9    |
| 1/(1+e^{ax}n)                     | 32      | 4.4  |
| Π(1−x²a/n²)                       | 61      | 35   |
| Π(1−xⁿa), 1,000 factors           | 110     | 19   |
| 100 × 100, one sum inside another | 35      | 31   |

Drawing y = Σ sin^i(x) cos^i(x), i = 1 to x, over 0…1000 in Desmos: over 5 s
(stopped there) without it, 0.26 s with it, where y = x took 0.20 s in the same
test.

## Lists

A list of curves was worked out, sent to the page and drawn one curve at a time,
with a fresh function compiled for each. Now:

1. The formula is compiled once, with the place in the list as an argument.
   Whatever depends only on the place is worked out once for each curve.
2. A curve that is a straight line is recognised from its formula, so only its
   two ends are worked out. The first two are still drawn by Desmos's own code,
   and the rest are made directly only if ours match those exactly.
3. The worker sends all the numbers as single blocks, not an object a curve.
4. The page compiles a curve's function only if it is traced, and draws opaque
   lines 64 to a stroke. See-through lines still go one at a time, since they
   must darken where they cross.
5. Building any curve point by point remembers where the last points lie on the
   screen instead of working it out up to five times.

The limit is 1,000,000 numbers a list, up from 10,000. Past that Desmos's own
message shows. A graph with a longer list shows that message to someone without
the extension.

A field of arrows drawn by Desmos itself, `(X+12tU/n, Y+12tV/n)`, moving its
slider without stopping, in headless Chrome on an RTX 5080:

| Arrows | Updates a second before | After                                 |
| ------ | ----------------------- | ------------------------------------- |
| 900    | 13                      | 46                                    |
| 10,000 | 1.0                     | 22 to 24                              |
| 40,000 | not allowed             | 6.5 to 8.5, page still at 60 a second |

Checked against untouched Desmos on 600 lists (60 formulas, five styles, degrees
and radians): 588 are the same to the last digit, 12 differ in the 16th digit,
in sums that take a shortcut.

## Functions that follow a slider

Desmos writes a slider's value into the text of each function, so every step was
new code that the browser ran in its slowest mode. `compileOnce.ts` takes the
numbers out of the text and hands them over beside it, so one compiled function
serves every step. Collecting a curve's points skips the square roots and the
search for zeros and turns wherever the answer is clear.

Updates a second in Chrome while a slider moves:

| Graph                         | Without | With |
| ----------------------------- | ------- | ---- |
| 100 curves, sin(ax + 0…99)    | 7.2     | 12.8 |
| one list of 300 sines with ax | 2.8     | 6.4  |

220 graphs (37 formulas, three views) are the same as untouched Desmos's to the
last digit.

In a worker, reading `self.anything` is slow. Hooks that run for every point
must read `self.dsm_faster` once and keep it.

## Implicit equations

`x² + y² = 20`, `sin(xy) > a` and the like. Desmos cuts the picture into
squares, cuts again where the function bends or crosses zero, and walks along
the zero line. The same method is used here (`implicitCurves.ts`), with:

- **Each number found once.** Neighbouring squares ask the same questions about
  the side they share. Everything is kept in flat blocks of numbers. With only
  this, all 216 curves compared came out identical to Desmos to the last digit.
- **Squares proven empty are not looked into** (`certainSign.ts`). The formula
  is worked out for a whole square at once: x from 1 to 2 and y from 3 to 5 make
  x·y from 3 to 10. If all of that lies on one side of zero, no curve can be
  there. 38,773 such claims were checked at 60 points each: none was wrong.
- **Four times as many squares at rest.** Desmos stops at 16,384 squares and
  leaves dense curves broken. While a slider moves that limit stays; 0.3 s after
  the last change `index.ts` asks for the cut curves again with 65,536.

Next to a skipped square a curve can have other points than in Desmos. Of the
216 curves, 204 stayed within 0.6 pixels of each other. The 12 others are all
curves Desmos cuts short and this does not.

Milliseconds of work for one slider step, same number of squares:

| Equation                | Desmos | Now  |
| ----------------------- | ------ | ---- |
| `sin(x²+y²) = cos(axy)` | 120.5  | 38.0 |
| `sin(x²+y²) > a−1`      | 111.5  | 30.5 |
| `tan(xy) = a`           | 96.5   | 25.8 |
| `tan(x) = tan(y)+a`     | 65.8   | 14.9 |
| `ln(x²+y²) = sin(ax)`   | 5.1    | 0.7  |
| `(x²+y²−a)³ = x²y³`     | 4.3    | 0.9  |
| `x²+y² = 20+a`          | 2.3    | 1.7  |
| 30 equations together   | 742    | 223  |

In Chrome, picture updates a second while a slider moves (60 is the most):

| Graph                    | Plugin off | On   |
| ------------------------ | ---------- | ---- |
| 50 closed quartic curves | 3.0        | 28.9 |
| `sin(x²+y²) = cos(axy)`  | 11.0       | 22.5 |
| `tan(xy) = a`            | 14.9       | 33.5 |
| `sin(x²+y²) > a−1`       | 15.9       | 39.0 |
| a sum in x and y         | 6.5        | 16.9 |

The first drawing of a dense curve can take longer than in Desmos, because it is
now drawn whole: 173 ms against 117 for `sin(x²+y²) = cos(axy)`, 93 against 68
for `tan(xy) = a`.

![A dense curve, complete at rest](assets/faster-math-implicit.png)

Not helped: logarithmic axes, which go to Desmos's own code. 3D surfaces have
their own section below. `tan(xy) = a` and others that jump still use up all
their squares on the jumps.

## Integrals

`y = ∫₀ˣ f(t) dt`. For every x, Desmos starts again from 0, and gives up after
cutting the way there into 32 pieces. Where f jumps, that leaves errors large
enough for the curve to shake, and the drawing then looks for detail that is not
there.

`keptIntegral.ts` cuts the t line into fixed cells and keeps the area up to each
edge. The value at x is the area up to the last edge before it, plus one short
piece. Each piece has 15 points and a check on its own error; a piece that fails
is halved, down to the width of a jump. Past a pole such as 1/t at 0 the value
is undefined, as there is no area.

Milliseconds of work for one slider step, one curve, in Node:

| ∫ from 0 to x (unless said) | Desmos      | Now  |
| --------------------------- | ----------- | ---- |
| `sin(at)`                   | 16.6        | 3.2  |
| `mod(at, 3)`                | 86          | 3.7  |
| `e^(−at²)`                  | 633         | 2.4  |
| `a/t`, from 1               | 8.8         | 1.3  |
| `floor(at)`                 | 57          | 4.4  |
| `tan(at)`                   | 42.7        | 22.6 |
| `sin(a/t)`                  | over 25,000 | 188  |
| ∫∫ `cos(as²)`               | over 25,000 | 31   |

Updates a second in Chrome while a moves (about 53 to 60 is the most here):

| Graph                                        | Plugin off | On   |
| -------------------------------------------- | ---------- | ---- |
| ∫ `sin(at)`                                  | 53.0       | 53.2 |
| ∫ `mod(at, 3)`                               | 19.6       | 53.4 |
| ∫ `e^(−at²)`                                 | 2.0        | 53.2 |
| ∫ `sin(at)/t`                                | 47.6       | 53.2 |
| ∫ `cos(at²)`, `sign(sin 3at)`, `abs(sin at)` | 4.2        | 59.6 |

Against 22 integrals with a known formula, 20 are within 3·10⁻¹⁴. The other two,
1/√t and a like one, start where f is infinite and are Desmos's own, right to
about 10⁻⁸. Desmos's largest errors in the same test: 1.3 for ∫₂ˣ cos(100t),
0.36 for sign(sin 9t), 0.16 for mod(t, 1). A single value is worked out the same
way: ∫ cos(100t) from 0 to 20 is 0.0093004, where Desmos shows −0.0220766. One
across a pole, as 1/t from −1 to 1, is undefined here; Desmos shows 0.

![Three integrals](assets/faster-math-integrals.png)

**Lists of integrals.** A list such as `∫₀ᴸ sin(at) dt` with L = [1...300] was
slower with the plugin than without until late on 2026-12-29: every value made
its own table of areas. Now all of them share one, and a single integral starts
with eight times wider cells. Milliseconds for one slider step, in Node, 300
values:

| Integral, L = [1...300] | Desmos | Before | Now |
| ----------------------- | ------ | ------ | --- |
| `sin(at)` from 0 to L   | 43     | 78     | 2.6 |
| `e^(−at)` from 0 to L   | 8      | 58     | 2.1 |
| `t²` from 0 to L        | 4.7    | 40     | 1.8 |
| `a/t` from L to 301     | 4.0    | 44     | 1.7 |
| `floor(at)` from 0 to L | 24     | 741    | 7.1 |

In Chrome, 300 integrals answer 144 steps a second instead of 19. Long lists of
short sums had a like fault, since each text with another whole number in it
was compiled on its own (`liftWhole.ts`): 2,000 sums of 30 terms take 35 ms a
step (Desmos 58, before 97).

A list _inside_ the integral, or as its start in a graph, missed the shortcut
altogether, because one function then serves all the curves. It now keeps areas
for each curve in turn:

| Graph, one slider step in ms    | Desmos | Now |
| ------------------------------- | ------ | --- |
| ∫₀ˣ `sin([1...30]at)`           | 6,425  | 48  |
| ∫₀ˣ `e^(−[1...30]at²)`          | 25,600 | 47  |
| ∫ from [1...30] to x, `cos(at)` | 952    | 43  |
| ∫₀ˣ∫₀ᵗ `cos([1...5]s + a)`      | 21,700 | 98  |

Jumps are now looked for directly, with about 55 values of f in place of 1,800.
That takes the graphs of `floor(at)` and `mod(at, 3)` above from 4.4 and 3.7 ms
to about 0.9.

**With x inside.** For `∫₀²⁰ sin(xt) dt` no area can be kept, and Desmos starts
from nothing at every x. Two things help:

- `exactArea.ts`: sums of sin, cos and e^… of a straight line in t, each also
  times a line, and polynomials up to t³ have a formula. It is written around the
  middle of the way, so that it keeps its digits as x nears 0.
- `movingIntegral.ts`: for any other f, the parts that were right for the last x
  are tried first, each with 31 points and a check on its own error. Jumps are
  looked for directly. Where Desmos needs fewer values for the same answer, it
  does the work.

A list inside a Σ, as in `Σ sin(nx)/(n + [1...20]a)`, had missed every shortcut,
for the same reason as the integrals above. One slider step in ms, in Node:

| Graph                                 | Desmos       | Now   |
| ------------------------------------- | ------------ | ----- |
| ∫ `sin(xt + a)`, from 0 to [1...50]   | over 110,000 | 29    |
| ∫₀ˣ `sin([1...30]at)`                 | 6,650        | 11    |
| ∫₀¹ `sin([1...300]at)`, single values | 51           | 4.9   |
| Σ of 1,000 `sin(nx)/(n + [1...20]a)`  | 17,100       | 2,190 |

Values of f for each x: `sin(xt)` to 20 took 2,249 and takes 293 without the
formula; `cos(3t − x sin t)` 437 and 79. About 156,000 values of random integrals
with x inside were checked against a much finer sum. Desmos was off in 1.1%. One
formula was off here, five values of it, in the 11th digit: a jump of 2 riding on
two thousand million. Desmos's error there is five times larger.

![Bessel functions as integrals](assets/faster-math-moving-integrals.png)

**To infinity, and from a pole.** Desmos folds ∞ to 1 and halves from there, but
for a wave there is always another one to come.

- `endlessWave.ts`: the half waves of `cos(xt)/(1 + t²)` have areas whose signs
  turn, and such a sum is known to 15 digits from 22 of them. It is worked out
  with 18 as well, and used only if the two agree and the wave dies out.
- `roughEnds.ts`: next to an end like that of √t or t^(−0.7), places are taken
  ever closer to it, down to 10⁻³⁰⁵ of the way.
- `exactArea.ts` also has the formula for one power of a line: √t, t^x, 1/t.

| Graph                         | Desmos, ms a step | Now | Desmos off by | Now     |
| ----------------------------- | ----------------- | --- | ------------- | ------- |
| ∫₀^∞ `cos(xt)/(1 + at²)`      | 11,400            | 37  | up to 9·10⁻³  | 4·10⁻¹⁶ |
| ∫₀^∞ `e^(−t) sin(axt)`        | 710               | 41  | 5·10⁻⁸        | 2·10⁻¹⁶ |
| ∫₀^∞ `t^(x−1) e^(−at)`, x < 1 | 49                | 33  | 2·10⁻²        | 2·10⁻¹⁵ |
| ∫₀¹ `t^(a + x²)`              | 11.2              | 0.4 | –             | formula |

`∫₀^∞ sin(xt)/t dt` was undefined and is ±π/2.

![The gamma function, a wave to infinity, and sin(xt)/t](assets/faster-math-endless-integrals.png)

![Integrals of steps, and a sum of sin(n²x)/n²](assets/faster-math-known-jumps.png)

**Jumps at known places** (`kinks.ts`). floor, ceil, round, mod, abs, sign and
conditions of a line in t jump or bend where the line says so. The integral is
cut there, and each part needs only seven points. Before, 10% of 18,000
integrals of two floors had missed a thin step (Desmos: 31%).

**Waves with n² inside** (`curvedWave` in `pieces.ts`). The step from one angle to
the next is itself a wave, so a sine is worked out once in 32 terms and turned
in between: 6 to 7 ns a term against 13 to 16, and the total is off by 5·10⁻¹⁵
instead of 10⁻¹³ after 1,000 terms.

| Graph                                   | Desmos, ms a step | Now |
| --------------------------------------- | ----------------- | --- |
| ∫₀⁵ `floor(xt + a)`                     | 234               | 6.0 |
| ∫₀³ `mod(xt, a)`                        | 798               | 20  |
| ∫₀³ `abs(t − x) sin(at)`                | 15.8              | 3.3 |
| ∫₀⁵ `floor([1...100]at)`, single values | 6.4               | 4.1 |
| Σ of 100 `sin(n²x)/(n² + a)`            | 99                | 40  |
| Σ of 1,000 `sin(an²x)/n²`               | 2,680             | 492 |

A series such as cos x's at x = 300 has terms of 10¹³⁰ that cancel to less than
1, and no digit of the total is left. That is now noticed and handed to Desmos.
Drawing the noise had taken 8.7 s in a view 1,200 wide, where Desmos takes 0.5.

![Lists, a polar curve and a list of integrals](assets/faster-math-curves.png)

## 3D surfaces

The time goes into the worker that builds the triangles, not into the graphics
card: 430 of 480 ms a step for a list of 20 waves.

- `surfaceMesh.ts`, for z = f(x, y), r, ρ and points of u and v: Desmos's own
  steps, with corners in flat blocks of numbers instead of small objects, and no
  value worked out twice. Triangles across a jump or a sharp crease still go to
  Desmos's code.
- `implicitSurface.ts`, for equations and inequalities: blocks of cubes where
  the formula is proven to keep its sign are skipped, as in 2D. Where the
  surface crosses an edge is found by drawing a line through two values instead
  of halving seven times.

Steps answered a second in Chrome while a moves:

| Surface                       | Plugin off | On   |
| ----------------------------- | ---------- | ---- |
| `z = sin(ax + y)`             | 94         | 122  |
| Torus of u and v              | 93         | 134  |
| `z` = a sum of 50 terms       | 5.8        | 11.5 |
| `sin(ax) + sin y + sin z = 0` | 12.8       | 22.3 |
| `x⁴ + y⁴ + z⁴ = 100 + a`      | 11.5       | 40.8 |
| `x² + y² − z² < a sin x`      | 23.3       | 45.3 |
| `z = sin(ax + [1...20]y)`     | 2.0        | 2.8  |

The screen shows at most about 60 of these.

Meshes against untouched Desmos, random formulas: about 4,600 surfaces of f(x,
y), r, ρ, u and v are the same to the last digit, unless the formula holds a
sum, whose last digit differs. Ordinary equations get the same triangles with
corners nearer to the true surface. How far off the middle corner is, in cells
of the grid: 0.0011 in Desmos and 0.0000005 here for
`sin x + sin y + sin z = 0`, 0.0013 and 0.00017 for `x⁴ + y⁴ + z⁴ = 20`. The
worst corner of a surface is often no better than before. Where a formula waves
faster than the grid, the two can pick different crossings, and neither picture
is right.

![An equation in x, y and z](assets/faster-math-3d.png)
![An inequality](assets/faster-math-3d-inequality.png)

## Ordinary curves

Desmos looks at f in four places for every pixel and half way between each two,
and makes about fifteen small arrays for each. What each file does:

- `curveRun.ts`: works f out for all the places in one loop and takes in runs of
  calm ones with Desmos's own arithmetic on plain numbers. At a jump, a zero, a
  turn or an edge, Desmos's own code goes on.
- `zeroBetween.ts`: finds zeros, highs and lows to the same last digit in about
  8 looks at f instead of 53.
- `parametricRun.ts`: for polar curves and points of t, places each point on the
  screen once instead of up to four times.

Milliseconds for one slider step, in Node:

| Curve                 | Desmos | Now  |
| --------------------- | ------ | ---- |
| `sin(ax)`             | 0.93   | 0.40 |
| `ax²`                 | 0.57   | 0.21 |
| `sin(20ax)`           | 1.64   | 0.90 |
| `sin(200ax)`          | 8.4    | 6.8  |
| `1/(x − a)`           | 0.53   | 0.16 |
| `floor(ax)`           | 0.59   | 0.52 |
| `r = sin(5aθ)`        | 1.78   | 0.93 |
| `(cos 6at, sin 4t)`   | 0.62   | 0.29 |
| `sin(ax + [1...100])` | 60.5   | 9.5  |

Steps answered a second in Chrome:

| Graph                | Plugin off | On  |
| -------------------- | ---------- | --- |
| A list of 100 curves | 11         | 60  |
| A list of 300 curves | 4          | 26  |
| 50 separate rows     | 20         | 68  |
| 100 separate rows    | 10         | 41  |
| 20 polar curves      | 20         | 37  |

A single simple curve gains nothing you can see: with and without the plugin one
question goes to the worker for each frame, is answered in about 1.7 ms, and the
new picture is there 14.6 ms after the slider moved. (An earlier note here said
it was slower. That counted messages, not pictures.)

Against untouched Desmos, about 77,000 random curves: over 98% are the same to
the last digit. Nearly all others wave faster than the places looked at, where
another turn is picked and neither picture is right.

## Tested with random formulas

Formulas put together at random (sums, products, integrals, conditions, lists,
polar, implicit, one inside another) go through untouched Desmos and through
this, and every value is compared. It found faults that had been committed:

- **Wrong products.** Where the factor's exponent did not go up by exactly 1, as
  in Π(1 + e^(−2i+1)) or Π(1 + 3^(−i)), the total could be far off. Any such
  product before this fix should be looked at again.
- Endless products that stopped at a factor of exactly 1, as with mod(i, 3).
- Many endless sums that settle fast, with |cos i| or i^2.2 in them, were
  undefined and now have a value.

After the fixes the differences left are ones where Desmos meets ∞ − ∞ or ∞·0 on
the way, or loses digits.

## Not covered yet

- In `keptIntegral.ts`, a jump hidden between the last point looked at and the
  end of a stretch counts for less than it can be worth, which can cost digits
  from about the 9th beside much larger values. A stricter setting was tried and
  made a value next to a pole worse instead.
- Terms that need every one of them: x^(i²), mod(i, m) for m over 12 or not
  whole. cos(i²x) needs them all too, but each takes less than half the time.
- A curve like `Σ mod(nx, a)` jumps at so many places that finding them is all
  the work (280 ms a step, as in Desmos). A remainder itself takes 4 to 8 ns.
- A sum inside a sum: the inner one is improved, the outer one is not.
- An integral to ∞ of two waves at once, as sin(t)cos(xt)/t², or of sin(t²):
  halved until it is right, or left to Desmos. `∫ e^(−at² + xt) dt` from −∞ to ∞
  gained little (190 to 147 ms a step), but is right to 15 digits, not 9.
- Huge numbers: nothing yet.
- 3D surfaces that bend more than their grid can show, such as `sin(x + 20y)`:
  90 values a corner go into looking for the bends, and that detail is real.
  It is about a fifth quicker than at first (35 to 29 ms a step), no more.
  Surfaces full of jumps, such as `floor(ax)`, gained a tenth.
- With 100 or more separate curves, half the time is the page redrawing rows.
- Steps that cancel for a moment, as in `floor(xt) − floor(t/0.3)`, are exact
  where x is inside or both ends are fixed. With x as an end, as in
  `∫₀ˣ (floor(at) − floor(bt)) dt`, a stretch too thin for any of the points to
  fall in can still be missed, and so can jumps of a floor of a curve.
- A sum with mod(i, x) and a power in it, drawn against x, can be about 17%
  slower than in Desmos (1.24 s and 1.46 s a step for 5,000 terms).
