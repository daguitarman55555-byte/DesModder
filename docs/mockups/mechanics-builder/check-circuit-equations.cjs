// The equations that are written for a circuit, with the numbers of the running engine put in:
// both sides must agree, or a law was left out of what is written.
//   node docs/mockups/mechanics-builder/check-circuit-equations.cjs http://localhost:8766/
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/";
const NAMES = [
  "Four ways to make power",
  "A gate made of transistors",
  "Computer that runs a hoist",
  "Heat, current and magnetism",
  "Levels that work together",
  "A circuit that holds a magnet up",
  "Water in the circuit",
  "Wind that charges a battery",
  "A small computer runs a circuit",
  "A magnet that sorts isotopes",
  "An oscilloscope on a filter",
  "A pendulum cuts a beam",
];
(async () => {
  const b = await puppeteer.launch({ headless: true });
  let ok = 0,
    bad = 0;
  const p = await b.newPage();
  p.on("pageerror", (e) => (bad++, console.log("BAD", e.message)));
  await p.goto(`${base}mechanics-builder/`);
  await p.waitForFunction(() => typeof CircuitEqs !== "undefined");
  for (const name of NAMES) {
    const at = async (name) => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      if (name) loadPreset(name);
      playing = true;
      await wait(name ? 700 : 130);
      playing = false;
      await wait(60);
      const W = CircuitEqs.write(),
        B = ckt.board,
        boardOf = (c) => ckt.at.get(prefix() + c.id),
        syms = [...W.now].sort((a, b) => b[0].length - a[0].length);
      /** LaTeX of the kind that is written there, as a number */
      const val = (t) => {
        for (const [s, v] of syms) t = t.replaceAll(s, `((${v}))`);
        const frac = /\\frac\{([^{}]*)\}\{([^{}]*)\}/;
        while (frac.test(t)) t = t.replace(frac, "(($1)/($2))");
        t = t
          .replace(/\\left|\\right|\\qquad/g, "")
          .replaceAll("\\cdot", "*")
          .replace(/e\^\{([^{}]*)\}/g, "(Math.exp($1))")
          .replace(/\^\{([^{}]*)\}/g, "**($1)")
          .replace(/\)\s*\(/g, ")*(")
          .replace(/(\d)\(/g, "$1*(");
        return eval(t);
      };
      let n = 0;
      const worst = [0, ""],
        take = (off, what) => {
          n++;
          if (!(off <= worst[0])) worst.splice(0, 2, off, what);
        };
      for (const j of W.joints) {
        if (/I_\{x/.test(j.eq)) continue; // a gate's or a chip's current has no law here
        // against the largest current that a part there carries, or that its heat could drive
        const most = [...j.who].map((c) => {
          const q = boardOf(c);
          return Math.max(
            Math.abs(q.S.ic ?? 0),
            q.n.length === 2 ? Math.abs(B.current(q)) : 0,
            q.type === "bar" ? Math.abs(B.seebeck(q)) / q.S.ohm : 0
          );
        });
        take(Math.abs(val(j.eq.slice(0, -2))) / Math.max(1e-5, ...most), j.eq);
      }
      const volts = Math.max(...B.V.map(Math.abs));
      for (const q of W.parts)
        for (const e of q.eqs) {
          // the wheel has turned on since its current was solved
          if (/\\omega/.test(e) || e.includes("t\\right)=")) continue;
          if (e.includes("\\begin")) {
            const [l, r] = e.split("=\\begin{cases}"),
              rows = r.split("\\\\").map((x) => x.split("&")[0]),
              k = q.name.match(/\d+/)[0],
              u = W.now.get(`V_{ov${k}}`),
              d = W.now.get(`V_{DS${k}}`);
            if (d < 0) continue;
            const i = val(l),
              x = val(rows[u <= 0 ? 0 : d < u ? 1 : 2]);
            take(Math.abs(x - i) / Math.max(1e-6, Math.abs(i)), e);
          } else
            for (const one of e.split(",")) {
              const [l, r] = one.split("=").map(val),
                size = one.includes("\\dot{I}") ? volts : 1e-6;
              take(Math.abs(l - r) / Math.max(size, Math.abs(l)), one);
            }
        }
      Side.pick("eq");
      renderPanel();
      return {
        n,
        worst,
        red: document.querySelectorAll("#panel .katex-error").length,
        copied: CircuitEqs.latex(W).length > 20,
      };
    };
    // A current that alternates is next to nothing as it turns round, and what is compared with it looks
    // large then. A law that was left out is wrong at every moment, so a few of them are looked at.
    let r = await p.evaluate(at, name);
    for (let k = 0; k < 4 && !(r.worst[0] < 0.03); k++) {
      const next = await p.evaluate(at, "");
      if (next.worst[0] < r.worst[0]) r = next;
    }
    // a lamp's filament warms after its current is solved, by up to 1% in a step
    const good = r.n > 0 && r.worst[0] < 0.03 && !r.red && r.copied;
    good ? ok++ : bad++;
    console.log(
      good ? "ok " : "BAD",
      `${name}: ${r.n} equations, off by ${Number(r.worst[0]).toExponential(1)} at most`,
      good ? "" : JSON.stringify(r)
    );
  }
  await b.close();
  console.log(`${ok} right, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
