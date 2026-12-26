/*
 * Runs every check of the mock-ups, four at a time, and prints only what matters: what failed, then one line.
 *   node docs/mockups/check-all.mjs              all of them
 *   node docs/mockups/check-all.mjs sound cut    only those with one of these words in their name
 *   node docs/mockups/check-all.mjs --list       what there is
 *   node docs/mockups/check-all.mjs --unsteady   which checks failed once and then were right, and how often
 * What fails is run again by itself, because a busy computer can upset a check that watches a clock. If it is right
 * then, it is still not counted as right but as unsteady, and written down.
 * It ends with 0: all right; 1: something is wrong; 2: a word fits no check, nothing was run; 3: only unsteady ones.
 * Everything each check printed, both times, is kept in .checks/ (not in git).
 * It serves this folder to itself, on a free port of this computer only.
 */
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFile, readFileSync, writeFileSync } from "node:fs"; // prettier-ignore
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)),
  logs = path.join(root, ".checks"),
  book = path.join(logs, "history.jsonl"),
  words = process.argv.slice(2).filter((a) => !a.startsWith("--")),
  TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" }; // prettier-ignore

mkdirSync(logs, { recursive: true });
writeFileSync(path.join(logs, ".gitignore"), "*\n");
/** one line for each check of each run so far; a line cut short by a stop is left out */
const past = !existsSync(book) ? [] : readFileSync(book, "utf8").split("\n").flatMap((l) => {
  try {
    return l ? [JSON.parse(l)] : [];
  } catch {
    return [];
  }
}); // prettier-ignore
if (process.argv.includes("--unsteady")) {
  const seen = new Map();
  for (const p of past) {
    const c = seen.get(p.check) ?? { runs: 0, unsteady: 0 };
    c.runs++;
    if (p.end === "unsteady") c.unsteady++;
    seen.set(p.check, c);
  }
  const list = [...seen].filter(([, c]) => c.unsteady);
  for (const [n, c] of list) console.log(`${n}: unsteady ${c.unsteady} of ${c.runs} times`); // prettier-ignore
  if (!list.length) console.log("none so far");
  process.exit();
}

/** the checks: `check-*.mjs` need no page, `check-*.cjs` are given the address */
const jobs = [],
  all = [];
for (const dir of [".", "mechanics-builder", "scale-levels/sandbox", "engine-3d", "workshop-3d", "equations-world", "mechanics-3d"]) // prettier-ignore
  for (const f of readdirSync(path.join(root, dir))) {
    if (!/^check-.*\.[mc]js$/.test(f) || f === "check-all.mjs") continue;
    const name = path.posix.join(dir, f),
      // the parts of the sound check do not need each other
      parts = f === "check-sounds.cjs" ? ["engines", "pages", "same", "builder", "all", "levels", "examples"] : f === "check-clear.mjs" && dir === "engine-3d" ? ["petrol", "electric"] : [null]; // prettier-ignore
    for (const part of parts) {
      const title = part ? `${name} ${part}` : name;
      all.push(title);
      if (!words.length || words.some((w) => title.includes(w)))
        jobs.push({ title, dir, f, part });
    }
  }
const lost = words.filter((w) => !all.some((t) => t.includes(w)));
if (lost.length || !jobs.length) {
  console.log(`no check has ${lost.map((w) => `"${w}"`).join(" or ")} in its name; nothing was run (--list shows them)`); // prettier-ignore
  process.exit(2);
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

const run = (j, time) =>
  new Promise((done) => {
    const args = [j.f];
    if (j.f.endsWith(".cjs")) args.push(base);
    if (j.part) args.push(j.part);
    // this one also saves pictures
    else if (j.f === "check-select.cjs") args.push(tmpdir());
    const began = Date.now(),
      p = spawn(process.execPath, args, { cwd: path.join(root, j.dir) }),
      stop = setTimeout(() => {
        late = true;
        p.kill();
      }, 600000);
    let out = "",
      late = false;
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (out += d));
    p.on("close", (code) => {
      clearTimeout(stop);
      const bad = out.split("\n").filter((l) => /^\s*bad\b/i.test(l));
      const secs = (Date.now() - began) / 1000;
      if (late) bad.push("stopped after 600 s");
      writeFileSync(
        path.join(logs, `${j.title.replace(/[^\w.-]+/g, "_")}.${time}.txt`),
        `${j.title}\nended with ${code} after ${secs} s\n\n${out}`
      );
      done({ ok: code === 0 && !bad.length, bad, out, secs });
    });
  });

const t0 = Date.now(),
  again = [],
  took = new Map(past.map((p) => [p.check, p.secs])),
  // the long ones first, as they were last time, so that none is left alone at the end
  queue = [...jobs].sort((a, b) => (took.get(b.title) ?? 1e9) - (took.get(a.title) ?? 1e9)), // prettier-ignore
  write = (j, end, secs) =>
    appendFileSync(book, `${JSON.stringify({ at: new Date(t0).toISOString(), check: j.title, end, secs })}\n`); // prettier-ignore
const tell = (r) =>
  (r.bad.length ? r.bad : r.out.trim().split("\n").slice(-6))
    .slice(0, 8)
    .map((l) => `     ${l.slice(0, 300)}`)
    .join("\n");
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let j; (j = queue.shift()); ) {
      const r = await run(j, 1);
      if (r.ok) write(j, "right", r.secs);
      else again.push([j, r]);
    }
  })
);
let wrong = 0,
  unsteady = 0;
for (const [j, first] of again) {
  const r = await run(j, 2);
  write(j, r.ok ? "unsteady" : "wrong", first.secs);
  if (r.ok) unsteady++;
  else wrong++;
  console.log(r.ok ? `UNSTEADY  ${j.title}: right by itself, but at first:\n${tell(first)}` : `WRONG  ${j.title}\n${tell(r)}`); // prettier-ignore
}
console.log(`${jobs.length - wrong - unsteady} of ${jobs.length} right at once, ${unsteady} unsteady, ${wrong} wrong; ${Math.round((Date.now() - t0) / 1000)} s`); // prettier-ignore
if (wrong + unsteady) console.log(`all they printed: ${logs}`);
server.close();
process.exit(wrong ? 1 : unsteady ? 3 : 0);
