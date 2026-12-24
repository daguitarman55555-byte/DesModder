// node check-world.mjs: the world made of equations against answers worked out by hand. Every expected
// value here is a closed form of mechanics, never something the code itself gave.
import { createRequire } from "node:module";
const need = createRequire(import.meta.url);
const Q = need("./equation.js");
const { World } = need("./world.js");
const began = Date.now();
let bad = 0;
const say = (ok, what, got) => {
  if (process.env.WHY)
    process.stdout.write(`${((Date.now() - began) / 1000).toFixed(1)} s `);
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}: ${got}`);
};
const near = (what, got, want, tol) =>
  say(
    Math.abs(got - want) <= tol,
    what,
    `${got.toPrecision(10)}, by hand ${want.toPrecision(10)}, off by ${Math.abs(got - want).toExponential(1)} (may be ${tol})`
  );
const g = 9.81;
const ball = (o) => ({ id: "A", kind: "ball", x: 0, y: 1, r: 0.2, m: 1, ...o });
const box = (o) => ({
  id: "A",
  kind: "box",
  x: 0,
  y: 1,
  w: 0.6,
  h: 0.4,
  m: 1,
  ...o,
});
const ground = (text, o) => ({
  id: "g",
  text,
  role: "ground",
  mu: 0,
  e: 0,
  ...o,
});
const world = (things, rows, more) => {
  const w = new World({
    things: [things].flat(),
    rows: [rows].flat(),
    ...more,
  });
  const e = Object.entries(w.errors);
  if (e.length) say(false, "an equation was refused", JSON.stringify(e));
  return w;
};
/** the first instant after `from` when f(w) passes 0, by halving the last step */
function when(w, f, from = 0, max = 60) {
  w.advance(from);
  let v = f(w);
  for (;;) {
    const s = w.save(),
      u = v;
    w.step(1 / 240);
    v = f(w);
    if (u && u > 0 !== v > 0) {
      let [a, b] = [0, w.t - s[0]];
      for (let i = 0; i < 45; i++) {
        const m = (a + b) / 2;
        w.load(s);
        w.advance(m);
        if (f(w) > 0 === u > 0) a = m;
        else b = m;
      }
      return w.t;
    }
    if (w.t > max) return NaN;
  }
}

console.log("— reading and derivatives");
{
  const slots = new Map([["x", 0]]);
  for (const [text, x, f, d, dd] of [
    [
      "y=4\\sin\\left(x\\right)",
      0.7,
      4 * Math.sin(0.7),
      4 * Math.cos(0.7),
      -4 * Math.sin(0.7),
    ],
    ["y=\\frac{x^{3}}{1+x^{2}}", 2, 8 / 5, 28 / 25, -(4 / 125)],
    ["y=e^{-x^2}", 0.5, Math.exp(-0.25), -Math.exp(-0.25), -Math.exp(-0.25)],
    ["y=\\sqrt{4-x^{2}}", 1, Math.sqrt(3), -1 / Math.sqrt(3), -4 / 3 ** 1.5],
    ["y=x^x", 2, 4, 4 * (1 + Math.LN2), 4 * (1 + Math.LN2) ** 2 + 2],
    [
      "y=\\sin 2x \\cos x",
      0.3,
      Math.sin(0.6) * Math.cos(0.3),
      2 * Math.cos(0.6) * Math.cos(0.3) - Math.sin(0.6) * Math.sin(0.3),
      -5 * Math.sin(0.6) * Math.cos(0.3) - 4 * Math.cos(0.6) * Math.sin(0.3),
    ],
  ]) {
    const r = Q.row(text),
      d1 = Q.diff(r.tree, "x"),
      got = [r.tree, d1, Q.diff(d1, "x")].map((a) => Q.compile(a, slots)([x]));
    const off = Math.max(...[f, d, dd].map((v, i) => Math.abs(v - got[i])));
    say(
      off < 1e-13,
      `${text} with y' and y''`,
      `off by at most ${off.toExponential(1)}`
    );
  }
  const w = world([], [
    { id: "f", text: "f(x)=x^3+x", role: "draw" },
    { id: "d", text: "y=f'(2x)+f''(1)", role: "draw" },
  ]); // prettier-ignore
  w.env[0] = 0.5;
  near(
    "f(x) = x³ + x in another row: f'(2x) + f''(1) at x = ½",
    w.curves[1].Y[0](w.env),
    10,
    1e-14
  );
  let refused = 0;
  for (const t of [
    "y=2x(",
    "y=constructor",
    "2=3=4",
    "y=\\evil{x}",
    "alert(1);",
    "y=x{",
    "=3",
  ])
    try {
      const w = new World({
        rows: [{ id: "r", text: t, role: "ground" }],
        things: [],
      });
      if (w.errors.r || w.free.size) refused++;
    } catch {
      refused++;
    }
  say(
    refused === 7,
    "broken or odd text is refused, or only letters that ask for a value",
    `${refused} of 7`
  );
}

console.log(
  "— a cycloid bowl: the same period from any height (Huygens), T = 4π√(a/g)"
);
{
  // the ground is drawn r below the cycloid, so that the centre of the ball runs on the cycloid itself
  const a = 1, r = 0.2, T = 4 * Math.PI * Math.sqrt(a / g); // prettier-ignore
  const text = `(u+\\sin(u)+${r}\\sin(\\frac{u}{2}),\\ 1-\\cos(u)-${r}\\cos(\\frac{u}{2}))\\{-3<u<3\\}`;
  const all = [];
  for (const f of [0.2, 1, 2]) {
    const w = world(
      ball({ x: a * (f + Math.sin(f)), y: a * (1 - Math.cos(f)), r }),
      ground(text)
    );
    const E = w.energy();
    const q = when(w, (o) => o.bodies[0].p[0]);
    all.push(4 * q);
    near(`period from φ = ${f}`, 4 * q, T, 1e-6);
    w.advance(8 - w.t);
    near(`   energy after 8 s, J`, w.energy(), E, 1e-6);
  }
  say(
    Math.max(...all) - Math.min(...all) < 1e-6,
    "the three periods agree",
    `${(Math.max(...all) - Math.min(...all)).toExponential(1)} s`
  );
}

console.log("— down an incline of 20°");
{
  const th = Math.PI / 9, m = Math.tan(th); // prettier-ignore
  const start = (r) => ({ x: -r * Math.sin(th), y: r * Math.cos(th) });
  const run = (mu, o = {}) => {
    const w = world(
      ball({ r: 0.2, ...start(0.2) }),
      ground(`y=${m}x`, { mu }),
      o
    );
    w.advance(1);
    return w.bodies[0];
  };
  let b = run(0.5);
  near(
    "rolling: a = g sinθ/(1+½), m/s²",
    Math.hypot(...b.v.slice(0, 2)),
    (g * Math.sin(th)) / 1.5,
    1e-9
  );
  near(
    "   it turns with it: v = rω",
    Math.abs(b.v[2]) * 0.2,
    Math.hypot(...b.v.slice(0, 2)),
    1e-9
  );
  b = run(0.05);
  near(
    "too slippery to roll: a = g(sinθ − μcosθ)",
    Math.hypot(...b.v.slice(0, 2)),
    g * (Math.sin(th) - 0.05 * Math.cos(th)),
    1e-9
  );
  near(
    "   ω after 1 s = 2μg cosθ/r",
    Math.abs(b.v[2]),
    (2 * 0.05 * g * Math.cos(th)) / 0.2,
    1e-8
  );
  // a box: stays while tanθ < μ, else slides
  const flat = (mu) => {
    const h = 0.2, w = world(box({ x: -h * Math.sin(th), y: h * Math.cos(th), angle: th }), ground(`y=${m}x`, { mu })); // prettier-ignore
    w.advance(1);
    return w.bodies[0];
  };
  near(
    "a box with μ = 0.5 > tan 20° stays, speed",
    Math.hypot(...flat(0.5).v.slice(0, 2)),
    0,
    1e-7
  );
  near(
    "a box with μ = 0.2 slides: g(sinθ − μcosθ)",
    Math.hypot(...flat(0.2).v.slice(0, 2)),
    g * (Math.sin(th) - 0.2 * Math.cos(th)),
    1e-7
  );
}

console.log("— a skidding ball starts to roll at v = ⅔v₀, after t = v₀/(3μg)");
{
  const w = world(ball({ y: 0.2, vx: 3 }), ground("y=0", { mu: 0.2 }));
  w.advance(3 / (3 * 0.2 * g) + 0.3);
  near("speed when it rolls", w.bodies[0].v[0], 2, 1e-8);
}

console.log("— bouncing: heights go as e²");
{
  const w = world(ball({ y: 2.2 }), ground("y=0", { e: 0.8 }));
  const tops = [];
  for (let i = 0; i < 4; i++) {
    when(w, (o) => o.bodies[0].v[1] - 1e-300, 1e-3); // turns at the ground
    when(w, (o) => o.bodies[0].v[1], 1e-3); // turns at the top
    tops.push(w.bodies[0].p[1] - 0.2);
  }
  tops.forEach((h, i) =>
    near(`height of bounce ${i + 1}, m`, h, 2 * 0.64 ** (i + 1), 1e-6)
  );
}

console.log("— nothing passes through at 200 m/s");
{
  let through = 0, tries = 0, off = 0; // prettier-ignore
  const shoot = (text, side, o) => {
    const w = world(o, ground(text, { e: 1 }));
    const E = w.energy();
    for (let i = 0; i < 60; i++) {
      w.step(1 / 60);
      if (side(w.bodies[0].p)) {
        through++;
        if (process.env.WHY)
          console.log(
            "   through:",
            text,
            JSON.stringify(o),
            "t",
            w.t,
            w.stats
          );
        break;
      }
    }
    tries++;
    off = Math.max(off, Math.abs(w.energy() / E - 1));
  };
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (i - 5.5) * 0.2;
    const v = { vx: 200 * Math.cos(a), vy: 200 * Math.sin(a) };
    shoot(
      "y=\\sin(x)",
      ([x, y]) => y < Math.sin(x),
      ball({ y: 3, r: 0.1, ...v })
    );
    shoot(
      "y=\\sin(x)",
      ([x, y]) => y < Math.sin(x),
      box({ y: 3, spin: 5, ...v })
    );
    shoot(
      "x^2+y^2=9",
      ([x, y]) => x * x + y * y > 9,
      ball({ y: 0.5, r: 0.1, ...v })
    );
    shoot(
      "(3\\cos(t),3\\sin(t))\\{0<t<6.283185307179586\\}",
      ([x, y]) => x * x + y * y > 9,
      ball({ y: 0.5, r: 0.1, ...v })
    );
  }
  say(
    through === 0,
    "shots that went through a curve",
    `${through} of ${tries}`
  );
  say(
    off < 1e-6,
    "energy of these shots (e = 1, no friction)",
    `off by at most ${off.toExponential(1)} of itself`
  );
}

console.log("— a V holds a ball at two points");
{
  // y = |x|: each side pushes with mg/√2, and the centre rests at height r√2
  const w = world(ball({ y: 0.6 }), ground("y=\\left|x\\right|", { e: 0.3 }));
  w.advance(4);
  near("height of the centre, r√2", w.bodies[0].p[1], 0.2 * Math.SQRT2, 1e-7);
  say(w.list.length === 2, "points of contact", w.list.length);
  for (const c of w.list)
    near("   push of a side, mg/√2", c.pn, g / Math.SQRT2, 1e-6);
  // a narrow parabola y = 4x², ball r = 0.3 > 1/8: contact at slope 8x, centre at 4x² + 1/8 with r² = x² + 1/64
  const p = world(ball({ y: 1, r: 0.3 }), ground("y=4x^2", { e: 0 }));
  p.advance(3);
  near(
    "a ball too wide for y = 4x², height",
    p.bodies[0].p[1],
    4 * (0.09 - 1 / 64) + 1 / 8,
    1e-7
  );
  say(p.list.length === 2, "   points of contact", p.list.length);
}

console.log("— steps, corners and ends");
{
  // floor(x) has slope 0 everywhere and yet is not one level line
  let w = world(ball({ x: 2.5, y: 4 }), ground("y=\\operatorname{floor}(x)"));
  w.advance(2);
  near(
    "a ball on the step of floor(x) at x = 2.5 rests at 2 + r",
    w.bodies[0].p[1],
    2.2,
    1e-9
  );
  // the end of a ledge is a point: a ball at rest over it, d past the end, turns about that point.
  // Starting still, its first acceleration along the tangent is g sinα/(1+½) while it does not slip
  w = world(
    ball({ x: 1.05, y: Math.sqrt(0.04 - 0.05 ** 2) }),
    ground("y=0\\{-1<x<1\\}", { mu: 2 })
  );
  w.advance(1e-3);
  near(
    "a ball over the end of a ledge starts to turn with g sinα/1.5",
    Math.hypot(w.bodies[0].v[0], w.bodies[0].v[1]) / 1e-3,
    (g * 0.25) / 1.5,
    1e-4
  );
}

console.log("— ground that moves");
{
  // y = ½ sin 6t: the ball leaves when the ground would have to pull, ½·36 sin 6t = g
  const w = world(ball({ y: 0.2 }), ground("y=0.5\\sin(6t)"));
  const at = Math.asin(g / 18) / 6, v = 3 * Math.cos(6 * at); // prettier-ignore
  let left = null;
  while (w.t < 0.6 && !left) {
    w.step(1 / 240);
    if (w.t > 0.01 && !w.list.length)
      left = [w.t, w.bodies[0].v[1] + g * (w.t - at)];
  }
  near("speed at take-off, 3cos(6t₀), m/s", left[1], v, 1e-4);
  // a wall x = 2t hits a ball at rest: with e = ½ it leaves at (1+e)·2 = 3 m/s
  const k = world(ball({ x: 1, y: 5, r: 0.2 }), ground("x=2t", { e: 0.5 }), {
    settings: { g: 0 },
  });
  k.advance(1);
  near("a ball struck by the wall x = 2t, e = ½", k.bodies[0].v[0], 3, 1e-9);
  // the same wall as F(x, y, t) = 0, and as a point
  for (const text of ["x-2t+0y=0", "(2t+0u, u)\\{-9<u<9\\}"]) {
    const q = world(ball({ x: 1, y: 5, r: 0.2 }), ground(text, { e: 0.5 }), {
      settings: { g: 0 },
    });
    q.advance(1);
    near(`   written ${text}`, q.bodies[0].v[0], 3, 1e-9);
  }
  // a frictionless rod through the origin that turns at Ω = 1, a ball of radius r on it, at rest at first.
  // Along the rod s'' = s − g sin t; at rest in the room means s'(0) = r on the turning rod. So
  // s = ½g(sin t − sinh t) + r sinh t, until 2cos t = cosh t (t = 0.79), where the rod would have to pull
  const f = world(
    ball({ x: 0, y: 0.1, r: 0.1 }),
    ground("\\cos(t)y-\\sin(t)x=0")
  );
  f.advance(0.7);
  const s = f.bodies[0].p[0] * Math.cos(0.7) + f.bodies[0].p[1] * Math.sin(0.7);
  near(
    "a ball on a rod that turns, along the rod",
    s,
    (g / 2) * (Math.sin(0.7) - Math.sinh(0.7)) + 0.1 * Math.sinh(0.7),
    1e-7
  );
}

console.log("— a loop, x² + y² = 4");
{
  // sliding, centre on R = 2 − r: it stays on all round only if v² ≥ 5gR at the bottom
  const R = 1.8;
  const loop = (v2) => {
    const w = world(ball({ y: -R, vx: Math.sqrt(v2) }), ground("x^2+y^2=4"));
    let off = false;
    while (w.t < 1.2) {
      w.step(1 / 240);
      if (w.t > 0.01 && !w.list.length) off = true;
    }
    return off;
  };
  say(!loop(5.02 * g * R), "v² = 5.02 gR goes round", "holds on");
  say(loop(4.98 * g * R), "v² = 4.98 gR falls off", "lets go");
  const w = world(
    ball({ y: -R, vx: Math.sqrt(3 * g * R) }),
    ground("x^2+y^2=4")
  );
  while (w.t < 0.01 || w.list.length) w.step(1 / 2000);
  // from v² = 3gR: leaves where cosα = 1/3 above the middle: height R/3
  near("v² = 3gR lets go at height R/3", w.bodies[0].p[1], R / 3, 3e-3);
}

console.log("— equations that push, drive and change");
{
  // x'' = −4x + 4 sin t from rest: x = (4/3)(sin t − ½ sin 2t)
  const mass = box({ y: 0, rail: true, spring: { x: -3, y: 0, L: 3, k: 4 } });
  const x = (t) => (4 / 3) * (Math.sin(t) - Math.sin(2 * t) / 2);
  let w = world(mass, {
    id: "f",
    text: "F(t)=4\\sin(t)",
    role: "force",
    target: "A",
    part: "x",
  });
  w.advance(5);
  near("F = 4 sin t on a mass on a spring, x(5)", w.bodies[0].p[0], x(5), 1e-7);
  w = world(ball({}), {
    id: "f",
    text: "v=2\\cos(t)",
    role: "speed",
    target: "A",
    part: "x",
  });
  w.advance(2);
  near(
    "speed 2 cos t: x(2) = 2 sin 2",
    w.bodies[0].p[0],
    2 * Math.sin(2),
    1e-9
  );
  w = world(ball({ x: 1 }), {
    id: "f",
    text: "-9x",
    role: "rate",
    of: "v",
    target: "A",
    part: "x",
  });
  w.advance(2);
  near("dv/dt = −9x: x(2) = cos 6", w.bodies[0].p[0], Math.cos(6), 1e-7);
  w = world(ball({ y: 0.2 }), [
    { id: "q", text: "\\frac{dh}{dt}=-h", role: "rate", part: "own", start: 2 },
    ground("y=h"),
  ], { settings: { g: 30 } }); // prettier-ignore
  w.advance(1);
  near(
    "ground y = h with dh/dt = −h: h(1) = 2/e",
    w.quantities[0].value,
    2 / Math.E,
    1e-9
  );
  w = world(ball({ y: 50 }), {
    id: "s",
    text: "g=3t",
    role: "setting",
    part: "g",
  });
  w.advance(2);
  near("g = 3t: falls ½t³ = 4 m in 2 s", 50 - w.bodies[0].p[1], 4, 1e-9);
}

console.log("— things on things");
{
  // two equal discs, e = 1, head on: they exchange speeds
  let w = world([ball({ vx: 3 }), ball({ id: "B", x: 1 })], [], {
    settings: { g: 0, e: 1, mu: 0 },
  });
  w.advance(1);
  near("equal balls exchange speeds", w.bodies[1].v[0], 3, 1e-9);
  // a box at rest on a box at rest: the lower push holds both
  w = world(
    [box({ y: 0.2 }), box({ id: "B", y: 0.6, w: 0.4 })],
    ground("y=0", { mu: 0.5 })
  );
  w.advance(2);
  near("two boxes stand: the height of the upper", w.bodies[1].p[1], 0.6, 1e-6);
  const push = w.list.filter((c) => c.curve).reduce((s, c) => s + c.pn, 0);
  near("   the ground holds both, 2g", push, 2 * g, 1e-5);
}
console.log(
  "— a heap: more than four contacts held at once, plain short steps"
);
{
  const three = [0.2, 0.6, 1].map((y, i) => box({ id: `B${i}`, y }));
  const w = world(three, ground("y=0", { mu: 0.5 }));
  w.advance(3);
  say(
    w.stats.heaps > 0,
    "three boxes stand as a heap",
    `${w.stats.heaps} plain steps`
  );
  near("   height of the top one", w.bodies[2].p[1], 1, 1e-6);
  near(
    "   the ground holds all, 3g",
    w.list.filter((c) => c.curve).reduce((s, c) => s + c.pn, 0),
    3 * g,
    1e-4
  );
  // the wave of the page with four things on it for 7 s: nothing may get under it or through a wall
  const wave = world(
    [
      ball({ x: -4, y: 2, r: 0.3 }),
      ball({ id: "B", x: -1.5, y: 2.4, r: 0.4, m: 2 }),
      ball({ id: "C", x: 1.2, y: 2, r: 0.3 }),
      box({ id: "D", x: 3.8, y: 2.4, w: 0.8, h: 0.5 }),
    ],
    [
      ground("y=\\sin(x-t)", { mu: 0.3, e: 0.3 }),
      ground("x=-6", { id: "l", mu: 0.1, e: 0.5 }),
      ground("x=6", { id: "r", mu: 0.1, e: 0.5 }),
    ],
    { settings: { mu: 0.3, e: 0.4 } }
  );
  let under = 0, deep = 0; // prettier-ignore
  while (wave.t < 7) {
    wave.advance(1 / 60);
    for (const b of wave.bodies)
      if (b.p[1] < Math.sin(b.p[0] - wave.t) || Math.abs(b.p[0]) > 6) under++;
    for (const c of wave.detect(() => 0)) deep = Math.min(deep, c.gap);
  }
  say(
    !under,
    "four things on y = sin(x − t) for 7 s stay above it and between the walls",
    `${under} times not`
  );
  say(
    deep > -1e-3,
    "   deepest any two overlap after a step",
    `${(-1000 * deep).toExponential(1)} mm`
  );
}
console.log(
  `${bad ? `${bad} FAILED` : "all right"} in ${((Date.now() - began) / 1000).toFixed(1)} s`
);
process.exit(bad ? 1 : 0);
