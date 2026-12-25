/* Machines written as recipes. Each is only parts, places and joints: nothing here knows how to move. */
const Demos = (() => {
  const { cos, sin, PI, sqrt, hypot, atan2 } = Math,
    circle = (r, x = 0, y = 0) => ({ circle: [x, y, r] });

  // ---------------------------------------------------------------- a petrol engine of one cylinder
  /** its parts about a crank whose axis runs along x at height 70; the case stands on z = 0 */
  const engine = {
    name: "Petrol engine",
    says: "One cylinder, four strokes. Only the burning gas pushes; rod, crank and flywheel do the rest.",
    slow: 0.04,
    cam: { a: 0.75, e: 0.28, d: 620, to: [-15, 0, 115] },
    parts: [
      {
        id: "case",
        name: "Crankcase",
        stuff: "aluminium",
        fixed: true,
        steps: [
          {
            id: "box",
            do: "push",
            draw: [{ box: [-42, -48, 42, 48], r: 12 }],
            h: 118,
            hollow: 9,
            open: "none",
          },
          {
            id: "mouth",
            do: "push",
            from: 100,
            draw: [circle(25)],
            h: 30,
            how: "cut",
          },
          {
            id: "bearing",
            do: "push",
            at: { o: [-44, 0, 70], z: [1, 0, 0], x: [0, 1, 0] },
            draw: [circle(10.05)],
            h: 88,
            how: "cut",
          },
          {
            id: "window",
            do: "push",
            at: { o: [0, 60, 62], z: [0, -1, 0], x: [1, 0, 0] },
            draw: [{ box: [-27, -42, 27, 42], r: 10 }],
            h: 30,
            how: "cut",
          },
          {
            id: "feet",
            do: "push",
            draw: [{ box: [-42, -64, 42, 64], r: 8 }],
            h: 8,
          },
          {
            id: "bolt",
            do: "push",
            from: -1,
            draw: [circle(3.5, 32, 56)],
            h: 12,
            how: "cut",
          },
          { id: "bolts", do: "mirror", of: ["bolt"], at: "side" },
          { id: "bolts2", do: "mirror", of: ["bolt", "bolts"], at: "front" },
        ],
      },
      { id: "crank", ready: "crank", names: { B: 62, A: 34 }, at: [0, 0, 70] },
      { id: "rod", ready: "rod", at: [0, 0, 95], turn: [[1, 1, 1], 120] },
      { id: "piston", ready: "piston", at: [0, 0, 185] },
      {
        id: "wrist",
        name: "Piston pin",
        ready: "pin",
        names: { D: 10, L: 44 },
        at: [-22, 0, 185],
        turn: ["y", 90],
      },
      { id: "cylinder", ready: "cylinder", names: { H: 94 }, at: [0, 0, 118] },
      { id: "head", ready: "head", at: [0, 0, 212] },
      {
        id: "wheel",
        ready: "flywheel",
        names: { D: 120 },
        at: [-74, 0, 70],
        turn: ["y", 90],
      },
    ],
    joints: [
      {
        id: "main",
        kind: "hinge",
        a: "case",
        b: "crank",
        o: [0, 0, 70],
        n: [1, 0, 0],
        fan: 1.2e-4,
        rub: 0.3,
      },
      {
        id: "bigend",
        kind: "hinge",
        a: "crank",
        b: "rod",
        o: [0, 0, 95],
        n: [1, 0, 0],
      },
      {
        id: "smallend",
        kind: "hinge",
        a: "rod",
        b: "piston",
        o: [0, 0, 185],
        n: [1, 0, 0],
      },
      {
        id: "bore",
        kind: "slide",
        a: "case",
        b: "piston",
        o: [0, 0, 185],
        n: [0, 0, 1],
        gas: { bore: 50, squeeze: 9, crank: "main" },
      },
      { kind: "weld", a: "piston", b: "wrist" },
      { kind: "weld", a: "case", b: "cylinder" },
      { kind: "weld", a: "cylinder", b: "head" },
      { kind: "weld", a: "crank", b: "wheel" },
    ],
    start: { main: 120 },
  };

  // ---------------------------------------------------------------- the same engine in a cart
  const at = (x, y, z) => [x, y, z],
    cart = (() => {
      const deck = 83, // the engine stands on this height
        C = [0, deck + 70], // the crank, seen from the side: x, z
        A = [-55, 60], // the driven axle
        d = hypot(A[0] - C[0], A[1] - C[1]),
        [r1, r2] = [56, 56], // 16 and 40 teeth, twice, two millimetres a tooth
        k = (r1 * r1 - r2 * r2 + d * d) / (2 * d),
        h = sqrt(r1 * r1 - k * k),
        u = [(A[0] - C[0]) / d, (A[1] - C[1]) / d],
        I = [C[0] + u[0] * k + u[1] * h, C[1] + u[1] * k - u[0] * h],
        // the engine, turned a quarter so that its crank lies across the cart
        turned = engine.parts.map((p) => {
          const [x, y, z] = p.at ?? [0, 0, 0],
            t = p.turn ? (Array.isArray(p.turn[1]) ? p.turn : [p.turn]) : [];
          return {
            ...p,
            fixed: undefined,
            at: [-y, x, z + deck],
            turn: [...t, ["z", 90]],
          };
        }),
        own = Object.fromEntries(turned.map((p) => [p.id, p]));
      own.crank.names = { B: 66, A: 46 };
      own.wheel.names = { D: 120, T: 28 };
      own.wheel.at = [0, -78, deck + 70];
      const Y = [0, 1, 0],
        axle = (id, x, o) => ({
          id,
          name: "Axle",
          ready: "pin",
          names: { D: 10, L: 230 },
          at: [x, 115, 60],
          turn: ["x", 90],
          ...o,
        }),
        wheel = (id, x, y) => ({
          id,
          name: "Wheel",
          ready: "wheel",
          names: { D: 120, W: 26, B: 10 },
          at: [x, y, 60],
          turn: ["x", 90],
        }),
        hanger = (id, x, y) => ({
          id,
          name: "Axle bearing",
          ready: "bearing",
          names: { B: 10, H: 15, W: 34, T: 12 },
          at: [x, y, 75],
          turn: ["x", 180],
        });
      return {
        name: "Engine cart",
        says: "A clutch whose shoes fly out as the engine speeds up takes hold by itself; four gears turn the back axle. Nothing moves the cart but its wheels' grip on the floor.",
        floor: 0,
        slow: 0.15,
        follow: "deck",
        cam: { a: 0.9, e: 0.3, d: 900, to: [0, 0, 120] },
        parts: [
          {
            id: "deck",
            name: "Deck",
            stuff: "steel",
            steps: [
              {
                id: "body",
                do: "push",
                draw: [{ box: [-120, -52, 170, 52], r: 14 }],
                h: 8,
                from: 75,
              },
            ],
          },
          ...turned,
          {
            id: "load",
            name: "Ballast",
            ready: "block",
            names: { L: 50, W: 90, T: 45 },
            at: [125, 0, 83],
          },
          hanger("h1", A[0], 40),
          hanger("h2", A[0], -40),
          hanger("h3", 125, 40),
          hanger("h4", 125, -40),
          axle("back", A[0]),
          axle("front", 125),
          wheel("w1", A[0], 113),
          wheel("w2", A[0], -87),
          wheel("w3", 125, 113),
          wheel("w4", 125, -87),
          {
            id: "g1",
            name: "Crank gear",
            ready: "gear",
            names: { Z: 16, T: 7, B: 20.1 },
            at: at(C[0], 63, C[1]),
            turn: ["x", 90],
          },
          {
            id: "g2",
            name: "Big gear",
            ready: "lightgear",
            names: { Z: 40, T: 7, B: 8 },
            at: at(I[0], 63, I[1]),
            turn: ["x", 90],
          },
          {
            id: "g3",
            name: "Small gear",
            ready: "gear",
            names: { Z: 16, T: 7, B: 8 },
            at: at(I[0], 70, I[1]),
            turn: ["x", 90],
          },
          {
            id: "g4",
            name: "Axle gear",
            ready: "gear",
            names: { Z: 40, T: 7, B: 9.9 },
            at: at(A[0], 70, 60),
            turn: ["x", 90],
          },
          {
            id: "arm",
            name: "Gear post",
            stuff: "steel",
            steps: [
              {
                id: "plate",
                do: "push",
                at: { o: [0, 46, 0], z: Y, x: [-1, 0, 0] },
                draw: [
                  {
                    pts: [
                      [-I[0] - 22, 83],
                      [-I[0] + 22, 83],
                      [-I[0] + 11, I[1] + 11, 10],
                      [-I[0] - 11, I[1] + 11, 10],
                    ],
                  },
                ],
                h: 6,
              },
              {
                id: "stub",
                do: "push",
                at: { o: [I[0], 51, I[1]], z: Y, x: [-1, 0, 0] },
                draw: [circle(4)],
                h: 21,
              },
            ],
          },
        ],
        joints: [
          ...engine.joints.map((j) => ({
            ...j,
            ...(j.o && { o: [-j.o[1], j.o[0], j.o[2] + deck] }),
            ...(j.n && { n: [-j.n[1], j.n[0], j.n[2]] }),
            ...(j.id === "main" && { fan: 5e-5, rub: 0.1 }),
            ...(j.id === "bore" && {
              gas: { ...j.gas, squeeze: 6, fuel: 0.45 },
            }),
          })),
          { kind: "weld", a: "deck", b: "case" },
          ...["h1", "h2", "h3", "h4", "arm", "load"].map((b) => ({
            kind: "weld",
            a: "deck",
            b,
          })),
          {
            id: "rear",
            kind: "hinge",
            a: "h1",
            b: "back",
            o: [A[0], 0, 60],
            n: Y,
          },
          {
            id: "fore",
            kind: "hinge",
            a: "h3",
            b: "front",
            o: [125, 0, 60],
            n: Y,
          },
          { kind: "weld", a: "back", b: "w1" },
          { kind: "weld", a: "back", b: "w2" },
          { kind: "weld", a: "back", b: "g4" },
          { kind: "weld", a: "front", b: "w3" },
          { kind: "weld", a: "front", b: "w4" },
          {
            id: "clutch",
            kind: "hinge",
            a: "crank",
            b: "g1",
            o: [0, 60, C[1]],
            n: Y,
            clutch: { grip: 0.15, from: 900 },
          },
          { kind: "weld", a: "g2", b: "g3" },
          {
            id: "post",
            kind: "hinge",
            a: "arm",
            b: "g2",
            o: [I[0], 60, I[1]],
            n: Y,
          },
          { kind: "gears", a: "g1", b: "g2" },
          { kind: "gears", a: "g3", b: "g4" },
        ],
        start: { main: 130 },
        throttle: 0.1,
      };
    })();

  // ---------------------------------------------------------------- planet gears
  const planets = {
    name: "Planet gearbox",
    says: "The motor turns the middle gear. Three planets roll between it and the still ring and carry the arm round, four times slower and four times stronger.",
    slow: 0.25,
    cam: { a: 0.7, e: 0.75, d: 420, to: [0, 0, 10] },
    parts: [
      {
        id: "ring",
        ready: "ring",
        names: { Z: 72, T: 12, W: 12 },
        fixed: true,
        at: [0, 0, 6],
      },
      {
        id: "back",
        name: "Back plate",
        stuff: "aluminium",
        fixed: true,
        steps: [
          { id: "body", do: "push", draw: [circle(86.6)], h: 6, from: -8 },
          {
            id: "hole",
            do: "push",
            draw: [circle(5.1)],
            h: 20,
            from: -10,
            how: "cut",
          },
          {
            id: "rim",
            do: "push",
            draw: [circle(86.6), circle(76)],
            h: 8.05,
            from: -2.05,
          },
        ],
      },
      {
        id: "sun",
        name: "Sun gear",
        stuff: "steel",
        steps: [
          {
            id: "teeth",
            do: "push",
            draw: [{ gear: { z: 24, m: 2 } }],
            h: 12,
            from: 6,
          },
          { id: "shaft", do: "push", draw: [circle(5)], h: 36, from: -29 },
        ],
      },
      ...[0, 1, 2].map((i) => {
        const t = (2 * PI * i) / 3;
        return {
          id: `planet${i + 1}`,
          name: "Planet",
          ready: "gear",
          stuff: "brass",
          names: { Z: 24, T: 12, B: 8 },
          at: [48 * cos(t), 48 * sin(t), 6],
        };
      }),
      {
        id: "arm",
        name: "Arm",
        stuff: "steel",
        steps: [
          { id: "hub", do: "push", draw: [circle(14)], h: 7, from: 19 },
          {
            id: "leg",
            do: "push",
            draw: [{ slot: [0, 0, 48, 0, 9] }],
            h: 5,
            from: 19,
          },
          { id: "pin", do: "push", draw: [circle(4, 48)], h: 15, from: 5 },
          { id: "three", do: "ring", of: ["leg", "pin"], n: 3 },
          { id: "out", do: "push", draw: [circle(6)], h: 34, from: 20 },
        ],
      },
    ],
    joints: [
      {
        id: "motor",
        kind: "hinge",
        a: "back",
        b: "sun",
        o: [0, 0, 0],
        n: [0, 0, 1],
        motor: { torque: 0.4, rpm: 240 },
      },
      {
        id: "out",
        kind: "hinge",
        a: "ring",
        b: "arm",
        o: [0, 0, 20],
        n: [0, 0, 1],
        rub: 0.3,
      },
      ...[1, 2, 3].flatMap((i) => {
        const t = (2 * PI * (i - 1)) / 3;
        return [
          {
            id: `pin${i}`,
            kind: "hinge",
            a: "arm",
            b: `planet${i}`,
            o: [48 * cos(t), 48 * sin(t), 12],
            n: [0, 0, 1],
          },
          { kind: "gears", a: "ring", b: `planet${i}` },
          { kind: "gears", a: `planet${i}`, b: "sun" },
        ];
      }),
    ],
  };

  // ---------------------------------------------------------------- a machine that walks (Theo Jansen's lengths)
  const walker = (() => {
    const L = {
        a: 38,
        b: 41.5,
        c: 39.3,
        d: 40.1,
        e: 55.8,
        f: 39.4,
        g: 36.7,
        h: 65.7,
        i: 49,
        j: 50,
        k: 61.9,
        l: 7.8,
        m: 15,
      },
      ZC = 97, // the crank's height
      /** the point p of A and q of B away, to the left of the way from A to B */
      meet = (A, B, p, q) => {
        const d = hypot(B[0] - A[0], B[1] - A[1]),
          x = (p * p - q * q + d * d) / (2 * d),
          y = sqrt(p * p - x * x),
          u = [(B[0] - A[0]) / d, (B[1] - A[1]) / d];
        return [A[0] + u[0] * x - u[1] * y, A[1] + u[1] * x + u[0] * y];
      },
      FRONT = (y) => ({ o: [0, y, 0], z: [0, -1, 0], x: [1, 0, 0] }), // its own plane: x, and z upwards
      T = 3,
      parts = [],
      joints = [],
      n = [0, 1, 0],
      hole = (p, r = 2.05) => circle(r, ...p),
      W = 3.6;
    /** a flat bar in the plane y, with holes where it is joined and pins where it carries one */
    const bar = (id, name, pts, y, stuff, pins = []) => {
      const steps = [],
        at = FRONT(y + T / 2);
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        if (pts.length > 2 || !i)
          steps.push({
            id: `s${i}`,
            do: "push",
            at,
            draw: [{ slot: [...p, ...q, W] }],
            h: T,
          });
      });
      for (const [i, y0, y1] of pins)
        steps.push({
          id: `pin${i}`,
          do: "push",
          at: FRONT(y1),
          draw: [circle(2, ...pts[i])],
          h: y1 - y0,
        });
      const own = new Set(pins.map((p) => p[0]));
      steps.push({
        id: "holes",
        do: "push",
        at: FRONT(y + T / 2 + 1),
        draw: pts
          .map((p, i) =>
            own.has(i) ? null : hole(p, name === "Crank rod" ? 4.05 : 2.05)
          )
          .filter(Boolean),
        h: T + 2,
        how: "cut",
      });
      if (!steps.at(-1).draw.length) steps.pop();
      parts.push({ id, name, stuff, steps });
    };
    const pinned = (a, b, p, y) =>
      joints.push({ kind: "hinge", a, b, o: [p[0], y, p[1]], n });
    const GAP = 27,
      sets = [-1.5, -0.5, 0.5, 1.5], // the outer two in step, the inner two half a turn behind: four feet are always down
      phase = [0, PI, PI, 0].map((x) => x + 0.35);
    sets.forEach((s, i) => {
      const th = phase[i],
        y0 = s * GAP,
        P = [L.m * cos(th), ZC + L.m * sin(th)];
      for (const way of [-1, 1]) {
        const O = [way * L.a, ZC - L.l],
          // mirrored for the other side
          M = (A, B, p, q) => (way < 0 ? meet(A, B, p, q) : meet(B, A, q, p)),
          top = M(O, P, L.b, L.j),
          knee = M(P, O, L.k, L.c),
          out = M(O, top, L.d, L.e),
          low = M(knee, out, L.g, L.f),
          foot = M(knee, low, L.i, L.h),
          y = (k) => y0 + way * k,
          t = `${"abcd"[i]}${way < 0 ? "l" : "r"}`,
          span = (k0, k1) => [Math.min(y(k0), y(k1)), Math.max(y(k0), y(k1))];
        bar(`${t}U`, "Upper leg", [O, top, out], y(10), "plastic", [
          [1, ...span(11.5, 4.3)],
          [2, ...span(11.5, 4.3)],
        ]);
        bar(`${t}L`, "Lower leg", [knee, low, foot], y(10), "plastic", [
          [0, ...span(11.5, 0.4)],
          [1, ...span(11.5, 4.3)],
        ]);
        bar(`${t}j`, "Crank rod", [P, top], y(6), "aluminium");
        parts.at(-1).steps.at(-1).draw = [hole(P, 4.05), hole(top)];
        bar(`${t}k`, "Crank rod", [P, knee], y(2), "aluminium");
        parts.at(-1).steps.at(-1).draw = [hole(P, 4.05), hole(knee)];
        bar(`${t}c`, "Bar", [O, knee], y(6), "aluminium");
        bar(`${t}f`, "Bar", [out, low], y(6), "aluminium");
        pinned("frame", `${t}U`, O, y(10));
        pinned("frame", `${t}c`, O, y(6));
        pinned("crank", `${t}j`, P, y(6));
        pinned("crank", `${t}k`, P, y(2));
        pinned(`${t}U`, `${t}j`, top, y(6));
        pinned(`${t}U`, `${t}f`, out, y(6));
        pinned(`${t}L`, `${t}f`, low, y(6));
        pinned(`${t}L`, `${t}c`, knee, y(6));
        pinned(`${t}L`, `${t}k`, knee, y(2));
      }
    });
    // the crank: two throws, half a turn apart
    const end = GAP * 2 + 6,
      steps = [];
    const pts = [
      [0, ZC],
      ...sets.map((_, i) => {
        const th = phase[i];
        return [L.m * cos(th), ZC + L.m * sin(th)];
      }),
      [0, ZC],
    ];
    const web = (GAP - 23.4) / 2; // half as thick as the room between two sets
    pts.forEach((p, i) => {
      const y0 = i === 0 ? -end - 8 : -GAP * 2 + GAP * (i - 1),
        y1 = i === pts.length - 1 ? end + 8 : -GAP * 2 + GAP * i;
      steps.push({
        id: `p${i}`,
        do: "push",
        at: FRONT(i === pts.length - 1 ? end + 8 : y1),
        draw: [circle(4, ...p)],
        h:
          (i === pts.length - 1 ? end + 8 : y1) -
          (i === pts.length - 1 ? GAP * 2 : y0),
      });
      if (i && hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1) {
        const q = pts[i - 1],
          y = -GAP * 2 + GAP * (i - 1);
        steps.push({
          id: `w${i}`,
          do: "push",
          at: FRONT(y + web),
          draw: [{ slot: [...q, ...p, 6.5] }],
          h: 2 * web,
        });
      }
    });
    parts.unshift(
      {
        id: "frame",
        name: "Frame",
        stuff: "acrylic",
        steps: [
          {
            id: "side",
            do: "push",
            at: FRONT(end + 4),
            draw: [
              {
                pts: [
                  [-46, ZC - 15, 6],
                  [46, ZC - 15, 6],
                  [46, ZC + 2, 6],
                  [9, ZC + 10, 8],
                  [-9, ZC + 10, 8],
                  [-46, ZC + 2, 6],
                ],
              },
              circle(4.05, 0, ZC),
            ],
            h: 4,
          },
          { id: "other", do: "mirror", of: ["side"], at: "front" },
          {
            id: "rail",
            do: "push",
            at: FRONT(end + 3),
            draw: [circle(2, -L.a, ZC - L.l), circle(2, L.a, ZC - L.l)],
            h: 2 * end + 6,
          },
        ],
      },
      { id: "crank", name: "Crank", stuff: "steel", steps }
    );
    joints.unshift({
      id: "motor",
      kind: "hinge",
      a: "frame",
      b: "crank",
      o: [0, 0, ZC],
      n,
      motor: { torque: 0.6, rpm: 50 },
    });
    return {
      name: "Walking machine",
      slow: 0.5,
      says: "One motor turns one crank. Eight legs of Theo Jansen's lengths do the walking; the floor's friction does the moving.",
      floor: 0,
      follow: "frame",
      cam: { a: 1.15, e: 0.22, d: 460, to: [0, 0, 62] },
      parts,
      joints,
    };
  })();
  return { engine, cart, planets, walker };
})();
if (typeof module !== "undefined") module.exports = Demos;
