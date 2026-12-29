/** Bars and joints as ink, and what of them is under the pointer. The look is the mock-up's. */
import {
  ballOf,
  isStuffed,
  type FrameBar,
  type FrameJoint,
  type StockName,
} from "../../mechanics";
import { barsAt, jointNames } from "./frameModel";
import type { Point } from "./model";
import type { Simulation } from "./Simulation";
import type { Paper } from "./symbols";

const SHADE: Record<StockName, string> = {
  steel: "#aab4c0",
  alu: "#cfd8e1",
  ti: "#b7b4bd",
  oak: "#d8b487",
  concrete: "#c9c5bd",
  cfrp: "#59626e",
  nylon: "#e9e4d2",
  rubber: "#6d5a5a",
};
const ROPE = "#4a5568";
const MASS = "#8a8a8a";
const LOW = "₀₁₂₃₄₅₆₇₈₉";
export const letterOf = ([letter, n]: readonly [string, number]) =>
  letter + (n ? String(n).replace(/\d/g, (d) => LOW[Number(d)]) : "");

/** red pulls, blue pushes; the stronger, the nearer to giving way */
const heat = (u: number, N: number) =>
  `rgba(${N > 0 ? "214, 48, 49" : "37, 99, 235"}, ${Math.min(1, Math.sqrt(Math.max(0, u)))})`;

/** how wide a bar is on the screen: thin ones are drawn wider than they are, to be seen */
const widthOf = (bar: FrameBar, scale: number) =>
  isStuffed(bar)
    ? Math.max(
        bar.type === "cord" ? 1.8 : 6,
        Math.min(26, (bar.props.d / 1000) * scale)
      )
    : 2;

type Ctx = CanvasRenderingContext2D;
function trace(c: Ctx, way: readonly Point[], color: string, width: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  way.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
function coil(c: Ctx, [a, b]: readonly Point[], color: string) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [i, j] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const at = (u: number, s = 0): Point => [
    a[0] + u * L * i - s * j,
    a[1] + u * L * j + s * i,
  ];
  const zigzag = Array.from({ length: 10 }, (_, k) =>
    at(0.12 + 0.076 * (k + 0.5), k % 2 ? 7 : -7)
  );
  trace(c, [a, at(0.12), ...zigzag, at(0.88), b], color, 1.8);
}
/** the circle that a crank goes round in, with an arrow that says which way */
function turning(c: Ctx, [a, b]: readonly Point[], om: number, ink: string) {
  const r = Math.hypot(b[0] - a[0], b[1] - a[1]);
  c.fillStyle = "rgba(170, 180, 192, 0.22)";
  c.strokeStyle = ink;
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(a[0], a[1], r, 0, 7);
  c.fill();
  c.stroke();
  if (Math.abs(om) < 0.05 || r < 12) return;
  // angles as on the paper, counterclockwise; the canvas has them the other way round
  const t = Math.atan2(a[1] - b[1], b[0] - a[0]);
  const way = Math.sign(om);
  // the faster, the longer
  const sweep = Math.min(2.6, 0.5 + 0.35 * Math.sqrt(Math.abs(om)));
  const [from, to] = [t + 0.5 * way, t + (0.5 + sweep) * way];
  c.beginPath();
  c.arc(a[0], a[1], 0.62 * r, -from, -to, way > 0);
  c.stroke();
  const [x, y] = [
    a[0] + 0.62 * r * Math.cos(to),
    a[1] - 0.62 * r * Math.sin(to),
  ];
  const along = to + (way * Math.PI) / 2;
  c.beginPath();
  for (const e of [2.5, -2.5]) {
    c.moveTo(x, y);
    c.lineTo(x + 7 * Math.cos(along + e), y - 7 * Math.sin(along + e));
  }
  c.stroke();
}

function paintBar(
  c: Ctx,
  sim: Simulation,
  { px, scale, ink, marked }: Paper,
  bar: FrameBar,
  picked: boolean
) {
  const way = sim.frames.wayOf(bar).map(px);
  if (!way.every((p) => Math.abs(p[0]) < 1e5 && Math.abs(p[1]) < 1e5)) return;
  const line = picked ? marked : ink;
  if (bar.type === "coil") {
    coil(c, way, line);
    return;
  }
  const w = widthOf(bar, scale);
  const load = sim.frames.strain(bar);
  const N = sim.frames.forceIn(bar.id);
  if (bar.type === "cord") {
    const own = bar.stock === "rubber" ? SHADE.rubber : ROPE;
    trace(c, way, picked ? marked : own, w);
    if (load > 2e-3 && !picked) trace(c, way, heat(load, 1), w + 0.6);
    return;
  }
  if (bar.type === "crank") {
    const om = sim.t > 0 ? sim.frames.speedAt(bar.id) : 2 * Math.PI * bar.props.rps; // prettier-ignore
    const byCircuit = sim.machine.comps.some((o) => o.drives === bar.id);
    turning(c, way, byCircuit && !sim.t ? 0 : om, line);
  }
  trace(c, way, line, w + 2.4);
  trace(c, way, SHADE[bar.stock], w);
  if (load > 1e-4) trace(c, way, heat(load, N), w);
  if (bar.type !== "ram") return;
  const [a, b] = [way[0], way[way.length - 1]];
  const sleeve = [a, [a[0] + 0.55 * (b[0] - a[0]), a[1] + 0.55 * (b[1] - a[1])] as Point]; // prettier-ignore
  trace(c, sleeve, line, w + 8);
  trace(c, sleeve, "#7b8794", w + 5.6);
}

const gap = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** the ways that bars leave a joint as it is built, on the canvas, rad. What goes all round has none */
function waysAt({ machine }: Simulation, joint: FrameJoint) {
  return barsAt(machine, joint.id).flatMap((bar) => {
    const turns =
      bar.type === "crank" || machine.comps.some((c) => c.drives === bar.id);
    if (turns) return [];
    if (bar.type === "cord") return [Math.PI / 2];
    const far = bar.a === joint.id ? bar.b : bar.a;
    const o = machine.joints.find((k) => k.id === far)!;
    return [Math.atan2(joint.y - o.y, o.x - joint.x)];
  });
}
/**
 * How far a support is turned: it stands below, or where no bar goes. That is settled by how things are
 * built and not by how they move, so that it stays where it is
 */
function clearOf(sim: Simulation, joint: FrameJoint) {
  if (joint.hold === "slide") return (-joint.props.ang * Math.PI) / 180;
  const ways = waysAt(sim, joint);
  const off = (turn: number) =>
    Math.min(3, ...ways.map((a) => gap(a, turn + Math.PI / 2)));
  const turns = [0, Math.PI, -Math.PI / 2, Math.PI / 2];
  return (
    turns.find((t) => off(t) > 0.9) ??
    turns.reduce((a, b) => (off(b) > off(a) + 0.05 ? b : a))
  );
}
/** where the letter of a held joint goes: away from its support and its bars */
function letterWay(sim: Simulation, joint: FrameJoint): Point {
  const taken = [clearOf(sim, joint) + Math.PI / 2, ...waysAt(sim, joint)];
  const free = (a: number) => Math.min(...taken.map((b) => gap(a, b)));
  const best = [-3, -1, 0, 4, -2, 1, 3, 2]
    .map((k) => (k * Math.PI) / 4)
    .reduce((a, b) => (free(b) > free(a) + 0.05 ? b : a));
  return [Math.cos(best), Math.sin(best)];
}

function paintJoint(
  c: Ctx,
  sim: Simulation,
  { px, scale, ink, marked }: Paper,
  joint: FrameJoint,
  picked: boolean
) {
  const [X, Y] = px(sim.frames.posOf(joint.id)!);
  c.strokeStyle = picked ? marked : ink;
  c.lineWidth = 1.8;
  c.fillStyle = "#fff";
  if (joint.hold !== "free") {
    const slides = joint.hold === "slide";
    c.save();
    c.translate(X, Y);
    c.rotate(clearOf(sim, joint));
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-10, 16);
    c.lineTo(10, 16);
    c.closePath();
    c.fill();
    if (slides)
      for (const x of [-5.5, 5.5]) {
        c.moveTo(x + 3.2, 19.5);
        c.arc(x, 19.5, 3.2, 0, 7);
      }
    const y = slides ? 23.5 : 16;
    c.moveTo(-15, y);
    c.lineTo(15, y);
    for (let x = -12; x <= 15; x += 6) {
      c.moveTo(x, y);
      c.lineTo(x - 5, y + 6);
    }
    c.stroke();
    c.restore();
  }
  const ball = ballOf(joint);
  const r = ball ? Math.max(7, ball * scale) : 5;
  c.fillStyle = ball ? MASS : "#fff";
  c.beginPath();
  if (joint.stiff && !ball) c.rect(X - 6, Y - 6, 12, 12);
  else c.arc(X, Y, r, 0, 7);
  c.fill();
  c.stroke();
  // a stiff joint with a weight on it is still to be told from a free one
  if (joint.stiff && ball) c.strokeRect(X - 4, Y - 4, 8, 8);
}

export function paintFrames(
  c: Ctx,
  sim: Simulation,
  paper: Paper,
  { chosen, plain }: { chosen: string | null; plain?: boolean }
) {
  const { joints, bars } = sim.machine;
  if (!joints.length) return;
  c.setLineDash([]);
  c.lineJoin = c.lineCap = "round";
  // a crank's circle lies under what it drives
  const low = (b: FrameBar) => (b.type === "crank" ? 0 : 1);
  for (const bar of [...bars].sort((a, b) => low(a) - low(b)))
    paintBar(c, sim, paper, bar, chosen === bar.id);
  for (const joint of joints)
    paintJoint(c, sim, paper, joint, chosen === joint.id);
  if (plain === true || joints.length > 26) return;
  // their letters, on the side where fewest bars are
  const names = jointNames(joints);
  c.font = `13px ${paper.font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = 3;
  c.strokeStyle = "rgba(255, 255, 255, 0.85)";
  c.fillStyle = paper.ink;
  for (const joint of joints) {
    const [x, y] = paper.px(sim.frames.posOf(joint.id)!);
    const away = (): Point =>
      barsAt(sim.machine, joint.id).reduce<Point>(
        ([sx, sy], bar) => {
          const way = sim.frames.wayOf(bar).map(paper.px);
          const [a, b] = bar.a === joint.id ? way[1] : way[way.length - 2];
          const l = Math.hypot(a - x, b - y) || 1;
          return [sx - (a - x) / l, sy - (b - y) / l];
        },
        [0.3, -0.4]
      );
    const [ux, uy] = joint.hold === "free" ? away() : letterWay(sim, joint);
    const l = Math.hypot(ux, uy) || 1;
    const far = 13 + Math.max(5, ballOf(joint) * paper.scale);
    const text = letterOf(names.get(joint.id)!);
    const at: Point = [x + (far * ux) / l, y + (far * uy) / l];
    c.strokeText(text, ...at);
    c.fillText(text, ...at);
  }
}

/** the joint here, or else the bar; `reach` in pixels */
export function hitFrame(
  sim: Simulation,
  scale: number,
  at: Point,
  what: "joint" | "any" = "any"
): { id: string; joint: boolean } | undefined {
  const { joints, bars } = sim.machine;
  let best: string | undefined;
  let least = Infinity;
  const far = ([x, y]: Point) => Math.hypot(x - at[0], y - at[1]) * scale;
  for (const j of joints) {
    const d = far(sim.frames.posOf(j.id)!);
    if (d < least && d < Math.max(12, ballOf(j) * scale + 3))
      [best, least] = [j.id, d];
  }
  if (best !== undefined) return { id: best, joint: true };
  if (what === "joint") return undefined;
  for (const bar of bars) {
    const way = sim.frames.wayOf(bar);
    const reach = Math.max(8, widthOf(bar, scale) / 2 + 3);
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1], way[i]];
      const [vx, vy] = [b[0] - a[0], b[1] - a[1]];
      const s = ((at[0] - a[0]) * vx + (at[1] - a[1]) * vy) / (vx * vx + vy * vy || 1); // prettier-ignore
      const k = Math.min(1, Math.max(0, s));
      const d = far([a[0] + k * vx, a[1] + k * vy]);
      if (d < least && d < reach) [best, least] = [bar.id, d];
    }
  }
  return best === undefined ? undefined : { id: best, joint: false };
}
