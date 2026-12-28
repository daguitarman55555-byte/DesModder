// Built-extension acceptance, both products and both demo modes. No forced software GPU.
const puppeteer = require("puppeteer"),
  fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "../../..");
const out =
  process.env.AP_OUTPUT ||
  path.resolve(root, "../../outputs/ap-physics-roadmap");
fs.mkdirSync(out, { recursive: true });
const ids = (
  process.env.AP_IDS ||
  "ap-projectile,ap-shm,ap-circular,ap-nozzle,ap-conductor,ap-induction"
).split(",");
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    args: [
      `--disable-extensions-except=${root}/dist`,
      `--load-extension=${root}/dist`,
    ],
  });
  const results = [],
    logs = [];
  try {
    for (const dim of (process.env.AP_DIMS || "2d,3d").split(",")) {
      const page = await b.newPage();
      await page.setViewport({ width: 1200, height: 800 });
      page.on("pageerror", (e) =>
        logs.push({ dim, type: "pageerror", message: e.message })
      );
      page.on("console", (m) => {
        if (["error", "warn"].includes(m.type()))
          logs.push({ dim, type: m.type(), message: m.text() });
      });
      await page.goto(
        "https://www.desmos.com/" + (dim === "3d" ? "3d" : "calculator")
      );
      await page.waitForSelector(".dsm-pillbox-and-popover", {
        timeout: 60000,
      });
      await page.evaluate(() => DSM.enablePlugin("vector-tools"));
      await page.waitForFunction(() => DSM.enabledPlugins["vector-tools"]);
      for (const id of ids) {
        await page.evaluate(async (id) => {
          const v = DSM.enabledPlugins["vector-tools"];
          v.setTimePlaying(false);
          Calc.setBlank();
          v.setDemoMode("explanatory");
          v.applyGalleryPreset(id, true);
          await new Promise((r) => setTimeout(r, 2000));
          v.setTimePlaying(false);
          v.resetClock();
        }, id);
        for (const mode of ["explanatory", "majestic"]) {
          const r = await page.evaluate(
            async ({ mode, dim }) => {
              const v = DSM.enabledPlugins["vector-tools"],
                wait = (n) => new Promise((r) => setTimeout(r, n));
              v.setDemoMode(mode);
              await wait(1000);
              v.setTimePlaying(false);
              v.resetClock();
              const errors = () =>
                Calc.getExpressions()
                  .filter((e) => Calc.expressionAnalysis[e.id]?.isError)
                  .map((e) => ({
                    id: e.id,
                    error: Calc.expressionAnalysis[e.id].errorMessage,
                  }));
              const defaults = errors();
              const sliders = [];
              for (const s of v.presetVariables.filter(
                (s) => !s.toggle && !/^(p_|s_|T_)/.test(s.name)
              )) {
                const h = Calc.HelperExpression({ latex: s.name });
                await wait(80);
                const ms = [];
                for (const sign of [1, -1, 2]) {
                  let value = Math.min(
                    s.max,
                    Math.max(s.min, s.value + sign * (s.step || 0.1))
                  );
                  if (value === h.numericValue) value = (s.min + s.max) / 2;
                  const start = performance.now();
                  v.setPresetVariable(s.id, value);
                  while (
                    Math.abs(h.numericValue - value) > 1e-8 ||
                    !Number.isFinite(h.numericValue)
                  ) {
                    if (performance.now() - start > 15000)
                      throw Error("timing timeout");
                    await wait(2);
                  }
                  ms.push(performance.now() - start);
                  await wait(60);
                }
                v.setPresetVariable(s.id, s.value);
                await wait(100);
                sliders.push({ name: s.name, ms });
              }
              for (const s of v.presetVariables.filter((s) => s.toggle))
                v.setPresetVariable(s.id, 1);
              await wait(500);
              const allOn = errors();
              for (const s of v.presetVariables.filter((s) => s.toggle))
                v.setPresetVariable(s.id, s.value);
              v.resetClock();
              v.setTimePlaying(true);
              await wait(400);
              const renderer = dim === "3d" ? v.flow3d : v.flowOverlay.renderer;
              const method = dim === "3d" ? "draw" : "frame";
              const original = renderer[method];
              let draws = 0;
              renderer[method] = function (...args) {
                draws++;
                return original.apply(this, args);
              };
              let raf = 0;
              const initialSteps = dim === "3d" ? renderer.frame : null,
                start = performance.now();
              await new Promise((done) => {
                const tick = () => {
                  raf++;
                  if (performance.now() - start < 2000)
                    requestAnimationFrame(tick);
                  else done();
                };
                requestAnimationFrame(tick);
              });
              const elapsed = performance.now() - start;
              renderer[method] = original;
              const steps =
                dim === "3d" ? renderer.frame - initialSteps : draws;
              v.setTimePlaying(false);
              const snapshotTime = v.clockReadout;
              const config = v.getConfig();
              const canvas = document.createElement("canvas"),
                gl = canvas.getContext("webgl2"),
                ext = gl?.getExtension("WEBGL_debug_renderer_info");
              return {
                defaults,
                allOn,
                sliders,
                rafFps: (raf * 1000) / elapsed,
                drawCallsPerSecond: (draws * 1000) / elapsed,
                simulationStepsPerSecond: (steps * 1000) / elapsed,
                snapshotTime,
                running: v.isFlowRunning,
                flowMessage: v.flowMessage,
                mode: v.demoMode,
                palette: config.flow.palette,
                tint: config.flow.tintLatex,
                shown: Calc.getExpressions()
                  .filter((e) => e.id.includes("_object_") && !e.hidden)
                  .map((e) => e.id),
                gpu: ext
                  ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
                  : gl?.getParameter(gl.RENDERER),
                url: location.href,
                title: document.title,
                bodyNonempty:
                  document.querySelectorAll(".dcg-grapher canvas").length > 0,
              };
            },
            { mode, dim }
          );
          r.id = id;
          r.dimension = dim;
          results.push(r);
          await page.screenshot({
            path: path.join(out, `${id}-${dim}-${mode}.png`),
          });
          if (mode === "explanatory") {
            const rect = await page.evaluate(() => {
              const r = document
                .querySelector(".dcg-grapher")
                .getBoundingClientRect();
              const w = Math.min(r.width, r.height) * 0.85;
              return {
                x: r.x + (r.width - w) / 2,
                y: r.y + (r.height - w * 0.74) / 2,
                width: w,
                height: w * 0.74,
              };
            });
            const png = await page.screenshot({
              encoding: "base64",
              clip: rect,
            });
            r.thumbnail = await page.evaluate(async (png) => {
              const im = await createImageBitmap(
                await (await fetch("data:image/png;base64," + png)).blob()
              );
              const c = document.createElement("canvas");
              c.width = 92;
              c.height = 68;
              c.getContext("2d").drawImage(im, 0, 0, 92, 68);
              return c.toDataURL("image/webp", 0.82);
            }, png);
          }
          fs.writeFileSync(
            path.join(out, "live-results.json"),
            JSON.stringify(results, null, 2)
          );
          fs.writeFileSync(
            path.join(out, "browser-log.json"),
            JSON.stringify(logs, null, 2)
          );
          console.log(
            JSON.stringify({
              id,
              dim,
              mode,
              refused: r.defaults.length + r.allOn.length,
              maxMs: Math.max(...r.sliders.flatMap((s) => s.ms)),
              fps: r.simulationStepsPerSecond,
              flow: r.flowMessage,
            })
          );
        }
      }
      await page.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
