/*
 * Beams of charges, and the vacuum they need. A source, a magnet, a pair of plates and a screen are
 * parts of the plane like any other (type "bm"): each is chosen, moved, copied and thrown away by
 * itself, and stands wherever it is put. How far a charge gets is a matter of the air at that place:
 *
 * - on the open plane that is the room's air, in which a beam is over at once. On the Moon it flies;
 * - any closed box that is built of walls, floors or bars is a space (spaces.js), whose air can be pumped
 *   out: in it nothing is blown along, slowed or lifted by air that is not there;
 * - its pressure follows V dP/dt = −S (P − P_pump), and C (P_room − P) once it is open;
 * - magnetic fields go through its walls, electric ones only if they are of glass: steel leads its
 *   charges to where they cancel them (Faraday's cage); light goes through glass and stops at steel;
 * - what a beam brings warms the walls, and they warm the room; steel that is hit too hard melts;
 * - what stands in the way of a beam stops it and is pushed by it;
 * - a coil's current makes the field of its magnets (links.js), and what lands on its screens is a current.
 *
 * A space five metres wide on the page is 40 cm in truth (or as wide as it is set): see mutual.js.
 *
 * The laws are those of the scale-levels page (sandbox/beam.js). Each place, a chamber or the open
 * plane, is one copy of that engine with the parts that stand in it.
 */
const Vacuum = (() => {
  const BOX = [16, 9.2]; // half width and height of a box that is built ready made, in grid steps
  // [key, name, what it does, colour]: the engine's own list, needed before its page has loaded
  const ITEMS = {
    sources: [
      [
        "gun-e",
        "Particle source",
        "electrons at first: tap it to choose any other particle or ion, and its energy; drag to aim",
        "#2b6cb0",
      ],
      ["one", "Single charge", "one particle; drag to throw it"],
      [
        "cloud",
        "Electron cloud",
        "40 electrons at a temperature you set",
        "#975a16",
      ],
    ],
    fields: [
      ["B", "Magnetic field region", "uniform B into or out of the page"],
      ["E", "Electric field (plates)", "uniform E between two plates"],
      ["wien", "Wien filter", "crossed E and B: one speed goes straight"],
      [
        "quad",
        "Electrostatic quadrupole",
        "focuses in one direction, defocuses in the other",
      ],
      ["cyc", "Cyclotron", "two D's in B, an RF gap tuned to the chosen ion"],
      [
        "penning",
        "Penning trap",
        "B plus a quadrupole potential: magnetron and cyclotron motion",
      ],
      ["charge", "Fixed charge", "a charged sphere: Coulomb's law"],
      [
        "dipole",
        "Magnet seen end-on",
        "a dipole field, B ∝ 1/r³: particles drift around it",
      ],
      [
        "magquad",
        "Magnetic quadrupole",
        "B grows with the distance from its middle line: a lens for a fast beam",
      ],
      [
        "sextupole",
        "Sextupole",
        "B grows as the square of the distance: it corrects the colours of a beam",
      ],
      [
        "gradient",
        "Magnet with a slope",
        "B rises from left to right: circles drift sideways",
      ],
      [
        "undulator",
        "Undulator",
        "B flips again and again along the beam: electrons wiggle and shine",
      ],
      [
        "cavity",
        "RF cavity",
        "an electric field along the beam that swings to and fro: it bunches particles",
      ],
      [
        "linac",
        "Travelling-wave linac",
        "a wave that keeps pace with a chosen speed: particles surf it",
      ],
      [
        "paul",
        "Paul trap",
        "a quadrupole that swings: it holds ions with no magnet at all",
      ],
      [
        "sector",
        "Electrostatic deflector",
        "E points to a centre and falls as 1/r: one energy bends round it",
      ],
      [
        "betatron",
        "Betatron (B that grows)",
        "a rising B drives electrons round by the field it induces",
      ],
      [
        "light",
        "Strong light wave",
        "a plane wave of E and B together: it pushes charges along",
        "#744210",
      ],
      [
        "linecharge",
        "Charged wire, end-on",
        "a long wire's field falls as 1/r",
      ],
      [
        "wireB",
        "Two rails with current",
        "wires along the top and bottom edges: B is strongest beside them",
      ],
      [
        "turning",
        "Turning electric field",
        "E of one strength whose direction goes round",
      ],
      [
        "chamber",
        "Chamber of matter",
        "air, water or lead: charges lose energy to its electrons and stop",
      ],
    ],
    "what stops them": [
      [
        "screen",
        "Detector screen",
        "drag to draw; counts where particles land",
      ],
      ["slit", "Slit", "a wall with a gap"],
      ["wall", "Absorbing wall", "stops whatever hits it"],
      [
        "foil",
        "Metal foil",
        "Rutherford scattering off its nuclei; gold at first, 0.4 µm thick",
      ],
    ],
    "ready made": [
      [
        "sheet",
        "Wide electron sheet",
        "nine electron guns in a column",
        "#744210",
      ],
      ["fan", "Fan of electrons", "seven directions at once"],
      [
        "mixed",
        "Mixed ion source (C-12, C-13, C-14)",
        "three carbons at one energy, for a mass spectrometer",
        "#975a16",
      ],
      [
        "fodo",
        "Four quadrupoles in a row",
        "in, out, in, out: together they focus both ways",
      ],
      [
        "chicane",
        "Four magnets that sidestep a beam",
        "slow particles take the longer way: it squeezes a bunch",
      ],
      [
        "catch",
        "Three screens in a row",
        "each with a gap but the last: how wide is the beam as it goes?",
      ],
    ],
  };
  const EXAMPLES = [
    "Mass spectrometer: neon isotopes",
    "Wien filter picks one speed",
    "Cyclotron",
    "Rutherford's gold foil",
    "Muons circle in a magnet and decay",
    "Penning trap holds an electron",
    "Electrons drift around a magnet (like the Van Allen belts)",
    "Space charge blows a beam apart",
    "Carbon dating: weigh C-12, C-13 and C-14",
    "An undulator makes electrons wiggle",
    "Protons stop in water (Bragg)",
    "Ions held by a swinging field (Paul trap)",
    "Carbon and gold foils side by side",
  ];
  const runs = new Map(), // id of a chamber → its running engine; "" is the open plane
    kin = new Map(); // id of a part of a beam → {f: what the engine knows it as, text, rel, home}
  const has = (c) => c.type === "vacuum",
    isPart = (c) => c.type === "bm";
  /**
   * The space that a part of the sheet stands for: its outline and the box round that, m on the plane. Where
   * its walls no longer close it keeps the last outline, and leaks. Null: the open plane.
   */
  const shapes = new Map();
  function geo(c) {
    const S = Spaces.round(c.x, c.y);
    let G = shapes.get(c.id);
    if (S) {
      if (G?.S !== S) {
        const X = S.P.map((p) => p[0]),
          Y = S.P.map((p) => p[1]),
          [x0, x1, y0, y1] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; // prettier-ignore
        G = { S, P: S.P, on: S.on, x0, x1, y0, y1, x: (x0 + x1) / 2, y: (y0 + y1) / 2, A: S.A }; // prettier-ignore
        shapes.set(c.id, G);
        // it goes along with its walls
        const m = Spaces.middle(S);
        if (m && !cdrag) [c.x, c.y] = m;
      }
      G.leaks = false;
    } else if (G) G.leaks = true;
    else {
      const [w, h] = BOX.map((v) => v * ckt.u);
      G = {
        P: [[c.x - w, c.y - h], [c.x + w, c.y - h], [c.x + w, c.y + h], [c.x - w, c.y + h]], // prettier-ignore
        on: [],
        x0: c.x - w,
        x1: c.x + w,
        y0: c.y - h,
        y1: c.y + h,
        x: c.x,
        y: c.y,
        A: 4 * w * h,
        leaks: true, // prettier-ignore
      };
      shapes.set(c.id, G);
    }
    return G;
  }
  /** width and height in grid steps */
  const size = (home) => {
    if (!home) return [2 * BOX[0], 2 * BOX[1]];
    const G = geo(home);
    return [(G.x1 - G.x0) / ckt.u, (G.y1 - G.y0) / ckt.u];
  };
  /** files and examples from when a chamber was one part: it gets walls like any others */
  function enclose() {
    for (const c of ckt.comps.filter(has)) {
      if (c.props.free) continue;
      c.props.free = true;
      c.y -= 0.8 * ckt.u;
      const [w, h] = BOX.map((v) => 2 * v * ckt.u);
      Spaces.box(c.x, c.y, w + 0.1, h + 0.1, c.props.wall ?? "steel");
    }
  }
  const engine = () => {
    const L = levelsNow() ?? window.levelSB?.(true);
    return L?.beam ?? null;
  };
  const SBnow = () => levelsNow();
  // ---------------------------------------------------------------- the place it stands in
  const PUMPED = 1e-4, // Pa: a good pump's vacuum
    WALL = {
      steel: { name: "steel", melts: 1700 },
      glass: { name: "glass", melts: 1093 }, // K: it goes soft
    },
    FULL = 1e4, // J/K: some 20 kg of it
    LIGHT = 900, // with a heat pump's coil in it: a lined box, whose walls hardly take part
    LOSES = [6, 0.6 * 0.3 * 5.670374419e-8]; // W/K to the air from 0.6 m², W/K⁴ as light
  // light and electric fields come in where all of it is glass; steel anywhere leads them away
  const glass = (c) => {
      const on = geo(c).on.filter((w) => w.type === "wall");
      return on.length > 0 && on.every((w) => w.props.mat === "glass");
    },
    wallOf = (c) => (glass(c) ? WALL.glass : WALL.steel);
  const DEEP = 0.25, // m into the page
    PUMP = 60; // L/s
  /** m³ in it, and what flows through its open door for each Pa: 116 m/s for the air of a room */
  const holds = (run) => run.k ** 2 * (geo(run.c).A / ckt.u ** 2) * DEEP,
    door = (run) => 116 * run.view * DEEP * 0.5;
  /** its pressure, temperature and heat go on by dt, and its beam is told what surrounds it */
  function stand(c, run, dt) {
    const room = Room.temp(run.at.x, run.at.y),
      J = run.warmth;
    run.warmth = 0;
    if (!c) {
      // the open plane: the air is the room's, and so is the heat
      run.T = room;
      run.P = Room.press();
      if (J > 0) Room.give(run.at.x, run.at.y, J);
      return feels(null, run);
    }
    const open = c.props.open || run.hole || geo(c).leaks;
    run.T ??= room;
    // the beam's heat, then what the wall gives the room
    if (dt > 0) {
      run.watts =
        (run.watts ?? 0) + (J / dt - (run.watts ?? 0)) * Math.min(1, dt / 0.5);
      const HOLDS = run.pump?.cold ? LIGHT : FULL;
      run.T += J / HOLDS;
      const [k, r] = LOSES,
        T = Math.min(run.T, 1e4),
        // the slope of the loss, so that a long step cannot overshoot
        cool =
          (k * (T - room) + r * (T ** 4 - room ** 4)) /
          (1 + (dt * (k + 4 * r * T ** 3)) / HOLDS);
      run.T -= (cool * dt) / HOLDS;
      // the room is outside: over the roof, not in the middle of what is closed
      const roof = geo(c).y1 + 0.25;
      Room.give(geo(c).x, roof, cool * dt);
      if (c.props.cool > 0) {
        // a cooler keeps it at a temperature, and brings what it takes out to the room
        const to = Math.min(run.T, c.props.cool) - run.T,
          d = to * Math.min(1, dt / 0.8);
        run.T += d;
        Room.give(geo(c).x, roof, -d * HOLDS * 0.01);
      } else if (run.T < Room.temp(c.x, c.y))
        // left to itself it warms up through its walls: sooner than in life, as it was cooled
        run.T += (Room.temp(c.x, c.y) - run.T) * Math.min(1, dt / (run.pump?.cold ? 200 : 2.5)); // prettier-ignore
      if (run.T > wallOf(c).melts) {
        run.T = wallOf(c).melts;
        if (!run.hole)
          toast("The beam has melted a wall round it: the air comes in.");
        run.hole = true;
      }
    }
    // V dP/dt = −S (P − P_pump), or C (P_room − P) when it is open and the pump is off
    const own = run.pump, // hoses that end in it (pumps.js): then its size on the page counts
      room3 = geo(c).A * DEEP;
    if (own?.S > 0) run.tight = true;
    const to = open
        ? Room.press()
        : own?.S > 0
          ? own.low
          : run.tight
            ? (run.dry ?? Room.press())
            : Math.min(c.props.P ?? PUMPED, Room.press()),
      rate = open
        ? door(run) / holds(run)
        : own?.S > 0
          ? own.S / room3
          : ((c.props.S ?? PUMP) * 1e-3) / holds(run);
    run.dry = to + ((run.dry ?? to) - to) * Math.exp(-dt * rate);
    // and what has boiled in it presses too
    run.P = run.dry + Phases.pressure(c, room3);
    feels(c, run);
  }
  /** the gas and the fields at a place */
  function feels(c, run) {
    // P = nkT; the density follows from the molar mass of air
    const n = run.P / (1.380649e-23 * run.T);
    run.gas = n > 0 ? { n, rho: (n * 28.965) / 6.02214076e26 / 1e3 } : null;
    const S = Fields.sources(c),
      lets = !c || glass(c), // electric fields too
      { x: X, y: Y } = run.at,
      // around a chamber its true size counts; on the open plane a thing is where it stands
      k = c ? 1 : ckt.u / perStep(run);
    if (
      S.boxes.length ||
      S.coils ||
      [S.charges, S.magnets, S.ends].some((l) => l.length)
    ) {
      const at = Fields.sum(S, X, Y);
      run.beside = Math.hypot(at[2], at[3]);
      const E = lets && Math.hypot(at[0], at[1]) > 0.1, // what bends no beam that could be seen is left out
        B = Math.abs(at[4]) > 1e-8;
      run.outside =
        E || B
          ? Object.assign(
              (x, y) => {
                const o = Fields.sum(S, X + k * x, Y + k * y);
                return lets ? [o[4], o[0], o[1]] : [o[4], 0, 0];
              },
              { E, B }
            )
          : null;
      run.shut = !lets && Math.hypot(at[0], at[1]);
    } else run.outside = run.beside = run.shut = null;
  }
  /**
   * What a part of a beam makes outside its own place `but` (a chamber, or null for the open plane):
   * charges through glass only, magnets through either.
   */
  function sources(c, but) {
    const out = { charges: [], ends: [] },
      f = isPart(c) && kin.get(c.id)?.f;
    if (!f || (f.k !== "charge" && f.k !== "dipole")) return out;
    const home = homeOf(c);
    if (home === but) return out;
    const G = home && geo(home),
      at = home ? [G.x + f.x, G.y + f.y] : [c.x, c.y];
    if (f.k === "dipole") out.ends.push([...at, f.mz]);
    else if (!home || glass(home)) out.charges.push([...at, f.Q]);
    return out;
  }
  /** and the screens, walls and foils, wherever they stand: pieces of a line from the part's middle */
  function stops(c) {
    const K = kin.get(c.id),
      f = K?.f;
    if (f?.x1 === undefined) return [];
    const k = ckt.u / scaleAt(homeOf(c)),
      a = [k * K.rel[0], k * K.rel[1]],
      b = [k * K.rel[2], k * K.rel[3]];
    if (f.k !== "slit") return [[...a, ...b]];
    const g = (k * f.gap) / 2,
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return [
      [...a, -g * u, -g * v],
      [g * u, g * v, ...b],
    ];
  }
  /** the spaces, for what moves or sounds in them: the box round each, its outline, and the air in it */
  const walls = () =>
    chambers().map((c) => {
      const run = runs.get(c.id),
        G = geo(c),
        out = Room.press();
      return {
        c,
        P: G.P,
        x0: G.x0,
        y0: G.y0,
        W: G.x1 - G.x0,
        H: G.y1 - G.y0,
        thick: 0.05,
        mat: glass(c) ? "glass" : "steel",
        // the air in it, of that around it
        air: out > 0 ? Math.min(1, (run?.P ?? c.props.P ?? PUMPED) / out) : 0,
      };
    });
  /** a copy of the engine that shares its laws and nothing else */
  function fresh(base, at) {
    return Object.assign(Object.create(base), {
      o: JSON.parse(base.o0),
      parts: [],
      things: [],
      view: 0.4,
      t: 0,
      ms: 6,
      pace: 1,
      slice: 0,
      // it is a steel box: what reaches a wall stays there (in widths of the chamber)
      c: at,
      walls: at ? [0.5, 0.5] : undefined,
      at: at ?? { x: 0, y: 0 },
      hitThings,
      cost: 0,
      nstep: 0,
      decays: 0,
      warmth: 0,
      sel: null,
      flash: null,
      fieldAvg: undefined,
      flowPool: undefined,
    });
  }
  /** runs f on the engine itself, whose lists are lent for it, and gives what f made */
  function made(base, run, f) {
    const keep = {
      o: base.o,
      view: base.view,
      parts: base.parts,
      things: base.things,
      t: base.t,
    };
    Object.assign(base, { o: run.o, view: run.view, parts: [], things: [] });
    try {
      f(base);
      return { view: base.view, parts: base.parts, things: base.things };
    } finally {
      Object.assign(base, keep);
    }
  }
  const lean = ({ sp, x, y, px, py, w }) => ({ sp, x, y, px, py, w });
  /** a thing as text, without where it is and what has happened to it */
  function text(f) {
    const { x, y, x1, y1, x2, y2, hits, n, big, acc, ...own } = f,
      at = x1 === undefined ? null : [(x1 + x2) / 2, (y1 + y2) / 2];
    if (at)
      own.rel = [x1 - at[0], y1 - at[1], x2 - at[0], y2 - at[1]].map(
        (v) => +v.toPrecision(12)
      );
    return JSON.stringify(own);
  }
  /** a thing from its text; null if the engine could not fly it */
  function read(t, base) {
    let f = null;
    try {
      f = JSON.parse(t);
    } catch {
      // nothing that could be read
    }
    const ok = Number.isFinite,
      flies = (q) => base.chargeOf(q.sp) !== 0;
    if (!f || typeof f.k !== "string") return null;
    if (f.rel && !(f.rel.length === 4 && f.rel.every(ok))) return null;
    if (f.k === "gun" && !(flies(f) && [f.KE, f.rate, f.ang].every(ok)))
      return null;
    if (
      f.k === "bunch" &&
      !(
        Array.isArray(f.list) &&
        f.list.every((q) => flies(q) && [q.x, q.y, q.px, q.py].every(ok))
      )
    )
      return null;
    return f;
  }
  function dataOf(c) {
    try {
      return JSON.parse(c.props.inside) ?? {};
    } catch {
      return {};
    }
  }
  /** the view and the clock of a chamber are kept in its part */
  const settle = (c, run) =>
    (c.props.inside = JSON.stringify({ view: run.view, k: run.k, o: run.o }));

  // ---------------------------------------------------------------- which place is it in
  const homes = () => (ckt.path.length ? [] : chambers());
  const within = (c, m) => {
    const G = geo(c);
    return m.x > G.x0 && m.x < G.x1 && m.y > G.y0 && m.y < G.y1 && Spaces.holds(G.P, m.x, m.y); // prettier-ignore
  };
  /** the chamber a part stands in; null: the open plane */
  const homeOf = (c) => chambers().find((x) => within(x, c)) ?? null;
  const contents = (c) => ckt.comps.filter((x) => isPart(x) && homeOf(x) === c);
  /** metres in a grid step of a place */
  const scaleAt = (home) => {
    if (!home) return 0.4 / size()[0];
    return runs.get(home.id)?.k ?? scaleIn(home);
  };
  /** the same as the open plane's, unless it was given a width of its own */
  const scaleIn = (home) => {
    const d = dataOf(home);
    return d.k > 0 ? d.k : d.view > 0 ? d.view / size(home)[0] : 0.4 / (2 * BOX[0]); // prettier-ignore
  };
  const partOf = (f, at, home) => {
    const k = scaleAt(home) / ckt.u,
      x = f.x ?? (f.x1 + f.x2) / 2,
      y = f.y ?? (f.y1 + f.y2) / 2,
      c = {
        id: "c" + ckt.next++,
        type: "bm",
        x: at.x + x / k,
        y: at.y + y / k,
        r: 0,
        props: { f: text(f) },
      };
    ckt.comps.push(c);
    return c;
  };
  /** particles put in by hand are one part: where each was, and how fast */
  const bunch = (list) => {
    const x = list.reduce((s, q) => s + q.x, 0) / list.length,
      y = list.reduce((s, q) => s + q.y, 0) / list.length;
    return {
      k: "bunch",
      x,
      y,
      list: list.map((q) => ({ ...lean(q), x: q.x - x, y: q.y - y })),
    };
  };
  /** a file from when a chamber kept its things to itself, or an example: they become parts */
  function unpack(c, d) {
    const f = [...(d.things ?? [])].filter(
      (q) =>
        q &&
        (q.x1 === undefined
          ? Number.isFinite(q.x) && Number.isFinite(q.y)
          : [q.x1, q.y1, q.x2, q.y2].every(Number.isFinite))
    );
    if (d.start?.length) f.push(bunch(d.start));
    for (const q of f) partOf(q, geo(c), c);
    return f.length === (d.things?.length ?? 0) + (d.start?.length ? 1 : 0);
  }
  /** nothing that flies is in it, nor was asked for */
  const plain = (c) => {
    const d = dataOf(c);
    return !c.props.want && !d.things && !d.start && !contents(c).length;
  };
  const plainly = (P) => P >= 1e3 ? `${+(P / 1e3).toPrecision(3)} kPa` : `${+P.toPrecision(2)} Pa`; // prettier-ignore
  /** the running engine of a chamber, or of the open plane (null); null while its page still loads */
  function of(c, whole) {
    if (c && !c.props.free) enclose();
    const id = c?.id ?? "";
    let run = runs.get(id);
    if (c && !run?.step && !whole && plain(c)) {
      // a space with nothing that flies in it: only its air and its walls count
      if (!run) runs.set(id, (run = { bare: true, warmth: 0, k: scaleIn(c), things: [], parts: [] })); // prettier-ignore
      fit(c, run);
      return run;
    }
    if (run?.bare) {
      const { T, P } = run;
      if (!engine()?.o0) return null;
      runs.delete(id);
      const next = of(c, true);
      return next && Object.assign(next, { T, P });
    }
    if (run && !c) return run;
    if (run && !c.props.want && run.key === c.props.inside) {
      fit(c, run);
      return run;
    }
    const base = engine();
    if (!base?.o0) return null;
    if (!run) {
      run = fresh(base, c);
      runs.set(id, run);
    }
    if (!c) return run;
    run.k ??= scaleIn(c);
    fit(c, run);
    if (c.props.want) {
      const f = base.presets.find((p) => p[0] === c.props.want)?.[1];
      delete c.props.want;
      if (f) {
        const old = new Set(contents(c)),
          m = made(base, run, f);
        ckt.comps = ckt.comps.filter((x) => !old.has(x));
        run.k = m.view / size(c)[0];
        fit(c, run);
        run.parts = [];
        settle(c, run);
        unpack(c, { things: m.things, start: m.parts.map(lean) });
      }
    } else {
      const d = dataOf(c);
      run.k = scaleIn(c);
      fit(c, run);
      for (const k in base.o)
        if (
          typeof d.o?.[k] === typeof base.o[k] &&
          (k !== "warp" || d.o[k] > 0)
        )
          run.o[k] = d.o[k];
      if (d.things || d.start || (c.props.inside && !d.o)) {
        settle(c, run);
        if (!unpack(c, d) || !d.o)
          toast("Something in this space was damaged and is left out.");
      }
    }
    settle(c, run);
    run.key = c.props.inside;
    return run;
  }
  /** its engine is as wide as it is now, however its walls were moved */
  function fit(c, run) {
    const G = geo(c),
      [w, h] = size(c);
    run.c = c;
    run.at = G;
    run.view = run.k * w;
    run.walls = [0.5, h / w / 2];
  }
  /** every part of a beam is given to the engine of the place it stands in */
  /** where every wall of a space has gone, it is the open plane again */
  function forget() {
    const gone = ckt.comps.filter((c) => {
      if (!has(c) || cdrag) return false;
      const G = geo(c);
      return G.leaks && G.on.length && !G.on.some((w) => ckt.comps.includes(w) || parts.includes(w)); // prettier-ignore
    });
    if (!gone.length) return;
    ckt.comps = ckt.comps.filter((c) => !gone.includes(c));
    for (const c of gone) shapes.delete(c.id);
  }
  function gather() {
    enclose();
    forget();
    const cs = chambers(),
      lists = new Map();
    for (const id of runs.keys())
      if (id && !cs.some((c) => c.id === id)) runs.delete(id);
    // chambers first: an old file or an example puts its parts on the plane
    for (const c of cs) if (!of(c)) return false;
    const all = ckt.comps.filter(isPart);
    if (!all.length && !cs.length) {
      kin.clear();
      runs.clear();
      return false;
    }
    const base = all.length ? engine() : null;
    if (all.length && !base?.o0) return false;
    const here = new Set();
    for (const c of ckt.comps.filter(isPart)) {
      here.add(c.id);
      let K = kin.get(c.id);
      if (!K || K.text !== c.props.f) {
        const f = read(c.props.f, base);
        if (!f) {
          ckt.comps = ckt.comps.filter((x) => x !== c);
          toast("A damaged part of a beam is left out.");
          continue;
        }
        const { rel, ...own } = f;
        // the same thing with other values keeps what it has counted
        const was = K?.f.k === f.k ? K.f : null;
        if (!was) Object.assign(own, own.k === "gun" ? { acc: 0 } : null);
        if (rel && !was?.hits) Object.assign(own, { hits: [], n: 0, big: 0 });
        K = { ...K, f: Object.assign(was ?? {}, own), rel, text: c.props.f };
        kin.set(c.id, K);
        K.new = true;
      }
      if (c.r) spin(c, K);
      const home = homeOf(c),
        run = of(home),
        id = home?.id ?? "";
      if (!run) return false;
      if (!home && !lists.has("") && !run.things.length)
        // the open plane is measured from the first thing that stands on it
        run.at = { x: c.x, y: c.y };
      const [x, y] = into(home, run, c),
        f = K.f;
      if (K.rel) {
        f.x1 = x + K.rel[0];
        f.y1 = y + K.rel[1];
        f.x2 = x + K.rel[2];
        f.y2 = y + K.rel[3];
      } else {
        const far = Math.hypot(x - f.x, y - f.y);
        if (
          f.k === "bunch" &&
          (K.new || K.home !== id || far > 1e-6 * run.view)
        ) {
          for (const r of runs.values())
            r.parts = r.parts.filter((p) => p.of !== c.id);
          Object.assign(f, { x, y });
          sow(run, c.id, f);
        }
        f.x = x;
        f.y = y;
      }
      K.home = id;
      K.new = false;
      if (!lists.has(id)) lists.set(id, []);
      if (f.k !== "bunch") lists.get(id).push(f);
    }
    for (const id of kin.keys())
      if (!here.has(id)) {
        for (const r of runs.values())
          r.parts = r.parts.filter((p) => p.of !== id);
        kin.delete(id);
      }
    const one = ckt.sel.size === 1 && kin.get([...ckt.sel][0])?.f;
    for (const [id, run] of runs) {
      run.things = lists.get(id) ?? [];
      run.sel = run.things.find((f) => f === one) ?? null;
    }
    if (runs.has("") && !lists.has("")) runs.delete("");
    return true;
  }
  /** a quarter turn of the part is one of what it does */
  function spin(c, K) {
    const f = K.f;
    for (let i = (((c.r ?? 0) % 4) + 4) % 4; i; i--) {
      if (f.ang !== undefined) f.ang += Math.PI / 2;
      if (K.rel) K.rel = [-K.rel[1], K.rel[0], -K.rel[3], K.rel[2]];
      if (f.w !== undefined) [f.w, f.h] = [f.h, f.w];
      if (f.list)
        f.list = f.list.map((q) => ({
          ...q,
          x: -q.y,
          y: q.x,
          px: -q.py,
          py: q.px,
        }));
    }
    c.r = 0;
    write(c, K);
  }
  /** what was changed on the thing goes back into its part */
  function write(c, K) {
    const f = K.f;
    if (K.rel)
      [f.x1, f.y1, f.x2, f.y2] = [
        (f.x ?? 0) + K.rel[0],
        (f.y ?? 0) + K.rel[1],
        (f.x ?? 0) + K.rel[2],
        (f.y ?? 0) + K.rel[3],
      ];
    c.props.f = K.text = text(f);
  }
  function sow(run, id, f) {
    for (const q of f.list)
      Object.assign(run.spawn(q.sp, f.x + q.x, f.y + q.y, 0, 0, q.w), {
        px: q.px,
        py: q.py,
        of: id,
      });
  }
  /** from the start again */
  function fly(run) {
    run.parts = [];
    run.warmth = run.watts = 0;
    run.T = run.P = run.dry = run.tight = run.hole = undefined;
    run.t = run.decays = 0;
    for (const f of run.things) {
      if (f.k === "gun") f.acc = 0;
      if (f.hits) Object.assign(f, { hits: [], n: 0, big: 0 });
    }
    for (const [id, K] of kin)
      if (K.f.k === "bunch" && runs.get(K.home) === run) sow(run, id, K.f);
  }
  /** what a program has changed in the list of a chamber's things becomes parts, too */
  function kept(c, run) {
    run.k = run.view / size(c)[0];
    const list = new Set(run.things),
      mine = contents(c);
    for (const x of mine) {
      const K = kin.get(x.id);
      if (!K || K.f.k === "bunch") continue;
      if (!list.delete(K.f)) ckt.comps = ckt.comps.filter((o) => o !== x);
      else back(x, K, c, run);
    }
    for (const f of list) {
      const x = partOf(f, geo(c), c),
        { rel } = JSON.parse(x.props.f);
      kin.set(x.id, { f, rel, text: x.props.f, home: c.id });
    }
    settle(c, run);
    run.key = c.props.inside;
  }
  /** a thing's place and values, as its part has them */
  function back(x, K, home, run) {
    const f = K.f,
      X = f.x1 === undefined ? f.x : (f.x1 + f.x2) / 2,
      Y = f.y1 === undefined ? f.y : (f.y1 + f.y2) / 2,
      [px, py] = outOf(home, run, X, Y);
    x.x = px;
    x.y = py;
    x.props.f = K.text = text(f);
    if (K.rel) K.rel = JSON.parse(K.text).rel;
  }
  const chambers = () => ckt.comps.filter(has);
  const nearest = (at) =>
    chambers().reduce(
      (b, c) =>
        !b ||
        Math.hypot(c.x - at.x, c.y - at.y) < Math.hypot(b.x - at.x, b.y - at.y)
          ? c
          : b,
      null
    );

  // ---------------------------------------------------------------- places
  const perStep = (run) => (run.c ? run.k : run.view / size()[0]); // its metres in a grid step
  /** its own metres of a point on the plane */
  const into = (home, run, m) => {
    const k = perStep(run) / ckt.u;
    return [(m.x - run.at.x) * k, (m.y - run.at.y) * k];
  };
  const outOf = (home, run, x, y) => {
    const k = perStep(run) / ckt.u;
    return [run.at.x + x / k, run.at.y + y / k];
  };
  const seen = (c) =>
    c.x > view[0] && c.x < view[1] && c.y > view[2] && c.y < view[3];
  /** a part of a beam put on the plane, where it is dropped */
  function put(k, m) {
    if (ckt.path.length)
      return toast("A beam does not fit in a chip: go back first.");
    remember();
    const chosen = ckt.sel.size === 1 && compBy([...ckt.sel][0]),
      home = m.free
        ? (chosen && has(chosen) && chosen) ||
          (chosen && isPart(chosen) && homeOf(chosen)) ||
          chambers().find(seen) ||
          null
        : homeOf(m);
    ckt.selWire = null;
    selected = null;
    const go = (tries) => {
      if (!engine()?.o0) return tries && setTimeout(() => go(tries - 1), 120);
      const run = of(home);
      if (!home && !run.things.length) run.at = { x: m.x, y: m.y };
      const [x, y] = home && m.free ? spot(run) : into(home, run, m);
      ckt.sel = new Set(add(home, run, k, x, y).map((c) => c.id));
      gather();
      if (!home && Room.press() > 1)
        toast(
          "In the air a beam is over at once. Build a box round it, click in the box, and take its air out."
        );
      Ease.mark();
      editedCircuit();
      renderPanel();
    };
    go(200);
  }
  /** the free place nearest to the middle */
  function spot(run) {
    for (let r = 0; r < 5; r++)
      for (let i = 0; i < (8 * r || 1); i++) {
        const a = (2 * Math.PI * i) / (8 * r || 1) + Math.PI,
          x = 0.11 * r * run.view * Math.cos(a),
          y = 0.065 * r * run.view * Math.sin(a);
        if (
          run.things.every(
            (f) =>
              Math.hypot((f.x ?? f.x1) - x, (f.y ?? (f.y1 + f.y2) / 2) - y) >
              0.06 * run.view
          )
        )
          return [x, y];
      }
    return [0, 0];
  }
  function add(home, run, k, x, y) {
    const m = made(engine(), run, (B) => B.place(k, x, y, 0, 0, false)),
      list = [...m.things];
    if (m.parts.length) list.push(bunch(m.parts));
    return list.map((f) => partOf(f, run.at, home));
  }

  // ---------------------------------------------------------------- the hand
  /** how far a part reaches, in grid steps from its middle */
  function box(c) {
    const K = kin.get(c.id);
    let f = K?.f,
      rel = K?.rel;
    if (!f)
      try {
        f = JSON.parse(c.props.f);
        rel = f.rel;
      } catch {
        f = {};
      }
    const k = scaleAt(homeOf(c)),
      l = f.list,
      w = rel
        ? Math.abs(rel[0])
        : l
          ? Math.max(...l.map((q) => Math.abs(q.x)))
          : (f.R ?? (f.w ?? 0) / 2),
      h = rel
        ? Math.abs(rel[1])
        : l
          ? Math.max(...l.map((q) => Math.abs(q.y)))
          : (f.R ?? (f.h ?? 0) / 2);
    return [Math.max(0.6, w / k), Math.max(0.6, h / k)];
  }
  /** is a point on it; a screen that stands askew is as thin as any other */
  function over(c, [x, y]) {
    const [hx, hy] = box(c).map((v) => v * ckt.u),
      dx = x - c.x,
      dy = y - c.y;
    if (Math.abs(dx) > hx || Math.abs(dy) > hy) return false;
    // what reaches through the wall is not seen there
    const home = homeOf(c);
    if (home && !within(home, { x, y })) return false;
    const K = kin.get(c.id);
    if (!K?.rel) return !(K?.f.R > 0) || Math.hypot(dx, dy) < hx;
    const k = ckt.u / scaleAt(home),
      [a, b] = [k * K.rel[2], k * K.rel[3]];
    return Math.abs(dx * b - dy * a) / (Math.hypot(a, b) || 1) < 0.6 * ckt.u;
  }
  /** what can be pulled on the thing that is chosen: [name, x, y] */
  function handles(run) {
    const f = run.sel,
      L = run.view;
    if (!f) return [];
    if (f.x1 !== undefined)
      return [
        ["a", f.x1, f.y1],
        ["b", f.x2, f.y2],
      ];
    if (f.k === "gun")
      return [
        [
          "aim",
          f.x + 0.09 * L * Math.cos(f.ang),
          f.y + 0.09 * L * Math.sin(f.ang),
        ],
      ];
    if (f.w !== undefined) return [["size", f.x + f.w / 2, f.y - f.h / 2]];
    if (f.R !== undefined) return [["R", f.x + f.R, f.y]];
    return [];
  }
  /** a round handle of the chosen part under the pointer */
  function grab(m) {
    const c = ckt.sel.size === 1 && compBy([...ckt.sel][0]);
    if (!c || !isPart(c) || ckt.path.length || !gather()) return null;
    const home = homeOf(c),
      run = of(home);
    if (!run?.sel) return null;
    const [x, y] = into(home, run, m),
      px = calcHost.clientWidth / (view[1] - view[0]),
      s = (px * ckt.u) / perStep(run),
      h = handles(run).find((q) => Math.hypot(q[1] - x, q[2] - y) * s < 11);
    return h ? { kind: "vac", c, run, home, h: h[0], K: kin.get(c.id) } : null;
  }
  function pull(d, m) {
    if (!d.held) {
      remember();
      d.held = true;
    }
    const [x, y] = into(d.home, d.run, m),
      f = d.K.f,
      L = d.run.view;
    if (d.h === "a") [f.x1, f.y1] = [x, y];
    else if (d.h === "b") [f.x2, f.y2] = [x, y];
    else if (d.h === "aim") f.ang = Math.atan2(y - f.y, x - f.x);
    else if (d.h === "R") f.R = Math.max(L / 50, Math.hypot(x - f.x, y - f.y));
    else if (d.h === "size") {
      f.w = Math.max(L / 50, 2 * Math.abs(x - f.x));
      f.h = Math.max(L / 50, 2 * Math.abs(y - f.y));
    }
    back(d.c, d.K, d.home, d.run);
    return true;
  }

  // ---------------------------------------------------------------- the picture
  const outline = (m, G) => {
    octx.beginPath();
    G.P.forEach((p, i) => octx[i ? "lineTo" : "moveTo"](...m.px(...p)));
    octx.closePath();
  };
  /** the spaces that have air of their own, behind all that is in them: the less air, the deeper */
  function boxes(m) {
    if (ckt.path.length) return;
    const o = octx;
    for (const c of chambers()) {
      const G = geo(c),
        run = runs.get(c.id),
        out = Room.press(),
        gone = out > 0 ? 1 - Math.min(1, (run?.P ?? c.props.P ?? PUMPED) / out) : 0, // prettier-ignore
        cold = run?.T ? Math.max(0, Math.min(1, (Room.temp(G.x, G.y) - run.T) / 200)) : 0, // prettier-ignore
        chosen = ckt.sel.has(c.id);
      o.save();
      outline(m, G);
      if (gone > 0.01) {
        o.fillStyle = `rgba(93, 82, 190, ${0.13 * gone})`;
        o.fill();
      }
      if (cold > 0.01) {
        // frost, thickest at the walls
        o.clip();
        o.strokeStyle = `rgba(110, 190, 235, ${0.16 * cold})`;
        for (const l of [10, 22, 38]) {
          o.lineWidth = l;
          o.stroke();
        }
      }
      o.restore();
      if (chosen) {
        outline(m, G);
        o.strokeStyle = SEL;
        o.lineWidth = 2;
        o.setLineDash([6, 5]);
        o.stroke();
        o.setLineDash([]);
      }
    }
  }
  function draw(c, X, Y, k) {
    const o = octx,
      run = of(c),
      G = geo(c),
      k1 = k / ckt.u,
      // of its box, on the page
      [x0, y0] = [X + (G.x0 - c.x) * k1, Y - (G.y1 - c.y) * k1],
      [W, H] = [(G.x1 - G.x0) * k1, (G.y1 - G.y0) * k1];
    if (!run) return;
    o.save();
    if (
      W > 150 &&
      layers.labels !== false &&
      (ckt.sel.has(c.id) || contents(c).length || run.P < 5e4 || run.T < 250)
    ) {
      // prettier-ignore
      const S = SBnow(),
        words = [c.props.name, geo(c).leaks ? "open to the air" : plainly(run.P ?? 101325)]; // prettier-ignore
      if (Math.abs((run.T ?? 293) - Room.temp(G.x, G.y)) > 3) words.push(`${Math.round(run.T)} K`); // prettier-ignore
      const rim = Vacuum.wallsOf(c)?.length ? 0.05 * k1 : 0; // the walls are 10 cm thick
      o.fillStyle = INK;
      o.globalAlpha = 0.75;
      o.textBaseline = "top";
      o.textAlign = "left";
      o.font = "12px system-ui";
      o.fillText(
        words.filter(Boolean).join(" · "),
        x0 + 12 + rim,
        y0 + 10 + rim
      );
      if (contents(c).length) {
        // its own size and clock: not those of the plane around it
        const p = 10 ** Math.floor(Math.log10(run.view / 4)),
          l = (p / run.view) * W;
        o.textAlign = "right";
        if (W > 360) o.fillText(S.plain(run.clock()).split(" (")[0], x0 + W - l - 24, y0 + 10); // prettier-ignore
        o.fillRect(x0 + W - l - 12, y0 + 26, l, 2);
        o.textAlign = "center";
        o.fillText(S.si(p, "m"), x0 + W - l / 2 - 12, y0 + 10);
      }
    }
    o.globalAlpha = 1;
    if (run.bare) return o.restore();
    o.beginPath();
    G.P.forEach(([x, y], i) => o[i ? "lineTo" : "moveTo"](X + (x - c.x) * k1, Y - (y - c.y) * k1)); // prettier-ignore
    o.closePath();
    o.clip();
    o.translate(x0, y0);
    paint(run, W, H, W / run.view, k);
    o.restore();
  }
  /** all that flies and stands in one place; the middle of the engine's plane is at (W/2, H/2) */
  function paint(run, W, H, s, k) {
    const o = octx,
      S = SBnow(),
      show = { ...S.show };
    o.textBaseline = "alphabetic";
    Object.assign(S.show, {
      labels: layers.labels !== false && k > 7,
      fields: layers.E || layers.B,
      flow: layers.flow,
    });
    try {
      S.drawFields(run, o, W, H, s);
      run.draw(o, W, H, s);
    } finally {
      Object.assign(S.show, show);
    }
    for (const [id, K] of kin) {
      const f = K.f;
      if (!ckt.sel.has(id) || runs.get(K.home) !== run) continue;
      const x = W / 2 + (f.x ?? (f.x1 + f.x2) / 2) * s,
        y = H / 2 - (f.y ?? (f.y1 + f.y2) / 2) * s;
      o.strokeStyle = SEL;
      o.lineWidth = 2;
      if (f.k === "bunch" || (ckt.sel.size > 1 && f.w === undefined && !f.R)) {
        o.beginPath();
        o.arc(x, y, Math.max(8, 0.8 * k), 0, 7);
        o.stroke();
      } else if (ckt.sel.size > 1 && f.w !== undefined)
        o.strokeRect(x - (f.w * s) / 2, y - (f.h * s) / 2, f.w * s, f.h * s);
      else if (ckt.sel.size > 1) {
        o.beginPath();
        o.arc(x, y, f.R * s, 0, 7);
        o.stroke();
      }
    }
    for (const [, x, y] of handles(run)) {
      o.beginPath();
      o.arc(W / 2 + x * s, H / 2 - y * s, 5, 0, 7);
      o.fillStyle = "#fff";
      o.fill();
      o.strokeStyle = SEL;
      o.lineWidth = 2;
      o.stroke();
    }
  }
  /** the beams that stand on the open plane, once for each picture: with the first of their parts */
  function drawOpen(m, c, k) {
    const run = runs.get("");
    if (!run || ckt.path.length || kin.get(c.id)?.f !== firstOpen()) return;
    const [X, Y] = m.px(run.at.x, run.at.y),
      S = SBnow(),
      scr = S.scr;
    octx.save();
    S.scr = [calcHost.clientWidth, calcHost.clientHeight];
    try {
      paint(run, 2 * X, 2 * Y, k / perStep(run), k);
    } finally {
      S.scr = scr;
      octx.restore();
    }
  }
  const firstOpen = () => {
    for (const c of ckt.comps) {
      const K = isPart(c) && kin.get(c.id);
      if (K && K.home === "") return K.f;
    }
    return null;
  };
  /** what of the machines stands in a beam's way, in the metres of its place */
  function hitThings(p) {
    Object.getPrototypeOf(this).hitThings.call(this, p);
    if (p.dead) return;
    if (this.c) {
      // the walls that close it round
      const k = this.k / ckt.u,
        G = geo(this.c);
      if (
        G.P.length !== 4 ||
        G.S?.on.length !== 4 ||
        G.A < 0.999 * (G.x1 - G.x0) * (G.y1 - G.y0)
      )
        if (!Spaces.holds(G.P, G.x + p.x / k, G.y + p.y / k)) {
          // prettier-ignore
          p.dead = true;
          return;
        }
    }
    for (const b of this.solids ?? []) {
      const [d] = SBnow().segDist(b.x, b.y, p.ox, p.oy, p.x, p.y);
      if (!(d < b.r)) continue;
      // it was in it from the start: its source stands in a ball
      p.dead = true;
      b.J[0] += p.many * p.px;
      b.J[1] += p.many * p.py;
      return;
    }
  }
  function step(dt) {
    if (!gather()) return;
    const all = [...runs];
    for (const [id, run] of all) {
      const c = id ? compBy(id, ckt) : null;
      run.ms = 7 / all.length;
      stand(c, run, dt);
      const k = perStep(run) / ckt.u;
      run.solids = Meet.balls()
        .filter(
          ({ at }) => at && (c ? within(c, { x: at[0], y: at[1] }) : true)
        )
        .map(({ b, at }) => {
          const [x, y] = into(c, run, { x: at[0], y: at[1] });
          return { b, x, y, r: b.r * k, J: [0, 0] };
        });
      if (run.bare) continue;
      run.step(dt);
      for (const s of run.solids) if (s.J[0] || s.J[1]) Meet.push(s.b, ...s.J);
    }
  }
  function reset() {
    for (const run of runs.values()) fly(run);
  }

  // ---------------------------------------------------------------- the panel
  /** a row from the engine: a slider, a choice, a tick or a button; `save` keeps what it has changed */
  function control(save, s, o, box) {
    const get = s.get ?? (() => o[s.k]),
      set = s.set ?? ((v) => (o[s.k] = v)),
      S = SBnow(),
      line = document.createElement("label"),
      words = document.createElement("span");
    const done = (again) => {
      save();
      if (again) renderPanel();
    };
    if (s.button) {
      const b = document.createElement("button");
      b.innerHTML = (S?.math ?? ((x) => x))(s.label);
      b.onclick = () => {
        remember();
        s.button();
        done(true);
      };
      return box.append(b);
    }
    line.className = "vrow";
    words.innerHTML = (S?.math ?? ((x) => x))(s.label);
    line.append(words);
    if (s.check) {
      const el = document.createElement("input");
      el.type = "checkbox";
      el.checked = get();
      el.onchange = () => {
        remember();
        set(el.checked);
        done(true);
      };
      line.prepend(el);
    } else if (s.select) {
      const el = document.createElement("select");
      for (const [v, t] of s.select) el.append(new Option(t, v));
      el.value = get();
      el.onchange = () => {
        remember();
        set(s.num ? +el.value : el.value);
        done(true);
      };
      line.append(el);
    } else {
      const el = document.createElement("input"),
        out = document.createElement("i"),
        log = s.log,
        toV = (u) => {
          const v = log
            ? s.min * (s.max / s.min) ** (u / 1000)
            : s.min + ((s.max - s.min) * u) / 1000;
          return s.step && !log ? Math.round(v / s.step) * s.step : v;
        },
        toU = (v) =>
          log
            ? (1000 * Math.log(v / s.min)) / Math.log(s.max / s.min)
            : (1000 * (v - s.min)) / (s.max - s.min),
        say = (v) => (out.innerHTML = s.f ? s.f(v) : v);
      el.type = "range";
      el.min = 0;
      el.max = 1000;
      el.step = "any";
      el.value = toU(get());
      say(get());
      let held = false;
      el.oninput = () => {
        if (!held) remember();
        held = true;
        const v = toV(+el.value);
        set(v);
        save();
        say(v);
      };
      el.onchange = () => {
        held = false;
        done(false);
      };
      line.append(out, el);
    }
    box.append(line);
  }
  const head = (box, t) => {
    const h = document.createElement("h4");
    h.textContent = t;
    box.append(h);
  };
  function panel(c, box, button) {
    if (!has(c) && !isPart(c)) return;
    if (!gather()) {
      setTimeout(() => gather() && renderPanel(), 300);
      return;
    }
    const more = document.createElement("div"),
      read = document.createElement("div");
    more.className = "vac";
    read.className = "vac";
    read.id = "vacRead";
    if (isPart(c)) ofPart(c, more);
    else ofChamber(c, more, box, button);
    box.append(more, read);
    live(c);
  }
  function ofPart(c, more) {
    const home = homeOf(c),
      run = of(home),
      K = kin.get(c.id);
    if (!K) return;
    for (const s of K.f.k === "bunch" ? [] : (run.props(K.f) ?? []))
      control(() => back(c, K, home, run), s, K.f, more);
    const p = document.createElement("p");
    p.className = "note";
    p.textContent = home
      ? `It stands in ${home.props.name || "a closed space"}, where a click sets the air and the cold.`
      : Room.press() > 1
        ? "It stands in the air of the room, where a beam is over at once. Build a box of walls round it, click in the box, and take the air out."
        : "There is no air here: a beam flies as it is.";
    more.append(p);
  }
  function ofChamber(c, more, box, button) {
    const run = of(c),
      pick = document.createElement("select");
    pick.append(new Option("choose…", ""));
    for (const n of EXAMPLES) pick.append(new Option(n, n));
    pick.onchange = () => {
      remember();
      c.props.want = pick.value;
      of(c);
      fly(run);
      gather();
      renderPanel();
    };
    const set = (o) => () => {
      remember();
      Object.assign(c.props, o);
      delete c.fresh;
      renderPanel();
    };
    if ((c.props.P ?? PUMPED) > 1e4)
      button(box, "Take the air out", set({ P: PUMPED, open: false }));
    else button(box, "Let the air in", set({ P: 101325 }));
    if (c.props.cool) button(box, "Stop cooling it", set({ cool: 0 }));
    else button(box, "Cool it to 77 K", set({ cool: 77 }));
    if (Vacuum.wallsOf(c)?.length)
      button(box, "Choose the whole box", () => {
        ckt.sel = new Set(Vacuum.wallsOf(c).map((w) => w.id).filter((id) => compBy(id))); // prettier-ignore
        renderPanel();
      });
    if (!run.bare) button(box, "Start again", () => fly(run));
    button(box, "Empty it", () => {
      remember();
      const out = new Set(contents(c));
      ckt.comps = ckt.comps.filter((x) => !out.has(x));
      run.parts = [];
      gather();
      renderPanel();
    });
    const first = document.createElement("label");
    first.className = "vrow";
    first.append(
      Object.assign(document.createElement("span"), {
        textContent: "fill it with",
      }),
      pick
    );
    more.append(first);
    const p = c.props,
      save = () => {
        settle(c, run);
        run.key = p.inside;
      };
    for (const s of [
      {
        label: "pressure that the pump keeps",
        min: 1e-7,
        max: 101325,
        log: true,
        get: () => p.P ?? PUMPED,
        set: (v) => (p.P = v),
        f: plainly,
      },
      {
        label: "a cooler keeps it at",
        min: 0.01,
        max: 300,
        log: true,
        get: () => p.cool || 300,
        set: (v) => (p.cool = v > 295 ? 0 : v),
        f: (v) => (v > 295 ? "as warm as the room" : `${v.toPrecision(3)} K`),
      },
      {
        label: "gas that the pump takes in a second",
        min: 1,
        max: 1000,
        log: true,
        get: () => p.S ?? PUMP,
        set: (v) => (p.S = v),
        f: (v) => `${v.toPrecision(3)} L`,
      },
      {
        label: "open to the air of the room",
        check: true,
        get: () => !!p.open,
        set: (v) => (p.open = v),
      },
    ])
      control(save, s, p, more);
    for (const s of run.bare ? [] : run.env())
      control(
        save,
        s.label !== "view width"
          ? s
          : {
              ...s,
              label: "width of this space in truth",
              // no narrower than what stands in it
              min: Math.max(s.min, narrowest(c, run)),
              set(v) {
                run.k = v / size(c)[0];
                fit(c, run);
                for (const x of contents(c)) back(x, kin.get(x.id), c, run);
              },
            },
        run.o,
        more
      );
  }
  /** the width at which the outermost of its parts would touch the wall */
  const narrowest = (c, run) =>
    contents(c).reduce(
      (m, x) =>
        Math.max(
          m,
          (2.002 * run.view * Math.abs(x.x - run.at.x)) / (size(c)[0] * ckt.u),
          (2.002 * run.view * Math.abs(x.y - run.at.y)) / (size(c)[1] * ckt.u)
        ),
      0
    );
  const NAMES = Object.fromEntries(
    Object.values(ITEMS)
      .flat()
      .map((i) => [i[0], i[1]])
  );
  const nameOf = (f) =>
    f.k === "bunch"
      ? f.list.length > 1
        ? `${f.list.length} charges, let go at rest or moving`
        : "Single charge"
      : (SBnow().beam?.nameOf(f) ?? NAMES[f.k] ?? f.k);
  /** what its place is like, as rows of a table */
  function around(run) {
    const { si } = SBnow(),
      rows = [],
      p = run.parts.find((q) => !q.dead);
    if (run.P !== undefined) rows.push(["pressure", si(run.P, "Pa")]);
    if (p && run.gas)
      rows.push([
        "way between two hits on its gas",
        si(SBnow().more.gas.free(p, run.gas), "m"),
      ]);
    if (run.T)
      rows.push([
        runs.get("") === run ? "temperature" : "its walls",
        `${(run.T - 273.15).toFixed(1)} °C`,
      ]);
    if (run.watts > 1e-12)
      rows.push(["heat from the beam", si(run.watts, "W")]);
    if (run.outside?.B)
      rows.push(["magnetic field from outside", si(run.outside(0, 0)[0], "T")]);
    if (run.outside?.E)
      rows.push([
        "electric field from outside",
        si(Math.hypot(...run.outside(0, 0).slice(1)), "V/m"),
      ]);
    if (run.shut > 1e-6)
      rows.push(["electric field its steel keeps out", si(run.shut, "V/m")]);
    if (p && run.beside > 1e-12)
      rows.push([
        `field of magnets beside it, ${si(run.beside, "T")}, lies in the page and bends the beam out of it with a radius of`,
        si(Math.hypot(p.px, p.py) / (Math.abs(p.q) * run.beside), "m"),
      ]);
    return `<h3>Its place</h3><table>${rows
      .map(([a, b]) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`)
      .join("")}</table>`;
  }
  /** the engine of the place that a chamber is, or that a part stands in */
  const runOf = (c) =>
    has(c) ? of(c) : isPart(c) && gather() ? of(homeOf(c)) : null;
  /** its readings, set as mathematics */
  function live(c) {
    const el = document.getElementById("vacRead"),
      run = runOf(c);
    if (el && run?.bare)
      el.innerHTML = `<h3>In it</h3><table><tr><td>pressure</td><td class="num">${plainly(run.P ?? 101325)}</td></tr><tr><td>temperature</td><td class="num">${(run.T ?? 293).toFixed(1)} K</td></tr></table>`; // prettier-ignore
    else if (el && run)
      el.innerHTML = SBnow().math(around(run) + run.readout());
  }
  function equations(c, box) {
    const run = runOf(c);
    if (!run) return;
    const tells = has(c)
      ? [
          [
            "The air in it: what the pump takes, or what comes through its door",
            String.raw`V\frac{dP}{dt}=-S\left(P-P_{\mathrm{pump}}\right)\qquad V\frac{dP}{dt}=C\left(P_{\mathrm{room}}-P\right)`,
          ],
        ]
      : [];
    for (const [t, tex] of [...tells, ...(run.bare ? [] : run.eqs())]) {
      const p = document.createElement("p"),
        d = document.createElement("div");
      p.className = "note";
      p.textContent = t;
      d.className = "eq";
      katex.render(tex, d, { displayMode: true, throwOnError: false });
      box.append(p, d);
    }
  }
  /** a chamber for things that stood on the engine itself */
  function adopt(base) {
    const m = beamUser(),
      c = addComp("vacuum", snap(m.x), snap(m.y + (BOX[1] + 5) * ckt.u));
    c.props.inside = JSON.stringify({
      view: base.view,
      o: base.o,
      things: base.things,
    });
  }
  const beamUser = () =>
    ckt.comps.find((c) => c.type === "bcoil" || c.type === "cup");
  /** brings a chamber into sight; the one nearest to a part that works with it */
  function show(from) {
    let c = nearest(
      from ?? { x: (view[0] + view[1]) / 2, y: (view[2] + view[3]) / 2 }
    );
    if (!c) {
      remember();
      const m = from
        ? { x: from.x, y: from.y + (BOX[1] + 4) * ckt.u }
        : Ribbon.middle();
      c = addComp("vacuum", snap(m.x), snap(m.y), { want: EXAMPLES[0] });
      editedCircuit();
    }
    ckt.sel = new Set([c.id]);
    selected = null;
    const w = (BOX[0] + 2) * ckt.u,
      h = (BOX[1] + 1.5) * ckt.u,
      b = [c.x - w, c.x + w, c.y - h, c.y + h];
    if (from) {
      b[0] = Math.min(b[0], from.x - 1);
      b[1] = Math.max(b[1], from.x + 1);
      b[2] = Math.min(b[2], from.y - 1);
      b[3] = Math.max(b[3], from.y + 1);
    }
    fitBounds(b);
    renderPanel();
  }

  // ---------------------------------------------------------------- pictures on the shelf
  function glyph(c, k, col = "#4a5568") {
    const fill = (f) => {
      c.save();
      c.fillStyle = f;
      c.fill();
      c.restore();
    };
    const dots = () => {
      c.rect(-1.7, -1.1, 3.4, 2.2);
      for (const x of [-1, 0, 1])
        for (const y of [-0.5, 0.5]) {
          c.moveTo(x + 0.18, y);
          c.arc(x, y, 0.18, 0, 7);
        }
    };
    const arrow = (x, y, u, v, h = 0.3) => {
      const n = Math.hypot(u, v),
        a = u / n,
        b = v / n;
      line(c, x, y, x + u, y + v);
      line(
        c,
        x + u - h * (a + b),
        y + v - h * (b - a),
        x + u,
        y + v,
        x + u - h * (a - b),
        y + v - h * (b + a)
      );
    };
    if (k.startsWith("gun")) {
      c.rect(-1.8, -0.5, 1.3, 1);
      fill("#2d3748");
      arrow(-0.4, 0, 2, 0);
      c.stroke();
      c.beginPath();
      c.arc(0.4, 0, 0.32, 0, 7);
      return fill(col);
    }
    if (k === "one" || k === "charge" || k === "linecharge") {
      c.arc(0, 0, k === "one" ? 0.4 : 0.8, 0, 7);
      fill(k === "one" ? "#2b6cb0" : "#fed7d7");
      line(c, -0.3, 0, 0.3, 0);
      if (k !== "one") line(c, 0, -0.3, 0, 0.3);
    } else if (["cloud", "sheet", "fan", "mixed"].includes(k)) {
      for (let i = -2; i <= 2; i++) {
        if (k === "cloud") {
          for (const x of [-0.8, 0, 0.8]) {
            c.moveTo(x + 0.13 * i + 0.14, 0.45 * i);
            c.arc(x + 0.13 * i, 0.45 * i, 0.14, 0, 7);
          }
        } else if (k === "fan") arrow(-1.6, 0, 3, 0.45 * i, 0.22);
        else arrow(-1.4, 0.5 * i, 2.6, 0, 0.22);
      }
    } else if (
      ["screen", "wall", "slit", "catch"].includes(k) ||
      /^foil/.test(k)
    ) {
      const at = k === "catch" ? [-1.1, 0, 1.1] : [0.5];
      for (const x of at)
        if (k === "slit" || (k === "catch" && x < 1)) {
          line(c, x, 1.4, x, 0.3);
          line(c, x, -0.3, x, -1.4);
        } else line(c, x, 1.4, x, -1.4);
      if (k === "wall") c.rect(0.5, -1.4, 0.35, 2.8);
      if (k === "screen")
        for (const [y, l] of [
          [0.6, 0.5],
          [0.3, 1],
          [0, 1.4],
          [-0.3, 0.8],
        ])
          line(c, 0.5, y, 0.5 + l, y);
      if (/^foil/.test(k)) {
        arrow(-1.7, 0, 2, 0);
        arrow(0.5, 0, 1.1, 0.7);
        arrow(0.5, 0, 1.2, -0.25);
      }
    } else if (["E", "wien", "cavity", "linac", "turning"].includes(k)) {
      line(c, -1.7, 1, 1.7, 1);
      line(c, -1.7, -1, 1.7, -1);
      if (k === "wien")
        for (const x of [-1.1, 0, 1.1]) {
          c.moveTo(x + 0.2, 0);
          c.arc(x, 0, 0.2, 0, 7);
        }
      if (k === "cavity" || k === "linac")
        for (const x of [-1.1, 0.2]) arrow(x, 0, 0.9, 0, 0.22);
      else if (k === "turning") {
        c.moveTo(0.6, 0);
        c.arc(0, 0, 0.6, 0, 5);
      } else
        for (const x of [-1.4, -0.55, 0.55, 1.4]) arrow(x, 0.7, 0, -1.4, 0.22);
    } else if (["quad", "magquad", "sextupole", "paul"].includes(k))
      for (let i = 0, n = k === "sextupole" ? 6 : 4; i < n; i++) {
        const a = (2 * Math.PI * (i + 0.5)) / n,
          p = (r, b) => [r * Math.cos(a + b), r * Math.sin(a + b)];
        line(c, ...p(1.4, -0.4), ...p(0.55, 0), ...p(1.4, 0.4));
      }
    else if (["cyc", "penning", "betatron", "sector"].includes(k)) {
      c.arc(0, 0, 1.3, 0, 7);
      if (k === "cyc") line(c, 0, -1.3, 0, 1.3);
      let first = true;
      for (let a = 0; a < 14; a += 0.25) {
        const r = k === "cyc" || k === "betatron" ? 0.08 * a : 0.7;
        c[first ? "moveTo" : "lineTo"](r * Math.cos(a), r * Math.sin(a));
        first = false;
        if (k === "sector" && a > 2.6) break;
      }
    } else if (k === "undulator" || k === "light") {
      for (let x = -1.8; x <= 1.8; x += 0.1)
        c[x === -1.8 ? "moveTo" : "lineTo"](x, 0.7 * Math.sin(3.5 * x));
      if (k === "undulator") {
        line(c, -1.8, 1.1, 1.8, 1.1);
        line(c, -1.8, -1.1, 1.8, -1.1);
      }
    } else if (k === "fodo" || k === "chicane")
      [-1.4, -0.5, 0.5, 1.4].forEach((x, i) =>
        c.rect(
          x - 0.22,
          k === "fodo" ? (i % 2 ? -0.6 : -1.1) : -0.9,
          0.44,
          k === "fodo" ? (i % 2 ? 1.2 : 2.2) : 1.8
        )
      );
    else if (k === "dipole") {
      c.arc(0, 0, 0.35, 0, 7);
      for (const r of [0.8, 1.3]) {
        c.moveTo(r, 0);
        c.arc(0, 0, r, 0, 7);
      }
    } else if (k === "chamber") {
      c.rect(-1.6, -1, 3.2, 2);
      fill("#dbe7f3");
      arrow(-1.4, 0, 1.8, 0);
    } else dots();
  }
  const listed = Object.entries(ITEMS).map(([group, list]) => [
    `Beams: ${group}`,
    list,
  ]);
  return {
    BOX,
    sources,
    geo,
    within,
    glass,
    /** the parts that close a space round, or null while it leaks */
    wallsOf: (c) => (geo(c).leaks ? null : geo(c).on.filter((w) => w.props && w.type !== "ground")), // prettier-ignore
    /** the closed space at a point, with its air: {id, c, run}, or null */
    at: (x, y) => {
      const c = chambers().find((c) => !geo(c).leaks && within(c, { x, y }));
      if (!c) return null;
      return { id: c.id, c, get run() { return runs.get(c.id); } }; // prettier-ignore
    },
    all: () => chambers().map((c) => ({ c, run: runs.get(c.id) })),
    volume: (c) => geo(c).A * DEEP,
    /** how cold it is there: in a space its own, else the room's */
    temp: (x, y) => {
      const c = chambers().find((c) => within(c, { x, y }));
      return (c && runs.get(c.id)?.T) || Room.temp(x, y);
    },
    stops,
    walls,
    contents,
    homeOf,
    isPart,
    box,
    over,
    open: () => (gather() ? (runs.get("") ?? null) : null),
    drawOpen,
    boxes,
    glyphOf: (c) => kin.get(c.id)?.f.k,
    /** what a part of a beam is called; null for all else */
    called: (c) =>
      isPart(c) && kin.has(c.id)
        ? nameOf(kin.get(c.id).f).replace(/<[^>]*>/g, "")
        : null,
    ITEMS,
    EXAMPLES,
    listed,
    help: Object.fromEntries(
      Object.values(ITEMS)
        .flat()
        .map((i) => [`bm:${i[0]}`, i[2]])
    ),
    colour: (k) =>
      Object.values(ITEMS)
        .flat()
        .find((i) => i[0] === k)?.[3],
    has,
    /** the engine of a chamber, with all that stands in it now */
    of: (c) => {
      const run = of(c, true);
      if (run) gather();
      return runs.get(c.id) ?? run;
    },
    put,
    add,
    kept,
    fly,
    nearest,
    grab,
    pull,
    draw,
    step,
    reset,
    panel,
    live,
    equations,
    show,
    adopt,
    glyph,
  };
})();
Circuit.PARTS.vacuum = {
  name: "Closed space",
  pins: [],
  group: "Beams: chamber",
  hidden: true,
  props: {},
};
Circuit.PARTS.wallbox = {
  name: "Box of four walls",
  pins: [],
  group: "Bars, ropes and soft things",
  props: {},
};
CKT_HELP.wallbox =
  "Four walls at once. Move or stretch each as you like; click inside to take the air out or to cool it.";
SYM.wallbox = (c) => c.rect(-1.5, -1.1, 3, 2.2);
Circuit.PARTS.bm = {
  name: "Part of a beam",
  pins: [],
  group: "Beams: chamber",
  hidden: true,
  props: {},
};
SYM.vacuum = (c) => {
  c.rect(-1.9, -1.2, 3.8, 2.4);
  c.rect(-1.65, -0.95, 3.3, 1.9);
  c.moveTo(0.9, 0);
  c.arc(0, 0, 0.9, 0, 4.5);
};
Object.assign(CKT_HELP, Vacuum.help, {
  vacuum:
    "A space that walls, floors or bars close all round. Its air can be taken out, let in or cooled; sources, fields and screens in it make beams that fly.",
  bm: "It can stand anywhere, and can be moved, copied and deleted by itself. Drag its round handle to aim or stretch it.",
});
for (const n of Vacuum.EXAMPLES)
  CIRCUIT_PRESETS[n] = () => {
    ckt.sun = 0;
    const c = addComp("vacuum", 0, 0, { want: n });
    ckt.sel = new Set([c.id]);
    presetNote = {
      title: n,
      html: `Everything in the box can be changed: click a part of it, drag it, or pull its handle. Machines and circuits can stand right beside it.`,
    };
    return [-4.8, 4.8, -2.9, 2.9];
  };
