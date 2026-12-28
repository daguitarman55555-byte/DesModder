/*
 * The bar along the top of the workshop, by a hand: tabs, tiles, search, joints, materials, backgrounds.
 *   node check-shelf.cjs [address of docs/mockups]
 */
const puppeteer = require("../../../node_modules/puppeteer"),
  base = (process.argv[2] ?? "http://localhost:8766/").replace(/\/?$/, "/");
let ok = 0,
  bad = 0;
const is = (what, got, want = true) => {
  const good = JSON.stringify(got) === JSON.stringify(want);
  good ? ok++ : bad++;
  console.log(good ? "ok " : "BAD", what, good ? "" : JSON.stringify(got));
};
(async () => {
  const b = await puppeteer.launch({ headless: require("../films-by-hand/shell.cjs"), args: ["--use-angle=gl", "--disable-gpu-watchdog"], defaultViewport: { width: 1500, height: 860 } }), // prettier-ignore
    p = await b.newPage(),
    errors = [],
    wait = (ms) => new Promise((r) => setTimeout(r, ms));
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`${base}workshop-3d/`, { waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => typeof Shelf === "object" && document.querySelector("#shelf .part")); // prettier-ignore
  await p.evaluate(() => {
    localStorage.clear();
    // a tab by its words, a tile by its name: where it is
    window.at = (e) => {
      const r = e.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    };
  });
  const tab = async (name) => p.mouse.click(...(await p.evaluate((n) => at([...document.querySelectorAll("#rtabs button")].find((x) => x.textContent === n)), name))), // prettier-ignore
    tile = (name) => p.evaluate((n) => at([...document.querySelectorAll("#shelf .part")].find((x) => x.dataset.name === n && x.offsetWidth)), name), // prettier-ignore
    parts = () => p.evaluate(() => Page.doc.parts.map((x) => x.name)),
    names = await p.evaluate(() => [...document.querySelectorAll("#rtabs button")].map((x) => x.textContent)); // prettier-ignore
  is("the tabs", names, ["Draw", "Parts", "Machines", "Joints", "Materials", "My parts", "Examples"]); // prettier-ignore
  is("every ready part has a tile", await p.evaluate(() => Ready.NAMES.filter((r) => ![...document.querySelectorAll("#shelf .part")].some((x) => x.dataset.name === r.name)).map((r) => r.name)), []); // prettier-ignore

  // clicked, then the place
  await p.mouse.click(...(await tile("Block")));
  is("clicked, it waits in the hand", await parts(), []);
  await p.mouse.click(500, 520);
  await wait(200);
  is("the next click puts it down", await parts(), ["Block"]);
  const off = await p.evaluate(() => {
    const c = Page.doc.parts[0].m, s = Page.to2d([c[12], c[13], 0]), r = document.getElementById("view").getBoundingClientRect(); // prettier-ignore
    return Math.hypot(s[0] + r.x - 500, s[1] + r.y - 520);
  });
  is("  and there", off < 30 || off);

  // dragged
  const t = await tile("Ball");
  await p.mouse.move(...t);
  await p.mouse.down();
  await p.mouse.move(700, 400, { steps: 8 });
  await p.mouse.move(760, 600, { steps: 8 });
  await p.mouse.up();
  await wait(200);
  is("dragged from the tile, it is dropped", (await parts()).length, 2);
  if ((await parts()).length < 2)
    await p.evaluate(() => Page.put(Ready.make("ball")));

  // what they are made of, and how they are joined
  await tab("Materials");
  await p.mouse.click(...(await tile("Copper")));
  is("the chosen part is copper", await p.evaluate(() => Page.doc.parts[1].stuff), "copper"); // prettier-ignore
  await p.evaluate(() =>
    Page.doc.parts.slice(0, 2).forEach((x, i) => Page.choose(x.id, !!i))
  );
  await tab("Joints");
  await p.mouse.click(...(await tile("Ball joint")));
  await wait(150);
  is("the two are joined", await p.evaluate(() => Page.doc.joints.length), 1);

  // searched, and typed with sizes
  await p.keyboard.press("Escape");
  await p.evaluate(() => Page.choose(null));
  await p.keyboard.down("Control");
  await p.keyboard.press("k");
  await p.keyboard.up("Control");
  await p.keyboard.type("gear 33 teeth");
  await wait(200);
  is("the search shows gears", await p.evaluate(() => [...document.querySelectorAll("#gallery .part")].some((x) => /Gear/.test(x.textContent)))); // prettier-ignore
  await p.keyboard.press("Enter");
  await wait(300);
  is("Enter makes it", (await parts()).length, 3);
  is("the search is closed", await p.evaluate(() => document.getElementById("gallery").hidden)); // prettier-ignore

  // drawing
  await tab("Draw");
  await p.mouse.click(...(await tile("Circle")));
  await wait(700);
  is("a circle is drawn next", await p.evaluate(() => document.querySelector("#tools [aria-pressed=true], #tools .on")?.textContent.trim() ?? document.getElementById("tools").textContent.slice(0, 60)), "Circle"); // prettier-ignore
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");

  // examples, gravity, background
  await tab("Examples");
  await wait(150);
  const card = await p.evaluate(() => at([...document.querySelectorAll("#gallery .card")].find((x) => /Planet/.test(x.textContent)))); // prettier-ignore
  await p.mouse.click(...card);
  await wait(600);
  is("an example opens", await p.evaluate(() => Page.doc.parts.length > 3 && document.getElementById("gallery").hidden)); // prettier-ignore
  const pixel = () => p.evaluate(() => { const g = document.getElementById("view").getContext("webgl2"), a = new Uint8Array(4); g.readPixels(30, g.drawingBufferHeight - 30, 1, 1, g.RGBA, g.UNSIGNED_BYTE, a); return [...a].join(); }); // prettier-ignore
  const seen = [];
  for (const k of ["none", "desert", "space", "none"]) {
    await p.evaluate((k) => Backdrop.choose(k), k);
    await wait(250);
    seen.push(await pixel());
  }
  is("each background is seen, and goes again", new Set(seen.slice(0, 3)).size === 3 && seen[0] === seen[3] || seen); // prettier-ignore
  is("gravity is the world's", await p.evaluate(() => {
    const g = document.getElementById("g");
    g.value = 1.62;
    g.onchange({ target: g });
    return Page.doc.g;
  }), 1.62); // prettier-ignore

  // narrow: nothing runs over the edge
  for (const w of [1500, 1100, 860]) {
    await p.setViewport({ width: w, height: 860 });
    await wait(250);
    is(`at ${w} the page is not wider than the window`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); // prettier-ignore
  }

  // "Only the chosen" holds while the machine runs, too: with one part chosen the others are only a hint
  await p.setViewport({ width: 1500, height: 860 });
  await p.evaluate(() => {
    Page.load(Machine.read(structuredClone(Object.values(Demos)[0])));
    document.getElementById("speed").value = -3; // nearly at rest: what changes is not the motion
  });
  await wait(700);
  await p.evaluate(() => {
    document.getElementById("run").click();
    Page.choose(Page.doc.parts[0].id);
  });
  await wait(700);
  const look = async () => {
      const jpg = await p.screenshot({ encoding: "base64", clip: { x: 200, y: 200, width: 900, height: 600 } }); // prettier-ignore
      return p.evaluate(async (d) => {
        const im = new Image();
        im.src = "data:image/png;base64," + d;
        await im.decode();
        const c = document.createElement("canvas"),
          x = c.getContext("2d");
        [c.width, c.height] = [90, 60];
        x.drawImage(im, 0, 0, 90, 60);
        return [...x.getImageData(0, 0, 90, 60).data];
      }, jpg);
    },
    apart = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length, // prettier-ignore
    before = await look(),
    still = apart(before, await look());
  await p.evaluate(() => document.getElementById("alone").click());
  await wait(400);
  const now = apart(before, await look());
  is("while it runs, all but the chosen part fades", now > 5 * still + 1 || [still, now]); // prettier-ignore
  is("no error", errors, []);
  await b.close();
  console.log(ok, "right,", bad, "wrong");
  process.exit(bad ? 1 : 0);
})();
