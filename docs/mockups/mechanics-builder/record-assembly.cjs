// Films systems being put together from nothing, one part at a time, then running.
//
//   node docs/mockups/mechanics-builder/record-assembly.cjs [mockupsUrl] [outDir] [film ...]
//
// It presses the page's own "Watch it being built" and clicks with real mouse events. The clock
// is virtual, so the film is smooth however slow a frame is, and Math.random is seeded, so a
// recording repeats. Needs the mock-up server and the ffmpeg of the imageio-ffmpeg package.
const fs = require("fs");
const path = require("path");
const { execFileSync, spawn } = require("child_process");
const puppeteer = require("puppeteer");

const BASE = process.argv[2] || "http://localhost:8765/";
const OUT = path.resolve(process.argv[3] || path.join(__dirname, "videos"));
const ONLY = process.argv.slice(4);
const FPS = 30;
const SIZE = { width: 1504, height: 846 };
const ffmpeg = execFileSync("python", [
  "-c",
  "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())",
])
  .toString()
  .trim();

const FILMS = {
  async cart(d) {
    await d.build(
      "Cart in a bowl (final exam)",
      "The final exam's cart, part by part"
    );
    await d.say("All 14 parts are on: it runs, and gets its finished drawing");
    await d.wait(14);
  },
  async robot(d) {
    await d.build("A rover that turns back", "A robot from separate parts");
    await d.say("Its program drives it to the wall and back");
    await d.wait(5);
    await d.run(() =>
      RobotEdit.open(ckt.comps.find((c) => c.type === "brain"))
    );
    await d.wait(14);
  },
  async computer(d) {
    await d.build(
      "A gate made of transistors",
      "First: power from water, and one gate"
    );
    await d.say("Not both switches closed: the LED is lit");
    await d.wait(3);
    await d.flip(0);
    await d.wait(2);
    await d.say("Both closed: it goes out. That is NAND");
    await d.flip(1);
    await d.wait(3);
    await d.flip(0);
    await d.wait(2);
    await d.build(
      "Computer that runs a hoist",
      "Now chips made of gates, and a computer made of chips"
    );
    await d.say("The program draws dots and runs the hoist up and down");
    await d.wait(16);
  },
  async cpu(d) {
    await d.build("CPU made of gates (Fibonacci)", "A CPU, from the gates up");
    await d.say("It runs: Fibonacci numbers on its display");
    await d.wait(14);
  },
  async gpu(d) {
    await d.build("GPU made of gates (rings)", "A GPU, from the gates up");
    await d.say("Four lanes draw rings, 64 dots a picture");
    await d.wait(14);
  },
};

async function film(browser, name) {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => console.log(`${name}: page error ${e.message}`));
  await page.setViewport(SIZE);
  await page.evaluateOnNewDocument(() => {
    const raf = window.requestAnimationFrame.bind(window),
      real = performance.now.bind(performance);
    let held = false,
      now = 0,
      seed = 20261222;
    const queue = [];
    performance.now = () => (held ? now : real());
    window.requestAnimationFrame = (f) =>
      held ? queue.push(f) : raf((x) => (held ? queue.push(f) : f(x)));
    window.__hold = () => {
      now = real();
      held = true;
    };
    window.__tick = (ms) => {
      now += ms;
      for (const f of queue.splice(0)) f(now);
    };
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  await page.goto(`${BASE}mechanics-builder/`, { waitUntil: "load" });
  await new Promise((r) => setTimeout(r, 2500));
  await page.evaluate(() => {
    const s = document.createElement("style");
    s.textContent = `#__dot{position:fixed;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;
      border:2px solid #dd6b20;background:rgba(221,107,32,.35);z-index:99999;pointer-events:none;box-sizing:border-box}
      #__cap{position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:99998;pointer-events:none;
      background:#1a202c;color:#fff;border-radius:8px;padding:9px 14px;font:600 17px/1.3 system-ui,sans-serif}
      #__cap:empty{display:none}`;
    document.head.append(s);
    for (const id of ["__dot", "__cap"])
      document.body.append(
        Object.assign(document.createElement("div"), { id })
      );
    // Desmos's own notice about its trial key, closed with its own cross
    document.querySelector(".dcg-api-trial-notice-close")?.click();
    __hold();
  });
  await new Promise((r) => setTimeout(r, 200));

  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `build-${name}.mp4`),
    ff = spawn(
      ffmpeg,
      `-loglevel error -y -f image2pipe -framerate ${FPS} -c:v mjpeg -i - -c:v libx264 -pix_fmt yuv420p -crf 24 -movflags +faststart`
        .split(" ")
        .concat(file),
      { stdio: ["pipe", "inherit", "inherit"] }
    );
  let frames = 0,
    at = [SIZE.width / 2, SIZE.height / 2];
  const shoot = async () => {
    await page.evaluate((ms) => {
      __tick(ms / 2);
      __tick(ms / 2);
    }, 1000 / FPS);
    const jpg = await page.screenshot({
      type: "jpeg",
      quality: 88,
      optimizeForSpeed: true,
      captureBeyondViewport: false,
    });
    if (!ff.stdin.write(jpg))
      await new Promise((r) => ff.stdin.once("drain", r));
    frames++;
  };
  const d = {
    say: (t) => page.evaluate((x) => (__cap.textContent = x), t),
    run: (f) => page.evaluate(f),
    wait: async (s) => {
      for (let i = 0; i < s * FPS; i++) await shoot();
    },
    click: async (x, y) => {
      const [a, b] = at;
      for (let i = 1; i <= 16; i++) {
        const u = i / 16,
          e = u * u * (3 - 2 * u);
        at = [a + (x - a) * e, b + (y - b) * e];
        await page.mouse.move(...at);
        await page.evaluate(
          (p, q) => {
            __dot.style.left = p + "px";
            __dot.style.top = q + "px";
          },
          ...at
        );
        await shoot();
      }
      await page.mouse.down();
      await shoot();
      await page.mouse.up();
      await shoot();
    },
    /** open an example, press its button, and film until the last part is on */
    build: async (preset, title) => {
      await page.evaluate((n) => {
        loadPreset(n);
        __tick(16);
      }, preset);
      await new Promise((r) => setTimeout(r, 600));
      await d.say(title);
      await d.wait(2.5);
      // a robot's example opens with its program over the panel
      const shut = await page.evaluate(() => {
        const b = [...document.querySelectorAll("button")].find(
          (x) => x.textContent === "Close" && x.offsetParent
        );
        const r = b?.getBoundingClientRect();
        return r && [r.left + r.width / 2, r.top + r.height / 2];
      });
      if (shut) await d.click(...shut);
      const box = await page.evaluate(() => {
        const b = [...document.querySelectorAll("button")].find(
          (x) => x.textContent === "Watch it being built"
        );
        b.scrollIntoView({ block: "center" });
        const r = b.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      });
      await d.say("");
      await d.click(...box);
      await page.mouse.move(SIZE.width * 0.5, SIZE.height - 4);
      await page.evaluate(() => (__dot.style.left = "-50px"));
      const busy = () => page.evaluate(() => Assemble.on || !!show);
      if (!(await busy())) throw Error(`${name}: ${preset} did not start`);
      while (await busy()) await shoot();
    },
    flip: async (k) => {
      const [x, y] = await page.evaluate((i) => {
        const c = ckt.comps.filter((q) => q.type === "switch")[i],
          z = calc.mathToPixels({ x: c.x, y: c.y }),
          h = calcHost.getBoundingClientRect();
        return [h.left + z.x, h.top + z.y];
      }, k);
      const was = await page.evaluate(
        (i) => !!ckt.comps.filter((q) => q.type === "switch")[i].S.closed,
        k
      );
      await d.click(x, y);
      const is = await page.evaluate(
        (i) => !!ckt.comps.filter((q) => q.type === "switch")[i].S.closed,
        k
      );
      if (is === was) throw Error(`${name}: switch ${k} did not move`);
    },
  };
  await FILMS[name](d);
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  await page.close();
  console.log(`${file}: ${(frames / FPS).toFixed(0)} s`);
}

(async () => {
  for (const name of ONLY.length ? ONLY : Object.keys(FILMS)) {
    const browser = await puppeteer.launch({
      headless: true,
      protocolTimeout: 600000,
    });
    try {
      await film(browser, name);
    } catch (e) {
      console.log(`${name}: ${e.stack}`);
    }
    // Windows may still hold a file of the browser's own profile
    await browser.close().catch(() => {});
  }
  process.exit(0);
})();
