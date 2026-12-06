/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// ODE Fields as Rafael uses it: the built extension on desmos.com, rows set,
// each row's line, icon and colour read, and a picture of each case.
// Run after `npm run build`:
//   node docs/mockups/ode-3d/ode-live.cjs [case ...]
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");

const CASES = {
  // dailyintegral's problem: y(tan(Γ²(1/4)/(4√(2π)))) = e.
  daily: {
    rows: [
      String.raw`\left(1+x^{2}\right)^{2}\left(yy''-\left(y'\right)^{2}\right)+2x\left(1+x^{2}\right)yy'+2y^{2}\ln\left(y\right)^{3}=0`,
      String.raw`y\left(0\right)=1`,
      String.raw`y'\left(0\right)=1`,
      // Γ(¼) as Desmos writes it: (−¾)!.
      String.raw`y\left(\tan\left(\frac{\left(\left(-\frac{3}{4}\right)!\right)^{2}}{4\sqrt{2\pi}}\right)\right)`,
    ],
    bounds: { left: -1, right: 6, bottom: -0.5, top: 4 },
  },
  logistic: {
    rows: [String.raw`y'=y\left(1-y\right)\left\{0,0.1\right\}`],
    bounds: { left: -2, right: 8, bottom: -0.5, top: 1.5 },
  },
  // The colour of a curve follows its row's colour, changed in Desmos.
  recolour: {
    rows: [String.raw`y'=y\left(1-y\right)\left\{0,0.1\right\}`],
    bounds: { left: -2, right: 8, bottom: -0.5, top: 1.5 },
    recolour: "#2d70b3",
  },
  // A mark every 4 px.
  dense: {
    rows: [String.raw`y'=\sin\left(xy\right)`],
    bounds: { left: -5, right: 5, bottom: -5, top: 5 },
    spacing: 4,
  },
  // ∂T/∂t = ∇²T on [0, π], at a t slider, then over all t at once.
  heat: {
    rows: [
      String.raw`\frac{∂T}{∂t}=∇^{2}T`,
      String.raw`T\left(x,0\right)=x\left(\pi-x\right)+\sin\left(3x\right)`,
      String.raw`T\left(0,t\right)=0`,
      String.raw`T\left(\pi,t\right)=0`,
      "t=0.2",
    ],
    bounds: { left: -0.5, right: 3.7, bottom: -1, top: 3.5 },
  },
  heatmap: {
    rows: [
      String.raw`\frac{∂T}{∂t}=∇^{2}T`,
      String.raw`T\left(x,0\right)=x\left(\pi-x\right)+\sin\left(3x\right)`,
      String.raw`T\left(0,t\right)=0`,
      String.raw`T\left(\pi,t\right)=0`,
      "t=0.2",
    ],
    bounds: { left: -0.5, right: 3.7, bottom: -0.2, top: 2 },
    view: "x–t heatmap",
  },
  // A plucked string: u_tt = u_xx, u_t(x, 0) = 0 assumed.
  wave: {
    rows: [
      String.raw`\frac{∂^{2}u}{∂t^{2}}=\frac{∂^{2}u}{∂x^{2}}`,
      String.raw`u\left(x,0\right)=\max\left(0,1-\left|x-2\right|\right)`,
      String.raw`u\left(0,t\right)=0`,
      String.raw`u\left(6,t\right)=0`,
      "t=1.5",
    ],
    bounds: { left: -0.5, right: 6.5, bottom: -1.5, top: 1.5 },
  },
  // Burgers: characteristics in the (x, t) plane, coloured by u.
  burgers: {
    rows: [
      String.raw`\frac{∂u}{∂t}+u\frac{∂u}{∂x}=0`,
      String.raw`u\left(x,0\right)=e^{-x^{2}}`,
    ],
    bounds: { left: -3, right: 4, bottom: -0.3, top: 3 },
  },
  // A damped pendulum in its phase plane.
  pendulum: {
    rows: [
      String.raw`y''=-\sin\left(y\right)-0.2y'`,
      String.raw`y\left(0\right)=-6`,
      String.raw`y'\left(0\right)=2.6`,
    ],
    bounds: { left: -8, right: 8, bottom: -4, top: 4 },
    view: "Phase plane",
  },
  // Special functions inside ODEs: Γ, a sum, ℒ and nCr.
  special: {
    rows: [
      String.raw`y'=\frac{\sum_{n=1}^{4}\frac{\sin\left(nx\right)}{n}}{\Gamma\left(1.5\right)}-\frac{y}{\binom{4}{2}}`,
      String.raw`y\left(0\right)=1`,
      String.raw`z'=ℒ\left(e^{-t}\cos\left(t\right)\right)\left(x+2\right)-0.3z`,
      String.raw`z\left(0\right)=-1`,
    ],
    bounds: { left: -6, right: 6, bottom: -3, top: 3 },
  },
  // An implicit equation: slopes by root search at every cell.
  implicit: {
    rows: [String.raw`\left(y'\right)^{3}+xy'-y=\sin\left(xy'\right)`],
    bounds: { left: -5, right: 5, bottom: -5, top: 5 },
    pan: true,
  },
  // The same with a start, field and curves, then the curves alone.
  implicitField: {
    rows: [
      String.raw`\left(y'\right)^{3}+xy'-y=\sin\left(xy'\right)`,
      String.raw`y\left(0\right)=1`,
    ],
    bounds: { left: -5, right: 5, bottom: -5, top: 5 },
    pan: true,
  },
  implicitCurve: {
    rows: [
      String.raw`\left(y'\right)^{3}+xy'-y=\sin\left(xy'\right)`,
      String.raw`y\left(0\right)=1`,
    ],
    bounds: { left: -5, right: 5, bottom: -5, top: 5 },
    view: "Curve only",
    pan: true,
  },
  // Clairaut: the lines y = ±x + 1 stop where they touch the envelope.
  clairaut: {
    rows: [
      String.raw`y=xy'+\left(y'\right)^{2}`,
      String.raw`y\left(0\right)=1`,
    ],
    bounds: { left: -5, right: 5, bottom: -5, top: 5 },
    view: "Curve only",
  },
  // KdV: a soliton 2 sech² x moving right at speed 4, the ends joined.
  kdv: {
    rows: [
      String.raw`\frac{∂u}{∂t}+6u\frac{∂u}{∂x}+\frac{∂^{3}u}{∂x^{3}}=0`,
      String.raw`u\left(x,0\right)=\frac{2}{\cosh\left(x+4\right)^{2}}`,
      String.raw`u\left(-10,t\right)=u\left(10,t\right)`,
      "t=1",
    ],
    bounds: { left: -10.5, right: 10.5, bottom: -0.5, top: 2.5 },
  },
  // A beam pinned at both ends: fourth order in x, second in t.
  beam: {
    rows: [
      String.raw`\frac{∂^{2}u}{∂t^{2}}=-\frac{∂^{4}u}{∂x^{4}}`,
      String.raw`u\left(x,0\right)=\sin\left(x\right)+0.3\sin\left(3x\right)`,
      String.raw`u\left(0,t\right)=0`,
      String.raw`u\left(\pi,t\right)=0`,
      "t=0.4",
    ],
    bounds: { left: -0.3, right: 3.5, bottom: -1.5, top: 1.5 },
  },
  // Allen–Cahn: a reaction term that sharpens the start into fronts.
  allenCahn: {
    rows: [
      String.raw`\frac{∂u}{∂t}=0.01\frac{∂^{2}u}{∂x^{2}}+u-u^{3}`,
      String.raw`u\left(x,0\right)=0.5\sin\left(3x\right)`,
      String.raw`u_{x}\left(0,t\right)=0`,
      String.raw`u_{x}\left(\pi,t\right)=0`,
    ],
    bounds: { left: -0.2, right: 3.4, bottom: -0.2, top: 4 },
    view: "x–t heatmap",
  },
  // Heat in the plane, a hot square corner cooling, at the t slider.
  heat2d: {
    rows: [
      String.raw`\frac{∂u}{∂t}=∇^{2}u`,
      String.raw`u\left(x,y,0\right)=e^{-4\left(\left(x-1\right)^{2}+\left(y-1\right)^{2}\right)}`,
      String.raw`u\left(0,y,t\right)=0`,
      String.raw`u\left(3,y,t\right)=0`,
      String.raw`u\left(x,0,t\right)=0`,
      String.raw`u\left(x,3,t\right)=0`,
      "t=0.05",
    ],
    bounds: { left: -0.2, right: 3.2, bottom: -0.2, top: 3.2 },
  },
  // Laplace: a plate held hot along one edge.
  laplace: {
    rows: [
      String.raw`∇^{2}u=0`,
      String.raw`u\left(0,y\right)=0`,
      String.raw`u\left(2,y\right)=0`,
      String.raw`u\left(x,0\right)=0`,
      String.raw`u\left(x,2\right)=\sin\left(\frac{\pi x}{2}\right)`,
    ],
    bounds: { left: -0.2, right: 2.2, bottom: -0.2, top: 2.2 },
  },
};

(async () => {
  const names = process.argv.slice(2).length
    ? process.argv.slice(2)
    : Object.keys(CASES);
  const browser = await puppeteer.launch({
    headless: "new",
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 820 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://www.desmos.com/calculator");
  await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
  await page.evaluate(() => DSM.enablePlugin("ode-fields"));
  await page.waitForFunction(() => DSM.enabledPlugins["ode-fields"]);
  for (const name of names) {
    const c = CASES[name];
    const report = await page.evaluate(async (c) => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      DSM.setPluginSetting("ode-fields", "spacing", c.spacing ?? 32);
      Calc.setBlank();
      Calc.setExpressions(
        c.rows.map((latex, i) => ({ id: `r${i}`, latex, color: "#c74440" }))
      );
      Calc.setMathBounds(c.bounds);
      const plugin = DSM.enabledPlugins["ode-fields"];
      // Each case starts from each row's first view: setBlank clears the
      // rows' saved views with the rest of dsm-metadata.
      for (let i = 0; i < 200 && plugin.diagnostics.fields === 0; i++)
        await wait(50);
      if (c.view) {
        plugin.setView("r0", c.view);
        await wait(300);
      }
      await wait(1500);
      if (c.recolour) {
        Calc.setExpression({ id: "r0", color: c.recolour });
        await wait(800);
      }
      // The canvas's own pixels: which colour the marks and curve are.
      const canvas = document.querySelector("canvas.dsm-ode-canvas");
      const g = canvas.getContext("2d");
      const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
      const tally = {};
      for (let k = 0; k < data.length; k += 4 * 7)
        if (data[k + 3] > 200) {
          const hex = `#${[data[k], data[k + 1], data[k + 2]].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
          tally[hex] = (tally[hex] ?? 0) + 1;
        }
      const colours = Object.entries(tally)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([h]) => h);
      let pan;
      if (c.pan) {
        // Twenty pan steps, timed as a person drags.
        const times = [];
        for (let k = 0; k < 20; k++) {
          const t = performance.now();
          const b = Calc.graphpaperBounds.mathCoordinates;
          Calc.setMathBounds({
            left: b.left + 0.15,
            right: b.right + 0.15,
            bottom: b.bottom,
            top: b.top,
          });
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r))
          );
          times.push(performance.now() - t);
        }
        times.sort((a, b) => a - b);
        pan = {
          medianFrameMs: Math.round(times[10]),
          worstFrameMs: Math.round(times[19]),
          renderMs: Math.round(plugin.diagnostics.renderMilliseconds),
        };
      }
      return {
        segments: plugin.diagnostics.segments,
        curves: plugin.diagnostics.curves,
        colours,
        pan,
        rows: c.rows.map((_, i) => {
          const row = document.querySelector(`[expr-id="r${i}"]`);
          return {
            line:
              row?.querySelector(".dsm-ode-row-status")?.textContent ?? null,
            icon: !!row?.querySelector(
              ".dcg-expression-icon-container .dcg-popover-with-anchor"
            ),
            desmos: Calc.expressionAnalysis[`r${i}`]?.errorMessage ?? "ok",
            value: Calc.expressionAnalysis[`r${i}`]?.evaluation?.value,
            shown:
              row?.querySelector(".dcg-evaluation")?.textContent ?? undefined,
            status: plugin.statusText?.(`r${i}`),
          };
        }),
      };
    }, c);
    console.log(`=== ${name}`);
    console.log(JSON.stringify(report));
    if (name === "logistic") {
      // The button under the row adds the exact solution as its own row.
      await page.click('[expr-id="r0"] .dsm-ode-add-button');
      await new Promise((r) => setTimeout(r, 800));
      const added = await page.evaluate(() =>
        Calc.getExpressions().find((e) => e.id === "ode-exact-r0")
      );
      console.log(
        added ? "PASS" : "FAIL",
        "Add exact solution →",
        JSON.stringify(added?.latex)
      );
    }
    await page.screenshot({
      path: path.join(ROOT, `docs/assets/ode-live-${name}.png`),
    });
  }
  console.log(
    errors.length ? `Page errors:\n${errors.join("\n")}` : "No page errors."
  );
  await browser.close();
})();
