/**
 * What is on the sheet and what is being done with it. It outlives the panel: closing the panel leaves
 * the machine running on the paper, and only disabling the plugin takes it away.
 */
import type { Calc } from "#globals";
import type { Part } from "../../mechanics";
import { draw, hit, trackOf, type View } from "./drawing";
import {
  addPart,
  canCarry,
  emptyMachine,
  isBob,
  readMachine,
  removePart,
  type Machine,
  type Point,
  type ShelfType,
} from "./model";
import { Overlay } from "./Overlay";
import { Simulation } from "./Simulation";
import { sendToGraph } from "./toGraph";

const TRAIL = 400;
const UNDO = 60;
const round = (x: number) => +x.toFixed(3);

export interface Host {
  calc: Calc;
  load: () => string;
  save: (text: string) => void;
  /** how much of the paper's right side the panel hides, CSS pixels */
  hidden: () => number;
}

/** what a tool asks for next */
const ASKS: Record<ShelfType, string> = {
  anchor: "Click where the pivot goes.",
  rod: "Click what the rod hangs from, or an empty place for a new pivot.",
  elastic:
    "Click what the spring hangs from, or an empty place for a new pivot.",
  cart: "Click where the cart goes.",
  slider: "Click the cart that the block slides on.",
  spring: "Click the cart that the spring holds.",
  ball: "Click where the ball goes.",
  ground: "Click how high the ground is.",
};

export class Session {
  sim: Simulation;
  playing = false;
  chosen: string | null = null;
  angles = true;
  tool: ShelfType | null = null;
  /** what to tell, below the shelf */
  told = "";
  private from: Part | null = null;
  private pointer: Point | undefined;
  private frame?: number;
  private last = 0;
  private dragging: string | null = null;
  private grabbed: Point = [0, 0];
  private next: Point | undefined;
  private saving?: ReturnType<typeof setTimeout>;
  private readonly trails = new Map<string, Point[]>();
  private readonly undos: string[] = [];
  private readonly overlay: Overlay;
  /** the panel: `shape` where parts or a choice changed, else only numbers did */
  listener?: (shape: boolean) => void;

  constructor(private readonly host: Host) {
    this.sim = new Simulation(readMachine(host.load()));
    this.overlay = new Overlay(
      host.calc,
      (c, view) =>
        draw(c, this.sim, view, {
          chosen: this.chosen,
          angles: this.angles,
          trails: this.trails,
          ghost:
            this.tool && this.pointer
              ? {
                  from: this.from ? this.place(this.from) : undefined,
                  to: this.pointer,
                }
              : undefined,
        }),
      {
        press: (at) => this.press(at),
        drag: (at) => this.drag(at),
        release: () => this.release(),
        over: (at) => this.over(at),
      }
    );
    this.show();
  }

  get machine(): Machine {
    return this.sim.machine;
  }
  private get view(): View {
    return this.overlay.view;
  }
  show() {
    if (!this.overlay.start())
      this.told = "This needs the 2D graphing calculator.";
    this.overlay.request();
  }
  destroy() {
    this.pause();
    if (this.saving !== undefined) {
      clearTimeout(this.saving);
      this.saveNow();
    }
    this.overlay.stop();
    this.listener = undefined;
  }

  // ---------------------------------------------------------------- time
  play() {
    if (this.playing || !this.machine.parts.length) return;
    this.playing = true;
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
    this.listener?.(false);
  }
  pause() {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    if (!this.playing) return;
    this.playing = false;
    if (this.sim.held) this.release();
    this.listener?.(false);
  }
  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }
  reset() {
    this.dragging = null;
    this.sim.restart();
    this.trails.clear();
    this.told = "";
    this.changed(false);
  }
  private readonly tick = (now: number) => {
    // a slow picture never slows the motion down, unless it is slower than 20 a second
    const real = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    this.sim.advance(Math.max(0, real) * this.machine.speed);
    if (this.sim.stuck !== undefined) {
      this.told = this.sim.stuck;
      this.pause();
      this.listener?.(true);
      return;
    }
    for (const p of this.machine.parts) {
      if (
        !isBob(p) ||
        this.machine.parts.some((x) => x.parent === p.id && isBob(x))
      )
        continue;
      let trail = this.trails.get(p.id);
      if (!trail) this.trails.set(p.id, (trail = []));
      trail.push(this.sim.posOf(p.id)!);
      if (trail.length > TRAIL) trail.shift();
    }
    this.overlay.drawNow();
    this.listener?.(false);
    this.frame = requestAnimationFrame(this.tick);
  };

  // ---------------------------------------------------------------- changing it
  private snapshot() {
    const text = JSON.stringify(this.machine);
    if (this.undos[this.undos.length - 1] === text) return;
    this.undos.push(text);
    if (this.undos.length > UNDO) this.undos.shift();
  }
  /** something is being put elsewhere at rest: it is not done yet */
  get moving() {
    return this.dragging !== null;
  }
  get canUndo() {
    return this.undos.length > 0;
  }
  undo() {
    const text = this.undos.pop();
    if (text === undefined) return;
    this.open(readMachine(text), false);
  }
  /** another machine in place of this one */
  open(machine: Machine, undoable = true) {
    this.pause();
    if (undoable) this.snapshot();
    this.sim.letGo();
    this.sim = new Simulation(machine);
    this.chosen = this.from = this.dragging = null;
    this.tool = null;
    this.told = "";
    this.trails.clear();
    const { view } = machine;
    if (undoable && view) this.look(view);
    this.changed(true);
  }
  clear() {
    this.open(emptyMachine());
  }
  /** the view of an example, in the shape that the paper has: x and y stay to one scale */
  private look([left, right, bottom, top]: NonNullable<Machine["view"]>) {
    const { width, height } = this.view;
    if (!(width > 0 && height > 0)) return;
    // in the middle of what can be seen beside the panel, where that is wide enough
    const covered = this.host.hidden();
    const free = width - covered > 260 ? width - covered : width;
    const unit = Math.max((right - left) / free, (top - bottom) / height) / 2;
    const x = (left + right) / 2 + unit * (width - free);
    const y = (bottom + top) / 2;
    this.host.calc.setMathBounds({
      left: x - unit * width,
      right: x + unit * width,
      bottom: y - unit * height,
      top: y + unit * height,
    });
  }
  setProp(id: string, key: string, value: number) {
    const p = this.sim.part(id);
    if (!p || !Number.isFinite(value) || p.props[key] === value) return;
    this.snapshot();
    this.sim.change(() => {
      p.props[key] = value;
    });
    this.changed(true);
  }
  setWorld(key: "g" | "air" | "speed", value: number) {
    if (!Number.isFinite(value) || this.machine[key] === value) return;
    this.snapshot();
    this.sim.change(() => {
      this.machine[key] = value;
    });
    this.changed(false);
  }
  remove() {
    const id = this.chosen;
    if (id === null) return;
    this.snapshot();
    this.sim.letGo();
    this.sim.change(() => {
      for (const gone of removePart(this.machine, id)) this.trails.delete(gone);
    });
    this.chosen = null;
    this.changed(true);
  }
  choose(id: string | null) {
    if (this.chosen === id) return;
    this.chosen = id;
    this.changed(true, false);
  }
  setAngles(on: boolean) {
    this.angles = on;
    this.overlay.request();
  }
  send() {
    this.told = sendToGraph(this.host.calc, this.sim);
    this.listener?.(false);
  }
  private changed(shape: boolean, save = true) {
    if (this.sim.stuck !== undefined) this.told = this.sim.stuck;
    this.overlay.request();
    this.listener?.(shape);
    if (!save) return;
    if (this.saving !== undefined) clearTimeout(this.saving);
    this.saving = setTimeout(() => this.saveNow(), 600);
  }
  private saveNow() {
    this.saving = undefined;
    this.host.save(JSON.stringify(this.machine));
  }

  // ---------------------------------------------------------------- the shelf
  take(tool: ShelfType | null) {
    this.tool = this.tool === tool ? null : tool;
    this.from = null;
    this.pointer = undefined;
    this.told = this.tool ? ASKS[this.tool] : "";
    this.changed(true, false);
  }
  private place(p: Part) {
    return this.sim.posOf(p.id) ?? ([p.props.x ?? 0, p.props.y ?? 0] as Point);
  }
  private add(
    ...of: Parameters<typeof addPart> extends [Machine, ...infer R] ? R : never
  ) {
    let part!: Part;
    this.sim.change(() => {
      part = addPart(this.machine, ...of);
    });
    return part;
  }
  /** a click with a tool in hand */
  private use(tool: ShelfType, at: Point) {
    const x = round(at[0]);
    const y = round(at[1]);
    const on = hit(this.sim, this.view, at);
    let made: Part | undefined;
    if (tool === "rod" || tool === "elastic") {
      if (!this.from) {
        this.snapshot();
        this.from =
          on && canCarry(on) ? on : this.add("anchor", { props: { x, y } });
        this.told = "Now click where its end goes.";
        this.changed(true);
        return;
      }
      const host = this.from;
      const riding = host.type === "cart" || host.type === "slider";
      const [ax, ay] = this.place(host);
      const l = round(Math.max(0.1, Math.hypot(x - ax, y - ay)));
      const th = Math.atan2(x - ax, ay - y);
      made = this.add(
        tool,
        {
          parent: host.id,
          props: {
            ...(tool === "rod" ? { l } : { l0: l }),
            ...(riding && { ox: 0, oy: 0 }),
          },
        },
        tool === "rod" ? { th } : { th, r: l }
      );
    } else if (tool === "spring") {
      const cart = on?.type === "cart" ? on : undefined;
      if (!this.from) {
        if (!cart) {
          this.told = "A spring holds a cart: click one.";
          this.listener?.(false);
          return;
        }
        this.from = cart;
        this.told = "Now click a second cart, or an empty place for a wall.";
        this.changed(false, false);
        return;
      }
      if (cart === this.from) return;
      this.snapshot();
      const [ax] = this.place(this.from);
      const half = this.from.props.w / 2;
      const d = cart ? this.place(cart)[0] : x;
      const gap = Math.abs(d - ax) - half - (cart ? cart.props.w / 2 : 0);
      made = this.add("spring", {
        parent: this.from.id,
        other: cart ? cart.id : null,
        props: {
          k: 15,
          s: round(Math.max(0.1, cart ? Math.abs(d - ax) : gap + half)),
          ...(!cart && { d, side: d > ax ? 1 : 0 }),
        },
      });
    } else if (tool === "slider") {
      if (on?.type !== "cart") {
        this.told = "A block slides on a cart: click one.";
        this.listener?.(false);
        return;
      }
      this.snapshot();
      made = this.add("slider", { parent: on.id }, { u: 0 });
    } else {
      this.snapshot();
      if (tool === "cart") {
        // near the ground it stands on it
        const floor = this.machine.parts.find((p) => p.type === "ground")?.props
          .y;
        made = this.add("cart", { props: { y } }, { x });
        const up = floor === undefined ? Infinity : trackOf(made) - floor;
        if (Math.abs(up) < 0.8) {
          const cart = made;
          this.sim.change(() => {
            cart.props.y = round(cart.props.y - up);
          });
        }
      } else if (tool === "ball")
        made = this.add("ball", {}, { x, y, turn: 0 });
      else
        made = this.add(tool, { props: tool === "anchor" ? { x, y } : { y } });
    }
    this.from = null;
    this.tool = null;
    this.told = "";
    this.chosen = made.id;
    this.sim.settle();
    this.changed(true);
  }

  // ---------------------------------------------------------------- the pointer
  private over(at: Point) {
    if (this.tool) {
      this.pointer = at;
      this.overlay.request();
      return true;
    }
    return hit(this.sim, this.view, at) !== undefined;
  }
  private press(at: Point): boolean {
    if (this.tool) {
      this.use(this.tool, at);
      return true;
    }
    const p = hit(this.sim, this.view, at);
    this.choose(p?.id ?? null);
    if (!p) return false;
    const r = this.place(p);
    this.grabbed = [r[0] - at[0], r[1] - at[1]];
    if (this.playing) {
      if (p.type !== "ground" && p.type !== "spring") this.sim.grab(p.id, at);
    } else {
      this.snapshot();
      this.dragging = p.id;
    }
    return true;
  }
  private drag(at: Point) {
    if (this.sim.held) this.sim.pull(at);
    else if (this.dragging !== null) {
      // one place for each picture, however often the mouse reports
      const waiting = this.next !== undefined;
      this.next = [at[0] + this.grabbed[0], at[1] + this.grabbed[1]];
      if (!waiting) requestAnimationFrame(() => this.putNext());
    }
  }
  private putNext() {
    const to = this.next;
    this.next = undefined;
    if (!to || this.dragging === null) return;
    this.sim.put(this.dragging, to);
    this.trails.clear();
    this.changed(false);
  }
  private release() {
    if (this.sim.held) {
      this.sim.letGo();
      this.changed(false);
    }
    if (this.dragging === null) return;
    this.putNext();
    this.dragging = null;
    this.sim.settle();
    // a press that moved nothing is nothing to undo
    if (this.undos[this.undos.length - 1] === JSON.stringify(this.machine))
      this.undos.pop();
    this.changed(true);
  }
}
