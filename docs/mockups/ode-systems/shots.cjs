/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Loads every example, prints what the engine found, and saves the pictures.
//   python -m http.server 8765 --directory docs/mockups   (in another shell)
//   node docs/mockups/ode-systems/shots.cjs
const puppeteer = require("puppeteer");
const path = require("path");

const URL = "http://localhost:8765/ode-systems/";
const OUT = path.join(__dirname, "../../assets");
const SLUGS = [
  "pendulum",
  "van-der-pol",
  "lotka-volterra",
  "clover",
  "rings",
  "quadruple",
  "duffing",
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
  for (let i = 0; i < SLUGS.length; i++) {
    await page.evaluate((k) => {
      window.lastStats = undefined;
      document.querySelectorAll("#chips .chip")[k].click();
    }, i);
    await page.waitForFunction(() => window.lastStats !== undefined, {
      timeout: 30000,
    });
    // The bounds change recomputes once more; wait for it to settle.
    await new Promise((r) => setTimeout(r, 900));
    if (SLUGS[i] === "duffing")
      await page.evaluate(() => {
        const s = document.querySelector("#t");
        s.value = 7.5;
        s.dispatchEvent(new Event("input"));
      });
    const stats = await page.evaluate(() => window.lastStats);
    console.log(`\n=== ${SLUGS[i]}\n${JSON.stringify(stats, null, 1)}`);
    await page.screenshot({
      path: path.join(OUT, `ode-systems-${SLUGS[i]}.png`),
    });
  }
  console.log(`\nerrors: ${JSON.stringify(errors)}`);
  await browser.close();
})();
