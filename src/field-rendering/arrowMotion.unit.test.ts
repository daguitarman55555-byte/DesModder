import { RideClock } from "./arrowMotion";
import { DEFAULT_ARROW_OPTIONS, visibleGridSpan } from "./ArrowRenderer";

describe("arrows riding along the field", () => {
  test("a ride takes three seconds, and a change of speed moves nothing", () => {
    const clock = new RideClock();
    expect(clock.advance(10, 1)).toBe(0);
    let at = 0;
    for (let k = 1; k <= 90; k++) at = clock.advance(10 + k / 60, 1);
    expect(at).toBeCloseTo(0.5, 6);
    expect(clock.advance(11.5, 4)).toBeCloseTo(at, 6);
  });

  test("a hidden tab does not make them jump", () => {
    const clock = new RideClock();
    clock.advance(0, 1);
    expect(clock.advance(1000, 1)).toBeLessThan(0.04);
  });

  test("ones that ride into view from outside are drawn", () => {
    const view = { xMin: -1, xMax: 1, yMin: -1, yMax: 1 };
    const still = visibleGridSpan(DEFAULT_ARROW_OPTIONS, view);
    const moving = visibleGridSpan(
      { ...DEFAULT_ARROW_OPTIONS, moveSpeed: 1 },
      view
    );
    expect(moving.columns).toBeGreaterThan(still.columns);
  });
});
