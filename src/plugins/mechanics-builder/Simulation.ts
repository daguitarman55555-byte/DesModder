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
  numeric,
  program,
  stepsFor,
  type Numeric,
  type Part,
  type Program,
  type System,
} from "../../mechanics";
import { isBody, type Machine, type Point } from "./model";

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
  private build() {
    const { parts, start, g, air } = this.machine;
    this.sys = derive(parts, g, { collide: true, air, wind: 0 });
    this.P = program(this.sys);
    this.N = numeric(this.sys);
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

  /** back to where it starts */
  restart() {
    const { start } = this.machine;
    this.letGo();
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
    this.t = this.P.clock.t = 0;
    this.resetBooks();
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
    this.build();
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
    const { P, q, w } = this;
    const began = this.now();
    const steps = Math.max(1, Math.ceil(span * this.rate - 1e-9));
    const h = span / steps;
    let done = 0;
    for (let i = 1; span - done > 1e-9 * h; i++) {
      const d = Math.min(h, span - done);
      const [a, b] = P.rk4(q, w, d);
      this.workIn += a;
      this.lost += b;
      // after very many hits in one step the engine stops in the middle of it
      const { left } = impact;
      impact.left = 0;
      done += d - left;
      if ((left > 0 || i % 32 === 0) && this.now() - began > BUDGET) break;
    }
    this.t += done;
    this.pace += (done / span - this.pace) / 20;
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
  posOf(id: string): Point | undefined {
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
    if (!host) return [0, 0];
    return isBody(host)
      ? this.local(host.id, p.props.ox ?? 0, p.props.oy ?? 0)
      : (this.posOf(host.id) ?? [0, 0]);
  }

  // ---------------------------------------------------------------- by hand
  /**
   * While time runs, what is dragged is pulled as a hand would pull it, by a spring with a damper: all
   * that hangs on it answers. A pivot gets a place of its own for as long as it is carried.
   */
  grab(id: string, at: Point): boolean {
    const p = this.part(id);
    if (p === undefined || this.grip !== undefined) return false;
    if (this.stuck !== undefined) return false;
    if (p.type === "anchor") {
      this.carried = p;
      this.change(() => {
        p.carried = true;
        this.machine.start[`${id}:bx`] = { q: p.props.x, w: 0 };
        this.machine.start[`${id}:by`] = { q: p.props.y, w: 0 };
      });
    }
    const r = this.posOf(id);
    if (!r || !this.P.n) return false;
    this.grip = { on: id, to: [...r], off: [r[0] - at[0], r[1] - at[1]] };
    this.P.hold([this.grip], this.q, this.w);
    return true;
  }
  pull([x, y]: Point) {
    if (!this.grip) return;
    const { to, off } = this.grip;
    to[0] = x + off[0];
    to[1] = y + off[1];
  }
  get held() {
    return this.grip;
  }
  /** a pivot that is carried is where its coordinates say */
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
  /** While time stands still, a drag puts a part elsewhere by its own coordinate, at rest */
  put(id: string, at: Point) {
    const p = this.part(id);
    if (!p) return;
    const set = (slot: string, v: number) => {
      const i = this.index(id, slot);
      if (i >= 0) this.q[i] = v;
    };
    const before = this.q.slice();
    if (p.type === "anchor") {
      this.change(() => {
        [p.props.x, p.props.y] = at;
      });
    } else if (p.type === "ground") {
      this.change(() => {
        [, p.props.y] = at;
      });
    } else if (p.type === "cart") set("x", at[0]);
    else if (p.type === "ball") {
      set("x", at[0]);
      set("y", at[1]);
    } else if (p.type === "slider" && p.parent !== undefined) {
      const [x, y] = this.toLocal(p.parent, at);
      set("u", p.props.dir === 1 ? y - p.props.oy : x - p.props.ox);
      if (p.props.dir === 2) set("v", y - p.props.oy);
    } else if (p.type === "rod" || p.type === "elastic") {
      const [x, y] = this.mountOf(p);
      set("th", Math.atan2(at[0] - x, y - at[1]));
      set("r", Math.max(0.05, Math.hypot(at[0] - x, at[1] - y)));
    }
    this.w.fill(0);
    // nothing is put inside something else
    if (p.type !== "anchor" && p.type !== "ground" && this.P.touching(this.q))
      this.q.set(before);
  }
}
