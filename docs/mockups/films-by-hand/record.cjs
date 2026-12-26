/*
 * Films a build made by hand, uncut. node record.cjs <build> <dark|light> <film.mp4 or -> [scene ...]
 * Says how long every scene took, and keeps one picture of each beside the film.
 */
const http = require("http"),
  fs = require("fs"),
  path = require("path"),
  puppeteer = require("../../../node_modules/puppeteer"),
  { Hands, film, wait } = require("./hands.cjs"),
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
  const browser = await puppeteer.launch({
      // the kind without any window: with the screen off, the other one films 5 pictures a second
      headless: "shell",
      // and it waits for the screen, which is slow when it is off: do not wait
      args: [
        "--use-angle=d3d11",
        "--disable-gpu-vsync",
        "--disable-frame-rate-limit",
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
  const h = await Hands.on(page),
    plan = require(`./${build}.cjs`);
  // what is saved in the film goes nowhere
  await (await page.createCDPSession()).send("Browser.setDownloadBehavior", { behavior: "deny" }); // prettier-ignore
  await page.goto(`http://127.0.0.1:${server.address().port}/${plan.page}/`, {
    timeout: 120000,
  });
  await wait(3000);
  const b = new Bench(h),
    scenes = plan({ h, b, wait }),
    reel = out === "-" ? null : await film(page, out),
    began = Date.now();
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
  for (const name of some.length ? some : plan.order) {
    const t = Date.now();
    let bad = "";
    try {
      await scenes[name]();
    } catch (e) {
      bad = ` FAILED ${e.message} ${(e.stack ?? "").split("\n").find((l) => l.includes(build)) ?? ""}`; // prettier-ignore
    }
    const fps = await page.evaluate(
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
    // what the sheet's own energy balance says, if it has one
    const off = await page.evaluate(() =>
      typeof N === "object" && N?.n
        ? N.E(q, w, w, N.p) - E0 - Win + Wloss
        : null
    );
    console.log(`${((t - began) / 1000).toFixed(0)} s ${name}: ${((Date.now() - t) / 1000).toFixed(1)} s, ${fps.toFixed(0)} frames a second${off === null ? "" : `, energy off by ${off.toExponential(1)} J`}${bad}`); // prettier-ignore
    if (reel)
      await page.screenshot({ path: out.replace(/\.mp4$/, `-${name}.png`) });
  }
  const said = [...b.said, ...(scenes.s?.said ?? [])];
  if (said.length) console.log("said", JSON.stringify(said));
  if (errors.size) console.log("ERRORS", [...errors].join("\n"));
  await reel?.stop();
  await browser.close();
  process.exit();
})();
