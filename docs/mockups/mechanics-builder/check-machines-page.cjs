// The forces that are drawn on every body, against its motion: they are each worked out on their
// own, so on a body without a bar or guide nothing may be left of m·a, a track may only push square
// to itself, and what one body does to another comes back. In every machine among the examples, and
// on sheets made here.
//   node docs/mockups/mechanics-builder/check-machines-page.cjs http://localhost:8766/ [folder for pictures]
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/",
  pics = process.argv[3];
let ok = 0,
  bad = 0;
const is = (name, seen, answer, within) => {
  const right = Math.abs(seen - answer) <= within;
  right ? ok++ : bad++;
  console.log(right ? "ok " : "BAD", `${name}: ${seen}, answer ${answer}`);
};
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox"],
    defaultViewport: { width: 1400, height: 800 },
  });
  try {
    const p = await b.newPage();
    p.on("pageerror", (e) => is(e.message, 1, 0, 0));
    await p.goto(`${base}mechanics-builder/`);
    await p.waitForFunction(
      () => typeof Optics !== "undefined" && typeof Scope !== "undefined"
    );
    /** what no force accounts for: [body, share along its slide or whole, share in all] */
    await p.evaluate(() => {
      window.leftovers = () => {
        playing = false;
        drawStamp++;
        const z = zNow(),
          out = [];
        for (const b of bodiesOf(new Set(parts.map((x) => x.id)))) {
          const f = forcesOn(b, z),
            size = Math.max(...f.list.map((x) => Math.hypot(...x.F))),
            t = b.part.type,
            wet = b.part.props.beta || b.part.props.bf;
          if (wet || (t === "slider" && b.part.props.dir === 2)) continue;
          const drives = parts.some(
            (x) => x.type === "motor" && x.parent === b.id
          );
          let left = null;
          if (t === "ball" || t === "elastic") left = Math.hypot(...f.left);
          else if (t === "slider") {
            const [s] = slideOf(b.part);
            left = Math.abs(f.left[0] * s[0] + f.left[1] * s[1]);
          } else if (t === "cart" && !b.part.props.Rb && !drives)
            left = Math.abs(f.left[0]);
          else if (t === "rod" && !b.part.props.Tc && !b.part.props.b) {
            // a light bar pulls along itself
            const m = mountOf(b.part),
              r = posOf(b.id),
              d = [r[0] - m[0], r[1] - m[1]];
            if (!b.part.props.mr)
              left =
                Math.abs(f.left[0] * d[1] - f.left[1] * d[0]) /
                Math.hypot(...d);
          }
          if (left !== null) out.push([`${b.name} ${t}`, left / size]);
        }
        return out;
      };
    });
    const names = await p.evaluate(() => Object.keys(PRESETS).slice(0, 11));
    for (const n of names) {
      await p.evaluate((n) => loadPreset(n), n);
      await new Promise((r) => setTimeout(r, 900));
      for (const [who, left] of await p.evaluate(() => leftovers()))
        is(`${n}, ${who}: left over`, left, 0, 1e-8);
    }
    // the example of the block that friction carries: 10 /s² times the swing, against 4.905 at most
    await p.evaluate(() => {
      loadPreset("A block that rides on a shaking cart");
      playing = false;
    });
    const rode = await p.evaluate(() => {
      let most = 0;
      const u = sys.coords.flatMap((c, i) => (c.slot === "u" ? [i] : [])),
        far = [0, 0];
      for (let i = 0; i < 2 * 2880; i++) {
        P.rk4(q, w, 1 / 2880);
        most = Math.max(most, Math.abs(P.rubs(q, w)[0].F));
        u.forEach((j, k) => (far[k] = Math.max(far[k], Math.abs(q[j]))));
      }
      return { most, far };
    });
    is("a block let go within reach of friction slides, m", rode.far[0], 0, 0);
    is("  the friction that carries it, at most, N", rode.most, 4.5, 1e-5);
    is("  let go from farther out it slides", +(rode.far[1] > 0.1), 1, 0);
    // a ball that slides on the ground; a cart on a rough track with a rubbing mass on it
    const seen = await p.evaluate(async () => {
      clearAll();
      setAir(0, 0);
      const f = addPart("ground", { props: { y: 0, mu: 0.4 } }),
        a = addPart("ball", { props: { m: 1, R: 0.2 } }),
        c = addPart("cart", { props: { y: 3, M: 2, crr: 0.05, b: 0.3 } }),
        s = addPart("slider", {
          parent: c.id,
          props: { m: 1, k: 30, mus: 0.2, muk: 0.1, c: 0.1, oy: 0.5 },
        }),
        r = addPart("rod", { parent: s.id, props: { l: 1, m: 0.5 } });
      state[`${a.id}:x`] = { q: -3, w: 3 };
      state[`${a.id}:y`] = { q: 0.2, w: 0 };
      state[`${c.id}:x`] = { q: 0, w: 2 };
      state[`${s.id}:u`] = { q: 0.1, w: 1 };
      state[`${r.id}:th`] = { q: 0.5, w: 0 };
      rebuild();
      for (let i = 0; i < 288; i++) P.rk4(q, w, 1 / 2880);
      const left = leftovers(),
        z = zNow(),
        on = (id) => forcesOn(bodiesOf([id])[0], z).list,
        find = (l, t) => l.find((x) => x.label.startsWith(t))?.F ?? [NaN, NaN];
      void f;
      group = new Set([a.id, c.id, s.id, r.id]);
      fitBounds([-4, 4, -0.6, 4.4]);
      drawFrame();
      return {
        left,
        push: find(on(a.id), "push"),
        grip: find(on(a.id), "friction"),
        roll: find(on(c.id), "rolling resistance"),
        rub: find(on(s.id), "friction"),
        load: P.rubs(q, w).map((x) => x.N),
        track: find(on(c.id), "track"),
        labels: on(c.id).map((x) => x.label),
      };
    });
    for (const [who, left] of seen.left)
      is(`own sheet, ${who}: left over`, left, 0, 1e-8);
    is("the ground carries the ball, N", seen.push[1], 9.81, 1e-3);
    is("  and rubs with μN against its way, N", seen.grip[0], -3.924, 1e-3);
    is(
      "the track pushes with the load that rubs, N",
      seen.track[1],
      seen.load[0],
      1e-8
    );
    is(
      "  and the rolling resistance is C of it, N",
      seen.roll[0],
      -0.05 * seen.load[0],
      1e-8
    );
    // machines meet bars, soft blocks, slopes and floors: what one gains the other gives
    const met = await p.evaluate(() => {
      const out = {},
        run = (s) => {
          const t0 = t;
          playing = true;
          while (t - t0 < s) {
            lastFrame = 1e7;
            oneFrame(1e7 + 1000 / 60);
          }
          playing = false;
          lastFrame = 0;
          return t - t0;
        },
        put = (...list) => {
          ckt.comps.push(...list.map((c) => ({ r: 0, x: 0, y: 0, ...c })));
          ckt.next = 20;
          editedCircuit();
          Frames.wire(true);
        },
        ball = (x, y, vy, m = 0.5) => {
          const a = addPart("ball", { props: { m, R: 0.1 } });
          state[`${a.id}:x`] = { q: x, w: 0 };
          state[`${a.id}:y`] = { q: y, w: vy };
          rebuild();
        },
        was = g;
      for (const what of ["bar", "jelly"]) {
        clearAll();
        setAir(0, 0);
        g = 0;
        ball(0.2, 1, -2);
        if (what === "bar")
          put(
            { id: "c1", type: "joint", x: -0.5, props: { m: 0 } },
            { id: "c2", type: "joint", x: 0.5, props: { m: 0 } },
            { id: "c3", type: "link", a: "c1", b: "c2", props: { d: 20 } }
          );
        else
          put({
            id: "c1",
            type: "jelly",
            props: {
              w: 1,
              h: 0.75,
              E: 150,
              rho: 1000,
              t: 0.02,
              tau: 4,
              nu: 0.45,
            },
          });
        run(1);
        const B = Frames.net.bodies[0];
        let P = 0.5 * w[1];
        for (let i = 0; i < B.nodes.length; i++)
          P += B.mass[i] * B.v[2 * i + 1];
        out[what] = {
          P,
          E: N.E(q, w, w, N.p) + B.energy(0).reduce((a, b) => a + b) + Wloss,
          v: w[1],
        };
      }
      // the block is gone, and so is what it did
      ckt.comps = [];
      editedCircuit();
      Frames.wire(true);
      const v = w[1];
      run(0.2);
      out.gone = w[1] - v;
      g = was;
      clearAll();
      setAir(0, 0);
      const a = Math.PI / 6;
      ball(-4 * Math.cos(a) + 0.1 * Math.sin(a), 2 + 0.1 * Math.cos(a), 0);
      put({ id: "c1", type: "slope", props: { w: 12, deg: -30, mu: 0.6 } });
      run(1);
      out.roll = Math.hypot(w[0], w[1]) / t;
      out.balance = energyNow() - E0 - Win + Wloss;
      clearAll();
      setAir(0, 0);
      ball(0, 1, 0);
      put({
        id: "c1",
        type: "rfloor",
        props: { w: 2, h: 0.2, deg: 0, mat: "concrete" },
      });
      run(3);
      out.floor = q[1];
      // a soft block keeps its shape on that floor, and a ball runs down a track
      clearAll();
      put(
        {
          id: "c1",
          type: "rfloor",
          props: { w: 3, h: 0.2, deg: 0, mat: "concrete" },
        },
        {
          id: "c2",
          type: "jelly",
          y: 0.6,
          props: { w: 1, h: 0.75, E: 150, rho: 1000, t: 0.2, tau: 4, nu: 0.45 },
        }
      );
      run(2);
      const X = Frames.net.bodies[0].x1,
        xs = [...X].filter((_, i) => !(i & 1)),
        ys = [...X].filter((_, i) => i & 1);
      out.wide = Math.max(...xs) - Math.min(...xs);
      out.low = Math.min(...ys);
      clearAll();
      setAir(0, 0);
      ball(-1.7, 1.2, 0);
      put({
        id: "c1",
        type: "track",
        props: {
          w: 4,
          h: 2,
          R: 0.5,
          r: 0.1,
          mu: 0.5,
        },
      });
      run(1.2);
      out.track = [q[0], q[1] - (1 - (q[0] + 2) / 2)];
      // an oak box floats with 0.7 of it under, the water it pushes aside stands higher, and a glass
      // ball lies on the bottom, held up by what it pushes aside
      clearAll();
      ball(-0.5, 0.6, 0, 10);
      put(
        {
          id: "c1",
          type: "tub",
          props: { w: 12, h: 6, full: 50, deep: 25, a: 2 },
        },
        {
          id: "c2",
          type: "crate",
          x: 0.5,
          y: 0.4,
          props: { w: 0.2, h: 0.2, deep: 0.2, mat: "oak" },
        }
      );
      const c = ckt.comps[0];
      Robots.sync();
      const dry = tubOf(c),
        top0 = dry.top;
      run(20);
      const B = tubOf(c);
      // it may lie askew: what counts is how much of it is under
      out.floats = c.S.dip / 0.008;
      out.rises =
        (B.top - top0) * B.W * B.deep - c.S.dip - (4 / 3) * Math.PI * 0.001;
      out.sinks = q[1] - B.y0;
      // wind: v' = c(U − v)²/m on a box that nothing rubs
      clearAll();
      setAir(1.2, 20);
      g = 0;
      put({
        id: "c1",
        type: "crate",
        props: { w: 0.2, h: 0.2, deep: 0.2, mat: "oak" },
      });
      const T = run(2),
        k = (0.5 * 1.2 * 1.05 * 0.04 * 20) / (0.008 * (STUFF.oak.rho + 0.6)); // and half the air it moves aside
      out.blown = ckt.comps[0].S.tree.v[0] - (20 * k * T) / (1 + k * T);
      g = was;
      setAir(0, 0);
      // a ball in air falls into an empty tub: the air that goes along with it is stopped too
      clearAll();
      setAir(1.2, 0);
      ball(-0.4, 1.4, 0, 2);
      put({
        id: "c1",
        type: "tub",
        props: { w: 14, h: 6, full: 0, deep: 30, a: 2 },
      });
      const books = () => energyNow() - Win + Wloss,
        held = books();
      run(1.5);
      out.thud = books() - held;
      setAir(0, 0);
      // a coil spring whose ends hold nothing falls as one thing
      clearAll();
      put(
        { id: "j1", type: "joint", x: -0.4, y: 3, props: { m: 0 } },
        { id: "j2", type: "joint", x: 0.4, y: 3, props: { m: 0 } },
        {
          id: "s1",
          type: "fspring",
          a: "j1",
          b: "j2",
          props: { k: 400, c: 0.5, L: 100 },
        }
      );
      const y = () => Frames.net.bodies[0]?.x1[1] ?? NaN,
        high = y(),
        fell = run(0.5);
      out.coil = high - y() - (g * fell * fell) / 2;
      out.held = Frames.net.bodies[0]?.bad ? 0 : 1;
      return out;
    });
    is(
      "a ball and a free bar keep their momentum, kg m/s",
      met.bar.P,
      -1,
      1e-9
    );
    is("  and their energy, J", met.bar.E, 1, 1e-4);
    is("  the ball came back", +(met.bar.v > 0), 1, 0);
    is("a ball and a soft block keep theirs", met.jelly.P, -1, 1e-9);
    is("a deleted block pushes no more, m/s", met.gone, 0, 1e-12);
    is("a ball rolls down 30°, m/s²", met.roll, (9.81 * 5) / 14, 0.004);
    is("  with every joule told", met.balance, 0, 1e-9);
    is("a ball in air falls into a tub: its books, J", met.thud, 0, 1e-8);
    is("a soft block on it keeps its width, m", met.wide, 1, 0.08);
    is("  and lies on top, m", met.low, 0.1, 0.004);
    is("a ball goes along a track, m", +(met.track[0] > -1), 1, 0);
    is("  on its upper side, m", met.track[1], 0, 0.002);
    is("an oak box floats, share under", met.floats, 0.7015, 0.03);
    is("  the water rises by what is in it, m³", met.rises, 0, 1e-5);
    is("  and glass lies on the bottom, m", met.sinks, 0.1, 2e-3);
    is("a box in the wind, m/s from the formula", met.blown, 0, 0.02);
    is("a loose coil spring stays whole", met.held, 1, 0);
    is("  and falls ½gt², m", met.coil, 0, 0.02);
    is("a ball lies on a floor of the robots, m", met.floor, 0.2, 3e-4);
    await new Promise((r) => setTimeout(r, 300));
    if (pics) await p.screenshot({ path: `${pics}/forces.png` });
  } finally {
    await b.close();
  }
  console.log(ok, "right,", bad, "wrong");
  process.exit(bad ? 1 : 0);
})();
