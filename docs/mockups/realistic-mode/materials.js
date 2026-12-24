/*
 * How a material looks. `c` is linear light, not screen colour: for a metal, what it reflects
 * head-on; for anything else, what it scatters. `rough` 0 is a mirror. `kind` picks the grain
 * the shader makes: 0 none, 1 brushed, 2 cast, 3 wood, 4 concrete, 5 brick, 6 rubber, 7 rust.
 * `melts` in kelvin: above it (or where it burns) the colour of glowing solid means nothing.
 */
const MATERIALS = {
  Steel: { c: [0.56, 0.57, 0.58], metal: 1, rough: 0.32, kind: 1, melts: 1750 },
  Aluminium: {
    c: [0.913, 0.922, 0.924],
    metal: 1,
    rough: 0.38,
    kind: 1,
    melts: 933,
  },
  Copper: {
    c: [0.955, 0.638, 0.538],
    metal: 1,
    rough: 0.28,
    kind: 1,
    melts: 1358,
  },
  Gold: { c: [1.0, 0.766, 0.336], metal: 1, rough: 0.2, kind: 0, melts: 1337 },
  Silver: {
    c: [0.972, 0.96, 0.915],
    metal: 1,
    rough: 0.16,
    kind: 0,
    melts: 1235,
  },
  "Cast iron": {
    c: [0.3, 0.3, 0.31],
    metal: 1,
    rough: 0.62,
    kind: 2,
    melts: 1420,
  },
  "Rusty iron": {
    c: [0.3, 0.3, 0.31],
    metal: 1,
    rough: 0.6,
    kind: 7,
    melts: 1420,
  },
  Oak: { c: [0.38, 0.2, 0.085], metal: 0, rough: 0.6, kind: 3, melts: 570 },
  Pine: { c: [0.62, 0.41, 0.2], metal: 0, rough: 0.65, kind: 3, melts: 570 },
  Concrete: {
    c: [0.36, 0.35, 0.33],
    metal: 0,
    rough: 0.9,
    kind: 4,
    melts: 1500,
  },
  Brick: { c: [0.38, 0.11, 0.06], metal: 0, rough: 0.9, kind: 5, melts: 1500 },
  Rubber: {
    c: [0.018, 0.018, 0.02],
    metal: 0,
    rough: 0.75,
    kind: 6,
    melts: 500,
  },
  "Red plastic": {
    c: [0.55, 0.02, 0.02],
    metal: 0,
    rough: 0.25,
    kind: 0,
    melts: 430,
  },
};
