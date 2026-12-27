// Closed spaces, built of ordinary walls, whose air can be taken out, and beams as ordinary parts: walls that stop things, air
// that is pumped out, sources and magnets that are moved, copied and deleted like all else.
//   node docs/mockups/mechanics-builder/check-vacuum.cjs http://localhost:8766/ [folder for pictures]
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/",
  pics = process.argv[3];
let ok = 0,
  bad = 0;
const is = (name, x, want, tol = 1e-9) => {
  const right =
    typeof want === "number"
      ? Math.abs(x - want) <= tol * Math.max(1, Math.abs(want))
      : x === want;
  right ? ok++ : bad++;
  console.log(right ? "ok " : "BAD", name, x, right ? "" : `not ${want}`);
};
(async () => {
  const b = await puppeteer.launch({ headless: true });
  const open = async () => {
    const p = await b.newPage();
    await p.setViewport({ width: 1280, height: 860 });
    p.on("pageerror", (e) => is(e.message, 1, 0));
    await p.goto(base + "mechanics-builder/");
    await p.waitForFunction(() => typeof Vacuum !== "undefined");
    await p.evaluate(() => window.levelSB?.(true));
    await p.waitForFunction(() => levelsNow()?.beam?.o0);
    await p.evaluate(() => {
      window.fresh = () => {
        playing = false;
        clearAll();
        ckt.comps = [];
        ckt.wires = [];
        rebuild();
        editedCircuit();
      };
      window.chamber = (props = {}) => {
        const c = addComp("vacuum", 0, 0, props);
        editedCircuit();
        Vacuum.of(c);
        return c;
      };
      window.gun = {
        k: "gun",
        x: -0.15,
        y: 0,
        ang: 0,
        sp: "e",
        KE: 1e3,
        rate: 20,
        spread: 0,
        I: 1e-3,
        acc: 0,
        wide: 0,
      };
      window.screen1 = {
        k: "screen",
        x1: 0.15,
        y1: -0.1,
        x2: 0.15,
        y2: 0.1,
        hits: [],
        gap: 0.01,
        n: 0,
        big: 0,
      };
    });
    return p;
  };
  const beams = async () => {
    const p = await open();
    const shot = async (n) =>
      pics &&
      (await p.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 60)))
      ),
      await p.screenshot({ path: `${pics}/${n}.png` }));
    // every example: as many parts as things, each inside, and it flies as before
    const list = await p.evaluate(() => {
      const L = levelsNow().beam;
      return Vacuum.EXAMPLES.map((n) => {
        fresh();
        const c = chamber({ want: n }),
          run = Vacuum.of(c),
          B = Object.assign(Object.create(L), { things: [], parts: [] });
        const keep = { o: L.o, view: L.view, parts: L.parts, things: L.things };
        L.things = [];
        L.parts = [];
        L.presets.find((q) => q[0] === n)[1](L);
        const want = L.things.length + (L.parts.length ? 1 : 0),
          first = JSON.stringify(
            L.things.map((f) => [f.k, +(f.x ?? f.x1).toFixed(9)])
          );
        Object.assign(L, keep);
        for (let i = 0; i < 20; i++) Vacuum.step(1 / 60);
        const got = Vacuum.contents(c).length,
          now = JSON.stringify(
            run.things.map((f) => [f.k, +(f.x ?? f.x1).toFixed(9)])
          );
        return [n, got === want && first === now, `${got} of ${want}`];
      });
    });
    for (const [n, right, s] of list) is(`${n}: ${s} are parts`, right, true);
    const one = await p
      .evaluate(() => {
        fresh();
        const out = {},
          c = chamber(),
          run = Vacuum.of(c),
          go = (s) => {
            for (let i = 0; i < s * 60; i++) Vacuum.step(1 / 60);
          };
        run.things.push({ ...gun }, { ...screen1, hits: [] });
        Vacuum.kept(c, run);
        go(2);
        out.hits = run.things[1].hits.length > 10;
        const [g, s] = Vacuum.contents(c);
        // a gun moved up by hand lands higher
        const k = run.k / ckt.u;
        run.things[1].hits.length = 0;
        run.parts = [];
        g.y += 0.4;
        go(1.5);
        out.up = run.things[1].hits.at(-1)[0] - 0.1 - 0.4 * k;
        // the way to it is shut by a ball that hangs there
        const a = addPart("anchor", { props: { x: 0, y: 1.9 } });
        addPart("rod", { parent: a.id, props: { l: 1.7, m: 1 } });
        rebuild();
        run.parts = [];
        go(0.5);
        run.things[1].hits.length = 0;
        go(1.5);
        out.shut = run.things[1].hits.length;
        parts = [];
        rebuild();
        go(1);
        out.free = run.things[1].hits.length > 3;
        // copied with the chamber, all of it
        Many.choose([]);
        ckt.sel = new Set([c.id]);
        Ease.copy();
        Ease.paste({ x: 0, y: 0 });
        go(1);
        const two = ckt.comps.filter(Vacuum.has)[1];
        out.copy = [ckt.comps.length, Vacuum.contents(two).length].join();
        out.runs = Vacuum.of(two).things[1].hits.length > 3;
        // a copy of the gun alone stays in the chamber
        ckt.sel = new Set([g.id]);
        Ease.copy();
        Ease.paste({ x: g.x, y: g.y });
        out.gun = Vacuum.contents(c).length;
        deleteChosen();
        out.gone = Vacuum.contents(c).length;
        ckt.sel = new Set(Vacuum.wallsOf(two).map((w) => w.id));
        deleteChosen();
        Vacuum.step(1 / 60);
        out.both = ckt.comps.length;
        return out;
      })
      .catch((e) => ({ error: e.message }));
    if (one.error) is(one.error, 1, 0);
    is("a beam lands on its screen", one.hits, true);
    is(
      "  with the source moved up it lands as much higher, m",
      one.up,
      0,
      1e-6
    );
    is("  a bob in its way stops it", one.shut, 0);
    is("  and lets it go when it is gone", one.free, true);
    is("a copied chamber has all that stands in it", one.copy, "14,2");
    is("  and its beam flies", one.runs, true);
    is("a source is copied by itself, into the chamber", one.gun, 3);
    is("  and deleted by itself", one.gone, 2);
    is(
      "a space without its walls is gone, and what stood in it stays",
      one.both,
      9
    );
    const air = await p.evaluate(() => {
      fresh();
      const out = {},
        go = (s) => {
          for (let i = 0; i < s * 60; i++) Vacuum.step(1 / 60);
        };
      // the open plane: a source and a screen, without a chamber
      const c = chamber(),
        run = Vacuum.of(c);
      run.things.push({ ...gun }, { ...screen1, hits: [] });
      Vacuum.kept(c, run);
      go(0.1);
      ckt.comps = ckt.comps.filter((x) => x !== c);
      go(2);
      const o = Vacuum.open();
      out.things = o.things.length;
      out.air = o.things[1].hits.length;
      out.P = o.P;
      Room.stand("Moon");
      Room.step(1 / 60);
      out.moonP = Room.press();
      go(2);
      out.moon = Vacuum.open().things[1].hits.length > 3;
      return out;
    });
    is("a source on the open plane is a part like any other", air.things, 2);
    is("  in the air its beam gets nowhere", air.air, 0);
    is("  the air there is the room's, Pa", air.P, 101325, 0.02);
    is("  on the Moon there is none, Pa", air.moonP, 0, 1e-6);
    is("  and it flies without a chamber", air.moon, true);
    await p.close();
  };
  const pump = async () => {
    const p = await open();
    const seen = await p.evaluate(() => {
      fresh();
      const out = {},
        c = chamber({ P: 1e-3 }),
        run = Vacuum.of(c);
      c.props.open = true;
      for (let i = 0; i < 60; i++) Vacuum.step(1 / 60);
      out.full = run.P;
      c.props.open = false;
      for (let i = 0; i < 60; i++) Vacuum.step(1 / 60);
      out.after = run.P;
      // the same with a chamber twice as wide: four times the room
      run.view = 0.8;
      Vacuum.kept(c, run);
      run.P = run.dry = 101325;
      for (let i = 0; i < 60; i++) Vacuum.step(1 / 60);
      out.wide = run.P;
      return out;
    });
    const V = 0.4 * ((0.4 * (18.4 * 0.25 + 0.1)) / (32 * 0.25 + 0.1)) * 0.25;
    is("open, it fills, Pa", seen.full, 101325, 0.01);
    is(
      "  60 L/s take the air out, Pa",
      seen.after,
      1e-3 + 101325 * Math.exp(-0.06 / (V * (8.1 / 8) ** 2)),
      1e-3
    );
    is(
      "  from four times the space, Pa",
      seen.wide,
      1e-3 + 101325 * Math.exp(-0.06 / (4 * V)),
      1e-3
    );
    // walls: a ball let fall in the chamber stays in it, one above stays on its lid
    const fall = await p.evaluate(async () => {
      fresh();
      const c = chamber(),
        out = {};
      const put = (x, y, m, R) => {
        place("ball", { x, y });
        const q1 = parts.at(-1);
        Object.assign(q1.props, { m, R });
        return q1;
      };
      const a = put(0.5, 0, 1, 0.2),
        b1 = put(-1, 3, 1, 0.2),
        he = put(1.5, 1, 0.002, 0.2),
        up = put(6, 1, 0.002, 0.2);
      setAir(1.2, 0);
      rebuild();
      Vacuum.step(1 / 60);
      t = 0;
      playing = true;
      while (t < 0.3) await new Promise((r) => requestAnimationFrame(r));
      out.light = (1 - posOf(he.id)[1]) / (4.905 * t * t);
      out.rises = posOf(up.id)[1] > 1;
      for (let i = 0; i < 90; i++)
        await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => setTimeout(r, 1));
      for (; t < 4; ) await new Promise((r) => setTimeout(r, 50));
      playing = false;
      out.in = posOf(a.id)[1];
      out.on = posOf(b1.id)[1];
      const y = Vacuum.wallsOf(c).map((w) => w.y);
      out.floor = Math.min(...y) + 0.05;
      out.lid = Math.max(...y) + 0.05;
      return out;
    });
    is("a ball in it lies on its floor, m", fall.in, fall.floor + 0.2, 0.02);
    is(
      "one that falls on it lies on its lid, m",
      fall.on,
      fall.lid + 0.2,
      0.01
    );
    is("a balloon rises in the air of the room", fall.rises, true);
    is("  and falls in the chamber, of ½gt²", fall.light, 1, 0.02);
    const more = await p.evaluate(async () => {
      fresh();
      chamber();
      const box = addComp("crate", -2, 3),
        ball = addComp("rball", 0, 3),
        low = addComp("crate", 0, -1),
        a = addComp("joint", 1.5, 3),
        b = addComp("joint", 2.5, 3.2),
        out = {};
      addComp("beam", 0, 0, {}, { a: a.id, b: b.id });
      editedCircuit();
      t = 0;
      playing = true;
      while (t < 3) await new Promise((r) => setTimeout(r, 50));
      playing = false;
      const y = (c) => c.S.tree.bodies[0].Y;
      out.box = y(box) - box.props.h / 2;
      out.ball = y(ball) - ball.props.r;
      out.low = y(low) - low.props.h / 2;
      out.bar = Math.min(Frames.now(a)[1], Frames.now(b)[1]);
      return out;
    });
    is("a crate lies on the lid, m", more.box, fall.lid, 5e-3);
    is("a robot's ball too, m", more.ball, fall.lid, 5e-3);
    is("a crate let go in it lies on its floor, m", more.low, fall.floor, 5e-3);
    is("a bar lies on the lid, m", more.bar, fall.lid, 0.02);
    await p.close();
  };
  const hand = async () => {
    const p = await open();
    await p.evaluate(() => {
      fresh();
      const c = chamber({ want: Vacuum.EXAMPLES[0] });
      window.c0 = c;
      fitBounds([-4.5, 4.5, -4, 4]);
      drawFrame();
    });
    const spot = (f) =>
      p.evaluate((s) => {
        const [x, y] = eval(s)(),
          r = calcHost.getBoundingClientRect();
        return [
          r.left + ((x - view[0]) / (view[1] - view[0])) * r.width,
          r.top + ((view[3] - y) / (view[3] - view[2])) * r.height,
        ];
      }, f.toString());
    await p.evaluate(async () => {
      Vacuum.step(1 / 60);
      await new Promise((r) => setTimeout(r, 1500));
    });
    const g = await spot(() => {
      const c = Vacuum.contents(c0).find((c) => Vacuum.glyphOf(c) === "gun");
      window.g0 = [c.id, c.x, c.y];
      return [c.x, c.y];
    });
    await p.mouse.click(...g);
    is(
      "a click chooses the source, not the chamber",
      await p.evaluate(
        () => (
          (g0 = [[...ckt.sel][0], g0[1], g0[2]]),
          Vacuum.glyphOf(compBy(g0[0])) === "gun"
        )
      ),
      true
    );
    await p.mouse.move(...g);
    await p.mouse.down();
    await p.mouse.move(g[0] + 30, g[1] - 20, { steps: 5 });
    await p.mouse.up();
    is(
      "  and the mouse moves it alone",
      await p.evaluate(() => {
        const c = compBy(g0[0]);
        return (
          Math.hypot(c.x - g0[1], c.y - g0[2]) > 0.1 && Math.abs(c0.x) < 1e-9
        );
      }),
      true
    );
    if (pics) await p.screenshot({ path: `${pics}/chosen.png` });
    // the whole box by one of its walls, with all in it
    const lid = await spot(() => {
      ckt.sel = new Set(Vacuum.wallsOf(c0).map((w) => w.id));
      return [0, Math.max(...Vacuum.wallsOf(c0).map((w) => w.y))];
    });
    const was = await p.evaluate(() => {
      Vacuum.step(0);
      return JSON.stringify(
        Vacuum.of(c0).things.map((f) => +(f.x ?? f.x1).toFixed(7))
      );
    });
    await p.mouse.move(...lid);
    await p.mouse.down();
    await p.mouse.move(lid[0] + 60, lid[1] + 10, { steps: 5 });
    await p.mouse.up();
    const now = await p.evaluate(() => {
      Vacuum.step(0);
      return [
        c0.x > 0.2,
        JSON.stringify(
          Vacuum.of(c0).things.map((f) => +(f.x ?? f.x1).toFixed(7))
        ),
      ];
    });
    is("the box is moved by its lid", now[0], true);
    is("  and all in it goes with it", now[1], was);
    // an old file
    const old = await p.evaluate(() => {
      fresh();
      const c = addComp("vacuum", 0, 0, {
        inside: JSON.stringify({
          view: 0.2,
          o: { warp: 1e-8 },
          things: [
            { ...gun, x: -0.05 },
            { ...screen1, x1: 0.05, x2: 0.05, y1: -0.02, y2: 0.02 },
          ],
          start: [{ sp: "e", x: 0, y: 0.01, px: 1e-24, py: 0, w: 1 }],
        }),
      });
      editedCircuit();
      Vacuum.step(1 / 60);
      const run = Vacuum.of(c);
      return [
        run.view,
        run.things.length,
        run.things[0].x.toFixed(6),
        Vacuum.contents(c).length,
      ].join();
    });
    is("a file from before opens as parts", old, "0.2,2,-0.050000,3");
    await p.close();
  };
  await Promise.all(
    [beams(), pump(), hand()].map((x) => x.catch((e) => is(e.message, 1, 0)))
  );
  await b.close();
  console.log(ok, "right,", bad, "wrong");
  process.exit(bad ? 1 : 0);
})();
