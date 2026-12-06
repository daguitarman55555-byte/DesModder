/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Derivatives and antiderivatives typed into rows, on the graphing
// calculator: f′(x), d/dx f(x), df/dx and unbounded ∫ … dx, each with its
// symbolic answer under the row, and every one drawn, with or without a
// formula. Run after `npm run build`:
//   node docs/mockups/vector-rows/calculus-live.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");
const shot = (name) => path.join(ROOT, `docs/assets/calculus-rows-${name}.png`);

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
  let page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 820 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://www.desmos.com/calculator");
  await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
  await page.evaluate(() => DSM.enablePlugin("vector-rows"));
  await page.waitForFunction(() => DSM.enabledPlugins["vector-rows"]);

  const setRows = (rows) =>
    page.evaluate(async (rows) => {
      Calc.setBlank();
      Calc.setExpressions(
        rows.map((latex, i) => ({ id: `r${i}`, latex, color: "#2d70b3" }))
      );
      await new Promise((r) => setTimeout(r, 3000));
    }, rows);
  const report = () =>
    page.evaluate(() => {
      const plugin = DSM.enabledPlugins["vector-rows"];
      const sketches = Calc.controller.grapher2d?.graphSketches ?? {};
      return Calc.getExpressions().map((e) => {
        const a = Calc.expressionAnalysis[e.id] ?? {};
        const line = plugin.lineFor(e.id);
        return {
          id: e.id,
          error: a.isError ? a.errorMessage : undefined,
          exact: line?.exact,
          note: line?.note,
          label: line?.label,
          drawn: (sketches[e.id]?.branches?.length ?? 0) > 0,
        };
      });
    });

  await setRows([
    String.raw`f\left(x\right)=x^{2}\sin x`,
    String.raw`f'\left(x\right)`,
    String.raw`\frac{df}{dx}`,
    String.raw`\frac{d}{dx}f\left(x\right)`,
    String.raw`\frac{d}{dx}\left(e^{2x}\cos x\right)`,
  ]);
  let r = await report();
  console.log(JSON.stringify(r, null, 1));
  const d = String.raw`2x\sin\left(x\right)+x^{2}\cos\left(x\right)`;
  const sameDerivative = (e) =>
    e === d || e === String.raw`x^{2}\cos\left(x\right)+2x\sin\left(x\right)`;
  check(sameDerivative(r[1].exact), "f′(x) worked out", r[1].exact);
  check(!r[1].error && r[1].drawn, "f′(x) drawn by Desmos", r[1].error);
  check(sameDerivative(r[2].exact), "df/dx worked out", r[2].exact);
  check(
    !r[2].error && r[2].drawn,
    "df/dx drawn, though Desmos refuses it alone",
    r[2].error
  );
  check(sameDerivative(r[3].exact), "d/dx f(x) worked out", r[3].exact);
  check(
    r[4].exact !== undefined && /e\^\{2x\}/.test(r[4].exact) && r[4].drawn,
    "d/dx of an expression",
    r[4].exact
  );
  await page.screenshot({ path: shot("derivatives") });

  await setRows([
    String.raw`\int_{ }^{ }x\cos xdx`,
    String.raw`\int_{ }^{ }\frac{1}{x}dx`,
    String.raw`\int_{ }^{ }e^{-x^{2}}dx`,
    String.raw`\int_{ }^{ }\frac{\sin x}{x}dx`,
  ]);
  r = await report();
  console.log(JSON.stringify(r, null, 1));
  check(
    /x\\sin\\left\(x\\right\)/.test(r[0].exact ?? "") &&
      /\\cos\\left\(x\\right\)/.test(r[0].exact ?? "") &&
      !/operatorname/.test(r[0].exact ?? "") &&
      /\+C$/.test(r[0].exact ?? ""),
    "∫ x cos x dx = x sin x + cos x + C",
    r[0].exact
  );
  check(
    r[0].label === "Symbolic" && r[0].note === undefined,
    "one word, Symbolic, and no explanation",
    JSON.stringify([r[0].label, r[0].note])
  );
  check(!r[0].error && r[0].drawn, "and drawn", r[0].error);
  check(/\\ln/.test(r[1].exact ?? ""), "∫ 1/x dx has a logarithm", r[1].exact);
  check(r[1].drawn && !r[1].error, "and is drawn", r[1].error);
  check(
    /erf/.test(r[2].exact ?? "") && r[2].label === "Symbolic",
    "∫ e^(−x²) dx in erf",
    r[2].exact
  );
  check(r[2].drawn && !r[2].error, "and drawn", r[2].error);
  check(
    /\\operatorname\{Si\}/.test(r[3].exact ?? ""),
    "∫ sin x / x dx = Si(x)",
    r[3].exact
  );
  check(
    r[3].drawn && !r[3].error,
    "and drawn, Si defined behind the scenes",
    r[3].error
  );
  // The empty bound boxes are hidden while the row is not selected.
  const boxes = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.dcg-expressionitem[expr-id="r0"] .dcg-mq-int .dcg-mq-empty'
      ),
    ].map((e) => e.getBoundingClientRect().width)
  );
  check(
    boxes.length > 0 && boxes.every((w) => w === 0),
    "its empty bound boxes are hidden",
    JSON.stringify(boxes)
  );
  await page.screenshot({ path: shot("antiderivatives") });

  await setRows([
    String.raw`\int_{0}^{1}x^{2}dx`,
    String.raw`\int_{0}^{1}\int_{0}^{x}xydydx`,
    String.raw`\int_{-1}^{1}\frac{1}{x^{2}}dx`,
    String.raw`\int_{0}^{1}\int_{ }^{ }xtdxdt`,
    String.raw`\int_{ }^{ }\sin\left(\sin x\right)dx`,
    String.raw`\int_{ }^{ }x^{x}dx`,
    String.raw`\int_{0}^{1}e^{x^{2}}dx`,
  ]);
  r = await report();
  console.log(JSON.stringify(r, null, 1));
  check(
    r[0].label === "Exact" && r[0].exact === String.raw`\frac{1}{3}`,
    "∫₀¹ x² dx: Exact 1/3",
    JSON.stringify([r[0].label, r[0].exact])
  );
  check(!r[0].error, "Desmos evaluates the row itself", r[0].error);
  check(
    r[1].label === "Exact" && r[1].exact === String.raw`\frac{1}{8}`,
    "∫₀¹∫₀ˣ xy dy dx: Exact 1/8",
    JSON.stringify([r[1].label, r[1].exact])
  );
  check(
    r[2].label === "Numerical" && r[2].exact === undefined,
    "∫₋₁¹ 1/x² dx: no false exact value across the pole",
    JSON.stringify([r[2].label, r[2].exact])
  );
  check(
    r[3].label === "Symbolic" && r[3].drawn && !r[3].error,
    "∫₀¹∫ xt dx dt: Symbolic x²/4, drawn",
    JSON.stringify([r[3].label, r[3].exact, r[3].error])
  );
  check(
    r[4].label === "Series" &&
      /\\ldots\+C$/.test(r[4].exact ?? "") &&
      r[4].drawn &&
      !r[4].error,
    "∫ sin(sin x) dx: a Taylor series, drawn",
    JSON.stringify([r[4].label, r[4].exact, r[4].error])
  );
  check(
    r[5].label === "Numerical" && r[5].drawn && !r[5].error,
    "∫ xˣ dx: Numerical, drawn by Desmos",
    JSON.stringify([r[5].label, r[5].error])
  );
  check(
    r[6].label === "Exact" &&
      /erfi/.test(r[6].exact ?? "") &&
      !/erfi\}\\left\(0/.test(r[6].exact ?? ""),
    "∫₀¹ e^(x²) dx: Exact, in erfi",
    JSON.stringify([r[6].label, r[6].exact])
  );
  await page.screenshot({ path: shot("definite-and-double") });

  // Typed key by key: f(x) = ln x, then df/dx.
  await page.evaluate(() => {
    Calc.setBlank();
    Calc.setExpression({ id: "f", latex: String.raw`f\left(x\right)=\ln x` });
    Calc.setExpression({ id: "t", latex: "" });
  });
  await new Promise((res) => setTimeout(res, 1000));
  await page.click('.dcg-expressionitem[expr-id="t"] .dcg-mq-editable-field');
  await page.keyboard.type("df/dx", { delay: 60 });
  await new Promise((res) => setTimeout(res, 2500));
  const typed = await page.evaluate(() => ({
    latex: Calc.getExpressions()[1].latex,
    exact: DSM.enabledPlugins["vector-rows"].lineFor("t")?.exact,
    error: Calc.expressionAnalysis.t?.isError,
  }));
  check(
    typed.latex === String.raw`\frac{df}{dx}` &&
      typed.exact === String.raw`\frac{1}{x}` &&
      !typed.error,
    "df/dx typed key by key: 1/x",
    JSON.stringify(typed)
  );
  await page.screenshot({ path: shot("typed") });

  // A double antiderivative is a surface: z = x²y²/4 on /3d.
  // A tab of its own: /calculator to /3d in one tab may never finish.
  page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 820 });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://www.desmos.com/3d");
  await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
  await page.evaluate(() => DSM.enablePlugin("vector-rows"));
  await page.waitForFunction(() => DSM.enabledPlugins["vector-rows"]);
  await setRows([String.raw`\int_{ }^{ }\int_{ }^{ }xy\ dx\ dy`]);
  r = await report();
  console.log(JSON.stringify(r, null, 1));
  check(
    r[0].label === "Symbolic" && /\+C$/.test(r[0].exact ?? "") && !r[0].error,
    "∫∫ xy dx dy on /3d: Symbolic, drawn as a surface",
    JSON.stringify([r[0].label, r[0].exact, r[0].error])
  );
  await page.screenshot({ path: shot("double-3d") });

  check(errors.length === 0, "no page errors", errors.join(" | "));
  console.log(failures ? `${failures} FAILED` : "ALL PASSED");
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
