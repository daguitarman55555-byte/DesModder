// Every flow, fluid, liquid and way of drawing them, left running for ten
// minutes with something in the way, to find what creeps: frames getting
// longer, memory piling up, and a flow drifting away from its own answer.
//
//   node docs/mockups/fluid-stress/long-soak.mjs [--dist=dist] [--out=folder]
//     [--profile] [--minutes=10] [--slow=6] [--jobs=4] [--only=name,name]
//
// `--slow` divides the main thread's speed, to stand in for an old laptop.
// The machine's GPU is shared by the jobs, so compare a row with its own first
// minute, not with another row.
import puppeteer from "puppeteer";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { mkdirSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";

const flag = (name, otherwise) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ??
  otherwise;
const dist = resolve(flag("dist", "dist"));
const out = resolve(flag("out", "docs/assets/fluid-stress/soak"));
const minutes = Number(flag("minutes", 10));
const slow = Number(flag("slow", 6));
const jobs = Number(flag("jobs", 4));
const profiled = process.argv.includes("--profile");
const only = flag("only")?.split(",");
mkdirSync(out, { recursive: true });

const R = String.raw;
const disc = (x, y, r) =>
  R`\left(x-\left(${x}\right)\right)^{2}+\left(y-\left(${y}\right)\right)^{2}\le${r * r}`;
const one = [disc(-6, 0, 1)];
// Flow round a cylinder, and one that also swings with the clock.
const round = {
  p: R`1-\frac{x^{2}-y^{2}}{\left(x^{2}+y^{2}\right)^{2}}`,
  q: R`-\frac{2xy}{\left(x^{2}+y^{2}\right)^{2}}`,
};
const lorenz = {
  p: R`10\left(y-x\right)`,
  q: R`x\left(28-6z\right)-y`,
  z: R`6xy-\frac{8}{3}z`,
};
const flow2 = (more = {}) => ({
  field: round,
  solids: [disc(0, 0, 1)],
  draw: "flow",
  ...more,
});
const flow3 = (space, more = {}) => ({
  three: true,
  field: lorenz,
  draw: "flow",
  space,
  ...more,
});

const CASES = {
  "fluid spin": { solids: one, fluid: { mode: "windTunnel", reynolds: 100 } },
  "fluid speed Re 1000": {
    solids: one,
    fluid: {
      mode: "windTunnel",
      reynolds: 1000,
      show: "speed",
      speedMode: "accurate",
    },
  },
  "fluid pressure Re 2000": {
    solids: one,
    fluid: {
      mode: "windTunnel",
      reynolds: 2000,
      show: "pressure",
      speedMode: "lively",
    },
  },
  "fluid dragged solid": {
    solids: [disc("a", 0, 1)],
    drag: true,
    fluid: { mode: "windTunnel", reynolds: 200 },
  },
  "fluid swinging solid, particles, arrows": {
    solids: [disc(-6, R`\sin\left(t\right)`, 1)],
    draw: "both",
    fluid: { mode: "windTunnel", reynolds: 200, writeback: true },
  },
  "fluid eight solids, written to graph": {
    solids: [-6, -3, 0, 3].flatMap((x) => [
      disc(x, 2, 0.7),
      disc(x + 1.5, -2, 0.7),
    ]),
    fluid: { mode: "windTunnel", reynolds: 500, writeback: true },
  },
  "fluid 1024 cells": {
    solids: one,
    fluid: { mode: "windTunnel", reynolds: 200, cellsAcross: 1024 },
  },
  "fluid stirred box": {
    solids: [disc(2, 0, 1)],
    field: { p: "-y", q: "x" },
    fluid: { mode: "stirredBox", reynolds: 200 },
  },
  "flow streamlines": flow2(),
  "flow texture": flow2({ look: "texture" }),
  "flow 1M glow": flow2({ flow: { particleCount: 1_000_000, glow: 0.5 } }),
  "flow of a changing field": flow2({
    field: { p: R`\sin\left(y+t\right)`, q: R`\cos\left(x-t\right)` },
  }),
  "arrows still": flow2({ draw: "arrows" }),
  "arrows streaming": flow2({ draw: "arrows", move: true }),
  "3D particles": flow3({ flowLook: "particles" }),
  "3D particles 1M": flow3({
    flowLook: "particles",
    particlesAuto: false,
    particles: 1_000_000,
  }),
  "3D lines moving": flow3({ flowLook: "traced", animate: true }),
  "3D lines still": flow3({ flowLook: "traced", animate: false }),
  "3D arrows streaming": flow3(
    { look: "arrows" },
    { draw: "arrows", move: true }
  ),
  "3D cloud": flow3({ look: "cloud" }, { draw: "arrows" }),
  "liquid FLIP paddle": { page: "flip-bench/index.html", press: "Paddle" },
  "liquid FLIP pour": { page: "flip-bench/index.html", press: "Pour" },
  "liquid lattice": { page: "liquid-mockup.html" },
};

const names = Object.keys(CASES).filter(
  (name) => only === undefined || only.some((o) => name.includes(o))
);

/** What one window of frames was like, and what has piled up by its end. */
async function sample(page, client, window) {
  const before = await client.send("Performance.getMetrics");
  const frames = await page.evaluate(async (ms) => {
    const gaps = [];
    let last = performance.now();
    const end = last + ms;
    await new Promise((done) => {
      const loop = (now) => {
        gaps.push(now - last);
        last = now;
        if (now < end) requestAnimationFrame(loop);
        else done();
      };
      requestAnimationFrame(loop);
    });
    gaps.sort((a, b) => a - b);
    return {
      count: gaps.length,
      seconds: gaps.reduce((a, b) => a + b, 0) / 1000,
      p95: gaps[Math.floor(gaps.length * 0.95)],
    };
  }, window);
  const after = await client.send("Performance.getMetrics");
  const at = (m, name) => m.metrics.find((x) => x.name === name).value;
  const spent = (name) =>
    (1000 * (at(after, name) - at(before, name))) / frames.count;
  await client.send("HeapProfiler.collectGarbage");
  const kept = await client.send("Performance.getMetrics");
  const flow = await page.evaluate(() => {
    const fluid = globalThis.DSM?.enabledPlugins?.["vector-tools"]?.fluid;
    const lattice = fluid?.overlay?.current;
    const page = globalThis.liquidPage;
    if (page)
      return {
        realTime: page.state.ratio,
        peak: page.state.peak,
        error: page.state.error,
        history: page.state.history.length,
      };
    if (document.getElementById("solver-ms")) {
      const text = (id) => document.getElementById(id).textContent;
      return {
        solver: text("solver-ms"),
        realTime: text("ratio"),
        volume: text("drift"),
        particles: text("count"),
        simulated: text("simtime"),
      };
    }
    if (!lattice) return {};
    const macro = lattice.readMacro();
    const { deltaRho, ux, uy } = macro;
    let mass = 0;
    let swing = 0;
    let energy = 0;
    for (let k = 0; k < ux.length; k++) {
      mass += deltaRho[k];
      swing = Math.max(swing, Math.abs(deltaRho[k]));
      energy += ux[k] ** 2 + uy[k] ** 2;
    }
    const m = fluid.measurements[0];
    return {
      realTime: fluid.readout.realTimeFactor,
      steps: lattice.steps,
      mach: fluid.mach,
      mass: mass / ux.length,
      swing,
      energy: energy / ux.length,
      drag: m?.drag,
      lift: m?.lift,
      strouhal: m?.strouhal,
      says: fluid.message,
    };
  });
  return {
    fps: frames.count / frames.seconds,
    p95: frames.p95,
    script: spent("ScriptDuration"),
    task: spent("TaskDuration"),
    heapMB: at(kept, "JSHeapUsedSize") / 1e6,
    nodes: at(kept, "Nodes"),
    listeners: at(kept, "JSEventListeners"),
    ...flow,
  };
}

/** The functions a profile spent longest in, themselves and with what they call. */
function whoTakes({ nodes, samples, timeDeltas }) {
  const byId = new Map(nodes.map((n) => [n.id, { ...n, self: 0 }]));
  samples.forEach((id, i) => (byId.get(id).self += timeDeltas[i] / 1000));
  const totals = new Map();
  const walk = (node, above) => {
    const f = node.callFrame;
    const key = `${f.functionName || "(anonymous)"} ${f.url.split("/").pop().slice(0, 24)}:${f.lineNumber + 1}`;
    const seen = above.has(key);
    const inside = new Set(above).add(key);
    let all = node.self;
    for (const child of node.children ?? [])
      all += walk(byId.get(child), inside);
    const t = totals.get(key) ?? { "self ms": 0, "all ms": 0 };
    t["self ms"] += node.self;
    if (!seen) t["all ms"] += all;
    totals.set(key, t);
    return all;
  };
  walk(byId.get(nodes[0].id), new Set());
  return Object.fromEntries(
    [...totals]
      .sort((a, b) => b[1]["all ms"] - a[1]["all ms"])
      .slice(0, 45)
      .map(([k, t]) => [
        k,
        {
          "self ms": Math.round(t["self ms"]),
          "all ms": Math.round(t["all ms"]),
        },
      ])
  );
}

async function run(name, port) {
  const c = CASES[name];
  const browser = await puppeteer.launch({
    headless: true,
    protocolTimeout: 120_000,
    args: [
      "--enable-gpu",
      "--use-angle=d3d11",
      ...(c.page
        ? []
        : [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]),
    ],
  });
  const errors = new Set();
  const rows = [];
  const file = name.replace(/[^a-z0-9]+/gi, "-");
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1300, height: 820 });
    page.on("pageerror", (e) => errors.add(String(e.message).slice(0, 200)));
    page.on("console", (m) => {
      if (m.type() === "error" || /webgl/i.test(m.text()))
        errors.add(m.text().slice(0, 200));
    });
    if (c.page) {
      await page.goto(`http://127.0.0.1:${port}/${c.page}`);
      if (c.press)
        await page.evaluate((label) => {
          [...document.querySelectorAll("#scenes button")]
            .find((b) => b.textContent === label)
            .click();
        }, c.press);
    } else {
      await page.goto(
        `https://www.desmos.com/${c.three ? "3d" : "calculator"}`
      );
      await page.waitForSelector(".dsm-pillbox-and-popover", {
        timeout: 60000,
      });
      await page.evaluate(() => DSM.enablePlugin("vector-tools"));
      await page.waitForFunction(() => DSM.enabledPlugins["vector-tools"]);
      await page.evaluate((c) => {
        const vt = DSM.enabledPlugins["vector-tools"];
        vt.setFluid("mode", "off");
        vt.resetConfig();
        if (!c.three)
          Calc.setMathBounds({ left: -11, right: 11, bottom: -6.5, top: 6.5 });
        Calc.setExpressions([
          { id: "slider", latex: "a=-6" },
          ...(c.solids ?? []).map((latex, i) => ({ id: `solid${i}`, latex })),
        ]);
        if (c.field) {
          vt.setSlot("p", c.field.p);
          vt.setSlot("q", c.field.q);
          if (c.field.z) vt.setComponentZ(c.field.z);
        }
        if (c.look) vt.setFlowLook(c.look);
        for (const [k, v] of Object.entries(c.flow ?? {})) vt.setFlow(k, v);
        if (c.space)
          vt.updateConfig((config) => {
            config.space3d = { ...config.space3d, ...c.space };
          });
        vt.setArrowsMove(c.move === true);
        vt.setDrawAs(c.draw ?? "none");
        const { mode, ...rest } = c.fluid ?? {};
        for (const [k, v] of Object.entries(rest)) vt.setFluid(k, v);
        if (mode) vt.setFluid("mode", mode);
        vt.setTimePlaying(true);
        if (c.drag)
          setInterval(() => {
            const at = 3 * Math.sin(performance.now() / 1500) - 4;
            Calc.setExpression({ id: "slider", latex: `a=${at.toFixed(3)}` });
          }, 33);
      }, c);
    }
    const client = await page.createCDPSession();
    await client.send("Performance.enable");
    await client.send("HeapProfiler.enable");
    if (slow > 1)
      await client.send("Emulation.setCPUThrottlingRate", { rate: slow });
    const start = Date.now();
    const elapsed = () => (Date.now() - start) / 60000;
    if (profiled) {
      await client.send("Profiler.enable");
      await new Promise((r) => setTimeout(r, 1000 * 60 * minutes));
      await client.send("Profiler.start");
      await new Promise((r) => setTimeout(r, 8000));
      const { profile } = await client.send("Profiler.stop");
      console.log(name);
      console.table(whoTakes(profile));
      return { name, errors: [...errors], rows };
    }
    // The first minute closely, and then twice a minute.
    const marks = [10, 20, 30, 45];
    for (let s = 60; s <= minutes * 60; s += 30) marks.push(s);
    for (const mark of marks.filter((s) => s <= minutes * 60)) {
      await new Promise((r) =>
        setTimeout(r, Math.max(0, start + 1000 * mark - 5000 - Date.now()))
      );
      rows.push({ at: mark, ...(await sample(page, client, 5000)) });
      if ([30, 60, 300, minutes * 60].includes(mark))
        await page.screenshot({ path: join(out, `${file}-${mark}s.png`) });
    }
    console.log(`${name}: ${elapsed().toFixed(1)} min`);
  } catch (error) {
    errors.add(`stopped: ${String(error).slice(0, 300)}`);
  } finally {
    await browser.close().catch(() => {});
  }
  const result = { name, errors: [...errors], rows };
  writeFileSync(join(out, `${file}.json`), JSON.stringify(result, null, 1));
  return result;
}

const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
};
const pages = resolve("docs/mockups");
const server = createServer(async (request, response) => {
  try {
    const path = join(
      pages,
      decodeURIComponent(new URL(request.url, "http://x").pathname)
    );
    if (!path.startsWith(pages)) throw new Error("outside");
    response.setHeader(
      "Content-Type",
      types[extname(path)] ?? "application/octet-stream"
    );
    response.end(await readFile(path));
  } catch {
    response.statusCode = 404;
    response.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));

const waiting = [...names];
const results = [];
await Promise.all(
  Array.from({ length: Math.min(jobs, waiting.length) }, async () => {
    while (waiting.length > 0)
      results.push(await run(waiting.shift(), server.address().port));
  })
);
server.close();

const median = (values) => {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : NaN;
};
const two = (x) => (Number.isFinite(x) ? Number(x.toPrecision(3)) : "");
console.table(
  Object.fromEntries(
    results.map(({ name, rows, errors }) => {
      const early = rows.filter((r) => r.at <= 30);
      const late = rows.slice(-5);
      const pair = (key) =>
        `${two(median(early.map((r) => r[key])))} → ${two(median(late.map((r) => r[key])))}`;
      return [
        name,
        {
          fps: pair("fps"),
          "p95 ms": pair("p95"),
          "script ms": pair("script"),
          "heap MB": pair("heapMB"),
          nodes: pair("nodes"),
          "real time": pair("realTime"),
          mass: pair("mass"),
          swing: pair("swing"),
          errors: errors.length,
        },
      ];
    })
  )
);
for (const r of results) if (r.errors.length) console.log(r.name, r.errors);
