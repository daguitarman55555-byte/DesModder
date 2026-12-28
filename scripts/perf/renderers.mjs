// Draws and times everything the field plugins draw besides the flow (which
// has flow-passes.mjs): the 2D and 3D arrows, the streamlines, the glow cloud
// and the fluid.
//   node scripts/perf/renderers.mjs HEAD . --picture=out.png [--only=cloud,fluid]
// One row of pictures per version, and the fastest GPU sample of a frame in
// microseconds: other programs can only make a sample slower.
/* eslint-disable no-console */
import esbuild from "esbuild";
import puppeteer from "puppeteer";
import { execSync } from "child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from "fs";
import { tmpdir } from "os";
import path from "path";

const args = process.argv.slice(2);
const flag = (name) =>
  args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const only = flag("only")?.split(",");
const versions = args.filter((a) => !a.startsWith("--"));
if (versions.length === 0) versions.push(".");
const root = process.cwd();
const work = mkdtempSync(path.join(tmpdir(), "renderers-"));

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
      contents: `export * from ${from("ArrowRenderer.ts")};
        export * from ${from("Arrow3DRenderer.ts")};
        export * from ${from("Volume3DRenderer.ts")};
        export * from ${from("sim/FluidOverlay.ts")};
        export { computeLinks } from ${from("sim/lbm/links.ts")};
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
async function measure({ only }) {
  const B = window.bench;
  const W = 560;
  const H = 560;
  const { camera } = B.cameras.DRAWN_FRAMES.perspective.redrawResult;
  const projection = [...camera.cameraProjectionMatrix];
  projection[0] = projection[5];
  const view = {
    world: camera.worldMatrixWorld,
    view: camera.cameraMatrixWorldInverse,
    projection,
    orthographic: false,
    width: W,
    height: H,
  };
  const box = { min: [-5, -5, -5], max: [5, 5, 5] };
  const pole = (z, q) =>
    ["x", "y", "z"].map(
      (c) =>
        `${q}*(p.${c}${c === "z" ? `-(${z})` : ""})/pow(length(p-vec3(0.0,0.0,${z}))+0.05,3.0)`
    );
  const sum = (a, b) => a.map((s, i) => `${s}+${b[i]}`);
  const field3 = ([p, q, r]) => ({
    p,
    q,
    r,
    params: [],
    helpers: [],
    usesTime: false,
  });
  const dipole = field3(sum(pole("2.0", "1.0"), pole("-2.0", "-1.0")));
  const lorenz = field3([
    "10.0*(p.y-p.x)",
    "p.x*(5.0-p.z)-p.y",
    "p.x*p.y-2.0*p.z",
  ]);
  const three = (Renderer, defaults) => (field, options) => (canvas) => {
    const r = new Renderer(canvas);
    r.resize(W, H, 1);
    r.setOptions({ ...defaults, ...options });
    r.setField(field);
    return {
      gl: r.gl,
      draw: (k) => r.draw(view, box, 2 + k / 60),
      done: () => r.destroy(),
    };
  };
  const volume = three(B.Volume3DRenderer, B.DEFAULT_VOLUME_3D_OPTIONS);
  const arrows3 = three(B.Arrow3DRenderer, B.DEFAULT_ARROW_3D_OPTIONS);
  const arrows2 = (options) => (canvas) => {
    const r = new B.ArrowRenderer(canvas);
    r.resize(W, H, 1);
    r.setBounds({ xMin: -8, xMax: 8, yMin: -8, yMax: 8 });
    r.setOptions({
      ...B.DEFAULT_ARROW_OPTIONS,
      columns: 21,
      rows: 21,
      domain: { xMin: -8, xMax: 8, yMin: -8, yMax: 8 },
      targetLength: 0.65,
      ...options,
    });
    r.setField({
      kind: "components",
      p: "sin(p.y)+0.3*p.x*cos(p.x)",
      q: "cos(p.x)",
    });
    return { gl: r.gl, draw: () => r.frame(), done: () => r.destroy() };
  };
  const fluid = (show, scale) => () => {
    const nx = 360;
    const ny = 180;
    const grid = { nx, ny, centre: (i, j) => [i, j], periodicX: false };
    const signed = (x, y) => Math.hypot(x - 70, y - 91.5) - 14;
    const solid = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) if (signed(i, j) <= 0) solid[j * nx + i] = 1;
    const parent = document.createElement("div");
    parent.style.cssText = `position:absolute;width:${W}px;height:${H}px`;
    const graph = document.createElement("canvas");
    graph.className = "dcg-graph-inner";
    parent.append(graph);
    document.body.prepend(parent);
    const overlay = new B.FluidOverlay(
      {
        graphpaperBounds: {
          mathCoordinates: { left: 0, right: 8, bottom: -4, top: 4 },
        },
      },
      (e) => {
        throw new Error(e);
      }
    );
    const speed = 0.08;
    overlay.start({
      nx,
      ny,
      tau: 0.5 + (3 * speed * 28) / 180,
      smagorinsky: 0,
      boundaries: {
        left: { kind: "velocity" },
        right: { kind: "pressure" },
        bottom: { kind: "slip" },
        top: { kind: "slip" },
      },
      solid,
      links: B.computeLinks(grid, solid, () => signed).q,
      inletUx: new Array(ny).fill(speed),
      inletUy: new Array(ny).fill(0),
      sponge: { width: 40, max: 0.5, reference: [speed, 0] },
      initial: [speed, 0],
      forceField: undefined,
      psm: undefined,
    });
    const lattice = overlay.current;
    lattice.inletScale = 1;
    lattice.step(9000);
    const tank = { xMin: 0, xMax: 12, yMin: -3, yMax: 3 };
    return {
      gl: overlay.gl,
      canvas: overlay.canvas,
      draw: () => overlay.draw(tank, show, scale * speed),
      extra: {
        name: "100 steps",
        run: () => lattice.step(100),
      },
      done: () => {
        overlay.stop();
        parent.remove();
      },
    };
  };
  const scenes = {
    arrows: arrows2({}),
    "arrows dense": arrows2({ columns: 90, rows: 90, targetLength: 0.16 }),
    "arrows moving": arrows2({ moveSpeed: 1 }),
    arrows3d: arrows3(lorenz, {}),
    "arrows3d dense": arrows3(lorenz, { count: 20 }),
    "arrows3d moving": arrows3(lorenz, { moveSpeed: 1 }),
    streamlines: volume(dipole, {}),
    "streamlines still": volume(lorenz, { animate: false }),
    "streamlines dark": volume(dipole, {
      backdrop: "#05070d",
      backdropOpacity: 1,
    }),
    cloud: volume(dipole, { look: "cloud" }),
    "cloud direction": volume(dipole, {
      look: "cloud",
      cloudByDirection: true,
    }),
    "cloud spiral": volume(lorenz, { look: "cloud" }),
    "cloud dark": volume(dipole, {
      look: "cloud",
      backdrop: "#05070d",
      backdropOpacity: 1,
    }),
    "fluid spin": fluid("vorticity", 2 / 28),
    "fluid speed": fluid("speed", 1.6),
    "fluid pressure": fluid("pressure", 0.12),
  };
  const names = Object.keys(scenes).filter(
    (n) => only === undefined || only.some((o) => n.startsWith(o))
  );
  const sheet = document.createElement("canvas");
  sheet.width = names.length * (W + 8);
  sheet.height = H + 34;
  const g = sheet.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, sheet.width, sheet.height);
  g.font = "20px sans-serif";
  const times = {};
  for (const [i, name] of names.entries()) {
    const own = document.createElement("canvas");
    own.style.cssText = `position:absolute;width:${W}px;height:${H}px`;
    document.body.append(own);
    const scene = scenes[name](own);
    const { gl } = scene;
    const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const time = async (run, repeats, samples) => {
      let least = Infinity;
      for (let s = 0; s < samples; s++) {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        for (let k = 0; k < repeats; k++) run(k);
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        gl.flush();
        while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
          await new Promise((r) => setTimeout(r, 1));
        const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
        if (ns > 0) least = Math.min(least, ns / repeats / 1000);
        gl.deleteQuery(q);
      }
      return least;
    };
    scene.draw(0);
    times[name] = await time((k) => scene.draw(k), 4, 40);
    if (scene.extra !== undefined && name === "fluid spin")
      times[`${name} ${scene.extra.name}`] = await time(scene.extra.run, 1, 20);
    scene.draw(0);
    const x = i * (W + 8);
    g.drawImage(scene.canvas ?? own, x, 34, W, H);
    g.fillStyle = "#000";
    g.fillText(name, x + 4, 24);
    scene.done();
    own.remove();
  }
  return { times, picture: sheet.toDataURL() };
}

const browser = await puppeteer.launch({
  headless: true,
  args: ["--enable-gpu", "--use-angle=d3d11"],
});
const table = {};
const picture = flag("picture");
for (const version of versions) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(String(e)));
  await page.addScriptTag({
    content: `${await bundle(version)};window.bench = bench;`,
  });
  const { times, picture: url } = await page.evaluate(measure, { only });
  for (const [name, us] of Object.entries(times))
    (table[name] ??= {})[version] = Number(us.toFixed(1));
  if (picture !== undefined)
    writeFileSync(
      picture.replace(/\.png$/, `-${version.replace(/\W/g, "_")}.png`),
      Buffer.from(url.split(",")[1], "base64")
    );
  await page.close();
}
console.table(table);
await browser.close();
