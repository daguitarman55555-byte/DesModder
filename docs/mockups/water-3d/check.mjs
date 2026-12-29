// The solver's numbers, without a picture: node check.mjs [rest|dam|slosh|ball|cost ...]
import puppeteer from "../../../node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js";
import { readFileSync } from "fs";
import { createServer } from "http";

const here = new URL("../../../src/plugins/fluids/tank/", import.meta.url);
const server = createServer((q, r) => {
  const name = q.url.slice(1).replace(/\?.*/, "");
  if (!name)
    return r.setHeader("content-type", "text/html").end("<!doctype html>");
  try {
    const body = readFileSync(new URL(name, here));
    r.setHeader(
      "content-type",
      name.endsWith(".js") ? "text/javascript" : "text/html"
    ).end(body);
  } catch {
    r.writeHead(404).end();
  }
}).listen(0);
const origin = `http://localhost:${server.address().port}/`;
const browser = await puppeteer.launch({
  headless: true,
  args: ["--enable-gpu"],
  protocolTimeout: 300000,
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 900)));
page.on(
  "console",
  (m) => /err|warn/.test(m.type()) && console.log(m.text().slice(0, 900))
);
await page.goto(origin);
await page.evaluate(
  async (tweak) => {
    const { Water3D } = await import("/solver.js");
    window.solidOf = (await import("/equation.js")).solidOf;
    const adapter = await navigator.gpu.requestAdapter({
      powerPreference: "high-performance",
    });
    const device = await adapter.requestDevice({
      requiredFeatures: ["timestamp-query"],
      requiredLimits: { maxStorageBuffersPerShaderStage: 8 },
    });
    device.addEventListener("uncapturederror", (e) =>
      console.error(e.error.message)
    );
    window.tweak = tweak;
    window.make = async (options) =>
      Object.assign(await Water3D.create(device, options), tweak);
    window.advance = async (w, steps) => {
      for (let k = 0; k < steps; k += 4) {
        device.queue.submit([w.step(4).finish()]);
        if (k % 64 === 0) await device.queue.onSubmittedWorkDone();
      }
      await device.queue.onSubmittedWorkDone();
    };
    // What is asked of the water: its energy, how full it is, how level.
    window.look = async (w) => {
      const p = await w.read(1);
      const c = await w.read(6);
      const f = await w.read(5);
      const v = await w.read(3);
      const [nx, ny, nz] = w.size;
      const h = w.cell;
      const n = w.count;
      let kinetic = 0,
        height = 0,
        fastest = 0,
        bad = 0,
        front = 0;
      const columns = new Float32Array(nx);
      for (let i = 0; i < n; i++) {
        const o = 20 * i;
        const s = p[o + 4] ** 2 + p[o + 5] ** 2 + p[o + 6] ** 2;
        if (!(s >= 0)) {
          bad++;
          continue;
        }
        kinetic += s / 2;
        height += p[o + 1];
        fastest = Math.max(fastest, s);

        columns[Math.min(nx - 1, Math.floor(p[o] / h))]++;
      }
      // The front: the last column at least half a cell deep.
      columns.forEach((q, i) => {
        if (q / 8 / nz > 0.5) front = (i + 1) * h;
      });
      let volume = 0,
        worst = 0,
        total = 0,
        cells = 0;
      const id = (x, y, z) => x + (nx + 1) * (y + (ny + 1) * z);
      for (let z = 0; z < nz; z++)
        for (let y = 0; y < ny; y++)
          for (let x = 0; x < nx; x++) {
            const i = id(x, y, z);
            if (c[4 * i + 2] < 0.5) continue;
            cells++;
            volume += Math.min(1, c[4 * i + 1]);
            if (f[4 * i + 3] === 0) continue;
            let d = 0;
            const to = [
              [1, 0, 0],
              [0, 1, 0],
              [0, 0, 1],
            ];
            for (let a = 0; a < 3; a++)
              d +=
                v[4 * id(x + to[a][0], y + to[a][1], z + to[a][2]) + a] -
                v[4 * i + a];
            if (w.ball[3]) continue;
            worst = Math.max(worst, Math.abs(d));
            total += Math.abs(d);
          }
      return {
        t: +w.time.toFixed(3),
        kinetic: +(kinetic / n).toExponential(2),
        height: +(height / n).toFixed(5),
        fastest: +Math.sqrt(fastest).toFixed(3),
        front: +front.toFixed(3),
        bad,
        full: +((volume * 8) / n).toFixed(4),
        divergence: `${(total / cells / h).toFixed(3)} mean, ${(worst / h).toFixed(1)} worst, a second`,
        columns: [...columns].map((q) => +((q / 8 / nz) * h).toFixed(4)),
      };
    };
  },
  JSON.parse(process.env.TWEAK ?? "{}")
);

const H = 1 / 64;
const jobs = {
  // Still water stays still and full.
  async rest() {
    return page.evaluate(async (h) => {
      const w = await make({
        size: [48, 40, 32],
        cell: h,
        fill: (x, y) => y < 16.5 * h,
      });
      const rows = [];
      for (const s of [60, 420, 1920]) {
        await advance(w, s);
        rows.push(await look(w));
      }
      return rows.map(({ columns, ...r }) => ({
        ...r,
        tilt: +(Math.max(...columns) - Math.min(...columns)).toFixed(4),
      }));
    }, H);
  },
  // Martin and Moyce 1952: a column a wide and 2a tall let go. Z = x/a against
  // T = t sqrt(2g/a); the same data as ../flip-bench/dam.cjs.
  async dam() {
    return page.evaluate(async (h) => {
      const a = 16 * h;
      const w = await make({
        size: [80, 40, 12],
        cell: h,
        fill: (x, y) => x < a && y < 2 * a,
      });
      const rows = [];
      const T = Math.sqrt((2 * 9.81) / a);
      for (const [t, z] of [
        [0.84, 1.22],
        [1.19, 1.44],
        [1.63, 1.89],
        [1.98, 2.33],
        [2.2, 2.56],
        [2.51, 3],
        [2.83, 3.44],
        [3.11, 3.89],
        [3.33, 4.11],
      ]) {
        const steps = Math.round(t / T / w.dt) - w.steps;
        w.device.queue.submit([w.step(steps).finish()]);
        const r = await look(w);
        rows.push({
          T: t,
          measured: z,
          ours: +(r.front / a).toFixed(2),
          full: r.full,
          div: r.divergence,
        });
      }
      return rows;
    }, H);
  },
  // The first standing wave of a box: w^2 = g k tanh(k d).
  async slosh() {
    return page.evaluate(async (h) => {
      const m = tweak.finer ?? 1;
      h /= m;
      const nx = 64 * m,
        L = nx * h,
        d = 16 * h * m,
        k = Math.PI / L,
        amp = 0.06 * d;
      const w = await make({
        size: [nx, 32 * m, 12],
        cell: h,
        fill: (x, y) => y < d + amp * Math.cos(k * x),
      });
      const period = (2 * Math.PI) / Math.sqrt(9.81 * k * Math.tanh(k * d));
      const seen = [];
      while (w.time < 6 * period) {
        await advance(w, 4);
        const { columns, t } = await look(w);
        seen.push([
          t,
          columns.reduce(
            (s, y, i) => s + (y * Math.cos(k * (i + 0.5) * h) * 2) / nx,
            0
          ),
        ]);
      }
      const cross = [];
      for (let i = 1; i < seen.length; i++)
        if (seen[i - 1][1] > 0 !== seen[i][1] > 0)
          cross.push(
            seen[i - 1][0] +
              ((seen[i][0] - seen[i - 1][0]) * seen[i - 1][1]) /
                (seen[i - 1][1] - seen[i][1])
          );
      const peaks = [];
      for (let c = 1; c < cross.length; c++)
        peaks.push(
          +(
            Math.max(
              ...seen
                .filter(([t]) => t > cross[c - 1] && t < cross[c])
                .map(([, y]) => Math.abs(y))
            ) / amp
          ).toFixed(3)
        );
      return {
        theory: +period.toFixed(4),
        ours: +((2 * (cross.at(-1) - cross[0])) / (cross.length - 1)).toFixed(
          4
        ),
        peaks,
      };
    }, H);
  },
  // A ball set moving in water at rest gives it a quarter of rho V U^2, and a
  // little more in a tank. As the ball, and as an equation; two cell sizes.
  async mass() {
    return page.evaluate(async (h0) => {
      const rows = [];
      const [r, U, T, c] = [0.08, 0.5, 0.04, 0.3125];
      for (const equation of [false, true])
        for (const finer of [1, 1.4]) {
          const h = h0 / finer;
          const n = Math.round(40 * finer);
          const w = await make({
            size: [n, n, n],
            cell: h,
            fill: (x, y, z) => Math.hypot(x - c, y - c, z - c) > r,
            solid: equation
              ? solidOf(
                  `(x - ${c} - ${U / (2 * T)}t^2)^2 + (y - ${c})^2 + (z - ${c})^2 = ${(r * r).toFixed(6)}`
                )
              : undefined,
          });
          w.gravity = 0;
          for (let k = 1; k <= Math.round(T / w.dt); k++) {
            const t = k * w.dt;
            if (!equation) {
              w.ball = [c + (U * t * t) / (2 * T), c, c, r];
              w.drift = [(U * t) / T, 0, 0];
            }
            w.device.queue.submit([w.step(1).finish()]);
          }
          const p = await w.read(1);
          let e = 0;
          for (let i = 0; i < w.count; i++)
            e +=
              (p[20 * i + 4] ** 2 + p[20 * i + 5] ** 2 + p[20 * i + 6] ** 2) /
              2;
          const volume = (4 / 3) * Math.PI * r ** 3;
          rows.push({
            as: equation ? "equation" : "ball",
            "cell mm": +(1000 * h).toFixed(1),
            share: +((e * h ** 3) / 8 / (0.25 * volume * U * U)).toFixed(3),
          });
          w.destroy();
        }
      return rows;
    }, H);
  },
  // Thick liquid: a swirl in a pipe dies away at nu (3.8317 / R)^2, and a ball
  // of liquid turning in free fall is not braked at all.
  async thick() {
    return page.evaluate(async () => {
      const rows = [];
      const j1 = (x) => {
        let term = x / 2;
        let sum = term;
        for (let k = 1; k < 20; k++)
          sum += term *= (-x * x) / 4 / (k * (k + 1));
        return sum;
      };
      const turning = async (w) => {
        const p = await w.read(1);
        let e = 0;
        let l = 0;
        for (let i = 0; i < w.count; i++) {
          const [x, y, z, , vx, vy, vz] = p.subarray(20 * i);
          e += vx * vx + vy * vy + vz * vz;
          l += (x - 0.25) * vz - (z - 0.25) * vx;
        }
        return [e, l];
      };
      for (const h of [1 / 64, 1 / 96])
        for (const nu of tweak.nus ?? [1e-4, 1e-3, 1e-2, 0.1]) {
          const n = Math.round(0.5 / h);
          const R = 0.2;
          const rate = nu * (3.8317 / R) ** 2;
          const w = await make({
            size: [n, Math.round(n / 2), n],
            cell: h,
            viscosity: nu,
            fill: (x, y) => y > 0.05 && y < 0.2,
            solid: solidOf(`${R * R} = (x - 0.25)^2 + (y - 0.25)^2`),
            velocity: (x, y, z) => {
              const r = Math.hypot(x - 0.25, z - 0.25) + 1e-9;
              const v =
                ((tweak.fast ?? 0.02) * j1((3.8317 * r) / R)) / 0.58 / r;
              return [-(z - 0.25) * v, 0, (x - 0.25) * v];
            },
          });
          w.gravity = 0;
          await advance(w, 8);
          const [, l0] = await turning(w);
          const time = Math.min(1, 1 / rate);
          const steps = 4 * Math.max(1, Math.round((time * 240) / 4));
          await advance(w, steps);
          const [, l1] = await turning(w);
          rows.push({
            swirl: nu,
            "cell mm": +(1000 * h).toFixed(1),
            "per s": +(-Math.log(l1 / l0) / (steps * w.dt)).toFixed(4),
            exact: +rate.toFixed(4),
          });
          w.destroy();
        }
      for (const nu of [1e-6, 1e-2, 1]) {
        const w = await make({
          size: [32, 32, 32],
          cell: 1 / 64,
          viscosity: nu,
          fill: (x, y, z) => Math.hypot(x - 0.25, y - 0.25, z - 0.25) < 0.15,
          velocity: (x, y, z) => [-(z - 0.25), 0, x - 0.25],
        });
        w.gravity = 0;
        const [, l0] = await turning(w);
        await advance(w, 240);
        const [, l1] = await turning(w);
        rows.push({
          blob: nu,
          "turning kept after 1 s": +(l1 / l0).toFixed(3),
        });
        w.destroy();
      }
      return rows;
    });
  },
  // A ball stirred through it for 20 s: nothing lost, nothing inside it.
  async ball() {
    return page.evaluate(async (h) => {
      const w = await make({
        size: [64, 40, 32],
        cell: h,
        fill: (x, y) => y < 16 * h,
      });
      const rows = [];
      for (let k = 0; k < 4800 / 4; k++) {
        const t = w.time;
        w.ball = [
          0.5 + 0.3 * Math.sin(3 * t),
          0.2 + 0.08 * Math.sin(4.1 * t),
          0.25 + 0.1 * Math.cos(2.3 * t),
          0.08,
        ];
        w.drift = [
          0.9 * Math.cos(3 * t),
          0.328 * Math.cos(4.1 * t),
          -0.23 * Math.sin(2.3 * t),
        ];
        w.device.queue.submit([w.step(4).finish()]);
        if (k % 300 === 299) {
          const p = await w.read(1);
          let inside = 0;
          for (let i = 0; i < w.count; i++)
            inside +=
              Math.hypot(
                p[20 * i] - w.ball[0],
                p[20 * i + 1] - w.ball[1],
                p[20 * i + 2] - w.ball[2]
              ) <
              w.ball[3] - 0.25 * h;
          const { columns, divergence, front, ...r } = await look(w);
          rows.push({ ...r, inside });
        }
      }
      return rows;
    }, H);
  },
  // Still water over solids that lie still: it should not move.
  async still() {
    return page.evaluate(async (h) => {
      const rows = [];
      for (const text of [
        "z = 0.12",
        "z = 0.05 + 0.4x",
        "z = 0.1 + 0.05 sin(9x) cos(9y)",
        "(x - 0.5)^2 + (y - 0.25)^2 + (z - 0.12)^2 = 0.01",
      ]) {
        const w = await make({
          size: [64, 40, 32],
          cell: h,
          fill: (x, y) => y < 16.5 * h,
          solid: solidOf(text),
        });
        await advance(w, 1440);
        const p = await w.read(1);
        const speeds = [];
        let inside = 0;
        for (let i = 0; i < w.count; i++) {
          const o = 20 * i;
          speeds.push(Math.hypot(p[o + 4], p[o + 5], p[o + 6]));
          inside += w.solid.at(p[o], p[o + 1], p[o + 2], w.time) < -0.1 * h;
        }
        speeds.sort((a, b) => a - b);
        rows.push({
          text,
          "typical cm/s": +(100 * speeds[w.count >> 1]).toFixed(2),
          "1% cm/s": +(100 * speeds[Math.floor(0.99 * w.count)]).toFixed(2),
          inside,
          full: (await look(w)).full,
        });
        w.destroy();
      }
      return rows;
    }, H);
  },
  // Floors on the move, 8 s: nothing in them, nothing lost, none thrown.
  async floor() {
    return page.evaluate(async (h) => {
      const rows = [];
      for (const text of [
        "z = 0.1 + 0.05 sin(9x - 5t)",
        "z = 0.1 + 0.05 sin(9x) cos(9y) cos(4t)",
        "z = 0.12 + 0.05 sin(3t)",
      ]) {
        const w = await make({
          size: [64, 40, 32],
          cell: h,
          fill: (x, y) => y < 18.5 * h,
          solid: solidOf(text),
        });
        const took = [];
        let inside = 0;
        let fastest = 0;
        for (let k = 0; k < 8; k++) {
          for (let n = 0; n < 240; n++)
            w.device.queue.submit([w.step(1).finish()]);
          await w.device.queue.onSubmittedWorkDone();
          const p = await w.read(1);
          for (let i = 0; i < w.count; i++) {
            const o = 20 * i;
            inside += w.solid.at(p[o], p[o + 1], p[o + 2], w.time) < -0.1 * h;
          }
          const seen = await look(w);
          ({ fastest } = seen.fastest > fastest ? seen : { fastest });
          took.push(seen.full);
        }
        rows.push({ text, inside, fastest, full: took.join(" ") });
        w.destroy();
      }
      return rows;
    }, H);
  },
  async cost() {
    return page.evaluate(async () => {
      const rows = [];
      for (const [size, h, text] of [
        [[64, 40, 32], 1 / 64],
        [[64, 40, 32], 1 / 64, "z = 0.1 + 0.05 sin(9x - 4t)"],
        [[96, 60, 48], 1 / 96],
        [[96, 60, 48], 1 / 96, "z = 0.1 + 0.05 sin(9x - 4t)"],
        [[128, 80, 64], 1 / 128],
      ]) {
        const w = await make({
          size,
          cell: h,
          solid: text && solidOf(text),
          fill: (x, y) => x < 0.4 && y < 0.45,
        });
        const d = w.device;
        const set = d.createQuerySet({ type: "timestamp", count: 2 });
        const a = d.createBuffer({
          size: 16,
          usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
        });
        const b = d.createBuffer({
          size: 16,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        });
        const took = [];
        for (let k = 0; k < 60; k++) {
          const e = w.step(4, d.createCommandEncoder(), {
            querySet: set,
            beginningOfPassWriteIndex: 0,
            endOfPassWriteIndex: 1,
          });
          e.resolveQuerySet(set, 0, 2, a, 0);
          e.copyBufferToBuffer(a, 0, b, 0, 16);
          d.queue.submit([e.finish()]);
          await b.mapAsync(GPUMapMode.READ);
          const q = new BigInt64Array(b.getMappedRange());
          took.push(Number(q[1] - q[0]) / 1e6);
          b.unmap();
        }
        took.sort((x, y) => x - y);
        rows.push({
          size,
          text,
          particles: w.count,
          "ms for 4 steps": [took[3], took[30], took[56]].map(
            (x) => +x.toFixed(2)
          ),
        });
        w.destroy();
      }
      return rows;
    });
  },
};
for (const name of process.argv.length > 2
  ? process.argv.slice(2)
  : Object.keys(jobs)) {
  const out = await jobs[name]();
  console.log(name);
  for (const row of Array.isArray(out) ? out : [out])
    console.log("  " + JSON.stringify(row));
}
await browser.close();
server.close();
