/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Drives the transforms mock-up's rows and saves the pictures.
//   python -m http.server 8765 --directory docs/mockups   (in another shell)
//   node docs/mockups/transforms/shots.cjs
const puppeteer = require("puppeteer");
const path = require("path");

const URL = "http://localhost:8765/transforms/";
const OUT = path.join(__dirname, "../../assets");

// Each picture shows one transform row; the rest are hidden.
const SHOTS = [
  {
    name: "laplace",
    // G, as row r1 already names F.
    latex: String.raw`G\left(s\right)=ℒ\left(t^{2}e^{-t}\right)`,
    bounds: { left: -2, right: 8, bottom: -0.5, top: 2.5 },
  },
  {
    name: "inverse-laplace",
    latex: String.raw`ℒ^{-1}\left(\frac{1}{s^{2}+2s+5}\right)`,
    bounds: { left: -2, right: 8, bottom: -0.3, top: 0.4 },
  },
  {
    name: "fourier-imaginary",
    latex: String.raw`ℱ\left(te^{-\left|t\right|}\right)`,
    bounds: { left: -6, right: 6, bottom: -1.2, top: 1.2 },
  },
  {
    name: "fourier-delta",
    latex: String.raw`ℱ\left(\cos\left(3t\right)\right)`,
    bounds: { left: -6, right: 6, bottom: -1, top: 4 },
  },
  {
    name: "numerical-only",
    latex: String.raw`ℒ\left(e^{-t^{3}}\right)`,
    bounds: { left: -1, right: 10, bottom: -0.2, top: 1.2 },
  },
  {
    name: "z",
    latex: String.raw`\operatorname{ztrans}\left(0.8^{n}\cos\left(n\right)\right)`,
    bounds: { left: -1, right: 12, bottom: -1, top: 3 },
  },
];

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 1400, height: 850 });
  await page.goto(URL);
  await page.waitForFunction(
    () => document.querySelectorAll(".tf-status").length >= 5,
    { timeout: 30000 }
  );
  await page.evaluate(() =>
    document
      .querySelector('[aria-label="Dismiss trial API key notice"]')
      ?.click()
  );
  for (const { name, latex, bounds } of SHOTS) {
    await page.evaluate(
      (latex, bounds) => {
        for (const id of ["r1", "r3", "r4", "r5"])
          calc.setExpression({ id, hidden: true });
        calc.setExpression({ id: "r2", latex, hidden: false });
        calc.setMathBounds(bounds);
      },
      latex,
      bounds
    );
    await page.waitForFunction(
      (latex) => {
        const row = document.querySelector('[expr-id="r2"] .tf-status');
        return row && row.dataset.key?.startsWith(`${latex}|`);
      },
      { timeout: 30000 },
      latex
    );
    await new Promise((r) => setTimeout(r, 1200));
    await page.screenshot({ path: path.join(OUT, `transforms-${name}.png`) });
    const status = await page.$eval(
      '[expr-id="r2"] .tf-status',
      (b) => `${b.textContent}: ${b.querySelector(".badge")?.title ?? ""}`
    );
    console.log(`=== ${name}\n${latex}\n${status}`);
  }
  console.log(
    errors.length ? `\nPage errors:\n${errors.join("\n")}` : "\nNo page errors."
  );
  await browser.close();
})();
