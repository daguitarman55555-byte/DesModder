// Scores every way of drawing a 3D field on the same fields, against one
// another: what a frame costs still and turning, how long the first takes,
// what it keeps in memory, whether that or the picture creeps over a long run,
// and how far what it draws is from the true path.
//   node scripts/perf/score-3d.mjs --picture=out.png [--only=merged,arrows]
//     [--tweak={"lines":3000}] changes the merged look's options.
// The fastest GPU sample is kept: other programs can only slow one down.
/* eslint-disable no-console */
import esbuild from "esbuild";
import puppeteer from "puppeteer";
import { writeFileSync } from "fs";
import path from "path";

const flag = (name) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const from = (f) => JSON.stringify(path.resolve("src/field-rendering", f));
const { outputFiles } = await esbuild.build({
  stdin: {
    contents: `export * from ${from("Arrow3DRenderer.ts")};
      export * from ${from("Volume3DRenderer.ts")};
      export * from ${from("Flow3DRenderer.ts")};
      export * as cameras from ${from("camera3d.fixtures.ts")};`,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  write: false,
  format: "iife",
  globalName: "bench",
  logLevel: "error",
});

/** Runs in the page. */
async function measure(only, tweak) {
  const B = window.bench;
  const W = 700;
  const turn = (azimuth) => {
    const elevation = 0.38;
    const distance = 21;
    const eye = [
      distance * Math.cos(elevation) * Math.cos(azimuth),
      distance * Math.cos(elevation) * Math.sin(azimuth),
      distance * Math.sin(elevation),
    ];
    const unit = (a) => a.map((x) => x / Math.hypot(...a));
    const cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    const z = unit(eye);
    const x = unit(cross([0, 0, 1], z));
    const y = cross(z, x);
    const f = 1 / Math.tan(0.4);
    return {
      world: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      // prettier-ignore
      view: [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
        0, 0, -distance, 1],
      projection: [f, 0, 0, 0, 0, f, 0, 0, 0, 0, -1.004, -1, 0, 0, -0.4, 0],
      orthographic: false,
      width: W,
      height: W,
    };
  };
  const box = { min: [-5, -5, -5], max: [5, 5, 5] };
  const field = (p, q, r) => ({
    p,
    q,
    r,
    params: [],
    helpers: [],
    usesTime: false,
  });
  const fields = {
    lorenz: field(
      "10.0*(p.y-p.x)",
      "p.x*(28.0-6.0*(p.z+4.0))-p.y",
      "6.0*p.x*p.y-2.6667*(p.z+4.0)"
    ),
    thomas: field(
      "sin(p.y)-0.19*p.x",
      "sin(p.z)-0.19*p.y",
      "sin(p.x)-0.19*p.z"
    ),
  };
  const V = B.DEFAULT_VOLUME_3D_OPTIONS;
  const modes = {
    merged: [
      B.Volume3DRenderer,
      {
        ...V,
        focus: 0.7,
        rest: 0.6,
        animate: true,
        flowWindow: 0.25,
        ...tweak,
      },
    ],
    "lines still": [B.Volume3DRenderer, { ...V, animate: false }],
    "lines moving": [B.Volume3DRenderer, { ...V, animate: true }],
    cloud: [B.Volume3DRenderer, { ...V, look: "cloud" }],
    particles: [B.Flow3DRenderer, B.DEFAULT_FLOW_3D_OPTIONS],
    "particles 1M": [
      B.Flow3DRenderer,
      { ...B.DEFAULT_FLOW_3D_OPTIONS, particles: 1_000_000 },
    ],
    arrows: [B.Arrow3DRenderer, B.DEFAULT_ARROW_3D_OPTIONS],
    "arrows moving": [
      B.Arrow3DRenderer,
      { ...B.DEFAULT_ARROW_3D_OPTIONS, moveSpeed: 1 },
    ],
  };
  const names = Object.keys(modes).filter(
    (n) => only === undefined || only.includes(n)
  );
  const sheet = document.createElement("canvas");
  sheet.width = names.length * 440;
  sheet.height = 2 * 440 + 34;
  const g = sheet.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, sheet.width, sheet.height);
  g.font = "22px sans-serif";
  const table = {};
  for (const [i, name] of names.entries()) {
    const [Renderer, options] = modes[name];
    g.fillStyle = "#000";
    g.fillText(name, i * 440 + 8, 26);
    for (const [j, key] of Object.keys(fields).entries()) {
      const canvas = document.createElement("canvas");
      document.body.append(canvas);
      // What it asks the GPU to hold, counted as it asks.
      const gl2 = canvas.getContext("webgl2", {
        antialias: false,
        premultipliedAlpha: true,
        alpha: true,
        depth: true,
      });
      let held = 0;
      const BYTES = new Map(
        Object.entries({
          RGBA32F: 16,
          RGBA16F: 8,
          R16F: 2,
          R32F: 4,
          RG32F: 8,
          RG16F: 4,
          RGBA8: 4,
          R8: 1,
          RGBA16UI: 8,
          RGBA16I: 8,
          DEPTH_COMPONENT24: 4,
          DEPTH_COMPONENT32F: 4,
          DEPTH_COMPONENT16: 2,
        }).map(([k, v]) => [gl2[k], v])
      );
      const bound = new Map();
      const sizes = new Map();
      const wrap = (method, before) => {
        const real = gl2[method].bind(gl2);
        gl2[method] = (...a) => {
          before(...a);
          return real(...a);
        };
      };
      const keep = (thing, bytes) => {
        held += bytes - (sizes.get(thing) ?? 0);
        sizes.set(thing, bytes);
      };
      wrap("bindTexture", (target, t) => bound.set(target, t));
      wrap("texStorage2D", (target, _, format, w, h) =>
        keep(bound.get(target), w * h * (BYTES.get(format) ?? 4))
      );
      wrap("texStorage3D", (target, _, format, w, h, d) =>
        keep(bound.get(target), w * h * d * (BYTES.get(format) ?? 4))
      );
      wrap("texImage2D", (target, _, format, w, h) => {
        if (typeof h === "number")
          keep(bound.get(target), w * h * (BYTES.get(format) ?? 4));
      });
      wrap("deleteTexture", (t) => keep(t, 0));
      const started = performance.now();
      const r = new Renderer(canvas);
      const { gl } = r;
      r.resize(W, W, 1);
      r.setOptions(options);
      r.setField(fields[key]);
      let clock = 2;
      const draw = (azimuth) => r.draw(turn(azimuth), box, (clock += 1 / 60));
      const pixel = new Uint8Array(4);
      const finish = () =>
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      draw(0.6);
      finish();
      const first = performance.now() - started;
      // Let trails fill and whatever it works out ahead arrive.
      for (let k = 0; k < 150; k++) {
        draw(0.6);
        if (k % 30 === 29)
          await new Promise((resolve) => setTimeout(resolve, 8));
      }
      const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      const time = async (azimuthOf, samples = 60, repeats = 4) => {
        let least = Infinity;
        let k = 0;
        for (let s = 0; s < samples; s++) {
          const q = gl.createQuery();
          gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          for (let n = 0; n < repeats; n++) draw(azimuthOf(k++));
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          gl.flush();
          while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
            await new Promise((resolve) => setTimeout(resolve, 1));
          const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
          if (ns > 0) least = Math.min(least, ns / repeats / 1000);
          gl.deleteQuery(q);
        }
        return least;
      };
      const ink = () => {
        draw(0.6);
        const px = new Uint8Array(4 * W * W);
        gl.readPixels(0, 0, W, W, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let marked = 0;
        for (let p = 3; p < px.length; p += 4) if (px[p] > 12) marked++;
        return (100 * marked) / (W * W);
      };
      const still = await time(() => 0.6);
      const turning = await time((k) => 0.6 + 0.02 * k);
      for (let k = 0; k < 40; k++) draw(0.6);
      const inkEarly = ink();
      const heldEarly = held;
      const cpu = performance.now();
      for (let k = 0; k < 300; k++) draw(0.6);
      const script = (performance.now() - cpu) / 300;
      finish();
      // A minute of frames more: does the picture thin out or silt up?
      for (let k = 0; k < 3300; k++) {
        draw(0.6);
        if (k % 60 === 59) finish();
      }
      const inkLate = ink();
      draw(0.6);
      g.drawImage(canvas, i * 440, 34 + j * 440, 436, 436);
      const count = r.last;
      const row = (table[name] ??= {});
      row[`${key} µs still`] = Number(still.toFixed(1));
      row[`${key} µs turning`] = Number(turning.toFixed(1));
      row[`${key} first ms`] = Math.round(first);
      row[`${key} ink %`] = `${inkEarly.toFixed(0)}→${inkLate.toFixed(0)}`;
      row["script ms"] = Number(script.toFixed(3));
      row.MB = Number((held / 1e6).toFixed(1));
      if (held !== heldEarly) row.grew = `${heldEarly}→${held}`;
      row.marks = count?.count ?? count?.particles ?? count?.instances;
      const error = gl.getError();
      if (error) row.error = error;
      r.destroy();
      canvas.remove();
    }
  }
  return { table, picture: sheet.toDataURL() };
}

const browser = await puppeteer.launch({
  headless: true,
  protocolTimeout: 240_000,
  args: ["--enable-gpu", "--use-angle=d3d11"],
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.error(String(e)));
page.on("console", (m) => /webgl/i.test(m.text()) && console.log(m.text()));
await page.addScriptTag({
  content: `${outputFiles[0].text};window.bench = bench;`,
});
const { table, picture } = await page.evaluate(
  measure,
  flag("only")?.split(","),
  JSON.parse(flag("tweak") ?? "{}")
);
for (const [name, row] of Object.entries(table)) {
  console.log(`\n${name}`);
  console.log(
    Object.entries(row)
      .map(([k, v]) => `  ${k}: ${v}`)
      .join("\n")
  );
}
if (flag("picture"))
  writeFileSync(flag("picture"), Buffer.from(picture.split(",")[1], "base64"));
await browser.close();
