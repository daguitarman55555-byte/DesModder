/**
 * The water's own thread, so that the page and Desmos in it keep theirs. The
 * `.inline` in its name has the build hand it over as text (see
 * loaders/esbuild-plugin-inline.mjs), which the page starts as a worker.
 */
import { FlipFluid } from "./flip.js";
import { GpuFlip } from "./gpu-flip.js";
import {
  THICK,
  type Drag,
  type FromSolver,
  type Key,
  type Runs,
  type Shapes,
  type ToSolver,
} from "./messages";
import { DISC_RADIUS, sceneOf, type Scene } from "./scenes";
import type { Stuff } from "../liquids";
import { brush } from "./brush";
import { SMOOTH } from "./solids.js";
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
  viscosity: 1e-6,
  maxDt: 1 / 60,
};
/** Finer than this, or thick, and no CPU keeps up: metres. */
const GPU_BELOW = 0.01 - 1e-9;
/** A GPU step may cost this many CPU steps: the CPU's cost far more as soon as
 * something moves in the water, or a second liquid comes. */
const WORTH = 1.5;
/** The disc moves no faster than this, in metres a second. */
const FASTEST_DISC = 3;
/** What a step costs on a good CPU, for before one was timed, ms. */
const CPU_STEP = 1.2;
/** Shorter than any step may be, seconds. */
const SLIVER = 0.001;
/** How soon it is where the pointer is, in seconds of water. */
const CATCH_UP = 0.02;

let run = 0;
let fluid: any;
let engine: "gpu" | "cpu" = "cpu";
let scene: Scene;
let drive: ((dt: number, dragging: boolean) => void) | undefined;
let spray = new Spray();
let drag: Drag = { active: false, x: 0, y: 0 };
let paddle = false;
/** The shapes drawn since the last picture, for the next to go through. */
let shapes: Shapes[] = [];
let drawn = -1;

/** How far through a ripple's beat a step may go, radians. */
const RIPPLE = 0.2;
/** The most of a wait for the graphics card that is not its work, ms. */
const WAIT = 2.5;

let liquids: Stuff[] = [];
let refused: FromSolver["refused"];
/** What a step of water costs, ms: on the GPU once that is known, and here. */
let there = Infinity;
let here = 0;

/** Liquids that do not mix part in drops this wide, metres. */
const DROP = 0.003;
let drop = DROP;
function pour({ liquids: all, gravity, times }: Runs) {
  liquids = all;
  drop = DROP / times;
  OPTIONS.viscosity = liquids[0].viscosity;
  OPTIONS.gy = -gravity;
  // Several cost more, and half again as long a step changes nothing in how a
  // lava pour splashes, nor in a mercury one more than chance does.
  OPTIONS.cfl = liquids.length > 1 ? 1.5 : 1;
}
/**
 * Between two liquids at rest the smallest ripple there can be beats with
 * sqrt(pi g / h) times a root that is less the more alike they are. In steps
 * long beside that, still water over mercury stirred itself to 2 cm/s.
 */
function calm(h: number) {
  const weights = liquids.map(({ density }) => density);
  const [least, most] = [Math.min(...weights), Math.max(...weights)];
  const beat = Math.sqrt(
    ((Math.PI * Math.abs(OPTIONS.gy)) / h) * ((most - least) / (most + least))
  );
  OPTIONS.maxDt = Math.min(1 / 60, RIPPLE / Math.max(beat, 1e-9));
}
/** Whether plain water too had better run on the graphics card. */
const worthIt = () => there < WORTH * (here || CPU_STEP);
const thick = () => OPTIONS.viscosity >= THICK;

/** What there is goes on, from where it is, on the graphics card. */
function toGpu() {
  if (engine === "gpu" || !GpuFlip.available()) return;
  const { width, height, h, maxParticles, numParticles, pos, vel } = fluid;
  const next: any = new GpuFlip({ width, height, h, maxParticles });
  for (let i = 0; i < numParticles; i++)
    next.addParticle(pos[2 * i], pos[2 * i + 1], vel[2 * i], vel[2 * i + 1]);
  const { solids, obstacle, time } = fluid;
  Object.assign(next, { solids, obstacle, time });
  next.setLiquids(liquids.slice(0, 1));
  fluid = next;
  engine = "gpu";
  drive = scene.driver?.(fluid);
}

function start(m: Extract<ToSolver, { type: "start" }>) {
  scene = sceneOf(m.scene);
  const h = m.cell;
  pour(m.liquid);
  const gpu = (h < GPU_BELOW || thick() || worthIt()) && GpuFlip.available();
  fluid?.dispose?.();
  const Solver: any = gpu ? GpuFlip : FlipFluid;
  engine = gpu ? "gpu" : "cpu";
  fluid = new Solver({
    width: scene.width + 2 * h,
    height: scene.height + h,
    h,
    maxParticles: Math.ceil(((scene.width * scene.height) / (h * h)) * 3.3),
  });
  fluid.setLiquids?.(liquids.slice(0, 1));
  calm(h);
  refused = undefined;
  strokes = [];
  scene.setup(fluid);
  fluid.setShapes(m.shapes, true);
  shapes = [];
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
  if (!drag.active || drag.pours !== undefined) {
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

/** Where the brush has been since last asked, a stroke at a time. */
let strokes: { pours: number; line: [number, number][]; on: boolean }[] = [];
function draw({ active, x, y, pours }: Drag) {
  const last = strokes.at(-1);
  if (last?.on && !(active && pours === last.pours)) last.on = false;
  if (!active || pours === undefined) return;
  if (last?.on) last.line.push([x, y]);
  else strokes.push({ pours, line: [[x, y]], on: true });
}
/** Pours in what is being placed; held still, it goes on pouring. */
function place() {
  if (strokes.length === 0) return;
  for (const { pours, line } of strokes)
    if (!fluid.kinds) refused = "single";
    else refused = brush(fluid, pours, line) ? undefined : "full";
  strokes = strokes.filter(({ on }) => on);
  for (const stroke of strokes) stroke.line = stroke.line.slice(-1);
}

function solve(duration: number) {
  fluid.drop = drop;
  const begun = performance.now();
  place();
  // Through every place Desmos drew the shapes in, each when it is due.
  const end = fluid.time + duration;
  let steps = 0;
  while (end - fluid.time > 1e-9) {
    const { solids, time } = fluid;
    if (solids.gone >= 1 && shapes.length > 0) {
      // The last one due by then: in slow motion they come far closer together.
      while (shapes.length > 1 && (shapes[1].due ?? 0) <= time + SMOOTH)
        shapes.shift();
      const next = shapes.shift()!;
      const due = next.due ?? 0;
      // No sliver of a step between where it is due and the picture.
      const at = Math.abs(due - end) < SLIVER ? end : due;
      fluid.setShapes(next, false, at - time);
    }
    // To where it is due, and no further: the next is another way to go.
    let left = end - time;
    if (solids.gone < 1 && left - solids.left > SLIVER) ({ left } = solids);
    // Even steps: the pressure sets out from the last step's, scaled by the
    // two's lengths, and after a sliver that was hundreds of times too much.
    const dt = left / Math.ceil(left / fluid.nextDt(left, OPTIONS) - 1e-6);
    moveDisc(dt);
    drive?.(dt, drag.active && drag.pours === undefined);
    fluid.step(dt, OPTIONS);
    steps++;
  }
  const { solids } = fluid;
  const news = solids.drawn !== drawn;
  ({ drawn } = solids);
  const picture: Picture = {
    begun,
    steps,
    refused,
    key: {
      time: fluid.time,
      ...(fluid.mixed && {
        kinds: fluid.kinds.slice(0, fluid.numParticles),
      }),
      disc: { ...fluid.obstacle },
      ...(news && { solid: solids.hasShape ? solids.both() : null }),
      shapes: solids.reached,
    },
    longest: steps > 0 ? fluid.nextDt(Infinity, OPTIONS) : 1 / 60,
  };
  if (engine === "gpu") pictures.push({ ...picture, asked: fluid.capture() });
  else {
    const each = (performance.now() - begun) / Math.max(steps, 1);
    if (steps > 0) here = here ? here + 0.1 * (each - here) : each;
    send(picture, {
      ...ofCpu(),
      pos: fluid.pos.slice(0, 2 * fluid.numParticles),
    });
  }
}
/** The fields Spray reads, which a class's own getters would not be copied. */
function ofCpu() {
  const { h, seedDx, seedDy, fNumX, fNumY, vel, cellType } = fluid;
  const { numParticles, time } = fluid;
  return { h, seedDx, seedDy, fNumX, fNumY, vel, cellType, numParticles, time };
}

interface Picture {
  /** When its first step was begun, by this thread's clock. */
  begun: number;
  steps: number;
  refused: FromSolver["refused"];
  key: Omit<Key, "count" | "pos" | "spray">;
  longest: number;
  /** What the graphics card is still to answer. */
  asked?: any;
}
/** Pictures the card is at work on, the oldest first. */
let pictures: Picture[] = [];
/** As many as it is given at once: one to do, and one to go on with. */
const AT_ONCE = 2;
/** How long each solve still to be begun is to be. */
let todo: number[] = [];
/** When the card was last seen to be done with one. */
let doneAt = 0;

/** Sends what has come, begins what there is room for, and looks in again. */
function work() {
  const lost = fluid?.gl?.isContextLost?.() === true;
  if (lost) {
    const why = "The browser took the graphics card away from the water.";
    // The lost card's answers are gone with it.
    pictures = [];
    todo = [];
    post({ run, broken: why });
    return;
  }
  while (pictures.length > 0 && fluid.arrived(pictures[0].asked)) {
    const picture = pictures.shift()!;
    send(picture, fluid.collect(picture.asked));
  }
  if (todo.length > 0 && pictures.length < AT_ONCE) solve(todo.shift()!);
  if (todo.length > 0 || pictures.length > 0) again();
}
/** Sooner than a timer would, and after any message that waits. */
let soon: MessageChannel | undefined;
let called = false;
function again() {
  if (called) return;
  called = true;
  if (!soon) {
    soon = new MessageChannel();
    soon.port1.onmessage = () => {
      called = false;
      work();
    };
  }
  soon.port2.postMessage(0);
}

function send(picture: Picture, water: any) {
  const { begun, steps, key, longest, asked } = picture;
  const now = performance.now();
  // While it is busy with the one before, this one does not cost it anything;
  // where it had nothing to do, some of the time was only the answer's way.
  const idle = begun >= doneAt;
  const took = now - Math.max(begun, doneAt);
  const worked = asked && idle ? took - Math.min(WAIT, 0.5 * took) : took;
  if (asked) doneAt = now;
  const { pos, numParticles: count } = water;
  let sum = 0;
  for (const x of pos) sum += x;
  const { width, height, h, seedDx, seedDy } = fluid;
  const message: FromSolver = {
    run,
    engine,
    broken: Number.isFinite(sum) ? undefined : "The water went unstable.",
    refused: picture.refused,
    tank: { width, height, h, seedDx, seedDy },
    key: { ...key, count, pos, spray: spray.of(water) },
    cost: { step: steps > 0 ? worked / steps : 0, rest: 0, longest },
  };
  message.cost.rest = performance.now() - now;
  post(message, [pos.buffer, message.key.spray.buffer]);
}
const post = (message: Partial<FromSolver>, moved: Transferable[] = []) =>
  (self as any).postMessage(message, moved);

self.onmessage = (event: MessageEvent<ToSolver>) => {
  const m = event.data;
  if (m.type === "drag") {
    ({ drag } = m);
    draw(drag);
  } else if (m.type === "ready")
    void GpuFlip.ready()
      .catch(() => Infinity)
      .then((each: number) => {
        there = each;
        if (fluid && worthIt()) toGpu();
      });
  else if (m.type === "liquid") {
    pour(m.liquid);
    if (fluid && (thick() || liquids.length > 1 || worthIt())) toGpu();
    if (m.whole) fluid?.kinds?.fill(0);
    fluid?.setLiquids?.(liquids);
    if (fluid) calm(fluid.h);
  } else if (m.type === "shapes") shapes.push(m.shapes);
  else if (m.type === "start") {
    for (const { asked } of pictures) fluid.forgo(asked);
    pictures = [];
    todo = [];
    start(m);
    solve(0);
    work();
  } else if (fluid) {
    todo.push(m.duration);
    work();
  }
};
