/*
 * The sound of a film. A page tells its generators (../acoustics-voices.js) what to play, by messages; in a
 * film these are written down with the time of the film at which they came, and played here afterwards by
 * the same generators. So sound and picture keep together to one picture, however slowly it was filmed.
 * A film that is shown faster has its sounds sooner, not squeezed: each is as long and as high as it is.
 */
const fs = require("fs"),
  path = require("path"),
  LabVoices = require("../acoustics-voices.js");
const RATE = 48000;

/** in the page, before anything of it runs, after pageClock: what stands in for the sound card */
function pageSound() {
  const Real = window.OfflineAudioContext,
    text = (m) =>
      JSON.stringify(m, (_, v) => {
        if (!ArrayBuffer.isView(v)) return v;
        const b = new Uint8Array(Float32Array.from(v).buffer);
        let s = "";
        for (let i = 0; i < b.length; i += 8192)
          s += String.fromCharCode(...b.subarray(i, i + 8192));
        return { wave64: btoa(s) };
      });
  window.__tape = [];
  const node = (more) => ({ connect: (to) => to, disconnect() {}, ...more }),
    param = () => ({
      value: 0,
      setTargetAtTime: (v) => {
        window.__tape.push(text([{ do: "volume", v }]));
      },
    });
  window.AudioContext = class {
    sampleRate = 48000;
    destination = node();
    audioWorklet = { addModule: async () => {} };
    get currentTime() {
      return performance.now() / 1000;
    }
    async resume() {}
    async suspend() {}
    createGain = () => node({ gain: param() });
    createDynamicsCompressor = () =>
      node(
        Object.fromEntries(
          ["threshold", "ratio", "attack", "release", "knee"].map((k) => [
            k,
            param(),
          ])
        )
      );
    createBiquadFilter = () =>
      node({ frequency: param(), Q: param(), gain: param() });
    decodeAudioData = (b) => new Real(1, 1, 48000).decodeAudioData(b);
  };
  window.AudioWorkletNode = class {
    port = { postMessage: (m) => window.__tape.push(text(m)) };
    connect = (to) => to;
  };
}

/**
 * What the page's two filters do (../acoustics.js, "ease" and "air"): the biquads of the Web Audio
 * standard, as numbers [b0, b1, b2, a1, a2] over a0
 */
const FILTERS = (() => {
  const turn = (f) => (2 * Math.PI * f) / RATE,
    over = (l, a0) => l.map((v) => v / a0);
  const bell = (f, Q, dB) => {
    const A = 10 ** (dB / 40),
      a = Math.sin(turn(f)) / (2 * Q),
      c = -2 * Math.cos(turn(f));
    return over([1 + a * A, c, 1 - a * A, c, 1 - a / A], 1 + a / A);
  };
  const shelf = (f, dB) => {
    const A = 10 ** (dB / 40),
      c = Math.cos(turn(f)),
      r = 2 * Math.sqrt(A) * (Math.sin(turn(f)) / 2) * Math.SQRT2,
      [p, m] = [A + 1, A - 1];
    return over(
      [A * (p + m * c + r), -2 * A * (m + p * c), A * (p + m * c - r), 2 * (m - p * c), p - m * c - r], // prettier-ignore
      p - m * c + r
    );
  };
  return [bell(3200, 0.8, -4), shelf(5200, -7)];
})();
/** one of them, for one ear */
const filter = ([b0, b1, b2, a1, a2]) => {
  let [s, t] = [0, 0];
  return (x) => {
    const y = b0 * x + s;
    s = b1 * x - a1 * y + t;
    t = b2 * x - a2 * y;
    return y;
  };
};

/**
 * tape: [seconds of the page, text of the messages][]; writes `s` seconds of film, in which the page went
 * `faster`, as a wave file. All of it is made louder or softer by one number, so that loud stays loud.
 */
function play(tape, s, file, faster = 1) {
  const V = LabVoices(RATE),
    n = V.N,
    all = Math.ceil((s * RATE) / n),
    L = new Float32Array(n),
    R = new Float32Array(n),
    whole = [new Float32Array(all * n), new Float32Array(all * n)];
  const back = (_, v) =>
    v?.wave64 === undefined
      ? v
      : new Float32Array(new Uint8Array(Buffer.from(v.wave64, "base64")).buffer); // prettier-ignore
  const ears = [0, 1].map(() => FILTERS.map(filter)),
    through = (ear, x) => ears[ear].reduce((v, f) => f(v), x);
  let at = 0,
    aim = 0,
    vol = 0,
    press = 0,
    top = 0;
  for (let c = 0; c < all; c++) {
    while (at < tape.length && tape[at][0] / faster <= (c * n) / RATE) {
      for (const m of JSON.parse(tape[at][1], back))
        if (m.do === "volume") aim = m.v;
        else V.tell(m.late ? { ...m, late: m.late / faster } : m);
      at++;
    }
    L.fill(0);
    R.fill(0);
    V.run(L, R);
    for (let i = 0; i < n; i++) {
      vol += (aim - vol) / (0.05 * RATE);
      const l = through(0, L[i] * vol),
        r = through(1, R[i] * vol),
        a = Math.max(Math.abs(l), Math.abs(r));
      // what the page's own limiter does, gently, above -16 dB
      press += (a - press) / ((a > press ? 0.006 : 0.2) * RATE);
      const g = press > 0.16 ? (press / 0.16) ** (1 / 4 - 1) : 1;
      whole[0][c * n + i] = l * g;
      whole[1][c * n + i] = r * g;
      top = Math.max(top, a * g);
    }
  }
  // the loudest twentieth of its seconds comes to -21 dB, and no peak to the edge
  const seconds = Math.ceil((all * n) / RATE),
    heard = new Float64Array(seconds);
  for (let i = 0; i < all * n; i++)
    heard[Math.floor(i / RATE)] += (whole[0][i] ** 2 + whole[1][i] ** 2) / 2 / RATE; // prettier-ignore
  // and its very loudest to -16 dB: a film that is mostly building would make its one engine roar
  const most = Math.max(...heard) ** 0.5,
    loudest =
      Float64Array.from(heard).sort()[Math.floor(0.95 * (seconds - 1))] ** 0.5,
    gain = Math.min(
      4,
      0.09 / (loudest || 1),
      0.16 / (most || 1),
      1.6 / (top || 1)
    ),
    // soft above 0.6: a peak is rounded, not cut
    round = (x) => {
      const a = Math.abs(x);
      return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); // prettier-ignore
    },
    out = Buffer.alloc(44 + all * n * 4);
  for (let i = 0; i < all * n; i++)
    for (const k of [0, 1])
      out.writeInt16LE(Math.round(32767 * round(gain * whole[k][i])), 44 + i * 4 + 2 * k); // prettier-ignore
  out.write("RIFF", 0);
  out.writeUInt32LE(out.length - 8, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(RATE, 24);
  out.writeUInt32LE(RATE * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(out.length - 44, 40);
  fs.writeFileSync(file, out);
  const loud = Array.from(heard, (h) => 10 * Math.log10(h * gain ** 2 + 1e-12));
  return { top: Math.min(0.95, top * gain), loud };
}
module.exports = { pageSound, play };
