/**
 * Frames as they are drawn: joints, and what goes from one to another. Here they become bodies that move
 * (frame.ts): a beam and a rope in many pieces, a stiff joint as angles that are kept.
 */
import {
  FrameBody,
  type Bend,
  type FrameNode,
  type FrameWorld,
  type Spin,
  type Stick,
} from "./frame";
import type { Place } from "./curve";

/** Young's modulus, Pa; density, kg/m³; the stress that it bears, pulled and pushed, Pa */
export interface Stock {
  name: string;
  E: number;
  rho: number;
  pull: number;
  push: number;
}
const stock = (
  name: string,
  E: number,
  rho: number,
  pull: number,
  push = pull
): Stock => ({ name, E, rho, pull, push });
export const STOCK = {
  steel: stock("steel", 2e11, 7850, 4e8),
  alu: stock("aluminium", 6.9e10, 2700, 2.7e8),
  ti: stock("titanium", 1.14e11, 4430, 8.8e8),
  oak: stock("oak, along the grain", 1.2e10, 720, 9e7, 5e7),
  concrete: stock("concrete", 3e10, 2400, 3e6, 3e7),
  cfrp: stock("carbon fibre", 1.35e11, 1600, 1.5e9, 1.2e9),
  nylon: stock("nylon", 3e9, 1140, 7.5e7),
  rubber: stock("rubber", 5e6, 1100, 1.5e7),
} as const;
export type StockName = keyof typeof STOCK;
export const isStock = (name: unknown): name is StockName =>
  typeof name === "string" && Object.prototype.hasOwnProperty.call(STOCK, name);

export interface FrameProp {
  label: string;
  unit: string;
  def: number;
  min: number;
  max: number;
}
const num = (
  label: string,
  unit: string,
  def: number,
  min = 0,
  max = 1e6
): FrameProp => ({ label, unit, def, min, max });

export type Hold = "free" | "pin" | "slide";
export const isHold = (x: unknown): x is Hold =>
  x === "free" || x === "pin" || x === "slide";
/** a joint where it starts */
export interface FrameJoint {
  id: string;
  x: number;
  y: number;
  props: Record<string, number>;
  hold: Hold;
  /** the bars that meet here keep their angles */
  stiff?: boolean;
}
export const JOINT_PROPS: Record<string, FrameProp> = {
  m: num("extra mass on it", "kg", 0),
  ang: num("tilt of the rail", "°", 0, -180, 180),
};
/** the ball that a joint's mass is drawn as, and that meets the ground and the air, m */
export const ballOf = ({ props: { m } }: FrameJoint) =>
  m > 0 ? min(0.25, max(0.06, 0.075 * Math.cbrt(m))) : 0;

const thick = (def: number) => num("thickness", "mm", def, 0.1, 1000);
export const BARS = {
  link: { name: "Bar", props: { d: thick(20) } },
  beam: { name: "Beam", props: { d: thick(20) } },
  cord: {
    name: "Hanging rope",
    props: { d: thick(6), L: num("length", "m", 1, 0.01, 1e4) },
  },
  coil: {
    name: "Coil spring",
    props: {
      k: num("stiffness", "N/m", 400),
      c: num("damping", "N·s/m", 0.5),
      L: num("length at rest", "m", 1, 0.01, 1e4),
    },
  },
  ram: {
    name: "Ram",
    props: {
      d: thick(20),
      A: num("stroke, each way", "% of its length", 15, 0, 90),
      f: num("strokes a second", "Hz", 0.5, 0, 100),
      ph: num("starts at", "°", 0, -360, 360),
    },
  },
  crank: {
    name: "Crank",
    props: {
      d: thick(20),
      rps: num("turns a second (− is clockwise)", "", 0.5, -100, 100),
      T: num("most torque", "N·m", 200),
    },
  },
} as const satisfies Record<
  string,
  { name: string; props: Record<string, FrameProp> }
>;
export type BarType = keyof typeof BARS;
export const isBarType = (type: unknown): type is BarType =>
  typeof type === "string" && Object.prototype.hasOwnProperty.call(BARS, type);
/** what goes from one joint to another */
export interface FrameBar {
  id: string;
  type: BarType;
  a: string;
  b: string;
  props: Record<string, number>;
  stock: StockName;
}
/** a coil spring is drawn without mass and has no stock */
export const isStuffed = ({ type }: FrameBar) => type !== "coil";

const { max, min, PI } = Math;
/** a round bar's section and what it is made of */
export function solidOf({ props, stock }: FrameBar) {
  const s = STOCK[stock];
  const r = props.d / 2000;
  return { ...s, r, A: PI * r * r, I: (PI * r ** 4) / 4 };
}
const PIECES: Partial<Record<BarType, number>> = { beam: 12, cord: 16 };
export const piecesOf = ({ type }: FrameBar) => PIECES[type] ?? 1;

/** a motor of the circuit on a bar: its inertia at the bar, and its friction there */
export interface BarRotor {
  bar: string;
  J: number;
  b: number;
}
/** what a weightless end weighs, kg: with no mass at all no acceleration would be right */
const PIN = 0.005;
const LATE = 2e-4;
const QUIET = 0.03;

/** which end of a bar is held fast, for what turns it. Below 0: neither, or both */
export function axleEnd(bar: FrameBar, joints: readonly FrameJoint[]): number {
  const held = [bar.a, bar.b].map(
    (id) => joints.find((j) => j.id === id)?.hold === "pin"
  );
  return held[0] === held[1] ? -1 : held[0] ? 0 : 1;
}

interface Spot {
  body: FrameBody;
  i: number;
}
interface Drawn {
  joints: readonly FrameJoint[];
  bars: readonly FrameBar[];
  g: number;
  rotors?: readonly BarRotor[];
}

export class Frames {
  readonly bodies: FrameBody[] = [];
  /** where each place is: joints by their id, and the places within a bar as "b3#5" */
  readonly spots = new Map<string, Spot>();
  /** the sticks of each bar, from its first end to its second */
  readonly sticks = new Map<string, { body: FrameBody; stick: Stick }[]>();
  /** what each body is owed, s */
  private readonly owed = new Map<FrameBody, number>();
  /** how long each has lain still, s */
  private readonly calm = new Map<FrameBody, number>();
  private grip: { key: string; off: Place } | undefined;

  /** `was`: those that these come from; what is still there goes on as it was, but for `not` */
  constructor(
    private readonly drawn: Drawn,
    was?: Frames,
    not?: ReadonlySet<string>
  ) {
    this.build((key) =>
      not?.has(key.split("#")[0]) ? undefined : was?.spots.get(key)
    );
  }
  get empty() {
    return !this.bodies.length;
  }

  // ---------------------------------------------------------------- putting it together
  private build(was: (key: string) => Spot | undefined) {
    const { joints, bars, rotors = [], g } = this.drawn;
    const nodes: FrameNode[] = [];
    const keys: string[] = [];
    const sticks: Stick[] = [];
    const owner: string[] = [];
    const bends: Bend[] = [];
    const index = new Map<string, number>();
    const node = (key: string, p: FrameNode) => {
      const old = was(key);
      if (old) {
        const { x, v } = old.body;
        const k = 2 * old.i;
        [p.x, p.y, p.vx, p.vy] = [x[k], x[k + 1], v[k], v[k + 1]];
      }
      index.set(key, nodes.length);
      keys.push(key);
      return nodes.push(p) - 1;
    };
    const HOLDS = { free: 0, slide: 1, pin: 2 } as const;
    for (const j of joints)
      node(j.id, {
        ...{ x: j.x, y: j.y, m: j.props.m, hold: HOLDS[j.hold] },
        ang: (j.props.ang * PI) / 180,
        R: ballOf(j),
      });
    const byId = new Map(joints.map((j) => [j.id, j]));
    /** at each stiff joint, the bars that come in: from, to, which way, how long, how stiff */
    const meets = new Map<FrameJoint, Meet[]>();
    for (const c of bars) {
      const [A, B] = [byId.get(c.a)!, byId.get(c.b)!];
      const { props: p, type } = c;
      const n = piecesOf(c);
      const D = max(1e-6, Math.hypot(B.x - A.x, B.y - A.y));
      const L = p.L ?? D;
      const l = L / n;
      const q = isStuffed(c) ? solidOf(c) : null;
      const list = [index.get(c.a)!];
      const sag =
        type === "cord" && L > D * (1 + 1e-9)
          ? hang([A.x, A.y], [B.x, B.y], n, l)
          : null;
      for (let i = 1; i < n; i++) {
        const [x, y] = sag?.[i] ?? [
          A.x + (i / n) * (B.x - A.x),
          A.y + (i / n) * (B.y - A.y),
        ];
        list.push(
          node(`${c.id}#${i}`, { x, y, m: 0, hold: 0, ang: 0, R: q?.r ?? 0 })
        );
      }
      list.push(index.get(c.b)!);
      const m = q ? q.rho * q.A * l : 0;
      const k = q ? (q.E * q.A) / l : p.k;
      for (let i = 0; i < n; i++) {
        const s: Stick = {
          ...{ a: list[i], b: list[i + 1], L: l, m, k },
          c: q ? 2 * QUIET * Math.sqrt(k * m) : p.c,
          slack: type === "cord",
          soft: type === "coil",
          wide: q ? 2 * q.r : 0,
        };
        if (type === "ram") {
          const [amp, ph] = [p.A / 100, (p.ph * PI) / 180];
          s.beat = { A: amp, f: p.f, ph };
          // it starts as long as it is drawn, wherever in its stroke that is
          s.L = l / (1 + amp * Math.sin(ph));
        }
        sticks.push(s);
        owner.push(c.id);
      }
      const rotor = rotors.find((r) => r.bar === c.id);
      const stick = sticks[sticks.length - 1];
      if (rotor) {
        // it turns about its axle, whichever end that is
        if (axleEnd(c, joints) === 1) [stick.a, stick.b] = [stick.b, stick.a];
        const spin: Spin = { T: 0, b: rotor.b, now: 0, is: 0 };
        stick.spin = spin;
        const at = nodes[stick.b];
        at.extra = (at.extra ?? 0) + rotor.J / D ** 2;
      } else if (type === "crank")
        stick.spin = {
          ...{ om: 2 * PI * p.rps, max: p.T },
          ...{ T: 0, b: 0, now: 0, is: 0 },
        };
      if (type === "beam" && q) {
        const w = 1 / l;
        for (let i = 1; i < n; i++)
          bends.push({
            ...{ c: (q.E * q.I) / l, tau: LATE, tx: 0, ty: 0 },
            w: [
              [list[i - 1], w, 0],
              [list[i], -2 * w, 0],
              [list[i + 1], w, 0],
            ],
          });
      }
      if (!q || type === "cord") continue;
      const firm = ((type === "beam" ? 2 : 3) * q.E * q.I) / l;
      for (const [J, i, j, far] of [
        [A, list[0], list[1], B],
        [B, list[n], list[n - 1], A],
      ] as const) {
        if (!J.stiff) continue;
        const [x, y] = [(far.x - J.x) / D, (far.y - J.y) / D];
        meets.set(J, [...(meets.get(J) ?? []), { i, j, x, y, l, k: firm }]);
      }
    }
    for (const [J, list] of meets) bends.push(...welds(list, J.hold === "pin"));
    this.lighten(nodes, sticks);
    // what hangs together is one body
    const up = nodes.map((_, i) => i);
    const root = (i: number): number =>
      up[i] === i ? i : (up[i] = root(up[i]));
    for (const s of sticks) up[root(s.a)] = root(s.b);
    for (const { w } of bends) for (const [i] of w) up[root(i)] = root(w[0][0]);
    const sets = new Map<number, { n: number[]; s: number[]; b: Bend[] }>();
    const place = nodes.map((_, i) => {
      const r = root(i);
      const set = sets.get(r) ?? { n: [], s: [], b: [] };
      sets.set(r, set);
      return set.n.push(i) - 1;
    });
    sticks.forEach((s, i) => sets.get(root(s.a))!.s.push(i));
    for (const b of bends) sets.get(root(b.w[0][0]))!.b.push(b);
    for (const { n, s, b } of sets.values()) {
      const body = new FrameBody(
        n.map((i) => nodes[i]),
        s.map((i) => ({
          ...sticks[i],
          a: place[sticks[i].a],
          b: place[sticks[i].b],
        })),
        b.map((q) => ({
          ...q,
          w: q.w.map(([i, x, y]): Bend["w"][number] => [place[i], x, y]),
        }))
      );
      this.bodies.push(body);
      n.forEach((i, k) => this.spots.set(keys[i], { body, i: k }));
      s.forEach((i, k) => {
        const list = this.sticks.get(owner[i]) ?? [];
        list.push({ body, stick: body.sticks[k] });
        this.sticks.set(owner[i], list);
      });
      const old = n.map((i) => was(keys[i])?.body).find(Boolean);
      if (old) body.t = old.t;
      // a frame of stiff bars that cannot move starts at rest under its load, not with a jolt; a beam is
      // let go straight, and rings
      const still =
        !old &&
        body.n > 0 &&
        body.n < 120 &&
        !body.sticks.some((q) => q.slack ?? false) &&
        !body.sticks.some((q) => q.beat ?? q.spin) &&
        !s.some((i) => bars.find((c) => c.id === owner[i])?.type === "beam") &&
        body.freedom().ways === 0;
      if (still) body.settle({ g });
    }
  }
  /** what would weigh nothing gets the pin that it has */
  private lighten(nodes: FrameNode[], sticks: readonly Stick[]) {
    const heavy = new Set(sticks.flatMap((s) => (s.m ? [s.a, s.b] : [])));
    nodes.forEach((p, i) => {
      if (!heavy.has(i) && !(p.m > 0) && !p.extra) p.m = PIN;
    });
  }

  // ---------------------------------------------------------------- moving
  /** how long a step of it may be, s: a small frame is worked out finer, as it costs nothing */
  static fine = ({ n }: FrameBody) => 1 / (n > 150 ? 240 : n > 40 ? 480 : 960);
  /** the longest step that no body here has to divide */
  get span() {
    return this.bodies.reduce((h, B) => max(h, Frames.fine(B)), 0) || 1 / 960;
  }
  /**
   * All go on by h. What is due may wait until it is worth a step; `now`: nothing waits. False where a bar
   * is pulled harder than can be followed.
   */
  step(h: number, world: FrameWorld, now: boolean): boolean {
    for (const B of this.bodies) {
      if (!B.n && !B.nodes.some((p) => p.to)) continue;
      if (this.rests(B, h)) continue;
      const due = (this.owed.get(B) ?? 0) + h;
      const most = Frames.fine(B) * (1 + 1e-9);
      if (!now && due < most / (1 + 1e-6)) {
        this.owed.set(B, due);
        continue;
      }
      this.owed.set(B, 0);
      const n = Math.ceil(due / most - 1e-9);
      for (let i = 0; i < n; i++) if (!B.step(due / n, world)) return false;
    }
    return true;
  }
  /** what has come to rest is left alone until something about it changes */
  private rests(B: FrameBody, h: number) {
    if (B.pull ?? B.nodes.some((p) => p.to))
      return this.calm.delete(B) && false;
    if (B.sticks.some((s) => s.beat ?? s.spin)) return false;
    const since = this.calm.get(B) ?? 0;
    if (since > 0.3) return true;
    let top = 0;
    for (const x of B.v) top = max(top, Math.abs(x));
    this.calm.set(B, top < 2e-5 ? since + h : 0);
    return false;
  }
  /** something about the world is different: nothing rests */
  wake() {
    this.calm.clear();
  }

  // ---------------------------------------------------------------- reading it
  energy(g: number) {
    return this.bodies.reduce((s, B) => s + B.energy(g), 0);
  }
  get given() {
    return this.bodies.reduce((s, B) => s + B.given, 0);
  }
  get lost() {
    return this.bodies.reduce((s, B) => s + B.lost, 0);
  }
  forget() {
    for (const B of this.bodies) B.given = B.lost = 0;
  }
  private read(key: string, of: "x" | "v"): Place | undefined {
    const spot = this.spots.get(key);
    if (!spot) return undefined;
    const list = spot.body[of];
    return [list[2 * spot.i], list[2 * spot.i + 1]];
  }
  posOf(key: string) {
    return this.read(key, "x");
  }
  speedOf(key: string) {
    return this.read(key, "v");
  }
  /** the places along a bar, from its first joint to its second */
  wayOf(bar: FrameBar): Place[] {
    const keys = [bar.a];
    for (let i = 1; i < piecesOf(bar); i++) keys.push(`${bar.id}#${i}`);
    return [...keys, bar.b].map((k) => this.posOf(k)!);
  }
  /** what pulls along a bar in its middle, N; below 0 it is pushed */
  forceIn(id: string) {
    const list = this.sticks.get(id) ?? [];
    const q = list[list.length >> 1];
    return q ? (q.stick as Stick & { N: number }).N : 0;
  }
  /**
   * How near a bar is to giving way, 0…1: the stress from the pull along it, and from its bending at the
   * worst place, over what its stock bears
   */
  strain(bar: FrameBar): number {
    if (!isStuffed(bar)) return 0;
    const { A, E, r, pull, push } = solidOf(bar);
    const N = this.forceIn(bar.id);
    let bent = 0;
    if (bar.type === "beam") {
      const way = this.wayOf(bar);
      const l = Math.hypot(way[1][0] - way[0][0], way[1][1] - way[0][1]);
      for (let i = 1; i < way.length - 1; i++) {
        const [a, b, c] = [way[i - 1], way[i], way[i + 1]];
        const k = Math.hypot(a[0] - 2 * b[0] + c[0], a[1] - 2 * b[1] + c[1]);
        bent = max(bent, (E * r * k) / (l * l));
      }
    }
    return (Math.abs(N) / A + bent) / (N < 0 ? push : pull);
  }
  massOf(bar: FrameBar) {
    return (this.sticks.get(bar.id) ?? []).reduce((s, q) => s + q.stick.m, 0);
  }
  /** what holds a joint there: across, up and turning */
  supportOf(id: string, g: number) {
    const spot = this.spots.get(id);
    return spot?.body.support(spot.i, g);
  }
  /** every joint and bar that hangs together with this one */
  bodyOf(id: string): FrameBody | undefined {
    return this.spots.get(id)?.body ?? this.sticks.get(id)?.[0]?.body;
  }

  // ---------------------------------------------------------------- by hand
  /** takes hold of the place of this joint or bar that is nearest to `at` */
  grab(id: string, at: Place): boolean {
    const keys = [...this.spots.keys()].filter(
      (k) => k === id || k.startsWith(`${id}#`)
    );
    const bar = this.drawn.bars.find((c) => c.id === id);
    if (bar) keys.push(bar.a, bar.b);
    const far = (k: string) => {
      const [x, y] = this.posOf(k)!;
      return Math.hypot(x - at[0], y - at[1]);
    };
    if (!keys.length) return false;
    const key = keys.reduce((a, b) => (far(b) < far(a) ? b : a));
    const [x, y] = this.posOf(key)!;
    this.grip = { key, off: [x - at[0], y - at[1]] };
    this.pull(at);
    return true;
  }
  pull(at: Place) {
    if (!this.grip) return;
    const { key, off } = this.grip;
    const { body, i } = this.spots.get(key)!;
    const to: Place = [at[0] + off[0], at[1] + off[1]];
    if (body.nodes[i].hold === 2) body.nodes[i].to = to;
    else body.pull = { i, x: to[0], y: to[1] };
  }
  letGo() {
    if (!this.grip) return;
    const { body, i } = this.spots.get(this.grip.key)!;
    delete body.nodes[i].to;
    body.pull = undefined;
    this.grip = undefined;
  }
  /** what a hand has hold of, and where it pulls to */
  get held(): { at: Place; to: Place } | undefined {
    if (!this.grip) return undefined;
    const { body, i } = this.spots.get(this.grip.key)!;
    const { pull } = body;
    const at = this.posOf(this.grip.key)!;
    return { at, to: pull ? [pull.x, pull.y] : (body.nodes[i].to ?? at) };
  }

  // ---------------------------------------------------------------- motors of the circuit
  private turned(bar: string) {
    return this.sticks.get(bar)?.[0];
  }
  speedAt(bar: string) {
    const q = this.turned(bar);
    return q ? q.body.turning(q.stick) : 0;
  }
  inertiaAt(bar: string, world: FrameWorld) {
    const q = this.turned(bar);
    return q ? q.body.inertiaAt(q.stick, world) : 1;
  }
  torqueAt(bar: string) {
    return this.turned(bar)?.stick.spin?.T ?? 0;
  }
  setTorque(bar: string, T: number) {
    const spin = this.turned(bar)?.stick.spin;
    if (spin) spin.T = T;
  }
  /** the work that the torque of the motor on this bar did in the last step of h, J */
  workAt(bar: string, h: number) {
    const spin = this.turned(bar)?.stick.spin;
    return spin ? spin.T * spin.is * h : 0;
  }
}

interface Meet {
  i: number;
  j: number;
  x: number;
  y: number;
  l: number;
  k: number;
}
/** the angles that a stiff joint keeps: against its support, or else against the first bar */
function welds(list: readonly Meet[], clamped: boolean): Bend[] {
  if (clamped)
    return list.map(({ i, j, x, y, l, k }) => ({
      ...{ c: k, tau: LATE, tx: x, ty: y },
      w: [
        [i, -1 / l, 0],
        [j, 1 / l, 0],
      ],
    }));
  const [one] = list;
  return list.slice(1).map((two) => {
    // the second's direction is the first's, turned by the angle they were drawn at
    const co = one.x * two.x + one.y * two.y;
    const si = one.x * two.y - one.y * two.x;
    return {
      ...{ c: 1 / (1 / one.k + 1 / two.k), tau: LATE, tx: 0, ty: 0 },
      w: [
        [one.i, co / one.l - 1 / two.l, si / one.l],
        [one.j, -co / one.l, -si / one.l],
        [two.j, 1 / two.l, 0],
      ],
    };
  });
}

/**
 * Where the joints of a rope of n pieces, each l long, hang between two places: the pull across is the same
 * all along, and each joint's weight adds to the pull down. Newton on those two, from A's end.
 */
export function hang(A: Place, B: Place, n: number, l: number): Place[] {
  const X = B[0] - A[0];
  const Y = B[1] - A[1];
  const f = X < 0 ? -1 : 1;
  let H = 0.3 * n;
  let V = -n / 2;
  const off = (h: number, v: number) => {
    let [x, y, a, b, c] = [-X * f, -Y, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const w = v + i + 0.5;
      const r = Math.hypot(h, w);
      x += (l * h) / r;
      y += (l * w) / r;
      a += (l * w * w) / r ** 3;
      b -= (l * h * w) / r ** 3;
      c += (l * h * h) / r ** 3;
    }
    return [x, y, a, b, c];
  };
  const miss = (h: number, v: number) => {
    const [x, y] = off(h, v);
    return Math.hypot(x, y);
  };
  for (let k = 0; k < 80; k++) {
    const [x, y, a, b, c] = off(H, V);
    if (Math.hypot(x, y) < 1e-13) break;
    const d = a * c - b * b;
    const p = (c * x - b * y) / d;
    const q = (a * y - b * x) / d;
    // half steps until it comes nearer
    let s = 1;
    while (
      s > 1e-6 &&
      (H - s * p <= 0 || miss(H - s * p, V - s * q) > Math.hypot(x, y))
    )
      s /= 2;
    H -= s * p;
    V -= s * q;
  }
  const out: Place[] = [A];
  for (let i = 0; i < n; i++) {
    const w = V + i + 0.5;
    const r = Math.hypot(H, w);
    const [x, y] = out[i];
    out.push([x + (f * l * H) / r, y + (l * w) / r]);
  }
  return out;
}
