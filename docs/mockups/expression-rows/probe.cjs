/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// What Desmos's own editor does with the notation the rows would use.
//   node docs/mockups/expression-rows/probe.cjs   (mock-ups served on 8765)
const puppeteer = require("puppeteer");
const CASES = [
  String.raw`\vec{a}=\left(3,4\right)`,
  String.raw`\overrightarrow{arrow}=\left(3,4\right)`,
  String.raw`\vec{F}\left(x,y\right)=\left(-y,x\right)`,
  String.raw`a=\left\langle 3,4\right\rangle`,
  String.raw`a=\langle 3,4\rangle`,
  String.raw`f\left(x\right)=x^{3}\sin x`,
  String.raw`f'\left(x\right)`,
  String.raw`\frac{d}{dx}f\left(x\right)`,
  String.raw`\frac{df}{dx}`,
  String.raw`\int_{ }^{ }x^{2}dx`,
  String.raw`\int x^{2}dx`,
  String.raw`A=\begin{bmatrix}1&2\3&4\end{bmatrix}`,
];
(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 800 });
  await page.goto("http://localhost:8765/expression-rows/probe.html");
  await page.waitForFunction(() => window.calc);
  const out = await page.evaluate(async (cases) => {
    calc.setExpressions(cases.map((latex, i) => ({ id: `r${i}`, latex })));
    await new Promise((r) => setTimeout(r, 2000));
    const kept = calc.getExpressions();
    return cases.map((latex, i) => {
      const row = document.querySelector(`[expr-id="r${i}"]`);
      return {
        set: latex,
        kept: kept.find((e) => e.id === `r${i}`)?.latex,
        error: calc.expressionAnalysis[`r${i}`]?.errorMessage ?? "ok",
        shown: row?.querySelector(".dcg-mq-root-block")?.textContent,
        html: row?.querySelector(".dcg-mq-root-block")?.innerHTML.slice(0, 220),
      };
    });
  }, CASES);
  for (const o of out) console.log(JSON.stringify(o));
  // Typing, key by key, as a person would.
  for (const keys of ["vec(a)=(1,2)", "a=<1,2>", "\vec a", "\langle"]) {
    const latex = await page.evaluate(async () => {
      calc.setBlank();
      calc.setExpression({ id: "t", latex: "" });
      await new Promise((r) => setTimeout(r, 300));
      document.querySelector('[expr-id="t"] .dcg-mq-editable-field').click();
    });
    await new Promise((r) => setTimeout(r, 300));
    await page.keyboard.type(keys, { delay: 30 });
    if (keys.startsWith("\\")) await page.keyboard.press("Space");
    await new Promise((r) => setTimeout(r, 400));
    const got = await page.evaluate(() => calc.getExpressions()[0]?.latex);
    console.log("typed", JSON.stringify(keys), "→", JSON.stringify(got));
  }
  await page.evaluate(() => calc.setExpressions([]));
  await browser.close();
})();
