/*
 * The sound of the simulations. It only listens: nothing here is written to a simulation, no sound
 * file is loaded and nothing is sent anywhere. What a thing sounds like is worked out in
 * acoustics-core.js; here it is played, and the pages without much to say are read.
 *
 * Off until its button is pressed. Begun by GPT (2026-12-25), then put on the simulations' own numbers.
 * Machines are heard at the speed at which they are seen; the ring of a struck part keeps its pitch.
 */
const LabSound = (() => {
  const A = Acoustics,
    MOST = 18, // sounds that go on at once: the loudest are kept
    HITS = 20;
  const clamp = (v, a = 0, b = 1) =>
    Math.max(a, Math.min(b, Number.isFinite(v) ? v : 0));
  let ctx,
    bus,
    noise,
    pulse,
    on = false,
    live = false,
    timer,
    scene,
    kept = {},
    error = null,
    calls = 0,
    lastAt = -1;
  const voices = new Map(), // what goes on
    wanted = new Map(), // what should, by this frame
    struck = new Set(), // what rings
    marks = new Map();

  // ---------------------------------------------------------------- the button
  const host = document.createElement("div"),
    root = host.attachShadow({ mode: "open" });
  host.id = "labSound";
  host.style.cssText =
    "position:fixed;bottom:calc(var(--dock,0px) + var(--sound-up,10px));right:12px;z-index:60";
  root.innerHTML = `<style>
    section{display:flex;align-items:center;gap:6px;background:#fffffff2;color:#2d3748;border:1px solid #cbd5e0;border-radius:18px;padding:2px 8px;font:12px system-ui}
    :host([dark]) section,:host([dark]) output{background:#1b2430f2;color:#e2e8f0;border-color:#3b4a5c}
    button{font:inherit;border:0;color:inherit;background:none;cursor:pointer;padding:5px 3px}
    button[aria-pressed=true]{color:#0f766e;font-weight:600}:host([dark]) button[aria-pressed=true]{color:#5eead4}
    button:focus-visible,input:focus-visible{outline:2px solid #3182ce;border-radius:6px}
    input{width:72px;accent-color:#0f766e}
    output{position:absolute;bottom:38px;right:0;background:#fffffff2;border:1px solid #cbd5e0;border-radius:8px;padding:4px 9px;white-space:nowrap;pointer-events:none}
    output:empty,[hidden]{display:none}
    </style><section><button id="on" aria-pressed="false">Sound off</button><input hidden type="range" aria-label="Volume" min="0" max="100" value="45"><button id="cc" hidden aria-pressed="false" title="Say in words what is heard">Captions</button></section><output></output>`;
  const [toggle, cc] = root.querySelectorAll("button"),
    slider = root.querySelector("input"),
    caption = root.querySelector("output"),
    /** the page's own light or dark, by its ink */
    shade = () => {
      const c = getComputedStyle(document.body).color.match(/[\d.]+/g);
      host.toggleAttribute("dark", !!c && +c[0] + +c[1] + +c[2] > 380);
    },
    mount = () => {
      document.body.append(host);
      shade();
      for (const e of [document.documentElement, document.body])
        new MutationObserver(shade).observe(e, { attributes: true });
    };
  if (document.body) mount();
  else addEventListener("DOMContentLoaded", mount);
  host.addEventListener("keydown", (e) => e.stopPropagation()); // Space is Play on the pages
  host.addEventListener("pointerenter", shade);

  function init() {
    ctx = new AudioContext();
    // one bang of an exhaust: a steep front and a tail
    const real = new Float32Array(49),
      imag = real.slice();
    for (let i = 1; i < real.length; i++) {
      real[i] = 1 / (1 + 0.043 * i * i);
      imag[i] = 0.21 * i * real[i];
    }
    pulse = ctx.createPeriodicWave(real, imag);
    bus = ctx.createGain();
    bus.gain.value = 0;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    bus.connect(limit).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const x = noise.getChannelData(0);
    let seed = 42; // its own numbers: the simulations' dice are left alone
    for (let i = 0; i < x.length; i++) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      x[i] = seed / 2147483648 - 1;
    }
  }
  const aim = (param, v, soft) => {
    calls++;
    param.setTargetAtTime(v, ctx.currentTime, soft);
  };
  const volume = () =>
    bus &&
    aim(
      bus.gain,
      on && live && !document.hidden ? (slider.value / 100) ** 1.35 * 2 : 0,
      0.015
    );
  slider.oninput = volume;
  cc.onclick = () => {
    cc.setAttribute("aria-pressed", cc.getAttribute("aria-pressed") !== "true");
    caption.textContent = "";
  };
  toggle.onclick = async () => {
    try {
      if (!ctx) init();
      if (!on) await ctx.resume();
      on = !on;
      shade();
      toggle.textContent = on ? "Sound on" : "Sound off";
      toggle.setAttribute("aria-pressed", on);
      slider.hidden = cc.hidden = !on;
      if (!on) silence();
    } catch (e) {
      toggle.textContent = "No sound here";
      console.warn(e);
    }
  };
  function silence() {
    if (!ctx) return;
    live = false;
    volume();
    kept = {};
    caption.textContent = "";
    for (const v of voices.values()) v.src.stop(ctx.currentTime + 0.08);
    // also what has been struck and is still on its way
    for (const s of struck) s.stop(ctx.currentTime + 0.08);
    voices.clear();
    wanted.clear();
    marks.clear();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) silence();
  });
  addEventListener("pagehide", silence);
  function say(s) {
    if (cc.getAttribute("aria-pressed") !== "true") return;
    if (caption.textContent !== s) caption.textContent = s;
    clearTimeout(timer);
    timer = setTimeout(() => (caption.textContent = ""), 700);
  }

  // ---------------------------------------------------------------- what is played
  function node(shape, pan, dull = Infinity) {
    const hiss = shape === "noise",
      src = hiss ? ctx.createBufferSource() : ctx.createOscillator(),
      g = ctx.createGain(),
      p = ctx.createStereoPanner();
    let freq,
      out = src;
    if (hiss) {
      src.buffer = noise;
      src.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 0.85;
      out = src.connect(band);
      freq = band.frequency;
    } else {
      if (shape === "pulse") src.setPeriodicWave(pulse);
      else src.type = shape;
      freq = src.frequency;
    }
    if (dull !== Infinity) {
      const wall = ctx.createBiquadFilter();
      wall.type = "lowpass";
      wall.Q.value = 0;
      wall.frequency.value = clamp(dull, 10, 20000);
      out = out.connect(wall);
    }
    p.pan.value = clamp(pan, -1, 1);
    g.gain.value = 0;
    out.connect(g).connect(p).connect(bus);
    return { src, g, p, freq };
  }
  const HERE = { gain: 1, pan: 0, shift: 1, late: 0, dull: Infinity };
  /** something that goes on: key tells it from all others, `name` is what the caption says */
  function voice(key, name, f, amp, shape = "sine", way = HERE) {
    f *= way.shift;
    amp *= way.gain;
    // what a wall holds back is taken off here for one tone, and by a filter for a hiss
    if (shape === "sine" || shape === "triangle") amp *= A.through(f, way.dull);
    if (!(amp > 3e-4 && f > 15 && f < 14000)) return;
    const old = wanted.get(key);
    if (!old || amp > old.amp)
      wanted.set(key, { name, f, amp, shape, pan: way.pan, dull: way.dull });
  }
  function mix() {
    const list = [...wanted].sort((a, b) => b[1].amp - a[1].amp).slice(0, MOST),
      keep = new Set(list.map(([k]) => k));
    for (const [k, v] of voices)
      if (!keep.has(k)) {
        aim(v.g.gain, 0, 0.025);
        v.src.stop(ctx.currentTime + 0.16);
        voices.delete(k);
      }
    for (const [k, v] of list) {
      let n = voices.get(k);
      if (!n) {
        n = node(v.shape, v.pan, v.dull);
        n.freq.value = v.f;
        n.f = v.f;
        n.src.start();
        voices.set(k, n);
      }
      const amp = clamp(v.amp, 0, 0.27),
        pan = clamp(v.pan, -1, 1);
      // a change nobody can hear is no work for the sound card: 1/20 of a semitone, 0.2 dB
      if (Math.abs(v.f - n.f) > 0.003 * n.f) {
        aim(n.freq, v.f, 0.023);
        n.f = v.f;
      }
      if (!(Math.abs(amp - n.a) <= 0.02 * n.a)) {
        aim(n.g.gain, amp, 0.03);
        n.a = amp;
      }
      if (!(Math.abs(pan - n.pan) <= 0.02)) {
        aim(n.p.pan, pan, 0.04);
        n.pan = pan;
      }
    }
    if (list.length && ctx.currentTime - lastAt > 0.45) say(list[0][1].name);
  }
  /** a sound with an end: parts = [{f, amp, die, shape}] */
  function strike(key, name, loud, parts, way = HERE) {
    loud *= way.gain;
    if (!on || !live || !(loud > 2e-3)) return false;
    const now = ctx.currentTime;
    // the same two things again so soon are one sound, unless it is much louder
    const old = marks.get(key);
    if (old && now - old.at < 0.04 && loud < 1.5 * old.loud) return false;
    if (struck.size >= 3 * HITS) return false;
    if (marks.size > 400) marks.clear();
    marks.set(key, { at: now, loud });
    const t = now + clamp(way.late, 0, 8);
    lastAt = now;
    say(name);
    for (const { f, amp, die, shape = "sine" } of parts) {
      const at = f * way.shift,
        a =
          loud * amp * (shape === "noise" ? 1 : A.through(at, way.dull)) * 0.5;
      if (!(a > 4e-4 && at > 15 && at < 18000)) continue;
      const n = node(shape, way.pan, way.dull),
        long = Math.min(4, die * Math.log(a / 1e-4));
      n.freq.value = at;
      n.g.gain.setValueAtTime(0, t);
      n.g.gain.linearRampToValueAtTime(a, t + Math.min(0.002, die / 3));
      n.g.gain.exponentialRampToValueAtTime(1e-4, t + 0.002 + long);
      n.src.start(t);
      n.src.stop(t + long + 0.01);
      struck.add(n.src);
      n.src.onended = () => struck.delete(n.src);
    }
    return true;
  }
  /** a hit between two bodies, as acoustics-core.js finds it */
  function knock(key, h, way, name) {
    const loud = A.level(h.energy),
      sum = h.ring.reduce((s, r) => s + r.amp, 0) || 1;
    return strike(
      key,
      name,
      loud,
      [
        ...h.ring.map((r) => ({ f: r.f, die: r.die, amp: (0.9 * r.amp) / Math.max(1, sum) })), // prettier-ignore
        { f: h.thump.f, die: h.thump.die, amp: 1.1, shape: "noise" },
        { f: Math.min(160, h.thump.f), die: 0.03, amp: 0.5 },
      ],
      way
    );
  }
  const SOUND = {
    Snap: [
      { f: 1900, amp: 0.6, die: 0.012, shape: "noise" },
      { f: 860, amp: 0.4, die: 0.02 },
    ],
    Switch: [
      { f: 2600, amp: 0.8, die: 0.006, shape: "noise" },
      { f: 1380, amp: 0.3, die: 0.012 },
    ],
    Spark: [{ f: 5200, amp: 1.6, die: 0.018, shape: "noise" }],
    Crack: [
      { f: 3400, amp: 1.5, die: 0.012, shape: "noise" },
      { f: 900, amp: 0.8, die: 0.03, shape: "noise" },
    ],
  };
  /** one bang of a cylinder, for an engine so slow that each is heard alone */
  const BANG = [
    { f: 90, amp: 1.2, die: 0.05, shape: "noise" },
    { f: 62, amp: 0.8, die: 0.06 },
  ];

  /** every page's frame comes through here; read(kept) says what is heard now */
  function update(id, playing, read) {
    if (!on || document.hidden) return;
    try {
      if (!playing) {
        if (live) silence();
        return;
      }
      if (id !== scene) {
        silence();
        scene = id;
      }
      if (!live) {
        live = true;
        volume();
      }
      wanted.clear();
      read(kept);
      mix();
    } catch (e) {
      silence();
      if (!error) console.warn("Sound", e);
      error ??= e.message;
    }
  }

  // ---------------------------------------------------------------- engines
  /**
   * cylinders at w rad/s: `load` 0 to 1 is how hard the gas still pushes when the exhaust opens;
   * `cycles`: how many bangs its crank's angle has come through, for those heard one by one
   */
  function engine(p, key, w, cylinders, load, cycles, way = HERE) {
    const f = A.firing(w, cylinders),
      a = 0.25 + 0.75 * clamp(load);
    if (f > 18) {
      voice(key + "x", "Exhaust", f, 0.2 * a, "pulse", way);
      voice(key + "i", "Intake", 180 + 2 * f, 0.1 * a, "noise", way);
    } else if (
      p[key] !== undefined &&
      Math.floor(cycles) !== Math.floor(p[key])
    )
      strike(key, "One cylinder fires", 0.6 * a, BANG, way);
    p[key] = cycles;
    // the valves: one closes in and one out for each bang
    voice(key + "v", "Valves", 2 * f, clamp(f / 60) * 0.03, "triangle", way);
  }
  /** a motor with p pairs of poles, Q teeth, and how hard it pulls, 0 to 1 */
  function motor(key, w, pairs, Q, load, way = HERE) {
    const m = A.motor(w, pairs, Q),
      n = Math.abs(w) / (2 * Math.PI),
      a = clamp(n / 8) * (0.3 + 0.7 * clamp(load));
    voice(key + "f", "Motor", m.field, 0.07 * a, "triangle", way);
    voice(key + "c", "Motor", m.cogs, 0.035 * a, "sine", way);
    voice(key + "b", "Bearings", 300 + 8 * n, 0.02 * clamp(n / 30), "noise", way); // prettier-ignore
  }
  /** teeth that meet: z on a wheel at w */
  const mesh = (key, w, z, load = 0.5, way = HERE) => {
    const f = (z * Math.abs(w)) / (2 * Math.PI);
    voice(key + "g", "Gears", f, 0.05 * (0.3 + 0.7 * clamp(load)), "triangle", way); // prettier-ignore
    voice(key + "h", "Gears", 2 * f, 0.02, "sine", way);
  };

  // ---------------------------------------------------------------- the pages with little to say
  const say3 = {
    /** the 3D workshop: its engine, motors, gears, and what it knocks on the floor */
    workshop(W, doc, playing, rate = 1) {
      update(W, playing && !!W, (p) => {
        for (const j of doc.joints) {
          if (j.off) continue;
          if (j.gas) {
            const r = W.read(j.gas.crank),
              d = W.drives.find((d) => d.id === j.id && d.kind === "gas"),
              P = d ? (W.gas(d).p ?? 0) : 0;
            // the highest pressure of late says how hard it works
            p.top = Math.max((p.top ?? 0) * 0.99, P);
            engine(p, "e" + j.id, r.v * rate, 1, p.top / 3e6, r.x / (4 * Math.PI)); // prettier-ignore
          }
          if (j.motor) motor("m" + j.id, W.read(j.id).v * rate, 2, 12, 0.6);
          if (j.kind === "gears") {
            // each wheel's own speed against the arm that holds it, and its own teeth
            const wheel = doc.parts.find((x) => x.id === j.a),
              z = wheel?.names?.Z ?? 0,
              all = (p.turning = W.turning()),
              own = all[W.bodyOf(j.a)] ?? [0, 0, 0],
              arm = (j.c != null && all[W.bodyOf(j.c)]) || [0, 0, 0],
              n = j.n ?? [0, 0, 1];
            if (z > 0)
              mesh("g" + j.id, rate * own.reduce((s, x, k) => s + (x - arm[k]) * n[k], 0), z); // prettier-ignore
          }
        }
        // what the floor took in this frame, J: a hit if it came at once, a scrape if it goes on
        const lost = W.books.knocked,
          d = lost - (p.lost ?? lost);
        p.lost = lost;
        if (d > 1e-6) {
          const m = W.bodies.reduce((s, b) => s + b.m, 0);
          if (!p.was)
            knock("floor", A.hit({ one: A.stuff("unsaid"), other: A.stuff("concrete"), mass: m, v: Math.sqrt((2 * d) / m), a: 0.03 }), HERE, "Step"); // prettier-ignore
          else voice("scrape", "Scraping", 900, 0.04 * clamp(60 * d) ** 0.25, "noise"); // prettier-ignore
        }
        p.was = d > 1e-6;
      });
    },
    /** the two engines and their cars; rate: how much slower than life the scene is */
    drive(E, playing, electric, stage, rate = 1) {
      update(stage >= 0 ? drive : E, playing, (p) => {
        if (stage >= 0) {
          if (p.stage !== undefined && p.stage !== stage)
            strike("snap", "A part goes on", 0.3, SOUND.Snap);
          p.stage = stage;
          return;
        }
        if (electric) {
          const pull = clamp(Math.abs(E.torque) / 200);
          motor("m", E.w * rate, 4, 12, pull);
          mesh("m", E.w * rate, Coils.GEAR[0], pull);
        } else {
          p.top = Math.max((p.top ?? 0) * 0.985, ...E.gas.map((g) => g.p));
          engine(p, "e", E.w * rate, 4, p.top / 6e6, E.th / Math.PI);
          if (E.gear)
            mesh("m", E.wg * rate, Motor.TEETH.input[0], E.clutch * 0.5);
        }
        const v = Math.abs(E.v) * rate;
        voice("tyres", "Tyres on the road", 500 + 12 * v, 0.12 * clamp(v / 30) ** 1.5, "noise"); // prettier-ignore
        const air = A.wind(v, 0.15);
        voice("air", "Wind", air.f, air.amp * 0.5, "noise");
      });
    },
    /** the world of equations: each blow with the speed it came at */
    world(W, playing, view = [0, 0, 5]) {
      W.heard = on ? blow : null;
      update(W, playing, () => {
        const [x, y, half] = view;
        for (const { b, v } of blows.splice(0)) {
          const mass = b.m > 0 ? b.m : 1,
            way = A.path(
              { x: b.p[0], y: b.p[1], vx: b.v[0], vy: b.v[1] },
              { x, y, far: half, half }
            ),
            oak = A.stuff("wood");
          knock(b, A.hit({ one: oak, other: oak, mass, v, a: b.reach || 0.2 }), way, "Knock"); // prettier-ignore
        }
      });
      if (!playing) blows.length = 0;
    },
  };
  const drive = {},
    blows = [],
    blow = (c, v) =>
      v > 0.05 && blows.length < 60 && blows.push({ b: c.a ?? c.b, v });
  return {
    ...say3,
    update,
    voice,
    strike,
    knock,
    engine,
    motor,
    mesh,
    SOUND,
    BANG,
    /** a click, for something done by hand while nothing runs */
    click() {
      if (!on || document.hidden) return;
      const idle = !live;
      if (idle) {
        live = true;
        volume();
      }
      strike("snap", "Joined", 0.35, SOUND.Snap);
      if (idle)
        setTimeout(() => {
          if (live && !voices.size) {
            live = false;
            volume();
          }
        }, 150);
    },
    get active() {
      return on && !document.hidden;
    },
    /** for the checks: what is heard now, and what it cost */
    get state() {
      return {
        voices: [...voices].map(([key, v]) => ({ key, f: v.f, a: v.a, pan: v.pan })), // prettier-ignore
        ringing: struck.size,
        calls,
        error,
        live,
      };
    },
    get context() {
      return ctx;
    },
  };
})();
window.LabSound = LabSound;
