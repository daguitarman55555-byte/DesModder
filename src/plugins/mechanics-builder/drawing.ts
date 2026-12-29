/**
 * The machine as ink on a canvas over the graph paper.
 *
 * Painted, not written as Desmos rows: a row that changes is parsed and compiled again, and one cart of
 * rows took 60 ms a picture in the mock-up, where this takes a fraction of one. The look is the mock-up's.
 *
 * Lines of one style are gathered in one path and stroked once.
 */
import {
  closest,
  halfSize,
  trace,
  blockSize,
  bobSize,
  teethOf,
  toothAngles,
  type Part,
} from "../../mechanics";
import {
  isFree,
  isRail,
  isBob,
  isGuide,
  type Placed,
  type Point,
} from "./model";
import { paintFrames } from "./frameDrawing";
import { shapeOf, type Simulation } from "./Simulation";
import { paintCircuit, paintHeld, type Paper } from "./symbols";
import { strength, type Trail } from "./trails";
import type { Flow } from "./wiring";

const INK = "#1a1a1a";
const METAL = "#8a8a8a";
const CHOSEN = "#d53f8c";
const FONT = "system-ui, sans-serif";

export interface View {
  left: number;
  right: number;
  bottom: number;
  top: number;
  /** of the paper on the screen, CSS pixels */
  width: number;
  height: number;
}
export interface Look {
  chosen: string | null;
  angles: boolean;
  /** the last places of each bob and joint, oldest first */
  trails: ReadonlyMap<string, Trail>;
  /** the pointer, while a tool is in hand */
  ghost?: { from: readonly Point[]; to: Point };
  /** the charges on their way through the wires */
  flow?: Flow;
  /** a part of a circuit that is still in the hand */
  held?: Placed;
  /** without names and values: for the small pictures in the panel */
  plain?: boolean;
}

const LOW = "₀₁₂₃₄₅₆₇₈₉";
const sub = (n = 0) =>
  String(n).replace(/\d/g, (digit) => LOW[Number(digit)] ?? "");

export const trackOf = (cart: Part) =>
  cart.props.y - cart.props.h / 2 - 2 * cart.props.rw;

export const BLOCKS = ["a", "b"] as const;

/** the two ends of a spring between carts, or from a wall to one */
export function springEnds(sim: Simulation, p: Part): [Point, Point] {
  if (p.path) return [sim.tie(p.path[0]), sim.tie(p.path[1])];
  const a = sim.part(p.parent)!;
  const [x, y] = sim.posOf(a.id)!;
  const half = a.props.w / 2;
  const b = sim.part(p.other);
  if (b) {
    const [bx, by] = sim.posOf(b.id)!;
    return x <= bx
      ? [
          [x + half, y],
          [bx - b.props.w / 2, by],
        ]
      : [
          [bx + b.props.w / 2, by],
          [x - half, y],
        ];
  }
  return p.props.side === 1
    ? [
        [x + half, y],
        [p.props.d, y],
      ]
    : [
        [p.props.d, y],
        [x - half, y],
      ];
}

/** where the middle of a part is: of a rod or a spring with a bob, the bob's. A rope and the ground have none */
export function centreOf(sim: Simulation, p: Part): Point | undefined {
  if (p.type === "rope" || p.type === "ground") return undefined;
  // the axle of a gear is kept finer than the equations have it
  if (p.type === "gear") return [p.props.x, p.props.y];
  if (p.type !== "spring") return sim.posOf(p.id);
  const [a, b] = springEnds(sim, p);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** everything of one style, stroked together */
class Pen {
  readonly path = new Path2D();
  constructor(private readonly at: (p: Point) => Point) {}
  line(...points: Point[]) {
    points.forEach((p, i) => {
      const [x, y] = this.at(p);
      if (i) this.path.lineTo(x, y);
      else this.path.moveTo(x, y);
    });
  }
  ring([x, y]: Point, r: number) {
    const [cx, cy] = this.at([x, y]);
    const [ex] = this.at([x + r, y]);
    this.path.moveTo(ex, cy);
    this.path.arc(cx, cy, Math.abs(ex - cx), 0, 7);
  }
}

/** from a to b: how far, the way along and the way across */
function along(a: Point, b: Point) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.sqrt(dx * dx + dy * dy) || 1e-9;
  const u: Point = [dx / length, dy / length];
  const go = (s: number, side: number): Point => [
    a[0] + s * u[0] - side * u[1],
    a[1] + s * u[1] + side * u[0],
  ];
  return { length, go };
}

/** a coil as the sheets draw one: loops that overlap */
function coil(pen: Pen, a: Point, b: Point, loops: number, r: number, off = 0) {
  const { length, go } = along(a, b);
  const lead = Math.min(0.14, length * 0.15);
  const pitch = Math.max(length - 2 * lead, 1e-3) / (2 * Math.PI * loops);
  const points = [go(0, off), go(lead, off)];
  const steps = loops * 18;
  for (let i = 0; i <= steps; i++) {
    const turn = (2 * Math.PI * loops * i) / steps;
    const s = lead + pitch * turn - r * 0.85 * Math.sin(turn);
    points.push(
      go(Math.min(Math.max(s, lead), length - lead), off - r * Math.cos(turn))
    );
  }
  pen.line(...points, go(length - lead, off), go(length, off));
}

function dashpot(pen: Pen, a: Point, b: Point, off: number, r = 0.08) {
  const { length, go } = along(a, b);
  const back = length * 0.35;
  const front = length * 0.72;
  const piston = length * 0.55;
  pen.line(go(0, off), go(back, off));
  pen.line(
    go(front, off - r),
    go(back, off - r),
    go(back, off + r),
    go(front, off + r)
  );
  pen.line(go(piston, off - r * 0.75), go(piston, off + r * 0.75));
  pen.line(go(piston, off), go(length, off));
}

/** as many loops as fill it at rest: a spring that stretches keeps its loops */
const loopsOf = (rest: number) =>
  Math.max(5, Math.min(24, Math.round(rest / 0.17)));

/** a coil, and beside it a dashpot where there is damping */
function link(
  spring: Pen,
  thin: Pen,
  [a, b]: [Point, Point],
  damped: boolean,
  loops: number
) {
  if (!damped) {
    coil(spring, a, b, loops, 0.1);
    return;
  }
  coil(spring, a, b, loops, 0.08, 0.115);
  dashpot(thin, a, b, -0.115);
  const { length, go } = along(a, b);
  thin.line(go(0, -0.115), go(0, 0.115));
  thin.line(go(length, -0.115), go(length, 0.115));
}

/** a support: a line with ticks on the side that `out` points to */
function hatch(pen: Pen, a: Point, b: Point, out: Point, gap: number) {
  const { length, go } = along(a, b);
  pen.line(a, b);
  const count = Math.min(400, Math.floor(length / gap));
  for (let i = 0; i < count; i++) {
    const p = go((i + 0.5) * gap, 0);
    const q = go((i - 0.4) * gap, 0);
    pen.line(p, [q[0] + out[0] * gap * 0.9, q[1] + out[1] * gap * 0.9]);
  }
}

/**
 * Ground of any shape, with its ticks on the side where the earth is: inside what is closed, and below
 * the rest. Only what is on the page is drawn.
 */
function terrain(
  line: Pen,
  ticks: Pen,
  p: Part,
  { left, right, bottom, top }: View,
  gap: number
) {
  const own = p.line!;
  const end = own[own.length - 1];
  const closed = own[0][0] === end[0] && own[0][1] === end[1];
  let area = 0;
  own.forEach(([x, y], i) => {
    const [a, b] = own[(i + 1) % own.length];
    area += x * b - y * a;
  });
  const side = closed ? Math.sign(area) || 1 : end[0] < own[0][0] ? 1 : -1;
  const far = 2 * gap;
  for (const way of trace(shapeOf(p)!)) {
    let gone = 0;
    way.slice(1).forEach((b, i) => {
      const a = way[i];
      const { length, go } = along(a, b);
      // the part of it that is on the page
      let [from, to] = [0, length];
      for (const [at, u, lo, hi] of [
        [a[0], (b[0] - a[0]) / length, left - far, right + far],
        [a[1], (b[1] - a[1]) / length, bottom - far, top + far],
      ]) {
        if (Math.abs(u) < 1e-12) {
          if (at < lo || at > hi) to = -1;
          continue;
        }
        const [s, t] = [(lo - at) / u, (hi - at) / u];
        from = Math.max(from, Math.min(s, t));
        to = Math.min(to, Math.max(s, t));
      }
      if (to > from) {
        line.line(go(from, 0), go(to, 0));
        const first = Math.ceil((gone + from) / gap);
        const last = Math.min(first + 600, Math.floor((gone + to) / gap));
        for (let k = first; k <= last; k++) {
          const s = k * gap - gone;
          ticks.line(go(s, 0), go(s - 0.9 * gap, side * 0.9 * gap));
        }
      }
      gone += length;
    });
  }
}

/** one trail, fainter the longer ago it was there */
function wake(
  c: CanvasRenderingContext2D,
  { at, lasts }: Trail,
  now: number,
  color: string,
  px: (p: Point) => Point
) {
  c.strokeStyle = color;
  c.lineWidth = 1.8;
  c.setLineDash([]);
  const n = at.length / 3;
  const LEVELS = 16;
  let level = -1;
  for (let i = 1; i < n; i++) {
    const own = Math.ceil(
      LEVELS * strength(now - (at[3 * i - 1] + at[3 * i + 2]) / 2, lasts)
    );
    if (own !== level) {
      if (level > 0) c.stroke();
      level = own;
      c.globalAlpha = (0.85 * level) / LEVELS;
      c.beginPath();
      if (level) c.moveTo(...px([at[3 * i - 3], at[3 * i - 2]]));
    }
    if (level) c.lineTo(...px([at[3 * i], at[3 * i + 1]]));
  }
  if (level > 0) c.stroke();
  c.globalAlpha = 1;
}
/** the calculator's own colours, so that two trails are told apart */
/** which of its kind it is, from 0 */
const countOf = (sim: Simulation, id: string) => {
  const k = sim.machine.joints.findIndex((j) => j.id === id);
  return k < 0 ? (sim.sys.number.get(id) ?? 1) - 1 : k;
};
const TRAILS = ["#2d70b3", "#c74440", "#388c46", "#6042a6", "#fa7e19"];

/** the outline of a gear, with a tooth in the direction a */
function teeth([x, y]: Point, r: number, a: number) {
  const count = teethOf(r);
  const step = (2 * Math.PI) / count;
  // two gears touch halfway up their teeth, whatever their sizes are
  const t = 0.022;
  const points: Point[] = [];
  for (let i = 0; i <= count; i++)
    for (const [turn, far] of [
      [-0.5, r - t],
      [-0.22, r + t],
      [0.22, r + t],
      [0.5, r - t],
    ]) {
      const b = a + (i + turn) * step;
      points.push([x + far * Math.cos(b), y + far * Math.sin(b)]);
    }
  return points;
}

/** a stretch of rope with some length to spare hangs in a bow */
function bow(from: Point, to: Point, spare: number, side: number): Point[] {
  const { length, go } = along(from, to);
  const deep = Math.min(0.6, (2 * Math.sqrt(spare * length)) / Math.PI);
  return Array.from({ length: 17 }, (_, i) =>
    go((length * i) / 16, side * deep * Math.sin((Math.PI * i) / 16))
  );
}
/** the rope and the blocks of a pulley that has been let go */
function freeRope(sim: Simulation, p: Part, above: number): Point[] {
  const v = sim.winch(p.id)!;
  const { x, y, R, m1, m2 } = p.props;
  const [A, B] = BLOCKS.map((s) => sim.posOf(`${p.id}:${s}`)!);
  const on = (a: number): Point => [x + R * Math.cos(a), y + R * Math.sin(a)];
  /** where the rope leaves a block that hangs toward `to` */
  const edge = (c: Point, m: number, to: Point) => {
    const { length, go } = along(c, to);
    return go(Math.min(length, blockSize(m) / 2), 0);
  };
  let rope: Point[];
  if (v.on) {
    const [a, b] = [on(v.ta), on(v.tb)];
    const arc = Array.from({ length: 25 }, (_, i) =>
      on(v.ta + ((v.tb - v.ta) * i) / 24)
    );
    rope = [
      ...bow(edge(A, m1, a), a, v.slack / 2, 1),
      ...arc,
      ...bow(b, edge(B, m2, b), v.slack / 2, 1),
    ];
  } else
    rope = bow(
      edge(A, m1, B),
      edge(B, m2, A),
      v.slack,
      // it hangs down, whichever of the two is on the left
      A[0] < B[0] ? -1 : 1
    );
  // what is over lies on the ground
  return rope.map(([a, b]) => [
    a,
    Math.max(b, sim.below(a, p.props.y) + above),
  ]);
}

export function draw(
  c: CanvasRenderingContext2D,
  sim: Simulation,
  view: View,
  look: Look
) {
  const { parts } = sim.machine;
  const sx = view.width / (view.right - view.left);
  const sy = view.height / (view.top - view.bottom);
  const px = ([x, y]: Point): Point => [
    (x - view.left) * sx,
    (view.top - y) * sy,
  ];
  const pens = {
    hatch: new Pen(px),
    thin: new Pen(px),
    thick: new Pen(px),
    dashed: new Pen(px),
    chosen: new Pen(px),
    spring: new Pen(px),
    pins: new Pen(px),
    rope: new Pen(px),
    slack: new Pen(px),
  };
  const words: [Point, string, number][] = [];
  const say = (at: Point, text: string, size = 15) =>
    words.push([at, text, size]);
  const stroke = (pen: Pen, color: string, width: number, dash?: number[]) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash ?? []);
    c.stroke(pen.path);
  };
  const fill = (corners: Point[], picked: boolean, opacity: number) => {
    const pen = new Pen(px);
    pen.line(...corners);
    pen.path.closePath();
    c.globalAlpha = opacity;
    c.fillStyle = picked ? CHOSEN : METAL;
    c.fill(pen.path);
    c.globalAlpha = 1;
    stroke(pen, picked ? CHOSEN : INK, 2);
  };
  const box = (id: string, w: number, h: number): Point[] => [
    sim.local(id, -w, -h),
    sim.local(id, w, -h),
    sim.local(id, w, h),
    sim.local(id, -w, h),
  ];
  const { left, right } = view;
  /** a floor has no end; its ticks stay as far apart on the screen at every zoom */
  const floor = (y: number) => {
    const from = Math.floor(left / gap) * gap;
    hatch(pens.hatch, [from, y], [right + gap, y], [0, -1], gap);
  };

  /** a ceiling with something hanging from it */
  const ceiling = (x0: number, x1: number, y: number) =>
    hatch(pens.hatch, [x0, y], [x1, y], [0, 1], 0.17);
  const ropes = sim.ropes();
  const tooth = new Map(
    sim.trains.flatMap((t) => [
      ...toothAngles(t, sim.gearOf(t.gears[0].id).angle),
    ])
  );

  c.lineJoin = c.lineCap = "round";
  const gap = 2 ** Math.round(Math.log2(15 / sx));
  const floors = new Set<number>();
  for (const { part, ...trail } of look.trails.values())
    wake(
      c,
      { part, ...trail },
      sim.t,
      TRAILS[countOf(sim, part) % TRAILS.length],
      px
    );
  for (const p of parts) {
    const n = sub(sim.sys.number.get(p.id));
    const picked = look.chosen === p.id;
    const spring = picked ? pens.chosen : pens.spring;
    switch (p.type) {
      case "ground":
        if (p.line) {
          terrain(picked ? pens.chosen : pens.thick, pens.hatch, p, view, gap);
          break;
        }
        floors.add(p.props.y);
        if (picked) pens.chosen.line([left, p.props.y], [right, p.props.y]);
        break;
      case "anchor": {
        const { x, y } = p.props;
        const pen = picked ? pens.chosen : pens.thick;
        if (p.props.side === 1) {
          hatch(
            pens.hatch,
            [x - 0.34, y - 0.3],
            [x - 0.34, y + 0.3],
            [-1, 0],
            0.15
          );
          pen.line([x - 0.34, y - 0.2], [x, y], [x - 0.34, y + 0.2]);
        } else {
          ceiling(x - 0.45, x + 0.45, y + 0.3);
          pen.line([x, y + 0.3], [x, y + 0.08]);
        }
        pens.pins.ring([x, y], 0.08);
        break;
      }
      case "cart": {
        const { w, h, rw } = p.props;
        if (isGuide(p)) {
          // the walls of a channel, the upper one only where it is closed
          const [x, y] = sim.posOf(p.id)!;
          const [l, r, b, t] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
          const walls: [Point, Point, Point][] = [
            [[l, b], [l, t], [-1, 0]], // prettier-ignore
            [[r, b], [r, t], [1, 0]], // prettier-ignore
            [[l, b], [r, b], [0, -1]], // prettier-ignore
          ];
          if (p.props.channel === 1) walls.push([[l, t], [r, t], [0, 1]]); // prettier-ignore
          for (const [from, to, out] of walls) {
            hatch(pens.hatch, from, to, out, 0.16);
            (picked ? pens.chosen : pens.thick).line(from, to);
          }
          break;
        }
        const rail = isRail(p);
        if (rail) pens.thin.line([left, trackOf(p)], [right, trackOf(p)]);
        fill(box(p.id, w / 2, h / 2), picked, 0.45);
        for (const side of [-0.32, 0.32]) {
          const roll = rail
            ? -sim.q[sim.index(p.id, "x")] / rw
            : sim.q[sim.index(p.id, side < 0 ? "wa" : "wb")];
          const hub = sim.local(p.id, side * w, -h / 2 - rw);
          pens.thick.ring(hub, rw);
          pens.pins.ring(hub, rw * 0.18);
          for (let k = 0; k < 3; k++) {
            const a = roll + (k * Math.PI) / 3;
            const ux = Math.cos(a) * rw * 0.92;
            const uy = Math.sin(a) * rw * 0.92;
            pens.thin.line(
              [hub[0] - ux, hub[1] - uy],
              [hub[0] + ux, hub[1] + uy]
            );
          }
        }
        // over its corner where a joint or a block fills the middle
        const full = parts.some(
          (x) => x.parent === p.id && x.type !== "spring"
        );
        say(
          sim.local(p.id, full ? 0.1 - w / 2 : 0, full ? h / 2 + 0.17 : 0),
          `M${n}`
        );
        break;
      }
      case "slider": {
        const [w, h] = halfSize(p);
        if (isFree(p)) {
          fill(box(p.id, w, h), picked, 0.75);
          say(sim.posOf(p.id)!, `m${n}`);
          break;
        }
        const upright = p.props.dir === 1;
        const reach = p.props.hx ?? (upright ? 0.9 : 0.95);
        const { ox, oy } = p.props;
        const home: Point = upright ? [ox, oy - reach] : [ox - reach, oy];
        if (p.props.k) {
          const from = sim.local(p.parent!, ...home);
          const to = sim.local(p.id, upright ? 0 : -w, upright ? -h : 0);
          link(spring, pens.thin, [from, to], p.props.c > 0, 6);
          pens.thick.line(
            sim.local(
              p.parent!,
              home[0] - (upright ? 0.2 : 0),
              home[1] - (upright ? 0 : 0.2)
            ),
            sim.local(
              p.parent!,
              home[0] + (upright ? 0.2 : 0),
              home[1] + (upright ? 0 : 0.2)
            )
          );
        }
        fill(box(p.id, w, h), picked, 0.75);
        say(sim.posOf(p.id)!, `m${n}`);
        break;
      }
      case "rod":
      case "elastic": {
        const a = sim.mountOf(p);
        const b = sim.posOf(p.id)!;
        const { length, go } = along(a, b);
        pens.pins.ring(a, 0.05);
        if (p.type === "rod") (picked ? pens.chosen : pens.thick).line(a, b);
        else {
          link(spring, pens.thin, [a, b], p.props.c > 0, loopsOf(p.props.l0));
          say(go(length / 2, 0.34), `k${n}${p.props.c ? `, c${n}` : ""}`, 12);
        }
        if (look.angles) {
          pens.dashed.line(a, [a[0], a[1] - Math.max(0.5, length * 0.6)]);
          // after whole turns the arc shows only what is left over
          const turned = sim.q[sim.index(p.id, "th")];
          const angle = turned - 2 * Math.PI * Math.round(turned / 2 / Math.PI);
          const r = Math.min(0.45, length * 0.4);
          const on = (s: number, far: number): Point => [
            a[0] + far * Math.sin(s),
            a[1] - far * Math.cos(s),
          ];
          pens.thin.line(
            ...Array.from({ length: 25 }, (_, i) => on((angle * i) / 24, r))
          );
          say(on(angle / 2, r + 0.2), `θ${n}`, 13);
        }
        break;
      }
      case "pulley": {
        const { x, y, R, m1, m2 } = p.props;
        const top = y + R + 0.55;
        ceiling(x - 0.45, x + 0.45, top);
        pens.thick.line([x, y], [x, top]);
        (picked ? pens.chosen : pens.thick).ring([x, y], R);
        pens.pins.ring([x, y], 0.05);
        // the left side going down turns it counterclockwise
        const free = sim.isLoose(p.id);
        const a = free
          ? (sim.q[sim.index(p.id, "turn")] ?? 0)
          : sim.q[sim.index(p.id, "s")] / R;
        const ux = 0.9 * R * Math.cos(a);
        const uy = 0.9 * R * Math.sin(a);
        pens.thin.line([x - ux, y - uy], [x + ux, y + uy]);
        const [A, B] = BLOCKS.map((s) => sim.posOf(`${p.id}:${s}`)!);
        if (free) pens.rope.line(...freeRope(sim, p, 1.5 / sy));
        else
          pens.rope.line(
            [A[0], A[1] + blockSize(m1) / 2],
            ...Array.from({ length: 21 }, (_, i): Point => {
              const t = Math.PI * (1 - i / 20);
              return [x + R * Math.cos(t), y + R * Math.sin(t)];
            }),
            [B[0], B[1] + blockSize(m2) / 2]
          );
        for (const [slot, m, at, way] of [
          ["a", m1, A, -1],
          ["b", m2, B, 1],
        ] as const) {
          const h = blockSize(m) / 2;
          fill(
            [
              [at[0] - h, at[1] - h],
              [at[0] + h, at[1] - h],
              [at[0] + h, at[1] + h],
              [at[0] - h, at[1] + h],
            ],
            picked,
            0.55
          );
          say([at[0] + way * (h + 0.22), at[1]], `m${n}${slot}`, 13);
        }
        break;
      }
      case "gear": {
        const { x, y, r, k } = p.props;
        const at: Point = [x, y];
        const { angle } = sim.gearOf(p.id);
        fill(teeth(at, r, tooth.get(p.id)!), picked, 0.22);
        const rim = r > 0.18 ? 0.8 * r : 0;
        if (rim) pens.thin.ring(at, rim);
        const hub = Math.min(0.06, 0.3 * r);
        for (let i = 0; i < 4; i++) {
          const [ux, uy] = [
            Math.cos(angle + (i * Math.PI) / 2),
            Math.sin(angle + (i * Math.PI) / 2),
          ];
          const to = rim || 0.7 * r;
          pens.thin.line(
            [x + hub * ux, y + hub * uy],
            [x + to * ux, y + to * uy]
          );
          // a hole on the first spoke tells how far it has turned
          if (!i && rim)
            pens.pins.ring([x + 0.6 * r * ux, y + 0.6 * r * uy], 0.07 * r);
        }
        pens.pins.ring(at, hub);
        // the torsion spring
        if (k)
          pens.thin.line(
            ...Array.from({ length: 61 }, (_, i): Point => {
              const t = (i / 60) * 4 * Math.PI + angle;
              const out = hub + ((0.45 * r - hub) * i) / 60;
              return [x + out * Math.cos(t), y + out * Math.sin(t)];
            })
          );
        say([x, y - 0.42 * r], `m${n}`, 13);
        break;
      }
      case "idler": {
        const at = sim.posOf(p.id)!;
        const { r } = p.props;
        const pen = picked ? pens.chosen : pens.spring;
        pen.ring(at, r);
        pen.ring(at, r * 0.55);
        pens.pins.ring(at, Math.max(0.03, r * 0.18));
        const host = sim.part(p.parent)!;
        if (host.type === "anchor") {
          // its fork, up to the ceiling
          if (host.props.side !== 1)
            for (const side of [-0.6, 0.6])
              pens.thin.line(at, [at[0] + side * r, at[1] + 0.3]);
        } else {
          const foot = at[1] - 2.2 * r;
          for (const side of [-0.8, 0.8])
            pens.thin.line(at, [at[0] + side * r, foot]);
          pens.thin.line([at[0] - 1.1 * r, foot], [at[0] + 1.1 * r, foot]);
        }
        break;
      }
      case "rope": {
        const way = ropes.get(p.id);
        if (!way) break;
        // drawn taut until it really hangs loose, by a millimetre
        const spare = p.props.L0 - way.length;
        const pen = picked
          ? pens.chosen
          : spare > 1e-3
            ? pens.slack
            : pens.rope;
        for (const s of way.segs) pen.line(...s);
        // it lies on the rim, so it is drawn just outside it
        for (const a of way.arcs)
          pen.line(
            ...Array.from({ length: 25 }, (_, i): Point => {
              const t = a.a0 + ((a.a1 - a.a0) * i) / 24;
              return [
                a.cx + (a.r + 0.025) * Math.cos(t),
                a.cy + (a.r + 0.025) * Math.sin(t),
              ];
            })
          );
        const knots = [way.segs[0][0], way.segs[way.segs.length - 1][1]];
        for (const k of knots) pens.pins.ring(k, 0.045);
        if (picked) {
          const [a, b] = way.segs[Math.floor(way.segs.length / 2)];
          say(
            [(a[0] + b[0]) / 2 + 40 / sx, (a[1] + b[1]) / 2],
            spare > 1e-3
              ? `S${n} slack`
              : `S${n} = ${way.tension.toFixed(1)} N`,
            12
          );
        }
        break;
      }
      case "spring": {
        const ends = springEnds(sim, p);
        // its rest length is told from middle to middle of what it holds
        const inside = [p.parent, p.other].reduce<number>(
          (sum, id) => sum + (sim.part(id)?.props.w ?? 0) / 2,
          0
        );
        link(
          spring,
          pens.thin,
          ends,
          p.props.c > 0,
          loopsOf(p.props.s - inside)
        );
        if (p.path) for (const at of ends) pens.pins.ring(at, 0.045);
        else if (p.other == null) {
          const host = sim.part(p.parent)!;
          const { d, side } = p.props;
          hatch(
            pens.hatch,
            [d, trackOf(host)],
            [d, host.props.y + host.props.h],
            [side === 1 ? 1 : -1, 0],
            0.17
          );
        }
        say(
          p.path
            ? along(...ends).go(along(...ends).length / 2, 0.34)
            : [(ends[0][0] + ends[1][0]) / 2, ends[0][1] + 0.42],
          `k${n}${p.props.c ? `, c${n}` : ""}`,
          12
        );
        break;
      }
    }
  }
  for (const y of floors) floor(y);

  stroke(pens.dashed, "#555", 1.2, [5, 4]);
  stroke(pens.hatch, INK, 1.5);
  stroke(pens.thin, INK, 1.6);
  stroke(pens.spring, INK, 2);
  stroke(pens.rope, INK, 2.4);
  stroke(pens.slack, METAL, 2.4, [6, 5]);
  c.setLineDash([]);
  stroke(pens.thick, INK, 3);
  stroke(pens.chosen, CHOSEN, 3.2);
  c.setLineDash([]);
  c.fillStyle = "#fff";
  c.fill(pens.pins.path);
  stroke(pens.pins, INK, 2);

  // what is round lies on top
  for (const p of parts) {
    if (p.type !== "ball" && !isBob(p)) continue;
    if (!(p.props.m > 0)) continue;
    const at = sim.posOf(p.id)!;
    const [x, y] = px(at);
    const r = bobSize(p) * sx;
    const picked = look.chosen === p.id;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fillStyle = METAL;
    c.fill();
    c.strokeStyle = picked ? CHOSEN : INK;
    c.lineWidth = picked ? 3 : 1.8;
    c.stroke();
    // a line across what turns, so that it can be seen
    const spin = p.type === "ball" ? "turn" : p.props.R ? "phi" : "";
    const i = spin ? sim.index(p.id, spin) : -1;
    if (i >= 0 && r > 5) {
      const ux = 0.72 * r * Math.cos(sim.q[i]);
      const uy = -0.72 * r * Math.sin(sim.q[i]);
      c.globalAlpha = 0.55;
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x - ux, y - uy);
      c.lineTo(x + ux, y + uy);
      c.stroke();
      c.globalAlpha = 1;
    }
    c.beginPath();
    c.arc(x - r * 0.3, y - r * 0.3, r * 0.42, 3.3, 4.6);
    c.strokeStyle = "rgba(255,255,255,0.75)";
    c.lineWidth = 1.5;
    c.stroke();
    if (isBob(p))
      say(
        [at[0] + (r + 14) / sx, at[1]],
        `m${sub(sim.sys.number.get(p.id))}`,
        14
      );
  }

  const paper: Paper = { px, scale: sx, ink: INK, marked: CHOSEN, font: FONT };
  paintFrames(c, sim, paper, look);
  paintCircuit(c, sim, paper, look);
  if (look.held) paintHeld(c, paper, look.held);

  // a hand's spring, from what it holds to the pointer
  const grip = sim.held;
  if (grip) {
    const pull = new Pen(px);
    pull.line(grip.at, grip.to);
    stroke(pull, CHOSEN, 1.6, [4, 4]);
  }
  if (look.ghost) {
    const { from, to } = look.ghost;
    const pen = new Pen(px);
    if (from.length) pen.line(...from, to);
    const [x, y] = px(to);
    pen.path.moveTo(x + 7, y);
    pen.path.arc(x, y, 7, 0, 7);
    stroke(pen, CHOSEN, 1.6, [4, 4]);
  }
  c.setLineDash([]);

  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = 3;
  c.strokeStyle = "rgba(255,255,255,0.85)";
  c.fillStyle = INK;
  for (const [at, text, size] of look.plain ? [] : words) {
    const [x, y] = px(at);
    c.font = `${size}px ${FONT}`;
    c.strokeText(text, x, y);
    c.fillText(text, x, y);
  }
}

/** what is under the pointer: a part, and which piece of it where that matters */
export interface Hit {
  part: Part;
  /** pulley: "a" or "b", its blocks. gear: "rim", all of it but the axle */
  slot?: string;
}

/** what is under a place on the paper, nearest and smallest first */
export function hit(sim: Simulation, view: View, at: Point): Hit | undefined {
  const { parts } = sim.machine;
  const scale = view.width / (view.right - view.left);
  const far = (a: Point) => Math.hypot(a[0] - at[0], a[1] - at[1]) * scale;
  const fromLine = (a: Point, b: Point) => {
    const vx = b[0] - a[0];
    const vy = b[1] - a[1];
    const s =
      ((at[0] - a[0]) * vx + (at[1] - a[1]) * vy) / (vx * vx + vy * vy || 1);
    const k = Math.min(1, Math.max(0, s));
    return far([a[0] + k * vx, a[1] + k * vy]);
  };
  const near = (is: (p: Part) => boolean, reach: (p: Part) => number) => {
    let best: Part | undefined;
    let least = Infinity;
    for (const p of parts) {
      const r = is(p) ? sim.posOf(p.id) : undefined;
      const d = r ? far(r) : Infinity;
      if (d < least && d < reach(p)) {
        least = d;
        best = p;
      }
    }
    return best;
  };
  const round = (p: Part) => p.type === "ball" || isBob(p);
  const inside = (p: Part) => {
    const [x, y] = sim.toLocal(p.id, at);
    const [w, h] =
      p.type === "cart" ? [p.props.w / 2, p.props.h / 2] : halfSize(p);
    return Math.abs(x) <= w && Math.abs(y) <= h;
  };
  const block = (): Hit | undefined => {
    for (const part of parts)
      if (part.type === "pulley")
        for (const slot of BLOCKS) {
          const [x, y] = sim.posOf(`${part.id}:${slot}`)!;
          const m = slot === "a" ? part.props.m1 : part.props.m2;
          const h = Math.max(12 / scale, blockSize(m) / 2);
          if (Math.abs(x - at[0]) <= h && Math.abs(y - at[1]) <= h)
            return { part, slot };
        }
    return undefined;
  };
  const wheel = (): Hit | undefined => {
    for (const part of parts) {
      if (part.type === "pulley")
        if (far([part.props.x, part.props.y]) <= part.props.R * scale)
          return { part };
      if (part.type !== "gear") continue;
      const d = far([part.props.x, part.props.y]);
      const size = part.props.r * scale;
      if (d > size) continue;
      // by the axle it is carried, by the rest of it turned
      return d < Math.min(14, size / 2.5) ? { part } : { part, slot: "rim" };
    }
    return undefined;
  };
  const rope = () => {
    const ropes = sim.ropes();
    return parts.find((p) =>
      ropes.get(p.id)?.segs.some(([a, b]) => fromLine(a, b) < 7)
    );
  };
  const one = (part: Part | undefined) => part && { part };
  return (
    one(near(round, (p) => Math.max(14, bobSize(p) * scale + 3))) ??
    block() ??
    one(
      near(
        (p) => p.type === "idler",
        (p) => Math.max(12, p.props.r * scale + 2)
      )
    ) ??
    one(
      near(
        (p) => p.type === "anchor",
        () => 14
      )
    ) ??
    // what rides on another block lies on top of it
    one([...parts].reverse().find((p) => p.type === "slider" && inside(p))) ??
    one(
      parts.find(
        (p) => isBob(p) && fromLine(sim.mountOf(p), sim.posOf(p.id)!) < 7
      )
    ) ??
    wheel() ??
    one(rope()) ??
    one(parts.find((p) => p.type === "cart" && inside(p))) ??
    one(
      parts.find(
        (p) => p.type === "spring" && fromLine(...springEnds(sim, p)) < 9
      )
    ) ??
    one(
      parts.find(
        (p) =>
          p.type === "ground" &&
          (p.line
            ? closest(shapeOf(p)!, at[0], at[1]).d
            : Math.abs(at[1] - p.props.y)) *
            scale <
            8
      )
    )
  );
}
