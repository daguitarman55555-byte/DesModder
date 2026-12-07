/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Opens each scene of the matrix-rows mock-up, reports every helper row
// Desmos refuses, and takes the pictures for docs/assets.
//   python -m http.server 8765 --directory docs/mockups   (in another shell)
//   node docs/mockups/matrix-rows/shots.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const URL = "http://localhost:8765/matrix-rows/index.html";
const SCENES = ["matrix", "twist", "multiply", "jacobian", "hessian"];

(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 820 });
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  let failures = 0;
  await page.goto(URL, { timeout: 60000 });
  await page.waitForFunction(() => window.calc, { timeout: 60000 });
  for (const scene of SCENES) {
    await page.click(`#scenes button[data-scene="${scene}"]`);
    await new Promise((r) => setTimeout(r, 3500));
    const report = await page.evaluate(() => {
      const analysis = calc.expressionAnalysis ?? {};
      const exprs = calc.getExpressions();
      const errors = exprs
        // Only the layer's own rows: a user row the layer claims (v⃗ = ⟨…⟩)
        // is one plain Desmos cannot read, and the plugin translates.
        .filter((e) => e.id.startsWith("mr-") && analysis[e.id]?.isError)
        .map((e) => `${e.id}: ${e.latex} → ${analysis[e.id].errorMessage}`);
      const lines = [...document.querySelectorAll(".mr-line")].map(
        (l) => `${l.dataset.id}: ${l.textContent.replace(/\s+/g, " ").trim()}`
      );
      return { count: exprs.length, errors, lines };
    });
    console.log(`\n== ${scene}: ${report.count} rows`);
    report.lines.forEach((l) => console.log("  line", l));
    report.errors.forEach((e) => console.log("  ERROR", e));
    failures += report.errors.length;
    await page.screenshot({
      path: path.join(ROOT, `docs/assets/matrix-rows-${scene}.png`),
    });
    // The same scene with every transform it offers switched on.
    const chips = await page.$$eval(".mr-line .chip", (cs) =>
      cs
        .map((c) => c.dataset.action)
        .filter((a) => a.endsWith(":onoff") || a.endsWith(":apply"))
    );
    const toClick = chips.filter((a) =>
      scene === "multiply" ? a.endsWith(":onoff") : a.endsWith(":apply")
    );
    if (!toClick.length) continue;
    for (const action of toClick) {
      await page.click(`.mr-line .chip[data-action="${action}"]`);
      await new Promise((r) => setTimeout(r, 600));
    }
    await new Promise((r) => setTimeout(r, 2500));
    await page.screenshot({
      path: path.join(ROOT, `docs/assets/matrix-rows-${scene}-on.png`),
    });
  }
  await browser.close();
  console.log(failures ? `\n${failures} ERRORS` : "\nno errors");
  process.exitCode = failures ? 1 : 0;
})();
