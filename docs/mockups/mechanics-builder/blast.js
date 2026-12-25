/*
 * Explosions on the page. burn.js works out what a gas does when it burns or bursts and the
 * wave it sends; here that wave meets the machine:
 *   a balloon of fuel, alone or mixed with air or oxygen, that something lights;
 *   a closed shell filled until its wall gives way.
 * The wave pushes on every body with the pressure on its two sides and the wind behind it,
 * and comes back off the ground. The clock slows while it crosses the page.
 */
/* global Burn */
const Blasts = (() => {
  // parts of oxygen that burn one part of the fuel wholly, and how fast a flame eats
  // into the mixture (laminar, m/s: with air, with oxygen)
  const FUEL = {
    H2: { o2: 0.5, S: { air: 2.1, oxygen: 10.5 } },
    CH4: { o2: 2, S: { air: 0.37, oxygen: 3.3 } },
    C3H8: { o2: 5, S: { air: 0.43, oxygen: 3.7 } },
  };
  const live = [],
    fires = [],
    duds = new WeakSet(); // told once that they cannot burn here
  const o = { slow: true };
  let calm = 0, // seconds on the page since the last wave left
    heard = null,
    told = null;
  const isGas = (p) =>
      p.type === "ball" && p.mat && STUFF[p.mat].kind === "gas",
    // a skin of rubber, 13 µm, as in matter.ts
    SKIN = 13e-6 * 930;
  const mixOf = (p) => {
    const F = FUEL[p.mat];
    if (!F || !p.blend) return null;
    const m = { [p.mat]: 1, O2: F.o2 };
    if (p.blend === "air") m.N2 = 3.76 * F.o2;
    return m;
  };
  const volume = (R) => (4 / 3) * Math.PI * R ** 3;
  /** a closed shell: what its wall stands, in atmospheres above the air outside */
  const holds = (p) => {
    const a = STUFF[p.shell.mat],
      t = p.shell.t / 1000,
      R = p.props.R,
      // a skin that is thick against its size stands more: Lamé's stress at the inside
      b = R,
      i = R - t,
      worst = (b ** 3 + 2 * i ** 3) / (2 * (b ** 3 - i ** 3)),
      Y = a.st
        ? a.st *
          (1e-6 / Math.max(1e-9, 4 * Math.PI * R * R * t)) ** (1 / (a.wb ?? 10))
        : a.Y;
    return { top: (Y * 1e6) / worst / Burn.PATM, i, brittle: !!a.st, Y };
  };
  const plain = weigh;
  weigh = function (p) {
    if (p.shell && isGas(p)) {
      const { i } = holds(p),
        a = STUFF[p.mat];
      p.props.m = +(
        STUFF[p.shell.mat].rho * (volume(p.props.R) - volume(i)) +
        a.rho * p.shell.P * volume(i)
      ).toPrecision(6);
      return;
    }
    const mix = isGas(p) && mixOf(p);
    if (!mix) return plain(p);
    const R = p.props.R;
    p.props.m = +(
      SKIN * 4 * Math.PI * R * R +
      Burn.cold(mix).rho * volume(R)
    ).toPrecision(6);
  };

  // ---------------------------------------------------------------- setting one off
  const outside = () => {
    const a = STUFF[env.fill];
    if (a?.kind === "liquid") return null;
    // with nothing typed, the page's air is left out of the motion; a wave needs it
    return a
      ? { rho: a.rho, P: Burn.PATM, gam: a.gam ?? 1.4 }
      : { rho: Room.still().rho, P: Room.press(), gam: 1.4 };
  };
  function gone(p) {
    const before = energyNow();
    saveState();
    const lost = new Set([p.id]);
    for (const x of parts)
      if (
        x.parent === p.id ||
        x.other === p.id ||
        (x.path ?? []).some((k) => k.id === p.id)
      )
        lost.add(x.id);
    parts.forEach((x, i) => lost.has(x.id) && debris.gone.push({ p: x, i }));
    parts = parts.filter((x) => !lost.has(x.id));
    if (lost.has(selected)) selected = null;
    const zero = E0;
    swapSystem();
    E0 = zero;
    Win += energyNow() - before;
    modesInfo = findModes();
    renderPanel();
  }
  const grams = (E) => {
    const g = E / 4184;
    return g < 1
      ? `${(1000 * g).toFixed(0)} mg`
      : g < 1000
        ? `${g.toFixed(g < 10 ? 1 : 0)} g`
        : `${(g / 1000).toFixed(1)} kg`;
  };
  function start(at, opt, words) {
    const air = outside();
    if (air && !(air.rho > 1e-6))
      return toast("Without air there is nothing for a blast to cross."), false;
    const B = new Burn.Blast({ ...opt, air });
    B.x = at[0];
    B.y = at[1];
    B.E0 = B.energy();
    B.peak = [];
    live.push(B);
    calm = 0;
    heard = B;
    told = words(B);
    toast(told);
    return true;
  }
  /** in a liquid: said once, not at every frame that it is asked */
  function cannot(p) {
    if (!duds.has(p))
      toast("Here a blast can only cross a gas, not a liquid. It holds.");
    duds.add(p);
    return false;
  }
  /** something hot touches this ball */
  function light(p) {
    if (!parts.includes(p) || !isGas(p) || !FUEL[p.mat] || p.shell)
      return false;
    const at = [...posOf(p.id)],
      R = p.props.R,
      mix = mixOf(p),
      name = STUFF[p.mat].name.toLowerCase();
    if (!mix) {
      // alone it can only burn where it meets the air: a ball of fire, and no blast
      if (!Room.oxygen()) {
        if (!duds.has(p))
          toast(
            `${STUFF[p.mat].name} needs oxygen to burn, and there is none around it here. Mixed with oxygen it would burn anywhere.`
          );
        duds.add(p);
        return false;
      }
      const m = STUFF[p.mat].rho * volume(R),
        heat = { H2: 120, CH4: 50, C3H8: 46.4 }[p.mat] * 1e6 * m;
      gone(p);
      fires.push({
        x: at[0],
        y: at[1],
        t: 0,
        heat, // J: it warms the air and shines on what is near (room.js, rays.js)
        // sizes and times of fuel fireballs (Roberts 1982)
        r: 2.9 * m ** (1 / 3),
        T: Math.max(0.25, 0.45 * m ** (1 / 3)),
        big: R,
      });
      told = `${STUFF[p.mat].name} alone burns only where it meets the air: ${short(heat, "J")} of fire, slowly, and no blast.`;
      toast(told);
      return true;
    }
    const b = Burn.burn(mix),
      quick = p.burns === "detonation";
    if (!outside()) return cannot(p);
    gone(p);
    return start(
      at,
      {
        a: R,
        rho: b.rho,
        P: b.P,
        gam: b.gam,
        q: b.q,
        gb: b.gb,
        ...(quick ? { D: b.cj.D } : { flame: FUEL[p.mat].S[p.blend] }),
      },
      () =>
        `${name[0].toUpperCase() + name.slice(1)} with ${p.blend}: ${short(b.heat * b.m * (volume(R) / b.V), "J")}, as much as ${grams(b.heat * b.m * (volume(R) / b.V))} of TNT. ${quick ? `A detonation at ${b.cj.D.toFixed(0)} m/s.` : `A flame that eats in at ${FUEL[p.mat].S[p.blend]} m/s.`}`
    );
  }
  /** the pressure outside, Pa: none on the Moon */
  const around = () =>
    STUFF[env.fill]?.kind === "liquid" ? Burn.PATM : Room.press();
  /** the pressure inside a shell, and one that holds as much energy (Pa) */
  const inside = (p) => {
    const a = STUFF[p.mat],
      ideal = p.shell.P * Burn.PATM,
      [P, u] = Holes.stiff(a.rho * p.shell.P);
    return [ideal + P, ideal + u * ((a.gam ?? 1.4) - 1)];
  };
  /** a wall that can take no more */
  function burst(p) {
    const at = [...posOf(p.id)],
      v = kinematics(p.id).v.map((f) => f(q, w, Z, P.p)),
      a = STUFF[p.mat],
      { i, brittle } = holds(p),
      gam = a.gam ?? 1.4,
      V = volume(i),
      [, P1] = inside(p),
      mg = a.rho * p.shell.P * V,
      ms = Math.max(1e-6, p.props.m - mg),
      Pa = around(),
      all = ((P1 - Pa) * V) / (gam - 1),
      // it drives the wall until the gaps between the pieces are as wide as they are: twice
      // the size. The gas follows the wall, its speed rising from the middle outwards
      W = Math.max(
        0,
        ((P1 * V) / (gam - 1)) * (1 - 2 ** (-3 * (gam - 1))) - Pa * V * 7
      ),
      wall = (W * ms) / (ms + 0.6 * mg);
    // past this no shock tube tells the story: it is a fireball
    if (all > 4e12) {
      gone(p);
      const v = Math.min(299792458, Math.sqrt((2 * all) / (ms + mg)));
      Holes.flash(
        at,
        all,
        v,
        `${STUFF[p.shell.mat].name} gave way. What was squeezed in comes out at ${v > 2.9e8 ? "nearly the speed of light" : Holes.say(v / 1000) + " km/s"}: ${Holes.say(all)} J, as much as ${Holes.tnt(all)}.`,
        60
      );
      return true;
    }
    if (!outside()) return cannot(p);
    const R = p.props.R,
      disk = Array.from({ length: 28 }, (_, k) => {
        const c = (2 * Math.PI * k) / 28;
        return [at[0] + R * Math.cos(c), at[1] + R * Math.sin(c)];
      }),
      born = pieces(disk, brittle ? 46 : 9, ms, v, p.shell.mat, wall, 2 * R),
      shell = p.shell,
      name = STUFF[shell.mat].name;
    gone(p);
    makeRoom(born.length);
    debris.list.push(...born);
    debris.born += born.length;
    const left = Math.max(0.02 * all, all - wall);
    return start(
      at,
      {
        a: i,
        rho: a.rho * shell.P,
        P: Pa + (left * (gam - 1)) / V,
        gam,
      },
      () =>
        `${name} gave way at ${shell.P.toFixed(shell.P < 10 ? 1 : 0)} atm: ${short(all, "J")} held, ${((100 * wall) / all).toFixed(0)} % of it now in the pieces, at ${Math.sqrt((2 * wall) / ms).toFixed(0)} m/s.`
    );
  }
  /** lights whatever burns within reach of a point */
  function near(x, y, reach) {
    for (const p of [...parts]) {
      if (!isGas(p) || !FUEL[p.mat] || p.shell) continue;
      const at = posOf(p.id);
      if (at && Math.hypot(at[0] - x, at[1] - y) < p.props.R + reach) light(p);
    }
  }

  // ---------------------------------------------------------------- the wave and the machine
  const size = () => Math.hypot(view[1] - view[0], view[3] - view[2]);
  /** how much slower than the chosen speed the clock runs now */
  let owed = 0; // time of the waves that did not fit in the frame
  function pace() {
    if (!o.slow) return 1;
    if (live.length) return Math.min(1, size() / 346 / 3);
    return Math.min(1, 0.02 + 0.98 * calm ** 2);
  }
  const ground = () => parts.find((p) => p.type === "ground")?.props.y;
  /** pressure, wind and density at a point, from the wave and from its echo off the ground */
  function field(x, y) {
    let p = 0,
      u = 0,
      v = 0,
      rho = 1.184;
    const G = ground();
    for (const B of live)
      for (const Y of G === undefined || B.y < G ? [B.y] : [B.y, 2 * G - B.y]) {
        const d = Math.hypot(x - B.x, y - Y) || 1e-9,
          [a, b, c] = B.at(d);
        p += a;
        u += (b * (x - B.x)) / d;
        v += (b * (y - Y)) / d;
        if (Y === B.y) rho = c;
      }
    return [p, u, v, rho];
  }
  const RING = Array.from({ length: 12 }, (_, i) => {
    const a = ((i + 0.5) * Math.PI) / 6;
    return [Math.cos(a), Math.sin(a)];
  });
  /** the push on a round body: pressure all round it, and the drag of the wind */
  function push(x, y, r, vx, vy) {
    let fx = 0,
      fy = 0;
    const G = ground();
    // over a sphere, ∮ p n dA; the ring in the page stands for it, with weight |sin| about
    // each axis, so that an even slope of pressure gives volume times slope exactly
    for (const [c, s] of RING) {
      const Y = y + r * s,
        [p] = field(x + r * c, G === undefined ? Y : Math.max(G, Y));
      fx -= p * c;
      fy -= p * s;
    }
    const k = (4 / 3) * Math.PI * r * r * (2 / RING.length);
    const [, u, v, rho] = field(x, y),
      du = u - vx,
      dv = v - vy,
      D = 0.5 * rho * 0.47 * Math.PI * r * r * Math.hypot(du, dv);
    return [fx * k + D * du, fy * k + D * dv];
  }
  function step(dt, real) {
    if (!live.length) calm = Math.min(1, calm + real / 1.2);
    for (const f of fires) f.t += dt;
    for (let i = fires.length; i--; )
      if (fires[i].t > 1.6 * fires[i].T) fires.splice(i, 1);
    // one lit now waits for the next frame, whose clock is already slowed
    if (live.length) waves(dt);
    touch(dt);
  }
  /** the wave on a bar: the pressure on its two sides and the wind across it, half of it at each end */
  function hitBar(B, s, h, stood) {
    const X = B.x1,
      v = B.v,
      [a, b] = [2 * s.a, 2 * s.b],
      x = (X[a] + X[b]) / 2,
      y = (X[a + 1] + X[b + 1]) / 2,
      dx = X[b] - X[a],
      dy = X[b + 1] - X[a + 1],
      l = Math.hypot(dx, dy) || 1,
      r = s.wide / 2;
    if (!live.some((W) => W.front > Math.hypot(x - W.x, y - W.y) - l / 2))
      return;
    const nx = -dy / l,
      ny = dx / l,
      [p1] = field(x + r * nx, y + r * ny),
      [p2] = field(x - r * nx, y - r * ny),
      [, u, w, rho] = field(x, y),
      un = (u - (v[a] + v[b]) / 2) * nx + (w - (v[a + 1] + v[b + 1]) / 2) * ny,
      F =
        (p2 - p1) * (Math.PI / 2) * r * l +
        0.5 * rho * 1.1 * s.wide * l * Math.abs(un) * un;
    if (!F) return;
    if (!stood.has(B))
      stood.set(
        B,
        B.energy(g).reduce((a, b) => a + b)
      );
    for (const i of [s.a, s.b]) {
      const m = B.mass[i],
        // no faster than the wind behind the wave can carry it
        J = Math.sign(F) * Math.min((Math.abs(F) * h) / 2, 0.5 * m * 340);
      if (B.d[2 * i] >= 0) v[2 * i] += (J * nx) / m;
      if (B.d[2 * i + 1] >= 0) v[2 * i + 1] += (J * ny) / m;
    }
  }
  function waves(dt) {
    const B0 = sys.coords.length ? solids() : [],
      J = B0.map(() => [0, 0]),
      // what is left of a push, once the wave is past, is a small difference: so often enough to
      // see the wave cross the smallest body, but no more often than the wave itself moves on
      small = Math.min(...B0.map((b) => b.r ?? Math.min(...b.box))) / 2800,
      cell = Math.min(...live.map((B) => B.dr / Math.max(B.top, B.D))) / 3,
      most = Math.min(Math.max(4e-5, dt / 24), Math.max(small, cell)),
      t0 = performance.now(),
      bots = Robots.bodies(),
      bars = Frames.net.bodies.flatMap((B) =>
        B.n ? B.sticks.filter((s) => s.wide).map((s) => [B, s]) : []
      ),
      stood = new Map(); // bodies of bars that were hit, with the energy they had
    dt += owed;
    owed = 0;
    let late = false;
    while (dt > 1e-12 && !late) {
      // the waves go on by a few steps at a time; what they push, they push every `most` seconds
      let h = 0;
      while (dt > 1e-12 && h < most) {
        if ((late = performance.now() - t0 > 8)) break;
        let c = Math.min(dt, most - h);
        for (const B of live)
          c = Math.min(c, (20 * B.dr) / Math.max(B.top, B.D));
        for (const B of live) {
          let left = c;
          for (let g = 0; left > 1e-12 && g < 4000; g++) left -= B.step(left);
        }
        h += c;
        dt -= c;
      }
      B0.forEach((b, i) => {
        const r = b.r ?? Math.sqrt((4 * b.box[0] * b.box[1]) / Math.PI);
        if (!live.some((B) => B.front > Math.hypot(b.x - B.x, b.y - B.y) - r))
          return;
        const F = push(b.x, b.y, r, b.v[0], b.v[1]);
        J[i][0] += F[0] * h;
        J[i][1] += F[1] * h;
      });
      for (const b of bots) {
        const F = push(b.X, b.Y, b.reach * 0.8, b.vx, b.vy);
        b.blow[0] += F[0] * h;
        b.blow[1] += F[1] * h;
      }
      for (const [B, s] of bars) hitBar(B, s, h, stood);
      for (const d of debris.list) {
        const F = push(d.x, d.y, d.r, d.vx, d.vy),
          top = 0.5 * d.m * 340; // a crumb goes with the wind, no faster
        const s = Math.min(1, top / (Math.hypot(...F) * h + 1e-12));
        d.vx += (s * F[0] * h) / d.m;
        d.vy += (s * F[1] * h) / d.m;
      }
    }
    // the rest comes in the next frame, and everything else waits for it
    if (dt > 1e-12) Pace.late((owed = dt));
    Robots.blown();
    for (const [B, was] of stood) {
      B.Win += B.energy(g).reduce((a, b) => a + b) - was;
      B.calm = 0;
    }
    if (B0.length && J.some((j) => j[0] || j[1])) {
      const e = energyNow(),
        f = new Float64Array(sys.coords.length);
      B0.forEach((b, i) => {
        if (J[i][0] || J[i][1])
          pushOn(b.id, J[i][0], J[i][1], 1).forEach((x, k) => (f[k] += x));
      });
      blow(f);
      Win += energyNow() - e;
    }
    // a ball of fire lights its neighbours
    for (const B of live) {
      let hot = 0;
      if (B.q)
        for (let i = 0; i < B.K.length; i++)
          if (
            B.fuel[i] < 1e-3 &&
            Math.abs(B.K[i] - 1 / (B.gb - 1)) <
              0.25 * Math.abs(1 / (B.gb - 1) - 1 / (B.air.gam - 1))
          )
            hot = (i + 1) * B.dr;
      B.hot = Math.max(B.hot ?? 0, hot);
      if (hot) near(B.x, B.y, hot);
      // a shell close by is squeezed from outside, which only helps it hold
    }
    const S = size();
    for (let i = live.length; i--; )
      if (live[i].front > 1.25 * S) live.splice(i, 1);
    if (!live.length) owed = 0;
  }
  /** flames and arcs on the page, fuses, and walls that are asked too much */
  function touch(dt) {
    for (const p of [...parts]) {
      if (!parts.includes(p) || p.type !== "ball") continue;
      if (p.shell?.pump > 0 && isGas(p)) {
        p.own = undefined; // its mass is what is pumped in
        p.shell.P += p.shell.pump * dt;
        const was = p.props.m,
          e = energyNow();
        weigh(p);
        if (p.props.m !== was) {
          setParam(p.id, "m", p.props.m);
          Win += energyNow() - e;
        }
      }
      if (
        p.shell &&
        isGas(p) &&
        (inside(p)[0] - around()) / Burn.PATM > holds(p).top
      )
        burst(p);
      else if (p.fuse > 0 && t >= p.fuse) light(p);
    }
    if (!parts.some((p) => isGas(p) && FUEL[p.mat])) return;
    for (const c of ckt.comps)
      if (
        c.S?.arc ||
        (c.type === "burner" && c.props.P > 0 && !c.S?.out && !ckt.path.length)
      )
        near(c.x, c.y, 0.08);
    const B = ckt.bolt;
    if (B?.main && B.age < 0.1)
      for (const k of B.main)
        near(
          B.x0 + ((k % B.nx) + 0.5) * B.d,
          B.y0 + (Math.floor(k / B.nx) + 0.5) * B.d,
          B.d
        );
    for (const f of fires)
      near(f.x, f.y, Math.min(f.r, f.big + (f.r - f.big) * (f.t / f.T)));
  }

  // ---------------------------------------------------------------- drawing
  function draw(m) {
    const G = ground();
    octx.save();
    if (G !== undefined && live.length) {
      octx.beginPath();
      const [x0, y0] = m.px(view[0], view[3]),
        [x1, y1] = m.px(view[1], G);
      octx.rect(x0, y0, x1 - x0, y1 - y0);
      octx.clip();
    }
    for (const B of live) {
      const far = size() / B.dr,
        top = Math.max(
          200,
          ...B.p.map((x, i) => (i < far ? Math.abs(x - B.air.P) : 0))
        ),
        n = 70,
        R = B.front;
      for (const [Y, a] of G === undefined || B.y < G
        ? [[B.y, 1]]
        : [
            [2 * G - B.y, 0.7],
            [B.y, 1],
          ]) {
        const [x, y] = m.px(B.x, Y),
          g = octx.createRadialGradient(
            x,
            y,
            0,
            x,
            y,
            Math.max(1, R * m.scale)
          );
        for (let i = 0; i <= n; i++) {
          const f = i === n ? 0 : B.at((R * i) / n)[0] / top,
            s = Math.min(1, Math.abs(f)) ** 0.6 * 0.75 * a;
          // squeezed in red, thinned in blue
          g.addColorStop(
            i / n,
            f > 0 ? `rgba(214,69,51,${s})` : `rgba(54,110,196,${s})`
          );
        }
        octx.fillStyle = g;
        octx.beginPath();
        octx.arc(x, y, R * m.scale, 0, 7);
        octx.fill();
      }
      if (B.hot) {
        const [x, y] = m.px(B.x, B.y),
          r = B.hot * m.scale,
          g = octx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, Look.own("rgba(255,246,205,.95)"));
        g.addColorStop(0.6, Look.own("rgba(255,190,70,.8)"));
        g.addColorStop(1, Look.own("rgba(240,110,30,0)"));
        octx.fillStyle = g;
        octx.beginPath();
        octx.arc(x, y, r, 0, 7);
        octx.fill();
      }
      let k = 0;
      B.p.forEach((v, i) => i * B.dr > 0.6 * R && v > B.p[k] && (k = i));
      if (layers.labels && k) {
        const over = (B.p[k] - B.air.P) / 1000,
          [x, y] = m.px(B.x + 0.71 * k * B.dr, B.y + 0.71 * k * B.dr);
        octx.font = "600 12px system-ui";
        octx.textAlign = "left";
        octx.lineWidth = 3;
        octx.strokeStyle = "rgba(255,255,255,.9)";
        const s = `+${over < 10 ? over.toFixed(1) : over.toFixed(0)} kPa`;
        octx.strokeText(s, x + 6, y - 6);
        octx.fillStyle = "#9b2c2c";
        octx.fillText(s, x + 6, y - 6);
      }
    }
    octx.restore();
    for (const f of fires) {
      const s = Math.min(1, f.t / f.T),
        r = (f.big + (f.r - f.big) * Math.sqrt(s)) * m.scale,
        a = f.t < f.T ? 1 : Math.max(0, 1 - (f.t - f.T) / (0.6 * f.T)),
        [x, y] = m.px(f.x, f.y + 1.2 * f.t),
        g = octx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, Look.own(`rgba(255,240,190,${0.9 * a})`));
      g.addColorStop(0.6, Look.own(`rgba(255,170,60,${0.75 * a})`));
      g.addColorStop(1, Look.own("rgba(230,90,20,0)"));
      octx.fillStyle = g;
      octx.beginPath();
      octx.arc(x, y, r, 0, 7);
      octx.fill();
    }
    // shells: the wall, to scale but at least a line
    for (const p of parts)
      if (p.shell && isGas(p)) {
        const at = posOf(p.id);
        if (!at) continue;
        const [x, y] = m.px(...at),
          wide = Math.max(2.5, (p.shell.t / 1000) * m.scale),
          { top } = holds(p),
          f = Math.max(
            0,
            Math.min(1, (p.shell.P - around() / Burn.PATM) / top)
          );
        octx.lineWidth = wide;
        octx.strokeStyle = STUFF[p.shell.mat].tint;
        octx.beginPath();
        octx.arc(x, y, Math.max(1, p.props.R * m.scale - wide / 2), 0, 7);
        octx.stroke();
        // how much of what the wall can take is in use
        octx.lineWidth = 3;
        octx.strokeStyle =
          f > 0.8 ? "#c53030" : f > 0.5 ? "#dd8a1c" : "#2f855a";
        octx.beginPath();
        octx.arc(
          x,
          y,
          p.props.R * m.scale + 4,
          -Math.PI / 2,
          -Math.PI / 2 + 2 * Math.PI * f
        );
        octx.stroke();
      }
  }
  const lines = () => {
    const B = heard;
    if (!B || !live.includes(B)) return [];
    return [
      `blast    ${(1000 * B.t).toFixed(2)} ms, ${B.front.toFixed(2)} m out`,
      `energy   ${short(B.E0, "J")}`,
    ];
  };

  // ---------------------------------------------------------------- the panel
  function controls(p, section) {
    if (!isGas(p)) return;
    const row = (label, el, tail = "") => {
        const d = document.createElement("div");
        d.className = "row";
        d.append(label + " ", el, " " + tail);
        section.append(d);
        return el;
      },
      pick = (label, list, now, set) => {
        const s = document.createElement("select");
        for (const [v, text] of list)
          s.append(new Option(text, v, false, v === now));
        s.onchange = () => {
          set(s.value);
          weigh(p);
          edited();
        };
        return row(label, s);
      },
      number = (label, now, set, tail, stepBy) => {
        const n = Object.assign(document.createElement("input"), {
          type: "number",
          value: now,
          step: stepBy,
          min: 0,
        });
        n.style.width = "72px";
        n.onchange = () => {
          if (!(+n.value >= 0)) return;
          set(+n.value);
          weigh(p);
          edited();
        };
        return row(label, n, tail);
      },
      say = (text) =>
        section.append(
          Object.assign(document.createElement("p"), {
            className: "note",
            textContent: text,
          })
        );
    pick(
      "held by",
      [
        ["", "a rubber balloon"],
        ["glass", "a glass shell"],
        ["steel", "a steel shell"],
        ["al6061", "an aluminium shell"],
        ["pmma", "an acrylic shell"],
      ].filter(([k]) => !k || STUFF[k]),
      p.shell?.mat ?? "",
      (v) => {
        p.shell = v
          ? { t: p.shell?.t ?? 1, P: p.shell?.P ?? 2, mat: v }
          : undefined;
      }
    );
    if (p.shell) {
      number(
        "wall",
        p.shell.t,
        (v) => (p.shell.t = Math.max(0.01, Math.min(900 * p.props.R, v))),
        "mm",
        0.1
      );
      number(
        "pumped up by",
        p.shell.pump ?? 0,
        (v) => (p.shell.pump = v || undefined),
        "atm each second",
        1
      );
      number(
        "filled to",
        +p.shell.P.toPrecision(5),
        (v) => {
          p.own = undefined;
          p.shell.P = Math.max(0.01, v);
        },
        "atm",
        1
      );
      const { top, Y } = holds(p);
      say(
        `The wall stands ${+(top + around() / Burn.PATM).toPrecision(3)} atm; past that it bursts. Its material gives way at ${+Y.toPrecision(3)} MPa.`
      );
      section.append(
        eqBox(
          String.raw`\sigma=\frac{\left(p-p_{0}\right)R}{2t},\qquad E=\frac{\left(p-p_{0}\right)V}{\gamma-1}`
        )
      );
      return;
    }
    if (!FUEL[p.mat]) return;
    pick(
      "mixed with",
      [
        ["", "nothing"],
        ["air", "air"],
        ["oxygen", "oxygen"],
      ],
      p.blend ?? "",
      (v) => (p.blend = v || undefined)
    );
    if (p.blend) {
      pick(
        "burns as",
        [
          ["", "a flame"],
          ["detonation", "a detonation"],
        ],
        p.burns ?? "",
        (v) => (p.burns = v || undefined)
      );
      const b = Burn.burn(mixOf(p));
      say(
        `Just enough ${p.blend} to burn it all. Worked out from the molecules: shut in it would reach ${b.cv.T.toFixed(0)} K and ${(b.cv.P / Burn.PATM).toFixed(1)} atm; a detonation runs at ${b.cj.D.toFixed(0)} m/s. This ball holds ${short(b.heat * b.rho * volume(p.props.R), "J")}.`
      );
    }
    number(
      "lights itself after",
      p.fuse ?? 0,
      (v) => (p.fuse = v || undefined),
      "s (0: never)",
      0.5
    );
    const go = document.createElement("button");
    go.textContent = "Light it";
    go.onclick = () => {
      if (!playing) {
        playing = true;
        syncPlay();
      }
      light(p);
    };
    section.append(go);
    say(
      "A spark, an arc, lightning, a burner or another fire that touches it lights it too."
    );
    if (p.blend)
      section.append(
        eqBox(
          String.raw`\frac{\partial}{\partial t}\left(\rho r^{2}\right)+\frac{\partial}{\partial r}\left(\rho ur^{2}\right)=0`
        ),
        eqBox(
          String.raw`\frac{\partial}{\partial t}\left(\rho ur^{2}\right)+\frac{\partial}{\partial r}\left(\left(\rho u^{2}+p\right)r^{2}\right)=2pr`
        ),
        eqBox(
          String.raw`\frac{\partial}{\partial t}\left(Er^{2}\right)+\frac{\partial}{\partial r}\left(\left(E+p\right)ur^{2}\right)=\dot{q}\,r^{2}`
        )
      );
  }
  const oldControls = matterControls;
  matterControls = function (p, section) {
    oldControls(p, section);
    controls(p, section);
  };

  // the choice to slow the clock sits with the world's other settings
  {
    const lab = document.createElement("label"),
      box = Object.assign(document.createElement("input"), {
        type: "checkbox",
        checked: true,
      });
    lab.append(
      Object.assign(document.createElement("span"), {
        textContent: "slow the clock for blasts",
      }),
      box,
      document.createElement("i")
    );
    box.onchange = () => (o.slow = box.checked);
    document.getElementById("wind").closest("label").after(lab);
  }
  return {
    gone,
    live,
    fires,
    light,
    burst,
    near,
    pace,
    step,
    draw,
    lines,
    busy: () => live.length + fires.length > 0,
    field,
    holds,
    o,
    stop() {
      live.length = fires.length = 0;
      calm = 1;
    },
  };
})();

Object.assign(PRESETS, {
  "Three balloons of hydrogen"() {
    addPart("ground", { mat: "concrete", props: { y: 0 } });
    [
      [-3.4, undefined, 0.7],
      [0, "air", 2.2],
      [3.4, "oxygen", 4.2],
    ].forEach(([x, blend, fuse]) => {
      const p = addPart("ball", { mat: "H2", props: { R: 0.2 } });
      Object.assign(p, { blend, fuse });
      weigh(p);
      state[`${p.id}:x`] = { q: x, w: 0 };
      state[`${p.id}:y`] = { q: 0.2, w: 0 };
      for (const s of [-1, 1]) {
        const c = addPart("ball", {
          mat: "oak",
          props: { R: 0.09 },
        });
        weigh(c);
        state[`${c.id}:x`] = { q: x + 0.6 * s, w: 0 };
        state[`${c.id}:y`] = { q: 0.09, w: 0 };
      }
    });
    presetNote = {
      title: "Three balloons of hydrogen",
      html: `The same balloon three times, lit one after another. On its own hydrogen only burns where it meets the air. Mixed with air it pops. Mixed with oxygen it bangs.
        <ul><li>Red is squeezed air, blue is thinned air. The clock slows down while a wave crosses.</li><li>Set the last one to burn as a <b>detonation</b>, and Reset.</li></ul>`,
    };
    return [-5.2, 5.2, -0.7, 4.2];
  },
  "Filled until it bursts"() {
    addPart("ground", { mat: "concrete", props: { y: 0 } });
    [
      ["glass", -2.6, 1.5, 1, 1.5],
      ["steel", 0, 1, 10, 4],
      ["al6061", 2.6, 1, 5, 2.5],
    ].forEach(([mat, x, t, P, pump]) => {
      const p = addPart("ball", { mat: "N2", props: { R: 0.25 } });
      p.shell = { mat, t, P, pump };
      weigh(p);
      state[`${p.id}:x`] = { q: x, w: 0 };
      state[`${p.id}:y`] = { q: 0.25, w: 0 };
    });
    presetNote = {
      title: "Filled until it bursts",
      html: `Three shells of nitrogen are pumped up. The ring round each shows how much of what its wall can take is in use.
        <ul><li>Reset, click the steel one and double its wall: it stands twice the pressure, and goes with more.</li><li>Brittle glass goes in many pieces, metal tears into a few.</li></ul>`,
    };
    return [-5, 5, -0.8, 4.4];
  },
  "One sets off the next"() {
    addPart("ground", { mat: "concrete", props: { y: 0 } });
    for (let i = 0; i < 7; i++) {
      const p = addPart("ball", { mat: "CH4", props: { R: 0.16 } });
      p.blend = "oxygen";
      if (!i) p.fuse = 0.6;
      weigh(p);
      state[`${p.id}:x`] = { q: -1.02 + 0.34 * i, w: 0 };
      state[`${p.id}:y`] = { q: 0.16, w: 0 };
    }
    for (const [x, mat] of [
      [-1.9, "glass"],
      [1.9, "Cu"],
    ]) {
      const c = addPart("ball", { mat, props: { R: 0.12 } });
      weigh(c);
      state[`${c.id}:x`] = { q: x, w: 0 };
      state[`${c.id}:y`] = { q: 0.12, w: 0 };
    }
    presetNote = {
      title: "One sets off the next",
      html: `Seven balloons of methane and oxygen in a row. The first is lit; its fire reaches the next, and so on down the line.
        <ul><li>Drag one away to leave a gap, then Reset: does it still jump across?</li></ul>`,
    };
    return [-4, 4, -0.7, 3.4];
  },
});
