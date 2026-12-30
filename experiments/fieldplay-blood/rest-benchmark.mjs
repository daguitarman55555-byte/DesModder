import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { performance } from "node:perf_hooks";
registerHooks({
  resolve(specifier, context, next) {
    return next(
      specifier.startsWith("./") &&
        !specifier.endsWith(".ts") &&
        context.parentURL?.endsWith(".ts")
        ? specifier + ".ts"
        : specifier,
      context
    );
  },
});
const { restShare } = await import(
  "../../src/field-rendering/sim/lbm/links.ts"
);
const { tryBloodRestShare } = await import(
  "../../src/field-rendering/sim/lbm/bloodPeriodic.ts"
);
// Independent fluid-side integer oracle. No floating-point accumulation.
function exact(body, solid, { nx, ny, periodicX, periodicY }, box) {
  let sx = 0,
    sy = 0;
  const limit = box && !periodicX && !periodicY;
  const x0 = limit ? Math.max(0, box[0] - 1) : 0,
    y0 = limit ? Math.max(0, box[1] - 1) : 0,
    x1 = limit ? Math.min(nx - 1, box[2] + 1) : nx - 1,
    y1 = limit ? Math.min(ny - 1, box[3] + 1) : ny - 1;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (solid[y * nx + x]) continue;
      for (let cy = -1; cy <= 1; cy++)
        for (let cx = -1; cx <= 1; cx++) {
          if (!cx && !cy) continue;
          let i = x - cx,
            j = y - cy;
          if (i < 0 || i >= nx) {
            if (!periodicX) continue;
            i = (i + nx) % nx;
          }
          if (j < 0 || j >= ny) {
            if (!periodicY) continue;
            j = (j + ny) % ny;
          }
          if (solid[j * nx + i] !== body) continue;
          const a = cx === 0 || cy === 0 ? 4 : 1;
          sx -= a * cx;
          sy -= a * cy;
        }
    }
  return [sx / 18, sy / 18];
}
let seed = 0xc0ffee;
function rand() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
let count = 0,
  oldError = 0,
  newError = 0;
for (const [nx, ny] of [
  [1, 64],
  [64, 1],
  [8, 8],
  [15, 9],
  [64, 64],
])
  for (const periodicX of [false, true])
    for (const periodicY of [false, true])
      for (let trial = 0; trial < 6; trial++) {
        const solid = Uint8Array.from({ length: nx * ny }, () =>
          rand() < 0.2 ? 1 + Math.floor(rand() * 3) : 0
        );
        const grid = { nx, ny, periodicX, periodicY };
        const box =
          trial % 2
            ? [
                Math.floor(nx / 4),
                Math.floor(ny / 4),
                Math.floor(nx / 2),
                Math.floor(ny / 2),
              ]
            : undefined;
        const body = 1 + (trial % 3);
        const ref = exact(body, solid, grid, box),
          old = restShare(body, solid, grid, box, "typescript"),
          actual = restShare(body, solid, grid, box, "auto");
        assert.deepEqual(actual, ref);
        oldError = Math.max(
          oldError,
          Math.abs(ref[0] - old[0]),
          Math.abs(ref[1] - old[1])
        );
        newError = Math.max(
          newError,
          Math.abs(ref[0] - actual[0]),
          Math.abs(ref[1] - actual[1])
        );
        const limit = box && !periodicX && !periodicY;
        assert.ok(
          tryBloodRestShare(
            solid,
            nx,
            ny,
            body,
            periodicX,
            periodicY,
            limit ? Math.max(0, box[0] - 1) : 0,
            limit ? Math.max(0, box[1] - 1) : 0,
            limit ? Math.min(nx - 1, box[2] + 1) : nx - 1,
            limit ? Math.min(ny - 1, box[3] + 1) : ny - 1
          )
        );
        count++;
      }
const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const timing = [];
for (const [nx, ny, radius, box] of [
  [128, 128, 8, false],
  [256, 256, 10, false],
  [512, 512, 12, false],
  [512, 512, 12, true],
  [512, 512, 100, true],
]) {
  const solid = new Uint8Array(nx * ny);
  const cx = nx / 2,
    cy = ny / 2;
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) solid[y * nx + x] = 1;
  const bounds = box
    ? [cx - radius, cy - radius, cx + radius, cy + radius]
    : undefined;
  const grid = { nx, ny };
  const ts = [],
    wasm = [];
  for (const b of ["auto", "typescript"])
    for (let i = 0; i < 10; i++) restShare(1, solid, grid, bounds, b);
  for (let i = 0; i < 9; i++)
    for (const b of i % 2 ? ["auto", "typescript"] : ["typescript", "auto"]) {
      let t = performance.now();
      for (let k = 0; k < 20; k++) restShare(1, solid, grid, bounds, b);
      (b === "auto" ? wasm : ts).push((performance.now() - t) / 20);
    }
  const t = median(ts),
    w = median(wasm);
  timing.push({ nx, ny, radius, box, tsMs: t, bloodMs: w, speedup: t / w });
}
console.log(
  JSON.stringify(
    {
      cases: count,
      oldMaxAbsError: oldError,
      bloodMaxAbsError: newError,
      timing,
    },
    null,
    2
  )
);
