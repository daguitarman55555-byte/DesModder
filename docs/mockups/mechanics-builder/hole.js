/*
 * Mass and size, each on its own, and what comes of too much of one in too little of the other.
 *
 * A ball starts out with its material's density. Give it a mass or a size of its own and it keeps
 * it. Nothing can hold up a ball smaller than 9/8 of its Schwarzschild radius (Buchdahl 1959): it
 * falls in at once and leaves a black hole.
 *   Falling in   dr/dt = −(1 − r_s/r) √((r_s/r − r_s/r₀)/(1 − r_s/r₀)), from rest at r₀, by a far clock
 *   Boiling away dM/dt = −5.34·10¹⁶ f(M)/M² kg/s, where f counts the particles that are light
 *                enough to come out (MacGibbon 1991, after Page 1976)
 *   Warmed       dM/dt = +27πG²M²σT⁴/c⁶, from the sky or the room
 *   Fed by air   Bondi's rate, no faster than its light lets the air come (Eddington)
 * The fall itself sends nothing out: a round collapse makes no gravitational waves (Birkhoff) and
 * no light gets away. The blast is the end of the boiling, when all the mass that is left comes
 * out as particles within a moment.
 */
window.Holes = (() => {
  const G = 6.6743e-11,
    C = 299792458,
    HB = 1.054571817e-34,
    KB = 1.380649e-23,
    ME = 9.1093837e-31,
    U = 1.66053907e-27,
    SB = 5.670374e-8,
    PLANCK = 1.616e-35, // m
    SMALLEST = 2.176e-8; // kg: below this nobody knows
  const rs = (M) => (2 * G * M) / (C * C);
  const volume = (R) => (4 / 3) * Math.PI * R ** 3;
  const YEAR = 31557600;

  // ---------------------------------------------------------------- what comes out of a hole
  /** its temperature as an energy, GeV */
  const heatGeV = (M) => 1.0577e10 / M;
  // [how much it adds, its mass over what counts, GeV]: neutrinos, e, μ, u d, s, c, τ, b, t, gluons, W, Z, h
  const KINDS = [
    [0.294, 0, "ν"],
    [0.294, 8.6e-12 / 4.53, "ν"],
    [0.294, 5e-11 / 4.53, "ν"],
    [0.569, 0.000511 / 4.53],
    [0.569, 0.0234],
    [6 * 0.569, 0.066],
    [3 * 0.569, 0.11],
    [3 * 0.569, 0.413],
    [0.569, 0.394],
    [3 * 0.569, 1.17],
    [3 * 0.569, 38],
    [0.963, 0.1],
    [0.36, 13.3],
    [0.18, 15.1],
    [0.267, 47],
  ];
  const BASE = 0.12 + 0.014; // light and gravity's own waves
  const f = (M) => {
    const T = heatGeV(M);
    return KINDS.reduce((s, [a, m]) => s + a * Math.exp(-m / T), BASE);
  };
  /** the part that nothing stops: neutrinos and gravitons */
  const unseen = (M) => {
    const T = heatGeV(M);
    return (
      KINDS.reduce(
        (s, [a, m, n]) => s + (n ? a * Math.exp(-m / T) : 0),
        0.014
      ) / f(M)
    );
  };
  const LOSS = 5.34e16; // kg³/s
  const loss = (M) => (LOSS * f(M)) / (M * M);
  /** how long it still has with nothing falling in, s */
  function life(M) {
    // f changes slowly: sum over ever smaller masses
    let s = 0;
    for (let m = M, k = 0; k < 400 && m > SMALLEST; k++) {
      const n = Math.max(SMALLEST, m * 0.8);
      s += (m ** 3 - n ** 3) / (3 * LOSS * f(Math.sqrt(m * n)));
      if (m < 1e-6 * M) break;
      m = n;
    }
    return s;
  }
  const absorbs = (M, T) =>
    (27 * Math.PI * (G * M) ** 2 * SB * T ** 4) / C ** 6;
  function feeds(M, air) {
    if (!(air?.rho > 0) || !(air.T > 0)) return 0;
    const cs2 = 1.4 * 287 * air.T,
      // λ = ¼(2/(5 − 3γ))^((5 − 3γ)/(2(γ − 1))) = 0.625 for air, γ = 1.4
      bondi = (4 * Math.PI * 0.625 * (G * M) ** 2 * air.rho) / cs2 ** 1.5,
      // where its own light would hold the air off; air has two units of mass to each electron
      most = (4 * Math.PI * G * M * 2 * U * C) / 6.6524587e-29,
      shine = loss(M) * C * C;
    return shine > most ? 0 : Math.min(bondi, (most - shine) / (0.1 * C * C));
  }

  // ---------------------------------------------------------------- squeezed gas
  /** the push of electrons with nowhere to go, Pa, and the energy that is in it, J/m³ */
  function cold(ne) {
    const x = (HB / (ME * C)) * Math.cbrt(3 * Math.PI ** 2 * ne),
      k = (ME ** 4 * C ** 5) / (8 * Math.PI ** 2 * HB ** 3);
    if (x < 0.02) {
      const P = (k * 8 * x ** 5) / 15;
      return [P, 1.5 * P];
    }
    const r = Math.sqrt(1 + x * x),
      a = Math.asinh(x);
    return [
      (k * (x * (2 * x * x - 3) * r + 3 * a)) / 3,
      k * (x * (2 * x * x + 1) * r - a) - ne * ME * C * C,
    ];
  }
  const TOUCH = 1000; // kg/m³: from about here on atoms are pushed into one another
  /** what a gas at density rho adds to its ideal pressure: [Pa, J/m³] */
  function stiff(rho) {
    if (rho <= TOUCH) return [0, 0];
    const a = cold(rho / (2 * U)),
      b = cold(TOUCH / (2 * U));
    return [a[0] - b[0], Math.max(0, a[1] - (b[1] * rho) / TOUCH)];
  }

  // ---------------------------------------------------------------- mass and size
  const own = (p) => p.type === "ball" && p.own;
  const density = (p) => p.props.m / volume(p.props.R);
  const isGas = (p) => p.mat && STUFF[p.mat].kind === "gas";
  {
    const B = E.PARTS.ball.props;
    B.m.min = 1e-12;
    B.R.min = PLANCK;
    const plain = weigh;
    weigh = function (p) {
      if (!own(p)) return plain(p);
      if (!p.shell || !isGas(p)) return;
      // a closed shell takes as much gas as its mass asks for
      const { i } = Blasts.holds(p),
        wall = STUFF[p.shell.mat].rho * (volume(p.props.R) - volume(i));
      p.shell.P = Math.max(
        0.01,
        (p.props.m - wall) / (STUFF[p.mat].rho * volume(i))
      );
      if (p.shell.P === 0.01)
        p.props.m = wall + 0.01 * STUFF[p.mat].rho * volume(i);
    };
  }
  /** a number typed in the panel: true when it was dealt with here */
  function set(p, key, v) {
    if (p.type !== "ball" || (key !== "m" && key !== "R")) return false;
    if (key === "m" && p.mat && !p.own) {
      p.own = true;
      toast(
        "Its mass and its size are now each on their own. “made of” puts them back together."
      );
    }
    p.props[key] = v;
    if (p.shell) p.shell.t = Math.min(p.shell.t, 900 * p.props.R);
    const asked = p.props.m;
    if (p.mat) weigh(p);
    if (p.own && p.shell && p.props.m > asked * 1.0001)
      toast(
        `The ${STUFF[p.shell.mat].name.toLowerCase()} alone weighs ${kgs(p.props.m)}. For less, make its wall thinner.`
      );
    return true;
  }
  const say = (x, d = 3) => {
    if (!Number.isFinite(x)) return "no end";
    if (x && (Math.abs(x) >= 1e5 || Math.abs(x) < 1e-3)) {
      const [a, b] = x.toExponential(d - 1).split("e");
      return `${+a}×10${[...String(+b)].map((c) => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]).join("")}`;
    }
    return String(+x.toPrecision(d));
  };
  const long = (s) =>
    s > 2 * YEAR
      ? `${say(s / YEAR)} years`
      : s > 172800
        ? `${say(s / 86400)} days`
        : `${say(s)} s`;
  const kgs = (M) => `${say(M)} kg`;

  const inside = (p) =>
    p.type === "ball" &&
    p.props.m > SMALLEST &&
    p.props.R <= (9 / 8) * rs(p.props.m);

  // ---------------------------------------------------------------- a hole on the page
  let hole = null, // {x, y, vx, vy, M, M0, t, bits, lapse, flash}
    told = "";
  const o = { sky: true, light: false };
  const reach = () =>
    Math.max(view[1] - view[0], view[3] - view[2], 1e-3) * 0.75;
  /** how long something at rest at r takes to fall to it */
  const fallTime = (M, r) => ((Math.PI / 2) * r ** 1.5) / Math.sqrt(2 * G * M);

  /** all that is on the page, in pieces that fall by themselves */
  function pieces2() {
    const out = [],
      add = (x, y, r, col, m) =>
        out.push({ x, y, r, col, m, x0: x, y0: y, t: 0 });
    const fill = (test, box, n, col, m) => {
      const s = Math.sqrt(((box[1] - box[0]) * (box[3] - box[2])) / n) || 1e-3,
        l = [];
      for (let x = box[0] + s / 2; x < box[1]; x += s)
        for (let y = box[2] + s / 2; y < box[3]; y += s)
          if (test(x, y)) l.push([x, y]);
      for (const [x, y] of l) add(x, y, s * 0.55, col, m / l.length);
    };
    for (const b of solids()) {
      const col = STUFF[b.mat]?.tint ?? "#8a8a8a",
        m = byId(b.id)?.props.m ?? byId(b.id)?.props.M ?? 1;
      if (b.r)
        fill(
          (x, y) => Math.hypot(x - b.x, y - b.y) < b.r,
          [b.x - b.r, b.x + b.r, b.y - b.r, b.y + b.r],
          26,
          col,
          m
        );
      else if (b.box)
        fill(
          () => true,
          [b.x - b.box[0], b.x + b.box[0], b.y - b.box[1], b.y + b.box[1]],
          40,
          "#bdbdbd",
          m
        );
    }
    for (const p of parts)
      if (isBob(p)) {
        const a = mountOf(p),
          b = posOf(p.id);
        for (let i = 1; i < 12; i++)
          add(
            a[0] + ((b[0] - a[0]) * i) / 12,
            a[1] + ((b[1] - a[1]) * i) / 12,
            0.03,
            "#1a1a1a",
            (p.props.mr ?? 0) / 11
          );
      } else if (p.type === "anchor")
        add(p.props.x, p.props.y, 0.08, "#4a5568", 0);
    for (const c of ckt.comps)
      add(c.x, c.y, 0.12 * Math.max(1, ckt.u), "#4a5568", 0);
    for (const d of debris.list)
      add(d.x, d.y, d.r, STUFF[d.mat]?.tint ?? "#888", d.m);
    const Y = groundY();
    if (Y !== undefined)
      fill(
        () => true,
        [view[0], view[1], Math.max(Y - 1.6, view[2]), Y],
        420,
        "#a89f91",
        // a slab as deep as it is wide on the page
        2400 * (view[1] - view[0]) * Math.min(1.6, Y - view[2] || 1) * 1
      );
    return out;
  }
  let lost = null; // the circuit, until Reset
  function clearPage() {
    parts.forEach((p, i) => debris.gone.push({ p, i }));
    parts = [];
    debris.list = [];
    if (ckt.comps.length) {
      lost = { comps: ckt.comps, wires: ckt.wires };
      ckt.comps = [];
      ckt.wires = [];
      resetCircuit();
    }
    selected = null;
    rebuild();
    E0 = Win = Wloss = 0;
    renderPanel();
  }

  function collapse(p) {
    const at = [...posOf(p.id)],
      v = kinematics(p.id).v.map((k) => k(q, w, Z, P.p)),
      M = p.props.m;
    saveState();
    Blasts.gone(p);
    hole = {
      x: at[0],
      y: at[1],
      vx: v[0],
      vy: v[1],
      M,
      M0: M,
      t: 0,
      bits: null,
      lapse: false,
      flash: null,
      left: life(M),
      seen: performance.now(),
    };
    const R = rs(M);
    told =
      hole.left < 1
        ? `A black hole of ${kgs(M)}, ${say(2 * R)} m across. It is so hot that it boils away in ${long(hole.left)}.`
        : `A black hole of ${kgs(M)}: ${say(2 * R)} m across. The fall gave no blast: nothing gets out, and a round collapse makes no waves.`;
    toast(told);
    // one that is wider than the page is looked at from further off
    if (R > 0.25 * reach()) {
      const s = 4.2 * R;
      hole.view = [...view];
      Chips.glide([at[0] - s, at[0] + s, at[1] - s, at[1] + s], 1.6);
    }
    selected = null;
    renderPanel();
  }

  /** all the energy of an instant, going out from a point */
  function flash(at, E, speed, words, far = 600) {
    hole = null;
    burst = { x: at[0], y: at[1], E, r: 0, v: speed, far, t: 0 };
    // what a kilogram takes at r, J: spread over a sphere, and stopped in `far` kg/m²
    burst.dose = (r) => E / (4 * Math.PI * Math.max(r, 1e-3) ** 2 * far);
    burst.plasma = Math.sqrt(E / (4 * Math.PI * far * 1e7));
    told = words;
    toast(words);
  }
  let burst = null;
  const tnt = (E) => {
    const t = E / 4.184e9;
    return t < 1000
      ? `${say(t)} tonnes of TNT`
      : t < 1e6
        ? `${say(t / 1000)} kilotonnes of TNT`
        : `${say(t / 1e6)} megatonnes of TNT`;
  };
  function end() {
    // what it still had when its last second (or its whole life) began
    const M = hole.run?.M ?? hole.last ?? hole.M,
      E = M * C * C,
      seen = E * (1 - unseen(1)),
      at = [hole.x, hole.y];
    flash(
      at,
      seen,
      C,
      `It is gone: the last ${kgs(M)} came out as ${say(E)} J, as much as ${tnt(E)}: E = Mc².`
    );
  }

  // ---------------------------------------------------------------- time
  /** the page's own machine can go on while a small hole is about */
  const mild = () => hole && !hole.lapse && !hole.bits && hole.left > 1;
  const wild = () =>
    !!burst || (hole && (!mild() || fallTime(hole.M, reach()) < 0.3));

  const heavy = () => [
    ...(hole ? [hole] : []),
    ...parts
      .filter((p) => p.type === "ball" && p.props.m >= 1e7)
      .map((p) => {
        const [x, y] = posOf(p.id);
        return { x, y, M: p.props.m, id: p.id, R: p.props.R };
      }),
  ];
  /** slower, when something swings round a heavy thing faster than a frame can follow */
  function pace() {
    if (!hole && !parts.some((p) => p.type === "ball" && p.props.m >= 1e7))
      return 1;
    let top = 0;
    const B = sys.coords.length ? solids() : [];
    for (const h of heavy())
      for (const b of B)
        if (b.id !== h.id) {
          const r = Math.max(
            (h.R ?? 0) + (b.r ?? 0),
            Math.hypot(b.x - h.x, b.y - h.y),
            0.05
          );
          top = Math.max(top, (G * h.M) / r ** 3);
        }
    return Math.min(1, 6 / Math.sqrt(top || 1e-9));
  }
  /** the pull of holes and of very heavy balls on the rest */
  function pull(dt) {
    const H = heavy();
    if (!H.length) return;
    if (sys.coords.length) {
      const B = solids(),
        J = new Float64Array(sys.coords.length),
        before = energyNow();
      let any = false;
      for (const b of B) {
        const own = byId(b.id),
          m = own?.props.m ?? own?.props.M ?? 0;
        for (const h of H) {
          if (h.id === b.id || !m) continue;
          const dx = h.x - b.x,
            dy = h.y - b.y,
            r = Math.max(Math.hypot(dx, dy), (h.R ?? 0) + (b.r ?? 0), 0.05),
            F = (G * h.M * m) / r ** 3;
          pushOn(b.id, F * dx, F * dy, dt).forEach((x, k) => (J[k] += x));
          any = true;
          if (h === hole) {
            hole.vx -= ((F * dx) / h.M) * dt;
            hole.vy -= ((F * dy) / h.M) * dt;
          }
        }
      }
      if (any) {
        blow(J);
        Win += energyNow() - before;
      }
    }
    for (const d of debris.list)
      for (const h of H) {
        const dx = h.x - d.x,
          dy = h.y - d.y,
          r = Math.max(Math.hypot(dx, dy), (h.R ?? 0) + d.r, 0.05),
          a = (G * h.M) / r ** 3;
        d.vx += a * dx * dt;
        d.vy += a * dy * dt;
      }
  }
  const air = () => (parts.length || ckt.comps.length ? Room.still() : null);
  const sky = () => air()?.T ?? (o.sky ? 2.7255 : 0);
  /** its mass, dt further on */
  function age(dt) {
    const h = hole;
    let left = dt;
    for (let k = 0; k < 4000 && left > 0 && h.M > SMALLEST; k++) {
      const grow = absorbs(h.M, sky()) + feeds(h.M, air()),
        rate = grow - loss(h.M),
        s = Math.min(left, (0.01 * h.M) / Math.abs(rate || 1e-300));
      // the last second's worth is the blast
      if (h.last === undefined && h.M0 > 1e6 && life(h.M) < 1) h.last = h.M;
      h.M += rate * s;
      left -= s;
      h.t += s;
    }
    h.t += Math.max(0, left);
    if (!(h.M > SMALLEST)) {
      end();
      return;
    }
    if (h.left > 1) h.left = life(h.M);
  }
  /** beside the machine's own step */
  function step(dt) {
    pull(dt);
    if (!mild()) return;
    hole.vy -= g * dt;
    if (!hole.held) {
      hole.x += hole.vx * dt;
      hole.y += hole.vy * dt;
      const Y = groundY();
      if (Y !== undefined && hole.y < Y && !hole.through) {
        hole.through = true;
        toast(
          "It falls straight through the ground: it is far smaller than an atom's nucleus is wide, or far heavier than anything can hold."
        );
      }
    } else hole.vx = hole.vy = 0;
    age(dt);
  }
  /** a frame of our own: true when the machine has to wait */
  function takes(real) {
    if (!hole && !burst) {
      const p = parts.find(inside);
      if (p) collapse(p);
    }
    if (!wild()) return false;
    if (burst) return outward(real);
    const h = hole,
      L = reach();
    // 1. the page falls in
    if (!h.bits && fallTime(h.M, L) < 0.3) {
      h.bits = pieces2();
      for (const b of h.bits) {
        b.r0 = Math.max(1e-9, Math.hypot(b.x - h.x, b.y - h.y));
        b.at = b.r0;
      }
      h.span = Math.min(...[fallTime(h.M, L)]) + (4 * rs(h.M)) / C;
      h.ff = 0;
      clearPage();
    }
    if (h.bits?.length) {
      const dt = (h.span * real) / 3.5;
      h.ff += dt;
      h.t += dt;
      const S = rs(h.M);
      for (const b of h.bits) {
        let left = dt;
        for (let k = 0; k < 60 && left > 0; k++) {
          const near = b.r0 - b.at < 1e-3 * b.r0,
            a = (G * h.M) / b.r0 ** 2;
          if (b.r0 <= S * 1.0001) {
            b.at = 0;
            break;
          }
          if (near) {
            // the start, from rest
            const t = Math.sqrt((2 * 1.0001e-3 * b.r0) / a),
              s = Math.min(left, t);
            b.t += s;
            b.at = b.r0 - 0.5 * a * b.t ** 2;
            left -= s;
          } else {
            const x = S / b.at,
              v =
                C *
                (1 - x) *
                Math.sqrt(Math.max(0, (x - S / b.r0) / (1 - S / b.r0))),
              s = Math.min(
                left,
                (0.04 * Math.max(b.at - S, 1e-3 * S + 1e-12)) / (v || 1)
              );
            b.at -= v * s;
            left -= s;
          }
        }
        // light from it reddens and fades as √(1 − r_s/r)
        b.dim = Math.sqrt(Math.max(0, 1 - S / Math.max(b.at, S)));
        const k = b.at / b.r0;
        b.x = h.x + (b.x0 - h.x) * k;
        b.y = h.y + (b.y0 - h.y) * k;
      }
      const n = h.bits.length;
      h.bits = h.bits.filter((b) => {
        if (b.at > Math.max(1.02 * S, 0.004 * L)) return true;
        h.M += b.m;
        return false;
      });
      if (n && !h.bits.length)
        toast(
          `All of it fell in, in ${long(h.ff)}. ${heatGeV(h.M) * 1.16e13 < 2.7255 ? "The hole is colder than the sky, so it grows." : ""}`
        );
      return true;
    }
    // 2. it boils away: seen at the pace that suits it
    if (h.left <= 1) {
      // all its life within a few seconds, each as long a share of it as the one before
      h.run ??= { at: 0, T: h.left, M: h.M };
      h.run.at = Math.min(1, h.run.at + real / 4);
      h.M = h.run.M * Math.cbrt(1 - h.run.at);
      h.t = h.run.T * h.run.at;
      if (h.run.at >= 1) end();
      return true;
    }
    if (h.lapse) {
      // it loses the same share of its mass each second we watch
      const share = Math.log(h.M0 / 1e5) / 22,
        rate = Math.abs(absorbs(h.M, sky()) - loss(h.M));
      age((share * real * h.M) / rate);
      return true;
    }
    // nothing is left to move: by the clock on the wall
    age(real);
    return true;
  }
  function outward(real) {
    const B = burst,
      L = reach();
    B.t += real;
    // the front crosses the page in two seconds of ours
    B.r = Math.min(3 * L, B.r + (L * real) / 1.2);
    B.clock = B.r / B.v;
    if (!B.done && B.r > 2 * L) {
      B.done = true;
      const near = B.plasma > 0.7 * L;
      if (near && (parts.length || ckt.comps.length)) clearPage();
      else
        for (const p of [...parts]) {
          const at = posOf(p.id);
          if (
            at &&
            Math.hypot(at[0] - B.x, at[1] - B.y) < B.plasma &&
            parts.includes(p)
          )
            Blasts.gone(p);
        }
      const y = B.E / 4.184e12,
        wide =
          y > 1e-3 && y < 1e9
            ? ` Windows would break out to ${say(2.2 * Math.cbrt(y), 2)} km.`
            : "";
      toast(
        `${near ? "Nothing on the page is left" : "What stands close by is gone"}: 3 m away each kilogram took ${say(B.dose(3))} J, and 10⁷ J turn anything to plasma.${wide}`
      );
    }
    if (B.t > 4.5) burst = null;
    return true;
  }

  // ---------------------------------------------------------------- how it looks
  function draw(m) {
    const c = octx;
    if (burst) {
      const [x, y] = m.px(burst.x, burst.y),
        r = Math.max(1, burst.r * m.scale),
        a = Math.max(0, 1 - Math.max(0, burst.t - 2.6) / 1.9),
        k = c.createRadialGradient(x, y, 0, x, y, r);
      k.addColorStop(0, Look.own(`rgba(255,255,255,${a})`));
      k.addColorStop(0.7, Look.own(`rgba(255,248,214,${0.97 * a})`));
      k.addColorStop(0.95, Look.own(`rgba(255,196,84,${0.85 * a})`));
      k.addColorStop(1, Look.own("rgba(240,110,30,0)"));
      c.save();
      c.fillStyle = k;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
      c.restore();
      return;
    }
    // a ball that is already inside its own horizon
    if (!hole) {
      for (const p of parts)
        if (inside(p)) {
          const [x, y] = m.px(...posOf(p.id));
          c.save();
          c.setLineDash([4, 4]);
          c.strokeStyle = "#1a202c";
          c.lineWidth = 1.6;
          c.beginPath();
          c.arc(
            x,
            y,
            Math.max(9, Math.min(4000, rs(p.props.m) * m.scale)),
            0,
            7
          );
          c.stroke();
          c.restore();
          note(c, x, y - 16, "no pressure can hold this up: press Play");
        }
      return;
    }
    const h = hole,
      S = rs(h.M),
      [x, y] = m.px(h.x, h.y),
      R = S * m.scale;
    c.save();
    for (const b of h.bits ?? []) {
      const [px, py] = m.px(b.x, b.y),
        k = Math.max(0.12, Math.min(1, b.at / b.r0)),
        s = Math.max(1, b.r * m.scale);
      c.globalAlpha = b.dim ?? 1;
      c.fillStyle = Look.own(b.col);
      // drawn out along the way it falls, and squeezed across it
      c.save();
      c.translate(px, py);
      c.rotate(Math.atan2(y - py, x - px));
      c.beginPath();
      c.ellipse(0, 0, s / Math.sqrt(k), s * Math.sqrt(k), 0, 0, 7);
      c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
    const hot = Math.min(
      1,
      Math.max(0, (Math.log10(loss(h.M) * C * C) - 2) / 24)
    );
    if (hot > 0 || R < 3) {
      // what it gives off, brighter as it shrinks
      const g2 = 10 + 90 * hot,
        k = c.createRadialGradient(x, y, 0, x, y, g2);
      k.addColorStop(0, Look.own(`rgba(255,255,255,${0.25 + 0.75 * hot})`));
      k.addColorStop(0.25, Look.own(`rgba(150,190,255,${0.15 + 0.7 * hot})`));
      k.addColorStop(1, Look.own("rgba(120,160,255,0)"));
      c.fillStyle = k;
      c.beginPath();
      c.arc(x, y, g2, 0, 7);
      c.fill();
    }
    if (R > 1.2) {
      // light that comes nearer than 2.6 r_s does not get away: that is the dark one sees
      const see = 2.598 * R,
        k = c.createRadialGradient(x, y, R, x, y, see * 1.25);
      k.addColorStop(0, Look.own("rgba(10,12,18,1)"));
      k.addColorStop(0.72, Look.own("rgba(10,12,18,.93)"));
      k.addColorStop(0.8, Look.own("rgba(255,190,110,.75)"));
      k.addColorStop(1, Look.own("rgba(255,190,110,0)"));
      c.fillStyle = k;
      c.beginPath();
      c.arc(x, y, see * 1.25, 0, 7);
      c.fill();
    }
    c.fillStyle = Look.own("#05070c");
    c.beginPath();
    c.arc(x, y, Math.max(3, R), 0, 7);
    c.fill();
    if (o.light && R > 3) rays(c, x, y, R);
    c.restore();
    note(
      c,
      x,
      y - Math.min(calcHost.clientHeight * 0.3, Math.max(14, 2.9 * R + 10)),
      R > 3
        ? `black hole, ${kgs(h.M)}`
        : `black hole, ${kgs(h.M)}: drawn larger, it is ${say(2 * S)} m across`
    );
  }
  let bent = null; // the rays, once: they are the same for every hole, in its own radius
  /** light from the left going past, and the two rings that matter */
  function rays(c, x, y, R) {
    bent ??= Array.from({ length: 25 }, (_, i) =>
      E.Matter.lightPast((i - 12) / 2 || 1e-6)
    );
    c.lineWidth = 1.5;
    for (const { way, turn } of bent) {
      c.strokeStyle = Look.own(turn === null ? "#c2513a" : "#d9921f");
      c.beginPath();
      let on = false;
      for (const [a, b] of way) {
        if (Math.hypot(a, b) > 60) continue;
        c[on ? "lineTo" : "moveTo"](x + a * R, y - b * R);
        on = true;
      }
      c.stroke();
    }
    c.lineWidth = 1.2;
    for (const [r, s] of [
      [1.5, "light can circle here"],
      [3, "last steady orbit"],
    ]) {
      c.strokeStyle = Look.own("#6f9fe0");
      c.setLineDash([5, 5]);
      c.beginPath();
      c.arc(x, y, r * R, 0, 7);
      c.stroke();
      c.setLineDash([]);
      if (R > 25) note(c, x, y + r * R + 15, s);
    }
  }
  function note(c, x, y, s) {
    if (!layers.labels) return;
    c.save();
    c.font = "600 13px system-ui";
    c.textAlign = "center";
    c.lineWidth = 4;
    c.strokeStyle = "rgba(255,255,255,.9)";
    c.strokeText(s, x, y);
    c.fillStyle = "#1a202c";
    c.fillText(s, x, y);
    c.restore();
  }

  // ---------------------------------------------------------------- the numbers
  function lines() {
    if (burst)
      return [
        `blast    ${say(burst.E)} J`,
        `after    ${long(burst.clock ?? 0)}`,
      ];
    const h = hole;
    if (!h) return [];
    return [
      `hole     ${kgs(h.M)}`,
      `horizon  ${say(rs(h.M))} m`,
      `heat     ${say(heatGeV(h.M) * 1.16045e13)} K`,
      `gives    ${say(loss(h.M) * C * C)} W`,
      `takes    ${say((absorbs(h.M, sky()) + feeds(h.M, air())) * C * C)} W`,
      `left     ${long(life(h.M))}`,
      `since    ${long(h.t)}`,
    ];
  }
  /** the panel, while there is a hole */
  function panel(host) {
    if (!hole) return;
    const s = document.createElement("section");
    s.innerHTML = "<h2>Black hole</h2>";
    const p = (t) =>
      s.append(
        Object.assign(document.createElement("p"), {
          className: "note",
          textContent: t,
        })
      );
    p(told);
    const line = document.createElement("div");
    line.className = "row";
    const go = document.createElement("button");
    go.textContent = hole.lapse
      ? "By the clock on the wall"
      : "Watch it to its end";
    go.onclick = () => {
      hole.lapse = !hole.lapse;
      if (hole.lapse && !hole.bits) {
        hole.bits = [];
        if (parts.length || ckt.comps.length) clearPage();
      }
      if (hole.lapse && sky() > 0 && absorbs(hole.M, sky()) > loss(hole.M)) {
        o.sky = false;
        toast(
          "Under the real sky it grows, for it is the colder of the two. The sky is now dark, so that it can boil away."
        );
      }
      if (!playing) document.getElementById("play").click();
      renderPanel();
    };
    line.append(go);
    const box = (label, on, f2) => {
      const l = document.createElement("label"),
        b = Object.assign(document.createElement("input"), {
          type: "checkbox",
          checked: on,
        });
      l.className = "inline";
      b.onchange = () => f2(b.checked);
      l.append(b, " " + label + " ");
      line.append(l);
    };
    box("held in place", !!hole.held, (v) => (hole.held = v));
    box("lit by the sky, 2.7 K", o.sky, (v) => (o.sky = v));
    box("light going past it", o.light, (v) => {
      o.light = v;
      renderPanel();
    });
    s.append(line);
    if (o.light)
      p(
        rs(hole.M) * mapper().scale > 3
          ? "Light comes from the left. Aimed nearer to the middle than 2.6 rₛ it falls in (red). A clock standing at the inner ring runs at 58% of a far one; a clock going round on the outer ring, at 71%. Inside that ring no orbit is steady."
          : "It is too small on this page for its light to be seen bending: zoom in on it."
      );
    for (const [t, tex] of [
      ...(o.light
        ? [
            [
              "How light bends, with u = 1/r and φ the angle round the middle:",
              String.raw`\frac{d^{2}u}{d\varphi^{2}}=-u+\frac{3}{2}r_{s}u^{2}`,
            ],
            [
              "How fast a clock standing at r runs:",
              String.raw`\frac{d\tau}{dt}=\sqrt{1-\frac{r_{s}}{r}}`,
            ],
          ]
        : []),
      ["Its horizon:", String.raw`r_{s}=\frac{2GM}{c^{2}}`],
      ["How hot it is:", String.raw`T=\frac{\hbar c^{3}}{8\pi GMk_{B}}`],
      [
        "What it loses. f counts the kinds of particle that it is hot enough to make; they are 1.02 while only light, neutrinos and gravitons come out, and about 15 when all do:",
        String.raw`\frac{dM}{dt}=-5.34\cdot10^{16}\,\frac{f\left(M\right)}{M^{2}}\ \frac{\mathrm{kg}}{\mathrm{s}}`,
      ],
      [
        "What it takes in from round it:",
        String.raw`\frac{dM}{dt}=\frac{27\pi G^{2}M^{2}\sigma T_{0}^{4}}{c^{6}}`,
      ],
      [
        "Falling in from rest at r₀, by the clock of someone far off:",
        String.raw`\frac{dr}{dt}=-c\left(1-\frac{r_{s}}{r}\right)\sqrt{\frac{\frac{r_{s}}{r}-\frac{r_{s}}{r_{0}}}{1-\frac{r_{s}}{r_{0}}}}`,
      ],
    ]) {
      p(t);
      s.append(eqBox(tex));
    }
    host.prepend(s);
  }
  {
    const old = renderPanel;
    renderPanel = function (...a) {
      const r = old(...a);
      panel(document.getElementById("panel"));
      return r;
    };
    // mass and size in a ball's own section
    const before = matterControls;
    matterControls = function (p, section) {
      before(p, section);
      if (p.type !== "ball") return;
      const line = document.createElement("div");
      line.className = "row";
      if (p.mat) {
        const s = document.createElement("select");
        s.append(
          new Option("go together: its own density", "", false, !p.own),
          new Option("are each on their own", "own", false, !!p.own)
        );
        s.onchange = () => {
          p.own = !!s.value || undefined;
          if (!p.own && p.shell) p.shell.P = Math.min(p.shell.P, 2);
          weigh(p);
          edited();
        };
        line.append("mass and size ", s);
      }
      section.append(line);
      const add = (t) =>
          section.append(
            Object.assign(document.createElement("p"), {
              className: "note",
              textContent: t,
            })
          ),
        d = density(p),
        S = rs(p.props.m);
      add(
        `Density ${say(d)} kg/m³${p.mat && p.own ? `, ${say(d / STUFF[p.mat].rho)} times ${STUFF[p.mat].name.toLowerCase()}'s own` : ""}. As a black hole it would be ${say(2 * S)} m across.`
      );
      if (inside(p))
        add(
          "It is smaller than 9/8 of that: nothing can hold it up. When time runs it falls in at once."
        );
      else if (p.own && p.mat && !p.shell && d > 1.2 * STUFF[p.mat].rho) {
        const [P] = stiff(d);
        add(
          `Such squeezed matter does not stay so by itself: the page holds it for you${P > 1e9 ? `, against about ${say(P / 1e9)} GPa` : ""}. Put it in a shell to see it let go.`
        );
      }
    };
    const start = document.getElementById("reset").onclick;
    document.getElementById("reset").onclick = () => {
      const h = hole;
      // started again at once, it would only fall in again before one can see it
      if ((h || burst) && playing) document.getElementById("play").click();
      stop();
      start();
      if (h?.view) fitBounds(h.view);
      renderPanel();
    };
  }
  function stop() {
    if (lost) {
      ckt.comps = lost.comps;
      ckt.wires = lost.wires;
      lost = null;
    }
    hole = burst = null;
  }
  return {
    takes,
    step,
    pace,
    draw,
    lines,
    set,
    own,
    stop,
    stiff,
    flash,
    life,
    loss,
    rs,
    f,
    unseen,
    say,
    tnt,
    get hole() {
      return hole;
    },
    get burst() {
      return burst;
    },
    get busy() {
      return !!(hole || burst);
    },
    o,
  };
})();

Object.assign(PRESETS, {
  "Squeezed until it is a black hole"() {
    addPart("ground", { mat: "concrete", props: { y: 0 } });
    const p = addPart("ball", { mat: "He", props: { R: 0.3 } });
    Object.assign(p, { own: true, shell: { mat: "glass", t: 3, P: 2 } });
    p.props.m = 5e26;
    weigh(p);
    state[`${p.id}:x`] = { q: 0, w: 0 };
    state[`${p.id}:y`] = { q: 1.8, w: 0 };
    for (const [x, mat, R] of [
      [-3, "oak", 0.35],
      [-1.7, "glass", 0.2],
      [1.9, "steel", 0.25],
      [3.2, "oak", 0.3],
    ]) {
      const b = addPart("ball", { mat, props: { R } });
      weigh(b);
      state[`${b.id}:x`] = { q: x, w: 0 };
      state[`${b.id}:y`] = { q: R, w: 0 };
    }
    const c = addPart("cart", { props: { y: 3.6 } });
    state[`${c.id}:x`] = { q: -2.4, w: 0 };
    presetNote = {
      title: "Squeezed until it is a black hole",
      html: `A glass ball of helium, 60 cm across, with the mass of 84 Earths in it. Nothing can hold that up. Press Play.
        <ul><li>The page falls in within nanoseconds. The clock is slowed so that you can see it.</li>
        <li><b>Watch it to its end</b> follows it as it boils away, for longer than there have been stars, to the blast.</li>
        <li>Reset, then give the ball a radius of 1e-27 m and then a mass of 1 kg: it is gone in 10⁻¹⁹ s, with 21 megatonnes.</li></ul>`,
    };
    return [-5, 5, -1, 5];
  },
});
{
  const b = document.createElement("button");
  b.textContent = "Squeezed until it is a black hole";
  b.onclick = () => loadPreset(b.textContent);
  [...document.querySelectorAll("#presets details")]
    .find((d) => d.textContent.includes("One sets off the next"))
    ?.append(b);
}
