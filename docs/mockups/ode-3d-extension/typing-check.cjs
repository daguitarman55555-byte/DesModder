const puppeteer = require("puppeteer");
const fs = require("node:fs");
const path = require("node:path");
(async () => {
  let browser;
  const results = [];
  try {
    const extension = path.join(__dirname, "extension");
    browser = await puppeteer.launch({
      headless: !process.env.HEADFUL,
      executablePath: process.env.CHROME_PATH || undefined,
      args: [
        "--no-sandbox",
        `--disable-extensions-except=${extension}`,
        `--load-extension=${extension}`,
      ],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto("https://www.desmos.com/3d");
    await page.waitForFunction(() => window.ODE3DMock, { timeout: 60000 });
    await page.select("#o-typing", "commands");
    for (const word of [
      "\\grad ",
      "\\nabla ",
      "\\par ",
      "\\del ",
      "gradient",
      "parabola",
      "del",
    ]) {
      const id = "typingprobe" + results.length;
      await page.evaluate((id) => {
        Calc.setExpression({ id, latex: "" });
        Calc.controller.dispatch({ type: "set-selected-id", id });
      }, id);
      const selector = `.dcg-expressionitem[expr-id="${id}"] .dcg-mq-editable-field`;
      await page.waitForSelector(selector);
      await page.click(selector);
      await page.keyboard.type(word, { delay: 80 });
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.type("+0", { delay: 80 });
      const latex = await page.evaluate(
        (id) => Calc.getExpressions().find((r) => r.id === id)?.latex,
        id
      );
      const file = path.resolve(
        __dirname,
        "../../assets",
        `ode-3d-typing-${results.length}.png`
      );
      await page.screenshot({ path: file });
      results.push({
        word,
        latex,
        screenshot: path.basename(file),
        symbolRetained: word.startsWith("\\")
          ? /[∇∂]|\\nabla|\\partial/.test(latex)
          : null,
      });
    }
    // Save/reload uses a throwaway test page only, never the user's graph.
    const before = await page.evaluate(() => Calc.getState());
    await page.evaluate((s) => Calc.setState(s), before);
    results.push({
      reloadRows: await page.evaluate(() =>
        Calc.getExpressions().filter((r) => r.id.startsWith("typingprobe"))
      ),
    });
    if (results.some((r) => r.symbolRetained === false)) process.exitCode = 1;
  } catch (e) {
    results.push({ blocked: String(e) });
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(
      path.join(__dirname, "typing-results.json"),
      JSON.stringify(results, null, 2)
    );
    await browser?.close();
  }
})();
