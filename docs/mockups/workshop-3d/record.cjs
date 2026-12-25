/*
 * Films the workshop, picture by picture, so nothing is missed however slow the computer is: parts are
 * made step by step from their own recipes, put in their places one after another, and then run.
 *   node record.cjs http://localhost:8850/ out.mp4 engine|cart|planets|walker [seconds of running] [a CAD file]
 */
const puppeteer = require("puppeteer"),
  { spawn, execFileSync } = require("child_process"),
  fs = require("fs"),
  path = require("path");
const FPS = 30;

/** runs in the page: one picture is over at each yield */
function story(which, runs, file) {
  const D = 1 / 30,
    full = Machine.read(structuredClone(Demos[which])),
    cap = (h, p = "") =>
      (document.getElementById("cap").innerHTML =
        h && `<h1>${h}</h1><p>${p}</p>`),
    ease = (x) => 1 - (1 - x) ** 3,
    show = (parts, look) => {
      const on = new Set(parts.map((p) => p.id));
      Page.load({
        ...full,
        parts,
        joints: full.joints.filter(
          (j) => on.has(j.a) && (j.b == null || on.has(j.b))
        ),
        cam: look,
      });
    },
    WORDS = {
      push: "push an outline out",
      cut: "cut an outline in",
      turn: "turn an outline round an axis",
      mirror: "the same again, mirrored",
      ring: "the same again, round a circle",
      line: "the same again, in a row",
      coil: "wind an outline up",
    };
  /** a little further off and lower in the picture, clear of the words */
  const wide = full.cam && {
    ...full.cam,
    d: full.cam.d * 1.25,
    to: Mat.at(Mat.move(0, 0, full.cam.d * 0.07), full.cam.to),
  };
  function* wait(s) {
    for (let t = 0; t < s - 1e-9; t += D) yield Page.frame(D);
  }
  /** what fills the view from a part's own box */
  const near = (p, a = 0.8) => {
    const b = Machine.box(p);
    return {
      a,
      e: 0.42,
      to: [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2),
      d: Math.max(110, 2.3 * Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2])),
    };
  };
  function* made(p, each = 1.1) {
    for (let i = 1; i <= p.steps.length; i++) {
      const s = p.steps[i - 1],
        q = { ...p, steps: p.steps.slice(0, i) };
      show([q], near(p)); // by itself, so that all of it is seen
      Page.choose(p.id);
      cap(
        p.name ?? "A part",
        `step ${i} of ${p.steps.length}: ${WORDS[s.how === "cut" ? "cut" : s.do] ?? s.do}`
      );
      yield* wait(each);
    }
  }
  return (function* () {
    const done = [],
      many = full.parts.length > 14,
      // the ones made before the eyes of the viewer: those with the most steps of their own
      whole = many
        ? []
        : full.parts.filter((p) => p.steps.length > 4).slice(0, 2);
    cap(
      full.name,
      `${full.parts.length} parts, all made here from outlines. Nothing is a picture: each is a solid with its own mass.`
    );
    show([], wide);
    yield* wait(2.4);
    for (const p of full.parts) {
      if (whole.includes(p)) yield* made(p);
      done.push(p);
      if (many) {
        // each comes down to its place
        const n = Math.max(6, Math.round(260 / full.parts.length));
        cap(p.name ?? "Part", `${done.length} of ${full.parts.length}`);
        for (let i = 1; i <= n; i++) {
          show(
            [
              ...done.slice(0, -1),
              {
                ...p,
                m: Mat.mul(Mat.move(0, 0, 70 * (1 - ease(i / n))), p.m),
              },
            ],
            wide
          );
          yield Page.frame(D);
        }
      } else {
        for (let i = 1; i <= 24; i++) {
          cap(p.name ?? "Part", "put in its place");
          show(
            [
              ...done.slice(0, -1),
              {
                ...p,
                m: Mat.mul(Mat.move(0, 0, 90 * (1 - ease(i / 24))), p.m),
              },
            ],
            wide
          );
          yield Page.frame(D);
        }
        yield* wait(0.5);
      }
    }
    // what drives away is watched from one place
    Page.load({ ...full, follow: null, cam: wide });
    Page.choose(null);
    cap(
      `${full.joints.length} joints`,
      "They follow from the faces that fit each other: a pin in a hole turns, a piston in a bore slides."
    );
    yield* wait(3);
    Page.start();
    const go = Page.W.run;
    Page.W.run = (want) => go.call(Page.W, want, 1e9);
    cap(
      full.name,
      `${full.says} <br>Shown at ${+(full.slow ?? 1).toPrecision(2)} of its true speed.`
    );
    if (full.follow)
      Page.aim({ to: [1150, 0, 200], d: full.cam.d * 3.2, a: 1.25, e: 0.22 });
    yield* wait(+runs);
    if (file) {
      Page.stop();
      Page.load({
        name: "Workshop",
        floor: 0,
        g: 9.81,
        parts: [],
        joints: [],
      });
      const bytes = Uint8Array.from(atob(file[1]), (c) => c.charCodeAt(0));
      cap(
        "A CAD file",
        `${file[0]} is dropped on the page. Its faces can be cut, joined and run like all others.`
      );
      yield* wait(0.6);
      let ready = false;
      Page.openFiles([new File([bytes], file[0])]).then(() => {
        ready = true;
        Page.frameAll();
      });
      while (!ready) yield null; // not a picture
      yield* wait(4.5);
    }
  })();
}
(async () => {
  const [base, out, which = "engine", runs = 10, cad] = process.argv.slice(2),
    ffmpeg = execFileSync("python", [
      "-c",
      "import imageio_ffmpeg as f;print(f.get_ffmpeg_exe())",
    ])
      .toString()
      .trim(),
    b = await puppeteer.launch({
      headless: "new",
      args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"],
    }),
    p = await b.newPage();
  p.on("pageerror", (e) => console.log("ERROR", e.message));
  await p.setViewport({ width: 1504, height: 846 });
  await p.goto(`${base}workshop-3d/index.html?film=1`);
  await new Promise((r) => setTimeout(r, 1200));
  await p.evaluate(
    (code, ...a) => {
      window.Film = (0, eval)(`(${code})`)(...a);
    },
    story.toString(),
    which,
    +runs,
    cad && [path.basename(cad), fs.readFileSync(cad).toString("base64")]
  );
  const v = spawn(
    ffmpeg,
    [
      ..."-y -loglevel error -f image2pipe -framerate".split(" "),
      FPS,
      ..."-c:v mjpeg -i - -c:v libx264 -preset medium -crf".split(" "),
      process.env.CRF ?? "23",
      ..."-pix_fmt yuv420p -movflags +faststart".split(" "),
      out,
    ],
    { stdio: ["pipe", "inherit", "inherit"] }
  );
  for (let k = 0; ; ) {
    const r = await p.evaluate(() => {
      const x = Film.next();
      return x.done ? "over" : x.value === null ? "wait" : "";
    });
    if (r === "over") break;
    if (r) {
      await new Promise((q) => setTimeout(q, 30));
      continue;
    }
    const shot = await p.screenshot({
      type: "jpeg",
      quality: 92,
      optimizeForSpeed: true,
    });
    if (!v.stdin.write(shot))
      await new Promise((q) => v.stdin.once("drain", q));
    if (++k % 300 === 0) console.log(`${k} pictures`);
  }
  v.stdin.end();
  await new Promise((r) => v.on("close", r));
  await b.close();
  console.log("done", out);
})();
