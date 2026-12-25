// Does any part stand inside another, while the machine turns?   node check-clear.mjs [petrol|electric]
// Points just under one part's skin are tried against the other's inside (how often a ray leaves it).
import vm from "vm";
import fs from "fs";
const which = process.argv[2] ?? "petrol",
  far = +(process.argv[3] ?? 0.7), // how deep, in millimetres, before it counts
  here = new URL(".", import.meta.url);
const files = {
    petrol: ["solids", "motor", "kit", "petrol", "car", "petrol-run"],
    electric: [
      "solids",
      "motor",
      "coils",
      "kit",
      "electric",
      "car",
      "electric-run",
    ],
  }[which],
  box = vm.createContext({ Math, console });
vm.runInContext(
  files
    .map((f) => fs.readFileSync(new URL(f + ".js", here), "utf8"))
    .join("\n") + "\nthis.Kit=Kit;this.Engine=Engine;",
  box
);
const { Kit, Engine } = box,
  parts = Kit.steps.flatMap((s) =>
    s.parts.map((p, i) => ({ ...p, step: s.name, i, sits: p.sits ?? s.sits }))
  );
const flat = new Map(),
  mesh = (m) => {
    if (!flat.has(m)) {
      const P = new Float64Array(m.P.flat()),
        n = m.P.length / 3,
        pick = [];
      // points spread over the skin by area, a little under it
      let all = 0;
      const area = [];
      for (let t = 0; t < n; t++) {
        const k = t * 9,
          u = [0, 1, 2].map((j) => P[k + 3 + j] - P[k + j]),
          v = [0, 1, 2].map((j) => P[k + 6 + j] - P[k + j]),
          c = [
            u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0],
          ],
          a = Math.hypot(...c);
        area.push((all += a));
        c.forEach((x, j) => (c[j] = a ? x / a : 0));
        area[t] = [all, c];
      }
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
        N = Math.min(900, 150 + n);
      for (let q = 0, t = 0; q < N; q++) {
        const want = ((q + rnd()) / N) * all;
        while (t < n - 1 && area[t][0] < want) t++;
        let [a, b] = [rnd(), rnd()];
        if (a + b > 1) [a, b] = [1 - a, 1 - b];
        const k = t * 9;
        pick.push(
          [0, 1, 2].map(
            (j) =>
              P[k + j] +
              a * (P[k + 3 + j] - P[k + j]) +
              b * (P[k + 6 + j] - P[k + j]) -
              far * area[t][1][j]
          )
        );
      }
      flat.set(m, { P, n, pick });
    }
    return flat.get(m);
  };
const by = (m, p) =>
  [0, 1, 2].map(
    (i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]
  );
// a ray goes along D, and U and V lie across it: triangles are sorted into a grid over (U, V)
const D = [0.5371, 0.6143, 0.5782],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  U = [0.7528, -0.6582, 0],
  V = [
    D[1] * U[2] - D[2] * U[1],
    D[2] * U[0] - D[0] * U[2],
    D[0] * U[1] - D[1] * U[0],
  ],
  G = 48;
function grid(g) {
  if (g.cells) return;
  const { P, n } = g;
  g.q = new Float64Array(n * 9);
  g.lo = [1e9, 1e9];
  g.hi = [-1e9, -1e9];
  for (let i = 0; i < n * 9; i += 3) {
    const p = [P[i], P[i + 1], P[i + 2]];
    [U, V, D].forEach((d, j) => {
      const v = (g.q[i + j] = dot(p, d));
      if (j < 2)
        (g.lo[j] = Math.min(g.lo[j], v)), (g.hi[j] = Math.max(g.hi[j], v));
    });
  }
  g.cells = Array.from({ length: G * G }, () => []);
  g.cell = (v, j) =>
    Math.max(
      0,
      Math.min(
        G - 1,
        Math.floor(((v - g.lo[j]) / (g.hi[j] - g.lo[j] || 1)) * G)
      )
    );
  for (let t = 0; t < n; t++) {
    const k = t * 9,
      r = [0, 1].map((j) => {
        const v = [g.q[k + j], g.q[k + 3 + j], g.q[k + 6 + j]];
        return [g.cell(Math.min(...v), j), g.cell(Math.max(...v), j)];
      });
    for (let x = r[0][0]; x <= r[0][1]; x++)
      for (let y = r[1][0]; y <= r[1][1]; y++) g.cells[x * G + y].push(t);
  }
}
function inside(g, p) {
  grid(g);
  const x = dot(p, U),
    y = dot(p, V),
    z = dot(p, D),
    q = g.q;
  if (x < g.lo[0] || y < g.lo[1] || x > g.hi[0] || y > g.hi[1]) return false;
  let w = 0;
  for (const t of g.cells[g.cell(x, 0) * G + g.cell(y, 1)]) {
    const k = t * 9,
      ax = q[k] - x,
      ay = q[k + 1] - y,
      bx = q[k + 3] - x,
      by = q[k + 4] - y,
      cx = q[k + 6] - x,
      cy = q[k + 7] - y,
      u = bx * cy - by * cx,
      v = cx * ay - cy * ax,
      s = ax * by - ay * bx;
    if (!((u > 0 && v > 0 && s > 0) || (u < 0 && v < 0 && s < 0))) continue;
    const a = u + v + s;
    if ((u * q[k + 2] + v * q[k + 5] + s * q[k + 8]) / a > z)
      w += a > 0 ? 1 : -1;
  }
  return w !== 0;
}
/** a move undone: rows of the inverse, for turns and stretches alike */
function undo(m) {
  const c = [0, 1, 2].map((j) => [m[j * 4], m[j * 4 + 1], m[j * 4 + 2]]),
    l = c.map((v) => dot(v, v));
  return (p) => {
    const d = [p[0] - m[12], p[1] - m[13], p[2] - m[14]];
    return c.map((v, j) => dot(v, d) / l[j]);
  };
}
const found = new Map();
let pairs = 0;
const live = parts.filter((p) => !p.two && !p.ghost && !p.alpha);
const [from, to] = (process.argv[4] ?? "0-99").split("-");
for (const E of Engine.poses().slice(+from, +to)) {
  const at = live.map((p) => {
    let m = p.at ? Kit.mat.move(...p.at) : Kit.mat.id();
    if (p.go) m = Kit.mat.mul(m, p.go(E));
    const g = mesh(p.mesh);
    // the box round it: from the corners of its own box
    g.box ??= [0, 1, 2].map((j) => {
      let [a, b] = [1e9, -1e9];
      for (let i = j; i < g.P.length; i += 3)
        (a = Math.min(a, g.P[i])), (b = Math.max(b, g.P[i]));
      return [a, b];
    });
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (let k = 0; k < 8; k++)
      by(m, [
        g.box[0][k & 1],
        g.box[1][(k >> 1) & 1],
        g.box[2][k >> 2],
      ]).forEach((v, j) => {
        lo[j] = Math.min(lo[j], v);
        hi[j] = Math.max(hi[j], v);
      });
    return { p, g, lo, hi, back: undo(m), pick: g.pick.map((x) => by(m, x)) };
  });
  for (let a = 0; a < at.length; a++)
    for (let b = 0; b < at.length; b++) {
      if (a === b) continue;
      const [A, B] = [at[a], at[b]];
      if (
        [0, 1, 2].some(
          (j) => A.lo[j] > B.hi[j] - far || B.lo[j] > A.hi[j] - far
        )
      )
        continue;
      // a bolt sits in the metal it holds: its hole is not drawn
      if (
        A.p.bolt ||
        B.p.bolt ||
        A.p.sits?.includes(B.p.step) ||
        B.p.sits?.includes(A.p.step)
      )
        continue;
      pairs++;
      const hits = A.pick.filter(
        (x) =>
          x.every((v, j) => v > B.lo[j] && v < B.hi[j]) &&
          inside(B.g, B.back(x))
      );
      if (!hits.length) continue;
      const name = `${A.p.step} #${A.p.i} in ${B.p.step} #${B.p.i}`,
        was = found.get(name);
      if (!was || was.n < hits.length)
        found.set(name, {
          n: hits.length,
          of: A.pick.length,
          at: hits[0].map((v) => Math.round(v)),
        });
    }
}
// alike parts are told once, by the worst of them
const told = new Map();
for (const [k, v] of found) {
  const key = k.replace(/#(\d+)/g, ""),
    was = told.get(key);
  if (!was) told.set(key, { ...v, k, many: 1 });
  else {
    was.many++;
    if (v.n / v.of > was.n / was.of) Object.assign(was, v, { k });
  }
}
for (const v of told.values())
  console.log(
    `IN ${v.k}: ${v.n} of ${v.of} points near ${v.at.join(" ")} (${v.many} such)`
  );
console.log(
  `${live.length} parts, ${pairs} close pairs looked at, ${found.size} stand in another`
);
process.exit(found.size ? 1 : 0);
