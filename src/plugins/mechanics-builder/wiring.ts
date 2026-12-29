/** Where the wires of a circuit run on the paper, what is under the pointer there, and what flows. */
import { COMPS, type CompType, type Pin, type Wire } from "../../mechanics";
import {
  STEP,
  pinAt,
  placed,
  wireCurrents,
  type Machine,
  type Placed,
  type Point,
} from "./model";
import type { View } from "./drawing";
import type { Simulation } from "./Simulation";

/** half of what a part covers, in steps, as it lies before it is turned */
const BODY: Partial<Record<CompType, Point>> = {
  relay: [1.6, 1.2],
  npn: [1.2, 1.2],
  nmos: [1.2, 1.2],
  motor: [1, 1],
  earth: [0.8, 0.6],
  joint: [0, 0],
};
export const bodyOf = ({ type }: Placed): Point => BODY[type] ?? [1, 0.8];
/** that on the page: from its middle to its sides, m */
const spread = (c: Placed): Point => {
  const [w, h] = bodyOf(c);
  return c.turn % 2 ? [h * STEP, w * STEP] : [w * STEP, h * STEP];
};
export const snap = (x: number) => Math.round(x / STEP) * STEP;

/** a place on the page as the part has it, in steps */
export function inPart(c: Placed, [x, y]: Point): Point {
  const back = { ...c, x: 0, y: 0, turn: (4 - (c.turn % 4)) % 4 };
  return placed(back, (x - c.x) / STEP, (y - c.y) / STEP).map(
    (v) => v / STEP
  ) as Point;
}

type Way = Point[];
interface Laid {
  net: number;
  a: Point;
  b: Point;
}
/** how much of two stretches lies on each other */
const shared = (a: Point, b: Point, c: Point, d: Point) => {
  for (const [k, l] of [
    [0, 1],
    [1, 0],
  ]) {
    const near = 0.2 * STEP;
    if (Math.abs(a[k] - b[k]) > 1e-9 || Math.abs(c[k] - d[k]) > 1e-9) continue;
    if (Math.abs(a[k] - c[k]) > near) continue;
    const from = Math.max(Math.min(a[l], b[l]), Math.min(c[l], d[l]));
    const to = Math.min(Math.max(a[l], b[l]), Math.max(c[l], d[l]));
    if (to - from > 1e-9) return to - from;
  }
  return 0;
};
/**
 * The ways of all wires: level and upright, with at most two bends, round the parts, and never along a
 * wire that they do not belong to.
 */
function layOut({ comps, wires }: Machine, netOf: (p: Pin) => number): Way[] {
  const byId = new Map(comps.map((c) => [c.id, c]));
  const boxes = comps
    .filter((c) => c.type !== "joint")
    .map((c) => ({ c, half: spread(c) }));
  const pins = comps.flatMap((c) =>
    COMPS[c.type].pins.map((_, k) => ({ at: pinAt(c, k), net: netOf([c.id, k]) }))
  ); // prettier-ignore
  const laid: Laid[] = [];
  const cost = (way: Way, net: number) => {
    let sum = 0.4 * STEP * (way.length - 2);
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1], way[i]];
      const [l, r] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
      const [d, u] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
      sum += r - l + u - d;
      for (const { c, half } of boxes) {
        const over = Math.min(r - c.x + half[0], c.x + half[0] - l);
        const high = Math.min(u - c.y + half[1], c.y + half[1] - d);
        if (over > 1e-6 && high > 1e-6) sum += 20 * STEP;
      }
      for (const p of pins) {
        if (p.net === net) continue;
        const [x, y] = p.at;
        const e = 0.3 * STEP;
        if (x > l - e && x < r + e && y > d - e && y < u + e) sum += 12 * STEP;
      }
      for (const s of laid)
        if (s.net !== net) sum += 8 * shared(a, b, s.a, s.b);
    }
    return sum;
  };
  return wires.map((w) => {
    const [a, b] = [w.a, w.b].map(([id, k]) => pinAt(byId.get(id)!, k));
    const net = netOf(w.a);
    const ways: Way[] = [];
    const [dx, dy] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
    if (dx < 1e-9 || dy < 1e-9) ways.push([a, b]);
    else ways.push([a, [b[0], a[1]], b], [a, [a[0], b[1]], b]);
    const between = (k: 0 | 1) => {
      const at = new Set([snap((a[k] + b[k]) / 2)]);
      for (let i = 1; i <= 6; i++)
        for (const v of [a[k], b[k]]) at.add(v + i * STEP).add(v - i * STEP);
      return at;
    };
    for (const x of between(0)) ways.push([a, [x, a[1]], [x, b[1]], b]);
    for (const y of between(1)) ways.push([a, [a[0], y], [b[0], y], b]);
    let [best] = ways;
    let least = Infinity;
    for (const way of ways) {
      const own = cost(way, net);
      if (own >= least - 1e-9) continue;
      least = own;
      best = way;
    }
    for (let i = 1; i < best.length; i++)
      laid.push({ net, a: best[i - 1], b: best[i] });
    return best;
  });
}
const known = new WeakMap<Machine, { key: string; ways: Way[] }>();
/** the way of each wire, laid out again only when something lies elsewhere */
export function waysOf(sim: Simulation): readonly Way[] {
  const { machine, board } = sim;
  let key = "";
  for (const c of machine.comps) key += `${c.id},${c.x},${c.y},${c.turn};`;
  for (const w of machine.wires) key += `${w.a.join()}-${w.b.join()};`;
  const had = known.get(machine);
  if (had?.key === key) return had.ways;
  const ways = layOut(machine, ([id, k]) => board.byId.get(id)?.n[k] ?? -1);
  known.set(machine, { key, ways });
  return ways;
}

// ---------------------------------------------------------------- the pointer
export type Wired =
  | { what: "pin"; pin: Pin }
  | { what: "comp"; comp: Placed }
  | { what: "wire"; wire: Wire; at: Point };

/** the circuit under a place on the paper: a pin, a part, or a wire and where on it */
export function under(
  sim: Simulation,
  view: View,
  at: Point
): Wired | undefined {
  const { comps, wires } = sim.machine;
  if (!comps.length) return undefined;
  const scale = view.width / (view.right - view.left);
  const step = STEP * scale;
  const far = (p: Point) => Math.hypot(p[0] - at[0], p[1] - at[1]) * scale;
  let least = Math.max(4, Math.min(10, 0.6 * step));
  let pin: Pin | undefined;
  for (const c of comps) {
    if (c.type === "joint") continue;
    COMPS[c.type].pins.forEach((_, k) => {
      const d = far(pinAt(c, k));
      if (d >= least) return;
      least = d;
      pin = [c.id, k];
    });
  }
  if (pin) return { what: "pin", pin };
  for (const comp of [...comps].reverse()) {
    if (comp.type === "joint") {
      if (far([comp.x, comp.y]) < 8) return { what: "comp", comp };
      continue;
    }
    const [x, y] = inPart(comp, at).map(Math.abs);
    const [w, h] = bodyOf(comp);
    const more = 4 / step;
    const lead = COMPS[comp.type].pins.length === 2 && x < 2 && y < more;
    if (lead || (x < w + more && y < h + more)) return { what: "comp", comp };
  }
  const ways = waysOf(sim);
  for (const [i, wire] of wires.entries()) {
    const way = ways[i];
    for (let k = 1; k < way.length; k++) {
      const [a, b] = [way[k - 1], way[k]];
      const on = [0, 1].map((n) =>
        Math.min(Math.max(at[n], Math.min(a[n], b[n])), Math.max(a[n], b[n]))
      ) as Point;
      if (far(on) < 6) return { what: "wire", wire, at: on };
    }
  }
  return undefined;
}

// ---------------------------------------------------------------- what flows
/** how far the charges have come in each wire, in pixels, and the currents that move them, A */
export class Flow {
  readonly gone = new Map<string, number>();
  readonly current = new Map<string, number>();
  clear() {
    this.gone.clear();
    this.current.clear();
  }
  /** goes on by dt seconds of the sheet */
  step(sim: Simulation, dt: number) {
    const { wires } = sim.machine;
    if (!wires.length) return;
    const { board } = sim;
    const into = new Map(board.parts.map((e) => [e.c.id, board.into(e)]));
    const all = wireCurrents(wires, ([id, k]) => into.get(id)?.[k] ?? 0);
    wires.forEach(({ id }, k) => {
      const i = all[k];
      this.current.set(id, i);
      // from microamperes to kiloamperes there is something to see
      const by = 28 * Math.asinh(30 * i) * dt;
      this.gone.set(id, (this.gone.get(id) ?? 0) + by);
    });
  }
}
