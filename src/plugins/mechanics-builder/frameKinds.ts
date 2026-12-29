/** What the buttons for bars and joints have to offer, and what each asks for. */
import type { BarType, Hold, StockName } from "../../mechanics";
import { addBar, addJoint } from "./frameModel";
import { emptyMachine, type Machine, type Point } from "./model";

export const FRAME_SHELF = [
  "joint",
  "link",
  "beam",
  "cord",
  "coil",
  "ram",
  "crank",
] as const;
export type FrameShelf = (typeof FRAME_SHELF)[number];

export interface FrameKind {
  name: string;
  frame: "joint" | BarType;
  props?: Record<string, number>;
  stock?: StockName;
  /** joint */
  hold?: Hold;
  stiff?: boolean;
  /** rope: how many times as long as the way that it goes */
  long?: number;
}
type More = Omit<FrameKind, "name" | "frame">;
const of =
  (frame: FrameKind["frame"]) =>
  (name: string, more: More = {}): FrameKind => ({ name, frame, ...more });
const [joint, link, beam, cord] = (
  ["joint", "link", "beam", "cord"] as const
).map(of);
const [coil, ram, crank] = (["coil", "ram", "crank"] as const).map(of);

export const FRAME_KINDS: Record<FrameShelf, readonly FrameKind[]> = {
  joint: [
    joint("Fixed pin", { hold: "pin" }),
    joint("Free joint"),
    joint("On a level rail", { hold: "slide" }),
    joint("On an upright rail", { hold: "slide", props: { ang: 90 } }),
    joint("Joint with 1 kg", { props: { m: 1 } }),
    joint("Piston, 2 kg on a rail", { hold: "slide", props: { m: 2 } }),
    joint("Stiff joint", { stiff: true }),
    joint("Clamp in a wall", { hold: "pin", stiff: true }),
  ],
  link: [
    link("Steel bar"),
    link("Thick steel bar", { props: { d: 50 } }),
    link("Aluminium bar", { stock: "alu" }),
    link("Titanium bar", { stock: "ti" }),
    link("Carbon tube", { stock: "cfrp" }),
    link("Oak pole", { stock: "oak", props: { d: 40 } }),
    link("Nylon rod", { stock: "nylon" }),
    link("Concrete strut", { stock: "concrete", props: { d: 120 } }),
  ],
  beam: [
    beam("Steel beam"),
    beam("Thin steel rule", { props: { d: 6 } }),
    beam("Aluminium beam", { stock: "alu" }),
    beam("Oak plank", { stock: "oak", props: { d: 30 } }),
    beam("Carbon fishing rod", { stock: "cfrp", props: { d: 8 } }),
    beam("Nylon rod", { stock: "nylon", props: { d: 15 } }),
    beam("Rubber hose", { stock: "rubber", props: { d: 40 } }),
  ],
  cord: [
    cord("Nylon rope", { stock: "nylon" }),
    cord("Steel cable", { stock: "steel" }),
    cord("Rope with much slack", { stock: "nylon", long: 1.5 }),
    cord("Rubber band", { stock: "rubber", long: 1 }),
    cord("Carbon string", { stock: "cfrp", props: { d: 1 }, long: 1.01 }),
  ],
  coil: [
    coil("Medium spring"),
    coil("Soft spring", { props: { k: 60, c: 0.1 } }),
    coil("Stiff spring", { props: { k: 5000, c: 2 } }),
    coil("Shock absorber", { props: { k: 2000, c: 80 } }),
    coil("Damper alone", { props: { k: 0, c: 60 } }),
  ],
  ram: [
    ram("Slow ram"),
    ram("Fast ram", { props: { f: 3, A: 8 } }),
    ram("Long stroke", { props: { A: 35, f: 0.25 } }),
    ram("Shaker, 20 a second", { props: { A: 1, f: 20 } }),
  ],
  crank: [
    crank("Slow crank"),
    crank("Fast crank", { props: { rps: 3 } }),
    crank("The other way round", { props: { rps: -0.5 } }),
    crank("Weak motor", { props: { T: 5 } }),
    crank("Strong motor", { props: { T: 5000, d: 40 } }),
  ],
};
export const FRAME_NAMES: Record<FrameShelf, string> = {
  joint: "Joint",
  link: "Bar",
  beam: "Beam that bends",
  cord: "Hanging rope",
  coil: "Coil spring",
  ram: "Ram",
  crank: "Crank",
};
/** what these are nothing without: their first end is held where nothing else is */
export const HELD: ReadonlySet<FrameKind["frame"]> = new Set([
  "cord",
  "coil",
  "ram",
  "crank",
]);
const FIRST: Record<BarType, string> = {
  link: "Click where the bar starts: a joint, or an empty place.",
  beam: "Click where the beam starts: a joint, or an empty place.",
  cord: "Click where the rope starts: a joint, or an empty place for a fixed pin.",
  coil: "Click where the spring starts: a joint, or an empty place for a fixed pin.",
  ram: "Click where the ram starts: a joint, or an empty place for a fixed pin.",
  crank: "Click the axle of the crank: a joint, or an empty place for a fixed pin.", // prettier-ignore
};
export const askOfFrame = ({ frame }: FrameKind) =>
  frame === "joint"
    ? "Click where the joint goes. A click on a joint that is there makes it this kind."
    : FIRST[frame];
export const SECOND = "Now click where it ends: a joint, or an empty place.";
export const ONWARD =
  "Click where the next one ends, or the same joint again to stop. Escape stops too.";

/** the smallest frame that shows a kind */
export function frameSample(kind: FrameKind): Machine {
  const m = emptyMachine();
  const { frame, props, stock } = kind;
  if (frame === "joint") {
    const upright = props?.ang === 90;
    const { hold, stiff } = kind;
    const middle = addJoint(m, [0, 0], { hold, stiff, props });
    const ends: Point[] = stiff
      ? hold === "pin"
        ? [[0.8, 0]]
        : [
            [-0.55, -0.3],
            [0.55, -0.3],
          ]
      : upright
        ? [[-0.7, 0.25]]
        : [[0.6, 0.38]];
    for (const at of ends) addBar(m, "link", middle.id, addJoint(m, at).id);
    return m;
  }
  const flat = frame === "cord" || frame === "beam";
  const at: [Point, Point] = flat
    ? [
        [-0.65, 0.2],
        [0.65, 0.2],
      ]
    : frame === "crank"
      ? [
          [0, 0],
          [0.33, 0.25],
        ]
      : [
          [-0.6, -0.2],
          [0.6, 0.2],
        ];
  const held = HELD.has(frame);
  const [a, b] = at.map((p, i) =>
    addJoint(m, p, {
      hold: (held && !i) || frame === "cord" ? "pin" : "free",
    })
  );
  const bar = addBar(m, frame, a.id, b.id, { stock, props });
  if (kind.long !== undefined) bar.props.L = 1.3 * kind.long;
  return m;
}
