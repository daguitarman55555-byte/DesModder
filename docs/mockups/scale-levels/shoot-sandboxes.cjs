// Stills of each level's build mode running an example, for viewing on a phone.
//
//   node docs/mockups/scale-levels/shoot-sandboxes.cjs [baseUrl] [outDir]
//
// Same virtual clock as record-tour.cjs: each frame advances exactly 1/30 s, so a still
// shows the system after a known number of seconds however slow the capture is.
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer");

const BASE = process.argv[2] || "http://localhost:8765/scale-levels/";
const OUT = path.resolve(
  process.argv[3] || path.join(__dirname, "videos", "build")
);
const SHOTS = [
  ["space", "Sun, Earth, Mars, Jupiter and the asteroid belt", 8],
  ["space", "Saturn's rings and a moon", 6],
  ["beam", "Mass spectrometer: neon isotopes", 6],
  ["beam", "Rutherford's gold foil", 8],
  ["cells", "Salt makes beads clump (DLVO)", 10],
  ["cells", "E. coli swim up a sugar gradient", 10],
  ["molecules", "Salt dissolves in a water droplet (thermostat at 300 K)", 8],
  ["molecules", "Salt ions drift apart in a field (implicit water)", 10],
  ["atom", "Hydrogen glows in a hot lamp", 8],
  ["atom", "A magnet splits a line in three (Zeeman)", 8],
  ["bond", "Tunnelling through a barrier", 4],
  ["bond", "Two barriers: some energies slip through (resonance)", 6],
  ["nucleus", "A neutron splits uranium-235", 5],
  ["nucleus", "Rutherford: α particles bounce off gold", 8],
  ["nucleus", "D + T fusion", 3],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ headless: true });
  try {
    let i = 0;
    for (const [level, preset, secs] of SHOTS) {
      const page = await browser.newPage();
      await page.setViewport({
        width: 1280,
        height: 800,
        deviceScaleFactor: 1,
      });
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
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${BASE}?level=${level}&build=1&jump=1`, {
        waitUntil: "load",
      });
      await page.evaluate(() => {
        for (let k = 0; k < 30; k++) __advance(1000 / 30);
      });
      const found = await page.evaluate((p) => {
        const b = [...document.querySelectorAll(".pal button")].find(
          (x) => x.textContent === p
        );
        b?.click();
        return !!b;
      }, preset);
      await page.evaluate(
        (n) => {
          for (let k = 0; k < n; k++) __advance(1000 / 30);
        },
        Math.round(secs * 30)
      );
      const file = path.join(
        OUT,
        `${String(++i).padStart(2, "0")}-${level}-${preset
          .replace(/[^a-z0-9]+/gi, "-")
          .toLowerCase()
          .slice(0, 40)}.jpg`
      );
      await page.screenshot({ path: file, type: "jpeg", quality: 88 });
      console.log(
        `${file}${found ? "" : "  (preset not found)"}${errors.length ? "  ERRORS: " + errors.join(" | ") : ""}`
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
