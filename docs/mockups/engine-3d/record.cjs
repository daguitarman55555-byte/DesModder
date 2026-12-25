/*
 * Films a page of this folder, picture by picture: the show is asked for each one, so nothing is
 * missed however slow the computer is.
 *   node record.cjs http://localhost:8850/ out.mp4 index.html [from to]      seconds of the show
 */
const puppeteer = require("puppeteer"),
  { spawn, execFileSync } = require("child_process");
const FPS = 30;
(async () => {
  const [base, out, page, from = 0, to] = process.argv.slice(2),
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
  await p.goto(`${base}engine-3d/${page}?film=1`);
  await new Promise((r) => setTimeout(r, 800));
  const all = await p.evaluate(() => Show.all),
    end = Math.min(all, +(to ?? all));
  const v = spawn(
    ffmpeg,
    [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      FPS,
      "-c:v",
      "mjpeg",
      "-i",
      "-",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      process.env.CRF ?? "23",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      out,
    ],
    { stdio: ["pipe", "inherit", "inherit"] }
  );
  await p.evaluate((t) => Show.seek(t), +from);
  const n = Math.round((end - from) * FPS);
  for (let k = 0; k < n; k++) {
    await p.evaluate((dt) => (Show.frame(dt), 0), 1 / FPS);
    const shot = await p.screenshot({
      type: "jpeg",
      quality: 92,
      optimizeForSpeed: true,
    });
    if (!v.stdin.write(shot))
      await new Promise((r) => v.stdin.once("drain", r));
    if (k % 300 === 0) console.log(`${k} of ${n}`);
  }
  v.stdin.end();
  await new Promise((r) => v.on("close", r));
  await b.close();
  console.log("done", out);
})();
