/* eslint-disable no-console, @typescript-eslint/no-require-imports */
/**
 * The coverage catalogue (docs/coverage/problems/*.cjs), run end to end in
 * the graphing calculator with the built extension (dist).
 *
 * Each problem is typed as rows, the way a user would. The answer is read
 * from whichever plugin claims the row it asks about (Vector Rows' line, or
 * ODE Fields' exact solution), and then checked numerically against the
 * problem's reference: Desmos evaluates the answer at sample points, and the
 * comparison is made here. A problem counts as covered only when the row
 * gives an exact or symbolic answer AND that answer passes its check, so a
 * wrong answer counts against coverage as much as a missing one.
 *
 *   npm run build && node docs/coverage/coverage-live.cjs [category|id ...]
 *
 * Writes docs/coverage/results.json and docs/coverage/RESULTS.md.
 */
const puppeteer = require("puppeteer");
const path = require("node:path");
const fs = require("node:fs");
const { solve: solveNumerically } = require("./ode-numeric.cjs");

const ROOT = path.join(__dirname, "../..");
const ext = path.join(ROOT, "dist");
const CATEGORIES = [
  "integrals",
  "derivatives",
  "limits",
  "series",
  "odes",
  "pdes",
  "vectors",
  "matrices",
  "benchmark",
];
const PAGES = 4;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function load(filter) {
  const all = [];
  for (const cat of CATEGORIES) {
    const file = path.join(__dirname, "problems", `${cat}.cjs`);
    if (!fs.existsSync(file)) continue;
    for (const p of require(file)) all.push({ ...p, cat });
  }
  if (!filter.length) return all;
  return all.filter((p) => filter.includes(p.cat) || filter.includes(p.id));
}

// ---- in the page ---------------------------------------------------------------

/** What the extension shows for a row: label and answer LaTeX. */
function answerInPage(id) {
  const vr = DSM.enabledPlugins["vector-rows"];
  const line = vr?.lineFor(id);
  if (line && (line.exact !== undefined || line.label)) {
    return {
      from: "vector-rows",
      label: line.label,
      latex: line.exact,
      note: line.note ?? line.error,
    };
  }
  const ode = DSM.enabledPlugins["ode-fields"];
  const exact = ode?.exact?.get?.(id);
  if (exact?.result?.ok)
    return { from: "ode-fields", label: "Exact", latex: exact.result.latex };
  const badge = ode?.badgeFor?.(id);
  if (badge)
    return {
      from: "ode-fields",
      label: badge.label,
      note: exact?.result?.reason ?? badge.text,
    };
  return undefined;
}

/**
 * The answer as a function of `vars`, evaluated at `points` (one array of
 * numbers per point), by Desmos. NaN where it is undefined.
 */
async function evaluateInPage(latex, vars, points) {
  const name = "F_{cov}";
  const args = vars.length ? vars.join(",") : "";
  Calc.setExpression({
    id: "cov-F",
    latex: vars.length ? `${name}\\left(${args}\\right)=${latex}` : `c_{cov}=${latex}`,
    hidden: true,
    secret: true,
  });
  const lists = vars.map(
    (_, k) => `\\left[${points.map((p) => p[k]).join(",")}\\right]`
  );
  // + 0·[…]: an answer free of the letters (∇²f = 0) is still a list.
  const helperLatex = vars.length
    ? `${name}\\left(${lists.join(",")}\\right)+0\\cdot${lists[0]}`
    : `\\left[c_{cov}\\right]`;
  const h = Calc.HelperExpression({ latex: helperLatex });
  const values = await new Promise((resolve) => {
    const done = () => {
      const v = h.listValue;
      if (Array.isArray(v) && v.length) resolve(v);
    };
    h.observe("listValue", done);
    done();
    setTimeout(() => resolve(h.listValue ?? []), 8000);
  });
  h.unobserve?.("listValue");
  window.__covLast = {
    analysis: Calc.expressionAnalysis["cov-F"],
    latex: Calc.getExpressions().find((e) => e.id === "cov-F")?.latex,
    values: h.listValue,
  };
  Calc.removeExpression({ id: "cov-F" });
  const n = vars.length ? points.length : 1;
  return Array.from({ length: n }, (_, i) =>
    typeof values[i] === "number" ? values[i] : NaN
  );
}

// ---- checks, here -----------------------------------------------------------------

/** Splits ⟨a, b, c⟩ or [a, b] at its top-level commas. */
function components(latex) {
  const inner = latex
    .replace(/^\\left\\langle\s*/, "")
    .replace(/\\right\\rangle$/, "")
    .replace(/^\\left\[/, "")
    .replace(/\\right\]$/, "");
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (c === "\\") {
      const m = /^\\(left|right)/.exec(inner.slice(i));
      if (m) depth += m[1] === "left" ? 1 : -1;
    } else if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === "," && depth === 0) {
      parts.push(inner.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(inner.slice(start));
  return parts.map((s) => s.trim());
}

/**
 * ln|u| as Desmos takes it, ln(|u|). The answers print the textbook form,
 * which Desmos refuses as typed input ("Use parentheses").
 */
function lnAbs(latex) {
  // Any named function on bars: arcsec|x| is refused just as ln|x| is.
  const OPEN =
    /\\(?:ln|log|operatorname\{[a-zA-Z]+\}|arc(?:sin|cos|tan|sec|csc|cot))\\left\|/g;
  let out = "";
  let i = 0;
  for (;;) {
    OPEN.lastIndex = i;
    const hit = OPEN.exec(latex);
    if (!hit) return out + latex.slice(i);
    const at = hit.index;
    const name = hit[0].slice(0, -String.raw`\left|`.length);
    out += latex.slice(i, at);
    let depth = 1;
    let j = at + hit[0].length;
    while (j < latex.length && depth) {
      if (latex.startsWith(String.raw`\left`, j)) {
        depth++;
        j += 5;
      } else if (latex.startsWith(String.raw`\right`, j)) {
        depth--;
        if (!depth) break;
        j += 6;
      } else j++;
    }
    const inner = latex.slice(at + hit[0].length, j);
    out += `${name}${String.raw`\left(\left|`}${lnAbs(inner)}${String.raw`\right|\right)`}`;
    i = j + String.raw`\right|`.length;
  }
}

/** The answer's LaTeX, ready to evaluate: no +C, no y =. */
function cleaned(latex) {
  return lnAbs(latex)
    .replace(/\+C$/, "")
    .replace(/\+\\ldots\+C$/, "")
    .replace(/^[a-zA-Z](?:_\{[^}]*\})?(?:\\left\([^)]*\\right\))?=/, "");
}

const close = (a, b, tol) =>
  Number.isFinite(a) &&
  Number.isFinite(b) &&
  Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

/** Points spread over `domain` ([[lo, hi], ...]), deterministic. */
function samples(domain, count = 6) {
  const out = [];
  for (let i = 0; i < count; i++)
    out.push(
      domain.map(([lo, hi], k) => {
        const t = ((i * 0.618034 + k * 0.414214 + 0.1234) % 1) * 0.8 + 0.1;
        return lo + t * (hi - lo);
      })
    );
  return out;
}

/** Where a top-level = splits a relation, or −1. */
function topLevelEquals(latex) {
  let depth = 0;
  for (let i = 0; i < latex.length; i++) {
    if (latex.startsWith("\\left", i)) depth++;
    else if (latex.startsWith("\\right", i)) depth--;
    else if (latex[i] === "{") depth++;
    else if (latex[i] === "}") depth--;
    else if (latex[i] === "=" && depth === 0) return i;
  }
  return -1;
}

/** A check's sample points: listed ones, or spread over its domain. */
function pointsFor(c, vars, range) {
  if (c.points) return c.points;
  if (!vars.length) return [[]];
  return samples(c.domain ?? vars.map(() => range));
}

/** Desmos's own complaint about the answer, when it gave no number. */
async function whyNull(page, v) {
  if (Number.isFinite(v)) return "";
  const said = await page.evaluate(
    () => window.__covLast?.analysis?.errorMessage ?? ""
  );
  return said ? ` (Desmos: ${said})` : "";
}

async function verify(page, p, answer) {
  const c = p.check;
  const latex = cleaned(answer.latex ?? "");
  if (!latex) return { ok: false, why: "no answer" };
  const at = (lx, vars, pts) => page.evaluate(evaluateInPage, lx, vars, pts);
  const tol = c.tol ?? 1e-6;
  switch (c.kind) {
    case "const": {
      const [v] = await at(latex, [], []);
      return close(v, c.value, tol)
        ? { ok: true }
        : {
            ok: false,
            why: `value ${v}, expected ${c.value}${await whyNull(page, v)}`,
          };
    }
    case "fn": {
      const vars = c.vars ?? ["x"];
      const pts = pointsFor(c, vars, [0.3, 2.7]);
      const got = await at(latex, vars, pts);
      for (let i = 0; i < pts.length; i++) {
        const want = c.ref(...pts[i]);
        if (!close(got[i], want, tol))
          return { ok: false, why: `at ${pts[i]}: ${got[i]}, expected ${want}` };
      }
      return { ok: true };
    }
    case "anti": {
      // F′ = f, by a central difference of Desmos's values.
      const pts = samples([c.domain ?? [0.3, 2.7]]);
      const h = 1e-4;
      const all = pts.flatMap(([x]) => [[x + h], [x - h]]);
      const got = await at(latex, ["x"], all);
      for (let i = 0; i < pts.length; i++) {
        const d = (got[2 * i] - got[2 * i + 1]) / (2 * h);
        const want = c.f(pts[i][0]);
        if (!close(d, want, c.tol ?? 1e-5))
          return { ok: false, why: `F′(${pts[i][0]}) = ${d}, f = ${want}; ${JSON.stringify(await page.evaluate(() => window.__covLast)).slice(0, 400)}` };
      }
      return { ok: true };
    }
    case "vec": {
      const vars = c.vars ?? ["x", "y", "z"];
      const parts = components(latex);
      const pts = pointsFor(c, vars, [0.3, 2.1]);
      const want = pts.map((pt) => c.ref(...pt));
      if (parts.length !== want[0].length)
        return { ok: false, why: `${parts.length} components` };
      for (let k = 0; k < parts.length; k++) {
        const got = await at(parts[k], vars, pts);
        for (let i = 0; i < pts.length; i++)
          if (!close(got[i], want[i][k], tol))
            return { ok: false, why: `component ${k + 1} at ${pts[i]}` };
      }
      return { ok: true };
    }
    case "list": {
      // A list or matrix of constants, compared entry by entry, in order
      // or (sorted: true) as a set.
      const parts = components(latex.replace(/\\begin\{bmatrix\}|\\end\{bmatrix\}/g, "").replace(/\\\\|&/g, ","));
      if (c.vars) {
        // Entries that depend on letters: each at the sample points.
        const pts = pointsFor(c, c.vars, [0.3, 2.1]);
        const want = pts.map((pt) => c.ref(...pt));
        if (parts.length !== want[0].length)
          return { ok: false, why: `${parts.length} entries, expected ${want[0].length}` };
        for (let k = 0; k < parts.length; k++) {
          const got = await at(parts[k], c.vars, pts);
          for (let i = 0; i < pts.length; i++)
            if (!close(got[i], want[i][k], tol))
              return { ok: false, why: `entry ${k + 1} at ${pts[i]}: ${got[i]}` };
        }
        return { ok: true };
      }
      const got = [];
      for (const part of parts) got.push((await at(part, [], []))[0]);
      const want = [...c.value];
      if (c.sorted) {
        got.sort((a, b) => a - b);
        want.sort((a, b) => a - b);
      }
      if (got.length !== want.length)
        return { ok: false, why: `${got.length} entries, expected ${want.length}` };
      for (let i = 0; i < want.length; i++)
        if (!close(got[i], want[i], tol))
          return { ok: false, why: `entry ${i + 1}: ${got[i]}, expected ${want[i]}` };
      return { ok: true };
    }
    case "ode": {
      const [lo, hi] = c.domain ?? [0.1, 1.5];
      const eq = topLevelEquals(latex);
      if (eq >= 0) {
        // A relation G(x, y) = H(x, y): it must hold along the solution,
        // which is found here numerically from the same data.
        const y = solveNumerically(c);
        const xs = samples([[lo, hi]]).map(([x]) => x);
        const g = `\\left(${latex.slice(0, eq)}\\right)-\\left(${latex.slice(eq + 1)}\\right)`;
        const got = await at(g, ["x", "y"], xs.map((x) => [x, y(x)]));
        for (let i = 0; i < xs.length; i++)
          if (!(Math.abs(got[i]) <= 1e-5 * Math.max(1, Math.abs(y(xs[i])))))
            return { ok: false, why: `the relation is off by ${got[i]} at x = ${xs[i]}` };
        return { ok: true };
      }
      // The residual of the ODE and the initial values, by differences.
      const xs = samples([[lo, hi]]).map(([x]) => x);
      const h = 1e-3;
      const pts = xs.flatMap((x) => [[x - h], [x], [x + h]]);
      const got = await at(latex, ["x"], pts);
      for (let i = 0; i < xs.length; i++) {
        const [ym, y, yp] = got.slice(3 * i, 3 * i + 3);
        const d1 = (yp - ym) / (2 * h);
        const d2 = (yp - 2 * y + ym) / (h * h);
        const r = c.residual(xs[i], y, d1, d2);
        if (!(Math.abs(r) <= (c.tol ?? 1e-3) * Math.max(1, Math.abs(y))))
          return { ok: false, why: `residual ${r} at x = ${xs[i]}` };
      }
      for (const [x0, y0, order = 0] of c.initial ?? []) {
        const [ym, y, yp] = await at(latex, ["x"], [[x0 - h], [x0], [x0 + h]]);
        const v = order === 0 ? y : order === 1 ? (yp - ym) / (2 * h) : (yp - 2 * y + ym) / (h * h);
        if (!close(v, y0, 1e-3))
          return { ok: false, why: `y${"'".repeat(order)}(${x0}) = ${v}, expected ${y0}` };
      }
      return { ok: true };
    }
    case "pde": {
      // u(x, t): the residual by differences, and the data at t = t₀.
      const pts = samples(c.domain ?? [[0.2, 2.2], [0.1, 1.1]]);
      const h = 1e-3;
      const stencil = [];
      for (const [x, t] of pts)
        stencil.push(
          [x, t], [x + h, t], [x - h, t], [x, t + h], [x, t - h],
          [x + h, t + h], [x - h, t - h], [x + h, t - h], [x - h, t + h]
        );
      const u = await at(latex, c.vars ?? ["x", "t"], stencil);
      for (let i = 0; i < pts.length; i++) {
        const [u0, uxp, uxm, utp, utm, upp, umm, upm, ump] = u.slice(9 * i, 9 * i + 9);
        const d = {
          u: u0,
          ux: (uxp - uxm) / (2 * h),
          ut: (utp - utm) / (2 * h),
          uxx: (uxp - 2 * u0 + uxm) / (h * h),
          utt: (utp - 2 * u0 + utm) / (h * h),
          uxt: (upp - upm - ump + umm) / (4 * h * h),
        };
        const r = c.residual(pts[i][0], pts[i][1], d);
        if (!(Math.abs(r) <= (c.tol ?? 2e-3) * Math.max(1, Math.abs(u0))))
          return { ok: false, why: `residual ${r} at ${pts[i]}` };
      }
      if (c.data) {
        const xs = samples([[0.2, 2.2]]).map(([x]) => [x, c.t0 ?? 0]);
        const got = await at(latex, c.vars ?? ["x", "t"], xs);
        for (let i = 0; i < xs.length; i++)
          if (!close(got[i], c.data(xs[i][0]), 1e-4))
            return { ok: false, why: `u(${xs[i][0]}, ${c.t0 ?? 0}) = ${got[i]}` };
      }
      return { ok: true };
    }
    default:
      return { ok: false, why: `unknown check ${c.kind}` };
  }
}

// What counts as an answer: anything but these. Vector rows label their
// line "Vector" or "Vector expression" and carry the worked answer.
const NOT_ANSWERS = new Set(["Numerical", "Series", "Not yet", "No limit", "One side", "Undecided", "Error", "Solving…"]);
// A vector line that only restates the row, in the plugin's own names
// (r_{vec}′(t)), has not worked anything out.
const answered = (a) =>
  Boolean(a?.latex) && !NOT_ANSWERS.has(a.label) && !/_\{vec\}/.test(a.latex);

async function runOne(page, p) {
  await page.evaluate((rows) => {
    Calc.setBlank();
    Calc.setExpressions(rows.map((latex, i) => ({ id: `p${i}`, latex })));
  }, p.rows);
  const target = `p${p.target ?? p.rows.length - 1}`;
  let answer;
  const until = Date.now() + (p.wait ?? 6000);
  // Settled: an exact or symbolic answer, or the same answer twice in a row.
  let last = "";
  while (Date.now() < until) {
    await wait(400);
    answer = await page.evaluate(answerInPage, target);
    const key = JSON.stringify(answer ?? null);
    if (answered(answer)) break;
    if (answer && key === last && answer.label !== "Solving…" && Date.now() > until - 3000) break;
    last = key;
  }
  if (!answer) return { status: "unread", why: "no plugin claimed the row" };
  if (!answered(answer))
    return { status: "missing", label: answer.label, why: answer.note ?? "" };
  // The row itself goes before the check: while it is in the graph the
  // plugin works it out again on every change, and the check's helper rows
  // wait behind that. The special functions' definitions are the plugin's,
  // not rows, and go with it: an answer naming one (ζ, Li₂, Γ, ψ, γ) keeps
  // its row.
  const special =
    /\\zeta|\\Gamma|\\psi|\\gamma|G_\{c\}|W_\{0\}|E_\{ML\}|\\operatorname\{(?:Li|Ti|Ei|Si|Ci|Shi|Chi|li|erf|erfi|erfc|Beta|BesselJ|BesselI|FresnelS|FresnelC|EllipticK)\}/.test(
      answer.latex ?? ""
    );
  if (!special)
    await page.evaluate((id) => Calc.removeExpression({ id }), target);
  await wait(300);
  let result;
  try {
    result = await verify(page, p, answer);
  } catch (error) {
    result = { ok: false, why: String(error) };
  }
  return {
    status: result.ok ? "covered" : "wrong",
    label: answer.label,
    latex: answer.latex,
    why: result.why,
  };
}

(async () => {
  const filter = process.argv.slice(2);
  const problems = load(filter);
  console.log(`${problems.length} problems`);
  // One browser per worker: Desmos evaluates on animation frames, and a
  // tab that is not in front gets none, so pages sharing a browser stall.
  const browsers = [];
  /** A page with the extension and both plugins, on /calculator or /3d. */
  async function open(where) {
    const browser = await puppeteer.launch({
      headless: "new",
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    browsers.push(browser);
    const [page] = await browser.pages();
    // COVERAGE_CONSOLE=1 relays the page's console, for debugging one row.
    if (process.env.COVERAGE_CONSOLE)
      page.on("console", (m) => console.log("[page]", m.text().slice(0, 400)));
    await page.setViewport({ width: 1200, height: 800 });
    await page.goto(`https://www.desmos.com/${where}`);
    await page.waitForSelector(".dsm-pillbox-and-popover", { timeout: 90000 });
    await page.evaluate(() => {
      DSM.enablePlugin("vector-rows");
      DSM.enablePlugin("ode-fields");
    });
    await page.waitForFunction(() => DSM.enabledPlugins["vector-rows"]);
    return page;
  }
  // Problems in space go to a 3D calculator; the rest share the 2D ones.
  const queues = {
    calculator: problems.filter((p) => !p.space),
    "3d": problems.filter((p) => p.space),
  };
  const workers = [];
  for (let k = 0; k < Math.min(PAGES, queues.calculator.length); k++)
    workers.push(["calculator", await open("calculator")]);
  if (queues["3d"].length) workers.push(["3d", await open("3d")]);
  const results = {};
  await Promise.all(
    workers.map(async ([where, page]) => {
      const queue = queues[where];
      while (queue.length) {
        const p = queue.shift();
        let r;
        try {
          r = await runOne(page, p);
        } catch (error) {
          r = { status: "error", why: String(error) };
        }
        results[p.id] = { cat: p.cat, case: p.case, ...r };
        console.log(r.status.padEnd(8), p.id.padEnd(10), p.case, r.why ? `— ${String(r.why).slice(0, 120)}` : "");
      }
    })
  );
  await Promise.all(browsers.map((b) => b.close()));

  // Merge with earlier runs, so one category can be rerun alone.
  const file = path.join(__dirname, "results.json");
  const before = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const merged = { ...before, ...results };
  fs.writeFileSync(file, JSON.stringify(merged, null, 2) + "\n");

  const all = load([]);
  const lines = [
    "# Coverage: 400 problems",
    "",
    "Generated by `node docs/coverage/coverage-live.cjs`. Covered means the row gives an exact or symbolic answer that passes its numerical check.",
    "",
    "| Category | Covered | Wrong | Missing | Not read |",
    "|---|---|---|---|---|",
  ];
  for (const cat of CATEGORIES) {
    const ps = all.filter((p) => p.cat === cat);
    if (!ps.length) continue;
    const count = (s) => ps.filter((p) => merged[p.id]?.status === s).length;
    lines.push(
      `| ${cat} | ${count("covered")}/${ps.length} | ${count("wrong")} | ${count("missing")} | ${count("unread") + count("error")} |`
    );
  }
  lines.push("", "## Problems", "");
  for (const cat of CATEGORIES) {
    const ps = all.filter((p) => p.cat === cat);
    if (!ps.length) continue;
    lines.push(`### ${cat}`, "", "| Id | Case | Status | Detail |", "|---|---|---|---|");
    for (const p of ps) {
      const r = merged[p.id];
      const detail = String(r?.why ?? r?.label ?? "").replace(/\|/g, "\\|").slice(0, 100);
      lines.push(`| ${p.id} | ${p.case} | ${r?.status ?? "not run"} | ${detail} |`);
    }
    lines.push("");
  }
  fs.writeFileSync(path.join(__dirname, "RESULTS.md"), lines.join("\n"));
  const covered = Object.values(results).filter((r) => r.status === "covered").length;
  console.log(`\n${covered}/${problems.length} covered in this run.`);
})();
