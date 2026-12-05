/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Loads every example, prints what the engine found, and saves the pictures:
// the plane for each, and the profile at the example's time for some.
//   python -m http.server 8765 --directory docs/mockups   (in another shell)
//   node docs/mockups/pde-characteristics/shots.cjs
const puppeteer = require("puppeteer");
const path = require("path");

const URL = "http://localhost:8765/pde-characteristics/";
const OUT = path.join(__dirname, "../../assets");
const SLUGS = [
  ["transport", false],
  ["decay", false],
  ["spreading", false],
  ["burgers", true],
  ["box", true],
  ["red-light", true],
  ["green-light", true],
  ["rays", false],
];

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.setViewport({ width: 1400, height: 860 });
  await page.goto(URL);
  await page.waitForFunction(() => window.lastStats !== undefined, {
    timeout: 30000,
  });
  const click = (selector, i) =>
    page.evaluate(
      (s, k) => document.querySelectorAll(s)[k].click(),
      selector,
      i
    );
  for (let i = 0; i < SLUGS.length; i++) {
    const [slug, profile] = SLUGS[i];
    await page.evaluate(() => (window.lastStats = undefined));
    await click("#chips .chip", i);
    await page.waitForFunction(() => window.lastStats !== undefined, {
      timeout: 30000,
    });
    // Setting the bounds recomputes once more, 150 ms later: wait for it, or
    // the picture can mix the last example with this one.
    // (Unless the bounds did not change, as for the first example.)
    const first = await page.evaluate(() => window.lastStats);
    await page.evaluate(() => (window.lastStats = undefined));
    await page
      .waitForFunction(() => window.lastStats !== undefined, { timeout: 3000 })
      .catch(() => page.evaluate((s) => (window.lastStats = s), first));
    await new Promise((r) => setTimeout(r, 500));
    const stats = await page.evaluate(() => window.lastStats);
    console.log(`\n=== ${slug}\n${JSON.stringify(stats)}`);
    const findings = await page.evaluate(
      () => document.querySelector("#findings").innerText
    );
    console.log(findings);
    await page.screenshot({ path: path.join(OUT, `pde-${slug}.png`) });
    if (profile) {
      await click("#view .chip", 1);
      await new Promise((r) => setTimeout(r, 500));
      await page.screenshot({
        path: path.join(OUT, `pde-${slug}-profile.png`),
      });
      if (slug === "burgers") {
        await click("#after .chip", 1);
        await new Promise((r) => setTimeout(r, 300));
        await page.screenshot({
          path: path.join(OUT, `pde-${slug}-profile-fold.png`),
        });
        await click("#view .chip", 0);
        await new Promise((r) => setTimeout(r, 300));
        await page.screenshot({ path: path.join(OUT, `pde-${slug}-fold.png`) });
        await click("#after .chip", 0);
      }
      await click("#view .chip", 0);
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  console.log(`\nerrors: ${JSON.stringify(errors)}`);
  await browser.close();
})();
