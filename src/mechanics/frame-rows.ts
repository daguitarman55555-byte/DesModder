/**
 * Bars and joints as rows for Desmos. There a bar is as long as it is and nothing else: one condition,
 * ½(|d|² − L²) = 0, with a force λd along it. What the masses do to each other never changes, so their
 * matrix is turned round here once, W = M⁻¹, and the rows only have to solve J W Jᵀ λ = r, by elimination,
 * the way it is done by hand. What rounding leaves of each condition is led back to nothing (Baumgarte).
 */
import { solve } from "./engine";
import { independent } from "./frame";
import {
  STOCK,
  isStuffed,
  type FrameBar,
  type FrameJoint,
  type Frames,
} from "./frames";

export interface FrameSheet {
  frames: Frames;
  joints: readonly FrameJoint[];
  bars: readonly FrameBar[];
  g: number;
  air: number;
  /** what each joint is called: a letter, and digits */
  names: ReadonlyMap<string, string>;
  /** motors of the circuit that turn a bar: which, how many times faster, K, J and b at the bar */
  motors: readonly {
    id: string;
    name: string;
    bar: string;
    ratio: number;
    K: number;
    J: number;
    b: number;
  }[];
}
/** a coordinate: its row, its speed's and its acceleration's, and what they are now */
interface Free {
  q: string;
  w: string;
  z: string;
  at: number;
  speed: number;
  gain: number;
}
export interface FrameRowSet {
  free: Free[];
  work: string[];
  draw: string[];
  /** what a motor's bar does, for the circuit: its speed and what that gains; and its torque's row */
  shafts: Map<string, { speed: string; gain: string; torque: (current: string) => string }>; // prettier-ignore
  /** the longest step that still shows its quickest motion, s */
  beat: number;
}

/** softer than this a bar cannot be taken to stay as long as it is, Pa */
const SOFT = 1e8;
/** how fast an error goes, 1/s */
const BACK = 40;

const soleAxle = (bar: FrameBar, joints: readonly FrameJoint[]) =>
  joints.find((j) => j.id === bar.a)?.hold === "pin"
    ? 0
    : joints.find((j) => j.id === bar.b)?.hold === "pin"
      ? 1
      : -1;

/** what of a frame rows cannot hold, in words */
export function beyondFrames({ joints, bars, air, frames }: FrameSheet) {
  const out = new Set<string>();
  const place = (id: string) => frames.posOf(id)!;
  for (const c of bars) {
    if (c.type === "cord") out.add("a rope that can go slack");
    if (c.type === "beam") out.add("a beam that bends");
    if (isStuffed(c) && c.type !== "cord" && STOCK[c.stock].E < SOFT)
      out.add("a bar of rubber: it stretches");
    if (c.type === "crank") {
      const end = soleAxle(c, joints);
      const far = joints.find((j) => j.id === (end ? c.a : c.b));
      if (end < 0 || far?.hold !== "free" || far.stiff)
        out.add("a crank whose axle is not held fast");
    }
  }
  for (const j of joints) {
    if (!j.stiff || j.hold === "pin") continue;
    const ways = bars
      .filter((c) => isStuffed(c) && (c.a === j.id || c.b === j.id))
      .map((c) => {
        const [x, y] = place(c.a === j.id ? c.b : c.a);
        const [a, b] = place(j.id);
        return Math.atan2(y - b, x - a);
      });
    if (ways.slice(1).some((a) => Math.abs(Math.sin(a - ways[0])) < 0.1))
      out.add("a stiff joint between two bars in one line");
  }
  if (air > 0 && bars.length) out.add("the air that bars push aside");
  return [...out];
}

interface Tools {
  fresh: (letter: string, below?: string) => string;
  number: (x: number) => string;
  /** the clock's name, and what it says now */
  t: string;
  now: number;
}
/** a place as Desmos has it and as it is now: x and y, their speeds and what those gain */
interface Spot {
  text: [string, string];
  speed: [string, string];
  gain: [string, string];
  at: number[];
  v: number[];
  a: number[];
  /** what it moves with: a coordinate, and which way that is */
  by: [free: number, x: number, y: number][];
}

export function frameRows(sheet: FrameSheet, tools: Tools): FrameRowSet | null {
  const { frames, joints, bars, g, names, motors } = sheet;
  const { fresh, number, t, now } = tools;
  const work: string[] = [];
  const draw: string[] = [];
  const free: Free[] = [];
  const n6 = (x: number) => number(+x.toPrecision(12));
  const sum = (terms: string[]) =>
    terms.filter(Boolean).join("+").replace(/\+-/g, "-") || "0";
  const single = (text: string) => /^\\?[a-zA-Z]+_\{\w+\}$/.test(text);
  /** k times something, or nothing */
  const by = (k: number, text: string, size = 1) => {
    if (Math.abs(k) < 1e-13 * size || text === "0") return "";
    const factor = n6(k).replace(/^(-?)1$/, "$1");
    return factor + (single(text) ? text : `\\left(${text}\\right)`);
  };
  const minus = (a: string, b: string) => {
    if (b === "0") return a;
    const less = single(b) ? `-${b}` : `-\\left(${b}\\right)`;
    return a === "0" ? less : a + less;
  };
  const row = (letter: string, below: string, text: string) => {
    const s = fresh(letter, below);
    work.push(`${s}=${text}`);
    return s;
  };
  const passed = `\\left(${t}-${n6(now)}\\right)`;

  // ---------------------------------------------------------------- which places move, and how
  const clamped = new Set(
    joints.flatMap((j) =>
      j.stiff && j.hold === "pin"
        ? bars
            .filter((c) => isStuffed(c) && (c.a === j.id || c.b === j.id))
            .map((c) => (c.a === j.id ? c.b : c.a))
        : []
    )
  );
  // what is rigid and held, like a bridge, only stands there
  for (const j of joints) {
    if (clamped.has(j.id)) continue;
    const body = frames.bodyOf(j.id);
    const mine = joints.filter((o) => frames.bodyOf(o.id) === body);
    const led = bars.some(
      (c) =>
        (c.type === "ram" || c.type === "crank") && frames.bodyOf(c.a) === body
    );
    const stands = body && !led && body.freedom().ways === 0;
    for (const o of mine) if (stands) clamped.add(o.id);
  }
  const driven = new Map<string, { bar: FrameBar; axle: string }>();
  for (const c of bars)
    if (c.type === "crank" && !motors.some((m) => m.bar === c.id)) {
      const first = soleAxle(c, joints) === 0;
      driven.set(first ? c.b : c.a, { bar: c, axle: first ? c.a : c.b });
    }
  const spots = new Map<string, Spot>();
  const quick: number[] = [];
  for (const j of joints) {
    const name = names.get(j.id)!;
    const at = [...frames.posOf(j.id)!];
    const v = [...frames.speedOf(j.id)!];
    const still = { v: [0, 0], a: [0, 0], by: [] };
    const none: Pick<Spot, "speed" | "gain"> = {
      speed: ["0", "0"],
      gain: ["0", "0"],
    };
    if (j.hold === "pin" || clamped.has(j.id)) {
      spots.set(j.id, { text: [n6(at[0]), n6(at[1])], ...none, at, ...still });
      continue;
    }
    const crank = driven.get(j.id);
    if (crank) {
      const [cx, cy] = frames.posOf(crank.axle)!;
      const [dx, dy] = [at[0] - cx, at[1] - cy];
      const L = Math.hypot(dx, dy);
      const om = 2 * Math.PI * crank.bar.props.rps;
      quick.push(Math.abs(om));
      const a = row("\\theta", name, sum([n6(Math.atan2(dy, dx)), by(om, passed)])); // prettier-ignore
      const [X, Y] = [
        `${n6(L)}\\cos\\left(${a}\\right)`,
        `${n6(L)}\\sin\\left(${a}\\right)`,
      ];
      spots.set(j.id, {
        text: [`${n6(cx)}+${X}`, `${n6(cy)}+${Y}`],
        speed: [`-${n6(om)}\\cdot ${Y}`.replace("--", ""), `${n6(om)}\\cdot ${X}`], // prettier-ignore
        gain: [`-${n6(om * om)}\\cdot ${X}`, `-${n6(om * om)}\\cdot ${Y}`],
        at,
        v: [-om * dy, om * dx],
        a: [-om * om * dx, -om * om * dy],
        by: [],
      });
      continue;
    }
    const add = (letter: string, q0: number, w0: number) => {
      const below = `${letter}${name}`;
      const f: Free = {
        q: fresh(letter, name),
        w: fresh("v", below),
        z: fresh("a", below),
        at: q0,
        speed: w0,
        gain: 0,
      };
      return free.push(f) - 1;
    };
    if (j.hold === "free") {
      const [i, k] = [add("x", at[0], v[0]), add("y", at[1], v[1])];
      spots.set(j.id, {
        text: [free[i].q, free[k].q],
        speed: [free[i].w, free[k].w],
        gain: [free[i].z, free[k].z],
        ...{ at, v, a: [0, 0] },
        by: [
          [i, 1, 0],
          [k, 0, 1],
        ],
      });
      continue;
    }
    const tilt = (j.props.ang * Math.PI) / 180;
    // exactly level or upright where it is meant to be
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)].map((x) => +x.toFixed(12));
    const i = add("s", 0, c * v[0] + s * v[1]);
    const f = free[i];
    spots.set(j.id, {
      text: [sum([n6(at[0]), by(c, f.q)]), sum([n6(at[1]), by(s, f.q)])],
      speed: [sum([by(c, f.w)]), sum([by(s, f.w)])],
      gain: [sum([by(c, f.z)]), sum([by(s, f.z)])],
      ...{ at, v, a: [0, 0], by: [[i, c, s]] },
    });
  }
  const n = free.length;

  // ---------------------------------------------------------------- the masses, once
  const M = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  /** the pushes by coordinate: a number, and what is times something in the rows */
  const steady = new Array<number>(n).fill(0);
  const moving: { k: number[]; text: string; now: number }[] = [];
  const weigh = (a: Spot, b: Spot, m: number) => {
    for (const [i, x, y] of a.by) {
      for (const [k, u, v] of b.by) M[i][k] += m * (x * u + y * v);
      // one end is led: what it gains is felt by the other
      if (!b.by.length && (b.a[0] || b.a[1]))
        ([x, y] as const).forEach((e, c) => {
          if (!e) return;
          const k = free.map((_, r) => (r === i ? -m * e : 0));
          moving.push({ k, text: b.gain[c], now: b.a[c] });
        });
    }
  };
  const load = (p: Spot, X: number, Y: number) => {
    for (const [i, x, y] of p.by) steady[i] += x * X + y * Y;
  };
  /** a force that the rows work out, at one place */
  const push = (p: Spot, c: 0 | 1, sign: number, text: string, now: number) => {
    const k = new Array<number>(n).fill(0);
    for (const [i, ...e] of p.by) k[i] += sign * e[c];
    if (k.some(Boolean)) moving.push({ k, text, now });
  };
  for (const j of joints) {
    const p = spots.get(j.id)!;
    const stuffed = bars.some(
      (c) => isStuffed(c) && (c.a === j.id || c.b === j.id)
    );
    const m = j.props.m || (stuffed ? 0 : 0.005);
    weigh(p, p, m);
    load(p, 0, -m * g);
  }
  interface Tie {
    a: Spot;
    b: Spot;
    d: [string, string];
    dn: number[];
    /** ½L², and what its going in and out adds to the second derivative: texts and numbers */
    L: string;
    Ln: number;
    more: string;
    moren: number;
    rate: string;
    raten: number;
  }
  const ties: Tie[] = [];
  const apart = (a: Spot, b: Spot, below: string) => {
    const d = [0, 1].map((c) =>
      row("XY"[c], below, minus(b.text[c], a.text[c]))
    ) as [string, string];
    return { d, dn: [0, 1].map((c) => b.at[c] - a.at[c]) };
  };
  const rigid = { more: "", moren: 0, rate: "", raten: 0 };
  const shafts: FrameRowSet["shafts"] = new Map();
  for (const c of bars) {
    const [a, b] = [spots.get(c.a)!, spots.get(c.b)!];
    const below = names.get(c.a)! + names.get(c.b)!;
    const m = frames.massOf(c);
    if (m) {
      for (const p of [a, b]) {
        weigh(p, p, m / 3);
        load(p, 0, (-m * g) / 2);
      }
      weigh(a, b, m / 6);
      weigh(b, a, m / 6);
    }
    if (!a.by.length && !b.by.length) continue;
    const { d, dn } = apart(a, b, below);
    const L = Math.hypot(dn[0], dn[1]);
    if (c.type === "coil") {
      const { k, c: loss, L: rest } = c.props;
      const D = row("D", below, `\\sqrt{${d[0]}^{2}+${d[1]}^{2}}`);
      const dv = [0, 1].map((i) => minus(b.speed[i], a.speed[i])); // prettier-ignore
      const rate = `\\frac{${n6(loss)}}{${D}}\\left(${d[0]}\\left(${dv[0]}\\right)+${d[1]}\\left(${dv[1]}\\right)\\right)`;
      const K = row("K", below, `\\frac{${n6(k)}\\left(${D}-${n6(rest)}\\right)${loss ? `+${rate}` : ""}}{${D}}`); // prettier-ignore
      const run = (dn[0] * (b.v[0] - a.v[0]) + dn[1] * (b.v[1] - a.v[1])) / L;
      const Kn = (k * (L - rest) + loss * run) / L;
      for (const i of [0, 1] as const) {
        push(a, i, 1, `${K}${d[i]}`, Kn * dn[i]);
        push(b, i, -1, `${K}${d[i]}`, Kn * dn[i]);
      }
      // the lighter end sets how fast it swings
      const light = Math.min(
        ...[a, b].flatMap((p) => p.by.map(([i]) => M[i][i] || 0.005))
      );
      quick.push(Math.sqrt(k / light), loss / light);
      continue;
    }
    const half = (L * L) / 2;
    if (c.type === "ram") {
      const { A, f, ph } = c.props;
      const amp = A / 100;
      const w = 2 * Math.PI * f;
      const own = frames.bodyOf(c.id)!.t;
      const p0 = (ph * Math.PI) / 180 + w * own;
      const mid = L / (1 + amp * Math.sin(p0));
      const angle = `\\left(${n6(p0)}+${n6(w)}${passed}\\right)`;
      const l = row("L", below, `${n6(mid)}\\left(1+${n6(amp)}\\sin${angle}\\right)`); // prettier-ignore
      const l1 = row("L", `${below}d`, `${n6(mid * amp * w)}\\cos${angle}`);
      const [r1, r2] = [mid * amp * w * Math.cos(p0), -mid * amp * w * w * Math.sin(p0)]; // prettier-ignore
      quick.push(w);
      ties.push({
        ...{ a, b, d, dn, L: `\\frac{${l}^{2}}{2}`, Ln: half },
        more: `${l1}^{2}-${n6(w * w)}${l}\\left(${l}-${n6(mid)}\\right)`,
        moren: r1 * r1 + L * r2,
        rate: `${l}${l1}`,
        raten: L * r1,
      });
      continue;
    }
    ties.push({ ...{ a, b, d, dn, L: n6(half), Ln: half }, ...rigid });
    const motor = motors.find((q) => q.bar === c.id);
    if (!motor) continue;
    // which end goes round, and which way "across" is
    const s = soleAxle(c, joints) === 0 ? 1 : -1;
    const end = s > 0 ? b : a;
    weigh(end, end, motor.J / (L * L));
    const T = fresh("T", motor.name);
    const L2 = L * L;
    const turn = (of: "speed" | "gain") =>
      row(
        of === "speed" ? "\\omega" : "\\alpha",
        `${motor.name}b`,
        `\\frac{${n6(motor.ratio)}\\left(${d[0]}\\left(${b[of][1]}-\\left(${a[of][1]}\\right)\\right)-${d[1]}\\left(${b[of][0]}-\\left(${a[of][0]}\\right)\\right)\\right)}{${n6(L2)}}`
      );
    const [speed, gain] = [turn("speed"), turn("gain")];
    const om = (dn[0] * (b.v[1] - a.v[1]) - dn[1] * (b.v[0] - a.v[0])) / L2;
    const { K, ratio } = motor;
    const current = frames.torqueAt(c.id) / (ratio * K || 1);
    const Tn = ratio * K * current - motor.b * om;
    const drag = motor.b ? `-\\frac{${n6(motor.b)}}{${n6(ratio)}}${speed}` : "";
    shafts.set(motor.id, {
      speed,
      gain,
      torque: (I) => `${T}=${n6(ratio * K)}${I}${drag}`,
    });
    push(end, 0, -s, `\\frac{${T}${d[1]}}{${n6(L2)}}`, (Tn * dn[1]) / L2);
    push(end, 1, s, `\\frac{${T}${d[0]}}{${n6(L2)}}`, (Tn * dn[0]) / L2);
  }
  // a stiff joint: the far ends of its bars stay as far apart as they are
  for (const j of joints) {
    if (!j.stiff || j.hold === "pin") continue;
    const ends = bars
      .filter((c) => isStuffed(c) && (c.a === j.id || c.b === j.id))
      .map((c) => (c.a === j.id ? c.b : c.a));
    for (const o of ends.slice(1)) {
      const [a, b] = [spots.get(ends[0])!, spots.get(o)!];
      if (!a.by.length && !b.by.length) continue;
      const { d, dn } = apart(a, b, `${names.get(ends[0])!}${names.get(o)!}k`);
      const half = (dn[0] ** 2 + dn[1] ** 2) / 2;
      ties.push({ ...{ a, b, d, dn, L: n6(half), Ln: half }, ...rigid });
    }
  }
  /** what a tie's force does to each coordinate, by its x and its y: ∂d/∂q */
  const leverOf = ({ a, b }: Tie) => {
    const J = [new Array<number>(n).fill(0), new Array<number>(n).fill(0)];
    for (const [p, s] of [[a, -1], [b, 1]] as const) // prettier-ignore
      for (const [i, x, y] of p.by) {
        J[0][i] += s * x;
        J[1][i] += s * y;
      }
    return J;
  };
  // of ties that say the same the first is enough
  const kept = independent(
    ties.map((q) => {
      const [X, Y] = leverOf(q);
      return Float64Array.from(X, (x, i) => (x * q.dn[0] + Y[i] * q.dn[1]) / Math.sqrt(2 * q.Ln)); // prettier-ignore
    })
  ).map((i) => ties[i]);
  const m = kept.length;
  if (m > 16) return null;
  // `solve` works in place, and what it is given is still needed
  const invert = (right: number[]) =>
    solve(
      M.map((r) => [...r]),
      [...right]
    );
  const levers = kept.map(leverOf);
  /** W times the lever of each tie, along x and y */
  const gives = levers.map((J) => J.map(invert));
  const rest = invert(steady);
  const pushes = moving.map((p) => ({ ...p, w: invert(p.k) }));
  if (!rest || pushes.some((p) => !p.w) || gives.some((p) => p.some((q) => !q)))
    return null;
  // what each coordinate would gain without the bars' forces
  const loose = free.map((f, i) =>
    row(
      "U",
      f.z.replace(/^a_\{(.*)\}$/, "$1"),
      sum([
        Math.abs(rest[i]) > 1e-13 ? n6(rest[i]) : "",
        ...pushes.map((p) => by(p.w![i], p.text)),
      ])
    )
  );
  const loosen = free.map(
    (_, i) => rest[i] + pushes.reduce((s, p) => s + p.w![i] * p.now, 0)
  );
  const dotted = (k: number, l: number) =>
    [0, 1].map((x) =>
      [0, 1].map((y) =>
        levers[k][x].reduce((s, e, i) => s + e * gives[l][y]![i], 0)
      )
    );
  const S: (string | null)[][] = [];
  const Sn: number[][] = [];
  kept.forEach((p, k) => {
    S.push([]);
    Sn.push([]);
    kept.forEach((q, l) => {
      const C = dotted(k, l);
      const size = Math.max(...C.flat().map(Math.abs));
      Sn[k][l] = C.reduce((s, r, x) => s + r.reduce((u, c, y) => u + c * p.dn[x] * q.dn[y], 0), 0); // prettier-ignore
      if (l < k || size < 1e-13) {
        S[k][l] = null;
        return;
      }
      const same = Math.abs(C[0][0] - C[1][1]) < 1e-12 * size && Math.abs(C[0][1]) + Math.abs(C[1][0]) < 1e-12 * size; // prettier-ignore
      const [X, Y] = p.d;
      const [U, V] = q.d;
      const text = same
        ? by(C[0][0], `${X}${U}+${Y}${V}`)
        : sum([
            by(C[0][0], `${X}${U}`, size),
            by(C[0][1], `${X}${V}`, size),
            by(C[1][0], `${Y}${U}`, size),
            by(C[1][1], `${Y}${V}`, size),
          ]);
      S[k][l] = row("A", `s${k + 1}k${l + 1}`, text);
    });
  });
  const right = kept.map((p, k) => {
    const dv = [0, 1].map((c) => row("VW"[c], `s${k + 1}`, minus(p.b.speed[c], p.a.speed[c]))); // prettier-ignore
    const dvn = [0, 1].map((c) => p.b.v[c] - p.a.v[c]);
    // d·(what the ends gain without this force)
    const gain = [0, 1].map((c) =>
      sum([
        ...levers[k][c].map((e, i) => by(e, loose[i])),
        ...([[p.a, -1], [p.b, 1]] as const).map(([o, s]) => o.by.length ? "" : by(s, o.gain[c])), // prettier-ignore
      ])
    );
    const gainn = [0, 1].map(
      (c) =>
        levers[k][c].reduce((s, e, i) => s + e * loosen[i], 0) +
        (p.b.by.length ? 0 : p.b.a[c]) -
        (p.a.by.length ? 0 : p.a.a[c])
    );
    const [X, Y] = p.d;
    const [x, y] = p.dn;
    const off = `${2 * BACK}\\left(${X}${dv[0]}+${Y}${dv[1]}${p.rate && `-${p.rate}`}\\right)+${BACK ** 2}\\left(\\frac{${X}^{2}+${Y}^{2}}{2}-${p.L}\\right)`;
    const text = row(
      "B",
      `s${k + 1}`,
      `-\\left(${X}\\left(${gain[0]}\\right)+${Y}\\left(${gain[1]}\\right)+${dv[0]}^{2}+${dv[1]}^{2}${p.more && `-\\left(${p.more}\\right)`}+${off}\\right)`
    );
    const run = x * dvn[0] + y * dvn[1] - p.raten;
    return {
      text,
      now: -(x * gainn[0] + y * gainn[1] + dvn[0] ** 2 + dvn[1] ** 2 - p.moren + 2 * BACK * run), // prettier-ignore
    };
  });
  // elimination: the matrix is symmetric, and positive as no tie is said twice
  const f = right.map((r) => r.text);
  for (let k = 0; k < m; k++)
    for (let i = k + 1; i < m; i++) {
      const top = S[k][i];
      if (!top) continue;
      const l = row("C", `s${i + 1}k${k + 1}`, `\\frac{${top}}{${S[k][k]!}}`);
      for (let j = i; j < m; j++)
        if (S[k][j])
          S[i][j] = row("A", `s${i + 1}k${j + 1}`, `${S[i][j] ?? ""}-${l}${S[k][j]!}`); // prettier-ignore
      f[i] = row("B", `s${i + 1}`, `${f[i]}-${l}${f[k]}`);
      if (work.length > 400) return null;
    }
  const force = new Array<string>(m);
  for (let k = m - 1; k >= 0; k--) {
    const later = force.map((s, j) => (j > k && S[k][j] ? `-${S[k][j]!}${s}` : "")); // prettier-ignore
    force[k] = row("G", `s${k + 1}`, `\\frac{${f[k]}${later.join("")}}{${S[k][k]!}}`); // prettier-ignore
  }
  const forces = m
    ? solve(
        Sn.map((r) => [...r]),
        right.map((r) => r.now)
      )
    : [];
  if (!forces) return null;
  free.forEach((o, i) => {
    const size = Math.max(...gives.flat().map((w) => Math.abs(w![i])), 1e-300);
    work.push(
      `${o.z}=${sum([
        loose[i],
        ...kept.map((p, k) => {
          const inner = sum([0, 1].map((c) => by(gives[k][c]![i], p.d[c], size))); // prettier-ignore
          return inner === "0" ? "" : `${force[k]}\\left(${inner}\\right)`;
        }),
      ])}`
    );
    o.gain = loosen[i] + kept.reduce((s, p, k) => s + forces[k] * (gives[k][0]![i] * p.dn[0] + gives[k][1]![i] * p.dn[1]), 0); // prettier-ignore
  });

  // ---------------------------------------------------------------- to be seen
  const point = new Map<string, string>();
  for (const j of joints) {
    const s = fresh("P", names.get(j.id));
    const [x, y] = spots.get(j.id)!.text;
    draw.push(`${s}=\\left(${x},${y}\\right)`);
    point.set(j.id, s);
  }
  for (const c of bars)
    draw.push(
      `\\operatorname{polygon}\\left(${point.get(c.a)!},${point.get(c.b)!}\\right)`
    );
  return { free, work, draw, shafts, beat: 0.1 / Math.max(1, ...quick) };
}
