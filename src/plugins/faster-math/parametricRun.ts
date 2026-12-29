import { type Accumulator, onLine, shorter } from "./curvePoints";

/**
 * Drawing a point that moves with t, and r of θ. Desmos halves each piece
 * until its middle lies on the line between its ends, and for every half it
 * worked out where all three points lie on the screen, again and again. Here
 * each point is placed once and its place goes with it. The arithmetic and its
 * order are Desmos's, so the curve is the same to the last digit.
 */

type Point = number[];

interface Options {
  min: number;
  max: number;
  nInitialSamples: number;
  screen?: { width: number; height: number; depth?: number };
}

interface Curve extends Accumulator {
  segments: number[][];
}

const DEEPEST = 10;

const halfWay = (a: number, b: number) =>
  a > 0 === b > 0 ? a + 0.5 * (b - a) : 0.5 * (a + b);

/** Two numbers no more. A place that is not on the screen's plane is NaN. */
const isPlaced = (p: Point) => p[0] - p[0] === 0 && p[1] - p[1] === 0;

class ParametricRun {
  // The first point after the piece so far, the last, and its end.
  private pivotAt: Point = [];
  private pending: Point | undefined;
  private pendingAt: Point = [];
  private endAt: Point = [];
  private readonly map: (p: Point) => Point;
  private readonly xt: number;
  private readonly yt: number;

  constructor(
    private readonly f: (t: number) => Point,
    private readonly o: Options,
    private readonly s: Curve
  ) {
    this.map = s.map;
    this.xt = s.xtolerance;
    this.yt = s.ytolerance;
  }

  all(first: Point) {
    const { f, o, map } = this;
    let t = o.min;
    let p = first;
    let at = map(p);
    if (p[0] - p[0] === 0 && p[1] - p[1] === 0) this.add(p, at);
    const n = o.nInitialSamples;
    for (let k = 1; k < n; k++) {
      const part = k / (n - 1);
      const t1 = (1 - part) * o.min + part * o.max;
      const p1 = f(t1);
      const at1 = map(p1);
      this.piece(t, p, at, t1, p1, at1, DEEPEST);
      t = t1;
      p = p1;
      at = at1;
    }
    this.flush();
  }

  private add(p: Point, at: Point) {
    const { segment } = this.s;
    const { length } = segment;
    if (length === 0) {
      segment.push(p[0], p[1]);
      this.endAt = at;
      return;
    }
    const x = segment[length - 2];
    const y = segment[length - 1];
    if (p[0] === x && p[1] === y) return;
    const { pending, pivotAt, endAt } = this;
    if (!pending) {
      this.pivotAt = at;
    } else if (
      !onLine(
        endAt[0],
        endAt[1],
        pivotAt[0],
        pivotAt[1],
        at[0],
        at[1],
        this.xt,
        this.yt
      ) ||
      shorter(x - p[0], y - p[1], x - pending[0], y - pending[1])
    ) {
      segment.push(pending[0], pending[1]);
      this.endAt = this.pendingAt;
      this.pivotAt = at;
    }
    this.pending = p;
    this.pendingAt = at;
  }

  private flush() {
    if (!this.pending) return;
    this.s.segment.push(this.pending[0], this.pending[1]);
    this.pending = undefined;
  }

  private cut() {
    this.flush();
    const { s } = this;
    if (s.segment.length > 2) s.segments.push(s.segment);
    s.segment = [];
  }

  /** From t0 to t1. The points there are p0 and p1, on the screen a0 and a1. */
  private piece(
    t0: number,
    p0: Point,
    a0: Point,
    t1: number,
    p1: Point,
    a1: Point,
    left: number
  ) {
    if (t1 === t0) return;
    let t = halfWay(t0, t1);
    let p = this.f(t);
    let a = this.map(p);
    const known0 = isPlaced(a0);
    const known1 = isPlaced(a1);
    if (left === 0 || t === t0 || t === t1) {
      this.cut();
      if (known1) this.add(p1, a1);
      return;
    }
    if (!known0 && !known1) return;
    if (known0 !== known1) {
      const [from, fromP, fromA, to, toP, toA] = [t0, p0, a0, t1, p1, a1];
      let known = known0;
      while (t0 !== t && t !== t1) {
        if (isPlaced(a) === known) {
          t0 = t;
          p0 = p;
          a0 = a;
          known = isPlaced(a);
        } else {
          t1 = t;
          p1 = p;
          a1 = a;
        }
        t = t0 + (t1 - t0) / 2;
        p = this.f(t);
        a = this.map(p);
      }
      if (known0) {
        this.piece(from, fromP, fromA, t0, p0, a0, left - 1);
        this.cut();
      } else {
        this.cut();
        this.add(p1, a1);
        this.piece(t1, p1, a1, to, toP, toA, left - 1);
      }
      return;
    }
    if (isPlaced(a) && (this.isStraight(a0, a, a1) || this.isOff(a0, a, a1))) {
      this.add(p1, a1);
      return;
    }
    this.piece(t0, p0, a0, t, p, a, left - 1);
    this.piece(t, p, a, t1, p1, a1, left - 1);
  }

  private isStraight([x0, y0]: Point, [x, y]: Point, [x1, y1]: Point) {
    if (x0 === x1 && y0 === y1) return true;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const u = Math.hypot(dx, dy, 0);
    const part =
      u === 0 ? 0 : ((x - x0) / u) * (dx / u) + ((y - y0) / u) * (dy / u);
    return (
      part > 0.2 &&
      part < 0.8 &&
      Math.abs(x - (x0 + part * dx)) <= this.xt &&
      Math.abs(y - (y0 + part * dy)) <= this.yt
    );
  }

  /** All on one side of the screen, and not on the way back. */
  private isOff([x0, y0]: Point, [x, y]: Point, [x1, y1]: Point) {
    const { screen } = this.o;
    if (!screen) return false;
    const { width, height } = screen;
    return (
      (x0 < 0 && x1 < 0 && (x0 >= x || x1 >= x)) ||
      (x0 > width && x1 > width && (x0 <= x || x1 <= x)) ||
      (y0 < 0 && y1 < 0 && (y0 >= y || y1 >= y)) ||
      (y0 > height && y1 > height && (y0 <= y || y1 <= y))
    );
  }
}

/** Fills `s` with the curve. False if it is not one of a plane. */
export function parametricRun(
  f: (t: number) => Point,
  o: Options,
  s: Curve
): boolean {
  if (!(s.xtolerance > 0 && s.ytolerance > 0)) return false;
  const first = f(o.min);
  if (!Array.isArray(first) || first.length !== 2) return false;
  s.dimensions = 2;
  new ParametricRun(f, o, s).all(first);
  return true;
}
