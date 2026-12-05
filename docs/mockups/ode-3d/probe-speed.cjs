/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// How fast native Desmos 3D draws many vector(A, B) arrows, written three
// ways:
//  - literal:  A = [(1.2, 3.4, 5.6), …] as numbers, the expression list shown;
//  - hidden:   the same, with the expression list turned off;
//  - formula:  A built by Desmos from a list comprehension, and B = A + F(A)
//              from the field's own right-hand side: no numbers sent at all.
// For each it measures the time setExpressions blocks the page, the time
// until the arrows are drawn, and the frame rate while the view is dragged.
// It also looks for the camera an overlay drawn by us would need.
//   python -m http.server 8765 --directory docs/mockups   (in another shell)
//   node docs/mockups/ode-3d/probe-speed.cjs
const puppeteer = require("puppeteer");

const BASE = "http://localhost:8765/ode-3d/probe.html";
const CHUNK = 10000;
const CASES = [
  ["literal", 300],
  ["literal", 1000],
  ["hidden", 1000],
  ["hidden", 3000],
  ["formula", 1000],
  ["formula", 8000],
  ["formula", 27000],
];

function rows(mode, n) {
  if (mode === "formula") {
    // n arrows on a cube grid, side k; cut into lists of at most CHUNK by
    // slices of the z index.
    const k = Math.round(Math.cbrt(n));
    const per = Math.max(1, Math.floor(CHUNK / (k * k)));
    const out = [
      { id: "k", latex: `k=${k}`, hidden: true },
      {
        id: "F",
        latex: String.raw`F\left(p\right)=\left(10\left(p.y-p.x\right),p.x\left(28-p.z\right)-p.y,p.xp.y-\frac{8}{3}p.z\right)`,
      },
    ];
    for (let c = 0; c * per < k; c++) {
      const lo = c * per;
      const hi = Math.min(k, (c + 1) * per) - 1;
      out.push(
        {
          id: `a${c}`,
          latex: String.raw`A_{${c}}=\left[\left(-20+\frac{40i}{k},-25+\frac{50j}{k},\frac{50m}{k}\right)\operatorname{for}i=\left[0...k-1\right],j=\left[0...k-1\right],m=\left[${lo}...${hi}\right]\right]`,
          hidden: true,
        },
        {
          id: `v${c}`,
          latex: String.raw`\operatorname{vector}\left(A_{${c}},A_{${c}}+\frac{2F\left(A_{${c}}\right)}{\left|F\left(A_{${c}}\right)\right|}\right)`,
          color: "#2d70b3",
        }
      );
    }
    return out;
  }
  const out = [];
  for (let c = 0; c * CHUNK < n; c++) {
    const A = [];
    const B = [];
    for (let i = c * CHUNK; i < Math.min(n, (c + 1) * CHUNK); i++) {
      const x = ((i * 0.618) % 10) - 5;
      const y = ((i * 0.414) % 10) - 5;
      const z = ((i * 0.732) % 10) - 5;
      A.push(`(${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)})`);
      B.push(
        `(${(x - 0.3 * y).toFixed(3)},${(y + 0.3 * x).toFixed(3)},${(z + 0.1).toFixed(3)})`
      );
    }
    out.push(
      { id: `a${c}`, latex: `A_{${c}}=[${A.join(",")}]`, hidden: true },
      { id: `b${c}`, latex: `B_{${c}}=[${B.join(",")}]`, hidden: true },
      {
        id: `v${c}`,
        latex: `\\operatorname{vector}\\left(A_{${c}},B_{${c}}\\right)`,
        color: "#2d70b3",
      }
    );
  }
  return out;
}

(async () => {
  const browser = await puppeteer.launch({
    headless: "new",
    protocolTimeout: 300000,
  });
  let looked = false;
  for (const [mode, n] of CASES) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 800 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${BASE}?panel=${mode === "literal" ? 1 : 0}`);
    await page.waitForFunction(() => window.calc !== undefined);
    await new Promise((r) => setTimeout(r, 1500));
    if (!looked) {
      looked = true;
      console.log(
        "where the camera is:",
        await page.evaluate(() => {
          const g = window.calc.controller?.grapher3d;
          const r = g?.redrawResult;
          return JSON.stringify({
            grapher3d: g ? Object.keys(g).slice(0, 40) : null,
            redrawResult: r ? Object.keys(r) : null,
          });
        })
      );
    }
    const result = await page.evaluate(
      async (exprs) => {
        const calc = window.calc;
        const g = calc.controller.grapher3d;
        const before = g.redrawResult;
        const t0 = performance.now();
        calc.setExpressions(exprs);
        const tSet = performance.now() - t0;
        let drawn = null;
        while (performance.now() - t0 < 30000) {
          await new Promise((r) => requestAnimationFrame(r));
          const done = exprs
            .filter((e) => e.latex.includes("vector"))
            .every((e) => calc.expressionAnalysis?.[e.id]);
          if (done && g.redrawResult !== before) {
            drawn = performance.now() - t0;
            break;
          }
        }
        const errs = Object.entries(calc.expressionAnalysis || {})
          .filter(([, a]) => a.isError)
          .map(([id, a]) => `${id}: ${a.errorMessage}`);
        return { tSet, drawn, errs };
      },
      rows(mode, n)
    );
    await new Promise((r) => setTimeout(r, 1000));
    await page.evaluate(() => {
      window.frames_ = [];
      let last = performance.now();
      const tick = () => {
        const now = performance.now();
        window.frames_.push(now - last);
        last = now;
        window.raf_ = requestAnimationFrame(tick);
      };
      window.raf_ = requestAnimationFrame(tick);
    });
    await page.mouse.move(700, 400);
    await page.mouse.down();
    const t0 = Date.now();
    for (let i = 0; Date.now() - t0 < 2000; i++)
      await page.mouse.move(
        700 + 150 * Math.sin(i / 10),
        400 + 40 * Math.cos(i / 13)
      );
    await page.mouse.up();
    const frames = await page.evaluate(() => {
      cancelAnimationFrame(window.raf_);
      const f = window.frames_.slice(1);
      return {
        fps: (1000 * f.length) / f.reduce((a, b) => a + b, 0),
        worst: Math.max(...f),
      };
    });
    await page.screenshot({
      path: `${__dirname}/../../assets/ode-3d-probe-${mode}-${n}.png`,
    });
    console.log(
      `${mode.padEnd(7)} ${String(n).padStart(5)} arrows:`,
      `setExpressions blocks ${result.tSet.toFixed(0)} ms,`,
      `drawn after ${result.drawn === null ? "> 30 s" : result.drawn.toFixed(0) + " ms"},`,
      `dragging ${frames.fps.toFixed(1)} fps, worst frame ${frames.worst.toFixed(0)} ms`,
      result.errs.length ? `errors: ${result.errs.slice(0, 3).join("; ")}` : "",
      errors.length ? `page errors: ${errors.slice(0, 2).join("; ")}` : ""
    );
    await page.close();
  }
  await browser.close();
})();
