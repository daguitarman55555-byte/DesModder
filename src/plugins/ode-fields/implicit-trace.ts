/**
 * One solution curve of an ODE row, from one starting slope.
 *
 * For a first-order equation given implicitly, F(x, y, p) = 0 with p = y′,
 * a solution is a curve in (x, y, p) on which dy = p dx. Along it,
 *
 *   F_p dp = −(F_x + p F_y) dx,
 *
 * so where F_p → 0 the slope changes infinitely fast in x. Tracing in x
 * there stalls: the steps shrink to nothing and the time runs out. Traced
 * in p instead, dx/dp = F_p / −(F_x + p F_y) is tame. When it changes sign,
 * x turns back: the drawn curve has a cusp, and y(x) cannot continue past
 * it. (y′)³ + xy′ − y = sin(xy′) from y(0) = 1 meets one at x ≈ −1.4284.
 *
 * A point where F_p = 0 but the trace in p does not turn is where two
 * slopes meet, such as Clairaut's line y = x + 1 touching its envelope
 * y = −x²/4 at x = −2. Going on along the line or onto the envelope are
 * both solutions, so the trace stops there rather than choosing.
 *
 * Roots are never told apart by their order, which changes when two meet:
 * a slope is followed by Newton from the last one, and a root found by the
 * full search must be near it and on the same side, the sign of F_p.
 */
import type { Equation } from "./equation";
import { traceIVP, type Trace, type TraceOptions } from "./integrator";

type Point = Trace["points"][number];

/** |dp/dx| past which the trace goes by p, and below which it comes back. */
const STEEP = 50;
const GENTLE = 10;

export function traceBranch(
  eq: Equation,
  x0: number,
  values: readonly number[],
  branch: number,
  initial: readonly number[],
  target: number,
  opts: TraceOptions,
  slopeLimit = 32
): Trace {
  const start = initial[branch];
  const side = eq.side(x0, values, start);
  const implicit = eq.order === 1 && eq.implicitSlope && side !== 0;
  let last = start;
  const slope = (x: number, state: readonly number[]) => {
    if ((eq.kind === "bounded-implicit" || implicit) && side) {
      const s = eq.follow(x, state, last, side);
      if (Number.isFinite(s)) return (last = s);
    }
    const roots = eq.sample(x, state).values;
    let s = NaN;
    if (implicit) {
      // The nearest root, if it is near and on this root's side; a root
      // whose F_p has turned is one that has met another.
      for (const r of roots)
        if (
          Math.abs(r - last) <= 0.25 * (1 + Math.abs(last)) &&
          (!Number.isFinite(s) || Math.abs(r - last) < Math.abs(s - last)) &&
          eq.side(x, state, r) === side
        )
          s = r;
    } else if (roots.length === initial.length) s = roots[branch];
    if (Number.isFinite(s)) last = s;
    return s;
  };
  const f = (x: number, state: readonly number[]) => [
    ...state.slice(1),
    slope(x, state),
  ];
  // The row's own holes: denominators keep their sign along the curve.
  opts = {
    ...opts,
    guard: (x, state) => eq.guards(x, state, slope(x, state)),
  };
  if (!implicit) return traceIVP(f, x0, values, target, opts);

  const deadline =
    opts.maxMilliseconds === undefined
      ? Infinity
      : performance.now() + opts.maxMilliseconds;
  const direction = Math.sign(target - x0);
  const points: Point[] = [];
  let evaluations = 0;
  let from: Point = { x: x0, state: [...values] };
  for (let leg = 0; ; leg++) {
    // In x, watching how fast the slope turns.
    let previous: { x: number; p: number } | undefined;
    let dpDirection = 0;
    const trace = traceIVP(f, from.x, from.state, target, {
      ...opts,
      maxMilliseconds:
        deadline === Infinity
          ? undefined
          : Math.max(1, deadline - performance.now()),
      accepted: (x) => {
        const p = last;
        if (previous && leg < 8) {
          const dpdx = (p - previous.p) / (x - previous.x);
          if (Math.abs(dpdx) > STEEP) {
            dpDirection = Math.sign(p - previous.p);
            return "switch-chart";
          }
        }
        previous = { x, p };
        return undefined;
      },
    });
    points.push(...(leg ? trace.points.slice(1) : trace.points));
    evaluations += trace.evaluations;
    const end = points[points.length - 1];
    if (trace.reason !== "switch-chart") {
      const stalled = ["domain", "step-underflow", "time-limit", "step-limit"];
      const reason =
        stalled.includes(trace.reason) &&
        slopesMeet(eq, end.x, end.state[0], last, x0, values[0], start)
          ? "slopes-meet"
          : trace.reason;
      return { points, reason, evaluations };
    }
    // In p, until the curve turns back, levels out or leaves.
    const byP = traceInP(
      eq,
      { x: end.x, y: end.state[0], p: last },
      dpDirection,
      direction,
      target,
      opts,
      slopeLimit,
      deadline
    );
    points.push(...byP.points);
    evaluations += byP.evaluations;
    if (byP.reason !== "switch-chart")
      return { points, reason: byP.reason, evaluations };
    from = points[points.length - 1];
    last = byP.p;
  }
}

/** F_p at the end, against its size at the start: about zero. */
function slopesMeet(
  eq: Equation,
  x: number,
  y: number,
  p: number,
  x0: number,
  y0: number,
  p0: number
) {
  const fp = (x: number, y: number, p: number) => {
    const h = 1e-6 * (1 + Math.abs(p));
    return (eq.residual(x, [y], p + h) - eq.residual(x, [y], p - h)) / (2 * h);
  };
  const end = Math.abs(fp(x, y, p));
  const scale = Math.abs(fp(x0, y0, p0));
  return Number.isFinite(end) && end <= 1e-3 * Math.max(scale, 1e-6);
}

/**
 * x and y as functions of p: dx/dp = F_p / −(F_x + pF_y), dy/dp = p dx/dp,
 * by RK4, each step pulled back onto F = 0 by Newton in y.
 */
function traceInP(
  eq: Equation,
  at: { x: number; y: number; p: number },
  dpDirection: number,
  direction: number,
  target: number,
  opts: TraceOptions,
  slopeLimit: number,
  deadline: number
): {
  points: Point[];
  reason: Trace["reason"];
  evaluations: number;
  p: number;
} {
  let evaluations = 0;
  const F = (x: number, y: number, p: number) => {
    evaluations++;
    return eq.residual(x, [y], p);
  };
  // At a cusp F_p and F_x + pF_y vanish together, so their ratio is only as
  // good as each difference: 10⁻⁵ keeps rounding (~10⁻¹¹) and truncation
  // (~10⁻¹⁰) both small.
  const d = (g: (v: number) => number, v: number) => {
    const h = 1e-5 * (1 + Math.abs(v));
    return (g(v + h) - g(v - h)) / (2 * h);
  };
  /** dx/dp. */
  const q = (x: number, y: number, p: number) => {
    const fp = d((v) => F(x, y, v), p);
    const fx = d((v) => F(v, y, p), x);
    const fy = d((v) => F(x, v, p), y);
    const g = -(fx + p * fy);
    // Within ~1000 roundings of zero the quotient is noise, not dx/dp:
    // undefined, so a step that needs it there is not taken.
    return Math.abs(g) < 1e-8 ? NaN : fp / g;
  };
  const step = (x: number, y: number, p: number, dp: number) => {
    const k1 = q(x, y, p);
    const k2 = q(x + (dp / 2) * k1, y + (dp / 2) * p * k1, p + dp / 2);
    const k3 = q(
      x + (dp / 2) * k2,
      y + (dp / 2) * (p + dp / 2) * k2,
      p + dp / 2
    );
    const k4 = q(x + dp * k3, y + dp * (p + dp) * k3, p + dp);
    const p1 = p + dp;
    const x1 = x + (dp / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    let y1 = y + (dp / 6) * (p * k1 + 2 * (p + dp / 2) * (k2 + k3) + p1 * k4);
    for (let n = 0; n < 3; n++) {
      const r = F(x1, y1, p1);
      const fy = d((v) => F(x1, v, p1), y1);
      if (!Number.isFinite(r) || !fy) break;
      y1 -= r / fy;
    }
    return { x: x1, y: y1, p: p1 };
  };
  /** Moving in x the way the trace goes. */
  const forward = (x: number, y: number, p: number) =>
    Math.sign(q(x, y, p) * dpDirection) === direction;

  const points: Point[] = [];
  let { x, y, p } = at;
  const finish = (reason: Trace["reason"]) => ({
    points,
    reason,
    evaluations,
    p,
  });
  if (!dpDirection || !forward(x, y, p)) return finish("domain");
  for (let n = 0; n < 4000; n++) {
    if (performance.now() >= deadline) return finish("time-limit");
    const dxdp = q(x, y, p);
    if (!Number.isFinite(dxdp)) return finish("domain");
    if (Math.abs(dxdp) > 1 / GENTLE) return finish("switch-chart");
    const dp =
      dpDirection *
      Math.min(0.01 * (1 + Math.abs(p)), opts.maxStep / Math.abs(dxdp));
    // A step that moves x much further than dx/dp at its start says is one
    // whose differences went to noise, at or past the cusp: not taken.
    const sound = (t: { x: number; y: number }, dp: number) =>
      Number.isFinite(t.x) &&
      Number.isFinite(t.y) &&
      Math.abs(t.x - x) <= 3 * Math.abs(dp * dxdp) + 1e-12 * (1 + Math.abs(x));
    const next = step(x, y, p, dp);
    if (![next.x, next.y].every(Number.isFinite)) return finish("domain");
    if (!sound(next, dp) || !forward(next.x, next.y, next.p)) {
      // x turned back within this step: home in on where dx/dp = 0.
      let lo = 0;
      let hi = dp;
      for (let k = 0; k < 50; k++) {
        const mid = (lo + hi) / 2;
        const trial = step(x, y, p, mid);
        if (sound(trial, mid) && forward(trial.x, trial.y, trial.p)) lo = mid;
        else hi = mid;
      }
      const cusp = step(x, y, p, lo);
      points.push({ x: cusp.x, state: [cusp.y] });
      ({ p } = cusp);
      return finish("cusp");
    }
    if ((next.x - target) * direction >= 0) {
      points.push({ x: next.x, state: [next.y] });
      return finish("complete");
    }
    ({ x, y, p } = next);
    points.push({ x, state: [y] });
    if (Math.abs(p) > slopeLimit) return finish("vertical");
    if (Math.abs(y) > (opts.maxMagnitude ?? 1e8)) return finish("growth-limit");
  }
  return finish("step-limit");
}
