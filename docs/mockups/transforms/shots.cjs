/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Drives the transforms mock-up through its main paths and saves the pictures.
//   python -m http.server 8765 --directory docs/mockups   (in another shell)
//   node docs/mockups/transforms/shots.cjs
const puppeteer = require("puppeteer");
const path = require("path");

const URL = "http://localhost:8765/transforms/";
const OUT = path.join(__dirname, "../../assets");

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 1400, height: 850 });
  await page.goto(URL);
  await page.waitForFunction(
    () => document.querySelector("#out .verdict") !== null,
    {
      timeout: 30000,
    }
  );
  await page.evaluate(() =>
    document
      .querySelector('[aria-label="Dismiss trial API key notice"]')
      ?.click()
  );
  // Typed as a person types it, keystroke by keystroke: laplace becomes ℒ,
  // ^-1 after it the inverse.
  const typeKeys = async (steps) => {
    await page.evaluate((steps) => {
      field.latex("");
      for (const [kind, text] of steps)
        kind === "type" ? field.typedText(text) : field.keystroke(text);
    }, steps);
    await new Promise((r) => setTimeout(r, 1500));
  };
  const shot = async (name) => {
    await new Promise((r) => setTimeout(r, 600));
    await page.screenshot({ path: path.join(OUT, `transforms-${name}.png`) });
    const text = await page.$eval("#out", (p) => p.innerText.slice(0, 400));
    const latex = await page.evaluate(() => field.latex());
    console.log(`\n=== ${name}\n${latex}\n${text.replace(/\n+/g, " | ")}`);
  };

  await typeKeys([
    ["type", "laplace"],
    ["type", "("],
    ["type", "t^2"],
    ["key", "Right"],
    ["type", "e^-t"],
  ]);
  await shot("laplace");

  await typeKeys([
    ["type", "laplace"],
    ["type", "^-1"],
    ["key", "Right"],
    ["type", "(1/(s^2+2s+5"],
  ]);
  await shot("inverse-laplace");

  await typeKeys([
    ["type", "fourier"],
    ["type", "(te^-|t"],
  ]);
  await shot("fourier-imaginary");

  await typeKeys([
    ["type", "fourier"],
    ["type", "(cos(3t"],
  ]);
  await shot("fourier-delta");

  await typeKeys([
    ["type", "laplace"],
    ["type", "(e^-t^3"],
  ]);
  await shot("numerical-only");

  await typeKeys([
    ["type", "ztrans(0.8^n"],
    ["key", "Right"],
    ["type", "cos(n"],
  ]);
  await shot("z");

  console.log(
    errors.length ? `\nPage errors:\n${errors.join("\n")}` : "\nNo page errors."
  );
  await browser.close();
})();
