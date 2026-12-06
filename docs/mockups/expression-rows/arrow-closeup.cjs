/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// A close-up of the vector arrow over names of every length, at 4× scale,
// in rows and in the line under a row.
//   node docs/mockups/expression-rows/arrow-closeup.cjs   (mock-ups on 8765)
const puppeteer = require("puppeteer");
const path = require("node:path");
(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1000, height: 700, deviceScaleFactor: 4 });
  await page.goto(
    `http://localhost:8765/expression-rows/index.html?${Date.now()}#vectors`
  );
  await page.waitForFunction(() => window.calc);
  await page.evaluate(() =>
    calc.setExpressions(
      ["v", "AB", "F", "arrow", "velocity"].map((n, i) => ({
        id: `r${i + 1}`,
        latex: `\\overrightarrow{${n}}=\\left\\langle ${i + 1},2\\right\\rangle`,
      }))
    )
  );
  await new Promise((r) => setTimeout(r, 2500));
  await page.screenshot({
    path: path.join(__dirname, "../../assets/expression-rows-arrows.png"),
    clip: { x: 0, y: 40, width: 300, height: 560 },
  });
  await browser.close();
})();
