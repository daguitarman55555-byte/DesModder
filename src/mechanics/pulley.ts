/**
 * When a pulley stops being ideal (Rafael, 2026-12-21).
 *
 * While its rope is taut and its blocks touch nothing, an Atwood machine has one coordinate s, and that
 * exact equation is what runs. When a block is about to land or meet the pulley, or the rope would have
 * to push, the equation holds no longer: the same blocks go on from the same places at the same speeds
 * as two free bodies, a disk, and a rope that pulls only while it is taut (winchTerms in contact.ts).
 */
import { ROPE_K } from "./contact";
import { blockSize, type Numeric, type Part, type System } from "./engine";
import type { Program } from "./program";

/** the shortest rope a block of radius r can hang by: there it meets the rim */
const nearRim = (R: number, r: number) => Math.sqrt((R + r) ** 2 - R * R);

/** how high the ground is: everywhere the same, or at x, the highest below y */
export type Below = number | undefined | ((x: number, y: number) => number);

/** the runs s that the ground and the rim leave to an ideal pulley, least and most */
export function pulleyRange(
  p: Part,
  ground: Below,
  y = p.props.y,
  x = p.props.x
): [number, number] {
  const { R, l1, l2, m1, m2 } = p.props;
  const ra = blockSize(m1) / 2;
  const rb = blockSize(m2) / 2;
  const under = (side: number) =>
    typeof ground === "function" ? ground(x + side, y) : (ground ?? -Infinity);
  return [
    Math.max(nearRim(R, ra) - l1, under(R) + rb - y + l2), // left up, right down
    Math.min(l2 - nearRim(R, rb), y - l1 - ra - under(-R)),
  ];
}

/** a pulley that has to be let go, and how it goes on */
export interface LetGo {
  part: Part;
  why: "hit" | "slack";
  /** where the free coordinates start, by slot */
  start: Record<"xa" | "ya" | "xb" | "yb" | "turn", { q: number; w: number }>;
  loose: NonNullable<Part["loose"]>;
  /** the axle, and how fast it is carried */
  axle: { x: number; y: number; vx: number; vy: number };
}

/** all that hangs by one side of the rope */
interface Side {
  ids: Set<string>;
  /** [mass, the place that carries it]: together they are its upward momentum */
  masses: [number, string][];
  weight: number;
  /** whether something can push it from outside, so that this has to be asked */
  met: boolean;
  /** its upward momentum and the pushes on it, one step ago */
  py: number;
  F: number;
}
interface Watched {
  part: Part;
  at: number;
  carried: [number, number] | null;
  sides: [Side | null, Side | null];
  was: number;
  /** how hard its rope pulls, in the middle and on each side; not known before two steps */
  T: number;
  ends?: [number, number];
}

/** no place hangs on the accelerations */
const REST = new Float64Array(0);

/**
 * Watches the ideal pulleys of a system that has just been put together: `step` is asked after each
 * step of h, and tells of the first that has to be let go.
 */
export class PulleyWatch {
  private readonly list: Watched[];
  private seen = false;

  constructor(
    private readonly sys: System,
    private readonly parts: readonly Part[],
    private readonly P: Program,
    private readonly N: Numeric,
    private readonly ground: Below,
    private readonly env: { g: number; collide: boolean }
  ) {
    const index = (id: string, slot: string) =>
      sys.coords.findIndex((c) => c.part === id && c.slot === slot);
    this.list = parts
      .filter((p) => p.type === "pulley" && !p.loose)
      .map((part) => ({
        part,
        at: index(part.id, "s"),
        carried: part.carried
          ? [index(part.id, "bx"), index(part.id, "by")]
          : null,
        sides: [this.side(part, "a"), this.side(part, "b")],
        was: 0,
        T: 0,
      }));
  }
  get any() {
    return this.list.length > 0;
  }
  /** how hard the left and the right side of this pulley's rope pull */
  tension(id: string) {
    return this.list.find((p) => p.part.id === id)?.ends;
  }

  /** null where something hangs on it whose pull is not known here */
  private side(p: Part, slot: "a" | "b"): Side | null {
    const block = `${p.id}:${slot}`;
    const ids = new Set([block]);
    const m = slot === "a" ? p.props.m1 : p.props.m2;
    const masses: Side["masses"] = [[m, block]];
    let weight = m * this.env.g;
    for (let grew = true; grew; ) {
      grew = false;
      for (const x of this.parts) {
        if (ids.has(x.id) || !ids.has(x.parent ?? "")) continue;
        const { m: own = 0, mr = 0, beta, mA } = x.props;
        const plain = x.type === "rod" || x.type === "elastic";
        if (!plain || beta || mA || x.tank) return null;
        ids.add(x.id);
        // the middle of a straight bar goes as fast as the mean of its ends
        masses.push([own + mr / 2, x.id], [mr / 2, x.parent!]);
        weight += (own + mr) * this.env.g;
        grew = true;
      }
    }
    const tied = this.parts.some(
      (x) =>
        ids.has(x.other ?? "") || (x.path ?? []).some((st) => ids.has(st.id))
    );
    if (tied || this.sys.magnetic.some((x) => ids.has(x.id))) return null;
    const met =
      this.sys.air.some((s) => ids.has(s.part)) ||
      this.sys.contacts.some((c) => ids.has(c.part) || ids.has(c.other ?? ""));
    return { ids, masses, weight, met, py: 0, F: 0 };
  }

  /** what pushes it up from outside; `pushes` are those of the contacts and the air */
  private pushed(
    side: Side,
    pushes: ReturnType<Program["pushes"]>,
    q: Float64Array,
    w: Float64Array
  ) {
    let F = 0;
    for (const x of pushes) if (side.ids.has(x.id)) F += x.F[1];
    for (const x of this.P.grips(q, w))
      if (typeof x.on === "string" && side.ids.has(x.on)) F += x.F[1];
    return F;
  }

  step(q: Float64Array, w: Float64Array, h: number): LetGo | null {
    const { P, N } = this;
    let pushes: ReturnType<Program["pushes"]> | undefined;
    let out: LetGo | null = null;
    for (const p of this.list) {
      const s = q[p.at];
      const v = w[p.at];
      const { Mp, b, R, Tc = 0 } = p.part.props;
      const T = p.sides.map((side) => {
        if (!side) return undefined;
        let py = 0;
        for (const [m, id] of side.masses)
          if (m) py += m * N.vel.get(id)![1](q, w, REST, N.p);
        if (side.met) pushes ??= P.pushes(q, w);
        const F = this.pushed(side, side.met ? pushes! : [], q, w);
        const pull = (py - side.py) / h + side.weight - (F + side.F) / 2;
        // in the middle of a hit the pushes change too fast to be told from their ends
        const clear =
          Math.abs(F - side.F) <=
          0.2 * Math.max(Math.abs(F), Math.abs(side.F)) + 1e-3 * side.weight;
        side.py = py;
        side.F = F;
        return this.seen && clear ? pull : undefined;
      });
      const a = (v - p.was) / h;
      p.was = v;
      // what is not known on one side follows from the other: their difference turns the disk
      const turn = (Mp / 2) * a + b * v + (Tc / R) * Math.sign(v);
      const Ta = T[0] ?? (T[1] === undefined ? undefined : T[1] + turn);
      const Tb = T[1] ?? (T[0] === undefined ? undefined : T[0] - turn);
      if (Ta !== undefined && Tb !== undefined) {
        p.T = (Ta + Tb) / 2;
        p.ends = [Ta, Tb];
      }
      if (out) continue;
      const near = 2 * Math.abs(v) * h + 1e-5;
      const y = p.carried ? q[p.carried[1]] : p.part.props.y;
      const x = p.carried ? q[p.carried[0]] : p.part.props.x;
      const [lo, hi] = pulleyRange(p.part, this.ground, y, x);
      const hit =
        this.env.collide &&
        ((s >= hi - near && v > 0) || (s <= lo + near && v < 0));
      if (hit) out = this.letGo(p, "hit", q, w);
      else if (
        Math.min(Ta ?? 0, Tb ?? 0) <
        -1e-9 * (1 + p.part.props.m1 + p.part.props.m2)
      )
        // prettier-ignore
        out = this.letGo(p, "slack", q, w);
    }
    this.seen = true;
    return out;
  }

  /** the same instant, told by free blocks instead of the run s */
  private letGo(
    { part, at, carried, T }: Watched,
    why: LetGo["why"],
    q: Float64Array,
    w: Float64Array
  ): LetGo {
    const { R, l1, l2 } = part.props;
    const s = q[at];
    const v = w[at];
    const axle = carried
      ? { x: q[carried[0]], y: q[carried[1]], vx: w[carried[0]], vy: w[carried[1]] } // prettier-ignore
      : { x: part.props.x, y: part.props.y, vx: 0, vy: 0 };
    const { x, y, vx, vy } = axle;
    return {
      part,
      why,
      axle,
      start: {
        xa: { q: x - R, w: vx },
        ya: { q: y - l1 - s, w: vy - v },
        xb: { q: x + R, w: vx },
        yb: { q: y - l2 + s, w: vy + v },
        turn: { q: s / R, w: v / R },
      },
      // stretched as far as it pulled just now
      loose: {
        L0: l1 + l2 + Math.PI * R - Math.max(0, T) / ROPE_K,
        fa: Math.PI,
        fb: 0,
      },
    };
  }
}
