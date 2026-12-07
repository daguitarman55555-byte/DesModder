/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// The functions named by Greek letters, typed key by key into desmos.com
// with the built extension (dist): Γ, ψ, ζ and Beta drawn as β. Checks the
// values Desmos gives, that Beta shows β, and that a β slider still works
// beside it (the row keeps Beta, so β stays a free variable).
//   npm run build && node docs/mockups/notation/greek-live.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");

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
  await page.setViewport({ width: 1300, height: 860 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://www.desmos.com/calculator");
  await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
  await page.evaluate(() => {
    DSM.enablePlugin("physics-lab");
    DSM.enablePlugin("vector-rows");
  });
  await page.waitForFunction(
    () => DSM.enabledPlugins["physics-lab"] && DSM.enabledPlugins["vector-rows"]
  );
  await page.evaluate(() => Calc.setBlank());

  // Each typed on its own new line, as a student would.
  const ROWS = [
    ["Gamma(5)", 24],
    ["psi(1)", -0.5772156649],
    ["zeta(2)", Math.PI ** 2 / 6],
    ["Beta(2,3)", 1 / 12],
    ["beta=2", 2],
    ["Beta(beta,1)", 1 / 2],
  ];
  for (const [i, [keys]] of ROWS.entries()) {
    await page.evaluate((id) => Calc.setExpression({ id, latex: "" }), `g${i}`);
    const field = `.dcg-expressionitem[expr-id="g${i}"] .dcg-mq-editable-field`;
    await page.waitForSelector(field, { timeout: 15000 });
    await page.click(field);
    await page.keyboard.type(keys, { delay: 70 });
    await page.keyboard.press("Escape");
    await new Promise((r) => setTimeout(r, 600));
  }
  await new Promise((r) => setTimeout(r, 3000));
  const rows = await page.evaluate((n) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const id = `g${i}`;
      const e = Calc.getExpressions().find((x) => x.id === id);
      const a = Calc.expressionAnalysis[id] ?? {};
      const field = document.querySelector(
        `.dcg-expressionitem[expr-id="${id}"] .dcg-mq-root-block`
      );
      // What the name reads as on screen: the glyph where one is drawn.
      const name = [
        ...(field?.querySelectorAll("var.dcg-mq-operator-name") ?? []),
      ]
        .filter((el) => getComputedStyle(el).display !== "none")
        .map((el) => el.getAttribute("data-dsm-glyph") ?? el.textContent)
        .join("");
      out.push({
        latex: e?.latex,
        value: a.evaluation?.value,
        error: a.isError ? a.errorMessage : undefined,
        name,
      });
    }
    return out;
  }, ROWS.length);
  for (const [i, [keys, want]] of ROWS.entries()) {
    const r = rows[i];
    check(
      !r.error && Math.abs(Number(r.value) - want) < 1e-6,
      `typed "${keys}" = ${want}`,
      `${r.latex} → ${r.value ?? r.error}`
    );
  }
  check(rows[3].name === "β", "Beta drawn as β", JSON.stringify(rows[3].name));
  check(
    /\\operatorname\{Beta\}/.test(rows[3].latex ?? ""),
    "the row keeps Beta",
    rows[3].latex
  );
  check(rows[0].latex.startsWith("\\Gamma"), "Gamma typed as Γ", rows[0].latex);
  check(rows[1].latex.startsWith("\\psi"), "psi typed as ψ", rows[1].latex);
  check(rows[2].latex.startsWith("\\zeta"), "zeta typed as ζ", rows[2].latex);
  check(rows[4].latex.startsWith("\\beta"), "beta typed as β", rows[4].latex);
  check(errors.length === 0, "no page errors", errors.join(" | "));
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/notation-greek-functions.png"),
    clip: { x: 0, y: 40, width: 480, height: 470 },
  });
  await browser.close();
  console.log(failures ? `${failures} FAILED` : "ALL PASSED");
  process.exitCode = failures ? 1 : 0;
})();
