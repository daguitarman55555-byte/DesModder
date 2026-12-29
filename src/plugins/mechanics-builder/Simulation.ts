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
  Board,
  Frames,
  axleEnd,
  curveOf,
  derive,
  gearTrains,
  halfSize,
  heightAt,
  impact,
  keepWound,
  MESH,
  numeric,
  program,
  pulleyRange,
  PulleyWatch,
  regear,
  rotorInertia,
  seatGear,
  solve,
  stepsFor,
  trainOf,
  type LetGo,
  type Numeric,
  type Part,
  type Program,
  type RopeDrawing,
  type Element,
  type FrameWorld,
  type BarRotor,
  type RopeStop,
  type System,
  type Train,
  type WinchView,
} from "../../mechanics";
import {
  barsAt,
  isBarId,
  isFrameId,
  isJointId,
  mergeJoints,
} from "./frameModel";
import {
  isBody,
  isFree,
  isGuide,
  namesOf,
  type Machine,
  type Point,
} from "./model";

/** a gear put this near to another one goes against its rim, m */
const SNAP = 0.12;
/** steps a second for a small machine, and for one of many coordinates, before it asks for more */
const FINE = 2880;
const COARSE = 960;
/** how long the steps of one picture may take, ms */
const BUDGET = 12;
/** how often a machine without contacts is asked again how stiff it is, ms */
const ASK = 400;
export const LOCKED =
  "These gears are locked: in a ring of three or five, each would have to turn both ways at once. Move one away.";
const NO_ACC = new Float64Array(64);

/** what is held by the pointer while time runs */
interface Grip {
  on: string;
  to: number[];
  off: Point;
  /** gears are turned by their rim, not pulled along */
  turn?: Turn;
}
/** a motor of the circuit that turns something in the machine */
interface Shafted {
  e: Element;
  /** its speed and what that gained a second, a step ago */
  was: number;
  rate: number;
}
interface Geared extends Shafted {
  /** how fast it turns: Σ gain · q̇ₖ */
  gains: [k: number, gain: number][];
  /** where the program keeps its current */
  at: number;
}
/** and one that turns a bar about the joint that holds it */
interface Cranked extends Shafted {
  bar: string;
  ratio: number;
}
/** a rope that has come off being ideal, and how long its pulley said it was then */
interface Loose {
  state: NonNullable<Part["loose"]>;
  length: number;
}
const threaded = ({ l1, l2, R }: Part["props"]) => l1 + l2 + Math.PI * R;

/** the line of a ground that is not just a level */
export const shapeOf = ({ line, props }: Part) =>
  line && curveOf(line, props.before > 0, props.after > 0);

/** the pointer going round an axle: how far that turns what the coordinate is of */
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
  /** the gears, by which of them are in mesh */
  trains: Train[] = [];
  /** pulleys whose rope hangs free, and the watch on those where it does not */
  private readonly loose = new Map<string, Loose>();
  private watch!: PulleyWatch;
  /** how fast the axle of a free pulley is carried */
  private going: Point = [0, 0];
  /** something happened in the motion that is worth telling; whoever tells it takes it away */
  news: string | undefined;
  private readonly aux = new Float64Array(3);
  /** the circuit, and those of its motors that turn something */
  board!: Board;
  private geared: Geared[] = [];
  private cranked: Cranked[] = [];
  /** joints and bars, and what they move in */
  frames!: Frames;
  private world!: FrameWorld;
  /** how far the circuit is ahead of the machine, s */
  private ahead = 0;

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
    this.trains = gearTrains(this.machine.parts);
    for (const t of this.trains) this.engage(t);
    const parts = this.machine.parts.map((p) => {
      const free = this.loose.get(p.id);
      if (!free) return p;
      // its rope is as much longer as it has been made since
      const now = threaded(p.props);
      free.state.L0 += now - free.length;
      free.length = now;
      return { ...p, loose: free.state };
    });
    const names = namesOf(this.machine.comps);
    const rotors = this.machine.comps.flatMap((c) => {
      if (c.type !== "motor" || c.drives === undefined || isBarId(c.drives)) return []; // prettier-ignore
      const { K, ratio, mf: m, rf: r, b } = c.props;
      const name = names.get(c.id)!.join("");
      return [{ id: c.id, name, on: c.drives, K, ratio, m, r, b }];
    });
    this.sys = derive(parts, g, { collide: true, air, wind: 0, rotors });
    if (before) keepWound(before, this.sys);
    this.P = program(this.sys);
    this.N = numeric(this.sys);
    this.watch = new PulleyWatch(this.sys, parts, this.P, this.N, this.below, {
      g,
      collide: true,
    });
    const { coords } = this.sys;
    this.q = Float64Array.from(
      coords,
      (c) => start[`${c.part}:${c.slot}`]?.q ?? this.at0(c.part, c.slot)
    );
    this.w = Float64Array.from(coords, (c) => {
      const w = start[`${c.part}:${c.slot}`]?.w ?? 0;
      const train = c.slot === "psi" && trainOf(this.trains, c.part);
      return train ? this.speedOf(train, w) : w;
    });
    impact.left = 0;
    impact.near = impact.firm = false;
    this.stuck = undefined;
    this.frameUp(before && this.t > 0 ? this.frames : undefined);
    // what has not run yet starts as it is written
    this.plugIn(this.ran);
    this.askRate();
  }
  /** joints and bars put together. `was`: those that go on as they were, but for `not` */
  private frameUp(was?: Frames, not?: ReadonlySet<string>) {
    const { joints, bars, comps, parts, g, air } = this.machine;
    // what they gave and lost so far stays in the books
    const old = this.frames as Frames | undefined;
    if (old) {
      this.workIn += old.given;
      this.lost += old.lost;
    }
    const rotors = comps.flatMap((c): BarRotor[] => {
      if (c.type !== "motor" || !c.drives || !isBarId(c.drives)) return [];
      const k = c.props.ratio ** 2;
      return [{ bar: c.drives, J: rotorInertia(c) * k, b: c.props.b * k }];
    });
    this.frames = new Frames({ joints, bars, g, rotors }, was, not);
    const grounds = parts.flatMap((p) => {
      if (p.type !== "ground") return [];
      const { mu, e, y } = p.props;
      const level: Point[] = [[-1, y], [1, y]]; // prettier-ignore
      return [{ mu, e, curve: shapeOf(p) ?? curveOf(level, true, true) }];
    });
    this.world = { g, air, grounds };
  }
  /** only joints or bars are changed: the machine's own equations stay as they are */
  reframe(edit: () => void, not?: ReadonlySet<string>) {
    const off = this.balance;
    edit();
    this.stuck = undefined;
    this.frameUp(this.t > 0 ? this.frames : undefined, not);
    this.feelShafts();
    this.E0 = this.readEnergy() - this.gained + this.spent - off;
  }
  /** the circuit, once it has run. By its own clock: the sheet's stands still within a picture */
  private get ran(): Board | undefined {
    const board = this.board as Board | undefined;
    return board && board.t > 0 ? board : undefined;
  }
  /** the circuit put together, with what it held before, and its motors on their shafts */
  private plugIn(before?: Board) {
    const { comps, wires } = this.machine;
    this.board = new Board(comps, wires, before);
    this.ahead = 0;
    this.geared = this.sys.rotors.map(({ id, current, gains }): Geared => {
      const e = this.board.byId.get(id)!;
      e.shaft = { J: 1, T: 0, b: 0 };
      const at = this.sys.params.findIndex((p) => p.key === current);
      this.P.p[at] = e.y;
      const g = { e, gains, at, was: 0, rate: 0 };
      g.was = e.om = this.speedAt(g);
      return g;
    });
    this.cranked = comps.flatMap(({ id, drives, props }): Cranked[] => {
      if (drives === undefined || !isBarId(drives)) return [];
      const e = this.board.byId.get(id);
      if (!e) return [];
      e.shaft = { J: 1, T: 0, b: 0 };
      const { ratio } = props;
      e.om = ratio * this.frames.speedAt(drives);
      return [{ e, bar: drives, ratio, was: e.om, rate: 0 }];
    });
    this.feelShafts();
  }
  private angleAt({ gains }: Geared) {
    return gains.reduce((s, [k, gain]) => s + gain * this.q[k], 0);
  }
  private speedAt({ gains }: Geared) {
    return gains.reduce((s, [k, gain]) => s + gain * this.w[k], 0);
  }
  /**
   * What each motor feels of the machine: the inertia at its shaft, 1/(cᵀM⁻¹c). The current of one also
   * moves the others that hang together with it; they count as if they all did the same, so that no
   * number of strong motors on one shaft drives another beyond its mark.
   */
  private feelShafts() {
    const { geared, P } = this;
    this.feelBars();
    if (!geared.length) return;
    const { n } = P;
    const M = new Float64Array(n * n);
    const { on } = P.quiet;
    P.quiet.on = true;
    P.dyn(this.q, this.w, M, new Float64Array(n));
    P.quiet.on = on;
    // solving works in the rows themselves, so each has its own
    const rows = () =>
      Array.from({ length: n }, (_, i) =>
        Array.from(M.subarray(i * n, i * n + n))
      );
    const answers = geared.map(({ gains }) => {
      const c = new Array<number>(n).fill(0);
      for (const [k, gain] of gains) c[k] = gain;
      return solve(rows(), c);
    });
    for (const { e, gains } of geared) {
      const gives = answers.reduce(
        (sum, z) =>
          sum + Math.abs(gains.reduce((s, [k, x]) => s + x * (z?.[k] ?? 0), 0)),
        0
      );
      e.shaft!.J = gives > 0 ? 1 / gives : 1;
    }
  }
  private feelBars() {
    const { cranked, frames } = this;
    const on = cranked.map((g) => frames.bodyOf(g.bar));
    cranked.forEach(({ e, bar, ratio }, k) => {
      const J = frames.inertiaAt(bar, this.world) / (ratio ** 2 || 1e-12);
      e.shaft!.J = J / on.filter((B) => B === on[k]).length;
    });
  }
  /**
   * The circuit goes on by h, just before the machine does. A motor's current makes its torque and the
   * shaft's speed makes its voltage, both within the step: the shaft is taken to go on speeding up as
   * it did, and to answer to the current on top of that.
   */
  private stepBoard(h: number) {
    const { board, geared, cranked, frames, P } = this;
    const d = h - this.ahead;
    this.ahead = Math.max(0, -d);
    if (!(d > 0)) return;
    const follow = (g: Shafted, now: number) => {
      const { e } = g;
      const rate = (now - g.was) / h;
      // a hit is over and does not go on: the smaller of the last two, and nothing where they differ
      const a = rate * g.rate > 0 ? Math.sign(rate) * Math.min(Math.abs(rate), Math.abs(g.rate)) : 0; // prettier-ignore
      g.was = now;
      g.rate = rate;
      e.om = now;
      e.shaft!.T = e.shaft!.J * a - e.c.props.K * e.mean;
    };
    for (const g of geared) follow(g, this.speedAt(g));
    for (const g of cranked) follow(g, g.ratio * frames.speedAt(g.bar));
    board.step(d);
    for (const { e, bar, ratio } of cranked)
      frames.setTorque(bar, ratio * e.c.props.K * e.mean);
    for (const { e, at } of geared) P.p[at] = e.mean;
  }
  /** work that the circuit's motors did on the machine while it went from where `at` was read, J */
  private handedOver() {
    return this.geared.map((g) => this.angleAt(g));
  }
  /**
   * How the teeth of a train are engaged. A gear with nothing on it is turned to where the first one's
   * angle says, so that the equations need no angle in between; one that carries something, or has a
   * spring, stays as it is turned.
   */
  private engage({ gears, way, locked }: Train) {
    const [first] = gears;
    if (locked) return;
    for (const g of gears.slice(1))
      if (!g.props.k && !this.machine.parts.some((p) => p.parent === g.id))
        g.props.a =
          ((way.get(g.id)! * first.props.r) / g.props.r) * first.props.a;
  }
  /**
   * How fast the first gear of a train goes when gears of other speeds have come into mesh: the push of
   * teeth on teeth takes the speeds together and leaves Σ I ω r₁/r, as in any hit where two then go on
   * as one.
   */
  private speedOf({ gears, way }: Train, w: number) {
    const [first] = gears;
    let [push, inertia, same] = [0, 0, true];
    for (const g of gears) {
      const gain = (way.get(g.id)! * first.props.r) / g.props.r;
      const own = this.machine.start[`${g.id}:psi`]?.w ?? gain * w;
      const I = g.props.m * g.props.r ** 2;
      push += I * gain * own;
      inertia += I * gain * gain;
      same &&= Math.abs(own - gain * w) < 1e-9 * (1 + Math.abs(own));
    }
    return same ? w : push / inertia;
  }
  /** where a coordinate begins that nobody has set */
  private at0(id: string, slot: string) {
    const p = this.part(id);
    if (slot === "psi") return p?.props.a ?? 0;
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
    const held = this.board.stored + this.frames.energy(this.machine.g);
    if (!this.P.n) return held;
    this.P.aux(this.q, this.w, this.aux);
    return this.aux[0] + held;
  }

  /** how high the ground is at x, the highest that is not above y; −∞ where there is none */
  readonly below = (x: number, y: number) => {
    let best = -Infinity;
    for (const p of this.machine.parts) {
      if (p.type !== "ground") continue;
      const curve = shapeOf(p);
      const h = curve ? heightAt(curve, x, y) : p.props.y;
      if (h <= y) best = Math.max(best, h);
    }
    return best;
  };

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
    this.frameUp();
    this.plugIn();
    this.askRate();
    this.resetBooks();
  }
  private resetBooks() {
    this.E0 = this.readEnergy();
    this.workIn = this.lost = 0;
    this.board.given = this.board.heat = 0;
    this.frames.forget();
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
    // every gear's own, whichever of its train the coordinate is of: they may be taken apart
    for (const { gears } of this.trains)
      for (const g of gears) {
        const { angle, speed } = this.gearOf(g.id);
        start[`${g.id}:psi`] = { q: angle, w: speed };
      }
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
    for (const { gears } of this.trains)
      for (const g of gears) g.props.a = this.gearOf(g.id).angle;
    const mine = { ...start };
    edit();
    // touches that are going on carry on: forgotten, what stands on the ground would sink into it
    const name = (c: System["contacts"][number]) =>
      `${c.part}|${c.other}|${c.R}|${c.long === undefined}|${c.tag}`;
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
    this.E0 = this.readEnergy() - this.gained + this.spent - off;
  }

  // ---------------------------------------------------------------- moving
  /** goes on by `span` seconds of its own time, or as far as fits in a picture. Returns how far */
  advance(span: number): number {
    if (this.still || !(span > 0) || this.stuck !== undefined) return 0;
    const began = this.now();
    const whole = this.fuses();
    this.feelShafts();
    const { frames, cranked } = this;
    // without a machine nothing asks for finer steps than the frames do
    const rate = this.P.n || frames.empty ? this.rate : 1 / (cranked.length ? 1 / 960 : frames.span); // prettier-ignore
    const steps = Math.max(1, Math.ceil(span * rate - 1e-9));
    let h = span / steps;
    let done = 0;
    for (let i = 1; span - done > 1e-9 * h; i++) {
      const d = Math.min(h, span - done);
      if (this.carried) this.moveAxle(d);
      // a rope that comes off puts another circuit in place of this one, with the same in it
      if (!this.board.empty) this.stepBoard(d);
      if (!this.P.n) {
        if (!this.stepFrames(d, cranked.length > 0)) return 0;
        done += d;
        if (this.now() - began > BUDGET) break;
        continue;
      }
      const from = this.handedOver();
      const [a, b] = this.P.rk4(this.q, this.w, d);
      this.workIn += a;
      this.lost += b;
      // the torque of a motor is no work from outside: the circuit's books have it
      this.handedOver().forEach((to, k) => {
        const { e } = this.geared[k];
        this.workIn -= e.c.props.K * e.mean * (to - from[k]);
      });
      // after very many hits in one step the engine stops in the middle of it
      const { left } = impact;
      impact.left = 0;
      done += d - left;
      this.ahead += left;
      if (this.watch.any && d > left) {
        const free = this.watch.step(this.q, this.w, d - left);
        if (free) {
          this.free(free);
          h = Math.min(h, 1 / this.rate);
        }
      }
      if (!this.stepFrames(d - left, cranked.length > 0)) return 0;
      const ask = left > 0 || i % 32 === 0 || !this.board.empty || !frames.empty; // prettier-ignore
      if (ask && this.now() - began > BUDGET) break;
    }
    // what the frames still owe, so that all of the picture is of one time
    if (!this.stepFrames(0, true)) return 0;
    this.t += done;
    this.pace += (done / span - this.pace) / 20;
    const { P, q, w } = this;
    if (P.ext.stuck || !q.every(Number.isFinite) || !w.every(Number.isFinite)) {
      P.ext.stuck = false;
      this.stuck =
        "The motion blew up: something has no mass, or is far too stiff. Reset, and give it other values.";
      return 0;
    }
    if (!this.board.V.every(Number.isFinite)) {
      this.stuck =
        "The circuit has no answer with these values. Reset, and give it others.";
      return 0;
    }
    if (this.fuses() < whole)
      this.news = "A fuse melted: more than twice its rated current. Reset puts it back."; // prettier-ignore
    if (P.smooth && began - this.asked > ASK) this.askRate();
    this.follow();
    return done;
  }
  private stepFrames(h: number, now: boolean) {
    if (this.frames.empty || this.frames.step(h, this.world, now)) return true;
    this.stuck =
      "A bar is pulled harder than this can follow. Reset, or give it other values.";
    return false;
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
    return this.readEnergy() - this.E0 - this.gained + this.spent;
  }
  get spent() {
    return this.lost + this.board.heat + this.frames.lost;
  }
  /** what came in from outside: by hands and wind, and from the sources of the circuit */
  private get gained() {
    return this.workIn + this.board.given + this.frames.given;
  }
  /** nothing here can move, and no current can flow */
  get still() {
    return (
      !this.P.n && this.board.empty && !this.frames.bodies.some((B) => B.n)
    );
  }
  private fuses() {
    return this.board.parts.filter((e) => e.c.type === "fuse" && !e.blown)
      .length;
  }
  /**
   * Something about the circuit is changed. Where no motor of it is on the machine, and none comes on
   * it, the machine's own equations stay as they are.
   */
  rewire(edit: () => void, onMachine = false) {
    const { comps } = this.machine;
    if (onMachine || comps.some((c) => c.drives !== undefined)) {
      this.change(edit);
      return;
    }
    const off = this.balance;
    edit();
    this.stuck = undefined;
    this.plugIn(this.ran);
    if (this.t > 0)
      this.E0 = this.readEnergy() - this.gained + this.spent - off;
    else this.resetBooks();
  }
  /** the middle of what a motor turns there */
  axleOf(id: string): Point | undefined {
    const bar = this.bar(id);
    if (bar) {
      const { joints } = this.machine;
      return this.frames.posOf(axleEnd(bar, joints) === 1 ? bar.b : bar.a);
    }
    const p = this.part(id);
    if (!p) return undefined;
    if (p.type === "cart")
      return this.local(id, 0, -p.props.h / 2 - p.props.rw);
    if (p.type === "rod") return this.mountOf(p);
    return [p.props.x, p.props.y];
  }
  joint(id: string | null | undefined) {
    return this.machine.joints.find((j) => j.id === id);
  }
  bar(id: string | null | undefined) {
    return this.machine.bars.find((b) => b.id === id);
  }
  comp(id: string | null | undefined) {
    return this.machine.comps.find((c) => c.id === id);
  }
  /** a switch is turned by hand. Before it has run, that is how it starts */
  press(id: string, closed: boolean) {
    const c = this.comp(id);
    if (!c) return;
    if (this.t === 0) {
      if (closed) c.closed = true;
      else delete c.closed;
    }
    this.board.press(id, closed);
  }
  index(part: string, slot: string) {
    return this.sys.coords.findIndex((c) => c.part === part && c.slot === slot);
  }
  /** which coordinate turns a gear (below 0: none, it is locked), how many times, its angle and speed */
  gearOf(id: string) {
    const by = this.sys.geared.find((g) => g.part === id);
    const i = this.index(by ? (by.lead?.part ?? "") : id, "psi");
    const { gain, at } = by ?? { gain: 1, at: 0 };
    return i < 0
      ? { i, gain, angle: at, speed: 0 }
      : { i, gain, angle: gain * this.q[i] + at, speed: gain * this.w[i] };
  }
  isLocked(id: string) {
    return trainOf(this.trains, id)?.locked ?? false;
  }
  /** whether the pointer turns this piece round its axle, rather than taking it along */
  private turns(p: Part | undefined, slot?: string) {
    return p?.type === "gear" && slot === "rim";
  }
  private gearsBut(gone: readonly Part[]) {
    return this.machine.parts.filter(
      (p) => p.type === "gear" && !gone.includes(p)
    );
  }
  /** where a gear of this size would go that is put here; nothing where there is no room */
  seat(r: number, at: Point, own?: Part) {
    return seatGear(this.gearsBut(own ? [own] : []), r, at, SNAP);
  }
  /** a gear of another size: those in mesh with it make room. False where they cannot */
  resizeGear(p: Part, r: number): boolean {
    const { parts } = this.machine;
    const gears = this.gearsBut([]);
    const was = gears.map((g) => ({ ...g.props }));
    const { trains } = this;
    this.change(() => {
      const k = r / p.props.r;
      p.props.r = r;
      // what hangs on its face stays on it
      for (const x of parts)
        if (x.parent === p.id && k < 1) {
          x.props.ox *= k;
          x.props.oy *= k;
        }
      regear(trains, p.id);
    });
    const fits = gears.every((g) =>
      gears.every(
        (o) =>
          o === g ||
          Math.hypot(g.props.x - o.props.x, g.props.y - o.props.y) >
            g.props.r + o.props.r - MESH
      )
    );
    if (fits) return true;
    this.change(() => {
      gears.forEach((g, i) => Object.assign(g.props, was[i]));
      const k = p.props.r / r;
      for (const x of parts)
        if (x.parent === p.id && k > 1) {
          x.props.ox *= k;
          x.props.oy *= k;
        }
    });
    return false;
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
    if (this.part(id)?.type === "gear") return this.gearOf(id).angle;
    let a = 0;
    for (const i of this.sys.frameAngle.get(id) ?? []) a += this.q[i];
    return a;
  }
  /** where a rod or a spring hangs from */
  mountOf(p: Part): Point {
    const host = this.part(p.parent);
    // a pulley's block
    if (!host) return this.posOf(p.parent ?? "") ?? [0, 0];
    return isBody(host) || host.type === "gear"
      ? this.local(host.id, p.props.ox ?? 0, p.props.oy ?? 0)
      : (this.posOf(host.id) ?? [0, 0]);
  }

  /** where the end of a spring is that holds any two things */
  tie(st: RopeStop): Point {
    const p = this.part(st.id);
    const at = this.posOf(st.id) ?? [0, 0];
    if (!p) return at;
    if (st.rim !== undefined) {
      const a = st.rim + (this.q[this.index(p.id, "phi")] ?? 0);
      return [at[0] + p.props.R * Math.cos(a), at[1] + p.props.R * Math.sin(a)];
    }
    return isBody(p) || p.type === "gear"
      ? this.local(p.id, st.ox ?? 0, st.oy ?? 0)
      : at;
  }

  // ---------------------------------------------------------------- by hand
  /** a free cart or block that is put near the ground is stood on it, level or as the ground slopes */
  stand(p: Part, reach: number) {
    const at = (slot: string) => this.index(p.id, slot);
    const [ix, iy, it] = [at("x"), at("y"), at("th")];
    if (!isFree(p) || iy < 0) return;
    const cart = p.type === "cart";
    const [w, h] = cart ? [p.props.w / 2, p.props.h / 2] : halfSize(p);
    const { rw } = p.props;
    const side = cart ? 0.64 * w : w;
    const down = cart ? h + 2 * rw : h;
    const x = this.q[ix];
    const y = this.q[iy];
    const from = y - down + reach;
    const [a, b] = [-side, side].map((d) => this.below(x + d, from));
    if (Math.max(a, b) < y - down - reach) return;
    // one of them over an edge: it is let down level
    const both = Math.abs(a - b) < 2 * side;
    const tilt = both ? Math.atan2(b - a, 2 * side) : 0;
    this.q[it] = tilt;
    this.q[iy] =
      (both ? (a + b) / 2 : Math.max(a, b)) + down / Math.cos(tilt) + 0.01;
    // from just above it is let down until something touches
    for (let i = 0; i < 40 && this.P.touching(this.q); i++) this.q[iy] += 0.01;
    let step = 0.02;
    for (let i = 0; i < 24; i++) {
      this.q[iy] -= step;
      if (!this.P.touching(this.q)) continue;
      this.q[iy] += step;
      step /= 2;
    }
  }
  /** what goes along when a part is taken hold of: a guide pulley sits on something, a joint may not */
  private holder(id: string): Part | undefined {
    const p = this.part(id);
    return p?.type === "idler" ? this.part(p.parent) : p;
  }
  middleOf({ a, b }: { a: string; b: string }): Point {
    const [p, q] = [a, b].map((id) => this.frames.posOf(id)!);
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  }
  /** where the piece is that a drag moves; nothing where it only turns */
  handle(id: string, slot?: string): Point | undefined {
    const bar = this.bar(id);
    if (bar) return this.middleOf(bar);
    if (isJointId(id)) return this.frames.posOf(id);
    const p = this.part(id);
    if (!p || this.turns(p, slot)) return undefined;
    if (p.type === "pulley" && slot) return this.posOf(`${id}:${slot}`);
    if (p.type === "gear") return [p.props.x, p.props.y];
    if (p.line) return p.line[0];
    return this.posOf(id) ?? [p.props.x ?? 0, p.props.y ?? 0];
  }
  private turner(p: Part, at: Point) {
    const { i, gain } = this.gearOf(p.id);
    return i < 0
      ? undefined
      : new Turn(() => [p.props.x, p.props.y], 1 / gain, at);
  }
  /**
   * While time runs, what is dragged is pulled as a hand would pull it, by a spring with a damper: all
   * that hangs on it answers. What is fastened to the page gets a place of its own for as long as it is
   * carried.
   */
  grab(id: string, at: Point, slot?: string): boolean {
    if (isFrameId(id)) return this.stuck === undefined && this.frames.grab(id, at); // prettier-ignore
    const p = this.holder(id);
    if (p === undefined || this.grip !== undefined) return false;
    if (this.stuck !== undefined || isGuide(p) || p.type === "rope")
      return false;
    if (this.turns(p, slot)) {
      const turn = this.turner(p, at);
      if (!turn) {
        this.news = LOCKED;
        return false;
      }
      this.grip = {
        on: p.id,
        to: [this.q[this.gearOf(p.id).i]],
        off: [0, 0],
        turn,
      };
      this.grasp();
      return true;
    }
    const block = p.type === "pulley" && (slot === "a" || slot === "b");
    if (["anchor", "gear", "pulley"].includes(p.type) && !block) {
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
    const on = grip.turn ? this.gearOf(grip.on).i : grip.on;
    this.P.hold([{ on, to: grip.to }], this.q, this.w);
  }
  pull(at: Point) {
    this.frames.pull(at);
    if (!this.grip) return;
    const { to, off, turn } = this.grip;
    if (turn) {
      to[0] += turn.to(at);
      return;
    }
    [to[0], to[1]] = this.clearOfGears([at[0] + off[0], at[1] + off[1]]);
  }
  /** gears that are carried while time runs come up to others, and neither into them nor into mesh */
  private clearOfGears(to: Point): Point {
    const p = this.carried;
    const train = p && trainOf(this.trains, p.id);
    if (!train) return to;
    const others = this.gearsBut(train.gears);
    if (!others.length) return to;
    // from where they are now, a little at a time: so they go round the others, and not through them
    let { x, y } = p.props;
    const far = Math.hypot(to[0] - x, to[1] - y);
    const step = Math.max(0.05, far / 200);
    for (let gone = 0; gone < far; gone += step) {
      const left = Math.hypot(to[0] - x, to[1] - y);
      const k = Math.min(1, step / (left || 1));
      x += k * (to[0] - x);
      y += k * (to[1] - y);
      for (const g of train.gears)
        for (const o of others) {
          const dx = x + g.props.x - p.props.x - o.props.x;
          const dy = y + g.props.y - p.props.y - o.props.y;
          const d = Math.hypot(dx, dy) || 1e-9;
          const over = g.props.r + o.props.r + 0.01 - d;
          if (over <= 0) continue;
          x += (over * dx) / d;
          y += (over * dy) / d;
        }
    }
    return [x, y];
  }
  /** what a hand pulls along, and where to */
  get held(): { at: Point; to: Point } | undefined {
    const { grip } = this;
    if (!grip) return this.frames.held;
    const to: Point = [grip.to[0], grip.to[1]];
    // what is turned by its rim has no spring to be seen
    const at = grip.turn ? undefined : this.posOf(grip.on);
    return { at: at ?? to, to };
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
    const dx = this.q[i] - p.props.x;
    const dy = this.q[i + 1] - p.props.y;
    // gears in mesh go together
    for (const g of trainOf(this.trains, p.id)?.gears ?? [p]) {
      g.props.x += dx;
      g.props.y += dy;
    }
  }
  letGo() {
    this.frames.letGo();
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
    this.turning = p && this.turns(p, slot) ? this.turner(p, at) : undefined;
  }
  /** by how much each rope is stretched beyond its own length */
  private strain() {
    const all = this.ropes();
    return this.machine.parts.map((p) =>
      p.type === "rope"
        ? Math.max(0, (all.get(p.id)?.length ?? 0) - p.props.L0)
        : 0
    );
  }
  /**
   * While time stands still, a drag puts a part elsewhere by its own coordinate, at rest. Returns why
   * it did not go there, if there is something to tell
   */
  put(id: string, at: Point, slot?: string): string | undefined {
    if (isFrameId(id)) return this.putFrame(id, at);
    const p = this.part(id);
    if (!p) return undefined;
    if (p.type === "idler" && this.part(p.parent)?.type === "anchor")
      return this.put(p.parent!, at);
    if (this.turns(p, slot)) {
      if (!this.turning) return LOCKED;
      this.q[this.gearOf(id).i] += this.turning.to(at);
      this.w.fill(0);
      return undefined;
    }
    const set = (name: string, v: number) => {
      const i = this.index(id, name);
      if (i >= 0) this.q[i] = v;
    };
    // an ideal rope again, where the pulley or its blocks are put elsewhere
    if (this.loose.delete(id)) this.change(() => {});
    const before = this.q.slice();
    const was = { ...p.props };
    const { line } = p;
    const pressed = this.P.touching(this.q);
    const tight = this.strain();
    const { props } = p;
    const shift = (edit: () => void) => this.change(edit);
    let seat = true;
    if (p.type === "anchor") shift(() => ([props.x, props.y] = at));
    else if (line) {
      const [dx, dy] = [at[0] - line[0][0], at[1] - line[0][1]];
      shift(() => (p.line = line.map(([x, y]) => [x + dx, y + dy])));
    } else if (p.type === "ground") shift(() => ([, props.y] = at));
    else if (isGuide(p)) shift(() => ([props.fx, props.fy] = at));
    else if (p.type === "idler") {
      const [x, y] = this.toLocal(p.parent!, at);
      shift(() => ([props.ox, props.oy] = [x, y]));
    } else if (p.type === "gear") {
      const free = this.seat(props.r, at, p);
      if (!free) return "There is no room for the gear there.";
      shift(() => ([props.x, props.y] = free));
    } else if (p.type === "pulley" && !slot)
      shift(() => ([props.x, props.y] = at));
    else seat = false;
    if (p.type === "pulley" && slot)
      set(
        "s",
        slot === "a" ? props.y - props.l1 - at[1] : at[1] - props.y + props.l2
      );
    else if (p.type === "ball" || isFree(p)) {
      set("x", at[0]);
      set("y", at[1]);
    } else if (p.type === "cart" && !isGuide(p)) set("x", at[0]);
    else if (p.type === "slider" && p.parent !== undefined) {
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
    if (seat)
      shift(() => {
        Object.assign(props, was);
        if (line) p.line = line;
      });
    this.q.set(before);
    this.w.fill(0);
    return longer
      ? "A rope is at its full length there. To make it longer, click it and change its length."
      : undefined;
  }
  /**
   * A joint or a bar is put elsewhere. The bars become as long as they are drawn then: another linkage,
   * which starts from here
   */
  private putFrame(id: string, at: Point): string | undefined {
    const { machine, frames } = this;
    const bar = this.bar(id);
    const [x, y] = this.handle(id) ?? at;
    const moved = bar ? [bar.a, bar.b] : [id];
    const own = frames.bodyOf(id);
    const all = machine.joints.filter((j) => frames.bodyOf(j.id) === own);
    const place = new Map(
      all.map((j): [string, Point] => {
        const p = frames.posOf(j.id)!;
        // before it has run, where it is drawn and not where its weight has let it down to
        const [a, b] = this.t > 0 ? p : [j.x, j.y];
        return [
          j.id,
          moved.includes(j.id)
            ? [+(p[0] + at[0] - x).toFixed(6), +(p[1] + at[1] - y).toFixed(6)]
            : [a, b],
        ];
      })
    );
    const ends = machine.bars.filter((c) => place.has(c.a));
    const gap = (c: { a: string; b: string }) => {
      const [p, q] = [place.get(c.a)!, place.get(c.b)!];
      return Math.hypot(q[0] - p[0], q[1] - p[1]);
    };
    const mine = ends.filter((c) => moved.includes(c.a) || moved.includes(c.b));
    if (mine.some((c) => gap(c) < 0.01)) return undefined;
    if (mine.some((c) => c.type === "cord" && gap(c) > c.props.L))
      return "A rope is at its full length there. To make it longer, click it and change its length.";
    this.reframe(
      () => {
        for (const j of all) [j.x, j.y] = place.get(j.id)!;
      },
      new Set([...place.keys(), ...ends.map((c) => c.id)])
    );
    return undefined;
  }
  /**
   * What hangs together with these joints is from now on as it lies: it starts from here, and new bars
   * fit in between
   */
  drawAnew(ids: readonly string[]) {
    if (!(this.t > 0)) return;
    const { frames, machine } = this;
    const own = new Set(ids.map((id) => frames.bodyOf(id)));
    const all = machine.joints.filter((j) => own.has(frames.bodyOf(j.id)));
    const bars = machine.bars.filter((c) => own.has(frames.bodyOf(c.a)));
    this.reframe(
      () => {
        for (const j of all) [j.x, j.y] = frames.posOf(j.id)!;
      },
      new Set([...all, ...bars].map((o) => o.id))
    );
  }
  /** a joint that was let go on another becomes one with it. Returns the one that is left */
  mergeAt(id: string, reach: number): string | undefined {
    const at = this.frames.posOf(id);
    if (!at) return undefined;
    const { joints } = this.machine;
    const far = (o: string) => {
      const [x, y] = this.frames.posOf(o)!;
      return Math.hypot(x - at[0], y - at[1]);
    };
    const into = joints
      .filter((j) => j.id !== id && far(j.id) < reach)
      .sort((a, b) => far(a.id) - far(b.id))
      // not two ends of one short bar, which would be gone
      .find(
        (j) =>
          !barsAt(this.machine, id).some((c) => c.a === j.id || c.b === j.id)
      );
    if (!into) return undefined;
    this.change(() => mergeJoints(this.machine, id, into.id));
    return into.id;
  }
  /** no block starts below the ground or on the rim of its pulley */
  fitPulleys() {
    for (const p of this.machine.parts) {
      if (p.type !== "pulley" || this.loose.has(p.id)) continue;
      const i = this.index(p.id, "s");
      const [lo, hi] = pulleyRange(p, this.below);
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
