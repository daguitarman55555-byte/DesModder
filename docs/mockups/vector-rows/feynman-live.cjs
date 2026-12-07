/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Feynman's technique in rows, on the graphing calculator with the built
// extension (dist): a parameter's integral worked out by differentiating
// under the integral sign, I′ of a function defined by an integral, and the
// definite integrals the theorems settle without an antiderivative.
//   npm run build && node docs/mockups/vector-rows/feynman-live.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");
const L = String.raw;
const shot = (name) => path.join(ROOT, `docs/assets/vector-rows-${name}.png`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
const check = (ok, what, detail = "") => {
  if (!ok) failures++;
  console.log(ok ? "PASS" : "FAIL", what, detail);
};

// [row, label, a value the answer must have (with a = 2 where it has a),
// or a function of x for a derivative row, checked at x = 3]
const ROWS = [
  [
    L`I\left(t\right)=\int_{0}^{1}\frac{x^{t}-1}{\ln\left(x\right)}dx`,
    "Symbolic",
  ],
  [L`I'\left(x\right)`, "Symbolic", 1 / 4],
  [
    L`\int_{0}^{1}\frac{x^{a}-1}{\ln\left(x\right)}dx`,
    "Symbolic",
    L`\ln\left|a+1\right|`,
  ],
  ["a=2"],
  [L`\int_{0}^{1}\frac{x^{2}-1}{\ln\left(x\right)}dx`, "Exact", Math.log(3)],
  [
    L`\int_{0}^{\infty}e^{-x}\frac{\sin\left(x\right)}{x}dx`,
    "Exact",
    Math.PI / 4,
  ],
  [
    L`\int_{0}^{\infty}\frac{\arctan\left(2x\right)-\arctan\left(x\right)}{x}dx`,
    "Exact",
    (Math.PI / 2) * Math.log(2),
  ],
];

(async () => {
  const browser = await puppeteer.launch({
    headless: "new",
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 900 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://www.desmos.com/calculator");
  await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
  await page.evaluate(() => DSM.enablePlugin("vector-rows"));
  await page.waitForFunction(() => DSM.enabledPlugins["vector-rows"]);
  await page.evaluate((rows) => {
    Calc.setBlank();
    Calc.setExpressions(rows.map(([latex], i) => ({ id: `r${i}`, latex })));
  }, ROWS);
  await wait(4000);
  const out = await page.evaluate(
    (n) =>
      Array.from({ length: n }, (_, i) => ({
        line: DSM.enabledPlugins["vector-rows"].lineFor(`r${i}`),
        error: Calc.expressionAnalysis[`r${i}`]?.isError === true,
      })),
    ROWS.length
  );
  // An answer's value, by Desmos itself, with x = 3 and a = 2.
  const valueOf = (latex) =>
    page.evaluate(
      (latex) =>
        new Promise((resolve) => {
          // with x = 3 only where there is an x: with nothing to bind,
          // Desmos gives no value.
          const hasX = /(?<![a-zA-Z\\])x(?![a-zA-Z])/.test(latex);
          const h = Calc.HelperExpression({
            latex: hasX
              ? `\\left(${latex}\\right)\\operatorname{with}x=3`
              : latex,
          });
          h.observe("numericValue", () => {
            if (Number.isFinite(h.numericValue)) resolve(h.numericValue);
          });
          setTimeout(() => resolve(h.numericValue), 2500);
        }),
      latex
    );
  for (const [i, [latex, label, value]] of ROWS.entries()) {
    if (label === undefined) continue;
    const o = out[i];
    let ok = o.line?.label === label && !o.error;
    let got;
    // A string is the answer's LaTeX: a helper gives no value for an
    // answer in a slider's letter.
    if (ok && typeof value === "string") ok = o.line.exact === value;
    else if (ok && value !== undefined) {
      got = await valueOf(o.line.exact);
      ok = Math.abs(got - value) < 1e-9;
    }
    check(ok, latex, JSON.stringify({ ...o, got }));
  }
  await page.screenshot({ path: shot("feynman") });
  check(errors.length === 0, "no page errors", errors.join(" | "));
  await browser.close();
  console.log(failures ? `${failures} failed` : "All passed.");
  process.exit(failures ? 1 : 0);
})();
