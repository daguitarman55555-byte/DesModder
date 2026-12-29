/** Joints and bars on the sheet: how they are put there, taken away, joined, named and read from a save. */
import {
  BARS,
  JOINT_PROPS,
  axleEnd,
  isBarType,
  isHold,
  isStock,
  type BarType,
  type FrameBar,
  type FrameJoint,
  type FrameProp,
} from "../../mechanics";
import type { Machine, Point } from "./model";

const defaults = (specs: Record<string, FrameProp>) =>
  Object.fromEntries(Object.entries(specs).map(([k, p]) => [k, p.def]));
export const jointDefaults = () => defaults(JOINT_PROPS);
export const barDefaults = (type: BarType) => defaults(BARS[type].props);

const freshId = (letter: string, taken: readonly { id: string }[]) => {
  let n = 1;
  while (taken.some((p) => p.id === `${letter}${n}`)) n++;
  return `${letter}${n}`;
};
export const isJointId = (id: string) => /^j\d+$/.test(id);
export const isBarId = (id: string) => /^b\d+$/.test(id);
export const isFrameId = (id: string) => isJointId(id) || isBarId(id);

export function addJoint(
  machine: Machine,
  [x, y]: Point,
  extra: Partial<Omit<FrameJoint, "id" | "x" | "y">> = {}
): FrameJoint {
  const joint: FrameJoint = {
    ...{ id: freshId("j", machine.joints), x, y },
    hold: extra.hold ?? "free",
    props: { ...jointDefaults(), ...extra.props },
    ...(extra.stiff === true && { stiff: true }),
  };
  machine.joints.push(joint);
  return joint;
}
export const lengthOf = ({ joints }: Machine, { a, b }: { a: string; b: string }) => {
  const [A, B] = [a, b].map((id) => joints.find((j) => j.id === id)!);
  return Math.hypot(B.x - A.x, B.y - A.y);
}; // prettier-ignore
/** a rope is a little longer than the way it goes, and a spring as long, unless they are given a length */
export function addBar(
  machine: Machine,
  type: BarType,
  a: string,
  b: string,
  extra: Partial<Pick<FrameBar, "props" | "stock">> = {}
): FrameBar {
  const far = lengthOf(machine, { a, b });
  const props = barDefaults(type);
  if ("L" in props) props.L = +(far * (type === "cord" ? 1.05 : 1)).toFixed(4);
  const bar: FrameBar = {
    ...{ id: freshId("b", machine.bars), type, a, b },
    stock: extra.stock ?? "steel",
    props: { ...props, ...extra.props },
  };
  machine.bars.push(bar);
  return bar;
}
export const barsAt = ({ bars }: Machine, joint: string) =>
  bars.filter((c) => c.a === joint || c.b === joint);
export const isTwin = (a: FrameBar, b: FrameBar) =>
  a.type === b.type &&
  ((a.a === b.a && a.b === b.b) || (a.a === b.b && a.b === b.a));

/** what turns a bar has to have an axle: one end that is held fast */
export const canCrank = ({ joints }: Machine, bar?: FrameBar) =>
  (bar?.type === "link" || bar?.type === "crank") && axleEnd(bar, joints) >= 0;
/** motors on what they cannot turn any more get their own flywheel back */
export function unhook(machine: Machine) {
  for (const c of machine.comps)
    if (c.drives !== undefined && isBarId(c.drives)) {
      const bar = machine.bars.find((b) => b.id === c.drives);
      if (!canCrank(machine, bar)) delete c.drives;
    }
}
/** takes a joint with its bars away, or a bar. Free joints that then hold nothing go with it */
export function removeFrame(machine: Machine, id: string) {
  const gone = machine.bars.filter((c) => [c.id, c.a, c.b].includes(id));
  machine.bars = machine.bars.filter((c) => !gone.includes(c));
  const ends = new Set(gone.flatMap((c) => [c.a, c.b]));
  machine.joints = machine.joints.filter(
    (j) =>
      j.id !== id &&
      !(
        ends.has(j.id) &&
        j.hold === "free" &&
        !(j.props.m > 0) &&
        !barsAt(machine, j.id).length
      )
  );
  for (const key of Object.keys(machine.trails))
    if (isJointId(key) && !machine.joints.some((j) => j.id === key))
      Reflect.deleteProperty(machine.trails, key);
  unhook(machine);
}
/** one joint in place of two: what is held stays held, and their weights add up */
export function mergeJoints(machine: Machine, gone: string, into: string) {
  const [from, to] = [gone, into].map(
    (id) => machine.joints.find((j) => j.id === id)!
  );
  to.props.m += from.props.m;
  if (to.hold === "free" || from.hold === "pin") {
    to.hold = from.hold;
    to.props.ang = from.props.ang;
  }
  if (from.stiff) to.stiff = true;
  const bars: FrameBar[] = [];
  for (const c of machine.bars) {
    if (c.a === gone) c.a = into;
    if (c.b === gone) c.b = into;
    if (c.a !== c.b && !bars.some((o) => isTwin(o, c))) bars.push(c);
  }
  machine.bars = bars;
  machine.joints = machine.joints.filter((j) => j !== from);
  Reflect.deleteProperty(machine.trails, gone);
  unhook(machine);
}

/** A, B, …, Z, A₁: joints go by letters, as in the textbooks */
export function jointNames(joints: readonly FrameJoint[]) {
  return new Map(
    joints.map((j, i): [string, [string, number]] => [
      j.id,
      [String.fromCharCode(65 + (i % 26)), Math.floor(i / 26)],
    ])
  );
}

// ---------------------------------------------------------------- reading what was saved
const MOST = 400;
const finite = (x: unknown): x is number =>
  typeof x === "number" && Number.isFinite(x);
const record = (x: unknown): Record<string, unknown> =>
  typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {};
function readProps(raw: unknown, specs: Record<string, FrameProp>) {
  const props = defaults(specs);
  for (const [key, value] of Object.entries(record(raw)))
    if (key in props && finite(value))
      props[key] = Math.min(specs[key].max, Math.max(specs[key].min, value));
  return props;
}
export function readFrames(machine: Machine, raw: Record<string, unknown>) {
  const { joints, bars } = machine;
  const list = (x: unknown) =>
    Array.isArray(x) ? x.slice(0, MOST).map(record) : [];
  for (const j of list(raw.joints)) {
    if (typeof j.id !== "string" || !isJointId(j.id)) continue;
    if (!finite(j.x) || !finite(j.y) || joints.some((o) => o.id === j.id))
      continue;
    joints.push({
      ...{ id: j.id, x: j.x, y: j.y },
      hold: isHold(j.hold) ? j.hold : "free",
      props: readProps(j.props, JOINT_PROPS),
      ...(j.stiff === true && { stiff: true }),
    });
  }
  const there = (id: unknown): id is string => joints.some((j) => j.id === id);
  for (const c of list(raw.bars)) {
    const { id, type, a, b, stock } = c;
    if (typeof id !== "string" || !isBarId(id) || !isBarType(type)) continue;
    if (!there(a) || !there(b) || a === b || bars.some((o) => o.id === id))
      continue;
    const props = readProps(c.props, BARS[type].props);
    bars.push({
      id,
      type,
      a,
      b,
      props,
      stock: isStock(stock) ? stock : "steel",
    });
  }
}
