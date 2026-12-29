/**
 * Building the pieces of a curve. Desmos adds sampled points one at a time,
 * and drops those that lie on the line so far. For each point it worked out
 * screen positions up to five times over and made several small arrays. These
 * do the same arithmetic in the same order, so the curve is the same to the
 * last digit, but remember the positions already known.
 */

type Point = number[];
type Place = (p: Point) => Point;

interface Placed {
  point: Point;
  at: Point;
}

/** Desmos's collector of points, with what is remembered between points. */
export interface Accumulator {
  map: Place;
  xtolerance: number;
  ytolerance: number;
  dimensions?: number;
  segment: number[];
  pivotPoint?: Point;
  pendingPoint?: Point;
  flushPending: () => void;
  dsmPivot?: Placed;
  dsmPending?: Placed;
  /** The last point kept, and its place on the screen. */
  dsmLast?: Placed;
}

/** `map`, remembering its last answer. Points are never changed once made. */
export function rememberLast(map: Place | undefined): Place | undefined {
  if (!map) return map;
  let last: Point | undefined;
  let answer: Point;
  return (p) => {
    if (p !== last) {
      answer = map(p);
      last = p;
    }
    return answer;
  };
}

function placed(known: Placed | undefined, point: Point, map: Place): Placed {
  return known?.point === point ? known : { point, at: map(point) };
}

/** Closer to a limit than this, the answer is left to Desmos's arithmetic. */
const NEAR = 1e-9;

/** Far off the screen, rounding is larger than NEAR. */
const within = (p: Point) => Math.abs(p[0]) < 1e5 && Math.abs(p[1]) < 1e5;

/**
 * Is `s` within tolerance of the line on from `o` through `i`? The square
 * roots in Desmos's version take most of its time, and cancel. Without them
 * the answer can differ only next to a limit, and there they are taken.
 */
function onLine(o: Point, i: Point, s: Point, acc: Accumulator) {
  const dx = i[0] - o[0];
  const dy = i[1] - o[1];
  const sx = s[0] - o[0];
  const sy = s[1] - o[1];
  const square = dx * dx + dy * dy;
  if (square > 1e-100 && within(o) && within(i) && within(s)) {
    const t = (sx * dx + sy * dy) / square;
    if (t < 1 - NEAR) return false;
    if (t > 1 + NEAR && t < 1e6) {
      const { xtolerance, ytolerance } = acc;
      const ex = Math.abs(sx - t * dx);
      const ey = Math.abs(sy - t * dy);
      if (ex > xtolerance + NEAR || ey > ytolerance + NEAR) return false;
      if (ex < xtolerance - NEAR && ey < ytolerance - NEAR) return true;
    }
  }
  const u = Math.hypot(dx, dy);
  if (u === 0) return false;
  const a = (sx / u) * (dx / u) + (sy / u) * (dy / u);
  if (a < 1) return false;
  return (
    Math.abs(s[0] - (o[0] + a * dx)) <= acc.xtolerance &&
    Math.abs(s[1] - (o[1] + a * dy)) <= acc.ytolerance
  );
}

/** Is (ax, ay) shorter than (bx, by)? */
function shorter(ax: number, ay: number, bx: number, by: number) {
  const a = ax * ax + ay * ay;
  const b = bx * bx + by * by;
  if (a > 1e-200 && b > 1e-200 && a < 1e200 && b < 1e200) {
    if (a < b * (1 - NEAR)) return true;
    if (a > b * (1 + NEAR)) return false;
  }
  return Math.hypot(ax, ay) < Math.hypot(bx, by);
}

/** Desmos's `addPoint`, for points of a plane. */
export function addPoint(acc: Accumulator, t: Point) {
  const { segment, map } = acc;
  acc.dimensions = 2;
  if (segment.length === 0 || (acc.xtolerance < 0 && acc.ytolerance < 0)) {
    segment.push(t[0], t[1]);
    return;
  }
  const x = segment[segment.length - 2];
  const y = segment[segment.length - 1];
  if (t[0] === x && t[1] === y) return;
  const { pivotPoint, pendingPoint } = acc;
  if (!pivotPoint || !pendingPoint) {
    acc.pivotPoint = t;
    acc.pendingPoint = t;
    return;
  }
  const here = { point: t, at: map(t) };
  let last = acc.dsmLast;
  if (last?.point[0] !== x || last.point[1] !== y) {
    const point = [x, y];
    last = { point, at: map(point) };
    acc.dsmLast = last;
  }
  const pivot = placed(acc.dsmPivot, pivotPoint, map);
  acc.dsmPivot = pivot;
  if (
    !onLine(last.at, pivot.at, here.at, acc) ||
    shorter(x - t[0], y - t[1], x - pendingPoint[0], y - pendingPoint[1])
  ) {
    if (acc.dsmPending?.point === pendingPoint) acc.dsmLast = acc.dsmPending;
    acc.flushPending();
    acc.pivotPoint = t;
    acc.dsmPivot = here;
  }
  acc.pendingPoint = t;
  acc.dsmPending = here;
}

/** What Desmos keeps while it looks for zeros, highs and lows. */
interface Watching {
  map: Place;
  zeroBuffer: Point[];
  extremumBuffer: Point[];
}

/**
 * Take in a point that neither crosses zero nor turns, which nearly all do
 * not. Answers false for any other, having changed nothing.
 */
export function calmPoint(acc: Watching, t: Point) {
  const { zeroBuffer: z, extremumBuffer: e } = acc;
  if (z.length !== 1 || e.length !== 2) return false;
  const [, y] = t;
  if (y === 0 || y > 0 !== z[0][1] > 0) return false;
  const [before, latest] = e;
  const [, last] = latest;
  if (y === last || y > last !== last > before[1]) return false;
  const at = acc.map(t);
  if (!(isFinite(at[0]) && isFinite(at[1]))) return false;
  z[0] = t;
  e[0] = latest;
  e[1] = t;
  return true;
}
