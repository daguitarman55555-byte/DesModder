// node check-saves.mjs — the quantum line's clock and measurements, and opening levels from files
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
let bad = 0,
  good = 0;
const ok = (what, yes, saw = "") => {
  yes ? good++ : bad++;
  if (!yes) console.log("WRONG", what, saw);
};
let now = 0,
  tick = 0;
let dice = 0.5;
const c = vm.createContext({
  A0: 5.29177210903e-11,
  performance: { now: () => (now += tick) },
  btoa,
  atob,
  structuredClone,
  Node: class {},
  ImageData: class {},
  Path2D: class {},
  CanvasRenderingContext2D: class {},
});
c.window = c;
for (const f of ["core.js", "bond.js", "save-check.js", "save.js"])
  vm.runInContext(fs.readFileSync(here(f), "utf8"), c);
vm.runInContext("Math.random = () => dice()", c);
c.dice = () => dice;
const { SB } = c,
  b = SB.bond,
  FS = 2.4188843265857e-2;

// ---------------------------------------------------------------- time
const run = (warp, frames, cost = 0) => {
  tick = cost;
  b.clear();
  b.o.warp = warp;
  let late = false;
  for (let i = 0; i < frames; i++) {
    b.step(1 / 60);
    late ||= b.slowed;
  }
  tick = 0;
  const asked = (warp * frames) / 60 / FS / b.dt;
  return { asked, done: b.t / b.dt, owe: b.owe, left: b.left, late };
};
for (const [warp, frames, cost, late] of [
  [0.01, 600, 0, false],
  [0.5, 60, 0, false],
  [20, 1, 0, false],
  [0.6, 1, 20, true],
  [20, 30, 3, true],
]) {
  const r = run(warp, frames, cost);
  ok(
    `clock at ${warp} fs/s`,
    Math.abs(r.asked - r.done - r.owe - r.left) < 1e-6 * r.asked + 1e-9 &&
      r.owe < 1 &&
      r.late === late &&
      (late ? r.left > 0 : r.left === 0),
    r
  );
}

// ---------------------------------------------------------------- measuring
const wave = (S) => {
  b.clear();
  b.addPacket(0, 0.1, 0.001, 1);
  for (let i = 0; i < b.re.length; i++) {
    b.re[i] *= Math.sqrt(S);
    b.im[i] *= Math.sqrt(S);
  }
  b.absM = 1 - S;
};
const sum = () => {
  const l = b.led;
  return (
    l.w * (b.norm() + b.absL + b.absR + b.absM) + l.L + l.R + l.M + l.other
  );
};
wave(0.75);
b.measure({ x: 0, w: 4 });
ok("what was absorbed is remembered", Math.abs(b.led.M - 0.25) < 1e-12, b.led);
ok("found: followed on its own", Math.abs(b.norm() - 1) < 1e-12);
ok("all runs together are 1", Math.abs(sum() - 1) < 1e-12, sum());
wave(0.75);
dice = 0.999; // no click in half the line, then a click
b.measure({ x: 1, w: 2 });
dice = 0;
b.measure({ x: -1, w: 2 });
ok("measured twice", b.led.times === 2 && Math.abs(sum() - 1) < 1e-12, sum());
ok("half came out the other way", Math.abs(b.led.other - 0.375) < 0.01, b.led);
wave(1);
b.measure({ x: 0, w: 4 });
ok("nothing absorbed", b.led.M === 0 && Math.abs(b.led.w - 1) < 1e-12);
b.addPacket(0, 0.1, 0.001, 1);
ok("a new packet is a new run", b.led === null && b.absM === 0);
b.clear();
const p = { x: 0, w: 1 };
b.measure(p);
ok("an empty line", p.msg === "nothing is left in the box to find" && !b.led);

// ---------------------------------------------------------------- files
const J = (x) => JSON.parse(JSON.stringify(x));
b.clear();
b.addPacket(0.3, 0.1, 5, 1);
b.place("barrier", 1e-9, 0);
b.re[0] = 0.123456789012345;
const file = J(SB.pack("bond"));
b.clear();
SB.unpack("bond", J(file));
ok("the same bits come back", b.re[0] === 0.123456789012345);
ok("the pieces too", b.pieces.length === 1 && b.pieces[0].k === "barrier");
ok(
  "written again it is the same",
  JSON.stringify(SB.pack("bond")) === JSON.stringify(file)
);
const old = J(file);
delete old.v;
SB.unpack("bond", old);
ok("a file from before versions", b.pieces.length === 1);
const more = J(file);
more.top.unrecognized = "accepted";
SB.unpack("bond", more);
ok("an unknown name is left out", !("unrecognized" in b));
const spoil = {
  "no top": (d) => (d.top = null),
  "no things": (d) => delete d.all,
  "a link to nothing": (d) => (d.top.pieces = { r: 9999 }),
  "a link inside a list": (d) => d.all.push({ a: [{ r: -1 }] }),
  "a link that is text": (d) => (d.top.pieces = { r: "0" }),
  "a newer version": (d) => (d.v = 2),
  "a version that is text": (d) => (d.v = "x"),
  "a thing of no kind": (d) => d.all.push({ z: 1 }),
  "a missing thing": (d) => (d.all[0] = null),
  "a broken list of numbers": (d) => (d.all[d.top.re.r].d = "AAAA"),
  "numbers of an unknown kind": (d) => (d.all[d.top.re.r].t = "constructor"),
  "a wave of another length": (d) =>
    (d.all[d.top.re.r].d = d.all[d.top.im.r].d = btoa("\0".repeat(80))),
  "text for a number": (d) => (d.top.t = "soon"),
  "a number for a list": (d) => (d.top.pieces = 3),
  "a piece of no kind": (d) => (d.all[d.all[d.top.pieces.r].a[0].r].o.k = "zz"),
  "cut short": (d) => (d.all.length = 2),
  "a joint level": (d) => ((d.joint = {}), 0),
  // the wave means something only together with its grid
  "points cut short": (d) => numbers(d, "x", (x) => x.slice(0, 100)),
  "points somewhere else": (d) => numbers(d, "x", (x) => x.map((v) => v * 1.5)),
  "points in another order": (d) => numbers(d, "x", (x) => x.reverse()),
  "wider cells": (d) => (d.top.dx *= 2),
  "another box": (d) => (d.top.L *= 2),
  "another view": (d) => (d.top.view *= 2),
  "no width": (d) => (d.top.view = 0),
  "a view below nothing": (d) => (d.top.view = -4e-9),
  "a wave that is not a number": (d) =>
    numbers(d, "re", (x) => ((x[7] = NaN), x)),
  "an infinite wave": (d) => numbers(d, "im", (x) => ((x[7] = Infinity), x)),
  "two particles in one wave": (d) =>
    ["re", "im"].forEach((k) => numbers(d, k, (x) => x.map((v) => 1.5 * v))),
  "a share below nothing": (d) => (d.top.absL = -0.5),
  "a share above all": (d) => (d.top.absM = 2),
  "a clock that is not a number": (d) => (d.top.t = { n: "NaN" }),
  "version “1” as text": (d) => (d.v = "1"),
  "version null": (d) => (d.v = null),
  "version −1": (d) => (d.v = -1),
  "version 0": (d) => (d.v = 0),
  "version ½": (d) => (d.v = 0.5),
  "version true": (d) => (d.v = true),
};
function numbers(d, k, how) {
  const x = d.all[d.top[k].r],
    raw = Uint8Array.from(atob(x.d), (c) => c.charCodeAt(0)),
    out = new Uint8Array(how(new Float64Array(raw.buffer)).buffer);
  x.d = btoa(Array.from(out, (c) => String.fromCharCode(c)).join(""));
}
for (const [what, how] of Object.entries(spoil)) {
  const d = J(file),
    was = JSON.stringify(SB.pack("bond"));
  how(d);
  let threw = "";
  try {
    SB.unpack("bond", d);
  } catch (e) {
    threw = e.message;
  }
  ok(`${what}: refused`, threw, "it opened");
  ok(`${what}: nothing changed`, JSON.stringify(SB.pack("bond")) === was);
}

// ---------------------------------------------------------------- opened, it goes on as it was
{
  SB.unpack("bond", J(file));
  const go = () => {
    for (let i = 0; i < 50; i++) b.step(1 / 60);
    return [Array.from(b.re), Array.from(b.im), b.t, b.norm()];
  };
  const one = go();
  // the same run, once never saved and once saved and opened on the way
  const half = J(SB.pack("bond")),
    straight = go();
  SB.unpack("bond", half);
  ok(
    "saved on the way: the run ends the same",
    JSON.stringify(go()) === JSON.stringify(straight)
  );
  const lean = J(file);
  for (const k of ["x", "dx", "L"]) delete lean.top[k];
  SB.unpack("bond", lean);
  ok(
    "the grid is made from the view",
    b.dx === b.view / 5.29177210903e-11 / 2048
  );
  ok(
    "opened again it does the same, bit for bit",
    JSON.stringify(go()) === JSON.stringify(one)
  );
  ok("time went by", one[2] > file.top.t, one[2]);
  ok(
    "and it is still at most one particle",
    one[3] > 0 && one[3] < 1 + 1e-9,
    one[3]
  );
}
console.log(`${good} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
