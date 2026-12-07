/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Types ∇ and ∂ by name on the real desmos.com calculators, with real key
// events one at a time, through the watcher in src/symbolic/operatorTyping.ts
// bundled as it is. Checks each row's LaTeX, that a typed symbol survives
// editing and save and reload, and that ordinary words are left alone.
//   node docs/mockups/ode-3d/typing-operators.cjs
const puppeteer = require("puppeteer");
const esbuild = require("esbuild");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const CASES = [
  // [keys, expected row LaTeX]. Desmos keeps a typed space as a backslash
  // and a space.
  ["nablaf", "∇f"],
  ["gradf", "∇f"],
  ["partialu", "∂u"],
  ["delu", "∂u"],
  ["paru", "∂u"],
  // A space right after a swapped symbol is not typed (2026-12-06): it
  // would put only f on the top of ∂ f/∂x.
  ["nabla f", "∇f"],
  ["pars", "∂s"],
  ["delt+u", "∂t+u"],
  ["delx", "∂x"],
  // After a letter, a trigger needs a space to start its word, and the
  // space before it stays: the cost of counting triggers only as whole words.
  ["u partial x", String.raw`u\ ∂x`],
  ["upartialx", "upartialx"],
  ["spare", "spare"],
  ["theta", String.raw`\theta`],
  ["delta", String.raw`\delta`],
  ["delta+delx", String.raw`\delta+∂x`],
];

(async () => {
  const bundle = await esbuild.build({
    entryPoints: [path.join(ROOT, "src/symbolic/operatorTyping.ts")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "OperatorTyping",
  });
  const code = bundle.outputFiles[0].text;
  const browser = await puppeteer.launch({ headless: true });
  let failures = 0;
  for (const url of [
    "https://www.desmos.com/calculator",
    "https://www.desmos.com/3d",
  ]) {
    const where = url.split("/").pop().padEnd(10);
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(url, { timeout: 60000 });
    await page.waitForFunction(() => window.Calc?.controller, {
      timeout: 60000,
    });
    await new Promise((r) => setTimeout(r, 1500));
    await page.evaluate(code);
    // Committed as notationInstall.ts commits.
    await page.evaluate(() =>
      window.OperatorTyping.watchOperatorTyping(document, (id, latex) => {
        const row = Calc.getExpressions().find((e) => e.id === id);
        if (row && row.latex !== latex) Calc.setExpression({ id, latex });
      })
    );
    const typeRow = async (keys) => {
      await page.evaluate(() => {
        Calc.setBlank();
        Calc.setExpression({ id: "t", latex: "" });
      });
      await page.waitForSelector(
        ".dcg-expressionitem.dcg-mathitem .dcg-math-field"
      );
      const ta = await page.$(
        ".dcg-expressionitem.dcg-mathitem .dcg-math-field"
      );
      await ta.click();
      for (const k of keys) await page.keyboard.type(k, { delay: 35 });
      await new Promise((r) => setTimeout(r, 500));
      return page.evaluate(() => Calc.getExpressions()[0].latex);
    };
    for (const [keys, expected] of CASES) {
      const latex = await typeRow(keys);
      const ok = latex === expected;
      if (!ok) failures++;
      console.log(
        where,
        ok ? "PASS" : "FAIL",
        `typed ${JSON.stringify(keys).padEnd(15)} → ${JSON.stringify(latex)}`,
        ok ? "" : `(expected ${JSON.stringify(expected)})`
      );
    }
    // ∂f/∂x as a student types it; then edited, saved and reloaded.
    const frac = await typeRow([..."partialf/delx"]);
    await page.keyboard.press("End");
    for (const k of "+1") await page.keyboard.type(k, { delay: 35 });
    await new Promise((r) => setTimeout(r, 400));
    const kept = await page.evaluate(() => {
      const edited = Calc.getExpressions()[0].latex;
      Calc.setState(Calc.getState());
      return { edited, reloaded: Calc.getExpressions()[0].latex };
    });
    const ok =
      frac === "\\frac{∂f}{∂x}" &&
      kept.edited === "\\frac{∂f}{∂x+1}" &&
      kept.reloaded === kept.edited;
    if (!ok) failures++;
    console.log(
      where,
      ok ? "PASS" : "FAIL",
      `∂f/∂x typed ${JSON.stringify(frac)}, edited ${JSON.stringify(kept.edited)}, reloaded ${JSON.stringify(kept.reloaded)}`
    );
    await page.screenshot({
      path: path.join(
        ROOT,
        `docs/assets/ode-3d-typed-partial-${where.trim()}.png`
      ),
      clip: { x: 0, y: 40, width: 460, height: 120 },
    });
    await page.close();
  }
  await browser.close();
  console.log(failures ? `${failures} FAILED` : "all passed");
  process.exitCode = failures ? 1 : 0;
})();
