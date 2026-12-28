// Times each pass of the 2D and 3D flows on the real GPU, with timer queries,
// for one or more versions of src/field-rendering, and checks that the 2D
// picture is the same in all of them.
//   node scripts/perf/flow-passes.mjs                  # the working tree
//   node scripts/perf/flow-passes.mjs HEAD .           # a commit against it
//   node scripts/perf/flow-passes.mjs HEAD C:/a/tree . # any other checkout
//   --million: a million particles and up. --best: the fastest sample of each
//   rather than the median, for when something else is using the GPU.
//   --smooth: the 3D flow with its lines multisampled.
//   --quick: only 100,000 particles in 2D.   --json=FILE: raw numbers.
// Prints the median nanoseconds of GPU time per pass, and per particle. Every
// query covers many repeats of a pass, since Chrome rounds timers.
/* eslint-disable no-console */
import esbuild from "esbuild";
import puppeteer from "puppeteer";
import { execSync } from "child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from "fs";
import { tmpdir } from "os";
import path from "path";

const args = process.argv.slice(2);
const quick = args.includes("--quick");
const million = args.includes("--million");
const best = args.includes("--best");
const smooth = args.includes("--smooth");
const jsonFile = args.find((a) => a.startsWith("--json="))?.slice(7);
const versions = args.filter((a) => !a.startsWith("--"));
if (versions.length === 0) versions.push(".");
// Run from the repository root.
const root = process.cwd();
const work = mkdtempSync(path.join(tmpdir(), "flow-bench-"));

/** The folder a version's source is in: a checkout, or a commit unpacked. */
function treeOf(version) {
  if (existsSync(path.join(version, "src/field-rendering")))
    return path.resolve(version);
  const dir = path.join(work, version.replace(/\W/g, "_"));
  mkdirSync(dir, { recursive: true });
  const tar = path.join(work, "src.tar");
  execSync(
    `git archive -o "${tar}" ${version} src tsconfig.json tsconfig-base.json package.json`,
    { cwd: root }
  );
  execSync(`tar -xf ../src.tar`, { cwd: dir });
  return dir;
}

async function bundle(version) {
  const tree = treeOf(version);
  const from = (f) => JSON.stringify(path.join(tree, "src/field-rendering", f));
  const { outputFiles } = await esbuild.build({
    stdin: {
      contents: `export { FlowRenderer, DEFAULT_FLOW_OPTIONS } from ${from("FlowRenderer.ts")};
        export { Flow3DRenderer, DEFAULT_FLOW_3D_OPTIONS } from ${from("Flow3DRenderer.ts")};
        export * as cameras from ${from("camera3d.fixtures.ts")};`,
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "bench",
    nodePaths: [path.join(root, "node_modules")],
    logLevel: "error",
  });
  return outputFiles[0].text;
}

/** Runs in the page. */
async function measure({ counts, passesOf, best, only }) {
  const { FlowRenderer, DEFAULT_FLOW_OPTIONS } = window.bench;
  // The same particles in every version.
  let s = 1;
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const median = (a) => a.sort((x, y) => x - y)[best ? 0 : a.length >> 1];
  // Queries short enough to fit between another program's turns.
  const share = best ? 10 : 1;
  const charges = Array.from({ length: 60 }, (_, i) => {
    const x = (6 * Math.cos(i * 2.4)).toFixed(3);
    const y = (4 * Math.sin(i * 1.7)).toFixed(3);
    const q = i % 2 ? "-1.0" : "1.0";
    return (c) =>
      `${q}*(p.${c}-(${c === "x" ? x : y}))/pow(length(p-vec2(${x},${y}))+0.01,3.0)`;
  });
  const fields = {
    vortex: { kind: "components", p: "-p.y", q: "p.x" },
    waves: {
      kind: "components",
      p: "sin(p.y)+cos(p.x*p.y)",
      q: "cos(p.x)-exp(-p.y*p.y)",
    },
    "ten charges": {
      kind: "components",
      p: charges
        .slice(0, 10)
        .map((f) => f("x"))
        .join("+"),
      q: charges
        .slice(0, 10)
        .map((f) => f("y"))
        .join("+"),
    },
    // A field that is a lot of work at each point, as a special function is.
    "sixty charges": {
      kind: "components",
      p: charges.map((f) => f("x")).join("+"),
      q: charges.map((f) => f("y")).join("+"),
    },
    seeded: {
      kind: "components",
      p: "-p.y",
      q: "p.x",
      seed: "0.2*exp(-0.1*dot(p,p))",
    },
  };
  const rows = [];
  const pictures = {};
  for (const [name, field] of Object.entries(fields)) {
    if (only !== undefined && !only.includes(name)) continue;
    for (const particleCount of counts) {
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "position:absolute;width:1920px;height:1080px";
      document.body.append(canvas);
      const r = new FlowRenderer(canvas);
      const { gl } = r;
      const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      if (ext === null) throw new Error("no GPU timer queries");
      r.resize(1920, 1080, 1);
      r.setBounds({ xMin: -10, xMax: 10, yMin: -5.625, yMax: 5.625 });
      r.setOptions({ ...DEFAULT_FLOW_OPTIONS, particleCount });
      const compiling = performance.now();
      r.setField(field);
      gl.finish();
      const compile = performance.now() - compiling;
      r.needsInit = false;
      s = 1;
      // The same start whatever a version draws random numbers for.
      const side = r.particleResolution;
      const start = new Float32Array(side * side * 4);
      for (let i = 0; i < start.length; i += 4) {
        start[i] = field.seed ? 210 : 20 * Math.random() - 10;
        start[i + 1] = field.seed ? 210 : 11.25 * Math.random() - 5.625;
        start[i + 2] = 400 * Math.random();
      }
      for (const t of [r.particleRead, r.particleWrite]) {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          side,
          side,
          gl.RGBA,
          gl.FLOAT,
          start
        );
      }
      const timed = async (repeats, run) => {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        for (let i = 0; i < repeats; i++) run();
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        gl.flush();
        while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
          await new Promise((resolve) => setTimeout(resolve, 0));
        const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) / repeats;
        gl.deleteQuery(q);
        return ns;
      };
      for (let i = 0; i < 120; i++) r.frame();
      if (particleCount === counts[0]) {
        const px = new Uint8Array(1920 * 1080 * 4);
        r.blitToCanvas();
        r.gl.bindFramebuffer(gl.FRAMEBUFFER, r.framebuffer);
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_2D,
          r.trailBack,
          0
        );
        gl.readPixels(0, 0, 1920, 1080, gl.RGBA, gl.UNSIGNED_BYTE, px);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        let bin = "";
        for (let i = 0; i < px.length; i += 32768)
          bin += String.fromCharCode(...px.subarray(i, i + 32768));
        pictures[name] = btoa(bin);
      }
      // Long enough for the GPU to leave its idle clock.
      const until = performance.now() + 700;
      while (performance.now() < until)
        await timed(50 / share, () => r.frame());
      const ns = {};
      for (const pass of passesOf) {
        const out = [];
        for (let i = 0; i < (best ? 60 : 15); i++)
          out.push(await timed(40 / share, () => r[pass]()));
        ns[pass] = median(out);
      }
      const cpu = [];
      for (let i = 0; i < 15; i++) {
        const t = performance.now();
        for (let k = 0; k < 40; k++) r.frame();
        cpu.push(((performance.now() - t) * 1e6) / 40);
        await timed(1, () => r.frame());
      }
      ns.cpu = median(cpu);
      rows.push({ field: name, particles: particleCount, ns, compile });
      r.destroy();
      canvas.remove();
    }
  }
  return { rows, pictures };
}

/** Runs in the page: the 3D flow, whole and with its step alone. */
async function measure3D({ counts, best, smooth }) {
  const { Flow3DRenderer, DEFAULT_FLOW_3D_OPTIONS, cameras } = window.bench;
  const median = (a) => a.sort((x, y) => x - y)[best ? 0 : a.length >> 1];
  // Queries short enough to fit between another program's turns.
  const share = best ? 10 : 1;
  const { camera, screen } = cameras.DRAWN_FRAMES.perspective.redrawResult;
  const view = {
    world: camera.worldMatrixWorld,
    view: camera.cameraMatrixWorldInverse,
    projection: camera.cameraProjectionMatrix,
    orthographic: false,
    ...screen,
    screen,
  };
  const box = { min: [-5, -5, -5], max: [5, 5, 5] };
  const field = {
    p: "10.0*(p.y-p.x)",
    q: "p.x*(5.0-p.z)-p.y",
    r: "p.x*p.y-2.0*p.z",
    params: [],
    helpers: [],
    usesTime: false,
  };
  // Every frame a sixtieth of a second after the last, however fast they run.
  let clock = 0;
  const pictures = {};
  const real = performance.now.bind(performance);
  const rows = [];
  for (const particles of counts) {
    const canvas = document.createElement("canvas");
    document.body.append(canvas);
    const r = new Flow3DRenderer(canvas, smooth);
    const { gl } = r;
    const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    r.resize(1200, 1080, 1);
    const options = { ...DEFAULT_FLOW_3D_OPTIONS, particles };
    r.setOptions(options);
    r.setField(field);
    const timed = async (repeats, run) => {
      performance.now = () => (clock += 1000 / 60);
      const q = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      for (let i = 0; i < repeats; i++) run(i);
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      performance.now = real;
      gl.flush();
      while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
        await new Promise((resolve) => setTimeout(resolve, 0));
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) / repeats;
      gl.deleteQuery(q);
      return ns;
    };
    const runs = {
      step: () => r.step(box, r.last.particles, r.last.speedScale),
      still: () => r.draw(view, box),
      // A view a hair different each frame redraws every trail whole.
      turning: (i) => {
        const world = [...view.world];
        world[12] += (i % 2) * 1e-4;
        r.draw({ ...view, world }, box);
      },
    };
    await timed(80, runs.still);
    if (rows.length === 0)
      for (const name of ["still", "turning"]) {
        // Both frames of "turning" redraw, whatever came before them.
        performance.now = () => (clock += 1000 / 60);
        for (let i = 0; i < 4; i++) runs[name](i);
        performance.now = real;
        const px = new Uint8Array(canvas.width * canvas.height * 4);
        gl.readPixels(
          0,
          0,
          canvas.width,
          canvas.height,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          px
        );
        let bin = "";
        for (let i = 0; i < px.length; i += 32768)
          bin += String.fromCharCode(...px.subarray(i, i + 32768));
        pictures[`3D ${name}`] = btoa(bin);
      }
    const until = real() + 400;
    while (real() < until) await timed(20 / share, runs.still);
    const ns = {};
    for (const [name, run] of Object.entries(runs)) {
      const out = [];
      for (let i = 0; i < (best ? 60 : 11); i++)
        out.push(await timed(20 / share, run));
      ns[name] = median(out);
    }
    rows.push({ field: "Lorenz 3D", particles: r.last.particles, ns });
    r.destroy();
    canvas.remove();
  }
  return { rows, pictures };
}

const browser = await puppeteer.launch({
  headless: true,
  args: [
    "--enable-gpu",
    "--use-angle=d3d11",
    "--no-sandbox",
    "--force_high_performance_gpu",
  ],
});
const passesOf = [
  "stepParticles",
  "fadeTrails",
  "drawParticles",
  "blitToCanvas",
  "frame",
];
const results = {};
let first;
try {
  for (const version of versions) {
    const page = await browser.newPage();
    page.on("pageerror", (e) => console.error(String(e)));
    await page.goto("about:blank");
    await page.addScriptTag({
      content: `${await bundle(version)};window.bench=bench;`,
    });
    if (first === undefined)
      console.log(
        await page.evaluate(() => {
          const gl = document.createElement("canvas").getContext("webgl2");
          const e = gl.getExtension("WEBGL_debug_renderer_info");
          return gl.getParameter(e.UNMASKED_RENDERER_WEBGL);
        })
      );
    const got = await page.evaluate(measure, {
      counts: million
        ? [1000000, 4000000]
        : quick
          ? [100000]
          : [16000, 100000, 400000],
      passesOf,
      best,
      only: million ? ["waves", "ten charges"] : undefined,
    });
    results[version] = got.rows;
    console.log(
      `\n${version}   (GPU ns per pass; last columns: whole frame per particle, CPU ns per frame)`
    );
    for (const { field, particles, ns, compile } of got.rows)
      console.log(
        field.padEnd(12),
        String(particles).padStart(7),
        ...passesOf.map((p) =>
          `${p.replace(/Particles|Trails|ToCanvas/, "")} ${Math.round(ns[p])}`.padStart(
            14
          )
        ),
        `${(ns.frame / particles).toFixed(3)} ns/p`.padStart(14),
        `cpu ${Math.round(ns.cpu)}`.padStart(12),
        `new field ${compile.toFixed(0)} ms`.padStart(18)
      );
    const { rows: rows3D, pictures: pictures3D } = await page.evaluate(
      measure3D,
      {
        counts: million
          ? [200000, 1000000, 2000000]
          : [16000, 40000, 100000, 200000],
        best,
        smooth,
      }
    );
    Object.assign(got.pictures, pictures3D);
    results[version].push(...rows3D);
    for (const { field, particles, ns } of rows3D)
      console.log(
        field.padEnd(12),
        String(particles).padStart(7),
        ...Object.entries(ns).map(([name, t]) =>
          `${name} ${Math.round(t)} (${(t / particles).toFixed(3)} ns/p)`.padStart(
            30
          )
        )
      );
    if (first === undefined) first = got.pictures;
    else
      for (const name of Object.keys(first)) {
        const a = Buffer.from(first[name], "base64");
        const b = Buffer.from(got.pictures[name], "base64");
        let differ = 0;
        let most = 0;
        let lit = 0;
        for (let i = 0; i < a.length; i++) {
          const d = Math.abs(a[i] - b[i]);
          if (a[i] > 0) lit++;
          if (d > 0) differ++;
          if (d > most) most = d;
        }
        console.log(
          `picture, ${name}: ${differ} of ${lit} lit bytes differ from ${versions[0]}, by at most ${most}/255`
        );
      }
    await page.close();
  }
} finally {
  await browser.close();
}
if (jsonFile) writeFileSync(jsonFile, JSON.stringify(results, null, 2));
