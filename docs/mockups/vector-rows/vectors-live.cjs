/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Vector Rows as Rafael uses it: the built extension on desmos.com, vectors
// typed into rows, operations on them, a curve, a field, a tip dragged, a
// tail dragged onto a curve and along it, tangent and normal chosen on the
// row. Run after `npm run build`:
//   node docs/mockups/vector-rows/vectors-live.cjs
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
  const page = await browser.newPage();
  await page.setViewport({ width: 1300, height: 820 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://www.desmos.com/calculator");
  await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
  await page.evaluate(() => DSM.enablePlugin("vector-rows"));
  await page.waitForFunction(() => DSM.enabledPlugins["vector-rows"]);

  const setRows = (rows, bounds) =>
    page.evaluate(
      async (rows, bounds) => {
        Calc.setBlank();
        Calc.setExpressions(
          rows.map(([latex, color], i) => ({
            id: `r${i}`,
            latex,
            color: color ?? "#2d70b3",
          }))
        );
        Calc.setMathBounds(bounds);
        await new Promise((r) => setTimeout(r, 2000));
      },
      rows,
      bounds
    );
  const analysis = () =>
    page.evaluate(() =>
      Object.fromEntries(
        Object.entries(Calc.expressionAnalysis).map(([id, a]) => [
          id,
          {
            error: a.isError ? a.errorMessage : undefined,
            value: a.evaluation?.value,
            graphed: a.isGraphable,
          },
        ])
      )
    );
  const lines = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".dsm-vr-line")].map((l) => l.textContent)
    );

  // ---- typing --------------------------------------------------------------
  await setRows([], { left: -6, right: 6, bottom: -4, top: 4 });
  await page.evaluate(() => {
    Calc.setExpression({
      id: "t0",
      latex: String.raw`vec\left(v\right)=<3,2>`,
    });
  });
  await wait(800);
  const typed = await page.evaluate(
    () => Calc.getExpressions().find((e) => e.id === "t0").latex
  );
  check(
    typed === String.raw`\overrightarrow{v}=\left\langle 3,2\right\rangle`,
    "vec(v)=<3,2> becomes the arrowed name and angle brackets",
    typed
  );

  // ---- vectors and operations ----------------------------------------------
  await setRows(
    [
      [String.raw`\overrightarrow{u}=\left\langle 3,1\right\rangle`, "#c74440"],
      [String.raw`\overrightarrow{v}=\left\langle 1,2\right\rangle`, "#2d70b3"],
      [String.raw`\overrightarrow{u}+\overrightarrow{v}`, "#388c46"],
      [String.raw`\overrightarrow{u}\cdot\overrightarrow{v}`],
      [String.raw`\left|\overrightarrow{u}\right|`],
      [
        String.raw`\operatorname{proj}\left(\overrightarrow{v},\overrightarrow{u}\right)`,
        "#fa7e19",
      ],
      [
        String.raw`\operatorname{angle}\left(\overrightarrow{u},\overrightarrow{v}\right)`,
      ],
      [
        String.raw`\overrightarrow{w}=2\overrightarrow{v}-\overrightarrow{u}`,
        "#6042a6",
      ],
    ],
    { left: -4, right: 6, bottom: -3, top: 5 }
  );
  let a = await analysis();
  console.log(JSON.stringify(a));
  check(!a.r0.error && !a.r1.error && !a.r2.error, "vectors and a sum draw");
  check(a.r3.value === 5, "u·v = 5", String(a.r3.value));
  check(
    Math.abs(a.r4.value - Math.sqrt(10)) < 1e-9,
    "|u| = √10",
    String(a.r4.value)
  );
  check(!a.r5.error, "proj draws", a.r5.error);
  check(
    Math.abs(a.r6.value - Math.acos(5 / Math.sqrt(50))) < 1e-9,
    "angle(u, v)",
    String(a.r6.value)
  );
  check(!a.r7.error, "a vector defined from others", a.r7.error);
  console.log(await lines());
  await page.screenshot({ path: shot("operations") });

  // ---- a curve and a field -------------------------------------------------
  await setRows(
    [
      [
        String.raw`\overrightarrow{r}\left(t\right)=\left\langle 2\cos t,\sin2t\right\rangle`,
        "#c74440",
      ],
      [
        String.raw`\overrightarrow{F}\left(x,y\right)=\left\langle -y,x\right\rangle`,
        "#2d70b3",
      ],
    ],
    { left: -5, right: 5, bottom: -3.5, top: 3.5 }
  );
  a = await analysis();
  console.log(JSON.stringify(a));
  check(!a.r0.error, "a vector curve draws", a.r0.error);
  check(!a.r1.error, "a vector field draws", a.r1.error);
  await page.screenshot({ path: shot("curve-field") });

  // ---- dragging ------------------------------------------------------------
  await setRows(
    [
      ["y=0.25x^{2}-1", "#000000"],
      [String.raw`\overrightarrow{v}=\left\langle 2,1\right\rangle`, "#c74440"],
    ],
    { left: -5, right: 5, bottom: -3, top: 4 }
  );
  const toPx = (x, y) =>
    page.evaluate(
      (x, y) => {
        const r = document
          .querySelector("canvas.dcg-graph-inner")
          .getBoundingClientRect();
        const b = Calc.graphpaperBounds.mathCoordinates;
        return [
          r.left + ((x - b.left) / (b.right - b.left)) * r.width,
          r.top + ((b.top - y) / (b.top - b.bottom)) * r.height,
        ];
      },
      x,
      y
    );
  const drag = async (from, to) => {
    const [x0, y0] = await toPx(...from);
    const [x1, y1] = await toPx(...to);
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++)
      await page.mouse.move(
        x0 + ((x1 - x0) * i) / 10,
        y0 + ((y1 - y0) * i) / 10
      );
    await page.mouse.up();
    await wait(800);
  };
  await drag([2, 1], [3, -1]);
  const afterTip = await page.evaluate(
    () => Calc.getExpressions().find((e) => e.id === "r1").latex
  );
  check(
    afterTip === String.raw`\overrightarrow{v}=\left\langle 3,-1\right\rangle`,
    "dragging the tip changes the components",
    afterTip
  );
  // The shaft, at its middle, dragged so the tail lands on the parabola at
  // x = 2: the tail keeps its offset from the pointer, (−1.5, 0.5).
  await drag([1.5, -0.5], [3.5, -0.45]);
  const placement = () =>
    page.evaluate(() => DSM.enabledPlugins["vector-rows"].placementOf("r1"));
  let p = await placement();
  check(p.on === "r0", "the tail snaps onto the curve", JSON.stringify(p));
  await page.screenshot({ path: shot("attached") });
  // Along the curve, to x = −1.5 (the tail now at (2, 0), the shaft's
  // middle at (3.5, −0.5)).
  await drag([3.5, -0.5], [0, -0.95]);
  p = await placement();
  check(p.on === "r0" && p.at < 0, "and drags along it", JSON.stringify(p));
  // Tangent, unit, from the row.
  await page.evaluate(() => {
    const plugin = DSM.enabledPlugins["vector-rows"];
    plugin.setDirection("r1", "tangent");
  });
  await wait(600);
  const values = await page.evaluate(() =>
    DSM.enabledPlugins["vector-rows"].valuesOf("r1")
  );
  p = await placement();
  const slope = 0.5 * p.at;
  check(
    values && Math.abs(values.n[1] / values.n[0] - slope) < 1e-6,
    "tangent follows the curve's slope",
    JSON.stringify({ values, slope })
  );
  console.log(await lines());
  await page.screenshot({ path: shot("tangent") });
  await page.evaluate(() =>
    DSM.enabledPlugins["vector-rows"].setDirection("r1", "normal")
  );
  await wait(600);
  await page.screenshot({ path: shot("normal") });

  // ---- acceleration on a vector curve ---------------------------------------
  // A circle of radius 2 run at unit speed: its acceleration at t points
  // back at the centre, −r(t), as long as the radius.
  await setRows(
    [
      [
        String.raw`\overrightarrow{r}\left(t\right)=\left\langle 2\cos t,2\sin t\right\rangle`,
        "#000000",
      ],
      [String.raw`\overrightarrow{a}=\left\langle 1,0\right\rangle`, "#c74440"],
    ],
    { left: -4, right: 4, bottom: -3, top: 3 }
  );
  await page.evaluate(() => {
    Calc.controller.dispatch({
      type: "dsm-manage-metadata-update-for-expr",
      id: "r1",
      obj: {
        vectorRows: {
          on: "r0",
          at: 1,
          direction: "acceleration",
          length: "derivative",
        },
      },
    });
  });
  await wait(1200);
  const acc = await page.evaluate(() =>
    DSM.enabledPlugins["vector-rows"].valuesOf("r1")
  );
  check(
    acc &&
      Math.abs(acc.n[0] + 2 * Math.cos(1)) < 1e-6 &&
      Math.abs(acc.n[1] + 2 * Math.sin(1)) < 1e-6 &&
      Math.abs(acc.t[0] - 2 * Math.cos(1)) < 1e-6,
    "acceleration on a circle points at its centre",
    JSON.stringify(acc)
  );
  // And on y = f(x): ⟨0, f″(x)⟩.
  await setRows(
    [
      ["y=0.25x^{3}-x", "#000000"],
      [String.raw`\overrightarrow{a}=\left\langle 1,0\right\rangle`, "#c74440"],
    ],
    { left: -4, right: 4, bottom: -3, top: 3 }
  );
  await page.evaluate(() => {
    Calc.controller.dispatch({
      type: "dsm-manage-metadata-update-for-expr",
      id: "r1",
      obj: {
        vectorRows: {
          on: "r0",
          at: 1,
          direction: "acceleration",
          length: "derivative",
        },
      },
    });
  });
  await wait(1200);
  const acc2 = await page.evaluate(() =>
    DSM.enabledPlugins["vector-rows"].valuesOf("r1")
  );
  check(
    acc2 && Math.abs(acc2.n[0]) < 1e-6 && Math.abs(acc2.n[1] - 1.5) < 1e-6,
    "acceleration on y = f(x) is ⟨0, f″(x)⟩",
    JSON.stringify(acc2)
  );
  console.log(await lines());
  await page.screenshot({ path: shot("acceleration") });

  check(errors.length === 0, "no page errors", errors.join(" | "));
  console.log(failures ? `${failures} FAILED` : "ALL PASSED");
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
