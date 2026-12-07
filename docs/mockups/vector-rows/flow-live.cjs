/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Field rows drawn as flow, on the graphing calculator with the built
// extension (dist): Flow chosen on one field, then on another, which
// gives the first its arrows back. One flow at a time.
//   npm run build && node docs/mockups/vector-rows/flow-live.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");
const L = String.raw;
const shot = (name) => path.join(ROOT, `docs/assets/vector-rows-${name}.png`);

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
      L`\overrightarrow{F}\left(x,y\right)=\left\langle-y,x\right\rangle`,
      L`\overrightarrow{G}=\left\langle a\sin\left(y\right),\cos\left(x\right)\right\rangle`,
      "a=2",
    ]
  );
  await new Promise((r) => setTimeout(r, 3000));

  const state = () =>
    page.evaluate(() => {
      const p = DSM.enabledPlugins["vector-rows"];
      const canvas = document.getElementById("dsm-vector-rows-flow-canvas");
      return {
        F: p.lineFor("r0"),
        G: p.lineFor("r1"),
        canvas: !!canvas,
        arrows: ["r0", "r1"].map(
          (id) =>
            (Calc.controller.grapher2d?.graphSketches?.[id]?.branches?.length ??
              0) > 0
        ),
      };
    });
  let s = await state();
  check(
    s.F?.draw === "arrows" && s.G?.draw === "arrows" && !s.canvas,
    "both fields start as arrows, no flow",
    JSON.stringify(s)
  );

  const tap = (id, label) =>
    page.evaluate(
      ({ id, label }) => {
        const chip = [
          ...document.querySelectorAll(
            `.dcg-expressionitem[expr-id="${id}"] .dsm-vr-chip`
          ),
        ].find((c) => c.textContent.trim() === label);
        chip?.click();
        chip?.dispatchEvent(new Event("dcg-tap", { bubbles: true }));
        return !!chip;
      },
      { id, label }
    );
  // DCGView's onTap answers pointer events: tap with the mouse.
  const click = async (id, label) => {
    const box = await page.evaluate(
      ({ id, label }) => {
        const chip = [
          ...document.querySelectorAll(
            `.dcg-expressionitem[expr-id="${id}"] .dsm-vr-chip`
          ),
        ].find((c) => c.textContent.trim() === label);
        const r = chip?.getBoundingClientRect();
        return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      },
      { id, label }
    );
    if (!box) return tap(id, label);
    await page.mouse.click(box.x, box.y);
    return true;
  };

  check(await click("r0", "Flow"), "F's Flow chip is there");
  await new Promise((r) => setTimeout(r, 2500));
  s = await state();
  check(
    s.F?.draw === "flow" && s.canvas && !s.arrows[0] && s.arrows[1],
    "F flows, its arrows gone; G keeps arrows",
    JSON.stringify(s)
  );
  await page.screenshot({ path: shot("flow-one") });

  await click("r1", "Flow");
  await new Promise((r) => setTimeout(r, 2500));
  s = await state();
  check(
    s.G?.draw === "flow" &&
      s.F?.draw === "arrows" &&
      s.arrows[0] &&
      !s.arrows[1],
    "G flows, F has its arrows back: one flow at a time",
    JSON.stringify(s)
  );
  check(!s.G?.error, "G's slider a reaches the flow", s.G?.error);
  await page.screenshot({ path: shot("flow-other") });

  await click("r1", "Arrows");
  await new Promise((r) => setTimeout(r, 2000));
  s = await state();
  check(
    !s.canvas && s.arrows[0] && s.arrows[1],
    "Arrows again: the flow is gone",
    JSON.stringify(s)
  );

  check(errors.length === 0, "no page errors", errors.join(" | "));
  console.log(failures ? `${failures} FAILED` : "ALL PASSED");
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
