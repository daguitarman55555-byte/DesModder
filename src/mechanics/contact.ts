// Plain loops: nearly all the time of a heap of balls goes into them.
/* eslint-disable @typescript-eslint/prefer-destructuring, @typescript-eslint/prefer-for-of */
/**
 * Contact: bodies that meet the ground, a wall, each other or a pulley's rim,
 * and a pulley whose rope can go slack (Rafael, 2026-12-21: a block fell
 * through the ground, and its partner went up for ever).
 *
 * A contact is a very stiff one-sided spring, k = m ω² with ω = 600 rad/s, so a
 * resting body sinks by g/ω² = 27 µm. Its damping gives the bounce asked for at any speed, and friction
 * is Coulomb's, μN against the slip. The spring's energy is
 * part of V and everything lost is booked, so the energy balance still closes.
 *
 * Written once over an arithmetic `Ar`, for float64 and double-double alike.
 */
import { closest, near as found, within, type Arc } from "./curve";
import type { Expr, Rotor } from "./engine";

export interface Ar<T> {
  add: (a: T, b: T) => T;
  sub: (a: T, b: T) => T;
  mul: (a: T, b: T) => T;
  div: (a: T, b: T) => T;
  sqrt: (a: T) => T;
  atan2: (y: T, x: T) => T;
  sincos: (a: T) => [T, T];
  c: (x: number) => T;
  n: (a: T) => number;
}

/** the last touch of one ground's arcs with one box: which, how deep, `sunk` of that, and in which round */
export interface Joint {
  by?: ContactSpec;
  g: number;
  sunk: number;
  at: number;
  hit?: ContactSpec["hit"];
}
/** Keeps d = (dx, dy) at least R away along n, or outside the circle |d| = R. */
export interface ContactSpec {
  part: string;
  dx: Expr;
  dy: Expr;
  R: number;
  /** the wall's normal; null: a circle */
  n: [number, number] | null;
  m: number;
  mu: number;
  /** share of the speed kept in a bounce */
  e: number;
  deps: number[];
  /** what it meets; n points from there to `part`, or the other way for a pair */
  other?: string;
  /**
   * How the force it finds acts on the page, for the arrows: on `id` (or `part`), with this sign,
   * turned by the sum of these angles and so many quarters of a turn; and the opposite on `on`.
   */
  way?: {
    id?: string;
    on?: string;
    sign?: number;
    turn?: number[];
    quarter?: number;
  };
  /**
   * What turns in place, as [its angle's index, how far its surface is from its middle]: where they
   * touch, the surfaces then pass each other at vt − Σ R ω, for either of the two.
   */
  rolls?: [number, number][];
  /** what a push along the surface has to move, when turning is part of it: 1/(1/m + Σ R²/I) */
  along?: number;
  /** half the size of a box, in its own frame: R is then kept from its faces */
  box?: [number, number];
  /**
   * a bar or a coil of this length: it lies along its own −y from 0 to −long, and is met from both
   * sides at R from that line. It ends round, and what is fixed there is a body of its own.
   */
  long?: Expr;
  /** nothing round stands at its ends: what comes in there is let through */
  open?: boolean;
  /** how long it is now (program.ts) */
  span?: number;
  /** how that hangs on the coordinates, evenly: [which of `deps`, ∂long/∂q] */
  ends?: [number, number][];
  /** it stays within the lower half of the circle |d| = R */
  inside?: boolean;
  /** a stretch of ground of any shape: d is the place itself, and it is met from both sides */
  run?: readonly Arc[];
  /** a box that what is in it is driven out of, by the nearest face */
  solid?: boolean;
  /**
   * the round thing is only this much of a circle, seen on the page; `turn`: how far the box's frame is
   * turned, and `tilt` how far now (program.ts)
   */
  sector?: {
    turn: Expr;
    from: number;
    sweep: number;
    /** whether no arc goes on, bent the same way, before it and after it */
    open?: [boolean, boolean];
  };
  tilt?: number;
  /** how deep the box was already when it came to face it (below 0): that pushes nothing */
  sunk?: number;
  /** shared by the arcs of one ground under one box: the hit goes on from each to the next */
  joint?: Joint;
  /** tells apart what is alike in all else: the corners of one block */
  tag?: string;
  /** it stands on a corner or an edge, and does not roll away */
  flat?: boolean;
  /** stiffer than the rest, rad/s: magnets pull harder than any fall presses */
  hard?: number;
  /** the share kept, by the speed of the hit, when both materials are known */
  law?: (v: number) => number;
  /** the hit now going on: closing speed, bounce, normal, and depth so far */
  hit?: { v: number; e: number; n: [number, number]; p: number } | null;
  /** set while running: off until the bodies have been apart once */
  armed?: boolean;
  /** the speed it was closing at when last apart */
  v0?: number;
}

/** A pulley whose rope may slacken: two free blocks, the disk and the rope. */
export interface WinchSpec {
  part: string;
  X: number;
  Y: number;
  R: number;
  /** coordinate indices */
  xa: number;
  ya: number;
  xb: number;
  yb: number;
  th: number;
  ma: number;
  mb: number;
  /** the blocks' own radii */
  ra: number;
  rb: number;
  Mp: number;
  mu: number;
  e: number;
  /** kept with the part: the rope's length and how far each block is round */
  loose: { L0: number; fa: number; fb: number };
  /** closing speeds before a touch: each block on the rim, and the two */
  v0?: [number, number, number];
  /** false while two of them overlap from the start, or collisions are off */
  off?: [boolean, boolean, boolean];
  collide: boolean;
}
export interface WinchView {
  part: string;
  slack: number;
  tension: number;
  /** the rope is on the disk between these angles, or off it */
  on: boolean;
  ta: number;
  tb: number;
}

export const OMEGA = 600;
const STICK = 2000;
const P0 = 2e-5;
export const ROPE_K = 6e4;

/**
 * The damping that keeps a share e of the speed. The force is Hunt and
 * Crossley's, N = k p (1 + D ṗ), which starts from zero, so nothing jumps at
 * touch. Its motion integrates in closed form: with a = D v₀,
 *   a − ln(1 + a) = −e a − ln(1 − e a),
 * solved once for a; then D = a/v₀ gives exactly e at any speed v₀.
 */
const solved = new Map<number, number>();
// a heap is of one stuff or two: most asks are for what was asked just before
let asked = NaN;
let told = 0;
export function hitDamping(e: number): number {
  return e === asked ? told : (told = findDamping((asked = e)));
}
function findDamping(e: number): number {
  // 1 loses nothing. Below 0.01 the damping would have no end: a hundredth of the speed is the least
  if (e >= 1) return 0;
  e = Math.max(0.01, e);
  let a = solved.get(e);
  if (a !== undefined) return a;
  let lo = 1e-9;
  let hi = 1 / e - 1e-12;
  for (let i = 0; i < 100; i++) {
    a = (lo + hi) / 2;
    const f = a - Math.log1p(a) + e * a + Math.log1p(-e * a);
    if (f > 0) lo = a;
    else hi = a;
  }
  solved.set(e, a!);
  return a!;
}
/**
 * How hard a hit is damped, D in N = k p (1 + D ṗ), for a hit that began at v0, now `pen` deep. The
 * least bouncy would be damped without end, more than any step can follow. Eight times the contact's
 * own frequency is enough: so damped, it goes back to where it lies without ever leaving.
 */
const dampOf = (e: number, v0: number, pen: number, omega: number) =>
  Math.min(hitDamping(e) / Math.max(V_REST, v0), 8 / (omega * pen));
/** a body this little inside another as the page opens lies on it: it was saved at rest, or put there */
const LYING = 1e-3;
/** the same where a round part of the ground begins under a block that is sliding on to it */
const lying = (s: ContactSpec) => (s.sector ? 0.04 : LYING);
/** how many times the contacts have been gone through */
let round = 0;
/**
 * A box comes to face this arc, `gap` deep in it (below 0). Where it was pressed on the arc before it
 * a moment ago that goes on as it was; any other depth it has at once pushes nothing.
 */
function enter(s: ContactSpec, gap: number, closing: number | null) {
  s.armed = true;
  s.sunk = gap;
  const { joint } = s;
  const { by } = joint ?? {};
  if (closing !== null) s.v0 = Math.max(0, closing);
  if (!by || by === s || round - joint!.at > 1) return;
  // two instants apart, so not quite as deep: but the ground goes on smoothly there
  if (Math.abs(gap - joint!.g) > 0.01) return;
  s.sunk = joint!.sunk;
  s.v0 = by.v0;
  s.hit = joint!.hit && { ...joint!.hit };
}
function note(s: ContactSpec, joint: Joint, gap: number) {
  joint.by = s;
  joint.sunk = s.sunk ?? 0;
  joint.g = gap + joint.sunk;
  joint.at = round;
  joint.hit = s.hit;
}
/** what it was sunk in by counts for no more once it has come out by that much */
const rise = (s: ContactSpec, gap: number) =>
  (s.sunk = Math.min(0, Math.max(s.sunk!, gap)));
/** whether the box is where that much of the circle is; (x, y): from the box to the circle's middle */
const faces = (s: ContactSpec, x: number, y: number) =>
  within(s.sector!.from, s.sector!.sweep, Math.atan2(-y, -x) + (s.tilt ?? 0));
/**
 * Whether a box goes on being pressed past the end of an arc: in a hit, which is over in a few
 * thousandths of a second, and where no other arc takes it over. What only lies there is let go.
 */
const HIT = 3e-4;
function pastEnd(s: ContactSpec, x: number, y: number, gap: number) {
  const { from, sweep, open } = s.sector!;
  if (!open || !s.hit || gap - (s.sunk ?? 0) > -HIT) return false;
  const a = Math.atan2(-y, -x) + (s.tilt ?? 0);
  let d = sweep > 0 ? a - from : from - a;
  d -= 2 * Math.PI * Math.floor(d / (2 * Math.PI));
  const over = d - Math.abs(sweep);
  const under = 2 * Math.PI - d;
  return Math.min(over, under) < 0.3 && open[under < over ? 0 : 1];
}
/** below this speed a touch is resting, not a hit */
const V_REST = 0.05;

/**
 * One contact's normal force from its gap and the gap's rate, for a hit that
 * began at speed v0. Returns [N, energy stored, power lost].
 */
function normal<T>(
  A: Ar<T>,
  gap: T,
  rate: T,
  m: number,
  e: number,
  v0: number,
  omega = OMEGA
): [T, T, T] {
  const pen = A.sub(A.c(0), gap);
  const spring = A.mul(A.c(m * omega * omega), pen);
  let N = A.mul(
    spring,
    A.sub(A.c(1), A.mul(A.c(dampOf(e, v0, A.n(pen), omega)), rate))
  );
  if (A.n(N) < 0) N = A.c(0); // it never pulls
  return [
    N,
    A.mul(A.c(0.5), A.mul(spring, pen)),
    A.mul(A.sub(spring, N), rate),
  ];
}
/**
 * Friction against slip v under normal force N on a mass m: μN once it slides.
 * Near rest it is viscous at the rate STICK, so a hard hit stays integrable; a
 * body at rest on a slope then creeps by about μg/STICK = 2 mm/s.
 */
const rub = <T>(A: Ar<T>, mu: number, N: T, v: T, m: number) => {
  const F = A.mul(A.c(mu), N);
  const vs = A.add(A.div(F, A.c(m * STICK)), A.c(1e-6));
  return A.mul(F, A.div(v, A.sqrt(A.add(A.mul(v, v), A.mul(vs, vs)))));
};

/** set when something is hitting now, or will within a step or two */
export const impact = {
  /** of the last step: the time its substeps did not reach (index.html goes on from there) */
  left: 0,
  h: 1 / 2880,
  near: false,
  firm: false,
  /** something moves so fast that a step could carry it past a surface */
  fast: false,
  /** the longest next step that lands no fast body deep inside another, s */
  most: Infinity,
  /** what has just hit, for whoever wants to know (the graphs); null: nobody does */
  log: null as ContactSpec[] | null,
  /** the same for the sound of it (acoustics.js); it only listens */
  heard: null as ((s: ContactSpec, v: number) => void) | null,
};
/**
 * How deep a hit may go. The usual spring lets a body in by v₀/ω, which past some speed is more than
 * its own size: a real hit is then shorter, not deeper. So the spring is as stiff as v₀ asks for.
 */
const deepest = (s: ContactSpec) => {
  const size = s.R + (s.box ? Math.min(s.box[0], s.box[1]) : 0);
  return size > 0 ? Math.min(0.08, 0.4 * size) : 0.04;
};
const stiffness = (s: ContactSpec) =>
  Math.max(s.hard ?? OMEGA, (s.v0 ?? 0) / deepest(s));
/** a fast body goes nearly up to the surface in one step, then in by small ones */
const approach = (s: ContactSpec, gap: number, closing: number) => {
  const d = deepest(s);
  if (closing > OMEGA * d)
    impact.most = Math.min(
      impact.most,
      Math.max(0.9 * gap, 0.05 * d) / closing
    );
};
const soon = (gap: number, closing: number) => {
  if (Math.abs(closing) > V_REST && gap < 3 * Math.abs(closing) * impact.h)
    impact.near = true;
};

/** how far apart two bodies are (dx, dy are numbers): the gap that contactTerms finds, or less */
export function gapOf(s: ContactSpec, dx: number, dy: number, tilt = s.tilt) {
  if (s.run) return closest(s.run, dx, dy).d - s.R;
  if (s.sector) {
    // from the middle of the box to that much of the circle, not to all of it
    const { from, sweep } = s.sector;
    const l = Math.hypot(dx, dy);
    const a = Math.atan2(-dy, -dx) + (tilt ?? 0);
    const end = (b: number) =>
      Math.sqrt(Math.max(0, l * l + s.R * s.R - 2 * l * s.R * Math.cos(a - b)));
    return (
      (within(from, sweep, a)
        ? Math.abs(l - s.R)
        : Math.min(end(from), end(from + sweep))) - Math.hypot(...s.box!)
    );
  }
  if (s.long) dy = dy > 0 ? dy : Math.min(0, dy + s.span!);
  if (s.box) {
    dx = Math.sign(dx) * Math.max(0, Math.abs(dx) - s.box[0]);
    dy = Math.sign(dy) * Math.max(0, Math.abs(dy) - s.box[1]);
  }
  if (s.n) return s.n[0] * dx + s.n[1] * dy - s.R;
  const g = Math.sqrt(dx * dx + dy * dy) - s.R;
  return s.inside ? -g : g;
}

/**
 * Adds the contacts' generalized forces to `rest` (which is −force). `vals`
 * holds dx, dy and then ∂dx/∂q, ∂dy/∂q for each of a contact's coordinates: one contact after
 * the other, or where `at` says. `need(i)` is called before the derivatives of the i-th are read,
 * so that they are only worked out for bodies close enough to matter.
 * Returns [energy stored, power lost].
 */
export function contactTerms<T>(
  A: Ar<T>,
  list: ContactSpec[],
  vals: ArrayLike<T>,
  w: ArrayLike<T> | null,
  rest: T[] | null,
  places?: ArrayLike<number>,
  need?: (i: number) => void
): [T, T] {
  round++;
  let U = A.c(0);
  let lost = A.c(0);
  let off = 0;
  for (let k = 0; k < list.length; k++) {
    const s = list[k];
    const at = places ? places[k] : off;
    off += 2 + 2 * s.deps.length;
    let dx = vals[at];
    let dy = vals[at + 1];
    let nx: T, ny: T, gap: T;
    /** the surface it meets is flat here: its normal, and how far along that it is */
    let wall = s.n;
    let { R } = s;
    let { inside } = s;
    if (s.run) {
      const f = closest(s.run, A.n(dx), A.n(dy));
      if (f.wall) {
        wall = [f.x, f.y];
        R += f.o;
      } else {
        dx = A.sub(dx, A.c(f.x));
        dy = A.sub(dy, A.c(f.y));
        ({ inside } = f);
        R = f.inside ? f.r - R : f.r + R;
      }
    }
    const outside = !s.sector || A.n(dx) ** 2 + A.n(dy) ** 2 > R * R;
    if (s.solid) {
      const [x, y] = [A.n(dx), A.n(dy)];
      const [a, b] = s.box!;
      const [u, v] = [a - Math.abs(x), b - Math.abs(y)];
      if (u >= 0 && v >= 0) {
        wall = u < v ? [x < 0 ? -1 : 1, 0] : [0, y < 0 ? -1 : 1];
        R += u < v ? a : b;
      }
    }
    if (s.box && !wall) {
      // from the nearest point of the box; its centre is no way out
      const near = (x: T, h: number) => {
        const v = A.n(x);
        return v > h
          ? A.sub(x, A.c(h))
          : v < -h
            ? A.add(x, A.c(h))
            : A.mul(x, A.c(0));
      };
      dx = near(dx, s.box[0]);
      dy = near(dy, s.box[1]);
      if (A.n(dx) === 0 && A.n(dy) === 0) {
        s.armed = false;
        continue;
      }
    }
    let past = false; // beyond its ends
    let far: ContactSpec["ends"]; // beyond the one that goes along as it stretches
    if (s.long) {
      const y = A.n(dy);
      past = y > 0 || y < -s.span!;
      if (!past) dy = A.mul(dy, A.c(0));
      else if (y < 0) {
        dy = A.add(dy, A.c(s.span!));
        far = s.ends;
      }
    }
    if (s.inside && A.n(dy) > 0) continue;
    if (wall) {
      nx = A.c(wall[0]);
      ny = A.c(wall[1]);
      gap = A.sub(A.add(A.mul(nx, dx), A.mul(ny, dy)), A.c(R));
    } else {
      const d = A.sqrt(A.add(A.mul(dx, dx), A.mul(dy, dy)));
      nx = A.n(d) ? A.div(dx, d) : A.c(1);
      ny = A.n(d) ? A.div(dy, d) : A.c(0);
      gap = A.sub(d, A.c(R));
      if (inside) {
        nx = A.sub(A.c(0), nx);
        ny = A.sub(A.c(0), ny);
        gap = A.sub(A.c(0), gap);
      }
    }
    if (
      s.sector &&
      !faces(s, A.n(nx), A.n(ny)) &&
      !pastEnd(s, A.n(nx), A.n(ny), A.n(gap))
    ) {
      s.armed = undefined;
      s.sunk = 0;
      if (rest) s.hit = null;
      continue;
    }
    if (s.sunk) gap = A.sub(gap, A.c(rise(s, A.n(gap))));
    const g = A.n(gap);
    if (g > 0.25) {
      s.armed = true;
      if (!impact.fast) continue;
    }
    need?.(k);
    let vx = A.c(0);
    let vy = A.c(0);
    if (w)
      s.deps.forEach((j, i) => {
        vx = A.add(vx, A.mul(vals[at + 2 + 2 * i], w[j]));
        vy = A.add(vy, A.mul(vals[at + 3 + 2 * i], w[j]));
      });
    if (w && far)
      for (const [i, c] of far) vy = A.add(vy, A.mul(A.c(c), w[s.deps[i]]));
    const vn = A.add(A.mul(nx, vx), A.mul(ny, vy));
    approach(s, g, -A.n(vn));
    if (g > 0.25) continue;
    soon(g, A.n(vn));
    if (s.hard && g < 0.002) impact.firm = true;
    // a bar ends round: what slides over its end while pressed on it is let go bit by bit, not at
    // once; so does an open one for what was on it already
    if (g >= 0 || (past && s.open && !s.hit)) {
      s.armed = g >= 0;
      if (w) s.v0 = Math.max(0, -A.n(vn));
      if (rest) s.hit = null;
      continue;
    }
    // placed inside one another by hand: they part before they can touch
    if (s.armed === undefined && g > -lying(s) && outside) {
      s.armed = true;
      if (s.sector) {
        enter(s, g, w && -A.n(vn));
        if (s.sunk) gap = A.sub(gap, A.c(s.sunk));
        if (A.n(gap) >= 0) continue;
      }
    }
    if (!s.armed || g < -0.12) {
      s.armed = false;
      continue;
    }
    let vt = A.sub(A.mul(nx, vy), A.mul(ny, vx));
    if (w && s.rolls)
      for (const [j, R] of s.rolls) vt = A.sub(vt, A.mul(A.c(R), w[j]));
    if (rest && !s.hit) {
      const v = s.v0 ?? 0;
      // a thousandth is close enough, and keeps the table of dampings short
      const e = s.law
        ? Math.round(1e3 * s.law(Math.max(v, V_REST))) / 1e3
        : s.e;
      s.hit = { v, e, n: [A.n(nx), A.n(ny)], p: 0 };
      if (v > V_REST) {
        impact.log?.push(s);
        impact.heard?.(s, v);
      }
    }
    if (rest) s.hit!.p = -A.n(gap);
    if (s.joint) note(s, s.joint, A.n(gap));
    const om = stiffness(s);
    if (om > OMEGA) {
      impact.most = Math.min(impact.most, 0.05 / om);
      // come to rest on it, it needs no stiffer spring than any other
      if (rest && Math.abs(A.n(vn)) < V_REST && -A.n(gap) * om * om < 50)
        s.v0 = 0;
    }
    const [N, u, l] = normal(A, gap, vn, s.m, s.hit?.e ?? s.e, s.v0 ?? 0, om);
    const F = rub(A, s.mu, N, vt, s.along ?? s.m);
    U = A.add(U, u);
    lost = A.add(lost, A.add(l, A.mul(F, vt)));
    if (!rest) continue;
    const fx = A.add(A.mul(N, nx), A.mul(F, ny));
    const fy = A.sub(A.mul(N, ny), A.mul(F, nx));
    s.deps.forEach((j, i) => {
      rest[j] = A.sub(
        rest[j],
        A.add(A.mul(fx, vals[at + 2 + 2 * i]), A.mul(fy, vals[at + 3 + 2 * i]))
      );
    });
    if (far)
      for (const [i, c] of far)
        rest[s.deps[i]] = A.sub(rest[s.deps[i]], A.mul(fy, A.c(c)));
    if (s.rolls)
      for (const [j, R] of s.rolls) rest[j] = A.sub(rest[j], A.mul(F, A.c(R)));
  }
  return [U, lost];
}

/** what contactNumbers found: the energy pressed in, and the power lost */
export const pressed = {
  U: 0,
  lost: 0,
  /** while set: told of every touch, its push (x, y), its friction (x, y) and the heat of it, W */
  told: null as
    | null
    | ((
        s: ContactSpec,
        x: number,
        y: number,
        fx: number,
        fy: number,
        W: number
      ) => void),
};
/**
 * contactTerms for plain numbers. The same operations in the same order, so the same bits, but
 * written out: in a heap of forty balls nearly all the time goes into this. check-crowd.mjs
 * holds the two against each other. `vals` has every pair's place in `places`.
 */
export function contactNumbers(
  list: ContactSpec[],
  vals: Float64Array,
  w: Float64Array | null,
  rest: Float64Array | null,
  places: ArrayLike<number>,
  need?: (i: number) => void
) {
  round++;
  let U = 0;
  let lost = 0;
  for (let k = 0; k < list.length; k++) {
    const s = list[k];
    const at = places[k];
    const { deps } = s;
    let dx = vals[at];
    let dy = vals[at + 1];
    let wall = s.n;
    let { R } = s;
    let { inside } = s;
    if (s.run) {
      closest(s.run, dx, dy);
      if (found.wall) {
        wall = [found.x, found.y];
        R += found.o;
      } else {
        dx -= found.x;
        dy -= found.y;
        ({ inside } = found);
        R = inside ? found.r - R : found.r + R;
      }
    }
    const outside = !s.sector || dx * dx + dy * dy > R * R;
    if (s.solid) {
      const [a, b] = s.box!;
      const u = a - Math.abs(dx);
      const v = b - Math.abs(dy);
      if (u >= 0 && v >= 0) {
        wall = u < v ? [dx < 0 ? -1 : 1, 0] : [0, dy < 0 ? -1 : 1];
        R += u < v ? a : b;
      }
    }
    if (s.box && !wall) {
      const [a, b] = s.box;
      dx = dx > a ? dx - a : dx < -a ? dx + a : dx * 0;
      dy = dy > b ? dy - b : dy < -b ? dy + b : dy * 0;
      if (dx === 0 && dy === 0) {
        s.armed = false;
        continue;
      }
    }
    let past = false;
    let far: ContactSpec["ends"];
    if (s.long) {
      past = dy > 0 || dy < -s.span!;
      if (!past) dy = 0;
      else if (dy < 0) {
        dy += s.span!;
        far = s.ends;
      }
    }
    if (s.inside && dy > 0) continue;
    let nx: number, ny: number, gap: number;
    if (wall) {
      nx = wall[0];
      ny = wall[1];
      gap = nx * dx + ny * dy - R;
    } else {
      const d = Math.sqrt(dx * dx + dy * dy);
      nx = d ? dx / d : 1; // right on a bar's own line
      ny = d ? dy / d : 0;
      gap = d - R;
      if (inside) {
        nx = 0 - nx;
        ny = 0 - ny;
        gap = 0 - gap;
      }
    }
    if (s.sector && !faces(s, nx, ny) && !pastEnd(s, nx, ny, gap)) {
      s.armed = undefined;
      s.sunk = 0;
      if (rest) s.hit = null;
      continue;
    }
    if (s.sunk) gap -= rise(s, gap);
    if (gap > 0.25) {
      s.armed = true;
      if (!impact.fast) continue;
    }
    need?.(k);
    let vx = 0;
    let vy = 0;
    if (w)
      for (let i = 0; i < deps.length; i++) {
        const v = w[deps[i]];
        vx += vals[at + 2 + 2 * i] * v;
        vy += vals[at + 3 + 2 * i] * v;
      }
    if (w && far) for (const [i, c] of far) vy += c * w[deps[i]];
    const vn = nx * vx + ny * vy;
    approach(s, gap, -vn);
    if (gap > 0.25) continue;
    soon(gap, vn);
    if (s.hard && gap < 0.002) impact.firm = true;
    if (gap >= 0 || (past && s.open && !s.hit)) {
      s.armed = gap >= 0;
      if (w) s.v0 = Math.max(0, -vn);
      if (rest) s.hit = null;
      continue;
    }
    if (s.armed === undefined && gap > -lying(s) && outside) {
      s.armed = true;
      if (s.sector) {
        enter(s, gap, w && -vn);
        gap -= s.sunk!;
        if (gap >= 0) continue;
      }
    }
    if (!s.armed || gap < -0.12) {
      s.armed = false;
      continue;
    }
    let vt = nx * vy - ny * vx;
    if (w && s.rolls) for (const [j, R] of s.rolls) vt -= R * w[j];
    if (rest) {
      if (!s.hit) {
        const v = s.v0 ?? 0;
        const e = s.law
          ? Math.round(1e3 * s.law(Math.max(v, V_REST))) / 1e3
          : s.e;
        s.hit = { v, e, n: [nx, ny], p: 0 };
        if (v > V_REST) {
          impact.log?.push(s);
          impact.heard?.(s, v);
        }
      }
      s.hit.p = -gap;
    }
    if (s.joint) note(s, s.joint, gap);
    const om = stiffness(s);
    if (om > OMEGA) {
      impact.most = Math.min(impact.most, 0.05 / om);
      if (rest && Math.abs(vn) < V_REST && -gap * om * om < 50) s.v0 = 0;
    }
    // as in normal() and rub()
    const pen = 0 - gap;
    const spring = s.m * om * om * pen;
    let N = spring * (1 - dampOf(s.hit?.e ?? s.e, s.v0 ?? 0, pen, om) * vn);
    if (N < 0) N = 0;
    const most = s.mu * N;
    const vs = most / ((s.along ?? s.m) * STICK) + 1e-6;
    const F = most * (vt / Math.sqrt(vt * vt + vs * vs));
    U += 0.5 * (spring * pen);
    lost += (spring - N) * vn + F * vt;
    pressed.told?.(s, N * nx, N * ny, F * ny, -F * nx, F * vt);
    if (!rest) continue;
    const fx = N * nx + F * ny;
    const fy = N * ny - F * nx;
    for (let i = 0; i < deps.length; i++)
      rest[deps[i]] -= fx * vals[at + 2 + 2 * i] + fy * vals[at + 3 + 2 * i];
    if (far) for (const [i, c] of far) rest[deps[i]] -= fy * c;
    if (s.rolls) for (const [j, R] of s.rolls) rest[j] -= F * R;
  }
  pressed.U = U;
  pressed.lost = lost;
}

/** tanh by the exponential's series, halved ten times first */
function tanh<T>(A: Ar<T>, x: T): T {
  if (A.n(x) > 30) return A.c(1);
  const y = A.div(x, A.c(512)); // e^{2x} = (e^{x/512})^{1024}
  let term = A.c(1);
  let e = A.c(1);
  for (let i = 1; i < 16; i++) {
    term = A.div(A.mul(term, y), A.c(i));
    e = A.add(e, term);
  }
  for (let i = 0; i < 10; i++) e = A.mul(e, e);
  return A.div(A.sub(e, A.c(1)), A.add(e, A.c(1)));
}

/**
 * The rope over a disk between two free blocks. While it wraps the disk its
 * length is two tangents and an arc; once a block has been pulled round far
 * enough the arc is gone and the rope runs straight from block to block.
 * The disk grips the rope by the capstan law, T₁/T₂ ≤ e^{μβ}, so a slack rope
 * slips. The blocks also meet the rim: that is where a light one jams, or is
 * dragged over the top when the pull beats its weight and the friction.
 */
export function winchTerms<T>(
  A: Ar<T>,
  s: WinchSpec,
  q: ArrayLike<T>,
  w: ArrayLike<T> | null,
  rest: T[] | null,
  view: WinchView | null
): [T, T] {
  const zero = A.c(0);
  const neg = (x: T) => A.sub(zero, x);
  const V = (i: number) => (w && i >= 0 ? w[i] : zero);
  const push = (i: number, f: T) => {
    if (rest) rest[i] = A.sub(rest[i], f);
  };
  const R = A.c(s.R);
  const om = V(s.th);
  let U = zero;
  let lost = zero;
  // each block as seen from the axle; its angle is followed round, not cut
  const side = (ix: number, iy: number, key: "fa" | "fb") => {
    const x = A.sub(q[ix], A.c(s.X));
    const y = A.sub(q[iy], A.c(s.Y));
    const d2 = A.add(A.mul(x, x), A.mul(y, y));
    const d = A.sqrt(d2);
    let f = A.atan2(y, x);
    const turns = Math.round((s.loose[key] - A.n(f)) / (2 * Math.PI));
    if (turns) {
      // 2π as four right angles, exact in either arithmetic
      const right = A.atan2(A.c(1), zero);
      f = A.add(f, A.mul(A.c(4 * turns), right));
    }
    if (rest) s.loose[key] = A.n(f);
    const t2 = A.sub(d2, A.mul(R, R));
    const l = A.n(t2) > 0 ? A.sqrt(t2) : zero;
    return { x, y, d, f, l, a: A.atan2(l, R) };
  };
  const a = side(s.xa, s.ya, "fa");
  const b = side(s.xb, s.yb, "fb");
  const wrap = A.sub(A.sub(A.sub(a.f, b.f), a.a), b.a);
  const on = A.n(wrap) > 0;
  // unit vectors along the rope, away from the disk (or from the other block)
  let ax: T, ay: T, bx: T, by: T, L: T;
  const ta = A.sub(a.f, a.a);
  const tb = A.add(b.f, b.a);
  if (on) {
    const [sa, ca] = A.sincos(ta);
    const [sb, cb] = A.sincos(tb);
    ax = neg(sa);
    ay = ca;
    bx = sb;
    by = neg(cb);
    L = A.add(A.add(a.l, b.l), A.mul(R, wrap));
  } else {
    const dx = A.sub(a.x, b.x);
    const dy = A.sub(a.y, b.y);
    L = A.sqrt(A.add(A.mul(dx, dx), A.mul(dy, dy)));
    ax = A.div(dx, L);
    ay = A.div(dy, L);
    bx = neg(ax);
    by = neg(ay);
  }
  const va = A.add(A.mul(ax, V(s.xa)), A.mul(ay, V(s.ya)));
  const vb = A.add(A.mul(bx, V(s.xb)), A.mul(by, V(s.yb)));
  const Ld = A.add(va, vb);
  const st = A.sub(L, A.c(s.loose.L0));
  soon(Math.abs(A.n(st)), A.n(Ld));
  let Te = zero;
  if (A.n(st) > 0) {
    // the rope's own damping: a jerk dies out within a few cycles
    const me = (s.ma * s.mb) / (s.ma + s.mb);
    const c = A.div(
      A.mul(A.c(2 * 0.3 * Math.sqrt(ROPE_K * me)), st),
      A.add(st, A.c(P0))
    );
    const el = A.mul(A.c(ROPE_K), st);
    Te = A.add(el, A.mul(c, Ld));
    if (A.n(Te) < 0) Te = zero;
    U = A.mul(A.c(0.5), A.mul(el, st));
    lost = A.mul(A.sub(Te, el), Ld);
    // the disk's grip
    let half = zero;
    if (on && s.Mp > 0) {
      const slip = A.sub(A.mul(A.c(0.5), A.sub(va, vb)), A.mul(R, om));
      const most = A.mul(
        A.mul(A.c(2), Te),
        tanh(A, A.mul(A.c(s.mu / 2), wrap))
      );
      if (A.n(most) > 0) {
        const x = A.div(
          A.mul(A.c(450 * Math.min(s.Mp, 2 * s.ma, 2 * s.mb)), slip),
          most
        );
        const f = A.div(A.mul(most, x), A.sqrt(A.add(A.c(1), A.mul(x, x))));
        half = A.mul(A.c(0.5), f);
        push(s.th, A.mul(f, R));
        lost = A.add(lost, A.mul(f, slip));
      }
    }
    const Ta = A.add(Te, half);
    const Tb = A.sub(Te, half);
    push(s.xa, neg(A.mul(Ta, ax)));
    push(s.ya, neg(A.mul(Ta, ay)));
    push(s.xb, neg(A.mul(Tb, bx)));
    push(s.yb, neg(A.mul(Tb, by)));
  }
  // the blocks against the turning rim, then against each other
  const v0 = (s.v0 ??= [0, 0, 0]);
  const off = (s.off ??= [true, true, true]);
  for (const [o, r, m, ix, iy, hit] of [
    [a, s.ra, s.ma, s.xa, s.ya, 0],
    [b, s.rb, s.mb, s.xb, s.yb, 1],
  ] as const) {
    const gap = A.sub(o.d, A.c(s.R + r));
    if (!s.collide) break;
    if (A.n(gap) >= -1e-3) off[hit] = false;
    if (off[hit] || A.n(gap) > 0.25) continue;
    const nx = A.div(o.x, o.d);
    const ny = A.div(o.y, o.d);
    const vn = A.add(A.mul(nx, V(ix)), A.mul(ny, V(iy)));
    const vt = A.sub(A.sub(A.mul(nx, V(iy)), A.mul(ny, V(ix))), A.mul(R, om));
    soon(A.n(gap), A.n(vn));
    if (A.n(gap) >= 0) {
      if (w) v0[hit] = Math.max(0, -A.n(vn));
      continue;
    }
    const [N, u, l] = normal(A, gap, vn, m, s.e, v0[hit]);
    const F = rub(A, s.mu, N, vt, m);
    U = A.add(U, u);
    lost = A.add(lost, A.add(l, A.mul(F, vt)));
    push(ix, A.add(A.mul(N, nx), A.mul(F, ny)));
    push(iy, A.sub(A.mul(N, ny), A.mul(F, nx)));
    if (s.Mp > 0) push(s.th, A.mul(F, R));
  }
  {
    const dx = A.sub(a.x, b.x);
    const dy = A.sub(a.y, b.y);
    const d = A.sqrt(A.add(A.mul(dx, dx), A.mul(dy, dy)));
    const gap = A.sub(d, A.c(s.ra + s.rb));
    if (A.n(gap) >= -1e-3) off[2] = false;
    if (s.collide && !off[2] && A.n(gap) < 0.25) {
      const nx = A.div(dx, d);
      const ny = A.div(dy, d);
      const ux = A.sub(V(s.xa), V(s.xb));
      const uy = A.sub(V(s.ya), V(s.yb));
      const vn = A.add(A.mul(nx, ux), A.mul(ny, uy));
      const vt = A.sub(A.mul(nx, uy), A.mul(ny, ux));
      soon(A.n(gap), A.n(vn));
      if (A.n(gap) >= 0) {
        if (w) v0[2] = Math.max(0, -A.n(vn));
      } else {
        const m = (s.ma * s.mb) / (s.ma + s.mb);
        const [N, u, l] = normal(A, gap, vn, m, s.e, v0[2]);
        const F = rub(A, s.mu, N, vt, m);
        U = A.add(U, u);
        lost = A.add(lost, A.add(l, A.mul(F, vt)));
        const fx = A.add(A.mul(N, nx), A.mul(F, ny));
        const fy = A.sub(A.mul(N, ny), A.mul(F, nx));
        push(s.xa, fx);
        push(s.ya, fy);
        push(s.xb, neg(fx));
        push(s.yb, neg(fy));
      }
    }
  }
  if (view)
    Object.assign(view, {
      part: s.part,
      slack: Math.max(0, -A.n(st)),
      tension: A.n(Te),
      on,
      ta: A.n(ta),
      tb: A.n(tb),
    });
  return [U, lost];
}

// ---------------------------------------------------------------- resistances

/** What acts on the whole board rather than on one part. */
export interface Env {
  /** bodies meet each other, walls and the ground */
  collide: boolean;
  /** the air's density, kg/m³ (0: none; 1.2 at sea level) */
  air: number;
  /** its viscosity, Pa·s, when it is not air */
  eta?: number;
  /** wind along x, m/s */
  wind: number;
  /** motors of a circuit that turn something */
  rotors?: readonly Rotor[];
}
export const STILL: Env = { collide: true, air: 0, wind: 0 };

/**
 * Coulomb friction where two parts slide or turn on each other. The surface slides at
 *   v = reach (q̇ᵢ − Σ q̇ⱼ),  j in `minus`: a hinge rubs by how its two sides turn on each other.
 * It either holds (v = 0, and the friction is whatever that takes, up to μs N) or slides against
 * μ(v) N, with μs falling to μk within some centimetres a second (Stribeck).
 */
export interface DrySpec {
  part: string;
  i: number;
  minus: number[];
  /** how much of those q̇ⱼ its other side turns by: 1 unless that is a gear which others turn */
  share?: number;
  reach: number;
  mus: number;
  muk: number;
  /** a plain friction torque instead of μN */
  torque?: number;
  /**
   * The load pressed across the surface, N = rest + Σ rowⱼ q̈ⱼ: Lagrange's equation for moving
   * the part, and all it carries, straight off the surface. So it follows what swings on top.
   */
  load?: { row: Expr[]; rest: Expr };
  /** guided on both sides (a channel): |N| rubs. Otherwise it lifts off where N < 0 */
  both: boolean;
}
/** Air on a body: ½ρC_dA|v|v and Stokes' 6πηr v, v relative to the wind. */
export interface AirSpec {
  part: string;
  dx: Expr;
  dy: Expr;
  deps: number[];
  quad: number;
  lin: number;
  wind: number;
  /** the wind at its own place, on top of the board's: set as it goes (meet.js) */
  gust?: number[];
  /** how much of it is in this air, and not in a tub: 1 unless said */
  share?: number;
}

/** the speed of one surface on the other */
export function slip<T>(A: Ar<T>, s: DrySpec, w: ArrayLike<T>): T {
  let v = w[s.i];
  for (const j of s.minus)
    v = A.sub(v, s.share === undefined ? w[j] : A.mul(A.c(s.share), w[j]));
  return A.mul(A.c(s.reach), v);
}
/** μ at that speed */
const gripAt = <T>(A: Ar<T>, s: DrySpec, v: T): T => {
  const x = A.mul(v, A.c(20));
  return A.add(
    A.c(s.muk),
    A.div(A.c(s.mus - s.muk), A.add(A.c(1), A.mul(x, x)))
  );
};

/** A small system of equations by elimination; a row that says nothing leaves its unknown 0 */
function small<T>(A: Ar<T>, M: T[][], b: T[]): T[] {
  const n = b.length;
  const x: T[] = new Array(n).fill(A.c(0));
  const dead: boolean[] = [];
  const size = Math.max(...M.map((r, i) => Math.abs(A.n(r[i]))));
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++)
      if (Math.abs(A.n(M[r][i])) > Math.abs(A.n(M[p][i]))) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    [b[i], b[p]] = [b[p], b[i]];
    if ((dead[i] = !(Math.abs(A.n(M[i][i])) > 1e-13 * size))) continue;
    for (let r = i + 1; r < n; r++) {
      const f = A.div(M[r][i], M[i][i]);
      for (let c = i; c < n; c++) M[r][c] = A.sub(M[r][c], A.mul(f, M[i][c]));
      b[r] = A.sub(b[r], A.mul(f, b[i]));
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    if (dead[i]) continue;
    let s = b[i];
    for (let c = i + 1; c < n; c++) s = A.sub(s, A.mul(M[i][c], x[c]));
    x[i] = A.div(s, M[i][i]);
  }
  return x;
}

/**
 * The friction F of every surface, all at once, for a machine that would accelerate by z without
 * it. `mode` says how each one is: 0 holds, ±1 slides that way. A friction F of surface l changes
 * the accelerations by −Y[l] F, with Y[l] = M⁻¹aₗ and aₗ the way that surface slides. So
 *   holding:  aₖ·(z − ΣY F) = 0
 *   sliding:  Fₖ = ± μ N,  and N hangs on the accelerations too.
 * `loads` has N's rest and its row for each. Changes z into the true accelerations and gives
 * [F, the most it could be, N] for each surface.
 */
export function dryForces<T>(
  A: Ar<T>,
  dry: DrySpec[],
  mode: ArrayLike<number>,
  loads: T[][],
  Y: ArrayLike<T>[],
  z: T[] | Float64Array,
  w: ArrayLike<T>
): [T, T, T][] {
  const zero = A.c(0);
  const along = (s: DrySpec, x: ArrayLike<T>) => slip(A, s, x);
  const press = (k: number, x: ArrayLike<T>) => {
    let N = zero;
    for (let j = 1; j < loads[k].length; j++)
      N = A.add(N, A.mul(loads[k][j], x[j - 1]));
    return N;
  };
  const mu = dry.map((s, k) => gripAt(A, s, mode[k] ? slip(A, s, w) : zero));
  const N0 = dry.map((s, k) =>
    s.torque ? A.c(s.torque) : A.add(loads[k][0], press(k, z as ArrayLike<T>))
  );
  const share = dry.map((s, k) =>
    Y.map((y) => (s.torque ? zero : press(k, y)))
  );
  // which side of a guide is pressed: found by trying, it settles in a round or two
  const side = N0.map((N) => (A.n(N) < 0 ? -1 : 1));
  let F: T[] = [];
  let N: T[] = [];
  for (let go = 0; go < 8; go++) {
    const M = dry.map((s, k) =>
      Y.map((y, l) => {
        if (!mode[k]) return along(s, y);
        const own = A.c(k === l ? 1 : 0);
        if (side[k] < 0 && !dry[k].both) return own;
        return A.add(
          own,
          A.mul(A.mul(A.c(mode[k] * side[k]), mu[k]), share[k][l])
        );
      })
    );
    const b = dry.map((s, k) =>
      !mode[k]
        ? along(s, z as ArrayLike<T>)
        : side[k] < 0 && !s.both
          ? zero
          : A.mul(A.mul(A.c(mode[k] * side[k]), mu[k]), N0[k])
    );
    F = small(A, M, b);
    N = N0.map((x, k) =>
      F.reduce((s, f, l) => A.sub(s, A.mul(share[k][l], f)), x)
    );
    let same = true;
    N.forEach((x, k) => {
      const now = A.n(x) < 0 ? -1 : 1;
      if (now !== side[k]) same = false;
      side[k] = now;
    });
    if (same) break;
  }
  for (let i = 0; i < z.length; i++)
    for (let l = 0; l < F.length; l++)
      (z as T[])[i] = A.sub((z as T[])[i], A.mul(Y[l][i], F[l]));
  return dry.map((s, k) => {
    const n = side[k] < 0 ? (s.both ? A.sub(zero, N[k]) : zero) : N[k];
    return [F[k], A.mul(mu[k], n), n];
  });
}

/** room for `dryNumbers`, for k surfaces */
export const dryRoom = (k: number) => ({
  mu: new Float64Array(k),
  N0: new Float64Array(k),
  share: new Float64Array(k * k),
  side: new Float64Array(k),
  M: new Float64Array(k * k),
  b: new Float64Array(k),
  F: new Float64Array(k),
  N: new Float64Array(k),
  dead: new Uint8Array(k),
});

/**
 * `dryForces` in plain numbers, step for step the same (check-machines.mjs holds it to the last
 * bit): this is asked seven times in every step. `at[k]` is where surface k's load begins in
 * `loads`.
 */
export function dryNumbers(
  dry: DrySpec[],
  mode: ArrayLike<number>,
  loads: ArrayLike<number>,
  at: ArrayLike<number>,
  Y: ArrayLike<number>[],
  z: Float64Array,
  w: ArrayLike<number>,
  room: ReturnType<typeof dryRoom>
): [number, number, number][] {
  const K = dry.length;
  const n = z.length;
  const { mu, N0, share, side, M, b, F, N, dead } = room;
  for (let k = 0; k < K; k++) {
    const s = dry[k];
    const o = at[k] + 1;
    let v = 0;
    if (mode[k]) {
      v = w[s.i];
      for (let i = 0; i < s.minus.length; i++)
        v -= (s.share ?? 1) * w[s.minus[i]];
      v *= s.reach;
    }
    v *= 20;
    mu[k] = s.muk + (s.mus - s.muk) / (1 + v * v);
    if (s.torque) {
      N0[k] = s.torque;
      for (let l = 0; l < K; l++) share[k * K + l] = 0;
    } else {
      let sum = 0;
      if (s.load) for (let j = 0; j < n; j++) sum += loads[o + j] * z[j];
      N0[k] = loads[o - 1] + sum;
      for (let l = 0; l < K; l++) {
        const y = Y[l];
        sum = 0;
        if (s.load) for (let j = 0; j < n; j++) sum += loads[o + j] * y[j];
        share[k * K + l] = sum;
      }
    }
    side[k] = N0[k] < 0 ? -1 : 1;
  }
  for (let go = 0; go < 8; go++) {
    for (let k = 0; k < K; k++) {
      const s = dry[k];
      if (!mode[k]) {
        for (let l = 0; l <= K; l++) {
          const x = l < K ? Y[l] : z;
          let v = x[s.i];
          for (let i = 0; i < s.minus.length; i++)
            v -= (s.share ?? 1) * x[s.minus[i]];
          v *= s.reach;
          if (l < K) M[k * K + l] = v;
          else b[k] = v;
        }
      } else {
        const off = side[k] < 0 && !s.both;
        const c = mode[k] * side[k] * mu[k];
        for (let l = 0; l < K; l++)
          M[k * K + l] = (k === l ? 1 : 0) + (off ? 0 : c * share[k * K + l]);
        b[k] = off ? 0 : c * N0[k];
      }
    }
    // elimination; a row that says nothing leaves its unknown 0
    let size = 0;
    for (let i = 0; i < K; i++) size = Math.max(size, Math.abs(M[i * K + i]));
    for (let i = 0; i < K; i++) {
      let top = i;
      for (let r = i + 1; r < K; r++)
        if (Math.abs(M[r * K + i]) > Math.abs(M[top * K + i])) top = r;
      if (top !== i) {
        for (let c = 0; c < K; c++) {
          const x = M[i * K + c];
          M[i * K + c] = M[top * K + c];
          M[top * K + c] = x;
        }
        const x = b[i];
        b[i] = b[top];
        b[top] = x;
      }
      dead[i] = Math.abs(M[i * K + i]) > 1e-13 * size ? 0 : 1;
      if (dead[i]) continue;
      for (let r = i + 1; r < K; r++) {
        const f = M[r * K + i] / M[i * K + i];
        for (let c = i; c < K; c++) M[r * K + c] -= f * M[i * K + c];
        b[r] -= f * b[i];
      }
    }
    for (let i = K - 1; i >= 0; i--) {
      let x = 0;
      if (!dead[i]) {
        x = b[i];
        for (let c = i + 1; c < K; c++) x -= M[i * K + c] * F[c];
        x /= M[i * K + i];
      }
      F[i] = x;
    }
    let same = true;
    for (let k = 0; k < K; k++) {
      let x = N0[k];
      for (let l = 0; l < K; l++) x -= share[k * K + l] * F[l];
      N[k] = x;
      const now = x < 0 ? -1 : 1;
      if (now !== side[k]) same = false;
      side[k] = now;
    }
    if (same) break;
  }
  for (let i = 0; i < n; i++)
    for (let l = 0; l < K; l++) z[i] -= Y[l][i] * F[l];
  const out: [number, number, number][] = [];
  for (let k = 0; k < K; k++) {
    const x = side[k] < 0 ? (dry[k].both ? 0 - N[k] : 0) : N[k];
    out.push([F[k], mu[k] * x, x]);
  }
  return out;
}

/** Adds the air's drag to `rest`; returns the power that turns to heat and the power the wind puts in. */
export function airTerms<T>(
  A: Ar<T>,
  air: AirSpec[],
  vals: ArrayLike<T>,
  w: ArrayLike<T>,
  rest: T[] | null
): [T, T] {
  const zero = A.c(0);
  let lost = zero;
  let given = zero;
  let at = 0;
  for (const s of air) {
    let vx = zero;
    let vy = zero;
    s.deps.forEach((j, k) => {
      vx = A.add(vx, A.mul(vals[at + 2 * k], w[j]));
      vy = A.add(vy, A.mul(vals[at + 2 * k + 1], w[j]));
    });
    const rx = A.sub(vx, A.c(s.wind + (s.gust?.[0] ?? 0)));
    const ry = A.sub(vy, A.c(s.gust?.[1] ?? 0));
    const sp = A.sqrt(A.add(A.add(A.mul(rx, rx), A.mul(ry, ry)), A.c(1e-30)));
    const on = s.share ?? 1;
    const k = A.add(A.c(on * s.lin), A.mul(A.c(on * s.quad), sp));
    const fx = A.mul(k, rx);
    const fy = A.mul(k, ry);
    // what is rubbed through the air turns to heat; the work of the wind itself is put in from outside
    lost = A.add(lost, A.add(A.mul(fx, rx), A.mul(fy, ry)));
    given = A.sub(given, A.add(A.mul(fx, A.sub(vx, rx)), A.mul(fy, A.sub(vy, ry)))); // prettier-ignore
    if (rest)
      s.deps.forEach((j, i) => {
        rest[j] = A.add(
          rest[j],
          A.add(A.mul(fx, vals[at + 2 * i]), A.mul(fy, vals[at + 2 * i + 1]))
        );
      });
    at += 2 * s.deps.length;
  }
  return [lost, given];
}
