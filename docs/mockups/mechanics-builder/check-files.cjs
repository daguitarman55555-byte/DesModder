// Files: every example is saved and must be found whole, and must come back with the same numbers;
// then one is damaged in each way that is looked for, and must be refused with what was on the
// sheet left as it is.
//   node docs/mockups/mechanics-builder/check-files.cjs http://localhost:8766/
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/";
(async () => {
  const b = await puppeteer.launch({
      headless: true,
      protocolTimeout: 3e5,
      args: ["--use-angle=d3d11"],
      defaultViewport: { width: 1280, height: 800 },
    }),
    p = await b.newPage();
  let ok = 0,
    bad = 0;
  const is = (name, right, saw = "") => {
    if (right) ok++;
    else {
      bad++;
      console.log("BAD", name, saw);
    }
  };
  p.on("pageerror", (e) => is("the page: " + e.message, false));
  await p.goto(`${base}mechanics-builder/`);
  await p.waitForFunction(
    () => typeof PRESETS !== "undefined" && typeof Ribbon !== "undefined"
  );
  const names = await p.evaluate(() => Object.keys(PRESETS));
  for (const n of names) {
    const [no, same] = await p.evaluate((n) => {
      loadPreset(n);
      playing = false;
      const d = JSON.parse(JSON.stringify(Ease.whole())),
        no = Ease.wrong(d);
      Ease.open(d);
      const again = JSON.parse(JSON.stringify(Ease.whole()));
      return [no, d.parts === again.parts && d.state === again.state];
    }, n);
    is(`${n} is whole`, !no, no);
    is(`${n} comes back the same`, same);
  }
  // what was on the sheet, and ran, leaves nothing of itself in what is opened
  for (const [n, after] of [
    ["Triple pendulum", "Computer that runs a hoist"],
    ["Computer that runs a hoist", "Computer that runs a hoist"],
    ["Four ways to make power", "Four ways to make power"],
    ["Triple pendulum", "Triple pendulum"],
  ]) {
    const r = await p.evaluate(
      async (n, after) => {
        loadPreset(n);
        playing = false;
        const d = JSON.parse(JSON.stringify(Ease.whole()));
        loadPreset(after);
        playing = true;
        await new Promise((r) => setTimeout(r, 1500));
        const ran = t;
        playing = false;
        Ease.open(JSON.parse(JSON.stringify(d)));
        return [Ease.whole().state === d.state, ran > 0.1];
      },
      n,
      after
    );
    is(
      `${n}, opened while ${after} ran, starts as it was saved`,
      r[0] && r[1],
      r
    );
  }
  const harm = {
    "a pin that is not there": (c) => (c.wires[0][0][1] = 9),
    "a pin that is half": (c) => (c.wires[0][0][1] = 0.5),
    "a pin below zero": (c) => (c.wires[0][1][1] = -1),
    "a wire to nothing": (c) => (c.wires[0][0][0] = "nobody"),
    "one name twice": (c) => (c.comps[1].id = c.comps[0].id),
    "a value that is text": (c) =>
      (c.comps.find((q) => q.type === "resistor").props.R = "many"),
    "a place that is not a number": (c) => (c.comps[0].x = null),
    "an unknown part": (c) => (c.comps[0].type = "wormhole"),
  };
  for (const [name, f] of Object.entries(harm)) {
    const no = await p.evaluate((f) => {
      loadPreset("An oscilloscope on a filter");
      const d = JSON.parse(JSON.stringify(Ease.whole())),
        c = JSON.parse(d.ckt);
      (0, eval)(`(${f})`)(c);
      d.ckt = JSON.stringify(c);
      return Ease.wrong(d);
    }, f.toString());
    is(`${name} is refused`, !!no);
    if (no) console.log(`${name}: ${no}`);
  }
  const ring = await p.evaluate(() => {
    loadPreset("Triple pendulum");
    const d = JSON.parse(JSON.stringify(Ease.whole())),
      ps = JSON.parse(d.parts),
      rods = ps.filter((q) => q.type === "rod");
    rods[0].parent = rods.at(-1).id;
    d.parts = JSON.stringify(ps);
    return Ease.wrong(d);
  });
  is("a ring of parts is refused", /ring/.test(ring), ring);
  await b.close();
  console.log(`${ok} right, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
