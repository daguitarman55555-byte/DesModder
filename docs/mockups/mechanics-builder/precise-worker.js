/*
 * The precise mode's worker: rebuilds the system from the parts, then runs
 * the double-double integrator (or the rest-state and mode search) off the
 * page's thread, so the graph keeps moving while it works.
 */
importScripts(`engine.js?${Date.now()}`);
const E = MechEngine;
const DD = E.DD;
const str = (x, n = 22) => DD.toString(x, n);

onmessage = ({ data }) => {
  try {
    const sys = E.derive(data.parts, data.g, data.env);
    const P = E.program(sys);
    const n = P.n;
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
        lw = Float64Array.from(data.w),
        N = Math.ceil(data.T * 2880);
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
        energy: str(E1),
        workIn: str(A.y[2 * n], 12),
        workLost: str(A.y[2 * n + 1], 12),
        balance: str(balance, 3),
        steps: A.steps,
        evals: A.evals,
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
