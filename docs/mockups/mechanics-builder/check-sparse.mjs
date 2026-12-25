// The solver that keeps its work, against the plain one it stands in for: the same circuits step by step
// down both ways, through switches, fuses, relays, diodes and transistors that change over; then networks
// from a nano-ohm to a giga-ohm against exact fractions; then how much is worked out, counted.
//   node docs/mockups/mechanics-builder/check-sparse.mjs
import { createRequire } from "module";
const need = createRequire(import.meta.url),
  Circuit = need("./circuit-core.js"),
  { Sparse, work } = Circuit,
  { abs, max } = Math;
let ok = 0,
  bad = 0;
const is = (name, right, saw = "") => {
  if (right) ok++;
  else bad++;
  console.log(right ? "ok " : "BAD", name, saw);
};
/** always the same numbers, so that a fault comes back */
const dice = (seed) => () =>
  ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 2 ** 32;
/** parts: [id, type, props]; wires: [[id, pin], [id, pin]] */
const board = (parts, wires) =>
  new Circuit.Board(
    parts.map(([id, type, props]) => ({
      id,
      type,
      props: {
        ...Object.fromEntries(
          Object.entries(Circuit.PARTS[type].props).map(([k, s]) => [k, s.def])
        ),
        ...props,
      },
    })),
    wires,
    { sun: 0, light: () => 0, touched: () => false }
  );
/** joints by name: every part is [id, type, props, joint, joint, …]; joint 0 is the ground */
function net(list) {
  const parts = [["g", "ground"]],
    wires = [],
    first = new Map([["0", ["g", 0]]]);
  for (const [id, type, props, ...pins] of list) {
    parts.push([id, type, props]);
    pins.forEach((name, k) => {
      const at = first.get(`${name}`);
      if (at) wires.push([at, [id, k]]);
      else first.set(`${name}`, [id, k]);
    });
  }
  return () => board(parts, wires);
}
/** n joints in a row, each with something to earth */
const ladder = (n, live) =>
  [
    ["s", "battery", { eps: 10, r: 1 }, "j0", 0],
    ...Array.from({ length: n }, (_, k) => [
      k ? [`r${k}`, "resistor", { R: 10 + (k % 7) }, `j${k - 1}`, `j${k}`] : [],
      k % 3
        ? [`c${k}`, "capacitor", { C: 1e-4 * (1 + (k % 5)) }, `j${k}`, 0]
        : [`q${k}`, "resistor", { R: 1e3 }, `j${k}`, 0],
      live && k % 10 === 5 ? [`d${k}`, "diode", {}, `j${k}`, 0] : [],
    ]).flat(),
  ].filter((x) => x.length);
/** a square net of n by n joints */
const grid = (n, live) => {
  const out = [["s", "battery", { eps: 10, r: 1 }, "0,0", 0]];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i)
        out.push([
          `u${i},${j}`,
          "resistor",
          { R: 10 + i },
          `${i - 1},${j}`,
          `${i},${j}`,
        ]);
      if (j)
        out.push([
          `v${i},${j}`,
          "resistor",
          { R: 10 + j },
          `${i},${j - 1}`,
          `${i},${j}`,
        ]);
      out.push([`c${i},${j}`, "capacitor", { C: 1e-4 }, `${i},${j}`, 0]);
      if (live && (i * n + j) % 10 === 5)
        out.push([`d${i},${j}`, "diode", {}, `${i},${j}`, 0]);
    }
  return out;
};

// ------------------------------------------------------------------ what is kept is still true
{
  // one resistance after another changes, among them paths to earth so small that the diagonal
  // beside them does not move; what is kept must equal, bit for bit, what is worked out afresh
  const rnd = dice(7),
    n = 14,
    links = [];
  for (let i = 0; i < n; i++) {
    links.push([i, -1, 1e-9]);
    if (i) links.push([i, Math.floor(rnd() * i), 1]);
    links.push([i, Math.floor(rnd() * n), 1e3]);
  }
  const fill = (M) => {
      M.clear();
      for (const [i, j, g] of links)
        if (i === j) continue;
        else if (j < 0) {
          M.a[i] += g;
          M.s[i] += g;
        } else {
          M.a[i] += g;
          M.a[j] += g;
          M.add(i, j, -g);
          M.add(j, i, -g);
        }
    },
    kept = new Sparse(n);
  let wrong = 0,
    hidden = 0;
  work.part = 0;
  for (let k = 0; k < 400; k++) {
    const one = links[Math.floor(rnd() * links.length)],
      diagonal = kept.a.slice(0, n);
    one[2] = one[1] < 0 ? 10 ** (-13 + 3 * rnd()) : 10 ** (18 * rnd() - 9);
    const anew = new Sparse(n);
    fill(kept);
    fill(anew);
    if (diagonal.every((d, i) => d === kept.a[i])) hidden++;
    kept.factor();
    anew.factor();
    const b = Float64Array.from({ length: n }, rnd),
      x = b.slice(),
      y = b.slice();
    kept.solve(x);
    anew.solve(y);
    if (x.some((v, i) => v !== y[i])) wrong++;
  }
  is(
    "400 changes one by one: what is kept equals what is worked out afresh",
    !wrong && hidden > 10 && work.part > 300,
    `${wrong} differ; ${work.part} times only a part was worked out, ${hidden} times no diagonal moved`
  );
}

// ------------------------------------------------------------------ step by step, both ways
/** the most two runs ever differ, of the largest voltage there was; `act` works the switches */
function both(make, steps, act, h = 1 / 960) {
  const A = make(),
    B = make();
  A.meters = B.meters = true;
  let off = 0,
    top = 0,
    amps = 0,
    most = 0,
    dense = 0;
  for (let k = 0; k < steps; k++) {
    act?.(A, k);
    act?.(B, k);
    Sparse.dense = true;
    A.step(h);
    Sparse.dense = false;
    const was = work.dense;
    B.step(h);
    if (off > 0.01 * top) break; // wrong already: no need to go on
    dense += work.dense - was;
    for (let i = 0; i < A.nets; i++) {
      top = max(top, abs(A.V[i]));
      off = max(off, abs(A.V[i] - B.V[i]));
      if (!Number.isFinite(B.V[i])) off = Infinity;
    }
    A.comps.forEach((c, i) => {
      if (c.n.length !== 2) return;
      const j = A.current(c);
      most = max(most, abs(j));
      amps = max(amps, abs(j - B.current(B.comps[i])));
    });
  }
  const heat = abs(A.W[1] - B.W[1]) / (abs(A.W[1]) || 1);
  return {
    off: off / (top || 1),
    amps: amps / (most || 1),
    top,
    heat,
    dense,
    A,
    B,
  };
}
const press = (id, every) => (B, k) => {
  if (k % every) return;
  const c = B.comps.find((c) => c.id === id);
  c.S.closed = !c.S.closed;
  B.changed();
};
const cases = {
  "a ladder of 40, its battery switched": [
    [
      ...ladder(40).slice(1),
      ["s", "battery", { eps: 10, r: 1 }, "a", 0],
      ["w", "switch", {}, "a", "j0"],
    ],
    1500,
    press("w", 170),
  ],
  "a grid of 5 by 5 with diodes, switched": [
    [
      ...grid(5, true).slice(1),
      ["s", "ac", { eps: 10, f: 7, r: 1 }, "a", 0],
      ["w", "switch", {}, "a", "0,0"],
    ],
    240,
    press("w", 90),
  ],
  "a rectifier of four diodes": [
    [
      ["s", "ac", { eps: 12, f: 50, r: 0.5 }, "a", "b"],
      ["d1", "diode", {}, "a", "p"],
      ["d2", "diode", {}, "b", "p"],
      ["d3", "diode", {}, 0, "a"],
      ["d4", "diode", {}, 0, "b"],
      ["c", "capacitor", { C: 2e-3 }, "p", 0],
      ["r", "resistor", { R: 50 }, "p", 0],
    ],
    1000,
    null,
    null,
    // while all four are shut the source hangs on 1e-12 S to earth, and the rounding of its 24 A
    // (1.1e-16 of it) moves both its ends together by up to 2.6 mV: no way of solving can tell more.
    // Against exact fractions both ways are off by the same 0.45 mV. Its currents have no such excuse
    (24 * 1.1e-16) / 1e-12 / 10,
  ],
  "a fuse that melts under a coil": [
    [
      ["s", "battery", { eps: 9, r: 0.1 }, "a", 0],
      ["f", "fuse", { I: 1 }, "a", "b"],
      ["l", "inductor", { L: 0.1, r: 0.1 }, "b", "c"],
      ["r", "resistor", { R: 2 }, "c", 0],
      ["q", "resistor", { R: 1e4 }, "b", 0],
    ],
    3000,
    null,
    (B) => B.comps.find((c) => c.id === "f").S.blown,
  ],
  "a relay that switches itself off, a buzzer": [
    [
      ["s", "battery", { eps: 9, r: 0.2 }, "a", 0],
      ["k", "relay", {}, "b", 0, "a", "n", "x"],
      ["rx", "resistor", { R: 5 }, "x", "b"],
      ["r", "resistor", { R: 100 }, "n", 0],
      ["c", "capacitor", { C: 1e-4 }, "b", 0],
    ],
    3000,
    null,
    (B) => (B.flips ?? 0) > 20,
  ],
  "transistors in a chain, driven by AC": [
    [
      ["s", "battery", { eps: 9, r: 0.2 }, "p", 0],
      ["i", "ac", { eps: 2, f: 11, r: 10 }, "in", 0],
      ["rb", "resistor", { R: 1e4 }, "in", "b"],
      ["q", "npn", {}, "b", "c", 0],
      ["rc", "resistor", { R: 1e3 }, "p", "c"],
      ["m", "nmos", {}, "c", "d", 0],
      ["rd", "resistor", { R: 100 }, "p", "d"],
      ["q2", "npn", {}, "c", "p", "e"],
      ["re", "resistor", { R: 200 }, "e", 0],
      ["cl", "capacitor", { C: 1e-5 }, "d", "e"],
    ],
    600,
  ],
  "a lamp, a motor and an LED": [
    [
      ["s", "battery", { eps: 9, r: 0.2 }, "p", 0],
      ["w", "switch", {}, "p", "a"],
      ["l", "lamp", {}, "a", 0],
      ["m", "motor", {}, "a", "b"],
      ["r", "resistor", { R: 5 }, "b", 0],
      ["r2", "resistor", { R: 330 }, "a", "x"],
      ["d", "led", {}, "x", 0],
    ],
    4000,
    press("w", 900),
  ],
};
for (const [name, [list, steps, act, saw, loose = 1e-9]] of Object.entries(
  cases
)) {
  const flips = (B, k) => {
    act?.(B, k);
    const r = B.comps.find((c) => c.type === "relay");
    if (r && r.S.on !== B.last)
      [B.last, B.flips] = [r.S.on, (B.flips ?? 0) + 1];
  };
  const r = both(net(list), steps, flips);
  is(
    `${name}: both ways agree over ${steps} steps`,
    r.off < loose && r.amps < 1e-9 && r.heat < 1e-9,
    `currents ${r.amps.toExponential(1)}, voltages ${r.off.toExponential(1)} of ${r.top.toPrecision(3)} V, heat ${r.heat.toExponential(1)}, dense ${r.dense}`
  );
  if (saw) is("  and it did happen", saw(r.A) && saw(r.B));
}

// ------------------------------------------------------------------ a nano-ohm to a giga-ohm
/** a double as a fraction of whole numbers over 2^k */
const K = 200n,
  whole = (x) => {
    // x · 2^200, exactly: every conductance here is above 1e-13
    let e = 0;
    while (!Number.isInteger(x)) [x, e] = [x * 2, e + 1];
    return (BigInt(x) << K) >> BigInt(e);
  };
/** exact elimination without fractions (Bareiss 1968); x as doubles */
function exact(A, b) {
  const n = b.length,
    M = A.map((r, i) => [...r, b[i]]);
  let last = 1n;
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      for (let j = n; j >= 0; j--)
        if (j !== k) M[i][j] = (M[k][k] * M[i][j] - M[i][k] * M[k][j]) / last;
      M[i][k] = 0n;
    }
    last = M[k][k];
  }
  return M.map((r, i) => Number((r[n] << 80n) / r[i]) / 2 ** 80);
}
{
  const N = 5,
    worst = [0, 0];
  for (let seed = 1; seed <= 30; seed++) {
    const rnd = dice(seed),
      list = [["s", "battery", { eps: 10, r: 1 }, "0,0", 0]],
      any = () => ({ R: 10 ** (18 * rnd() - 9) });
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        if (i)
          list.push([
            `u${i},${j}`,
            "resistor",
            any(),
            `${i - 1},${j}`,
            `${i},${j}`,
          ]);
        if (j)
          list.push([
            `v${i},${j}`,
            "resistor",
            any(),
            `${i},${j - 1}`,
            `${i},${j}`,
          ]);
      }
    list.push(["e", "resistor", any(), `${N - 1},${N - 1}`, 0]);
    const make = net(list),
      seen = [false, true].map((dense) => {
        Sparse.dense = dense;
        const B = make();
        B.step(1 / 960);
        Sparse.dense = false;
        return B;
      }),
      [B] = seen,
      n = B.nets - 1,
      // the same circuit written down again here, in whole numbers
      A = Array.from({ length: n }, () => Array(n).fill(0n)),
      b = Array(n).fill(0n);
    for (let i = 0; i < n; i++) A[i][i] = whole(1e-12);
    for (const c of B.comps) {
      if (c.type === "ground") continue;
      const g = whole(1 / (c.props.R ?? c.props.r)),
        [p, q] = c.n.map((k) => k - 1);
      if (p >= 0) A[p][p] += g;
      if (q >= 0) A[q][q] += g;
      if (p >= 0 && q >= 0) {
        A[p][q] -= g;
        A[q][p] -= g;
      }
      if (c.type === "battery") b[p] += 10n * g;
    }
    const x = exact(A, b);
    seen.forEach((B, w) =>
      x.forEach((v, i) => (worst[w] = max(worst[w], abs(B.V[i + 1] / v - 1))))
    );
  }
  is(
    "30 nets of 1e-9 to 1e9 Ω: every joint right to 1e-12 of itself",
    worst[0] < 1e-12,
    `off ${worst[0].toExponential(1)}; the plain way ${worst[1].toExponential(1)}`
  );
}

// ------------------------------------------------------------------ a part that steers hard
{
  // rows and columns in which the diagonal is the small number: only row swaps save these
  const M = new Sparse(2);
  M.a[0] = M.s[0] = 1e-12;
  M.a[1] = 1e-12;
  M.add(0, 1, 1);
  M.add(1, 0, 1);
  M.s[0] += 1;
  M.s[1] = 1 + 1e-12;
  const x = Float64Array.of(2, 3),
    was = work.dense;
  const got = M.factor();
  M.solve(x);
  is(
    "a pivot too small goes the dense way",
    got &&
      work.dense === was + 1 &&
      abs(x[0] - 3) < 1e-9 &&
      abs(x[1] - 2) < 1e-9,
    [...x]
  );
}

// ------------------------------------------------------------------ how much is worked out
const count = (make, steps, dense, act) => {
  const B = make();
  Sparse.dense = dense;
  for (let k = 0; k < 3; k++) B.step(1 / 960); // the start
  for (const k in work) work[k] = 0;
  for (let k = 0; k < steps; k++) {
    act?.(B, k);
    B.step(1 / 960);
  }
  Sparse.dense = false;
  return { ...work, all: work.factor + work.solve };
};
// each floor lies well below what was counted when this was written
for (const [name, list, least] of [
  ["ladder of 10", ladder(10), 1.5],
  ["ladder of 100", ladder(100), 20],
  ["ladder of 400", ladder(400), 80],
  ["grid of 100", grid(10), 4],
  ["grid of 400", grid(20), 10],
  ["ladder of 10 with a diode", ladder(10, true), 3],
  ["ladder of 100 with diodes", ladder(100, true), 30],
  ["ladder of 400 with diodes", ladder(400, true), 100],
  ["grid of 100 with diodes", grid(10, true), 8],
  ["grid of 400 with diodes", grid(20, true), 12],
]) {
  const steps = list.length > 500 ? 1 : 10,
    a = count(net(list), steps, true),
    b = count(net(list), steps, false);
  is(
    `${name}: at least ${least} times less`,
    a.all / b.all >= least,
    `${(a.all / steps).toExponential(2)} a step before, ${(b.all / steps).toExponential(2)} now, ${(a.all / b.all).toFixed(0)} times`
  );
}
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
