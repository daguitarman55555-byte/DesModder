/* Ready parts, fits, joints, drilling and recipes. */
import vm from "node:vm";
import { readFileSync, existsSync } from "node:fs";
const X = vm.createContext({ console, Math, performance, structuredClone });
for (const [f, n] of [
  ["../engine-3d/solids.js", "Solids"],
  ["mat.js", "Mat"],
  ["cut.js", "Cut"],
  ["shape.js", "Shape"],
  ["motion.js", "Motion"],
  ["ready.js", "Ready"],
  ["machine.js", "Machine"],
  ["demos.js", "Demos"],
])
  if (existsSync(new URL(f, import.meta.url)))
    vm.runInContext(
      readFileSync(new URL(f, import.meta.url), "utf8") +
        `;globalThis.${n}=${n};`,
      X,
      { filename: f }
    );
const { Mat, Cut, Ready, Machine } = X,
  { abs, hypot, PI } = Math;
let right = 0,
  wrong = 0;
const is = (what, got, want, tol = 1e-6) => {
  const off = abs(got - want) / Math.max(abs(want), 1e-12),
    ok = want === 0 ? abs(got) <= tol : off <= tol;
  ok ? right++ : wrong++;
  console.log(
    `${ok ? "ok " : "BAD"} ${what}: ${+(+got).toPrecision(7)}, answer ${+(+want).toPrecision(7)}`
  );
};
const part = (id, name, m = Mat.id(), names) => ({
  id,
  ...Ready.make(name, names),
  m,
});
const leak = (S) => {
  const s = [0, 0, 0];
  let all = 0;
  for (const q of S.skin)
    for (let i = 1; i + 1 < q.p.length; i++) {
      const c = Cut.cross(Cut.sub(q.p[i], q.p[0]), Cut.sub(q.p[i + 1], q.p[0]));
      c.forEach((x, k) => (s[k] += x));
      all += hypot(...c);
    }
  return hypot(...s) / all;
};
let slow = [0, ""];
for (const { id } of Ready.NAMES) {
  const t = performance.now(),
    S = Machine.solid(part("a", id)),
    ms = performance.now() - t;
  if (ms > slow[0]) slow = [ms, id];
  if (S.bad.length || !(S.V > 0) || leak(S) > 1e-9)
    wrong++, console.log("BAD ready", id, S.bad, S.V, leak(S));
  else right++;
}
console.log(`the slowest ready part is ${slow[1]}, ${slow[0].toFixed(0)} ms`);
{
  const w = Ready.words("gear 40 teeth 12 thick bore 8");
  is("typed: gear 40 teeth", w.names.Z, 40);
  is("  12 thick", w.names.T, 12);
  is("  bore 8", w.names.B, 8);
  const p = Ready.words("plate 120x80x5");
  is(
    "typed: plate 120x80x5",
    p.names.L * 1e4 + p.names.W * 10 + p.names.T,
    1200805
  );
}
{
  // a pin held near a hole
  const plate = part("a", "link"),
    pin = part(
      "b",
      "pin",
      Mat.mul(Mat.move(81.5, 1, -20), Mat.turn([1, 0, 0], 0.08)),
      { D: 6, L: 40 }
    );
  const s = Machine.snap(pin, [plate]);
  is("a pin near a hole jumps in", +(s?.kind === "pin"), 1);
  pin.m = Mat.mul(s.m, pin.m);
  const o = Mat.at(pin.m, [0, 0, 0]);
  is("  in line: x", o[0], 80, 1e-9);
  is("  y", o[1], 0, 1e-9);
  const j = Machine.joints(pin, [plate]);
  is("  and turns there", +(j[0]?.kind === "hinge"), 1);
}
{
  // two gears held near each other
  const a = part("a", "gear"),
    b = part("b", "gear", Mat.move(52, 3, 1), { Z: 20 });
  const s = Machine.snap(b, [a]);
  is("gears near each other mesh", +(s?.kind === "gear"), 1);
  b.m = Mat.mul(s.m, b.m);
  is("  at the right distance", hypot(b.m[12], b.m[13]), 50);
  const f = Machine.faces(b).find((x) => x.kind === "gear"),
    g = Machine.faces(a).find((x) => x.kind === "gear");
  b.m = Mat.mul(Mat.turn(f.n, Machine.phase(f, g), f.o), b.m);
  is("  turned, they are not, mm³", Machine.clash(a, b), 0, 0.5);
  is("  and roll", +(Machine.joints(b, [a])[0]?.kind === "gears"), 1);
}
{
  // a planet inside a ring
  const a = part("a", "ring"),
    b = part("b", "gear", Mat.move(39, 11, 0), { Z: 31 });
  const s = Machine.snap(b, [a]);
  is("a gear in a ring gear meshes", +(s?.kind === "gear"), 1);
  if (s) {
    b.m = Mat.mul(s.m, b.m);
    is("  at the right distance", hypot(b.m[12], b.m[13]), 41);
    const f = Machine.faces(b).find((x) => x.kind === "gear"),
      g = Machine.faces(a).find((x) => x.kind === "gear");
    b.m = Mat.mul(Mat.turn(f.n, Machine.phase(f, g), f.o), b.m);
    is("  without cutting it, mm³", Machine.clash(a, b), 0, 0.5);
  }
}
{
  // blocks lie flush, and a pin drills its own holes
  const a = part("a", "block"),
    b = part("b", "block", Mat.move(5, 2, 43)),
    pin = part("c", "pin", Mat.move(0, 0, -5), { D: 8, L: 95 });
  const s = Machine.snap(b, [a]);
  b.m = Mat.mul(s.m, b.m);
  is("blocks lie flush", b.m[14], 40);
  is("  fixed", +(Machine.joints(b, [a])[0]?.kind === "weld"), 1);
  const before = Machine.clash(a, pin),
    d = Machine.drill(pin, [a, b]);
  is("a pin through both", d.parts.length, 2);
  for (const [p, st] of d.parts) p.steps = [...p.steps, st];
  is(
    `  in the way before: ${before.toFixed(0)} mm³, after`,
    Machine.clash(a, pin) + Machine.clash(b, pin),
    0,
    1e-6
  );
  is("  its hole", 64000 - Machine.solid(a).V, PI * 4.1 ** 2 * 40, 1e-6);
}
if (X.Demos)
  for (const [k, r] of Object.entries(X.Demos).filter(
    ([k]) => !process.argv[2] || process.argv[2] === k
  )) {
    const t = performance.now(),
      d = Machine.read(structuredClone(r)),
      t1 = performance.now(),
      W = Machine.run(d);
    console.log(
      `${k}: ${d.parts.length} parts made in ${(t1 - t).toFixed(0)} ms, ${W.bodies.length} bodies, ${W.loops} loops, ${W.freedoms()} ways to move, open ${W.open.toExponential(1)}`
    );
    is("  it closes, m", W.open, 0, 1e-6);
    const again = Machine.read(Machine.write(d));
    is(
      "  written and read again: the same weight",
      again.parts.reduce((s, p) => s + Machine.solid(p).mass, 0),
      d.parts.reduce((s, p) => s + Machine.solid(p).mass, 0),
      1e-9
    );
    let hits = "";
    const welded = (a, b) => Machine.stuck(d.joints, a.id).includes(b.id);
    d.parts.forEach((p, i) =>
      d.parts.slice(0, i).forEach((q) => {
        const v = Machine.clash(p, q);
        if (v > 2 && !welded(p, q)) hits += ` ${p.id}/${q.id}:${v.toFixed(0)}`;
      })
    );
    is(`  nothing is in another's place${hits}`, +!!hits, 0);
    if (d.start) for (const [j, w] of Object.entries(d.start)) W.spin(j, w);
    W.throttle.u = d.throttle ?? 1;
    const e0 = W.energy().E,
      t2 = performance.now();
    W.run(2);
    const e1 = W.energy().E,
      ms = performance.now() - t2;
    console.log(
      `  2 s take ${ms.toFixed(0)} ms, ${W.now.steps} steps; energy ${e0.toFixed(3)} -> ${e1.toFixed(3)} J, given ${W.books.given.toFixed(3)}, lost ${W.books.lost.toFixed(3)}, to the floor ${W.books.knocked.toFixed(3)}`
    );
    is(
      "  the books balance, J",
      (e1 - e0 - W.books.given + W.books.lost + W.books.knocked) /
        (abs(W.books.given) + abs(e0) + 1),
      0,
      2e-4
    );
  }
// ---------------------------------------------------------------- faces brought together
{
  const face = (p, ok) => {
      const f = Machine.faces(p).find(ok);
      return f.kind === "flat" ? { ...f, c: Machine.middle(p, f) } : f;
    },
    put = (p, m) => ({ ...p, m: Mat.mul(m, p.m) }),
    on = (f, g) => {
      const d = Cut.sub(f.o, g.o),
        k = Cut.dot(d, g.n);
      return hypot(...d.map((x, i) => x - k * g.n[i]));
    };
  const shaft = part("shaft", "pin", Mat.turn([1, 2, 0.5], 1.1), { D: 10, L: 90 }), // prettier-ignore
    wheel = part("wheel", "wheel", Mat.move(200, -40, 9), { B: 10 }),
    hole = face(wheel, (f) => f.kind === "round" && !f.out && abs(f.r - 5) < 0.1), // prettier-ignore
    pin = face(shaft, (f) => f.kind === "round" && f.out),
    w2 = put(wheel, Machine.meet(hole, pin)),
    h2 = Machine.faces(w2).find((f) => f.name === hole.name);
  is("a wheel brought to a shaft is in line with it", on(h2, pin), 0, 1e-9);
  is("a wheel brought to a shaft makes a joint that turns", +(Machine.joints(w2, [shaft])[0]?.kind === "hinge"), 1); // prettier-ignore
  const a = part("a", "gear", Mat.id(), { Z: 20 }),
    b = part("b", "gear", Mat.move(150, 31, 60), { Z: 44 }),
    tooth = (p) => face(p, (f) => f.kind === "gear"),
    b2 = put(b, Machine.meet(tooth(b), tooth(a)));
  is("two gears brought together mesh", +(Machine.joints(b2, [a])[0]?.kind === "gears"), 1); // prettier-ignore
  is("and stand level", b2.m[13], 0, 1e-9);
  is("and no tooth is in another", Machine.clash(a, b2), 0, 0.5);
  // a rod that hangs on a crank finds its piston, and the crank, the rod and the piston give way
  const crank = part("crank", "crank", Mat.move(0, 0, 70)),
    rod = part("rod", "rod", Mat.mul(Mat.move(0, 40, 95), Mat.turn([0, 1, 0], PI / 2))), // prettier-ignore
    piston = part("piston", "piston", Mat.move(0, 0, 200)),
    base = { ...part("base", "block", Mat.move(0, 0, -60)), fixed: true };
  const eye = (p, r, z) => face(p, (f) => f.kind === "round" && !f.out && abs(f.r - r) < 0.1); // prettier-ignore
  const d = {
    parts: [base, crank, put(rod, Machine.meet(eye(rod, 8.05), face(crank, (f) => f.kind === "round" && f.out && f.r === 8))), piston], // prettier-ignore
    joints: [
      { id: "m", kind: "hinge", a: "base", b: "crank", o: [0, 0, 70], n: [1, 0, 0] }, // prettier-ignore
      { id: "p", kind: "hinge", a: "crank", b: "rod", o: [0, 0, 95], n: [1, 0, 0] }, // prettier-ignore
      { id: "s", kind: "slide", a: "base", b: "piston", o: [0, 0, 200], n: [0, 0, 1] }, // prettier-ignore
    ],
  };
  const t = performance.now(),
    go = Machine.settle(d, "rod", eye(d.parts[2], 5.05), "piston", eye(piston, 5.03)); // prettier-ignore
  console.log(`settled in ${(performance.now() - t).toFixed(0)} ms`);
  is("a rod on its crank reaches the piston", +!!go, 1);
  if (go) {
    const now = (id) =>
        put(
          d.parts.find((p) => p.id === id),
          go.get(id)
        ),
      r = now("rod"),
      p = now("piston"),
      c = now("crank");
    is("the rod's eye is on the piston's", on(eye(r, 5.05), eye(p, 5.03)), 0, 1e-5); // prettier-ignore
    is("the rod is still on the crank's pin", on(eye(r, 8.05), face(c, (f) => f.kind === "round" && f.out && f.r === 8)), 0, 1e-5); // prettier-ignore
    is("the piston has only slid", hypot(p.m[12], p.m[13]), 0, 1e-5);
    is("the crank has only turned", hypot(c.m[12], c.m[13], c.m[14] - 70), 0, 1e-5); // prettier-ignore
  }
  const q = { ...part("q", "pulley", Mat.move(0, 0, 0)) },
    s = { ...part("r", "pulley", Mat.move(160, 0, 0), { D: 90 }) },
    belt = Machine.belt(q, s);
  is("a belt runs on both rims", belt.ra / belt.rb, 28 / 48);
}

console.log(`${right} right, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
