# Magnets, a mock-up

**Built (2026-12-21):** the preset is `src/field-rendering/gallery/magnets.ts`, its
rows copied from `state.js` here. Change it there; this stays as the bench its
checks and timings run on.

One preset to replace **Bar magnet** and **Magnetic dipole**. It is an ordinary
Desmos graph: everything is worked out by its own rows, so a saved copy behaves
the same with the extension absent.

Serve `docs/mockups` and open `/magnets/`.

- Up to six magnets. Drag the white dot to move one, the grey dot to turn it,
  click its body to change its shape: bar, horseshoe, disc, ring, coil, polygon,
  dipole.
- The vector field itself: an arrow of B at every point of a grid, longer and
  darker where the field is stronger (by its logarithm, since it falls off as
  1/r³). None is drawn under a magnet, where the formula does not hold.
- Three sliders on the graph set how dense the field, the lines and the
  compasses are.
- The field, field lines, compasses, forces and torque, and Earth's field are each off,
  dynamic or frozen, from the buttons on the graph. The magnets themselves are
  dynamic (they pull, turn and snap together) or frozen.

## The physics

A magnet is a thin plate magnetised along its own axis, so its field is that of
magnetic charge along its edges, which has an exact formula. A coil is a bar
whose strength is its current times its turns. Magnets move as on a table with
friction: they drift with the pull, and do not coast.

## What makes it quick

Desmos analyses a row again whenever anything it mentions changes, including a
row a condition has turned off. That, not arithmetic or drawing, is what a drag
costs.

- Forces, motion and compasses read a stored copy of the magnets, which the
  ticker refreshes only while one of them is on and something has moved.
- The arrows have a copy of their own, refreshed only while the field is on.
  Sharing the other one woke them at every step of moving magnets, field off or
  not, and halved the speed. Reading the magnets directly, they would follow a
  drag half as often again, but every drag with the field off or frozen would
  be up to three times slower.
- Field lines come from one recursive row. Reading points back out of the
  finished list to smooth it cost two frames in three; taking more steps cost
  almost nothing.
- Lines start from north edges only, since each one comes home to a south edge.
  With Earth's field on that is no longer so, and south edges are traced too.

Copy and step take turns while magnets move. Doing both in one tick was no
faster and left touching magnets trembling.

## Checking it

    node docs/mockups/magnets/check.cjs physics|mouse|motion|six [out-dir]
    node docs/mockups/magnets/bench.cjs [out-dir] --drag
    node docs/mockups/magnets/bench.cjs [out-dir] --rate

Run them one at a time: the mouse and motion checks fail when Chrome is starved.

Mouse drags on an Iris Xe laptop, 2026-12-21, in frames a second. The computer
was busy: a bare point got 20, not its usual 28. Compare runs only back to back.

| Scene                   | Rate |
| ----------------------- | ---- |
| a bare point            | 20   |
| 1 bar, lines            | 8    |
| 1 bar, field            | 8    |
| 1 bar, field and lines  | 6    |
| 1 bar, lines, compasses | 8    |
| 2 bars, lines, forces   | 7    |
| 6 magnets, lines        | 6    |
| 6 magnets, field        | 5    |
| 6 magnets, frozen lines | 10   |

A sparser field is quicker: its cost goes with the number of arrows.
