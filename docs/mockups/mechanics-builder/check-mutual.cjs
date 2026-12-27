// Do the parts of one kind act on those of another? Coils on magnets and iron, magnets and even fields on
// levitation benches, everything on a beam in its vacuum chamber, and back: energy, momentum, light, heat.
//   node docs/mockups/mechanics-builder/check-mutual.cjs http://localhost:8766/ [folder for pictures]
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/",
  pics = process.argv[3];
let ok = 0,
  bad = 0;
const is = (name, seen, answer, within = 0, size = Math.abs(answer) || 1) => {
  const right = Math.abs(seen - answer) / size <= within;
  right ? ok++ : bad++;
  console.log(right ? "ok " : "BAD", `${name}: ${seen}, answer ${answer}`);
};
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--use-angle=d3d11"],
    defaultViewport: { width: 1400, height: 860 },
  });
  try {
    const p = await b.newPage(),
      wait = (ms) => new Promise((r) => setTimeout(r, ms)),
      shot = (n) => pics && p.screenshot({ path: `${pics}/mutual-${n}.png` });
    p.on("pageerror", (e) => is(e.message, 1, 0));
    // a fault while drawing is caught by the page, which goes on and only writes it down
    p.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load/.test(m.text()))
        is(m.text(), 1, 0);
    });
    await p.goto(`${base}mechanics-builder/`);
    await p.waitForFunction(
      () => typeof Mutual !== "undefined" && typeof Scope !== "undefined"
    );
    // beams are reckoned by the level of the atoms, which comes later than the sheet
    await p.evaluate(() => window.levelSB?.(true));
    await p.waitForFunction(() => levelsNow()?.beam?.o0);
    await p.evaluate(() => {
      window.fresh = (at = [-6, 6, -4, 4]) => {
        clearAll();
        fitBounds(at);
        playing = false;
        speed = 1e-3; // a circuit may take the time it needs, however busy this computer is
      };
      /** seconds of the sheet's time, a picture at a time, as the page itself goes on */
      window.go = (s) => {
        for (let i = 0; i < Math.round(s * 60); i++) {
          const dt = 1 / 60,
            n = Math.ceil(dt * 960);
          for (let k = 0; k < n; k++) {
            if (ckt.board) stepCircuit(dt / n);
            if (N.n) {
              const r = P.rk4(q, w, dt / n);
              Win += r[0];
              Wloss += r[1];
            }
          }
          t += dt;
          stepTaps(dt);
          Room.step(dt);
        }
      };
    });

    // ---------------------------------------------------------------- a coil and what is magnetic
    const swing = await p.evaluate(() => {
      fresh();
      const a = addPart("anchor", { props: { x: 0, y: 1 } }),
        r = addPart("rod", {
          parent: a.id,
          props: { l: 1, m: 1 },
          mat: "ndfeb",
        });
      state[`${r.id}:th`] = { q: 0.6, w: 0 };
      rebuild();
      const k = addComp("coil", 0, -0.25, {
          N: 2000,
          l: 20,
          d: 10,
          w: 1,
          core: "Fe",
        }),
        R = addComp("resistor", 1.5, -0.25, { R: 1 });
      k.r = R.r = 1;
      addWire([k, 0], [R, 0]);
      addWire([k, 1], [R, 1]);
      editedCircuit();
      rewire();
      ckt.board.meters = true;
      const E0 = energyNow();
      go(3);
      const S = ckt.at.get(k.id).S,
        held = 0.5 * ckt.at.get(k.id).props.L * S.y ** 2;
      return { lost: E0 - energyNow(), heat: ckt.board.W[1] + held };
    });
    is(
      "a magnet swings over a closed coil: it loses, J",
      swing.lost,
      1.7,
      0.05
    );
    is("  the wire's heat, J", swing.heat, swing.lost, 0.003);
    const same = await p.evaluate(() => {
      // λ from either side: push for an ampere against volts for a speed, coordinate by coordinate
      fresh();
      const a = addPart("anchor", { props: { x: 0.3, y: 1 } }),
        r = addPart("rod", {
          parent: a.id,
          props: { l: 1, m: 1 },
          mat: "ndfeb",
        }),
        k = addComp("coil", 0, -0.25, { N: 500 }),
        e = addComp("battery", 0, -1.5, { eps: 9 });
      state[`${r.id}:th`] = { q: 0.4, w: 0.7 };
      rebuild();
      addWire([k, 0], [e, 0]);
      addWire([k, 1], [e, 1]);
      editedCircuit();
      rewire();
      const felt = CoilFields.pull();
      const S = ckt.at.get(k.id).S,
        volts = S.emf;
      S.bar = 1;
      P.ext.f.fill(0);
      CoilFields.push(felt);
      return { volts, watts: P.ext.f.reduce((s, f, i) => s + f * w[i], 0) };
    });
    is(
      "volts for its speed = watts for an ampere",
      same.volts,
      same.watts,
      1e-9
    );
    const iron = await p.evaluate(() => {
      const out = [];
      for (const V of [0, 24, -24]) {
        fresh();
        const a = addPart("anchor", { props: { x: 0, y: 1.5 } });
        addPart("rod", { parent: a.id, props: { l: 1.5, m: 0.5 }, mat: "Fe" });
        rebuild();
        const k = addComp("coil", 0.45, 0, {
            N: 2000,
            l: 20,
            d: 10,
            w: 2,
            core: "Fe",
          }),
          e = addComp("battery", 0.5, -1, { eps: V });
        addWire([k, 0], [e, 0]);
        addWire([k, 1], [e, 1]);
        editedCircuit();
        rewire();
        go(0.5);
        out.push(posOf(parts[1].id)[0]);
      }
      return out;
    });
    is("iron by a coil without current stays, m", iron[0], 0, 1e-9);
    is("  with current it is drawn to it", +(iron[1] > 1e-4), 1);
    is("  whichever way the current goes, m", iron[2], iron[1], 1e-6);

    // ---------------------------------------------------------------- benches
    const lev = await p.evaluate(() => {
      const out = {};
      fresh();
      const c = addComp("levsuper", 0, 0, {});
      rewire();
      editedCircuit();
      go(0.2);
      const b = addPart("ball", { mat: "ndfeb", props: { R: 0.3 } });
      weigh(b);
      state[`${b.id}:x`] = { q: 1.5, w: 0 };
      state[`${b.id}:y`] = { q: 0.8, w: 0 };
      rebuild();
      Mutual.step(0);
      const W = levs.get(c.id).W,
        F1 = [0, 0, 0],
        F0 = [0, 0, 0];
      F1.splice(0, 3, ...W.force());
      const o = W.outer;
      W.outer = null;
      F0.splice(0, 3, ...W.force());
      W.outer = o;
      out.on = [F1[0] - F0[0], F1[2] - F0[2]];
      // the ball feels the magnet alone, without what the superconductor answers: equal and opposite
      const m = [W.m * W.s[6], W.m * W.s[8]],
        M = P.moments(q)[0],
        f = (x, y) => {
          const v = Fields.sum({ magnets: [{ r: [0, 0], m }] }, x, y);
          return M.m[0] * v[2] + M.m[1] * v[3];
        },
        h = 1e-3;
      out.back = [
        (f(M.r[0] + h, M.r[1]) - f(M.r[0] - h, M.r[1])) / 2 / h,
        (f(M.r[0], M.r[1] + h) - f(M.r[0], M.r[1] - h)) / 2 / h,
      ];
      fresh();
      const d = addComp("levsuper", 0, 0, {});
      rewire();
      editedCircuit();
      go(4);
      out.floats = levs.get(d.id).W.s[2];
      addPart("bfield", { props: { Bz: 50 } });
      rebuild();
      go(1);
      out.falls = levs.get(d.id).W.s[2];
      return out;
    });
    is(
      "a floating magnet is pulled by a ball that is one, N",
      lev.on[0],
      -lev.back[0],
      1e-3
    );
    is("  and up or down", lev.on[1], -lev.back[1], 1e-3);
    is("  it floats over a superconductor, m", lev.floats, 0.0114, 0.1);
    is("  50 T end that: it lies on it", +(lev.falls < 0.9 * lev.floats), 1);

    // ---------------------------------------------------------------- the chamber
    await p.evaluate(() => fresh());
    await p.evaluate(() => {
      addComp("vacuum", 0, 0, {});
      rewire();
      editedCircuit();
      window.levelSB?.(true);
    });
    await p.waitForFunction(() => Vacuum.of(ckt.comps[0]));
    const beam = await p.evaluate(() => {
      const out = {},
        c = ckt.comps[0],
        run = Vacuum.of(c);
      run.things.push(
        {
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
        },
        {
          k: "screen",
          x1: 0.15,
          y1: -0.12,
          x2: 0.15,
          y2: 0.12,
          hits: [],
          gap: 0.01,
          n: 0,
          big: 0,
        }
      );
      Vacuum.kept(c, run);
      const y = () => {
        run.parts = [];
        run.things[1].hits.length = 0;
        go(2);
        const h = run.things[1].hits.slice(-10).map((x) => x[0]);
        return h.length ? h.reduce((a, b) => a + b) / h.length - 0.12 : NaN;
      };
      out.alone = y();
      out.watts = run.watts;
      out.warm = run.T - 293.15;
      const a = addPart("anchor", { props: { x: 0, y: c.y + 3.6 } });
      addPart("charge", { parent: a.id, props: { q: 2e-7 } });
      rebuild();
      out.steel = y();
      for (const w of Vacuum.wallsOf(c)) w.props.mat = "glass";
      out.glass = y();
      for (const w of Vacuum.wallsOf(c)) w.props.mat = "steel";
      addPart("bfield", { props: { Bz: 2e-4 } });
      rebuild();
      out.coil = y();
      parts.at(-1).props.Bz = 0;
      rebuild();
      c.props.open = true;
      go(3);
      run.things[1].hits.length = 0;
      go(1);
      out.air = run.things[1].hits.length;
      out.P = run.P;
      c.props.open = false;
      run.things[0].I = 10;
      run.things[0].KE = 1e6;
      go(4);
      out.hole = +!!run.hole;
      return out;
    });
    is("a beam alone lands in the middle, m", beam.alone, 0, 1e-5);
    is("  1 mA of 1 keV electrons bring, W", beam.watts, 1, 0.1);
    is("  and warm the wall", +(beam.warm > 5e-5), 1);
    is("a charge outside does nothing through steel, m", beam.steel, 0, 1e-5);
    {
      // y = q E x² / (2 p v), E = kQ/r² over a chamber small beside r
      const e = 1.602176634e-19,
        m = 9.1093837e-31,
        c = 299792458,
        g = 1 + (1e3 * e) / (m * c * c),
        v = c * Math.sqrt(1 - 1 / (g * g)),
        E = (8.9875517923e9 * 2e-7) / 3.6 ** 2,
        r = (g * m * v) / (e * 2e-4);
      is(
        "  through glass it bends it, m",
        beam.glass,
        (e * E * 0.09) / (2 * g * m * v * v),
        0.02
      );
      is(
        "a coil of 0.2 mT bends it on a circle, m",
        beam.coil,
        r - Math.sqrt(r * r - 0.09),
        0.01
      );
    }
    is("open to the room, Pa", beam.P, 101325, 0.01);
    is("  nothing comes through", beam.air, 0);
    is("10 MW melt the wall", beam.hole, 1);
    await shot("melted");

    const light = await p.evaluate(async () => {
      const out = [],
        c = ckt.comps[0],
        run = Vacuum.of(c);
      run.things = [];
      Vacuum.kept(c, run);
      addComp("laser", -6, 0, { Lc: 1e-6 });
      const d = addComp("photodiode", 6, 0, {});
      rewire();
      editedCircuit();
      const see = async () => {
        await new Promise((r) => setTimeout(r, 400));
        out.push(circuitEnv.photons(d));
      };
      for (const w of Vacuum.wallsOf(c)) w.props.mat = "steel";
      await see();
      for (const w of Vacuum.wallsOf(c)) w.props.mat = "glass";
      await see();
      for (const w of Vacuum.wallsOf(c)) w.x += 40;
      await see();
      return out;
    });
    is("laser light through steel, photons/s", light[0], 0);
    // four faces of BK7, each throws back R = ((n − 1)/(n + 1))²; with all that goes to and fro (1 − R)/(1 + 3R)
    is(
      "  through two panes of glass, of all",
      light[1] / light[2],
      0.8515,
      0.01
    );

    // ---------------------------------------------------------------- with the hand
    const chosen = await p.evaluate(() => {
      fresh();
      const s = addComp("levsuper", 0, 0, {});
      ckt.sel = new Set([s.id]);
      place("ball", { x: 2, y: 2 });
      const n = ckt.sel.size;
      place("charge", { x: -2, y: 2 });
      document.activeElement?.blur();
      return n;
    });
    is("a part that is put down is the only one chosen", chosen, 0);
    await p.evaluate(
      () => (selected = parts.find((x) => x.type === "charge").id)
    );
    await p.click("#find");
    await wait(200);
    is(
      "with a charge chosen the search still says what was used lately",
      await p.evaluate(() => +!document.getElementById("gallery").hidden),
      1
    );
  } finally {
    await b.close();
  }
  console.log(`${ok} right, ${bad} wrong`);
  process.exitCode = bad ? 1 : 0;
})();
