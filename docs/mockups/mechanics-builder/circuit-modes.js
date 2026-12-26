/*
 * How the circuit on the sheet answers in time: its own swings and time constants, and what a source
 * that swings sees of it.
 *
 * Nothing of the circuit is modelled again here. One implicit step of the solver takes what coils,
 * capacitors and flywheels held, y, to y' = (I − hA)⁻¹(y + h·b), where A is the circuit made straight
 * around where it is now. Asking the solver how y' leans on y gives R = (I − hA)⁻¹ itself. An
 * eigenvalue ρ of R is a pole of the circuit, λ = (1 − 1/ρ)/h, whatever the parts are; a loop of
 * capacitors, which answers at once, gives ρ = 0 and is left out as such.
 */
const CircuitModes = (() => {
  const Circuit_ =
    typeof Circuit === "undefined" ? require("./circuit-core.js") : Circuit;
  const H = 1e-3, // any length does: poles 10 orders quicker and slower than this still come out
    MOST = 40;
  const C = {
    mul: ([a, b], [c, d]) => [a * c - b * d, a * d + b * c],
    div: ([a, b], [c, d]) => {
      const q = c * c + d * d;
      return [(a * c + b * d) / q, (b * c - a * d) / q];
    },
    abs: ([a, b]) => Math.hypot(a, b),
  };
  /** M x = b in complex numbers, by elimination with pivots; M is used up */
  function solve(M, b) {
    const n = b.length;
    for (let k = 0; k < n; k++) {
      let p = k;
      for (let i = k + 1; i < n; i++)
        if (C.abs(M[i][k]) > C.abs(M[p][k])) p = i;
      [M[k], M[p]] = [M[p], M[k]];
      [b[k], b[p]] = [b[p], b[k]];
      if (!C.abs(M[k][k])) M[k][k] = [1e-300, 0];
      for (let i = k + 1; i < n; i++) {
        const f = C.div(M[i][k], M[k][k]);
        if (!f[0] && !f[1]) continue;
        for (let j = k; j < n; j++) {
          const x = C.mul(f, M[k][j]);
          M[i][j] = [M[i][j][0] - x[0], M[i][j][1] - x[1]];
        }
        const x = C.mul(f, b[k]);
        b[i] = [b[i][0] - x[0], b[i][1] - x[1]];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let j = i + 1; j < n; j++) {
        const x = C.mul(M[i][j], b[j]);
        s = [s[0] - x[0], s[1] - x[1]];
      }
      b[i] = C.div(s, M[i][i]);
    }
    return b;
  }
  /** eigenvalues of a real matrix: made nearly triangular, then the QR steps of Francis (EISPACK hqr) */
  function eigen(A) {
    const n = A.length,
      a = A.map((r) => [...r]),
      out = [];
    for (let m = 1; m < n - 1; m++) {
      let x = 0,
        i = m;
      for (let j = m; j < n; j++)
        if (Math.abs(a[j][m - 1]) > Math.abs(x)) [x, i] = [a[j][m - 1], j];
      if (i !== m) {
        [a[i], a[m]] = [a[m], a[i]];
        for (const r of a) [r[i], r[m]] = [r[m], r[i]];
      }
      if (!x) continue;
      for (i = m + 1; i < n; i++) {
        const y = a[i][m - 1] / x;
        if (!y) continue;
        for (let j = 0; j < n; j++) a[i][j] -= y * a[m][j];
        for (let j = 0; j < n; j++) a[j][m] += y * a[j][i];
        a[i][m - 1] = 0;
      }
    }
    let norm = 0;
    for (let i = 0; i < n; i++)
      for (let j = Math.max(i - 1, 0); j < n; j++) norm += Math.abs(a[i][j]);
    const sign = (x, y) => (y >= 0 ? Math.abs(x) : -Math.abs(x));
    let nn = n - 1,
      t = 0,
      its = 0;
    while (nn >= 0) {
      let l;
      {
        for (l = nn; l >= 1; l--) {
          const s = Math.abs(a[l - 1][l - 1]) + Math.abs(a[l][l]) || norm;
          if (Math.abs(a[l][l - 1]) <= 1e-17 * s) {
            a[l][l - 1] = 0;
            break;
          }
        }
        l = Math.max(l, 0);
        let x = a[nn][nn];
        if (l === nn) {
          out.push([x + t, 0]);
          nn--;
          its = 0;
        } else {
          let y = a[nn - 1][nn - 1],
            w = a[nn][nn - 1] * a[nn - 1][nn];
          if (l === nn - 1) {
            const p = 0.5 * (y - x),
              q = p * p + w,
              z = Math.sqrt(Math.abs(q));
            x += t;
            if (q >= 0) {
              const v = p + sign(z, p);
              out.push([x + v, 0], [v ? x - w / v : x + v, 0]);
            } else out.push([x + p, z], [x + p, -z]);
            nn -= 2;
            its = 0;
          } else {
            if (its === 90) return null;
            if (its && its % 10 === 0) {
              t += x;
              for (let i = 0; i <= nn; i++) a[i][i] -= x;
              const s = Math.abs(a[nn][nn - 1]) + Math.abs(a[nn - 1][nn - 2]);
              y = x = 0.75 * s;
              w = -0.4375 * s * s;
            }
            its++;
            let m, p, q, r, z;
            for (m = nn - 2; m >= l; m--) {
              z = a[m][m];
              r = x - z;
              const s = y - z;
              p = (r * s - w) / a[m + 1][m] + a[m][m + 1];
              q = a[m + 1][m + 1] - z - r - s;
              r = a[m + 2][m + 1];
              const k = Math.abs(p) + Math.abs(q) + Math.abs(r);
              p /= k;
              q /= k;
              r /= k;
              if (m === l) break;
              const u = Math.abs(a[m][m - 1]) * (Math.abs(q) + Math.abs(r)),
                v =
                  Math.abs(p) *
                  (Math.abs(a[m - 1][m - 1]) +
                    Math.abs(z) +
                    Math.abs(a[m + 1][m + 1]));
              if (u <= 1e-17 * v) break;
            }
            for (let i = m + 2; i <= nn; i++) {
              a[i][i - 2] = 0;
              if (i !== m + 2) a[i][i - 3] = 0;
            }
            for (let k = m; k <= nn - 1; k++) {
              if (k !== m) {
                p = a[k][k - 1];
                q = a[k + 1][k - 1];
                r = k !== nn - 1 ? a[k + 2][k - 1] : 0;
                x = Math.abs(p) + Math.abs(q) + Math.abs(r);
                if (x) {
                  p /= x;
                  q /= x;
                  r /= x;
                }
              }
              const s = sign(Math.sqrt(p * p + q * q + r * r), p);
              if (!s) continue;
              if (k === m) {
                if (l !== m) a[k][k - 1] = -a[k][k - 1];
              } else a[k][k - 1] = -s * x;
              p += s;
              x = p / s;
              y = q / s;
              z = r / s;
              q /= p;
              r /= p;
              for (let j = k; j <= nn; j++) {
                p = a[k][j] + q * a[k + 1][j];
                if (k !== nn - 1) {
                  p += r * a[k + 2][j];
                  a[k + 2][j] -= p * z;
                }
                a[k + 1][j] -= p * y;
                a[k][j] -= p * x;
              }
              const end = nn < k + 3 ? nn : k + 3;
              for (let i = l; i <= end; i++) {
                p = x * a[i][k] + y * a[i][k + 1];
                if (k !== nn - 1) {
                  p += z * a[i][k + 2];
                  a[i][k + 2] -= p * r;
                }
                a[i][k + 1] -= p * q;
                a[i][k] -= p;
              }
            }
          }
        }
      }
    }
    return out;
  }

  /**
   * Coils that share flux: each starts its step with y − P(y′ − y) in the place of y, Pᵢⱼ = Mᵢⱼ/Lᵢ.
   * So y′ = R₀(y − P(y′ − y)) + b, which gives R = (1 + R₀P)⁻¹R₀(1 + P), and the voltages follow.
   */
  function sharing({ mutual: { list, M } }, out) {
    const { states, to } = out,
      R0 = out.R,
      V0 = out.Vs,
      n = states.length,
      at = states.map(({ c, turns }) => (turns ? -1 : list.indexOf(c))),
      P = at.map((i, a) =>
        at.map((j) => (i < 0 || j < 0 ? 0 : M[i][j] / states[a].worth))
      ),
      one = (i, j) => +(i === j),
      times = (A, X) =>
        A.map((r) =>
          X[0].map((_, j) => r.reduce((s, x, k) => s + x * X[k][j], 0))
        ),
      R0P = times(R0, P),
      undo = (b) =>
        solve(
          R0P.map((r, i) => r.map((x, j) => [x + one(i, j), 0])),
          b.map((x) => [x, 0])
        ).map(([x]) => x),
      right = R0.map((r, i) => r.map((x, j) => x + R0P[i][j]));
    const cols = right[0].map((_, j) => undo(right.map((r) => r[j])));
    out.R = states.map((_, i) => cols.map((c) => c[i]));
    // what each state really starts with, for one of them raised by one
    const PR = times(P, out.R),
      mix = (w) =>
        V0[0].map((_, k) => V0.reduce((s, v, i) => s + v[k] * w[i], 0));
    out.Vs = states.map((_, j) =>
      mix(states.map((_, i) => one(i, j) + P[i][j] - PR[i][j]))
    );
    out.to = (c) => {
      const { V, y } = to(c),
        x = undo(y),
        less = mix(P.map((r) => r.reduce((s, p, k) => s + p * x[k], 0)));
      return { V: V.map((v, k) => v - less[k]), y: x };
    };
  }
  /** R, and how every joint's voltage leans on what is held; null if too much is held */
  function straight(B) {
    const inside = new Set(B.solved.flatMap((I) => I.comps)),
      held = B.comps.filter((c) => c.S.y !== undefined && inside.has(c)),
      states = [
        ...held.map((c) => ({
          c,
          worth: c.type === "capacitor" ? c.props.C : c.props.L,
        })),
        ...held
          .filter((c) => c.S.own)
          .map((c) => ({ c, turns: true, worth: c.S.own.J })),
      ],
      n = states.length;
    if (!n || n > MOST)
      return n ? null : { states, R: [], Vs: [], to: () => null };
    // solved once more where it is now, so that every slope is that of this moment
    const V0 = B.V.slice(),
      kept = [...inside].map((c) => [c.S, { ...c.S }]),
      base = new Map();
    for (const c of held) {
      const { S, props: p } = c;
      base.set(c, S.y - H * S.f);
      if (S.own)
        S.omBase = S.om - (H * (p.K * S.y + S.own.T - p.b * S.om)) / S.own.J;
    }
    for (const I of B.solved) I.dirty = true;
    B.general = true; // its matrices are wanted after it
    B.stage(H, B.t, base);
    B.general = false;
    const island = new Map(B.solved.flatMap((I) => I.nets.map((k) => [k, I])));
    /** the voltages that a current s from joint a to joint b makes */
    const push = (list) => {
      const out = new Float64Array(B.nets),
        touched = new Map();
      for (const [net, i] of list) {
        const I = island.get(net);
        if (!I?.ready) continue;
        if (!touched.has(I)) touched.set(I, new Float64Array(I.n));
        touched.get(I)[B.where[net]] += i;
      }
      for (const [I, x] of touched) {
        I.M.solve(x);
        I.nets.forEach((k, i) => (out[k] = x[i]));
      }
      return out;
    };
    /** what a coil makes of its voltage: [1/k, H/L/k, the speed's pull, s] */
    const coil = (c) => {
      const { L, K = 0, R, r } = c.props,
        s = c.S.own ? B.shaft(c, H)[1] : 0,
        k = 1 + (H * ((R ?? r ?? 0) + K * K * s)) / L;
      return { k, g: H / L / k, K, s };
    };
    /** every state after the step, for these voltages and one state's own share */
    const after = (V, own) =>
      states.map(({ c, turns }, i) => {
        const v = V[c.n[0]] - V[c.n[1]];
        if (c.type === "capacitor") return v;
        const { k, g, K, s } = coil(c),
          j = states.findIndex((q) => q.turns && q.c === c),
          w0 = own === j && j >= 0 ? (s * c.S.own.J) / H : 0,
          y =
            (own === states.findIndex((q) => !q.turns && q.c === c)
              ? 1 / k
              : 0) +
            g * (v - K * w0);
        void i;
        return turns ? w0 + s * K * y : y;
      });
    const Vs = states.map(({ c, turns }) => {
      const [a, b] = c.n;
      let s;
      if (c.type === "capacitor") s = -c.props.C / H;
      else {
        const { k, g, K, s: q } = coil(c);
        s = turns ? -g * K * ((q * c.S.own.J) / H) : 1 / k;
      }
      return push([
        [a, -s],
        [b, s],
      ]);
    });
    const cols = Vs.map((V, j) => after(V, j)),
      R = states.map((_, i) => cols.map((col) => col[i]));
    /** a source of one volt: the voltages and the states it makes in one step */
    const to = (c) => {
      const V = push([
        [c.n[0], 1 / c.props.r],
        [c.n[1], -1 / c.props.r],
      ]);
      return { V, y: after(V, -1) };
    };
    const out = { states, R, Vs, to };
    if (B.mutual) sharing(B, out);
    out.done = () => {
      B.V.set(V0);
      for (const [S, was] of kept) {
        for (const k of Object.keys(S)) if (!(k in was)) delete S[k];
        Object.assign(S, was);
      }
      for (const I of B.solved) I.dirty = true;
    };
    return out;
  }
  /**
   * The circuit's own ways to change, slowest first: {re, im, who: [[part, share, turns]]}, with
   * V ∝ e^{(re + i·im)t}. `still`: how many keep what they have; `quick`: how many answer at once.
   */
  function modes(B) {
    const M = straight(B);
    if (!M) return null;
    if (!M.states.length) return { list: [], still: 0, quick: 0 };
    M.done();
    const { states, R } = M,
      n = states.length,
      // by the square root of its energy, so that volts and amperes can be compared
      sc = states.map((s) => Math.sqrt(s.worth)),
      A = R.map((r, i) => r.map((x, j) => (x * sc[i]) / sc[j])),
      roots = eigen(A);
    if (!roots) return null;
    const out = { list: [], still: 0, quick: 0 };
    for (const [a, b] of roots) {
      if (b < 0) continue;
      const size = Math.hypot(a, b);
      if (size < 1e-11) {
        out.quick++;
        continue;
      }
      if (Math.hypot(1 - a, b) < 1e-11) {
        out.still++;
        continue;
      }
      const [x, y] = C.div([1, 0], [a, b]),
        m = { re: (1 - x) / H, im: -y / H };
      // longer than a day: the solver's own trace of a leak, not the circuit's
      if (Math.hypot(m.re, m.im) < 1e-5) {
        out.still++;
        continue;
      }
      // its shape: the vector that R only stretches
      let v = states.map((_, i) => [1 / (1.3 + i), 0]);
      for (let k = 0; k < 3; k++) {
        v = solve(
          A.map((r, i) =>
            r.map((x, j) =>
              i === j ? [x - a * (1 + 1e-9), -b * (1 + 1e-9)] : [x, 0]
            )
          ),
          v
        );
        const big = Math.max(...v.map(C.abs));
        v = v.map(([p, q]) => [p / big, q / big]);
      }
      const E = v.map((x) => C.abs(x) ** 2),
        sum = E.reduce((s, x) => s + x, 0);
      m.who = states
        .map((s, i) => [s.c, E[i] / sum, !!s.turns])
        .sort((p, q) => q[1] - p[1]);
      out.list.push(m);
    }
    void n;
    out.list.sort((p, q) => Math.abs(p.re) - Math.abs(q.re));
    return out;
  }
  /**
   * Steady swings from one source alone, everything else still: {Z: [R, X] that it feels, its own
   * resistance included, I: its current, V: [re, im] of each joint}, as tops, not rms.
   */
  const swings = (B, c, f = c.props.f) => sweep(B, c)?.(f) ?? null;
  /** the same for any beat, with the circuit made straight only once: a function of f */
  function sweep(B, c) {
    const M = straight(B);
    if (!M) return null;
    const u = c.props.eps;
    // with nothing held there is no matrix yet: a resistance is all there is
    if (!M.states.length) return null;
    const one = M.to(c);
    M.done();
    return (f) => at(B, c, M, one, u, 2 * Math.PI * f);
  }
  function at(B, c, M, one, u, w) {
    // (I − R + iωH·R) x = what the source adds in one step
    const x = solve(
        M.R.map((r, i) => r.map((q, j) => [(i === j ? 1 : 0) - q, w * H * q])),
        one.y.map((q) => [q * u, 0])
      ),
      from = x.map((q) => C.mul(q, [1, -w * H])),
      V = Array.from({ length: B.nets }, (_, k) => {
        let re = one.V[k] * u,
          im = 0;
        M.Vs.forEach((v, j) => {
          re += v[k] * from[j][0];
          im += v[k] * from[j][1];
        });
        return [re, im];
      }),
      [a, b] = c.n,
      I = [
        (u - V[a][0] + V[b][0]) / c.props.r,
        (-V[a][1] + V[b][1]) / c.props.r,
      ];
    return { Z: C.div([u, 0], I), I, V, x, states: M.states };
  }
  /** the first swing that this many steps a second cannot draw: {f, who} or {f, source}, or null */
  function tooQuick(B, steps) {
    for (const c of B.acs ?? [])
      if (12 * c.props.f > steps) return { f: c.props.f, source: c };
    const m = modes(B)?.list.find(
      (m) =>
        (12 * Math.abs(m.im)) / (2 * Math.PI) > steps &&
        Math.abs(m.im) > 0.5 * Math.abs(m.re) // or it is gone before it has swung
    );
    return m ? { f: m.im / (2 * Math.PI), who: m.who } : null;
  }
  return { modes, swings, sweep, tooQuick, eigen };
})();
if (typeof module !== "undefined") module.exports = CircuitModes;
