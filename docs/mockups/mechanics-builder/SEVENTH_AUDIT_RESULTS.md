# Seventh review: what was done

Run on 23 December 2026. Before: `83a18e94`. After: the commit that adds this file.

## What the review found

| Finding                                                     | Before                                                     | Now                                                                                                                                                         |
| ----------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0: a stiff spring loses or gains energy, with no word      | the rate stopped at a ceiling while the spring got stiffer | the rate follows the fastest swing with no jump in it. If it does not fit in a picture the sheet slows down and says so; beyond reach it stops and says why |
| P0: 518400 and 518401 N/m treated differently               | 1.9 % and 0.008 % lost in 2 s                              | one formula (`stepsFor`), for at most 10⁻⁴ of the energy a minute                                                                                           |
| P0: a plunge moves the wrong pair of black holes            | one record, and "the closest pair" chosen again each time  | each pair has its own plunge and its own books; two at once, and one hole taken away in the middle, are tried                                               |
| P0: stiffness far from the origin                           | the small shift was rounded away                           | the shift that really happened is what is divided by                                                                                                        |
| P1: a speed that was not the motion shown, during a plunge  | only the sideways part                                     | the speed is that of the path                                                                                                                               |
| P1: waves with energy below zero                            | possible                                                   | only counted upwards; what the fit does not explain stays in the balance, in sight                                                                          |
| P1: friction below zero                                     | accepted                                                   | 0 is the least                                                                                                                                              |
| P1: `check-precise` was green and tried nothing             | no rate given, so no steps                                 | the rate is given, the live state is checked, and a request without one is refused                                                                          |
| P1: "a minute" of graph was 0.6 s at the finest steps       | not said                                                   | the last 180,000 readings, and of everything older the lowest and highest of each stretch, for the whole run. The graph shows where one ends                |
| P1: opening a file changed numbers in silence               | silent                                                     | "Opened, but these were outside what a part can have: mass −3 → 10⁻¹² kg; …"                                                                                |
| P1: `check-molecules` could leave cases out                 | 8 right, whatever ran                                      | the exact list of cases is asked for                                                                                                                        |
| P2: cursor times that look the same, ↓ in the search, spare | as described                                               | fixed, all three                                                                                                                                            |
| P2: loop magnet far away on its axis                        | 4×10⁻⁹ off at 1000 m                                       | the exact limit on the axis                                                                                                                                 |
| P2: pure blue in dark mode                                  | shown as (32, 32, 69)                                      | **not changed**: a colour that strong cannot come back out of the page's turn. Lamps and stars do not use one                                               |

## Large builds

| What                                            | Before               | Now                      |
| ----------------------------------------------- | -------------------- | ------------------------ |
| 60 double pendulums (180 parts, 7,140 pairs)    | 45 ms a picture      | 17 ms                    |
| the same, putting it together                   | 1780 ms              | 480 ms                   |
| a heap of 40 balls                              | 40 % of real time    | real time                |
| a heap of 80 balls                              |                      | 92 % of real time        |
| 450 circuit parts                               |                      | 1.6 ms of work a picture |
| 80 parts at random on the nucleus level         | 17 pictures a second | 47                       |
| 80 at random in space, 420 pieces of rubble too | 31                   | 31 to 37                 |

How: the distance of every pair is asked only now and then, and at each step only that of the pairs that could meet before the next time (`near`). Machines that do not hang together are solved apart. `check-crowd.mjs` runs both ways: over the first quarter of the run no place differs by more than 10⁻⁹ m.

## Long runs

Three runs, one after the other, each alone on the computer, in Chrome with its window hidden. No page error in any.

| Run                                                                           | Time  | Usual picture       | 99 of 100 within | Memory at 1 min and at the end | Energy balance off by |
| ----------------------------------------------------------------------------- | ----- | ------------------- | ---------------- | ------------------------------ | --------------------- |
| a large build with its graphs open and zoomed: pendulums, carts and a circuit | 666 s | 17.7 ms             | 26 ms            | 36 MB, 29.7 MB                 | 0.036 J               |
| the exam cart with four graphs                                                | 664 s | 17.7 ms             | 20 ms            | 24.9 MB, 20.8 MB               | 1.4×10⁻⁷ J            |
| every example one after the other, 153 openings                               | 723 s | 18.5 ms (95 of 100) |                  | 23 MB, 40.7 MB                 |                       |

- **One pause of half a second to a second, two minutes after the browser starts.** It was caught three times with a trace, 120.3 to 120.6 s in. No code of the page runs in it: the browser's graphics process is busy asking the graphics card what it can do (`GetDawnInfo`), and does so once. The first run had one more pause, of 0.46 s before the second minute, which did not come back when it was traced.
- The memory of the third run grows from 27 to 41 MB over 153 openings. It is not known yet what is kept.
- The 0.036 J by which the first run is off is out of 16.7 J and stopped growing after eight minutes.

## Graphs

- The wheel goes in and out of time, or of the values on the numbers and with Shift. A drag moves along. **Now** or a double click goes back, to the width that was picked. **Whole run** keeps everything since the start.
- **+ Formula** draws a function of t beside what is measured, or one made of the probes: `p1 - (1.2 - 4.905t^2)`.
- Every hit above 0.05 m/s leaves a mark. Point at it: "Ball 1 meets the ground at 4.429 m/s and keeps 0.7 of it, 0.4517 s".

- **Energy**: bars of what each part holds, blue for motion and orange for what is stored. They add up to the whole (checked on 25 examples, to 10⁻⁹).
- **+ Probe** on an empty place reads the fields and the air there: E, B, temperature, wind, and in a tank the pressure of the liquid. The electric reading is the force on a charge that the motion itself uses, over the charge.
- **Clear** can be undone for 15 s, and what was read in between is kept too.
- A hit also says how much energy it took.

## Many copies of one example on a sheet

Share of real time, before and after. Nothing is worked out more coarsely; it is only done with less work.

| On the sheet                                                       | Before | After |
| ------------------------------------------------------------------ | ------ | ----- |
| Soft blocks, one sheet, while they land                            | 0.77   | 1.00  |
| Soft blocks, 4 sheets                                              | 0.4    | 0.6   |
| Magnetic levitation, 6 sheets                                      | 0.52   | 0.97  |
| 8 walking robots                                                   | 0.82   | 1.00  |
| 8 arms that sort                                                   | 0.62   | 0.99  |
| 24 bridges (864 parts), 12 slits, 12 rovers, 6 sheets of lightning | 1.00   | 1.00  |

- **A fault found on the way**: two soft blocks that leaned on each other could be thrown apart at 400 m/s. The push between them was mass over step length squared, so a very short step at the end of a frame made it enormous. It is now the same at every step length.
- Rubbing near rest made the solver swing to and fro without end. It now finds the way a thing rubs as an unknown of its own (primal-dual Newton, after Chan, Golub and Mulet): the worst step takes 8 solutions, not 297, with the same answer.
- The pull between a magnet and a ring of current uses the exact slope of the field in place of a difference of two fields.
- Changing something in a heap of 80 balls takes 0.23 s, not 1.6 s. The heap keeps real time, but at about 23 pictures a second.

## Reading and finding in a big build

- The search also finds the parts that are on the sheet, and the view glides to the one pressed.
- Equations break over lines between their terms. The kinetic energy of 96 parts was one line 13,000 pixels wide.
- The mass matrix is shown as its blocks. 64 coordinates made a table of 4,096 entries, nearly all zero.
- cos(θ₉ − θ₁₀) is no longer written cos(−θ₉ + θ₁₀).

## Equations to copy, choosing by dragging

- Equations can be copied one at a time or together, as LaTeX or as rows for Desmos, and shown for the chosen parts alone. The accelerations that Desmos works out from the rows agree with the engine to 13 digits.
- A box now takes machines as well as circuit parts. Shift+click on a machine had stopped working: it began an empty box instead. Delete took only one of several chosen machines.
- A velocity is written before a cosine: θ̈ cos θ, not cos θ θ̈, which could be misread.

- A circuit's own equations are written too, joint by joint and part by part. With the running engine's numbers in them, 12 examples agree to 1% or better; what is left is a lamp's filament, which warms between the solving and the reading.

## Circuits that ring

The page took 2880 steps a second for every circuit. A coil and capacitor at 159 Hz then got 18 steps a swing, and after three swings the voltage was wrong by 2 to 4% of its height. The method's own error (Bank and others, 1985) now sets how many steps are taken, and it is wrong by 0.02%. A swing too quick for the time there is gets as many steps as fit; at a slower speed it gets more.

New answers from paper: 74 resistors and batteries at random against the node equations, a ring of R, L and C, 50 Hz through R and L, a diode in line with a resistor, and a motor that starts, settles and coasts.

## Other things from the review

- **Its own tones** shows how a frame moves at each tone, much larger and slower than it is.
- The search knows other words (“generator”, “linear actuator”, “velocity selector”, “tension”). Opened with nothing typed, it shows what was used lately and what can be joined to the chosen part. No tile was moved or renamed.
- The last plunge of two black holes is dashed and says “drawn, not solved”.
- Files: a pin that is not there, parts that hang on one another in a ring, a value that is not a number, and one name twice are refused with the reason. While trying this, an old fault came up: **a saved Atwood machine with something hung on a block was refused as damaged**. It opens now, and so does every example (`check-files.cjs`).
- Answers on paper (`check-answers.mjs`, `check-page.cjs`): 46 of them, among them Atwood, the period of a wide pendulum, two masses on three springs, a charge in a magnetic field, 15/17 A, RC, RL, a bridge, a falling bar, a beam's sag, tone and shapes, a ray through glass, two slits, Brewster's angle, gas pressed without heat, water pressure, two suns, and the turning of an orbit.

## Levels

To leave a level now takes 3.5 times as much zoom as before.

## Not done

- Touch and phones: last on the list, since the extension cannot run there.
- Not tried: Firefox and Safari, and a slow computer. All times are from one computer.
- The heap of 80 balls and the space level with much rubble run below full speed; the page says so while it does.

## To run

From `mechanics-builder/`, with `docs/mockups` served on a port:

- `for f in check-*.mjs; do node $f; done`: machines, circuits, light, matter, robots, graphs, measuring, the two computers. No browser needed.
- `for f in check-*.cjs; do node $f http://localhost:8766/; done`: the same things on the page itself, with a mouse and keyboard (`check-select.cjs` also takes a folder for its pictures).
- `../scale-levels/sandbox/check-*.mjs`, `../equations-world/check-world.mjs`, `../mechanics-3d/check-*.mjs`.
