// Run separately from the gallery. Each candidate is measured in a fresh
// throwaway page; stop escalation after a >100ms synchronous submission.
const puppeteer = require("puppeteer"),
  fs = require("node:fs"),
  path = require("node:path");
(async () => {
  let browser;
  const out = [];
  try {
    browser = await puppeteer.launch({
      headless: !process.env.HEADFUL,
      executablePath: process.env.CHROME_PATH || undefined,
      args: ["--no-sandbox"],
    });
    for (const strategy of [
      "literal-visible",
      "literal-secret",
      "collapsed-folder",
      "zipped-lists",
      "table",
      "formula",
    ])
      for (const n of [120, 300, 1000, 3000]) {
        const page = await browser.newPage();
        await page.goto("https://www.desmos.com/3d");
        await page.waitForFunction(() => window.Calc?.controller?.grapher3d, {
          timeout: 60000,
        });
        const result = await page.evaluate(
          async ({ strategy, n }) => {
            const num = (x) => Number(x.toPrecision(5)).toFixed(5),
              xs = Array.from({ length: n }, (_, i) =>
                num(4 * Math.cos((i * 6.28) / n))
              ),
              ys = Array.from({ length: n }, (_, i) =>
                num(4 * Math.sin((i * 6.28) / n))
              ),
              zs = Array.from({ length: n }, (_, i) => num((4 * i) / n));
            const point = (i) => `\\left(${xs[i]},${ys[i]},${zs[i]}\\right)`;
            let rows = [
              {
                id: "probe",
                latex: `\\left[${xs.map((_, i) => point(i)).join(",")}\\right]`,
                lines: true,
                points: false,
                secret: strategy === "literal-secret",
              },
            ];
            if (strategy === "zipped-lists")
              rows = [
                ...["X", "Y", "Z"].map((s, i) => ({
                  id: s,
                  latex: `${s}=[${[xs, ys, zs][i].join(",")}]`,
                  secret: true,
                  hidden: true,
                })),
                { id: "probe", latex: "\\left(X,Y,Z\\right)", lines: true },
              ];
            if (strategy === "table")
              rows = [
                {
                  id: "probe",
                  type: "table",
                  columns: [
                    { id: "x", latex: "x_1", values: xs },
                    { id: "y", latex: "y_1", values: ys },
                    { id: "z", latex: "z_1", values: zs },
                  ],
                },
              ];
            if (strategy === "formula")
              rows = [
                {
                  id: "probe",
                  latex: `\\left[\\left(4\\cos(i),4\\sin(i),i\\right)\\operatorname{for}i=\\left[0,${6 / n}...6\\right]\\right]`,
                  lines: true,
                },
              ];
            const t = performance.now();
            if (strategy === "collapsed-folder") {
              const s = Calc.getState();
              s.expressions.list.push(
                {
                  id: "probe-folder",
                  type: "folder",
                  title: "Probe",
                  collapsed: true,
                  secret: true,
                },
                ...rows.map((r) => ({ ...r, folderId: "probe-folder" }))
              );
              Calc.setState(s);
            } else Calc.setExpressions(rows);
            const block = performance.now() - t;
            await new Promise((r) =>
              Calc.controller.evaluator.notifyWhenSynced(r)
            );
            const evaluated = performance.now() - t;
            await new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r))
            );
            return {
              blockMs: block,
              evaluatorMs: evaluated,
              afterTwoFramesMs: performance.now() - t,
              drawCompletionProven: false,
              errors: Calc.controller
                .getAllItemModels()
                .filter((r) => r.error)
                .map((r) => String(r.error)),
            };
          },
          { strategy, n }
        );
        out.push({ strategy, n, ...result });
        console.table([out.at(-1)]);
        await page.close();
        if (result.blockMs > 100) break;
      }
  } catch (e) {
    out.push({ blocked: String(e) });
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(
      path.join(__dirname, "native-costs.json"),
      JSON.stringify(out, null, 2)
    );
    await browser?.close();
  }
})();
