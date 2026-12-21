# Magnets, a mock-up

One preset to replace **Bar magnet** and **Magnetic dipole**. It is an ordinary
Desmos graph: everything is worked out by its own rows, so a saved copy behaves
the same with the extension absent.

Serve `docs/mockups` and open `/magnets/`.

- Up to six magnets. Drag the white dot to move one, the grey dot to turn it,
  click its body to change its shape: bar, horseshoe, disc, ring, coil, polygon,
  dipole.
- Field lines, compasses, forces and torque, and Earth's field are each off,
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

Mouse drags on an Iris Xe laptop, 2026-12-21, in frames a second. A bare point
gets about 28.

| Scene                   | Rate |
| ----------------------- | ---- |
| 1 bar, lines            | 17   |
| 1 bar, lines, compasses | 12   |
| 2 bars, lines, forces   | 10   |
| 6 magnets, lines        | 9    |
| 6 magnets, frozen lines | 20   |

Six magnets moving by themselves with lines take about 5 steps a second.
