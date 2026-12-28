// Circuits on the page, with a real mouse: a part let go on a wire goes into it, a short circuit is
// told, and every circuit example runs without a number that is none.
//   node docs/mockups/mechanics-builder/check-circuits.cjs http://localhost:8766/
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/";
let ok = 0,
  bad = 0;
const is = (name, right, ...seen) => {
  if (right) ok++;
  else bad++;
  console.log(right ? "ok " : "BAD", name, ...(right ? [] : seen));
};
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    defaultViewport: { width: 1500, height: 900 },
  });
  try {
    const p = await b.newPage(),
      wait = (ms) => new Promise((r) => setTimeout(r, ms));
    p.on("pageerror", (e) => is("no error", false, e.message));
    await p.goto(`${base}mechanics-builder/`);
    await p.waitForFunction(() => typeof CircuitNotes !== "undefined");
    await wait(800);
    const at = (x, y) =>
        p.evaluate(
          (x, y) => {
            const r = calcHost.getBoundingClientRect(),
              q = toPx(x, y);
            return [r.left + q[0], r.top + q[1]];
          },
          x,
          y
        ),
      drop = async (type, x, y) => {
        const [X, Y] = await at(x, y);
        await p.evaluate(
          (type, X, Y) => {
            const dt = new DataTransfer();
            dt.setData("text/plain", type);
            for (const k of ["dragover", "drop"])
              document.elementFromPoint(X, Y).dispatchEvent(
                new DragEvent(k, {
                  bubbles: true,
                  cancelable: true,
                  clientX: X,
                  clientY: Y,
                  dataTransfer: dt,
                })
              );
          },
          type,
          X,
          Y
        );
        await wait(150);
      },
      notes = () => p.evaluate(() => CircuitNotes.lines().join("\n"));
    await p.evaluate(() => {
      emptyPlane();
      const dot = (x, y) => addComp("label", x, y, { name: "" }),
        s = addComp("battery", 0, 0),
        c = [dot(-3, 0), dot(-3, 3), dot(3, 3), dot(3, 0)];
      addWire([s, 0], [c[0], 0]);
      for (let i = 1; i < 4; i++) addWire([c[i - 1], 0], [c[i], 0]);
      addWire([c[3], 0], [s, 1]);
      rewire();
      playing = true;
      syncPlay();
      window.t0 = ckt.board.t;
    });
    // by the circuit's own clock: a busy machine shows less of it in the same time
    await p.waitForFunction(() => ckt.board.t - t0 > 0.5, { timeout: 20000 });
    is(
      "a battery on a bare wire: 45 A is told",
      /short circuit: 45 A/.test(await notes()),
      await notes()
    );
    await drop("c:resistor", 0.4, 3.08);
    await wait(500);
    const r = await p.evaluate(() => {
      const c = ckt.comps.find((c) => c.type === "resistor");
      return [ckt.wires.length, Math.abs(ckt.board.current(ckt.at.get(c.id)))];
    });
    is("a resistor let go on the wire goes into it", r[0] === 6, r);
    is("  and takes 9/10.2 A", Math.abs(r[1] - 9 / 10.2) < 1e-6, r);
    is(
      "  and the short is over",
      !/short circuit/.test(await notes()),
      await notes()
    );
    is(
      "  the books are kept",
      /J from the sources = .*J heat/.test(await notes()),
      await notes()
    );
    // a loose capacitor, taken with the mouse to the upright wire on the left
    await drop("c:capacitor", -5, 1.5);
    await wait(700);
    const [x0, y0] = await at(-5, 1.5),
      [x1, y1] = await at(-3.05, 1.6);
    await p.mouse.move(x0, y0);
    await p.mouse.down();
    await p.mouse.move(x0 + 20, y0, { steps: 4 });
    await p.mouse.move(x1, y1, { steps: 8 });
    await p.mouse.up();
    await wait(4000);
    const c = await p.evaluate(() => {
      const c = ckt.comps.find((c) => c.type === "capacitor");
      return [c.r % 2, c.x, Math.abs(ckt.board.v(ckt.at.get(c.id)))];
    });
    is(
      "a capacitor moved onto an upright wire turns into it",
      c[0] === 1 && c[1] === -3,
      c
    );
    is("  and fills to 9 V, with RC = 0.5 s", Math.abs(c[2] - 9) < 0.05, c);
    await p.evaluate(() => undoCircuit());
    const u = await p.evaluate(() => [
      ckt.wires.length,
      ckt.comps.find((c) => c.type === "capacitor")?.x,
    ]);
    is("  one undo takes it out again", u[0] === 6 && u[1] === -5, u);
    // away from a wire nothing is joined
    await drop("c:lamp", 0, 1.5);
    is(
      "a lamp let go beside the wires stays loose",
      (await p.evaluate(() => ckt.wires.length)) === 6
    );
    // a motor that winds so fast that the rope goes slack keeps its wheel
    const hoist = await p.evaluate(async () => {
      emptyPlane();
      const q = addPart("pulley", {
        props: { x: 0, y: 3, m1: 0.05, m2: 0.05, l1: 20, l2: 20 },
      });
      rebuild();
      const s = addComp("battery", 6, 0, { eps: 3 }),
        x = addComp("motor", 6, 3, { K: 1, R: 0.5, L: 0.001, b: 0.001 });
      x.link = `${q.id}:s`;
      addWire([s, 0], [x, 0]);
      addWire([s, 1], [x, 1]);
      rewire();
      playing = true;
      syncPlay();
      await new Promise((r) => setTimeout(r, 1200));
      const i = sys.coords.findIndex((k) => k.slot === "turn");
      return { slack: i >= 0, om: x.S.om, wheel: i >= 0 ? w[i] : NaN };
    });
    is("a fast motor makes a light hoist's rope slack", hoist.slack, hoist);
    is(
      "  and still turns its wheel, near V/K = 3 rad/s",
      Math.abs(hoist.om - 3) < 0.05 && Math.abs(hoist.wheel - hoist.om) < 0.01,
      hoist
    );
    // a motor inside a chip
    const inner = await p.evaluate(async () => {
      emptyPlane();
      defineChip(
        "Fan",
        ["a", "b"],
        [],
        [["m", "motor", 0, 0, { K: 0.5, R: 1, b: 0 }]],
        [
          ["#a", "m.0"],
          ["#b", "m.1"],
        ]
      );
      const s = addComp("battery", 0, 0, { eps: 3 }),
        c = addComp("chip", 6, 0, { def: ckt.defs.get("Fan") });
      addWire([s, 0], [c, 0]);
      addWire([s, 1], [c, 1]);
      rewire();
      playing = false;
      for (let i = 0; i < 2880 * 3; i++) stepCircuit(1 / 2880);
      return ckt.board.comps.find((x) => x.type === "motor").S.om;
    });
    is(
      "a motor inside a chip turns, at V/K = 6 rad/s",
      Math.abs(inner - 6) < 1e-3,
      inner
    );
    for (const name of [
      "Lightning and sparks",
      "Four ways to make power",
      "A gate made of transistors",
      "Computer that runs a hoist",
      "Heat, current and magnetism",
      "Wind that charges a battery",
      "An oscilloscope on a filter",
    ]) {
      const r = await p.evaluate(async (name) => {
        loadPreset(name);
        playing = true;
        await new Promise((r) => setTimeout(r, 1200));
        const B = ckt.board;
        renderPanel();
        return {
          real: B.V.every(Number.isFinite) && B.W.every(Number.isFinite),
          quick: CircuitNotes.lines().filter((s) => /too quick/.test(s)),
          off: CircuitNotes.lines().filter((s) => /off by/.test(s)),
          said: CircuitEqs.answers().length,
        };
      }, name);
      is(`${name}: real numbers`, r.real);
      is("  no swing is called too quick", !r.quick.length, r.quick);
      is("  its energy adds up", !r.off.length, r.off);
      is("  its time constants are written", r.said > 0);
    }
    // ---------------------------------------------- what circuits do without a wire
    const alone = (build, T) =>
      p.evaluate(
        async (build, T) => {
          emptyPlane();
          const pick = new Function(build)();
          rebuild();
          if (pick.at) Object.assign(state, pick.at);
          rebuild();
          takeSnapshot();
          rewire();
          renderPanel();
          playing = true;
          syncPlay();
          const B = ckt.board,
            t1 = B.t + T,
            peak = {},
            step = B.step;
          // at every step: a look at each picture meets 50 Hz at the same few places, never at its top
          B.step = function (...a) {
            const r = step.apply(this, a);
            for (const [n, id] of Object.entries(pick.see ?? {}))
              peak[n] = Math.max(peak[n] ?? 0, Math.abs(B.v(ckt.at.get(id))));
            return r;
          };
          for (let k = 0; k < 600 && ckt.board.t < t1; k++) {
            await new Promise((r) => setTimeout(r, 20));
            for (const [n, id] of Object.entries(pick.see ?? {}))
              peak[n] = Math.max(
                peak[n] ?? 0,
                Math.abs(ckt.board.v(ckt.at.get(id)))
              );
          }
          playing = false;
          syncPlay();
          return {
            peak,
            told: pick.tell && new Function(`return ${pick.tell}`)(),
            W: ckt.board.W,
            held: ckt.board.stored(),
            Win,
            off: energyNow() - E0 - Win + Wloss,
            pos: pick.look ? posOf(pick.look) : null,
            share: pick.coil && CoilFields.partners(pick.coil),
            modes: CircuitModes.modes(ckt.board)?.list.map((m) => m.re),
            eqs: CircuitEqs.write
              ? JSON.stringify(CircuitEqs.write().parts)
              : "",
            B:
              pick.probe &&
              Fields.offers(...pick.probe).find((o) => o[0] === "B")?.[3](),
          };
        },
        build,
        T
      );
    const two = await alone(
      `const s = addComp("ac", -3, 0, { eps: 10, f: 50, r: 0.1 }, { r: 1 }),
        a = addComp("inductor", 0, 0, { L: 0.5, r: 0.1 }, { r: 1 }),
        c = addComp("inductor", 0, 0, { L: 2, r: 0.1 }, { r: 1 }),
        R = addComp("resistor", 3, 0, { R: 4000 }, { r: 1 });
      addWire([s, 0], [a, 0]); addWire([s, 1], [a, 1]);
      addWire([c, 0], [R, 0]); addWire([c, 1], [R, 1]);
      return { see: { R: R.id }, coil: a.id, probe: [0, 0.5] };`,
      2
    );
    is(
      "two coils on one spot are a transformer: k = 0.98",
      Math.abs(two.share[0][2] - 0.98) < 1e-6,
      two.share
    );
    is(
      "  1:2 in turns makes 2k times the voltage",
      Math.abs(two.peak.R - 19.6) < 0.4,
      two.peak
    );
    is(
      "  its books are kept",
      Math.abs(two.W[0] - two.W[1] - two.W[2] - two.held) < 1e-4 * two.W[0],
      two.W,
      two.held
    );
    is(
      "  both see it in their equations",
      /M_\{L1L2\}\\+dot\{I\}_\{L2\}.*M_\{L1L2\}\\+dot\{I\}_\{L1\}/.test(
        two.eqs
      ),
      two.eqs
    );
    is("  a probe beside them feels their field", two.B > 0, two.B);
    const swing = await alone(
      `const a = addPart("anchor", { props: { x: 0, y: 3 } }),
        m = addPart("elastic", { parent: a.id, props: { m: 2, k: 60 } });
      m.mat = "ndfeb";
      const c = addComp("inductor", 0, 0.4, { L: 0.5, r: 1 }, { r: 1 }),
        R = addComp("resistor", 1.5, 0.4, { R: 5 }, { r: 1 });
      addWire([c, 0], [R, 0]); addWire([c, 1], [R, 1]);
      return { look: m.id, see: { R: R.id }, at: { [m.id + ":th"]: { q: 0.2, w: 0 }, [m.id + ":r"]: { q: 1.6, w: 0 } } };`,
      4
    );
    is(
      "a magnet that swings over a coil drives a current",
      swing.peak.R > 0.02,
      swing.peak
    );
    is(
      "  what the machine loses the circuit gets",
      swing.Win < -1e-4 && Math.abs(swing.Win / swing.W[2] - 1) < 5e-3,
      swing.Win,
      swing.W
    );
    is(
      "  and it becomes heat",
      Math.abs(swing.W[1] + swing.held + swing.W[2]) < 1e-6 * swing.W[1],
      swing.W,
      swing.held
    );
    const iron = await alone(
      `addPart("ground", { props: { x: 0, y: -2 } });
      const d = addPart("ball", { props: { x: 0, y: -1.8, m: 0.2 } });
      d.mat = "Fe";
      const c = addComp("coil", 0, -1.2, { N: 3000, l: 30, d: 20, w: 3, core: "Fe" }, { r: 1 }),
        s = addComp("battery", 3, -1, { eps: 400, r: 0.1 }, { r: 1 });
      addWire([c, 0], [s, 0]); addWire([c, 1], [s, 1]);
      return { look: d.id, see: {} };`,
      1
    );
    is(
      "a coil with a current lifts an iron ball",
      iron.pos[1] > -1.7 && iron.Win > 0.01,
      iron.pos,
      iron.Win
    );
    const dome = await alone(
      `const a = addPart("anchor", { props: { x: 0, y: 3 } }),
        r = addPart("rod", { parent: a.id, props: { l: 1.5, m: 0.02 } });
      addPart("charge", { parent: r.id, props: { q: 2e-6 } });
      addComp("dome", -0.9, 1.4, { Rs: 0.25, I: 5 });
      return { look: r.id, see: {} };`,
      2
    );
    is(
      "a charged dome pushes a charge of its sign away",
      dome.pos[0] > 0.1 && Math.abs(dome.off) < 1e-8,
      dome.pos,
      dome.off
    );
    const heater = await alone(
      `const s = addComp("battery", 0, 2, { eps: 100, r: 0.01 }),
        R = addComp("resistor", 0, -1, { R: 10 });
      addComp("tub", 0, -1, { full: 80 });
      addWire([s, 0], [R, 0]); addWire([s, 1], [R, 1]);
      return { tell: "[(ckt.comps[2].S.T - 293.15) * tubOf(ckt.comps[2]).kg * 4186, Room.temp(0, -1)]" };`,
      3
    );
    is(
      "a resistor under water warms the water, not the air",
      heater.told[0] > 0.6 * heater.W[1] && heater.told[1] < 294,
      heater.told,
      heater.W
    );
    const lit = (more) =>
      alone(
        `ckt.sun = ${more.includes("roof") ? 1000 : 0};
        const L = addComp("lamp", -2, 0, { P: 20, V: 12 }),
          s = addComp("battery", -2, -2, { eps: 12 }),
          D = addComp("ldr", 2, 0);
        addWire([s, 0], [L, 0]); addWire([s, 1], [L, 1]);
        ${more}
        return { tell: "ckt.board.light(ckt.at.get(ckt.comps[2].id))" };`,
        0.8
      );
    // the cloud stands above the edge of the picture: that must not matter
    const storm = await alone(
      `fitBounds([-1, 1, -0.6, 0.6]);
      const c = addComp("cloud", 0, 5, { Q: 20, every: 1 }), s = addComp("spike", 0, 1),
        a = addComp("coil", 0, 0, {}), g = addComp("ground", 0, -1),
        b = addComp("coil", 0.05, 0, {}), R = addComp("resistor", 1, 0, { R: 1 });
      addWire([s, 0], [a, 0]); addWire([a, 1], [g, 0]);
      addWire([b, 0], [R, 0]); addWire([b, 1], [R, 1]);
      return { tell: "[ckt.comps[0].S.hits ?? 0, ckt.at.get(ckt.comps[5].id).S.q]" };`,
      4
    );
    is("lightning strikes, seen or not", storm.told[0] > 0, storm.told);
    const pair = await alone(
      `const s = addComp("ac", 0, 2, {}), a = addComp("coil", 0, 0, {}), b = addComp("coil", 0.2, 0, {}),
        R = addComp("resistor", 2, 0, { R: 5 });
      addWire([s, 0], [a, 0]); addWire([s, 1], [a, 1]);
      addWire([b, 0], [R, 0]); addWire([b, 1], [R, 1]);
      ckt.sel.clear(); ckt.sel.add(a.id);
      return { tell: "(renderPanel(), document.getElementById('panel').textContent)" };`,
      0.5
    );
    is(
      "a chosen coil says what it shares",
      /% of its flux with/.test(pair.told)
    );
    // 1/2 J n^2 v^2 of the motor's own flywheel belongs to the shaft from the first instant, also when
    // the sheet is built anew while it turns, and when it is taken off and put on again
    const spun = await alone(
      `addPart("pulley", {});
      const p = parts.at(-1), m = addComp("motor", 3, 0, { J: 0.05, b: 0 });
      m.link = p.id + ":s";
      state[p.id + ":s"] = { q: 0, w: 3 };
      rebuild();
      saveState();
      swapSystem();
      m.link = "";
      linkMachines();
      m.link = p.id + ":s";
      linkMachines();
      return { tell: "[Math.abs(N.E(q, w, w, N.p) - E0 - Win + Wloss), P.ext.m[0]]" };`,
      0.3
    );
    is(
      "a motor's flywheel is in the books",
      spun.told[0] < 1e-6 && spun.told[1] > 0.01,
      spun.told
    );
    is("a lamp lights a light sensor", (await lit("")).told > 0.01);
    is(
      "  not through a wall",
      (await lit(`addComp("rfloor", 0, 0, { w: 0.2, h: 3 });`)).told === 0
    );
    is(
      "the sun does not shine through a roof",
      (await lit(`addComp("rfloor", 2, 1.5, { w: 2, h: 0.2 }); // roof`)).told <
        1
    );
    is(
      "a flame lights it too",
      (await lit(`addComp("burner", 2, -1, { P: 500 });`)).told > 0.1
    );
  } finally {
    await b.close();
  }
  console.log(`${ok} right, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
