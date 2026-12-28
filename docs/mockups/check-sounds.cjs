// The sounds on the pages: they come from the right thing, at the right pitch, and change nothing.
//   node docs/mockups/check-sounds.cjs http://localhost:8766/ [engines|pages|same|builder|all|levels|examples]
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/";
const only = process.argv[3],
  part = (n) => !only || only === n;
let right = 0,
  wrong = 0;
const is = (name, ok, seen = "") => {
  ok ? right++ : wrong++;
  console.log(ok ? "ok " : "BAD", name, JSON.stringify(seen));
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** taps what goes to the speaker; with `clock`, pictures come when asked and time stands still between */
const tap = (clock) => {
  const old = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...r) {
    if (to instanceof AudioDestinationNode) {
      const m = (window.meter = this.context.createAnalyser());
      m.fftSize = 32768;
      m.smoothingTimeConstant = 0;
      old.call(this, m);
      return old.call(m, to);
    }
    return old.call(this, to, ...r);
  };
  window.loud = () => {
    const a = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(a);
    return Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
  };
  /** the strongest tone between two pitches, Hz */
  window.tone = (lo, hi) => {
    const a = new Float32Array(meter.frequencyBinCount),
      d = meter.context.sampleRate / meter.fftSize;
    meter.getFloatFrequencyData(a);
    let k = Math.ceil(lo / d);
    for (let i = k; i < hi / d; i++) if (a[i] > a[k]) k = i;
    return k * d;
  };
  window.turnOn = () => labSound.shadowRoot.querySelector("#on").click();
  if (!clock) return;
  let now = 1000,
    due = [],
    id = 0;
  performance.now = () => now;
  window.requestAnimationFrame = (f) => (due.push(f), ++id);
  window.go = (n) => {
    for (let i = 0; i < n; i++) {
      now += 16; // whole, so that every run has the same steps
      const l = due;
      due = [];
      for (const f of l) f(now);
    }
  };
};
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  const page = async (url, clock = false) => {
    const p = await b.newPage();
    p.on("pageerror", (e) => is("page error " + e.message, false));
    await p.evaluateOnNewDocument(tap, clock);
    await p.goto(base + url, { waitUntil: "domcontentloaded" });
    await p.waitForFunction(() => window.LabSound && window.labSound);
    return p;
  };
  const ready = (p) =>
    p.waitForFunction(
      () => typeof Sounds !== "undefined" && typeof P !== "undefined" && P
    );

  // ---------------------------------------------------------------- the engines: pitch against speed
  for (const [url, name] of !part("engines")
    ? []
    : [
        ["engine-3d/", "petrol"],
        ["engine-3d/electric.html", "electric"],
      ]) {
    // the page itself stands still: it is given an engine at a speed that is known
    const p = await page(url, true);
    await p.waitForFunction(() => typeof Show !== "undefined" && Show.all);
    const r = await p.evaluate(async (petrol) => {
      turnOn();
      await new Promise((r) => setTimeout(r, 200));
      const E = petrol ? Motor.make() : Coils.make(),
        out = [];
      for (const turns of [1200, 3000, 5400]) {
        Object.assign(E, { w: (turns * 2 * Math.PI) / 60, v: 5, torque: 100 });
        for (let i = 0; i < 90; i++) {
          LabSound.drive(E, true, !petrol, -1);
          await new Promise((r) => setTimeout(r, 14));
        }
        const f = petrol ? turns / 30 : (turns / 60) * 20,
          v = LabSound.state.voices.find((v) => v.kind === (petrol ? "exhaust" : "mesh")); // prettier-ignore
        out.push([f, v?.f]);
      }
      const before = LabSound.state.calls;
      for (let i = 0; i < 600; i++) LabSound.drive(E, true, !petrol, -1);
      return { out, loud: loud(), calls: LabSound.state.calls - before, error: LabSound.state.error }; // prettier-ignore
    }, name === "petrol");
    is(`${name}: sounds`, !r.error && r.loud > 0.003, [r.error, r.loud]);
    is(`${name}: ${name === "petrol" ? "two bangs a turn" : "20 teeth a turn"} at 1200, 3000 and 5400 turns`, r.out.every(([f, g]) => Math.abs(g / f - 1) < 0.005), r.out); // prettier-ignore
    is(`${name}: 600 pictures at one speed give the sound card nothing to do`, r.calls <= 5, r.calls); // prettier-ignore
    await p.close();
  }
  // ---------------------------------------------------------------- the workshop
  for (const d of !part("pages")
    ? []
    : ["engine", "cart", "walker", "planets"]) {
    const p = await page(`workshop-3d/?demo=${d}`);
    await wait(500);
    await p.evaluate(() => turnOn());
    await p.click("#run");
    let most = 0,
      s;
    // in slow motion the first bang takes a while, longer on a busy computer
    for (let i = 0; i < 12 || (i < 60 && !s.error && most <= 1e-4); i++) {
      await wait(250);
      s = await p.evaluate(() => ({ ...LabSound.state, loud: loud() }));
      most = Math.max(most, s.loud);
    }
    is(`workshop, ${d}`, !s.error && most > 1e-4, [s.error, most, s.voices.map((v) => [v.key, +v.f?.toFixed(1)])]); // prettier-ignore
    await p.close();
  }
  if (part("pages")) {
    const p = await page("equations-world/");
    await p.evaluate(async () => {
      turnOn();
      await new Promise((r) => setTimeout(r, 300));
      $("reset").click();
    });
    let most = 0,
      e;
    for (let i = 0; i < 16; i++) {
      await wait(200);
      const s = await p.evaluate(() => (typeof playing !== "undefined" && !playing && $("play")?.click(), { e: LabSound.state.error, l: loud() })); // prettier-ignore
      most = Math.max(most, s.l);
      e = s.e;
    }
    is("the world of equations knocks", !e && most > 1e-4, [e, most]);
    await p.close();
  }
  // ---------------------------------------------------------------- the builder
  if (part("same")) {
    const p = await page("mechanics-builder/", true);
    await ready(p);
    const run = (on) =>
      p.evaluate((on) => {
        const out = {};
        for (const name of Object.keys(PRESETS)
          .filter((n) =>
            /elastic|spring|cart|bounc|pendul|friction|heap|collid|gear/i.test(
              n
            )
          )
          .slice(0, 14)) {
          // prettier-ignore
          loadPreset(name);
          speed = 1;
          playing = true;
          if (parts.some((x) => tanks.has(x.id))) continue;
          go(150);
          // the numbers themselves, every bit
          out[name] = [t, ...q, ...w].map((x) => x.toString()).join();
        }
        return { out, state: LabSound.state };
      }, on);
    const quiet = await run();
    const again = await run();
    await p.evaluate(() => turnOn());
    await wait(200);
    const loud = await run();
    let same = 0;
    for (const k in quiet.out) {
      const steady = quiet.out[k] === again.out[k];
      if (steady) same++;
      is(`${k}: the same digits with sound`, !steady || loud.out[k] === quiet.out[k], steady ? "" : "differs by itself"); // prettier-ignore
    }
    is("runs that can be compared", same >= 8, same);
    is("no error in the sounds", !loud.state.error, loud.state.error);
    await p.close();
  }
  if (part("builder")) {
    const p = await page("mechanics-builder/");
    await ready(p);
    await p.evaluate(() => turnOn());
    await p.waitForFunction(() => LabSound.active);
    await wait(700); // and the recordings are there
    const sheet = (f) => p.evaluate(`(async()=>{clearAll();rebuild();view=[-5,5,-2,4];const wait=(ms)=>new Promise(r=>setTimeout(r,ms)),peak=async(ms)=>{let m=0;for(let e=performance.now()+ms;performance.now()<e;){m=Math.max(m,loud());await wait(20)}return m};return (${f})(wait,peak)})()`); // prettier-ignore
    const drop = `(mat, x = 0, y = 2) => { const c = addPart("ball", { mat, props: { R: 0.15 } }); weigh(c); state[c.id + ":x"] = { q: x, w: 0 }; state[c.id + ":y"] = { q: y, w: 0 }; return c; }`; // prettier-ignore
    const tones = await sheet(`async (wait) => {
      const drop = ${drop}, out = {}, old = LabSound.knock;
      for (const mat of ["steel", "glass", "oak", "rubber"]) {
        clearAll(); addPart("ground", { props: { y: 0 } });
        const c = drop(mat, 0, 1.2); rebuild(); playing = true; let h = null;
        const see = Acoustics.hit; Acoustics.hit = (o) => { const r = see(o); if (Math.abs(o.v - 0.8) > 1e-9 && o.one.key === mat) h ??= { v: o.v, f: r.ring[0]?.f, die: r.ring[0]?.die, tau: r.tau, name: Acoustics.word(o.one) }; return r; };
        await wait(1100); Acoustics.hit = see; out[mat] = h;
      }
      return out;
    }`);
    is("a ball of each stuff says what it is", tones.steel?.name === "Carbon steel" && tones.glass && tones.oak && tones.rubber && tones.rubber.tau > 5 * tones.steel.tau && tones.oak.die < tones.steel.die && tones.steel.die < 0.1, tones); // prettier-ignore
    is("it comes down at √(2gh)", Math.abs(tones.steel?.v / Math.sqrt(2 * 9.81 * 1.05) - 1) < 0.02, tones.steel?.v); // prettier-ignore
    // where a thing is struck is heard, and what else fell before is not
    const where = await sheet(`async (wait) => {
      const drop = ${drop}, old = LabSound.contact, out = {}; let log = [];
      LabSound.contact = (key, o, ...more) => { log.push(o); return old(key, o, ...more); };
      const on = async (x, before) => {
        clearAll(); addPart("ground", { props: { y: 0 } });
        const c = addPart("cart", { props: { w: 2 } }); weigh(c); state[c.id + ":x"] = { q: 0, w: 0 };
        if (before) drop("oak", 3.5, 0.5);
        drop("steel", x, 2.2); rebuild(); playing = true; log = []; await wait(900);
        const h = log.find((o) => o.form.kind !== "ball" && o.other.key === "steel");
        return h && { spot: h.spot, face: h.face, spread: h.spread, rest: h.rest, all: log.length };
      };
      out.middle = await on(0); out.end = await on(0.9); out.again = await on(0, true);
      clearAll(); addComp("rfloor", 0, 0); log = []; addComp("crate", 0, 1.5); rebuild(); playing = true; await wait(1300);
      out.crate = log.map((h) => ({ spot: h.spot, face: h.face, rest: +h.rest.toFixed(2), v: +h.v.toFixed(1), one: h.one.key })).slice(0, 3); out.n = log.length;
      // the same as it slides: its own corner, not a place on the sheet
      clearAll(); addComp("rfloor", 0, 0); log = []; addComp("crate", -1, 0.6); rebuild(); playing = true; await wait(60);
      const B = Robots.world.trees[0]?.bodies[0], at = []; const kept = Acoustics.spotAt; Acoustics.spotAt = (f, l) => { at.push(l.map((x) => x === undefined ? null : +x.toFixed(2))); return kept(f, l); };
      const T = B?.tree; if (T) T.v[0] = 1.5; await wait(900); Acoustics.spotAt = kept; out.slid = { x: B && +(B.X + 1).toFixed(2), at: at.slice(0, 2) };
      LabSound.contact = old; out.error = LabSound.state.error; return out;
    }`);
    is("a cart is struck where the ball falls, whatever fell before", where.middle && where.end && where.middle.spot !== where.end.spot && where.again?.spot === where.middle.spot && where.middle.rest === 1 && where.middle.spread === 0, where); // prettier-ignore
    is("a loose box is heard as it lands, on its corner, and only then", where.crate?.[0]?.spot === 3 && where.crate[0].face === 1 && Math.abs(where.crate[0].v - Math.sqrt(2 * 9.81 * 1.35)) < 0.2 && where.crate[0].rest > 0.1 && where.crate[0].rest < 0.9 && where.n < 12 && !where.error && where.slid.x > 0.3 && where.slid.at.length === 2 && where.slid.at.every(([x, y]) => Math.abs(Math.abs(x) - 1) < 0.1 && y < -0.9 && y > -1.2), where); // prettier-ignore
    // a stone into a tub: the splash is of that ball, that liquid and that air
    const pond = await sheet(`async (wait, peak) => {
      const drop = ${drop}, out = [], old = LabSound.splash; let got = null;
      LabSound.splash = (key, o, way) => { const did = old(key, o, way); if (!o.out) got ??= { did, v: o.v, d: o.d, M: o.M, rho: o.liquid?.rho, eta: o.liquid?.eta, P: o.liquid?.P, deep: o.deep }; return did; };
      for (const liquid of ["tap", "glycerol"]) {
        clearAll(); got = null; ckt.comps.push({ id: "t" + liquid, type: "tub", x: 0, y: 0, turn: 0, props: { w: 4, h: 3, full: 60, deep: 50, liquid } });
        drop("granite", 0, 3); rebuild(); playing = true; const loud = await peak(1500); out.push({ ...got, loud, full: 0.6 * 3 * ckt.u });
      }
      LabSound.splash = old; return out;
    }`);
    is("a ball into a tub of water, then of glycerol: heard, and each as what it is", pond.every((o) => o.did && o.loud > 1e-3 && o.v > 1 && Math.abs(o.d - 0.3) < 1e-9 && o.deep >= 0.999 * o.full && o.deep < 1.3 * o.full && Math.abs(o.P - 101325) < 2000) && Math.abs(pond[0].rho - 998) < 2 && Math.abs(pond[1].rho - 1261) < 2 && pond[1].eta > 1, pond); // prettier-ignore
    // a chamber with a motor beside it: what is inside is held back, what is outside is not
    const box = await sheet(`async (wait) => {
      const c = { id: "vac1", type: "vacuum", x: -2, y: 1, turn: 0, props: {} };
      ckt.comps.push(c); ckt.changed?.(); rebuild(); await wait(300);
      const W = Vacuum.walls()[0]; playing = true; await wait(300);
      await wait(100); const inn = Sounds.way(W.x0 + W.W / 2, W.y0 + W.H / 2), out = Sounds.way(W.x0 + W.W + 1, W.y0);
      return { inn: inn.gain, dull: inn.dull, out: out.gain, wall: out.dull === Infinity || out.dull === null };
    }`);
    is("inside the pumped box almost nothing, outside all", box.inn < 1e-3 && box.dull < 50 && box.out > 0.5 && box.wall, box); // prettier-ignore
    const air = await sheet(`async (wait, peak) => {
      const drop = ${drop}, run = async () => { clearAll(); addPart("ground", { props: { y: 0 } }); drop("steel", 0, 0.6); rebuild(); playing = true; return peak(1100); };
      const with1 = await run(); const press0 = Room.press; Room.press = () => 0; await wait(900);
      const none = await run(); Room.press = press0; await wait(500);
      const back = await run(); playing = false; await wait(900);
      const paused = await peak(300);
      return { with1, none, back, paused, voices: LabSound.state.voices.length, ringing: LabSound.state.ringing, error: LabSound.state.error };
    }`);
    is("a drop is heard in air, not on the Moon", air.with1 > 1e-3 && air.none < air.with1 / 200 && air.back > 1e-3, air); // prettier-ignore
    is("paused, all is silent", air.paused < 1e-4 && !air.voices && !air.ringing && !air.error, air); // prettier-ignore
    await p.close();
  }
  if (part("all")) {
    // every material and every part is heard as itself when it is put down
    const p = await page("mechanics-builder/");
    await ready(p);
    await p.evaluate(() => turnOn());
    await wait(400);
    const r = await p.evaluate(async () => {
      clearAll();
      clearCircuit();
      playing = false;
      await new Promise((r) => setTimeout(r, 100));
      // the thread that finds the tones has started when it has found some
      await new Promise((r) => {
        const { Al } = STUFF;
        if (Acoustics.ready({ kind: "ball", size: [1, 1, 1] }, Acoustics.stuff(Al, "Al"), r)) r(); // prettier-ignore
      });
      const mute = [],
        said = new Map(),
        strike = Acoustics.hit;
      let n = 0,
        got;
      let now;
      // each sound counts for its own material only, however late it comes
      Acoustics.hit = (o) => {
        const h = strike(o);
        if (o.one.key === now) got = h;
        return h;
      };
      // the first tap on a new shape is heard when its tones are found, in another thread
      const told = async (before) => {
        const end = performance.now() + 1500;
        while (
          (LabSound.state.calls === before ||
            (now && !got && !Sounds.stuffOf(c).soft)) &&
          performance.now() < end
        )
          await new Promise((r) => setTimeout(r, 4));
      };
      const c = addPart("ball", { mat: "steel", props: { R: 0.15 } });
      for (const k of Object.keys(STUFF)) {
        c.mat = now = k;
        got = null;
        const before = LabSound.state.calls;
        Sounds.hear(c.id);
        await told(before);
        n++;
        if (LabSound.state.calls === before || (!got && !Sounds.stuffOf(c).soft)) mute.push(k); // prettier-ignore
        const key = got ? [got.tau, got.p, got.grit, ...got.ring.flatMap((r) => [r.f, r.die])].map((x) => x.toPrecision(4)).join() : null; // prettier-ignore
        if (key) said.set(key, [...(said.get(key) ?? []), k]);
        await new Promise((r) => setTimeout(r, 70));
      }
      Acoustics.hit = strike;
      now = null;
      const twins = [...said.values()].filter((l) => l.length > 1),
        parts_ = [];
      let m = 0;
      for (const k of Object.keys(Circuit.PARTS)) {
        if (Circuit.PARTS[k].group === undefined) continue;
        let id;
        try {
          id = addComp(k, 0, 0).id;
        } catch {
          continue; // what is only put down by its own tool
        }
        const before = LabSound.state.calls;
        Sounds.hear(id);
        await told(before);
        m++;
        if (LabSound.state.calls === before) parts_.push(k);
        ckt.comps = ckt.comps.filter((x) => x.id !== id);
        await new Promise((r) => setTimeout(r, 60));
      }
      return { mute, twins, n, m, parts_, error: LabSound.state.error };
    });
    is(
      `each of ${r.n} materials is heard`,
      r.n > 160 && !r.mute.length,
      r.mute
    );
    // glass and tempered glass are as stiff, as heavy and as lossy as each other
    is("no two solids sound the same but glass and tempered glass", JSON.stringify(r.twins) === '[["glass","tempered"]]', r.twins); // prettier-ignore
    is(`each of ${r.m} parts of circuits, water, light and robots is heard`, r.m > 100 && !r.parts_.length && !r.error, [r.parts_, r.error]); // prettier-ignore
    await p.close();
  }
  if (part("levels")) {
    // every example of every other scale, for a moment: nothing breaks, and each has something to say
    const p = await page("scale-levels/index.html?level=space&build=1");
    await wait(2500);
    await p.evaluate(() => LabSound && document.querySelector("#labSound").shadowRoot.querySelector("#on").click()); // prettier-ignore
    await wait(300);
    const r = await p.evaluate(async () => {
      const mute = [], heard = {}, lab = LabSound, was = lab.strike; // prettier-ignore
      let n = 0, struck = 0; // prettier-ignore
      lab.strike = (...a) => (struck++, was(...a));
      for (const key of [
        "space",
        "beam",
        "cells",
        "cold",
        "molecules",
        "chem",
        "atom",
        "bond",
        "nucleus",
        "quark",
      ]) {
        // prettier-ignore
        const B = SB[key], L = LEVELS.find((l) => l.key === key) ?? { key }; // prettier-ignore
        heard[key] = 0;
        for (let i = 0; i < Math.min(5, B.presets.length); i++) {
          struck = 0;
          let going = 0;
          try {
            const x = B.presets[i];
            B.clear();
            (x[1] ?? x.make ?? x.run)?.call?.(B);
          } catch {
            continue;
          }
          n++;
          for (let k = 0; k < 14; k++) {
            B.step(1 / 60);
            SB.sounds.frame(L, B, false, 1 / 60);
            going = Math.max(going, lab.state.voices.length);
            await new Promise((r) => setTimeout(r, 6));
          }
          if (lab.state.error) return { error: [key, i, lab.state.error] };
          heard[key] += struck + going;
        }
        if (!heard[key]) mute.push(key);
      }
      return { n, mute, heard };
    });
    is(`${r.n} examples of ten other levels run with sound`, !r.error && r.n >= 40, r.error ?? r.n); // prettier-ignore
    is("each of those levels is heard", !r.mute?.length, r.heard);
    await p.close();
  }
  if (part("examples")) {
    // every example, for a moment
    const p = await page("mechanics-builder/");
    await ready(p);
    await p.evaluate(() => turnOn());
    const all = await p.evaluate(async () => {
      const bad = [],
        mute = [];
      for (const n of Object.keys(PRESETS)) {
        loadPreset(n);
        playing = true;
        let m = 0;
        for (let i = 0; i < 9; i++) {
          await new Promise((r) => setTimeout(r, 70));
          m = Math.max(m, LabSound.state.voices.length + LabSound.state.ringing); // prettier-ignore
        }
        if (LabSound.state.error) return [[n, LabSound.state.error], mute];
        if (!m) mute.push(n);
      }
      return [bad, mute, Object.keys(PRESETS).length];
    });
    is("every example runs with sound", !all[0].length, all[0]);
    console.log("   silent in their first 0.6 s:", all[1].length, "of", all[2], all[1].join("; ")); // prettier-ignore
    await p.close();
  }
  await b.close();
  console.log(`${right} right, ${wrong} wrong`);
  process.exit(wrong ? 1 : 0);
})();
