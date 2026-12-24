// Materials and what is made of them, against answers that are on paper: heat in bars, melting,
// magnets, eddy currents, burning, shells, the black hole. None of the formulas is taken from the
// code under test.
//   node docs/mockups/mechanics-builder/check-matter.mjs
import { createRequire } from "module";
import { readFileSync } from "fs";
import vm from "vm";
const need = createRequire(import.meta.url),
  Circuit = need("./circuit-core.js"),
  E = vm.runInThisContext(
    `(() => {${readFileSync(new URL("./engine.js", import.meta.url), "utf8")};return MechEngine})()`
  );
Circuit.matter = E.Matter;
const STUFF = E.Matter.MATERIALS,
  SIGMA = 5.670374419e-8;
let ok = 0,
  bad = 0;
/** seen against the answer, to a share of it (or of `size`) */
const is = (name, seen, answer, within, size = Math.abs(answer) || 1) => {
  const off = Math.abs(seen - answer) / size,
    right = off <= within;
  if (right) ok++;
  else bad++;
  console.log(
    right ? "ok " : "BAD",
    `${name}: ${+seen.toPrecision(7)}, answer ${+answer.toPrecision(7)}, off ${off.toExponential(1)}`
  );
};
const { PI, sqrt, exp, sin } = Math;

// ---------------------------------------------------------------- bars
function board(L, W) {
  const comps = L.map(([n, type, props]) => ({
      id: n,
      type,
      props: {
        ...Object.fromEntries(
          Object.entries(Circuit.PARTS[type].props).map(([k, s]) => [k, s.def])
        ),
        ...props,
      },
    })),
    pin = (s) => [s.split(".")[0], +s.split(".")[1]],
    B = new Circuit.Board(
      comps,
      W.map((x) => x.map(pin)),
      { sun: 0, light: () => 0, touched: () => false }
    );
  return {
    B,
    c: (n) => B.comps.find((x) => x.id === n),
    run(T, h = 1 / 240, each) {
      for (let i = 0; i < Math.round(T / h); i++) {
        B.step(h);
        if (each?.((i + 1) * h) === false) return;
      }
    },
  };
}
{
  // a bar whose ends are held at 100 °C and 20 °C from t = 0, with no loss from its sides:
  // T = T_b + (T_a − T_b)[1 − x/L − Σ (2/nπ) sin(nπx/L) e^{−n²π²Dt/L²}]
  const b = board(
      [
        ["b", "bar", { mat: "Cu", L: 10, A: 1e4 }],
        ["h", "icebath", { T: 100 }],
        ["c", "icebath", { T: 20 }],
      ],
      [
        ["h.0", "b.0"],
        ["c.0", "b.1"],
      ]
    ),
    m = STUFF.Cu,
    D = m.k / m.rho / m.c;
  b.c("b").S.thin = 0; // no air
  let t = 0;
  for (const at of [2, 6, 20]) {
    b.run(at - t);
    t = at;
    let worst = 0;
    const T = b.c("b").S.T;
    T.forEach((x, j) => {
      const s = (j + 0.5) / T.length;
      let want = 1 - s;
      for (let n = 1; n < 200; n++)
        want -=
          (2 / (n * PI)) *
          sin(n * PI * s) *
          exp((-n * n * PI * PI * D * t) / 0.01);
      worst = Math.max(worst, Math.abs(x - 293.15 - 80 * want));
    });
    is(
      `heat along a copper bar after ${at} s, worst off by, K`,
      worst,
      0,
      0.35
    );
  }
}
{
  // a thin hot wire alone in the air cools by dT/dt = −(4/ρcd)[h(T − T₀) + εσ(T⁴ − T₀⁴)]
  const b = board([["b", "bar", { mat: "W", L: 10, A: 1 }]], []),
    S = b.c("b").S,
    m = STUFF.W,
    d = 2 * sqrt(1e-6 / PI);
  S.T.fill(1500);
  S.Ta = S.Tb = 1500;
  b.run(5);
  let T = 1500;
  const n = 50000;
  for (let i = 0; i < n; i++)
    T -=
      (5 / n) *
      (4 / (m.rho * m.c * d)) *
      (10 * (T - 293.15) + 0.3 * SIGMA * (T ** 4 - 293.15 ** 4));
  is("a tungsten wire cools for 5 s, K", S.T[10], T, 2e-3);
}
{
  // ice between two joints: heat goes into melting first, and comes back out when it freezes
  const m = STUFF.ice,
    A = 1e-2,
    dx = 0.1 / 20;
  const b = board([["b", "bar", { mat: "ice", L: 10, A: 1e4 }]], []),
    S = b.c("b").S,
    H = () =>
      S.T.reduce(
        (s, T, j) => s + m.rho * A * dx * (m.c * (T - 200) + S.melt[j]),
        0
      );
  S.T.fill(272);
  S.Ta = S.Tb = 272;
  S.thin = 0;
  S.air = 700; // light from hot walls
  const lit = 2 * sqrt(PI * A) * 0.1 * 0.3 * SIGMA;
  let h0 = H(),
    put = 0;
  const step = () => {
    // the same light, worked out from the outside
    put +=
      ((lit / 20) * S.T.reduce((s, T) => s + S.air ** 4 - T ** 4, 0)) / 240;
  };
  for (let i = 0; i < 240 * 200; i++) step(), b.B.step(1 / 240);
  is("ice: heat it took in while it began to melt, J", H() - h0, put, 1e-3);
  is("  still at its melting point, K", S.T[10], 273.15, 1e-9);
  const soft = S.melt[10];
  is("  a part of it is melted", soft > 0.02 * m.Lf ? 1 : 0, 1, 0);
  S.air = 150;
  h0 = H();
  put = 0;
  for (let i = 0; i < 240 * 40; i++) step(), b.B.step(1 / 240);
  is("  back in the cold it gives that heat out first, J", H() - h0, put, 1e-3);
  is(
    "  and does not cool while it freezes, K",
    S.melt[10] > 0 ? S.T[10] : 0,
    273.15,
    1e-9
  );
}
{
  // Seebeck and Peltier are one: round a loop at rest the current makes no energy
  const b = board(
      [
        ["b1", "bar", { mat: "chromel", L: 5, A: 100 }],
        ["b2", "bar", { mat: "constantan", L: 5, A: 100 }],
        ["h", "icebath", { T: 100 }],
        ["c", "icebath", { T: 0 }],
        ["g", "ground", {}],
      ],
      [
        ["h.0", "b1.0"],
        ["b1.0", "b2.0"],
        ["c.0", "b1.1"],
        ["b1.1", "b2.1"],
        ["b2.1", "g.0"],
      ]
    ),
    R = (k) => (STUFF[k].re * 0.05) / 1e-4;
  b.run(120, 1 / 60);
  const i = Math.abs(b.B.current(b.c("b1"))),
    r = (c) => b.c(c).S.ohm;
  is(
    "two metals in a ring, 0 and 100 °C: current, A",
    i,
    ((21.5 + 38.9) * 1e-4) / (r("b1") + r("b2")),
    1e-3
  );
  is(
    "  the resistance is theirs, Ω",
    r("b1") + r("b2"),
    R("chromel") + R("constantan"),
    0.02
  );
}

console.log(`${ok} right, ${bad} wrong`);
process.exitCode = bad ? 1 : 0;
