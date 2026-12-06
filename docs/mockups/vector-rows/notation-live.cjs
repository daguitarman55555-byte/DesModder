/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Textbook notation, ∂ and ∇ typed into rows, live on desmos.com: the
// rows keep ⌊x⌋, sgn x, the stacked binomial, ∂f/∂x, ∇f …, the evaluator
// gets Desmos's own spellings, and ∂ and ∇ are worked out under the row.
// Run after `npm run build`:
//   node docs/mockups/vector-rows/notation-live.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");
const shot = (name) => path.join(ROOT, `docs/assets/notation-rows-${name}.png`);
const L = String.raw;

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
  let page;
  const errors = [];
  const open = async (url) => {
    page = await browser.newPage();
    await page.setViewport({ width: 1300, height: 860 });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
    await page.evaluate(() => DSM.enablePlugin("vector-rows"));
    await page.waitForFunction(() => DSM.enabledPlugins["vector-rows"]);
  };
  const setRows = (rows) =>
    page.evaluate(async (rows) => {
      Calc.setBlank();
      Calc.setExpressions(
        rows.map((latex, i) => ({ id: `r${i}`, latex, color: "#2d70b3" }))
      );
      await new Promise((r) => setTimeout(r, 3500));
    }, rows);
  const report = () =>
    page.evaluate(() => {
      const plugin = DSM.enabledPlugins["vector-rows"];
      return Calc.getExpressions().map((e) => {
        const a = Calc.expressionAnalysis[e.id] ?? {};
        const line = plugin.lineFor(e.id);
        return {
          id: e.id,
          latex: e.latex,
          error: a.isError ? a.errorMessage : undefined,
          value: a.evaluation?.value,
          label: line?.label,
          exact: line?.exact,
          lineError: line?.error,
        };
      });
    });

  // ---- ∂ and ∇ on the plane -------------------------------------------------
  await open("https://www.desmos.com/calculator");
  await setRows([
    L`f\left(x,y\right)=x^{2}y-\frac{y^{3}}{3}`,
    L`\frac{∂f}{∂x}`,
    L`\frac{∂f}{∂y}`,
    L`\frac{∂^{2}f}{∂x∂y}`,
    L`\frac{∂}{∂x}\sin\left(xy\right)`,
    "∇f",
    "∇^{2}f",
    L`\overrightarrow{F}\left(x,y\right)=\left\langle -y,x\right\rangle`,
    L`∇\cdot\overrightarrow{F}`,
    L`∇\times\overrightarrow{F}`,
    "∇g",
  ]);
  let r = await report();
  console.log(JSON.stringify(r, null, 1));
  check(/^2xy$/.test(r[1].exact ?? ""), "∂f/∂x = 2xy", r[1].exact);
  check(r[1].label === "Symbolic", "∂f/∂x is Symbolic", r[1].label);
  check(
    /x\^\{2\}-y\^\{2\}/.test(r[2].exact ?? ""),
    "∂f/∂y = x²−y²",
    r[2].exact
  );
  check(r[3].exact === "2x", "∂²f/∂x∂y = 2x", r[3].exact);
  check(/\\cos/.test(r[4].exact ?? ""), "∂/∂x sin(xy)", r[4].exact);
  check(
    /langle 2xy,x\^\{2\}-y\^\{2\}/.test(r[5].exact ?? ""),
    "∇f = ⟨2xy, x²−y²⟩",
    r[5].exact
  );
  check(r[6].label === "Exact" && r[6].exact === "0", "∇²f = 0", r[6].exact);
  check(r[8].label === "Exact" && r[8].exact === "0", "∇·F = 0", r[8].exact);
  check(r[9].label === "Exact" && r[9].exact === "2", "∇×F = 2", r[9].exact);
  check(
    /Define g/.test(r[10].lineError ?? ""),
    "∇g undefined",
    r[10].lineError
  );
  check(
    r.slice(0, 10).every((e) => !e.error),
    "no Desmos errors on ∂ and ∇ rows",
    JSON.stringify(r.filter((e) => e.error).map((e) => [e.id, e.error]))
  );
  const arrows = await page.evaluate(
    () =>
      (Calc.controller.grapher2d?.graphSketches?.r5?.branches?.length ?? 0) > 0
  );
  check(arrows, "∇f drawn as arrows");
  await page.screenshot({ path: shot("nabla") });

  // ---- names -----------------------------------------------------------------
  // The shared notation: ⌊x⌋ and the stacked binomial read as floor and nCr;
  // floor, sign and trace drawn as ⌊⌋, sgn and tr; Aᵀ a transpose.
  await setRows([
    "⌊2.7⌋",
    "⌈2.1⌉",
    L`\operatorname{sign}\left(-3\right)`,
    L`\binom{7}{3}`,
    L`A=\begin{bmatrix}1&2\\3&4\end{bmatrix}`,
    L`\operatorname{trace}\left(A\right)`,
    "A^{T}",
    L`y=\operatorname{floor}\left(x\right)`,
  ]);
  r = await report();
  console.log(JSON.stringify(r, null, 1));
  const v = (i) => Number(r[i].value);
  check(v(0) === 2, "⌊2.7⌋ = 2", r[0].value);
  check(v(1) === 3, "⌈2.1⌉ = 3", r[1].value);
  check(v(2) === -1, "sgn(−3) = −1", r[2].value);
  check(v(3) === 35, "binomial (7 3) = 35", r[3].value);
  check(v(5) === 5, "tr A = 5", r[5].value);
  check(!r[6].error, "Aᵀ evaluates as a transpose", r[6].error);
  const shown = await page.evaluate(() =>
    Object.fromEntries(
      ["r2", "r5", "r7"].map((id) => {
        const field = document.querySelector(
          `.dcg-expressionitem[expr-id="${id}"] .dcg-mq-root-block`
        );
        const letters = [
          ...(field?.querySelectorAll("var.dcg-mq-operator-name") ?? []),
        ]
          .filter((el) => getComputedStyle(el).display !== "none")
          .map((el) => el.textContent)
          .join("");
        return [id, letters];
      })
    )
  );
  check(shown.r2 === "sgn", "sign drawn as sgn", shown.r2);
  check(shown.r5 === "tr", "trace drawn as tr", shown.r5);
  check(shown.r7 === "", "floor drawn as ⌊ ⌋", shown.r7);
  await page.screenshot({ path: shot("names") });

  // ---- typing ----------------------------------------------------------------
  const typeInto = async (keys) => {
    await page.evaluate(() => {
      Calc.setBlank();
      Calc.setExpression({ id: "t", latex: "" });
    });
    await new Promise((r) => setTimeout(r, 500));
    await page.click('.dcg-expressionitem[expr-id="t"] .dcg-mq-editable-field');
    await page.keyboard.type(keys, { delay: 70 });
    // Leave the row: the field's arrow after ∇· and ∇× comes then.
    await page.keyboard.press("Enter");
    await new Promise((r) => setTimeout(r, 1200));
    return page.evaluate(
      () => Calc.getExpressions().find((e) => e.id === "t").latex
    );
  };
  for (const [keys, want] of [
    ["partial f/partial x", L`\frac{∂f}{∂x}`],
    ["del f/del y", L`\frac{∂f}{∂y}`],
    ["nabla f", "∇f"],
    ["grad f", "∇f"],
    ["div F", L`∇\cdot\overrightarrow{F}`],
    ["curl F", L`∇\times\overrightarrow{F}`],
    ["nCr(7", L`\binom{7}{`],
    ["delta", "delta"],
    [
      "vec(arrow)=<1,2>",
      L`\overrightarrow{arrow}=\left\langle 1,2\right\rangle`,
    ],
  ]) {
    const got = (await typeInto(keys)).replace(/ /g, "");
    check(got.startsWith(want.replace(/ /g, "")), `typed "${keys}"`, got);
  }

  // ---- ∂ and ∇ in space -------------------------------------------------------
  await page.close();
  await open("https://www.desmos.com/3d");
  await setRows([
    L`f\left(x,y\right)=x^{2}y`,
    L`\frac{∂f}{∂x}`,
    L`g\left(x,y,z\right)=xyz`,
    "∇g",
    L`\overrightarrow{F}\left(x,y,z\right)=\left\langle -y,x,z\right\rangle`,
    L`∇\times\overrightarrow{F}`,
    L`∇\cdot\overrightarrow{F}`,
  ]);
  r = await report();
  console.log(JSON.stringify(r, null, 1));
  check(
    r[1].exact === "2xy" && !r[1].error,
    "3D ∂f/∂x = 2xy, drawn",
    `${r[1].exact} ${r[1].error ?? ""} ${r[1].lineError ?? ""}`
  );
  check(/langle yz,xz,xy/.test(r[3].exact ?? ""), "3D ∇g", r[3].exact);
  check(/langle 0,0,2/.test(r[5].exact ?? ""), "3D ∇×F = ⟨0,0,2⟩", r[5].exact);
  check(r[6].exact === "1", "3D ∇·F = 1", r[6].exact);
  check(
    r.every((e) => !e.error),
    "no Desmos errors in space",
    JSON.stringify(r.filter((e) => e.error).map((e) => [e.id, e.error]))
  );
  await page.screenshot({ path: shot("space") });

  check(errors.length === 0, "no page errors", errors.join(" | "));
  console.log(failures ? `${failures} FAILED` : "ALL PASSED");
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
