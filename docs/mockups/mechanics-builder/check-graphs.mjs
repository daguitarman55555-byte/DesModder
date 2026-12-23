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
console.log(`${good} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
