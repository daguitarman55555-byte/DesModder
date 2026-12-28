/*
 * Films a build made by hand, uncut. node record.cjs <build> <dark|light> <film.mp4 or -> [scene ...]
 * Says how long every scene took, and keeps one picture of each beside the film.
 */
const http = require("http"),
  fs = require("fs"),
  path = require("path"),
  puppeteer = require("../../../node_modules/puppeteer"),
  { Hands, film, wait } = require("./hands.cjs"),
  { pageClock, stamp } = require("./clock.cjs"),
  { pageSound } = require("./sound.cjs"),
  { Bench } = require("./bench.cjs");
const [build, theme, out, ...some] = process.argv.slice(2),
  root = path.join(__dirname, ".."),
  KIND = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".wasm": "application/wasm" }; // prettier-ignore
const server = http.createServer((q, a) => {
  let f = path.join(root, decodeURIComponent(q.url.split("?")[0]));
  if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isDirectory())
    f = path.join(f, "index.html");
  if (!f.startsWith(root) || !fs.existsSync(f)) return a.writeHead(404).end();
  a.writeHead(200, { "content-type": KIND[path.extname(f)] ?? "application/octet-stream" }); // prettier-ignore
  fs.createReadStream(f).pipe(a);
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const plan = require(`./${build}.cjs`);
  const browser = await puppeteer.launch({
      // the kind without any window: with the screen off, the other one films 5 pictures a second
      headless: require("./shell.cjs"),
      args: [
        "--use-angle=gl", // through Direct3D this computer lost the 3D view every 20 s or so
        "--disable-gpu-watchdog", // it stops the card's work after a pause that is only slow
        // and it waits for the screen, which is slow when it is off: do not wait. Not for a view that
        // the graphics card draws: hundreds of those a second made it give up
        ...(plan.solid || out !== "-"
          ? []
          : ["--disable-gpu-vsync", "--disable-frame-rate-limit"]),
        "--autoplay-policy=no-user-gesture-required",
      ],
      defaultViewport: { width: 1600, height: 900 },
    }),
    page = await browser.newPage(),
    errors = new Set();
  page.on("pageerror", (e) => errors.add(e.message + (e.stack ?? "").split("\n").slice(1, 4).join(" <"))); // prettier-ignore
  // a computer that is set to dark; a light film changes that in the page, by hand
  await page.emulateMediaFeatures([
    { name: "prefers-color-scheme", value: "dark" },
  ]);
  const h = await Hands.on(page);
  if (out !== "-") {
    await page.evaluateOnNewDocument(pageClock);
    await page.evaluateOnNewDocument(pageSound);
  }
  // what is saved in the film goes nowhere
  await (await page.createCDPSession()).send("Browser.setDownloadBehavior", { behavior: "deny" }); // prettier-ignore
  await browser
    .defaultBrowserContext()
    .overridePermissions(`http://127.0.0.1:${server.address().port}`, [
      "clipboard-read",
      "clipboard-write",
      "clipboard-sanitized-write",
    ]);
  await page.goto(`http://127.0.0.1:${server.address().port}/${plan.page}/`, {
    timeout: 120000,
  });
  await wait(3000);
  const b = new Bench(h),
    scenes = plan({ h, b, wait }),
    reel = out === "-" ? null : await film(page, out),
    began = stamp();
  const now = () =>
      page.evaluate(() =>
        /light/i.test(document.getElementById("theme")?.textContent ?? "")
          ? "dark"
          : "light"
      ),
    own = await page.evaluate(() => !!document.getElementById("theme"));
  if (own ? (await now()) !== theme : theme === "light")
    await (own
      ? h.click("css=#theme")
      : h.click("Light", { within: "#levelbar", exact: false, soft: true }));
  // the button for the sound, which is in a corner of its own
  const at = await page.evaluate(() => {
    const b = window.labSound?.shadowRoot.querySelector("#on")?.getBoundingClientRect(); // prettier-ignore
    return b && [b.x + b.width / 2, b.y + b.height / 2];
  });
  if (at) await h.tap(...at);
  await wait(300);
  // a film without sound is known now, and not after an hour
  const plays = () =>
    page.evaluate(() => !!labSound.shadowRoot.querySelector("#on[aria-pressed=true]")); // prettier-ignore
  for (let i = 0; at && !(await plays()); i++) {
    if (i > 20) {
      console.log("FAILED the page plays no sound", [...errors].join("\n"));
      await browser.close();
      process.exit(1);
    }
    await wait(300);
  }
  const times = [];
  for (const name of some.length ? some : plan.order) {
    const t = stamp();
    let bad = "";
    try {
      await scenes[name]();
    } catch (e) {
      bad = ` FAILED ${e.message} ${(e.stack ?? "").split("\n").find((l) => l.includes(build)) ?? ""}`; // prettier-ignore
    }
    times.push([name, (t - began) / 1000, (stamp() - began) / 1000]);
    const took = (stamp() - t) / 1000,
      fps = reel
        ? 0
        : await page.evaluate(
            () =>
              new Promise((r) => {
                let n = 0;
                const t0 = performance.now(),
                  f = () =>
                    performance.now() - t0 > 700
                      ? r(n / 0.7)
                      : (n++, requestAnimationFrame(f));
                f();
              })
          );
    // a view that the graphics card gave up is empty
    if (await page.evaluate(() => !!document.querySelector("canvas#view")?.getContext("webgl2")?.isContextLost())) bad += " FAILED the view is lost"; // prettier-ignore
    // what the sheet's own energy balance says, if it has one
    const off = await page.evaluate(() =>
      typeof N === "object" && N?.n
        ? N.E(q, w, w, N.p) - E0 - Win + Wloss
        : null
    );
    console.log(`${((t - began) / 1000).toFixed(0)} s ${name}: ${took.toFixed(1)} s${fps ? `, ${fps.toFixed(0)} frames a second` : ""}${off === null ? "" : `, energy off by ${off.toExponential(1)} J`}${bad}`); // prettier-ignore
    if (reel)
      fs.writeFileSync(out.replace(/\.mp4$/, `-${name}.jpg`), reel.now());
  }
  const said = [...b.said, ...(scenes.s?.said ?? [])];
  if (said.length) console.log("said", JSON.stringify(said));
  if (b.chose.length) console.log("chose", b.chose.join(" | "));
  if (errors.size) console.log("ERRORS", [...errors].join("\n"));
  if (reel) {
    const { told, top, loud, faster } = await reel.stop();
    console.log(`sound: told ${told} times, highest ${top.toFixed(2)}`);
    for (const [name, a, b] of times) {
      const part = loud.slice(Math.floor(a / faster), Math.ceil(b / faster)),
        on = part.filter((x) => x > -50).length;
      console.log(`  ${name}: heard ${on} of ${part.length} s, loudest second ${Math.max(...part).toFixed(0)} dB`); // prettier-ignore
    }
  }
  await browser.close();
  process.exit();
})();
