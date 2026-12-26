/*
 * One place for each scale. Cells and a trapped gas are both micrometres wide; molecules, atoms and
 * bonds are all nanometres wide; nuclei and quarks are both femtometres wide. So each scale is one
 * plane in real metres, with one list of parts, where everything of that size stands side by side.
 *
 * The equations stay apart, because nature's limits keep them apart: each engine (cells.js, cold.js …)
 * runs its own things on its own clock. What passes between them is what really does:
 *   - water cannot enter the vacuum chamber that a trapped gas needs, so beads stop at its wall;
 *   - a crowd's molecules bounce off atoms whose electrons are solved (Lennard-Jones, UFF's numbers);
 *   - a molecule can go from the crowd to the electrons' solver and back, a hydrogen atom likewise;
 *   - a proton made of quarks that comes to a nucleus is one of its nucleons from there on.
 */
(() => {
  // engines whose picture follows the camera: they know no box of their own width
  const FOLLOW = new Set(["molecules", "chem", "atom", "nucleus", "quark"]);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function joint(key, name, engines, range, extra) {
    const eng = engines.map(([k, label, frame]) => {
      const E = SB[k];
      return { k, E, label, frame, at: [0, 0] };
    });
    const by = Object.fromEntries(eng.map((e) => [e.k, e]));
    const split = (id) => {
      const i = id.indexOf(":");
      return [by[id.slice(0, i)], id.slice(i + 1)];
    };
    /** a framed engine's width and height in metres */
    const size = (e) => e.frame.size(e.E);
    const inFrame = (e, x, y, m = 0) => {
      const [w, h] = size(e);
      return (
        Math.abs(x - e.at[0]) < w / 2 + m && Math.abs(y - e.at[1]) < h / 2 + m
      );
    };
    let sel = null,
      own = null; // what is chosen, and the engine it is in
    const J = {
      joint: true,
      name,
      o: {},
      eng,
      by,
      on: [],
      view: eng[0].E.view,
      mid: [0, 0],
      home: eng[0].E.view,
      wide: 0,
      range,
      items: eng.flatMap((e) =>
        e.E.items.map((i) => ({ ...i, k: `${e.k}:${i.k}`, sec: e.label }))
      ),
      get sel() {
        return sel;
      },
      set sel(q) {
        for (const e of eng) e.E.sel = null;
        sel = q;
        if (q && !q.frame) own.E.sel = q;
      },
      choose(e, q) {
        own = e;
        J.sel = q;
      },
      look(id) {
        const [e, k] = split(id);
        return e.E.look?.(k);
      },
      canAgain: (q) => !!(own?.E.again && own.E.p?.includes(q)),
      again: (q) => own.E.again(q),
      nameOf: (q) =>
        q.frame
          ? q.frame.name
          : (own.E.nameOf?.(q) ??
            q.name ??
            own.E.items.find((i) => i.k === (q.k ?? q.sp))?.name ??
            q.k ??
            "part"),
      // ------------------------------------------------ the camera
      camera(view) {
        J.view = view;
        J.wide = Math.max(J.wide, view);
        // the others keep the width their own things were made for
        for (const e of J.on)
          if (FOLLOW.has(e.k)) {
            e.E.view = view;
            e.E.wide = J.wide; // what flies off is let go only far outside every view so far
          }
      },
      /** zoom by f about a point of the plane; false when that is as far as this scale goes */
      zoom(f, x = J.mid[0], y = J.mid[1]) {
        const v = clamp(J.view * f, ...range);
        if (Math.abs(v / J.view - 1) < 1e-3) return false;
        const k = v / J.view;
        J.mid = [x + (J.mid[0] - x) * k, y + (J.mid[1] - y) * k];
        J.camera(v);
        return true;
      },
      fit() {
        let [a, b, c, d] = [-J.home / 2, J.home / 2, -J.home / 4, J.home / 4];
        for (const e of J.on)
          if (e.frame) {
            const [w, h] = size(e).map((v) => 0.56 * v);
            if (J.on.length === 1)
              [a, b, c, d] = [e.at[0], e.at[0], e.at[1], e.at[1]];
            a = Math.min(a, e.at[0] - w);
            b = Math.max(b, e.at[0] + w);
            c = Math.min(c, e.at[1] - h);
            d = Math.max(d, e.at[1] + h);
          }
        b += 0.09 * (b - a); // the scale's rail stands at the right
        J.mid = [(a + b) / 2, (c + d) / 2];
        J.camera(clamp(Math.max(b - a, 1.7 * (d - c)), ...range));
      },
      // ------------------------------------------------ which engines have something here
      /** an engine is joined in with an empty plane, unless its things are already here */
      use(e) {
        if (J.on.includes(e)) return;
        Object.assign(e.E.o, JSON.parse(e.E.o0));
        e.E.clear();
        if (!FOLLOW.has(e.k)) e.E.view = e.view0;
        if (e.k === "bond") e.E.clear(); // its line has the new width now
        J.on.push(e);
        J.on.sort((p, q) => eng.indexOf(p) - eng.indexOf(q));
        J.camera(J.view);
      },
      /** shows an engine's things: alone, or beside what a person has built here */
      focus(k) {
        const e = by[k];
        if (!e) return;
        if (!J.on.includes(e)) {
          if (e.E.rough) e.E.runPreset(e.E.presets[0][1]);
          if (!J.mine) J.on = [];
          J.on.push(e);
          J.on.sort((p, q) => eng.indexOf(p) - eng.indexOf(q));
        }
        const v = e.frame ? 1.15 * size(e)[0] : e.E.view;
        J.sel = null;
        J.wide = 0;
        J.mid = [...e.at];
        J.home = clamp(v, ...range);
        J.camera(J.home);
      },
      clear() {
        for (const e of eng) {
          if (J.on.includes(e)) e.E.clear();
          e.at = [0, 0];
        }
        J.on = [];
        J.sel = null;
        J.mine = false;
        J.wide = J.view;
      },
      // ------------------------------------------------ the hand
      place(id, x, y, dx, dy, dragged) {
        const [e, k] = split(id);
        let msg;
        J.mine = true;
        if (e.frame) {
          if (!J.on.includes(e)) {
            J.use(e);
            e.at = [x, y];
            msg = e.frame.why;
          } else if (!inFrame(e, x, y)) {
            const [w, h] = size(e);
            x = clamp(x, e.at[0] - 0.4 * w, e.at[0] + 0.4 * w);
            y = clamp(y, e.at[1] - 0.4 * h, e.at[1] + 0.4 * h);
            msg = `It went into ${e.frame.short}: ${e.frame.why}`;
          }
          return e.E.place(k, x - e.at[0], y - e.at[1], dx, dy, dragged) ?? msg;
        }
        // the first thing here sets how near one stands: a wave is not looked for at the width of a gas
        if (!J.on.length && FOLLOW.has(e.k))
          J.glide = { v: clamp(1.7 * e.view0, ...range), x, y };
        J.use(e);
        const at = dragged ? null : J.snap(id, x, y, J.dots);
        return e.E.place(k, at?.x ?? x, at?.y ?? y, dx, dy, dragged);
      },
      snap(id, x, y, s) {
        const [e, k] = split(id);
        return J.on.includes(e) ? (e.E.meets?.(k, x, y, s) ?? null) : null;
      },
      sizeOf(id) {
        const [e, k] = split(id);
        return e?.E.sizeOf?.(k); // what is held may still be of the level just left
      },
      pick(x, y, s) {
        // where nothing is, what was chosen before stays chosen, and its engine with it
        // the smallest scale's things lie on top of the picture, so they come first
        for (const e of [...J.on].reverse()) {
          if (e.frame && !inFrame(e, x, y)) continue;
          const q = e.E.pick(x - e.at[0], y - e.at[1], s);
          if (q) {
            own = e;
            e.grab = null;
            return q;
          }
        }
        // a frame is held by its edge
        for (const e of J.on)
          if (
            e.frame &&
            inFrame(e, x, y, 8 / s) &&
            (() => {
              const [w, h] = size(e);
              return (
                Math.abs(x - e.at[0]) > w / 2 - 12 / s ||
                Math.abs(y - e.at[1]) > h / 2 - 12 / s
              );
            })()
          ) {
            own = e;
            e.grab = [x - e.at[0], y - e.at[1]];
            return e;
          }
        return null;
      },
      move(q, x, y) {
        J.mine = true;
        if (q.frame) q.at = [x - q.grab[0], y - q.grab[1]];
        else {
          own.E.move(q, x - own.at[0], y - own.at[1]);
          if (q.V) q.V = [0, 0]; // it is held
        }
      },
      remove(q) {
        J.mine = true;
        if (q.frame) {
          q.E.clear();
          J.on = J.on.filter((e) => e !== q);
        } else own.E.remove(q);
      },
      props(q) {
        if (q.frame) return [];
        return [
          ...(own.E.props(q) ?? []).map((c) => bind(c, q)),
          ...(extra.hands?.(J, own.k, q) ?? []),
        ];
      },
      dragLabel(dx, dy, id) {
        const [e] = split(id);
        return e.E.dragLabel?.(dx, dy) ?? "";
      },
      // ------------------------------------------------ settings and words
      env() {
        const many = J.on.length > 1;
        return [
          {
            label: "width of the view",
            min: range[0],
            max: range[1],
            log: true,
            f: (v) => SB.si(v, "m"),
            get: () => J.view,
            set: (v) => J.camera(v),
          },
          ...J.on.flatMap((e) => [
            ...(many ? [{ head: e.label }] : []),
            ...e.E.env()
              .filter((c) => !(FOLLOW.has(e.k) && c.label === "view width"))
              .map((c) => bind(c, e.E.o)),
          ]),
        ];
      },
      readout() {
        if (!J.on.length)
          return `<h3>${name}</h3><p class="note">Pick any part from the list and tap the view. Everything of this size can stand here together.</p>`;
        return (
          J.on
            .map(
              (e) =>
                e.E.readout() +
                (J.on.length > 1
                  ? `<p class="note"><b>Its clock:</b> ${e.E.clock()}</p>`
                  : "")
            )
            .join("") +
          (J.on.length > 1 ? `<p class="note">${extra.apart}</p>` : "")
        );
      },
      eqs() {
        const seen = new Set();
        return J.on
          .flatMap((e) =>
            e.E.eqs().map(([t, l]) => [
              J.on.length > 1 ? `${e.label}: ${t}` : t,
              l,
            ])
          )
          .concat(extra.eqs?.(J) ?? [])
          .filter(([, l]) => !seen.has(l) && seen.add(l));
      },
      clock: () =>
        J.on.length > 1 && !extra.step
          ? "each part has its own clock: see the readings"
          : (J.on[0]?.E.clock() ?? ""),
      // ------------------------------------------------ time and picture
      step(dt) {
        SB.slice = 14 / Math.max(1, J.on.length);
        extra.meet?.(J);
        if (extra.step) extra.step(J, dt);
        else for (const e of J.on) e.E.step(dt);
        extra.after?.(J);
        SB.slice = undefined;
      },
      paint(c, W, H, s) {
        const cx = W - 2 * J.mid[0] * s,
          cy = H + 2 * J.mid[1] * s; // a canvas whose middle is the plane's origin
        SB.fieldLine = 0;
        for (const e of J.on) {
          if (!e.frame) {
            SB.scr = [W, H, J.mid];
            SB.drawFields(e.E, c, cx, cy, s);
            e.E.draw(c, cx, cy, s);
            SB.scr = null;
            continue;
          }
          const [w, h] = size(e).map((v) => v * s),
            x = cx / 2 + e.at[0] * s - w / 2,
            y = cy / 2 - e.at[1] * s - h / 2;
          if (x > W || y > H || x + w < 0 || y + h < 0) continue;
          c.save();
          c.lineWidth = 5;
          c.strokeStyle = sel === e ? "#d53f8c" : "#a0aec0";
          c.fillStyle = "#fff";
          c.beginPath();
          c.roundRect(x - 2.5, y - 2.5, w + 5, h + 5, 6);
          c.fill();
          c.stroke();
          SB.text(c, e.frame.name, x + 2, y - 9, "#4a5568", 12);
          c.beginPath();
          c.rect(x, y, w, h);
          c.clip();
          c.translate(x, y);
          // too small for words: zoom in to read them
          const mute = w < 250 && !Object.hasOwn(c, "fillText");
          if (mute) c.fillText = () => {};
          const line = SB.fieldLine;
          SB.fieldLine = 0;
          SB.drawFields(e.E, c, w, h, s);
          SB.fieldLine = line;
          e.E.draw(c, w, h, s);
          if (mute) delete c.fillText;
          c.restore();
        }
        SB.fieldLine = undefined;
      },
      // ------------------------------------------------ files
      state: () => ({
        on: J.on.map((e) => e.k),
        at: Object.fromEntries(eng.map((e) => [e.k, e.at])),
        view: J.view,
        mid: J.mid,
        home: J.home,
        mine: !!J.mine,
      }),
      restore(d) {
        if (d.on.some((k) => !by[k])) throw Error("a part in it is not known");
        J.on = eng.filter((e) => d.on.includes(e.k));
        for (const e of eng) if (d.at?.[e.k]) e.at = d.at[e.k].map(Number);
        J.mid = d.mid.map(Number);
        J.home = +d.home;
        J.mine = !!d.mine;
        J.opened = true;
        J.wide = 0;
        J.sel = null;
        J.camera(clamp(+d.view, ...range));
      },
    };
    /** a control of an engine, which reads and writes that engine's own settings */
    function bind(c, o) {
      if (c.button || c.head) return c;
      return {
        ...c,
        get: c.get ? () => c.get() : () => o[c.k],
        set: c.set ? (v) => c.set(v) : (v) => (o[c.k] = v),
      };
    }
    J.start = () => {
      for (const e of eng) e.view0 = e.E.view;
      J.presets = [
        ...extra.together.map(([n, f]) => [
          n,
          () => {
            J.clear();
            f(J, by);
            J.mine = false;
            J.home = J.view;
            J.wide = 0;
            J.camera(J.view);
          },
        ]),
        ...eng.flatMap((e) =>
          e.E.presets.map(([n, f]) => [
            n,
            () => {
              J.on = [e];
              J.mine = false;
              for (const q of eng) q.at = [0, 0];
              e.E.runPreset(f);
              J.focus(e.k);
            },
            e.label,
          ])
        ),
      ];
      J.runPreset = (f) => f();
      // what each engine starts with is already there: only the camera is set
      J.on = [];
      J.focus(eng[0].k);
    };
    SB[key] = J;
    return J;
  }

  // ------------------------------------------------------------------ micrometres
  joint(
    "micro",
    "Micro",
    [
      ["cells", "Cells and beads in water"],
      [
        "cold",
        "Gas in a vacuum chamber",
        {
          name: "Vacuum chamber",
          short: "the vacuum chamber",
          why: "air would hit the gas and warm it, so it has a chamber. Drag its edge to move it.",
          size: (E) => [E.S * 1e-6, E.S * 1e-6],
        },
      ],
    ],
    [1.5e-6, 3e-4],
    {
      apart:
        "The water and the gas do not touch: beads stop at the chamber's wall. The wall is as warm as the water, and so is the little air left inside, which throws atoms out of the trap one by one.",
      // water, and what swims in it, stays out of the vacuum
      meet(J) {
        const f = J.by.cold,
          C = J.by.cells;
        // the water keeps the wall, and the air left behind it, at its own temperature
        f.E.Twall = J.on.includes(C) ? C.E.Tat(...f.at) : 293.15;
        if (!J.on.includes(f) || !J.on.includes(C)) return;
        const r = (f.E.S * 1e-6) / 2;
        for (const q of C.E.p) {
          const x = q.x - f.at[0],
            y = q.y - f.at[1],
            m = r + q.a;
          if (Math.abs(x) >= m || Math.abs(y) >= m) continue;
          if (m - Math.abs(x) < m - Math.abs(y))
            C.E.move(q, f.at[0] + (x < 0 ? -m : m), q.y);
          else C.E.move(q, q.x, f.at[1] + (y < 0 ? -m : m));
        }
      },
      together: [
        [
          "Cells beside a gas cooled into one wave",
          (J, { cells, cold }) => {
            cells.E.runPreset(cells.E.presets[0][1]);
            cold.E.runPreset(cold.E.presets[0][1]);
            J.on = [cells, cold];
            cold.at = [1.35 * cold.E.S * 1e-6 + 0.3 * cells.E.view, 0];
            J.home = cells.E.view;
            J.fit();
          },
        ],
      ],
    }
  );

  // ------------------------------------------------------------------ nanometres
  const plainDigits = (t) =>
    String(t).replace(/[₀-₉]/g, (d) => "₀₁₂₃₄₅₆₇₈₉".indexOf(d));
  /** H2O → [H, H, O]; null when it is not a formula of known elements */
  function atomsOf(k) {
    const known = new Set(SB.chem.items.map((i) => i.k)),
      out = [];
    if (!/^([A-Z][a-z]?\d*)+$/.test(k)) return null;
    for (const [, s, n] of k.matchAll(/([A-Z][a-z]?)(\d*)/g)) {
      if (!known.has(s)) return null;
      for (let i = 0; i < +(n || 1); i++) out.push(s);
    }
    return out;
  }
  /** the speed of some of the crowd's atoms as one, nm/ps */
  const flight = (at) => {
    let m = 0,
      x = 0,
      y = 0;
    for (const p of at) {
      const w = SB.crowdKinds[p.t].m;
      m += w;
      x += w * p.vx;
      y += w * p.vy;
    }
    return [x / m, y / m];
  };
  const crowdKey = (m) => {
    const want = atomsOf(plainDigits(m.name))?.sort().join();
    return (
      want &&
      SB.molecules.items.find((i) => atomsOf(i.k)?.sort().join() === want)?.k
    );
  };
  joint(
    "atoms",
    "Atoms",
    [
      ["molecules", "Many molecules"],
      ["chem", "Atoms that bond"],
      ["atom", "Atoms and light"],
      [
        "bond",
        "Quantum wave",
        {
          name: "One particle on a line",
          short: "the wave's frame",
          why: "a wave runs along one line, so it has a frame of its own. Drag its edge to move it.",
          size: (E) => [E.view, 0.62 * E.view],
        },
      ],
    ],
    [1.5e-10, 6e-8],
    {
      apart:
        "The crowd's molecules push solved molecules and lit atoms, and are pushed back, on the crowd's clock; charges act on charges. An atom's light keeps its own, much slower clock. The wave keeps to its own line, but charges beside it change its potential, and it pulls on them.",
      meet: (J) => SB.cross.atoms.before(J),
      after: (J) => SB.cross.atoms.after(J),
      eqs: (J) =>
        J.bodies?.length && J.on.includes(J.by.molecules)
          ? [
              [
                "The crowd meets a solved atom",
                String.raw`U\left(r\right)=4\varepsilon\left[\left(\frac{\sigma}{r}\right)^{12}-\left(\frac{\sigma}{r}\right)^{6}\right],\qquad\varepsilon=\sqrt{\varepsilon_{1}\varepsilon_{2}},\quad\sigma=\frac{\sigma_{1}+\sigma_{2}}{2}`,
              ],
            ]
          : [],
      hands(J, k, q) {
        const { molecules: M, chem: C, atom: A } = J.by;
        if (k === "molecules" && q.idx) {
          const list = atomsOf(q.k);
          if (!list || list.length > 8) return [];
          return [
            {
              label: "Solve its electrons",
              button: () => {
                const at = q.idx.map((i) => ({ ...M.E.a[i] })),
                  x0 = at.reduce((t, p) => t + p.x, 0) / at.length,
                  y0 = at.reduce((t, p) => t + p.y, 0) / at.length,
                  sites = at.map((p) => p.t.replace(/(w|at)$/, "")),
                  V = flight(at);
                J.use(C);
                M.E.remove(q);
                let first;
                if ([...sites].sort().join() === [...list].sort().join())
                  at.forEach((p, i) => {
                    const a = C.E.place(sites[i], p.x * 1e-9, p.y * 1e-9);
                    first ??= a;
                  });
                else {
                  // one ball stood for all of them: the others start spread evenly around the first
                  const heavy = list.find((s) => s !== "H") ?? list[0],
                    rest = [...list];
                  rest.splice(rest.indexOf(heavy), 1);
                  first = C.E.place(heavy, x0 * 1e-9, y0 * 1e-9, 0, 0, 0, 0);
                  rest.forEach((s, i) => {
                    const z = 1 - (2 * i + 1) / rest.length,
                      r = Math.sqrt(1 - z * z),
                      f = i * 2.399963;
                    C.E.place(
                      s,
                      x0 * 1e-9 + 1.2e-10 * r * Math.cos(f),
                      y0 * 1e-9 + 1.2e-10 * r * Math.sin(f),
                      0,
                      0,
                      0,
                      1.2e-10 * z
                    );
                  });
                }
                for (const a of C.E.molOf(first)?.atoms ?? []) a.V ??= V;
                J.choose(C, first);
              },
            },
          ];
        }
        if (k === "chem") {
          const m = C.E.molOf(q);
          if (!m) return [];
          const out = [],
            is = crowdKey(m);
          if (is)
            out.push({
              label: "Let it join the crowd",
              button: () => {
                const [x, y] = C.E.onScreen(q, m);
                J.use(M);
                for (const a of [...m.atoms]) C.E.remove(a);
                const n = M.E.a.length;
                M.E.place(is, x, y, 0, 0, false);
                // it goes on as it flew
                const own = M.E.a.slice(n),
                  was = flight(own);
                if (q.V)
                  for (const p of own) {
                    p.vx += q.V[0] - was[0];
                    p.vy += q.V[1] - was[1];
                  }
                J.choose(M, null);
              },
            });
          if (m.atoms.length === 1 && q.Z === 1)
            out.push({
              label: "Watch its light",
              button: () => {
                const [x, y] = C.E.onScreen(q, m);
                J.use(A);
                C.E.remove(q);
                const a = A.E.newAtom("H", x, y);
                Object.assign(a, { V: q.V, stay: true });
                J.choose(A, a);
              },
            });
          return out;
        }
        if (k === "atom" && ["H", "D", "T"].includes(q.sp) && !q.k)
          return [
            {
              label: "Let it bond",
              button: () => {
                J.use(C);
                const a = C.E.place("H", q.x, q.y);
                if (typeof a === "string") return;
                a.V = q.V;
                A.E.remove(q);
                J.choose(C, a);
              },
            },
          ];
        return [];
      },
      together: [
        [
          "Gas, a molecule, atoms and a wave together",
          (J, { molecules, chem, atom, bond }) => {
            for (const e of [molecules, chem, atom]) J.use(e);
            molecules.E.o.T = 300;
            for (let i = 0; i < 26; i++)
              J.by.molecules.E.place(
                i % 2 ? "N2" : "Ar",
                ((i % 7) - 3) * 1.35e-9,
                (Math.floor(i / 7) - 1.5) * 2.3e-9 + 0.6e-9 * (i % 2),
                0,
                0,
                false
              );
            chem.E.place("O", -1.6e-9, 0, 0, 0, 0, 0);
            chem.E.place("H", -1.52e-9, 0.07e-9, 0, 0, 0, 0);
            chem.E.place("H", -1.68e-9, 0.07e-9, 0, 0, 0, 0);
            atom.E.view = 1.6e-9;
            atom.E.newAtom("H", 2e-9, 0.4e-9);
            atom.E.place("lamp", 2.7e-9, 1.1e-9, 0, 0, false);
            bond.E.runPreset(bond.E.presets[0][1]);
            J.on.push(bond);
            bond.at = [5.8e-9 + bond.E.view / 2, 0];
            J.home = 1.2e-8;
            J.fit();
          },
        ],
      ],
    }
  );
  // ------------------------------------------------------------------ femtometres
  joint(
    "nuclei",
    "Nucleus",
    [
      ["nucleus", "Nuclei"],
      ["quark", "Quarks and other particles"],
    ],
    [2e-15, 6e-12],
    {
      apart:
        "A proton or neutron made of quarks that comes within the nuclear force's reach of a nucleus becomes one of the nuclei's particles, with the same momentum. All of them share one clock, and every charge pushes every other.",
      step: (J, dt) => SB.cross.nuclei.step(J, dt),
      eqs: (J) =>
        J.on.includes(J.by.quark) && J.on.length > 1
          ? [
              [
                "Every two charges, a nucleus and an electron alike",
                String.raw`F=\frac{q_{1}q_{2}}{4\pi\varepsilon_{0}r^{2}}`,
              ],
            ]
          : [],
      meet(J) {
        const N = J.by.nucleus,
          K = J.by.quark;
        if (!J.on.includes(N) || !J.on.includes(K)) return;
        for (const p of [...K.E.p]) {
          if (p.anti || !["p", "n"].includes(p.name)) continue;
          const near = N.E.b.some(
            (b) => b.A && Math.hypot(b.x - p.x, b.y - p.y) < (b.R ?? 1) + 3
          );
          if (!near) p.stay = false;
          if (!near || p.stay) continue;
          K.E.remove(p);
          const T = 1e3 * (Math.hypot(p.m, p.px, p.py) - p.m);
          N.E.add(
            p.name === "p" ? "H1" : "n",
            p.x,
            p.y,
            Math.max(T, 1e-9),
            Math.atan2(p.py, p.px)
          );
          K.E.E0 = K.E.energy();
          if (J.sel === p) J.sel = null;
        }
      },
      hands(J, k, q) {
        const { nucleus: N, quark: K } = J.by;
        if (k === "nucleus" && (q.k === "H1" || q.k === "n"))
          return [
            {
              label: "See its quarks",
              button: () => {
                J.use(K);
                N.E.remove(q);
                const anti = K.E.o.anti;
                K.E.o.anti = false;
                K.E.place(
                  q.k === "n" ? "neutron" : "proton",
                  q.x * 1e-15,
                  q.y * 1e-15,
                  0,
                  0,
                  false
                );
                K.E.o.anti = anti;
                const p = K.E.p.at(-1);
                Object.assign(p, {
                  px: q.px / 1e3,
                  py: q.py / 1e3,
                  stay: true,
                });
                K.E.E0 = K.E.energy();
                J.choose(K, p);
              },
            },
          ];
        if (k === "quark" && !q.anti && ["p", "n"].includes(q.name))
          return [
            {
              label: "Treat it as a whole particle",
              button: () => {
                J.use(N);
                K.E.remove(q);
                const p = N.E.add(
                  q.name === "p" ? "H1" : "n",
                  q.x,
                  q.y,
                  1e3 * (Math.hypot(q.m, q.px, q.py) - q.m),
                  Math.atan2(q.py, q.px)
                );
                K.E.E0 = K.E.energy();
                J.choose(N, p);
              },
            },
          ];
        return [];
      },
      together: [
        [
          "A proton's quarks on their way into a nucleus",
          (J, { nucleus, quark }) => {
            J.use(nucleus);
            J.use(quark);
            J.camera(3.2e-14);
            nucleus.E.add("C12", 7, 0);
            nucleus.E.add("He4", 8, 6);
            nucleus.E.add("U238", -9, -5.5);
            quark.E.place("proton", -4e-15, 4e-15, 0, 0, false);
            quark.E.p.at(-1).px = 0.35;
            quark.E.p.at(-1).py = -0.1;
            quark.E.place("pip", 1e-15, -6e-15, 0, 0, false);
            quark.E.E0 = quark.E.energy();
          },
        ],
      ],
    }
  );
})();
