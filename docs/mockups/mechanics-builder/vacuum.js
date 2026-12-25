/*
 * A vacuum chamber on the plane. Ions fly only where there is hardly any air, and far too fast to
 * see, so the chamber brings a pump and a slow clock. Everything else is the same plane:
 *
 * - its pressure is what the pump keeps, or the room's when it is open; gas turns, slows and stops a beam;
 * - magnetic fields from outside go through its walls, electric ones only if they are of glass: steel
 *   leads its charges to where they cancel them (Faraday's cage);
 * - light goes through glass and stops at steel;
 * - what a beam brings warms the walls, and they warm the room; steel that is hit too hard melts;
 * - a coil's current makes the field of its magnets (links.js), and what lands on its screens is a current.
 *
 * It is 40 cm wide (or as wide as it is set), only drawn larger: see mutual.js.
 *
 * What moves in it is the beam engine of the scale-levels page (sandbox/beam.js), which has no
 * chamber of its own any more: each chamber here is one copy of that engine with its own things.
 * What stands in a chamber is kept as text in the part, so undo, copies and files carry it.
 */
const Vacuum = (() => {
  const BOX = [16, 10], // half width and height, in grid steps
    LID = 1.6; // the strip at the top: its name, and where it is taken hold of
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
  const runs = new Map(); // id of a chamber → its running engine
  const has = (c) => c.type === "vacuum";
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
    HOLDS = 1e4, // J/K: some 20 kg of it
    LOSES = [6, 0.6 * 0.3 * 5.670374419e-8]; // W/K to the air from 0.6 m², W/K⁴ as light
  const wallOf = (c) => WALL[c.props.wall] ?? WALL.steel,
    glass = (c) => wallOf(c) === WALL.glass;
  /** its pressure, temperature and heat go on by dt, and its beam is told what surrounds it */
  function stand(c, run, dt) {
    const room = Room.temp(c.x, c.y),
      open = c.props.open || run.hole;
    run.T ??= room;
    // the beam's heat, then what the wall gives the room
    const J = run.warmth;
    run.warmth = 0;
    if (dt > 0) {
      run.watts =
        (run.watts ?? 0) + (J / dt - (run.watts ?? 0)) * Math.min(1, dt / 0.5);
      run.T += J / HOLDS;
      const [k, r] = LOSES,
        T = Math.min(run.T, 1e4),
        // the slope of the loss, so that a long step cannot overshoot
        cool =
          (k * (T - room) + r * (T ** 4 - room ** 4)) /
          (1 + (dt * (k + 4 * r * T ** 3)) / HOLDS);
      run.T -= (cool * dt) / HOLDS;
      Room.give(c.x, c.y, cool * dt);
      if (run.T > wallOf(c).melts) {
        run.T = wallOf(c).melts;
        if (!run.hole)
          toast(
            "The beam has melted the wall of its chamber: the air comes in."
          );
        run.hole = true;
      }
    }
    // a pump and a leak, or an open door: the pressure goes to where they balance
    const to = open
      ? Room.press()
      : Math.min(c.props.P ?? PUMPED, Room.press());
    run.P = to + ((run.P ?? to) - to) * Math.exp(-dt / 0.4);
    // P = nkT; the density follows from the molar mass of air
    const n = run.P / (1.380649e-23 * run.T);
    run.gas = n > 0 ? { n, rho: (n * 28.965) / 6.02214076e26 / 1e3 } : null;
    const S = Fields.sources(c),
      wall = glass(c);
    if (
      S.even.some(Boolean) ||
      S.coils ||
      [S.charges, S.magnets, S.ends].some((l) => l.length)
    ) {
      const at = Fields.sum(S, c.x, c.y);
      run.beside = Math.hypot(at[2], at[3]);
      const E = wall && Math.hypot(at[0], at[1]) > 0.1, // what bends no beam that could be seen is left out
        B = Math.abs(at[4]) > 1e-8;
      run.outside =
        E || B
          ? Object.assign(
              (x, y) => {
                const o = Fields.sum(S, c.x + x, c.y + y);
                return wall ? [o[4], o[0], o[1]] : [o[4], 0, 0];
              },
              { E, B }
            )
          : null;
      run.shut = !wall && Math.hypot(at[0], at[1]);
    } else run.outside = run.beside = run.shut = null;
  }
  /** what in it makes a field outside: charges through glass only, magnets through either */
  function sources(c) {
    const run = runs.get(c.id),
      out = { charges: [], ends: [] };
    for (const f of run?.things ?? [])
      if (f.k === "charge" && glass(c))
        out.charges.push([c.x + f.x, c.y + f.y, f.Q]);
      else if (f.k === "dipole") out.ends.push([c.x + f.x, c.y + f.y, f.mz]);
    return out;
  }
  /** what light meets: the walls, and what stands inside. Places on the plane as they are drawn */
  function meets(c) {
    const [hx, hy] = BOX.map((x) => x * ckt.u),
      w = 0.32 * ckt.u,
      run = runs.get(c.id),
      out = {
        glass: glass(c),
        panes: [
          [-hx - w, -hy, -hx, hy],
          [hx, -hy, hx + w, hy],
          [-hx - w, hy, hx + w, hy + w],
          [-hx - w, -hy - w, hx + w, -hy],
        ],
        stops: [],
      };
    if (run) {
      const k = ckt.u / perStep(run),
        y0 = (LID / 2) * ckt.u;
      for (const f of run.things) {
        if (f.x1 === undefined) continue;
        const a = [k * f.x1, k * f.y1 - y0],
          b = [k * f.x2, k * f.y2 - y0];
        if (f.k !== "slit") out.stops.push([...a, ...b]);
        else {
          const g = (k * f.gap) / 2,
            l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
            [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
            [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          out.stops.push(
            [...a, x - g * u, y - g * v],
            [x + g * u, y + g * v, ...b]
          );
        }
      }
    }
    return out;
  }
  /** a copy of the engine that shares its laws and nothing else */
  function fresh(base) {
    return Object.assign(Object.create(base), {
      o: JSON.parse(base.o0),
      parts: [],
      things: [],
      start: [], // particles put in by hand, as they were then
      view: 0.4,
      t: 0,
      ms: 6,
      pace: 1,
      slice: 0,
      // it is a steel box: what reaches a wall stays there (in widths of the chamber)
      walls: [0.5, (BOX[1] - LID / 2) / (2 * BOX[0])],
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
  const text = (run) =>
    JSON.stringify({
      view: run.view,
      o: run.o,
      things: run.things.map(({ hits, n, big, acc, ...f }) =>
        hits ? { ...f, hits: [] } : f
      ),
      start: run.start,
    });
  function fly(run) {
    run.parts = [];
    run.warmth = run.watts = 0;
    run.T = run.P = run.hole = undefined;
    run.t = run.decays = 0;
    for (const f of run.things) {
      if (f.k === "gun") f.acc = 0;
      if (f.hits) Object.assign(f, { hits: [], n: 0, big: 0 });
    }
    for (const q of run.start)
      Object.assign(run.spawn(q.sp, q.x, q.y, 0, 0, q.w), {
        px: q.px,
        py: q.py,
      });
  }
  /** what a file says is in a chamber, without what the engine could not fly; lost: something was left out */
  function sound(text, base) {
    let d = null;
    try {
      d = JSON.parse(text);
    } catch {
      // not a chamber at all: an empty one
    }
    const ok = Number.isFinite,
      list = (a, good) =>
        Array.isArray(a) ? a.filter((f) => f && good(f)) : [],
      flies = (q) => base.chargeOf(q.sp) !== 0,
      things = list(
        d?.things,
        (f) =>
          typeof f.k === "string" &&
          (f.x1 === undefined
            ? ok(f.x) && ok(f.y)
            : [f.x1, f.y1, f.x2, f.y2].every(ok)) &&
          (f.k !== "gun" || (flies(f) && [f.KE, f.rate, f.ang].every(ok)))
      ),
      start = list(
        d?.start,
        (q) => flies(q) && [q.x, q.y, q.px, q.py].every(ok)
      ),
      o = {};
    for (const k in base.o)
      if (typeof d?.o?.[k] === typeof base.o[k] && (k !== "warp" || d.o[k] > 0))
        o[k] = d.o[k];
    return {
      view: d?.view > 0 ? d.view : 0.4,
      things,
      start,
      o,
      lost:
        !d ||
        things.length !== d.things?.length ||
        start.length !== d.start?.length,
    };
  }
  /** the running engine of a chamber; null while its page still loads */
  function of(c) {
    let run = runs.get(c.id);
    if (run && !c.props.want && run.key === c.props.inside) return run;
    const base = engine();
    if (!base?.o0) return null;
    const sel = run ? run.things.indexOf(run.sel) : -1;
    run = fresh(base);
    if (c.props.want) {
      const f = base.presets.find((p) => p[0] === c.props.want)?.[1];
      delete c.props.want;
      if (f) {
        const m = made(base, run, f);
        Object.assign(run, { view: m.view, things: m.things });
        run.start = m.parts.map(lean);
      }
      c.props.inside = text(run);
    } else if (c.props.inside) {
      const d = sound(c.props.inside, base);
      if (d.lost)
        toast("Something in this vacuum chamber was damaged and is left out.");
      Object.assign(run, { view: d.view, things: d.things, start: d.start });
      Object.assign(run.o, d.o);
      run.sel = run.things[sel] ?? null;
    }
    fly(run);
    run.key = c.props.inside;
    runs.set(c.id, run);
    return run;
  }
  /** something in it was changed by hand */
  const kept = (c, run) => (run.key = c.props.inside = text(run));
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
  const perStep = (run) => run.view / (2 * BOX[0]); // its metres in a grid step
  /** its own metres of a point on the plane; its middle is a little under the part's */
  const into = (c, run, m) => {
    const k = perStep(run) / ckt.u;
    return [(m.x - c.x) * k, (m.y - c.y) * k + (LID / 2) * perStep(run)];
  };
  const inIt = (c, m) =>
    Math.abs(m.x - c.x) < BOX[0] * ckt.u &&
    m.y > c.y - BOX[1] * ckt.u &&
    m.y < c.y + (BOX[1] - LID) * ckt.u;
  const seen = (c) =>
    c.x > view[0] && c.x < view[1] && c.y > view[2] && c.y < view[3];
  /** a part of a beam line put on the plane: into the chamber there, or into a new one */
  function put(k, m) {
    if (ckt.path.length)
      return toast("A vacuum chamber does not fit in a chip: go back first.");
    remember();
    const chosen = ckt.sel.size === 1 && compBy([...ckt.sel][0]);
    let c = m.free
        ? (chosen && has(chosen) && chosen) || chambers().find(seen)
        : chambers().find((x) => inIt(x, m)),
      at = m;
    if (!c) {
      c = addComp("vacuum", snap(m.x), snap(m.y));
      at = null;
      toast("Ions need a vacuum, so this comes with a chamber.");
    }
    ckt.sel = new Set([c.id]);
    ckt.selWire = null;
    selected = null;
    const go = (tries) => {
      const run = of(c);
      if (!run) return tries && setTimeout(() => go(tries - 1), 120);
      const [x, y] = at && !m.free ? into(c, run, at) : spot(run);
      add(c, run, k, x, y);
      Ease.mark();
      editedCircuit();
      renderPanel();
    };
    editedCircuit();
    renderPanel();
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
  function add(c, run, k, x, y) {
    const m = made(engine(), run, (B) => B.place(k, x, y, 0, 0, false));
    run.things.push(...m.things);
    run.parts.push(...m.parts);
    run.start.push(...m.parts.map(lean));
    run.sel = m.things.at(-1) ?? null;
    kept(c, run);
  }

  // ---------------------------------------------------------------- the hand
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
  const covers = (f, x, y) =>
    f.w !== undefined
      ? Math.abs(x - f.x) < f.w / 2 && Math.abs(y - f.y) < f.h / 2
      : f.R !== undefined && Math.hypot(x - f.x, y - f.y) < f.R;
  function grab(c, m) {
    if (!has(c)) return null;
    const run = of(c);
    if (!run) return null;
    const [x, y] = into(c, run, m),
      px = calcHost.clientWidth / (view[1] - view[0]),
      s = (px * ckt.u) / perStep(run);
    if (!inIt(c, m)) {
      run.sel = null;
      return null;
    }
    const h = handles(run).find((q) => Math.hypot(q[1] - x, q[2] - y) * s < 11);
    if (h) return { kind: "vac", c, run, h: h[0], f: run.sel };
    // a small thing first, then the region it stands in
    const f =
      run.pick(x, y, s) ??
      run.things
        .filter((q) => covers(q, x, y))
        .sort((p, q) => (p.w ?? p.R) - (q.w ?? q.R))[0];
    run.sel = f ?? null;
    if (!f) return null;
    const cx = f.x ?? (f.x1 + f.x2) / 2,
      cy = f.y ?? (f.y1 + f.y2) / 2;
    return { kind: "vac", c, run, f, off: [cx - x, cy - y] };
  }
  function pull(d, m) {
    if (!d.held) {
      remember();
      d.held = true;
    }
    const [x, y] = into(d.c, d.run, m),
      f = d.f,
      L = d.run.view;
    if (d.h === "a") [f.x1, f.y1] = [x, y];
    else if (d.h === "b") [f.x2, f.y2] = [x, y];
    else if (d.h === "aim") f.ang = Math.atan2(y - f.y, x - f.x);
    else if (d.h === "R") f.R = Math.max(L / 50, Math.hypot(x - f.x, y - f.y));
    else if (d.h === "size") {
      f.w = Math.max(L / 50, 2 * Math.abs(x - f.x));
      f.h = Math.max(L / 50, 2 * Math.abs(y - f.y));
    } else d.run.move(f, x + d.off[0], y + d.off[1]);
    return true;
  }
  function drop(d) {
    if (d.held) kept(d.c, d.run);
  }
  /** Delete takes out what is chosen inside, before it takes the chamber */
  function removeChosen() {
    const c = ckt.sel.size === 1 && compBy([...ckt.sel][0]),
      run = c && has(c) && of(c);
    if (!run?.sel) return false;
    remember();
    run.remove(run.sel);
    run.sel = null;
    kept(c, run);
    renderPanel();
    return true;
  }

  // ---------------------------------------------------------------- the picture
  function draw(c, X, Y, k) {
    const o = octx,
      run = of(c),
      hx = BOX[0] * k,
      hy = BOX[1] * k,
      lid = LID * k,
      chosen = ckt.sel.has(c.id),
      wall = Math.max(2, 0.32 * k);
    o.save();
    // steel all round, and nothing at all inside
    o.fillStyle = glass(c) ? "#d5e9ee" : "#c3cad3";
    o.beginPath();
    o.roundRect(
      X - hx - wall,
      Y - hy - wall,
      2 * (hx + wall),
      2 * (hy + wall),
      wall * 2
    );
    o.fill();
    o.strokeStyle = chosen ? SEL : "#6b7683";
    o.lineWidth = chosen ? 2 : 1;
    o.stroke();
    o.fillStyle = "#fff";
    o.fillRect(X - hx, Y - hy + lid, 2 * hx, 2 * hy - lid);
    const name = c.props.name || "Vacuum chamber";
    let after = X - hx; // where the name ends
    if (k > 4 && layers.labels !== false) {
      o.fillStyle = INK;
      o.textBaseline = "middle";
      o.textAlign = "left";
      o.font = `600 ${Math.min(14, k * 0.95)}px system-ui`;
      o.fillText(name, X - hx + 6, Y - hy + lid / 2);
      after += 18 + o.measureText(name).width;
    }
    if (!run) {
      o.fillStyle = INK;
      o.textAlign = "center";
      o.font = "13px system-ui";
      o.fillText("pumping the air out…", X, Y);
      o.restore();
      return;
    }
    if (k > 4 && layers.labels !== false) {
      // its own size and clock: not those of the plane around it
      const S = SBnow(),
        p = 10 ** Math.floor(Math.log10(run.view / 4)),
        l = (p / run.view) * 2 * hx;
      o.textAlign = "right";
      o.font = `${Math.min(12, k * 0.85)}px system-ui`;
      // the clock in as many words as there is room for beside the name
      const end = X + hx - l - 18,
        long = S.plain(run.clock()),
        says = [
          long,
          long.replace(" (slowed to keep up)", ", slowed"),
          long.replace(" on screen", "").split(" (")[0],
        ].find((s) => o.measureText(s).width < end - after);
      if (says) o.fillText(says, end, Y - hy + lid / 2);
      o.fillRect(X + hx - l - 8, Y - hy + lid * 0.72, l, 2);
      o.textAlign = "center";
      o.fillText(S.si(p, "m"), X + hx - l / 2 - 8, Y - hy + lid * 0.42);
    }
    const W = 2 * hx,
      H = 2 * hy - lid,
      s = W / run.view,
      S = SBnow(),
      show = { ...S.show };
    o.beginPath();
    o.rect(X - hx, Y - hy + lid, W, H);
    o.clip();
    o.translate(X - hx, Y - hy + lid);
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
    if (chosen)
      for (const [, x, y] of handles(run)) {
        o.beginPath();
        o.arc(W / 2 + x * s, H / 2 - y * s, 5, 0, 7);
        o.fillStyle = "#fff";
        o.fill();
        o.strokeStyle = SEL;
        o.lineWidth = 2;
        o.stroke();
      }
    o.restore();
  }
  function step(dt) {
    const all = chambers();
    if (!all.length) return;
    for (const id of runs.keys())
      if (!all.some((c) => c.id === id)) runs.delete(id);
    for (const c of all) {
      const run = of(c);
      if (!run) continue;
      run.ms = 7 / all.length;
      stand(c, run, dt);
      run.step(dt);
    }
  }
  function reset() {
    for (const run of runs.values()) fly(run);
  }

  // ---------------------------------------------------------------- the panel
  /** a row from the engine: a slider, a choice, a tick or a button */
  function control(c, run, s, o, box) {
    const get = s.get ?? (() => o[s.k]),
      set = s.set ?? ((v) => (o[s.k] = v)),
      S = SBnow(),
      line = document.createElement("label"),
      words = document.createElement("span");
    const done = (again) => {
      kept(c, run);
      if (again) renderPanel();
    };
    if (s.button) {
      const b = document.createElement("button");
      b.innerHTML = S.math(s.label);
      b.onclick = () => {
        remember();
        s.button();
        done(true);
      };
      return box.append(b);
    }
    line.className = "vrow";
    words.innerHTML = S.math(s.label);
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
    if (!has(c)) return;
    const run = of(c);
    if (!run) {
      setTimeout(() => of(c) && renderPanel(), 300);
      return;
    }
    const pick = document.createElement("select");
    pick.append(new Option("choose…", ""));
    for (const n of EXAMPLES) pick.append(new Option(n, n));
    pick.onchange = () => {
      remember();
      c.props.want = pick.value;
      of(c);
      renderPanel();
    };
    button(box, "Start again", () => fly(run));
    button(box, "Empty it", () => {
      remember();
      Object.assign(run, { things: [], parts: [], start: [], sel: null });
      kept(c, run);
      renderPanel();
    });
    const more = document.createElement("div"),
      first = document.createElement("label");
    more.className = "vac";
    first.className = "vrow";
    first.append(
      Object.assign(document.createElement("span"), {
        textContent: "fill it with",
      }),
      pick
    );
    more.append(first);
    if (run.sel) {
      head(more, `Chosen: ${nameOf(run.sel)}`);
      for (const s of run.props(run.sel) ?? [])
        control(c, run, s, run.sel, more);
      const out = document.createElement("button");
      out.textContent = "Take it out";
      out.onclick = removeChosen;
      more.append(out);
      head(more, "The chamber");
    }
    const p = c.props;
    for (const s of [
      {
        label: "its walls",
        select: [
          ["steel", "steel: no electric field or light comes in"],
          ["glass", "glass: both come in"],
        ],
        get: () => (glass(c) ? "glass" : "steel"),
        set: (v) => (p.wall = v),
      },
      {
        label: "pressure that the pump keeps",
        min: 1e-7,
        max: 101325,
        log: true,
        get: () => p.P ?? PUMPED,
        set: (v) => (p.P = v),
        f: (v) => SBnow().si(v, "Pa"),
      },
      {
        label: "open to the air of the room",
        check: true,
        get: () => !!p.open,
        set: (v) => (p.open = v),
      },
    ])
      control(c, run, s, p, more);
    for (const s of run.env())
      control(
        c,
        run,
        s.label === "view width" ? { ...s, label: "width of the chamber" } : s,
        run.o,
        more
      );
    box.append(more);
    const read = document.createElement("div");
    read.className = "vac";
    read.id = "vacRead";
    box.append(read);
    live(c);
  }
  const NAMES = Object.fromEntries(
    Object.values(ITEMS)
      .flat()
      .map((i) => [i[0], i[1]])
  );
  const nameOf = (f) => SBnow().beam?.nameOf(f) ?? NAMES[f.k] ?? f.k;
  /** what its place is like, as rows of a table */
  function around(run) {
    const { si } = SBnow(),
      rows = [],
      p = run.parts.find((q) => !q.dead);
    if (run.P !== undefined) rows.push(["pressure in it", si(run.P, "Pa")]);
    if (p && run.gas)
      rows.push([
        "way between two hits on its gas",
        si(SBnow().more.gas.free(p, run.gas), "m"),
      ]);
    if (run.T) rows.push(["its walls", `${(run.T - 273.15).toFixed(1)} °C`]);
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
  /** its readings, set as mathematics */
  function live(c) {
    const el = document.getElementById("vacRead"),
      run = has(c) && of(c);
    if (el && run) el.innerHTML = SBnow().math(around(run) + run.readout());
  }
  function equations(c, box) {
    const run = has(c) && of(c);
    if (!run) return;
    for (const [t, tex] of run.eqs()) {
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
      c = addComp("vacuum", snap(m.x), snap(m.y + (BOX[1] + 5) * ckt.u)),
      run = fresh(base);
    Object.assign(run, { view: base.view, things: base.things });
    Object.assign(run.o, base.o);
    c.props.inside = text(run);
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
    meets,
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
    of,
    put,
    add,
    kept,
    fly,
    nearest,
    grab,
    pull,
    drop,
    removeChosen,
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
  name: "Vacuum chamber",
  pins: [],
  group: "Beams: chamber",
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
    "Ions fly in it, as slowly as you like. Put sources, fields and screens in it from the shelf. Click one to change it: drag its round handle to aim or stretch it. Take the chamber by its top edge.",
});
for (const n of Vacuum.EXAMPLES)
  CIRCUIT_PRESETS[n] = () => {
    ckt.sun = 0;
    const c = addComp("vacuum", 0, 0, { want: n });
    ckt.sel = new Set([c.id]);
    presetNote = {
      title: n,
      html: `Everything in the chamber can be changed: click a part of it, drag it, or pull its handle. Machines and circuits can stand right beside it.`,
    };
    return [-4.8, 4.8, -2.9, 2.9];
  };
