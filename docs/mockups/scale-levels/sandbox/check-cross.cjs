// What passes between the engines of one scale (cross.js), tried in a browser with a clock that the
// test moves by hand. What one thing gives, the other must get: momentum and energy are added up over both.
//   node check-cross.cjs http://localhost:8817/
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8816/";

const TESTS = {
  "a solved molecule is pushed by the crowd, and pushes back"() {
    const J = fresh("atoms"),
      { molecules, chem } = J.by;
    J.use(molecules);
    J.use(chem);
    const M = molecules.E;
    molecule(chem.E, 0, 0);
    longHere(J);
    M.place("Ar", -0.6e-9, 0.05e-9, 0, 0, false);
    Object.assign(M.a[0], { vx: 0.6, vy: 0 });
    M.E0 = null;
    J.step(0);
    const m = AR,
      w = 18.015,
      all = () => {
        const V = chem.E.atoms[0].V ?? [0, 0];
        return [
          m * M.a[0].vx + w * V[0],
          m * M.a[0].vy + w * V[1],
          0.5 * m * (M.a[0].vx ** 2 + M.a[0].vy ** 2) +
            0.5 * w * (V[0] ** 2 + V[1] ** 2) +
            M.U,
        ];
      },
      was = all(),
      x0 = chem.E.centre(chem.E.mols[0])[0];
    for (let i = 0; i < 90; i++) J.step(1 / 60);
    const now = all(),
      V = chem.E.atoms[0].V ?? [0, 0];
    return [
      ["momentum in x, now ÷ before", now[0] / was[0], 1, 1e-6],
      ["momentum in y gained", now[1] - was[1], 0, 1e-6],
      ["energy, now ÷ before", now[2] / was[2], 1, 1e-3],
      ["it was pushed along (1 yes)", +(V[0] > 0.05), 1, 0],
      [
        "and has moved (1 yes)",
        +(chem.E.centre(chem.E.mols[0])[0] > x0 + 0.1),
        1,
        0,
      ],
      [
        "the crowd's own check of its energy",
        Math.abs(M.energy() - M.E0) / M.K,
        0,
        1e-3,
      ],
    ];
  },
  "a hydrogen atom is pushed by the crowd and by a solved molecule"() {
    const J = fresh("atoms"),
      { molecules, atom } = J.by;
    J.use(molecules);
    J.use(atom);
    const M = molecules.E,
      h = atom.E.newAtom("H", 0, 0);
    longHere(J);
    M.place("Ar", -0.6e-9, 0, 0, 0, false);
    Object.assign(M.a[0], { vx: 0.4, vy: 0 });
    M.E0 = null;
    for (let i = 0; i < 90; i++) J.step(1 / 60);
    return [
      [
        "momentum",
        (AR * M.a[0].vx + 1.00783 * (h.V?.[0] ?? 0)) / (AR * 0.4),
        1,
        1e-5,
      ],
      [
        "the light atom flies off faster than what struck it (1 yes)",
        +((h.V?.[0] ?? 0) > 0.5),
        1,
        0,
      ],
    ];
  },
  "charges on both sides pull: an ion of the crowd and a bare proton"() {
    const J = fresh("atoms"),
      { molecules, atom } = J.by;
    J.use(molecules);
    J.use(atom);
    const M = molecules.E;
    atom.E.newAtom("H", 0, 0).n = 0;
    longHere(J);
    M.place("Cl", 1e-9, 0, 0, 0, false);
    Object.assign(M.a[0], { vx: 0, vy: 0 });
    M.E0 = null;
    J.step(0);
    const q = 2 ** (1 / 6);
    return [
      ["Coulomb's pull at 1 nm, kJ/mol/nm", -M.a[0].gx, 138.935, 1],
      ["and its answer", (M.guests?.[0].fx ?? 0) / -M.a[0].gx, 1, 1e-12],
    ].slice(0, q ? 2 : 0);
  },
  "a bare proton that falls onto an ion makes no energy out of nothing"() {
    const J = fresh("atoms"),
      { molecules, atom } = J.by;
    J.use(molecules);
    J.use(atom);
    const M = molecules.E;
    atom.E.newAtom("H", 0, 0.02e-9).n = 0;
    longHere(J);
    M.place("Cl", 0.8e-9, 0, 0, 0, false);
    Object.assign(M.a[0], { vx: 0, vy: 0 });
    M.E0 = null;
    let most = 0,
      top = 0;
    for (let i = 0; i < 120; i++) {
      J.step(1 / 60);
      most = Math.max(most, Math.abs(M.energy() - M.E0));
      top = Math.max(top, M.K);
    }
    return [
      ["it falls in (1 yes)", +(top > 200), 1, 0],
      [
        "energy not accounted for, of the most it moved with",
        most / top,
        0,
        0.03,
      ],
    ];
  },
  "an atom put down on top of a molecule does not shoot it away"() {
    const J = fresh("atoms"),
      { molecules, atom } = J.by;
    J.use(molecules);
    J.use(atom);
    const M = molecules.E;
    M.place("Ar", 0, 0, 0, 0, false);
    Object.assign(M.a[0], { vx: 0, vy: 0 });
    atom.E.newAtom("H", 0.04e-9, 0.01e-9);
    for (let i = 0; i < 60; i++) J.step(1 / 60);
    const h = atom.E.atoms[0];
    return [
      [
        "they are apart (1 yes)",
        +(Math.hypot(h.x * 1e9 - M.a[0].x, h.y * 1e9 - M.a[0].y) > 0.25),
        1,
        0,
      ],
      ["energy of motion, kJ/mol: some kT", M.energy() - M.U, 0, 15],
      ["what the hand did is in the books", (M.energy() - M.E0) / M.K, 0, 0.01],
    ];
  },
  "the field of an ion tears an electron off an excited atom, not off one at rest"() {
    const J = fresh("atoms"),
      { molecules, atom } = J.by,
      out = [];
    for (const n of [1, 3]) {
      J.clear();
      J.use(molecules);
      J.use(atom);
      const a = atom.E.newAtom("H", 0, 0);
      a.n = n;
      longHere(J);
      molecules.E.place("Na", 0.9e-9, 0, 0, 0, false);
      Object.assign(molecules.E.a[0], { vx: 0, vy: 0 });
      J.step(0);
      out.push(atom.E.rates(a).some((r) => r.kind === "field"));
      if (n === 1)
        out.push(Math.abs(a.near?.[0] ?? 0) / (1.43996448e-9 / 0.81e-18));
    }
    return [
      ["the ion's field there, against e/4πε₀r²", out[1], 1, 1e-4],
      ["n = 1 keeps it (0)", +out[0], 0, 0],
      ["n = 3 loses it (1)", +out[2], 1, 0],
    ];
  },
  "field plates push an ion of the crowd, and their work is counted"() {
    const J = fresh("atoms"),
      { molecules, atom } = J.by;
    J.use(molecules);
    J.use(atom);
    const M = molecules.E;
    atom.E.view = 1e-8;
    atom.E.place("plates", 0, 0, 0, 0, false);
    Object.assign(atom.E.things[0], { F: 5e8, w: 4e-9, h: 4e-9 });
    longHere(J);
    M.place("Na", 0, 0, 0, 0, false);
    Object.assign(M.a[0], { vx: 0, vy: 0 });
    M.E0 = null;
    J.step(0);
    for (let i = 0; i < 30; i++) J.step(1 / 60);
    const t = M.t;
    return [
      [
        "speed after t = qEt/m",
        M.a[0].vy / ((0.5 * 96.4853 * t) / 22.99),
        1,
        1e-3,
      ],
      ["energy not accounted for, of KE", (M.energy() - M.E0) / M.K, 0, 1e-6],
    ];
  },
  "a hydrogen atom that comes near a solved atom bonds with it"() {
    const J = fresh("atoms"),
      { chem, atom } = J.by;
    J.use(chem);
    J.use(atom);
    molecule(chem.E, 0, 0);
    const a = atom.E.newAtom("H", 2e-9, 0);
    J.step(1e-3);
    const far = chem.E.atoms.length;
    a.x = 1.6e-10;
    J.step(1e-3);
    return [
      ["atoms solved while it is far", far, 3, 0],
      ["once near", chem.E.atoms.length, 4, 0],
      ["and it is in one place only", atom.E.atoms.length, 0, 0],
    ];
  },
  "an ion beside the line pulls the electron on it, and is pulled back"() {
    const J = fresh("atoms"),
      { molecules, bond } = J.by;
    J.use(molecules);
    J.use(bond);
    bond.at = [0, 0];
    const M = molecules.E,
      B = bond.E;
    B.addPacket(0, 0.2, 0, 1);
    longHere(J);
    M.place("Na", 0, 1e-9, 0, 0, false);
    Object.assign(M.a[0], { vx: 0, vy: 0 });
    M.E0 = null;
    J.step(0);
    const mid = B.V[1024],
      a = 1 / 0.0529177210903;
    // the ion's pull is the mean of e²r/(r² + 2a₀²)^{3/2} over the wave
    let f = 0,
      n = 0;
    for (let i = 0; i < 2048; i++) {
      const p = B.re[i] ** 2 + B.im[i] ** 2;
      n += p;
      f += (p * 138.935458) / ((B.x[i] / a) ** 2 + 1 + 2 / a ** 2) ** 1.5;
    }
    J.on.splice(J.on.indexOf(molecules), 1);
    J.step(0);
    return [
      [
        "energy of the electron there, hartree",
        mid,
        -1 / Math.sqrt(a * a + 2),
        1e-6,
      ],
      ["pull on the ion, kJ/mol/nm", -M.a[0].gy / (f / n), 1, 0.01],
      ["nothing left when the ion is gone", B.V[1024], 0, 1e-12],
    ];
  },
  "light with enough energy frees a neighbour's electron"() {
    const J = fresh("atoms"),
      { atom } = J.by;
    J.use(atom);
    const A = atom.E,
      he = A.newAtom("He", 0, 0),
      h = A.newAtom("H", 1e-9, 0);
    A.reabsorb(he, 40.8 * 1.602176634e-19, 0);
    const freed = h.n;
    h.n = 1;
    A.reabsorb(he, 5 * 1.602176634e-19, 0);
    return [
      ["40.8 eV from helium leaves a bare proton", freed, 0, 0],
      ["5 eV does nothing", h.n, 1, 0],
    ];
  },
  "a level opened again goes on with the same energy"() {
    const J = fresh("atoms"),
      { molecules, atom } = J.by;
    J.use(molecules);
    J.use(atom);
    const M = molecules.E;
    atom.E.newAtom("H", 0, 0).V = [1, 0.5];
    longHere(J);
    for (let i = 0; i < 5; i++)
      M.place("N2", (i - 2) * 1.2e-9, 1.5e-9, 0, 0, false);
    for (let i = 0; i < 30; i++) J.step(1 / 60);
    const was = M.energy() - M.E0,
      parts = Object.fromEntries(
        [...J.on.map((e) => e.k), "atoms"].map((k) => [k, SB.pack(k)])
      ),
      v = atom.E.atoms[0].V[0];
    J.clear();
    for (const k in parts) SB.unpack(k, JSON.parse(JSON.stringify(parts[k])));
    J.step(0);
    return [
      ["energy not accounted for, kJ/mol", M.energy() - M.E0, was, 1e-6],
      ["the atom flies on", atom.E.atoms[0].V[0], v, 1e-9],
    ];
  },
  "a molecule that was drawn is still there one step back"() {
    const J = fresh("atoms"),
      C = J.by.chem.E;
    J.use(J.by.chem);
    molecule(C, 0, 0);
    J.step(1e-3);
    const m = C.mols[0],
      n = 8,
      top = Math.max(...C.atoms.map((a) => a.id));
    m.state = "settled";
    m.map = {
      x0: -4,
      y0: -4,
      d: 1,
      nx: n,
      ny: n,
      sum: new Float64Array(n * n),
    };
    m.R = { mu: [0, 0, 0], q: [0, 0, 0] };
    const map = m.map;
    C.picture(m);
    const d = JSON.parse(JSON.stringify(SB.pack("chem")));
    // the made-up answer has no more in it than the picture needs
    const { readout } = C;
    C.readout = () => [];
    SB.unpack("chem", d);
    C.readout = readout;
    const now = C.mols[0];
    C.place("He", 3e-9, 0);
    return [
      ["molecules", C.mols.filter(Boolean).length, 2, 0],
      ["its map of electrons is there", now?.map?.nx ?? 0, map.nx, 0],
      [
        "a new atom has a number of its own (1 yes)",
        +(C.atoms.at(-1).id > top),
        1,
        0,
      ],
    ];
  },
  "what is chosen can be taken away after a click beside it"() {
    const J = fresh("nuclei"),
      N = J.by.nucleus.E;
    J.place("nucleus:He4", 0, 0, 0, 0);
    J.sel = J.pick(0, 0, 1e16);
    const found = J.sel === N.b[0];
    const beside = J.pick(9e-14, 9e-14, 1e16);
    const lines = J.props(J.sel).length;
    J.remove(J.sel);
    return [
      ["it was found (1 yes)", +found, 1, 0],
      ["nothing is found beside it (1 yes)", +!beside, 1, 0],
      ["it still has its lines (1 yes)", +(lines > 0), 1, 0],
      ["nuclei left", N.b.length, 0, 0],
    ];
  },
  "an electron made of the quark engine feels a nucleus"() {
    const J = fresh("nuclei"),
      { nucleus, quark } = J.by;
    J.use(nucleus);
    J.use(quark);
    J.camera(3.2e-14);
    const N = nucleus.E,
      K = quark.E;
    Object.assign(N.o, { hold: false, auto: true });
    N.add("Au197", 0, 0);
    K.o.anti = false;
    K.place("mu", -12e-15, 5e-15, 0, 0, false);
    Object.assign(K.p[0], { px: 0.12, py: 0 });
    K.E0 = K.energy();
    const all = () => [
        1e3 * K.p[0].px + N.b[0].px,
        1e3 * K.p[0].py + N.b[0].py,
        1e3 * K.energy() +
          N.b.reduce((s, p) => s + N.En(p), 0) +
          SB.cross.nuclei.U(J),
      ],
      was = all();
    for (let i = 0; i < 400 && Math.hypot(K.p[0].x, K.p[0].y) < 25; i++)
      J.step(1 / 60);
    const now = all();
    return [
      ["bent toward it, MeV/c (1: over 1)", +(1e3 * K.p[0].py < -1), 1, 0],
      ["momentum in x gained, MeV/c", now[0] - was[0], 0, 1e-6],
      ["momentum in y gained, MeV/c", now[1] - was[1], 0, 1e-6],
      ["energy gained by both, MeV", now[2] - was[2], 0, 0.1],
      [
        "one clock: the two times agree",
        N.t / (K.t * 3.33564095198e-24),
        1,
        1e-6,
      ],
      ["the particles' own check, GeV", K.energy() - K.E0, 0, 1e-9],
    ];
  },
  "far past a nucleus a fast electron turns by 2Ze²/(4πε₀ pvb)"() {
    const J = fresh("nuclei"),
      { nucleus, quark } = J.by;
    J.use(nucleus);
    J.use(quark);
    J.camera(6e-14);
    const K = quark.E;
    nucleus.E.add("Au197", 0, 0);
    K.place("e", -400e-15, 10e-15, 0, 0, false);
    J.wide = K.wide = 1e-12;
    Object.assign(K.p[0], { px: 1, py: 0 });
    for (let i = 0; i < 9000 && K.p[0].x < 400; i++) J.step(1 / 60);
    // the integral from −400 to 400 fm, not to infinity
    const want =
      ((2 * 79 * 1.43996448) / (1000 * 10)) * (400 / Math.hypot(400, 10));
    return [["angle", -Math.atan2(K.p[0].py, K.p[0].px) / want, 1, 0.02]];
  },
  "air in the chamber throws atoms out, as fast as measured"() {
    const C = SB.cold;
    fresh("micro");
    C.runPreset(C.presets[0][1]);
    // ⟨σv⟩ for rubidium in nitrogen at room temperature: 3.1 to 3.5 × 10⁻⁹ cm³/s measured
    C.o.P = 1e-4;
    const n = 1e-4 / (1.380649e-23 * 293.15),
      sv = C.strays() / n;
    C.o.P = 0.01;
    const was = C.Nall,
      t0 = C.t;
    // a fast computer empties the trap in that time: a third of the atoms is enough to count by
    for (let i = 0; i < 120 && C.Nall > was / 3; i++) {
      SB.slice = 1e9;
      C.step(1 / 60);
    }
    const left = Math.log(was / C.Nall) / ((C.t - t0) * 1e-3);
    let N = 0;
    for (let i = 0; i < C.R.length; i++) N += C.R[i] ** 2 + C.I[i] ** 2;
    return [
      ["σv in 10⁻¹⁵ m³/s", sv * 1e15, 3.3, 0.5],
      ["share lost a second, against 1/life", left / C.strays(), 1, 0.05],
      [
        "atoms in the wave, against its own sum",
        (N * (C.S / 128) ** 2) / C.Nc,
        1,
        1e-6,
      ],
    ];
  },
  "warm water beside the chamber warms its wall"() {
    const J = fresh("micro"),
      { cells, cold } = J.by;
    J.use(cells);
    J.use(cold);
    cells.E.o.T = 330;
    J.step(1e-3);
    const a = cold.E.Twall;
    cells.E.o.T = 293.15;
    J.step(1e-3);
    return [
      ["K", a, 330, 1e-9],
      ["and back", cold.E.Twall, 293.15, 1e-9],
    ];
  },
};

(async () => {
  const browser = await puppeteer.launch({
      headless: true,
      args: ["--use-angle=d3d11"],
    }),
    page = await browser.newPage();
  let n = 0,
    bad = 0;
  const wrong = (t) => (bad++, console.log(`  WRONG ${t}`));
  try {
    page.on("pageerror", (e) => wrong(`the page: ${e.message}`));
    await page.goto(base + "scale-levels/", { waitUntil: "networkidle0" });
    await page.evaluate(() => {
      window.requestAnimationFrame = () => 0; // the test holds the clock
      window.AR = 39.948;
      window.fresh = (key) => {
        const J = SB[key];
        J.clear();
        for (const e of J.eng) Object.assign(e.E.o, JSON.parse(e.E.o0));
        J.camera(J.home);
        return J;
      };
      /** what stands among the crowd has been there for long */
      window.longHere = (J) => {
        for (const a of [...J.by.chem.E.atoms, ...J.by.atom.E.atoms])
          a.since = -9;
      };
      /** water at its known shape, with nothing sent to the solver */
      window.molecule = (C, x, y) => {
        C.start = (m) => (m.state = "solving");
        for (const [k, a, b] of [
          ["O", 0, 0],
          ["H", 0.757e-10, 0.586e-10],
          ["H", -0.757e-10, 0.586e-10],
        ])
          C.place(k, x + a, y + b, 0, 0, 0, 0);
      };
    });
    const only = process.argv[3];
    for (const [name, f] of Object.entries(TESTS)) {
      if (only && !name.includes(only)) continue;
      console.log(name);
      const rows = await page
        .evaluate(`(function ${String(f).replace(/^"[^"]*"/, "")})()`)
        .catch((e) => (wrong(e.message.split("\n")[0]), []));
      for (const [what, got, want, tol] of rows) {
        n++;
        if (!(Math.abs(got - want) <= tol))
          wrong(`${what}: ${got}, should be ${want}`);
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`${n} looked at, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
