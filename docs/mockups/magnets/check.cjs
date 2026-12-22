/**
 * Checks the magnet mock-up in a headless Chrome: its physics against sums
 * done here, and its handles and buttons with a real mouse.
 *
 *   node docs/mockups/magnets/check.cjs physics|mouse|motion|six [out-dir]
 */
const path = require("path");
const fs = require("fs");
const http = require("http");
const puppeteer = require("puppeteer");

const part = process.argv[2] ?? "physics";
const out = process.argv[3] ?? path.join(__dirname, "shots");
const serve = () =>
  new Promise((done) => {
    const server = http.createServer((req, res) => {
      const name = req.url.split("?")[0].replace(/^\/$/, "/index.html");
      const file = path.join(__dirname, path.basename(name));
      if (!fs.existsSync(file)) return res.writeHead(404).end();
      res.setHeader(
        "content-type",
        file.endsWith(".js") ? "text/javascript" : "text/html"
      );
      res.end(fs.readFileSync(file));
    });
    server.listen(0, "127.0.0.1", () => done(server));
  });

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name} ${detail}`);
};
const close = (a, b, rel) =>
  Math.abs(a - b) <= rel * Math.max(1e-9, Math.abs(b));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = await serve();
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1000, height: 1000 });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.Calc !== undefined);
  await page.evaluate(() => {
    window.set = (o) =>
      Calc.setExpressions(
        Object.entries(o).map(([n, v]) => ({
          id: "v_" + n.replace(/[^A-Za-z0-9]/g, ""),
          latex: `${n}=${v}`,
        }))
      );
    // The value of an expression, a number or a list, once it is worked out.
    window.value = (latex) =>
      new Promise((resolve, reject) => {
        const h = Calc.HelperExpression({ latex });
        const got = () => {
          const v = Array.isArray(h.listValue) ? h.listValue : h.numericValue;
          if (Array.isArray(v) || Number.isFinite(v)) resolve(v);
        };
        h.observe("numericValue", got);
        h.observe("listValue", got);
        setTimeout(() => reject(new Error(`no value: ${latex}`)), 5000);
      });
    Calc.updateSettings({ expressionsCollapsed: true });
  });
  const set = async (v) => {
    await page.evaluate((o) => set(o), v);
    await wait(250);
    // Forces, compasses and arrows read a copy the ticker refreshes: wait for
    // it, up to a point, since with all of them off it is left alone.
    await page.evaluate(async () => {
      const on = (names) =>
        Calc.getState().expressions.list.some(
          (e) => names.test(e.id) && e.latex.endsWith("=1")
        );
      const end = performance.now() + 3000;
      for (const [names, stamp] of [
        [/^v_M(compass|force)$/, "w_{0}"],
        [/^v_Mfield$/, "w_{1}"],
      ])
        while (on(names) && performance.now() < end) {
          if ((await value(`\\left|w_{s}-${stamp}\\right|`)) === 0) break;
          await new Promise((r) => setTimeout(r, 50));
        }
    });
  };
  const value = (latex) => page.evaluate((l) => value(l), latex);
  const shot = (name) =>
    page.screenshot({ path: path.join(out, `${name}.png`) });
  const slider = (name) =>
    page.evaluate((n) => {
      const id = "v_" + n.replace(/[^A-Za-z0-9]/g, "");
      const e = Calc.getState().expressions.list.find((x) => x.id === id);
      return Number(e.latex.split("=")[1]);
    }, name);
  // A click counts a few tenths of a second late when much is drawn.
  const becomes = async (name, want) => {
    const end = Date.now() + 3000;
    while ((await slider(name)) !== want && Date.now() < end) await wait(30);
    return (await slider(name)) === want;
  };
  const at = (x, y) =>
    page.evaluate(
      (p) => {
        const q = Calc.mathToPixels(p);
        return [q.x, q.y];
      },
      { x, y }
    );
  const errors = () =>
    page.evaluate(() =>
      Object.entries(Calc.expressionAnalysis)
        .filter(([, x]) => x.isError)
        .map(([i, x]) => `${i}: ${x.errorMessage.slice(0, 160)}`)
    );
  const R = String.raw;
  await wait(1200);
  {
    const e = await errors();
    check(
      "no row in error at the start",
      e.length === 0,
      e.slice(0, 8).join("\n     ")
    );
    if (e.length > 0) {
      await browser.close();
      server.close();
      return process.exit(1);
    }
  }
  const QUIET = {
    "M_{field}": 0,
    "M_{lines}": 0,
    "M_{compass}": 0,
    "M_{earth}": 0,
    "M_{motion}": 2,
  };

  if (part === "physics") {
    // The field of a bar: a sum of point charges over its two faces.
    await set({ ...QUIET, "N_{m}": 1, "X_{1}": 0, "Y_{1}": 0, "T_{1}": 0 });
    const bar = (x, y) => {
      let bx = 0,
        by = 0;
      const n = 20000;
      for (const s of [1, -1])
        for (let k = 0; k < n; k++) {
          const v = -0.5 + (k + 0.5) / n;
          const dx = x - 1.6 * s,
            dy = y - v;
          const r3 = Math.hypot(dx, dy) ** 3;
          bx += (s * dx) / r3 / n;
          by += (s * dy) / r3 / n;
        }
      return [bx, by];
    };
    for (const [x, y] of [
      [3, 0],
      [0, 1],
      [1.7, 0.6],
      [-4, 5],
      [1.6, 0.9],
    ]) {
      const got = [
        await value(R`B\left(${x},${y}\right).x`),
        await value(R`B\left(${x},${y}\right).y`),
      ];
      const want = bar(x, y);
      const err =
        Math.hypot(got[0] - want[0], got[1] - want[1]) / Math.hypot(...want);
      check(
        `bar's field at (${x}, ${y})`,
        err < 1e-4,
        `off by ${err.toExponential(1)}`
      );
    }
    // The arrows drawn are that field, at their own places.
    await set({ "M_{field}": 1 });
    await wait(400);
    {
      const [gx, gy, packed] = [
        await value("A_{x}"),
        await value("A_{y}"),
        await value("A_{s}"),
      ];
      let turned = 0,
        off = 0,
        seen = 0;
      for (let k = 0; k < gx.length; k += 7) {
        if (Math.abs(gx[k]) < 1.8 && Math.abs(gy[k]) < 0.6) continue;
        const want = bar(gx[k], gy[k]);
        const size = Math.floor(packed[k] / 10);
        const turn = packed[k] - 10 * size - Math.PI;
        const strong = Math.min(
          1,
          Math.max(0, (Math.log10(Math.hypot(...want)) + 2.7) / 3)
        );
        seen++;
        off = Math.max(off, Math.abs(size / 1000 - strong));
        turned = Math.max(
          turned,
          Math.abs(Math.sin((turn - Math.atan2(want[1], want[0])) / 2))
        );
      }
      check(
        "arrows are the bar's field",
        seen > 40 && packed.length === gx.length && turned < 1e-3 && off < 2e-3,
        `${gx.length} arrows, ${seen} compared, worst turned by ${turned.toExponential(1)}, strength off by ${off.toExponential(1)}`
      );
    }
    await set({ "M_{field}": 0 });
    const far = [
      await value(R`B\left(40,0\right).x`),
      await value(R`B\left(80,0\right).x`),
    ];
    check(
      "fades as 1/r³",
      close(far[0] / far[1], 8, 0.01),
      `×${(far[0] / far[1]).toFixed(3)} for twice as far`
    );
    // Every shape has no net pole.
    for (let s = 1; s <= 7; s++) {
      await set({ "S_{1}": s });
      const total = await value(R`\operatorname{total}\left(G_{e}\right)`);
      check(
        `shape ${s} has no net pole`,
        Math.abs(total) < 1e-3,
        total.toFixed(5)
      );
      const e = await errors();
      check(`shape ${s} has no row in error`, e.length === 0, e.join("; "));
    }
    // A line stays on the field: its next step is along B.
    await set({ "S_{1}": 1, "M_{lines}": 1 });
    const flux = await value(
      R`\left[\operatorname{total}\left(\frac{G_{e}}{\sqrt{L_{2}}}\left(q.x-P_{1}.x\right)0\right)\operatorname{for}q=Z_{0}\right]`
    );
    check(
      "starts are found",
      Array.isArray(flux) && flux.length >= 8,
      `${flux.length} lines`
    );
    // How far apart the two traces of the same loop end up.
    const ends = [
      await value(R`p_{t}\left(K_{steps},[1...M_{t}]\right).x`),
      await value(R`p_{t}\left(K_{steps},[1...M_{t}]\right).y`),
    ];
    const arrived = ends[0].filter(
      (x, i) => Math.abs(Math.abs(x) - 1.6) < 0.1 && Math.abs(ends[1][i]) < 0.6
    ).length;
    console.log(
      `     ${arrived} of ${ends[0].length} traces land on the far pole within their steps`
    );
    // Forces: equal and opposite, and the right way round.
    await set({
      ...QUIET,
      "N_{m}": 2,
      "M_{force}": 1,
      "X_{1}": -3,
      "X_{2}": 3,
      "S_{2}": 1,
      "Y_{2}": 0,
      "T_{2}": 0,
    });
    let F = await value("F_{x}");
    check(
      "N facing S attract",
      F[0] > 0 && F[1] < 0,
      F.map((v) => v.toFixed(4)).join(", ")
    );
    check("equal and opposite", close(F[0], -F[1], 0.02));
    await set({ "T_{2}": 3.14159265 });
    F = await value("F_{x}");
    check(
      "N facing N repel",
      F[0] < 0 && F[1] > 0,
      F.map((v) => v.toFixed(4)).join(", ")
    );
    await set({ "X_{2}": 3.5, "Y_{2}": 2, "T_{2}": 0.9 });
    F = [await value("F_{x}"), await value("F_{y}"), await value("T_{q}")];
    check(
      "equal and opposite, askew",
      close(F[0][0], -F[0][1], 0.03) && close(F[1][0], -F[1][1], 0.03)
    );
    // Torques about the two centres, and the force's own, add to nothing.
    const spin = F[2][0] + F[2][1] + 6.5 * F[1][1] - 2 * F[0][1];
    check(
      "angular momentum is kept",
      Math.abs(spin) < 0.03 * Math.abs(F[2][0]) + 1e-3,
      spin.toExponential(1)
    );
    // Alone in a uniform field: τ = m B sin, and no force.
    await set({ "N_{m}": 1, "M_{earth}": 2, "T_{1}": 0 });
    const m = 2 * 1.6 * 1.0;
    const [fx, fy, t] = [
      await value("F_{x}"),
      await value("F_{y}"),
      await value("T_{q}"),
    ];
    check(
      "Earth's field turns, never pulls",
      Math.hypot(fx[0], fy[0]) < 1e-6 && close(t[0], m * 0.15, 0.001),
      `τ = ${t[0].toFixed(4)}, mB = ${(m * 0.15).toFixed(4)}`
    );
  }

  if (part === "mouse") {
    const drag = async (from, to) => {
      const a = await at(...from),
        b = await at(...to);
      await page.mouse.move(a[0] - 1, a[1]);
      await page.mouse.move(...a);
      await wait(350);
      await page.mouse.down();
      await wait(150);
      for (let k = 1; k <= 8; k++) {
        await page.mouse.move(
          a[0] + ((b[0] - a[0]) * k) / 8,
          a[1] + ((b[1] - a[1]) * k) / 8
        );
        await wait(40);
      }
      await page.mouse.up();
      await wait(300);
    };
    const click = async (x, y) => {
      const p = await at(x, y);
      await page.mouse.move(p[0] - 1, p[1]);
      await page.mouse.move(...p);
      await wait(350);
      await page.mouse.down();
      await wait(60);
      await page.mouse.up();
      await wait(400);
    };
    await set({ "N_{m}": 1, "X_{1}": -3.5, "Y_{1}": 0 });
    await drag([-3.5, 0], [-1, -2]);
    check(
      "dragging the middle moves it",
      close(await slider("X_{1}"), -1, 0.05) &&
        close(await slider("Y_{1}"), -2, 0.05),
      `${await slider("X_{1}")}, ${await slider("Y_{1}")}`
    );
    await drag([1.15, -2], [-1, 1]);
    check(
      "dragging the ring turns it",
      close(await slider("T_{1}"), Math.PI / 2, 0.02) &&
        close(await slider("X_{1}"), -1, 0.05),
      `θ = ${await slider("T_{1}")}`
    );
    await click(-1.2, -0.9);
    check(
      "clicking the body changes its shape",
      await becomes("S_{1}", 2),
      `shape ${await slider("S_{1}")}`
    );
    await click(1.7, 10.95);
    check("Lines: frozen", await becomes("M_{lines}", 2));
    const field = () => value("A_{s}");
    await click(-3, 10.95);
    check("Field: frozen", await becomes("M_{field}", 2));
    const held = await field();
    await shot("mouse-frozen-before");
    await drag([-1, -2], [4, 3]);
    check("moved past frozen lines", close(await slider("X_{1}"), 4, 0.05));
    check(
      "a frozen field stays as it was",
      held.length > 100 &&
        JSON.stringify(held) === JSON.stringify(await field())
    );
    await shot("mouse-frozen");
    await click(-3, 10.95);
    check("Field: off", await becomes("M_{field}", 0));
    await click(-3, 10.95);
    check("Field: dynamic", await becomes("M_{field}", 1));
    check(
      "a dynamic field has followed the magnet",
      JSON.stringify(held) !== JSON.stringify(await field())
    );
    await click(7.2, 10.95);
    check("Compasses: dynamic", await becomes("M_{compass}", 1));
    await click(-7.8, 10.15);
    check("Forces: dynamic", await becomes("M_{force}", 1));
    await click(-3, 10.15);
    check("Earth: dynamic", await becomes("M_{earth}", 1));
    const a0 = await slider("A_{arth}");
    await wait(700);
    check("Earth's field turns by itself", (await slider("A_{arth}")) > a0);
    // The density knobs: each changes how many are drawn, and only that.
    for (const [name, k, count] of [
      ["field", 0, R`\operatorname{length}\left(A_{x}\right)`],
      ["lines", 1, R`\operatorname{length}\left(k_{s}\right)`],
      ["compass", 2, R`\operatorname{length}\left(C_{x}\right)`],
    ]) {
      const knob = (q) => [-10 + 6.8 * k + 3.45 + 0.3 * q, 11.9];
      await set({ "M_{lines}": 1 });
      const before = await value(count);
      await drag(knob(5), knob(8));
      const more = await value(count);
      await drag(knob(8), knob(2));
      const fewer = await value(count);
      check(
        `${name} density knob`,
        more > before && fewer < before,
        `${before} drawn, ${more} at 8, ${fewer} at 2`
      );
      await drag(knob(2), knob(5));
    }
    await click(1.7, 10.15);
    check("＋ adds a magnet", await becomes("N_{m}", 2));
    await click(7.2, 10.15);
    check("－ takes one away", await becomes("N_{m}", 1));
    await click(-7.8, 10.95);
    check("Magnets: dynamic", await becomes("M_{motion}", 1));
    // While the ticker runs, does Desmos still let a slider be dragged?
    await page.evaluate(() =>
      Calc.updateSettings({ expressionsCollapsed: false })
    );
    await wait(1000);
    const thumb = await page.$(".dcg-slider-graphic, .dcg-thumb");
    const box = thumb && (await thumb.boundingBox());
    if (box) {
      const before = await slider("N_{m}");
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(
        box.x + box.width / 2 + 120,
        box.y + box.height / 2,
        { steps: 5 }
      );
      await page.mouse.up();
      const end = Date.now() + 3000;
      while ((await slider("N_{m}")) === before && Date.now() < end)
        await wait(30);
      check(
        "sliders drag while it runs",
        (await slider("N_{m}")) !== before,
        `N ${before} → ${await slider("N_{m}")}`
      );
    } else console.log("     no slider thumb found");
    await shot("mouse-end");
  }

  if (part === "motion") {
    const pose = async (i) => [
      await slider(`X_{${i}}`),
      await slider(`Y_{${i}}`),
      await slider(`T_{${i}}`),
    ];
    await set({
      ...QUIET,
      "N_{m}": 2,
      "M_{lines}": 1,
      "M_{force}": 1,
      "X_{1}": -3,
      "X_{2}": 3,
      "Y_{2}": 0.6,
      "T_{2}": 0.4,
      "S_{2}": 1,
      "M_{motion}": 1,
    });
    await wait(5000);
    let a = await pose(1),
      b = await pose(2);
    const gap = Math.hypot(b[0] - a[0], b[1] - a[1]);
    check(
      "opposite poles snap end to end",
      gap > 2.9 && gap < 3.6,
      `centres ${gap.toFixed(2)} apart, two half-lengths are 3.2`
    );
    await shot("motion-snap");
    for (let k = 0; k < 4; k++) {
      await wait(200);
      console.log(
        "     ",
        (await pose(1))
          .concat(await pose(2))
          .map((v) => v.toFixed(3))
          .join(" ")
      );
    }
    const a2 = await pose(1),
      b2 = await pose(2);
    const jitter = Math.max(
      ...a.map((v, k) => Math.abs(v - a2[k])),
      ...b.map((v, k) => Math.abs(v - b2[k]))
    );
    check(
      "and then rest",
      jitter < 0.03,
      `moved ${jitter.toFixed(4)} in 0.8 s`
    );
    await set({ "M_{motion}": 2 });
    await set({
      "X_{1}": -1.9,
      "Y_{1}": 0,
      "T_{1}": 0,
      "X_{2}": 1.9,
      "Y_{2}": 0,
      "T_{2}": 3.1416,
    });
    await set({ "M_{motion}": 1 });
    await wait(250);
    a = await pose(1);
    b = await pose(2);
    check(
      "like poles push apart",
      Math.hypot(b[0] - a[0], b[1] - a[1]) > 3.85,
      `${Math.hypot(b[0] - a[0], b[1] - a[1]).toFixed(2)} from 3.80`
    );
    await shot("motion-repel");
  }

  if (part === "six") {
    const pose = async (i) => [
      await slider(`X_{${i}}`),
      await slider(`Y_{${i}}`),
      await slider(`T_{${i}}`),
    ];
    const six = {
      ...QUIET,
      "M_{lines}": 1,
      "M_{force}": 1,
      "N_{m}": 6,
      "S_{3}": 2,
      "S_{4}": 3,
      "S_{5}": 5,
      "S_{6}": 6,
      "M_{motion}": 2,
    };
    await set({
      ...six,
      "X_{1}": -3.5,
      "Y_{1}": 0,
      "T_{1}": 0,
      "X_{2}": 3.5,
      "Y_{2}": 0,
      "T_{2}": 0,
    });
    await set({ "M_{motion}": 1 });
    await wait(1500);
    // How many different positions the graph takes in two seconds.
    const steps = await page.evaluate(async () => {
      const seen = new Set();
      const end = performance.now() + 2000;
      while (performance.now() < end) {
        seen.add(
          Calc.getExpressions()
            .filter((e) => /^v_[XYT]/.test(e.id))
            .map((e) => e.latex)
            .join()
        );
        await new Promise((r) => setTimeout(r, 8));
      }
      return seen.size / 2;
    });
    console.log(
      `     moving, with six magnets, lines and forces: ${steps} steps a second`
    );
    await wait(2500);
    const all = [];
    for (let i = 1; i <= 6; i++) all.push(await pose(i));
    check(
      "six magnets stay finite",
      all.flat().every((v) => Number.isFinite(v) && Math.abs(v) < 30),
      all
        .map((p) =>
          p
            .slice(0, 2)
            .map((v) => v.toFixed(1))
            .join(",")
        )
        .join(" | ")
    );
    await shot("motion-six");
  }
  const e = await errors();
  check("no row in error at the end", e.length === 0, e.join("; "));
  await browser.close();
  server.close();
  process.exitCode = failed ? 1 : 0;
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
