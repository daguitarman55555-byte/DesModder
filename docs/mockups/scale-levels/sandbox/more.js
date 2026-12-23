// Things made of several parts, tools set up for a job, and more examples, for every level. Each is built with
// the level's own `add` and `place`, so nothing here has physics of its own. Loaded after the levels.
(() => {
  const MS = 1.98847e30,
    AU = 1.495978707e11,
    PI = Math.PI,
    rnd = (w) => (Math.random() - 0.5) * w;
  /** give level S new items [key, name, group, help, make(x, y, dx, dy, dragged)] and examples */
  const extend = (S, items, presets = []) => {
    const by = Object.fromEntries(items.map((r) => [r[0], r[4]])),
      old = S.place;
    S.place = function (k, x, y, dx = 0, dy = 0, dragged = false, ...more) {
      return by[k]
        ? by[k](x, y, dx, dy, dragged)
        : old.call(this, k, x, y, dx, dy, dragged, ...more);
    };
    S.items.push(...items.map(([k, name, g, help]) => ({ k, name, g, help })));
    S.presets.push(...presets);
  };
  /** an item that the level's own `place` already knows */
  const known = (S, items) =>
    S.items.push(...items.map(([k, name, g, help]) => ({ k, name, g, help })));

  // ================================================================ space
  {
    const SP = SB.space;
    /** bodies on one line at their mean distances (m), each on a circle about the first */
    const system = (view, warp, [k0, ...list]) => {
      SP.clear();
      SP.view = view;
      SP.o.warp = warp;
      const A = SP.add(k0, 0, 0);
      list.forEach(([k, a, turn], i) => {
        const t = turn ?? i * 2.39996;
        SP.circular(SP.add(k, a * Math.cos(t), a * Math.sin(t)), A);
      });
      SP.E0 = SP.energy();
      return A;
    };
    /** two bodies a apart on circles about their common centre */
    const pair = (k1, k2, a, x = 0, y = 0) => {
      const A = SP.add(k1, x, y),
        B = SP.add(k2, x + a, y),
        M = A.m + B.m,
        v = Math.sqrt((G * M) / a);
      A.x -= (a * B.m) / M;
      B.x -= (a * B.m) / M;
      A.vy = (-v * B.m) / M;
      B.vy = (v * A.m) / M;
      return [A, B, M];
    };
    const done = (f) => (x, y, dx, dy, dragged) => {
      const v = dragged ? SP.dragVel(dx, dy) : [0, 0],
        n = SP.b.length;
      f(x, y);
      for (const p of SP.b.slice(n)) {
        p.vx += v[0];
        p.vy += v[1];
      }
      SP.E0 = SP.energy() + SP.heat;
    };
    /** n equal suns on a circle of radius r, turning so that they hold it */
    const polygon = (k, n, r, x, y) => {
      const m = SP.add(k, x + r, y).m;
      SP.b.pop();
      let s = 0;
      for (let i = 1; i < n; i++) s += 1 / (4 * Math.sin((PI * i) / n));
      const v = Math.sqrt((G * m * s) / r);
      for (let i = 0; i < n; i++) {
        const a = (2 * PI * i) / n;
        SP.add(
          k,
          x + r * Math.cos(a),
          y + r * Math.sin(a),
          -v * Math.sin(a),
          v * Math.cos(a)
        );
      }
    };
    const eight = (x, y) => {
      // Chenciner and Montgomery's orbit: three equal masses chase each other round a figure eight
      const L = SP.view / 5,
        V = Math.sqrt((G * MS) / L);
      for (const [a, b, u, w] of [
        [0.97000436, -0.24308753, 0.466203685, 0.43236573],
        [-0.97000436, 0.24308753, 0.466203685, 0.43236573],
        [0, 0, -0.93240737, -0.86473146],
      ])
        SP.add("sun", x + a * L, y + b * L, u * V, w * V);
    };
    const cluster = (x, y) => {
      // thirty stars in virial balance: twice the motion equals the pull
      const R = SP.view / 6,
        n = 30,
        from = SP.b.length;
      for (let i = 0; i < n; i++) {
        const r = R * Math.sqrt(Math.random()),
          a = Math.random() * 2 * PI;
        SP.add("red", x + r * Math.cos(a), y + r * Math.sin(a), rnd(1), rnd(1));
      }
      const P = SP.b.slice(from);
      let U = 0,
        K = 0;
      for (let i = 0; i < n; i++) {
        K += 0.5 * P[i].m * (P[i].vx ** 2 + P[i].vy ** 2);
        for (let j = 0; j < i; j++)
          U +=
            (G * P[i].m * P[j].m) /
            Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y);
      }
      const f = Math.sqrt(U / 2 / K);
      for (const p of P) {
        p.vx *= f;
        p.vy *= f;
      }
    };
    const g = "Groups";
    extend(
      SP,
      [
        [
          "eight",
          "Three stars in a figure eight",
          g,
          "three equal suns that chase each other round one path",
          done(eight),
        ],
        [
          "tri3",
          "Three stars in a triangle",
          g,
          "Lagrange's triangle: a balance that a small push ruins",
          done((x, y) => polygon("sun", 3, SP.view / 7, x, y)),
        ],
        [
          "sq4",
          "Four stars in a square",
          g,
          "it turns as one, for a while",
          done((x, y) => polygon("sun", 4, SP.view / 7, x, y)),
        ],
        [
          "hier",
          "Triple star (a pair and a third)",
          g,
          "how most triple stars last: two close, one far",
          done((x, y) => {
            const [A, B, M] = pair("sun", "sun", SP.view / 24, x, y),
              r = SP.view / 5,
              c = SP.add("red", x + r, y),
              v = Math.sqrt((G * (M + c.m)) / r);
            c.vy = (v * M) / (M + c.m);
            for (const p of [A, B]) p.vy -= (v * c.m) / (M + c.m);
          }),
        ],
        [
          "five",
          "Star with five planets",
          g,
          "each 1.6 times as far out as the last",
          done((x, y) => {
            const A = SP.add("sun", x, y);
            ["merc", "venus", "earth", "nep5", "jup"].forEach((k, i) => {
              const r = (SP.view / 30) * 1.6 ** i,
                t = i * 2.4;
              SP.circular(
                SP.add(
                  k === "nep5" ? "neptune" : k,
                  x + r * Math.cos(t),
                  y + r * Math.sin(t)
                ),
                A
              );
            });
          }),
        ],
        [
          "cluster",
          "Cluster of 30 stars",
          g,
          "thirty red dwarfs held by their own pull; now and then one is thrown out",
          done(cluster),
        ],
        [
          "shower",
          "Shower of comets",
          g,
          "twelve small ice bodies side by side",
          done((x, y) => {
            for (let i = 0; i < 12; i++)
              SP.add(
                "c67p",
                x + rnd(SP.view / 12),
                y + (i - 6) * (SP.view / 90)
              );
          }),
        ],
        [
          "retro",
          "Two rings turning opposite ways",
          g,
          "dust round the nearest body, half of it backwards",
          (x, y) => {
            const A = SP.attractor(x, y);
            if (!A) return "Place something for the dust to go round first.";
            const r = Math.max(Math.hypot(x - A.x, y - A.y), (A.R || 0) * 1.5);
            for (let i = 0; i < 80; i++) {
              const a = Math.random() * 2 * PI,
                q = r * (i % 2 ? 1 : 0.85),
                p = {
                  k: "dust",
                  name: "ring particle",
                  m: 0,
                  R: 0,
                  x: A.x + q * Math.cos(a),
                  y: A.y + q * Math.sin(a),
                  vx: 0,
                  vy: 0,
                  test: true,
                  trail: [],
                };
              SP.b.push(p);
              SP.circular(p, A, i % 2 ? 1 : -1);
            }
          },
        ],
      ],
      [
        [
          "The whole Solar System",
          () =>
            system(
              9.6e12,
              400,
              [
                "sun",
                ["merc", 0.387 * AU],
                ["venus", 0.723 * AU],
                ["earth", AU],
                ["mars", 1.524 * AU],
                ["ceres", 2.77 * AU],
                ["jup", 5.204 * AU],
                ["sat", 9.583 * AU],
                ["uranus", 19.19 * AU],
                ["neptune", 30.07 * AU],
              ].filter((r) => r === "sun" || SP.items.some((i) => i.k === r[0]))
            ),
        ],
        [
          "The inner planets",
          () =>
            system(5e11, 15, [
              "sun",
              ["merc", 0.387 * AU],
              ["venus", 0.723 * AU],
              ["earth", AU],
              ["mars", 1.524 * AU],
            ]),
        ],
        [
          "Jupiter and Galileo's four moons",
          () =>
            system(4.2e9, 0.6, [
              "jup",
              ["io", 4.217e8],
              ["europa", 6.711e8],
              ["ganymede", 1.0704e9],
              ["callisto", 1.8827e9],
            ]),
        ],
        [
          "Saturn's moons",
          () => {
            system(2.8e9, 0.6, [
              "sat",
              ["mimas", 1.8554e8],
              ["enceladus", 2.3804e8],
              ["rhea", 5.2711e8],
              ["titan", 1.22187e9],
            ]);
            SP.place("ring", 1.1e8, 0, 0, 0, false);
            SP.E0 = SP.energy();
          },
        ],
        [
          "Mars, Phobos and Deimos",
          () =>
            system(5.4e7, 0.05, [
              "mars",
              ["phobos", 9.376e6],
              ["deimos", 2.3463e7],
            ]),
        ],
        [
          "Pluto and Charon dance",
          () => {
            SP.clear();
            SP.view = 5e7;
            SP.o.warp = 1.2;
            pair("pluto", "charon", 1.9596e7);
            SP.E0 = SP.energy();
          },
        ],
        [
          "TRAPPIST-1's worlds",
          () =>
            system(1.7e10, 0.7, [
              "trappist",
              ["t1b", 0.01154 * AU],
              ["t1d", 0.02227 * AU],
              ["t1e", 0.02925 * AU],
              ["t1g", 0.04683 * AU],
            ]),
        ],
        [
          "Alpha Centauri A and B",
          () => {
            SP.clear();
            SP.view = 8e12;
            SP.o.warp = 1500;
            pair("acenA", "acenB", 23.3 * AU);
            SP.E0 = SP.energy();
          },
        ],
        [
          "A planet with two suns (Kepler-16)",
          () => {
            SP.clear();
            SP.view = 2.9e11;
            SP.o.warp = 12;
            // 0.6897 and 0.20255 suns, 0.2243 AU apart
            const [A, B] = pair("red", "red", 0.22431 * AU),
              m = [0.6897 * MS, 0.20255 * MS],
              M = m[0] + m[1],
              a = 0.22431 * AU,
              v = Math.sqrt((G * M) / a);
            Object.assign(A, {
              m: m[0],
              R: 0.6489 * 6.957e8,
              name: "Kepler-16 A",
              x: (-a * m[1]) / M,
              vy: (-v * m[1]) / M,
            });
            Object.assign(B, {
              m: m[1],
              R: 0.2262 * 6.957e8,
              name: "Kepler-16 B",
              x: (a * m[0]) / M,
              vy: (v * m[0]) / M,
            });
            SP.circular(SP.add("k16b", 0.7048 * AU, 0), {
              x: 0,
              y: 0,
              vx: 0,
              vy: 0,
              m: M,
            });
            SP.E0 = SP.energy();
          },
        ],
        [
          "Three stars in a figure eight",
          () => {
            SP.clear();
            SP.view = 6e11;
            SP.o.warp = 20;
            eight(0, 0);
            SP.E0 = SP.energy();
          },
        ],
        [
          "The merger heard in 2015 (GW150914)",
          () => {
            SP.clear();
            SP.view = 2.6e6;
            SP.o.warp = 6e-7;
            const a = 9e5,
              [A, B, M] = pair("gw36", "gw31", a),
              // the first relativistic correction to a circle's speed
              f = Math.sqrt(
                1 - ((3 - (A.m * B.m) / M ** 2) * G * M) / (a * C * C)
              );
            A.vy *= f;
            B.vy *= f;
            SP.E0 = SP.energy();
          },
        ],
        [
          "A star cluster",
          () => {
            SP.clear();
            SP.view = 2e12;
            SP.o.warp = 60;
            cluster(0, 0);
            SP.E0 = SP.energy();
          },
        ],
      ]
    );
  }

  // ================================================================ beam
  {
    const BM = SB.beam,
      M = SB.more.beam,
      gun = (sp, KE, o = {}) => ({
        k: "gun",
        ang: 0,
        sp,
        KE,
        rate: 5,
        spread: 0,
        w: 0,
        acc: 0,
        ...o,
      });
    // the level's own gun decides the fields a gun needs: copy one and change it
    const mk = (sp, x, y, KE, ang, o) => {
      BM.place("gun-e", x, y, 0, 0, false);
      const f = BM.things.at(-1);
      return Object.assign(f, gun(sp, KE), { x, y, ang }, o);
    };
    known(BM, [
      ...Object.entries(M.species).map(([k, v]) => [
        "gun-" + k,
        v.name[0].toUpperCase() + v.name.slice(1) + " source",
        "Ions and rare particles",
        `mass ${(v.m / 1.6605390666e-27).toPrecision(6)} u; drag to aim`,
      ]),
      ...Object.entries(M.fields).map(([k, v]) => [
        k,
        v.name,
        "Fields",
        v.help,
      ]),
      ...Object.entries(M.foils).map(([k, v]) => [
        k,
        v.name,
        "Matter",
        `Rutherford scattering off nuclei of charge ${v.Z}`,
      ]),
    ]);
    const L = () => BM.view;
    extend(
      BM,
      [
        [
          "sheet",
          "Wide electron sheet",
          "Ready-made",
          "nine electron guns in a column",
          (x, y) => {
            for (let i = -4; i <= 4; i++)
              mk("e", x, y + i * L() * 0.02, 5000, 0, { rate: 2 });
          },
        ],
        [
          "fan",
          "Fan of electrons",
          "Ready-made",
          "seven directions at once",
          (x, y) => {
            for (let i = -3; i <= 3; i++)
              mk("e", x, y, 5000, i * 0.12, { rate: 2 });
          },
        ],
        [
          "mixed",
          "Mixed ion source (C-12, C-13, C-14)",
          "Ready-made",
          "three carbons at one energy, for a mass spectrometer",
          (x, y) => {
            for (const s of ["C12", "C13", "C14"])
              mk(s, x, y, 1000, 0, { rate: 2 });
          },
        ],
        [
          "fodo",
          "Four quadrupoles in a row",
          "Ready-made",
          "in, out, in, out: together they focus both ways",
          (x, y) => {
            for (let i = 0; i < 4; i++)
              BM.things.push({
                k: "magquad",
                x: x + (i - 1.5) * L() * 0.17,
                y,
                w: L() * 0.05,
                h: L() * 0.2,
                G: i % 2 ? -5 : 5,
              });
          },
        ],
        [
          "chicane",
          "Four magnets that sidestep a beam",
          "Ready-made",
          "slow particles take the longer way: it squeezes a bunch",
          (x, y) => {
            [1, -1, -1, 1].forEach((s, i) =>
              BM.things.push({
                k: "B",
                x: x + (i - 1.5) * L() * 0.18,
                y,
                w: L() * 0.08,
                h: L() * 0.4,
                B: s * 0.002,
              })
            );
          },
        ],
        [
          "catch",
          "Three screens in a row",
          "Ready-made",
          "each with a gap but the last: how wide is the beam as it goes?",
          (x, y) => {
            for (let i = 0; i < 3; i++)
              BM.things.push({
                k: i < 2 ? "slit" : "screen",
                x1: x + i * L() * 0.12,
                y1: y - L() * 0.12,
                x2: x + i * L() * 0.12,
                y2: y + L() * 0.12,
                gap: L() * 0.02,
                hits: [],
              });
          },
        ],
      ],
      [
        [
          "Carbon dating: weigh C-12, C-13 and C-14",
          () => {
            BM.clear();
            BM.view = 0.4;
            BM.o.warp = 1.5e-6;
            BM.things.push({ k: "B", x: 0, y: 0.06, w: 0.38, h: 0.2, B: 0.45 });
            for (const s of ["C12", "C13", "C14"])
              mk(s, -0.17, -0.06, 1000, PI / 2, { rate: 4 });
            BM.things.push({
              k: "screen",
              x1: -0.12,
              y1: -0.045,
              x2: 0.17,
              y2: -0.045,
              hits: [],
            });
          },
        ],
        [
          "An undulator makes electrons wiggle",
          () => {
            BM.clear();
            BM.view = 0.6;
            BM.o.warp = 1.5e-9;
            BM.things.push({
              k: "undulator",
              x: 0.02,
              y: 0,
              w: 0.4,
              h: 0.08,
              B: 0.05,
              lam: 0.05,
            });
            mk("e", -0.25, 0, 5e6, 0, { rate: 4 });
          },
        ],
        [
          "Protons stop in water (Bragg)",
          () => {
            BM.clear();
            BM.view = 0.3;
            BM.o.warp = 6e-10;
            BM.things.push({
              k: "chamber",
              x: 0.03,
              y: 0,
              w: 0.2,
              h: 0.12,
              mat: "water",
            });
            mk("p", -0.13, 0, 1e8, 0, { rate: 4 });
          },
        ],
        [
          "Ions held by a swinging field (Paul trap)",
          () => {
            BM.clear();
            BM.view = 0.02;
            BM.o.warp = 4e-6;
            BM.things.push({
              k: "paul",
              x: 0,
              y: 0,
              R: 0.007,
              V: 300,
              U: 0,
              d: 0.007,
              f: 1.2e6,
            });
            for (const [x, y] of [
              [0.002, 0.001],
              [-0.001, 0.002],
              [0, -0.002],
            ])
              BM.spawn?.("Ca", x, y, 0, 0);
            mk("Ca", -0.0025, 0, 0.5, 0.4, { rate: 0.4 });
          },
        ],
        [
          "Carbon and gold foils side by side",
          () => {
            BM.clear();
            BM.view = 0.2;
            BM.o.warp = 6e-9;
            for (const [k, y] of [
              ["foil", 0.03],
              ["foilC", -0.03],
            ]) {
              BM.place(k, 0, y, 0, 0, false);
              Object.assign(BM.things.at(-1), {
                x1: 0,
                x2: 0,
                y1: y - 0.02,
                y2: y + 0.02,
              });
              mk("a", -0.08, y, 5.5e6, 0, { rate: 15 });
            }
          },
        ],
      ]
    );
  }

  // ================================================================ cells
  {
    const CE = SB.cells;
    known(
      CE,
      Object.entries(SB.more.cells.tools).map(([k, v]) => [
        k,
        v.name,
        v.flow ? "Flows" : "Pushes",
        v.help,
      ])
    );
    const swarm = (k, n, w, h) => (x, y) => {
      for (let i = 0; i < n; i++)
        CE.add(k, x + rnd(CE.view * w), y + rnd(CE.view * h));
    };
    extend(
      CE,
      [
        [
          "blood",
          "Drop of blood",
          "Groups",
          "red cells, a white one and platelets",
          (x, y) => {
            swarm("rbc", 14, 0.5, 0.3)(x, y);
            swarm("wbc", 1, 0.1, 0.1)(x, y);
            swarm("platelet", 4, 0.5, 0.3)(x, y);
          },
        ],
        [
          "pond",
          "Drop of pond water",
          "Groups",
          "algae and swimmers",
          (x, y) => {
            swarm("chlor", 6, 0.6, 0.35)(x, y);
            swarm("chlamy", 3, 0.6, 0.35)(x, y);
            swarm("bacillus", 6, 0.6, 0.35)(x, y);
          },
        ],
        [
          "mud",
          "Muddy water",
          "Groups",
          "clay grains: add salt and they clump",
          swarm("clay", 30, 0.7, 0.4),
        ],
        [
          "mixb",
          "Plastic, silica and gold beads",
          "Groups",
          "ten of each: which sink?",
          (x, y) => {
            for (const k of ["ps3", "sil300", "ag60"])
              swarm(k, 10, 0.6, 0.35)(x, y);
          },
        ],
        [
          "posts",
          "Forest of posts",
          "Obstacles and walls",
          "a tilted grid of posts sorts cells by size",
          (x, y) => {
            const d = CE.view * 0.09;
            for (let i = -3; i <= 3; i++)
              for (let j = -2; j <= 2; j++)
                CE.f.push({
                  k: "post",
                  x: x + i * d,
                  y: y + j * d + i * d * 0.12,
                  r: d * 0.25,
                });
          },
        ],
        [
          "traps",
          "Row of five optical traps",
          "Pushes",
          "a line of tweezers",
          (x, y) => {
            for (let i = -2; i <= 2; i++)
              CE.f.push({
                k: "trap",
                x: x + i * CE.view * 0.1,
                y,
                U0: 60,
                w: 0.5e-6,
              });
          },
        ],
        [
          "maze",
          "Little maze",
          "Obstacles and walls",
          "three walls with gaps",
          (x, y) => {
            const L = CE.view;
            [-1, 0, 1].forEach((i) =>
              CE.f.push({
                k: "wall",
                x1: x + i * L * 0.12,
                x2: x + i * L * 0.12,
                y1: y - L * (i ? 0.2 : 0.08),
                y2: y + L * (i ? 0.08 : 0.2),
              })
            );
          },
        ],
      ],
      [
        [
          "Beads gather on a sound wave",
          () => {
            CE.clear();
            CE.view = 2e-4;
            CE.o.warp = 1;
            CE.place("sound", 0, 0, 0, 0, false);
            swarm("ps3", 60, 0.7, 0.4)(0, 0);
          },
        ],
        [
          "A whirlpool stirs a cloud of beads",
          () => {
            CE.clear();
            CE.view = 1.5e-4;
            CE.o.warp = 1;
            CE.place("whirl", 0, 0, 0, 0, false);
            swarm("ps3", 50, 0.4, 0.08)(0, 0);
          },
        ],
        [
          "Light sorts beads into a lattice",
          () => {
            CE.clear();
            CE.view = 5e-5;
            CE.o.warp = 1;
            CE.place("lattice", 0, 0, 0, 0, false);
            swarm("pmma", 40, 0.5, 0.4)(0, 0);
          },
        ],
        [
          "Blood beats through a vessel",
          () => {
            CE.clear();
            CE.view = 1.6e-4;
            CE.o.warp = 1;
            CE.place("pulse", 0, 0, 0, 0, false);
            swarm("rbc", 24, 0.8, 0.16)(0, 0);
            swarm("platelet", 6, 0.8, 0.16)(0, 0);
          },
        ],
        [
          "A centrifuge parts gold from plastic",
          () => {
            CE.clear();
            CE.view = 1.2e-4;
            CE.o.warp = 1;
            CE.place("spin", 0, 0, 0, 0, false);
            CE.f.at(-1).G = 100;
            swarm("ps3", 25, 0.6, 0.35)(0, 0);
            swarm("oil", 25, 0.6, 0.35)(0, 0);
          },
        ],
      ]
    );
  }

  // ================================================================ ultracold
  {
    const CO = SB.cold,
      M = SB.more.cold,
      um = (f) => (x, y, dx, dy, d) => {
        CO.density();
        f(x * 1e6, y * 1e6, dx * 1e6, dy * 1e6, d);
        CO.renorm(CO.Nc);
        CO.E0 = null;
        CO.nref = 0;
      },
      // the change must fit the gas: use its healing length
      sign = (q) => (q % 2 ? -1 : 1);
    known(
      CO,
      Object.entries(M.lights).map(([k, v]) => [
        k,
        v.name,
        "Shapes of light",
        v.help,
      ])
    );
    const pick = (k) => () => {
      const e = CO.env().find((c) => c.label === "atom");
      e.set(k);
    };
    extend(CO, [
      ...[
        ["pairpm", "Whirl and its opposite", "they travel together", [1, -1]],
        [
          "pairpp",
          "Two whirls that turn alike",
          "they circle each other",
          [1, 1],
        ],
      ].map(([k, n, h, [a, b]]) => [
        k,
        n,
        "Whirls and waves",
        h,
        um((x, y) => {
          CO.twist(x, y - 0.8, a, CO.xi());
          CO.twist(x, y + 0.8, b, CO.xi());
        }),
      ]),
      [
        "dbl",
        "Double whirl",
        "Whirls and waves",
        "two turns in one core: it splits into two",
        um((x, y) => CO.twist(x, y, 2, CO.xi() * 1.6)),
      ],
      [
        "quad4",
        "Four whirls",
        "Whirls and waves",
        "in a square, all alike",
        um((x, y) => {
          for (let i = 0; i < 4; i++)
            CO.twist(
              x + 0.9 * Math.cos(((i + 0.5) * PI) / 2),
              y + 0.9 * Math.sin(((i + 0.5) * PI) / 2),
              1,
              CO.xi()
            );
        }),
      ],
      [
        "chess",
        "Chessboard of whirls",
        "Whirls and waves",
        "nine, turning by turns: a little storm",
        um((x, y) => {
          for (let i = -1; i <= 1; i++)
            for (let j = -1; j <= 1; j++)
              CO.twist(x + 1.2 * i, y + 1.2 * j, sign(i + j + 2), CO.xi());
        }),
      ],
      [
        "street",
        "Street of whirls",
        "Whirls and waves",
        "two staggered rows, as behind a post in a stream",
        um((x, y) => {
          for (let i = -2; i <= 2; i++) {
            CO.twist(x + i * 1.1, y + 0.45, 1, CO.xi());
            CO.twist(x + i * 1.1 + 0.55, y - 0.45, -1, CO.xi());
          }
        }),
      ],
      [
        "flow1",
        "Set the gas flowing",
        "Whirls and waves",
        "drag to choose which way",
        um((x, y, dx, dy, d) => {
          const [vx, vy] = d ? [dx * 2, dy * 2] : [1, 0];
          CO.each((p, X, Y) => {
            const t = (vx * X + vy * Y) / CO.D,
              a = CO.R[p],
              b = CO.I[p];
            CO.R[p] = a * Math.cos(t) - b * Math.sin(t);
            CO.I[p] = a * Math.sin(t) + b * Math.cos(t);
          });
        }),
      ],
      [
        "ping",
        "Ping: a ring of sound",
        "Whirls and waves",
        "a small bump in the density: it spreads at the speed of sound",
        um((x, y) =>
          CO.each((p, X, Y) => {
            const f =
              1 + 0.35 * Math.exp(-((X - x) ** 2 + (Y - y) ** 2) / 0.25);
            CO.R[p] *= f;
            CO.I[p] *= f;
          })
        ),
      ],
      [
        "hole",
        "Hole in the gas",
        "Whirls and waves",
        "it closes with a splash",
        um((x, y) =>
          CO.each((p, X, Y) => {
            const f = 1 - Math.exp(-((X - x) ** 2 + (Y - y) ** 2) / 0.5);
            CO.R[p] *= f;
            CO.I[p] *= f;
          })
        ),
      ],
      [
        "rsol",
        "Ring-shaped dark wave",
        "Whirls and waves",
        "a round soliton: it breaks into whirls",
        um((x, y) => {
          const xi = CO.xi() * Math.SQRT2;
          CO.each((p, X, Y) => {
            const f = Math.tanh((Math.hypot(X - x, Y - y) - 1.2) / xi);
            CO.R[p] *= f;
            CO.I[p] *= f;
          });
        }),
      ],
      [
        "crossol",
        "Crossed dark waves",
        "Whirls and waves",
        "two dark lines that cross",
        um((x, y) => {
          const xi = CO.xi() * Math.SQRT2;
          CO.each((p, X, Y) => {
            const f = Math.tanh((X - x) / xi) * Math.tanh((Y - y) / xi);
            CO.R[p] *= f;
            CO.I[p] *= f;
          });
        }),
      ],
      ...Object.entries(M.species).map(([k, v]) => [
        "sp-" + k,
        v.name,
        "Fill the trap with",
        `atoms push apart with ${v.a} Bohr radii${v.add ? `, and pull and push as magnets (${v.add})` : ""}`,
        pick(k),
      ]),
    ]);
  }

  // ================================================================ molecules
  {
    const MO = SB.molecules,
      A = SB.more.molecules.atoms,
      gap = (k) =>
        (A[k]?.s ?? { Ar: 0.3405, He: 0.2551, Ne: 0.282, Xe: 0.4047 }[k]) *
        2 ** (1 / 6),
      nm = (f) => (x, y) => {
        f(x * 1e9, y * 1e9);
        MO.E0 = null;
      },
      /** a close-packed disc, r atoms from middle to edge */
      crystal = (k, r, T) => (x, y) => {
        const d = gap(k);
        for (let i = -r; i <= r; i++)
          for (let j = -r; j <= r; j++)
            if (Math.abs(i + j) <= r)
              MO.addMol(
                k,
                x + (i + j / 2) * d,
                y + (j * d * Math.sqrt(3)) / 2,
                0,
                0,
                0,
                T
              );
      },
      puff = (k, n, w) => (x, y) => {
        for (let i = 0, tries = 0; i < n && tries < 600; tries++)
          if (MO.addMol(k, x + rnd(w), y + rnd(w), 0, 0)) i++;
      };
    extend(
      MO,
      [
        ...["mAl", "mNi", "mCu", "mAg", "mAu", "mPb"].map((k) => [
          "x" + k,
          `${SB.more.molecules.mols[k].name} crystal`,
          "Blocks and puffs",
          "19 atoms, close-packed, at 300 K",
          nm(crystal(k, 2, 300)),
        ]),
        [
          "alloy",
          "Gold–copper alloy",
          "Blocks and puffs",
          "two sizes of atom in one block",
          nm((x, y) => {
            const d = (gap("mAu") + gap("mCu")) / 2 + 0.01;
            for (let i = -2; i <= 2; i++)
              for (let j = -2; j <= 2; j++)
                if (Math.abs(i + j) <= 2)
                  MO.addMol(
                    (i + 2 * j + 8) % 2 ? "mAu" : "mCu",
                    x + (i + j / 2) * d,
                    y + (j * d * Math.sqrt(3)) / 2,
                    0,
                    0,
                    0,
                    300
                  );
          }),
        ],
        ...[
          ["H2", 20],
          ["CO2", 15],
          ["SF6", 10],
          ["Cl2", 12],
        ].map(([k, n]) => [
          "p" + k,
          `Puff of ${SB.more.molecules.mols[k].name.toLowerCase().replace(/ \S+$/, "")}`,
          "Blocks and puffs",
          `${n} molecules at the box's temperature`,
          nm(puff(k, n, 4)),
        ]),
        [
          "air",
          "Puff of air",
          "Blocks and puffs",
          "16 nitrogen, 4 oxygen",
          nm((x, y) => {
            puff("N2", 16, 5)(x, y);
            puff("O2", 4, 5)(x, y);
          }),
        ],
        [
          "bene",
          "Drop of benzene",
          "Blocks and puffs",
          "seven rings",
          nm((x, y) => {
            for (let i = 0; i < 7; i++) {
              const a = (i * PI) / 3,
                r = i ? 0.62 : 0;
              MO.addMol(
                "C6H6",
                x + r * Math.cos(a),
                y + r * Math.sin(a),
                0,
                0,
                0,
                150
              );
            }
          }),
        ],
        [
          "saltL",
          "Lithium fluoride block",
          "Blocks and puffs",
          "sixteen ions, a chessboard of charge",
          nm((x, y) => {
            for (let i = 0; i < 4; i++)
              for (let j = 0; j < 4; j++)
                MO.addMol(
                  (i + j) % 2 ? "Li" : "F",
                  x + (i - 1.5) * 0.22,
                  y + (j - 1.5) * 0.22,
                  0,
                  0,
                  0,
                  100
                );
          }),
        ],
      ],
      [
        [
          "Which gas leaves first? Hydrogen and carbon dioxide",
          () => {
            MO.clear();
            MO.place("divider", 0, 0, 0, 0, false);
            puff("H2", 25, 4)(-2.6, 0);
            puff("CO2", 25, 4)(-2.6, 0);
            MO.E0 = null;
          },
        ],
        [
          "A gold crystal hit by a copper one",
          () => {
            MO.clear();
            crystal("mAu", 3, 100)(1.6, 0);
            const n = MO.a.length;
            crystal("mCu", 2, 100)(-1.8, 0);
            for (const p of MO.a.slice(n)) p.vx += 1.2;
            MO.E0 = null;
          },
        ],
        [
          "Petrol molecules in warm air",
          () => {
            MO.clear();
            puff("C8", 6, 6)(0, 0);
            puff("N2", 20, 8)(0, 0);
            MO.E0 = null;
          },
        ],
      ]
    );
  }

  // ================================================================ chemistry: whole molecules from bond lengths and angles
  {
    const CH = SB.chem,
      D = PI / 180;
    /** rows "El  bonded-to length  angle-with degrees  twist-about degrees" → positions in Å */
    const zmat = (text) => {
      const at = [],
        sub = (a, b) => a.map((v, i) => v - b[i]),
        cross = (a, b) => [
          a[1] * b[2] - a[2] * b[1],
          a[2] * b[0] - a[0] * b[2],
          a[0] * b[1] - a[1] * b[0],
        ],
        unit = (a) => {
          const l = Math.hypot(...a);
          return l > 1e-6 ? a.map((v) => v / l) : null;
        };
      for (const row of text.split(";")) {
        const [el, i, r, j, th, k, ph] = row.trim().split(/\s+/),
          n = [i, r, j, th, k, ph].map(Number);
        if (i === undefined) at.push([el, 0, 0, 0]);
        else if (j === undefined) at.push([el, at[n[0]][1] + n[1], 0, 0]);
        else {
          const p = at[n[0]].slice(1),
            q = at[n[2]].slice(1),
            u = unit(sub(q, p)),
            // the twist is measured from atom k, or from the page's own up when none is given
            s = k === undefined ? [0, -1, 0] : sub(at[n[4]].slice(1), q),
            m =
              unit(cross(s, u)) ??
              unit(cross([0, 1, 0], u)) ??
              unit(cross([1, 0, 0], u)),
            v = cross(u, m),
            t = n[3] * D,
            f = (n[5] || 0) * D;
          at.push([
            el,
            ...[0, 1, 2].map(
              (a) =>
                p[a] +
                n[1] *
                  (Math.cos(t) * u[a] +
                    Math.sin(t) * (Math.cos(f) * v[a] + Math.sin(f) * m[a]))
            ),
          ]);
        }
      }
      return at;
    };
    const T = 109.47,
      // four round a centre 0
      four = (c, L) =>
        `${c};${L[0]} 0 ${L[1]};${L[2]} 0 ${L[3]} 1 ${T};${L[4]} 0 ${L[5]} 1 ${T} 2 120;${L[6]} 0 ${L[7]} 1 ${T} 2 240`,
      trio = (c, k, r, a = 120, w = 180) =>
        `${c};${k} 0 ${r};${k} 0 ${r} 1 ${a};${k} 0 ${r} 1 ${a} 2 ${w}`;
    const list = [
      [
        "Two atoms",
        [
          ["H2", "Hydrogen H₂", "H;H 0 .741"],
          ["N2", "Nitrogen N₂", "N;N 0 1.098"],
          ["O2", "Oxygen O₂", "O;O 0 1.208"],
          ["F2", "Fluorine F₂", "F;F 0 1.412"],
          ["Cl2", "Chlorine Cl₂", "Cl;Cl 0 1.988"],
          ["CO", "Carbon monoxide CO", "C;O 0 1.128"],
          ["NO", "Nitric oxide NO", "N;O 0 1.151"],
          ["HF", "Hydrogen fluoride HF", "H;F 0 .917"],
          ["HCl", "Hydrogen chloride HCl", "H;Cl 0 1.275"],
          ["LiH", "Lithium hydride LiH", "Li;H 0 1.596"],
          ["LiF", "Lithium fluoride LiF", "Li;F 0 1.564"],
          ["NaCl", "Table salt NaCl", "Na;Cl 0 2.361"],
          ["MgO", "Magnesium oxide MgO", "Mg;O 0 1.749"],
          ["OH", "Hydroxyl OH", "O;H 0 .97"],
        ],
      ],
      [
        "Three atoms",
        [
          ["H2O", "Water H₂O", "O;H 0 .958;H 0 .958 1 104.5"],
          ["H2S", "Hydrogen sulfide H₂S", "S;H 0 1.336;H 0 1.336 1 92.1"],
          ["CO2", "Carbon dioxide CO₂", "C;O 0 1.162;O 0 1.162 1 180"],
          ["SO2", "Sulfur dioxide SO₂", "S;O 0 1.431;O 0 1.431 1 119.3"],
          ["NO2", "Nitrogen dioxide NO₂", "N;O 0 1.193;O 0 1.193 1 134.1"],
          ["O3", "Ozone O₃", "O;O 0 1.278;O 0 1.278 1 116.8"],
          ["N2O", "Laughing gas N₂O", "N;N 0 1.128;O 0 1.184 1 180"],
          ["HCN", "Hydrogen cyanide HCN", "C;H 0 1.064;N 0 1.156 1 180"],
          ["CS2", "Carbon disulfide CS₂", "C;S 0 1.553;S 0 1.553 1 180"],
          ["OCS", "Carbonyl sulfide OCS", "C;O 0 1.157;S 0 1.561 1 180"],
          ["HOCl", "Bleach acid HOCl", "O;H 0 .964;Cl 0 1.689 1 102.5"],
          ["BeH2", "Beryllium hydride BeH₂", "Be;H 0 1.326;H 0 1.326 1 180"],
          ["XeF2", "Xenon difluoride XeF₂", "Xe;F 0 1.977;F 0 1.977 1 180"],
          ["SiO2", "Silicon dioxide SiO₂ (gas)", "Si;O 0 1.51;O 0 1.51 1 180"],
        ],
      ],
      [
        "Four and five atoms",
        [
          ["NH3", "Ammonia NH₃", trio("N", "H", 1.012, 106.7, 113.9)],
          ["PH3", "Phosphine PH₃", trio("P", "H", 1.42, 93.3, 94.5)],
          ["BH3", "Borane BH₃", trio("B", "H", 1.19)],
          ["BF3", "Boron trifluoride BF₃", trio("B", "F", 1.307)],
          ["SO3", "Sulfur trioxide SO₃", trio("S", "O", 1.42)],
          [
            "PCl3",
            "Phosphorus trichloride PCl₃",
            trio("P", "Cl", 2.04, 100.3, 101.9),
          ],
          [
            "CH2O",
            "Formaldehyde CH₂O",
            "C;O 0 1.205;H 0 1.111 1 121.9;H 0 1.111 1 121.9 2 180",
          ],
          [
            "H2O2",
            "Hydrogen peroxide H₂O₂",
            "O;O 0 1.475;H 0 .95 1 94.8;H 1 .95 0 94.8 2 111.5",
          ],
          [
            "C2H2",
            "Acetylene C₂H₂",
            "C;C 0 1.203;H 0 1.063 1 180;H 1 1.063 0 180",
          ],
          [
            "COCl2",
            "Phosgene COCl₂",
            "C;O 0 1.176;Cl 0 1.738 1 124.1;Cl 0 1.738 1 124.1 2 180",
          ],
          ["CH3", "Methyl radical CH₃", trio("C", "H", 1.079)],
          [
            "CH4",
            "Methane CH₄",
            four("C", ["H", 1.087, "H", 1.087, "H", 1.087, "H", 1.087]),
          ],
          [
            "SiH4",
            "Silane SiH₄",
            four("Si", ["H", 1.48, "H", 1.48, "H", 1.48, "H", 1.48]),
          ],
          [
            "CF4",
            "Carbon tetrafluoride CF₄",
            four("C", ["F", 1.323, "F", 1.323, "F", 1.323, "F", 1.323]),
          ],
          [
            "CCl4",
            "Carbon tetrachloride CCl₄",
            four("C", ["Cl", 1.767, "Cl", 1.767, "Cl", 1.767, "Cl", 1.767]),
          ],
          [
            "CH3Cl",
            "Chloromethane CH₃Cl",
            four("C", ["Cl", 1.785, "H", 1.09, "H", 1.09, "H", 1.09]),
          ],
          [
            "CHCl3",
            "Chloroform CHCl₃",
            four("C", ["H", 1.1, "Cl", 1.758, "Cl", 1.758, "Cl", 1.758]),
          ],
          [
            "HCOOH",
            "Formic acid (ants) HCOOH",
            "C;O 0 1.202;O 0 1.343 1 124.9;H 0 1.097 1 124.1 2 180;H 2 .972 0 106.3 1 0",
          ],
          [
            "HNO3",
            "Nitric acid HNO₃",
            "N;O 0 1.406;O 0 1.211 1 115.9;O 0 1.199 1 113.9 2 180;H 1 .964 0 102.2 2 0",
          ],
        ],
      ],
      [
        "Six to nine atoms",
        [
          [
            "C2H4",
            "Ethylene C₂H₄",
            "C;C 0 1.339;H 0 1.086 1 121.2;H 0 1.086 1 121.2 2 180;H 1 1.086 0 121.2 2 0;H 1 1.086 0 121.2 2 180",
          ],
          [
            "CH3OH",
            "Methanol CH₃OH",
            "C;O 0 1.427;H 1 .956 0 108.9;H 0 1.096 1 109.5 2 60;H 0 1.096 1 109.5 2 180;H 0 1.096 1 109.5 2 300",
          ],
          [
            "N2H4",
            "Hydrazine (rocket fuel) N₂H₄",
            "N;N 0 1.446;H 0 1.016 1 108.9;H 0 1.016 1 108.9 2 113;H 1 1.016 0 108.9 2 90;H 1 1.016 0 108.9 2 203",
          ],
          [
            "CH3CN",
            "Acetonitrile CH₃CN",
            "C;C 0 1.458;N 1 1.157 0 180;H 0 1.104 1 109.5 ;H 0 1.104 1 109.5 3 120;H 0 1.104 1 109.5 3 240",
          ],
          [
            "HCONH2",
            "Formamide HCONH₂",
            "C;O 0 1.212;N 0 1.368 1 125;H 0 1.125 1 122.5 2 180;H 2 1.027 0 118.7 1 0;H 2 1.027 0 119.7 1 180",
          ],
          [
            "SF6",
            "Sulfur hexafluoride SF₆",
            "S;F 0 1.561;F 0 1.561 1 90;F 0 1.561 1 90 2 90;F 0 1.561 1 90 2 180;F 0 1.561 1 90 2 270;F 0 1.561 2 90 1 180",
          ],
          [
            "CH3NH2",
            "Methylamine CH₃NH₂",
            "C;N 0 1.471;H 1 1.01 0 110.3;H 1 1.01 0 110.3 2 120;H 0 1.099 1 110 2 60;H 0 1.099 1 110 2 180;H 0 1.099 1 110 2 300",
          ],
          [
            "CH3CHO",
            "Acetaldehyde CH₃CHO",
            "C;O 0 1.216;C 0 1.501 1 123.9;H 0 1.114 1 119 2 180;H 2 1.09 0 109.8 1 0;H 2 1.09 0 109.8 1 120;H 2 1.09 0 109.8 1 240",
          ],
          [
            "C2H6",
            "Ethane C₂H₆",
            "C;C 0 1.536;H 0 1.091 1 110.9;H 0 1.091 1 110.9 2 120;H 0 1.091 1 110.9 2 240;H 1 1.091 0 110.9 2 60;H 1 1.091 0 110.9 2 180;H 1 1.091 0 110.9 2 300",
          ],
          [
            "CH3COOH",
            "Vinegar acid CH₃COOH",
            "C;O 0 1.212;O 0 1.361 1 123.4;C 0 1.517 1 126.6 2 180;H 2 .97 0 106 1 0;H 3 1.09 0 109.6 1 0;H 3 1.09 0 109.6 1 120;H 3 1.09 0 109.6 1 240",
          ],
          [
            "urea",
            "Urea CO(NH₂)₂",
            "C;O 0 1.221;N 0 1.378 1 122.6;N 0 1.378 1 122.6 2 180;H 2 1.02 0 117 1 0;H 2 1.02 0 117 1 180;H 3 1.02 0 117 1 0;H 3 1.02 0 117 1 180",
          ],
          [
            "EtOH",
            "Alcohol C₂H₅OH",
            "C;C 0 1.512;O 1 1.431 0 107.8;H 2 .971 1 105.4 0 180;H 0 1.09 1 110 2 180;H 0 1.09 1 110 2 60;H 0 1.09 1 110 2 300;H 1 1.1 0 110.5 2 120;H 1 1.1 0 110.5 2 240",
          ],
          [
            "dimer",
            "Two waters, bonded by hydrogen",
            "O;H 0 .965;H 0 .957 1 104.5;O 1 1.95 0 179 2 0;H 3 .959 1 115 0 60;H 3 .959 1 115 0 300",
          ],
        ],
      ],
    ];
    const put = (text, x, y, turn = 0) => {
      const at = zmat(text),
        mean = [1, 2, 3].map(
          (i) => at.reduce((s, a) => s + a[i], 0) / at.length
        ),
        c = Math.cos(turn),
        s = Math.sin(turn),
        // a shape with depth is turned a little, so that no atom hides another
        flat = at.every((a) => Math.abs(a[3] - mean[2]) < 0.1),
        [ca, sa, cb, sb] = flat
          ? [1, 0, 1, 0]
          : [Math.cos(0.45), Math.sin(0.45), Math.cos(0.35), Math.sin(0.35)];
      let msg;
      for (const [el, ...p] of at) {
        const [x0, y0, z0] = p.map((v, i) => (v - mean[i]) * 1e-10),
          Y = ca * y0 - sa * z0,
          z1 = sa * y0 + ca * z0,
          X = cb * x0 + sb * z1,
          Z = cb * z1 - sb * x0,
          a = CH.place(
            el,
            x + c * X - s * Y,
            y + s * X + c * Y,
            0,
            0,
            false,
            Z
          );
        if (typeof a === "string") msg = a;
      }
      return msg;
    };
    CH.zmat = zmat;
    CH.put = put;
    extend(
      CH,
      list.flatMap(([g, L]) =>
        L.map(([k, name, text]) => [
          "m-" + k,
          name,
          g,
          `starts at the measured shape; the electrons are solved, and it settles where they put it${g.startsWith("Six") ? " (this many atoms can take a minute)" : ""}`,
          (x, y) => put(text, x, y),
        ])
      ),
      [
        ["Water", () => (CH.clear(), put("O;H 0 .958;H 0 .958 1 104.5", 0, 0))],
        [
          "Two waters hold on to each other",
          () => (CH.clear(), put(list[3][1].at(-1)[2], 0, 0)),
        ],
        ["Ammonia", () => (CH.clear(), put(list[2][1][0][2], 0, 0))],
        ["Alcohol", () => (CH.clear(), put(list[3][1].at(-2)[2], 0, 0))],
      ]
    );
    // whole molecules first, then the 103 elements
    const isM = (i) => i.k.startsWith("m-");
    CH.items.sort((a, b) => isM(b) - isM(a));
  }

  // ================================================================ atom
  {
    const AT = SB.atom,
      n1 = (sp, n, l) => (x, y) => AT.setState(AT.newAtom(sp, x, y), n, l, 0);
    const laser = (sp, lo, up) => (x, y, dx, dy, d) => {
      AT.place("laser", x, y, dx, dy, d);
      Object.assign(AT.things.at(-1), { sp, lo, up });
    };
    const lamp = (T, W) => (x, y) => AT.things.push({ k: "lamp", x, y, T, W });
    const gun = (KE) => (x, y, dx, dy, d) => {
      AT.place("gun", x, y, dx, dy, d);
      AT.things.at(-1).KE = KE;
    };
    const row = (sp, n) => (x, y) => {
      for (let i = 0; i < n; i++)
        AT.newAtom(sp, x + (i - (n - 1) / 2) * AT.view * 0.1, y);
    };
    extend(
      AT,
      [
        [
          "h2s",
          "Hydrogen in 2s (it lasts 0.12 s)",
          "Hydrogen, prepared",
          "it can only fall by two photons at once",
          n1("H", 2, 0),
        ],
        [
          "h2p",
          "Hydrogen in 2p",
          "Hydrogen, prepared",
          "falls in 1.6 ns with Lyman α",
          n1("H", 2, 1),
        ],
        [
          "h3s",
          "Hydrogen in 3s",
          "Hydrogen, prepared",
          "Balmer α, then Lyman α",
          n1("H", 3, 0),
        ],
        [
          "h3d",
          "Hydrogen in 3d",
          "Hydrogen, prepared",
          "the red line of nebulae",
          n1("H", 3, 2),
        ],
        [
          "h4f",
          "Hydrogen in 4f",
          "Hydrogen, prepared",
          "steps down one l at a time",
          n1("H", 4, 3),
        ],
        [
          "h5g",
          "Hydrogen in 5g",
          "Hydrogen, prepared",
          "nearly a circular orbit",
          n1("H", 5, 4),
        ],
        [
          "h6h",
          "Hydrogen in 6h (large)",
          "Hydrogen, prepared",
          "36 times as wide as the ground state",
          n1("H", 6, 5),
        ],
        [
          "l121",
          "Laser: Lyman α, 121.6 nm",
          "Light",
          "lifts hydrogen from 1s to 2p",
          laser("H", [1, 0], [2, 1]),
        ],
        [
          "l103",
          "Laser: Lyman β, 102.6 nm",
          "Light",
          "1s to 3p",
          laser("H", [1, 0], [3, 1]),
        ],
        [
          "l656",
          "Laser: Balmer α, 656.3 nm",
          "Light",
          "2p to 3d",
          laser("H", [2, 1], [3, 2]),
        ],
        [
          "l486",
          "Laser: Balmer β, 486.1 nm",
          "Light",
          "2p to 4d",
          laser("H", [2, 1], [4, 2]),
        ],
        [
          "l304",
          "Laser: helium ion, 30.4 nm",
          "Light",
          "the Sun's far ultraviolet line",
          laser("He", [1, 0], [2, 1]),
        ],
        [
          "lsun",
          "Lamp like the Sun (5772 K)",
          "Light",
          "too cool to lift hydrogen from its ground state",
          lamp(5772, 1),
        ],
        [
          "lvega",
          "Lamp like Vega (9600 K)",
          "Light",
          "white star",
          lamp(9600, 1),
        ],
        [
          "lhot",
          "Lamp like a hot blue star (40 000 K)",
          "Light",
          "strong enough to ionise",
          lamp(40000, 1),
        ],
        [
          "g11",
          "Electron gun, 11 eV",
          "Beams and fields",
          "just enough to reach n = 2 (Franck and Hertz)",
          gun(11),
        ],
        [
          "g60",
          "Electron gun, 60 eV",
          "Beams and fields",
          "ionises hydrogen best",
          gun(60),
        ],
        [
          "g10k",
          "Electron gun, 10 keV",
          "Beams and fields",
          "reaches the inner electron of heavier ions",
          gun(1e4),
        ],
        ["rowHe", "Row of helium ions", "Groups", "six He⁺", row("He", 6)],
        [
          "rowD",
          "Row of deuterium",
          "Groups",
          "six atoms: their lines sit 0.027 % off hydrogen's",
          row("D", 6),
        ],
        [
          "hdt",
          "Hydrogen beside its twins",
          "Groups",
          "H, D and an antihydrogen",
          (x, y) =>
            ["H", "D", "Hbar"].forEach((k, i) =>
              AT.newAtom(k, x + (i - 1) * AT.view * 0.15, y)
            ),
        ],
        [
          "ladder",
          "One of each n",
          "Groups",
          "n = 1 to 6 side by side",
          (x, y) => {
            for (let n = 1; n <= 6; n++)
              n1("H", n, n - 1)(x + (n - 3.5) * AT.view * 0.13, y);
          },
        ],
      ].filter(
        ([k, , , , f]) =>
          f && !(k === "rowD" && !AT.items.some((i) => i.k === "D"))
      ),
      []
    );
  }

  // ================================================================ one dimension
  {
    const BO = SB.bond;
    const set = (v, E) => {
      BO.re.set(v.re ?? v);
      v.im ? BO.im.set(v.im) : BO.im.fill(0);
      BO.renorm();
      BO.fresh();
      if (E) BO.eig = E;
      BO.launched = null;
    };
    const mix = (list) => () => {
      const S = list.map(([k]) => BO.eigen(k)),
        v = new Float64Array(BO.re.length);
      S.forEach((s, j) => {
        // the solver's sign is arbitrary: make each start upward on the right
        let c = 0;
        for (let i = 0; i < v.length; i++) c += s.v[i] * (i - v.length / 2);
        const sg = c < 0 ? -1 : 1;
        for (let i = 0; i < v.length; i++) v[i] += sg * list[j][1] * s.v[i];
      });
      set(v, [S[0].E, S.at(-1).E]);
    };
    const W = "Waves to start";
    const pack = (s, E) => (x, y, dx, dy, d) =>
      BO.addPacket(
        x / 1e-9,
        s,
        d ? BO.dragE(dx) : E,
        d ? Math.sign(dx) || 1 : 1
      );
    extend(
      BO,
      [
        ...[2, 3, 4, 5, 6, 8, 10].map((k) => [
          "eig" + k,
          `Level ${k + 1}`,
          W,
          `the state with ${k} places where the wave is zero`,
          mix([[k, 1]]),
        ]),
        [
          "mix13",
          "Mix of levels 1 and 3",
          W,
          "it breathes",
          mix([
            [0, 1],
            [2, 1],
          ]),
        ],
        [
          "mix23",
          "Mix of levels 2 and 3",
          W,
          "it sloshes",
          mix([
            [1, 1],
            [2, 1],
          ]),
        ],
        [
          "coh",
          "Coherent mix (nearly classical)",
          W,
          "eight levels in Poisson shares: in a bowl it swings without spreading",
          mix(
            Array.from({ length: 8 }, (_, n) => {
              let f = 1;
              for (let i = 2; i <= n; i++) f *= i;
              return [n, 1.4 ** n / Math.sqrt(f)];
            })
          ),
        ],
        ["pk1", "Slow packet, 1 eV", W, "drag to set its speed", pack(0.15, 1)],
        [
          "pk20",
          "Fast packet, 20 eV",
          W,
          "drag to set its speed",
          pack(0.1, 20),
        ],
        [
          "pkw",
          "Long packet (sharp energy)",
          W,
          "0.4 nm wide: its energy is nearly one value",
          pack(0.4, 5),
        ],
        [
          "pkn",
          "Tight packet (spreads fast)",
          W,
          "0.03 nm wide",
          pack(0.03, 5),
        ],
        ["still0", "Packet at rest", W, "it only spreads", pack(0.08, 0)],
        [
          "headon",
          "Two packets that meet",
          W,
          "they pass through and make stripes",
          () => {
            const w = (BO.x.at(-1) - BO.x[0]) * 0.0529177 * 0.2;
            BO.addPacket(-w, 0.1, 5, 1);
            BO.addPacket(w, 0.1, 5, -1);
          },
        ],
        ...Object.entries(SB.more.bond.masses).map(([k, v]) => [
          "ms-" + k,
          `Make it a ${v[1]}`
            .replace("a α", "an α")
            .replace("a electron", "an electron"),
          "The particle",
          `${v[0].toPrecision(6)} electron masses`,
          () => {
            const e = BO.env().find(
              (c) => c.select && c.label.match(/partic|mass/i)
            );
            e.set ? e.set(k) : (BO.o.mass = k);
            BO.build();
          },
        ]),
      ],
      [
        [
          "A smooth double well: tunnelling back and forth",
          () => {
            BO.clear();
            BO.place("mexican", 0, 0, 0, 0, false);
            BO.place("mix", 0, 0, 0, 0, false);
          },
        ],
        [
          "A well that reflects nothing",
          () => {
            BO.clear();
            BO.place("pt", 0, 0, 0, 0, false);
            BO.addPacket(-0.7, 0.12, 5, 1);
          },
        ],
        [
          "Two barriers let one energy through",
          () => {
            BO.clear();
            BO.place("res", 0, 0, 0, 0, false);
            BO.addPacket(-1, 0.25, 1.3, 1);
          },
        ],
        [
          "Disorder traps a wave (Anderson)",
          () => {
            BO.clear();
            BO.place("messy", 0, 0, 0, 0, false);
            BO.addPacket(0, 0.1, 2, 1);
          },
        ],
        [
          "One electron, two protons",
          () => {
            BO.clear();
            BO.place("h2p", 0, 0, 0, 0, false);
            BO.place("ground", 0, 0, 0, 0, false);
          },
        ],
      ]
    );
  }

  // ================================================================ nucleus
  {
    const NC = SB.nucleus,
      fm = (f) => (x, y, dx, dy, d) =>
        f(x / 1e-15, y / 1e-15, d ? Math.atan2(dy, dx) : 0),
      grid = (k, n, m) =>
        fm((x, y) => {
          const d = Math.max(20, NC.view / 1e-15 / 14);
          for (let i = 0; i < n; i++)
            for (let j = 0; j < m; j++)
              NC.add(
                k,
                x + (i - (n - 1) / 2) * d + rnd(d * 0.2),
                y + (j - (m - 1) / 2) * d + rnd(d * 0.2),
                0,
                0
              );
        }),
      gun = (sp, KE, rate = 2, w = 0) =>
        fm((x, y, ang) =>
          NC.em.push({ k: "emit", x, y, ang, sp, KE, rate, w, acc: 0 })
        );
    const Gs = "Sources",
      Gb = "Blocks";
    extend(
      NC,
      [
        [
          "sn",
          "Slow neutron source",
          Gs,
          "0.025 eV, as from a reactor's water",
          gun("n", 0.0253e-6),
        ],
        [
          "sf",
          "Fast neutron source, 2 MeV",
          Gs,
          "as born in fission",
          gun("n", 2),
        ],
        [
          "s14",
          "14 MeV neutron source",
          Gs,
          "as born in deuterium–tritium fusion",
          gun("n", 14.06),
        ],
        ["sp", "Proton source, 1 MeV", Gs, "drag to aim", gun("H1", 1)],
        ["sd", "Deuteron source, 0.1 MeV", Gs, "drag to aim", gun("H2", 0.1)],
        [
          "sa",
          "Americium α source, 5.49 MeV",
          Gs,
          "as in a smoke alarm",
          gun("He4", 5.486),
        ],
        ["sc", "Carbon source, 5 MeV", Gs, "heavy ions", gun("C12", 5)],
        ["bU", "Block of uranium-235", Gb, "nine nuclei", grid("U235", 3, 3)],
        [
          "bU8",
          "Block of uranium-238",
          Gb,
          "nine: they catch, but seldom split",
          grid("U238", 3, 3),
        ],
        [
          "bPu",
          "Block of plutonium-239",
          Gb,
          "nine nuclei",
          grid("Pu239", 3, 3),
        ],
        [
          "bTh",
          "Block of thorium-232",
          Gb,
          "breeds uranium-233",
          grid("Th232", 3, 3),
        ],
        [
          "bCd",
          "Control rod (cadmium-113)",
          Gb,
          "eats slow neutrons",
          grid("Cd113", 1, 5),
        ],
        [
          "bB",
          "Boron-10 shield",
          Gb,
          "catches slow neutrons and gives an α",
          grid("B10", 1, 5),
        ],
        [
          "bPb",
          "Lead shield",
          Gb,
          "stops γ in life; neutrons bounce off",
          grid("Pb208", 1, 5),
        ],
        [
          "bC",
          "Graphite block",
          Gb,
          "slows neutrons, hardly eats them",
          grid("C12", 4, 4),
        ],
        [
          "bH",
          "Water's protons",
          Gb,
          "sixteen: one good hit stops a neutron",
          grid("H1", 4, 4),
        ],
        ["bAu", "Gold target", Gb, "Rutherford's", grid("Au197", 1, 3)],
        [
          "dt",
          "Hot deuterium and tritium",
          Gb,
          "six of each at 15 keV, as in a fusion reactor",
          fm((x, y) => {
            const d = NC.view / 1e-15 / 5;
            for (let i = 0; i < 12; i++)
              NC.add(
                i % 2 ? "H2" : "H3",
                x + rnd(d),
                y + rnd(d),
                0.015,
                Math.random() * 2 * PI
              );
          }),
        ],
        [
          "cno",
          "Fuel of a heavy star",
          Gb,
          "carbon, nitrogen and protons",
          fm((x, y) => {
            const d = NC.view / 1e-15 / 4;
            for (const k of ["C12", "C13", "N14", "N15", ..."pppppppp"])
              NC.add(
                k === "p" ? "H1" : k,
                x + rnd(d),
                y + rnd(d),
                k === "p" ? 0.3 : 0,
                Math.random() * 2 * PI
              );
          }),
        ],
      ],
      [
        [
          "Control rods calm a chain reaction",
          () => {
            NC.clear();
            NC.view = 4e-12;
            for (let i = 0; i < 6; i++)
              NC.add("U235", rnd(3000), rnd(2000), 0, 0);
            for (let i = 0; i < 26; i++)
              NC.add("H1", rnd(3600), rnd(2400), 0, 0);
            for (let i = 0; i < 6; i++)
              NC.add("Cd113", rnd(3000), rnd(2000), 0, 0);
            NC.add("n", -1700, 0, 0.0253e-6, 0);
          },
        ],
        [
          "Smoke alarm: americium-241",
          () => {
            NC.clear();
            NC.view = 2e-13;
            for (let i = 0; i < 3; i++) NC.add("Am241", (i - 1) * 45, 0, 0, 0);
          },
        ],
        [
          "Radon in the cellar: a chain of decays",
          () => {
            NC.clear();
            NC.view = 2e-13;
            for (let i = 0; i < 3; i++) NC.add("Rn222", (i - 1) * 45, 0, 0, 0);
          },
        ],
        [
          "Plutonium splits",
          () => {
            NC.clear();
            NC.view = 6e-13;
            NC.add("Pu239", 0, 0, 0, 0);
            NC.add("n", -230, 15, 0.0253e-6, 0);
          },
        ],
        [
          "A PET scan's fluorine-18",
          () => {
            NC.clear();
            NC.view = 6e-14;
            for (let i = 0; i < 4; i++) NC.add("F18", (i - 1.5) * 12, 0, 0, 0);
          },
        ],
      ]
    );
  }

  // ================================================================ quarks
  {
    const QK = SB.quark,
      put = (h) => (x, y, dx, dy, d) => {
        QK.put(
          h(),
          x * 1e15,
          y * 1e15,
          d ? (dx / QK.view) * 5 : 0,
          d ? (dy / QK.view) * 5 : 0
        );
        QK.E0 = QK.energy();
      },
      had = (f, j, anti, kind) => put(() => one(f, j, anti, kind)),
      free = (k) => put(() => QK.free(k, true)),
      // "antimatter" set: a baryon turns over, a meson swaps its quark and antiquark
      one = (f, j, anti = false, kind) => {
        const on = QK.o.anti;
        return f.length === 2
          ? QK.hadron(on ? [f[1], f[0]] : [...f], j, false, kind)
          : QK.hadron([...f], j, anti || on, kind);
      };
    const list = [
      [
        "More mesons",
        [
          [
            "pi0",
            "Pion π⁰",
            "u with anti-u, or d with anti-d: two photons in 10⁻¹⁶ s",
            had("uu", 0, false, "π0"),
          ],
          ["pim", "Pion π⁻", "d and an anti-u", had("du", 0)],
          ["km", "Kaon K⁻", "s and an anti-u", had("su", 0)],
          ["k0", "Kaon K⁰", "d and an anti-s", had("ds", 0)],
          [
            "eta",
            "Eta η",
            "a mix of u, d and s pairs",
            had("uu", 0, false, "eta"),
          ],
          ["rho", "Rho ρ⁺", "a pion with its spins turned alike", had("ud", 1)],
          [
            "rho0",
            "Rho ρ⁰",
            "two pions within 10⁻²³ s",
            had("uu", 1, false, "rho0"),
          ],
          [
            "omg",
            "Omega ω",
            "three pions, usually",
            had("uu", 1, false, "omega"),
          ],
          ["phi", "Phi φ", "s and an anti-s", had("ss", 1)],
          ["kst", "K*⁺", "u and an anti-s, spins alike", had("us", 1)],
          ["dp", "D⁺ meson", "c and an anti-d", had("cd", 0)],
          ["d0", "D⁰ meson", "c and an anti-u", had("cu", 0)],
          ["ds", "D_s⁺ meson", "c and an anti-s", had("cs", 0)],
          ["dst", "D*⁺", "c and an anti-d, spins alike", had("cd", 1)],
          ["etac", "Eta-c", "c and an anti-c, spins opposed", had("cc", 0)],
          ["b0", "B⁰ meson", "d and an anti-b", had("db", 0)],
          ["bs", "B_s⁰ meson", "s and an anti-b", had("sb", 0)],
          [
            "bc",
            "B_c⁺ meson",
            "c and an anti-b: two heavy quarks",
            had("cb", 0),
          ],
          ["etab", "Eta-b", "b and an anti-b, spins opposed", had("bb", 0)],
        ],
      ],
      [
        "More baryons",
        [
          ["sigp", "Sigma Σ⁺", "uus", had("uus", 1)],
          ["sigm", "Sigma Σ⁻", "dds", had("dds", 1)],
          ["xi0", "Xi Ξ⁰", "uss", had("uss", 1)],
          ["xim", "Xi Ξ⁻", "dss: decays twice, a cascade", had("dss", 1)],
          [
            "dp1",
            "Delta Δ⁺",
            "uud, spins alike: a proton with 294 MeV more",
            had("uud", 3),
          ],
          ["d01", "Delta Δ⁰", "udd, spins alike", had("udd", 3)],
          ["dm1", "Delta Δ⁻", "ddd", had("ddd", 3)],
          ["sst", "Sigma Σ*⁺", "uus, spins alike", had("uus", 3)],
          ["xst", "Xi Ξ*⁰", "uss, spins alike", had("uss", 3)],
          ["lc", "Charmed Lambda Λ_c⁺", "udc", had("udc", 1)],
          ["sc", "Charmed Sigma Σ_c⁺⁺", "uuc", had("uuc", 1)],
          ["xc", "Charmed Xi Ξ_c⁺", "usc", had("usc", 1)],
          ["oc", "Charmed Omega Ω_c⁰", "ssc", had("ssc", 1)],
          ["xcc", "Double-charm Ξ_cc⁺⁺", "ucc: found in 2017", had("ucc", 1)],
          [
            "occc",
            "Triple-charm Ω_ccc⁺⁺",
            "ccc: predicted, not yet seen",
            had("ccc", 3),
          ],
          ["lb", "Beauty Lambda Λ_b⁰", "udb", had("udb", 1)],
          ["xb", "Beauty Xi Ξ_b⁻", "dsb", had("dsb", 1)],
          ["ob", "Beauty Omega Ω_b⁻", "ssb", had("ssb", 1)],
        ],
      ],
      [
        "Antimatter",
        [
          ["apr", "Antiproton", "drop it by a proton", had("uud", 1, true)],
          [
            "ane",
            "Antineutron",
            "three antiquarks, no charge",
            had("udd", 1, true),
          ],
          ["ala", "Anti-Lambda", "", had("uds", 1, true)],
          ["aom", "Anti-Omega Ω̄⁺", "", had("sss", 3, true)],
          ["pos", "Positron", "the electron's opposite", free("e")],
          ["amu", "Antimuon μ⁺", "2.2 µs", free("mu")],
          ["ata", "Antitau τ⁺", "", free("tau")],
          ["wm", "W⁻ boson", "", free("W")],
          [
            "anu",
            "Electron antineutrino",
            "as a reactor gives off",
            free("nue"),
          ],
        ],
      ],
      [
        "Groups",
        [
          [
            "deut",
            "Proton and neutron side by side",
            "as in a deuteron",
            (x, y) => {
              had("uud", 1)(x - QK.view * 0.05, y);
              had("udd", 1)(x + QK.view * 0.05, y);
            },
          ],
          [
            "oct",
            "The eight light baryons",
            "p, n, Λ, Σ⁺, Σ⁻, Ξ⁰, Ξ⁻ and Σ*⁰, laid out by strangeness",
            (x, y) => {
              const d = QK.view * 0.14;
              [
                ["udd", 1, -0.5, 1],
                ["uud", 1, 0.5, 1],
                ["dds", 1, -1, 0],
                ["uds", 1, 0, 0.3],
                ["uds", 3, 0, -0.3],
                ["uus", 1, 1, 0],
                ["dss", 1, -0.5, -1],
                ["uss", 1, 0.5, -1],
              ].forEach(([f, j, a, b]) => had(f, j)(x + a * d, y + b * d));
            },
          ],
          [
            "rain",
            "Cosmic-ray muons",
            "ten, falling fast: their clocks run slow",
            (x, y) => {
              for (let i = 0; i < 10; i++)
                put(() => QK.free("mu", i % 2 > 0))(
                  x + rnd(QK.view * 0.5),
                  y,
                  0,
                  -QK.view * 0.4,
                  true
                );
            },
          ],
        ],
      ],
    ];
    extend(
      QK,
      list.flatMap(([g, L]) => L.map(([k, n, h, f]) => ["x-" + k, n, g, h, f])),
      [
        [
          "The eight light baryons",
          () => {
            QK.clear();
            QK.place("x-oct", 0, 0);
          },
        ],
        [
          "A cascade: Ξ⁻ falls to a proton in steps",
          () => {
            QK.clear();
            QK.place("x-xim", 0, 0);
          },
        ],
      ]
    );
  }

  // ================================================================ settings are not things
  // A temperature, an energy, a size or a state belongs to the thing that has it. These keys still
  // work, for examples and old files, but on the shelf there is one thing with that setting.
  const setting = (S, re) => (S.items = S.items.filter((i) => !re.test(i.k)));
  setting(SB.cold, /^sp-/);
  setting(SB.beam, /^(gun-(?!e$)|foil.)/);
  setting(SB.bond, /^(ms-|eig|mix|pk|coh$|still0$|ground$|first$)/);
  setting(SB.atom, /^(bare|l\d+|lsun|lvega|lhot|g\d+k?|h\d[a-z])$/);
  setting(SB.nucleus, /^s(n|f|14|p|d|a|c)$/);
  setting(SB.quark, /^x-(pim|km|apr|ane|ala|aom|pos|amu|ata|wm|anu)$/);
  setting(SB.cells, /^(ps200|ps3|sil300|au20|magbig)$/);
  setting(SB.molecules, /^(hot|cold|sticky)$/);
  {
    // whirls and dark lines are shapes of the one wave: a warm gas has none to shape
    const CO = SB.cold,
      put = CO.place,
      free = new Set(["cloud", "beam", "well", "wall", "slits"]);
    CO.place = function (k, ...at) {
      if (!free.has(k) && !k.startsWith("sp-") && !SB.more.cold.lights[k]) {
        if (!this.Nall) return "Put a gas in first.";
        if (this.o.T > 0.98 * this.Tc())
          return "The gas is too warm to be one wave: lower its temperature first.";
      }
      return put.call(this, k, ...at);
    };
  }
  {
    // what the quantum wave starts as
    const BO = SB.bond,
      env = BO.env,
      starts = [
        ["", "choose…"],
        ["packet", "a packet that moves"],
        ["still0", "a packet at rest"],
        ["ground", "level 1 (the ground state)"],
        ["first", "level 2"],
        ...[2, 3, 4, 5, 6, 8, 10].map((k) => ["eig" + k, `level ${k + 1}`]),
        ["mix", "levels 1 and 2 together"],
        ["mix13", "levels 1 and 3 together"],
        ["mix23", "levels 2 and 3 together"],
        ["coh", "eight levels: swings like a ball"],
      ];
    BO.env = function () {
      const L = env.call(this),
        at = L.findIndex((c) => c.select);
      L.splice(
        at + 1,
        0,
        {
          label: "start the wave as",
          select: starts,
          get: () => "",
          set: (k) => {
            if (!k) return;
            this.re.fill(0);
            this.im.fill(0);
            this.place(k, k === "packet" ? -this.view / 4 : 0, 0, 0, 0, false);
          },
        },
        {
          label: "energy of a packet you put in",
          min: 0.01,
          max: 100,
          log: true,
          k: "pE",
          f: (v) => SB.si(v, "eV"),
        },
        {
          label: "width of a packet you put in",
          min: 0.02,
          max: 1,
          log: true,
          k: "pw",
          f: (v) => SB.si(v * 1e-9, "m"),
        }
      );
      return L;
    };
  }
})();
