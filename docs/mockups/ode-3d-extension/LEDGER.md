# Verification ledger — 2026-12-05

Baseline: foundation commit 71eff41. Container checks use cached Desmos SHA-256
`064bc79f5084e2d27aa1c8cf710d5d351d64be0074b7f6197d0da4bc0cd6e2d1`.
That cache is not represented as the current public Desmos build.

| Claim                                                                          | Evidence                                                                  | Status                                          |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ----------------------------------------------- |
| Expanded worker trees retain compiler arithmetic                               | `worker-tree.unit.test.ts`: roots, log base, degree mode, unknown names   | Run against cached parser                       |
| Native system/PDE/gradient/partial rows are read                               | `reader.unit.test.ts`                                                     | Run against cached parser                       |
| Menu examples produce finite geometry                                          | `compute.unit.test.ts`                                                    | Run, worker function called in test environment |
| Lifted center preserves its radius and time coordinate                         | `compute.unit.test.ts`                                                    | Run against analytic invariant                  |
| Gradient directions match quadratic gradient                                   | `compute.unit.test.ts`                                                    | Run against analytic gradient                   |
| Overlay box clipping handles lines, triangles, nonfinite values                | `clip.unit.test.ts`                                                       | Run                                             |
| 36 focused tests pass                                                          | `validation/unit.txt`                                                     | Run in container                                |
| Standalone TypeScript check passes                                             | `validation/types.txt`                                                    | Run in container                                |
| Main and worker scripts bundle                                                 | `validation/build.txt`                                                    | Run in container                                |
| Source algorithms unchanged                                                    | Diff: numeric compiler entry point exposed; existing row matcher exported | Read                                            |
| Jobs terminate on edits, stale messages rejected, native submissions serialize | `worker.ts`, `main.ts`                                                    | Code inspection, not browser verified           |
| Canvas uses reported camera and rectangle placement                            | `render.ts`                                                               | Code inspection; no alignment screenshot        |
| WebGL shader renders correctly and context switching is safe                   | `render.ts`                                                               | Build only; not GPU tested                      |
| Extension runs without DesModder                                               | manifest and bundles                                                      | Build only; NOT browser verified                |
| Typed symbols survive key events, edits, save/reload                           | `typing-check.cjs`                                                        | Script written; NOT run successfully            |
| Native secret rows avoid typesetting stalls                                    | `probe-native.cjs`                                                        | Script written; NOT measured                    |
| Complete draw latency / dragging FPS / overlay-native pixel agreement          | `shots.cjs`                                                               | NOT measured                                    |
| 100 ms responsiveness bound or 60 FPS                                          | None                                                                      | NOT claimed                                     |

Chromium was installed, but launch failed before opening a page:
`process_singleton_posix.cc: socket() failed: Operation not permitted`.
`timings.json` preserves the failure. No screenshot is claimed as generated.

## Desktop acceptance gate

Run the three scripts in README. Inspect every screenshot, not just exit codes.
Confirm arrows/time direction, two nearby Lorenz trajectories, equilibria,
profile motion, fold topology and shock cuts/walls, row colours, true time
movement, correct coordinate axes, and overlay alignment throughout rotation.
Test an unrelated user row survives selecting examples, edits and removal.
Check undo/reload and folder hiding. Repeat every supported PDE in shock mode;
unsupported source-law entropy modes must report an error, not reuse old geometry.
Typing tests must verify ordinary words remain unchanged and symbol rows keep
meaning after editing and reload. A failure keeps this candidate unverified.

The required visual evidence filenames are generated by `shots.cjs` and
`typing-check.cjs`; none is currently marked PASS. A desktop reviewer must attach
the images and replace the unmeasured table with actual hardware and timings.
