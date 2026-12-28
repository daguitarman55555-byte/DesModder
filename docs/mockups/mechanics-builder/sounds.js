/*
 * What is heard on the builder's page. Every sound is asked of the thing that makes it: its own place,
 * speed, size and material, and the watts it loses. How that sounds is worked out in
 * ../acoustics-core.js and played by ../acoustics.js.
 *
 * It only listens. check-sounds.cjs runs the same machines with it on and off: the same digits.
 *
 * The ear is before the middle of the page, half its width away. So a wide page is heard from afar:
 * what is far off to a side is fainter, comes later, and is shifted if it moves.
 */
const Sounds = (() => {
  const A = Acoustics,
    { PI, abs, min, max, hypot, sqrt } = Math;
  const hits = [],
    MOST = 80,
    steelish = new Set(["rod","spring","elastic","gears","gearbox","pulley","idler","motor","magnet","anchor","slider","link"]); // prettier-ignore
  let walls = [],
    ear,
    air,
    seen = new WeakMap(), // what a part of a circuit was at the last frame
    water = new WeakMap(),
    booms = new WeakSet(),
    cracks = 0,
    pieces = 0,
    lastT = 0;

  // ---------------------------------------------------------------- things
  const bare = (id) => (id == null ? null : (`${id}`.split(":")[0] ?? null));
  /** a material as it is now: its row of the table, and how warm it is there */
  const made = (key, at) =>
    A.stuff(
      STUFF[key] ?? key,
      key,
      at ? Room.temp(at[0], at[1]) || 293 : undefined
    );
  /** the material of a part, as its own list says; of what has none, what it is drawn as */
  function stuffOf(p, at = p && posOf(p.id)) {
    if (!p) return A.stuff("concrete");
    const key = p.shell?.mat ?? p.mat;
    if (key) return made(key, at);
    if (p.type === "tank") return made("glass", at);
    return made(
      p.type === "ground"
        ? "concrete"
        : steelish.has(p.type)
          ? "steel"
          : p.type === "rope"
            ? "pa"
            : "unsaid",
      at
    );
  }
  const BLOCK = (x, y, z) => ({ kind: "block", size: [x, y, z] }),
    ROD = (r, half, hollow = 0) => ({ kind: "rod", size: [r, r, half], hollow }); // prettier-ignore
  /** the shape of a part, by the numbers it has: half sizes in m */
  function formOf(p) {
    const { props: o, type } = p;
    if (type === "cart") return o.Rb ? ROD(o.Rb, 0.1, 0.9) : BLOCK(o.w / 2, o.h / 2, o.h / 2); // prettier-ignore
    if (
      type === "ball" ||
      type === "bob" ||
      type === "rod" ||
      type === "elastic"
    ) {
      const R = max(0.004, o.R || E.bobSize(p));
      return { kind: "ball", size: [R, R, R], hollow: p.shell ? max(0, 1 - p.shell.t / 1000 / R) : 0 }; // prettier-ignore
    }
    if (type === "gears" || type === "gearbox") return ROD(max(o.r1, o.r2), 0.12 * max(o.r1, o.r2)); // prettier-ignore
    if (type === "pulley" || type === "idler") return ROD(o.R ?? o.r, 0.15 * (o.R ?? o.r), 0.5); // prettier-ignore
    if (type === "motor") return ROD(o.rr || 0.1, o.rr || 0.1, 0.6);
    if (type === "spring" || type === "rope") return ROD(0.006, 0.5);
    if (type === "tank") return BLOCK((o.w ?? 1) / 2, (o.h ?? 1) / 2, 0.02);
    const R = max(0.02, E.bobSize?.(p) || 0.1);
    return BLOCK(R, R, R);
  }
  /**
   * What a part of a circuit, a lens or a robot is made of and how big: [material, form]. Its own size and
   * material where it has them, else what such a thing is in a shop.
   */
  const cm = 0.01,
    BOX = BLOCK(1.5 * cm, cm, 0.6 * cm),
    CASE = {
      steel: ["battery", "spike", "rod", "bimetal", "motor", "pump", "turbine", "windmill", "fuse", "rmagnet", "hinge", "weld", "bolt", "hingemotor", "wheelmotor", "slidemotor", "jack", "valve", "checkv", "crank", "actuator", "slope", "track", "relay", "teg"], // prettier-ignore
      Cu: ["inductor", "coil", "bcoil", "trapcoil", "pipe", "main", "intake", "nozzle", "tap", "venturi", "flowm", "burner"], // prettier-ignore
      al6061: [
        "dome",
        "gascyl",
        "link",
        "joint",
        "beam",
        "solid",
        "spinner",
        "rbar",
      ],
      glass: ["lamp", "led", "gastube", "geiger", "thermo", "standpipe", "pgauge", "lens", "concave", "achromat", "thinlens", "ballens", "prism", "block", "guide", "mirror", "cmirror", "dish", "corner", "splitter", "polariser", "plate", "faraday", "filter", "grating", "etalon", "bulb", "tub", "wtank", "wavetank", "tunnel", "cup", "iris", "slits", "collim"], // prettier-ignore
      Si: ["solar", "photodiode", "npn", "nmos", "diode", "ldr"],
      porcelain: ["resistor", "capacitor", "piezo", "levsuper"],
      ndfeb: ["levtop", "levdia", "levservo", "levsheet"],
      rubber: ["rwheel", "rball"],
      silicone: ["jelly", "soap"],
      pa: ["cord"],
      oak: ["crate"],
      concrete: ["ground", "rfloor"],
    },
    caseOf = {};
  for (const m in CASE) for (const k of CASE[m]) caseOf[k] ??= m;
  function shopOf(c) {
    const o = c.props,
      key = STUFF[o.mat ?? c.mat]
        ? (o.mat ?? c.mat)
        : (caseOf[c.type] ?? "abs"),
      k = c.type;
    const form =
      k === "crate" || k === "rbar" || k === "jelly" || k === "solid"
        ? BLOCK((o.w ?? 0.1) / 2, (o.h ?? 0.1) / 2, (o.deep ?? min(o.w ?? 0.1, o.h ?? 0.1)) / 2) // prettier-ignore
        : k === "rball"
          ? { kind: "ball", size: [o.r, o.r, o.r], hollow: 0.8 }
          : k === "rwheel"
            ? ROD(o.R, o.wide / 2, 0.7)
            : k === "link" || k === "beam" || k === "cord"
              ? ROD(o.d / 2000, 0.5)
              : k === "dome"
                ? { kind: "ball", size: [o.Rs, o.Rs, o.Rs], hollow: 0.95 }
                : k === "bar"
                  ? ROD(sqrt((o.A ?? 20) * 1e-6 / PI), (o.L ?? 10) / 200) // prettier-ignore
                  : k === "pipe"
                    ? ROD(o.D / 2000 + 0.002, 0.5, 0.85)
                    : caseOf[k] === "glass"
                      ? ROD(2 * cm, 0.3 * cm)
                      : ["battery", "motor", "pump", "turbine", "windmill"].includes(k) // prettier-ignore
                        ? ROD(3 * cm, 4 * cm, 0.5)
                        : BOX;
    return [made(key, [c.x, c.y]), form];
  }
  const speedOf = (id) => {
    const K = kinematics(id);
    return K ? K.v.map((f) => f(q, w, Z, P.p)) : [0, 0];
  };
  /** the way from a place to the ear, through the wall of a chamber if it stands in one */
  function way(x, y, vx = 0, vy = 0) {
    const c = walls.find(
      (b) => x >= b.x0 && x <= b.x0 + b.W && y >= b.y0 && y <= b.y0 + b.H
    );
    return A.path(
      {
        x,
        y,
        vx,
        vy,
        wall: c && {
          air: c.air,
          // an open door lets it out
          m2: c.c.props.open
            ? 1e-3
            : c.thick *
              (STUFF[c.mat === "glass" ? "glass" : "steel"]?.rho ?? 7850),
        },
      },
      ear,
      air
    );
  }
  const from = (id) => {
    const at = posOf(id);
    return at ? way(...at, ...speedOf(id)) : null;
  };

  // ---------------------------------------------------------------- blows, from the engines
  const note = (h) => hits.length < MOST && hits.push(h);
  const machine = (s, v) => note({ s, v });
  const robot = (c) => c.v > 0.1 && note({ c, v: c.v });
  const frame1 = (r, v) => note({ r, v });
  let listening = false;
  function listen(yes) {
    listening = yes;
    Marks.heard.machine = yes ? machine : null;
    Marks.heard.robot = yes ? robot : null;
    Marks.heard.bar = yes ? frame1 : null;
    if (!yes) hits.length = 0;
  }
  const STONE = A.stuff("concrete");
  /** what a machine's part hangs on or stands on: how much it is stilled, or null where it flies freely */
  const restOf = (p) =>
      ({ ball: null, bob: 0.03, elastic: 0.03, rod: 0.1 })[p?.type] ??
      (p && p.type !== "ball" ? 1 : null),
    gOf = () => abs(env.g ?? 9.81);
  const massOf = (p, m) => p?.props?.m ?? p?.props?.M ?? m,
    faceOf = (n) => (n && abs(n[0]) > abs(n[1]) ? 0 : 1);
  function blow({ s, c, r, v }) {
    if (s) {
      const id = bare(s.part),
        on = bare(s.way?.on ?? s.other),
        p = byId(id),
        o = byId(on),
        at = posOf(id) ?? posOf(on);
      if (!at) return;
      const one = stuffOf(p),
        other = on ? stuffOf(o) : STONE,
        d = way(...at, ...speedOf(id)),
        a = s.box ? sqrt(s.box[0] * s.box[1]) : max(0.004, s.R),
        of = (p, one, other, form, key, by, round) => {
          const M = max(s.m, massOf(p, s.m));
          if (one.soft && one.kind === "liquid")
            return LabSound.strike(key, "Splash", A.loud(3 * M * v), { ...LabSound.SOUND.Splash, speed: min(1.8, max(0.5, (0.05 / a) ** 0.4)) }, d); // prettier-ignore
          // Where it was hit: at the side that is turned to the other one. The tilt of a cart on a slope is
          // left out, and how deep into the picture is not known.
          const e = s.hit?.e ?? 0.5,
            face = faceOf(s.hit?.n ?? s.n),
            me = p && posOf(p.id),
            there = me && by && posOf(by.id),
            spot = A.spotAt(face, there ? [(there[0] - me[0]) / form.size[0], (there[1] - me[1]) / form.size[1]] : []); // prettier-ignore
          LabSound.contact(key, { one, other, mass: s.m, M, v, form, e, face, spot, spread: round ? 0 : 0.7, rest: restOf(p) ?? A.lying(v, e, gOf()), T: air.T }, d); // prettier-ignore
        };
      of(
        p,
        one,
        other,
        p ? formOf(p) : BLOCK(a, a, a),
        `${id}|${on}`,
        o,
        false
      );
      // the other one rings as well, if it is a body of its own
      if (o && o.type !== "ground" && !other.soft) of(o, other, one, formOf(o), `${on}|${id}`, p, !!p && formOf(p).kind === "ball"); // prettier-ignore
    } else if (c) {
      const side = (B, k, o) => {
        if (B.still) return;
        const key = k?.mat ?? B.of?.props?.mat ?? B.tree?.comp?.props?.mat,
          comp = B.of?.props ? B.of : B.tree?.comp,
          shop = comp?.type && comp.props ? shopOf(comp) : null,
          one = key && STUFF[key] ? made(key) : (shop?.[0] ?? made("abs")),
          M = max(c.m, B.m ?? c.m),
          // as big as a ball of its material that weighs so much
          a = min(0.5, max(0.005, A.cube(M / (one.rho || 1000)))),
          form = shop?.[1] ?? BLOCK(a, 0.8 * a, 0.8 * a);
        // the point and the push, as the part itself sees them; its length lies along a rod's own axis
        // (Robots.poseOf keeps to the drawing for loose pieces, so the body itself is asked)
        const own = shop && B.G && Number.isFinite(B.a),
          tilt = own
            ? (((comp.props.deg ?? 0) + 90 * (comp.r ?? 0)) * PI) / 180
            : 0,
          [gx, gy] = own ? [comp.x - B.G.X, comp.y - B.G.Y] : [0, 0],
          turn = tilt + (B.a ?? 0),
          X = B.X + Math.cos(B.a ?? 0) * gx - Math.sin(B.a ?? 0) * gy,
          Y = B.Y + Math.sin(B.a ?? 0) * gx + Math.cos(B.a ?? 0) * gy,
          [C, S] = [Math.cos(turn), Math.sin(turn)],
          [dx, dy] = [c.x - X, c.y - Y],
          // a wheel's axis goes into the picture and it is hit on its rim; a rod lies along its own
          wheel = comp?.type === "rwheel",
          rod = form.kind === "rod" && !wheel,
          [x, y] = [C * dx + S * dy, C * dy - S * dx],
          along = !wheel && abs(C * c.nx + S * c.ny) > 0.71,
          face = along ? (rod ? 2 : 0) : 1,
          at = !shop || wheel ? [] : rod ? [y / form.size[0], undefined, x / form.size[2]] : [x / form.size[0], y / form.size[1]], // prettier-ignore
          e = c.e ?? 0.5,
          // what is joined to others is stilled by them as a table is: only a single piece flies freely
          rest = B.tree?.bodies?.length > 1 ? 1 : A.lying(v, e, gOf());
        LabSound.contact(`r${comp?.id}|${o.of?.id}${B === c.A}`, { one, other: STONE, mass: c.m, M, v, e, form, spot: A.spotAt(face, at), face, rest, spread: 0.3, T: air.T }, way(c.x, c.y)); // prettier-ignore
      };
      side(c.A, c.a, c.B);
      side(c.B, c.b, c.A);
    } else {
      const [B, i] = r.on[0],
        stick = B.sticks.find((k) => k.of && (k.a === i || k.b === i)),
        d = (stick?.of.props.d ?? 20) / 1000,
        [x, y] = [B.x1[2 * i], B.x1[2 * i + 1]],
        far = stick && [B.x1[2 * stick.a] - B.x1[2 * stick.b], B.x1[2 * stick.a + 1] - B.x1[2 * stick.b + 1]], // prettier-ignore
        long = far ? hypot(...far) : 0.3,
        key = stick?.of.props.mat ?? "steel",
        one = made(STUFF[key] ? key : "steel", [x, y]),
        M = max(1e-3, ((one.rho || 1000) * long * PI * d * d) / 4);
      LabSound.contact(`f${i}`, { one, other: STONE, mass: M / 2, M, v, form: ROD(d / 2, long / 2), face: 0, spot: 3, spread: 0, rest: B.sticks.length > 1 ? 1 : A.lying(v, 0, gOf()), T: air.T }, way(x, y)); // prettier-ignore
    }
  }

  // ---------------------------------------------------------------- what goes on
  let last = null; // speeds of the coordinates at the last frame
  const turnOf = (p, name) => {
    const i = coordIndex(p.id, name);
    return i < 0 ? 0 : w[i];
  };
  function machines(rate) {
    if (!sys.coords.length) return;
    const g = abs(env.g ?? 9.81) || 0;
    // each surface that slides, by the watts it turns into heat
    if (N.n)
      for (const s of P.slides(q, w)) {
        const p = byId(bare(s.part)),
          d = from(bare(s.part));
        if (!d || !(s.v > 0.01) || !(s.W > 1e-4)) continue;
        LabSound.rub(`s${s.part}|${s.on}`, "Rubbing", s.v * rate, s.W * rate, stuffOf(p), s.on ? stuffOf(byId(bare(s.on))) : STONE, p && formOf(p), d); // prettier-ignore
      }
    const crowd = parts.length > 60;
    for (const p of parts) {
      const { type, props: o } = p;
      if (type === "gears" || type === "gearbox") {
        const box = type === "gearbox",
          v = turnOf(p, box ? "ga" : "psi");
        // as many teeth as are drawn; ψ is the driven wheel's angle, γ the driving one's
        const { r1, r2 } = o,
          N2 = max(8, Math.round((2 * PI * r2) / 0.17)),
          N1 = max(6, Math.round((N2 * r1) / r2)),
          d = v && from(box ? p.parent : p.id);
        if (d) LabSound.mesh(`t${p.id}`, v * rate, box ? N1 : N2, 0.5, d, box ? N2 : N1, max(r1, r2), stuffOf(p)); // prettier-ignore
        continue;
      }
      if (type === "motor") {
        const v = turnOf(p, "al"),
          d = v && from(p.parent ?? p.id);
        if (d) LabSound.motor(`m${p.id}`, v * rate, 2, 12, 0.6, d, o.rr || 0.1);
        continue;
      }
      if (crowd) continue;
      if (type === "pulley") {
        // the rope runs over it, and its axle turns in its bearing
        const v = abs(turnOf(p, "s")) * rate,
          d = v > 0.02 && from(p.id);
        if (d) LabSound.rub(`p${p.id}`, "Rope over a pulley", v, 0.02 * g * ((o.m1 ?? 0) + (o.m2 ?? 0)) * v, stuffOf(p), A.stuff("nylon"), formOf(p), d, v / (2 * PI * o.R)); // prettier-ignore
      } else if (type === "cart" && !o.fixed) {
        // wheels on a floor: some hundredth of its weight goes into them, and a part of that is heard
        const at = posOf(p.id),
          v = at ? abs(speedOf(p.id)[0]) * rate : 0;
        if (v > 0.03) LabSound.rub(`r${p.id}`, "Wheels rolling", v, 0.004 * g * (o.M ?? 1) * v, stuffOf(p, at), STONE, formOf(p), way(...at, ...speedOf(p.id)), v / (2 * PI * (o.rw || 0.1))); // prettier-ignore
      } else if (type === "slider") {
        const v = hypot(...speedOf(p.id)) * rate,
          d = v > 0.03 && from(p.id);
        if (d) LabSound.rub(`l${p.id}`, "Sliding on its rail", v, 0.003 * g * (o.m ?? 1) * v, stuffOf(p), steel, formOf(p), d); // prettier-ignore
      } else if (type === "rod" || type === "elastic") {
        // the pin at its top turns, dry: a hundredth of its load, on a pin of a centimetre
        const v = abs(turnOf(p, "th")) * 0.01 * rate,
          d = v > 3e-3 && from(p.id);
        if (d) LabSound.rub(`h${p.id}`, "A hinge turns", v, 0.02 * g * (o.m ?? 1) * v, steel, steel, HINGE, d); // prettier-ignore
      }
      if (type === "elastic" || type === "spring") {
        // its coils twist and slide on their seats as it changes its length
        const a = type === "spring" ? (byId(p.parent) ? speedOf(p.parent) : [0, 0]) : [turnOf(p, "r"), 0], // prettier-ignore
          b = type === "spring" && p.other ? speedOf(bare(p.other)) : [0, 0],
          v = hypot(a[0] - b[0], a[1] - b[1]) * rate,
          at = v > 0.05 && (posOf(p.id) ?? posOf(p.parent));
        if (at) LabSound.rub(`k${p.id}`, "A spring works", 0.3 * v, 2e-4 * (o.k ?? 10) * v, steel, steel, ROD(0.05, 0.3, 0.9), way(...at)); // prettier-ignore
      }
    }
    // what flies through the air: eddies behind it. In a crowd nobody hears the one
    const wetAt = Meet.fluidAt();
    if (!crowd)
      for (const p of parts) {
        if (!["ball","bob","mass","magnet","rod","elastic"].includes(p.type)) continue; // prettier-ignore
        const at = posOf(p.id);
        if (!at) continue;
        const [vx, vy] = speedOf(p.id),
          v = hypot(vx - (env.wind || 0), vy) * rate;
        if (v > 1.2) LabSound.wind(`a${p.id}`, "Air rushing by", v, 2 * E.bobSize(p), way(...at, vx, vy)); // prettier-ignore
        // into water, or out of it
        const now = !!wetAt?.(...at)?.wet;
        if (wetted.has(p) && wetted.get(p) !== now && hypot(vx, vy) > 0.15)
          LabSound.splash(`w${p.id}`, { one: stuffOf(p), d: 2 * E.bobSize(p), M: p.props.m ?? 1, v: hypot(vx, vy), out: !now, ...pool(at[0]) }, way(...at)); // prettier-ignore
        wetted.set(p, now);
      }
  }
  /** what boils and hisses, and what pumps heat, air and gases about */
  let boil = [0, 0];
  function states(went, rate) {
    const H = Phases.heard,
      soft = (x) => clamp1(x) ** 0.6;
    if (went > 0) {
      const k = 1 - Math.exp(-went / 0.25);
      boil[0] += k * (H.kg / went - boil[0]);
      boil[1] += k * (H.hot / went - boil[1]);
      if (H.kg) boil.at = [H.x / H.kg, H.y / H.kg];
      H.kg = H.x = H.y = H.hot = 0;
    }
    const [much, hot] = boil;
    if (much > 1e-5 && boil.at) {
      const d = way(...boil.at),
        a = soft(much / 0.03);
      LabSound.voice("boil", "Boiling", "water", { how: "boil", bubbles: 30 + 200 * a, r: 5e-3 - 2e-3 * a, rush: 0.2, f: 500 }, 0.42 * a, d); // prettier-ignore
      LabSound.voice("steam", "Steam", "hiss", { f: 900 + 500 * a, rough: 0.5 }, 0.12 * a, d); // prettier-ignore
      if (hot > 0.15 * much) LabSound.voice("sizzle", "It sizzles", "crackle", { rate: 20 + 130 * a, f: 2400, die: 0.0015 }, 0.16 * soft(hot / 0.03), d); // prettier-ignore
    }
    for (const c of ckt.comps) {
      const S = c.S;
      if (!S) continue;
      const o = c.props;
      if (c.type === "compr" && S.on && S.W > 0) {
        const d = way(c.x, c.y);
        LabSound.voice(`c${c.id}`, "The compressor", "motor", { turns: 24 * rate, field: 2, cogs: 4, load: clamp1(S.W / 5e4), ring: 240 }, 0.2, { ...d, dull: min(d.dull, 1500) }); // prettier-ignore
      } else if (c.type === "vpump" && S.on) {
        const d = way(c.x, c.y),
          thick = clamp1((S.P ?? 101325) / 101325);
        LabSound.voice(`v${c.id}`, "The air pump", "hum", { f: 50 * rate, how: "pump" }, 0.24, { ...d, dull: min(d.dull, 2200) }); // prettier-ignore
        // it gasps while there is much to take, and purrs when there is nothing left
        if (thick > 0.02) LabSound.voice(`a${c.id}`, "Air is drawn out", "hiss", { f: 500 + 500 * thick, rough: 0.8 }, 0.2 * thick ** 0.5, d); // prettier-ignore
      } else if (c.type === "expan" && Pumps.into(c, 0)) LabSound.voice(`e${c.id}`, "The narrow valve", "hiss", { f: 1500, rough: 0.2 }, 0.035, way(c.x, c.y)); // prettier-ignore
      else if (c.type === "torch" && o.P > 0) LabSound.voice(`t${c.id}`, "The torch", "wind", { f: 420, how: "burner" }, 0.3, way(c.x, c.y)); // prettier-ignore
      else if (c.type === "blob" && o.pour > 0) LabSound.voice(`p${c.id}`, "It pours", "water", { how: "stream", r: 3e-3, bubbles: 80, rush: 0.2, f: 600 }, 0.16, way(c.x, c.y)); // prettier-ignore
    }
  }
  const clamp1 = (x) => max(0, min(1, x || 0));
  const steel = A.stuff("steel"),
    HINGE = ROD(0.01, 0.05);
  let wetted = new WeakMap();
  /** the liquid that stands at x: which, how warm, and under what air; and how deep */
  function pool(x) {
    const V = Meet.still().find((V) => x > V.x0 && x < V.x0 + V.W);
    if (!V) return {};
    const k = V.tub?.main;
    return { liquid: A.liquid(k && STUFF[k], k, V.c.S?.T ?? 293.15, air.P), deep: max(0.01, V.top - V.y0) }; // prettier-ignore
  }
  function wet(dt) {
    for (const p of parts) {
      const T = tanks.get(p.id);
      if (!T?.pos?.length) continue;
      const d = from(p.id);
      if (!d) continue;
      const old = water.get(T);
      if (old?.pos === T.pos) {
        if (old.sound) LabSound.water(`w${p.id}`, "Sloshing", old.sound, 0.05, min(0.14, 0.06 * old.sound), d, "slosh"); // prettier-ignore
      } else {
        // how fast the drops move among themselves: water that goes along as one is silent
        let sound = null;
        const n = T.pos.length;
        if (old?.pos.length === n && t > old.t) {
          let x = 0,
            y = 0,
            s = 0,
            k = 0;
          const step = 2 * max(1, Math.floor(n / 600));
          for (let i = 0; i < n; i += step, k++) {
            const a = T.pos[i] - old.pos[i],
              b = T.pos[i + 1] - old.pos[i + 1];
            x += a;
            y += b;
            s += a * a + b * b;
          }
          const u = sqrt(max(0, s / k - (x / k) ** 2 - (y / k) ** 2)) / (t - old.t); // prettier-ignore
          if (u > 0.05 && u < 50) sound = u;
        }
        water.set(T, { pos: T.pos, t, sound });
      }
      if (p.water?.jet > 0) {
        LabSound.water(`j${p.id}`, "Water runs out", p.water.jet, p.water.hole ?? 0.05, undefined, d); // prettier-ignore
      }
    }
  }
  /** the frequency of what drives the board, Hz: 0 for batteries alone */
  const mains = () => {
    let f = 0;
    for (const c of ckt.comps) if (c.type === "ac") f = max(f, c.props.f || 0);
    return f;
  };
  function circuits(rate) {
    const f = 2 * mains(),
      few = ckt.comps.length < 150,
      amps = (c) => (few && c.n && ckt.board ? abs(ckt.board.current(c)) || 0 : 0); // prettier-ignore
    for (const c of ckt.comps) {
      const S = c.S ?? {},
        k = c.type,
        o = c.props,
        d = way(c.x, c.y),
        // what it did at the last picture
        was = seen.get(c) ?? {},
        first = !seen.has(c),
        now = { on: !!(S.on ?? S.closed ?? c.closed), blown: !!S.blown, hits: S.hits ?? 0, ticks: S.ticks ?? 0, tick: !!S.tick, key: S.key }; // prettier-ignore
      seen.set(c, now);
      const turned = (x) => !first && was[x] !== now[x];
      if (k === "dome" && now.hits > (was.hits ?? now.hits))
        LabSound.strike(c.id, "A spark", 0.9, LabSound.SOUND.Spark, d);
      else if (["switch", "button", "touch", "bimetal", "keys", "finger"].includes(k)) {
        if (turned("on") || turned("key"))
          LabSound.strike(c.id, "Click", 0.45, k === "switch" ? LabSound.SOUND.Switch : LabSound.SOUND.Button, d); // prettier-ignore
      } else if (k === "relay" && turned("on"))
        LabSound.strike(c.id, "A relay", 0.4, LabSound.SOUND.Relay, d);
      else if (k === "geiger" && now.tick && turned("tick"))
        // the counter's own loudspeaker: one pulse of its tube
        LabSound.strike(c.id, "A count", 0.5, { tau: 2.5e-4, thump: 1, grit: 0.2, ring: [{ f: 2700, amp: 0.4, die: 0.0025 }] }, d); // prettier-ignore
      else if (k === "clock" && (turned("ticks") || turned("tick")) && (o.f ?? 2) < 12) // prettier-ignore
        LabSound.strike(c.id, "The clock ticks", 0.12, { tau: 3e-4, thump: 0.6, grit: 0.1, ring: [{ f: 4100, amp: 0.3, die: 0.003 }] }, d); // prettier-ignore
      if (turned("blown") && now.blown)
        LabSound.strike(`${c.id}b`, "It burns out", 0.7, { ...LabSound.SOUND.Spark, take: "shards2", speed: 1.5, loud: 0.5 }, d); // prettier-ignore
      if (S.arc)
        LabSound.hum(`x${c.id}`, "An arc", f > 30 ? f : 90, 0.35, d, [0.6, 0.6, 0.5, 0.5, 0.4, 0.4], 1.6, 0.8); // prettier-ignore
      if (["motor", "pump", "turbine", "windmill"].includes(k) && S.om) {
        LabSound.motor(`c${c.id}`, S.om * rate, 2, 12, min(1, 0.2 + amps(c) / 5), d, o.rf ?? 0.05, k === "pump" ? "Pump" : k === "motor" ? "Motor" : "Generator"); // prettier-ignore
        // blades through air, each edge at its own speed
        if (k === "windmill" && air.P > 0) LabSound.wind(`e${c.id}`, "Blades", abs(S.om) * o.Rt * rate, 0.08, d, 1, "fan"); // prettier-ignore
      }
      // iron and coils give way twice in each swing of the current, a filament grows and shrinks
      if (
        f > 24 &&
        [
          "inductor",
          "coil",
          "motor",
          "ac",
          "relay",
          "bcoil",
          "lamp",
          "resistor",
          "capacitor",
        ].includes(k)
      ) {
        // prettier-ignore
        const i = amps(c),
          much = k === "inductor" || k === "coil" || k === "ac" ? 0.16 : k === "lamp" ? 0.05 : 0.025; // prettier-ignore
        if (i > 1e-3) LabSound.hum(`u${c.id}`, "Hum of the mains", f, much * min(1, i) ** 0.4, d); // prettier-ignore
      }
      const Q = S.w?.Q ?? 0; // how much water, m³/s
      if (
        Q &&
        [
          "pipe",
          "valve",
          "nozzle",
          "pump",
          "turbine",
          "venturi",
          "flowm",
          "checkv",
        ].includes(k)
      ) {
        // prettier-ignore
        const mm = o.D2 ?? (k === "pump" ? 20 : (o.D ?? 20)),
          open = k === "valve" ? sqrt(max(0.01, o.open / 100)) : 1,
          D = (mm / 1000) * open,
          v = abs(Q) / ((PI * D * D) / 4),
          jet = k === "nozzle";
        // inside a pipe it is heard through the pipe
        if (v > 0.15) LabSound.water(`q${c.id}`, jet ? "A jet of water" : "Water in a pipe", v, D, A.water(v, D).amp * (jet ? 1 : 0.5), d, jet ? "jet" : "pipe"); // prettier-ignore
      }
      if (k === "tap" && o.flow > 0)
        LabSound.water(`q${c.id}`, "Running water", 1 + o.flow / 5, 0.02, undefined, d); // prettier-ignore
      if (k === "burner" && o.P > 0 && air.P > 0)
        // a flame is noise about a few hundred hertz, the louder the more it burns
        LabSound.voice(`y${c.id}`, "A flame", "wind", { f: 260, q: 0.8, how: "burner" }, 0.12 * min(2, (o.P / 50) ** 0.5), d); // prettier-ignore
      if (k === "tunnel" && o.U > 0)
        LabSound.wind(`y${c.id}`, "Wind tunnel", max(2, o.U), max(0.005, o.d / 1000), d, 1, "fan"); // prettier-ignore
      if (k === "tub" && S.T > (S.boils ?? 373) - 0.5)
        LabSound.voice(`y${c.id}`, "Boiling", "water", { bubbles: 190, r: 4e-3, rush: 0.5, f: 420, slow: 1, how: "boil" }, 0.5, d); // prettier-ignore
      if (k === "crank" || k === "actuator") {
        const turns = k === "crank" ? o.rps : 8 * o.f;
        if (turns > 0) LabSound.motor(`z${c.id}`, 2 * PI * turns * 6 * rate, 2, 12, 0.5, d, 0.04, k === "crank" ? "Crank's motor" : "Ram"); // prettier-ignore
      }
      if (k === "levtop" || k === "spinner") {
        const w3 = k === "spinner" ? hypot(...(S.w ?? [0])) : 2 * PI * (S.f || o.f || 0); // prettier-ignore
        if (w3 > 1 && air.P > 0) LabSound.voice(`z${c.id}`, "It spins in the air", "wind", { f: max(60, (w3 / (2 * PI)) * 12), q: 3 }, min(0.2, 0.02 * sqrt(w3)), d); // prettier-ignore
      }
      if (k === "track")
        for (const [i, run] of (S.runs ?? []).entries()) {
          const v = abs(run.v ?? run.s?.[1] ?? 0) * rate;
          if (v > 0.05) LabSound.rub(`z${c.id}${i}`, "Rolling on a track", v, 0.02 * v, steel, made("oak"), { kind: "ball", size: [o.r, o.r, o.r] }, d, v / (2 * PI * o.r)); // prettier-ignore
        }
      if (k === "wavetank" && S.cv && playing)
        LabSound.water(`z${c.id}`, "Ripples", 0.25, 0.02, 0.025, d, "slosh");
      if (k === "vacuum" && !o.open && (o.S ?? 1) > 0 && o.P < 1e5 && !Vacuum.geo(c).leaks)
        // a pump with vanes, on a mains motor of 25 turns a second; it stands outside the box
        LabSound.voice(`v${c.id}`, "Vacuum pump", "hum", { f: 50, over: [1, 0.7, 0.4, 0.3, 0.15], noise: 0.7, beat: 0.6, how: "pump" }, 0.09, A.path(c, ear, air)); // prettier-ignore
    }
    for (const T of Robots.world.trees) {
      if (!T.n) continue;
      const b = T.bodies[0],
        d = way(b.X, b.Y, b.vx, b.vy);
      let most = 0;
      for (const x of T.bodies)
        if (x.joint === "turn") most = max(most, abs(x.w - (x.parent?.w ?? 0)));
      // a small motor behind a gear train of about 1 to 50
      if (most > 0.05 && T.comp?.type === "brain") {
        LabSound.motor(`b${T.comp.id}`, 50 * most * rate, 1, 3, 0.4, d, 0.012, "Robot's motors"); // prettier-ignore
        LabSound.mesh(`b${T.comp.id}`, 50 * most * rate, 11, 0.25, d, 40, 0.012, NYLON); // prettier-ignore
      }
    }
    frames(rate);
  }
  const NYLON = A.stuff("nylon");
  let moved = new WeakMap(); // each body of bars or jelly: how it moved at the last picture
  /** a body as one thing: it rushes through the air, lands, and slides on what holds it up */
  function whole(B, rate) {
    let [m, vx, vy, x, y, top] = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < B.mass.length; i++) {
      const k = B.mass[i];
      m += k;
      vx += k * B.v[2 * i];
      vy += k * B.v[2 * i + 1];
      x += k * B.x1[2 * i];
      y += k * B.x1[2 * i + 1];
      top = max(top, hypot(B.v[2 * i], B.v[2 * i + 1]));
    }
    if (!(m > 0)) return;
    [vx, vy, x, y] = [vx / m, vy / m, x / m, y / m];
    const old = moved.get(B),
      h = t - (old?.t ?? t);
    moved.set(B, { vx, vy, t });
    const d = way(x, y, vx, vy);
    if (top * rate > 1.2) LabSound.wind(`o${B.nodes.length}${m}`, "Air rushing by", top * rate, 0.05, d); // prettier-ignore
    if (!B.tris?.length || !(h > 0)) return;
    // a soft block: what gravity does not explain is a push of what it touches
    const g = abs(env.g ?? 9.81),
      kick = hypot(vx - old.vx, vy - old.vy + g * h),
      one = made(B.of?.props?.mat ?? "silicone"),
      form = BLOCK(0.4, 0.3, 0.3);
    if (kick > 0.25 + g * h)
      LabSound.contact(`j${m}`, { one, other: STONE, mass: m, v: kick, form, face: 1, held: 0.05, T: air.T }, d, "Something soft lands"); // prettier-ignore
    else if (kick > 0.3 * g * h && hypot(vx, vy) * rate > 0.04)
      LabSound.rub(`j${m}`, "Something soft slides", hypot(vx, vy) * rate, 0.2 * m * g * hypot(vx, vy) * rate, one, STONE, form, d); // prettier-ignore
  }
  /** bars, beams and ropes: what is stretched or bent quickly creaks in its own tones */
  function frames(rate) {
    const bodies = Frames.net.bodies ?? [];
    let n = 0;
    for (const B of bodies) if (B.x1) whole(B, rate);
    for (const B of bodies)
      for (const s of B.x1 ? B.sticks : []) {
        if (!s.of || n++ > 80) continue;
        const [i, j] = [2 * s.a, 2 * s.b],
          x = B.x1[i] - B.x1[j],
          y = B.x1[i + 1] - B.x1[j + 1],
          L = hypot(x, y),
          // how fast it is stretched, and how fast it turns on the pins at its ends
          [vx, vy] = [B.v[i] - B.v[j], B.v[i + 1] - B.v[j + 1]];
        if (!(L > 0)) continue;
        const v = (abs(x * vx + y * vy) / L) * rate,
          pin = (abs(x * vy - y * vx) / (L * L)) * 0.005 * rate;
        const what = s.of.type;
        if (pin > 2e-3 && (what === "link" || what === "beam"))
          LabSound.rub(`i${s.of.id}`, what === "beam" ? "The beam bends" : "A joint turns", pin, 3 * pin, steel, steel, HINGE, way((B.x1[i] + B.x1[j]) / 2, (B.x1[i + 1] + B.x1[j + 1]) / 2)); // prettier-ignore
        if (v < 2e-4) continue;
        const { type, props: o } = s.of,
          key = o.mat ?? (type === "cord" ? "pa" : "steel"),
          one = made(STUFF[key] ? key : "steel"),
          d = way((B.x1[i] + B.x1[j]) / 2, (B.x1[i + 1] + B.x1[j + 1]) / 2);
        LabSound.rub(`f${s.of.id}`, type === "cord" ? "A rope under strain" : type === "fspring" ? "A spring works" : "It creaks", max(0.05, 4 * v), 0.02 * v * min(200, o.k ?? 100), one, one, ROD((o.d ?? 6) / 2000, L / 2), d); // prettier-ignore
      }
  }
  function sudden() {
    const B = ckt.bolt;
    if (B?.main?.length > 1 && !booms.has(B) && air.P > 0) {
      booms.add(B);
      const at = (k) => [B.x0 + ((k % B.nx) + 0.5) * B.d, B.y0 + (Math.floor(k / B.nx) + 0.5) * B.d], // prettier-ignore
        bits = [];
      for (let i = 1; i < B.main.length; i++) {
        const [p, r] = [at(B.main[i - 1]), at(B.main[i])];
        // finer than the grid it grew on, a channel is as crooked again: it keeps some 16° at every scale
        const mid = [(p[0] + r[0]) / 2 + 0.14 * (r[1] - p[1]) * (i % 2 ? 1 : -1), (p[1] + r[1]) / 2 - 0.14 * (r[0] - p[0]) * (i % 2 ? 1 : -1)]; // prettier-ignore
        bits.push([...p, ...mid], [...mid, ...r]);
      }
      const cloud = B.from.type === "cloud",
        // a stroke of a cloud leaves some 10⁵ J in each metre; a dome's spark what its charge held
        J = cloud ? 1e5 : 30,
        rateOf = LabSound.context?.sampleRate ?? 48000,
        { wave, late } = A.thunder(bits, ear, J, rateOf, A.speed(air.T)),
        [x, y] = at(B.main[B.main.length >> 1]),
        d = way(x, y);
      LabSound.strike(`bolt${t}`, cloud ? "Thunder" : "A spark", cloud ? 1 : 0.6, { wave, loud: 1.1 }, { ...d, late }); // prettier-ignore
      // hills and clouds send it back for some seconds: that part is a recording
      if (cloud) LabSound.strike(`roll${t}`, "Thunder", 0.8, { take: "thunder" }, { ...d, late: late + 0.05 }); // prettier-ignore
    }
    for (const B of Blasts.live) {
      if (booms.has(B)) continue;
      booms.add(B);
      const d = way(B.x, B.y),
        long = A.push(abs(B.E0) || 1, d.r),
        fs = LabSound.context?.sampleRate ?? 48000,
        // Friedlander: up at once, down past nothing, and back; then the ball of gas breathes
        wave = new Float32Array(Math.ceil(fs * min(1.6, 14 * long + 0.25)));
      let lp = 0,
        seed = 11;
      for (let i = 0; i < wave.length; i++) {
        const s = i / fs / long;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        lp +=
          min(1, (2 * PI * 2.5) / (long * fs)) * (seed / 2147483648 - 1 - lp);
        wave[i] = (1 - s) * Math.exp(-s) + 1.8 * lp * Math.exp(-s / 5) * min(1, s); // prettier-ignore
      }
      LabSound.strike(`boom${t}`, "Bang", A.level(abs(B.E0), 0.2), { wave, loud: 1 }, d); // prettier-ignore
    }
    if (debris.crack > cracks + 1e-9 && debris.list.length) {
      const born = debris.list.slice(-max(1, debris.born - pieces)),
        b = born.at(-1);
      LabSound.shatter("crack", "Something breaks", A.level(debris.crack - cracks, 0.5), made(b.mat, [b.x, b.y]), born.map((x) => x.r).sort((x, y) => y - x), way(b.x ?? ear.x, b.y ?? ear.y)); // prettier-ignore
    }
    cracks = debris.crack;
    pieces = debris.born;
  }

  // ---------------------------------------------------------------- by hand
  let had = null; // each part with its material, as it was at the last picture
  /** what is put down or given another material is heard as what it is: every part and every material */
  function hand() {
    const now = new Map(),
      fresh = [];
    for (const p of parts) now.set(p.id, p.shell?.mat ?? p.mat ?? "");
    for (const c of ckt.comps) now.set(c.id, c.props.mat ?? c.mat ?? "");
    let gone = !had;
    if (had) {
      for (const [id, m] of now) if (had.get(id) !== m) fresh.push(id);
      for (const id of had.keys()) gone ||= !now.has(id);
    }
    // the tones of what is new, before anything strikes it
    for (const [id, m] of now) if (had?.get(id) !== m) A.ready(...thing(id).reverse()); // prettier-ignore
    had = now;
    // another sheet that comes in place of the last one is not put down by a hand
    if (gone || !fresh.length || fresh.length > 3) return;
    for (const id of fresh) hear(id);
  }
  /** the material and the shape of a part or a component */
  const thing = (id) => {
    const p = byId(id);
    return p ? [stuffOf(p), formOf(p)] : shopOf(ckt.comps.find((x) => x.id === id)); // prettier-ignore
  };
  /** one tap on a thing: `hear` in the part's own panel, and what `hand` plays */
  function hear(id) {
    if (!byId(id) && !ckt.comps.some((x) => x.id === id)) return false;
    const [m, form] = thing(id),
      gain = min(1, Room.press() / A.AIR);
    LabSound.alone(() => LabSound.tap(`hand${id}|${m.key}`, m, form, { gain, pan: 0, shift: 1, late: 0, dull: Infinity })); // prettier-ignore
    return true;
  }

  /** after each picture: `went` seconds of the sheet's time, in `real` seconds */
  function frame(went, real) {
    // another level lies over the sheet: it is that one that is heard (sandbox/sounds.js)
    if (document.body.classList.contains("away")) return;
    const yes = LabSound.active;
    if (!yes) {
      if (listening) listen(false);
      had = null;
      return;
    }
    hand();
    if (!listening) {
      listen(true);
      seen = new WeakMap();
      cracks = debris.crack;
      pieces = debris.born;
      for (const B of Blasts.live) booms.add(B);
    }
    if (t < lastT) {
      // set back to its start: what was before is no news
      seen = new WeakMap();
      cracks = debris.crack;
      hits.length = 0;
    }
    lastT = t;
    LabSound.update(P, went > 0, () => {
      const half = max(0.05, (view[1] - view[0]) / 2);
      ear = { x: (view[0] + view[1]) / 2, y: (view[2] + view[3]) / 2, far: half, half }; // prettier-ignore
      air = { P: Room.press(), T: Room.temp(ear.x, ear.y) };
      walls = Vacuum.walls();
      LabSound.room(min(1, air.P / A.AIR));
      const rate = real > 0 ? min(1.5, went / real) : 1;
      const now = hits.splice(0).sort((a, b) => b.v - a.v);
      if (air.P > 0) {
        for (const h of now.slice(0, 24)) blow(h);
        machines(rate);
        wet(went);
        states(went, rate);
        if (env.wind) LabSound.wind("wind", "Wind", env.wind * rate, 0.1);
      }
      // called even without air: what a switch was is remembered
      circuits(rate);
      sudden();
    });
  }
  return {
    frame,
    way: (x, y) => way(x, y),
    hear,
    formOf,
    stuffOf,
    shopOf,
    caseOf,
  };
})();
window.Sounds = Sounds;
