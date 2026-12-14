# Stepping past snapshots: options for Rafael

Written 2026-12-14. Nothing here is built; the choice is yours.

## The problem

A PDE run keeps snapshots every `every` = T/256 (rounded to a power of
2), and the picture at a slider time blends the two snapshots around it.
Every method lands a step exactly on each snapshot, so no step is longer
than the spacing. The stiff methods (Crank–Nicolson, ETDRK4) could often
take far longer steps: the heat equation to t = 1 takes 256 ETDRK4 steps
live, one per snapshot, though its error estimate would allow far fewer.
So a stiff run costs at least 256 steps, however smooth it is.

ETDRK4 shows a second cost: a step cut short to land on a snapshot has a
length off its ladder of quarter powers of 2, so its coefficients are
rebuilt. Measured on two coupled waves (2×2 blocks, 241 points): 156
rebuilds at 24 ms each, 3.8 s of a 4.2 s run. This session made the
rebuilds cheaper (the whole run is now 0.67 s), but each landing step
still rebuilds.

## The options

**A. Keep today's rule.** Exact at every snapshot and simple. At least 256
steps a run; stiff methods gain only where RK4 would need many more than 256.

**B. Step past snapshots, and fill them by cubic Hermite interpolation**
from u and u_t at the ends of the step. It is the cheapest: no extra
rates. But on stiff modes it overshoots, because it knows only the slope
at each end. Measured on one mode u' = −λu, start 1, for a step of
length h:

| hλ                       | lowest value in the step | where  |
| ------------------------ | ------------------------ | ------ |
| 4.6 (decays 100× a step) | −0.077                   | s=0.58 |
| 10                       | −0.79                    | s=0.42 |
| 100                      | −14.1 (−12.5 at s = 0.5) | s=0.34 |

The stiff methods take exactly such steps on the grid's fastest modes,
so a snapshot could show wiggles 14 times the data's size. That rules
out B as it stands.

**C. Step past snapshots, and land a side step on each.** The run keeps
its long steps; when one crosses a snapshot, a separate step from the
last accepted state to the snapshot's time gives the snapshot, and the
run goes on from the long step, not from the side step. It is exact, to
the method's own error. It costs one extra step per snapshot on top of
the long steps, so it is slower than today wherever today already takes
one step per snapshot: 256 side steps plus the long steps. It only pays
with a different snapshot spacing (D).

**D. Fewer snapshots for stiff runs.** For example 64 instead of 256 when
the method is CN or ETDRK4, with the picture between them blended as
now. It is four times fewer steps with no new code to trust, but the
picture moves in coarser jumps as the t slider moves (each blend is a
straight line in time between snapshots).

**E. The method's own dense output.** ETDRK4 has a continuous extension:
its stages recombined with φ_k(θhL), θ ∈ (0, 1), give u inside the step
with no new rate evaluations. It is stable on stiff modes, because it
uses e^{θhL} rather than a polynomial. Its order inside the step is
lower than 4 (Hochbruck–Ostermann: 3 for the standard extension), and
each snapshot's θ needs its own coefficients (the cost above, without
the rates). Crank–Nicolson has no such extension of the same quality;
its natural one is the straight line between steps, second order and
monotone. So E would serve ETDRK4 rows, and CN would keep A or use C.

## What each costs to build

- A: nothing.
- C: small in `extendRun` (a copy of the state, one extra `step` call).
- D: one line choosing `every` by method, plus a note in the status.
- E: a θ-dependent coefficient set in `stiff.ts` Modes (scalar and 2×2),
  and tests against exact solutions inside steps.

The question for you: which of A, C, D or E (or a mix, such as E for
ETDRK4 and A for Crank–Nicolson)?
