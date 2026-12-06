/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// The pencil menu as Rafael uses it: the built extension on desmos.com, a
// row's pencil tapped, settings changed in the menu, then checked in the
// drawing, in the graph's saved state, through undo and through Reset.
// Run after `npm run build`:
//   node docs/mockups/edit-menu/menu-live.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");
const shot = (name) =>
  path.join(ROOT, `docs/assets/edit-menu-live-${name}.png`);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok, what, detail = "") => {
  if (!ok) failures++;
  console.log(ok ? "PASS" : "FAIL", what, detail);
};

(async () => {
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

  const setRows = (rows, bounds) =>
    page.evaluate(
      async (rows, bounds) => {
        Calc.setBlank();
        Calc.setExpressions(
          rows.map((latex, i) => ({ id: `r${i}`, latex, color: "#c74440" }))
        );
        Calc.setMathBounds(bounds);
        const plugin = DSM.enabledPlugins["ode-fields"];
        for (let i = 0; i < 200 && plugin.diagnostics.fields === 0; i++)
          await new Promise((r) => setTimeout(r, 50));
        await new Promise((r) => setTimeout(r, 1200));
      },
      rows,
      bounds
    );
  const state = () =>
    page.evaluate(() => {
      const plugin = DSM.enabledPlugins["ode-fields"];
      const note = Calc.getState().expressions.list.find(
        (e) => e.id === "dsm-metadata"
      );
      return {
        saved: note
          ? (JSON.parse(note.text).expressions?.r0?.odeFields ?? null)
          : null,
        status: plugin.statusText("r0"),
        segments: plugin.diagnostics.segments,
        curves: plugin.diagnostics.curves,
        menu: !!document.querySelector(".dsm-ode-menu"),
      };
    });
  const clickText = async (text) => {
    const ok = await page.evaluate((text) => {
      const b = [...document.querySelectorAll(".dsm-ode-menu button")].find(
        (b) => b.textContent.trim() === text
      );
      b?.click();
      return !!b;
    }, text);
    await wait(700);
    return ok;
  };
  const typeInto = async (label, value) => {
    await page.evaluate(
      (label, value) => {
        const input = [
          ...document.querySelectorAll(".dsm-ode-menu input[type=number]"),
        ].find((i) => i.getAttribute("aria-label") === label);
        input.value = String(value);
        input.dispatchEvent(new Event("change"));
      },
      label,
      value
    );
    await wait(700);
  };

  // 1. A slope field with a curve: the pencil, the menu.
  await setRows([String.raw`y'=\sin\left(xy\right)\left\{0,1\right\}`], {
    left: -6,
    right: 6,
    bottom: -4,
    top: 4,
  });
  const before = await state();
  check(
    before.segments > 200 && before.curves === 1,
    "field and curve drawn",
    JSON.stringify(before)
  );
  check(
    (await page.$('[expr-id="r0"] [data-ode-pencil]')) !== null,
    "the row has a pencil"
  );
  await page.click('[expr-id="r0"] [data-ode-pencil]');
  await wait(500);
  check((await state()).menu, "the pencil opens the menu");
  await page.screenshot({ path: shot("open") });

  // 2. Curves only: no field, the curve stays, saved with the row.
  await clickText("Curves only");
  let s = await state();
  check(
    s.segments === 0 && s.curves === 1 && s.saved?.show === "curves",
    "Curves only hides the field and is saved",
    JSON.stringify(s)
  );
  await page.screenshot({ path: shot("curves-only") });

  // 3. Back to both; a coarser field and a wider curve, on the Look tab.
  await clickText("Field and curves");
  await typeInto("Spacing", 60);
  await typeInto("Curve width", 6);
  s = await state();
  check(
    s.saved?.spacing === 60 &&
      s.saved?.curveWidth === 6 &&
      !("show" in s.saved),
    "spacing and curve width saved; Show back at its default is not stored",
    JSON.stringify(s.saved)
  );
  check(
    s.segments > 0 && s.segments < before.segments / 2,
    "coarser field",
    `${before.segments} → ${s.segments}`
  );

  // 4. The curves' x range, on the Curves tab.
  await clickText("Curves");
  await typeInto("Trace curves for x from … to …: from", -2);
  await typeInto("Trace curves for x from … to …: to", 2);
  s = await state();
  check(
    s.saved?.xFrom === -2 && s.saved?.xTo === 2,
    "x range saved",
    JSON.stringify(s.saved)
  );
  await page.screenshot({ path: shot("range") });

  // 5. Saved with the graph: through getState and setState.
  const round = await page.evaluate(async () => {
    const st = Calc.getState();
    Calc.setBlank();
    await new Promise((r) => setTimeout(r, 300));
    Calc.setState(st);
    await new Promise((r) => setTimeout(r, 1500));
    const plugin = DSM.enabledPlugins["ode-fields"];
    return plugin.rowSettings("r0");
  });
  check(
    round.spacing === 60 && round.xFrom === -2 && round.curveWidth === 6,
    "the settings come back with the graph",
    JSON.stringify(round)
  );
  check(!(await state()).menu, "the menu closed when its row went away");

  // 6. Undo takes back the last change.
  await page.click('[expr-id="r0"] [data-ode-pencil]');
  await wait(400);
  await clickText("Colour");
  await clickText("On"); // Shade by steepness
  const shaded = (await state()).saved;
  await page.evaluate(() => Calc.undo());
  await wait(800);
  const undone = (await state()).saved;
  check(
    shaded?.speedColor === true &&
      undone?.speedColor === undefined &&
      undone?.spacing === 60,
    "undo takes back one change",
    `${JSON.stringify(shaded)} → ${JSON.stringify(undone)}`
  );

  // 6b. Use for all: the row's settings become the plugin's defaults, and
  // the row keeps only what is its alone, its x range.
  await clickText("Use for all");
  const defaults = await page.evaluate(() => ({
    spacing: DSM.pluginSettings["ode-fields"].spacing,
    curveWidth: DSM.pluginSettings["ode-fields"].curveWidth,
  }));
  s = await state();
  check(
    defaults.spacing === 60 &&
      defaults.curveWidth === 6 &&
      JSON.stringify(s.saved) === JSON.stringify({ xFrom: -2, xTo: 2 }),
    "Use for all makes the row's settings the plugin's, keeping its x range",
    `${JSON.stringify(defaults)} · row ${JSON.stringify(s.saved)}`
  );
  check(
    s.segments > 0 && s.segments < before.segments / 2,
    "and the row still draws with them, now as defaults",
    `${s.segments} marks`
  );
  await page.evaluate(() => {
    DSM.setPluginSetting("ode-fields", "spacing", 32);
    DSM.setPluginSetting("ode-fields", "curveWidth", 2.5);
  });
  await wait(500);

  // 7. Reset removes the row's own settings.
  await clickText("Reset this row to the plugin's settings");
  s = await state();
  check(
    s.saved === null,
    "Reset leaves nothing saved",
    JSON.stringify(s.saved)
  );
  await page.keyboard.press("Escape");
  await wait(300);
  check(!(await state()).menu, "Escape closes the menu");

  // 8. Heat in the plane: pinned and symmetric colours, separately.
  await setRows(
    [
      String.raw`\frac{∂u}{∂t}=∇^{2}u`,
      String.raw`u\left(x,y,0\right)=e^{-4\left(\left(x-1\right)^{2}+\left(y-1\right)^{2}\right)}`,
      String.raw`u\left(0,y,t\right)=0`,
      String.raw`u\left(3,y,t\right)=0`,
      String.raw`u\left(x,0,t\right)=0`,
      String.raw`u\left(x,3,t\right)=0`,
      "t=0.05",
    ],
    { left: -0.2, right: 3.2, bottom: -0.2, top: 3.2 }
  );
  await page.click('[expr-id="r0"] [data-ode-pencil]');
  await wait(400);
  await clickText("Pinned");
  await typeInto("u from … to …: from", 0);
  await typeInto("u from … to …: to", 2);
  await clickText("On"); // Centre on 0
  s = await state();
  check(
    s.saved?.scale === "pinned" &&
      s.saved?.lo === 0 &&
      s.saved?.hi === 2 &&
      s.saved?.symmetric === true,
    "pinned 0 to 2 and centred on 0, both kept",
    JSON.stringify(s.saved)
  );
  await page.screenshot({ path: shot("heat-pinned") });

  check(errors.length === 0, "no page errors", errors.join("\n"));
  console.log(failures ? `${failures} failed` : "All passed.");
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
