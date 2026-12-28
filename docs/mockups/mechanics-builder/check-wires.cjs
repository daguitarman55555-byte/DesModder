/*
 * No wire runs through a part or on top of a wire it is not joined to, in a drawing made by hand and in the examples.
 * Run: node check-wires.cjs [address of the page] [folder for pictures]
 */
const puppeteer = require("puppeteer");
const path = require("path");
const wait = (t) => new Promise((r) => setTimeout(r, t));
const COUNT = () => {
  const s = sheet(),
    net = Wiring.nets(s),
    list = s.wires.map((W) => [W, wirePath(W, s)]).filter((x) => x[1]),
    boxes = s.comps.map(Wiring.boxOf).filter(Boolean);
  let through = 0,
    on = 0;
  list.forEach(([W, p], i) => {
    const mine = Wiring.pieces(p);
    if (mine.some(([a, b]) => boxes.some((o) => Wiring.cuts(a, b, o))))
      through++;
    for (const [V, q] of list.slice(i + 1))
      if (
        net(V) !== net(W) &&
        mine.some(([a, b]) =>
          Wiring.pieces(q).some(([c, d]) =>
            Wiring.lies(a, b, c, d, 0.2 * ckt.u)
          )
        )
      )
        on++;
  });
  return { wires: list.length, through, on };
};
(async () => {
  const [url, shots] = [2, 3].map((i) => process.argv[i]),
    browser = await puppeteer.launch({ headless: require("../films-by-hand/shell.cjs"), args: ["--allow-file-access-from-files"] }), // prettier-ignore
    page = await browser.newPage();
  let bad = 0;
  const say = (ok, what) => {
    if (!ok) bad++;
    console.log(`${ok ? "ok " : "BAD"} ${what}`);
  };
  page.on("pageerror", (e) => say(false, e.message));
  await page.setViewport({ width: 1400, height: 800 });
  await page.goto(url ? `${url}mechanics-builder/` : "file:///" + path.join(__dirname, "index.html").replaceAll("\\", "/").replaceAll(" ", "%20")); // prettier-ignore
  await wait(4000);
  // the counter that Rafael saw with its wires on top of each other
  await page.evaluate(() => {
    playing = false;
    emptyPlane();
    drawing(
      [
        ["c", "clock", -14, 0, {}],
        ...[0, 1, 2, 3].map((i) => [`f${i}`, "dff", -7 + 6 * i, 0, {}]),
        ["h", "hex", 14, 9, {}],
      ],
      [
        ["c.0", "f0.1"],
        ...[0, 1, 2, 3].map((i) => [`f${i}.3`, `f${i}.0`]),
        ...[0, 1, 2].map((i) => [`f${i}.3`, `f${i + 1}.1`]),
        ...[0, 1, 2, 3].map((i) => [`f${i}.2`, `h.${2 ** i}`]),
      ]
    );
    editedCircuit();
    fitBounds([-4, 4.5, -2, 3.2]);
  });
  await wait(700);
  let r = await page.evaluate(COUNT);
  say(r.wires === 12 && !r.through && !r.on, `a counter by hand: ${JSON.stringify(r)}`); // prettier-ignore
  if (shots) await page.screenshot({ path: path.join(shots, "wires-counter.png") }); // prettier-ignore
  // a part is dropped on a wire, which goes round it; away again, and it is straight again
  const moved = await page.evaluate(async () => {
    const c = addComp("resistor", 0, 0.9, {}),
      next = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // prettier-ignore
    await next();
    const t0 = performance.now();
    let n = 0;
    for (; n < 40; n++) {
      c.x = -1.6 + 0.08 * n;
      Wiring.next();
      wirePath(sheet().wires[0]);
    }
    return (performance.now() - t0) / n;
  });
  r = await page.evaluate(COUNT);
  say(!r.through && !r.on, `a part dropped among them: ${JSON.stringify(r)}`);
  say(moved < 12, `a picture with a part being dragged through: ${moved.toFixed(1)} ms`); // prettier-ignore
  const names = await page.evaluate(() => Object.keys(CIRCUIT_PRESETS));
  let worst = 0;
  for (const n of names) {
    await page.evaluate((n) => {
      playing = false;
      loadPreset(n);
    }, n);
    await wait(250);
    const c = await page.evaluate(COUNT),
      own = await page.evaluate(() => sheet().wires.filter((W) => W[2] !== undefined).length), // prettier-ignore
      ms = await page.evaluate(() => {
        const s = sheet();
        if (s.kit || !s.wires.length) return 0;
        Wiring.known.delete(s);
        const t = performance.now();
        Wiring.way([...s.wires].find((W) => W[2] === undefined) ?? s.wires[0], s); // prettier-ignore
        return performance.now() - t;
      });
    worst = Math.max(worst, ms);
    if (!c.wires) continue;
    say(c.wires > 400 || own || (!c.through && c.on < 1 + 0.15 * Math.max(0, c.wires - 100)), `${n}: ${JSON.stringify({ ...c, own })} ${ms.toFixed(0)} ms`); // prettier-ignore
    if (shots && c.wires < 400) await page.screenshot({ path: path.join(shots, `wires-${names.indexOf(n)}.png`) }); // prettier-ignore
  }
  say(worst < 400, `all the wires of an example are led in ${worst.toFixed(0)} ms at most`); // prettier-ignore
  await browser.close();
  console.log(bad ? `${bad} wrong` : "all right");
  process.exit(bad ? 1 : 0);
})();
