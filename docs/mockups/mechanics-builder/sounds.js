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
    steelish = new Set(["rod","spring","elastic","gears","gearbox","pulley","idler","motor","magnet"]); // prettier-ignore
  let walls = [],
    ear,
    air,
    seen = new WeakMap(), // what a part of a circuit was at the last frame
    water = new WeakMap(),
    booms = new WeakSet(),
    cracks = 0,
    lastT = 0;

  // ---------------------------------------------------------------- things
  const bare = (id) => (id == null ? null : (`${id}`.split(":")[0] ?? null));
  /** the material of a part, as its own list says; of what has none, what it is drawn as */
  function stuffOf(p) {
    if (!p) return A.stuff("concrete");
    if (p.shell) return A.stuff(STUFF[p.shell.mat]);
    if (p.mat) return A.stuff(STUFF[p.mat]);
    return A.stuff(
      p.type === "ground" ? "concrete" : steelish.has(p.type) ? "steel" : null
    );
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
  function listen(yes) {
    E.impact.heard = yes ? machine : null;
    Robots.world.heard = yes ? robot : null;
    Frames.net.heard = yes ? frame1 : null;
    if (!yes) hits.length = 0;
  }
  const STONE = () => A.stuff("concrete");
  function blow({ s, c, r, v }) {
    if (s) {
      const id = bare(s.part),
        on = bare(s.way?.on ?? s.other),
        p = byId(id),
        o = byId(on),
        at = posOf(id) ?? posOf(on);
      if (!at) return;
      const one = stuffOf(p),
        other = on ? stuffOf(o) : STONE(),
        a = s.box ? sqrt(s.box[0] * s.box[1]) : max(0.005, s.R),
        name = A.word(one),
        d = way(...at, ...speedOf(id)),
        h = A.hit({ one, other, mass: s.m, v, a });
      LabSound.knock(`${id}|${on}`, h, d, name);
      // the other one rings as well, if it is a body of its own
      if (o && o.type !== "ground" && one.eta !== other.eta && !other.soft) {
        const b = A.hit({ one: other, other: one, mass: s.m, v, a });
        LabSound.knock(`${on}|${id}`, b, d, A.word(other));
      }
    } else if (c) {
      const of = (B, k) =>
          A.stuff(
            STUFF[k?.mat ?? B.of?.props?.mat ?? B.tree?.comp?.props?.mat] ??
              (B.still ? "concrete" : "unsaid")
          ),
        [one, other] = c.B.still ? [of(c.A, c.a), of(c.B, c.b)] : [of(c.B, c.b), of(c.A, c.a)], // prettier-ignore
        // as big as a ball of its material that weighs so much
        a = min(0.5, max(0.005, A.cube(c.m / (one.rho || 1000))));
      LabSound.knock(`r${c.A.of?.id ?? c.A.tree?.comp?.id}|${c.B.of?.id ?? c.B.tree?.comp?.id}`, A.hit({ one, other, mass: c.m, v, a }), way(c.x, c.y), A.word(one)); // prettier-ignore
    } else {
      const [B, i] = r.on[0],
        stick = B.sticks.find((k) => k.of && (k.a === i || k.b === i)),
        d = (stick?.of.props.d ?? 20) / 1000,
        [x, y] = [B.x[2 * i], B.x[2 * i + 1]],
        far = stick && [B.x[2 * stick.a] - B.x[2 * stick.b], B.x[2 * stick.a + 1] - B.x[2 * stick.b + 1]], // prettier-ignore
        long = far ? hypot(...far) : 0.3,
        one = A.stuff(STUFF[stick?.of.props.mat ?? "steel"]);
      LabSound.knock(`f${i}`, A.hit({ one, other: STONE(), mass: max(1e-3, (one.rho * long * d * d) / 2), v, a: d, long, thick: d }), way(x, y), A.word(one)); // prettier-ignore
    }
  }

  // ---------------------------------------------------------------- what goes on
  function machines(rate) {
    if (!sys.coords.length) return;
    // each surface that slides, by the watts it turns into heat
    if (N.n)
      for (const s of P.slides(q, w)) {
        const d = from(bare(s.part));
        if (!d || !(s.v > 0.02) || !(s.W > 1e-3)) continue;
        const r = A.rub(s.v * rate, s.W * rate);
        LabSound.voice(`s${s.part}|${s.on}`, "Rubbing", r.f, r.amp, "noise", d);
      }
    for (const p of parts) {
      if (p.type === "gears" || p.type === "gearbox") {
        const box = p.type === "gearbox",
          i = coordIndex(p.id, box ? "ga" : "psi");
        if (i < 0) continue;
        // as many teeth as are drawn; ψ is the driven wheel's angle, γ the driving one's
        const { r1, r2 } = p.props,
          N2 = max(8, Math.round((2 * PI * r2) / 0.17)),
          N1 = max(6, Math.round((N2 * r1) / r2)),
          d = from(box ? p.parent : p.id);
        if (d) LabSound.mesh(`t${p.id}`, w[i] * rate, box ? N1 : N2, 0.5, d);
      }
      if (p.type === "motor") {
        const i = coordIndex(p.id, "al"),
          d = i >= 0 && from(p.parent ?? p.id);
        if (d) LabSound.motor(`m${p.id}`, w[i] * rate, 2, 12, 0.6, d);
      }
    }
    // what flies through the air: eddies behind it. In a crowd nobody hears the one
    if (air.P > 0 && parts.length < 80)
      for (const p of parts) {
        if (!["ball", "bob", "mass", "magnet"].includes(p.type) || !posOf(p.id)) continue; // prettier-ignore
        const [vx, vy] = speedOf(p.id),
          v = hypot(vx - (env.wind || 0), vy) * rate;
        if (v < 4) continue;
        const s = A.wind(v, 2 * E.bobSize(p));
        LabSound.voice(`a${p.id}`, "Air rushing by", s.f, 0.6 * s.amp, "noise", way(...posOf(p.id), vx, vy)); // prettier-ignore
      }
  }
  function wet(dt) {
    for (const p of parts) {
      const T = tanks.get(p.id);
      if (!T?.pos?.length) continue;
      const d = from(p.id);
      if (!d) continue;
      const old = water.get(T);
      if (old?.pos === T.pos) {
        if (old.sound) LabSound.voice(`w${p.id}`, "Sloshing", ...old.sound, "noise", d); // prettier-ignore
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
          if (u > 0.05 && u < 50) sound = [350 + 250 * u, min(0.15, 0.06 * u)];
        }
        water.set(T, { pos: T.pos, t, sound });
      }
      if (p.water?.jet > 0) {
        const s = A.water(p.water.jet, p.water.hole ?? 0.05);
        LabSound.voice(`j${p.id}`, "Water runs out", s.f, s.amp, "noise", d);
      }
    }
  }
  function circuits(rate) {
    for (const c of ckt.comps) {
      const S = c.S ?? {},
        k = c.type,
        d = way(c.x, c.y);
      if (k === "dome" || k === "cloud") {
        const n = S.hits ?? 0;
        if (n > (seen.get(c) ?? n)) {
          if (k === "dome") LabSound.strike(c.id, "A spark", 0.8, LabSound.SOUND.Spark, d); // prettier-ignore
          // the channel is long: its near end is heard first and the far ones after it
          else
            LabSound.strike(c.id, "Thunder", 1, [{ f: 1800, amp: 1.2, die: 0.05, shape: "noise" }, { f: 220, amp: 1.6, die: 0.5, shape: "noise" }, { f: 70, amp: 2, die: 1.4, shape: "noise" }], d); // prettier-ignore
        }
        seen.set(c, n);
      } else if (
        ["switch", "relay", "button", "bimetal", "touch"].includes(k)
      ) {
        const now = !!(S.on ?? S.closed ?? c.closed);
        if (seen.has(c) && seen.get(c) !== now)
          LabSound.strike(c.id, "Click", 0.4, LabSound.SOUND.Switch, d);
        seen.set(c, now);
      } else if (["motor", "pump", "turbine", "windmill"].includes(k) && S.om)
        LabSound.motor(`c${c.id}`, S.om * rate, 2, 12, 0.5, d);
      if (
        S.Q &&
        ["pipe", "valve", "nozzle", "pump", "turbine", "venturi"].includes(k)
      ) {
        // prettier-ignore
        const mm = c.props.D2 ?? (k === "pump" ? 20 : (c.props.D ?? 20)),
          open = k === "valve" ? sqrt(max(0.01, c.props.open / 100)) : 1,
          D = (mm / 1000) * open,
          v = abs(S.Q) / ((PI * D * D) / 4),
          s = A.water(v, D);
        // inside a pipe it is heard through the pipe
        if (v > 0.3) LabSound.voice(`q${c.id}`, "Water in a pipe", s.f, s.amp * (k === "nozzle" ? 1 : 0.4), "noise", d); // prettier-ignore
      }
      if (k === "tap" && c.props.flow > 0) {
        const s = A.water(1 + c.props.flow / 5, 0.02);
        LabSound.voice(`q${c.id}`, "Running water", s.f, s.amp, "noise", d);
      }
      if (k === "vacuum" && !c.props.open && c.props.S > 0)
        // a pump with vanes, on a mains motor of 25 turns a second; it stands outside the box
        LabSound.voice(`v${c.id}`, "Vacuum pump", 50, 0.03, "triangle", A.path(c, ear, air)); // prettier-ignore
    }
    for (const T of Robots.world.trees) {
      if (!T.n) continue;
      const b = T.bodies[0];
      let most = 0;
      for (const x of T.bodies)
        if (x.joint === "turn") most = max(most, abs(x.w - (x.parent?.w ?? 0)));
      // a small motor behind a gear train of about 1 to 50
      if (most > 0.3 && T.comp?.type === "brain")
        LabSound.voice(`b${T.comp.id}`, "Robot's motors", min(4000, (12 * 50 * most * rate) / (2 * PI)), 0.03 * min(1, most / 3), "triangle", way(b.X, b.Y, b.vx, b.vy)); // prettier-ignore
    }
  }
  function sudden() {
    for (const B of Blasts.live) {
      if (booms.has(B)) continue;
      booms.add(B);
      const d = way(B.x, B.y),
        f = 0.5 / A.push(abs(B.E0) || 1, d.r);
      LabSound.strike(`boom${t}`, "Bang", A.level(abs(B.E0), 0.12), [{ f: min(4000, 8 * f), amp: 1.6, die: 0.03, shape: "noise" }, { f: max(40, min(900, f)), amp: 2, die: 0.18, shape: "noise" }, { f: max(38, min(160, f / 3)), amp: 1, die: 0.25 }], d); // prettier-ignore
    }
    if (debris.crack > cracks + 1e-9 && debris.list.length) {
      const b = debris.list.at(-1);
      LabSound.strike("crack", "Something breaks", A.level(debris.crack - cracks, 0.35), LabSound.SOUND.Crack, way(b.x ?? ear.x, b.y ?? ear.y)); // prettier-ignore
    }
    cracks = debris.crack;
  }

  /** after each picture: `went` seconds of the sheet's time, in `real` seconds */
  function frame(went, real) {
    const yes = LabSound.active;
    if (!yes) {
      if (E.impact.heard) listen(false);
      return;
    }
    if (!E.impact.heard) {
      listen(true);
      seen = new WeakMap();
      cracks = debris.crack;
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
      const rate = real > 0 ? min(1.5, went / real) : 1;
      const now = hits.splice(0).sort((a, b) => b.v - a.v);
      if (air.P > 0) {
        for (const h of now.slice(0, 24)) blow(h);
        machines(rate);
        wet(went);
        if (env.wind) {
          const s = A.wind(env.wind * rate, 0.1);
          LabSound.voice("wind", "Wind", s.f, s.amp, "noise");
        }
      }
      // called even without air: what a switch was is remembered
      circuits(rate);
      sudden();
    });
  }
  return { frame, way: (x, y) => way(x, y) };
})();
window.Sounds = Sounds;
