# Fluids

A button of its own in the calculator (2026-12-28), with three sections:

- **Water**: a tank of water standing on the graph paper. Seven scenes, and
  anything can be pushed through it with the pointer.
- **Wind tunnel** and **Stirred box**: moved here from Vector Tools
  (`FLUID_TAB.md`). They need Vector Tools switched on, and the section says so
  and offers to do it when it is off.

Only one fluid is on the paper at a time: starting one stops the other.

| Water                             | Wind tunnel                                   | Stirred box                                   |
| --------------------------------- | --------------------------------------------- | --------------------------------------------- |
| ![water](assets/fluids-water.png) | ![wind tunnel](assets/fluids-wind-tunnel.png) | ![stirred box](assets/fluids-stirred-box.png) |

## How the water is built

| Part            | Where                                | What it does                                                   |
| --------------- | ------------------------------------ | -------------------------------------------------------------- |
| The solver      | `water/flip.js`, `water/gpu-flip.js` | particles carry the water, a grid keeps its volume (FLIP/APIC) |
| Its worker      | `water/solver.inline.ts`             | solves in a thread of its own, sends finished pictures         |
| The clock       | `water/Player.ts`                    | which two pictures to draw, and how far between them           |
| The drawing     | `water/WaterView.ts`                 | surface, bending of the graph behind, foam, faint light        |
| What joins them | `water/WaterSession.ts`              | the canvas on the paper, the pointer, saved settings, recovery |

The solver never runs on the page's own thread, so it cannot slow Desmos down.
The page only draws: it puts the water between two solved pictures at the
time this frame shows. A slow solver therefore makes slower motion, not
stutter, which is what **Auto** speed picks: real time where the computer can,
otherwise the fastest slow motion it can keep up.

The worker's code reaches the browser as text, because an extension's script
in a page cannot load a second file. `loaders/esbuild-plugin-inline.mjs` turns
every `*.inline.ts` file into that text.

Cells are 1 cm (Normal, on the processor) or 5 mm (Fine, on the graphics
card). The user picks neither solver.

If the worker fails or the graphics card drops it, the scene begins again by
itself, twice at most, and the panel says so.

The two solver files are the liquid bench's (`docs/mockups/flip-bench`), where
`water.cjs` scores them against experiments; a change to one belongs in both.

## Not built

- Surface tension, and air trapped under water.
- The graph's own shapes as solids in the water. The tunnel and the box have
  them.

## Slow computers, busy computers

`Player.ts` keeps the solved pictures 0.16 s ahead of the screen (0.07 s while
something is pulled through the water, which is also how late the disc
answers). A solver that is fast enough still answers 50 to 130 ms late now and
then on a busy computer; with a reserve of four pictures that was a visible
wait, and every wait slowed the playback further, down to 1/64. Now a wait
makes the reserve longer, and only what steps cost sets the speed: slower at
once, faster when the room for it has lasted.

The first six steps are not counted, because the browser is still compiling
the solver, and nothing moves until eight have been timed.
