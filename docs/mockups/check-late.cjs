/*
 * Sounds that come late: node check-late.cjs
 * The first part is GPT's test of acoustics.js with a clock and a thread of its own making: what was asked
 * for in one scene is not heard in the next, nor after its time. The second plays a blow whose tones come
 * 80 ms after it, and the same one that had them at once: from there on they are the same wave.
 */
const fs = require("fs"),
  path = require("path"),
  LabVoices = require("./acoustics-voices.js");
let wrong = 0;
const is = (what, ok, got) => {
  console.log(`${ok ? "ok " : "BAD"} ${what} ${JSON.stringify(got)}`);
  wrong += !ok;
};
{
  const s = fs.readFileSync(path.join(__dirname, "acoustics.js"), "utf8"),
    start = s.indexOf("  const late = [];"),
    end = s.indexOf("  // ---", start);
  let now = 0,
    callback;
  const played = [],
    { soon, update } = new Function(
      "performance",
      "A",
      `let scene, live = false, on = true, document = { hidden: false }, kept = {}, wanted = new Map();
const ctx = null;
${s.slice(s.indexOf("  let lone = 0;"), s.indexOf('  document.addEventListener("visibilitychange"'))}
const volume = () => {}, mix = () => {}, flush = () => {};
${s.slice(start, end)}
return { soon, update }`
    )(
      { now: () => now },
      {
        ready: (f, m, done) => {
          callback = done;
          return false;
        },
      }
    ),
    tick = (id, playing = true) => update(id, playing, () => {}),
    ask = (name) => soon([[{}, {}]], () => played.push(name));
  tick("A");
  ask("A");
  tick("B");
  now = 100;
  callback();
  tick("B");
  is("not heard in the next scene", !played.length, played);
  tick("C");
  ask("C");
  now = 200;
  callback();
  now = 901;
  tick("C");
  is("not heard after its time", !played.length, played);
  ask("paused");
  tick("C", false);
  callback();
  tick("C");
  is("not heard after a pause", !played.length, played);
  ask("fresh");
  now = 960;
  callback();
  tick("C");
  is("heard when it is in time", played.join() === "fresh", played);
}
{
  const rate = 48000,
    ring = [
      { f: 440, amp: 0.5, die: 0.4 },
      { f: 1733, amp: 0.3, die: 0.2 },
    ],
    play = (first, late) => {
      const v = LabVoices(rate),
        out = [];
      let sent = false;
      v.tell({ do: "room", room: 0 });
      for (let k = 0; k * v.N < rate / 2; k++) {
        if (!sent && k * v.N >= first) {
          v.tell({ do: "strike", ring, gone: late ? (k * v.N) / rate : 0 });
          sent = true;
        }
        const L = new Float32Array(v.N);
        v.run(L, new Float32Array(v.N));
        out.push(...L);
      }
      return out;
    },
    a = play(0, false),
    b = play(0.08 * rate, true),
    from = Math.ceil(0.09 * rate);
  let apart = 0,
    top = 0,
    before = 0;
  for (let i = 0; i < a.length; i++)
    if (i >= from) {
      apart = Math.max(apart, Math.abs(a[i] - b[i]));
      top = Math.max(top, Math.abs(a[i]));
    } else if (i < 0.08 * rate) before = Math.max(before, Math.abs(b[i]));
  is(
    "tones that come late swing as if they had been there",
    top > 0.1 && apart < 1e-6 * top && !before,
    { apart, top }
  );
  // no second blow: it swells, and never stands above what rings
  const m = (x, i, n) => Math.max(...x.slice(i, i + n).map(Math.abs)),
    i = Math.ceil(0.08 * rate);
  is(
    "and come without a blow of their own",
    m(b, i, 480) <= m(a, i, 480) * 1.001,
    [m(b, i, 480), m(a, i, 480)]
  );
}
console.log(wrong ? `${wrong} wrong` : "all right");
process.exit(wrong ? 1 : 0);
