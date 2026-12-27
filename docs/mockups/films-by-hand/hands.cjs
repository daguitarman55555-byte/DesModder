/*
 * A pair of hands: the mouse and the keys of a real page, at the speed of a person, with the pointer to be
 * seen. Nothing here reaches into a page to change it; what it asks the page is only where something is, as
 * eyes would. Every move, click and word is timed, so that what takes long to build can be found.
 */
const { spawn, execFileSync } = require("child_process");
const fs = require("fs"),
  Clock = require("./clock.cjs"),
  Sound = require("./sound.cjs");
// HAND_PACE=0.2 hurries them five times, to look for a fault; a film is made at 1
const PACE = +(process.env.HAND_PACE ?? 1),
  wait = (ms) => Clock.wait(ms * PACE);

/** drawn over the page: the pointer, a ring where it presses, the keys that are pressed */
function pointer() {
  if (window !== top) return;
  const make = () => {
    if (window.__hand) return;
    const box = document.createElement("div");
    box.style.cssText =
      "position:fixed;inset:0;z-index:2147483647;pointer-events:none;overflow:hidden";
    box.innerHTML = `<div id="__ring" style="position:absolute;width:52px;height:52px;margin:-26px;border-radius:50%;background:rgba(255,190,40,.45);border:2px solid #ffb000;opacity:0"></div>
      <svg id="__hand" width="42" height="55" viewBox="0 0 26 34" style="position:absolute;left:0;top:0;filter:drop-shadow(0 1px 2px #000a)"><path d="M2 2v24l6-6 4 10 4.6-1.9L12.6 18H21z" fill="#fff" stroke="#111" stroke-width="1.7" stroke-linejoin="round"/></svg>
      <div id="__key" style="position:absolute;left:50%;bottom:26px;transform:translateX(-50%);font:600 17px system-ui;background:#111d;color:#fff;border:1px solid #fff5;border-radius:9px;padding:6px 14px;opacity:0;transition:opacity .15s"></div>`;
    document.documentElement.append(box);
    const ring = box.querySelector("#__ring"),
      hand = box.querySelector("#__hand"),
      key = box.querySelector("#__key");
    let t;
    window.__hand = {
      at(x, y, down) {
        hand.style.transform =
          ring.style.transform = `translate(${x}px,${y}px)`;
        ring.style.opacity = down ? 1 : 0;
      },
      say(text) {
        key.textContent = text;
        key.style.opacity = 1;
        clearTimeout(t);
        t = setTimeout(() => (key.style.opacity = 0), 1100);
      },
    };
  };
  if (document.documentElement) make();
  document.addEventListener("DOMContentLoaded", make);
}

class Hands {
  constructor(page) {
    this.page = page;
    this.x = 700;
    this.y = 450;
    this.log = [];
    this.calls = 0;
  }
  static async on(page) {
    await page.evaluateOnNewDocument(pointer);
    return new Hands(page);
  }
  async show(down = this.down) {
    await this.page
      .evaluate((x, y, d) => window.__hand?.at(x, y, d), this.x, this.y, down)
      .catch(() => {});
  }
  /** the time a hand needs for a way of this length to a thing of this size (Fitts) */
  async go(x, y, size = 24) {
    const [x0, y0] = [this.x, this.y],
      D = Math.hypot(x - x0, y - y0);
    if (D < 0.5) return;
    const T = PACE * (130 + 105 * Math.log2(D / size + 1)),
      bend = ((D % 7) - 3) * 0.012 * D,
      t0 = Clock.stamp();
    for (;;) {
      const u = Math.min(1, (Clock.stamp() - t0) / T),
        e = u ** 3 * (10 - 15 * u + 6 * u * u),
        b = Math.sin(Math.PI * e) * bend;
      this.x = x0 + (x - x0) * e - ((y - y0) / D) * b;
      this.y = y0 + (y - y0) * e + ((x - x0) / D) * b;
      await Promise.all([this.page.mouse.move(this.x, this.y), this.show()]);
      if (u >= 1) break;
      await wait(9);
    }
  }
  async press(button = "left") {
    this.down = true;
    await this.show();
    await this.page.mouse.down({ button });
  }
  async let() {
    await this.page.mouse.up({ button: this.button ?? "left" });
    this.down = false;
    await this.show();
  }
  async tap(
    x,
    y,
    { size = 24, button = "left", twice = false, keys = [] } = {}
  ) {
    await this.go(x, y, size);
    await wait(70);
    for (const k of keys) {
      await this.page.keyboard.down(k);
      await this.say(k);
    }
    this.button = button;
    await this.press(button);
    await wait(75);
    await this.let();
    if (twice) {
      await wait(90);
      this.down = true;
      await this.show();
      await this.page.mouse.down({ button, clickCount: 2 });
      await wait(60);
      await this.page.mouse.up({ button, clickCount: 2 });
      this.down = false;
      await this.show();
    }
    this.button = "left";
    for (const k of keys) await this.page.keyboard.up(k);
    await wait(160);
  }
  async drag(x0, y0, x1, y1, { keys = [], size = 18, hold = 90 } = {}) {
    await this.go(x0, y0, size);
    await wait(80);
    for (const k of keys) await this.page.keyboard.down(k);
    await this.press();
    await wait(hold);
    await this.go(x1, y1, 12);
    await wait(140);
    await this.let();
    for (const k of keys) await this.page.keyboard.up(k);
    await wait(160);
  }
  async say(t) {
    await this.page.evaluate((t) => window.__hand?.say(t), t).catch(() => {});
  }
  async key(k, times = 1) {
    const parts = k.split("+");
    await this.say(k.replace("Control", "Ctrl"));
    for (let i = 0; i < times; i++) {
      for (const p of parts.slice(0, -1)) await this.page.keyboard.down(p);
      await this.page.keyboard.press(parts.at(-1));
      for (const p of parts.slice(0, -1).reverse())
        await this.page.keyboard.up(p);
      await wait(90);
    }
    await wait(120);
  }
  async type(text, per = 48) {
    for (const c of String(text)) {
      await this.page.keyboard.type(c);
      await wait(per + ((c.charCodeAt(0) * 7) % 30));
    }
    await wait(120);
  }
  async wheel(dy, x = this.x, y = this.y) {
    await this.go(x, y, 80);
    const n = Math.max(1, Math.round(Math.abs(dy) / 100));
    for (let i = 0; i < n; i++) {
      await this.page.mouse.wheel({ deltaY: dy / n });
      await wait(55);
    }
    await wait(200);
  }
  /**
   * Where something is on the glass: by its words or by a selector, in the page or in a frame of it.
   * What is scrolled out of sight is scrolled to, with the wheel over the box it is in.
   */
  async see(
    what,
    {
      frame = this.page,
      nth = 0,
      within = null,
      exact = true,
      soft = false,
    } = {}
  ) {
    let off = [0, 0];
    if (frame !== this.page) {
      const f = await frame.frameElement(),
        b = await f.boundingBox();
      off = [b.x, b.y];
    }
    for (let turn = 0; turn < 14; turn++) {
      const r = await frame.evaluate(
        (what, nth, within, exact) => {
          const root = within ? document.querySelector(within) : document,
            css = /^[#.\[]|^css=/.test(what);
          if (!root) return null;
          let list;
          if (css) list = [...root.querySelectorAll(what.replace(/^css=/, ""))];
          else {
            const say = (e) =>
              (e.getAttribute("aria-label") && !e.textContent.trim()
                ? e.getAttribute("aria-label")
                : e.dataset.name || e.innerText || e.value || ""
              )
                .replace(/\s+/g, " ")
                .trim();
            list = [
              ...root.querySelectorAll(
                "button,summary,label,select,a,input,[role=button],[data-part],[data-type],td,li,.tile"
              ),
            ].filter((e) =>
              exact
                ? say(e) === what
                : say(e).toLowerCase().includes(what.toLowerCase())
            );
          }
          list = list.filter((e) => {
            const b = e.getBoundingClientRect();
            return (
              b.width > 1 &&
              b.height > 1 &&
              getComputedStyle(e).visibility !== "hidden"
            );
          });
          const e = list.at(nth);
          if (!e) return null;
          const b = e.getBoundingClientRect(),
            x = b.x + b.width / 2,
            y = b.y + b.height / 2;
          // the box it scrolls in
          let p = e.parentElement;
          while (
            p &&
            !(
              p.scrollHeight > p.clientHeight + 2 &&
              /auto|scroll/.test(getComputedStyle(p).overflowY)
            )
          )
            p = p.parentElement;
          const v = p?.getBoundingClientRect() ?? {
            top: 0,
            bottom: innerHeight,
            left: 0,
            right: innerWidth,
          };
          const top = Math.max(0, v.top),
            bottom = Math.min(innerHeight, v.bottom);
          return {
            x,
            y,
            w: b.width,
            h: b.height,
            by:
              y < top + 6
                ? y - (top + bottom) / 2
                : y > bottom - 6
                  ? y - (top + bottom) / 2
                  : 0,
            px: (v.left + v.right) / 2,
            py: (top + bottom) / 2,
          };
        },
        what,
        nth,
        within,
        exact
      );
      if (!r) {
        if (turn < 12) {
          await wait(120);
          continue;
        }
        if (soft) return null;
        throw new Error(`nowhere to be seen: ${what}`);
      }
      if (r.by) {
        await this.wheel(r.by, r.px + off[0], r.py + off[1]);
        continue;
      }
      return { ...r, x: r.x + off[0], y: r.y + off[1] };
    }
    throw new Error(`cannot be scrolled to: ${what}`);
  }
  async click(what, o = {}) {
    const r = await this.see(what, o);
    if (!r) return false;
    await this.tap(r.x + (o.dx ?? 0), r.y + (o.dy ?? 0), {
      size: Math.min(r.w, r.h),
      ...o,
    });
    return true;
  }
  /** a value into a box: click into it, all of it marked, typed over */
  async fill(what, text, o = {}) {
    await this.click(what, o);
    await this.page.keyboard.down("Control");
    await this.page.keyboard.press("a");
    await this.page.keyboard.up("Control");
    await this.type(text);
    if (o.enter !== false) await this.key("Enter");
  }
  /** one thing a person wants to have done, timed */
  async job(name, f) {
    const t = Date.now();
    let error;
    try {
      await f();
    } catch (e) {
      error = e;
    }
    const s = (Date.now() - t) / 1000;
    this.log.push({ name, s, error: error?.message });
    console.log(
      `${s.toFixed(1).padStart(6)} s  ${name}${error ? `  FAILED: ${error.message}` : ""}`
    );
    if (error) throw error;
  }
}

/**
 * Films a page by its own clock (clock.cjs): `fps` pictures for every second of it, none left out, played
 * back `faster`. The page has to have been given pageClock before it was opened.
 */
async function film(page, out, { fps = 30, faster = 2, crf = 27 } = {}) {
  const seen = `${out}.seen.mp4`,
    ffmpeg = execFileSync("python", ["-c", "import imageio_ffmpeg as f;print(f.get_ffmpeg_exe())"]).toString().trim(), // prettier-ignore
    p = spawn(ffmpeg, ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps * faster), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", String(crf), "-preset", "veryfast", "-threads", "2", "-movflags", "+faststart", seen], { stdio: ["pipe", "inherit", "inherit"] }), // prettier-ignore
    c = await page.createCDPSession();
  let last,
    n = 0;
  const tape = [];

  const stop = Clock.roll(page, fps, async (told) => {
    for (const m of told) tape.push([n / fps, m]);
    for (let tries = 0; ; tries++)
      try {
        const { data } = await c.send("Page.captureScreenshot", { format: "jpeg", quality: 90, optimizeForSpeed: true }); // prettier-ignore
        last = Buffer.from(data, "base64");
        break;
      } catch (e) {
        if (tries > 4) throw e;
        await Clock.real(200);
      }
    n++;
    if (!p.stdin.write(last))
      await new Promise((r) => p.stdin.once("drain", r));
  });
  return {
    /** the picture shown now, as the film has it */
    now: () => last,
    /** seconds of the page filmed so far */
    s: () => n / fps,
    async stop() {
      await stop();
      p.stdin.end();
      await new Promise((r) => p.on("close", r));
      // and what was heard, as much sooner as the pictures
      const heard = Sound.play(tape, n / fps / faster, `${out}.wav`, faster);
      execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-i", seen, "-i", `${out}.wav`, "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out]); // prettier-ignore
      fs.unlinkSync(seen);
      fs.unlinkSync(`${out}.wav`);
      return { s: n / fps, faster, told: tape.length, ...heard };
    },
  };
}
module.exports = { Hands, film, wait };
