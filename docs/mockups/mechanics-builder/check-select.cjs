// Choosing, moving, editing, copying and deleting many things with a real mouse and real keys, and
// the equations of what is chosen: as LaTeX, and as rows that Desmos itself works out.
//   node docs/mockups/mechanics-builder/check-select.cjs http://localhost:8766/ [folder for pictures]
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/",
  pics = process.argv[3];
let ok = 0,
  bad = 0;
const is = (name, seen, answer) => {
  const right = JSON.stringify(seen) === JSON.stringify(answer);
  right ? ok++ : bad++;
  console.log(
    right ? "ok " : "BAD",
    name,
    right ? "" : `${JSON.stringify(seen)}, not ${JSON.stringify(answer)}`
  );
};
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    defaultViewport: { width: 1280, height: 900 },
  });
  await b
    .defaultBrowserContext()
    .overridePermissions(new URL(base).origin, [
      "clipboard-read",
      "clipboard-write",
    ]);
  const p = await b.newPage();
  p.on("pageerror", (e) => is(e.message, 1, 0));
  await p.goto(`${base}mechanics-builder/`);
  await p.waitForFunction(
    () => typeof Eqs !== "undefined" && typeof Many !== "undefined"
  );
  const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms)),
    shot = (n) => pics && p.screenshot({ path: `${pics}/select-${n}.png` }),
    /** a place on the sheet, in points on the screen */
    px = (x, y) =>
      p.evaluate(
        (x, y) => {
          const r = calcHost.getBoundingClientRect(),
            o = calc.mathToPixels({ x, y });
          return [r.left + o.x, r.top + o.y];
        },
        x,
        y
      ),
    drag = async (from, to, middle) => {
      await p.mouse.move(...(await px(...from)));
      await p.mouse.down();
      await p.mouse.move(
        ...(await px((from[0] + to[0]) / 2, (from[1] + to[1]) / 2)),
        { steps: 4 }
      );
      await p.mouse.move(...(await px(...to)), { steps: 4 });
      if (middle) await middle();
      await p.mouse.up();
      await wait();
    },
    click = async (at, shift) => {
      if (shift) await p.keyboard.down("Shift");
      await p.mouse.click(...(await px(...at)));
      if (shift) await p.keyboard.up("Shift");
      await wait();
    },
    ctrl = async (k) => {
      await p.keyboard.down("Control");
      await p.keyboard.press(k);
      await p.keyboard.up("Control");
      await wait();
    },
    now = () =>
      p.evaluate(() => ({
        machines: Many.machines().length,
        comps: Many.comps().length,
        parts: parts.length,
        all: ckt.comps.length,
      })),
    places = () =>
      p.evaluate(() => [
        ...parts.map((x) => posOf(x.id)),
        ...ckt.comps.map((c) => [c.x, c.y]),
      ]);

  // two pendulums and two resistors joined by a wire
  await p.evaluate(() => {
    loadPreset("Triple pendulum");
    clearAll();
    playing = false;
    for (const x of [-2, 0]) {
      const a = addPart("anchor", { props: { x, y: 3 } }),
        r = addPart("rod", { parent: a.id, props: { l: 1, m: 1 } });
      state[`${r.id}:th`] = { q: 0.3, w: 0 };
    }
    rebuild();
    const [a, b] = [2, 5].map((x) => addComp("resistor", x, 2, { R: 10 }));
    addWire([a, 1], [b, 0]);
    rewire();
    fitBounds([-5, 7, -1, 5]);
    Many.none();
    renderPanel();
  });
  await wait(500);

  await p.keyboard.down("Shift");
  await drag([-3, 4], [6.2, 1], () => shot("box"));
  await p.keyboard.up("Shift");
  is("a box with Shift takes both pendulums and both resistors", await now(), {
    machines: 4,
    comps: 2,
    parts: 4,
    all: 2,
  });
  await shot("many");

  // all of them follow one that is dragged
  const was = await places(),
    bob = was[1];
  await drag(bob, [bob[0] + 0.5, bob[1] - 1]);
  const got = await places();
  is(
    "one is dragged and all go the same way",
    got.map((r, i) => [0, 1].map((k) => +(r[k] - was[i][k]).toFixed(1))),
    was.map(() => [0.5, -1])
  );
  is("  and stay chosen", (await now()).machines + (await now()).comps, 6);
  const from = got[4];
  await drag(from, [from[0], from[1] + 1]);
  is(
    "  dragged by a resistor too",
    (await places()).map((r, i) => +(r[1] - got[i][1]).toFixed(1)),
    was.map(() => 1)
  );

  // one value for all
  const type = async (label, v) => {
    const h = await p.evaluateHandle(
      (label) =>
        [...document.querySelectorAll("#panel table.props tr")]
          .find((r) => r.cells[0].textContent.startsWith(label))
          .querySelector("input"),
      label
    );
    await h.click({ clickCount: 3 });
    await h.type(String(v));
    await p.keyboard.press("Enter");
    await wait();
  };
  await type("bob mass", 2.5);
  await type("resistance", 47);
  is(
    "a mass and a resistance are typed for all",
    await p.evaluate(() => [
      ...parts.filter((x) => x.type === "rod").map((x) => x.props.m),
      ...ckt.comps.map((c) => c.props.R),
    ]),
    [2.5, 2.5, 47, 47]
  );

  await p.evaluate(() => document.activeElement.blur());
  await ctrl("d");
  is("Ctrl+D puts a second set beside it", await now(), {
    machines: 4,
    comps: 2,
    parts: 8,
    all: 4,
  });
  is("  its wire too", await p.evaluate(() => ckt.wires.length), 2);
  await p.keyboard.press("Delete");
  await wait();
  is("Delete takes away what is chosen", await now(), {
    machines: 0,
    comps: 0,
    parts: 4,
    all: 2,
  });
  await ctrl("z");
  is(
    "  and Undo brings it back",
    (({ parts, all }) => [parts, all])(await now()),
    [8, 4]
  );
  await ctrl("a");
  await ctrl("x");
  is("Ctrl+A and Ctrl+X empty the sheet", await now(), {
    machines: 0,
    comps: 0,
    parts: 0,
    all: 0,
  });
  await p.mouse.move(...(await px(1, 2)));
  await ctrl("v");
  is(
    "  and Ctrl+V puts all of it back",
    (({ parts, all }) => [parts, all])(await now()),
    [8, 4]
  );

  // the box as a tool, and the equations of what it takes
  await p.evaluate(() => {
    loadPreset("Coupled carts with pendulums");
    playing = false;
  });
  await wait(500);
  await p.keyboard.press("s");
  const [c1, c2, s1, , , r1, r2] = await p.evaluate(() =>
    parts.map((x) => posOf(x.id) ?? [0, 0])
  );
  void s1;
  await drag([c1[0] - 1.4, c1[1] + 0.9], [r1[0] + 0.3, r1[1] - 0.4]);
  is(
    "S, then a box: the first cart and its pendulum",
    (await now()).machines,
    2
  );
  await p.keyboard.press("s");
  await p.keyboard.press("e");
  await wait(400);
  await shot("equations");
  const shown = () =>
    p.evaluate(() => Eqs.view().own.map((i) => Eqs.view().S.coords[i].q));
  is("E: their equations only", await shown(), ["x_{1}", "\\theta_{6}"]);
  await click(r2, true);
  is("  Shift+click adds the other pendulum", await shown(), [
    "x_{1}",
    "\\theta_{6}",
    "\\theta_{7}",
  ]);
  await click(r2);
  is("  a click leaves only that one", await shown(), ["\\theta_{7}"]);
  const press = (text) =>
    p.evaluate(
      (text) =>
        [...document.querySelectorAll(".eqbar button")]
          .find((x) => x.textContent === text)
          .click(),
      text
    );
  await press("Copy as LaTeX");
  await wait();
  const read = () => p.evaluate(() => navigator.clipboard.readText());
  is(
    "it is copied as LaTeX",
    await read(),
    "l_{7}m_{7}\\ddot{x}_{2}\\cos \\theta_{7}+l_{7}^{2}m_{7}\\ddot{\\theta}_{7}+gl_{7}m_{7}\\sin \\theta_{7}=0"
  );
  await press("On their own");
  await wait();
  is(
    "  on its own the cart is gone from it, and it keeps its number",
    await p.evaluate(() => Eqs.latex(Eqs.view())),
    "l_{7}^{2}m_{7}\\ddot{\\theta}_{7}+gl_{7}m_{7}\\sin \\theta_{7}=0"
  );
  await p.keyboard.press("Escape");
  await wait();
  is("Escape lets go", (await now()).machines, 0);
  void c2;

  // the rows for Desmos: does it find the accelerations that the engine finds?
  for (const name of [
    "Pendulum on a sprung cart",
    "Motor-driven crane (sheet 2)",
    "Atwood machine with a pendulum (sheet 1)",
    "Triple pendulum",
  ]) {
    const off = await p.evaluate(async (name) => {
      loadPreset(name);
      playing = false;
      for (let i = 0; i < w.length; i++) w[i] = 0.3 * Math.sin(i + 1);
      const R = Eqs.rows(Eqs.view()),
        host = document.createElement("div");
      host.style.cssText =
        "width:600px;height:400px;position:absolute;left:-2000px";
      document.body.append(host);
      const D = Desmos.GraphingCalculator(host, { actions: true });
      D.setExpressions(R.list.map((latex, i) => ({ id: `r${i}`, latex })));
      const done = () => R.list.every((_, i) => D.expressionAnalysis[`r${i}`]);
      for (let k = 0; k < 100 && !done(); k++)
        await new Promise((r) => setTimeout(r, 25));
      const z = new Float64Array(sys.coords.length);
      P.accel(q, w, z);
      const off = sys.coords.map((c, i) => {
        const k = R.list.findIndex((s) => s.startsWith(`${R.names.get(c.z)}=`));
        return Math.abs(D.expressionAnalysis[`r${k}`].evaluation?.value - z[i]);
      });
      const wrong = Object.values(D.expressionAnalysis).filter(
        (a) => a.isError
      ).length;
      D.destroy();
      host.remove();
      return Math.max(...off) + wrong;
    }, name);
    is(`${name}: Desmos and the engine agree`, off < 1e-9, true);
    if (!(off < 1e-9)) console.log("    off by", off);
  }
  await b.close();
  console.log(`${ok} right, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
