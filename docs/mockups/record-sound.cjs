/*
 * Films what is seen and heard together, as it happens: the pictures of the page and the sound that
 * goes to the speaker, put together by their clocks.
 *   node docs/mockups/record-sound.cjs http://localhost:8766/ out.mp4
 * Needs the ffmpeg of the imageio-ffmpeg package. Nothing else should run meanwhile.
 */
const puppeteer = require("puppeteer"),
  fs = require("fs"),
  path = require("path"),
  os = require("os"),
  { execFileSync } = require("child_process");
const [base, out] = process.argv.slice(2);
const drop = (list, x0, dx, y) => `
  clearAll(); addPart("ground", { mat: "concrete", props: { y: 0 } });
  ${JSON.stringify(list)}.forEach((mat, i) => { const c = addPart("ball", { mat, props: { R: 0.12 } }); weigh(c);
    state[c.id + ":x"] = { q: ${x0} + ${dx} * i, w: 0 }; state[c.id + ":y"] = { q: ${y} + 0.9 * i, w: 0 }; });
  rebuild(); view = [-2.6, 2.6, -0.4, 3.9]; playing = true; syncPlay();`;
const B = "mechanics-builder/",
  preset = (re) =>
    `loadPreset(Object.keys(PRESETS).find((n) => ${re}.test(n))); playing = true;`;
const SCENES = [
  ["Petrol: two bangs for each turn", "engine-3d/", "Show.seek(Show.all - 12)", 9], // prettier-ignore
  ["Electric: the whine of magnets, coils and 20 teeth", "engine-3d/electric.html", "Show.seek(Show.all - 12)", 9], // prettier-ignore
  ["Steel, glass, oak and rubber, each from its size and stiffness", B, drop(["steel", "glass", "oak", "rubber"], -1.6, 1.05, 0.9), 6], // prettier-ignore
  ["The same ball of twelve materials, struck the same way", B, `clearAll(); addPart("ground", { mat: "concrete", props: { y: 0 } });
    const c = addPart("ball", { mat: "steel", props: { R: 0.2 } }); state[c.id + ":x"] = { q: 0, w: 0 }; state[c.id + ":y"] = { q: 0.2, w: 0 };
    rebuild(); view = [-1.6, 1.6, -0.4, 1.7]; playing = false; syncPlay();
    ["steel", "brass", "al6061", "Pb", "glass", "granite", "brick", "oak", "cork", "pmma", "rubber", "wax"].forEach((m, i) => setTimeout(() => { c.mat = m; weigh(c); rebuild(); }, 500 + 700 * i));`, 9], // prettier-ignore
  ["Water in pipes", B, preset("/Fast water/"), 5],
  ["Things that break", B, preset("/Things that break/"), 6],
  ["Lightning: thunder comes late from afar", B, preset("/Lightning/"), 8],
  ["Three balloons of hydrogen", B, preset("/Three balloons/"), 8],
  ["Argon atoms, translated: heavier is lower, a harder push louder", "scale-levels/index.html?level=molecules&build=1", "void 0", 6], // prettier-ignore
];
(async () => {
  const ffmpeg = execFileSync("python", ["-c", "import imageio_ffmpeg as f;print(f.get_ffmpeg_exe())"]).toString().trim(), // prettier-ignore
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "sound-")),
    run = (...a) => execFileSync(ffmpeg, ["-y", "-loglevel", "error", ...a], { stdio: "inherit" }), // prettier-ignore
    b = await puppeteer.launch({
      headless: "new",
      args: ["--autoplay-policy=no-user-gesture-required", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"], // prettier-ignore
    }),
    files = [];
  for (const [i, [title, url, go, secs]] of SCENES.entries()) {
    const p = await b.newPage();
    p.on("pageerror", (e) => console.log("ERROR", e.message));
    await p.setViewport({ width: 1280, height: 720 });
    await p.evaluateOnNewDocument(() => {
      const old = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (to, ...r) {
        if (to instanceof AudioDestinationNode)
          old.call(this, (window.tape = this.context.createMediaStreamDestination())); // prettier-ignore
        return old.call(this, to, ...r);
      };
    });
    await p.goto(base + url);
    await new Promise((r) => setTimeout(r, 1800));
    await p.evaluate((title) => {
      const s = labSound.shadowRoot;
      s.querySelector("#on").click();
      s.querySelector("input").value = 75;
      s.querySelector("#cc").click();
      document.body.append(
        Object.assign(document.createElement("div"), {
          textContent: title,
          style:
            "position:fixed;left:38%;top:150px;transform:translateX(-50%);z-index:99;background:#1a202cee;color:#fff;font:600 22px system-ui;padding:10px 20px;border-radius:10px;white-space:nowrap",
        })
      );
    }, title);
    await new Promise((r) => setTimeout(r, 300));
    const cdp = await p.createCDPSession(),
      shots = [];
    cdp.on("Page.screencastFrame", (f) => {
      const name = path.join(dir, `${i}-${shots.length}.jpg`);
      fs.writeFileSync(name, Buffer.from(f.data, "base64"));
      shots.push([name, f.metadata.timestamp]);
      cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); // prettier-ignore
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 1280, maxHeight: 720 }); // prettier-ignore
    const { at, data, err } = await p.evaluate(
      async (go, secs) => {
        const bits = [],
          m = new MediaRecorder(tape.stream, { audioBitsPerSecond: 160000 });
        m.ondataavailable = (e) => bits.push(e.data);
        const at = await new Promise((r) => {
          m.onstart = () => r(Date.now() / 1000);
          m.start();
        });
        (0, eval)(go);
        await new Promise((r) => setTimeout(r, secs * 1000));
        await new Promise((r) => ((m.onstop = r), m.stop()));
        const u = new Uint8Array(await new Blob(bits).arrayBuffer());
        let s = "";
        for (let k = 0; k < u.length; k += 8192)
          s += String.fromCharCode(...u.subarray(k, k + 8192));
        return { at, data: btoa(s), err: LabSound.state.error };
      },
      go,
      secs
    );
    await cdp.send("Page.stopScreencast");
    if (err) console.log("ERROR", err);
    const wave = path.join(dir, `${i}.webm`),
      list = path.join(dir, `${i}.txt`),
      kept = shots.filter(([, t], k) => (shots[k + 1]?.[1] ?? Infinity) > at);
    fs.writeFileSync(wave, Buffer.from(data, "base64"));
    fs.writeFileSync(
      list,
      kept
        .map(
          ([f, t], k) =>
            `file '${f.replaceAll("\\", "/")}'\nduration ${Math.max(0.001, (kept[k + 1]?.[1] ?? at + secs) - Math.max(t, at)).toFixed(4)}`
        ) // prettier-ignore
        .join("\n")
    );
    const clip = path.join(dir, `${i}.mp4`);
    run("-f", "concat", "-safe", "0", "-i", list, "-i", wave, "-t", `${secs}`, "-r", "30", "-c:v", "libx264", "-crf", "22", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", clip); // prettier-ignore
    files.push(clip);
    console.log(title, shots.length, "pictures");
    await p.close();
  }
  await b.close();
  const all = path.join(dir, "all.txt");
  fs.writeFileSync(all, files.map((f) => `file '${f.replaceAll("\\", "/")}'`).join("\n")); // prettier-ignore
  run("-f", "concat", "-safe", "0", "-i", all, "-c", "copy", "-movflags", "+faststart", out); // prettier-ignore
  fs.rmSync(dir, { recursive: true });
})();
