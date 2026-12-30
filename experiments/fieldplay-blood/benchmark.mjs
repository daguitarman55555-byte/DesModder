// Node >=24. Run from any directory: node experiments/fieldplay-blood/benchmark.mjs
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { performance } from "node:perf_hooks";
import { cpus } from "node:os";
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier.startsWith("./") &&
      !specifier.endsWith(".ts") &&
      context.parentURL?.endsWith(".ts")
    ) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});
const { CpuD2Q9 } = await import("../../src/field-rendering/sim/lbm/d2q9.ts");
const maxDiff = (a, b) => {
  let d = 0;
  for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
  return d;
};
const make = (
  nx,
  ny,
  backend,
  force = [0, 0],
  smag = 0,
  arithmetic = "float64"
) => {
  const a = new CpuD2Q9({ nx, ny, tau: 0.83, force, backend, arithmetic });
  a.smagorinsky = smag;
  a.initialize((x, y) => ({
    deltaRho: 1e-5 * Math.cos(x * 0.7 + y * 0.9),
    ux:
      0.03 *
      Math.sin((2 * Math.PI * x) / nx) *
      Math.cos((2 * Math.PI * y) / ny),
    uy:
      -0.03 *
      Math.cos((2 * Math.PI * x) / nx) *
      Math.sin((2 * Math.PI * y) / ny),
  }));
  return a;
};
const compare = (a, b) =>
  Math.max(
    ...["populations", "deltaRho", "ux", "uy"].map((k) => maxDiff(a[k], b[k]))
  );
if (process.argv.includes("--timing-only")) {
  const median = (xs) =>
    [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const timing = [];
  for (const [nx, ny, count, force, smag] of [
    [64, 64, 100, [0, 0], 0],
    [128, 128, 50, [1e-7, -1e-7], 0],
    [256, 256, 20, [0, 0], 0],
    [64, 64, 100, [1e-7, -1e-7], 0.17],
    [128, 128, 1, [0, 0], 0],
  ]) {
    for (const backend of ["auto", "typescript"])
      make(nx, ny, backend, force, smag).step(10);
    const ts = [],
      wasm = [];
    for (let r = 0; r < 5; r++) {
      for (const backend of r % 2
        ? ["auto", "typescript"]
        : ["typescript", "auto"]) {
        const a = make(nx, ny, backend, force, smag);
        const t = performance.now();
        a.step(count);
        const dt = performance.now() - t;
        assert.equal(
          a.lastBackend,
          backend === "auto" ? "blood" : "typescript"
        );
        (backend === "auto" ? wasm : ts).push(dt);
      }
    }
    console.error(`Timing passed: ${nx}x${ny}, ${count} steps, smag=${smag}`);
    timing.push({
      nx,
      ny,
      count,
      force,
      smag,
      tsMs: median(ts),
      bloodMs: median(wasm),
      speedup: median(ts) / median(wasm),
      bloodNsPerCellStep: (median(wasm) * 1e6) / (nx * ny * count),
      tsSamples: ts,
      bloodSamples: wasm,
    });
  }
  console.log(JSON.stringify(timing));
} else {
  const cases = [];
  for (const [nx, ny, counts, force, smag] of [
    [1, 64, [1, 10], [0, 0], 0],
    [64, 1, [3, 4], [1e-6, -2e-6], 0.17],
    [7, 11, [1, 2, 100], [1e-6, -2e-6], 0.17],
    [9, 9, [3, 20], [0, 0], 0],
    [64, 64, [1, 2, 100], [0, 0], 0],
    [128, 128, [50], [1e-7, -1e-7], 0],
    [256, 256, [20], [0, 0], 0],
    [15, 7, [1000], [0, 0], 0.17],
  ]) {
    const a = make(nx, ny, "auto", force, smag),
      b = make(nx, ny, "typescript", force, smag);
    let d = 0;
    for (const count of counts) {
      const old = a.populations,
        oldB = b.populations;
      a.step(count);
      b.step(count);
      assert.equal(a.lastBackend, "blood");
      assert.equal(b.lastBackend, "typescript");
      assert.equal(a.populations === old, count % 2 === 0);
      assert.equal(b.populations === oldB, count % 2 === 0);
      assert.equal(a.steps, b.steps);
      d = Math.max(d, compare(a, b), maxDiff(old, oldB));
      assert.ok(d <= 1e-13, `parity ${nx}x${ny}: ${d}`);
    }
    cases.push({ nx, ny, steps: a.steps, maxAbsError: d });
    console.error(`Parity passed: ${nx}x${ny}`);
  }
  // Unsupported modes retain the original solver, not a reduced physics model.
  for (const mode of [
    "float32",
    "solid",
    "forceField",
    "psm",
    "sponge",
    "tiny",
    "wall",
  ]) {
    const a = make(
      mode === "tiny" ? 4 : 8,
      8,
      "auto",
      [0, 0],
      0,
      mode === "float32" ? "float32" : "float64"
    );
    if (mode === "solid") {
      a.solid = new Uint8Array(a.cells);
      a.solid[5] = 1;
    }
    if (mode === "forceField") a.forceField = new Float64Array(a.cells * 2);
    if (mode === "psm")
      a.psm = {
        coverage: new Float32Array(a.cells),
        velocity: new Float32Array(a.cells * 2),
        body: new Uint8Array(a.cells),
      };
    if (mode === "sponge") a.sponge = { width: 2, max: 0.1, reference: [0, 0] };
    if (mode === "wall")
      a.setBoundaries({
        left: { kind: "noSlip" },
        right: { kind: "noSlip" },
        bottom: { kind: "noSlip" },
        top: { kind: "noSlip" },
      });
    a.step(1);
    assert.equal(a.lastBackend, "typescript", mode);
    console.error(`Fallback passed: ${mode}`);
  }
  // Mass and uniform-force conservation with no boundaries/obstacles.
  const conserved = new CpuD2Q9({
    nx: 32,
    ny: 32,
    tau: 0.8,
    force: [1e-7, -2e-7],
  });
  conserved.initialize(() => ({ ux: 0, uy: 0 }));
  conserved.step(1000);
  const [px, py] = conserved.momentum();
  const expected = [
    conserved.cells * 1000 * 1e-7,
    conserved.cells * 1000 * -2e-7,
  ];
  const conservation = {
    massError: Math.abs(conserved.massIncrement()),
    momentumError: Math.max(
      Math.abs(px - expected[0]),
      Math.abs(py - expected[1])
    ),
  };
  assert.ok(conservation.massError < 1e-10);
  assert.ok(conservation.momentumError < 1e-10);
  console.error("Conservation passed");
  // Float64 vs float32 on a deliberately weak flow. This is a precision-mode
  // comparison, not a claim that Blood improves on the original float64 solver.
  const weak = (backend, arithmetic) => {
    const s = new CpuD2Q9({ nx: 32, ny: 32, tau: 0.8, backend, arithmetic });
    s.initialize((x, y) => ({
      ux:
        1e-8 *
        Math.sin((2 * Math.PI * x) / 32) *
        Math.cos((2 * Math.PI * y) / 32),
      uy:
        -1e-8 *
        Math.cos((2 * Math.PI * x) / 32) *
        Math.sin((2 * Math.PI * y) / 32),
    }));
    s.step(200);
    return s;
  };
  const oracle = weak("typescript", "float64"),
    fp32 = weak("typescript", "float32"),
    blood64 = weak("auto", "float64");
  const precision = {
    blood64_vs_ts64: compare(oracle, blood64),
    ts32_vs_ts64: compare(oracle, fp32),
  };
  assert.ok(precision.blood64_vs_ts64 <= 1e-13);
  console.error("Precision passed");
  const timing = JSON.parse(
    execFileSync(
      process.execPath,
      [fileURLToPath(import.meta.url), "--timing-only"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
    )
  );
  console.log(
    JSON.stringify(
      {
        node: process.version,
        cpu: cpus()[0]?.model,
        parity: cases,
        fallbackModes: 7,
        conservation,
        precision,
        timing,
      },
      null,
      2
    )
  );
}
