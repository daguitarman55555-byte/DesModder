/**
 * Systems in three variables, x′ = f, y′ = g, z′ = h, for the 3D calculator
 * (2026-12-04, from Rafael's "add the ODEs/PDEs on the 3D graphing
 * calculator"). The planar engine's ideas carried up one dimension:
 * trajectories with a direction of time, equilibria found by Newton and
 * classified by their three eigenvalues. Added: the largest Lyapunov
 * exponent, the number that says a system is chaotic. Lorenz's is 0.9056.
 *
 * Built first for the mock-up in docs/mockups/ode-3d, which imports this
 * file. Checked in system3.unit.test.ts against Lorenz's known equilibria,
 * eigenvalues and exponent.
 */
import { traceIVP } from "./integrator";

export type Vec3 = [number, number, number];

export interface System3 {
  names: [string, string, string];
  f: (x: number, y: number, z: number, t: number) => Vec3;
  autonomous: boolean;
}

export interface Box3 {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  zmin: number;
  zmax: number;
}

export interface TimePoint3 {
  t: number;
  x: number;
  y: number;
  z: number;
}

export interface Trajectory3 {
  forward: TimePoint3[];
  backward: TimePoint3[];
  forwardEnd: string;
  backwardEnd: string;
}

function sizeOf(b: Box3) {
  return Math.hypot(b.xmax - b.xmin, b.ymax - b.ymin, b.zmax - b.zmin);
}

/**
 * The trajectory through `start` at t0, forward for `duration` and back for
 * `past`, kept within the box grown by a box on every side. A chaotic
 * trajectory never closes, so the length drawn is a choice: `duration`.
 */
export function trajectory3(
  sys: System3,
  start: Vec3,
  t0: number,
  box: Box3,
  duration = 40,
  past = 5
): Trajectory3 {
  const w = [box.xmax - box.xmin, box.ymax - box.ymin, box.zmax - box.zmin];
  const lo = [box.xmin - w[0], box.ymin - w[1], box.zmin - w[2]];
  const hi = [box.xmax + w[0], box.ymax + w[1], box.zmax + w[2]];
  const run = (target: number) => {
    const trace = traceIVP(
      (t, [x, y, z]) => sys.f(x, y, z, t),
      t0,
      start,
      target,
      {
        rtol: 1e-9,
        atol: 1e-11 * sizeOf(box),
        // At most a 300th of the box per step's worth of drawing.
        maxStep: Math.max(1e-3, Math.abs(target - t0) / 2000),
        maxSteps: 40000,
        maxMilliseconds: 400,
        method: "explicit",
        guard: (_t, [x, y, z]) => [
          x - lo[0],
          hi[0] - x,
          y - lo[1],
          hi[1] - y,
          z - lo[2],
          hi[2] - z,
        ],
      }
    );
    return {
      points: trace.points.map((p) => ({
        t: p.x,
        x: p.state[0],
        y: p.state[1],
        z: p.state[2],
      })),
      reason: trace.reason,
    };
  };
  const fwd = run(t0 + duration);
  const bwd = past > 0 ? run(t0 - past) : { points: [], reason: "complete" };
  return {
    forward: fwd.points,
    backward: bwd.points,
    forwardEnd: fwd.reason,
    backwardEnd: bwd.reason,
  };
}

/** Points at equal steps of time, for a dot that moves at the true speed. */
export function atEqualTimes(points: TimePoint3[], dt: number): TimePoint3[] {
  if (!points.length) return [];
  const out: TimePoint3[] = [points[0]];
  const dir = points.length > 1 && points[1].t < points[0].t ? -1 : 1;
  let k = 1;
  for (let j = 1; ; j++) {
    const t = points[0].t + dir * j * dt;
    while (k < points.length && dir * points[k].t < dir * t) k++;
    if (k >= points.length) break;
    const a = points[k - 1];
    const b = points[k];
    const s = (t - a.t) / (b.t - a.t);
    out.push({
      t,
      x: a.x + s * (b.x - a.x),
      y: a.y + s * (b.y - a.y),
      z: a.z + s * (b.z - a.z),
    });
  }
  return out;
}

/** The Jacobian by central differences, row i = ∂f_i/∂(x, y, z). */
export function jacobian3(sys: System3, p: Vec3, t = 0): number[][] {
  const J = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let j = 0; j < 3; j++) {
    const h = 1e-6 * Math.max(1, Math.abs(p[j]));
    const a = [...p] as Vec3;
    const b = [...p] as Vec3;
    a[j] += h;
    b[j] -= h;
    const fa = sys.f(a[0], a[1], a[2], t);
    const fb = sys.f(b[0], b[1], b[2], t);
    for (let i = 0; i < 3; i++) J[i][j] = (fa[i] - fb[i]) / (2 * h);
  }
  return J;
}

export interface Complex {
  re: number;
  im: number;
}

/**
 * The three eigenvalues of a 3×3 matrix: roots of λ³ − T λ² + S λ − D,
 * one real root by bisection and Newton, the other two from the quadratic
 * left over. Sorted by real part, largest first.
 */
export function eigenvalues3(J: number[][]): Complex[] {
  const [[a, b, c], [d, e, f], [g, h, i]] = J;
  const T = a + e + i;
  const S = a * e - b * d + a * i - c * g + e * i - f * h;
  const D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const p = (x: number) => ((x - T) * x + S) * x - D;
  // A cubic is negative far left and positive far right.
  const bound = 1 + Math.max(Math.abs(T), Math.abs(S), Math.abs(D));
  let lo = -bound;
  let hi = bound;
  for (let k = 0; k < 200 && hi - lo > 1e-15 * bound; k++) {
    const mid = (lo + hi) / 2;
    if (p(mid) < 0) lo = mid;
    else hi = mid;
  }
  let r = (lo + hi) / 2;
  for (let k = 0; k < 3; k++) {
    const dp = (3 * r - 2 * T) * r + S;
    if (dp) r -= p(r) / dp;
  }
  // λ³ − T λ² + S λ − D = (λ − r)(λ² + B λ + C).
  const B = r - T;
  const C = D / r || S + B * r;
  const disc = B * B - 4 * C;
  const rest: Complex[] =
    disc >= 0
      ? [
          { re: (-B + Math.sqrt(disc)) / 2, im: 0 },
          { re: (-B - Math.sqrt(disc)) / 2, im: 0 },
        ]
      : [
          { re: -B / 2, im: Math.sqrt(-disc) / 2 },
          { re: -B / 2, im: -Math.sqrt(-disc) / 2 },
        ];
  return [{ re: r, im: 0 }, ...rest].sort((x, y) => y.re - x.re);
}

export interface Equilibrium3 {
  at: Vec3;
  eigenvalues: Complex[];
  /** In AP words: stable, unstable, or a saddle with so many ways in. */
  kind: string;
  eigen: string;
}

/** Equilibria in the box: Newton from a grid of starts, kept once each. */
export function equilibria3(sys: System3, box: Box3): Equilibrium3[] {
  if (!sys.autonomous) return [];
  const scale = sizeOf(box);
  const n = 6;
  const found: { at: Vec3; residual: number }[] = [];
  const lo = [box.xmin, box.ymin, box.zmin];
  const w = [box.xmax - box.xmin, box.ymax - box.ymin, box.zmax - box.zmin];
  // How fast the field moves things here, to say what "zero" is.
  let rate = 0;
  for (let i = 0; i < 27; i++) {
    const q = [0, 1, 2].map(
      (k) => lo[k] + (w[k] * (((i / 3 ** k) % 3 | 0) + 0.5)) / 3
    );
    const v = sys.f(q[0], q[1], q[2], 0);
    if (v.every(Number.isFinite)) rate = Math.max(rate, Math.hypot(...v));
  }
  const zero = 1e-10 * (rate || 1);
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++)
      for (let k = 0; k <= n; k++) {
        let p: Vec3 = [
          lo[0] + (w[0] * i) / n,
          lo[1] + (w[1] * j) / n,
          lo[2] + (w[2] * k) / n,
        ];
        for (let it = 0; it < 50; it++) {
          const v = sys.f(p[0], p[1], p[2], 0);
          if (!v.every(Number.isFinite) || Math.hypot(...v) < zero) break;
          const step = solve3(jacobian3(sys, p), v);
          if (!step) break;
          p = [p[0] - step[0], p[1] - step[1], p[2] - step[2]];
          if (p.some((c, m) => Math.abs(c - lo[m]) > 4 * w[m] + 1)) break;
        }
        const v = sys.f(p[0], p[1], p[2], 0);
        const residual = Math.hypot(...v);
        if (!(residual < 1e3 * zero)) continue;
        if (p.some((c, m) => c < lo[m] || c > lo[m] + w[m])) continue;
        found.push({ at: p, residual });
      }
  found.sort((a, b) => a.residual - b.residual);
  const kept: typeof found = [];
  for (const q of found)
    if (
      !kept.some(
        (r) =>
          Math.hypot(r.at[0] - q.at[0], r.at[1] - q.at[1], r.at[2] - q.at[2]) <
          1e-4 * scale
      )
    )
      kept.push(q);
  return kept.map(({ at }) => classify3(at, jacobian3(sys, at)));
}

/** J x = v by Cramer's rule; undefined when J is singular. */
function solve3(J: number[][], v: Vec3): Vec3 | undefined {
  const det = (m: number[][]) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const d = det(J);
  if (!Number.isFinite(d) || Math.abs(d) < 1e-300) return undefined;
  const col = (c: number) =>
    J.map((row, i) => row.map((x, j) => (j === c ? v[i] : x)));
  return [det(col(0)) / d, det(col(1)) / d, det(col(2)) / d];
}

function classify3(at: Vec3, J: number[][]): Equilibrium3 {
  const ev = eigenvalues3(J);
  const size = Math.max(1e-300, ...J.flat().map(Math.abs));
  const tiny = 1e-7 * size;
  const out = ev.filter((e) => e.re > tiny).length;
  const inward = ev.filter((e) => e.re < -tiny).length;
  const spiral = ev.some((e) => Math.abs(e.im) > tiny);
  const fmt = (x: number) => (Math.abs(x) < tiny ? "0" : x.toPrecision(4));
  const eigen = `λ = ${ev
    .filter((e) => e.im >= 0)
    .map((e) => (e.im > tiny ? `${fmt(e.re)} ± ${fmt(e.im)}i` : fmt(e.re)))
    .join(", ")}`;
  let kind: string;
  if (out + inward < 3) kind = "undecided by the linearisation";
  else if (!out) kind = spiral ? "stable spiral" : "stable node";
  else if (!inward) kind = spiral ? "unstable spiral" : "unstable node";
  else
    kind = `${spiral ? "spiral saddle" : "saddle"}: ${inward} ${inward === 1 ? "direction" : "directions"} in, ${out} out`;
  return { at, eigenvalues: ev, kind, eigen };
}

/**
 * The largest Lyapunov exponent, by Benettin's method: follow a trajectory
 * and a neighbour d0 away, put the neighbour back to d0 along the gap every
 * `every` time units, and average the log of the stretch. Positive means
 * nearby starts separate like e^{λt}: chaos. Zero for a cycle, negative
 * for a point that attracts.
 */
export function lyapunov(
  sys: System3,
  start: Vec3,
  transient = 20,
  span = 200,
  every = 0.5
): number {
  const step = (p: Vec3, t: number, dt: number): Vec3 | undefined => {
    const trace = traceIVP((s, [x, y, z]) => sys.f(x, y, z, s), t, p, t + dt, {
      rtol: 1e-10,
      atol: 1e-12,
      maxStep: dt,
      maxSteps: 100000,
      method: "explicit",
    });
    const last = trace.points.at(-1)!;
    return trace.reason === "complete" ? (last.state as Vec3) : undefined;
  };
  let p = step(start, 0, transient);
  if (!p) return NaN;
  const d0 = 1e-8 * Math.max(1, Math.hypot(...p));
  let q: Vec3 = [p[0] + d0, p[1], p[2]];
  let sum = 0;
  let t = transient;
  const n = Math.round(span / every);
  for (let k = 0; k < n; k++) {
    const p1 = step(p, t, every);
    const q1 = step(q, t, every);
    if (!p1 || !q1) return NaN;
    const gap: Vec3 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]];
    const d = Math.hypot(...gap);
    sum += Math.log(d / d0);
    q = [
      p1[0] + (gap[0] * d0) / d,
      p1[1] + (gap[1] * d0) / d,
      p1[2] + (gap[2] * d0) / d,
    ];
    p = p1;
    t += every;
  }
  return sum / (n * every);
}
