/**
 * Gears that touch mesh. Which ones do is read from where they stand and how big they are: nothing else
 * says so. All that mesh with each other are one train, and one train turns as one.
 */
import type { Part } from "./engine";

type Place = [number, number];

/** gears whose rims are this near to touching mesh, m */
export const MESH = 1e-3;

export interface Train {
  gears: Part[];
  /** which way each one turns, against the first of them */
  way: Map<string, 1 | -1>;
  /** each gear after the first, with the one that it is reached from */
  from: Map<string, Part>;
  /** three in a ring, or five: each would have to turn both ways, so none can turn */
  locked: boolean;
}

const gap = (a: Part, b: Part) =>
  Math.hypot(a.props.x - b.props.x, a.props.y - b.props.y) -
  a.props.r -
  b.props.r;

export function gearTrains(parts: readonly Part[]): Train[] {
  const all = parts.filter((p) => p.type === "gear");
  const seen = new Set<string>();
  return all.flatMap((first) => {
    if (seen.has(first.id)) return [];
    seen.add(first.id);
    const train: Train = {
      gears: [first],
      way: new Map([[first.id, 1]]),
      from: new Map(),
      locked: false,
    };
    // the list grows while it is walked
    for (const a of train.gears)
      for (const b of all) {
        if (a === b || Math.abs(gap(a, b)) > MESH) continue;
        const way = train.way.get(a.id) === 1 ? -1 : 1;
        const known = train.way.get(b.id);
        if (known !== undefined) train.locked ||= known !== way;
        else {
          seen.add(b.id);
          train.way.set(b.id, way);
          train.from.set(b.id, a);
          train.gears.push(b);
        }
      }
    return [train];
  });
}

/** where the train of each gear is, by the gear's id */
export const trainOf = (trains: readonly Train[], id: string) =>
  trains.find((t) => t.way.has(id));

/**
 * Where a gear of radius r goes that is put at `at`: against the rim of a gear that is within `reach`, or
 * into the corner between two, and never onto another. Nothing where there is no room for it.
 */
export function seatGear(
  others: readonly Part[],
  r: number,
  at: Place,
  reach: number
): Place | undefined {
  const far = (p: Place, o: Part) => Math.hypot(p[0] - o.props.x, p[1] - o.props.y); // prettier-ignore
  const free = (p: Place) =>
    others.every((o) => far(p, o) - r - o.props.r > -MESH / 2);
  const near = others.filter((o) => far(at, o) - r - o.props.r < reach);
  if (!near.length) return at;
  const off = (p: Place) => Math.hypot(p[0] - at[0], p[1] - at[1]);
  const best = (list: Place[]) =>
    list
      .filter(free)
      .sort((a, b) => off(a) - off(b))
      .shift();
  const corners = near.flatMap((a, i) =>
    near.slice(i + 1).flatMap((b): Place[] => {
      // where the circles of the places that touch each of the two cross
      const [ra, rb] = [a.props.r + r, b.props.r + r];
      const [dx, dy] = [b.props.x - a.props.x, b.props.y - a.props.y];
      const d = Math.hypot(dx, dy);
      const s = (ra * ra - rb * rb + d * d) / (2 * d);
      const h2 = ra * ra - s * s;
      if (!(d > 0) || h2 < 0) return [];
      const h = Math.sqrt(h2);
      const [ux, uy] = [dx / d, dy / d];
      return [1, -1].map((k) => [
        a.props.x + s * ux - k * h * uy,
        a.props.y + s * uy + k * h * ux,
      ]);
    })
  );
  const corner = best(corners);
  if (corner && off(corner) < reach) return corner;
  const rims = near.map((o): Place => {
    const d = far(at, o);
    const k = (o.props.r + r) / (d || 1);
    // right on its middle, any way out will do
    return d
      ? [
          o.props.x + k * (at[0] - o.props.x),
          o.props.y + k * (at[1] - o.props.y),
        ]
      : [o.props.x + o.props.r + r, o.props.y];
  });
  return best(rims) ?? corner;
}

/**
 * Gears that were in mesh and have been given another radius: the one that changed stays, and those
 * beyond it move out or in along the lines from one to the next, each with all that is beyond it.
 */
export function regear(before: readonly Train[], id: string) {
  const train = trainOf(before, id);
  if (!train) return;
  const start = train.gears.find((g) => g.id === id)!;
  // from the one that changed, over the links that there were
  const links = new Map<Part, Part[]>(train.gears.map((g) => [g, []]));
  for (const g of train.gears) {
    const up = train.from.get(g.id);
    if (!up) continue;
    links.get(up)!.push(g);
    links.get(g)!.push(up);
  }
  const old = new Map(train.gears.map((g): [Part, Place] => [g, [g.props.x, g.props.y]])); // prettier-ignore
  const done = new Set([start]);
  for (const a of done)
    for (const b of links.get(a)!) {
      if (done.has(b)) continue;
      done.add(b);
      const [dx, dy] = [0, 1].map((i) => old.get(b)![i] - old.get(a)![i]);
      const k = (a.props.r + b.props.r) / (Math.hypot(dx, dy) || 1);
      b.props.x = a.props.x + k * dx;
      b.props.y = a.props.y + k * dy;
    }
}

/** teeth all along the rim, 2.5 cm of radius for each: radii in those steps mesh without a flaw */
export const teethOf = (r: number) => Math.max(6, Math.round(r / 0.025));

/**
 * The direction of a tooth of each gear, so that every tooth stands in a gap of its neighbour: the first
 * one's teeth go with it, and each next gear's follow from where they meet.
 */
export function toothAngles(train: Train, first: number): Map<string, number> {
  const at = new Map([[train.gears[0].id, first]]);
  for (const b of train.gears.slice(1)) {
    const a = train.from.get(b.id)!;
    const to = Math.atan2(b.props.y - a.props.y, b.props.x - a.props.x);
    const [sa, sb] = [a, b].map((g) => (2 * Math.PI) / teethOf(g.props.r));
    const past = (to - at.get(a.id)!) / sa;
    at.set(b.id, to + Math.PI - sb * (0.5 - (past - Math.floor(past))));
  }
  return at;
}
