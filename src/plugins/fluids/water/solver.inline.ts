/**
 * The water's own thread, so that the page and Desmos in it keep theirs. The
 * `.inline` in its name has the build hand it over as text (see
 * loaders/esbuild-plugin-inline.mjs), which the page starts as a worker.
 */
import { FlipFluid } from "./flip.js";
import { GpuFlip } from "./gpu-flip.js";
import type { Drag, FromSolver, Shapes, ToSolver } from "./messages";
import { DISC_RADIUS, sceneOf } from "./scenes";
import { Spray } from "./Spray";

// APIC through the grid, pressure to convergence, one cell a step at most:
// the settings that came closest to the experiments (the bench's README).
const OPTIONS = {
  cfl: 1,
  flipRatio: 0.9,
  pressureIters: 50,
  separate: true,
  solver: "pcg",
  transfer: "apic",
  advect: "grid",
  gx: 0,
  gy: -9.81,
  maxDt: 1 / 60,
};
/** At 1 cm the CPU is as fast as the GPU; below it the GPU is far faster. */
const GPU_BELOW = 0.01 - 1e-9;
/** The disc moves no faster than this, in metres a second. */
const FASTEST_DISC = 3;
/** How soon it is where the pointer is, in seconds of water. */
const CATCH_UP = 0.02;

let run = 0;
let fluid: any;
let engine: "gpu" | "cpu" = "cpu";
let drive: ((dt: number, dragging: boolean) => void) | undefined;
let spray = new Spray();
let drag: Drag = { active: false, x: 0, y: 0 };
let paddle = false;
/** Shapes that have come since the last step; only the newest count. */
let shapes: Shapes | undefined;
let drawn = -1;

function start(m: Extract<ToSolver, { type: "start" }>) {
  const scene = sceneOf(m.scene);
  const h = m.cell;
  const gpu = h < GPU_BELOW && GpuFlip.available();
  fluid?.dispose?.();
  const Solver: any = gpu ? GpuFlip : FlipFluid;
  engine = gpu ? "gpu" : "cpu";
  fluid = new Solver({
    width: scene.width + 2 * h,
    height: scene.height + h,
    h,
    maxParticles: Math.ceil(((scene.width * scene.height) / (h * h)) * 3.3),
  });
  scene.setup(fluid);
  fluid.setShapes(m.shapes, true);
  shapes = undefined;
  drawn = -1;
  drive = scene.driver?.(fluid);
  paddle = scene.id === "paddle";
  spray = new Spray();
  ({ run } = m);
}

/**
 * Takes the disc towards the pointer. By where it still has to go, not by the
 * pointer's own speed: a pointer held still sends no word of having stopped,
 * and the disc crept on and was put back again and again.
 */
function moveDisc(dt: number) {
  const o = fluid.obstacle;
  if (!drag.active) {
    if (!paddle) o.active = false;
    return;
  }
  if (!o.active) Object.assign(o, { active: true, x: drag.x, y: drag.y });
  o.r = DISC_RADIUS;
  const dx = drag.x - o.x;
  const dy = drag.y - o.y;
  const speed = Math.hypot(dx, dy) / Math.max(dt, CATCH_UP);
  const share =
    (speed > FASTEST_DISC ? FASTEST_DISC / speed : 1) / Math.max(dt, CATCH_UP);
  o.vx = dx * share;
  o.vy = dy * share;
  o.x += o.vx * dt;
  o.y += o.vy * dt;
}

function solve(duration: number) {
  const begun = performance.now();
  if (shapes) fluid.setShapes(shapes);
  shapes = undefined;
  let left = duration;
  let steps = 0;
  while (left > 1e-9) {
    const dt = fluid.nextDt(left, OPTIONS);
    moveDisc(dt);
    drive?.(dt, drag.active);
    fluid.step(dt, OPTIONS);
    left -= dt;
    steps++;
  }
  // The GPU's steps are only queued until something waits for them.
  fluid.finish?.();
  const stepped = performance.now();
  send(steps, stepped - begun, stepped);
}

function send(steps = 0, stepMs = 0, since = performance.now()) {
  const count: number = fluid.numParticles;
  const pos: Float32Array<ArrayBuffer> = fluid.pos.slice(0, 2 * count);
  let sum = 0;
  for (const x of pos) sum += x;
  const lost = fluid.gl?.isContextLost?.() === true;
  const broken = lost
    ? "The browser took the graphics card away from the water."
    : Number.isFinite(sum)
      ? undefined
      : "The water went unstable.";
  const { solids } = fluid;
  const news = solids.drawn !== drawn;
  ({ drawn } = solids);
  const message: FromSolver = {
    run,
    engine,
    broken,
    tank: {
      width: fluid.width,
      height: fluid.height,
      h: fluid.h,
      seedDx: fluid.seedDx,
      seedDy: fluid.seedDy,
    },
    key: {
      time: fluid.time,
      count,
      pos,
      spray: spray.of(fluid),
      disc: { ...fluid.obstacle },
      ...(news && { solid: solids.hasShape ? solids.shape.slice() : null }),
    },
    cost: {
      step: steps > 0 ? stepMs / steps : 0,
      rest: 0,
      longest: fluid.nextDt(Infinity, OPTIONS),
    },
  };
  message.cost.rest = performance.now() - since;
  (self as any).postMessage(message, [pos.buffer, message.key.spray.buffer]);
}

self.onmessage = (event: MessageEvent<ToSolver>) => {
  const m = event.data;
  if (m.type === "drag") ({ drag } = m);
  else if (m.type === "shapes") ({ shapes } = m);
  else if (m.type === "start") {
    start(m);
    send();
  } else if (fluid) solve(m.duration);
};
