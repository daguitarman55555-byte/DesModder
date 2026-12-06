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

  // A field in space, and a vector on a helix along its principal normal.
  await setRows([
    [
      String.raw`\overrightarrow{r}\left(t\right)=\left\langle \cos t,\sin t,0.3t\right\rangle`,
      "#c74440",
    ],
    [String.raw`\overrightarrow{n}=\left\langle 1,0,0\right\rangle`, "#2d70b3"],
  ]);
  await page.evaluate(async () => {
    const plugin = DSM.enabledPlugins["vector-rows"];
    plugin.writePlacement("r1", {
      on: "r0",
      at: 1,
      direction: "normal",
      length: "unit",
    });
    await new Promise((r) => setTimeout(r, 2500));
  });
  const normal = await page.evaluate(() =>
    DSM.enabledPlugins["vector-rows"].valuesOf("r1")
  );
  check(
    normal &&
      Math.abs(normal.n[0] + Math.cos(1)) < 1e-3 &&
      Math.abs(normal.n[1] + Math.sin(1)) < 1e-3 &&
      Math.abs(normal.n[2]) < 1e-3,
    "the helix's normal points at its axis",
    JSON.stringify(normal)
  );
  check(
    normal &&
      Math.abs(normal.t[0] - Math.cos(1)) < 1e-3 &&
      Math.abs(normal.t[2] - 0.3) < 1e-3,
    "drawn from the helix at t = 1",
    JSON.stringify(normal?.t)
  );
  await page.screenshot({ path: shot("3d-helix-normal") });

  await setRows([
    [
      String.raw`\overrightarrow{F}\left(x,y,z\right)=\left\langle -y,x,0.3z\right\rangle`,
      "#388c46",
    ],
  ]);
  r = await report();
  check(!r[0].error, "a field in space draws", r[0].error);
  await page.screenshot({ path: shot("3d-field") });

  // Every way of writing a vector draws in space.
  await setRows([
    [
      String.raw`\overrightarrow{a}=\begin{bmatrix}1&2&3\end{bmatrix}`,
      "#c74440",
    ],
    [
      String.raw`\overrightarrow{b}=\begin{bmatrix}-1\\0\\2\end{bmatrix}`,
      "#2d70b3",
    ],
    [String.raw`\overrightarrow{c}=\hat{i}+2\hat{k}`, "#388c46"],
    [String.raw`\overrightarrow{a}\times\overrightarrow{b}`, "#000000"],
  ]);
  r = await report();
  console.log(JSON.stringify(r, null, 1));
  check(
    (r[0].values ?? "").startsWith("[1  2  3]") &&
      /./.test(r[0].values ?? "") &&
      !r[0].error,
    "a row matrix draws in space",
    r[0].values ?? r[0].error
  );
  check(
    (r[1].values ?? "").startsWith("[−1; 0; 2]") &&
      /./.test(r[1].values ?? "") &&
      !r[1].error,
    "a column matrix draws in space",
    r[1].values ?? r[1].error
  );
  check(
    (r[2].values ?? "").startsWith("î + 2k̂") &&
      /./.test(r[2].values ?? "") &&
      !r[2].error,
    "î + 2k̂ draws in space",
    r[2].values ?? r[2].error
  );
  check(
    r[3].exact === String.raw`\left\langle 4,-5,2\right\rangle`,
    "a × b from matrices, worked out",
    r[3].exact
  );
  await page.screenshot({ path: shot("3d-forms") });

  // Dragging a tip in space: the handle's move and release, as the scene
  // layer calls them when the pointer drags it.
  const dragged = await page.evaluate(async () => {
    const plugin = DSM.enabledPlugins["vector-rows"];
    const probes = plugin.layer3d?.probes ?? [];
    const tip = probes.find((p) => {
      const at = p.at();
      return at && at[0] === 1 && at[1] === 2 && at[2] === 3;
    });
    if (!tip) return { found: probes.length };
    tip.move([2, -1, 4]);
    tip.release();
    await new Promise((r) => setTimeout(r, 1500));
    return { latex: Calc.getExpressions()[0].latex };
  });
  check(
    dragged.latex ===
      String.raw`\overrightarrow{a}=\left\langle 2,-1,4\right\rangle`,
    "a tip dragged in space writes its row",
    JSON.stringify(dragged)
  );
  const tailDragged = await page.evaluate(async () => {
    const plugin = DSM.enabledPlugins["vector-rows"];
    const tail = plugin.layer3d.probes.find((p) => {
      const at = p.at();
      return at && at.every((c) => c === 0);
    });
    tail.move([1, 1, 1]);
    tail.release();
    await new Promise((r) => setTimeout(r, 1500));
    return plugin.valuesOf("r0")?.t;
  });
  check(
    JSON.stringify(tailDragged) === "[1,1,1]",
    "a tail dragged in space moves the vector",
    JSON.stringify(tailDragged)
  );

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

  // Every way of writing a vector draws on the flat graph, and the chips
  // under a row write it in another form.
  await setRows([
    [String.raw`\overrightarrow{a}=\begin{bmatrix}1&2\end{bmatrix}`, "#c74440"],
    [
      String.raw`\overrightarrow{b}=\begin{bmatrix}3\\-1\end{bmatrix}`,
      "#2d70b3",
    ],
    [String.raw`\overrightarrow{c}=2\hat{i}-\hat{j}`, "#388c46"],
    [String.raw`\overrightarrow{d}=3hat\left(j\right)`, "#fa7e19"],
    [String.raw`\overrightarrow{a}+\overrightarrow{c}`, "#000000"],
  ]);
  r = await report();
  console.log(JSON.stringify(r, null, 1));
  check(
    (r[0].values ?? "").startsWith("[1  2]") && /./.test(r[0].values ?? ""),
    "a row matrix draws",
    r[0].values ?? r[0].error
  );
  check(
    (r[1].values ?? "").startsWith("[3; −1]") && /./.test(r[1].values ?? ""),
    "a column matrix draws",
    r[1].values ?? r[1].error
  );
  check(
    (r[2].values ?? "").startsWith("2î − ĵ") && /./.test(r[2].values ?? ""),
    "2î − ĵ draws",
    r[2].values ?? r[2].error
  );
  const typedHat = await page.evaluate(() => Calc.getExpressions()[3].latex);
  check(
    typedHat === String.raw`\overrightarrow{d}=3\hat{j}`,
    "hat(j) typed becomes ĵ",
    typedHat
  );
  check(
    (r[3].values ?? "").startsWith("3ĵ") && /./.test(r[3].values ?? ""),
    "3ĵ draws",
    r[3].values ?? r[3].error
  );
  check(
    r[4].exact === String.raw`\left\langle 3,1\right\rangle`,
    "a + c worked out",
    r[4].exact
  );
  // The arrows are on the canvas: Desmos made a sketch for each row.
  const drawn = await page.evaluate(() => {
    const sketches =
      Calc.controller.getGrapher?.()?.graphSketches ??
      Calc.controller.grapher2d?.graphSketches ??
      {};
    return ["r0", "r1", "r2", "r3", "r4"].map(
      (id) => (sketches[id]?.branches?.length ?? 0) > 0
    );
  });
  check(
    drawn.every(Boolean),
    "every form is drawn on the graph",
    JSON.stringify(drawn)
  );
  await page.screenshot({ path: shot("2d-forms") });

  for (const [form, latex, text] of [
    ["hats", String.raw`\overrightarrow{a}=\hat{i}+2\hat{j}`, "î + 2ĵ"],
    [
      "column",
      String.raw`\overrightarrow{a}=\begin{bmatrix}1\\2\end{bmatrix}`,
      "[1; 2]",
    ],
    [
      "matrix",
      String.raw`\overrightarrow{a}=\begin{bmatrix}1&2\end{bmatrix}`,
      "[1  2]",
    ],
    [
      "angles",
      String.raw`\overrightarrow{a}=\left\langle 1,2\right\rangle`,
      "⟨1, 2⟩",
    ],
  ]) {
    const after = await page.evaluate(async (form) => {
      const plugin = DSM.enabledPlugins["vector-rows"];
      plugin.setForm("r0", form);
      await new Promise((r) => setTimeout(r, 1500));
      return {
        latex: Calc.getExpressions()[0].latex,
        values: plugin.lineFor("r0")?.values,
        error: Calc.expressionAnalysis.r0?.isError,
      };
    }, form);
    check(
      after.latex === latex && after.values?.startsWith(text) && !after.error,
      `written as ${form}, still drawn`,
      JSON.stringify(after)
    );
    if (form === "hats") await page.screenshot({ path: shot("2d-form-hats") });
    if (form === "column")
      await page.screenshot({ path: shot("2d-form-column") });
  }

  // A field row shows no "element list"; Desmos's errors name vectors as typed.
  await setRows([
    [
      String.raw`\overrightarrow{F}\left(x,y\right)=\left\langle -y,x\right\rangle`,
      "#388c46",
    ],
    [String.raw`\overrightarrow{u}=\left\langle 1,2\right\rangle`, "#c74440"],
    [String.raw`\overrightarrow{u}\cdot\overrightarrow{q}`],
  ]);
  const edges = await page.evaluate(() => {
    const value = document.querySelector(
      '.dcg-expressionitem[expr-id="r0"] .dcg-evaluation-container'
    );
    return {
      shown: value ? getComputedStyle(value).display !== "none" : false,
      error: DSM.enabledPlugins["vector-rows"].lineFor("r2")?.error,
    };
  });
  check(!edges.shown, "a field row hides its arrow count");
  check(
    edges.error !== undefined &&
      edges.error.includes("q⃗") &&
      !edges.error.includes("_vec") &&
      !edges.error.includes("_{vec"),
    "an error names q⃗ as typed",
    edges.error
  );
  await page.screenshot({ path: shot("2d-field-and-error") });

  check(errors.length === 0, "no page errors", errors.join(" | "));
  console.log(failures ? `${failures} FAILED` : "ALL PASSED");
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
