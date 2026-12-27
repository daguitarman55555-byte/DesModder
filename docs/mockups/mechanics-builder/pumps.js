/*
 * Machines that move heat and air, put together from pieces (Rafael, 2026-12-26: "make a mechanism … so i can
 * suck the heat and another one that can suck the air").
 *
 * A heat pump is a ring of hoses: compressor, coil, narrow valve, coil. The coil after the compressor is
 * hot, the one after the valve is cold; swap two hoses and they change places. What it takes from the cold
 * side comes out on the hot one, with the work of the compressor on top:
 *   Q_hot = Q_cold + W,   Q_cold = η W T_cold / (T_hot − T_cold)
 *
 * An air pump takes air in at one hose and lets it out at the other. A hose end in a closed space empties
 * it; out in the open it is a draught, for the air round it comes back at once.
 *
 * A hot plate, a plasma torch and any substance at all stand on the same shelf.
 */
const Pumps = (() => {
  const { min, max, abs, hypot, exp, PI, sin, cos } = Math;
  const num = (label, unit, def, lo, hi) => ({ label, unit, def, min: lo ?? 0, max: hi }); // prettier-ignore
  const GROUP = "Heat, air and substances";
  /** what goes round in a heat pump: [name, coldest K it still works at, hottest K] */
  const COOLANTS = {
    r134a: ["R-134a (fridges)", 200, 370],
    ammonia: ["Ammonia (ice rinks)", 215, 440],
    co2: ["Carbon dioxide (hot water)", 225, 460],
    nitrogen: ["Nitrogen, as a gas", 66, 600],
    helium: ["Helium, as a gas", 4, 700],
  };
  const TYPES = {
    blob: {
      name: "Any substance",
      pins: [],
      props: {
        w: num("width", "m", 1, 0.05, 20),
        h: num("height", "m", 0.5, 0.05, 20),
        T: num("temperature at the start", "°C", 20, -272.9, 40000),
        pour: num("more of it poured on", "g/s", 0, 0, 1000),
      },
    },
    compr: {
      name: "Compressor",
      pins: [[-2, 0], [2, 0]], // prettier-ignore
      props: { P: num("power of its motor", "kW", 5, 0, 1000) },
    },
    exch: {
      name: "Heat coil",
      pins: [[-3, 0], [3, 0]], // prettier-ignore
      props: { UA: num("heat it passes to the air for each kelvin", "W/K", 80, 0, 1e5) }, // prettier-ignore
    },
    expan: { name: "Narrow valve", pins: [[-1, 0], [1, 0]], props: {} }, // prettier-ignore
    vpump: {
      name: "Air pump",
      pins: [[-2, 0], [2, 0]], // prettier-ignore
      props: {
        S: num("air it moves", "L/s", 1500, 0, 1e5),
        low: num("lowest pressure it reaches", "Pa", 0.1, 1e-6, 101325),
      },
    },
    mouth: { name: "Hose end", pins: [[0, 1]], props: {} },
    hob: {
      name: "Hot or cold plate",
      pins: [],
      props: {
        w: num("width", "steps", 6, 1, 60),
        T: num("kept at", "°C", 150, -270, 3400),
        P: num("most heat it gives or takes", "kW", 20, 0, 1e4),
      },
    },
    torch: {
      name: "Plasma torch",
      pins: [],
      props: {
        P: num("power of its arc", "kW", 60, 0, 1e4),
        kg: num("gas it blows", "g/s", 5, 0.1, 1000),
      },
    },
  };
  for (const [k, t] of Object.entries(TYPES)) {
    Circuit.PARTS[k] = { group: GROUP, ...t };
    Hydro.PARTS[k] = t.pins.length ? { air: "air" } : {};
  }
  const has = (c) => c.type in TYPES,
    box = (c) =>
      ({
        compr: [2, 1.4],
        exch: [3, 1.3],
        expan: [1, 0.7],
        vpump: [2, 1.4],
        mouth: [0.6, 1],
        hob: [c.props.w / 2, 0.5],
        torch: [0.6, 1.3],
        blob: [c.props.w / 2 / ckt.u, c.props.h / 2 / ckt.u],
      })[c.type];
  /** a click on a substance is one on any of its parcels */
  function over(c, [x, y]) {
    let any = false;
    for (const p of Phases.list) {
      if (p.of !== c.id || p.gas) continue;
      any = true;
      if (hypot(p.x - x, p.y - y) < 0.75 * p.d) return true;
    }
    return !any && abs(x - c.x) < c.props.w / 2 && abs(y - c.y) < c.props.h / 2; // prettier-ignore
  }

  // ---------------------------------------------------------------- hoses
  /** which pins a hose joins: "id.k" → the pins with it */
  function joints() {
    const up = new Map(),
      find = (k) => {
        while ((up.get(k) ?? k) !== k) k = up.get(k);
        return k;
      };
    for (const [[a, i], [b, j]] of ckt.wires) {
      const p = find(`${a}.${i}`),
        q = find(`${b}.${j}`);
      up.set(p, p);
      up.set(q, p);
    }
    const nets = new Map();
    for (const c of ckt.comps)
      if (Hydro.PARTS[c.type]?.air)
        TYPES[c.type].pins.forEach((_, k) => {
          const n = find(`${c.id}.${k}`);
          (nets.get(n) ?? nets.set(n, []).get(n)).push([c, k]);
        });
    return (c, k) =>
      (nets.get(find(`${c.id}.${k}`)) ?? []).filter(([o, j]) => o !== c || j !== k); // prettier-ignore
  }
  /** the ring from a compressor's outlet back to its inlet: {hot, cold} or {why} */
  function ring(c, at) {
    const hot = [],
      cold = [],
      seen = new Set([c]);
    let [who, pin] = [c, 1],
      valve = false;
    for (let n = 0; n < 40; n++) {
      const next = at(who, pin);
      if (next.some(([o, k]) => o === c && k === 0))
        return hot.length && cold.length && valve
          ? { hot, cold }
          : { why: !valve ? "it needs a narrow valve in the ring" : hot.length ? "it needs a coil after the valve" : "it needs a coil between the compressor and the valve" }; // prettier-ignore
      const go = next.find(([o]) => !seen.has(o) && ["exch", "expan"].includes(o.type)); // prettier-ignore
      if (!go) break;
      const [o, k] = go;
      seen.add(o);
      if (o.type === "expan") valve = true;
      else (valve ? cold : hot).push(o);
      [who, pin] = [o, 1 - k];
    }
    return { why: "join it in a ring: compressor, coil, narrow valve, coil, and back" }; // prettier-ignore
  }
  const T0 = (c) => (c.S.T ??= Vacuum.temp(c.x, c.y)),
    CAP = 700; // J/K of a coil and what is in it

  // ---------------------------------------------------------------- running
  let sinks = []; // [x, y, m³/s let in (+) or taken out (−)]
  const mouthAt = (c) => {
    const [x, y] = pinAt(c, 0);
    return [2 * c.x - x, 2 * c.y - y]; // it opens on the other side from its hose
  };
  function step(dt) {
    sinks = [];
    Phases.stoves.length = 0;
    if (ckt.path.length || !ckt.comps.some(has)) return;
    const at = joints(),
      u = ckt.u;
    for (const H of Vacuum.all()) if (H.run) H.run.pump = null;
    for (const c of ckt.comps)
      if (has(c)) {
        c.S ??= {};
        c.S.Q = 0;
      }
    for (const c of ckt.comps) {
      if (c.type === "compr") pumpHeat(c, at, dt);
      if (c.type === "vpump") pumpAir(c, at, dt);
      if (c.type === "torch") blow(c, dt);
    }
    for (const c of ckt.comps) {
      if (c.type === "exch") coil(c, dt);
      if (c.type === "hob") {
        // it is kept at its temperature, and gives no more than its power
        const S = c.S;
        S.T = c.props.T + 273.15;
        S.W = (S.W ?? 0) * exp(-dt / 0.4);
        const Ta = Vacuum.temp(c.x, c.y + 0.1),
          // where something lies on it, it does not warm the air
          bare = 1 - Phases.covers(c.x, c.y + 0.06, (c.props.w * u) / 2),
          q = 12 * bare * (c.props.w * u) * (S.T - Ta);
        Phases.give(Phases.homeAt(c.x, c.y + 0.1), c.x, c.y + 0.12, max(-c.props.P * 1000, min(c.props.P * 1000, q)) * dt); // prettier-ignore
        Phases.stoves.push({ x: c.x, y: c.y + 0.06, w: (c.props.w * u) / 2, h: 0.03, T: S.T, quick: 5, most: (c.props.P * 1000) / max(4, (c.props.w * u) / 0.06), take: (J) => (S.W += J / 0.4) }); // prettier-ignore
      }
    }
  }
  function pumpHeat(c, at, dt) {
    const S = c.S,
      R = ring(c, at);
    S.why = R.why;
    S.ring = R.why ? null : R;
    S.on = !R.why && c.props.P > 0;
    S.ang = (S.ang ?? 0) + (S.on ? dt * 14 : 0);
    if (!S.on) return (S.W = S.Qc = 0);
    const mean = (l) => l.reduce((s, o) => s + T0(o), 0) / l.length,
      Th = mean(R.hot),
      Tc = mean(R.cold),
      [, low, high] = COOLANTS[c.props.cool] ?? COOLANTS.r134a;
    // near the hottest its coolant bears, the motor is throttled
    const W = c.props.P * 1000 * max(0, min(1, (high - Th) / 15)),
      cop = min(6, (0.45 * Tc) / max(2, Th - Tc)),
      Q = W * cop * max(0, min(1, (Tc - low) / max(3, 0.08 * low)));
    S.W = W;
    S.Qc = Q;
    S.Th = Th;
    S.Tc = Tc;
    S.Q = W > 0 ? 4e-4 : 0;
    for (const o of R.cold) (o.S.J = (o.S.J ?? 0) - (Q * dt) / R.cold.length), (o.S.side = -1), (o.S.Q = S.Q); // prettier-ignore
    for (const o of R.hot) (o.S.J = (o.S.J ?? 0) + ((Q + W) * dt) / R.hot.length), (o.S.side = 1), (o.S.Q = S.Q); // prettier-ignore
  }
  function coil(c, dt) {
    const S = c.S,
      H = Phases.homeAt(c.x, c.y),
      [w, h] = (c.r ?? 0) % 2 ? [1.1, 2.4] : [2.4, 1.1],
      u = ckt.u;
    T0(c);
    S.T = max(2, S.T + (S.J ?? 0) / CAP);
    S.J = 0;
    // a fan blows the air through it, at three heights of it
    const thin = min(1, Phases.pressAt(H) / 2e4),
      Ta = Vacuum.temp(c.x, c.y),
      q = CAP * (S.T - Ta) * -Math.expm1((-dt * c.props.UA * thin) / CAP);
    S.T -= q / CAP;
    for (const k of [-0.6, 0, 0.6]) Phases.give(H, c.x + k * w * u, c.y, q / 3);
    if (H?.run) (H.run.pump ??= {}).cold = true;
    Phases.stoves.push({ x: c.x, y: c.y, w: w * u, h: h * u, T: S.T, quick: 4, take: (J) => (S.T -= J / CAP) }); // prettier-ignore
    // the damp in the room's air freezes onto it, and drips off again when it thaws
    const damp = !H && Room.oxygen() && Room.press() > 5e4;
    S.frost ??= 0;
    if (S.T < 271 && damp)
      S.frost = min(1, S.frost + dt * 0.03 * min(1, (271 - S.T) / 40)); // prettier-ignore
    else if (S.T > 274 && S.frost > 0) {
      const was = S.frost;
      S.frost = max(0, S.frost - dt * 0.12);
      S.drip = (S.drip ?? 0) + was - S.frost;
      if (S.drip > 0.1) {
        S.drip -= 0.1;
        S.T -= (3e-3 * 3.3e5) / CAP;
        const p = Phases.vapour("water", 3e-3, c.x + (Math.random() - 0.5) * 2 * w * u, c.y - h * u, PhaseCore.energy("water", 275, 101325), 101325, { m0: 6e-3 }); // prettier-ignore
        if (p) p.gas = false;
      }
    }
  }
  function pumpAir(c, at, dt) {
    const S = c.S,
      ends = (pin) => at(c, pin).filter(([o]) => o.type === "mouth").map(([o]) => o), // prettier-ignore
      from = ends(0),
      to = ends(1),
      Sp = c.props.S * 1e-3;
    S.on = Sp > 0;
    S.why = from.length ? null : "put a hose end on its left pin";
    S.ang = (S.ang ?? 0) + (S.on ? dt * 11 : 0);
    if (!Sp) return;
    S.Q = 6e-4;
    let gone = 0; // m³/s of the room's air that comes out
    const took = {};
    const mouths = from.length ? from.map((o) => [o, ...mouthAt(o)]) : [[c, ...pinAt(c, 0)]]; // prettier-ignore
    for (const [o, x, y] of mouths) {
      const s = Sp / mouths.length;
      if (o !== c) o.S.Q = -S.Q;
      let H = Phases.homeAt(x, y);
      if (!H && Spaces.round(x, y)) {
        // a box that nobody has looked at yet: from now on it has air of its own
        const [X, Y] = Spaces.middle(Spaces.round(x, y)) ?? [x, y];
        const room = addComp("vacuum", X, Y, { P: 101325, free: true });
        room.by = c.id;
        H = Phases.homeAt(x, y);
      }
      if (H) {
        if (!H.run) continue; // from the next step on
        const P = H.run.pump ?? {};
        H.run.pump = { ...P, S: (P.S ?? 0) + s, low: c.props.low };
        S.P = H.run.P ?? 101325;
        gone += s * min(1, S.P / max(1, Room.press()));
        for (const [k, t] of Object.entries(Phases.draw1(H.c, 1 - exp((-dt * s) / Vacuum.volume(H.c))))) put(took, k, t); // prettier-ignore
      } else {
        S.P = Room.press();
        sinks.push([x, y, -s]);
        gone += s;
        for (const p of Phases.list)
          if (p.gas && hypot(p.x - x, p.y - y) < 0.2) {
            put(took, p.k, { kg: p.m, J: p.m * p.h });
            p.dead = true;
          }
      }
    }
    const outs = to.length ? to.map((o) => [o, ...mouthAt(o)]) : [[c, ...pinAt(c, 1)]]; // prettier-ignore
    for (const [o, x, y] of outs) {
      if (o !== c) o.S.Q = S.Q;
      sinks.push([x, y, gone / outs.length]);
    }
    // the vapour it took comes out as well
    S.held ??= {};
    for (const k in took) put(S.held, k, took[k]);
    for (const [k, t] of Object.entries(S.held)) {
      if (t.kg < 8e-4) continue;
      const [o, x, y] = outs[(Math.random() * outs.length) | 0],
        [a, b] = o === c ? [1, 0] : aim(o);
      Phases.vapour(k, t.kg, x + 0.08 * a, y + 0.08 * b, t.J / t.kg, Room.press(), { vx: 1.6 * a, vy: 1.6 * b }); // prettier-ignore
      delete S.held[k];
    }
  }
  const put = (all, k, t) => {
    const a = (all[k] ??= { kg: 0, J: 0 });
    a.kg += t.kg;
    a.J += t.J;
  };
  /** which way a hose end or a torch looks */
  const aim = (c) => {
    const [a, b] = TURN[(c.r ?? 0) % 4];
    return c.type === "torch" ? [-b, a] : [b, -a];
  };
  function blow(c, dt) {
    const S = c.S,
      p = c.props,
      k = p.of ?? "argon",
      kg = p.kg * 1e-3;
    if (!(p.P > 0)) return;
    S.owe = (S.owe ?? 0) + kg * dt;
    const bit = max(1.2e-4, kg / 45),
      [i, j] = aim(c),
      P = Phases.pressAt(null),
      h = PhaseCore.energy(k, 293, P) + (p.P * 1000) / kg;
    S.T = PhaseCore.state(k, h, P).T;
    while (S.owe > bit) {
      S.owe -= bit;
      Phases.vapour(k, bit, c.x + 1.35 * ckt.u * i, c.y + 1.35 * ckt.u * j, h, P, { vx: 3.2 * i + (Math.random() - 0.5) * 0.5, vy: 3.2 * j + (Math.random() - 0.5) * 0.5, f: 1.3 }); // prettier-ignore
    }
  }
  /** for the air of the room: which of its cells air is taken from, m/s over a side */
  const taps = (G, depth) =>
    sinks
      .filter(([x, y]) => x > G.x0 && y > G.y0 && x < G.x0 + G.nx * G.dx && y < G.y0 + G.ny * G.dx) // prettier-ignore
      .map(([x, y, Q]) => [((x - G.x0) / G.dx | 0) + G.nx * ((y - G.y0) / G.dx | 0), Q / G.dx / depth]); // prettier-ignore
  /** what flows in a hose, for its marks */
  const into = (c, k) => {
    const Q = c.S?.Q ?? 0;
    if (c.type === "mouth") return Q;
    if (c.type === "compr" || c.type === "vpump") return k ? -Q : Q;
    // a coil or a valve: with the ring
    const R = ckt.comps.find((o) => o.S?.ring && (o.S.ring.hot.includes(c) || o.S.ring.cold.includes(c))); // prettier-ignore
    return R ? (inlet(R, c) === k ? Q : -Q) : 0;
  };
  const inlet = (R, c) => {
    const at = joints();
    let [who, pin] = [R, 1];
    for (let n = 0; n < 40; n++) {
      const go = at(who, pin).find(([o]) => o !== who && ["exch", "expan"].includes(o.type)); // prettier-ignore
      if (!go) return 0;
      if (go[0] === c) return go[1];
      [who, pin] = [go[0], 1 - go[1]];
    }
    return 0;
  };

  // ---------------------------------------------------------------- drawing
  const mix = (a, b, t) =>
    a.map((v, i) => Math.round(v + (b[i] - v) * t)).join();
  /** the colour of a pipe at a temperature: blue when cold, copper at rest, red when hot */
  const tone = (T) =>
    `rgb(${T < 293 ? mix([184, 115, 72], [70, 150, 225], min(1, (293 - T) / 60)) : mix([184, 115, 72], [214, 52, 36], min(1, (T - 293) / 90))})`; // prettier-ignore
  const fill = (c, colour) => {
    c.save();
    c.fillStyle = colour;
    c.fill();
    c.restore();
  };
  Object.assign(SYM, {
    blob(c, o) {
      if (o.x !== undefined) {
        // on the sheet its parcels show it; chosen, and before it has moved, a frame does
        if (
          ckt.sel.has(o.id) &&
          o.laid &&
          !Phases.list.some((p) => p.of === o.id && p.age > 2)
        ) {
          // prettier-ignore
          const [w, h] = box(o);
          c.setLineDash([0.3, 0.25]);
          c.rect(-w, -h, 2 * w, 2 * h);
          c.stroke();
          c.setLineDash([]);
          c.beginPath();
        }
        return;
      }
      c.moveTo(-1.7, -0.9);
      c.bezierCurveTo(-1.5, 0.5, -0.4, -0.1, 0, 0.2);
      c.bezierCurveTo(0.5, 0.5, 1.5, 0.3, 1.7, -0.9);
      c.closePath();
      fill(c, "#9cc9ec");
      for (const x of [-0.8, 0, 0.8]) {
        c.moveTo(x, 0.45);
        c.bezierCurveTo(x + 0.35, 0.8, x - 0.35, 1, x, 1.4);
      }
    },
    compr(c, o, S) {
      c.roundRect(-2, -1.1, 4, 2.2, 0.5);
      fill(c, "#dfe5ec");
      c.stroke();
      c.beginPath();
      // the piston in its cylinder, and the crank that drives it
      const a = S?.ang ?? 0.8,
        x = -0.35 + 0.35 * cos(a),
        y = 0.35 * sin(a);
      c.rect(0.3, -0.5, 1.2, 1);
      fill(c, "#fff");
      const X = x + Math.sqrt(1.4 ** 2 - y * y);
      c.stroke();
      c.beginPath();
      c.rect(min(1.3, X) - 0.15, -0.5, 0.3, 1);
      fill(c, "#8a96a6");
      line(c, x, y, min(1.3, X) - 0.15, 0);
      c.moveTo(0.15, 0);
      c.arc(-0.35, 0, 0.5, 0, 7);
    },
    exch(c, o, S) {
      const T = S?.T ?? 293;
      c.save();
      // thin plates that spread the heat
      c.lineWidth *= 0.55;
      c.globalAlpha *= 0.55;
      for (let x = -2.2; x <= 2.21; x += 0.4) line(c, x, -1.15, x, 1.15);
      c.stroke();
      c.restore();
      c.beginPath();
      const path = () => {
        c.beginPath();
        c.moveTo(-3, 0);
        c.lineTo(-2.4, 0);
        const n = 6;
        for (let i = 0; i < n; i++) {
          const x = -2.4 + (4.8 * i) / n,
            y = i % 2 ? -0.95 : 0.95;
          c.bezierCurveTo(x, y * 1.15, x + 4.8 / n, y * 1.15, x + 4.8 / n, 0);
        }
        c.lineTo(3, 0);
      };
      path();
      c.save();
      const w = c.lineWidth;
      c.lineJoin = c.lineCap = "round";
      c.lineWidth = 0.34;
      c.stroke();
      c.strokeStyle = tone(T);
      c.lineWidth = 0.34 - 1.6 * w;
      c.stroke();
      if (S?.frost > 0.02) {
        // frost, in small needles
        c.strokeStyle = `rgba(${PhasesDraw.own(225, 242, 255)},0.95)`;
        c.lineWidth = 0.07;
        c.beginPath();
        for (let i = 0; i < 90 * S.frost; i++) {
          const x = -2.4 + ((i * 0.618034) % 1) * 4.8,
            y = 0.95 * cos((x + 2.4) * (PI / 0.8) - PI / 2) * (Math.floor((x + 2.4) / 0.8) % 2 ? 1 : 1), // prettier-ignore
            t = i * 2.4,
            l = 0.12 + 0.22 * S.frost;
          c.moveTo(x, y * 0.9);
          c.lineTo(x + l * cos(t), y * 0.9 + l * sin(t));
        }
        c.stroke();
      }
      c.restore();
      c.beginPath();
    },
    expan(c) {
      line(c, -1, 0, -0.6, 0);
      line(c, 0.6, 0, 1, 0);
      c.moveTo(-0.6, 0.55);
      c.lineTo(0.6, -0.55);
      c.lineTo(0.6, 0.55);
      c.lineTo(-0.6, -0.55);
      c.closePath();
      fill(c, "#e8d9b8");
    },
    vpump(c, o, S) {
      c.rect(-1.7, -1.35, 3.4, 0.35);
      fill(c, "#8a96a6");
      c.stroke();
      c.beginPath();
      c.arc(0, 0, 1.15, 0, 7);
      fill(c, "#dfe5ec");
      line(c, -2, 0, -1.15, 0);
      line(c, 1.15, 0, 2, 0);
      c.stroke();
      c.beginPath();
      // a rotor off its middle with two vanes: they carry the air round
      const a = -(S?.ang ?? 0.6);
      c.arc(0, 0.22, 0.78, 0, 7);
      fill(c, "#b9c4d1");
      for (const s of [0, PI]) {
        const [i, j] = [cos(a + s), sin(a + s)];
        // as far as the wall is, from the rotor's middle
        const B = 0.22 * j,
          r = -B + Math.sqrt(B * B - 0.22 ** 2 + 1.13 ** 2);
        line(c, 0.25 * i, 0.22 + 0.25 * j, r * i, 0.22 + r * j);
      }
      c.moveTo(0.12, 0.22);
      c.arc(0, 0.22, 0.12, 0, 7);
    },
    mouth(c) {
      line(c, 0, 1, 0, 0.35);
      c.moveTo(-0.22, 0.35);
      c.lineTo(0.22, 0.35);
      c.lineTo(0.55, -0.8);
      c.lineTo(-0.55, -0.8);
      c.closePath();
      fill(c, "#c7d2de");
    },
    hob(c, o, S) {
      const w = o.x === undefined ? 1.8 : box(o)[0],
        T = S?.T ?? (o.props.T ?? 150) + 273.15;
      c.roundRect(-w, -0.24, 2 * w, 0.48, 0.12);
      const [r, g, b, k] = PhaseCore.glow(T);
      fill(c, T < 293 ? tone(T) : k > 0.02 ? `rgb(${PhasesDraw.own(r, g, b)})` : tone(T)); // prettier-ignore
      line(c, -w + 0.3, -0.24, -w + 0.3, -0.5);
      line(c, w - 0.3, -0.24, w - 0.3, -0.5);
    },
    torch(c, o, S) {
      c.moveTo(-0.5, -1.3);
      c.lineTo(-0.5, 0.3);
      c.lineTo(-0.2, 1);
      c.lineTo(0.2, 1);
      c.lineTo(0.5, 0.3);
      c.lineTo(0.5, -1.3);
      c.closePath();
      fill(c, "#8a96a6");
      line(c, 0, -1.3, 0, 0.75);
      line(c, -0.5, 0.3, 0.5, 0.3);
      if (o.x === undefined || (o.props.P > 0 && S?.T)) {
        c.stroke();
        c.beginPath();
        c.moveTo(-0.16, 1.02);
        c.quadraticCurveTo(0, 1.9, 0.16, 1.02);
        fill(c, "#b58cff");
        c.beginPath();
      }
    },
  });

  // ---------------------------------------------------------------- words
  const degC = (T) => (T < 25 ? `${T.toFixed(1)} K` : `${(T - 273.15).toFixed(abs(T - 273) < 1000 ? 1 : 0)} °C`), // prettier-ignore
    pascal = (P) => (P >= 1000 ? `${+(P / 1000).toPrecision(3)} kPa` : `${+P.toPrecision(2)} Pa`); // prettier-ignore
  function word(c) {
    const S = c.S ?? {};
    if (c.type === "compr") return S.why ? "" : S.on ? `takes ${short(S.Qc, "W")}` : "off"; // prettier-ignore
    if (c.type === "exch") return S.T ? degC(S.T) : "";
    if (c.type === "vpump") return S.P ? pascal(S.P) : "";
    if (c.type === "hob") return degC(c.props.T + 273.15);
    if (c.type === "torch") return S.T ? degC(S.T) : "";
    return "";
  }
  const STATES = ["solid", "liquid", "gas", "plasma"];
  function panel(c, box, button, row) {
    if (!has(c)) return;
    const pick = (label, key, list, first) => {
      const el = document.createElement("select");
      for (const [v, t] of list) el.append(new Option(t, v, false, v === (c.props[key] ?? first))); // prettier-ignore
      el.onchange = () => {
        remember();
        c.props[key] = el.value;
        editedCircuit();
        renderPanel();
      };
      row(label, el);
    };
    const all = Object.entries(PhaseCore.S).map(([k, a]) => [k, a.name]);
    if (c.type === "blob") {
      pick("made of", "of", all, "water");
      const a = PhaseCore.S[Phases.sub(c)],
        P = Room.press() || 1e-3,
        A = PhaseCore.at(a.key, P),
        go = (T) => () => {
          remember();
          c.props.T = +(T - 273.15).toFixed(2);
          editedCircuit();
          renderPanel();
        };
      // one press to begin as each of the four
      if (!A.dry && a.Tm > 0)
        button(box, "Begin solid", go(max(1, A.Tm * 0.93)));
      else if (A.dry) button(box, "Begin solid", go(A.Tb * 0.93));
      if (!A.dry) button(box, "Begin liquid", go((max(A.Tm, 1) + A.Tb) / 2));
      button(box, "Begin gas", go(A.Tb * 1.25));
      button(box, "Begin plasma", go(14000));
      const cv = document.createElement("canvas");
      cv.id = "phaseMap";
      cv.width = 560;
      cv.height = 330;
      cv.style.cssText = "width:100%;display:block;margin:8px 0;border-radius:8px"; // prettier-ignore
      box.append(cv);
      map(c, cv);
    }
    if (c.type === "torch") pick("gas", "of", all.filter(([k]) => PhaseCore.S[k].Tb !== 0 && PhaseCore.at(k, 101325).Tb < 293), "argon"); // prettier-ignore
    if (c.type === "compr") pick("coolant", "cool", Object.entries(COOLANTS).map(([k, v]) => [k, v[0]]), "r134a"); // prettier-ignore
    if (["mouth", "torch"].includes(c.type)) button(box, "Turn it round", () => { remember(); c.r = ((c.r ?? 0) + 2) % 4; editedCircuit(); }); // prettier-ignore
  }
  /** its map of states, with every parcel of it as a dot: temperature across, pressure up */
  function map(c, cv) {
    const o = cv.getContext("2d"),
      { width: W, height: H } = cv,
      k = Phases.sub(c),
      a = PhaseCore.S[k],
      L = 62,
      B = 46,
      t0 = max(1, a.Tm ? a.Tm * 0.35 : 1),
      t1 = max(12000, a.Tc * 1.5), // prettier-ignore
      X = (T) => L + ((W - L - 10) * Math.log(max(T, t0) / t0)) / Math.log(t1 / t0), // prettier-ignore
      Y = (P) => H - B - ((H - B - 10) * (Math.log10(max(P, 0.1)) + 1)) / 9;
    o.clearRect(0, 0, W, H);
    o.fillStyle = "#fafbfc";
    o.fillRect(0, 0, W, H);
    const curve = (T, T2, solid) => {
      const l = [];
      for (let i = 0; i <= 60; i++) {
        const t = T + ((T2 - T) * i) / 60;
        l.push([X(t), Y(PhaseCore.vapour(k, min(t, a.Tc * 0.9999)))]);
      }
      return l;
    };
    const top = Y(1e8), bottom = Y(0.1), Tm = max(a.Tm, t0); // prettier-ignore
    const area = (pts, colour) => {
      o.fillStyle = colour;
      o.beginPath();
      pts.forEach((p, i) => o[i ? "lineTo" : "moveTo"](...p));
      o.fill();
    };
    const ice = a.Tm ? curve(t0, a.Tm) : [],
      sea = curve(Tm, a.Tc);
    if (a.Tm) area([[X(t0), top], ...ice, [X(Tm), top]], "#dcebf7");
    area([[X(Tm), top], ...sea, [X(a.Tc), top]], "#b9d8f2");
    // plasma: where one atom in twenty is an ion
    const ions = [];
    for (let e = 8; e >= -1; e -= 0.5) {
      let [lo, hi] = [1500, 6e4];
      for (let i = 0; i < 30; i++) {
        const T = (lo + hi) / 2;
        if (PhaseCore.apart(a, T, 10 ** e)[1] < 0.05) lo = T;
        else hi = T;
      }
      ions.push([min(W - 10, X(lo)), Y(10 ** e)]);
    }
    area([...ions, [W - 10, bottom], [W - 10, top]], "#ecdcfa");
    o.strokeStyle = "#2d3748";
    o.lineWidth = 3;
    o.lineJoin = "round";
    o.beginPath();
    ice.forEach((p, i) => o[i ? "lineTo" : "moveTo"](...p));
    sea.forEach((p, i) => o[i ? "lineTo" : "moveTo"](...p));
    if (a.Tm) o.moveTo(X(Tm), Y(max(a.Pt, 0.1))), o.lineTo(X(Tm), top);
    o.stroke();
    o.fillStyle = "#4a5568";
    o.font = '22px "STIX Two Text",Cambria,serif';
    o.textAlign = "center";
    const say = (s, x, y) => o.fillText(s, x, y);
    if (a.Tm) say("solid", (X(t0) + X(Tm)) / 2, top + 40);
    say("liquid", (X(Tm) + X(a.Tc)) / 2, top + 40);
    say("gas", (X(a.Tc) + ions[8][0]) / 2, bottom - 60);
    say("plasma", (ions[8][0] + W) / 2 - 4, bottom - 24);
    o.font = "18px system-ui";
    for (const [
      T,
      s,
    ] of [[1, "1 K"], [10, "10"], [100, "100"], [1000, "1000"], [10000, "10⁴ K"]]) // prettier-ignore
      if (T >= t0 * 0.99) say(s, max(L + 14, min(W - 34, X(T))), H - B + 22);
    o.textAlign = "right";
    for (const [P, s] of [
      [1, "1 Pa"],
      [1e3, "1 kPa"],
      [101325, "1 atm"],
      [1e7, "10 MPa"],
    ]) {
      // prettier-ignore
      say(s, L - 6, Y(P) + 6);
      o.strokeStyle = "rgba(74,85,104,.18)";
      o.lineWidth = 1.5;
      o.beginPath();
      o.moveTo(L, Y(P));
      o.lineTo(W - 10, Y(P));
      o.stroke();
    }
    o.textAlign = "center";
    say("temperature", (W + L) / 2, H - 5);
    o.fillStyle = "rgba(213,63,140,.75)";
    let n = 0;
    for (const p of Phases.list) {
      if (p.k !== k || (p.of && p.of !== c.id) || n++ > 400) continue;
      o.beginPath();
      o.arc(X(p.T) + 5 * sin(7 * n), Y(Phases.pressAt(p.H)) + 5 * cos(5 * n), 5, 0, 7); // prettier-ignore
      o.fill();
    }
  }
  function live(c, lines) {
    if (!has(c)) return;
    const S = c.S ?? {};
    switch (c.type) {
      case "blob": {
        const k = Phases.sub(c),
          a = PhaseCore.S[k],
          kg = [0, 0, 0, 0];
        let [T0, T1] = [Infinity, 0],
          x = null;
        for (const p of Phases.list) {
          if (p.k !== k) continue;
          kg[0] += p.m * p.s;
          kg[1] += p.m * p.l;
          kg[p.i > 0.05 ? 3 : 2] += p.m * p.g;
          T0 = min(T0, p.T);
          T1 = max(T1, p.T);
          x ??= p;
        }
        const A = PhaseCore.at(k, max(1e-3, x ? Phases.pressAt(x.H) : Room.press())); // prettier-ignore
        STATES.forEach((s, i) => kg[i] > 1e-6 && lines.push(`${s.padEnd(9)}${short(1000 * kg[i], "g")}`)); // prettier-ignore
        const off = Phases.gone[k];
        if (off > 1e-6)
          lines.push(`in the air ${short(1000 * off, "g")}, too thin to see`);
        if (T1) lines.push(T1 - T0 < 0.2 ? `now      ${degC(T1)}` : `from     ${degC(T0)} to ${degC(T1)}`); // prettier-ignore
        lines.push(A.dry ? `here     it goes from solid straight to gas at ${degC(A.Tb)}` : `here     ${a.Tm ? `it melts at ${degC(a.Tm)} and` : "it"} boils at ${degC(A.Tb)}`); // prettier-ignore
        const cv = document.getElementById("phaseMap");
        if (cv) map(c, cv);
        break;
      }
      case "compr":
        if (S.why) return void lines.push(S.why);
        lines.push(`takes    ${short(S.Qc ?? 0, "W")} from the cold side`, `gives    ${short((S.Qc ?? 0) + (S.W ?? 0), "W")} to the hot side`, `works    ${short(S.W ?? 0, "W")}`); // prettier-ignore
        if (S.Th)
          lines.push(`cold     ${degC(S.Tc)}`, `hot      ${degC(S.Th)}`);
        break;
      case "exch":
        lines.push(`now      ${degC(S.T ?? 293)}`, S.side ? (S.side > 0 ? "it is on the hot side" : "it is on the cold side") : "it is in no ring yet"); // prettier-ignore
        break;
      case "vpump":
        if (S.why) lines.push(S.why);
        if (S.P) lines.push(`at its mouth ${pascal(S.P)}`);
        break;
      case "hob":
        lines.push(`gives    ${short(S.W ?? 0, "W")} to what lies on it`);
        break;
      case "torch":
        if (S.T) lines.push(`its gas comes out at ${degC(S.T)}`);
    }
  }
  Object.assign(CKT_HELP, {
    blob: "Any of 29 substances, loose on the sheet. Whether it is solid, liquid, gas or plasma follows from its heat and the pressure round it. Heat it, cool it, or take the air away. It lies 1 mm deep into the page; heat passes much faster than in life, but no joule is lost.",
    compr: "Presses a gas together, which makes it hot. Join it in a ring with hoses: coil, narrow valve, coil. The coil it pushes into gets hot, the other one cold.",
    exch: "A bent pipe with fins and a fan. In a heat pump's ring it is the hot or the cold side, by where it stands in the ring.",
    expan: "A narrow place in a heat pump's ring. The coolant comes out of it at low pressure, and so it is cold.",
    vpump: "Takes air in on the left and lets it out on the right. Put a hose end on its left pin, in a box: the box is emptied. In the open it only makes a draught.",
    mouth: "Where a hose begins or ends. In a closed box it takes the air of that box.",
    hob: "Kept at one temperature, hot or cold. What lies on it melts, boils or freezes.",
    torch: "An electric arc heats a stream of gas until its atoms come apart: plasma.",
  }); // prettier-ignore
  const R = String.raw;
  const both = [
    ["The pressure at which two states balance (Clausius and Clapeyron)", R`\frac{dp}{dT}=\frac{ML\left(T\right)p}{RT^{2}}`], // prettier-ignore
    ["At a melting or a boiling point heat changes the state, not the temperature", R`Q=mc\,\Delta T,\qquad Q=mL`], // prettier-ignore
    ["How many of its atoms are ions (Saha)", R`\frac{x^{2}}{1-x^{2}}\,p=2\left(\frac{2\pi m_{e}}{h^{2}}\right)^{\frac{3}{2}}\left(k_{B}T\right)^{\frac{5}{2}}e^{-\frac{I}{k_{B}T}}`], // prettier-ignore
  ];
  const carnot = [
    ["Heat goes from cold to hot only for work", R`\dot{Q}_{\text{hot}}=\dot{Q}_{\text{cold}}+W`], // prettier-ignore
    ["How much of it for each joule: 45 % of what Carnot allows", R`\dot{Q}_{\text{cold}}=\eta W\,\frac{T_{\text{cold}}}{T_{\text{hot}}-T_{\text{cold}}}`], // prettier-ignore
  ];
  const empty = [["The pressure falls evenly in the logarithm", R`V\frac{dP}{dt}=-S\left(P-P_{\text{low}}\right)`]]; // prettier-ignore
  Object.assign(MATTER_EQS, { blob: both, hob: both, torch: both, compr: carnot, exch: carnot, expan: carnot, vpump: empty, mouth: empty }); // prettier-ignore

  // ---------------------------------------------------------------- examples
  const u = 0.25,
    comp = (t, x, y, p = {}, r = 0) => Object.assign(addComp(t, x, y, p), { r }), // prettier-ignore
    floor = (y = 0) => addPart("ground", { props: { y } }),
    tray = (x, y, w, h, mat = "glass") => {
      comp("wall", x, y, { w: w + 0.1, deg: 0, mat });
      comp("wall", x - w / 2, y + h / 2, { w: h, deg: 90, mat });
      comp("wall", x + w / 2, y + h / 2, { w: h, deg: 90, mat });
    };
  Object.assign(CIRCUIT_PRESETS, {
    "Solid, liquid, gas and plasma"() {
      ckt.sun = 0;
      floor();
      const put = (x, of, T, plate, w = 1.2, h = 0.5) => {
        comp("hob", x, 0.55, { w: 6.4, T: plate, P: 60 });
        comp("wall", x - 0.83, 0.86, { w: 0.62, deg: 90, thick: 5, mat: "glass" }); // prettier-ignore
        comp("wall", x + 0.83, 0.86, { w: 0.62, deg: 90, thick: 5, mat: "glass" }); // prettier-ignore
        comp("blob", x, 0.63 + h / 2, { of, T, w, h });
      };
      put(-3.9, "water", -15, 320);
      put(-1.3, "iodine", 20, 420, 1.2, 0.25);
      put(1.3, "co2", -90, -60);
      put(3.9, "gallium", 20, 120, 1.2, 0.4);
      comp("torch", 0, 2.75, { of: "neon", P: 70, kg: 4 }, 0);
      presetNote = {
        title: "Solid, liquid, gas and plasma",
        html: `Ice, iodine, dry ice and gallium, each on a plate, and a torch above them. Nothing is told when to melt: each follows its own heat.
        <ul><li>The ice melts, boils and leaves as steam. The dry ice never becomes a liquid.</li><li>Click one, then see its dots move over its <b>map of states</b>.</li><li>Set a plate to −50 °C: what is left freezes again.</li></ul>`,
      };
      return [-5.4, 5.4, -0.5, 4.9];
    },
    "A heat pump, piece by piece"() {
      ckt.sun = 0;
      floor();
      // cold side: a tray of water; hot side: a tray of alcohol
      tray(-2.6, 0.6, 1.9, 0.9);
      tray(2.6, 0.6, 1.9, 0.9);
      const cold = comp("exch", -2.6, 1.05, {}),
        hot = comp("exch", 2.6, 1.05, {}),
        c = comp("compr", 0, 3, { P: 12, cool: "ammonia" }),
        v = comp("expan", 0, 1.75, {}, 2);
      comp("blob", -2.6, 0.95, { of: "water", T: 12, w: 1.7, h: 0.55 });
      comp("blob", 2.6, 0.95, { of: "ethanol", T: 20, w: 1.7, h: 0.5 });
      addWire([c, 1], [hot, 1]);
      addWire([hot, 0], [v, 0]);
      addWire([v, 1], [cold, 1]);
      addWire([cold, 0], [c, 0]);
      presetNote = {
        title: "A heat pump, piece by piece",
        html: `It takes the heat out of the water on the left and puts it into the alcohol on the right. The water freezes while the alcohol boils.
        <ul><li>Swap the two hoses at the compressor: the sides change places.</li><li>With helium as its coolant it gets far colder.</li><li>Drag a coil out into the air: frost grows on the cold one.</li></ul>`,
      };
      return [-5, 5, -0.4, 4.2];
    },
    "An air pump, piece by piece"() {
      ckt.sun = 0;
      floor();
      Spaces.box(-1.6, 1.8, 3.4, 2.4, "glass");
      comp("blob", -1.6, 0.9, { of: "water", T: 25, w: 2.6, h: 0.4 });
      comp("rball", -2.6, 1.35, { r: 0.13, mat: "rubber" });
      const m = comp("mouth", -0.7, 2.5, {}, 0),
        p = comp("vpump", 1.9, 3.6, { S: 1200, low: 1 }),
        e = comp("mouth", 3.6, 2.6, {}, 0);
      addWire([m, 0], [p, 0]);
      addWire([p, 1], [e, 0]);
      presetNote = {
        title: "An air pump, piece by piece",
        html: `The pump sucks the air out of the glass box. With less and less air on it, the water boils without a flame. Boiling takes heat, so the water left behind gets cold and freezes.
        <ul><li>Click in the box to read its pressure.</li><li>Take a wall away: the air comes back.</li><li>Drag the hose end out of the box: now it is only a draught.</li></ul>`,
      };
      return [-4.4, 4.9, -0.4, 4.6];
    },
    "Liquid nitrogen locks a magnet"() {
      ckt.sun = 0;
      floor();
      tray(0, 0.9, 1.5, 0.42, "poly");
      comp("wall", 0, 0.45, { w: 0.8, deg: 90, thick: 30, mat: "oak" });
      addComp("crate", 0, 1.02, { w: 0.7, h: 0.1, deep: 0.7, mat: "ybco" });
      addComp("crate", 0, 1.35, { w: 0.12, h: 0.12, deep: 0.12, mat: "ndfeb" }); // prettier-ignore
      comp("blob", 0.1, 2.6, {
        of: "nitrogen",
        T: -199,
        w: 0.3,
        h: 0.7,
        pour: 90,
      });
      presetNote = {
        title: "Liquid nitrogen locks a magnet",
        html: `Liquid nitrogen is poured on a plate of YBCO ceramic. It boils on the warm plate and cools it. Under 92 K the plate superconducts and holds the magnet where it is.
        <ul><li>The white fog is the damp of the room, frozen out by the cold gas. It sinks, for it is heavy.</li><li>Set <b>more of it poured on</b> to 0: once the last is gone the plate warms up, and lets go.</li></ul>`,
      };
      return [-3, 3, -0.3, 3.4];
    },
  });
  return { has, box, over, step, taps, into, word, panel, live, COOLANTS, GROUP, TYPES, get sinks() { return sinks; } }; // prettier-ignore
})();
