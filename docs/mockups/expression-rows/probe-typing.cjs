/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Typing key by key into Desmos's own editor: what each notation becomes.
const puppeteer = require("puppeteer");
const path = require("node:path");
(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 800 });
  await page.goto("http://localhost:8765/expression-rows/probe.html");
  await page.waitForFunction(() => window.calc);
  for (const keys of [
    "vec(a)=(1,2)",
    "a=<1,2>",
    "\vec a",
    "\overrightarrow abc",
    "\langle ",
    "int x^2",
    "d/dx",
  ]) {
    await page.evaluate(() => {
      calc.setBlank();
      calc.focusFirstExpression();
    });
    await new Promise((r) => setTimeout(r, 300));
    for (const ch of keys) {
      if (ch === "\\") await page.keyboard.press("Backslash");
      else await page.keyboard.type(ch);
      await new Promise((r) => setTimeout(r, 25));
    }
    await new Promise((r) => setTimeout(r, 400));
    const got = await page.evaluate(() => calc.getExpressions()[0]?.latex);
    console.log("typed", JSON.stringify(keys), "→", JSON.stringify(got));
  }
  await page.evaluate(() =>
    calc.setExpressions([
      { id: "a", latex: String.raw`a=\left\langle 3,4\right\rangle` },
      { id: "b", latex: String.raw`\overrightarrow{arrow}=\left(3,4\right)` },
      { id: "c", latex: String.raw`\vec{F}\left(x,y\right)=\left(-y,x\right)` },
      { id: "d", latex: String.raw`\int_{ }^{ }x^{2}dx` },
    ])
  );
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({
    path: path.join(__dirname, "probe.png"),
    clip: { x: 0, y: 0, width: 420, height: 420 },
  });
  await browser.close();
})();
