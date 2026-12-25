// Every ready-made description, worked out against plain arithmetic.
//   node docs/mockups/mechanics-builder/check-maker.mjs
import { createRequire } from "module";
const Maker = createRequire(import.meta.url)("./maker.js");
let ok = 0,
  bad = 0;
const is = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) ok++;
  else if (bad++ < 12) console.log("BAD", name, "got", got, "want", want);
};
const spread = (n, w, x) =>
    w === 1
      ? { [n]: x }
      : Object.fromEntries(
          Array.from({ length: w }, (_, i) => [
            n + i,
            Math.floor(x / 2 ** i) % 2,
          ])
        ),
  word = (o, n, w) =>
    w === 1
      ? o[n]
      : Array.from({ length: w }, (_, i) => o[n + i] * 2 ** i).reduce(
          (a, b) => a + b,
          0
        );
const made = (s) => Maker.read(Maker.words(s)?.[1] ?? s);
const rnd = (w) => Math.floor(Math.random() * 2 ** w);
for (const w of [2, 5, 8, 16]) {
  const add = made(`${w}-bit adder`),
    sub = made(`${w}-bit subtractor`),
    cmp = made(`${w}-bit comparator`),
    par = made(`${w}-bit parity`);
  for (let k = 0; k < 300; k++) {
    const a = rnd(w),
      b = k % 5 ? rnd(w) : a,
      c = rnd(1),
      v = { ...spread("A", w, a), ...spread("B", w, b), Cin: c },
      r = Maker.run(add, v);
    is(`add${w}`, word(r, "S", w) + r.carry * 2 ** w, a + b + c);
    const d = Maker.run(sub, v);
    is(
      `sub${w}`,
      [word(d, "D", w), d.less],
      [(a - b + 2 ** w) % 2 ** w, +(a < b)]
    );
    const m = Maker.run(cmp, v);
    is(`cmp${w}`, [m.less, m.same, m.more], [+(a < b), +(a === b), +(a > b)]);
    is(
      `par${w}`,
      Maker.run(par, spread("D", w, a)).Q,
      [...a.toString(2)].filter((x) => x === "1").length % 2
    );
  }
}
const mul = made("4-bit multiplier"),
  dec = made("3-bit decoder"),
  mux = made("8-input multiplexer"),
  seg = made("seven segments"),
  vote = made("vote of three");
for (let a = 0; a < 16; a++)
  for (let b = 0; b < 16; b++)
    is(
      "mul",
      word(
        Maker.run(mul, { ...spread("A", 4, a), ...spread("B", 4, b) }),
        "P",
        8
      ),
      a * b
    );
for (let n = 0; n < 8; n++) {
  is("dec", word(Maker.run(dec, spread("N", 3, n)), "Y", 8), 2 ** n);
  for (let k = 0; k < 20; k++) {
    const d = rnd(8);
    is(
      "mux",
      Maker.run(mux, { ...spread("D", 8, d), ...spread("pick", 3, n) }).Q,
      (d >> n) & 1
    );
  }
  is(
    "vote",
    Maker.run(vote, { A: n >> 2, B: (n >> 1) & 1, C: n & 1 }).Q,
    +((n >> 2) + ((n >> 1) & 1) + (n & 1) > 1)
  );
}
[0x7e, 0x30, 0x6d, 0x79, 0x33, 0x5b, 0x5f, 0x70, 0x7f, 0x7b].forEach((s, i) => {
  const r = Maker.run(seg, {
    A: i >> 3,
    B: (i >> 2) & 1,
    C: (i >> 1) & 1,
    D: i & 1,
  });
  is("seg" + i, parseInt([..."abcdefg"].map((x) => r[x]).join(""), 2), s);
});
// memories, tick by tick
const ticks = (net, ins, n) => {
  let m = {};
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = Maker.run(net, ins(i), m);
    out.push(r);
    m = r.next;
  }
  return out;
};
is(
  "count",
  ticks(made("counter to 9"), () => ({ go: 1 }), 25).map((r) =>
    word(r, "N", 4)
  ),
  Array.from({ length: 25 }, (_, i) => i % 10)
);
is(
  "shift",
  word(
    ticks(
      made("8-bit shift register"),
      (i) => ({ D: [1, 0, 1, 1, 0, 0, 1, 0, 0][i] }),
      9
    )[8],
    "Q",
    8
  ),
  0b10110010
);
is(
  "random",
  new Set(
    ticks(made("random bits"), () => ({}), 255).map((r) => word(r, "R", 8))
  ).size,
  255
);
is(
  "lights",
  ticks(made("traffic light"), () => ({}), 8)
    .map((r) => `${r.red}${r.yellow}${r.green}`)
    .join(" "),
  "100 100 100 110 001 001 001 010"
);
// tables as small as they can be, and what goes wrong said plainly
is("xor", made("A B | Q\n0 0 | 0\n0 1 | 1\n1 0 | 1\n1 1 | 0").gates > 0, true);
is("same as xor", made("Q = (A & ~B) | (~A & B)").gates, 1);
is("nothing left", made("Q = A & (A | B)").gates, 0);
for (const [s, w] of [
  ["Q = A &", "missing"],
  ["Q = R\nR = Q", "itself"],
  ["in A\nout Q", "Nothing says"],
  ["Q = A ? B", "expected “:”"],
]) {
  let t = "";
  try {
    Maker.read(s);
  } catch (e) {
    t = e.message;
  }
  is(s, t.includes(w) || t, true);
}
const L = Maker.law("0 0\n1 0.1\n2 0.4");
is(
  "law",
  [L.f(0.5), L.f(1.5), L.f(3)].map((x) => +x.toFixed(6)),
  [0.05, 0.25, 0.7]
);
is("law2", Maker.law("i = 0.01*v^3 - 0.02*v").f(2), 0.04);
for (const [text, v, t, i] of [
  ["i = 0.001 v^3", 2, 0, 0.008],
  ["i = -v^2", 3, 0, -9],
  ["i = sin(100t) + v/50", 1, 0.01, Math.sin(1) + 0.02],
  ["i = e^{v}", 1, 0, Math.E],
  ["i = 2 log(v)", Math.E, 0, 2],
])
  is(
    `written as on paper: ${text}`,
    +Maker.law(text).f(v, t).toFixed(12),
    +i.toFixed(12)
  );
for (const w of ["999-bit adder", "0-bit adder", "counter to 0"]) {
  let said = "";
  try {
    Maker.words(w);
  } catch (e) {
    said = e.message;
  }
  is(`${w} is refused`, /can have 2 to 32|count to 1/.test(said), true);
}
for (const w of ["alert(1)", "v.constructor", "v=3"]) {
  let t = false;
  try {
    Maker.law(w);
  } catch {
    t = true;
  }
  is("refuses " + w, t, true);
}
for (const [n, d] of Maker.KNOWN) {
  const net = made(`${d || ""}${d ? "-bit " : ""}${n}`),
    p = Maker.plan(net);
  if (!p.list.every((c) => Number.isFinite(c[2]) && Number.isFinite(c[3])))
    bad++;
  console.log(
    n.padEnd(16),
    String(net.gates).padStart(4),
    "gates,",
    net.keeps.length,
    "bits kept,",
    net.delay,
    "deep"
  );
}
console.log(ok, "right,", bad, "wrong");
process.exit(bad ? 1 : 0);
