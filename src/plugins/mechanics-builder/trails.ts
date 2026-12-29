/**
 * Where things have been. Each part has a time of its own after which its trail is gone, in the sheet's
 * seconds; one that never goes is kept for as long as it runs.
 */
import { centreOf } from "./drawing";
import { trailOf, FOREVER, type Point } from "./model";
import type { Simulation } from "./Simulation";
import type { Part } from "../../mechanics";

/** x, y and the time, one after the other */
export interface Trail {
  part: string;
  at: number[];
  /** how long it is seen, s; below 0: for ever */
  lasts: number;
}

/** more places than this are not kept: the older half is thinned out, and stays as long */
const MOST = 3 * 24000;

/** what draws the trails of a part: its middle, or what goes round where that stands still */
export function tracers(sim: Simulation, p: Part): [string, Point][] {
  if (p.type === "pulley")
    return ["a", "b"].flatMap((s): [string, Point][] => {
      const at = sim.posOf(`${p.id}:${s}`);
      return at ? [[`${p.id}:${s}`, at]] : [];
    });
  if (p.type === "gear") {
    // the hole on its first spoke
    const { angle } = sim.gearOf(p.id);
    const { x, y, r } = p.props;
    return [
      [p.id, [x + 0.6 * r * Math.cos(angle), y + 0.6 * r * Math.sin(angle)]],
    ];
  }
  const at = centreOf(sim, p);
  return at ? [[p.id, at]] : [];
}

export class Trails {
  readonly all = new Map<string, Trail>();

  clear() {
    this.all.clear();
  }
  /** notes where everything is now; `fine`: what cannot be seen on the page, m */
  note(sim: Simulation, fine: number) {
    const { machine, t } = sim;
    const seen = new Set<string>();
    for (const p of machine.parts) {
      const lasts = trailOf(machine, p);
      if (!lasts) continue;
      for (const [key, [x, y]] of tracers(sim, p)) {
        seen.add(key);
        let trail = this.all.get(key);
        if (!trail)
          this.all.set(key, (trail = { part: p.id, at: [], lasts: 0 }));
        trail.lasts = lasts;
        put(trail.at, x, y, t, fine);
        if (lasts > 0) forget(trail.at, t - lasts);
      }
    }
    for (const { id } of machine.joints) {
      const lasts = machine.trails[id] ?? 0;
      if (!lasts) continue;
      seen.add(id);
      const trail = this.all.get(id) ?? { part: id, at: [], lasts };
      this.all.set(id, trail);
      trail.lasts = lasts;
      put(trail.at, ...sim.frames.posOf(id)!, t, fine);
      if (lasts > 0) forget(trail.at, t - lasts);
    }
    for (const key of this.all.keys()) if (!seen.has(key)) this.all.delete(key);
  }
}

function put(at: number[], x: number, y: number, t: number, fine: number) {
  const n = at.length;
  if (n >= 6) {
    // a place in the middle of a straight stretch tells nothing. By time it does, for a trail that
    // fades: not more than a tenth of a second is left out
    const [ax, ay, at0, bx, by] = at.slice(n - 6);
    const dx = x - ax;
    const dy = y - ay;
    const l = Math.hypot(dx, dy);
    const off = l
      ? Math.abs((bx - ax) * dy - (by - ay) * dx) / l
      : Math.hypot(bx - ax, by - ay);
    const between = (bx - ax) * dx + (by - ay) * dy;
    if (off < fine && between >= 0 && between <= l * l && t - at0 < 0.1) {
      at[n - 3] = x;
      at[n - 2] = y;
      at[n - 1] = t;
      return;
    }
    // what stands still leaves one place
    if (Math.hypot(x - bx, y - by) < 1e-3 * fine) {
      at[n - 1] = t;
      return;
    }
  }
  at.push(x, y, t);
  if (at.length <= MOST) return;
  const half = 3 * Math.floor(at.length / 6);
  const old = at.slice(0, half).filter((_, i) => Math.floor(i / 3) % 2 === 0);
  at.splice(0, half, ...old);
}
function forget(at: number[], before: number) {
  let k = 0;
  while (k + 5 < at.length && at[k + 5] < before) k += 3;
  if (k > 60) at.splice(0, k);
}

/** how much of it is still to be seen at a place of this age, 0…1 */
export const strength = (age: number, lasts: number) =>
  lasts === FOREVER ? 1 : Math.max(0, 1 - age / lasts);
