// Nothing on the exam's cart ever goes through anything else, or through the bowl.
//   node docs/mockups/mechanics-builder/check-clear.mjs [seconds]
// Opens the page itself, so it measures what is drawn: Rig.solids() gives each solid piece as a
// path with a thickness, and the room between every two of them is measured 50 times a second.
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import puppeteer from "puppeteer";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."),
  kinds = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
  };
const server = http
  .createServer((req, res) => {
    let f = path.join(root, decodeURIComponent(req.url.split("?")[0]));
    if (f.endsWith(path.sep)) f = path.join(f, "index.html");
    if (!f.startsWith(root) || !fs.existsSync(f))
      return res.writeHead(404).end();
    res.setHeader(
      "content-type",
      kinds[path.extname(f)] ?? "application/octet-stream"
    );
    fs.createReadStream(f).pipe(res);
  })
  .listen(0);
const browser = await puppeteer.launch({ headless: true }),
  page = await browser.newPage(),
  T = +(process.argv[2] ?? 40);
page.on("pageerror", (e) => console.log("page error:", e.message));
await page.goto(`http://localhost:${server.address().port}/mechanics-builder/`);
await page.waitForFunction(
  "typeof sys !== 'undefined' && !!sys && typeof Rig !== 'undefined'"
);
const said = await page.evaluate((T) => {
  loadPreset("Cart in a bowl (final exam)");
  playing = false;
  const cart = parts.find((p) => p.type === "cart"),
    worst = new Map(),
    { cx, cy, Rb } = cart.props;
  const near = (p, a, b) => {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      L = x * x + y * y,
      s = L
        ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / L))
        : 0;
    return Math.hypot(p[0] - a[0] - s * x, p[1] - a[1] - s * y);
  };
  const side = (a, b, c) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const gap = ([a, b], [c, d]) =>
    side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
      ? 0
      : Math.min(near(a, c, d), near(b, c, d), near(c, a, b), near(d, a, b));
  const edges = ({ path: L, closed }) =>
    L.length === 1
      ? [[L[0], L[0]]]
      : L.slice(1)
          .map((p, i) => [L[i], p])
          .concat(closed ? [[L.at(-1), L[0]]] : []);
  const note = (k, d) => {
    const o = worst.get(k);
    if (!o || d < o.d) worst.set(k, { d, t });
  };
  const step = 0.02;
  // the page's own steps, without waiting for its clock
  const advance = (span) => {
    const n = Math.ceil(span * stepRate);
    for (let i = 0; i < n; i++) P.rk4(q, w, span / n);
    for (const p of parts)
      if (
        p.props.every > 0 &&
        Math.floor((t + span) / p.props.every) > Math.floor(t / p.props.every)
      )
        fireRecoil(p);
    t += span;
    tankSteps(span);
    stepWater(span);
  };
  while (t < T) {
    advance(step);
    const S = Rig.solids(cart).map((s) => ({ ...s, e: edges(s) }));
    for (let i = 0; i < S.length; i++) {
      const a = S[i];
      for (const p of a.path) {
        const d = Rb - a.r - Math.hypot(p[0] - cx, p[1] - cy);
        note(
          `${a.name} – bowl`,
          a.name.startsWith("wheel")
            ? Math.min(0.03, Math.abs(d) < 1e-6 ? 0.03 : -Math.abs(d))
            : d
        );
      }
      for (let j = 0; j < i; j++) {
        const b = S[j];
        if (a.on === b.name || b.on === a.name) continue;
        let d = Infinity;
        for (const x of a.e) for (const y of b.e) d = Math.min(d, gap(x, y));
        note(`${b.name} – ${a.name}`, d - a.r - b.r);
      }
    }
  }
  return {
    names: Object.fromEntries(
      parts.map((p) => [p.id, `${p.type} ${sys.number.get(p.id) ?? ""}`])
    ),
    list: [...worst].map(([k, v]) => [k, v.d, v.t]).sort((a, b) => a[1] - b[1]),
  };
}, T);
await browser.close();
server.close();
const call = (k) => k.replace(/\bp\d+\b/g, (id) => said.names[id] ?? id);
let bad = 0;
for (const [k, d] of said.list) if (d < 0.02) bad++;
for (const [k, d, t] of said.list.slice(0, Math.max(12, bad)))
  console.log(
    `${d < 0.02 ? "BAD" : "ok "} ${call(k)}: ${(100 * d).toFixed(1)} cm at ${t.toFixed(2)} s`
  );
console.log(
  `${said.list.length - bad} pairs keep apart over ${T} s, ${bad} do not`
);
process.exit(bad ? 1 : 0);
