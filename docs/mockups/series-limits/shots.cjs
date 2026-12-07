/** Run from the repository after build. No fabricated screenshots on failure. */
const puppeteer = require("puppeteer");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const cases = require("./cases.json");
(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : {}),
    args: ["--no-sandbox", "--allow-file-access-from-files"],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(pathToFileURL(path.join(__dirname, "index.html")).href);
    await page.waitForFunction(
      () => window.calc && window.SeriesLimitsEngine && window.results,
      { timeout: 60000 }
    );
    const out = path.resolve(__dirname, "../../assets");
    fs.mkdirSync(out, { recursive: true });
    const timings = [];
    for (const c of cases) {
      const start = Date.now();
      await page.evaluate((c) => {
        // The previous case's answer would otherwise satisfy the wait below
        // before the page has read the new rows.
        window.results = {};
        calc.setBlank();
        calc.setExpressions([
          ...(c.rows || []).map((latex, i) => ({
            id: "dependency-" + i,
            latex,
          })),
          { id: "target", latex: c.latex },
        ]);
      }, c);
      await page.waitForFunction(
        () => window.results?.target?.label === "Exact",
        { timeout: 20000 }
      );
      const result = await page.evaluate(() => window.results.target);
      assert.equal(result.label, "Exact");
      if (c.contains) assert.ok(result.answer.includes(c.contains), c.name);
      if (c.value !== undefined) {
        const value = await page.evaluate(
          (latex) =>
            new Promise((resolve) => {
              const h = calc.HelperExpression({ latex });
              h.observe("numericValue", () => {
                if (Number.isFinite(h.numericValue)) {
                  resolve(h.numericValue);
                  h.unobserve("numericValue");
                }
              });
            }),
          result.answer
        );
        assert.ok(Math.abs(value - c.value) < 1e-9, c.name);
      }
      await page.screenshot({
        path: path.join(out, `series-limits-${c.name}.png`),
      });
      timings.push({ case: c.name, elapsed_ms: Date.now() - start });
      const preserved = await page.evaluate(
        () => calc.getExpressions().find((r) => r.id === "target").latex
      );
      assert.equal(preserved, c.latex);
    }
    // Editing and saved source are checked independently of numerical evaluation.
    const state = await page.evaluate(() => calc.getState());
    await page.evaluate((state) => calc.setState(state), state);
    await page.waitForFunction(() => window.results?.target?.label === "Exact");
    assert.deepEqual(errors, []);
    console.table(timings);
    fs.writeFileSync(
      path.join(__dirname, "browser-results.json"),
      JSON.stringify({ timings, errors }, null, 2)
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
