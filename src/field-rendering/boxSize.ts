/** How big the box is on screen, for the counts that follow it. */
import { mathToClip, projectToScreen, type Camera3D } from "./camera3d";
import type { Box3D } from "./Overlay3D";

/** The box's size on screen, in CSS pixels: the diagonal of its outline. */
function boxScreenSize(camera: Camera3D, box: Box3D) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    const p = projectToScreen(
      camera,
      i & 1 ? box.max[0] : box.min[0],
      i & 2 ? box.max[1] : box.min[1],
      i & 4 ? box.max[2] : box.min[2]
    );
    if (p === undefined) continue;
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  return Number.isFinite(x0) ? Math.hypot(x1 - x0, y1 - y0) : 0;
}

/**
 * How big the box is on screen, in a way turning the view does not change:
 * the length its diagonal would have seen square-on. Auto's particle count
 * follows it.
 *
 * It used to follow the diagonal of the box's outline, which turning the
 * view changes by up to one and a half times with nothing having got bigger
 * (14,000 to 31,000 particles, rotate-restart.cjs); a count crossing a power
 * of two reallocates the particles, and every particle starts again, so the
 * flow restarted now and then while being dragged round. Each half-edge
 * from the centre, projected: the sum of their squared lengths on screen is
 * twice the square of the box's displayed half-side, whichever way it faces.
 */
export function boxDiagonalPx(camera: Camera3D, box: Box3D) {
  const clip = mathToClip(camera);
  const c = [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2);
  const centre = projectToScreen(camera, c[0], c[1], c[2], clip);
  if (centre === undefined) return boxScreenSize(camera, box);
  let sum = 0;
  for (let i = 0; i < 3; i++) {
    const p = [...c];
    p[i] = box.max[i];
    const edge = projectToScreen(camera, p[0], p[1], p[2], clip);
    if (edge === undefined) return boxScreenSize(camera, box);
    sum += (edge.x - centre.x) ** 2 + (edge.y - centre.y) ** 2;
  }
  // sum = 2h² for a displayed half-side h; the diagonal is 2h√3.
  return Math.sqrt(6 * sum);
}

/**
 * The same measure, held until it has changed by more than 15%, so that a
 * count that follows it does not change, and with it everything worked out for
 * that many marks, on each frame of a zoom or of a turn in perspective.
 */
export class SteadyBoxSize {
  private held?: number;

  of(camera: Camera3D, box: Box3D) {
    const measured = boxDiagonalPx(camera, box);
    const { held } = this;
    if (held === undefined || measured > held * 1.15 || measured < held / 1.15)
      this.held = measured;
    return this.held!;
  }
}

/**
 * The arrows', lines' and cloud's counts were set by the outline's diagonal,
 * which at the angle Desmos opens with is this many of the box's.
 */
export const OUTLINE = 1.2;
