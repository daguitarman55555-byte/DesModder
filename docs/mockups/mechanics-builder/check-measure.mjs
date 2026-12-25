// The tones and the fitted curves of measure.js against answers that are known.
//   node docs/mockups/mechanics-builder/check-measure.mjs
import fs from "fs";
import vm from "vm";
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const { Measure, Formula } = vm.runInThisContext(
  `${read("measure.js")};${read("formula.js")};({ Measure, Formula })`
);
let good = 0,
  bad = 0;
const is = (name, ok, seen) => {
  ok ? good++ : bad++;
  console.log(ok ? "right " : "WRONG ", name, ok ? "" : JSON.stringify(seen));
};
const near = (a, b, e) => Math.abs(a - b) <= e;
const times = (n, T, t0 = 0) =>
  Array.from({ length: n }, (_, i) => t0 + (T * i) / (n - 1));
/** the same scatter every time: a plain congruential generator, by Box and Muller */
let seed = 1;
const flat = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  scatter = () =>
    Math.sqrt(-2 * Math.log(flat())) * Math.cos(2 * Math.PI * flat());

{
  const re = Float64Array.from({ length: 64 }, () => scatter()),
    im = new Float64Array(64),
    was = [...re],
    seen = re.slice();
  Measure.fft(seen, im);
  let worst = 0;
  for (let k = 0; k < 64; k++) {
    let a = 0,
      b = 0;
    was.forEach((x, n) => {
      a += x * Math.cos((2 * Math.PI * k * n) / 64);
      b -= x * Math.sin((2 * Math.PI * k * n) / 64);
    });
    worst = Math.max(worst, Math.hypot(a - seen[k], b - im[k]));
  }
  is("the transform is the sum it stands for", worst < 1e-12, worst);
}
{
  // two tones and a constant, none of them on a bin
  const t = times(20000, 9.7, 3),
    y = t.map(
      (t) =>
        5 +
        0.8 * Math.sin(2 * Math.PI * 3.217 * t + 1) +
        0.05 * Math.cos(2 * Math.PI * 41.63 * t)
    ),
    p = Measure.peaks(Measure.spectrum(t, y));
  is(
    "3.217 Hz with 0.8",
    near(p[0].f, 3.217, 1e-3) && near(p[0].a, 0.8, 2e-3),
    p
  );
  is(
    "41.63 Hz with 0.05",
    near(p[1].f, 41.63, 1e-3) && near(p[1].a, 0.05, 5e-4),
    p
  );
  is("and nothing else", p.length === 2, p);
}
{
  // 900 Hz read 2880 times a second for a minute: 16384 cells would be too few
  const t = times(172800, 60),
    y = t.map(
      (t) =>
        Math.sin(2 * Math.PI * 1 * t) + 0.5 * Math.sin(2 * Math.PI * 900 * t)
    ),
    p = Measure.peaks(Measure.spectrum(t, y));
  is(
    "a minute of 1 Hz and 900 Hz: both, and nothing folded in between",
    p.length === 2 &&
      near(p[0].f, 1, 1e-4) &&
      near(p[1].f, 900, 1e-3) &&
      near(p[1].a, 0.5, 0.02),
    p
  );
}
// a tone of 1 at any number of readings a second, evenly read, and read at uneven times
for (const n of [1900, 2048, 4096])
  for (const f of [64, 256, 400, 700, 700.3]) {
    const t = times(n + 1, 1),
      S = Measure.spectrum(
        t,
        t.map((t) => Math.cos(2 * Math.PI * f * t))
      ),
      [p, more] = Measure.peaks(S),
      top = S.fine.reduce((a, b) => Math.max(a, b), 0);
    is(
      `${f} Hz read ${n} times a second: there, 1 high, alone, on the curve too`,
      near(p.f, f, 0.02) &&
        near(p.a, 1, 2e-3) &&
        !more &&
        near(top, 1, 0.015) &&
        near(S.top, n / 2, 1e-6),
      [p, more, top, S.top]
    );
  }
{
  const t = times(1901, 1).map((t, i) =>
      i && i < 1900 ? t + (0.1 * (flat() - 0.5)) / 1900 : t
    ),
    p = Measure.peaks(
      Measure.spectrum(
        t,
        t.map((t) => Math.cos(2 * Math.PI * 700 * t))
      )
    );
  is(
    "700 Hz read at uneven times is not shown as 324 Hz",
    near(p[0].f, 700, 0.1) && near(p[0].a, 1, 0.05) && !p[1],
    p
  );
}
is(
  "three readings make no spectrum",
  Measure.spectrum([0, 1, 2], [1, 2, 3]) === null
);
const value = (r, name) => r.values.find((v) => v[0] === name);
{
  const t = times(3000, 2, 4),
    r = Measure.fit(
      "parabola",
      t,
      t.map((t) => 1.2 + 3 * t - 4.905 * t * t)
    );
  is(
    "a fall: its slope grows by −9.81",
    near(value(r, "slope grows by")[1], -9.81, 1e-8) &&
      near(value(r, "value at t = 0")[1], 1.2, 1e-7),
    r
  );
}
{
  const t = times(5000, 7, 11),
    y = t.map(
      (t) => 2 + 0.3 * Math.exp(-0.21 * (t - 11)) * Math.sin(5.3 * t + 0.4)
    ),
    r = Measure.fit("damped", t, y);
  is(
    "a swing that dies away: ω, 1/e and the amplitude",
    near(value(r, "ω")[1], 5.3, 1e-7) &&
      near(value(r, "falls to 1/e in")[1], 1 / 0.21, 1e-6) &&
      near(value(r, "amplitude at the start")[1], 0.3, 1e-8),
    r
  );
  const f = Formula.read(r.text).f;
  is(
    "  its formula is the curve",
    t.every((t, i) =>
      near(
        f(t, () => 0),
        y[i],
        1e-7
      )
    ),
    r.text
  );
}
{
  const t = times(4000, 3),
    r = Measure.fit(
      "exponential",
      t,
      t.map((t) => 5e-9 * (1 - Math.exp(-t / 0.4)))
    );
  is(
    "a filling capacitor, in nanovolts: τ = 0.4 s",
    near(value(r, "time constant")[1], 0.4, 1e-7) &&
      near(value(r, "goes to")[1], 5e-9, 1e-15),
    r
  );
}
{
  // half a swing only
  const t = times(2000, 1),
    r = Measure.fit(
      "sine",
      t,
      t.map((t) => 1e12 * Math.sin(3 * t + 0.2))
    );
  is("a sine from half a swing, at 10¹²", near(value(r, "ω")[1], 3, 1e-6), r);
}
for (const [what, tie] of [
  ["each reading by itself", 0],
  ["neighbours together", 0.9],
]) {
  // is ± what it says? in 300 trials the truth lies within one of them about 68 % of the time
  let in1 = 0;
  const N = 300;
  for (let k = 0; k < N; k++) {
    let e = scatter();
    const t = times(400, 10),
      y = t.map((t) => {
        e = tie * e + Math.sqrt(1 - tie * tie) * scatter();
        return 3 + 0.7 * t + 0.5 * e;
      }),
      [, v, u] = value(Measure.fit("line", t, y), "slope");
    if (Math.abs(v - 0.7) < u) in1++;
  }
  is(
    `± holds the truth in ${((100 * in1) / N).toFixed(0)} % of 300 trials, scatter of ${what}`,
    in1 / N > 0.58 && in1 / N < 0.78,
    in1 / N
  );
}
is(
  "two readings make no parabola",
  Measure.fit("parabola", [0, 1], [1, 2]) === null
);
is(
  "a constant is a line without slope",
  (() => {
    const r = Measure.fit("line", times(50, 1), Array(50).fill(7));
    return r && r.values[1][1] === 0 && r.values[0][1] === 7;
  })()
);
console.log(`${good} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
