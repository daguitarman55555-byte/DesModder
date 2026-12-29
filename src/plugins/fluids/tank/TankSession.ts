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
import { Contents, lookOf, MOST_KINDS, stuffOf, type Liquid } from "../liquids";
import { SliderClock, type Ticking } from "../water/SliderClock";
import { DrawnSolid } from "./drawn";
import { WaterLook, WATER } from "./look";
import { Water3D } from "./solver";
import {
  addSolid,
  plateOf,
  type Plate,
  equationOf,
  isNothing,
  isSheet,
  loneLevel,
  sameSolid,
  SURFACES,
  type Branch3D,
  type Equation,
  type Place3D,
  type Sheet,
} from "./surfaces";

const CANVAS_ID = "dsm-fluids-tank-canvas";
const HOOK = "dsm-fluids-tank";
/** Cells along each side of the tank, which is a metre. */
const CELLS = { normal: 64, fine: 96 } as const;
/** The longest step, seconds, or a little more: frames are not quite even. */
const STEP = 1 / 240;
/** The most water solved for one picture, seconds, and where Desmos takes long
 * over each picture of a surface that moves. */
const MOST = 1 / 30;
const MOST_MOVING = 0.12;
/**
 * Where the graphics card falls behind, water slows a little at every picture
 * till it keeps up, and then slowly comes back. Steps saved up for the next
 * picture made that one later still, till there were 15 a second.
 */
const EASES = 0.05;
const YIELDS = 0.97;
/** The part of a frame the graphics card may be busy with water. */
const BUSY = 0.72;
/** Where there is more to do than time for it, steps as short as that would be
 * for the few fastest drops alone: the shortest may be so long. */
const STEP_BUSY = 1 / 150;
/** What a picture costs beside the water in it, for before one was timed, ms. */
const PICTURE = 3;
const SLOWEST = 0.05;
/** What a step costs beside the rubbing of thick liquids, in rounds of it. */
const RUBS = 10;
/** The most of the room above what is on the graph that water begins in. */
const HALF = 0.5;
/** A shape counts as moving for this long after it last did, milliseconds. */
const STILL_MOVING = 150;
const READOUT = 250;
const NOTHING = new Float32Array(0);
/** As many parametric surfaces as the graphics card is given at once. */
const MOST_PLATES = 8;
/** How wide the brush is that places a liquid, metres. */
const BRUSH = 0.07;
/** The most points of a stroke the solver takes at once. */
const POINTS = 8;
const FULL = "The tank is full.";

export type TankDetail = keyof typeof CELLS;
export const TANK_SPEEDS = [4, 1, 1 / 2, 1 / 4, 1 / 8] as const;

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
    id: "empty",
    label: "Empty tank",
    about:
      "Nothing is in it. Choose a liquid below, and drag in the tank to pour it.",
    where: () => false,
    amount: 0,
  },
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
  /** How large the tank stands for (liquids.ts SIZES). */
  times: () => number;
  find: (id: string) => Liquid | undefined;
  /** The liquid a drag places, where it is not to turn the graph. */
  placing: () => Liquid | undefined;
  changed: () => void;
  inverted: () => boolean;
}

type Point = [number, number, number];
interface Shape {
  values?: Float32Array;
  level?: Float32Array;
  sheets?: Sheet[];
  equations?: Equation[];
  plates?: Plate[];
}

interface Tank {
  device: any;
  water: any;
  look: any;
  /** What several liquids need, once it was asked for. */
  ready?: Promise<unknown>;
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

/** A point through a matrix, as it is seen. */
function apply(m: readonly number[], p: readonly number[]) {
  const [x, y, z, w] = [0, 1, 2, 3].map(
    (i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]
  );
  return [x / w, y / w, z / w];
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
  private device?: Promise<any>;
  /** Kept so that the browser keeps what it compiled. */
  practised: unknown;
  private open = false;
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
  /** The part of its speed the graphics card can keep up with. */
  private able = 1;
  private waiting = 0;
  /** Milliseconds of the graphics card's time a step takes. */
  private stepCost = 1;
  private pictureCost = PICTURE;
  /** Steps in the picture being made, and when the one before was done. */
  private steps = 0;
  private doneAt = 0;
  /** Seconds between the browser's frames. */
  private frameLasts = 1 / 60;
  private movedAt = -Infinity;
  private toldAt = 0;
  private seen: Branch3D[] = [];
  /** What the surfaces' rows said when last they changed. */
  private written = "";
  private unhook?: () => void;
  private readonly sliders: SliderClock;
  private readonly contents = new Contents();
  private parent?: HTMLElement;
  private pointer?: number;
  /** What the brush places, where it has been since last asked, and is on. */
  private stroke?: { kind: number; line: Point[]; on: boolean };
  private pouring = false;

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

  /**
   * The graphics card, asked for once and kept while the panel is open: what is
   * compiled for it goes with it, and to begin again took a quarter of a second
   * in which nothing was drawn, Desmos neither.
   */
  private async card() {
    const had = this.device;
    if (had) return await had;
    const wanted = this.ask();
    this.device = wanted;
    const forget = () => {
      if (this.device === wanted) this.device = undefined;
    };
    try {
      const device = await wanted;
      device.lost.then(forget);
      return device;
    } catch (error) {
      forget();
      throw error;
    }
  }
  private async ask() {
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
    return device;
  }
  private leave() {
    const { device } = this;
    this.device = this.practised = undefined;
    device?.then(
      (d) => d.destroy(),
      () => {}
    );
  }

  /** The panel is open: what a tank asks of the card is made meanwhile. */
  warm() {
    this.open = true;
    if (!this.running && !this.device) this.practise().catch(() => {});
  }
  /** It is shut; what goes on is left be. */
  cool() {
    this.open = false;
    if (!this.running) this.leave();
  }
  private async practise() {
    const device = await this.card();
    const n = CELLS[this.config.detail];
    const [size, cell] = [[n, n, n], 1 / n];
    const solid = new DrawnSolid(device, size, cell);
    const water = await Water3D.create(device, {
      size,
      cell,
      solid,
      fill: () => false,
      dt: STEP,
    });
    const format = (navigator as any).gpu.getPreferredCanvasFormat();
    const made = await WaterLook.prepare(device, water, format, true, false);
    this.practised = [water.pipes, made];
    // And for several liquids, once the first may begin.
    if (this.open) {
      const more = [water.prepare()];
      more.push(WaterLook.prepare(device, water, format, true));
      this.practised = [this.practised, water, await Promise.all(more)];
    }
    water.destroy();
    solid.destroy();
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
    const device = await this.card();
    if (run !== this.run) return;
    const n = CELLS[this.config.detail];
    const size = [n, n, n];
    const cell = 1 / n;
    const place: Place3D = {
      min: box.min,
      metre: box.max.map((most, axis) => most - box.min[axis]),
    };
    const solid = new DrawnSolid(device, size, cell);
    this.seen = this.branches();
    this.written = this.writes();
    solid.put(this.solidOf(solid, place, true));
    const water = await Water3D.create(device, {
      size,
      cell,
      solid,
      ...this.filled(solid, n),
      dt: STEP,
    });
    const undo = () => {
      water.destroy();
      solid.destroy();
    };
    if (run !== this.run) {
      undo();
      return;
    }
    if (water.count === 0 && this.config.scene !== "empty") {
      undo();
      throw new Error("Solids fill the whole tank, and leave no room for it.");
    }
    const format = (navigator as any).gpu.getPreferredCanvasFormat();
    this.mount(over, device, format);
    const look = new WaterLook(device, water, format, true);
    this.tank = { device, water, look, solid, place };
    this.starting = false;
    this.contents.begin(this.host, this.config.scene === "empty");
    this.refill();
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
    this.ready();
    this.sliders.attach();
    this.playing = true;
    this.pace = 1;
    this.owed = 0;
    this.able = 1;
    // Till it is measured, as large as it is likely to be.
    this.stepCost = 5 * (n / 96) ** 3;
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
    const holds = Array.from({ length: n * n }, (_, i) =>
      where(((i % n) + 0.5) / n, (Math.floor(i / n) + 0.5) / n)
    );
    // From the bottom up, layer by layer, till there is as much as asked.
    const cell = 1 / n;
    // Half of what room there is at most, or a high floor puts it at the roof.
    let room = 0;
    for (let k = 1; k < n; k += 4)
      for (let j = 1; j < n; j += 4)
        for (let i = 1; i < n; i += 4)
          if (solid.at(i * cell, j * cell, k * cell) > 0) room++;
    let level = 0;
    let left = Math.min(
      scene.amount,
      (HALF * room) / Math.ceil((n - 1) / 4) ** 3
    );
    while (left > 0 && level < 1) {
      let open = 0;
      for (let k = 0; k < n; k++)
        for (let i = 0; i < n; i++) {
          const [x, z] = [(i + 0.5) * cell, (k + 0.5) * cell];
          if (holds[i + n * k] && solid.at(x, level + cell / 2, z) > 0) open++;
        }
      const layer = open * cell ** 3;
      level += cell * (layer > left ? left / layer : 1);
      left -= layer;
    }
    level = Math.min(level, 0.98);
    const wide = 2 * n;
    const tops = new Float32Array(wide * wide);
    for (let k = 0, i = 0; k < wide; k++)
      for (let j = 0; j < wide; j++, i++) {
        const [x, z] = [(j + 0.5) / wide, (k + 0.5) / wide];
        tops[i] = where(x, z) && level > 0 ? level + tilt(x, z) : -1;
      }
    // The solver's second axis is up.
    return { tops, ball: ball && [ball[0], ball[2], ball[1], ball[3]] };
  }

  stop() {
    this.run++;
    this.clear();
    if (!this.open) this.leave();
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
    this.stroke = undefined;
    this.unmount();
    this.context?.unconfigure();
    this.context = undefined;
    this.picture?.destroy();
    this.picture = undefined;
    this.seen = [];
    tank?.look.destroy();
    tank?.water.destroy();
    tank?.solid.destroy();
  }
  dispose() {
    this.open = false;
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
    const { tank, host, contents } = this;
    if (!tank) return;
    if (contents.fill(host.liquid())) {
      tank.water.repaint();
      this.stroke = undefined;
    }
    contents.renew(host.find);
    this.refill();
    this.ready();
  }
  /** Tells the solver and the picture what is in the tank. */
  private refill() {
    const { tank, picture } = this;
    if (!tank) return;
    const { water, device } = tank;
    const { list } = this.contents;
    water.gravity = this.host.gravity();
    water.times = this.host.times();
    if (list.length > 1 && !water.mixing) {
      // A second liquid is on its way in, and what solves for two still made.
      const again = () => this.tank === tank && this.refill();
      water.prepare().then(again, () => {});
      return;
    }
    const [several, rubs] = [water.mixed, water.rubs];
    water.setLiquids(list.map((l) => stuffOf(l, water.times)));
    // What it will cost is not known yet, but how much more it may.
    if (water.mixed && !several) this.stepCost *= 2;
    if (water.rubs > rubs)
      this.stepCost *= rubs === 0 ? 3 : (RUBS + water.rubs) / (RUBS + rubs);
    if (tank.look.mixed !== water.mixed) {
      const { look } = tank;
      tank.look = new WaterLook(device, water, look.format, true);
      if (picture) tank.look.show(picture);
      device.queue.onSubmittedWorkDone().then(() => look.destroy());
    }
    const paints = list.map((l) => ({
      ...(l.id === "water" ? WATER : lookOf(l)),
      apart: l.apart,
    }));
    tank.look.liquids = paints;
    [tank.look.liquid] = paints;
    this.fresh = true;
    this.request();
  }
  /** The solver for several liquids is made as soon as one may be placed. */
  private ready() {
    const { tank } = this;
    if (!tank || !this.host.placing()) return;
    const { device, water, look } = tank;
    tank.ready ??= Promise.all([
      water.prepare(),
      WaterLook.prepare(device, water, look.format, true),
    ]).catch(() => {});
  }

  // ---- the pointer ---------------------------------------------------------

  /**
   * Where the pointer is in the tank, in the solver's metres: on the upright
   * sheet through its middle that faces the eye. Nothing where it is beside
   * the tank, so that there a drag turns the graph as ever.
   */
  private at(e: PointerEvent): Point | undefined {
    const { tank, camera, canvas } = this;
    if (!tank || !camera || !canvas) return undefined;
    const box = canvas.getBoundingClientRect();
    const on = this.standing(tank, camera);
    const back = inverse(on);
    const under = (x: number, y: number) => {
      const [from, to] = [-1, 1].map((z) => apply(back, [x, y, z]));
      return { from, way: to.map((q, k) => q - from[k]) };
    };
    const [mx, my] = apply(on, [0.5, 0.5, 0.5]);
    const { way: ahead } = under(mx, my);
    const { from, way } = under(
      (2 * (e.clientX - box.left)) / box.width - 1,
      1 - (2 * (e.clientY - box.top)) / box.height
    );
    let [near, far] = [-Infinity, Infinity];
    for (let k = 0; k < 3; k++) {
      const ends = [-from[k] / way[k], (1 - from[k]) / way[k]];
      near = Math.max(near, Math.min(...ends));
      far = Math.min(far, Math.max(...ends));
    }
    if (!(near < far)) return undefined;
    const dot = (a: number[], b: number[]) =>
      a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const t = dot(
      ahead,
      from.map((q) => 0.5 - q)
    );
    const s = Math.min(far, Math.max(near, t / dot(ahead, way)));
    return from.map((q, k) =>
      Math.min(0.98, Math.max(0.02, q + s * way[k]))
    ) as Point;
  }

  private readonly onDown = (e: PointerEvent) => {
    const liquid = this.host.placing();
    if (!liquid || e.button !== 0 || this.pointer !== undefined) return;
    // Buttons and labels of Desmos over the paper are its own.
    if (!(e.target instanceof HTMLCanvasElement)) return;
    const at = this.at(e);
    if (!at) return;
    e.stopPropagation();
    e.preventDefault();
    this.pointer = e.pointerId;
    window.addEventListener("pointermove", this.onMove, true);
    window.addEventListener("pointerup", this.onUp, true);
    window.addEventListener("pointercancel", this.onUp, true);
    const kind = this.contents.add(liquid);
    if (kind === undefined) {
      this.message = `A tank holds ${MOST_KINDS} liquids at once. Restart to begin with others.`;
      this.host.changed();
      return;
    }
    this.stroke = { kind, line: [at], on: true };
    this.request();
  };
  /** The mouse and touch events that follow a press of ours. */
  private readonly onOther = (e: Event) => {
    if (this.pointer === undefined) return;
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
  };
  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer) return;
    e.stopPropagation();
    const at = this.at(e);
    if (at && this.stroke?.on) this.stroke.line.push(at);
    this.request();
  };
  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer) return;
    e.stopPropagation();
    this.release();
  };
  private release() {
    if (this.pointer === undefined) return;
    this.pointer = undefined;
    if (this.stroke) this.stroke.on = false;
    window.removeEventListener("pointermove", this.onMove, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
  }
  private readonly onHover = (e: PointerEvent) => {
    if (this.pointer !== undefined || !this.parent) return;
    const over = this.host.placing() && this.at(e);
    this.parent.style.cursor = over ? "copy" : "";
  };

  /** Pours in what the brush has passed; held still, it goes on pouring. */
  private async place(tank: Tank) {
    const { stroke } = this;
    if (!stroke || this.pouring) return;
    this.pouring = true;
    try {
      const { water } = tank;
      if (this.contents.list.length > 1)
        await Promise.all([water.prepare(), tank.ready]);
      if (this.tank !== tank || this.stroke !== stroke) return;
      if (water.liquids.length !== this.contents.list.length) this.refill();
      const { line } = stroke;
      const every = Math.max(1, (line.length - 1) / (POINTS - 1));
      const points = line.filter(
        (_, i) =>
          i === line.length - 1 ||
          Math.floor(i / every) !== Math.floor((i - 1) / every)
      );
      stroke.line = line.slice(-1);
      if (!stroke.on) this.stroke = undefined;
      const room = await water.pour(points.slice(-POINTS), BRUSH, stroke.kind);
      if (this.tank !== tank) return;
      if (!room) this.message = FULL;
      else if (this.message === FULL) this.message = "";
      this.fresh = true;
      this.request();
    } catch (error) {
      // The card was given back meanwhile, or could not do it, and says so.
      if (this.tank === tank) Console.warn(error);
      this.stroke = undefined;
    } finally {
      this.pouring = false;
    }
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

  /** The rows that draw surfaces: a slider changes what they draw, not them. */
  private writes() {
    const { graphSketches = {} } = (this.host.grapher() ?? {}) as {
      graphSketches?: Record<string, unknown>;
    };
    return Object.keys(graphSketches)
      .map((id) => {
        const item = this.host.controller.getItemModel(id) as
          | { latex?: string }
          | undefined;
        return `${id} ${item?.latex}`;
      })
      .join("\n");
  }

  /** `whole`: every corner's, for the page to ask, and not sheets apart. */
  private solidOf(solid: DrawnSolid, place: Place3D, whole = false): Shape {
    const { nodes, cell } = solid;
    const sheets =
      whole || this.seen.filter(isSheet).length > DrawnSolid.MOST_SHEETS
        ? undefined
        : [];
    const equations: Equation[] = [];
    const plates: Plate[] = [];
    // Those the card can do by itself, and what is left for here.
    const left = this.seen.filter((branch) => {
      if (isSheet(branch)) return true;
      const plate =
        solid.plates && !whole && plateOf(branch, place, { nodes, cell });
      if (plate && plates.length < MOST_PLATES) {
        plates.push(plate);
        return false;
      }
      const equation = equationOf(branch, place, { nodes, cell });
      if (!equation || !solid.knows(equation) || whole) return true;
      return equations.push(equation) > DrawnSolid.MOST_EQUATIONS;
    });
    equations.splice(DrawnSolid.MOST_EQUATIONS);
    const level =
      sheets && equations.length + plates.length === 0
        ? loneLevel(left, place, { nodes, cell })
        : undefined;
    const values =
      (level ?? (sheets && left.every(isNothing)))
        ? undefined
        : new Float32Array(nodes[0] * nodes[1] * nodes[2]).fill(0.25);
    let missed = 0;
    for (const branch of left)
      if (
        !(level && !isSheet(branch)) &&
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
    return { values, level, sheets, equations, plates };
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
    void this.place(tank);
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
        // What was there before is on its way; what was not is simply there,
        // and so is one that was typed anew.
        const written = this.writes();
        moves =
          this.playing &&
          written === this.written &&
          branches.length === seen.length &&
          branches.every((b, i) => b.branchMode === seen[i].branchMode);
        this.seen = branches;
        this.written = written;
        shape = this.solidOf(tank.solid, tank.place);
        if (moves) this.movedAt = now;
      }
    }
    // As fast as there is time for, where the graph is to be drawn beside it.
    const busy = this.able < 0.9;
    const longest = tank.water.stride(busy ? STEP_BUSY : STEP);
    const asks = (this.config.speed * this.frameLasts) / longest;
    const fits =
      (BUSY * 1000 * this.frameLasts - this.pictureCost) /
      Math.max(this.stepCost * this.dearer(longest), 0.1);
    // Slower at once, before a picture is late; faster again little by little.
    const may = Math.max(SLOWEST, Math.min(1, fits / asks));
    this.able += (may < this.able ? 0.5 : EASES) * (may - this.able);
    if (this.waiting > 2) this.able *= YIELDS;
    if (passed > 0.004 && passed < 0.05)
      this.frameLasts += EASES * (passed - this.frameLasts);
    const moving = moves || now - this.movedAt < STILL_MOVING;
    if (this.playing)
      this.owed = Math.min(
        this.owed + passed * this.config.speed * this.able,
        (moving ? MOST_MOVING : MOST) * Math.max(1, this.config.speed)
      );
    // After a late picture it does not hurry: that made the next one late too.
    if (fits > 1) this.owed = Math.min(this.owed, fits * longest);
    // Water waits for the picture of what moves, and for the graphics card.
    const waits =
      (!fresh && now - this.movedAt < STILL_MOVING) ||
      this.waiting > (moving ? 2 : 3);
    let solved = 0;
    if (shape && (!moves || waits || this.owed <= 0)) {
      tank.solid.put(shape);
      tank.water.since = tank.water.time;
      shape = undefined;
    }
    // A step longer than a frame is not taken in every frame.
    const tooSoon =
      fits < 1 && !shape && (this.waiting > 0 || this.owed < 0.7 * longest);
    if (this.playing && !waits && !tooSoon && this.owed > 0) {
      const { water } = tank;
      if (shape) {
        tank.solid.move(shape, this.owed);
        water.since = water.time;
      }
      const steps = Math.max(1, Math.ceil(this.owed / longest - 0.3));
      water.dt = this.owed / steps;
      for (let k = 0; k < steps; k++) {
        const encoder = water.step(1);
        const told = k === steps - 1 ? water.ask(encoder) : undefined;
        tank.device.queue.submit([encoder.finish()]);
        told?.();
      }
      this.steps = steps;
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

  /** How much more than of late a step of so many seconds may cost. */
  private dearer(dt: number) {
    const { water } = this.tank!;
    return Math.max(1, (RUBS + water.rubsIn(dt)) / (RUBS + water.rubs));
  }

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

  /** From the solver's metres to the screen: its second axis is the graph's z. */
  private standing({ place }: Tank, camera: Camera3D) {
    const [x, y, z] = place.min;
    const [a, b, c] = place.metre;
    const stand = [a, 0, 0, 0, 0, 0, c, 0, 0, b, 0, 0, x, y, z, 1];
    return multiplyMat4(mathToClip(camera), stand);
  }

  private draw() {
    const { tank, camera, context, picture, canvas } = this;
    if (!tank || !camera || !context || !picture || !canvas) return;
    const { device, look, place } = tank;
    const on = this.standing(tank, camera);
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
    const [sent, { steps }] = [performance.now(), this];
    this.steps = 0;
    device.queue.onSubmittedWorkDone().then(() => {
      if (this.tank !== tank) return;
      this.waiting--;
      // Its work began when it was sent, or when that before it was done.
      const now = performance.now();
      const took = now - Math.max(sent, this.doneAt);
      this.doneAt = now;
      // What costs more all at once is believed sooner than what costs less.
      if (steps === 0) {
        this.pictureCost += 0.1 * (Math.min(took, 8) - this.pictureCost);
        return;
      }
      const each = Math.max(took - this.pictureCost, 0.3 * took) / steps;
      const share = each > this.stepCost ? 0.5 : 0.1;
      this.stepCost += share * (each - this.stepCost);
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
    const parent = over.closest<HTMLElement>(".dcg-grapher") ?? canvas;
    this.parent = parent;
    // Before Desmos hears of it, or placing a liquid turns the graph.
    parent.addEventListener("pointerdown", this.onDown, true);
    parent.addEventListener("mousedown", this.onOther, true);
    parent.addEventListener("touchstart", this.onOther, true);
    parent.addEventListener("pointermove", this.onHover);
  }
  private unmount() {
    this.release();
    const { parent } = this;
    if (parent) {
      parent.removeEventListener("pointerdown", this.onDown, true);
      parent.removeEventListener("mousedown", this.onOther, true);
      parent.removeEventListener("touchstart", this.onOther, true);
      parent.removeEventListener("pointermove", this.onHover);
      parent.style.cursor = "";
    }
    this.parent = undefined;
    this.canvas?.remove();
    this.canvas = undefined;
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
