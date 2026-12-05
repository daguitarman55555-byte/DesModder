const puppeteer = require("puppeteer");
const fs = require("node:fs");
const path = require("node:path");
(async () => {
  const extension = path.join(__dirname, "extension"),
    assets = path.resolve(__dirname, "../../assets");
  fs.mkdirSync(assets, { recursive: true });
  const results = [];
  let browser;
  try {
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
    await page.goto("https://www.desmos.com/3d", { timeout: 60000 });
    await page.waitForFunction(() => window.ODE3DMock, { timeout: 60000 });
    const examples = await page.evaluate(() => ODE3DMock.examples);
    for (let i = 0; i < examples.length; i++)
      for (const renderer of ["native", "canvas", "webgl", "hybrid"]) {
        await page.evaluate(
          async ({ i, renderer }) => {
            ODE3DMock.setMode(renderer);
            await ODE3DMock.example(i);
          },
          { i, renderer }
        );
        await page.waitForFunction(
          () => ODE3DMock.metrics.ready && ODE3DMock.metrics.analysisComplete,
          {
            timeout: 120000,
          }
        );
        await new Promise((r) => setTimeout(r, 1500));
        const signal = await page.evaluate(async () => {
          const g = Calc.controller.grapher3d;
          const before = g.redrawTickCount;
          await new Promise((resolve) =>
            Calc.controller.evaluator.notifyWhenSynced(resolve)
          );
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r))
          );
          return {
            evaluatorSynced: true,
            redrawTickBefore: before,
            redrawTickAfter: g.redrawTickCount,
            cameraAvailable: !!g.redrawResult?.camera,
          };
        });
        const file = `ode-3d-${i}-${renderer}.png`;
        await page.screenshot({ path: path.join(assets, file) });
        await page.evaluate(() => {
          window.__frames = [];
          window.__sampling = true;
          let last = performance.now();
          function tick(t) {
            if (!window.__sampling) return;
            window.__frames.push(t - last);
            last = t;
            requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        });
        const graph = await page.$("canvas.dcg-webgl-canvas");
        const box = await graph.boundingBox();
        await page.mouse.move(
          box.x + box.width * 0.55,
          box.y + box.height * 0.5
        );
        await page.mouse.down();
        await page.mouse.move(
          box.x + box.width * 0.8,
          box.y + box.height * 0.6,
          { steps: 60 }
        );
        await page.mouse.up();
        const measured = await page.evaluate(() => {
          window.__sampling = false;
          const f = window.__frames;
          return {
            ...ODE3DMock.metrics,
            frames: f.length,
            fps: f.length
              ? (1000 * f.length) / f.reduce((a, b) => a + b, 0)
              : null,
            worstFrame: f.length ? Math.max(...f) : null,
          };
        });
        results.push({
          example: examples[i],
          renderer,
          screenshot: file,
          ...signal,
          ...measured,
        });
        console.table([results.at(-1)]);
      }
  } catch (e) {
    results.push({ blocked: String(e) });
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(
      path.join(__dirname, "timings.json"),
      JSON.stringify(results, null, 2)
    );
    await browser?.close();
  }
})();
