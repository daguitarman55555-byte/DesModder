// Compiles a machine into JavaScript: the text is our own printer's, never a user's. `||` is meant where
// it stands: 0 is to give way as well.
/* eslint-disable @typescript-eslint/no-implied-eval, no-new-func, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-destructuring, no-sequences, no-return-assign, @typescript-eslint/consistent-type-assertions */
/**
 * Fast and precise evaluation of a derived system.
 *
 * `numeric()` in engine.ts compiled every entry of M, rest, force, D and E
 * into its own function, so each RK4 stage of the 9-coordinate exam board
 * recomputed the same cosines a few hundred times and allocated arrays as it
 * went. Here every harmonic cos(n·q) / sin(n·q) is computed once per call,
 * all outputs share it, the mass matrix is solved by Cholesky in place, and
 * nothing is allocated per step.
 *
 * The same term lists drive a double-double interpreter (dd.ts), used by the
 * precise mode: Gragg–Bulirsch–Stoer extrapolation for the motion, Newton
 * refinement for rest states and Jacobi rotations for normal modes, all at
 * about 32 digits.
 *
 * Magnets: U = (μ0/4π) μa μb (s − 3a²)/s^{5/2}, s = |d|² + ε², a = u·d, with
 * u the moments' common direction. Its gradient is now exact
 * (∇_d U · ∂d/∂q, the position derivatives taken symbolically) where it was
 * a central difference; ε is the magnets' core radius, so two magnets that
 * touch push apart with a finite force and energy is still conserved.
 */
import {
  Expr,
  System,
  dq,
  add as addExpr,
  sub as subExpr,
  mul as mulExpr,
  sym,
  MAG_CORE,
} from "./engine";
import {
  type Ar,
  type ContactSpec,
  type WinchView,
  contactNumbers,
  contactTerms,
  gapOf,
  impact,
  airTerms,
  dryForces,
  dryNumbers,
  dryRoom,
  pressed,
  slip,
  winchTerms,
} from "./contact";
import * as D from "./dd";
import type { DD } from "./dd";

interface Term {
  c: readonly [number, number];
  m: Readonly<Record<string, number>>;
  k: "1" | "c" | "s";
  f: Readonly<Record<string, number>>;
}
const termsOf = (e: Expr) => e.terms as unknown as Term[];

/** Coulomb's constant 1/4πε0, CODATA 2018 (N·m²/C²) */
const KE = 8.9875517923e9;

// ---------------------------------------------------------------- ropes
const FA: Ar<number> = {
  add: (a, b) => a + b,
  sub: (a, b) => a - b,
  mul: (a, b) => a * b,
  div: (a, b) => a / b,
  sqrt: Math.sqrt,
  atan2: Math.atan2,
  sincos: (a) => [Math.sin(a), Math.cos(a)],
  c: (x) => x,
  n: (a) => a,
};
const DA: Ar<DD> = {
  add: D.add,
  sub: D.sub,
  mul: D.mul,
  div: D.div,
  sqrt: D.sqrt,
  atan2: D.atan2,
  sincos: D.sincos,
  c: (x) => D.fromDecimal(x),
  n: D.toNumber,
};
export interface RopeDrawing {
  segs: [[number, number], [number, number]][];
  arcs: { cx: number; cy: number; r: number; a0: number; a1: number }[];
  length: number;
  tension: number;
  /** its pull on each of its stops, N */
  pull: [number, number][];
}
interface RopeNode<T> {
  x: T;
  y: T;
  rho: number;
  /** wound end: the rim angle γ of the attachment */
  gamma?: T;
  /** how far round it the rope lay when last asked, whole turns and all: below 0 it is off the wheel */
  mem: { turn?: number };
}
/**
 * The rope's length through its stops: tangent segments plus wrapped arcs. Returns L, ∂L/∂(each stop's
 * centre) and ∂L/∂γ of a wound end. A stop the rope turns round at radius ρ meets tangent lines whose
 * left normal ν satisfies ν·(b − a) = ρa − ρb; the derivatives follow from the envelope theorem (the
 * force on a pulley is T(u_out − u_in)).
 *
 * A rope leaves a wheel where it no longer lies round it, at a wrap of 0, and goes on straight past it.
 * There the two ways through have one tangent, so L and its slopes run on without a jump. Going the
 * other way it winds on, more than once if need be: each wheel remembers its wrap, because the
 * directions alone cannot tell −90° from 270°.
 */
function ropeShape<T>(
  A: Ar<T>,
  nodes: RopeNode<T>[],
  draw: RopeDrawing | null
) {
  const m = nodes.length;
  const end = nodes[m - 1];
  const twoPi =
    A === (DA as unknown)
      ? (D.mulN(D.PI, 2) as unknown as T)
      : A.c(2 * Math.PI);
  /** the tangent from a to b: along it, its left normal, how long it is */
  const tangent = (a: RopeNode<T>, b: RopeNode<T>) => {
    const dx = A.sub(b.x, a.x);
    const dy = A.sub(b.y, a.y);
    const far = A.sqrt(A.add(A.mul(dx, dx), A.mul(dy, dy)));
    const ex = A.div(dx, far);
    const ey = A.div(dy, far);
    const c = A.div(A.c(a.rho - b.rho), far);
    const h2 = A.sub(A.c(1), A.mul(c, c));
    const h = A.n(h2) > 0 ? A.sqrt(h2) : A.c(0);
    const nx = A.sub(A.mul(c, ex), A.mul(h, ey));
    const ny = A.add(A.mul(c, ey), A.mul(h, ex));
    return { nx, ny, length: A.mul(far, h) };
  };
  type Line = ReturnType<typeof tangent>;
  /** how far round a stop the rope lies, following on from when it was last asked */
  const wrapOf = (nd: RopeNode<T>, bin: T, bout: T) => {
    const w = nd.rho > 0 ? A.sub(bin, bout) : A.sub(bout, bin);
    const n = A.n(w);
    const { turn } = nd.mem;
    const k =
      turn === undefined
        ? Math.floor((n + Math.PI / 2) / (2 * Math.PI))
        : Math.round((n - turn) / (2 * Math.PI));
    nd.mem.turn = n - 2 * Math.PI * k;
    return k ? A.sub(w, A.mul(A.c(k), twoPi)) : w;
  };
  const angle = (l: Line) => A.atan2(l.ny, l.nx);
  /** from the centre to where the rope meets a wheel that it is wound on */
  const landing = (l: Line) => {
    const s = A.c(Math.sign(end.rho));
    return A.atan2(A.mul(s, l.ny), A.mul(s, l.nx));
  };
  const wound = end.gamma !== undefined && end.rho !== 0;
  // where the rope is tied, once it has come off the wheel that it was wound on
  let knot = end;
  let sg = A.c(0);
  let cg = A.c(0);
  if (wound) {
    [sg, cg] = A.sincos(end.gamma!);
    const R = A.c(Math.abs(end.rho));
    knot = {
      x: A.add(end.x, A.mul(R, cg)),
      y: A.add(end.y, A.mul(R, sg)),
      rho: 0,
      mem: {},
    };
  }
  const off = nodes.map((nd) => nd.rho !== 0 && (nd.mem.turn ?? 0) < 0);
  off[0] = false;
  if (!wound) off[m - 1] = false;
  const left = new Set<number>();
  let on: number[] = [];
  let lines: Line[] = [];
  let wraps: (T | null)[] = [];
  const at = (i: number) => (i === m - 1 && off[i] ? knot : nodes[i]);
  for (let again = true; again; ) {
    again = false;
    on = nodes.flatMap((_, i) => (off[i] && i < m - 1 ? [] : [i]));
    lines = on.slice(1).map((i, k) => tangent(at(on[k]), at(i)));
    wraps = on.map((i, k) => {
      const nd = nodes[i];
      if (!k || !nd.rho || off[i]) return null;
      if (i < m - 1) return wrapOf(nd, angle(lines[k - 1]), angle(lines[k]));
      return wound ? wrapOf(nd, landing(lines[k - 1]), end.gamma!) : null;
    });
    // one that the rope no longer lies round is left out, the first of them first
    const k = wraps.findIndex((x) => x !== null && A.n(x) < 0);
    if (k >= 0) {
      off[on[k]] = again = true;
      left.add(on[k]);
      continue;
    }
    // and one that it was off is asked how it would lie there
    for (let i = 1; i < m && !again; i++) {
      if (!off[i] || left.has(i)) continue;
      const before = at(on.filter((j) => j < i).pop()!);
      const into = tangent(before, nodes[i]);
      const w =
        i === m - 1
          ? wrapOf(end, landing(into), end.gamma!)
          : wrapOf(
              nodes[i],
              angle(into),
              angle(tangent(nodes[i], at(on.find((j) => j > i)!)))
            );
      if (A.n(w) >= 0) {
        off[i] = false;
        left.add(i);
        again = true;
      }
    }
  }
  let L = A.c(0);
  const gx: T[] = nodes.map(() => A.c(0));
  const gy: T[] = nodes.map(() => A.c(0));
  lines.forEach((l, k) => {
    const [i, j] = [on[k], on[k + 1]];
    L = A.add(L, l.length);
    // along the line: (ny, −nx)
    gx[i] = A.sub(gx[i], l.ny);
    gy[i] = A.add(gy[i], l.nx);
    gx[j] = A.add(gx[j], l.ny);
    gy[j] = A.sub(gy[j], l.nx);
    if (!draw) return;
    const [a, b] = [at(i), at(j)];
    const [X, Y] = [A.n(l.nx), A.n(l.ny)];
    draw.segs.push([
      [A.n(a.x) + a.rho * X, A.n(a.y) + a.rho * Y],
      [A.n(b.x) + b.rho * X, A.n(b.y) + b.rho * Y],
    ]);
  });
  wraps.forEach((w, k) => {
    if (w === null) return;
    const nd = nodes[on[k]];
    L = A.add(L, A.mul(A.c(Math.abs(nd.rho)), w));
    if (!draw) return;
    const a0 = A.n(angle(lines[k - 1])) + (nd.rho > 0 ? 0 : Math.PI);
    draw.arcs.push({
      cx: A.n(nd.x),
      cy: A.n(nd.y),
      r: Math.abs(nd.rho),
      a0,
      a1: a0 - Math.sign(nd.rho) * A.n(w),
    });
  });
  let dGamma = A.c(0);
  if (wound)
    dGamma = off[m - 1]
      ? A.mul(
          A.c(Math.abs(end.rho)),
          A.sub(A.mul(cg, gy[m - 1]), A.mul(sg, gx[m - 1]))
        )
      : A.c(-end.rho);
  return { L, gx, gy, dGamma };
}

export interface Program {
  /** hands that hold bodies (their ids) or coordinates (their numbers), each with where it is to go */
  hold: (
    list: { on: string | number; to: number[] }[],
    q: Float64Array,
    w: Float64Array
  ) => { to: number[]; out: Float64Array }[];
  /** how hard each hand pulls at what it holds, along x and y or against the coordinate */
  grips: (
    q: Float64Array,
    w: Float64Array
  ) => { on: string | number; F: number[] }[];
  n: number;
  np: number;
  /** M (n×n, row-major) and rest (n) at (q, w) */
  dyn: (
    q: Float64Array,
    w: Float64Array,
    M: Float64Array,
    rest: Float64Array
  ) => void;
  /** [E, D, power in] at (q, w) */
  aux: (q: Float64Array, w: Float64Array, out: Float64Array) => void;
  /** kinetic and potential energy of each part in sys.shares, two numbers for each */
  shares: (q: Float64Array, w: Float64Array) => Float64Array;
  /** generalized forces at (q, w) */
  forces: (q: Float64Array, w: Float64Array, out: Float64Array) => void;
  /** each rope's path, length and tension, for drawing */
  ropes: (q: Float64Array, w: Float64Array) => RopeDrawing[];
  /** each freed pulley: its rope's tension, slack and where it leaves the disk */
  winches: (q: Float64Array, w: Float64Array) => WinchView[];
  /** magnet energy alone, for display */
  magnetU: (q: Float64Array) => number;
  /** every magnet's moment, and what they make of iron and the rest */
  moments: (
    q: Float64Array
  ) => { id: string; r: number[]; m: number[]; B?: number }[];
  /** q̈ into z; returns false when M is singular */
  accel: (q: Float64Array, w: Float64Array, z: Float64Array) => boolean;
  /** one RK4 step in place; returns [work in, work lost] */
  rk4: (q: Float64Array, w: Float64Array, h: number) => [number, number];
  p: Float64Array;
  /** whether two bodies press on each other here */
  touching: (q: Float64Array) => boolean;
  /** the time alternating supplies read; rk4 moves it on */
  clock: { t: number };
  /** torque, inertia and friction a circuit adds to each coordinate */
  ext: {
    on: boolean;
    stuck: boolean;
    f: Float64Array;
    m: Float64Array;
    b: Float64Array;
  };
  /** what each surface with dry friction does here: the friction against its slip, the most it can be, the load */
  rubs: (
    q: Float64Array,
    w: Float64Array
  ) => { part: string; F: number; most: number; N: number; holds: boolean }[];
  /** every surface that slides now: how fast, m/s, and how much it turns into heat, W */
  slides: (
    q: Float64Array,
    w: Float64Array
  ) => { part: string; on?: string; v: number; W: number }[];
  /** what touches and air do to each body, on the page: for the arrows */
  pushes: (
    q: Float64Array,
    w: Float64Array
  ) => {
    id: string;
    kind: "touch" | "grip" | "air";
    with?: string;
    F: [number, number];
  }[];
  /** forgets which surfaces hold and which slide, and how far round its wheels a rope has wound */
  loosen: () => void;
  /** on: the accelerations as they would be without contacts, ropes and dry friction */
  quiet: { on: boolean; touch: boolean };
  /** no contact, rope or friction in it: its forces hang on q, w and t alone */
  smooth: boolean;
  setTime: (t: number) => void;
  ddSetTime: (t: DD) => void;
  pdd: DD[];
  sys: System;
  /** double-double versions */
  ddDyn: (q: DD[], w: DD[]) => { M: DD[][]; rest: DD[]; force: DD[] };
  ddAux: (q: DD[], w: DD[]) => { E: DD; D: DD; pin: DD };
  ddDry: DryPrecise;
  ddRestJac: (q: DD[]) => DD[][];
}

/** dry friction for the precise integrator: which surfaces hold does not change within a step */
export interface DryPrecise {
  any: boolean;
  settle: (q: Float64Array, w: Float64Array) => void;
  /** the true accelerations from z = −M⁻¹rest, and the power lost */
  act: (q: DD[], w: DD[], z: DD[], solve: (b: DD[]) => DD[]) => DD;
  /** for each surface what turns negative when it stops, or lets go */
  room: (q: DD[], w: DD[], z: DD[], solve: (b: DD[]) => DD[]) => DD[];
  /** brings surface k to rest exactly, or lets it go */
  turn: (k: number, w: DD[]) => void;
}

/** Lays out symbols, harmonics and terms once; both evaluators read this. */
function layout(sys: System, exprs: Expr[]) {
  const where = new Map<string, number>();
  const n = sys.coords.length;
  sys.coords.forEach((c, i) => {
    where.set(c.q, i);
    where.set(c.w, n + i);
    where.set(c.z, 2 * n + i);
  });
  sys.params.forEach((p, i) => where.set(p.key, 3 * n + i));
  const at = (s: string) => {
    const v = where.get(s);
    if (v === undefined) throw new Error(`unbound symbol ${s}`);
    return v;
  };
  const geared = new Map(sys.geared.map((g) => [g.q, g]));
  const harmonics: {
    kind: "c" | "s";
    /** which coordinate, how many times, and the ratio of the gears between, exactly */
    combo: [number, number, DD?][];
    /** how far on it is where they are all 0 */
    past: number;
    key: string;
  }[] = [];
  const hIndex = new Map<string, number>();
  const harm = (k: "c" | "s", f: Record<string, number>) => {
    let past = 0;
    const combo = Object.keys(f)
      .flatMap((s): [number, number, DD?][] => {
        const g = geared.get(s);
        if (!g) return [[at(s), f[s]]];
        past += f[s] * g.at;
        return g.lead ? [[at(g.lead.q), f[s] * g.gain, g.exact()]] : [];
      })
      .sort((a, b) => a[0] - b[0]);
    const key = `${k}:${combo.map(([i, x]) => `${i}*${x}`).join("+")}+${past}`;
    let i = hIndex.get(key);
    if (i === undefined) {
      i = harmonics.length;
      harmonics.push({ kind: k, combo, past, key });
      hIndex.set(key, i);
    }
    return i;
  };
  const lists = exprs.map((e) =>
    termsOf(e).map((t) => ({
      c: t.c,
      m: Object.keys(t.m).map((s) => [at(s), t.m[s]] as [number, number]),
      h: t.k === "1" ? -1 : harm(t.k, t.f as Record<string, number>),
    }))
  );
  return { harmonics, lists };
}

type Lists = ReturnType<typeof layout>;

/** JS source of each term, reading harmonics as h0, h1, … */
function source(list: Lists["lists"][number], name: (i: number) => string) {
  if (!list.length) return ["0"];
  return list.map((t) => {
    const f: string[] = [];
    const c = t.c[0] / t.c[1];
    if (c !== 1) f.push(String(c));
    for (const [i, pw] of t.m) {
      const v = name(i);
      if (pw === 1) f.push(v);
      else if (pw === -1) f.push(`(1/${v})`);
      else if (pw > 0) f.push(Array(pw).fill(v).join("*"));
      else f.push(`(1/(${Array(-pw).fill(v).join("*")}))`);
    }
    if (t.h >= 0) f.push(`h${t.h}`);
    return f.length ? f.join("*") : "1";
  });
}

function compileMany(
  sys: System,
  exprs: Expr[],
  args: string,
  assign: (i: number) => string
) {
  const n = sys.coords.length;
  const { harmonics, lists } = layout(sys, exprs);
  const name = (i: number) =>
    i < n
      ? `q[${i}]`
      : i < 2 * n
        ? `w[${i - n}]`
        : i < 3 * n
          ? "0"
          : `p[${i - 3 * n}]`;
  const lines = harmonics.map(
    (h, i) =>
      `const h${i}=Math.${h.kind === "c" ? "cos" : "sin"}(${h.combo
        .map(([s, k]) => (k === 1 ? name(s) : `${k}*${name(s)}`))
        .concat(h.past || !h.combo.length ? [String(h.past)] : [])
        .join("+")});`
  );
  const sums = lists.map((l) => source(l, name));
  const size =
    lines.reduce((sum, l) => sum + l.length, 0) +
    sums.reduce((sum, l) => sum + l.join("+").length, 0);
  sums.forEach((terms, i) => {
    const to = assign(i);
    if (size < 6000) return lines.push(`${to}=${terms.join("+")};`);
    // One sum can be too long by itself: the exam cart's energy has 26 000 characters, and a
    // function that long is never made fast. It goes on where it stopped, term after term in the
    // same order, so not one bit of it changes.
    const so = to.split("=").pop()!;
    let part = "";
    let begun = false;
    const put = () => {
      if (part) lines.push(`${to}=${begun ? `${so}+` : ""}${part};`);
      begun = true;
      part = "";
    };
    for (const t of terms) {
      part += part ? `+${t}` : t;
      if (part.length > 1200) put();
    }
    put();
  });
  if (size < 6000) return new Function(args, lines.join("\n")) as any;
  // A browser takes seconds to make one very long function fast, but only an
  // instant for the same work in short ones that share their sines and cosines.
  const pieces: string[] = [];
  let piece = "";
  for (const l of lines) {
    piece += l.replace(/^const /, "").replace(/\bh(\d+)\b/g, "H[$1]") + "\n";
    if (piece.length > 2500) {
      pieces.push(piece);
      piece = "";
    }
  }
  if (piece) pieces.push(piece);
  return new Function(
    `const H=new Float64Array(${harmonics.length});
${pieces.map((c, i) => `function f${i}(${args}){${c}}`).join("\n")}
return (${args})=>{${pieces.map((_, i) => `f${i}(${args});`).join("")}};`
  )();
}

/** A double-double evaluator over the same layout. */
function ddMany(sys: System, exprs: Expr[], pdd: DD[]) {
  const n = sys.coords.length;
  const { harmonics, lists } = layout(sys, exprs);
  const coef = lists.map((l) => l.map((t) => D.frac(t.c[0], t.c[1])));
  return (q: DD[], w: DD[]): DD[] => {
    const val = (i: number): DD =>
      i < n ? q[i] : i < 2 * n ? w[i - n] : i < 3 * n ? D.ZERO : pdd[i - 3 * n];
    const hv = harmonics.map((h) => {
      let arg: DD = h.past ? D.fromDecimal(h.past) : D.ZERO;
      for (const [s, k, ratio] of h.combo)
        arg = D.add(
          arg,
          ratio
            ? D.mul(D.mulN(val(s), Math.round(k / ratio[0])), ratio)
            : D.mulN(val(s), k)
        );
      const [s, c] = D.sincos(arg);
      return h.kind === "c" ? c : s;
    });
    return lists.map((l, li) => {
      let acc: DD = D.ZERO;
      l.forEach((t, ti) => {
        let v = coef[li][ti];
        for (const [s, pw] of t.m) v = D.mul(v, D.powi(val(s), pw));
        if (t.h >= 0) v = D.mul(v, hv[t.h]);
        acc = D.add(acc, v);
      });
      return acc;
    });
  };
}

export function program(sys: System): Program {
  const n = sys.coords.length;
  const p = Float64Array.from(sys.params.map((pp) => pp.value));
  const pdd = sys.params.map((pp) => pp.exact?.() ?? D.fromDecimal(pp.value));

  // ---- magnets: positions and their exact q-derivatives
  const mags = sys.opaque
    .filter((o) => o.kind !== "rope")
    .map((o) => {
      const [ax, ay] = sys.pos.get(o.a)!;
      const [bx, by] = sys.pos.get(o.b)!;
      const dx = subExpr(bx, ax);
      const dy = subExpr(by, ay);
      return {
        o,
        exprs: [
          dx,
          dy,
          ...o.deps.flatMap((i) => [
            dq(dx, sys.coords[i]),
            dq(dy, sys.coords[i]),
          ]),
        ],
        k: (o.kind === "coulomb" ? KE : 1e-7) * o.mu[0] * o.mu[1],
      };
    });
  const magExprs = mags.flatMap((m) => m.exprs);
  const magFn = compileMany(sys, magExprs, "q,w,p,out", (i) => `out[${i}]`);
  const magOut = new Float64Array(magExprs.length || 1);
  /**
   * Adds ∂U/∂q into g (if given) and returns U. One routine for float64 and
   * double-double. Two dipoles whose moments point along û_a, û_b:
   *   U = k[(û_a·û_b)s − 3(û_a·d)(û_b·d)]/s^{5/2},  s = d² + core².
   */
  function pairTerms<T>(
    A: Ar<T>,
    vals: ArrayLike<T>,
    k: T[],
    q: ArrayLike<T>,
    g: T[] | null
  ): T {
    let U = A.c(0);
    let off = 0;
    const core2 = A.mul(A.c(MAG_CORE), A.c(MAG_CORE));
    mags.forEach((m, mi) => {
      const dx = vals[off];
      const dy = vals[off + 1];
      const s = A.add(A.add(A.mul(dx, dx), A.mul(dy, dy)), core2);
      const rs = A.sqrt(s);
      let gx: T, gy: T;
      if (m.o.kind === "coulomb") {
        // U = k qa qb / √s; ∇_d U = −k qa qb d / s^{3/2}
        U = A.add(U, A.div(k[mi], rs));
        const c = A.div(k[mi], A.mul(s, rs));
        gx = A.sub(A.c(0), A.mul(c, dx));
        gy = A.sub(A.c(0), A.mul(c, dy));
      } else {
        const tilt = (list: number[]) =>
          A.sincos(list.reduce((t, i) => A.add(t, q[i]), A.c(0)));
        const [ay, ax] = tilt(m.o.angA);
        const [by, bx] = tilt(m.o.angB);
        const da = A.add(A.mul(ax, dx), A.mul(ay, dy));
        const db = A.add(A.mul(bx, dx), A.mul(by, dy));
        const cab = A.add(A.mul(ax, bx), A.mul(ay, by));
        const sab = A.sub(A.mul(ax, by), A.mul(ay, bx)); // sin(b − a)
        const three = A.c(3);
        const top = A.sub(A.mul(cab, s), A.mul(three, A.mul(da, db)));
        const c1 = A.div(k[mi], A.mul(A.mul(s, s), rs));
        U = A.add(U, A.mul(c1, top));
        const c2 = A.div(A.mul(A.c(5), A.mul(c1, top)), s);
        const grad = (d: T, u: T, v: T) =>
          A.sub(
            A.mul(
              c1,
              A.sub(
                A.mul(A.c(2), A.mul(cab, d)),
                A.mul(three, A.add(A.mul(u, db), A.mul(v, da)))
              )
            ),
            A.mul(c2, d)
          );
        gx = grad(dx, ax, bx);
        gy = grad(dy, ay, by);
        if (g) {
          // turning a: û_a' = (−a_y, a_x)
          const ap = A.sub(A.mul(ax, dy), A.mul(ay, dx));
          const bp = A.sub(A.mul(bx, dy), A.mul(by, dx));
          const ga = A.mul(
            c1,
            A.sub(A.mul(sab, s), A.mul(three, A.mul(ap, db)))
          );
          const gb = A.mul(
            c1,
            A.sub(A.sub(A.c(0), A.mul(sab, s)), A.mul(three, A.mul(da, bp)))
          );
          for (const i of m.o.angA) g[i] = A.add(g[i], ga);
          for (const i of m.o.angB) g[i] = A.add(g[i], gb);
        }
      }
      if (g)
        m.o.deps.forEach((i, j) => {
          g[i] = A.add(
            g[i],
            A.add(
              A.mul(gx, vals[off + 2 + 2 * j]),
              A.mul(gy, vals[off + 3 + 2 * j])
            )
          );
        });
      off += m.exprs.length;
    });
    return U;
  }
  const magK = mags.map((m) => m.k);
  const magnets = (q: Float64Array, g: Float64Array | null) => {
    if (!mags.length) return 0;
    magFn(q, q, p, magOut);
    return pairTerms(FA, magOut, magK, q, g as unknown as number[] | null);
  };

  // ---- the edges of an even field. Between the plates its potential is φ = −E·(r − m), m their middle.
  // Outside it is the one at the nearest place of the box, less by g = 1/(1 + d²/L²), with d how far
  // that is and L half the gap: so it goes on without a step, keeps its energy, and far off dies as the
  // potential of a dipole does, 1/d², and its field as 1/d³. A coil's field dies as g^(3/2).
  const { edges } = sys;
  const edgeExprs = edges.flatMap((e) => [
    ...e.r,
    ...e.deps.flatMap((i) => e.r.map((x) => dq(x, sys.coords[i]))),
  ]);
  const edgeFn = compileMany(sys, edgeExprs, "q,w,p,out", (i) => `out[${i}]`);
  const edgeOut = new Float64Array(edgeExprs.length || 1);
  /** adds what is missing outside: to ∂U/∂q in g, and with w the coil's part; gives U */
  function edgeTerms<T>(
    A: Ar<T>,
    vals: ArrayLike<T>,
    w: ArrayLike<T> | null,
    g: T[] | null
  ): T {
    let U = A.c(0);
    let off = 0;
    const zero = A.c(0);
    const one = A.c(1);
    for (const e of edges) {
      const at = off;
      const [x, y] = [vals[at], vals[at + 1]];
      const [x0, x1, y0, y1] = e.box;
      off += 2 + 2 * e.deps.length;
      const past = (v: T, a: number, b: number) =>
        A.n(v) < a ? A.sub(v, A.c(a)) : A.n(v) > b ? A.sub(v, A.c(b)) : zero;
      const dx = past(x, x0, x1);
      const dy = past(y, y0, y1);
      if (!A.n(dx) && !A.n(dy)) continue;
      const L =
        Math.abs(e.E[0]) > Math.abs(e.E[1]) ? (x1 - x0) / 2 : (y1 - y0) / 2;
      const L2 = A.c(L * L);
      const s = A.add(A.mul(dx, dx), A.mul(dy, dy));
      const k = A.div(one, A.add(one, A.div(s, L2)));
      const q = A.c(e.q);
      let gx = zero;
      let gy = zero;
      if (e.B) {
        // F = q v × δB, which does no work
        if (!w || !g) continue;
        const b = A.mul(q, A.mul(A.c(e.B), A.sub(A.mul(k, A.sqrt(k)), one)));
        let vx = zero;
        let vy = zero;
        e.deps.forEach((i, j) => {
          vx = A.add(vx, A.mul(vals[at + 2 + 2 * j], w[i]));
          vy = A.add(vy, A.mul(vals[at + 3 + 2 * j], w[i]));
        });
        gx = A.sub(zero, A.mul(b, vy));
        gy = A.mul(b, vx);
      } else {
        const Ex = A.c(e.E[0]);
        const Ey = A.c(e.E[1]);
        const rx = A.sub(x, A.c((x0 + x1) / 2));
        const ry = A.sub(y, A.c((y0 + y1) / 2));
        const full = A.sub(zero, A.add(A.mul(Ex, rx), A.mul(Ey, ry)));
        const edge = A.add(full, A.add(A.mul(Ex, dx), A.mul(Ey, dy)));
        // dk/ds, twice
        const dk = A.div(A.mul(A.c(-2), A.mul(k, k)), L2);
        U = A.add(U, A.mul(q, A.sub(A.mul(edge, k), full)));
        const slope = (E: T, d: T) =>
          A.mul(
            q,
            A.add(
              A.add(A.mul(A.mul(edge, dk), d), E),
              A.n(d) ? zero : A.sub(zero, A.mul(E, k))
            )
          );
        gx = slope(Ex, dx);
        gy = slope(Ey, dy);
      }
      if (g)
        e.deps.forEach((i, j) => {
          g[i] = A.add(
            g[i],
            A.add(
              A.mul(gx, vals[at + 2 + 2 * j]),
              A.mul(gy, vals[at + 3 + 2 * j])
            )
          );
        });
    }
    return U;
  }
  const edgesF = (
    q: Float64Array,
    w: Float64Array | null,
    g: Float64Array | null
  ) => {
    edgeFn(q, q, p, edgeOut);
    return edgeTerms(FA, edgeOut, w, g as unknown as number[] | null);
  };

  // ---- magnetism of bodies. Outside a round magnet the field is exactly a
  // dipole's. A round body in it is magnetised as in a uniform field, up to its
  // saturation, and a conductor is slowed by the currents a changing field
  // drives round in it. Iron does not magnetise other iron here.
  const body = sys.magnetic;
  const bodyExprs = body.flatMap((b) => {
    const e = sys.pos.get(b.id)!;
    return [...e, ...b.deps.flatMap((i) => e.map((x) => dq(x, sys.coords[i])))];
  });
  const bodyFn = compileMany(sys, bodyExprs, "q,w,p,out", (i) => `out[${i}]`);
  const bodyOut = new Float64Array(bodyExprs.length || 1);
  const bodyAt: number[] = [];
  body.reduce((s, b) => (bodyAt.push(s), s + 2 + 2 * b.deps.length), 0);
  const Gx = new Float64Array(n);
  const Gy = new Float64Array(n);
  // what the field at each body depends on: where it is, and every magnet
  const touched = body.map((b, i) => {
    const all = new Set(b.deps);
    body.forEach((s, j) => {
      if (s.mu && !(j !== i && s.paired && b.paired))
        for (const k of [...s.deps, ...s.ang]) all.add(k);
    });
    return [...all];
  });
  /** what a move of the body whose numbers start at `at` does to the field */
  const move = (
    at: number,
    deps: number[],
    xx: number,
    xy: number,
    yy: number
  ) => {
    const o = bodyOut;
    for (let m = 0; m < deps.length; m++) {
      const dx = o[at + 2 + 2 * m];
      const dy = o[at + 3 + 2 * m];
      Gx[deps[m]] += xx * dx + xy * dy;
      Gy[deps[m]] += xy * dx + yy * dy;
    }
  };
  // which magnets each body feels, and which way each magnet points now
  const feels = body.map((b, i) =>
    body.flatMap((s, j) =>
      j === i || !s.mu || (s.paired && b.paired) ? [] : [j]
    )
  );
  const cosAt = new Float64Array(body.length);
  const sinAt = new Float64Array(body.length);
  const point = (q: Float64Array) => {
    for (let j = 0; j < body.length; j++) {
      const s = body[j];
      if (!s.mu) continue;
      let th = 0;
      for (const k of s.ang) th += q[k];
      cosAt[j] = Math.cos(th);
      sinAt[j] = Math.sin(th);
    }
  };
  let fx = 0;
  let fy = 0;
  /** leaves the field at body i in (fx, fy), and in Gx and Gy how it changes, if that is asked */
  const fieldAt = (i: number, slopes: boolean) => {
    const o = bodyOut;
    const a = bodyAt[i];
    const mine = body[i].deps;
    let bx = 0;
    let by = 0;
    if (slopes) {
      Gx.fill(0);
      Gy.fill(0);
    }
    for (const j of feels[i]) {
      const s = body[j];
      const c = 1e-7 * s.mu;
      const mx = c * cosAt[j];
      const my = c * sinAt[j];
      const b = bodyAt[j];
      const x = o[a] - o[b];
      const y = o[a + 1] - o[b + 1];
      const r2 = x * x + y * y + 1e-8;
      const r3 = r2 * Math.sqrt(r2);
      const u = 3 / (r2 * r3);
      const md = mx * x + my * y;
      bx += u * x * md - mx / r3;
      by += u * y * md - my / r3;
      if (!slopes) continue;
      const k5 = (5 * md) / r2;
      const xx = u * (md + 2 * x * mx - k5 * x * x);
      const xy = u * (x * my + y * mx - k5 * x * y);
      const yy = u * (md + 2 * y * my - k5 * y * y);
      move(a, mine, xx, xy, yy);
      move(b, s.deps, -xx, -xy, -yy);
      const mt = my * x - mx * y; // the moment turned by a right angle: (−m_y, m_x)
      for (const k of s.ang) {
        Gx[k] += -u * x * mt + my / r3;
        Gy[k] += -u * y * mt - mx / r3;
      }
    }
    fx = bx;
    fy = by;
  };
  /** adds the forces to g; returns the energy and the power lost to eddies */
  const bodies = (
    q: Float64Array,
    w: Float64Array | null,
    g: Float64Array | null
  ): [number, number] => {
    let U = 0;
    let lost = 0;
    bodyFn(q, q, p, bodyOut);
    point(q);
    body.forEach((s, i) => {
      if (!s.mu && !s.alpha && !s.eddy) return; // it neither feels a field nor makes one
      fieldAt(i, !!g || !!(s.eddy && w));
      const bx = fx;
      const by = fy;
      const B = Math.hypot(bx, by);
      let full = false;
      if (s.mu) {
        const mx = s.mu * cosAt[i];
        const my = s.mu * sinAt[i];
        U -= (mx * bx + my * by) / 2;
        if (g) {
          for (const k of touched[i]) g[k] -= (mx * Gx[k] + my * Gy[k]) / 2;
          for (const k of s.ang) g[k] -= (mx * by - my * bx) / 2;
        }
      } else if (s.alpha && B > 0) {
        full = Math.abs(s.alpha) * B > s.most;
        const m = full ? s.most : s.alpha * B;
        U -= full ? s.most * B - s.most ** 2 / (2 * s.alpha) : (m * B) / 2;
        if (g)
          for (const k of touched[i])
            g[k] -= (m / B) * (bx * Gx[k] + by * Gy[k]);
      }
      if (!s.eddy || !w) return;
      // seen from the body, which may itself turn
      for (const k of s.ang) {
        Gx[k] += by;
        Gy[k] -= bx;
      }
      let vx = 0;
      let vy = 0;
      for (const k of touched[i]) {
        vx += Gx[k] * w[k];
        vy += Gy[k] * w[k];
      }
      const c = s.eddy * (full ? 1 : s.inside ** 2);
      lost += c * (vx * vx + vy * vy);
      if (g) for (const k of touched[i]) g[k] += c * (vx * Gx[k] + vy * Gy[k]);
    });
    return [U, lost];
  };
  /** the moment of every body now, for drawing */
  const moments = (q: Float64Array) => {
    if (!body.length) return [];
    bodyFn(q, q, p, bodyOut);
    point(q);
    return body.map((s, i) => {
      const at = [bodyOut[bodyAt[i]], bodyOut[bodyAt[i] + 1]];
      if (s.mu)
        return {
          id: s.id,
          r: at,
          m: [s.mu * cosAt[i], s.mu * sinAt[i]],
        };
      fieldAt(i, false);
      const bx = fx;
      const by = fy;
      const B = Math.hypot(bx, by) || 1;
      const m = Math.min(s.most, Math.abs(s.alpha) * B) * Math.sign(s.alpha);
      return { id: s.id, r: at, m: [(m * bx) / B, (m * by) / B], B };
    });
  };

  // ---- ropes: stop positions and their exact q-derivatives, compiled
  const ropeList = sys.opaque
    .filter((o) => o.kind === "rope")
    .map((o) => {
      const R = o.rope!;
      const exprs: Expr[] = R.nodes.flatMap((nd) => [nd.x, nd.y]);
      for (const i of o.deps)
        for (const nd of R.nodes)
          exprs.push(dq(nd.x, sys.coords[i]), dq(nd.y, sys.coords[i]));
      return { o, R, exprs };
    });
  const ropeExprs = ropeList.flatMap((r) => r.exprs);
  const ropeFn = compileMany(sys, ropeExprs, "q,w,p,out", (i) => `out[${i}]`);
  const ropeOut = new Float64Array(ropeExprs.length || 1);
  /**
   * Adds the ropes' generalized forces into g (if given): stiffness
   * EA/L₀·⟨L − L₀⟩₊ and damping c·L̇ while taut, never less than nothing. Returns [U, D].
   */
  function ropeTerms<T>(
    A: Ar<T>,
    vals: T[],
    q: T[] | Float64Array,
    w: T[] | Float64Array | null,
    g: T[] | Float64Array | null,
    draw: RopeDrawing[] | null
  ): [T, T] {
    let U = A.c(0);
    let Dr = A.c(0);
    let off = 0;
    for (const r of ropeList) {
      const m = r.R.nodes.length;
      const nodes: RopeNode<T>[] = r.R.nodes.map((nd, i) => ({
        x: vals[off + 2 * i],
        y: vals[off + 2 * i + 1],
        rho: nd.rho,
        mem: nd,
        gamma: nd.end
          ? nd.angle >= 0
            ? A.add(q[nd.angle] as T, A.c(nd.gamma0))
            : A.c(nd.gamma0)
          : undefined,
      }));
      const pic: RopeDrawing | null = draw
        ? { segs: [], arcs: [], length: 0, tension: 0, pull: [] }
        : null;
      const { L, gx, gy, dGamma } = ropeShape(A, nodes, pic);
      // ∂L/∂q_j through every stop, and through a wound end's disk angle
      const dL: T[] = r.o.deps.map((j, jj) => {
        let s = A.c(0);
        const base = off + 2 * m + jj * 2 * m;
        for (let i = 0; i < m; i++)
          s = A.add(
            s,
            A.add(
              A.mul(gx[i], vals[base + 2 * i]),
              A.mul(gy[i], vals[base + 2 * i + 1])
            )
          );
        if (nodes[m - 1].gamma !== undefined && r.R.nodes[m - 1].angle === j)
          s = A.add(s, dGamma);
        return s;
      });
      const L0 = A.c(r.R.L0);
      // a spring pushes as well, and has a stiffness of its own
      const spring = r.R.k !== undefined;
      const k = spring ? A.c(r.R.k!) : A.div(A.c(r.R.EA), L0);
      const e = A.sub(L, L0);
      let T = A.c(0);
      if (spring || A.n(e) > 0) {
        U = A.add(U, A.mul(A.c(0.5), A.mul(k, A.mul(e, e))));
        T = A.mul(k, e);
        if (w && r.R.c) {
          let Ld = A.c(0);
          r.o.deps.forEach(
            (j, jj) => (Ld = A.add(Ld, A.mul(dL[jj], w[j] as T)))
          );
          const el = T;
          T = A.add(T, A.mul(A.c(r.R.c), Ld));
          // a rope does not push: one that shortens fast only stops pulling
          if (!spring && A.n(T) < 0) T = A.c(0);
          Dr = A.add(Dr, A.mul(A.c(0.5), A.mul(A.sub(T, el), Ld)));
        }
        if (g)
          r.o.deps.forEach((j, jj) => {
            (g as T[])[j] = A.add(g[j] as T, A.mul(T, dL[jj]));
          });
      }
      if (pic && draw) {
        pic.length = A.n(L);
        pic.tension = A.n(T);
        pic.pull = gx.map((x, i) => [-A.n(T) * A.n(x), -A.n(T) * A.n(gy[i])]);
        draw.push(pic);
      }
      off += r.exprs.length;
    }
    return [U, Dr];
  }
  const ropesF = (
    q: Float64Array,
    w: Float64Array | null,
    g: Float64Array | null,
    draw: RopeDrawing[] | null = null
  ): [number, number] => {
    if (!ropeList.length) return [0, 0];
    ropeFn(q, q, p, ropeOut);
    return ropeTerms(
      FA,
      ropeOut as unknown as number[],
      q,
      w,
      g as unknown as number[],
      draw
    );
  };

  // ---- contacts and freed pulleys
  const touch = sys.contacts;
  const { winches } = sys;
  const anyTouch = touch.length + winches.length > 0;
  const touchOf = (s: ContactSpec) => [
    s.dx,
    s.dy,
    ...s.deps.flatMap((i) => [
      dq(s.dx, sys.coords[i]),
      dq(s.dy, sys.coords[i]),
    ]),
  ];
  // Of many bodies nearly every pair is far apart. How far is worked out for all of them at once;
  // the forces, and what they need, only for those that are near (the numbers are the same).
  const places: number[] = [];
  let room = 0;
  for (const s of touch) {
    places.push(room);
    room += 2 + 2 * s.deps.length;
  }
  const touchOut = new Float64Array(room || 1);
  const whereFn = compileMany(
    sys,
    touch.flatMap((s) => [s.dx, s.dy]),
    "q,w,p,out",
    (i) => `out[${places[i >> 1] + (i & 1)}]`
  );
  type Fill = (
    q: Float64Array,
    w: Float64Array,
    p: Float64Array,
    out: Float64Array
  ) => void;
  const fills: Fill[] = [];
  /** the i-th pair's distance and its derivatives, by a function made when it is first near */
  const fill = (i: number, q: Float64Array) =>
    (fills[i] ??= compileMany(
      sys,
      touchOf(touch[i]),
      "q,w,p,out",
      (k) => `out[${places[i] + k}]`
    ))(q, q, p, touchOut);
  interface Pairs {
    list: ContactSpec[];
    at: number[];
    i: number[];
  }
  const none = (): Pairs => ({ list: [], at: [], i: [] });
  const take = (a: Pairs, i: number) => {
    a.list.push(touch[i]);
    a.at.push(places[i]);
    a.i.push(i);
  };
  /** what contactTerms notes for a pair that is far apart */
  const apart = (s: ContactSpec) => {
    // which side of an arc a box is on is only seen when it comes to face it
    s.armed = s.sector ? undefined : true;
    s.sunk = 0;
    s.hit = null;
  };
  // the bars and coils among them, and how long each is
  // and the blocks over a round piece of ground, and how far each is turned
  const longs = touch.filter((s) => s.long ?? s.sector);
  const longOut = new Float64Array(longs.length || 1);
  const longFn = compileMany(
    sys,
    longs.map((s) => s.long ?? s.sector!.turn),
    "q,w,p,out",
    (i) => `out[${i}]`
  );
  const measure = (q: Float64Array) => {
    if (!longs.length) return;
    longFn(q, q, p, longOut);
    longs.forEach((s, i) => {
      if (s.long) s.span = longOut[i];
      else s.tilt = longOut[i];
    });
  };
  const gap = (i: number, tilt = touch[i].tilt) =>
    gapOf(touch[i], touchOut[places[i]], touchOut[places[i] + 1], tilt);
  /** the same at the end of the step, for those over a round piece of ground */
  const sectors = touch.flatMap((s, i) => (s.sector ? [i] : []));
  const tilts = new Float64Array(touch.length);
  const gaps = new Float64Array(touch.length);
  const wasAt = new Float64Array(2 * touch.length);
  /** the pairs that can come near within the step that is being made; null: any instant */
  let awake: Pairs | null = null;
  // What contactTerms does for a pair that is apart is to note the speed it closes at, for the
  // step that brings it together. Two centimetres and four times the way they go in this step
  // are far enough off for that to be a later one.
  const NEAR = 0.02;
  const ahead = new Float64Array(n);
  /**
   * The pairs worth a look for the next few steps. Of a hundred bodies there are five thousand
   * pairs, so all of them are only gone through once in eight steps, with room for the fastest
   * two to go four times as far as they do now; sooner if something has sped up or been moved.
   */
  const scan = {
    left: 0,
    w: 0,
    ids: [] as number[],
    q: new Float64Array(n).fill(NaN),
  };
  /**
   * What lies still on something fixed is left alone until something about it changes. A ball on
   * the floor would ask for the shortest steps there are for as long as it lies there, and all
   * else in the machine would have to take them too.
   */
  // Everything real that rolls gives a little: a thousandth of its weight holds it back, which stops
  // what goes slower than a millimetre a second, or gains no more than that in a quarter of one.
  const REST = 1e-3;
  // What stands on a slope creeps by up to μg/2000 against its friction (rub in contact.ts)
  const CREEP = 5e-3;
  const calm = {
    /** which body, or bodies that hang together, each coordinate is of */
    of: [] as number[],
    /** the bodies that can come to rest so, with their coordinates */
    can: new Map<number, number[]>(),
    /** the one body a contact is of; -1 where two that move meet */
    one: [] as number[],
    time: new Map<number, number>(),
    /** the bodies that stand and do not roll */
    flat: new Set<number>(),
    /** the last of its motion, in J, that went when it was laid to rest */
    lost: 0,
    /** those asleep, with what pulled at them when they went */
    down: new Map<number, Float64Array>(),
    held: [] as number[],
    p: new Float64Array(p.length),
    M: new Float64Array(n * n),
    r: new Float64Array(n),
    ready: false,
  };
  const calmly = () => {
    calm.ready = true;
    const up = Array.from({ length: n }, (_, i) => i);
    const top = (i: number): number => (up[i] === i ? i : (up[i] = top(up[i])));
    for (const k of some) up[top(upIdx[k][0])] = top(upIdx[k][1]);
    sys.coords.forEach((c, i) =>
      sys.coords.forEach((d, j) => {
        if (j < i && c.part === d.part) up[top(i)] = top(j);
      })
    );
    calm.of = up.map((_, i) => top(i));
    calm.one = touch.map((s) => {
      const all = new Set(s.deps.map((i) => calm.of[i]));
      return all.size === 1 ? [...all][0] : -1;
    });
    const never = new Set<number>();
    for (const s of dry) for (const i of [s.i, ...s.minus]) never.add(top(i));
    for (const i of sys.locked) never.add(top(i));
    for (const s of winches)
      sys.coords.forEach((c, i) => c.part === s.part && never.add(top(i)));
    for (const b of new Set(calm.one))
      if (touch.every((s, i) => calm.one[i] !== b || (s.flat && s.mu > 0)))
        calm.flat.add(b);
    for (const b of new Set(calm.one))
      if (b >= 0 && !never.has(b))
        calm.can.set(
          b,
          calm.of.flatMap((c, i) => (c === b ? [i] : []))
        );
  };
  /** what pulls at everything, but for contacts */
  const pulls = (q: Float64Array, w: Float64Array) => {
    const was = quiet.on;
    quiet.on = true;
    dyn(q, w, calm.M, calm.r);
    quiet.on = was;
    return calm.r;
  };
  const wake = (q: Float64Array, w: Float64Array, h: number) => {
    awake = null;
    calm.held = [];
    if (!touch.length) return;
    if (!calm.ready) calmly();
    if (touch.length < 4 && !calm.can.size) return;
    let look = false;
    let top = 0;
    let moved = false;
    for (let i = 0; i < n; i++) {
      top = Math.max(top, Math.abs(w[i]));
      if (scan.q[i] !== q[i]) moved = true;
      ahead[i] = q[i] + h * w[i];
    }
    if (sectors.length) {
      measure(ahead);
      for (const i of sectors) tilts[i] = touch[i].tilt!;
    }
    measure(q);
    if (moved || !(h <= scan.left) || top > 2 * scan.w + 0.1) {
      look = true;
      scan.left = 8 * h;
      scan.w = top;
      whereFn(q, q, p, touchOut);
      for (let i = 0; i < touch.length; i++) {
        gaps[i] = gap(i);
        wasAt[2 * i] = touchOut[places[i]];
        wasAt[2 * i + 1] = touchOut[places[i] + 1];
      }
      whereFn(ahead, ahead, p, touchOut);
      let far = 0;
      for (let i = 0; i < touch.length; i++) {
        const x = touchOut[places[i]] - wasAt[2 * i];
        const y = touchOut[places[i] + 1] - wasAt[2 * i + 1];
        if (!touch[i].sector) far = Math.max(far, x * x + y * y);
      }
      // seen from a block that turns, the middle of an arc many metres wide goes round fast: how far
      // it goes on the page counts, and how far the block's own corners do
      for (const i of sectors) {
        const { tilt, box } = touch[i];
        const [c, s] = [Math.cos(tilt!), Math.sin(tilt!)];
        const [c2, s2] = [Math.cos(tilts[i]), Math.sin(tilts[i])];
        const [x, y] = [wasAt[2 * i], wasAt[2 * i + 1]];
        const [x2, y2] = [touchOut[places[i]], touchOut[places[i] + 1]];
        const d =
          Math.hypot(c2 * x2 - s2 * y2 - c * x + s * y, s2 * x2 + c2 * y2 - s * x - c * y) + // prettier-ignore
          Math.abs(tilts[i] - tilt!) * Math.hypot(...box!);
        far = Math.max(far, d * d);
      }
      const reach = 2 * NEAR + 8 * 4 * Math.sqrt(far);
      scan.ids = [];
      for (let i = 0; i < touch.length; i++)
        if (gaps[i] > reach) apart(touch[i]);
        else scan.ids.push(i);
    }
    scan.left -= h;
    const now = none();
    const met = new Set<number>(); // near something that moves
    const on = new Set<number>(); // near something that does not
    if (look && calm.down.size) {
      const r = pulls(q, w);
      const other = p.some((x, i) => x !== calm.p[i]);
      for (const [b, r0] of calm.down)
        if (
          other ||
          calm.can
            .get(b)!
            .some(
              (i, k) =>
                scan.q[i] !== q[i] ||
                !(Math.abs(r[i] - r0[k]) <= 1e-4 * Math.abs(r0[k]) + 1e-7)
            )
        )
          calm.down.delete(b);
    }
    for (const b of calm.down.keys())
      if (calm.can.get(b)!.some((i) => w[i] !== 0)) calm.down.delete(b);
    for (const i of scan.ids) {
      if (calm.down.has(calm.one[i])) continue;
      fill(i, q);
      gaps[i] = gap(i);
      fill(i, ahead);
      const then = touch[i].sector ? gap(i, tilts[i]) : gap(i);
      if (gaps[i] > NEAR + 4 * Math.abs(then - gaps[i])) apart(touch[i]);
      else {
        take(now, i);
        if (calm.one[i] >= 0) on.add(calm.one[i]);
        else for (const j of touch[i].deps) met.add(calm.of[j]);
      }
    }
    for (const b of met)
      if (calm.down.delete(b))
        for (const i of scan.ids)
          if (calm.one[i] === b) {
            fill(i, q);
            take(now, i);
          }
    for (const [b, mine] of calm.can) {
      if (calm.down.has(b)) continue;
      let fast = 0;
      // (a turn, by the rim of something ten centimetres in size)
      for (const i of mine)
        fast = Math.max(fast, Math.abs(w[i]) * (sys.coords[i].angle ? 0.1 : 1));
      const slow = calm.flat.has(b) ? CREEP : REST;
      if (!on.has(b) || met.has(b) || fast > slow) {
        calm.time.set(b, 0);
        continue;
      }
      const t = (calm.time.get(b) ?? 0) + h;
      calm.time.set(b, t);
      if (t < 0.25) continue;
      const r = pulls(q, w);
      for (const i of mine)
        for (const j of mine)
          calm.lost += (calm.M[i * n + j] * w[i] * w[j]) / 2;
      calm.p.set(p);
      calm.down.set(
        b,
        Float64Array.from(mine, (i) => r[i])
      );
      calm.time.set(b, 0);
      for (const i of mine) w[i] = 0;
      for (let k = now.i.length - 1; k >= 0; k--)
        if (calm.one[now.i[k]] === b)
          for (const l of [now.list, now.at, now.i]) l.splice(k, 1);
    }
    for (const b of calm.down.keys()) calm.held.push(...calm.can.get(b)!);
    awake = now;
  };
  /** the pairs near one another about q, when no step is being made */
  const about = { q: new Float64Array(n).fill(NaN), pairs: none() };
  const around = (q: Float64Array) => {
    let same = true;
    for (let i = 0; same && i < n; i++)
      same = Math.abs(q[i] - about.q[i]) <= 1e-4;
    if (same) return about.pairs;
    about.q.set(q);
    about.pairs = none();
    measure(q);
    whereFn(q, q, p, touchOut);
    for (let i = 0; i < touch.length; i++)
      if (gap(i) > 0.05) apart(touch[i]);
      else take(about.pairs, i);
    return about.pairs;
  };
  function touchTerms<T>(
    A: Ar<T>,
    [U, lost]: [T, T],
    q: ArrayLike<T>,
    w: ArrayLike<T> | null,
    g: T[] | null
  ): [T, T] {
    for (const s of winches) {
      const [u, l] = winchTerms(A, s, q, w, g, null);
      U = A.add(U, u);
      lost = A.add(lost, l);
    }
    return [U, lost];
  }
  // ---- dry friction and air
  const anyResist = sys.air.length > 0;
  const { dry } = sys;
  const mode: (number | undefined)[] = dry.map(() => undefined); // 0 holds, ±1 slides that way
  const loadAt = dry.map(() => 0);
  const loadExprs = dry.flatMap((s, k) => {
    loadAt[k] = k ? loadAt[k - 1] + (dry[k - 1].load ? n + 1 : 0) : 0;
    return s.load ? [s.load.rest, ...s.load.row] : [];
  });
  const loadFn = compileMany(sys, loadExprs, "q,w,p,out", (i) => `out[${i}]`);
  const loadOut = new Float64Array(loadExprs.length || 1);
  const loadsOf = <T>(vals: ArrayLike<T>): T[][] =>
    dry.map((s, k) =>
      s.load ? Array.from({ length: n + 1 }, (_, j) => vals[loadAt[k] + j]) : []
    );
  const airExprs = sys.air.flatMap((s) =>
    s.deps.flatMap((i) => [dq(s.dx, sys.coords[i]), dq(s.dy, sys.coords[i])])
  );
  const airFn = compileMany(sys, airExprs, "q,w,p,out", (i) => `out[${i}]`);
  const airOut = new Float64Array(airExprs.length || 1);
  const resistF = (
    q: Float64Array,
    w: Float64Array,
    g: Float64Array | null
  ) => {
    airFn(q, q, p, airOut);
    const r = g as unknown as number[] | null;
    return airTerms(FA, sys.air, airOut, w, r);
  };
  /** what touchF found last with its forces, while a step is being made */
  const held = {
    may: false,
    on: false,
    q: new Float64Array(n),
    w: new Float64Array(n),
    g: new Float64Array(n),
    U: 0,
    lost: 0,
  };
  const touchF = (
    q: Float64Array,
    w: Float64Array | null,
    g: Float64Array | null
  ) => {
    // Within a step the same instant is asked for up to four times: the end of one substep is the
    // start of the next, and each wants the forces and the power lost.
    if (held.on && w) {
      let same = true;
      for (let i = 0; same && i < n; i++)
        same = held.q[i] === q[i] && held.w[i] === w[i];
      if (same) {
        if (g) for (let i = 0; i < n; i++) g[i] += held.g[i];
        return [held.U, held.lost] as [number, number];
      }
    }
    const to = g;
    if (g) {
      held.on = false;
      g = held.g.fill(0);
    }
    const r = g as unknown as number[] | null;
    measure(q);
    let hit: [number, number] = [0, 0];
    if (impact.fast && !awake) {
      whereFn(q, q, p, touchOut);
      contactNumbers(touch, touchOut, w, g, places, (i) => fill(i, q));
      hit = [pressed.U, pressed.lost];
    } else if (touch.length) {
      const near = awake ?? around(q);
      if (near.list.length) {
        for (const i of near.i) fill(i, q);
        contactNumbers(near.list, touchOut, w, g, near.at);
        hit = [pressed.U, pressed.lost];
      }
    }
    const all = touchTerms(FA, hit, q, w, r);
    if (to && w) {
      for (let i = 0; i < n; i++) to[i] += held.g[i];
      held.q.set(q);
      held.w.set(w);
      [held.U, held.lost] = all;
      held.on = held.may;
    }
    return all;
  };

  /** the energy of what is pressed together: 0 while nothing touches */
  const touchPress = (q: Float64Array) => {
    const near = around(q);
    for (const i of near.i) fill(i, q);
    contactNumbers(near.list, touchOut, null, null, near.at);
    return pressed.U;
  };

  // ---- mechanics
  const upper: Expr[] = [];
  const upIdx: [number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      upper.push(sys.M[i][j]);
      upIdx.push([i, j]);
    }
  // machines that do not hang together have only zeros between them: those are not worked out
  const some = upper.flatMap((e, k) => (termsOf(e).length ? [k] : []));
  const dynFn = compileMany(
    sys,
    [...some.map((k) => upper[k]), ...sys.rest],
    "q,w,p,M,r",
    (i) => {
      if (i >= some.length) return `r[${i - some.length}]`;
      const [a, b] = upIdx[some[i]];
      return `M[${a * n + b}]=M[${b * n + a}]`;
    }
  );
  const triangles = triangular(
    n,
    some.map((k) => upIdx[k]),
    dry.length > 0
  );
  const E = addExpr(sys.T, sys.V);
  // Σ Q_i q̇_i, built as one expression so it shares the harmonics
  const pin = addExpr(
    ...sys.force.map((f, i) => mulExpr(f, sym(sys.coords[i].w)))
  );
  // the same without the energy, which a step has no use for
  const lossFn = compileMany(
    sys,
    [sys.D, pin],
    "q,w,p,out",
    (i) => `out[${i + 1}]`
  );
  const auxFn = compileMany(
    sys,
    [E, sys.D, pin],
    "q,w,p,out",
    (i) => `out[${i}]`
  );
  let shareFn: ReturnType<typeof compileMany> | null = null; // made when it is first asked for
  const shareOut = new Float64Array(2 * sys.shares.length);
  const shares = (q: Float64Array, w: Float64Array) => {
    shareFn ??= compileMany(
      sys,
      sys.shares.flatMap((s) => [s.T, s.V]),
      "q,w,p,out",
      (i) => `out[${i}]`
    );
    shareFn(q, w, p, shareOut);
    return shareOut;
  };
  const forceFn = compileMany(sys, sys.force, "q,w,p,out", (i) => `out[${i}]`);

  const M = new Float64Array(n * n);
  const rest = new Float64Array(n);
  const L = new Float64Array(n * n);

  // supplies ε(t) = ε cos(2πft): the clock sets their value before each stage
  const drives = sys.drives.map((d) => ({
    ...d,
    i: sys.params.findIndex((pp) => pp.key === d.key),
  }));
  const clock = { t: 0 };
  const setTime = (t: number) => {
    for (const d of drives) p[d.i] = d.amp * Math.cos(2 * Math.PI * d.f * t);
  };
  const ddSetTime = (t: DD) => {
    for (const d of drives)
      pdd[d.i] = D.mul(
        D.fromDecimal(d.amp),
        D.sincos(D.mul(D.mulN(D.mul(D.PI, t), 2), D.fromDecimal(d.f)))[1]
      );
  };
  /** an open switch: no current, so that row of M q̈ = −rest becomes q̈ = 0 */
  const lock = (
    M: Float64Array,
    r: Float64Array,
    which: number[] = sys.locked
  ) => {
    for (const i of which) {
      for (let j = 0; j < n; j++) M[i * n + j] = M[j * n + i] = i === j ? 1 : 0;
      r[i] = 0;
    }
  };

  /**
   * What a circuit's motor or generator adds to one coordinate: a torque held
   * for a step (its mean current times K), its rotor's inertia, its friction.
   */
  const ext = {
    on: false,
    stuck: false, // no acceleration could be found: something that moves has no mass
    f: new Float64Array(n),
    m: new Float64Array(n),
    b: new Float64Array(n),
  };
  /**
   * Hands that hold bodies while time runs: a spring and a damper from the place each was taken at to
   * the pointer, as stiff as that body's own weight in motion needs to follow in a thirtieth of a second.
   */
  interface Hand {
    on: string | number;
    fn: (...a: never[]) => void;
    out: Float64Array;
    deps: number[];
    to: number[];
    k: number;
    c: number;
  }
  let hands: Hand[] = [];
  /** list: a body [id] taken at its middle, or a coordinate [index], and where it is to go */
  const hold = (
    list: { on: string | number; to: number[] }[],
    q: Float64Array,
    w: Float64Array
  ) => {
    hands = [];
    if (!list.length) return hands;
    const MM = new Float64Array(n * n || 1);
    const r = new Float64Array(n || 1);
    dyn(q, w, MM, r);
    for (const { on, to } of list) {
      const at = typeof on === "number" ? [sym(sys.coords[on].q)] : [...(sys.pos.get(on) ?? [])]; // prettier-ignore
      const deps = sys.coords
        .map((_, i) => i)
        .filter(
          (i) =>
            !sys.locked.includes(i) &&
            at.some((x) => dq(x, sys.coords[i]).terms.length)
        );
      if (!deps.length) continue;
      const exprs = [
        ...at,
        ...deps.flatMap((i) => at.map((x) => dq(x, sys.coords[i]))),
      ];
      const h: Hand = {
        on,
        fn: compileMany(sys, exprs, "q,w,p,out", (i) => `out[${i}]`) as Hand["fn"], // prettier-ignore
        out: new Float64Array(exprs.length),
        deps,
        to,
        k: 0,
        c: 0,
      };
      (h.fn as unknown as (...a: Float64Array[]) => void)(q, w, p, h.out);
      // how easily it can be moved along each axis: J M⁻¹ Jᵀ
      let ease = 0;
      at.forEach((_, a) => {
        const J = new Float64Array(n);
        const z = new Float64Array(n);
        deps.forEach((i, j) => (J[i] = -h.out[at.length * (1 + j) + a]));
        if (gaussian(MM.slice(), J, z, n))
          ease = Math.max(ease, -z.reduce((s, v, i) => s + v * J[i], 0));
      });
      if (!(ease > 0)) continue;
      h.k = (30 * 30) / ease;
      h.c = (2 * 30) / ease;
      hands.push(h);
    }
    return hands;
  };
  /** adds what the hands do to r, as −Q; gives their power */
  const handle = (
    q: Float64Array,
    w: Float64Array,
    r: Float64Array | null,
    tell?: (h: Hand, a: number, F: number) => void
  ) => {
    let power = 0;
    for (const h of hands) {
      const m = h.to.length;
      (h.fn as unknown as (...a: Float64Array[]) => void)(q, w, p, h.out);
      const far = Math.hypot(...h.to.map((x, a) => x - h.out[a]));
      const near = far > 0.2 ? 0.2 / far : 1;
      for (let a = 0; a < m; a++) {
        let v = 0;
        h.deps.forEach((i, j) => (v += h.out[m * (1 + j) + a] * w[i]));
        // a hand does not pull harder than its spring would at 20 cm, however far the pointer runs ahead
        const F = h.k * (h.to[a] - h.out[a]) * near - h.c * v;
        power += F * v;
        tell?.(h, a, F);
        if (r) h.deps.forEach((i, j) => (r[i] -= h.out[m * (1 + j) + a] * F));
      }
    }
    return power;
  };
  const quiet = { on: false, touch: false };
  const dyn = (
    q: Float64Array,
    w: Float64Array,
    MM: Float64Array,
    r: Float64Array
  ) => {
    MM.fill(0);
    dynFn(q, w, p, MM, r);
    if (ext.on)
      for (let i = 0; i < n; i++) {
        MM[i * n + i] += ext.m[i];
        r[i] += ext.b[i] * w[i] - ext.f[i];
      }
    if (mags.length) magnets(q, r);
    if (edges.length) edgesF(q, w, r);
    if (hands.length) handle(q, w, r);
    if (body.length) bodies(q, w, r);
    if (ropeList.length && !quiet.on) ropesF(q, w, r);
    if (anyTouch && !quiet.on && !quiet.touch) touchF(q, w, r);
    if (anyResist) resistF(q, w, r);
  };
  // M z = −b with the M last factored: by its triangle, or whole where that could not be had
  let whole = false;
  const solveFor = (b: Float64Array, z: Float64Array) => {
    if (whole) return gaussian(M, b, z, n);
    for (const t of triangles) t.solve(M, b, z, L);
    return true;
  };
  const accel = (q: Float64Array, w: Float64Array, z: Float64Array) => {
    dyn(q, w, M, rest);
    if (sys.locked.length) lock(M, rest);
    if (awake && calm.held.length) lock(M, rest, calm.held);
    whole = false;
    for (const t of triangles)
      if (!t.both(M, rest, z, L)) {
        whole = true;
        if (!gaussian(M, rest, z, n)) return !(ext.stuck = true);
        break;
      }
    if (dry.length && !quiet.on) rub(q, w, z);
    return true;
  };

  // ---- dry friction: every surface holds or slides, and says so for a whole step
  /** what the surfaces did at the state last asked for */
  const rubbed = {
    q: new Float64Array(n).fill(NaN),
    w: new Float64Array(n),
    F: [] as [number, number, number][],
    mode: [] as (number | undefined)[],
    z: new Float64Array(n),
  };
  const ways = dry.map((s) => {
    const a = new Float64Array(n); // −a, as solveFor takes the negative
    a[s.i] -= s.reach;
    for (const j of s.minus) a[j] += s.reach * (s.share ?? 1);
    for (const i of sys.locked) a[i] = 0;
    return a;
  });
  const swept = dry.map(() => new Float64Array(n));
  const modeOf = (k: number, w: Float64Array) =>
    mode[k] ?? restOr(slip(FA, dry[k], w), 1e-7);
  const restOr = (v: number, still: number) =>
    Math.abs(v) <= still ? 0 : Math.sign(v);
  const dryScratch = dryRoom(dry.length);
  const modes = new Float64Array(dry.length);
  const rub = (q: Float64Array, w: Float64Array, z: Float64Array) => {
    dry.forEach((_, k) => solveFor(ways[k], swept[k]));
    loadFn(q, w, p, loadOut);
    for (let k = 0; k < dry.length; k++) modes[k] = modeOf(k, w);
    rubbed.F = dryNumbers(dry, modes, loadOut, loadAt, swept, z, w, dryScratch);
    rubbed.q.set(q);
    rubbed.w.set(w);
    rubbed.z.set(z);
    rubbed.mode = mode.slice();
  };
  /** the power friction takes: worked out with the accelerations, as the load hangs on them */
  const rubLoss = (q: Float64Array, w: Float64Array) => {
    if (!dry.length) return 0;
    let same = true;
    for (let i = 0; same && i < n; i++)
      same = rubbed.q[i] === q[i] && rubbed.w[i] === w[i];
    if (!same || mode.some((m, k) => m !== rubbed.mode[k]))
      accel(q, w, scratch);
    return rubbed.F.reduce(
      (s, [F], k) => s + (modeOf(k, w) ? F * slip(FA, dry[k], w) : 0),
      0
    );
  };
  const scratch = new Float64Array(n);
  /** which surfaces hold and which slide, from how things move and what is asked of them */
  const settle = (q: Float64Array, w: Float64Array) => {
    dry.forEach((s, k) => {
      const v = slip(FA, s, w);
      const m = mode[k];
      // a kick sets it going; what is left of a speed below that is nothing
      if (m === undefined) mode[k] = restOr(v, 1e-7);
      else if (m === 0 || m * v < -1e-5) mode[k] = restOr(v, 1e-5);
    });
    const tried = new Set<number>();
    for (let go = 0; go < 2 * dry.length + 2; go++) {
      if (!accel(q, w, scratch)) return;
      let worst = -1;
      let over = 1e-10;
      rubbed.F.forEach(([F, most], k) => {
        if (mode[k] || !(Math.abs(F) - most > over * (most + 1e-9))) return;
        over = (Math.abs(F) - most) / (most + 1e-9);
        worst = k;
      });
      if (worst >= 0) {
        mode[worst] = Math.sign(rubbed.F[worst][0]);
        continue;
      }
      // let go and pushed back at once: it holds after all
      const back = dry.findIndex(
        (s, k) =>
          mode[k] &&
          !tried.has(k) &&
          Math.abs(slip(FA, s, w)) < 1e-9 &&
          mode[k] * slip(FA, s, scratch) < -1e-9
      );
      if (back < 0) return;
      tried.add(back);
      mode[back] = 0;
    }
  };
  /** the speed of one surface on the other made nothing, by the side that slides */
  const stop = (k: number, w: Float64Array) => {
    const s = dry[k];
    w[s.i] -= slip(FA, s, w) / s.reach;
  };
  /**
   * A step in which surfaces may stop or let go. Which of them hold is fixed while a step is made,
   * so that the forces are smooth in it; the instant one comes to rest is looked for, and the step
   * is cut there.
   */
  const was = { q: new Float64Array(n), w: new Float64Array(n) };
  const glide = (
    q: Float64Array,
    w: Float64Array,
    h: number
  ): [number, number] => {
    if (!dry.length) return step(q, w, h);
    let left = h;
    let gain = 0;
    let lost = 0;
    for (let cut = 0; left > 1e-9 * h; cut++) {
      settle(q, w);
      mode.forEach((m, k) => m === 0 && stop(k, w));
      const t0 = clock.t;
      was.q.set(q);
      was.w.set(w);
      const again = (d: number) => {
        q.set(was.q);
        w.set(was.w);
        clock.t = t0;
        return step(q, w, d);
      };
      let [a, b] = step(q, w, left);
      let first = -1;
      let when = left;
      dry.forEach((s, k) => {
        const m = mode[k];
        if (!m) return;
        const v0 = m * slip(FA, s, was.w);
        const v1 = m * slip(FA, s, w);
        if (v1 >= 0) return;
        const at = v0 > 0 ? (left * v0) / (v0 - v1) : 0;
        if (first < 0 || at < when) {
          first = k;
          when = at;
        }
      });
      if (first < 0 || cut > 40) return [gain + a, lost + b];
      const s = dry[first];
      const m = mode[first]!;
      const speed = () => m * slip(FA, s, w);
      let lo = 0;
      let hi = left;
      let flo = m * slip(FA, s, was.w);
      let fhi = speed();
      if (flo > 1e-9) {
        // false position, with Illinois's cure for an end that never moves
        for (let i = 0; i < 40; i++) {
          when = (lo * fhi - hi * flo) / (fhi - flo);
          [a, b] = again(when);
          const f = speed();
          if (Math.abs(f) < 1e-12 || hi - lo < 1e-15) break;
          if (f > 0) {
            lo = when;
            flo = f;
            fhi /= 2;
          } else {
            hi = when;
            fhi = f;
            flo /= 2;
          }
        }
        stop(first, w);
        mode[first] = 0;
        gain += a;
        lost += b;
        left -= when;
      } else {
        // it was at rest already
        q.set(was.q);
        w.set(was.w);
        clock.t = t0;
        stop(first, w);
        mode[first] = 0;
        // held for a little, whatever is asked of it: so that this comes to an end
        const d = Math.min(left, h / 16);
        [a, b] = step(q, w, d);
        gain += a;
        lost += b;
        left -= d;
      }
    }
    return [gain, lost];
  };
  const auxOut = new Float64Array(3);
  const aux = (
    q: Float64Array,
    w: Float64Array,
    out: Float64Array,
    energy = true
  ) => {
    if (energy) auxFn(q, w, p, out);
    else lossFn(q, w, p, out);
    if (ext.on)
      for (let i = 0; i < n; i++) {
        out[0] += (ext.m[i] * w[i] * w[i]) / 2;
        out[1] += (ext.b[i] * w[i] * w[i]) / 2;
        out[2] += ext.f[i] * w[i];
      }
    if (hands.length) out[2] += handle(q, w, null);
    if (energy && mags.length) out[0] += magnets(q, null);
    if (energy && edges.length) out[0] += edgesF(q, null, null);
    if (body.length) {
      const [U, lost] = bodies(q, w, null);
      out[0] += U;
      out[1] += lost / 2;
    }
    if (ropeList.length) {
      const [U, Dr] = ropesF(q, w, null);
      out[0] += U;
      out[1] += Dr;
    }
    if (anyTouch) {
      const [U, lost] = touchF(q, w, null);
      out[0] += U;
      out[1] += lost / 2;
    }
    if (anyResist) {
      const [heat, wind] = resistF(q, w, null);
      out[1] += heat / 2;
      out[2] += wind;
    }
    if (dry.length) out[1] += rubLoss(q, w) / 2;
  };

  // RK4 scratch
  const q0 = new Float64Array(n);
  const k1q = new Float64Array(n);
  const k1w = new Float64Array(n);
  const k2q = new Float64Array(n);
  const k2w = new Float64Array(n);
  const k3q = new Float64Array(n);
  const k3w = new Float64Array(n);
  const k4w = new Float64Array(n);
  const tq = new Float64Array(n);
  const tw = new Float64Array(n);
  /** a hit lasts some milliseconds: 34 560 steps a second while one is near */
  const rk4 = (
    q: Float64Array,
    w: Float64Array,
    h: number
  ): [number, number] => {
    impact.left = 0;
    if (!anyTouch) return glide(q, w, h);
    // (in a heap the hits are many and the books still close to a ten-thousandth with 8)
    // In seconds, not in shares of the step: a large machine takes 960 steps a second, and the
    // hits in it are as short as in any other.
    const k = Math.max(
      1,
      Math.ceil(
        2880 *
          h *
          (impact.near ? (touch.length > 60 ? 8 : 12) : impact.firm ? 4 : 0) -
          1e-6
      )
    );
    impact.near = impact.firm = false;
    impact.h = h;
    let gain = 0;
    let loss = 0;
    calm.lost = 0;
    impact.fast = false;
    for (let i = 0; i < n; i++) if (Math.abs(w[i]) > 60) impact.fast = true;
    if (impact.fast) {
      impact.most = Infinity;
      touchF(q, w, null); // how far is it to the next surface
    }
    // a body that fast is followed from afar
    if (!impact.fast) wake(q, w, h);
    else scan.left = 0; // and who is near is looked up anew once it has slowed down
    held.on = false;
    held.may = true;
    if (impact.most === Infinity)
      for (let i = 0; i < k; i++) {
        const [a, b] = glide(q, w, h / k);
        gain += a;
        loss += b;
      }
    else {
      let left = h;
      for (let i = 0; left > 1e-9 * h && i < 4e3; i++) {
        const d = Math.min(left, h / k, impact.most);
        impact.most = Infinity;
        const [a, b] = glide(q, w, d);
        gain += a;
        loss += b;
        left -= d;
      }
      if (left > 1e-9 * h) impact.left = left;
    }
    awake = null;
    scan.q.set(q);
    impact.fast = false;
    held.may = held.on = false;
    return [gain, loss + calm.lost];
  };
  // what the last step ended on. Contact, rope and friction forces can hold a
  // state of their own, so systems with those work it out anew
  const smooth = !anyTouch && !anyResist && !dry.length && !ropeList.length;
  const end = {
    t: NaN,
    pin: 0,
    loss: 0,
    q: new Float64Array(n),
    w: new Float64Array(n),
    k: new Float64Array(n),
    p: new Float64Array(p.length),
  };
  const known = (q: Float64Array, w: Float64Array, t: number) => {
    if (end.t !== t || ext.on || hands.length || sys.locked.length)
      return false;
    for (let i = 0; i < n; i++)
      if (end.q[i] !== q[i] || end.w[i] !== w[i]) return false;
    for (let i = 0; i < p.length; i++) if (end.p[i] !== p[i]) return false;
    return true;
  };
  const step = (
    q: Float64Array,
    w: Float64Array,
    h: number
  ): [number, number] => {
    const t0 = clock.t;
    setTime(t0);
    // a step ends by working out what the next one starts with. Where nothing
    // has been moved or changed since, it is taken over as it is
    const again = smooth && known(q, w, t0);
    q0.set(q);
    k1q.set(w);
    if (again) k1w.set(end.k);
    else {
      accel(q, w, k1w);
      aux(q, w, auxOut, false);
      end.pin = auxOut[2];
      end.loss = 2 * auxOut[1];
    }
    const pin1 = end.pin;
    const loss1 = end.loss;
    for (let i = 0; i < n; i++) {
      tq[i] = q[i] + (h / 2) * w[i];
      tw[i] = w[i] + (h / 2) * k1w[i];
    }
    k2q.set(tw);
    setTime(t0 + h / 2);
    accel(tq, tw, k2w);
    for (let i = 0; i < n; i++) {
      tq[i] = q[i] + (h / 2) * k2q[i];
      tw[i] = w[i] + (h / 2) * k2w[i];
    }
    k3q.set(tw);
    accel(tq, tw, k3w);
    for (let i = 0; i < n; i++) {
      tq[i] = q[i] + h * k3q[i];
      tw[i] = w[i] + h * k3w[i];
    }
    clock.t = t0 + h;
    setTime(clock.t);
    accel(tq, tw, k4w);
    for (let i = 0; i < n; i++) {
      q[i] += (h / 6) * (k1q[i] + 2 * k2q[i] + 2 * k3q[i] + tw[i]);
      w[i] += (h / 6) * (k1w[i] + 2 * k2w[i] + 2 * k3w[i] + k4w[i]);
    }
    // work in and work lost by Simpson's rule: the state halfway comes from the
    // cubic through both ends, so the energy balance is as sharp as the motion
    accel(q, w, k4w);
    aux(q, w, auxOut, false);
    const pin2 = auxOut[2];
    const loss2 = 2 * auxOut[1];
    end.t = NaN;
    if (smooth && !ext.on && !hands.length && !sys.locked.length) {
      end.t = clock.t;
      end.q.set(q);
      end.w.set(w);
      end.p.set(p);
      end.k.set(k4w);
    }
    end.pin = pin2;
    end.loss = loss2;
    for (let i = 0; i < n; i++) {
      tq[i] = (q0[i] + q[i]) / 2 + (h / 8) * (k1q[i] - w[i]);
      tw[i] = (k1q[i] + w[i]) / 2 + (h / 8) * (k1w[i] - k4w[i]);
    }
    setTime(t0 + h / 2);
    aux(tq, tw, auxOut, false);
    setTime(clock.t);
    return [
      (h / 6) * (pin1 + 4 * auxOut[2] + pin2),
      (h / 6) * (loss1 + 8 * auxOut[1] + loss2),
    ];
  };

  // ---- double-double
  // each made when it is first asked for: a page that only plays never does
  const later = (make: () => (q: DD[], w: DD[]) => DD[]) => {
    let f: ReturnType<typeof make> | null = null;
    return (q: DD[], w: DD[]) => (f ??= make())(q, w);
  };
  const ddDynFn = later(() =>
    ddMany(sys, [...upper, ...sys.rest, ...sys.force], pdd)
  );
  const ddAuxFn = later(() => ddMany(sys, [E, sys.D, pin], pdd));
  const ddMagFn = later(() => ddMany(sys, magExprs, pdd));
  const ddEdgeFn = later(() => ddMany(sys, edgeExprs, pdd));
  const ddRopeFn = later(() => ddMany(sys, ropeExprs, pdd));
  const ropesD = (q: DD[], w: DD[] | null, g: DD[] | null): [DD, DD] => {
    if (!ropeList.length) return [D.ZERO, D.ZERO];
    return ropeTerms(DA, ddRopeFn(q, q), q, w, g, null);
  };
  const ddTouchFn = later(() => ddMany(sys, touch.flatMap(touchOf), pdd));
  const ddAirFn = later(() => ddMany(sys, airExprs, pdd));
  const resistD = (q: DD[], w: DD[], g: DD[] | null) =>
    airTerms(DA, sys.air, ddAirFn(q, q), w, g);
  const ddLoadFn = later(() => ddMany(sys, loadExprs, pdd));
  const ddRub = (q: DD[], w: DD[], z: DD[], solve: (b: DD[]) => DD[]) =>
    dryForces(
      DA,
      dry,
      dry.map((_, k) => mode[k] ?? 0),
      loadsOf(loadExprs.length ? ddLoadFn(q, w) : []),
      ways.map((a) => solve(Array.from(a, (x): DD => [-x, 0]))),
      z,
      w
    );
  const ddDry: DryPrecise = {
    any: dry.length > 0,
    settle,
    act: (q, w, z, solve) =>
      ddRub(q, w, z, solve).reduce(
        (s, [F], k) => (mode[k] ? D.add(s, D.mul(F, slip(DA, dry[k], w))) : s),
        D.ZERO
      ),
    room: (q, w, z, solve) =>
      ddRub(q, w, z, solve).map(([F, most], k) =>
        mode[k] ? D.mulN(slip(DA, dry[k], w), mode[k]) : D.sub(most, D.abs(F))
      ),
    turn(k, w) {
      if (!mode[k]) {
        // it lets go the way it was being pushed
        mode[k] = Math.sign(rubbed.F[k][0]) || 1;
        return;
      }
      mode[k] = 0;
      const s = dry[k];
      w[s.i] = s.minus.reduce(
        (v, j) => D.add(v, D.mul(D.fromDecimal(s.share ?? 1), w[j])),
        D.ZERO
      );
    },
  };
  const touchD = (q: DD[], w: DD[] | null, g: DD[] | null) => {
    measure(Float64Array.from(q, (x) => x[0]));
    return touchTerms(
      DA,
      contactTerms(DA, touch, touch.length ? ddTouchFn(q, q) : [], w, g),
      q,
      w,
      g
    );
  };
  const magKD = mags.map((m) =>
    D.mul(
      D.mul(
        m.o.kind === "coulomb" ? D.fromDecimal(KE) : D.frac(1, 1e7),
        D.fromDecimal(m.o.mu[0])
      ),
      D.fromDecimal(m.o.mu[1])
    )
  );
  const ddMagnets = (q: DD[], g: DD[] | null): DD =>
    mags.length ? pairTerms(DA, ddMagFn(q, q), magKD, q, g) : D.ZERO;
  const ddEdges = (q: DD[], w: DD[] | null, g: DD[] | null): DD =>
    edges.length ? edgeTerms(DA, ddEdgeFn(q, q), w, g) : D.ZERO;
  const ddDyn = (q: DD[], w: DD[]) => {
    const out = ddDynFn(q, w);
    const MM: DD[][] = Array.from({ length: n }, () => new Array(n));
    upIdx.forEach(([i, j], k) => (MM[i][j] = MM[j][i] = out[k]));
    const r = out.slice(upper.length, upper.length + n);
    const force = out.slice(upper.length + n);
    if (mags.length) ddMagnets(q, r);
    if (edges.length) ddEdges(q, w, r);
    if (ropeList.length) ropesD(q, w, r);
    if (anyTouch) touchD(q, w, r);
    if (anyResist) resistD(q, w, r);
    for (const i of sys.locked) {
      for (let j = 0; j < n; j++)
        MM[i][j] = MM[j][i] = i === j ? D.ONE : D.ZERO;
      r[i] = D.ZERO;
    }
    return { M: MM, rest: r, force };
  };
  const ddAux = (q: DD[], w: DD[]) => {
    const [EE, DDv, P] = ddAuxFn(q, w);
    let [Ur, Dr] = ropesD(q, w, null);
    if (anyTouch) {
      const [U, lost] = touchD(q, w, null);
      Ur = D.add(Ur, U);
      Dr = D.add(Dr, D.mulN(lost, 0.5));
    }
    let put = P;
    if (anyResist) {
      const [heat, wind] = resistD(q, w, null);
      Dr = D.add(Dr, D.mulN(heat, 0.5));
      put = D.add(put, wind);
    }
    return {
      E: D.add(
        D.add(mags.length ? D.add(EE, ddMagnets(q, null)) : EE, Ur),
        ddEdges(q, null, null)
      ),
      D: D.add(DDv, Dr),
      pin: put,
    };
  };
  // ∂rest/∂q at q̇ = 0, exactly for the normal form; magnets by Richardson
  let jacFn: ((q: DD[], w: DD[]) => DD[]) | null = null;
  const ddRestJac = (q: DD[]) => {
    if (!jacFn)
      jacFn = ddMany(
        sys,
        sys.rest.flatMap((r) => sys.coords.map((c) => dq(r, c))),
        pdd
      );
    const W = q.map(() => D.ZERO);
    const flat = jacFn(q, W);
    const J = Array.from({ length: n }, (_, i) => flat.slice(i * n, i * n + n));
    if (mags.length || edges.length || ropeList.length || anyTouch) {
      const grad = (qq: DD[]) => {
        const g = qq.map(() => D.ZERO);
        if (mags.length) ddMagnets(qq, g);
        if (edges.length) ddEdges(qq, null, g);
        if (ropeList.length) ropesD(qq, null, g);
        if (anyTouch) touchD(qq, null, g);
        return g;
      };
      const deps = new Set(
        [
          ...mags.flatMap((m) => [...m.o.deps, ...m.o.angA, ...m.o.angB]),
          ...edges.flatMap((e) => e.deps),
          ...ropeList.flatMap((r) => r.o.deps),
          ...touch.flatMap((s) => s.deps),
          ...winches.flatMap((s) => [s.xa, s.ya, s.xb, s.yb, s.th]),
        ].filter((i) => i >= 0)
      );
      for (const j of deps) {
        // Richardson on central differences: h, h/2, h/4 → error h⁶
        const cd = (h: number) => {
          const a = q.slice();
          const b = q.slice();
          a[j] = D.add(a[j], [h, 0]);
          b[j] = D.sub(b[j], [h, 0]);
          const ga = grad(a);
          const gb = grad(b);
          return ga.map((v, i) => D.div(D.sub(v, gb[i]), [2 * h, 0]));
        };
        const h = 1e-4;
        const A = cd(h);
        const B = cd(h / 2);
        const C = cd(h / 4);
        for (let i = 0; i < n; i++) {
          const R1 = D.div(D.sub(D.mulN(B[i], 4), A[i]), [3, 0]);
          const R2 = D.div(D.sub(D.mulN(C[i], 4), B[i]), [3, 0]);
          const R = D.div(D.sub(D.mulN(R2, 16), R1), [15, 0]);
          J[i][j] = D.add(J[i][j], R);
        }
      }
    }
    return J;
  };

  return {
    n,
    np: p.length,
    dyn,
    aux,
    forces: (q, w, out) => forceFn(q, w, p, out),
    magnetU: (q) => magnets(q, null),
    moments,
    ropes: (q, w) => {
      const out: RopeDrawing[] = [];
      ropesF(q, w, null, out);
      return out;
    },
    winches: (q, w) =>
      winches.map((s) => {
        const v = {} as WinchView;
        winchTerms(FA, s, q, w, null, v);
        return v;
      }),
    shares,
    accel(q, w, z) {
      if (dry.length) settle(q, w);
      return accel(q, w, z);
    },
    rubs(q, w) {
      if (!dry.length) return [];
      settle(q, w);
      accel(q, w, scratch);
      return dry.map((s, k) => ({
        part: s.part,
        F: rubbed.F[k][0],
        most: rubbed.F[k][1],
        N: s.load ? rubbed.F[k][2] : NaN,
        holds: !mode[k],
      }));
    },
    slides(q, w) {
      // to look must change nothing: the next step finds all as the last one left it
      const out: ReturnType<Program["slides"]> = [];
      const { near: close, firm, most } = impact;
      const { U, lost } = pressed;
      if (touch.length) {
        pressed.told = (s, _x, _y, fx, fy, W) => {
          const F = Math.hypot(fx, fy);
          if (F > 0 && W > 0)
            out.push({ part: s.part, on: s.way?.on ?? s.other, v: W / F, W });
        };
        const near = around(q);
        for (const i of near.i) fill(i, q);
        contactNumbers(near.list, touchOut, w, null, near.at);
        pressed.told = null;
      }
      if (dry.length) {
        const was = mode.slice();
        settle(q, w);
        accel(q, w, scratch);
        dry.forEach((s, k) => {
          const v = Math.abs(slip(FA, s, w));
          const W = Math.abs(rubbed.F[k][0]) * v;
          if (mode[k] && W > 0) out.push({ part: s.part, v, W });
        });
        was.forEach((m, k) => (mode[k] = m));
      }
      Object.assign(impact, { near: close, firm, most });
      Object.assign(pressed, { U, lost });
      return out;
    },
    loosen() {
      mode.fill(undefined);
      for (const r of ropeList) for (const nd of r.R.nodes) nd.turn = nd.wrap;
    },
    pushes(q, w) {
      const out: ReturnType<Program["pushes"]> = [];
      if (touch.length) {
        pressed.told = (s, x, y, fx, fy) => {
          const { way = {} } = s;
          const id = way.id ?? s.part;
          const a =
            (way.turn ?? []).reduce((t, i) => t + q[i], 0) +
            ((way.quarter ?? 0) * Math.PI) / 2;
          const [si, co] = [Math.sin(a), Math.cos(a)];
          const k = way.sign ?? 1;
          for (const [kind, X, Y] of [
            ["touch", x, y],
            ["grip", fx, fy],
          ] as const) {
            if (!X && !Y) continue;
            const F: [number, number] = [
              k * (co * X - si * Y),
              k * (si * X + co * Y),
            ];
            out.push({ id, kind, with: way.on ?? s.other, F });
            if (way.on)
              out.push({ id: way.on, kind, with: id, F: [-F[0], -F[1]] });
          }
        };
        const near = around(q);
        for (const i of near.i) fill(i, q);
        contactNumbers(near.list, touchOut, w, null, near.at);
        pressed.told = null;
      }
      if (sys.air.length) {
        airFn(q, q, p, airOut);
        let at = 0;
        for (const s of sys.air) {
          let vx = 0;
          let vy = 0;
          s.deps.forEach((j, k) => {
            vx += airOut[at + 2 * k] * w[j];
            vy += airOut[at + 2 * k + 1] * w[j];
          });
          at += 2 * s.deps.length;
          vx -= s.wind + (s.gust?.[0] ?? 0);
          vy -= s.gust?.[1] ?? 0;
          const c = (s.share ?? 1) * (s.lin + s.quad * Math.hypot(vx, vy));
          out.push({ id: s.part, kind: "air", F: [-c * vx, -c * vy] });
        }
      }
      return out;
    },
    rk4,
    p,
    pdd,
    sys,
    touching: (q) => touch.length > 0 && touchPress(q) > 0,
    clock,
    ext,
    hold,
    grips(q, w) {
      if (!hands.length) return [];
      const out = hands.map((h) => ({ on: h.on, F: h.to.map(() => 0) }));
      handle(q, w, null, (h, a, F) => (out[hands.indexOf(h)].F[a] = F));
      return out;
    },
    setTime,
    quiet,
    smooth,
    ddSetTime,
    ddDyn,
    ddAux,
    ddDry,
    ddRestJac,
  };
}

/** M z = −b for some of the coordinates, which do not hang together with the others */
interface Triangle {
  /** factors M and solves; false where a pivot is not positive */
  both: (
    M: Float64Array,
    b: Float64Array,
    z: Float64Array,
    L: Float64Array
  ) => boolean;
  /** solves again with what was factored last */
  solve: (
    M: Float64Array,
    b: Float64Array,
    z: Float64Array,
    L: Float64Array
  ) => void;
}

/**
 * Which places of a machine's mass matrix are nothing never changes, so M = L D Lᵀ and the two
 * triangular solves are written out once, without loops, indices or the zeros. `places` are the
 * places (i ≤ j) of M that are not always nothing; `keep` stores L for `solve`.
 */
export function triangular(
  n: number,
  places: [number, number][],
  keep: boolean
): Triangle[] {
  const near = Array.from({ length: n }, () => new Set<number>());
  for (const [a, b] of places) {
    near[a].add(b);
    near[b].add(a);
  }
  const seen = new Set<number>();
  const out: Triangle[] = [];
  let made: string[][] = [];
  let long = 0;
  const args = ["M", "b", "z", "L"];
  const flush = () => {
    if (!made.length) return;
    const [both, solve] = [0, 1].map((k) =>
      made.map((m) => `{${m[k]}}`).join("\n")
    );
    out.push({
      both: new Function(...args, `${both}\nreturn true;`) as Triangle["both"],
      solve: new Function(...args, solve) as Triangle["solve"],
    });
    made = [];
    long = 0;
  };
  for (let i = 0; i < n; i++) {
    if (seen.has(i)) continue;
    const mine = [i];
    seen.add(i);
    for (const a of mine)
      for (const b of near[a])
        if (!seen.has(b)) {
          seen.add(b);
          mine.push(b);
        }
    mine.sort((a, b) => a - b);
    // past this a browser takes longer to make it fast than it saves
    if (mine.length > WRITTEN) {
      out.push(looped(n, mine));
      continue;
    }
    const code = writtenOut(n, mine, near, keep);
    if (long && long + code[0].length > 6000) flush();
    made.push(code);
    long += code[0].length;
  }
  flush();
  return out;
}
/** the most coordinates of one machine whose triangle is written out */
const WRITTEN = 24;

function writtenOut(
  n: number,
  of: number[],
  near: Set<number>[],
  keep: boolean
): string[] {
  const m = of.length;
  // the places of L that can be other than nothing: those of M, and what the elimination fills
  const full = of.map((a) => of.map((b) => near[a].has(b)));
  for (let k = 0; k < m; k++)
    for (let i = k + 1; i < m; i++)
      if (full[i][k])
        for (let j = k + 1; j < i; j++) if (full[j][k]) full[i][j] = true;
  const factor: string[] = [];
  for (let i = 0; i < m; i++) {
    // u = l d is what the rows below need, so that each row is divided by once
    for (let j = 0; j < i; j++) {
      if (!full[i][j]) continue;
      let sum = near[of[i]].has(of[j]) ? `M[${of[i] * n + of[j]}]` : "0";
      for (let k = 0; k < j; k++)
        if (full[i][k] && full[j][k]) sum += `-u${i}_${k}*l${j}_${k}`;
      factor.push(`const u${i}_${j}=${sum},l${i}_${j}=u${i}_${j}*d${j};`);
      if (keep) factor.push(`L[${of[i] * n + of[j]}]=l${i}_${j};`);
    }
    let sum = `M[${of[i] * n + of[i]}]`;
    for (let k = 0; k < i; k++) if (full[i][k]) sum += `-u${i}_${k}*l${i}_${k}`;
    factor.push(
      `const p${i}=${sum};if(!(p${i}>0))return false;const d${i}=1/p${i};`
    );
    if (keep) factor.push(`L[${of[i] * n + of[i]}]=d${i};`);
  }
  const back = (
    l: (i: number, j: number) => string,
    d: (i: number) => string
  ) => {
    const lines: string[] = [];
    for (let i = 0; i < m; i++) {
      let sum = `-b[${of[i]}]`;
      for (let k = 0; k < i; k++) if (full[i][k]) sum += `-${l(i, k)}*y${k}`;
      lines.push(`const y${i}=${sum};`);
    }
    for (let i = m - 1; i >= 0; i--) {
      let sum = `y${i}*${d(i)}`;
      for (let k = i + 1; k < m; k++)
        if (full[k][i]) sum += `-${l(k, i)}*x${k}`;
      lines.push(`const x${i}=${sum};z[${of[i]}]=x${i};`);
    }
    return lines;
  };
  return [
    [
      ...factor,
      ...back(
        (i, j) => `l${i}_${j}`,
        (i) => `d${i}`
      ),
    ].join(""),
    back(
      (i, j) => `L[${of[i] * n + of[j]}]`,
      (i) => `L[${of[i] * n + of[i]}]`
    ).join(""),
  ];
}

/** the same by loops, for a machine of very many coordinates */
function looped(n: number, of: number[]): Triangle {
  const m = of.length;
  const y = new Float64Array(m);
  const solve: Triangle["solve"] = (_M, b, z, L) => {
    for (let i = 0; i < m; i++) {
      let s = -b[of[i]];
      for (let k = 0; k < i; k++) s -= L[of[i] * n + of[k]] * y[k];
      y[i] = s / L[of[i] * n + of[i]];
    }
    for (let i = m - 1; i >= 0; i--) {
      const s = (y[i] /= L[of[i] * n + of[i]]);
      for (let k = 0; k < i; k++) y[k] -= L[of[i] * n + of[k]] * s;
      z[of[i]] = s;
    }
  };
  return {
    solve,
    both(M, b, z, L) {
      for (let i = 0; i < m; i++)
        for (let j = 0; j <= i; j++) {
          let s = M[of[i] * n + of[j]];
          for (let k = 0; k < j; k++)
            s -= L[of[i] * n + of[k]] * L[of[j] * n + of[k]];
          if (i > j) L[of[i] * n + of[j]] = s / L[of[j] * n + of[j]];
          else if (s > 0) L[of[i] * n + of[i]] = Math.sqrt(s);
          else return false;
        }
      solve(M, b, z, L);
      return true;
    },
  };
}

function gaussian(
  M: Float64Array,
  rest: Float64Array,
  z: Float64Array,
  n: number
) {
  const A = Array.from({ length: n }, (_, i) =>
    Array.from(M.subarray(i * n, i * n + n))
  );
  const b = Array.from(rest, (v) => -v);
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++)
      if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    if (Math.abs(A[piv][i]) < 1e-14) {
      z.fill(0);
      return false;
    }
    [A[i], A[piv]] = [A[piv], A[i]];
    [b[i], b[piv]] = [b[piv], b[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * z[c];
    z[i] = s / A[i][i];
  }
  return true;
}

// ---------------------------------------------------------------- precise mode

export const ddCholeskySolve = (A: DD[][], b: DD[]): DD[] | null =>
  ddFactor(A)?.(b) ?? null;
/** A x = b for as many b as are asked, from one Cholesky factor; null: A is not positive */
function ddFactor(A: DD[][]): ((b: DD[]) => DD[]) | null {
  const n = A.length;
  const L: DD[][] = Array.from({ length: n }, () => new Array(n).fill(D.ZERO));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s = D.sub(s, D.mul(L[i][k], L[j][k]));
      if (i === j) {
        if (!(s[0] > 0)) return null;
        L[i][i] = D.sqrt(s);
      } else L[i][j] = D.div(s, L[j][j]);
    }
  return (b) => {
    const y: DD[] = new Array(n);
    for (let i = 0; i < n; i++) {
      let s = b[i];
      for (let k = 0; k < i; k++) s = D.sub(s, D.mul(L[i][k], y[k]));
      y[i] = D.div(s, L[i][i]);
    }
    const x: DD[] = new Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = y[i];
      for (let k = i + 1; k < n; k++) s = D.sub(s, D.mul(L[k][i], x[k]));
      x[i] = D.div(s, L[i][i]);
    }
    return x;
  };
}

/** y = [q, q̇, work in, work lost]; y' in double-double. */
function ddField(P: Program) {
  const { n } = P;
  return (y: DD[]): DD[] => {
    const q = y.slice(0, n);
    const w = y.slice(n, 2 * n);
    // [q, w, work in, work lost, t]: the clock is a state, so a supply that
    // alternates is exact inside the extrapolation too
    if (y.length > 2 * n + 2) P.ddSetTime(y[2 * n + 2]);
    const { M, rest } = P.ddDyn(q, w);
    const solve = ddFactor(M);
    const z = solve?.(rest.map(D.neg));
    // no acceleration can be named here: saying "zero" would be a made-up answer
    if (!z)
      throw new Error(
        "some coordinate has no mass to move here, so its acceleration has no value. Give the part some mass."
      );
    const { D: Dv, pin } = P.ddAux(q, w);
    let lost = D.mulN(Dv, 2);
    if (P.ddDry.any) lost = D.add(lost, P.ddDry.act(q, w, z, solve!));
    const out = [...w, ...z, pin, lost];
    if (y.length > 2 * n + 2) out.push(D.ONE);
    return out;
  };
}

/**
 * Gragg–Bulirsch–Stoer: modified-midpoint steps of 2, 4, 6, … substeps,
 * extrapolated to zero step size (Hairer, Nørsett & Wanner, ODE I §II.9).
 * Each column of the tableau gains two orders, so 32 digits is reachable
 * without thousands of tiny steps.
 */
export function ddGBS(
  P: Program,
  y0: DD[],
  T: number,
  tol: number,
  onProgress?: (t: number) => void,
  H0 = 0.02
): { y: DD[]; steps: number; evals: number } {
  const f = ddField(P);
  // a fixed column count with a classic step-size law: the harmonic
  // sequence amplifies roundoff as columns grow, so 8 columns (order 16)
  // is the sweet spot for 32-digit arithmetic
  const seq = [2, 4, 6, 8, 10, 12, 14, 16];
  const K = seq.length - 1;
  let y = y0.slice();
  // time is kept in double-double too: a float64 clock alone would stop
  // ~1e-16 s early or late and cost the last digits of every coordinate
  let t: DD = D.ZERO;
  const TT: DD = [T, 0];
  let H = Math.min(H0, T);
  let steps = 0;
  let evals = 0;
  const m = y.length;
  /** one large step from y, and how far its two best columns are apart */
  const large = (Hdd: DD) => {
    const tab: DD[][][] = [];
    const f0 = f(y);
    evals++;
    for (let k = 0; k <= K; k++) {
      const nk = seq[k];
      const h: DD = D.div(Hdd, [nk, 0]);
      let zPrev = y.slice();
      let zCur = y.map((v, i) => D.add(v, D.mul(h, f0[i])));
      for (let j = 1; j < nk; j++) {
        const fz = f(zCur);
        evals++;
        const zNext = zPrev.map((v, i) => D.add(v, D.mulN(D.mul(h, fz[i]), 2)));
        zPrev = zCur;
        zCur = zNext;
      }
      const fe = f(zCur);
      evals++;
      const row: DD[][] = [
        zCur.map((v, i) =>
          D.mulN(D.add(D.add(v, zPrev[i]), D.mul(h, fe[i])), 0.5)
        ),
      ];
      for (let j = 1; j <= k; j++) {
        const ratio = (seq[k] / seq[k - j]) ** 2 - 1;
        const above = tab[k - 1][j - 1];
        row.push(
          row[j - 1].map((v, i) =>
            D.add(v, D.div(D.sub(v, above[i]), [ratio, 0]))
          )
        );
      }
      tab.push(row);
    }
    const a = tab[K][K];
    const b = tab[K][K - 1];
    let err = 0;
    for (let i = 0; i < m; i++) {
      const scale = Math.max(1, Math.abs(a[i][0]));
      err = Math.max(err, Math.abs(D.toNumber(D.sub(a[i], b[i]))) / scale);
    }
    return { a, err };
  };
  // ---- dry friction: the surfaces that hold and those that slide
  const { n } = P;
  const dry = P.ddDry;
  const parted = (y: DD[]) => [y.slice(0, n), y.slice(n, 2 * n)] as const;
  const room = (y: DD[]) => {
    const [q, w] = parted(y);
    const { M, rest } = P.ddDyn(q, w);
    const solve = ddFactor(M)!;
    return dry.room(q, w, solve(rest.map(D.neg)), solve);
  };
  const settle = () => {
    const [q, w] = parted(y);
    dry.settle(
      Float64Array.from(q, D.toNumber),
      Float64Array.from(w, D.toNumber)
    );
  };
  if (dry.any) {
    P.loosen();
    settle();
  }
  /** the step at which the first surface stops or lets go, if one does before Hdd: [step, state, which] */
  const corner = (Hdd: DD, end: DD[]): [DD, DD[], number] | null => {
    const r0 = room(y).map(D.toNumber);
    const r1 = room(end).map(D.toNumber);
    let k = -1;
    let soonest = Infinity;
    r1.forEach((v, i) => {
      const at = Math.max(0, r0[i]) / (Math.max(0, r0[i]) - v);
      if (v < -1e-24 && at < soonest) [k, soonest] = [i, at];
    });
    if (k < 0) return null;
    let lo: DD = D.ZERO;
    let hi = Hdd;
    let flo = room(y)[k];
    let fhi = room(end)[k];
    let at = Hdd;
    let s = end;
    if (!(flo[0] > 1e-24)) return null; // it starts there: what settle chose stands
    for (let i = 0; i < 60; i++) {
      at = D.div(D.sub(D.mul(lo, fhi), D.mul(hi, flo)), D.sub(fhi, flo));
      s = large(at).a;
      const v = room(s)[k];
      if (Math.abs(v[0]) < 1e-27 || D.sub(hi, lo)[0] < 1e-29) break;
      if (v[0] > 0) {
        lo = at;
        flo = v;
        fhi = D.mulN(fhi, 0.5);
      } else {
        hi = at;
        fhi = v;
        flo = D.mulN(flo, 0.5);
      }
    }
    return [at, s, k];
  };
  while (D.sub(TT, t)[0] > 0) {
    const left = D.sub(TT, t);
    const last = H >= D.toNumber(left);
    const Hdd: DD = last ? left : [H, 0];
    const { a, err } = large(Hdd);
    const grow = Math.min(
      2,
      Math.max(
        0.2,
        0.85 * Math.pow(tol / Math.max(err, 1e-300), 1 / (2 * K + 1))
      )
    );
    if (err <= tol) {
      const cut = dry.any && corner(Hdd, a);
      if (cut) {
        y = cut[1];
        const w = y.slice(n, 2 * n);
        dry.turn(cut[2], w);
        w.forEach((v, i) => (y[n + i] = v));
        t = D.add(t, cut[0]);
        steps++;
        settle();
        continue;
      }
      y = a;
      t = last ? TT : D.add(t, Hdd);
      steps++;
    }
    H = D.toNumber(Hdd) * grow;
    if (onProgress) onProgress(D.toNumber(t));
    if (H < 1e-9)
      throw new Error(
        `at ${D.toNumber(t).toFixed(4)} s something is hit or lets go. The force has a corner there, and no method this precise can step across one. Run a shorter time to end just before it.`
      );
  }
  return { y, steps, evals };
}

/** Rest state by Newton in double-double, started from a float64 one. */
export function ddRest(
  P: Program,
  q0: Float64Array
): { q: DD[]; residual: number } | null {
  const { n } = P;
  let q: DD[] = Array.from(q0, (v) => [v, 0] as DD);
  const W = q.map(() => D.ZERO);
  let residual = Infinity;
  for (let it = 0; it < 12; it++) {
    const r = P.ddDyn(q, W).rest;
    residual = Math.max(...r.map((v) => Math.abs(D.toNumber(v))));
    if (residual < 1e-30) break;
    const J = P.ddRestJac(q);
    // least squares with a whisper of regularization: free coordinates stay put
    const JtJ: DD[][] = Array.from({ length: n }, (_, a) =>
      Array.from({ length: n }, (_, b) => {
        let s: DD = a === b ? [1e-40, 0] : D.ZERO;
        for (let i = 0; i < n; i++) s = D.add(s, D.mul(J[i][a], J[i][b]));
        return s;
      })
    );
    const Jtr = Array.from({ length: n }, (_, a) => {
      let s: DD = D.ZERO;
      for (let i = 0; i < n; i++) s = D.sub(s, D.mul(J[i][a], r[i]));
      return s;
    });
    const step = ddCholeskySolve(JtJ, Jtr);
    if (!step) return null;
    q = q.map((v, i) => D.add(v, step[i]));
  }
  return residual < 1e-24 ? { q, residual } : null;
}

/** ω² of M⁻¹K at a rest state, in double-double (Cholesky + Jacobi). */
export function ddModes(P: Program, q: DD[]): DD[] | null {
  const { n } = P;
  const W = q.map(() => D.ZERO);
  const { M } = P.ddDyn(q, W);
  const K = P.ddRestJac(q);
  const L: DD[][] = Array.from({ length: n }, () => new Array(n).fill(D.ZERO));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = M[i][j];
      for (let k = 0; k < j; k++) s = D.sub(s, D.mul(L[i][k], L[j][k]));
      if (i === j) {
        if (!(s[0] > 0)) return null;
        L[i][i] = D.sqrt(s);
      } else L[i][j] = D.div(s, L[j][j]);
    }
  const Li: DD[][] = Array.from({ length: n }, () => new Array(n).fill(D.ZERO));
  for (let c = 0; c < n; c++)
    for (let i = 0; i < n; i++) {
      let s: DD = i === c ? D.ONE : D.ZERO;
      for (let k = 0; k < i; k++) s = D.sub(s, D.mul(L[i][k], Li[k][c]));
      Li[i][c] = D.div(s, L[i][i]);
    }
  const mm = (A: DD[][], B: DD[][]) =>
    A.map((row) =>
      B[0].map((_, j) =>
        row.reduce((s, v, k) => D.add(s, D.mul(v, B[k][j])), D.ZERO)
      )
    );
  const LiT = Li[0].map((_, j) => Li.map((row) => row[j]));
  const S = mm(mm(Li, K), LiT);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++)
      S[i][j] = S[j][i] = D.mulN(D.add(S[i][j], S[j][i]), 0.5);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) off += S[i][j][0] ** 2;
    if (off < 1e-64) break;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        if (Math.abs(S[a][b][0]) < 1e-40) continue;
        const th = D.div(D.sub(S[b][b], S[a][a]), D.mulN(S[a][b], 2));
        const t = D.div(
          [Math.sign(th[0] || 1), 0],
          D.add(D.abs(th), D.sqrt(D.add(D.mul(th, th), D.ONE)))
        );
        const c = D.div(D.ONE, D.sqrt(D.add(D.mul(t, t), D.ONE)));
        const s = D.mul(t, c);
        for (let k = 0; k < n; k++) {
          const x = S[k][a];
          const y = S[k][b];
          S[k][a] = D.sub(D.mul(c, x), D.mul(s, y));
          S[k][b] = D.add(D.mul(s, x), D.mul(c, y));
        }
        for (let k = 0; k < n; k++) {
          const x = S[a][k];
          const y = S[b][k];
          S[a][k] = D.sub(D.mul(c, x), D.mul(s, y));
          S[b][k] = D.add(D.mul(s, x), D.mul(c, y));
        }
      }
  }
  return S.map((row, i) => row[i]).sort((x, y) => D.toNumber(D.sub(x, y)));
}
