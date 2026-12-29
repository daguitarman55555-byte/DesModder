import type { Accumulator } from "./curvePoints";
import { curveRun, knownValues } from "./curveRun";
import { parametricRun } from "./parametricRun";

const scale = { type: "linear", s: 50, t: 250 };
const options = {
  min: -5,
  max: 5,
  tolerance: 0.25,
  nInitialSamples: 2001,
  mathToPixels: { xScale: scale, yScale: scale },
  screen: { width: 500, height: 500 },
};
const place = ([x, y]: number[]) => [50 * x + 250, 50 * y + 250];

/** A curve that has taken in the first two places. */
function started(f: (x: number) => number) {
  const at = (l: number) => {
    const x = (1 - l / 2000) * -5 + (l / 2000) * 5;
    return [x, f(x)];
  };
  return {
    at,
    curve: {
      segment: at(0),
      pivotPoint: at(1),
      pendingPoint: at(1),
      zeroBuffer: [at(1)],
      extremumBuffer: [at(0), at(1)],
    } as any,
  };
}

describe("curveRun", () => {
  test("takes in calm places and stops at the turn", () => {
    const f = (x: number) => 3 + Math.sin(x);
    const { curve, at } = started(f);
    const run = curveRun(knownValues(f), options, curve)!;
    // sin turns at −3π/2.
    const next = run.from(2, at(1)[0], place(at(1))[1]);
    run.done();
    expect(at(next)[0]).toBeCloseTo((-3 * Math.PI) / 2, 1);
    expect([run.x, curve.pendingPoint]).toEqual([
      at(next - 1)[0],
      at(next - 1),
    ]);
    // Fewer points than places, and all of them on the curve.
    const s = curve.segment as number[];
    expect(s.length).toBeLessThan(next);
    for (let i = 0; i < s.length; i += 2) expect(s[i + 1]).toBe(f(s[i]));
  });
  test("stops at a zero and at a jump", () => {
    for (const [f, stop] of [
      [(x: number) => x + 4, -4],
      [(x: number) => x + (x < -3 ? 6 : 6.5), -3],
    ] as const) {
      const { curve, at } = started(f);
      const run = curveRun(knownValues(f), options, curve)!;
      const next = run.from(2, at(1)[0], place(at(1))[1]);
      run.done();
      expect(Math.abs(at(next)[0] - stop)).toBeLessThan(0.006);
    }
  });
  test("Desmos is told what is known and asks f for the rest", () => {
    let count = 0;
    const f = (x: number) => {
      count++;
      return x < 0 ? NaN : x;
    };
    const known = knownValues(f);
    const { curve } = started(f);
    const run = curveRun(known, options, curve)!;
    // Undefined up to 0, which is place 1000.
    expect(run.from(1, -5, NaN)).toBe(1000);
    run.done();
    count = 0;
    expect(known(0)).toBe(0);
    expect(count).toBe(0);
    expect(known(0.1)).toBe(0.1);
    expect(count).toBe(1);
  });
  test("other scales are left to Desmos", () => {
    const log = { ...scale, type: "logarithmic" };
    const o = { ...options, mathToPixels: { xScale: log, yScale: scale } };
    expect(curveRun(knownValues(Math.sin), o, {} as any)).toBeUndefined();
  });
});

describe("parametricRun", () => {
  const draw = (f: (t: number) => number[]) => {
    const curve = {
      segment: [],
      segments: [],
      map: place,
      xtolerance: 0.25,
      ytolerance: 0.25,
    } as unknown as Accumulator & { segments: number[][] };
    const o = { ...options, min: 0, max: 2 * Math.PI, nInitialSamples: 50 };
    const done = parametricRun(f, o, curve);
    return { done, curve };
  };
  test("a circle lies on the circle, close enough to look round", () => {
    const { done, curve } = draw((t) => [Math.cos(t), Math.sin(t)]);
    expect(done).toBe(true);
    const s = curve.segment;
    expect(s.length).toBeGreaterThan(30);
    for (let i = 0; i < s.length; i += 2)
      expect(Math.hypot(s[i], s[i + 1])).toBeCloseTo(1, 14);
    for (let i = 2; i < s.length; i += 2) {
      const middle = Math.hypot(s[i] + s[i - 2], s[i + 1] + s[i - 1]) / 2;
      expect(50 * (1 - middle)).toBeLessThan(0.5);
    }
  });
  test("a jump is not joined", () => {
    const { curve } = draw((t) => [t, t < 3 ? 0 : 2]);
    expect(curve.segments.length).toBe(1);
    expect(curve.segments[0].at(-1)).toBe(0);
    expect(curve.segment[1]).toBe(2);
  });
  test("a point in space is left to Desmos", () => {
    expect(draw((t) => [t, t, t]).done).toBe(false);
  });
});
