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

/** Is `s` within tolerance of the line on from `o` through `i`? */
function onLine(o: Point, i: Point, s: Point, acc: Accumulator) {
  const dx = i[0] - o[0];
  const dy = i[1] - o[1];
  const u = Math.hypot(dx, dy);
  if (u === 0) return false;
  const a = ((s[0] - o[0]) / u) * (dx / u) + ((s[1] - o[1]) / u) * (dy / u);
  if (a < 1) return false;
  return (
    Math.abs(s[0] - (o[0] + a * dx)) <= acc.xtolerance &&
    Math.abs(s[1] - (o[1] + a * dy)) <= acc.ytolerance
  );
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
    Math.hypot(x - t[0], y - t[1]) <
      Math.hypot(x - pendingPoint[0], y - pendingPoint[1])
  ) {
    if (acc.dsmPending?.point === pendingPoint) acc.dsmLast = acc.dsmPending;
    acc.flushPending();
    acc.pivotPoint = t;
    acc.dsmPivot = here;
  }
  acc.pendingPoint = t;
  acc.dsmPending = here;
}
