// The levels below and above the builder (docs/mockups/scale-levels), tried in a browser with a
// clock that the test moves by hand. Books are kept across decays and reactions, lamps are held
// against Planck, and what one example leaves behind must not show in the next.
//   node check-levels.cjs http://localhost:8817/
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8816/";

const TESTS = {
  "space: a speed that is typed gives Kepler's year"() {
    const S = SB.space,
      AU = 1.495978707e11,
      G = 6.6743e-11;
    Object.assign(S.o, JSON.parse(S.o0), { gr: false, trails: false, warp: 1 });
    S.clear();
    S.view = 3 * AU;
    SB.slice = 1e9;
    const sun = S.add("sun", 0, 0),
      e = S.add("earth", AU, 0),
      [speed, way] = S.going(e);
    way.set(90);
    speed.set(35000);
    const M = sun.m + e.m,
      a = 1 / (2 / AU - 35000 ** 2 / (G * M)),
      T = 2 * Math.PI * Math.sqrt(a ** 3 / (G * M));
    let was = 0,
      t = 0;
    for (let i = 0; i < 900 && !t; i++) {
      S.step(1);
      const y = e.y - sun.y;
      if (was < 0 && y >= 0) t = S.t - y / (e.vy - sun.vy);
      was = y;
    }
    return [["days", t / 86400, T / 86400, 0.01]];
  },
  "space: two that merge keep mass and momentum"() {
    const S = SB.space,
      sum = (f) => S.b.reduce((s, b) => s + f(b), 0),
      all = () => [
        sum((b) => b.m),
        sum((b) => b.m * b.vx),
        sum((b) => b.m * b.vy),
      ];
    Object.assign(S.o, JSON.parse(S.o0), { gr: false, rubble: false });
    S.clear();
    S.view = 1.5e11;
    S.add("sun", 0, 0, 3e4, 0);
    S.add("jup", 5e10, 0, -4e5, 1000);
    const was = all();
    for (let i = 0; i < 400 && S.b.length > 1; i++) S.step(0.01);
    return [
      ["one is left", S.b.length, 1, 0],
      ...all().map((v, i) => [
        ["mass", "momentum in x", "momentum in y"][i] + ", now ÷ before",
        v / was[i],
        1,
        1e-12,
      ]),
    ];
  },
  "space: a crowd that merges and tears keeps its energy, and does not stop the page"() {
    const S = SB.space,
      pair = S.pairE,
      out = [];
    Object.assign(S.o, JSON.parse(S.o0));
    S.clear();
    S.view = 1.5e11;
    for (let i = 0; i < 40; i++)
      S.add(
        i % 5 ? "moon" : "sun",
        (i % 8) * 1.7e10,
        Math.floor(i / 8) * 1.9e10,
        1e3 * i,
        -5e2 * i
      );
    for (const [what, f] of [
      ["two merge", () => S.merge(S.b[3], S.b[10])],
      ["a star eats a moon", () => S.merge(S.b[0], S.b[7])],
      ["one is torn", () => S.tear(S.b[5])],
    ]) {
      const was = S.energy() + S.heat;
      let n = 0;
      S.pairE = function (...a) {
        n++;
        return pair.apply(this, a);
      };
      f();
      S.pairE = pair;
      out.push([
        `${what}: energy with heat, now ÷ before`,
        (S.energy() + S.heat) / was,
        1,
        1e-11,
      ]);
      // all pairs twice would be some 1500; those of the bodies that changed are far fewer
      out.push([
        `${what}: pairs counted, at most 600`,
        Math.max(600, n),
        600,
        0,
      ]);
    }
    return out;
  },
  "space: a spacecraft's engine runs beside rubble too"() {
    const S = SB.space;
    Object.assign(S.o, JSON.parse(S.o0), { warp: 0.001 });
    S.clear();
    S.view = 1e8;
    S.add("earth", 0, 0);
    S.place("craft", 3e7, 0, 0, 0, false);
    const c = S.b.at(-1);
    S.add("moon", -4e7, 0, 0, 0);
    S.add("moon", -4e7 + 3.4e6, 0, -9e3, 0);
    S.step(0.01);
    const grains = S.g?.n ?? 0,
      free = [c.vx, c.vy];
    c.thrust = 1000; // so strong that gravity hardly counts
    const t = S.t;
    S.step(0.01);
    return [
      ["the moons broke up", +(grains > 10), 1, 0],
      [
        "m/s gained a second",
        Math.hypot(c.vx - free[0], c.vy - free[1]) / (S.t - t),
        1000,
        5,
      ],
    ];
  },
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
  "nucleus: two protons born on one spot part with the energy they had"() {
    const N = SB.nucleus;
    N.runPreset(N.presets[0][1]);
    N.clear();
    N.o.auto = false;
    N.o.warp = 3e-22;
    N.add("H1", 0, 0);
    N.add("H1", 0.1, 0);
    const E = N.energy();
    N.E0 = E;
    for (let i = 0; i < 60; i++) N.step(0.03);
    const [a, b] = N.b;
    return [
      ["they flew apart (fm)", +(Math.hypot(a.x - b.x, a.y - b.y) > 5), 1, 0],
      ["energy (MeV)", N.energy() + N.esc - E, 0, 2e-3],
    ];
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
    await page.close();
    // the same with a real mouse and real keys, on every place
    const hand = await browser.newPage();
    await hand.setViewport({ width: 1280, height: 860 });
    hand.on("pageerror", (e) => {
      bad++;
      console.log("WRONG  the page stopped:", e.message);
    });
    const is = (what, got, want) => {
        const ok = JSON.stringify(got) === JSON.stringify(want);
        n++;
        if (!ok) bad++;
        console.log(
          `  ${ok ? "ok   " : "WRONG"}  ${what}${ok ? "" : `: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`}`
        );
      },
      sees = (f, ...a) => hand.evaluate(f, ...a),
      key = async (...k) => {
        for (const x of k.slice(0, -1)) await hand.keyboard.down(x);
        await hand.keyboard.press(k.at(-1));
        for (const x of k.slice(0, -1)) await hand.keyboard.up(x);
      };
    for (const [place, part, things] of [
      ["space", "moon", "b"],
      ["cells", "cells:silica", "cells.p"],
      ["atom", "atom:H", "atom.atoms"],
      ["nucleus", "nucleus:C14", "nucleus.b"],
    ]) {
      console.log(`by hand: ${place}`);
      await hand.goto(`${base}scale-levels/?level=${place}&build=1&jump=1`, {
        waitUntil: "load",
      });
      await hand.waitForFunction(() => SBof(LEVELS[cur]));
      await sees(() => {
        const B = SBof(LEVELS[cur]);
        paused = true;
        B.clear();
        buildControls();
      });
      const count = () =>
          sees(
            (p) =>
              p
                .split(".")
                .reduce(
                  (o, k) => o[k],
                  p.includes(".") ? SB : SBof(LEVELS[cur])
                ).length,
            things
          ),
        held = await sees((k) => {
          const B = SBof(LEVELS[cur]),
            it =
              B.items.find((i) => i.k === k) ??
              B.items.find((i) => i.k.startsWith(k.split(":")[0] + ":")) ??
              B.items[0];
          tool = it.k;
          buildControls();
          return it.k;
        }, part);
      const at = [430, 330];
      await hand.mouse.click(...at);
      is(`a tap places ${held}`, await count(), 1);
      await hand.mouse.click(at[0] + 120, at[1]);
      await key("Control", "z");
      is("Ctrl+Z takes the second back", await count(), 1);
      await key("Control", "y");
      is("Ctrl+Y brings it again", await count(), 2);
      await key("Escape");
      is("Esc puts the part down", await sees(() => tool), null);
      await hand.mouse.click(...at);
      is("a tap chooses", await sees(() => !!SBof(LEVELS[cur]).sel), true);
      await key("Delete");
      is("Delete removes it", await count(), 1);
      await key("Control", "z");
      is("and Ctrl+Z brings it back", await count(), 2);
      await key(" ");
      is("the space bar runs", await sees(() => paused), false);
      await key(" ");
      is("and stops", await sees(() => paused), true);
      // every example undone leaves what was there before, to the last digit
      is(
        "examples undone leave the level as it was",
        await sees(() => {
          const B = SBof(LEVELS[cur]),
            // everything that has a place: what it is, where, and how fast; and the settings.
            // (Trails and counters of pictures may differ; a contact may push by a rounding.)
            text = (looks = 1) => {
              for (let i = 0; i < looks; i++) B.step(0);
              const w = written(B),
                of = (v) => (typeof v === "number" ? v.toPrecision(9) : "");
              return JSON.stringify([
                Object.keys(w.parts).map((k) => [
                  k,
                  SB[k].o,
                  SB[k].t,
                  w.parts[k].all
                    .filter((q) => q.o && "x" in q.o && "y" in q.o)
                    .map(({ o: q }) =>
                      [q.k ?? q.sp, q.x, q.y, q.vx, q.vy, q.px, q.py]
                        .map((v) => (typeof v === "string" ? v : of(v)))
                        .join()
                    )
                    .sort(),
                ]),
                w.joint?.joint.on,
                B.view,
              ]);
            },
            wrong = [];
          for (const [name] of B.presets) {
            const was = text(),
              b = [...document.querySelectorAll("#controls .pal button")].find(
                (b) => b.textContent === name
              );
            b.click();
            // beads laid over each other are pushed apart first, until all is still
            let now = text(60);
            for (let i = 0, was; i < 40 && was !== now; i++) {
              was = now;
              now = text(20);
            }
            undo(-1);
            if (text() !== was) wrong.push(`${name}: undo`);
            undo(1);
            if (text() !== now) wrong.push(`${name}: redo`);
            undo(-1);
          }
          return wrong;
        }),
        []
      );
    }
    console.log("by hand: values typed");
    is(
      "each slider takes what is typed",
      await sees(() => {
        const wrong = [];
        let k = 0;
        for (const s of [
          "space",
          "cells",
          "cold",
          "molecules",
          "atom",
          "bond",
          "nucleus",
          "quark",
        ])
          for (const c of SB[s].env()) {
            if (c.button || c.check || c.select || c.head) continue;
            const toV = (u) => {
              if (c.log) return c.min * (c.max / c.min) ** (u / 1000);
              const v = c.min + ((c.max - c.min) * u) / 1000;
              return c.step ? Math.round(v / c.step) * c.step : v;
            };
            for (const u of [130, 480, 910]) {
              const shown = c.f ? c.f(toV(u)) : toV(u),
                v = settingFor(
                  String(shown).replace(/<sup>(.*?)<\/sup>/, "^$1"),
                  c,
                  toV(500),
                  toV
                ),
                back = v === null ? null : c.f ? c.f(v) : v;
              k++;
              if (numberIn(back)?.n !== numberIn(shown)?.n)
                wrong.push(`${s}, ${c.label}: ${shown} became ${back}`);
            }
          }
        return k > 50 ? wrong : ["too few looked at: " + k];
      }),
      []
    );
  } finally {
    await browser.close();
  }
  console.log(`${n} looked at, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
