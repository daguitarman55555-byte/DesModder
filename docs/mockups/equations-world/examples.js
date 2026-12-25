// The examples: only rows and things a user could have typed and added.
const EXAMPLES = (() => {
  const ball = (id, x, y, o) => ({
    id,
    kind: "ball",
    x,
    y,
    r: 0.3,
    m: 1,
    vx: 0,
    vy: 0,
    spin: 0,
    ...o,
  });
  const box = (id, x, y, o) => ({
    id,
    kind: "box",
    x,
    y,
    w: 0.8,
    h: 0.5,
    m: 1,
    vx: 0,
    vy: 0,
    angle: 0,
    spin: 0,
    ...o,
  });
  const ground = (text, mu = 0.5, e = 0.4) => ({ text, role: "ground", mu, e });
  const bowl = (a, y) =>
    ground(
      `\\left(u+\\sin\\left(u\\right)+0.2\\sin\\left(\\frac{u}{2}\\right),\\ ${y}-\\cos\\left(u\\right)-0.2\\cos\\left(\\frac{u}{2}\\right)\\right)\\left\\{-3<u<3\\right\\}`,
      0,
      0
    );
  const at = (f, y) => [f + Math.sin(f), y - Math.cos(f)];
  return [
    {
      name: "Ball in a parabola",
      about:
        "The parabola is the ground. The ball rolls: friction turns it as it goes.",
      view: [0, 2.6, 5.2],
      rows: [ground("y=\\frac{x^{2}}{4}", 0.6, 0.5)],
      things: [ball("Ball 1", -3.2, 4)],
      plot: ["Ball 1", "x"],
    },
    {
      name: "Balls on a travelling wave",
      about:
        "The wave runs to the right, but each point of it only goes up and down, at the speed ∂y/∂t. That speed is what throws the balls.",
      view: [0, 1, 6.6],
      rows: [
        ground("y=\\sin\\left(x-t\\right)", 0.3, 0.3),
        ground("x=-6\\left\\{-2<y<6\\right\\}", 0.1, 0.5),
        ground("x=6\\left\\{-2<y<6\\right\\}", 0.1, 0.5),
      ],
      things: [
        ball("Ball 1", -4, 2),
        ball("Ball 2", -1.5, 2.4, { r: 0.4, m: 2 }),
        ball("Ball 3", 1.2, 2),
        box("Box 1", 3.8, 2.4),
      ],
      plot: ["Ball 1", "y"],
    },
    {
      name: "A loop, x² + y² = 4",
      about:
        "The circle is a wall. With v² ≥ 5gR at the bottom the ball stays on all the way round; with less it lets go. Change its speed along x and press Reset.",
      view: [0.5, -0.3, 2.9],
      rows: [ground("x^{2}+y^{2}=4", 0, 0.4)],
      things: [ball("Ball 1", 0, -1.8, { r: 0.2, vx: 9.6 })],
      plot: ["Ball 1", "y"],
    },
    {
      name: "A force on a mass on a spring",
      about:
        "F is a push along x. The mass slides without friction on a rail. By hand, from rest: x = 4⁄3 (sin t − ½ sin 2t).",
      view: [-0.6, 0.6, 3.4],
      rows: [
        {
          text: "F\\left(t\\right)=4\\sin\\left(t\\right)",
          role: "force",
          target: "Mass",
          part: "x",
        },
      ],
      things: [
        box("Mass", 0, 0, {
          rail: true,
          w: 0.9,
          h: 0.7,
          spring: { x: -3, y: 0, L: 3, k: 4 },
        }),
      ],
      plot: ["Mass", "x"],
    },
    {
      name: "Same time from any height",
      about:
        "Three cycloids. The balls start at different heights and reach the bottom together (Huygens, 1659), after π√(a/g) = 1.00 s.",
      view: [1.6, 1.9, 5.6],
      rows: [bowl(1, 0), bowl(1, 2.6), bowl(1, 5.2)],
      things: [
        ball("Ball 1", ...at(-0.7, 0), { r: 0.2 }),
        ball("Ball 2", ...at(-1.5, 2.6), { r: 0.2 }),
        ball("Ball 3", ...at(-2.5, 5.2), { r: 0.2 }),
      ],
      plot: ["Ball 3", "x"],
    },
    {
      name: "Rates and settings",
      about:
        "h changes at the rate you type, and the hills y = h cos 2x rise with it. The wind is an equation too, and a paddle turns at the speed ω = 2.",
      view: [0, 1.6, 4.8],
      rows: [
        {
          text: "\\frac{dh}{dt}=0.4\\left(1-h\\right)",
          role: "rate",
          part: "own",
          start: 0.05,
        },
        ground("y=h\\cos\\left(2x\\right)-0.05x", 0.6, 0.3),
        { text: "w=3\\sin\\left(t\\right)", role: "setting", part: "wind" },
        {
          text: "\\omega=2",
          role: "speed",
          target: "Paddle",
          part: "turn",
          of: "speed",
        },
        {
          text: "\\left(0,\\ 2.6\\right)",
          role: "speed",
          target: "Paddle",
          part: "x",
          of: "place",
        },
      ],
      things: [
        ball("Ball 1", -2.4, 2),
        ball("Ball 2", 0.8, 4),
        box("Box 1", 2.3, 2),
        box("Paddle", 0, 2.6, { w: 2, h: 0.25 }),
      ],
      plot: ["Ball 1", "y"],
    },
  ];
})();
