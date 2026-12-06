/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// A picture of each card in the higher-order mock-up.
// Serve docs/mockups on port 8765, then:
//   node docs/mockups/higher-order/shots.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 900, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:8765/higher-order/index.html");
  // Stop the 3D box turning so the picture is steady.
  await page.evaluate(() => {
    document.getElementById("threeSpin").checked = false;
  });
  // The heat card at a time when the curve has visibly cooled.
  await page.evaluate(() => {
    const t = document.getElementById("heatT");
    t.value = "0.15";
    t.dispatchEvent(new Event("input"));
  });
  const names = ["slice", "phase", "3d", "characteristics", "heat"];
  const cards = await page.$$(".card");
  for (let i = 0; i < cards.length; i++) {
    const file = path.join(ROOT, `docs/assets/higher-order-${names[i]}.png`);
    await cards[i].screenshot({ path: file });
    console.log("wrote", file);
  }
  console.log(
    errors.length ? `Page errors:\n${errors.join("\n")}` : "No page errors."
  );
  await browser.close();
})();
