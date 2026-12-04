/**
 * The five stress fields in `gallery.fixtures.ts`, held against what is known
 * about them independently of the plugin.
 *
 * Each row is a planar system (ẋ, ẏ) written as the one slope ẏ/ẋ. The plugin
 * only sees that slope, so the system itself, integrated in time, is an
 * independent reference for where every integral curve has to go: through
 * vertical tangents, round cycles, and into equilibria without coming out the
 * other side. Where a field has an exact invariant, the curve must keep it.
 *
 * What a slope cannot say: the direction of travel, so whether a cycle
 * attracts or repels. That is the planar system's, not the row's, and these
 * tests do not ask the curves for it.
 */
import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import { compileEquation, lineSlopeOf } from "./equation";
import { traceIVP, traceLineField, type Trace } from "./integrator";
import { GALLERY, type GalleryField } from "./gallery.fixtures";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const field = (slug: string) => GALLERY.find((f) => f.slug === slug)!;

/** The plugin's line slope for a gallery row. */
function slopeOf(f: GalleryField) {
  const eq = compileEquation(f.latex, cfg, new Map(), false);
  if (!eq) throw Error(`Not an ODE: ${f.name}`);
  return (x: number, y: number) => lineSlopeOf(eq, x, y);
}

/** The plugin's options for a view, as `tracesFor` sets them. */
function optionsFor(f: GalleryField, lengthInSpans = 10) {
  const b = f.bounds;
  const width = b.right - b.left;
  const height = b.top - b.bottom;
  const span = Math.hypot(width, height);
  return {
    rtol: 1e-6,
    atol: 1e-8,
    maxStep: span / 200,
    maxSteps: 6000,
    maxLength: lengthInSpans * span,
    box: {
      left: b.left - width,
      right: b.right + width,
      bottom: b.bottom - height,
      top: b.top + height,
    },
    closeTolerance: span / 2000,
  };
}

/**
 * The integral curve through (x0, y0) as the plugin draws it: the sense that
 * closes, if one does, or else both halves.
 */
function curve(f: GalleryField, x0: number, y0: number, lengthInSpans = 10) {
  const opts = optionsFor(f, lengthInSpans);
  const halves = ([1, -1] as const).map((sense) =>
    traceLineField(slopeOf(f), x0, y0, sense, opts)
  );
  const closed = halves.find((half) => half.reason === "closed");
  return closed ? [closed] : halves;
}

/**
 * The planar system's own trajectory through (x0, y0), forward and backward
 * in time, as polylines. Stopped when it leaves three views, like the trace.
 */
function reference(f: GalleryField, x0: number, y0: number, time: number) {
  const { box } = optionsFor(f);
  return [-1, 1].map((direction) =>
    traceIVP((_t, [x, y]) => f.system(x, y), 0, [x0, y0], direction * time, {
      rtol: 1e-11,
      atol: 1e-13,
      maxStep: 2e-3,
      maxSteps: 400000,
      // Past the trace's box, so the reference covers all of it.
      maxMagnitude: 2 * Math.max(-box.left, box.right, -box.bottom, box.top),
    }).points.map((p) => p.state as [number, number])
  );
}

/** Distance from a point to the nearest segment of any polyline. */
function distanceTo(polylines: [number, number][][], x: number, y: number) {
  let best = Infinity;
  for (const line of polylines)
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1];
      const [bx, by] = line[i];
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy;
      const t = l2
        ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2))
        : 0;
      best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y));
    }
  return best;
}

/** The farthest any of ~300 traced points is from the reference. */
function worstGap(traced: Trace[], polylines: [number, number][][]) {
  const points = traced.flatMap((t) => t.points);
  const every = Math.max(1, Math.floor(points.length / 300));
  let worst = 0;
  for (const { x, state } of points.filter((_, i) => i % every === 0))
    worst = Math.max(worst, distanceTo(polylines, x, state[0]));
  return worst;
}

const along = (traced: Trace[], g: (x: number, y: number) => number) =>
  traced.flatMap((t) => t.points.map((p) => g(p.x, p.state[0])));

describe("gallery: each row's integral curves follow its planar system", () => {
  test.each(
    GALLERY.flatMap((f) =>
      f.initial.map((row) => {
        const [, at, value] =
          /^y\\left\(([^\\]+)\\right\)=(.+)$/.exec(row) ?? [];
        return [f.slug, Number(at), Number(value)] as const;
      })
    )
  )("%s through (%d, %d)", (slug, x0, y0) => {
    const f = field(slug);
    const traced = curve(f, x0, y0);
    // Nothing may end in failure: every half closes, leaves the traced area,
    // reaches an equilibrium, or uses up its length.
    for (const half of traced)
      expect([
        "closed",
        "left-view",
        "equilibrium",
        "step-limit",
        "complete",
      ]).toContain(half.reason);
    expect(worstGap(traced, reference(f, x0, y0, 60))).toBeLessThan(
      optionsFor(f).closeTolerance * 4
    );
  });
});

describe("gallery: exact invariants", () => {
  test("clover: the cycle x⁴ + y⁴ − 1.5x²y² = 1 is traced as itself", () => {
    const f = field("clover");
    // (1, 0) is on the cycle, where the slope is vertical.
    const [forward] = curve(f, 1, 0);
    expect(forward.reason).toBe("closed");
    for (const g of along([forward], f.invariant!))
      expect(Math.abs(g - 1)).toBeLessThan(1e-6);
    // It goes all the way round: through every lobe.
    const xs = forward.points.map((p) => p.x);
    expect(Math.min(...xs)).toBeLessThan(-1.1);
  });

  test.each([1, 2, 3])("rings: the circle r = %d is traced as itself", (r) => {
    const f = field("rings");
    const [forward] = curve(f, r, 0);
    expect(forward.reason).toBe("closed");
    for (const r2 of along([forward], f.invariant!))
      expect(Math.abs(Math.sqrt(r2) - r)).toBeLessThan(1e-6);
  });

  test("rings: between the circles a curve runs from one to the next", () => {
    const f = field("rings");
    // F > 0 between r = 1 and 2, so trajectories there wind inward to r = 1
    // in time and out to r = 2 backward: one integral curve joins both.
    const radii = along(curve(f, 1.5, 0, 40), (x, y) => Math.hypot(x, y));
    expect(Math.min(...radii)).toBeLessThan(1.01);
    expect(Math.max(...radii)).toBeGreaterThan(1.99);
    expect(Math.min(...radii)).toBeGreaterThan(0.99);
    expect(Math.max(...radii)).toBeLessThan(2.01);
  });

  test.each([
    [1.5, 1],
    [1.5, 2.5],
    [-1.5, 0.8],
    [4.5, -1],
  ])(
    "lattice: H = sin x sin(y − ½sin x) is constant from (%d, %d)",
    (x0, y0) => {
      const f = field("lattice");
      const traced = curve(f, x0, y0);
      expect(traced[0].reason).toBe("closed");
      const H0 = f.invariant!(x0, y0);
      for (const H of along(traced, f.invariant!))
        expect(Math.abs(H - H0)).toBeLessThan(1e-6);
    }
  );

  test.each([2, 3, -1.5])(
    "dipole: through (0, %d) the curve is the circle x² + (y − C)² = C² − 1",
    (y0) => {
      const f = field("dipole");
      const traced = curve(f, 0, y0);
      expect(traced[0].reason).toBe("closed");
      const C = (y0 * y0 + 1) / (2 * y0);
      for (const { x, state } of traced[0].points)
        expect(
          Math.abs(Math.hypot(x, state[0] - C) - Math.sqrt(C * C - 1))
        ).toBeLessThan(1e-6);
    }
  );

  test("dipole: y = 0 is a solution", () => {
    const f = field("dipole");
    for (const y of along(curve(f, 0, 0), (_x, y) => y)) expect(y).toBe(0);
  });

  test("quadruple: a curve spirals into a focus and does not come out", () => {
    const f = field("quadruple");
    // From near the repelling origin, forward in time the trajectory winds
    // into one of the four attracting foci (±1, ±1).
    const traced = curve(f, 0.2, 0.1, 40);
    const ends = traced.filter((half) => half.reason === "equilibrium");
    expect(ends.length).toBeGreaterThan(0);
    for (const half of ends) {
      const { x, state } = half.points.at(-1)!;
      const nearest = Math.min(
        ...[-1, 0, 1].flatMap((ex) =>
          [-1, 0, 1].map((ey) => Math.hypot(x - ex, state[0] - ey))
        )
      );
      expect(nearest).toBeLessThan(0.05);
    }
  });
});
