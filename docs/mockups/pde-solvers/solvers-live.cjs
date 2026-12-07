/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// The PDE time steppers on desmos.com with the built extension (dist): each
// row's status names the method Auto picked, the heat row's values are
// checked against e^{−t} sin x, and the row's pencil switches it to
// Crank–Nicolson, with pictures for docs/assets.
//   npm run build && node docs/mockups/pde-solvers/solvers-live.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");
const L = String.raw;

let failures = 0;
const check = (ok, what, detail = "") => {
  if (!ok) failures++;
  console.log(ok ? "PASS" : "FAIL", what, detail);
};

const WALLS = [
  L`u\left(x,0\right)=\sin\left(x\right)`,
  L`u\left(0,t\right)=0`,
  L`u\left(\pi,t\right)=0`,
];
const LINE = { left: -0.4, right: 3.6, bottom: -0.3, top: 1.2 };
const SCENES = [
  { name: "heat", rows: [L`u_{t}=u_{xx}`, ...WALLS, "t=1"], expect: "ETDRK4" },
  {
    name: "beam",
    rows: [L`u_{t}=-u_{xxxx}`, ...WALLS, "t=0.5"],
    expect: "ETDRK4",
  },
  {
    name: "diffusion-by-u",
    rows: [L`u_{t}=\left(1+u^{2}\right)u_{xx}`, ...WALLS, "t=0.5"],
    expect: "Crank–Nicolson",
  },
  {
    name: "wave",
    rows: [L`u_{tt}=u_{xx}`, ...WALLS, L`u_{t}\left(x,0\right)=0`, "t=2"],
    expect: "RK4",
  },
  {
    name: "dispersion",
    rows: [
      L`u_{t}=-u_{xxx}`,
      L`u\left(x,0\right)=\sin\left(x\right)`,
      L`u\left(0,t\right)=u\left(2\pi,t\right)`,
      "t=1",
    ],
    bounds: { left: -0.5, right: 6.8, bottom: -1.4, top: 1.4 },
    expect: "ETDRK4",
  },
  {
    name: "plane",
    rows: [
      L`u_{t}=u_{xx}+u_{yy}`,
      L`u\left(x,y,0\right)=\sin\left(x\right)\sin\left(y\right)`,
      L`u\left(0,y,t\right)=0`,
      L`u\left(\pi,y,t\right)=0`,
      L`u\left(x,0,t\right)=0`,
      L`u\left(x,\pi,t\right)=0`,
      "t=0.25",
    ],
    bounds: { left: -0.5, right: 3.7, bottom: -0.4, top: 3.6 },
    expect: "ETDRK4",
  },
];

/** The row's status once its run has finished, naming `method` if given. */
const settle = async (page, method = "") => {
  for (let k = 0; k < 120; k++) {
    const text = await page.evaluate(() =>
      DSM.enabledPlugins["ode-fields"].statusText("r0")
    );
    if (
      text &&
      /\d+ steps?/.test(text) &&
      !/solving/.test(text) &&
      text.includes(method)
    )
      return text;
    await new Promise((r) => setTimeout(r, 250));
  }
  return page.evaluate(() => DSM.enabledPlugins["ode-fields"].statusText("r0"));
};

(async () => {
  const browser = await puppeteer.launch({
    headless: "new",
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 860 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://www.desmos.com/calculator");
  await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
  await page.evaluate(() => DSM.enablePlugin("ode-fields"));
  await page.waitForFunction(() => DSM.enabledPlugins["ode-fields"]);

  for (const scene of SCENES) {
    await page.evaluate(
      ({ rows, bounds }) => {
        Calc.setBlank();
        Calc.setExpressions(rows.map((latex, i) => ({ id: `r${i}`, latex })));
        Calc.setMathBounds(bounds);
      },
      { rows: scene.rows, bounds: scene.bounds ?? LINE }
    );
    const status = await settle(page, `${scene.expect},`);
    check(
      status.includes(`${scene.expect},`),
      `${scene.name}: Auto picks ${scene.expect}`,
      status
    );
    if (scene.name === "heat") {
      // u(x, 1) = e^{−1} sin x, to the grid's accuracy.
      const worst = await page.evaluate(() => {
        const { run } = DSM.enabledPlugins["ode-fields"].runs.get("r0");
        const last = run.snapshots[run.snapshots.length - 1];
        let w = 0;
        run.xs.forEach((x, i) => {
          w = Math.max(w, Math.abs(last[i] - Math.exp(-run.t) * Math.sin(x)));
        });
        return { w, t: run.t };
      });
      check(
        worst.t === 1 && worst.w < 1e-4,
        "heat matches e^{−t} sin x",
        JSON.stringify(worst)
      );
      await page.screenshot({
        path: path.join(ROOT, "docs/assets/pde-solver-auto.png"),
      });
      // The pencil, the Solving tab, Crank–Nicolson.
      await page.click('[data-ode-pencil="r0"]');
      await page.waitForSelector(".dsm-ode-menu");
      await page.evaluate(() => {
        const tab = [
          ...document.querySelectorAll(".dsm-ode-menu-tabs button"),
        ].find((b) => b.textContent === "Solving");
        tab.click();
      });
      await page.evaluate(() => {
        const b = [
          ...document.querySelectorAll(".dsm-ode-menu-seg button"),
        ].find((x) => x.textContent === "Crank–Nicolson");
        b.click();
      });
      const cn = await settle(page, "Crank–Nicolson,");
      check(
        cn.includes("Crank–Nicolson,") && !cn.includes("Auto"),
        "the pencil switches the row to Crank–Nicolson",
        cn
      );
      const saved = await page.evaluate(() =>
        DSM.enabledPlugins["ode-fields"].rowSettings("r0")
      );
      check(
        saved.solver === "cn",
        "the choice is saved with the row",
        JSON.stringify(saved)
      );
      await page.screenshot({
        path: path.join(ROOT, "docs/assets/pde-solver-menu.png"),
      });
      await page.keyboard.press("Escape");
    }
  }
  check(errors.length === 0, "no page errors", errors.join(" | "));
  await browser.close();
  console.log(failures ? `\n${failures} failed` : "\nall passed");
  process.exit(failures ? 1 : 0);
})();
