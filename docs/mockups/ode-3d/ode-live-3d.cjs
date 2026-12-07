/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// ODE Fields on desmos.com/3d with the built extension: a second-order ODE
// as a direction field in (x, y, y′), the heat equation as a surface
// T(x, t), and Burgers' characteristics lifted to the u they carry.
// Run after `npm run build`:
//   node docs/mockups/ode-3d/ode-live-3d.cjs [case ...]
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");

const CASES = {
  spring: [
    String.raw`y''=-y-0.25y'+\cos\left(x\right)`,
    String.raw`y\left(0\right)=1`,
    String.raw`y'\left(0\right)=0.5`,
  ],
  heat: [
    String.raw`\frac{∂T}{∂t}=∇^{2}T`,
    String.raw`T\left(x,0\right)=5e^{-x^{2}}`,
    "t=1",
  ],
  burgers: [
    String.raw`\frac{∂u}{∂t}+u\frac{∂u}{∂x}=0`,
    String.raw`u\left(x,0\right)=3e^{-x^{2}}`,
  ],
  // Laplace on a plate, hot along its top edge: the surface z = u(x, y).
  laplace: [
    String.raw`∇^{2}u=0`,
    String.raw`u\left(-5,y\right)=0`,
    String.raw`u\left(5,y\right)=0`,
    String.raw`u\left(x,-5\right)=0`,
    String.raw`u\left(x,5\right)=5\sin\left(\frac{\pi\left(x+5\right)}{10}\right)`,
  ],
  // Two rows solved together: each draws its own surface, u(x, t) and
  // v(x, t), from one run.
  system: [
    String.raw`u_{t}=u_{xx}-v`,
    String.raw`v_{t}=v_{xx}+u`,
    String.raw`u\left(x,0\right)=5e^{-x^{2}}`,
    String.raw`v\left(x,0\right)=0`,
  ],
  // Heat in the plane at the slider's time.
  heat2d: [
    String.raw`\frac{∂u}{∂t}=∇^{2}u`,
    String.raw`u\left(x,y,0\right)=8e^{-\frac{x^{2}+y^{2}}{2}}`,
    String.raw`u\left(-6,y,t\right)=0`,
    String.raw`u\left(6,y,t\right)=0`,
    String.raw`u\left(x,-6,t\right)=0`,
    String.raw`u\left(x,6,t\right)=0`,
    "t=0.5",
  ],
};

(async () => {
  const names = process.argv.slice(2).length
    ? process.argv.slice(2)
    : Object.keys(CASES);
  const browser = await puppeteer.launch({
    headless: "new",
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 820 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://www.desmos.com/3d");
  await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
  await page.evaluate(() => DSM.enablePlugin("ode-fields"));
  await page.waitForFunction(() => DSM.enabledPlugins["ode-fields"]);
  for (const name of names) {
    const rows = CASES[name];
    const report = await page.evaluate(async (rows) => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      Calc.setBlank();
      Calc.setExpressions(
        rows.map((latex, i) => ({ id: `r${i}`, latex, color: "#c74440" }))
      );
      await wait(4000);
      const plugin = DSM.enabledPlugins["ode-fields"];
      const helpers = Calc.getExpressions().filter((e) =>
        e.id.startsWith("ode3d-")
      );
      return {
        helpers: helpers.length,
        errors: helpers
          .map((e) => Calc.expressionAnalysis[e.id]?.errorMessage)
          .filter(Boolean)
          .slice(0, 3),
        settings: ["xmin", "xmax", "ymin", "ymax", "zmin", "zmax"].map(
          (k) => Calc.settings[k]
        ),
        status: rows.map((_, i) => plugin.statusText(`r${i}`)),
      };
    }, rows);
    console.log(`=== ${name}`);
    console.log(JSON.stringify(report));
    // Software WebGL can lag the helpers by a few seconds.
    await new Promise((r) => setTimeout(r, 4000));
    await page.screenshot({
      path: path.join(ROOT, `docs/assets/ode-live-3d-${name}.png`),
    });
  }
  console.log(
    errors.length ? `Page errors:\n${errors.join("\n")}` : "No page errors."
  );
  await browser.close();
})();
