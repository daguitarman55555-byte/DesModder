/*
 * Graphs of what is measured. A probe is put on a part, a wire or the whole system and reads one
 * number of it. It is read after every step of the physics, with that step's own time, not once a
 * picture, so nothing between two pictures is missed and a slow page changes no graph. Reading
 * changes nothing in the system.
 * Machines and circuits step together and give the graphs their times. Bars and robots take steps
 * of their own just after: they are read there, and laid between those times on straight lines. What
 * is worked out once a picture (water, gas, heat outside a circuit) is read once a picture. Both say so.
 * Where nothing was read there is nothing: no value is made up before the first or across a gap.
 */
const Scope = (() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls = "", text = "") =>
    Object.assign(document.createElement(tag), {
      className: cls,
      textContent: text,
    });
  // neighbours in this order stay apart for the colour-blind too, on white and on black
  const COLOURS = [
      "#2563eb",
      "#c2410c",
      "#0f766e",
      "#b91c1c",
      "#9333ea",
      "#4d7c0f",
      "#c026a8",
      "#a16207",
    ],
    // the same hues as 3Blue1Brown has them
    ON_BLACK = [
      "#58c4dd",
      "#ff862f",
      "#5cd0b3",
      "#fc6255",
      "#caa3e8",
      "#83c167",
      "#d147bd",
      "#f4d345",
    ],
    hue = (p) => (Look.dark ? ON_BLACK[COLOURS.indexOf(p.colour)] : p.colour);
  const MOST = COLOURS.length,
    KEEP = 180000, // samples: at 2880 a second, a minute and two seconds
    SPANS = [
      0.01,
      0.02,
      0.05,
      0.1,
      0.2,
      0.5,
      1,
      2,
      5,
      10,
      20,
      60,
      120,
      300,
      600,
      1800,
      Infinity,
    ],
    OLD = 32768; // stretches of the whole run, for when its first readings have made room
  const COMP_STEPS = (c) =>
    Frames.motion(c) ? "frame" : Robots.motion(c) ? "robot" : null;
  let list = [], // the probes
    T = null, // the times, shared by all; a ring
    n = 0, // samples taken in this run
    last = -1,
    span = 5,
    picked = 5, // the width that was chosen: zooming leaves it, “Now” brings it back
    win = null, // [from, to] when some other time than the latest is looked at
    axes = new Map(), // unit → [lowest, highest], where a person has chosen them
    flat = null, // the same for one probe over another: [x0, x1, y0, y1]
    lanes = [], // where the axes of the last picture are
    old = { w: 64, m: 0, T: null }, // that many readings a stretch, so many of them, when each begins
    still = false,
    pair = false,
    on = false,
    aim = null, // choosing where a probe goes
    xy = [0, 1], // which probe goes across, and which up, when one is drawn against another
    marks = null, // the times of the two cursors
    where = false, // bars of the energy in each part, in place of the graphs
    reach = 0, // how far those bars go
    held = 0, // the one moved last
    seen = "", // what the last picture was of
    dirty = true,
    hits = [], // {t, v, e, a, b}: a met b at the speed v and kept the share e of it
    quiet = false, // nothing new since the picture before
    mouse = null;
  const len = () => Math.min(n, KEEP),
    slot = (i) => (n > KEEP ? (n + i) % KEEP : i); // the i-th oldest sample

  // ---------------------------------------------------------------- what can be measured
  const plain = (c) => plainName(c.q);
  const SLOT_UNIT = { Q: "C" };
  const has = (id) => !!N?.pos.get(id);
  const Z = new Float64Array(64);
  /** where a machine part is, and how fast it goes there: dr/dt = (∂r/∂q)·q̇, by formula */
  function motion(id) {
    const f = N.pos.get(id),
      u = N.vel.get(id);
    return {
      place: (k) => f[k](q, w, Z, N.p),
      speed: (k) => u[k](q, w, Z, N.p),
    };
  }
  // total and potential energy are asked for by several probes at one step: worked out once in it
  let era = 0;
  const once = (f) => {
    let when = -1,
      v = 0;
    return () => {
      if (when !== era) {
        v = f();
        when = era;
      }
      return v;
    };
  };
  const energy = once(() => (N.n ? N.E(q, w, w, N.p) : 0));
  let rest = null;
  /** the energy with everything stopped where it is */
  const potential = once(() => {
    if (!N.n) return 0;
    if (rest?.length !== w.length) rest = new Float64Array(w.length);
    return N.E(q, rest, rest, N.p);
  });
  /** how far a spring between carts and walls is stretched, and how fast that grows */
  function stretch(p) {
    const a = motion(p.parent),
      b = p.other && has(p.other) ? motion(p.other) : null,
      // the same way round as in the equations: it is pushed through, not turned over
      way = !b && p.props.side !== 1 ? -1 : 1,
      gap = () => (b ? b.place(0) : p.props.d) - a.place(0),
      rate = () => (b ? b.speed(0) : 0) - a.speed(0);
    return {
      by: () => way * gap() - p.props.s,
      rate: () => way * rate(),
    };
  }
  /**
   * The equations drop what never changes. A spring's ½ks² is such a thing, but a spring that is not
   * stretched holds no energy: the graphs give it back.
   */
  const dropped = () => {
    let sum = 0;
    if (!N.n) return 0;
    const e = P.shares(q, w);
    sys.shares.forEach((s, i) => {
      const p = byId(s.part);
      if (p?.type === "elastic") sum += 0.5 * p.props.k * p.props.l0 ** 2;
      if (p?.type === "spring" && has(p.parent))
        sum += 0.5 * p.props.k * stretch(p).by() ** 2 - e[2 * i + 1];
    });
    return sum;
  };
  let base = null; // [the system, what its equations dropped]
  const level = () => {
    if (base?.[0] !== sys) base = [sys, dropped()];
    return base[1];
  };
  /** every coordinate's acceleration at this instant, worked out once in it */
  let acc = new Float64Array(0);
  const rates = once(() => {
    if (acc.length !== N.n) acc = new Float64Array(N.n);
    P.accel(q, w, acc);
    return acc;
  });
  /** what a body weighs in on: its mass, where all of it goes the same way */
  const massOf = (p, side) =>
    p.type === "pulley"
      ? p.props[side === "a" ? "m1" : "m2"]
      : p.type === "cart"
        ? p.props.mw &&
          sys.coords.some((c) => c.part === p.id && c.slot === "h")
          ? 0
          : p.props.M + 2 * (p.props.mw || 0)
        : p.props.mr
          ? 0 // a heavy rod, or a rotor beside it, goes other ways than the bob
          : (p.props.m ?? 0);
  const WHOLE = {
    H: ["total energy H", "J", () => energy() + level()],
    T: ["kinetic energy T", "J", () => energy() - potential()],
    V: ["potential energy V", "J", () => potential() + level()],
    lost: ["energy lost", "J", () => Wloss],
    in: ["energy put in", "J", () => Win],
    off: ["energy balance error", "J", () => energy() - E0 - Win + Wloss],
  };
  /** a typed formula as one would write it */
  const written = (s) =>
    String(s)
      .replace(/\^2(?![\d.])/g, "²")
      .replace(/\^3(?![\d.])/g, "³")
      .replace(/-/g, "−")
      .replace(/\*/g, "·");
  /** a fitted curve has ten figures in every number: four of them say what it is */
  const nameOf = (of) =>
    written(
      of.as
        ? String(of.id).replace(/\d+\.?\d*(?:e[-+]?\d+)?/g, (x) =>
            String(+(+x).toPrecision(4))
          )
        : of.id
    );
  /**
   * A formula's value now. It may ask for other probes, by their numbers; those have been read
   * already, for the same instant.
   */
  function told(of) {
    try {
      const { f, probes } = Formula.read(String(of.id));
      for (const k of probes) {
        const p = list[k - 1];
        if (!p || p.of.kind === "formula") return null;
      }
      const read = (k) => list[k - 1].d[slotNow()];
      return () => f(last, read);
    } catch {
      return null;
    }
  }
  const slotNow = () => (n ? n - (filling ? 0 : 1) : 0) % KEEP;
  let filling = false; // the sample n is being read, and is not counted yet
  const shortUnit = (k) => (k === "speed" ? "m/s" : "m");
  /** everything a probe could read here: [key, name, unit, read] */
  function offers(of) {
    if (of.kind === "whole")
      return Object.entries(WHOLE).map(([k, v]) => [k, ...v]);
    if (of.kind === "formula") {
      const f = told(of);
      return f ? [["f", nameOf(of), String(of.unit).slice(0, 12), f]] : [];
    }
    if (of.kind === "part") {
      const p = byId(of.id);
      if (!p) return [];
      const out = [];
      const own = sys.shares.findIndex((s) => s.part === p.id);
      const body = (id, tag = "") => {
        if (!has(id)) return;
        const m = motion(id),
          M = massOf(p, id.split(":")[1]);
        out.push(
          [`x${tag}`, `x${tag}`, "m", () => m.place(0)],
          [`y${tag}`, `y${tag}`, "m", () => m.place(1)],
          [
            `v${tag}`,
            `speed${tag && " " + tag}`,
            "m/s",
            () => Math.hypot(m.speed(0), m.speed(1)),
          ],
          [`vx${tag}`, `velocity x${tag}`, "m/s", () => m.speed(0)],
          [`vy${tag}`, `velocity y${tag}`, "m/s", () => m.speed(1)]
        );
        const fast = (k) => () => kinematics(id).a[k](q, w, rates(), N.p);
        ["x", "y"].forEach((d, k) =>
          out.push([`a${d}${tag}`, `acceleration ${d}${tag}`, "m/s²", fast(k)])
        );
        if (M > 0) {
          ["x", "y"].forEach((d, k) =>
            out.push([
              `p${d}${tag}`,
              `momentum ${d}${tag}`,
              "kg·m/s",
              () => M * m.speed(k),
            ])
          );
          ["x", "y"].forEach((d, k) =>
            out.push([
              `F${d}${tag}`,
              `net force ${d}${tag}`,
              "N",
              () => M * fast(k)(),
            ])
          );
        }
      };
      if (p.type === "pulley")
        for (const s of ["a", "b"]) body(`${p.id}:${s}`, s === "a" ? "₁" : "₂");
      else if (!["anchor", "ground", "idler", "motor"].includes(p.type))
        body(p.id);
      sys.coords.forEach((c, i) => {
        if (c.part !== p.id || c.slot === "x") return;
        const u = SLOT_UNIT[c.slot] ?? (c.angle ? "rad" : "m");
        out.push(
          [`q:${c.slot}`, `${plain(c)}, ${c.label}`, u, () => q[i]],
          [
            `w:${c.slot}`,
            u === "C"
              ? `current in the ${c.part && "motor"}`
              : `rate of ${plain(c)}`,
            u === "C" ? "A" : `${u}/s`,
            () => w[i],
          ]
        );
      });
      if (own >= 0)
        out.push(
          ["ET", "energy of motion", "J", () => P.shares(q, w)[2 * own]],
          [
            "EV",
            "stored energy",
            "J",
            p.type === "spring" && has(p.parent)
              ? () => 0.5 * p.props.k * stretch(p).by() ** 2
              : () => P.shares(q, w)[2 * own + 1],
          ]
        );
      if (p.type === "elastic") {
        const i = coordIndex(p.id, "r");
        if (i >= 0)
          out.push(
            [
              "Fs",
              "pull of the spring",
              "N",
              () => p.props.k * (q[i] - p.props.l0) + (p.props.c || 0) * w[i],
            ],
            [
              "Es",
              "energy in the spring",
              "J",
              () => 0.5 * p.props.k * (q[i] - p.props.l0) ** 2,
            ]
          );
      }
      // the pull along a light rod, where nothing but its weight acts on the bob besides
      if (
        p.type === "rod" &&
        has(p.id) &&
        !p.props.mr &&
        !p.props.beta &&
        !p.tank &&
        !(env.air > 0) &&
        !sys.magnetic.length &&
        !parts.some(
          (x) => String(x.parent).split(":")[0] === p.id || x.other === p.id
        )
      )
        out.push([
          "Fr",
          "pull of the rod",
          "N",
          () => {
            if (P.touching(q)) return NaN; // the ground pushes too
            const a = kinematics(p.id).a.map((f) => f(q, w, rates(), N.p)),
              th = q[coordIndex(p.id, "th")];
            return (
              p.props.m * ((a[1] + g) * Math.cos(th) - a[0] * Math.sin(th))
            );
          },
        ]);
      if (p.type === "rope") {
        const k = sys.opaque
          .filter((o) => o.kind === "rope")
          .findIndex((o) => o.part === p.id);
        if (k >= 0)
          out.push([
            "F",
            "tension",
            "N",
            () => P.ropes(q, w)[k]?.tension ?? NaN,
          ]);
      }
      if (p.type === "spring") {
        const u = (id) => motion(id);
        if (p.parent && has(p.parent)) {
          const a = u(p.parent),
            b = p.other && has(p.other) ? u(p.other) : null;
          const L = () =>
            b
              ? Math.abs(b.place(0) - a.place(0))
              : Math.abs(a.place(0) - p.props.d);
          const s = stretch(p);
          out.push(
            ["L", "length", "m", L],
            ["dL", "stretch", "m", s.by],
            [
              "Fs",
              "pull of the spring",
              "N",
              () => p.props.k * s.by() + (p.props.c || 0) * s.rate(),
            ]
          );
        }
      }
      return out;
    }
    if (of.kind === "point") {
      const r = placeOf(of);
      return r ? Fields.offers(...r) : [];
    }
    if (of.kind === "wire") {
      const net = () => ckt.at?.get(of.id)?.n?.[of.pin];
      return [
        [
          "V",
          "voltage to ground",
          "V",
          () => {
            const k = net();
            return k === undefined ? NaN : ckt.board.V[k];
          },
        ],
      ];
    }
    const c = comp(of.id);
    if (!c) return [];
    const live = () => ckt.at?.get(of.id),
      b = live(),
      out = [];
    if (b?.n && ckt.board && !Circuit.DEV[c.type] && b.n.length >= 2) {
      const i = () => {
          const x = live();
          return x?.n ? ckt.board.current(x) : NaN;
        },
        v = () => {
          const x = live();
          return x?.n ? ckt.board.v(x) : NaN;
        };
      out.push(
        ["V", "voltage across", "V", v],
        ["I", "current", "A", i],
        ["P", "power taken", "W", () => i() * v()]
      );
    } else if (b?.n && ckt.board)
      b.n.forEach((_, k) =>
        out.push([
          `V${k}`,
          `voltage at ${Circuit.namesOf?.(c)?.[k] ?? "pin " + (k + 1)}`,
          "V",
          () => ckt.board.V[live()?.n?.[k]] ?? NaN,
        ])
      );
    const S = () => live()?.S ?? c.S;
    if (typeof S()?.T === "number")
      out.push([
        "T",
        "temperature",
        "K",
        () => S()?.T ?? NaN,
        b?.n && ckt.board ? "step" : "picture",
      ]);
    if (Circuit.SPINS.has(c.type))
      out.push([
        "om",
        "turning",
        "rad/s",
        () => S()?.om ?? NaN,
        b?.n && ckt.board ? "step" : "picture",
      ]);
    const moves = (c) => Frames.motion(c) ?? Robots.motion(c);
    if (moves(c)) {
      const m = (k) => () => moves(c)?.[k] ?? NaN;
      out.push(
        ["x", "x", "m", m(0)],
        ["y", "y", "m", m(1)],
        [
          "v",
          "speed",
          "m/s",
          () => {
            const r = moves(c);
            return r ? Math.hypot(r[2], r[3]) : NaN;
          },
        ],
        ["vx", "velocity x", "m/s", m(2)],
        ["vy", "velocity y", "m/s", m(3)]
      );
      for (const o of out.slice(-5)) o[4] = COMP_STEPS(c);
    }
    return out;
  }
  const comp = (id) => {
    const pre = prefix();
    return id.startsWith(pre)
      ? sheet().comps.find((c) => pre + c.id === id)
      : null;
  };
  const same = (a, b) => a.kind === b.kind && a.id === b.id && a.pin === b.pin;
  /** a place on the plane is written into its name */
  const placeOf = (of) => {
    const r = String(of.id).split(" ").map(Number);
    return r.length === 2 && r.every(Number.isFinite) ? r : null;
  };
  /** what it is on, in words */
  function whose(of) {
    if (of.kind === "whole") return "all machines";
    if (of.kind === "wire") return "wire";
    if (of.kind === "point") return `at (${(placeOf(of) ?? []).join(", ")})`;
    if (of.kind === "formula") return of.as ? String(of.as) : "formula";
    if (of.kind === "part") {
      const p = byId(of.id);
      return p
        ? `${E.PARTS[p.type].name} ${sys.number?.get?.(p.id) ?? parts.filter((x) => x.type === p.type).indexOf(p) + 1}`
        : "";
    }
    const c = ckt.at?.get(of.id) ?? comp(of.id);
    return (
      c?.props?.name ||
      (c && Vacuum.called(c)) ||
      Circuit.PARTS[c?.type]?.name ||
      "part"
    );
  }

  // ---------------------------------------------------------------- probes
  function put(of, key, { quiet, instead } = {}) {
    if (list.some((p) => p.key === key && same(p.of, of))) return;
    if (instead === undefined && list.length >= MOST)
      return toast(`${MOST} probes are the most at one time.`);
    const o = offers(of).find((x) => x[0] === key);
    if (!o) return;
    const free =
      list[instead]?.colour ??
      COLOURS.find((c) => !list.some((p) => p.colour === c));
    const d = new Float64Array(KEEP).fill(NaN);
    T ??= new Float64Array(KEEP);
    old.T ??= new Float64Array(OLD + 1);
    noWayBack();
    list.splice(instead ?? list.length, instead === undefined ? 0 : 1, {
      of,
      key,
      name: o[1],
      unit: o[2],
      read: o[3],
      how: o[4] ?? "step",
      k: n, // up to where it is read
      t: null,
      v: 0,
      whose: whose(of),
      colour: free,
      d,
      lo: new Float64Array(KEEP / BLOCK),
      hi: new Float64Array(KEEP / BLOCK),
      sum: new Float64Array(KEEP / BLOCK),
      sum2: new Float64Array(KEEP / BLOCK),
      b: 0, // blocks of them that are done
      o: Object.fromEntries(
        ["lo", "hi", "sum", "sum2", "time"].map((x) => [
          x,
          new Float64Array(OLD).fill(NaN),
        ])
      ),
      was: null,
    });
    // a formula is known at every time that was read, not only from now on
    if (of.kind === "formula" && n) {
      const { f } = Formula.read(String(of.id));
      for (let i = 0; i < len(); i++) {
        const s = slot(i);
        d[s] = f(T[s], (k) => list[k - 1].d[s]);
      }
    }
    if (!quiet) show(true);
    drawList();
  }
  /** fewer probes: the two that are drawn one against the other stay those two */
  function stay(next) {
    noWayBack();
    const two = xy.map((i) => list[i]);
    list = next;
    const [across, up] = two.map((p) => list.indexOf(p));
    if (list.length < 2) {
      pair = false;
      xy = [0, 1];
      return;
    }
    const other = (k) => (k === 0 ? 1 : 0);
    xy = [
      across >= 0 ? across : other(up),
      up >= 0 ? up : other(across >= 0 ? across : other(up)),
    ];
    if (pair && (across < 0 || up < 0))
      toast(
        `Now ${list[xy[1]].name} against ${list[xy[0]].name}: what was drawn there is gone.`
      );
  }
  function drop(p) {
    // what asks for it goes with it, and the others get their new numbers
    const k = list.indexOf(p) + 1,
      asks = (x) =>
        x.of.kind === "formula"
          ? (Formula.read(x.of.id).probes ?? []).includes(k)
          : false,
      left = list.filter((x) => x !== p && !asks(x)),
      to = list.map((x) => left.indexOf(x) + 1);
    if (left.length < list.length - 1)
      toast("A formula that used it is gone too.");
    for (const x of left)
      if (x.of.kind === "formula") {
        x.of = { ...x.of, id: Formula.renumber(x.of.id, (j) => to[j - 1]) };
        x.name = nameOf(x.of);
      }
    stay(left);
    for (const x of left)
      if (x.of.kind === "formula") x.read = offers(x.of)[0]?.[3] ?? x.read;
    drawList();
  }
  const forget = () => {
    dirty = true;
    hits = [];
    n = 0;
    last = -1;
    win = null;
    old.w = 64;
    old.m = 0;
    for (const p of list) {
      p.k = p.b = 0;
      p.t = null;
      p.m = p.r = p.beat = null;
      p.most = 0;
      if (p.row) p.row.textContent = "no reading";
    }
  };
  /**
   * Clear, and a way back for a while. Everything read goes aside as it is and new room is made; if it
   * is asked for again, what was read in between is put after it, for no step was missed.
   */
  let aside = null;
  const fresh = (x) => new x.constructor(x.length);
  function setAside() {
    if (n < 2 || !list.length) return;
    aside = {
      n,
      last,
      hits,
      marks,
      T,
      old: { ...old },
      list,
      had: list.map((p) => ({ ...p, o: { ...p.o } })),
    };
    T = fresh(T);
    if (old.T) old.T = fresh(old.T);
    for (const p of list) {
      for (const k of ["d", "lo", "hi", "sum", "sum2"]) p[k] = fresh(p[k]);
      p.o = Object.fromEntries(
        Object.entries(p.o).map(([k, x]) => [k, fresh(x).fill(NaN)])
      );
    }
    act("wipe").textContent = "Undo";
    act("wipe").title = "bring back what was cleared";
    aside.timer = setTimeout(noWayBack, 15000);
  }
  function noWayBack() {
    if (!aside) return;
    clearTimeout(aside.timer);
    aside = null;
    act("wipe").textContent = "Clear";
    act("wipe").title = "";
  }
  function bringBack() {
    const a = aside,
      now = {
        n,
        T,
        hits,
        last,
        d: list.map((p) => p.d),
        k: list.map((p) => [p.k, p.t, p.v]),
      },
      from = Math.max(0, n - KEEP);
    noWayBack();
    ({ n, last, marks, T, old } = a);
    list.forEach((p, i) => Object.assign(p, a.had[i], { row: p.row }));
    // the first reading of the new ones may be the last of the old, read twice
    for (let i = from; i < now.n; i++) {
      const s = i % KEEP;
      if (now.T[s] <= last) continue;
      const k = n % KEEP;
      T[k] = last = now.T[s];
      list.forEach((p, j) => (p.d[k] = now.d[j][s]));
      n++;
    }
    if (now.n)
      list.forEach((p, j) => {
        [p.k, p.t, p.v] = now.k[j];
        p.k += n - now.n;
      });
    hits = [...a.hits, ...now.hits];
    dirty = true;
    act("marks").classList.toggle("on", !!marks);
    act("marks").setAttribute("aria-pressed", !!marks);
    store();
    live();
  }
  /** a new run: the one before stays, pale, behind it */
  function again() {
    noWayBack();
    if (n > 20)
      for (const p of list) {
        const t = [],
          v = [],
          step = Math.max(1, Math.ceil(len() / 4000));
        const keep = (i) => {
          t.push(T[slot(i)]);
          v.push(p.d[slot(i)]);
        };
        // of each stretch its lowest and its highest, as they came; a gap in it stays a gap
        for (let i = 0; i < len(); i += step) {
          let low = -1,
            high = -1,
            hole = -1;
          for (let j = i; j < Math.min(i + step, len()); j++) {
            const x = p.d[slot(j)];
            if (x !== x) {
              hole = j;
              continue;
            }
            if (low < 0 || x < p.d[slot(low)]) low = j;
            if (high < 0 || x > p.d[slot(high)]) high = j;
          }
          const some = new Set([low, high, hole]);
          some.delete(-1);
          for (const j of [...some].sort((x, y) => x - y)) keep(j);
        }
        p.was = { t, v };
      }
    forget();
  }
  /** the system was built anew: every probe finds its number again, or goes */
  function relink() {
    if (!list.length) return;
    const all = list.length;
    // formulas last: they are told by the others, which may go
    const gone = new Set();
    list.forEach((p, i) => {
      if (p.of.kind !== "formula" && !offers(p.of).some((x) => x[0] === p.key))
        gone.add(i + 1);
    });
    if (gone.size) {
      const kept = list.filter(
          (p, i) =>
            !gone.has(i + 1) &&
            !(
              p.of.kind === "formula" &&
              Formula.read(p.of.id).probes.some((k) => gone.has(k))
            )
        ),
        to = list.map((p) => kept.indexOf(p) + 1);
      for (const p of kept)
        if (p.of.kind === "formula") {
          p.of = { ...p.of, id: Formula.renumber(p.of.id, (j) => to[j - 1]) };
          p.name = nameOf(p.of);
        }
      stay(kept);
    }
    const left = list.filter((p) => {
      const o = offers(p.of).find((x) => x[0] === p.key);
      if (!o) return false;
      p.read = o[3];
      const how = o[4] ?? "step";
      // read another way from now on; what was read before stands
      if (how !== p.how) {
        p.k = n;
        p.t = null;
      }
      p.how = how;
      return true;
    });
    if (left.length === all) return;
    if (left.length < list.length) stay(left);
    drawList();
  }

  /** two sums of the same steps may differ in their last digit: that is no new run */
  const ulps = () => 1e-13 * Math.max(1, last);
  /** after each step of the physics, at that step's time */
  function step(t) {
    if (!list.length) E.impact.log = null; // nobody listens
    if (!list.length || !Number.isFinite(t)) return;
    if (t < last - ulps()) again();
    if (aside && t < aside.last - ulps()) noWayBack(); // the clock was set back in between
    // times only go up: a moment read twice keeps the later reading
    era++;
    const twice = n && t <= last;
    if (twice) t = last;
    if (twice) n--;
    last = t;
    const k = n % KEEP;
    T[k] = t;
    for (const p of list)
      if (p.of.kind === "formula") continue;
      else if (p.how === "step") p.d[k] = value(p);
      else if (!twice) p.d[k] = NaN;
    filling = true;
    for (const p of list) if (p.of.kind === "formula") p.d[k] = value(p);
    filling = false;
    n++;
    for (const s of (E.impact.log ??= [])) {
      hits.push({
        t,
        v: s.hit?.v ?? 0,
        e: s.hit?.e ?? s.e,
        a: s.part,
        b: s.other,
        m: s.m,
      });
      if (hits.length > 6000) hits.splice(0, 1000);
    }
    E.impact.log.length = 0;
  }
  /**
   * How a run starts, before its first step. A machine's place and speed are known then; a
   * circuit's voltages are not, until it has been solved once.
   */
  function first(t) {
    if (!list.length || (n && t >= last - ulps())) return;
    if (n) again();
    era++;
    last = t;
    T[0] = t;
    for (const p of list)
      p.d[0] = ["part", "whole", "point"].includes(p.of.kind) ? value(p) : NaN;
    for (const p of list) if (p.of.kind === "formula") p.d[0] = value(p);
    n = 1;
  }
  function value(p) {
    try {
      const v = p.read();
      return Number.isFinite(v) ? v : NaN;
    } catch {
      return NaN; // what it was on is gone
    }
  }
  /** what steps by itself is `back` seconds before the last time of the graphs */
  function inner(how, back, body) {
    for (const p of list)
      if (
        p.how === how &&
        n &&
        (!body || Frames.bodyOf(comp(p.of.id) ?? {}) === body)
      )
        lay(p, last - back, value(p));
  }
  /**
   * A reading v at time t, put on the times of the graphs: at its own time it stands as it is, and
   * between two readings there is a straight line. Before the first one, and next to a missing one,
   * nothing is known and nothing is written.
   */
  function lay(p, t, v) {
    if (p.t !== null && t < p.t) return;
    p.k = Math.max(Math.min(p.k, n), n - KEEP);
    const line = p.t !== null && t > p.t && Number.isFinite(v - p.v);
    for (; p.k < n && T[p.k % KEEP] <= t + 1e-9; p.k++) {
      const s = T[p.k % KEEP];
      p.d[p.k % KEEP] =
        Math.abs(s - t) <= 1e-9
          ? v
          : line
            ? p.v + ((v - p.v) * (s - p.t)) / (t - p.t)
            : NaN;
    }
    p.t = t;
    p.v = v;
  }

  // ---------------------------------------------------------------- numbers out of a graph
  /** first sample at or after time t */
  function from(t) {
    let a = 0,
      b = len();
    while (a < b) {
      const m = (a + b) >> 1;
      if (T[slot(m)] < t) a = m + 1;
      else b = m;
    }
    return a;
  }
  /** the reading nearest to time t */
  function near(t) {
    const i = Math.min(len() - 1, from(t));
    return i && t - T[slot(i - 1)] < T[slot(i)] - t ? i - 1 : i;
  }
  /**
   * Over samples a…b, but only what lies from t0 to t1. The graph is straight between two readings
   * next to each other, and mean and effective value are its exact integrals, cut at t0 and t1.
   * Where a reading is missing nothing is counted; `part` is the share of the time shown that was
   * (the time before 0 was never there to be read). `now` is the last reading in the time shown, never one just past its end. The
   * frequency is that of the rises through the middle: from the first to the last in each unbroken
   * stretch, never across a gap. A wobble smaller than a tenth of the swing does not count.
   */
  function numbers(p, a, b, t0 = -Infinity, t1 = Infinity) {
    let low = Infinity, // of all readings, for the axis
      high = -Infinity,
      at = -1,
      min = Infinity, // of what is counted
      max = -Infinity,
      s = 0,
      s2 = 0,
      time = 0;
    const cut = (i) => {
      const ta = T[slot(i - 1)],
        tb = T[slot(i)],
        u = p.d[slot(i - 1)],
        v = p.d[slot(i)];
      l = Math.max(ta, t0);
      r = Math.min(tb, t1);
      whole = Number.isFinite(v - u) && tb > ta;
      if (!whole || !(r > l)) return false;
      A = l === ta ? u : u + ((v - u) * (l - ta)) / (tb - ta);
      B = r === tb ? v : u + ((v - u) * (r - ta)) / (tb - ta);
      return true;
    };
    let l, r, A, B, whole;
    // a block that starts at sample i, lies in the time shown and has no gap up to the next one:
    // its number, or −1
    if (p.sum) keepUp(p);
    const base = p.sum && n > KEEP ? n - KEEP : 0;
    const block = (i) => {
      if (!p.sum || (base + i) % BLOCK || i + BLOCK >= b) return -1;
      const s = (base + i) % KEEP,
        j = s / BLOCK;
      return (base + i) / BLOCK < p.b &&
        p.sum[j] === p.sum[j] &&
        T[s] >= t0 &&
        T[(s + BLOCK) % KEEP] <= t1
        ? j
        : -1;
    };
    for (let i = a; i < b; i++) {
      const v = p.d[slot(i)];
      if (Number.isFinite(v)) {
        if (v < low) low = v;
        if (v > high) high = v;
        const t = T[slot(i)];
        if (t >= t0 && t <= t1) at = i;
      }
      if (i > a && cut(i)) {
        const h = r - l;
        s += (h * (A + B)) / 2;
        s2 += (h * (A * A + A * B + B * B)) / 3;
        time += h;
        if (A < min) min = A;
        if (B < min) min = B;
        if (A > max) max = A;
        if (B > max) max = B;
      }
      for (let j; (j = block(i)) >= 0; i += BLOCK) {
        const e = slot(i + BLOCK),
          v = p.d[e],
          lo = Math.min(p.lo[j], v),
          hi = Math.max(p.hi[j], v);
        s += p.sum[j];
        s2 += p.sum2[j];
        time += T[e] - T[slot(i)];
        if (lo < low) low = lo;
        if (hi > high) high = hi;
        if (lo < min) min = lo;
        if (hi > max) max = hi;
        at = i + BLOCK;
      }
    }
    if (!(high >= low)) return null;
    const out = {
      now: at < 0 ? null : p.d[slot(at)],
      at: at < 0 ? null : T[slot(at)],
      low,
      high,
      min: null,
      max: null,
      mean: null,
      rms: null,
      f: null,
      last: null,
      part: 0,
    };
    if (!time) return out;
    const mid = (min + max) / 2,
      band = 0.05 * (max - min);
    let armed = false,
      first = null,
      end = null,
      rises = 0,
      cycles = 0,
      over = 0;
    const close = () => {
      if (rises > 1) {
        cycles += rises - 1;
        over += end - first;
      }
      armed = false;
      first = null;
      rises = 0;
    };
    if (max - min > 1e-9 * Math.max(Math.abs(min), Math.abs(max)))
      for (let i = a; i < b; i++) {
        if (i > a) {
          if (cut(i)) {
            if (A < mid - band || B < mid - band) armed = true;
            if (armed && A < mid && B >= mid) {
              end = l + ((r - l) * (mid - A)) / (B - A);
              first ??= end;
              rises++;
            }
            if (B > mid + band) armed = false;
          } else if (!whole) close();
        }
        // blocks that stay on one side of the middle have no rise in them
        for (let j; (j = block(i)) >= 0; i += BLOCK) {
          const v = p.d[slot(i + BLOCK)];
          if (Math.max(p.hi[j], v) < mid - band) armed = true;
          else if (Math.min(p.lo[j], v) > mid + band) armed = false;
          else break;
        }
      }
    close();
    const from = t0 === -Infinity ? T[slot(a)] : Math.max(t0, 0),
      to = t1 === Infinity ? T[slot(b - 1)] : t1;
    return Object.assign(out, {
      min,
      max,
      mean: s / time,
      rms: Math.sqrt(s2 / time),
      s,
      s2,
      time,
      f: over > 0 ? cycles / over : null,
      last: end,
      part: Math.min(1, time / (to - from)),
    });
  }
  /*
   * The lowest and highest of every 8 readings, worked out once: the pictures ask for them many
   * times. NaN where one of the 8 is missing. Only readings that will not change any more are in.
   */
  const BLOCK = 8;
  function keepUp(p) {
    const sure = Math.min(n - 1, p.how === "step" ? n : p.k),
      gone = n > KEEP ? Math.ceil((n - KEEP) / BLOCK) : 0;
    p.b = Math.max(p.b, gone);
    for (; (p.b + 1) * BLOCK < sure; p.b++) {
      const s = (p.b * BLOCK) % KEEP;
      let low = p.d[s],
        high = low;
      for (let i = s + 1; i < s + BLOCK; i++) {
        const v = p.d[i];
        if (v !== v) low = NaN;
        if (v < low) low = v;
        if (v > high) high = v;
      }
      p.lo[s / BLOCK] = low;
      p.hi[s / BLOCK] = high;
      if (!p.sum) continue;
      // the integrals over it, as far as the first reading of the next one
      let one = 0,
        two = 0;
      for (let i = s; i < s + BLOCK; i++) {
        const j = (i + 1) % KEEP,
          h = T[j] - T[i],
          A = p.d[i],
          B = p.d[j];
        one += (h * (A + B)) / 2;
        two += (h * (A * A + A * B + B * B)) / 3;
      }
      p.sum[s / BLOCK] = one;
      p.sum2[s / BLOCK] = two;
    }
  }
  /** the lowest, the highest and the last reading of a…b, for the axis */
  function range(p, a, b) {
    keepUp(p);
    const first = n > KEEP ? n - KEEP : 0;
    let low = Infinity,
      high = -Infinity,
      end = -1;
    for (let i = a; i < b; i++) {
      const at = first + i,
        s = at % KEEP;
      let v = p.d[s],
        w = v;
      if (!(at % BLOCK) && at / BLOCK < p.b && i + BLOCK <= b) {
        const j = s / BLOCK;
        if (p.lo[j] === p.lo[j]) {
          v = p.lo[j];
          w = p.hi[j];
          i += BLOCK - 1;
        }
      }
      if (v < low) low = v;
      if (w > high) high = w;
      if (v === v) end = i;
    }
    return end < 0 ? null : { low, high, end };
  }
  /*
   * The whole run. Every reading of the last minute or so is kept (KEEP of them); of what came before
   * there is, for each stretch of `w` readings, the lowest, the highest and the integrals. When there
   * are too many stretches, two by two become one. So a graph of an hour costs what one of a minute does.
   */
  function store() {
    if (!list.length) return;
    // what bars and robots still have to read is waited for, but not for ever
    const sure = Math.max(
      n - KEEP / 2,
      Math.min(n - 1, ...list.map((p) => (p.how === "step" ? n : p.k)))
    );
    if ((old.m + 1) * old.w > sure) return;
    for (const p of list) keepUp(p);
    for (; (old.m + 1) * old.w <= sure; old.m++) {
      if (old.m === OLD) {
        halve();
        if ((old.m + 1) * old.w > sure) break;
      }
      const a = old.m * old.w,
        b = a + old.w,
        first = Math.max(a, n - KEEP);
      if (b <= first) continue;
      old.T[old.m] = T[first % KEEP];
      old.T[old.m + 1] = T[b % KEEP];
      for (const p of list) {
        let low = Infinity,
          high = -Infinity,
          one = 0,
          two = 0,
          time = 0;
        for (let i = first; i < b; i++) {
          const s = i % KEEP,
            j = s / BLOCK;
          if (!(i % BLOCK) && i / BLOCK < p.b && p.sum[j] === p.sum[j]) {
            if (p.lo[j] < low) low = p.lo[j];
            if (p.hi[j] > high) high = p.hi[j];
            one += p.sum[j];
            two += p.sum2[j];
            time += T[(i + BLOCK) % KEEP] - T[s];
            i += BLOCK - 1;
            continue;
          }
          const A = p.d[s],
            B = p.d[(i + 1) % KEEP],
            h = T[(i + 1) % KEEP] - T[s];
          if (A < low) low = A;
          if (A > high) high = A;
          if (B - A !== B - A) continue;
          one += (h * (A + B)) / 2;
          two += (h * (A * A + A * B + B * B)) / 3;
          time += h;
        }
        const o = p.o,
          k = old.m;
        o.lo[k] = high >= low ? low : NaN;
        o.hi[k] = high >= low ? high : NaN;
        o.sum[k] = one;
        o.sum2[k] = two;
        o.time[k] = time;
      }
    }
  }
  function halve() {
    const less = (a, b) => (a !== a || b < a ? b : a),
      more = (a, b) => (a !== a || b > a ? b : a),
      both = (a, b) => (a !== a ? b : b !== b ? a : a + b);
    for (let i = 0; i < OLD / 2; i++) old.T[i] = old.T[2 * i];
    old.T[OLD / 2] = old.T[OLD];
    for (const { o } of list)
      for (const [k, f] of [
        ["lo", less],
        ["hi", more],
        ["sum", both],
        ["sum2", both],
        ["time", both],
      ]) {
        for (let i = 0; i < OLD / 2; i++)
          o[k][i] = f(o[k][2 * i], o[k][2 * i + 1]);
        o[k].fill(NaN, OLD / 2);
      }
    old.m = OLD / 2;
    old.w *= 2;
  }
  /** the stretches that begin before the readings kept whole, from t0 to t1: the first, and the one after the last */
  function before(t0, t1) {
    if (!n || t0 >= T[slot(0)] || !old.m) return [0, 0];
    const find = (t) => {
      let a = 0,
        b = old.m;
      while (a < b) {
        const m = (a + b) >> 1;
        if (old.T[m] < t) a = m + 1;
        else b = m;
      }
      return a;
    };
    return [Math.max(0, find(t0) - 1), find(Math.min(t1, T[slot(0)]))];
  }
  /** the numbers of what was, joined to those of what is kept whole */
  function since(p, m, [a, b], t0, t1) {
    let min = Infinity,
      max = -Infinity,
      s = 0,
      s2 = 0,
      time = 0;
    const o = p.o;
    for (let i = a; i < b; i++) {
      if (!(o.time[i] > 0)) continue;
      min = Math.min(min, o.lo[i]);
      max = Math.max(max, o.hi[i]);
      // of the first and the last only the share that lies in the time shown and before the rest
      const share =
        (Math.min(old.T[i + 1], t1, T[slot(0)]) - Math.max(old.T[i], t0)) /
        (old.T[i + 1] - old.T[i]);
      if (!(share > 0)) continue;
      s += share * o.sum[i];
      s2 += share * o.sum2[i];
      time += share * o.time[i];
    }
    if (!time) return m;
    const both = m?.time ? m : { time: 0, s: 0, s2: 0, min, max };
    time += both.time;
    const e = at(p, Math.min(t1, last));
    return {
      now: e && (e.lo + e.hi) / 2,
      at: e && e.t,
      f: null,
      last: null,
      ...m,
      min: Math.min(min, both.min),
      max: Math.max(max, both.max),
      mean: (s + both.s) / time,
      rms: Math.sqrt((s2 + both.s2) / time),
      lately: true,
      part: Math.min(1, time / (Math.min(t1, last) - Math.max(t0, 0))),
    };
  }
  /** what p was at time t: one reading, or where only a stretch is known its lowest and highest */
  function at(p, t) {
    if (t >= T[slot(0)]) {
      const s = slot(near(t)),
        v = p.d[s];
      return v === v ? { t: T[s], lo: v, hi: v } : null;
    }
    const [, b] = before(t, t);
    if (!b) return null;
    const { lo, hi } = p.o;
    return lo[b - 1] === lo[b - 1]
      ? { t: (old.T[b - 1] + old.T[b]) / 2, lo: lo[b - 1], hi: hi[b - 1] }
      : null;
  }
  let shown = null; // the times at the edges of the picture, for the cursors
  let turn = 0; // whose numbers are worked out in this picture
  const say = (v, unit, places = 4) => {
    if (v === null || v === undefined || v !== v) return "—";
    const a = Math.abs(v);
    if (a && (a < 1e-3 || a >= 1e5)) {
      const [m, e] = v.toExponential(places - 2).split("e");
      return `${m}×10${[...String(+e)].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c] ?? "⁻").join("")} ${unit}`;
    }
    return `${+v.toPrecision(places)} ${unit}`;
  };
  /** as many places as tell the lowest from the highest */
  const apart = ({ min, max }) =>
    max > min
      ? Math.max(
          4,
          Math.min(
            12,
            2 + Math.ceil(Math.log10(Math.max(-min, max) / (max - min)))
          )
        )
      : 4;

  // ---------------------------------------------------------------- the box under the page
  // a robot or a bar is read at its own steps; what is known once a picture, once a picture
  const HOW = {
    step: "",
    robot: "read at its own steps, straight lines between",
    frame: "read at its own steps, straight lines between",
    picture: "read once a picture, straight lines between",
  };
  const box = el("section");
  box.id = "scope";
  box.hidden = true;
  box.setAttribute("aria-label", "Graphs");
  box.innerHTML = `<header><b>Graphs</b>
    <button data-do="add">+ Probe</button>
    <button data-do="fit" aria-expanded="false" title="the line, parabola, sine or exponential that lies nearest to the readings, with how sure its numbers are">Fit</button>
    <button data-do="own" aria-expanded="false" title="draw a formula of the time beside what is measured">+ Formula</button>
    <label>width <select data-do="span"></select></label>
    <label data-t title="each sweep starts where the first probe's value rises through its middle, so a repeating curve stands still"><input type="checkbox" data-do="still"> hold still</label>
    <label title="a phase plot: one probe over another, instead of over time"><input type="checkbox" data-do="pair"> phase plot</label>
    <label title="how much of each frequency is in what is shown: a Fourier transform"><input type="checkbox" data-do="tones"> spectrum</label>
    <label data-xy>up <select data-do="up" aria-label="the probe that goes up"></select></label>
    <label data-xy>across <select data-do="across" aria-label="the probe that goes across"></select></label>
    <span></span>
    <button data-do="live" hidden title="back to the latest readings, with all of them in sight (double-click the graph)">Now</button>
    <button data-do="out" aria-label="Zoom out" title="show more time (or the wheel on the graph)">−</button>
    <button data-do="in" aria-label="Zoom in" title="show less time (or the wheel on the graph; on the numbers at the left, or with Shift, it zooms the values)">+</button>
    <button data-do="marks" aria-pressed="false" title="two times on the graph: how far apart they are, and how much each reading changed between them">Cursors</button>
    <button data-do="where" aria-pressed="false" title="how much energy each part of the machines has now: of motion, and stored in height, springs and magnets">Energy</button>
    <button data-do="csv" title="save every reading still kept, for a spreadsheet. The newest 180,000 are; of older ones only their lowest and highest. Saving the system saves the probes, not their readings.">Save</button>
    <button data-do="copy" title="copy the numbers in sight as a table, 500 rows at most: paste it into an empty line of Desmos, or into a spreadsheet">Copy</button>
    <button data-do="wipe">Clear</button>
    <button data-do="shut" aria-label="Close the graphs">×</button></header>
    <form hidden><label>y = <input aria-label="A formula of the time t" placeholder="cos(2t)" spellcheck="false" autocomplete="off"></label>
    <label>in <select aria-label="Its unit"></select></label><button>Draw</button>
    <small>t is the time; p1 is what probe 1 reads, so p1 − cos(2t) is how far the two are apart</small></form>
    <form class="fit" hidden><label>probe <select data-fit="who" aria-label="the probe a curve is fitted to"></select></label>
    <label>curve <select data-fit="kind" aria-label="the kind of curve"></select></label><button>Fit</button>
    <small>Through the readings between the cursors, or through all that are shown</small></form>
    <div class="sbody"><canvas></canvas><div class="slist"></div></div>`;
  $("graph").append(box);
  const act = (k) => box.querySelector(`[data-do="${k}"]`),
    cv = box.querySelector("canvas"),
    c = cv.getContext("2d"),
    rows = box.querySelector(".slist");
  for (const s of SPANS)
    act("span").append(
      new Option(
        s < 1
          ? `${+(s * 1000).toFixed(0)} ms`
          : s === Infinity
            ? "whole run"
            : s > 60
              ? `${s / 60} min`
              : `${s} s`,
        s
      )
    );
  /** so much of the latest time, whatever it is */
  function wide(s, chose = true) {
    span = s;
    win = null;
    dirty = true;
    const own = act("span").querySelector("[data-own]");
    if (SPANS.includes(s)) own?.remove();
    else {
      const o = own ?? new Option();
      o.dataset.own = "";
      o.value = s;
      o.textContent = say(s, "s");
      act("span").append(o);
    }
    act("span").value = s;
    if (chose) picked = s;
  }
  act("span").value = span;
  act("span").onchange = (e) => wide(+e.target.value);
  /** the latest again, and every value in sight */
  function live() {
    band = null;
    win = flat = null;
    axes.clear();
    wide(picked);
  }
  act("live").onclick = live;
  /** the time shown, f times as long, about the time `about`; the running end stays where it is */
  function zoom(f, about) {
    if (!shown || n < 2) return;
    if (tones) {
      band = Math.max(1e-9, toneEnd * f);
      dirty = true;
      return;
    }
    const { t0, end } = shown,
      was = end - t0,
      least = Math.max(
        4 * (last - T[slot(Math.max(0, len() - 2))]),
        1e-12 * last,
        1e-9
      ),
      now = Math.min(Math.max(was * f, least), Math.max(10, 1.2 * last)),
      k = now / was;
    if (!win && (playing || about === undefined)) return wide(now, false);
    about ??= (t0 + end) / 2;
    go(about - (about - t0) * k, about + (end - about) * k);
  }
  /** look at the time from a to b. At the running end it goes on running */
  function go(a, b) {
    const d = b - a;
    if (b >= last) return wide(d, false);
    if (a < 0) [a, b] = [0, d];
    win = [a, b];
    dirty = true;
  }
  const at0 = (z) => () => {
    if (!pair) return zoom(z);
    if (lanes[0]) flatten(z, 0.5, 0.5);
  };
  act("in").onclick = at0(1 / 1.6);
  act("out").onclick = at0(1.6);
  /** one probe over another: both axes, about a point at so much of the width and the height */
  function flatten(f, u, v) {
    const { x0, x1, lo, hi } = lanes[0],
      x = x0 + u * (x1 - x0),
      y = lo + v * (hi - lo);
    flat = [
      x + (x0 - x) * f,
      x + (x1 - x) * f,
      y + (lo - y) * f,
      y + (hi - y) * f,
    ];
    dirty = true;
  }
  act("still").onchange = (e) => ((still = e.target.checked), (dirty = true));
  act("pair").onchange = (e) => {
    pair = e.target.checked;
    if (pair) tones = false;
    drawList();
  };
  act("across").onchange = (e) => ((xy[0] = +e.target.value), (dirty = true));
  act("up").onchange = (e) => ((xy[1] = +e.target.value), (dirty = true));
  act("shut").onclick = () => show(false);
  act("wipe").onclick = () => {
    if (aside) return bringBack();
    setAside();
    forget();
    marks = null;
    act("marks").classList.remove("on");
    act("marks").setAttribute("aria-pressed", false);
    for (const p of list) p.was = null;
  };
  act("add").onclick = () => {
    aim = aim ? null : { at: null };
    act("add").classList.toggle("on", !!aim);
    if (aim)
      toast(
        "Press a part, a wire or an empty place to measure there. Esc: never mind."
      );
  };
  const form = box.querySelector("form"),
    entry = form.querySelector("input"),
    unitOf = form.querySelector("select"),
    hint = form.querySelector("small"),
    help = hint.textContent;
  act("own").onclick = () => {
    form.hidden = !form.hidden;
    act("own").setAttribute("aria-expanded", !form.hidden);
    act("own").classList.toggle("on", !form.hidden);
    if (form.hidden) return;
    if (!fitting.hidden) act("fit").onclick();
    const units = [...new Set(list.map((p) => p.unit))];
    unitOf.replaceChildren(
      ...(units.length ? units : ["m"]).map((u) => new Option(u, u))
    );
    hint.textContent = help;
    entry.focus();
  };
  entry.oninput = () => (hint.textContent = help);
  form.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") act("own").onclick();
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    const text = entry.value.trim();
    try {
      for (const k of Formula.read(text).probes)
        if (!list[k - 1]) throw new Error(`There is no probe ${k}.`);
        else if (list[k - 1].of.kind === "formula")
          throw new Error(`Probe ${k} is a formula itself: write it out.`);
        else if (list[k - 1].how !== "step")
          throw new Error(
            `Probe ${k} keeps a time of its own: a formula cannot follow it.`
          );
    } catch (err) {
      hint.textContent = err.message;
      return;
    }
    put({ kind: "formula", id: text, unit: unitOf.value || "m" }, "f");
    entry.value = "";
  };
  // ---------------------------------------------------------------- a curve through the readings
  const fitting = box.querySelector("form.fit"),
    [who, kindOf] = fitting.querySelectorAll("select"),
    found = fitting.querySelector("small"),
    asked = found.textContent,
    drawn = new Map(); // probe → the curve fitted to it
  for (const [k, { name }] of Object.entries(Measure.KINDS))
    kindOf.append(new Option(name, k));
  const listWho = () => {
    const was = who.value;
    who.replaceChildren(
      ...list.flatMap((p, i) =>
        p.of.as ? [] : [new Option(`${i + 1}: ${p.name}`, i)]
      )
    );
    if ([...who.options].some((o) => o.value === was)) who.value = was;
  };
  act("fit").onclick = () => {
    fitting.hidden = !fitting.hidden;
    act("fit").setAttribute("aria-expanded", !fitting.hidden);
    act("fit").classList.toggle("on", !fitting.hidden);
    if (fitting.hidden) return;
    if (!form.hidden) act("own").onclick();
    listWho();
    found.textContent = asked;
  };
  fitting.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") act("fit").onclick();
  });
  who.onchange = kindOf.onchange = () => (found.textContent = asked);
  /** the finite readings of p from t0 to t1: [times, values] */
  function readings(p, t0, t1, whole = false) {
    let ts = [],
      ys = [];
    for (let i = from(t0); i < len() && T[slot(i)] <= t1; i++) {
      const s = slot(i);
      if (p.d[s] === p.d[s]) {
        ts.push(T[s]);
        ys.push(p.d[s]);
      } else if (whole) [ts, ys] = [[], []];
    }
    return [ts, ys];
  }
  /** a number and its error: the error with two figures, the number as far as that goes */
  function sure(v, e, unit) {
    if (!(e > 1e-12 * Math.abs(v))) return say(v, unit, 6).trim();
    const places = Math.max(
      2,
      Math.min(12, 2 + Math.floor(Math.log10(Math.abs(v) / e || 1)))
    );
    return `${say(v, "", places)}± ${say(e, unit, 2)}`;
  }
  fitting.onsubmit = (e) => {
    e.preventDefault();
    const p = list[who.value];
    if (!p || !shown || n < 2)
      return void (found.textContent = "Nothing has been measured yet.");
    const [a, b] = marks
        ? [Math.min(...marks), Math.max(...marks)]
        : [shown.t0, shown.end],
      res = Measure.fit(kindOf.value, ...readings(p, a, b));
    if (!res)
      return void (found.textContent =
        "Too few readings for this curve there.");
    const per = (u) => PER[u] ?? `${u}/s`,
      units = {
        "1,0": p.unit,
        "1,-1": per(p.unit),
        "1,-2": per(per(p.unit)),
        "0,1": "s",
        "0,-1": "rad/s",
      };
    found.textContent = [
      ...res.values.map(([k, v, u, d]) => `${k} ${sure(v, u, units[d])}`),
      `off by ${say(res.rms, p.unit, 2)} (rms)`,
      ...(res.r2 === null ? [] : [`R² ${+res.r2.toFixed(6)}`]),
      // of a long run only the last minute is kept reading by reading
      `from ${say(res.t0, "s")} to ${say(res.t0 + res.T, "s")}`,
    ]
      .join(" · ")
      .replace(/-(?=\d)/g, "−");
    found.title =
      "± is one standard error, from the scatter of the readings about the curve. Neighbouring readings that scatter together count for fewer. It says nothing about whether this is the right kind of curve.";
    const old = list.indexOf(drawn.get(p)),
      of = {
        kind: "formula",
        id: res.text,
        unit: p.unit,
        as: `${Measure.KINDS[res.kind].name} through ${p.name}`,
      };
    if (old < 0 && list.length >= MOST)
      return void (found.textContent += ` · not drawn: ${MOST} graphs are the most`);
    put(of, "f", { quiet: true, instead: old < 0 ? undefined : old });
    drawn.set(p, list.at(old < 0 ? -1 : old));
  };
  // ---------------------------------------------------------------- the tones
  let tones = false,
    band = null; // the highest frequency shown, where a person has chosen it
  act("tones").onchange = (e) => {
    tones = e.target.checked;
    if (tones) pair = false;
    band = null;
    drawList();
  };
  let turnOf = -1e9; // when one was last worked out while it ran
  /** the spectrum of what p read from t0 to t1, in its last stretch without a gap */
  function toneOf(p, t0, t1, live) {
    const now = performance.now(),
      key = `${live} ${n} ${t0} ${t1}`;
    if (
      p.tone?.key === key ||
      (live &&
        // while it runs: each once a second, and one in a picture
        (now - (p.tone?.at ?? -1e9) < 1000 || now - turnOf < 40))
    )
      return p.tone;
    const s = Measure.spectrum(
      ...readings(p, t0, t1, true),
      live ? 32768 : undefined,
      !live
    );
    if (live) turnOf = now;
    return (p.tone = { key, at: now, s, top: s ? Measure.peaks(s) : [] });
  }
  function drawTones(W, H, t0, t1, live) {
    const all = list
      .map((p) => [p, toneOf(p, t0, t1, live)])
      .filter((x) => x[1]?.s);
    c.textAlign = "left";
    if (!all.length) {
      c.fillStyle = INK.number;
      c.fillText("Too few readings for a spectrum yet.", 16, 24);
      return;
    }
    const nyq = Math.min(...all.map(([, x]) => x.s.top));
    // as far as anything reaches a hundredth of the strongest line
    let far = 0;
    for (const [, { s }] of all) {
      const top = s.A.reduce((a, b) => Math.max(a, b), 0);
      let k = s.A.length - 1;
      while (k > 8 && !(s.A[k] > 0.01 * top)) k--;
      far = Math.max(far, k * s.df);
    }
    const end = Math.min(nyq, band ?? 1.3 * far),
      units = [...new Set(all.map(([p]) => p.unit))],
      foot = 18,
      h = (H - foot - 4) / units.length,
      X = (f) => L + (f / end) * (W - L - R);
    toneEnd = end;
    c.textAlign = "center";
    const at = ticks(0, end, Math.max(3, W / 110)),
      [texts, ten] = labels(at, 90);
    at.forEach((f, i) => {
      c.fillStyle = INK.grid;
      c.fillRect(X(f), 4, 1, H - foot - 4);
      c.fillStyle = INK.number;
      c.fillText(`${texts[i]}${ten ? `·${TEN(ten)}` : ""} Hz`, X(f), H - 5);
    });
    units.forEach((unit, k) => {
      const mine = all.filter(([p]) => p.unit === unit),
        top = 4 + k * h,
        most =
          1.25 *
          Math.max(
            1e-300,
            ...mine.map(([, x]) => x.s.A.reduce((a, b) => Math.max(a, b), 0))
          ),
        Y = (v) => top + h - 3 - (v / most) * (h - 6),
        rungs = ticks(0, most, Math.max(2, h / 34)),
        [texts, ten] = labels(rungs);
      c.textAlign = "right";
      rungs.forEach((v, i) => {
        c.fillStyle = v ? INK.grid : INK.axis;
        c.fillRect(L, Y(v), W - L - R, 1);
        c.fillStyle = INK.number;
        if (Y(v) - top > 22) c.fillText(texts[i], L - 7, Y(v) + 4);
      });
      c.textAlign = "left";
      c.fillStyle = INK.text;
      c.fillText(ten ? `${TEN(ten)} ${unit}` : unit, 6, top + 13);
      c.fillStyle = INK.axis;
      c.fillRect(L, top + 3, 1, h - 6);
      const said = [];
      for (const [p, { s, top: lines }] of mine) {
        line(
          () => {
            const step = Math.max(
              1,
              Math.floor(end / s.df / (2 * (W - L - R)))
            );
            c.moveTo(X(0), Y(0));
            if (s.fine) {
              for (let i = 1; i < s.fine.length && (i * s.df) / 4 <= end; i++)
                c.lineTo(X((i * s.df) / 4), Y(s.fine[i]));
              return;
            }
            for (let i = 1; i < s.A.length && i * s.df <= end; i += step) {
              let v = 0;
              for (let j = i; j < i + step && j < s.A.length; j++)
                if (s.A[j] > v) v = s.A[j];
              c.lineTo(X(i * s.df), Y(v));
            }
          },
          hue(p),
          2
        );
        // a fitted curve has the tones of what it was fitted to
        for (const { f, a } of p.of.as ? [] : lines) {
          if (f > end) continue;
          glow(X(f), Y(a), hue(p));
          const text = `${say(f, "Hz")} · ${say(a, p.unit, 3)}`,
            w = c.measureText(text).width,
            left = X(f) + w + 12 > W - R,
            x = X(f) + (left ? -10 - w : 10);
          let y = Math.max(top + 13, Y(a) + 4);
          while (
            said.some(
              (r) => Math.abs(r[1] - y) < 14 && x < r[0] + r[2] && x + w > r[0]
            )
          )
            y += 14;
          if (y > top + h - 4) continue;
          said.push([x, y, w]);
          c.lineWidth = 4;
          c.strokeStyle = INK.paper;
          c.strokeText(text, x, y);
          c.fillStyle = hue(p);
          c.fillText(text, x, y);
        }
      }
    });
    c.textAlign = "right";
    c.fillStyle = INK.number;
    const T = Math.max(...all.map(([, x]) => x.s.T));
    c.fillText(
      `amplitudes, from ${say(T, "s")} read ${say(2 * nyq, "Hz")}: up to ${say(nyq, "Hz")} can be told, lines nearer than ${say(2 / T, "Hz")} run together`,
      W - R - 4,
      16
    );
  }
  let toneEnd = 1;
  act("csv").onclick = async () => {
    if (!n || !list.length) return toast("Nothing has been measured yet.");
    const all = len(),
      told = `${all.toLocaleString("en")} readings, from ${short(+T[slot(0)].toFixed(3))} to ${short(+last.toFixed(3))} s${n > KEEP ? ". Older ones are gone" : ""}.`,
      parts = [],
      b = act("csv");
    b.disabled = true;
    try {
      // in pieces, so that no picture waits for it
      let since = performance.now();
      for (const piece of lines(true)) {
        // turned into bytes here: all of them at once would hold the page for a tenth of a second
        parts.push(new Blob([piece]));
        if (performance.now() - since < 6) continue;
        await new Promise((r) => setTimeout(r));
        since = performance.now();
      }
    } finally {
      b.disabled = false;
    }
    const a = el("a");
    a.href = URL.createObjectURL(new Blob(parts, { type: "text/csv" }));
    a.download = "graphs.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(told);
  };
  /** the table of all readings, some rows at a time; `own`: of a copy, as the graphs go on */
  function* lines(own) {
    const quote = (s) => `"${s.replace(/"/g, '""')}"`,
      many = len(),
      begin = slot(0),
      copy = (d) => (own ? d.slice(0, many) : d),
      times = copy(T),
      cols = list.map((p) => copy(p.d));
    yield [
      quote("time (s)"),
      ...list.map((p) =>
        quote(
          `${p.whose}: ${p.name} (${p.unit})${HOW[p.how] && `, ${HOW[p.how]}`}`
        )
      ),
    ].join(",");
    for (let i = 0; i < many; ) {
      let s = "";
      for (const to = Math.min(many, i + 500); i < to; i++) {
        const k = (begin + i) % KEEP;
        s += "\n" + times[k];
        for (const d of cols) s += d[k] === d[k] ? "," + d[k] : ",";
      }
      yield s;
    }
  }
  const csv = () => [...lines()].join("");
  /**
   * The readings in sight as a table with tabs between, as Desmos and spreadsheets take it: readings as
   * they were made, `most` of them evenly picked where there are more.
   */
  function table(most = 500) {
    if (!shown || n < 2) return null;
    const a = from(shown.t0),
      b = Math.min(len(), from(shown.end + ulps())),
      step = Math.max(1, (b - 1 - a) / (most - 1)),
      out = [["t_{ime}", ...list.map((_, i) => `p_{${i + 1}}`)].join("\t")];
    for (let x = a; Math.round(x) < b; x += step) {
      const s = slot(Math.round(x));
      out.push(
        [T[s], ...list.map((p) => p.d[s])]
          .map((v) => (v === v ? String(+v.toPrecision(12)) : ""))
          .join("\t")
      );
    }
    return {
      text: out.join("\n"),
      rows: out.length - 1,
      all: b - a,
      t0: T[slot(a)],
      t1: T[slot(b - 1)],
    };
  }
  act("copy").onclick = () => {
    const x = list.length && table();
    if (!x || !x.rows) return toast("Nothing has been measured yet.");
    Eqs.send(
      x.text,
      `Copied ${x.rows} rows${x.rows < x.all ? ` of ${x.all.toLocaleString("en")}, evenly picked` : ""}, from ${say(x.t0, "s")} to ${say(x.t1, "s")}: the time, then ${list.map((p, i) => `p${i + 1} in ${p.unit}`).join(", ")}.${list.length > 5 ? " Desmos takes the first five of them." : ""}`
    );
  };
  let high = 236; // pixels
  function show(yes) {
    if (yes !== on) fit(yes, high);
  }
  function fit(yes, tall) {
    on = yes;
    high = Math.round(
      Math.max(120, Math.min(tall, $("graph").clientHeight - 160))
    );
    grip.setAttribute("aria-valuenow", high);
    box.hidden = !on;
    button.setAttribute("aria-pressed", on);
    // the page above it keeps its scale and its middle
    const h = calcHost.clientHeight,
      v = [...view];
    $("graph").style.setProperty("--dock", on ? `${high}px` : "0px");
    calcHost.style.bottom = on ? `${high}px` : "0";
    calc.resize();
    const k = calcHost.clientHeight / h,
      mid = (v[2] + v[3]) / 2,
      r = ((v[3] - v[2]) / 2) * k,
      u = (v[0] + v[1]) / 2,
      s = (v[1] - v[0]) / 2;
    // a smaller page shows as much as before
    fitBounds([u - s / k, u + s / k, mid - r / k, mid + r / k]);
    if (!on) aim = null;
    drawList();
  }
  // the edge between the page and the graphs: dragged, or moved with the arrow keys
  const grip = el("div", "sgrip");
  grip.tabIndex = 0;
  grip.title = "drag, or use the arrow keys, for taller or lower graphs";
  for (const [k, v] of Object.entries({
    role: "separator",
    "aria-orientation": "horizontal",
    "aria-label": "Height of the graphs",
    "aria-valuemin": 120,
  }))
    grip.setAttribute(k, v);
  box.prepend(grip);
  grip.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const y = e.clientY,
      was = high,
      move = (o) => fit(true, was + y - o.clientY),
      up = () => {
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
      };
    grip.setPointerCapture(e.pointerId);
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up);
    grip.addEventListener("pointercancel", up);
  });
  grip.addEventListener("keydown", (e) => {
    const by = { ArrowUp: 24, ArrowDown: -24 }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    fit(true, high + by);
  });
  const button = el("button", "", "Graphs");
  button.id = "graphs";
  button.title = "measure parts and wires, and draw what they do over time";
  button.setAttribute("aria-pressed", false);
  button.onclick = () => show(!on);
  $("collide").after(button);

  /** a point has no panel, so what is read there is chosen in the list */
  function choice(p) {
    const s = el("select");
    s.setAttribute("aria-label", "what is read here");
    for (const [k, name] of offers(p.of))
      s.append(new Option(`${p.whose}: ${name}`, k, false, k === p.key));
    s.onchange = () => {
      const o = offers(p.of).find((x) => x[0] === s.value),
        i = list.indexOf(p);
      if (!o || list.some((x) => x.key === o[0] && same(x.of, p.of)))
        return drawList();
      put(p.of, o[0], { quiet: true, instead: i });
    };
    return s;
  }
  function drawList() {
    dirty = true;
    rows.replaceChildren();
    act("pair").disabled = list.length < 2;
    act("pair").checked = pair;
    act("tones").checked = tones;
    act("tones").disabled = !list.length;
    act("marks").disabled = pair || tones || !list.length;
    listWho();
    for (const x of box.querySelectorAll("[data-xy]")) x.hidden = !pair;
    box.querySelector("[data-t]").hidden = pair || tones;
    if (!list.length) {
      const p = el(
        "p",
        "note",
        "Press “+ Probe”, then a part, a wire, or an empty place to read the fields and the air there. Or choose a part and look under “Measure” in its panel."
      );
      const e = el("button", "", "Energy of the machines");
      e.title =
        "of the parts moved by one set of equations: not circuits, water, gas, bars or robots";
      e.onclick = () =>
        ["H", "T", "V"].forEach((k) => put({ kind: "whole" }, k));
      rows.append(p);
      if (N?.n) rows.append(e);
      return;
    }
    list.forEach((p, i) => {
      const r = el("div", "probe"),
        dot = el("i"),
        name =
          p.of.kind === "point"
            ? choice(p)
            : el("b", "", `${p.whose}: ${p.name}`),
        x = el("button", "", "×"),
        num = el("small");
      dot.style.background = hue(p);
      dot.textContent = i + 1;
      x.setAttribute("aria-label", `take the probe off: ${p.name}`);
      x.onclick = () => drop(p);
      p.row = num;
      r.append(dot, name, x, num);
      rows.append(r);
    });
    if (Math.max(...xy) >= list.length || xy[0] === xy[1]) xy = [0, 1];
    for (const [k, i] of [
      ["across", 0],
      ["up", 1],
    ]) {
      act(k).replaceChildren(
        ...list.map((p, j) => new Option(`${j + 1}: ${p.name}`, j))
      );
      act(k).value = xy[i];
    }
  }

  // ---------------------------------------------------------------- the picture
  /** round numbers for an axis */
  function ticks(a, b, many) {
    const raw = (b - a) / many,
      e = 10 ** Math.floor(Math.log10(raw)),
      s = [1, 2, 5, 10].find((k) => k * e >= raw) * e,
      out = [];
    for (let i = Math.ceil(a / s - 1e-9); i * s <= b + 1e-9 * s; i++)
      out.push(+(i * s).toPrecision(12));
    return out;
  }
  const short = (v) =>
    v && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e5)
      ? v.toExponential(1)
      : String(+v.toPrecision(6));
  const TEN = (e) =>
    `10${[...String(e)].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c] ?? "⁻").join("")}`;
  /**
   * The numbers beside an axis, no two alike: a power of ten that all share goes to the unit (nm to
   * 10¹² m), and where they differ in late places only, what they have in common goes there too.
   * [the texts, the power of ten or 0, what is to be added or 0]
   */
  function labels(vs, wide = L - 12) {
    if (!vs.length) return [[], 0, 0];
    const step = vs.length > 1 ? vs[1] - vs[0] : Math.abs(vs[0]) || 1,
      write = (vs) => {
        const most = Math.max(step, ...vs.map(Math.abs)),
          e =
            most < 1e-3 || most >= 1e5
              ? 3 * Math.floor(Math.log10(most) / 3 + 1e-9)
              : 0,
          places = Math.max(
            0,
            Math.min(20, e - Math.floor(Math.log10(step) + 1e-9))
          );
        return [
          vs.map((v) =>
            sign((v / 10 ** e).toFixed(places)).replace(/^−(0\.?0*)$/, "$1")
          ),
          e,
        ];
      },
      [texts, e] = write(vs);
    if (texts.every((s) => c.measureText(s).width <= wide))
      return [texts, e, 0];
    const mid = vs[vs.length >> 1];
    return [...write(vs.map((v) => +(v - mid).toPrecision(6))), mid];
  }
  /** all its places */
  const far = (v) => sign(String(+v.toPrecision(12)));
  /** the values an axis shows; `far` is the largest ever read there: 10⁻¹² of it is rounding, not motion */
  const room = (lo, hi, far = 0) => {
    const d = hi - lo,
      least = Math.max(
        1e-6 * Math.max(Math.abs(lo), Math.abs(hi), 1e-9),
        1e-12 * far
      );
    return d > least
      ? [lo - 0.08 * d, hi + 0.08 * d]
      : Math.max(Math.abs(lo), Math.abs(hi)) < 1e-12 * far
        ? [-0.5 * far, 0.5 * far] // it came to rest: the line stays at 0, on the scale it moved on
        : [lo - 0.5 * (Math.abs(lo) || 1), hi + 0.5 * (Math.abs(hi) || 1)];
  };
  /** the largest that was seen of a probe since the clock began */
  const farthest = (p) =>
    p.r
      ? (p.most = Math.max(p.most ?? 0, Math.abs(p.r.low), Math.abs(p.r.high)))
      : 0;
  function size() {
    const W = cv.clientWidth,
      H = cv.clientHeight,
      k = devicePixelRatio || 1;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) {
      cv.width = Math.round(W * k);
      cv.height = Math.round(H * k);
    }
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, W, H);
    c.font = FONT;
    return [W, H];
  }
  function line(points, colour, wide, alpha = 1) {
    c.globalAlpha = alpha;
    c.strokeStyle = colour;
    c.lineWidth = wide;
    c.lineJoin = "round";
    c.beginPath();
    points();
    c.stroke();
    c.globalAlpha = 1;
  }
  /**
   * A graph of p over time, t0 at the left edge and k pixels a second: where many readings fall on
   * one half pixel, its lowest and highest. Blocks that lie on one of them whole go in one piece.
   */
  function curve(p, a, b, t0, k, Y) {
    keepUp(p);
    const { d, lo, hi } = p,
      first = n > KEEP ? n - KEEP : 0;
    let col = null, // the half pixel being gathered, and the time it ends
      until = -Infinity,
      low = 0,
      high = 0,
      end = 0,
      up = true;
    const flush = () => {
      if (col === null) return;
      const x = col / 2,
        y = Y(low);
      if (up) c.moveTo(x, y);
      c.lineTo(x, y);
      if (high !== low) c.lineTo(x, Y(high));
      c.lineTo(x, Y(end));
      up = false;
    };
    for (let i = first + a, to = first + b; i < to; i++) {
      const s = i % KEEP,
        t = T[s];
      let v = d[s],
        w = v;
      if (v !== v) {
        flush();
        col = null;
        until = -Infinity;
        up = true;
        continue;
      }
      if (t >= until) {
        flush();
        col = Math.round(2 * (L + (t - t0) * k));
        until = t0 + ((col + 0.5) / 2 - L) / k;
        low = high = v;
      }
      if (
        !(i % BLOCK) &&
        i / BLOCK < p.b &&
        i + BLOCK <= to && // nothing from after the time shown
        T[s + BLOCK - 1] < until
      ) {
        const j = s / BLOCK;
        if (lo[j] === lo[j]) {
          v = lo[j];
          w = hi[j];
          i += BLOCK - 1;
        }
      }
      if (v < low) low = v;
      if (w > high) high = w;
      end = d[i % KEEP];
    }
    flush();
  }
  /** the same of what came before the readings kept whole: each stretch from its lowest to its highest */
  function long(p, [a, b], t0, k, Y) {
    const { lo, hi } = p.o,
      mid = (i) => (old.T[i] + old.T[i + 1]) / 2;
    if ((old.T[b] - old.T[a]) * k > b - a) {
      // seen from close by: a line through the middles, in a pale band from lowest to highest
      let pen = false;
      const band = [];
      for (let i = a; i < b; i++) {
        const x = L + (mid(i) - t0) * k,
          y = Y((lo[i] + hi[i]) / 2);
        if (y === y) {
          c[pen ? "lineTo" : "moveTo"](x, y);
          band.push([
            x - k * (mid(i) - old.T[i]),
            Y(hi[i]),
            k * (old.T[i + 1] - old.T[i]),
            Y(lo[i]) - Y(hi[i]),
          ]);
        }
        pen = y === y;
      }
      const was = c.globalAlpha;
      c.globalAlpha = 0.25;
      c.fillStyle = hue(p);
      for (const r of band) if (r[3] > 2) c.fillRect(...r);
      c.globalAlpha = was;
      return;
    }
    let col = null,
      low = 0,
      high = 0,
      up = true;
    const flush = () => {
      if (col === null) return;
      if (up) c.moveTo(col / 2, Y(low));
      c.lineTo(col / 2, Y(low));
      if (high !== low) c.lineTo(col / 2, Y(high));
      up = false;
    };
    for (let i = a; i < b; i++) {
      if (lo[i] !== lo[i]) {
        flush();
        col = null;
        up = true;
        continue;
      }
      const x = Math.round(2 * (L + (mid(i) - t0) * k));
      if (x !== col) {
        flush();
        col = x;
        low = lo[i];
        high = hi[i];
        continue;
      }
      if (lo[i] < low) low = lo[i];
      if (hi[i] > high) high = hi[i];
    }
    flush();
  }
  /** two times and what changed between them, of the readings nearest to them */
  function between(p, [ta, tb]) {
    if (len() < 2) return null;
    if (Math.min(ta, tb) < T[slot(0)] || Math.max(ta, tb) > last) return null;
    const i = near(Math.min(ta, tb)),
      j = near(Math.max(ta, tb)),
      a = p.d[slot(i)],
      b = p.d[slot(j)],
      time = T[slot(j)] - T[slot(i)];
    let gap = false;
    for (let k = i; k <= j && !gap; k++) gap = p.d[slot(k)] !== p.d[slot(k)];
    return {
      a,
      b,
      time,
      change: b - a,
      get rate() {
        return time > 0 ? this.change / time : null;
      },
      gap,
    };
  }
  /** the unit of so much of `u` a second */
  const PER = {
    "m/s": "m/s²",
    "rad/s": "rad/s²",
    J: "W",
    C: "A",
    "kg·m/s": "N",
  };
  /** the unit of the area under a graph of `u` over time */
  const AREA = {
    "m/s²": "m/s",
    "rad/s²": "rad/s",
    N: "N·s",
    W: "J",
    A: "C",
    V: "V·s",
  };
  const areaUnit = (u) =>
    AREA[u] ?? (u.endsWith("/s") ? u.slice(0, -2) : `${u}·s`);
  /** the area between the graph and zero from one cursor to the other; below zero it counts as less */
  function area(p, [ta, tb]) {
    const [a, b] = [Math.min(ta, tb), Math.max(ta, tb)],
      i = near(a),
      j = near(b);
    return j > i ? (numbers(p, i, j + 1)?.s ?? null) : null;
  }
  const across = (p) => {
    const d = marks && !pair && between(p, marks);
    if (!d) return [];
    if (d.a !== d.a || d.b !== d.b) return ["A to B: no reading at a cursor"];
    // a few of the last places of a 16-digit number are its rounding: said so, not shown as motion
    if (d.time > 0 && Math.abs(d.change) <= 2e-15 * Math.abs(d.a))
      return [`A to B: no change in 15 digits`];
    return [
      `A to B: ${d.change > 0 ? "+" : ""}${say(d.change, p.unit)}`,
      ...(d.rate === null
        ? []
        : [`slope ${say(d.rate, PER[p.unit] ?? `${p.unit}/s`)} on average`]),
      ...(d.gap || !(d.time > 0)
        ? []
        : [`area ${say(area(p, marks), areaUnit(p.unit))}`]),
      ...(d.gap ? ["readings are missing between"] : []),
    ];
  };
  function draw() {
    // at rest there is nothing to draw again; the first picture at rest has every number new
    const now = [
        n,
        last,
        cv.clientWidth,
        cv.clientHeight,
        devicePixelRatio,
        Look.dark,
        where && `${t} ${sys.shares.length} ${playing}`,
        marks,
        mouse,
        ...list.map((p) => p.k),
      ].join(),
      was = seen.split(",", 1)[0];
    if (now === seen && !dirty && quiet) return;
    const rested = quiet && !dirty,
      all = dirty;
    quiet = was === String(n);
    seen = now;
    dirty = false;
    const [W, H] = size();
    INK = Look.dark ? BLACK : WHITE;
    if (where) return drawWhere(W, H);
    if (!list.length || n < 2) {
      c.fillStyle = INK.number;
      c.fillText(
        list.length ? "Press Play: nothing has moved yet." : "No probes yet.",
        16,
        24
      );
      return;
    }
    // the lines are drawn anew each time; the numbers beside them of one probe at a time, each a few
    // times a second: enough to be read, and no picture has to wait for all of them
    turn = (turn + 1) % (list.length + 1);
    let end = T[slot(len() - 1)];
    if (still && !pair && !win && span < Infinity) {
      // the last whole sweep that starts with a rise of the first probe
      const p = list[0];
      if (turn === list.length || !p.beat || quiet)
        p.beat = numbers(
          p,
          Math.max(0, from(end - 3 * span) - 1),
          len(),
          end - 3 * span,
          end
        );
      const m = p.beat;
      if (m?.f) {
        const back = Math.ceil((m.last + span - end) * m.f - 1e-9) / m.f;
        const start = m.last - Math.max(0, back);
        if (start >= T[slot(0)]) end = start + span;
      }
    }
    if (win) end = win[1];
    const t0 = win ? win[0] : span === Infinity ? 0 : end - span,
      a = Math.max(0, from(t0) - 1);
    let b = Math.min(len(), from(end) + 1);
    const fresh = quiet
      ? rested
        ? [] // only the pointer has moved
        : list
      : list.filter((p, i) => all || i === turn || !p.m);
    // what is older than the readings kept whole
    const past = before(t0, end),
      some = past[1] > past[0];
    if (end < T[slot(0)]) b = a;
    for (const p of list) {
      p.r = b > a ? range(p, a, b) : null;
      if (some) {
        const r = (p.r ??= { low: Infinity, high: -Infinity, end: -1 });
        for (let i = past[0]; i < past[1]; i++) {
          if (p.o.lo[i] < r.low) r.low = p.o.lo[i];
          if (p.o.hi[i] > r.high) r.high = p.o.hi[i];
        }
        if (!(r.high >= r.low)) p.r = null;
      }
    }
    for (const p of fresh) {
      p.m = numbers(p, a, b, t0, end);
      if (some) {
        p.m = since(p, p.m, past, t0, end);
        if (p.m) p.m.each = old.T[past[1]] - old.T[past[1] - 1];
      }
    }
    if (tones)
      drawTones(W, H, Math.max(t0, T[slot(0)]), Math.min(end, last), !quiet);
    else if (pair) against(W, H, a, b, quiet, past);
    else {
      overTime(W, H, a, b, t0, end, past);
      if (hits.length) drawHits(W, H, t0, end);
      if (marks) drawMarks(W, H, t0, end);
    }
    shown = { t0, end, W, H };
    act("live").hidden = !(band || win || axes.size || flat || span !== picked);
    for (const p of marks && quiet ? list : fresh) {
      const m = p.m;
      if (p.row)
        p.row.textContent = !m
          ? "no reading"
          : [
              m.now === null
                ? "no reading here"
                : `${last - m.at < 0.05 ? "now" : `at ${short(+m.at.toFixed(3))} s`} ${say(m.now, p.unit)}`,
              ...(m.mean === null
                ? []
                : [
                    `from ${say(m.min, "", apart(m))}to ${say(m.max, p.unit, apart(m))}`,
                    `mean ${say(m.mean, p.unit, apart(m))}`,
                    `rms ${say(m.rms, p.unit, apart(m))}`,
                  ]),
              ...(m.f ? [say(m.f, "Hz") + (m.lately ? " of late" : "")] : []),
              ...(m.part < 0.995
                ? [`read for ${Math.floor(100 * m.part)} % of the time shown`]
                : []),
              ...(m.each && end - t0 < 400 * m.each
                ? [`only lowest and highest of each ${say(m.each, "s")} left`]
                : []),
              ...(HOW[p.how] ? [HOW[p.how]] : []),
            ]
              .join(" · ")
              .concat(across(p).length ? `\n${across(p).join(" · ")}` : "")
              .replace(/-(?=\d)/g, "−");
    }
  }
  // the look of 3Blue1Brown's graphs: black paper, quiet axes, a few bright lines, book figures
  // on black; and the same drawing in dark ink on white
  const BLACK = {
      paper: "#000",
      grid: "rgba(41, 171, 202, 0.2)",
      axis: "#777",
      number: "#aaa",
      text: "#eee",
    },
    WHITE = {
      paper: "#fff",
      grid: "#e6eef2",
      axis: "#8a94a3",
      number: "#5b6676",
      text: "#1a202c",
    },
    FONT =
      '13px "STIX Two Text", "Cambria Math", Cambria, "Times New Roman", serif',
    sign = (text) => String(text).replace(/^-/, "−");
  let INK = WHITE;
  const L = 54,
    R = 18;
  /** the point where a line now is: a dot in a soft light of its own colour */
  function glow(x, y, colour) {
    c.fillStyle = colour;
    for (const [r, alpha] of [
      [11, 0.12],
      [7.5, 0.22],
      [4, 1],
    ]) {
      c.globalAlpha = alpha;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  function overTime(W, H, a, b, t0, t1, past = [0, 0]) {
    // one lane for each unit, so that metres and amperes never share an axis
    const units = [...new Set(list.map((p) => p.unit))],
      foot = 18,
      h = (H - foot - 4) / units.length,
      X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
    lanes = [];
    c.textAlign = "center";
    const grid = ticks(t0, t1, Math.max(3, W / 110)),
      // far along in a long run, neighbours differ in late places only
      fine =
        grid.length > 1
          ? Math.max(
              6,
              Math.ceil(
                Math.log10(
                  Math.max(Math.abs(t0), Math.abs(t1)) / (grid[1] - grid[0])
                )
              ) + 2
            )
          : 6;
    for (const t of grid) {
      if (t < -1e-12) continue;
      c.fillStyle = INK.grid;
      c.fillRect(X(t), 4, 1, H - foot - 4);
      c.fillStyle = INK.number;
      c.fillText(
        `${fine > 6 ? +t.toPrecision(Math.min(15, fine)) : sign(short(t))} s`,
        X(t),
        H - 5
      );
    }
    units.forEach((unit, k) => {
      const mine = list.filter((p) => p.unit === unit),
        top = 4 + k * h,
        all = mine.filter((p) => p.r),
        // a formula may leave the picture for where the measured ones are: it gets as much room
        // again on either side, no more
        real = all.filter((p) => p.of?.kind !== "formula"),
        ms = (real.length ? real : all).map((p) => p.r);
      if (!ms.length) return;
      if (real.length && real.length < all.length) {
        const a = Math.min(...ms.map((m) => m.low)),
          b = Math.max(...ms.map((m) => m.high)),
          more = b - a || Math.abs(b) || 1;
        for (const { r } of all)
          ms.push({
            low: Math.min(b, Math.max(a - more, r.low)),
            high: Math.max(a, Math.min(b + more, r.high)),
          });
      }
      const [lo, hi] =
          axes.get(unit) ??
          room(
            Math.min(...ms.map((m) => m.low)),
            Math.max(...ms.map((m) => m.high)),
            Math.max(...mine.map(farthest))
          ),
        Y = (v) => top + h - 3 - ((v - lo) / (hi - lo)) * (h - 6);
      const inLane = (v) => v >= lo && v <= hi;
      lanes.push({ unit, top, h, lo, hi });
      c.textAlign = "right";
      // one number alone gives no scale
      let rungs = [];
      for (let k = Math.max(2, h / 34); rungs.length < 2 && k < 20; k *= 1.5)
        rungs = ticks(lo, hi, k);
      const [texts, ten, more] = labels(rungs),
        title = ten ? `${TEN(ten)} ${unit}` : unit;
      rungs.forEach((v, i) => {
        c.fillStyle = v === 0 ? INK.axis : INK.grid;
        c.fillRect(L, Y(v), W - L - R, 1);
        c.fillStyle = INK.number;
        // the unit stands there already
        const text = texts[i];
        if (
          Y(v) - top < 22 &&
          c.measureText(text).width + c.measureText(title).width > L - 16
        )
          return;
        c.fillText(text, L - 7, Y(v) + 4);
      });
      c.textAlign = "left";
      c.fillStyle = INK.text;
      c.fillText(title, 6, top + 13);
      if (more) c.fillText(`${far(more)} ${unit} +`, L + 6, top + 13);
      c.fillStyle = INK.axis;
      c.fillRect(L, top + 3, 1, h - 6);
      c.save();
      c.beginPath();
      c.rect(L, top, W - L - R, h);
      c.clip();
      for (const p of mine)
        if (p.was)
          line(
            () => {
              let pen = false;
              p.was.t.forEach((t, i) => {
                const v = p.was.v[i],
                  see = v === v && t >= t0 - 1 && t <= t1 + 1;
                if (see) pen ? c.lineTo(X(t), Y(v)) : c.moveTo(X(t), Y(v));
                pen = see;
              });
            },
            hue(p),
            1.4,
            0.4
          );
      for (const p of mine)
        line(
          () => {
            const wide = (W - L - R) / (t1 - t0);
            if (past[1] > past[0]) long(p, past, t0, wide, Y);
            if (b > a) curve(p, a, b, t0, wide, Y);
          },
          hue(p),
          2.4
        );
      // between the cursors: the area counted, and the line whose slope is told
      if (
        marks &&
        Math.min(...marks) >= T[slot(0)] &&
        Math.max(...marks) <= last
      )
        for (const p of mine) {
          const [i, j] = [near(Math.min(...marks)), near(Math.max(...marks))],
            u = p.d[slot(i)],
            v = p.d[slot(j)];
          if (!(j > i) || v - u !== v - u) continue;
          const ta = T[slot(i)],
            tb = T[slot(j)];
          if (mine.length < 3) {
            c.fillStyle = hue(p);
            c.globalAlpha = 0.16;
            c.beginPath();
            c.moveTo(X(ta), Y(0));
            c.lineTo(X(ta), Y(u));
            const many = Math.max(1, Math.ceil((X(tb) - X(ta)) / 2));
            for (let k = 1; k < many; k++) {
              const e = p.d[slot(near(ta + ((tb - ta) * k) / many))];
              if (e === e) c.lineTo(X(ta + ((tb - ta) * k) / many), Y(e));
            }
            c.lineTo(X(tb), Y(v));
            c.lineTo(X(tb), Y(0));
            c.fill();
            c.globalAlpha = 1;
          }
          c.setLineDash([6, 4]);
          line(
            () => {
              c.moveTo(X(ta), Y(u));
              c.lineTo(X(tb), Y(v));
            },
            hue(p),
            1.4
          );
          c.setLineDash([]);
        }
      c.restore();
      // where each of them is at the right edge, if it was read there
      for (const p of mine) {
        const e = at(p, t1);
        if (e && e.lo === e.hi && e.t >= t0 && e.t <= t1 && inLane(e.lo))
          glow(X(e.t), Y(e.lo), hue(p));
      }
      // whose line it is, without the colours
      mine.forEach((p, j) => {
        const e = at(p, t1 - ((t1 - t0) * (26 + 19 * j)) / (W - L - R));
        if (!e) return;
        const v = (e.lo + e.hi) / 2,
          x = X(e.t);
        if (!inLane(v) || x < L + 8 || x > W - R) return;
        c.fillStyle = INK.paper;
        c.beginPath();
        c.arc(x, Y(v), 9, 0, 7);
        c.fill();
        c.fillStyle = hue(p);
        c.beginPath();
        c.arc(x, Y(v), 7, 0, 7);
        c.fill();
        c.fillStyle = INK.paper;
        c.font = "bold 10px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText(list.indexOf(p) + 1, x, Y(v) + 3.5);
        c.font = FONT;
      });
      if (mouse && mouse[0] > L && mouse[0] < W - R) {
        const t = t0 + ((mouse[0] - L) / (W - L - R)) * (t1 - t0);
        if (t <= last && t >= 0) {
          const reads = mine.map((p) => at(p, t)),
            when = reads.find(Boolean)?.t ?? t;
          c.fillStyle = INK.number;
          c.fillRect(X(when), top, 1, h);
          mine.forEach((p, j) => {
            const e = reads[j];
            if (!e) return;
            c.fillStyle = hue(p);
            for (const v of new Set([e.lo, e.hi])) {
              if (!inLane(v)) continue;
              c.beginPath();
              c.arc(X(when), Y(v), 3.5, 0, 7);
              c.fill();
            }
            const text = `${say(e.lo, "") === say(e.hi, "") ? say(e.hi, unit) : `${say(e.lo, "")}to ${say(e.hi, unit)}`}${k + j ? "" : `  at ${short(+when.toFixed(5))} s`}`,
              left = X(when) > W - 170;
            c.textAlign = left ? "right" : "left";
            c.lineWidth = 4;
            c.strokeStyle = INK.paper;
            const x = X(when) + (left ? -8 : 8),
              y = top + 14 + 14 * j;
            c.strokeText(text, x, y);
            c.fillText(text, x, y);
          });
        }
      }
    });
    // where the readings that are kept whole begin
    const x = past[1] > past[0] ? X(T[slot(0)]) : 0;
    if (x > L && x < W - R) {
      c.fillStyle = INK.number;
      for (let y = 4; y < H - foot; y += 8) c.fillRect(x, y, 1, 4);
      c.beginPath();
      c.moveTo(x, 4);
      c.lineTo(x + 7, 8);
      c.lineTo(x, 12);
      c.fill();
    }
  }
  /** what hit what, and when: a mark at the foot for each, and in words under the pointer */
  function drawHits(W, H, t0, t1) {
    const X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R),
      y = H - 18;
    let at = -9,
      near = null;
    c.fillStyle = INK.number;
    for (const h of hits) {
      if (h.t < t0 || h.t > t1) continue;
      const x = X(h.t);
      if (
        mouse &&
        Math.abs(mouse[0] - x) < 5 &&
        (!near || Math.abs(mouse[0] - x) < Math.abs(mouse[0] - X(near.t)))
      )
        near = h;
      if (x - at < 1.5) continue;
      at = x;
      c.beginPath();
      c.moveTo(x, y - 7);
      c.lineTo(x + 3, y);
      c.lineTo(x - 3, y);
      c.fill();
    }
    if (!near) return;
    const name = (id) => {
      if (!id) return "a wall";
      const p = byId(String(id).split(":")[0]);
      return p?.type === "ground"
        ? "the ground"
        : p
          ? whose({ kind: "part", id: p.id })
          : "a wall";
    };
    const words = `${name(near.a)} meets ${name(near.b)} at ${say(near.v, "m/s")} and keeps ${short(+near.e.toFixed(3))} of it, ${short(+near.t.toFixed(4))} s`,
      // in the push along the line of the hit: ½mv²(1 − e²), m being what the two are to each other
      gone = 0.5 * near.m * near.v ** 2 * (1 - near.e ** 2),
      text = gone > 0 ? `${words}: about ${say(gone, "J")} lost` : words,
      left = X(near.t) > (L + W) / 2;
    c.textAlign = left ? "right" : "left";
    c.lineWidth = 4;
    c.strokeStyle = INK.paper;
    c.strokeText(text, X(near.t) + (left ? -6 : 6), y - 9);
    c.fillStyle = INK.text;
    c.fillText(text, X(near.t) + (left ? -6 : 6), y - 9);
  }
  /**
   * The energy in each part: what it brought to T and to V, which add up to them. Only changes of V
   * mean something, so V is counted from the least that part has had since the view was opened or the
   * clock went back. What is left belongs to no single part: magnets that pull each other, ropes that
   * stretch, what is pressed, a rotor in the circuit.
   */
  let least = new Map(),
    seenAt = 0;
  function parted() {
    if (!N.n) return [];
    if (t < seenAt || least.sys !== sys) {
      least = new Map();
      least.sys = sys;
      reach = 0;
    }
    seenAt = t;
    const e = P.shares(q, w),
      all = sys.shares.map((s, i) => ({
        id: s.part,
        name: whose({ kind: "part", id: s.part }),
        T: e[2 * i],
        V: e[2 * i + 1],
      })),
      between = N.E(q, w, w, N.p) - all.reduce((sum, r) => sum + r.T + r.V, 0),
      size = all.reduce((sum, r) => sum + Math.abs(r.T) + Math.abs(r.V), 0);
    if (Math.abs(between) > 1e-9 * Math.max(size, 1e-9))
      all.push({ id: "", name: "shared", T: 0, V: between });
    for (const r of all) {
      const low = Math.min(r.V, least.get(r.id) ?? Infinity);
      least.set(r.id, low);
      r.V -= low;
    }
    return all;
  }
  function drawWhere(W, H) {
    let all = parted();
    if (!all.length) {
      c.fillStyle = INK.number;
      c.fillText(
        "No machine here. Bars, circuits, water and robots are not in these bars.",
        16,
        24
      );
      return;
    }
    const deep = Math.max(1, Math.floor((H - 44) / 22)),
      columns = Math.max(
        1,
        Math.min(Math.floor(W / 290), Math.ceil(all.length / deep))
      ),
      room = columns * deep;
    if (all.length > room) {
      // the largest, in their own order, and the others together
      const size = (r) => r.T + r.V,
        big = new Set(
          [...all].sort((a, b) => size(b) - size(a)).slice(0, room - 1)
        ),
        rest = { T: 0, V: 0, name: `${all.length - room + 1} others` };
      for (const r of all)
        if (!big.has(r)) {
          rest.T += r.T;
          rest.V += r.V;
        }
      all = [...all.filter((r) => big.has(r)), rest];
    }
    const most = Math.max(1e-12, ...all.flatMap((r) => [r.T, r.V])),
      step = 10 ** Math.floor(Math.log10(most)),
      nice = [1, 2, 5, 10].find((k) => k * step >= most) * step;
    // it grows at once, and shrinks only when far too long
    if (!(reach >= nice) || reach > 20 * nice) reach = nice;
    const wide = W / columns,
      tall = Math.min(34, (H - 44) / Math.min(deep, all.length)),
      motion = Look.dark ? ON_BLACK[0] : COLOURS[0],
      stored = Look.dark ? ON_BLACK[1] : COLOURS[1],
      long = wide - 112 - 84;
    let x = 12;
    c.textAlign = "left";
    for (const [col, words] of [
      [motion, "of motion"],
      [stored, "stored, above the least so far"],
    ]) {
      c.fillStyle = col;
      c.fillRect(x, 6, 10, 8);
      c.fillStyle = INK.text;
      c.fillText(words, x + 15, 14);
      x += 32 + c.measureText(words).width;
    }
    const books = `turned to heat ${say(Wloss, "J")} · put in ${say(Win, "J")}`;
    c.fillStyle = INK.number;
    if (x + c.measureText(books).width < W) c.fillText(books, x + 4, 14);
    for (let j = 0; j < columns; j++) {
      const from = j * wide + 112;
      c.textAlign = "center";
      for (const k of [0, 0.5, 1]) {
        c.fillStyle = k ? INK.grid : INK.axis;
        c.fillRect(from + k * long, 20, 1, H - 40);
        c.fillStyle = INK.number;
        c.fillText(
          `${say(k * reach, "").trim()}${k === 1 ? " J" : ""}`,
          from + k * long,
          H - 6
        );
      }
    }
    const h = Math.min(11, tall * 0.4);
    all.forEach((r, i) => {
      const from = Math.floor(i / deep) * wide + 112,
        mid = 22 + (i % deep) * tall + tall / 2;
      c.textAlign = "right";
      c.fillStyle = INK.text;
      // a long name keeps its number, which is what tells it from the others
      let name = r.name;
      const [, words, no] = /^(.*?)( \d+)?$/.exec(name);
      for (let k = words.length; k > 3 && c.measureText(name).width > 100; k--)
        name = `${words.slice(0, k).trimEnd()}…${no ?? ""}`;
      c.fillText(name, from - 8, mid + 4, 104);
      c.fillStyle = motion;
      c.fillRect(from, mid - h, (r.T / reach) * long, h - 1);
      c.fillStyle = stored;
      c.fillRect(from, mid, (r.V / reach) * long, h - 1);
      c.fillStyle = INK.text;
      c.fillText(say(r.T + r.V, "J"), from + long + 78, mid + 4, 74);
    });
    c.textAlign = "left";
  }
  /** the two cursors, and the time between them */
  function drawMarks(W, H, t0, t1) {
    // they stand on readings, the ones the numbers beside are worked out from
    const X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R),
      gone = Math.min(...marks) < T[slot(0)] || Math.max(...marks) > last,
      times = marks.map((t) => T[slot(near(t))]),
      [a, b] = [Math.min(...times), Math.max(...times)];
    if (!gone)
      for (const t of new Set(times)) {
        if (t < t0 || t > t1) continue;
        const name = a === b ? "A B" : t === a ? "A" : "B",
          wide = 8 * name.length + 8;
        c.fillStyle = INK.text;
        c.fillRect(X(t) - 0.5, 4, 1, H - 22);
        c.beginPath();
        c.roundRect(X(t) - wide / 2, H - 34, wide, 15, 3);
        c.fill();
        c.fillStyle = INK.paper;
        c.textAlign = "center";
        c.fillText(name, X(t), H - 23);
      }
    // as many places as tell one reading from the next
    const places = Math.max(
        0,
        Math.min(
          15,
          1 -
            Math.floor(
              Math.log10(Math.min((t1 - t0) / (W - L - R), b - a || Infinity))
            )
        )
      ),
      at = (t) => +t.toFixed(places);
    const text = gone
      ? "A cursor is outside the readings kept: press the graph to bring it back"
      : a === b
        ? `Same sample, at ${at(a)} s`
        : `A ${at(a)} s · B ${at(b)} s · Δt ${say(b - a, "s")} · 1/Δt ${say(1 / (b - a), "Hz")}`;
    c.textAlign = "center";
    c.lineWidth = 4;
    c.strokeStyle = INK.paper;
    c.strokeText(text, (L + W) / 2, 15);
    c.fillStyle = INK.text;
    c.fillText(text, (L + W) / 2, 15);
  }
  /** one probe over another: for a place and its speed, the phase portrait */
  function against(W, H, a, b, whole, past = [0, 0]) {
    const [p, r] = xy.map((i) => list[i]),
      m = p.r,
      s = r.r;
    if (!m || !s) return;
    const [x0, x1, y0, y1] = flat ?? [
        ...room(m.low, m.high, farthest(p)),
        ...room(s.low, s.high, farthest(r)),
      ],
      X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R),
      Y = (v) => H - 20 - ((v - y0) / (y1 - y0)) * (H - 26);
    lanes = [{ x0, x1, lo: y0, hi: y1, top: 6, h: H - 26 }];
    c.textAlign = "center";
    const units = [p.unit, r.unit];
    [ticks(x0, x1, W / 110), ticks(y0, y1, H / 40)].forEach((at, up) => {
      const [texts, ten, more] = labels(at, up ? L - 12 : 90);
      if (ten) units[up] = `${TEN(ten)} ${units[up]}`;
      if (more) units[up] += `, and ${far(more)} ${[p, r][up].unit} more`;
      c.textAlign = up ? "right" : "center";
      at.forEach((v, i) => {
        c.fillStyle = v === 0 ? INK.axis : INK.grid;
        if (up) c.fillRect(L, Y(v), W - L - R, 1);
        else c.fillRect(X(v), 6, 1, H - 26);
        c.fillStyle = INK.number;
        if (up) c.fillText(texts[i], L - 7, Y(v) + 4);
        else c.fillText(texts[i], X(v), H - 6);
      });
    });
    // while it runs, some 6000 points; at rest, every reading. A stretch without a gap always has
    // its first and its last, and the line is broken wherever either reading is missing
    const every = whole ? 1 : Math.max(1, Math.floor((b - a) / 6000)),
      first = n > KEEP ? n - KEEP : 0,
      done = Math.min(p.b, r.b) * BLOCK; // range() has just brought the blocks up to date
    let joint = -1; // the last time both were read
    c.save();
    c.beginPath();
    c.rect(L, 6, W - L - R, H - 26);
    c.clip();
    line(
      () => {
        let pen = false,
          drawn = -1;
        // what is older: the middle of each stretch
        for (let i = past[0]; i < past[1]; i++) {
          const x = (p.o.lo[i] + p.o.hi[i]) / 2,
            y = (r.o.lo[i] + r.o.hi[i]) / 2;
          if (y - x === y - x) c[pen ? "lineTo" : "moveTo"](X(x), Y(y));
          pen = y - x === y - x;
        }
        const point = (i) => {
          const j = slot(i);
          c[pen ? "lineTo" : "moveTo"](X(p.d[j]), Y(r.d[j]));
          pen = true;
          drawn = i;
        };
        const lift = () => {
          if (pen && drawn !== joint) point(joint);
          pen = false;
        };
        for (let i = a; i < b; ) {
          const j = slot(i),
            k = j / BLOCK;
          // eight at a time where none of them is missing
          if (
            every > 1 &&
            j % BLOCK === 0 &&
            i + BLOCK <= b &&
            first + i + BLOCK <= done &&
            p.lo[k] === p.lo[k] &&
            r.lo[k] === r.lo[k]
          ) {
            if (!pen) point(i);
            const next = i + ((every - ((i - a) % every)) % every);
            for (let l = next; l < i + BLOCK; l += every)
              if (l !== drawn) point(l);
            i += BLOCK;
            joint = i - 1;
            continue;
          }
          if (Number.isFinite(p.d[j] - r.d[j])) {
            joint = i;
            if (!pen || (i - a) % every === 0) point(i);
          } else lift();
          i++;
        }
        lift();
      },
      hue(r),
      2
    );
    if (joint >= 0) {
      const e = slot(joint);
      glow(X(p.d[e]), Y(r.d[e]), hue(r));
    }
    c.restore();
    c.fillStyle = INK.text;
    c.textAlign = "right";
    c.fillText(`${p.name} (${units[0]}) →`, W - R - 4, H - 24);
    c.textAlign = "left";
    c.fillText(`↑ ${r.name} (${units[1]})`, L + 6, 16);
  }
  let drag = false;
  const timeAt = (x) =>
    Math.max(
      T[slot(0)],
      Math.min(
        last,
        shown.t0 + ((x - L) / (shown.W - L - R)) * (shown.end - shown.t0)
      )
    );
  let pull = null; // the graph taken hold of: {x, y, from, lanes, moved}
  cv.tabIndex = 0;
  cv.title =
    "drag: move through time · wheel: zoom · wheel on the numbers at the left, or with Shift: zoom the values · double-click: back to now";
  cv.addEventListener("pointermove", (e) => {
    mouse = [e.offsetX, e.offsetY];
    if (drag && marks && shown && n) marks[held] = timeAt(e.offsetX);
    if (!pull || !shown || n < 2) return;
    const dx = e.offsetX - pull.x,
      dy = e.offsetY - pull.y;
    if (!pull.moved && Math.hypot(dx, dy) < 4) return;
    pull.moved = true;
    const { W } = shown,
      up = (l) => (dy / (l.h - 6)) * (l.hi - l.lo);
    if (pair) {
      const l = pull.lanes[0];
      if (!l) return;
      const s = (-dx / (W - L - R)) * (l.x1 - l.x0),
        r = up(l);
      flat = [l.x0 + s, l.x1 + s, l.lo + r, l.hi + r];
    } else {
      const { t0, end } = pull.from,
        s = (-dx / (W - L - R)) * (end - t0);
      if (pull.x > L && dx) go(t0 + s, end + s);
      // up and down only where a person has chosen the values, or takes the numbers
      const l = pull.lanes.find((l) => pull.y >= l.top && pull.y < l.top + l.h);
      if (l && (axes.has(l.unit) || pull.x <= L))
        axes.set(l.unit, [l.lo + up(l), l.hi + up(l)]);
    }
    dirty = true;
  });
  cv.addEventListener(
    "wheel",
    (e) => {
      if (!shown || n < 2) return;
      e.preventDefault();
      const f = Math.exp(
          Math.max(-1, Math.min(1, e.deltaY * 0.0018 * (e.deltaMode ? 30 : 1)))
        ),
        { W, H, t0, end } = shown,
        l = lanes.find((l) => e.offsetY >= l.top && e.offsetY < l.top + l.h);
      if (pair) {
        if (l)
          flatten(
            f,
            (e.offsetX - L) / (W - L - R),
            1 - (e.offsetY - l.top) / l.h
          );
      } else if (!tones && l && (e.shiftKey || e.offsetX <= L)) {
        const g = e.shiftKey && !e.deltaY ? Math.exp(e.deltaX * 0.0018) : f,
          y = l.lo + (1 - (e.offsetY - l.top - 3) / (l.h - 6)) * (l.hi - l.lo);
        axes.set(l.unit, [y + (l.lo - y) * g, y + (l.hi - y) * g]);
      } else zoom(f, t0 + ((e.offsetX - L) / (W - L - R)) * (end - t0));
      dirty = true;
    },
    { passive: false }
  );
  cv.addEventListener("dblclick", live);
  cv.addEventListener("pointerdown", (e) => {
    if (!shown || !n || tones) return;
    cv.setPointerCapture(e.pointerId);
    // a cursor is taken by its line; anywhere else it is the graph that is taken, and a press alone
    // brings the nearer cursor there
    const X = (t) =>
      L + ((t - shown.t0) / (shown.end - shown.t0)) * (shown.W - L - R);
    if (marks && !pair && marks.some((t) => Math.abs(X(t) - e.offsetX) < 8))
      return take(e);
    pull = {
      x: e.offsetX,
      y: e.offsetY,
      from: { ...shown },
      lanes: lanes.map((l) => ({ ...l })),
      moved: false,
    };
  });
  function take(e) {
    if (!marks || pair) return;
    // the nearer of the two comes to where it was pressed; one whose readings are gone, first
    const t = timeAt(e.offsetX),
      lost = marks.findIndex((m) => m < T[slot(0)] || m > last);
    held =
      lost >= 0
        ? lost
        : Math.abs(marks[0] - t) <= Math.abs(marks[1] - t)
          ? 0
          : 1;
    marks[held] = t;
    drag = true;
  }
  for (const k of ["pointerup", "pointercancel"])
    cv.addEventListener(k, (e) => {
      if (pull && !pull.moved && k === "pointerup") take(e);
      drag = false;
      pull = null;
    });
  cv.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!shown || n < 2) return;
    const more = {
      "+": act("in"),
      "=": act("in"),
      "-": act("out"),
      Home: act("live"),
    }[e.key];
    if (more || (by && !marks && !pair)) {
      e.preventDefault();
      e.stopPropagation();
      if (more) return more.onclick();
      const s = (by * (shown.end - shown.t0)) / 10;
      return go(shown.t0 + s, shown.end + s);
    }
    if (!by || !marks || pair) return;
    e.preventDefault();
    e.stopPropagation();
    // a pixel further, and at least to the next reading
    const pixel = (shown.end - shown.t0) / (shown.W - L - R),
      i = near(marks[held]),
      next = T[slot(Math.max(0, Math.min(len() - 1, i + by)))],
      t = T[slot(i)] + by * pixel * (e.shiftKey ? 10 : 1);
    marks[held] = Math.max(
      T[slot(0)],
      Math.min(last, by > 0 ? Math.max(t, next) : Math.min(t, next))
    );
  });
  act("where").onclick = () => {
    where = !where;
    reach = 0;
    act("where").setAttribute("aria-pressed", where);
    act("where").classList.toggle("on", where);
    box.classList.toggle("bars", where);
    least = new Map();
    dirty = true;
  };
  act("marks").onclick = () => {
    if (marks) marks = null;
    else {
      if (!shown || n < 2) return toast("Nothing has been measured yet.");
      const a = Math.max(shown.t0, T[slot(0)]),
        b = Math.min(shown.end, last);
      marks = [a + (b - a) / 3, a + (2 * (b - a)) / 3];
      toast("Drag A and B along the graph, or press the arrow keys on it.");
    }
    act("marks").setAttribute("aria-pressed", !!marks);
    act("marks").classList.toggle("on", !!marks);
    dirty = true;
  };
  cv.addEventListener("pointerleave", () => (mouse = null));

  // ---------------------------------------------------------------- on the page
  /** where a probe sits */
  function spot(of) {
    if (of.kind === "part") {
      const p = byId(of.id);
      return p && (posOf(p.id) ?? posOf(`${p.id}:a`) ?? posOf(p.parent));
    }
    if (of.kind === "wire") return of.at;
    if (of.kind === "point") return placeOf(of);
    const c0 = of.kind === "comp" && comp(of.id);
    return c0
      ? (Frames.motion(c0) ?? Robots.motion(c0) ?? [c0.x, c0.y]).slice(0, 2)
      : null;
  }
  function tags(m) {
    if (!on) return;
    // the probes of things at one place stand together, by their numbers
    const there = [];
    list.forEach((p, i) => {
      const at = spot(p.of);
      if (!at) return;
      const [x, y] = m.px(...at),
        g = there.find((g) => Math.hypot(g.x - x, g.y - y) < 14);
      if (g) g.of.push(i);
      else there.push({ x, y, of: [i] });
    });
    octx.save();
    octx.setLineDash([]);
    const points = new Set(
      list.filter((p) => p.of.kind === "point").map((p) => p.of.id)
    );
    for (const id of points) {
      const r = placeOf({ id }),
        [x, y] = m.px(...r);
      octx.strokeStyle = "#1a202c";
      octx.lineWidth = 1;
      octx.beginPath();
      for (const [a, b] of [
        [7, 0],
        [0, 7],
      ]) {
        octx.moveTo(x - a, y - b);
        octx.lineTo(x + a, y + b);
      }
      octx.stroke();
      for (const [a, b, colour] of Fields.arrows(...r)) {
        const k = 36 / Math.hypot(a, b),
          X = x + a * k,
          Y = y - b * k,
          h = Math.atan2(Y - y, X - x);
        octx.strokeStyle = octx.fillStyle = colour;
        octx.lineWidth = 2;
        octx.beginPath();
        octx.moveTo(x, y);
        octx.lineTo(X, Y);
        octx.stroke();
        octx.beginPath();
        octx.moveTo(X + 5 * Math.cos(h), Y + 5 * Math.sin(h));
        for (const s of [2.5, -2.5])
          octx.lineTo(X + 5 * Math.cos(h + s), Y + 5 * Math.sin(h + s));
        octx.fill();
      }
    }
    octx.lineWidth = 1.5;
    octx.font = "bold 10px system-ui, sans-serif";
    octx.textAlign = "center";
    octx.textBaseline = "middle";
    for (const { x, y, of } of there) {
      const X = x + 18,
        Y = y - 20,
        shown = of.length > 3 ? of.slice(0, 2) : of;
      octx.strokeStyle = octx.fillStyle = list[of[0]].colour;
      octx.beginPath();
      octx.moveTo(x, y);
      octx.lineTo(X - 6, Y + 6);
      octx.stroke();
      octx.beginPath();
      octx.arc(x, y, 2.5, 0, 7);
      octx.fill();
      shown.forEach((i, k) => {
        octx.fillStyle = list[i].colour;
        octx.beginPath();
        octx.arc(X + 17 * k, Y, 8, 0, 7);
        octx.fill();
        octx.fillStyle = "#fff";
        octx.fillText(i + 1, X + 17 * k, Y + 0.5);
      });
      if (shown.length === of.length) continue;
      octx.fillStyle = "#4a5568";
      octx.beginPath();
      octx.roundRect(X + 26, Y - 8, 24, 16, 8);
      octx.fill();
      octx.fillStyle = "#fff";
      octx.fillText(`+${of.length - 2}`, X + 38, Y + 0.5);
    }
    octx.restore();
  }
  /** what a new probe on this reads first */
  const FIRST = ["v", "I", "V", "w:th", "w:phi", "H", "F", "L"];
  function start(of) {
    const all = offers(of),
      k = FIRST.find((f) => all.some((o) => o[0] === f)) ?? all[0]?.[0];
    if (!k) return toast("Nothing here can be measured yet.");
    // a body's place says more than its speed
    put(of, all.some((o) => o[0] === "x") ? "x" : k);
  }
  function under(e) {
    const c0 = Ease.under(e);
    if (c0) return { kind: "comp", id: prefix() + c0.id };
    const p = !ckt.path.length && hit(e);
    if (p) return { kind: "part", id: p.id };
    const W = wireNear(e, 10),
      m = toMath(e);
    if (W) return wireOf(W, m);
    // nothing there but the fields and the air
    const u = 10 ** Math.floor(Math.log10((view[1] - view[0]) / 200)),
      r = (v) => +(Math.round(v / u) * u).toPrecision(8);
    return { kind: "point", id: `${r(m.x)} ${r(m.y)}` };
  }
  const wireOf = (W, m) => {
    // the wire's voltage is that of the pin at its end; a joint in the wire is one too
    const [id, pin] = W[0];
    return {
      kind: "wire",
      id: prefix() + id,
      pin,
      at: m ? [m.x, m.y] : null,
    };
  };
  calcHost.addEventListener(
    "pointerdown",
    (e) => {
      if (!aim) return;
      e.stopPropagation();
      e.preventDefault();
      const of = under(e);
      aim = null;
      act("add").classList.remove("on");
      start(of);
    },
    true
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!aim || e.key !== "Escape") return;
      aim = null;
      act("add").classList.remove("on");
      e.stopImmediatePropagation();
    },
    true
  );
  /** what is chosen now, for its panel */
  function chosen() {
    if (selected && byId(selected)) return { kind: "part", id: selected };
    if (ckt.sel.size === 1)
      return { kind: "comp", id: prefix() + [...ckt.sel][0] };
    if (ckt.selWire) {
      const way = wirePath(ckt.selWire),
        at = way?.[way.length >> 1];
      return wireOf(ckt.selWire, at && { x: at[0], y: at[1] });
    }
    return null;
  }
  {
    const render = renderPanel;
    renderPanel = () => {
      render();
      const of = chosen();
      if (!of) return;
      const all = offers(of);
      if (!all.length) return;
      const s = el("section", "measure");
      s.append(el("h3", "", "Measure"));
      for (const [key, name, unit] of all) {
        const b = el("button", "", name.split(",")[0]),
          is = () => list.find((p) => p.key === key && same(p.of, of));
        b.title = `${name}, in ${unit}: draw it over time`;
        b.setAttribute("aria-pressed", !!is());
        b.onclick = () => {
          is() ? drop(is()) : put(of, key);
          b.setAttribute("aria-pressed", !!is());
        };
        s.append(b);
      }
      s.dataset.tab = "part";
      $("panel").append(s);
    };
    const build = rebuild;
    rebuild = (o) => {
      build(o);
      relink();
    };
    const clear = clearAll;
    clearAll = () => {
      clear();
      list = [];
      pair = tones = false;
      marks = null;
      act("marks").classList.remove("on");
      act("marks").setAttribute("aria-pressed", false);
      forget();
      drawList();
    };
  }
  let skip = 0;
  // ---------------------------------------------------------------- two whose answers are known
  const HOME = {
    "A spring and its graphs": "Machines",
    "An oscilloscope on a filter": "Circuits and computers",
  };
  const later = (f) => queueMicrotask(f); // once the system stands
  Object.assign(PRESETS, {
    "A spring and its graphs": () => {
      const p = addPart("cart", { props: { M: 1, y: 0, b: 0 } });
      addPart("spring", { parent: p.id, props: { k: 4, c: 0, s: 3, d: -3 } });
      state[`${p.id}:x`] = { q: 1, w: 0 };
      presetNote = {
        title: "A spring and its graphs",
        html: String.raw`<ul><li>A mass of 1 kg on a spring of 4 N/m, let go 1 m from rest: $x=\cos 2t$, $v=-2\sin 2t$, and the energy stays 2 J</li><li>The place, the speed and the energies are read after every step of the motion</li><li>Tick “phase plot” to see the speed over the place: a closed ellipse, since nothing is lost</li><li>Give the spring some damping, and the ellipse winds in. The run before stays behind it, pale</li></ul>`,
      };
      later(() => {
        wide(10);
        act("still").checked = still = false;
        const of = { kind: "part", id: p.id };
        put(of, "x");
        put(of, "vx");
        for (const k of ["H", "T", "V"]) put({ kind: "whole" }, k);
      });
      return [-4, 4, -1.6, 2.4];
    },
    "An oscilloscope on a filter": () => {
      const c = drawing(
        [
          ["s", "ac", -6, 0, { eps: 5, f: 1 }, { r: 3 }],
          ["r", "resistor", 0, 5, { R: 1000 }],
          ["k", "capacitor", 6, 0, { C: 0.0004 }, { r: 3 }],
          ["g", "ground", 0, -7],
        ],
        [
          ["s.0", "r.0"],
          ["r.1", "k.0"],
          ["k.1", "g.0"],
          ["s.1", "g.0"],
        ]
      );
      presetNote = {
        title: "An oscilloscope on a filter",
        html: String.raw`<ul><li>The supply swings between $\pm 5\ \mathrm{V}$ once a second, through 1000 Ω into 400 µF</li><li>The capacitor's swing is smaller: $\frac{1}{\sqrt{1+\left(2\pi fRC\right)^{2}}}=0.370$ of the supply's, 1.85 V, and it comes later</li><li>The graphs hold still, as on an oscilloscope: each sweep starts where the supply rises through zero</li><li>Raise the frequency in the supply's panel, and less and less gets through: a low-pass filter</li></ul>`,
      };
      later(() => {
        put({ kind: "comp", id: c.s.id }, "V");
        put({ kind: "comp", id: c.k.id }, "V");
        put({ kind: "comp", id: c.k.id }, "I");
        wide(2);
        act("still").checked = still = true;
      });
      return [-3.6, 3.6, -2.6, 2.4];
    },
  });
  return {
    HOME,
    step,
    first,
    inner,
    start,
    put,
    /** each picture: the tags on the page, and the graphs every other one */
    frame(m) {
      if (n)
        for (const p of list)
          if (p.how === "picture" && p.t !== last) lay(p, last, value(p));
      store();
      tags(m);
      if (on && ++skip % 2) draw();
    },
    chosen,
    whose,
    show,
    under,
    numbers: () => list.map((p) => numbers(p, 0, len())),
    csv,
    count: () => n,
    table,
    /** what a probe on this could read, for the checks */
    offers,
    /** what the first probe has read, for the checks */
    readings: () => ({
      t: Array.from({ length: len() }, (_, i) => T[slot(i)]),
      x: Array.from({ length: len() }, (_, i) => list[0].d[slot(i)]),
    }),
    /** all of it as it is now; what comes back puts it there again */
    hold() {
      noWayBack();
      const was = {
          list,
          n,
          last,
          on,
          span,
          still,
          pair,
          tones,
          xy,
          high,
          marks,
        },
        times = T?.slice(),
        long = { ...old, T: old.T?.slice() };
      return () => {
        ({ list, n, last, span, still, pair, tones, xy, high, marks } = was);
        if (times) T = times;
        old = long;
        live();
        wide(span);
        act("still").checked = still;
        relink();
        if (on !== was.on) fit(was.on, high);
        drawList();
      };
    },
    save: () =>
      list.length
        ? {
            on,
            span: span === Infinity ? "all" : span,
            still,
            pair,
            tones,
            xy,
            high,
            list: list.map(({ of, key }) => ({ of, key })),
          }
        : undefined,
    open(d) {
      if (!d) return show(false);
      live();
      if (d.span === "all") wide(Infinity);
      else if (d.span > 0 && d.span < 1e9) wide(d.span);
      act("still").checked = still = !!d.still;
      for (const p of Array.isArray(d.list) ? d.list : [])
        if (p?.of?.kind) put(p.of, p.key, { quiet: true });
      pair = !!d.pair && list.length > 1;
      tones = !!d.tones && !pair && list.length > 0;
      if (
        Array.isArray(d.xy) &&
        d.xy.every((i) => Number.isInteger(i) && list[i])
      )
        xy = d.xy.slice(0, 2);
      if (Number.isFinite(d.high)) high = d.high;
      show(d.on !== false);
      drawList();
    },
    get list() {
      return list;
    },
  };
})();
