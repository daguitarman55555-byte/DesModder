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
async function gas(p) {
  const s = await p.evaluate(() => {
    const out = {},
      G = GasCylinder,
      o = { n: 10, load: 1, rad: 3, leak: 0, c: 6 },
      Ar = [["Ar", 1]],
      run = (k, S, T, h = 5e-4, mix = Ar) => {
        for (let i = 0; i < Math.round(T / h); i++) G.step(S, k, mix, 0, g, h);
        return S;
      };
    {
      // helium squeezed to half by hand: T V^(2/3) stays, but for the little its molecules' room does
      const S = run(o, { x: 0.08, v: 0, T: 293.15, hand: 0.04 }, 2, 5e-4, [
        ["He", 1],
      ]);
      out.squeeze = [S.T, 293.15 * (0.08 / S.x) ** (2 / 3)];
    }
    {
      // Rüchardt's experiment: the piston bobs on the gas, ω² = γPA/(Mx)
      const k = { ...o, c: 0, load: 5 },
        x = G.rest(k, Ar, 293.15, g),
        S = { x: x * 1.002, v: 0, T: 293.15 },
        up = [];
      let was = 1;
      for (let i = 0; i < 30000; i++) {
        G.step(S, k, Ar, 0, g, 1e-5);
        if (was < 0 && S.v >= 0) up.push(i * 1e-5);
        was = S.v;
      }
      const P = G.P0 + (5 * g) / G.area(k);
      out.bob = [
        up[1] - up[0],
        2 * Math.PI * Math.sqrt((5 * x) / ((5 / 3) * P * G.area(k))),
      ];
    }
    {
      // a light piston in thick oil: far quicker than the step
      const k = { ...o, c: 100, load: 0.01 },
        S = run(k, { x: 0.1, v: 0, T: 293.15 }, 3),
        // the gas is squeezed with no heat, P V^(5/3), until the push is even; the oil keeps its own
        P = G.P0 + (0.01 * g) / G.area(k),
        x = 0.1 * ((0.01 * G.R * 293.15) / (0.1 * G.area(k)) / P) ** 0.6;
      out.stiff = [S.x, x];
    }
    {
      // far too little gas: the piston lies on its lower stop, and that warms nothing
      const k = { ...o, n: 0.1 },
        S = { x: 0.0021, v: 0, T: 293.15 };
      run(k, S, 0.1);
      const T = S.T;
      run(k, S, 2);
      out.stop = [S.T, T];
      out.once = [T, 293.15 * (0.0021 / 0.002) ** (2 / 3)];
    }
    return out;
  });
  is("helium squeezed to half: T, K", ...s.squeeze, 1e-3);
  is("a piston bobs on argon in, s", ...s.bob, 1e-3);
  is("a light piston in thick oil comes to rest at, m", ...s.stiff, 2e-3);
  is("a piston that lies on its stop: the gas after 2 s, K", ...s.stop, 1e-9);
  is("  and the squeeze that got it there gave, K", ...s.once, 1e-3);
}
/** things that meet, and things that are turned */
async function together(p) {
  const s = await p.evaluate(() => {
    const out = {},
      run = (T) => {
        for (let i = 0; i < T * 60; i++) Frames.step(1 / 60);
      },
      all = () =>
        Frames.net.bodies
          .filter((B) => B.n)
          .reduce((s, B) => s + B.energy(g).reduce((a, b) => a + b), 0);
    for (const m of [3, 30]) {
      // a bar with a weight at each end is let go above a soft block
      const at = build(
        [
          ["a", -0.5, 1.2, { m }],
          ["b", 0.5, 1.2, { m }],
        ],
        [["link", "a", "b"]]
      );
      addComp("slope", 0, 0, { w: 5 });
      const block = addComp("jelly", 0, 0.4, { w: 1.6, h: 0.75, E: 80 });
      rewire();
      const E = all();
      let most = -1e9;
      for (let i = 0; i < 60; i++) {
        run(0.05);
        most = Math.max(most, all() - E);
      }
      const o = block.S.keys.map((k) => Frames.net.at.get(k)),
        top = Math.max(...o.map((q) => q.body.x1[2 * q.i + 1])),
        a = Frames.net.bodies.find((B) => B.n && !B.tris.length);
      out[m] = [Frames.now(at.a)[1] - a.nodes[0].R - top, a.nodes[0].R, most];
    }
    const on = (r) => {
      // one jack, four ways round, on the same main, after a second
      emptyPlane();
      const at = drawing(
        [
          ["m", "main", 0, 0, { p: 100, D: 50 }],
          ["v", "pipe", 6, 0, { L: 1, D: 20 }],
          ["j", "jack", 12, 4, { D: 100, M: 20, c: 500, stroke: 3 }, { r }],
        ],
        [
          ["m", "v.0"],
          ["v.1", "j"],
        ]
      );
      rewire();
      for (let i = 0; i < 250; i++) Hydro.step(0.004);
      const S = at.j.S.w,
        w = S.v,
        // the push its pressure gives, less the friction and what the load gains
        P = Hydro.pressure(at.j, 0) * Math.PI * 0.05 ** 2;
      Hydro.step(0.004);
      const load = 20 + Math.PI * 0.05 ** 2 * 1000 * S.x;
      return (P - 500 * S.v - (load * (S.v - w)) / 0.004) / (load * g);
    };
    out.jack = [0, 1, 2, 3].map(on);
    emptyPlane();
    const at = drawing(
      [
        ["t", "wtank", 0, 0, {}],
        ["r", "pipe", 8, 0, {}],
      ],
      []
    );
    ckt.sel = new Set([at.t.id, at.r.id]);
    turnChosen();
    out.turn = [at.t.r ?? 0, at.r.r ?? 0];
    return out;
  });
  for (const m of [3, 30]) {
    const [gap, R, most] = s[m];
    is(`${m} kg joints lie on a soft block, sunk by, m`, -gap, 0, 0.25 * R, 1);
    is("  and no energy came from the touch, J", Math.max(0, most), 0, 1e-6);
  }
  // upright it lifts the load and the water under it, on its side nothing, upside down they hang
  [1, 0, -1, 0].forEach((w, r) =>
    is(
      `a jack turned ${90 * r}° lifts, of the weight on it`,
      s.jack[r],
      w,
      0.02
    )
  );
  is("turning a tank and a pipe: the tank stays up", s.turn[0], 0, 0);
  is("  the pipe turns", s.turn[1], 3, 0);
}
/** the wind tunnel's own reckoning, without the page: a cylinder in a small tunnel */
async function tunnel() {
  const { Flow } = require("./tunnel-worker.js"),
    D = 10,
    ny = 70,
    wake = (Re) => {
      const F = new Flow({
        nx: 130,
        ny,
        D,
        Re,
        shape: "circle",
        deg: 0,
        at: [31, 35.5],
        U: 0.08,
      });
      while ((F.t * F.U) / F.D < 60) {
        F.step();
        if ((F.t * F.U) / F.D < 12) F.meter();
      }
      return [F.strouhal(), F.mean()[0]];
    },
    [St, cd] = wake(100),
    // the walls make the air go faster past the body, by at most the gap that is left
    fast = 1 / (1 - D / ny),
    mid = (a, b) => [(a + b) / 2, (b - a) / (a + b)];
  // in open air St = 0.165 and C_d = 1.33 (Williamson; Park, Kwon and Choi)
  is("a cylinder at Re 100: Strouhal number", St, ...mid(0.165, 0.165 * fast));
  is("  and drag", cd, ...mid(1.33, 1.33 * fast * fast));
  is("at Re 30 its wake does not beat", wake(30)[0], 0, 0);
}
/** loads from light to very heavy on a soft block: carried, with every joule accounted for */
async function loads(p) {
  const s = await p.evaluate(() => {
    const E = (B) => B.energy(g).reduce((a, b) => a + b),
      /** how far a joint's rim is from the block: less than nothing if it is in it */
      gap = (c, block) => {
        const P = block.S.keys.map((k) => {
            const o = Frames.net.at.get(k);
            return [o.body.x1[2 * o.i], o.body.x1[2 * o.i + 1]];
          }),
          [x, y] = Frames.now(c);
        let d = 1e9,
          inside = false;
        P.forEach(([ax, ay], k) => {
          const [bx, by] = P[(k + 1) % P.length],
            dx = bx - ax,
            dy = by - ay;
          if (ay > y !== by > y && x < ax + ((y - ay) / dy) * dx)
            inside = !inside;
          const w = Math.max(
            0,
            Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
          );
          d = Math.min(d, Math.hypot(ax + w * dx - x, ay + w * dy - y));
        });
        return (inside ? -d : d) - Frames.net.at.get(c.id).body.nodes[0].R;
      },
      /** joints a and b on a bar, over (or in) a block on the ground, for so long */
      trial = (a, b, T, frame, tau) => {
        const at = build([a, b], [["link", "a", "b"]]);
        addComp("slope", 0, 0, { w: 5 });
        // The loss is chosen so that the load comes to rest within the check: a heavier one bobs
        // more slowly, and needs a longer delay for the same damping
        const block = addComp("jelly", 0, 0.4, {
          w: 1.6,
          h: 0.75,
          E: 80,
          tau,
        });
        rewire();
        const all = Frames.net.bodies.filter((B) => B.n || B.tris.length),
          bar = Frames.net.bodies.find((B) => !B.tris.length),
          soft = Frames.net.bodies.find((B) => B.tris.length),
          sum = () => all.reduce((s, B) => s + E(B), 0),
          first = sum(),
          E0 = E(bar),
          o = { most: 0, in: 0, low: 1e9, high: -1e9 };
        for (let i = 0; i < T / frame; i++) {
          Frames.step(frame);
          o.most = Math.max(o.most, sum() - first);
          o.in = Math.max(o.in, -gap(at.a, block), -gap(at.b, block));
          if (i * frame > T - 1) {
            const y = Frames.now(at.a)[1];
            o.low = Math.min(o.low, y);
            o.high = Math.max(o.high, y);
          }
        }
        o.book = E(bar) - E0 - bar.Win + bar.Wloss;
        o.took = -(bar.Win + soft.Win);
        o.purse = bar.purse?.get(soft) ?? 0;
        o.top = soft.x1.reduce((m, y, i) => (i & 1 ? Math.max(m, y) : m), -1e9);
        return o;
      },
      over = (m, T, frame, tau) =>
        trial(["a", -0.5, 1.03, { m }], ["b", 0.5, 1.03, { m }], T, frame, tau);
    return {
      m100: over(100, 5, 1 / 60, 40),
      m1000: over(1000, 8, 1 / 240, 200),
      // a held bar drawn right through the middle of a block
      drawn: trial(
        ["a", -1.4, 0.4, { on: "fixed" }],
        ["b", 1.4, 0.4, { on: "fixed" }],
        1.5,
        1 / 60,
        4
      ),
    };
  });
  for (const [m, o] of [
    [100, s.m100],
    [1000, s.m1000],
  ]) {
    is(
      `two joints of ${m} kg on a block: deepest in it, m`,
      Math.max(0, o.in),
      0,
      0.03
    );
    is("  in the last second they moved, m", o.high - o.low, 0, 0.01);
    is("  they lie well off the ground, m", Math.min(o.low, 0.4), 0.4, 1e-9);
    is("  energy above the start, J", o.most, 0, 1e-6);
    is("  the bar's books are off by, J", o.book, 0, 1e-6);
    is(
      "  what one lost the other got, but for the rubbing, J",
      o.took,
      o.purse,
      1e-6,
      1
    );
  }
  is(
    "a bar drawn in a block: energy above the start, J",
    s.drawn.most,
    0,
    1e-6
  );
  is(
    "  the block is not thrown: its top, m",
    Math.min(s.drawn.top, 0.8),
    s.drawn.top,
    0
  );
}
/** what is put into a tub, a tank or a tunnel, or under a jet, is part of the same world */
async function meets(p) {
  const s = await p.evaluate(() => {
    const out = {},
      clean = () => {
        emptyPlane();
        env.air = env.wind = 0;
        Room.reset();
        t = 0;
      },
      ball = (mat, x, y, R, vx = 0) => {
        const b = addPart("ball", { mat, props: { R, m: 1 } });
        weigh(b);
        state[b.id + ":x"] = { q: x, w: vx };
        state[b.id + ":y"] = { q: y, w: 0 };
        return b;
      },
      run = (T) => {
        for (let i = 0; i < Math.round(T * 60); i++) {
          Meet.look();
          for (let k = 0; k < 48; k++) {
            if (ckt.board) stepCircuit(1 / 2880);
            if (!N.n) continue;
            Meet.step(1 / 2880);
            const r = P.rk4(q, w, 1 / 2880);
            Win += r[0];
            Wloss += r[1];
          }
          t += 1 / 60;
          Meet.frame(1 / 60);
          stepTaps(1 / 60);
          Room.step(1 / 60);
        }
      },
      books = () => N.E(q, w, w, N.p) - E0 - Win + Wloss;
    {
      clean();
      const c = addComp("wtank", 0, 0, { w: 8, h: 8 }),
        b = ball("pine", 0, 0.3, 0.1);
      rebuild();
      const top = Hydro.tankOf(c).top;
      run(60);
      const T = Hydro.tankOf(c),
        V = (4 / 3) * Math.PI * 0.001,
        under = Meet.sunk(0.1, T.top - posOf(b.id)[1] + 0.1);
      out.floats = [under / V, STUFF.pine.rho / Hydro.RHO];
      out.rises = [T.top - top, (V * STUFF.pine.rho) / Hydro.RHO / T.area];
      out.books = books();
    }
    {
      clean();
      addComp("wtank", 0, 0, { w: 8, h: 80, deep: 5 });
      const b = ball("glass", 0, 8, 0.02);
      rebuild();
      run(2.5);
      const V = b.props.m / STUFF.glass.rho,
        A = Math.PI * 0.02 ** 2;
      out.sinks = [
        -w[1],
        Math.sqrt(((b.props.m - Hydro.RHO * V) * g) / (0.5 * 998.2 * 0.47 * A)),
      ];
      run(16);
      out.floor = [posOf(b.id)[1], -10 + 0.02];
    }
    {
      // a jet from the left: what the drops lose, the ball has
      clean();
      const b = ball("pine", 0, 0, 0.1),
        g0 = g;
      rebuild();
      g = 0;
      ckt.drops = Array.from({ length: 50 }, (_, i) => ({
        x: -0.3 - 0.03 * i,
        y: 0.05 * Math.sin(i),
        vx: 6,
        vy: 0,
        kg: 0.01,
        of: "tap",
        age: 0,
      }));
      for (let i = 0; i < 30; i++) {
        Meet.look();
        Meet.frame(1 / 60);
        for (const d of ckt.drops) {
          d.x += d.vx / 60;
          d.y += d.vy / 60;
        }
        q[0] += w[0] / 60;
        q[1] += w[1] / 60;
      }
      const sum = (k) => ckt.drops.reduce((s, d) => s + d.kg * d[k], 0);
      out.jet = [b.props.m * w[0] + sum("vx"), 50 * 0.01 * 6];
      out.up = b.props.m * w[1] + sum("vy");
      out.moved = w[0] > 0.1;
      g = g0;
    }
    {
      clean();
      addComp("tub", 0, 0, { deep: 50 });
      const at = [
        ["joint", -0.4, 1],
        ["joint", 0.4, 1.1],
        ["joint", -0.9, 1],
        ["joint", -1.1, 1.1],
      ].map((a) => addComp(...a));
      const tie = (a, b, p) => addComp("link", 0, 0, p, { a: a.id, b: b.id });
      tie(at[0], at[1], { mat: "pine", d: 60 });
      tie(at[2], at[3], { mat: "steel" });
      rewire();
      run(8);
      out.bars = at.map((a) => Frames.now(a)[1]);
    }
    {
      clean();
      const c = addComp("tub", 0, 0, { full: 30 });
      addComp("tap", 0, 2, { flow: 5 });
      rewire();
      const B = tubOf(c);
      B.S.T = 350;
      const kg = B.kg;
      run(5);
      const C = tubOf(c);
      out.mixed = [C.S.T, (kg * 350 + (C.kg - kg) * 293.15) / C.kg];
    }
    {
      clean();
      const c = addComp("tub", 0, 0, { full: 100, w: 16, h: 20 }),
        y = addComp("gascyl", 0, 0);
      rewire();
      tubOf(c).S.T = 353;
      run(20);
      out.bath = [y.S.T, c.S.T];
    }
    {
      clean();
      env.air = 1.2;
      addComp("tunnel", 0, 0, { U: 8 });
      const m = addComp("windmill", 4.5, 0, { Rt: 0.6 }),
        b = ball("foam", 4, 1.2, 0.1);
      rebuild();
      rewire();
      run(4);
      out.blown = [m.S.om, posOf(b.id)[0]];
    }
    {
      // one lies on the floor of a tub, one floats: the arrows shown have to hold them up
      clean();
      addComp("tub", 0, 0, { deep: 100 });
      const b = ball("glass", -0.8, -0.6, 0.1),
        c = ball("pine", 0.8, 0.2, 0.1);
      rebuild();
      run(20);
      const f = (b) => Meet.pushes(b.id).map((f) => f[2][1]),
        V = b.props.m / STUFF.glass.rho;
      out.arrows = [f(b), [Hydro.RHO * V * g, (b.props.m - Hydro.RHO * V) * g]];
      out.held = [f(c)[0], c.props.m * g];
      // under the pointer lie the ball and the tub: the ball is meant
      out.meant = meantOf([ckt.comps[0], { type: "gauge" }]).type;
    }
    {
      // a crate and a ball afloat push away their own weight of water; a plank lies down in it
      clean();
      const k = addComp("tub", 0, -1, { w: 16, h: 8, full: 60, deep: 50 }),
        kg = () => Robots.bodies().reduce((s, b) => s + b.m, 0);
      Robots.put("crate", { x: -1, y: 0.6 });
      Robots.put("rball", { x: 1, y: 0.6 });
      rewire();
      run(20);
      out.afloat = [k.S.under * STUFF.tap.rho, kg()];
      clean();
      addComp("tub", 0, -1, { w: 16, h: 8, full: 60, deep: 50 });
      Robots.put("crate", { x: 0, y: 0.6 });
      const c = ckt.comps.at(-1);
      Object.assign(c.props, { w: 0.8, h: 0.1, mat: "pine" });
      c.r = 1;
      rewire();
      run(20);
      out.plank = Math.abs(Math.sin(Robots.bodies()[0].a));
      clean();
      Robots.put("rball", { x: 0, y: 0 });
      rewire();
      env.air = 1.2;
      env.wind = 12;
      run(60);
      const b = Robots.bodies()[0];
      out.fall = [
        [b.vx, 12],
        [
          -b.vy,
          Math.sqrt(
            ((b.m - (4 / 3) * Math.PI * b.reach ** 3 * 1.2) * g) /
              (0.5 * 1.2 * 0.47 * Math.PI * b.reach ** 2)
          ),
        ],
      ];
    }
    {
      // two bars at the same distance on both sides of a blast
      clean();
      const bar = (x) => {
        const [a, b] = [-0.25, 0.25].map((y) => addComp("joint", x, y, {}));
        addComp("link", 0, 0, { mat: "oak", safe: true }, { a: a.id, b: b.id });
        return a;
      };
      const l = bar(-1.2),
        k = bar(1.2),
        h = ball("H2", 0, 0, 0.5);
      h.blend = "O2";
      h.burns = "detonation";
      rebuild();
      rewire();
      Meet.look();
      Blasts.light(h);
      for (let i = 0; i < 400; i++) {
        Blasts.step(1 / 2400, 1 / 60);
        Frames.step(1 / 2400);
      }
      const B = Frames.net.bodies;
      out.burst = [l, k].map((c) => Frames.now(c)[0]);
      out.burstBooks = B.map(
        (b) =>
          b.energy(g).reduce((x, y) => x + y) - (b.E0 ?? 0) - b.Win + b.Wloss
      );
    }
    emptyPlane();
    return out;
  });
  is("a pine ball floats with this share of it under", ...s.floats, 0.02);
  is("  and the water stands higher by, m", ...s.rises, 0.02);
  is("  energy in the books is off by, J", s.books, 0, 1e-9);
  // its weight acts between two looks at the water, so its speed goes up and down by g/480
  is("a glass ball sinks at, m/s", ...s.sinks, 0.02);
  is("  and the floor of the tank holds it, m", ...s.floor, 1e-3);
  is("a jet and the ball it hits keep their momentum", ...s.jet, 1e-9);
  is("  across it too", s.up, 0, 1e-9);
  is("  and the ball moves", +s.moved, 1, 0);
  is("a wooden bar floats in a tub", +(s.bars[0] > 0 && s.bars[1] > 0), 1, 0);
  is("  a steel one lies on its floor, m", s.bars[2], -0.75, 1e-2);
  is("cold water from a tap cools a hot tub, K", ...s.mixed, 3e-4);
  is(
    "gas in a cylinder is as warm as the tub it stands in, K",
    ...s.bath,
    1e-3
  );
  is("a tunnel's wind turns a windmill behind it", +(s.blown[0] > 1), 1, 0);
  is("  and blows a light ball along", +(s.blown[1] > 4.1), 1, 0);
  is(
    "water is shown to lift a sunk ball with, N",
    s.arrows[0][0],
    s.arrows[1][0],
    0.01
  );
  is("  and the floor with the rest, N", s.arrows[0][1], s.arrows[1][1], 0.01);
  is("  and a floating one with its weight, N", ...s.held, 0.01);
  is(
    "what lies in a tub is taken before the tub",
    +(s.meant === "gauge"),
    1,
    0
  );
  is("a crate and a ball afloat push away their weight, kg", ...s.afloat, 0.01);
  is("  a plank put in upright lies down", s.plank, 0, 0.01);
  is("a loose ball goes with the wind at last, m/s", ...s.fall[0], 0.01);
  is("  and falls through air no faster than, m/s", ...s.fall[1], 0.01);
  is("a blast throws a bar beside it away, m", +(s.burst[1] > 1.21), 1, 0);
  is(
    "  and one on the other side as far",
    2.4 + s.burst[0],
    2.4 - s.burst[1],
    1e-6
  );
  is(
    "  energy in the books is off by, J",
    Math.max(...s.burstBooks.map(Math.abs)),
    0,
    1e-6
  );
}
// the list may be cut to those named: ... localhost:8766/ meets,water
const PARTS = [structures, water, gas, together, loads, meets, tunnel].filter(
  (f) => !process.argv[3] || process.argv[3].split(",").includes(f.name)
);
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
