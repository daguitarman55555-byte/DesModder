/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Types every symbol the plugins give by name on the real desmos.com
// calculator, with real key events, through src/symbolic/notationInstall.ts
// bundled as it is: the row's LaTeX, what Desmos makes of it, and a picture.
//   node docs/mockups/ode-3d/typing-notation.cjs
const puppeteer = require("puppeteer");
const esbuild = require("esbuild");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
// [name, keys (→ presses the right arrow, as a person leaves a fraction or
// an exponent), expected row LaTeX, whether Desmos must evaluate it, how many
// brackets must be drawn as floor or ceiling]. floor and ceil stay Desmos's
// own in the row: only their drawing changes.
const CASES = [
  [
    "floor",
    "y=floor(x/2",
    String.raw`y=\operatorname{floor}\left(\frac{x}{2}\right)`,
    true,
    1,
  ],
  [
    "ceil",
    "y=ceil(x",
    String.raw`y=\operatorname{ceil}\left(x\right)`,
    true,
    1,
  ],
  [
    "nested",
    "y=floor(ceil(x→/3",
    String.raw`y=\operatorname{floor}\left(\frac{\operatorname{ceil}\left(x\right)}{3}\right)`,
    true,
    2,
  ],
  ["binomial", "nCr(5", String.raw`\binom{5}{ }`, false, 0],
  ["nabla", "gradf", "∇f", false, 0],
  ["partial", "delT/delt→", String.raw`\frac{∂T}{∂t}`, false, 0],
  ["heat", "delT/delt→=grad^2→T", String.raw`\frac{∂T}{∂t}=∇^{2}T`, false, 0],
];

(async () => {
  const bundle = await esbuild.build({
    entryPoints: [path.join(ROOT, "src/symbolic/notationInstall.ts")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "Notation",
  });
  const code = bundle.outputFiles[0].text;
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 720 });
  await page.goto("https://www.desmos.com/calculator", { timeout: 60000 });
  await page.waitForFunction(() => window.Calc?.controller, {
    timeout: 60000,
  });
  await new Promise((r) => setTimeout(r, 1500));
  await page.evaluate(code);
  await page.evaluate(() => window.Notation.useNotation("test", Calc));
  let failures = 0;
  const typeRow = async (keys, extra = []) => {
    await page.evaluate(() => {
      Calc.setBlank();
      Calc.setExpression({ id: "t", latex: "" });
    });
    await page.waitForSelector(
      ".dcg-expressionitem.dcg-mathitem .dcg-math-field"
    );
    const ta = await page.$(".dcg-expressionitem.dcg-mathitem .dcg-math-field");
    await ta.click();
    for (const k of keys)
      if (k === "→") await page.keyboard.press("ArrowRight");
      else await page.keyboard.type(k, { delay: 35 });
    for (const k of extra) await page.keyboard.press(k);
    await new Promise((r) => setTimeout(r, 700));
    return page.evaluate(() => {
      const [e] = Calc.getExpressions();
      return {
        latex: e.latex,
        analysis: Calc.expressionAnalysis[e.id],
        drawn: document.querySelectorAll(
          ".dcg-expressionitem [data-dsm-notation]"
        ).length,
        hiddenLetters: document.querySelectorAll(
          ".dcg-expressionitem .dsm-notation-hidden"
        ).length,
      };
    });
  };
  for (const [name, keys, expected, evaluates, brackets] of CASES) {
    const { latex, analysis, drawn, hiddenLetters } = await typeRow(keys);
    const ok =
      latex === expected &&
      (!evaluates || analysis?.isError === false) &&
      drawn === brackets;
    if (brackets)
      console.log(`  ${drawn} drawn, ${hiddenLetters} letters hidden`);
    if (!ok) failures++;
    console.log(
      ok ? "PASS" : "FAIL",
      `${name.padEnd(9)} typed ${JSON.stringify(keys).padEnd(22)} → ${JSON.stringify(latex)}`,
      analysis?.isError ? `Desmos: ${analysis.errorMessage}` : "",
      ok ? "" : `(expected ${JSON.stringify(expected)})`
    );
    await page.screenshot({
      path: path.join(ROOT, `docs/assets/notation-${name}.png`),
      clip: { x: 0, y: 40, width: 1100, height: 420 },
    });
  }
  // The binomial's second slot, then evaluated.
  const { latex, analysis } = await typeRow("nCr(5", ["ArrowDown"]);
  await page.keyboard.type("2", { delay: 35 });
  await new Promise((r) => setTimeout(r, 700));
  const done = await page.evaluate(() => {
    const [e] = Calc.getExpressions();
    return { latex: e.latex, analysis: Calc.expressionAnalysis[e.id] };
  });
  const value = done.analysis?.evaluation?.value;
  const ok = done.latex === "\\binom{5}{2}" && value === 10;
  if (!ok) failures++;
  console.log(
    ok ? "PASS" : "FAIL",
    `binomial  both slots → ${JSON.stringify(done.latex)} = ${value}`,
    latex,
    analysis?.errorMessage ?? ""
  );
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/notation-binomial.png"),
    clip: { x: 0, y: 40, width: 1100, height: 420 },
  });
  // Saved and reloaded: the row is Desmos's own floor, drawn as ⌊⌋ again.
  await typeRow("y=floor(x");
  const kept = await page.evaluate(async () => {
    Calc.setState(Calc.getState());
    await new Promise((r) => setTimeout(r, 800));
    const [e] = Calc.getExpressions();
    return {
      latex: e.latex,
      analysis: Calc.expressionAnalysis[e.id],
      drawn: document.querySelectorAll(
        ".dcg-expressionitem [data-dsm-notation]"
      ).length,
    };
  });
  const keptOk =
    kept.latex === String.raw`y=\operatorname{floor}\left(x\right)` &&
    kept.analysis?.isError === false &&
    kept.drawn === 1;
  if (!keptOk) failures++;
  console.log(
    keptOk ? "PASS" : "FAIL",
    `reloaded  → ${JSON.stringify(kept.latex)}, ${kept.drawn} drawn`,
    kept.analysis?.errorMessage ?? ""
  );
  // A word still waiting (delt, which might become delta) is finished by
  // clicking away from the row.
  await typeRow("delT/delt");
  await page.mouse.click(800, 400);
  await new Promise((r) => setTimeout(r, 600));
  const left = await page.evaluate(() => Calc.getExpressions()[0].latex);
  const leftOk = left === String.raw`\frac{∂T}{∂t}`;
  if (!leftOk) failures++;
  console.log(
    leftOk ? "PASS" : "FAIL",
    `clicked away after delt → ${JSON.stringify(left)}`
  );
  // ⌊x⌋ pasted as characters, from a page or a document, evaluates too.
  const pasted = await page.evaluate(async () => {
    Calc.setExpression({ id: "p", latex: "y=⌊x⌋+⌈x⌉" });
    await new Promise((r) => setTimeout(r, 600));
    return Calc.expressionAnalysis.p;
  });
  const pastedOk = pasted?.isError === false;
  if (!pastedOk) failures++;
  console.log(
    pastedOk ? "PASS" : "FAIL",
    "pasted y=⌊x⌋+⌈x⌉",
    pasted?.errorMessage ?? "evaluates"
  );
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/notation-pasted.png"),
    clip: { x: 0, y: 40, width: 1100, height: 420 },
  });
  // Every notation at once, as rows look once typed and left.
  await page.evaluate(async () => {
    Calc.setBlank();
    Calc.setExpressions([
      {
        id: "p",
        latex: String.raw`y=\operatorname{floor}\left(\frac{x}{2}\right)`,
      },
      {
        id: "c",
        latex: String.raw`y=\operatorname{ceil}\left(\sqrt{\left|x\right|}\right)-4`,
      },
      { id: "b", latex: String.raw`\binom{5}{2}+\binom{n}{2}` },
      { id: "n", latex: "n=4" },
      { id: "g", latex: String.raw`\nabla f`.replace("\\nabla ", "∇") },
      { id: "h", latex: String.raw`\frac{∂T}{∂t}=∇^{2}T` },
    ]);
    document.activeElement?.blur();
    await new Promise((r) => setTimeout(r, 900));
  });
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/notation-all.png"),
    clip: { x: 0, y: 40, width: 1100, height: 640 },
  });
  await browser.close();
  console.log(failures ? `${failures} FAILED` : "all passed");
  process.exitCode = failures ? 1 : 0;
})();
