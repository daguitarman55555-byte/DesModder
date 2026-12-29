/**
 * What the builder keeps: the parts, where each coordinate starts, and what acts on the whole sheet.
 * Plain data, so that it can be saved, undone and compared. Everything that moves is in Simulation.ts.
 */
import {
  COMPS,
  PARTS,
  isCompType,
  joiner,
  type Comp,
  type CompType,
  type FrameBar,
  type FrameJoint,
  type Part,
  type Pin,
  type RopeStop,
  type Wire,
} from "../../mechanics";
import { canCrank, isBarId, readFrames, unhook } from "./frameModel";

/** the parts that can be placed and drawn so far; the engine knows more (docs/MECHANICS_BUILDER_SPEC.md) */
export const SHELF = [
  "anchor",
  "rod",
  "elastic",
  "cart",
  "slider",
  "spring",
  "ball",
  "pulley",
  "idler",
  "rope",
  "gear",
  "ground",
] as const;
export type ShelfType = (typeof SHELF)[number];

export const isShelfType = (type: string): type is ShelfType =>
  (SHELF as readonly string[]).includes(type);

/** where a coordinate is and how fast it goes, under `${part}:${slot}` */
export type Start = Record<string, { q: number; w: number }>;

/** a part of a circuit where it lies: its middle, and how many quarter turns to the left */
export interface Placed extends Comp {
  x: number;
  y: number;
  turn: number;
  /** motor: the part or the bar that it turns; without one it has its own flywheel */
  drives?: string;
}
export interface Machine {
  parts: Part[];
  /** what is electric; its ids are c1, c2… and those of its wires w1, w2… */
  comps: Placed[];
  wires: Wire[];
  /** what may close loops: its ids are j1, j2… and b1, b2… */
  joints: FrameJoint[];
  bars: FrameBar[];
  start: Start;
  /** gravity, m/s² */
  g: number;
  /** density of the air, kg/m³: 0 is none */
  air: number;
  /** the sheet's time over the clock's */
  speed: number;
  view?: [number, number, number, number];
  /** how long the trail of each part is seen, s; 0: it has none, FOREVER: it stays */
  trails: Record<string, number>;
}
export const FOREVER = -1;
/** as long as the trail of a bob is seen that nobody has asked about, s */
export const SEEN = 6;

export type Point = [number, number];

export const emptyMachine = (): Machine => ({
  parts: [],
  comps: [],
  wires: [],
  joints: [],
  bars: [],
  start: {},
  g: 9.81,
  air: 0,
  speed: 1,
  trails: {},
});

export const isBody = (p?: Part) => p?.type === "cart" || p?.type === "slider";
export const isBob = (p?: Part) => p?.type === "rod" || p?.type === "elastic";
/** a cart that cannot move: the channel or guide that something slides in */
export const isGuide = (p?: Part) => p?.type === "cart" && p.props.fixed > 0;
/** a cart or a block that is on nothing: it falls, tilts, and stands on what is there */
export const isFree = (p?: Part) =>
  (p?.type === "cart" && p.props.free > 0 && !isGuide(p)) ||
  (p?.type === "slider" && p.parent === undefined);
/** a cart that only goes to and fro, on a level rail of its own */
export const isRail = (p?: Part) =>
  p?.type === "cart" && !isGuide(p) && !isFree(p);

/** how long this part's trail is seen: a bob that nothing hangs from has one until it is switched off */
export function trailOf({ parts, trails }: Machine, p: Part): number {
  if (p.id in trails) return trails[p.id];
  return isBob(p) && !parts.some((x) => x.parent === p.id && isBob(x))
    ? SEEN
    : 0;
}

/** "p3:a" is the left block of the pulley p3: the part, and which piece of it */
export const partOf = (id: string) => id.split(":")[0];

/** what the engine reads besides the values that it lists: a place, and which wall a spring is on */
const PLACES: Partial<Record<ShelfType, Record<string, number>>> = {
  // side 1: held by a wall on its left instead of a ceiling
  anchor: { x: 0, y: 0, side: 0 },
  spring: { side: 0 },
  // fixed at (fx, fy); channel 1 is closed all round, 2 is open above
  cart: { fixed: 0, fx: 0, fy: 0, channel: 0 },
};
/** and what it takes from others where it is not given: half the size of a block, how far its spring's end is */
const OPTIONAL: Partial<Record<ShelfType, readonly string[]>> = {
  slider: ["bw", "bh", "hx"],
};

export const defaultsOf = (type: ShelfType): Record<string, number> => ({
  ...Object.fromEntries(
    Object.entries(PARTS[type].props).map(([key, spec]) => [key, spec.def])
  ),
  ...PLACES[type],
});

function freshId(letter: string, taken: readonly { id: string }[]) {
  let n = 1;
  while (taken.some((p) => p.id === `${letter}${n}`)) n++;
  return `${letter}${n}`;
}

/** the wheels of a free cart turn by themselves, so they weigh something */
export const WHEEL = { mw: 0.1, least: 0.01 };
function sound(p: Part) {
  if (p.type === "cart" && isFree(p) && !(p.props.mw >= WHEEL.least))
    p.props.mw = p.props.mw > 0 ? WHEEL.least : WHEEL.mw;
}

export function addPart(
  machine: Machine,
  type: ShelfType,
  extra: Partial<Omit<Part, "id" | "type">> = {},
  start: Record<string, number> = {}
): Part {
  const part: Part = {
    ...extra,
    id: freshId("p", machine.parts),
    type,
    props: { ...defaultsOf(type), ...extra.props },
  };
  sound(part);
  machine.parts.push(part);
  for (const [slot, q] of Object.entries(start))
    machine.start[`${part.id}:${slot}`] = { q, w: 0 };
  return part;
}

/** takes a part away, with all that cannot be without it */
export function removePart(machine: Machine, id: string) {
  const gone = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of machine.parts)
      if (
        !gone.has(p.id) &&
        ((p.parent !== undefined && gone.has(partOf(p.parent))) ||
          (typeof p.other === "string" && gone.has(p.other)) ||
          p.path?.some((stop) => gone.has(stop.id)))
      ) {
        gone.add(p.id);
        grew = true;
      }
  }
  machine.parts = machine.parts.filter((p) => !gone.has(p.id));
  for (const id of gone) Reflect.deleteProperty(machine.trails, id);
  for (const c of machine.comps)
    if (c.drives !== undefined && gone.has(c.drives)) delete c.drives;
  machine.start = Object.fromEntries(
    Object.entries(machine.start).filter(
      ([key]) => !gone.has(key.split(":")[0])
    )
  );
  return gone;
}

// ---------------------------------------------------------------- circuits
/** the grid that circuits lie on, m */
export const STEP = 0.25;
const TURNS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
/** a place in a part's own drawing, in steps, on the page */
export const placed = (c: Placed, x: number, y: number): Point => {
  const [a, b] = TURNS[c.turn % 4];
  return [c.x + STEP * (a * x - b * y), c.y + STEP * (b * x + a * y)];
};
export const pinAt = (c: Placed, k: number): Point =>
  placed(c, ...COMPS[c.type].pins[k]);
export const samePin = (a: Pin, b: Pin) => a[0] === b[0] && a[1] === b[1];

export const compDefaults = (type: CompType): Record<string, number> =>
  Object.fromEntries(
    Object.entries(COMPS[type].props).map(([key, spec]) => [key, spec.def])
  );
export function addComp(
  machine: Machine,
  type: CompType,
  [x, y]: Point,
  extra: Partial<Omit<Placed, "id" | "type">> = {}
): Placed {
  const comp: Placed = {
    turn: 0,
    ...extra,
    id: freshId("c", machine.comps),
    type,
    x,
    y,
    props: { ...compDefaults(type), ...extra.props },
  };
  machine.comps.push(comp);
  return comp;
}
/** a wire between two pins; nothing where there is one already, or where both are one */
export function addWire(machine: Machine, a: Pin, b: Pin): Wire | undefined {
  const { wires } = machine;
  if (samePin(a, b)) return undefined;
  if (
    wires.some(
      (w) =>
        (samePin(w.a, a) && samePin(w.b, b)) ||
        (samePin(w.a, b) && samePin(w.b, a))
    )
  )
    return undefined;
  const wire = { id: freshId("w", wires), a, b };
  wires.push(wire);
  return wire;
}
/** takes a part of a circuit or a wire away. Joints that then join nothing go with it */
export function removeElectric(machine: Machine, id: string) {
  machine.comps = machine.comps.filter((c) => c.id !== id);
  machine.wires = machine.wires.filter(
    (w) => w.id !== id && w.a[0] !== id && w.b[0] !== id
  );
  tidyJoints(machine);
}
export function tidyJoints(machine: Machine) {
  for (let again = true; again; ) {
    const lone = machine.comps.find(
      (c) =>
        c.type === "joint" &&
        machine.wires.filter((w) => w.a[0] === c.id || w.b[0] === c.id).length <
          2
    );
    again = lone !== undefined;
    if (!lone) return;
    machine.comps = machine.comps.filter((c) => c !== lone);
    machine.wires = machine.wires.filter(
      (w) => w.a[0] !== lone.id && w.b[0] !== lone.id
    );
  }
}
/** what a motor can turn: what goes round an axle or rolls */
export const canTurn = (p?: Part) =>
  p?.type === "gear" ||
  p?.type === "pulley" ||
  p?.type === "rod" ||
  (p?.type === "cart" && !isGuide(p));
/** whether there is something under this name that a motor can turn */
export const turnsWith = (machine: Machine, id: string) =>
  isBarId(id)
    ? canCrank(
        machine,
        machine.bars.find((b) => b.id === id)
      )
    : canTurn(machine.parts.find((p) => p.id === id));
/** R₁, C₂: each kind of part is counted by itself. By id: the letter and the number */
export function namesOf(comps: readonly Comp[]): Map<string, [string, number]> {
  const count = new Map<string, number>();
  return new Map(
    comps.flatMap((c): [string, [string, number]][] => {
      const { letter } = COMPS[c.type];
      if (!letter) return [];
      const n = (count.get(letter) ?? 0) + 1;
      count.set(letter, n);
      return [[c.id, [letter, n]]];
    })
  );
}
/**
 * How much current each wire carries from its first end to its second. Ideal wires share it as they
 * like where they make rings; here as equal wires would, by the least heat.
 */
export function wireCurrents(
  wires: readonly Wire[],
  into: (pin: Pin) => number
): number[] {
  const at = new Map<string, number>();
  const pins: Pin[] = [];
  const no = (p: Pin) => {
    const key = p.join(".");
    if (!at.has(key)) at.set(key, pins.push(p) - 1);
    return at.get(key)!;
  };
  const ends = wires.map((w) => [no(w.a), no(w.b)] as const);
  const n = pins.length;
  const { find, join } = joiner(n);
  for (const [a, b] of ends) join(a, b);
  // the current that leaves the wires at each pin; Σ over the wires of (φᵢ − φⱼ) = −that
  const out = pins.map(into);
  const phi = new Float64Array(n);
  const near: number[][] = pins.map(() => []);
  for (const [a, b] of ends) {
    near[a].push(b);
    near[b].push(a);
  }
  // by conjugate gradients, which are exact after as many rounds as there are pins
  const r = Float64Array.from(out, (x, i) => (find(i) === i ? 0 : -x));
  const p = r.slice();
  let rr = r.reduce((s, x) => s + x * x, 0);
  const small = 1e-24 * rr;
  for (let k = 0; k < 2 * n && rr > small && rr > 1e-40; k++) {
    const Ap = p.map((x, i) =>
      find(i) === i
        ? 0
        : near[i].reduce((s, j) => s + x - (find(j) === j ? 0 : p[j]), 0)
    );
    const a = rr / p.reduce((s, x, i) => s + x * Ap[i], 0);
    for (let i = 0; i < n; i++) {
      phi[i] += a * p[i];
      r[i] -= a * Ap[i];
    }
    const next = r.reduce((s, x) => s + x * x, 0);
    for (let i = 0; i < n; i++) p[i] = r[i] + (next / rr) * p[i];
    rr = next;
  }
  return ends.map(([a, b]) => phi[a] - phi[b]);
}

// ---------------------------------------------------------------- reading what was saved
const finite = (x: unknown): x is number =>
  typeof x === "number" && Number.isFinite(x);

const record = (x: unknown): Record<string, unknown> =>
  typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {};

/** A machine from saved text. Whatever is not right in it is left out: a broken save opens empty. */
export function readMachine(text: string): Machine {
  const machine = emptyMachine();
  let raw: Record<string, unknown>;
  try {
    raw = record(JSON.parse(text));
  } catch {
    return machine;
  }
  const list = singleGears(
    Array.isArray(raw.parts) ? raw.parts.map(record) : []
  );
  for (const p of list) {
    if (typeof p.id !== "string" || typeof p.type !== "string") continue;
    if (!isShelfType(p.type) || !/^p\d+$/.test(p.id)) continue;
    if (machine.parts.some((o) => o.id === p.id)) continue;
    const props = defaultsOf(p.type);
    const specs = PARTS[p.type].props;
    for (const [key, value] of Object.entries(record(p.props)))
      if (key in props && finite(value))
        props[key] = Math.max(specs[key]?.min ?? -Infinity, value);
      else if (OPTIONAL[p.type]?.includes(key) && finite(value) && value > 0)
        props[key] = value;
    machine.parts.push({
      id: p.id,
      type: p.type,
      props,
      ...(typeof p.parent === "string" && { parent: p.parent }),
      ...((typeof p.other === "string" || p.other === null) && {
        other: p.other,
      }),
      ...((p.type === "rope" ||
        (p.type === "spring" && p.parent === undefined)) && {
        path: readPath(p.path),
      }),
      ...(p.type === "ground" && readLine(p.line)),
    });
    sound(machine.parts[machine.parts.length - 1]);
  }
  // what hangs from nothing cannot be put together
  for (let again = true; again; ) {
    const lost = machine.parts.find((p) => !holds(machine, p));
    again = lost !== undefined;
    if (lost) removePart(machine, lost.id);
  }
  readFrames(machine, raw);
  readCircuit(machine, raw);
  unhook(machine);
  for (const [key, value] of Object.entries(record(raw.start))) {
    const { q, w } = record(value);
    if (
      finite(q) &&
      finite(w) &&
      machine.parts.some((p) => key.startsWith(`${p.id}:`))
    )
      machine.start[key] = { q, w };
  }
  for (const [id, lasts] of Object.entries(record(raw.trails)))
    if (
      finite(lasts) &&
      [...machine.parts, ...machine.joints].some((p) => p.id === id)
    )
      machine.trails[id] = lasts < 0 ? FOREVER : lasts;
  if (finite(raw.g)) machine.g = raw.g;
  if (finite(raw.air)) machine.air = Math.max(0, raw.air);
  if (finite(raw.speed)) machine.speed = Math.min(4, Math.max(0.05, raw.speed));
  if (
    Array.isArray(raw.view) &&
    raw.view.length === 4 &&
    raw.view.every(finite) &&
    raw.view[1] > raw.view[0] &&
    raw.view[3] > raw.view[2]
  )
    machine.view = raw.view as Machine["view"];
  return machine;
}

/** more than this many are not read */
const MOST_COMPS = 400;
function readCircuit(machine: Machine, raw: Record<string, unknown>) {
  const { comps } = machine;
  const list = (x: unknown) => (Array.isArray(x) ? x.map(record) : []);
  for (const c of list(raw.comps).slice(0, MOST_COMPS)) {
    if (typeof c.id !== "string" || !/^c\d+$/.test(c.id)) continue;
    if (typeof c.type !== "string" || !isCompType(c.type)) continue;
    if (!finite(c.x) || !finite(c.y) || comps.some((o) => o.id === c.id))
      continue;
    const props = compDefaults(c.type);
    for (const [key, value] of Object.entries(record(c.props)))
      if (key in props && finite(value))
        props[key] = Math.max(COMPS[c.type].props[key].min ?? -Infinity, value);
    comps.push({
      id: c.id,
      type: c.type,
      props,
      x: c.x,
      y: c.y,
      turn: finite(c.turn) ? ((Math.round(c.turn) % 4) + 4) % 4 : 0,
      ...(c.closed === true && { closed: true }),
      ...(c.type === "motor" &&
        typeof c.drives === "string" &&
        turnsWith(machine, c.drives) && { drives: c.drives }),
    });
  }
  const readPin = (x: unknown): Pin | undefined => {
    const [id, k] = Array.isArray(x) ? (x as unknown[]) : [];
    const c = comps.find((o) => o.id === id);
    return c && typeof k === "number" && k in COMPS[c.type].pins
      ? [c.id, k]
      : undefined;
  };
  for (const w of list(raw.wires).slice(0, 4 * MOST_COMPS)) {
    const [a, b] = [readPin(w.a), readPin(w.b)];
    if (a && b) addWire(machine, a, b);
  }
}

/**
 * Gears came in pairs at first. A saved pair opens as the two gears that it was, in mesh: the driven one
 * keeps the name, so what hung on it still does, and its angle.
 */
function singleGears(list: Record<string, unknown>[]) {
  const ids = list.map((p) => p.id);
  let n = 1;
  return list.flatMap((p) => {
    if (p.type !== "gears") return [p];
    while (ids.includes(`p${n}`)) n++;
    const id = `p${n}`;
    ids.push(id);
    const { x, y, r1, r2, m1, m2, k, b }: Record<string, number> = {
      ...{ x: 0, y: 2, r1: 0.5, r2: 0.8, m1: 1, m2: 2, k: 6, b: 0 },
      ...record(p.props),
    };
    return [
      {
        ...p,
        type: "gear",
        props: { x: x + r1 + r2, y, r: r2, m: m2, k, b },
      },
      { id, type: "gear", props: { x, y, r: r1, m: m1 } },
    ];
  });
}

/** the line of a ground that has one of its own; more places than a hand draws are not read */
function readLine(raw: unknown): { line?: Point[] } {
  if (!Array.isArray(raw)) return {};
  const line = raw
    .slice(0, 2000)
    .flatMap((p): Point[] =>
      Array.isArray(p) && finite(p[0]) && finite(p[1]) ? [[p[0], p[1]]] : []
    );
  const [a] = line;
  return line.some((p) => p[0] !== a[0] || p[1] !== a[1]) ? { line } : {};
}

/** the stops of a rope, each with no more than belongs to it */
function readPath(raw: unknown): RopeStop[] {
  return (Array.isArray(raw) ? raw.map(record) : []).flatMap((st) => {
    if (typeof st.id !== "string") return [];
    return [
      {
        id: st.id,
        ...(finite(st.s) && { s: st.s < 0 ? -1 : 1 }),
        ...(finite(st.rim) && { rim: st.rim }),
        ...(finite(st.ox) && { ox: st.ox }),
        ...(finite(st.oy) && { oy: st.oy }),
        ...(finite(st.wrap) && { wrap: st.wrap }),
      },
    ];
  });
}

/** whether a part is on something it can be on. What it is on comes before it, so no chain ends in itself */
function holds({ parts }: Machine, p: Part) {
  const before = parts.slice(0, parts.indexOf(p));
  const find = (id?: string | null) => before.find((x) => x.id === id);
  if (p.path) {
    const { path } = p;
    const can = p.type === "spring" ? canHold : canTie;
    return (
      (p.type === "spring" ? path.length === 2 : path.length > 1) &&
      path.every((st, i) => {
        const on = find(st.id);
        return on && can(on) && !(i && sameStop(path[i - 1], st));
      })
    );
  }
  if (p.parent === undefined)
    return !["rod", "elastic", "spring", "idler"].includes(p.type);
  const on = find(partOf(p.parent));
  if (!on) return false;
  const piece = p.parent.slice(on.id.length + 1);
  switch (p.type) {
    case "rod":
    case "elastic":
      return on.type === "pulley"
        ? piece === "a" || piece === "b"
        : !piece && canCarry(on);
    case "idler":
      return !piece && (on.type === "anchor" || isBody(on));
    case "slider":
      return !piece && isBody(on);
    case "spring": {
      const other = find(p.other);
      return (
        !piece &&
        canSpring(on) &&
        (p.other == null || (p.other !== p.parent && canSpring(other)))
      );
    }
    default:
      return false;
  }
}
const canSpring = (p?: Part) => isRail(p);
export const sameStop = (a: RopeStop, b: RopeStop) =>
  a.id === b.id && a.rim === b.rim && a.ox === b.ox && a.oy === b.oy;
/** what a rod or a spring can hang from, besides a pulley's blocks */
export const canCarry = (p: Part) =>
  p.type === "anchor" || p.type === "gear" || isBody(p) || isBob(p);
/** what a spring can hold */
export const canHold = (p: Part) => canTie(p) || p.type === "gear";
/** what a rope can be tied to or run over */
export const canTie = (p: Part) =>
  p.type === "anchor" ||
  p.type === "idler" ||
  p.type === "ball" ||
  isBody(p) ||
  isBob(p);
