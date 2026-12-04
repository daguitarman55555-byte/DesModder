/** Real roots of a floating point polynomial, ascending coefficient order.
 * Derivative isolation finds tangencies as well as sign-changing roots.
 * This is numerical isolation, not an interval-arithmetic certificate. */
export function valueAt(c: readonly number[], x: number): number {
  let value = 0;
  for (let i = c.length - 1; i >= 0; i--) value = value * x + c[i];
  return value;
}
function magnitudeAt(c: readonly number[], x: number) {
  return valueAt(c.map(Math.abs), Math.abs(x));
}
export interface Roots {
  values: number[];
  status: "regular" | "none" | "all" | "undefined" | "unresolved";
}
export function realRoots(input: readonly number[]): Roots {
  if (!input.every(Number.isFinite)) return { values: [], status: "undefined" };
  const c = [...input];
  while (c.length > 1 && c[c.length - 1] === 0) c.pop();
  const scale = Math.max(...c.map(Math.abs));
  if (!scale) return { values: [], status: "all" };
  if (c.length === 1) return { values: [], status: "none" };
  for (let i = 0; i < c.length; i++) c[i] /= scale;
  if (c.length === 2) {
    const root = -c[0] / c[1];
    return {
      values: Number.isFinite(root) ? [root] : [],
      status: Number.isFinite(root) ? "regular" : "unresolved",
    };
  }
  if (c.length === 3) {
    const [a, b, d] = c;
    const discriminant = b * b - 4 * d * a;
    if (discriminant < 0) return { values: [], status: "none" };
    if (discriminant === 0)
      return { values: [-b / (2 * d)], status: "regular" };
    const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(discriminant)) / 2;
    const values = [q / d, a / q].sort((x, y) => x - y);
    return {
      values: values.filter(Number.isFinite),
      status: values.every(Number.isFinite) ? "regular" : "unresolved",
    };
  }
  const leading = c[c.length - 1];
  const bound =
    1 + Math.max(...c.slice(0, -1).map((v) => Math.abs(v / leading)));
  if (!Number.isFinite(bound) || bound > 1e12)
    return { values: [], status: "unresolved" };
  const critical = realRoots(c.slice(1).map((v, i) => v * (i + 1)));
  if (critical.status === "unresolved") return critical;
  const cuts = [
    -bound,
    ...critical.values.filter((x) => x > -bound && x < bound),
    bound,
  ];
  const roots: number[] = [];
  const add = (x: number) => {
    if (!roots.some((r) => Math.abs(r - x) <= 1e-9 * Math.max(1, Math.abs(x))))
      roots.push(x);
  };
  for (const x of critical.values) {
    if (Math.abs(valueAt(c, x)) <= 64 * Number.EPSILON * magnitudeAt(c, x))
      add(x);
  }
  for (let i = 1; i < cuts.length; i++) {
    let lo = cuts[i - 1];
    let hi = cuts[i];
    let flo = valueAt(c, lo);
    let fhi = valueAt(c, hi);
    if (Math.abs(flo) <= 64 * Number.EPSILON * magnitudeAt(c, lo)) flo = 0;
    if (Math.abs(fhi) <= 64 * Number.EPSILON * magnitudeAt(c, hi)) fhi = 0;
    if (!Number.isFinite(flo) || !Number.isFinite(fhi))
      return { values: roots, status: "unresolved" };
    if (flo === 0) add(lo);
    if (fhi === 0) add(hi);
    if (Math.sign(flo) === Math.sign(fhi) || flo === 0 || fhi === 0) continue;
    for (let n = 0; n < 120; n++) {
      const mid = lo + (hi - lo) / 2;
      const f = valueAt(c, mid);
      if (f === 0) {
        lo = hi = mid;
        break;
      }
      if (Math.sign(f) === Math.sign(flo)) {
        lo = mid;
        flo = f;
      } else hi = mid;
      if (hi - lo < 8 * Number.EPSILON * Math.max(1, Math.abs(mid))) break;
    }
    add(lo + (hi - lo) / 2);
  }
  return {
    values: roots.sort((x, y) => x - y),
    status: roots.length ? "regular" : "none",
  };
}
