/** The examples: the mock-up's own that are made of the parts there are so far, with its numbers. */
import type { CompType } from "../../mechanics";
import {
  addComp,
  addPart,
  addWire,
  emptyMachine,
  type Machine,
  type Placed,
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
