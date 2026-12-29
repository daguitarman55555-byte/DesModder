// The equations of a machine are compiled into JavaScript here: the text is our own printer's, never a
// user's, and it runs some hundred times as fast as walking the tree. `||` is meant where it stands:
// a length or a mass of 0 is to give way as well as a missing one.
/* eslint-disable @typescript-eslint/no-implied-eval, no-new-func, @typescript-eslint/no-dynamic-delete, @typescript-eslint/prefer-nullish-coalescing, no-void */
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

import {
  type AirSpec,
  type ContactSpec,
  type DrySpec,
  type Env,
  type WinchSpec,
  STILL,
} from "./contact";
import { curveOf, stretches, type Arc, type Place } from "./curve";
import { gearTrains, trainOf } from "./gears";
import { meeting, moment, mur, need, pull } from "./matter";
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

/** names with their numbers in order: θ₉ before θ₁₀, so that cos(θ₉ − θ₁₀) has no sign in front */
const wide = new Map<string, string>();
const inOrder = (s: string) => {
  let w = wide.get(s);
  if (w === undefined)
    wide.set(s, (w = s.replace(/\d+/g, (d) => d.padStart(6, "0"))));
  return w;
};
const byName = (a: string, b: string) => {
  const x = inOrder(a);
  const y = inOrder(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

/** A harmonic in canonical form: sorted, no zeros, first frequency positive. */
function normTrig(
  k: Kind,
  f: Record<string, number>
): { k: Kind; f: Record<string, number>; sign: number } | null {
  if (k === "1") return { k, f: {}, sign: 1 };
  const keys = Object.keys(f)
    .filter((s) => f[s] !== 0)
    .sort(byName);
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
  /** the angles of the gears that turn with this one */
  geared?: Geared[];
}
/**
 * The angle of a gear that others turn: ψ₂ = −(r₁/r₂) ψ₁ + β₂. It is a letter of its own in every cosine,
 * so that the algebra stays exact whatever the ratio is, and its slope along ψ₁ is that ratio.
 */
export interface Geared extends Coord {
  /** whose coordinate turns it; null: the gears are locked and none turns */
  lead: Coord | null;
  ratio: Expr;
  /** the whole of it, and as numbers: gain · lead + at */
  law: Expr;
  gain: number;
  at: number;
  exact: () => DD;
}

/** the slope along a coordinate, with all that turns with it */
export const dq = (e: Expr, c: Coord): Expr =>
  c.geared?.length
    ? add(d(e, c.q), ...c.geared.map((g) => mul(d(e, g.q), g.ratio)))
    : d(e, c.q);
/** whether any of these letters goes with the coordinate */
const goesWith = (names: ReadonlySet<string>, c: Coord) =>
  names.has(c.q) || (c.geared?.some((g) => names.has(g.q)) ?? false);

/** d/dt along the motion: Σ ∂e/∂q · q̇ + ∂e/∂q̇ · q̈. */
export function dt(e: Expr, coords: readonly Coord[]): Expr {
  const parts: Expr[] = [];
  for (const c of coords) {
    parts.push(mul(dq(e, c), sym(c.w)));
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
  rank: (s: string) => number;
  order: (s: string) => number;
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
    // θ̈ cos θ, as in a book: after it, θ̈ could be read as part of the angle
    const tail =
      sortSyms(Object.keys(g.kin), P)
        .map((s) => powLatex(s, g.kin[s]))
        .join("") + trigLatex(g.k, g.f, P);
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
  sys: {
    coords: readonly Coord[];
    params: readonly Param[];
    geared?: readonly Geared[];
  }
): Fn {
  const where = new Map<string, string>();
  sys.coords.forEach((c, i) => {
    where.set(c.q, `q[${i}]`);
    where.set(c.w, `w[${i}]`);
    where.set(c.z, `z[${i}]`);
  });
  sys.params.forEach((p, i) => where.set(p.key, `p[${i}]`));
  for (const g of sys.geared ?? [])
    where.set(
      g.q,
      `(${g.lead ? `${g.gain}*${where.get(g.lead.q)!}` : 0}+${g.at})`
    );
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
  | "ball"
  | "spring"
  | "magnet"
  | "motor"
  | "pulley"
  | "gears"
  | "gear"
  | "charge"
  | "efield"
  | "bfield"
  | "idler"
  | "rope"
  | "link"
  | "gearbox"
  | "ground";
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
  /**
   * how far round this stop the rope lies at the start, rad; below 0 it has come off. Where it is not
   * given, between −90° and 270°
   */
  wrap?: number;
}
export interface Part {
  id: string;
  type: PartType;
  /** rod, elastic, slider: what it hangs from. motor: its cart. spring, magnet: first end. */
  parent?: string;
  /** spring: second cart, or null for a wall at props.d. magnet: second bob. */
  other?: string | null;
  props: Record<string, number>;
  /** rope: its stops, first to last. A spring with two of them holds any two things */
  path?: RopeStop[];
  /** ground of any shape: the places it goes through; one that is there twice is a corner (curve.ts) */
  line?: Place[];
  /** bob: the tank (a slider holding water) it hangs in, when that is not its cart */
  tank?: string;
  /** what it is made of: a key of MATERIALS; none: ideal, and unbreakable */
  mat?: string;
  /**
   * anchor, gears, gear, pulley: carried by a hand while time runs. Its place is then two coordinates, so that
   * all that hangs on it feels how it is moved; let go, it is a fixed place again
   */
  carried?: boolean;
  /** pulley: its rope went slack or a block touched something: see contact.ts */
  loose?: { L0: number; fa: number; fb: number };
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
/**
 * A charge and the plates or the coil whose even field it is in. Between them the field is the even one
 * of the equations; what is added here is nothing there, and takes the field away outside.
 */
export interface Edge {
  /** the charge's place, and what it depends on */
  r: [Expr, Expr];
  deps: number[];
  q: number;
  /** the even field, and the box that it fills */
  E: [number, number];
  B: number;
  box: [number, number, number, number];
}
/** A potential outside the trig-polynomial normal form, done numerically. */
export interface Opaque {
  part: string;
  /** dipole: two magnets; coulomb: two point charges */
  kind: "dipole" | "coulomb" | "rope";
  /** two magnets of different pairs */
  cross?: boolean;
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
      /** how far round it the rope lies now, whole turns and all, and where it starts */
      turn?: number;
      wrap?: number;
    }[];
    EA: number;
    c: number;
    L0: number;
    /** a spring's own stiffness: it pushes too */
    k?: number;
  };
}

/** the same machine put together anew in the middle of its motion: ropes stay wound as they are */
export function keepWound(from: System, to: System) {
  for (const { part, rope } of to.opaque) {
    const old = from.opaque.find((o) => o.part === part)?.rope;
    if (!rope || old?.nodes.length !== rope.nodes.length) continue;
    rope.nodes.forEach((nd, i) => (nd.turn = old.nodes[i].turn));
  }
}

export interface MagneticSpec {
  id: string;
  /** a permanent magnet's moment, A·m² (0: none), and the angles that turn it */
  mu: number;
  ang: number[];
  /** what a field makes of the rest: m = αB up to `most` */
  alpha: number;
  most: number;
  /** eddy currents: (2π/15)σR⁵, and the field inside for one outside */
  eddy: number;
  inside: number;
  /** its force on others of its kind is already in the magnet pairs */
  paired: boolean;
  deps: number[];
}

/**
 * A motor or generator of a circuit (circuit.ts), geared to something that turns. Its rotor is part of
 * the machine; the current through it comes from the circuit, and stands in the equations as i.
 */
export interface Rotor {
  id: string;
  /** below its letters: M1 gives K_{M1} */
  name: string;
  /** what it turns: a gear, a pulley, the wheels of a cart, or a bar at its pivot */
  on: string;
  /** motor constant, N·m/A; turns for each turn of what it drives */
  K: number;
  ratio: number;
  /** its rotor, a disk: kg, m; the friction in its bearing, N·m·s */
  m: number;
  r: number;
  b: number;
}
/** a rotor in the equations */
export interface Shafted {
  id: string;
  /** the name of the current */
  current: string;
  /** how fast it turns against its housing */
  rate: Expr;
  /** the same as numbers: Σ gain · q̇ₖ */
  gains: [k: number, gain: number][];
}
export interface System {
  /** motors of a circuit that turn something here */
  rotors: Shafted[];
  coords: Coord[];
  params: Param[];
  number: Map<string, number>;
  T: Expr;
  V: Expr;
  /** what each part brought to T and V: they add up to them */
  shares: { part: string; T: Expr; V: Expr }[];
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
  edges: Edge[];
  M: Expr[][];
  rest: Expr[];
  H: Expr;
  Hmatches: boolean;
  cyclic: number[];
  pos: Map<string, [Expr, Expr]>;
  /** the angle coordinates whose sum is the tilt of each cart or slider */
  frameAngle: Map<string, number[]>;
  /** the gears that others turn, and those that are locked */
  geared: Geared[];
  /** supplies that alternate: ε(t) = ε cos(2πft); and circuits whose switch is open */
  drives: { key: string; amp: number; f: number }[];
  contacts: ContactSpec[];
  winches: WinchSpec[];
  dry: DrySpec[];
  air: AirSpec[];
  /** magnets, iron and whatever else feels a field: see magnetism in program.ts */
  magnetic: MagneticSpec[];
  locked: number[];
  printer: Printer;
}

interface Spec {
  label: string;
  unit: string;
  sym: (n: number) => string;
  def: number;
  structural?: boolean;
  min?: number;
  /** without one, its unit has one (range.js) */
  max?: number;
  draw?: boolean;
  hidden?: boolean;
}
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
        label: "rolling friction, viscous",
        unit: "N·s/m",
        min: 0,
        sym: (n) => `b_{${n}}`,
        def: 0,
        structural: true,
      },
      crr: {
        label: "rolling resistance C_rr (steel 0.002, tyre 0.01)",
        unit: "",
        sym: () => "",
        def: 0,
        min: 0,
        draw: true,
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
      // 1: it is on no rail, and goes where its wheels and its weight take it
      free: { ...geo("free", 0), structural: true, hidden: true },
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
      mus: {
        label: "static friction μs on its guide",
        unit: "",
        sym: () => "",
        def: 0,
        min: 0,
        max: 10,
        draw: true,
      },
      muk: {
        label: "sliding friction μk on its guide",
        unit: "",
        sym: () => "",
        def: 0,
        min: 0,
        max: 10,
        draw: true,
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
        min: 0,
        sym: (n) => `b_{${n}}`,
        def: 0,
        structural: true,
      },
      R: {
        label:
          "disk radius (0: a point bob; a disk turns, $I=\\frac{1}{2}mR^{2}$)",
        unit: "m",
        sym: (n) => `R_{${n}}`,
        def: 0,
        min: 0,
        structural: true,
      },
      Tc: {
        label: "dry bearing torque",
        unit: "N·m",
        sym: () => "",
        def: 0,
        min: 0,
        draw: true,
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
        min: 0,
        sym: (n) => `c_{${n}}`,
        def: 0,
        structural: true,
      },
      R: {
        label:
          "disk radius (0: a point bob; a disk turns, $I=\\frac{1}{2}mR^{2}$)",
        unit: "m",
        sym: (n) => `R_{${n}}`,
        def: 0,
        min: 0,
        structural: true,
      },
      Tc: {
        label: "dry bearing torque",
        unit: "N·m",
        sym: () => "",
        def: 0,
        min: 0,
        draw: true,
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
        min: 0,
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
      r1: {
        label: "first magnet turns: its radius (0 = held level)",
        unit: "m",
        sym: () => "",
        def: 0,
        structural: true,
        min: 0,
      },
      r2: {
        label: "second magnet turns: its radius (0 = held level)",
        unit: "m",
        sym: () => "",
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
      mr: {
        label:
          "rotor's mass, part of what carries it (0 = geared straight to the wheels)",
        unit: "kg",
        sym: () => "",
        def: 0,
        structural: true,
        min: 0,
      },
      rr: {
        label: "rotor's radius",
        unit: "m",
        sym: () => "",
        def: 0.28,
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
        label: "pulley mass (a disk: $I=\\frac{1}{2}MR^{2}$)",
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
      Tc: {
        label: "dry bearing torque",
        unit: "N·m",
        sym: () => "",
        def: 0,
        min: 0,
        draw: true,
      },
      mu: {
        label: "grip of rope and blocks on the pulley, μ",
        unit: "",
        sym: () => "",
        def: 0.4,
        min: 0,
        draw: true,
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
  gear: {
    name: "Gear",
    props: {
      r: { ...geo("radius", 0.5, 0.1), sym: (n) => `r_{${n}}` },
      m: {
        label: "mass (a disk: $I=\\frac{1}{2}mr^{2}$)",
        unit: "kg",
        sym: (n) => `m_{${n}}`,
        def: 1,
        min: 0.01,
      },
      k: {
        label: "torsion spring on its axle",
        unit: "N·m/rad",
        sym: (n) => `\\kappa_{${n}}`,
        def: 0,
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
      // how far each gear of a train was turned at one and the same time: how their teeth are engaged
      a: { ...geo("turned", 0), unit: "rad", hidden: true },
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
  ball: {
    name: "Ball",
    props: {
      m: {
        label: "mass",
        unit: "kg",
        sym: (n) => `m_{${n}}`,
        def: 1,
        min: 1e-3,
      },
      R: { ...geo("radius", 0.1, 0.005), sym: (n) => `R_{${n}}` },
    },
  },
  ground: {
    name: "Ground",
    props: {
      y: geo("height", 0),
      // a line of its own: whether it goes on for ever where it begins, and where it ends
      before: { ...geo("goes on where it begins", 0), hidden: true },
      after: { ...geo("goes on where it ends", 0), hidden: true },
      mu: {
        label: "friction μ",
        unit: "",
        sym: () => "",
        def: 0.5,
        min: 0,
        max: 10,
        draw: true,
      },
      e: {
        label: "bounce (0.01 or less = dead, 1 = perfect)",
        unit: "",
        sym: () => "",
        def: 0.2,
        min: 0,
        max: 1,
        draw: true,
      },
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
        label: "rope stiffness $EA$ (a steel cable: about $10^{6}$ N)",
        unit: "N",
        sym: (n) => `EA_{${n}}`,
        def: 2e4,
        min: 1,
      },
      c: {
        label: "rope damping",
        unit: "N·s/m",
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
/** the side of a pulley's block, and a bob's radius, as they are drawn */
export const blockSize = (m: number) => 0.22 + 0.12 * Math.sqrt(m);
export const bobSize = (p: Part) =>
  p.props.R || 0.06 + 0.035 * Math.sqrt(Math.max(p.props.m, 0.05));

/** half the width and height of a sliding mass */
export const halfSize = (p: Part): [number, number] => {
  const s = 0.22 + 0.08 * Math.sqrt(p.props.m);
  return [p.props.bw ?? s, p.props.bh ?? s * 0.75];
};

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
  add(
    ...angles.map((a) => {
      if (!("ratio" in a)) return sym(a.w);
      const { ratio, lead } = a as Geared;
      return lead ? mul(ratio, sym(lead.w)) : num(0);
    })
  );

/** Everything derivable from the parts, in one pass. */
export function derive(
  parts: readonly Part[],
  g: number,
  env: Env = STILL,
  /** numbers they have already: a few parts taken out of a sheet keep their names */
  names?: ReadonlyMap<string, number>
): System {
  return build(parts, g, env, names, null) as System;
}

/**
 * The load on the surface that `lifted` slides or rolls on, N = rest + Σ rowⱼ q̈ⱼ. The part is
 * given one more coordinate, straight off that surface; N is what it takes to hold it at 0,
 * which is Lagrange's equation for it. Everything that rides on the part is in it.
 */
const LIFT = { q: "\\delta", w: "\\dot{\\delta}", z: "\\ddot{\\delta}" };
function build(
  parts: readonly Part[],
  g: number,
  env: Env,
  names: ReadonlyMap<string, number> | undefined,
  lifted: string | null
): System | { row: (cs: readonly Coord[]) => Expr[]; rest: Expr } {
  const coords: Coord[] = [];
  /** how far a part is off its surface: nothing, but for the one whose load is asked */
  const lift = (part: Part) => (part.id === lifted ? sym(LIFT.q) : num(0));
  if (lifted)
    coords.push({ ...LIFT, angle: false, part: "", slot: "lift", label: "" });
  const params: Param[] = [];
  const number = new Map<string, number>();
  const pos = new Map<string, [Expr, Expr]>();
  const frames = new Map<string, Frame>();
  const T: Expr[] = [];
  const V: Expr[] = [];
  const Vg: Expr[] = [];
  const Dp: Expr[] = [];
  const extra: Expr[] = [];
  const shares: System["shares"] = [];
  const Vpieces: Piece[] = [];
  const Dpieces: Piece[] = [];
  const Lextra: Piece[] = [];
  const Tnotes: string[] = [];
  const opaque: Opaque[] = [];
  const drives: System["drives"] = [];
  const locked: number[] = [];
  const geared: Geared[] = [];
  const trains = gearTrains(parts);
  const contacts: ContactSpec[] = [];
  const winches: WinchSpec[] = [];
  const dry: DrySpec[] = [];
  const air: AirSpec[] = [];
  const forces = new Map<string, { e: Expr; latex: string }>();
  const rotors: Shafted[] = [];

  let n = 0;
  // fixed things (pivots, guide channels) get no number: the sheets count bodies
  for (const part of parts)
    if (
      part.type !== "anchor" &&
      part.type !== "ground" &&
      !(part.type === "cart" && part.props.fixed)
    )
      number.set(part.id, names?.get(part.id) ?? ++n);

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
  /** a disk's inertia about its axle, ½mr², from the typed decimals */
  const disk = (part: Part, key: string, m: number, r: number, label: string) =>
    derived(part, key, (m * r * r) / 2, label, "$\\frac{1}{2}mr^{2}$", () => {
      const x = (v: number) => DDm.fromDecimal(v);
      return DDm.mulN(DDm.mul(x(m), DDm.mul(x(r), x(r))), 0.5);
    });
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
  /** where a part stands that is fastened to the page, or is just now carried */
  const placeOf = (part: Part, mass: number): [Expr, Expr] => {
    if (!part.carried) return [num(part.props.x), num(part.props.y)];
    const at: [Expr, Expr] = [
      sym(coord(part, "bx", "X", false, "carried, across").q),
      sym(coord(part, "by", "Y", false, "carried, up").q),
    ];
    T.push(ke(num(mass), at));
    return at;
  };
  const gsym = sym("g");
  const angleOf = new Map<string, Coord>();

  /**
   * What the air (or whatever fills the world) does to a round body at rest and
   * speeding up: it lifts by the weight pushed aside, and half as much goes along.
   */
  const immerse = (part: Part, at: [Expr, Expr]) => {
    if (!(env.air > 0)) return;
    const k = number.get(part.id)!;
    const mf = derived(
      part,
      `m_{f${k}}`,
      env.air * (4 / 3) * Math.PI * bobSize(part) ** 3,
      "mass of air it pushes aside",
      "$\\frac{4}{3}\\pi\\rho_{\\mathrm{air}}R^{3}$"
    );
    V.push(neg(mul(mf, gsym, at[1])));
    Vpieces.push({
      part: part.id,
      latex: `-m_{f${k}}\\,g\\,y_{${k}}`,
    });
    T.push(mul(num(half), ke(mf, at)));
    Tnotes.push(
      `\\frac{1}{4}m_{f${k}}\\left|\\dot{\\vec{r}}_{${k}}\\right|^{2}\\text{: air dragged along by ball ${k}}`
    );
  };

  /** A point fixed in a part's frame: offsets turn with a turning chassis. */
  const attach = (parentId: string, ox: Expr, oy: Expr): [Expr, Expr] => {
    const f = frames.get(parentId);
    const base = f?.r ?? pos.get(parentId)!;
    if (!f) return base;
    if (!f.angle.length) return [add(base[0], ox), add(base[1], oy)];
    const c = trigSum("c", f.angle);
    const s = trigSum("s", f.angle);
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
    return onBody || host?.type === "gears" || host?.type === "gear"
      ? attach(part.parent!, offset(part, "ox"), offset(part, "oy"))
      : attach(part.parent!, num(0), num(0));
  };
  /** the angles that turn what a hinge is fixed to: a bar, a gear, a chassis that tilts */
  const holds = (part: Part): readonly Coord[] => {
    const up = angleOf.get(part.parent!);
    return up ? [up] : (frames.get(part.parent!)?.angle ?? []);
  };
  const carrierOf = (id: string | undefined): string | null => {
    if (!id) return null;
    const f = frames.get(id);
    if (f) return f.carrier;
    const p = parts.find((q) => q.id === id);
    return p ? carrierOf(p.parent) : null;
  };

  /** the axles of free carts, and which coordinate turns each wheel */
  const hubs: { part: string; at: [Expr, Expr]; i: number }[] = [];
  /** a box that is on nothing: it goes anywhere and tilts as it is pushed */
  const loosely = (part: Part, m: Expr, w: number, h: number, name: string) => {
    const k = number.get(part.id)!;
    const at: [Expr, Expr] = [
      sym(coord(part, "x", "x", false, `${name}, across`).q),
      sym(coord(part, "y", "y", false, `${name}, up`).q),
    ];
    const th = coord(part, "th", "\\theta", true, `${name} tilted`);
    pos.set(part.id, at);
    frames.set(part.id, { r: at, angle: [th], carrier: part.id });
    const mass = part.type === "cart" ? part.props.M : part.props.m;
    const I = derived(
      part,
      `I_{${k}}`,
      (mass * (w * w + h * h)) / 12,
      `${name}'s moment of inertia`,
      "$\\frac{1}{12}m\\left(w^{2}+h^{2}\\right)$, from its outline",
      () => {
        const x = (v: number) => DDm.fromDecimal(v);
        const s = DDm.add(DDm.mul(x(w), x(w)), DDm.mul(x(h), x(h)));
        return DDm.div(DDm.mul(x(mass), s), [12, 0]);
      }
    );
    T.push(ke(m, at), mul(num(half), I, sq(sym(th.w))));
    V.push(mul(m, gsym, at[1]));
    Vg.push(mul(m, gsym, at[1]));
    return th;
  };

  for (const part of parts) {
    const k = number.get(part.id);
    const had = [T.length, V.length];
    switch (part.type) {
      case "anchor":
        pos.set(part.id, placeOf(part, 1));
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
          const { wb } = part.props;
          const a = derived(
            part,
            `a_{${k}}`,
            Math.sqrt((Rb - rw) ** 2 - (wb * wb) / 4),
            "bowl centre to axle midpoint",
            "$\\sqrt{\\left(R-r_{w}\\right)^{2}-\\frac{d^{2}}{4}}$",
            () => {
              const x = (v: number) => DDm.fromDecimal(v);
              const r = DDm.sub(x(Rb), x(rw));
              return DDm.sqrt(
                DDm.sub(DDm.mul(r, r), DDm.mulN(DDm.mul(x(wb), x(wb)), 0.25))
              );
            }
          );
          const rim = sub(a, lift(part));
          const reach = sub(rim, sym(hh.q));
          const at: [Expr, Expr] = [
            add(num(part.props.cx), mul(reach, sin(ph.q))),
            sub(num(part.props.cy), mul(reach, cos(ph.q))),
          ];
          pos.set(part.id, at);
          pos.set(`${part.id}:axle`, [
            add(num(part.props.cx), mul(rim, sin(ph.q))),
            sub(num(part.props.cy), mul(rim, cos(ph.q))),
          ]);
          frames.set(part.id, { r: at, angle: [ph, ps], carrier: part.id });
          T.push(ke(M, at));
          const I = derived(
            part,
            `I_{${k}}`,
            (part.props.M * (W * W + Hh * Hh)) / 12,
            "chassis moment of inertia",
            "$\\frac{1}{12}M\\left(w^{2}+h^{2}\\right)$, from its outline",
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
              "$2\\cdot\\frac{3}{2}m_{w}\\left(R-r_{w}\\right)^{2}$",
              () => {
                const x = (v: number) => DDm.fromDecimal(v);
                const r = DDm.sub(x(Rb), x(rw));
                return DDm.mulN(DDm.mul(x(part.props.mw), DDm.mul(r, r)), 3);
              }
            );
            T.push(mul(num(half), Iw, sq(sym(ph.w))));
            const y = sub(num(part.props.cy), mul(rim, cos(ph.q)));
            // what presses the wheels themselves into the bend is theirs alone
            if (part.id === lifted)
              T.push(
                mul(
                  P(part, "mw"),
                  sub(sq(sub(num(Rb - rw), lift(part))), num((Rb - rw) ** 2)),
                  sq(sym(ph.w))
                )
              );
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
          const strut = `h_{${k}}-h_{0${k}}\\pm\\frac{d_{${k}}}{2}\\sin\\psi_{${k}}`;
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}k_{a${k}}\\sum_{\\pm}\\left(${strut}\\right)^{2}`,
          });
          if (part.props.ba)
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{a${k}}\\sum_{\\pm}\\left(\\frac{d}{dt}\\left[${strut}\\right]\\right)^{2}`,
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
            "$R-r_{w}-\\frac{h}{2}-\\left(\\frac{w^{2}}{8R}+0.1\\right)$",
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
          const rim = sub(a, lift(part));
          const at: [Expr, Expr] = [
            add(num(part.props.cx), mul(rim, sin(ph.q))),
            sub(num(part.props.cy), mul(rim, cos(ph.q))),
          ];
          pos.set(part.id, at);
          frames.set(part.id, { r: at, angle: [ph], carrier: part.id });
          T.push(ke(M, at));
          const I = derived(
            part,
            `I_{${k}}`,
            (part.props.M * (W * W + Hh * Hh)) / 12,
            "chassis moment of inertia",
            "$\\frac{1}{12}M\\left(w^{2}+h^{2}\\right)$, from its outline",
            () => {
              const x = (v: number) => DDm.fromDecimal(v);
              const s = DDm.add(DDm.mul(x(W), x(W)), DDm.mul(x(Hh), x(Hh)));
              return DDm.div(DDm.mul(x(part.props.M), s), [12, 0]);
            }
          );
          T.push(mul(num(half), I, sq(sym(ph.w))));
          Tnotes.push(
            `I_{${k}}=\\frac{1}{12}M_{${k}}\\left(w^{2}+h^{2}\\right)\\text{ from the chassis outline}`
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
        } else if (part.props.free) {
          const { mw, b } = part.props;
          const th = loosely(part, M, W, Hh, "cart");
          // two wheels, each a disk that turns by itself
          const wheel = {
            x: derived(
              part,
              `a_{${k}}`,
              0.32 * W,
              "middle to each wheel, along",
              "$0.32w$",
              () => DDm.mul(DDm.fromDecimal(W), DDm.fromDecimal(0.32))
            ),
            y: derived(
              part,
              `e_{${k}}`,
              Hh / 2 + rw,
              "middle down to the axles",
              "$\\frac{h}{2}+r_{w}$",
              () =>
                DDm.add(DDm.mulN(DDm.fromDecimal(Hh), 0.5), DDm.fromDecimal(rw))
            ),
          };
          const J = disk(part, `J_{${k}}`, mw, rw, "each wheel's inertia");
          const c = b
            ? derived(
                part,
                `c_{${k}}`,
                (b * rw * rw) / 2,
                "friction in each wheel's bearing",
                "$\\frac{1}{2}br_{w}^{2}$",
                () => {
                  const r = DDm.fromDecimal(rw);
                  return DDm.mulN(
                    DDm.mul(DDm.fromDecimal(b), DDm.mul(r, r)),
                    0.5
                  );
                }
              )
            : null;
          for (const [slot, side] of [
            ["wa", -1],
            ["wb", 1],
          ] as const) {
            const hub = attach(part.id, mul(num(side), wheel.x), neg(wheel.y));
            const ph = coord(part, slot, "\\varphi", true, "wheel turned");
            for (const key of ["q", "w", "z"] as const)
              ph[key] = ph[key].replace(`{${k}}`, `{${k}${slot[1]}}`);
            const m = P(part, "mw");
            T.push(ke(m, hub), mul(num(half), J, sq(sym(ph.w))));
            V.push(mul(m, gsym, hub[1]));
            Vg.push(mul(m, gsym, hub[1]));
            hubs.push({ part: part.id, at: hub, i: coords.indexOf(ph) });
            if (!c) continue;
            Dp.push(mul(num(half), c, sq(sub(sym(ph.w), sym(th.w)))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}c_{${k}}\\left(${ph.w}-${th.w}\\right)^{2}`,
            });
          }
        } else {
          const x = coord(part, "x", "x", false, "cart position");
          const at: [Expr, Expr] = [
            sym(x.q),
            add(num(part.props.y), lift(part)),
          ];
          pos.set(part.id, at);
          frames.set(part.id, { r: at, angle: [], carrier: part.id });
          T.push(ke(M, at));
          if (part.id === lifted) V.push(mul(M, gsym, at[1]));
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
        if (part.parent === undefined) {
          const [bw, bh] = halfSize(part);
          loosely(part, P(part, "m"), 2 * bw, 2 * bh, "block");
          break;
        }
        const host = frames.get(part.parent);
        if (!host) break;
        const u = coord(part, "u", "u", false, "slide on its mount");
        const along = part.props.dir === 1;
        const both = part.props.dir === 2;
        const v = both
          ? coord(part, "v", "v", false, "bounce on its mount")
          : null;
        const ox = add(offset(part, "ox"), along ? lift(part) : sym(u.q));
        const oy = add(
          offset(part, "oy"),
          along ? sym(u.q) : v ? sym(v.q) : lift(part)
        );
        const at = attach(part.parent, ox, oy);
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
      case "ball": {
        // a free body: only its weight, the air and what it hits
        const at: [Expr, Expr] = [
          sym(coord(part, "x", "x", false, "ball, across").q),
          sym(coord(part, "y", "y", false, "ball, up").q),
        ];
        pos.set(part.id, at);
        const m = P(part, "m");
        T.push(ke(m, at));
        V.push(mul(m, gsym, at[1]));
        Vg.push(mul(m, gsym, at[1]));
        immerse(part, at);
        const magnet = part.mat && need(part.mat).Br;
        const solid = !part.mat || need(part.mat).kind !== "gas";
        if (magnet || (env.collide && solid)) {
          // it rolls where it touches; a round magnet also turns to follow the field
          const ph = coord(
            part,
            "turn",
            "\\varphi",
            true,
            magnet ? "its north turned" : "ball turned"
          );
          T.push(mul(num(fr(1, 5)), m, sq(P(part, "R")), sq(sym(ph.w))));
          if (magnet) angleOf.set(part.id, ph);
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
        if (part.mat && !part.props.beta) immerse(part, bob);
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
              `\\frac{1}{2}m_{A${k}}\\left|\\dot{\\vec{r}}_{${k}}-\\vec{v}_{f}\\right|^{2}\\text{: water dragged along by bob ${k}}`
            );
          }
          if (part.props.bf) {
            Dp.push(mul(num(half), P(part, "bf"), rel2));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{f${k}}\\left|\\dot{\\vec{r}}_{${k}}-\\vec{v}_{f}\\right|^{2}`,
            });
          }
        }
        if (part.props.R) {
          // a disk, not a point: it turns on its own, T gains ½·(½mR²)·φ̇²
          const ph = coord(part, "phi", "\\varphi", true, "disk turned");
          T.push(mul(num(fr(1, 4)), m, sq(P(part, "R")), sq(sym(ph.w))));
          Tnotes.push(
            `\\frac{1}{2}\\cdot\\frac{1}{2}m_{${k}}R_{${k}}^{2}\\dot{\\varphi}_{${k}}^{2}\\text{: disk ${k} turning}`
          );
        }
        if (part.type === "rod" && part.props.mr) {
          const mu = P(part, "mr");
          const centre: [Expr, Expr] = [
            add(base[0], mul(num(half), len, sin(th.q))),
            sub(base[1], mul(num(half), len, cos(th.q))),
          ];
          pos.set(`${part.id}:rod`, centre);
          T.push(ke(mu, centre));
          // a uniform rod spins about its centre too: I = μl²/12
          T.push(mul(num(fr(1, 24)), mu, sq(len), sq(sym(th.w))));
          V.push(mul(mu, gsym, centre[1]));
          Vg.push(mul(mu, gsym, centre[1]));
        }
        if (part.type === "rod" && part.props.b) {
          const own = holds(part);
          Dp.push(
            mul(num(half), P(part, "b"), sq(sub(sym(th.w), rateSum(own))))
          );
          Dpieces.push({
            part: part.id,
            latex: own.length
              ? `\\frac{1}{2}b_{${k}}\\left(${th.w}${own.map((c) => `-${c.w}`).join("")}\\right)^{2}`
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
        if (part.loose) {
          // two free blocks, the disk, and a rope that can go slack
          const { x, y, R, Mp, m1, m2 } = part.props;
          const c5 = [
            coord(part, "xa", "x", false, "left block, across"),
            coord(part, "ya", "y", false, "left block, up"),
            coord(part, "xb", "x", false, "right block, across"),
            coord(part, "yb", "y", false, "right block, up"),
          ];
          c5.forEach((c, i) => {
            for (const key of ["q", "w", "z"] as const)
              c[key] = c[key].replace(`{${k}}`, `{${k}${i < 2 ? "a" : "b"}}`);
          });
          const A: [Expr, Expr] = [sym(c5[0].q), sym(c5[1].q)];
          const B: [Expr, Expr] = [sym(c5[2].q), sym(c5[3].q)];
          pos.set(part.id, [num(x), num(y)]);
          pos.set(`${part.id}:a`, A);
          pos.set(`${part.id}:b`, B);
          const ma = P(part, "m1");
          const mb = P(part, "m2");
          T.push(ke(ma, A), ke(mb, B));
          V.push(mul(ma, gsym, A[1]), mul(mb, gsym, B[1]));
          Vg.push(mul(ma, gsym, A[1]), mul(mb, gsym, B[1]));
          let th = -1;
          if (Mp > 0) {
            const tc = coord(part, "turn", "\\theta", true, "pulley turned");
            th = coords.indexOf(tc);
            T.push(
              mul(num(fr(1, 4)), P(part, "Mp"), sq(P(part, "R")), sq(sym(tc.w)))
            );
            if (part.props.b)
              Dp.push(
                mul(num(half), P(part, "b"), sq(P(part, "R")), sq(sym(tc.w)))
              );
          }
          winches.push({
            part: part.id,
            X: x,
            Y: y,
            R,
            xa: coords.indexOf(c5[0]),
            ya: coords.indexOf(c5[1]),
            xb: coords.indexOf(c5[2]),
            yb: coords.indexOf(c5[3]),
            th,
            ma: m1,
            mb: m2,
            ra: blockSize(m1) / 2,
            rb: blockSize(m2) / 2,
            Mp,
            mu: part.props.mu ?? 0.4,
            e: 0.2,
            loose: part.loose,
            collide: env.collide,
          });
          break;
        }
        const sc = coord(part, "s", "s", false, "rope run (left side down)");
        const { R } = part.props;
        const axle = placeOf(part, 1 + part.props.Mp);
        const left: [Expr, Expr] = [
          sub(axle[0], num(R)),
          sub(sub(axle[1], P(part, "l1")), sym(sc.q)),
        ];
        const right: [Expr, Expr] = [
          add(axle[0], num(R)),
          add(sub(axle[1], P(part, "l2")), sym(sc.q)),
        ];
        pos.set(part.id, axle);
        pos.set(`${part.id}:a`, left);
        pos.set(`${part.id}:b`, right);
        const ma = P(part, "m1");
        const mb = P(part, "m2");
        T.push(ke(ma, left), ke(mb, right));
        if (part.props.Mp) {
          T.push(mul(num(fr(1, 4)), P(part, "Mp"), sq(sym(sc.w))));
          Tnotes.push(
            `\\frac{1}{2}\\left(\\frac{1}{2}M_{${k}}R_{${k}}^{2}\\right)\\left(\\frac{${sc.w}}{R_{${k}}}\\right)^{2}=\\frac{1}{4}M_{${k}}${sc.w}^{2}\\text{: the pulley, a disk}`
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
        const { r1, r2 } = part.props;
        const axle = placeOf(part, 1 + part.props.m1 + part.props.m2);
        const rb = P(part, "r2");
        const ma = P(part, "m1");
        const mb = P(part, "m2");
        T.push(mul(num(fr(1, 4)), add(ma, mb), sq(rb), sq(sym(ps.w))));
        Tnotes.push(
          `\\frac{1}{2}\\left(\\frac{1}{2}m_{${k}a}r_{${k}a}^{2}\\right)\\left(\\frac{r_{${k}b}}{r_{${k}a}}${ps.w}\\right)^{2}+\\frac{1}{2}\\left(\\frac{1}{2}m_{${k}b}r_{${k}b}^{2}\\right)${ps.w}^{2}\\text{: the gears, disks}`
        );
        const centre: [Expr, Expr] = [add(axle[0], num(r1 + r2)), axle[1]];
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
      case "gear": {
        // all that mesh are put together at the first of them, whose angle ψ is the coordinate. The
        // rims go equally fast, r₁ψ̇₁ = −r₂ψ̇₂, so every disk's ½(½mr²)ψ̇² is ¼m(r₁ψ̇₁)²
        const train = trainOf(trains, part.id)!;
        const { gears } = train;
        if (gears[0] !== part) break;
        const held = gears.find((x) => x.carried);
        const hub =
          held && placeOf(held, 1 + gears.reduce((s, x) => s + x.props.m, 0));
        const lead = train.locked
          ? null
          : coord(part, "psi", "\\psi", true, "angle");
        const r1 = P(part, "r");
        if (lead)
          T.push(
            mul(
              num(fr(1, 4)),
              add(...gears.map((x) => P(x, "m"))),
              sq(r1),
              sq(sym(lead.w))
            )
          );
        for (const x of gears) {
          const no = number.get(x.id)!;
          let own: Coord | undefined = x === part && lead ? lead : undefined;
          let turned = sym(`\\psi_{${no}}`);
          if (!own) {
            const way = train.way.get(x.id)!;
            const gain = lead ? (way * part.props.r) / x.props.r : 0;
            const ratio = lead
              ? mul(num(way), r1, sym(`r_{${no}}`, -1))
              : num(0);
            P(x, "r");
            const past = (x.props.a ?? 0) - gain * (part.props.a ?? 0);
            const at = Math.abs(past) < 1e-9 ? 0 : past;
            turned = add(
              lead ? mul(ratio, sym(lead.q)) : num(0),
              at
                ? derived(
                    x,
                    `\\beta_{${no}}`,
                    at,
                    "its angle where the first gear's is 0",
                    "how the teeth are engaged"
                  )
                : num(0)
            );
            const g: Geared = {
              q: `\\psi_{${no}}`,
              w: `\\dot{\\psi}_{${no}}`,
              z: `\\ddot{\\psi}_{${no}}`,
              angle: true,
              part: x.id,
              slot: "psi",
              label: "angle",
              lead,
              ratio,
              law: turned,
              gain,
              at,
              exact: () =>
                lead
                  ? DDm.mulN(
                      DDm.div(
                        DDm.fromDecimal(part.props.r),
                        DDm.fromDecimal(x.props.r)
                      ),
                      way
                    )
                  : [0, 0],
            };
            geared.push(g);
            if (lead) (lead.geared ??= []).push(g);
            own = g;
          }
          const at: [Expr, Expr] = hub
            ? [
                add(hub[0], num(x.props.x - held.props.x)),
                add(hub[1], num(x.props.y - held.props.y)),
              ]
            : [num(x.props.x), num(x.props.y)];
          pos.set(x.id, at);
          frames.set(x.id, { r: at, angle: [own], carrier: null });
          if (!lead) continue;
          if (x.props.k) {
            V.push(mul(num(half), P(x, "k"), sq(turned)));
            Vpieces.push({
              part: x.id,
              latex: `\\frac{1}{2}\\kappa_{${no}}${own.q}^{2}`,
            });
          }
          if (x.props.b) {
            Dp.push(mul(num(half), P(x, "b"), sq(rateSum([own]))));
            Dpieces.push({
              part: x.id,
              latex: `\\frac{1}{2}b_{${no}}{${own.w}}^{2}`,
            });
          }
        }
        break;
      }
      case "link": {
        const at = (id: string | null | undefined) =>
          coords.find((c) => c.part === id && c.slot === "u");
        const a = at(part.parent);
        const b = at(part.other);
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
          "$\\frac{r_{1}}{r_{2}}$",
          () => DDm.div(x(r1), x(r2))
        );
        const Ia = derived(
          part,
          `I_{${k}a}`,
          (m1 * r1 * r1) / 2,
          "input gear inertia",
          "$\\frac{1}{2}m_{1}r_{1}^{2}$",
          () => DDm.mulN(DDm.mul(x(m1), DDm.mul(x(r1), x(r1))), 0.5)
        );
        const Ib = derived(
          part,
          `I_{${k}b}`,
          (m2 * r2 * r2) / 2,
          "output gear inertia",
          "$\\frac{1}{2}m_{2}r_{2}^{2}$",
          () => DDm.mulN(DDm.mul(x(m2), DDm.mul(x(r2), x(r2))), 0.5)
        );
        const cw = derived(
          part,
          `c_{w${k}}`,
          (cart.props.Rb - cart.props.rw) / cart.props.rw,
          "wheel turns per radian of bowl",
          "$\\frac{R-r_{w}}{r_{w}}$",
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
          `\\frac{1}{2}I_{${k}a}\\left(\\dot{\\chi}+${ga.w}\\right)^{2}+\\frac{1}{2}I_{${k}b}\\left(\\dot{\\chi}-n_{${k}}${ga.w}\\right)^{2}\\text{: the gears, disks}`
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
              latex: `\\frac{1}{2}${PARTS.gearbox.props[bb].sym(k!)}\\left(\\frac{d}{dt}\\left[${label}\\right]\\right)^{2}`,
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
        const own = (slot: string, tag: string, r: string, on: string) => {
          // the magnet is the body it stands on: a disk of that mass and its own radius
          const R = part.props[r] ?? 0;
          const m = parts.find((p) => p.id === on)?.props.m ?? 0;
          if (!(R > 0 && m > 0)) return [];
          const I = disk(
            part,
            `I_{${k}${tag}}`,
            m,
            R,
            `magnet ${tag}'s inertia`
          );
          const zc = coord(part, slot, "\\zeta", true, `magnet ${tag} turned`);
          for (const key of ["q", "w", "z"] as const)
            zc[key] = zc[key].replace(`{${k}}`, `{${k}${tag}}`);
          T.push(mul(num(half), I, sq(add(rateSum(ang), sym(zc.w)))));
          if (part.props.bz)
            Dp.push(mul(num(half), P(part, "bz"), sq(sym(zc.w))));
          return [zc];
        };
        const angA = [...ang, ...own("z1", "a", "r1", part.parent!)];
        const angB = [...ang, ...own("z2", "b", "r2", part.other)];
        if (angA.length + angB.length > 2 * ang.length) {
          Tnotes.push(
            `\\frac{1}{2}I_{${k}a}\\left(\\dot{\\chi}+\\dot{\\zeta}_{${k}a}\\right)^{2}+\\frac{1}{2}I_{${k}b}\\left(\\dot{\\chi}+\\dot{\\zeta}_{${k}b}\\right)^{2}\\text{: the magnets turning}`
          );
          if (part.props.bz)
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{\\zeta ${k}}\\left(\\dot{\\zeta}_{${k}a}^{2}+\\dot{\\zeta}_{${k}b}^{2}\\right)`,
            });
        }
        const names = new Set<string>();
        for (const e of [...pos.get(part.parent!)!, ...pos.get(part.other)!])
          for (const t of e.terms)
            for (const s of [...Object.keys(t.m), ...Object.keys(t.f)])
              names.add(s);
        for (const c of [...angA, ...angB]) names.add(c.q);
        const deps = coords
          .map((c, i) => (goesWith(names, c) ? i : -1))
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
          latex: `U_{B${k}}=\\frac{\\mu_{0}}{4\\pi d^{3}}\\left[\\vec{\\mu}_{${na}}\\cdot\\vec{\\mu}_{${nb}}-3\\left(\\vec{\\mu}_{${na}}\\cdot\\hat{d}\\right)\\left(\\vec{\\mu}_{${nb}}\\cdot\\hat{d}\\right)\\right],\\quad \\vec{d}=\\vec{r}_{${nb}}-\\vec{r}_{${na}}`,
        });
        Vpieces.push({ part: part.id, latex: `U_{B${k}}` });
        break;
      }
      case "motor": {
        const host = parts.find((p) => p.id === part.parent);
        // the rotor is some of the mass of what carries it, so it cannot be more than all of it
        const mr = Math.min(part.props.mr ?? 0, host?.props.m ?? Infinity);
        const rotor = mr > 0 && part.props.rr > 0 && frames.has(part.parent!);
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
              disk(part, `I_{${k}}`, mr, part.props.rr, "rotor's inertia"),
              sq(add(rateSum(frames.get(part.parent!)!.angle), sym(al.w)))
            )
          );
          Tnotes.push(
            `\\frac{1}{2}I_{${k}}\\left(\\dot{\\chi}+${al.w}\\right)^{2}\\text{: the rotor}`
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
    if (T.length > had[0] || V.length > had[1])
      shares.push({
        part: part.id,
        T: add(...T.slice(had[0])),
        V: add(...V.slice(had[1])),
      });
  }

  // ---- motors of a circuit: each rotor turns with what it is geared to
  /** how fast it turns against what holds it, that holder's own turning, and the gearing to it */
  const turning = (part: Part) => {
    const at = (slot: string) =>
      coords.find((c) => c.part === part.id && c.slot === slot);
    const none = num(0);
    switch (part.type) {
      case "gear": {
        const f = frames.get(part.id);
        return f && { rate: rateSum(f.angle), holder: none, per: 1, back: 1 };
      }
      case "pulley": {
        const free = at("turn");
        const run = free ?? at("s");
        return (
          run && {
            rate: sym(run.w),
            holder: none,
            per: free ? 1 : 1 / part.props.R,
            back: 1,
          }
        );
      }
      // forwards is to the right, and there a wheel turns clockwise
      case "cart": {
        const [a, b, th] = [at("wa"), at("wb"), at("th")];
        if (a && b && th)
          // both wheels, through a differential: equal torques, and the mean of their speeds
          return {
            rate: sub(sym(th.w), mul(num(half), add(sym(a.w), sym(b.w)))),
            holder: sym(th.w),
            per: 1,
            back: -1,
          };
        const x = at("x");
        return (
          x && {
            rate: sym(x.w),
            holder: none,
            per: 1 / part.props.rw,
            back: -1,
          }
        );
      }
      case "rod":
      case "elastic": {
        const th = at("th");
        const holder = rateSum(holds(part));
        return th && { rate: sub(sym(th.w), holder), holder, per: 1, back: 1 };
      }
      default:
        return undefined;
    }
  };
  for (const m of env.rotors ?? []) {
    const part = parts.find((p) => p.id === m.on);
    const t = part && turning(part);
    if (!part || !t || t.rate.isZero()) continue;
    const own: Part = { ...part, id: m.id };
    const gear = m.ratio * t.per;
    const rate =
      gear === 1
        ? t.rate
        : mul(
            derived(
              own,
              `n_{${m.name}}`,
              gear,
              "how much faster the motor turns than what it drives",
              t.per === 1 ? "as chosen" : "turns for each metre"
            ),
            t.rate
          );
    const J = disk(own, `J_{${m.name}}`, m.m, m.r, "the motor's inertia");
    const spin = add(t.holder, t.back < 0 ? neg(rate) : rate);
    const energy = mul(num(half), J, sq(spin));
    T.push(energy);
    shares.push({ part: m.id, T: energy, V: num(0) });
    const value = (key: string, v: number, label: string) =>
      derived(own, `${key}_{${m.name}}`, v, label, "as chosen");
    if (m.b) {
      const b = value("b", m.b, "friction in the motor's bearing");
      Dp.push(mul(num(half), b, sq(rate)));
      Dpieces.push({ part: m.id, latex: `\\frac{1}{2}b_{${m.name}}\\omega_{${m.name}}^{2}` }); // prettier-ignore
    }
    const push = mul(
      value("K", m.K, "motor constant"),
      value("i", 0, "current through the motor")
    );
    const values = new Map(params.map((p) => [p.key, p.value]));
    rotors.push({
      id: m.id,
      current: `i_{${m.name}}`,
      rate,
      gains: coords.flatMap((c, k): [number, number][] => {
        const by = d(rate, c.w);
        if (by.isZero()) return [];
        const was = forces.get(c.q);
        const e = mul(push, by);
        forces.set(c.q, { e: was ? add(was.e, e) : e, latex: "" });
        const gain = by.terms.reduce(
          (sum, term) =>
            sum +
            Object.entries(term.m).reduce(
              (x, [key, power]) => x * values.get(key)! ** power,
              term.c[0] / term.c[1]
            ),
          0
        );
        return [[k, gain]];
      }),
    });
  }

  if (lifted) {
    // d/dt ∂𝓛/∂δ̇ − ∂𝓛/∂δ + ∂D/∂δ̇, with δ held at 0
    const Lg = add(...T, neg(add(...V)), ...extra);
    const row = add(
      dt(d(Lg, LIFT.w), coords),
      neg(d(Lg, LIFT.q)),
      d(add(...Dp), LIFT.w)
    );
    const flat = withoutSymbols(row, new Set([LIFT.q, LIFT.w, LIFT.z]));
    return {
      row: (cs) => cs.map((c) => d(flat, c.z)),
      rest: withoutSymbols(flat, new Set(coords.map((c) => c.z))),
    };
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
  geared.forEach((g, i) => {
    rank.set(g.q, 1);
    order.set(g.q, coords.length + i);
  });
  const printer: Printer = {
    rank: (s) => rank.get(s) ?? 0,
    order: (s) => order.get(s) ?? 99,
  };

  // ---- magnets of different pairs act on each other too. A body is one
  // magnet however many pairs name it, so only bodies not yet paired are added
  {
    const mags = new Map<string, { ang: number[]; mu: number }>();
    const met = new Set<string>();
    for (const o of opaque) {
      if (o.kind !== "dipole") continue;
      if (!mags.has(o.a)) mags.set(o.a, { ang: o.angA, mu: o.mu[0] });
      if (!mags.has(o.b)) mags.set(o.b, { ang: o.angB, mu: o.mu[1] });
      met.add([o.a, o.b].sort().join("|"));
    }
    const ids = [...mags.keys()];
    const first = opaque.find((o) => o.kind === "dipole");
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]];
        if (met.has([a, b].sort().join("|"))) continue;
        const A = mags.get(a)!;
        const B = mags.get(b)!;
        const names = new Set<string>();
        for (const e of [...pos.get(a)!, ...pos.get(b)!])
          for (const t of e.terms)
            for (const s of [...Object.keys(t.m), ...Object.keys(t.f)])
              names.add(s);
        for (const k of [...A.ang, ...B.ang]) names.add(coords[k].q);
        const deps = coords
          .map((c, k) => (goesWith(names, c) ? k : -1))
          .filter((k) => k >= 0);
        if (!deps.length) continue;
        const na = number.get(a) ?? 0;
        const nb = number.get(b) ?? 0;
        opaque.push({
          part: first!.part,
          kind: "dipole",
          cross: true,
          a,
          b,
          angA: A.ang,
          angB: B.ang,
          mu: [A.mu, B.mu],
          deps,
          latex: `U_{B${na},${nb}}=\\frac{\\mu_{0}}{4\\pi d^{3}}\\left[\\vec{\\mu}_{${na}}\\cdot\\vec{\\mu}_{${nb}}-3\\left(\\vec{\\mu}_{${na}}\\cdot\\hat{d}\\right)\\left(\\vec{\\mu}_{${nb}}\\cdot\\hat{d}\\right)\\right]`,
        });
        Vpieces.push({ part: first!.part, latex: `U_{B${na},${nb}}` });
      }
  }

  // ---- magnets and iron as bodies: every one of them feels the field of every
  // magnet; without a magnet there is nothing to feel
  const magnetic: MagneticSpec[] = [];
  {
    for (const o of opaque)
      if (o.kind === "dipole")
        for (const [id, mu, ang] of [
          [o.a, o.mu[0], o.angA],
          [o.b, o.mu[1], o.angB],
        ] as [string, number, number[]][])
          if (!magnetic.some((b) => b.id === id))
            magnetic.push({
              id,
              mu,
              ang,
              alpha: 0,
              most: 0,
              eddy: 0,
              inside: 1,
              paired: true,
              deps: [],
            });
    let made = 0;
    for (const p of parts) {
      if (!p.mat || !(p.props.m > 0) || !pos.has(p.id)) continue;
      if (p.type !== "ball" && p.type !== "rod" && p.type !== "elastic")
        continue;
      const a = need(p.mat);
      const R = bobSize(p);
      const mu = moment(a, R);
      const { alpha, most, inside } = pull(a, R);
      if (!mu && Math.abs(mur(a) - 1) < 1e-7 && a.re > 1) continue;
      magnetic.push({
        id: p.id,
        mu,
        ang: mu ? [coords.indexOf(angleOf.get(p.id)!)] : [],
        alpha: mu ? 0 : alpha,
        most,
        eddy: (((2 * Math.PI) / 15) * R ** 5) / a.re,
        inside,
        paired: false,
        deps: [],
      });
      made++;
    }
    if (!made || !magnetic.some((b) => b.mu)) magnetic.length = 0;
    for (const b of magnetic) {
      const names = new Set<string>();
      for (const e of pos.get(b.id)!)
        for (const t of e.terms)
          for (const s of [...Object.keys(t.m), ...Object.keys(t.f)])
            names.add(s);
      b.deps = coords
        .map((c, k) => (goesWith(names, c) ? k : -1))
        .filter((k) => k >= 0);
    }
    if (magnetic.length)
      Vpieces.push({
        part: magnetic.find((b) => !b.paired)!.id,
        latex: "U_{B}",
      });
  }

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
      .map((c, i) => (goesWith(names, c) ? i : -1))
      .filter((i) => i >= 0);
  };
  for (const c of charges) P(c, "q");
  for (let i = 0; i < charges.length; i++)
    for (let j = i + 1; j < charges.length; j++) {
      const a = charges[i];
      const b = charges[j];
      const deps = depsOf([...pos.get(a.parent!)!, ...pos.get(b.parent!)!]);
      if (!deps.length) continue;
      const na = number.get(a.id);
      const nb = number.get(b.id);
      opaque.push({
        part: a.id,
        kind: "coulomb",
        a: a.parent!,
        b: b.parent!,
        angA: [],
        angB: [],
        mu: [a.props.q, b.props.q],
        deps,
        latex: `U_{E${na}${nb}}=\\frac{1}{4\\pi\\varepsilon_{0}}\\frac{q_{${na}}q_{${nb}}}{\\left|\\vec{r}_{${nb}}-\\vec{r}_{${na}}\\right|}`,
      });
      Vpieces.push({ part: a.id, latex: `U_{E${na}${nb}}` });
    }
  const edges: Edge[] = [];
  for (const f of parts)
    if (f.type === "efield" || f.type === "bfield")
      for (const c of charges) {
        const r = pos.get(c.parent!)!;
        const deps = depsOf([...r]);
        const { x0, x1, y0, y1, Ex = 0, Ey = 0, Bz = 0 } = f.props;
        if (deps.length && (Ex || Ey || Bz))
          edges.push({
            r: [r[0], r[1]],
            deps,
            q: c.props.q,
            E: f.type === "efield" ? [Ex, Ey] : [0, 0],
            B: f.type === "bfield" ? Bz : 0,
            box: [x0, x1, y0, y1],
          });
      }
  for (const f of parts.filter((p) => p.type === "efield"))
    for (const c of charges) {
      const r = pos.get(c.parent!)!;
      const nc = number.get(c.id);
      const nf = number.get(f.id);
      const terms: Expr[] = [];
      if (f.props.Ex) terms.push(mul(P(f, "Ex"), r[0]));
      if (f.props.Ey) terms.push(mul(P(f, "Ey"), r[1]));
      if (!terms.length) continue;
      V.push(neg(mul(sym(`q_{${nc}}`), add(...terms))));
      Vpieces.push({
        part: f.id,
        latex: `-q_{${nc}}\\,\\vec{E}_{${nf}}\\cdot\\vec{r}_{${nc}}`,
      });
    }
  for (const f of parts.filter((p) => p.type === "bfield"))
    for (const c of charges) {
      if (!f.props.Bz) continue;
      const r = pos.get(c.parent!)!;
      const nc = number.get(c.id);
      const nf = number.get(f.id);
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
        latex: `\\frac{1}{2}q_{${nc}}B_{${nf}}\\left(x_{${nc}}\\dot{y}_{${nc}}-y_{${nc}}\\dot{x}_{${nc}}\\right)`,
      });
    }

  // ---- ropes: an elastic cable (EA) through guide pulleys and onto disks.
  // Its length is the true belt length (tangents + wrapped arcs), outside the
  // normal form, so it is kept as U_S = ½(EA/L₀)(L − L₀)² while taut.
  // A spring that holds any two things is the same with no wheels and no slack.
  for (const r of parts.filter(
    (p) => (p.type === "rope" || p.type === "spring") && p.path?.length
  )) {
    const spring = r.type === "spring";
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
        const cg = Math.cos(st.rim);
        const sg = Math.sin(st.rim);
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
        ...(st.wrap !== undefined && { turn: st.wrap, wrap: st.wrap }),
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
      latex: spring
        ? `U_{S${kR}}=\\frac{1}{2}k_{${kR}}\\left(\\ell_{${kR}}\\left(\\vec{q}\\right)-s_{${kR}}\\right)^{2}`
        : `U_{S${kR}}=\\frac{1}{2}\\frac{EA_{${kR}}}{L_{${kR}}}\\left\\langle \\ell_{${kR}}\\left(\\vec{q}\\right)-L_{${kR}}\\right\\rangle_{+}^{2}`,
      rope: spring
        ? { nodes, EA: 0, c: r.props.c, L0: r.props.s, k: r.props.k }
        : { nodes, EA: r.props.EA, c: r.props.c, L0: r.props.L0 },
    });
    Vpieces.push({ part: r.id, latex: `U_{S${kR}}` });
    if (r.props.c)
      Dpieces.push({
        part: r.id,
        latex: `\\frac{1}{2}c_{S${kR}}\\dot{\\ell}_{${kR}}^{2}`,
      });
  }

  // ---- contacts: what a body can run into (contact.ts does the forces)
  {
    const touch = (
      part: string,
      d: [Expr, Expr],
      R: number,
      n: [number, number] | null,
      m: number,
      mu: number,
      e: number,
      {
        spin = [],
        light = 0,
        ...more
      }: Partial<ContactSpec> & {
        /** what turns its surface, as `rolls`, and what that adds to 1/m along it */
        spin?: [number, number][];
        light?: number;
      } = {}
    ) => {
      const deps = depsOf(more.long ? [...d, more.long] : d);
      if (!env.collide || !deps.length || !(m > 0)) return;
      const spec: ContactSpec = {
        part,
        dx: d[0],
        dy: d[1],
        R,
        n,
        m,
        mu,
        e,
        deps,
        ...more,
      };
      // its far end goes along as it stretches, and is pushed back by what lands there
      if (spec.long)
        spec.ends = deps.flatMap((j, i): [number, number][] => {
          const c = dq(spec.long!, coords[j]).terms[0]?.c;
          return c ? [[i, c[0] / c[1]]] : [];
        });
      // known materials set the bounce, at the speed of each hit, and the grip
      const one = parts.find((p) => p.id === part)?.mat;
      const two = parts.find((p) => p.id === spec.other)?.mat;
      if (one && two && !spec.long) {
        const r = size.get(part) ?? 0;
        const r2 = size.get(spec.other!) ?? 0;
        const law = meeting(
          one,
          two,
          m,
          r && r2 ? (r * r2) / (r + r2) : r || r2
        );
        spec.mu = law.mu;
        spec.law = law.e;
        // two of them drawn together sink in by less than 1/250 of the way
        const A = need(one);
        const B = need(two);
        const pullOn = (a: typeof A, b: typeof A, ra: number, rb: number) => {
          const mu = moment(a, ra);
          const F = (2e-7 * mu) / R ** 3;
          const { alpha, most } = pull(b, rb);
          return (
            ((3 * F) / R) *
            (moment(b, rb) || Math.min(most, Math.abs(alpha) * F))
          );
        };
        const F = Math.max(pullOn(A, B, r, r2), pullOn(B, A, r2, r));
        const hard = Math.sqrt((250 * F) / (R * m));
        if (r && r2 && hard > 600) spec.hard = Math.min(4000, hard);
      }
      // a ball rolls: ½ · ⅖mR² φ̇² is its energy of turning
      const rolls = [...spin];
      let give = 1 / m + light;
      for (const id of [part, spec.other]) {
        const b = parts.find((p) => p.id === id);
        const j = coords.findIndex((c) => c.part === id && c.slot === "turn");
        if (j < 0 || (b?.type !== "ball" && b?.type !== "pulley")) continue;
        rolls.push([j, b.props.R]);
        give +=
          (b.type === "ball" ? 5 / 2 : 2) /
          (b.type === "ball" ? b.props.m : b.props.Mp);
      }
      // a gear's rim goes along, and with it all that it is in mesh with: I/r² is ½Σm of the train
      const train = trainOf(trains, spec.other ?? "");
      if (train && !train.locked) {
        const [lead] = train.gears;
        rolls.push([
          coords.findIndex((c) => c.part === lead.id && c.slot === "psi"),
          train.way.get(spec.other!)! * lead.props.r,
        ]);
        give += 2 / train.gears.reduce((s, x) => s + x.props.m, 0);
      }
      // against a box the speeds are those seen from it, and it turns too: what stands still goes
      // round there. For the ground, an arc of many metres, that is most of what there is
      if (spec.box || spec.long)
        for (const j of spec.way?.turn ?? []) rolls.push([j, -R]);
      if (rolls.length) {
        spec.rolls = rolls;
        spec.along = 1 / give;
      }
      contacts.push(spec);
    };
    const size = new Map<string, number>(); // how round each body is
    const less = (a: [Expr, Expr], b: [Expr, Expr]): [Expr, Expr] => [
      sub(a[0], b[0]),
      sub(a[1], b[1]),
    ];
    const at = (x: number, y: number): [Expr, Expr] => [num(x), num(y)];
    /** the balls and blocks that move freely: where, how big, how heavy */
    const loose: { id: string; r: number; m: number }[] = [];
    for (const b of parts) {
      if (
        (b.type === "rod" || b.type === "elastic" || b.type === "ball") &&
        b.props.m > 0
      ) {
        loose.push({ id: b.id, r: bobSize(b), m: b.props.m });
        size.set(b.id, bobSize(b));
      }
      if (b.type === "pulley")
        for (const [s, m] of [
          ["a", b.props.m1],
          ["b", b.props.m2],
        ] as const)
          loose.push({ id: `${b.id}:${s}`, r: blockSize(m) / 2, m });
    }
    const grounds = parts.filter((p) => p.type === "ground");
    const curves = new Map(
      grounds.flatMap((f) =>
        f.line
          ? [[f.id, curveOf(f.line, !!f.props.before, !!f.props.after)]]
          : []
      )
    );
    /** the ground against something round about `r`, wherever it is touched */
    const onGround = (
      f: Part,
      id: string,
      r: [Expr, Expr],
      R: number,
      m: number,
      more: Parameters<typeof touch>[7] = {}
    ) => {
      const { mu = 0.5, e = 0.2 } = f.props;
      const curve = curves.get(f.id);
      const all = { ...more, other: f.id };
      if (!curve)
        touch(id, less(r, at(0, f.props.y)), R, [0, 1], m, mu, e, all); // prettier-ignore
      else
        stretches(curve, R).forEach((run, i) =>
          touch(id, r, R, null, m, mu, e, {
            ...all,
            run,
            tag: `${more.tag ?? ""}/${i}`,
          })
        );
    };
    for (const f of grounds)
      for (const b of loose) {
        const r = pos.get(b.id);
        // on an ideal pulley the builder frees the blocks before they land
        const ideal = parts.some(
          (p) => p.type === "pulley" && !p.loose && b.id.startsWith(`${p.id}:`)
        );
        if (r && !ideal) onGround(f, b.id, r, b.r, b.m);
      }
    // what hangs from a pulley's block can swing into the disk
    for (const pu of parts.filter((p) => p.type === "pulley"))
      for (const b of loose) {
        let up = parts.find((p) => p.id === b.id);
        while (up && (up.type === "rod" || up.type === "elastic")) {
          if (up.parent?.startsWith(`${pu.id}:`)) {
            touch(
              b.id,
              less(pos.get(b.id)!, pos.get(pu.id)!),
              pu.props.R + b.r,
              null,
              b.m,
              0.3,
              0.3
            );
            break;
          }
          const next: string | undefined = up.parent;
          up = parts.find((p) => p.id === next);
        }
      }
    // bobs strike each other, unless one hangs from the other
    const under = (id: string, top: string) => {
      let p = parts.find((x) => x.id === id);
      while (p) {
        const up: string | undefined = p.parent;
        if (up === top) return true;
        p = parts.find((x) => x.id === up);
      }
      return false;
    };
    const bobs = loose.filter((b) => pos.has(b.id) && !b.id.includes(":"));
    bobs.forEach((a, i) => {
      for (const b of bobs.slice(i + 1))
        if (!under(a.id, b.id) && !under(b.id, a.id))
          touch(
            a.id,
            less(pos.get(b.id)!, pos.get(a.id)!),
            a.r + b.r,
            null,
            (a.m * b.m) / (a.m + b.m),
            0.1,
            0.95, // steel on steel
            { other: b.id, way: { sign: -1, on: b.id } }
          );
    });
    // and the bars and coils that are between two others, from one end to the other
    for (const o of parts) {
      let from: [Expr, Expr] | undefined, long: Expr | undefined;
      let turn: number[] = [];
      let quarter = 0;
      let c: Expr;
      let s: Expr;
      // half as wide as it is drawn
      const wide = o.type === "rod" ? 0.02 : o.props.c ? 0.19 : 0.1;
      if (o.type === "rod" || o.type === "elastic") {
        const th = angleOf.get(o.id)!;
        const stretch = coords.find((x) => x.part === o.id && x.slot === "r");
        from = mountOf(o);
        long = stretch ? sym(stretch.q) : P(o, "l");
        turn = [coords.indexOf(th)];
        [c, s] = [cos(th.q), sin(th.q)];
      } else if (o.type === "spring") {
        const A = parts.find((p) => p.id === o.parent);
        const B = parts.find((p) => p.id === o.other);
        const a = A && pos.get(A.id);
        if (!a || A.type !== "cart" || (o.other && !B)) continue;
        // between two edges, level
        const half = (p: Part) => num(p.props.w / 2);
        const right = B || o.props.side === 1;
        const x0 = right ? add(a[0], half(A)) : num(o.props.d);
        const x1 = B
          ? sub(pos.get(B.id)![0], half(B))
          : right
            ? num(o.props.d)
            : sub(a[0], half(A));
        from = [x0, a[1]];
        long = sub(x1, x0);
        quarter = 1;
        [c, s] = [num(0), num(1)];
      } else continue;
      for (const b of bobs) {
        if (b.id === o.id || under(b.id, o.id) || under(o.id, b.id)) continue;
        const [dx, dy] = less(pos.get(b.id)!, from);
        const mo = o.props.m || o.props.mr;
        const m = mo > 0 ? (b.m * mo) / (b.m + mo) : b.m;
        const grip = o.type === "rod" ? 0.3 : 0; // a ball slides along the wire of a coil
        const more = { other: o.id };
        touch(
          b.id,
          [add(mul(dx, c), mul(dy, s)), sub(mul(dy, c), mul(dx, s))],
          b.r + wide,
          null,
          m,
          grip,
          0.5,
          {
            ...more,
            long,
            open: o.type === "spring",
            way: { turn, quarter, ...(o.type !== "spring" && { on: o.id }) },
          }
        );
        // where it hangs; a bob there is round already
        if (o.type !== "spring" && !bobs.some((x) => x.id === o.parent))
          touch(b.id, [dx, dy], b.r + wide, null, b.m, grip, 0.5, more);
      }
    }
    // a free ball meets everything solid: carts, what rides on them, pulleys
    for (const b of bobs) {
      if (parts.find((p) => p.id === b.id)?.type !== "ball") continue;
      const here = pos.get(b.id)!;
      for (const o of parts) {
        const f = frames.get(o.id);
        if ((o.type === "idler" || o.type === "gear") && pos.has(o.id))
          touch(
            b.id,
            less(here, pos.get(o.id)!),
            o.props.r + b.r,
            null,
            b.m,
            0.3,
            0.3,
            { other: o.id, way: { on: o.id } }
          );
        if (o.type === "pulley") {
          touch(
            b.id,
            less(here, pos.get(o.id)!),
            o.props.R + b.r,
            null,
            b.m,
            0.3,
            0.3,
            { other: o.id }
          );
          for (const [s, m] of [
            ["a", o.props.m1],
            ["b", o.props.m2],
          ] as const) {
            const h = blockSize(m) / 2;
            touch(
              b.id,
              less(here, pos.get(`${o.id}:${s}`)!),
              b.r,
              null,
              (b.m * m) / (b.m + m),
              0.3,
              0.4,
              {
                other: `${o.id}:${s}`,
                box: [h, h],
                way: { on: `${o.id}:${s}` },
              }
            );
          }
        }
        if (!f || (o.type !== "cart" && o.type !== "slider")) continue;
        const M = o.type === "cart" ? o.props.M : o.props.m;
        const m = o.props.fixed ? b.m : (b.m * M) / (b.m + M);
        const [dx, dy] = less(here, f.r);
        const c = f.angle.length ? trigSum("c", f.angle) : num(1);
        const s = f.angle.length ? trigSum("s", f.angle) : num(0);
        const own: [Expr, Expr] = [
          add(mul(dx, c), mul(dy, s)),
          sub(mul(dy, c), mul(dx, s)),
        ];
        let hw: number, hh: number;
        if (o.type === "cart") {
          hw = o.props.w / 2;
          // down to the axles, so nothing slips in under the floor
          hh = o.props.h / 2 + o.props.rw / 2;
          own[1] = add(own[1], num(o.props.rw / 2));
        } else {
          hw = o.props.bw ?? 0.22 + 0.08 * Math.sqrt(o.props.m);
          hh = o.props.bh ?? hw * 0.75;
        }
        touch(b.id, own, b.r, null, m, 0.4, 0.4, {
          other: o.id,
          box: [hw, hh],
          way: { turn: f.angle.map((x) => coords.indexOf(x)), on: o.id },
        });
        // the bowl it runs in, from the inside
        if (o.type === "cart" && o.props.Rb > 0)
          touch(
            b.id,
            less(here, at(o.props.cx, o.props.cy)),
            o.props.Rb - b.r,
            null,
            b.m,
            0.3,
            0.4,
            { inside: true }
          );
      }
    }
    // ---- what is free and not round: blocks, and carts that are on no rail
    const boxes = parts.flatMap((p) => {
      const f = frames.get(p.id);
      if (!f || p.props.fixed || (p.type !== "cart" && p.type !== "slider"))
        return [];
      const cart = p.type === "cart";
      const [hw, hh] = cart ? [p.props.w / 2, p.props.h / 2] : halfSize(p);
      const free = cart ? !!p.props.free : p.parent === undefined;
      const mw = cart && free ? p.props.mw : 0;
      const m = cart ? p.props.M : p.props.m;
      return [{ p, f, hw, hh, free, m: m + 2 * mw, mw }];
    });
    type Boxy = (typeof boxes)[number];
    const indexed = (f: Frame) => f.angle.map((x) => coords.indexOf(x));
    /** a place as the box has it that this frame turns with */
    const seen = (f: Frame, r: [Expr, Expr]): [Expr, Expr] => {
      const [dx, dy] = less(r, f.r);
      if (!f.angle.length) return [dx, dy];
      const [c, s] = [trigSum("c", f.angle), trigSum("s", f.angle)];
      return [add(mul(dx, c), mul(dy, s)), sub(mul(dy, c), mul(dx, s))];
    };
    /** its corners, a little round, and its wheels; m: what a push there has to move */
    const probes = (o: Boxy) => {
      const e = Math.min(0.02, 0.2 * o.hh);
      const spin = indexed(o.f).map((j): [number, number] => [j, e]);
      const corner = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, y], i) => ({
        r: attach(o.p.id, num(x * (o.hw - e)), num(y * (o.hh - e))),
        R: e,
        // ¼ of a box of m(w² + h²)/12
        m: o.free ? o.m / 4 : o.m,
        more: { spin, tag: `c${i}`, flat: !o.mw },
      }));
      const { rw } = o.p.props;
      const I = (o.m * (4 * o.hw ** 2 + 4 * o.hh ** 2)) / 12;
      const arm = (0.64 * o.hw) ** 2 + (o.hh + rw) ** 2;
      const wheels = hubs
        .filter((h) => h.part === o.p.id)
        .map((h, i) => ({
          r: h.at,
          R: rw,
          m: 1 / (1 / o.m + arm / I),
          more: {
            spin: [[h.i, rw]] as [number, number][],
            light: 2 / o.mw,
            tag: `w${i}`,
            flat: false,
          },
        }));
      return [...corner, ...wheels];
    };
    const both = (a: number, b: number) => (a * b) / (a + b);
    /** something round, in the way of a box */
    const meets = (
      o: Boxy,
      id: string,
      r: [Expr, Expr],
      R: number,
      m: number,
      more: Parameters<typeof touch>[7] = {},
      [mu, e] = [0.4, 0.3]
    ) =>
      touch(id, seen(o.f, r), R, null, m, mu, e, {
        ...more,
        other: o.p.id,
        box: [o.hw, o.hh],
        solid: true,
        way: { turn: indexed(o.f), on: o.p.id },
      });
    for (const o of boxes.filter((b) => b.free)) {
      const { id } = o.p;
      const mine = probes(o);
      for (const f of grounds) {
        for (const x of mine) onGround(f, id, x.r, x.R, x.m, x.more);
        // and where the ground stands out it meets the flat of the box
        const { mu = 0.5, e = 0.2 } = f.props;
        const bump = (r: Place, R: number, more: Partial<ContactSpec>) =>
          meets(o, f.id, at(...r), R, o.m / 2, { flat: !o.mw, ...more }, [
            mu,
            e,
          ]);
        const curve = curves.get(f.id) ?? [];
        const turn = add(...o.f.angle.map((x) => sym(x.q)));
        const joint = { g: 0, at: -9, sunk: 0 };
        // flatter than this under the whole box, its corners do
        const bent = (s?: Arc) =>
          s?.r && (o.hw + o.hh) ** 2 / (2 * s.r) > 5e-4 ? Math.sign(s.turn) : 0;
        curve.forEach((s, i) => {
          if (!i || s.corner) bump(s.a, 0.002, { tag: `p${i}` });
          if (i === curve.length - 1) bump(s.b, 0.002, { tag: "end" });
          const way = bent(s);
          const next = curve[i + 1];
          if (way)
            bump(s.c, s.r, {
              tag: `r${i}`,
              sector: {
                turn,
                from: s.from,
                sweep: s.turn,
                open: [
                  !!s.corner || bent(curve[i - 1]) !== way,
                  !!next?.corner || bent(next) !== way,
                ],
              },
              joint,
            });
        });
      }
      for (const a of boxes) {
        if (a === o || under(a.p.id, id) || under(id, a.p.id)) continue;
        for (const x of mine)
          meets(a, id, x.r, x.R, both(x.m, a.free ? a.m / 2 : a.m), x.more);
        if (!a.free)
          for (const x of probes(a))
            meets(o, a.p.id, x.r, x.R, both(o.m / 2, x.m), x.more);
      }
      for (const b of bobs)
        if (
          parts.find((p) => p.id === b.id)?.type !== "ball" &&
          !under(b.id, id)
        )
          meets(o, b.id, pos.get(b.id)!, b.r, both(b.m, o.m / 2));
      // wheels that stand somewhere, and what hangs from a pulley
      const round = (
        w: string,
        R: number,
        m: number,
        more: Parameters<typeof touch>[7] = {}
      ) => {
        const r = pos.get(w);
        if (!r || under(w.split(":")[0], id)) return;
        meets(o, w, r, R, m, more);
        for (const x of mine)
          if (x.more.tag.startsWith("w"))
            touch(id, less(x.r, r), x.R + R, null, both(x.m, 2 * m), 0.4, 0.3, {
              ...x.more,
              other: w,
            });
      };
      for (const w of parts)
        if (w.type === "gear") {
          const train = trainOf(trains, w.id)!;
          const [lead] = train.gears;
          const i = coords.findIndex(
            (c) => c.part === lead.id && c.slot === "psi"
          );
          round(
            w.id,
            w.props.r,
            o.m / 2,
            i < 0
              ? {}
              : {
                  spin: [[i, train.way.get(w.id)! * lead.props.r]],
                  light: 2 / train.gears.reduce((s, x) => s + x.props.m, 0),
                }
          );
        } else if (w.type === "idler") round(w.id, w.props.r, o.m / 2);
        else if (w.type === "pulley") {
          round(w.id, w.props.R, o.m / 2);
          for (const [s, m] of [
            ["a", w.props.m1],
            ["b", w.props.m2],
          ] as const)
            round(`${w.id}:${s}`, blockSize(m) / 2, both(m, o.m / 2));
        }
    }
    // what hangs in a tank stays between its walls, in the tank's own frame
    for (const b of bobs) {
      const wet = parts.find((p) => p.id === b.id)?.tank;
      const tank = parts.find((t) => t.id === wet && t.type === "slider");
      const f = tank && frames.get(tank.id);
      if (!tank || !f) continue;
      const [dx, dy] = less(pos.get(b.id)!, f.r);
      const c = f.angle.length ? trigSum("c", f.angle) : num(1);
      const s = f.angle.length ? trigSum("s", f.angle) : num(0);
      const own: [Expr, Expr] = [
        add(mul(dx, c), mul(dy, s)),
        sub(mul(dy, c), mul(dx, s)),
      ];
      const { bw, bh } = tank.props;
      for (const [n, R] of [
        [[1, 0], -bw + 0.1 + b.r],
        [[-1, 0], -bw + 0.1 + b.r],
        [[0, 1], -bh + 0.1 + b.r],
      ] as [[number, number], number][])
        touch(b.id, own, R, n, b.m, 0.2, 0.3, {
          way: { turn: f.angle.map((x) => coords.indexOf(x)), on: tank.id },
        });
    }
    // two masses sliding on one mount cannot pass through each other
    const riders = parts.filter(
      (p) =>
        p.type === "slider" &&
        p.parent !== undefined &&
        !p.props.dir &&
        coords.some((c) => c.part === p.id)
    );
    const wide = (p: Part) => p.props.bw ?? 0.22 + 0.08 * Math.sqrt(p.props.m);
    const run = (p: Part) =>
      add(
        sym(coords.find((c) => c.part === p.id && c.slot === "u")!.q),
        num(p.props.ox ?? 0)
      );
    const tilt = (p: Part) =>
      (frames.get(p.id)?.angle ?? []).map((c) => coords.indexOf(c));
    const tall = (p: Part) => p.props.bh ?? wide(p) * 0.75;
    const level = (a: Part, b: Part) =>
      Math.abs((a.props.oy ?? 0) - (b.props.oy ?? 0)) < tall(a) + tall(b);
    // one above the other they pass
    for (const a of riders)
      for (const b of riders)
        if (a !== b && a.parent === b.parent && level(a, b))
          touch(
            a.id,
            [sub(run(b), run(a)), num(0)],
            wide(a) + wide(b),
            [1, 0],
            (a.props.m * b.props.m) / (a.props.m + b.props.m),
            0,
            0.5,
            { way: { sign: -1, turn: tilt(a), on: b.id } }
          );
    // flat carts: into each other, and into the wall a spring ties them to
    const flat = parts.filter(
      (p) =>
        p.type === "cart" &&
        !(p.props.Rb || p.props.fixed || p.props.free) &&
        pos.has(p.id)
    );
    for (const a of flat)
      for (const b of flat)
        if (
          a !== b &&
          Math.abs(a.props.y - b.props.y) < (a.props.h + b.props.h) / 2
        ) {
          // written once for each order: only the one they start in arms
          touch(
            a.id,
            less(pos.get(b.id)!, pos.get(a.id)!),
            (a.props.w + b.props.w) / 2,
            [1, 0],
            (a.props.M * b.props.M) / (a.props.M + b.props.M),
            0,
            0.6,
            { way: { sign: -1, on: b.id } }
          );
        }
    for (const s of parts)
      if (s.type === "spring" && !s.other) {
        const c = flat.find((p) => p.id === s.parent);
        if (!c) continue;
        const right = s.props.side === 1;
        touch(
          c.id,
          less(pos.get(c.id)!, at(s.props.d, 0)),
          c.props.w / 2,
          [right ? -1 : 1, 0],
          c.props.M,
          0,
          0.6
        );
      }
    /** what a push between a mass and what it rides on or hangs from has to move, when that moves too */
    const against = (m: number, id: string | undefined) => {
      const o = parts.find((p) => p.id === id?.split(":")[0]);
      if (!o || o.props.fixed) return m;
      const M =
        o.type === "cart"
          ? o.props.M
          : o.type === "pulley"
            ? id!.endsWith(":b")
              ? o.props.m2
              : o.props.m1
            : o.props.m || (o.props.mr ?? 0) / 3;
      return M > 0 ? (m * M) / (m + M) : m;
    };
    // sliding masses: a channel's ends, the mass they ride on, a cart's ends
    for (const s of parts) {
      if (s.type !== "slider" || s.props.dir === 2 || !pos.has(s.id)) continue;
      const size = 0.22 + 0.08 * Math.sqrt(s.props.m);
      const bw = s.props.bw ?? size;
      const bh = s.props.bh ?? size * 0.75;
      const host = parts.find((p) => p.id === s.parent);
      const uc = coords.find((c) => c.part === s.id && c.slot === "u");
      if (!host || !uc) continue;
      const own = add(
        sym(uc.q),
        num(s.props.dir === 1 ? (s.props.oy ?? 0) : (s.props.ox ?? 0))
      );
      const stop = (n: 1 | -1, limit: number) =>
        touch(
          s.id,
          [mul(num(n), own), num(0)],
          n * limit,
          [1, 0],
          against(s.props.m, host.id),
          0,
          0.4,
          {
            way: {
              sign: n,
              turn: tilt(s),
              quarter: s.props.dir === 1 ? 1 : 0,
              on: host.id,
            },
          }
        );
      if (host.type === "slider") {
        if (s.props.dir) continue;
        // riding a mass in a channel, it still meets the channel's ends
        const ch = parts.find((p) => p.id === host.parent);
        const uh = coords.find((c) => c.part === host.id && c.slot === "u");
        if (ch?.props.fixed && ch.props.channel && uh && !host.props.dir) {
          const both = add(own, sym(uh.q), num(host.props.ox ?? 0));
          const room = ch.props.w / 2 - bw;
          for (const n of [1, -1])
            touch(
              s.id,
              [mul(num(n), both), num(0)],
              -room,
              [1, 0],
              s.props.m,
              0,
              0.4,
              { way: { sign: n, turn: tilt(s), on: ch.id } }
            );
        }
        const hw = host.props.bw ?? 0.22 + 0.08 * Math.sqrt(host.props.m);
        const side = (s.props.ox ?? 0) > 0 ? 1 : -1;
        if (Math.abs(s.props.ox ?? 0) > hw) stop(side, side * (hw + bw));
        continue;
      }
      if (host.type !== "cart") continue;
      const along = s.props.dir === 1;
      const room =
        (along ? host.props.h : host.props.w) / 2 - (along ? bh : bw);
      if (room > 0.01 && (host.props.fixed ? host.props.channel : true)) {
        stop(1, -room);
        stop(-1, room);
      }
    }
    // a coil spring closes up: it cannot be shorter than its own wire
    for (const e of parts)
      if (e.type === "elastic" && e.props.l0 > 0) {
        const rc = coords.find((c) => c.part === e.id && c.slot === "r");
        if (rc)
          touch(
            e.id,
            [sym(rc.q), num(0)],
            // a bob on a spring under another bob meets that bob first
            Math.max(
              0.15 * e.props.l0,
              ...bobs
                .filter((b) => b.id === e.parent)
                .map((b) => b.r + bobSize(e))
            ),
            [1, 0],
            against(e.props.m, e.parent),
            0,
            0.4,
            {
              way: {
                turn: [coords.indexOf(angleOf.get(e.id)!)],
                quarter: -1,
                on: e.parent,
              },
            }
          );
      }
    // a rope's end is drawn up to its guide pulleys and no further
    for (const rp of parts.filter((p) => p.type === "rope" && p.path?.length)) {
      const st = rp.path!;
      const wheels = parts.filter(
        (p) => p.type === "idler" && st.some((x) => x.id === p.id)
      );
      for (const [end, wheel] of [st[0], st[st.length - 1]].flatMap((end) =>
        wheels.map((wheel) => [end, wheel] as const)
      )) {
        const host = parts.find((p) => p.id === end?.id);
        // a ball is stopped by its own size
        if (!host || end.rim !== undefined || host.type === "ball") continue;
        if (host === wheel) continue;
        const r =
          end.ox || end.oy
            ? attach(end.id, num(end.ox ?? 0), num(end.oy ?? 0))
            : pos.get(end.id);
        if (r && pos.get(wheel.id))
          touch(
            rp.id,
            less(r, pos.get(wheel.id)!),
            wheel.props.r + 0.02,
            null,
            host.props.m ?? host.props.M ?? 1,
            0.3,
            0.2,
            { way: { id: end.id, on: wheel.id } }
          );
      }
    }
  }

  // ---- resistances: dry friction where parts slide, roll or turn, and air
  {
    const at = (id: string, slot: string) =>
      coords.findIndex((c) => c.part === id && c.slot === slot);
    for (const p of parts) {
      const kp = number.get(p.id);
      const add1 = (
        i: number,
        spec: Partial<DrySpec> & { mus: number; muk: number },
        latex: string
      ) => {
        if (i < 0) return;
        if (!spec.torque) {
          const l = build(parts, g, env, number, p.id) as {
            row: (cs: readonly Coord[]) => Expr[];
            rest: Expr;
          };
          spec.load = { row: l.row(coords), rest: l.rest };
        }
        dry.push({
          part: p.id,
          i,
          minus: [],
          reach: 1,
          both: false,
          ...spec,
        });
        Dpieces.push({ part: p.id, latex });
      };
      if (
        p.type === "cart" &&
        p.props.crr > 0 &&
        !(p.props.fixed || p.props.free)
      ) {
        const c = { mus: p.props.crr, muk: p.props.crr };
        if (p.props.Rb > 0)
          add1(
            at(p.id, "phi"),
            { ...c, reach: p.props.Rb - p.props.rw },
            `C_{r${kp}}N_{${kp}}\\left|v_{${kp}}\\right|`
          );
        else
          add1(
            at(p.id, "x"),
            c,
            `C_{r${kp}}N_{${kp}}\\left|\\dot{x}_{${kp}}\\right|`
          );
      }
      if (
        p.type === "slider" &&
        p.parent !== undefined &&
        p.props.dir !== 2 &&
        (p.props.mus > 0 || p.props.muk > 0)
      )
        add1(
          at(p.id, "u"),
          {
            muk: p.props.muk ?? 0,
            mus: Math.max(p.props.mus ?? 0, p.props.muk ?? 0),
            both: true,
          },
          `\\mu_{k${kp}}\\left|N_{${kp}}\\right|\\left|\\dot{u}_{${kp}}\\right|`
        );
      if (p.props.Tc > 0) {
        const pulley = p.type === "pulley";
        const own = pulley ? [] : holds(p);
        const i = at(p.id, pulley ? (p.loose ? "turn" : "s") : "th");
        if (i < 0) continue;
        add1(
          i,
          // a dry bearing needs about a quarter more to start than to turn
          {
            torque: p.props.Tc,
            mus: 1.25,
            muk: 1,
            reach: pulley && !p.loose ? 1 / p.props.R : 1,
            ...(own.some((c) => "ratio" in c)
              ? {
                  minus: (own as Geared[]).flatMap((c) =>
                    c.lead ? [coords.indexOf(c.lead)] : []
                  ),
                  share: (own as Geared[])[0].gain,
                }
              : { minus: own.map((c) => coords.indexOf(c)) }),
          },
          `T_{c${kp}}\\left|${[coords[i], ...own].map((c) => c.w).join("-")}\\right|`
        );
      }
    }
    if (env.air > 0) {
      const blow = (id: string, cd: number, area: number, r: number) => {
        const e = pos.get(id);
        if (!e) return;
        const deps = depsOf(e);
        if (deps.length)
          air.push({
            part: id,
            dx: e[0],
            dy: e[1],
            deps,
            quad: 0.5 * env.air * cd * area,
            // air's viscosity, 1.81×10⁻⁵ Pa·s, scaled with its density
            lin: 6 * Math.PI * (env.eta ?? 1.81e-5 * (env.air / 1.204)) * r,
            wind: env.wind,
          });
      };
      for (const p of parts) {
        if (
          (p.type === "rod" || p.type === "elastic" || p.type === "ball") &&
          p.props.m > 0 &&
          !p.tank
        ) {
          const r = bobSize(p);
          blow(p.id, 0.47, Math.PI * r * r, r);
        }
        if (p.type === "pulley")
          for (const [s, m] of [
            ["a", p.props.m1],
            ["b", p.props.m2],
          ] as const)
            blow(`${p.id}:${s}`, 1.05, blockSize(m) ** 2, 0);
        // a cart as deep into the page as it is high
        if (p.type === "cart" && !p.props.fixed)
          blow(p.id, 1.05, p.props.h ** 2, 0);
        if (p.type === "slider" && p.parent === undefined)
          blow(p.id, 1.05, 4 * halfSize(p)[1] ** 2, 0);
      }
      if (air.length)
        Dpieces.push({
          part: "",
          latex: `\\frac{1}{6}\\rho_{a}\\sum_{i}C_{d,i}A_{i}\\left|\\vec{v}_{i}-\\vec{v}_{w}\\right|^{3}`,
        });
    }
  }

  const Te = dropConstants(add(...T), coords);
  const Ve = dropConstants(add(...V), coords);
  const De = add(...Dp);
  const Le = add(Te, neg(Ve), ...extra);

  const force = coords.map((c) => forces.get(c.q)?.e ?? num(0));
  const forceLatex = coords.map((c) => {
    const f = forces.get(c.q);
    return f ? f.latex || latex(f.e, printer) : "0";
  });
  const p = coords.map((c) => d(Le, c.w));
  const EL = coords.map((c, i) =>
    add(dt(p[i], coords), neg(dq(Le, c)), d(De, c.w))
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
      dq(Le, c).isZero() &&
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
      f.angle.map((c) => coords.indexOf(c)).filter((i) => i >= 0)
    );

  return {
    coords,
    params,
    number,
    T: Te,
    V: Ve,
    shares: shares.map((s) => ({ ...s, V: dropConstants(s.V, coords) })),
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
    edges,
    M,
    rest,
    H,
    Hmatches,
    cyclic,
    pos,
    frameAngle,
    geared,
    drives,
    rotors,
    locked,
    contacts,
    winches,
    dry,
    air,
    magnetic,
    printer,
  };
}

// ---------------------------------------------------------------- numerics

/** the radius inside which two magnets are softened, m */
export const MAG_CORE = 0.05;
export interface Numeric {
  n: number;
  M: Fn[][];
  rest: Fn[];
  E: Fn;
  D: Fn;
  force: Fn[];
  pos: Map<string, [Fn, Fn]>;
  /** how fast each of those points goes: dr/dt = Σ (∂r/∂q) q̇, differentiated exactly */
  vel: Map<string, [Fn, Fn]>;
  p: Float64Array;
  /** every rest force, or the whole mass matrix, worked out in one go */
  restAll?: (q: Float64Array, w: Float64Array) => ArrayLike<number>;
  massAll?: (q: Float64Array, w: Float64Array) => ArrayLike<number>;
}
const massOf = (N: Numeric, q: Float64Array, w: Float64Array) => {
  const A = N.massAll?.(q, w);
  return N.M.map((row, i) =>
    row.map((f, j) => (A ? A[i * N.n + j] : f(q, w, Z0, N.p)))
  );
};

export function numeric(sys: System): Numeric {
  // a big system has hundreds of entries and most are never asked for one by one
  const c = (e: Expr): Fn => {
    let f: Fn | null = null;
    return (q, w, z, pp) => (f ??= compile(e, sys))(q, w, z, pp);
  };
  const pos = new Map<string, [Fn, Fn]>();
  for (const [id, [x, y]] of sys.pos) pos.set(id, [c(x), c(y)]);
  const rate = (e: Expr): Fn => {
    let f: Fn | null = null;
    return (q, w, z, pp) =>
      (f ??= compile(dt(e, sys.coords), sys))(q, w, z, pp);
  };
  const vel = new Map<string, [Fn, Fn]>();
  for (const [id, [x, y]] of sys.pos) vel.set(id, [rate(x), rate(y)]);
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
      // the same soft core as in program.ts, or the two would not be one system
      const s = dx * dx + dy * dy + MAG_CORE * MAG_CORE;
      const tilt = (list: number[]) => list.reduce((s, i) => s + q[i], 0);
      const ta = tilt(o.angA);
      const tb = tilt(o.angB);
      const da = Math.cos(ta) * dx + Math.sin(ta) * dy;
      const db = Math.cos(tb) * dx + Math.sin(tb) * dy;
      total +=
        (1e-7 * o.mu[0] * o.mu[1] * (Math.cos(ta - tb) * s - 3 * da * db)) /
        s ** 2.5;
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
    vel,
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
  const A = massOf(N, q, w);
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
      if (f === 0) continue;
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
  const A = massOf(N, q, w);
  const b = N.restAll
    ? Array.from(N.restAll(q, w), (x) => -x)
    : N.rest.map((f) => -f(q, w, Z0, N.p));
  const x = solve(A, b);
  return Float64Array.from(x ?? b.map(() => 0));
}

/** One classical RK4 step; returns the work done by sources and lost to D. */
export function rk4(N: Numeric, q: Float64Array, w: Float64Array, h: number) {
  const { n } = N;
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
  const { n } = N;
  if (!n) return { ok: false, why: "nothing moves" };
  const q = Float64Array.from(q0);
  const W = new Float64Array(n);
  const r = (qq: Float64Array) =>
    N.restAll
      ? Array.from(N.restAll(qq, W))
      : N.rest.map((f) => f(qq, W, Z0, N.p));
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
  let best = Infinity;
  let since = 0;
  for (let it = 0; it < 60; it++) {
    const { base, J } = jac(q);
    res = Math.max(...base.map(Math.abs));
    if (res < 1e-10) break;
    // A big heap may have no rest state near. Once ten rounds have brought it no closer, it has none
    if (res < 0.99 * best) {
      best = res;
      since = it;
    } else if (n > 12 && it - since > 10) break;
    // JᵀJ, from what is not zero: in a big build most parts know nothing of each other
    const JtJ = base.map((_, a) => {
      const row = new Array<number>(n).fill(0);
      row[a] = 1e-9;
      return row;
    });
    const Jtr = new Array<number>(n).fill(0);
    J.forEach((row, i) => {
      const at: number[] = [];
      for (let a = 0; a < n; a++) if (row[a] !== 0) at.push(a);
      for (const a of at) {
        Jtr[a] -= row[a] * base[i];
        for (const b of at) JtJ[a][b] += row[a] * row[b];
      }
    });
    const step = solve(JtJ, Jtr);
    if (!step) break;
    for (let i = 0; i < n; i++) q[i] += step[i];
  }
  if (res > 1e-7)
    return { ok: false, why: "no rest state: a source keeps it moving" };
  const { J: K } = jac(q);
  const M = massOf(N, q, W);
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
