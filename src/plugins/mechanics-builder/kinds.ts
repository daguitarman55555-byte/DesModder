/**
 * What each button of the shelf has to offer: a list of kinds, each a part with values of its own. To add
 * one, write it here; its picture is drawn from the part itself, as it will be on the paper.
 */
import {
  addPart,
  emptyMachine,
  type Point,
  type Machine,
  type ShelfType,
} from "./model";

export interface Kind {
  name: string;
  type: ShelfType;
  /** what it has that others of its type do not */
  props?: Record<string, number>;
  /**
   * How it is put on the paper, where a click is not all. ground: "drawn" by hand, or "between" two
   * places. slider: "loose", on nothing
   */
  how?: "drawn" | "between" | "loose";
}
const of =
  (type: ShelfType) =>
  (name: string, props?: Record<string, number>, how?: Kind["how"]): Kind => ({
    name,
    type,
    props,
    how,
  });
const [pivot, rod, elastic, cart, slider, spring] = (
  ["anchor", "rod", "elastic", "cart", "slider", "spring"] as const
).map(of);
const [ball, pulley, idler, rope, gear, ground] = (
  ["ball", "pulley", "idler", "rope", "gear", "ground"] as const
).map(of);

export const KINDS: Record<ShelfType, readonly Kind[]> = {
  anchor: [pivot("On a ceiling"), pivot("On a wall", { side: 1 })],
  rod: [
    rod("Light rod, small bob"),
    rod("Heavy bob", { m: 5 }),
    rod("Heavy bar, no bob", { m: 0, mr: 2 }),
    rod("Heavy bar and bob", { mr: 1 }),
    rod("Disk that turns", { m: 2, R: 0.3 }),
    rod("Damped pivot", { b: 0.4 }),
    rod("Stiff, dry pivot", { Tc: 0.5 }),
  ],
  elastic: [
    elastic("Medium spring"),
    elastic("Soft spring", { k: 15 }),
    elastic("Stiff spring", { k: 200 }),
    elastic("Spring with a damper", { c: 1.5 }),
    elastic("Heavy bob", { m: 4, k: 120 }),
    elastic("Disk that turns", { m: 2, R: 0.3, k: 80 }),
  ],
  cart: [
    cart("Cart", { free: 1, mw: 0.1 }),
    cart("Small cart", { free: 1, mw: 0.05, M: 0.8, w: 0.7, h: 0.3, rw: 0.1 }),
    cart("Long, heavy cart", {
      free: 1,
      mw: 0.4,
      M: 8,
      w: 2,
      h: 0.5,
      rw: 0.16,
    }),
    cart("Tall cart", { free: 1, mw: 0.1, M: 3, w: 0.8, h: 1, rw: 0.13 }),
    cart("Cart with heavy wheels", { free: 1, mw: 1, rw: 0.22 }),
    cart("Cart with rolling friction", { free: 1, mw: 0.1, b: 0.8 }),
    cart("Cart on a level rail"),
  ],
  slider: [
    slider("Loose block", { m: 2 }, "loose"),
    slider("Heavy block", { m: 12, bw: 0.4, bh: 0.4 }, "loose"),
    slider("Long plank", { m: 2, bw: 1, bh: 0.08 }, "loose"),
    slider("Tall block", { m: 2, bw: 0.15, bh: 0.55 }, "loose"),
    slider("On a spring"),
    slider("Sliding freely", { k: 0 }),
    slider("Spring and damper", { c: 2 }),
    slider("Dry friction", { k: 0, mus: 0.4, muk: 0.3 }),
    slider("Up and down", { dir: 1, k: 80 }),
    cart("Closed channel", { fixed: 1, channel: 1, w: 3, h: 0.62 }),
    cart("Upright guide", { fixed: 1, channel: 2, w: 0.7, h: 2.4 }),
  ],
  spring: [
    spring("Medium", { k: 15 }),
    spring("Soft", { k: 4 }),
    spring("Stiff", { k: 120 }),
    spring("With a damper", { k: 15, c: 1.5 }),
    spring("Damper alone", { k: 0, c: 3 }),
  ],
  ball: [
    ball("Ball"),
    ball("Marble", { m: 0.05, R: 0.05 }),
    ball("Big, light ball", { m: 0.4, R: 0.3 }),
    ball("Heavy ball", { m: 8, R: 0.18 }),
  ],
  pulley: [
    pulley("Unequal blocks"),
    pulley("Equal blocks", { m1: 2, m2: 2 }),
    pulley("Light wheel", { Mp: 0.05 }),
    pulley("Large, heavy wheel", { R: 0.6, Mp: 5 }),
    pulley("Bearing with friction", { b: 1.5 }),
    pulley("Stiff, dry bearing", { Tc: 1 }),
  ],
  idler: [
    idler("Medium"),
    idler("Small", { r: 0.08 }),
    idler("Large", { r: 0.3 }),
  ],
  rope: [
    rope("Rope"),
    rope("Steel cable", { EA: 1e5, c: 60 }),
    rope("Elastic cord", { EA: 60, c: 0.5 }),
  ],
  gear: [
    gear("Medium gear"),
    gear("Small gear", { r: 0.25, m: 0.3 }),
    gear("Tiny gear", { r: 0.15, m: 0.1 }),
    gear("Large gear", { r: 0.8, m: 2 }),
    gear("Heavy flywheel", { r: 0.8, m: 12 }),
    gear("Gear on a torsion spring", { k: 6 }),
    gear("Bearing with friction", { b: 0.3 }),
  ],
  ground: [
    ground("Draw its shape", undefined, "drawn"),
    ground("Drawn, and on for ever", { before: 1, after: 1 }, "drawn"),
    ground("For ever one way", { after: 1 }, "between"),
    ground("Endless slope", { before: 1, after: 1 }, "between"),
    ground("Straight piece", undefined, "between"),
    ground("Endless floor"),
    ground("Bouncy floor", { e: 0.85 }),
    ground("Soft floor, no bounce", { e: 0 }),
    ground("Ice", { mu: 0.02 }),
    ground("Rubber", { mu: 1.1, e: 0.6 }),
  ],
};

/** the middle of a picture, and how much paper is across it, m */
type Frame = readonly [x: number, y: number, across: number];
const FRAMES: Record<ShelfType, Frame> = {
  anchor: [0, 0.05, 1.6],
  rod: [0.3, -0.5, 2.4],
  elastic: [0.35, -0.5, 2.4],
  cart: [0, -0.1, 2.5],
  slider: [0, -0.05, 2.5],
  spring: [-0.5, -0.05, 3],
  ball: [0, 0, 1.1],
  pulley: [0, -0.4, 4],
  idler: [0, 0, 1.1],
  rope: [0, -0.3, 2.2],
  gear: [0, 0, 2.8],
  ground: [0, 0.25, 2],
};
export const frameOf = ({ type, props }: Kind): Frame =>
  props?.fixed ? [0, 0, props.w > props.h ? 3.6 : 4.4] : FRAMES[type];

/** the smallest machine that shows a kind */
export function sample({ type, props = {}, how }: Kind): Machine {
  const m = emptyMachine();
  const hang = () => addPart(m, "anchor", { props: { x: 0, y: 0.25 } }).id;
  switch (type) {
    case "rod":
      addPart(
        m,
        type,
        { parent: hang(), props: { l: 1.2, ...props } },
        { th: 0.55 }
      );
      break;
    case "elastic":
      addPart(
        m,
        type,
        { parent: hang(), props: { ...props, l0: 1.2 } },
        { th: 0.45, r: 1.2 }
      );
      break;
    case "idler":
      addPart(m, type, {
        parent: addPart(m, "anchor", { props: { x: 0, y: 0 } }).id,
        props,
      });
      break;
    case "slider": {
      if (how) {
        addPart(m, type, { props }, { x: 0, y: 0, th: 0 });
        break;
      }
      const c = addPart(
        m,
        "cart",
        { props: { w: 2, h: 0.7, free: 1 } },
        { x: 0, y: 0 }
      );
      addPart(m, type, { parent: c.id, props }, { u: 0 });
      break;
    }
    case "spring": {
      const [a, b] = [-1.7, 0.7].map((x) =>
        addPart(m, "anchor", { props: { x, y: 0, side: x < 0 ? 1 : 0 } })
      );
      addPart(m, type, {
        path: [{ id: a.id }, { id: b.id }],
        props: { ...props, s: 2.4 },
      });
      break;
    }
    case "rope": {
      const wheel = addPart(m, "idler", {
        parent: addPart(m, "anchor", { props: { x: 0, y: 0.2 } }).id,
        props: { r: 0.2 },
      });
      const [a, b] = [
        [-0.2, -0.6],
        [0.2, -0.85],
      ].map(([x, y]) => addPart(m, "ball", {}, { x, y, turn: 0 }));
      addPart(m, type, {
        path: [{ id: a.id }, { id: wheel.id, s: 1 }, { id: b.id }],
        // just as long as it lies
        props: { ...props, L0: 0.8 + 1.05 + Math.PI * 0.2 },
      });
      break;
    }
    case "cart":
      if (props.fixed) addPart(m, type, { props: { ...props, fx: 0, fy: 0 } });
      else addPart(m, type, { props: { y: 0, ...props } }, { x: 0, y: 0 });
      break;
    case "ball":
      addPart(m, type, { props }, { x: 0, y: 0, turn: 0.6 });
      break;
    case "ground": {
      if (how) {
        const line: Point[] =
          how === "drawn"
            ? [
                [-0.7, 0.5],
                [-0.45, 0.1],
                [-0.1, 0.05],
                [0.2, 0.35],
                [0.5, 0.35],
                [0.75, 0.05],
              ]
            : props.before
              ? [
                  [-0.5, 0.5],
                  [0.5, 0],
                ]
              : [
                  [-0.6, 0.25],
                  [0.6, 0.25],
                ];
        addPart(m, type, { props, line });
        break;
      }
      addPart(m, type, { props: { ...props, y: 0 } });
      // a ball as high as it comes back when it is let fall from 60 cm
      const high = 0.1 + 0.6 * (props.e ?? 0.2) ** 2;
      addPart(m, "ball", {}, { x: 0, y: high, turn: 0 });
      break;
    }
    case "pulley":
      addPart(m, type, { props: { x: 0, y: 0.6, ...props } }, { s: 0 });
      break;
    default:
      addPart(m, type, { props: { x: 0, y: 0, ...props } });
  }
  return m;
}
