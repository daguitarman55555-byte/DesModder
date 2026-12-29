import { type Accumulator, onLine, shorter } from "./curvePoints";

/**
 * Drawing y = f(x). Desmos looks at f in four places for every pixel, and
 * half way between each two of them, where a jump would show. Nearly all of
 * these say the same: no jump, no zero, no turn, still on the line. For each,
 * Desmos made about fifteen small arrays and asked f one number at a time.
 *
 * Here f is worked out for all the places in one go, and a run of such calm
 * places is taken in with the same arithmetic on plain numbers. Any place that
 * is not calm goes to Desmos's own code, so the curve is the same to the last
 * digit.
 */

type Fn = (x: number) => number;

/** f, with two values that are already known, for Desmos to ask again. */
export interface Known extends Fn {
  own: Fn;
  /** Two places and the values there. */
  at: Float64Array;
}

export function knownValues(f: Fn): Known {
  const at = new Float64Array(4).fill(NaN);
  const known = (x: number) =>
    x === at[0] ? at[1] : x === at[2] ? at[3] : f(x);
  return Object.assign(known, { own: f, at });
}
/** What `compileOnce` puts beside f: f of `n` numbers, in one loop. */
export type Many = (xs: Float64Array, n: number, out: Float64Array) => void;

interface Scale {
  type: string;
  s: number;
  t: number;
}

interface Options {
  min: number;
  max: number;
  tolerance: number;
  nInitialSamples: number;
  mathToPixels: { xScale: Scale; yScale: Scale };
  screen: { height: number };
}

interface Curve extends Accumulator {
  zeroBuffer: number[][];
  extremumBuffer: number[][];
}

/** Room that is used again for the next curve. */
let room = new Float64Array(0);
let inUse = false;

const halfWay = (a: number, b: number) =>
  a > 0 === b > 0 ? a + 0.5 * (b - a) : 0.5 * (a + b);

export class CurveRun {
  /** Where the last place taken in lies: x, and y on the screen. */
  x = 0;
  y = 0;
  private readonly f: Fn;
  private readonly count: number;
  private readonly xs: Float64Array;
  private readonly ys: Float64Array;
  private readonly between: Float64Array;
  /** Next place worth trying, and how many runs in a row came to nothing. */
  private next = 1;
  private short = 0;

  constructor(
    private readonly known: Known,
    private readonly o: Options,
    private readonly curve: Curve
  ) {
    const f = (this.f = known.own);
    const n = (this.count = o.nInitialSamples);
    // f may itself ask for another curve, which then needs its own.
    if (!inUse && room.length < 4 * n) room = new Float64Array(4 * n);
    const all = inUse ? new Float64Array(4 * n) : room;
    inUse = true;
    this.xs = all.subarray(0, n);
    this.ys = all.subarray(n, 2 * n);
    this.between = all.subarray(2 * n, 3 * n);
    const halves = all.subarray(3 * n, 4 * n);
    const { xs } = this;
    const { min, max } = o;
    for (let l = 0; l < n; l++) {
      const part = l / (n - 1);
      xs[l] = (1 - part) * min + part * max;
    }
    const dsmMany =
      (f as Fn & { dsmMany?: Many }).dsmMany ??
      ((x: Float64Array, m: number, out: Float64Array) => {
        for (let l = 0; l < m; l++) out[l] = f(x[l]);
      });
    const { ys, between } = this;
    dsmMany(xs, n, ys);
    // Half way matters only between two places where f is defined.
    let m = 0;
    for (let l = 1; l < n; l++)
      if (ys[l] - ys[l] === 0 && ys[l - 1] - ys[l - 1] === 0)
        halves[m++] = halfWay(xs[l - 1], xs[l]);
    dsmMany(halves, m, between);
    for (let l = n - 1; l > 0; l--)
      if (ys[l] - ys[l] === 0 && ys[l - 1] - ys[l - 1] === 0)
        between[l] = between[--m];
      else between[l] = NaN;
  }

  /**
   * Takes in calm places from number `l` on, where the one before lies at x
   * and, on the screen, y. Answers with the first it did not take.
   */
  from(l: number, x: number, y: number): number {
    if (!Number.isFinite(y)) return this.undefinedFrom(l, x, y);
    if (l < this.next) return this.tell(l);
    const { curve: c, count, xs, ys, between } = this;
    const { segment, pivotPoint, pendingPoint, zeroBuffer: z } = c;
    const e = c.extremumBuffer;
    if (
      !pivotPoint ||
      !pendingPoint ||
      segment.length === 0 ||
      z.length !== 1 ||
      e.length !== 2
    )
      return this.tell(l);
    const { s: sx, t: tx } = this.o.mathToPixels.xScale;
    const { s: sy, t: ty } = this.o.mathToPixels.yScale;
    const { height } = this.o.screen;
    const { tolerance } = this.o;
    // The end of the piece so far, the first point after it, and the last.
    let ax = segment[segment.length - 2];
    let ay = segment[segment.length - 1];
    let atX = sx * ax + tx;
    let atY = sy * ay + ty;
    let pivotX = sx * pivotPoint[0] + tx;
    let pivotY = sy * pivotPoint[1] + ty;
    let pivot = -1;
    let [bx, by] = pendingPoint;
    const above = z[0][1] > 0;
    const [[, before], [, latest]] = e;
    let last = latest;
    const rising = latest > before;
    const first = l;
    for (; l < count; l++) {
      const px = xs[l];
      const py = ys[l];
      const hx = sx * px + tx;
      const hy = sy * py + ty;
      if (hy - hy !== 0 || py === 0 || py > 0 !== above) break;
      if (py === last || py > last !== rising) break;
      if (px === ax && py === ay) break;
      // The place before may have been moved, next to a jump.
      const moved = x !== xs[l - 1];
      const half = halfWay(x, px);
      const m = sy * (moved ? this.f(half) : between[l]) + ty;
      const outside =
        (y < 0 && hy < 0 && (y >= m || hy >= m)) ||
        (y > height && hy > height && (y <= m || hy <= m));
      if (!outside && (px - half) * (half - x) > 0) {
        const line = ((px - half) * y + (half - x) * hy) / (px - x);
        // Not finite, or a bend that could be a jump.
        if (!(m - m === 0 && Math.abs(m - line) < tolerance)) break;
      }
      if (
        !onLine(atX, atY, pivotX, pivotY, hx, hy, tolerance, tolerance) ||
        shorter(ax - px, ay - py, ax - bx, ay - by)
      ) {
        segment.push(bx, by);
        ax = bx;
        ay = by;
        atX = sx * bx + tx;
        atY = sy * by + ty;
        pivot = l;
        pivotX = hx;
        pivotY = hy;
      }
      bx = px;
      by = py;
      last = py;
      x = px;
      y = hy;
    }
    const taken = l - first;
    if (taken > 0) {
      const end = [bx, by];
      if (pivot >= 0)
        c.pivotPoint = pivot === l - 1 ? end : [xs[pivot], ys[pivot]];
      c.pendingPoint = end;
      z[0] = end;
      e[0] = taken > 1 ? [xs[l - 2], ys[l - 2]] : e[1];
      e[1] = end;
      this.x = x;
      this.y = y;
    }
    // Where every few places something happens, runs do not pay.
    this.short = taken < 4 ? this.short + 1 : 0;
    if (this.short > 4) {
      this.next = l + 32;
      this.short = 2;
    }
    return this.tell(l);
  }

  /** Lets Desmos know what f is where it will ask next. */
  private tell(l: number) {
    const { at } = this.known;
    const { xs, ys, between } = this;
    if (l < this.count) {
      at[0] = xs[l];
      at[1] = ys[l];
      const half = between[l];
      at[2] = Number.isNaN(half) ? NaN : halfWay(xs[l - 1], xs[l]);
      at[3] = half;
    }
    return l;
  }

  /**
   * Passes over places where f is undefined, each with a look a little to
   * either side, as Desmos does.
   */
  private undefinedFrom(l: number, x: number, y: number) {
    const { f, xs, ys, count } = this;
    const { s: sy, t: ty } = this.o.mathToPixels.yScale;
    for (; l < count; l++) {
      if (Number.isFinite(sy * ys[l] + ty)) break;
      const p = xs[l];
      const d = l === count - 1 ? 0 : Math.abs(x - p) / 10;
      if (d > 0) {
        if (Number.isFinite(sy * f(p + d) + ty)) break;
        const before = sy * f(p - d) + ty;
        if (Number.isFinite(before)) break;
        x = p - d;
        y = before;
      } else {
        x = p;
        y = sy * ys[l] + ty;
      }
      this.x = x;
      this.y = y;
    }
    return this.tell(l);
  }

  done() {
    inUse = false;
  }
}

/** For Desmos's options for a curve, unless they ask for something unusual. */
export function curveRun(
  f: Fn | Known,
  o: Options,
  curve: Curve
): CurveRun | undefined {
  const { xScale, yScale } = o.mathToPixels;
  if (xScale.type !== "linear" || yScale.type !== "linear") return undefined;
  if (!(o.tolerance > 0 && Number.isFinite(o.tolerance))) return undefined;
  if (!(o.nInitialSamples > 8 && o.nInitialSamples < 1e6)) return undefined;
  return "own" in f ? new CurveRun(f, o, curve) : undefined;
}
