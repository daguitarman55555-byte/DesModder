import { curveOf } from "./curve";
import type { FrameGround, FrameWorld } from "./frame";
import {
  BARS,
  Frames,
  type BarType,
  type FrameBar,
  type FrameJoint,
  type Hold,
  type StockName,
} from "./frames";

const G = 9.81;
type J = [x: number, y: number, hold?: Hold, m?: number, more?: { ang?: number; stiff?: boolean }]; // prettier-ignore
const joint = ([x, y, hold = "free", m = 0, more]: J, i: number): FrameJoint => ({ id: `j${i}`, x, y, hold, props: { m, ang: more?.ang ?? 0 }, stiff: more?.stiff }); // prettier-ignore
type B = [type: BarType, a: number, b: number, props?: Record<string, number>, stock?: StockName]; // prettier-ignore
const bar = ([type, a, b, props, stock = "steel"]: B, i: number): FrameBar => ({
  id: `b${i}`,
  type,
  a: `j${a}`,
  b: `j${b}`,
  stock,
  props: {
    ...Object.fromEntries(
      Object.entries(BARS[type].props).map(([k, p]) => [k, p.def])
    ),
    ...props,
  },
});
const make = (joints: J[], bars: B[], g = G) => ({
  joints: joints.map(joint),
  bars: bars.map(bar),
  g,
});
const world = (grounds: FrameGround[] = [], g = G, air = 0): FrameWorld => ({
  ...{ g, air, grounds },
});
const run = (F: Frames, W: FrameWorld, t: number, each?: () => void) => {
  const h = F.span;
  for (let i = 0; i < Math.round(t / h); i++) {
    expect(F.step(h, W, true)).toBe(true);
    each?.();
  }
};
const books = (F: Frames, g = G) => F.energy(g) - F.given + F.lost;

describe("frames of bars", () => {
  test("a bar on a pin swings with the period of a physical pendulum", () => {
    const L = 1;
    const a = 0.01;
    const F = new Frames(
      make(
        [
          [0, 0, "pin"],
          [L * Math.sin(a), -L * Math.cos(a)],
        ],
        [["link", 0, 1]]
      )
    );
    const crossings: number[] = [];
    let [was, t] = [a, 0];
    run(F, world(), 8, () => {
      t += F.span;
      const [x] = F.posOf("j1")!;
      if (was < 0 !== x < 0) crossings.push(t - F.span * (x / (x - was)));
      was = x;
    });
    const n = crossings.length - 1;
    const T = (2 * (crossings[n] - crossings[0])) / n;
    expect(T).toBeCloseTo(2 * Math.PI * Math.sqrt((2 * L) / (3 * G)), 4);
  });

  test("a four-bar linkage keeps its energy and the lengths of its bars", () => {
    const F = new Frames(
      make(
        [
          [0, 0, "pin"],
          [0, 0.6],
          [1.4, 1.1],
          [1.6, 0, "pin"],
        ],
        [
          ["link", 0, 1],
          ["link", 1, 2],
          ["link", 3, 2],
        ]
      )
    );
    expect(F.bodies).toHaveLength(1);
    expect(F.bodies[0].freedom()).toEqual({ ways: 1, spare: 0 });
    const E = books(F);
    let most = 0;
    run(F, world(), 10, () => {
      most = Math.max(most, Math.abs(books(F) - E));
    });
    expect(most).toBeLessThan(1e-7);
    const [a, b] = [F.posOf("j1")!, F.posOf("j2")!];
    expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(
      Math.hypot(1.4, 0.5),
      5
    );
  });

  test("a crank drives a piston as geometry has it", () => {
    const [r, l] = [0.3, 1];
    const F = new Frames(
      make(
        [
          [0, 0, "pin"],
          [r, 0],
          [r + l, 0, "slide", 2],
        ],
        [
          ["crank", 0, 1, { rps: 1, T: 1e5 }],
          ["link", 1, 2],
        ]
      )
    );
    const E = books(F);
    let off = 0;
    run(F, world(), 3, () => {
      const [x, y] = F.posOf("j1")!;
      const a = Math.atan2(y, x);
      const want = r * Math.cos(a) + Math.sqrt(l * l - (r * Math.sin(a)) ** 2);
      off = Math.max(off, Math.abs(F.posOf("j2")![0] - want));
    });
    expect(off).toBeLessThan(2e-5);
    expect(F.speedAt("b0")).toBeCloseTo(2 * Math.PI, 2);
    expect(books(F)).toBeCloseTo(E, 5);
  });

  test("a truss carries its load as by hand, and its supports carry its weight", () => {
    // two bars up to a load, 3-4-5
    const drawn = make(
      [
        [-0.6, 0, "pin"],
        [0.6, 0, "slide"],
        [0, 0.8, "free", 100],
      ],
      [
        ["link", 0, 2],
        ["link", 1, 2],
        ["link", 0, 1],
      ]
    );
    const F = new Frames(drawn);
    expect(F.bodies[0].freedom()).toEqual({ ways: 0, spare: 0 });
    const one = F.massOf(drawn.bars[0]);
    const P = (100 + one) * G;
    // each leg carries half of it over its slope, 4/5
    expect(F.forceIn("b0")).toBeCloseTo(-P / 2 / 0.8, 0);
    expect(F.forceIn("b2")).toBeCloseTo((P / 2) * 0.75, 0);
    run(F, world(), 1);
    const all = F.bodies[0].heavy * G;
    const [a, b] = [F.supportOf("j0", G)!, F.supportOf("j1", G)!];
    expect(a[1] + b[1]).toBeCloseTo(all, 3);
    expect(b[0]).toBe(0);
    expect(Math.max(...F.bodies[0].v.map(Math.abs))).toBeLessThan(1e-6);
  });

  test("a clamped beam bends under a load as Euler and Bernoulli have it", () => {
    const m = 1;
    const drawn = make(
      [
        [0, 0, "pin", 0, { stiff: true }],
        [1, 0, "free", m],
      ],
      [["beam", 0, 1, { d: 20 }]]
    );
    const F = new Frames(drawn);
    expect(F.bodies[0].settle({ g: G })).toBe(true);
    const EI = (2e11 * Math.PI * 0.01 ** 4) / 4;
    const own = (7850 * Math.PI * 0.01 ** 2 * G) / 8;
    const dip = (m * G) / 3 / EI + own / EI;
    expect(-F.posOf("j1")![1] / dip).toBeCloseTo(1, 1);
    // the stress at the clamp is M r/I
    const M = m * G + own * 4;
    const s = (M * 0.01) / ((Math.PI * 0.01 ** 4) / 4) / 4e8;
    expect(F.strain(drawn.bars[0]) / s).toBeGreaterThan(0.85);
    expect(F.strain(drawn.bars[0]) / s).toBeLessThan(1.02);
  });

  test("a stiff joint keeps the angle that a free one lets go", () => {
    const shape = (stiff: boolean) =>
      new Frames(
        make(
          [
            [0, 1, "pin"],
            [0.5, 1, "free", 0, { stiff }],
            [0.5, 1.5],
          ],
          [
            ["link", 0, 1],
            ["link", 1, 2],
          ]
        )
      );
    const angle = (F: Frames) => {
      const [a, b, c] = ["j0", "j1", "j2"].map((k) => F.posOf(k)!);
      const [ux, uy, vx, vy] = [a[0] - b[0], a[1] - b[1], c[0] - b[0], c[1] - b[1]]; // prettier-ignore
      return Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
    };
    const [firm, loose] = [shape(true), shape(false)];
    expect(firm.bodies[0].freedom().ways).toBe(1);
    expect(loose.bodies[0].freedom().ways).toBe(2);
    for (const F of [firm, loose]) run(F, world(), 1);
    expect(angle(firm)).toBeCloseTo(Math.PI / 2, 2);
    expect(Math.abs(angle(loose) - Math.PI / 2)).toBeGreaterThan(0.1);
  });

  test("a rope hangs still where it is hung, and only pulls", () => {
    const drawn = make(
      [
        [0, 1, "pin"],
        [1, 1.2, "pin"],
      ],
      [["cord", 0, 1, { L: 1.5 }, "nylon"]]
    );
    const F = new Frames(drawn);
    const before = F.wayOf(drawn.bars[0]);
    run(F, world(), 1);
    F.wayOf(drawn.bars[0]).forEach(([x, y], i) => {
      expect(Math.hypot(x - before[i][0], y - before[i][1])).toBeLessThan(2e-3);
    });
    expect(F.forceIn("b0")).toBeGreaterThan(0);
  });

  test("a ram goes in and out by its stroke, and its work is in the books", () => {
    const F = new Frames(
      make(
        [
          [0, 0, "pin"],
          [1, 0, "slide", 3],
        ],
        [["ram", 0, 1, { A: 20, f: 1 }]]
      )
    );
    const E = books(F);
    let [lo, hi] = [9, 0];
    run(F, world(), 2, () => {
      const [x] = F.posOf("j1")!;
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    });
    expect(lo).toBeCloseTo(0.8, 3);
    expect(hi).toBeCloseTo(1.2, 3);
    expect(books(F)).toBeCloseTo(E, 6);
  });
});

describe("frames on the ground", () => {
  const level = (mu: number, e: number): FrameGround => ({
    curve: curveOf(
      [
        [-1, 0],
        [1, 0],
      ],
      true,
      true
    ),
    mu,
    e,
  });
  test.each([0, 0.3, 0.6, 0.9, 1])("a weight comes back with e = %d", (e) => {
    const F = new Frames(make([[0, 1.06, "free", 0.512]], []));
    const E = books(F);
    let [low, top] = [false, 0];
    run(F, world([level(0, e)]), 1.4, () => {
      const [, y] = F.posOf("j0")!;
      const [, vy] = F.speedOf("j0")!;
      if (y < 0.0601) low = true;
      if (low && vy > 0) top = Math.max(top, vy);
    });
    const v = Math.sqrt(2 * G);
    expect(top / v).toBeGreaterThan(Math.max(e, 0.1) - 0.02);
    expect(top / v).toBeLessThan(Math.max(e, 0.1) + 0.02);
    expect(books(F)).toBeCloseTo(E, 8);
  });

  test("on a slope it holds below μ = tan α, and slides above", () => {
    const a = 0.4;
    const slope = (mu: number): FrameGround => ({
      ...{ mu, e: 0 },
      curve: curveOf(
        [
          [0, 0],
          [Math.cos(a), -Math.sin(a)],
        ],
        true,
        true
      ),
    });
    const down = (mu: number) => {
      const R = 0.075;
      const F = new Frames(
        make([[R * Math.sin(a), R * Math.cos(a), "free", 1]], [])
      );
      const E = books(F);
      run(F, world([slope(mu)]), 1);
      expect(books(F)).toBeCloseTo(E, 7);
      const [vx, vy] = F.speedOf("j0")!;
      return Math.hypot(vx, vy);
    };
    expect(down(0.6)).toBeLessThan(3e-3);
    expect(down(0.2) / (G * (Math.sin(a) - 0.2 * Math.cos(a)))).toBeCloseTo(1, 2); // prettier-ignore
  });

  test("in a round bowl it goes to and fro without loss", () => {
    // half a circle of radius 1 about (0, 1)
    const line = Array.from({ length: 13 }, (_, i): [number, number] => {
      const t = Math.PI * (1 + i / 12);
      return [Math.cos(t), 1 + Math.sin(t)];
    });
    const R = 0.075;
    const a = 0.8;
    const F = new Frames(
      make([[(1 - R) * Math.sin(a), 1 - (1 - R) * Math.cos(a), "free", 1]], [])
    );
    const E = books(F);
    let high = 0;
    run(F, world([{ curve: curveOf(line), mu: 0, e: 1 }]), 6, () => {
      const [x, y] = F.posOf("j0")!;
      if (x < 0) high = Math.max(high, y);
      expect(Math.hypot(x, y - 1)).toBeLessThan(1);
    });
    expect(high).toBeCloseTo(1 - (1 - R) * Math.cos(a), 2);
    expect(books(F)).toBeCloseTo(E, 6);
  });

  test("a frame that stands on the ground stays on it", () => {
    const F = new Frames(
      make(
        [
          [-0.5, 0],
          [0.5, 0],
          [0, 0.8, "free", 20],
        ],
        [
          ["link", 0, 1],
          ["link", 1, 2],
          ["link", 2, 0],
        ]
      )
    );
    const E = books(F);
    run(F, world([level(0.5, 0.2)]), 4);
    for (const [k, x] of [
      ["j0", -0.5],
      ["j1", 0.5],
    ] as const) {
      // prettier-ignore
      expect(F.posOf(k)![0]).toBeCloseTo(x, 2);
      expect(Math.abs(F.posOf(k)![1])).toBeLessThan(2e-3);
    }
    expect(books(F)).toBeCloseTo(E, 6);
  });
});

describe("frames by hand and motor", () => {
  test("a motor feels ⅓ mL² of a bar on a pin, and what hangs on it", () => {
    const joints: J[] = [
      [0, 0, "pin"],
      [1, 0, "free", 2],
    ];
    const drawn = make(joints, [["link", 0, 1]]);
    const F = new Frames({ ...drawn, rotors: [{ bar: "b0", J: 0.5, b: 0 }] });
    const m = F.massOf(drawn.bars[0]);
    expect(F.inertiaAt("b0", world())).toBeCloseTo(m / 3 + 2 + 0.5, 3);
    // and its torque turns it so
    F.setTorque("b0", 5);
    run(F, world([], 0), 0.1);
    expect(F.speedAt("b0")).toBeCloseTo((5 * 0.1) / (m / 3 + 2.5), 3);
  });

  test("what a hand gives is in the books, also with a support in it", () => {
    const F = new Frames(
      make(
        [
          [0, 1, "pin"],
          [0.4, 0.2, "free", 1],
        ],
        [["link", 0, 1]]
      )
    );
    const E = books(F);
    for (const [id, x, y] of [
      ["j1", 0.6, 1.4],
      ["j0", 0.7, 1.5],
    ] as const) {
      // prettier-ignore
      expect(F.grab(id, F.posOf(id)!)).toBe(true);
      F.pull([x, y]);
      run(F, world(), 1);
      if (id === "j0") expect(F.posOf("j0")![0]).toBeCloseTo(0.7, 6);
      F.letGo();
      run(F, world(), 0.5);
    }
    expect(F.given).not.toBeCloseTo(0, 2);
    expect(books(F)).toBeCloseTo(E, 6);
  });

  test("put together again it goes on as it was", () => {
    const drawn = make(
      [
        [0, 0, "pin"],
        [0.7, 0.2],
        [1.2, -0.3, "free", 1],
      ],
      [
        ["link", 0, 1],
        ["cord", 1, 2, { L: 0.72 }, "nylon"],
      ]
    );
    const F = new Frames(drawn);
    run(F, world(), 0.4);
    const again = new Frames(drawn, F);
    expect(again.energy(G)).toBeCloseTo(F.energy(G), 9);
    for (const X of [F, again]) run(X, world(), 0.3);
    const [a, b] = [F.posOf("j2")!, again.posOf("j2")!];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1e-3);
  });
});
