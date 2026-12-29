/** What the brush needs of the solver. */
export interface Painted {
  h: number;
  r: number;
  width: number;
  height: number;
  seedDx: number;
  seedDy: number;
  fNumX: number;
  fNumY: number;
  restDensity: number;
  numParticles: number;
  pos: Float32Array;
  kinds: Uint8Array;
  kind: number;
  solids: {
    active: boolean;
    at: (x: number, y: number, off: number[]) => number;
  };
  addParticle: (x: number, y: number) => boolean;
  sendKinds: (from?: number, to?: number) => void;
}

/** How wide it is, metres. */
export const BRUSH = 0.045;
/** The part of the tank that can be filled: past this nothing could move. */
const MOST = 0.93;
/** How near to another particle a new one is put, in its own breadths. */
const NEAR = 0.9;

/**
 * Places a liquid along a line through points. What air is under the brush is filled with
 * it, and what liquid is there becomes it: put in between, it would have no
 * room. False where the tank is full.
 */
export function brush(
  f: Painted,
  kind: number,
  line: readonly (readonly [number, number])[]
): boolean {
  const { h, r, seedDx, seedDy, pos, kinds, solids } = f;
  const xs = line.map(([x]) => x);
  const ys = line.map(([, y]) => y);
  /** How far a place is from the line, squared. */
  const off = (x: number, y: number) => {
    let least = (x - xs[0]) ** 2 + (y - ys[0]) ** 2;
    for (let k = 1; k < xs.length; k++) {
      const [ax, ay] = [xs[k - 1], ys[k - 1]];
      const [dx, dy] = [xs[k] - ax, ys[k] - ay];
      const along = (x - ax) * dx + (y - ay) * dy;
      const t = Math.min(1, Math.max(0, along / (dx * dx + dy * dy || 1)));
      least = Math.min(least, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
    }
    return least;
  };
  const apart = 2 * r * NEAR;
  const wide = BRUSH + apart;
  const reach = wide ** 2;
  const [west, east] = [Math.min(...xs) - wide, Math.max(...xs) + wide];
  const [south, north] = [Math.min(...ys) - wide, Math.max(...ys) + wide];
  // What is about, in squares a particle's breadth across.
  const here = new Map<number, number[]>();
  const square = (x: number, y: number) =>
    Math.floor(x / apart) * 65536 + Math.floor(y / apart);
  let first = Infinity;
  let last = 0;
  for (let i = 0; i < f.numParticles; i++) {
    const [x, y] = [pos[2 * i], pos[2 * i + 1]];
    if (x < west || x > east || y < south || y > north) continue;
    const d = off(x, y);
    if (d > reach) continue;
    const key = square(x, y);
    const list = here.get(key);
    if (list) list.push(x, y);
    else here.set(key, [x, y]);
    if (d > BRUSH * BRUSH || kinds[i] === kind) continue;
    kinds[i] = kind;
    first = Math.min(first, i);
    last = i + 1;
  }
  f.sendKinds(first, last);

  const taken = (x: number, y: number) => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const list = here.get(square(x + i * apart, y + j * apart)) ?? [];
        for (let k = 0; k < list.length; k += 2)
          if ((list[k] - x) ** 2 + (list[k + 1] - y) ** 2 < apart * apart)
            return true;
      }
    return false;
  };
  const most = MOST * (f.fNumX - 2) * (f.fNumY - 2) * f.restDensity;
  const way = [0, 0];
  const low = Math.max(h + r, Math.min(...ys) - BRUSH);
  const high = Math.min(f.height - h - r, Math.max(...ys) + BRUSH);
  const left = Math.max(h + r, Math.min(...xs) - BRUSH);
  const right = Math.min(f.width - h - r, Math.max(...xs) + BRUSH);
  f.kind = kind;
  let room = true;
  for (let row = Math.ceil(low / seedDy); row * seedDy <= high; row++) {
    const y = row * seedDy;
    const shift = (row % 2) * r;
    for (
      let column = Math.ceil((left - shift) / seedDx);
      column * seedDx + shift <= right;
      column++
    ) {
      const x = column * seedDx + shift;
      if (off(x, y) > BRUSH * BRUSH || taken(x, y)) continue;
      if (solids.active && solids.at(x, y, way) < r) continue;
      room = f.numParticles < most && f.addParticle(x, y);
      if (!room) break;
    }
    if (!room) break;
  }
  f.kind = 0;
  return room;
}
