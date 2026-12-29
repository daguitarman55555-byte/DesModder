/** Bars and joints in the builder: on the sheet, in the machine, in saves, in words and as rows. */
import { beyondFrames, desmosRows } from "../../mechanics";
import { FRAME_KINDS, frameSample } from "./frameKinds";
import { frameEquations } from "./frameEquations";
import {
  addBar,
  addJoint,
  canCrank,
  mergeJoints,
  removeFrame,
} from "./frameModel";
import { hitFrame } from "./frameDrawing";
import { addComp, addPart, addWire, emptyMachine, namesOf, readMachine, type Machine } from "./model"; // prettier-ignore
import { PRESETS } from "./presets";
import { machineOf } from "./rows-in-numbers";
import { Simulation } from "./Simulation";
import { sheetOf } from "./toGraph";

const run = (sim: Simulation, seconds: number) => {
  for (let k = Math.round(seconds * 60); k > 0; k--) {
    sim.advance(1 / 60);
    if (sim.stuck) throw new Error(sim.stuck);
  }
};
const make = (build: (m: Machine) => void) => {
  const m = emptyMachine();
  build(m);
  return new Simulation(m, () => 0);
};
const preset = (start: string) => {
  const found = PRESETS.find((p) => p.name.startsWith(start));
  if (!found) throw new Error(start);
  return new Simulation(found.make(), () => 0);
};
const FRAMED = [
  "Four-bar",
  "Engine",
  "Battery motor that drives a piston",
  "Walking leg",
  "Straight line",
  "Truss",
  "Springy beam",
];
const PIN = { hold: "pin" } as const;
const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("examples with bars", () => {
  test.each(FRAMED)("%s runs, and its books add up", (name) => {
    const sim = preset(name);
    run(sim, 5);
    const size = Math.abs(sim.frames.given) + Math.abs(sim.board.given) + 10;
    expect(Math.abs(sim.balance) / size).toBeLessThan(2e-3);
  });
  test("Peaucellier's C goes along a line", () => {
    const sim = preset("Straight line");
    const c = sim.machine.joints[5].id;
    const [, y0] = sim.frames.posOf(c)!;
    let wide = 0;
    for (let i = 0; i < 180; i++) {
      run(sim, 1 / 60);
      const [x, y] = sim.frames.posOf(c)!;
      wide = Math.max(wide, Math.abs(x));
      expect(Math.abs(y - y0)).toBeLessThan(1e-4);
    }
    expect(wide).toBeGreaterThan(0.5);
  });
  test("the bridge carries half its load on each side, and stands", () => {
    const sim = preset("Truss");
    run(sim, 1);
    const { joints } = sim.machine;
    const ends = [joints[0], joints[4]].map((j) => sim.frames.supportOf(j.id, 9.81)!); // prettier-ignore
    expect(ends[0][1]).toBeCloseTo(ends[1][1], 2);
    expect(ends[0][1]).toBeGreaterThan(4905);
  });
});

describe("a motor of the circuit turns a bar", () => {
  const motorised = (over = {}) =>
    make((m) => {
      m.g = 0;
      const a = addJoint(m, [0, 0], PIN);
      const b = addJoint(m, [0.5, 0], { props: { m: 2 } });
      const bar = addBar(m, "link", a.id, b.id);
      const s = addComp(m, "battery", [0, 2], { props: { eps: 6, r: 0.5 } });
      const e = addComp(m, "motor", [2, 2], {
        drives: bar.id,
        props: { K: 0.3, R: 1, L: 1e-4, b: 0.002, mf: 0.5, rf: 0.1, ratio: 2, ...over }, // prettier-ignore
      });
      addWire(m, [s.id, 0], [e.id, 0]);
      addWire(m, [s.id, 1], [e.id, 1]);
    });
  test("as fast as on paper, on the way and in the end", () => {
    const sim = motorised();
    const mass = sim.frames.massOf(sim.machine.bars[0]);
    const J = 2 * 0.25 + (mass * 0.25) / 3 + 4 * 0.0025;
    const [K, b] = [0.6, 0.008];
    const end = (K * 6) / (K * K + 1.5 * b);
    const rate = (K * K) / 1.5 / J + b / J;
    run(sim, 1);
    const om = () => sim.frames.speedAt(sim.machine.bars[0].id);
    expect(om() / (end * (1 - Math.exp(-rate)))).toBeCloseTo(1, 2);
    run(sim, 30);
    expect(om() / end).toBeCloseTo(1, 4);
    expect(Math.abs(sim.balance) / sim.board.given).toBeLessThan(1e-3);
  });
  test("lets go of a bar that has no axle any more", () => {
    const sim = motorised();
    const [a] = sim.machine.joints;
    sim.change(() => {
      a.hold = "free";
      expect(canCrank(sim.machine, sim.machine.bars[0])).toBe(false);
    });
    const again = readMachine(JSON.stringify(sim.machine));
    expect(again.comps[1].drives).toBeUndefined();
  });
});

describe("on the sheet", () => {
  test("every kind on the shelf stands and runs", () => {
    for (const kind of Object.values(FRAME_KINDS).flat())
      run(new Simulation(frameSample(kind), () => 0), 0.5);
  });
  test("the pictures of the joints show how each is held", () => {
    const held = FRAME_KINDS.joint.map((k) => frameSample(k).joints[0].hold);
    expect(held).toEqual(["pin", "free", "slide", "slide", "free", "slide", "free", "pin"]); // prettier-ignore
  });
  test("saves come back as they were, and broken ones as far as they are right", () => {
    for (const { make } of PRESETS) {
      const m = make();
      expect(readMachine(JSON.stringify(m))).toEqual(m);
    }
    const m = readMachine(
      JSON.stringify({
        joints: [
          { id: "j1", x: 0, y: 0, hold: "glue", props: { m: -4 } },
          { id: "j2", x: 1, y: null },
          { id: "j3", x: 1, y: 0, hold: "pin" },
          { id: "p4", x: 1, y: 0 },
        ],
        bars: [
          { id: "b1", type: "link", a: "j1", b: "j3", stock: "cheese" },
          { id: "b2", type: "link", a: "j1", b: "j2" },
          { id: "b3", type: "link", a: "j1", b: "j1" },
          { id: "b4", type: "laser", a: "j1", b: "j3" },
        ],
      })
    );
    expect(m.joints.map((j) => j.id)).toEqual(["j1", "j3"]);
    expect(m.joints[0]).toMatchObject({ hold: "free", props: { m: 0 } });
    expect(m.bars.map((b) => [b.id, b.stock])).toEqual([["b1", "steel"]]);
  });
  test("taking away, and joining", () => {
    const m = emptyMachine();
    const [a, b, c, d] = [
      addJoint(m, [0, 0], PIN),
      addJoint(m, [1, 0]),
      addJoint(m, [2, 0]),
      addJoint(m, [2.1, 0], { props: { m: 1 } }),
    ].map((j) => j.id);
    addBar(m, "link", a, b);
    const last = addBar(m, "link", b, c);
    mergeJoints(m, c, d);
    expect(last.b).toBe(d);
    expect(m.joints.map((j) => j.id)).toEqual([a, b, d]);
    removeFrame(m, last.id);
    // the weight stays, and b holds the other bar
    expect(m.joints.map((j) => j.id)).toEqual([a, b, d]);
    removeFrame(m, m.bars[0].id);
    expect(m.joints.map((j) => j.id)).toEqual([a, d]);
  });
  test("a drag makes another linkage, and leaves the rest as it moves", () => {
    const sim = make((m) => {
      const a = addJoint(m, [0, 0], PIN);
      const b = addJoint(m, [1, 0]);
      addBar(m, "link", a.id, b.id);
      const c = addJoint(m, [3, 0], PIN);
      const d = addJoint(m, [4, 0]);
      addBar(m, "link", c.id, d.id);
    });
    const [, b, , d] = sim.machine.joints.map((j) => j.id);
    run(sim, 0.5);
    const [other, speed] = [sim.frames.posOf(d)!, sim.frames.speedOf(d)!];
    expect(sim.put(b, [1.5, 0.5])).toBeUndefined();
    expect(far(sim.frames.posOf(b)!, [1.5, 0.5])).toBeLessThan(1e-9);
    expect(sim.frames.posOf(d)).toEqual(other);
    expect(sim.frames.speedOf(d)).toEqual(speed);
    run(sim, 1);
    expect(far(sim.frames.posOf(b)!, [0, 0])).toBeCloseTo(Math.hypot(1.5, 0.5), 4); // prettier-ignore
    sim.restart();
    expect(far(sim.frames.posOf(b)!, [1.5, 0.5])).toBeLessThan(1e-9);
  });
  test("a rope is not drawn out beyond its length", () => {
    const sim = make((m) => {
      const [a, b] = [addJoint(m, [0, 0], PIN), addJoint(m, [1, 0])];
      addBar(m, "cord", a.id, b.id);
    });
    expect(sim.put("j2", [2, 0])).toMatch(/full length/);
    expect(sim.machine.joints.map((j) => j.x)).toEqual([0, 1]);
  });
  test("a joint is under the pointer before its bar", () => {
    const sim = preset("Engine");
    const [, { a, b, id }] = sim.machine.bars;
    expect(hitFrame(sim, 100, sim.frames.posOf(b)!)).toEqual({ id: b, joint: true }); // prettier-ignore
    expect(hitFrame(sim, 100, sim.middleOf({ a, b }))?.id).toBe(id);
    expect(hitFrame(sim, 100, [2.4, 0])).toBeUndefined();
  });
  test("frames and the ground: a dropped bar comes to lie on it", () => {
    const sim = make((m) => {
      addPart(m, "ground", { props: { y: 0, e: 0.2 } });
      const [a, b] = [addJoint(m, [0, 1]), addJoint(m, [1, 1.4])];
      addBar(m, "link", a.id, b.id);
    });
    run(sim, 6);
    for (const { id } of sim.machine.joints)
      expect(Math.abs(sim.frames.posOf(id)![1])).toBeLessThan(0.02);
  });
});

describe("equations", () => {
  test("of a pendulum, and none for a machine without bars", () => {
    expect(frameEquations(preset("Double pendulum"))).toEqual([]);
    const sim = make((m) => {
      const [a, b] = [addJoint(m, [0, 0], PIN), addJoint(m, [1, 0])];
      addBar(m, "link", a.id, b.id);
    });
    const lines = frameEquations(sim);
    expect(lines).toContain(
      "\\left(x_{B}-x_{A}\\right)^{2}+\\left(y_{B}-y_{A}\\right)^{2}=\\ell_{AB}^{2}"
    );
    expect(lines).toContain(
      "\\frac{1}{3}m_{AB}\\ddot{y}_{B}=S_{AB}\\frac{y_{A}-y_{B}}{\\ell_{AB}}-\\frac{1}{2}m_{AB}g"
    );
  });
});

describe("rows for the graph", () => {
  const rowsOf = (sim: Simulation) => {
    const frame = sheetOf(sim)!;
    expect(beyondFrames(frame)).toEqual([]);
    const { sys, P, q, w, machine, board, t } = sim;
    const circuit = { board, names: namesOf(machine.comps), lines: [], rings: [] }; // prettier-ignore
    return desmosRows({
      ...{ sys, program: P, q, w, parts: machine.parts, clock: t, frame },
      ...(!board.empty && { circuit }),
    })!;
  };
  const follow = (sim: Simulation, seconds: number, close: number) => {
    const rows = machineOf(rowsOf(sim).list);
    const h = rows.value("h_{step}");
    const names = [...sheetOf(sim)!.names];
    for (let k = Math.round(seconds / h); k > 0; k--) rows.step();
    run(sim, seconds);
    for (const [id, name] of names) {
      const at = sim.frames.posOf(id)!;
      const seen = placeOf(rows, name);
      expect(far(seen, at)).toBeLessThan(close);
    }
  };
  /** a point's row is a pair: its two halves */
  const placeOf = (rows: ReturnType<typeof machineOf>, name: string) =>
    [0, 1].map((c) => rows.value(`P_{${name}}${"xy"[c]}`));

  test("what they cannot hold is told", () => {
    expect(beyondFrames(sheetOf(preset("Springy beam"))!)).toEqual([
      "a beam that bends",
      "a rope that can go slack",
    ]);
  });
  test.each([
    // a crank here takes a moment to get going, and gives way a little: in the rows it does not
    ["Four-bar", 1, 5e-3, 0.7],
    ["Engine", 1, 5e-3, 0.7],
    ["Walking leg", 1, 1e-2, 0.7],
    ["Battery motor that drives a piston", 2, 5e-3, 0],
    ["Straight line", 2, 2e-4, 0],
    ["Truss", 0.5, 1e-3, 0],
  ] as const)(
    "%s goes as the builder has it",
    (name, seconds, close, after) => {
      const sim = preset(name);
      run(sim, after);
      follow(sim, seconds, close);
    }
  );
  test.each(["coil", "ram", "stiff", "tilted", "running"])("%s too", (what) => {
    const sim = make((m) => {
      const a = addJoint(m, [0, 0], PIN);
      const b = addJoint(m, [1, 0.3], {
        stiff: what === "stiff",
        props: { m: 1 },
      });
      const type = what === "coil" || what === "ram" ? what : "link";
      // a stiff joint gives way a little here, and in the rows not: thick bars hardly do
      const props: Record<string, number> = what === "stiff" ? { d: 150 } : {};
      addBar(m, type, a.id, b.id, { props });
      const c = addJoint(m, [1.8, -0.2], what === "tilted" ? { hold: "slide", props: { ang: 30, m: 1 } } : {}); // prettier-ignore
      addBar(m, "link", b.id, c.id, { props });
    });
    if (what === "running") run(sim, 0.7);
    follow(sim, 1, 2e-3);
  });
});
