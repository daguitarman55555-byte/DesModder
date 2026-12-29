/**
 * What the builder keeps: the parts, where each coordinate starts, and what acts on the whole sheet.
 * Plain data, so that it can be saved, undone and compared. Everything that moves is in Simulation.ts.
 */
import { PARTS, type Part, type RopeStop } from "../../mechanics";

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

export interface Machine {
  parts: Part[];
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

function freshId(parts: readonly Part[]) {
  let n = 1;
  while (parts.some((p) => p.id === `p${n}`)) n++;
  return `p${n}`;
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
    id: freshId(machine.parts),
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
  machine.start = Object.fromEntries(
    Object.entries(machine.start).filter(
      ([key]) => !gone.has(key.split(":")[0])
    )
  );
  return gone;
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
    if (finite(lasts) && machine.parts.some((p) => p.id === id))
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
