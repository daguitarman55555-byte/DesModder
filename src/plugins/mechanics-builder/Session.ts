/**
 * What is on the sheet and what is being done with it. It outlives the panel: closing the panel leaves
 * the machine running on the paper, and only disabling the plugin takes it away.
 */
import type { Calc } from "#globals";
import {
  COMPS,
  fitStroke,
  type CompType,
  type Hold,
  type Part,
  type Pin,
  type RopeStop,
} from "../../mechanics";
import { draw, hit, trackOf, type Hit, type View } from "./drawing";
import {
  STEP,
  addComp,
  addPart,
  addWire,
  canCarry,
  canTie,
  turnsWith,
  defaultsOf,
  emptyMachine,
  isBob,
  isBody,
  pinAt,
  readMachine,
  removeElectric,
  removePart,
  samePin,
  tidyJoints,
  type Machine,
  type Placed,
  type Point,
  type ShelfType,
  isFree,
  isRail,
  WHEEL,
} from "./model";
import { hitFrame } from "./frameDrawing";
import { HELD, ONWARD, SECOND, askOfFrame, type FrameKind } from "./frameKinds";
import {
  addBar,
  addJoint,
  barsAt,
  isFrameId,
  isJointId,
  isTwin,
  removeFrame,
  unhook,
} from "./frameModel";
import { WIRE_ASKS, WIRE_GOES, askOf, type CircuitKind } from "./circuitKinds";
import { KINDS, type Kind } from "./kinds";
import { Overlay } from "./Overlay";
import { LOCKED, Simulation } from "./Simulation";
import { sendToGraph } from "./toGraph";
import { Trails } from "./trails";
import { Flow, snap, under } from "./wiring";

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
  slider:
    "Click the cart or channel that the block slides in, or an empty place for a channel of its own.",
  spring: "Click where the spring starts: on anything, or in an empty place.",
  ball: "Click where the ball goes.",
  pulley:
    "Click where the pulley's axle goes. Its rope and two blocks come with it.",
  idler:
    "Click a pivot, a cart or a block, or an empty place, for the guide pulley.",
  rope: "Click where the rope starts: a pivot, a bob, a ball, a cart, a block or an empty place.",
  gear: "Click where the gear goes. Close to another gear it goes against it, and they mesh.",
  ground: "Click how high the ground is.",
};
/** and where the kind asks for something else */
const HOW: Record<NonNullable<Kind["how"]>, string> = {
  loose: "Click where the block goes.",
  drawn: "Hold the button down and draw the ground.",
  between: "Click where the ground starts.",
};
const NEXT_STOP =
  "Click each guide pulley or disk that the rope runs over, then what it ends on. Escape cancels.";

/** what a rod or a spring is about to hang from */
interface From {
  part: Part;
  /** a pulley's block */
  slot?: string;
  /** a place on the face of a gear, in its own frame */
  on?: Point;
}
/** whether a key goes into a field or a row of the graph, and is not for the machine */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select"));

/** a stop of the rope that is being laid, and where it is on the page */
type Laid = RopeStop & { at: Point };

export class Session {
  sim: Simulation;
  playing = false;
  chosen: string | null = null;
  angles = true;
  /** the kind of part in hand */
  kind: Kind | null = null;
  /** the part of a circuit in hand, and how it is turned */
  electric: CircuitKind | null = null;
  /** the bar or joint in hand, and the joint that a bar is begun from */
  framing: FrameKind | null = null;
  private spanFrom: string | null = null;
  private turned = 0;
  /** the pin that a wire is being led from, and whether it is by a drag */
  private wireFrom: Pin | null = null;
  private pressed: Point | null = null;
  /** a part of a circuit that is being moved: from where, and how far beside the pointer */
  private carrying: { comp: Placed; from: Point; off: Point } | null = null;
  private held: string | null = null;
  private readonly flow = new Flow();
  /** what to tell, below the shelf */
  told = "";
  private from: From | null = null;
  /** where a straight ground starts */
  private begun: Point | null = null;
  private laid: Laid[] = [];
  private pointer: Point | undefined;
  private frame?: number;
  private last = 0;
  private dragging: string | null = null;
  private slot: string | undefined;
  private grabbed: Point = [0, 0];
  private next: Point | undefined;
  private saving?: ReturnType<typeof setTimeout>;
  private readonly trails = new Trails();
  /** the line that is being drawn */
  private stroke: Point[] | null = null;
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
          trails: this.trails.all,
          flow: this.flow,
          held: this.inHand(),
          ghost:
            this.wireFrom && this.pointer
              ? { from: [this.pinPlace(this.wireFrom)], to: this.pointer }
              : this.framing && this.pointer
                ? {
                    from: this.spanFrom
                      ? [this.sim.frames.posOf(this.spanFrom)!]
                      : [],
                    to: this.pointer,
                  }
                : this.tool && this.pointer
                  ? {
                      from: this.stroke
                        ? this.stroke
                        : this.from
                          ? [this.fromPlace(this.from)]
                          : this.begun
                            ? [this.begun]
                            : this.laid.map((st) => st.at),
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
    window.addEventListener("keydown", this.onKey, true);
    this.show();
  }

  /** the type of the part in hand */
  get tool(): ShelfType | null {
    return this.kind?.type ?? null;
  }
  get machine(): Machine {
    return this.sim.machine;
  }
  get isEmpty() {
    const { parts, comps, joints } = this.machine;
    return !parts.length && !comps.length && !joints.length;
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
    window.removeEventListener("keydown", this.onKey, true);
    this.overlay.stop();
    this.listener = undefined;
  }

  // ---------------------------------------------------------------- time
  play() {
    if (this.playing || this.isEmpty) return;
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
    this.flow.clear();
    this.told = "";
    this.changed(false);
  }
  private readonly tick = (now: number) => {
    // a slow picture never slows the motion down, unless it is slower than 20 a second
    const real = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    const before = this.sim.t;
    this.sim.advance(Math.max(0, real) * this.machine.speed);
    this.flow.step(this.sim, this.sim.t - before);
    if (this.sim.news !== undefined) {
      this.told = this.sim.news;
      this.sim.news = undefined;
    }
    if (this.sim.stuck !== undefined) {
      this.told = this.sim.stuck;
      this.pause();
      this.listener?.(true);
      return;
    }
    const { left, right, width } = this.view;
    this.trails.note(this.sim, (0.15 * (right - left)) / width);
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
    this.kind = this.electric = this.wireFrom = this.carrying = null;
    this.framing = this.spanFrom = null;
    this.laid = [];
    this.told = "";
    this.trails.clear();
    this.flow.clear();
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
    this.told = "";
    if (key === "mw" && isFree(p)) value = Math.max(WHEEL.least, value);
    if (p.type === "gear" && key === "r") {
      if (!this.sim.resizeGear(p, value)) {
        this.undos.pop();
        this.told = "There is no room for a gear of that size here.";
      }
    } else
      this.sim.change(() => {
        p.props[key] = value;
      });
    this.fit();
    this.changed(true);
  }
  /** before it has run, blocks that would now be inside something start beside it */
  private fit() {
    if (this.sim.t !== 0) return;
    this.sim.fitPulleys();
    this.sim.settle();
  }
  /** the chosen rope as long as it is drawn */
  fitRope() {
    if (this.chosen === null) return;
    this.snapshot();
    this.sim.fitRope(this.chosen);
    this.told = "";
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
    this.dragging = null;
    this.told = "";
    this.wireFrom = this.carrying = null;
    if (this.sim.part(id)) {
      this.sim.letGo();
      this.sim.change(() => {
        removePart(this.machine, id);
      });
    } else if (isFrameId(id)) {
      this.sim.letGo();
      this.sim.change(() => removeFrame(this.machine, id));
    } else this.sim.rewire(() => removeElectric(this.machine, id));
    this.chosen = null;
    this.trails.note(this.sim, 0);
    this.changed(true);
  }
  /** a value of a joint or a bar */
  setFrame(id: string, key: string, value: number) {
    const o = this.sim.joint(id) ?? this.sim.bar(id);
    if (!o || !Number.isFinite(value) || o.props[key] === value) return;
    this.edit(() => {
      o.props[key] = value;
    });
  }
  /** something about joints or bars that is not a number */
  edit(what: () => void) {
    this.snapshot();
    this.told = "";
    this.sim.change(() => {
      what();
      unhook(this.machine);
    });
    if (this.sim.t === 0) this.sim.settle();
    this.changed(true);
  }
  setHold(id: string, hold: Hold) {
    const joint = this.sim.joint(id);
    if (joint && joint.hold !== hold) this.edit(() => (joint.hold = hold));
  }
  /** the bars at this joint keep the angles that they have now, or let go of them */
  setStiff(id: string, on: boolean) {
    const joint = this.sim.joint(id);
    if (!joint) return;
    this.snapshot();
    this.sim.drawAnew([id]);
    this.edit(() => {
      if (on) joint.stiff = true;
      else delete joint.stiff;
    });
  }
  /** a value of a part of the circuit */
  setComp(id: string, key: string, value: number) {
    const c = this.sim.comp(id);
    if (!c || !Number.isFinite(value) || c.props[key] === value) return;
    this.snapshot();
    this.told = "";
    this.sim.rewire(() => {
      c.props[key] = value;
    });
    this.changed(true);
  }
  /** what a motor turns; undefined: a flywheel of its own */
  setDrives(id: string, part: string | undefined) {
    const c = this.sim.comp(id);
    if (!c || c.drives === part) return;
    this.snapshot();
    this.sim.rewire(() => {
      if (part === undefined) delete c.drives;
      else c.drives = part;
    }, true);
    this.changed(true);
  }
  /** a quarter turn to the left, of what is in hand or else of what is chosen */
  turn() {
    if (this.electric) {
      this.turned = (this.turned + 1) % 4;
      this.overlay.request();
      return;
    }
    const c = this.sim.comp(this.chosen);
    if (!c || c.type === "joint") return;
    this.snapshot();
    c.turn = (c.turn + 1) % 4;
    this.touching(c);
    this.changed(true);
  }
  pressSwitch(id: string, closed: boolean) {
    if (this.sim.t === 0 && this.sim.comp(id)?.type === "switch")
      this.snapshot();
    this.sim.press(id, closed);
    this.changed(true);
  }
  /** the current in a wire, A */
  readonly currentIn = (id: string) => this.flow.current.get(id) ?? 0;
  isClosed(id: string) {
    return this.sim.board.byId.get(id)?.closed ?? false;
  }
  /** how long a part's trail is seen, s; 0: it has none */
  setTrail(id: string, lasts: number) {
    if (!Number.isFinite(lasts) || this.machine.trails[id] === lasts) return;
    this.snapshot();
    this.machine.trails[id] = lasts;
    this.trails.note(this.sim, 0);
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
    else if (!this.told && this.chosen && this.sim.isLocked(this.chosen))
      this.told = LOCKED;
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
  /** a kind of part to place, or its first kind where only the type is told; again, or null: none */
  take(what: Kind | ShelfType | null) {
    const kind = typeof what === "string" ? KINDS[what][0] : what;
    this.electric = null;
    this.dropWire();
    if (this.framing) this.takeFrame(null);
    // what was begun and led to nothing is nothing to undo
    if (this.from !== null || this.laid.length > 0) this.dropSame();
    this.stroke = this.begun = null;
    this.kind = this.kind === kind ? null : kind;
    this.from = null;
    this.laid = [];
    this.pointer = undefined;
    this.told = this.kind
      ? this.kind.how
        ? HOW[this.kind.how]
        : ASKS[this.kind.type]
      : "";
    this.changed(true, false);
  }
  /** a kind of joint or bar to place; again, or null: none */
  takeFrame(kind: FrameKind | null) {
    const same = this.framing === kind;
    if (this.kind) this.take(null);
    if (this.electric ?? this.wireFrom) this.takeElectric(null);
    this.dropSpan();
    this.framing = same ? null : kind;
    this.pointer = undefined;
    this.told = this.framing ? askOfFrame(this.framing) : "";
    this.changed(true, false);
  }
  /** a bar that was begun and led nowhere leaves no joint behind */
  private dropSpan() {
    const from = this.spanFrom;
    this.spanFrom = null;
    if (from === null) return;
    if (this.begunJoint && !barsAt(this.machine, from).length)
      this.sim.change(() => {
        const { joints } = this.machine;
        this.machine.joints = joints.filter((j) => j.id !== from);
      });
    this.begunJoint = false;
    this.dropSame();
  }
  private begunJoint = false;
  /** a click with a joint or a bar in hand */
  private putFrame(kind: FrameKind, at: Point) {
    const { left, right, width } = this.view;
    const found = hitFrame(this.sim, width / (right - left), at, "joint");
    // a pivot of the machine is a place to pin something to
    const on = found ? undefined : hit(this.sim, this.view, at)?.part;
    const place: Point =
      on?.type === "anchor" ? [on.props.x, on.props.y] : [round(at[0]), round(at[1])]; // prettier-ignore
    const { frame, props, stock, hold = "free", stiff } = kind;
    if (frame === "joint") {
      this.snapshot();
      let id = found?.id;
      this.sim.change(() => {
        const old = this.sim.joint(id);
        if (old) {
          old.hold = hold;
          Object.assign(old.props, props);
          if (stiff) old.stiff = true;
          else delete old.stiff;
          unhook(this.machine);
        } else ({ id } = addJoint(this.machine, place, { hold, props, ...(stiff && { stiff }) })); // prettier-ignore
      });
      this.framed(id!);
      return;
    }
    const from = this.spanFrom;
    if (from === null) {
      this.snapshot();
      this.begunJoint = !found;
      this.spanFrom = found?.id ?? null;
      if (!found)
        this.sim.change(() => {
          const pinned = HELD.has(frame) || on?.type === "anchor";
          this.spanFrom = addJoint(this.machine, place, { hold: pinned ? "pin" : "free" }).id; // prettier-ignore
        });
      this.told = SECOND;
      this.changed(true);
      return;
    }
    if (found?.id === from) {
      if (barsAt(this.machine, from).length) this.framed(from);
      return;
    }
    const start = this.sim.frames.posOf(from)!;
    const end = found ? this.sim.frames.posOf(found.id)! : place;
    const far = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (far < 0.02) return;
    const twin = { a: from, b: found?.id ?? "", type: frame } as const;
    if (
      this.machine.bars.some((b) =>
        isTwin(b, { ...twin, id: "", stock: "steel", props: {} })
      )
    ) {
      // prettier-ignore
      this.say("There is one between these two already.");
      return;
    }
    if (!this.begunJoint) this.snapshot();
    this.begunJoint = false;
    let made = "";
    let to = found?.id;
    // the bar is as long as it lies now, also where the frame has moved since it was drawn
    this.sim.drawAnew([from, ...(to === undefined ? [] : [to])]);
    this.sim.change(() => {
      to ??= addJoint(this.machine, place, { hold: on?.type === "anchor" ? "pin" : "free" }).id; // prettier-ignore
      const bar = addBar(this.machine, frame, from, to, { stock, props });
      if (kind.long !== undefined) bar.props.L = +(far * kind.long).toFixed(4);
      made = bar.id;
    });
    this.sim.settle();
    // bars follow one another; of the others one is enough
    if (frame !== "link" && frame !== "beam") {
      this.framed(made);
      return;
    }
    this.spanFrom = to!;
    this.chosen = made;
    this.told = ONWARD;
    this.changed(true);
  }
  private framed(id: string) {
    this.spanFrom = this.framing = null;
    this.begunJoint = false;
    this.told = "";
    this.chosen = id;
    this.sim.settle();
    this.changed(true);
  }
  /** a kind of part of a circuit to place; again, or null: none */
  takeElectric(kind: CircuitKind | null) {
    const same = this.electric === kind;
    if (this.kind) this.take(null);
    if (this.framing) this.takeFrame(null);
    this.dropWire();
    this.electric = same ? null : kind;
    this.turned = kind?.comp === "npn" || kind?.comp === "nmos" ? 0 : this.turned; // prettier-ignore
    this.pointer = undefined;
    this.told = this.electric ? askOf(this.electric) : "";
    this.changed(true, false);
  }
  private inHand(): Placed | undefined {
    const { electric, pointer } = this;
    if (!electric || electric.comp === "wire" || !pointer) return undefined;
    return {
      id: "",
      type: electric.comp,
      x: snap(pointer[0]),
      y: snap(pointer[1]),
      turn: this.turned,
      props: { nm: 625, ...electric.props },
      closed: electric.closed,
    };
  }

  // ---------------------------------------------------------------- circuits
  private pinPlace([id, k]: Pin): Point {
    return pinAt(this.sim.comp(id)!, k);
  }
  /** pins of others that lie where this part's do are joined with them */
  private touching(c: Placed) {
    const { comps, wires } = this.machine;
    const found: [Pin, Pin][] = [];
    COMPS[c.type].pins.forEach((_, k) => {
      const [x, y] = pinAt(c, k);
      for (const o of comps)
        if (o !== c)
          COMPS[o.type].pins.forEach((_, j) => {
            const [a, b] = pinAt(o, j);
            if (Math.hypot(a - x, b - y) < 1e-6)
              found.push([
                [c.id, k],
                [o.id, j],
              ]);
          });
    });
    const joined = ([a, b]: [Pin, Pin]) =>
      wires.some(
        (w) =>
          (samePin(w.a, a) && samePin(w.b, b)) ||
          (samePin(w.a, b) && samePin(w.b, a))
      );
    const fresh = found.filter((f) => !joined(f));
    if (fresh.length)
      this.sim.rewire(() => {
        for (const [a, b] of fresh) addWire(this.machine, a, b);
      });
  }
  /** a click with a part of a circuit in hand */
  private putElectric(kind: CircuitKind, type: CompType, at: Point) {
    const { left, right, width } = this.view;
    const turned = [
      hitFrame(this.sim, width / (right - left), at)?.id,
      hit(this.sim, this.view, at)?.part.id,
    ].find((id) => id !== undefined && turnsWith(this.machine, id));
    const drives = type === "motor" ? turned : undefined;
    const on = this.sim.part(drives);
    let place: Point = [snap(at[0]), snap(at[1])];
    if (type === "joint" && under(this.sim, this.view, at)?.what === "wire") {
      this.snapshot();
      const [id] = this.pinHere(at, false)!;
      this.electric = null;
      this.told = "";
      this.chosen = id;
      this.changed(true);
      return;
    }
    const { comps } = this.machine;
    const free = ([x, y]: Point) =>
      !comps.some(
        (c) => Math.abs(c.x - x) < 4 * STEP && Math.abs(c.y - y) < 3 * STEP
      );
    if (drives !== undefined) {
      // beside what it turns, where there is room
      const [x, y] = this.sim.axleOf(drives)!;
      const { r, R, rw } = on?.props ?? {};
      const far = 0.9 + (on?.type === "gear" ? r : on?.type === "pulley" ? R : (rw ?? 0)); // prettier-ignore
      const spots = [
        [0, -1],
        [1.4, 0],
        [-1.4, 0],
        [0, 1],
        [0, -2],
      ].map(([a, b]): Point => [snap(x + a * far), snap(y + b * far)]);
      place = spots.find(free) ?? spots[0];
    }
    if (comps.some((c) => c.x === place[0] && c.y === place[1])) {
      this.say("There is a part there already. Click another place.");
      return;
    }
    this.snapshot();
    let made!: Placed;
    this.sim.rewire(() => {
      made = addComp(this.machine, type, place, {
        props: kind.props,
        turn: this.turned,
        ...(kind.closed && { closed: true }),
        ...(drives !== undefined && { drives }),
      });
    }, drives !== undefined);
    this.touching(made);
    this.electric = null;
    this.told = "";
    this.chosen = made.id;
    this.changed(true);
  }
  /** the pin that a click here means: one, the nearest of a part, or a new joint on a wire */
  private pinHere(at: Point, corner: boolean): Pin | undefined {
    const found = under(this.sim, this.view, at);
    if (found?.what === "pin") return found.pin;
    if (found?.what === "comp") {
      const { comp } = found;
      const far = (k: number) => {
        const [x, y] = pinAt(comp, k);
        return Math.hypot(x - at[0], y - at[1]);
      };
      const all = COMPS[comp.type].pins.map((_, k) => k);
      return [comp.id, all.reduce((a, b) => (far(b) < far(a) ? b : a))];
    }
    if (found) {
      const { wire } = found;
      let joint!: Placed;
      this.sim.rewire(() => {
        joint = addComp(this.machine, "joint", found.at.map(round) as Point);
        this.machine.wires = this.machine.wires.filter((w) => w !== wire);
        addWire(this.machine, wire.a, [joint.id, 0]);
        addWire(this.machine, [joint.id, 0], wire.b);
      });
      return [joint.id, 0];
    }
    if (!corner) return undefined;
    let joint!: Placed;
    this.sim.rewire(() => {
      joint = addComp(this.machine, "joint", [snap(at[0]), snap(at[1])]);
    });
    return [joint.id, 0];
  }
  /** the wire in hand goes to here. `corner`: in an empty place it bends and goes on */
  private leadTo(at: Point, corner: boolean) {
    const from = this.wireFrom!;
    const empty = !under(this.sim, this.view, at);
    if (empty && !corner) {
      this.dropWire();
      return;
    }
    const to = this.pinHere(at, corner)!;
    if (samePin(from, to)) return;
    this.sim.rewire(() => {
      addWire(this.machine, from, to);
    });
    if (empty) this.wireFrom = to;
    else {
      this.wireFrom = null;
      this.electric = null;
      this.told = "";
      this.dropSame();
    }
    this.changed(true);
  }
  /** a wire that leads nowhere goes, with the corners that it has made */
  private dropWire() {
    if (!this.wireFrom) return;
    this.wireFrom = null;
    this.sim.rewire(() => tidyJoints(this.machine));
    this.dropSame();
    this.told = "";
    this.changed(true);
  }
  /** a press on the circuit: true where it was for it */
  private pressElectric(at: Point): boolean {
    const { electric } = this;
    this.pressed = at;
    this.pointer = at;
    if (this.wireFrom) {
      this.leadTo(at, true);
      this.pressed = null;
      return true;
    }
    if (electric && electric.comp !== "wire") {
      this.putElectric(electric, electric.comp, at);
      return true;
    }
    const found = under(this.sim, this.view, at);
    if (electric !== null || found?.what === "pin") {
      if (!found) {
        this.say(WIRE_ASKS);
        return true;
      }
      this.toPaper();
      this.snapshot();
      this.wireFrom = this.pinHere(at, false)!;
      this.told = WIRE_GOES;
      this.changed(true);
      return true;
    }
    // small things of the machine lie over a wire
    if (!found || (found.what === "wire" && hit(this.sim, this.view, at)?.part.type === "ball")) return false; // prettier-ignore
    this.toPaper();
    if (found.what === "wire") {
      this.choose(found.wire.id);
      return true;
    }
    const { comp } = found;
    this.choose(comp.id);
    this.snapshot();
    if (comp.type === "button") {
      this.held = comp.id;
      this.pressSwitch(comp.id, true);
    }
    const from: Point = [comp.x, comp.y];
    this.carrying = { comp, from, off: [comp.x - at[0], comp.y - at[1]] };
    return true;
  }
  private dragElectric(at: Point): boolean {
    if (this.wireFrom) {
      this.pointer = at;
      this.overlay.request();
      return true;
    }
    const { carrying } = this;
    if (!carrying) return false;
    const { comp, off } = carrying;
    const [x, y] = [snap(at[0] + off[0]), snap(at[1] + off[1])];
    if (x === comp.x && y === comp.y) return true;
    // a click with an unsteady hand moves nothing
    if (this.near(at)) return true;
    comp.x = x;
    comp.y = y;
    this.overlay.request();
    this.listener?.(false);
    return true;
  }
  private near(at: Point) {
    const { left, right, width } = this.view;
    const [x, y] = this.pressed ?? at;
    return (Math.hypot(at[0] - x, at[1] - y) * width) / (right - left) < 6;
  }
  private releaseElectric(): boolean {
    if (this.held !== null) {
      const id = this.held;
      this.held = null;
      this.pressSwitch(id, false);
    }
    if (this.wireFrom) {
      // pressed and let go on the pin, it follows the pointer from here on
      if (this.pressed && this.pointer && !this.near(this.pointer))
        this.leadTo(this.pointer, false);
      this.pressed = null;
      return true;
    }
    const { carrying } = this;
    this.carrying = null;
    if (!carrying) return false;
    const { comp, from } = carrying;
    const moved = comp.x !== from[0] || comp.y !== from[1];
    if (moved) this.touching(comp);
    this.dropSame();
    if (!moved && comp.type === "switch")
      this.pressSwitch(comp.id, !this.isClosed(comp.id));
    this.changed(true);
    return true;
  }
  /** the keys are for the part from here on, and not for the row of the graph that had them */
  private toPaper() {
    if (isTyping(document.activeElement))
      (document.activeElement as HTMLElement).blur();
    // a row that stays chosen would be deleted by a second Backspace
    this.host.calc.controller.dispatch({ type: "set-none-selected" });
  }

  /** the key that took the last part away is still down */
  private erased = false;
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === "Backspace" || e.key === "Delete") {
      if (!e.repeat) this.erased = false;
      const busy = this.tool ?? this.electric ?? this.wireFrom ?? this.framing;
      const erase = !e.repeat && this.chosen !== null && !busy;
      if (e.ctrlKey || e.altKey || e.metaKey || isTyping(e.target)) return;
      if (erase) {
        this.remove();
        this.erased = true;
      }
      // held down, it is not to go on to the rows of the graph
      if (!this.erased) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
    if (plain && !isTyping(e.target)) {
      const turns = this.electric ?? this.sim.comp(this.chosen);
      const r = e.key.toLowerCase() === "r" && Boolean(turns);
      const stop =
        e.key === "Escape" &&
        Boolean(this.electric ?? this.wireFrom ?? this.framing);
      if (r) this.turn();
      else if (stop && this.framing) this.takeFrame(null);
      else if (stop) this.takeElectric(null);
      if (r || stop) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
    }
    if (!this.tool) return;
    const typing =
      e.target instanceof HTMLInputElement &&
      e.target.closest(".dsm-mechanics-menu");
    if (typing) return;
    if (e.key === "Escape") this.take(null);
    else if (e.key === "Enter" && this.laid.length > 1) this.tieRope();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  private place(p: Part): Point {
    return this.sim.posOf(p.id) ?? [p.props.x ?? 0, p.props.y ?? 0];
  }
  private fromPlace({ part, slot, on }: From): Point {
    if (slot) return this.sim.posOf(`${part.id}:${slot}`)!;
    return on ? this.sim.local(part.id, ...on) : this.place(part);
  }
  /** the last thing to undo goes, where it is what there is now */
  private dropSame() {
    if (this.undos[this.undos.length - 1] === JSON.stringify(this.machine))
      this.undos.pop();
  }
  private say(text: string) {
    this.told = text;
    this.listener?.(false);
  }
  /** what a rod can hang from here, or why it cannot */
  private hangFrom(on: Hit | undefined, at: Point): From | string | undefined {
    const p = on?.part;
    if (!on || !p || p.type === "ground" || p.type === "spring")
      return undefined;
    if (p.type === "pulley")
      return on.slot
        ? { part: p, slot: on.slot }
        : "Hang it from one of the pulley's blocks.";
    if (p.type === "gear") {
      const [x, y] = this.sim.toLocal(p.id, at);
      const far = Math.hypot(x, y);
      const k = Math.min(1, (0.9 * p.props.r) / Math.max(far, 1e-9));
      return { part: p, on: [round(x * k), round(y * k)] };
    }
    if (p.type === "idler") {
      const host = this.sim.part(p.parent)!;
      return isBody(host)
        ? { part: host, on: [p.props.ox, p.props.oy] }
        : { part: host };
    }
    return canCarry(p) ? { part: p } : undefined;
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
    const found = hit(this.sim, this.view, at);
    const on = found?.part;
    const own = this.kind?.props;
    let made: Part | undefined;
    if (tool === "rope") {
      this.layRope(found, at);
      return;
    }
    if (tool === "rod" || tool === "elastic") {
      if (!this.from) {
        const from = this.hangFrom(found, at);
        if (typeof from === "string") {
          this.say(from);
          return;
        }
        this.snapshot();
        this.from = from ?? { part: this.add("anchor", { props: { x, y } }) };
        this.told = "Now click where its end goes.";
        this.changed(true);
        return;
      }
      const { part: host, slot, on: face } = this.from;
      const [ox, oy] = face ?? [0, 0];
      const riding = isBody(host) || host.type === "gear";
      const [ax, ay] = this.fromPlace(this.from);
      const l = round(Math.max(0.1, Math.hypot(x - ax, y - ay)));
      const th = Math.atan2(x - ax, ay - y);
      made = this.add(
        tool,
        {
          parent: slot ? `${host.id}:${slot}` : host.id,
          props: {
            ...own,
            ...(tool === "rod" ? { l } : { l0: l }),
            ...(riding && { ox, oy }),
          },
        },
        tool === "rod" ? { th } : { th, r: l }
      );
    } else if (tool === "spring") {
      const stop = this.stopAt(found, at, true);
      if (typeof stop === "string") {
        this.say(stop);
        return;
      }
      if (!this.laid.length) {
        this.snapshot();
        this.laid.push(stop ?? this.pinAt([x, y]));
        this.told = "Now click where its other end goes.";
        this.changed(true);
        return;
      }
      const [begin] = this.laid;
      if (stop?.id === begin.id) return;
      const cart = isRail(on) ? on : undefined;
      const first = this.sim.part(begin.id)!;
      if (!isRail(first) || (stop && !cart)) {
        const end = stop ?? this.pinAt([x, y]);
        const path = [begin, end].map(({ at: _, ...st }): RopeStop => st);
        const far = Math.hypot(
          end.at[0] - begin.at[0],
          end.at[1] - begin.at[1]
        );
        this.finish(
          this.add("spring", {
            path,
            props: { k: 15, ...own, s: round(Math.max(0.05, far)) },
          })
        );
        return;
      }
      // between two carts on rails, or a wall and one: level, as the textbooks have it
      const [ax] = this.place(first);
      const half = first.props.w / 2;
      const d = cart ? this.place(cart)[0] : x;
      const gap = Math.abs(d - ax) - half - (cart ? cart.props.w / 2 : 0);
      made = this.add("spring", {
        parent: first.id,
        other: cart ? cart.id : null,
        props: {
          k: 15,
          ...own,
          s: round(Math.max(0.1, cart ? Math.abs(d - ax) : gap + half)),
          ...(!cart && { d, side: d > ax ? 1 : 0 }),
        },
      });
    } else if (tool === "slider") {
      this.snapshot();
      if (this.kind?.how) {
        made = this.add(tool, { props: own }, { x, y, th: 0 });
        this.sim.stand(made, 0.4);
      } else {
        const upright = own?.dir === 1;
        const host =
          on?.type === "cart"
            ? on
            : this.add("cart", {
                props: {
                  ...{ fixed: 1, fx: x, fy: y, channel: 2 },
                  ...(upright ? { w: 0.8, h: 2.6 } : { w: 3, h: 0.62 }),
                },
              });
        made = this.add(tool, { parent: host.id, props: own }, { u: 0 });
      }
    } else if (tool === "idler") {
      this.snapshot();
      if (on && isBody(on)) {
        const [ox, oy] = this.sim.toLocal(on.id, at);
        made = this.add("idler", {
          parent: on.id,
          props: { ...own, ox: round(ox), oy: round(oy) },
        });
      } else {
        const pivot =
          on?.type === "anchor" ? on : this.add("anchor", { props: { x, y } });
        made = this.add("idler", { parent: pivot.id, props: own });
      }
    } else if (tool === "pulley") {
      this.snapshot();
      made = this.add("pulley", { props: { ...own, x, y } }, { s: 0 });
    } else if (tool === "gear") {
      const free = this.sim.seat(own?.r ?? defaultsOf(tool).r, [x, y]);
      if (!free) {
        this.say("There is no room for the gear there. Click another place.");
        return;
      }
      this.snapshot();
      made = this.add(tool, { props: { ...own, x: free[0], y: free[1] } });
    } else if (tool === "cart" && own?.fixed) {
      this.snapshot();
      made = this.add(tool, { props: { ...own, fx: x, fy: y } });
    } else if (tool === "cart" && own?.free) {
      this.snapshot();
      made = this.add(tool, { props: own }, { x, y, th: 0, wa: 0, wb: 0 });
      this.sim.stand(made, 0.4);
    } else if (tool === "ground" && this.kind?.how === "between") {
      if (!this.begun) {
        this.begun = [x, y];
        this.told = own?.after
          ? "Now click which way it goes on for ever."
          : "Now click where it ends.";
        this.changed(false, false);
        return;
      }
      const [a, b] = this.begun;
      let [dx, dy] = [x - a, y - b];
      if (Math.hypot(dx, dy) < 0.05) return;
      // nearly level or upright is meant to be so
      if (Math.abs(dy) < 0.04 * Math.abs(dx)) dy = 0;
      if (Math.abs(dx) < 0.04 * Math.abs(dy)) dx = 0;
      this.snapshot();
      made = this.add(tool, {
        props: own,
        line: [
          [a, b],
          [round(a + dx), round(b + dy)],
        ],
      });
    } else {
      this.snapshot();
      if (tool === "cart") {
        // near the ground its rail lies on it
        made = this.add("cart", { props: { ...own, y } }, { x });
        const up = trackOf(made) - this.sim.below(x, trackOf(made) + 0.8);
        if (Math.abs(up) < 0.8) {
          const cart = made;
          this.sim.change(() => {
            cart.props.y = round(cart.props.y - up);
          });
        }
      } else if (tool === "ball")
        made = this.add("ball", { props: own }, { x, y, turn: 0 });
      else
        made = this.add(tool, {
          props: { ...own, ...(tool === "anchor" ? { x, y } : { y }) },
        });
    }
    this.finish(made);
  }
  private finish(made: Part) {
    this.from = this.stroke = this.begun = null;
    this.laid = [];
    this.kind = null;
    this.told = "";
    this.chosen = made.id;
    this.fit();
    this.sim.settle();
    this.changed(true);
  }

  /** a fixed point in an empty place, for what has to hold on to something */
  private pinAt([x, y]: Point): Laid {
    return { id: this.add("anchor", { props: { x, y } }).id, at: [x, y] };
  }
  /** what was drawn by hand becomes ground */
  private endStroke() {
    const { stroke, kind } = this;
    this.stroke = null;
    if (!stroke || kind?.type !== "ground") return;
    const { left, right, width } = this.view;
    const unit = (right - left) / width;
    const [a] = stroke;
    const b = stroke[stroke.length - 1];
    const long = stroke.reduce(
      (s, p, i) =>
        i
          ? s + Math.hypot(p[0] - stroke[i - 1][0], p[1] - stroke[i - 1][1])
          : 0,
      0
    );
    // an end that comes back to where it began is meant to
    if (
      !kind.props?.after &&
      long > 60 * unit &&
      Math.hypot(a[0] - b[0], a[1] - b[1]) < 14 * unit
    )
      stroke.push([a[0], a[1]]);
    const line = fitStroke(stroke, 2.5 * unit);
    if (!line) {
      this.say(HOW.drawn);
      return;
    }
    this.snapshot();
    this.finish(this.add("ground", { props: kind.props, line }));
  }
  /**
   * What a rope can be tied to here, or a spring can hold, or why it cannot; nothing where the place is
   * empty
   */
  private stopAt(
    found: Hit | undefined,
    at: Point,
    spring = false
  ): Laid | string | undefined {
    const p = found?.part;
    if (!p || p.type === "ground" || p.type === "spring") return undefined;
    if (p.type === "pulley" && spring)
      return "A spring cannot hold a pulley's block yet. Hang a rod or a spring with a bob from it.";
    if (p.type === "gear" && spring) {
      const from = this.hangFrom(found, at) as From;
      const [ox, oy] = from.on!;
      return { id: p.id, ox, oy, at: this.sim.local(p.id, ox, oy) };
    }
    if (p.type === "pulley")
      return "This pulley has a rope of its own. For a rope that you lay, use guide pulleys.";
    if (!canTie(p))
      return p.type === "gear"
        ? "A rope cannot be tied to a gear yet."
        : "Tie it to a pivot, a bob, a ball, a cart or a block.";
    const c = this.place(p);
    if (isBody(p)) {
      const [ox, oy] = this.sim.toLocal(p.id, at);
      return { id: p.id, ox: round(ox), oy: round(oy), at };
    }
    const size = isBob(p) ? p.props.R : 0;
    const [dx, dy] = [at[0] - c[0], at[1] - c[1]];
    if (size > 0 && Math.hypot(dx, dy) > 0.45 * size) {
      // near the rim of a disk it is tied to the rim there
      const turned = this.sim.q[this.sim.index(p.id, "phi")] ?? 0;
      return { id: p.id, rim: +(Math.atan2(dy, dx) - turned).toFixed(4), at };
    }
    return { id: p.id, at: c };
  }
  /** a click with the rope in hand */
  private layRope(found: Hit | undefined, at: Point) {
    let stop = this.stopAt(found, at);
    if (typeof stop === "string") {
      this.say(stop);
      return;
    }
    if (!this.laid.length) this.snapshot();
    if (!stop) {
      stop = this.pinAt([round(at[0]), round(at[1])]);
    }
    const last = this.laid[this.laid.length - 1] as Laid | undefined;
    const again = last?.id === stop.id;
    if (!again) this.laid.push(stop);
    const p = this.sim.part(stop.id)!;
    // over what is round it can go on; anything else ends it, and so does a second click
    const goesOn = p.type === "idler" || (isBob(p) && p.props.R > 0);
    if (this.laid.length > 1 && (again || !goesOn)) {
      this.tieRope();
      return;
    }
    this.told =
      this.laid.length > 1
        ? "Click the next place, or this one again to end the rope here."
        : NEXT_STOP;
    this.changed(true);
  }
  private tieRope() {
    const laid = [...this.laid];
    const disk = (st: Laid) => st.rim !== undefined;
    // the end that winds up on a disk is the last one
    if (disk(laid[0]) && !disk(laid[laid.length - 1])) laid.reverse();
    const path = laid.map((st, i): RopeStop => {
      const { at, ...stop } = st;
      if (i === 0 || i === laid.length - 1) return stop;
      // which way it goes round: a turn to the left is counterclockwise, −1
      const [a, c] = [laid[i - 1].at, laid[i + 1].at];
      const left =
        (at[0] - a[0]) * (c[1] - at[1]) - (at[1] - a[1]) * (c[0] - at[0]) > 0;
      return { id: stop.id, s: left ? -1 : 1 };
    });
    // far too long until it is measured: so it pulls at nothing
    const rope = this.add("rope", {
      path,
      props: { ...this.kind?.props, L0: 1e4 },
    });
    const length = () => this.sim.ropes().get(rope.id)?.length ?? NaN;
    const end = laid[laid.length - 1];
    if (disk(end)) {
      // tied to the far side of a disk it lies round it, the shorter way
      const c = this.place(this.sim.part(end.id)!);
      const from = laid[laid.length - 2].at;
      const [ex, ey] = [end.at[0] - c[0], end.at[1] - c[1]];
      if ((from[0] - end.at[0]) * ex + (from[1] - end.at[1]) * ey < 0) {
        const wind = (s: number) => {
          this.sim.change(() => {
            path[path.length - 1].s = s;
          });
          return length();
        };
        const one = wind(1);
        if (wind(-1) > one) wind(1);
      }
    }
    if (!(length() > 0.01)) {
      this.sim.change(() => removePart(this.machine, rope.id));
      this.laid = [];
      this.say(
        "That rope would not move anything: tie it to something that moves. Click where it starts."
      );
      this.changed(true);
      return;
    }
    this.sim.fitRope(rope.id);
    this.finish(rope);
  }

  // ---------------------------------------------------------------- the pointer
  private over(at: Point) {
    if (this.tool) {
      this.pointer = at;
      this.overlay.request();
      return true;
    }
    if (this.electric ?? this.wireFrom ?? this.framing) {
      this.pointer = at;
      this.overlay.request();
      return true;
    }
    return (
      this.frameAt(at) !== undefined ||
      under(this.sim, this.view, at) !== undefined ||
      hit(this.sim, this.view, at) !== undefined
    );
  }
  private frameAt(at: Point, what: "joint" | "any" = "any") {
    const { left, right, width } = this.view;
    return hitFrame(this.sim, width / (right - left), at, what);
  }
  /** a press on a joint or a bar: it is chosen, and taken along */
  private pressFrame(at: Point, what: "joint" | "any"): boolean {
    const found = this.frameAt(at, what);
    if (!found) return false;
    this.pressed = at;
    this.choose(found.id);
    this.toPaper();
    const [x, y] = this.sim.handle(found.id)!;
    this.grabbed = [x - at[0], y - at[1]];
    if (this.playing) this.sim.grab(found.id, at);
    else {
      this.snapshot();
      this.dragging = found.id;
    }
    return true;
  }
  private press(at: Point): boolean {
    if (this.kind?.how === "drawn") {
      this.stroke = [at];
      this.pointer = at;
      return true;
    }
    if (this.tool) {
      this.use(this.tool, at);
      return true;
    }
    if (this.framing) {
      this.pointer = at;
      this.putFrame(this.framing, at);
      return true;
    }
    // small things first: a joint, then what lies on the bars, then those
    const free = !this.electric && !this.wireFrom;
    if (free && this.pressFrame(at, "joint")) return true;
    if (this.pressElectric(at)) return true;
    if (this.pressFrame(at, "any")) return true;
    const found = hit(this.sim, this.view, at);
    this.choose(found?.part.id ?? null);
    if (!found) return false;
    this.toPaper();
    const { part: p, slot } = found;
    const r = this.sim.handle(p.id, slot) ?? at;
    this.grabbed = [r[0] - at[0], r[1] - at[1]];
    if (this.playing) {
      if (p.type !== "ground" && p.type !== "spring")
        this.sim.grab(p.id, at, slot);
    } else {
      this.snapshot();
      this.dragging = p.id;
      this.slot = slot;
      this.sim.take(p.id, at, slot);
    }
    return true;
  }
  private drag(at: Point) {
    if (this.dragElectric(at)) return;
    if (this.stroke) {
      this.stroke.push(at);
      this.pointer = at;
      this.overlay.request();
      return;
    }
    if (this.sim.held) this.sim.pull(at);
    else if (this.dragging !== null) {
      // a click with an unsteady hand is no other linkage
      if (isFrameId(this.dragging) && this.pressed && this.near(at)) return;
      this.pressed = null;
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
    this.told = this.sim.put(this.dragging, to, this.slot) ?? "";
    this.trails.clear();
    this.changed(false);
  }
  private release() {
    if (this.releaseElectric()) return;
    if (this.stroke) {
      this.endStroke();
      return;
    }
    if (this.sim.held) {
      this.sim.letGo();
      this.changed(false);
    }
    if (this.dragging === null) return;
    this.putNext();
    const { left, right, width } = this.view;
    const moved = this.pressed === null;
    if (isJointId(this.dragging) && moved) {
      const into = this.sim.mergeAt(this.dragging, (12 * (right - left)) / width); // prettier-ignore
      if (into !== undefined) this.chosen = into;
    }
    this.pressed = null;
    this.dragging = null;
    this.sim.settle();
    // a press that moved nothing is nothing to undo
    this.dropSame();
    this.changed(true);
  }
}
