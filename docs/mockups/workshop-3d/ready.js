/*
 * Parts to start from. Each is the same list of steps one would draw oneself, with its sizes named, so
 * every number can be changed and every step cut into or added to. `words` lets a line of plain words
 * make one: "gear 40 teeth 10 thick".
 */
const Ready = (() => {
  const c = (r, x = 0, y = 0) => ({ circle: [x, y, r] }),
    up = (id, draw, h, o = {}) => ({ id, do: "push", draw, h, ...o }),
    cut = (id, draw, o = {}) => ({
      id,
      do: "push",
      draw,
      h: "T+2",
      from: -1,
      how: "cut",
      ...o,
    });
  // name: [group, what it is called, material, sizes, steps, words for the sizes]
  const L = {
    plate: [
      "Blocks",
      "Plate",
      "aluminium",
      { L: 100, W: 60, T: 6, R: 4 },
      [up("body", [{ box: ["-L/2", "-W/2", "L/2", "W/2"], r: "R" }], "T")],
      { L: "long", W: "wide", T: "thick", R: "corner" },
    ],
    block: [
      "Blocks",
      "Block",
      "steel",
      { L: 40, W: 40, T: 40 },
      [up("body", [{ box: ["-L/2", "-W/2", "L/2", "W/2"] }], "T")],
      { L: "long", W: "wide", T: "high thick tall" },
    ],
    holed: [
      "Blocks",
      "Plate with four holes",
      "aluminium",
      { L: 100, W: 60, T: 6, D: 6, E: 8 },
      [
        up("body", [{ box: ["-L/2", "-W/2", "L/2", "W/2"], r: 4 }], "T"),
        cut(
          "holes",
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([a, b]) => c("D/2", `${a}*(L/2-E)`, `${b}*(W/2-E)`))
        ),
      ],
      { L: "long", W: "wide", T: "thick", D: "holes hole", E: "edge" },
    ],
    angle: [
      "Blocks",
      "Angle bracket",
      "steel",
      { L: 50, H: 50, W: 40, T: 5, D: 8 },
      [
        {
          id: "body",
          do: "push",
          at: "front",
          mid: true,
          draw: [
            {
              pts: [
                [0, 0],
                ["L", 0],
                ["L", "T"],
                ["T", "T", 5],
                ["T", "H"],
                [0, "H"],
              ],
            },
          ],
          h: "W",
        },
        cut("down", [c("D/2", "L*0.62")], { h: "T+2" }),
        {
          id: "through",
          do: "push",
          at: "side",
          from: -1,
          draw: [c("D/2", 0, "H*0.62")],
          h: "T+2",
          how: "cut",
        },
      ],
      { L: "long", H: "high tall", W: "wide", T: "thick", D: "hole holes" },
    ],
    ball: [
      "Blocks",
      "Ball",
      "steel",
      { D: 30 },
      [
        {
          id: "body",
          do: "turn",
          at: "front",
          draw: [
            {
              curve: Array.from({ length: 25 }, (_, i) => [
                +Math.cos((i / 24 - 0.5) * Math.PI).toFixed(12) || 0,
                Math.sin((i / 24 - 0.5) * Math.PI),
              ]).map(([x, y]) => [`D/2*${x}`, `D/2*${y}`]),
            },
          ],
        },
      ],
      { D: "across diameter" },
    ],
    pipe: [
      "Blocks",
      "Pipe",
      "steel",
      { D: 30, T: 3, L: 100 },
      [up("body", [c("D/2"), c("D/2-T")], "L")],
      { D: "across diameter", T: "thick wall", L: "long" },
    ],
    pin: [
      "Shafts",
      "Pin or shaft",
      "steel",
      { D: 8, L: 60 },
      [up("body", [c("D/2")], "L", { rim: "min(0.6,D/12)", bevel: true })],
      { D: "across diameter", L: "long" },
    ],
    shoulder: [
      "Shafts",
      "Shaft with a shoulder",
      "steel",
      { D: 10, L: 80, S: 18, T: 6 },
      [
        up("body", [c("D/2")], "L"),
        up("shoulder", [c("S/2")], "T", { from: "L/2-T/2" }),
      ],
      { D: "across diameter", L: "long", S: "shoulder", T: "thick" },
    ],
    bolt: [
      "Shafts",
      "Hexagon bolt",
      "steel",
      { D: 8, L: 40 },
      [
        up("shank", [c("D/2")], "L", { rim: 0.6, bevel: true }),
        up("head", [{ circle: [0, 0, "0.98*D"], n: 6 }], "-0.65*D"),
      ],
      { D: "across m diameter", L: "long" },
    ],
    nut: [
      "Shafts",
      "Hexagon nut",
      "steel",
      { D: 8 },
      [up("body", [{ circle: [0, 0, "0.98*D"], n: 6 }, c("D/2+0.1")], "0.8*D")],
      { D: "across m diameter" },
    ],
    washer: [
      "Shafts",
      "Washer",
      "steel",
      { D: 8, S: 16, T: 1.6 },
      [up("body", [c("S/2"), c("D/2+0.2")], "T")],
      { D: "hole", S: "across", T: "thick" },
    ],
    collar: [
      "Shafts",
      "Collar",
      "brass",
      { D: 10, S: 18, T: 8 },
      [up("body", [c("S/2"), c("D/2+0.1")], "T", { rim: 0.5, bevel: true })],
      { D: "hole", S: "across", T: "thick" },
    ],
    crank: [
      "Shafts",
      "Crankshaft, one throw",
      "iron",
      { R: 25, D: 20, P: 16, T: 10, G: 18, A: 40, B: 90 },
      [
        {
          id: "web",
          do: "push",
          at: { o: ["G/2", 0, 0], z: [1, 0, 0], x: [0, 1, 0] },
          draw: [
            {
              pts: [
                [-15, "R+12", 12],
                [15, "R+12", 12],
                [18, 0],
                ["R*1.2", "-R*0.5"],
                ["R*1.05", "-R*1.35", 14],
                ["-R*1.05", "-R*1.35", 14],
                ["-R*1.2", "-R*0.5"],
                [-18, 0],
              ],
            },
          ],
          h: "T",
        },
        { id: "other", do: "mirror", at: { o: [0, 0, 0], z: [1, 0, 0] } },
        {
          id: "pin",
          do: "push",
          at: "side",
          draw: [c("P/2", 0, "R")],
          h: "G+T",
          mid: true,
        },
        {
          id: "front",
          do: "push",
          at: { o: ["G/2+T/2", 0, 0], z: [1, 0, 0], x: [0, 1, 0] },
          draw: [c("D/2")],
          h: "A+T/2",
        },
        {
          id: "rear",
          do: "push",
          at: { o: ["-G/2-T/2", 0, 0], z: [-1, 0, 0], x: [0, 1, 0] },
          draw: [c("D/2")],
          h: "B+T/2",
        },
      ],
      {
        R: "throw",
        D: "across diameter",
        P: "pin",
        T: "web",
        G: "gap",
        A: "front",
        B: "rear",
      },
    ],
    rod: [
      "Links",
      "Connecting rod",
      "aluminium",
      { L: 90, P: 16, W: 10, T: 14 },
      [
        up("big", [c("P/2+7")], "T", { mid: true }),
        up("small", [c("W/2+5", 0, "L")], "T", { mid: true }),
        up(
          "shank",
          [
            {
              pts: [
                [-8, "P/2"],
                [8, "P/2"],
                [5.5, "L-W/2"],
                [-5.5, "L-W/2"],
              ],
            },
          ],
          "T*0.7",
          { mid: true }
        ),
        up(
          "groove",
          [
            {
              pts: [
                [-4.5, "P/2+11", 2],
                [4.5, "P/2+11", 2],
                [3, "L-W/2-9", 2],
                [-3, "L-W/2-9", 2],
              ],
            },
          ],
          "T",
          { from: "T*0.16", how: "cut" }
        ),
        { id: "back", do: "mirror", at: "top" },
        up("bore", [c("P/2+0.05")], "T+2", { mid: true, how: "cut" }),
        up("eye", [c("W/2+0.05", 0, "L")], "T+2", { mid: true, how: "cut" }),
      ],
      { L: "long", P: "big", W: "small", T: "thick" },
    ],
    link: [
      "Links",
      "Bar with two holes",
      "steel",
      { L: 80, D: 6, W: 14, T: 4 },
      [
        up("body", [{ slot: [0, 0, "L", 0, "W/2"] }], "T"),
        cut("holes", [c("D/2+0.05"), c("D/2+0.05", "L")]),
      ],
      { L: "long", D: "hole holes", W: "wide", T: "thick" },
    ],
    tri: [
      "Links",
      "Three-hole link",
      "steel",
      { A: 80, X: 30, Y: 50, D: 6, W: 14, T: 4 },
      [
        up(
          "body",
          [
            {
              pts: [
                ["-W/2", "-W/2", "W/2"],
                ["A+W/2", "-W/2", "W/2"],
                ["X+W/2", "Y+W/2", "W/2"],
                ["X-W/2", "Y+W/2", "W/2"],
              ],
            },
          ],
          "T"
        ),
        cut("holes", [
          c("D/2+0.05"),
          c("D/2+0.05", "A"),
          c("D/2+0.05", "X", "Y"),
        ]),
      ],
      {
        A: "long",
        X: "x",
        Y: "high y",
        D: "hole holes",
        W: "wide",
        T: "thick",
      },
    ],
    crankarm: [
      "Links",
      "Crank with a handle",
      "steel",
      { L: 50, D: 10, T: 8 },
      [
        up("body", [{ slot: [0, 0, 0, "L", "D"] }], "T"),
        cut("bore", [c("D/2+0.05")]),
        up("grip", [c("D*0.45", 0, "L")], 35, { from: "T/2" }),
      ],
      { L: "long", D: "hole across", T: "thick" },
    ],
    piston: [
      "Engine",
      "Piston",
      "aluminium",
      { D: 50, H: 40, P: 10 },
      [
        up("body", [c("D/2-0.05")], "H", { from: "-H*0.45" }),
        up("room", [c("D/2-4")], "H-5", { from: "-H*0.45-1", how: "cut" }),
        {
          id: "bosses",
          do: "push",
          at: "side",
          mid: true,
          draw: [{ box: ["-P*0.95", "-P*0.95", "P*0.95", "H*0.55-3"], r: 3 }],
          h: "D*0.88",
        },
        {
          id: "gap",
          do: "push",
          at: "side",
          mid: true,
          draw: [{ box: ["-D", "-H", "D", "H*0.55-6"] }],
          h: 16,
          how: "cut",
        },
        {
          id: "eye",
          do: "push",
          at: "side",
          mid: true,
          draw: [c("P/2+0.03")],
          h: "D+2",
          how: "cut",
        },
        {
          id: "ring",
          do: "push",
          draw: [c("D"), c("D/2-1.4")],
          h: 1.4,
          from: "H*0.33",
          how: "cut",
        },
        { id: "rings", do: "line", n: 2, by: [0, 0, 2.8], of: ["ring"] },
      ],
      { D: "bore across diameter", H: "high tall", P: "pin" },
    ],
    cylinder: [
      "Engine",
      "Cylinder with cooling fins",
      "aluminium",
      { D: 50, H: 85, F: 14, N: 9 },
      [
        up("body", [c("D/2+5")], "H"),
        up(
          "fin",
          [{ box: ["-D/2-5-F", "-D/2-5-F", "D/2+5+F", "D/2+5+F"], r: 14 }],
          2,
          { from: 16 }
        ),
        { id: "fins", do: "line", n: "N", by: [0, 0, "(H-22)/N"] },
        up(
          "foot",
          [{ box: ["-D/2-F-2", "-D/2-F-2", "D/2+F+2", "D/2+F+2"], r: 6 }],
          8
        ),
        up("bore", [c("D/2")], "H+2", { from: -1, how: "cut" }),
      ],
      { D: "bore across diameter", H: "high tall", F: "fin", N: "fins" },
    ],
    head: [
      "Engine",
      "Cylinder head with a plug",
      "aluminium",
      { D: 50, F: 14, N: 5 },
      [
        up(
          "body",
          [{ box: ["-D/2-5-F", "-D/2-5-F", "D/2+5+F", "D/2+5+F"], r: 10 }],
          10
        ),
        up("fin", [{ box: ["-D/2-F", -1.2, "D/2+F", 1.2] }], 20, { from: 9 }),
        { id: "more", do: "line", n: "N", by: [0, 9, 0] },
        { id: "others", do: "mirror", of: ["fin", "more"], at: "front" },
        up("seat", [c(11)], 14, { from: 9 }),
        up("plug", [{ circle: [0, 0, 7.5], n: 6 }], 8, { from: 22 }),
        up("tip", [c(4.5)], 22, { from: 29, rim: 1 }),
      ],
      { D: "bore across", F: "fin", N: "fins" },
    ],
    flywheel: [
      "Engine",
      "Flywheel",
      "iron",
      { D: 140, B: 20, T: 22, N: 5 },
      [
        up("rim", [c("D/2"), c("D/2-14")], "T", { rim: 1.5 }),
        up("hub", [c("B/2+9")], "T"),
        up("web", [c("D/2-10")], "T*0.4", { from: "T*0.3" }),
        up("light", [c("D*0.095", "D*0.27")], "T+2", { from: -1, how: "cut" }),
        { id: "ring", do: "ring", n: "N" },
        cut("bore", [c("B/2")]),
      ],
      { D: "across diameter", B: "bore hole", T: "thick", N: "holes" },
    ],
    gear: [
      "Turning",
      "Gear",
      "steel",
      { Z: 30, M: 2, T: 10, B: 10 },
      [
        up("teeth", [{ gear: { z: "Z", m: "M" } }], "T"),
        cut("bore", [c("B/2+0.05")]),
      ],
      { Z: "teeth tooth", M: "module size", T: "thick", B: "bore hole" },
    ],
    lightgear: [
      "Turning",
      "Gear with spokes",
      "brass",
      { Z: 48, M: 2, T: 8, B: 10, N: 5 },
      [
        up("teeth", [{ gear: { z: "Z", m: "M" } }], "T"),
        up(
          "light",
          [
            {
              pts: [
                ["B/2+8", "-Z*M*0.05", 2],
                ["Z*M/2-M*3.5", "-Z*M*0.13", 4],
                ["Z*M/2-M*3.5", "Z*M*0.13", 4],
                ["B/2+8", "Z*M*0.05", 2],
              ],
            },
          ],
          "T+2",
          { from: -1, how: "cut" }
        ),
        { id: "ring", do: "ring", n: "N" },
        cut("bore", [c("B/2+0.05")]),
      ],
      {
        Z: "teeth tooth",
        M: "module size",
        T: "thick",
        B: "bore hole",
        N: "spokes",
      },
    ],
    ring: [
      "Turning",
      "Ring gear",
      "steel",
      { Z: 72, M: 2, T: 10, W: 8 },
      [
        up(
          "teeth",
          [
            c("Z*M/2+M*1.3+W"),
            { gear: { z: "Z", m: "M", play: -0.04, tip: 1.2 } },
          ],
          "T"
        ),
      ],
      { Z: "teeth tooth", M: "module size", T: "thick", W: "wall" },
    ],
    pulley: [
      "Turning",
      "Pulley",
      "aluminium",
      { D: 50, T: 14, B: 10 },
      [
        {
          id: "body",
          do: "turn",
          at: "front",
          draw: [
            {
              pts: [
                ["B/2+0.05", 0],
                ["D/2+3", 0],
                ["D/2+3", 2],
                ["D/2-3", "T/2-1"],
                ["D/2-3", "T/2+1"],
                ["D/2+3", "T-2"],
                ["D/2+3", "T"],
                ["B/2+0.05", "T"],
              ],
            },
          ],
        },
      ],
      { D: "across diameter", T: "thick wide", B: "bore hole" },
    ],
    wheel: [
      "Turning",
      "Wheel with a tyre",
      "rubber",
      { D: 70, W: 22, B: 8, N: 6 },
      [
        up("tyre", [c("D/2"), c("D*0.36")], "W", { rim: "W*0.16" }),
        up("tread", [{ box: ["D/2-1.6", -1.2, "D/2+3", 1.2] }], "W*0.5", {
          from: -1,
          how: "cut",
        }),
        { id: "treads", do: "ring", n: 30 },
        up("rim", [c("D*0.37"), c("D*0.31")], "W*0.9", { from: "W*0.05" }),
        up("spoke", [{ box: [0, "-D*0.035", "D*0.33", "D*0.035"] }], "W*0.35", {
          from: "W*0.3",
        }),
        { id: "spokes", do: "ring", n: "N" },
        up("hub", [c("B/2+5")], "W*0.9", { from: "W*0.05" }),
        cut("bore", [c("B/2+0.05")], { h: "W+2" }),
      ],
      { D: "across diameter", W: "wide thick", B: "bore hole", N: "spokes" },
    ],
    bearing: [
      "Turning",
      "Bearing housing",
      "iron",
      { B: 20, H: 45, W: 60, T: 18 },
      [
        {
          id: "body",
          do: "push",
          at: "front",
          mid: true,
          draw: [
            {
              pts: [
                ["-W/2-14", 0],
                ["W/2+14", 0],
                ["W/2+14", 9, 2],
                ["B/2+9", 9, 6],
                ["B/2+9", "H+B/2+9", "B/2+8.9"],
                ["-B/2-9", "H+B/2+9", "B/2+8.9"],
                ["-B/2-9", 9, 6],
                ["-W/2-14", 9, 2],
              ],
            },
          ],
          h: "T",
        },
        {
          id: "bore",
          do: "push",
          at: "front",
          mid: true,
          draw: [c("B/2+0.05", 0, "H")],
          h: "T+2",
          how: "cut",
        },
        up("bolts", [c(3.4, "W/2+4"), c(3.4, "-W/2-4")], 12, {
          from: -1,
          how: "cut",
        }),
      ],
      { B: "bore hole across", H: "high tall", W: "wide", T: "thick" },
    ],
    spring: [
      "Turning",
      "Coil spring",
      "steel",
      { D: 24, L: 60, W: 2.5, N: 7 },
      [{ id: "body", do: "coil", r: "D/2", h: "L", wire: "W/2", turns: "N" }],
      { D: "across diameter", L: "long", W: "wire", N: "turns" },
    ],
    motor: [
      "Turning",
      "Electric motor",
      "iron",
      { D: 36, L: 50, S: 6, A: 20 },
      [
        up("can", [c("D/2")], "L", { rim: 2 }),
        up("boss", [c("D*0.2")], 3, { from: "L" }),
        up("rear", [c("D*0.2")], -3),
        up("bolt", [c(1.7, "D*0.32")], 6, { from: "L-5", how: "cut" }),
        { id: "bolts", do: "ring", n: 4 },
        up("seat", [c("S/2+0.05")], 14, { from: "L-10", how: "cut" }),
      ],
      { D: "across diameter", L: "long", S: "shaft" },
    ],
  };
  function make(id, names = {}) {
    const p = L[id];
    if (!p) return null;
    return {
      name: p[1],
      stuff: p[2],
      names: { ...p[3], ...names },
      steps: structuredClone(p[4]),
    };
  }
  const NAMES = Object.entries(L).map(([id, p]) => ({
    id,
    group: p[0],
    name: p[1],
  }));
  /** "gear 40 teeth 10 thick" */
  function words(text) {
    const t =
      text
        .toLowerCase()
        .replace(/(\d)\s*(mm|x|×|by)\b/g, "$1 ")
        .match(/[a-z]+|\d*\.?\d+/g) ?? [];
    let best = null;
    for (const [id, p] of Object.entries(L)) {
      const w = `${id} ${p[1].toLowerCase()}`.match(/[a-z]+/g),
        n = t.filter(
          (x) =>
            x.length > 2 &&
            w.some(
              (y) => y === x || `${y}s` === x || (x === "shaft" && id === "pin")
            )
        ).length,
        s = n * 10 + (t.includes(id) ? 6 : 0) - w.length * 0.2;
      if (n && (!best || s > best.s)) best = { id, s, p };
    }
    if (!best) return null;
    const names = {},
      keys = Object.keys(best.p[3]),
      by = {};
    for (const k of keys)
      for (const w of (best.p[5][k] ?? "").split(" ")) by[w] = k;
    const loose = [],
      num = (x) => /^[\d.]/.test(x ?? ""),
      // "bore 20 high 69", where "20 bore 69 high" is said the other way round
      first = t[t.findIndex(num) - 1],
      own = `${best.id} ${best.p[1].toLowerCase()}`.split(/[^a-z]+/),
      ahead = num(t.at(-1)) && by[first] && !own.includes(first);
    t.forEach((x, i) => {
      if (!num(x)) return;
      // a number belongs to the word after it, or else to the one before
      const k = ahead
        ? by[t[i - 1]]
        : (by[t[i + 1]] ?? (num(t[i - 2]) ? undefined : by[t[i - 1]]));
      if (k && !(k in names)) names[k] = +x;
      else loose.push(+x);
    });
    for (const k of keys)
      if (!(k in names) && loose.length) names[k] = loose.shift();
    // "oak plate 400 long": what it is made of may be said too
    const list = typeof Machine === "undefined" ? {} : Machine.STUFF,
      said = t.join(" "),
      stuff = Object.keys(list)
        .filter((k) => new RegExp(`(^| )${k}( |$)`).test(said))
        .sort((a, b) => b.length - a.length)[0];
    return { id: best.id, ...make(best.id, names), ...(stuff && { stuff }) };
  }
  return { make, words, NAMES, L };
})();
if (typeof module !== "undefined") module.exports = Ready;
