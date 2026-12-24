/*
 * Checks of the robots' language and processor: node check-robots.mjs
 * Known instruction words, programs against the same thing done by Node, and there and back
 * between text and blocks.
 */
import { createRequire } from "module";
const require = createRequire(import.meta.url),
  L = require("./robot-lang.js");
let bad = 0;
const ok = (name, yes, say = "") => {
  if (!yes) bad++;
  console.log(`${yes ? "ok " : "BAD"} ${name} ${say}`);
};
// words as the RISC-V assembler gives them
for (const [w, s] of [
  [0xff010113, "addi sp, sp, -16"],
  [0x00008067, "ret"],
  [0x02b57553, "fadd.d fa0, fa0, fa1"],
  [0x00112623, "sw   ra, 12(sp)"],
  [0x00c12083, "lw   ra, 12(sp)"],
  [0x00a13427, "fsd  fa0, 8(sp)"],
  [0x00813507, "fld  fa0, 8(sp)"],
  [0x00000073, "ecall"],
  [0xd2028553, "fcvt.d.w fa0, t0"],
])
  ok(`0x${w.toString(16).padStart(8, "0")}`, L.dis(w, 0) === s, L.dis(w, 0));
ok(
  "call −8 and back",
  L.decode(L.enc.J(-8, 1))[4] === -8 && L.decode(L.enc.J(70000, 0))[4] === 70000
);
ok(
  "branch −4096…4094",
  L.decode(L.enc.B(-4096, 5, 6, 1))[4] === -4096 &&
    L.decode(L.enc.B(4094, 5, 6, 1))[4] === 4094
);
const run = (text, api = [], host = () => 0, sec = 2) => {
  const c = new L.Chip(L.compile(L.parse(text), api), host, 20e6);
  for (let t = 0; t < sec && c.state === "run"; t += 0.001) c.run(t, 0.001);
  return c;
};
const says = (name, text, want) => {
  let got;
  try {
    const c = run(text);
    got = c.error ? `line ${c.error.line}: ${c.error.text}` : c.out.join("|");
  } catch (e) {
    if (!(e instanceof L.Oops)) throw e;
    got = `line ${e.line}: ${e.message}`;
  }
  ok(
    name,
    got === want,
    got === want ? "" : `\n   got  ${got}\n   want ${want}`
  );
};
says(
  "sums",
  "print(2 + 3 * 4 - 10 / 4, 2 ** 10, 7 // 2, -7 // 2, -7 % 3, 1e3)",
  "11.5 1024 3 -4 2 1000|"
);
says(
  "powers group from the right",
  "print(2 ** 3 ** 2, -2 ** 2, 2 ** -1)",
  "512 -4 0.5|"
);
says(
  "yes and no",
  "a = 3\nprint(a > 2 and not a == 4, a < 2 or a != 3, True, not True)",
  "1 0 1 0|"
);
says(
  "fibonacci by recursion",
  "def fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\nprint(fib(20))",
  "6765|"
);
says(
  "primes",
  "p = []\nfor n in range(2, 60):\n    good = True\n    for d in p:\n        pass\n",
  "line 4: Write it as: for i in range(10):"
);
says(
  "primes with a list",
  "p = []\nfor n in range(2, 60):\n    good = True\n    for i in range(len(p)):\n        if n % p[i] == 0:\n            good = False\n            break\n    if good:\n        p.append(n)\nprint(p)",
  "[2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59]|"
);
says(
  "sorting",
  "a = [5, 3.5, 9, -1, 4]\nfor i in range(len(a)):\n    for j in range(len(a) - 1 - i):\n        if a[j] > a[j + 1]:\n            t = a[j]\n            a[j] = a[j + 1]\n            a[j + 1] = t\nprint(a, a[-1])",
  "[-1, 3.5, 4, 5, 9] 9|"
);
says(
  "local and global",
  "n = 1\nm = 1\ndef f(x):\n    global n\n    n += x\n    m = 50\n    return m\nprint(f(4), n, m)",
  "50 5 1|"
);
says(
  "range down, continue, else",
  "for i in range(6, 0, -2):\n    if i == 4:\n        continue\n    elif i > 5:\n        print(i)\n    else:\n        print(-i)",
  "6|-2|"
);
says(
  "maths in degrees",
  "print(sin(30), cos(60), atan2(1, 1), sqrt(2), abs(-3), min(2, 1), max(2, 1), int(-2.7), round(2.5), round(3.5))",
  "0.5 0.5 45 1.41421 3 1 2 -2 2 4|"
);
says(
  "calls inside sums",
  "def f(x):\n    return x * 2\nprint(1 + f(2 + f(3)) * f(1) + 100)",
  "133|"
);
says(
  "an unknown name",
  "x = 1\ny = x + z",
  "line 2: I do not know “z”. Give it a value first: z = 0"
);
says(
  "past the end of a list",
  "a = [1, 2]\nprint(a[2])",
  "line 2: The list has 2 things, counted from 0: there is no number 2."
);
says(
  "a missing colon",
  "while True\n    pass",
  "line 1: Something is missing at the end: I expected a colon “:”."
);
says(
  "endless recursion",
  "def f(x):\n    return f(x + 1)\nf(0)",
  "line 2: A def calls itself too many times."
);
says(
  "a wrong call",
  "print(sin(1, 2))",
  "line 1: sin( ) takes 1 value in its brackets, not 2."
);
// random sums against JavaScript
{
  let seed = 7,
    wrong = 0;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const make = (n) => {
    if (!n)
      return r() < 0.5 ? ["a", "a"] : ((v) => [v, v])((r() * 20).toFixed(2));
    const op = ["+", "-", "*", "/"][(r() * 4) | 0],
      x = make((r() * n) | 0),
      y = make((r() * n) | 0);
    return [`(${x[0]} ${op} ${y[0]})`, `(${x[1]}${op}${y[1]})`];
  };
  for (let i = 0; i < 400; i++) {
    const [py, js] = make(1 + ((r() * 7) | 0)),
      // without the brackets that are not needed: tests the order of the signs too
      text = L.print(L.parse(`a = 1.7\nb = ${py}`)),
      c = run(text),
      want = new Function("a", `return ${js}`)(1.7),
      got = c.vars().find((v) => v[0] === "b")[1];
    // what divides by 0 stops there and says so, as in Python
    if (!Number.isFinite(want)) wrong += !/divides by 0/.test(c.error?.text);
    else if (!Object.is(got, want) && got !== want) wrong++;
  }
  ok("400 random sums, to the last bit", !wrong, wrong || "");
}
// text → blocks → text
{
  const t = `# a note
speed = 0.5

def go(d, v):
    # inside
    global speed
    while travelled() < d and not bumped():
        drive(v)
        wait(0.01)
    drive(0)
    return -d

for i in range(3):
    go(i * 2, speed)
    a = [1, 2, (3 + i) * 2]
    a[0] += 1
    a.append(4)
if speed > 1:
    pass
elif speed == 1:
    print("one", speed)
else:
    speed -= 0.1`;
  const once = L.print(L.parse(t));
  ok("text → blocks → text settles", once === L.print(L.parse(once)));
  ok(
    "and keeps every line",
    once.replace(/\n+/g, "\n") ===
      t.replace("a[0] += 1", "a[0] = a[0] + 1").replace(/\n+/g, "\n")
  );
}
// waiting, and speed
{
  let calls = 0;
  const c = run(
    "while True:\n    tick()\n    wait(0.1)",
    [
      ["wait", 1],
      ["tick", 0],
    ],
    (n, a, chip) => {
      if (n === "wait") chip.sleep(a[0]);
      else calls++;
      return 0;
    }
  );
  ok("waits keep time", calls === 20 || calls === 21, `${calls} in 2 s`);
  const q = new L.Chip(
      L.compile(L.parse("n = 0\nwhile True:\n    n += 1.5")),
      () => 0,
      1e8
    ),
    t0 = performance.now();
  q.run(0, 1);
  ok(
    "speed",
    true,
    `${(q.count / (performance.now() - t0) / 1e3).toFixed(0)} million instructions a second`
  );
}
if (process.argv[2] !== "lang")
  await import("./check-robots-body.mjs").then(
    (m) => (bad += m.default(ok)),
    (e) => {
      if (e.code !== "ERR_MODULE_NOT_FOUND") throw e;
    }
  );
process.exit(bad ? 1 : 0);
