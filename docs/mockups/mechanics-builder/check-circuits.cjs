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
    });
    await wait(900);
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
    for (const name of [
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
          said: CircuitEqs.answers().length,
        };
      }, name);
      is(`${name}: real numbers`, r.real);
      is("  no swing is called too quick", !r.quick.length, r.quick);
      is("  its time constants are written", r.said > 0);
    }
  } finally {
    await b.close();
  }
  console.log(`${ok} right, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
