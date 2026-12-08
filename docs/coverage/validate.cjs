/* eslint-disable no-console, @typescript-eslint/no-require-imports */
/**
 * Checks the catalogue's own references, without the extension, so a
 * problem never fails the extension because its expected answer is wrong.
 *
 *   node docs/coverage/validate.cjs          JS checks (limits, series,
 *                                            derivatives, PDEs, catalogue shape)
 *   node docs/coverage/validate.cjs --desmos the same, plus Desmos's own
 *                                            numerics for definite integrals
 *                                            and d/dx rows (needs a browser)
 */
const path = require("node:path");
const fs = require("node:fs");

const CATEGORIES = ["integrals", "derivatives", "limits", "series", "odes", "pdes", "vectors", "matrices", "benchmark"];
const all = [];
for (const cat of CATEGORIES) {
  const file = path.join(__dirname, "problems", `${cat}.cjs`);
  for (const p of require(file)) all.push({ ...p, cat });
}

let failures = 0;
const fail = (p, why) => {
  failures++;
  console.log("FAIL", p.id, p.case, "—", why);
};
const close = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ---- shape ------------------------------------------------------------------------
const ids = new Set();
const cases = new Set();
for (const p of all) {
  if (ids.has(p.id)) fail(p, "duplicate id");
  ids.add(p.id);
  if (cases.has(p.case)) fail(p, "duplicate case title");
  cases.add(p.case);
  if (!p.rows?.length || !p.check?.kind) fail(p, "no rows or check");
}
for (const cat of CATEGORIES) {
  const n = all.filter((p) => p.cat === cat).length;
  if (cat !== "benchmark" && n !== 50) console.log("FAIL", cat, `has ${n} problems, not 50`), failures++;
}

// ---- derivatives: ref against a difference quotient of f ---------------------------
for (const p of all.filter((q) => q.f && q.cat === "derivatives")) {
  const [lo, hi] = p.check.domain?.[0] ?? [0.3, 2.7];
  for (let i = 0; i < 7; i++) {
    const x = lo + ((i + 0.37) / 7) * (hi - lo);
    const h = 1e-5;
    const numeric = (p.f(x + h) - p.f(x - h)) / (2 * h);
    if (!close(numeric, p.check.ref(x), 1e-5)) {
      fail(p, `f′(${x.toFixed(3)}) ≈ ${numeric}, ref ${p.check.ref(x)}`);
      break;
    }
  }
}

// ---- limits: approach the point ----------------------------------------------------------
for (const p of all.filter((q) => q.f && q.cat === "limits")) {
  const want = p.check.value;
  const near =
    p.at === Infinity ? [1e3, 1e4, 1e5] : p.at === -Infinity ? [-1e3, -1e4, -1e5] : [1e-2, 1e-3, 1e-4].map((d) => p.at + (p.side ?? 1) * d);
  const values = near.map(p.f);
  // Cancellation spoils the nearest point for high-order forms: any of the
  // three agreeing is enough.
  if (!values.some((v) => close(v, want, 2e-3))) fail(p, `f near ${p.at} = ${values.join(", ")}, ref ${want}`);
}

// ---- series: partial sums, accelerated for alternating ones ---------------------------
for (const p of all.filter((q) => q.term)) {
  let s = 0;
  const N = 200000;
  let prev = 0;
  for (let n = p.from; n < p.from + N; n++) {
    prev = s;
    s += p.term(n);
  }
  // The average of the last two partial sums settles alternating series.
  const est = (s + prev) / 2;
  if (!close(est, p.check.value, 2e-4)) fail(p, `partial sum ${est}, ref ${p.check.value}`);
}
for (const p of all.filter((q) => q.cat === "series" && q.check.kind === "fn" && q.check.points)) {
  // Finite closed forms: the sum itself.
  const body = {
    "ser-45": (n) => { let s = 0; for (let k = 1; k <= n; k++) s += k ** 3; return s; },
    "ser-46": (n) => { const f = (m) => (m <= 1 ? 1 : m * f(m - 1)); let s = 0; for (let k = 0; k <= n; k++) s += (f(n) / (f(k) * f(n - k))) ** 2; return s; },
    "ser-47": (n) => { let s = 0; for (let k = 1; k <= n; k++) s += 1 / (k * (k + 1)); return s; },
    "ser-48": (n, r) => { let s = 0; for (let k = 0; k <= n; k++) s += r ** k; return s; },
  }[p.id];
  for (const pt of p.check.points) if (!close(body(...pt), p.check.ref(...pt), 1e-9)) fail(p, `at ${pt}`);
}

// ---- PDEs: the known solution satisfies the equation and the data -----------------
for (const p of all.filter((q) => q.check.kind === "pde")) {
  const c = p.check;
  const u = c.exact;
  const dom = c.domain ?? [[0.2, 2.2], [0.1, 1.1]];
  const h = 1e-4;
  for (let i = 0; i < 6; i++) {
    const x = dom[0][0] + ((i * 0.618 + 0.1) % 1) * (dom[0][1] - dom[0][0]);
    const t = dom[1][0] + ((i * 0.414 + 0.3) % 1) * (dom[1][1] - dom[1][0]);
    const d = {
      u: u(x, t),
      ux: (u(x + h, t) - u(x - h, t)) / (2 * h),
      ut: (u(x, t + h) - u(x, t - h)) / (2 * h),
      uxx: (u(x + h, t) - 2 * u(x, t) + u(x - h, t)) / (h * h),
      utt: (u(x, t + h) - 2 * u(x, t) + u(x, t - h)) / (h * h),
      uxt: (u(x + h, t + h) - u(x + h, t - h) - u(x - h, t + h) + u(x - h, t - h)) / (4 * h * h),
    };
    const r = c.residual(x, t, d);
    if (!(Math.abs(r) < 1e-3 * Math.max(1, Math.abs(d.u)))) {
      fail(p, `residual ${r} at (${x.toFixed(2)}, ${t.toFixed(2)})`);
      break;
    }
  }
  const t0 = c.t0 ?? 0;
  for (const x of [0.3, 0.9, 1.7])
    if (!close(u(x, t0), c.data(x), 1e-9)) fail(p, `data at x = ${x}: ${u(x, t0)} vs ${c.data(x)}`);
}

// ---- ODEs: the data is consistent with a solution (RK4 from the first datum) -------
for (const p of all.filter((q) => q.check.kind === "ode")) {
  const c = p.check;
  const second = c.initial.some(([, , order]) => order === 1) || c.initial.length > 1;
  // Only first-order explicit problems and y″ = g(x, y, y′) problems that
  // solve for the top derivative are integrated here: the residual must be
  // linear in it.
  const top = (x, y, yp) => {
    // Solve residual(x, y, yp, q) = 0 for q (second order) or yp (first).
    const r0 = c.residual(x, y, yp, 0);
    const r1 = c.residual(x, y, yp, 1);
    return -r0 / (r1 - r0);
  };
  if (!second) {
    // First order: solve the residual for y′ by the secant on p.
    const slope = (x, y) => {
      let a = 0, b = 1;
      let fa = c.residual(x, y, a), fb = c.residual(x, y, b);
      for (let k = 0; k < 60 && Math.abs(fb) > 1e-13; k++) {
        const m = b - (fb * (b - a)) / (fb - fa);
        [a, fa] = [b, fb];
        b = m;
        fb = c.residual(x, y, b);
      }
      return b;
    };
    const [x0, y0] = c.initial[0];
    const [lo, hi] = c.domain ?? [0.1, 1.5];
    const end = Math.abs(hi - x0) > Math.abs(lo - x0) ? hi : lo;
    let x = x0, y = y0;
    const n = 400, h = (end - x0) / n;
    for (let i = 0; i < n; i++) {
      const k1 = slope(x, y), k2 = slope(x + h / 2, y + (h * k1) / 2), k3 = slope(x + h / 2, y + (h * k2) / 2), k4 = slope(x + h, y + h * k3);
      y += (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6;
      x += h;
    }
    if (!Number.isFinite(y)) fail(p, `no solution across the domain (y(${end}) = ${y})`);
  } else {
    const [[x0, y0], second0] = c.initial;
    if (second0[0] !== x0 || second0[2] !== 1) continue; // a boundary problem
    const [lo, hi] = c.domain ?? [0.1, 1.5];
    const end = Math.abs(hi - x0) > Math.abs(lo - x0) ? hi : lo;
    let x = x0, y = y0, v = second0[1];
    const n = 800, h = (end - x0) / n;
    for (let i = 0; i < n; i++) {
      const f = (X, Y, V) => [V, top(X, Y, V)];
      const k1 = f(x, y, v), k2 = f(x + h / 2, y + (h * k1[0]) / 2, v + (h * k1[1]) / 2);
      const k3 = f(x + h / 2, y + (h * k2[0]) / 2, v + (h * k2[1]) / 2), k4 = f(x + h, y + h * k3[0], v + h * k3[1]);
      y += (h * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0])) / 6;
      v += (h * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])) / 6;
      x += h;
    }
    if (!Number.isFinite(y)) fail(p, `no solution across the domain (y(${end}) = ${y})`);
  }
}

// ---- Desmos: definite integrals and d/dx rows, by Desmos's own numerics ------------
async function viaDesmos() {
  const puppeteer = require("puppeteer");
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.goto("https://www.desmos.com/calculator");
  await page.waitForFunction(() => window.Calc, { timeout: 90000 });
  const evaluate = (rows, latex) =>
    page.evaluate(
      (rows, latex) =>
        new Promise((resolve) => {
          Calc.setBlank();
          Calc.setExpressions(rows.map((l, i) => ({ id: `v${i}`, latex: l })));
          const h = Calc.HelperExpression({ latex });
          const done = () => Array.isArray(h.listValue) && resolve(h.listValue);
          h.observe("listValue", done);
          setTimeout(() => resolve(h.listValue ?? null), 4000);
        }),
      rows,
      latex
    );
  for (const p of all.filter((q) => q.cat === "integrals" && q.check.kind === "const" && !q.oscillatory)) {
    // (Desmos cannot sum an oscillating tail; those are textbook values.)
    const [v] = (await evaluate([], `\\left[${p.rows[0]}\\right]`)) ?? [];
    if (!close(v, p.check.value, 1e-5)) fail(p, `Desmos gives ${v}, ref ${p.check.value}`);
  }
  for (const p of all.filter((q) => q.cat === "derivatives" && q.check.kind === "fn" && !q.check.vars && /^\\frac\{d\}\{dx\}/.test(q.rows[0]))) {
    const [lo, hi] = p.check.domain?.[0] ?? [0.3, 2.7];
    const xs = [0.21, 0.47, 0.73].map((t) => lo + t * (hi - lo));
    const got = await evaluate([L(`F\\left(x\\right)=${p.rows[0]}`)], `F\\left(\\left[${xs.join(",")}\\right]\\right)`);
    xs.forEach((x, i) => {
      if (!close(got?.[i], p.check.ref(x), 1e-5)) fail(p, `Desmos d/dx at ${x.toFixed(3)} = ${got?.[i]}, ref ${p.check.ref(x)}`);
    });
  }
  await browser.close();
}
const L = (s) => s;

(async () => {
  if (process.argv.includes("--desmos")) await viaDesmos();
  console.log(failures ? `${failures} problems with a bad reference` : `All ${all.length} references check.`);
  process.exit(failures ? 1 : 0);
})();
