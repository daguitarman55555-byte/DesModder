/* eslint-disable no-console, @typescript-eslint/no-require-imports */
// Systems, open edges and shocks on desmos.com with the built extension
// (dist): Gray–Scott's two rows solved together, a pulse leaving an open
// line, and Burgers' front in the plane under Godunov, with pictures for
// docs/assets.
//   npm run build && node docs/mockups/pde-solvers/systems-live.cjs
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

/** The row's own numerical status, which an exact solution's line hides. */
const status = (page, id) =>
  page.evaluate(
    (id) => DSM.enabledPlugins["ode-fields"].statuses.get(id)?.text ?? "",
    id
  );

/** The row's status once its run has finished. */
const settle = async (page, id, seconds = 60) => {
  for (let k = 0; k < seconds * 4; k++) {
    const text = await status(page, id);
    if (text && /\d+ steps?/.test(text) && !/solving/.test(text)) return text;
    await new Promise((r) => setTimeout(r, 250));
  }
  return status(page, id);
};

const show = (page, rows, bounds) =>
  page.evaluate(
    ({ rows, bounds }) => {
      Calc.setBlank();
      Calc.setExpressions(
        rows.map((row, i) =>
          typeof row === "string"
            ? { id: `r${i}`, latex: row }
            : { id: `r${i}`, ...row }
        )
      );
      Calc.setMathBounds(bounds);
    },
    { rows, bounds }
  );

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
  await page.evaluate(() => DSM.enablePlugin("ode-fields"));
  await page.waitForFunction(() => DSM.enabledPlugins["ode-fields"]);

  // Gray–Scott: u feeds v, v eats u. The u row is hidden, so the plane
  // shows v, the pattern.
  const edges = [
    L`u_{x}\left(-5,y,t\right)=0`,
    L`u_{x}\left(5,y,t\right)=0`,
    L`u_{y}\left(x,-5,t\right)=0`,
    L`u_{y}\left(x,5,t\right)=0`,
  ];
  await show(
    page,
    [
      {
        latex: L`u_{t}=0.01\left(u_{xx}+u_{yy}\right)-uv^{2}+0.04\left(1-u\right)`,
        hidden: true,
      },
      L`v_{t}=0.005\left(v_{xx}+v_{yy}\right)+uv^{2}-0.1v`,
      L`u\left(x,y,0\right)=1-\frac{1}{2}e^{-\left(x^{2}+\left(y-\frac{x}{3}\right)^{2}\right)}`,
      L`v\left(x,y,0\right)=\frac{1}{4}e^{-\left(x^{2}+\left(y-\frac{x}{3}\right)^{2}\right)}`,
      ...edges,
      "t=300",
    ],
    { left: -5.5, right: 5.5, bottom: -5.5, top: 5.5 }
  );
  const gs = await settle(page, "r1", 400);
  check(
    /system in u, v/.test(gs),
    "Gray–Scott: the two rows are one system",
    gs
  );
  check(
    /\d+ steps?/.test(gs) && !/stopped/.test(gs),
    "Gray–Scott runs to t = 300",
    gs
  );
  const shared = await page.evaluate(() => {
    const p = DSM.enabledPlugins["ode-fields"];
    return { lead: p.runs.has("r0"), member: p.runs.has("r1") };
  });
  check(
    shared.lead && !shared.member,
    "one run for both rows, kept under the first",
    JSON.stringify(shared)
  );
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/pde-system-gray-scott.png"),
  });

  // A pulse on an open line leaves through both ends.
  await show(
    page,
    [
      L`u_{tt}=u_{xx}`,
      L`u\left(x,0\right)=e^{-x^{2}}`,
      L`u_{t}\left(x,0\right)=0`,
      "t=14",
    ],
    { left: -6, right: 6, bottom: -0.4, top: 1.2 }
  );
  const wave = await settle(page, "r0");
  check(/waves leave/.test(wave), "the open line says waves leave", wave);
  const left = await page.evaluate(() => {
    const { run } = DSM.enabledPlugins["ode-fields"].runs.get("r0");
    const last = run.snapshots[run.snapshots.length - 1];
    let w = 0;
    run.xs.forEach((x, i) => {
      if (Math.abs(x) < 6) w = Math.max(w, Math.abs(last[i]));
    });
    return { w, t: run.t };
  });
  check(
    left.t >= 14 && left.w < 0.01,
    "by t = 14 nothing has come back on screen",
    JSON.stringify(left)
  );
  // As an x–t heatmap both halves run off the screen and nothing returns.
  await page.evaluate(() =>
    DSM.enabledPlugins["ode-fields"].setView("r0", "x–t heatmap")
  );
  // t runs up the screen: up to 14, past the time both halves leave.
  await page.evaluate(() =>
    Calc.setMathBounds({ left: -8, right: 8, bottom: -0.5, top: 14 })
  );
  await settle(page, "r0");
  await new Promise((r) => setTimeout(r, 1500));
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/pde-open-edges.png"),
  });

  // Burgers' front in the plane: Godunov, no wiggle.
  await show(
    page,
    [
      L`u_{t}=-u\left(u_{x}+u_{y}\right)`,
      L`u\left(x,y,0\right)=\frac{1}{2}-\frac{1}{2}\tanh\left(4\left(x+y\right)+2\cos\left(2y\right)\right)`,
      "t=1.5",
    ],
    { left: -3, right: 3, bottom: -3, top: 3 }
  );
  const shock = await settle(page, "r0");
  check(/Godunov,/.test(shock), "Auto picks Godunov", shock);
  check(/conservation law/.test(shock), "and reads a conservation law", shock);
  const range = await page.evaluate(() => {
    const { run } = DSM.enabledPlugins["ode-fields"].runs.get("r0");
    const last = run.snapshots[run.snapshots.length - 1];
    return { lo: Math.min(...last), hi: Math.max(...last) };
  });
  check(
    range.lo > -1e-6 && range.hi < 1 + 1e-6,
    "the front makes no new extreme",
    JSON.stringify(range)
  );
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/pde-shock-godunov.png"),
  });

  // Schrödinger's packet, u + iv, leaves an open line through the matched
  // layer: |ψ| on screen falls to almost nothing once it has gone.
  await show(
    page,
    [
      L`u_{t}=-v_{xx}`,
      L`v_{t}=u_{xx}`,
      L`u\left(x,0\right)=e^{-x^{2}}\cos\left(2x\right)`,
      L`v\left(x,0\right)=e^{-x^{2}}\sin\left(2x\right)`,
      "t=6",
    ],
    { left: -10, right: 10, bottom: -1.2, top: 1.2 }
  );
  const schr = await settle(page, "r0", 120);
  check(
    /waves leave/.test(schr),
    "Schrödinger's open line lets waves out",
    schr
  );
  const kept = await page.evaluate(() => {
    const { run } = DSM.enabledPlugins["ode-fields"].runs.get("r0");
    const last = run.snapshots[run.snapshots.length - 1];
    const n = run.nx;
    let w = 0;
    run.xs.forEach((x, i) => {
      if (Math.abs(x) < 4) w = Math.max(w, Math.hypot(last[i], last[n + i]));
    });
    return { w, t: run.t };
  });
  // The free packet's own slow tail: |ψ| ≤ (1 + 16t²)^(−1/4) ≈ 0.2 at t = 6;
  // walls would send back a third of it.
  check(
    kept.t >= 6 && kept.w < 0.25,
    "the packet leaves without coming back",
    JSON.stringify(kept)
  );
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/pde-schrodinger-pml.png"),
  });

  // Shallow water as h and hu: a dam breaks, Godunov with HLL fluxes.
  await show(
    page,
    [
      L`h_{t}=-m_{x}`,
      {
        latex: L`m_{t}=-\left(\frac{2m}{h}m_{x}-\frac{m^{2}}{h^{2}}h_{x}+9.8hh_{x}\right)`,
        hidden: true,
      },
      L`h\left(x,0\right)=1.5-0.5\tanh\left(10x\right)`,
      L`m\left(x,0\right)=0`,
      L`h_{x}\left(-5,t\right)=0`,
      L`h_{x}\left(5,t\right)=0`,
      L`m\left(-5,t\right)=0`,
      L`m\left(5,t\right)=0`,
      "t=0.5",
    ],
    { left: -5.5, right: 5.5, bottom: 0.5, top: 2.3 }
  );
  const dam = await settle(page, "r0", 120);
  check(/Godunov/.test(dam), "the dam break is solved by Godunov", dam);
  check(
    /conservation laws for h, m/.test(dam),
    "and read as conservation laws for h and m",
    dam
  );
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/pde-shallow-water.png"),
  });

  // Two waves second order in t, one system: u + v and u − v are each one
  // mode, of frequency 1 and √3.
  await show(
    page,
    [
      L`u_{tt}=u_{xx}-\left(u-v\right)`,
      L`v_{tt}=v_{xx}-\left(v-u\right)`,
      L`u\left(x,0\right)=\sin\left(x\right)`,
      L`u_{t}\left(x,0\right)=0`,
      L`u\left(0,t\right)=0`,
      L`u\left(\pi,t\right)=0`,
      L`v\left(x,0\right)=0`,
      L`v_{t}\left(x,0\right)=\sin\left(x\right)`,
      L`v\left(0,t\right)=0`,
      L`v\left(\pi,t\right)=0`,
      "t=2",
    ],
    { left: -0.4, right: 3.6, bottom: -1.2, top: 1.2 }
  );
  const waves = await settle(page, "r0", 60);
  check(/system in u, v/.test(waves), "coupled waves: one system", waves);
  const gap = await page.evaluate(() => {
    const { run } = DSM.enabledPlugins["ode-fields"].runs.get("r0");
    const last = run.snapshots[run.snapshots.length - 1];
    const n = run.nx;
    const r3 = Math.sqrt(3);
    const t = run.t;
    const s = Math.cos(t) + Math.sin(t);
    const d = Math.cos(r3 * t) - Math.sin(r3 * t) / r3;
    let w = 0;
    run.xs.forEach((x, i) => {
      w = Math.max(
        w,
        Math.abs(last[i] - ((s + d) / 2) * Math.sin(x)),
        Math.abs(last[n + i] - ((s - d) / 2) * Math.sin(x))
      );
    });
    return { w, t, used: run.used };
  });
  check(
    gap.t === 2 && gap.w < 1e-3,
    "coupled waves match the exact solution",
    JSON.stringify(gap)
  );
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/pde-system-coupled-waves.png"),
  });

  // A steady system: the biharmonic equation split in two, Δu = v and
  // Δv = 4 sin x sin y, so u = sin x sin y. The v row is hidden.
  const S = L`\sin\left(x\right)\sin\left(y\right)`;
  const wall = (u) => [
    `${u}\\left(0,y\\right)=0`,
    `${u}\\left(\\pi,y\\right)=0`,
    `${u}\\left(x,0\\right)=0`,
    `${u}\\left(x,\\pi\\right)=0`,
  ];
  await show(
    page,
    [
      L`u_{xx}+u_{yy}=v`,
      { latex: L`v_{xx}+v_{yy}=4${S}`, hidden: true },
      ...wall("u"),
      ...wall("v"),
    ],
    { left: -0.4, right: 3.6, bottom: -0.4, top: 3.6 }
  );
  let steadyText = "";
  for (let k = 0; k < 240; k++) {
    steadyText = await status(page, "r0");
    if (/settled|stopped/.test(steadyText)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  check(
    /system in u, v.*by relaxation/.test(steadyText) &&
      /settled after \d+ sweeps/.test(steadyText),
    "the steady pair is one system and settles",
    steadyText
  );
  const bi = await page.evaluate(() => {
    const { run } = DSM.enabledPlugins["ode-fields"].runs.get("r0");
    const [pic] = run.snapshots;
    const n = run.nx * run.ny;
    let w = 0;
    for (let j = 0; j < run.ny; j++)
      for (let i = 0; i < run.nx; i++) {
        const s = Math.sin(run.xs[i]) * Math.sin(run.ys[j]);
        const k = j * run.nx + i;
        w = Math.max(w, Math.abs(pic[k] - s), Math.abs(pic[n + k] + 2 * s));
      }
    return { w, sweeps: run.steps };
  });
  check(
    bi.w < 2e-3,
    "the steady pair matches u = sin x sin y, v = −2u",
    JSON.stringify(bi)
  );
  await page.screenshot({
    path: path.join(ROOT, "docs/assets/pde-steady-system.png"),
  });

  check(errors.length === 0, "no page errors", errors.join(" | "));
  await browser.close();
  console.log(failures ? `\n${failures} failed` : "\nall passed");
  process.exit(failures ? 1 : 0);
})();
