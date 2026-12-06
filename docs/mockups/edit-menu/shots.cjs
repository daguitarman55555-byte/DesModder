/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Pictures of the edit-menu mock-up: closed, an ODE row's menu, a PDE row's.
//   node docs/mockups/edit-menu/shots.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const url = `file://${path.join(__dirname, "index.html")}`;

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 820 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  const shot = (name) =>
    page.screenshot({
      path: path.join(ROOT, `docs/assets/edit-menu-${name}.png`),
    });
  const click = async (selector) => {
    await page.click(selector);
    await new Promise((r) => setTimeout(r, 150));
  };
  await shot("closed");
  // Row 1, the ODE: Colour tab, coloured by steepness in Viridis.
  await click(".row:nth-of-type(2) .pencil");
  await click('#menu [data-tab="1"]');
  await click('#menu [data-key="colourBy"] [data-v="Steepness"]');
  await click('#menu [data-tab="1"]');
  await shot("ode-colour");
  await click('#menu [data-tab="0"]');
  await click('#menu [data-key="view"] [data-v="Curve only"]');
  await click('#menu [data-tab="0"]');
  await shot("ode-curve-only");
  // Row 2, the PDE in the plane: diverging scale, symmetric about 0.
  await click(".row:nth-of-type(3) .pencil");
  await click('#menu [data-key="palette"] [data-v="Diverging at 0"]');
  await click('#menu [data-key="range"] [data-v="Symmetric"]');
  await shot("pde-colour");
  await click('#menu [data-tab="1"]');
  await shot("pde-domain");
  console.log(
    errors.length ? `Page errors:\n${errors.join("\n")}` : "No page errors."
  );
  await browser.close();
})();
