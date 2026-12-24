// Bars, beams, soft blocks, water, gas and wind on the sheet, each against a formula on paper.
// The parts are put on an empty sheet and run by the page's own code.
//   node docs/mockups/mechanics-builder/check-fluids.cjs http://localhost:8766/
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/";
let ok = 0,
  bad = 0;
const is = (name, seen, answer, within, size = Math.abs(answer) || 1) => {
  const off = Math.abs(seen - answer) / size,
    right = off <= within;
  if (right) ok++;
  else bad++;
  console.log(
    right ? "ok " : "BAD",
    `${name}: ${+(+seen).toPrecision(7)}, answer ${+(+answer).toPrecision(7)}, off ${off.toExponential(1)}`
  );
};
/** what the page needs to build a frame by name and let it come to rest */
const tools = () => {
  playing = false;
  window.area = (d) => Math.PI * (d / 2000) ** 2;
  window.second = (d) => (Math.PI * (d / 2000) ** 4) / 4;
  window.build = (joints, sticks) => {
    emptyPlane();
    env.air = env.wind = 0;
    const at = {};
    for (const [k, x, y, p = {}] of joints) at[k] = addComp("joint", x, y, p);
    for (const [t, a, b, p = {}] of sticks)
      at[a + b] = addComp(t, 0, 0, p, { a: at[a].id, b: at[b].id });
    rewire();
    return at;
  };
  window.rest = () => {
    for (const B of Frames.net.bodies) {
      B.settle({ g });
      for (const s of B.sticks) s.L1 = undefined;
      B.v.fill(0);
      for (let i = 0; i < 4; i++) B.step(1 / 480, { g, floors: [] });
      B.calm = 0;
    }
    Frames.step(1 / 480);
  };
  window.held = (c) => {
    const o = Frames.net.at.get(c.id);
    return o.body.support(o.i, g);
  };
};
async function structures(p) {
  const s = await p.evaluate(() => {
    const out = {},
      clamp = { hold: "pin", stiff: true };
    {
      const L = 2,
        d = 30,
        F = 0.5 * g,
        w = 7850 * area(d) * g,
        at = build(
          [
            ["a", 0, 0, clamp],
            ["b", L, 0, { m: 0.5 }],
          ],
          [["beam", "a", "b", { d, safe: true }]]
        );
      rest();
      const M = F * L + (w * L * L) / 2;
      out.sag = [
        -Frames.now(at.b)[1],
        (F * L ** 3) / 3 / (2e11 * second(d)) +
          (w * L ** 4) / 8 / (2e11 * second(d)),
      ];
      out.clamp = [held(at.a)[1], F + w * L];
      out.turn = [held(at.a)[2], M];
      out.load = [at.ab.S.load, (M * d) / 2000 / second(d) / 4e8];
      out.ways = Frames.bodyOf(at.a).freedom();
    }
    {
      // concrete: what counts is the face that is pulled, though the column is pushed as a whole
      const d = 60,
        k = { d, mat: "concrete", safe: true },
        at = build(
          [
            ["a", 0, 0, clamp],
            ["b", 0, 1, { stiff: true }],
            ["c", 0.3, 1, { m: 40 }],
          ],
          [
            ["link", "a", "b", k],
            ["link", "b", "c", k],
          ]
        );
      rest();
      const m = 2400 * area(d) * g,
        M = 40 * g * 0.3 + (m * 0.3 * 0.3) / 2,
        N = 40 * g + m * 1.3;
      out.face = [
        at.ab.S.load,
        ((M * d) / 2000 / second(d) - N / area(d)) / 3e6,
      ];
    }
    {
      const at = build(
          [
            ["a", 0, 0, clamp],
            ["b", 0, 2, { stiff: true }],
            ["c", 2, 2, { stiff: true }],
            ["d", 2, 0, clamp],
          ],
          [
            ["link", "a", "b"],
            ["link", "b", "c"],
            ["link", "c", "d"],
          ]
        ),
        f = Frames.bodyOf(at.a).freedom();
      out.portal = [f.ways, f.spare];
    }
    {
      const at = build(
          [
            ["a", -1, 0, { hold: "pin" }],
            ["b", 1, 0, { hold: "slide", ang: 0 }],
            ["c", 0, 1, { m: 1000 }],
          ],
          [
            ["link", "a", "c", { d: 40 }],
            ["link", "b", "c", { d: 40 }],
            ["link", "a", "b", { d: 40 }],
          ]
        ),
        bar = 7850 * area(40) * g;
      rest();
      const N = (c) => Frames.net.of.get(c.id)[0][1].N;
      // half of every bar's weight stands at each of its ends
      out.push = [-N(at.ac), (1000 * g + bar * Math.SQRT2) / Math.SQRT2];
      out.pull = [N(at.ab), (1000 * g + bar * Math.SQRT2) / 2];
      out.rail = [held(at.b)[1], (1000 * g + bar * (2 + 2 * Math.SQRT2)) / 2];
    }
    {
      // a level bar let go about one end: its pivot carries mg/4 at first, 5mg/2 at the bottom
      const at = build(
          [
            ["a", 0, 0, { hold: "pin" }],
            ["b", 1, 0],
          ],
          [["link", "a", "b", { d: 20 }]]
        ),
        B = Frames.bodyOf(at.a),
        k = 2 * Frames.net.at.get(at.b.id).i,
        mg = 7850 * area(20) * g;
      B.step(1e-4, { g });
      out.go = [held(at.a)[1] / mg, 0.25];
      for (let i = 0; i < 20000 && B.x1[k] > 0; i++) B.step(1 / 5000, { g });
      out.low = [held(at.a)[1] / mg, 2.5];
    }
    const soft = (o) => {
      emptyPlane();
      env.air = env.wind = 0;
      const c = addComp("jelly", 0, 0, o);
      rewire();
      return [c, Frames.bodyOf(c)];
    };
    {
      const [, B] = soft({ w: 3, h: 0.3, E: 1000, nu: 0 }),
        real = (x) => Math.sqrt(x) / 2 / Math.PI,
        few = B.lowest(5).list.map((x) => x.w2),
        all = B.tones().slice(0, few.length);
      out.free = [
        real(few.find((x) => x > 1)),
        ((4.73004 ** 2 / 2 / Math.PI) * Math.sqrt((1e3 * 0.3 ** 2) / 12)) / 9,
      ];
      out.same = Math.max(
        ...few.map((x, i) => (x > 1 ? Math.abs(x / all[i] - 1) : 0))
      );
    }
    {
      const [, B] = soft({ w: 0.25, h: 1, E: 1000, nu: 0, held: true });
      const ok = B.settle({ g }),
        y = Math.min(...B.x1.filter((_, i) => i % 2));
      out.hang = [ok ? -0.5 - y : NaN, (1000 * g) / 2e6];
    }
    return out;
  });
  is("a clamped steel beam: its end sags, m", ...s.sag, 0.01);
  is("  its clamp carries, N", ...s.clamp, 1e-6);
  is("  and holds it against turning with, N·m", ...s.turn, 1e-3);
  is("  the share of its strength that takes: Mr/I", ...s.load, 1e-3);
  is("  ways it can move", s.ways.ways, 0, 0);
  is("  and conditions too many", s.ways.spare, 0, 0);
  is("a concrete post under a side load: its pulled face", ...s.face, 0.02);
  is("a portal clamped at both feet: ways", s.portal[0], 0, 0);
  is("  and conditions too many", s.portal[1], 3, 0);
  is("a triangle of bars: the slanted ones are pushed, N", ...s.push, 1e-4);
  is("  the level one is pulled, N", ...s.pull, 1e-4);
  is("  and the rail carries, N", ...s.rail, 1e-4);
  is("a level bar let go: its pivot carries, of its weight", ...s.go, 1e-3);
  is("  and at the bottom", ...s.low, 1e-3);
  is("a soft bar that floats rings at, Hz", ...s.free, 0.05);
  is("  its few lowest tones are those of all", s.same, 0, 1e-6);
  is("a soft bar hung by its top grows by, m", ...s.hang, 0.01);
}
async function water(p) {
  const s = await p.evaluate(() => {
    const out = {},
      R = Hydro.RHO,
      lay = (list, wires) => {
        emptyPlane();
        ckt.drops.length = 0;
        const at = drawing(list, wires);
        rewire();
        return at;
      },
      run = (T, h = 0.004) => {
        for (let t = 0; t < T - 1e-9; t += h) Hydro.step(h);
      },
      /** all the water there is: in tanks, tubes and lifts, and on its way out */
      all = () => {
        let m = ckt.drops.reduce((a, d) => a + d.kg, 0);
        for (const c of ckt.comps) {
          const S = c.S?.w;
          if (!S) continue;
          if (c.type === "wtank") m += Hydro.tankOf(c).S.V * R;
          if (c.type === "standpipe")
            m += (S.h ?? 0) * Hydro.round(c.props.D) * R;
          if (c.type === "jack") m += (S.x ?? 0) * Hydro.round(c.props.D) * R;
          if (c.type === "nozzle") m += S.kg ?? 0;
        }
        return m;
      };
    {
      // a nozzle as wide as the hose: half of ½ρv² to get in, 0.04 in the nozzle, all of it going out
      const at = lay(
        [
          ["t", "wtank", 0, 10, { w: 4, h: 4, full: 50, deep: 50, D: 20 }],
          ["n", "nozzle", 6, 0, { D: 20 }],
        ],
        [["t.1", "n"]]
      );
      run(0.1);
      out.jet = [
        at.n.S.w.Q / Hydro.round(20),
        Math.sqrt((2 * g * (Hydro.tankOf(at.t).top - at.n.y)) / 1.54),
      ];
    }
    {
      const at = lay(
        [
          ["t", "wtank", 0, 10, { w: 4, h: 4, full: 50, deep: 0.05, D: 80 }],
          ["n", "nozzle", 6, 0, { D: 60 }],
        ],
        [["t.1", "n"]]
      );
      Hydro.tankOf(at.t);
      const m = all();
      run(3);
      out.dry = [all(), m];
      out.left = Hydro.tankOf(at.t).S.V * R;
    }
    {
      const at = lay(
        [
          ["m", "main", 0, 0, { p: 500, D: 100 }],
          ["a", "jack", 6, 3, { D: 50, M: 1, c: 1, stroke: 0.2 }],
        ],
        [["m", "a"]]
      );
      let V = 0;
      for (let i = 0; i < 500; i++) {
        Hydro.step(0.004);
        V += at.a.S.w.Q * 0.004;
      }
      out.lift = [V * 1e6, 0.2 * Hydro.round(50) * 1e6];
    }
    {
      // two open tubes joined below: ω² = 2g over the length of all the water that moves
      const at = lay(
        [
          ["a", "standpipe", -4, 0, { D: 20, tall: 3 }],
          ["p", "pipe", 0, -2, { L: 4, D: 20 }],
          ["b", "standpipe", 4, 0, { D: 20, tall: 3 }],
        ],
        [
          ["a", "p.0"],
          ["p.1", "b"],
        ]
      );
      at.a.S.w.h = 1.2;
      at.b.S.w.h = 0.8;
      const up = [];
      let was = 1;
      for (let t = 0; t < 8; t += 0.001) {
        Hydro.step(0.001);
        const y = at.a.S.w.h - at.b.S.w.h;
        if (was < 0 && y >= 0) up.push(t);
        was = y;
      }
      out.swing = [up[1] - up[0], 2 * Math.PI * Math.sqrt(6 / 2 / g)];
    }
    {
      // a hose from an intake that hangs above the water: nothing comes
      const at = lay(
        [
          ["u", "tub", 0, -9, { w: 6, h: 4, full: 20, deep: 10 }],
          ["i", "intake", 0, -9.8, { D: 20 }],
          ["n", "nozzle", 8, -14, { D: 15 }],
        ],
        [["i", "n"]]
      );
      run(2);
      out.air = all();
    }
    {
      const spout = (h) => {
        const at = lay([["t", "wtank", 0, 0, { w: 3, h }]], []);
        return (Hydro.tankOf(at.t).y0 - pinAt(at.t, 0)[1]) / ckt.u;
      };
      out.spout = [1, 3, 5, 9].every((h) => spout(h) > 0 && spout(h) <= 1);
    }
    {
      // nets joined at random: every joint must balance, and no water come or go
      let seed = 11;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
        one = (l) => l[Math.floor(rnd() * l.length)];
      out.off = out.lost = 0;
      for (let k = 0; k < 60; k++) {
        emptyPlane();
        ckt.drops.length = 0;
        const pins = [];
        for (let i = 0, n = 3 + Math.floor(rnd() * 8); i < n; i++) {
          const t = one(
              "wtank pipe valve checkv venturi standpipe nozzle jack flowm pgauge pipe wtank".split(
                " "
              )
            ),
            o = {
              D: one([2, 15, 25, 60, 200]),
              open: one([0, 5, 50, 100]),
              full: rnd() * 100,
              deep: one([0.01, 0.3, 3]),
              stroke: 0.4,
              M: rnd() * 50,
              tall: 1 + rnd() * 2,
              L: one([0.1, 3, 50]),
              D1: 50,
              D2: 5 + rnd() * 40,
            },
            c = addComp(
              t,
              (i % 4) * 10 * ckt.u,
              (Math.floor(rnd() * 16) - 8) * ckt.u,
              Object.fromEntries(
                Object.entries(o).filter(([q]) => Circuit.PARTS[t].props[q])
              )
            );
          Circuit.pinsOf(c).forEach((_, q) => pins.push([c, q]));
        }
        for (let i = 0; i < pins.length * 0.9; i++) {
          const a = one(pins),
            b = one(pins);
          if (a[0] !== b[0]) addWire(a, b);
        }
        rewire();
        const m = all();
        for (let i = 0; i < 300; i++) {
          Hydro.step(0.004);
          out.off = Math.max(out.off, Hydro.net.err);
        }
        out.lost = Math.max(out.lost, Math.abs(all() - m));
      }
    }
    return out;
  });
  is("a jet as wide as its hose leaves at, m/s", ...s.jet, 1e-3);
  is("a tank that runs dry: all its water is somewhere, kg", ...s.dry, 1e-5);
  is("  and none is left in it", s.left, 0, 0.01);
  is("a lift rises to its stop: water taken, cm³", ...s.lift, 1e-3);
  is("two open tubes joined below swing in, s", ...s.swing, 5e-3);
  is("an intake above the water gives, kg", s.air, 0, 1e-3);
  is("a tank's spouts are under its floor", s.spout ? 1 : 0, 1, 0);
  is("60 nets joined at random: a joint is off by, m³/s", s.off, 0, 1e-5);
  is("  water that came or went, kg", s.lost, 0, 2e-3);
}
const PARTS = [structures, water];
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    defaultViewport: { width: 1280, height: 800 },
  });
  for (const f of PARTS)
    try {
      const p = await b.newPage();
      p.on("pageerror", (e) => is(e.message, 1, 0, 0));
      await p.goto(`${base}mechanics-builder/`);
      await p.waitForFunction(
        () => typeof Optics !== "undefined" && typeof Scope !== "undefined"
      );
      await p.evaluate(tools);
      await f(p);
      await p.close();
    } catch (e) {
      is(e.message.slice(0, 200), 1, 0, 0);
    }
  await b.close();
  console.log(`${ok} right, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
