/*
 * Robots on the page: rovers, one that balances, arms and a walker, each with motors, a
 * battery, sensors and the small computer of robot-lang.js on board; and the things around
 * them: floors, boxes, balls and colours on the ground. robot-core.js moves them all.
 */
const Robots = (() => {
  const { sin, cos, abs, max, min, hypot, PI } = Math;
  const num = (label, unit, def, lo) => ({ label, unit, def, min: lo ?? 0 });
  const Core = RobotCore,
    Lang = RobotLang,
    H = 1 / 2000;
  const BOTS = ["rover", "balancer", "robarm", "walker"],
    KIND = { robarm: "arm" };
  const kindOf = (c) => KIND[c.type] ?? c.type;
  const PAINT = {
    none: [0, "none", null],
    red: [1, "red", "#e0564a"],
    green: [2, "green", "#4fae62"],
    blue: [3, "blue", "#4b83d6"],
    yellow: [4, "yellow", "#e8c33c"],
    black: [5, "black", "#2d3340"],
  };
  const noise = num("sensor noise", "times", 1);
  const PARTS = {
    rover: [
      "Rover",
      {
        m: num("mass of the body", "kg", 4, 0.1),
        L: num("length", "m", 0.5, 0.2),
        R: num("wheel radius", "m", 0.09, 0.03),
        gear: num("gears: motor turns a wheel turn", "", 30, 1),
        volts: num("battery", "V", 12, 1),
        noise,
      },
    ],
    balancer: [
      "Balancing robot",
      {
        m: num("mass of the body", "kg", 5, 0.1),
        L: num("height", "m", 0.55, 0.2),
        R: num("wheel radius", "m", 0.1, 0.03),
        gear: num("gears: motor turns a wheel turn", "", 20, 1),
        volts: num("battery", "V", 12, 1),
        noise,
      },
    ],
    robarm: [
      "Robot arm",
      {
        l1: num("upper arm", "m", 0.55, 0.1),
        l2: num("forearm", "m", 0.45, 0.1),
        torque: num("shoulder motor", "N·m", 120, 1),
        volts: num("supply", "V", 24, 1),
        noise,
      },
    ],
    walker: [
      "Walking robot",
      {
        m: num("mass of the body", "kg", 6, 0.1),
        L: num("length", "m", 0.6, 0.3),
        leg: num("thigh and shin, each", "m", 0.2, 0.08),
        torque: num("each motor", "N·m", 30, 1),
        volts: num("battery", "V", 24, 1),
        noise,
      },
    ],
    crate: [
      "Loose box",
      {
        w: num("width", "m", 0.1, 0.02),
        h: num("height", "m", 0.1, 0.02),
        deep: num("depth into the page", "m", 0.1, 0.01),
      },
    ],
    rball: ["Loose ball", { r: num("radius", "m", 0.06, 0.01) }],
    rfloor: [
      "Floor, wall or ramp",
      {
        w: num("length", "m", 6, 0.05),
        h: num("thickness", "m", 0.2, 0.02),
        deg: num("slope", "°", 0, -90),
      },
    ],
    tile: ["Colour on the floor", { w: num("length", "m", 0.4, 0.02) }],
  };
  const has = (c) => c.type in PARTS;
  const isBot = (c) => BOTS.includes(c.type);
  const programmable = (c) => isBot(c) || c.type === "mcu";

  // ---------------------------------------------------------------- the world they share
  const world = new Core.World();
  let owe = 0,
    slow = false,
    ms = 0;
  const stuffOf = (c, first) => STUFF[c.props.mat ?? first];
  function floorPiece(c) {
    const a = (c.props.deg * PI) / 180,
      w = c.props.w / 2,
      h = c.props.h / 2,
      at = (x, y) => [
        c.x + cos(a) * x - sin(a) * y,
        c.y + sin(a) * x + cos(a) * y,
      ];
    return Core.fixed([at(-w, -h), at(w, -h), at(w, h), at(-w, h)], {
      mu: stuffOf(c, "concrete").mu,
      paint: PAINT[c.props.paint ?? "none"][0],
      iron: 0,
      of: c,
    });
  }
  /** the ground of the machines, sloped blocks and floors: whatever stands still */
  function stillThings() {
    const out = [];
    for (const c of ckt.comps)
      if (c.type === "rfloor") out.push(floorPiece(c));
      else if (c.type === "slope") {
        const a = (c.props.deg * PI) / 180,
          w = c.props.w / 2,
          at = (x, y) => [
            c.x + cos(a) * x - sin(a) * y,
            c.y + sin(a) * x + cos(a) * y,
          ];
        out.push(
          Core.fixed([at(-w, -0.25), at(w, -0.25), at(w, 0), at(-w, 0)], {
            mu: c.props.mu,
          })
        );
      }
    for (const p of parts)
      if (p.type === "ground") {
        const y = p.props.y;
        out.push(
          Core.fixed(
            [
              [-500, y - 9],
              [500, y - 9],
              [500, y],
              [-500, y],
            ],
            { mu: p.props.mu ?? 0.5 }
          )
        );
      }
    return out;
  }
  /** the top of what lies under (x, y), or null */
  function floorUnder(x, y) {
    const [d, who] = world.ray(x, y + 0.02, 0, -1, 20, null);
    return who ? y + 0.02 - d : null;
  }
  const keyOf = (c) => {
    const { code, ...p } = c.props;
    return JSON.stringify([c.x, c.y, c.r ?? 0, p]);
  };
  function build(c) {
    const p = c.props;
    if (isBot(c)) {
      const y = floorUnder(c.x, c.y) ?? c.y,
        bot = new Core.Robot(
          kindOf(c),
          { ...p, arm: p.arm ? 1 : 0 },
          c.x,
          y,
          world,
          p.hand
        );
      bot.comp = c;
      return { bot, tree: bot.tree };
    }
    const s = stuffOf(c, c.type === "crate" ? "oak" : "rubber"),
      ball = c.type === "rball",
      m = ball ? (4 / 3) * PI * p.r ** 3 * s.rho : p.w * p.h * p.deep * s.rho;
    return {
      tree: Core.loose({
        ...(ball ? { r: p.r } : { w: p.w, h: p.h }),
        m,
        mu: s.mu,
        e: ball ? s.e0 : 0.25 * s.e0,
        x: c.x,
        y: c.y,
        a: ((c.r ?? 0) * PI) / 2,
        // how much of a magnet's field it takes up
        iron: s.mur > 1.5 ? min(1, s.Bs ?? 1) : 0,
        paint: PAINT[p.paint ?? "none"][0],
        of: c,
      }),
    };
  }
  let seen = "";
  /** brings the world up to date with the drawing; what has not changed keeps moving */
  function sync() {
    const mine = ckt.comps.filter(has);
    if (!mine.length) {
      world.trees = [];
      world.still = [];
      seen = "";
      return mine;
    }
    const now =
      mine
        .concat(ckt.comps.filter((c) => c.type === "slope"))
        .filter((c) => ["rfloor", "slope", "tile"].includes(c.type))
        .map((c) => c.id + keyOf(c))
        .join() +
      parts
        .filter((p) => p.type === "ground")
        .map((p) => p.props.y)
        .join();
    if (now !== seen) {
      seen = now;
      world.still = stillThings();
      world.tiles = mine
        .filter((c) => c.type === "tile")
        .map((c) => [
          c.x - c.props.w / 2,
          c.x + c.props.w / 2,
          PAINT[c.props.paint ?? "red"][0],
        ]);
    }
    world.trees = world.trees.filter(
      (T) => T.comp && T.comp.S?.tree === T && ckt.comps.includes(T.comp)
    );
    for (const c of mine) {
      if (["rfloor", "tile"].includes(c.type)) continue;
      const key = keyOf(c);
      if (c.S?.tree && c.S.key === key) {
        if (!world.trees.includes(c.S.tree)) world.trees.push(c.S.tree);
        continue;
      }
      const old = c.S;
      world.trees = world.trees.filter((T) => T !== old?.tree);
      c.S = Object.assign(build(c), { key, own: true });
      c.S.tree.comp = c;
      world.trees.push(c.S.tree);
      if (isBot(c)) load(c);
    }
    return mine;
  }

  // ---------------------------------------------------------------- programs
  const MCU_API = [
    ["wait", 1],
    ["time", 0],
    ["read", 1],
    ["write", 2],
  ];
  const apiOf = (c) =>
    c.type === "mcu" ? MCU_API : Core.API(kindOf(c), c.props, c.props.hand);
  const START = {
    rover:
      "# drives until something is near, then backs away\nwhile True:\n    if distance() < 0.4:\n        drive(-50)\n        wait(1)\n    else:\n        drive(50)\n    wait(0.05)",
    balancer:
      "# leaning forwards? then drive forwards, under the fall\nplace = 0\nwhile True:\n    x = max(-0.3, min(0.3, travelled() - place))\n    push = 9 * tilt() + 1.1 * tilt_rate()\n    drive(push + 45 * speed() + 40 * x)\n    wait(0.005)",
    robarm:
      "# up and down\nwhile True:\n    move_hand(0.6, 0.5)\n    move_hand(0.6, 0.2)",
    walker:
      "# each foot pushes back for 3/4 of the beat, then swings forwards\nstride = 0.12\nbeat = 0.8\nlate = [0, 0.5, 0.75, 0.25]\n\ndef step(leg, p):\n    if p < 0.75:\n        foot(leg, stride * (0.5 - p / 0.75), -0.32)\n    else:\n        u = (p - 0.75) / 0.25\n        foot(leg, stride * (u - 0.5), -0.32 + 0.06 * sin(180 * u))\n\nwhile True:\n    for i in range(4):\n        step(i + 1, (time() / beat + late[i]) % 1)\n    wait(0.01)",
    mcu: "# blinks what is on D0\nwhile True:\n    write(0, 1)\n    wait(0.5)\n    write(0, 0)\n    wait(0.5)",
  };
  const codeOf = (c) => c.props.code ?? START[c.type];
  /** a fresh chip with this part's program; an error is kept for the editor */
  function load(c, run = true) {
    const S = (c.S ??= c.type === "mcu" ? Circuit.fresh(c) : {});
    S.code = codeOf(c);
    S.wrong = null;
    S.chip = null;
    try {
      const prog = Lang.compile(Lang.parse(S.code), apiOf(c));
      S.chip = new Lang.Chip(
        prog,
        c.type === "mcu"
          ? (n, a, chip) => pinsDo(c, n, a, chip)
          : (n, a, chip) => c.S.bot.call(n, a, chip, envOf()),
        (c.type === "mcu" ? c.props.MHz : 16) * 1e6
      );
      if (!run) S.chip.state = "off";
    } catch (e) {
      if (!(e instanceof Lang.Oops)) throw e;
      S.wrong = { line: e.line, text: e.message };
    }
    if (S.bot) {
      S.bot.motors.forEach((M) => (M.duty = 0));
      if (S.bot.arm) S.bot.arm.own = undefined;
    }
    if (c.type === "mcu") setPins(c, [0, 0, 0, 0, 0, 0, 0, 0]);
    return S;
  }
  const lampAt = { x: 0, y: 0 };
  const envOf = () => ({
    light: (x, y) => {
      Object.assign(lampAt, { x, y });
      return circuitEnv.light(lampAt);
    },
    heat: (x, y) => Room.temp(x, y),
    floor: (x) => world.tiles?.find(([a, b]) => x >= a && x <= b)?.[2] ?? 0,
  });
  /** the small computer's own legs: four that measure volts, eight that give them */
  const live = (c) => ckt.at?.get(prefixOf(c) + c.id) ?? c;
  const prefixOf = () => "";
  function setPins(c, pins) {
    c.S.pins = pins;
    const b = live(c);
    if (ckt.board && b.n) ckt.board.wake(b);
  }
  function pinsDo(c, name, a, chip) {
    const B = ckt.board,
      b = live(c);
    switch (name) {
      case "wait":
        return chip.sleep(a[0]), 0;
      case "time":
        return B?.t ?? 0;
      case "read": {
        // ten bits, and the 10 µs a small converter takes
        const net = b.n?.[max(0, min(3, Math.round(a[0]) || 0))],
          v = net ? B.V[net] : 0;
        chip.owe -= 160;
        return (Math.round((max(0, min(5, v)) / 5) * 1023) * 5) / 1023;
      }
      case "write": {
        const k = Math.round(a[0]),
          pins = c.S.pins.slice();
        if (k >= 0 && k < 8) {
          pins[k] = max(0, min(1, a[1] || 0));
          setPins(c, pins);
        }
        return 0;
      }
    }
    return 0;
  }
  /** before each step of the electricity */
  function chips(h) {
    for (const c of ckt.comps)
      if (c.type === "mcu") {
        if (!c.S?.chip && !c.S?.wrong) load(c);
        if (c.S.chip) c.S.chip.run(ckt.board.t, h);
      } else if (c.type === "sonar") {
        const S = live(c).S,
          a = ((c.r ?? 0) * PI) / 2,
          [d] = world.ray(
            c.x + 0.02 * cos(a),
            c.y + 0.02 * sin(a),
            cos(a),
            sin(a),
            c.props.far,
            null
          ),
          v = Math.round((d / c.props.far) * 200) / 200;
        if (v !== S.share) {
          S.share = v;
          S.d = d;
          ckt.board.wake(live(c));
        }
      }
  }

  // ---------------------------------------------------------------- moving
  function step(dt) {
    const mine = sync();
    if (!world.trees.length) return;
    const t0 = performance.now(),
      bots = mine.filter(isBot);
    world.g = g;
    owe = min(owe + dt, 0.06);
    let k = 0;
    slow = false;
    while (owe >= H) {
      owe -= H;
      for (const c of bots) {
        const { bot, chip } = c.S;
        if (chip) chip.run(world.t, H);
        bot.plan(H);
        bot.act(H);
      }
      world.step(H);
      for (const T of world.trees)
        for (const b of T.bodies) b.F[0] = b.F[1] = b.F[2] = 0;
      if (hand) pull();
      if (!(++k % 8) && performance.now() - t0 > 14) {
        slow = true;
        owe = 0;
      }
    }
    for (const T of world.trees) {
      T.place();
      if (T.n && !T.v.every((x) => abs(x) < 1e4)) {
        T.comp.S = undefined;
        toast(
          "That was too hard for a robot to follow: it is back at its start."
        );
      }
    }
    ms = performance.now() - t0;
  }
  // a hand on a robot or a box while it runs: a spring to the finger
  let hand = null;
  function pull() {
    const b = hand.b,
      c = cos(b.a),
      s = sin(b.a),
      rx = c * hand.at[0] - s * hand.at[1],
      ry = s * hand.at[0] + c * hand.at[1],
      m = b.tree.bodies.reduce((t, q) => t + q.m, 0),
      k = 120 * m,
      d = 16 * m,
      F = [
        k * (hand.to[0] - b.X - rx) - d * (b.vx - b.w * ry),
        k * (hand.to[1] - b.Y - ry) - d * (b.vy + b.w * rx),
      ],
      L = hypot(...F),
      q = min(1, (40 * m) / (L || 1));
    b.F[0] += q * F[0];
    b.F[1] += q * F[1];
    b.F[2] += q * (rx * F[1] - ry * F[0]);
  }
  const under = (c, [x, y], grow = 0.02) =>
    c.S?.tree?.bodies.findLast((b) =>
      b.world.some((w) =>
        w.r !== undefined
          ? hypot(x - w.x, y - w.y) < w.r + grow
          : w.pts.every(
              (p, i) => (x - p[0]) * w.n[i][0] + (y - p[1]) * w.n[i][1] < grow
            )
      )
    );
  function inside(c, at) {
    const k = 0.15 * ckt.u;
    if (c.S?.tree) return !!under(c, at, k);
    const a = ((c.props.deg ?? 0) * PI) / 180,
      dx = at[0] - c.x,
      dy = at[1] - c.y;
    if (c.type === "tile") return abs(dx) < c.props.w / 2 && abs(dy) < 0.06;
    return (
      abs(cos(a) * dx + sin(a) * dy) < c.props.w / 2 &&
      abs(cos(a) * dy - sin(a) * dx) < (c.props.h ?? 0.1) / 2
    );
  }
  return {
    PARTS,
    PAINT,
    BOTS,
    START,
    world,
    has,
    isBot,
    programmable,
    load,
    codeOf,
    apiOf,
    kindOf,
    sync,
    step,
    chips,
    inside,
    under,
    floorUnder,
    get slow() {
      return slow;
    },
    get ms() {
      return ms;
    },
    grab(c, m) {
      const b = has(c) && under(c, [m.x, m.y], 0.15 * ckt.u);
      if (!b || b.joint === "fixed" || !c.S.tree.n) return false;
      const k = cos(b.a),
        s = sin(b.a),
        dx = m.x - b.X,
        dy = m.y - b.Y;
      hand = { b, at: [k * dx + s * dy, -s * dx + k * dy], to: [m.x, m.y] };
      return true;
    },
    pull: (m) => hand && (hand.to = [m.x, m.y]),
    letGo: () => (hand = null),
    get hand() {
      return hand;
    },
    /** a new one stands on what is below it, or brings a floor along */
    put(type, m) {
      sync();
      world.still = stillThings();
      if (
        type !== "rfloor" &&
        type !== "tile" &&
        floorUnder(m.x, m.y) === null
      ) {
        const w = max(3, 60 * ckt.u);
        addComp("rfloor", m.x, m.y - 0.1, { w, h: 0.2 });
      }
      const c = addComp(type, m.x, m.y);
      if (type === "crate") c.y += c.props.h / 2 + 0.001;
      if (type === "rball") c.y += c.props.r + 0.001;
      return c;
    },
    /** taken in the hand: where it has got to becomes where it starts */
    lift(c) {
      if (!has(c) || !c.S?.tree?.n) return;
      const T = c.S.tree;
      [c.x, c.y] = isBot(c)
        ? [T.q[0], T.q[1] - c.S.bot.high]
        : [T.q[0], T.q[1]];
    },
    near(x, y, reach) {
      return world.trees.some((T) =>
        T.bodies.some(
          (b) =>
            hypot(b.X - x, b.Y - y) < reach + b.reach &&
            b.world.some((w) =>
              w.r !== undefined
                ? hypot(w.x - x, w.y - y) < reach + w.r
                : w.pts.every(
                    (p, i) =>
                      (x - p[0]) * w.n[i][0] + (y - p[1]) * w.n[i][1] < reach
                  )
            )
        )
      );
    },
    /** a blast pushes on every part of a robot, and on every box */
    bodies() {
      const out = [];
      for (const T of world.trees)
        for (const b of T.bodies)
          if (b.joint !== "fixed" && !b.finger) {
            b.blow = [0, 0];
            out.push(b);
          }
      return out;
    },
    blown() {
      for (const T of world.trees) {
        if (!T.n || !T.bodies.some((b) => b.blow?.[0] || b.blow?.[1])) continue;
        const f = new Float64Array(T.n);
        for (const b of T.bodies)
          if (b.blow)
            for (let i = 0; i < T.n; i++)
              f[i] += b.Jx[i] * b.blow[0] + b.Jy[i] * b.blow[1];
        T.solve(f);
        for (let i = 0; i < T.n; i++) T.v[i] += f[i];
      }
    },
    /** half the size of what it takes up at its start, in grid steps */
    box(c) {
      const p = c.props,
        u = ckt.u;
      if (c.type === "rover")
        return [p.L / 2 / u + 0.5, (0.36 * p.L + p.R) / u + 0.5];
      if (c.type === "balancer") return [p.R / u + 0.5, (p.L + p.R) / u];
      if (c.type === "robarm") return [(p.l1 + p.l2) / u, (p.l1 + 0.4) / u];
      if (c.type === "walker")
        return [p.L / 2 / u + 0.5, (2 * p.leg + 0.1) / u];
      if (c.type === "rball") return [p.r / u, p.r / u];
      const a = ((p.deg ?? 0) * PI) / 180,
        h = p.h ?? 0.06;
      return [
        (abs(cos(a)) * p.w + abs(sin(a)) * h) / 2 / u,
        (abs(sin(a)) * p.w + abs(cos(a)) * h) / 2 / u,
      ];
    },
  };
})();

// ---------------------------------------------------------------- drawing
{
  const { sin, cos, PI, hypot, min, max, abs } = Math;
  const BODY = "#f4f1e8",
    DARK = "#39424f",
    LIMB = "#e9a63a",
    TYRE = "#3a3f47";
  const tidy = (x) => +x.toPrecision(3);
  Robots.steps = (chip) =>
    chip.count < 1e6
      ? `${Math.round(chip.count).toLocaleString("en")} steps`
      : `${(chip.count / 1e6).toFixed(1)} million steps`;
  Robots.drawAll = (m) => {
    if (ckt.path.length) return;
    const mine = ckt.comps.filter(Robots.has);
    if (!mine.length) return;
    // while paused, what was just placed stands ready
    Robots.sync();
    const o = octx,
      k = m.scale;
    o.save();
    o.lineJoin = o.lineCap = "round";
    /** in a part's own frame: metres, x forwards, y up */
    const frame = (x, y, a, f) => {
      const [X, Y] = m.px(x, y);
      o.save();
      o.transform(k * cos(a), -k * sin(a), -k * sin(a), -k * cos(a), X, Y);
      f();
      o.restore();
    };
    const edge = (c) => {
      o.lineWidth = (ckt.sel.has(c?.id) ? 2.4 : 1.5) / k;
      o.strokeStyle = ckt.sel.has(c?.id) ? SEL : INK;
    };
    const plate = (w, h, r, fill) => {
      o.beginPath();
      o.roundRect(-w / 2, -h / 2, w, h, r);
      o.fillStyle = fill;
      o.fill();
      o.stroke();
    };
    const dot = (x, y, r, fill, line = true) => {
      o.beginPath();
      o.arc(x, y, r, 0, 7);
      o.fillStyle = fill;
      o.fill();
      if (line) o.stroke();
    };
    for (const c of mine)
      if (c.type === "rfloor")
        frame(c.x, c.y, (c.props.deg * PI) / 180, () => {
          edge(c);
          const { w, h } = c.props;
          o.beginPath();
          o.rect(-w / 2, -h / 2, w, h);
          o.fillStyle = STUFF[c.props.mat ?? "concrete"].tint;
          o.globalAlpha = 0.45;
          o.fill();
          o.globalAlpha = 1;
          o.stroke();
        });
    for (const c of mine)
      if (c.type === "tile") {
        const y = Robots.floorUnder(c.x, c.y) ?? c.y,
          [X, Y] = m.px(c.x - c.props.w / 2, y);
        o.fillStyle = Robots.PAINT[c.props.paint ?? "red"][2] ?? "#fff";
        o.fillRect(X, Y, c.props.w * k, max(4, 0.018 * k));
        if (ckt.sel.has(c.id)) {
          o.strokeStyle = SEL;
          o.lineWidth = 2;
          o.strokeRect(X, Y, c.props.w * k, max(4, 0.018 * k));
        }
      }
    for (const c of mine) {
      const T = c.S?.tree;
      if (!T) continue;
      if (!Robots.isBot(c)) {
        const b = T.bodies[0],
          s = STUFF[c.props.mat ?? (c.type === "crate" ? "oak" : "rubber")],
          paint = Robots.PAINT[c.props.paint ?? "none"][2];
        frame(b.X, b.Y, b.a, () => {
          edge(c);
          if (c.type === "rball") {
            dot(0, 0, c.props.r, paint ?? s.tint);
            line(o, 0, 0, c.props.r, 0);
            o.stroke();
          } else {
            const { w, h } = c.props;
            plate(w, h, 0.06 * min(w, h), s.tint);
            if (paint) {
              o.fillStyle = paint;
              o.fillRect(-w / 2 + 0.12 * w, -0.2 * h, 0.76 * w, 0.4 * h);
            }
          }
        });
        continue;
      }
      drawBot(c, c.S.bot);
    }
    function drawBot(c, R) {
      const p = R.p,
        b = R.body;
      // the range finder's beam
      if (R.beam && R.world.t - R.beam.t < 0.25 && layers.fields !== false) {
        const [x, y, dx, dy] = R.eye(R.beam.back),
          d = R.beam.d;
        o.strokeStyle = "rgba(43,108,176,0.35)";
        o.lineWidth = 1.2;
        for (let i = 1; i <= 5; i++) {
          const r = ((i - 1 + ((R.world.t * 3) % 1)) / 5) * d,
            a = Math.atan2(dy, dx),
            [X, Y] = m.px(x, y);
          o.beginPath();
          o.arc(X, Y, r * k, -a - 0.12, -a + 0.12);
          o.stroke();
        }
        const [X, Y] = m.px(x, y),
          [U, V] = m.px(x + dx * d, y + dy * d);
        o.setLineDash([3, 5]);
        o.beginPath();
        o.moveTo(X, Y);
        o.lineTo(U, V);
        o.stroke();
        o.setLineDash([]);
      }
      const leg = (L, near) => {
        for (const [q, w] of [
          [L.hip, 0.05],
          [L.knee, 0.036],
        ])
          frame(q.px, q.py, q.a, () => {
            edge(c);
            o.beginPath();
            o.roundRect(-0.02, -w / 2, p.leg + 0.035, w, w / 2);
            o.fillStyle = near ? LIMB : "#c3985a";
            o.fill();
            o.stroke();
            dot(0, 0, 0.014, BODY);
            if (q === L.knee) dot(p.leg, 0, 0.022, TYRE);
          });
      };
      R.legs.forEach((L, i) => i > 1 && leg(L, false));
      if (R.arm && R.kind === "rover") limbs();
      frame(b.X, b.Y, b.a, () => {
        edge(c);
        if (R.kind === "arm") {
          o.beginPath();
          o.moveTo(-0.13, -0.2);
          o.lineTo(0.13, -0.2);
          o.lineTo(0.06, 0.2);
          o.lineTo(-0.06, 0.2);
          o.closePath();
          o.fillStyle = BODY;
          o.fill();
          o.stroke();
        } else {
          const h =
              R.kind === "rover"
                ? 0.36 * p.L
                : R.kind === "balancer"
                  ? p.L
                  : 0.13,
            w = R.kind === "balancer" ? 0.3 * p.L : p.L;
          plate(w, h, 0.03, BODY);
          // eyes of the range finder
          const y = R.kind === "rover" ? -0.1 * p.L : 0;
          dot(w / 2 - 0.012, y, 0.013, "#2b6cb0");
          dot(-w / 2 + 0.012, y, 0.009, "#2b6cb0");
        }
        // the computer on board, and its lamp
        const run = c.S.chip?.state === "run",
          off = c.S.wrong || c.S.chip?.error;
        o.beginPath();
        o.roundRect(-0.045, -0.028, 0.09, 0.056, 0.008);
        o.fillStyle = DARK;
        o.fill();
        dot(
          0.028,
          0.014,
          0.007,
          off ? "#e53e3e" : run ? "#48bb78" : "#a0aec0",
          false
        );
        if (R.lamp) {
          const y =
            R.kind === "arm"
              ? 0.1
              : (R.kind === "rover"
                  ? 0.18 * p.L
                  : R.kind === "balancer"
                    ? p.L / 2
                    : 0.065) + 0.015;
          o.globalAlpha = 0.3;
          dot(0, y, 0.06, "#ffd24a", false);
          o.globalAlpha = 1;
          dot(0, y, 0.018, "#ffd24a");
        }
      });
      for (const M of R.motors) {
        const w = M.of;
        frame(w.X, w.Y, w.a, () => {
          edge(c);
          dot(0, 0, p.R, TYRE);
          dot(0, 0, 0.68 * p.R, "#d8dde3");
          for (let i = 0; i < 5; i++) {
            const a = (2 * PI * i) / 5;
            line(o, 0, 0, 0.68 * p.R * cos(a), 0.68 * p.R * sin(a));
          }
          o.stroke();
          dot(0, 0, 0.16 * p.R, BODY);
        });
      }
      R.legs.forEach((L, i) => i < 2 && leg(L, true));
      if (R.arm && R.kind === "arm") limbs();
      function limbs() {
        const A = R.arm;
        A.links.slice(0, 2).forEach((q, i) => {
          const l = i ? A.l2 : A.l1,
            w = (i ? 0.05 : 0.065) * Math.sqrt(A.l1 / 0.55);
          frame(q.px, q.py, q.a, () => {
            edge(c);
            o.beginPath();
            o.roundRect(-w / 2, -w / 2, l + w, w, w / 2);
            o.fillStyle = LIMB;
            o.fill();
            o.stroke();
            dot(0, 0, 0.3 * w, BODY);
            dot(l, 0, 0.3 * w, BODY);
          });
        });
        const q = A.links[2];
        if (A.on && layers.fields !== false) magnetLines(A, q);
        frame(q.X, q.Y, q.a, () => {
          edge(c);
          if (A.slide) plate(A.lp, 0.13, 0.01, "#d8dde3");
          else {
            plate(A.lp, 0.1, 0.01, A.on ? "#e0564a" : "#d8dde3");
            line(o, -0.01, -0.05, -0.01, 0.05);
            line(o, 0.012, -0.05, 0.012, 0.05);
            o.stroke();
          }
        });
        if (A.slide)
          for (const f of [A.slide, A.other])
            frame(f.X, f.Y, f.a, () => {
              edge(c);
              plate(A.lf, 0.012, 0.004, DARK);
            });
      }
      function magnetLines(A, q) {
        // a coil's field: loops from its face round to its back
        frame(q.X, q.Y, q.a, () => {
          o.strokeStyle = "rgba(43,108,176,0.55)";
          o.lineWidth = 1.2 / k;
          const h = A.lp / 2;
          for (const s of [-1, 1])
            for (let i = 1; i <= 4; i++) {
              const r = 0.016 + 0.02 * i,
                y = s * (0.05 - 0.009 * i);
              o.beginPath();
              o.moveTo(h, y);
              o.bezierCurveTo(
                h + 1.6 * r,
                y,
                h + r,
                s * (0.05 + 1.7 * r),
                0,
                s * (0.05 + 1.5 * r)
              );
              o.bezierCurveTo(
                -h - r,
                s * (0.05 + 1.7 * r),
                -h - 1.6 * r,
                y,
                -h,
                y
              );
              o.stroke();
            }
        });
      }
    }
    // a finger on it
    const f = Robots.hand;
    if (f) {
      const b = f.b,
        [X, Y] = m.px(
          b.X + cos(b.a) * f.at[0] - sin(b.a) * f.at[1],
          b.Y + sin(b.a) * f.at[0] + cos(b.a) * f.at[1]
        ),
        [U, V] = m.px(...f.to);
      o.strokeStyle = SEL;
      o.lineWidth = 1.5;
      o.beginPath();
      o.moveTo(X, Y);
      o.lineTo(U, V);
      o.stroke();
    }
    o.restore();
  };

  // ---------------------------------------------------------------- the panel
  Robots.panel = (c, box, button, row) => {
    if (!Robots.has(c) && c.type !== "mcu") return;
    const pick = (label, key, list, first) => {
      const el = document.createElement("select");
      for (const [v, n] of list)
        el.append(new Option(n, v, false, v === (c.props[key] ?? first)));
      el.onchange = () => {
        remember();
        c.props[key] = el.value;
        editedCircuit();
        renderPanel();
      };
      row(label, el);
    };
    if (Robots.programmable(c)) {
      button(box, "Program", () => RobotEdit.open(c), true);
      button(
        box,
        c.type === "mcu" ? "Start it again" : "Back to its start",
        () => {
          if (c.type === "mcu") Robots.load(c);
          else c.S = undefined;
        }
      );
    }
    if (c.type === "rover") {
      const el = document.createElement("input");
      el.type = "checkbox";
      el.checked = !!c.props.arm;
      el.onchange = () => {
        remember();
        c.props.arm = el.checked || undefined;
        renderPanel();
      };
      row("has an arm", el);
    }
    if (c.type === "robarm" || (c.type === "rover" && c.props.arm))
      pick(
        "hand",
        "hand",
        [
          ["claw", "two fingers"],
          ["magnet", "electromagnet"],
        ],
        "claw"
      );
    if (["crate", "rball", "rfloor"].includes(c.type)) {
      const el = stuffMenu(
        c.props.mat ??
          (c.type === "crate"
            ? "oak"
            : c.type === "rball"
              ? "rubber"
              : "concrete"),
        (s) => !["liquid", "gas"].includes(s.kind)
      );
      el.onchange = () => {
        remember();
        c.props.mat = el.value;
        renderPanel();
      };
      row("made of", el);
    }
    if (["crate", "rball", "tile"].includes(c.type))
      pick(
        c.type === "tile" ? "colour" : "painted",
        "paint",
        Object.entries(Robots.PAINT)
          .filter(([v]) => c.type !== "tile" || v !== "none")
          .map(([v, [, n]]) => [v, n]),
        c.type === "tile" ? "red" : "none"
      );
  };
  Robots.live = (c, out) => {
    if (c.type === "knob")
      return void out.push(`gives    ${(c.props.set / 20).toFixed(2)} V`);
    if (c.type === "sonar") {
      const S = ckt.at?.get(prefix() + c.id)?.S;
      return void out.push(
        `sees     ${S?.share >= 1 ? "nothing" : short(S?.d ?? 0, "m")}`
      );
    }
    if (!Robots.has(c) && c.type !== "mcu") return;
    const S = c.S,
      chip = S?.chip;
    if (Robots.programmable(c)) {
      out.push(
        S?.wrong
          ? `line ${S.wrong.line}: ${S.wrong.text}`
          : chip?.error
            ? `stopped at line ${chip.error.line}: ${chip.error.text}`
            : `program  ${chip?.state === "run" ? `at line ${chip.line}` : chip?.state === "done" ? "has ended" : "is off"}`
      );
      if (chip) out.push(`has run  ${Robots.steps(chip)}`);
    }
    if (S?.bot) {
      const R = S.bot;
      if (R.body.joint !== "fixed")
        out.push(
          `speed    ${tidy(R.body.vx)} m/s`,
          `leans    ${tidy(-R.body.a * (180 / PI))}°`
        );
      out.push(
        `battery  ${R.V?.toFixed(2)} V, ${R.amps.toFixed(1)} A`,
        `used     ${short(R.used * R.p.volts, "J")}`
      );
      if (R.arm) {
        const [who, F] = R.held(),
          [x, y] = R.handLocal();
        out.push(
          `hand at  ${x.toFixed(3)}, ${y.toFixed(3)} m`,
          who ? `holds    ${short(who.m, "kg")} with ${short(F, "N")}` : ""
        );
      }
      const hard = R.servos.filter((q) => q.full).length;
      if (hard)
        out.push(`${hard} motor${hard > 1 ? "s" : ""} at the most it can give`);
      if (Robots.slow) out.push("runs slower than real time");
    } else if (S?.tree) {
      const b = S.tree.bodies[0];
      out.push(
        `mass     ${short(b.m, "kg")}`,
        `speed    ${short(hypot(b.vx, b.vy), "m/s")}`
      );
    }
  };

  // ---------------------------------------------------------------- the parts list
  for (const [k, [name, props]] of Object.entries(Robots.PARTS)) {
    Hydro.PARTS[k] = {};
    if (Circuit.PARTS[k]) throw Error(`two parts are called ${k}`);
    Circuit.PARTS[k] = { name, props, pins: [], group: "Robots" };
  }
  const R = String.raw;
  const motion = [
    "How all of it moves",
    R`\mathbf{M}\left(\vec{q}\right)\ddot{\vec{q}}+\vec{c}\left(\vec{q},\dot{\vec{q}}\right)+\vec{G}\left(\vec{q}\right)=\vec{\tau}+\sum\mathbf{J}^{\mathsf{T}}\vec{F}`,
  ];
  const touch = [
    "Where it touches: a push, never a pull, and friction up to its limit",
    R`N\ge0,\qquad\left|F_{f}\right|\le\mu N`,
  ];
  const wheel = [
    "A wheel's motor, through gears of ratio n",
    R`V=Kn\omega+Ri,\qquad\tau=nKi`,
  ];
  const servo = [
    "A joint's motor pulls toward the angle it was told",
    R`\tau=k_{p}\left(\theta_{\text{goal}}-\theta\right)-k_{d}\dot{\theta},\qquad\left|\tau\right|\le\tau_{\max}\left(1-\frac{\left|\dot{\theta}\right|}{\omega_{0}}\right)`,
  ];
  const reach = [
    "The angles that bring the wrist to (x, y)",
    R`\cos\theta_{2}=\frac{x^{2}+y^{2}-\ell_{1}^{2}-\ell_{2}^{2}}{2\ell_{1}\ell_{2}}`,
  ];
  Object.assign(MATTER_EQS, {
    rover: [motion, wheel, touch],
    balancer: [
      motion,
      [
        "Left alone it falls; the higher its weight, the slower",
        R`\ddot{\varphi}\approx\frac{mgh}{I+mh^{2}}\,\varphi`,
      ],
      wheel,
    ],
    robarm: [motion, servo, reach, touch],
    walker: [motion, servo, reach, touch],
    driver: [
      [
        "The average of quick switching: the share d of the supply",
        R`V_{a}-V_{b}=dV-iR,\qquad i_{\text{supply}}=d\,i`,
      ],
    ],
  });
  Object.assign(CKT_HELP, {
    rover:
      "Both wheels have a motor. It sees ahead and behind, feels its tilt and bumps, and reads the colour under it.",
    balancer:
      "It has two wheels side by side, so only its program keeps it up. Pull it with the mouse and watch it catch itself.",
    robarm:
      "move_hand(x, y) takes the hand there: x in front of the arm's middle, y above its floor, in metres. It lifts what its motors can.",
    walker:
      "Legs 1 and 3 are at the front, 2 and 4 at the back; 3 and 4 are on the far side. foot(leg, x, y) sets a foot from its hip.",
    crate:
      "Its weight, grip, and whether a magnet lifts it come from what it is made of.",
    rball:
      "Rolls and bounces. What it is made of sets its weight, its grip, and whether a magnet lifts it.",
    rfloor: "Robots, boxes and balls stand on it. Turn it on end for a wall.",
    tile: "A rover's colour sensor sees it.",
    mcu: "Measures volts on A0 to A3 and gives 0 to 5 V on D0 to D7. write(0, 0.3) gives 30 %. A pin can light an LED; a motor needs a driver.",
    driver:
      "Turns two weak signals into the current a motor needs, either way round. Both the same: the motor brakes.",
    knob: "Set it here; the chip reads its volts.",
    sonar: "Its volts say how far the nearest robot, box or wall is.",
  });
  const wheels = (c, y) => {
    for (const x of [-0.7, 0.7]) {
      c.moveTo(x + 0.35, y);
      c.arc(x, y, 0.35, 0, 7);
    }
  };
  Object.assign(SYM, {
    rover(c) {
      c.rect(-1.2, -0.35, 2.4, 0.85);
      wheels(c, -0.6);
    },
    balancer(c) {
      c.rect(-0.35, -0.3, 0.7, 1.4);
      c.moveTo(0.45, -0.7);
      c.arc(0, -0.7, 0.45, 0, 7);
    },
    robarm(c) {
      c.rect(-1.3, -1.1, 0.8, 0.5);
      line(c, -0.9, -0.6, -0.5, 0.8);
      line(c, -0.5, 0.8, 0.8, 0.4);
      line(c, 0.8, 0.4, 0.8, 0);
      line(c, 0.5, 0, 1.1, 0);
      line(c, 0.5, 0, 0.5, -0.4);
      line(c, 1.1, 0, 1.1, -0.4);
    },
    walker(c) {
      c.rect(-1.2, 0.2, 2.4, 0.5);
      for (const x of [-0.9, 0.9]) {
        line(c, x, 0.2, x - 0.35, -0.4);
        line(c, x - 0.35, -0.4, x + 0.05, -1);
      }
    },
    crate(c) {
      c.rect(-0.8, -0.8, 1.6, 1.6);
      c.rect(-0.55, -0.25, 1.1, 0.5);
    },
    rball(c) {
      c.moveTo(0.8, 0);
      c.arc(0, 0, 0.8, 0, 7);
      line(c, 0, 0, 0.8, 0);
    },
    rfloor(c) {
      c.rect(-1.5, -0.2, 3, 0.4);
      for (let x = -1.3; x < 1.4; x += 0.45) line(c, x, -0.6, x + 0.3, -0.2);
    },
    tile(c) {
      line(c, -1.5, -0.3, 1.5, -0.3);
      c.rect(-0.7, -0.3, 1.4, 0.25);
    },
    mcu(c) {
      c.rect(-3, -4.2, 6, 8.4);
      for (const y of [3, 1, -1, -3]) line(c, -4, y, -3, y);
      for (let i = 0; i < 8; i++) line(c, 3, 3.5 - i, 4, 3.5 - i);
      c.rect(-1.1, -1.1, 2.2, 2.2);
    },
    driver(c) {
      c.rect(-2, -2, 4, 4);
      for (const s of [1, -1]) {
        line(c, -3, s, -2, s);
        line(c, 2, s, 3, s);
        line(c, 0, 2 * s, 0, 3 * s);
      }
      c.moveTo(-0.9, 1);
      c.lineTo(0.9, 0);
      c.lineTo(-0.9, -1);
      c.closePath();
    },
    knob(c, o) {
      const a = 3.9 - ((o?.props?.set ?? 50) / 100) * 4.7;
      c.moveTo(0.9, 0);
      c.arc(0, 0, 0.9, 0, 7);
      line(c, 0, 0, 0.8 * Math.cos(a), 0.8 * Math.sin(a));
      line(c, 0.9, 0, 2, 0);
    },
    sonar(c) {
      c.rect(-1, -0.7, 0.8, 1.4);
      line(c, -2, 0, -1, 0);
      for (const r of [0.5, 0.9, 1.3]) {
        c.moveTo(-0.2 + r * Math.cos(0.7), -r * Math.sin(0.7));
        c.arc(-0.2, 0, r, -0.7, 0.7);
      }
    },
  });
}

// ---------------------------------------------------------------- examples
{
  const note = (title, html) => (presetNote = { title, html });
  const floor = (w, y = 0, props = {}) =>
    addComp("rfloor", 0, y - 0.1, { w, h: 0.2, ...props });
  const show = (c, wide = true) =>
    wide &&
    innerWidth > 1100 &&
    setTimeout(() => ckt.comps.includes(c) && RobotEdit.open(c), 60);
  Object.assign(CIRCUIT_PRESETS, {
    "A rover that turns back"() {
      ckt.sun = 0;
      floor(5);
      for (const x of [-2.4, 2.4])
        addComp("rfloor", x, 0.25, { w: 0.2, h: 0.5 });
      addComp("tile", 1.2, 0, { w: 0.4, paint: "red" });
      addComp("crate", -1.6, 0.075, { w: 0.15, h: 0.15, mat: "poly" });
      const r = addComp("rover", -0.8, 0, {
        code: `# to the wall and back, slower on red
way = 1
while True:
    push = 55
    if colour() == RED:
        push = 25
        lamp(True)
    else:
        lamp(False)
    if way > 0 and distance() < 0.35:
        way = -1
    elif way < 0 and distance_back() < 0.35:
        way = 1
    drive(push * way)
    wait(0.02)`,
      });
      note(
        "A rover that turns back",
        `Its range finder sees the wall, its colour sensor the red patch. Both wheels have real motors: speed, current and battery come from their equations.
        <ul><li>Drag a block of the program, or change a number: it runs at once.</li><li>Pull the rover, or put a box in its way.</li></ul>`
      );
      show(r);
      return [-2.7, 2.7, -0.7, 2];
    },
    "A robot that balances"() {
      ckt.sun = 0;
      floor(6);
      const r = addComp("balancer", 0, 0, {
        code: `# leaning forwards? then drive forwards, under the fall
place = 0
while True:
    if time() % 16 > 8:
        place = 1
    else:
        place = -1
    x = max(-0.3, min(0.3, travelled() - place))
    push = 9 * tilt() + 1.1 * tilt_rate()
    drive(push + 45 * speed() + 40 * x)
    wait(0.005)`,
      });
      note(
        "A robot that balances",
        `One pair of wheels, so it falls without its program. 200 times a second it reads its tilt and drives under itself. To move, it first leans.
        <ul><li>Pull it over: it catches itself, up to a point.</li><li>Take away <code>1.1 * tilt_rate()</code> and it begins to swing.</li></ul>`
      );
      show(r);
      return [-2, 2, -0.5, 1.6];
    },
    "An arm that sorts by colour"() {
      ckt.sun = 0;
      floor(4);
      const paint = ["red", "blue", "red", "blue"];
      paint.forEach((p, i) =>
        addComp("crate", 0.4 + 0.15 * i, 0.04, {
          w: 0.08,
          h: 0.08,
          deep: 0.08,
          paint: p,
        })
      );
      const a = addComp("robarm", 0, 0, {
        code: `# red ones go in one tower, blue ones in the other
red = 0
blue = 0

def put(x, n):
    move_hand(hand_x(), 0.55)
    move_hand(x, 0.55)
    move_hand(x, 0.045 + 0.08 * n)
    grip(0)
    move_hand(x, 0.55)

for i in range(4):
    x = 0.4 + 0.15 * i
    move_hand(x, 0.3)
    move_hand(x, 0.045)
    c = colour()
    grip(60)
    print("box", i + 1, "weighs", weight())
    if c == RED:
        put(-0.45, red)
        red += 1
    else:
        put(-0.65, blue)
        blue += 1
print("done")`,
      });
      note(
        "An arm that sorts by colour",
        `The hand holds a box by friction alone: too little grip, and it slips out. Every joint's motor carries what is beyond it.
        <ul><li>Lower the 60 newtons in <code>grip(60)</code> to 1.</li><li>Make a box of tungsten, and see which motor gives up first.</li></ul>`
      );
      show(a);
      return [-1.3, 1.4, -0.4, 1.35];
    },
    "A magnet that picks out the iron"() {
      ckt.sun = 0;
      floor(4);
      ["Al", "steel", "oak", "Fe", "brass"].forEach((mat, i) =>
        addComp("crate", 0.36 + 0.13 * i, 0.03, {
          w: 0.06,
          h: 0.06,
          deep: 0.06,
          mat,
        })
      );
      const a = addComp("robarm", 0, 0, {
        hand: "magnet",
        code: `# tries every box: only iron and steel stay on the magnet
found = 0
for i in range(5):
    x = 0.36 + 0.13 * i
    move_hand(x, 0.25)
    move_hand(x, 0.064)
    magnet(True)
    move_hand(x, 0.4)
    if holding() > 1:
        found += 1
        print("box", i + 1, "is iron:", weight(), "kg")
        move_hand(-0.4 - 0.12 * found, 0.4)
        move_hand(-0.4 - 0.12 * found, 0.075)
    magnet(False)
print("found", found)`,
      });
      note(
        "A magnet that picks out the iron",
        `The magnet's pull depends on the material, and falls quickly with the gap: \\(F=\\frac{B^{2}A}{2\\mu_{0}}\\) where they touch. Aluminium, wood and brass stay behind.
        <ul><li>Click a box and change what it is made of.</li></ul>`
      );
      show(a);
      return [-1.2, 1.4, -0.4, 1.35];
    },
    "A robot that walks"() {
      ckt.sun = 0;
      floor(8);
      const r = addComp("walker", -2, 0, {});
      note(
        "A robot that walks",
        `Eight motors, four feet. One foot at a time swings forwards while the other three push back, so its weight always lies between feet on the ground.
        <ul><li>Change <code>beat</code> to walk faster, <code>stride</code> to step further.</li><li>Pull it while it walks.</li></ul>`
      );
      show(r);
      return [-3, 2, -0.8, 1.7];
    },
    "A small computer runs a circuit"() {
      ckt.sun = 0;
      const u = ckt.u,
        at = (type, x, y, p = {}, r = 0) => {
          const c = addComp(type, x * u, y * u, p);
          c.r = r;
          return c;
        };
      const chip = at("mcu", 0, 0, {
          code: `# the knob sets the speed: middle is still, left is backwards
while True:
    turn = read(0) / 2.5 - 1
    write(0, max(0, turn))
    write(1, max(0, -turn))
    # the lamp warns when something is near
    if read(1) < 1.5:
        write(3, time() * 4 % 2 < 1)
    else:
        write(3, 0)
    wait(0.02)`,
        }),
        knob = at("knob", -10, 3, { set: 80 }),
        eye = at("sonar", -9, -9, { far: 2 }),
        drv = at("driver", 12, 2.5),
        bat = at("battery", 19, 8, { eps: 12, r: 0.1 }, 3),
        mo = at("motor", 21, 1, { K: 0.05, J: 0.002, R: 1 }),
        g1 = at("ground", 12, -3),
        g2 = at("ground", 19, 4),
        res = at("resistor", 9, -4, { R: 150 }),
        led = at("led", 15, -4),
        g3 = at("ground", 18, -7);
      const names = Circuit.namesOf(chip),
        D = (k) => names.indexOf("D" + k);
      addWire([knob, 0], [chip, 0]);
      addWire([eye, 0], [chip, 1]);
      addWire([chip, D(0)], [drv, 0]);
      addWire([chip, D(1)], [drv, 1]);
      addWire([drv, 2], [bat, 0]);
      addWire([bat, 1], [g2, 0]);
      addWire([drv, 3], [g1, 0]);
      addWire([drv, 4], [mo, 0]);
      addWire([drv, 5], [mo, 1]);
      addWire([chip, D(3)], [res, 0]);
      addWire([res, 1], [led, 0]);
      addWire([led, 1], [g3, 0]);
      const y = -13 * u;
      addComp("rfloor", 0, y - 0.1, { w: 9, h: 0.2 });
      addComp("rfloor", 4.2, y + 0.25, { w: 0.2, h: 0.5 });
      eye.y = y + 0.18;
      eye.x = -2.4;
      addComp("rover", 1, y, {
        code: "while True:\n    while distance() > 0.4:\n        drive(60)\n        wait(0.02)\n    while distance_back() > 0.4:\n        drive(-60)\n        wait(0.02)",
      });
      note(
        "A small computer runs a circuit",
        `The chip reads two voltages and gives others. The driver turns its weak signal into the motor's current; the range finder sees the rover, and the LED blinks when it is near.
        <ul><li>Click the knob and change its number.</li><li>Click the chip, then <b>Program</b>.</li></ul>`
      );
      return [-3.6, 6, -4, 3];
    },
  });
}
