/** Circuits against answers on paper: closed forms, and laws that must hold whatever is built. */
import {
  Board,
  COMPS,
  type Comp,
  type CompType,
  type Pin,
  type Wire,
} from "./circuit";
import { circuitStep } from "./circuit-rows";

type Listed = Record<string, [CompType, Record<string, number>?, boolean?]>;
const pin = (s: string): Pin => [s.split(".")[0], Number(s.split(".")[1])];
/** parts by name; wires as "a.0 b.1, c.0 d.0"; g is an earth */
export function sheet(parts: Listed, wires: string) {
  const all: Listed = { g: ["earth"], ...parts };
  const comps = Object.entries(all).map(
    ([id, [type, props, closed]]): Comp => ({
      id,
      type,
      closed,
      props: {
        ...Object.fromEntries(
          Object.entries(COMPS[type].props).map(([k, s]) => [k, s.def])
        ),
        ...props,
      },
    })
  );
  const list = wires.split(",").map((w, i): Wire => {
    const [a, b] = w.trim().split(" ").map(pin);
    return { id: `w${i}`, a, b };
  });
  const board = new Board(comps, list);
  const E0 = board.stored;
  const at = (id: string) => board.byId.get(id)!;
  return {
    board,
    at,
    v: (id: string) => board.v(at(id)),
    i: (id: string) => board.current(at(id)),
    run(seconds: number, h = 1 / 2880, each?: () => void) {
      for (let k = Math.round(seconds / h); k > 0; k--) {
        board.step(h);
        each?.();
      }
    },
    /** J that are not accounted for */
    off: () => board.given - board.heat - (board.stored - E0),
  };
}
const near = (seen: number, answer: number, share: number, size = answer) =>
  expect(Math.abs(seen - answer) / Math.abs(size || 1)).toBeLessThan(share);

describe("circuits", () => {
  test("resistors divide a voltage", () => {
    const s = sheet(
      { s: ["battery", { eps: 12, r: 1 }], a: ["resistor", { R: 2 }], b: ["resistor", { R: 6 }], c: ["resistor", { R: 6 }] }, // prettier-ignore
      "s.0 a.0, a.1 b.0, a.1 c.0, b.1 s.1, c.1 s.1, s.1 g.0"
    );
    s.run(0.01);
    near(s.i("a"), 2, 1e-9);
    near(s.v("b"), 6, 1e-9);
    near(s.board.given, 24 * s.board.t, 1e-9);
    near(s.board.heat, 24 * s.board.t, 1e-9);
  });
  test("a coil's current rises with L/R, a capacitor's voltage with RC", () => {
    const s = sheet(
      {
        s: ["battery", { eps: 9, r: 1e-3 }],
        r: ["resistor", { R: 9 }],
        l: ["inductor", { L: 1, r: 1 }],
        q: ["battery", { eps: 5, r: 1 }],
        c: ["capacitor", { C: 0.05 }],
      },
      "s.0 r.0, r.1 l.0, l.1 s.1, q.0 c.0, c.1 q.1, s.1 g.0"
    );
    s.run(0.1);
    near(s.i("l"), (9 / 10.001) * (1 - Math.exp(-1.0001)), 1e-6);
    near(s.v("c"), 5 * (1 - Math.exp(-2)), 1e-6);
    near(s.off(), 0, 1e-5);
  });
  test("coil and capacitor swing at 1/√(LC), and keep their energy", () => {
    const s = sheet(
      { c: ["capacitor", { C: 1e-3, v0: 10 }], l: ["inductor", { L: 0.1, r: 0 }] }, // prettier-ignore
      "c.0 l.0, c.1 l.1, c.1 g.0"
    );
    s.run(2);
    const w = 1 / Math.sqrt(1e-4);
    near(s.v("c"), 10 * Math.cos(w * s.board.t), 1e-2, 10);
    near(s.board.stored, 0.05, 1e-3);
  });
  test("one a thousand times quicker than a step is followed too", () => {
    const s = sheet(
      { c: ["capacitor", { C: 1e-6, v0: 10 }], l: ["inductor", { L: 1e-3, r: 2 }] }, // prettier-ignore
      "c.0 l.0, c.1 l.1, c.1 g.0"
    );
    s.run(1 / 720);
    const [a, w0] = [1000, 1e9];
    const w = Math.sqrt(w0 - a * a);
    const { t } = s.board;
    const answer = 10 * Math.exp(-a * t) * (Math.cos(w * t) + (a / w) * Math.sin(w * t)); // prettier-ignore
    near(s.v("c"), answer, 2e-2, 10 * Math.exp(-a * t));
    expect(s.board.behind).toBe(false);
  });
  test("a charged capacitor joined to an empty one keeps the charge and loses half the energy", () => {
    const s = sheet(
      { a: ["capacitor", { C: 0.05, v0: 10 }], k: ["switch"], b: ["capacitor", { C: 0.05 }] }, // prettier-ignore
      "a.0 k.0, k.1 b.0, a.1 g.0, b.1 g.0"
    );
    s.run(0.1);
    s.board.press("k", true);
    s.run(0.5);
    near(s.v("b"), 5, 1e-6);
    near(s.board.heat, 1.25, 2e-4);
  });
  test("alternating current meets R, L and C as impedances", () => {
    const [R, L, C, f] = [20, 0.1, 1e-4, 50];
    const s = sheet(
      {
        s: ["ac", { eps: 10, f, r: 1e-3 }],
        r: ["resistor", { R }],
        l: ["inductor", { L, r: 0 }],
        c: ["capacitor", { C }],
      },
      "s.0 r.0, r.1 l.0, l.1 c.0, c.1 s.1, s.1 g.0"
    );
    s.run(0.4);
    let top = 0;
    s.run(0.02, 1 / 28800, () => (top = Math.max(top, Math.abs(s.i("r")))));
    const w = 2 * Math.PI * f;
    near(top, 10 / Math.hypot(R + 1e-3, w * L - 1 / (w * C)), 2e-3);
  });
  test("a diode lets half the wave through, and obeys Shockley's law", () => {
    const s = sheet(
      { s: ["ac", { eps: 5, f: 50, r: 1e-3 }], d: ["diode"], r: ["resistor", { R: 100 }] }, // prettier-ignore
      "s.0 d.0, d.1 r.0, r.1 s.1, s.1 g.0"
    );
    let least = 0;
    let off = 0;
    s.run(0.04, 1 / 2880, () => {
      least = Math.min(least, s.v("r"));
      const i = s.i("d");
      const u = s.v("d") - 0.02 * i;
      off = Math.max(off, Math.abs(1e-12 * (Math.exp(u / 0.025852) - 1) - i));
    });
    expect(least).toBeGreaterThan(-1e-6);
    expect(off).toBeLessThan(1e-6);
  });
  test("transistors: gain, and a MOSFET as a square law", () => {
    const s = sheet(
      {
        s: ["battery", { eps: 10, r: 1e-3 }],
        rb: ["resistor", { R: 930e3 }],
        rc: ["resistor", { R: 1000 }],
        q: ["npn", { beta: 150 }],
        a: ["battery", { eps: 4, r: 1 }],
        rd: ["resistor", { R: 2 }],
        m: ["nmos", { Vt: 2, k: 0.5 }],
      },
      "s.0 rb.0, rb.1 q.0, s.0 rc.0, rc.1 q.1, q.2 g.0, s.1 g.0, a.0 m.0, a.1 g.0, s.0 rd.0, rd.1 m.1, m.2 g.0"
    );
    s.run(0.01);
    const { base, i } = s.at("q");
    near(i / base, 150, 1e-3);
    near(base, (10 - 0.65) / 930e3, 0.02);
    near(s.at("m").i, 0.25 * 2 ** 2, 1e-4);
    near(s.off(), 0, 1e-8);
    // Kirchhoff: nothing is lost where they meet earth
    const back = s.board.into(s.at("s"))[1] + s.board.into(s.at("a"))[1];
    near(back, s.at("q").base + s.at("q").i + s.at("m").i, 1e-6);
  });
  test("a motor runs up to where its friction holds it, and its own flywheel is in the books", () => {
    const [K, R, b] = [0.3, 1, 0.002];
    const s = sheet(
      { s: ["battery", { eps: 6, r: 0.5 }], m: ["motor", { K, R, b, L: 1e-3 }] }, // prettier-ignore
      "s.0 m.0, m.1 s.1, s.1 g.0"
    );
    s.run(1);
    near(s.off(), 0, 1e-5);
    s.run(1);
    near(s.at("m").om, (K * 6) / (K * K + 1.5 * b), 1e-5);
  });
  test("a coil's switch opened sparks, and no energy is lost sight of", () => {
    const s = sheet(
      { s: ["battery", { eps: 10, r: 1 }], k: ["switch", {}, true], l: ["inductor", { L: 1, r: 1 }] }, // prettier-ignore
      "s.0 k.0, k.1 l.0, l.1 s.1, s.1 g.0"
    );
    s.run(4);
    s.board.press("k", false);
    s.run(1 / 720);
    expect(s.at("k").arc).toBe(true);
    expect(s.i("l")).toBeGreaterThan(4);
    let high = 0;
    s.run(1.5, 1 / 2880, () => (high = Math.max(high, Math.abs(s.v("k")))));
    expect(high).toBeLessThan(3500);
    expect(s.at("k").arc).toBe(false);
    near(s.i("l"), 0, 1e-3);
    near(s.off(), 0, 0.02);
  });
  test("a fuse melts at twice its rating, a relay pulls in and lets go", () => {
    const s = sheet(
      {
        s: ["battery", { eps: 10, r: 1e-3 }],
        f: ["fuse", { I: 1 }],
        r: ["resistor", { R: 3 }],
        a: ["battery", { eps: 10, r: 1e-3 }],
        k: ["switch", {}, true],
        y: ["relay"],
        h: ["resistor", { R: 5 }],
      },
      "s.0 f.0, f.1 r.0, r.1 s.1, s.1 g.0, a.0 k.0, k.1 y.0, y.1 a.1, a.1 g.0, a.0 y.2, y.3 h.0, h.1 g.0"
    );
    s.run(1);
    expect(s.at("f").blown).toBe(true);
    expect(s.at("y").closed).toBe(true);
    near(s.v("h"), 10, 1e-2);
    s.board.press("k", false);
    s.run(0.2);
    expect(s.at("y").closed).toBe(false);
    near(s.v("h"), 0, 1e-3);
  });
  test("a lamp at its rated voltage gives its rated power", () => {
    const s = sheet(
      { s: ["battery", { eps: 9, r: 1e-3 }], h: ["lamp", { P: 5, V: 9 }] },
      "s.0 h.0, h.1 s.1"
    );
    s.run(2);
    // cold, it takes ten times the current: that rush is in the books too
    near(s.off(), 0, 1e-6, s.board.given);
    near(s.at("h").glow, 5, 2e-3);
    near(s.at("h").T, 2700, 1e-3);
  });
  test("a part is free to be joined to nothing, and to itself", () => {
    const s = sheet(
      { s: ["battery"], m: ["motor"], r: ["resistor"], j: ["joint"] },
      "s.0 s.1, r.0 j.0"
    );
    s.run(0.1);
    near(s.i("s"), -45, 1e-9);
    expect(s.i("r")).toBe(0);
    expect(s.board.V.every(Number.isFinite)).toBe(true);
  });
});

describe("one step of a straight circuit, worked out once", () => {
  /** runs the steps, and says what each state is then */
  const go = (board: Board, h: number, steps: number) => {
    const { states, next } = circuitStep(board, h)!;
    const held = states.slice(0, next.length);
    let now = held.map((s) => ("now" in s ? s.now : 0));
    for (let k = 0; k < steps; k++) {
      const all = states.map((s, i) => {
        if (i < now.length) return now[i];
        const turn = "f" in s ? 2 * Math.PI * s.f * k * h : 0;
        return s.of === "sin" ? Math.sin(turn) : s.of === "cos" ? Math.cos(turn) : 1; // prettier-ignore
      });
      now = next.map((row) => row.reduce((sum, x, j) => sum + x * all[j], 0));
    }
    return new Map(held.map((s, i) => [`${"id" in s ? s.id : ""}${s.of}`, now[i]])); // prettier-ignore
  };
  test("agrees with the solver, with steps a hundred times as long", () => {
    const s = sheet(
      {
        s: ["ac", { eps: 10, f: 3, r: 0.5 }],
        b: ["battery", { eps: 4 }],
        r: ["resistor", { R: 3 }],
        l: ["inductor", { L: 0.1, r: 0.2 }],
        c: ["capacitor", { C: 0.01, v0: 2 }],
        m: ["motor", { K: 0.2, mf: 0.1, rf: 0.05 }],
      },
      "s.0 r.0, r.1 l.0, l.1 c.0, c.1 s.1, s.1 g.0, b.0 m.0, m.1 c.0, b.1 g.0"
    );
    const seen = go(s.board, 0.02, 25);
    s.run(0.5, 1 / 28800);
    near(seen.get("cvolts")!, s.v("c"), 1e-4, 5);
    near(seen.get("lamps")!, s.i("l"), 1e-4, 1);
    near(seen.get("mspeed")!, s.at("m").om, 1e-4, 10);
  });
  test("stays right where the circuit is a million times quicker than the step", () => {
    const s = sheet(
      {
        s: ["battery", { eps: 6, r: 1e-3 }],
        c: ["capacitor", { C: 1e-6 }],
        l: ["inductor", { L: 1, r: 1 }],
        d: ["capacitor", { C: 1e-6 }],
      },
      "s.0 c.0, c.1 s.1, s.1 g.0, s.0 l.0, l.1 g.0, d.0 c.0, d.1 c.1"
    );
    const seen = go(s.board, 0.01, 100);
    near(seen.get("cvolts")!, 6, 1e-2);
    near(seen.get("lamps")!, 6 * (1 - Math.exp(-1.001)), 1e-3);
  });
});
