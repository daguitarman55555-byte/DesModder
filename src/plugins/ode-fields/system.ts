/**
 * Planar systems x′ = f(x, y, t), y′ = g(x, y, t): trajectories with a
 * direction of time, equilibria found and classified, and closed orbits found
 * and called attracting or repelling.
 *
 * Built first in the mock-up (docs/mockups/ode-systems), which measured it
 * against known answers: Van der Pol's cycle period 6.663287, Lotka–Volterra's
 * center at (γ/δ, α/β), the triple rings' alternating stability. The mock-up
 * now imports this file, so the two cannot drift apart.
 */
import { traceIVP } from "./integrator";

export type Vec = [number, number];

export interface PlanarSystem {
  /** The two state variables: horizontal, then vertical. */
  names: [string, string];
  f: (x: number, y: number, t: number) => Vec;
  /** Whether t appears: then the field changes with time. */
  autonomous: boolean;
}

export interface Bounds {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export interface TimePoint {
  t: number;
  x: number;
  y: number;
}

export interface Trajectory {
  /** Time-stamped points, forward in time from the start. */
  forward: TimePoint[];
  /** Backward in time from the start, in the order travelled. */
  backward: TimePoint[];
  forwardEnd: string;
  backwardEnd: string;
}

export interface Cycle {
  points: Vec[];
  period: number;
  /** In forward time. */
  stability: "attracting" | "repelling" | "semi-stable" | "neutral";
  /** Found as the forward or the backward limit of a trajectory, or on it. */
  found: "forward" | "backward" | "on it";
}

export interface Equilibrium {
  x: number;
  y: number;
  kind: string;
  /** What decided it: the linearisation, or numerical trajectories. */
  decidedBy: "linearisation" | "trajectories";
  eigen: string;
}

function boxOf(b: Bounds) {
  const w = b.right - b.left;
  const h = b.top - b.bottom;
  return { w, h, scale: Math.hypot(w, h) };
}

/** The Jacobian of the field at a point, by central differences. */
export function jacobian(sys: PlanarSystem, x: number, y: number, t = 0) {
  const dx = 1e-6 * (1 + Math.abs(x));
  const dy = 1e-6 * (1 + Math.abs(y));
  const [a1, b1] = sys.f(x + dx, y, t);
  const [a0, b0] = sys.f(x - dx, y, t);
  const [a3, b3] = sys.f(x, y + dy, t);
  const [a2, b2] = sys.f(x, y - dy, t);
  return [
    [(a1 - a0) / (2 * dx), (a3 - a2) / (2 * dy)],
    [(b1 - b0) / (2 * dx), (b3 - b2) / (2 * dy)],
  ];
}

/**
 * How fast the field changes things in this view, per unit time: the median
 * size of its Jacobian on a grid. It sets what counts as a degenerate
 * equilibrium: the clover's cubic origin has a Jacobian far below it.
 */
function rateOf(sys: PlanarSystem, b: Bounds) {
  const { w, h } = boxOf(b);
  const sizes: number[] = [];
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const J = jacobian(
        sys,
        b.left + (w * (i + 0.5)) / 8,
        b.bottom + (h * (j + 0.5)) / 8
      );
      const s = Math.hypot(J[0][0], J[0][1], J[1][0], J[1][1]);
      if (Number.isFinite(s)) sizes.push(s);
    }
  sizes.sort((p, q) => p - q);
  return sizes[Math.floor(sizes.length / 2)] || 1;
}

function integrate(
  sys: PlanarSystem,
  x0: number,
  y0: number,
  t0: number,
  duration: number,
  region: Bounds,
  maxStep: number,
  rtol: number
) {
  const trace = traceIVP(
    (t, [x, y]) => sys.f(x, y, t),
    t0,
    [x0, y0],
    t0 + duration,
    {
      rtol,
      atol: rtol * 1e-2,
      maxStep,
      maxSteps: 20000,
      // A backstop only: the step count is what bounds a trajectory, so the
      // same system draws the same curve on every machine.
      maxMilliseconds: 250,
      method: "explicit",
      // Leaving the traced region ends the trajectory, as for a single
      // ODE's curve.
      guard: (_t, [x, y]) => [
        x - region.left,
        region.right - x,
        y - region.bottom,
        region.top - y,
      ],
    }
  );
  return {
    points: trace.points.map((p) => ({
      t: p.x,
      x: p.state[0],
      y: p.state[1],
    })),
    reason: trace.reason,
  };
}

/**
 * The trajectory through (x0, y0) at time t0, forward and backward, within
 * `region`. `view` sets the step: a step is at most a 300th of the view's
 * diagonal per unit time.
 */
export function trajectory(
  sys: PlanarSystem,
  x0: number,
  y0: number,
  t0: number,
  view: Bounds,
  region: Bounds = view,
  rtol = 1e-9
): Trajectory {
  const { scale } = boxOf(view);
  // Bounded by 20 000 steps rather than by time: a fast vortex uses its steps
  // on turns, a slow field on reaching its cycle. A time set by the field's
  // median rate was too short where it is slow, as inside the clover.
  const duration = 60;
  const maxStep = scale / 300;
  const fwd = integrate(sys, x0, y0, t0, duration, region, maxStep, rtol);
  const bwd = integrate(sys, x0, y0, t0, -duration, region, maxStep, rtol);
  return {
    forward: fwd.points,
    backward: bwd.points,
    forwardEnd: fwd.reason,
    backwardEnd: bwd.reason,
  };
}

/**
 * Successive crossings of a section through `p` across the flow there, in the
 * flow's direction. Converging crossings mean the trajectory tends to a
 * closed orbit; their spacing in time is its period.
 */
export function crossings(
  points: TimePoint[],
  p: Vec,
  n: Vec,
  f?: PlanarSystem["f"]
) {
  const out: { t: number; at: Vec }[] = [];
  const side = (q: Vec) => (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1];
  for (let i = 1; i < points.length; i++) {
    const A = points[i - 1];
    const B = points[i];
    const a = side([A.x, A.y]);
    const c = side([B.x, B.y]);
    if (!(a < 0 && c >= 0)) continue;
    // Between two accepted points the curve is a cubic: Hermite, from the
    // ends and the field's velocity there. A straight chord across a sharp
    // bend of Van der Pol's orbit is off by 3e-4, which hid its convergence.
    const dt = B.t - A.t;
    const va = f ? f(A.x, A.y, A.t) : [(B.x - A.x) / dt, (B.y - A.y) / dt];
    const vb = f ? f(B.x, B.y, B.t) : va;
    const at = (s: number): Vec => {
      const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
      const h10 = s ** 3 - 2 * s ** 2 + s;
      const h01 = -2 * s ** 3 + 3 * s ** 2;
      const h11 = s ** 3 - s ** 2;
      return [
        h00 * A.x + h10 * dt * va[0] + h01 * B.x + h11 * dt * vb[0],
        h00 * A.y + h10 * dt * va[1] + h01 * B.y + h11 * dt * vb[1],
      ];
    };
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (side(at(mid)) < 0) lo = mid;
      else hi = mid;
    }
    const s = (lo + hi) / 2;
    out.push({ t: A.t + s * dt, at: at(s) });
  }
  return out;
}

/** A closed orbit near the end of a time-stamped curve, if it has reached one. */
export function closedOrbit(
  sys: PlanarSystem,
  points: TimePoint[],
  scale: number,
  sign: 1 | -1
): { points: Vec[]; period: number } | undefined {
  if (points.length < 50) return undefined;
  const end = points.at(-1)!;
  const v = sys.f(end.x, end.y, end.t).map((c) => sign * c) as Vec;
  const speed = Math.hypot(...v);
  if (!(speed > 1e-9)) return undefined;
  const n: Vec = [v[0] / speed, v[1] / speed];
  // Crossings within a short stretch of the section, so a far-off pass of a
  // spiral round the same line does not count. The points are in the order
  // of travel, forward or backward in time; the section's normal is the
  // direction of that travel.
  const near = crossings(points, [end.x, end.y], n, sys.f).filter(
    (c) => Math.hypot(c.at[0] - end.x, c.at[1] - end.y) < scale / 20
  );
  if (near.length < 3) return undefined;
  const [a, b, c] = near.slice(-3);
  const d1 = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]);
  const d2 = Math.hypot(c.at[0] - b.at[0], c.at[1] - b.at[1]);
  // Converged: the crossings agree, and stopped moving apart. Below a noise
  // floor the crossings are only interpolation error (about 5e-6 on Van der
  // Pol), which need not shrink.
  if (d2 > scale * 2e-4) return undefined;
  if (d2 > d1 * 1.01 && d2 > scale * 1e-5) return undefined;
  const period = Math.abs(c.t - b.t);
  const loop = points
    .filter((p) =>
      sign === 1 ? p.t >= b.t && p.t <= c.t : p.t <= b.t && p.t >= c.t
    )
    .map((p) => [p.x, p.y] as Vec);
  // A spiral into a focus also has converging crossings: onto the focus. A
  // closed orbit has a size.
  const xs = loop.map((p) => p[0]);
  const ys = loop.map((p) => p[1]);
  const extent = Math.hypot(
    Math.max(...xs) - Math.min(...xs),
    Math.max(...ys) - Math.min(...ys)
  );
  if (!(extent > scale * 5e-3)) return undefined;
  return { points: loop, period };
}

/** Whether nearby trajectories approach a closed orbit in forward time. */
function stabilityOf(
  sys: PlanarSystem,
  orbit: { points: Vec[]; period: number },
  scale: number
): Cycle["stability"] {
  const [[px, py]] = orbit.points;
  const v = sys.f(px, py, 0);
  const speed = Math.hypot(...v);
  const normal: Vec = [-v[1] / speed, v[0] / speed];
  const delta = scale * 2e-3;
  const fates = [-1, 1].map((side) => {
    const x0 = px + side * delta * normal[0];
    const y0 = py + side * delta * normal[1];
    // A few periods forward, then how far it is from the section point.
    const trace = traceIVP(
      (t, [x, y]) => sys.f(x, y, t),
      0,
      [x0, y0],
      4 * orbit.period,
      {
        rtol: 1e-10,
        atol: 1e-12,
        maxStep: orbit.period / 50,
        maxSteps: 20000,
        method: "explicit",
      }
    );
    const hits = crossings(
      trace.points.map((p) => ({ t: p.x, x: p.state[0], y: p.state[1] })),
      [px, py],
      [v[0] / speed, v[1] / speed],
      sys.f
    );
    const last = hits.at(-1);
    if (!last) return 1;
    return Math.hypot(last.at[0] - px, last.at[1] - py) / delta;
  });
  const shrinks = fates.map((r) => r < 0.9);
  const grows = fates.map((r) => r > 1.1);
  if (shrinks.every(Boolean)) return "attracting";
  if (grows.every(Boolean)) return "repelling";
  if (shrinks.some(Boolean) && grows.some(Boolean)) return "semi-stable";
  return "neutral";
}

/** The centre and outer reach of a loop, to tell cycles apart by position. */
function placeOf(p: Vec[]) {
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  return {
    mx: Math.max(...xs) + Math.min(...xs),
    my: Math.max(...ys) + Math.min(...ys),
    reach: Math.max(...p.map((q) => Math.hypot(q[0], q[1]))),
  };
}

/** Whether two loops are the same cycle, by position, not period. */
export function sameCycle(a: Vec[], b: Vec[], scale: number) {
  const p = placeOf(a);
  const q = placeOf(b);
  // Every ring of the triple-ring field has the period 2π/20, so the period
  // cannot tell them apart; where they are can.
  return (
    Math.hypot(p.mx - q.mx, p.my - q.my) < scale * 2e-3 &&
    Math.abs(p.reach - q.reach) < scale * 2e-3
  );
}

/** The closed orbits a trajectory is on, or tends to forward or backward. */
export function cyclesOf(
  sys: PlanarSystem,
  traj: Trajectory,
  view: Bounds
): Cycle[] {
  if (!sys.autonomous) return [];
  const { scale } = boxOf(view);
  const cycles: Cycle[] = [];
  const [start] = traj.forward;
  for (const [points, sign, found] of [
    [traj.forward, 1, "forward"],
    [traj.backward, -1, "backward"],
  ] as const) {
    const orbit = closedOrbit(sys, points, scale, sign);
    if (!orbit) continue;
    if (cycles.some((c) => sameCycle(c.points, orbit.points, scale))) continue;
    const startsOn =
      start !== undefined &&
      Math.hypot(orbit.points[0][0] - start.x, orbit.points[0][1] - start.y) <
        scale * 1e-4;
    cycles.push({
      ...orbit,
      stability: stabilityOf(sys, orbit, scale),
      found: startsOn ? "on it" : found,
    });
  }
  return cycles;
}

/** Equilibria in a region, found by Newton from a grid, and classified. */
export function equilibria(sys: PlanarSystem, b: Bounds): Equilibrium[] {
  if (!sys.autonomous) return [];
  const { w, h, scale } = boxOf(b);
  const rate = rateOf(sys, b);
  // Zero, relative to how fast the field moves things in this view.
  const zero = 1e-9 * rate * scale;
  const candidates: { x: number; y: number; residual: number }[] = [];
  const jac = (x: number, y: number) => jacobian(sys, x, y);
  const n = 16;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      let x = b.left + (w * i) / n;
      let y = b.bottom + (h * j) / n;
      let ok = false;
      for (let k = 0; k < 40; k++) {
        const [u, v] = sys.f(x, y, 0);
        if (!Number.isFinite(u) || !Number.isFinite(v)) break;
        if (Math.hypot(u, v) < zero * 1e-3) {
          ok = true;
          break;
        }
        const [[a, c], [d, e]] = jac(x, y);
        const det = a * e - c * d;
        if (!Number.isFinite(det) || det === 0) {
          // A degenerate Jacobian: fall back to a short gradient step on |f|².
          const gx = 2 * (u * a + v * d);
          const gy = 2 * (u * c + v * e);
          const g = Math.hypot(gx, gy);
          if (!g) break;
          x -= (gx / g) * Math.min(scale / 100, Math.hypot(u, v));
          y -= (gy / g) * Math.min(scale / 100, Math.hypot(u, v));
          continue;
        }
        x -= (e * u - c * v) / det;
        y -= (a * v - d * u) / det;
        if (Math.abs(x - b.left) > 3 * w || Math.abs(y - b.bottom) > 3 * h)
          break;
      }
      const [u, v] = sys.f(x, y, 0);
      const residual = Math.hypot(u, v);
      if (!ok) ok = residual < zero;
      if (!ok) continue;
      if (x < b.left || x > b.right || y < b.bottom || y > b.top) continue;
      candidates.push({ x, y, residual });
    }
  // Newton converges only linearly to a degenerate root, such as the
  // clover's cubic origin, and stops at many nearby points. Points closer
  // than a pixel or two are one equilibrium: the best of them is kept.
  candidates.sort((p, q) => p.residual - q.residual);
  const kept: typeof candidates = [];
  for (const p of candidates)
    if (!kept.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < scale * 2e-3))
      kept.push(p);
  return kept.map(({ x, y }) => ({
    x,
    y,
    ...classify(sys, x, y, jac(x, y), scale, rate),
  }));
}

function classify(
  sys: PlanarSystem,
  x: number,
  y: number,
  [[a, c], [d, e]]: number[][],
  scale: number,
  rate: number
): Omit<Equilibrium, "x" | "y"> {
  const tr = a + e;
  const det = a * e - c * d;
  const size = Math.max(
    Math.abs(a),
    Math.abs(c),
    Math.abs(d),
    Math.abs(e),
    1e-300
  );
  const disc = tr * tr - 4 * det;
  const fmt = (z: number) =>
    Math.abs(z) < 1e-9 * size ? "0" : z.toPrecision(3);
  const eigen =
    disc >= 0
      ? `λ = ${fmt((tr + Math.sqrt(disc)) / 2)}, ${fmt((tr - Math.sqrt(disc)) / 2)}`
      : `λ = ${fmt(tr / 2)} ± ${fmt(Math.sqrt(-disc) / 2)}i`;
  const tiny = 1e-7 * size;
  // Degenerate: a Jacobian far smaller than the field's typical one (the
  // clover's origin, where the field is cubic), or a singular one.
  const degenerate = size < 1e-3 * rate || Math.abs(det) < tiny * size;
  if (!degenerate && det < 0)
    return { kind: "saddle", decidedBy: "linearisation", eigen };
  if (!degenerate && Math.abs(tr) > tiny) {
    const stable = tr < 0;
    const kind = disc < 0 ? "spiral" : "node";
    return {
      kind: `${stable ? "stable" : "unstable"} ${kind}`,
      decidedBy: "linearisation",
      eigen,
    };
  }
  // A linear center or a degenerate point: the linearisation cannot decide.
  // Trajectories started round it can. A degenerate point moves its
  // neighbours slowly: the clover's origin is cubic, so a probe 0.3% of the
  // view away barely moves in any sensible time. Probes start 1% away and may
  // run long; the step count bounds them.
  const r = scale * 1e-2;
  const fates: number[] = [];
  let turns = 0;
  for (let k = 0; k < 8; k++) {
    const angle = (k * Math.PI) / 4 + 0.1;
    const x0 = x + r * Math.cos(angle);
    const y0 = y + r * Math.sin(angle);
    const trace = traceIVP((t, [p, q]) => sys.f(p, q, t), 0, [x0, y0], 1e5, {
      rtol: 1e-10,
      atol: 1e-14,
      maxStep: Infinity,
      maxSteps: 4000,
      method: "explicit",
      guard: (_t, [p, q]) => [10 * r - Math.hypot(p - x, q - y)],
    });
    const last = trace.points.at(-1)!;
    fates.push(Math.hypot(last.state[0] - x, last.state[1] - y) / r);
    let angleTravelled = 0;
    for (let i = 1; i < trace.points.length; i++) {
      const p0 = trace.points[i - 1].state;
      const p1 = trace.points[i].state;
      let dθ =
        Math.atan2(p1[1] - y, p1[0] - x) - Math.atan2(p0[1] - y, p0[0] - x);
      while (dθ > Math.PI) dθ -= 2 * Math.PI;
      while (dθ < -Math.PI) dθ += 2 * Math.PI;
      angleTravelled += dθ;
    }
    turns = Math.max(turns, Math.abs(angleTravelled) / (2 * Math.PI));
  }
  const away = fates.filter((f) => f > 2).length;
  const toward = fates.filter((f) => f < 0.5).length;
  const circling = turns > 2;
  let kind: string;
  if (away === 8)
    kind = circling ? "unstable spiral (weak)" : "repelling (degenerate)";
  else if (toward === 8)
    kind = circling ? "stable spiral (weak)" : "attracting (degenerate)";
  else if (!away && !toward && circling) kind = "center";
  else if (away && toward) kind = "degenerate saddle-like";
  else kind = "undecided";
  return { kind, decidedBy: "trajectories", eigen };
}
