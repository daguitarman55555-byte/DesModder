// The levels below and above the builder (docs/mockups/scale-levels), tried in a browser with a
// clock that the test moves by hand. Books are kept across decays and reactions, lamps are held
// against Planck, and what one example leaves behind must not show in the next.
//   node check-levels.cjs http://localhost:8817/
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8816/";

const TESTS = {
  "nucleus: a nuclide's mass and its binding energy a nucleon"() {
    const N = SB.nucleus,
      of = (k) => {
        N.clear();
        const q = N.add(k, 0, 0);
        return (q.Z * 938.27209 + (q.A - q.Z) * 939.56542 - q.M) / q.A;
      };
    // Wang et al., AME 2020 (MeV)
    return [
      ["He4", 7.0739],
      ["Fe56", 8.7903],
      ["Gd157", 8.2035],
      ["Gd158", 8.2019],
      ["U235", 7.5909],
    ].map(([k, e]) => [`${k}: B/A`, of(k), e, 0.003]);
  },
  "nucleus: a beta decay next to another nucleus keeps the books"() {
    const N = SB.nucleus;
    N.o.auto = false;
    N.o.hold = false;
    N.o.warp = 1e-22;
    const out = [];
    for (const k of ["C14", "F18", "Cs137", "Po210"]) {
      N.clear();
      N.add("U235", 60, 0);
      const q = N.add(k, 0, 0, 900, 0.4),
        sum = (f) => N.b.reduce((s, b) => s + f(b), 0),
        A = sum((b) => b.A),
        E = N.energy() + N.esc;
      N.decay(q);
      out.push([`${k}: energy (MeV)`, N.energy() + N.esc, E, 1e-6]);
      out.push([`${k}: nucleons`, sum((b) => b.A), A, 0]);
    }
    return out;
  },
  "nucleus: three pieces share energy and momentum"() {
    const N = SB.nucleus;
    N.o.hold = false;
    let dE = 0,
      dP = 0,
      dA = 0;
    const kin = [0, 0];
    for (let i = 0; i < 1000; i++) {
      N.clear();
      N.add("U235", 40, 10);
      const a = N.add("He3", -2, 0, 3, 0.3),
        b = N.add("He3", 2, 0, 1, 3),
        sum = (f) => N.b.reduce((s, q) => s + f(q), 0),
        was = [N.energy(), sum((q) => q.px), sum((q) => q.py), sum((q) => q.A)];
      if (!N.react([a, b], ["He4", "H1", "H1"])) dA = 99;
      dE = Math.max(dE, Math.abs(N.energy() + N.esc - was[0]));
      dP = Math.max(
        dP,
        Math.hypot(sum((q) => q.px) - was[1], sum((q) => q.py) - was[2])
      );
      dA = Math.max(dA, Math.abs(sum((q) => q.A) - was[3]));
      N.b
        .filter((q) => q.k === "H1")
        .forEach((q, j) => (kin[j] += (N.En(q) - q.M) / 1000));
    }
    return [
      ["energy lost, worst (MeV)", dE, 0, 1e-6],
      ["momentum lost, worst (MeV/c)", dP, 0, 1e-6],
      ["nucleons lost", dA, 0, 0],
      // two alike protons: neither is favoured
      ["the two protons' mean energies, ratio", kin[0] / kin[1], 1, 0.12],
    ];
  },
  "nucleus: radon in a solid runs down its chain to lead"() {
    const N = SB.nucleus;
    N.runPreset(N.presets.find((p) => p[0].startsWith("Radon"))[1]);
    for (let i = 0; i < 80; i++) i % 2 ? N.step(0.03) : N.skip();
    return [
      ["heaviest left is lead-206", Math.max(...N.b.map((q) => q.A)), 206, 0],
    ];
  },
  "atom: a lamp of 30 000 K fills 2p as Boltzmann says"() {
    const A = SB.atom;
    A.clear();
    // far apart, so that no atom catches another's light
    for (let i = 0; i < 40; i++)
      A.newAtom("H", 1e-3 * i, 1e-3 * ((i * 7) % 40));
    A.place("lamp", 0, 0, 0, 0, false);
    SB.slice = 1e9;
    A.o.warp = 1e-7;
    let lo = 0,
      up = 0;
    const t0 = A.t;
    for (let i = 0; i < 400; i++) {
      A.step(1);
      for (const a of A.atoms)
        a.n === 1 ? lo++ : a.n === 2 && a.l === 1 && up++;
    }
    return [
      [
        "n(2p)/n(1s)",
        up / lo,
        3 * Math.exp(-10.1988 / (8.61733e-5 * 3e4)),
        0.009,
      ],
      ["all of the time asked for was worked out (s)", A.t - t0, 4e-5, 1e-12],
    ];
  },
  "atom: called-for light goes the way of the laser that called it"() {
    const A = SB.atom;
    A.clear();
    const at = A.newAtom("H", 0, 0);
    A.setState(at, 2, 1, 0);
    // the first laser is tuned for another atom and points another way
    A.place("laser", -1e-9, 0, 0, 1, true);
    A.things[0].sp = "He";
    A.place("laser", 0, 1e-9, 0, -1, true);
    A.things[1].I = 1e9;
    const e = A.rates(at).find((r) => r.kind === "stim");
    A.act(at, e);
    return [["direction (rad)", A.flashes.at(-1).ang, -Math.PI / 2, 1e-12]];
  },
  "bond: a packet thrown to the left is judged on the left"() {
    const B = SB.bond,
      T = (dir) => {
        B.o.mass = "e";
        B.view = 6e-9;
        B.clear();
        B.pieces.push({ k: "barrier", x: 0, w: 0.15, V: 6 });
        B.build();
        B.addPacket(-dir, 0.3, 5, dir);
        SB.slice = 1e9;
        for (let i = 0; i < 400 && B.absL + B.absR < 0.997; i++)
          B.step(0.2 / B.o.warp);
        const far = dir > 0 ? B.absR : B.absL;
        return [far / (B.absL + B.absR), B.exactT()];
      },
      [a, ea] = T(1),
      [b, eb] = T(-1);
    return [
      ["to the right: measured against exact", a, ea, 0.004],
      ["to the left: measured against exact", b, eb, 0.004],
      ["both ways alike", ea, eb, 1e-9],
    ];
  },
  "cells: burst cells are not counted in the next example"() {
    const C = SB.cells;
    C.runPreset(C.presets.find((p) => /ubble/.test(p[0]))[1]);
    for (let i = 0; i < 400 && !C.lost; i++) C.step(0.03);
    const some = C.lost > 0;
    C.runPreset(C.presets[0][1]);
    return [
      ["the bubble burst some", +some, 1, 0],
      ["left in the next", C.lost, 0, 0],
    ];
  },
};

(async () => {
  const browser = await puppeteer.launch({ headless: true });
  let bad = 0,
    n = 0;
  try {
    const page = await browser.newPage();
    page.on("pageerror", (e) => {
      bad++;
      console.log("WRONG  the page stopped:", e.message);
    });
    await page.evaluateOnNewDocument(() => {
      window.requestAnimationFrame = () => 0; // only the test moves time
    });
    await page.goto(`${base}scale-levels/?level=atoms&build=1&jump=1`, {
      waitUntil: "load",
    });
    for (const [name, f] of Object.entries(TESTS)) {
      console.log(name);
      for (const [what, got, want, tol] of await page.evaluate(
        `(${f.toString().replace(/^"[^"]*"\s*\(/, "function (")})()`
      )) {
        const ok = Math.abs(got - want) <= tol;
        n++;
        if (!ok) bad++;
        console.log(
          `  ${ok ? "ok   " : "WRONG"}  ${what}: ${got} (should be ${want} ± ${tol})`
        );
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`${n} looked at, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
