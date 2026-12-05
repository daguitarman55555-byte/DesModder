/** Clip in math coordinates before either overlay projects a primitive. */
export function clipPrimitive(
  points: number[][],
  box: {
    xmin: number;
    xmax: number;
    ymin: number;
    ymax: number;
    zmin: number;
    zmax: number;
  }
): number[][][] {
  if (!points.every((p) => p.every(Number.isFinite))) return [];
  const lo = [box.xmin, box.ymin, box.zmin],
    hi = [box.xmax, box.ymax, box.zmax];
  if (points.length === 1)
    return points[0].every((v, i) => v >= lo[i] && v <= hi[i]) ? [points] : [];
  if (points.length === 2) {
    const [a, b] = points;
    let enter = 0,
      leave = 1;
    for (let i = 0; i < 3; i++) {
      const d = b[i] - a[i];
      if (d === 0) {
        if (a[i] < lo[i] || a[i] > hi[i]) return [];
        continue;
      }
      let t0 = (lo[i] - a[i]) / d,
        t1 = (hi[i] - a[i]) / d;
      if (t0 > t1) [t0, t1] = [t1, t0];
      enter = Math.max(enter, t0);
      leave = Math.min(leave, t1);
      if (enter > leave) return [];
    }
    return [
      [
        a.map((v, i) => v + enter * (b[i] - v)),
        a.map((v, i) => v + leave * (b[i] - v)),
      ],
    ];
  }
  let polygon = points;
  for (let axis = 0; axis < 3; axis++)
    for (const lower of [true, false]) {
      const bound = lower ? lo[axis] : hi[axis];
      const inside = (p: number[]) =>
        lower ? p[axis] >= bound : p[axis] <= bound;
      const output: number[][] = [];
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i],
          b = polygon[(i + 1) % polygon.length],
          A = inside(a),
          B = inside(b);
        if (A) output.push(a);
        if (A !== B) {
          const t = (bound - a[axis]) / (b[axis] - a[axis]);
          output.push(a.map((v, k) => v + t * (b[k] - v)));
        }
      }
      polygon = output;
    }
  const out: number[][][] = [];
  for (let i = 1; i + 1 < polygon.length; i++)
    out.push([polygon[0], polygon[i], polygon[i + 1]]);
  return out;
}
