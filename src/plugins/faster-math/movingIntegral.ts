import { endlessWave } from "./endlessWave";
import { betweenKinks } from "./kinks";
import { RoughEnds } from "./roughEnds";

/**
 * Integrals whose f holds x itself, such as ∫₀²⁰ sin(xt) dt. No area can be
 * kept from one x to the next, and Desmos starts from nothing each time: it
 * halves the way until every part is smooth enough, some 2,000 values of f.
 *
 * But for the next x nearly the same parts are right. So the parts are kept,
 * each is worked out once more with the new x and checked on its own, and only
 * those that fail are halved. Two that have become easy are joined. The rule
 * has 31 points instead of 15, which suits long smooth stretches better.
 *
 * Where f has a bend, or an end like 1/√t, Desmos's own rule needs fewer
 * values, and does the work.
 */
type Fn = (t: number) => number;
type Quad = (f: Fn, lo: number, hi: number) => number;

/** Of Gauss and Kronrod, 15 and 31 points, from −1 to 0. */
const NODES = [
  0.9980022986933971, 0.9879925180204854, 0.9677390756791391, 0.937273392400706,
  0.8972645323440819, 0.8482065834104272, 0.790418501442466, 0.7244177313601701,
  0.650996741297417, 0.5709721726085388, 0.4850818636402397, 0.3941513470775634,
  0.29918000715316884, 0.20119409399743451, 0.1011420669187175, 0,
];
const K31 = [
  0.005377479872923349, 0.015007947329316122, 0.02546084732671532,
  0.03534636079137585, 0.04458975132476488, 0.05348152469092809,
  0.06200956780067064, 0.06985412131872826, 0.07684968075772038,
  0.08308050282313302, 0.08856444305621176, 0.09312659817082532,
  0.09664272698362368, 0.09917359872179196, 0.10076984552387559,
  0.10133000701479154,
];
const G15 = [
  0, 0.03075324199611727, 0, 0.07036604748810812, 0, 0.10715922046717194, 0,
  0.13957067792615432, 0, 0.16626920581699392, 0, 0.1861610000155622, 0,
  0.19843148532711158, 0, 0.2025782419255613,
];
const POINTS = 31;
/** What the values say the one at the end should be, if f is smooth. */
const AT_END = (() => {
  const x = [...NODES.map((n) => -n), ...NODES.slice(0, 15).reverse()];
  return Float64Array.from(x, (a, i) =>
    x.reduce((p, b, j) => (i === j ? p : (p * (1 - b)) / (a - b)), 1)
  );
})();

const INSIDE = 2 ** -44;
/** The place just inside a…b next to a, past where rounding gives a itself. */
export function inside(a: number, b: number) {
  const p = a + (b - a) * INSIDE;
  return p === a ? a + Math.sign(b - a) * Math.abs(a) * 1.5 * 2 ** -53 : p;
}

/** How many values of f the last `findJump` took. */
export let looked = 0;

/**
 * Where f jumps between lo and hi: the first number after the jump, or NaN if
 * f is smooth, or only bends.
 */
export function findJump(
  f: Fn,
  lo: number,
  atLo: number,
  hi: number,
  atHi: number
) {
  const least = 0.3 * Math.abs(atHi - atLo);
  for (looked = 0; looked < 70; ) {
    const m = lo + (hi - lo) / 2;
    if (m === lo || m === hi) break;
    const y = f(m);
    looked++;
    if (Math.abs(y - atLo) <= Math.abs(atHi - y)) {
      lo = m;
      atLo = y;
    } else {
      hi = m;
      atHi = y;
    }
    // A smooth f, or a bend, comes together at once.
    if (!(Math.abs(atHi - atLo) > least)) return NaN;
  }
  return hi;
}

/** Values of f before leaving it to Desmos. */
const MOST = 200_000;
/** Halvings in a row where one half is smooth at once: a bend, or an end. */
const LONELY = 12;
const DEEPEST = 40;

export class MovingIntegral {
  /** The parts used last, as shares of the way, from 0 to 1. */
  private parts = new Float64Array([0, 0.5, 1]);
  private count = 2;
  /** Whether a part was known better than needed, so that two may be joined. */
  private easy = new Uint8Array([0, 0]);
  private nextParts = new Float64Array(64);
  private nextEasy = new Uint8Array(64);
  private nextCount = 0;
  private readonly at = new Float64Array(POINTS);
  private atA = 0;
  private atB = 0;
  private f: Fn = Math.sin;
  private lo = 0;
  private hi = 0;
  private busy = false;
  private used = 0;
  /** Desmos can miss jumps, so where there have been some it is not asked. */
  private jumped = false;
  private high = 0;
  private low = 0;
  private scale = 0;
  /** Calls to leave to Desmos, and how many it was the last time. */
  private leave = 0;
  private left = 128;
  /** Calls until the cost of the two ways is next compared. */
  private compare = 2;
  /** Tried where parts do not help, and first while it works. */
  private readonly ends = new RoughEnds();
  private rough = false;
  /** The same for joining parts. */
  private apart = 0;
  private wait = 8;
  // Filled by `rule`.
  private value = 0;
  private abs = 0;
  private off = 0;

  constructor(private readonly quad: Quad) {}

  of(f: Fn, lo: number, hi: number): number {
    if (this.leave > 0) {
      this.leave--;
      return this.quad(f, lo, hi);
    }
    // A function that calls itself comes back here before it is done.
    if (this.busy || !(lo < hi)) return this.quad(f, lo, hi);
    const [g, from, to] = hi - lo < Infinity ? [f, lo, hi] : endless(f, lo, hi);
    this.busy = true;
    let good = false;
    let rough = NaN;
    try {
      this.f = g;
      if (this.rough) rough = this.ends.of(g, from, to);
      good = Number.isNaN(rough) && this.all(from, to);
      if (!good && !this.rough && !this.jumped)
        rough = this.ends.of(g, from, to);
    } finally {
      this.busy = false;
    }
    this.rough = !Number.isNaN(rough);
    if (this.rough) return rough;
    if (!good) {
      this.leaveIt();
      return this.quad(f, lo, hi);
    }
    const total = this.high + this.low;
    if (--this.compare <= 0) {
      this.compare = 128;
      if (this.isDearer(f, lo, hi, total)) this.leaveIt();
    }
    // Nothing but rounding is left, as in ∫ sin over a full turn.
    return Math.abs(total) <= 2 ** -50 * this.scale ? 0 : total;
  }

  /** The area from a to b with nothing kept, or NaN if it is a hard one. */
  fresh(f: Fn, a: number, b: number) {
    if (this.busy) return NaN;
    this.busy = true;
    this.f = f;
    this.high = this.low = this.scale = this.used = 0;
    try {
      return this.smooth(a, b, 0) ? this.high + this.low : NaN;
    } finally {
      this.busy = false;
    }
  }

  private leaveIt() {
    this.leave = this.left;
    this.left = Math.min(2 * this.left, 2048);
  }

  /** Does Desmos find the same with fewer values of f, as next to √t at 0? */
  private isDearer(f: Fn, lo: number, hi: number, total: number) {
    const { used } = this;
    if (used < 150 || this.jumped) return false;
    let count = 0;
    const other = this.quad((t) => (++count > 0 ? f(t) : 0), lo, hi);
    return count < 0.8 * used && Math.abs(other - total) <= 1e-13 * this.scale;
  }

  private all(lo: number, hi: number) {
    this.lo = lo;
    this.hi = hi;
    this.high = this.low = this.scale = this.used = 0;
    this.nextCount = 0;
    const { parts, easy, count } = this;
    const join = this.apart === 0;
    if (!join) this.apart--;
    let joined = 0;
    let split = 0;
    for (let i = 0; i < count; i++) {
      const p = parts[i];
      let q = parts[i + 1];
      const two = join && count - joined > 2 && i + 1 < count;
      if (two && easy[i] && easy[i + 1]) {
        q = parts[++i + 1];
        joined++;
        const before = this.nextCount;
        if (!this.cut(p, q, 0, 0)) return false;
        if (this.nextCount > before + 1) split++;
      } else if (!this.cut(p, q, 0, 0)) return false;
    }
    if (split > 0) {
      this.apart = this.wait;
      this.wait = Math.min(2 * this.wait, 256);
    } else if (joined > 0) this.wait = 8;
    this.parts = this.nextParts;
    this.nextParts = parts;
    this.easy = this.nextEasy;
    this.nextEasy = easy;
    this.count = this.nextCount;
    this.parts[this.count] = 1;
    return true;
  }

  private place(p: number) {
    const { lo, hi } = this;
    return p === 0 ? lo : p === 1 ? hi : lo + (hi - lo) * p;
  }

  private add(value: number) {
    const sum = this.high + value;
    const u = sum - this.high;
    this.low += this.high - (sum - u) + (value - u);
    this.high = sum;
    this.scale += this.abs;
  }

  /** Notes a part for the next x. */
  private note(p: number, easy: boolean) {
    const n = this.nextCount++;
    if (n + 2 > this.nextParts.length) {
      const parts = new Float64Array(2 * this.nextParts.length);
      parts.set(this.nextParts);
      this.nextParts = parts;
      const all = new Uint8Array(parts.length);
      all.set(this.nextEasy);
      this.nextEasy = all;
    }
    this.nextParts[n] = p;
    this.nextEasy[n] = easy ? 1 : 0;
  }

  /** Is the area from a to b, just worked out, known well enough? */
  private known() {
    return this.off <= 1e-13 * this.abs || this.off <= 1e-16 * this.scale;
  }

  /** Adds p…q in as many parts as it takes. False if Desmos does better. */
  private cut(p: number, q: number, depth: number, lonely: number): boolean {
    const a = this.place(p);
    const b = this.place(q);
    this.rule(a, b);
    if (this.known()) {
      this.add(this.value);
      this.note(p, this.off <= 1e-15 * this.abs);
      return true;
    }
    return this.halve(p, q, a, b, depth, lonely);
  }

  private halve(
    p: number,
    q: number,
    a: number,
    b: number,
    depth: number,
    lonely: number
  ): boolean {
    if (this.used > MOST || depth > DEEPEST) return false;
    if (!Number.isFinite(this.value)) return false;
    const jump = this.jump(a, b);
    // Jumps move with x, so where they are now is not worth keeping.
    if (!Number.isNaN(jump)) {
      this.jumped = true;
      if (!this.smooth(a, jump, 0) || !this.smooth(jump, b, 0)) return false;
      this.note(p, false);
      return true;
    }
    const m = (p + q) / 2;
    const c = this.place(m);
    if (c === a || c === b) return false;
    const before = this.nextCount;
    if (!this.cut(p, m, depth + 1, lonely + 1)) return false;
    const first = this.nextCount === before + 1;
    this.rule(c, b);
    if (this.known()) {
      this.add(this.value);
      this.note(m, false);
      return true;
    }
    const alone = first ? lonely + 1 : 0;
    if (alone > LONELY || lonely > LONELY) return false;
    return this.halve(m, q, c, b, depth + 1, alone);
  }

  /** Adds a…b, between two jumps, without keeping its parts. */
  private smooth(a: number, b: number, depth: number): boolean {
    this.rule(a, b);
    if (this.known()) {
      this.add(this.value);
      return true;
    }
    if (this.used > MOST || depth > DEEPEST) return false;
    if (!Number.isFinite(this.value)) return false;
    let c = this.jump(a, b);
    if (Number.isNaN(c)) c = a + (b - a) / 2;
    if (c === a || c === b) return false;
    return this.smooth(a, c, depth + 1) && this.smooth(c, b, depth + 1);
  }

  /** Where f jumps between the two points it differs most at, or NaN. */
  private jump(a: number, b: number) {
    const { f, at: v } = this;
    let at = -1;
    let gap = Math.abs(v[0] - this.atA);
    for (let i = 0; i < POINTS; i++) {
      const d = Math.abs((i < POINTS - 1 ? v[i + 1] : this.atB) - v[i]);
      if (d > gap) {
        gap = d;
        at = i;
      }
    }
    if (!(gap > 0 && gap < Infinity)) return NaN;
    const h = (b - a) / 2;
    const place = (i: number) =>
      a + h + h * (i < 15 ? -NODES[i] : NODES[30 - i]);
    const end = at === POINTS - 1;
    const c = findJump(
      f,
      at < 0 ? inside(a, b) : place(at),
      at < 0 ? this.atA : v[at],
      end ? inside(b, a) : place(at + 1),
      end ? this.atB : v[at + 1]
    );
    this.used += looked;
    return c === a || c === b ? NaN : c;
  }

  private rule(a: number, b: number) {
    const { f, at: v } = this;
    const h = (b - a) / 2;
    const c = a + h;
    const mid = f(c);
    v[15] = mid;
    let k = K31[15] * mid;
    let g = G15[15] * mid;
    let size = K31[15] * Math.abs(mid);
    for (let i = 0; i < 15; i++) {
      const d = h * NODES[i];
      const p = f(c - d);
      const q = f(c + d);
      v[i] = p;
      v[30 - i] = q;
      k += K31[i] * (p + q);
      g += G15[i] * (p + q);
      size += K31[i] * (Math.abs(p) + Math.abs(q));
    }
    const first = (this.atA = f(inside(a, b)));
    const last = (this.atB = f(inside(b, a)));
    this.used += POINTS + 2;
    let atFirst = -first;
    let atLast = -last;
    for (let i = 0; i < POINTS; i++) {
      atFirst += AT_END[30 - i] * v[i];
      atLast += AT_END[i] * v[i];
    }
    const end = Math.max(Math.abs(atFirst), Math.abs(atLast));
    const w = Math.abs(h);
    this.value = k * h;
    this.abs = size * w;
    // Of a smooth f, 31 points miss by far less than 15 do. Of a small jump on
    // something huge they miss by nearly as much, so no more is taken off.
    const guess = Math.abs(k - g) / 30;
    this.off = Math.max(guess, 1e-3 * end) * w;
  }
}

/**
 * f far out, where a part of it may be past the largest number while another
 * is 0, as in t^50·e^(−t). If f was 0 before that, it is 0.
 */
function farOut(f: Fn, t: number) {
  let v = f(t);
  if (!Number.isNaN(v) || !(Math.abs(t) > 1000)) return v;
  if (Math.abs(t) === Infinity) return v;
  for (let s = t / 2; Math.abs(s) > 100; s /= 2) {
    v = f(s);
    if (!Number.isNaN(v)) return v === 0 ? 0 : NaN;
  }
  return NaN;
}

/** ∫ f with an end at ∞ or −∞, as one of u from 0 or −1 to 1. */
function endless(f: Fn, lo: number, hi: number): [Fn, number, number] {
  if (lo === -Infinity && hi === Infinity)
    return [
      (u) => {
        const s = 1 / ((1 + u) * (1 - u));
        return farOut(f, u * s) * (1 + u * u) * s * s;
      },
      -1,
      1,
    ];
  const [from, way] = hi === Infinity ? [lo, 1] : [hi, -1];
  return [
    (u) => {
      const s = 1 / (1 - u);
      return farOut(f, from + way * u * s) * s * s;
    },
    0,
    1,
  ];
}

/**
 * One for each integral in the text of a compiled function. With an end at
 * infinity, `slope` is that of the wave in f, if it holds one.
 */
export function movingIntegral(quad: Quad) {
  const m = new MovingIntegral(quad);
  let up: [Quad, Quad] | undefined;
  let down: [Quad, Quad] | undefined;
  const part = (): Quad => {
    const m = new MovingIntegral(quad);
    return (f, lo, hi) => m.of(f, lo, hi);
  };
  const wave = (f: Fn, lo: number, hi: number, slope: number) => {
    const mid = lo > -Infinity ? lo : hi < Infinity ? hi : 0;
    let sum = 0;
    if (hi === Infinity)
      sum += endlessWave(f, mid, slope, (up ??= [part(), part()]));
    if (lo === -Infinity) {
      const back = (t: number) => f(-t);
      sum += endlessWave(back, -mid, slope, (down ??= [part(), part()]));
    }
    return sum;
  };
  let between: MovingIntegral | undefined;
  const of = (
    f: Fn,
    lo: number,
    hi: number,
    slope?: number,
    kinks?: number[]
  ) => {
    if (kinks && hi - lo < Infinity) {
      const part = (between ??= new MovingIntegral(() => NaN));
      const sum = betweenKinks(f, lo, hi, kinks, (a, b) => part.fresh(f, a, b));
      if (!Number.isNaN(sum)) return sum;
    }
    if (slope && hi - lo === Infinity) {
      const sum = wave(f, lo, hi, slope);
      if (!Number.isNaN(sum)) return sum;
    }
    return m.of(f, lo, hi);
  };
  return (
    f: Fn,
    lo: number,
    hi: number,
    slope?: number,
    kinks?: number[]
  ): number =>
    lo > hi ? -of(f, hi, lo, slope, kinks) : of(f, lo, hi, slope, kinks);
}
