/**
 * A machine as rows that run in plain Desmos, with nothing installed: whoever opens the graph can press
 * play. What the engine works out is written there as definitions, and one action makes a step in time.
 */
import {
  d,
  halfSize,
  latex,
  solve,
  type Expr,
  type Part,
  type System,
} from "./engine";
import type { Board } from "./circuit";
import { circuitStep } from "./circuit-rows";
import { frameRows, type FrameSheet } from "./frame-rows";
import type { DrySpec } from "./contact";
import { program, type Program } from "./program";

export interface Running {
  sys: System;
  program: Program;
  q: Float64Array;
  w: Float64Array;
  /** those to be drawn */
  parts: readonly Part[];
  /** names the graph has already */
  taken?: Iterable<string>;
  frame?: FrameSheet;
  circuit?: {
    board: Board;
    /** what its parts go by: a letter and a number */
    names: ReadonlyMap<string, readonly [string, number]>;
    /** its symbols and wires: lines, [x₁, y₁, x₂, y₂], and rings, [x, y, r] */
    lines: readonly number[][];
    rings: readonly number[][];
  };
}
export interface DesmosRows {
  /** seconds in one step */
  h: number;
  /** in the order they are read; the last one is the action that steps */
  list: string[];
  /** the name of each quantity of the equations, in the rows */
  names: Map<string, string>;
}
/** what rows cannot hold, in words; empty where they hold it all but the hits */
export function beyondDesmos(S: System): string[] {
  const out: string[] = [];
  if (S.opaque.some((o) => o.rope && o.rope.k === undefined))
    out.push("a rope that can go slack: its length runs round wheels");
  if (S.winches.length) out.push("a rope that has come off its pulley");
  if (
    blocksOf(S).some((at) => S.dry.filter((s) => at.includes(s.i)).length > 1)
  )
    out.push(
      "dry friction at two places of one machine: which of them holds has to be found by trial"
    );
  if (S.magnetic.length)
    out.push("iron or loose magnets that are magnetised as they move");
  return out;
}
/** the coordinates that hang together through the mass matrix */
function blocksOf({ M }: System): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  M.forEach((_, i) => {
    if (seen.has(i)) return;
    const at = [i];
    seen.add(i);
    for (const a of at)
      M.forEach((_, j) => {
        if (seen.has(j) || (M[a][j].isZero() && M[j][a].isZero())) return;
        seen.add(j);
        at.push(j);
      });
    out.push(at);
  });
  return out;
}

/** adds a definition under a name of its own, and says which */
type Row = (letter: string, below: string, text: string) => string;

const number = (v: number) => {
  const s = String(v);
  const k = s.indexOf("e");
  return k < 0 ? s : `${s.slice(0, k)}\\cdot10^{${+s.slice(k + 1)}}`;
};
/**
 * The largest rate in the motion about here, 1/s: the spectral radius ρ of its linear part, as the
 * limit of ‖Jᵏ‖^{1/k} (Gelfand). A swing at ω counts ω, a damping c/m counts c/m.
 */
function fastest(P: Program, qs: Float64Array, ws: Float64Array) {
  const n = qs.length;
  const z = [new Float64Array(n), new Float64Array(n)];
  const y = [...qs, ...ws];
  let J = y.map(() => new Float64Array(2 * n));
  for (let j = 0; j < 2 * n; j++) {
    const h = 1e-5 * Math.max(1, Math.abs(y[j]));
    for (const k of [0, 1]) {
      const x = Float64Array.from(y);
      x[j] += k ? h : -h;
      P.accel(x.subarray(0, n), x.subarray(n), z[k]);
    }
    for (let i = 0; i < n; i++) {
      J[i][j] = j === n + i ? 1 : 0;
      J[n + i][j] = (z[1][i] - z[0][i]) / (2 * h);
    }
  }
  let log = 0; // of what has been divided out
  const K = 7;
  for (let k = 0; k <= K; k++) {
    const size = Math.max(...J.map((r) => Math.hypot(...r)));
    if (!(size > 0)) return 0;
    log += Math.log(size) / 2 ** k;
    if (k === K) break;
    J = J.map((r) => r.map((x) => x / size));
    J = J.map((r) => {
      const o = new Float64Array(2 * n);
      r.forEach((x, m) => {
        if (x) for (let j = 0; j < 2 * n; j++) o[j] += x * J[m][j];
      });
      return o;
    });
  }
  return Math.exp(log);
}
/** what the other side of a hinge turns by, before its velocity */
const byGear = (s: DrySpec) =>
  s.share === undefined ? "" : `\\left(${number(s.share)}\\right)\\cdot `;
/** an expression as a number, with `at` for the letters in it */
const valueOf = (e: Expr, at: ReadonlyMap<string, number>) =>
  e.terms.reduce((sum, t) => {
    let x = t.c[0] / t.c[1];
    for (const k in t.m) x *= at.get(k)! ** t.m[k];
    if (t.k !== "1") {
      let a = 0;
      for (const k in t.f) a += t.f[k] * at.get(k)!;
      x *= t.k === "c" ? Math.cos(a) : Math.sin(a);
    }
    return sum + x;
  }, 0);
/** one figure, rounded down: 0.0013 → 0.001 */
const plain1 = (x: number) => {
  const e = 10 ** Math.floor(Math.log10(x));
  return +(Math.floor(x / e) * e).toPrecision(1);
};
/**
 * Rows for Desmos: the values, where everything is now, the accelerations solved for one after
 * another (elimination, as by hand: the mass matrix is symmetric and never singular), and a step
 * in time to press. Desmos has no dots over letters, so the velocity of θ₁ is written v_{θ1}.
 *
 * The step uses the acceleration now and the one before it, b, so its error falls with h² and not
 * with h:  v → v + ½h(3a − b),  q → q + hv + ⅙h²(4a − b).
 * Dry friction is an impulse in each step: never more than hμN, and it stops a slip but does not turn it.
 */
export function desmosRows({
  sys: S,
  program: run,
  q: qs,
  w: ws,
  parts,
  taken: others = [],
  circuit,
  frame,
}: Running): DesmosRows | null {
  const n = S.coords.length;
  const taken = new Set<string>(others);
  const names = new Map<string, string>();
  /** a name that Desmos takes: one letter, then letters and digits below it */
  const fresh = (letter: string, below = "") => {
    let s = below ? `${letter}_{${below}}` : letter;
    for (let k = 2; taken.has(s); k++) s = `${letter}_{${below}n${k}}`;
    taken.add(s);
    return s;
  };
  const GREEK: Record<string, string> = {
    varepsilon: "epsilon",
    varphi: "phi",
  };
  const parse = (key: string): [string, string] => {
    const m = /^(\\?[a-zA-Z]+)(?:_\{(.*)\})?$/.exec(key)!;
    const head = m[1].replace("\\", "");
    const word = GREEK[head] ?? head;
    return [
      word === "ell" ? "l" : word.length > 1 ? `\\${word}` : word,
      (m[2] ?? "").replace(/[^a-zA-Z0-9]/g, ""),
    ];
  };
  for (const p of S.params) names.set(p.key, fresh(...parse(p.key)));
  for (const c of [...S.coords, ...S.geared])
    names.set(c.q, fresh(...parse(c.q)));
  S.coords.forEach((c) => {
    const [a, b] = parse(c.q);
    const below = `${a.replace("\\", "")}${b}`;
    names.set(c.w, fresh("v", below));
    names.set(c.z, fresh("a", below));
  });
  const keys = [...names.keys()]
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/[\\{}^$.*+?()[\]|]/g, "\\$&"));
  const any = new RegExp(`(${keys.join("|")})|\\\\[a-zA-Z]+|.`, "g");
  // Desmos reads sin θv² as sin(θv²): each angle gets its brackets
  const bare = new RegExp(`(\\\\(?:sin|cos)) (${keys.join("|")})`, "g");
  const seen = new Set<string>();
  /** LaTeX with the sheet's names, in the names of the rows */
  const named = (text: string) =>
    text
      .replace(bare, "$1\\left($2\\right)")
      .replace(any, (s: string, key?: string) => {
        if (!key) return s;
        seen.add(key);
        return names.get(key)!;
      });
  const say = (e: Expr) => named(latex(e, S.printer));
  const work: string[] = [];
  const row: Row = (letter, below, text) => {
    const s = fresh(letter, below);
    work.push(`${s}=${text}`);
    return s;
  };
  // the angles of the gears that others turn
  for (const g of S.geared) work.push(`${names.get(g.q)}=${say(g.law)}`);
  const A = S.M.map((r, i) =>
    r.map((e, j) =>
      j < i || e.isZero() ? null : row("A", `${i + 1}k${j + 1}`, say(e))
    )
  );
  const more = acting(S, row, say, named);
  const f = S.rest.map((e, i) =>
    e.isZero() && !more[i].length
      ? null
      : row(
          "F",
          `${i + 1}`,
          `${e.isZero() ? "" : `-\\left(${say(e)}\\right)`}${more[i].join("")}`
        )
  );
  // an open switch: no current, now or later
  for (const i of S.locked) {
    for (let j = 0; j < n; j++) if (j > i) A[i][j] = null;
    for (let j = 0; j < i; j++) A[j][i] = null;
    A[i][i] = "1";
    f[i] = null;
  }
  const L: string[][] = A.map(() => []); // the factors, for a second right-hand side
  for (let k = 0; k < n; k++)
    for (let i = k + 1; i < n; i++) {
      if (!A[k][i]) continue;
      const l = row("C", `${i + 1}k${k + 1}`, `\\frac{${A[k][i]}}{${A[k][k]}}`);
      L[i][k] = l;
      for (let j = i; j < n; j++)
        if (A[k][j])
          A[i][j] = row(
            "A",
            `${i + 1}k${j + 1}`,
            `${A[i][j] ?? ""}-${l}${A[k][j]}`
          );
      if (f[k]) f[i] = row("F", `${i + 1}`, `${f[i] ?? ""}-${l}${f[k]}`);
      if (work.length > 400) return null;
    }
  const z = S.coords.map((c) => names.get(c.z)!);
  for (let k = n - 1; k >= 0; k--) {
    const top = [
      f[k] ?? "",
      ...z.flatMap((s, j) => (j > k && A[k][j] ? [`-${A[k][j]}${s}`] : [])),
    ].join("");
    work.push(`${z[k]}=\\frac{${top || "0"}}{${A[k][k]}}`);
  }
  const t = fresh("t", "ime");
  const h = fresh("h", "step");
  const prev = S.coords.map((c) => {
    const [a, b] = parse(c.q);
    return fresh("b", `${a.replace("\\", "")}${b}`);
  });
  /** what friction adds to each velocity in one step */
  const kick = S.coords.map(() => "");
  // the accelerations now, without friction, as numbers: the step wants those of a step before
  const smooth = S.dry.length ? program({ ...S, dry: [] }) : run;
  const before = new Float64Array(n);
  const clock = run.clock.t;
  if (smooth !== run) smooth.setTime(clock);
  smooth.accel(Float64Array.from(qs), Float64Array.from(ws), before);
  const known = new Map<string, number>([
    ...S.params.map((p): [string, number] => [p.key, p.value]),
    ...S.coords.flatMap((c, i): [string, number][] => [
      [c.q, qs[i]],
      [c.w, ws[i]],
    ]),
  ]);
  for (const g of S.geared) known.set(g.q, valueOf(g.law, known));
  /** an expression as a number, now */
  const worth = (x: Expr) => valueOf(x, known);
  /** what a unit push along two surfaces does to every velocity, now */
  const push = (s: DrySpec) => {
    const M = new Float64Array(n * n);
    const r = new Float64Array(n);
    const a = S.coords.map(() => 0);
    smooth.dyn(Float64Array.from(qs), Float64Array.from(ws), M, r);
    a[s.i] = s.reach;
    for (const j of s.minus) a[j] -= s.reach * (s.share ?? 1);
    for (const i of S.locked)
      for (let j = 0; j < n; j++) M[i * n + j] = M[j * n + i] = +(i === j);
    return solve(
      Array.from({ length: n }, (_, i) =>
        Array.from(M.subarray(i * n, i * n + n))
      ),
      a.map((x, i) => (S.locked.includes(i) ? 0 : x))
    );
  };
  /** quantities that friction needs in the middle of a step: [name, its row now, its value now] */
  const lag: [string, string, number][] = [];
  /** the masses hang on where things are, and so does what a push does */
  const turns = S.M.some((r) =>
    r.some((x) =>
      x.terms.some((t) =>
        [t.m, t.f].some((o) => [...S.coords, ...S.geared].some((c) => c.q in o))
      )
    )
  );
  for (const s of S.dry) {
    const no = `${s.i + 1}`;
    /** how fast one surface moves on the other, from what the coordinates do */
    const along = (of: (i: number) => string) =>
      `\\left(${of(s.i)}${s.minus.map((j) => `-${byGear(s)}${of(j)}`).join("")}\\right)${s.reach === 1 ? "" : `\\cdot ${number(s.reach)}`}`;
    // what a unit push along the surfaces does to every velocity: M⁻¹ of that push
    const e = S.coords.map((_, i) =>
      i === s.i
        ? row("E", `${no}k${i + 1}`, number(s.reach))
        : s.minus.includes(i)
          ? row("E", `${no}k${i + 1}`, `-${byGear(s)}${number(s.reach)}`)
          : null
    );
    for (let k = 0; k < n; k++)
      for (let i = k + 1; i < n; i++)
        if (L[i][k] && e[k])
          e[i] = row("E", `${no}k${i + 1}`, `${e[i] ?? ""}-${L[i][k]}${e[k]}`);
    const here: string[] = [];
    for (let k = n - 1; k >= 0; k--) {
      const top = [
        e[k] ?? "",
        ...here.flatMap((x, j) => (x && A[k][j] ? [`-${A[k][j]}${x}`] : [])),
      ].join("");
      if (top)
        here[k] = row("U", `${no}k${k + 1}`, `\\frac{${top}}{${A[k][k]}}`);
    }
    /** as it will be in the middle of the step: half a step on from here and the step before */
    const middle = (letter: string, below: string, at: string, now: number) => {
      const old = fresh("b", `${letter}${below}`);
      lag.push([old, at, now]);
      return row(letter, below, `\\frac{3${at}-${old}}{2}`);
    };
    const pushed = push(s) ?? S.coords.map(() => 0);
    const u = turns
      ? here.map((x, k) => x && middle("U", `${no}k${k + 1}`, x, pushed[k]))
      : here;
    const own = row(
      "G",
      no,
      along((i) => names.get(S.coords[i].w)!)
    );
    const gives = row(
      "U",
      no,
      along((i) => u[i] ?? "0")
    );
    const W = row(
      "W",
      no,
      `\\frac{${h}}{2}\\left(3${along((i) => z[i])}-${along((i) => prev[i])}\\right)`
    );
    // the way it slips, or would
    const way = row(
      "S",
      no,
      `\\left\\{${own}=0:\\operatorname{sign}\\left(${W}\\right),\\operatorname{sign}\\left(${own}\\right)\\right\\}`
    );
    /** Σ rowⱼ xⱼ of the load N = rest + Σ rowⱼ q̈ⱼ */
    const press = (x: readonly (string | undefined)[]) =>
      s.load!.row.flatMap((r, j) =>
        r.isZero() || !x[j] ? [] : [`\\left(${say(r)}\\right)${x[j]}`]
      );
    let N: string;
    let share: string | null = null;
    if (!s.load) N = number(s.torque!);
    else {
      const [rest, ...r] = [s.load.rest, ...s.load.row].map((x) => worth(x));
      const near = r.reduce((a, x, j) => a + x * before[j], rest);
      const of = press(here);
      N = middle(
        "N",
        no,
        row(
          "N",
          no,
          [
            ...(s.load.rest.isZero() ? [] : [say(s.load.rest)]),
            ...press(z),
          ].join("+") || "0"
        ),
        near
      );
      if (of.length)
        share = middle(
          "Q",
          no,
          row("Q", no, of.join("+")),
          r.reduce((a, x, j) => a + x * pushed[j], 0)
        );
    }
    /** the most that friction can do to the slip in a step, when it slips at v */
    const most = (v: string) => {
      const mu =
        s.mus === s.muk
          ? number(s.muk)
          : row(
              "M",
              no,
              `${number(s.muk)}+\\frac{${number(+(s.mus - s.muk).toPrecision(12))}}{1+400${v}^{2}}`
            );
      const side = s.both ? `\\operatorname{sign}\\left(${N}\\right)` : "";
      const load = !s.load
        ? N
        : s.both
          ? `\\left|${N}\\right|`
          : `\\max\\left(0,${N}\\right)`;
      // friction moves the machine, and so changes the load that makes it
      return row(
        "R",
        no,
        `\\frac{${h}${gives}\\cdot ${mu}\\cdot ${load}}{${share ? `1+${way}${side}\\cdot ${mu}\\cdot ${share}` : "1"}}`
      );
    };
    /**
     * The slip after a step. While it goes one way, friction takes `B`. Where it would turn
     * round within the step, that share of the step is left in which it holds, or slips back.
     */
    const after = (B: string) => {
      const V = row("V", no, `${own}+${W}-${way}${B}`);
      return row(
        "V",
        no,
        `\\left\\{\\operatorname{sign}\\left(${own}\\right)${V}>0:${V},\\frac{\\left|${V}\\right|}{\\left|${own}\\right|+\\left|${V}\\right|+10^{-30}}\\left(${W}-\\max\\left(-${B},\\min\\left(${B},${W}\\right)\\right)\\right)\\right\\}`
      );
    };
    let end = after(most(own));
    // what depends on the speed is taken in the middle of the step
    if (s.mus !== s.muk)
      end = after(most(row("V", no, `\\frac{${own}+${end}}{2}`)));
    const J = row("J", no, `\\frac{${own}+${W}-${end}}{${gives}}`);
    u.forEach((x, k) => (kick[k] += `-${J}${x}`));
  }
  // where the parts are, with a line from each to what it hangs from
  const spot = (id: string) => {
    const p = S.pos.get(id);
    return p && `\\left(${say(p[0])},${say(p[1])}\\right)`;
  };
  const where = new Map<string, string>();
  const draw: string[] = [];
  /** a circle round a point that has a name */
  const ring = (at: string, r: number) =>
    `\\left(x-${at}.x\\right)^{2}+\\left(y-${at}.y\\right)^{2}=${number(r)}^{2}`;
  /** the joint of what hangs beside the middle of a body: that place turns with the body */
  const mount = (p: Part) => {
    const { ox = 0, oy = 0 } = p.props;
    const gear = S.geared.find((g) => g.part === p.parent);
    const turn = S.frameAngle.get(p.parent ?? "");
    const at = where.get(p.parent ?? "") ?? spot(p.parent ?? "");
    if (!turn || !at || !(ox || oy)) return undefined;
    if (!turn.length && !gear)
      return `${at}+\\left(${number(ox)},${number(oy)}\\right)`;
    const a = gear
      ? named(gear.q)
      : turn.map((i) => named(S.coords[i].q)).join("+");
    return `${at}+${number(ox)}\\left(\\cos\\left(${a}\\right),\\sin\\left(${a}\\right)\\right)+${number(oy)}\\left(-\\sin\\left(${a}\\right),\\cos\\left(${a}\\right)\\right)`;
  };
  for (const p of parts) {
    const s = spot(p.id);
    if (!s || p.type === "anchor" || p.props.fixed) continue;
    const name = fresh("P", `${S.number.get(p.id) ?? 0}`);
    where.set(p.id, name);
    draw.push(`${name}=${s}`);
    if (p.type === "pulley") {
      // its rim, and each block on its side of the rope
      const { R } = p.props;
      draw.push(ring(name, R));
      for (const [slot, side] of [
        ["a", "-"],
        ["b", "+"],
      ]) {
        const block = fresh("P", `${S.number.get(p.id)}${slot}`);
        where.set(`${p.id}:${slot}`, block);
        draw.push(
          `${block}=${spot(`${p.id}:${slot}`)}`,
          `\\operatorname{polygon}\\left(${name}${side}\\left(${number(R)},0\\right),${block}\\right)`
        );
      }
      continue;
    }
    if (p.type === "gear") {
      // its rim, and a spoke, so that it is seen to turn
      const { r } = p.props;
      const turned = S.geared.find((g) => g.part === p.id);
      const psi = named(turned?.q ?? S.coords[S.frameAngle.get(p.id)![0]].q);
      draw.push(
        ring(name, r),
        `\\operatorname{polygon}\\left(${name},${name}+${number(r)}\\left(\\cos\\left(${psi}\\right),\\sin\\left(${psi}\\right)\\right)\\right)`
      );
      continue;
    }
    if (p.type === "gears") {
      // both rims, and a spoke on each, so that they are seen to turn
      const { r1, r2 } = p.props;
      const psi = named(S.coords[S.frameAngle.get(p.id)![0]].q);
      const spoke = (at: string, r: number, angle: string) =>
        `\\operatorname{polygon}\\left(${at},${at}+${number(r)}\\left(\\cos\\left(${angle}\\right),\\sin\\left(${angle}\\right)\\right)\\right)`;
      const first = fresh("P", `${S.number.get(p.id)}a`);
      draw.push(
        `${first}=${name}-\\left(${number(+(r1 + r2).toPrecision(12))},0\\right)`,
        ring(name, r2),
        ring(first, r1),
        spoke(name, r2, psi),
        spoke(first, r1, `-\\frac{${number(r2)}}{${number(r1)}}${psi}`)
      );
      continue;
    }
    const tilt = S.frameAngle.get(p.id) ?? [];
    if ((p.type === "cart" || p.type === "slider") && tilt.length) {
      // its outline, turned as it is
      const [a, b] =
        p.type === "cart" ? [p.props.w / 2, p.props.h / 2] : halfSize(p);
      const th = tilt.map((i) => named(S.coords[i].q)).join("+");
      const corner = ([x, y]: number[]) =>
        `${name}+\\left(${number(x)}\\cos\\left(${th}\\right)-\\left(${number(y)}\\right)\\sin\\left(${th}\\right),${number(x)}\\sin\\left(${th}\\right)+\\left(${number(y)}\\right)\\cos\\left(${th}\\right)\\right)`;
      const at = [
        [-a, -b],
        [a, -b],
        [a, b],
        [-a, b],
      ].map((c) => corner(c.map((v) => +v.toPrecision(12))));
      draw.push(`\\operatorname{polygon}\\left(${at.join(",")}\\right)`);
      continue;
    }
    const up = mount(p) ?? where.get(p.parent ?? "") ?? spot(p.parent ?? "");
    if ((p.type === "rod" || p.type === "elastic") && up)
      draw.push(`\\operatorname{polygon}\\left(${up},${name}\\right)`);
  }
  // what stands still and acts from there
  for (const o of S.opaque)
    if (o.rope)
      draw.push(
        `\\operatorname{polygon}\\left(${o.rope.nodes.map((nd) => `\\left(${say(nd.x)},${say(nd.y)}\\right)`).join(",")}\\right)`
      );
  for (const o of S.opaque)
    for (const id of o.rope ? [] : [o.a, o.b])
      if (!where.has(id) && spot(id)) {
        const name = fresh("P", `${S.number.get(id) ?? 0}`);
        where.set(id, name);
        draw.push(`${name}=${spot(id)}`);
      }
  const now = S.coords.flatMap((c, i) => [
    `${names.get(c.q)}=${number(+qs[i].toPrecision(12))}`,
    `${names.get(c.w)}=${number(+ws[i].toPrecision(12))}`,
  ]);
  // a supply that alternates goes on where it is now
  const started = S.drives.length || circuit ? +(circuit ? circuit.board.t : clock).toPrecision(12) : 0; // prettier-ignore
  const linked = frame && frameRows(frame, { fresh, number, t, now: started });
  if (linked === null) return null;
  /** the circuit: the rows of what it holds, and how a step changes that */
  function electric(
    { board, names: called, lines, rings }: NonNullable<Running["circuit"]>,
    span: number
  ) {
    const made = circuitStep(board, span);
    if (!made || made.next.length > 40) return null;
    const rotors = new Map(S.rotors.map((r) => [r.id, r]));
    const rows: string[] = [];
    const LETTER = { volts: "V", amps: "I", speed: "\\omega" };
    const held: string[] = [];
    const driven = new Map<string, string>();
    const all = made.states.map((s): string => {
      const below = "id" in s ? called.get(s.id)!.join("") : "";
      switch (s.of) {
        case "one":
          return "";
        case "sin":
        case "cos":
          return `\\${s.of}\\left(2\\pi\\cdot${number(s.f)}${t}\\right)`;
        case "shaft":
        case "gain": {
          const bar = linked?.shafts.get(s.id);
          if (bar) return s.of === "shaft" ? bar.speed : bar.gain;
          const { gains } = rotors.get(s.id)!;
          const sum = gains
            .map(([k, x]) => {
              const { w, z } = S.coords[k];
              return `${number(x)}${names.get(s.of === "shaft" ? w : z)!}`;
            })
            .join("+")
            .replace(/\+-/g, "-");
          return `\\left(${sum}\\right)`;
        }
        default: {
          const name = fresh(LETTER[s.of], below);
          held.push(name);
          rows.push(`${name}=${number(+s.now.toPrecision(12))}`);
          const r = s.of === "amps" && rotors.get(s.id);
          if (r) driven.set(r.current, name);
          const bar = s.of === "amps" && linked?.shafts.get(s.id);
          if (bar) rows.push(bar.torque(name));
          return name;
        }
      }
    });
    const steps = made.next.map((row, i) => {
      const most = Math.max(...row.map(Math.abs));
      const sum = row
        .flatMap((x, j) =>
          Math.abs(x) > 1e-15 * most
            ? [`${number(+x.toPrecision(13))}${all[j]}`]
            : []
        )
        .join("+")
        .replace(/\+-/g, "-");
      return `${held[i]}\\to ${sum || "0"}`;
    });
    // all lines of it are one row, and all rings another: the letter t runs along each
    const list = (of: readonly number[][], k: number) =>
      `\\left[${of.map((l) => number(+l[k].toFixed(4))).join(",")}\\right]`;
    const along = (k: number) =>
      `\\left(1-t\\right)\\cdot${list(lines, k)}+t\\cdot${list(lines, k + 2)}`;
    const round = (k: number, f: string) =>
      `${list(rings, k)}+${list(rings, 2)}\\cdot\\${f}\\left(2\\pi t\\right)`;
    if (lines.length) rows.push(`\\left(${along(0)},${along(1)}\\right)`);
    if (rings.length)
      rows.push(`\\left(${round(0, "cos")},${round(1, "sin")}\\right)`);
    return { rows, steps, driven };
  }
  const every = plain1(
    Math.min(
      n || linked?.free.length ? 0.002 : 0.01,
      linked?.beat ?? 1,
      0.1 / Math.max(1, fastest(smooth, qs, ws)),
      ...S.drives.map((d) => 0.02 / d.f),
      ...(circuit ? beats(circuit.board) : [])
    )
  );
  const wired = circuit && electric(circuit, every);
  if (wired === null) return null;
  const later = linked?.free.map(({ z }) => fresh("b", z.slice(3, -1))) ?? [];
  const step = [
    ...(linked?.free.flatMap(({ q, w, z }, i) => [
      `${w}\\to ${w}+\\frac{${h}}{2}\\left(3${z}-${later[i]}\\right)`,
      `${q}\\to ${q}+${h}${w}+\\frac{${h}^{2}}{6}\\left(4${z}-${later[i]}\\right)`,
      `${later[i]}\\to ${z}`,
    ]) ?? []),
    ...(wired?.steps ?? []),
    ...S.coords.flatMap((c, i) => {
      const [a, b, d] = [c.q, c.w, c.z].map((s) => names.get(s)!);
      return [
        `${b}\\to ${b}+\\frac{${h}}{2}\\left(3${d}-${prev[i]}\\right)${kick[i]}`,
        `${a}\\to ${a}+${h}${b}+\\frac{${h}^{2}}{6}\\left(4${d}-${prev[i]}\\right)${kick[i] && `+\\frac{${h}}{2}\\left(${kick[i]}\\right)`}`,
        `${prev[i]}\\to ${d}`,
      ];
    }),
    ...lag.map(([old, at]) => `${old}\\to ${at}`),
    `${t}\\to ${t}+${h}`,
  ].join(",");
  const drive = new Map(S.drives.map((d) => [d.key, d]));
  const values = S.params
    .filter((p) => seen.has(p.key))
    .map((p) => {
      const d = drive.get(p.key);
      const current = wired?.driven.get(p.key);
      if (current) return `${names.get(p.key)}=${current}`;
      return `${names.get(p.key)}=${
        d
          ? `${number(d.amp)}\\cos\\left(2\\pi\\cdot${number(d.f)}${t}\\right)`
          : number(p.value)
      }`;
    });
  return {
    h: every,
    list: [
      ...values,
      `${h}=${number(every)}`,
      `${t}=${number(started)}`,
      ...now,
      ...(linked?.free.flatMap(({ q, w, at, speed }) => [
        `${q}=${number(+at.toPrecision(12))}`,
        `${w}=${number(+speed.toPrecision(12))}`,
      ]) ?? []),
      ...(wired?.rows ?? []),
      ...prev.map((s, i) => `${s}=${number(+before[i].toPrecision(12))}`),
      ...(linked?.free.map(
        ({ gain }, i) => `${later[i]}=${number(+gain.toPrecision(12))}`
      ) ?? []),
      ...lag.map(([old, , now]) => `${old}=${number(+now.toPrecision(12))}`),
      ...work,
      ...(linked?.work ?? []),
      ...draw,
      ...(linked?.draw ?? []),
      `${fresh("S", "tep")}=${step}`,
    ],
    names,
  };
}

/** the longest steps that still show each swing of a circuit, s */
function beats(board: Board): number[] {
  const all = board.parts.map((e) => e.c);
  const least = (key: string) =>
    Math.min(...all.flatMap((c) => (key in c.props ? [c.props[key]] : [])));
  const swing = Math.sqrt(least("L") * least("C"));
  return [
    ...all.flatMap((c) => (c.type === "ac" ? [0.02 / c.props.f] : [])),
    ...(swing < Infinity ? [0.1 * swing] : []),
    // a motor and what it turns settle at K²/RJ
    ...board.parts.flatMap(({ c, shaft }) =>
      shaft && c.props.K ? [(0.1 * c.props.R * shaft.J) / c.props.K ** 2] : []
    ),
  ];
}

/**
 * The forces that stand in the equations as named potentials or not at all, written out: charges,
 * paired magnets and the air. For each coordinate the terms that join its right-hand side.
 */
function acting(
  S: System,
  row: Row,
  say: (e: Expr) => string,
  named: (text: string) => string
): string[][] {
  const out: string[][] = S.coords.map(() => []);
  /** ∂(b − a)/∂q, or nothing */
  const slope = (e: readonly (Expr | null)[], i: number) => {
    const [a, b] = e.map((x) => (x ? d(x, S.coords[i].q) : null));
    const one = b && !b.isZero() ? say(b) : "";
    const two = a && !a.isZero() ? `-\\left(${say(a)}\\right)` : "";
    return one + two;
  };
  /** −(X ∂x/∂q + Y ∂y/∂q) on every coordinate that moves this place */
  const push = (
    deps: readonly number[],
    [x, y]: (Expr | null)[][],
    X: string,
    Y: string,
    k = ""
  ) => {
    for (const i of deps) {
      const parts = [
        [X, slope(x, i)],
        [Y, slope(y, i)],
      ].filter((p) => p[1]);
      if (parts.length)
        out[i].push(
          `-${k}\\left(${parts.map(([F, d]) => `${F}\\left(${d}\\right)`).join("+")}\\right)`
        );
    }
  };
  S.opaque.forEach((o, m) => {
    const no = `${m + 1}`;
    if (o.rope) {
      if (o.rope.k === undefined) return;
      // a spring: k(ℓ − s) and its damper c dℓ/dt, along the line between its ends
      const [a, b] = o.rope.nodes;
      const apart = [
        [a.x, b.x],
        [a.y, b.y],
      ];
      const [X, Y] = apart.map(([a, b], k) =>
        row("XY"[k], no, `${say(b)}-\\left(${say(a)}\\right)`)
      );
      const D = row("D", no, `\\sqrt{${X}^{2}+${Y}^{2}}`);
      const { k, c, L0 } = o.rope;
      const rate = o.deps.flatMap((i) => {
        const both = [
          [X, slope(apart[0], i)],
          [Y, slope(apart[1], i)],
        ].filter((p) => p[1]);
        return both.length
          ? [
              `${named(S.coords[i].w)}\\left(${both.map(([F, d]) => `${F}\\left(${d}\\right)`).join("+")}\\right)`,
            ]
          : [];
      });
      const pull = row(
        "K",
        no,
        `\\frac{${number(k)}\\left(${D}-${number(L0)}\\right)${c && rate.length ? `+\\frac{${number(c)}}{${D}}\\left(${rate.join("+")}\\right)` : ""}}{${D}}`
      );
      push(o.deps, apart, X, Y, pull);
      return;
    }
    const A = S.pos.get(o.a)!;
    const B = S.pos.get(o.b)!;
    const apart = [0, 1].map((k) => [A[k], B[k]]);
    const [X, Y] = apart.map(([a, b], k) =>
      row("XY"[k], no, `${say(b)}-\\left(${say(a)}\\right)`)
    );
    // a source is not a point: 5 cm, as in the motion here
    const D = row("D", no, `${X}^{2}+${Y}^{2}+0.05^{2}`);
    if (o.kind === "coulomb") {
      const both = o.latex
        .match(/q_\{\d+\}/g)!
        .slice(0, 2)
        .join("");
      const K = row(
        "K",
        no,
        `8.9875517923\\cdot10^{9}\\frac{${named(both)}}{${D}^{1.5}}`
      );
      push(o.deps, apart, X, Y, `\\left(-${K}\\right)`);
      return;
    }
    const [ta, tb] = [o.angA, o.angB].map((l) =>
      l.length ? l.map((i) => named(S.coords[i].q)).join("+") : "0"
    );
    const [ax, ay, bx, by] = [
      ["\\cos", ta],
      ["\\sin", ta],
      ["\\cos", tb],
      ["\\sin", tb],
    ].map(([f, x], k) => row("M", `${no}k${k + 1}`, `${f}\\left(${x}\\right)`));
    const K = row(
      "K",
      no,
      `\\frac{10^{-7}\\cdot ${number(o.mu[0])}\\cdot ${o.mu[1] < 0 ? `\\left(${number(o.mu[1])}\\right)` : number(o.mu[1])}}{${D}^{2.5}}`
    );
    const a = row("G", `${no}k1`, `${ax}${X}+${ay}${Y}`);
    const b = row("G", `${no}k2`, `${bx}${X}+${by}${Y}`);
    const c = row("G", `${no}k3`, `${ax}${bx}+${ay}${by}`);
    const s = row("G", `${no}k4`, `${ax}${by}-${ay}${bx}`);
    const U = row(
      "G",
      `${no}k5`,
      `\\frac{5\\left(${c}${D}-3${a}${b}\\right)}{${D}}`
    );
    const [GX, GY] = [
      [X, ax, bx],
      [Y, ay, by],
    ].map(([d, u, w], k) =>
      row(
        "H",
        `${no}k${k + 1}`,
        `${K}\\left(2${c}${d}-3\\left(${u}${b}+${w}${a}\\right)-${U}${d}\\right)`
      )
    );
    push(o.deps, apart, GX, GY);
    for (const i of o.angA)
      out[i].push(
        `-${K}\\left(${s}${D}-3${b}\\left(${ax}${Y}-${ay}${X}\\right)\\right)`
      );
    for (const i of o.angB)
      out[i].push(
        `+${K}\\left(${s}${D}+3${a}\\left(${bx}${Y}-${by}${X}\\right)\\right)`
      );
  });
  S.air.forEach((s, m) => {
    const no = `air${m + 1}`;
    const at = [
      [null, s.dx],
      [null, s.dy],
    ];
    const [X, Y] = at.map((e, k) =>
      row(
        "V",
        `${no}k${k + 1}`,
        (s.deps
          .map((i) => [slope(e, i), named(S.coords[i].w)])
          .filter((p) => p[0])
          .map(([d, w]) => `\\left(${d}\\right)${w}`)
          .join("+") || "0") +
          (!k && s.wind ? `-\\left(${number(s.wind)}\\right)` : "")
      )
    );
    const K = row(
      "K",
      no,
      `${number(s.lin)}+${number(s.quad)}\\sqrt{${X}^{2}+${Y}^{2}}`
    );
    push(s.deps, at, X, Y, K);
  });
  return out;
}
