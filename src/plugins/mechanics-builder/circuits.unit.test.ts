/** Circuits in the builder: motors that turn what is in the machine, and reading them back. */
import {
  addComp,
  addPart,
  addWire,
  emptyMachine,
  readMachine,
  removeElectric,
  removePart,
  wireCurrents,
  type Machine,
} from "./model";
import { Simulation } from "./Simulation";

const run = (sim: Simulation, seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
    sim.advance(1 / 60);
    if (sim.stuck) throw new Error(sim.stuck);
  }
};
const near = (seen: number, answer: number, share: number, size = answer) =>
  expect(Math.abs(seen - answer) / Math.abs(size || 1)).toBeLessThan(share);
/** a battery of 6 V and 0.5 Ω on a motor that turns the part */
const motorOn = (
  m: Machine,
  drives: string | undefined,
  props = {},
  eps = 6
) => {
  const s = addComp(m, "battery", [0, 0], { props: { eps, r: 0.5 } });
  const e = addComp(m, "motor", [2, 0], {
    drives,
    props: { K: 0.3, R: 1, L: 0.01, b: 0.002, mf: 0.5, rf: 0.1, ...props },
  });
  addWire(m, [s.id, 0], [e.id, 0]);
  addWire(m, [s.id, 1], [e.id, 1]);
  return e;
};
const K = 0.3;
const R = 1.5;
const make = (build: (m: Machine) => void) => {
  const m = emptyMachine();
  build(m);
  return new Simulation(m, () => 0);
};
const speed = (sim: Simulation, part: string, slot: string) =>
  sim.w[sim.index(part, slot)];

describe("a motor turns", () => {
  test("a gear, as fast as its friction lets it, and speeds up as on paper", () => {
    const sim = make((m) => {
      const g = addPart(m, "gear", { props: { r: 0.2, m: 1, b: 0.004 } });
      motorOn(m, g.id, { ratio: 2, L: 1e-4 });
    });
    // seen from the gear: n = 2, J = ½·1·0.04 + 4·½·0.5·0.01, b = 0.004 + 4·0.002
    const J = 0.02 + 4 * 0.0025;
    const b = 0.004 + 4 * 0.002;
    const Kn = 2 * K;
    const end = (Kn * 6) / (Kn * Kn + R * b);
    const rate = (Kn * Kn) / R / J + b / J;
    run(sim, 0.1);
    near(speed(sim, "p1", "psi"), end * (1 - Math.exp(-rate * sim.t)), 1e-3);
    run(sim, 2);
    near(speed(sim, "p1", "psi"), end, 1e-6);
    near(sim.balance, 0, 1e-5, sim.board.given);
  });
  test("a train of gears from any of them", () => {
    const sim = make((m) => {
      addPart(m, "gear", { props: { r: 0.4, x: 0, y: 2, b: 0.01 } });
      const small = addPart(m, "gear", {
        props: { r: 0.2, x: 0.6, y: 2, b: 0 },
      });
      motorOn(m, small.id);
    });
    run(sim, 12);
    // the small one turns twice as fast: b seen from it is 0.01/4
    const end = (K * 6) / (K * K + R * (0.002 + 0.01 / 4));
    near(sim.gearOf("p2").speed, end, 1e-4);
    near(sim.balance, 0, 1e-4, sim.board.given);
  });
  test("a pulley, and holds a weight up with the current that takes", () => {
    const sim = make((m) => {
      const p = addPart(m, "pulley", {
        props: { R: 0.2, m1: 0.6, m2: 0.5, l1: 100, l2: 100, y: 105 },
      });
      motorOn(m, p.id);
    });
    run(sim, 20);
    // K i = b ω + the weight that is over
    const w = speed(sim, "p1", "s") / 0.2;
    const i = sim.board.byId.get("c2")!.mean;
    near(K * i, 0.002 * w - 0.1 * 9.81 * 0.2, 1e-3, 0.2);
    near(i, (6 - K * w) / R, 1e-3, 1);
    near(sim.balance, 0, 1e-4, sim.board.given);
  });
  test("a cart on its rail, forwards to the right", () => {
    const sim = make((m) => {
      const c = addPart(m, "cart", { props: { M: 1, b: 0.5, rw: 0.1 } });
      motorOn(m, c.id);
    });
    run(sim, 8);
    const end = (K * 6) / (K * K + R * (0.002 + 0.5 * 0.01));
    near(speed(sim, "p1", "x"), 0.1 * end, 1e-4);
    near(sim.balance, 0, 1e-4, sim.board.given);
  });
  test("a cart on its wheels, and what it is given is all accounted for", () => {
    const sim = make((m) => {
      addPart(m, "ground", { props: { y: 0, e: 0 } });
      const c = addPart(
        m,
        "cart",
        { props: { free: 1, M: 1, mw: 0.1, rw: 0.13 } },
        { x: 0, y: 0.51, th: 0, wa: 0, wb: 0 }
      );
      motorOn(m, c.id, { K: 0.2 }, 3);
    });
    run(sim, 1.5);
    const v = speed(sim, "p2", "x");
    expect(v).toBeGreaterThan(0.3);
    near(speed(sim, "p2", "wa"), -v / 0.13, 0.02);
    near(sim.balance, 0, 5e-3, sim.board.given);
  });
  test("a pendulum at its pivot: held out by a steady current", () => {
    const sim = make((m) => {
      const a = addPart(m, "anchor", { props: { x: 0, y: 3 } });
      const r = addPart(
        m,
        "rod",
        { parent: a.id, props: { l: 0.5, m: 0.2, b: 0.2 } },
        { th: 0 }
      );
      motorOn(m, r.id, { ratio: 1 }, 2);
    });
    run(sim, 20);
    // K ε/R = m g l sin θ
    const th = sim.q[sim.index("p2", "th")];
    near(Math.abs(Math.sin(th)), (K * 2) / R / (0.2 * 9.81 * 0.5), 1e-4);
    near(sim.balance, 0, 1e-4, sim.board.given);
  });
  test("two strong motors on one light shaft do not shake", () => {
    const sim = make((m) => {
      const g = addPart(m, "gear", { props: { r: 0.1, m: 0.01 } });
      for (let i = 0; i < 2; i++)
        motorOn(m, g.id, { K: 2, R: 0.01, L: 1e-6, b: 0.01, mf: 0.01, rf: 0.02 }); // prettier-ignore
    });
    run(sim, 1);
    near(speed(sim, "p1", "psi"), 6 / 2, 0.02);
    near(sim.balance, 0, 2e-2, sim.board.given);
  });
  test("nothing: its own flywheel, with no machine there at all", () => {
    const sim = make((m) => motorOn(m, undefined));
    expect(sim.P.n).toBe(0);
    run(sim, 3);
    near(sim.board.byId.get("c2")!.om, (K * 6) / (K * K + R * 0.002), 1e-3);
    near(sim.balance, 0, 1e-4, sim.board.given);
  });
  test("a generator: a falling weight lights a resistor", () => {
    const sim = make((m) => {
      const p = addPart(m, "pulley", {
        props: { R: 0.2, m1: 2, m2: 0.1, l1: 5, l2: 90, y: 95 },
      });
      const e = addComp(m, "motor", [0, 0], { drives: p.id, props: { K: 1 } });
      const r = addComp(m, "resistor", [2, 0], { props: { R: 9 } });
      addWire(m, [e.id, 0], [r.id, 0]);
      addWire(m, [e.id, 1], [r.id, 1]);
    });
    run(sim, 3);
    const { board } = sim;
    const w = speed(sim, "p1", "s") / 0.2;
    near(Math.abs(board.current(board.byId.get("c2")!)), Math.abs(w) / 10, 1e-2); // prettier-ignore
    near(sim.balance, 0, 1e-4, board.heat);
  });
});

test("a rope that goes slack within a picture leaves the circuit as it was", () => {
  // the motor starts with a jerk that the block on the left cannot follow
  const sim = make((m) => {
    const p = addPart(m, "pulley", {
      props: { R: 0.4, m1: 1, m2: 2, l1: 0.8, l2: 2.8, y: 3.5 },
    });
    motorOn(m, p.id, { ratio: 20, mf: 0.1, rf: 0.03 }, 12);
  });
  run(sim, 1);
  expect(sim.isLoose("p1")).toBe(true);
  near(sim.balance, 0, 1e-3, sim.board.given);
});

describe("the sheet", () => {
  const sheet = () => {
    const m = emptyMachine();
    const g = addPart(m, "gear");
    motorOn(m, g.id);
    return m;
  };
  test("is read back as it was, without what makes no sense", () => {
    const m = sheet();
    expect(readMachine(JSON.stringify(m))).toEqual(m);
    const bad = JSON.parse(JSON.stringify(m));
    bad.comps.push({ id: "c9", type: "constructor", x: 0, y: 0 });
    bad.comps.push({ id: "c8", type: "resistor", x: 0, y: "1" });
    bad.wires.push({ id: "w7", a: ["c9", 0], b: ["c1", 0] });
    bad.wires.push({ id: "w8", a: ["c1", 7], b: ["c1", 0] });
    expect(readMachine(JSON.stringify(bad))).toEqual(m);
  });
  test("a motor whose gear is taken away turns its own flywheel", () => {
    const m = sheet();
    removePart(m, "p1");
    expect(m.comps[1].drives).toBeUndefined();
    removeElectric(m, "c1");
    expect(m.wires).toHaveLength(0);
  });
  test("a change while it runs loses no charge, no speed and no energy", () => {
    const sim = make((m) => {
      const g = addPart(m, "gear", { props: { r: 0.2 } });
      motorOn(m, g.id);
      const c = addComp(m, "capacitor", [4, 0], { props: { C: 0.1 } });
      addWire(m, ["c1", 0], [c.id, 0]);
      addWire(m, ["c1", 1], [c.id, 1]);
    });
    run(sim, 0.5);
    const held = sim.board.byId.get("c3")!.y;
    const w = speed(sim, "p1", "psi");
    const off = sim.balance;
    sim.change(() => {
      sim.machine.comps[0].props.eps = 3;
    });
    near(sim.board.byId.get("c3")!.y, held, 1e-12);
    near(speed(sim, "p1", "psi"), w, 1e-12);
    near(sim.balance, off, 1e-9, 1);
    run(sim, 1);
    near(sim.balance, 0, 1e-3, sim.board.given);
    sim.restart();
    expect(sim.board.byId.get("c3")!.y).toBe(0);
  });
  test("wires share a current by Kirchhoff, and a ring as equal wires would", () => {
    const m = emptyMachine();
    const s = addComp(m, "battery", [0, 0]);
    const r = addComp(m, "resistor", [2, 0]);
    const j = addComp(m, "joint", [1, 1]);
    addWire(m, [s.id, 0], [r.id, 0]);
    addWire(m, [s.id, 0], [j.id, 0]);
    addWire(m, [j.id, 0], [r.id, 0]);
    // 3 A come out of the battery and go into the resistor
    const by = wireCurrents(m.wires, ([id]) =>
      id === s.id ? -3 : id === r.id ? 3 : 0
    );
    near(by[0], 2, 1e-9);
    near(by[1], 1, 1e-9);
    near(by[2], 1, 1e-9);
  });
});
