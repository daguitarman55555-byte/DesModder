/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Nine dailyintegral.com problems typed into Desmos with the built
// extension (dist), as a student would, to see what each row answers.
// Prints every row's status and value; pictures go to the scratch folder
// given as the first argument, or docs/assets.
//   npm run build && node docs/mockups/vector-rows/daily-problems-live.cjs [dir] [case ...]
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");
const L = String.raw;
const [dir = path.join(ROOT, "docs/assets"), ...only] = process.argv.slice(2);

const CASES = {
  easyDE: [
    L`f''\left(x\right)+2f\left(x\right)=f'\left(x\right)+1`,
    L`f\left(0\right)=0.5`,
    L`f'\left(0\right)=0.5`,
    L`-\frac{f\left(x\right)}{e^{i\pi}}=\sqrt{\frac{e}{7}}\sin\left(\sqrt{\frac{7}{4}}\right)+\frac{1}{2}`,
  ],
  mediumDE: [
    L`y''+e^{-x}y'-y=e^{-x}\cosh\left(x\right)`,
    L`y\left(0\right)=1`,
    L`y''\left(0\right)=0`,
    L`\phi=\frac{1+\sqrt{5}}{2}`,
    L`y\left(\ln\left(\phi\right)\right)`,
  ],
  hardDE: [
    L`\frac{y'}{1+y^{2}}=\arctan\left(\frac{1}{\operatorname{floor}\left(x\right)^{2}+\operatorname{floor}\left(x\right)+1}\right)`,
    L`y\left(1\right)=0`,
    L`y\left(1000\right)`,
  ],
  hardDerivative: [
    L`f\left(x\right)=\sum_{n=1}^{\infty}\left(\operatorname{Li}_{2}\left(\frac{1+x}{1-x}\right)-\operatorname{Li}_{2}\left(\frac{1}{1-x}\right)\right)^{n}`,
    L`f'\left(-1\right)`,
  ],
  beginner: [
    L`\int_{\frac{\pi}{2}}^{\pi}\sin^{2}\left(x\right)\left(\csc^{2}\left(x\right)+\cot^{2}\left(x\right)\right)dx`,
    L`\int_{ }^{ }\sin^{2}\left(x\right)\left(\csc^{2}\left(x\right)+\cot^{2}\left(x\right)\right)dx`,
  ],
  easyIntegral: [
    L`A=\begin{bmatrix}\ln\left(x\right)+\sqrt{\ln\left(x\right)}&\frac{1}{x\ln\left(x\right)}\\\ln\left(\ln\left(x\right)\right)&\frac{1}{x+x\sqrt{\ln\left(x\right)}}\end{bmatrix}`,
    L`\int_{e}^{e^{2}}\det\left(A\right)dx`,
    L`\int_{ }^{ }\det\left(A\right)dx`,
    L`\det\left(A\right)`,
  ],
  mediumIntegral: [
    L`\int_{0}^{\frac{\pi}{4}}\frac{1-\tan\left(x\right)}{1-\sin\left(x\right)}dx`,
    L`\int_{ }^{ }\frac{1-\tan\left(x\right)}{1-\sin\left(x\right)}dx`,
  ],
  hardIntegral: [
    L`\int_{-\infty}^{\infty}\frac{1}{\left(1-x^{2}-2x\operatorname{BR}\left(x\right)+\left(\operatorname{BR}\left(x\right)\right)^{10}\right)^{3}}dx`,
  ],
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
  await page.evaluate(() => {
    DSM.enablePlugin("vector-rows");
    DSM.enablePlugin("ode-fields");
  });
  await page.waitForFunction(
    () => DSM.enabledPlugins["vector-rows"] && DSM.enabledPlugins["ode-fields"]
  );
  const names = only.length ? only : Object.keys(CASES);
  for (const name of names) {
    if (name === "typing") continue;
    const rows = CASES[name];
    const report = await page.evaluate(async (rows) => {
      Calc.setBlank();
      Calc.setExpressions(
        rows.map((latex, i) => ({ id: `r${i}`, latex, color: "#2d70b3" }))
      );
      await new Promise((r) => setTimeout(r, 8000));
      const vr = DSM.enabledPlugins["vector-rows"];
      const ode = DSM.enabledPlugins["ode-fields"];
      return rows.map((_, i) => {
        const id = `r${i}`;
        const a = Calc.expressionAnalysis[id] ?? {};
        const line = vr.lineFor(id);
        return {
          id,
          error: a.isError ? a.errorMessage : undefined,
          value: a.evaluation?.value,
          vr: line && {
            label: line.label,
            exact: line.exact,
            note: line.note,
            error: line.error,
          },
          ode: ode.statusText(id) || undefined,
        };
      });
    }, rows);
    console.log(`=== ${name}`);
    for (const r of report) console.log(JSON.stringify(r));
    await page.screenshot({ path: path.join(dir, `daily-${name}.png`) });
  }
  if (!only.length || only.includes("typing")) {
    // del f, then delta, typed key by key.
    await page.evaluate(() => {
      Calc.setBlank();
      Calc.setExpressions([
        { id: "a", latex: "" },
        { id: "b", latex: "" },
      ]);
    });
    await new Promise((r) => setTimeout(r, 1000));
    const type = async (id, text) => {
      await page.click(
        `.dcg-expressionitem[expr-id="${id}"] .dcg-mq-editable-field`
      );
      await page.keyboard.type(text, { delay: 80 });
      await new Promise((r) => setTimeout(r, 1500));
    };
    await type("a", "del f");
    await type("b", "delta=2");
    const typed = await page.evaluate(() => ({
      rows: Calc.getExpressions().map((e) => e.latex),
      line: DSM.enabledPlugins["vector-rows"].lineFor("a"),
    }));
    console.log("=== typing");
    console.log(JSON.stringify(typed));
    await page.screenshot({ path: path.join(dir, "daily-typing.png") });
  }
  console.log(
    errors.length ? `Page errors:\n${errors.join("\n")}` : "No page errors."
  );
  await browser.close();
})();
