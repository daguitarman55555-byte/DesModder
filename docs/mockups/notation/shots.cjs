/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// The notation mock-up's checks and pictures. Serve docs/mockups first:
//   python -m http.server 8765 --directory docs/mockups
//   node docs/mockups/notation/shots.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const shot = (name) =>
  path.join(ROOT, `docs/assets/notation-mockup-${name}.png`);
const L = String.raw;

let failures = 0;
const check = (ok, what, detail = "") => {
  if (!ok) failures++;
  console.log(ok ? "PASS" : "FAIL", what, detail);
};

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on(
    "console",
    (m) =>
      m.type() === "error" &&
      !/favicon|404/.test(m.text()) &&
      errors.push(m.text())
  );
  const open = async (scene) => {
    if (!(await page.evaluate(() => !!window.calc).catch(() => false))) {
      await page.goto("http://localhost:8765/notation/");
      await page.waitForFunction(() => window.calc, { timeout: 60000 });
    }
    await page.click(`#scenes button[data-scene="${scene}"]`);
    await new Promise((r) => setTimeout(r, 3500));
  };
  const lines = () =>
    page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll(".nt-line")].map((el) => [
          el.dataset.id,
          el.textContent,
        ])
      )
    );
  const helperErrors = () =>
    page.evaluate(() =>
      calc
        .getExpressions()
        .filter((e) => e.id.startsWith("nt-"))
        .map((e) => [e.id, calc.expressionAnalysis[e.id]?.errorMessage])
        .filter(([, m]) => m)
    );

  await open("calculus");
  let l = await lines();
  console.log(JSON.stringify(l, null, 1));
  check(/Symbolic/.test(l.r2) && /2xy/.test(l.r2), "∂f/∂x = 2xy", l.r2);
  check(/Exact/.test(l.r7) && /=0/.test(l.r7), "∇²f = 0, harmonic", l.r7);
  check(/Exact/.test(l.r9) && /=0/.test(l.r9), "∇·F = 0", l.r9);
  check(/Exact/.test(l.r10) && /=2/.test(l.r10), "∇×F = 2", l.r10);
  let bad = await helperErrors();
  check(bad.length === 0, "every drawing evaluates", JSON.stringify(bad));
  await page.screenshot({ path: shot("calculus") });

  await open("names");
  l = await lines();
  console.log(JSON.stringify(l, null, 1));
  bad = await helperErrors();
  check(
    bad.length === 0,
    "every translated name evaluates",
    JSON.stringify(bad)
  );
  check(/35/.test(l.r6 ?? ""), "(7 choose 3) = 35", l.r6);
  check(/210/.test(l.r7 ?? ""), "₇P₃ = 210", l.r7);
  check(/=2/.test(l.r8 ?? ""), "17 mod 5 = 2", l.r8);
  check(/=5/.test(l.r11 ?? ""), "tr A = 5", l.r11);
  await page.screenshot({ path: shot("names") });
  await page.evaluate(() => {
    const p = document.getElementById("panel");
    p.scrollTop = p.scrollHeight;
  });
  await (await page.$("#panel")).screenshot({ path: shot("table") });

  // Typing: words become symbols as they are typed.
  await open("typing");
  const typeInto = async (keys) => {
    await page.evaluate(() => calc.setExpression({ id: "r3", latex: "" }));
    await new Promise((r) => setTimeout(r, 400));
    await page.click(
      '.dcg-expressionitem[expr-id="r3"] .dcg-mq-editable-field'
    );
    await page.keyboard.type(keys, { delay: 70 });
    await new Promise((r) => setTimeout(r, 1200));
    return page.evaluate(() =>
      [
        calc.getExpressions().find((e) => e.id === "r3").latex,
        document.querySelector('.nt-line[data-id="r3"]')?.textContent,
      ].join("  |  ")
    );
  };
  for (const [keys, want] of [
    ["partial f/partial x", L`\frac{∂f}{∂x}`],
    ["nabla f", "∇f"],
    ["del f", "∇f"],
    ["grad f", "∇f"],
    ["div F", L`∇\cdot\overrightarrow{F}`],
    ["curl F", L`∇\times\overrightarrow{F}`],
    ["floor(x)", "⌊x⌋"],
    ["sign(x)", L`\operatorname{sgn}`],
    ["delta", "delta"],
  ]) {
    const got = await typeInto(keys);
    check(got.startsWith(want), `typed "${keys}"`, got);
  }
  await typeInto("partial f/partial x");
  await page.screenshot({ path: shot("typing") });

  check(errors.length === 0, "no page errors", errors.join(" | "));
  console.log(failures ? `${failures} FAILED` : "ALL PASSED");
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
