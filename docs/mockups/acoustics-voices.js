/*
 * The generators of the sounds: numbers in, a wave out. They run on the sound card's own thread (an
 * AudioWorklet), so the pictures never wait for them, and in Node for the checks. Nothing here knows of
 * parts or pages; acoustics-core.js says with which numbers they are to run.
 *
 * - strike: the tones of the struck body as damped sines, the push of air by the blow, grains of the
 *   surface; or a wave worked out before (thunder), or a recording (acoustics-takes.js).
 *   Two surfaces meet at many small points, one after another: these grains shake the body's own tones a
 *   little and are heard a little themselves, for 40 ms. What is struck hard is bent a little as well.
 * - exhaust: each cylinder's gas rushes out, goes through a pipe whose open end sends part of it back,
 *   and through a muffler; valves tick; no two bangs are quite the same.
 * - motor, mesh: the rates of poles, slots and teeth with their overtones, swinging once a turn, heard
 *   through what they are fixed to.
 * - water: thousands of round bubbles, each with Minnaert's tone and its decay (van den Doel).
 * - rub: the bumps of two surfaces shake the bodies, which answer in their own tones.
 * - wind: eddies leave at Strouhal's rate, never quite evenly. hum: a tone with overtones.
 * - a small room gives a little back. In a vacuum there is none.
 *
 * What goes on is heard from recordings of the real thing (Rafael, 2026-12-26: smoother, and as in life),
 * played as much faster or slower as this engine, stream or wind is quicker than the one recorded; of the
 * sum of its tones only a little is mixed in, which keeps them where the numbers put them. Without the
 * recordings the sum plays alone.
 */
function LabVoices(rate) {
  const TAU = 2 * Math.PI,
    N = 128,
    MOST = 700; // tones of struck things at once
  let seed = 7;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296, // prettier-ignore
    white = () => 2 * rnd() - 1,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    pole = (f) => Math.exp((-TAU * Math.min(f, 0.45 * rate)) / rate);
  /** a wave that wanders about 0, of size 1, at about f a second */
  const drift = (f) => {
    let a = 0,
      b = white();
    let x = rnd();
    return () => {
      x += (f * N) / rate;
      if (x >= 1) {
        x -= 1;
        a = b;
        b = white();
      }
      const s = x * x * (3 - 2 * x);
      return a + (b - a) * s;
    };
  };
  /** a resonance: two poles; its peak is 1 */
  class Ring {
    y1 = 0;
    y2 = 0;
    set(f, q) {
      const r = Math.exp((-Math.PI * f) / q / rate),
        w = (TAU * f) / rate;
      this.a = 2 * r * Math.cos(w);
      this.b = -r * r;
      this.g = (1 - r) * 2 * Math.sin(w);
      return this;
    }
    step(x) {
      const y = this.g * x + this.a * this.y1 + this.b * this.y2;
      this.y2 = this.y1;
      this.y1 = y;
      return y;
    }
  }
  /**
   * The grains of one blow: { amp, stir, bend, lo, hi, die, per, seed }. `per` of them come each second, fewer
   * and fewer (die, s); heard between lo and hi, Hz, `amp` loud; stir: the part by which they change
   * each tone of the body; bend: how far the blow is driven out of the straight. Its own seed makes it the
   * same whatever else is heard.
   */
  const GRAINS = 0.04; // s, and then there is nothing left of them
  class Skin {
    t = 0;
    h = 0;
    a = 0;
    b = 0;
    x1 = 0;
    F1 = 0;
    raw = new Float32Array(N);
    constructor(
      {
        amp = 0,
        stir = 0,
        bend = 0,
        lo = 800,
        hi = 5000,
        die = 0.006,
        per = 4000,
        seed = 1,
      },
      top
    ) {
      // prettier-ignore
      this.seed = seed >>> 0 || 1;
      this.top = Math.max(0.05, top); // about as loud as the blow gets without them
      this.die = die * rate;
      this.p = Math.min(1, per / rate);
      this.unit = Math.sqrt(3 / this.p); // so that grains, dense or rare, are of size 1
      this.amp =
        amp * this.top * Math.sqrt(rate / Math.max(200, hi - lo)) * 0.8;
      this.stir = stir / Math.sqrt(this.die / 2);
      this.kh = 1 - pole(lo);
      this.kl = 1 - pole(hi);
      this.bend = bend;
    }
    rnd() {
      return (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) / 4294967296; // prettier-ignore
    }
    /** the grains of these samples are put into raw, and what is heard of them into line */
    fall(line, from) {
      const { raw } = this,
        rise = 6.5e-4 * rate,
        end = GRAINS * rate;
      raw.fill(0);
      for (let i = from, t = this.t; i < N && t < end; i++, t++) {
        const s = t < rise ? Math.sin((Math.PI / 2) * (t / rise)) ** 2 : 1,
          e = s * Math.exp(-t / this.die) * Math.min(1, (end - t) / (0.2 * end)); // prettier-ignore
        const one = this.rnd() < this.p ? (2 * this.rnd() - 1) * this.unit : 0; // prettier-ignore
        raw[i] = one * e;
        this.h += this.kh * (one - this.h);
        this.a += this.kl * (one - this.h - this.a);
        this.b += this.kl * (this.a - this.b);
        line[i] += this.amp * this.b * e;
      }
    }
    /**
     * A blow that is louder than its body stays straight for: tanh, of which only the difference is mixed in,
     * and none after 22 ms. The mean over each sample (from the integral of tanh) keeps out false tones.
     */
    warp(line, from) {
      const k = this.bend / this.top,
        end = 0.022 * rate,
        F = (x) => Math.abs(x) + Math.log1p(Math.exp(-2 * Math.abs(x))) - Math.LN2; // prettier-ignore
      if (k > 0.02 / this.top)
        for (let i = from, t = this.t; i < N && t < end; i++, t++) {
          const x = k * line[i],
            f = F(x),
            d = x - this.x1,
            y = Math.abs(d) > 1e-4 ? (f - this.F1) / d : Math.tanh((x + this.x1) / 2); // prettier-ignore
          line[i] += (0.6 * Math.min(1, (end - t) / (0.7 * end)) * (y - (x + this.x1) / 2)) / k; // prettier-ignore
          this.x1 = x;
          this.F1 = f;
        }
      this.t += N - from;
    }
  }
  /** noise goes in at one level whatever the band: this evens it out */
  const even = (f) => Math.sqrt(rate / Math.max(20, f)) * 0.35;

  // ---------------------------------------------------------------- what goes on
  const KINDS = {
    exhaust: class {
      ph = 0;
      n = 0;
      pipe = new Float32Array(Math.ceil(rate / 25));
      at = 0;
      lp = 0;
      m1 = 0;
      m2 = 0;
      last = 0;
      u = 0;
      amp = 1;
      hiss = 0;
      breath = new Float32Array(N);
      b1 = 0;
      b2 = 0;
      tick = 0;
      tk = new Ring().set(3100, 9);
      tk2 = new Ring().set(5200, 12);
      late = 0;
      fire() {
        const k = this.n++ % (this.p?.cyl ?? 4);
        // cylinders differ, and so does each bang
        this.amp = 1 + 0.09 * Math.sin(2.4 * k + 1) + 0.07 * white();
        this.late = 0.02 * Math.sin(5.1 * k) + 0.008 * white();
        this.u = 1;
        this.tick = 1;
      }
      run(out, p) {
        const f = p.f,
          turns = f / ((p.cyl ?? 4) / 2),
          load = p.load ?? 0.5,
          // the valve lets it out over some 50° of the crank, but no faster than the gas can go
          out1 = Math.exp(-1 / (rate * clamp(0.1 / Math.max(turns, 1), 0.0012, 0.005))), // prettier-ignore
          inn = 1 - Math.exp(-1 / (rate * clamp(0.012 / Math.max(turns, 1), 0.00012, 0.0008))), // prettier-ignore
          size = Math.min(this.pipe.length - 1, Math.round((2 * (p.pipe ?? 2)) / 480 * rate)), // prettier-ignore
          wall = pole(1500),
          box = pole(350 + 1300 * load),
          mech = 0.05 * clamp(turns / 60, 0, 1.2) ** 1.2,
          // the recording that idles has next to nothing above 300 Hz: air drawn in and let out has no tone
          airy = 0.2 * clamp(1.6 - f / 60, 0, 1),
          aTop = pole(2600),
          aLow = pole(350);
        for (let i = 0; i < N; i++) {
          if (!p.steps) {
            this.ph += f / rate;
            if (this.ph >= 1 + this.late) {
              this.ph -= 1;
              this.fire();
            }
          }
          this.u *= out1;
          const flow = this.u * this.amp * (0.35 + 0.65 * load);
          this.lp += inn * (flow - this.lp);
          // to the open end and back with its sign turned, the high tones less each time
          const back = this.pipe[this.at],
            tube = this.lp - 0.62 * back;
          this.m2 = wall * this.m2 + (1 - wall) * tube;
          this.pipe[this.at] = this.m2;
          this.at = (this.at + 1) % size;
          // what is heard is how the flow changes
          const gas = tube * (1 + 0.5 * white() * Math.abs(this.lp));
          this.m1 = box * this.m1 + (1 - box) * gas;
          const d = this.m1 - this.last;
          this.last = this.m1;
          this.hiss = 0.86 * this.hiss + 0.14 * white();
          this.b1 = aTop * this.b1 + (1 - aTop) * white();
          this.b2 = aLow * this.b2 + (1 - aLow) * this.b1;
          this.breath[i] = airy * (this.b1 - this.b2) * (0.45 + 1.6 * this.u);
          this.tick *= 0.9965;
          const t = this.tick * this.tick * white();
          out[i] += 18 * d * (1.6 - 0.6 * load) + 0.2 * this.hiss * this.lp + 30 * mech * (this.tk.step(t) + 0.6 * this.tk2.step(t)) * 0.12; // prettier-ignore
        }
      }
    },
    motor: class {
      ph = 0;
      nz = 0;
      wob = drift(3);
      ball = new Ring().set(2300, 3);
      run(out, p) {
        const { turns = 1, field = 4, cogs = 24, load = 0.5, ring = 1100 } = p,
          put = [[field, 1], [2 * field, 0.45], [3 * field, 0.3 * load], [cogs, 0.55], [2 * cogs, 0.18], [cogs - field, 0.2 * load], [cogs + field, 0.2 * load]], // prettier-ignore
          // the housing answers best at its own tone
          a = put.map(([k, v]) => {
            const f = k * turns,
              x = f / ring;
            return f < 0.45 * rate && f > 25 ? v * Math.min(3, 1 / Math.hypot(1 - x * x, 0.35 * x)) * Math.min(1, f / 90) : 0; // prettier-ignore
          }),
          w = 1 + 0.0015 * this.wob(),
          hiss = 0.7 * clamp(turns / 50, 0, 1);
        for (let i = 0; i < N; i++) {
          this.ph += (turns * w) / rate;
          if (this.ph > 1e6) this.ph -= 1e6;
          const th = TAU * this.ph,
            swing = 1 + 0.12 * Math.cos(th) + 0.05 * Math.cos(2 * th);
          let y = 0;
          for (let k = 0; k < a.length; k++) if (a[k]) y += a[k] * Math.sin(put[k][0] * th + 1.3 * k); // prettier-ignore
          // the balls of its bearings, some three and a half a turn
          out[i] += 0.16 * y * swing + 0.8 * hiss * this.ball.step(white()) * (0.6 + 0.4 * Math.cos(3.57 * th)); // prettier-ignore
        }
      }
    },
    mesh: class {
      ph = 0;
      wob = drift(2);
      lift = drift(23);
      body = new Ring();
      hit = 0;
      run(out, p) {
        const { f, z1 = 20, z2 = 40, load = 0.5, ring = 2500 } = p,
          near = (k) => {
            const x = (k * f) / ring;
            return k * f < 0.45 * rate && k * f > 25 ? Math.min(3.5, 1 / Math.hypot(1 - x * x, 0.28 * x)) / k ** 1.15 : 0; // prettier-ignore
          },
          a = [1, 2, 3, 4, 5, 6].map(near),
          w = 1 + 0.002 * this.wob(),
          loose = (1 - load) * (0.5 + 0.5 * this.lift());
        this.body.set(Math.min(ring, 0.4 * rate), 14);
        for (let i = 0; i < N; i++) {
          const was = this.ph;
          this.ph += (f * w) / rate;
          if (Math.floor(this.ph) !== Math.floor(was)) this.hit = 0.5 + 0.5 * rnd(); // prettier-ignore
          if (this.ph > z1 * z2) this.ph -= z1 * z2;
          const th = TAU * this.ph,
            swing = 1 + 0.18 * Math.cos(th / z1) + 0.1 * Math.cos(th / z2 + 1);
          let y = 0;
          for (let k = 0; k < 6; k++) if (a[k]) y += a[k] * Math.sin((k + 1) * th + k); // prettier-ignore
          this.hit *= 0.985;
          // each pair of teeth slides and, with little load, rattles
          const n = this.body.step(white() * this.hit);
          out[i] += 0.2 * y * swing * (0.5 + 0.5 * load) + 3 * n * (0.35 + loose); // prettier-ignore
        }
      }
    },
    water: class {
      list = [];
      due = 0;
      lp = 0;
      lp2 = 0;
      hp = 0;
      wob = drift(5);
      run(out, p) {
        const { bubbles = 60, r = 2e-3, rush = 0, f = 600, slow = 0 } = p,
          surge = Math.max(0.1, 1 + 0.6 * this.wob());
        this.due += ((bubbles * N) / rate) * surge * (0.5 + rnd());
        while (this.due > 1) {
          this.due -= 1;
          if (this.list.length > 46) continue;
          // sizes spread around r, small ones far more often
          const R = clamp(
              r * Math.exp(0.75 * (white() + white())),
              2.5e-4,
              0.03
            ),
            w = (TAU * 3.26) / R,
            d = 0.13 / R + 0.0072 * R ** -1.5;
          this.list.push({ w: w / rate, up: (0.1 * d * (rnd() < 0.35 ? 1 : 0)) / rate, k: Math.exp(-d / rate), a: clamp((R / r) ** 1.1, 0.12, 1.8) * (0.15 + 0.85 * rnd() ** 3), ph: 0, at: Math.floor(rnd() * N), t: 0 }); // prettier-ignore
        }
        for (const b of this.list)
          for (let i = b.at; i < N; i++) {
            b.t++;
            b.ph += b.w * (1 + Math.min(1.5, b.up * b.t));
            b.a *= b.k;
            out[i] += 0.55 * b.a * Math.sin(b.ph) * Math.min(1, b.t / 12);
          }
        this.list = this.list.filter((b) => ((b.at = 0), b.a > 2e-3));
        if (rush > 0) {
          const q = pole(f),
            h = pole(Math.max(40, f / 6)),
            g = even(f) * rush * (0.8 + 0.2 * this.wob()) * (slow ? surge : 1);
          for (let i = 0; i < N; i++) {
            this.lp = q * this.lp + (1 - q) * white();
            this.lp2 = q * this.lp2 + (1 - q) * this.lp;
            this.hp = h * this.hp + (1 - h) * this.lp2;
            out[i] += 1.6 * g * (this.lp2 - this.hp);
          }
        }
      }
    },
    rub: class {
      lp = 0;
      lp2 = 0;
      hp = 0;
      g = 0;
      turn = 0;
      ph = 0;
      sq = 0;
      wob = drift(9);
      slow = drift(1.7);
      rings = [];
      run(out, p) {
        const { f = 800, tones = [], squeak = 0, turns = 0 } = p;
        // how it is set, not each frame: only if its tones are others
        const key = tones.map((t) => t[0] | 0).join();
        if (key !== this.key) {
          this.key = key;
          this.rings = tones.map(([f, , q]) => new Ring().set(f, q));
        }
        const q = pole(f),
          h = pole(Math.max(30, f / 12)),
          e = even(f) * (0.75 + 0.35 * this.wob()),
          sing = squeak * Math.max(0, this.slow()) ** 1.5,
          s1 = tones[0]?.[0] ?? 900;
        for (let i = 0; i < N; i++) {
          this.lp = q * this.lp + (1 - q) * white();
          this.lp2 = q * this.lp2 + (1 - q) * this.lp;
          this.hp = h * this.hp + (1 - h) * this.lp2;
          let x = (this.lp2 - this.hp) * e;
          if (turns) {
            this.turn += turns / rate;
            x *= 1 + 0.3 * Math.cos(TAU * this.turn);
          }
          // it sticks and lets go, at a tone of the body
          this.ph += s1 / rate;
          if (this.ph > 1) this.ph -= 1;
          const saw = sing ? sing * (2 * this.ph - 1) : 0;
          let y = 0.8 * x;
          for (let k = 0; k < this.rings.length; k++) y += 3 * tones[k][1] * this.rings[k].step(3 * x + 0.5 * saw); // prettier-ignore
          out[i] += y + 0.12 * saw;
        }
      }
    },
    wind: class {
      a = new Ring();
      b = new Ring();
      lp = 0;
      gust = drift(0.7);
      sway = drift(4);
      run(out, p) {
        const f = p.f * (1 + 0.12 * this.sway()) * (1 + 0.15 * this.gust()),
          g = 0.7 + 0.45 * this.gust(),
          q = pole(3 * f + 200),
          n = Math.sqrt(rate / Math.max(30, p.f));
        this.a.set(clamp(f, 25, 0.4 * rate), p.q ?? 4);
        this.b.set(clamp(2.7 * f, 25, 0.4 * rate), 1.5);
        for (let i = 0; i < N; i++) {
          const x = white();
          this.lp = q * this.lp + (1 - q) * x;
          out[i] += g * n * (0.3 * this.a.step(x) + 0.07 * this.b.step(x) + 0.02 * this.lp); // prettier-ignore
        }
      }
    },
    /** steam or gas that rushes out: soft noise about f, that breathes */
    hiss: class {
      a = 0;
      b = 0;
      c = 0;
      slow = drift(1.3);
      fast = drift(11);
      run(out, p) {
        const { f = 1400, rough = 0.3 } = p,
          q = pole(f * (1 + 0.12 * this.slow())),
          h = pole(f / 5),
          g = 1.7 * even(f) * (0.8 + 0.25 * this.slow() + rough * 0.4 * this.fast()); // prettier-ignore
        for (let i = 0; i < N; i++) {
          this.a = q * this.a + (1 - q) * white();
          this.b = q * this.b + (1 - q) * this.a;
          this.c = h * this.c + (1 - h) * this.b;
          out[i] += g * (this.b - this.c);
        }
      }
    },
    /**
     * Drops on a hot plate: each bit of steam that bursts is a snap too short to have a tone, a millisecond
     * or two of noise; so many that the smallest are one hiss. A tone in them, and they beep.
     */
    crackle: class {
      list = [];
      due = 0;
      a = 0;
      b = 0;
      c = 0;
      slow = drift(1.6);
      fast = drift(13);
      run(out, p) {
        const { rate: n = 30, f = 2400, die = 0.0015 } = p,
          top = pole(1.6 * f),
          low = pole(0.45 * f),
          // heard from a step away
          far = pole(1.5 * f),
          g = 0.5 * clamp(n / 100, 0.2, 1.3) * (0.8 + 0.25 * this.slow() + 0.2 * this.fast()); // prettier-ignore
        for (let i = 0; i < N; i++) {
          this.a = top * this.a + (1 - top) * white();
          this.b = low * this.b + (1 - low) * this.a;
          this.c = far * this.c + (1 - far) * (this.a - this.b);
          out[i] += 1.4 * g * this.c;
        }
        this.due += (n * N * 2 * rnd()) / rate;
        while (this.due > 1) {
          this.due -= 1;
          if (this.list.length < 24)
            this.list.push({ q: pole(f * 2 ** (0.9 * white())), h: pole(0.3 * f), x: 0, y: 0, z: 0, a: 0.15 + 2.6 * rnd() ** 5, t: -Math.floor(rnd() * N), k: Math.exp(-1 / (die * (0.4 + 1.4 * rnd()) * rate)) }); // prettier-ignore
        }
        const up = 2.5e-4 * rate;
        for (const o of this.list)
          for (let i = 0; i < N; i++)
            if (o.t++ >= 0) {
              o.a *= o.k;
              o.x = o.q * o.x + (1 - o.q) * white();
              o.y = o.h * o.y + (1 - o.h) * o.x;
              o.z = far * o.z + (1 - far) * (o.x - o.y);
              out[i] += 2.2 * o.a * Math.min(1, o.t / up) * o.z;
            }
        this.list = this.list.filter((o) => o.a > 1e-3);
      }
    },
    /**
     * for what no ear could hear (atoms, stars): a held chord that swells and fades, each tone two that
     * are nearly alike, so that they drift against each other
     */
    pad: class {
      ph = new Float64Array(12);
      sway = [0.11, 0.17, 0.07, 0.13, 0.19, 0.09].map((f) => drift(f));
      lp = 0;
      air = 0;
      run(out, p) {
        const { f = 110, over = [1, 1.5, 2, 3], glow = 0.3 } = p,
          q = pole(500 + 1400 * glow);
        const a = over.map((_, k) => Math.max(0, 0.55 + 0.6 * this.sway[k % 6]()) / (1 + 0.55 * k)); // prettier-ignore
        for (let i = 0; i < N; i++) {
          let y = 0;
          for (let k = 0; k < over.length && k < 6; k++) {
            const w = (TAU * f * over[k]) / rate;
            this.ph[2 * k] += w;
            this.ph[2 * k + 1] += w * 1.0035;
            y += a[k] * (Math.sin(this.ph[2 * k]) + Math.sin(this.ph[2 * k + 1])); // prettier-ignore
          }
          this.air = q * this.air + (1 - q) * white();
          this.lp = q * this.lp + (1 - q) * (y + 0.5 * glow * this.air);
          out[i] += 0.42 * this.lp;
        }
        for (let k = 0; k < 12; k++) if (this.ph[k] > 1e5) this.ph[k] %= TAU;
      }
    },
    hum: class {
      ph = 0;
      lp = 0;
      run(out, p) {
        const { f, over = [1, 0.4, 0.2], noise = 0, beat = 0 } = p,
          a = over.map((v, k) => ((k + 1) * f < 0.45 * rate ? v : 0));
        for (let i = 0; i < N; i++) {
          this.ph += f / rate;
          if (this.ph > 1e5) this.ph -= 1e5;
          const th = TAU * this.ph;
          let y = 0;
          for (let k = 0; k < a.length; k++) if (a[k]) y += a[k] * Math.sin((k + 1) * th + k * k); // prettier-ignore
          if (noise) {
            this.lp = 0.8 * this.lp + 0.2 * white();
            y += noise * this.lp * (1 + beat * Math.sin(th));
          }
          out[i] += 0.28 * y;
        }
      }
    },
  };

  // ---------------------------------------------------------------- recordings that go on
  const pace = (x, a = 0.5, b = 2) => clamp(x, a, b);
  /**
   * kind: p => [[recording, how much faster, how loud][], how much of the sum of tones is left].
   * The numbers beside the recordings are what was measured in them, Hz.
   */
  const REAL = {
    exhaust(p) {
      // bangs so slow that they are told apart come one by one, see `fire`
      if (p.steps) return [[], 0.25];
      const all = [["idle", 23.6], ["revs", 58.5], ["high", 80.8]], // prettier-ignore
        i = p.f < 58.5 ? 0 : 1,
        // between two recordings both are heard, each at the right rate
        u = clamp(Math.log(p.f / all[i][1]) / Math.log(all[i + 1][1] / all[i][1]), 0, 1), // prettier-ignore
        // the faster engine, slowed to an idle, whistles: it comes in late
        x = i ? u : clamp(1.6 * u - 0.6, 0, 1),
        g = 0.75 + 0.5 * (p.load ?? 0.5);
      return [
        [
          [all[i][0], pace(p.f / all[i][1], 0.45, 2.4), g * Math.cos(x * 1.5708)], // prettier-ignore
          [all[i + 1][0], pace(p.f / all[i + 1][1], 0.45, 2.4), g * Math.sin(x * 1.5708)], // prettier-ignore
        ],
        0.1,
      ];
    },
    motor: ({ turns = 1, load = 0.5, ring = 1400 }) => [
      // a small housing answers higher than the one recorded
      [["dc", pace((turns / 23) * clamp(ring / 1400, 0.4, 2.5) ** 0.2, 0.22, 2.6), 0.8 + 0.4 * load]], // prettier-ignore
      0.12,
    ],
    mesh: ({ f, load = 0.5 }) => [
      [["gearbox", pace(f / 360, 0.25, 2.8), 0.7 + 0.5 * load]],
      0.12,
    ],
    water({ how, r = 2e-3, slow, rush = 0, bubbles = 60 }) {
      how ??= slow ? "slosh" : rush > 0.6 ? "pipe" : bubbles > 200 ? "jet" : "tap"; // prettier-ignore
      // big bubbles are low; each recording has its own usual size of them
      const [name, size] = { pipe: ["pipe", 3e-3], jet: ["tap", 2.6e-3], fast: ["jet", 2e-3], slosh: ["slosh", 3.2e-3], stream: ["stream", 2e-3], boil: ["boil", 4e-3] }[how] ?? ["tap", 2.6e-3]; // prettier-ignore
      const at = pace((size / r) ** 0.35, 0.7, 1.45),
        // what falls or runs also breaks up into fine spray: without it a tap is one dark tone
        spray = { pipe: ["stream", 0.7, 0.8], jet: ["stream", 1, 0.75], slosh: ["stream", 0.85, 0.45] }[how]; // prettier-ignore
      return [[[name, at, spray ? 0.8 : 1], ...(spray ? [spray] : [])], 0.1];
    },
    rub({ f = 800, on = "stone", turns = 0, squeak = 0 }) {
      const [name, base] = turns ? (on === "wood" ? ["rollwood", 60] : ["rollwheel", 160]) : on === "metal" ? ["slidemetal", 1500] : on === "wood" ? ["slidewood", 900] : on === "rope" ? ["ropecreak", 400] : ["slidestone", 700], // prettier-ignore
        all = [[name, pace((f / base) ** 0.35, 0.55, 1.6), 1]];
      if (squeak > 0.15) all.push(["ropecreak", 0.8, 0.5 * squeak]);
      return [all, on === "rope" && !turns ? 0 : 0.12];
    },
    wind: ({ f, how }) =>
      how === "burner"
        ? [[["burner", 0.8, 1.1]], 0]
        : how === "fan"
          ? [[["fan", pace((f / 400) ** 0.4, 0.5, 1.7), 0.8], ["gale", 1.1, 0.5]], 0.05] // prettier-ignore
          : [[["gale", pace((f / 330) ** 0.45, 0.5, 2.4), 1.2]], 0.1],
    hum: ({ f, how, noise = 0 }) =>
      how === "pump"
        ? [[["dc", 0.55, 0.9]], 0.15]
        : f > 70 && f < 170 && !noise
          ? [[["mains", f / 100.8, 1.1]], 0.12]
          : [[], 1],
  };
  /** how loud the sum of each kind's tones is at amp 1, so that a recording takes its place as loudly */
  const LEVEL = { exhaust: 0.2, motor: 0.16, mesh: 0.15, water: 0.2, rub: 0.12, wind: 0.2, hum: 0.15 }; // prettier-ignore
  /** a recording that goes round, read twice: once is a loop that one learns by heart */
  function loop(v, name, wave, speed, gain) {
    const L = (v.loops ??= new Map()),
      o = L.get(name) ?? { at: rnd() * wave.length, g: 0, s: speed };
    L.set(name, o);
    const n = wave.length,
      k = 1 - Math.exp(-N / (rate * 0.12)),
      g0 = o.g;
    o.g += k * (gain - o.g);
    o.s += k * (speed - o.s);
    // What is only noise is read at a second place as well, so that nothing comes back in time. Not a creak: a
    // second one would fill its pauses
    const two = v.kind !== "exhaust" && v.kind !== "motor" && v.kind !== "mesh" && v.kind !== "hum" && name !== "ropecreak", // prettier-ignore
      c = two ? 0.72 : 1;
    o.b ??= (o.at + 0.43 * n) % n;
    for (let i = 0; i < N; i++) {
      const g = (g0 + ((o.g - g0) * i) / N) * c;
      let j = Math.floor(o.at),
        x = o.at - j,
        y = wave[j] + x * (wave[(j + 1) % n] - wave[j]);
      o.at += o.s;
      if (o.at >= n) o.at -= n;
      if (two) {
        j = Math.floor(o.b);
        x = o.b - j;
        y += wave[j] + x * (wave[(j + 1) % n] - wave[j]);
        o.b += o.s * 0.93;
        if (o.b >= n) o.b -= n;
      }
      line[i] += g * y;
    }
    if (gain === 0 && o.g < 1e-4) L.delete(name);
  }
  /** one voice for N samples */
  function speak(v) {
    let [list, left] = REAL[v.kind]?.(v.p) ?? [[], 1];
    list = list.filter(([name]) => takes.has(name));
    if (!list.length && !v.p.steps) left = 1;
    if (v.kind === "exhaust" && v.p.steps && !takes.has("idle")) left = 1;
    // the sum of tones runs on also when little of it is heard: it knows where the crank is
    v.gen.p = v.p;
    v.gen.run(line, v.p);
    v.left = (v.left ?? left) + 0.05 * (left - (v.left ?? left));
    for (let i = 0; i < N; i++) line[i] *= v.left;
    const breath = v.gen.breath;
    if (breath && list.length) for (let i = 0; i < N; i++) line[i] += breath[i];
    const level = LEVEL[v.kind] ?? 0.2;
    // no water runs evenly: it comes in lumps, some a second, and what sloshes also to and fro
    let lump = 1;
    if (v.kind === "water") {
      v.lump ??= [drift(7), drift(2.2)];
      lump = 10 ** ((2.2 * v.lump[0]() + (v.p.how === "slosh" || v.p.slow ? 6 : 1.5) * v.lump[1]()) / 20); // prettier-ignore
    }
    for (const name of v.loops?.keys() ?? [])
      if (!list.some((l) => l[0] === name) && takes.has(name))
        loop(v, name, takes.get(name), v.loops.get(name).s, 0);
    for (const [name, speed, gain] of list)
      loop(v, name, takes.get(name), speed, gain * level * lump);
    // single bangs, cut from the engine that idles
    if (v.bangs?.length) {
      const w = takes.get("idle");
      for (const b of v.bangs)
        for (let i = 0; i < N && b.t < b.n; i++, b.t++) {
          const x = b.t / b.n,
            j = b.from + b.t * b.s,
            q = Math.floor(j);
          line[i] += 1.6 * level * Math.min(1, x * 12) * (1 - x) ** 1.5 * (w[q] + (j - q) * (w[q + 1] - w[q])); // prettier-ignore
        }
      v.bangs = v.bangs.filter((b) => b.t < b.n);
    }
  }

  // ---------------------------------------------------------------- the way to the ear, and the mix
  const voices = new Map(),
    takes = new Map(),
    line = new Float32Array(N),
    // eight echoes of lengths that share no measure; before them two mirrors that spread each blow
    hall = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0611, 0.0677, 0.0743].map((t) => ({ b: new Float32Array(Math.round(t * rate)), i: 0, lp: 0 })), // prettier-ignore
    mirror = [0.0051, 0.0127, 0.0083].map((t) => ({ b: new Float32Array(Math.round(t * rate)), i: 0 })), // prettier-ignore
    y = new Float32Array(8);
  let hits = [],
    room = 1;
  /** which part of a one-pole wall lets through */
  const wallOf = (dull) => (dull && dull < 20000 ? pole(dull) : 0);
  const send = (v, L, R, wet, q) => {
    const pan = ((v.pan ?? 0) + 1) * (Math.PI / 4),
      l = Math.cos(pan),
      r = Math.sin(pan);
    for (let i = 0; i < N; i++) {
      let x = line[i];
      if (q) {
        v.w = q * (v.w ?? 0) + (1 - q) * x;
        x = v.w2 = q * (v.w2 ?? 0) + (1 - q) * v.w;
      }
      L[i] += l * x;
      R[i] += r * x;
      wet[i] += x;
    }
  };
  const wet = new Float32Array(N);
  function run(L, R) {
    L.fill(0);
    R.fill(0);
    wet.fill(0);
    for (const [key, v] of voices) {
      line.fill(0);
      speak(v);
      const g0 = v.g,
        // what begins and ends does so softly, in about a tenth of a second
        k = 1 - Math.exp(-N / (rate * 0.09));
      v.g += k * (v.amp - v.g);
      for (let i = 0; i < N; i++) line[i] *= g0 + ((v.g - g0) * i) / N;
      send(v, L, R, wet, wallOf(v.dull));
      if (v.amp === 0 && v.g < 1e-4) voices.delete(key);
    }
    let tones = 0;
    for (const h of hits) {
      if (h.wait >= N) {
        h.wait -= N;
        continue;
      }
      line.fill(0);
      const from = Math.max(0, h.wait);
      h.wait = 0;
      const skin = h.skin?.t < GRAINS * rate ? h.skin : null,
        raw = skin?.raw;
      skin?.fall(line, from);
      for (const m of h.modes) {
        if (++tones > MOST) m.a = 0;
        const stir = skin ? skin.stir * m.b : 0;
        const { c } = m;
        for (let i = from, t = h.t - h.from; i < N; i++, t++) {
          // it is pushed while the two touch, so it does not begin at once
          const y = m.s1 * (t < h.rise ? t / h.rise : 1);
          line[i] += y;
          const s = c * m.s1 - m.d * m.s0;
          m.s0 = m.s1;
          m.s1 = stir ? s + stir * raw[i] : s;
        }
        m.a *= m.k;
      }
      h.modes = h.modes.filter((m) => m.a > 4e-5);
      for (let i = from, t = h.t; i < N; i++, t++) {
        if (t < h.long) {
          const x = t / h.long,
            s = Math.sin(Math.PI * x);
          if (t < h.push) line[i] += h.thump * Math.sin((TAU * t) / h.push);
          h.lp = h.gq * h.lp + (1 - h.gq) * white();
          line[i] += h.grit * h.lp * (1 - x) * (x < 0.1 ? s * 3.2 : 1);
        }
        if (h.wave) {
          const x = t * h.speed,
            j = Math.floor(x);
          if (j + 1 < h.wave.length)
            line[i] += h.loud * (t < h.soft ? 0.5 - 0.5 * Math.cos((Math.PI * t) / h.soft) : 1) * (h.fade ? Math.exp(-t / (h.fade * rate)) : 1) * (h.wave[j] + (x - j) * (h.wave[j + 1] - h.wave[j])); // prettier-ignore
        }
      }
      skin?.warp(line, from);
      h.t += N - from;
      for (let i = 0; i < N; i++) line[i] *= h.gain;
      send(h, L, R, wet, wallOf(h.dull));
    }
    hits = hits.filter((h) => h.wait > 0 || h.t < h.end || h.modes.length);
    // the room: four echoes that feed one another
    if (room > 0)
      for (let i = 0; i < N; i++) {
        let x = wet[i] * room,
          s = 0;
        for (const m of mirror) {
          const z = m.b[m.i],
            v = x + 0.6 * z;
          m.b[m.i] = v;
          x = z - 0.6 * v;
          m.i = m.i + 1 < m.b.length ? m.i + 1 : 0;
        }
        for (let k = 0; k < 8; k++) s += y[k] = hall[k].b[hall[k].i];
        s /= 4;
        for (let k = 0; k < 8; k++) {
          const d = hall[k];
          // walls and air take the high tones first
          d.lp = 0.62 * d.lp + 0.38 * (y[k] - s);
          d.b[d.i] = 0.075 * x + 0.74 * d.lp;
          d.i = d.i + 1 < d.b.length ? d.i + 1 : 0;
        }
        L[i] += y[0] - y[2] + 0.7 * (y[4] - y[6]);
        R[i] += y[1] - y[3] + 0.7 * (y[5] - y[7]);
      }
  }
  const DO = {
    voice({ key, kind, p, amp, pan, dull }) {
      let v = voices.get(key);
      if (!v || v.kind !== kind) {
        if (amp === 0) return;
        v = { kind, gen: new KINDS[kind](), g: 0 };
        voices.set(key, v);
      }
      Object.assign(v, { p: p ?? v.p, amp, pan: pan ?? v.pan, dull: dull ?? v.dull }); // prettier-ignore
    },
    /** one cylinder of an engine so slow that its bangs are told one by one */
    fire({ key }) {
      const v = voices.get(key),
        w = takes.get("idle");
      v?.gen.fire?.();
      if (!v || !w || !v.p.steps) return;
      const s = 0.8 + 0.08 * white(),
        n = Math.round(0.11 * rate);
      (v.bangs ??= []).push({ t: 0, n, s, from: Math.floor(rnd() * (w.length - n * s - 2)) }); // prettier-ignore
    },
    strike({
      late = 0,
      gain = 1,
      pan = 0,
      dull,
      ring = [],
      tau = 1e-3,
      thump = 0,
      grit = 0,
      wave,
      take,
      speed = 1,
      loud = 1,
      fade = 0, // s: a recording that dies sooner than it did, as this body's own tones do
      soft = 0.0035, // s: how long a recording takes to come up
      ease = 0, // s: how long its own tones take, where a hand holds it back
      rough, // the grains of the blow: see Skin
      gone = 0, // s since the blow: only what still rings of it, in the swing it has by now
    }) {
      // prettier-ignore
      if (hits.length > 90) return;
      const from = Math.round(Math.max(0, gone - late) * rate),
        // tones that come after their blow swell in 4 ms: there is no second blow
        push = Math.max(3, gone ? 0.004 * rate : tau * rate),
        long = Math.max(push, 0.0022 * rate);
      wave ??= takes.get(take);
      // a blow that comes up slowly has lost its loudest instant: what is left of it is half that loud,
      // whichever recording it is
      if (ease && wave) {
        let top = 0;
        const n = Math.min(wave.length, 6 * soft * rate * speed);
        for (let j = 0; j < n; j++) {
          const t = j / (speed * soft * rate);
          top = Math.max(top, Math.abs(wave[j]) * (t < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * t) : 1)); // prettier-ignore
        }
        loud *= Math.min(8, 0.5 / Math.max(top, 0.01));
      }
      hits.push({
        wait: Math.round(Math.max(0, late - gone) * rate),
        t: from,
        from,
        gain,
        pan,
        dull,
        push,
        rise: Math.max(push, ease * rate),
        long,
        // what a hand sets down has no blow of its own, only what answers it
        thump: ease ? 0 : thump,
        grit:
          (ease ? 0 : grit) * Math.min(5, even(clamp(1.5 / tau, 300, 9000))),
        gq: pole(clamp(1.5 / tau, 300, 9000)),
        lp: 0,
        wave,
        speed,
        loud,
        fade,
        soft: Math.max(1, soft * rate),
        // what comes after its blow has had its grains
        skin: rough && !gone ? new Skin(rough, 0.8 * loud * !!wave + 0.5 * ring.reduce((s, r) => s + r.amp, 0)) : null, // prettier-ignore
        end: Math.max(long, wave ? wave.length / speed : 0),
        modes: ring
          .filter((r) => r.f < 0.45 * rate)
          .map(({ f, amp, die }) => {
            const w = (TAU * f) / rate,
              r = Math.exp(-1 / (die * rate));
            // y = a·rᵗ·sin(wt)
            const now = amp * r ** from;
            return { c: 2 * r * Math.cos(w), d: r * r, s0: now * Math.sin(w * from), s1: now * r * Math.sin(w * (from + 1)), a: now, b: amp * Math.sin(w), k: r ** N }; // prettier-ignore
          }),
      });
    },
    take: ({ name, wave }) => takes.set(name, wave),
    room: ({ room: r }) => (room = r),
    hush() {
      for (const v of voices.values()) v.amp = 0;
      hits = hits.filter((h) => h.wait <= 0);
      for (const h of hits) h.gain *= 0.3;
    },
  };
  return { run, tell: (m) => DO[m.do](m), N, busy: () => [voices.size, hits.length] }; // prettier-ignore
}
if (typeof module !== "undefined") module.exports = LabVoices;
