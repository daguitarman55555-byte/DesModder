/**
 * The tank in Desmos 3D: the solver and its picture on the graphics card, laid
 * over Desmos's own. While something on the graph moves, water goes on only
 * when Desmos has a new picture, and just as far as that picture is on: so the
 * surface the water meets is always the one that is seen.
 */
import { Console } from "../../../globals/window";
import type { Calc, Grapher3d } from "#globals";
import { hookIntoFunction } from "#utils/listenerHelpers.ts";
import { boxOf, webglCanvasOf } from "../../../field-rendering/Overlay3D";
import {
  cameraFromRedrawResult,
  mathToClip,
  multiplyMat4,
  readCamera3D,
  type Camera3D,
} from "../../../field-rendering/camera3d";
import type { Liquid } from "../liquids";
import { kinematic, lookOf } from "../liquids";
import { SliderClock, type Ticking } from "../water/SliderClock";
import { DrawnSolid } from "./drawn";
import { WaterLook, WATER } from "./look";
import { Water3D } from "./solver";
import {
  addSolid,
  isSheet,
  sameSolid,
  SURFACES,
  type Branch3D,
  type Place3D,
  type Sheet,
} from "./surfaces";

const CANVAS_ID = "dsm-fluids-tank-canvas";
const HOOK = "dsm-fluids-tank";
/** Cells along each side of the tank, which is a metre. */
const CELLS = { normal: 64, fine: 96 } as const;
/** The longest step, seconds. */
const STEP = 1 / 240;
/** The most water solved for one picture, seconds. */
const MOST = 0.05;
/** A shape counts as moving for this long after it last did, milliseconds. */
const STILL_MOVING = 150;
const READOUT = 250;
const NOTHING = new Float32Array(0);

export type TankDetail = keyof typeof CELLS;
export const TANK_SPEEDS = [1, 1 / 2, 1 / 4, 1 / 8] as const;

export interface TankScene {
  id: string;
  label: string;
  about: string;
  /** Where water stands, across and along, each 0 to 1. */
  where: (x: number, y: number) => boolean;
  /** How much of it: its volume, in cubic metres, whatever stands in it. */
  amount: number;
  /** How the surface lies, in metres over the mean. */
  tilt?: (x: number, y: number) => number;
  /** A ball of water besides: where, and how wide. */
  ball?: readonly [number, number, number, number];
}

export const TANK_SCENES: readonly TankScene[] = [
  {
    id: "still",
    label: "Still water",
    about: "A quarter of a cubic metre of it at rest. Move something in it.",
    where: () => true,
    amount: 0.25,
  },
  {
    id: "dam",
    label: "Dam break",
    about: "Water at one end is let go, and runs through what is on the graph.",
    where: (x) => x < 0.3,
    amount: 0.2,
  },
  {
    id: "drop",
    label: "Drop",
    about: "A ball of it 26 cm across falls into a shallow pool.",
    where: () => true,
    amount: 0.12,
    ball: [0.5, 0.5, 0.78, 0.13],
  },
  {
    id: "slosh",
    label: "Sloshing",
    about: "The surface starts at a slant and rocks from end to end.",
    where: () => true,
    amount: 0.25,
    tilt: (x) => 0.1 * Math.cos(Math.PI * x),
  },
  {
    id: "corners",
    label: "Two corners",
    about: "Two columns at opposite corners are let go at once.",
    where: (x, y) => (x < 0.28 && y < 0.28) || (x > 0.72 && y > 0.72),
    amount: 0.09,
  },
];

export interface TankConfig {
  scene: string;
  detail: TankDetail;
  speed: number;
  solid: boolean;
}

export function readTankConfig(text: string): TankConfig {
  let saved: Partial<TankConfig> = {};
  try {
    saved = JSON.parse(text) ?? {};
  } catch {}
  return {
    scene: TANK_SCENES.some(({ id }) => id === saved.scene)
      ? saved.scene!
      : "still",
    detail: saved.detail === "fine" ? "fine" : "normal",
    speed: TANK_SPEEDS.find((speed) => speed === saved.speed) ?? 1,
    solid: saved.solid !== false,
  };
}

export interface TankHost {
  calc: Calc;
  controller: Ticking & {
    getItemModel: (id: any) => unknown;
  };
  grapher: () => Grapher3d | undefined;
  load: () => string;
  save: (text: string) => void;
  liquid: () => Liquid;
  gravity: () => number;
  changed: () => void;
  inverted: () => boolean;
}

interface Shape {
  values?: Float32Array;
  sheets?: Sheet[];
}

interface Tank {
  device: any;
  water: any;
  look: any;
  solid: DrawnSolid;
  place: Place3D;
}

/** A 4 by 4 matrix undone, column by column. */
function inverse(m: readonly number[]) {
  const n = 4;
  const a = Array.from({ length: n }, (_, row) => [
    ...Array.from({ length: n }, (_, column) => m[4 * column + row]),
    ...Array.from({ length: n }, (_, column) => (column === row ? 1 : 0)),
  ]);
  for (let k = 0; k < n; k++) {
    let best = k;
    for (let i = k; i < n; i++)
      if (Math.abs(a[i][k]) > Math.abs(a[best][k])) best = i;
    [a[k], a[best]] = [a[best], a[k]];
    const by = a[k][k];
    for (let j = 0; j < 2 * n; j++) a[k][j] /= by;
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const f = a[i][k];
      for (let j = 0; j < 2 * n; j++) a[i][j] -= f * a[k][j];
    }
  }
  return Array.from({ length: 16 }, (_, i) => a[i % 4][4 + (i >> 2)]);
}

export class TankSession {
  playing = false;
  starting = false;
  message = "";
  /** Water time over the clock's, lately. */
  pace = 1;
  /** Milliseconds of the page's time a frame takes. */
  frameCost = 0;

  private tank?: Tank;
  private run = 0;
  private canvas?: HTMLCanvasElement;
  private context?: any;
  private copy?: OffscreenCanvas;
  private picture?: any;
  private camera?: Camera3D;
  private fresh = false;
  private frame?: number;
  private before = 0;
  private owed = 0;
  private waiting = 0;
  private movedAt = -Infinity;
  private toldAt = 0;
  private seen: Branch3D[] = [];
  private unhook?: () => void;
  private readonly sliders: SliderClock;

  constructor(private readonly host: TankHost) {
    this.sliders = new SliderClock(host.controller, () =>
      this.running && this.playing && this.seen.length > 0 ? this.pace : 1
    );
  }

  private read?: { text: string; config: TankConfig };
  get config() {
    const text = this.host.load();
    if (this.read?.text !== text)
      this.read = { text, config: readTankConfig(text) };
    return this.read.config;
  }
  private set(changes: Partial<TankConfig>) {
    this.host.save(JSON.stringify({ ...this.config, ...changes }));
  }

  get running() {
    return this.tank !== undefined || this.starting;
  }
  get time(): number {
    return this.tank?.water.time ?? 0;
  }

  start(scene = this.config.scene) {
    this.set({ scene });
    this.message = "";
    this.begin().catch((error: unknown) => {
      this.stop();
      this.message =
        error instanceof Error ? error.message : "The tank could not be made.";
      this.host.changed();
    });
  }

  private async begin() {
    const run = ++this.run;
    this.clear();
    this.starting = true;
    this.host.changed();
    const grapher = this.host.grapher();
    const box = boxOf(grapher);
    const over = webglCanvasOf(grapher);
    if (!grapher || !box || !over)
      throw new Error("The tank needs the 3D graph to stand in.");
    const { gpu } = navigator as any;
    const adapter = await gpu?.requestAdapter({
      powerPreference: "high-performance",
    });
    if (!adapter)
      throw new Error(
        "3D water runs on the graphics card, by WebGPU, which this browser does not have or has switched off."
      );
    // Fine water is more than the least a card may be asked for.
    const { maxBufferSize, maxStorageBufferBindingSize } = adapter.limits;
    const device = await adapter.requestDevice({
      requiredLimits: { maxBufferSize, maxStorageBufferBindingSize },
    });
    if (run !== this.run) {
      device.destroy();
      return;
    }
    device.addEventListener("uncapturederror", (e: any) => {
      if (this.tank?.device !== device) return;
      Console.warn(e.error.message);
      this.stop();
      this.message = "The graphics card could not do this. Try Normal detail.";
      this.host.changed();
    });
    device.lost.then(({ reason }: { reason: string }) => {
      if (reason === "destroyed" || this.tank?.device !== device) return;
      this.stop();
      this.message = "The graphics card dropped the tank. Start it again.";
      this.host.changed();
    });
    const n = CELLS[this.config.detail];
    const size = [n, n, n];
    const cell = 1 / n;
    const place: Place3D = {
      min: box.min,
      metre: box.max.map((most, axis) => most - box.min[axis]),
    };
    const solid = new DrawnSolid(device, size, cell);
    this.seen = this.branches();
    solid.put(this.solidOf(solid, place, true));
    const water = await Water3D.create(device, {
      size,
      cell,
      solid,
      fill: this.filled(solid, n),
      viscosity: kinematic(this.host.liquid()),
      dt: STEP,
    });
    if (run !== this.run) {
      device.destroy();
      return;
    }
    if (water.count === 0) {
      device.destroy();
      throw new Error("Solids fill the whole tank, and leave no room for it.");
    }
    const format = gpu.getPreferredCanvasFormat();
    this.mount(over, device, format);
    const look = new WaterLook(device, water, format, true);
    this.tank = { device, water, look, solid, place };
    this.starting = false;
    this.pour();
    this.camera = readCamera3D(grapher);
    this.fresh = true;
    this.unhook ??= hookIntoFunction(
      grapher as any,
      "onRedraw3dResults",
      HOOK,
      0,
      (_stop: unknown, result: unknown) => {
        this.camera = cameraFromRedrawResult(result) ?? this.camera;
        this.fresh = true;
        this.request();
      }
    );
    this.sliders.attach();
    this.playing = true;
    this.pace = 1;
    this.owed = 0;
    this.before = 0;
    this.waiting = 0;
    this.movedAt = -Infinity;
    this.request();
    this.host.changed();
  }

  /** Where water is at first, in metres of the solver's: y is up. */
  private filled(solid: DrawnSolid, n: number) {
    const scene = TANK_SCENES.find(({ id }) => id === this.config.scene)!;
    const { where, tilt = () => 0, ball } = scene;
    // From the bottom up, layer by layer, till there is as much as asked.
    const cell = 1 / n;
    let level = 0;
    let left = scene.amount;
    while (left > 0 && level < 1) {
      let open = 0;
      for (let k = 0; k < n; k++)
        for (let i = 0; i < n; i++) {
          const [x, z] = [(i + 0.5) * cell, (k + 0.5) * cell];
          if (where(x, z) && solid.at(x, level + cell / 2, z) > 0) open++;
        }
      const layer = open * cell ** 3;
      level += cell * (layer > left ? left / layer : 1);
      left -= layer;
    }
    level = Math.min(level, 0.98);
    return (x: number, y: number, z: number) =>
      (where(x, z) && y < level + tilt(x, z)) ||
      (ball !== undefined &&
        Math.hypot(x - ball[0], z - ball[1], y - ball[2]) < ball[3]);
  }

  stop() {
    this.run++;
    this.clear();
    this.host.changed();
  }
  private clear() {
    this.playing = false;
    this.starting = false;
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.unhook?.();
    this.unhook = undefined;
    const { tank } = this;
    this.tank = undefined;
    this.canvas?.remove();
    this.canvas = undefined;
    this.context?.unconfigure();
    this.context = undefined;
    this.picture = undefined;
    this.seen = [];
    tank?.device.destroy();
  }
  dispose() {
    this.stop();
    this.sliders.detach();
  }

  setPlaying(playing: boolean) {
    this.playing = playing;
    this.before = 0;
    this.request();
    this.host.changed();
  }
  setDetail(detail: TankDetail) {
    this.set({ detail });
    if (this.running) this.start();
    this.host.changed();
  }
  setSpeed(speed: number) {
    this.set({ speed });
    this.host.changed();
  }
  setSolid(solid: boolean) {
    this.set({ solid });
    this.seen = [];
    this.fresh = true;
    this.request();
    this.host.changed();
  }

  /** The liquid or the gravity is another now: it goes on from where it is. */
  pour() {
    const { tank, host } = this;
    if (!tank) return;
    const liquid = host.liquid();
    tank.water.viscosity = kinematic(liquid);
    tank.water.gravity = host.gravity();
    tank.look.liquid = liquid.id === "water" ? WATER : lookOf(liquid);
    this.request();
  }

  // ---- what is on the graph ------------------------------------------------

  private branches(): Branch3D[] {
    if (!this.config.solid) return [];
    const { graphSketches = {} } = (this.host.grapher() ?? {}) as {
      graphSketches?: Record<
        string,
        { branches?: readonly Branch3D[] } | undefined
      >;
    };
    const found: Branch3D[] = [];
    for (const id in graphSketches)
      if (this.host.controller.getItemModel(id))
        for (const branch of graphSketches[id]?.branches ?? [])
          if (SURFACES.has(branch.branchMode)) found.push(branch);
    return found;
  }

  /** `whole`: every corner's, for the page to ask, and not sheets apart. */
  private solidOf(solid: DrawnSolid, place: Place3D, whole = false): Shape {
    const { nodes, cell } = solid;
    const sheets =
      whole || this.seen.filter(isSheet).length > DrawnSolid.MOST_SHEETS
        ? undefined
        : [];
    const values =
      sheets && this.seen.every(isSheet)
        ? undefined
        : new Float32Array(nodes[0] * nodes[1] * nodes[2]).fill(0.25);
    let missed = 0;
    for (const branch of this.seen)
      if (
        !addSolid(
          values ?? NOTHING,
          branch,
          place,
          { nodes, cell },
          isSheet(branch) ? sheets : undefined
        )
      )
        missed++;
    this.message =
      missed > 0
        ? "One of the surfaces cannot be read, and the water goes through it."
        : "";
    return { values, sheets };
  }

  // ---- a frame -------------------------------------------------------------

  private request() {
    if (this.tank) this.frame ??= requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    this.frame = undefined;
    const { tank } = this;
    if (!tank) return;
    const began = performance.now();
    const { fresh } = this;
    this.fresh = false;
    const passed = this.before ? (now - this.before) / 1000 : 0;
    this.before = now;
    let moves = false;
    let shape: Shape | undefined;
    if (fresh) {
      const branches = this.branches();
      const { seen } = this;
      const same =
        branches.length === seen.length &&
        branches.every((branch, i) => sameSolid(branch, seen[i]));
      if (!same) {
        // What was there before is on its way; what was not is simply there.
        moves =
          this.playing &&
          branches.length === seen.length &&
          branches.every((b, i) => b.branchMode === seen[i].branchMode);
        this.seen = branches;
        shape = this.solidOf(tank.solid, tank.place);
        if (moves) this.movedAt = now;
      }
    }
    if (this.playing)
      this.owed = Math.min(this.owed + passed * this.config.speed, MOST);
    // Water waits for the picture of what moves, and for the graphics card.
    const waits =
      (!fresh && now - this.movedAt < STILL_MOVING) || this.waiting > 1;
    let solved = 0;
    if (shape && (!moves || waits || this.owed <= 0)) {
      tank.solid.put(shape);
      tank.water.since = tank.water.time;
      shape = undefined;
    }
    if (this.playing && !waits && this.owed > 0) {
      const { water } = tank;
      if (shape) {
        tank.solid.move(shape, this.owed);
        water.since = water.time;
      }
      const steps = Math.max(1, Math.ceil(this.owed / STEP - 0.05));
      water.dt = this.owed / steps;
      for (let k = 0; k < steps; k++)
        tank.device.queue.submit([water.step(1).finish()]);
      solved = this.owed;
      this.owed = 0;
    }
    if (this.playing && passed > 0 && passed < 0.5) {
      const share = 1 - Math.exp(-passed / 0.4);
      this.pace += share * (solved / passed - this.pace);
      this.pace = Math.min(this.config.speed, Math.max(0.02, this.pace));
    }
    if (fresh || solved > 0) {
      if (fresh) this.look();
      this.draw();
    }
    this.frameCost += 0.05 * (performance.now() - began - this.frameCost);
    if (now - this.toldAt > READOUT) {
      this.toldAt = now;
      this.host.changed();
    }
    if (this.playing) this.request();
  };

  /** Desmos's own picture, for what is seen through the water. */
  private look() {
    const { tank, picture } = this;
    const from = webglCanvasOf(this.host.grapher());
    if (!tank || !from || !this.canvas) return;
    const [width, height] = [from.width, from.height];
    if (width === 0 || height === 0) return;
    if (picture?.width !== width || picture?.height !== height) {
      picture?.destroy();
      this.canvas.width = width;
      this.canvas.height = height;
      this.copy = new OffscreenCanvas(width, height);
      this.picture = tank.device.createTexture({
        size: [width, height],
        format: "rgba8unorm",
        // to be copied to, seen and drawn on, as the copying asks
        usage: 0x02 | 0x04 | 0x10,
      });
      tank.look.show(this.picture);
    }
    this.settle(from);
    const paper = this.copy!.getContext("2d")!;
    // Desmos draws in a thread of its own: the page can only copy the canvas.
    paper.globalCompositeOperation = "copy";
    paper.drawImage(from, 0, 0);
    tank.device.queue.copyExternalImageToTexture(
      { source: this.copy },
      { texture: this.picture, premultipliedAlpha: true },
      [width, height]
    );
  }

  private draw() {
    const { tank, camera, context, picture, canvas } = this;
    if (!tank || !camera || !context || !picture || !canvas) return;
    const { device, look, place } = tank;
    const [x, y, z] = place.min;
    const [a, b, c] = place.metre;
    // The solver's metres on the graph: its second axis is the graph's z.
    const stand = [a, 0, 0, 0, 0, 0, c, 0, 0, b, 0, 0, x, y, z, 1];
    const on = multiplyMat4(mathToClip(camera), stand);
    const box = boxOf(this.host.grapher());
    const edges =
      box !== undefined &&
      [0, 1, 2].some(
        (k) =>
          Math.abs(box.min[k] - place.min[k]) > 1e-6 * place.metre[k] ||
          Math.abs(box.max[k] - place.min[k] - place.metre[k]) >
            1e-6 * place.metre[k]
      );
    const encoder = device.createCommandEncoder();
    look.draw(
      encoder,
      context.getCurrentTexture().createView(),
      [canvas.width, canvas.height],
      { on, back: inverse(on), edges },
      this.host.inverted()
    );
    device.queue.submit([encoder.finish()]);
    this.waiting++;
    device.queue.onSubmittedWorkDone().then(() => {
      if (this.tank === tank) this.waiting--;
    });
  }

  private mount(over: HTMLCanvasElement, device: any, format: string) {
    const canvas = document.createElement("canvas");
    canvas.id = CANVAS_ID;
    canvas.style.cssText = "position:absolute;pointer-events:none";
    over.after(canvas);
    this.canvas = canvas;
    this.context = canvas.getContext("webgpu" as any);
    this.context.configure({ device, format, alphaMode: "premultiplied" });
    this.settle(over);
  }

  /** By where it is seen: its offsets count from another ancestor. */
  private settle(over: HTMLCanvasElement) {
    const { canvas } = this;
    if (!canvas) return;
    const { style } = canvas;
    const there = over.getBoundingClientRect();
    if (!style.left) style.left = style.top = "0px";
    const here = canvas.getBoundingClientRect();
    if (here.left !== there.left)
      style.left = `${parseFloat(style.left) + there.left - here.left}px`;
    if (here.top !== there.top)
      style.top = `${parseFloat(style.top) + there.top - here.top}px`;
    style.width = `${there.width}px`;
    style.height = `${there.height}px`;
  }
}
