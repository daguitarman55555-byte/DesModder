/*
 * Devices that join the levels. Nothing here is a free link: each part is a real
 * instrument, and what it looks at is whatever is on the lower level. That level
 * says which atoms or nuclei there are; its own cross-sections, half-lives and
 * masses then say what a visible amount of the same stuff does.
 *
 *   Geiger counter    nuclei → pulses       activity λN, thinned by solid angle
 *   Gas tube          circuit → atoms       electrons of energy eV hit the atoms
 *   Photodiode        atoms → circuit       one electron for each photon caught
 *   Reactor           nuclei → heat → current, held by a control rod
 */
const QE_C = 1.602176634e-19,
  AVOGADRO = 6.02214076e23,
  MEV = 1.602176634e-13;
/** the sandboxes of the other levels, or null while their page still loads */
const levelsNow = () => window.levelSB?.() ?? null;
const usesLevels = (c) =>
  ["geiger", "gastube", "photodiode"].includes(c.type) ||
  Links.TYPES.has(c.type) ||
  (c.type === "wavetank" && c.props.gas) ||
  c.props.mat === "bond" ||
  (c.type === "teg" && c.props.fuel) ||
  (c.type === "gascyl" && c.props.level);
const near = (c, type, reach = 10) => {
  let best = null,
    bd = reach * ckt.u;
  for (const o of ckt.comps) {
    const d = Math.hypot(o.x - c.x, o.y - c.y);
    if (o.type === type && d < bd) [best, bd] = [o, d];
  }
  return best;
};
/** the share of what leaves a point that meets a disc of radius r at distance d */
const share = (r, d) => 0.5 * (1 - d / Math.hypot(d, r));

const LEVELS_NOW = { t: 0, sample: null, light: new Map() };
/** nuclei on the nucleus level, read a few times a second */
function sampleNow() {
  const L = levelsNow(),
    now = performance.now();
  if (!L) return null;
  if (!LEVELS_NOW.sample || now - LEVELS_NOW.t > 250) {
    LEVELS_NOW.sample = L.nucleus.sample();
    LEVELS_NOW.t = now;
  }
  return LEVELS_NOW.sample;
}
/** decays a second in m grams of what is on the level, one entry for each kind */
function activity(sample, m) {
  const grams = sample.kinds.reduce((s, k) => s + k.count * k.A, 0);
  if (!grams) return [];
  return sample.kinds
    .filter((k) => k.half)
    .map((k) => ({
      ...k,
      rate: ((Math.LN2 / k.half) * k.count * m * AVOGADRO) / grams,
    }));
}
/** does it get out of the sample, through d cm of air and the thin window? */
function reaches(k, d) {
  if (k.mode === "a") return d < 0.325 * (k.Q * (1 - 4 / k.A)) ** 1.5; // α range in air
  return k.Q > 0.1; // tritium's 18 keV electrons stop in the window
}
/** photons an atom level's gas gives off, for each electron and unit of n·L */
function tubeLight(V) {
  const L = levelsNow();
  if (!L) return [];
  const A = L.atom,
    kinds = {};
  // an ion takes an electron back at the wall, so it counts as gas too
  for (const a of A.atoms) kinds[a.sp] = (kinds[a.sp] ?? 0) + 1;
  const key = `${V.toFixed(1)} ${JSON.stringify(kinds)}`;
  let out = LEVELS_NOW.light.get(key);
  if (!out) {
    if (LEVELS_NOW.light.size > 400) LEVELS_NOW.light.clear();
    LEVELS_NOW.light.set(key, (out = A.struck(kinds, +V.toFixed(1))));
  }
  return out;
}
/** photons a second leaving a tube, line by line */
function tubeLines(c) {
  const { S, props: p } = c,
    v = S.v2 ?? 0,
    I = S.ij ?? 0;
  if (!(I > 1e-9)) return [];
  const nL = (p.pa / (1.380649e-23 * 300)) * p.len * 0.01;
  return tubeLight(v).map(([lam, sig]) => [
    lam,
    (I / QE_C) * (1 - Math.exp(-nL * sig)),
  ]);
}
/** one step for every device that looks at another level */
function stepLevels(h) {
  const B = ckt.board;
  if (!ckt.levels?.length) return;
  const sample = sampleNow();
  for (const c of ckt.levels) {
    const { S, props: p } = c;
    if (c.type === "geiger") {
      // pulses at random times at the mean rate; blind for 100 µs after each
      const reach = sample
        ? activity(sample, p.m * 1e-9)
            .filter((k) => reaches(k, p.d))
            .reduce((s, k) => s + k.rate, 0) * share(p.r, p.d)
        : 0;
      S.mean = reach / (1 + reach * 1e-4);
      S.left = (S.left ?? 0) - h;
      if (S.tick && S.left <= 0) {
        S.tick = false;
        B.wake(c);
      } else if (!S.tick && Math.random() < 1 - Math.exp(-S.mean * h)) {
        S.tick = true;
        S.left = 1e-3;
        S.count = (S.count ?? 0) + 1;
        B.wake(c);
      }
      if (sample) S.t = (S.t ?? 0) + h;
    } else if (c.type === "gastube") S.v2 = B.v(c);
    else if (c.type === "teg" && p.fuel) {
      if (!sample || S.melt) {
        S.nuc = 0;
        continue;
      }
      const decay = activity(sample, p.mass).reduce(
        (s, k) => s + k.rate * k.heat * MEV,
        0
      );
      react(c, sample, h);
      S.nuc = decay + (S.n ?? 0);
      if (S.T > 1700) S.melt = true;
    }
  }
}
/**
 * The chain reaction as one point: prompt neutrons and one group of delayed ones.
 * How many neutrons a neutron makes comes from the nuclei on the level, less those
 * that leak from a ball of this size (32 cm², water's migration area) and those
 * the rod takes. Implicit in h, so a rod that drops cannot upset it.
 */
function react(c, sample, h) {
  const { S, props: p } = c,
    B2 = (Math.PI / p.size) ** 2,
    k0 = sample.kinf / (1 + 32 * B2),
    rod = near(c, "rod"),
    x = rod ? (rod.S?.x ?? 0) : 1;
  S.k = 0;
  if (!(k0 > 0)) {
    S.n = S.c = 0;
    return;
  }
  const beta = 0.0065,
    lam = 0.08,
    Lam = 5e-5,
    rho =
      1 -
      1 / k0 -
      (rod ? rod.props.worth * (1 - x) : 0) -
      p.alpha * (S.T - 300),
    q = 1 + h * lam,
    src = 0.01 * beta; // a start-up source, worth 10 mW at the edge
  S.k = 1 / (1 - rho);
  const den = 1 - (h * (rho - beta)) / Lam - (h * h * lam * beta) / (Lam * q);
  if (den < 0.05 || (S.n ?? 0) > 1e6) {
    S.melt = true;
    S.n = 0;
    return;
  }
  S.n = ((S.n ?? 0) + (h * ((lam * (S.c ?? 0)) / q + src)) / Lam) / den;
  S.c = ((S.c ?? 0) + h * beta * S.n) / q;
}
/** rods: a magnet lifts them slowly, and they drop when it lets go */
function stepRods(h) {
  for (const c of ckt.comps)
    if (c.type === "rod" && c.S) {
      const b = ckt.at?.get(c.id),
        to = Math.max(0, Math.min(1, Math.abs(b ? ckt.board.v(b) : 0) / 12)),
        x = c.S.x ?? 0;
      c.S.x = to > x ? Math.min(to, x + 0.1 * h) : Math.max(to, x - 3 * h);
    }
}
/** the electron gun of the atom level is the tube's cathode */
function driveAtoms() {
  const tube = ckt.levels?.find((c) => c.type === "gastube"),
    gun = tube && levelsNow()?.atom.things.find((g) => g.tube);
  if (!gun) return;
  const v = tube.S.v2 ?? 0,
    I = tube.S.ij ?? 0;
  // ions drift to the wall, take an electron back, and return as atoms
  for (const a of levelsNow().atom.atoms)
    if (!a.n && Math.random() < 0.015) Object.assign(a, { n: 1, l: 0, m: 0 });
  gun.KE = Math.max(0.1, v);
  gun.rate = 3e8 * Math.min(3, I / (tube.props.G * 30 ** 1.5)) + 1e-3;
}
circuitEnv.photons = (c) => {
  if (c.scope || c.x === undefined) return 0;
  const tube = near(c, "gastube", 8);
  if (!tube) return 0;
  const f = share(Math.sqrt(c.props.area / Math.PI), c.props.gap);
  // the tube's window passes light longer than 115 nm; silicon answers to 1100
  return tubeLines(tube).reduce(
    (s, [lam, n]) => s + (lam > 115e-9 && lam < 1100e-9 ? n * f : 0),
    0
  );
};

Object.assign(SYM, {
  geiger(c, o, S) {
    line(c, 1.2, 0, 2, 0);
    c.rect(-1.6, -0.55, 2.8, 1.1);
    line(c, -1.6, 0.75, -1.6, -0.75);
    line(c, -1.1, 0, 0.8, 0);
    if (S?.tick) glow(c, 1.6, "rgba(255,150,40,0.8)");
  },
  gastube(c, o, S) {
    const seen = S ? tubeLines(o.S ? o : { ...o, S }) : [];
    let best = null;
    for (const [lam, n] of seen)
      if (lam > 380e-9 && lam < 750e-9 && (!best || n > best[1]))
        best = [lam, n];
    if (best)
      glow(
        c,
        2.4,
        spectrum(best[0] * 1e9, 0.85 * Math.min(1, (best[1] / 5e14) ** 0.4))
      );
    leads(c, 1);
    ring(c, 1.2);
    line(c, -1, 0.5, -1, -0.5);
    line(c, 1, 0.5, 1, -0.5);
    c.moveTo(0.12, 0.6);
    c.arc(0, 0.6, 0.12, 0, 7);
  },
  photodiode(c) {
    SYM.diode(c);
    rays(c, -0.6, 1.5, 1);
  },
  rod(c, o, S) {
    const y = -0.9 + 1.2 * (S?.x ?? 0);
    leads(c, 1);
    c.rect(-1, -0.35, 0.7, 0.7);
    line(c, -0.3, 0, 1, 0);
    fillBox(c, 0.1, y + 1, 0.4, 1.9, "#4a5568");
    c.rect(0.1, y - 0.9, 0.4, 1.9);
  },
});
Object.assign(CKT_HELP, {
  geiger:
    "Counts the nuclei on the Nucleus level: its sample is made of whatever is there. α particles stop after a few centimetres of air, and very weak β in the window. Decays come at random, so the count jitters as a real one does.",
  gastube:
    "Electrons cross it with the energy of the voltage and hit the atoms that are on the Atoms level. Below the first excitation (10.2 V for hydrogen) they cannot make light. One hit for each electron is counted. The Atom level's electron gun follows this tube.",
  photodiode:
    "The left pin is +. Each photon caught frees one electron. It sees the gas tube beside it, and the sun and lamps.",
  rod: "Its magnet lifts it out of the reactor beside it: 12 V lifts it all the way, slowly. Without current it drops back and stops the reaction.",
});
/** extra rows for the panel */
function levelPanel(c, box, button, row) {
  if (c.type === "teg") {
    const el = document.createElement("select");
    el.append(
      new Option("plutonium", "", false, !c.props.fuel),
      new Option("what is on the Nucleus level", "1", false, !!c.props.fuel)
    );
    el.onchange = () => {
      remember();
      c.props.fuel = el.value || undefined;
      if (el.value)
        for (const [k, f] of Object.entries(Circuit.PARTS.teg.more))
          c.props[k] ??= f.value;
      c.S = undefined;
      editedCircuit();
      renderPanel();
    };
    row("fuel", el);
  }
  if (c.type === "geiger" || (c.type === "teg" && c.props.fuel))
    button(box, "Go to its nuclei", () => window.goLevel("nucleus"));
  if (c.type === "gastube")
    button(box, "Go to its atoms", () => window.goLevel("atom"));
  Links.panel(c, box, button);
}
function levelLive(c, S, lines) {
  gasLive(c, S, lines);
  Links.live(c, S, lines);
  if (usesLevels(c) && c.type !== "gascyl" && !levelsNow())
    lines.push("the lower level is loading");
  if (c.type === "dome")
    lines.push(
      `voltage  ${short(S.V ?? 0, "V")}`,
      `charge   ${short(S.Q ?? 0, "C")}`,
      `field    ${short(S.field ?? 0, "V/m")} at the surface`,
      `sparks   ${S.hits ?? 0}, ${short(S.E ?? 0, "J")} in all`,
      S.leak ? "leaking: a glow, nothing near enough" : ""
    );
  if (c.type === "cloud") lines.push(`flashes  ${S.hits ?? 0}`);
  if (S.what) lines.push(`last     hit ${S.what}: ${S.last}`);
  if (c.type === "geiger")
    lines.push(
      `counts   ${S.count ?? 0}`,
      `expected ${(S.mean ?? 0).toPrecision(3)} a second`,
      `measured ${((S.count ?? 0) / Math.max(S.t ?? 0, 1e-9)).toPrecision(3)} a second`
    );
  if (c.type === "gastube")
    for (const [lam, n] of tubeLines(c)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5))
      lines.push(
        `${(lam * 1e9).toFixed(1).padStart(6)} nm ${n.toExponential(2)} photons/s`
      );
  if (c.type === "photodiode")
    lines.push(
      `caught   ${(circuitEnv.photons(c) * c.props.eta).toExponential(2)} photons/s`
    );
  if (c.type === "rod")
    lines.push(`lifted   ${(100 * (S.x ?? 0)).toFixed(0)} %`);
  if (c.type === "teg" && c.props.fuel) {
    lines.push(`nuclear  ${short(S.nuc ?? 0, "W")}`);
    if (S.k) lines.push(`k        ${S.k.toFixed(5)}`);
    if (S.melt) lines.push("melted: undo, or place a new one");
  }
}

CIRCUIT_PRESETS["Levels that work together"] = () => {
  ckt.sun = 0;
  drawing(
    [
      ["gm", "geiger", -21, 12, { m: 0.1, d: 3, r: 1 }],
      ["d", "diode", -16, 12, {}],
      ["c", "capacitor", -13, 9, { C: 2e-6 }, { r: 1 }],
      ["r", "resistor", -10, 9, { R: 3e5 }, { r: 1 }],
      ["q", "nmos", -5, 12],
      ["e", "ground", -13, 5],
      ["e2", "ground", -10, 5],
      ["e3", "ground", -5, 5],
      ["ry", "relay", 2, 14, {}, {}],
      ["b", "battery", 9, 18, { eps: 12 }],
      ["eb", "ground", 13, 16],
      ["l", "lamp", 9, 13, { P: 6, V: 12 }],
      ["el", "ground", 13, 11],
      ["vb", "battery", -21, -1, { eps: 30 }, { r: 3 }],
      ["sw", "switch", -17, 2],
      ["tube", "gastube", -12, 2],
      ["et", "ground", -8, 0],
      ["ew", "ground", -21, -4],
      ["pd", "photodiode", -12, -3, {}, { r: 2 }],
      ["b5", "battery", -19, -7, { eps: 5 }, { r: 3 }],
      ["ev", "ground", -19, -10],
      ["rl", "resistor", -7, -6, { R: 3e5 }, { r: 1 }],
      ["er", "ground", -7, -10],
      ["q2", "nmos", -2, -3],
      ["e4", "ground", -2, -10],
      ["mo", "motor", 4, 0, { K: 0.05, J: 0.002, R: 4 }],
      ["b6", "battery", 9, -3, { eps: 6 }, { r: 3 }],
      ["e6", "ground", 9, -10],
      ["rb", "battery", 17, 18, { eps: 12 }, { r: 2 }],
      ["rs", "switch", 23, 18],
      ["rod", "rod", 22, 12],
      [
        "re",
        "teg",
        22,
        7,
        { fuel: "1", mass: 1, size: 17.22, alpha: 1.4e-5, Ch: 1 },
      ],
      ["lt", "lamp", 22, 1, { P: 6, V: 4 }],
    ],
    [
      ["gm.0", "d.0"],
      ["d.1", "c.1"],
      ["d.1", "r.1"],
      ["d.1", "q.0"],
      ["c.0", "e.0"],
      ["r.0", "e2.0"],
      ["q.2", "e3.0"],
      ["q.1", "ry.1"],
      ["ry.0", "b.0"],
      ["b.0", "ry.3"],
      ["b.1", "eb.0"],
      ["ry.2", "l.0"],
      ["l.1", "el.0"],
      ["vb.0", "sw.0"],
      ["sw.1", "tube.0"],
      ["tube.1", "et.0"],
      ["vb.1", "ew.0"],
      ["pd.1", "b5.0"],
      ["b5.1", "ev.0"],
      ["pd.0", "rl.1"],
      ["rl.0", "er.0"],
      ["pd.0", "q2.0"],
      ["q2.2", "e4.0"],
      ["q2.1", "mo.0"],
      ["mo.1", "b6.0"],
      ["b6.1", "e6.0"],
      ["rb.0", "rs.0"],
      ["rs.1", "rod.1"],
      ["rb.1", "rod.0"],
      ["re.0", "lt.0"],
      ["re.1", "lt.1"],
    ]
  );
  whenLevels((L) => {
    const N = L.nucleus,
      A = L.atom;
    N.clear();
    N.view = 4e-13;
    for (let i = 0; i < 4; i++) N.add("Co60", -90 + 60 * i, 80);
    for (let i = 0; i < 4; i++) N.add("U235", -90 + 60 * i, -10);
    for (let i = 0; i < 8; i++) N.add("H1", -105 + 30 * i, -80);
    A.clear();
    A.place("array", 0, 0);
    A.place("gun", -0.42 * A.view, 0, 1, 0, true);
    A.things.at(-1).tube = true;
    A.place("spect", 0, 0.3 * A.view);
  });
  presetNote = {
    title: "Levels that work together",
    html: `Three instruments, each run by what is on a smaller level.
      <ul><li><b>Radiation alarm:</b> cobalt-60 on the Nucleus level decays; the counter's pulses fill a capacitor, which closes the relay. Take the cobalt away there and the lamp goes out.</li>
      <li><b>Light switch:</b> electrons with the battery's 30 V hit the hydrogen on the Atoms level. Its light frees electrons in the photodiode, and that starts the motor. Below 10.2 V no atom can be excited, and the motor stops.</li>
      <li><b>Reactor:</b> close its switch and the rod rises. The uranium on the Nucleus level then keeps its own reaction going, and the heat makes current. Put boron-10 next to it and it dies.</li></ul>`,
  };
  return [-6.2, 7, -3.4, 5.6];
};
/** runs f once the other levels have loaded */
function whenLevels(f) {
  const L = levelsNow();
  if (L) f(L);
  else setTimeout(() => whenLevels(f), 100);
}
