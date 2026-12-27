// A small picture of every example, for the gallery (ribbon.js).
//   node docs/mockups/mechanics-builder/make-thumbs.cjs [mockupsUrl] [example ...]
const fs = require("fs"),
  path = require("path"),
  puppeteer = require("puppeteer");
const BASE = process.argv[2] || "http://localhost:8765/",
  ONLY = process.argv.slice(3),
  OUT = path.join(__dirname, "thumbs");
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
      headless: true,
      defaultViewport: { width: 1200, height: 800 },
    }),
    page = await browser.newPage(),
    wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // all in the light, however the computer is set
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]); // prettier-ignore
  await page.goto(`${BASE}mechanics-builder/`, { waitUntil: "load" });
  await wait(2000);
  await page.addStyleTag({
    content: `#levelbar,#ribbon,#side,#bar,#hint,#liveBox,#toast,.dcg-api-trial-notice-container,.dcg-zoom-container,.dcg-logo,.dcg-graphpaper-branding{display:none!important}
      #app{grid-template-columns:1fr!important} #graph{height:540px;width:960px}
      [class*="trial"],[class*="pillbox"],[class*="branding"]{display:none!important}`,
  });
  const names = ONLY.length
    ? ONLY
    : await page.evaluate(() => Ribbon.SETS.flatMap((s) => s[1]));
  for (const name of names) {
    await page.evaluate((n) => {
      calc.resize();
      loadPreset(n);
    }, name);
    // a swinging machine is best seen near its start; water and circuits need time to get going
    await wait(
      await page.evaluate(
        (n) => (Ribbon.SETS[0][1].includes(n) ? 450 : 2600),
        name
      )
    );
    const slug = await page.evaluate((n) => Ribbon.slug(n), name),
      big = await page.screenshot({
        clip: { x: 0, y: 0, width: 960, height: 540 },
        encoding: "base64",
      }),
      small = await page.evaluate(async (b) => {
        const i = new Image();
        i.src = "data:image/png;base64," + b;
        await i.decode();
        const c = document.createElement("canvas");
        [c.width, c.height] = [384, 216];
        const g = c.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.drawImage(i, 0, 0, 384, 216);
        return c.toDataURL("image/webp", 0.72).split(",")[1];
      }, big);
    fs.writeFileSync(
      path.join(OUT, slug + ".webp"),
      Buffer.from(small, "base64")
    );
  }
  console.log(names.length, "pictures");
  await browser.close();
})();
