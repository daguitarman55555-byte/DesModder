import { addPoint, rememberLast, type Accumulator } from "./curvePoints";

type Point = number[];

/** Desmos's own collector, written out from its bundle on 2026-12-29. */
class Plain {
  segment: number[] = [];
  segments: number[][] = [];
  dimensions?: number;
  pivotPoint?: Point;
  pendingPoint?: Point;

  constructor(
    public xtolerance: number,
    public ytolerance: number,
    public map: (p: Point) => Point
  ) {}

  onLine(a: Point, b: Point, c: Point) {
    const [o, i, s] = [this.map(a), this.map(b), this.map(c)];
    const [dx, dy] = [i[0] - o[0], i[1] - o[1]];
    const u = Math.hypot(dx, dy);
    if (u === 0) return false;
    const t = ((s[0] - o[0]) / u) * (dx / u) + ((s[1] - o[1]) / u) * (dy / u);
    if (t < 1) return false;
    return (
      Math.abs(s[0] - (o[0] + t * dx)) <= this.xtolerance &&
      Math.abs(s[1] - (o[1] + t * dy)) <= this.ytolerance
    );
  }

  addPoint(t: Point) {
    if (!this.segment.length) {
      this.segment.push(...t);
      return;
    }
    const r = this.segment.slice(-2);
    if (t[0] === r[0] && t[1] === r[1]) return;
    if (!this.pivotPoint || !this.pendingPoint) {
      this.pivotPoint = t;
      this.pendingPoint = t;
      return;
    }
    const far = (p: Point) => Math.hypot(r[0] - p[0], r[1] - p[1]);
    if (
      !this.onLine(r, this.pivotPoint, t) ||
      far(t) < far(this.pendingPoint)
    ) {
      this.flushPending();
      this.pivotPoint = t;
    }
    this.pendingPoint = t;
  }

  flushPending() {
    if (!this.pendingPoint) return;
    this.segment.push(...this.pendingPoint);
    this.pivotPoint = undefined;
    this.pendingPoint = undefined;
  }

  breakSegment() {
    this.flushPending();
    if (this.segment.length > 2) this.segments.push(this.segment);
    this.segment = [];
  }
}

const toScreen = ([x, y]: Point) => [40 * x + 400, -40 * y + 300];

function collect(points: (Point | "break")[], quick: boolean) {
  const acc = new Plain(0.2, 0.2, quick ? rememberLast(toScreen)! : toScreen);
  for (const p of points) {
    if (p === "break") acc.breakSegment();
    else if (quick) addPoint(acc as Accumulator, p);
    else acc.addPoint(p);
  }
  acc.breakSegment();
  return acc.segments;
}

const sample = (f: (t: number) => Point | "break") =>
  Array.from({ length: 2000 }, (_, i) => f(i / 100 - 10));

test.each([
  ["a wave", sample((x) => [x, Math.sin(3 * x)])],
  ["a line", sample((x) => [x, 2 * x + 1])],
  ["a circle", sample((t) => [Math.cos(t), Math.sin(t)])],
  ["back and forth", sample((t) => [Math.sin(5 * t), 0])],
  ["repeated points", sample((t) => [Math.floor(t), Math.floor(t)])],
  [
    "breaks",
    sample((x) => (Math.abs(x % 1) < 0.005 ? "break" : [x, 1 / Math.sin(x)])),
  ],
])("%s keeps exactly the points Desmos keeps", (_, points) => {
  const own = collect(points, false);
  expect(own.length).toBeGreaterThan(0);
  expect(collect(points, true)).toEqual(own);
});
