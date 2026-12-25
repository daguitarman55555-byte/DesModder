/*
 * Every part of the petrol engine and its gearbox, in the order it is put on. Lengths are millimetres.
 * The engine's axes: x forward along the crank, y to the left, z up, with the crank's middle at 0.
 * A part has a mesh, a material, the steps it moves by (from the state of motor.js), and the place
 * it comes from. Sizes that matter to the motion are read from motor.js, so what is seen is what
 * is worked out.
 */
const Petrol = (() => {
  const { next, add, along, bolt, spinX, meshed, mat, steps } = Kit,
    { move, turn, size, all } = mat;
  const { PI, sin, cos, asin, hypot, atan2 } = Math,
    Z = Solids,
    M = Motor.SIZE,
    mm = 1000,
    r = M.r * mm,
    l = M.l * mm,
    B = (M.bore * mm) / 2,
    CYL = [1.5, 0.5, -0.5, -1.5].map((k) => k * M.space * mm), // number 1 is at the front
    DECK = r + l + 30.5,
    HEAD = DECK + 1.5,
    LEAN = (17 * PI) / 180,
    // from the middle of a valve's head along its stem to the middle of the cam above it
    UP = 125,
    SEAT = [21, HEAD + 6.6],
    CAM = [SEAT[0] + UP * sin(LEAN), SEAT[1] + UP * cos(LEAN)],
    PITCH = 8; // of the timing chain
  // ================================================================ the engine
  {
    next(
      "Engine block",
      "Cast iron. Four round bores, one for each piston.",
      [0.95, 0.5, 0.95, 60]
    );
    // round plugs close the holes the casting was held by
    steps.at(-1).sits = ["Engine block"];
    const plate = Z.push(
        Z.rect(-205, -60, 205, 60, 10),
        74,
        DECK,
        CYL.map((x) => Z.circle(B, x, 0, 72))
      ),
      wall = [
        [57, 100],
        [101, 56],
        [101, -47],
        [113, -47],
        [113, -55],
        [91, -55],
        [91, 52],
        [48, 76],
        [48, 100],
      ],
      side = along(Z.push(wall, -205, 205), 0),
      other = along(
        Z.push(
          wall.map(([y, z]) => [-y, z]),
          -205,
          205
        ),
        0
      ),
      web = [
        [-93, 0],
        ...Z.arc(30, PI, 0, 24),
        [93, 0],
        [93, 50],
        [52, 71],
        [-52, 71],
        [-93, 50],
      ];
    const mains = [-192, -96, 0, 96, 192];
    add(
      Z.join(
        plate,
        side,
        other,
        ...mains.map((x) => along(Z.push(web, -9, 9), x))
      ),
      "iron",
      { from: [0, 0, 160], cut: true }
    );
    const freeze = [];
    for (const s of [1, -1])
      for (const x of CYL)
        freeze.push(Z.shift(Z.alongY(Z.rod(15, 0, s * 3)), x, s * 60, 150));
    add(Z.join(...freeze), "alloy", { from: [0, 0, 160], cut: true });

    next(
      "Main bearings",
      "Thin shells of soft metal. Oil keeps the crank floating in them.",
      [0.7, -0.45, 0.75, 0]
    );
    const half = (lo) => [
      ...Z.arc(30, lo ? PI : 0, lo ? 2 * PI : PI, 24),
      ...Z.arc(27.4, lo ? 2 * PI : PI, lo ? PI : 0, 24),
    ];
    mains.forEach((x, i) =>
      add(along(Z.push(half(false), -10, 10), x), "bronze", {
        from: [0, 0, -130],
        late: i * 0.1,
      })
    );

    next(
      "Crankshaft",
      "One piece of forged steel. It turns the pistons' up and down into turning.",
      [0.75, -0.3, 0.95, 0]
    );
    const cranks = [Z.rod(16, 205, 262), Z.rod(42, -216, -205)].map((m) =>
      along(m, 0)
    );
    mains.forEach((x) => cranks.push(along(Z.rod(27, -17, 17, 40), x)));
    const cheek = (up) => {
      const p = [
        ...Z.arc(33, -0.25, PI + 0.25, 20, 0, r),
        ...Z.arc(68, PI + 0.42, 2 * PI - 0.42, 28),
      ];
      return up ? p : p.map(([a, b]) => [-a, -b]);
    };
    CYL.forEach((x, i) => {
      const s = Motor.PIN[i] ? -1 : 1;
      cranks.push(Z.shift(along(Z.rod(24, -13, 13, 40), x), 0, 0, s * r));
      for (const d of [-22, 22])
        cranks.push(along(Z.push(cheek(s > 0), -10, 10), x + d));
    });
    add(Z.join(...cranks), "steel", {
      from: [0, 0, -260],
      go: spinX((E) => E.th),
    });

    next(
      "Bearing caps",
      "They hold the crank up. Two bolts each, pulled tight.",
      [0.8, -0.35, 0.85, 0]
    );
    const cap = [
      [-52, 0],
      ...Z.arc(30, PI, 2 * PI, 24),
      [52, 0],
      [52, -30],
      [38, -47],
      [-38, -47],
      [-52, -30],
    ];
    mains.forEach((x, i) => {
      add(along(Z.push(half(true), -10, 10), x), "bronze", {
        from: [0, 0, -150],
        late: i * 0.07,
      });
      add(along(Z.push(cap, -9, 9), x), "iron", {
        from: [0, 0, -150],
        late: i * 0.07,
      });
      for (const y of [-41, 41])
        add(Z.lean(bolt(5, 45), PI), "dark", {
          at: [x, y, -38],
          from: [0, 0, -120],
          late: 0.35 + i * 0.07,
          spin: 5,
          bolt: true,
        });
    });

    // ------------------------------------------------ pistons and rods
    const crown = Z.turned(
        [
          [0, 30],
          [B - 0.4, 30],
          [B - 0.4, 26],
          [39.5, 26],
          [39.5, 24],
          [B - 0.4, 24],
          [B - 0.4, 21],
          [39.5, 21],
          [39.5, 19],
          [B - 0.4, 19],
          [B - 0.4, 16],
          [39.5, 16],
          [39.5, 13],
          [B - 0.4, 13],
          [B - 0.4, -25],
          [38, -25],
          [38, 8],
          [30, 20],
          [0, 20],
        ].reverse(),
        { n: 64 }
      ),
      boss = [-1, 1].map((s) =>
        along(Z.ring(11, 17, s > 0 ? 14 : -38, s > 0 ? 38 : -14), 0)
      ),
      piston = Z.join(crown, ...boss),
      rings = Z.join(
        ...[25, 20, 14.5].map((z, i) =>
          Z.ring(
            39.6,
            B - 0.05,
            z - (i === 2 ? 1.4 : 0.9),
            z + (i === 2 ? 1.4 : 0.9),
            64
          )
        )
      ),
      pin = along(Z.ring(6, 11, -36, 36), 0),
      up = [...Z.arc(36, 0, PI, 28), ...Z.arc(26, PI, 0, 28)],
      shank = (w, a, b) =>
        [
          [-a, 33],
          [a, 33],
          [b, l - 14],
          [-b, l - 14],
        ].map(([y, z]) => [y * w, z]),
      flange = (s) => [
        [s * 10, 33],
        [s * 15, 33],
        [s * 11, l - 14],
        [s * 7, l - 14],
      ],
      rod = Z.join(
        along(Z.push(up, -11, 11), 0),
        along(Z.push(shank(1, 14, 10), -3, 3), 0),
        along(Z.push(flange(1), -9, 9), 0),
        along(Z.push(flange(-1), -9, 9), 0),
        along(Z.push(Z.circle(18, 0, l), -11, 11, [Z.circle(11.2, 0, l)]), 0),
        ...[-1, 1].map((s) =>
          along(
            Z.push(
              Z.rect(s > 0 ? 26.1 : -42, 0, s > 0 ? 42 : -26.1, 14),
              -10,
              10
            ),
            0
          )
        )
      ),
      rodCap = Z.join(
        along(
          Z.push(
            [...Z.arc(26, PI, 2 * PI, 28), ...Z.arc(36, 2 * PI, PI, 28)],
            -11,
            11
          ),
          0
        ),
        ...[-1, 1].map((s) =>
          along(
            Z.push(
              Z.rect(s > 0 ? 26.1 : -42, -14, s > 0 ? 42 : -26.1, 0),
              -10,
              10
            ),
            0
          )
        )
      ),
      shellTop = along(
        Z.push([...Z.arc(26, 0, PI, 28), ...Z.arc(24.3, PI, 0, 28)], -11, 11),
        0
      ),
      shellLow = along(
        Z.push(
          [...Z.arc(26, PI, 2 * PI, 28), ...Z.arc(24.3, 2 * PI, PI, 28)],
          -11,
          11
        ),
        0
      );
    const height = (E, i) => Motor.slider(E.th + Motor.PIN[i]).z * mm,
      goPiston = (i) => (E) => move(CYL[i], 0, height(E, i)),
      goRod = (i) => (E) => {
        const a = E.th + Motor.PIN[i];
        return all(
          move(CYL[i], -r * sin(a), r * cos(a)),
          turn(0, -asin((r * sin(a)) / l))
        );
      };
    const set = (i, slow) => {
      const o = { go: goPiston(i), from: [0, 0, 330] },
        q = { go: goRod(i), from: [0, 0, 330] };
      add(piston, "alloy", {
        ...o,
        from: slow ? [0, 0, 420] : o.from,
        late: slow ? 0.3 : 0,
      });
      add(rings, "dark", {
        ...o,
        from: slow ? [0, 0, 560] : o.from,
        late: slow ? 0.3 : 0,
      });
      add(pin, "steel", {
        ...o,
        from: slow ? [120, 0, 420] : o.from,
        late: slow ? 0.3 : 0,
        first: slow,
      });
      add(rod, "steel", { ...q, late: slow ? 0.3 : 0 });
      add(shellTop, "bronze", { ...q, late: slow ? 0.3 : 0 });
    };
    const lids = (list) =>
      list.forEach((i, k) => {
        const late = list.length > 1 ? k * 0.12 : 0;
        add(shellLow, "bronze", { go: goRod(i), from: [0, 0, -150], late });
        add(rodCap, "steel", { go: goRod(i), from: [0, 0, -150], late });
        for (const y of [-33, 33])
          add(Z.shift(Z.lean(bolt(4, 26), PI), 0, y, -14), "dark", {
            bolt: true,
            go: goRod(i),
            from: [0, 0, -120],
            late: late + 0.35,
          });
      });
    next(
      "Piston 1, with rings, pin and rod",
      "The rings seal the gas in. The pin lets the rod swing.",
      [1.2, 0.22, 1.0, 130],
      { long: 1.25, saw: 1 }
    );
    set(0, true);
    next(
      "Its cap",
      "Closed round the crank from below.",
      [1.25, -0.12, 0.8, 30],
      { saw: 1 }
    );
    lids([0]);
    next(
      "Pistons 2, 3 and 4",
      "1 and 4 go up while 2 and 3 go down, so they balance.",
      [1.3, 0.18, 1.0, 120],
      { saw: 1, long: 1.2 }
    );
    [1, 2, 3].forEach((i) => {
      const n = steps.at(-1).parts.length;
      set(i, false);
      steps
        .at(-1)
        .parts.slice(n)
        .forEach((p) => (p.late = (i - 1) * 0.2));
    });
    lids([1, 2, 3]);
    steps
      .at(-1)
      .parts.forEach((p) => p.from[2] < 0 && (p.late = 0.55 + p.late / 2));
    next(
      "Turned by hand",
      "One turn of the crank: each piston goes down and up once.",
      [1.35, 0.14, 0.9, 100],
      { long: 1.6, hand: 2 * PI, saw: 1 }
    );

    // ------------------------------------------------ oil
    next(
      "Oil pump and pan",
      "The pump lifts oil from the pan to every bearing.",
      [0.9, -0.25, 1.1, 20]
    );
    add(
      Z.join(
        along(Z.push(Z.circle(20, 0, -92), 182, 199), 0),
        Z.tube(
          Z.bend([
            [185, 0, -100],
            [165, 0, -112],
            [90, 0, -119],
            [60, 0, -120],
          ]),
          5
        ),
        Z.shift(Z.rod(22, -130, -124), 50, 0, 0)
      ),
      "alloy",
      { from: [0, 0, -160] }
    );
    const pan = [
      [-113, -55],
      [-113, -60],
      [-95, -62],
      [-76, -138],
      [76, -138],
      [95, -62],
      [113, -60],
      [113, -55],
      [91, -55],
      [72, -133],
      [-72, -133],
      [-91, -55],
    ];
    const lid = [
      [-91, -56],
      [-74, -134],
      [74, -134],
      [91, -56],
    ];
    add(
      Z.join(
        along(Z.push(pan, -205, 205), 0),
        ...[-205, 201].map((x) => along(Z.push(lid, 0, 4), x))
      ),
      "dark",
      { from: [0, 0, -240], late: 0.3, cut: true }
    );
    add(
      along(
        Z.push(
          [
            [-79, -100],
            [-72, -132],
            [72, -132],
            [79, -100],
          ],
          -200,
          200
        ),
        0
      ),
      "oil",
      { from: [0, 0, -240], late: 0.3, cut: true, ghost: 0.55 }
    );

    // ------------------------------------------------ head
    next(
      "Head gasket",
      "A thin sheet that keeps fire, oil and water apart.",
      [0.85, 0.6, 1.0, 190]
    );
    add(
      Z.push(
        Z.rect(-205, -60, 205, 60, 10),
        DECK,
        HEAD,
        CYL.map((x) => Z.circle(B + 1, x, 0, 64))
      ),
      "copper",
      { from: [0, 0, 220], cut: true }
    );

    next(
      "Cylinder head",
      "It closes the cylinders. Gas enters on one side and leaves on the other.",
      [0.85, 0.35, 1.35, 330]
    );
    const side1 = [
      [96, 60],
      [99, 126],
      [92, 126],
      [91, 77],
      [67, 82.4],
      [25, 95],
      [13, 99],
      [13, 126],
    ];
    // over a cylinder the springs and tappets stand in pockets, square to their valves
    const side2 = [
      [96, 60],
      [99, 126],
      [92, 126],
      [91, 80],
      [61.5, 80],
      [52.6, 51.2],
      [19.9, 61.2],
      [28.6, 90],
      [13, 95],
      [13, 126],
    ];
    const over = (m) => m.map(([y, z]) => [-y, z]),
      back = (m) => [...m].reverse();
    // between the cylinders it is solid; over each one a port leads from the valves to the side
    const full = [[88, 0], ...side1, ...back(over(side1)), [-88, 0]],
      rim = (R, k) => [
        SEAT[0] + k * R * cos(LEAN),
        SEAT[1] - HEAD - k * R * sin(LEAN),
      ],
      above = (R) => [rim(R, -1), [12, 27], [22, 37], [42, 41], [94.2, 44]],
      under = (R) => [[90.9, 22], [64, 20], [48, 13], rim(R, 1)],
      [Ri, Re] = [M.dIn * 500 + 0.3, M.dEx * 500 + 0.3],
      middle = [
        [0, 13],
        ...above(Ri),
        ...side2,
        ...back(over(side2)),
        ...back(over(above(Re))),
      ],
      corner = (R) => [[B, 0], [88, 0], ...under(R)];
    const saddle = (s) => [
      [s * 36, 84],
      [s * 78, 78],
      [s * 78, 126],
      ...Z.arc(
        14,
        s > 0 ? 0 : PI,
        s > 0 ? -PI : 2 * PI,
        16,
        s * CAM[0],
        CAM[1] - HEAD
      ),
      [s * 36, 126],
    ];
    const seats = [-192, -96, 0, 96, 192];
    const place = (m) => Z.shift(m, 0, 0, HEAD);
    add(
      place(
        Z.join(
          ...[-205, -109, -13, 83, 179].map((x) =>
            along(Z.push(full, 0, 26), x)
          ),
          ...CYL.flatMap((x) => [
            along(Z.push(middle, -35, 35), x),
            along(Z.push(corner(Ri), -35, 35), x),
            along(Z.push(over(corner(Re)), -35, 35), x),
          ]),
          ...seats.flatMap((x) =>
            [1, -1].map((s) => along(Z.push(saddle(s), -7, 7), x))
          )
        )
      ),
      "alloy",
      { from: [0, 0, 200], cut: true, bench: true }
    );
    // ------------------------------------------------ valves
    const valveOf = (R) =>
        Z.turned(
          [
            [0, 0],
            [R, 0],
            [R, 2],
            [R * 0.62, 5.5],
            [4.6, 13],
            [3, 24],
            [3, 100],
            [0, 100],
          ],
          { n: 32 }
        ),
      coil = Z.coil(12, 1.7, 1.7, 36.3, 6), // 38 long when its valve is shut
      plateTop = Z.shift(Z.rod(14, 0, 3), 0, 0, 90),
      cup = Z.turned(
        [
          [0, 103],
          [16.4, 103],
          [16.4, 84],
          [14.6, 84],
          [14.6, 100],
          [0, 100],
        ].reverse(),
        { n: 36 }
      );
    /** what moves with one valve; s = 1 lets in (left), -1 lets out */
    const stem = (s, x) => (E, i) =>
      all(
        move(x, s * SEAT[0], SEAT[1]),
        turn(0, -s * LEAN),
        move(0, 0, -Motor.valve(E.th, i, s < 0) * mm)
      );
    next(
      "Sixteen valves",
      "Two large ones let the mixture in, two small ones let the burnt gas out.",
      [1.0, -0.3, 1.0, 480]
    );
    steps.at(-1).sits = ["Cylinder head"];
    const each = (f) =>
      CYL.forEach((c, i) => {
        for (const d of [-18, 18]) for (const s of [1, -1]) f(c + d, i, s);
      });
    each((x, i, s) => {
      const f = stem(s, x);
      add(
        valveOf((s > 0 ? M.dIn : M.dEx) * mm * 0.5),
        s > 0 ? "steel" : "bronze",
        {
          go: (E) => f(E, i),
          from: [0, 0, -120],
          bench: true,
          late: i * 0.12,
        }
      );
    });
    next(
      "Springs and tappets",
      "The springs shut the valves. The cams will press on the tappets.",
      [1.0, 0.42, 1.0, 550]
    );
    steps.at(-1).sits = ["Sixteen valves"];
    each((x, i, s) => {
      const f = stem(s, x);
      add(coil, "gold", {
        go: (E) => {
          const h = Motor.valve(E.th, i, s < 0) * mm;
          return all(
            move(x, s * SEAT[0], SEAT[1]),
            turn(0, -s * LEAN),
            move(0, 0, 52),
            size(1, 1, (38 - h) / 38)
          );
        },
        from: [0, 0, 200],
        bench: true,
        late: i * 0.08,
      });
      add(plateTop, "steel", {
        go: (E) => f(E, i),
        from: [0, 0, 220],
        bench: true,
        late: 0.15 + i * 0.08,
      });
      add(cup, "alloy", {
        go: (E) => f(E, i),
        from: [0, 0, 260],
        bench: true,
        late: 0.3 + i * 0.08,
      });
    });

    next(
      "The head goes on",
      "Let down onto the block, and ten long bolts pull it tight.",
      [0.9, 0.35, 1.35, 200],
      { lands: true }
    );
    for (const [i, x] of [-192, -96, 0, 96, 192].entries())
      for (const y of [-52, 52])
        add(bolt(5.5, 60), "dark", {
          at: [x, y * 0.42, HEAD + 97],
          from: [0, 0, 260],
          late: 0.45 + i * 0.06,
          spin: 6,
          bolt: true,
          cut: true,
        });

    // ------------------------------------------------ camshafts: each lobe is the curve that gives the lift
    next(
      "Two camshafts",
      "Each lobe opens a valve. They turn once while the crank turns twice.",
      [1.0, 0.5, 1.1, 330]
    );
    steps.at(-1).sits = ["Covers"];
    const lobe = (i, s) => {
      const face = atan2(-cos(LEAN), -s * sin(LEAN)), // from the cam to its tappet
        L = (a) => Motor.valve(2 * (face - a), i, s < 0) * mm,
        Rb = M.base * mm,
        n = 120;
      return Array.from({ length: n }, (_, k) => {
        const a = (2 * PI * k) / n,
          h = 1e-4,
          R = Rb + L(a),
          d = (L(a + h) - L(a - h)) / (2 * h);
        return [R * cos(a) - d * sin(a), R * sin(a) + d * cos(a)];
      });
    };
    for (const s of [1, -1]) {
      const m = [along(Z.rod(12, -203, 214), 0)];
      for (const x of seats) m.push(along(Z.rod(14, -9, 9), x));
      CYL.forEach((c, i) => {
        const o = lobe(i, s);
        for (const d of [-18, 18]) m.push(along(Z.push(o, -7, 7), c + d));
      });
      add(Z.join(...m), "steel", {
        go: (E) => all(move(0, s * CAM[0], CAM[1]), turn(0, E.th / 2)),
        from: [0, 0, 180],
        late: s > 0 ? 0 : 0.15,
      });
      for (const [k, x] of seats.entries()) {
        const over = [...Z.arc(24, 0, PI, 20), ...Z.arc(14.3, PI, 0, 20)];
        add(
          Z.shift(along(Z.push(over, -7, 7), x), 0, s * CAM[0], CAM[1]),
          "alloy",
          { from: [0, 0, 170], late: 0.4 + k * 0.05 }
        );
      }
    }

    // ------------------------------------------------ chain
    next(
      "Timing chain",
      "21 teeth below, 42 above: the cams turn at half the crank's speed.",
      [0.3, 0.12, 1.15, 190],
      { long: 1.2 }
    );
    steps.at(-1).sits = ["Timing chain"];
    const low = Z.sprocket(21, PITCH, 2.6),
      high = Z.sprocket(42, PITCH, 2.6),
      holes = Array.from({ length: 5 }, (_, k) =>
        Z.circle(9, 31 * cos((k * 2 * PI) / 5), 31 * sin((k * 2 * PI) / 5), 20)
      ),
      Rl = PITCH / (2 * sin(PI / 21)),
      Rh = PITCH / (2 * sin(PI / 42)),
      PLANE = 222;
    add(along(Z.push(low, -3, 3, [Z.circle(16.2, 0, 0, 32)]), PLANE), "dark", {
      go: spinX((E) => E.th),
      from: [130, 0, 0],
    });
    for (const s of [1, -1])
      add(along(Z.push(high, -3, 3, holes), PLANE), "dark", {
        go: (E) => all(move(0, s * CAM[0], CAM[1]), turn(0, E.th / 2)),
        from: [130, 0, 0],
        late: 0.1,
      });
    const path = Z.along(
        Z.round(
          [
            [0, 0, Rl],
            [CAM[0], CAM[1], Rh],
            [-CAM[0], CAM[1], Rh],
          ],
          0,
          720
        )
      ),
      links = 2 * Math.round(path.all / PITCH / 2),
      pitch = path.all / links,
      eye = (R) => [
        ...Z.arc(R, PI / 2, 1.5 * PI, 8, -PITCH / 2, 0),
        ...Z.arc(R, -PI / 2, PI / 2, 8, PITCH / 2, 0),
      ],
      plates = (w) =>
        Z.join(
          ...[-1, 1].map((s) =>
            along(Z.push(eye(3.1), s * w, s * (w + 1.1)), 0)
          )
        ),
      roller = Z.shift(along(Z.rod(2.5, -5.4, 5.4, 12), 0), 0, -PITCH / 2, 0),
      inner = Z.join(plates(3.4), roller),
      outer = Z.join(plates(4.6), roller);
    for (let k = 0; k < links; k++)
      add(k % 2 ? inner : outer, k % 2 ? "steel" : "gold", {
        go: (E) => {
          const [y, z, a] = path.at((k + 0.5) * pitch + E.th * Rl);
          return all(move(PLANE, y, z), turn(0, a));
        },
        from: [150, 0, 0],
        late: 0.3 + (0.35 * k) / links,
        plain: true,
      });
    next(
      "The valves at work",
      "Turned by hand again: twice round, and each valve opens once.",
      [1.3, 0.3, 0.8, 320],
      { long: 1.9, hand: 4 * PI, saw: 1 }
    );

    next("Covers", "They keep the oil inside.", [0.75, 0.35, 1.35, 190]);
    const front = Z.round(
        [
          [0, 0, Rl + 8],
          [CAM[0], CAM[1], Rh + 8],
          [-CAM[0], CAM[1], Rh + 8],
        ],
        0,
        160
      ),
      inside = Z.round(
        [
          [0, 0, Rl + 5],
          [CAM[0], CAM[1], Rh + 5],
          [-CAM[0], CAM[1], Rh + 5],
        ],
        0,
        160
      );
    add(
      Z.join(
        along(Z.push(front, 231, 234, [Z.circle(17, 0, 0, 32)]), 0),
        along(Z.push(front, 206, 231, [inside]), 0)
      ),
      "alloy",
      { from: [160, 0, 0], cut: true }
    );
    const dome = [
        [99, 0],
        [99, 16],
        [82, 46],
        [18, 50],
        [-18, 50],
        [-82, 46],
        [-99, 16],
        [-99, 0],
        [-95, 0],
        [-95, 14],
        [-79, 42],
        [79, 42],
        [95, 14],
        [95, 0],
      ],
      end = [
        [96, 0],
        [96, 15],
        [80, 44],
        [-80, 44],
        [-96, 15],
        [-96, 0],
      ];
    add(
      Z.shift(
        Z.join(
          along(Z.push(dome, -207, 207), 0),
          ...[-207, 204].map((x) => along(Z.push(end, 0, 3), x)),
          ...[-150, -50, 50, 150].map((x) =>
            Z.box(x - 34, 40, 46, x + 34, 46, 50.5)
          ),
          ...[-150, -50, 50, 150].map((x) =>
            Z.box(x - 34, -46, 46, x + 34, -40, 50.5)
          )
        ),
        0,
        0,
        HEAD + 126
      ),
      "red",
      { from: [0, 0, 220], late: 0.25, cut: true }
    );

    next(
      "Spark plugs and coils",
      "A spark lights the mixture just before the piston reaches the top.",
      [1.0, 0.45, 1.15, 330]
    );
    steps.at(-1).sits = ["Cylinder head", "Covers"];
    CYL.forEach((x, i) => {
      const o = { from: [0, 0, 230], late: i * 0.12 };
      add(
        Z.shift(
          Z.turned(
            [
              [0, 8],
              [1.6, 8],
              [1.6, 12],
              [6.5, 12],
              [6.5, 30],
              [11, 30],
              [11, 38],
              [7, 38],
              [7, 50],
              [0, 50],
            ],
            { n: 24 }
          ),
          x,
          0,
          HEAD
        ),
        "steel",
        o
      );
      add(
        Z.shift(
          Z.turned(
            [
              [0, 50],
              [6, 50],
              [6, 72],
              [9, 74],
              [9, 176],
              [0, 176],
            ],
            { n: 24 }
          ),
          x,
          0,
          HEAD
        ),
        "white",
        o
      );
      add(
        Z.shift(Z.box(x - 18, -13, 176, x + 18, 13, 200, 5), 0, 0, HEAD),
        "black",
        { ...o, late: o.late + 0.2 }
      );
    });

    // ------------------------------------------------ what goes in and out
    next(
      "Intake",
      "One pipe for each cylinder, a throttle for the driver's foot, and four injectors.",
      [0.85, 0.38, 1.5, 230]
    );
    steps.at(-1).sits = ["Intake"];
    const ins = CYL.map((x) =>
        Z.tube(
          Z.bend([
            [x, 98.5, HEAD + 35],
            [x, 118, HEAD + 40],
            [x, 160, HEAD + 62],
            [x, 192, HEAD + 104],
          ]),
          17,
          { n: 20 }
        )
      ),
      flat = CYL.map((x) =>
        Z.shift(
          Z.alongY(Z.push(Z.rect(-22, -38, 22, 38, 8), 0, 8)),
          x,
          95.8,
          HEAD + 35
        )
      );
    add(
      Z.join(
        ...ins,
        ...flat,
        Z.shift(
          along(
            Z.turned(
              [
                [0, -190],
                [28, -188],
                [35, -178],
                [35, 172],
                [30, 186],
                [30, 196],
              ],
              { n: 40 }
            ),
            0
          ),
          0,
          204,
          HEAD + 122
        ),
        Z.shift(along(Z.ring(26, 32, 194, 240), 0), 0, 204, HEAD + 122)
      ),
      "alloy",
      { from: [0, 240, 60], cut: true }
    );
    add(along(Z.push(Z.circle(25.6), -1, 1), 0), "bronze", {
      go: (E) =>
        all(
          move(220, 204, HEAD + 122),
          turn(1, (1 - E.pedal) * -1.45 + PI / 2 - PI / 2)
        ),
      from: [120, 240, 60],
      cut: true,
    });
    add(
      Z.shift(
        along(
          Z.turned(
            [
              [26, 240],
              [44, 250],
              [36, 320],
              [0, 326],
            ],
            { n: 40 }
          ),
          0
        ),
        0,
        204,
        HEAD + 122
      ),
      "blue",
      { from: [220, 0, 0], late: 0.45, cut: true }
    );
    add(
      Z.join(
        Z.shift(along(Z.rod(7, -175, 175), 0), 0, 142, HEAD + 92),
        ...CYL.map((x) =>
          Z.tube(
            [
              [x, 142, HEAD + 92],
              [x, 118, HEAD + 48],
            ],
            5.5
          )
        )
      ),
      "gold",
      { from: [0, 160, 160], late: 0.35, cut: true }
    );
    next("Exhaust", "Four pipes that meet in one.", [-0.85, 0.25, 1.6, 170]);
    const outs = CYL.map((x, i) =>
      Z.tube(
        Z.bend([
          [x, -97, HEAD + 35],
          [x, -122, HEAD + 30],
          [x - 14, -152, HEAD - 20],
          [-70 + x * 0.35, -158, 130],
          [-128 + (i % 2) * 26, -150 - (i > 1) * 22, 60],
          [-150 + (i % 2) * 10, -158, 30],
        ]),
        16,
        { n: 18 }
      )
    );
    add(
      Z.join(
        ...outs,
        ...CYL.map((x) =>
          Z.shift(
            Z.alongY(Z.push(Z.rect(-22, -38, 22, 38, 8), -8, 0)),
            x,
            -95.8,
            HEAD + 35
          )
        ),
        Z.tube(
          Z.bend([
            [-146, -158, 40],
            [-165, -178, 5],
            [-215, -208, -36],
            [-300, -212, -62],
          ]),
          (u) => 30 - 5 * u,
          { n: 24 }
        )
      ),
      "bronze",
      { from: [0, -260, 0] }
    );

    // ------------------------------------------------ belt
    next(
      "Alternator and water pump",
      "A belt turns them: one makes current, the other moves cooling water.",
      [0.45, 0.2, 1.3, 150]
    );
    const wheels = [
        [0, 0, 62],
        [-128, 118, 29],
        [0, 138, 44],
      ],
      pull = (R, bore = 8) =>
        Z.turned(
          [
            [bore, 243],
            [R - 3, 243],
            [R + 2, 243.6],
            [R, 245],
            [R, 255],
            [R + 2, 256.4],
            [R - 3, 257],
            [bore, 257],
          ],
          { closed: true, n: 48 }
        ),
      dots = (R) =>
        Array.from({ length: 5 }, (_, k) =>
          Z.shift(
            Z.rod(R * 0.13, 256, 259, 14),
            R * 0.62 * cos((k * 2 * PI) / 5),
            R * 0.62 * sin((k * 2 * PI) / 5),
            0
          )
        );
    add(
      Z.join(
        Z.shift(
          along(
            Z.turned([
              [0, 160],
              [40, 160],
              [48, 168],
              [48, 226],
              [40, 236],
              [0, 236],
            ]),
            0
          ),
          0,
          -128,
          118
        ),
        Z.shift(Z.box(170, -128, 108, 200, -92, 128), 0, 0, 0)
      ),
      "alloy",
      { from: [180, -120, 0] }
    );
    add(Z.shift(along(Z.rod(34, 234.2, 240), 0), 0, 0, 138), "alloy", {
      from: [200, 0, 0],
      late: 0.1,
      cut: true,
    });
    wheels.forEach(([y, z, R], i) =>
      add(
        along(Z.join(pull(R, y || z ? 8 : 16.2), ...dots(R)), 0),
        i ? "steel" : "dark",
        {
          go: (E) => all(move(0, y, z), turn(0, (E.th * 62) / R)),
          from: [200, 0, 0],
          late: 0.2 + i * 0.07,
        }
      )
    );
    add(
      along(
        Z.push(Z.round(wheels, 3.6, 200), 246, 254, [
          Z.round(wheels, 0.4, 200),
        ]),
        0
      ),
      "rubber",
      { from: [200, 0, 0], late: 0.5 }
    );

    // ------------------------------------------------ flywheel and clutch
    const REAR = -216;
    next(
      "Flywheel",
      "A heavy disc. It carries the crank from one push to the next.",
      [2.4, 0.2, 1.5, 140]
    );
    steps.at(-1).sits = ["Flywheel"];
    const teeth = Z.gear(116, 2.4, { play: 0.1 });
    add(
      along(Z.push(teeth, REAR - 12, REAR, [Z.circle(131, 0, 0, 60)]), 0),
      "steel",
      { go: spinX((E) => E.th), from: [-220, 0, 0] }
    );
    add(
      along(
        Z.turned(
          [
            [0, REAR - 22],
            [131, REAR - 22],
            [131, REAR],
            [0, REAR],
          ],
          { n: 72 }
        ),
        0
      ),
      "iron",
      { go: spinX((E) => E.th), from: [-220, 0, 0] }
    );
    for (let k = 0; k < 6; k++) {
      const a = (k * PI) / 3;
      add(
        Z.lean(
          Z.shift(Z.lean(bolt(5, 20), -PI / 2, 1), REAR - 22, 0, 32),
          a,
          0
        ),
        "dark",
        {
          go: spinX((E) => E.th),
          bolt: true,
          from: [-160, 0, 0],
          late: 0.45 + k * 0.04,
        }
      );
    }
    const SY = 137.9,
      SZ = 64.9;
    next(
      "Starter motor",
      "An electric motor whose small gear turns the flywheel until the engine fires.",
      [2.1, 0.22, 1.4, 140]
    );
    steps.at(-1).sits = ["Starter motor"];
    add(
      Z.shift(
        along(Z.join(Z.rod(33, -174, -60), Z.rod(8, -240, -174)), 0),
        0,
        137,
        64
      ),
      "black",
      { from: [0, 200, 0] }
    );
    add(Z.shift(along(Z.rod(15, -165, -75), 0), 0, 176, 88), "copper", {
      from: [0, 200, 0],
    });
    add(
      along(
        Z.push(Z.gear(11, 2.4, { play: 0.1 }), REAR - 11, REAR + 14, [
          Z.circle(8.4, 0, 0, 24),
        ]),
        0
      ),
      "steel",
      {
        go: (E) =>
          all(
            move(E.starter ? 0 : 24, SY, SZ),
            turn(0, meshed(116, 11, atan2(SZ, SY), E.th))
          ),
        from: [0, 200, 0],
      }
    );
    next(
      "Clutch",
      "Pressed together, engine and gearbox turn as one. The driver's left foot parts them.",
      [2.45, 0.2, 1.25, 120]
    );
    const gap = (E) => (1 - Math.min(1, E.clutch * 3)) * 3;
    add(
      along(
        Z.join(
          Z.push(Z.circle(108, 0, 0, 64), REAR - 30, REAR - 23, [
            Z.circle(70, 0, 0, 48),
          ]),
          Z.push(Z.circle(74, 0, 0, 48), REAR - 28, REAR - 25, [
            Z.circle(13, 0, 0, 24),
            ...Array.from({ length: 6 }, (_, k) =>
              Z.circle(9, 46 * cos(k * 1.0472), 46 * sin(k * 1.0472), 16)
            ),
          ]),
          Z.ring(13, 21, REAR - 40, REAR - 22.2)
        ),
        0
      ),
      "bronze",
      {
        go: (E) => all(move(-gap(E) * 0.5, 0, 0), turn(0, E.thg)),
        from: [-200, 0, 0],
      }
    );
    const finger = Array.from({ length: 12 }, (_, k) =>
      Z.lean(
        along(
          Z.push(
            [
              [-6, 30],
              [6, 30],
              [11, 78],
              [-11, 78],
            ],
            REAR - 50,
            REAR - 47
          ),
          0
        ),
        (k * PI) / 6
      )
    );
    add(
      Z.join(along(Z.ring(70, 108, REAR - 42, REAR - 31, 64), 0), ...finger),
      "steel",
      {
        go: (E) => all(move(-gap(E), 0, 0), turn(0, E.th)),
        from: [-260, 0, 0],
        late: 0.25,
      }
    );
    add(
      along(
        Z.turned(
          [
            [80, REAR - 52],
            [112, REAR - 48],
            [122, REAR - 24],
            [126, REAR - 24],
            [115, REAR - 52],
            [80, REAR - 56],
          ],
          { closed: true, n: 64 }
        ),
        0
      ),
      "dark",
      { go: spinX((E) => E.th), from: [-260, 0, 0], late: 0.25, cut: true }
    );
  }

  // ================================================================ gearbox
  const LAY = -78,
    [a1, a2] = Motor.TEETH.input,
    PLACE = [-600, -530, -470, null, -660];
  {
    next(
      "Gearbox: the first shafts",
      "21 teeth turn 31 below, all the time.",
      [2.0, 0.2, 1.35, 70, -520],
      {}
    );
    const g = (z, tip) => Z.gear(z, 3, { tip }),
      lay = (E) => meshed(a1, a2, -PI / 2, E.thg);
    add(
      along(
        Z.join(
          Z.rod(12, -396, -238),
          Z.push(g(a1), -414, -396),
          Z.rod(20, -426, -414)
        ),
        0
      ),
      "steel",
      {
        go: (E) => turn(0, E.thg),
        from: [0, 0, 240],
      }
    );
    const under = [
      Z.rod(14, -700, -392),
      Z.push(g(a2), -414, -396),
      ...Motor.TEETH.pairs
        .map(
          (p, i) =>
            p &&
            Z.push(g(p[0], p[0] > 30 ? 0.7 : 1), PLACE[i] - 9, PLACE[i] + 9)
        )
        .filter(Boolean),
    ];
    // each wheel of the lay shaft is turned so that it meets its partner
    add(along(Z.join(...under), 0), "steel", {
      go: (E) => all(move(0, 0, LAY), turn(0, lay(E))),
      from: [0, 0, -240],
      late: 0.25,
    });
    next(
      "Five gears",
      "Small on large pulls hard. Large on small goes fast.",
      [1.95, 0.24, 1.25, 60, -560]
    );
    add(
      along(
        Z.join(
          Z.rod(15, -790, -428),
          Z.rod(27, -443, -429),
          Z.rod(27, -572, -558),
          Z.rod(27, -699, -685)
        ),
        0
      ),
      "dark",
      {
        go: (E) => turn(0, E.thd),
        from: [0, 0, 240],
      }
    );
    Motor.TEETH.pairs.forEach((p, i) => {
      if (!p) return;
      const [zl, zo] = p;
      add(
        along(
          Z.join(
            Z.push(g(zo), PLACE[i] - 9, PLACE[i] + 9, [Z.circle(16, 0, 0, 32)]),
            Z.ring(22, 27, PLACE[i] - 14, PLACE[i] + 14, 40)
          ),
          0
        ),
        ["gold", "bronze", "copper", "", "gold"][i],
        {
          go: (E) => turn(0, meshed(zl, zo, PI / 2, lay(E))),
          from: [0, 0, 260],
          late: 0.15 + i * 0.1,
        }
      );
    });
    next(
      "Sliding rings",
      "The lever slides one of them: it locks one gear to the shaft.",
      [1.95, 0.34, 1.1, 60, -570]
    );
    const slide = [
      [-436, { 3: -17, 4: 13 }],
      [-565, { 1: -17, 2: 17 }],
      [-692, { 5: 15 }],
    ];
    slide.forEach(([x, at], i) =>
      add(
        along(
          Z.turned(
            [
              [27.8, -8],
              [36, -8],
              [36, -3],
              [32, -3],
              [32, 3],
              [36, 3],
              [36, 8],
              [27.8, 8],
            ],
            { closed: true, n: 40 }
          ),
          0
        ),
        "steel",
        {
          go: (E) =>
            all(
              move(x + (at[E.gear] ?? 0) * (E.ring ?? 1), 0, 0),
              turn(0, E.thd)
            ),
          from: [0, 0, 220],
          late: i * 0.15,
        }
      )
    );
    next(
      "Gearbox case",
      "Bolted to the engine's back.",
      [2.0, 0.3, 1.9, 130, -380]
    );
    const cone = [
      [118, -384],
      [170, -242],
      [172, -214],
      [176, -214],
      [175, -244],
      [124, -388],
      [70, -388],
      [70, -384],
    ];
    add(along(Z.turned(cone, { closed: true, n: 56 }), 0), "alloy", {
      from: [-260, 0, 0],
      cut: true,
    });
    const shell = Z.rect(-72, -136, 72, 66, 34),
      hollow = Z.rect(-66, -130, 66, 60, 30);
    add(
      Z.join(
        along(Z.push(shell, -732, -388, [hollow]), 0),
        along(Z.push(shell, -738, -732, [Z.circle(22, 0, 0, 32)]), 0),
        along(
          Z.turned(
            [
              [24, -784],
              [30, -784],
              [44, -738],
              [38, -738],
            ],
            { closed: true }
          ),
          0
        )
      ),
      "alloy",
      { from: [-260, 0, 0], late: 0.1, cut: true }
    );
  }
  return { CYL, DECK, HEAD, CAM, SEAT, LAY, PLACE, LEAN };
})();
