/* Shapes against what geometry says: volumes, middles, moments, and skins that are closed. */
import vm from "node:vm";
import { readFileSync } from "node:fs";
const X = vm.createContext({ console, Math, performance });
for (const [f, n] of [
  ["../engine-3d/solids.js", "Solids"],
  ["cut.js", "Cut"],
  ["shape.js", "Shape"],
])
  vm.runInContext(
    readFileSync(new URL(f, import.meta.url), "utf8") +
      `;globalThis.${n}=${n};`,
    X,
    { filename: f }
  );
const { Cut, Shape } = X,
  { PI } = Math;
let right = 0,
  wrong = 0;
const is = (what, got, want, tol = 1e-9) => {
  const off = Math.abs(got - want) / Math.max(Math.abs(want), 1e-12),
    ok = want === 0 ? Math.abs(got) <= tol : off <= tol;
  ok ? right++ : wrong++;
  console.log(
    `${ok ? "ok " : "BAD"} ${what}: ${+got.toPrecision(8)}, answer ${+want.toPrecision(8)}`
  );
};
const S = (...steps) => {
  const r = Shape.make({
    steps: steps.map((s, i) => ({ id: `s${i + 1}`, ...s })),
    names: { R: 20, t: "R/4" },
  });
  if (r.bad.length) wrong++, console.log("BAD", JSON.stringify(r.bad));
  return r;
};
/** a closed skin's outward arrows, each as long as its piece is large, add up to nothing */
const open = (r) => {
  const s = [0, 0, 0];
  let all = 0;
  for (const q of r.skin) {
    let a = [0, 0, 0];
    for (let i = 1; i + 1 < q.p.length; i++) {
      const c = Cut.cross(Cut.sub(q.p[i], q.p[0]), Cut.sub(q.p[i + 1], q.p[0]));
      a = a.map((x, k) => x + c[k] / 2);
    }
    a.forEach((x, k) => (s[k] += x));
    all += Math.hypot(...a);
  }
  return Math.hypot(...s) / all;
};
const box = { draw: [{ box: [0, 0, 100, 60] }], do: "push", h: 10 },
  V = (r) => Cut.weigh(r.skin).V;
const closed = (n, r) => is(`  ${n} is closed`, open(r), 0, 1e-10);

let r = S(box);
is("a plate's volume", V(r), 60000);
closed("the plate", r);
let w = Cut.weigh(r.skin);
is("  its moment about z", w.I[2], (60000 * (1e4 + 3600)) / 12);
r = S(box, {
  do: "push",
  at: { face: "s1/end" },
  draw: [{ circle: [30, 30, 8] }],
  h: -20,
  how: "cut",
});
is("a hole through it", V(r), 60000 - PI * 640, 1e-9);
closed("it", r);
is(
  "  the hole is a round face of 8 mm",
  r.faces.find((f) => f.kind === "round")?.r ?? 0,
  8
);
r = S(
  box,
  {
    do: "push",
    at: { face: "s1/end" },
    draw: [{ circle: [15, 15, 4] }],
    h: -10,
    how: "cut",
  },
  { do: "line", n: 4, by: [20, 0, 0] },
  { do: "mirror", of: ["s2", "s3"], at: { o: [0, 30, 0], z: [0, 1, 0] } }
);
is(
  "eight holes in two rows, flush with the bottom",
  V(r),
  60000 - 8 * PI * 160,
  1e-9
);
closed("it", r);
r = S({ do: "push", draw: [{ circle: [0, 0, "R"] }], h: "2*t" });
w = Cut.weigh(r.skin);
is("sizes by name: a disc", w.V, PI * 4000, 1e-9);
is("  its moment about its axis", w.I[2], (w.V * 400) / 2, 1e-4);
is("  and across it", w.I[0], (w.V * (3 * 400 + 100)) / 12, 1e-4);
r = S({
  do: "turn",
  draw: [
    {
      pts: [
        [0, 0],
        [30, 0],
        [0, 40],
      ],
    },
  ],
});
is("a cone", V(r), (PI * 900 * 40) / 3, 1e-9);
closed("it", r);
r = S({ do: "turn", draw: [{ circle: [50, 0, 10] }] });
is("a ring (torus)", V(r), 2 * PI * PI * 50 * 100, 1e-3);
closed("it", r);
r = S({
  do: "turn",
  draw: [
    {
      pts: Array.from({ length: 41 }, (_, i) => [
        30 * Math.cos((i / 40 - 0.5) * PI),
        30 * Math.sin((i / 40 - 0.5) * PI),
      ]).map(([a, b]) => [Math.max(a, 0), b]),
    },
  ],
});
is("a ball", V(r), (4 / 3) * PI * 27000, 3e-3);
r = S({ do: "turn", deg: 90, draw: [{ box: [10, 0, 20, 5] }] });
is("a quarter turn", V(r), (PI / 4) * 300 * 5, 1e-9);
closed("it", r);
r = S({ do: "turn", deg: -90, draw: [{ box: [10, 0, 20, 5] }] });
is("a quarter turn back", V(r), (PI / 4) * 300 * 5, 1e-9);
r = S({ do: "push", draw: [{ box: [0, 0, 40, 40] }], h: 20, rim: 3, bevel: 1 });
is(
  "a block with its edges cut off",
  V(r),
  40 * 40 * 14 + 2 * (3 / 3) * (1600 + 34 * 34 + 40 * 34),
  1e-9
);
closed("it", r);
r = S({ do: "push", draw: [{ box: [0, 0, 40, 40] }], h: 20, rim: 3 });
closed("a block with round edges", r);
r = S({ do: "push", draw: [{ circle: [0, 0, 20] }], h: 30, hollow: 2 });
is("a cup", V(r), PI * (400 * 30 - 324 * 28), 1e-9);
closed("it", r);
r = S({
  do: "push",
  draw: [{ gear: { z: 24, m: 2 } }, { circle: [0, 0, 6] }],
  h: 8,
});
closed("a gear", r);
is("  weighs about a disc of its mean radius", V(r), PI * (576 - 36) * 8, 0.03);
r = S({
  do: "pipe",
  path: [
    [0, 0, 0],
    [100, 0, 0],
    [100, 80, 0],
  ],
  r: 6,
  inner: 4,
  bend: 20,
});
is("a bent pipe", V(r), PI * 20 * (180 - 40 + 10 * PI), 3e-3);
closed("it", r);
r = S({ do: "coil", r: 10, wire: 1, h: 40, turns: 8 });
is("a spring's wire", V(r), PI * Math.hypot(2 * PI * 10 * 8, 40), 1.2e-2);
r = S({
  do: "skin",
  ribs: [
    { h: 0, draw: [{ box: [-20, -10, 20, 10] }] },
    { h: 50, draw: [{ circle: [0, 0, 15] }] },
    { h: 80, draw: [{ box: [-5, -5, 5, 5] }] },
  ],
  hollow: 1,
});
closed("a skin over three ribs", r);
// two bars across each other: what both have is known
for (const [how, want] of [
  ["add", 2 * PI * 25 * 60 - (16 / 3) * 125],
  ["keep", (16 / 3) * 125],
  ["cut", PI * 25 * 60 - (16 / 3) * 125],
]) {
  r = S(
    { do: "push", draw: [{ circle: [0, 0, 5] }], h: 60, mid: 1 },
    {
      do: "push",
      at: { o: [0, 0, 0], z: [1, 0, 0] },
      draw: [{ circle: [0, 0, 5] }],
      h: 60,
      mid: 1,
      how,
    }
  );
  is(`two round bars crossed: ${how}`, V(r), want, 2e-2);
  closed("it", r);
}
// a heap of cuts at odd angles: what is cut and what is kept make the whole
let sum = 0;
for (const how of ["cut", "keep"]) {
  r = S(
    { do: "push", draw: [{ gear: { z: 30, m: 2 } }], h: 20 },
    {
      do: "push",
      at: { o: [7.3, 2.1, 3.7], z: [0.31, 0.52, 0.79] },
      draw: [{ circle: [0, 0, 17] }],
      h: 70,
      mid: 1,
      how,
    }
  );
  closed(`a gear, ${how} by a slanting bar`, r);
  sum += V(r);
}
is(
  "  both together are the gear",
  sum,
  V(S({ do: "push", draw: [{ gear: { z: 30, m: 2 } }], h: 20 })),
  1e-9
);
const t0 = performance.now();
r = S(
  {
    do: "push",
    draw: [{ box: [0, 0, 200, 120], r: 12 }],
    h: 60,
    rim: 4,
    hollow: 5,
  },
  { do: "push", at: "top", draw: [{ circle: [30, 30, 5] }], h: 90, how: "cut" },
  { do: "ring", n: 6, at: { o: [100, 60, 0], z: [0, 0, 1] } },
  {
    do: "push",
    at: { o: [0, 60, 30], z: [1, 0, 0] },
    draw: [{ circle: [0, 0, 20] }],
    h: 300,
    how: "cut",
  }
);
closed("a housing with bores", r);
console.log(
  `    made in ${(performance.now() - t0).toFixed(0)} ms, ${r.skin.length} pieces`
);
console.log(`${right} right, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
