/*
 * The precise mode's worker: rebuilds the system from the parts, then runs
 * the double-double integrator (or the rest-state and mode search) off the
 * page's thread, so the graph keeps moving while it works.
 */
importScripts(`engine.js?${Date.now()}`, `chaos.js?${Date.now()}`);
const E = MechEngine;
const DD = E.DD;
const str = (x, n = 22) => DD.toString(x, n);

onmessage = ({ data }) => {
  try {
    const sys = E.derive(data.parts, data.g, data.env);
    const P = E.program(sys);
    const n = P.n;
    if (
      data.kind !== "modes" &&
      !(data.rate > 0 && data.T > 0 && data.T * data.rate < 1e9)
    )
      throw new Error("no number of steps can be made of this time and rate");
    // one count for both
    const N = Math.ceil(data.T * data.rate - 1e-6);
    if (data.kind === "run") {
      const y0 = [
        ...data.q.map((v) => [v, 0]),
        ...data.w.map((v) => [v, 0]),
        [0, 0],
        [0, 0],
        [data.t0 ?? 0, 0],
      ];
      let last = 0;
      const progress = (share) => (t) => {
        const now = Date.now();
        if (now - last > 200) {
          last = now;
          postMessage({
            kind: "progress",
            share: share[0] + share[1] * (t / data.T),
          });
        }
      };
      // the page's own integrator over the same time, to compare
      const live = Float64Array.from(data.q),
        lw = Float64Array.from(data.w);
      P.clock.t = data.t0 ?? 0;
      P.setTime(P.clock.t);
      for (let i = 0; i < N; i++) P.rk4(live, lw, data.T / N);
      // the second run allows 1000 times the error and starts with another step, so what the two
      // agree on is what the worse of them has right: the answer shown is the better one
      const A = E.ddGBS(P, y0, data.T, 1e-25, progress([0, 0.6]), 0.02);
      const B = E.ddGBS(P, y0, data.T, 1e-22, progress([0.6, 0.4]), 0.0137);
      const E0 = P.ddAux(y0.slice(0, n), y0.slice(n, 2 * n)).E;
      const E1 = P.ddAux(A.y.slice(0, n), A.y.slice(n, 2 * n)).E;
      const balance = DD.add(
        DD.sub(DD.sub(E1, E0), A.y[2 * n]),
        A.y[2 * n + 1]
      );
      // decimal places, as asked: −log10 of the absolute disagreement
      const digits = A.y.slice(0, 2 * n).map((v, i) => {
        const diff = Math.abs(DD.toNumber(DD.sub(v, B.y[i])));
        return diff === 0 ? 30 : Math.min(30, Math.floor(-Math.log10(diff)));
      });
      postMessage({
        kind: "run",
        T: data.T,
        q: A.y.slice(0, n).map((v) => str(v)),
        w: A.y.slice(n, 2 * n).map((v) => str(v)),
        qNum: A.y.slice(0, n).map(DD.toNumber),
        wNum: A.y.slice(n, 2 * n).map(DD.toNumber),
        digits,
        live: Array.from(live),
        liveW: Array.from(lw),
        rate: N / data.T,
        energy: str(E1),
        workIn: str(A.y[2 * n], 12),
        workLost: str(A.y[2 * n + 1], 12),
        balance: str(balance, 3),
        steps: A.steps,
        evals: A.evals,
      });
    } else if (data.kind === "chaos") {
      let told = Date.now();
      const r = chaosRun(
        () => E.program(sys),
        data,
        (share) => {
          if (Date.now() - told < 200) return;
          told = Date.now();
          postMessage({ kind: "progress", share });
        }
      );
      postMessage({ kind: "chaos", ...r });
    } else if (data.kind === "steps") {
      // the page's own integrator with its step, half of it and a quarter, compared after every step of the first
      let touched = null; // when anything first touched or went slack, in any of the runs
      const slack = (P, q, w) =>
        ropes && P.ropes(q, w).some((r) => !(r.tension > 0));
      const ropes = sys.opaque.some((o) => o.kind === "rope");
      const runs = [1, 2, 4].map((by) => {
        const P = E.program(sys), // each with its own clock
          q = Float64Array.from(data.q),
          w = Float64Array.from(data.w),
          m = by,
          h = data.T / N / m;
        P.clock.t = data.t0 ?? 0;
        P.setTime(P.clock.t);
        return {
          q,
          w,
          go() {
            for (let i = 0; i < m; i++) {
              P.rk4(q, w, h);
              // seen at every step of the finest run: a knock may be shorter than the rest of this
              if (touched === null && (P.touching(q) || slack(P, q, w)))
                touched = P.clock.t;
            }
          },
        };
      });
      const zero = () => new Float64Array(n),
        far = { q: [zero(), zero(), zero()], w: [zero(), zero(), zero()] }; // h:h/2, h/2:h/4, size
      let told = Date.now(),
        ok = true;
      for (let k = 1; k <= N && ok; k++) {
        for (const r of runs) r.go();
        for (const s of ["q", "w"]) {
          const [a, b, c] = runs.map((r) => r[s]);
          for (let i = 0; i < n; i++) {
            far[s][0][i] = Math.max(far[s][0][i], Math.abs(a[i] - b[i]));
            far[s][1][i] = Math.max(far[s][1][i], Math.abs(b[i] - c[i]));
            far[s][2][i] = Math.max(far[s][2][i], Math.abs(c[i]));
            ok &&= Number.isFinite(a[i] + b[i] + c[i]);
          }
        }
        if (!(k % 64) && Date.now() - told > 200) {
          told = Date.now();
          postMessage({ kind: "progress", share: k / N });
        }
      }
      postMessage({
        kind: "steps",
        ok,
        T: data.T,
        rate: N / data.T,
        // where bodies touch, slip or ropes go slack, the forces jump, and no order is owed
        touched,
        jumps: touched !== null || !!(sys.winches.length || sys.dry.length),
        far,
      });
    } else {
      const r = E.ddRest(P, Float64Array.from(data.q));
      if (!r) {
        postMessage({ kind: "modes", ok: false });
        return;
      }
      const om2 = E.ddModes(P, r.q);
      postMessage({
        kind: "modes",
        ok: !!om2,
        q: r.q.map((v) => str(v)),
        residual: r.residual,
        omega: (om2 ?? []).map((x) =>
          x[0] > 0
            ? str(DD.sqrt(x))
            : x[0] < 0
              ? "-" + str(DD.sqrt(DD.neg(x)))
              : "0"
        ),
        period: (om2 ?? []).map((x) =>
          x[0] > 0 ? str(DD.div(DD.mulN(DD.PI, 2), DD.sqrt(x)), 20) : ""
        ),
      });
    }
  } catch (e) {
    postMessage({ kind: "error", message: String(e?.message ?? e) });
  }
};
