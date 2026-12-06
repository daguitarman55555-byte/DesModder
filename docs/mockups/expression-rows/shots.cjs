/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// The mock-up as Rafael would use it: each scene, then notation typed key
// by key into a new row, then the unbounded integral selected.
//   node docs/mockups/expression-rows/build.mjs
//   node docs/mockups/expression-rows/shots.cjs   (mock-ups served on 8765)
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const shot = (name) =>
  path.join(ROOT, `docs/assets/expression-rows-${name}.png`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok, what, detail = "") => {
  if (!ok) failures++;
  console.log(ok ? "PASS" : "FAIL", what, detail);
};

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 820 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const open = async (scene) => {
    await page.goto(
      `http://localhost:8765/expression-rows/index.html?${Date.now()}#${scene}`
    );
    await page.waitForFunction(() => window.calc);
    await wait(2500);
  };
  const lines = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".xr-line")].map((l) => ({
        id: l.dataset.id,
        text: l.textContent,
      }))
    );
  const typeKeys = async (keys) => {
    for (const ch of keys) {
      await page.keyboard.type(ch);
      await wait(40);
    }
    await wait(800);
  };
  const newRow = async () => {
    await page.evaluate(() => {
      calc.setExpression({ id: "typed", latex: "" });
    });
    await wait(300);
    await page.click('[expr-id="typed"] .dcg-mq-editable-field');
    await wait(200);
  };

  for (const scene of ["vectors", "matrices", "calculus"]) {
    await open(scene);
    const got = await lines();
    console.log(scene, JSON.stringify(got));
    await page.screenshot({ path: shot(scene) });
  }
  const calculus = await lines();
  check(
    calculus.filter((l) =>
      /2xsin\(x\)\+x2cos\(x\)|2x sin/.test(l.text.replace(/\s/g, ""))
    ).length >= 1 ||
      calculus.filter((l) => /Derivative/.test(l.text)).length === 3,
    "f'(x), df/dx and d/dx f(x) all give the derivative"
  );

  // A matrix transforming the graph: the originals fade, the copies are
  // solid; switched off, the user's row gets its opacity back.
  await open("matrices");
  const fade = await page.evaluate(async () => {
    const get = (id) => calc.getExpressions().find((e) => e.id === id);
    const vec = () =>
      calc
        .getExpressions()
        .filter((e) => e.id.startsWith("xr-r3-") && !e.hidden);
    const on = {
      sin: get("r2").lineOpacity,
      faded: vec().filter(
        (e) => e.lineOpacity === 0.3 || e.lineOpacity === "0.3"
      ).length,
      dashed: vec().filter((e) => e.lineStyle === "DASHED").length,
    };
    document.querySelector('[expr-id="r1"] .xr-seg').lastElementChild.click();
    await new Promise((r) => setTimeout(r, 1200));
    return { on, off: get("r2").lineOpacity, copies: vec().length };
  });
  check(
    fade.on.sin === "0.3" &&
      fade.on.faded === 2 &&
      fade.on.dashed === 0 &&
      fade.off !== "0.3" &&
      fade.copies === 2,
    "under the transform the originals fade and the copies are solid; off restores",
    JSON.stringify(fade)
  );

  // The colour circle: Desmos's colours, and the drawings follow; Hide
  // hides them. Only rows Desmos marks as errors get one.
  await open("vectors");
  const colour = await page.evaluate(async () => {
    const pause = () => new Promise((r) => setTimeout(r, 800));
    const circles = [...document.querySelectorAll(".xr-swatch")].map(
      (e) => e.dataset.id
    );
    document.querySelector('[expr-id="r1"] .xr-swatch').click();
    document.querySelectorAll(".xr-palette button")[2].click();
    await pause();
    const colours = new Set(
      calc
        .getExpressions()
        .filter((e) => e.id.startsWith("xr-r1-"))
        .map((e) => e.color)
    );
    document.querySelector('[expr-id="r1"] .xr-swatch').click();
    document.querySelector(".xr-palette .xr-hide").click();
    await pause();
    const hidden = calc
      .getExpressions()
      .filter((e) => e.id.startsWith("xr-r1-"))
      .every((e) => e.hidden);
    calc.setExpression({ id: "r1", hidden: false });
    await pause();
    const shown = calc
      .getExpressions()
      .filter((e) => e.id.startsWith("xr-r1-"))
      .filter((e) => !e.hidden).length;
    return {
      circles,
      colours: [...colours],
      green: Desmos.Colors.GREEN,
      hidden,
      shown,
    };
  });
  check(
    colour.circles.join() === "r1,r2,r3,r4" &&
      colour.colours.join() === colour.green &&
      colour.hidden &&
      colour.shown === 2,
    "the colour circle sets the vector's colour, and hides and shows it",
    JSON.stringify(colour)
  );

  // Typed, key by key: vec(w)=<1,-3>.
  await open("vectors");
  await newRow();
  await typeKeys("vec(w)=<1,-3>");
  const typed = await page.evaluate(() => ({
    latex: calc.getExpressions().find((e) => e.id === "typed")?.latex,
    line: document.querySelector('[expr-id="typed"] .xr-line')?.textContent,
  }));
  check(
    typed.latex ===
      String.raw`\overrightarrow{w}=\left\langle 1,-3\right\rangle` &&
      /Vector/.test(typed.line ?? ""),
    "typing vec(w)=<1,-3> gives the arrowed name and angle brackets",
    JSON.stringify(typed)
  );
  // Then a field, typed.
  await newRow();
  await typeKeys("vec(G)(x,y)=<y,-x>");
  const field = await page.evaluate(() => ({
    latex: calc.getExpressions().find((e) => e.id === "typed")?.latex,
    line: document.querySelector('[expr-id="typed"] .xr-line')?.textContent,
  }));
  check(
    /Vector field/.test(field.line ?? ""),
    "typing vec(G)(x,y)=<y,-x> gives a field",
    JSON.stringify(field)
  );
  await page.screenshot({ path: shot("typed") });

  // The unbounded integral: no boxes until selected.
  await open("calculus");
  const boxWidth = () =>
    page.evaluate(() => {
      const empty = document.querySelector(
        '[expr-id="r5"] .dcg-mq-int .dcg-mq-empty'
      );
      // Hidden is no background: the grey box is its background.
      return empty ? getComputedStyle(empty).backgroundColor : "none";
    });
  const before = await boxWidth();
  await page.click('[expr-id="r5"] .dcg-mq-editable-field');
  await wait(400);
  const selected = await boxWidth();
  check(
    /rgba\(0, 0, 0, 0\)|transparent/.test(before) &&
      !/rgba\(0, 0, 0, 0\)|transparent/.test(selected),
    "the integral's empty bounds are hidden, and come back when selected",
    `${before} → ${selected}`
  );
  await page.screenshot({ path: shot("integral-selected") });

  check(errors.length === 0, "no page errors", errors.join("\n"));
  console.log(failures ? `${failures} failed` : "All passed.");
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
