/**
 * A machine in motion: its equations from the shared engine, the program compiled from them, and the
 * clock that steps it. It knows nothing of the page.
 *
 * The rules are those of the mock-up, where they were measured: the fast program steps the motion and
 * keeps the energy books; how many steps a second is asked of the stiffest thing in the machine, and
 * asked again as it moves; where that is more than fits in a picture, time goes slower and nothing is
 * worked out any worse.
 */
import {
  derive,
  impact,
  keepWound,
  numeric,
  program,
  pulleyRange,
  PulleyWatch,
  stepsFor,
  type LetGo,
  type Numeric,
  type Part,
  type Program,
  type RopeDrawing,
  type System,
  type WinchView,
} from "../../mechanics";
import { isBody, isGuide, type Machine, type Point } from "./model";

/** steps a second for a small machine, and for one of many coordinates, before it asks for more */
const FINE = 2880;
const COARSE = 960;
/** how long the steps of one picture may take, ms */
const BUDGET = 12;
/** how often a machine without contacts is asked again how stiff it is, ms */
const ASK = 400;
const NO_ACC = new Float64Array(64);

/** what is held by the pointer while time runs */
interface Grip {
  on: string;
  to: number[];
  off: Point;
  /** gears are turned by their rim, not pulled along */
  turn?: Turn;
}
/** a rope that has come off being ideal, and how long its pulley said it was then */
interface Loose {
  state: NonNullable<Part["loose"]>;
  length: number;
}
const threaded = ({ l1, l2, R }: Part["props"]) => l1 + l2 + Math.PI * R;

/** the pointer going round an axle: how far that turns the driven gear */
class Turn {
  private last: number;
  constructor(
    private readonly axle: () => Point,
    private readonly gain: number,
    at: Point
  ) {
    this.last = this.angle(at);
  }
  private angle([x, y]: Point) {
    const [a, b] = this.axle();
    return Math.atan2(y - b, x - a);
  }
  to(at: Point) {
    const now = this.angle(at);
    const by = now - this.last;
    this.last = now;
    // round the back it goes on, and does not turn all the way again
    return this.gain * (by - 2 * Math.PI * Math.round(by / (2 * Math.PI)));
  }
}

export class Simulation {
  sys!: System;
  P!: Program;
  N!: Numeric;
  q!: Float64Array;
  w!: Float64Array;
  t = 0;
  /** steps a second of the sheet's time */
  rate = FINE;
  /** how much of the time that was due the last pictures went, 1: all of it */
  pace = 1;
  /** set when the motion could not go on, with why */
  stuck: string | undefined;
  private E0 = 0;
  private workIn = 0;
  private lost = 0;
  private asked = -Infinity;
  private grip: Grip | undefined;
  private carried: Part | undefined;
  /** pulleys whose rope hangs free, and the watch on those where it does not */
  private readonly loose = new Map<string, Loose>();
  private watch!: PulleyWatch;
  /** how fast the axle of a free pulley is carried */
  private going: Point = [0, 0];
  /** something happened in the motion that is worth telling; whoever tells it takes it away */
  news: string | undefined;
  private readonly aux = new Float64Array(3);

  constructor(
    readonly machine: Machine,
    private readonly now: () => number = () => performance.now()
  ) {
    this.build();
    this.restart();
  }

  // ---------------------------------------------------------------- putting it together
  /** derives the equations anew. Where things are comes from the machine's start */
  private build(before?: System) {
    const { start, g, air } = this.machine;
    const parts = this.machine.parts.map((p) => {
      const free = this.loose.get(p.id);
      if (!free) return p;
      // its rope is as much longer as it has been made since
      const now = threaded(p.props);
      free.state.L0 += now - free.length;
      free.length = now;
      return { ...p, loose: free.state };
    });
    this.sys = derive(parts, g, { collide: true, air, wind: 0 });
    if (before) keepWound(before, this.sys);
    this.P = program(this.sys);
    this.N = numeric(this.sys);
    this.watch = new PulleyWatch(this.sys, parts, this.P, this.N, this.ground, {
      g,
      collide: true,
    });
    const { coords } = this.sys;
    this.q = Float64Array.from(
      coords,
      (c) => start[`${c.part}:${c.slot}`]?.q ?? this.at0(c.part, c.slot)
    );
    this.w = Float64Array.from(
      coords,
      (c) => start[`${c.part}:${c.slot}`]?.w ?? 0
    );
    impact.left = 0;
    impact.near = impact.firm = false;
    this.stuck = undefined;
    this.askRate();
  }
  /** where a coordinate begins that nobody has set */
  private at0(id: string, slot: string) {
    const p = this.part(id);
    return slot === "r" ? (p?.props.l0 ?? 1) : 0;
  }
  private askRate() {
    this.asked = this.now();
    const { n } = this.P;
    if (!n) return;
    const need = stepsFor(this.P, this.q, this.w);
    this.rate = Math.max(n > 8 && this.P.smooth ? COARSE : FINE, need);
    if (!(this.rate <= 1e11))
      this.stuck =
        "No acceleration can be found here: something that moves has no mass, or is far too stiff.";
  }
  private readEnergy() {
    if (!this.P.n) return 0;
    this.P.aux(this.q, this.w, this.aux);
    return this.aux[0];
  }

  private get ground() {
    return this.machine.parts.find((p) => p.type === "ground")?.props.y;
  }

  /** back to where it starts */
  restart() {
    const { start } = this.machine;
    this.letGo();
    this.news = undefined;
    if (this.loose.size) {
      this.loose.clear();
      this.build();
    }
    this.sys.coords.forEach((c, i) => {
      const s = start[`${c.part}:${c.slot}`];
      this.q[i] = s?.q ?? this.at0(c.part, c.slot);
      this.w[i] = s?.w ?? 0;
    });
    for (const c of this.sys.contacts) {
      delete c.armed;
      delete c.v0;
      c.hit = null;
    }
    this.P.loosen();
    this.t = this.P.clock.t = 0;
    this.P.setTime(0);
    this.stuck = undefined;
    this.askRate();
    this.resetBooks();
  }
  private resetBooks() {
    this.E0 = this.readEnergy();
    this.workIn = this.lost = 0;
  }
  /** put elsewhere by hand while it stood still: before it has run, that is where it starts */
  settle() {
    if (this.t === 0) this.keepAsStart();
    else this.resetBooks();
  }
  /** from now on it starts as it is */
  keepAsStart() {
    this.remember(this.machine.start);
    this.keepWraps();
    this.t = this.P.clock.t = 0;
    this.resetBooks();
  }
  /** how far each rope lies round its wheels, which their directions alone do not tell */
  private keepWraps() {
    for (const { part, rope } of this.sys.opaque)
      this.part(part)?.path?.forEach((stop, i) => {
        const node = rope?.nodes[i];
        if (node?.turn === undefined) delete stop.wrap;
        else node.wrap = stop.wrap = +node.turn.toFixed(3);
      });
  }
  private remember(start: Machine["start"]) {
    this.sys.coords.forEach((c, i) => {
      start[`${c.part}:${c.slot}`] = { q: this.q[i], w: this.w[i] };
    });
  }
  /**
   * Something about the parts is changed while it moves: the equations are put together again, and
   * the motion, the time and the energy books go on.
   */
  change(edit: () => void) {
    const { start } = this.machine;
    const kept = { ...start };
    const { t } = this;
    const off = this.balance;
    this.remember(start);
    const mine = { ...start };
    edit();
    // touches that are going on carry on: forgotten, what stands on the ground would sink into it
    const name = (c: System["contacts"][number]) =>
      `${c.part}|${c.other}|${c.R}|${c.long === undefined}`;
    const going = new Map(this.sys.contacts.map((c) => [name(c), c]));
    const old = this.sys;
    this.build(old);
    for (const c of this.sys.contacts) {
      const old = going.get(name(c));
      if (old) Object.assign(c, { hit: old.hit, armed: old.armed, v0: old.v0 });
    }
    // what it starts from is still what it was, and for new parts where they were put. Taking a part
    // away writes the list of starts anew
    const now = this.machine.start;
    for (const key of Object.keys(mine))
      if (key in now) {
        if (key in kept) now[key] = kept[key];
        else Reflect.deleteProperty(now, key);
      }
    this.t = this.P.clock.t = t;
    this.P.setTime(t);
    this.E0 = this.readEnergy() - this.workIn + this.lost - off;
  }

  // ---------------------------------------------------------------- moving
  /** goes on by `span` seconds of its own time, or as far as fits in a picture. Returns how far */
  advance(span: number): number {
    if (!this.P.n || !(span > 0) || this.stuck !== undefined) return 0;
    const began = this.now();
    const steps = Math.max(1, Math.ceil(span * this.rate - 1e-9));
    let h = span / steps;
    let done = 0;
    for (let i = 1; span - done > 1e-9 * h; i++) {
      const d = Math.min(h, span - done);
      if (this.carried) this.moveAxle(d);
      const [a, b] = this.P.rk4(this.q, this.w, d);
      this.workIn += a;
      this.lost += b;
      // after very many hits in one step the engine stops in the middle of it
      const { left } = impact;
      impact.left = 0;
      done += d - left;
      if (this.watch.any && d > left) {
        const free = this.watch.step(this.q, this.w, d - left);
        if (free) {
          this.free(free);
          h = Math.min(h, 1 / this.rate);
        }
      }
      if ((left > 0 || i % 32 === 0) && this.now() - began > BUDGET) break;
    }
    this.t += done;
    this.pace += (done / span - this.pace) / 20;
    const { P, q, w } = this;
    if (P.ext.stuck || !q.every(Number.isFinite) || !w.every(Number.isFinite)) {
      P.ext.stuck = false;
      this.stuck =
        "The motion blew up: something has no mass, or is far too stiff. Reset, and give it other values.";
      return 0;
    }
    if (P.smooth && began - this.asked > ASK) this.askRate();
    this.follow();
    return done;
  }
  /** a block landed or its rope went slack: from now on both blocks fly, tied by a rope that can only pull */
  private free({ part, why, start, loose, axle }: LetGo) {
    const { t } = this.P.clock;
    this.loose.set(part.id, { state: loose, length: threaded(part.props) });
    if (part.carried) {
      part.props.x = axle.x;
      part.props.y = axle.y;
      this.going = [axle.vx, axle.vy];
    }
    const list = this.machine.start;
    this.change(() => {
      for (const [slot, at] of Object.entries(start))
        list[`${part.id}:${slot}`] = at;
    });
    // that is where it goes on from, and not where it starts
    for (const slot of Object.keys(start))
      Reflect.deleteProperty(list, `${part.id}:${slot}`);
    this.P.clock.t = t;
    this.P.setTime(t);
    this.grasp();
    this.news =
      why === "slack"
        ? "The rope went slack: the blocks fly freely until it is taut again. Reset puts it back on its pulley."
        : "A block landed or met the pulley: from here both move freely, tied by the rope. Reset puts it back on its pulley.";
  }

  // ---------------------------------------------------------------- reading it
  part(id: string | null | undefined) {
    return this.machine.parts.find((p) => p.id === id);
  }
  get energy() {
    return this.readEnergy();
  }
  /** joules that the books do not account for: how well it is worked out */
  get balance() {
    return this.readEnergy() - this.E0 - this.workIn + this.lost;
  }
  get spent() {
    return this.lost;
  }
  index(part: string, slot: string) {
    return this.sys.coords.findIndex((c) => c.part === part && c.slot === slot);
  }
  /** whether the rope of this pulley hangs free */
  isLoose(id: string) {
    return this.loose.has(id);
  }
  /** a free pulley's rope: how it lies and pulls */
  winch(id: string): WinchView | undefined {
    if (!this.loose.has(id)) return undefined;
    return this.P.winches(this.q, this.w).find((v) => v.part === id);
  }
  /** how hard each side of a pulley's rope pulls, once a step has been made */
  pullOf(id: string): Point | undefined {
    const free = this.winch(id);
    return free ? [free.tension, free.tension] : this.watch.tension(id);
  }
  /** every rope's way, length and pull, by its part */
  ropes(): Map<string, RopeDrawing> {
    const ropes = this.sys.opaque.filter((o) => o.kind === "rope");
    if (!ropes.length) return new Map();
    const drawn = this.P.ropes(this.q, this.w);
    return new Map(ropes.map((o, i) => [o.part, drawn[i]]));
  }
  posOf(id: string): Point | undefined {
    // the axle of a free pulley is where it is carried to: the equations hold it for fixed
    if (this.loose.has(id)) {
      const { x, y } = this.part(id)!.props;
      return [x, y];
    }
    const f = this.N.pos.get(id);
    if (!f) return undefined;
    const { q, w, N } = this;
    return [f[0](q, w, NO_ACC, N.p), f[1](q, w, NO_ACC, N.p)];
  }
  /** a point in a body's own frame, on the page */
  local(id: string, lx: number, ly: number): Point {
    const [x, y] = this.posOf(id) ?? [0, 0];
    const a = this.tilt(id);
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [x + c * lx - s * ly, y + s * lx + c * ly];
  }
  toLocal(id: string, [x, y]: Point): Point {
    const [a, b] = this.posOf(id) ?? [0, 0];
    const t = this.tilt(id);
    const c = Math.cos(t);
    const s = Math.sin(t);
    return [c * (x - a) + s * (y - b), -s * (x - a) + c * (y - b)];
  }
  private tilt(id: string) {
    let a = 0;
    for (const i of this.sys.frameAngle.get(id) ?? []) a += this.q[i];
    return a;
  }
  /** where a rod or a spring hangs from */
  mountOf(p: Part): Point {
    const host = this.part(p.parent);
    // a pulley's block
    if (!host) return this.posOf(p.parent ?? "") ?? [0, 0];
    return isBody(host) || host.type === "gears"
      ? this.local(host.id, p.props.ox ?? 0, p.props.oy ?? 0)
      : (this.posOf(host.id) ?? [0, 0]);
  }

  // ---------------------------------------------------------------- by hand
  /** what goes along when a part is taken hold of: a guide pulley sits on something, a joint may not */
  private holder(id: string): Part | undefined {
    const p = this.part(id);
    return p?.type === "idler" ? this.part(p.parent) : p;
  }
  /** where the piece is that a drag moves; nothing where it only turns */
  handle(id: string, slot?: string): Point | undefined {
    const p = this.part(id);
    if (!p || slot?.startsWith("rim")) return undefined;
    if (p.type === "pulley" && slot) return this.posOf(`${id}:${slot}`);
    if (p.type === "gears") return [p.props.x, p.props.y];
    return this.posOf(id) ?? [p.props.x ?? 0, p.props.y ?? 0];
  }
  private turner(p: Part, slot: string, at: Point) {
    const { r1, r2 } = p.props;
    return slot === "rim1"
      ? new Turn(() => [p.props.x, p.props.y], -r1 / r2, at)
      : new Turn(() => this.posOf(p.id)!, 1, at);
  }
  /**
   * While time runs, what is dragged is pulled as a hand would pull it, by a spring with a damper: all
   * that hangs on it answers. What is fastened to the page gets a place of its own for as long as it is
   * carried.
   */
  grab(id: string, at: Point, slot?: string): boolean {
    const p = this.holder(id);
    if (p === undefined || this.grip !== undefined) return false;
    if (this.stuck !== undefined || isGuide(p) || p.type === "rope")
      return false;
    if (p.type === "gears" && slot?.startsWith("rim")) {
      this.grip = {
        on: p.id,
        to: [this.q[this.index(p.id, "psi")]],
        off: [0, 0],
        turn: this.turner(p, slot, at),
      };
      this.grasp();
      return true;
    }
    const block = p.type === "pulley" && (slot === "a" || slot === "b");
    if (["anchor", "gears", "pulley"].includes(p.type) && !block) {
      this.carried = p;
      this.going = [0, 0];
      this.change(() => {
        p.carried = true;
        if (this.loose.has(p.id)) return;
        this.machine.start[`${p.id}:bx`] = { q: p.props.x, w: 0 };
        this.machine.start[`${p.id}:by`] = { q: p.props.y, w: 0 };
      });
    }
    const on = block ? `${p.id}:${slot}` : p.id;
    const r = this.posOf(on);
    if (!r || !this.P.n) return false;
    this.grip = { on, to: [...r], off: [r[0] - at[0], r[1] - at[1]] };
    this.grasp();
    return true;
  }
  /** the hand on the system as it is now */
  private grasp() {
    const { grip } = this;
    if (!grip) return;
    const on = grip.turn ? this.index(grip.on, "psi") : grip.on;
    this.P.hold([{ on, to: grip.to }], this.q, this.w);
  }
  pull(at: Point) {
    if (!this.grip) return;
    const { to, off, turn } = this.grip;
    if (turn) {
      to[0] += turn.to(at);
      return;
    }
    to[0] = at[0] + off[0];
    to[1] = at[1] + off[1];
  }
  /** what a hand pulls along, and where to */
  get held() {
    return this.grip;
  }
  /** the axle of a pulley whose rope hangs free is carried by itself; the work that takes is counted */
  private moveAxle(h: number) {
    const p = this.carried!;
    const s = this.sys.winches.find((x) => x.part === p.id);
    if (!s || !this.grip) return;
    const { to } = this.grip;
    const v = this.going;
    const before = this.readEnergy();
    v[0] += h * (900 * (to[0] - s.X) - 60 * v[0]);
    v[1] += h * (900 * (to[1] - s.Y) - 60 * v[1]);
    p.props.x = s.X += h * v[0];
    p.props.y = s.Y += h * v[1];
    this.workIn += this.readEnergy() - before;
  }
  /** what is carried is where its coordinates say */
  private follow() {
    const p = this.carried;
    if (!p) return;
    const i = this.index(p.id, "bx");
    if (i < 0) return;
    p.props.x = this.q[i];
    p.props.y = this.q[i + 1];
  }
  letGo() {
    if (!this.grip) return;
    this.grip = undefined;
    this.P.hold([], this.q, this.w);
    const p = this.carried;
    if (!p) return;
    this.follow();
    this.carried = undefined;
    this.change(() => {
      delete p.carried;
      Reflect.deleteProperty(this.machine.start, `${p.id}:bx`);
      Reflect.deleteProperty(this.machine.start, `${p.id}:by`);
    });
  }

  private turning: Turn | undefined;
  /** a drag begins while time stands still */
  take(id: string, at: Point, slot?: string) {
    const p = this.part(id);
    this.turning =
      p?.type === "gears" && slot?.startsWith("rim")
        ? this.turner(p, slot, at)
        : undefined;
  }
  /** by how much each rope is stretched beyond its own length */
  private strain() {
    const all = this.ropes();
    return this.machine.parts.map((p) =>
      Math.max(0, (all.get(p.id)?.length ?? 0) - (p.props.L0 ?? 0))
    );
  }
  /**
   * While time stands still, a drag puts a part elsewhere by its own coordinate, at rest. Returns why
   * it did not go there, if there is something to tell
   */
  put(id: string, at: Point, slot?: string): string | undefined {
    const p = this.part(id);
    if (!p) return undefined;
    if (p.type === "idler" && this.part(p.parent)?.type === "anchor")
      return this.put(p.parent!, at);
    const set = (name: string, v: number) => {
      const i = this.index(id, name);
      if (i >= 0) this.q[i] = v;
    };
    // an ideal rope again, where the pulley or its blocks are put elsewhere
    if (this.loose.delete(id)) this.change(() => {});
    const before = this.q.slice();
    const was = { ...p.props };
    const pressed = this.P.touching(this.q);
    const tight = this.strain();
    const { props } = p;
    const shift = (edit: () => void) => this.change(edit);
    let seat = true;
    if (p.type === "anchor") shift(() => ([props.x, props.y] = at));
    else if (p.type === "ground") shift(() => ([, props.y] = at));
    else if (isGuide(p)) shift(() => ([props.fx, props.fy] = at));
    else if (p.type === "idler") {
      const [x, y] = this.toLocal(p.parent!, at);
      shift(() => ([props.ox, props.oy] = [x, y]));
    } else if (p.type === "gears" && !this.turning)
      shift(() => ([props.x, props.y] = at));
    else if (p.type === "pulley" && !slot)
      shift(() => ([props.x, props.y] = at));
    else seat = false;
    if (p.type === "gears" && this.turning)
      set("psi", this.q[this.index(id, "psi")] + this.turning.to(at));
    else if (p.type === "pulley" && slot)
      set(
        "s",
        slot === "a" ? props.y - props.l1 - at[1] : at[1] - props.y + props.l2
      );
    else if (p.type === "cart" && !isGuide(p)) set("x", at[0]);
    else if (p.type === "ball") {
      set("x", at[0]);
      set("y", at[1]);
    } else if (p.type === "slider" && p.parent !== undefined) {
      const [x, y] = this.toLocal(p.parent, at);
      set("u", props.dir === 1 ? y - props.oy : x - props.ox);
      if (props.dir === 2) set("v", y - props.oy);
    } else if (p.type === "rod" || p.type === "elastic") {
      const [x, y] = this.mountOf(p);
      set("th", Math.atan2(at[0] - x, y - at[1]));
      set("r", Math.max(0.05, Math.hypot(at[0] - x, at[1] - y)));
    }
    this.w.fill(0);
    if (p.type === "pulley" || p.type === "ground") this.fitPulleys();
    // nothing is put inside something else, and no rope is drawn out longer than it is
    const inside = this.P.touching(this.q) && !(seat && pressed);
    const longer = this.strain().some((x, i) => x > tight[i] + 1e-6);
    if (!inside && !longer) return undefined;
    if (seat) shift(() => Object.assign(props, was));
    this.q.set(before);
    this.w.fill(0);
    return longer
      ? "A rope is at its full length there. To make it longer, click it and change its length."
      : undefined;
  }
  /** no block starts below the ground or on the rim of its pulley */
  fitPulleys() {
    for (const p of this.machine.parts) {
      if (p.type !== "pulley" || this.loose.has(p.id)) continue;
      const i = this.index(p.id, "s");
      const [lo, hi] = pulleyRange(p, this.ground);
      this.q[i] =
        lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, this.q[i]));
    }
  }
  /** a rope is made as long as it lies now */
  fitRope(id: string) {
    const length = this.ropes().get(id)?.length;
    const p = this.part(id);
    if (!p || length === undefined) return;
    this.change(() => {
      p.props.L0 = Math.max(0.01, +length.toFixed(6));
    });
  }
}
