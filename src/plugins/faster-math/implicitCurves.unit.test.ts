import { type Domain, implicitCurve, startChange } from "./implicitCurves";

const linear = (s: number) => ({ type: "linear", s, t: 0 });
const domain = {
  xmin: -10,
  xmax: 10,
  ymin: -10,
  ymax: 10,
  mathToPixels: { xScale: linear(40), yScale: linear(40) },
  tolerance: 0.25,
} as unknown as Domain;

function trace(f: (x: number, y: number) => number, sign?: any) {
  const { segments, fillSegments, resolved } = implicitCurve(f, domain, sign)!;
  const points: [number, number][] = [];
  for (const s of segments)
    for (let i = 0; i < s.length; i += 2) points.push([s[i], s[i + 1]]);
  return { segments, fillSegments, resolved, points };
}

describe("curves given by an equation", () => {
  // Otherwise a dense curve soon after another counts as moving.
  beforeEach(() => startChange({ dsmInFull: [] }, {}));

  test("a circle is one closed line on the circle", () => {
    const { segments, points, resolved } = trace((x, y) => x * x + y * y - 25);
    expect(resolved).toBe(true);
    expect(segments).toHaveLength(1);
    expect(points[0]).toEqual(points[points.length - 1]);
    for (const [x, y] of points)
      expect(Math.abs(Math.hypot(x, y) - 5)).toBeLessThan(0.25 / 40);
    // All the way round, with no gap.
    let length = 0;
    for (let i = 1; i < points.length; i++)
      length += Math.hypot(
        points[i][0] - points[i - 1][0],
        points[i][1] - points[i - 1][1]
      );
    expect(length).toBeCloseTo(10 * Math.PI, 1);
  });

  test("knowing where the curve is not changes nothing that is seen", () => {
    const f = (x: number, y: number) => x * x + y * y - 25;
    const near = (a: number, b: number) =>
      a <= 0 && b >= 0 ? 0 : Math.min(Math.abs(a), Math.abs(b));
    const far = (a: number, b: number) => Math.max(Math.abs(a), Math.abs(b));
    const { points, segments, resolved } = trace(
      f,
      (a: number, b: number, c: number, d: number) =>
        Math.hypot(far(a, b), far(c, d)) < 4.999
          ? -1
          : Math.hypot(near(a, b), near(c, d)) > 5.001
            ? 1
            : 0
    );
    expect(resolved).toBe(true);
    expect(segments).toHaveLength(1);
    for (const [x, y] of points)
      expect(Math.abs(Math.hypot(x, y) - 5)).toBeLessThan(0.25 / 40);
  });

  test("a jump is not a curve through the jump, and undefined is empty", () => {
    const { points } = trace((x, y) => (x > 0 ? y - 1 : NaN));
    expect(points.length).toBeGreaterThan(1);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThan(-0.01);
      expect(y).toBeCloseTo(1, 2);
    }
    expect(trace(() => NaN).points).toHaveLength(0);
  });

  test("a second curve owes nothing to the first", () => {
    const f = (x: number, y: number) => Math.sin(x * y) - 0.3 * Math.cos(x);
    const once = trace(f).points.map(([x, y]) => [x, y]);
    trace((x, y) => x ** 4 + y ** 4 - 100);
    expect(trace(f).points).toEqual(once);
  });

  test("a dense curve gets fewer squares while moving", () => {
    const f = (x: number, y: number) =>
      Math.sin(x * x + y * y) - Math.cos(x * y);
    expect(trace(f).resolved).toBe(true);
    startChange({}, {});
    expect(trace(f).resolved).toBe(false);
    startChange({ dsmInFull: ["1"] }, {});
    expect(trace(f).resolved).toBe(true);
  });

  test("leaves 3D to Desmos", () => {
    expect(
      implicitCurve((x) => x, { ...domain, map3d: {} } as unknown as Domain)
    ).toBeUndefined();
  });
});
