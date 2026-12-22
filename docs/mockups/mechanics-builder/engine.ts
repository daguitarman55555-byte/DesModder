/**
 * The mechanics builder mock-up's engine (Rafael, 2026-12-21: "build and
 * simulate physical systems interactively … get useful equations from these
 * systems, like an Euler–Lagrange equation describing the system").
 *
 * One method for every system: generalized coordinates, a Lagrangian built
 * part by part, a Rayleigh dissipation function and generalized forces — the
 * same shape as Rafael's own solution to his exam board (charge as a
 * coordinate, the motor as a K·α·Q̇ coupling term).
 *
 * The algebra is exact. Planar kinematics is always a trigonometric
 * polynomial, so every expression is kept as a sum of
 *   (rational) × (monomial in symbols, exponents may be negative) × harmonic,
 * where a harmonic is 1, cos(n·q) or sin(n·q) for an integer vector n over the
 * angle coordinates. Products of harmonics become sums, so sin²+cos² cancels
 * and cos θ₁cos θ₂ + sin θ₁sin θ₂ is cos(θ₁−θ₂) with no simplifier. The
 * repo's general CAS (src/symbolic) got the same double pendulum right but
 * left those identities unapplied (measured 2026-12-21), which is why this
 * normal form exists.
 */

import * as DDm from "./dd";
import type { DD } from "./dd";

// ---------------------------------------------------------------- rationals

export type Frac = readonly [number, number];
const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
};
export const fr = (n: number, d = 1): Frac => {
  if (d < 0) [n, d] = [-n, -d];
  const g = gcd(n, d);
  return [n / g, d / g];
};
const fadd = (a: Frac, b: Frac) => fr(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const fmul = (a: Frac, b: Frac) => fr(a[0] * b[0], a[1] * b[1]);
const fval = (a: Frac) => a[0] / a[1];
const fromFloat = (x: number): Frac => fr(Math.round(x * 1000), 1000);

// ---------------------------------------------------------------- terms

type Kind = "1" | "c" | "s";
interface Term {
  c: Frac;
  m: Readonly<Record<string, number>>;
  k: Kind;
  f: Readonly<Record<string, number>>;
}
const monoKey = (m: Record<string, number>) =>
  Object.keys(m)
    .sort()
    .map((s) => `${s}^${m[s]}`)
    .join("*");
const trigKey = (k: Kind, f: Record<string, number>) =>
  k === "1"
    ? "1"
    : `${k}:${Object.keys(f)
        .sort()
        .map((s) => `${s}*${f[s]}`)
        .join("+")}`;

export class Expr {
  readonly t = new Map<string, Term>();
  get terms() {
    return [...this.t.values()];
  }
  isZero() {
    return this.t.size === 0;
  }
}

function put(e: Expr, term: Term) {
  if (term.c[0] === 0) return;
  const key = `${monoKey(term.m)}|${trigKey(term.k, term.f)}`;
  const old = e.t.get(key);
  if (!old) {
    e.t.set(key, term);
    return;
  }
  const c = fadd(old.c, term.c);
  if (c[0] === 0) e.t.delete(key);
  else e.t.set(key, { ...old, c });
}

/** A harmonic in canonical form: sorted, no zeros, first frequency positive. */
function normTrig(
  k: Kind,
  f: Record<string, number>
): { k: Kind; f: Record<string, number>; sign: number } | null {
  if (k === "1") return { k, f: {}, sign: 1 };
  const keys = Object.keys(f)
    .filter((s) => f[s] !== 0)
    .sort();
  if (keys.length === 0) return k === "c" ? { k: "1", f: {}, sign: 1 } : null;
  const flip = f[keys[0]] < 0 ? -1 : 1;
  const out: Record<string, number> = {};
  for (const s of keys) out[s] = flip * f[s];
  return { k, f: out, sign: k === "s" ? flip : 1 };
}

function combine(
  a: Record<string, number>,
  b: Record<string, number>,
  s: number
) {
  const out: Record<string, number> = { ...a };
  for (const key of Object.keys(b)) out[key] = (out[key] ?? 0) + s * b[key];
  return out;
}

function trigMul(
  a: { k: Kind; f: Record<string, number> },
  b: { k: Kind; f: Record<string, number> }
): Array<{ c: Frac; k: Kind; f: Record<string, number> }> {
  if (a.k === "1") return [{ c: fr(1), k: b.k, f: b.f }];
  if (b.k === "1") return [{ c: fr(1), k: a.k, f: a.f }];
  const plus = combine(a.f, b.f, 1);
  const minus = combine(a.f, b.f, -1);
  const h = fr(1, 2);
  const nh = fr(-1, 2);
  if (a.k === "c" && b.k === "c")
    return [
      { c: h, k: "c", f: minus },
      { c: h, k: "c", f: plus },
    ];
  if (a.k === "s" && b.k === "s")
    return [
      { c: h, k: "c", f: minus },
      { c: nh, k: "c", f: plus },
    ];
  if (a.k === "s")
    return [
      { c: h, k: "s", f: plus },
      { c: h, k: "s", f: minus },
    ];
  return [
    { c: h, k: "s", f: plus },
    { c: nh, k: "s", f: minus },
  ];
}

function putTrig(
  e: Expr,
  c: Frac,
  m: Record<string, number>,
  k: Kind,
  f: Record<string, number>
) {
  const n = normTrig(k, f);
  if (!n) return;
  put(e, { c: fmul(c, fr(n.sign)), m, k: n.k, f: n.f });
}

// ---------------------------------------------------------------- algebra

export const num = (n: number | Frac): Expr => {
  const e = new Expr();
  put(e, { c: typeof n === "number" ? fromFloat(n) : n, m: {}, k: "1", f: {} });
  return e;
};
export const sym = (s: string, power = 1): Expr => {
  const e = new Expr();
  put(e, { c: fr(1), m: { [s]: power }, k: "1", f: {} });
  return e;
};
export const cos = (angle: string): Expr => {
  const e = new Expr();
  put(e, { c: fr(1), m: {}, k: "c", f: { [angle]: 1 } });
  return e;
};
export const sin = (angle: string): Expr => {
  const e = new Expr();
  put(e, { c: fr(1), m: {}, k: "s", f: { [angle]: 1 } });
  return e;
};
export function add(...xs: Expr[]): Expr {
  const e = new Expr();
  for (const x of xs) for (const t of x.terms) put(e, t);
  return e;
}
export function scale(x: Expr, c: Frac | number): Expr {
  const k = typeof c === "number" ? fromFloat(c) : c;
  const e = new Expr();
  for (const t of x.terms) put(e, { ...t, c: fmul(t.c, k) });
  return e;
}
export const neg = (x: Expr) => scale(x, fr(-1));
export const sub = (a: Expr, b: Expr) => add(a, neg(b));
export function mul(...xs: Expr[]): Expr {
  let acc = num(1);
  for (const x of xs) {
    const e = new Expr();
    for (const a of acc.terms)
      for (const b of x.terms) {
        const m: Record<string, number> = { ...a.m };
        for (const s of Object.keys(b.m)) {
          m[s] = (m[s] ?? 0) + b.m[s];
          if (m[s] === 0) delete m[s];
        }
        for (const p of trigMul(a, b))
          putTrig(e, fmul(fmul(a.c, b.c), p.c), m, p.k, p.f);
      }
    acc = e;
  }
  return acc;
}
export const sq = (x: Expr) => mul(x, x);

/** ∂e/∂s, for a symbol that may sit in the monomial, in a harmonic, or both. */
export function d(e: Expr, s: string): Expr {
  const out = new Expr();
  for (const t of e.terms) {
    const p = t.m[s];
    if (p) {
      const m = { ...t.m, [s]: p - 1 };
      if (m[s] === 0) delete m[s];
      put(out, { ...t, c: fmul(t.c, fr(p)), m });
    }
    const n = t.f[s];
    if (n && t.k !== "1") {
      // d cos(n·q)/ds = −n_s sin(n·q);  d sin(n·q)/ds = n_s cos(n·q)
      putTrig(
        out,
        fmul(t.c, fr(t.k === "c" ? -n : n)),
        { ...t.m },
        t.k === "c" ? "s" : "c",
        { ...t.f }
      );
    }
  }
  return out;
}

export interface Coord {
  /** LaTeX of q, q̇ and q̈ — also the symbol keys. */
  q: string;
  w: string;
  z: string;
  angle: boolean;
  part: string;
  slot: string;
  label: string;
}

/** d/dt along the motion: Σ ∂e/∂q · q̇ + ∂e/∂q̇ · q̈. */
export function dt(e: Expr, coords: readonly Coord[]): Expr {
  const parts: Expr[] = [];
  for (const c of coords) {
    parts.push(mul(d(e, c.q), sym(c.w)));
    parts.push(mul(d(e, c.w), sym(c.z)));
  }
  return add(...parts);
}

/** Drop the terms that hold no coordinate: constants change no equation. */
function dropConstants(e: Expr, coords: readonly Coord[]): Expr {
  const names = new Set(coords.flatMap((c) => [c.q, c.w, c.z]));
  const out = new Expr();
  for (const t of e.terms)
    if (Object.keys(t.m).some((s) => names.has(s)) || Object.keys(t.f).length)
      put(out, t);
  return out;
}

function withoutSymbols(e: Expr, names: ReadonlySet<string>): Expr {
  const out = new Expr();
  for (const t of e.terms)
    if (!Object.keys(t.m).some((s) => names.has(s))) put(out, t);
  return out;
}

// ---------------------------------------------------------------- printing

export interface Printer {
  /** 0 parameter, 1 coordinate, 2 velocity, 3 acceleration */
  rank(s: string): number;
  order(s: string): number;
}

function fracLatex(c: Frac, bare: boolean): string {
  const [n, dd] = c;
  if (dd === 1)
    return bare && Math.abs(n) === 1 ? (n < 0 ? "-" : "") : String(n);
  return `${n < 0 ? "-" : ""}\\frac{${Math.abs(n)}}{${dd}}`;
}

function sortSyms(ss: string[], P: Printer) {
  return ss.sort((a, b) => P.rank(a) - P.rank(b) || P.order(a) - P.order(b));
}

function powLatex(s: string, p: number) {
  if (p === 1) return s;
  const base = s.includes("\\dot") || s.includes("\\ddot") ? `{${s}}` : s;
  return `${base}^{${p}}`;
}

function trigLatex(k: Kind, f: Record<string, number>, P: Printer): string {
  if (k === "1") return "";
  const keys = sortSyms(Object.keys(f), P);
  let arg = "";
  keys.forEach((s, i) => {
    const n = f[s];
    const sign = n < 0 ? "-" : i ? "+" : "";
    const mag = Math.abs(n) === 1 ? "" : String(Math.abs(n));
    arg += `${sign}${mag}${s}`;
  });
  const single = keys.length === 1 && Math.abs(f[keys[0]]) === 1;
  return `\\${k === "c" ? "cos" : "sin"}${single ? " " + arg : `\\left(${arg}\\right)`}`;
}

/** A monomial with its rational, as one product; negative powers go below. */
function monoLatex(
  c: Frac,
  m: Record<string, number>,
  P: Printer,
  tail = ""
): string {
  const upNames = sortSyms(
    Object.keys(m).filter((s) => m[s] > 0),
    P
  );
  const downNames = sortSyms(
    Object.keys(m).filter((s) => m[s] < 0),
    P
  );
  const up = upNames.map((s) => powLatex(s, m[s])).join("");
  const down = downNames.map((s) => powLatex(s, -m[s])).join("");
  const [n, dd] = c;
  const sign = n < 0 ? "-" : "";
  const top = `${Math.abs(n) === 1 && (up || tail) ? "" : Math.abs(n)}${up}`;
  if (!down && dd === 1) return `${sign}${top}${tail}`;
  const bottom = `${dd === 1 ? "" : dd}${down}`;
  return `${sign}\\frac{${top || "1"}}{${bottom}}${tail}`;
}

/** Common factor of a polynomial's terms: rational gcd and smallest powers. */
function commonFactor(ts: Term[]): { c: Frac; m: Record<string, number> } {
  let n = 0;
  let dd = 1;
  for (const t of ts) {
    n = gcd(n, t.c[0]);
    dd = (dd * t.c[1]) / gcd(dd, t.c[1]);
  }
  const lead = ts[0].c[0] < 0 ? -1 : 1;
  const m: Record<string, number> = {};
  for (const s of Object.keys(ts[0].m)) {
    let p = ts[0].m[s];
    let everywhere = true;
    for (const t of ts) {
      const q = t.m[s];
      if (q === undefined || Math.sign(q) !== Math.sign(p)) {
        everywhere = false;
        break;
      }
      p = p > 0 ? Math.min(p, q) : Math.max(p, q);
    }
    if (everywhere) m[s] = p;
  }
  return { c: fr(lead * n, dd), m };
}

/**
 * Textbook layout: terms are grouped by their velocity/acceleration factor
 * and harmonic, each group's coefficient factored — so
 * m₁l₁²θ̈₁ + m₂l₁²θ̈₁ prints as l₁²(m₁+m₂)θ̈₁.
 */
export function latex(
  e: Expr,
  P: Printer,
  opts: { orderByAcc?: readonly string[] } = {}
): string {
  if (e.isZero()) return "0";
  const groups = new Map<
    string,
    {
      kin: Record<string, number>;
      k: Kind;
      f: Record<string, number>;
      ts: Term[];
    }
  >();
  for (const t of e.terms) {
    const kin: Record<string, number> = {};
    const rest: Record<string, number> = {};
    for (const s of Object.keys(t.m)) (P.rank(s) >= 2 ? kin : rest)[s] = t.m[s];
    const key = `${monoKey(kin)}|${trigKey(t.k, t.f)}`;
    let g = groups.get(key);
    if (!g)
      groups.set(
        key,
        (g = { kin, k: t.k, f: t.f as Record<string, number>, ts: [] })
      );
    g.ts.push({ c: t.c, m: rest, k: "1", f: {} });
  }
  const acc = opts.orderByAcc ?? [];
  const score = (g: { kin: Record<string, number>; k: Kind }) => {
    const ks = Object.keys(g.kin);
    const a = ks.find((s) => P.rank(s) === 3);
    if (a) return acc.indexOf(a) + (g.k === "1" ? 0 : 0.5);
    if (ks.length) return 100 + Math.min(...ks.map((s) => P.order(s))) / 1000;
    return 200 + (g.k === "1" ? 0 : 1);
  };
  const list = [...groups.values()].sort((a, b) => score(a) - score(b));
  let out = "";
  list.forEach((g, i) => {
    const ts = g.ts.sort((a, b) => {
      const ra = Math.max(-1, ...Object.keys(a.m).map((s) => P.rank(s)));
      const rb = Math.max(-1, ...Object.keys(b.m).map((s) => P.rank(s)));
      return rb - ra || Object.keys(b.m).length - Object.keys(a.m).length;
    });
    const tail =
      trigLatex(g.k, g.f, P) +
      sortSyms(Object.keys(g.kin), P)
        .map((s) => powLatex(s, g.kin[s]))
        .join("");
    let piece: string;
    if (ts.length === 1) piece = monoLatex(ts[0].c, ts[0].m, P, tail);
    else {
      const cf = commonFactor(ts);
      const inner = ts
        .map((t, j) => {
          const m: Record<string, number> = { ...t.m };
          for (const s of Object.keys(cf.m)) {
            m[s] -= cf.m[s];
            if (m[s] === 0) delete m[s];
          }
          const c = fr(t.c[0] * cf.c[1], t.c[1] * cf.c[0]);
          const s = monoLatex(c, m, P);
          return j && !s.startsWith("-") ? `+${s}` : s;
        })
        .join("");
      piece = monoLatex(cf.c, cf.m, P, `\\left(${inner}\\right)${tail}`);
    }
    out += i && !piece.startsWith("-") ? `+${piece}` : piece;
  });
  return out;
}

// ---------------------------------------------------------------- compiling

export type Fn = (
  q: Float64Array,
  w: Float64Array,
  z: Float64Array,
  p: Float64Array
) => number;

export function compile(
  e: Expr,
  sys: { coords: readonly Coord[]; params: readonly Param[] }
): Fn {
  const where = new Map<string, string>();
  sys.coords.forEach((c, i) => {
    where.set(c.q, `q[${i}]`);
    where.set(c.w, `w[${i}]`);
    where.set(c.z, `z[${i}]`);
  });
  sys.params.forEach((p, i) => where.set(p.key, `p[${i}]`));
  const at = (s: string) => {
    const v = where.get(s);
    if (!v) throw new Error(`unbound symbol ${s}`);
    return v;
  };
  const code = e.terms
    .map((t) => {
      const f = [String(fval(t.c))];
      for (const s of Object.keys(t.m))
        f.push(t.m[s] === 1 ? at(s) : `Math.pow(${at(s)},${t.m[s]})`);
      if (t.k !== "1")
        f.push(
          `Math.${t.k === "c" ? "cos" : "sin"}(${Object.keys(t.f)
            .map((s) => `${t.f[s]}*${at(s)}`)
            .join("+")})`
        );
      return f.join("*");
    })
    .join("+");
  return new Function("q", "w", "z", "p", `return ${code || "0"};`) as Fn;
}

// ---------------------------------------------------------------- the model

export type PartType =
  | "anchor"
  | "cart"
  | "slider"
  | "rod"
  | "elastic"
  | "spring"
  | "magnet"
  | "motor"
  | "pulley"
  | "gears"
  | "charge"
  | "efield"
  | "bfield"
  | "idler"
  | "rope"
  | "link"
  | "gearbox";
/** One stop of a rope: an attachment, a pulley it passes, or a disk it ends on. */
export interface RopeStop {
  id: string;
  /** +1: the rope turns clockwise round this stop, −1 counter-clockwise */
  s?: number;
  /** on a disk's rim, at this angle (rad) in the disk's own frame */
  rim?: number;
  /** a point on a cart or slider, in its frame */
  ox?: number;
  oy?: number;
}
export interface Part {
  id: string;
  type: PartType;
  /** rod, elastic, slider: what it hangs from. motor: its cart. spring, magnet: first end. */
  parent?: string;
  /** spring: second cart, or null for a wall at props.d. magnet: second bob. */
  other?: string | null;
  props: Record<string, number>;
  /** rope: its stops, first to last */
  path?: RopeStop[];
  /** bob: the tank (a slider holding water) it hangs in, when that is not its cart */
  tank?: string;
}
export interface Param {
  key: string;
  value: number;
  part: string;
  prop: string;
  label: string;
  /** a value the engine works out from others (geometry → inertia) */
  derived?: string;
  /** the same value in double-double, from the typed decimals */
  exact?: () => DD;
}
export interface Piece {
  part: string;
  latex: string;
}
/** A potential outside the trig-polynomial normal form, done numerically. */
export interface Opaque {
  part: string;
  /** dipole: two magnets; coulomb: two point charges */
  kind: "dipole" | "coulomb" | "rope";
  a: string;
  b: string;
  /** dipole: the angle coordinates whose sum is each moment's direction */
  angA: number[];
  angB: number[];
  mu: [number, number];
  deps: number[];
  latex: string;
  /** rope: its stops as expressions, its stiffness EA, damping and length */
  rope?: {
    nodes: {
      x: Expr;
      y: Expr;
      /** signed radius: + clockwise wrap, 0 a point */
      rho: number;
      /** last stop wound on a disk: the disk's angle coordinate (−1: none) */
      angle: number;
      gamma0: number;
      end: boolean;
    }[];
    EA: number;
    c: number;
    L0: number;
  };
}

export interface System {
  coords: Coord[];
  params: Param[];
  number: Map<string, number>;
  T: Expr;
  V: Expr;
  /** gravity alone, for display beside the spring pieces */
  Vgrav: Expr;
  D: Expr;
  L: Expr;
  /** display pieces, as a textbook builds them */
  Vpieces: Piece[];
  Dpieces: Piece[];
  Lextra: Piece[];
  Tnotes: string[];
  force: Expr[];
  forceLatex: string[];
  p: Expr[];
  EL: Expr[];
  /** per coordinate: terms of potentials kept as ∂U/∂q (magnets) */
  opaqueLatex: string[][];
  opaque: Opaque[];
  M: Expr[][];
  rest: Expr[];
  H: Expr;
  Hmatches: boolean;
  cyclic: number[];
  pos: Map<string, [Expr, Expr]>;
  /** the angle coordinates whose sum is the tilt of each cart or slider */
  frameAngle: Map<string, number[]>;
  /** supplies that alternate: ε(t) = ε cos(2πft); and circuits whose switch is open */
  drives: { key: string; amp: number; f: number }[];
  locked: number[];
  printer: Printer;
}

type Spec = {
  label: string;
  unit: string;
  sym: (n: number) => string;
  def: number;
  structural?: boolean;
  min?: number;
  draw?: boolean;
  hidden?: boolean;
};
const geo = (label: string, def: number, min?: number): Spec => ({
  label,
  unit: "m",
  sym: () => "",
  def,
  min,
  draw: true,
});
const mount: Record<string, Spec> = {
  ox: { ...geo("mount x on the cart", 0), sym: (n) => `\\xi_{${n}}` },
  oy: { ...geo("mount y on the cart", 0), sym: (n) => `\\eta_{${n}}` },
};
const fluid: Record<string, Spec> = {
  beta: {
    label: "displaced water mass",
    unit: "kg",
    sym: (n) => `\\beta_{${n}}`,
    def: 0,
    structural: true,
    min: 0,
  },
  mA: {
    label: "added mass",
    unit: "kg",
    sym: (n) => `m_{A${n}}`,
    def: 0,
    structural: true,
    min: 0,
  },
  bf: {
    label: "water drag",
    unit: "N·s/m",
    sym: (n) => `b_{f${n}}`,
    def: 0,
    structural: true,
    min: 0,
  },
};

export const PARTS: Record<
  PartType,
  { name: string; props: Record<string, Spec> }
> = {
  anchor: { name: "Pivot", props: {} },
  cart: {
    name: "Cart",
    props: {
      M: {
        label: "mass",
        unit: "kg",
        sym: (n) => `M_{${n}}`,
        def: 2,
        min: 0.01,
      },
      b: {
        label: "rolling friction",
        unit: "N·s/m",
        sym: (n) => `b_{${n}}`,
        def: 0,
        structural: true,
      },
      w: geo("width", 1.1, 0.2),
      h: geo("height", 0.5, 0.1),
      rw: geo("wheel radius", 0.13, 0.03),
      Rb: {
        label: "bowl radius (0 = flat track)",
        unit: "m",
        sym: () => "",
        def: 0,
        structural: true,
        min: 0,
        draw: true,
      },
      ka: {
        label: "suspension stiffness, each strut (0 = rigid)",
        unit: "N/m",
        sym: (n) => `k_{a${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
      ba: {
        label: "suspension damping, each strut",
        unit: "N·s/m",
        sym: (n) => `b_{a${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
      h0: {
        label: "strut free length",
        unit: "m",
        sym: (n) => `h_{0${n}}`,
        def: 1,
      },
      wb: {
        label: "wheelbase",
        unit: "m",
        sym: (n) => `d_{${n}}`,
        def: 4,
        min: 0.1,
      },
      mw: {
        label: "mass of each wheel (a disk)",
        unit: "kg",
        sym: (n) => `m_{w${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
      y: { ...geo("track height", 0), hidden: true },
      cx: { ...geo("bowl centre x", 0), hidden: true },
      cy: { ...geo("bowl centre y", 0), hidden: true },
      wx0: { ...geo("water", 0), hidden: true },
      wx1: { ...geo("water", 0), hidden: true },
      wy0: { ...geo("water", 0), hidden: true },
      wy1: { ...geo("water", 0), hidden: true },
    },
  },
  slider: {
    name: "Sliding mass",
    props: {
      m: {
        label: "mass",
        unit: "kg",
        sym: (n) => `m_{${n}}`,
        def: 1,
        min: 0.01,
      },
      k: {
        label: "mount stiffness",
        unit: "N/m",
        sym: (n) => `k_{${n}}`,
        def: 40,
        min: 0,
      },
      c: {
        label: "mount damping",
        unit: "N·s/m",
        sym: (n) => `c_{${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
      dir: {
        label: "slides along (0 = cart's x, 1 = cart's y, 2 = both)",
        unit: "",
        sym: () => "",
        def: 0,
        structural: true,
        draw: true,
      },
      ky: {
        label: "mount stiffness along y (when both)",
        unit: "N/m",
        sym: (n) => `k_{y${n}}`,
        def: 0,
        min: 0,
      },
      cy: {
        label: "mount damping along y (when both)",
        unit: "N·s/m",
        sym: (n) => `c_{y${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
      p: {
        label: "recoil impulse",
        unit: "N·s",
        sym: () => "",
        def: 4,
        draw: true,
      },
      ...mount,
    },
  },
  rod: {
    name: "Rod + bob",
    props: {
      l: {
        label: "length",
        unit: "m",
        sym: (n) => `l_{${n}}`,
        def: 1.5,
        min: 0.05,
      },
      m: {
        label: "bob mass",
        unit: "kg",
        sym: (n) => `m_{${n}}`,
        def: 1,
        min: 0,
      },
      mr: {
        label: "rod mass (uniform)",
        unit: "kg",
        sym: (n) => `\\mu_{${n}}`,
        def: 0,
        structural: true,
      },
      b: {
        label: "pivot friction",
        unit: "N·m·s",
        sym: (n) => `b_{${n}}`,
        def: 0,
        structural: true,
      },
      R: {
        label: "disk radius (0: a point bob; a disk turns, I = ½mR²)",
        unit: "m",
        sym: (n) => `R_{${n}}`,
        def: 0,
        min: 0,
        structural: true,
      },
      ...fluid,
      ...mount,
    },
  },
  elastic: {
    name: "Spring + bob",
    props: {
      l0: {
        label: "rest length",
        unit: "m",
        sym: (n) => `\\ell_{${n}}`,
        def: 1.5,
        min: 0,
      },
      k: {
        label: "stiffness",
        unit: "N/m",
        sym: (n) => `k_{${n}}`,
        def: 40,
        min: 0.01,
      },
      m: {
        label: "bob mass",
        unit: "kg",
        sym: (n) => `m_{${n}}`,
        def: 1,
        min: 0.01,
      },
      c: {
        label: "spring damping",
        unit: "N·s/m",
        sym: (n) => `c_{${n}}`,
        def: 0,
        structural: true,
      },
      R: {
        label: "disk radius (0: a point bob; a disk turns, I = ½mR²)",
        unit: "m",
        sym: (n) => `R_{${n}}`,
        def: 0,
        min: 0,
        structural: true,
      },
      ...fluid,
      ...mount,
    },
  },
  spring: {
    name: "Spring–damper",
    props: {
      k: {
        label: "stiffness",
        unit: "N/m",
        sym: (n) => `k_{${n}}`,
        def: 10,
        min: 0,
      },
      c: {
        label: "damping",
        unit: "N·s/m",
        sym: (n) => `c_{${n}}`,
        def: 0,
        structural: true,
      },
      s: {
        label: "rest length",
        unit: "m",
        sym: (n) => `s_{${n}}`,
        def: 2,
        min: 0,
      },
      d: { label: "wall position", unit: "m", sym: (n) => `d_{${n}}`, def: -4 },
    },
  },
  magnet: {
    name: "Magnet pair",
    props: {
      mu1: {
        label: "first magnet's moment",
        unit: "A·m²",
        sym: () => "",
        def: 2000,
        draw: true,
      },
      mu2: {
        label: "second magnet's moment",
        unit: "A·m²",
        sym: () => "",
        def: 2000,
        draw: true,
      },
      I1: {
        label: "first magnet turns: its inertia (0 = held level)",
        unit: "kg·m²",
        sym: (n) => `I_{${n}a}`,
        def: 0,
        structural: true,
        min: 0,
      },
      I2: {
        label: "second magnet turns: its inertia",
        unit: "kg·m²",
        sym: (n) => `I_{${n}b}`,
        def: 0,
        structural: true,
        min: 0,
      },
      bz: {
        label: "drag on their turning",
        unit: "N·m·s",
        sym: (n) => `b_{\\zeta ${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
    },
  },
  motor: {
    name: "DC motor + circuit",
    props: {
      eps: {
        label: "supply voltage",
        unit: "V",
        sym: (n) => `\\varepsilon_{${n}}`,
        def: 12,
      },
      Lm: {
        label: "inductance",
        unit: "H",
        sym: (n) => `L_{${n}}`,
        def: 0.05,
        min: 0.001,
      },
      Rm: {
        label: "resistance",
        unit: "Ω",
        sym: (n) => `R_{${n}}`,
        def: 1,
        structural: true,
        min: 0,
      },
      Cm: {
        label: "series capacitor (0 = none)",
        unit: "F",
        sym: (n) => `C_{${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
      K: {
        label: "motor constant",
        unit: "N·m/A",
        sym: (n) => `K_{${n}}`,
        def: 0.5,
      },
      Im: {
        label: "rotor inertia (0 = geared straight to the wheels)",
        unit: "kg·m²",
        sym: (n) => `I_{${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
      bm: {
        label: "bearing drag",
        unit: "N·m·s",
        sym: (n) => `b_{${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
      f: {
        label: "supply frequency (0 = steady)",
        unit: "Hz",
        sym: () => "",
        def: 0,
        structural: true,
        min: 0,
      },
      open: {
        label: "switch open (1 = open)",
        unit: "",
        sym: () => "",
        def: 0,
        structural: true,
        min: 0,
      },
      rho: {
        label: "wheel radius",
        unit: "m",
        sym: (n) => `\\rho_{${n}}`,
        def: 0.1,
        min: 0.01,
      },
      ...mount,
    },
  },
  pulley: {
    name: "Pulley + rope",
    props: {
      R: { ...geo("pulley radius", 0.4, 0.05), sym: (n) => `R_{${n}}` },
      Mp: {
        label: "pulley mass (a disk: I = ½MR²)",
        unit: "kg",
        sym: (n) => `M_{${n}}`,
        def: 1,
        min: 0,
      },
      m1: {
        label: "left mass",
        unit: "kg",
        sym: (n) => `m_{${n}a}`,
        def: 2,
        min: 0.01,
      },
      m2: {
        label: "right mass",
        unit: "kg",
        sym: (n) => `m_{${n}b}`,
        def: 1.5,
        min: 0.01,
      },
      l1: {
        ...geo("left rope, hanging", 1.6, 0.1),
        sym: (n) => `\\ell_{${n}a}`,
      },
      l2: {
        ...geo("right rope, hanging", 1.6, 0.1),
        sym: (n) => `\\ell_{${n}b}`,
      },
      b: {
        label: "bearing friction",
        unit: "N·s/m",
        sym: (n) => `b_{${n}}`,
        def: 0,
        min: 0,
        structural: true,
      },
      x: { ...geo("x", 0), hidden: true },
      y: { ...geo("y", 3), hidden: true },
    },
  },
  gears: {
    name: "Gear pair",
    props: {
      r1: { ...geo("driving gear radius", 0.5, 0.1), sym: (n) => `r_{${n}a}` },
      r2: { ...geo("driven gear radius", 0.8, 0.1), sym: (n) => `r_{${n}b}` },
      m1: {
        label: "driving gear mass (a disk)",
        unit: "kg",
        sym: (n) => `m_{${n}a}`,
        def: 1,
        min: 0,
      },
      m2: {
        label: "driven gear mass (a disk)",
        unit: "kg",
        sym: (n) => `m_{${n}b}`,
        def: 2,
        min: 0.01,
      },
      k: {
        label: "torsion spring on the driven gear",
        unit: "N·m/rad",
        sym: (n) => `\\kappa_{${n}}`,
        def: 6,
        min: 0,
        structural: true,
      },
      b: {
        label: "bearing friction",
        unit: "N·m·s",
        sym: (n) => `b_{${n}}`,
        def: 0,
        min: 0,
        structural: true,
      },
      x: { ...geo("x", 0), hidden: true },
      y: { ...geo("y", 2), hidden: true },
    },
  },
  link: {
    name: "Spring between two masses on a cart",
    props: {
      k: {
        label: "stiffness",
        unit: "N/m",
        sym: (n) => `k_{${n}}`,
        def: 200,
        min: 0,
      },
      c: {
        label: "damping",
        unit: "N·s/m",
        sym: (n) => `c_{${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
    },
  },
  gearbox: {
    name: "Gear train to the wheels",
    props: {
      r1: { ...geo("input gear radius", 0.16, 0.02) },
      r2: { ...geo("output gear radius", 0.24, 0.02) },
      m1: {
        label: "input gear mass (a disk)",
        unit: "kg",
        sym: () => "",
        def: 1,
        min: 0.01,
        structural: true,
      },
      m2: {
        label: "output gear mass (a disk)",
        unit: "kg",
        sym: () => "",
        def: 2,
        min: 0.01,
        structural: true,
      },
      kt: {
        label: "torsion spring to the rotor",
        unit: "N·m/rad",
        sym: (n) => `k_{\\tau ${n}}`,
        def: 40,
        min: 0,
      },
      bt: {
        label: "its damping",
        unit: "N·m·s",
        sym: (n) => `b_{\\tau ${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
      kd: {
        label: "drive-shaft stiffness",
        unit: "N·m/rad",
        sym: (n) => `k_{d${n}}`,
        def: 200,
        min: 0,
      },
      bd: {
        label: "drive-shaft damping",
        unit: "N·m·s",
        sym: (n) => `b_{d${n}}`,
        def: 0,
        structural: true,
        min: 0,
      },
    },
  },
  charge: {
    name: "Point charge",
    props: {
      q: { label: "charge", unit: "C", sym: (n) => `q_{${n}}`, def: 2e-5 },
    },
  },
  efield: {
    name: "Capacitor plates (uniform E)",
    props: {
      Ex: {
        label: "field, x",
        unit: "N/C",
        sym: (n) => `E_{x${n}}`,
        def: 0,
        structural: true,
      },
      Ey: {
        label: "field, y",
        unit: "N/C",
        sym: (n) => `E_{y${n}}`,
        def: 2e5,
        structural: true,
      },
      x0: { ...geo("left", -2), hidden: true },
      x1: { ...geo("right", 2), hidden: true },
      y0: { ...geo("bottom", -1), hidden: true },
      y1: { ...geo("top", 3), hidden: true },
    },
  },
  bfield: {
    name: "Coil (uniform B)",
    props: {
      Bz: {
        label: "field out of the page",
        unit: "T",
        sym: (n) => `B_{${n}}`,
        def: 2e4,
        structural: true,
      },
      x0: { ...geo("left", -2), hidden: true },
      x1: { ...geo("right", 2), hidden: true },
      y0: { ...geo("bottom", -1), hidden: true },
      y1: { ...geo("top", 3), hidden: true },
    },
  },
  idler: {
    name: "Guide pulley",
    props: {
      r: { ...geo("radius", 0.15, 0.02), sym: (n) => `r_{${n}}` },
      ...mount,
    },
  },
  rope: {
    name: "Rope",
    props: {
      EA: {
        label: "rope stiffness EA (a steel cable ~10⁶ N)",
        unit: "N",
        sym: (n) => `EA_{${n}}`,
        def: 2e4,
        min: 1,
      },
      c: {
        label: "rope damping",
        unit: "N·s",
        sym: (n) => `c_{S${n}}`,
        def: 20,
        min: 0,
      },
      L0: {
        label: "unstretched length",
        unit: "m",
        sym: (n) => `L_{${n}}`,
        def: 1,
        min: 0.01,
      },
    },
  },
};

const half = fr(1, 2);

interface Frame {
  r: [Expr, Expr];
  /** the angles whose sum is the frame's tilt (none: it never turns) */
  angle: Coord[];
  /** the cart that carries this part (its water moves with it) */
  carrier: string | null;
}

/** cos or sin of a sum of angle coordinates */
const trigSum = (k: "c" | "s", angles: readonly Coord[]): Expr => {
  const e = new Expr();
  if (!angles.length) return k === "c" ? num(1) : num(0);
  putTrig(e, fr(1), {}, k, Object.fromEntries(angles.map((a) => [a.q, 1])));
  return e;
};
/** its rate */
const rateSum = (angles: readonly Coord[]): Expr =>
  add(...angles.map((a) => sym(a.w)));

/** Everything derivable from the parts, in one pass. */
export function derive(parts: readonly Part[], g: number): System {
  const coords: Coord[] = [];
  const params: Param[] = [];
  const number = new Map<string, number>();
  const pos = new Map<string, [Expr, Expr]>();
  const frames = new Map<string, Frame>();
  const T: Expr[] = [];
  const V: Expr[] = [];
  const Vg: Expr[] = [];
  const Dp: Expr[] = [];
  const extra: Expr[] = [];
  const Vpieces: Piece[] = [];
  const Dpieces: Piece[] = [];
  const Lextra: Piece[] = [];
  const Tnotes: string[] = [];
  const opaque: Opaque[] = [];
  const drives: System["drives"] = [];
  const locked: number[] = [];
  const forces = new Map<string, { e: Expr; latex: string }>();

  let n = 0;
  // fixed things (pivots, guide channels) get no number: the sheets count bodies
  for (const part of parts)
    if (part.type !== "anchor" && !(part.type === "cart" && part.props.fixed))
      number.set(part.id, ++n);

  params.push({ key: "g", value: g, part: "", prop: "g", label: "gravity" });
  const P = (part: Part, prop: string): Expr => {
    const spec = PARTS[part.type].props[prop];
    const key = spec.sym(number.get(part.id)!);
    if (!params.some((p) => p.key === key))
      params.push({
        key,
        value: part.props[prop],
        part: part.id,
        prop,
        label: spec.label,
      });
    return sym(key);
  };
  const derived = (
    part: Part,
    key: string,
    value: number,
    label: string,
    how: string,
    exact?: () => DD
  ): Expr => {
    if (!params.some((p) => p.key === key))
      params.push({
        key,
        value,
        part: part.id,
        prop: key,
        label,
        derived: how,
        exact,
      });
    return sym(key);
  };
  const coord = (
    part: Part,
    slot: string,
    letter: string,
    angle: boolean,
    label: string
  ): Coord => {
    const k = number.get(part.id)!;
    const c: Coord = {
      q: `${letter}_{${k}}`,
      w: `\\dot{${letter}}_{${k}}`,
      z: `\\ddot{${letter}}_{${k}}`,
      angle,
      part: part.id,
      slot,
      label,
    };
    coords.push(c);
    return c;
  };
  const vel = (x: Expr) => dt(x, coords);
  const ke = (mass: Expr, at: [Expr, Expr]) =>
    mul(num(half), mass, add(sq(vel(at[0])), sq(vel(at[1]))));
  const gsym = sym("g");
  const angleOf = new Map<string, Coord>();

  /** A point fixed in a part's frame: offsets turn with a turning chassis. */
  const attach = (parentId: string, ox: Expr, oy: Expr): [Expr, Expr] => {
    const f = frames.get(parentId);
    const base = f?.r ?? pos.get(parentId)!;
    if (!f) return base;
    if (!f.angle.length) return [add(base[0], ox), add(base[1], oy)];
    const c = trigSum("c", f.angle),
      s = trigSum("s", f.angle);
    return [
      add(base[0], mul(ox, c), neg(mul(oy, s))),
      add(base[1], mul(ox, s), mul(oy, c)),
    ];
  };
  /**
   * Where a part sits on its body, as symbols ξ, η (Rafael's report writes
   * these as the vectors s_j): decimals here would print as 9/20 and 1/800.
   */
  const offset = (part: Part, prop: "ox" | "oy"): Expr => {
    const v = part.props[prop] ?? 0;
    if (!v) return num(0);
    const k = number.get(part.id)!;
    const key = prop === "ox" ? `\\xi_{${k}}` : `\\eta_{${k}}`;
    if (!params.some((p) => p.key === key))
      params.push({
        key,
        value: v,
        part: part.id,
        prop,
        label: prop === "ox" ? "mount x on the cart" : "mount y on the cart",
      });
    return sym(key);
  };
  const mountOf = (part: Part) => {
    const host = parts.find((p) => p.id === part.parent);
    const onBody = host && (host.type === "cart" || host.type === "slider");
    return onBody || host?.type === "gears"
      ? attach(part.parent!, offset(part, "ox"), offset(part, "oy"))
      : attach(part.parent!, num(0), num(0));
  };
  const carrierOf = (id: string | undefined): string | null => {
    if (!id) return null;
    const f = frames.get(id);
    if (f) return f.carrier;
    const p = parts.find((q) => q.id === id);
    return p ? carrierOf(p.parent) : null;
  };

  for (const part of parts) {
    const k = number.get(part.id);
    switch (part.type) {
      case "anchor":
        pos.set(part.id, [num(part.props.x), num(part.props.y)]);
        break;
      case "cart": {
        if (part.props.fixed) {
          // held still (a subsystem run on its own): a fixed frame, no coordinate
          const at: [Expr, Expr] = [num(part.props.fx), num(part.props.fy)];
          pos.set(part.id, at);
          frames.set(part.id, { r: at, angle: [], carrier: part.id });
          break;
        }
        const M = P(part, "M");
        const { w: W, h: Hh, rw, Rb } = part.props;
        if (Rb > 0 && part.props.ka > 0) {
          // the full chassis: bowl angle φ, suspension height h, pitch ψ.
          // The axle's midpoint A is the middle of the wheels' chord.
          const ph = coord(
            part,
            "phi",
            "\\varphi",
            true,
            "position in the bowl"
          );
          const hh = coord(part, "h", "h", false, "suspension height");
          const ps = coord(part, "psi", "\\psi", true, "chassis pitch");
          const d2 = P(part, "wb");
          const wb = part.props.wb;
          const a = derived(
            part,
            `a_{${k}}`,
            Math.sqrt((Rb - rw) ** 2 - (wb * wb) / 4),
            "bowl centre to axle midpoint",
            "√((R − r_w)² − d²/4)",
            () => {
              const x = (v: number) => DDm.fromDecimal(v);
              const r = DDm.sub(x(Rb), x(rw));
              return DDm.sqrt(
                DDm.sub(DDm.mul(r, r), DDm.mulN(DDm.mul(x(wb), x(wb)), 0.25))
              );
            }
          );
          const reach = sub(a, sym(hh.q));
          const at: [Expr, Expr] = [
            add(num(part.props.cx), mul(reach, sin(ph.q))),
            sub(num(part.props.cy), mul(reach, cos(ph.q))),
          ];
          pos.set(part.id, at);
          pos.set(`${part.id}:axle`, [
            add(num(part.props.cx), mul(a, sin(ph.q))),
            sub(num(part.props.cy), mul(a, cos(ph.q))),
          ]);
          frames.set(part.id, { r: at, angle: [ph, ps], carrier: part.id });
          T.push(ke(M, at));
          const I = derived(
            part,
            `I_{${k}}`,
            (part.props.M * (W * W + Hh * Hh)) / 12,
            "chassis moment of inertia",
            "M(w² + h²)/12, from its outline",
            () => {
              const x = (v: number) => DDm.fromDecimal(v);
              const s = DDm.add(DDm.mul(x(W), x(W)), DDm.mul(x(Hh), x(Hh)));
              return DDm.div(DDm.mul(x(part.props.M), s), [12, 0]);
            }
          );
          T.push(mul(num(half), I, sq(rateSum([ph, ps]))));
          V.push(mul(M, gsym, at[1]));
          Vg.push(mul(M, gsym, at[1]));
          if (part.props.mw) {
            // two rolling disks: ½·2(m_w(R−r_w)² + ½m_w r_w² c_w²)φ̇², c_w r_w = R − r_w
            const Iw = derived(
              part,
              `J_{w${k}}`,
              3 * part.props.mw * (Rb - rw) ** 2,
              "both wheels, rolling in the bowl",
              "2·(3/2)·m_w(R − r_w)²",
              () => {
                const x = (v: number) => DDm.fromDecimal(v);
                const r = DDm.sub(x(Rb), x(rw));
                return DDm.mulN(DDm.mul(x(part.props.mw), DDm.mul(r, r)), 3);
              }
            );
            T.push(mul(num(half), Iw, sq(sym(ph.w))));
            const y = sub(num(part.props.cy), mul(a, cos(ph.q)));
            V.push(mul(num(2), P(part, "mw"), gsym, y));
            Vg.push(mul(num(2), P(part, "mw"), gsym, y));
          }
          // the two struts: e± = h − h₀ ± (d/2) sin ψ
          for (const side of [1, -1]) {
            const e = add(
              sub(sym(hh.q), P(part, "h0")),
              scale(mul(d2, sin(ps.q)), fr(side, 2))
            );
            V.push(mul(num(half), P(part, "ka"), sq(e)));
            if (part.props.ba)
              Dp.push(mul(num(half), P(part, "ba"), sq(vel(e))));
          }
          const strut = `h_{${k}}-h_{0${k}}\\pm\\tfrac{d_{${k}}}{2}\\sin\\psi_{${k}}`;
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}k_{a${k}}\\sum_{\\pm}\\left(${strut}\\right)^{2}`,
          });
          if (part.props.ba)
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{a${k}}\\sum_{\\pm}\\left(\\tfrac{d}{dt}\\left[${strut}\\right]\\right)^{2}`,
            });
          if (part.props.b) {
            Dp.push(mul(num(half), P(part, "b"), sq(sym(ph.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{${k}}{${ph.w}}^{2}`,
            });
          }
        } else if (Rb > 0) {
          // a cart rolling inside a circular bowl: one angle, and the chassis turns with it
          const ph = coord(
            part,
            "phi",
            "\\varphi",
            true,
            "position in the bowl"
          );
          // a straight chassis over a curved bowl sags by w²/8R in the middle:
          // it rides that much (plus a hand's width) above the wheel line
          const clear = (W * W) / (8 * Rb) + 0.1;
          const a = derived(
            part,
            `a_{${k}}`,
            Rb - rw - Hh / 2 - clear,
            "bowl centre to cart centre",
            "R − r_w − h/2 − (w²/8R + 0.1)",
            () => {
              const x = (v: number) => DDm.fromDecimal(v);
              const w2 = DDm.mul(x(W), x(W));
              const clr = DDm.add(DDm.div(w2, DDm.mulN(x(Rb), 8)), x(0.1));
              return DDm.sub(
                DDm.sub(DDm.sub(x(Rb), x(rw)), DDm.mulN(x(Hh), 0.5)),
                clr
              );
            }
          );
          const at: [Expr, Expr] = [
            add(num(part.props.cx), mul(a, sin(ph.q))),
            sub(num(part.props.cy), mul(a, cos(ph.q))),
          ];
          pos.set(part.id, at);
          frames.set(part.id, { r: at, angle: [ph], carrier: part.id });
          T.push(ke(M, at));
          const I = derived(
            part,
            `I_{${k}}`,
            (part.props.M * (W * W + Hh * Hh)) / 12,
            "chassis moment of inertia",
            "M(w² + h²)/12, from its outline",
            () => {
              const x = (v: number) => DDm.fromDecimal(v);
              const s = DDm.add(DDm.mul(x(W), x(W)), DDm.mul(x(Hh), x(Hh)));
              return DDm.div(DDm.mul(x(part.props.M), s), [12, 0]);
            }
          );
          T.push(mul(num(half), I, sq(sym(ph.w))));
          Tnotes.push(
            `I_{${k}}=\\tfrac{1}{12}M_{${k}}\\left(w^{2}+h^{2}\\right)\\text{ from the chassis outline}`
          );
          V.push(mul(M, gsym, at[1]));
          Vg.push(mul(M, gsym, at[1]));
          if (part.props.b) {
            Dp.push(mul(num(half), P(part, "b"), sq(sym(ph.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{${k}}{${ph.w}}^{2}`,
            });
          }
        } else {
          const x = coord(part, "x", "x", false, "cart position");
          const at: [Expr, Expr] = [sym(x.q), num(part.props.y)];
          pos.set(part.id, at);
          frames.set(part.id, { r: at, angle: [], carrier: part.id });
          T.push(mul(num(half), M, sq(sym(x.w))));
          if (part.props.b) {
            Dp.push(mul(num(half), P(part, "b"), sq(sym(x.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{${k}}\\dot{x}_{${k}}^{2}`,
            });
          }
        }
        break;
      }
      case "slider": {
        const host = frames.get(part.parent!);
        if (!host) break;
        const u = coord(part, "u", "u", false, "slide on its mount");
        const along = part.props.dir === 1;
        const both = part.props.dir === 2;
        const v = both
          ? coord(part, "v", "v", false, "bounce on its mount")
          : null;
        const ox = add(offset(part, "ox"), along ? num(0) : sym(u.q));
        const oy = add(
          offset(part, "oy"),
          along ? sym(u.q) : v ? sym(v.q) : num(0)
        );
        const at = attach(part.parent!, ox, oy);
        pos.set(part.id, at);
        frames.set(part.id, {
          r: at,
          angle: host.angle,
          carrier: host.carrier,
        });
        const m = P(part, "m");
        T.push(ke(m, at));
        V.push(mul(m, gsym, at[1]));
        Vg.push(mul(m, gsym, at[1]));
        if (v) {
          V.push(mul(num(half), P(part, "ky"), sq(sym(v.q))));
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}k_{y${k}}v_{${k}}^{2}`,
          });
          if (part.props.cy) {
            Dp.push(mul(num(half), P(part, "cy"), sq(sym(v.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}c_{y${k}}\\dot{v}_{${k}}^{2}`,
            });
          }
        }
        if (part.props.k) {
          V.push(mul(num(half), P(part, "k"), sq(sym(u.q))));
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}k_{${k}}u_{${k}}^{2}`,
          });
        }
        if (part.props.c) {
          Dp.push(mul(num(half), P(part, "c"), sq(sym(u.w))));
          Dpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}c_{${k}}\\dot{u}_{${k}}^{2}`,
          });
        }
        break;
      }
      case "rod":
      case "elastic": {
        const base = mountOf(part);
        const th = coord(part, "th", "\\theta", true, "angle from vertical");
        angleOf.set(part.id, th);
        let len: Expr;
        let r: Coord | undefined;
        if (part.type === "rod") len = P(part, "l");
        else {
          r = coord(part, "r", "r", false, "spring length");
          len = sym(r.q);
        }
        const bob: [Expr, Expr] = [
          add(base[0], mul(len, sin(th.q))),
          sub(base[1], mul(len, cos(th.q))),
        ];
        pos.set(part.id, bob);
        const m = P(part, "m");
        T.push(ke(m, bob));
        // buoyancy: the displaced water's weight pushes up, so gravity sees m − β
        const weight = part.props.beta ? sub(m, P(part, "beta")) : m;
        V.push(mul(weight, gsym, bob[1]));
        Vg.push(mul(weight, gsym, bob[1]));
        if (part.props.mA || part.props.bf) {
          // the water moves with its cart: v_f = v_C + χ̇ k × (r − r_C)
          const cid = part.tank ?? carrierOf(part.parent);
          const cf = cid ? frames.get(cid)! : null;
          let vf: [Expr, Expr] = [num(0), num(0)];
          if (cf) {
            const chiDot = rateSum(cf.angle);
            vf = [
              sub(vel(cf.r[0]), mul(chiDot, sub(bob[1], cf.r[1]))),
              add(vel(cf.r[1]), mul(chiDot, sub(bob[0], cf.r[0]))),
            ];
          }
          const rel2 = add(
            sq(sub(vel(bob[0]), vf[0])),
            sq(sub(vel(bob[1]), vf[1]))
          );
          if (part.tank && part.props.beta) {
            // the tank's own mass counts its full water: a bob takes β out of
            // it, ½(m − β)v² + ½(m_A + β)|v − v_f|²
            const bt = P(part, "beta");
            T.push(neg(ke(bt, bob)), mul(num(half), bt, rel2));
          }
          if (part.props.mA) {
            T.push(mul(num(half), P(part, "mA"), rel2));
            Tnotes.push(
              `\\tfrac{1}{2}m_{A${k}}\\left|\\dot{\\mathbf r}_{${k}}-\\mathbf v_{f}\\right|^{2}\\text{: water dragged along by bob ${k}}`
            );
          }
          if (part.props.bf) {
            Dp.push(mul(num(half), P(part, "bf"), rel2));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{f${k}}\\left|\\dot{\\mathbf r}_{${k}}-\\mathbf v_{f}\\right|^{2}`,
            });
          }
        }
        if (part.props.R) {
          // a disk, not a point: it turns on its own, T gains ½·(½mR²)·φ̇²
          const ph = coord(part, "phi", "\\varphi", true, "disk turned");
          T.push(mul(num(fr(1, 4)), m, sq(P(part, "R")), sq(sym(ph.w))));
          Tnotes.push(
            `\\tfrac{1}{2}\\cdot\\tfrac{1}{2}m_{${k}}R_{${k}}^{2}\\dot{\\varphi}_{${k}}^{2}\\text{: disk ${k} turning}`
          );
        }
        if (part.type === "rod" && part.props.mr) {
          const mu = P(part, "mr");
          const centre: [Expr, Expr] = [
            add(base[0], mul(num(half), len, sin(th.q))),
            sub(base[1], mul(num(half), len, cos(th.q))),
          ];
          T.push(ke(mu, centre));
          // a uniform rod spins about its centre too: I = μl²/12
          T.push(mul(num(fr(1, 24)), mu, sq(len), sq(sym(th.w))));
          V.push(mul(mu, gsym, centre[1]));
          Vg.push(mul(mu, gsym, centre[1]));
        }
        if (part.type === "rod" && part.props.b) {
          const parentAngle = angleOf.get(part.parent!);
          const rel = parentAngle
            ? sub(sym(th.w), sym(parentAngle.w))
            : sym(th.w);
          Dp.push(mul(num(half), P(part, "b"), sq(rel)));
          Dpieces.push({
            part: part.id,
            latex: parentAngle
              ? `\\frac{1}{2}b_{${k}}\\left(${th.w}-${parentAngle.w}\\right)^{2}`
              : `\\frac{1}{2}b_{${k}}${th.w}^{2}`,
          });
        }
        if (r) {
          const stretch = sub(sym(r.q), P(part, "l0"));
          V.push(mul(num(half), P(part, "k"), sq(stretch)));
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}k_{${k}}\\left(r_{${k}}-\\ell_{${k}}\\right)^{2}`,
          });
          if (part.props.c) {
            Dp.push(mul(num(half), P(part, "c"), sq(sym(r.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}c_{${k}}\\dot{r}_{${k}}^{2}`,
            });
          }
        }
        break;
      }
      case "spring": {
        const a = coords.find((c) => c.part === part.parent && c.slot === "x");
        if (!a) break;
        const other = part.other
          ? coords.find((c) => c.part === part.other && c.slot === "x")
          : undefined;
        if (part.other && !other) break;
        const left = other ? sym(a.q) : P(part, "d");
        const right = other ? sym(other.q) : sym(a.q);
        const wallRight = !other && part.props.side === 1;
        const ext = wallRight
          ? sub(sub(P(part, "d"), sym(a.q)), P(part, "s"))
          : sub(sub(right, left), P(part, "s"));
        V.push(mul(num(half), P(part, "k"), sq(ext)));
        const extLatex = other
          ? `${other.q}-${a.q}-s_{${k}}`
          : wallRight
            ? `d_{${k}}-${a.q}-s_{${k}}`
            : `${a.q}-d_{${k}}-s_{${k}}`;
        Vpieces.push({
          part: part.id,
          latex: `\\frac{1}{2}k_{${k}}\\left(${extLatex}\\right)^{2}`,
        });
        if (part.props.c) {
          const rel = other ? sub(sym(other.w), sym(a.w)) : sym(a.w);
          Dp.push(mul(num(half), P(part, "c"), sq(rel)));
          Dpieces.push({
            part: part.id,
            latex: other
              ? `\\frac{1}{2}c_{${k}}\\left(${other.w}-${a.w}\\right)^{2}`
              : `\\frac{1}{2}c_{${k}}${a.w}^{2}`,
          });
        }
        break;
      }
      case "pulley": {
        // an ideal rope over a disk: one coordinate s, the rope run; the
        // disk turns s/R, so its ½·(½M R²)(ṡ/R)² is ¼M ṡ² — no R left
        const sc = coord(part, "s", "s", false, "rope run (left side down)");
        const { x, y } = part.props;
        const R = part.props.R;
        const left: [Expr, Expr] = [
          num(x - R),
          sub(sub(num(y), P(part, "l1")), sym(sc.q)),
        ];
        const right: [Expr, Expr] = [
          num(x + R),
          add(sub(num(y), P(part, "l2")), sym(sc.q)),
        ];
        pos.set(part.id, [num(x), num(y)]);
        pos.set(`${part.id}:a`, left);
        pos.set(`${part.id}:b`, right);
        const ma = P(part, "m1");
        const mb = P(part, "m2");
        T.push(ke(ma, left), ke(mb, right));
        if (part.props.Mp) {
          T.push(mul(num(fr(1, 4)), P(part, "Mp"), sq(sym(sc.w))));
          Tnotes.push(
            `\\tfrac{1}{2}\\left(\\tfrac{1}{2}M_{${k}}R_{${k}}^{2}\\right)\\left(\\tfrac{${sc.w}}{R_{${k}}}\\right)^{2}=\\tfrac{1}{4}M_{${k}}${sc.w}^{2}\\text{: the pulley, a disk}`
          );
        }
        V.push(mul(ma, gsym, left[1]), mul(mb, gsym, right[1]));
        Vg.push(mul(ma, gsym, left[1]), mul(mb, gsym, right[1]));
        if (part.props.b) {
          Dp.push(mul(num(half), P(part, "b"), sq(sym(sc.w))));
          Dpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}b_{${k}}{${sc.w}}^{2}`,
          });
        }
        break;
      }
      case "gears": {
        // two meshed disks; the coordinate is the driven gear's angle ψ, the
        // driving gear turns −(r_b/r_a)ψ. Inertia from geometry: ½ m r² each,
        // and ½(½ m_a r_a²)(r_b ψ̇/r_a)² + ½(½ m_b r_b²)ψ̇² = ¼(m_a + m_b) r_b² ψ̇²
        const ps = coord(part, "psi", "\\psi", true, "driven gear's angle");
        const { x, y, r1, r2 } = part.props;
        const rb = P(part, "r2");
        const ma = P(part, "m1");
        const mb = P(part, "m2");
        T.push(mul(num(fr(1, 4)), add(ma, mb), sq(rb), sq(sym(ps.w))));
        Tnotes.push(
          `\\tfrac{1}{2}\\left(\\tfrac{1}{2}m_{${k}a}r_{${k}a}^{2}\\right)\\left(\\tfrac{r_{${k}b}}{r_{${k}a}}${ps.w}\\right)^{2}+\\tfrac{1}{2}\\left(\\tfrac{1}{2}m_{${k}b}r_{${k}b}^{2}\\right)${ps.w}^{2}\\text{: the gears, disks}`
        );
        const centre: [Expr, Expr] = [num(x + r1 + r2), num(y)];
        pos.set(part.id, centre);
        frames.set(part.id, { r: centre, angle: [ps], carrier: null });
        if (part.props.k) {
          V.push(mul(num(half), P(part, "k"), sq(sym(ps.q))));
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}\\kappa_{${k}}${ps.q}^{2}`,
          });
        }
        if (part.props.b) {
          Dp.push(mul(num(half), P(part, "b"), sq(sym(ps.w))));
          Dpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}b_{${k}}{${ps.w}}^{2}`,
          });
        }
        break;
      }
      case "link": {
        const at = (id: string | null | undefined) =>
          coords.find((c) => c.part === id && c.slot === "u");
        const a = at(part.parent),
          b = at(part.other);
        if (!a || !b) break;
        const e = sub(sym(b.q), sym(a.q));
        V.push(mul(num(half), P(part, "k"), sq(e)));
        Vpieces.push({
          part: part.id,
          latex: `\\frac{1}{2}k_{${k}}\\left(${b.q}-${a.q}\\right)^{2}`,
        });
        if (part.props.c) {
          Dp.push(mul(num(half), P(part, "c"), sq(vel(e))));
          Dpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}c_{${k}}\\left(${b.w}-${a.w}\\right)^{2}`,
          });
        }
        break;
      }
      case "gearbox": {
        // input gear γ (on the rotor's torsion spring), output gear −nγ, and
        // a drive shaft that twists by e_d = nγ − c_wφ − χ against the wheels
        const f = frames.get(part.parent!);
        const cart = parts.find((q) => q.id === f?.carrier);
        const al = coords.find((c) => c.part === part.other && c.slot === "al");
        if (!f || !cart || !(cart.props.Rb > 0)) break;
        const ph = coords.find((c) => c.part === cart.id && c.slot === "phi")!;
        const { r1, r2, m1, m2 } = part.props;
        const ga = coord(part, "ga", "\\gamma", true, "input gear turned");
        const x = (v: number) => DDm.fromDecimal(v);
        const nn = derived(
          part,
          `n_{${k}}`,
          r1 / r2,
          "gear ratio",
          "r₁/r₂",
          () => DDm.div(x(r1), x(r2))
        );
        const Ia = derived(
          part,
          `I_{${k}a}`,
          (m1 * r1 * r1) / 2,
          "input gear inertia",
          "½m₁r₁²",
          () => DDm.mulN(DDm.mul(x(m1), DDm.mul(x(r1), x(r1))), 0.5)
        );
        const Ib = derived(
          part,
          `I_{${k}b}`,
          (m2 * r2 * r2) / 2,
          "output gear inertia",
          "½m₂r₂²",
          () => DDm.mulN(DDm.mul(x(m2), DDm.mul(x(r2), x(r2))), 0.5)
        );
        const cw = derived(
          part,
          `c_{w${k}}`,
          (cart.props.Rb - cart.props.rw) / cart.props.rw,
          "wheel turns per radian of bowl",
          "(R − r_w)/r_w",
          () =>
            DDm.div(
              DDm.sub(x(cart.props.Rb), x(cart.props.rw)),
              x(cart.props.rw)
            )
        );
        const chi = rateSum(f.angle);
        T.push(
          mul(num(half), Ia, sq(add(chi, sym(ga.w)))),
          mul(num(half), Ib, sq(sub(chi, mul(nn, sym(ga.w)))))
        );
        Tnotes.push(
          `\\tfrac{1}{2}I_{${k}a}\\left(\\dot\\chi+${ga.w}\\right)^{2}+\\tfrac{1}{2}I_{${k}b}\\left(\\dot\\chi-n_{${k}}${ga.w}\\right)^{2}\\text{: the gears, disks}`
        );
        const twist = (label: string, e: Expr, kk: string, bb: string) => {
          V.push(mul(num(half), P(part, kk), sq(e)));
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}${PARTS.gearbox.props[kk].sym(k!)}\\left(${label}\\right)^{2}`,
          });
          if (part.props[bb]) {
            Dp.push(mul(num(half), P(part, bb), sq(vel(e))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}${PARTS.gearbox.props[bb].sym(k!)}\\left(\\tfrac{d}{dt}\\left[${label}\\right]\\right)^{2}`,
            });
          }
        };
        if (al) twist(`${al.q}-${ga.q}`, sub(sym(al.q), sym(ga.q)), "kt", "bt");
        const chiQ = add(...f.angle.map((c) => sym(c.q)));
        twist(
          `n_{${k}}${ga.q}-c_{w${k}}${ph.q}-\\chi`,
          sub(sub(mul(nn, sym(ga.q)), mul(cw, sym(ph.q))), chiQ),
          "kd",
          "bd"
        );
        break;
      }
      case "idler":
        pos.set(part.id, mountOf(part));
        break;
      case "rope":
      case "charge":
      case "efield":
      case "bfield":
        break; // after every body has its position: see below the loop
      case "magnet": {
        // the dipole–dipole energy has 1/d³ in it: outside the normal form,
        // so it is kept as U_B and its gradient is taken numerically
        if (!pos.get(part.parent!) || !part.other || !pos.get(part.other))
          break;
        const cid = carrierOf(part.parent);
        const ang = cid ? frames.get(cid)!.angle : [];
        // free to turn: each bar has its own angle ζ on top of the chassis tilt
        const own = (slot: string, tag: string, I: string) => {
          if (!part.props[I]) return [];
          const zc = coord(part, slot, "\\zeta", true, `magnet ${tag} turned`);
          for (const key of ["q", "w", "z"] as const)
            zc[key] = zc[key].replace(`{${k}}`, `{${k}${tag}}`);
          T.push(mul(num(half), P(part, I), sq(add(rateSum(ang), sym(zc.w)))));
          if (part.props.bz)
            Dp.push(mul(num(half), P(part, "bz"), sq(sym(zc.w))));
          return [zc];
        };
        const angA = [...ang, ...own("z1", "a", "I1")],
          angB = [...ang, ...own("z2", "b", "I2")];
        if (part.props.I1 || part.props.I2) {
          Tnotes.push(
            `\\tfrac{1}{2}I_{${k}a}\\left(\\dot\\chi+\\dot\\zeta_{${k}a}\\right)^{2}+\\tfrac{1}{2}I_{${k}b}\\left(\\dot\\chi+\\dot\\zeta_{${k}b}\\right)^{2}\\text{: the magnets turning}`
          );
          if (part.props.bz)
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{\\zeta ${k}}\\left(\\dot\\zeta_{${k}a}^{2}+\\dot\\zeta_{${k}b}^{2}\\right)`,
            });
        }
        const names = new Set<string>();
        for (const e of [...pos.get(part.parent!)!, ...pos.get(part.other)!])
          for (const t of e.terms)
            for (const s of [...Object.keys(t.m), ...Object.keys(t.f)])
              names.add(s);
        for (const c of [...angA, ...angB]) names.add(c.q);
        const deps = coords
          .map((c, i) => (names.has(c.q) ? i : -1))
          .filter((i) => i >= 0);
        const na = number.get(part.parent!);
        const nb = number.get(part.other);
        opaque.push({
          part: part.id,
          kind: "dipole",
          a: part.parent!,
          b: part.other,
          angA: angA.map((c) => coords.indexOf(c)),
          angB: angB.map((c) => coords.indexOf(c)),
          mu: [part.props.mu1, part.props.mu2],
          deps,
          latex: `U_{B${k}}=\\frac{\\mu_{0}}{4\\pi d^{3}}\\left[\\boldsymbol\\mu_{${na}}\\cdot\\boldsymbol\\mu_{${nb}}-3\\left(\\boldsymbol\\mu_{${na}}\\cdot\\hat{\\mathbf d}\\right)\\left(\\boldsymbol\\mu_{${nb}}\\cdot\\hat{\\mathbf d}\\right)\\right],\\quad \\mathbf d=\\mathbf r_{${nb}}-\\mathbf r_{${na}}`,
        });
        Vpieces.push({ part: part.id, latex: `U_{B${k}}` });
        break;
      }
      case "motor": {
        const host = parts.find((p) => p.id === part.parent);
        const rotor = part.props.Im > 0 && frames.has(part.parent!);
        const cart = coords.find(
          (c) => c.part === part.parent && (c.slot === "x" || c.slot === "phi")
        );
        if (!host || !(cart || rotor)) break;
        const Q = coord(part, "Q", "Q", false, "charge through the motor");
        // magnetic energy ½LQ̇² is the circuit's "kinetic" term
        T.push(mul(num(half), P(part, "Lm"), sq(sym(Q.w))));
        if (part.props.Cm) {
          V.push(mul(num(half), sym(`C_{${k}}`, -1), sq(sym(Q.q))));
          P(part, "Cm");
          Vpieces.push({
            part: part.id,
            latex: `\\frac{${Q.q}^{2}}{2C_{${k}}}`,
          });
        }
        // the motor: torque K·i on the wheels, back-EMF K·ω, ω the wheels' spin on the chassis
        if (rotor) {
          // the rotor turns by α in its housing: torque K·i on it, back-EMF K·α̇
          const al = coord(part, "al", "\\alpha", true, "rotor turned");
          T.push(
            mul(
              num(half),
              P(part, "Im"),
              sq(add(rateSum(frames.get(part.parent!)!.angle), sym(al.w)))
            )
          );
          Tnotes.push(
            `\\tfrac{1}{2}I_{${k}}\\left(\\dot\\chi+${al.w}\\right)^{2}\\text{: the rotor}`
          );
          if (part.props.bm) {
            Dp.push(mul(num(half), P(part, "bm"), sq(sym(al.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{${k}}${al.w}^{2}`,
            });
          }
          extra.push(mul(P(part, "K"), sym(al.q), sym(Q.w)));
          Lextra.push({ part: part.id, latex: `K_{${k}}${al.q}${Q.w}` });
        } else if (cart!.slot === "x") {
          extra.push(
            mul(P(part, "K"), sym(`\\rho_{${k}}`, -1), sym(cart!.q), sym(Q.w))
          );
          P(part, "rho");
          Lextra.push({
            part: part.id,
            latex: `\\frac{K_{${k}}}{\\rho_{${k}}}${cart!.q}${Q.w}`,
          });
        } else {
          // in a bowl the wheel turns (R − r_w)φ̇/r_w and the chassis φ̇ more: Rφ̇/r_w
          const nu = derived(
            part,
            `\\nu_{${k}}`,
            host.props.Rb / host.props.rw,
            "wheel turns per radian of bowl",
            "R/r_w",
            () =>
              DDm.div(
                DDm.fromDecimal(host.props.Rb),
                DDm.fromDecimal(host.props.rw)
              )
          );
          extra.push(mul(P(part, "K"), nu, sym(cart!.q), sym(Q.w)));
          Lextra.push({
            part: part.id,
            latex: `K_{${k}}\\nu_{${k}}${cart!.q}${Q.w}`,
          });
        }
        if (part.props.Rm) {
          Dp.push(mul(num(half), P(part, "Rm"), sq(sym(Q.w))));
          Dpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}R_{${k}}${Q.w}^{2}`,
          });
        }
        const eps = P(part, "eps");
        forces.set(Q.q, {
          e: eps,
          latex: part.props.f
            ? `\\varepsilon_{${k}}\\cos\\left(2\\pi\\cdot${part.props.f}\\,t\\right)`
            : `\\varepsilon_{${k}}`,
        });
        if (part.props.f)
          drives.push({
            key: PARTS.motor.props.eps.sym(k!),
            amp: part.props.eps,
            f: part.props.f,
          });
        if (part.props.open) locked.push(coords.indexOf(Q));
        break;
      }
    }
  }

  const rank = new Map<string, number>();
  const order = new Map<string, number>();
  params.forEach((p, i) => {
    rank.set(p.key, 0);
    order.set(p.key, i);
  });
  coords.forEach((c, i) => {
    rank.set(c.q, 1);
    rank.set(c.w, 2);
    rank.set(c.z, 3);
    for (const s of [c.q, c.w, c.z]) order.set(s, i);
  });
  const printer: Printer = {
    rank: (s) => rank.get(s) ?? 0,
    order: (s) => order.get(s) ?? 99,
  };

  // ---- charges: Coulomb pairs (kept as U_E, outside the normal form),
  // uniform E (a potential −q E·r) and uniform B (L gains ½ q B (x ẏ − y ẋ),
  // the vector potential A = ½ B × r: velocity-linear, so H is still T + V)
  const charges = parts.filter(
    (p) => p.type === "charge" && p.parent && pos.get(p.parent)
  );
  const depsOf = (exprs: Expr[]) => {
    const names = new Set<string>();
    for (const e of exprs)
      for (const t of e.terms)
        for (const s2 of [...Object.keys(t.m), ...Object.keys(t.f)])
          names.add(s2);
    return coords
      .map((c, i) => (names.has(c.q) ? i : -1))
      .filter((i) => i >= 0);
  };
  for (const c of charges) P(c, "q");
  for (let i = 0; i < charges.length; i++)
    for (let j = i + 1; j < charges.length; j++) {
      const a = charges[i],
        b = charges[j];
      const deps = depsOf([...pos.get(a.parent!)!, ...pos.get(b.parent!)!]);
      if (!deps.length) continue;
      const na = number.get(a.id),
        nb = number.get(b.id);
      opaque.push({
        part: a.id,
        kind: "coulomb",
        a: a.parent!,
        b: b.parent!,
        angA: [],
        angB: [],
        mu: [a.props.q, b.props.q],
        deps,
        latex: `U_{E${na}${nb}}=\\frac{1}{4\\pi\\varepsilon_{0}}\\frac{q_{${na}}q_{${nb}}}{\\left|\\mathbf r_{${nb}}-\\mathbf r_{${na}}\\right|}`,
      });
      Vpieces.push({ part: a.id, latex: `U_{E${na}${nb}}` });
    }
  for (const f of parts.filter((p) => p.type === "efield"))
    for (const c of charges) {
      const r = pos.get(c.parent!)!;
      const nc = number.get(c.id),
        nf = number.get(f.id);
      const terms: Expr[] = [];
      if (f.props.Ex) terms.push(mul(P(f, "Ex"), r[0]));
      if (f.props.Ey) terms.push(mul(P(f, "Ey"), r[1]));
      if (!terms.length) continue;
      V.push(neg(mul(sym(`q_{${nc}}`), add(...terms))));
      Vpieces.push({
        part: f.id,
        latex: `-q_{${nc}}\\,\\mathbf E_{${nf}}\\cdot\\mathbf r_{${nc}}`,
      });
    }
  for (const f of parts.filter((p) => p.type === "bfield"))
    for (const c of charges) {
      if (!f.props.Bz) continue;
      const r = pos.get(c.parent!)!;
      const nc = number.get(c.id),
        nf = number.get(f.id);
      extra.push(
        mul(
          num(half),
          sym(`q_{${nc}}`),
          P(f, "Bz"),
          sub(mul(r[0], vel(r[1])), mul(r[1], vel(r[0])))
        )
      );
      Lextra.push({
        part: f.id,
        latex: `\\tfrac{1}{2}q_{${nc}}B_{${nf}}\\left(x_{${nc}}\\dot y_{${nc}}-y_{${nc}}\\dot x_{${nc}}\\right)`,
      });
    }

  // ---- ropes: an elastic cable (EA) through guide pulleys and onto disks.
  // Its length is the true belt length (tangents + wrapped arcs), outside the
  // normal form, so it is kept as U_S = ½(EA/L₀)(L − L₀)² while taut.
  for (const r of parts.filter((p) => p.type === "rope" && p.path?.length)) {
    const kR = number.get(r.id)!;
    const stops = r.path!;
    const nodes: NonNullable<Opaque["rope"]>["nodes"] = [];
    let ok = true;
    stops.forEach((st, i) => {
      const host = parts.find((p) => p.id === st.id);
      const at = pos.get(st.id);
      if (!host || !at) return void (ok = false);
      const R = host.props.R ?? 0;
      const phi = coords.findIndex((c) => c.part === st.id && c.slot === "phi");
      const last = i === stops.length - 1;
      if (st.rim !== undefined && R && (i === 0 || !last || !st.s)) {
        // a point on the rim: centre + R(cos(φ+γ₀), sin(φ+γ₀))
        const cg = Math.cos(st.rim),
          sg = Math.sin(st.rim);
        const c = phi >= 0 ? cos(coords[phi].q) : num(1);
        const s2 = phi >= 0 ? sin(coords[phi].q) : num(0);
        nodes.push({
          x: add(at[0], mul(num(R), sub(mul(num(cg), c), mul(num(sg), s2)))),
          y: add(at[1], mul(num(R), add(mul(num(sg), c), mul(num(cg), s2)))),
          rho: 0,
          angle: -1,
          gamma0: 0,
          end: false,
        });
        return;
      }
      const radius = host.type === "idler" ? host.props.r : R;
      const turn = i === 0 || (last && st.rim === undefined) ? 0 : (st.s ?? 1);
      const point =
        st.ox || st.oy ? attach(st.id, num(st.ox ?? 0), num(st.oy ?? 0)) : at;
      nodes.push({
        x: point[0],
        y: point[1],
        rho: turn * radius,
        angle: last && st.rim !== undefined ? phi : -1,
        gamma0: st.rim ?? 0,
        end: last && st.rim !== undefined,
      });
    });
    if (!ok || nodes.length < 2) continue;
    const deps = [
      ...new Set([
        ...depsOf(nodes.flatMap((nd) => [nd.x, nd.y])),
        ...nodes.map((nd) => nd.angle).filter((a) => a >= 0),
      ]),
    ].sort((a, b) => a - b);
    if (!deps.length) continue;
    opaque.push({
      part: r.id,
      kind: "rope",
      a: stops[0].id,
      b: stops[stops.length - 1].id,
      angA: [],
      angB: [],
      mu: [0, 0],
      deps,
      latex: `U_{S${kR}}=\\frac{1}{2}\\frac{EA_{${kR}}}{L_{${kR}}}\\left\\langle \\ell_{${kR}}(\\mathbf q)-L_{${kR}}\\right\\rangle_{+}^{2}`,
      rope: { nodes, EA: r.props.EA, c: r.props.c, L0: r.props.L0 },
    });
    Vpieces.push({ part: r.id, latex: `U_{S${kR}}` });
    if (r.props.c)
      Dpieces.push({
        part: r.id,
        latex: `\\frac{1}{2}c_{S${kR}}\\dot{\\ell}_{${kR}}^{2}`,
      });
  }

  const Te = dropConstants(add(...T), coords);
  const Ve = dropConstants(add(...V), coords);
  const De = add(...Dp);
  const Le = add(Te, neg(Ve), ...extra);

  const force = coords.map((c) => forces.get(c.q)?.e ?? num(0));
  const forceLatex = coords.map((c) => forces.get(c.q)?.latex ?? "0");
  const p = coords.map((c) => d(Le, c.w));
  const EL = coords.map((c, i) =>
    add(dt(p[i], coords), neg(d(Le, c.q)), d(De, c.w))
  );
  const opaqueLatex = coords.map((c, i) =>
    opaque
      .filter((o) => o.deps.includes(i))
      .map((o) =>
        o.kind === "rope"
          ? `\\frac{\\partial U_{S${number.get(o.part)}}}{\\partial ${c.q}}`
          : o.kind === "coulomb"
            ? `\\frac{\\partial U_{E}}{\\partial ${c.q}}`
            : `\\frac{\\partial U_{B${number.get(o.part)}}}{\\partial ${c.q}}`
      )
  );
  const zs = new Set(coords.map((c) => c.z));
  const M = EL.map((e) => coords.map((c) => d(e, c.z)));
  const rest = EL.map((e, i) => sub(withoutSymbols(e, zs), force[i]));

  // H = Σ q̇ ∂L/∂q̇ − L; the motor's coupling is linear in q̇, so it drops out
  const H = sub(add(...coords.map((c, i) => mul(sym(c.w), p[i]))), Le);
  const Hmatches = sub(H, add(Te, Ve)).isZero();
  const cyclic = coords
    .map((c, i) =>
      d(Le, c.q).isZero() &&
      d(De, c.w).isZero() &&
      force[i].isZero() &&
      !opaqueLatex[i].length
        ? i
        : -1
    )
    .filter((i) => i >= 0);
  const frameAngle = new Map<string, number[]>();
  for (const [id, f] of frames)
    frameAngle.set(
      id,
      f.angle.map((c) => coords.indexOf(c))
    );

  return {
    coords,
    params,
    number,
    T: Te,
    V: Ve,
    Vgrav: dropConstants(add(...Vg), coords),
    D: De,
    L: Le,
    Vpieces,
    Dpieces,
    Lextra,
    Tnotes,
    force,
    forceLatex,
    p,
    EL,
    opaqueLatex,
    opaque,
    M,
    rest,
    H,
    Hmatches,
    cyclic,
    pos,
    frameAngle,
    drives,
    locked,
    printer,
  };
}

// ---------------------------------------------------------------- numerics

export interface Numeric {
  n: number;
  M: Fn[][];
  rest: Fn[];
  E: Fn;
  D: Fn;
  force: Fn[];
  pos: Map<string, [Fn, Fn]>;
  p: Float64Array;
}

export function numeric(sys: System): Numeric {
  // a big system has hundreds of entries and most are never asked for one by one
  const c = (e: Expr): Fn => {
    let f: Fn | null = null;
    return (q, w, z, pp) => (f ??= compile(e, sys))(q, w, z, pp);
  };
  const pos = new Map<string, [Fn, Fn]>();
  for (const [id, [x, y]] of sys.pos) pos.set(id, [c(x), c(y)]);
  const p = Float64Array.from(sys.params.map((pp) => pp.value));
  const W0 = new Float64Array(sys.coords.length);
  // magnets: U = μ0/(4π d³)[μa·μb − 3(μa·d̂)(μb·d̂)], both moments along the chassis x
  const U = (q: Float64Array) => {
    let total = 0;
    for (const o of sys.opaque) {
      if (o.kind !== "dipole") continue;
      const [ax, ay] = pos.get(o.a)!;
      const [bx, by] = pos.get(o.b)!;
      const dx = bx(q, W0, W0, p) - ax(q, W0, W0, p);
      const dy = by(q, W0, W0, p) - ay(q, W0, W0, p);
      const dd = Math.max(Math.hypot(dx, dy), 0.05);
      const tilt = (list: number[]) => list.reduce((s, i) => s + q[i], 0);
      const ta = tilt(o.angA),
        tb = tilt(o.angB);
      const da = (Math.cos(ta) * dx + Math.sin(ta) * dy) / dd,
        db = (Math.cos(tb) * dx + Math.sin(tb) * dy) / dd;
      total +=
        (1e-7 * o.mu[0] * o.mu[1] * (Math.cos(ta - tb) - 3 * da * db)) /
        (dd * dd * dd);
    }
    return total;
  };
  const gradU = (q: Float64Array, i: number) => {
    const h = 1e-6;
    const a = Float64Array.from(q);
    const b = Float64Array.from(q);
    a[i] += h;
    b[i] -= h;
    return (U(a) - U(b)) / (2 * h);
  };
  const baseRest = sys.rest.map(c);
  const rest: Fn[] = baseRest.map((f, i) =>
    sys.opaque.some((o) => o.deps.includes(i))
      ? (q, w, z, pp) => f(q, w, z, pp) + gradU(q, i)
      : f
  );
  const E0 = c(add(sys.T, sys.V));
  return {
    n: sys.coords.length,
    M: sys.M.map((row) => row.map(c)),
    rest,
    E: sys.opaque.length ? (q, w, z, pp) => E0(q, w, z, pp) + U(q) : E0,
    D: c(sys.D),
    force: sys.force.map(c),
    pos,
    p,
  };
}

/** An internal impulse pair on one coordinate: q̇⁺ = q̇⁻ + M⁻¹ J (Rafael's recoil). */
export function impulse(
  N: Numeric,
  q: Float64Array,
  w: Float64Array,
  i: number,
  size: number
) {
  const A = N.M.map((row) => row.map((f) => f(q, w, Z0, N.p)));
  const J = A.map((_, j) => (j === i ? size : 0));
  const dv = solve(A, J);
  if (dv) for (let j = 0; j < N.n; j++) w[j] += dv[j];
}

const Z0 = new Float64Array(64);

/** Gaussian elimination with partial pivoting; A is n×n row-major, b is length n. */
export function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++)
      if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    if (Math.abs(A[piv][i]) < 1e-12) return null;
    [A[i], A[piv]] = [A[piv], A[i]];
    [b[i], b[piv]] = [b[piv], b[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
    x[i] = s / A[i][i];
  }
  return x;
}

/** q̈ from M(q) q̈ = −rest(q, q̇). */
export function accel(
  N: Numeric,
  q: Float64Array,
  w: Float64Array
): Float64Array {
  const A = N.M.map((row) => row.map((f) => f(q, w, Z0, N.p)));
  const b = N.rest.map((f) => -f(q, w, Z0, N.p));
  const x = solve(A, b);
  return Float64Array.from(x ?? b.map(() => 0));
}

/** One classical RK4 step; returns the work done by sources and lost to D. */
export function rk4(N: Numeric, q: Float64Array, w: Float64Array, h: number) {
  const n = N.n;
  const k = (qq: Float64Array, ww: Float64Array) => ({
    dq: Float64Array.from(ww),
    dw: accel(N, qq, ww),
  });
  const shift = (base: Float64Array, dd: Float64Array, s: number) =>
    base.map((v, i) => v + s * dd[i]);
  const power = (qq: Float64Array, ww: Float64Array) => {
    let pin = 0;
    for (let i = 0; i < n; i++) pin += N.force[i](qq, ww, Z0, N.p) * ww[i];
    return { pin, loss: 2 * N.D(qq, ww, Z0, N.p) };
  };
  const P1 = power(q, w);
  const k1 = k(q, w);
  const k2 = k(shift(q, k1.dq, h / 2), shift(w, k1.dw, h / 2));
  const k3 = k(shift(q, k2.dq, h / 2), shift(w, k2.dw, h / 2));
  const k4 = k(shift(q, k3.dq, h), shift(w, k3.dw, h));
  for (let i = 0; i < n; i++) {
    q[i] += (h / 6) * (k1.dq[i] + 2 * k2.dq[i] + 2 * k3.dq[i] + k4.dq[i]);
    w[i] += (h / 6) * (k1.dw[i] + 2 * k2.dw[i] + 2 * k3.dw[i] + k4.dw[i]);
  }
  const P2 = power(q, w);
  return {
    win: (h / 2) * (P1.pin + P2.pin),
    wloss: (h / 2) * (P1.loss + P2.loss),
  };
}

/**
 * Small oscillations: find a rest state (damped Newton on rest(q, 0) = 0,
 * so free coordinates simply stay put), then the eigenvalues of M⁻¹K
 * through a Cholesky factor and Jacobi rotations.
 */
export function modes(
  N: Numeric,
  q0: Float64Array
): { ok: boolean; q?: Float64Array; omega2?: number[]; why?: string } {
  const n = N.n;
  if (!n) return { ok: false, why: "nothing moves" };
  const q = Float64Array.from(q0);
  const W = new Float64Array(n);
  const r = (qq: Float64Array) => N.rest.map((f) => f(qq, W, Z0, N.p));
  const jac = (qq: Float64Array) => {
    const base = r(qq);
    const J = base.map(() => new Array(n).fill(0));
    for (let j = 0; j < n; j++) {
      const h = 1e-6;
      const qq2 = Float64Array.from(qq);
      qq2[j] += h;
      const b2 = r(qq2);
      for (let i = 0; i < n; i++) J[i][j] = (b2[i] - base[i]) / h;
    }
    return { base, J };
  };
  let res = Infinity;
  for (let it = 0; it < 60; it++) {
    const { base, J } = jac(q);
    res = Math.max(...base.map(Math.abs));
    if (res < 1e-10) break;
    const JtJ = J[0].map((_, a) =>
      J[0].map(
        (_, b) =>
          J.reduce((s, row) => s + row[a] * row[b], 0) + (a === b ? 1e-9 : 0)
      )
    );
    const Jtr = J[0].map(
      (_, a) => -J.reduce((s, row, i) => s + row[a] * base[i], 0)
    );
    const step = solve(JtJ, Jtr);
    if (!step) break;
    for (let i = 0; i < n; i++) q[i] += step[i];
  }
  if (res > 1e-7)
    return { ok: false, why: "no rest state: a source keeps it moving" };
  const { J: K } = jac(q);
  const M = N.M.map((row) => row.map((f) => f(q, W, Z0, N.p)));
  // Cholesky M = LLᵀ, then S = L⁻¹ K L⁻ᵀ (symmetrized)
  const L = M.map(() => new Array(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = M[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 0) return { ok: false, why: "the mass matrix is singular" };
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  const Linv = L.map(() => new Array(n).fill(0));
  for (let c = 0; c < n; c++)
    for (let i = 0; i < n; i++) {
      let s = i === c ? 1 : 0;
      for (let k = 0; k < i; k++) s -= L[i][k] * Linv[k][c];
      Linv[i][c] = s / L[i][i];
    }
  const tmp = Linv.map((row) =>
    K[0].map((_, j) => row.reduce((s, v, k) => s + v * K[k][j], 0))
  );
  const S = tmp.map((row) =>
    Linv.map((lrow) => row.reduce((s, v, k) => s + v * lrow[k], 0))
  );
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++) S[i][j] = S[j][i] = (S[i][j] + S[j][i]) / 2;
  for (let sweep = 0; sweep < 80; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) off += S[i][j] ** 2;
    if (off < 1e-20) break;
    for (let p = 0; p < n; p++)
      for (let qq = p + 1; qq < n; qq++) {
        if (Math.abs(S[p][qq]) < 1e-15) continue;
        const th = (S[qq][qq] - S[p][p]) / (2 * S[p][qq]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const a = S[k][p];
          const b = S[k][qq];
          S[k][p] = c * a - s * b;
          S[k][qq] = s * a + c * b;
        }
        for (let k = 0; k < n; k++) {
          const a = S[p][k];
          const b = S[qq][k];
          S[p][k] = c * a - s * b;
          S[qq][k] = s * a + c * b;
        }
      }
  }
  const omega2 = S.map((row, i) => row[i]).sort((a, b) => a - b);
  return { ok: true, q, omega2 };
}
