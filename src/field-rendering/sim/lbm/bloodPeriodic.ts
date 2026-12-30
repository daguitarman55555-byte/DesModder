/** Experimental Blood 0.0.26 accelerator; the original solver remains the oracle. */
import { BLOOD_WASM_BASE64 } from "./bloodWasm.generated";

interface KernelExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors: () => void;
  blood_alloc: (bytes: number, alignment: number) => number;
  fieldplay_rest_share: (
    solid: number,
    solidLen: number,
    out: number,
    outLen: number,
    nx: number,
    ny: number,
    body: number,
    periodicFlags: number,
    i0: number,
    j0: number,
    i1: number,
    j1: number
  ) => number;
  fieldplay_periodic_step: (
    src: number,
    srcLen: number,
    dst: number,
    dstLen: number,
    macro: number,
    macroLen: number,
    nx: number,
    ny: number,
    tau: number,
    fx: number,
    fy: number,
    smag: number
  ) => number;
}

interface Scratch {
  e: KernelExports;
  capacity: number;
  a: number;
  b: number;
  m: number;
}

// One bounded, synchronous scratch arena shared across solver instances. Never
// hand views into WASM memory to callers; JS arrays remain authoritative.
const MAX_CELLS = 512 * 512;
let compiled: WebAssembly.Module | undefined;
let scratch: Scratch | undefined;
let disabled = false;
let restScratch:
  | { e: KernelExports; capacity: number; input: number; output: number }
  | undefined;
let restDisabled = false;
function instantiate(): KernelExports {
  compiled ??= new WebAssembly.Module(
    Uint8Array.from(atob(BLOOD_WASM_BASE64), (c) => c.charCodeAt(0))
  );
  const e = new WebAssembly.Instance(compiled, {}).exports as KernelExports;
  e.__wasm_call_ctors();
  return e;
}

function getScratch(cells: number): Scratch {
  if (scratch && scratch.capacity >= cells) return scratch;
  const e = instantiate();
  const a = e.blood_alloc(cells * 9 * 8, 16) >>> 0;
  const b = e.blood_alloc(cells * 9 * 8, 16) >>> 0;
  const m = e.blood_alloc(cells * 3 * 8, 16) >>> 0;
  if (!a || !b || !m) throw new Error("Blood scratch allocation failed");
  scratch = { e, capacity: cells, a, b, m };
  return scratch;
}

/** Returns false without modifying the JS state when unsupported or trapped. */
export function tryBloodPeriodicStep(
  populations: Float64Array,
  next: Float64Array,
  deltaRho: Float64Array,
  ux: Float64Array,
  uy: Float64Array,
  nx: number,
  ny: number,
  count: number,
  tau: number,
  fx: number,
  fy: number,
  smag: number
): boolean {
  const n = nx * ny;
  if (
    disabled ||
    !Number.isSafeInteger(nx) ||
    !Number.isSafeInteger(ny) ||
    nx <= 0 ||
    ny <= 0 ||
    nx > 8192 ||
    ny > 8192 ||
    n < 64 ||
    n > MAX_CELLS ||
    !Number.isSafeInteger(count) ||
    count <= 0 ||
    !Number.isFinite(tau) ||
    tau <= 0.5 ||
    !Number.isFinite(fx) ||
    !Number.isFinite(fy) ||
    !Number.isFinite(smag) ||
    smag < 0 ||
    populations.length !== 9 * n ||
    next.length !== 9 * n ||
    deltaRho.length !== n ||
    ux.length !== n ||
    uy.length !== n
  )
    return false;
  try {
    const { e, a, b, m } = getScratch(n);
    const view = (p: number, length: number) =>
      new Float64Array(e.memory.buffer, p, length);
    view(a, 9 * n).set(populations);
    let from = a;
    let to = b;
    for (let step = 0; step < count; step++) {
      if (
        e.fieldplay_periodic_step(
          from,
          9 * n,
          to,
          9 * n,
          m,
          3 * n,
          nx,
          ny,
          tau,
          fx,
          fy,
          smag
        ) !== 1
      ) {
        throw new Error("Blood step rejected");
      }
      [from, to] = [to, from];
    }
    // Preserve the reference engine's public buffer identity/parity, including
    // the penultimate buffer, and publish only after every step succeeds.
    const final = view(from, 9 * n);
    const prior = view(to, 9 * n);
    const macro = view(m, 3 * n);
    (count % 2 ? next : populations).set(final);
    (count % 2 ? populations : next).set(prior);
    deltaRho.set(macro.subarray(0, n));
    ux.set(macro.subarray(n, 2 * n));
    uy.set(macro.subarray(2 * n));
    return true;
  } catch {
    // CSP, unsupported SIMD, out-of-memory, or compiler trap: fail closed for
    // this page/session and let the unmodified TypeScript engine execute.
    scratch = undefined;
    disabled = true;
    return false;
  }
}

/** Exact rational rest pressure (one final IEEE rounding per component). */
export function tryBloodRestShare(
  solid: Uint8Array,
  nx: number,
  ny: number,
  body: number,
  periodicX: boolean,
  periodicY: boolean,
  i0: number,
  j0: number,
  i1: number,
  j1: number
): [number, number] | undefined {
  const n = nx * ny;
  if (
    restDisabled ||
    n < 64 ||
    n > MAX_CELLS ||
    solid.length !== n ||
    ![nx, ny, body, i0, j0, i1, j1].every(Number.isSafeInteger) ||
    nx <= 0 ||
    ny <= 0 ||
    nx > 8192 ||
    ny > 8192 ||
    body <= 0 ||
    body > 255 ||
    i0 < 0 ||
    j0 < 0 ||
    i1 >= nx ||
    j1 >= ny ||
    i0 > i1 ||
    j0 > j1
  )
    return undefined;
  try {
    if (!restScratch || restScratch.capacity < n) {
      const e = instantiate();
      const input = e.blood_alloc(n, 16) >>> 0;
      const output = e.blood_alloc(16, 16) >>> 0;
      if (!input || !output)
        throw new Error("Blood rest scratch allocation failed");
      restScratch = { e, capacity: n, input, output };
    }
    const { e, input, output } = restScratch;
    // For a nonperiodic bounded search only these rows can be read: the
    // solid-side expansion and one additional neighbour row on either side.
    const first = periodicX || periodicY ? 0 : Math.max(0, j0 - 2) * nx;
    const end = periodicX || periodicY ? n : Math.min(ny, j1 + 3) * nx;
    new Uint8Array(e.memory.buffer, input + first, end - first).set(
      solid.subarray(first, end)
    );
    if (
      e.fieldplay_rest_share(
        input,
        n,
        output,
        2,
        nx,
        ny,
        body,
        Number(periodicX) + 2 * Number(periodicY),
        i0,
        j0,
        i1,
        j1
      ) !== 1
    )
      throw new Error("Blood rest share rejected");
    const result = new Float64Array(e.memory.buffer, output, 2);
    return [result[0], result[1]];
  } catch {
    restScratch = undefined;
    restDisabled = true;
    return undefined;
  }
}
