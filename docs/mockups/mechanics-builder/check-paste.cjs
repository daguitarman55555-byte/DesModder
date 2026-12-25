// What is pasted lies clear of everything that was there: machines, circuits and both at once.
//   node docs/mockups/mechanics-builder/check-paste.cjs http://localhost:8766/
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/";
let ok = 0,
  bad = 0;
const is = (name, right, seen) => {
  right ? ok++ : bad++;
  console.log(right ? "ok " : "BAD", name, right ? "" : JSON.stringify(seen));
};
(async () => {
  const b = await puppeteer.launch({ headless: true });
  const p = await b.newPage();
  p.on("pageerror", (e) => is(e.message, false));
  await p.goto(base + "mechanics-builder/");
  await p.waitForFunction(
    () => typeof Ease !== "undefined" && typeof Arrange !== "undefined"
  );
  const seen = await p.evaluate(async () => {
    const out = {},
      wait = () => new Promise((r) => setTimeout(r, 30)),
      fresh = async () => {
        clearAll();
        rebuild();
        await wait();
      },
      /** pastes what is chosen some times; how many of the new sets lie on something else */
      often = async (times, at) => {
        let on = 0;
        Ease.copy();
        for (let i = 0; i < times; i++) {
          const before = new Set([...parts, ...ckt.comps].map((c) => c.id));
          Ease.paste(at);
          const made = new Set(
            [...parts, ...ckt.comps]
              .map((c) => c.id)
              .filter((id) => !before.has(id))
          );
          const by = Arrange.clear(made, [0, 0]);
          if (!made.size || Math.hypot(...by) > 1e-6) on++;
          await wait();
        }
        return on;
      };
    playing = false;
    await fresh();
    const a = addPart("anchor", { props: { x: 0, y: 3 } }),
      r = addPart("rod", { parent: a.id, props: { l: 1.4, m: 1 } });
    addPart("rod", { parent: r.id, props: { l: 1, m: 1 } });
    rebuild();
    Many.choose([a.id]);
    out["a double pendulum, eight times"] = await often(8);
    out["  under the pointer, on the first one"] = await often(3, {
      x: 0,
      y: 3,
    });
    await fresh();
    addPart("ground", { props: { y: 0 } });
    const c = addPart("cart", { props: { M: 2, y: 0.5 } });
    addPart("spring", { parent: c.id, props: { d: -3 } });
    rebuild();
    Many.choose([c.id]);
    out["a cart on a spring, over the ground"] = await often(4);
    await fresh();
    placeCircuit("battery", { x: 0, y: 0 });
    placeCircuit("bulb", { x: 1, y: 0 });
    ckt.sel = new Set(ckt.comps.map((c) => c.id));
    Many.choose([]);
    out["a battery and a bulb, six times"] = await often(6);
    const ball = addPart("ball", { props: { m: 1, R: 0.3 } });
    rebuild();
    ckt.sel = new Set([ckt.comps[0].id]);
    Many.choose([ball.id]);
    out["a ball and a battery together"] = await often(4);
    return out;
  });
  for (const [k, v] of Object.entries(seen)) is(k, v === 0, v);
  await b.close();
  console.log(ok, "right,", bad, "wrong");
  process.exit(bad ? 1 : 0);
})();
