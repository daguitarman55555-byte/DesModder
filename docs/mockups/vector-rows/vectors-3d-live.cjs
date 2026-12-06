/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Vector Rows on the 3D calculator: vectors with three components, the
// cross product by × and by cross(…), a vector curve in space, and every
// result worked out symbolically under its row, letters and all. Then the
// same symbolic reading on the graphing calculator. Run after `npm run build`:
//   node docs/mockups/vector-rows/vectors-3d-live.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");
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
  let page;
  const errors = [];

  // A tab of its own for each calculator: going from /3d to /calculator in
  // one tab never finished loading.
  const open = async (url) => {
    page = await browser.newPage();
    await page.setViewport({ width: 1300, height: 820 });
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
        rows.map(([latex, color], i) => ({
          id: `r${i}`,
          latex,
          color: color ?? "#2d70b3",
        }))
      );
      await new Promise((r) => setTimeout(r, 2500));
    }, rows);
  const report = () =>
    page.evaluate(() => {
      const plugin = DSM.enabledPlugins["vector-rows"];
      return Calc.getExpressions().map((e) => {
        const a = Calc.expressionAnalysis[e.id] ?? {};
        return {
          id: e.id,
          error: a.isError ? a.errorMessage : undefined,
          value: a.evaluation?.value,
          exact: plugin.lineFor(e.id)?.exact,
          values: plugin.lineFor(e.id)?.values,
        };
      });
    });

  // ---- 3D -----------------------------------------------------------------
  await open("https://www.desmos.com/3d");
  await setRows([
    [String.raw`\overrightarrow{u}=\left\langle 1,2,3\right\rangle`, "#c74440"],
    [
      String.raw`\overrightarrow{w}=\left\langle -1,0,2\right\rangle`,
      "#2d70b3",
    ],
    [String.raw`\overrightarrow{u}\times\overrightarrow{w}`, "#388c46"],
    [
      String.raw`\operatorname{cross}\left(\overrightarrow{u},\overrightarrow{w}\right)`,
      "#388c46",
    ],
    [String.raw`\overrightarrow{u}\cdot\overrightarrow{w}`],
    [String.raw`\left|\overrightarrow{u}\times\overrightarrow{w}\right|`],
    ["a=2"],
    ["b=3"],
    [String.raw`\overrightarrow{p}=\left\langle a,1,0\right\rangle`, "#fa7e19"],
    [String.raw`\overrightarrow{q}=\left\langle 0,b,1\right\rangle`, "#6042a6"],
    [String.raw`\overrightarrow{p}\times\overrightarrow{q}`, "#000000"],
  ]);
  let r = await report();
  console.log(JSON.stringify(r, null, 1));
  const by = (id) => r.find((e) => e.id === id);
  check(!by("r0").error && !by("r1").error, "3D vectors draw");
  check(!by("r2").error, "u × w draws", by("r2").error);
  check(!by("r3").error, "cross(u, w) draws", by("r3").error);
  check(
    by("r2").exact === String.raw`\left\langle 4,-5,2\right\rangle`,
    "u × w worked out: ⟨4, −5, 2⟩",
    by("r2").exact
  );
  check(by("r3").exact === by("r2").exact, "cross(u, w) the same");
  check(by("r4").value === 5 && by("r4").exact === "5", "u · w = 5");
  check(
    by("r5").exact === String.raw`\sqrt{45}` ||
      by("r5").exact === String.raw`3\sqrt{5}`,
    "|u × w| exact",
    by("r5").exact
  );
  check(
    by("r10").exact === String.raw`\left\langle 1,-a,ab\right\rangle`,
    "p × q in letters: ⟨1, −a, ab⟩",
    by("r10").exact
  );
  check(
    by("r8").exact === undefined,
    "a vector typed as ⟨…⟩ does not repeat itself",
    by("r8").exact
  );
  check(
    /⟨1, 2, 3⟩/.test(by("r0").values ?? ""),
    "numbers under u",
    by("r0").values
  );
  await page.screenshot({ path: shot("3d-cross") });

  await setRows([
    [
      String.raw`\overrightarrow{r}\left(t\right)=\left\langle \cos t,\sin t,0.3t\right\rangle`,
      "#c74440",
    ],
  ]);
  r = await report();
  check(!r[0].error, "a curve in space draws", r[0].error);
  const domain = await page.evaluate(
    () => Calc.getExpressions()[0].parametricDomain
  );
  check(
    domain?.max === String.raw`2\pi`,
    "its t runs to 2π",
    JSON.stringify(domain)
  );
  await page.screenshot({ path: shot("3d-curve") });

  // ---- the same symbolic reading on the flat graph -------------------------
  await open("https://www.desmos.com/calculator");
  await setRows([
    ["k=2"],
    [String.raw`\overrightarrow{u}=\left\langle k,1\right\rangle`, "#c74440"],
    [String.raw`\overrightarrow{v}=\left\langle 1,k\right\rangle`, "#2d70b3"],
    [String.raw`\overrightarrow{u}+\overrightarrow{v}`, "#388c46"],
    [String.raw`\overrightarrow{u}\cdot\overrightarrow{v}`],
  ]);
  r = await report();
  console.log(JSON.stringify(r, null, 1));
  check(
    r[3].exact === String.raw`\left\langle k+1,k+1\right\rangle`,
    "u + v in letters, tidied alike, on the flat graph",
    r[3].exact
  );
  check(r[4].exact === "2k", "u · v = 2k", r[4].exact);
  check(r[4].value === 4, "u · v = 4 with k = 2", String(r[4].value));
  await page.screenshot({ path: shot("2d-symbolic") });

  check(errors.length === 0, "no page errors", errors.join(" | "));
  console.log(failures ? `${failures} FAILED` : "ALL PASSED");
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
