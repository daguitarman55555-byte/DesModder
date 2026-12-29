/** The examples: the mock-up's own that are made of the parts there are so far, with its numbers. */
import type { BarType, CompType, FrameBar } from "../../mechanics";
import { addBar, addJoint } from "./frameModel";
import {
  addComp,
  addPart,
  addWire,
  emptyMachine,
  type Machine,
  type Placed,
  type Point,
} from "./model";
import { Simulation } from "./Simulation";

const chain = (angles: number[], l: number, y: number) => (m: Machine) => {
  let parent = addPart(m, "anchor", { props: { x: 0, y } });
  for (const th of angles)
    parent = addPart(
      m,
      "rod",
      { parent: parent.id, props: { l, m: 1 } },
      { th }
    );
};

/** parts of a circuit: what, where, how many quarter turns, and more of it */
type Listed = [
  type: CompType,
  x: number,
  y: number,
  turn?: number,
  more?: Partial<Omit<Placed, "id" | "type">>,
];
/** puts them down and joins them: "1.0 2.1" is a wire from the first one's first pin to the second's other */
function wire(m: Machine, list: Listed[], wires: string) {
  const ids = list.map(
    ([type, x, y, turn = 0, more]) => addComp(m, type, [x, y], { turn, ...more }).id
  ); // prettier-ignore
  for (const w of wires.split(",")) {
    const [a, b] = w
      .trim()
      .split(" ")
      .map((s) => s.split(".").map(Number));
    addWire(m, [ids[a[0] - 1], a[1]], [ids[b[0] - 1], b[1]]);
  }
}

/** a bar by the letters of its ends */
const join = (
  m: Machine,
  type: BarType,
  ends: string,
  on: Record<string, string>,
  extra: Partial<Pick<FrameBar, "props" | "stock">> = {}
) => {
  for (const pair of ends.split(" "))
    addBar(m, type, on[pair[0]], on[pair[1]], extra);
};
/** where a bar of length a from p meets one of length b from q; `side`: left of the way from p to q, or right */
const meet = (
  p: Point,
  a: number,
  q: Point,
  b: number,
  side: 1 | -1
): Point => {
  const [x, y] = [q[0] - p[0], q[1] - p[1]];
  const d = Math.hypot(x, y);
  const u = (a * a - b * b + d * d) / (2 * d);
  const v = side * Math.sqrt(a * a - u * u);
  return [p[0] + (u * x - v * y) / d, p[1] + (u * y + v * x) / d];
};
const PIN = { hold: "pin" } as const;

export const PRESETS: { name: string; make: () => Machine }[] = [
  {
    name: "Double pendulum (chaotic)",
    view: [-4, 4, -0.5, 6],
    build: chain([2.1, 2.6], 1.4, 3),
  },
  {
    name: "Pendulum on a sprung cart",
    view: [-4.5, 4.5, -0.5, 3.5],
    build: (m: Machine) => {
      const c = addPart(m, "cart", { props: { y: 2.5, M: 2 } }, { x: 0.8 });
      addPart(
        m,
        "rod",
        { parent: c.id, props: { l: 1.8, m: 0.8, mr: 0.3 } },
        { th: 0.9 }
      );
      addPart(m, "spring", {
        parent: c.id,
        other: null,
        props: { k: 12, d: -3.5, s: 3.5, side: 0, c: 0.5 },
      });
    },
  },
  {
    name: "Elastic pendulum",
    view: [-3.5, 3.5, -0.5, 4.2],
    build: (m: Machine) => {
      const a = addPart(m, "anchor", { props: { x: 0, y: 3.5 } });
      addPart(
        m,
        "elastic",
        { parent: a.id, props: { l0: 1.6, k: 30, m: 1 } },
        { th: 0.7, r: 2 }
      );
    },
  },
  {
    name: "Coupled carts with pendulums",
    view: [-5, 5, 0, 3.5],
    build: (m: Machine) => {
      const a = addPart(m, "cart", { props: { y: 2.5, M: 1.5 } }, { x: -1.8 });
      const b = addPart(m, "cart", { props: { y: 2.5, M: 1.5 } }, { x: 1.4 });
      const wall = { parent: a.id, other: null };
      addPart(m, "spring", {
        parent: a.id,
        other: b.id,
        props: { k: 15, s: 3 },
      });
      addPart(m, "spring", {
        ...wall,
        props: { k: 15, d: -4.5, s: 2.7, side: 0 },
      });
      addPart(m, "spring", {
        ...wall,
        parent: b.id,
        props: { k: 15, d: 4.5, s: 3.1, side: 1 },
      });
      addPart(
        m,
        "rod",
        { parent: a.id, props: { l: 1.5, m: 0.6 } },
        { th: 0.6 }
      );
      addPart(m, "rod", { parent: b.id, props: { l: 1.5, m: 0.6 } }, { th: 0 });
    },
  },
  {
    name: "Triple pendulum",
    view: [-4, 4, -0.5, 7],
    build: chain([1.9, 2.3, 2.7], 1.1, 3.5),
  },
  {
    name: "Balls falling on a pendulum",
    view: [-4, 4, -0.6, 4.4],
    build: (m: Machine) => {
      addPart(m, "ground", { props: { y: 0, e: 0.6 } });
      const a = addPart(m, "anchor", { props: { x: 0, y: 2.6 } });
      addPart(
        m,
        "rod",
        { parent: a.id, props: { l: 1.6, m: 1, mr: 0.5 } },
        { th: 1.5 }
      );
      [-1.1, -0.35, 0.4, 1.15].forEach((x, i) =>
        addPart(
          m,
          "ball",
          { props: { m: 0.4 + 0.2 * i, R: 0.13 + 0.02 * i } },
          { x, y: 3.3 + 0.35 * i, turn: 0 }
        )
      );
    },
  },
  {
    name: "Atwood machine with a pendulum",
    view: [-3, 3, -0.6, 4.6],
    build: (m: Machine) => {
      const pulley = addPart(
        m,
        "pulley",
        {
          props: {
            y: 3.4,
            R: 0.45,
            Mp: 1.2,
            m1: 2.2,
            m2: 1.4,
            l1: 1.4,
            l2: 2,
          },
        },
        { s: 0 }
      );
      addPart(m, "ground", { props: { y: -0.2 } });
      addPart(
        m,
        "rod",
        { parent: `${pulley.id}:b`, props: { l: 0.9, m: 0.6 } },
        { th: 0.9 }
      );
    },
  },
  {
    name: "Gear train driving a pendulum",
    view: [-3.2, 3.2, -0.4, 4.4],
    build: (m: Machine) => {
      // the driven one comes first: its angle is then the coordinate
      const big = addPart(
        m,
        "gear",
        { props: { x: 0.05, y: 2.6, r: 0.9, m: 2, k: 4, b: 0.05 } },
        { psi: 0.4 }
      );
      addPart(m, "gear", { props: { x: -1.3, y: 2.6, r: 0.45, m: 0.8 } });
      addPart(
        m,
        "rod",
        { parent: big.id, props: { l: 1.3, m: 0.8, ox: 0.6, oy: 0 } },
        { th: -0.3 }
      );
    },
  },
  {
    name: "Swinging Atwood machine",
    view: [-3, 3, -0.4, 4],
    build: (m: Machine) => {
      // one rope over two guide pulleys. The heavier ball does not go down: swinging makes the lighter
      // one pull harder than its weight
      const wheels = [-0.9, 0.9].map((x) => {
        const pivot = addPart(m, "anchor", { props: { x, y: 3.2 } });
        return addPart(m, "idler", { parent: pivot.id, props: { r: 0.15 } });
      });
      const ball = (mass: number, x: number, y: number) =>
        addPart(m, "ball", { props: { m: mass, R: 0.13 } }, { x, y, turn: 0 });
      const heavy = ball(1.4, -1.05, 1.7);
      const light = ball(1, 2.35, 2.8);
      addPart(m, "rope", {
        path: [
          { id: heavy.id },
          { id: wheels[0].id, s: 1 },
          { id: wheels[1].id, s: 1 },
          { id: light.id },
        ],
        props: { L0: 0 },
      });
    },
  },
  {
    name: "Rope, pulleys and a disk on a spring (exam sheet)",
    view: [-2.6, 4, -0.9, 4.1],
    build: (m: Machine) => {
      // m₁ in a channel carries two guide pulleys, with m₂ sprung to it. The disk m₄ hangs from the
      // ceiling by a spring, and m₃ is in an upright guide. Two ropes tie them together
      const channel = addPart(m, "cart", {
        props: { fixed: 1, fx: 0.02, fy: 0.31, channel: 1, w: 4.1, h: 0.62 },
      });
      const guide = addPart(m, "cart", {
        props: { fixed: 1, fx: 3.16, fy: 1.6, channel: 2, w: 0.5, h: 3.2 },
      });
      const m1 = addPart(
        m,
        "slider",
        {
          parent: channel.id,
          props: { m: 2, k: 0, ox: -0.55, oy: 0, bw: 0.875, bh: 0.25 },
        },
        { u: 0 }
      );
      addPart(
        m,
        "slider",
        {
          parent: m1.id,
          props: { m: 0.8, k: 60, ox: 1.42, oy: 0, bw: 0.22, bh: 0.22, hx: 0.545 }, // prettier-ignore
        },
        { u: 0.15 }
      );
      const m3 = addPart(m, "slider", {
        parent: guide.id,
        props: { m: 1.5, k: 60, dir: 1, ox: 0, oy: -0.3, bw: 0.17, bh: 0.5, hx: 1.3 }, // prettier-ignore
      });
      const ceiling = addPart(m, "anchor", { props: { x: 0, y: 3.55 } });
      const m4 = addPart(
        m,
        "elastic",
        { parent: ceiling.id, props: { l0: 0.9, k: 120, m: 3, R: 0.5 } },
        { th: 0, r: 1.2 }
      );
      const pin = addPart(m, "anchor", { props: { x: -1.85, y: 2, side: 1 } });
      const [p1, p2] = [-0.57, 0.58].map((ox) =>
        addPart(m, "idler", { parent: m1.id, props: { r: 0.15, ox, oy: 0.75 } })
      );
      const top = addPart(m, "anchor", { props: { x: 3, y: 3.05, side: 1 } });
      const p3 = addPart(m, "idler", { parent: top.id, props: { r: 0.17 } });
      addPart(m, "rope", {
        path: [
          { id: pin.id },
          { id: p1.id, s: -1 },
          { id: m4.id, s: 1, rim: -2.2 },
        ],
        props: { L0: 0 },
      });
      addPart(m, "rope", {
        path: [
          { id: m4.id, rim: -2.2 },
          { id: p2.id, s: -1 },
          { id: p3.id, s: 1 },
          { id: m3.id, ox: 0, oy: 0.5 },
        ],
        props: { L0: 0 },
      });
    },
  },
  {
    name: "Battery, switch and lamp",
    view: [-2.2, 2.2, -0.4, 2.9],
    build: (m: Machine) =>
      wire(
        m,
        [
          ["battery", -1.25, 1.25, 3],
          ["switch", 0, 2.25],
          ["lamp", 1.25, 1.25, 3],
          ["ammeter", 0, 0.25, 2],
        ],
        "1.0 2.0, 2.1 3.0, 3.1 4.0, 4.1 1.1"
      ),
  },
  {
    name: "Coil and capacitor swinging",
    view: [-2.8, 3, -0.5, 3],
    build: (m: Machine) =>
      wire(
        m,
        [
          ["capacitor", -1.75, 1.25, 3, { props: { C: 0.02, v0: 9 } }],
          ["switch", 0, 2.25, 0, { closed: true }],
          ["inductor", 1.25, 1.25, 3, { props: { L: 0.5, r: 0.3 } }],
          ["voltmeter", -0.25, 1.25, 3],
          ["joint", -0.25, 0.25],
          ["joint", -1.75, 2.25],
        ],
        "1.0 6.0, 6.0 2.0, 2.1 3.0, 3.1 5.0, 5.0 1.1, 4.0 6.0, 4.1 5.0"
      ),
  },
  {
    name: "Alternating voltage through a diode",
    view: [-2.4, 3.4, -0.5, 3.1],
    build: (m: Machine) =>
      wire(
        m,
        [
          ["ac", -1.5, 1.25, 3],
          ["diode", -0.5, 2.25],
          ["capacitor", 0.5, 1.25, 3],
          ["resistor", 2, 1.25, 3, { props: { R: 50 } }],
          ["joint", 0.5, 2.25],
          ["joint", 0.5, 0.25],
        ],
        "1.0 2.0, 2.1 5.0, 5.0 3.0, 5.0 4.0, 4.1 6.0, 3.1 6.0, 6.0 1.1"
      ),
  },
  {
    name: "Transistor that lights an LED",
    view: [-2.8, 2.8, -0.6, 3.6],
    build: (m: Machine) =>
      wire(
        m,
        [
          ["battery", -2, 1.5, 3],
          ["button", -1, 2.75],
          ["resistor", 0, 1.75, 3, { props: { R: 1000 } }],
          ["npn", 1.25, 1, 0, { props: { beta: 400 } }],
          ["led", 1.25, 2.25, 3],
          ["resistor", 1.25, 3.25, 3, { props: { R: 330 } }],
          ["earth", 1.25, 0],
        ],
        "1.0 2.0, 2.1 3.0, 3.1 4.0, 4.1 5.1, 5.0 6.1, 6.0 1.0, 4.2 7.0, 7.0 1.1"
      ),
  },
  {
    name: "Motor that winds up a weight",
    view: [-3.2, 2.6, -0.6, 5],
    build: (m: Machine) => {
      const p = addPart(
        m,
        "pulley",
        { props: { x: 1, y: 3.5, R: 0.4, m1: 1, m2: 2, l1: 0.8, l2: 2.8 } },
        { s: 0 }
      );
      addPart(m, "ground", { props: { y: 0 } });
      wire(
        m,
        [
          ["battery", -2.5, 2.5, 3, { props: { eps: 12 } }],
          ["switch", -1.75, 3.5, 0, { closed: true }],
          ["motor", -0.75, 2.5, 3, { drives: p.id, props: { K: 0.3, R: 4.3, ratio: 15, mf: 0.1, rf: 0.03 } }], // prettier-ignore
        ],
        "1.0 2.0, 2.1 3.0, 3.1 1.1"
      );
    },
  },
  {
    name: "Motor driving a train of gears",
    view: [-3, 3, -0.4, 4.4],
    build: (m: Machine) => {
      const small = addPart(m, "gear", {
        props: { x: -0.7, y: 3, r: 0.3, m: 0.3, b: 0.01 },
      });
      addPart(m, "gear", { props: { x: 0.4, y: 3, r: 0.8, m: 2, b: 0.05 } });
      addPart(m, "gear", { props: { x: 1.7, y: 3, r: 0.5, m: 0.8, b: 0.02 } });
      wire(
        m,
        [
          ["battery", -2.25, 1.5, 3],
          ["motor", -0.75, 1.5, 3, { drives: small.id }],
          ["ammeter", -1.5, 0.5, 2],
        ],
        "1.0 2.0, 2.1 3.0, 3.1 1.1"
      );
    },
  },
  {
    name: "Electric cart",
    view: [-3.5, 6.5, -1, 4.2],
    build: (m: Machine) => {
      addPart(m, "ground", {
        line: [
          [-3, 0],
          [-1.5, 0],
          [0, 0],
          [1.5, 0],
          [4, 0.5],
          [6, 0.5],
        ],
        props: { before: 1, after: 1, mu: 0.9, e: 0 },
      });
      const c = addPart(
        m,
        "cart",
        { props: { free: 1, mw: 0.2, M: 2 } },
        { x: -2, y: 0.52, th: 0, wa: 0, wb: 0 }
      );
      wire(
        m,
        [
          ["battery", -0.5, 3, 3],
          ["switch", 0.25, 3.75, 0, { closed: true }],
          ["motor", 1, 3, 3, { drives: c.id, props: { K: 0.3 } }],
        ],
        "1.0 2.0, 2.1 3.0, 3.1 1.1"
      );
    },
  },
  {
    name: "Falling weight that lights a lamp",
    view: [-3, 3, -0.6, 5],
    build: (m: Machine) => {
      const p = addPart(
        m,
        "pulley",
        { props: { x: 1.2, y: 3.6, R: 0.3, m1: 4, m2: 0.2, l1: 0.6, l2: 3 } },
        { s: 0 }
      );
      addPart(m, "ground", { props: { y: 0 } });
      wire(
        m,
        [
          ["motor", -0.75, 2, 3, { drives: p.id, props: { K: 0.4, ratio: 4, mf: 0.1, rf: 0.05 } }], // prettier-ignore
          ["lamp", -2, 2, 3, { props: { P: 8, V: 9 } }],
        ],
        "1.0 2.0, 1.1 2.1"
      );
    },
  },
  {
    name: "Four-bar linkage with a crank",
    view: [-2.6, 2.6, -0.6, 3],
    build: (m: Machine) => {
      const [a, d]: Point[] = [[-0.8, 0.6], [0.8, 0.6]]; // prettier-ignore
      const b: Point = [a[0], a[1] + 0.5];
      const c = meet(b, 1.7, d, 1.2, 1);
      const [A, B, C, D] = [
        addJoint(m, a, PIN),
        addJoint(m, b),
        addJoint(m, c),
        addJoint(m, d, PIN),
      ].map((j) => j.id);
      const E = addJoint(m, meet(b, 1.1, c, 1.1, 1)).id;
      join(m, "crank", "AB", { A, B }, { props: { rps: 0.5 } });
      join(m, "link", "BC CD BE EC", { B, C, D, E });
      m.trails[E] = 4;
    },
  },
  {
    name: "Engine: crank, rod and piston",
    view: [-2.6, 2.6, -0.4, 3.2],
    build: (m: Machine) => {
      const b: Point = [0.4 * Math.cos(0.8), 0.7 + 0.4 * Math.sin(0.8)];
      const c: Point = [0, b[1] + Math.sqrt(1.2 ** 2 - b[0] ** 2)];
      const A = addJoint(m, [0, 0.7], PIN).id;
      const B = addJoint(m, b).id;
      const C = addJoint(m, c, { hold: "slide", props: { ang: 90, m: 2 } }).id;
      join(m, "crank", "AB", { A, B }, { props: { rps: 1, T: 200 } });
      join(m, "link", "BC", { B, C });
    },
  },
  {
    name: "Battery motor that drives a piston",
    view: [-3, 3.2, -0.6, 3.6],
    build: (m: Machine) => {
      const A = addJoint(m, [0.6, 1], PIN).id;
      const B = addJoint(m, [0.9, 1]).id;
      const C = addJoint(m, [2.1, 1], { hold: "slide", props: { m: 2 } }).id; // prettier-ignore
      join(m, "link", "AB BC", { A, B, C });
      wire(
        m,
        [
          ["battery", -2, 1.75, 3, { props: { eps: 12 } }],
          ["switch", -1.25, 2.5, 0, { closed: true }],
          ["motor", -0.5, 1.75, 3, { drives: m.bars[0].id, props: { K: 0.3, ratio: 10 } }], // prettier-ignore
        ],
        "1.0 2.0, 2.1 3.0, 3.1 1.1"
      );
    },
  },
  {
    // Theo Jansen's lengths, a twentieth of a metre each
    name: "Walking leg (Theo Jansen)",
    view: [-6.5, 2.5, -5.4, 2.6],
    build: (m: Machine) => {
      const l = (x: number) => x / 20;
      const o: Point = [0, 0];
      const b: Point = [-l(38), -l(7.8)];
      const a: Point = [0, l(15)];
      const c = meet(b, l(41.5), a, l(50), 1);
      const d = meet(b, l(40.1), c, l(55.8), 1);
      const e = meet(b, l(39.3), a, l(61.9), -1);
      const f = meet(d, l(39.4), e, l(36.7), -1);
      const g = meet(f, l(65.7), e, l(49), -1);
      const on: Record<string, string> = {};
      Object.entries({ O: o, A: a, B: b, C: c, D: d, E: e, F: f, G: g }).forEach(
        ([name, at]) => (on[name] = addJoint(m, at, name === "O" || name === "B" ? PIN : {}).id)
      ); // prettier-ignore
      join(m, "crank", "OA", on, { props: { rps: 0.4, T: 3000, d: 40 } });
      join(m, "link", "AC BC BD CD AE BE DF EF EG FG", on, {
        props: { d: 26 },
      });
      m.trails[on.G] = 4;
    },
  },
  {
    name: "Straight line from bars alone (Peaucellier)",
    view: [-2.8, 2.8, -0.4, 3.6],
    build: (m: Machine) => {
      // |OA| |OC| stays 2² − 1²; A goes round a circle through O, so C goes along a line
      const phi = 0.42;
      const from = (r: number, off = 0): Point => [
        r * Math.sin(phi) + off * Math.cos(phi),
        3 - r * Math.cos(phi) + off * Math.sin(phi),
      ];
      const oa = 1.2 * Math.cos(phi);
      const middle = (3 + oa * oa) / (2 * oa);
      const off = Math.sqrt(4 - middle * middle);
      const on = {
        O: addJoint(m, [0, 3], PIN).id,
        M: addJoint(m, [0, 2.4], PIN).id,
        A: addJoint(m, from(oa)).id,
        B: addJoint(m, from(middle, off)).id,
        D: addJoint(m, from(middle, -off)).id,
        C: addJoint(m, from(3 / oa), { props: { m: 1 } }).id,
      };
      join(m, "link", "MA OB OD AB AD CB CD", on);
      m.trails[on.C] = -1;
    },
  },
  {
    name: "Truss bridge with a load",
    view: [-3, 3, -0.8, 3],
    build: (m: Machine) => {
      const low = [-2, -1, 0, 1, 2].map((x) =>
        addJoint(m, [x, 0.6], {
          hold: x === -2 ? "pin" : x === 2 ? "slide" : "free",
          props: { m: x === 0 ? 1000 : 0 },
        })
      );
      const high = [-1.5, -0.5, 0.5, 1.5].map((x) => addJoint(m, [x, 1.5]));
      const put = (a: { id: string }, b: { id: string }) =>
        addBar(m, "link", a.id, b.id);
      for (let i = 0; i < 4; i++) {
        put(low[i], low[i + 1]);
        put(low[i], high[i]);
        put(high[i], low[i + 1]);
        if (i) put(high[i - 1], high[i]);
      }
    },
  },
  {
    name: "Springy beam and a swinging rope",
    view: [-3, 3, -0.4, 3.4],
    build: (m: Machine) => {
      const wall = addJoint(m, [-2.2, 1.4], { ...PIN, stiff: true });
      const end = addJoint(m, [-0.2, 1.4], { props: { m: 3 } });
      addBar(m, "beam", wall.id, end.id, { props: { d: 16 } });
      const a = addJoint(m, [1.2, 2.9], PIN);
      const b = addJoint(m, [2.4, 2.4], { props: { m: 1 } });
      addBar(m, "cord", a.id, b.id, { stock: "nylon", props: { L: 1.5 } });
      m.trails[b.id] = 2;
    },
  },
].map(({ name, view, build }) => ({
  name,
  make: () => {
    const m = emptyMachine();
    build(m);
    // ropes without a length are tied as they are drawn, and pull at nothing yet
    const ropes = m.parts.filter((p) => p.type === "rope" && !p.props.L0);
    if (ropes.length) {
      const list = m.start;
      const kept = { ...list };
      for (const p of ropes) p.props.L0 = 1e4;
      const sim = new Simulation(m);
      for (const p of ropes) sim.fitRope(p.id);
      m.start = kept;
    }
    m.view = view as Machine["view"];
    return m;
  },
}));
