/**
 * The water on the graph paper: the solver's thread, the clock, the canvas and
 * the pointer on it. Nothing of it runs or takes memory until it is started.
 */
import type { Calc } from "#globals";
import { GraphShapes, type Paper } from "./graphShapes";
import {
  Contents,
  lookOf,
  MOST_KINDS,
  stuffOf,
  type Liquid,
  type LiquidLook,
} from "../liquids";
import type { FromSolver, Key, Runs, Shapes, Tank, ToSolver } from "./messages";
import { HeldCurves } from "./HeldCurves";
import { Player } from "./Player";
import { SCENES, sceneOf, type SceneId } from "./scenes";
import { SliderClock, type Ticking } from "./SliderClock";
// @ts-expect-error The build hands this file over as text; see its first lines.
import solverCode from "./solver.inline";
import { WATER, WaterView, type Place } from "./WaterView";

const CANVAS_ID = "dsm-fluids-water-canvas";
const PAPER = "canvas.dcg-graph-inner";
const BOUNDS = "graphpaperBounds.dsm-fluids-water";
const CHANGED = "change.dsm-fluids-water";
/** Desmos's canvas is copied at least this often, in milliseconds. */
const PAPER_AGE = 1000;
/** How often the panel's numbers are written again, in milliseconds. */
const READOUT = 250;
/** Cells across a metre, by detail. */
const CELL = { normal: 0.01, fine: 0.005 } as const;
/** How long after it last moved the view counts as moving, milliseconds. */
const VIEW_RESTS = 120;
/** A shape counts as moving for this long after it last did, milliseconds. */
const STILL_MOVING = 500;
/** As far as a point of a curve goes in a frame at the most, in metres. */
const CLOSE = 0.05;
const REFUSED = {
  full: "The tank is full.",
  single:
    "More than one liquid runs on the graphics card, by WebGL2, which this browser does not have or has switched off.",
};
/** Times a run may be begun again by itself. */
const TRIES = 2;

export type Detail = keyof typeof CELL;

export interface WaterConfig {
  scene: SceneId;
  detail: Detail;
  /** "auto", or how fast to show it: 1 is real time. */
  speed: "auto" | number;
  /** Whether the water meets what is on the graph. */
  solid: boolean;
  /** The tank's lower left corner and a metre's length, in graph units. */
  place?: { x: number; y: number; metre: number };
}

export const DEFAULT_WATER: WaterConfig = {
  scene: "dam",
  detail: "normal",
  speed: "auto",
  solid: true,
};

export function readWaterConfig(text: string): WaterConfig {
  let saved: Partial<WaterConfig> = {};
  try {
    saved = JSON.parse(text) ?? {};
  } catch {
    return { ...DEFAULT_WATER };
  }
  const { scene, detail, speed, solid, place } = saved;
  const real = (x: unknown): x is number =>
    typeof x === "number" && Number.isFinite(x);
  return {
    scene: SCENES.some(({ id }) => id === scene) ? scene! : DEFAULT_WATER.scene,
    detail: detail === "fine" ? "fine" : "normal",
    speed: real(speed) && speed > 0 && speed <= 1 ? speed : "auto",
    solid: solid !== false,
    place:
      place &&
      real(place.x) &&
      real(place.y) &&
      real(place.metre) &&
      place.metre > 0
        ? { x: place.x, y: place.y, metre: place.metre }
        : undefined,
  };
}

export interface WaterHost {
  calc: Calc;
  /** Where Desmos keeps what it has drawn. */
  paper: Paper & Ticking;
  load: () => string;
  save: (text: string) => void;
  /** What is in the tank, and how hard it is pulled down, m/s^2. */
  liquid: () => Liquid;
  gravity: () => number;
  /** How large the tank stands for (liquids.ts SIZES). */
  times: () => number;
  find: (id: string) => Liquid | undefined;
  /** The liquid a drag places, where it is not to push. */
  placing: () => Liquid | undefined;
  /** The panel has something new to show. */
  changed: () => void;
  /** Told before water comes onto the paper. */
  starting: () => void;
  inverted: () => boolean;
  /** How much of the paper the panel hides at its right, in CSS pixels. */
  hidden: () => number;
  /** Whether this calculator has flat paper to stand a tank on. */
  flat: () => boolean;
}

export class WaterSession {
  playing = false;
  message = "";
  /** What a frame costs the page, in milliseconds. */
  frameCost = 0;
  engine: FromSolver["engine"] = "cpu";

  private worker?: Worker;
  private run = 0;
  private tries = 0;
  private tank?: Tank;
  private canvas?: HTMLCanvasElement;
  private paper?: HTMLCanvasElement;
  private parent?: HTMLElement;
  private view?: WaterView;
  private sizes?: ResizeObserver;
  private frame?: number;
  private before = 0;
  private toldAt = 0;
  private paperAt = -Infinity;
  private pointer?: number;
  private readonly player = new Player((duration) =>
    this.tell({ type: "solve", duration })
  );

  private readonly graph: GraphShapes;
  private readonly sliders: SliderClock;
  private readonly curves: HeldCurves;
  /** Shapes sent to the solver so far. */
  private sent = 0;
  private movedAt = -Infinity;
  private shapedAt = -Infinity;
  private wentAt = -Infinity;
  private rows = "";
  private solid: Key["solid"];
  private readonly contents = new Contents();
  private pours?: number;
  private look?: { of: Liquid[]; paints: LiquidLook[] };
  /** Whether anything of the graph was sent to stand in the tank. */
  private standing = false;

  constructor(private readonly host: WaterHost) {
    this.graph = new GraphShapes(host.paper);
    this.curves = new HeldCurves(() => host.paper.getGrapher());
    this.sliders = new SliderClock(host.paper, () =>
      this.running && this.playing && this.standing ? this.player.pace : 1
    );
  }

  private read?: { text: string; config: WaterConfig };
  /** Read afresh only when the text has changed: every frame asks for it. */
  get config() {
    const text = this.host.load();
    if (this.read?.text !== text)
      this.read = { text, config: readWaterConfig(text) };
    return this.read.config;
  }
  private set(changes: Partial<WaterConfig>) {
    this.host.save(JSON.stringify({ ...this.config, ...changes }));
  }

  get running() {
    return this.canvas !== undefined;
  }
  get time() {
    return this.player.shown?.time ?? 0;
  }
  get speed() {
    return this.player.speed;
  }
  get stalls() {
    return this.player.stalls;
  }

  /** Begins a scene; the one last chosen where none is named. */
  start(scene: SceneId = this.config.scene) {
    if (!this.host.flat()) return;
    this.host.starting();
    this.set({ scene });
    this.message = "";
    this.tries = 0;
    if (!this.mount()) {
      this.message = "Water needs the 2D graph paper to stand on.";
      this.host.changed();
      return;
    }
    if (!this.inView) this.fitToView();
    this.sliders.attach();
    this.playing = true;
    this.begin();
  }

  private begin() {
    const { scene, detail, speed } = this.config;
    this.run++;
    this.tank = undefined;
    this.player.reset();
    this.player.wanted = speed;
    this.worker ??= this.hire();
    this.graph.forget();
    const shapes = this.shapes() ?? { fills: [], walls: [] };
    this.curves.release();
    this.stand(shapes);
    this.solid = undefined;
    this.contents.begin(this.host, scene === "empty");
    this.tell({
      type: "start",
      liquid: this.runs,
      run: this.run,
      scene,
      cell: CELL[detail],
      shapes,
    });
    this.tell({ type: "ready" });
    this.before = 0;
    this.request();
    this.host.changed();
  }

  /**
   * What the graphics card needs is compiled when the panel opens, or the first
   * second of water stumbled while it was.
   */
  warm() {
    if (this.worker) return;
    if (!this.host.flat()) return;
    this.worker = this.hire();
    this.tell({ type: "ready" });
  }
  /** The panel closed with nothing begun. */
  cool() {
    if (this.running) return;
    this.worker?.terminate();
    this.worker = undefined;
  }

  stop() {
    this.playing = false;
    this.endPress();
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.worker?.terminate();
    this.worker = undefined;
    this.unmount();
    this.curves.release();
    this.player.reset();
    this.host.changed();
  }

  /** Empties the tank and leaves nothing behind in Desmos. */
  dispose() {
    this.stop();
    this.sliders.detach();
    this.curves.detach();
  }

  private get runs(): Runs {
    const times = this.host.times();
    return {
      times,
      liquids: this.contents.list.map((l) => stuffOf(l, times)),
      gravity: this.host.gravity(),
    };
  }
  /** Another liquid or gravity, in the tank as it is. */
  pour() {
    if (!this.running) return;
    const { contents, host } = this;
    const whole = contents.fill(host.liquid());
    contents.renew(host.find);
    this.tell({ type: "liquid", liquid: this.runs, whole });
    this.request();
  }

  setPlaying(playing: boolean) {
    this.playing = playing;
    // Paused, the graph is the user's to move.
    if (!playing) this.curves.release();
    this.before = 0;
    this.request();
    this.host.changed();
  }
  setDetail(detail: Detail) {
    this.set({ detail });
    if (this.running) this.start();
    this.host.changed();
  }
  setSolid(solid: boolean) {
    this.set({ solid });
    this.graph.forget();
    this.request();
    this.host.changed();
  }
  setSpeed(speed: WaterConfig["speed"]) {
    this.set({ speed });
    this.player.wanted = speed;
    this.host.changed();
  }

  /** Stands the tank in the middle of what is seen of the graph. */
  /** Whether most of the tank as last placed is on the paper now. */
  private get inView() {
    const { place, scene } = this.config;
    if (!place) return false;
    const { left, right, bottom, top } =
      this.host.calc.graphpaperBounds.mathCoordinates;
    const width = sceneOf(scene).width * place.metre;
    const height = sceneOf(scene).height * place.metre;
    const across = Math.min(right, place.x + width) - Math.max(left, place.x);
    const up = Math.min(top, place.y + height) - Math.max(bottom, place.y);
    // And not a speck of it, in a view zoomed far out since.
    return (
      across > 0.7 * width && up > 0.7 * height && width > 0.2 * (right - left)
    );
  }

  fitToView() {
    const { calc, hidden } = this.host;
    const {
      left,
      right: edge,
      bottom,
      top,
    } = calc.graphpaperBounds.mathCoordinates;
    const { width: seen } = calc.graphpaperBounds.pixelCoordinates;
    const right =
      edge - (Math.min(0.6 * seen, hidden()) / seen) * (edge - left);
    const scene = sceneOf(this.config.scene);
    const cell = CELL[this.config.detail];
    const width = scene.width + 2 * cell;
    const height = scene.height + cell;
    const metre =
      0.86 * Math.min((right - left) / width, (top - bottom) / height);
    this.set({
      place: {
        x: (left + right - metre * width) / 2,
        y: (bottom + top - metre * height) / 2,
        metre,
      },
    });
    this.request();
    this.host.changed();
  }

  // ---- the solver's thread ------------------------------------------------

  private hire() {
    const url = URL.createObjectURL(
      new Blob([solverCode as string], { type: "text/javascript" })
    );
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (event: MessageEvent<FromSolver>) =>
      this.receive(event.data);
    worker.onerror = (event) =>
      this.again(`The water's solver failed: ${event.message}`);
    return worker;
  }

  private tell(message: ToSolver) {
    this.worker?.postMessage(message);
  }

  private receive(solved: FromSolver) {
    if (solved.run !== this.run) return;
    if (solved.broken !== undefined) {
      this.again(solved.broken);
      return;
    }
    this.tank = solved.tank;
    this.engine = solved.engine;
    if (solved.refused) this.message = REFUSED[solved.refused];
    else if (Object.values(REFUSED).includes(this.message)) this.message = "";
    const { key } = solved;
    if (key.solid === undefined) key.solid = this.solid;
    else this.solid = key.solid;
    this.player.receive(solved);
    this.request();
  }

  /** Something gave way: a new thread, from the scene's start. */
  private again(why: string) {
    this.worker?.terminate();
    this.worker = undefined;
    // It was only getting ready.
    if (!this.running) return;
    if (this.tries++ >= TRIES) {
      this.playing = false;
      this.message = `${why} It has stopped; Restart tries again.`;
      this.host.changed();
      return;
    }
    this.message = `${why} It began again.`;
    this.begin();
  }

  // ---- drawing ------------------------------------------------------------

  private request() {
    if (this.frame !== undefined || !this.canvas) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = undefined;
      this.draw(now);
    });
  }

  /** What the graph has standing in the tank, where that has changed. */
  private shapes(): Shapes | undefined {
    const { place, solid } = this.config;
    if (!place) return undefined;
    if (!solid) {
      const had = this.solid;
      return had ? { fills: [], walls: [] } : undefined;
    }
    const read = this.graph.read(place);
    if (!read) return undefined;
    const { left, right, bottom, top } =
      this.host.calc.graphpaperBounds.mathCoordinates;
    const { x, y, metre } = place;
    // Desmos draws a curve only as far as it is seen.
    return {
      ...read,
      seen: [
        (left - x) / metre,
        (bottom - y) / metre,
        (right - x) / metre,
        (top - y) / metre,
      ],
    };
  }

  /** Numbers what is about to be sent, and notes what is drawn with it. */
  private stand(shapes: Shapes) {
    shapes.number = ++this.sent;
    this.curves.note(shapes.number);
    this.standing = shapes.fills.length + shapes.walls.length > 0;
  }

  /**
   * Whether what the rows say has changed, however that came about: a value
   * dragged, typed, or set by a program. Desmos tells of the view the same way.
   */
  private rewritten() {
    let rows = "";
    for (const item of this.host.calc.controller.getAllItemModels())
      if ("latex" in item) rows += `${item.id}:${item.latex ?? ""};`;
    const news = rows !== this.rows;
    this.rows = rows;
    return news;
  }

  /**
   * Whether the graph moves by itself, or did a moment ago. Then its curves are
   * held to the water's while the view moves too, or they come apart.
   */
  private goes(now: number) {
    const { controller } = this.host.calc;
    if (
      controller.getPlayingSliders().length > 0 ||
      controller.getTickerPlaying?.() === true
    )
      this.wentAt = now;
    return now - this.wentAt < STILL_MOVING;
  }

  private draw(now: number) {
    const begun = performance.now();
    // Curves are drawn only as far as they are seen: while the view alone moves
    // those from before would end short of its edge.
    const free = !this.goes(begun) && begun - this.movedAt < VIEW_RESTS;
    if (this.playing && this.tank) {
      const shapes = this.shapes();
      if (shapes) {
        shapes.due = this.player.due(begun - this.shapedAt < STILL_MOVING);
        this.stand(shapes);
        this.tell({ type: "shapes", shapes });
        this.shapedAt = begun;
      }
      // What moves is shown nearer to where the solver has it.
      this.player.dragging =
        this.pointer !== undefined || begun - this.shapedAt < STILL_MOVING;
    }
    if (this.playing) {
      if (this.before > 0) this.player.tick((now - this.before) / 1000);
      this.before = now;
    }
    const { shown } = this.player;
    const { canvas, view, tank } = this;
    if (canvas && view && tank && shown && canvas.width > 0) {
      const { from, to, mix } = shown;
      const number =
        (from.shapes ?? 0) + mix * ((to.shapes ?? 0) - (from.shapes ?? 0));
      const metre = this.config.place?.metre ?? 1;
      const moved =
        this.playing &&
        this.curves.show(free ? undefined : number, CLOSE * metre);
      if ((moved || now - this.paperAt > PAPER_AGE) && this.paper) {
        this.paperAt = now;
        view.setPaper(this.paper);
      }
      const inverted = this.host.inverted();
      canvas.style.filter = inverted ? "invert(1)" : "";
      const { list } = this.contents;
      if (list !== this.look?.of)
        this.look = {
          of: list,
          // Water has a way of its own of being drawn.
          paints: list.map((l) => (l.id === "water" ? WATER : lookOf(l))),
        };
      view.draw(shown, tank, this.place(tank), inverted, this.look.paints);
    }
    this.frameCost += 0.05 * (performance.now() - begun - this.frameCost);
    if (now - this.toldAt > READOUT) {
      this.toldAt = now;
      this.host.changed();
    }
    if (this.playing) this.request();
  }

  /** The tank in the canvas's pixels. */
  private place(tank: Tank): Place {
    const { left, right, bottom, top } =
      this.host.calc.graphpaperBounds.mathCoordinates;
    const { x, y, metre } = this.config.place ?? { x: 0, y: 0, metre: 1 };
    const across = this.canvas!.width / (right - left);
    const up = this.canvas!.height / (top - bottom);
    return {
      x: (x - left) * across,
      y: (y - bottom) * up,
      width: tank.width * metre * across,
      height: tank.height * metre * up,
    };
  }

  private mount(): boolean {
    if (this.canvas) return true;
    const paper = document.querySelector<HTMLCanvasElement>(PAPER);
    const box = paper?.parentElement;
    if (!paper || !box) return false;
    const canvas = document.createElement("canvas");
    canvas.id = CANVAS_ID;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none";
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      premultipliedAlpha: true,
    });
    if (!gl) return false;
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.view = undefined;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.view = new WaterView(gl);
      this.paperAt = -Infinity;
      this.request();
    });
    this.view = new WaterView(gl);
    paper.after(canvas);
    this.canvas = canvas;
    this.paper = paper;
    this.paperAt = -Infinity;
    // The layer that hears the pointer lies beside the canvas, not under it.
    const parent = paper.closest<HTMLElement>(".dcg-grapher") ?? box;
    this.parent = parent;
    this.resize();
    this.sizes = new ResizeObserver(() => {
      this.resize();
      this.request();
    });
    this.sizes.observe(box);
    // Desmos draws in the frame after either of these; copied then.
    const stale = () => {
      this.paperAt = Math.min(this.paperAt, performance.now() - PAPER_AGE + 20);
      this.request();
    };
    this.host.calc.observe(BOUNDS, () => {
      this.movedAt = performance.now();
      stale();
    });
    this.rewritten();
    this.host.calc.observeEvent(CHANGED, () => {
      if (this.rewritten()) this.wentAt = performance.now();
      stale();
    });
    // Before Desmos hears of it, or a pull through the water moves the paper.
    parent.addEventListener("pointerdown", this.onDown, true);
    parent.addEventListener("mousedown", this.onOther, true);
    parent.addEventListener("touchstart", this.onOther, true);
    parent.addEventListener("pointermove", this.onHover);
    return true;
  }

  private unmount() {
    const { parent } = this;
    if (parent) {
      this.host.calc.unobserve(BOUNDS);
      this.host.calc.unobserveEvent(CHANGED);
      parent.removeEventListener("pointerdown", this.onDown, true);
      parent.removeEventListener("mousedown", this.onOther, true);
      parent.removeEventListener("touchstart", this.onOther, true);
      parent.removeEventListener("pointermove", this.onHover);
      parent.style.cursor = "";
    }
    this.sizes?.disconnect();
    // A browser keeps only some sixteen of these alive.
    this.canvas
      ?.getContext("webgl2")
      ?.getExtension("WEBGL_lose_context")
      ?.loseContext();
    this.canvas?.remove();
    this.canvas = this.paper = this.parent = undefined;
    this.view = undefined;
    this.tank = undefined;
  }

  private resize() {
    const { canvas } = this;
    if (!canvas) return;
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    this.paperAt = -Infinity;
  }

  // ---- the pointer --------------------------------------------------------

  /** Where the pointer is in the tank, in metres. */
  private at(e: PointerEvent): [number, number] | undefined {
    const { canvas, tank } = this;
    const { place } = this.config;
    if (!canvas || !tank || !place) return undefined;
    const box = canvas.getBoundingClientRect();
    const { left, right, bottom, top } =
      this.host.calc.graphpaperBounds.mathCoordinates;
    const x = left + ((e.clientX - box.left) / box.width) * (right - left);
    const y = top - ((e.clientY - box.top) / box.height) * (top - bottom);
    return [(x - place.x) / place.metre, (y - place.y) / place.metre];
  }
  private inside(at: [number, number] | undefined) {
    const { tank } = this;
    if (!at || !tank) return false;
    const [x, y] = at;
    return (
      x > tank.h && x < tank.width - tank.h && y > tank.h && y < tank.height
    );
  }

  private hold(active: boolean, [x, y]: readonly [number, number]) {
    this.tell({ type: "drag", drag: { active, x, y, pours: this.pours } });
  }

  private readonly onDown = (e: PointerEvent) => {
    if (e.button !== 0 || this.pointer !== undefined || !this.playing) return;
    // Buttons and labels of Desmos over the paper are its own.
    if (!(e.target instanceof Element) || !e.target.closest(".dcg-graph-outer"))
      return;
    const at = this.at(e);
    if (!at || !this.inside(at)) return;
    this.pointer = e.pointerId;
    e.stopPropagation();
    e.preventDefault();
    this.pours = this.toPlace();
    this.hold(true, at);
    window.addEventListener("pointermove", this.onMove, true);
    window.addEventListener("pointerup", this.onUp, true);
    window.addEventListener("pointercancel", this.onUp, true);
  };
  /** The number of the liquid a press is to place, which the solver hears of. */
  private toPlace() {
    const { contents, host } = this;
    const liquid = host.placing();
    if (!liquid) return undefined;
    const before = contents.list;
    const number = contents.add(liquid);
    if (number === undefined)
      this.message = `A tank holds ${MOST_KINDS} liquids at once. Restart to begin with others.`;
    else if (contents.list !== before)
      this.tell({ type: "liquid", liquid: this.runs, whole: false });
    return number;
  }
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
    if (at) this.hold(true, at);
  };
  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer) return;
    e.stopPropagation();
    this.endPress();
  };
  private endPress() {
    if (this.pointer === undefined) return;
    this.pointer = undefined;
    this.hold(false, [0, 0]);
    window.removeEventListener("pointermove", this.onMove, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
  }
  private readonly onHover = (e: PointerEvent) => {
    if (this.pointer !== undefined || !this.parent) return;
    const over = this.playing && this.inside(this.at(e));
    const cursor = this.host.placing() ? "copy" : "grab";
    this.parent.style.cursor = over ? cursor : "";
  };
}
