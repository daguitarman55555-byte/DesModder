/**
 * Ground of any shape: a line of straight pieces and arcs that go over into each other without a bend,
 * but for the corners it is given. A wheel rolls over it as over the real thing: between the pieces of a
 * polygon it would bump, and lose energy, where the ground has no edge. How far a point is from an arc is
 * known exactly, and so is the direction.
 */
export type Place = [number, number];

export interface Arc {
  a: Place;
  b: Place;
  /** its radius; 0: a straight piece */
  r: number;
  /** straight: which way it goes, and how long it is */
  u: Place;
  length: number;
  /** round: its middle, the angle it begins at, and how far it goes round, counterclockwise */
  c: Place;
  from: number;
  turn: number;
  /** a circle that all of it is in: its middle and radius */
  mid: Place;
  reach: number;
  /** there is a corner where it begins */
  corner: boolean;
}

/** as far as "for ever" goes, m */
export const FAR = 1e5;
/** bent less than this over its length it is straight, m */
const FLAT = 1e-5;

const minus = (a: Place, b: Place): Place => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Place, b: Place) => a[0] * b[0] + a[1] * b[1];
const unit = (a: Place): Place => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};

/** the circle over its chord holds what turns by less than half a round */
const around = (a: Place, b: Place) => ({
  mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Place,
  reach: Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 1e-9,
});
const straight = (a: Place, b: Place): Arc => {
  const d = minus(b, a);
  return {
    ...{ a, b, r: 0, u: unit(d), length: Math.hypot(...d) },
    ...{ c: a, from: 0, turn: 0, corner: false, ...around(a, b) },
  };
};
/** from p, along t at first, to q */
function arc(p: Place, t: Place, q: Place): Arc {
  const s = minus(q, p);
  const n: Place = [-t[1], t[0]];
  const far = dot(s, s);
  const side = dot(n, s);
  // its height over the chord is a quarter of what the chord turns away from t
  if (Math.abs(side) < 4 * FLAT && dot(t, s) > 0) return straight(p, q);
  const k = (2 * side) / far;
  const c: Place = [p[0] + n[0] / k, p[1] + n[1] / k];
  const turn = 2 * Math.atan2(side, dot(t, s));
  return {
    ...{ a: p, b: q, r: Math.abs(1 / k), c, turn, corner: false },
    ...{ u: t, length: Math.abs(turn / k) },
    from: Math.atan2(p[1] - c[1], p[0] - c[0]),
    ...(Math.abs(turn) < Math.PI
      ? around(p, q)
      : { mid: c, reach: Math.abs(1 / k) + 1e-9 }),
  };
}
const reversed = (s: Arc): Arc =>
  s.r
    ? { ...s, a: s.b, b: s.a, from: s.from + s.turn, turn: -s.turn }
    : straight(s.b, s.a);

/** two arcs from p to q that leave along t and come in along u */
function pair(p: Place, t: Place, q: Place, u: Place): Arc[] {
  const v = minus(q, p);
  const bend = 2 * (1 - dot(t, u));
  const along = dot(v, t) + dot(v, u);
  const d =
    bend < 1e-9
      ? dot(v, v) / (2 * along)
      : (Math.sqrt(along * along + bend * dot(v, v)) - along) / bend;
  if (!(d > 0) || !Number.isFinite(d)) return [straight(p, q)];
  const m: Place = [
    (p[0] + q[0] + d * (t[0] - u[0])) / 2,
    (p[1] + q[1] + d * (t[1] - u[1])) / 2,
  ];
  const out = [arc(p, t, m), reversed(arc(q, [-u[0], -u[1]], m))];
  return out.every((s) => !s.r) &&
    Math.abs(dot([-t[1], t[0]], v)) < 4 * FLAT &&
    dot(t, v) > 0
    ? [straight(p, q)]
    : out;
}

/** a smooth line through these places */
function through(points: readonly Place[]): Arc[] {
  const n = points.length;
  if (n === 2) return [straight(points[0], points[1])];
  const t = points.map((_, i) =>
    unit(minus(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]))
  );
  // the ends go on as the arc does that begins beside them
  const mirror = (a: Place, b: Place, u: Place): Place => {
    const w = unit(minus(b, a));
    const k = 2 * dot(w, u);
    return unit([k * w[0] - u[0], k * w[1] - u[1]]);
  };
  t[0] = mirror(points[0], points[1], t[1]);
  t[n - 1] = mirror(points[n - 2], points[n - 1], t[n - 2]);
  return points.slice(1).flatMap((q, i) => pair(points[i], t[i], q, t[i + 1]));
}

/** the way a piece goes at its beginning, or at its end */
export function heading(s: Arc, end: boolean): Place {
  if (!s.r) return s.u;
  const a = s.from + (end ? s.turn : 0);
  const k = Math.sign(s.turn);
  return [-k * Math.sin(a), k * Math.cos(a)];
}

const known = new WeakMap<object, { key: string; arcs: Arc[] }>();
/**
 * The ground through `line`; a place that is there twice is a corner. `before` and `after`: it goes on for
 * ever where it begins, or ends. A line is not to be changed, but replaced: its curve is kept.
 */
export function curveOf(
  line: readonly Place[],
  before = false,
  after = false
): readonly Arc[] {
  const key = `${before}${after}`;
  const was = known.get(line);
  if (was?.key === key) return was.arcs;
  const arcs: Arc[] = [];
  let part: Place[] = [];
  const close = () => {
    if (part.length > 1)
      through(part).forEach((s, i) =>
        arcs.push(i ? s : { ...s, corner: arcs.length > 0 })
      );
  };
  for (const p of line) {
    const last = part[part.length - 1];
    if (part.length && last[0] === p[0] && last[1] === p[1]) {
      close();
      part = [];
    }
    part.push(p);
  }
  close();
  if (arcs.length && before) {
    const u = heading(arcs[0], false);
    const [{ a }] = arcs;
    arcs.unshift(straight([a[0] - FAR * u[0], a[1] - FAR * u[1]], a));
  }
  if (arcs.length && after) {
    const { b } = arcs[arcs.length - 1];
    const u = heading(arcs[arcs.length - 1], true);
    arcs.push(straight(b, [b[0] + FAR * u[0], b[1] + FAR * u[1]]));
  }
  known.set(line, { key, arcs });
  return arcs;
}

/**
 * The stretches of it that something of radius R touches in one place at a time. In a corner it lies
 * against both sides, and in a bend tighter than itself as well.
 */
export function stretches(curve: readonly Arc[], R: number): Arc[][] {
  const out: Arc[][] = [];
  let run: Arc[] = [];
  const next = () => {
    if (run.length) out.push(run);
    run = [];
  };
  for (const s of curve) {
    if (s.corner) next();
    if (s.r > 0 && s.r < 1.1 * R) {
      const half = s.turn / 2;
      const m = at(s, half);
      run.push({ ...s, b: m, turn: half, length: s.length / 2 });
      next();
      run.push({
        ...{ ...s, a: m, from: s.from + half },
        ...{ turn: half, length: s.length / 2 },
      });
    } else run.push(s);
  }
  next();
  return out;
}
const at = (s: Arc, turn: number): Place => [
  s.c[0] + s.r * Math.cos(s.from + turn),
  s.c[1] + s.r * Math.sin(s.from + turn),
];

const TAU = 2 * Math.PI;
/** whether the direction `a` from its middle meets the arc */
export function within(from: number, turn: number, a: number) {
  let d = turn > 0 ? a - from : from - a;
  d -= TAU * Math.floor(d / TAU);
  return d <= Math.abs(turn);
}

/**
 * What `closest` found: a wall with the normal (x, y) that is `o` along it, or a circle about (x, y) of
 * radius r, met from its inside or outside; and how far it is
 */
export const near = {
  wall: false,
  x: 0,
  y: 0,
  o: 0,
  r: 0,
  inside: false,
  d: 0,
};
export function closest(run: readonly Arc[], x: number, y: number) {
  near.d = Infinity;
  const end = (p: Place) => {
    const d = Math.hypot(x - p[0], y - p[1]);
    if (d >= near.d) return;
    near.d = d;
    near.wall = near.inside = false;
    [near.x, near.y] = p;
    near.r = 0;
  };
  for (const s of run) {
    // no part of it is nearer than what was found already
    const mx = x - s.mid[0];
    const my = y - s.mid[1];
    if (Math.sqrt(mx * mx + my * my) - s.reach > near.d) continue;
    if (!s.r) {
      const [ux, uy] = s.u;
      const dx = x - s.a[0];
      const dy = y - s.a[1];
      const t = dx * ux + dy * uy;
      if (t < 0) end(s.a);
      else if (t > s.length) end(s.b);
      else {
        const side = dy * ux - dx * uy;
        const d = Math.abs(side);
        if (d >= near.d) continue;
        const k = side < 0 ? -1 : 1;
        near.d = d;
        near.wall = true;
        near.x = -k * uy;
        near.y = k * ux;
        near.o = near.x * s.a[0] + near.y * s.a[1];
      }
      continue;
    }
    const dx = x - s.c[0];
    const dy = y - s.c[1];
    if (within(s.from, s.turn, Math.atan2(dy, dx))) {
      const far = Math.hypot(dx, dy);
      const d = Math.abs(far - s.r);
      if (d >= near.d) continue;
      near.d = d;
      near.wall = false;
      [near.x, near.y] = s.c;
      near.r = s.r;
      near.inside = far < s.r;
    } else {
      end(s.a);
      end(s.b);
    }
  }
  return near;
}

/** how high the ground is at x, the highest that is not above y; −∞ where there is none */
export function heightAt(curve: readonly Arc[], x: number, y: number) {
  let best = -Infinity;
  const put = (h: number) => {
    if (h <= y && h > best) best = h;
  };
  for (const s of curve) {
    if (!s.r) {
      const t = (x - s.a[0]) / (s.b[0] - s.a[0]);
      if (t >= 0 && t <= 1)
        put(Math.abs(s.u[1]) < 1e-15 ? s.a[1] : s.a[1] + t * (s.b[1] - s.a[1]));
      continue;
    }
    const dx = x - s.c[0];
    if (Math.abs(dx) > s.r) continue;
    const h = Math.sqrt(s.r * s.r - dx * dx);
    for (const dy of [h, -h])
      if (within(s.from, s.turn, Math.atan2(dy, dx))) put(s.c[1] + dy);
  }
  return best;
}

/** places along it, near enough together to be drawn as it is; `most`: the longest step between two, rad */
export function trace(curve: readonly Arc[], most = 0.12): Place[][] {
  const out: Place[][] = [];
  for (const s of curve) {
    const steps = s.r ? Math.max(1, Math.ceil(Math.abs(s.turn) / most)) : 1;
    if (!out.length) out.push([s.a]);
    const line = out[out.length - 1];
    for (let i = 1; i < steps; i++) line.push(at(s, (s.turn * i) / steps));
    line.push(s.b);
  }
  return out;
}

// ---------------------------------------------------------------- drawn by hand
/** how far p is from the line a–b */
function off(p: Place, a: Place, b: Place) {
  const u = minus(b, a);
  const l2 = dot(u, u);
  const t = l2 ? Math.min(1, Math.max(0, dot(minus(p, a), u) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * u[0], p[1] - a[1] - t * u[1]);
}
/** the fewest of these places that keep the line within `eps` */
function fewer(points: readonly Place[], eps: number): Place[] {
  const [a] = points;
  const b = points[points.length - 1];
  let far = 0;
  let k = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = off(points[i], a, b);
    if (d > far) [far, k] = [d, i];
  }
  if (far <= eps) return [a, b];
  return [
    ...fewer(points.slice(0, k + 1), eps).slice(0, -1),
    ...fewer(points.slice(k), eps),
  ];
}
/** as few of them as the curve through them needs to stay with the line: where it bulges, one more */
function follow(line: readonly Place[], eps: number): Place[] {
  const kept = new Set(fewer(line, 0.5 * eps));
  for (let pass = 0; pass < 12; pass++) {
    const curve = curveOf(line.filter((p) => kept.has(p)));
    let worst = 0.7 * eps;
    let add: Place | undefined;
    const before = kept.size;
    // the farthest off of each stretch between two of them
    for (const p of line) {
      if (kept.has(p)) {
        if (add) kept.add(add);
        [worst, add] = [0.7 * eps, undefined];
        continue;
      }
      const { d } = closest(curve, p[0], p[1]);
      if (d > worst) [worst, add] = [d, p];
    }
    if (kept.size === before) break;
  }
  return line.filter((p) => kept.has(p));
}
/** places the same way apart along a line */
function evenly(points: readonly Place[], step: number): Place[] {
  const out: Place[] = [points[0]];
  let [[px, py]] = points;
  let left = step;
  for (const [x, y] of points.slice(1)) {
    let d = Math.hypot(x - px, y - py);
    while (d >= left && d > 0) {
      px += ((x - px) * left) / d;
      py += ((y - py) * left) / d;
      out.push([px, py]);
      d = Math.hypot(x - px, y - py);
      left = step;
    }
    left -= d;
    [px, py] = [x, y];
  }
  const last = points[points.length - 1];
  const end = out[out.length - 1];
  if (Math.hypot(last[0] - end[0], last[1] - end[1]) > step / 2 || !out[1])
    out.push([last[0], last[1]]);
  else out[out.length - 1] = [last[0], last[1]];
  return out;
}
/**
 * What the hand meant: the trembling goes and the corners stay. `eps` is how exactly a hand draws, in the
 * units of the places (some pixels). Undefined: it is only a dot.
 */
export function fitStroke(
  stroke: readonly Place[],
  eps: number
): Place[] | undefined {
  if (stroke.length < 2) return undefined;
  const p = evenly(stroke, eps);
  const n = p.length;
  if (n < 5) return undefined;
  // a corner: the line turns by more than 55° within some steps, and nowhere near by more
  const W = 5;
  const bend = p.map((_, i) => {
    if (i < 3 || i > n - 4) return 0;
    const a = unit(minus(p[i], p[Math.max(0, i - W)]));
    const b = unit(minus(p[Math.min(n - 1, i + W)], p[i]));
    return Math.acos(Math.min(1, Math.max(-1, dot(a, b))));
  });
  const corners = [0];
  for (let i = 1; i < n - 1; i++) {
    if (bend[i] < 0.96 || i - corners[corners.length - 1] < 3) continue;
    let top = true;
    for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++)
      if (bend[j] > bend[i] || (bend[j] === bend[i] && j < i)) top = false;
    if (top) corners.push(i);
  }
  corners.push(n - 1);
  return corners.slice(1).flatMap((to, k) => {
    let part = p.slice(corners[k], to + 1);
    for (let pass = 0; pass < 6; pass++)
      part = part.map((q, i) =>
        i && i < part.length - 1
          ? [
              (part[i - 1][0] + 2 * q[0] + part[i + 1][0]) / 4,
              (part[i - 1][1] + 2 * q[1] + part[i + 1][1]) / 4,
            ]
          : q
      );
    return follow(part, eps);
  });
}
