/** What is on nothing: carts, blocks, ground of any shape, springs between any two things, and trails. */
import {
  closest,
  contactNumbers,
  contactTerms,
  curveOf,
  fitStroke,
  heading,
  heightAt,
  near,
  stretches,
  type Ar,
  type ContactSpec,
} from "../../mechanics";
import {
  addPart,
  emptyMachine,
  FOREVER,
  readMachine,
  removePart,
  trailOf,
  type Machine,
  type Point,
} from "./model";
import { Simulation } from "./Simulation";
import { Trails } from "./trails";

const still = () => 0;
const G = 9.81;
const simulate = (build: (m: Machine) => void) => {
  const m = emptyMachine();
  build(m);
  return new Simulation(m, still);
};
const run = (sim: Simulation, seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
    sim.advance(1 / 60);
    if (sim.stuck) throw new Error(sim.stuck);
  }
};
const cart = (m: Machine, x: number, y: number, props = {}) =>
  addPart(
    m,
    "cart",
    { props: { free: 1, mw: 0.1, ...props } },
    { x, y, th: 0, wa: 0, wb: 0 }
  );
const block = (m: Machine, x: number, y: number, props = {}) =>
  addPart(m, "slider", { props: { m: 2, ...props } }, { x, y, th: 0 });
const slope = (m: Machine, a: number, props = {}) =>
  addPart(m, "ground", {
    line: [
      [0, 0],
      [-Math.cos(a), Math.sin(a)],
    ],
    props: { before: 1, after: 1, e: 0, ...props },
  });
const v = (sim: Simulation, id: string, slot: string) =>
  sim.w[sim.index(id, slot)];
const q = (sim: Simulation, id: string, slot: string) =>
  sim.q[sim.index(id, slot)];

describe("a line of ground", () => {
  const wave: Point[] = [
    [-2, 1],
    [-1, 0.1],
    [0, 0.4],
    [0.7, 1],
    [0.7, 1],
    [1.5, 0],
    [3, 0],
  ];
  test("goes through its places, smooth but for the corner", () => {
    const curve = curveOf(wave);
    for (const p of wave) expect(closest(curve, ...p).d).toBeLessThan(1e-9);
    curve.forEach((s, i) => {
      if (!i) return;
      const was = curve[i - 1];
      expect(Math.hypot(s.a[0] - was.b[0], s.a[1] - was.b[1])).toBeLessThan(1e-9); // prettier-ignore
      const [a, b] = [heading(was, true), heading(s, false)];
      const straight = a[0] * b[0] + a[1] * b[1];
      if (s.corner) expect(straight).toBeLessThan(0.8);
      else expect(straight).toBeGreaterThan(1 - 1e-7);
    });
    expect(curve.filter((s) => s.corner)).toHaveLength(1);
  });
  test("is as far as it is found to be, in the direction that is found", () => {
    const curve = curveOf(wave, true, true);
    const d = (x: number, y: number) => closest(curve, x, y).d;
    for (let i = 0; i < 300; i++) {
      const [x, y] = [-4 + ((i * 0.618) % 1) * 9, -1 + ((i * 0.377) % 1) * 3];
      const far = d(x, y);
      const { wall, inside } = near;
      const n = wall
        ? [near.x, near.y]
        : [x - near.x, y - near.y].map((z) => ((inside ? -1 : 1) * z) / Math.hypot(x - near.x, y - near.y)); // prettier-ignore
      const h = 1e-6;
      const slopes = [
        (d(x + h, y) - d(x - h, y)) / 2 / h,
        (d(x, y + h) - d(x, y - h)) / 2 / h,
      ];
      // where two places are as near as each other there is no one direction
      if (Math.abs(Math.hypot(...slopes) - 1) > 1e-3 || far < 1e-4) continue;
      expect(slopes[0]).toBeCloseTo(n[0], 4);
      expect(slopes[1]).toBeCloseTo(n[1], 4);
    }
    const flat = curveOf([[0, 0], [1, 0]], false, true); // prettier-ignore
    expect(closest(flat, 500, 0.25).d).toBeCloseTo(0.25, 9);
    expect(closest(flat, -3, 4).d).toBeCloseTo(5, 9);
    expect(heightAt(flat, 2, 5)).toBeCloseTo(0, 9);
    expect(heightAt(flat, 2, -1)).toBe(-Infinity);
    expect(heightAt(curve, 0, 5)).toBeCloseTo(0.4, 9);
  });
  test("drawn by an unsteady hand it is a few arcs, and keeps its corners", () => {
    const hand = (x: number, y: number, i: number): Point => [
      x + 0.8 * Math.sin(i * 1.7),
      y + 0.8 * Math.cos(i * 2.3),
    ];
    const bow = Array.from({ length: 120 }, (_, i) =>
      hand(100 - 90 * Math.cos(i / 38), -90 * Math.sin(i / 38), i)
    );
    const line = fitStroke(bow, 2.5)!;
    expect(line.length).toBeLessThan(25);
    const curve = curveOf(line);
    for (const p of bow) expect(closest(curve, ...p).d).toBeLessThan(3);
    expect(curve.some((s) => s.corner)).toBe(false);
    const roof = Array.from({ length: 101 }, (_, i) =>
      hand(3 * i, i < 50 ? 2 * i : 200 - 2 * i, i)
    );
    const two = curveOf(fitStroke(roof, 2.5)!);
    expect(two.filter((s) => s.corner)).toHaveLength(1);
    expect(closest(two, 150, 100).d).toBeLessThan(3);
    // level for long, and then down
    const down = Array.from({ length: 121 }, (_, i) =>
      hand(3 * i, i < 80 ? 0 : 1.8 * (80 - i), i)
    );
    const bent = curveOf(fitStroke(down, 2.5)!);
    for (const p of down) expect(closest(bent, ...p).d).toBeLessThan(3);
    expect(fitStroke([[0, 0]], 2.5)).toBeUndefined();
    expect(fitStroke([[0, 0], [3, 1]], 2.5)).toBeUndefined(); // prettier-ignore
  });
  test("plain numbers and any other arithmetic find the same forces", () => {
    const FA: Ar<number> = {
      add: (a, b) => a + b,
      sub: (a, b) => a - b,
      mul: (a, b) => a * b,
      div: (a, b) => a / b,
      sqrt: Math.sqrt,
      atan2: Math.atan2,
      sincos: (a) => [Math.sin(a), Math.cos(a)],
      c: (x) => x,
      n: (a) => a,
    };
    const spec = (more: Partial<ContactSpec>): ContactSpec => ({
      ...{ part: "a", dx: null as any, dy: null as any, R: 0.1, n: null },
      ...{ m: 1, mu: 0.4, e: 0.3, deps: [0, 1], armed: true, ...more },
    });
    const runs = stretches(curveOf(wave), 0.1);
    const kinds: Partial<ContactSpec>[] = [
      ...runs.map((r) => ({ run: r })),
      { box: [0.5, 0.2], solid: true },
      { box: [0.5, 0.2], solid: true, R: 0.4, tilt: 0.2, sector: { turn: null as any, from: 0.5, sweep: 4 } }, // prettier-ignore
    ];
    let hits = 0;
    for (const more of kinds)
      for (let i = 0; i < 400; i++) {
        const x = [((i * 0.618) % 1) * 5 - 2, ((i * 0.377) % 1) * 1.6 - 0.4];
        const vals = Float64Array.of(...x, 1, 0, 0, 1);
        const w = Float64Array.of(0.3, -0.7);
        const [a, b] = [new Float64Array(2), [0, 0]];
        contactNumbers([spec(more)], vals, w, a, [0]);
        contactTerms(FA, [spec(more)], vals, w, b);
        expect([...a]).toEqual(b);
        if (a[1]) hits++;
      }
    expect(hits).toBeGreaterThan(50);
  });
});

describe("carts and blocks that are on nothing", () => {
  test("a cart without ground falls, and does not turn", () => {
    const sim = simulate((m) => cart(m, 1, 3));
    run(sim, 1);
    expect(q(sim, "p1", "x")).toBeCloseTo(1, 12);
    expect(q(sim, "p1", "y")).toBeCloseTo(3 - G / 2, 9);
    expect(q(sim, "p1", "th")).toBeCloseTo(0, 12);
  });
  test("it stands on its wheels where it is put near the ground", () => {
    const sim = simulate((m) => {
      addPart(m, "ground", { props: { y: 0 } });
      cart(m, 0, 0.6);
    });
    sim.stand(sim.part("p2")!, 0.4);
    sim.settle();
    const { h, rw } = sim.part("p2")!.props;
    expect(q(sim, "p2", "y")).toBeCloseTo(h / 2 + 2 * rw, 4);
    run(sim, 3);
    expect(q(sim, "p2", "y")).toBeCloseTo(h / 2 + 2 * rw, 3);
    expect(q(sim, "p2", "x")).toBeCloseTo(0, 6);
    expect(Math.abs(sim.balance)).toBeLessThan(1e-4);
  });
  test("it rolls down a slope as fast as its wheels let it", () => {
    const a = 0.3;
    const sim = simulate((m) => {
      slope(m, a);
      cart(m, 0, 0.7, { M: 2, mw: 0.5 });
    });
    sim.stand(sim.part("p2")!, 1);
    sim.settle();
    expect(q(sim, "p2", "th")).toBeCloseTo(-a, 6);
    run(sim, 0.5);
    const from = [v(sim, "p2", "x"), v(sim, "p2", "y")];
    run(sim, 1);
    const by = Math.hypot(v(sim, "p2", "x") - from[0], v(sim, "p2", "y") - from[1]); // prettier-ignore
    // each wheel turns as well: ½m_w more to move
    expect(by).toBeCloseTo((G * Math.sin(a) * 3) / 3.5, 2);
    // and rolls without slipping
    expect(v(sim, "p2", "wa") * -0.13).toBeCloseTo(Math.hypot(v(sim, "p2", "x"), v(sim, "p2", "y")), 2); // prettier-ignore
    expect(Math.abs(sim.balance)).toBeLessThan(1e-3);
  });
  test("a block holds on a slope that is not too steep, and slides on one that is", () => {
    const a = 0.35;
    const on = (mu: number) => {
      const sim = simulate((m) => {
        slope(m, a, { mu });
        block(m, 0, 0.5, { bw: 0.4, bh: 0.2 });
      });
      sim.stand(sim.part("p2")!, 1);
      sim.settle();
      return sim;
    };
    const holds = on(0.6);
    const x = q(holds, "p2", "x");
    run(holds, 4);
    expect(q(holds, "p2", "x")).toBeCloseTo(x, 2);
    const slides = on(0.2);
    run(slides, 0.5);
    const was = v(slides, "p2", "x");
    run(slides, 1);
    expect((v(slides, "p2", "x") - was) / Math.cos(a)).toBeCloseTo(
      G * (Math.sin(a) - 0.2 * Math.cos(a)),
      1
    );
    expect(Math.abs(slides.balance)).toBeLessThan(2e-3);
  });
  test("a tall block falls over where a low one stays", () => {
    const on = (bh: number) => {
      const sim = simulate((m) => {
        slope(m, 0.35, { mu: 1.5 });
        block(m, 0, 1.2, { bw: 0.2, bh });
      });
      sim.stand(sim.part("p2")!, 2);
      sim.settle();
      run(sim, 2);
      return q(sim, "p2", "th");
    };
    expect(on(0.3)).toBeCloseTo(-0.35, 2); // 0.2/0.3 > tan 0.35
    expect(on(0.8)).toBeLessThan(-1); // 0.2/0.8 < tan 0.35
  });
  test("blocks lie on each other, on a hilltop and on a peak, and through none of it", () => {
    const pile = simulate((m) => {
      addPart(m, "ground", { props: { y: 0 } });
      block(m, 0, 0.21, { bw: 0.5, bh: 0.2 });
      block(m, 0.1, 0.62, { bw: 0.4, bh: 0.2 });
      block(m, 0, 1.3, { bw: 0.3, bh: 0.2 });
    });
    run(pile, 3);
    expect(q(pile, "p2", "y")).toBeCloseTo(0.2, 2);
    expect(q(pile, "p3", "y")).toBeCloseTo(0.6, 2);
    expect(q(pile, "p4", "y")).toBeCloseTo(1.0, 2);
    for (const line of [
      [[-1, 0], [0, 0.6], [1, 0]], // prettier-ignore
      [[-1, 0], [0, 0.6], [0, 0.6], [1, 0]], // prettier-ignore
    ] as Point[][]) {
      const sim = simulate((m) => {
        addPart(m, "ground", { line, props: { mu: 1, e: 0 } });
        block(m, 0, 0.9, { bw: 0.5, bh: 0.1 });
      });
      run(sim, 0.7);
      expect(q(sim, "p2", "y")).toBeCloseTo(0.7, 2);
    }
  });
  test("a ball rolls through a valley and nearly as high up again, with no bump", () => {
    const line = Array.from({ length: 9 }, (_, i): Point => {
      const x = -2 + i / 2;
      return [x, 0.4 * x * x];
    });
    const sim = simulate((m) => {
      addPart(m, "ground", { line, props: { mu: 0.8, e: 0.2 } });
      addPart(m, "ball", { props: { R: 0.1 } }, { x: -1.4, y: 0.95, turn: 0 });
    });
    let high = -Infinity;
    let least = Infinity;
    const curve = curveOf(line);
    for (let t = 0; t < 2.4; t += 1 / 60) {
      sim.advance(1 / 60);
      const [x, y] = sim.posOf("p2")!;
      if (t > 0.4) least = Math.min(least, 0.1 - closest(curve, x, y).d);
      if (x > 0) high = Math.max(high, y);
    }
    expect(least).toBeGreaterThan(-2e-3); // it never leaves it
    expect(high).toBeGreaterThan(0.8);
    expect(high).toBeLessThan(0.95);
    expect(Math.abs(sim.balance)).toBeLessThan(1e-3);
  });
  test("a cart runs off the end of its ground, and tips over the edge", () => {
    const sim = simulate((m) => {
      addPart(m, "ground", { line: [[-3, 0], [0, 0]] }); // prettier-ignore
      cart(m, -1, 0.51);
      m.start["p2:x"] = { q: -1, w: 1 };
    });
    run(sim, 2);
    expect(q(sim, "p2", "y")).toBeLessThan(-1);
    expect(q(sim, "p2", "th")).toBeLessThan(-0.5);
  });
  test("a pendulum hits a loose block and pushes it away; momentum is shared in the air", () => {
    const sim = simulate((m) => {
      addPart(m, "ground", { props: { y: 0, mu: 0.3 } });
      const a = addPart(m, "anchor", { props: { x: 0, y: 1.7 } });
      addPart(m, "rod", { parent: a.id, props: { l: 1.4, m: 3 } }, { th: -1.4 }); // prettier-ignore
      block(m, 0.55, 0.36, { bw: 0.3, bh: 0.35 });
    });
    run(sim, 2);
    expect(q(sim, "p4", "x")).toBeGreaterThan(0.8);
    const air = simulate((m) => {
      m.g = 0;
      block(m, -1, 0, { m: 1, bw: 0.2, bh: 0.2 });
      block(m, 0, 0.1, { m: 3, bw: 0.2, bh: 0.2 });
      m.start["p1:x"] = { q: -1, w: 2 };
    });
    run(air, 1.5);
    expect(v(air, "p1", "x") + 3 * v(air, "p2", "x")).toBeCloseTo(2, 9);
    expect(v(air, "p2", "x")).toBeGreaterThan(0.4);
    expect(v(air, "p2", "x")).toBeGreaterThanOrEqual(v(air, "p1", "x"));
  });
  test("what falls hard on a hilly ground wins no energy, and hardly any is unaccounted for", () => {
    // a wave drawn by hand; peaks and arcs that the block leaves in the middle of a hit
    const drawn = Array.from({ length: 61 }, (_, i): Point => {
      const down = 70 * Math.sin(i / 14) + 0.7 * i;
      return [-9.86 + 0.139 * i, 0.9 - 0.02315 * down];
    });
    const steep: Point[] = [[-6, 2.06], [-4, 0.07], [-2, 0.95], [0, 0.03], [0, 0.03], [2, 0.36], [4, 0.64], [6, 2.52]]; // prettier-ignore
    const off = (line: Point[], x: number, th: number) => {
      const sim = simulate((m) => {
        addPart(m, "ground", { line });
        cart(m, x, 3);
        const b = block(m, x + 2.4, 4.3);
        m.start[`${b.id}:th`] = { q: th, w: 0 };
      });
      run(sim, 1.6);
      return Math.abs(sim.balance);
    };
    expect(off(fitStroke(drawn, 0.06)!, -6, 0)).toBeLessThan(0.02);
    for (const [x, th] of [[-2.6, 1], [-1.5, 2.2], [0.4, 0.3]]) // prettier-ignore
      expect(off(steep, x, th)).toBeLessThan(0.2);
  });
  test("a pendulum swings on a free cart as on one that is on a rail", () => {
    const on = (free: number) => {
      const sim = simulate((m) => {
        addPart(m, "ground", { props: { y: 0, mu: 1, e: 0 } });
        const c = free
          ? cart(m, 0, 0.51, { mw: 0.01, w: 3, M: 6 })
          : addPart(m, "cart", { props: { y: 0.51, w: 3, M: 6 } }, { x: 0 });
        addPart(m, "rod", { parent: c.id, props: { l: 1, m: 1, oy: 2 } }, { th: 0.4 }); // prettier-ignore
      });
      run(sim, 1.5);
      return q(sim, "p2", "x");
    };
    expect(on(1)).toBeCloseTo(on(0), 2);
  });
});

describe("a spring between any two things", () => {
  test("two balls swing on it at √(k/μ), and it is as strong pressed as drawn", () => {
    const sim = simulate((m) => {
      m.g = 0;
      const a = addPart(
        m,
        "ball",
        { props: { m: 1 } },
        { x: 0, y: 0, turn: 0 }
      );
      const b = addPart(m, "ball", { props: { m: 3 } }, { x: 1.2, y: 0, turn: 0 }); // prettier-ignore
      addPart(m, "spring", {
        path: [{ id: a.id }, { id: b.id }],
        props: { k: 30, s: 1 },
      });
    });
    const T = (2 * Math.PI) / Math.sqrt(30 / 0.75);
    const apart = () => sim.posOf("p2")![0] - sim.posOf("p1")![0];
    sim.advance(T / 2);
    expect(apart()).toBeCloseTo(0.8, 6);
    sim.advance(T / 2);
    expect(apart()).toBeCloseTo(1.2, 6);
    expect(Math.abs(sim.balance)).toBeLessThan(1e-7);
  });
  test("its damper takes out what the books say, and it holds a cart to a gear", () => {
    const sim = simulate((m) => {
      const g = addPart(m, "gear", { props: { x: 0, y: 3, r: 0.6 } });
      const c = cart(m, 0.4, 1);
      addPart(m, "spring", {
        path: [
          { id: g.id, ox: 0.4, oy: 0 },
          { id: c.id, ox: 0.3, oy: 0.2 },
        ],
        props: { k: 60, c: 2, s: 1.4 },
      });
    });
    run(sim, 3);
    expect(Math.abs(sim.balance)).toBeLessThan(1e-5);
    expect(sim.spent).toBeGreaterThan(0.1);
    expect(sim.gearOf("p1").angle).not.toBe(0);
  });
});

describe("trails", () => {
  const sim = () =>
    simulate((m) => {
      const a = addPart(m, "anchor", { props: { x: 0, y: 2 } });
      const r = addPart(m, "rod", { parent: a.id }, { th: 1 });
      addPart(m, "rod", { parent: r.id }, { th: 2 });
      addPart(m, "ball", {}, { x: 3, y: 0, turn: 0 });
      addPart(m, "gear", { props: { x: -3 } });
    });
  test("a bob at the end has one, any part can be given one, and one can stay", () => {
    const s = sim();
    const t = new Trails();
    const go = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        s.advance(1 / 60);
        t.note(s, 0.002);
      }
    };
    go(1);
    expect([...t.all.keys()]).toEqual(["p3"]);
    Object.assign(s.machine.trails, { p2: 0.5, p3: 0, p4: FOREVER, p5: 2 });
    go(3);
    expect([...t.all.keys()].sort()).toEqual(["p2", "p4", "p5"]);
    const first = (id: string) => s.t - t.all.get(id)!.at[2];
    // what is seen for half a second is not kept much longer
    expect(first("p2")).toBeGreaterThanOrEqual(0.5);
    expect(first("p2")).toBeLessThan(2.5);
    expect(first("p4")).toBeGreaterThan(2.9);
    expect(trailOf(s.machine, s.part("p2")!)).toBe(0.5);
    s.change(() => removePart(s.machine, "p4"));
    t.note(s, 0.002);
    expect(t.all.has("p4")).toBe(false);
  });
  test("one that stays has an end to its size, however long it runs", () => {
    const at = { t: 0 };
    const t = new Trails();
    const s = sim();
    s.machine.trails = { p3: 0, p4: FOREVER };
    const fake = Object.create(s, {
      t: { get: () => at.t },
      posOf: {
        value: () => [Math.sin(at.t * 7), Math.cos(at.t * 5)],
      },
    }) as Simulation;
    for (let i = 0; i < 60 * 60 * 20; i++) {
      at.t = i / 60;
      t.note(fake, 1e-4);
    }
    const { at: kept } = t.all.get("p4")!;
    expect(kept.length).toBeLessThanOrEqual(72000);
    expect(kept[2]).toBeLessThan(0.1);
  });
});

test("all of it is there again after it was saved", () => {
  const sim = simulate((m) => {
    addPart(m, "ground", { line: [[0, 0], [1, 0.5], [2, 0]], props: { after: 1 } }); // prettier-ignore
    const c = cart(m, 0, 2);
    const b = block(m, 3, 2, { bw: 0.3 });
    addPart(m, "spring", { path: [{ id: c.id, ox: 0.1, oy: 0 }, { id: b.id, ox: 0, oy: 0 }] }); // prettier-ignore
    m.trails = { p2: FOREVER, p3: 4 };
  });
  expect(readMachine(JSON.stringify(sim.machine))).toEqual(sim.machine);
  // and what is not right in it is left out
  const broken = JSON.parse(JSON.stringify(sim.machine));
  broken.parts[0].line = [[0, 0], "x"];
  broken.parts[1].props.mw = 0;
  broken.parts[3].path = [{ id: "p2" }];
  const m = readMachine(JSON.stringify(broken));
  expect(m.parts.map((p) => p.type)).toEqual(["ground", "cart", "slider"]);
  expect(m.parts[0].line).toBeUndefined();
  expect(m.parts[1].props.mw).toBeGreaterThan(0);
});
