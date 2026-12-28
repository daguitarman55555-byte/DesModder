import { beyondDesmos, desmosRows } from "../../mechanics";
import { addPart, emptyMachine, readMachine, removePart } from "./model";
import { PRESETS } from "./presets";
import { Simulation } from "./Simulation";
import { namesIn } from "./toGraph";
import type { ItemState } from "graph-state/state";

const G = 9.81;
const row = (id: string, latex?: string): ItemState => ({
  type: "expression",
  id,
  latex,
  color: "#000",
});
/** a clock that never runs out, so that a test does not hang on the computer's speed */
const still = () => 0;
const simulate = (make: (m: ReturnType<typeof emptyMachine>) => void) => {
  const machine = emptyMachine();
  make(machine);
  return new Simulation(machine, still);
};
const accelerations = (sim: Simulation) => {
  const out = new Float64Array(sim.sys.coords.length);
  sim.P.accel(sim.q, sim.w, out);
  return [...out];
};
const run = (sim: Simulation, seconds: number, picture = 1 / 60) => {
  for (let t = 0; t < seconds; t += picture) sim.advance(picture);
};

describe("equations against those derived by hand", () => {
  test("double pendulum", () => {
    const [m1, m2, l1, l2] = [1.3, 0.7, 1.1, 0.9];
    const [a, b, u, v] = [0.8, -1.7, 1.2, -2.1];
    const sim = simulate((m) => {
      const o = addPart(m, "anchor", { props: { x: 0, y: 0 } });
      const p = addPart(m, "rod", { parent: o.id, props: { l: l1, m: m1 } });
      const q = addPart(m, "rod", { parent: p.id, props: { l: l2, m: m2 } });
      m.start[`${p.id}:th`] = { q: a, w: u };
      m.start[`${q.id}:th`] = { q: b, w: v };
    });
    // the textbook's closed form, both angles from the vertical
    const d = a - b;
    const below = 2 * m1 + m2 - m2 * Math.cos(2 * d);
    const first =
      (-G * (2 * m1 + m2) * Math.sin(a) -
        m2 * G * Math.sin(a - 2 * b) -
        2 * Math.sin(d) * m2 * (v * v * l2 + u * u * l1 * Math.cos(d))) /
      (l1 * below);
    const second =
      (2 *
        Math.sin(d) *
        (u * u * l1 * (m1 + m2) +
          G * (m1 + m2) * Math.cos(a) +
          v * v * l2 * m2 * Math.cos(d))) /
      (l2 * below);
    const [x, y] = accelerations(sim);
    expect(x).toBeCloseTo(first, 10);
    expect(y).toBeCloseTo(second, 10);
  });

  test("pendulum on a free cart", () => {
    const [M, m, l] = [2, 0.8, 1.8];
    const [th, u] = [0.9, 1.4];
    const sim = simulate((s) => {
      const c = addPart(s, "cart", { props: { y: 2, M } });
      const p = addPart(s, "rod", { parent: c.id, props: { l, m } });
      s.start[`${p.id}:th`] = { q: th, w: u };
    });
    const [sin, cos] = [Math.sin(th), Math.cos(th)];
    const below = M + m * sin * sin;
    const [x, a] = accelerations(sim);
    expect(x).toBeCloseTo((m * sin * (l * u * u + G * cos)) / below, 10);
    expect(a).toBeCloseTo(
      (-m * l * u * u * sin * cos - (M + m) * G * sin) / (l * below),
      10
    );
  });

  test("elastic pendulum", () => {
    const [m, k, l0] = [1.2, 30, 1.6];
    const [th, u, r, v] = [0.7, 0.5, 2, -0.4];
    const sim = simulate((s) => {
      const o = addPart(s, "anchor", { props: { x: 0, y: 3 } });
      const p = addPart(s, "elastic", { parent: o.id, props: { m, k, l0 } });
      s.start[`${p.id}:th`] = { q: th, w: u };
      s.start[`${p.id}:r`] = { q: r, w: v };
    });
    const out = accelerations(sim);
    const at = (slot: string) =>
      out[sim.sys.coords.findIndex((c) => c.slot === slot)];
    expect(at("r")).toBeCloseTo(
      r * u * u + G * Math.cos(th) - (k / m) * (r - l0),
      10
    );
    expect(at("th")).toBeCloseTo((-G * Math.sin(th) - 2 * v * u) / r, 10);
  });
});

describe("in motion", () => {
  test.each(PRESETS.map((p) => [p.name, p.make] as const))(
    "%s keeps its energy books for ten seconds",
    (_, make) => {
      const sim = new Simulation(make(), still);
      const size = Math.max(1, Math.abs(sim.energy));
      run(sim, 10);
      expect(sim.stuck).toBeUndefined();
      expect(sim.t).toBeCloseTo(10, 1);
      expect(Math.abs(sim.balance) / size).toBeLessThan(1e-3);
    }
  );

  test("reset goes back to where it began, and the same motion follows", () => {
    const sim = new Simulation(PRESETS[0].make(), still);
    const start = [...sim.q];
    run(sim, 2);
    const there = [...sim.q];
    sim.restart();
    expect([...sim.q]).toEqual(start);
    expect(sim.t).toBe(0);
    run(sim, 2);
    expect([...sim.q]).toEqual(there);
  });

  test("a value changed in the middle leaves place, speed and time alone", () => {
    const sim = new Simulation(PRESETS[1].make(), still);
    run(sim, 1);
    const [q, w, t] = [[...sim.q], [...sim.w], sim.t];
    const before = JSON.stringify(sim.machine.start);
    const off = sim.balance;
    sim.change(() => {
      sim.machine.parts[0].props.M = 5;
    });
    expect([...sim.q]).toEqual(q);
    expect([...sim.w]).toEqual(w);
    expect(sim.t).toBe(t);
    expect(sim.balance).toBeCloseTo(off, 9);
    // and it still starts where it did
    expect(JSON.stringify(sim.machine.start)).toBe(before);
  });

  test("a part taken away takes what hung on it along", () => {
    const sim = new Simulation(PRESETS[0].make(), still);
    run(sim, 0.5);
    const [, rod] = sim.machine.parts;
    sim.change(() => removePart(sim.machine, rod.id));
    expect(sim.machine.parts.map((p) => p.type)).toEqual(["anchor"]);
    expect(sim.machine.start).toEqual({});
    expect(sim.sys.coords).toHaveLength(0);
    expect(sim.advance(0.1)).toBe(0);
  });

  test("a bob that is pulled comes to the hand, and a pivot can be carried", () => {
    const sim = new Simulation(PRESETS[4].make(), still);
    const [anchor, , , last] = sim.machine.parts;
    const from = sim.posOf(last.id)!;
    expect(sim.grab(last.id, from)).toBe(true);
    sim.pull([1.5, 1.5]);
    run(sim, 3);
    const to = sim.posOf(last.id)!;
    expect(Math.hypot(to[0] - 1.5, to[1] - 1.5)).toBeLessThan(0.2);
    sim.letGo();
    const n = sim.sys.coords.length;
    expect(sim.grab(anchor.id, [0, 3.5])).toBe(true);
    expect(sim.sys.coords).toHaveLength(n + 2);
    sim.pull([1, 4]);
    run(sim, 2);
    sim.letGo();
    expect(sim.sys.coords).toHaveLength(n);
    expect(Math.hypot(anchor.props.x - 1, anchor.props.y - 4)).toBeLessThan(
      0.3
    );
    expect(Object.keys(sim.machine.start).some((k) => /:b[xy]$/.test(k))).toBe(
      false
    );
  });

  test("while it stands still a bob goes round its pivot, and keeps its rod", () => {
    const sim = new Simulation(PRESETS[0].make(), still);
    const [, rod] = sim.machine.parts;
    sim.put(rod.id, [5, 3]);
    sim.settle();
    const [x, y] = sim.posOf(rod.id)!;
    expect(x).toBeCloseTo(1.4, 9);
    expect(y).toBeCloseTo(3, 9);
    sim.restart();
    expect(sim.posOf(rod.id)![0]).toBeCloseTo(1.4, 9);
  });

  test("balls stay above the ground", () => {
    const sim = new Simulation(PRESETS[5].make(), still);
    for (let t = 0; t < 5; t += 1 / 60) {
      sim.advance(1 / 60);
      for (const p of sim.machine.parts)
        if (p.type === "ball")
          expect(sim.posOf(p.id)![1]).toBeGreaterThan(p.props.R - 0.01);
    }
  });
});

describe("what was saved", () => {
  test("comes back the same", () => {
    for (const { make } of PRESETS) {
      const m = make();
      expect(readMachine(JSON.stringify(m))).toEqual(m);
    }
  });
  test("broken saves open as far as they are right", () => {
    expect(readMachine("")).toEqual(emptyMachine());
    expect(readMachine("[1")).toEqual(emptyMachine());
    expect(readMachine("null")).toEqual(emptyMachine());
    const m = readMachine(
      JSON.stringify({
        g: "much",
        parts: [
          { id: "p1", type: "anchor", props: { x: 1, y: null, evil: 2 } },
          { id: "p2", type: "rod", parent: "p9", props: {} },
          { id: "p3", type: "rod", parent: "p2", props: {} },
          { id: "p4", type: "rod", parent: "p4", props: {} },
          { id: "p5", type: "rocket" },
          { id: "p6", type: "ball", props: { m: -3 } },
        ],
        start: { "p6:x": { q: 1, w: "no" }, "p2:th": { q: 1, w: 0 } },
      })
    );
    expect(m.parts.map((p) => p.id)).toEqual(["p1", "p6"]);
    expect(m.parts[1].props.m).toBeGreaterThan(0);
    expect(m.parts[0].props).not.toHaveProperty("evil");
    expect(m.start).toEqual({});
    expect(m.g).toBe(9.81);
  });
});

describe("rows for the graph", () => {
  const rows = (
    make: () => ReturnType<typeof emptyMachine>,
    taken: string[] = []
  ) => {
    const sim = new Simulation(make(), still);
    expect(beyondDesmos(sim.sys)).toEqual([]);
    return desmosRows({
      sys: sim.sys,
      program: sim.P,
      q: sim.q,
      w: sim.w,
      parts: sim.machine.parts,
      taken,
    })!;
  };
  test("define each name once, and end in the step", () => {
    for (const { make } of PRESETS) {
      const { list } = rows(make);
      const names = list
        .filter((s) => !s.startsWith("\\operatorname"))
        .map((s) => s.split("=")[0]);
      expect(new Set(names).size).toBe(names.length);
      expect(list[list.length - 1]).toMatch(/^S_\{tep\}=.*\\to/);
    }
  });
  test("keep off the names that the graph has", () => {
    const taken = namesIn([
      row("1", "g=3"),
      row("2", "h_{step}=1"),
      row("3", "m_1=1"),
      row("4", "f\\left(x\\right)=x"),
      row("5"),
    ]);
    expect([...taken]).toEqual(["g", "h_{step}", "m_{1}", "f"]);
    const { list } = rows(PRESETS[0].make, [...taken]);
    for (const name of taken)
      expect(list.some((s) => s.startsWith(`${name}=`))).toBe(false);
  });
});
