/** The examples: the mock-up's own that are made of the parts there are so far, with its numbers. */
import { addPart, emptyMachine, type Machine } from "./model";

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
].map(({ name, view, build }) => ({
  name,
  make: () => {
    const m = emptyMachine();
    build(m);
    m.view = view as Machine["view"];
    return m;
  },
}));
