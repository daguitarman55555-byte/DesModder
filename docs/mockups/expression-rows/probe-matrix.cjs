/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Whether the API's calculator reads matrices, vectors and point-valued
// functions, which the mock-up's drawing would be built from.
//   node docs/mockups/expression-rows/probe-matrix.cjs   (mock-ups on 8765)
const puppeteer = require("puppeteer");
(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.goto("http://localhost:8765/expression-rows/probe.html");
  await page.waitForFunction(() => window.calc);
  const out = await page.evaluate(async () => {
    const rows = [
      String.raw`A=\begin{bmatrix}1&2\\3&4\end{bmatrix}`,
      String.raw`B=A\begin{bmatrix}1\\1\end{bmatrix}`,
      String.raw`P=\operatorname{polygon}\left(\left(0,0\right),\left(1,0\right),\left(0,1\right)\right)`,
      String.raw`v=\operatorname{vector}\left(\left(0,0\right),\left(3,4\right)\right)`,
      String.raw`F\left(x,y\right)=\left(-y,x\right)`,
      String.raw`G=F\left(1,2\right)`,
    ];
    calc.setExpressions(rows.map((latex, i) => ({ id: `r${i}`, latex })));
    await new Promise((r) => setTimeout(r, 1500));
    return rows.map((latex, i) => ({
      latex,
      error: calc.expressionAnalysis[`r${i}`]?.errorMessage ?? "ok",
      value: calc.expressionAnalysis[`r${i}`]?.evaluation,
    }));
  });
  for (const o of out) console.log(JSON.stringify(o));
  await browser.close();
})();
