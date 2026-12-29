/**
 * Bars, beams, ropes and joints that may close loops: linkages, trusses, strings. One method for all.
 *
 * The coordinates are the places of the joints. A straight bar's kinetic energy is exact in them:
 * T = m/6 (|v_a|² + v_a·v_b + |v_b|²). Every bar stretches as its material does, so no bar is a special
 * case and too many bars do no harm.
 *
 * One step finds the places at its end from Newton's law at its middle, with the force of a bar taken as
 * N = k((l₀+l₁)/2 − L) along r₀+r₁ (Simo, Tarnow; Gonzalez). Its work is then exactly the energy the bar
 * stores, whatever the step: energy and turning momentum are kept to rounding. N is solved for beside the
 * places, so steel is no harder than rubber. The ground pushes by the same rule, straight or round.
 */
import { closest, near, type Arc, type Place } from "./curve";

const { max, min, sqrt, abs } = Math;
/** √(a² + b²): Math.hypot guards against numbers there are none of here, and takes seven times as long */
const hypot = (a: number, b: number) => sqrt(a * a + b * b);

export interface FrameNode {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  /** what it weighs besides its bars, kg */
  m: number;
  /** a rotor's share, which turns with it but has no weight here, kg */
  extra?: number;
  /** 0: free. 1: slides along `ang`. 2: fixed */
  hold: 0 | 1 | 2;
  ang: number;
  /** its radius, for the ground and the air, m */
  R: number;
  /** a fixed one that a hand carries along, and where to */
  to?: Place;
}
/** what turns a stick about its first end */
export interface Spin {
  /** a motor of its own: the speed it keeps, rad/s, and the most torque it has for that, N·m */
  om?: number;
  max?: number;
  /** a motor from elsewhere: its torque, and its friction, N·m·s */
  T: number;
  b: number;
  /** the torque and the speed in the last step */
  now: number;
  is: number;
}
export interface Stick {
  a: number;
  b: number;
  /** at rest, m */
  L: number;
  m: number;
  /** N/m and N·s/m */
  k: number;
  c: number;
  /** it can only pull */
  slack?: boolean;
  /** a spring: no condition on how the frame can move */
  soft?: boolean;
  /** how much of it the air meets, m */
  wide: number;
  /** a ram: its length goes as L(1 + A sin(2πft + ph)) */
  beat?: { A: number; f: number; ph: number };
  spin?: Spin;
}
/** a stick, and what the solver keeps of it */
interface Rod extends Stick {
  N: number;
  l0: number;
  L0: number;
  L1: number;
  /** the last guess of its length and direction */
  lp: number;
  ex: number;
  ey: number;
  /** across it, half a step on */
  px: number;
  py: number;
  /** its own motor: how fast it turned at the start, which way it turns it, how far behind it is and how the one grows with the other */
  om0: number;
  way: number;
  less: number;
  rise: number;
}
/** ½c|Σ Wᵢrᵢ − t|², with Wᵢ a turn and a scale: bending, and joints that hold an angle */
export interface Bend {
  c: number;
  /** its loss: how late its push is, s */
  tau: number;
  tx: number;
  ty: number;
  w: [node: number, a: number, b: number][];
}
export interface FrameGround {
  curve: readonly Arc[];
  mu: number;
  /** how much of its speed something comes back with, 0…1 */
  e: number;
}
export interface FrameWorld {
  g: number;
  air: number;
  grounds: readonly FrameGround[];
}
/** a place of the frame against a ground */
interface Touch {
  i: number;
  mu: number;
  /** its loss, as (d of the law below) / (the speed it came with) */
  loss: number;
  k: number;
  /** out of the ground, when it was last looked at */
  nx: number;
  ny: number;
  /** straight: n·r = o. Round: about c, and which side of it is free */
  round: boolean;
  o: number;
  cx: number;
  cy: number;
  r: number;
  side: number;
  /** which way it rubs, how fast it slipped and how that grows: an unknown of its own */
  way: number;
  slip: number;
  rise: number;
  /** touched in this step, the push, and what the ground stores of it */
  on: boolean;
  fx: number;
  fy: number;
  U: number;
  U0: number;
  fresh: boolean;
}

/** what comes back at the least: less would take steps far shorter than a touch */
const LEAST = 0.1;
/**
 * F = kx(1 + μẋ) comes back with the share e of its speed v₀, for any k, where d = μv₀ solves
 * (1 + d)/(1 − de) = exp(d(1 + e)): from m v dv = −F dx, in and out (Hunt and Crossley's force).
 */
export function lossFor(e: number): number {
  if (e >= 1) return 0;
  const s = max(e, LEAST);
  let [lo, hi] = [0, 1 / s];
  for (let i = 0; i < 60; i++) {
    const d = (lo + hi) / 2;
    if (Math.log(1 + d) - Math.log(1 - d * s) < d * (1 + s)) lo = d;
    else hi = d;
  }
  return lo;
}
/** how firm the ground is beside what rests on it, 1/s² */
const FIRM = 2.5e5;
/** slower than this nothing is thrown back, m/s */
const GENTLE = 0.05;
/** how far from the ground a place is looked at, m */
const REACH = 0.02;
/** further into the ground than this it is on the other side, m */
const THROUGH = 0.3;

/** a hand's spring: which place, and where to */
export interface Pull {
  i: number;
  x: number;
  y: number;
}

export class FrameBody {
  readonly sticks: Rod[];
  t = 0;
  /** joules that motors and hands put in, and that friction and the air took out */
  given = 0;
  lost = 0;
  /** degrees of freedom of the solver, and how far the matrix reaches from its diagonal */
  readonly n: number;
  private readonly b: number;
  private readonly w: number;
  /** each place's free directions: their rows, and which way they are */
  private readonly d: Int32Array;
  private readonly e: Float64Array;
  /** how far each row reaches with what elimination fills in: past it all is zero */
  private readonly far: Int32Array;
  private readonly A: Float64Array;
  private readonly M: Float64Array;
  private readonly r: Float64Array;
  private readonly u: Float64Array;
  private readonly wideM: number;
  private readonly x0: Float64Array;
  /** where everything is, [x₀, y₀, x₁, …], and how fast it goes */
  readonly x: Float64Array;
  readonly v: Float64Array;
  /** how the speeds changed over the last step */
  readonly acc: Float64Array;
  private readonly f: Float64Array;
  private readonly steady: Float64Array;
  private readonly wind: Float64Array;
  readonly mass: Float64Array;
  readonly heavy: number;
  private readonly keep: { x: Float64Array; v: Float64Array; s: Float64Array }[] = []; // prettier-ignore
  private touches: Touch[] = [];
  private readonly known = new Map<number, Touch>();
  /** how far each place still has to go before it can meet each ground */
  private room = new Float64Array(0);
  private seen: readonly FrameGround[] = [];
  private round = 0;
  pull: Pull | undefined;
  /** the step that the matrix was last solved for, s */
  private solved = 0;
  /** what the ground stores now, J */
  private pressed = 0;

  constructor(
    readonly nodes: readonly FrameNode[],
    sticks: readonly Stick[],
    readonly bends: readonly Bend[]
  ) {
    const n = nodes.length;
    this.sticks = sticks.map(
      (s): Rod => ({
        ...s,
        ...{ N: 0, l0: s.L, L0: s.L, L1: s.L, lp: s.L, ex: 1, ey: 0 },
        ...{ px: 0, py: 1, om0: 0, way: 0, less: 0, rise: 0 },
      })
    );
    // neighbours share a row in the matrix; numbering them outwards keeps it thin
    const next = nodes.map(() => new Set<number>());
    const tie = (l: readonly number[]) => {
      for (const i of l) for (const j of l) if (i !== j) next[i].add(j);
    };
    for (const s of sticks) tie([s.a, s.b]);
    for (const b of bends) tie(b.w.map(([i]) => i));
    const order = numbering(next);
    this.d = new Int32Array(2 * n).fill(-1);
    this.e = new Float64Array(4 * n);
    let k = 0;
    for (const i of order) {
      const p = nodes[i];
      const a = p.hold === 1 ? p.ang : 0;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      this.e.set([c, s, -s, c], 4 * i);
      if (p.hold !== 2) this.d[2 * i] = k++;
      if (!p.hold) this.d[2 * i + 1] = k++;
    }
    this.n = k;
    this.far = Int32Array.from({ length: k }, (_, i) => i);
    let b = 1;
    nodes.forEach((_, i) => {
      for (const j of [i, ...next[i]])
        for (const p of [2 * i, 2 * i + 1])
          for (const q of [2 * j, 2 * j + 1]) {
            const [I, J] = [this.d[p], this.d[q]];
            if (I < 0 || J < 0) continue;
            b = max(b, abs(I - J));
            this.far[I] = max(this.far[I], J);
          }
    });
    for (let i = 0; i < k; i++)
      for (let j = i + 1; j <= this.far[i]; j++)
        this.far[j] = max(this.far[j], this.far[i]);
    this.b = b;
    this.w = 2 * b + 1;
    this.A = new Float64Array(k * this.w);
    this.M = new Float64Array(k * this.w);
    this.r = new Float64Array(k);
    this.u = new Float64Array(k);
    const all = () => new Float64Array(2 * n);
    [this.x0, this.x, this.v, this.acc] = [all(), all(), all(), all()];
    [this.f, this.steady, this.wind] = [all(), all(), all()];
    this.mass = Float64Array.from(nodes, (p) => p.m);
    nodes.forEach((p, i) => {
      const m = p.m + (p.extra ?? 0);
      this.addK(this.M, i, i, m, 0, 0, m);
    });
    for (const s of sticks) {
      const m = s.m / 3;
      this.addK(this.M, s.a, s.a, m, 0, 0, m);
      this.addK(this.M, s.b, s.b, m, 0, 0, m);
      this.addK(this.M, s.a, s.b, m / 2, 0, 0, m / 2);
      this.addK(this.M, s.b, s.a, m / 2, 0, 0, m / 2);
      this.mass[s.a] += s.m / 2;
      this.mass[s.b] += s.m / 2;
    }
    this.heavy = this.mass.reduce((x, y) => x + y, 0);
    let wide = 0;
    for (let i = 0; i < k; i++)
      for (let c = 0; c < this.w; c++)
        if (this.M[i * this.w + c]) wide = max(wide, abs(c - b));
    this.wideM = wide;
    nodes.forEach((p, i) => {
      this.x.set([p.x, p.y], 2 * i);
      if (p.hold === 2) return;
      const [vx, vy] = [p.vx ?? 0, p.vy ?? 0];
      if (p.hold === 0) this.v.set([vx, vy], 2 * i);
      else {
        const [c, s] = [this.e[4 * i], this.e[4 * i + 1]];
        const along = c * vx + s * vy;
        this.v.set([c * along, s * along], 2 * i);
      }
    });
  }

  // ---------------------------------------------------------------- the matrix
  /** a 2×2 block, turned into the two places' free directions */
  private addK(
    A: Float64Array,
    i: number,
    j: number,
    xx: number,
    xy: number,
    yx: number,
    yy: number
  ) {
    const { d, e, w, b } = this;
    if (e[4 * i] === 1 && e[4 * j] === 1) {
      // both free along x and y: nothing to turn
      const I = d[2 * i];
      const J = d[2 * j];
      const I2 = d[2 * i + 1];
      const J2 = d[2 * j + 1];
      if (I >= 0) {
        const at = I * w + b - I;
        if (J >= 0) A[at + J] += xx;
        if (J2 >= 0) A[at + J2] += xy;
      }
      if (I2 >= 0) {
        const at = I2 * w + b - I2;
        if (J >= 0) A[at + J] += yx;
        if (J2 >= 0) A[at + J2] += yy;
      }
      return;
    }
    for (let p = 0; p < 2; p++) {
      const I = d[2 * i + p];
      if (I < 0) continue;
      const a = e[4 * i + 2 * p];
      const c = e[4 * i + 2 * p + 1];
      const u = a * xx + c * yx;
      const v = a * xy + c * yy;
      for (let q = 0; q < 2; q++) {
        const J = d[2 * j + q];
        if (J >= 0)
          A[I * w + J - I + b] +=
            u * e[4 * j + 2 * q] + v * e[4 * j + 2 * q + 1];
      }
    }
  }
  /** a pair of ends pulled apart: +K on the diagonal, −K beside it */
  private addPair(
    a: number,
    b: number,
    xx: number,
    xy: number,
    yx: number,
    yy: number
  ) {
    const { A } = this;
    this.addK(A, a, a, xx, xy, yx, yy);
    this.addK(A, b, b, xx, xy, yx, yy);
    this.addK(A, a, b, -xx, -xy, -yx, -yy);
    this.addK(A, b, a, -xx, -xy, -yx, -yy);
  }
  /** solves A x = r in place, by elimination inside the band; what it divides by is kept in A */
  private solve() {
    const { A, r, n, w, b, far } = this;
    for (let i = 0; i < n; i++) {
      const row = i * w + b;
      const p = 1 / A[row];
      const top = far[i] + 1;
      const wide = top - i;
      for (let j = i + 1; j < top; j++) {
        const at = j * w + i - j + b;
        let f = A[at];
        if (f === 0) continue;
        f *= p;
        A[at] = f;
        for (let c = 1; c < wide; c++) A[at + c] -= f * A[row + c];
        r[j] -= f * r[i];
      }
    }
    this.back();
  }
  /** the same with a matrix that `solve` has worked through already */
  private again() {
    const { A, r, n, w, b, far } = this;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j <= far[i]; j++) r[j] -= A[j * w + i - j + b] * r[i];
    this.back();
  }
  private back() {
    const { A, r, n, w, b, far } = this;
    for (let i = n - 1; i >= 0; i--) {
      const row = i * w + b;
      let s = r[i];
      for (let c = 1, e = far[i] - i; c <= e; c++) s -= A[row + c] * r[i + c];
      r[i] = s / A[row];
    }
  }
  /** a force on every place, as one on every free direction */
  private inward(f: Float64Array) {
    const { d, e, r } = this;
    for (let k = 0; k < d.length; k++)
      if (d[k] >= 0) {
        const i = k >> 1;
        r[d[k]] = e[2 * k] * f[2 * i] + e[2 * k + 1] * f[2 * i + 1];
      }
  }
  /** how far the answer moves place i */
  private outward(i: number, k: 0 | 1) {
    const { d, e, r } = this;
    let s = 0;
    for (let p = 0; p < 2; p++) {
      const I = d[2 * i + p];
      if (I >= 0) s += e[4 * i + 2 * p + k] * r[I];
    }
    return s;
  }

  // ---------------------------------------------------------------- what pushes
  /** its own weight, and the air that its bars and balls move through */
  private loads({ g, air }: Pick<FrameWorld, "g" | "air">, h: number) {
    const { steady: G, wind: W, mass, v, x: X, nodes } = this;
    for (let i = 0; i < mass.length; i++) {
      G[2 * i] = 0;
      G[2 * i + 1] = -mass[i] * g;
    }
    if (!(air > 0)) return;
    W.fill(0);
    for (const s of this.sticks) {
      if (!s.wide) continue;
      const dx = X[2 * s.b] - X[2 * s.a];
      const dy = X[2 * s.b + 1] - X[2 * s.a + 1];
      const l = hypot(dx, dy) || 1;
      for (const i of [s.a, s.b]) {
        // the flow across the bar pushes it; along it, hardly
        const un = (v[2 * i] * dy - v[2 * i + 1] * dx) / l;
        const c = 0.5 * air * 1.1 * s.wide * 0.5 * l * abs(un);
        const F = (c * un) / (1 + (c * h) / mass[i]);
        W[2 * i] -= (F * dy) / l;
        W[2 * i + 1] += (F * dx) / l;
      }
    }
    nodes.forEach(({ R }, i) => {
      if (!R) return;
      const c = 0.5 * air * 0.47 * Math.PI * R * R * hypot(v[2 * i], v[2 * i + 1]); // prettier-ignore
      const k = c / (1 + (c * h) / mass[i]);
      W[2 * i] -= k * v[2 * i];
      W[2 * i + 1] -= k * v[2 * i + 1];
    });
    for (let q = 0; q < G.length; q++) G[q] += W[q];
  }
  /** N as the stretch at mid-step asks for, and how it grows with l₁ */
  private law(s: Rod, l1: number, h: number): [number, number] {
    const { k, l0 } = s;
    const L = (s.L0 + s.L1) / 2;
    if (s.slack && (l0 < s.L0 || l1 < s.L1)) {
      const a = max(0, l0 - s.L0);
      const c = max(0, l1 - s.L1);
      const D = l1 - l0;
      if (!a && !c) return [0, 0];
      let N = k * ((a + c) / 2);
      let K = k / 2;
      if (abs(D) > 1e-9 * s.L) {
        N = (0.5 * k * (c * c - a * a)) / D;
        K = (k * c - N) / D;
      }
      // its own friction, which can hold it back but never push
      const F = (s.c * (c - a)) / h;
      return N + F > 0 ? [N + F, c ? K + s.c / h : K] : [0, 0];
    }
    const N = k * ((l0 + l1) / 2 - L) + (s.c * (l1 - s.L1 - (l0 - s.L0))) / h;
    // a taut rope that shortens fast goes limp before its friction could push
    return s.slack && N < 0 ? [0, 0] : [N, k / 2 + s.c / h];
  }
  private stick(s: Rod, h: number) {
    const { x0, x: x1, f } = this;
    const { a, b } = s;
    const rx = x1[2 * b] - x1[2 * a];
    const ry = x1[2 * b + 1] - x1[2 * a + 1];
    const l1 = hypot(rx, ry) || 1e-12;
    const sum = s.l0 + l1;
    const ux = (rx + x0[2 * b] - x0[2 * a]) / sum;
    const uy = (ry + x0[2 * b + 1] - x0[2 * a + 1]) / sum;
    const ex = rx / l1;
    const ey = ry / l1;
    const [want, K] = this.law(s, l1, h);
    const N = s.slack ? want : s.N;
    s.ex = ex;
    s.ey = ey;
    s.lp = l1;
    // the force once N is what the law asks for at these places
    f[2 * a] += want * ux;
    f[2 * a + 1] += want * uy;
    f[2 * b] -= want * ux;
    f[2 * b + 1] -= want * uy;
    const t = N / sum;
    this.addPair(
      a,
      b,
      K * ux * ex + t * (1 - ux * ex),
      K * ux * ey - t * ux * ey,
      K * uy * ex - t * uy * ex,
      K * uy * ey + t * (1 - uy * ey)
    );
    if (!s.spin) return;
    const vx = (rx - x0[2 * b] + x0[2 * a]) / h;
    const vy = (ry - x0[2 * b + 1] + x0[2 * a + 1]) / h;
    const om = (vx * s.px + vy * s.py) / s.l0;
    const S = s.spin;
    let T = S.T - S.b * om;
    let D = S.b;
    if (S.om !== undefined) {
      // it gives way by 2 % at 0.7 of its most torque, and never has more. The slope is found as for
      // what rubs, below
      const most = S.max ?? 0;
      // by the speed that the step ends with: by that in its middle it would swing about its mark for ever
      const less = S.om - (2 * om - s.om0);
      const size = hypot(less, 0.02 * abs(S.om) + 0.02);
      const w = less / size;
      const dual = this.round
        ? max(-1, min(1, s.way + s.rise * (less - s.less)))
        : 0;
      s.way = w;
      s.less = less;
      s.rise = max(0, 1 - dual * w) / size;
      T = most * w;
      D = 2 * most * s.rise;
    }
    S.now = T;
    S.is = om;
    const F = T / s.l0;
    f[2 * b] += F * s.px;
    f[2 * b + 1] += F * s.py;
    f[2 * a] -= F * s.px;
    f[2 * a + 1] -= F * s.py;
    const q = D / (s.l0 * s.l0 * h);
    if (q)
      this.addPair(
        a,
        b,
        q * s.px * s.px,
        q * s.px * s.py,
        q * s.px * s.py,
        q * s.py * s.py
      );
  }
  /** the bar's force after the places have moved: a straight-line guess from the last */
  private tension(s: Rod, h: number) {
    const { x } = this;
    const rx = x[2 * s.b] - x[2 * s.a];
    const ry = x[2 * s.b + 1] - x[2 * s.a + 1];
    if (s.slack) {
      [s.N] = this.law(s, hypot(rx, ry), h);
      return;
    }
    const [N, K] = this.law(s, s.lp, h);
    s.N = N + K * ((rx - s.lp * s.ex) * s.ex + (ry - s.lp * s.ey) * s.ey);
  }
  private bend({ c, tau, tx, ty, w }: Bend, h: number) {
    const { x0, x: x1, f, A } = this;
    const D = (c * tau) / h;
    let [X, Y, U, V] = [-tx, -ty, 0, 0];
    for (const [i, a, b] of w) {
      const mx = (x0[2 * i] + x1[2 * i]) / 2;
      const my = (x0[2 * i + 1] + x1[2 * i + 1]) / 2;
      const dx = x1[2 * i] - x0[2 * i];
      const dy = x1[2 * i + 1] - x0[2 * i + 1];
      X += a * mx - b * my;
      Y += b * mx + a * my;
      U += a * dx - b * dy;
      V += b * dx + a * dy;
    }
    const Fx = c * X + D * U;
    const Fy = c * Y + D * V;
    const K = c / 2 + D;
    for (const [i, a, b] of w) {
      f[2 * i] -= a * Fx + b * Fy;
      f[2 * i + 1] -= a * Fy - b * Fx;
      for (const [j, p, s] of w) {
        const u = K * (a * p + b * s);
        const z = K * (b * p - a * s);
        this.addK(A, i, j, u, z, -z, u);
      }
    }
  }

  // ---------------------------------------------------------------- the ground
  /** which places can meet the ground in this step, and what the ground is like there */
  private look(grounds: readonly FrameGround[], h: number) {
    const { nodes, x, v, known } = this;
    const G = grounds.length;
    if (grounds !== this.seen) {
      this.seen = grounds;
      this.room = new Float64Array(G * nodes.length);
      known.clear();
      this.pressed = 0;
    }
    this.touches = [];
    if (!G) return;
    const { room } = this;
    nodes.forEach((p, i) => {
      if (p.hold === 2) return;
      const [px, py] = [x[2 * i], x[2 * i + 1]];
      const go = 1.5 * h * hypot(v[2 * i], v[2 * i + 1]) + 1e-4;
      grounds.forEach(({ curve, mu, e }, k) => {
        const at = k * nodes.length + i;
        room[at] -= go;
        if (room[at] > 0) return;
        const { d } = closest(curve, px, py);
        const free = d - p.R - REACH - go;
        const was = known.get(at);
        if (free > 0) {
          room[at] = free;
          known.delete(at);
          return;
        }
        room[at] = 0;
        // out of the ground, seen from where it is now
        const away = hypot(px - near.x, py - near.y);
        const s = near.inside ? -1 : 1;
        let [nx, ny] = near.wall
          ? [near.x, near.y]
          : away > 1e-12
            ? [(s * (px - near.x)) / away, (s * (py - near.y)) / away]
            : [0, 1];
        // it has come through: it still belongs on the side that it came from. What starts on the very
        // line stands on it
        const gone = was ? nx * was.nx + ny * was.ny < 0 : d < 1e-6 && ny < 0;
        if (gone && d > THROUGH) known.delete(at);
        const back = gone && d <= THROUGH;
        if (back) [nx, ny] = [-nx, -ny];
        const tip = !near.wall && !near.r;
        const T: Touch = (d <= THROUGH ? was : undefined) ?? {
          i,
          mu,
          ...{ loss: lossOf(e), way: 0, slip: 0, rise: 0, on: false },
          k: FIRM * max(this.mass[i], this.heavy / 8),
          ...{ nx, ny, round: false, o: 0, cx: 0, cy: 0, r: 0, side: 1 },
          ...{ fx: 0, fy: 0, U: 0, U0: 0, fresh: true },
        };
        known.set(at, T);
        T.nx = nx;
        T.ny = ny;
        T.round = !near.wall && !(tip && back);
        if (T.round) {
          T.cx = near.x;
          T.cy = near.y;
          T.r = near.r;
          T.side = back ? -s : s;
        } else T.o = near.wall ? (back ? -near.o : near.o) : nx * near.x + ny * near.y; // prettier-ignore
        if (!T.on)
          T.loss = lossOf(e) / max(GENTLE, -(nx * v[2 * i] + ny * v[2 * i + 1])); // prettier-ignore
        T.fresh = true;
        this.touches.push(T);
      });
    });
  }
  private floor(T: Touch, h: number) {
    const { x0, x: x1, f, A, nodes } = this;
    const { i, k, mu } = T;
    const { R } = nodes[i];
    const [ax, ay] = [x0[2 * i], x0[2 * i + 1]];
    const [bx, by] = [x1[2 * i], x1[2 * i + 1]];
    let ux = T.nx;
    let uy = T.ny;
    let g0 = 0;
    let g1 = 0;
    let [ex, ey] = [ux, uy];
    if (T.round) {
      const [px, py] = [ax - T.cx, ay - T.cy];
      const [qx, qy] = [bx - T.cx, by - T.cy];
      const l0 = hypot(px, py);
      const l1 = hypot(qx, qy) || 1e-12;
      g0 = T.side * (l0 - T.r) - R;
      g1 = T.side * (l1 - T.r) - R;
      // the way that the gap grows between the two, so that its work is what the ground stores
      ux = (T.side * (px + qx)) / (l0 + l1);
      uy = (T.side * (py + qy)) / (l0 + l1);
      ex = (T.side * qx) / l1;
      ey = (T.side * qy) / l1;
    } else {
      g0 = ux * ax + uy * ay - T.o - R;
      g1 = ux * bx + uy * by - T.o - R;
    }
    const a = max(0, -g0);
    const z = max(0, -g1);
    T.U0 = 0.5 * k * a * a;
    T.U = 0.5 * k * z * z;
    T.on = false;
    T.fx = T.fy = 0;
    if (!a && !z) return;
    const D = g1 - g0;
    let N = (k * (a + z)) / 2;
    let K = k / 2;
    if (abs(D) > 1e-12) {
      N = (-0.5 * k * (z * z - a * a)) / D;
      K = (N - k * z) / D;
    }
    const more = 1 - (T.loss * D) / h;
    K = K * more + (T.loss * N) / h;
    N *= more;
    T.on = true;
    if (N <= 0) return;
    const vt = (-uy * (bx - ax) + ux * (by - ay)) / h;
    const slip = hypot(vt, 2e-3);
    // Rubbing μN against the slip, smooth through rest. Which way it rubs is found beside the place, as an
    // unknown of its own held within ±1 (the primal-dual Newton of Chan, Golub and Mulet). The slope
    // then goes by itself from the chord, which never overshoots, to the true one
    const w = vt / slip;
    const s1 = mu * w;
    const dual =
      this.round && !T.fresh
        ? max(-1, min(1, T.way + T.rise * (vt - T.slip)))
        : 0;
    const rise = max(0, 1 - dual * w) / slip;
    const Q = (mu * N * rise) / h;
    const tx = -uy;
    const ty = ux;
    T.way = w;
    T.slip = vt;
    T.rise = rise;
    T.fresh = false;
    T.fx = N * (ux - s1 * tx);
    T.fy = N * (uy - s1 * ty);
    f[2 * i] += T.fx;
    f[2 * i + 1] += T.fy;
    this.addK(
      A,
      i,
      i,
      K * (ux - s1 * tx) * ex + Q * tx * tx,
      K * (ux - s1 * tx) * ey + Q * tx * ty,
      K * (uy - s1 * ty) * ex + Q * ty * tx,
      K * (uy - s1 * ty) * ey + Q * ty * ty
    );
  }

  // ---------------------------------------------------------------- one step
  /** goes on by h; false where it cannot be followed, however short the steps */
  step(h: number, world: FrameWorld, deep = 0): boolean {
    const { x, v, sticks } = this;
    const K = (this.keep[deep] ??= {
      x: new Float64Array(x.length),
      v: new Float64Array(x.length),
      s: new Float64Array(2 * sticks.length),
    });
    K.x.set(x);
    K.v.set(v);
    sticks.forEach((s, i) => {
      K.s[2 * i] = s.L1;
      K.s[2 * i + 1] = s.N;
    });
    if (this.once(h, world)) return true;
    // it did not settle on an answer: go back, and take two shorter steps
    x.set(K.x);
    v.set(K.v);
    sticks.forEach((s, i) => {
      s.L1 = K.s[2 * i];
      s.N = K.s[2 * i + 1];
    });
    return (
      deep < 6 &&
      this.step(h / 2, world, deep + 1) &&
      this.step(h / 2, world, deep + 1)
    );
  }
  private once(h: number, world: FrameWorld): boolean {
    const { x0, x: x1, v, f, A, M, nodes } = this;
    const carried = nodes.some((p) => p.to);
    const before = carried ? this.energy(world.g) - this.given + this.lost : 0;
    this.loads(world, h);
    x0.set(x1);
    if (this.n) this.look(world.grounds, h);
    nodes.forEach((p, i) => {
      if (p.hold !== 2) {
        x1[2 * i] += h * v[2 * i];
        x1[2 * i + 1] += h * v[2 * i + 1];
      } else if (p.to) {
        // a support that a hand carries along, at no more than 3 m/s
        const dx = p.to[0] - x0[2 * i];
        const dy = p.to[1] - x0[2 * i + 1];
        const q = min(1, (3 * h) / (hypot(dx, dy) || 1));
        x1[2 * i] += q * dx;
        x1[2 * i + 1] += q * dy;
      }
    });
    for (const s of this.sticks) {
      const dx = x0[2 * s.b] - x0[2 * s.a];
      const dy = x0[2 * s.b + 1] - x0[2 * s.a + 1];
      s.l0 = hypot(dx, dy) || 1e-12;
      s.L0 = s.L1;
      s.L1 = lengthAt(s, this.t + h);
      if (!s.spin) continue;
      // which way "across" is, half a step on
      const mx = dx + (h / 2) * (v[2 * s.b] - v[2 * s.a]);
      const my = dy + (h / 2) * (v[2 * s.b + 1] - v[2 * s.a + 1]);
      const l = hypot(mx, my) || 1;
      s.px = -my / l;
      s.py = mx / l;
      s.om0 = (-dy * (v[2 * s.b] - v[2 * s.a]) + dx * (v[2 * s.b + 1] - v[2 * s.a + 1])) / (s.l0 * s.l0); // prettier-ignore
    }
    const mh = 2 / (h * h);
    let last = Infinity;
    for (let it = 0; it < 14 && last > 0; it++) {
      this.round = it;
      for (let i = 0; i < A.length; i++) A[i] = mh * M[i];
      f.set(this.steady);
      for (const s of this.sticks) this.stick(s, h);
      for (const q of this.bends) this.bend(q, h);
      for (const T of this.touches) this.floor(T, h);
      this.hand(h);
      // what is left over in Newton's law at mid-step
      this.inward(f);
      this.inertia(h);
      this.solve();
      let big = 0;
      for (let i = 0; i < nodes.length; i++) {
        const dx = this.outward(i, 0);
        const dy = this.outward(i, 1);
        x1[2 * i] += dx;
        x1[2 * i + 1] += dy;
        big = max(big, abs(dx), abs(dy));
      }
      if (!(big < 1e6)) return false;
      for (const s of this.sticks) this.tension(s, h);
      // each round squares what was wrong, until only rounding is left
      last = big < 1e-11 || (big < 1e-9 && big > last / 4) ? 0 : big;
    }
    if (last > 1e-7) return false;
    this.solved = h;
    for (let i = 0; i < v.length; i++) {
      const is =
        nodes[i >> 1].hold === 2 ? 0 : (2 * (x1[i] - x0[i])) / h - v[i];
      this.acc[i] = (is - v[i]) / h;
      v[i] = is;
    }
    this.books(h, world.air > 0);
    this.t += h;
    // what a support is carried with is all that nothing else accounts for
    if (carried)
      this.given += this.energy(world.g) - this.given + this.lost - before;
    return true;
  }
  /** r −= M (2/h²)(x₁ − x₀ − h v₀), row by row of the band */
  private inertia(h: number) {
    const { M, r, n, w, b, d, e, x0, x: x1, v, u, wideM: m } = this;
    const q = 2 / (h * h);
    for (let k = 0; k < d.length; k++) {
      if (d[k] < 0) continue;
      const i = k >> 1;
      const dx = x1[2 * i] - x0[2 * i] - h * v[2 * i];
      const dy = x1[2 * i + 1] - x0[2 * i + 1] - h * v[2 * i + 1];
      u[d[k]] = q * (e[2 * k] * dx + e[2 * k + 1] * dy);
    }
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = max(0, i - m), t = min(n - 1, i + m); j <= t; j++)
        s += M[i * w + j - i + b] * u[j];
      r[i] -= s;
    }
  }
  /** strong enough to lift all of it, and not so strong as to smash it */
  private grip({ i, x, y }: Pull) {
    const { x0, mass, heavy } = this;
    const full = mass[i] * 900 + 40;
    const most = 30 * heavy + 20;
    const far = hypot(x0[2 * i] - x, x0[2 * i + 1] - y);
    return {
      k: full * min(1, most / (full * far + 1e-12)),
      c: 2 * sqrt(full * mass[i]),
    };
  }
  /** what the hand pulls with along x or y */
  private drawn(q: number, to: number, k: number, c: number, h: number) {
    const { x0, x: x1 } = this;
    return -k * ((x0[q] + x1[q]) / 2 - to) - (c * (x1[q] - x0[q])) / h;
  }
  private hand(h: number) {
    const { pull, f } = this;
    if (!pull) return;
    const { i, x, y } = pull;
    const { k, c } = this.grip(pull);
    f[2 * i] += this.drawn(2 * i, x, k, c, h);
    f[2 * i + 1] += this.drawn(2 * i + 1, y, k, c, h);
    const kk = k / 2 + c / h;
    this.addK(this.A, i, i, kk, 0, 0, kk);
  }
  /** what drives put in, what damping takes out */
  private books(h: number, windy: boolean) {
    const { x0, x: x1, wind, pull } = this;
    const moved = (q: number) => x1[q] - x0[q];
    if (windy)
      for (let q = 0; q < x1.length; q++) this.lost -= wind[q] * moved(q);
    if (pull) {
      const { i, x, y } = pull;
      const { k, c } = this.grip(pull);
      this.given +=
        this.drawn(2 * i, x, k, c, h) * moved(2 * i) +
        this.drawn(2 * i + 1, y, k, c, h) * moved(2 * i + 1);
    }
    for (const s of this.sticks) {
      if (s.beat) this.given -= s.N * (s.L1 - s.L0);
      if (s.slack && s.c) {
        // what it took from the motion and no longer holds
        const was = max(0, s.l0 - s.L0);
        const is = max(0, s.lp - s.L1);
        this.lost += s.N * (s.lp - s.l0) - (s.k * (is * is - was * was)) / 2;
      } else if (s.c)
        this.lost += (s.c * (s.lp - s.L1 - (s.l0 - s.L0)) ** 2) / h;
      if (!s.spin) continue;
      const { spin } = s;
      if (spin.om !== undefined) this.given += spin.now * spin.is * h;
      else this.lost += spin.b * spin.is ** 2 * h;
    }
    for (const { c, tau, w } of this.bends) {
      if (!tau) continue;
      let [U, V] = [0, 0];
      for (const [i, a, b] of w) {
        U += a * moved(2 * i) - b * moved(2 * i + 1);
        V += b * moved(2 * i) + a * moved(2 * i + 1);
      }
      this.lost += (c * tau * (U * U + V * V)) / h;
    }
    let held = 0;
    let was = 0;
    for (const { i, fx, fy, U, U0 } of this.touches) {
      this.lost -= fx * moved(2 * i) + fy * moved(2 * i + 1) + U - U0;
      held += U;
      was += U0;
    }
    // where it goes over from one piece of the ground to the next, what is stored is measured anew
    this.lost += this.pressed - was;
    this.pressed = held;
  }

  // ---------------------------------------------------------------- reading it
  energy(g: number): number {
    const { x: X, v, nodes, mass } = this;
    let E = this.pressed;
    nodes.forEach((p, i) => {
      const m = p.m + (p.extra ?? 0);
      E += 0.5 * m * (v[2 * i] ** 2 + v[2 * i + 1] ** 2);
      E += mass[i] * g * X[2 * i + 1];
    });
    for (const s of this.sticks) {
      for (const q of [0, 1]) {
        const p = v[2 * s.a + q];
        const r = v[2 * s.b + q];
        E += (s.m / 6) * (p * p + p * r + r * r);
      }
      const x = this.lengthOf(s) - s.L1;
      E += 0.5 * s.k * (s.slack ? max(0, x) : x) ** 2;
    }
    for (const { c, tx, ty, w } of this.bends) {
      let [x, y] = [-tx, -ty];
      for (const [i, a, b] of w) {
        x += a * X[2 * i] - b * X[2 * i + 1];
        y += b * X[2 * i] + a * X[2 * i + 1];
      }
      E += 0.5 * c * (x * x + y * y);
    }
    return E;
  }
  lengthOf({ a, b }: Pick<Stick, "a" | "b">) {
    const { x } = this;
    return hypot(x[2 * b] - x[2 * a], x[2 * b + 1] - x[2 * a + 1]);
  }
  /** how fast a stick turns now, rad/s */
  turning({ a, b }: Pick<Stick, "a" | "b">) {
    const { x, v } = this;
    const dx = x[2 * b] - x[2 * a];
    const dy = x[2 * b + 1] - x[2 * a + 1];
    const u = v[2 * b] - v[2 * a];
    const w = v[2 * b + 1] - v[2 * a + 1];
    return (dx * w - dy * u) / max(dx * dx + dy * dy, 1e-24);
  }
  /**
   * The inertia that a motor on this stick feels, kg·m²: the last step solved A δx = F, A = 2M/h² + K, and
   * makes δv = 2 δx/h of it. The bars that hang on it are in A, so it is that of the whole mechanism.
   */
  inertiaAt(s: Stick, world: FrameWorld): number {
    if (!this.solved) this.rehearse(world);
    const { f, x, solved: h } = this;
    if (!h) return 1;
    const dx = x[2 * s.b] - x[2 * s.a];
    const dy = x[2 * s.b + 1] - x[2 * s.a + 1];
    const l2 = max(dx * dx + dy * dy, 1e-24);
    f.fill(0);
    f.set([dy / l2, -dx / l2], 2 * s.a);
    f.set([-dy / l2, dx / l2], 2 * s.b);
    this.inward(f);
    this.again();
    const u = this.outward(s.b, 0) - this.outward(s.a, 0);
    const w = this.outward(s.b, 1) - this.outward(s.a, 1);
    const turns = (dx * w - dy * u) / l2;
    return turns > 0 ? (h * h) / (2 * turns) : 1;
  }
  /** a step that is taken back: it leaves only its matrix */
  private rehearse(world: FrameWorld) {
    const { t, given, lost, pressed } = this;
    const x = this.x.slice();
    const v = this.v.slice();
    const acc = this.acc.slice();
    const s = this.sticks.map(({ N, L1, spin }) => ({ N, L1, spin: spin && { ...spin } })); // prettier-ignore
    this.once(1e-3, { ...world, grounds: [] });
    this.x.set(x);
    this.v.set(v);
    this.acc.set(acc);
    this.sticks.forEach((q, i) => Object.assign(q, s[i]));
    Object.assign(this, { t, given, lost, pressed });
    this.seen = [];
  }
  /**
   * What holds a place there: the force of a pin or a rail on it, and how hard a clamp turns it, from
   * Newton's law for that place. All that pulls on it counts.
   */
  support(i: number, g: number): [x: number, y: number, turn: number] {
    const { x: X, nodes, acc } = this;
    const k = 2 * i;
    const G = this.t > 0 ? this.steady : [];
    let x = -(G[k] ?? 0);
    let y = -(G[k + 1] ?? -this.mass[i] * g);
    let turn = 0;
    x += nodes[i].m * acc[k];
    y += nodes[i].m * acc[k + 1];
    for (const s of this.sticks) {
      if (s.a !== i && s.b !== i) continue;
      const o = 2 * (s.a === i ? s.b : s.a);
      const dx = X[o] - X[k];
      const dy = X[o + 1] - X[k + 1];
      const l = hypot(dx, dy) || 1;
      x -= (s.N * dx) / l;
      y -= (s.N * dy) / l;
      x += s.m * (acc[k] / 3 + acc[o] / 6);
      y += s.m * (acc[k + 1] / 3 + acc[o + 1] / 6);
      if (!s.spin) continue;
      const F = ((s.a === i ? 1 : -1) * s.spin.now) / l;
      x += F * s.px;
      y += F * s.py;
    }
    for (const q of this.bends) {
      const at = q.w.find(([j]) => j === i);
      if (!at) continue;
      let [bx, by] = [-q.tx, -q.ty];
      for (const [j, a, b] of q.w) {
        bx += a * X[2 * j] - b * X[2 * j + 1];
        by += b * X[2 * j] + a * X[2 * j + 1];
      }
      x += q.c * (at[1] * bx + at[2] * by);
      y += q.c * (at[1] * by - at[2] * bx);
      // a clamp: the way the bar points against the way it is held
      if (q.w.length === 2 && q.w[0][0] === i)
        turn += q.c * ((bx + q.tx) * q.ty - (by + q.ty) * q.tx);
    }
    if (nodes[i].hold === 1) {
      // a rail pushes across itself only
      const [nx, ny] = this.e.subarray(4 * i + 2, 4 * i + 4);
      const N = x * nx + y * ny;
      [x, y] = [N * nx, N * ny];
    }
    // what is only rounding, beside the rest, is nothing
    const least = 1e-7 * (abs(x) + abs(y));
    return [abs(x) < least ? 0 : x, abs(y) < least ? 0 : y, turn];
  }
  /** it lets itself down to where it rests: Newton on the forces, no motion. False where it cannot */
  settle(world: Pick<FrameWorld, "g">): boolean {
    const { x: x1, x0, A, n, nodes, f } = this;
    const kept = x1.slice();
    this.v.fill(0);
    this.loads({ g: world.g, air: 0 }, 1);
    const slow = 1e30;
    for (let it = 0; it < 60; it++) {
      A.fill(0);
      f.set(this.steady);
      x0.set(x1);
      for (const s of this.sticks) {
        s.l0 = this.lengthOf(s) || 1e-12;
        s.L0 = s.L1 = lengthAt(s, 0);
        [s.N] = this.law(s, s.l0, slow);
        this.stick(s, slow);
      }
      for (const q of this.bends) this.bend(q, slow);
      for (let i = 0; i < A.length; i++) A[i] *= 2;
      this.inward(f);
      this.solve();
      let big = 0;
      for (let i = 0; i < n; i++) big = max(big, abs(this.r[i]));
      if (!(big < 1e3)) break;
      const q = min(1, 0.05 / big);
      nodes.forEach((_, i) => {
        x1[2 * i] += q * this.outward(i, 0);
        x1[2 * i + 1] += q * this.outward(i, 1);
      });
      if (big < 1e-10) return true;
    }
    x1.set(kept);
    for (const s of this.sticks) s.N = 0;
    return false;
  }
  /**
   * How many ways it can move with every bar as long as it is and every angle that is kept as it is, and
   * how many of those conditions the others already hold: that many bars could go.
   */
  freedom(): { ways: number; spare: number } {
    const rows: Float64Array[] = [];
    const { d, e, x: X, n } = this;
    const row = (l: [i: number, x: number, y: number][]) => {
      const R = new Float64Array(n);
      for (const [i, x, y] of l)
        for (let p = 0; p < 2; p++) {
          const I = d[2 * i + p];
          if (I >= 0) R[I] += e[4 * i + 2 * p] * x + e[4 * i + 2 * p + 1] * y;
        }
      rows.push(R);
    };
    const way = (i: number, j: number): Place => {
      const x = X[2 * j] - X[2 * i];
      const y = X[2 * j + 1] - X[2 * i + 1];
      const l = hypot(x, y) || 1;
      return [x / l, y / l];
    };
    for (const s of this.sticks) {
      if (s.slack === true || s.soft === true) continue;
      const [x, y] = way(s.a, s.b);
      row([
        [s.a, -x, -y],
        [s.b, x, y],
      ]);
    }
    // an angle that is kept is one condition: across the bar. Along it, the bend only says once more
    // what the bars' lengths say already
    for (const { w } of this.bends) {
      const [x, y] = way(w[0][0], w[w.length - 1][0]);
      row(w.map(([k, a, b]) => [k, b * x - a * y, a * x + b * y]));
    }
    const rank = independent(rows).length;
    return { ways: n - rank, spare: rows.length - rank };
  }
}

/** which of these rows do not follow from those before them. Uses them up */
export function independent(rows: Float64Array[]): number[] {
  const kept: { row: Float64Array; at: number }[] = [];
  const out: number[] = [];
  rows.forEach((R, i) => {
    for (const { row, at } of kept) {
      const f = R[at] / row[at];
      if (f) for (let j = 0; j < R.length; j++) R[j] -= f * row[j];
    }
    let at = 0;
    for (let j = 1; j < R.length; j++) if (abs(R[j]) > abs(R[at])) at = j;
    if (!(abs(R[at]) > 1e-7)) return;
    kept.push({ row: R, at });
    out.push(i);
  });
  return out;
}

const lengthAt = ({ L, beat }: Stick, t: number) =>
  beat ? L * (1 + beat.A * Math.sin(2 * Math.PI * beat.f * t + beat.ph)) : L;

const losses = new Map<number, number>();
function lossOf(e: number) {
  let d = losses.get(e);
  if (d === undefined) losses.set(e, (d = lossFor(e)));
  return d;
}

/** an order in which neighbours are close to each other, from one end of each piece to the other */
function numbering(next: readonly Set<number>[]): number[] {
  const order: number[] = [];
  const seen = new Set<number>();
  const spread = (from: number) => {
    const list = [from];
    const mark = new Set(list);
    for (const i of list)
      for (const j of [...next[i]].sort((a, b) => next[a].size - next[b].size))
        if (!mark.has(j)) {
          mark.add(j);
          list.push(j);
        }
    return list;
  };
  next.forEach((_, i) => {
    if (seen.has(i)) return;
    const there = spread(i);
    for (const j of spread(there[there.length - 1])) {
      seen.add(j);
      order.push(j);
    }
  });
  return order;
}
