/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// The pencil on vector and field rows, on the graphing calculator with the
// built extension (dist): it opens a menu beside the list; the field's menu
// offers Arrows or Flow, the vector's how it is written and its tail.
//   npm run build && node docs/mockups/vector-rows/pencil-live.cjs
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
  await page.evaluate(() => DSM.enablePlugin("vector-rows"));
  await page.waitForFunction(() => DSM.enabledPlugins["vector-rows"]);
  await page.evaluate(
    (rows) => {
      Calc.setBlank();
      Calc.setExpressions(rows.map((latex, i) => ({ id: `r${i}`, latex })));
    },
    [
      L`\overrightarrow{v}=\left\langle 3,2\right\rangle`,
      L`\overrightarrow{F}\left(x,y\right)=\left\langle-y,x\right\rangle`,
    ]
  );
  await wait(3000);

  const pencil = (id) =>
    `.dcg-expressionitem[expr-id="${id}"] [data-vr-pencil]`;
  const menu = () =>
    page.evaluate(() => {
      const m = document.querySelector(".dsm-vr-menu");
      if (!m) return undefined;
      return {
        title: m.querySelector("header span")?.textContent,
        fields: [...m.querySelectorAll(".dsm-ode-menu-field > label")].map(
          (l) => l.textContent
        ),
        on: [...m.querySelectorAll(".dsm-ode-menu-seg button.on")].map(
          (b) => b.textContent
        ),
      };
    });
  const tapIn = (text) =>
    page.evaluate((text) => {
      const b = [...document.querySelectorAll(".dsm-vr-menu button")].find(
        (x) => x.textContent === text
      );
      b?.click();
      return !!b;
    }, text);

  check(
    !!(await page.$(pencil("r0"))) && !!(await page.$(pencil("r1"))),
    "a vector row and a field row each have a pencil"
  );

  // ---- the field ----------------------------------------------------------
  await page.click(pencil("r1"));
  await wait(400);
  let m = await menu();
  check(
    m?.fields.join("|") === "Draw as|Written as",
    "the field's menu: Draw as, Written as",
    JSON.stringify(m)
  );
  check(await tapIn("Flow"), "Flow is in the field's menu");
  await wait(1500);
  const draw = await page.evaluate(
    () => DSM.enabledPlugins["vector-rows"].placementOf("r1").draw
  );
  check(draw === "flow", "choosing Flow there makes the field flow", draw);
  m = await menu();
  check(m?.on.includes("Flow"), "and the menu shows it", JSON.stringify(m));
  await page.screenshot({ path: shot("pencil-field") });
  await tapIn("Arrows");
  await wait(800);

  // ---- the vector ---------------------------------------------------------
  await page.click(pencil("r0"));
  await wait(400);
  m = await menu();
  check(
    m?.title?.includes("Vector") && m.fields.join("|") === "Written as|Tail",
    "one menu at a time; the vector's: Written as, Tail",
    JSON.stringify(m)
  );
  await tapIn("Column [ ]");
  await wait(800);
  const latex = await page.evaluate(
    () => Calc.getExpressions().find((e) => e.id === "r0").latex
  );
  check(
    latex.includes("begin{bmatrix}"),
    "Column [ ] rewrites the row as a column",
    latex
  );
  const boxes = await page.$$(".dsm-vr-menu input[type=number]");
  await boxes[0].click({ clickCount: 3 });
  await boxes[0].type("1");
  await boxes[1].click({ clickCount: 3 });
  await boxes[1].type("-2");
  await boxes[1].press("Enter");
  await wait(1200);
  const values = await page.evaluate(() =>
    DSM.enabledPlugins["vector-rows"].valuesOf("r0")
  );
  check(
    values?.t?.join(",") === "1,-2",
    "a typed tail moves the vector",
    JSON.stringify(values)
  );
  await page.screenshot({ path: shot("pencil-vector") });
  await page.keyboard.press("Escape");
  await wait(300);
  check((await menu()) === undefined, "Escape closes it");

  check(errors.length === 0, "no page errors", errors.join(" | "));
  await browser.close();
  console.log(failures ? `${failures} failed` : "All passed.");
  process.exit(failures ? 1 : 0);
})();
