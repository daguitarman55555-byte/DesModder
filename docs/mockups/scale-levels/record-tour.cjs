// Records the scale-levels mock-up as MP4 videos, for viewing on a phone.
//
//   node docs/mockups/scale-levels/record-tour.cjs [url] [outDir]
//
// The page runs on a virtual clock: performance.now and requestAnimationFrame
// are replaced, and each video frame advances time by exactly 1/30 s. So the
// video is smooth however long a frame takes to render or capture.
// Needs the mock-up server (default http://localhost:8765/scale-levels/) and
// the ffmpeg that the imageio-ffmpeg Python package bundles.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const puppeteer = require("puppeteer");

const URL = process.argv[2] || "http://localhost:8765/scale-levels/";
const OUT = path.resolve(process.argv[3] || path.join(__dirname, "videos"));
const FPS = 30;
const SIZE = { width: 720, height: 1280 };
const ffmpeg = execFileSync("python", [
  "-c",
  "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())",
])
  .toString()
  .trim();

// log10 of each level's view width, in LEVELS order
const KEYS = [
  "space",
  "human",
  "beam",
  "cells",
  "molecules",
  "atom",
  "bond",
  "nucleus",
];
const smoother = (u) => u * u * u * (u * (u * 6 - 15) + 10);

// a tour is a list of shots: { level, dwell, actions: [[t, buttonTextStart]] } joined by eased log-zooms
const TOURS = {
  "zoom-in-tour": [
    { level: "space", dwell: 3 },
    { level: "human", dwell: 3 },
    { level: "beam", dwell: 4.5 },
    { level: "cells", dwell: 3 },
    { level: "molecules", dwell: 3 },
    {
      level: "atom",
      dwell: 6,
      actions: [
        [1.2, "Emit a photon"],
        [3.6, "Absorb a photon"],
      ],
    },
    { level: "bond", dwell: 3 },
    { level: "nucleus", dwell: 4.5, actions: [[0.4, "Watch one decay now"]] },
  ],
  "zoom-out-quick": [
    { level: "nucleus", dwell: 1 },
    { level: "space", dwell: 2, zoomSeconds: 9 },
  ],
};

async function record(browser, name, shots) {
  const dir = path.join(OUT, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const page = await browser.newPage();
  await page.setViewport({ ...SIZE, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    let now = 0;
    const queue = [];
    performance.now = () => now;
    window.requestAnimationFrame = (cb) => queue.push(cb);
    window.__advance = (ms) => {
      now += ms;
      for (const cb of queue.splice(0)) cb(now);
    };
  });
  await page.goto(URL, { waitUntil: "load" });
  const widths = await page.evaluate(() =>
    LEVELS.map((L) => Math.log10(L.width))
  );
  const zOf = (key) => widths[KEYS.indexOf(key)];
  let frame = 0;
  const shoot = async (z) => {
    await page.evaluate(
      (zz, ms) => {
        setView(zz);
        __advance(ms);
      },
      z,
      1000 / FPS
    );
    await page.screenshot({
      path: path.join(dir, `f${String(frame++).padStart(5, "0")}.jpg`),
      type: "jpeg",
      quality: 90,
    });
  };
  for (let k = 0; k < shots.length; k++) {
    const shot = shots[k];
    if (k > 0) {
      const z0 = zOf(shots[k - 1].level),
        z1 = zOf(shot.level);
      const secs = shot.zoomSeconds ?? 1 + 0.35 * Math.abs(z1 - z0);
      const n = Math.round(secs * FPS);
      for (let i = 1; i <= n; i++)
        await shoot(z0 + (z1 - z0) * smoother(i / n));
    }
    const z = zOf(shot.level),
      n = Math.round(shot.dwell * FPS),
      todo = [...(shot.actions ?? [])];
    for (let i = 0; i < n; i++) {
      while (todo.length && todo[0][0] * FPS <= i) {
        const label = todo.shift()[1];
        await page.evaluate(
          (l) =>
            [...document.querySelectorAll("button.act")]
              .find((b) => b.textContent.startsWith(l))
              ?.click(),
          label
        );
      }
      await shoot(z);
    }
  }
  await page.close();
  const mp4 = path.join(OUT, `${name}.mp4`);
  execFileSync(ffmpeg, [
    "-y",
    "-loglevel",
    "error",
    "-framerate",
    String(FPS),
    "-i",
    path.join(dir, "f%05d.jpg"),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "22",
    "-movflags",
    "+faststart",
    mp4,
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(
    `${mp4}: ${frame} frames, ${(frame / FPS).toFixed(1)} s, ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB`
  );
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ headless: true });
  try {
    for (const [name, shots] of Object.entries(TOURS))
      await record(browser, name, shots);
  } finally {
    await browser.close();
  }
})();
