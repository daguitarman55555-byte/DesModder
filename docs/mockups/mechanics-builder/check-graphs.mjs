// The numbers under the graphs against closed forms, with the code of scope.js itself.
//   node docs/mockups/mechanics-builder/check-graphs.mjs
import fs from "fs";
import vm from "vm";
const text = fs.readFileSync(new URL("scope.js", import.meta.url), "utf8");
const cut = (a, b) => {
  const i = text.indexOf(a),
    j = text.indexOf(b, i);
  if (i < 0 || j < 0) throw Error(`scope.js has no “${a}” any more`);
  return text.slice(i, j);
};
const FROM = cut("  function from(t)", "  const say ="),
  LAY = cut(
    "  function lay(",
    "  // ---------------------------------------------------------------- numbers"
  );
function numbers(T, d, t0, t1) {
  const c = vm.createContext({ T, d, len: () => T.length, slot: (i) => i });
  return vm.runInContext(
    `${FROM}; numbers({ d }, 0, T.length${t0 === undefined ? "" : `, ${t0}, ${t1}`})`,
    c
  );
}
function laid(T, readings) {
  const p = { k: 0, t: null, v: 0, d: T.map(() => NaN) },
    c = vm.createContext({ T, p, n: T.length, KEEP: 1000 });
  vm.runInContext(LAY, c);
  for (const [t, v] of readings) vm.runInContext(`lay(p, ${t}, ${v})`, c);
  return p.d;
}
let good = 0,
  bad = 0;
function is(what, got, want, within = 1e-12) {
  const same = (a, b) =>
      b === null || Number.isNaN(b)
        ? Object.is(a, b)
        : typeof a === "number" &&
          Math.abs(a - b) <= within * Math.max(1, Math.abs(b)),
    ok = Array.isArray(want)
      ? got.length === want.length && want.every((w, i) => same(got[i], w))
      : Object.keys(want).every((k) => same(got?.[k], want[k]));
  ok ? good++ : bad++;
  console.log(`${ok ? "right" : "WRONG"}  ${what}`);
  if (!ok) console.log("   got", got, "\n   not", want);
}
const N = NaN,
  R = Math.sqrt;
is("G-CONTROL-LINEAR: y = t on [0, 1]", numbers([0, 1], [0, 1]), {
  mean: 0.5,
  rms: 1 / R(3),
  part: 1,
});
is(
  "G-WINDOW: y = t on [½, 1], cut between readings",
  numbers([0, 1], [0, 1], 0.5, 1),
  {
    min: 0.5,
    max: 1,
    mean: 0.75,
    rms: R(7 / 12),
    part: 1,
  }
);
is(
  "G-NO-COVERAGE: readings with gaps between them all",
  numbers([0, 1, 2], [3, N, 4]),
  {
    mean: null,
    rms: null,
    f: null,
    now: 4,
    part: 0,
  }
);
is("G-DUPLICATE-TIME: no time goes by", numbers([1, 1, 1], [-1, 1, -1]), {
  mean: null,
  rms: null,
  f: null,
});
is("G-NONFINITE: an infinite reading", numbers([0, 1], [0, Infinity]), {
  mean: null,
  rms: null,
  f: null,
});
is(
  "G-COVERAGE-REQUESTED: one second read of three shown",
  numbers([1, 2], [3, 3], 0, 3),
  {
    mean: 3,
    rms: 3,
    part: 1 / 3,
    now: 3,
    at: 2,
  }
);
is(
  "a run of 2 s in a window of 10: all of it was read",
  numbers([0, 1, 2], [3, 3, 3], -8, 2),
  { part: 1 }
);
is("older readings are gone", numbers([6, 8, 10], [3, 3, 3], 0, 10), {
  mean: 3,
  part: 0.4,
});
is(
  "G-LATEST-WINDOW: y = t on [0, ½], the next reading at 1",
  numbers([0, 1, 2], [0, 1, 2], 0, 0.5),
  {
    now: 0,
    at: 0,
    min: 0,
    max: 0.5,
    mean: 0.25,
    part: 1,
  }
);
is(
  "nothing read inside, but a line through",
  numbers([0, 1], [0, 1], 0.25, 0.75),
  {
    now: null,
    at: null,
    mean: 0.5,
    part: 1,
  }
);
is("two stretches of [0, 4]", numbers([0, 1, 2, 3, 4], [0, 1, N, 3, 4]), {
  mean: 2,
  part: 0.5,
});
is(
  "a gap: rms of the parts that were read",
  numbers([0, 1, 2, 3, 4], [0, 1, N, 3, 4]),
  {
    rms: R((1 / 3 + 37 / 3) / 2),
  }
);
is(
  "G-GAP-FREQUENCY: a rise on each side of a gap",
  numbers(
    [0, 1, 2, 3, 4, 100, 101, 102, 103],
    [-1, -1, 1, -1, N, -1, -1, 1, -1]
  ),
  { f: null }
);
is(
  "G-RESUME-EXACT",
  laid(
    [0, 1, 2, 3, 4],
    [
      [0, 1],
      [1, N],
      [2, 3],
      [3, 4],
      [4, 5],
    ]
  ),
  [1, N, 3, 4, 5]
);
is(
  "G-FIRST-SAMPLE: nothing before the first reading",
  laid(
    [0, 1, 2, 3],
    [
      [2, 7],
      [3, 9],
    ]
  ),
  [N, N, 7, 9]
);
is(
  "nothing next to a missing one",
  laid(
    [0, 0.5, 1, 1.5, 2],
    [
      [0, 1],
      [1, N],
      [2, 3],
    ]
  ),
  [1, N, N, N, 3]
);
is(
  "G-RESAMPLE-CONTROL: between two readings",
  laid(
    [0, 0.25, 1],
    [
      [0, 0],
      [1, 4],
    ]
  ),
  [0, 1, 4]
);
const wave = (f, n, end, y) => {
  const T = Array.from({ length: n + 1 }, (_, i) => (i * end) / n);
  return [T, T.map(y)];
};
// straight lines between 1667 readings a period cut the tops: rms is (2π/1667)²/12 = 1.2×10⁻⁶ low
is(
  "a sine of 3 Hz",
  numbers(...wave(3, 20000, 4, (t) => 5 * Math.sin(6 * Math.PI * t))),
  {
    mean: 0,
    rms: 5 / R(2),
    f: 3,
  },
  1e-5
);
is(
  "a sine with its mean",
  numbers(...wave(3, 20000, 4, (t) => 2 + 5 * Math.sin(6 * Math.PI * t))),
  {
    mean: 2,
    rms: R(4 + 12.5),
    f: 3,
  },
  1e-5
);
{
  const T = Array.from({ length: 13 }, (_, i) => i),
    d = T.map((i) => [0, 1, 0, -1][i % 4]);
  is("a triangle, exact at its corners", numbers(T, d), {
    mean: 0,
    rms: 1 / R(3),
    f: 0.25,
  });
}
{
  const T = [],
    d = [];
  for (let i = 0; i < 10; i++) {
    T.push(i, i + 1 - 1e-9);
    d.push(i % 2 ? 1 : -1, i % 2 ? 1 : -1);
  }
  is("a square wave", numbers(T, d), { mean: 0, rms: 1, f: 0.5 }, 1e-7);
}
is("a constant has no frequency", numbers([0, 0.3, 2], [7, 7, 7]), {
  mean: 7,
  rms: 7,
  f: null,
  min: 7,
  max: 7,
});
{
  // straight lines read at uneven times and cut anywhere: every number is known
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let worst = 0;
  for (let k = 0; k < 300; k++) {
    const m = 20 * r() - 10,
      c = 20 * r() - 10,
      T = [0];
    for (let i = 0; i < 40; i++) T.push(T.at(-1) + 0.001 + r());
    const end = T.at(-1),
      a = r() * end * 0.5,
      b = end * (0.5 + 0.5 * r()),
      got = numbers(
        T,
        T.map((t) => m * t + c),
        a,
        b
      ),
      A = m * a + c,
      B = m * b + c;
    worst = Math.max(
      worst,
      Math.abs(got.mean - (A + B) / 2),
      Math.abs(got.rms - R((A * A + A * B + B * B) / 3)),
      Math.abs(got.min - Math.min(A, B)),
      Math.abs(got.max - Math.max(A, B))
    );
  }
  is("300 straight lines at uneven times", { worst }, { worst: 0 }, 1e-9);
}
{
  // G-VELOCITY: a slow part very far from the origin
  const E = vm.runInNewContext(
    fs.readFileSync(new URL("engine.js", import.meta.url), "utf8") +
      "; MechEngine"
  );
  const parts = [
    {
      id: "p1",
      type: "cart",
      props: Object.fromEntries(
        Object.entries(E.PARTS.cart.props).map(([k, s]) => [k, s.def])
      ),
    },
  ];
  const sys = E.derive(parts, 9.81, { air: 0, wind: 0, collide: true }),
    n = E.numeric(sys),
    q = new Float64Array(sys.coords.length),
    w = q.slice();
  q[0] = 1e9;
  w[0] = 1e-3;
  is(
    "G-VELOCITY: 1 mm/s at 10⁹ m",
    [n.vel.get("p1")[0](q, w, new Float64Array(64), n.p)],
    [1e-3],
    1e-15
  );
}
{
  // the lines are drawn from the lowest and highest of every 8 readings: the same as from each one
  const DRAW =
      cut("  const BLOCK = 8;", "  let turn = 0;") +
      cut("  function curve(", "  function draw() {"),
    KEEP = 4000;
  let seed = 11,
    wrong = 0,
    drawn = 0;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [n, holes] of [
    [900, 0],
    [3990, 0.002],
    [9173, 0],
    [12005, 0.01],
    [30, 0.2],
  ]) {
    const T = new Float64Array(KEEP),
      d = new Float64Array(KEEP),
      path = [],
      c = vm.createContext({
        T,
        KEEP,
        n: 0,
        L: 54,
        c: {
          moveTo: (x, y) => path.push([x, y]),
          lineTo: (x, y) => path.push([x, y]),
        },
        p: {
          d,
          lo: new Float64Array(KEEP / 8),
          hi: new Float64Array(KEEP / 8),
          b: 0,
          k: 0,
          how: "step",
        },
      });
    vm.runInContext(DRAW, c);
    let t = 0;
    for (let i = 0; i < n; i++) {
      T[i % KEEP] = t += 0.0003 + 0.0002 * r();
      d[i % KEEP] = r() < holes ? NaN : Math.sin(9 * t) + 0.2 * r();
      c.n = i + 1;
      if (i % 700 === 0) vm.runInContext("keepUp(p)", c);
    }
    const first = Math.max(0, n - KEEP);
    for (const [a, width] of [
      [0, 90],
      [0, 400],
      [17, 60],
      [Math.floor(Math.min(n, KEEP) / 3), 200],
    ]) {
      const b = Math.min(n, KEEP),
        t0 = T[(first + a) % KEEP],
        k = width / (t - t0),
        want = new Map();
      let low = Infinity,
        high = -Infinity;
      for (let i = first + a; i < first + b; i++) {
        const v = d[i % KEEP],
          x = Math.round(2 * (54 + (T[i % KEEP] - t0) * k)) / 2;
        if (v !== v) continue;
        low = Math.min(low, v);
        high = Math.max(high, v);
        const w = want.get(x) ?? [Infinity, -Infinity];
        want.set(x, [Math.min(w[0], v), Math.max(w[1], v)]);
      }
      path.length = 0;
      vm.runInContext(`curve(p, ${a}, ${b}, ${t0}, ${k}, (v) => v)`, c);
      const got = new Map();
      for (const [x, y] of path) {
        const w = got.get(x) ?? [Infinity, -Infinity];
        got.set(x, [Math.min(w[0], y), Math.max(w[1], y)]);
      }
      drawn += got.size;
      if (JSON.stringify([...got]) !== JSON.stringify([...want])) wrong++;
      const g = vm.runInContext(`range(p, ${a}, ${b})`, c);
      if (g.low !== low || g.high !== high) wrong++;
    }
  }
  is(
    "20 lines, drawn as if from every reading",
    { wrong, some: drawn > 1000 ? 1 : 0 },
    { wrong: 0, some: 1 }
  );
}
{
  // mean, effective value, extremes and frequency from blocks of 8: as from each reading by itself
  const KEEP = 4000;
  let seed = 5,
    wrong = [];
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 120; k++) {
    const n = 20 + Math.floor(r() * 12000),
      holes = [0, 0, 0.0005, 0.02][k % 4],
      T = new Float64Array(KEEP),
      d = new Float64Array(KEEP),
      f = 1 + 20 * r(),
      noise = k % 3 ? 0.05 : 0;
    const with8 = {
      d,
      ...Object.fromEntries(
        ["lo", "hi", "sum", "sum2"].map((x) => [x, new Float64Array(KEEP / 8)])
      ),
      b: 0,
      k: 0,
      how: "step",
    };
    const c = vm.createContext({
      T,
      KEEP,
      n: 0,
      with8,
      plain: { d },
      len: () => Math.min(c.n, KEEP),
      slot: (i) => (c.n > KEEP ? (c.n + i) % KEEP : i),
    });
    vm.runInContext(FROM, c);
    let t = 0;
    for (let i = 0; i < n; i++) {
      T[i % KEEP] = t += 0.0003 + 0.0002 * r();
      d[i % KEEP] = r() < holes ? NaN : Math.sin(f * 6 * t) + noise * r() + 0.3;
      c.n = i + 1;
      if (i % 900 === 0) vm.runInContext("keepUp(with8)", c);
    }
    const from = T[n > KEEP ? n % KEEP : 0],
      t0 = from + (t - from) * 0.4 * r() - 0.01,
      t1 = t - (t - from) * 0.3 * r();
    const [x, y] = ["with8", "plain"].map((p) =>
      vm.runInContext(
        `numbers(${p}, Math.max(0, from(${t0}) - 1), Math.min(len(), from(${t1}) + 1), ${t0}, ${t1})`,
        c
      )
    );
    for (const m of Object.keys(y ?? {}))
      if (
        x[m] !== y[m] &&
        !(Math.abs(x[m] - y[m]) <= 1e-11 * Math.max(1, Math.abs(y[m])))
      )
        wrong.push([k, m, x[m], y[m]]);
  }
  is(
    `X-BLOCKS: 120 records, numbers from blocks as from every reading ${wrong.slice(0, 3)}`,
    [wrong.length],
    [0]
  );
}
{
  // a line is broken where a reading is missing, also between two that are drawn, and the dot is on
  // the last time both were read
  const src =
    cut("  const BLOCK = 8;", "  let turn = 0;") +
    cut("  function against(", "  let drag = false;");
  const plot = (x, y, whole = false, KEEP = 1600) => {
    const calls = [],
      dots = [],
      n = x.length;
    const probe = (all) => {
      const d = new Float64Array(KEEP).fill(NaN);
      all.forEach((v, i) => (d[i % KEEP] = v));
      return {
        d,
        lo: new Float64Array(KEEP / 8),
        hi: new Float64Array(KEEP / 8),
        b: 0,
        k: n,
        how: "step",
      };
    };
    const c = vm.createContext({
      n,
      KEEP,
      L: 0,
      R: 0,
      xy: [0, 1],
      list: [probe(x), probe(y)],
      room: () => [0, 1],
      farthest: () => 0,
      ticks: () => [],
      labels: () => [[], 0, 0],
      short: String,
      line: (f) => f(),
      hue: () => "",
      sign: String,
      INK: {},
      flat: null,
      lanes: [],
      glow: (...p) => dots.push(p.slice(0, 2)),
      slot: (i) => (n > KEEP ? (n + i) % KEEP : i),
      c: {
        fillRect() {},
        fillText() {},
        beginPath() {},
        rect() {},
        clip() {},
        save() {},
        restore() {},
        fill() {},
        moveTo: (...p) => calls.push(["M", ...p]),
        lineTo: (...p) => calls.push(["L", ...p]),
        arc: (...p) => dots.push(p.slice(0, 2)),
      },
    });
    const b = Math.min(n, KEEP);
    vm.runInContext(
      `${src}\nfor (const p of list) p.r = range(p, 0, ${b}); against(1, 27, 0, ${b}, ${whole})`,
      c
    );
    return { calls, dots };
  };
  const many = 48000,
    x = Array.from({ length: many }, (_, i) => i / many),
    y = x.map((_, i) => (i === 20001 || i > 47990 ? NaN : 0.5));
  const r = plot(x, y, false, 48000);
  is(
    "X-GAP: one missing among 48,000, not among those drawn",
    {
      runs: r.calls.filter((p) => p[0] === "M").length,
      before: r.calls.some((p) => p[1] === x[20000]) ? 1 : 0,
      after: r.calls.some((p) => p[0] === "M" && p[1] === x[20002]) ? 1 : 0,
      dot: r.dots[0][0],
      few: r.calls.length < 7000 ? 1 : 0,
    },
    { runs: 2, before: 1, after: 1, dot: x[47990], few: 1 }
  );
  is(
    "X-GAP: at rest every reading is drawn",
    { points: plot(x, y, true, 48000).calls.length },
    { points: 47990 }
  );
  is(
    "X-DOT: never both read, no dot",
    { dots: plot([0, NaN], [NaN, 1]).dots.length },
    { dots: 0 }
  );
}
{
  // probes are taken off: the axes stay with theirs
  const c = vm.createContext({
    toast() {},
    A: { name: "A" },
    B: { name: "B" },
    C: { name: "C" },
    D: { name: "D" },
  });
  vm.runInContext(
    `let list, xy, pair; const noWayBack = () => {}; ${cut("  function stay(next)", "  function drop(p) {")}
    const go = (from, two, to) => { list = from; xy = two; pair = true; stay(to); return [...xy.map((i) => list[i]?.name), pair].join(); };`,
    c
  );
  is(
    "X-AXES: B over C stays when A goes; one gone is replaced by another; one left is no pair",
    {
      same: +(vm.runInContext("go([A,B,C,D],[1,2],[B,C,D])", c) === "B,C,true"),
      one: +(vm.runInContext("go([A,B,C],[1,2],[A,C])", c) === "A,C,true"),
      two: +(vm.runInContext("go([A,B,C,D],[2,3],[A,B])", c) === "A,B,true"),
      none: +vm.runInContext("go([A,B],[0,1],[B]).endsWith('false')", c),
    },
    { same: 1, one: 1, two: 1, none: 1 }
  );
}
{
  // the run before, thinned: a missing reading and a short spike are both still in it
  const n = 12000,
    T = Float64Array.from({ length: n }, (_, i) => i / 2880),
    d = Float64Array.from({ length: n }, () => 1);
  d[7001] = NaN;
  d[9001] = 50;
  const p = { d },
    c = vm.createContext({ list: [p], n, T, len: () => n, slot: (i) => i });
  vm.runInContext(
    `const forget = () => {}, noWayBack = () => {}; ${cut("  function again() {", "  /** the system was built anew")} again()`,
    c
  );
  is(
    "X-BEFORE: the pale run keeps its gap and its spike",
    {
      gap: p.was.v.filter((v) => v !== v).length,
      spike: Math.max(...p.was.v.filter((v) => v === v)),
      up: p.was.t.every((t, i) => !i || t > p.was.t[i - 1]) ? 1 : 0,
      few: p.was.t.length < 12000 ? 1 : 0,
    },
    { gap: 1, spike: 50, up: 1, few: 1 }
  );
}
{
  // two cursors on x = 3t + 2, from 1 to 4 s: 9 m, 3 m/s
  const n = 5001,
    T = Float64Array.from({ length: n }, (_, i) => i / 1000),
    d = T.map((t) => 3 * t + 2),
    c = vm.createContext({
      T,
      n,
      last: 5,
      p: { d },
      len: () => n,
      slot: (i) => i,
    });
  vm.runInContext(
    cut("  function from(t) {", "  /**\n   * Over samples") +
      cut("  function between(", "  /** the unit of so much"),
    c
  );
  const at = (a, b) => vm.runInContext(`between(p, [${a}, ${b}])`, c);
  const r = at(4, 1),
    z = at(2, 2);
  is(
    "X-CURSORS: 9 m in 3 s",
    [r.change, r.time, r.rate, +r.gap],
    [9, 3, 3, 0],
    1e-12
  );
  is("X-CURSORS: no time, no rate", [z.rate === null ? 1 : 0], [1]);
  d[2500] = NaN;
  is(
    "X-CURSORS: a gap between is told; outside the readings nothing is",
    [+at(1, 4).gap, at(1, 7) === null ? 1 : 0],
    [1, 1]
  );
}
{
  // the step check's estimate beside the known answer: 1 kg on 10⁴ N/m, let go 1 m from rest
  let told;
  const c = vm.createContext({
    importScripts() {
      vm.runInContext(
        fs.readFileSync(new URL("engine.js", import.meta.url), "utf8"),
        c
      );
    },
    postMessage: (m) => (told = m),
  });
  vm.runInContext(
    fs.readFileSync(new URL("precise-worker.js", import.meta.url), "utf8"),
    c
  );
  const E = vm.runInContext("MechEngine", c);
  const props = (k, o) => ({
    ...Object.fromEntries(
      Object.entries(E.PARTS[k].props).map(([n, s]) => [n, s.def])
    ),
    ...o,
  });
  c.onmessage({
    data: {
      kind: "steps",
      parts: [
        { id: "c", type: "cart", props: props("cart", { M: 1, y: 0, b: 0 }) },
        {
          id: "s",
          type: "spring",
          parent: "c",
          props: props("spring", { k: 1e4, c: 0, s: 3, d: -3 }),
        },
      ],
      env: { air: 0, wind: 0, collide: true },
      g: 9.81,
      q: [1],
      w: [0],
      T: 4,
      rate: 2880,
    },
  });
  is(
    "X-STEPS: 4.81 µm and 483 µm/s at 2880 steps a second, as the exact motion says",
    [
      (told.far.q[0][0] * 16) / 15 / 4.813752e-6,
      (told.far.w[0][0] * 16) / 15 / 4.83267e-4,
    ],
    [1, 1],
    0.01
  );
  is("X-STEPS: nothing touched", [+told.jumps], [0]);
}
// ---------------------------------------------------------------- the whole run, long after its first readings made room
{
  const K = 4000,
    OLD = 512,
    c = vm.createContext({ KEEP: K, OLD, n: 0, last: -1 });
  vm.runInContext(
    `${FROM};
     const len = () => Math.min(n, KEEP), slot = (i) => (n > KEEP ? (n + i) % KEEP : i);
     const T = new Float64Array(KEEP), old = { w: 64, m: 0, T: new Float64Array(OLD + 1) };
     const probe = () => ({ how: "step", b: 0, d: new Float64Array(KEEP),
       ...Object.fromEntries(["lo", "hi", "sum", "sum2"].map((x) => [x, new Float64Array(KEEP / 8)])),
       o: Object.fromEntries(["lo", "hi", "sum", "sum2", "time"].map((x) => [x, new Float64Array(OLD).fill(NaN)])) });
     const list = [probe(), probe()];
     const feed = (t, a, b) => { T[n % KEEP] = last = t; list[0].d[n % KEEP] = a; list[1].d[n % KEEP] = b; n++; };
     const all = (k, t0, t1) => { const past = before(t0, t1), a = Math.max(0, from(t0) - 1), b = Math.min(len(), from(t1) + 1);
       return since(list[k], numbers(list[k], a, b, t0, t1), past, t0, t1); };`,
    c
  );
  const t = [],
    a = [],
    b = [];
  let when = 0;
  for (let i = 0; i < 150000; i++) {
    t.push(when);
    a.push(Math.sin(3 * when) + (i === 777 ? 9 : 0)); // one spike, early on
    b.push(i % 5000 < 40 ? NaN : when);
    when += 0.0004 + 0.0002 * Math.sin(i);
    vm.runInContext("feed", c)(t[i], a[i], b[i]);
    if (i % 48 === 0) vm.runInContext("store()", c);
  }
  const exact = (y, t0, t1) => {
    let s = 0,
      s2 = 0,
      time = 0,
      min = Infinity,
      max = -Infinity;
    for (let i = 1; i < t.length; i++) {
      if (t[i - 1] < t0 || t[i] > t1 || !(y[i] - y[i - 1] === y[i] - y[i - 1]))
        continue;
      const h = t[i] - t[i - 1];
      s += (h * (y[i] + y[i - 1])) / 2;
      s2 += (h * (y[i] ** 2 + y[i] * y[i - 1] + y[i - 1] ** 2)) / 3;
      time += h;
      min = Math.min(min, y[i], y[i - 1]);
      max = Math.max(max, y[i], y[i - 1]);
    }
    return { mean: s / time, rms: Math.sqrt(s2 / time), min, max };
  };
  const end = t.at(-1),
    seen = (k, x, y) => vm.runInContext(`all(${k}, ${x}, ${y})`, c);
  is(
    "X-WHOLE-RUN: 150,000 readings with room for 4,000: mean, rms, lowest and highest, the spike too",
    seen(0, 0, end),
    exact(a, 0, end),
    // where the two kinds meet, at most a stretch is counted twice
    2e-3
  );
  is(
    "X-WHOLE-RUN: with readings missing",
    seen(1, 0, end),
    exact(b, 0, end),
    2e-3
  );
}
console.log(`${good} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
