// Records one short video per level of a system being built by hand, for viewing on a phone.
//
//   node docs/mockups/scale-levels/record-builds.cjs [mockupsUrl] [outDir] [level ...]
//
// Everything on screen is done through the page's own controls: real mouse events on the
// palette, the view and the sliders. (In the mechanics builder, parts are dropped with
// synthetic drag events, because headless Chrome has no native drag and drop.)
// Same virtual clock as record-tour.cjs, so the video is smooth however slow a frame is;
// Math.random is seeded, so a recording repeats exactly.
// Needs the mock-up server and the ffmpeg that the imageio-ffmpeg Python package bundles.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const puppeteer = require("puppeteer");

const BASE = process.argv[2] || "http://localhost:8765/";
const OUT = path.resolve(
  process.argv[3] || path.join(__dirname, "videos", "builds")
);
const ONLY = process.argv.slice(4);
const FPS = 30;
const ffmpeg = execFileSync("python", [
  "-c",
  "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())",
])
  .toString()
  .trim();
const ease = (u) => u * u * (3 - 2 * u);
const range = (n) => [...Array(n).keys()];

/** Positions are fractions of the view's width from its centre, y up. */
const BUILDS = {
  async space(d) {
    await d.start("Space: build a planet system from nothing");
    await d.slider("time warp", 0.12);
    await d.pick("jup");
    await d.tap(0, 0);
    await d.say("A tap near a planet gives a circular orbit");
    await d.pick("moon");
    await d.tap(0.16, 0);
    await d.tap(-0.2, 0);
    await d.pick("mars");
    await d.tap(0, 0.24);
    await d.pick("ceres");
    await d.tap(0, -0.28);
    await d.pick("ring");
    await d.say("A ring: 60 particles");
    await d.tap(0.11, 0);
    await d.wait(3);
    await d.say("Throw three comets: drag sets the speed");
    await d.pick("comet");
    await d.drag(-0.36, -0.3, 0.12, 0.1);
    await d.drag(0.34, -0.34, -0.06, 0.14);
    await d.drag(-0.36, 0.1, 0.16, -0.02);
    await d.wait(3);
    await d.say("Saturn is thrown in: every orbit shifts");
    await d.pick("sat");
    await d.drag(-0.38, 0.22, 0.22, 0.02);
    await d.wait(7);
  },
  async beam(d) {
    await d.start("Beam: same field, opposite charges");
    await d.slider("time warp", 6e-9);
    await d.pick("B");
    await d.tap(0.0, -0.06);
    await d.select(0.0, -0.06);
    await d.prop("B", 0.0012);
    await d.pick("gun-e");
    await d.tap(-0.34, -0.02);
    await d.pick("gun-pos");
    await d.tap(-0.34, -0.1);
    await d.wait(2);
    await d.say("Electrons bend one way, positrons the other");
    await d.wait(3);
    await d.pick("screen");
    await d.drag(0.3, -0.34, 0, 0.56);
    await d.pick("charge");
    await d.say("A fixed charge scatters whatever comes near");
    await d.tap(0.22, 0.1);
    await d.pick("gun-e");
    await d.drag(-0.34, 0.2, 0.2, -0.02);
    await d.pick("gun-pos");
    await d.drag(-0.34, -0.36, 0.2, 0.04);
    await d.say("The screen counts where each one lands");
    await d.wait(8);
  },
  async cells(d) {
    await d.start("Cells: bacteria, beads and sugar in water");
    await d.pick("post");
    for (const [x, y] of [
      [-0.05, 0.12],
      [-0.05, -0.12],
      [0.08, 0],
    ])
      await d.tap(x, y);
    await d.pick("ecoli");
    await d.say("20 E. coli, then 20 plastic beads");
    await d.many();
    await d.pick("ps");
    await d.many();
    await d.pick("rbc");
    await d.tap(-0.28, 0.15);
    await d.tap(-0.25, -0.2);
    await d.tap(0.25, -0.25);
    await d.wait(2);
    await d.say("Sugar: the bacteria swim towards it");
    await d.pick("sugar");
    await d.tap(0.3, 0.12);
    await d.wait(5);
    await d.say("Electrodes: the charged beads drift");
    await d.pick("elec");
    await d.tap(0, -0.1);
    await d.wait(6);
  },
  async molecules(d) {
    await d.start("Molecules: two gases mix through a hole");
    await d.pick("divider");
    await d.tap(0, -0.05);
    await d.pick("Ar");
    await d.say("Argon on the left…");
    for (const i of range(12))
      await d.tap(-0.34 + 0.09 * (i % 4), -0.28 + 0.16 * Math.floor(i / 4), 4);
    await d.pick("He");
    await d.say("…helium on the right");
    for (const i of range(12))
      await d.tap(0.08 + 0.09 * (i % 4), -0.28 + 0.16 * Math.floor(i / 4), 4);
    await d.say("The light helium gets through first");
    await d.wait(6);
    await d.say("Add a decane chain, water and a hot wall");
    await d.pick("C10");
    await d.tap(-0.2, 0.2);
    await d.pick("H2O");
    await d.tap(0.2, 0.2);
    await d.tap(0.3, 0.2);
    await d.pick("hot");
    await d.drag(-0.35, -0.36, 0.28, 0);
    await d.wait(7);
  },
  async atom(d) {
    await d.start("Atom: hydrogen lit by a hot lamp");
    await d.pick("H");
    for (const y of [0.12, -0.14])
      for (const x of [-0.28, 0, 0.26]) await d.tap(x, y);
    await d.pick("He");
    await d.tap(-0.14, -0.33);
    await d.tap(0.14, -0.33);
    await d.pick("spect");
    await d.tap(0.3, -0.36);
    await d.pick("lamp");
    await d.say("The lamp lifts electrons; they fall and glow");
    await d.tap(-0.36, 0.02);
    await d.wait(7);
    await d.say("An electron gun knocks them up too");
    await d.pick("gun");
    await d.drag(-0.38, -0.14, 0.2, 0);
    await d.wait(3);
    await d.say("A magnet splits their lines");
    await d.pick("magnet");
    await d.tap(0, 0);
    await d.wait(6);
  },
  async bond(d) {
    await d.start("Bond: an electron wave meets what you build");
    await d.pick("absorb");
    await d.say("Counters at both ends catch what leaves");
    await d.tap(-0.39, -0.1);
    await d.tap(0.39, -0.1);
    await d.pick("barrier");
    await d.tap(0.02, -0.1);
    await d.tap(0.12, -0.1);
    await d.pick("spike");
    await d.tap(0.22, -0.1);
    await d.pick("well");
    await d.tap(-0.32, -0.1);
    await d.pick("packet");
    await d.say("Drag a wave packet: longer is more energy");
    await d.drag(-0.18, -0.1, 0.2, 0);
    await d.wait(5);
    await d.say("Part goes through, part comes back");
    await d.wait(5);
    await d.say("Fire a second, faster one");
    await d.drag(-0.18, -0.1, 0.3, 0);
    await d.wait(7);
  },
  async nucleus(d) {
    await d.start("Nucleus: a chain reaction, atom by atom");
    await d.slider("view width", 2.4e-13);
    await d.pick("U235");
    await d.say("Uranium-235, held in place by the metal");
    for (const y of [0.2, 0.06, -0.08, -0.22, -0.36])
      for (const x of [-0.2, -0.05, 0.1, 0.25])
        await d.tap(x + (Math.round(y * 50) % 2 ? 0.03 : 0), y, 4);
    await d.pick("B10");
    await d.say("Boron-10 swallows neutrons");
    await d.tap(0.35, 0.13);
    await d.tap(0.35, -0.29);
    await d.pick("n");
    await d.say("Throw one neutron in");
    await d.drag(-0.38, -0.08, 0.22, 0);
    await d.wait(6);
    await d.say("Fission frees fast neutrons; most slip past");
    await d.wait(5);
    await d.pick("n");
    await d.drag(-0.38, 0.2, 0.4, 0);
    await d.drag(-0.38, -0.36, 0.4, 0);
    await d.wait(6);
  },
  // the finished exam cart, the graph filling the picture
  async cart(d) {
    await d.fill([-11.1, 11.1, -0.9, 11.6]);
    await d.say("The final-exam cart: 38 states, every part live");
    await d.wait(7);
    await d.say("The recoil strikes m_c every 8 seconds");
    await d.wait(4);
    await d.say("The motor drives the gears, shaft and wheels");
    await d.wait(5);
    await d.say("Grab the lower magnet and let it go");
    await d.grabPart("b2", -0.7, 0.35);
    await d.wait(6);
  },
  async human(d) {
    await d.start("Human: drag parts onto the graph");
    await d.drop("anchor", -2.6, 3);
    await d.button("Pause"); // hold still while the chain is put together
    await d.drop("rod", -2.2, 2.4);
    await d.drop("rod", -1.75, 1.85);
    await d.say("A double pendulum, then a spring on its end");
    await d.drop("elastic", -1.4, 1.25);
    await d.button("Play");
    await d.wait(3);
    await d.drop("cart", 2.4, 0.2);
    await d.drop("rod", 2.9, -0.9);
    await d.drop("spring", 4.6, 0.2);
    await d.say("A cart on a spring carries its own pendulum");
    await d.wait(3);
    await d.drop("pulley", 0.9, 3.4);
    await d.drop("gears", 3.6, 3);
    await d.drop("rod", 3.9, 2.35);
    await d.say("A pulley, and gears with a pendulum on them");
    await d.wait(4);
    await d.say("Grab a bob, pull it up and let go");
    await d.grab([-2.6, 4.5]);
    await d.wait(8);
  },
};

const HUMAN = { width: 1280, height: 800, scale: 1 };
const PHONE = { width: 480, height: 852, scale: 1.5 };

async function record(browser, level) {
  const human = level === "human" || level === "cart",
    size = human ? HUMAN : PHONE,
    dir = path.join(OUT, `${level}-frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({
    width: size.width,
    height: size.height,
    deviceScaleFactor: size.scale,
  });
  await page.evaluateOnNewDocument(() => {
    let now = 0,
      seed = 20261221;
    const queue = [];
    performance.now = () => now;
    window.requestAnimationFrame = (cb) => queue.push(cb);
    window.__advance = (ms) => {
      now += ms;
      for (const cb of queue.splice(0)) cb(now);
    };
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  await page.goto(
    human
      ? `${BASE}mechanics-builder/`
      : `${BASE}scale-levels/?level=${level}&build=1&jump=1`,
    { waitUntil: "load" }
  );
  // the finger dot and the caption are the only things drawn over the page
  await page.evaluate((isHuman) => {
    const dot = document.createElement("div");
    dot.style.cssText =
      "position:fixed;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(221,107,32,.35);border:2px solid #dd6b20;z-index:99999;pointer-events:none;box-sizing:border-box";
    const cap = document.createElement("div");
    cap.style.cssText =
      "position:fixed;z-index:99998;pointer-events:none;background:rgba(26,32,44,.9);color:#fff;border-radius:8px;padding:8px 12px;font:600 16px/1.3 system-ui,sans-serif;" +
      (isHuman
        ? "left:50%;transform:translateX(-50%);bottom:18px"
        : "left:8px;top:74px;max-width:350px");
    document.body.append(dot, cap);
    window.__dot = (x, y, down) => {
      dot.style.left = x + "px";
      dot.style.top = y + "px";
      dot.style.background = down
        ? "rgba(221,107,32,.8)"
        : "rgba(221,107,32,.35)";
    };
    window.__cap = (t) => (cap.textContent = t);
  }, human);

  let frame = 0,
    mx = size.width / 2,
    my = size.height * 0.75;
  const shoot = async () => {
    await page.evaluate((ms) => __advance(ms), 1000 / FPS);
    // Desmos answers from a worker, in real time
    if (human) await new Promise((r) => setTimeout(r, 25));
    await page.screenshot({
      path: path.join(dir, `f${String(frame++).padStart(5, "0")}.jpg`),
      type: "jpeg",
      quality: 90,
    });
  };
  const moveTo = async (x, y, n, down = false) => {
    const [x0, y0] = [mx, my];
    for (let i = 1; i <= n; i++) {
      mx = x0 + (x - x0) * ease(i / n);
      my = y0 + (y - y0) * ease(i / n);
      await page.mouse.move(mx, my);
      await page.evaluate((a, b, c) => __dot(a, b, c), mx, my, down);
      await shoot();
    }
  };
  const press = async () => {
    await page.evaluate((a, b) => __dot(a, b, true), mx, my);
    await page.mouse.down();
    await shoot();
    await shoot();
  };
  const release = async () => {
    await page.mouse.up();
    await page.evaluate((a, b) => __dot(a, b, false), mx, my);
    await shoot();
  };
  /** scroll the element that `find` returns into the middle of the panel, then give its centre */
  const reveal = async (find, arg) => {
    const h = await page.evaluateHandle(find, arg);
    const el = h.asElement();
    if (!el) throw new Error(`${level}: no control for ${JSON.stringify(arg)}`);
    const [from, to] = await page.evaluate((e) => {
      let p = e.parentElement;
      while (
        p &&
        !(
          p.scrollHeight > p.clientHeight + 4 &&
          /auto|scroll/.test(getComputedStyle(p).overflowY)
        )
      )
        p = p.parentElement;
      if (!p) return [0, 0];
      window.__pane = p;
      const r = e.getBoundingClientRect(),
        q = p.getBoundingClientRect();
      if (r.top > q.top + 40 && r.bottom < q.bottom - 40)
        return [p.scrollTop, p.scrollTop];
      const want = p.scrollTop + r.top - q.top - q.height / 2;
      return [
        p.scrollTop,
        Math.max(0, Math.min(p.scrollHeight - p.clientHeight, want)),
      ];
    }, el);
    if (Math.abs(to - from) > 2)
      for (let i = 1; i <= 10; i++) {
        await page.evaluate(
          (s) => (window.__pane.scrollTop = s),
          from + (to - from) * ease(i / 10)
        );
        await shoot();
      }
    const b = await el.boundingBox();
    if (!b)
      throw new Error(`${level}: control vanished: ${JSON.stringify(arg)}`);
    return [b, el];
  };
  const click = async (find, arg) => {
    const [b] = await reveal(find, arg);
    await moveTo(b.x + b.width / 2, b.y + b.height / 2, 7);
    await press();
    await release();
  };
  const buttonByText = (t) =>
    [...document.querySelectorAll("button")].find(
      (b) => b.textContent === t && b.offsetParent
    );
  // where a point of the view is on the page
  const at = (x, y) =>
    human
      ? page.evaluate(
          (X, Y) => {
            const r = calcHost.getBoundingClientRect(),
              p = calc.mathToPixels({ x: X, y: Y });
            return [r.left + p.x, r.top + p.y];
          },
          x,
          y
        )
      : page.evaluate(
          (X, Y) => {
            const r = view.getBoundingClientRect();
            return [
              r.left + r.width / 2 + X * r.width,
              r.top + r.height / 2 - Y * r.width,
            ];
          },
          x,
          y
        );
  const slide = async (find, arg, u) => {
    const [, el] = await reveal(find, arg);
    const u0 = await page.evaluate((e) => +e.value, el);
    const b = await el.boundingBox();
    const X = (v) => b.x + 8 + ((b.width - 16) * v) / 1000;
    await moveTo(X(u0), b.y + b.height / 2, 6);
    for (let i = 1; i <= 12; i++) {
      const v = u0 + (u - u0) * ease(i / 12);
      await page.evaluate(
        (e, val) => {
          e.value = val;
          e.dispatchEvent(new Event("input", { bubbles: true }));
        },
        el,
        v
      );
      mx = X(v);
      await page.evaluate((a, c) => __dot(a, c, true), mx, my);
      await shoot();
    }
    await page.evaluate((a, c) => __dot(a, c, false), mx, my);
  };
  const setCtl = async (label, value, ofPart) => {
    const u = await page.evaluate(
      (l, v, part) => {
        const B = SBof(LEVELS[cur]),
          list = part ? B.props(B.sel) : B.env(),
          c = list.find((k) => k.label.startsWith(l));
        if (!c) return null;
        return c.log
          ? (1000 * Math.log(v / c.min)) / Math.log(c.max / c.min)
          : (1000 * (v - c.min)) / (c.max - c.min);
      },
      label,
      value,
      ofPart
    );
    if (u === null) throw new Error(`${level}: no setting "${label}"`);
    await slide(
      (l) => {
        const inputs = [
          ...document.querySelectorAll("#panel input[type=range]"),
        ];
        return inputs.find((i) =>
          i.parentElement.textContent.trim().startsWith(l)
        );
      },
      label,
      u
    );
  };
  const d = {
    say: async (t) => page.evaluate((x) => __cap(x), t),
    wait: async (s) => {
      for (let i = 0; i < s * FPS; i++) await shoot();
    },
    start: async (t) => {
      for (let i = 0; i < 10; i++)
        await page.evaluate((ms) => __advance(ms), 1000 / FPS);
      if (human) {
        await page.evaluate(() => (playing = true));
        await new Promise((r) => setTimeout(r, 1500));
      }
      await d.say(t);
      await page.evaluate((a, b) => __dot(a, b, false), mx, my);
      await d.wait(1);
      await click(buttonByText, human ? "Empty plane" : "Clear");
      await d.wait(0.4);
    },
    pick: async (k) => {
      const on = await page.evaluate((x) => tool === x, k);
      if (on) return;
      const name = await page.evaluate(
        (x) => SBof(LEVELS[cur]).items.find((i) => i.k === x)?.name,
        k
      );
      if (!name) throw new Error(`${level}: no part ${k}`);
      await click(buttonByText, name);
    },
    button: async (t) => click(buttonByText, t),
    many: async () => click(buttonByText, "Add 20 here and there"),
    slider: async (label, v) => setCtl(label, v, false),
    prop: async (label, v) => setCtl(label, v, true),
    tap: async (x, y, n = 7) => {
      await moveTo(...(await at(x, y)), n);
      await press();
      await release();
    },
    select: async (x, y) => {
      await click(buttonByText, "↖ Select / move");
      await d.tap(x, y);
      const ok = await page.evaluate(() => !!SBof(LEVELS[cur]).sel);
      if (!ok) throw new Error(`${level}: nothing selected`);
    },
    drag: async (x, y, dx, dy) => {
      await moveTo(...(await at(x, y)), 8);
      await press();
      await moveTo(...(await at(x + dx, y + dy)), 16, true);
      await d.wait(0.25);
      await release();
    },
    drop: async (type, x, y) => {
      const [b] = await reveal(
        (n) =>
          [...document.querySelectorAll("#parts .part")][
            Object.keys(E.PARTS).indexOf(n)
          ],
        type
      );
      await moveTo(b.x + b.width / 2, b.y + b.height / 2, 7);
      await moveTo(...(await at(x, y)), 14, true);
      const before = await page.evaluate(() => parts.length);
      await page.evaluate(
        (t, X, Y) => {
          const dt = new DataTransfer();
          dt.setData("text/plain", t);
          for (const k of ["dragover", "drop"])
            graphEl.dispatchEvent(
              new DragEvent(k, {
                dataTransfer: dt,
                clientX: X,
                clientY: Y,
                bubbles: true,
                cancelable: true,
              })
            );
        },
        type,
        mx,
        my
      );
      if ((await page.evaluate(() => parts.length)) === before)
        throw new Error(`human: ${type} was not placed`);
      await page.evaluate((a, c) => __dot(a, c, false), mx, my);
      await d.wait(0.3);
    },
    /** give the whole page to the graph */
    fill: async (bounds) => {
      await page.evaluate((b) => {
        const st = document.createElement("style");
        st.textContent =
          "#palette,#panel,#levelbar,.hint{display:none!important}";
        document.head.append(st);
        for (const e of [graphEl.previousElementSibling, panel])
          if (e) e.style.display = "none";
        graphEl.style.cssText += ";position:fixed;inset:0;z-index:50";
        calc.resize();
        loadPreset("Cart in a bowl (final exam)");
        fitBounds(b);
        playing = false;
      }, bounds);
      await new Promise((r) => setTimeout(r, 1500));
      await page.evaluate((b) => {
        fitBounds(b);
        // the trial-key notice would sit over the wheels
        for (const e of graphEl.querySelectorAll("a"))
          if (/Choose a plan/.test(e.textContent))
            e.parentElement.parentElement.style.display = "none";
        playing = true;
      }, bounds);
    },
    /** pull a part of the exam cart by an offset, in metres */
    grabPart: async (k, dx, dy) => {
      const [x, y] = await page.evaluate(
        (n) => posOf(examParts(parts.find((p) => p.look === "exam"))[n].id),
        k
      );
      [mx, my] = await at(x, y);
      await page.mouse.move(mx, my);
      await page.mouse.down();
      await moveTo(...(await at(x + dx, y + dy)), 20, true);
      await release();
    },
    /** grab the first bob and pull it to a point */
    grab: async (to) => {
      const p = await page.evaluate(() => posOf(parts.find(isBob).id));
      // it is moving: go straight there
      const [X, Y] = await at(p[0], p[1]);
      mx = X;
      my = Y;
      await page.mouse.move(X, Y);
      await page.mouse.down();
      await moveTo(...(await at(to[0], to[1])), 24, true);
      await release();
    },
  };
  try {
    await BUILDS[level](d);
  } finally {
    const info = await page.evaluate((h) => {
      if (h) return `${parts.length} parts`;
      return (SBof(LEVELS[cur]) ?? LEVELS[cur])
        .readout()
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .slice(0, 400);
    }, human);
    console.log(
      `${level}: ${info}${errors.length ? "\n  PAGE ERRORS: " + errors.join(" | ") : ""}`
    );
    await page.close();
  }
  const mp4 = path.join(OUT, `build-${level}.mp4`);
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
    "23",
    "-movflags",
    "+faststart",
    mp4,
  ]);
  // a contact sheet, to check the recording without playing it
  execFileSync(ffmpeg, [
    "-y",
    "-loglevel",
    "error",
    "-i",
    mp4,
    "-vf",
    `fps=${(8 * FPS) / frame},scale=${human ? 640 : 360}:-1,tile=${human ? "2x4" : "4x2"}`,
    "-frames:v",
    "1",
    path.join(OUT, `sheet-${level}.jpg`),
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(
    `  ${mp4}: ${(frame / FPS).toFixed(1)} s, ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB`
  );
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ headless: true });
  try {
    for (const level of ONLY.length ? ONLY : Object.keys(BUILDS))
      await record(browser, level).catch((e) => {
        console.log(`${level} FAILED: ${e.stack}`);
        process.exitCode = 1;
      });
  } finally {
    await browser.close();
  }
})();
