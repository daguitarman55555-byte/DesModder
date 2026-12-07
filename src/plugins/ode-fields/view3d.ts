/**
 * ODE and PDE rows on the 3D calculator, drawn as rows Desmos itself draws
 * (desmos3d.ts), so they turn, hide behind each other and keep the row's
 * colour:
 * - y″ = f(x, y, y′): the true direction field of a second-order equation,
 *   arrows (1, y′, y″) in (x, y, z = y′), and each start's solution as a
 *   tube through it. Rafael picked it from the mock-up (2026-12-05).
 * - an evolution PDE such as ∂T/∂t = ∇²T: the surface z = T(x, t), with x
 *   across and t along y, coloured by T.
 * - a first-order PDE: each characteristic lifted to the height of the u it
 *   carries, so the curves trace the solution surface.
 */
import type { Config } from "../../../text-mode-core";
import {
  BANDS,
  arrows,
  bandedSurface,
  curve,
  gridTriangles,
  type Row3D,
  type Vec3,
} from "./desmos3d";
import type { Equation } from "./equation";
import {
  componentOf,
  domainOf,
  extendRun,
  profileAt,
  sampleProfile,
  startRun,
  systemDomains,
  type Evolution,
  type EvolutionData,
  type Run,
} from "./pde";
import { solve, type Data, type PDE } from "./characteristics";

/**
 * A row that is one of a system's: every member's equation and data, which
 * one this row draws, and runs shared by the members within one draw.
 */
export interface Member {
  evs: Evolution[];
  datas: EvolutionData[];
  c: number;
  runs: Map<string, Run>;
}

/** The run for these rows, one per system and range within a draw. */
function runFor(
  ev: Evolution,
  data: EvolutionData,
  member: Member | undefined,
  fallback: { x: [number, number]; y: [number, number] },
  to: number,
  every: number,
  budget: { steps: number; ms: number }
) {
  const evs = member?.evs ?? [ev];
  const datas = member?.datas ?? [data];
  const domains = member
    ? systemDomains(datas, ev.dims, fallback)
    : [domainOf(data, ev.dims, fallback)];
  const key = JSON.stringify([evs.map((e) => e.latex), fallback, to, every]);
  let run = member?.runs.get(key);
  if (!run) {
    run = startRun(evs, datas, domains, every);
    const steady = ev.timeOrder === 0;
    for (let k = 0; k < budget.steps && !run.stopped; k++) {
      if (steady ? run.settled : run.t >= to) break;
      extendRun(evs, run, domains, to, budget.ms);
    }
    member?.runs.set(key, run);
  }
  return { run, domain: domains[member?.c ?? 0] };
}

export interface Box {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

const inside = (b: Box, [x, y, z]: Vec3, slack = 0) => {
  const s = (r: [number, number]) => slack * (r[1] - r[0]);
  return (
    x >= b.x[0] - s(b.x) &&
    x <= b.x[1] + s(b.x) &&
    y >= b.y[0] - s(b.y) &&
    y <= b.y[1] + s(b.y) &&
    z >= b.z[0] - s(b.z) &&
    z <= b.z[1] + s(b.z)
  );
};

/** Runs of consecutive points inside the box, each a piece of tube. */
function pieces(points: Vec3[], box: Box): Vec3[][] {
  const out: Vec3[][] = [];
  let run: Vec3[] = [];
  for (const p of points) {
    if (p.every(Number.isFinite) && inside(box, p)) run.push(p);
    else if (run.length) {
      if (run.length > 1) out.push(run);
      run = [];
    }
  }
  if (run.length > 1) out.push(run);
  return out;
}

/** y″ where the equation gives one value of it, else NaN. */
const second = (eq: Equation, x: number, y: number, v: number) => {
  const roots = eq.sample(x, [y, v]).values;
  return roots.length === 1 ? roots[0] : NaN;
};

/** The solution through (x₀, y₀, y′₀), both ways, by classical RK4. */
function solution(eq: Equation, x0: number, y0: number, v0: number, box: Box) {
  const steps = 600;
  const h = (box.x[1] - box.x[0]) / steps;
  const f = (x: number, [y, v]: number[]) => [v, second(eq, x, y, v)];
  const walk = (dir: number) => {
    const pts: Vec3[] = [];
    let x = x0;
    let s = [y0, v0];
    for (let k = 0; k <= steps * 1.2; k++) {
      pts.push([x, s[0], s[1]]);
      if (!inside(box, [x, s[0], s[1]], 0.5)) break;
      const d = dir * h;
      const k1 = f(x, s);
      const k2 = f(
        x + d / 2,
        s.map((v, i) => v + (d / 2) * k1[i])
      );
      const k3 = f(
        x + d / 2,
        s.map((v, i) => v + (d / 2) * k2[i])
      );
      const k4 = f(
        x + d,
        s.map((v, i) => v + d * k3[i])
      );
      s = s.map(
        (v, i) => v + (d / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
      );
      x += d;
      if (!s.every(Number.isFinite)) break;
    }
    return pts;
  };
  return [...walk(-1).reverse(), ...walk(1).slice(1)];
}

/** Arrows (1, y′, y″) on a 7 × 7 × 7 grid, and a tube per start. */
export function secondOrder3D(
  key: string,
  eq: Equation,
  starts: { at: number; values: number[] }[],
  color: string,
  box: Box
): Row3D[] {
  const n = 7;
  const span = [box.x, box.y, box.z].map((r) => r[1] - r[0]);
  const from: Vec3[] = [];
  const to: Vec3[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      for (let k = 0; k < n; k++) {
        const p: Vec3 = [
          box.x[0] + ((i + 0.5) / n) * span[0],
          box.y[0] + ((j + 0.5) / n) * span[1],
          box.z[0] + ((k + 0.5) / n) * span[2],
        ];
        const d = [1, p[2], second(eq, p[0], p[1], p[2])];
        // The direction in the box's own proportions, so every arrow is as
        // long on screen whatever the axes' scales.
        const u = d.map((c, m) => c / span[m]);
        const m = Math.hypot(...u);
        if (!(m > 0) || !Number.isFinite(m)) continue;
        const L = 0.6 / n;
        from.push(p);
        to.push(
          p.map((c, a) => c + (u[a] / m) * L * span[a]) as unknown as Vec3
        );
      }
  const rows = arrows(`${key}f`, from, to, { color, width: 2, opacity: 0.75 });
  starts.forEach((s, i) => {
    const pts = solution(eq, s.at, s.values[0], s.values[1], box);
    pieces(pts, box).forEach((piece, j) =>
      rows.push(...curve(`${key}s${i}p${j}`, piece, { color, width: 5 }))
    );
  });
  return rows;
}

/** The surface z = u(x, t) over the box's x range and t from 0 to its y top. */
export function evolution3D(
  key: string,
  ev: Evolution,
  data: EvolutionData,
  color: string,
  box: Box,
  slider?: number,
  member?: Member
): { rows: Row3D[]; note: string } {
  if (ev.dims === 2) return plane3D(key, ev, data, box, slider, member);
  const wide = box.x[1] - box.x[0];
  const top = box.y[1] > 0 ? box.y[1] : 5;
  const { run, domain } = runFor(
    ev,
    data,
    member,
    { x: [box.x[0] - wide, box.x[1] + wide], y: [0, 0] },
    top,
    top / 64,
    { steps: 40, ms: 100 }
  );
  const c = member?.c ?? 0;
  const tMax = Math.min(top, run.t);
  const columns = 61;
  const rowsN = 41;
  const x0 = Math.max(domain.x[0], box.x[0]);
  const x1 = Math.min(domain.x[1], box.x[1]);
  const valueAt = (x: number, t: number) => {
    const profile = profileAt(run, t);
    return profile ? sampleProfile(run, componentOf(run, profile, c), x) : NaN;
  };
  const { tris, values } = gridTriangles(columns, rowsN, (i, j) => {
    const x = x0 + ((x1 - x0) * i) / (columns - 1);
    const t =
      Math.max(0, box.y[0]) +
      ((tMax - Math.max(0, box.y[0])) * j) / (rowsN - 1);
    const u = valueAt(x, t);
    return Number.isFinite(u) ? [x, t, u] : undefined;
  });
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values)
    if (Number.isFinite(v)) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  const rows = bandedSurface(`${key}u`, tris, values, lo, hi, BANDS);
  // The t slider's time as a tube across the surface.
  if (slider !== undefined && slider >= 0 && slider <= tMax) {
    const pts: Vec3[] = Array.from({ length: 121 }, (_, i) => {
      const x = x0 + ((x1 - x0) * i) / 120;
      return [x, slider, valueAt(x, slider)];
    });
    rows.push(...curve(`${key}t`, pts, { color, width: 5 }));
  }
  const note = run.stopped
    ? `stopped at t = ${Number(run.stopped.t.toPrecision(4))}: ${run.stopped.reason}`
    : `surface ${ev.unknown}(x, t) for 0 ≤ t ≤ ${Number(tMax.toPrecision(4))}, t along y`;
  return { rows, note };
}

/**
 * A PDE in x and y: the surface z = u(x, y), at the t slider's time for an
 * evolution, or the settled solution of a steady equation.
 */
function plane3D(
  key: string,
  ev: Evolution,
  data: EvolutionData,
  box: Box,
  slider?: number,
  member?: Member
): { rows: Row3D[]; note: string } {
  const steady = ev.timeOrder === 0;
  const t = steady ? 0 : Math.max(0, slider ?? 0);
  const { run, domain } = runFor(
    ev,
    data,
    member,
    { x: box.x, y: box.y },
    t,
    steady ? 0 : Math.max(t, 1e-9) / 64,
    { steps: 60, ms: 100 }
  );
  const reached = steady ? 0 : Math.min(t, run.t);
  const profile = componentOf(
    run,
    profileAt(run, reached) ?? run.snapshots[0],
    member?.c ?? 0
  );
  const n = 49;
  const [x0, x1] = [
    Math.max(domain.x[0], box.x[0]),
    Math.min(domain.x[1], box.x[1]),
  ];
  const [y0, y1] = [
    Math.max(domain.y![0], box.y[0]),
    Math.min(domain.y![1], box.y[1]),
  ];
  const { tris, values } = gridTriangles(n, n, (i, j) => {
    const x = x0 + ((x1 - x0) * i) / (n - 1);
    const y = y0 + ((y1 - y0) * j) / (n - 1);
    const u = sampleProfile(run, profile, x, y);
    return Number.isFinite(u) ? [x, y, u] : undefined;
  });
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values)
    if (Number.isFinite(v)) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  const rows = bandedSurface(`${key}u`, tris, values, lo, hi, BANDS);
  const note = run.stopped
    ? `stopped: ${run.stopped.reason}`
    : steady
      ? `surface ${ev.unknown}(x, y)${run.settled ? "" : ", still relaxing"}`
      : `surface ${ev.unknown}(x, y, ${Number(reached.toPrecision(4))})${slider === undefined ? "; add a t slider to move in time" : ""}`;
  return { rows, note };
}

/** Every third characteristic, at the height of the u it carries. */
export function characteristics3D(
  key: string,
  pde: PDE,
  data: Data,
  box: Box
): Row3D[] {
  const sol = solve(pde, data, {
    left: box.x[0],
    right: box.x[1],
    bottom: box.y[0],
    top: box.y[1],
  });
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of sol.chars)
    for (const p of c.points)
      if (Number.isFinite(p.u)) {
        lo = Math.min(lo, p.u);
        hi = Math.max(hi, p.u);
      }
  const rows: Row3D[] = [];
  sol.chars.forEach((c, i) => {
    if (i % 3) return;
    const u = c.points[c.origin]?.u ?? NaN;
    const band = Math.min(
      BANDS.length - 1,
      Math.max(0, Math.floor(((u - lo) / (hi - lo || 1)) * BANDS.length))
    );
    const pts = c.points.map((p) => [p.h, p.v, p.u] as Vec3);
    pieces(pts, box).forEach((piece, j) =>
      rows.push(
        ...curve(`${key}c${i}p${j}`, piece, {
          color: Number.isFinite(band) ? BANDS[band] : "#888888",
          width: 3,
        })
      )
    );
  });
  return rows;
}

export type { Config };
