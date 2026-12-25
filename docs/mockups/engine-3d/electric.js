/*
 * Every part of the coil motor, its switches and its battery, in the order they are put on.
 * Its sizes come from coils.js, millimetres here. The motor lies along x, its axis AX over the
 * shaft that goes to the back. It turns the other way, so that after one pair of gears that shaft
 * turns as the petrol car's does.
 */
const Electric = (() => {
  const { next, add, along, bolt, meshed, mat, steps } = Kit,
    { move, turn, all } = mat,
    { PI, sin, cos, hypot, max, min, abs } = Math,
    Z = Solids,
    M = Coils.SIZE,
    mm = 1000,
    AX = 78,
    X0 = -150, // the middle of the motor
    HALF = (M.long * mm) / 2,
    BORE = M.bore * mm,
    OUT = M.out * mm,
    IN = OUT - M.yoke * mm, // the yoke's inside
    NECK = (M.neck * mm) / 2,
    ROTOR = BORE - M.gap * mm,
    CORE = ROTOR - M.magnet * mm,
    SLOT = (2 * PI) / M.teeth,
    axis = (m) => Z.shift(m, 0, 0, AX),
    /** where tooth k points */
    way = (k) => -k * SLOT,
    rotor = (E) => all(move(0, 0, AX), turn(0, -E.th));
  // the three groups, by the colour of their enamel
  const GROUP = [
    [0.88, 0.5, 0.16, 0.65, 0.35],
    [0.2, 0.6, 0.36, 0.65, 0.35],
    [0.5, 0.34, 0.76, 0.65, 0.35],
  ];
  /** a wire's colour: red for current one way, blue for the other, by its strength */
  const lit = (k) => (E) => {
      const u = max(-1, min(1, (E.i?.[k] ?? 0) / 330)),
        to = u > 0 ? [1, 0.12, 0.08] : [0.1, 0.3, 1],
        a = abs(u) ** 0.8 * 0.92;
      return [0, 1, 2]
        .map((j) => GROUP[k][j] * (1 - a) + to[j] * a)
        .concat([0.5 * (1 - a), 0.35]);
    },
    warm = (k) => (E) => 0.45 * min(1, abs(E.i?.[k] ?? 0) / 330);

  // ---------------------------------------------------------------- the stator
  next(
    "Steel sheets",
    "The stator: some four hundred thin sheets, each with twelve teeth.",
    [0.55, 0.28, 0.75, 80, X0],
    { long: 1.25 }
  );
  const hole = [],
    rim = (a) => [(BORE + 3) * cos(a), (BORE + 3) * sin(a)];
  for (let k = 0; k < M.teeth; k++) {
    const a = way(k),
      f = M.face / 2,
      at = (r, y) => [r * cos(a) - y * sin(a), r * sin(a) + y * cos(a)],
      yoke = Math.asin(NECK / IN);
    hole.push(
      ...Z.arc(BORE, a + f, a - f, 8),
      at(...rim(-f)),
      at(BORE + 6, -NECK),
      at(IN * cos(yoke), -NECK),
      ...Z.arc(IN, a - yoke - 0.02, a - SLOT + yoke + 0.02, 6),
      at2(k + 1, IN * cos(yoke), NECK),
      at2(k + 1, BORE + 6, NECK),
      at2(k + 1, ...rim(f))
    );
  }
  function at2(k, r, y) {
    const a = way(k);
    return [r * cos(a) - y * sin(a), r * sin(a) + y * cos(a)];
  }
  const N = 20,
    slab = along(Z.push(Z.circle(OUT, 0, 0, 96), 0, (2 * HALF) / N, [hole]), 0);
  for (let i = 0; i < N; i++)
    add(slab, "alloy", {
      go: () => move(X0 - HALF + (i * 2 * HALF) / N, 0, AX),
      from: [260 + 12 * i, 0, 0],
      late: (0.55 * i) / N,
      cut: true,
    });
  // ---------------------------------------------------------------- the coils
  const [TH, WI] = M.wire.map((v) => v * mm),
    LOW = BORE + 7.5,
    side = NECK + 1.2 + WI / 2,
    end = HALF + 1.5 + WI / 2;
  /** the wire's way: six turns round a tooth that points along y, from the bore outwards */
  const wound = (() => {
    const c = 5.4,
      once = [];
    for (const [sx, sz, a] of [
      [1, 1, 0],
      [-1, 1, PI / 2],
      [-1, -1, PI],
      [1, -1, 1.5 * PI],
    ])
      for (let i = 0; i <= 5; i++) {
        const t = a + (i * PI) / 10;
        once.push([sx * (end - c) + c * cos(t), sz * (side - c) + c * sin(t)]);
      }
    const path = [],
      n = once.length;
    for (let i = 0; i <= M.turns * n; i++) {
      const [x, z] = once[i % n];
      path.push([
        x,
        LOW + TH / 2 + ((IN - LOW - TH - 0.9) * i) / (M.turns * n),
        z,
      ]);
    }
    return path;
  })();
  /** flat wire along a path: `TH` high along y, `WI` wide across */
  function flat(path) {
    const m = { P: [], N: [] },
      K = path.length,
      ring = path.map((p, i) => {
        const a = path[max(0, i - 1)],
          b = path[min(K - 1, i + 1)],
          d = [b[0] - a[0], b[2] - a[2]],
          l = hypot(...d) || 1,
          u = [-d[1] / l, d[0] / l]; // across, in the plane of x and z
        return [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([s, h]) => [
          p[0] + (s * u[0] * WI) / 2,
          p[1] + (h * TH) / 2 - 0.0,
          p[2] + (s * u[1] * WI) / 2,
        ]);
      });
    const quad = (a, b, c, d) => {
      const u = b.map((v, j) => v - a[j]),
        w = d.map((v, j) => v - a[j]),
        n = [
          u[1] * w[2] - u[2] * w[1],
          u[2] * w[0] - u[0] * w[2],
          u[0] * w[1] - u[1] * w[0],
        ],
        l = hypot(...n) || 1,
        q = n.map((v) => v / l);
      m.P.push(a, b, c, a, c, d);
      m.N.push(q, q, q, q, q, q);
    };
    quad(...ring[0]);
    for (let i = 0; i + 1 < K; i++)
      for (let k = 0; k < 4; k++)
        quad(
          ring[i][(k + 1) % 4],
          ring[i][k],
          ring[i + 1][k],
          ring[i + 1][(k + 1) % 4]
        );
    quad(...[...ring[K - 1]].reverse());
    return m;
  }
  const coil = flat(wound);
  // paper round each tooth, so that the wire does not touch the steel
  next(
    "Insulation",
    "A thin sleeve round every tooth: no current may leak into the steel.",
    [0.4, 0.25, 0.62, 80, X0]
  );
  const sleeve = Z.alongY(
    Z.push(
      Z.rect(-NECK - 1, -HALF - 1.2, NECK + 1, HALF + 1.2, 2),
      LOW - 0.5,
      IN - 0.8,
      [Z.rect(-NECK - 0.2, -HALF - 0.4, NECK + 0.2, HALF + 0.4, 1.2)]
    )
  );
  const onTooth = (k) => all(move(X0, 0, AX), turn(0, way(k)));
  for (let k = 0; k < M.teeth; k++)
    add(sleeve, "white", {
      go: () => onTooth(k),
      from: [0, 0, 0],
      late: k * 0.045,
      slide: true,
      cut: false,
    });
  const wind = (list, slow) =>
    list.forEach((k, j) =>
      add(coil, "copper", {
        go: () => onTooth(k),
        tint: lit(k % 3),
        glow: warm(k % 3),
        grow: true,
        late: slow ? 0 : j * 0.07,
        slow,
      })
    );
  next(
    "The first coil",
    "Six turns of flat copper, wound round one tooth.",
    [0.45, 0.24, 0.5, 120, X0 + 40],
    { long: 1.5 }
  );
  wind([9], true);
  next(
    "Group A",
    "Four coils in a row make one group, a quarter of the way round from each other.",
    [0.4, 0.25, 0.62, 80, X0],
    { long: 1.1 }
  );
  wind([0, 3, 6]);
  next(
    "Groups B and C",
    "Twelve coils in three groups. Each group will get its own current.",
    [0.4, 0.25, 0.62, 80, X0],
    { long: 1.35 }
  );
  wind([1, 2, 4, 5, 7, 8, 10, 11]);
  steps.at(-1).sits = ["Insulation"];
  next(
    "Joining the coils",
    "A ring for each group, and one where all three meet. Three leads come out.",
    [2.7, 0.3, 0.72, 90, X0],
    { long: 1.1 }
  );
  const BACK = X0 - HALF - 12;
  [0, 1, 2, 3].forEach((g) => {
    const r = 78 + 5.4 * g,
      m = [
        Z.tube(
          Z.circle(r, 0, 0, 72).map(([a, b]) => [BACK - 4, a, b + AX]),
          2.3,
          { loop: true, n: 10 }
        ),
      ];
    if (g < 3) {
      const y = (g - 1) * 26,
        z = Math.sqrt(r * r - y * y);
      m.push(
        Z.tube(
          [
            [BACK - 4, y, z + AX],
            [BACK - 11, y, z + AX],
            [BACK - 11, y, AX + 128],
          ],
          3.2,
          { n: 10 }
        )
      );
    }
    add(Z.join(...m), "copper", {
      tint: g < 3 ? lit(g) : undefined,
      glow: g < 3 ? warm(g) : 0,
      from: [-160, 0, 0],
      late: g * 0.12,
    });
  });

  // ---------------------------------------------------------------- the rotor, made up beside it
  next(
    "Shaft and rotor steel",
    "The part that turns, made up beside the stator.",
    [0.6, 0.3, 0.95, 80, X0 + 200]
  );
  add(
    along(
      Z.turned(
        [
          [0, X0 - 158],
          [13, X0 - 158],
          [13, X0 - 78],
          [15, X0 - 78],
          [15, X0 + 78],
          [13, X0 + 78],
          [13, X0 + 104],
          [0, X0 + 104],
        ],
        { n: 32 }
      ),
      0
    ),
    "steel",
    { go: rotor, bench: true, from: [0, 0, 200] }
  );
  add(
    along(
      Z.push(Z.circle(CORE, 0, 0, 64), X0 - HALF, X0 + HALF, [
        Z.circle(15.1, 0, 0, 32),
        ...Array.from({ length: 8 }, (_, k) =>
          Z.circle(10, 37 * cos((k * PI) / 4), 37 * sin((k * PI) / 4), 20)
        ),
      ]),
      0
    ),
    "iron",
    { go: rotor, bench: true, from: [260, 0, 0], late: 0.3 }
  );
  next("Eight magnets", "North and south by turns, glued on.", [
    0.6,
    0.3,
    0.8,
    80,
    X0 + 240,
  ]);
  const half = (M.arc * PI) / M.pairs / 4;
  for (let k = 0; k < 2 * M.pairs; k++) {
    // seen from the stator, pole k stands at −k of the turning angle
    const a = -(k * PI) / M.pairs;
    add(
      along(
        Z.push(
          [
            ...Z.arc(ROTOR, a - half, a + half, 10),
            ...Z.arc(CORE, a + half, a - half, 10),
          ],
          X0 - HALF,
          X0 + HALF
        ),
        0
      ),
      k % 2 ? "blue" : "red",
      {
        go: rotor,
        bench: true,
        from: [0, 130 * cos(a), 130 * sin(a)],
        late: k * 0.06,
      }
    );
  }
  next(
    "The rotor goes in",
    "One millimetre of air is left all round. The magnets pull hard here.",
    [0.6, 0.28, 0.95, 80, X0 + 60],
    { lands: true }
  );
  next(
    "Currents, turned by hand",
    "Red flows one way, blue the other. The field goes round, and the magnets follow it.",
    [0.1, 0.1, 0.56, 70, X0],
    { long: 2.4, hand: PI, lit: true }
  );

  // ---------------------------------------------------------------- the housing
  next(
    "Housing and bearings",
    "The end plates hold the shaft exactly in the middle.",
    [0.55, 0.28, 0.95, 80, X0],
    { long: 1.15 }
  );
  const ribs = [];
  for (let k = 0; k < 24; k++) {
    const a = (k * PI) / 12 + PI / 24;
    ribs.push(
      Z.lean(
        along(
          Z.push(
            [
              [OUT + 11, -1.6],
              [OUT + 20, -1.2],
              [OUT + 20, 1.2],
              [OUT + 11, 1.6],
            ],
            X0 - 96,
            X0 + 96
          ),
          0
        ),
        a,
        0
      )
    );
  }
  add(
    axis(
      Z.join(
        along(Z.ring(OUT + 0.3, OUT + 12, X0 - 104, X0 + 96, 80), 0),
        ...ribs
      )
    ),
    "alloy",
    { from: [360, 0, 0], cut: true, shell: true }
  );
  for (const s of [1, -1]) {
    const x = s > 0 ? X0 + 96.3 : X0 - 104.3,
      plate = Z.join(
        Z.push(Z.circle(OUT + 12, 0, 0, 72), 0, 9 * s, [
          Z.circle(24, 0, 0, 40),
        ]),
        Z.ring(24, 34, 0, 13 * s, 40)
      );
    const m = s > 0 ? plate : plate;
    // the back plate lets the three leads out over the rim
    add(axis(along(m, x)), "alloy", {
      from: [s * 300, 0, 0],
      late: 0.25,
      cut: true,
      shell: true,
    });
    const b = x + s * 5;
    add(
      axis(
        along(
          Z.join(
            Z.ring(20.2, 23.8, -5, 5, 40),
            Z.ring(13.2, 16.6, -5, 5, 40),
            ...Array.from({ length: 9 }, (_, k) =>
              Z.shift(
                Z.ball(1.75, 8),
                18.4 * cos((k * 2 * PI) / 9),
                18.4 * sin((k * 2 * PI) / 9),
                0
              )
            )
          ),
          b
        )
      ),
      "steel",
      { from: [s * 330, 0, 0], late: 0.2 }
    );
    for (let k = 0; k < 8; k++) {
      const a = (k * PI) / 4 + PI / 8;
      add(
        axis(
          Z.lean(
            Z.shift(
              Z.lean(bolt(3, 14), (s * PI) / 2, 1),
              x + s * 9,
              OUT + 5,
              0
            ),
            a,
            0
          )
        ),
        "dark",
        { bolt: true, from: [s * 200, 0, 0], late: 0.5, shell: true }
      );
    }
  }
  steps.at(-1).sits = ["Joining the coils", "Cables"];
  next(
    "Angle sensor",
    "It tells the switches where the magnets stand, to a fraction of a degree.",
    [0.35, 0.2, 0.7, 80, X0 + 90]
  );
  add(along(Z.push(Z.gear(16, 2.4), X0 + 110, X0 + 113), 0), "steel", {
    go: rotor,
    from: [150, 0, 0],
    shell: true,
  });
  add(
    axis(
      along(
        Z.turned(
          [
            [30, X0 + 109.6],
            [34, X0 + 109.6],
            [34, X0 + 118],
            [0, X0 + 118],
            [0, X0 + 116],
            [30, X0 + 116],
            [30, X0 + 109.6],
          ],
          { n: 40 }
        ),
        0
      )
    ),
    "black",
    { from: [190, 0, 0], late: 0.25, shell: true }
  );

  // ---------------------------------------------------------------- battery and switches
  next(
    "Battery",
    "Ninety-six cells in a row, 3.6 volts each: 350 volts.",
    [0.75, 0.42, 1.7, 40, 60],
    { long: 1.3 }
  );
  const cell = Z.join(
    Z.push(Z.rect(-12.4, -72, 12.4, 72, 3), 0, 88),
    Z.shift(Z.rod(6, 88, 91, 14), 0, 45, 0),
    Z.shift(Z.rod(6, 88, 91, 14), 0, -45, 0)
  );
  add(
    Z.join(
      Z.push(Z.rect(-28, -312, 288, 312, 6), -112, -108),
      ...[-28, 284].map((x) => Z.box(x, -312, -108, x + 4, 312, 84)),
      ...[-312, 308].map((y) => Z.box(-24, y, -108, 284, y + 4, 84))
    ),
    "dark",
    { from: [0, 0, -260] }
  );
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 4; j++)
      for (let h = 0; h < 2; h++)
        add(cell, h ? "blue" : "blue", {
          go: () => move(-10.5 + i * 25.6, (j - 1.5) * 150, -106 + h * 94),
          from: [0, 0, 260],
          late: 0.12 + (h * 0.3 + (i + j) * 0.014),
          plain: true,
        });
  next(
    "Six switches",
    "Each group can be joined to the battery's + or its −, 12 000 times a second.",
    [0.7, 0.5, 0.95, 130, 100],
    { long: 1.15 }
  );
  const TOP = 92;
  add(
    Z.shift(Z.push(Z.rect(-110, -120, 110, 120, 6), 0, 8), 120, 0, TOP),
    "alloy",
    { from: [0, 0, 220] }
  );
  for (let k = 0; k < 3; k++)
    for (const up of [1, 0])
      add(
        Z.shift(
          Z.join(
            Z.push(Z.rect(-22, -30, 22, 30, 3), 0, 14),
            ...[-12, 0, 12].map((x) =>
              Z.box(x - 2, up ? 30 : -42, 4, x + 2, up ? 42 : -30, 7)
            )
          ),
          50 + k * 58,
          up ? 58 : -58,
          TOP + 8.2
        ),
        "black",
        {
          // a switch that is on lights up
          tint: (E) =>
            (E.on?.[k] ? 1 : 0) === up && E.ready
              ? [1, 0.75, 0.2, 0, 0.4]
              : [0.1, 0.1, 0.12, 0, 0.5],
          glow: (E) => ((E.on?.[k] ? 1 : 0) === up && E.ready ? 0.7 : 0),
          from: [0, 0, 220],
          late: 0.15 + 0.08 * k,
        }
      );
  add(
    Z.join(
      ...[0, 1, 2, 3]
        .map((k) => Z.shift(Z.alongY(Z.rod(13, -90, 90, 28)), 0, 0, 0))
        .slice(0, 1)
        .map((m) => Z.shift(m, 212, 0, TOP + 22))
    ),
    "blue",
    { from: [0, 0, 220], late: 0.45 }
  );
  // bars that carry each group's current from its two switches
  for (let k = 0; k < 3; k++)
    add(
      Z.box(50 + k * 58 - 7, -24, TOP + 12, 50 + k * 58 + 7, 24, TOP + 16),
      "copper",
      { tint: lit(k), glow: warm(k), from: [0, 0, 220], late: 0.5 }
    );
  steps.at(-1).sits = ["Six switches"];
  next(
    "Cables",
    "Two thick ones from the battery, three to the motor.",
    [1.1, 0.5, 1.25, 120, 0]
  );
  for (let k = 0; k < 3; k++) {
    const y = (k - 1) * 26,
      x = 50 + k * 58;
    add(
      Z.tube(
        Z.bend([
          [x, 0, TOP + 21],
          [x - 6, y * 0.3, TOP + 62 + k * 7],
          [-20, y, AX + 160 + k * 4],
          [BACK + 40, y, AX + 160],
          [BACK - 11, y, AX + 150],
          [BACK - 11, y, AX + 129],
        ]),
        6,
        { n: 14 }
      ),
      "copper",
      { tint: lit(k), glow: warm(k), from: [0, 0, 220], late: k * 0.1 }
    );
  }
  add(
    Z.tube(
      Z.bend([
        [270, 230, 96],
        [268, 220, 112],
        [240, 130, 122],
        [212, 98, TOP + 22],
      ]),
      7,
      { n: 14 }
    ),
    "red",
    { from: [0, 0, 220], late: 0.35 }
  );
  add(
    Z.tube(
      Z.bend([
        [270, -230, 96],
        [268, -220, 112],
        [240, -130, 122],
        [212, -98, TOP + 22],
      ]),
      7,
      { n: 14 }
    ),
    "black",
    { from: [0, 0, 220], late: 0.35 }
  );
  steps.at(-1).sits = [
    "Cables",
    "Six switches",
    "Battery",
    "Joining the coils",
  ];

  // ---------------------------------------------------------------- one pair of gears
  const [za, zb] = Coils.GEAR,
    GX = X0 - 142; // where they stand
  next(
    "One pair of gears",
    "20 teeth turn 32. The motor pulls from standstill, so there is no clutch and no gear lever.",
    [2.3, 0.3, 1.0, 50, -260]
  );
  add(
    along(
      Z.push(Z.gear(za, 3), GX - 10, GX + 10, [Z.circle(13.2, 0, 0, 24)]),
      0
    ),
    "gold",
    { go: rotor, from: [-220, 0, 0] }
  );
  add(
    along(
      Z.join(
        Z.push(Z.gear(zb, 3), GX - 10, GX + 10),
        Z.rod(16, GX - 70, GX + 18)
      ),
      0
    ),
    "steel",
    {
      go: (E) => turn(0, meshed(za, zb, -PI / 2, -E.th)),
      from: [-260, 0, 0],
      late: 0.15,
    }
  );
  const oval = (r1, r2) =>
    Z.round(
      [
        [0, AX, r1],
        [0, 0, r2],
      ],
      0,
      120
    );
  add(
    Z.join(
      along(Z.push(oval(44, 62), GX - 18, GX + 24, [oval(39, 57)]), 0),
      along(
        Z.push(oval(44, 62), GX - 22, GX - 18, [Z.circle(20, 0, 0, 32)]),
        0
      ),
      along(
        Z.push(oval(44, 62), GX + 19, GX + 24, [Z.circle(14.5, 0, AX, 32)]),
        0
      )
    ),
    "alloy",
    { from: [-260, 0, 0], late: 0.45, cut: true, shell: true }
  );
  return { AX, X0, HALF, way, BORE, IN, OUT, OUTPUT: GX - 70, GROUP };
})();
