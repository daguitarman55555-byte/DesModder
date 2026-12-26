/*
 * Runs every check of the mock-ups, four at a time, and prints only what matters: what failed, then one line.
 * What fails is run again by itself, because a busy computer can upset a check that watches a clock.
 *   node docs/mockups/check-all.mjs            all of them
 *   node docs/mockups/check-all.mjs sound cut  only those with one of these words in their name
 *   node docs/mockups/check-all.mjs --list     what there is
 * It serves this folder to itself, on a free port of this computer only.
 */
import { spawn } from "node:child_process";
import { readdirSync, readFile } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)),
  words = process.argv.slice(2).filter((a) => !a.startsWith("--")),
  TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" }; // prettier-ignore

/** the checks: `check-*.mjs` need no page, `check-*.cjs` are given the address */
const jobs = [];
for (const dir of [".", "mechanics-builder", "scale-levels/sandbox", "engine-3d", "workshop-3d", "equations-world", "mechanics-3d"]) // prettier-ignore
  for (const f of readdirSync(path.join(root, dir))) {
    if (!/^check-.*\.[mc]js$/.test(f) || f === "check-all.mjs") continue;
    const name = path.posix.join(dir, f),
      // the parts of the sound check do not need each other
      parts = f === "check-sounds.cjs" ? ["engines", "pages", "same", "builder", "all", "levels", "examples"] : f === "check-clear.mjs" && dir === "engine-3d" ? ["petrol", "electric"] : [null]; // prettier-ignore
    for (const part of parts) {
      const title = part ? `${name} ${part}` : name;
      if (!words.length || words.some((w) => title.includes(w)))
        jobs.push({ title, dir, f, part });
    }
  }
if (process.argv.includes("--list")) {
  console.log(jobs.map((j) => j.title).join("\n"));
  process.exit();
}

const server = createServer((q, s) => {
  let f = path.join(root, decodeURIComponent(q.url.split("?")[0]));
  if (f !== root && !f.startsWith(root + path.sep)) return s.writeHead(403).end(); // prettier-ignore
  if (f.endsWith(path.sep)) f += "index.html";
  readFile(f, (e, d) => {
    if (e) return s.writeHead(404).end();
    s.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream", "cache-control": "no-store" }).end(d); // prettier-ignore
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", 511, r));
const base = `http://localhost:${server.address().port}/`;

const run = (j) =>
  new Promise((done) => {
    const args = [j.f];
    if (j.f.endsWith(".cjs")) args.push(base);
    if (j.part) args.push(j.part);
    // this one also saves pictures
    else if (j.f === "check-select.cjs") args.push(tmpdir());
    const began = Date.now(),
      p = spawn(process.execPath, args, { cwd: path.join(root, j.dir) }),
      stop = setTimeout(() => p.kill(), 600000);
    let out = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (out += d));
    p.on("close", (code) => {
      clearTimeout(stop);
      const bad = out.split("\n").filter((l) => /^\s*bad\b/i.test(l));
      done({ ok: code === 0 && !bad.length, bad, out, secs: (Date.now() - began) / 1000 }); // prettier-ignore
    });
  });

const t0 = Date.now(),
  again = [],
  queue = [...jobs];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let j; (j = queue.shift()); ) if (!(await run(j)).ok) again.push(j);
  })
);
let failed = 0;
for (const j of again) {
  const r = await run(j);
  if (r.ok)
    console.log(`busy ${j.title}: failed among others, right by itself`); // prettier-ignore
  else {
    failed++;
    const say = r.bad.length ? r.bad : r.out.trim().split("\n").slice(-6);
    console.log(`BAD  ${j.title}\n${say.slice(0, 8).map((l) => `     ${l.slice(0, 300)}`).join("\n")}`); // prettier-ignore
  }
}
console.log(`${jobs.length - failed} of ${jobs.length} checks right, ${Math.round((Date.now() - t0) / 1000)} s`); // prettier-ignore
server.close();
process.exit(failed ? 1 : 0);
