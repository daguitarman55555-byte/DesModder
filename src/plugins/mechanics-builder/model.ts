/**
 * What the builder keeps: the parts, where each coordinate starts, and what acts on the whole sheet.
 * Plain data, so that it can be saved, undone and compared. Everything that moves is in Simulation.ts.
 */
import { PARTS, type Part } from "../../mechanics";

/** the parts that can be placed and drawn so far; the engine knows more (docs/MECHANICS_BUILDER_SPEC.md) */
export const SHELF = [
  "anchor",
  "rod",
  "elastic",
  "cart",
  "slider",
  "spring",
  "ball",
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
}

export type Point = [number, number];

export const emptyMachine = (): Machine => ({
  parts: [],
  start: {},
  g: 9.81,
  air: 0,
  speed: 1,
});

export const isBody = (p?: Part) => p?.type === "cart" || p?.type === "slider";
export const isBob = (p?: Part) => p?.type === "rod" || p?.type === "elastic";

/** what the engine reads besides the values that it lists: a place, and which wall a spring is on */
const PLACES: Partial<Record<ShelfType, Record<string, number>>> = {
  anchor: { x: 0, y: 0 },
  spring: { side: 0 },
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
        ((p.parent !== undefined && gone.has(p.parent)) ||
          (typeof p.other === "string" && gone.has(p.other)))
      ) {
        gone.add(p.id);
        grew = true;
      }
  }
  machine.parts = machine.parts.filter((p) => !gone.has(p.id));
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
  const list = Array.isArray(raw.parts) ? raw.parts.map(record) : [];
  for (const p of list) {
    if (typeof p.id !== "string" || typeof p.type !== "string") continue;
    if (!isShelfType(p.type) || !/^p\d+$/.test(p.id)) continue;
    if (machine.parts.some((o) => o.id === p.id)) continue;
    const props = defaultsOf(p.type);
    const specs = PARTS[p.type].props;
    for (const [key, value] of Object.entries(record(p.props)))
      if (key in props && finite(value))
        props[key] = Math.max(specs[key]?.min ?? -Infinity, value);
    machine.parts.push({
      id: p.id,
      type: p.type,
      props,
      ...(typeof p.parent === "string" && { parent: p.parent }),
      ...((typeof p.other === "string" || p.other === null) && {
        other: p.other,
      }),
    });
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

/** whether a part is on something it can be on */
function holds({ parts }: Machine, p: Part) {
  const on = parts.find((x) => x.id === p.parent);
  if (p.type === "rod" || p.type === "elastic")
    // a chain that ends in itself hangs from nothing
    return on !== undefined && on !== p && canCarry(on) && !loops(parts, p);
  if (p.type === "slider") return on?.type === "cart";
  if (p.type === "spring")
    return (
      on?.type === "cart" &&
      (p.other == null ||
        (p.other !== p.parent &&
          parts.find((x) => x.id === p.other)?.type === "cart"))
    );
  return p.parent === undefined;
}
const loops = (parts: readonly Part[], p: Part) => {
  const seen = new Set<string>();
  for (let at: Part | undefined = p; at; ) {
    if (seen.has(at.id)) return true;
    seen.add(at.id);
    const parent: string | undefined = at.parent;
    at = parts.find((x) => x.id === parent);
  }
  return false;
};
/** what a rod or a spring can hang from */
export const canCarry = (p: Part) =>
  p.type === "anchor" || isBody(p) || isBob(p);
