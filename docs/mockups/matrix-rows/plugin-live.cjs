/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// The matrix rows as built into Vector Rows, on desmos.com with the built
// extension (dist): each scene of the mock-up typed as rows, its matrix
// switched on with the row's own chip, what Desmos works out checked, and a
// picture taken for docs/assets.
//   npm run build && node docs/mockups/matrix-rows/plugin-live.cjs
const puppeteer = require("puppeteer");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const ext = path.join(ROOT, "dist");
const L = String.raw;

let failures = 0;
const check = (ok, what, detail = "") => {
  if (!ok) failures++;
  console.log(ok ? "PASS" : "FAIL", what, detail);
};
const near = (a, b, tol = 1e-3) => Math.abs(a - b) < tol;

const SWIRL = L`we^{-\frac{x^{2}+y^{2}}{8}}`;
const SCENES = [
  {
    name: "shear",
    rows: [
      L`A=\begin{bmatrix}1&k\\0&1\end{bmatrix}`,
      "k=1",
      L`y=\sin x`,
      L`x^{2}+y^{2}=4`,
      L`\left(2,1\right)`,
      L`\overrightarrow{v}=\left\langle 1,2\right\rangle`,
    ],
    bounds: { left: -8, right: 8, bottom: -5, top: 5 },
    switchOn: 0,
    // (x, y) goes to (x + ky, y): (0, 1) to (1, 1).
    probes: [
      [L`U_{vrm}\left(0,1\right)`, 1],
      [L`V_{vrm}\left(0,1\right)`, 1],
      [L`U_{vrm}\left(2,0\right)`, 2],
    ],
  },
  {
    name: "swirl",
    rows: [
      L`A=\begin{bmatrix}\cos\left(${SWIRL}\right)&-\sin\left(${SWIRL}\right)\\\sin\left(${SWIRL}\right)&\cos\left(${SWIRL}\right)\end{bmatrix}`,
      "w=2",
      L`y=\frac{x}{2}+1`,
      "y=-2",
      L`\frac{x^{2}}{9}+\frac{y^{2}}{4}=1`,
      L`\left(2,0\right)`,
    ],
    bounds: { left: -6, right: 6, bottom: -4, top: 4 },
    switchOn: 0,
    // (2, 0) turned by 2e^{−1/2} ≈ 1.213: (0.70, 1.87).
    probes: [
      [L`U_{vrm}\left(2,0\right)`, 2 * Math.cos(2 * Math.exp(-0.5))],
      [L`V_{vrm}\left(2,0\right)`, 2 * Math.sin(2 * Math.exp(-0.5))],
    ],
  },
  {
    name: "multiply",
    rows: [
      L`A=\begin{bmatrix}\cos a&-\sin a\\\sin a&\cos a\end{bmatrix}`,
      "a=0.8",
      L`B=\begin{bmatrix}2&0\\0&1\end{bmatrix}`,
      L`\overrightarrow{v}=\left\langle 2,1\right\rangle`,
      L`A\overrightarrow{v}`,
      L`B\left(1,1\right)`,
      "BA",
    ],
    bounds: { left: -6, right: 6, bottom: -4, top: 4 },
    lines: [
      [4, "= ⟨0.6761, 2.131⟩"],
      [5, "= (2, 1)"],
      [6, "A first, then B"],
    ],
  },
  {
    name: "jacobian",
    rows: [
      L`A=\begin{bmatrix}x&-y\\y&x\end{bmatrix}`,
      L`J\left(A\right)`,
      "y=1",
      L`\left(x-2\right)^{2}+y^{2}=0.5`,
    ],
    bounds: { left: -5, right: 7, bottom: -7, top: 7 },
    point: [1, 0.6, 1],
    // At (2, 0), det J = 4(x² + y²) = 16.
    drag: [[1, 0.6], [2, 0], 1, "areas ×16"],
    switchOn: 0,
    // Squaring: (x, y) to (x² − y², 2xy); det J = 4(x² + y²) = 5.44 at p.
    probes: [
      [L`U_{vrm}\left(1,0.6\right)`, 1 - 0.36],
      [L`V_{vrm}\left(1,0.6\right)`, 1.2],
    ],
    lines: [[1, "areas ×5.44"]],
  },
  {
    name: "hessian",
    rows: [L`f\left(x,y\right)=x^{3}-3x+y^{2}`, L`H\left(f\right)`],
    bounds: { left: -3.5, right: 3.5, bottom: -2.3, top: 2.3 },
    point: [1, 0, 1],
    lines: [[1, "local minimum"]],
  },
];

(async () => {
  const browser = await puppeteer.launch({
    headless: "new",
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 860 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://www.desmos.com/calculator");
  await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 60000 });
  await page.evaluate(() => DSM.enablePlugin("vector-rows"));
  await page.waitForFunction(() => DSM.enabledPlugins["vector-rows"]);

  for (const scene of SCENES) {
    console.log(`\n== ${scene.name}`);
    await page.evaluate(
      ({ rows, bounds }) => {
        Calc.setBlank();
        Calc.setExpressions(rows.map((latex, i) => ({ id: `r${i}`, latex })));
        Calc.setMathBounds(bounds);
      },
      { rows: scene.rows, bounds: scene.bounds }
    );
    await new Promise((r) => setTimeout(r, 2500));
    if (scene.point) {
      // p moved where the scene wants it, as a drag would leave it.
      const [x, y, row] = scene.point;
      await page.evaluate(
        ({ id, point }) =>
          Calc.controller.dispatch({
            type: "dsm-manage-metadata-update-for-expr",
            id,
            obj: { vectorRows: { point } },
          }),
        { id: `r${row}`, point: [x, y] }
      );
      await new Promise((r) => setTimeout(r, 1500));
    }
    if (scene.drag) {
      // p dragged with the mouse, as a student would.
      const [from, to, row, text] = scene.drag;
      const px = await page.evaluate(
        ([from, to]) => {
          const r = document
            .querySelector("canvas.dcg-graph-inner")
            .getBoundingClientRect();
          const b = Calc.graphpaperBounds.mathCoordinates;
          const toScreen = ([x, y]) => [
            r.left + ((x - b.left) / (b.right - b.left)) * r.width,
            r.top + ((b.top - y) / (b.top - b.bottom)) * r.height,
          ];
          return [toScreen(from), toScreen(to)];
        },
        [from, to]
      );
      await page.mouse.move(...px[0]);
      await page.mouse.down();
      for (let i = 1; i <= 10; i++)
        await page.mouse.move(
          px[0][0] + ((px[1][0] - px[0][0]) * i) / 10,
          px[0][1] + ((px[1][1] - px[0][1]) * i) / 10
        );
      await page.mouse.up();
      await new Promise((r) => setTimeout(r, 2000));
      const line = await page.evaluate(
        (id) =>
          document
            .querySelector(`.dcg-expressionitem[expr-id="${id}"] .dsm-vr-line`)
            ?.textContent.replace(/\s+/g, " "),
        `r${row}`
      );
      check(line?.includes(text), `p dragged: the line says "${text}"`, line);
      // Back where the scene had it, for the picture.
      await page.evaluate(
        ({ id, point }) =>
          Calc.controller.dispatch({
            type: "dsm-manage-metadata-update-for-expr",
            id,
            obj: { vectorRows: { point } },
          }),
        { id: `r${row}`, point: from }
      );
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (scene.switchOn !== undefined) {
      const box = await page.evaluate((id) => {
        const chip = [
          ...document.querySelectorAll(
            `.dcg-expressionitem[expr-id="${id}"] .dsm-vr-line .dsm-vr-chip`
          ),
        ].find((c) => c.textContent.trim() === "Switch on");
        const r = chip?.getBoundingClientRect();
        return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, `r${scene.switchOn}`);
      check(!!box, "the matrix row offers Switch on");
      if (box) await page.mouse.click(box.x, box.y);
      await new Promise((r) => setTimeout(r, 3500));
      const settings = await page.evaluate(() => ({
        grid: Calc.settings.showGrid,
        x: Calc.settings.showXAxis,
      }));
      check(
        settings.grid === false && settings.x === false,
        "Desmos's own grid and axes hidden"
      );
      if (scene.name === "shear") {
        // ▶ Again: s goes back to 0 and slides to 1, picture half way.
        const again = await page.evaluate(() => {
          const chip = [...document.querySelectorAll(".dsm-vr-chip")].find(
            (c) => c.textContent.trim() === "▶ Again"
          );
          const r = chip?.getBoundingClientRect();
          return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        });
        await page.mouse.click(again.x, again.y);
        await new Promise((r) => setTimeout(r, 450));
        const mid = await page.evaluate(() => DSM.vectorRows.slideS);
        await page.screenshot({
          path: path.join(ROOT, "docs/assets/matrix-rows-plugin-shear-mid.png"),
        });
        await new Promise((r) => setTimeout(r, 1500));
        const end = await page.evaluate(() => DSM.vectorRows.slideS);
        check(
          (mid > 0 && mid < 1) || mid === 1,
          "▶ Again slides (or jumps when slow)",
          `s = ${mid} after 0.45 s, ${end} after 2 s`
        );
        check(end === 1, "the slide ends at s = 1");
      }
    }
    for (const [latex, want] of scene.probes ?? []) {
      const got = await page.evaluate(
        (latex) =>
          new Promise((resolve) => {
            const h = Calc.HelperExpression({ latex });
            const done = () => {
              if (Number.isFinite(h.numericValue)) resolve(h.numericValue);
            };
            h.observe("numericValue", done);
            done();
            setTimeout(() => resolve(h.numericValue), 3000);
          }),
        latex
      );
      check(near(got, want), `${latex} = ${want.toFixed(4)}`, `got ${got}`);
    }
    const report = await page.evaluate((n) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        const id = `r${i}`;
        const a = Calc.expressionAnalysis[id] ?? {};
        const line = document.querySelector(
          `.dcg-expressionitem[expr-id="${id}"] .dsm-vr-line`
        );
        out.push({
          error: a.isError ? a.errorMessage : undefined,
          line: line?.textContent.replace(/\s+/g, " ").trim(),
        });
      }
      return out;
    }, scene.rows.length);
    report.forEach((r, i) =>
      console.log(`  r${i}`, r.error ? `ERROR ${r.error}` : "", r.line ?? "")
    );
    check(
      report.every((r) => !r.error),
      "no row shows an error",
      report
        .map((r) => r.error)
        .filter(Boolean)
        .join("; ")
    );
    for (const [i, text] of scene.lines ?? [])
      check(
        report[i].line?.includes(text),
        `row ${i + 1}'s line says "${text}"`,
        report[i].line
      );
    await page.screenshot({
      path: path.join(ROOT, `docs/assets/matrix-rows-plugin-${scene.name}.png`),
    });
    if (scene.switchOn !== undefined) {
      // Switched off again: the grid comes back.
      const off = await page.evaluate((id) => {
        const chip = [
          ...document.querySelectorAll(
            `.dcg-expressionitem[expr-id="${id}"] .dsm-vr-line .dsm-vr-chip`
          ),
        ].find((c) => c.textContent.trim() === "Switch off");
        const r = chip?.getBoundingClientRect();
        return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, `r${scene.switchOn}`);
      check(!!off, "switched on, the row offers Switch off");
      if (off) await page.mouse.click(off.x, off.y);
      await new Promise((r) => setTimeout(r, 1500));
      check(
        await page.evaluate(() => Calc.settings.showGrid === true),
        "switched off, Desmos's grid is back"
      );
    }
  }
  console.log(errors.length ? `\nPAGE ERRORS\n${errors.join("\n")}` : "");
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exitCode = failures ? 1 : 0;
})();
