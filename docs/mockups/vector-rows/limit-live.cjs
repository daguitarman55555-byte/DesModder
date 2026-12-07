/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Limit rows on the graphing calculator with the built extension (dist):
// li then m typed with real keys becomes the lim operator, and lim rows are
// worked out by the limit engine instead of being a Desmos error.
//   npm run build && node docs/mockups/vector-rows/limit-live.cjs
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

const CASES = [
  [
    L`\lim_{x\to0}\frac{\sin\left(3x\right)}{\sin\left(5x\right)}`,
    "Exact",
    0.6,
  ],
  [L`\lim_{x\to0^{+}}x\ln\left(x\right)`, "Exact", 0],
  [L`\lim_{x\to\infty}\left(1+\frac{1}{x}\right)^{x}`, "Exact", Math.E],
  [L`\lim_{x\to0}\sin\left(\frac{1}{x}\right)`, "No limit"],
  [L`\lim_{x\to0}\frac{1}{x}`, "No limit"],
  [L`\lim_{x\to\infty}\frac{x^{2}}{e^{x}}`, "Exact", 0],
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

  // ---- typing ---------------------------------------------------------------
  // Each: the keys (→ is ArrowRight, out of the subscript), the row it must
  // read, and the answer.
  const TYPED = [
    // li alone stays letters; the m that follows makes lim.
    [["li"], "li", undefined],
    [["m_x->2", "→", "x^2", "→", "+3"], L`\lim_{x\to2}x^{2}+3`, "7"],
    [["lim_x->inf", "→", "1/x"], L`\lim_{x\to\infty}\frac{1}{x}`, "0"],
    [["lim_x->0+", "→", "x^x"], L`\lim_{x\to0^{+}}x^{x}`, "1"],
    [["lim_t->-inf", "→", "e^t"], L`\lim_{t\to-\infty}e^{t}`, "0"],
  ];
  const typedRow = () =>
    page.evaluate(() => ({
      latex: Calc.getExpressions().find((e) => e.id === "typed")?.latex,
      line: DSM.enabledPlugins["vector-rows"].lineFor("typed"),
      error: Calc.expressionAnalysis.typed?.isError === true,
    }));
  const field = `.dcg-expressionitem[expr-id="typed"] .dcg-math-field`;
  for (const [i, [keys, latex, answer]] of TYPED.entries()) {
    // The first two run on: li is typed, then m.
    if (i !== 1) {
      await page.evaluate(() => {
        Calc.setBlank();
        Calc.setExpression({ id: "typed", latex: "" });
      });
      await page.waitForSelector(field);
      await page.click(field);
    }
    for (const k of keys)
      if (k === "→") await page.keyboard.press("ArrowRight");
      else await page.keyboard.type(k, { delay: 60 });
    await wait(answer === undefined ? 300 : 1500);
    const row = await typedRow();
    const ok =
      row.latex?.replace(/\s/g, "") === latex.replace(/\s/g, "") &&
      (answer === undefined ||
        (row.line?.label === "Exact" &&
          row.line.exact === answer &&
          !row.error));
    check(ok, `typed ${keys.join(" ")}`, JSON.stringify(row));
    if (i === 1) await page.screenshot({ path: shot("limit-typed") });
  }
  await page.keyboard.press("Escape");

  // ---- the cases ----------------------------------------------------------------
  await page.evaluate((rows) => {
    Calc.setBlank();
    Calc.setExpressions(rows.map(([latex], i) => ({ id: `r${i}`, latex })));
  }, CASES);
  await wait(3000);
  const out = await page.evaluate(
    (n) =>
      Array.from({ length: n }, (_, i) => ({
        line: DSM.enabledPlugins["vector-rows"].lineFor(`r${i}`),
        value: Calc.expressionAnalysis[`r${i}`]?.evaluation?.value,
        error: Calc.expressionAnalysis[`r${i}`]?.isError === true,
      })),
    CASES.length
  );
  out.forEach((o, i) => {
    const [latex, label, value] = CASES[i];
    const ok =
      o.line?.label === label &&
      !o.error &&
      (value === undefined || Math.abs(o.value - value) < 1e-9);
    check(ok, latex, JSON.stringify(o));
  });
  await page.screenshot({ path: shot("limit-rows") });

  check(errors.length === 0, "no page errors", errors.join(" | "));
  await browser.close();
  console.log(failures ? `${failures} failed` : "All passed.");
  process.exit(failures ? 1 : 0);
})();
