// The same as check-answers.mjs, for the parts that only run in the page: light, gas, rotors, orbits
// and quantum waves, each against a formula that is on paper.
//   node docs/mockups/mechanics-builder/check-page.cjs http://localhost:8766/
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
async function bench(b) {
  const p = await b.newPage();
  p.on("pageerror", (e) => is(e.message, 1, 0, 0));
  await p.goto(`${base}mechanics-builder/`);
  await p.waitForFunction(
    () => typeof Optics !== "undefined" && typeof Scope !== "undefined"
  );
  /** what a drawing puts on its screen: the light by height, m */
  const light = (list, wires = []) =>
    p.evaluate(
      async (list, wires) => {
        emptyPlane();
        ckt.sun = 0;
        const at = drawing(list, wires);
        Optics.update();
        await new Promise((r) => setTimeout(r, 200));
        Optics.update();
        const { P } = Optics.now.screens.get(at.w),
          h = at.w.props.h;
        return {
          u: ckt.u,
          P: [...P],
          y: [...P].map((_, i) => ((i + 0.5) / P.length - 0.5) * h),
        };
      },
      list,
      wires
    );
  const middle = ({ P, y }) =>
    P.reduce((s, x, i) => s + x * y[i], 0) / P.reduce((s, x) => s + x, 0);
  {
    // a slab moves a slanted ray aside by d sin(θ − θ′)/cos θ′
    const lay = (deg) => [
        ["a", "laser", -14, 0, { nm: 587.6 }],
        ["k", "block", 0, 0, { w: 0.8, h: 2, deg }],
        ["w", "catcher", 14, 0, { h: 1.5 }],
      ],
      straight = middle(await light(lay(0))),
      n = await p.evaluate(() =>
        Optics.index(
          ckt.comps.find((c) => c.type === "block").props.mat ?? "BK7",
          587.6e-9
        )
      );
    for (const deg of [20, 40]) {
      const a = (deg * Math.PI) / 180,
        t = Math.asin(Math.sin(a) / n),
        d = (0.8 * Math.sin(a - t)) / Math.cos(t);
      is(
        `a ray through glass (n = ${n.toFixed(4)}) at ${deg}° moves aside, m`,
        Math.abs(middle(await light(lay(deg))) - straight),
        d,
        0.01
      );
    }
  }
  {
    // two slits: the bright lines are at sin θ = mλ/d
    const s = await light([
        ["a", "laser", -14, 0, { nm: 632.8 }],
        ["s", "slits", -8, 0, { n: 2, a: 3, d: 12 }],
        ["w", "catcher", 8, 0, { h: 3.4 }],
      ]),
      peaks = [];
    for (let i = 2; i < s.P.length - 2; i++)
      if (
        s.P[i] > s.P[i - 1] &&
        s.P[i] >= s.P[i + 1] &&
        s.P[i] > 0.03 * Math.max(...s.P)
      )
        peaks.push(s.y[i]);
    const L = 16 * s.u,
      top = peaks.reduce((a, b) => (Math.abs(a) < Math.abs(b) ? a : b)),
      next = peaks.filter((x) => x > top + 0.02).sort((a, b) => a - b)[0];
    is(
      "two slits 12 µm apart, first bright line, m",
      next - top,
      L * Math.tan(Math.asin(632.8e-9 / 12e-6)),
      0.05
    );
  }
  const glass = await p.evaluate(() => {
    const at = (deg, a, b) =>
        Optics.fresnel(a, b, Math.cos((deg * Math.PI) / 180)),
      R = ([r]) => r[0] ** 2 + r[1] ** 2,
      c = (Math.asin(1 / 1.5) * 180) / Math.PI,
      B = (Math.atan(1.5) * 180) / Math.PI;
    return [
      R(at(0, 1, 1.5)),
      R(at(c + 1e-6, 1.5, 1)),
      R(at(c - 0.5, 1.5, 1)),
      Math.min(
        ...at(B, 1, 1.5)
          .slice(0, 2)
          .map(([x]) => x * x)
      ),
    ];
  });
  is("straight onto glass, thrown back", glass[0], 0.04, 1e-12);
  is("just past asin(1/1.5), all of it", glass[1], 1, 1e-12);
  is("just before, less than all", glass[2] < 0.95 ? 1 : 0, 1, 0);
  is("at Brewster's angle one kind is not", glass[3], 0, 1e-12);

  // gas pressed together with no heat lost: T V^(γ−1) stays, 5/3 for one atom, 7/5 for two
  for (const [kind, g] of [
    ["He", 5 / 3],
    ["N2", 7 / 5],
  ]) {
    const [T, want] = await p.evaluate(
      (kind, g) => {
        const G = GasCylinder,
          props = Object.fromEntries(
            Object.entries(Circuit.PARTS.gascyl.props).map(([k, s]) => [
              k,
              s.def,
            ])
          ),
          p = { ...props, n: 2, leak: 0, c: 0, rad: 8 },
          mix = [[kind, 1]],
          S = { x: 0.2, v: 0, T: 300 };
        const x0 = S.x;
        for (let i = 0; i < 40000; i++) {
          S.hand = x0 * (1 - (0.3 * Math.min(i, 30000)) / 30000);
          G.step(S, p, mix, 0, 9.81, 1e-4);
        }
        return [S.T, 300 * (x0 / S.x) ** (g - 1)];
      },
      kind,
      g
    );
    is(
      `${kind} pressed to 0.7 of its room with no heat lost, K`,
      T,
      want,
      3e-3
    );
  }
  {
    // R and L: 1 − 1/e of the current after L/R
    const i = await p.evaluate(() => {
      const B = new Circuit.Board(
        [
          { id: "s", type: "battery", props: { eps: 10, r: 1e-6 } },
          { id: "r", type: "resistor", props: { R: 5 } },
          {
            id: "l",
            type: "inductor",
            props: Object.fromEntries(
              Object.entries(Circuit.PARTS.inductor.props).map(([k, s]) => [
                k,
                { L: 0.5, r: 0, R: 0 }[k] ?? s.def,
              ])
            ),
          },
          { id: "g", type: "ground", props: {} },
        ],
        [
          [
            ["s", 0],
            ["r", 0],
          ],
          [
            ["r", 1],
            ["l", 0],
          ],
          [
            ["l", 1],
            ["g", 0],
          ],
          [
            ["s", 1],
            ["g", 0],
          ],
        ],
        { sun: 0, light: () => 0, touched: () => false }
      );
      for (let k = 0; k < 288; k++) B.step(1 / 2880);
      return Math.abs(B.current(B.comps[1]));
    });
    is("a coil after one L/R, A", i, 2 * (1 - Math.exp(-1)), 1e-4);
  }
  {
    // under water: ρg times the depth, and the probe reads it
    const [seen, want] = await p.evaluate(() => {
      emptyPlane();
      const { t } = drawing(
          [["t", "wtank", 0, 0, { w: 10, h: 10, full: 80, deep: 1 }]],
          []
        ),
        u = ckt.u,
        y = -3 * u; // 6 steps below the water, which stands at 3
      void t;
      return [
        Fields.offers(0, y).find((o) => o[0] === "pw")[3](),
        998.2 * g * 6 * u,
      ];
    });
    is("water pressing in a tank, Pa", seen, want, 1e-12);
  }
  {
    // graphs: Clear, a while of new readings, Undo. x = cos 2t from the start, and no step is missing
    const s = await p.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
        press = () => document.querySelector("#scope [data-do=wipe]").click();
      loadPreset("A spring and its graphs");
      playing = true;
      await wait(1500);
      const some = Scope.count();
      press();
      const none = Scope.count();
      await wait(500);
      press();
      playing = false;
      await wait(100);
      const { t, x } = Scope.readings();
      let far = 0,
        gap = 0;
      for (let i = 0; i < t.length; i++) {
        far = Math.max(far, Math.abs(x[i] - Math.cos(2 * t[i])));
        if (i) gap = Math.max(gap, t[i] - t[i - 1]);
      }
      return { some, none, all: t.length, far, gap: gap * stepRate, t0: t[0] };
    });
    is("graphs: Clear empties them", s.none, 0, 0);
    is("  and Undo brings back all", s.all > s.some ? 1 : 0, 1, 0);
    is("  from the start, s", s.t0, 0, 0);
    is("  with no step missing between", s.gap, 1, 0.01);
    is("  and x = cos 2t in all of them", s.far, 0, 1e-9);
  }
  {
    // two soft blocks slide down and lean on one another, with frames of uneven length: the
    // short step that ends such a frame once threw them apart at 400 m/s
    const s = await p.evaluate(() => {
      loadPreset("Soft blocks and slopes");
      playing = false;
      const seen = new Set(),
        P = FrameCore.Body.prototype,
        step = P.step;
      let most = 0,
        k = 7;
      P.step = function (h, W, deep = 0) {
        seen.add(this);
        const ok = step.call(this, h, W, deep);
        if (!deep) for (const v of this.v) most = Math.max(most, Math.abs(v));
        return ok;
      };
      for (let t = 0; t < 12; ) {
        k = (k * 16807) % 2147483647;
        const dt = k % 5 ? 1 / 60 : 1e-5 + (k % 997) / 5e4;
        Frames.step(dt);
        t += dt;
      }
      P.step = step;
      return { most, bad: [...seen].filter((B) => B.bad).length, n: seen.size };
    });
    is("soft blocks that meet: all of them whole", s.n - s.bad, 3, 0);
    is("  none faster than 12 m/s", s.most < 12 ? 1 : 0, 1, 0);
  }
  {
    // a motor on a battery: it nears KV/(K² + Rb) as e^{−t/τ}, τ = RJ/(K² + Rb), when L is small.
    // Then its wire is parted, and only its bearings slow it: e^{−bt/J}
    const V = 6,
      K = 0.3,
      R = 2,
      b = 0.002,
      J = 0.5 * 0.5 * 0.2 ** 2,
      end = (K * V) / (K * K + R * b),
      tau = (R * J) / (K * K + R * b);
    const [one, last, coast] = await p.evaluate(
      (V, K, R, b, tau) => {
        emptyPlane();
        playing = false;
        const at = drawing(
            [
              ["s", "battery", 0, 0, { eps: V, r: 1e-6 }],
              ["w", "switch", 4, 0, {}],
              ["m", "motor", 8, 0, { K, R, L: 1e-5, b, mf: 0.5, rf: 0.2 }],
              ["g", "ground", 0, -4, {}],
            ],
            [
              ["s.0", "w.0"],
              ["w.1", "m.0"],
              ["m.1", "g.0"],
              ["s.1", "g.0"],
            ]
          ),
          S = (rewire(), stateOf(at.m)),
          run = (T) => {
            const n = Math.ceil(T * 2880);
            for (let i = 0; i < n; i++) stepCircuit(T / n);
            return Math.abs(S.om);
          };
        stateOf(at.w).closed = true;
        ckt.board.changed();
        const one = run(tau),
          last = run(20 * tau);
        stateOf(at.w).closed = false;
        ckt.board.changed();
        return [one, last, run(2) / last];
      },
      V,
      K,
      R,
      b,
      tau
    );
    is(
      "a motor after one time constant, rad/s",
      one,
      end * (1 - Math.exp(-1)),
      5e-3
    );
    is("  and in the end", last, end, 1e-4);
    is("  unplugged, after 2 s, of that", coast, Math.exp((-b * 2) / J), 2e-3);
  }
  {
    // the search finds what is on the sheet and goes there; long sums and mass matrices lose nothing
    const s = await p.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      loadPreset("Triple pendulum");
      playing = false;
      for (let i = 0; i < 4; i++)
        placeCircuit("resistor", { x: 20 + 4 * i, y: 9 });
      const find = document.getElementById("find");
      find.value = "resistor 3";
      find.oninput();
      document.querySelector("#gallery .there button").click();
      await wait(1000);
      const c = ckt.comps.find((x) => ckt.sel.has(x.id)),
        off = Math.abs((view[0] + view[1]) / 2 - c.x);
      clearAll();
      for (let i = 0; i < 11; i++) {
        const a = addPart("anchor", { props: { x: i, y: 2 } });
        addPart("rod", { parent: a.id, props: { l: 0.6, m: 1 } });
      }
      rebuild();
      Side.pick("eq");
      await wait(500);
      const T = [...document.querySelectorAll("#panel .eq")].find((e) =>
        e._latex.startsWith("T=")
      );
      // a long one is written when it comes into sight
      T.scrollIntoView();
      await wait(300);
      return {
        x: c.x,
        off,
        shown: T.querySelectorAll(":scope > span").length,
        blocks: +/(\d+) blocks/.exec(
          document.getElementById("panel").textContent
        )?.[1],
      };
    });
    is("search: the third resistor, x", s.x, 28, 0.02);
    is("  in the middle of the view, off by", s.off, 0, 1e-6);
    is("terms of T for 11 rods", s.shown, 11, 0);
    is("  and blocks of M", s.blocks, 11, 0);
  }
  await p.close();
}
async function levels(b) {
  const p = await b.newPage();
  p.on("pageerror", (e) => is(e.message, 1, 0, 0));
  await p.goto(`${base}scale-levels/index.html?level=space&build=1`);
  await p.waitForFunction(() => window.SB?.space);
  const s = await p.evaluate(() => {
    const S = SB.space,
      G = 6.6743e-11,
      out = {};
    S.o.trails = false;
    // Newton only: two stars of one sun each go round in 2π√(r³/G(m₁ + m₂))
    S.o.gr = false;
    S.clear();
    const m = 1.98892e30,
      r = 1.5e11,
      v = Math.sqrt((G * 2 * m) / r) / 2;
    const [A, B] = [-1, 1].map((k) => {
      S.add("sun", (k * r) / 2, 0, 0, k * v);
      const b = S.b.at(-1);
      b.m = m;
      return b;
    });
    S.E0 = S.energy();
    out.E = [S.E0, (-G * m * m) / (2 * r)];
    const T = 2 * Math.PI * Math.sqrt(r ** 3 / (2 * G * m));
    S.t = 0;
    S.slice = SB.slice;
    SB.slice = 1e9;
    const day = 86400;
    S.o.warp = T / day; // a second of the page is one turn
    for (let i = 0; i < 3 * 60; i++) S.step(1 / 60);
    const a = Math.atan2(B.y - A.y, B.x - A.x);
    out.turn = [S.t / T, 3, a];
    out.r = [Math.hypot(B.x - A.x, B.y - A.y), r];
    out.mid = [Math.hypot(A.x + B.x, A.y + B.y) / r, 0];
    // close round the Sun, the closest point turns by about 6πGM/c²a(1 − e²)
    S.o.gr = true;
    S.clear();
    S.add("sun", 0, 0, 0, 0);
    const M = S.b[0],
      c = 299792458,
      a0 = 5e9,
      e = 0.3;
    S.add(
      "merc",
      a0 * (1 - e),
      0,
      0,
      Math.sqrt(((G * M.m) / a0) * ((1 + e) / (1 - e)))
    );
    const q = S.b[1];
    S.o.warp = (2 * Math.PI * Math.sqrt(a0 ** 3 / (G * M.m))) / day;
    for (let i = 0; i < 8 * 60 && !(q.turns >= 6); i++) S.step(1 / 60);
    out.closest = [
      q.turnSum / q.turns,
      (6 * Math.PI * G * M.m) / (c * c * a0 * (1 - e * e)),
    ];
    return out;
  });
  is("two suns, energy, J", ...s.E, 1e-4);
  is("  after three turns, rad from the start", s.turn[2], 0, 1e-4);
  is("  how far apart, m", ...s.r, 1e-6);
  is("round the Sun, the closest point turns, rad", ...s.closest, 0.01);
  is("  their middle has gone, of that", ...s.mid, 1e-9);
  await p.close();
}
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    args: ["--use-angle=d3d11"],
    defaultViewport: { width: 1280, height: 800 },
  });
  for (const f of [bench, levels])
    try {
      await f(b);
    } catch (e) {
      is(e.message.slice(0, 200), 1, 0, 0);
    }
  await b.close();
  console.log(`${ok} right, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
