/**
 * Curves given by an equation in x and y, such as sin(xy) = a.
 *
 * Desmos cuts the screen into squares, halves those where the curve is not
 * yet simple, then walks along the zero line through triangles between
 * neighbouring squares. This does the same steps with the same arithmetic,
 * so the points are the same to the last digit, but:
 *
 * - An edge that two squares share is looked at once, not once for each and
 *   again when the triangles are made.
 * - A crossing found while judging a square is kept for the walk.
 * - Triangles are matched by number, not by their coordinates as text, and
 *   those the curve does not meet are never made.
 * - Where the formula shows that a square holds none of the curve
 *   (certainSign.ts), the square is not looked into. Desmos would go on
 *   cutting it if the function were rough there, so next to such a square the
 *   curve can have fewer points, still within the same tolerance.
 * - Everything lies in a few long arrays that are used again for the next
 *   curve, where Desmos makes an object for each corner, square and triangle.
 */
import type { CertainSign } from "./certainSign";
import { onLine, shorter } from "./curvePoints";

type Fn = (x: number, y: number) => number;

interface Scale {
  type: "linear" | "logarithmic" | "exponential";
  s: number;
  t: number;
}

/** The part of the plane to draw, as Desmos describes it. */
export interface Domain {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  tolerance: number;
  mathToPixels: { xScale: Scale; yScale: Scale };
  /** Set for a curve on a surface in 3D. */
  map3d?: unknown;
}

export interface ImplicitCurve {
  segments: number[][];
  fillSegments: number[][];
  resolved: boolean;
}

/** Halvings every square gets, whatever the curve does there. */
const LEAST_DEPTH = 5;
/**
 * Desmos stops at the first number of squares, and leaves out what it has not
 * reached, or draws it wrong. Here that is only so while things move; a curve
 * at rest gets four times as many, which takes up to about 1.5 times as long
 * as Desmos takes for the first.
 */
const MOST_MOVING = 2 ** 14;
const MOST_AT_REST = 2 ** 16;
/** Curves that are cut short this soon after another count as moving, in ms. */
const MOVING = 400;

const middle = (log: boolean, a: number, b: number) =>
  log ? Math.pow(a, 0.5) * Math.pow(b, 0.5) : 0.5 * a + 0.5 * b;

/** The size of `z` for judging rounding; an infinite one does not count. */
const size = (z: number) => (isFinite(z) ? Math.abs(z) : 0);

function grown<T extends Float64Array | Int32Array | Uint8Array>(
  old: T,
  length: number
): T {
  const out = new (old.constructor as new (n: number) => T)(length);
  out.set(old);
  return out;
}

/** Numbers kept under a pair of whole numbers. */
class PairMap {
  private keys = new Int32Array(2 * 1024);
  private values = new Int32Array(1024);
  private count = 0;

  clear() {
    this.values.fill(0);
    this.count = 0;
  }

  /** Where the pair's value is, or would go. */
  private slot(a: number, b: number) {
    const { keys, values } = this;
    const mask = values.length - 1;
    let i = Math.imul(Math.imul(a, 0x9e3779b1) ^ b, 0x85ebca6b);
    i = (i ^ (i >>> 15)) & mask;
    while (values[i] !== 0 && (keys[2 * i] !== a || keys[2 * i + 1] !== b))
      i = (i + 1) & mask;
    return i;
  }

  /** The value kept, or 0. */
  get(a: number, b: number) {
    return this.values[this.slot(a, b)];
  }

  /** Keep `value`, which must not be 0. */
  set(a: number, b: number, value: number) {
    if (2 * this.count >= this.values.length) {
      const { keys, values } = this;
      this.keys = new Int32Array(2 * keys.length);
      this.values = new Int32Array(2 * values.length);
      this.count = 0;
      for (let i = 0; i < values.length; i++)
        if (values[i] !== 0) this.set(keys[2 * i], keys[2 * i + 1], values[i]);
    }
    const i = this.slot(a, b);
    if (this.values[i] === 0) this.count++;
    this.keys[2 * i] = a;
    this.keys[2 * i + 1] = b;
    this.values[i] = value;
  }
}

/**
 * One line being drawn, dropping points that lie on the line so far. The same
 * as Desmos's collector (see curvePoints.ts), for points whose places on the
 * screen are known already.
 */
class Line {
  segments: number[][] = [];
  private segment: number[] = [];
  /** The last point kept, the first left out since, and the latest one. */
  private x = 0;
  private y = 0;
  private sx = 0;
  private sy = 0;
  private waiting = false;
  private pivotSx = 0;
  private pivotSy = 0;
  private latestX = 0;
  private latestY = 0;
  private latestSx = 0;
  private latestSy = 0;

  constructor(private readonly tolerance: number) {}

  private keep(x: number, y: number, sx: number, sy: number) {
    this.segment.push(x, y);
    this.x = x;
    this.y = y;
    this.sx = sx;
    this.sy = sy;
  }

  add(x: number, y: number, sx: number, sy: number) {
    if (this.segment.length === 0) {
      this.keep(x, y, sx, sy);
      return;
    }
    if (x === this.x && y === this.y) return;
    if (!this.waiting) {
      this.waiting = true;
      this.pivotSx = sx;
      this.pivotSy = sy;
    } else if (
      !onLine(
        this.sx,
        this.sy,
        this.pivotSx,
        this.pivotSy,
        sx,
        sy,
        this.tolerance,
        this.tolerance
      ) ||
      shorter(
        this.x - x,
        this.y - y,
        this.x - this.latestX,
        this.y - this.latestY
      )
    ) {
      this.keep(this.latestX, this.latestY, this.latestSx, this.latestSy);
      this.pivotSx = sx;
      this.pivotSy = sy;
    }
    this.latestX = x;
    this.latestY = y;
    this.latestSx = sx;
    this.latestSy = sy;
  }

  break() {
    if (this.waiting) this.segment.push(this.latestX, this.latestY);
    this.waiting = false;
    if (this.segment.length > 2) this.segments.push(this.segment);
    if (this.segment.length > 0) this.segment = [];
  }
}

/** Where a crossing's numbers lie in `cross`. */
const P = 0;
const D = 1;
const AX = 2;
const AY = 3;
const CX = 4;
const CY = 5;
const GX = 6;
const GY = 7;
const GZ = 8;
const CROSS = 9;

class Tracer {
  private f: Fn = () => NaN;
  private xmin = 0;
  private xmax = 0;
  private ymin = 0;
  private ymax = 0;
  private tolerance = 0;
  private xlog = false;
  private ylog = false;
  private xs = 1;
  private xt = 0;
  private ys = 1;
  private yt = 0;

  // Points: place, value, and whether the value is above 0 in the picture.
  private points = 0;
  private X = new Float64Array(4096);
  private Y = new Float64Array(4096);
  private Z = new Float64Array(4096);
  private outside = new Uint8Array(4096);
  private above = new Uint8Array(4096);

  // Edges, from left to right or from top to bottom.
  private edges = 0;
  private ends = new Int32Array(2 * 4096);
  /** The first of an edge's two halves, or 0. */
  private halves = new Int32Array(4096);
  private mid = new Int32Array(4096);
  /** The point that tells most about the edge, seen from each end; or −1. */
  private telling = new Int32Array(2 * 4096);
  /** Whether the edge is too rough: 0 not known, 1 no, 2 yes. */
  private rough = new Uint8Array(2 * 4096);

  // Squares. Corners and edges go clockwise from the top left and the top.
  private squares = 0;
  private corners = new Int32Array(4 * 4096);
  private sides = new Int32Array(4 * 4096);
  /** The first of a square's four parts, or 0. */
  private parts = new Int32Array(4096);
  private center = new Int32Array(4096);
  private middles = new Int32Array(4096);
  private depth = new Uint8Array(4096);
  /** Whether a square is known to hold none of the curve. */
  private clear = new Uint8Array(4096);
  private sign: CertainSign | undefined;
  private asked = 0;
  private most = MOST_MOVING;
  /** How many squares the last curve took. */
  squareCount = 0;
  private told = 0;

  // Triangles the curve meets.
  private triangles = 0;
  private tri = new Int32Array(3 * 4096);
  private next = new Int32Array(4096);
  private visited = new Uint8Array(4096);
  /** For a side between two pairs of triangles, the first that came. */
  private readonly waiting = new PairMap();

  // Crossings found, by the points at the ends.
  private crossings = 1;
  private cross = new Float64Array(CROSS * 1024);
  private readonly crossingOf = new PairMap();

  // The answer of `crossing`.
  private atX = 0;
  private atY = 0;
  private atZero = false;

  trace(
    f: Fn,
    domain: Domain,
    most: number,
    sign?: CertainSign
  ): ImplicitCurve {
    this.f = f;
    this.most = most;
    this.sign = sign;
    this.asked = 0;
    this.told = 0;
    const { xScale, yScale } = domain.mathToPixels;
    this.xlog = xScale.type === "logarithmic";
    this.ylog = yScale.type === "logarithmic";
    this.xs = xScale.s;
    this.xt = xScale.t;
    this.ys = yScale.s;
    this.yt = yScale.t;
    this.tolerance = domain.tolerance;
    this.points = 0;
    // 0 stands for none among these.
    this.edges = 1;
    this.squares = 1;
    this.triangles = 1;
    this.crossings = 1;
    this.waiting.clear();
    this.crossingOf.clear();

    const r = 2 ** -LEAST_DEPTH;
    const past = (log: boolean, a: number, b: number, t: number) =>
      log ? Math.pow(a, 1 - t) * Math.pow(b, t) : (1 - t) * a + t * b;
    const { xmin, xmax, ymin, ymax } = domain;
    this.xmin = past(this.xlog, xmin, xmax, -r);
    this.xmax = past(this.xlog, xmax, xmin, -r);
    this.ymin = past(this.ylog, ymin, ymax, -r);
    this.ymax = past(this.ylog, ymax, ymin, -r);
    const left = past(this.xlog, xmin, xmax, -2 * r);
    const right = past(this.xlog, xmax, xmin, -2 * r);
    const bottom = past(this.ylog, ymin, ymax, -2 * r);
    const top = past(this.ylog, ymax, ymin, -2 * r);
    const a = this.point(left, top);
    const b = this.point(right, top);
    const c = this.point(right, bottom);
    const d = this.point(left, bottom);
    const root = this.square(
      0,
      a,
      b,
      c,
      d,
      this.edge(a, b),
      this.edge(b, c),
      this.edge(d, c),
      this.edge(a, d)
    );
    const resolved = this.divide(root);
    this.within(root);
    const out = this.walk();
    this.f = () => NaN;
    this.sign = undefined;
    return { ...out, resolved };
  }

  // ---- places ----

  private isOutside(x: number, y: number) {
    return x < this.xmin || x > this.xmax || y < this.ymin || y > this.ymax;
  }

  private screenX(x: number) {
    return this.xlog ? this.xs * Math.log(x) + this.xt : this.xs * x + this.xt;
  }

  private screenY(y: number) {
    return this.ylog ? this.ys * Math.log(y) + this.yt : this.ys * y + this.yt;
  }

  private point(x: number, y: number) {
    return this.pointOf(x, y, this.f(x, y));
  }

  private pointOf(x: number, y: number, z: number) {
    const i = this.points++;
    if (i === this.X.length) {
      const n = 2 * i;
      this.X = grown(this.X, n);
      this.Y = grown(this.Y, n);
      this.Z = grown(this.Z, n);
      this.outside = grown(this.outside, n);
      this.above = grown(this.above, n);
    }
    this.X[i] = x;
    this.Y[i] = y;
    this.Z[i] = z;
    const out = this.isOutside(x, y);
    this.outside[i] = out ? 1 : 0;
    this.above[i] = z > 0 && !out ? 1 : 0;
    return i;
  }

  private between(a: number, b: number) {
    const { X, Y } = this;
    return this.point(
      middle(this.xlog, X[a], X[b]),
      middle(this.ylog, Y[a], Y[b])
    );
  }

  private valueBetween(a: number, b: number) {
    const { X, Y } = this;
    return this.f(middle(this.xlog, X[a], X[b]), middle(this.ylog, Y[a], Y[b]));
  }

  // ---- edges ----

  private edge(from: number, to: number) {
    const e = this.edges++;
    if (e === this.halves.length) {
      const n = 2 * e;
      this.ends = grown(this.ends, 2 * n);
      this.halves = grown(this.halves, n);
      this.mid = grown(this.mid, n);
      this.telling = grown(this.telling, 2 * n);
      this.rough = grown(this.rough, 2 * n);
    }
    this.ends[2 * e] = from;
    this.ends[2 * e + 1] = to;
    this.halves[e] = 0;
    this.mid[e] = -1;
    this.telling[2 * e] = -1;
    this.telling[2 * e + 1] = -1;
    this.rough[2 * e] = 0;
    this.rough[2 * e + 1] = 0;
    return e;
  }

  private midOf(e: number) {
    if (this.mid[e] < 0)
      this.mid[e] = this.between(this.ends[2 * e], this.ends[2 * e + 1]);
    return this.mid[e];
  }

  /** `back`: 1 where the square goes along the edge from its far end. */
  private tellingOf(e: number, back: 0 | 1) {
    const known = this.telling[2 * e + back];
    if (known >= 0) return known;
    const found = this.tell(
      this.ends[2 * e + back],
      this.ends[2 * e + 1 - back],
      e
    );
    this.telling[2 * e + back] = found;
    // The same from the other end, but for a slope of exactly 0.
    if (!this.level) this.telling[2 * e + 1 - back] = found;
    return found;
  }

  /** Whether `tell` met a slope of exactly 0. */
  private level = false;

  /**
   * The point between a and b that tells most: where the slope along the way
   * is 0, if it changes sign; where the function stops being defined, if it
   * does; otherwise the middle. `of` is the edge, or minus the square whose
   * diagonal this is, so that the middle is worked out once.
   */
  private tell(a: number, b: number, of: number): number {
    const { X, Y, Z, outside } = this;
    this.level = false;
    const half = () =>
      of > 0
        ? this.midOf(of)
        : of < 0
          ? this.middleOf(-of)
          : this.between(a, b);
    if (outside[a] !== 0 || outside[b] !== 0) return half();
    const za = Z[a];
    const zb = Z[b];
    if (isNaN(za) || isNaN(zb))
      return isNaN(za) === isNaN(zb)
        ? half()
        : isNaN(za)
          ? this.lastDefined(b, a)
          : this.lastDefined(a, b);
    if (za > 0 !== zb > 0) return half();
    const o = 0.01;
    const ax = X[a];
    const ay = Y[a];
    const bx = X[b];
    const by = Y[b];
    const i = this.f((1 - o) * ax + o * bx, (1 - o) * ay + o * by) - za;
    const s = zb - this.f(o * ax + (1 - o) * bx, o * ay + (1 - o) * by);
    this.level = i === 0 || s === 0;
    if (!isFinite(i) || !isFinite(s) || i > 0 === s > 0) return half();
    const u = 1 - i / s;
    const v = 1 - s / i;
    return this.point(ax / u + bx / v, ay / u + by / v);
  }

  /** The last point with a value on the way from a, which has one, to b. */
  private lastDefined(a: number, b: number) {
    let ax = this.X[a];
    let ay = this.Y[a];
    let az = this.Z[a];
    let bx = this.X[b];
    let by = this.Y[b];
    let sax = this.screenX(ax);
    let say = this.screenY(ay);
    let sbx = this.screenX(bx);
    let sby = this.screenY(by);
    const { tolerance } = this;
    while (Math.abs(sax - sbx) > tolerance || Math.abs(say - sby) > tolerance) {
      const x = 0.5 * (ax + bx);
      const y = 0.5 * (ay + by);
      const z = this.f(x, y);
      if (isNaN(z)) {
        bx = x;
        by = y;
        sbx = this.screenX(x);
        sby = this.screenY(y);
      } else {
        ax = x;
        ay = y;
        az = z;
        sax = this.screenX(x);
        say = this.screenY(y);
      }
    }
    return this.pointOf(ax, ay, az);
  }

  private isRough(e: number, back: 0 | 1) {
    const known = this.rough[2 * e + back];
    if (known !== 0) return known === 2;
    const t = this.tellingOf(e, back);
    const is =
      this.bends(this.ends[2 * e], t) || this.bends(this.ends[2 * e + 1], t);
    const mark = is ? 2 : 1;
    this.rough[2 * e + back] = mark;
    if (this.telling[2 * e + 1 - back] === t)
      this.rough[2 * e + 1 - back] = mark;
    return is;
  }

  /** Is the function from a to b far from a parabola? */
  private bends(a: number, b: number) {
    const za = this.Z[a];
    const zb = this.Z[b];
    if (isNaN(za) || isNaN(zb))
      return !(isNaN(za) && isNaN(zb)) && (za > 0 || zb > 0);
    const guess = 4 * this.valueBetween(a, b) - zb - 3 * za;
    const s = 1e-4;
    const { X, Y } = this;
    const slope =
      (this.f((1 - s) * X[a] + s * X[b], (1 - s) * Y[a] + s * Y[b]) - za) / s;
    const c = Math.max(Math.abs(za), Math.abs(zb));
    return Math.abs(guess - slope) > 0.125 * c;
  }

  // ---- squares ----

  private square(
    depth: number,
    a: number,
    b: number,
    c: number,
    d: number,
    top: number,
    right: number,
    bottom: number,
    left: number
  ) {
    const q = this.squares++;
    if (q === this.parts.length) {
      const n = 2 * q;
      this.corners = grown(this.corners, 4 * n);
      this.sides = grown(this.sides, 4 * n);
      this.parts = grown(this.parts, n);
      this.center = grown(this.center, n);
      this.middles = grown(this.middles, n);
      this.depth = grown(this.depth, n);
      this.clear = grown(this.clear, n);
    }
    const { corners, sides } = this;
    corners[4 * q] = a;
    corners[4 * q + 1] = b;
    corners[4 * q + 2] = c;
    corners[4 * q + 3] = d;
    sides[4 * q] = top;
    sides[4 * q + 1] = right;
    sides[4 * q + 2] = bottom;
    sides[4 * q + 3] = left;
    this.parts[q] = 0;
    this.center[q] = -1;
    this.middles[q] = -1;
    this.depth[q] = depth;
    this.clear[q] = 0;
    return q;
  }

  /** Cut squares in four, level by level, until each is simple. */
  private divide(root: number) {
    let these: number[] = [];
    let later = [root];
    let count = 1;
    const { most } = this;
    while (later.length > 0 && count < most) {
      [these, later] = [later, these];
      while (these.length > 0 && count < most) {
        const q = these.pop()!;
        if (!this.isComplex(q)) {
          this.centerOf(q);
          continue;
        }
        const first = this.cut(q);
        later.push(first, first + 1, first + 2, first + 3);
        count += 3;
      }
    }
    for (const q of these) this.centerOf(q);
    for (const q of later) this.centerOf(q);
    this.squareCount = count;
    return count < most;
  }

  /** The two halves of an edge; the second follows the first. */
  private halve(e: number) {
    if (this.halves[e] === 0) {
      const m = this.midOf(e);
      const from = this.ends[2 * e];
      const to = this.ends[2 * e + 1];
      const first = this.edge(from, m);
      this.edge(m, to);
      this.halves[e] = first;
    }
    return this.halves[e];
  }

  private cut(q: number) {
    const depth = this.depth[q] + 1;
    const a = this.corners[4 * q];
    const b = this.corners[4 * q + 1];
    const c = this.corners[4 * q + 2];
    const d = this.corners[4 * q + 3];
    const top = this.halve(this.sides[4 * q]);
    const right = this.halve(this.sides[4 * q + 1]);
    const bottom = this.halve(this.sides[4 * q + 2]);
    const left = this.halve(this.sides[4 * q + 3]);
    const t = this.ends[2 * top + 1];
    const r = this.ends[2 * right + 1];
    const u = this.ends[2 * bottom + 1];
    const l = this.ends[2 * left + 1];
    const m = this.middleOf(q);
    const up = this.edge(t, m);
    const down = this.edge(m, u);
    const west = this.edge(l, m);
    const east = this.edge(m, r);
    const first = this.square(depth, a, t, m, l, top, up, west, left);
    this.square(depth, t, b, r, m, top + 1, right, east, up);
    this.square(depth, m, r, c, u, east, right + 1, bottom + 1, down);
    this.square(depth, l, m, u, d, west, down, bottom, left + 1);
    this.parts[q] = first;
    return first;
  }

  private centerOf(q: number) {
    if (this.center[q] >= 0) return this.center[q];
    const a = this.corners[4 * q];
    const b = this.corners[4 * q + 1];
    const c = this.corners[4 * q + 2];
    const d = this.corners[4 * q + 3];
    const stands = (a: number, c: number, s: number) =>
      this.above0(a) === this.above0(c) && this.above0(s) !== this.above0(a);
    let s = this.tell(a, c, -q);
    if (!stands(a, c, s)) {
      s = this.tell(b, d, 0);
      if (!stands(b, d, s)) s = this.middleOf(q);
    }
    this.center[q] = s;
    return s;
  }

  private above0(p: number) {
    return this.Z[p] > 0;
  }

  /** The point halfway along the diagonal from the top left. */
  private middleOf(q: number) {
    if (this.middles[q] < 0)
      this.middles[q] = this.between(
        this.corners[4 * q],
        this.corners[4 * q + 2]
      );
    return this.middles[q];
  }

  /** Is it certain that none of the curve is in square q? */
  private isClear(q: number) {
    const { sign, outside, X, Y } = this;
    // Where that is seldom so, asking costs more than it saves.
    if (!sign || (this.asked > 500 && 16 * this.told < this.asked))
      return false;
    this.asked++;
    const a = this.corners[4 * q];
    const c = this.corners[4 * q + 2];
    const dx = 1e-15 * (Math.abs(X[a]) + Math.abs(X[c]));
    const dy = 1e-15 * (Math.abs(Y[a]) + Math.abs(Y[c]));
    const s = sign(X[a] - dx, X[c] + dx, Y[c] - dy, Y[a] + dy);
    // The edge of the picture is part of a filled shape's outline.
    if (s === 0 || (s > 0 && (outside[a] !== 0 || outside[c] !== 0)))
      return false;
    this.told++;
    this.clear[q] = 1;
    this.center[q] = a;
    return true;
  }

  private isComplex(q: number) {
    if (this.isClear(q)) return false;
    if (this.depth[q] < LEAST_DEPTH) return true;
    const { X, Y } = this;
    const a = this.corners[4 * q];
    const b = this.corners[4 * q + 1];
    const c = this.corners[4 * q + 2];
    const d = this.corners[4 * q + 3];
    if (
      X[a] < this.xmin ||
      Y[a] > this.ymax ||
      X[c] > this.xmax ||
      Y[c] < this.ymin
    )
      return false;
    const least = 10 * this.tolerance;
    if (
      Math.abs(this.screenX(X[b]) - this.screenX(X[a])) < least ||
      Math.abs(this.screenY(Y[a]) - this.screenY(Y[d])) < least
    )
      return false;
    const unknown =
      (isNaN(this.Z[a]) ? 1 : 0) +
      (isNaN(this.Z[b]) ? 1 : 0) +
      (isNaN(this.Z[c]) ? 1 : 0) +
      (isNaN(this.Z[d]) ? 1 : 0);
    if (unknown > 0) return unknown < 4;
    const top = this.sides[4 * q];
    const right = this.sides[4 * q + 1];
    const bottom = this.sides[4 * q + 2];
    const left = this.sides[4 * q + 3];
    if (
      this.isRough(top, 0) ||
      this.isRough(right, 0) ||
      this.isRough(bottom, 1) ||
      this.isRough(left, 1)
    )
      return true;
    const m = this.centerOf(q);
    const t = this.tellingOf(top, 0);
    const r = this.tellingOf(right, 0);
    const u = this.tellingOf(bottom, 1);
    const l = this.tellingOf(left, 1);
    return (
      this.curves(a, t, m) ||
      this.curves(t, b, m) ||
      this.curves(b, r, m) ||
      this.curves(r, c, m) ||
      this.curves(c, u, m) ||
      this.curves(u, d, m) ||
      this.curves(d, l, m) ||
      this.curves(l, a, m)
    );
  }

  /** Is the zero line through this triangle off a straight one? */
  private curves(a: number, b: number, c: number) {
    const { Z } = this;
    const ua = Z[a] > 0;
    const ub = Z[b] > 0;
    const uc = Z[c] > 0;
    if (ua === ub && ub === uc) return false;
    const dust =
      32 * Number.EPSILON * Math.max(size(Z[a]), size(Z[b]), size(Z[c]));
    // The corner alone on its side, and the other two.
    const [one, p, q] =
      ua === ub ? [c, a, b] : ub === uc ? [a, b, c] : [b, c, a];
    const x = middle(this.xlog, this.X[p], this.X[q]);
    const y = middle(this.ylog, this.Y[p], this.Y[q]);
    const z = this.f(x, y);
    if (z > 0 !== Z[p] > 0) return true;
    this.crossing(p, one, dust);
    const px = this.screenX(this.atX);
    const py = this.screenY(this.atY);
    this.crossing(q, one, dust);
    const qx = this.screenX(this.atX);
    const qy = this.screenY(this.atY);
    if (this.outside[one] !== 0 || this.isOutside(x, y)) {
      this.atX = middle(this.xlog, x, this.X[one]);
      this.atY = middle(this.ylog, y, this.Y[one]);
    } else {
      this.findCrossing(0, x, y, z, this.X[one], this.Y[one], Z[one]);
      this.settle(0, false, dust);
    }
    const sx = this.screenX(this.atX);
    const sy = this.screenY(this.atY);
    const dx = qx - px;
    const dy = qy - py;
    // Desmos takes the root of each square here; it only matters next to
    // the limit.
    const square = dx * dx + dy * dy;
    if (square > 1e-100 && Math.abs(sx) < 1e5 && Math.abs(sy) < 1e5) {
      let t = ((sx - px) * dx + (sy - py) * dy) / square;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const off = Math.hypot(sx - (px + t * dx), sy - (py + t * dy));
      if (Math.abs(off - this.tolerance) > 1e-9) return off > this.tolerance;
    }
    const u = Math.hypot(dx, dy, 0);
    const t =
      u === 0 ? 0 : ((sx - px) / u) * (dx / u) + ((sy - py) / u) * (dy / u) + 0;
    const [nx, ny] =
      t <= 0 ? [px, py] : t >= 1 ? [qx, qy] : [px + t * dx, py + t * dy];
    return Math.hypot(sx - nx, sy - ny) > this.tolerance;
  }

  // ---- crossings ----

  /**
   * Where the function is 0 between points a and b, which lie on either side:
   * in `atX` and `atY`, and in `atZero` whether it is 0 there or only jumps.
   */
  private crossing(a: number, b: number, dust: number) {
    const { X, Y, Z } = this;
    if (this.outside[a] !== 0 || this.outside[b] !== 0) {
      this.atX = middle(this.xlog, X[a], X[b]);
      this.atY = middle(this.ylog, Y[a], Y[b]);
      this.atZero = false;
      return;
    }
    const back = a > b;
    const from = back ? b : a;
    const to = back ? a : b;
    let k = this.crossingOf.get(from, to);
    if (k === 0) {
      k = this.crossings++;
      if (CROSS * (k + 1) > this.cross.length)
        this.cross = grown(this.cross, 2 * this.cross.length);
      this.crossingOf.set(from, to, k);
      this.findCrossing(k, X[from], Y[from], Z[from], X[to], Y[to], Z[to]);
    }
    this.settle(k, back, dust);
  }

  private findCrossing(
    k: number,
    ax: number,
    ay: number,
    p: number,
    cx: number,
    cy: number,
    d: number
  ) {
    const { f, tolerance } = this;
    const up = p > 0;
    let sax = this.screenX(ax);
    let say = this.screenY(ay);
    let scx = this.screenX(cx);
    let scy = this.screenY(cy);
    while (Math.abs(sax - scx) > tolerance || Math.abs(say - scy) > tolerance) {
      const x = 0.5 * (ax + cx);
      const y = 0.5 * (ay + cy);
      const z = f(x, y);
      if (z > 0 === up) {
        ax = x;
        ay = y;
        p = z;
        sax = this.screenX(x);
        say = this.screenY(y);
      } else {
        cx = x;
        cy = y;
        d = z;
        scx = this.screenX(x);
        scy = this.screenY(y);
      }
    }
    const { cross } = this;
    const at = CROSS * k;
    cross[at + P] = p;
    cross[at + D] = d;
    cross[at + AX] = ax;
    cross[at + AY] = ay;
    cross[at + CX] = cx;
    cross[at + CY] = cy;
    if (isNaN(p) || isNaN(d)) return;
    let gx;
    let gy;
    let gz;
    if (isFinite(p) && isFinite(d)) {
      const o = 1 - p / d;
      const i = 1 - d / p;
      gx = ax / o + cx / i;
      gy = ay / o + cy / i;
      gz = f(gx, gy);
    } else if (isFinite(p)) {
      gx = ax;
      gy = ay;
      gz = p;
    } else if (isFinite(d)) {
      gx = cx;
      gy = cy;
      gz = d;
    } else {
      gx = middle(this.xlog, ax, cx);
      gy = middle(this.ylog, ay, cy);
      gz = f(gx, gy);
    }
    cross[at + GX] = gx;
    cross[at + GY] = gy;
    cross[at + GZ] = gz;
  }

  /** Read crossing k, from its far end if `back`. */
  private settle(k: number, back: boolean, dust: number) {
    const { cross } = this;
    const at = CROSS * k;
    const p = cross[at + (back ? D : P)];
    const d = cross[at + (back ? P : D)];
    let which = 0;
    let zero = false;
    const m = Math.abs(p);
    const f = Math.abs(d);
    if (isNaN(p)) which = 2;
    else if (isNaN(d)) which = 1;
    else if (m < dust && f > 100 * dust) {
      zero = 1 / m >= f;
      which = zero ? 1 : 2;
    } else if (f < dust && m > 100 * dust) {
      zero = 1 / f >= m;
      which = zero ? 2 : 1;
    }
    this.atZero = zero;
    if (which === 0) {
      const g = cross[at + GZ];
      this.atX = cross[at + GX];
      this.atY = cross[at + GY];
      this.atZero =
        p === 0 ||
        d === 0 ||
        g === 0 ||
        (g >= p === d >= g && Math.abs(g) < 1e250);
    } else if ((which === 1) === back) {
      this.atX = cross[at + CX];
      this.atY = cross[at + CY];
    } else {
      this.atX = cross[at + AX];
      this.atY = cross[at + AY];
    }
  }

  // ---- triangles ----

  private within(q: number) {
    const first = this.parts[q];
    if (first === 0) return;
    for (let k = 0; k < 4; k++) this.within(first + k);
    this.beside(first, first + 1);
    this.beside(first + 3, first + 2);
    this.below(first + 1, first + 2);
    this.below(first, first + 3);
  }

  /** The triangles between square a and square b to its right. */
  private beside(a: number, b: number) {
    const pa = this.parts[a];
    const pb = this.parts[b];
    if (pa !== 0 || pb !== 0) {
      this.beside(pa === 0 ? a : pa + 1, pb === 0 ? b : pb);
      this.beside(pa === 0 ? a : pa + 2, pb === 0 ? b : pb + 3);
      return;
    }
    const e =
      this.depth[a] >= this.depth[b]
        ? this.sides[4 * a + 1]
        : this.sides[4 * b + 3];
    this.four(this.ends[2 * e], b, this.ends[2 * e + 1], a, e, 0);
  }

  /** The triangles between square a and square b below it. */
  private below(a: number, b: number) {
    const pa = this.parts[a];
    const pb = this.parts[b];
    if (pa !== 0 || pb !== 0) {
      this.below(pa === 0 ? a : pa + 2, pb === 0 ? b : pb + 1);
      this.below(pa === 0 ? a : pa + 3, pb === 0 ? b : pb);
      return;
    }
    const ofA = this.depth[a] >= this.depth[b];
    const e = ofA ? this.sides[4 * a + 2] : this.sides[4 * b];
    this.four(this.ends[2 * e + 1], b, this.ends[2 * e], a, e, ofA ? 0 : 1);
  }

  /** Four triangles about edge e, from corner `from` past square b's centre. */
  private four(
    from: number,
    b: number,
    to: number,
    a: number,
    e: number,
    back: 0 | 1
  ) {
    if (this.clear[a] !== 0 && this.clear[b] !== 0) return;
    const m = this.tellingOf(e, back);
    const cb = this.center[b];
    const ca = this.center[a];
    const { above } = this;
    const all = above[m] + above[from] + above[to] + above[cb] + above[ca];
    if (all === 0 || all === 5) return;
    if (this.triangles + 4 > this.next.length) {
      const n = 2 * this.next.length;
      this.tri = grown(this.tri, 3 * n);
      this.next = grown(this.next, n);
      this.visited = grown(this.visited, n);
    }
    const t = this.triangles;
    this.triangles += 4;
    this.put(t, from, m, cb);
    this.put(t + 1, cb, m, to);
    this.put(t + 2, to, m, ca);
    this.put(t + 3, ca, m, from);
    this.link(t, t + 1, t + 3, b, from);
    this.link(t + 1, t + 2, t, b, to);
    this.link(t + 2, t + 3, t + 1, a, to);
    this.link(t + 3, t, t + 2, a, from);
  }

  private put(t: number, a: number, m: number, c: number) {
    this.tri[3 * t] = a;
    this.tri[3 * t + 1] = m;
    this.tri[3 * t + 2] = c;
    this.next[t] = 0;
    this.visited[t] = 0;
  }

  /**
   * Find where the curve goes from triangle t: on to `after` or `before`
   * beside it, or over the side from a corner to the centre of square q.
   */
  private link(
    t: number,
    after: number,
    before: number,
    q: number,
    corner: number
  ) {
    const { above, tri, next, waiting } = this;
    const a = above[tri[3 * t]];
    const m = above[tri[3 * t + 1]];
    const c = above[tri[3 * t + 2]];
    if (m > c) next[t] = after;
    if (a > m) next[t] = before;
    if (a === c) return;
    const other = waiting.get(q, corner);
    if (other === 0) waiting.set(q, corner, t);
    else if (c > a) next[t] = other;
    else next[other] = t;
  }

  // ---- the walk ----

  private walk() {
    const fill = new Line(this.tolerance);
    const stroke = new Line(this.tolerance);
    for (let t = 1; t < this.triangles; t++)
      if (this.next[t] !== 0 && this.visited[t] === 0)
        this.follow(t, fill, stroke);
    return { segments: stroke.segments, fillSegments: fill.segments };
  }

  private follow(t: number, fill: Line, stroke: Line) {
    const { above, tri, Z, next, visited } = this;
    for (;;) {
      const a = tri[3 * t];
      const m = tri[3 * t + 1];
      const c = tri[3 * t + 2];
      const dust =
        32 * Number.EPSILON * Math.max(size(Z[a]), size(Z[m]), size(Z[c]));
      const ua = above[a];
      const um = above[m];
      const uc = above[c];
      if (ua !== um || um !== uc) {
        if (ua > um) this.crossing(a, m, dust);
        else if (um > uc) this.crossing(m, c, dust);
        else this.crossing(c, a, dust);
        const { atX, atY } = this;
        const sx = this.screenX(atX);
        const sy = this.screenY(atY);
        fill.add(atX, atY, sx, sy);
        if (this.atZero) stroke.add(atX, atY, sx, sy);
        else stroke.break();
      }
      if (visited[t] !== 0 || next[t] === 0) break;
      visited[t] = 1;
      t = next[t];
    }
    stroke.break();
    fill.break();
  }
}

let tracer: Tracer | undefined;
/** When a curve last needed more squares than it gets while moving. */
let lastCut = -Infinity;
let inFull = false;

/**
 * The page asks for these rows once more, now that nothing moves. Called in
 * the worker with each set of changes, before Desmos sees it.
 */
export function startChange(
  change: { dsmInFull?: string[] },
  context: { inner?: object; needGraphingIds?: Set<string> }
) {
  inFull = change.dsmInFull !== undefined;
  const { needGraphingIds } = (context.inner ?? context) as typeof context;
  change.dsmInFull?.forEach((id) => needGraphingIds?.add(id));
}

/**
 * Desmos's answer for the curve f(x, y) = 0, sooner; undefined for one that
 * is left to Desmos itself.
 */
export function implicitCurve(
  f: Fn,
  domain: Domain,
  sign?: CertainSign
): ImplicitCurve | undefined {
  const { map3d, mathToPixels } = domain;
  const { xScale, yScale } = mathToPixels;
  if (
    map3d !== undefined ||
    xScale.type === "exponential" ||
    yScale.type === "exponential"
  )
    return undefined;
  tracer ??= new Tracer();
  const moving = !inFull && performance.now() - lastCut < MOVING;
  const out = tracer.trace(
    f,
    domain,
    moving ? MOST_MOVING : MOST_AT_REST,
    sign
  );
  if (tracer.squareCount >= MOST_MOVING) lastCut = performance.now();
  return out;
}
