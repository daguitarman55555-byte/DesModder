/**
 * The graph of ∫ₐˣ f(t) dt.
 *
 * For every x, Desmos integrates all the way from a again, in 32 pieces at the
 * most. Where f has many jumps or turns that is not enough, and the digits it
 * gets wrong differ from one x to the next, which its curve drawing takes for
 * a very busy curve and keeps looking closer at.
 *
 * But ∫ₐˣ = ∫ₐᶜ + ∫꜀ˣ exactly. So the way from a is cut into cells, each into
 * as many smooth stretches as it needs, and the total up to the start of each
 * stretch is kept. Any x then needs one stretch, and only its last part.
 */
type Fn = (t: number) => number;
type Quad = (f: Fn, lo: number, hi: number) => number;

/** The points and weights of Gauss and Kronrod, 7 and 15, from −1 to 1. */
const NODES = [
  0.9914553711208126, 0.9491079123427585, 0.8648644233597691,
  0.7415311855993945, 0.5860872354676911, 0.4058451513773972,
  0.20778495500789848, 0,
];
const K15 = [
  0.022935322010529224, 0.06309209262997856, 0.10479001032225019,
  0.14065325971552592, 0.1690047266392679, 0.19035057806478542,
  0.20443294007529889, 0.20948214108472782,
];
const G7 = [
  0, 0.1294849661688697, 0, 0.27970539148927664, 0, 0.3818300505051189, 0,
  0.4179591836734694,
];

/**
 * What the values at the 15 points say the value at 1 should be, if f is
 * smooth: the polynomial through them. Reversed for −1. A jump beyond the
 * last point shows only here.
 */
const AT_END = (() => {
  const x = [...NODES.map((n) => -n), ...NODES.slice(0, 7).reverse()];
  return x.map((a, i) =>
    x.reduce((p, b, j) => (i === j ? p : (p * (1 - b)) / (a - b)), 1)
  );
})();

/** The first cell reaches this far; the ones after grow with the distance. */
const FIRST = 2 ** -4;
/** Cells from one power of two to the next. */
const SPLIT = 32;
const FURTHEST = 2 ** 40;
/** Values of f for one cell, and for all of them, before giving up. */
const CELL_MOST = 300_000;
const MOST = 4_000_000;
const DEEPEST = 64;
/** Where f is looked at in place of the end itself, where it may jump. */
const INSIDE = 2 ** -44;

/** A cell: where its stretches start, and the total up to there. */
interface Cell {
  edges: number[];
  /** Total from a up to each edge, and what rounding it left out. */
  high: number[];
  low: number[];
  /** Where stretches would not do, Desmos integrates from the cell's start. */
  hard: boolean;
}

class Side {
  private readonly cells: Cell[] = [];
  /** f at the 15 points. Its own, as f may hold another integral. */
  private readonly at15 = new Float64Array(15);
  private high = 0;
  private low = 0;
  /** ∫|f| so far: what small errors are measured against. */
  private scale = 0;
  private used = 0;
  private cellUsed = 0;
  private hardCells = 0;
  /** Filled by `rule`. */
  private value = 0;
  private abs = 0;
  private usual = 0;
  private off = 0;
  private undefinedAt = 0;
  given = false;

  constructor(
    private readonly f: Fn,
    private readonly quad: Quad,
    private readonly from: number,
    private readonly way: 1 | -1
  ) {}

  /** From `from` to x, or undefined if it is better left to Desmos. */
  to(x: number): number | undefined {
    const far = Math.abs(x - this.from);
    if (this.given || far === 0 || !(far < FURTHEST)) return undefined;
    let n = 0;
    if (far >= FIRST) {
      let k = Math.floor(Math.log2(far / FIRST));
      if (FIRST * 2 ** k > far) k--;
      const part = Math.floor((far / (FIRST * 2 ** k) - 1) * SPLIT);
      n = 1 + k * SPLIT + Math.min(part, SPLIT - 1);
    }
    while (this.cells.length <= n) {
      // Once undefined, it is so all the way on.
      if (Number.isNaN(this.high)) return NaN;
      this.addCell();
      if (this.given) return undefined;
    }
    const { edges, high, low, hard } = this.cells[n];
    if (hard) return high[0] + (low[0] + this.quad(this.f, edges[0], x));
    // A cell ends early where the integral stops being defined.
    const last = edges.length - 1;
    if (Number.isNaN(high[last]) && (x - edges[last]) * this.way > 0)
      return NaN;
    let a = 0;
    let b = last;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if ((x - edges[m]) * this.way >= 0) a = m;
      else b = m;
    }
    if (x === edges[a]) return high[a] + low[a];
    this.rule(edges[a], x, false);
    return high[a] + (low[a] + this.value);
  }

  private edge(n: number) {
    if (n === 0) return this.from;
    const k = Math.floor((n - 1) / SPLIT);
    const part = (n - 1) % SPLIT;
    return this.from + this.way * FIRST * 2 ** k * (1 + part / SPLIT);
  }

  private add(value: number) {
    const sum = this.high + value;
    const u = sum - this.high;
    this.low += this.high - (sum - u) + (value - u);
    this.high = sum;
  }

  private addCell() {
    const n = this.cells.length;
    const [a, b] = [this.edge(n), this.edge(n + 1)];
    const { high, low, scale } = this;
    const cell: Cell = { edges: [a], high: [high], low: [low], hard: false };
    this.cellUsed = 0;
    if (a !== b && !this.cut(a, b, 0, cell)) {
      this.high = high;
      this.low = low;
      this.scale = scale;
      const all = this.quad(this.f, a, b);
      this.add(all);
      this.scale += Math.abs(all);
      cell.hard = true;
      cell.edges.length = cell.high.length = cell.low.length = 1;
      if (++this.hardCells > 3) this.given = true;
    }
    this.used += this.cellUsed;
    if (this.used > MOST) this.given = true;
    this.cells.push(cell);
  }

  private keep(b: number, value: number, cell: Cell) {
    this.add(value);
    cell.edges.push(b);
    cell.high.push(this.high);
    cell.low.push(this.low);
    return true;
  }

  /** Adds a…b in stretches to `cell`. False if that does not work out. */
  private cut(a: number, b: number, depth: number, cell: Cell): boolean {
    // Nothing after an undefined stretch is defined.
    if (Number.isNaN(this.high)) return true;
    if (this.cellUsed > CELL_MOST) return false;
    this.rule(a, b, true);
    const { value, abs, usual, off, undefinedAt } = this;
    if (undefinedAt === 17) return this.keep(b, NaN, cell);
    // Functions with rounding noise of their own never do better than that.
    if (off <= (depth < 12 ? 1e-11 : 1e-8) * usual) {
      this.scale += abs;
      return this.keep(b, value, cell);
    }
    const m = a + (b - a) / 2;
    const smallest = m === a || m === b || depth >= DEEPEST;
    if (abs <= 1e-17 * this.scale || smallest) {
      // A single point where f is undefined takes nothing away.
      if (undefinedAt > 0) return this.keep(b, 0, cell);
      if (abs <= 1e-15 * this.scale) return this.keep(b, value, cell);
      const growth = this.growth(a, b);
      // Only a jump: what is left of it is too thin to matter.
      if (growth < 1.05 && Number.isFinite(value))
        return this.keep(b, value, cell);
      // Where f grows as 1/t or faster, there is no area.
      if (growth > 1.95) return this.keep(b, NaN, cell);
      return false;
    }
    return this.cut(a, m, depth + 1, cell) && this.cut(m, b, depth + 1, cell);
  }

  /** How many times larger f gets as the distance to a…b is halved. */
  private growth(a: number, b: number) {
    const w = Math.max(Math.abs(b - a), 2 ** -52 * Math.abs(a));
    let most = 0;
    for (const [c, s] of [
      [a, -1],
      [b, 1],
    ]) {
      const at = (d: number) => Math.abs(this.f(c + s * this.way * w * d));
      const [p, q, r] = [at(2 ** 14), at(2 ** 15), at(2 ** 16)];
      if (r > 0) most = Math.max(most, Math.min(p / q, q / r));
    }
    return most;
  }

  /** ∫ₐᵇ f by 15 points. With `check`, also how far it can be trusted. */
  private rule(a: number, b: number, check: boolean) {
    const { f, at15: v } = this;
    const c = a + (b - a) / 2;
    const h = (b - a) / 2;
    const mid = f(c);
    let k = K15[7] * mid;
    if (!check) {
      for (let i = 0; i < 7; i++) {
        const d = h * NODES[i];
        k += K15[i] * (f(c - d) + f(c + d));
      }
      this.value = k * h;
      return;
    }
    let g = G7[7] * mid;
    let size = K15[7] * Math.abs(mid);
    let largest = size;
    let missing = Number.isNaN(mid) ? 1 : 0;
    v[7] = mid;
    for (let i = 0; i < 7; i++) {
      const d = h * NODES[i];
      const p = f(c - d);
      const q = f(c + d);
      v[i] = p;
      v[14 - i] = q;
      if (Number.isNaN(p)) missing++;
      if (Number.isNaN(q)) missing++;
      k += K15[i] * (p + q);
      g += G7[i] * (p + q);
      const [one, two] = [K15[i] * Math.abs(p), K15[i] * Math.abs(q)];
      size += one + two;
      largest = Math.max(largest, one, two);
    }
    const first = f(a + (b - a) * INSIDE);
    const last = f(b - (b - a) * INSIDE);
    if (Number.isNaN(first)) missing++;
    if (Number.isNaN(last)) missing++;
    this.cellUsed += 17;
    let atFirst = -first;
    let atLast = -last;
    for (let i = 0; i < 15; i++) {
      atFirst += AT_END[14 - i] * v[i];
      atLast += AT_END[i] * v[i];
    }
    const jump = Math.max(Math.abs(atFirst), Math.abs(atLast));
    const w = Math.abs(h);
    this.value = k * h;
    this.abs = size * w;
    // One huge value, next to a pole, must not make up for all the others.
    this.usual = (size - largest) * w;
    // Neither a missing nor an infinite value gets past a comparison.
    this.off = Math.max(Math.abs(k - g), 1e-4 * jump) * w;
    this.undefinedAt = missing;
  }
}

/**
 * What takes the place of BuiltIn.quad(f, lo, hi) for an f that depends on
 * nothing but t. Kept with the compiled function, so gone when a slider moves.
 */
export function keepIntegral(f: Fn, quad: Quad) {
  let from = NaN;
  let sides: [Side, Side] | undefined;
  const kept = (a: number, x: number) => {
    if (a !== from) {
      from = a;
      sides = undefined;
    }
    sides ??= [new Side(f, quad, a, 1), new Side(f, quad, a, -1)];
    return sides[x >= a ? 0 : 1].to(x);
  };
  /** `fixed` is the end that stays where it is. */
  return (lo: number, hi: number, fixed: 0 | 1) => {
    if (Number.isFinite(lo) && Number.isFinite(hi)) {
      const out = fixed === 0 ? kept(lo, hi) : kept(hi, lo);
      if (out !== undefined) return fixed === 0 ? out : -out;
    }
    return quad(f, lo, hi);
  };
}

const START = /BuiltIn\.quad\(function\((_\d+)\) \{/g;

/** Where the bracket opened at `at` closes. */
function closing(s: string, at: number) {
  let depth = 0;
  for (let i = at; i < s.length; i++) {
    if ("({[".includes(s[i])) depth++;
    else if (")}]".includes(s[i]) && --depth === 0) return i;
  }
  return -1;
}

/** Does `s` hold nothing that changes from one call to the next? */
function isSettled(s: string, own: string[]) {
  const known = new Set(own);
  for (const [, names] of s.matchAll(/\bvar ([\w,]+);/g))
    names.split(",").forEach((n) => known.add(n));
  for (const [, name] of s.matchAll(/\bfunction\((\w*)\)/g)) known.add(name);
  // Names after a dot are functions of Math and BuiltIn.
  for (const [name] of s.matchAll(/(?<![\w.$])[A-Za-z_$][\w$]*/g)) {
    if (known.has(name)) continue;
    if (!SETTLED.has(name) && !/^_Q\d+$/.test(name)) return false;
  }
  return !s.includes("random");
}
const SETTLED = new Set(
  "function,return,var,for,if,else,while,break,continue,true,false,Math,BuiltIn,_C,NaN,Infinity,isFinite,Number,e".split(
    ","
  )
);

/**
 * Takes integrals from a fixed place out of the text of a compiled function,
 * the inner ones first.
 */
export function keepIntegrals(source: string) {
  let outside = "";
  if (!source.includes("BuiltIn.quad(")) return { outside, source };
  let text = source;
  let count = 0;
  const starts = [...source.matchAll(START)].reverse();
  for (const { index: at, 1: name } of starts) {
    const open = text.indexOf("{", at);
    const close = closing(text, open);
    const end = closing(text, at + "BuiltIn.quad".length);
    if (close < 0 || end < 0 || text[close + 1] !== ",") continue;
    const f = text.slice(at + "BuiltIn.quad(".length, close + 1);
    const bounds = splitAtComma(text.slice(close + 2, end));
    if (!bounds || !isSettled(f, [name])) continue;
    const fixed = bounds.map((b) => isSettled(b, []));
    if (!fixed[0] && !fixed[1]) continue;
    const q = `_Q${count++}`;
    outside += `const ${q}=self.dsm_faster.keepIntegral(${f},BuiltIn.quad);\n`;
    text = `${text.slice(0, at)}${q}(${bounds.join(",")},${fixed[0] ? 0 : 1})${text.slice(end + 1)}`;
  }
  return { outside, source: text };
}

function splitAtComma(s: string): [string, string] | undefined {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if ("({[".includes(s[i])) depth++;
    else if (")}]".includes(s[i])) depth--;
    else if (s[i] === "," && depth === 0)
      return [s.slice(0, i), s.slice(i + 1)];
  }
  return undefined;
}
