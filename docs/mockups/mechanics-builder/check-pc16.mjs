// The 16-bit computer's compiler, tried on small programs, and its solitaire, played by rules.
//   node docs/mockups/mechanics-builder/check-pc16.mjs
import { createRequire } from "module";
const need = createRequire(import.meta.url),
  PC = need("./pc16-core.js"),
  Lang = need("./robot-lang.js");
let ok = 0,
  bad = 0;
const is = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) ok++;
  else if (bad++ < 12) console.log("BAD", name, "got", got, "want", want);
};
const go = (text, steps = 60000) => {
  const p = PC.compile(Lang.parse(text)),
    m = PC.emulator(p.code);
  m.run(steps);
  return m;
};
/** what a program puts on the first places of the screen */
const gives = (text, n) => [...go(text).M.slice(PC.SCREEN, PC.SCREEN + n)];
is(
  "sums",
  gives(
    "a = 7\nb = 5\na += 0\nscreen[0] = a + b * 2 - 3\nscreen[1] = (a - b) * (a + b)\nscreen[2] = -a + 1",
    3
  ),
  [14, 24, -6]
);
is(
  "choice",
  gives(
    "a = 3\na += 1\nif a < 3:\n    screen[0] = 1\nelif a == 4 and not a > 9:\n    screen[0] = 2\nelse:\n    screen[0] = 3\nscreen[1] = (a == 4) + (a != 4) * 10",
    2
  ),
  [2, 1]
);
is(
  "loops",
  gives(
    "s = 0\nfor i in range(10):\n    if i == 3:\n        continue\n    if i == 7:\n        break\n    s += i\nscreen[0] = s\nk = 5\nwhile k > 0:\n    k -= 1\n    s += 1\nscreen[1] = s\nfor i in range(9, 0, -3):\n    s += i\nscreen[2] = s",
    3
  ),
  [18, 23, 41]
);
is(
  "functions",
  gives(
    "def f(a, b):\n    return a * 10 + b\ndef g(x):\n    return f(x, f(x, 1))\nscreen[0] = g(2) + f(1, 1)\nL = [4, 5, 6]\ndef h(l, i):\n    return l[i]\nscreen[1] = h(L, 2)",
    2
  ),
  [52, 6]
);
for (const [a, b] of [
  [7, 3],
  [100, 7],
  [32000, 13],
  [12, 12],
  [5, 9],
  [30000, 1],
  [16384, 16384],
  [32767, 2],
])
  is(
    `${a} by ${b}`,
    gives(
      `a = ${a}\nb = ${b}\na += 0\nb += 0\nscreen[0] = a // b\nscreen[1] = a % b\nscreen[2] = a * b`,
      3
    ),
    [Math.floor(a / b), a % b, ((a * b) << 16) >> 16]
  );
{
  const m = go(
      "n = room(8)\nfor i in range(4000):\n    j = random(8)\n    n[j] += 1\nfor i in range(8):\n    screen[i] = n[i]",
      3e7
    ),
    r = [...m.M.slice(PC.SCREEN, PC.SCREEN + 8)];
  is(
    "random, all of them",
    r.reduce((a, b) => a + b, 0),
    4000
  );
  is("random, about as often", r.every((x) => x > 400 && x < 600) || r, true);
}
for (const [s, w] of [
  ["def f(x):\n    return f(x)\nf(1)", "itself"],
  ["a = b", "do not know"],
  ["fly(1)", "no “fly”"],
  ["a = 1 / 2\nb = a / 3", "whole numbers"],
]) {
  let t = "";
  try {
    PC.compile(Lang.parse(s));
  } catch (e) {
    t = e.message;
  }
  is(s, t.includes(w) || t, true);
}
// ---------------------------------------------------------------- the game
const P = PC.compile(Lang.parse(PC.SOLITAIRE)),
  m = PC.emulator(P.code);
const show = () =>
  Array.from({ length: PC.ROWS }, (_, y) =>
    Array.from({ length: PC.COLS }, (_, x) => {
      const c = m.M[PC.SCREEN + 32 * y + x] & 127;
      return " ♥♦♣♠T░>█□"[c] ?? String.fromCharCode(c);
    }).join("")
  ).join("\n");
const name = (y, x) => {
  const w = m.M[PC.SCREEN + 32 * y + x],
    v = m.M[PC.SCREEN + 32 * y + x + 1],
    r = [65, 50, 51, 52, 53, 54, 55, 56, 57, 5, 74, 81, 75].indexOf(w & 127),
    s = (v & 127) - 1;
  return r >= 0 && s >= 0 && s < 4 ? { r, s } : null;
};
let used = 0;
const until = (f, most = 4e6) => {
  for (let k = 0; k < most; k += 200) {
    m.run(200);
    if (f()) return;
  }
  throw Error("it never answered");
};
const press = (k, at = PC.KEYS) => {
  const n0 = m.n;
  m.M[at] = k;
  m.run(at === PC.KEYS && k === 6 ? 400000 : 60000);
  m.M[at] = 0;
  m.run(3000);
  used = Math.max(used, m.n - n0);
};
const tap = (x, y) => press(32 * y + x + 1, PC.TOUCH);
m.run(200000);
console.log(show().split("\n").slice(6, 11).join("\n"));
press(5);
m.run(400000);
console.log(show());
/** what lies open: seven heaps, the waste and the four that are home */
const look = () => ({
  heaps: Array.from({ length: 7 }, (_, x) => {
    const at = 2 + 3 * x,
      first = m.M[PC.SCREEN + 96 + at] & 127,
      hidden = first === 6 ? (m.M[PC.SCREEN + 96 + at + 1] & 127) - 48 : 0,
      open = [];
    for (let y = 3 + (hidden ? 1 : 0); y < 17; y++) {
      const c = name(y, at);
      if (!c) break;
      open.push({ ...c, y });
    }
    return { x: at, hidden, open };
  }),
  waste: name(0, 5),
  home: [0, 1, 2, 3].map((s) => (name(0, 11 + 3 * s)?.r ?? -1) + 1),
  stock: (m.M[PC.SCREEN + 2] & 127) === 6,
});
const count = (g) =>
  g.heaps.reduce((n, h) => n + h.hidden + h.open.length, 0) +
  g.home.reduce((a, b) => a + b, 0);
let won = 0,
  games = 0,
  moves = 0;
const fits = (c, h) => {
  const u = h.open.at(-1);
  return u ? u.r === c.r + 1 && u.s < 2 !== c.s < 2 : c.r === 12;
};
for (; games < 12 || (!won && games < 40); games++) {
  let g = look(),
    idle = 0,
    taps = 0;
  is("28 cards are laid out", count(g), 28);
  while (idle < 60 && taps++ < 500) {
    const before = JSON.stringify(g);
    let did = null;
    // home first, then what turns a card over, then the waste
    for (const h of g.heaps) {
      const c = h.open.at(-1);
      if (c && g.home[c.s] === c.r)
        did ??= [
          [h.x, c.y],
          [h.x, c.y],
        ];
    }
    if (!did && g.waste && g.home[g.waste.s] === g.waste.r)
      did = [
        [5, 0],
        [5, 0],
      ];
    for (const h of g.heaps) {
      const c = h.open[0];
      if (!c || (!h.hidden && c.r === 12)) continue;
      const to = g.heaps.find((t) => t !== h && fits(c, t));
      if (to && (h.hidden || g.waste?.r === 12))
        did ??= [
          [h.x, c.y],
          [to.x, to.open.at(-1)?.y ?? 3],
        ];
    }
    if (!did && g.waste) {
      const to = g.heaps.find((t) => fits(g.waste, t));
      if (to)
        did = [
          [5, 0],
          [to.x, to.open.at(-1)?.y ?? 3],
        ];
    }
    const draw = !did;
    for (const [x, y] of did ?? [[2, 0]]) tap(x, y);
    moves++;
    const n = look();
    if (draw) idle++;
    else {
      idle = 0;
      is("the move was made", JSON.stringify(n) !== before || did, true);
      if (JSON.stringify(n) === before) break;
    }
    // no card is lost or there twice among those that can be seen
    const all = [
      ...n.heaps.flatMap((h) => h.open),
      ...(n.waste ? [n.waste] : []),
    ].map((c) => c.s * 13 + c.r);
    n.home.forEach((k, s) =>
      all.push(...Array.from({ length: k }, (_, r) => s * 13 + r))
    );
    is("each card once", new Set(all).size, all.length);
    g = n;
    if (g.home.every((x) => x === 13)) {
      won++;
      console.log(show().split("\n").at(-1));
      break;
    }
  }
  press(6);
  m.run(400000);
}
console.log(
  `${P.code.length} instructions, ${P.words} words of memory; ${games} games, ${won} won, ${moves} moves`
);
// a wrong move is refused
{
  const g = look(),
    a = g.heaps.flatMap((h) =>
      g.heaps
        .filter((t) => t !== h && !fits(h.open.at(-1), t))
        .map((t) => [h, t])
    )[0],
    s = () => JSON.stringify(look()),
    was = s();
  tap(a[0].x, a[0].open.at(-1).y);
  tap(a[1].x, a[1].open.at(-1).y);
  is("a wrong move changes nothing", s(), was);
}
console.log(ok, "right,", bad, "wrong");
process.exit(bad ? 1 : 0);
