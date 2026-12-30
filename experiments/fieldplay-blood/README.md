# Fieldplay Blood experiment

Experimental branch, based on `167e4f57d86baaa3cda4753aa56f5d29cabba10c` of the DesModder fork. This is a selective, measured migration, **not a complete Fieldplay rewrite**. Blood 0.0.26 is pre-alpha. Do not merge into a production branch without browser integration tests and independent review.

## What changed

- `kernel.blood`: D2Q9 Float64 periodic pull-stream/collide, shifted populations, Guo body force and optional Smagorinsky closure. Two-cell SIMD groups, scalar wrap/tail handling, no allocations in the kernel, unchanged operation ordering. The separate rest-pressure kernel scans 16 byte-sized body IDs at once, counts lattice links by SIMD popcount and sums signed integer multiples of 1/18; it rounds only when converting the exact rational result to Float64.
- `bloodPeriodic.ts`: bounded reusable WASM buffers, per-batch input/output copies, no external imports, automatic original-TypeScript fallback on unsupported conditions, failed instantiation, CSP or traps. The generated TS file embeds the compiled module so no extra network request or CSP change is required. CSP can still prevent compilation; fallback is intentional.
- `d2q9.ts`: `CpuD2Q9` uses the accelerator only in the experimental branch for Float64, fully periodic, uniform-force grids with 64–262,144 cells, without walls/solids, moving solids, force fields, inlets, sponges or FP16S. The original operation order and buffer swap behavior remain available through `backend: "typescript"`, and `lastBackend` identifies the path exercised. This is the CPU oracle; live fluid evolution uses the existing GPU solver, which was not replaced.
- `links.ts`: `restShare` (called by `FluidSession.ts` when its solids change) can use the exact Blood kernel, including bounded-box cases. `backend: "typescript"` explicitly selects its original implementation. It copies only the necessary rows for nonperiodic bounded cases. All other link/force functions remain unchanged.

## How to reproduce

Install the official Blood **0.0.26** release and Clang 16+ with `wasm-ld` (the measured setup used Debian Clang/LLD 19.1.7). Blood compiler archive was verified against SHA-256 `48d8559540831112ae35d5699db990eec5176566eee8e3ac29505fd34e62c1e6` for Linux x86_64. The generated module is checked into the branch as TypeScript; a Blood installation is not required to run the extension itself.

From the repository root with Node 24+:

```sh
node experiments/fieldplay-blood/build.mjs
node experiments/fieldplay-blood/benchmark.mjs
node experiments/fieldplay-blood/rest-benchmark.mjs
```

`BLOOD=/absolute/path/to/blood` can override the binary. `build.mjs` runs check/test/lint, rejects unexpected WASM imports and records a hash in the generated TS file. Native tests include equilibrium, rejected buffer lengths, and exact closed-body rest pressure.

The benchmark executes the actual integrated TypeScript wrappers versus explicit original TypeScript backends, including copying and output publication. It reports medians of 5 alternating D2Q9 samples, after warmup in a separate timing process, and 9 alternating batches of 20 calls for rest pressure. Setup/initialization and compilation time are not included in warm measurements. `results.json` and `rest-results.json` are the measured results, not performance claims for other machines. CPU: shared Intel Xeon Platinum 8573C, Node 24.24.0. No GPU or full Desmos extension benchmark was run. No physics simplification, reduced grid, additional time-step approximation or reduced precision was used.

## Accuracy and limits

- For rest pressure the unit weights are `−2 w_i c_i` with each component an integer multiple of 1/18: axial links contribute ±4/18 and diagonal links ±1/18. Counting target-to-fluid links is the same set as the original fluid-to-target traversal; the signs match because `fluid = target + c_i`. Summing integer counts eliminates roundoff in the accumulation. The final division rounds to an IEEE Float64. The 120 randomized oracle cases cover periodic axes, clipped boxes, narrow grids, overlapping bodies and edges.
- The periodic solver matches the existing Float64 solver; higher accuracy relative to Float64 is not claimed. The precision comparison against Float32 is mode-dependent, not a benefit inherent to the language. Conservation is measured against exact mass and uniform-force momentum laws.
- The 100× target can be exceeded on the sparse, whole-grid rest-pressure routine, **not** on every routine, the full solver, or the extension frame rate. Box-limited cases already skip most work in TypeScript and therefore have smaller gains. Browser CSP may prevent WASM; no permissions or browser policy are weakened to force execution.
- The next gates are browser profiling on the target PC, moving-solid and nonperiodic parity tests before porting more kernels, then an independent end-to-end GPU/CPU comparison at identical resolution and error tolerance. Do not replace GPU rendering or the GLSL pipeline on the basis of the CPU benchmarks alone.
