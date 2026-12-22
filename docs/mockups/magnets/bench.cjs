/**
 * Opens the mock-up in a headless Chrome (frames are not throttled there, as
 * they are in a hidden tab), checks that no row is in error, times a drag, and
 * takes pictures.
 *
 *   node docs/mockups/magnets/bench.cjs [out-dir]
 *   node docs/mockups/magnets/bench.cjs [out-dir] --drag
 *
 * --drag moves a magnet with the mouse and counts how often the graph follows.
 * A bare point is dragged first and last: that is as fast as Desmos goes on
 * this computer, and if the two disagree something else was using it and the
 * run says nothing.
 */
const path = require("path");
const fs = require("fs");
const http = require("http");
const puppeteer = require("puppeteer");

const out = process.argv[2] ?? path.join(__dirname, "shots");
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

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = await serve();
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 1100 });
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
    window.errs = () =>
      Object.entries(Calc.expressionAnalysis)
        .filter(([, x]) => x.isError)
        .map(([i, x]) => `${i}: ${x.errorMessage.slice(0, 160)}`);
    window.settle = () =>
      new Promise((r) => Calc.asyncScreenshot({ width: 200, height: 200 }, r));
    // One position after another: the time until each is on the graph.
    window.drag = async (n = 7) => {
      const t = [];
      for (let i = 0; i < n; i++) {
        const s = performance.now();
        set({ "Y_{1}": (0.07 * (i + 1)).toFixed(2) });
        await settle();
        t.push(performance.now() - s);
      }
      t.sort((a, b) => a - b);
      return Math.round(t[n >> 1]);
    };
    Calc.updateSettings({ expressionsCollapsed: true });
  });
  const run = async (label, values, shot) => {
    await page.evaluate(async (v) => {
      set(v);
      await settle();
    }, values);
    const { ms, errors } = await page.evaluate(async () => ({
      ms: await drag(),
      errors: errs(),
    }));
    console.log(
      `${label}: ${ms} ms${errors.length ? "\n  " + errors.join("\n  ") : ""}`
    );
    if (shot) {
      await new Promise((r) => setTimeout(r, 400));
      await page.screenshot({ path: path.join(out, `${shot}.png`) });
    }
  };
  // What a blank graph costs to redraw here: subtract it from the rest.
  const blank = await page.evaluate(async () => {
    const was = Calc.getState();
    Calc.setBlank();
    Calc.setExpression({ id: "v_Y1", latex: "Y_{1}=0" });
    await settle();
    const ms = await drag();
    Calc.setState(was);
    await settle();
    return ms;
  });
  console.log(`blank graph: ${blank} ms`);
  const OFF = {
    "M_{field}": 0,
    "M_{lines}": 0,
    "M_{compass}": 0,
    "M_{force}": 0,
    "M_{earth}": 0,
    "M_{motion}": 2,
  };
  const ONE = { "N_{m}": 1, "X_{1}": 0 };
  if (process.argv.includes("--drag")) {
    const scenes = {
      "a bare point": null,
      "1 bar, lines": { field: 0 },
      "1 bar, field": { lines: 0 },
      "1 bar, field and lines": {},
      "1 bar, lines, compasses": { field: 0, compass: 1 },
      "2 bars, lines, forces": { field: 0, count: 2, force: 1 },
      "6 magnets, lines": { field: 0, count: 6 },
      "6 magnets, field": { lines: 0, count: 6 },
      "6 magnets, frozen lines": { field: 0, count: 6, lines: 2 },
      "a bare point again": null,
    };
    for (const [name, options] of Object.entries(scenes)) {
      const at = await page.evaluate(async (o) => {
        Calc.updateSettings({ expressionsCollapsed: true });
        const state = magnetState(o ?? {});
        if (o === null) {
          state.expressions.list = state.expressions.list
            .filter((e) => ["h1", "v_X1", "v_Y1"].includes(e.id))
            .map((e) => ({ ...e, folderId: undefined }))
            .map((e) =>
              e.id === "h1" ? { ...e, pointSize: "10", pointOpacity: "1" } : e
            );
          delete state.expressions.ticker;
        }
        Calc.setState(state);
        await new Promise((r) => setTimeout(r, 1500));
        const x = Calc.HelperExpression({ latex: "X_{1}" });
        const y = Calc.HelperExpression({ latex: "Y_{1}" });
        window.moved = 0;
        x.observe("numericValue", () => window.moved++);
        await new Promise((r) => setTimeout(r, 300));
        return Calc.mathToPixels({ x: x.numericValue, y: y.numericValue });
      }, options);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await page.mouse.move(at.x - 2, at.y);
      await page.mouse.move(at.x, at.y);
      await wait(400);
      await page.mouse.down();
      await page.evaluate(() => {
        window.moved = 0;
        window.began = performance.now();
      });
      const end = Date.now() + 3000;
      for (let k = 0; Date.now() < end; k++) {
        await page.mouse.move(
          at.x + 0.7 * (k % 80),
          at.y + 20 * Math.sin(k / 13)
        );
        await wait(10);
      }
      const rate = await page.evaluate(
        () => (1000 * moved) / (performance.now() - began)
      );
      await page.mouse.up();
      console.log(`${name}: ${rate.toFixed(1)} frames a second`);
    }
    await browser.close();
    server.close();
    return;
  }
  if (!process.argv.includes("--rate")) {
    await run("nothing drawn but 1 bar", { ...OFF, ...ONE });
    await run("1 bar, lines", { "M_{lines}": 1 }, "bar");
    await run(
      "1 bar, lines and compasses",
      { "M_{compass}": 1 },
      "bar-compasses"
    );
    const SIX = {
      "N_{m}": 6,
      "S_{4}": 4,
      "S_{5}": 5,
      "S_{6}": 6,
      "X_{1}": -3.5,
    };
    await run(
      "2 bars, lines",
      { ...OFF, ...SIX, "N_{m}": 2, "M_{lines}": 1 },
      "two-bars"
    );
    await run("6 magnets, nothing", { ...OFF, ...SIX });
    await run("6 magnets, compasses", { "M_{compass}": 1 });
    await run("6 magnets, lines", { "M_{compass}": 0, "M_{lines}": 1 });
    await run("6 magnets, half the steps", { "K_{steps}": 18 });
    await run(
      "6 magnets, all",
      { "K_{steps}": 36, "M_{compass}": 1, "M_{force}": 1, "M_{earth}": 2 },
      "six"
    );
  }
  // Frames a second, as felt: how many different pictures of the field reach
  // the graph while the mouse drags a magnet, and while magnets move.
  if (process.argv.includes("--rate")) {
    const quiet = {
      ...OFF,
      "X_{1}": -3.5,
      "Y_{1}": 0,
      "X_{2}": 3.5,
      "Y_{2}": 0,
    };
    const start = () =>
      page.evaluate(() => {
        window.seen = 0;
        window.watch ??= [
          R1("X_{m}\\left[1\\right]+Y_{m}\\left[1\\right]"),
          R1("\\operatorname{total}\\left(P_{1}.x+P_{1}.y\\right)"),
        ];
        function R1(latex) {
          const h = Calc.HelperExpression({ latex });
          return h;
        }
        window.watch[1].unobserve("numericValue");
        window.watch[1].observe("numericValue", () => window.seen++);
        window.t0 = performance.now();
      });
    const stop = () =>
      page.evaluate(
        () =>
          Math.round((10000 * window.seen) / (performance.now() - window.t0)) /
          10
      );
    for (const [label, v] of [
      ["1 bar, lines", { "N_{m}": 1, "M_{lines}": 1 }],
      [
        "1 bar, lines and compasses",
        { "N_{m}": 1, "M_{lines}": 1, "M_{compass}": 1 },
      ],
      [
        "2 bars, lines and forces",
        { "N_{m}": 2, "M_{lines}": 1, "M_{force}": 1 },
      ],
      ["6 magnets, lines", { "N_{m}": 6, "M_{lines}": 1 }],
      ["6 magnets, lines frozen", { "N_{m}": 6, "M_{lines}": 2 }],
      [
        "6 magnets, everything",
        {
          "N_{m}": 6,
          "M_{lines}": 1,
          "M_{compass}": 1,
          "M_{force}": 1,
          "M_{earth}": 2,
        },
      ],
    ]) {
      await page.evaluate(
        async (v) => {
          set(v);
          await settle();
        },
        { ...quiet, ...v }
      );
      // A step of the motion may still have been on its way: place it again.
      await new Promise((r) => setTimeout(r, 400));
      await page.evaluate((v) => set(v), quiet);
      await new Promise((r) => setTimeout(r, 400));
      await page.evaluate((v) => set(v), v);
      await new Promise((r) => setTimeout(r, 400));
      const at = await page.evaluate(() =>
        Calc.mathToPixels({ x: -3.5, y: 0 })
      );
      await page.mouse.move(at.x - 2, at.y);
      await page.mouse.move(at.x, at.y);
      await new Promise((r) => setTimeout(r, 400));
      await page.mouse.down();
      await start();
      const end = Date.now() + 2000;
      for (let k = 0; Date.now() < end; k++) {
        await page.mouse.move(
          at.x + 40 * Math.sin(k / 9),
          at.y + 40 * Math.sin(k / 13)
        );
        await new Promise((r) => setTimeout(r, 12));
      }
      const dragged = await stop();
      await page.mouse.up();
      let moving = "";
      if (v["N_{m}"] > 1) {
        await page.evaluate((v) => set(v), { ...quiet, ...v, "M_{motion}": 1 });
        await start();
        await new Promise((r) => setTimeout(r, 1500));
        moving = `, moving by themselves ${await stop()}`;
      }
      console.log(`${label}: dragged ${dragged} frames a second${moving}`);
    }
    await browser.close();
    return server.close();
  }

  // For comparison: the same picture as contours of the flat flux function.
  if (process.argv.includes("--contours")) {
    const ms = await page.evaluate(async () => {
      const R = String.raw;
      const out = [];
      for (const n of [1, 2, 4]) {
        const at = [
          [-4, 2],
          [4, 2],
          [-4, -3],
          [4, -3],
        ].slice(0, n);
        const P = [],
          Q = [];
        for (const [i, [x, y]] of at.entries()) {
          const d = i === 0 ? "+Y_{1}" : "";
          for (const s of [1, -1]) {
            P.push(R`\left(${x - 1.5 * s},${y + 0.4 * s}${d}\right)`);
            Q.push(s);
          }
        }
        Calc.setBlank();
        Calc.setExpressions([
          { id: "v_Y1", latex: "Y_{1}=0" },
          { id: "P", latex: R`P=\left[${P}\right]`, hidden: true },
          { id: "Q", latex: R`Q=\left[${Q}\right]`, hidden: true },
          {
            id: "g",
            latex: R`g\left(u,h\right)=\frac{u}{2}\ln\left(u^{2}+h^{2}\right)+h\arctan\left(u,h\right)`,
            hidden: true,
          },
          {
            id: "a",
            latex: R`a\left(x,y\right)=\operatorname{total}\left(Q\left(g\left(3-Q\left(x-P.x\right),\left|y-P.y\right|\right)+g\left(Q\left(x-P.x\right),\left|y-P.y\right|\right)\right)\right)`,
            hidden: true,
          },
          { id: "c", latex: R`\left[-8...8\right]\cdot0.3=a\left(x,y\right)` },
        ]);
        await settle();
        out.push(`${n} magnets, contours: ${await drag(3)} ms ${errs()}`);
      }
      return out;
    });
    console.log(ms.join("\n"));
    await page.screenshot({ path: path.join(out, "contours.png") });
  }
  await browser.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
