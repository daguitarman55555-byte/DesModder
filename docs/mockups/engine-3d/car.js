/*
 * The car: a light open two-seater with its engine in front and its driven wheels behind.
 * The crank's middle is the origin, and the axles are at the same height, 300 mm over the road.
 */
const Car = (() => {
  const { PI, sin, cos, hypot, abs, max, min } = Math,
    Z = Solids,
    { next, add, along, bolt, spinX, meshed, mat } = Kit,
    { move, turn, all } = mat;
  const FRONT = 600,
    REAR = -1800,
    TRACK = 690, // from the middle to the middle of a tyre
    ROAD = -300;

  /** half the body's width, its lowest and its highest line, at x */
  const shape = (x) => {
      const k = (a, b) => max(0, min(1, (x - a) / (b - a))),
        ease = (t) => t * t * (3 - 2 * t);
      return {
        w: 470 - 60 * ease(k(-700, 300)) - 215 * ease(k(250, 960)),
        lo: -135 + 60 * ease(k(500, 960)),
        hi: 330 - 10 * k(-700, 300) - 200 * ease(k(300, 960)),
        // the crown over the sides
        up: 118 - 58 * ease(k(300, 960)),
      };
    },
    /** the hood's line over the car at x: from the left side's top, over, to the right's */
    crown = (x, n = 28) => {
      const { w, hi, up } = shape(x);
      return Array.from({ length: n + 1 }, (_, i) => {
        const a = (PI * i) / n,
          c = cos(a),
          s = sin(a);
        return [x, w * Math.sign(c) * abs(c) ** 0.55, hi + up * s ** 0.75];
      });
    },
    range = (a, b, n) =>
      Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n),
    hood = (a, b, n) => Z.sheet(range(a, b, n).map((x) => crown(x)));
  const pipe = (pts, R, o) => Z.tube(pts, R, o),
    pair = (f) => Z.join(f(1), f(-1));
  const wheel = (() => {
    const tyre = Z.alongY(
        Z.turned(
          [
            [205, -80],
            [212, -96],
            [240, -104],
            [276, -100],
            [294, -86],
            [299, -66],
            [299, -40],
            [293, -38],
            [293, -32],
            [300, -30],
            [300, -4],
            [294, -2],
            [294, 2],
            [300, 4],
            [300, 30],
            [293, 32],
            [293, 38],
            [299, 40],
            [299, 66],
            [294, 86],
            [276, 100],
            [240, 104],
            [212, 96],
            [205, 80],
          ],
          { closed: true, n: 72 }
        )
      ),
      rim = Z.alongY(
        Z.join(
          Z.turned(
            [
              [214, -92],
              [205, -92],
              [205, 92],
              [214, 92],
              [214, 88],
              [197, 70],
              [186, 40],
              [186, -60],
              [197, -84],
            ].reverse(),
            { closed: true, n: 64 }
          ),
          ...range(0, 7, 7)
            .slice(0, 7)
            .map((k) => {
              const a = (2 * PI * k) / 7;
              return Z.lean(
                Z.push(
                  [
                    [34, -20],
                    [188, -13],
                    [188, 13],
                    [34, 20],
                  ],
                  44,
                  66
                ),
                a,
                2
              );
            }),
          Z.turned(
            [
              [0, 30],
              [52, 30],
              [52, 70],
              [30, 82],
              [0, 82],
            ],
            { n: 40 }
          )
        )
      ),
      nuts = Z.alongY(
        Z.join(
          ...range(0, 4, 4).map((k) =>
            Z.shift(
              Z.push(Z.circle(8, 0, 0, 6), 70, 80),
              38 * cos((k * 2 * PI) / 5),
              38 * sin((k * 2 * PI) / 5),
              0
            )
          )
        )
      ),
      disc = Z.alongY(
        Z.join(
          Z.ring(80, 138, -8, 8, 60),
          Z.turned(
            [
              [0, -30],
              [44, -30],
              [44, 8],
              [84, 8],
              [84, 14],
              [44, 30],
              [0, 30],
            ],
            { n: 40 }
          )
        )
      );
    return { tyre, rim, nuts, disc };
  })();
  /** a wheel's place: k = 0 in front, 1 behind; s = 1 left */
  const put = (k, s) => (E) =>
    all(
      move(k ? REAR : FRONT, s * TRACK, 0),
      turn(1, k ? E.thw : E.thf),
      // the right wheel is the left one, turned to face the other way
      s > 0 ? mat.id() : turn(2, PI)
    );

  function drive(from) {
    // ------------------------------------------------ to the rear axle
    next(
      "Propeller shaft",
      "It carries the turning to the back of the car.",
      [2.0, 0.35, 2.9, 60, -1000]
    );
    const joint = (x) =>
      Z.join(
        along(Z.rod(34, -9, 9), x),
        along(Z.push(Z.rect(-34, -12, 34, 12, 5), -28, 28), x),
        along(Z.push(Z.rect(-12, -34, 12, 34, 5), -28, 28), x)
      );
    add(
      Z.join(
        along(Z.rod(29, REAR + 330, from - 38), 0),
        joint(from - 30),
        joint(REAR + 318)
      ),
      "steel",
      {
        go: (E) => turn(0, E.thd),
        from: [-260, 0, 0],
      }
    );
    const m = 4.6,
      [zp, zr] = Motor.TEETH.final,
      Rp = (m * zp) / 2,
      Rr = (m * zr) / 2,
      apex = (f) => f;
    next(
      "Differential",
      "11 teeth turn 41, and the turning goes round the corner to the wheels.",
      [2.55, 0.32, 0.95, 60, -1640],
      { saw: 1 }
    );
    add(
      along(
        Z.join(
          // teeth cut on a cone reach deeper than flat ones: the small wheel's are short
          Z.push(
            Z.gear(zp, m, { play: 0.25, tip: 0.4 }),
            Rr,
            Rr * 0.72,
            [],
            0.72
          ),
          Z.rod(17, Rr, 288)
        ),
        REAR
      ),
      "steel",
      {
        go: (E) => all(move(REAR, 0, 0), turn(0, E.thd), move(-REAR, 0, 0)),
        from: [260, 0, 0],
      }
    );
    // the ring wheel is on the right, so that the wheels go forward
    const crownWheel = Z.join(
      Z.push(
        Z.gear(zr, m, { play: 0.25, tip: 0.5 }),
        Rp,
        Rp * 0.72,
        [Z.circle(64, 0, 0, 48)],
        0.72
      ),
      Z.ring(40, 88, Rp, Rp + 12, 60)
    );
    // both stand with a gap at 0: that is a tooth in a gap where they meet, on the pinion's far side
    add(
      Z.alongY(
        Z.map(
          crownWheel,
          (p) => [p[1], p[0], -p[2]],
          (n) => [n[1], n[0], -n[2]]
        )
      ),
      "gold",
      {
        go: (E) => all(move(REAR, 0, 0), turn(1, E.thd * (zp / zr))),
        from: [0, -260, 0],
        late: 0.12,
      }
    );
    // four small bevels let the wheels turn unlike in a bend
    const bevel = (z, r) =>
      Z.push(Z.gear(z, (2 * r) / z, { play: 0.12 }), r, r * 0.55, [], 0.55);
    const cage = (E) => all(move(REAR, 0, 0), turn(1, E.thd * (zp / zr)));
    for (const s of [1, -1]) {
      const side = Z.alongY(bevel(16, 30));
      add(s > 0 ? side : Z.lean(side, PI, 0), "steel", {
        go: cage,
        from: [0, s * 260, 0],
        late: 0.25,
      });
      const small = Z.lean(Z.alongX(bevel(16, 30)), PI / 16, 0);
      add(s > 0 ? small : Z.lean(small, PI, 1), "copper", {
        go: cage,
        from: [s * 200, 0, 0],
        late: 0.25,
      });
    }
    add(
      Z.join(
        Z.shift(
          Z.alongY(
            Z.turned(
              [
                [24, -96],
                [70, -90],
                [116, -52],
                [120, 0],
                [116, 52],
                [70, 90],
                [24, 96],
                [24, 90],
                [66, 84],
                [110, 48],
                [113, 0],
                [110, -48],
                [66, -84],
                [24, -90],
              ].reverse(),
              { closed: true, n: 48 }
            )
          ),
          REAR,
          0,
          0
        ),
        along(
          Z.turned(
            [
              [22, 112],
              [48, 112],
              [36, 250],
              [36, 290],
              [22, 290],
            ],
            { closed: true, n: 40 }
          ),
          REAR
        )
      ),
      "iron",
      {
        from: [0, 0, 260], // the pinion and the wheels' shafts go through holes in it
        sits: ["Differential", "Drive shafts and brakes"],
        late: 0.5,
        cut: true,
      }
    );
    // ------------------------------------------------ frame
    next(
      "Frame",
      "Steel tubes in triangles: light, and hard to bend.",
      [0.7, 0.42, 4.6, 40, -650],
      { long: 1.2 }
    );
    const y = (x) => shape(x).w - 26,
      rail = (s, z) =>
        [REAR - 250, REAR + 120, -1300, -700, -200, 300].map((x) => [
          x,
          s * y(x),
          z(x),
        ]),
      low = () => -118,
      high = (x) => (x < -1500 ? 210 : shape(max(x, -700)).hi - 34),
      posts = [-1900, -1420, -700, -250, 300];
    add(
      Z.join(
        pair((s) => pipe(rail(s, low), 14)),
        pair((s) => pipe(rail(s, high), 13)),
        ...posts.map((x) =>
          pair((s) =>
            pipe(
              [
                [x, s * y(x), -118],
                [x, s * y(x), high(x)],
              ],
              11
            )
          )
        ),
        ...posts.slice(1).map((x, i) =>
          pair((s) =>
            pipe(
              [
                [posts[i], s * y(posts[i]), high(posts[i])],
                [x, s * y(x), -118],
              ],
              10
            )
          )
        ),
        ...[-2050, -1420, 300].map((x) =>
          pipe(
            [
              [x, -y(x), -118],
              [x, y(x), -118],
            ],
            13
          )
        ),
        ...[-2050, -1420, 300].map((x) =>
          pipe(
            [
              [x, -y(x), high(x)],
              [x, y(x), high(x)],
            ],
            12
          )
        ),
        // the front: two frames that carry the wheels' arms
        pair((s) =>
          pipe(
            [
              [300, s * y(300), -118],
              [520, s * 205, -100],
              [700, s * 175, -95],
            ],
            13
          )
        ),
        pair((s) =>
          pipe(
            [
              [300, s * y(300), high(300)],
              [520, s * 205, 150],
              [700, s * 175, 110],
            ],
            12
          )
        ),
        ...[520, 700].map((x) =>
          pair((s) =>
            pipe(
              [
                [x, s * (x < 600 ? 205 : 175), x < 600 ? -100 : -95],
                [x, s * (x < 600 ? 205 : 175), x < 600 ? 150 : 110],
              ],
              11
            )
          )
        ),
        ...[520, 700].map((x) =>
          pipe(
            [
              [x, -(x < 600 ? 205 : 175), -98],
              [x, x < 600 ? 205 : 175, -98],
            ],
            11
          )
        ),
        pipe(
          [
            [700, -175, 110],
            [700, 175, 110],
          ],
          11
        )
      ),
      "frame",
      { from: [0, 0, -500] }
    );
    // ------------------------------------------------ wheels' arms
    next(
      "Wishbones, springs and dampers",
      "They let each wheel follow the road by itself.",
      [0.5, 0.4, 3.6, 0, 100]
    );
    Kit.steps.at(-1).sits = ["Frame", "Wishbones, springs and dampers"];
    const arms = pair((s) =>
        Z.join(
          pipe(
            [
              [520, s * 208, -88],
              [600, s * 575, -96],
              [700, s * 178, -84],
            ],
            11
          ),
          pipe(
            [
              [520, s * 208, 128],
              [600, s * 565, 112],
              [695, s * 180, 100],
            ],
            10
          ),
          pipe(
            [
              [600, s * 570, -96],
              [600, s * 566, 112],
            ],
            17
          ),
          pipe(
            [
              [600, s * 570, 0],
              [600, s * 612, 0],
            ],
            26
          ),
          pipe(
            [
              [470, s * 200, 20],
              [560, s * 575, 14],
            ],
            7
          )
        )
      ),
      back = pair((s) =>
        Z.join(
          pipe(
            [
              [REAR + 250, s * 400, -104],
              [REAR, s * 580, -100],
              [REAR - 210, s * 400, -104],
            ],
            12
          ),
          pipe(
            [
              [REAR + 220, s * 410, 120],
              [REAR, s * 575, 104],
              [REAR - 200, s * 410, 120],
            ],
            11
          ),
          Z.shift(
            Z.push(Z.rect(-34, -112, 34, 112, 14), -16, 16, [
              Z.circle(27, 0, 0, 28),
            ]),
            0,
            0,
            0
          ) &&
            Z.shift(
              Z.alongY(
                Z.push(Z.rect(-114, -34, 114, 34, 14), -14, 14, [
                  Z.circle(27, 0, 0, 28),
                ])
              ),
              REAR,
              s * 588,
              0
            )
        )
      );
    add(Z.join(arms, back), "dark", { from: [0, 0, -300] });
    const damper = (a, b) => {
      const d = b.map((v, i) => v - a[i]),
        L = hypot(...d),
        at = (k) => a.map((v, i) => v + d[i] * k),
        u = d.map((v) => v / L),
        w = [0, -u[2], u[1]].map((v) => v / hypot(u[1], u[2])),
        q = [
          u[1] * w[2] - u[2] * w[1],
          u[2] * w[0] - u[0] * w[2],
          u[0] * w[1] - u[1] * w[0],
        ];
      return [
        pipe([at(0), at(0.55)], 17),
        Z.join(
          pipe([at(0.5), at(1)], 8),
          pipe([at(0.94), at(0.97)], 34),
          pipe([at(0.2), at(0.23)], 34)
        ),
        Z.tube(
          range(0, 108, 108).map((i) => {
            const c = 30 * cos(i / 3),
              s = 30 * sin(i / 3),
              p = at(0.23 + 0.71 * (i / 108));
            return p.map((v, j) => v + c * w[j] + s * q[j]);
          }),
          5.5,
          { n: 8 }
        ),
      ];
    };
    for (const s of [1, -1])
      for (const [a, b] of [
        [
          [610, s * 480, -72],
          [600, s * 235, 225],
        ],
        [
          [REAR + 140, s * 470, -80],
          [REAR + 140, s * 338, 285],
        ],
      ]) {
        const [body, end, coil] = damper(a, b);
        add(body, "gold", { from: [0, 0, 260], late: 0.25 });
        add(end, "dark", { from: [0, 0, 260], late: 0.25 });
        add(coil, "red", { from: [0, 0, 260], late: 0.3 });
      }
    add(
      pair((s) =>
        pipe(
          [
            [600, s * 200, 222],
            [600, s * 250, 226],
          ],
          9
        )
      ),
      "frame",
      { from: [0, 0, 260], late: 0.25 }
    );

    next(
      "Drive shafts and brakes",
      "Out of the differential, one to each driven wheel.",
      [2.4, 0.4, 3.3, 0, -1650]
    );
    Kit.steps.at(-1).sits = [
      "Wishbones, springs and dampers",
      "Drive shafts and brakes",
      "Differential",
    ];
    for (const s of [1, -1])
      add(
        Z.join(
          Z.alongY(Z.rod(14, 30 * s, 655 * s)),
          Z.alongY(Z.rod(32, 104 * s, 158 * s)),
          Z.alongY(Z.rod(32, 500 * s, 560 * s))
        ),
        "steel",
        {
          go: (E) => all(move(REAR, 0, 0), turn(1, E.thw)),
          from: [0, s * 350, 0],
        }
      );
    for (const k of [0, 1])
      for (const s of [1, -1]) {
        const go = (E) =>
          all(move(k ? REAR : FRONT, s * 640, 0), turn(1, k ? E.thw : E.thf));
        add(wheel.disc, "steel", {
          go,
          on: "axle",
          from: [0, s * 300, 0],
          late: 0.25,
        });
        const a = 0.5;
        add(
          Z.shift(
            Z.alongY(
              Z.join(
                Z.push(
                  [...Z.arc(146, a, a + 0.8, 12), ...Z.arc(88, a + 0.8, a, 12)],
                  11,
                  26
                ),
                Z.push(
                  [...Z.arc(146, a, a + 0.8, 12), ...Z.arc(88, a + 0.8, a, 12)],
                  -26,
                  -11
                ),
                Z.push(
                  [
                    ...Z.arc(154, a, a + 0.8, 12),
                    ...Z.arc(141, a + 0.8, a, 12),
                  ],
                  -26,
                  26
                )
              )
            ),
            k ? REAR : FRONT,
            s * 640,
            0
          ),
          "red",
          {
            on: "axle",
            from: [0, s * 300, 0],
            late: 0.4,
          }
        );
      }
    next(
      "Wheels",
      "Alloy rims, soft tyres, five nuts each.",
      [0.75, 0.3, 5.2, 40, -600]
    );
    Kit.steps.at(-1).sits = ["Wheels", "Drive shafts and brakes"];
    for (const k of [0, 1])
      for (const s of [1, -1]) {
        const o = {
          go: put(k, s),
          on: "axle",
          from: [0, s * 700, 0],
          late: k * 0.12,
        };
        add(wheel.tyre, "rubber", o);
        add(wheel.rim, "alloy", o);
        add(wheel.nuts, "steel", { ...o, late: o.late + 0.25 });
      }
  }

  function body({ lever = true, under = "engine" } = {}) {
    next(
      "Floor, seats and controls",
      "Two seats low in the car, a wheel to steer by, and three pedals.",
      [2.3, 0.62, 3.4, 120, -1000]
    );
    Kit.steps.at(-1).sits = ["Body", "Floor, seats and controls"];
    const Y = (x) => shape(max(x, -700)).w - 32;
    // on both sides of the gearbox
    add(
      pair((k) =>
        Z.push(
          [
            [-1420, k * 106],
            [-400, k * 106],
            [-400, k * Y(-400)],
            [-1420, k * Y(-1400)],
          ],
          -103,
          -99
        )
      ),
      "dark",
      { from: [0, 0, -300] }
    );
    // a tunnel over the gearbox and the shaft
    const tunnel = [
      ...Z.arc(104, 0, PI, 20, 0, -8),
      [-104, -102],
      [-98, -102],
      ...Z.arc(98, PI, 0, 20, 0, -8),
      [98, -102],
      [104, -102],
    ];
    add(along(Z.push(tunnel, -1420, -800), 0), "black", { from: [0, 0, 300] });
    const seat = (s) => {
      const y0 = s * 262;
      return Z.join(
        Z.shift(
          Z.lean(Z.push(Z.rect(-210, -150, 210, 150, 40), 0, 80), -0.12, 1),
          -1050,
          y0,
          -66
        ),
        ...[-1, 1].map((k) =>
          Z.shift(
            Z.lean(Z.push(Z.rect(-210, -26, 200, 26, 24), 0, 118), -0.12, 1),
            -1050,
            y0 + k * 128,
            -66
          )
        ),
        Z.shift(
          Z.lean(
            Z.alongX(Z.push(Z.rect(-160, 0, 160, 500, 60), -70, 0)),
            -0.3,
            1
          ),
          -1210,
          y0,
          -30
        ),
        ...[-1, 1].map((k) =>
          Z.shift(
            Z.lean(
              Z.alongX(Z.push(Z.rect(-24, 20, 24, 400, 22), -70, 34)),
              -0.3,
              1
            ),
            -1210,
            y0 + k * 134,
            -30
          )
        )
      );
    };
    add(Z.join(seat(1), seat(-1)), "leather", {
      from: [0, 0, 400],
      late: 0.15,
    });
    const steer = Z.join(
      Z.tube(
        Z.circle(150, 0, 0, 48).map(([a, b]) => [a, b, 0]),
        12,
        { loop: true }
      ),
      ...[0, 2.2, -2.2].map((a) =>
        Z.lean(
          Z.push(
            [
              [-9, 20],
              [9, 20],
              [7, 146],
              [-7, 146],
            ],
            -5,
            1
          ),
          a + PI,
          2
        )
      ),
      Z.rod(30, -16, 10),
      Z.rod(11, -260, 0)
    );
    add(Z.shift(Z.lean(steer, -1.15, 1), -700, 275, 330), "black", {
      from: [-200, 0, 300],
      late: 0.3,
    });
    // the lever moves with the gear that is in
    if (lever)
      add(Z.join(Z.rod(7, 6, 150), Z.shift(Z.ball(22), 0, 0, 160)), "steel", {
        go: (E) => {
          const g = E.gear || 0,
            a = g ? (g % 2 ? -0.16 : 0.16) : 0,
            b = g ? (Math.ceil(g / 2) - 2) * -0.16 : 0;
          return all(move(-900, 0, 92), turn(1, -a), turn(0, b));
        },
        from: [0, 0, 300],
        late: 0.4,
      });
    add(
      Z.join(
        ...[205, 275, 345].map((y) =>
          Z.join(
            pipe(
              [
                [-430, y, 180],
                [-450, y, -20],
              ],
              7
            ),
            Z.box(-462, y - 24, -58, -448, y + 24, -12)
          )
        )
      ),
      "alloy",
      { from: [0, 0, 300], late: 0.4 }
    );

    next(
      "Body",
      "Thin sheet on the frame. It cuts through the air at the front.",
      [0.85, 0.35, 5.0, 100, -600],
      { long: 1.2 }
    );
    const side = (s) => {
      const rows = range(-1420, 300, 24).map((x) => {
        const q = shape(max(x, -700)),
          top =
            x < -760 && x > -1330
              ? q.hi - 95 * min(1, (x + 1330) / 60, (-760 - x) / 60)
              : q.hi;
        return [0, 0.25, 0.5, 0.75, 1].map((k) => [
          x,
          s * (q.w + 5 * sin(PI * k)),
          q.lo + (top - q.lo) * k,
        ]);
      });
      return Z.sheet(rows);
    };
    add(Z.join(side(1), side(-1)), "paint", {
      two: true,
      from: [0, 0, 500],
      saw2: true,
      cut: true,
    });
    // the scuttle in front of the driver, and the dashboard under its edge
    const dash = crown(-640);
    add(hood(-640, -330, 8), "paint", {
      two: true,
      from: [0, 0, 400],
      late: 0.15,
    });
    add(
      Z.shift(
        Z.alongX(
          Z.push(
            [
              ...dash.map((p) => [max(-426, min(426, p[1])), p[2] - 3]),
              [-426, 215],
              [426, 215],
            ],
            0,
            12
          )
        ),
        -636,
        0,
        0
      ),
      "black",
      { from: [0, 0, 400], late: 0.15 }
    );
    add(
      Z.join(
        ...[
          [205, 62],
          [345, 62],
          [40, 40],
          [-60, 40],
        ].map(([y, d]) =>
          Z.shift(
            Z.alongX(
              Z.join(
                Z.rod(d / 2, -8, 0, 32),
                Z.ring(d / 2 - 1, d / 2 + 4, -11, 0, 32)
              )
            ),
            -636,
            y,
            350
          )
        )
      ),
      "alloy",
      { from: [0, 0, 400], late: 0.2 }
    );
    // the tail: a rounded box with room for the tank
    const tail = range(-1420, -2230, 12).map((x) => {
      const t = (x + 1420) / -810,
        w = 455 - 40 * t * t,
        top = 300 + 24 * sin(PI * min(1, t * 1.4)) - 60 * t ** 4,
        lo = -118 + 150 * t * t;
      const inner = 1; // the wheels stand outside it
      return [
        ...[lo, lo + (top - 60 - lo) * 0.5, top - 60].map((z) => [x, w, z]),
        ...Z.arc(1, 0, PI, 14).map(([c, s]) => [
          x,
          w * Math.sign(c) * abs(c) ** 0.4 * inner,
          top - 60 + 60 * abs(s) ** 0.6,
        ]),
        ...[top - 60, lo + (top - 60 - lo) * 0.5, lo].map((z) => [x, -w, z]),
      ];
    });
    const last = tail.at(-1),
      close = Z.alongX(
        Z.push(
          last.map((p) => [p[1], p[2]]),
          0,
          3
        )
      );
    add(Z.join(Z.sheet(tail)), "paint", {
      two: true,
      from: [-600, 0, 100],
      late: 0.2,
    });
    add(Z.shift(close, -2232, 0, 0), "paint", {
      two: true,
      from: [-600, 0, 100],
      late: 0.2,
    });
    // the nose
    const nose = range(330, 960, 18).map((x) => {
      const { w, lo } = shape(x),
        c = crown(x, 20);
      const r = [
        [w - 26, lo],
        [w - 4, lo + 22],
      ];
      return [
        ...r.map(([y, z]) => [x, y, z]),
        ...c,
        ...r.reverse().map(([y, z]) => [x, -y, z]),
      ];
    });
    add(Z.sheet(nose), "paint", { two: true, from: [600, 0, 100], late: 0.3 });
    const lip = nose.at(-1);
    add(Z.tube(lip, 9, { loop: true }), "steel", {
      from: [600, 0, 100],
      late: 0.3,
    });
    const bars = [];
    for (let y = -150; y <= 150; y += 25) {
      const t = crown(958, 40).reduce((a, p) =>
        abs(p[1] - y) < abs(a[1] - y) ? p : a
      );
      bars.push(
        pipe(
          [
            [950, y, shape(958).lo + 6],
            [950, y, t[2] - 8],
          ],
          3,
          { n: 8 }
        )
      );
    }
    add(Z.join(...bars), "steel", { from: [600, 0, 100], late: 0.35 });
    add(
      Z.shift(
        Z.alongX(Z.push(Z.rect(-165, -80, 165, 150, 8), -20, 20)),
        800,
        0,
        0
      ),
      "dark",
      { from: [600, 0, 100], late: 0.1 }
    );

    next(
      "Wings, lamps and screen",
      "Last pieces.",
      [0.65, 0.28, 5.0, 100, -500]
    );
    Kit.steps.at(-1).sits = [
      "Frame",
      "Wishbones, springs and dampers",
      "Wings, lamps and screen",
      "Body",
    ];
    const wing = (R, w, a, b) =>
      Z.alongY(
        Z.sheet(
          [-w, -w * 0.9, -w * 0.5, 0, w * 0.5, w * 0.9, w].map((v) =>
            Z.arc(R + 14 * cos((v / w) * 1.5), a, b, 28).map(([p, q]) => [
              p,
              q,
              v,
            ])
          )
        )
      );
    for (const s of [1, -1]) {
      add(Z.shift(wing(326, 112, -1.15, 0.85), FRONT, s * TRACK, 0), "paint", {
        on: "axle",
        two: true,
        from: [0, s * 300, 200],
      });
      add(Z.shift(wing(338, 128, -1.25, 1.2), REAR, s * TRACK, 0), "paint", {
        two: true,
        from: [0, s * 300, 200],
      });
      add(
        Z.join(
          pipe(
            [
              [535, s * 215, 150],
              [545, s * 330, 262],
            ],
            9
          ),
          pipe(
            [
              [600, s * 566, 112],
              [540, s * 560, 250],
              [530, s * 572, 340],
              [530, s * 620, 347],
            ],
            6
          )
        ),
        "dark",
        { from: [0, 0, 300], late: 0.15 }
      );
      add(
        Z.shift(
          Z.alongX(
            Z.turned(
              [
                [0, -95],
                [40, -82],
                [72, -40],
                [80, 0],
                [80, 14],
                [0, 14],
              ],
              { n: 40 }
            )
          ),
          600,
          s * 350,
          318
        ),
        "steel",
        { from: [0, 0, 300], late: 0.2 }
      );
      add(
        Z.shift(
          Z.alongX(
            Z.turned(
              [
                [73, 14],
                [73, 17],
                [50, 27],
                [0, 33],
              ],
              { n: 40 }
            )
          ),
          600,
          s * 350,
          318
        ),
        "lamp",
        { glow: 0.55, from: [0, 0, 300], late: 0.2 }
      );
      add(Z.shift(Z.alongX(Z.rod(34, -12, 0)), -2235, s * 330, 150), "tail", {
        from: [-300, 0, 0],
        late: 0.3,
        glow: (E) => (E.brake > 0 ? 1 : 0.15),
      });
    }
    add(
      Z.tube(
        [
          [-560, 455, 336],
          [-600, 450, 620],
          [-600, 380, 650],
          [-600, -380, 650],
          [-600, -450, 620],
          [-560, -455, 336],
        ],
        10,
        { n: 10 }
      ),
      "steel",
      { from: [0, 0, 400], late: 0.35 }
    );
    add(
      Z.alongX(
        Z.push(
          [
            [-440, 0],
            [440, 0],
            [440, 1],
            [-440, 1],
          ],
          0,
          1
        )
      ) &&
        Z.sheet(
          [
            [-564, 418],
            [-580, 520],
            [-598, 640],
          ].map(([x, z]) =>
            range(-444, 444, 12).map((y) => [
              x,
              y,
              abs(y) > 400 && z < 440 ? z : z,
            ])
          )
        ),
      "glass",
      { two: true, alpha: 0.22, from: [0, 0, 400], late: 0.35 }
    );
    // behind the seats: a hoop that holds the car up if it turns over
    add(
      Z.tube(
        Z.bend([
          [-1510, 400, 200],
          [-1510, 400, 480],
          [-1512, 300, 640],
          [-1512, 0, 670],
          [-1512, -300, 640],
          [-1510, -400, 480],
          [-1510, -400, 200],
        ]),
        20,
        { n: 18 }
      ),
      "dark",
      { from: [0, 0, 400], late: 0.45 }
    );
    next(
      "Bonnet",
      `And the ${under} is out of the rain.`,
      [0.7, 0.35, 4.6, 120, -400]
    );
    add(hood(-330, 330, 14), "paint", {
      two: true,
      from: [0, 0, 620],
      bonnet: true,
    });
  }
  return { FRONT, REAR, ROAD, TRACK, shape, drive, body };
})();
