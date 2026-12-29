import { beyondDesmos, derive, desmosRows, program } from "../../mechanics";
import { KINDS, sample } from "./kinds";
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

describe("pulleys, ropes and gears against those derived by hand", () => {
  test("Atwood machine with a heavy pulley, and the pull on each side", () => {
    const [m1, m2, Mp] = [2.2, 1.4, 1.2];
    const sim = simulate((m) => {
      addPart(m, "pulley", { props: { m1, m2, Mp, y: 9 } }, { s: 0 });
    });
    const a = ((m1 - m2) * G) / (m1 + m2 + Mp / 2);
    expect(accelerations(sim)[0]).toBeCloseTo(a, 10);
    run(sim, 0.3);
    const [left, right] = sim.pullOf("p1")!;
    expect(left).toBeCloseTo(m1 * (G - a), 6);
    expect(right).toBeCloseTo(m2 * (G + a), 6);
  });

  test("two gears in mesh, one on a torsion spring", () => {
    const [r1, r2, m1, m2, k, b] = [0.45, 0.9, 0.8, 2, 4, 0.3];
    const [psi, u] = [0.7, -1.1];
    const sim = simulate((m) => {
      const p = addPart(m, "gear", { props: { r: r2, m: m2, k, b } });
      addPart(m, "gear", { props: { x: r1 + r2, r: r1, m: m1 } });
      m.start[`${p.id}:psi`] = { q: psi, w: u };
    });
    // the small gear's ½m₁r₁² counts (r₂/r₁)² times
    const inertia = 0.5 * m2 * r2 ** 2 + 0.5 * m1 * r1 ** 2 * (r2 / r1) ** 2;
    expect(accelerations(sim)).toHaveLength(1);
    expect(accelerations(sim)[0]).toBeCloseTo((-k * psi - b * u) / inertia, 10);
    expect(sim.gearOf("p2").speed).toBeCloseTo((-u * r2) / r1, 12);
  });

  /** a rod with a dry hinge on each of three gears in a row. `first`: whose angle is the coordinate */
  const train = (first: number, turned = 0) =>
    simulate((m) => {
      const [r, x] = [
        [0.45, 0.9, 0.3],
        [0, 1.35, 2.55],
      ];
      const ways = r.map((v, i) => ((i % 2 ? -1 : 1) * r[0]) / v);
      const order = [first, ...[0, 1, 2].filter((i) => i !== first)];
      const ids: string[] = [];
      for (const i of order) {
        const a = ways[i] * 0.4 + (i === 2 ? turned : 0);
        const p = addPart(m, "gear", {
          props: { r: r[i], x: x[i], y: 0, m: 1 + i, k: i === 2 ? 3 : 0, a },
        });
        m.start[`${p.id}:psi`] = { q: a, w: ways[i] * 1.5 };
        ids[i] = p.id;
      }
      for (const i of [0, 1, 2]) {
        const p = addPart(m, "rod", {
          parent: ids[i],
          props: { l: 0.7, m: 0.5, ox: 0.2, oy: 0.1, b: 0.02, Tc: 0.05 },
        });
        m.start[`${p.id}:th`] = { q: 0.3 * i, w: 0.4 };
      }
    });
  test("a train moves the same whichever gear its equations are written for", () => {
    for (const turned of [0, 0.7]) {
      const sims = [0, 1, 2].map((i) => train(i, turned));
      const at = (sim: Simulation) =>
        sim.machine.parts
          .filter((p) => p.type === "rod")
          .flatMap((p) => sim.posOf(p.id)!);
      sims.forEach((sim) => run(sim, 1.5));
      const [a, b, c] = sims.map(at);
      a.forEach((x, i) => {
        expect(b[i]).toBeCloseTo(x, 7);
        expect(c[i]).toBeCloseTo(x, 7);
      });
      for (const sim of sims) expect(Math.abs(sim.balance)).toBeLessThan(1e-6);
    }
  });
  test("a gear in mesh is what the driven one of the old pair was", () => {
    const rod = { l: 1.3, m: 0.8, ox: 0.6, oy: 0.1 };
    const z = new Float64Array(2);
    // here the small gear leads, and the rod hangs from the one that it turns
    const sim = simulate((m) => {
      const a = addPart(m, "gear", { props: { x: 0, y: 0, r: 0.8, m: 1 } });
      const b = addPart(m, "gear", {
        props: { x: 1.3, y: 0, r: 0.5, m: 2, k: 6, b: 0.1 },
      });
      m.start[`${a.id}:psi`] = { q: 0.35, w: 1 };
      m.start[`${b.id}:psi`] = { q: -0.56, w: -1.6 };
      const p = addPart(m, "rod", { parent: b.id, props: rod });
      m.start[`${p.id}:th`] = { q: 0.9, w: 2 };
    });
    const was = derive(
      [
        {
          id: "p1",
          type: "gears",
          props: { x: 0, y: 0, r1: 0.8, r2: 0.5, m1: 1, m2: 2, k: 6, b: 0.1 },
        },
        {
          id: "p2",
          type: "rod",
          parent: "p1",
          props: { mr: 0, b: 0, R: 0, ...rod },
        },
      ],
      G
    );
    program(was).accel(
      Float64Array.of(-0.56, 0.9),
      Float64Array.of(-1.6, 2),
      z
    );
    const [psi, th] = accelerations(sim);
    expect(-1.6 * psi).toBeCloseTo(z[0], 9);
    expect(th).toBeCloseTo(z[1], 9);
  });

  /** two balls on one rope over a guide pulley, straight down on both sides */
  const hung = (m1: number, m2: number) =>
    simulate((m) => {
      const o = addPart(m, "anchor", { props: { x: 0, y: 3 } });
      const wheel = addPart(m, "idler", { parent: o.id, props: { r: 0.3 } });
      const ball = (mass: number, x: number) =>
        addPart(m, "ball", { props: { m: mass } }, { x, y: 1.5, turn: 0 }).id;
      addPart(m, "rope", {
        path: [
          { id: ball(m1, -0.3) },
          { id: wheel.id, s: 1 },
          { id: ball(m2, 0.3) },
        ],
        props: { L0: 3 + 0.3 * Math.PI },
      });
    });
  test("two weights on a rope fall as an Atwood machine", () => {
    const [m1, m2] = [2, 1.5];
    const sim = hung(m1, m2);
    expect(sim.ropes().get("p5")!.length).toBeCloseTo(3 + 0.3 * Math.PI, 12);
    run(sim, 0.5);
    const a = ((m1 - m2) * G) / (m1 + m2);
    const fallen = 1.5 - sim.posOf("p3")![1];
    // the rope gives by a millimetre, T L/EA
    expect(Math.abs(fallen - (a * sim.t ** 2) / 2)).toBeLessThan(3e-3);
  });
  test("a rope never pushes", () => {
    const sim = hung(1, 1);
    // thrown up: the rope hangs loose, and catches it with a jerk
    sim.w[sim.index("p3", "y")] = 3;
    let [most, least, slack] = [0, 0, false];
    for (let t = 0; t < 2; t += 1 / 600) {
      sim.advance(1 / 600);
      const rope = sim.ropes().get("p5")!;
      most = Math.max(most, rope.tension);
      least = Math.min(least, rope.tension);
      slack ||= rope.length < sim.part("p5")!.props.L0 - 0.05;
    }
    expect(slack).toBe(true);
    expect(least).toBe(0);
    expect(most).toBeGreaterThan(50);
  });

  test("a rope that winds on and lifts off never jumps", () => {
    const sim = simulate((m) => {
      const o = addPart(m, "anchor", { props: { x: 0, y: 0 } });
      const wheel = addPart(m, "idler", { parent: o.id, props: { r: 0.2 } });
      const tied = addPart(m, "anchor", { props: { x: -1, y: -1 } });
      const ball = addPart(m, "ball", {}, { x: 1, y: -1, turn: 0 });
      addPart(m, "rope", {
        path: [{ id: tied.id }, { id: wheel.id, s: 1 }, { id: ball.id }],
        props: { L0: 99 },
      });
    });
    const lengths: number[] = [];
    // two turns one way, four back
    for (let i = 0; i <= 3000; i++) {
      const a = -0.8 - 4 * Math.PI * (i < 1000 ? i / 1000 : 2 - i / 1000);
      sim.q[0] = 1.4 * Math.cos(a);
      sim.q[1] = 1.4 * Math.sin(a);
      lengths.push(sim.ropes().get("p5")!.length);
    }
    const steps = lengths.slice(1).map((x, i) => Math.abs(x - lengths[i]));
    expect(Math.max(...steps)).toBeLessThan(1.4 * 4 * Math.PI * 1.01e-3);
    // each turn takes the way round the wheel
    expect(lengths[1000] - lengths[0]).toBeCloseTo(2 * 2 * Math.PI * 0.2, 9);
    // off the wheel it is straight, whichever way the ball has gone round
    expect(lengths[3000]).toBeCloseTo(
      Math.hypot(1.4 * Math.cos(0.8) + 1, 1 - 1.4 * Math.sin(0.8)),
      9
    );
  });
});

describe("a pulley that is let go", () => {
  const atwood = (more: Record<string, number> = {}) =>
    simulate((m) => {
      addPart(m, "ground", { props: { y: 0 } });
      addPart(m, "pulley", { props: { y: 2.6, m1: 3, ...more } }, { s: 0 });
    });
  test("its block lands and stays above the ground, and the books go on", () => {
    const sim = atwood();
    expect(sim.sys.coords).toHaveLength(1);
    const size = 3 * G * 1.5;
    let told = "";
    for (let t = 0; t < 4; t += 1 / 60) {
      sim.advance(1 / 60);
      told ||= sim.news ?? "";
      expect(sim.posOf("p2:a")![1]).toBeGreaterThan(0.2);
      expect(Math.abs(sim.balance) / size).toBeLessThan(2e-3);
    }
    expect(told).toMatch(/landed/);
    expect(sim.isLoose("p2")).toBe(true);
    // what it starts from has not changed, and nothing of the flight is saved
    expect(Object.keys(sim.machine.start)).toEqual(["p2:s"]);
    expect(JSON.stringify(sim.machine)).not.toMatch(/loose/);
    // another value in the middle of it, and back to the start
    sim.change(() => {
      sim.machine.g = 5;
    });
    expect(sim.isLoose("p2")).toBe(true);
    sim.restart();
    expect(sim.isLoose("p2")).toBe(false);
    expect(sim.sys.coords).toHaveLength(1);
    expect([...sim.q]).toEqual([0]);
  });
  test("it lets go at the same place and speed", () => {
    const sim = atwood();
    let [y, v] = [0, 0];
    while (!sim.isLoose("p2")) {
      [, y] = sim.posOf("p2:a")!;
      [v] = sim.w;
      sim.advance(1 / 2880);
    }
    const i = sim.index("p2", "ya");
    expect(Math.abs(sim.q[i] - y)).toBeLessThan((2 * Math.abs(v)) / 2880);
    expect(sim.w[i]).toBeCloseTo(-v, 2);
  });
  test("pulling a block down lifts the other one, and the rope stays on", () => {
    const sim = atwood({ m1: 1, m2: 1 });
    const from = sim.posOf("p2:a")!;
    expect(sim.grab("p2", from, "a")).toBe(true);
    // slowly, by a third of a metre
    for (let t = 0; t < 1; t += 1 / 60) {
      sim.pull([from[0], from[1] - 0.33 * t]);
      sim.advance(1 / 60);
    }
    expect(sim.isLoose("p2")).toBe(false);
    expect(sim.posOf("p2:a")![1]).toBeCloseTo(from[1] - 0.33, 1);
    expect(sim.posOf("p2:b")![1]).toBeCloseTo(from[1] + 0.33, 1);
  });
  test("lifting a block fast makes the rope slack, and it is taut again after", () => {
    const sim = atwood({ m1: 1, m2: 1 });
    const [x, y] = sim.posOf("p2:a")!;
    sim.grab("p2", [x, y], "a");
    let [told, slack] = ["", 0];
    for (let t = 0; t < 0.4; t += 1 / 60) {
      sim.pull([x, y + 2.5 * t]);
      sim.advance(1 / 60);
      told ||= sim.news ?? "";
      slack = Math.max(slack, sim.winch("p2")?.slack ?? 0);
    }
    expect(told).toMatch(/slack/);
    expect(slack).toBeGreaterThan(0.02);
    sim.letGo();
    run(sim, 3);
    expect(sim.stuck).toBeUndefined();
    expect(sim.winch("p2")!.slack).toBeLessThan(1);
  });
  test("it can be carried, with its rope on and with its rope free", () => {
    for (const land of [false, true]) {
      const sim = atwood({ m1: 1.2 });
      if (land) while (!sim.isLoose("p2")) sim.advance(1 / 60);
      expect(sim.grab("p2", [0, 2.6])).toBe(true);
      for (let t = 0; t < 1.5; t += 1 / 60) {
        sim.pull([0.5 * Math.min(1, t), 2.6 + 0.4 * Math.min(1, t)]);
        sim.advance(1 / 60);
        expect(sim.stuck).toBeUndefined();
      }
      sim.letGo();
      const { x, y } = sim.part("p2")!.props;
      expect(Math.hypot(x - 0.5, y - 3)).toBeLessThan(0.1);
      expect(sim.part("p2")!.carried).toBeUndefined();
      expect(Object.keys(sim.machine.start)).toEqual(["p2:s"]);
      expect(Math.abs(sim.balance)).toBeLessThan(0.1);
    }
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
      // what went through a circuit, from a battery or a generator, is in the books as well
      const passed = size + sim.board.given + sim.board.heat;
      expect(Math.abs(sim.balance) / passed).toBeLessThan(1e-3);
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

  test("what lies on the ground stays there when a value is changed", () => {
    const sim = simulate((m) => {
      addPart(m, "ground", { props: { y: 0 } });
      addPart(m, "ball", { props: { R: 0.2, m: 5 } }, { x: 0, y: 0.4 });
    });
    run(sim, 2);
    for (const g of [20, 3, 30]) {
      sim.change(() => {
        sim.machine.g = g;
      });
      run(sim, 1);
      expect(sim.posOf("p2")![1]).toBeCloseTo(0.2, 2);
    }
  });

  const twoGears = (more = {}) =>
    simulate((m) => {
      addPart(m, "gear", { props: { x: 1.5, y: 0, r: 1 } });
      addPart(m, "gear", { props: { x: 0, y: 0, r: 0.5, ...more } });
    });
  test("a gear is turned by its rim, and the other one turns the other way", () => {
    const sim = twoGears();
    const at = (cx: number, a: number): [number, number] => [
      cx + 0.4 * Math.cos(a),
      0.4 * Math.sin(a),
    ];
    const angles = () => ["p1", "p2"].map((id) => sim.gearOf(id).angle);
    // at rest it follows at once, past a whole turn as well
    sim.take("p1", at(1.5, 0), "rim");
    for (let a = 0.1; a < 7.05; a += 0.1) sim.put("p1", at(1.5, a), "rim");
    expect(angles()[0]).toBeCloseTo(7, 6);
    expect(angles()[1]).toBeCloseTo(-14, 6);
    sim.take("p2", at(0, 0), "rim");
    for (let a = 0.1; a < 2.05; a += 0.1) sim.put("p2", at(0, a), "rim");
    expect(angles()[0]).toBeCloseTo(6, 6);
    // in motion it is pulled round
    sim.grab("p2", at(0, 0), "rim");
    for (let a = 0; a < 1.005; a += 0.01) {
      sim.pull(at(0, a));
      sim.advance(1 / 60);
    }
    run(sim, 0.5);
    expect(angles()[1]).toBeCloseTo(-11, 2);
    sim.letGo();
  });

  test("a gear goes against the rim of another, and apart again as it was turned", () => {
    const sim = twoGears({ k: 2 });
    sim.settle();
    expect(sim.sys.coords).toHaveLength(1);
    sim.put("p2", [-1, 0]);
    expect(sim.sys.coords).toHaveLength(2);
    sim.take("p1", [2, 0], "rim");
    sim.put("p1", [1.5, 0.5], "rim");
    // near it: against it. Its spring stays as it is wound, and the teeth hold from there on
    sim.put("p2", [0.05, 0.02]);
    expect(sim.sys.coords).toHaveLength(1);
    const { x, y } = sim.part("p2")!.props;
    expect(Math.hypot(x - 1.5, y)).toBeCloseTo(1.5, 9);
    expect(sim.gearOf("p1").angle).toBeCloseTo(Math.PI / 2, 9);
    expect(sim.gearOf("p2").angle).toBeCloseTo(0, 9);
    // right on top of it, it still stands beside it
    sim.put("p2", [1.4, 0.2]);
    const on = sim.part("p2")!.props;
    expect(Math.hypot(on.x - 1.5, on.y)).toBeCloseTo(1.5, 9);
    expect(sim.put("p2", [-1, -1])).toBeUndefined();
    expect(sim.gearOf("p1").angle).toBeCloseTo(Math.PI / 2, 9);
  });

  test("three in a ring lock, and four turn", () => {
    const ring = (n: number) =>
      simulate((m) => {
        const far = 0.5 / Math.sin(Math.PI / n);
        for (let i = 0; i < n; i++)
          addPart(m, "gear", {
            props: {
              x: far * Math.cos((2 * Math.PI * i) / n),
              y: far * Math.sin((2 * Math.PI * i) / n),
              r: 0.5,
              a: 0.2,
            },
          });
      });
    const [three, four] = [ring(3), ring(4)];
    expect(three.sys.coords).toHaveLength(0);
    expect(three.isLocked("p2")).toBe(true);
    expect(three.gearOf("p2").angle).toBe(0.2);
    three.take("p1", [1, 0], "rim");
    expect(three.put("p1", [1, 1], "rim")).toMatch(/locked/);
    expect(three.grab("p1", [1, 0], "rim")).toBe(false);
    expect(four.sys.coords).toHaveLength(1);
    expect(four.isLocked("p2")).toBe(false);
    // a rod on a locked gear hangs where that is turned to
    const rod = simulate((m) => {
      m.parts = three.machine.parts.map((p) => ({ ...p }));
      addPart(m, "rod", { parent: "p2", props: { ox: 0.3 } }, { th: 0.5 });
    });
    const p = rod.part("p4")!;
    const [a, b] = [rod.mountOf(p), rod.posOf("p4")!];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(1.5, 2);
    run(rod, 1);
    expect(Math.abs(rod.balance)).toBeLessThan(1e-6);
  });

  test("a gear of another size keeps the train in mesh, where there is room", () => {
    const sim = simulate((m) => {
      for (const x of [0, 1, 2]) addPart(m, "gear", { props: { x, y: 0 } });
    });
    expect(sim.resizeGear(sim.part("p2")!, 0.3)).toBe(true);
    expect(sim.sys.coords).toHaveLength(1);
    expect(sim.part("p1")!.props.x).toBeCloseTo(0.2, 12);
    expect(sim.part("p3")!.props.x).toBeCloseTo(1.8, 12);
    sim.change(() => {
      addPart(sim.machine, "gear", { props: { x: 2.9, y: 0 } });
    });
    const before = sim.machine.parts.map((p) => ({ ...p.props }));
    expect(sim.resizeGear(sim.part("p1")!, 0.7)).toBe(false);
    expect(sim.machine.parts.map((p) => p.props)).toEqual(before);
  });

  test("the first gear of a train taken away in motion leaves the others turning", () => {
    const sim = simulate((m) => {
      for (const x of [0, 1, 2]) addPart(m, "gear", { props: { x, y: 0 } });
      m.start["p1:psi"] = { q: 0, w: 2 };
      m.start["p2:psi"] = { q: 0, w: -2 };
      m.start["p3:psi"] = { q: 0, w: 2 };
    });
    run(sim, 0.5);
    const { angle } = sim.gearOf("p2");
    sim.change(() => removePart(sim.machine, "p1"));
    expect(sim.gearOf("p2").angle).toBeCloseTo(angle, 12);
    expect(sim.gearOf("p2").speed).toBeCloseTo(-2, 12);
    expect(sim.gearOf("p3").speed).toBeCloseTo(2, 12);
    // and one at rest that comes into mesh shares the turning: two of three equal disks turned
    sim.change(() => {
      addPart(sim.machine, "gear", { props: { x: 0, y: 0 } }, { psi: 0 });
    });
    expect(sim.gearOf("p2").speed).toBeCloseTo(-4 / 3, 12);
  });

  test("gears that are carried take their train along, and stop at others", () => {
    const sim = simulate((m) => {
      for (const x of [0, 1, 4]) addPart(m, "gear", { props: { x, y: 0 } });
    });
    sim.grab("p1", [0, 0]);
    for (let i = 0; i < 90; i++) {
      sim.pull([6, 0]);
      sim.advance(1 / 60);
    }
    sim.letGo();
    const [a, b, c] = sim.machine.parts.map((p) => p.props.x);
    expect(b - a).toBeCloseTo(1, 9);
    expect(c - b).toBeGreaterThan(1);
    expect(c - b).toBeLessThan(1.03);
    expect(sim.sys.coords).toHaveLength(2);
  });

  test("a ball bounces off a gear and turns it", () => {
    const sim = simulate((m) => {
      addPart(m, "gear", { props: { x: 0, y: 0, r: 0.5 } });
      addPart(m, "gear", { props: { x: -1, y: 0, r: 0.5 } });
      addPart(m, "ball", {}, { x: 0.25, y: 1.5, turn: 0 });
    });
    let least = Infinity;
    for (let t = 0; t < 1.5; t += 1 / 120) {
      sim.advance(1 / 120);
      least = Math.min(least, Math.hypot(...sim.posOf("p3")!));
    }
    expect(least).toBeGreaterThan(0.59);
    // it comes down on the right side, and takes the rim down there with it
    expect(sim.gearOf("p1").speed).toBeLessThan(-0.01);
    expect(sim.gearOf("p2").speed).toBeCloseTo(-sim.gearOf("p1").speed, 12);
    expect(Math.abs(sim.balance)).toBeLessThan(0.02);
  });

  test("every kind on the shelf can be shown, and moves", () => {
    const names = Object.values(KINDS).flat();
    for (const kind of names) {
      const sim = new Simulation(sample(kind), still);
      expect([kind.name, sim.machine.parts.some((p) => p.type === kind.type)]).toEqual([kind.name, true]); // prettier-ignore
      for (const key of Object.keys(kind.props ?? {}))
        expect(sample(kind).parts.find((p) => p.type === kind.type)!.props).toHaveProperty(key); // prettier-ignore
      run(sim, 0.5);
      expect([kind.name, sim.stuck]).toEqual([kind.name, undefined]);
    }
    for (const list of Object.values(KINDS))
      expect(new Set(list.map((k) => k.name)).size).toBe(list.length);
  });

  test("no rope is drawn out by hand, and what it runs over takes it along", () => {
    const sim = new Simulation(PRESETS[8].make(), still);
    const rope = sim.machine.parts.find((p) => p.type === "rope")!;
    const [, light] = sim.machine.parts.filter((p) => p.type === "ball");
    const from = sim.posOf(light.id)!;
    expect(sim.put(light.id, [from[0] + 1, from[1] - 1])).toMatch(/length/);
    expect(sim.posOf(light.id)).toEqual(from);
    expect(sim.put(light.id, [from[0] - 0.2, from[1]])).toBeUndefined();
    const wheel = sim.machine.parts.find((p) => p.type === "idler")!;
    sim.change(() => removePart(sim.machine, wheel.id));
    expect(sim.part(rope.id)).toBeUndefined();
  });

  test("a ball that swings holds up one that is 40% heavier", () => {
    const sim = new Simulation(PRESETS[8].make(), still);
    const heavy = sim.machine.parts.find((p) => p.type === "ball")!;
    expect(heavy.props.m).toBe(1.4);
    for (let t = 0; t < 20; t += 0.1) {
      sim.advance(0.1);
      const [, y] = sim.posOf(heavy.id)!;
      expect(Math.abs(y - 1.6)).toBeLessThan(0.6);
    }
  });

  test("a rod on a gear and one on a pulley's block hang where they are put", () => {
    const [atwood, gears] = [PRESETS[6], PRESETS[7]].map(
      (p) => new Simulation(p.make(), still)
    );
    for (const [sim, l] of [
      [atwood, 0.9],
      [gears, 1.3],
    ] as const) {
      const rod = sim.machine.parts.find((p) => p.type === "rod")!;
      run(sim, 0.4);
      const [a, b] = [sim.mountOf(rod), sim.posOf(rod.id)!];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(l, 9);
      sim.put(rod.id, [a[0] + 5, a[1]]);
      expect(sim.posOf(rod.id)![0]).toBeCloseTo(a[0] + l, 9);
    }
    const rod = gears.machine.parts.find((p) => p.type === "rod")!;
    const [cx, cy] = gears.posOf("p1")!;
    const [mx, my] = gears.mountOf(rod);
    expect(Math.hypot(mx - cx, my - cy)).toBeCloseTo(0.6, 9);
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
  test("a pair of gears opens as two gears in mesh", () => {
    const m = readMachine(
      JSON.stringify({
        parts: [
          {
            id: "p1",
            type: "gears",
            props: { x: -1, y: 2, r1: 0.4, r2: 0.8, m1: 1, m2: 3, k: 5, b: 0 },
          },
          { id: "p2", type: "rod", parent: "p1", props: { ox: 0.3 } },
        ],
        start: { "p1:psi": { q: 0.4, w: 0 }, "p2:th": { q: 1, w: 0 } },
      })
    );
    expect(m.parts.map((p) => [p.id, p.type])).toEqual([
      ["p1", "gear"],
      ["p3", "gear"],
      ["p2", "rod"],
    ]);
    const sim = new Simulation(m, still);
    expect(sim.sys.coords.map((c) => c.part)).toEqual(["p1", "p2"]);
    expect(sim.part("p1")!.props).toMatchObject({ r: 0.8, m: 3, k: 5 });
    expect(sim.gearOf("p3").angle).toBeCloseTo(-0.8, 12);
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

describe("saved ropes and pulleys", () => {
  test("open only where what they need is there", () => {
    const anchor = (id: string) => ({ id, type: "anchor", props: {} });
    const read = (...parts: object[]) =>
      readMachine(JSON.stringify({ parts })).parts.map((p) => p.id);
    const rope = (...path: object[]) => ({ id: "p9", type: "rope", path });
    const [a, b] = [anchor("p1"), anchor("p2")];
    expect(read(a, b, rope({ id: "p1" }, { id: "p2" }))).toContain("p9");
    for (const bad of [
      rope(),
      rope({ id: "p1" }),
      rope({ id: "p1" }, { id: "p1" }),
      rope({ id: "p1" }, { id: "p7" }),
      rope({ id: "p1" }, { id: "p9" }),
      { ...rope(), path: "p1" },
      { id: "p9", type: "rod", parent: "p1:a" },
      { id: "p9", type: "idler" },
      { id: "p9", type: "idler", parent: "p9" },
    ])
      expect(read(a, b, bad)).toEqual(["p1", "p2"]);
    const pulley = { id: "p1", type: "pulley" };
    expect(read(pulley, { id: "p9", type: "rod", parent: "p1:b" })).toContain(
      "p9"
    );
    for (const parent of ["p1", "p1:c", "p1:", "p1:a:b"])
      expect(read(pulley, { id: "p9", type: "rod", parent })).toEqual(["p1"]);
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
  test("a rope that can go slack is told, not left out", () => {
    const beyond = PRESETS.map(({ make }) =>
      beyondDesmos(new Simulation(make(), still).sys)
    );
    expect(beyond.filter((x) => x.length).map((x) => x[0])).toEqual([
      expect.stringMatching(/slack/),
      expect.stringMatching(/slack/),
    ]);
  });
  test("define each name once, and end in the step", () => {
    for (const { make } of PRESETS) {
      if (make().parts.some((p) => p.type === "rope")) continue;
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
