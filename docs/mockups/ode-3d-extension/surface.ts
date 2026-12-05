/**
 * Smooth surfaces for the PDE pictures.
 *
 * The shock solution is smooth except across its shocks, so it is built as
 * a sheet per smooth piece, cut exactly at the shocks, with a separate cliff
 * wall at each shock whose top and bottom are the pieces' own edges. A fixed
 * grid with the cells across a shock dropped, the first version, left a
 * staircase of notches next to the cliff.
 *
 * Every vertex carries its value u, so colour can be blended across a
 * triangle, and a normal averaged over the triangles around it, so the sheet
 * is shaded as a curved surface rather than as facets.
 */
export type P3 = [number, number, number];
export type Tri = [P3, P3, P3];

/** A shock in one time row: where, and the values just left and right. */
export interface Cut {
  h: number;
  left: number;
  right: number;
}

export interface ShockSource {
  /** u at each h on the time row v, the entropy solution's own values. */
  profile: (v: number, hs: number[]) => { u: number[] };
  shocksAt: (v: number, hs: number[]) => Cut[];
}

/**
 * Triangles joining two rows of points, each running left to right. They
 * are advanced by their position along their own row, so rows whose ends
 * move, like a sheet between two moving shocks, still join cell for cell.
 */
export function zip(a: P3[], b: P3[]): Tri[] {
  if (a.length < 1 || b.length < 1 || a.length + b.length < 3) return [];
  const along = (row: P3[]) => {
    const lo = row[0][0];
    const span = row[row.length - 1][0] - lo;
    return row.map((p, i) =>
      span > 0 ? (p[0] - lo) / span : i / Math.max(1, row.length - 1)
    );
  };
  const sa = along(a);
  const sb = along(b);
  const out: Tri[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length - 1 || j < b.length - 1) {
    const stepA =
      j === b.length - 1 || (i < a.length - 1 && sa[i + 1] <= sb[j + 1]);
    if (stepA) {
      out.push([a[i], b[j], a[i + 1]]);
      i++;
    } else {
      out.push([a[i], b[j], b[j + 1]]);
      j++;
    }
  }
  return out;
}

/** Shocks of one row matched to the next: index pairs, by nearest place. */
function match(a: Cut[], b: Cut[], tolerance: number): [number, number][] {
  const pairs: [number, number][] = [];
  const used = new Set<number>();
  a.forEach((c, i) => {
    let best = -1;
    for (let k = 0; k < b.length; k++)
      if (
        !used.has(k) &&
        Math.abs(b[k].h - c.h) < tolerance &&
        (best < 0 || Math.abs(b[k].h - c.h) < Math.abs(b[best].h - c.h))
      )
        best = k;
    if (best >= 0) {
      used.add(best);
      pairs.push([i, best]);
    }
  });
  return pairs;
}

/**
 * The entropy solution over `levels` × the view, as smooth sheets between
 * shocks and cliff walls at them. `columns` points cross the whole view; a
 * piece gets its share by width, at least two.
 */
export function shockSurface(
  ent: ShockSource,
  left: number,
  right: number,
  levels: number[],
  columns: number
): { sheets: Tri[]; walls: Tri[] } {
  const width = right - left;
  const sheets: Tri[] = [];
  const walls: Tri[] = [];
  const cutsAt = levels.map((v) =>
    [...ent.shocksAt(v, gridOf(left, right, columns))].sort((p, q) => p.h - q.h)
  );
  const valueAt = (v: number, h: number) => ent.profile(v, [h]).u[0];
  // The height range, so steepness is judged as the box shows it.
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of [levels[0], levels[levels.length - 1]])
    for (const u of ent.profile(v, gridOf(left, right, 2 * columns)).u)
      if (Number.isFinite(u)) {
        lo = Math.min(lo, u);
        hi = Math.max(hi, u);
      }
  const height = hi - lo > 0 ? hi - lo : 1;
  // A row of points across [a, b] on level v, with the ends set to the
  // one-sided values at the shocks that bound the piece.
  const row = (v: number, a: number, b: number, ua?: number, ub?: number) => {
    const m = Math.max(2, Math.ceil((columns * (b - a)) / width) + 1);
    const hs = spacedByArc(v, a, b, m);
    // Exactly the cut's place, not a + (b − a) rounded: the wall's edge must
    // be the very same point, or the cliff shows hairline cracks.
    hs[0] = a;
    hs[m - 1] = b;
    const { u } = ent.profile(v, hs);
    if (ua !== undefined) u[0] = ua;
    if (ub !== undefined) u[m - 1] = ub;
    return hs.map((h, i): P3 => [h, v, u[i]]);
  };
  // m places across [a, b], half spread evenly and half by the profile's
  // length as the box shows it: where the sheet is steep the points crowd,
  // so its triangles stay small there. A triangle of one colour (Desmos's
  // own rows) over a steep flank otherwise shows a sawtooth of colour.
  function spacedByArc(v: number, a: number, b: number, m: number) {
    const n = 4 * (m - 1) + 1;
    const fine = gridOf(a, b, n);
    const { u } = ent.profile(v, fine);
    const along = [0];
    for (let i = 1; i < n; i++) {
      const dx = (fine[i] - fine[i - 1]) / width;
      const du = Number.isFinite(u[i] - u[i - 1])
        ? (u[i] - u[i - 1]) / height
        : 0;
      along.push(along[i - 1] + 0.5 * dx + 0.5 * Math.hypot(dx, du));
    }
    const total = along[n - 1];
    const hs: number[] = [];
    let i = 1;
    for (let j = 0; j < m; j++) {
      const s = (total * j) / (m - 1);
      while (i < n - 1 && along[i] < s) i++;
      const f = (s - along[i - 1]) / (along[i] - along[i - 1] || 1);
      hs.push(
        fine[i - 1] + (fine[i] - fine[i - 1]) * Math.min(1, Math.max(0, f))
      );
    }
    return hs;
  }
  for (let k = 0; k + 1 < levels.length; k++) {
    const v0 = levels[k];
    const v1 = levels[k + 1];
    const tolerance = Math.max((4 * width) / columns, 0.25 * (v1 - v0) * 4);
    const c0 = cutsAt[k];
    const c1 = cutsAt[k + 1];
    const pairs = match(c0, c1, tolerance);
    // Both rows get one list of cuts, in the same order. A shock born
    // between them, or gone, gets a cut of no height on the other row: on
    // the row before its birth, the solution is continuous there.
    const both: { a: Cut; b: Cut }[] = pairs.map(([i, j]) => ({
      a: c0[i],
      b: c1[j],
    }));
    c1.forEach((c, j) => {
      if (pairs.some((p) => p[1] === j)) return;
      // A jump in the data has no shock on the data row itself, but has one
      // just above it: start from there, with its own values.
      const [early] = ent
        .shocksAt(v0 + 1e-7 * (v1 - v0), gridOf(left, right, columns))
        .filter((s) => Math.abs(s.h - c.h) < tolerance)
        .sort((p, q) => Math.abs(p.h - c.h) - Math.abs(q.h - c.h));
      if (early) {
        both.push({ a: early, b: c });
        return;
      }
      const u = valueAt(v0, c.h);
      both.push({ a: { h: c.h, left: u, right: u }, b: c });
    });
    c0.forEach((c, i) => {
      if (pairs.some((p) => p[0] === i)) return;
      // Gone by the next row, merged into a neighbour: end it on that
      // row's nearest shock, or where it was, with no jump.
      const near = [...c1].sort(
        (p, q) => Math.abs(p.h - c.h) - Math.abs(q.h - c.h)
      )[0];
      const h = near && Math.abs(near.h - c.h) < 2 * tolerance ? near.h : c.h;
      const u = valueAt(v1, h);
      both.push({ a: c, b: { h, left: u, right: u } });
    });
    both.sort((p, q) => p.a.h + p.b.h - (q.a.h + q.b.h));
    // The sheets between consecutive cuts.
    for (let p = 0; p <= both.length; p++) {
      const lo = p > 0 ? both[p - 1] : undefined;
      const hi = p < both.length ? both[p] : undefined;
      const r0 = row(
        v0,
        lo ? lo.a.h : left,
        hi ? hi.a.h : right,
        lo?.a.right,
        hi?.a.left
      );
      const r1 = row(
        v1,
        lo ? lo.b.h : left,
        hi ? hi.b.h : right,
        lo?.b.right,
        hi?.b.left
      );
      sheets.push(...zip(r0, r1));
    }
    // The walls: from each cut's left value to its right, row to row, in
    // WALL_STRIPS strips. One quad of two triangles, one with two top
    // corners and one with two bottom, shows as stripes where a triangle
    // takes one colour (Desmos's own rows); strips keep each close to one
    // height. The ends are the cut's own values, exactly.
    for (const { a, b } of both) {
      const at = (c: Cut, v: number, f: number): P3 => [
        c.h,
        v,
        f === 0 ? c.left : f === 1 ? c.right : c.left + (c.right - c.left) * f,
      ];
      for (let s = 0; s < WALL_STRIPS; s++) {
        const f0 = s / WALL_STRIPS;
        const f1 = (s + 1) / WALL_STRIPS;
        const A = at(a, v0, f0);
        const B = at(a, v0, f1);
        const C = at(b, v1, f1);
        const D = at(b, v1, f0);
        walls.push([A, B, C], [A, C, D]);
      }
    }
  }
  return { sheets, walls };
}

/**
 * The solution of a conservation law u_t + f(u)_x = 0 as a parametric
 * surface Desmos draws itself, smoothly: the characteristic from s carries
 * u = g(s) at speed c = f'(g(s)), so (s + c(s)τ, t0 + τ, g(s)) for τ from 0
 * to T(s), where T(s) is how long it lives before it runs into a shock (in
 * shock mode), or the whole time span (the fold). Desmos gets g, c and T
 * sampled at evenly spaced s and interpolates between them.
 */
export interface CharacteristicSurface {
  s0: number;
  ds: number;
  g: number[];
  c: number[];
  T: number[];
  t0: number;
}

export interface CharacteristicSource extends ShockSource {
  g: (s: number) => number;
  speed: (u: number) => number;
}

/**
 * The surface, or undefined where it cannot be the solution: data with a
 * jump that opens a fan (a rarefaction comes from one point, which no
 * characteristic from the data reaches), or values that do not agree with
 * the entropy solution at sampled places.
 */
export function characteristicSurface(
  src: CharacteristicSource,
  left: number,
  right: number,
  t0: number,
  top: number,
  shock: boolean,
  samples = 600,
  steps = 100
): CharacteristicSurface | undefined {
  const width = right - left;
  const span = top - t0;
  if (!(width > 0 && span > 0)) return undefined;
  // Characteristics from outside the view can come into it.
  let fastest = 0;
  for (const s of gridOf(left, right, 200)) {
    const c = src.speed(src.g(s));
    if (Number.isFinite(c)) fastest = Math.max(fastest, Math.abs(c));
  }
  const reach = Math.min(3 * width, fastest * span);
  const s0 = left - reach;
  const ds = (width + 2 * reach) / (samples - 1);
  const s = Array.from({ length: samples }, (_, i) => s0 + i * ds);
  const g = s.map(src.g);
  const c = g.map(src.speed);
  if (![...g, ...c].every(Number.isFinite)) return undefined;
  const T = s.map(() => span);
  if (!shock) return { s0, ds, g, c, T, t0 };
  let lo = Infinity;
  let hi = -Infinity;
  for (const u of g) {
    lo = Math.min(lo, u);
    hi = Math.max(hi, u);
  }
  const height = hi - lo > 0 ? hi - lo : 1;
  // A jump whose right side is faster opens a fan: not this surface.
  for (let i = 0; i + 1 < samples; i++)
    if (Math.abs(g[i + 1] - g[i]) > 0.1 * height && c[i + 1] > c[i] + 1e-9)
      return undefined;
  const tolerance = 1e-3 * height;
  const grid = gridOf(left, right, 400);
  const xAt = (i: number, t: number) => s[i] + c[i] * (t - t0);
  const nearest = (cuts: Cut[], x: number) =>
    cuts.reduce<Cut | undefined>(
      (best, k) =>
        !best || Math.abs(k.h - x) < Math.abs(best.h - x) ? k : best,
      undefined
    );
  const live = new Set(s.map((_, i) => i));
  let tp = t0;
  let cutsBefore = src.shocksAt(t0 + 1e-7 * span, grid);
  for (let k = 1; k <= steps && live.size; k++) {
    const t = t0 + (span * k) / steps;
    // The live characteristics in view, left to right, against the
    // entropy solution's own value there.
    const here = [...live]
      .filter((i) => {
        const x = xAt(i, t);
        return x >= left && x <= right;
      })
      .sort((a, b) => xAt(a, t) - xAt(b, t));
    if (!here.length) {
      tp = t;
      continue;
    }
    const { u } = src.profile(
      t,
      here.map((i) => xAt(i, t))
    );
    const cuts = src.shocksAt(t, grid);
    here.forEach((i, j) => {
      if (Math.abs(u[j] - g[i]) <= tolerance) return;
      live.delete(i);
      // Where it met the shock: the shock nearest it, moving straight
      // between the two times, against the characteristic's own line.
      const a = nearest(cutsBefore, xAt(i, tp));
      const b = nearest(cuts, xAt(i, t));
      let end = (tp + t) / 2;
      if (a && b) {
        const gapBefore = xAt(i, tp) - a.h;
        const gapAfter = xAt(i, t) - b.h;
        if (gapBefore !== gapAfter) {
          const f = gapBefore / (gapBefore - gapAfter);
          if (f >= 0 && f <= 1) end = tp + (t - tp) * f;
        }
      }
      T[i] = end - t0;
    });
    tp = t;
    cutsBefore = cuts;
  }
  // Check between the steps: inside its life, every characteristic carries
  // the entropy solution's value.
  let checked = 0;
  let wrong = 0;
  for (let i = 0; i < samples; i += 7)
    for (const f of [0.3, 0.6, 0.9]) {
      const t = t0 + T[i] * f;
      const x = xAt(i, t);
      if (x < left || x > right || T[i] <= 0) continue;
      checked++;
      if (Math.abs(src.profile(t, [x]).u[0] - g[i]) > 5 * tolerance) wrong++;
    }
  if (checked && wrong / checked > 0.02) return undefined;
  return { s0, ds, g, c, T, t0 };
}

/** Strips per cliff wall, top to bottom. */
export const WALL_STRIPS = 16;

function gridOf(left: number, right: number, n: number) {
  return Array.from(
    { length: n },
    (_, i) => left + ((right - left) * i) / (n - 1)
  );
}

/**
 * Per-vertex normals for triangles, flattened in the triangles' order
 * (three normals per triangle), averaged over every triangle sharing a
 * vertex's position. Computed with each axis divided by `scale`, the box's
 * size along it, so the shading follows the shape as the box shows it.
 */
export function vertexNormals(tris: Tri[], scale: P3): number[] {
  const key = (p: P3) =>
    `${p[0].toPrecision(9)},${p[1].toPrecision(9)},${p[2].toPrecision(9)}`;
  const sum = new Map<string, P3>();
  const faces = tris.map(([a, b, c]) => {
    const s = (p: P3) => p.map((x, i) => x / scale[i]) as P3;
    const [p, q, r] = [s(a), s(b), s(c)];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    // Area-weighted: the cross product's length is twice the area.
    const n: P3 = [
      u[1] * w[2] - u[2] * w[1],
      u[2] * w[0] - u[0] * w[2],
      u[0] * w[1] - u[1] * w[0],
    ];
    // Facing up, so neighbours wound either way add rather than cancel.
    if (n[2] < 0) for (let i = 0; i < 3; i++) n[i] = -n[i];
    return n;
  });
  tris.forEach((t, f) => {
    for (const p of t) {
      const k = key(p);
      const s = sum.get(k) ?? [0, 0, 0];
      sum.set(k, [s[0] + faces[f][0], s[1] + faces[f][1], s[2] + faces[f][2]]);
    }
  });
  const out: number[] = [];
  for (const t of tris)
    for (const p of t) {
      const n = sum.get(key(p))!;
      const len = Math.hypot(...n) || 1;
      out.push(n[0] / len, n[1] / len, n[2] / len);
    }
  return out;
}

/** The colour map, low to high, as the 2D colour-by-u uses. */
export const COLOR_STOPS: P3[] = [
  "#3b4cc0",
  "#4f69d9",
  "#6788ee",
  "#84a7fc",
  "#a3c2fe",
  "#c0d4f5",
  "#dddcdc",
  "#f2c8b4",
  "#f7ac8e",
  "#ee8468",
  "#d65244",
  "#b40426",
].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as P3);

/** The map's colour at t in [0, 1], blended between its stops. */
export function colorAt(t: number): P3 {
  const x = Math.min(1, Math.max(0, t)) * (COLOR_STOPS.length - 1);
  const i = Math.min(COLOR_STOPS.length - 2, Math.floor(x));
  const f = x - i;
  const a = COLOR_STOPS[i];
  const b = COLOR_STOPS[i + 1];
  return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * f) as P3;
}
