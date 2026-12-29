/**
 * An outline on its way from one shape to the next. Each point of one is given
 * the point of the other that it goes to, so that half way there is a curve,
 * where two distances half mixed are neither the one nor the other.
 */

const same = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);

/** The parts between NaNs, as lists of numbers. */
function parts(line) {
  const out = [[]];
  for (let k = 0; k < line.length; k += 2)
    if (Number.isNaN(line[k])) out.push([]);
    else out.at(-1).push(line[k], line[k + 1]);
  return out.filter((p) => p.length >= 4);
}

/** Always on in x (0) or y (1), as every function's curve is in one of them. */
function onward(p, axis) {
  for (let k = 2 + axis; k < p.length; k += 2)
    if (!(p[k] > p[k - 2])) return false;
  return true;
}

function middle(p) {
  let x = 0;
  let y = 0;
  for (let k = 0; k < p.length; k += 2) {
    x += p[k];
    y += p[k + 1];
  }
  return [(2 * x) / p.length, (2 * y) / p.length];
}

function area(p) {
  let sum = 0;
  const n = p.length;
  for (let k = 0; k < n; k += 2)
    sum += p[k] * p[(k + 3) % n] - p[(k + 2) % n] * p[k + 1];
  return sum;
}

/** Turns loop b so that it goes round as a does, from the same place. */
function lineUp(a, b) {
  let points = b.slice();
  const last = points.length - 2;
  if (points[0] === points[last] && points[1] === points[last + 1])
    points = points.slice(0, last);
  if (area(a) * area(points) < 0) {
    const back = [];
    for (let k = points.length - 2; k >= 0; k -= 2)
      back.push(points[k], points[k + 1]);
    points = back;
  }
  const [ax, ay] = middle(a);
  const [bx, by] = middle(points);
  const x = a[0] + bx - ax;
  const y = a[1] + by - ay;
  let best = Infinity;
  let from = [points[0], points[1]];
  let next = 0;
  for (let k = 0; k < points.length; k += 2) {
    const m = (k + 2) % points.length;
    const dx = points[m] - points[k];
    const dy = points[m + 1] - points[k + 1];
    const l2 = dx * dx + dy * dy;
    const t =
      l2 > 0 ? ((x - points[k]) * dx + (y - points[k + 1]) * dy) / l2 : 0;
    const s = Math.min(Math.max(t, 0), 1);
    const px = points[k] + s * dx;
    const py = points[k + 1] + s * dy;
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < best) {
      best = d;
      from = [px, py];
      next = m;
    }
  }
  return [...from, ...points.slice(next), ...points.slice(0, next), ...from];
}

/** How far along each point is, from 0 to 1. */
function along(p) {
  const out = [0];
  for (let k = 2; k < p.length; k += 2)
    out.push(out.at(-1) + Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]));
  const all = out.at(-1) || 1;
  return out.map((l) => l / all);
}

/** The points of both, by a place on them that both have. */
function pair(a, b, marksA, marksB) {
  const from = [];
  const to = [];
  let i = 0;
  let j = 0;
  const at = (p, marks, k, mark) => {
    if (k === 0) return [p[0], p[1]];
    if (k >= marks.length) return p.slice(-2);
    const s = (mark - marks[k - 1]) / (marks[k] - marks[k - 1] || 1);
    return [
      p[2 * k - 2] + s * (p[2 * k] - p[2 * k - 2]),
      p[2 * k - 1] + s * (p[2 * k + 1] - p[2 * k - 1]),
    ];
  };
  while (i < marksA.length || j < marksB.length) {
    const mark = Math.min(marksA[i] ?? Infinity, marksB[j] ?? Infinity);
    from.push(...at(a, marksA, i, mark));
    to.push(...at(b, marksB, j, mark));
    if (marksA[i] === mark) i++;
    if (marksB[j] === mark) j++;
  }
  return [from, to];
}

const numbers = (p, from) => p.filter((_, k) => k % 2 === from);

/** Two functions' curves by where they are, or nothing if they are not that. */
function byPlace(a, b, close) {
  for (const axis of [0, 1]) {
    if (!onward(a, axis) || !onward(b, axis)) continue;
    const marksA = numbers(a, axis);
    const marksB = numbers(b, axis);
    const apart = Math.max(
      Math.abs(marksA[0] - marksB[0]),
      Math.abs(marksA.at(-1) - marksB.at(-1))
    );
    const both =
      Math.min(marksA.at(-1), marksB.at(-1)) - Math.max(marksA[0], marksB[0]);
    // The paper's edges cut both at the same places.
    if (both > 0 && apart < 0.1 * close) return pair(a, b, marksA, marksB);
  }
  return undefined;
}

/** The points of both by which one is the other a little further on, if it is. */
export function match(a, b, filled, close) {
  const n = b.length;
  // The usual case: the same points, each a little further on.
  if (a.length === n) {
    let most = 0;
    for (let k = 0; k < n; k++) most = Math.max(most, Math.abs(a[k] - b[k]));
    if (most < close) return [a, b];
  }
  if (filled && a.length >= 8 && n >= 8) {
    // The side of a curve: the curve, and two corners far away. So far that
    // by length along it all of the curve would be one place.
    const pairs = byPlace(a.slice(0, -4), b.slice(0, -4), close);
    if (pairs)
      return [
        [...pairs[0], ...a.slice(-4)],
        [...pairs[1], ...b.slice(-4)],
      ];
  }
  const ends = (p) => Math.hypot(p[0] - p.at(-2), p[1] - p.at(-1));
  if (filled || (ends(a) < close && ends(b) < close && a.length > 6)) {
    const from = ends(a) > 0 ? [...a, a[0], a[1]] : a;
    const to = lineUp(from.slice(0, -2), b);
    return pair(from, to, along(from), along(to));
  }
  return byPlace(a, b, close);
}

/** As match, and what has nothing in common by how far along each point is. */
export const matchAny = (a, b, filled, close) =>
  match(a, b, filled, close) ?? pair(a, b, along(a), along(b));

const joined = (list) => {
  const out = [];
  for (const p of list) {
    if (out.length > 0) out.push(NaN, NaN);
    for (const x of p) out.push(x);
  }
  return new Float32Array(out);
};

/**
 * The way from one set of shapes to the next, or nothing where none of them is
 * the same elsewhere. `close` is how near counts as that, in metres.
 *
 * Each is found again by its name. One that was not there before, that goes, or
 * that falls apart has nowhere to come from: it is left to who asks, in
 * `leaves` and `comes`, and does not keep the rest from their ways.
 */
export class Morph {
  static between(from, to, close) {
    /** What stays, and what goes from where to where. */
    const still = { fills: [], walls: [] };
    const going = { fills: [], walls: [] };
    const leaves = { fills: [], walls: [] };
    const comes = { fills: [], walls: [] };
    let some = false;
    for (const kind of ["fills", "walls"]) {
      const named = from.names && to.names;
      if (!named && from[kind].length !== to[kind].length) return undefined;
      const name = (shapes, k) => (named ? shapes.names[kind][k] : k);
      const had = new Map(from[kind].map((a, k) => [name(from, k), a]));
      to[kind].forEach((b, k) => {
        const a = had.get(name(to, k));
        if (a && same(a, b)) still[kind].push(b);
        else {
          const pa = a && parts(a);
          const pb = parts(b);
          if (pa?.length !== pb.length) {
            comes[kind].push(b);
            return;
          }
          const pairs = pa.map((p, m) =>
            matchAny(p, pb[m], kind === "fills", close)
          );
          going[kind].push([
            joined(pairs.map((p) => p[0])),
            joined(pairs.map((p) => p[1])),
          ]);
        }
        some = true;
        had.delete(name(to, k));
      });
      leaves[kind].push(...had.values());
    }
    if (!some) return undefined;
    const morph = new Morph(still, going);
    const odd = [leaves, comes].some((s) => s.fills.length + s.walls.length);
    if (odd) Object.assign(morph, { leaves, comes });
    return morph;
  }

  constructor(still, going) {
    this.still = still;
    this.going = going;
  }

  /** The shapes that move, this much of the way: 0 to 1. */
  at(gone) {
    const mix = ([a, b]) => a.map((x, k) => x + gone * (b[k] - x));
    return {
      fills: this.going.fills.map(mix),
      walls: this.going.walls.map(mix),
    };
  }
}
