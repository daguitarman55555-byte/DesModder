/*
 * What can be worked out from readings: the tones in them (a Fourier transform) and the curve of a
 * known kind that lies nearest to them (least squares), with how sure its numbers are. Only numbers
 * go in and come out; scope.js draws. `node check-measure.mjs` compares both with known answers.
 */
const Measure = (() => {
  /** in place, for a power of two: X_k = Σ x_n e^{−2πikn/N} */
  function fft(re, im) {
    const N = re.length;
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let len = 2; len <= N; len <<= 1) {
      const half = len >> 1;
      for (let k = 0; k < half; k++) {
        const a = (-2 * Math.PI * k) / len,
          c = Math.cos(a),
          s = Math.sin(a);
        for (let i = k; i < N; i += len) {
          const j = i + half,
            x = re[j] * c - im[j] * s,
            y = re[j] * s + im[j] * c;
          re[j] = re[i] - x;
          im[j] = im[i] - y;
          re[i] += x;
          im[i] += y;
        }
      }
    }
  }
  /** the same sum for any N, in place. Bluestein: kn = (k² + n² − (k − n)²)/2 makes it a convolution */
  function dft(re, im) {
    const N = re.length;
    if (!(N & (N - 1))) return fft(re, im);
    let L = 1;
    while (L < 2 * N) L *= 2;
    const [ar, ai, br, bi] = Array.from(
        { length: 4 },
        () => new Float64Array(L)
      ),
      // k² by its remainder: the angle of a large square would lose its digits
      c = new Float64Array(N),
      s = new Float64Array(N);
    for (let k = 0, r = 0; k < N; r = (r + 2 * k + 1) % (2 * N), k++) {
      c[k] = Math.cos((Math.PI * r) / N);
      s[k] = Math.sin((Math.PI * r) / N);
      ar[k] = re[k] * c[k] + im[k] * s[k];
      ai[k] = im[k] * c[k] - re[k] * s[k];
      br[k] = c[k];
      bi[k] = s[k];
      if (k) {
        br[L - k] = c[k];
        bi[L - k] = s[k];
      }
    }
    fft(ar, ai);
    fft(br, bi);
    // the way back is the way there with the parts exchanged
    for (let k = 0; k < L; k++) {
      const x = ar[k] * br[k] - ai[k] * bi[k];
      ai[k] = ar[k] * bi[k] + ai[k] * br[k];
      ar[k] = x;
    }
    fft(ai, ar);
    for (let k = 0; k < N; k++) {
      re[k] = (ar[k] * c[k] + ai[k] * s[k]) / L;
      im[k] = (ai[k] * c[k] - ar[k] * s[k]) / L;
    }
  }
  /**
   * The readings y at the times t (rising, none missing) as amplitudes over frequency, up to half as
   * many a second as there are readings: nothing faster can be told from something slow.
   * Readings evenly apart are taken as they are. Others are joined by straight lines, which are averaged
   * over at least twice as many equal cells, so that nothing folds back into the band shown; what that
   * takes from a tone, sin(πfh)/(πfh), and what the lines take, its square for the time between
   * readings, is given back. A Hann window keeps a strong tone from covering weak ones far from it.
   * Of more than `most` readings the last are taken, all of them: leaving some out would fold.
   */
  function spectrum(t, y, most = 524288, between = true) {
    if (t.length > most) {
      t = t.slice(-most);
      y = y.slice(-most);
    }
    const m = t.length,
      long = t[m - 1] - t[0];
    if (m < 16 || !(long > 0)) return null;
    const dt = long / (m - 1);
    let even = true;
    for (let i = 1; even && i < m; i++)
      even =
        Math.abs(t[i] - t[0] - i * dt) < 1e-6 * dt + 1e-13 * Math.abs(t[i]);
    let N = m;
    if (!even) for (N = 32; N < 2 * m; ) N *= 2;
    const T = even ? m * dt : long,
      h = T / N,
      x = new Float64Array(N);
    let mean = 0;
    if (even) for (let k = 0; k < N; k++) mean += (x[k] = y[k]) / N;
    else
      for (let k = 0, i = 0; k < N; k++) {
        // the integral of the straight lines over this cell
        let a = t[0] + k * h,
          sum = 0;
        const b = k === N - 1 ? t[m - 1] : a + h,
          from = a;
        while (a < b) {
          while (i < m - 2 && t[i + 1] <= a) i++;
          const e = i >= m - 2 ? b : Math.min(b, t[i + 1]),
            slope = (y[i + 1] - y[i]) / (t[i + 1] - t[i] || 1),
            at = (x) => y[i] + slope * (x - t[i]);
          sum += ((e - a) * (at(a) + at(e))) / 2;
          a = e;
        }
        x[k] = sum / (b - from);
        mean += x[k] / N;
      }
    for (let k = 0; k < N; k++)
      x[k] =
        (x[k] - mean) *
        (1 - Math.cos((2 * Math.PI * (k + (even ? 0 : 0.5))) / N));
    /** the amplitudes at every 1/(many T) Hz: with zeros after it, the transform is read in between */
    const lines = (many) => {
      const re = new Float64Array(many * N),
        im = new Float64Array(many * N),
        A = new Float64Array(Math.floor((many * m) / 2));
      re.set(x);
      dft(re, im);
      for (let k = 1; k < A.length; k++) {
        A[k] = (2 / N) * Math.hypot(re[k], im[k]);
        if (even) continue;
        const f = (Math.PI * k) / (many * T),
          back = (d) => (f * d) / Math.sin(f * d);
        A[k] *= back(h) * back(dt) ** 2;
      }
      return A;
    };
    return {
      A: lines(1),
      // a short recording has few lines
      fine: between && m <= 32768 ? lines(4) : null,
      df: 1 / T,
      top: 1 / (2 * dt),
      even,
      mean,
      T,
    };
  }
  /**
   * The strongest lines: between the bins the shape of the window is known, so for a tone that stands
   * alone both its frequency and its amplitude come out right, not only to the nearest bin.
   */
  function peaks({ A, df }, many = 3, least = 0.02) {
    const out = [],
      top = A.reduce((a, b) => Math.max(a, b), 0);
    for (let k = 2; k < A.length - 2; k++) {
      if (!(A[k] > least * top && A[k] >= A[k - 1] && A[k] > A[k + 1]))
        continue;
      const side = A[k + 1] > A[k - 1] ? 1 : -1,
        r = A[k + side] / A[k],
        d = Math.max(0, (2 * r - 1) / (1 + r)),
        x = Math.PI * d;
      out.push({
        f: (k + side * d) * df,
        a: d ? (A[k] * x * (1 - d * d)) / Math.sin(x) : A[k],
      });
    }
    return out.sort((a, b) => b.a - a.a).slice(0, many);
  }

  // ---------------------------------------------------------------- curves
  /** solves the symmetric A x = b and gives the inverse too; null where A is singular */
  function invert(A) {
    const n = A.length,
      M = A.map((r, i) => [...r, ...r.map((_, j) => +(i === j))]);
    for (let k = 0; k < n; k++) {
      let p = k;
      for (let i = k + 1; i < n; i++)
        if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
      if (!(Math.abs(M[p][k]) > 1e-14)) return null;
      [M[k], M[p]] = [M[p], M[k]];
      const d = M[k][k];
      for (let j = 0; j < 2 * n; j++) M[k][j] /= d;
      for (let i = 0; i < n; i++) {
        const f = M[i][k];
        if (i !== k && f)
          for (let j = 0; j < 2 * n; j++) M[i][j] -= f * M[k][j];
      }
    }
    return M.map((r) => r.slice(n));
  }
  /** f(t, p) and its gradient, for a time u measured from the first reading */
  const KINDS = {
    line: {
      name: "straight line",
      n: 2,
      f: (u, [a, b]) => a + b * u,
      d: (u) => [1, u],
      start: () => [[0, 0]],
    },
    parabola: {
      name: "parabola",
      n: 3,
      f: (u, [a, b, c]) => a + b * u + c * u * u,
      d: (u) => [1, u, u * u],
      start: () => [[0, 0, 0]],
    },
    exponential: {
      name: "exponential",
      n: 3,
      f: (u, [a, b, k]) => a + b * Math.exp(-k * u),
      d: (u, [, b, k]) => {
        const e = Math.exp(-k * u);
        return [1, e, -b * u * e];
      },
      start: ({ T, y }) =>
        [0.3, 1, 3, 10, 30, -1, -3].map((s) => [
          y.at(-1),
          y[0] - y.at(-1),
          s / T,
        ]),
    },
    sine: {
      name: "sine",
      n: 4,
      f: (u, [a, s, c, w]) => a + s * Math.sin(w * u) + c * Math.cos(w * u),
      d: (u, [, s, c, w]) => {
        const S = Math.sin(w * u),
          C = Math.cos(w * u);
        return [1, S, C, u * (s * C - c * S)];
      },
      start: ({ mean, size, tones }) =>
        tones.flatMap((w) => [
          [mean, size, 0, w],
          [mean, 0, size, w],
        ]),
    },
    damped: {
      name: "sine that dies away",
      n: 5,
      f: (u, [a, s, c, w, k]) =>
        a + Math.exp(-k * u) * (s * Math.sin(w * u) + c * Math.cos(w * u)),
      d: (u, [, s, c, w, k]) => {
        const e = Math.exp(-k * u),
          S = e * Math.sin(w * u),
          C = e * Math.cos(w * u);
        return [1, S, C, u * (s * C - c * S), -u * (s * S + c * C)];
      },
      start: ({ mean, size, tones, T }) =>
        tones.flatMap((w) =>
          [0, 1, 4].flatMap((k) => [
            [mean, size, 0, w, k / T],
            [mean, 0, size, w, k / T],
          ])
        ),
    },
  };
  /**
   * Least squares by Levenberg and Marquardt, from several starts. ± is one standard error: from the
   * scatter about the curve and the curvature of the sum of squares. Neighbouring readings of a motion
   * scatter together, not each by itself, so they count for fewer: as many as their correlation says.
   */
  function fit(kind, t, y, most = 800) {
    const K = KINDS[kind];
    if (t.length < K.n + 2) return null;
    const step = Math.max(1, (t.length - 1) / (most - 1)),
      us = [],
      ys = [];
    for (let x = 0; Math.round(x) < t.length; x += step) {
      us.push(t[Math.round(x)] - t[0]);
      ys.push(y[Math.round(x)]);
    }
    const m = us.length,
      T = us[m - 1],
      mean = ys.reduce((a, b) => a + b, 0) / m,
      total = ys.reduce((s, v) => s + (v - mean) ** 2, 0),
      // lengths and times near 1 while it searches
      unit = Math.sqrt(total / m) || Math.abs(mean) || 1,
      us1 = us.map((u) => u / T),
      ys1 = ys.map((v) => (v - mean) / unit);
    let tones = [];
    if (kind === "sine" || kind === "damped") {
      const s = spectrum(t, y, undefined, false);
      if (s) tones = peaks(s, 2, 0.2).map((p) => 2 * Math.PI * p.f * T);
      // fewer than two swings make no line of their own
      tones.push(1.5, 3, 5, 8, 12);
    }
    const sum = (p) => {
      let s = 0;
      for (let i = 0; i < m; i++) s += (ys1[i] - K.f(us1[i], p)) ** 2;
      return s;
    };
    const normal = (p) => {
      const A = Array.from({ length: K.n }, () => new Array(K.n).fill(0)),
        b = new Array(K.n).fill(0);
      for (let i = 0; i < m; i++) {
        const g = K.d(us1[i], p),
          r = ys1[i] - K.f(us1[i], p);
        for (let j = 0; j < K.n; j++) {
          b[j] += g[j] * r;
          for (let k = 0; k < K.n; k++) A[j][k] += g[j] * g[k];
        }
      }
      return [A, b];
    };
    let best = null;
    for (const p0 of K.start({ T: 1, y: ys1, mean: 0, size: 1.4, tones })) {
      let p = p0,
        s = sum(p),
        lam = 1e-3;
      for (let k = 0; k < 80 && lam < 1e12; k++) {
        const [A, b] = normal(p),
          C = invert(
            A.map((r, i) =>
              r.map((x, j) => (i === j ? x * (1 + lam) + 1e-13 : x))
            )
          );
        if (!C) break;
        const next = p.map(
            (x, i) => x + C[i].reduce((q, c, j) => q + c * b[j], 0)
          ),
          s1 = sum(next);
        if (s1 < s) {
          const done = s - s1 < 1e-13 * s;
          p = next;
          s = s1;
          lam /= 9;
          if (done) break;
        } else lam *= 7;
      }
      if (Number.isFinite(s) && (!best || s < best.s)) best = { p, s };
    }
    if (!best) return null;
    const { p } = best,
      res = us1.map((u, i) => ys1[i] - K.f(u, p));
    // how far neighbours scatter together: 1 + 2Σρ, up to where ρ is first none
    let along = 1;
    if (best.s > 0)
      for (let k = 1; k < m / 2; k++) {
        let r = 0;
        for (let i = k; i < m; i++) r += res[i] * res[i - k];
        if (!(r > 0)) break;
        along += (2 * r) / best.s;
      }
    const C = invert(normal(p)[0]);
    if (!C) return null;
    const v = (best.s / Math.max(1, m - K.n)) * along;
    return {
      kind,
      t0: t[0],
      T,
      ...scaleBack(kind, p, C, v, { mean, unit, T, t0: t[0] }),
      rms: unit * Math.sqrt(best.s / m),
      r2: total > 0 ? 1 - (best.s * unit * unit) / total : null,
      used: m,
    };
  }
  /**
   * From the search's own scales to the numbers people use, each [name, value, ± , unit by powers of
   * the graph's unit and of seconds], and the curve as a formula of t.
   */
  function scaleBack(kind, p, C, v, { mean, unit, T, t0 }) {
    // what is only the rounding of the sum is nothing
    const middle = (a) =>
      Math.abs(mean + unit * a) < 1e-12 * unit ? 0 : mean + unit * a;
    /** g: how the number changes with each of p; its error follows from all of them together */
    const off = (g) =>
        Math.sqrt(
          Math.max(
            0,
            v *
              g.reduce(
                (s, a, i) => s + g.reduce((r, b, j) => r + a * b * C[i][j], 0),
                0
              )
          )
        ),
      s = (x, n = 10) => {
        const w = +x.toPrecision(n);
        return w < 0 ? `(${w})` : `${w}`;
      },
      since = t0 ? `(t-${s(t0, 12)})` : "t";
    if (kind === "line" || kind === "parabola") {
      // about t = 0, as one writes it
      const [a, b, c = 0] = p,
        z = -t0 / T,
        G = [
          [1, z, z * z],
          [0, 1 / T, (2 * z) / T],
          [0, 0, 2 / (T * T)],
        ].map((g) => g.slice(0, p.length).map((x) => x * unit)),
        A = mean + unit * (a + b * z + c * z * z),
        B = (unit * (b + 2 * c * z)) / T,
        D = (2 * unit * c) / (T * T);
      const values = [
        ["value at t = 0", A, off(G[0]), [1, 0]],
        [kind === "line" ? "slope" : "slope at t = 0", B, off(G[1]), [1, -1]],
      ];
      if (kind === "parabola")
        values.push(["slope grows by", D, off(G[2]), [1, -2]]);
      return {
        values,
        text: `${s(mean + unit * a)}+${s((unit * b) / T)}*${since}${c ? `+${s(D / 2)}*${since}^2` : ""}`,
      };
    }
    if (kind === "exponential") {
      const [a, b, k] = p;
      return {
        values: [
          ["goes to", middle(a), unit * off([1, 0, 0]), [1, 0]],
          ["starts from there by", unit * b, unit * off([0, 1, 0]), [1, 0]],
          ["time constant", T / k, (T / (k * k)) * off([0, 0, 1]), [0, 1]],
        ],
        text: `${middle(a) ? `${s(middle(a))}+` : ""}${s(unit * b)}*exp(${s(-k / T)}*${since})`,
      };
    }
    const [a, S, Q, w, k = 0] = p,
      size = Math.hypot(S, Q),
      pad = kind === "damped" ? [0] : [],
      values = [
        ["middle", middle(a), unit * off([1, 0, 0, 0, ...pad]), [1, 0]],
        [
          kind === "damped" ? "amplitude at the start" : "amplitude",
          unit * size,
          unit * off([0, S / size, Q / size, 0, ...pad]),
          [1, 0],
        ],
        ["ω", Math.abs(w) / T, off([0, 0, 0, 1 / T, ...pad]), [0, -1]],
        [
          "period",
          (2 * Math.PI * T) / Math.abs(w),
          ((2 * Math.PI * T) / (w * w)) * off([0, 0, 0, 1, ...pad]),
          [0, 1],
        ],
      ];
    if (kind === "damped")
      values.push([
        "falls to 1/e in",
        T / k,
        (T / (k * k)) * off([0, 0, 0, 0, 1]),
        [0, 1],
      ]);
    const wave = `sin(${s(w / T, 12)}*${since}+${s(Math.atan2(Q, S))})`;
    return {
      values,
      text: `${middle(a) ? `${s(middle(a))}+` : ""}${s(unit * size)}*${kind === "damped" ? `exp(${s(-k / T)}*${since})*` : ""}${wave}`,
    };
  }
  return { fft, dft, spectrum, peaks, fit, KINDS };
})();
