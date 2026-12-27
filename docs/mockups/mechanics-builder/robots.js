/*
 * Robots on the page. A robot is whatever pieces are joined together: bars, plates and wheels,
 * the joints and motors where they overlap, and a battery, a computer and sensors screwed on.
 * The ready made ones are lists of the same pieces. Around them: floors, boxes, balls and
 * colours on the ground. robot-core.js puts them together and moves them all.
 */
const Robots = (() => {
  const { sin, cos, abs, max, min, hypot, PI } = Math;
  const num = (label, unit, def, lo) => ({ label, unit, def, min: lo ?? 0 });
  const Core = RobotCore,
    Lang = RobotLang,
    H = 1 / 2000;
  const PAINT = {
    none: [0, "none", null],
    red: [1, "red", "#e0564a"],
    green: [2, "green", "#4fae62"],
    blue: [3, "blue", "#4b83d6"],
    yellow: [4, "yellow", "#e8c33c"],
    black: [5, "black", "#2d3340"],
    // these two mean nothing to a colour eye
    white: [0, "white", "#f4f1e8"],
    orange: [0, "orange", "#e9a63a"],
  };
  const turn = { deg: num("turned by", "°", 0, -360) },
    limits = {
      lo: num("turns no further than", "° back", -180, -180),
      hi: num("and", "° on", 180, 0),
    };
  /** what a robot is made of */
  const PIECES = {
    rbar: [
      "Bar or plate",
      {
        w: num("length", "m", 0.4, 0.01),
        h: num("height", "m", 0.05, 0.005),
        deep: num("depth into the page", "m", 0.05, 0.001),
        wall: num("wall, if hollow (0: solid)", "m", 0.004, 0),
        ...turn,
      },
    ],
    rwheel: [
      "Wheel",
      {
        R: num("radius", "m", 0.09, 0.01),
        wide: num("width", "m", 0.04, 0.005),
        wall: num("tyre thickness (0: solid)", "m", 0.018, 0),
      },
    ],
    hinge: [
      "Hinge",
      {
        k: num("spring", "N·m/rad", 0),
        c: num("rubbing", "N·m·s/rad", 0),
        ...limits,
      },
    ],
    hingemotor: [
      "Hinge motor",
      {
        top: num("greatest twist", "N·m", 30, 0.1),
        rate: num("turns at", "rad/s", 5, 0.1),
        ...limits,
      },
    ],
    wheelmotor: [
      "Wheel motor",
      {
        gear: num("gears: motor turns a wheel turn", "", 30, 1),
        K: num("motor constant", "V·s", 0.02, 0.001),
        ohm: num("winding", "Ω", 1.2, 0.05),
      },
    ],
    slidemotor: [
      "Slide motor",
      {
        way: num("slides as far as", "m", 0.1, 0.005),
        F: num("greatest push", "N", 100, 1),
        ...turn,
      },
    ],
    weld: ["Weld", {}],
    bolt: ["Bolt to the ground", {}],
  };
  const SCREWED = {
    rbattery: [
      "Robot battery",
      { volts: num("volts", "V", 12, 1), Wh: num("holds", "W·h", 100, 1) },
    ],
    brain: ["Robot computer", { noise: num("sensor noise", "times", 1) }],
    rlamp: ["Robot lamp", {}],
    rmagnet: [
      "Lifting magnet",
      { F: num("holds steel with", "N", 180, 1), ...turn },
    ],
    eye: ["Range finder", { ...turn }],
    coloureye: ["Colour and metal eye", { ...turn }],
    gyro: ["Tilt sensor", {}],
    bumper: ["Bumper", { ...turn }],
  };
  const KITS = {
    rover: "Rover",
    armrover: "Rover with an arm",
    balancer: "Balancing robot",
    robarm: "Robot arm",
    walker: "Walking robot",
    strider: "Walking machine, one motor",
  };
  const PARTS = {
    ...PIECES,
    ...SCREWED,
    crate: [
      "Loose box",
      {
        w: num("width", "m", 0.1, 0.01),
        h: num("height", "m", 0.1, 0.01),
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
  const isPiece = (c) => c.type in PIECES || c.type in SCREWED;
  const isJoint = (c) => Core.JOINTS.has(c.type);
  const programmable = (c) => c.type === "brain" || c.type === "mcu";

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
  const RAIL = 0.03; // m, how thick the rail of a track is
  /** the rail of a track as thin pieces; what lies on its upper side rubs with the track's own μ */
  function railOf(c) {
    return Extra.rails(c).flatMap((row) =>
      row.slice(1).map((b, i) => {
        const a = row[i],
          L = hypot(b[0] - a[0], b[1] - a[1]) || 1,
          x = ((b[1] - a[1]) / L) * RAIL,
          y = ((a[0] - b[0]) / L) * RAIL;
        return Core.fixed([[a[0] + x, a[1] + y], [b[0] + x, b[1] + y], b, a], {
          mu: c.props.mu,
          of: c,
        });
      })
    );
  }
  /** the floors, walls and tracks as bars and soft blocks meet them: each side with its way out */
  let sidesOf = { list: null, sides: [] };
  function sides() {
    if (sidesOf.list === world.still) return sidesOf.sides;
    const out = [];
    for (const S of world.still) {
      if (S.ground || !S.of) continue;
      const [{ pts, n }] = S.world,
        rail = S.of.type === "track",
        box = [];
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % 4],
          [nx, ny] = n[i],
          s = [a, b].map(([x, y]) => ny * x - nx * y),
          c = pts[(i + 2) % 4];
        if (rail && i & 1) return; // its pieces go on in each other
        box.push({
          box,
          nx,
          ny,
          d: nx * a[0] + ny * a[1],
          mu: S.mu,
          lo: min(...s),
          hi: max(...s),
          thick: nx * (a[0] - c[0]) + ny * (a[1] - c[1]),
        });
      });
      out.push(...box);
    }
    sidesOf = { list: world.still, sides: out };
    return out;
  }
  const STILL = new Set([
    "rfloor",
    "slope",
    "wall",
    "tile",
    "track",
    "tub",
    "wtank",
    "vacuum",
  ]);
  /** the ground of the machines, sloped blocks, tubs and floors: whatever stands still */
  function stillThings() {
    const out = [];
    for (const c of ckt.comps)
      if (c.type === "rfloor") out.push(floorPiece(c));
      else if (c.type === "track") out.push(...railOf(c));
      else if (Frames.deck(c)) {
        const a = (c.props.deg * PI) / 180,
          w = c.props.w / 2,
          at = (x, y) => [
            c.x + cos(a) * x - sin(a) * y,
            c.y + sin(a) * x + cos(a) * y,
          ];
        const S = Core.fixed(
          c.type === "wall"
            ? [
                at(-w, -c.props.thick / 200),
                at(w, -c.props.thick / 200),
                at(w, c.props.thick / 200),
                at(-w, c.props.thick / 200),
              ]
            : [at(-w, -0.25), at(w, -0.25), at(w, 0), at(-w, 0)],
          {
            mu: c.props.mu,
          }
        );
        Object.assign(S, { slope: c, off: [0, 0], base: S.world[0].pts.map((p) => [...p]), mid: [S.X, S.Y] }); // prettier-ignore
        out.push(S);
      }
    // the machines and the bars meet these walls by themselves (meet.js)
    for (const s of Meet.slabs())
      out.push({ ground: true, ...Core.fixed(s, { mu: 0.4 }) });
    for (const p of parts)
      if (p.type === "ground") {
        const y = p.props.y;
        out.push({
          ground: true,
          ...Core.fixed(
            [
              [-500, y - 9],
              [500, y - 9],
              [500, y],
              [-500, y],
            ],
            { mu: p.props.mu ?? 0.5 }
          ),
        });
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
  // ---------------------------------------------------------------- putting them together
  let robots = [], // {bot, comps, main, key}
    pieceKey = "";
  const madeOf = (c) => stuffOf(c, c.type === "rwheel" ? "rubber" : "Al");
  /** a ready made robot as pieces, standing on what is below it; gives its computer */
  function kit(type, x, y, { code, arm, hand } = {}) {
    const list = Core.KITS[type === "armrover" ? "rover" : type]({
        code,
        hand,
        arm: arm || type === "armrover",
      }),
      made = list.map(([t, X, Y, p]) => addComp(t, x + X, y + Y, { ...p }));
    return made.find((c) => c.type === "brain");
  }
  /** all of one robot, from any piece of it */
  const robotOf = (c) => c.S?.asm ?? null;
  const matesOf = (c) => (sync(), robotOf(c)?.comps ?? [c]);
  function assemble(mine) {
    const list = mine.filter(isPiece);
    // undo makes every part anew under its old number, with the motion it had: the robots go over to those
    const byId = new Map(list.map((c) => [c.id, c]));
    for (const R of robots)
      if (
        R.comps.some((c) => byId.get(c.id) !== c) &&
        R.comps.every((c) => byId.get(c.id)?.S?.asm === R)
      ) {
        R.comps = R.comps.map((c) => byId.get(c.id));
        for (const q of R.bot.pieces) q.c = byId.get(q.id) ?? q.c;
        R.bot.tree.comp = R.main = byId.get(R.main.id);
      }
    const key = list.map((c) => c.id + keyOf(c)).join("|");
    const whole = (R) => R.comps.every((c) => c.S?.asm === R);
    if (key !== pieceKey || !robots.every(whole)) {
      pieceKey = key;
      const was = robots;
      robots = [];
      const sets = Core.gather(list.map((c) => Core.piece(c, madeOf))),
        fresh = [];
      const held = new Set();
      for (const set of sets) {
        const k = set.map((q) => q.id + keyOf(q.c)).join("|"),
          old = was.find((R) => R.key === k && whole(R));
        for (const q of set) held.add(q.c);
        if (old) {
          robots.push(old);
          continue;
        }
        const bot = new Core.Robot(set, world),
          comps = set.map((q) => q.c),
          main = bot.brain?.c ?? comps[0],
          R = { key: k, bot, comps, main };
        for (const q of set) q.c.S = { asm: R, q, tree: bot.tree };
        main.S.bot = bot;
        bot.tree.comp = main;
        robots.push(R);
        fresh.push(R);
      }
      // a joint that lies on nothing
      for (const c of list) if (!held.has(c)) c.S = undefined;
      const now = new Set(robots.map((R) => R.bot.tree));
      world.trees = world.trees.filter((T) => !T.robot || now.has(T));
      for (const R of fresh) if (R.bot.brain) load(R.main);
    }
    for (const R of robots) {
      if (!world.trees.includes(R.bot.tree)) world.trees.push(R.bot.tree);
      // undo brings an older program back without touching a piece: the chip must run what is shown
      if (R.bot.brain && R.main.S.code !== codeOf(R.main)) load(R.main);
    }
  }
  /** what older files and lists call one part becomes its pieces */
  function unpackKits() {
    for (const c of [...ckt.comps])
      if (c.type in KITS) {
        ckt.comps.splice(ckt.comps.indexOf(c), 1);
        kit(c.type, c.x, floorUnder(c.x, c.y) ?? c.y, c.props);
      }
  }
  function build(c) {
    const p = c.props;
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
    if (ckt.comps.some((c) => c.type in KITS)) unpackKits();
    const mine = ckt.comps.filter(has);
    if (!mine.length) {
      world.trees = [];
      robots = [];
      pieceKey = "";
    }
    const now =
      mine
        .concat(ckt.comps.filter((c) => STILL.has(c.type)))
        .filter((c) => STILL.has(c.type) || c.type === "tile")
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
          floorUnder(c.x, c.y) ?? c.y,
        ]);
    }
    // floors that were pushed or carried elsewhere (frames.js)
    for (const S of world.still) {
      const F = S.slope?.S?.go;
      if (!F) continue;
      [S.vx, S.vy] = F.v[0] || F.v[1] ? F.v : [undefined, undefined];
      if (S.off[0] === F.at[0] && S.off[1] === F.at[1]) continue;
      S.off = [...F.at];
      S.X = S.mid[0] + F.at[0];
      S.Y = S.mid[1] + F.at[1];
      S.span = undefined;
      S.world[0].pts.forEach((p, i) => {
        p[0] = S.base[i][0] + F.at[0];
        p[1] = S.base[i][1] + F.at[1];
      });
    }
    world.trees = world.trees.filter(
      (T) => T.comp && T.comp.S?.tree === T && ckt.comps.includes(T.comp)
    );
    for (const c of mine) {
      if (["rfloor", "tile"].includes(c.type) || isPiece(c)) continue;
      const key = keyOf(c);
      if (c.S?.tree && c.S.key === key) {
        c.S.tree.comp = c;
        if (!world.trees.includes(c.S.tree)) world.trees.push(c.S.tree);
        continue;
      }
      const old = c.S;
      world.trees = world.trees.filter((T) => T !== old?.tree);
      c.S = Object.assign(build(c), { key, own: true });
      c.S.tree.comp = c;
      world.trees.push(c.S.tree);
    }
    assemble(mine);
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
    c.type === "mcu" ? MCU_API : (robotOf(c)?.bot.api() ?? MCU_API.slice(0, 2));
  const START = {
    rover:
      "# drives until something is near, then backs away\nwhile True:\n    if distance() < 0.4:\n        drive(-50)\n        wait(1)\n    else:\n        drive(50)\n    wait(0.05)",
    balancer:
      "# leaning forwards? then drive forwards, under the fall\nplace = 0\nwhile True:\n    x = max(-0.3, min(0.3, travelled() - place))\n    push = 6 * tilt() + 0.8 * tilt_rate()\n    drive(push + 100 * speed() + 180 * x)\n    wait(0.005)",
    robarm:
      "# up and down\nwhile True:\n    move_hand(0.6, 0.5)\n    move_hand(0.6, 0.2)",
    walker:
      "# each foot pushes back for 3/4 of the beat, then swings forwards\nstride = 0.12\nbeat = 0.8\nlate = [0, 0.5, 0.75, 0.25]\n\ndef step(leg, p):\n    if p < 0.75:\n        foot(leg, stride * (0.5 - p / 0.75), -0.32)\n    else:\n        u = (p - 0.75) / 0.25\n        foot(leg, stride * (u - 0.5), -0.32 + 0.06 * sin(180 * u))\n\nwhile True:\n    for i in range(4):\n        step(i + 1, (time() / beat + late[i]) % 1)\n    wait(0.01)",
    mcu: "# blinks what is on D0\nwhile True:\n    write(0, 1)\n    wait(0.5)\n    write(0, 0)\n    wait(0.5)",
  };
  /** what a new computer does, by what the robot has */
  function firstCode(c) {
    if (c.type === "mcu") return START.mcu;
    const R = robotOf(c)?.bot;
    if (R?.legs.length === 4) return START.walker;
    if (R?.arm?.links.length) return START.robarm;
    if (R?.motors.length === 1 && R.gyro) return START.balancer;
    if (R?.motors.length && R.ahead) return START.rover;
    if (R?.motors.length)
      return "# there and back\nwhile True:\n    drive(40)\n    wait(2)\n    drive(-40)\n    wait(2)";
    if (R?.servos.length)
      return "# there and back: 0 is how it was drawn\nwhile True:\n    joint(1, 40)\n    wait(1)\n    joint(1, 0)\n    wait(1)";
    return 'print("ready")';
  }
  const codeOf = (c) => c.props.code ?? firstCode(c);
  /** the part each word needs */
  const NEEDS = {
    drive: "a wheel motor",
    motor: "a second wheel motor",
    speed: "a wheel on a wheel motor",
    travelled: "a wheel on a wheel motor",
    distance: "a range finder",
    distance_back: "a range finder that looks backwards",
    look: "a second range finder",
    tilt: "a tilt sensor",
    tilt_rate: "a tilt sensor",
    bumped: "a bumper",
    colour: "a colour eye",
    colour_at: "a second colour eye",
    iron: "a colour and metal eye",
    lamp: "a robot lamp",
    move_hand:
      "a hand (a magnet, or two slide motors that face each other) on hinge motors",
    grip: "two slide motors that face each other",
    magnet: "a lifting magnet",
    joint: "a hinge motor",
    angle: "a hinge motor",
    foot: "a leg: two hinge motors, one after the other",
    foot_down: "a leg: two hinge motors, one after the other",
    slide: "a slide motor",
    slid: "a slide motor",
  };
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
      const word = /cannot do “(\w+)”/.exec(e.message)?.[1];
      S.wrong = {
        line: e.line,
        text: NEEDS[word]
          ? `Nothing on this robot can do “${word}”: it needs ${NEEDS[word]}.`
          : e.message,
      };
    }
    if (S.bot) {
      S.bot.motors.forEach((M) => (M.duty = 0));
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
    floor: (x, y) =>
      world.tiles?.findLast(
        ([a, b, , top]) => x >= a && x <= b && abs(y - top) < 0.02
      )?.[2] ?? 0,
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
        return (B?.t ?? 0) - chip.began;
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
  // ---------------------------------------------------------------- one line at a time, and a look at the sensors
  let stopHere = false,
    waits = false; // stopped after a line: what is left of the frame does not count
  /** runs this part's program to its next line, and the world as long as that takes; then all of it waits */
  function nextLine(c) {
    if (!c.S?.chip || c.S.chip.state !== "run") load(c);
    const chip = c.S?.chip;
    if (!chip) return false;
    chip.oneLine(() => {
      stopHere = waits = true;
      playing = false;
      syncPlay();
    });
    playing = true;
    waits = false;
    syncPlay();
    return true;
  }
  /** what a sensor says now, without its noise and without the program noticing: a number, or null */
  function peek(c, name) {
    const args =
        (apiOf(c).find((a) => a[0] === name)?.[1] ?? 0)
          ? [name === "read" ? 0 : 1]
          : [],
      chip = { sleep() {}, owe: 0 };
    chip.began = c.S?.chip?.began;
    if (c.type === "mcu") {
      if (!ckt.board || !c.S) return null;
      chip.began ??= ckt.board.t;
      return pinsDo(c, name, args, chip);
    }
    const bot = robotOf(c)?.bot;
    if (!bot?.alive) return null;
    chip.began ??= bot.world.t;
    const { seed, beam } = bot,
      { noise } = bot.p;
    bot.p.noise = 0;
    const r = bot.call(name, args, chip, envOf());
    bot.p.noise = noise;
    Object.assign(bot, { seed, beam });
    return r;
  }
  /** before each step of the electricity */
  function chips(h) {
    for (const c of ckt.comps)
      if (c.type === "mcu") {
        if ((!c.S?.chip && !c.S?.wrong) || c.S.code !== codeOf(c)) load(c);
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
  // whose program is next in this step; a program that is stopped after a line leaves the rest for later
  let nextBot = 0;
  /** what touched what in the last frame: sums over its steps, for the arrows */
  const pushes = new Map();
  /** the outside forces on a robot, each at its place: its weight and what every contact gives, N */
  function forcesOn(bot) {
    const own = bot.tree.bodies,
      m = own.reduce((s, b) => s + b.m, 0),
      at = ["X", "Y"].map((k) => own.reduce((s, b) => s + b.m * b[k], 0) / m),
      list = [];
    for (const p of pushes.values())
      for (const [b, s] of [
        [p.A, -1],
        [p.B, 1],
      ])
        if (own.includes(b) && !own.includes(s > 0 ? p.A : p.B)) {
          const N = (s * p.fn) / pushes.k,
            f = (s * p.ft) / pushes.k,
            r = [p.x / p.n, p.y / p.n];
          list.push({ kind: "N", at: r, F: [N * p.nx, N * p.ny] });
          list.push({ kind: "f", at: r, F: [-f * p.ny, f * p.nx] });
        }
    return { m, at, weight: [0, -m * world.g], list };
  }
  /** what machines and boxes push a floor with, on average in the last frame, and how heavy they are */
  function pushOn(c) {
    let fx = 0,
      fy = 0;
    if (pushes.k)
      for (const p of pushes.values())
        for (const [who, s] of [
          [p.A, -1],
          [p.B, 1],
        ])
          if (who.slope === c) {
            fx += (s * (p.fn * p.nx - p.ft * p.ny)) / pushes.k;
            fy += (s * (p.fn * p.ny + p.ft * p.nx)) / pushes.k;
          }
    return [fx, fy, Math.hypot(fx, fy) / Math.max(1, g)];
  }
  function step(dt) {
    const mine = sync();
    // eyes see carts, bars and blocks too
    world.sight =
      robots.some(({ bot }) => bot.eyes?.length) ||
      ckt.comps.some((c) => c.type === "sonar")
        ? RobotTouch.sight()
        : [];
    // machines also meet bars, soft blocks and slopes where there is no robot
    if (!world.trees.length && !RobotTouch.meets(world.still)) {
      world.guests = [];
      world.touch.length = 0;
      owe = 0;
      return Meet.robots([], 0);
    }
    if (waits && !playing) return;
    waits = false;
    const t0 = performance.now();
    world.g = g;
    world.close = RobotTouch.within(world.still, world.trees);
    owe += dt;
    let k = 0;
    slow = false;
    if (Math.floor((owe + dt) / H + 1e-9)) {
      pushes.clear();
      pushes.k = 0;
    }
    const K = Math.floor(owe / H + 1e-9);
    // what did not fit in this frame stays owed, and the whole sheet slows until it is done
    if (K) owe = max(0, owe - RobotTouch.run(world, K, H, one, dt) * H);
    function one() {
      for (; nextBot < robots.length; nextBot++) {
        const { bot, main } = robots[nextBot];
        // no battery, no computer
        if (main.S.chip && bot.alive) main.S.chip.run(world.t, H);
        if (stopHere) {
          // a single line is done: nothing else moves either, and nothing is owed
          stopHere = false;
          owe = k * H;
          return false;
        }
        bot.plan(H);
        bot.act(H);
      }
      nextBot = 0;
      Meet.robots(world.trees, H);
      Locking.push(world.trees, H);
      world.step(H);
      for (const c of world.touch) {
        const p = pushes.get(c.key) ?? { n: 0, x: 0, y: 0, fn: 0, ft: 0 };
        pushes.set(c.key, p);
        Object.assign(p, { A: c.A, B: c.B, nx: c.nx, ny: c.ny });
        p.n++;
        for (const w of ["x", "y", "fn", "ft"]) p[w] += c[w];
      }
      pushes.k = (pushes.k ?? 0) + 1;
      // the bodies stand where they were as this step began, until they are placed again
      Scope.inner("robot", owe - k * H);
      for (const T of world.trees)
        for (const b of T.bodies) b.F[0] = b.F[1] = b.F[2] = 0;
      if (hand) pull();
      if (!(++k % 8) && performance.now() - t0 > 14) {
        slow = k < K;
        if (slow) Pace.late((K - k) * H);
        return !slow;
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
    Scope.inner("robot", owe);
    for (const B of Frames.net.shared ?? []) Scope.inner("frame", owe, B);
    ms = performance.now() - t0;
  }
  /** the bars and blocks a robot is close to, and the blocks those lean on */
  function leansOn(touching) {
    const list = RobotTouch.shared(world.trees),
      soft = list.length && env.collide ? touching() : [];
    if (soft.some(([B]) => list.includes(B)))
      for (const [B] of soft) if (!list.includes(B)) list.push(B);
    return list;
  }
  const mark = () =>
    (world.trees.length || world.still.length || Frames.net.bodies.length) &&
    RobotTouch.mark();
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
      b.world.some((w) => Core.covers(w, x, y, grow))
    );
  /** where a piece has got to: x, y, angle */
  function poseOf(c) {
    const q = c.S?.q,
      a = (((c.props.deg ?? 0) + 90 * (c.r ?? 0)) * PI) / 180,
      b = q && (q.b ?? q.on?.find((s) => s.b)?.b);
    return b ? [...c.S.asm.bot.spot(b, c.x, c.y), a + b.a] : [c.x, c.y, a];
  }
  /** half its length and height */
  function halfOf(c) {
    if (c.type === "rwheel") return [c.props.R, c.props.R];
    if (c.type === "rbar") return [c.props.w / 2, c.props.h / 2];
    if (isJoint(c)) return [0.02, 0.02];
    const [, w, h] = Core.DEVICES[c.type](c.props);
    return [w / 2, h / 2];
  }
  function inside(c, at) {
    const k = 0.15 * ckt.u;
    if (isPiece(c)) {
      const [x, y, a] = poseOf(c),
        dx = at[0] - x,
        dy = at[1] - y,
        [w, h] = halfOf(c),
        // a finger's width on the page, whatever the zoom
        px = (view[1] - view[0]) / Math.max(400, calcHost.clientWidth);
      if (c.type === "rwheel") return hypot(dx, dy) < w + 2 * px;
      if (isJoint(c)) return hypot(dx, dy) < max(w, 9 * px);
      return (
        abs(cos(a) * dx + sin(a) * dy) < max(w, 6 * px) &&
        abs(cos(a) * dy - sin(a) * dx) < max(h, 6 * px)
      );
    }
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
  /** loose things that are only near the finger give way to one that it is on */
  function touched(list, at) {
    const on = list.filter((c) => c.S?.tree && !isPiece(c) && under(c, at, 0));
    return on.length
      ? list.filter((c) => !c.S?.tree || isPiece(c) || on.includes(c))
      : list;
  }
  const depth = (c) => ({ near: 1, far: -1 })[c.props.layer] ?? 0;
  /** of the pieces under the finger: joints first, then what is screwed on, then what is in front */
  function topmost(list) {
    const rank = (c) =>
      (isJoint(c) ? 20 : c.type in SCREWED ? 10 : 0) + depth(c);
    const mine = list.filter(isPiece);
    return mine.length
      ? mine.reduce((a, b) => (rank(b) > rank(a) ? b : a))
      : null;
  }
  // ---------------------------------------------------------------- building by hand
  const fine = (x) => Math.round(x * 200) / 200;
  /** spots a joint likes: ends and middles of bars, middles of wheels, and other joints */
  function spots(c) {
    if (isJoint(c)) return [[c.x, c.y]];
    if (c.type === "rwheel") return [[c.x, c.y]];
    if (c.type !== "rbar") return [];
    const a = (((c.props.deg ?? 0) + 90 * (c.r ?? 0)) * PI) / 180,
      l = max(0, c.props.w / 2 - c.props.h / 2);
    return [-l, 0, l].map((s) => [c.x + s * cos(a), c.y + s * sin(a)]);
  }
  /** moves what was just set down so that its joints and ends meet what is near */
  function settle(moved, reach = 12) {
    const list = moved.filter(isPiece);
    if (!list.length) return;
    const px = (view[1] - view[0]) / Math.max(400, calcHost.clientWidth),
      rest = ckt.comps.filter((c) => isPiece(c) && !moved.includes(c));
    let best = null;
    for (const c of list)
      for (const [x, y] of spots(c))
        for (const o of rest) {
          if (isJoint(c) && isJoint(o)) continue;
          for (const [X, Y] of spots(o)) {
            const d = hypot(X - x, Y - y);
            if (d < reach * px && (!best || d < best[0]))
              best = [d, X - x, Y - y];
          }
        }
    if (best)
      for (const c of moved) {
        c.x += best[1];
        c.y += best[2];
      }
  }
  /**
   * A robot that is put down on another would grow together with it, since pieces that overlap at a
   * joint are joined. A copy of several pieces goes beside what is there, to the nearer side.
   */
  function beside(moved) {
    const list = moved.filter((c) => isPiece(c) && !isJoint(c)),
      box = (c, [x, y, a]) => {
        const [w, h] = halfOf(c),
          X = abs(w * cos(a)) + abs(h * sin(a)),
          Y = abs(w * sin(a)) + abs(h * cos(a));
        return [x - X, x + X, y - Y, y + Y];
      },
      drawn = (c) => [c.x, c.y, ((c.props.deg ?? 0) * PI) / 180];
    if (list.length < 2) return;
    const mine = list.map((c) => box(c, drawn(c))),
      rest = ckt.comps
        .filter((c) => isPiece(c) && !isJoint(c) && !moved.includes(c))
        // where it stands now, and where it goes back to
        .flatMap((c) => [box(c, poseOf(c)), box(c, drawn(c))])
        .concat(
          // boxes, balls and walls; what only stands on the floor is not in it
          ckt.comps
            .filter((c) => ["crate", "rball", "rfloor"].includes(c.type))
            .map((c) => {
              const { w, h, r, deg = 0 } = c.props,
                a = (deg * PI) / 180,
                X = r ?? (abs(w * cos(a)) + abs(h * sin(a))) / 2,
                Y = r ?? (abs(w * sin(a)) + abs(h * cos(a))) / 2,
                [x, y] = c.S?.tree?.bodies[0]
                  ? [c.S.tree.bodies[0].X, c.S.tree.bodies[0].Y]
                  : [c.x, c.y];
              return [x - X, x + X, y - Y + 0.005, y + Y - 0.005];
            })
        ),
      clear = 0.03;
    const way = (s) => {
      let d = 0;
      for (let go = true, n = 0; go && n < 500; n++) {
        go = false;
        for (const p of mine)
          for (const q of rest)
            if (
              p[0] + d < q[1] &&
              p[1] + d > q[0] &&
              p[2] < q[3] &&
              p[3] > q[2]
            ) {
              d = s > 0 ? q[1] - p[0] + clear : q[0] - p[1] - clear;
              go = true;
            }
      }
      return d;
    };
    const [r, l] = [way(1), way(-1)],
      d = r <= -l ? r : l;
    for (const c of moved) c.x += d;
  }
  /** building is done with the clock stopped, on robots as they were drawn */
  function halt() {
    if (playing) {
      playing = false;
      syncPlay();
      toast("Paused while you build. Press Play to let it go.");
    }
    for (const c of ckt.comps) if (isPiece(c)) c.S = undefined;
  }
  const isBolted = (c) => isJoint(c) && !c.S?.q?.on.length;
  /** where a piece is and how fast it goes: [x, y, vx, vy] */
  function motion(c) {
    const T = c.S?.tree;
    if (!T?.n) return null;
    const b =
      c.S.q?.b ??
      c.S.q?.on?.find((s) => s.b)?.b ??
      (isPiece(c) ? null : T.bodies[0]);
    if (!b?.Jx) return null;
    const [x, y] = isPiece(c) ? poseOf(c) : [b.X, b.Y];
    let om = 0;
    for (let i = 0; i < T.n; i++) om += b.Jw[i] * T.v[i];
    return [x, y, b.vx - om * (y - b.Y), b.vy + om * (x - b.X)];
  }
  return {
    motion,
    leansOn,
    sides,
    pushOn,
    mark,
    PARTS,
    PIECES,
    SCREWED,
    KITS,
    PAINT,
    START,
    NEEDS,
    kit,
    isPiece,
    isJoint,
    robotOf,
    matesOf,
    poseOf,
    halfOf,
    topmost,
    touched,
    settle,
    fine,
    depth,
    get robots() {
      return robots;
    },
    world,
    has: (c) => has(c) || c.type in KITS,
    programmable,
    load,
    nextLine,
    beside,
    peek,
    forcesOn,
    codeOf,
    apiOf,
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
      if (!has(c) || isBolted(c)) return false;
      const b = c.S?.q?.b ?? under(c, [m.x, m.y], 0.15 * ckt.u);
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
    put(type, raw) {
      const m = { x: snap(raw.x), y: snap(raw.y) },
        first = !ckt.comps.length && !parts.length,
        part = type in PIECES || type in SCREWED;
      if (part) halt();
      sync();
      world.still = stillThings();
      if (
        type !== "rfloor" &&
        type !== "tile" &&
        floorUnder(m.x, m.y) === null
      ) {
        const w = max(3, 60 * ckt.u);
        // pieces are put together a little above it
        addComp("rfloor", m.x, m.y - (part ? 0.6 : 0.1), { w, h: 0.2 });
        world.still = stillThings();
      }
      if (type in KITS) {
        const c = kit(type, m.x, floorUnder(m.x, m.y) ?? m.y);
        sync();
        if (first) fitBounds([m.x - 1.4, m.x + 1.4, m.y - 0.6, m.y + 1.5]);
        return c;
      }
      if (part) {
        const c = addComp(type, fine(raw.x), fine(raw.y));
        settle([c], 18);
        if (first) fitBounds([m.x - 1, m.x + 1, m.y - 0.7, m.y + 0.8]);
        return c;
      }
      const c = addComp(type, m.x, m.y);
      if (type === "crate") c.y += c.props.h / 2 + 0.001;
      if (type === "rball") c.y += c.props.r + 0.001;
      return c;
    },
    /** taken in the hand: where it has got to becomes where it starts */
    lift(c) {
      if (!has(c) || !c.S?.tree) return;
      const R = c.S.asm;
      if (R) {
        const at = R.comps.map(poseOf),
          a0 = R.comps.map(
            (o) => (((o.props.deg ?? 0) + 90 * (o.r ?? 0)) * PI) / 180
          );
        if (
          R.comps.every(
            (o, i) =>
              hypot(at[i][0] - o.x, at[i][1] - o.y) < 1e-9 &&
              abs(at[i][2] - a0[i]) < 1e-9
          )
        )
          return;
        R.comps.forEach((o, i) => {
          [o.x, o.y] = at[i];
          const by = ((at[i][2] - a0[i]) * 180) / PI;
          if ("deg" in o.props) o.props.deg = +(o.props.deg + by).toFixed(6);
          else if (o.type !== "rwheel" && !isJoint(o)) o.props.deg = by;
        });
        sync();
        return;
      }
      if (!c.S.tree.n) return;
      const T = c.S.tree;
      [c.x, c.y] = [T.q[0], T.q[1]];
    },
    /** which end of a chosen bar is under the finger */
    endAt(c, m) {
      if (c.type !== "rbar" || playing) return 0;
      const [x, y, a] = poseOf(c),
        px = (view[1] - view[0]) / Math.max(400, calcHost.clientWidth),
        l = c.props.w / 2;
      for (const s of [1, -1])
        if (hypot(m.x - x - s * l * cos(a), m.y - y - s * l * sin(a)) < 11 * px)
          return s;
      return 0;
    },
    /** that end follows the finger, the other stays */
    stretch(d, m) {
      const c = d.c,
        a0 = (((c.props.deg ?? 0) + 90 * (c.r ?? 0)) * PI) / 180;
      d.far ??= [
        c.x - (d.end * cos(a0) * c.props.w) / 2,
        c.y - (d.end * sin(a0) * c.props.w) / 2,
      ];
      const [X, Y] = d.far,
        x = fine(m.x),
        y = fine(m.y),
        l = hypot(x - X, y - Y);
      if (l < 0.02) return;
      let a = Math.atan2(y - Y, x - X);
      // near level or upright: exactly so
      const q = Math.round(a / (PI / 2)) * (PI / 2);
      if (abs(a - q) < 0.035) a = q;
      c.x = X + (cos(a) * l) / 2;
      c.y = Y + (sin(a) * l) / 2;
      c.props.w = +l.toFixed(4);
      c.r = 0;
      c.props.deg = +((a * 180) / PI + (d.end < 0 ? 180 : 0)).toFixed(4);
      if (c.props.deg > 180) c.props.deg -= 360;
    },
    halt,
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
    /** kg/m³ of what a piece, a crate or a loose ball is made of */
    stuff: (c) =>
      (isPiece(c)
        ? madeOf(c)
        : stuffOf(c, c.type === "crate" ? "oak" : "rubber")
      ).rho,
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
      if (isPiece(c)) {
        const [x, y] = halfOf(c),
          a = ((p.deg ?? 0) * PI) / 180;
        return [
          (abs(cos(a)) * x + abs(sin(a)) * y) / u,
          (abs(sin(a)) * x + abs(cos(a)) * y) / u,
        ];
      }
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
      if (!T || Robots.isPiece(c)) continue;
      {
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
      }
    }
    for (const L of [-1, 0, 1])
      for (const R of Robots.robots)
        for (const kind of [0, 1])
          for (const c of R.comps)
            if (
              Robots.depth(c) === L &&
              !Robots.isJoint(c) &&
              (c.type in Robots.SCREWED ? 1 : 0) === kind
            )
              drawPiece(c, R);
    for (const c of mine) if (Robots.isJoint(c)) drawJoint(c);
    for (const R of Robots.robots) drawBeam(R.bot);
    for (const R of Robots.robots)
      if (R.comps.some((c) => ckt.sel.has(c.id))) drawBalance(R.bot);
    /** the centre of mass of a chosen robot, its weight, and what the ground gives back */
    function drawBalance(R) {
      const f = Robots.forcesOn(R),
        scale = 55 / Math.max(f.m * g, 1e-9); // the weight is 55 px, as for a machine
      if (layers.forces) {
        arrow(m, f.at, f.weight, scale, "#1a1a1a", "mg");
        // less than a hundredth of the weight is not worth a word
        for (const q of f.list)
          if (hypot(...q.F) > 0.01 * f.m * g)
            arrow(
              m,
              q.at,
              q.F,
              scale,
              q.kind === "N" ? "#7b3fa0" : "#b7791f",
              q.kind
            );
      }
      // the sign of a textbook: a circle in quarters
      const [X, Y] = m.px(...f.at),
        r = 6;
      o.save();
      o.fillStyle = "#fff";
      o.lineWidth = 1.4;
      o.strokeStyle = INK;
      o.beginPath();
      o.arc(X, Y, r, 0, 7);
      o.fill();
      o.fillStyle = INK;
      for (const a of [0, PI]) {
        o.beginPath();
        o.moveTo(X, Y);
        o.arc(X, Y, r, a, a + PI / 2);
        o.fill();
      }
      o.beginPath();
      o.arc(X, Y, r, 0, 7);
      o.stroke();
      o.restore();
    }
    function drawBeam(R) {
      // the range finder's beam
      if (!R.beam || R.world.t - R.beam.t >= 0.25 || layers.fields === false)
        return;
      const [x, y, dx, dy] = R.look(R.beam.e),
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
    function drawPiece(c, { bot, main }) {
      const [x, y, a] = Robots.poseOf(c),
        p = c.props,
        [w, h] = Robots.halfOf(c).map((v) => 2 * v),
        paint = Robots.PAINT[p.paint ?? "none"]?.[2],
        far = p.layer === "far";
      frame(x, y, a, () => {
        edge(c);
        const s = STUFF[p.mat ?? (c.type === "rwheel" ? "rubber" : "Al")];
        if (c.type === "rbar") {
          // thin bars get thin outlines
          if (!ckt.sel.has(c.id))
            o.lineWidth = max(0.6, min(1.4, 0.15 * min(w, h) * k)) / k;
          plate(w, h, min(0.45 * min(w, h), 0.03), paint ?? s.tint);
          if (far) {
            o.fillStyle = "rgba(70,60,50,0.28)";
            o.fill();
          }
          // a chosen bar has ends to pull
          if (ckt.sel.size === 1 && ckt.sel.has(c.id) && !playing)
            for (const e of [-1, 1]) {
              o.beginPath();
              o.arc((e * w) / 2, 0, 6 / k, 0, 7);
              o.fillStyle = "#fff";
              o.fill();
              o.stroke();
            }
        } else if (c.type === "rwheel") {
          const t = p.wall > 0 && p.wall < p.R ? p.wall : p.R;
          dot(0, 0, p.R, p.mat && p.mat !== "rubber" ? s.tint : TYRE);
          if (p.R - t > 0.01) {
            const r = p.R - t;
            dot(0, 0, r, "#e4e8ec");
            for (let i = 0; i < 5; i++)
              line(
                o,
                0,
                0,
                r * cos((2 * PI * i) / 5),
                r * sin((2 * PI * i) / 5)
              );
            o.stroke();
          }
        } else if (c.type === "rbattery") {
          plate(w, h, 0.006, "#5c6b7a");
          o.fillStyle = "#e8c33c";
          o.fillRect(0.32 * w, -h / 2, 0.1 * w, h);
        } else if (c.type === "brain") {
          const S = main.S,
            run = S?.chip?.state === "run" && bot.alive,
            off = S?.wrong || S?.chip?.error;
          plate(w, h, 0.008, DARK);
          dot(
            0.028,
            0.014,
            0.007,
            off ? "#e53e3e" : run ? "#48bb78" : "#a0aec0",
            false
          );
        } else if (c.type === "eye") {
          plate(w, h, 0.004, "#dfe7ef");
          dot(w / 2 - 0.004, 0, 0.009, "#2b6cb0");
        } else if (c.type === "coloureye") {
          plate(w, h, 0.004, "#dfe7ef");
          for (const [i, q] of ["#e0564a", "#4fae62", "#4b83d6"].entries())
            dot(w / 2 - 0.004, (i - 1) * 0.0075, 0.0034, q, false);
        } else if (c.type === "gyro") {
          plate(w, h, 0.003, "#4fae62");
          line(o, -0.3 * w, 0, 0.3 * w, 0);
          o.stroke();
        } else if (c.type === "bumper") plate(w, h, 0.005, "#e0564a");
        else if (c.type === "rmagnet") {
          const on = bot.arm?.on && bot.alive;
          if (on && layers.fields !== false) magnetLines(w);
          edge(c);
          plate(w, h, 0.01, on ? "#e0564a" : "#d8dde3");
          line(o, -0.01, -h / 2, -0.01, h / 2);
          line(o, 0.012, -h / 2, 0.012, h / 2);
          o.stroke();
        } else if (c.type === "rlamp") {
          if (bot.lamp && bot.alive) {
            o.globalAlpha = 0.3;
            dot(0, 0, 0.06, "#ffd24a", false);
            o.globalAlpha = 1;
          }
          dot(0, 0, w / 2, bot.lamp && bot.alive ? "#ffd24a" : "#f7f3e4");
        }
      });
    }
    function drawJoint(c) {
      const [x, y, a] = Robots.poseOf(c),
        [X, Y] = m.px(x, y),
        q = c.S?.q,
        // sits in the thinnest piece it holds
        thin = min(
          0.05,
          ...(q?.on ?? []).map((s) => (s.r ? 0.6 * s.r : min(s.w, s.h)))
        ),
        r = max(1.5, 0.3 * thin * k),
        fineLine = max(0.6, min(1.4, 0.35 * r)),
        loose = !q || q.on.length < (c.type === "bolt" ? 1 : 2);
      o.save();
      o.translate(X, Y);
      o.strokeStyle = ckt.sel.has(c.id) ? SEL : loose ? "#c53030" : INK;
      o.lineWidth = ckt.sel.has(c.id) ? 2.4 : fineLine;
      if (loose) o.setLineDash([3, 3]);
      const disc = (R, fill) => {
        o.beginPath();
        o.arc(0, 0, R, 0, 7);
        o.fillStyle = fill;
        o.fill();
        o.stroke();
      };
      if (c.type === "weld") {
        o.beginPath();
        line(o, -r, -r, r, r);
        line(o, -r, r, r, -r);
        o.stroke();
      } else if (c.type === "bolt") {
        o.beginPath();
        line(o, 0, -r, 0, 2 * r);
        line(o, -2 * r, 2 * r, 2 * r, 2 * r);
        for (const i of [-1.6, -0.6, 0.4, 1.4])
          line(o, i * r, 2 * r, (i - 0.6) * r, 3 * r);
        o.stroke();
        disc(0.6 * r, BODY);
      } else if (c.type === "slidemotor") {
        o.rotate(-a);
        const l = max(8, 0.045 * k);
        o.beginPath();
        line(o, -0.4 * l, 0, 0.6 * l, 0);
        line(o, 0.3 * l, -0.2 * l, 0.6 * l, 0);
        line(o, 0.3 * l, 0.2 * l, 0.6 * l, 0);
        o.stroke();
      } else {
        disc(
          r,
          c.type === "hinge" ? BODY : c.type === "hingemotor" ? DARK : "#b7bfc8"
        );
        if (c.type !== "hinge") disc(0.42 * r, BODY);
      }
      o.restore();
    }
    /** a coil's field: loops from its face round to its back */
    function magnetLines(w) {
      o.strokeStyle = "rgba(43,108,176,0.55)";
      o.lineWidth = 1.2 / k;
      const h = w / 2;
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
          o.bezierCurveTo(-h - r, s * (0.05 + 1.7 * r), -h - 1.6 * r, y, -h, y);
          o.stroke();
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
    if (c.type === "mcu") {
      button(box, "Program", () => RobotEdit.open(c), true);
      button(box, "Start it again", () => Robots.load(c));
    }
    if (Robots.isPiece(c)) {
      Robots.sync();
      const R = Robots.robotOf(c),
        brain = R?.bot.brain?.c;
      if (brain) button(box, "Program", () => RobotEdit.open(brain), true);
      else if (R && !Robots.isJoint(c))
        button(box, "Give it a computer", () => {
          remember();
          Robots.halt();
          const [x, y] = [c.x, c.y],
            b = addComp("brain", x, y);
          ckt.sel = new Set([b.id]);
          renderPanel();
        });
      if (R && R.comps.length > 1)
        button(box, "Choose the whole robot", () => {
          ckt.sel = new Set(R.comps.map((o) => o.id));
          renderPanel();
        });
      button(box, "Back to its start", () => (c.S = undefined));
      if (!["bolt"].includes(c.type) && !(c.type in Robots.SCREWED))
        pick(
          "side",
          "layer",
          [
            ["near", "near side"],
            ["middle", "middle"],
            ["far", "far side"],
          ],
          "middle"
        );
    }
    if (["crate", "rball", "rfloor", "rbar", "rwheel"].includes(c.type)) {
      const el = stuffMenu(
        c.props.mat ??
          (c.type === "crate"
            ? "oak"
            : c.type === "rball" || c.type === "rwheel"
              ? "rubber"
              : c.type === "rbar"
                ? "Al"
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
    if (["crate", "rball", "tile", "rbar"].includes(c.type))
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
    if (c.type === "crate" || c.type === "rball")
      out.push(...Locking.tell(c.id, STUFF[c.props.mat]));
    const S = c.S,
      A = Robots.robotOf(c),
      main = A ? A.main.S : S,
      chip = main?.chip;
    if (c.type === "mcu" || A?.bot.brain) {
      out.push(
        main?.wrong
          ? `line ${main.wrong.line}: ${main.wrong.text}`
          : chip?.error
            ? `stopped at line ${chip.error.line}: ${chip.error.text}`
            : `program  ${chip?.state === "run" ? `at line ${chip.line}` : chip?.state === "done" ? "has ended" : "is off"}`
      );
      if (chip) out.push(`has run  ${Robots.steps(chip)}`);
    }
    if (Robots.isPiece(c)) {
      const q = S?.q;
      if (Robots.isJoint(c)) {
        if (!q || q.on.length < (c.type === "bolt" ? 1 : 2))
          return void out.push(
            c.type === "bolt"
              ? "holds nothing yet: put it on a piece"
              : "joins nothing yet: put it where two pieces overlap"
          );
      } else if (q) out.push(`mass     ${short(1000 * q.m, "g")}`);
      if (!A) return;
      const R = A.bot,
        M = R.motors.find((z) => z.j === q),
        V = R.servos.find((z) => z.j === q),
        L = R.rails.find((z) => z.j === q);
      if (M)
        out.push(
          `turns    ${tidy(-R.tree.rel(M) * M.sg)} rad/s`,
          `takes    ${tidy(-(M.i ?? 0))} A`
        );
      if (V)
        out.push(
          `at       ${tidy((V.sg * (V.of.a - V.of.parent.a) * 180) / PI)}°`,
          `twists   ${tidy(abs(V.t ?? 0))} N·m${V.full ? ", the most it can" : ""}`
        );
      if (L) out.push(`slid     ${short(R.tree.q[L.b.d], "m")}`);
      if (R.tight)
        out.push("a motor that closes a loop here only holds: use a hinge");
      if (!R.battery && (R.motors.length || R.servos.length || R.brain))
        out.push("no battery: nothing runs");
      else if (R.battery && !R.alive) out.push("the battery is empty");
      if (!R.brain && (R.motors.length || R.servos.length))
        out.push("no computer: nothing tells it what to do");
      out.push(
        `robot    ${short(
          R.tree.bodies.reduce((s, b) => s + b.m, 0),
          "kg"
        )}, ${R.tree.n - 2 * (R.tree.ties?.length ?? 0)} ways to move`
      );
      if (R.body.joint !== "fixed")
        out.push(
          `speed    ${tidy(R.body.vx)} m/s`,
          `leans    ${tidy(-R.body.a * (180 / PI))}°`
        );
      if (R.battery)
        out.push(
          `battery  ${R.V?.toFixed(2)} V, ${R.amps.toFixed(1)} A`,
          `used     ${short(R.used * R.volts, "J")}`
        );
      if (R.arm) {
        const [who, F] = R.held(),
          [x, y] = R.handLocal();
        out.push(
          `hand at  ${x.toFixed(3)}, ${y.toFixed(3)} m`,
          who
            ? `holds    ${short(1000 * who.m, "g")} with ${short(F, "N")}`
            : ""
        );
      }
      const hard = R.servos.filter((z) => z.full).length;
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
  for (const [k, name] of Object.entries(Robots.KITS)) {
    Hydro.PARTS[k] = {};
    Circuit.PARTS[k] = {
      name,
      props: {},
      pins: [],
      group: "Robots, ready made",
    };
  }
  for (const [k, [name, props]] of Object.entries(Robots.PARTS)) {
    if (Circuit.PARTS[k]) throw Error(`two parts are called ${k}`);
    Hydro.PARTS[k] = {};
    Circuit.PARTS[k] = {
      name,
      props,
      pins: [],
      group:
        k in Robots.PIECES
          ? "Robots: body, joints, motors"
          : k in Robots.SCREWED
            ? "Robots: power, computer, sensors"
            : "Things for robots",
    };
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
    R`\tau=k_{p}\left(\theta_{\text{goal}}-\theta\right)-k_{d}\dot{\theta},\qquad\left|\tau\right|\le\tau_{\text{max}}\left(1-\frac{\left|\dot{\theta}\right|}{\omega_{0}}\right)`,
  ];
  const reach = [
    "The angles that bring the wrist to (x, y)",
    R`\cos\theta_{2}=\frac{x^{2}+y^{2}-\ell_{1}^{2}-\ell_{2}^{2}}{2\ell_{1}\ell_{2}}`,
  ];
  const inertia = [
    "Its mass and how hard it is to turn, from its shape",
    R`m=\rho V,\qquad I=\int r^{2}\,dm`,
  ];
  const slides = [
    "It pushes toward the place it was told",
    R`F=k_{p}\left(x_{\text{goal}}-x\right)-k_{d}\dot{x},\qquad\left|F\right|\le F_{\text{max}}`,
  ];
  Object.assign(MATTER_EQS, {
    rbar: [inertia, motion, touch],
    rwheel: [inertia, touch],
    hinge: [
      [
        "Its spring, slack as drawn, and its rubbing",
        R`\tau=-k\theta-c\dot{\theta}`,
      ],
      motion,
    ],
    hingemotor: [servo, reach, motion],
    wheelmotor: [wheel, motion],
    slidemotor: [slides],
    rmagnet: [
      [
        "Its pull across a gap",
        R`F=\frac{B^{2}A}{2\mu_{0}}\left(\frac{d_{0}}{d_{0}+d}\right)^{2}`,
      ],
    ],
    gyro: [
      [
        "Left alone a tall robot falls; the higher its weight, the slower",
        R`\ddot{\varphi}\approx\frac{mgh}{I+mh^{2}}\,\varphi`,
      ],
    ],
    rbattery: [
      [
        "What it holds, and what its own resistance takes",
        R`E=\int VI\,dt,\qquad V=\mathcal{E}-Ir`,
      ],
    ],
    driver: [
      [
        "The average of quick switching: the share d of the supply",
        R`V_{a}-V_{b}=dV-iR,\qquad i_{\text{supply}}=d\,i`,
      ],
    ],
  });
  Object.assign(CKT_HELP, {
    rbar: "Drag it over another piece, then put a joint where they overlap. Click it, then drag an end to stretch and turn it.",
    rwheel:
      "Put a wheel motor or a hinge in its middle, where it lies over the body.",
    hinge:
      "Joins what lies under it, free to turn. Give it a spring if you like. Bars may form closed loops.",
    hingemotor:
      "Turns the upper piece against the lower. joint(1, 40) turns the first one 40° from how it was drawn.",
    wheelmotor:
      "A real motor behind gears. drive(50) gives all of them half the battery's volts; forwards is to the right.",
    slidemotor:
      "Slides the upper piece along the lower, the way its arrow points. Two on one part that face each other make a gripper.",
    weld: "Makes the pieces under it one.",
    bolt: "Holds the piece under it still, for arms and machines that stand.",
    rbattery:
      "Without one nothing runs. It weighs a kilogram for every 200 W·h.",
    brain:
      "Runs the program. What it can be told depends on the parts the robot has.",
    eye: "Measures how far the next thing is, up to 4 m, the way it looks.",
    coloureye:
      "Sees the colour of what is in front of it, and feels iron within 12 cm.",
    gyro: "Knows how far the piece it is on leans, and how fast.",
    bumper: "bumped() is true while something presses on that side.",
    rmagnet: "Lifts iron, steel and other magnetic materials.",
    rlamp: "lamp(True) lights it.",
    crate:
      "Its weight, grip, and whether a magnet lifts it come from what it is made of.",
    rball:
      "Rolls and bounces. What it is made of sets its weight, its grip, and whether a magnet lifts it.",
    rfloor: "Robots, boxes and balls stand on it. Turn it on end for a wall.",
    tile: "A colour eye sees it.",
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
  const ring = (c, x, y, r) => {
    c.moveTo(x + r, y);
    c.arc(x, y, r, 0, 7);
  };
  const bars = (c) => {
    c.rect(-1.6, -0.3, 1.9, 0.6);
    line(c, 0, 0.3, 0.9, 1);
    line(c, 0.3, -0.1, 1.3, 0.6);
    line(c, 0.9, 1, 1.3, 0.6);
  };
  Object.assign(SYM, {
    rover(c) {
      c.rect(-1.2, -0.35, 2.4, 0.85);
      wheels(c, -0.6);
    },
    armrover(c) {
      c.rect(-1.2, -0.5, 2.4, 0.6);
      wheels(c, -0.75);
      line(c, -0.3, 0.1, 0.1, 0.95);
      line(c, 0.1, 0.95, 1.1, 0.7);
      line(c, 1.1, 0.7, 1.1, 0.35);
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
    strider(c) {
      c.rect(-0.7, 0.3, 1.4, 0.4);
      ring(c, 0, 0.5, 0.15);
      for (const x of [-1, 1]) {
        line(c, 0.2 * x, 0.5, 0.9 * x, 1);
        line(c, 0.9 * x, 1, 1.4 * x, 0.2);
        line(c, 1.4 * x, 0.2, 0.7 * x, 0.3);
        line(c, 1.4 * x, 0.2, 1.1 * x, -0.3);
        line(c, 0.2 * x, 0.5, 0.6 * x, -0.3);
        line(c, 1.1 * x, -0.3, 0.6 * x, -0.3);
        line(c, 1.1 * x, -0.3, 0.9 * x, -1.1);
        line(c, 0.6 * x, -0.3, 0.9 * x, -1.1);
      }
    },
    rbar: (c) => c.rect(-1.6, -0.3, 3.2, 0.6),
    rwheel(c) {
      ring(c, 0, 0, 1.2);
      ring(c, 0, 0, 0.8);
      ring(c, 0, 0, 0.2);
    },
    hinge(c) {
      bars(c);
      ring(c, 0, 0, 0.18);
    },
    hingemotor(c) {
      bars(c);
      ring(c, 0, 0, 0.45);
    },
    wheelmotor(c) {
      ring(c, 0, 0, 0.7);
      for (let i = 0; i < 8; i++) {
        const a = (PI * i) / 4;
        line(c, 0.7 * cos(a), 0.7 * sin(a), cos(a), sin(a));
      }
      ring(c, 0, 0, 0.2);
    },
    slidemotor(c) {
      c.rect(-1.5, -0.6, 3, 0.45);
      c.rect(-1, -0.1, 1, 0.5);
      line(c, 0.2, 0.15, 1.3, 0.15);
      line(c, 0.95, 0.4, 1.3, 0.15);
      line(c, 0.95, -0.1, 1.3, 0.15);
    },
    weld(c) {
      line(c, -0.6, -0.6, 0.6, 0.6);
      line(c, -0.6, 0.6, 0.6, -0.6);
    },
    bolt(c) {
      line(c, 0, 0.7, 0, -0.2);
      line(c, -0.9, -0.2, 0.9, -0.2);
      for (const x of [-0.7, -0.2, 0.3]) line(c, x, -0.7, x + 0.4, -0.2);
    },
    rbattery(c) {
      c.rect(-1.1, -0.6, 2.2, 1.2);
      c.rect(1.1, -0.25, 0.2, 0.5);
      line(c, 0.35, 0, 0.85, 0);
      line(c, 0.6, -0.25, 0.6, 0.25);
      line(c, -0.85, 0, -0.35, 0);
    },
    brain(c) {
      c.rect(-0.9, -0.7, 1.8, 1.4);
      for (const x of [-0.5, 0, 0.5]) {
        line(c, x, 0.7, x, 1.1);
        line(c, x, -0.7, x, -1.1);
      }
      ring(c, 0.4, 0.3, 0.12);
    },
    eye(c) {
      c.rect(-1.1, -0.6, 0.7, 1.2);
      for (const r of [0.5, 0.9, 1.3]) {
        c.moveTo(-0.3 + r * cos(0.6), -r * sin(0.6));
        c.arc(-0.3, 0, r, -0.6, 0.6);
      }
    },
    coloureye(c) {
      c.rect(-1.1, -0.5, 0.8, 1);
      line(c, -0.3, 0.1, 1.1, 0.7);
      line(c, -0.3, -0.1, 1.1, -0.7);
      line(c, 1.1, 0.7, 1.1, -0.7);
    },
    gyro(c) {
      ring(c, 0, 0, 0.9);
      line(c, -0.9, -0.3, 0.9, 0.3);
      ring(c, 0, 0, 0.15);
    },
    bumper(c) {
      c.rect(0.5, -0.9, 0.3, 1.8);
      line(c, -0.8, 0.4, 0.5, 0.4);
      line(c, -0.8, -0.4, 0.5, -0.4);
    },
    rmagnet(c) {
      c.rect(-0.9, -0.2, 1.8, 0.8);
      for (const x of [-0.5, 0, 0.5]) line(c, x, -0.2, x, 0.6);
      for (const x of [-0.6, 0, 0.6]) line(c, x, -0.4, x, -0.9);
    },
    rlamp(c) {
      ring(c, 0, 0, 0.6);
      for (let i = 0; i < 5; i++) {
        const a = (PI * i) / 4;
        line(c, 0.8 * cos(a), 0.8 * sin(a), 1.15 * cos(a), 1.15 * sin(a));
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
      const r = Robots.kit("rover", -0.8, 0, {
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
      presetNote.steps = [
        "A floor to drive on",
        "A wall on the left",
        "A wall on the right",
        "A red patch on the floor",
        "A loose plastic box, in the way",
        "The robot: one bar is its body",
        "A wheel, on a bolt through the bar",
        "A motor that turns this wheel",
        "The other wheel",
        "Its motor",
        "A battery on the bar feeds both motors",
        "The small computer that runs the program",
        "A sensor for tilt and turning",
        "A range finder looking ahead",
        "Another looking back",
        "A colour sensor looking at the floor",
        "A bumper that feels a touch",
        "A lamp the program can switch",
      ];
      presetNote.near = [5, [-1.5, -0.1, -0.3, 0.6]];
      show(r);
      return [-2.7, 2.7, -0.7, 2];
    },
    "A robot that balances"() {
      ckt.sun = 0;
      floor(6);
      const r = Robots.kit("balancer", 0, 0, {
        code: `# leaning forwards? then drive forwards, under the fall
place = 0
while True:
    if time() % 16 > 8:
        place = 1
    else:
        place = -1
    x = max(-0.3, min(0.3, travelled() - place))
    push = 6 * tilt() + 0.8 * tilt_rate()
    drive(push + 100 * speed() + 180 * x)
    wait(0.005)`,
      });
      note(
        "A robot that balances",
        `One pair of wheels, so it falls without its program. 200 times a second it reads its tilt and drives under itself. To move, it first leans.
        <ul><li>Pull it over: it catches itself, up to a point.</li><li>Take away <code>0.8 * tilt_rate()</code> and it begins to swing.</li></ul>`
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
      const a = Robots.kit("robarm", 0, 0, {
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
    move_hand(x, 0.3)
    wait(0.4)  # hold still to weigh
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
      const a = Robots.kit("robarm", 0, 0, {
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
        wait(0.4)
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
      const r = Robots.kit("walker", -2, 0, {});
      note(
        "A robot that walks",
        `Eight motors, four feet. One foot at a time swings forwards while the other three push back, so its weight always lies between feet on the ground.
        <ul><li>Change <code>beat</code> to walk faster, <code>stride</code> to step further.</li><li>Pull it while it walks.</li></ul>`
      );
      show(r);
      return [-3, 2, -0.8, 1.7];
    },
    "A walking machine with one motor"() {
      ckt.sun = 0;
      floor(8);
      for (const x of [-2.3, 2.3])
        addComp("rfloor", x, 0.4, { w: 0.2, h: 0.8 });
      const r = Robots.kit("strider", -1.2, 0, {
        code: `# one motor turns the crank: the bars make steps of it
way = 1
while True:
    if distance() < 0.4:
        way = -1
    elif distance_back() < 0.4:
        way = 1
    drive(60 * way)
    wait(0.05)`,
      });
      note(
        "A walking machine with one motor",
        `Theo Jansen's legs: 34 bars and plates, held together by hinges and welds. The hinges close twelve loops, so all of it has one way to turn: the crank's.
        <ul><li>Press Pause, click a bar, and drag its end: other lengths make other steps, or none.</li><li>Click the motor in the middle to see its current.</li></ul>`
      );
      show(r);
      return [-2.45, 2.45, -0.6, 1.3];
    },
    "A rover on an obstacle course"() {
      ckt.sun = 0;
      addComp("slope", 0.6, 0, { w: 9, deg: 0, mu: 0.8 });
      // a bob to knock aside
      const a = addPart("anchor", { props: { x: -1.7, y: 1.35 } }),
        b = addPart("rod", { parent: a.id, props: { l: 1.1, m: 0.4 } });
      state[`${b.id}:th`] = { q: 0, w: 0 };
      // a rope that hangs in the way
      const top = addComp("joint", -0.7, 1.2, { hold: "pin" }),
        end = addComp("joint", -0.7, 0.16, { m: 0.05 });
      addComp(
        "cord",
        0,
        0,
        { d: 12, slack: 0, mat: "nylon" },
        { a: top.id, b: end.id }
      );
      // soft ground
      addComp("jelly", 0.6, 0.03, { w: 1, h: 0.06, E: 60, tau: 10 });
      // and a cart to push
      const c = addPart("cart", {
        props: { y: 0.38, w: 0.7, h: 0.3, M: 1.5, b: 1.5 },
      });
      state[`${c.id}:x`] = { q: 2.5, w: 0 };
      const r = Robots.kit("rover", -2.9, 0, {
        code: `# straight through, whatever is in the way, then back
while travelled() < 5.6 and time() < 20:
    drive(100 * (0.45 - speed()) + 30)
    wait(0.01)
drive(0)
print("here")
wait(1)
while travelled() > 0.1 and time() < 40:
    drive(100 * (-0.45 - speed()) - 30)
    wait(0.01)
drive(0)`,
      });
      note(
        "A rover on an obstacle course",
        `Everything here pushes back: the bob swings away, the rope drapes over the robot, the soft block gives way under its wheels, the cart is pushed along.
        <ul><li>Make the bob or the cart heavier, and see who wins.</li><li>Make the block softer: its Young's modulus is in the panel.</li></ul>`
      );
      show(r);
      return [-3.6, 5.3, -0.8, 2];
    },
    "A truck that collects iron"() {
      ckt.sun = 0;
      floor(7);
      [
        [0.5, "steel", 0.045],
        [1.3, "oak", 0.015],
        [1.9, "Fe", 0.045],
      ].forEach(([x, mat, h]) =>
        addComp("crate", x, h / 2, {
          w: h < 0.02 ? 0.12 : h,
          h,
          deep: 0.045,
          mat,
        })
      );
      const r = Robots.kit("rover", -1.4, 0, {
        arm: true,
        hand: "magnet",
        code: `# the magnet feels iron through its coil, wood it does not
def look_for_iron():
    move_hand(0.45, 0.09)
    while not iron():
        # steady, also over a plank
        drive(15 + 90 * (0.25 - speed()))
        wait(0.01)
    wait(0.12)
    drive(0)
    wait(0.5)

for n in range(2):
    look_for_iron()
    magnet(True)
    move_hand(0.45, 0.05)
    wait(0.2)
    move_hand(0.45, 0.3)
    wait(0.5)
    print("found", weight(), "kg")
    while travelled() > 0.4 * n:
        drive(-25)
        wait(0.01)
    drive(0)
    wait(0.5)
    move_hand(-0.45, 0.3)
    move_hand(-0.45, 0.06)
    magnet(False)
    wait(0.3)
    move_hand(-0.45, 0.3)
print("done")`,
      });
      note(
        "A truck that collects iron",
        `A rover with an arm: its magnet hangs over the ground until the eye in the hand feels iron. The wooden plank it rolls over.
        <ul><li>Click a box and change what it is made of.</li><li>Take the arm off, piece by piece, or give it a longer one.</li></ul>`
      );
      show(r);
      return [-2.4, 2.6, -0.6, 1.5];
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
        bat = at("battery", 19, 9, { eps: 12, r: 0.1 }, 3),
        mo = at("motor", 21, 1, { K: 0.05, mf: 0.1, R: 1 }, 2),
        g1 = at("ground", 12, -3),
        g2 = at("ground", 19, 5),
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
      Robots.kit("rover", 1, y, {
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
