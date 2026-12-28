// Does it behave like real water? Every check in one table, each against an
// experiment or exact theory, with the settings the page itself uses
// (engine.js). Checks run side by side, one process each.
//   node water.cjs [cell=0.01] ['{"option":value}'] [check,check]
//   env GPU=1 to score gpu-flip.js, in a headless browser
//   env FLIP=path/to/another/flip.js to score another solver
const { execFile } = require("child_process");
const path = require("path");
const os = require("os");
const file = path.resolve(process.env.FLIP || path.join(__dirname, "flip.js"));
const { FlipFluid } = require(file);
const PAGE = { cfl: 1, flipRatio: 0.9, transfer: "apic", advect: "grid" };

const tank = (w, height, h) =>
  new FlipFluid({
    width: w + 2 * h,
    height: height + 2 * h,
    h,
    maxParticles: Math.ceil((4 * w * height) / (h * h)) + 1000,
  });
const level = (f, inset = 0) => {
  f.updateParticleDensity();
  const out = [];
  for (let i = 1 + inset; i < f.fNumX - 1 - inset; i++)
    out.push(f.surfaceAt((i + 0.5) * f.h) - f.h);
  return out;
};
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const speeds = (f) => {
  const s = [];
  for (let i = 0; i < f.numParticles; i++)
    s.push(Math.hypot(f.vel[2 * i], f.vel[2 * i + 1]));
  return s.sort((a, b) => a - b);
};
// Kinetic and potential energy per kilogram.
const energy = (f) => {
  let ke = 0,
    pe = 0;
  for (let i = 0; i < f.numParticles; i++) {
    ke += 0.5 * (f.vel[2 * i] ** 2 + f.vel[2 * i + 1] ** 2);
    pe += 9.81 * (f.pos[2 * i + 1] - f.h);
  }
  return [ke / f.numParticles, pe / f.numParticles];
};

// A standing wave in a tank: frequency and damping of its cosine amplitude,
// which a fit reads far below a cell (a surface height does not).
function wave(h, o, L, depth, mode, amp, seconds) {
  const f = tank(L, depth + 4 * amp + 6 * h, h),
    k = (mode * Math.PI) / L;
  f.fill(
    h,
    h,
    h + L,
    h + depth + 2 * amp,
    (x, y) => y < h + depth + amp * Math.cos(k * (x - h))
  );
  const series = [];
  let steps = 0;
  while (f.time < seconds) {
    steps += f.advance(1 / 120, o);
    const y = level(f);
    let a = 0;
    y.forEach((v, i) => (a += v * Math.cos(k * (i + 0.5) * h)));
    series.push([f.time, (2 * a) / y.length]);
  }
  // Fit offset + (a cos wt + b sin wt) e^-dt: the best w and d by search,
  // the rest by least squares. Counting zero crossings fails once the wave
  // has faded into the surface's own roughness.
  const theory = Math.sqrt(9.81 * k * Math.tanh(k * depth));
  let best = { left: Infinity };
  const tryFit = (w, d) => {
    const M = [0, 1, 2].map(() => [0, 0, 0, 0]);
    let yy = 0;
    for (const [t, y] of series) {
      const e = Math.exp(-d * t),
        row = [1, e * Math.cos(w * t), e * Math.sin(w * t)];
      yy += y * y;
      for (let p = 0; p < 3; p++) {
        for (let q = 0; q < 3; q++) M[p][q] += row[p] * row[q];
        M[p][3] += row[p] * y;
      }
    }
    const rhs = M.map((m) => m[3]);
    for (let p = 0; p < 3; p++)
      for (let q = 0; q < 3; q++)
        if (q !== p) {
          const f = M[q][p] / M[p][p];
          for (let c = p; c < 4; c++) M[q][c] -= f * M[p][c];
        }
    let left = yy;
    for (let p = 0; p < 3; p++) left -= (rhs[p] * M[p][3]) / M[p][p];
    if (left < best.left) best = { left, omega: w, delta: d };
  };
  for (let w = 0.7; w < 1.2; w += 0.005)
    for (const d of [0, 0.05, 0.2, 0.5, 1, 2]) tryFit(w * theory, d);
  for (let step = 0.1; step > 1e-4; step *= 0.6) {
    const { omega, delta } = best;
    for (let p = -3; p <= 3; p++)
      for (let q = -3; q <= 3; q++)
        tryFit(omega + p * step * 0.3, delta + q * step);
  }
  return { ...best, theory };
}

const MM = [
  [0.41, 1.11],
  [0.84, 1.22],
  [1.19, 1.44],
  [1.43, 1.67],
  [1.63, 1.89],
  [1.83, 2.11],
  [1.98, 2.33],
  [2.2, 2.56],
  [2.32, 2.78],
  [2.51, 3],
  [2.65, 3.22],
  [2.83, 3.44],
  [2.97, 3.67],
  [3.11, 3.89],
  [3.33, 4.11],
];
// Splashes are chaotic: the mean of four runs, each seeded a hair differently.
const runup = (H, measured) => (h, o) => {
  const tops = [],
    times = [];
  for (let seed = 0; seed < 4; seed++) {
    const f = tank(1.1, 1.2, h);
    f.fill(h, h, h + 0.25, h + H);
    let s = seed + 1;
    for (let i = 0; seed && i < 2 * f.numParticles; i++) {
      s = (s * 16807) % 2147483647;
      f.pos[i] += 0.02 * h * (s / 2147483647 - 0.5);
    }
    let peak = 0,
      up = 0,
      down = 0;
    while (f.time < 1.8) {
      f.advance(1 / 200, o);
      f.updateParticleDensity();
      let top = 0;
      for (let j = f.fNumY - 2; j >= 1 && !top; j--)
        if (
          f.particleDensity[(f.fNumX - 2) * f.fNumY + j] >=
          0.5 * f.restDensity
        )
          top = j * h;
      if (top > peak) peak = top;
      if (!up && top > H) up = f.time;
      if (up && !down && top < H && f.time > up + 0.1) down = f.time;
    }
    tops.push(peak / H);
    times.push(down - up);
  }
  return `${mean(tops).toFixed(2)} H (measured ${measured[0]}; runs ${tops.map((t) => t.toFixed(2)).join(" ")}), above H ${mean(times).toFixed(2)} s (${measured[1]})`;
};
const CHECKS = {
  still(h, o) {
    const f = tank(1, 0.45, h);
    f.fill(h, h, h + 1, h + 0.3);
    const before = mean(level(f));
    f.advance(6, o);
    const y = level(f),
      m = mean(y),
      s = speeds(f);
    return `level ${(1000 * (m - before)).toFixed(1)} mm, rough ${(1000 * Math.sqrt(mean(y.map((v) => (v - m) ** 2)))).toFixed(2)} mm, speed median ${(100 * s[s.length >> 1]).toFixed(2)} p99 ${(100 * s[(0.99 * s.length) | 0]).toFixed(2)} cm/s (all 0)`;
  },
  wave1(h, o) {
    const w = wave(h, o, 0.5, 0.4, 1, 0.02, 8);
    return `omega ${w.omega.toFixed(2)} (${w.theory.toFixed(2)}, measured 7.86), damping ${w.delta.toFixed(3)} /s (measured 0.065 +- 0.015)`;
  },
  wave3(h, o) {
    const w = wave(h, o, 0.5, 0.4, 3, 0.01, 4);
    return `omega ${w.omega.toFixed(2)} (${w.theory.toFixed(2)}), damping ${w.delta.toFixed(3)} /s (under 0.1)`;
  },
  dam(h, o) {
    const a = 0.25,
      f = tank(4.6 * a, 2.4 * a, h),
      band = h + Math.max(a / 10, h),
      z = [];
    f.fill(h, h, h + a, h + 2 * a);
    for (const [T] of MM) {
      f.advance(T / Math.sqrt((2 * 9.81) / a) - f.time, o);
      z.push((f.front(band) - h) / a);
    }
    return `front off by ${(100 * mean(z.map((v, i) => Math.abs(v / MM[i][1] - 1)))).toFixed(1)}% (Martin & Moyce), late speed ${((z[14] - z[6]) / 1.35).toFixed(2)} (1.32)`;
  },
  runup20: runup(0.2, [2.03, 0.6]),
  runup25: runup(0.25, [2.09, 0.68]),
  runup30: runup(0.3, [2.35, 0.8]),
  // Settled after a splash: the level the column's volume gives spread flat.
  splash(h, o) {
    const f = tank(1.2, 1.4, h);
    f.fill(h, h, h + 0.25, h + 0.5);
    const e0 = energy(f),
      E0 = e0[0] + e0[1];
    let rise = 0,
      last = 1;
    while (f.time < 8) {
      f.advance(0.1, o);
      const e = (energy(f)[0] + energy(f)[1]) / E0;
      rise = Math.max(rise, e - last);
      last = e;
    }
    return `settles ${(1000 * (mean(level(f)) - 0.125 / 1.2)).toFixed(1)} mm off its volume (0), biggest energy rise ${(100 * rise).toFixed(2)}% (0)`;
  },
  // A block of water let fall: it must fall at g and keep its shape.
  fall(h, o) {
    const f = tank(0.6, 1.2, h);
    f.fill(h + 0.2, h + 0.9, h + 0.4, h + 1.1);
    const y = () => {
      let s = 0;
      for (let i = 0; i < f.numParticles; i++) s += f.pos[2 * i + 1];
      return s / f.numParticles;
    };
    const y0 = y();
    f.advance(0.35, o);
    return `fell ${(100 * (y0 - y())).toFixed(1)} cm (${(50 * 9.81 * 0.35 ** 2).toFixed(1)})`;
  },
};

// --- end of the checks ---
async function onGpu(name, h, o) {
  const puppeteer = require("puppeteer");
  const browser = await puppeteer.launch({
    headless: true,
    args: ["--enable-gpu", "--use-angle=d3d11"],
    protocolTimeout: 900000,
  });
  const page = await browser.newPage();
  const read = (f) => require("fs").readFileSync(f, "utf8");
  await page.addScriptTag({ content: read(file) });
  await page.addScriptTag({
    content: read(path.join(__dirname, "gpu-flip.js")),
  });
  const checks = read(__filename)
    .split("// --- end of the checks ---")[0]
    .replace(/^const \{? ?(execFile|path|os|file|FlipFluid).*$/gm, "");
  const out = await page.evaluate(
    (checks, name, h, o) => {
      const run = new Function(
        "FlipFluid",
        checks +
          `;return (n, h, o) => {
            let last; const T = FlipFluid.prototype, a = T.advance;
            T.advance = function (...x) { last = this; return a.apply(this, x); };
            const text = CHECKS[n](h, { ...PAGE, ...o });
            T.advance = a;
            return text + ", solve left " + last.residual().toExponential(1);
          }`
      )(GpuFlip);
      return run(name, h, o);
    },
    checks,
    name,
    h,
    o
  );
  await browser.close();
  return out;
}

if (process.argv[2] === "--one" && process.env.GPU) {
  const [, , , name, h, o] = process.argv,
    t = Date.now();
  onGpu(name, +h, JSON.parse(o)).then((out) =>
    console.log(`${out}  [${((Date.now() - t) / 1000).toFixed(0)} s]`)
  );
} else if (process.argv[2] === "--one") {
  const [, , , name, h, o] = process.argv,
    t = Date.now();
  console.log(
    CHECKS[name](+h, { ...PAGE, ...JSON.parse(o) }) +
      `  [${((Date.now() - t) / 1000).toFixed(0)} s]`
  );
} else {
  const h = +(process.argv[2] || 0.01),
    o = process.argv[3] || "{}",
    todo = (process.argv[4] || Object.keys(CHECKS).join(",")).split(",");
  console.log(`cells ${1000 * h} mm ${o}`);
  const next = () => {
    const name = todo.shift();
    if (name)
      execFile(
        process.execPath,
        [__filename, "--one", name, h, o],
        { env: { ...process.env, FLIP: file }, timeout: 900000 },
        (e, out) => {
          console.log(name.padEnd(8), e ? String(e).slice(0, 300) : out.trim());
          next();
        }
      );
  };
  for (
    let i = 0;
    i < Math.min(process.env.GPU ? 4 : 9, os.cpus().length >> 1);
    i++
  )
    next();
}
