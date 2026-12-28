/*
 * The sound of the simulations. It only listens: nothing here is written to a simulation and nothing is
 * sent anywhere. What a thing sounds like is worked out in acoustics-core.js, made into a wave by
 * acoustics-voices.js out of the recordings of acoustics-takes.js; here it is said what plays when,
 * and the pages without much to say are read.
 *
 * Off until its button is pressed. Begun by GPT (2026-12-25), then put on the simulations' own numbers.
 * Machines are heard at the speed at which they are seen; the ring of a struck part keeps its pitch.
 */
const LabSound = (() => {
  const A = Acoustics,
    MOST = 18; // sounds that go on at once: the loudest are kept
  const clamp = (v, a = 0, b = 1) =>
    Math.max(a, Math.min(b, Number.isFinite(v) ? v : 0));
  let ctx,
    bus,
    port,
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
    struck = [], // until when what was struck rings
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
    #vol{width:90px}label{display:grid;grid-template-columns:96px 100px;align-items:center;gap:8px;padding:2px 0}
    #mix{position:absolute;bottom:38px;right:0;background:#fffffff7;border:1px solid #cbd5e0;border-radius:10px;padding:8px 12px;box-shadow:0 6px 20px #0002}
    :host([dark]) #mix{background:#1b2430f7;border-color:#3b4a5c}#mix input{width:100px}#cc{padding:6px 0 2px}
    #more{padding:5px 2px 5px 6px}
    </style><section><button id="on" aria-pressed="false">Sound off</button><input id="vol" type="range" aria-label="Volume" title="Volume" min="0" max="100" value="40"><button id="more" aria-label="Volume of each kind of sound" aria-expanded="false" title="Volume of each kind">▴</button></section><div id="mix" hidden>${[
      ["hits", "Hits"],
      ["machines", "Machines"],
      ["flow", "Water and wind"],
      ["rubs", "Rubbing, rolling"],
      ["tones", "Hums and tones"],
    ]
      .map(
        ([k, name]) =>
          `<label>${name}<input type="range" data-kind="${k}" min="0" max="100" value="70"></label>`
      )
      .join(
        ""
      )}<button id="cc" aria-pressed="false">Captions</button></div><output></output>`;
  const toggle = root.getElementById("on"),
    cc = root.getElementById("cc"),
    more = root.getElementById("more"),
    mixer = root.getElementById("mix"),
    slider = root.getElementById("vol"),
    /** how loud each kind is to be, 1 as it comes */
    share = {},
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

  async function init() {
    // the thread that finds the tones of shapes is started, and has done one before the first is struck
    A.ready({ kind: "ball", size: [1, 1, 1] }, A.stuff("steel"));
    const c = new AudioContext(),
      // the generators run on the sound card's own thread; from a blob, so a folder will do
      code = `${LabVoices};registerProcessor("lab-voices",class extends AudioWorkletProcessor{constructor(){super();this.v=LabVoices(sampleRate);this.port.onmessage=(e)=>{for(const m of e.data)this.v.tell(m)}}process(_,[[l,r]]){this.v.run(l,r);return true}})`,
      url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    await c.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const n = new AudioWorkletNode(c, "lab-voices", { numberOfInputs: 0, outputChannelCount: [2] }); // prettier-ignore
    bus = c.createGain();
    bus.gain.value = 0;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -16;
    limit.knee.value = 14;
    limit.ratio.value = 4;
    limit.attack.value = 0.006;
    limit.release.value = 0.2;
    // a browser's limiter makes all louder by itself: that is taken back, so nothing is cut off
    const rest = c.createGain();
    rest.gain.value = 0.62;
    // the ear is keenest from 2 to 6 kHz, where bells, glass and latches are at their loudest: from as
    // near as a microphone they cut; as one hears them across a room they do not
    const ease = c.createBiquadFilter(),
      air = c.createBiquadFilter();
    ease.type = "peaking";
    ease.frequency.value = 3200;
    ease.Q.value = 0.8;
    ease.gain.value = -4;
    air.type = "highshelf";
    air.frequency.value = 5200;
    air.gain.value = -7;
    n.connect(bus).connect(ease).connect(air).connect(limit).connect(rest).connect(c.destination); // prettier-ignore
    port = n.port;
    ctx = c;
    // the recordings come when they are ready: until then the formulas speak alone
    learn(c);
  }
  /** one after another, with a breath between, so that no picture is held up; what is struck comes first */
  async function learn(c) {
    const loops = window.LabLoops ?? [],
      all = Object.entries(window.LabTakes ?? {}).sort((a, b) => loops.includes(a[0]) - loops.includes(b[0])); // prettier-ignore
    for (const [name, text] of all)
      try {
        await new Promise((r) => setTimeout(r));
        const raw = atob(text),
          bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        const b = await c.decodeAudioData(bytes.buffer);
        let w = b.getChannelData(0).slice(),
          top = 1e-3;
        if (loops.includes(name)) {
          w = round(w, c.sampleRate);
          top = Math.sqrt(w.reduce((m, x) => m + x * x, 0) / w.length);
        } else {
          for (const x of w) top = Math.max(top, Math.abs(x));
          // a small file begins with some 30 ms of nothing: the blow was heard alone before it, as a click
          const first = w.findIndex((x) => Math.abs(x) > 0.03 * top);
          w = w.slice(Math.max(0, first - Math.round(5e-4 * c.sampleRate)));
        }
        for (let i = 0; i < w.length; i++) w[i] /= top;
        port.postMessage([{ do: "take", name, wave: w }], [w.buffer]);
      } catch (e) {
        console.warn("Sound", name, e);
      }
  }
  /**
   * A stretch of a recording made to go round: its end is blended into its beginning, where the two are
   * most alike, so that an engine does not stumble there
   */
  function round(w, rate) {
    // what a small file has at its ends is not the thing
    const a = Math.round(0.06 * rate),
      over = Math.round(0.3 * rate),
      last = w.length - a - over;
    let best = -Infinity,
      n = last - a;
    const like = (k, step) => {
      let s = 0,
        p = 1e-9;
      for (let i = 0; i < over; i += step) {
        const x = w[a + k + i];
        s += w[a + i] * x;
        p += x * x;
      }
      return s / Math.sqrt(p);
    };
    // roughly first, then closely about the best
    const from = last - a,
      to = from - Math.round(0.12 * rate);
    for (let k = from; k > to; k -= 8) {
      const s = like(k, 37);
      if (s > best) [best, n] = [s, k];
    }
    best = -Infinity;
    for (
      let k = Math.min(from, n + 8), end = Math.max(to, n - 8);
      k >= end;
      k--
    ) {
      const s = like(k, 9);
      if (s > best) [best, n] = [s, k];
    }
    const out = w.slice(a, a + n);
    for (let i = 0; i < over; i++) {
      const x = (Math.PI / 2) * (i / over);
      out[i] = Math.sin(x) ** 2 * w[a + i] + Math.cos(x) ** 2 * w[a + n + i];
    }
    return out;
  }
  let post = [];
  const tell = (m) => {
    calls++;
    post.push(m);
  };
  /** all of one picture goes over at once */
  const flush = () => {
    if (post.length && port) port.postMessage(post);
    post = [];
  };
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
  // the volume is remembered, and moving it off zero is a way of asking for sound
  const MINE = "labSoundVolumes",
    keepIt = () => {
      try {
        localStorage.setItem(MINE, JSON.stringify({ all: slider.value, ...Object.fromEntries(kinds.map((i) => [i.dataset.kind, i.value])) })); // prettier-ignore
      } catch {
        /* a page that may not keep anything */
      }
    },
    kinds = [...mixer.querySelectorAll("input")],
    shares = () => {
      for (const i of kinds) share[i.dataset.kind] = (i.value / 70) ** 1.5;
    };
  try {
    const was = JSON.parse(localStorage.getItem(MINE) ?? "{}");
    if (was.all !== undefined) slider.value = was.all;
    for (const i of kinds) if (was[i.dataset.kind] !== undefined) i.value = was[i.dataset.kind]; // prettier-ignore
  } catch {
    /* as above */
  }
  shares();
  slider.oninput = () => {
    volume();
    if (!on && +slider.value) toggle.click();
  };
  slider.onchange = keepIt;
  mixer.oninput = shares;
  mixer.onchange = keepIt;
  more.onclick = () => {
    mixer.hidden = !mixer.hidden;
    more.setAttribute("aria-expanded", !mixer.hidden);
  };
  addEventListener("pointerdown", (e) => {
    if (e.target !== host && !mixer.hidden) more.click();
  });
  cc.onclick = () => {
    cc.setAttribute("aria-pressed", cc.getAttribute("aria-pressed") !== "true");
    caption.textContent = "";
  };
  toggle.onclick = async () => {
    try {
      if (!ctx) await init();
      if (!on) await ctx.resume();
      on = !on;
      shade();
      toggle.textContent = on ? "Sound on" : "Sound off";
      toggle.setAttribute("aria-pressed", on);
      if (!on) silence();
    } catch (e) {
      toggle.textContent = "No sound here";
      console.warn(e);
    }
  };
  let lone = 0; // while a sound by itself rings on a page that stands still
  let epoch = 0; // what was asked for before the last silence is not heard after it
  function silence() {
    epoch++;
    late.length = 0;
    if (!ctx) return;
    live = false;
    lone = 0;
    volume();
    kept = {};
    caption.textContent = "";
    // also what has been struck and is still on its way
    tell({ do: "hush" });
    flush();
    struck.length = 0;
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
  const HERE = { gain: 1, pan: 0, shift: 1, late: 0, dull: Infinity };
  /**
   * something that goes on: key tells it from all others, `name` is what the caption says, `kind` which
   * generator of acoustics-voices.js, p its numbers: f, Hz, or turns a second
   */
  const KIND = { exhaust: "machines", motor: "machines", mesh: "machines", water: "flow", wind: "flow", rub: "rubs", hum: "tones", hiss: "flow", crackle: "flow", pad: "tones" }; // prettier-ignore
  function voice(key, name, kind, p, amp, way = HERE) {
    amp *= way.gain * (share[KIND[kind]] ?? 1);
    if (way.shift !== 1) {
      p = { ...p };
      for (const k of ["f", "turns"]) if (p[k]) p[k] *= way.shift;
      if (p.r) p.r /= way.shift;
    }
    if (kind === "hum") amp *= A.through(p.f, way.dull);
    if (!(amp > 6e-4) || (p.f !== undefined && !(p.f > 0 && p.f < 15000)))
      return;
    const old = wanted.get(key);
    if (!old || amp > old.amp)
      wanted.set(key, { name, kind, p, amp: Math.min(1, amp), pan: way.pan, dull: way.dull }); // prettier-ignore
  }
  /** a change nobody can hear is no work: 1/20 of a semitone, and 3 % of the rest */
  function same(a, b) {
    for (const k in b) {
      const x = a[k],
        y = b[k];
      if (typeof y === "number") {
        if (!(Math.abs(x - y) <= (k === "f" || k === "turns" ? 0.003 : 0.03) * Math.abs(y) + 1e-9)) return false; // prettier-ignore
      } else if (y && typeof y === "object") {
        if (!x || x.length !== y.length || Math.abs((x[0]?.[0] ?? 0) - (y[0]?.[0] ?? 0)) > 1) return false; // prettier-ignore
      } else if (x !== y) return false;
    }
    return true;
  }
  function mix() {
    const list = [...wanted].sort((a, b) => b[1].amp - a[1].amp).slice(0, MOST),
      keep = new Set(list.map(([k]) => k));
    for (const [k] of voices)
      if (!keep.has(k)) {
        tell({ do: "voice", key: k, kind: voices.get(k).kind, amp: 0 });
        voices.delete(k);
      }
    for (const [k, v] of list) {
      const n = voices.get(k),
        new_ = !n || n.kind !== v.kind || !same(n.p, v.p),
        louder = !n || Math.abs(v.amp - n.amp) > 0.03 * n.amp,
        moved = !n || Math.abs(v.pan - n.pan) > 0.02;
      if (!new_ && !louder && !moved) continue;
      const pan = clamp(v.pan, -1, 1);
      tell({ do: "voice", key: k, kind: v.kind, p: v.p, amp: v.amp, pan, dull: Math.min(1e6, v.dull) }); // prettier-ignore
      voices.set(k, { ...v, pan });
    }
    if (list.length && ctx.currentTime - lastAt > 0.45) say(list[0][1].name);
  }
  /**
   * a sound with an end: { ring: [{f, amp, die}], tau, thump, grit } as acoustics-core.js finds it, or
   * { wave } worked out before, or { take, speed } from a recording
   */
  function strike(key, name, loud, what, way = HERE) {
    loud *= way.gain * share.hits;
    if (!on || !live || !(loud > 2e-3)) return false;
    const now = ctx.currentTime;
    // the same two things again so soon are one sound, unless it is much louder
    const old = marks.get(key);
    if (old && now - old.at < 0.03 && loud < 1.5 * old.loud) return false;
    // knocked again and again, it is heard less each time, as an ear gets used to it
    if (old && now - old.at < 0.3) loud *= 0.45 + 1.8 * (now - old.at);
    while (struck.length && struck[0] < now) struck.shift();
    if (struck.length >= 60) return false;
    if (marks.size > 400) marks.clear();
    marks.set(key, { at: now, loud });
    lastAt = now;
    if (name) say(name);
    struck.push(now + 0.4 + clamp(way.late, 0, 8));
    struck.sort((a, b) => a - b);
    const { ring, clear, ...rest } = what; // clear: how dull it is, the way alone says
    tell({
      do: "strike",
      late: clamp(way.late, 0, 8),
      // a hard blow is louder, but not as much louder as it is harder
      gain: 0.7 * Math.min(1, loud) ** 0.85,
      pan: clamp(way.pan, -1, 1),
      // a soft blow is a dull one
      dull: Math.min(rest.gone || clear ? 1e6 : (1600 + 7500 * loud) * (KEEN[rest.take] ?? 1), way.dull), // prettier-ignore
      soft: way.soft ?? 0.002 + 0.004 * (1 - Math.min(1, loud)),
      ease: way.soft ?? 0,
      ...rest,
      speed: (rest.speed ?? 1) * way.shift, // prettier-ignore
      ring: (ring ?? []).slice(0, 24).map((r) => ({ f: r.f * way.shift, amp: r.amp, die: r.die })), // prettier-ignore
    });
    return true;
  }
  /** recorded from very near: these are heard from further off */
  const KEEN = { hbell: 0.45, puff: 0.5, splinter: 0.7, splinter2: 0.5, stones: 0.7, stones2: 0.55, shards: 0.6, shards2: 0.5, latch: 0.85, relay: 2.6, crack: 0.55, crack2: 0.55, hglass: 0.55, hglass2: 0.65, glass: 0.65, splash: 0.6, splash2: 0.6 }; // prettier-ignore
  /** blows that were recorded, by what was struck: [name, its loudest tone, Hz] */
  const BLOWS = {
    metal: [["hiron", 278], ["hsteel", 1844], ["hbell", 4031]],
    wood: [["hwood", 227], ["hplank", 1182], ["hwood2", 1246]],
    glass: [["hglass2", 2793], ["hglass", 4281]],
    stone: [["hstone2", 467], ["hstone", 2014]],
    plastic: [["hplastic2", 270], ["hplastic", 541]],
    soft: [["hsoft", 127], ["hsoft2", 812]],
  }; // prettier-ignore
  const GLASS = /glass|silica|pyrex|tempered|crystal|porcelain|ice|obsidian/,
    STONY = /concrete|granite|brick|stone|marble|basalt|ceramic|alumina|slate|earth|sand|clay/, // prettier-ignore
    classOf = (m) => m.soft || (m.eta > 0.08 && !m.wood) ? "soft" : m.metal ? "metal" : m.wood ? "wood" : GLASS.test(m.key) ? "glass" : STONY.test(m.key) ? "stone" : m.rho > 1900 ? "stone" : "plastic"; // prettier-ignore
  /**
   * The recording of such a blow that is nearest to this body, played so that its loudest tone is the
   * body's own; it dies as soon as the body does. Its size stands for its tones while those are not known.
   */
  function real(m, ring, size = 0.1) {
    const kind = classOf(m),
      main = ring.reduce((a, r) => (r.amp * Math.sqrt(r.die) > (a ? a.amp * Math.sqrt(a.die) : 0) && r.f > 60 ? r : a), null), // prettier-ignore
      f = main?.f ?? { metal: 160, wood: 90, glass: 210, stone: 110, plastic: 45, soft: 20 }[kind] / size, // prettier-ignore
      // above 1.5 kHz only the plank has more than one tone: the other, played faster, is a tick
      [take, own] = kind === "wood" && f > 1500 ? BLOWS.wood[1] : BLOWS[kind].reduce((a, b) => (Math.abs(Math.log(b[1] / f)) < Math.abs(Math.log(a[1] / f)) ? b : a)), // prettier-ignore
      long = Math.max(0, ...ring.map((r) => r.die));
    // Metal and glass are heard by their own tones, and the recording is only their edge: slowed, it would be
    // a blow on a box, and longer than the body's own tones it would be another body
    if (kind === "metal" || kind === "glass")
      return { take, speed: clamp(f / own, 1.15, 1.4), loud: ring.length ? (kind === "glass" ? 0.2 : 0.35) : 0.5, fade: ring.length ? clamp((kind === "glass" ? 1.8 : 1) * long, 0.03, 2) : 0.06, share: kind === "glass" ? 1.5 : 1 }; // prettier-ignore
    return { take, speed: clamp(f / own, 0.45, kind === "wood" ? 1.5 : 2.3), loud: 0.8, fade: ring.length ? clamp(2 * long, 0.06, 2) : 0, share: { wood: 0.3, stone: 0.25, plastic: 0.25, soft: 0.1 }[kind] }; // prettier-ignore
  }
  /**
   * The balance of metal and glass at the blow: half of what recorded ones give in their first 20 ms lies
   * above 2 kHz. A smooth half sine wakes too little of it, so the upper tones get (f/1 kHz)^1.2 up to 6 kHz,
   * all together as loud as before. Set by ear and by 31 recordings, not derived; they die as they did.
   */
  const hard = (m) => /metal|glass/.test(classOf(m));
  function bright(m, ring) {
    if (!hard(m) || !ring.length) return ring;
    const up = ring.map((r) => ({ ...r, amp: r.amp * clamp(r.f / 1000, 0.5, 6) ** 1.2 })), // prettier-ignore
      k = ring.reduce((s, r) => s + r.amp, 0) / up.reduce((s, r) => s + r.amp, 0); // prettier-ignore
    return up.map((r) => ({ ...r, amp: k * r.amp }));
  }
  /**
   * What makes no two blows alike: the grains of the two surfaces as they meet (Skin, in acoustics-voices.js),
   * by what is struck. amp, stir and bend are set by ear and so that metal and glass come nearer to how
   * noisy recorded blows are in their first 30 ms; bands after a proposal of GPT's, 2026-12-28.
   */
  const SKIN = {
    metal: { amp: 0.2, stir: 0.55, bend: 1.8, lo: 1300, hi: 7200, die: 0.007, per: 3500 }, // prettier-ignore
    glass: { amp: 0.15, stir: 0.55, bend: 1.3, lo: 2500, hi: 8500, die: 0.005, per: 3000 }, // prettier-ignore
    wood: { amp: 0.12, stir: 0.45, bend: 1.8, lo: 350, hi: 3200, die: 0.009, per: 2200 }, // prettier-ignore
    stone: { amp: 0.06, stir: 0.5, bend: 1, lo: 500, hi: 6000, die: 0.01, per: 1800 }, // prettier-ignore
    plastic: { amp: 0.09, stir: 0.5, bend: 1, lo: 400, hi: 4000, die: 0.006, per: 2500 }, // prettier-ignore
  };
  /** how often each pair has met: its next blow is another one, whatever else goes on */
  const met = new Map();
  let grains = true;
  function skin(key, { one, other }, loud, way) {
    const by = SKIN[classOf(one)];
    // what is soft hugs the other without a grain, and a careful hand lets nothing rattle
    if (!grains || !by || way.soft || (other && classOf(other) === "soft")) return null; // prettier-ignore
    if (met.size > 400) met.clear();
    const n = (met.get(key) ?? 0) + 1;
    met.set(key, n);
    let seed = 2166136261;
    for (const c of `${key}#${n}`) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619); // prettier-ignore
    seed = (seed ^ (seed >>> 15)) >>> 0;
    const l = Math.min(1, loud),
      // polished things have little of it, concrete all; and a hard blow bends more than a soft one
      rough = clamp((Math.max(one.grain, other?.grain ?? 0) / 2e-3) ** 0.25, 0.5, 1), // prettier-ignore
      turn = ((seed % 1000) / 500 - 1) * 0.08;
    return { ...by, amp: by.amp * rough * (0.6 + 0.4 * l), stir: by.stir * rough, bend: by.bend * l, lo: by.lo * (1 + turn), hi: by.hi * (1 + turn) * (0.8 + 0.2 * l), seed }; // prettier-ignore
  }
  /** a hit between two bodies, as acoustics-core.js finds it: the recording, and a share of its exact tones */
  function knock(key, h, way, name, m, size, other) {
    if (!m) return strike(key, name, A.loud(h.p), { ring: h.ring, tau: h.tau, thump: h.thump, grit: h.grit * h.thump }, way); // prettier-ignore
    const { share: k, ...r } = real(m, h.ring, size),
      rough = skin(key, { one: m, other }, A.loud(h.p), way);
    // the recording is not twice the same either; the body's own tones stay where they are
    if (rough) r.speed *= 1 + 0.02 * ((rough.seed % 997) / 498 - 1);
    const did = strike(key, name, A.loud(h.p), { ...r, ring: bright(m, h.ring).map((t) => ({ ...t, amp: k * t.amp })), tau: 1.5 * h.tau, thump: 0.25 * h.thump, grit: 0.1 * h.grit * h.thump, rough }, way); // prettier-ignore
    // where hard things meet, the first instant is brighter than all that follows; a hand prevents that
    if (did && hard(m) && !way.soft) strike(`${key}^`, "", A.loud(h.p), { take: m.metal ? "hbell" : "hglass", speed: 1.15, loud: m.metal ? 0.25 : 0.12, fade: 0.02 }, way); // prettier-ignore
    return did;
  }
  /**
   * The same, whatever is known of its shape: o is what Acoustics.hit takes. The blow itself needs no
   * tones, so it is heard now; those of a new shape join it when they are found, as far as they have
   * swung and died by then. Nobody strikes twice.
   */
  function contact(key, o, way = HERE, name = A.word(o.one)) {
    // who does not say how it lies or where it was hit, has let it fall flat
    o = { rest: A.lying(o.v, o.e, o.g), spread: 0.7, ...o };
    const size = o.form ? Math.max(...o.form.size) : o.a;
    if (A.ready(o.form, o.one)) return knock(key, A.hit(o), way, name, o.one, size, o.other); // prettier-ignore
    const { p, tau, grit } = A.blow(o),
      { share: _, ...r } = real(o.one, [], size),
      did = strike(key, name, A.loud(p), { ...r, tau: 1.5 * tau, thump: 0.25, grit: 0.1 * grit, rough: skin(key, o, A.loud(p), way) }, way); // prettier-ignore
    if (did) join(key, o, way, (h) => A.loud(h.p));
    return did;
  }
  /** the tones alone, when they are known */
  function join(key, o, way, loud) {
    if (!ctx || waiting >= 40) return;
    const at = ctx.currentTime;
    waiting++;
    soon(
      [[o.form, o.one]],
      () => {
        const h = A.hit(o),
          gone = Math.max(1e-4, ctx.currentTime - at),
          ring = bright(o.one, h.ring).filter((r) => gone < 7 * r.die); // the rest is a thousandth
        if (ring.length)
          strike(
            `${key}~`,
            "",
            loud(h),
            {
              ring: ring.map((r) => ({ ...r, amp: 0.35 * r.amp })),
              tau: h.tau,
              gone,
            },
            way
          );
      },
      3000,
      () => waiting--
    );
  }
  let waiting = 0;
  /** something small done to a thing: put down, picked, changed. It sounds as what it is */
  const tap = (key, m, form, way = HERE, v = 0.8, name = A.word(m)) => {
    if (m.soft)
      return strike(key, name, 0.25, m.kind === "liquid" ? { take: "plop" } : { take: "puff", speed: 0.7 }, way); // prettier-ignore
    const M = m.rho * A.volumeOf(form);
    // a hand sets things down: it holds them back, so nothing begins at once
    const by = { soft: 0.01, ...way, dull: Math.min(way.dull, 5000) };
    if (m.metal || A.stuff("glass").E < 2 * m.E) bench(key, M, 0.3, by);
    return contact(key, { one: m, other: A.stuff("wood"), mass: M / (1 + M / 5), M, v, form, face: 1, spot: 1, rest: 1 }, by, name); // prettier-ignore
  };
  /**
   * The wooden bench under it. What is stiff and small rings so high that a hand's touch hardly wakes it:
   * of a steel pin set down one hears the bench, deeper and louder the heavier it is
   */
  let puts = 0;
  /** no two touches of a hand are quite alike */
  const vary = () => 1 + 0.05 * Math.sin(2.4 * ++puts),
    heavy = (mass) => clamp((Math.log10(Math.max(mass, 1e-3)) + 3) / 5), // a gram 0, 100 kg 1
    bench = (key, mass, loud, way) => {
      const w = heavy(mass);
      return strike(`${key}_`, "", loud * (0.55 + 0.45 * w), { take: w > 0.55 ? "hwood" : "hwood2", speed: vary() * (w > 0.55 ? 1.35 - 0.6 * w : 0.95 - 0.6 * w), loud: 0.8, fade: 0.09 + 0.12 * w, tau: 0.003 }, { ...way, dull: Math.min(way.dull, 2600 - 1300 * w) }); // prettier-ignore
    };
  /** the workshop's materials that acoustics-core.js has no numbers of, by what is nearest to them */
  const LIKE = { gold: "bronze", silver: "copper", "rusty iron": "iron", oak: "wood", pine: "wood", brick: "concrete" }; // prettier-ignore
  /**
   * A part under a careful hand: { stuff, size: half of it along x, y, z in m, mass: kg }. It sounds as
   * what it is, the heavier the deeper and the louder, but comes up slowly and has no edge.
   */
  function touch(key, name, { stuff, size, mass }, loud = 1, late = 0) {
    const m = A.stuff(LIKE[stuff] ?? stuff),
      form = { kind: "block", size: size.map((x) => clamp(x, 0.002, 2)) },
      o = { one: m, other: A.stuff("wood"), mass: mass / (1 + mass / 5), M: mass, v: 0.3, form, face: 1, spot: 1, rest: 1, spread: 0.7 }, // prettier-ignore
      ring = A.ready(form, m) ? A.hit(o).ring : [],
      { share: k, ...r } = real(m, ring, Math.max(...form.size)),
      // metal and glass click a little sooner than the bench under them answers
      stiff = hard(m),
      by = { ...HERE, soft: stiff ? 0.01 : 0.014, late };
    // of metal or glass more is heard than the bench under it, of wood the bench is half of it
    const own = stiff ? 0.3 : 0.13;
    bench(key, mass, (stiff ? 0.17 : 0.24) * loud, { ...by, soft: 0.014 });
    // a real part of it is no higher than it was recorded, or it squeaks; and small steel would be a bell
    return strike(key, name, own * loud, { ...r, ...(m.metal ? { take: "hsteel" } : {}), speed: vary() * Math.min(r.speed, 1.1), clear: stiff, loud: 0.8, fade: stiff ? 0.05 : Math.max(r.fade, 0.1), ring: bright(m, ring).map((t) => ({ ...t, amp: (stiff ? 0.4 : 0.6 * k) * t.amp })), tau: 0.003 }, { ...by, dull: (stiff ? 6000 : 4500) - 2000 * heavy(mass) }); // prettier-ignore
  }
  const SOUND = {
    Snap: {
      take: "latch",
      speed: 0.9,
      tau: 2e-3,
      thump: 0.06,
      loud: 0.6,
      soft: 0.004,
    },
    Switch: { take: "switch2" },
    Button: { take: "switch" },
    Relay: { take: "relay", speed: 1.25, soft: 0.002 },
    /** a spark's own small thunder: it heats the air in some microseconds */
    Spark: { tau: 9e-5, thump: 1, grit: 0.9, ring: [] },
    Splash: { take: "splash" },
  };
  /**
   * Something breaks: every piece is struck once or twice as it comes loose, and rings as what it is,
   * by its own size; what cracks like glass, wood or stone has a recording of it below that.
   */
  function shatter(key, name, loud, m, sizes, way = HERE) {
    const real = m.wood ? ["splinter", "splinter2"] : /glass|silica|pyrex|tempered|crystal|porcelain|ice|obsidian/.test(m.key) ? ["glass", "shards"] : m.metal ? ["tear"] : /poly|p[a-z]{1,3}$|abs|epoxy/.test(m.key) ? ["crack", "crack2"] : ["stones", "stones2"], // prettier-ignore
      size = sizes[0] ?? 0.05;
    turn++;
    // a big thing breaks at lower tones than the small one that was recorded
    if (!strike(key, name, loud, { take: real[turn % real.length], speed: clamp((0.06 / size) ** 0.3, 0.55, 1.7), tau: 3e-4, thump: 0.5, grit: 0.4, fade: m.wood ? 0.11 : 0 }, way)) return; // prettier-ignore
    sizes.slice(0, 14).forEach((r, i) => {
      const form = { kind: "block", size: [r, 0.7 * r, Math.max(0.002, 0.25 * r)] }, // prettier-ignore
        M = m.rho * A.volumeOf(form),
        o = { one: m, other: m, mass: M / 2, M, v: 2 + (i % 5), form, spot: i % 4, face: i % 3, rest: 0.35, spread: 0.7 }, // prettier-ignore
        late = way.late + 0.02 * i ** 1.35 * (1 + 0.5 * Math.sin(7 * i));
      const at = { ...way, late },
        part = loud * 0.45 * 0.9 ** i;
      if (!A.ready(form, m)) return join(`${key}${i}`, o, at, () => part);
      const h = A.hit(o);
      strike(`${key}${i}`, "", part, { ring: h.ring, tau: h.tau, thump: 0.4 * h.thump, grit: 0.1 }, at); // prettier-ignore
    });
  }
  let turn = 0;

  /** how much a room gives back: 1 indoors, 0 where there is no air */
  let hall = 1;
  const room = (r) => {
    if (Math.abs(r - hall) < 0.02) return;
    hall = r;
    tell({ do: "room", room: r });
  };
  const late = [];
  /**
   * make(), once the tones of these shapes are known: mostly now, else some pictures later; never after
   * `most` ms, nor after a silence, another scene or a pause. done(): it has come, or never will
   */
  function soon(shapes, make, most = 600, done) {
    let left = 1;
    const at = performance.now(),
      asked = epoch,
      valid = () => epoch === asked && performance.now() - at < most,
      one = () => {
        if (--left) return;
        done?.();
        if (valid()) late.push(() => valid() && make());
      };
    for (const [form, m] of shapes) if (!A.ready(form, m, one)) left++;
    if (left > 1) return one();
    done?.();
    make();
  }
  /** every page's frame comes through here; read(kept) says what is heard now */
  function update(id, playing, read) {
    if (!on || document.hidden) return;
    try {
      if (!playing) {
        if (live && !lone) silence();
        else if (late.length) {
          for (const make of late.splice(0, 8)) make();
          flush();
        }
        return;
      }
      lone = 0;
      if (id !== scene) {
        silence();
        scene = id;
      }
      if (!live) {
        live = true;
        volume();
      }
      wanted.clear();
      for (const make of late.splice(0, 8)) make();
      read(kept);
      mix();
      flush();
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
  function engine(p, key, w, cylinders, load, cycles, way = HERE, litres = 2) {
    const f = A.firing(w, cylinders),
      slow = f < 12,
      a = 0.18 + 0.32 * clamp(load);
    if (f > 0.05)
      // a bigger engine has a longer pipe
      voice(key + "x", "Engine", "exhaust", { f: Math.max(f, 0.1), cyl: cylinders, load: clamp(load), pipe: 2.4 * Math.cbrt(litres / 2), steps: slow ? 1 : 0 }, a, way); // prettier-ignore
    if (
      slow &&
      p[key] !== undefined &&
      Math.floor(cycles) !== Math.floor(p[key])
    )
      // prettier-ignore
      tell({ do: "fire", key: key + "x" });
    p[key] = cycles;
  }
  /** a motor with p pairs of poles, Q teeth, how hard it pulls, 0 to 1, and its radius, m */
  function motor(key, w, pairs, Q, load, way = HERE, R = 0.05, name = "Motor") {
    const m = A.motor(1, pairs, Q),
      turns = Math.abs(w) / (2 * Math.PI),
      a = clamp(turns / 6) ** 0.7 * (0.18 + 0.3 * clamp(load));
    // its housing, a steel ring of that size, answers best at its egg-shaped tone
    voice(key + "f", name, "motor", { turns, field: m.field * 2 * Math.PI, cogs: m.cogs * 2 * Math.PI, load: clamp(load), ring: clamp(70 / R, 200, 6000) }, a, way); // prettier-ignore
  }
  /** teeth that meet: z on a wheel at w, z2 on the other; R: the bigger wheel's radius, m; m: its stuff */
  const mesh = (
    key,
    w,
    z,
    load = 0.5,
    way = HERE,
    z2 = 2 * z,
    R = 0.1,
    m = steel
  ) => {
    // prettier-ignore
    const form = { kind: "rod", size: [R, R, 0.15 * R] };
    if (!A.ready(form, m)) return;
    const f = (z * Math.abs(w)) / (2 * Math.PI),
      ring = A.body(form, m)[0]?.f ?? 2500;
    voice(key + "g", "Gears", "mesh", { f, z1: z, z2, load: clamp(load), ring: clamp(ring, 150, 9000) }, 0.3 * clamp(f / 40) ** 0.5 * (0.35 + 0.65 * clamp(load)), way); // prettier-ignore
  };
  const steel = A.stuff("steel");
  /** the tones that answer when a body is rubbed: held, so they die soon */
  const answer = (form, m) =>
    m.soft
      ? []
      : A.body(form, m)
          .slice(0, 6)
          .filter((t) => t.f < 9000)
          .map((t, i) => [t.f, 0.5 / (1 + 0.4 * i), clamp(1 / (m.eta + 0.02), 2, 45)]); // prettier-ignore
  /** two surfaces that slide, or roll with `turns` a second: v in m/s, W in watts */
  function rub(key, name, v, W, one, other, form, way = HERE, turns = 0) {
    if (form && !A.ready(form, one)) return;
    const r = A.rub(v, W, one, other),
      // stiff on stiff, or rubber, and slow: it sticks and lets go
      squeak = turns ? 0 : v < 1.5 && (one.eta > 0.1 || other.eta > 0.1 ? one.eta < 0.3 : one.metal && other.metal) ? 0.5 * clamp(2 * v) * clamp(1.5 - v) : 0; // prettier-ignore
    voice(key, name, "rub", { f: turns ? Math.max(60, v / 0.012) : r.f, on: one.metal && other.metal ? "metal" : one.wood || other.wood ? "wood" : one.key === "nylon" || other.key === "nylon" ? "rope" : "stone", tones: form ? answer(form, one) : [], squeak, turns }, r.amp, way); // prettier-ignore
  }
  /** water that moves: v in m/s, d the width of the stream, m; how: "pipe", "jet" or "slosh" */
  /**
   * Something goes into a liquid, or comes out of it. o: what, one: its stuff, d: how wide, M: kg, v: m/s,
   * deep: of the liquid, liquid: as Acoustics.liquid has it, out: it leaves. The splash is worked out from
   * these; a recording lies quietly on it, for the many small sounds that nothing works out.
   */
  let splashes = 0,
    splashed = -1;
  function splash(key, o, way = HERE) {
    if (!on || !live) return false;
    const { d, v, M, one, liquid = A.liquid(), deep, out } = o,
      what = { d, v, M, deep, angle: A.angleOf(one), grain: one.grain },
      e = A.entry(what, liquid),
      loud = A.loud(4 * M * v) * (out ? 0.5 : 1),
      // the recordings are of things about 5 cm wide, in water at the pressure of a room
      speed = clamp(0.62 * (0.05 / d) ** 0.45 * Math.sqrt((liquid.P * 998) / (101325 * liquid.rho)), 0.4, 1.2), // prettier-ignore
      // and they hiss: only their lower part is let through
      real = { take: !out && e.share > 0.4 ? "splash" : "plop", speed, dull: Math.min(way.dull, clamp(1500 * (0.05 / d) ** 0.3, 700, 2000)) }, // prettier-ignore
      now = ctx.currentTime;
    // each costs some milliseconds: in a shower of them only the recording is heard
    if (out || now - splashed < 0.12) return strike(key, "Splash", loud, real, way); // prettier-ignore
    const { wave } = A.splash(what, liquid, ctx.sampleRate, ++splashes);
    if (!strike(key, "Splash", loud, { wave, loud: 0.9 }, way)) return false;
    splashed = now;
    strike(`${key}+`, "", loud, { ...real, loud: 0.7 }, way);
    return true;
  }
  function water(key, name, v, d, amp, way = HERE, how = "jet") {
    const s = A.water(v, d),
      p = how === "pipe" ? { bubbles: 6 * v, r: Math.max(6e-4, 0.12 * d), rush: 0.8, f: s.f } // prettier-ignore
        : how === "slosh" ? { bubbles: Math.min(260, 90 * v), r: 3.2e-3, rush: 0.25, f: 300 + 260 * v, slow: 1 } // prettier-ignore
          : { bubbles: Math.min(400, 60 + 120 * v), r: clamp(0.09 * d, 7e-4, 5e-3), rush: 0.3, f: s.f }; // prettier-ignore
    p.how = how === "jet" && v > 4 ? "fast" : how;
    voice(key, name, "water", p, (amp ?? s.amp) * 2.4, way);
  }
  /** air past a body d wide */
  function wind(key, name, v, d, way = HERE, k = 1, how = "gale") {
    const s = A.wind(v, d);
    voice(key, name, "wind", { f: s.f, q: 4, how }, 1.6 * k * s.amp, way);
  }
  /** what hums at twice the mains */
  const hum = (
    key,
    name,
    f,
    amp,
    way = HERE,
    over = [1, 0.5, 0.28, 0.16],
    noise = 0,
    beat = 0 // prettier-ignore
  ) => voice(key, name, "hum", { f, over, noise, beat }, amp, way);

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
            engine(p, "e" + j.id, r.v * rate, 1, p.top / 3e6, r.x / (4 * Math.PI), HERE, 0.4); // prettier-ignore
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
            contact("floor", { one: A.stuff("plastic"), other: A.stuff("concrete"), mass: m, v: Math.sqrt((2 * d) / m), form: BOX(0.05), face: 1, held: 0.02 }, HERE, "Step"); // prettier-ignore
          else rub("scrape", "Scraping", 0.4, 60 * d, A.stuff("plastic"), A.stuff("concrete"), BOX(0.05)); // prettier-ignore
        }
        p.was = d > 1e-6;
      });
    },
    /** the two engines and their cars; rate: how much slower than life the scene is */
    drive(E, playing, electric, stage, rate = 1) {
      update(stage >= 0 ? drive : E, playing, (p) => {
        if (stage >= 0) {
          if (p.stage !== undefined && p.stage !== stage)
            strike("snap", "A part goes on", 0.35, SOUND.Snap);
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
        // blocks of the tread meet the road some 2.5 cm apart, and its stones shake the tyre
        voice("tyres", "Tyres on the road", "rub", { f: 350 + 14 * v, tones: [[clamp(v / 0.025, 60, 1600), 0.25, 5], [950, 0.3, 3]], turns: v / 2 }, 0.45 * clamp(v / 30) ** 1.2); // prettier-ignore
        wind("air", "Wind", v, 0.15, HERE, 0.6);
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
          const form = BOX(b.reach || 0.2);
          contact(`b${W.bodies.indexOf(b)}`, { one: oak, other: oak, mass, v, form, face: 1, spot: W.bodies.indexOf(b) }, way, "Knock"); // prettier-ignore
        }
      });
      if (!playing) blows.length = 0;
    },
  };
  const BOX = (a) => ({ kind: "block", size: [a, 0.6 * a, 0.6 * a] }),
    drive = {},
    blows = [],
    blow = (c, v) =>
      v > 0.05 && blows.length < 60 && blows.push({ b: c.a ?? c.b, v });
  /** a sound by itself, also while nothing runs */
  function alone(make) {
    if (!on || document.hidden) return;
    if (!live) {
      live = true;
      lone = 1;
      volume();
    }
    make();
    flush();
    if (!lone) return;
    // it rings out, then all is still again
    clearTimeout(lone);
    lone = setTimeout(() => lone && silence(), 3000);
  }
  return {
    ...say3,
    update,
    /** without the grains of the blows, to compare */
    grains: (yes) => (grains = yes),
    voice,
    strike,
    knock,
    contact,
    engine,
    motor,
    mesh,
    SOUND,
    shatter,
    tap,
    rub,
    water,
    splash,
    wind,
    hum,
    room,
    /** a part is put down by hand, or taken away: as `touch` has it, while nothing runs */
    set: (part, loud = 1) => alone(() => touch("set", "Put down", part, loud)),
    /** two parts are joined: the lighter one meets the heavier, which answers; what is fixed also closes */
    join: (a, b, fixed) =>
      alone(() => {
        const [light, heavy] = [a, b].sort((p, q) => p.mass - q.mass),
          size = Math.max(...light.size);
        touch("join", "Joined", light);
        touch("join2", "", heavy, 0.7, 0.045);
        if (fixed) strike("snap", "", 0.13, { take: "latch", speed: clamp((0.03 / size) ** 0.25, 0.6, 1.25), tau: 2e-3 }, { ...HERE, soft: 0.012, late: 0.06, dull: 2400 }); // prettier-ignore
      }),
    alone,
    get active() {
      return on && !document.hidden;
    },
    /** for the checks: what is heard now, and what it cost */
    get state() {
      return {
        voices: [...voices].map(([key, v]) => ({ key, kind: v.kind, f: v.p.f ?? v.p.turns ?? v.p.bubbles, a: v.amp, pan: v.pan })), // prettier-ignore
        ringing: struck.length,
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
