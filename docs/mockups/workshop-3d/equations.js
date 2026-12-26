/*
 * The equation a machine moves by, worked out from its parts.
 *
 * Whatever has one way to move has one coordinate θ, and Lagrange's equation for it is
 *     I(θ) θ̈ + ½ I′(θ) θ̇² + V′(θ) = τ,
 * with I(θ) twice the energy of motion at θ̇ = 1 and V(θ) the energy of height. Both come round again
 * after a turn, or with gears and belts after a few, so they are written as Fourier series, whose numbers
 * are summed from the solved machine.
 */
const Equations = (() => {
  const { PI, cos, sin, hypot, abs, max } = Math;
  /** a, b with f ≈ a₀ + Σ aₖ cos kθ/m + bₖ sin kθ/m, from even readings over m turns */
  function series(f, most = 12, m = 1) {
    const n = f.length,
      a = [],
      b = [];
    for (let k = 0; k <= Math.min(most, n / 2 - 1); k++) {
      let [x, y] = [0, 0];
      f.forEach((v, i) => {
        x += v * cos((2 * PI * k * i) / n);
        y += v * sin((2 * PI * k * i) / n);
      });
      a.push(((k ? 2 : 1) * x) / n);
      b.push((2 * y) / n);
    }
    return { a, b, m };
  }
  const at = ({ a, b, m = 1 }, t) =>
    a.reduce(
      (s, x, k) => s + x * cos((k * t) / m) + (k ? b[k] * sin((k * t) / m) : 0),
      0
    );
  const num = (x) => {
    const [m, e] = x.toExponential(4).split("e");
    return +e > -4 && +e < 5
      ? String(+x.toPrecision(5))
      : `${+m}\\cdot 10^{${+e}}`;
  };
  /** as LaTeX; what is under a ten-thousandth of the largest is left out */
  function print({ a, b, m = 1 }, v = "\\theta") {
    const big = max(...a.map(abs), ...b.slice(1).map(abs)) || 1;
    let s = "";
    const add = (x, f) => {
      if (abs(x) < 1e-4 * big) return;
      s += (s ? (x < 0 ? "-" : "+") : x < 0 ? "-" : "") + num(abs(x)) + f;
    };
    add(a[0], "");
    for (let k = 1; k < a.length; k++) {
      let d = m; // k/m in its lowest terms
      for (let r = k; r; ) [d, r] = [r, d % r];
      const top = `${k / d > 1 ? k / d : ""}${v}`,
        of = `\\left(${m / d > 1 ? `\\frac{${top}}{${m / d}}` : top}\\right)`;
      add(a[k], `\\cos${of}`);
      add(b[k], `\\sin${of}`);
    }
    return s || "0";
  }
  function slope({ a, b, m = 1 }) {
    return {
      a: a.map((_, k) => (k ? (k * b[k]) / m : 0)),
      b: b.map((_, k) => (-k * a[k]) / m),
      m,
    };
  }
  /** after how many turns of this joint the machine shows the same again; 0 if not within `most` */
  function round(W, id, most = 24) {
    const N = 24,
      same = (t, m) => {
        const n = N * m,
          size = (k) => max(...t.map((x) => abs(x[k] - t[0][k]))),
          near = { I: 1e-5 * max(...t.map((x) => x.I)), V: 0 };
        near.I = max(near.I, 1e-3 * size("I"));
        near.V = 1e-3 * size("V") + 1e-9;
        for (let i = 0; i + n < t.length; i++)
          for (const k of ["I", "V"])
            if (abs(t[i + n][k] - t[i][k]) > near[k]) return false;
        return true;
      };
    for (const M of [2, 8, most * 2]) {
      const t = W.byHand(id, N * M, "r", null, M);
      if (!t) return 0;
      for (let m = 1; 2 * m <= M; m++) if (same(t, m)) return m;
    }
    return 0;
  }
  /** everything that can be said of a machine: { ways, bodies, loops, one?: { joint, I, V, latex, desmos } } */
  function of(doc) {
    const flying = { ...doc, floor: null },
      W = Machine.run(flying),
      ways = W.freedoms(),
      out = {
        ways,
        bodies: W.bodies.length,
        coords: W.u.length,
        loops: W.loops,
        open: W.open,
      };
    if (ways !== 1) return out;
    const turning = doc.joints
      .filter((j) => j.kind === "hinge" && !j.off)
      .sort(
        (x, y) => !!y.motor - !!x.motor || (y.id === "main") - (x.id === "main")
      );
    for (const j of turning) {
      const m = round(W, j.id);
      if (!m) {
        out.never = true;
        continue;
      }
      const N = max(128, 32 * m),
        t = W.byHand(j.id, N, "r", null, m);
      if (!t) continue;
      const I = series(t.slice(0, N).map((x) => x.I), 12 * m, m), // prettier-ignore
        V = series(t.slice(0, N).map((x) => x.V - t[0].V), 12 * m, m), // prettier-ignore
        off =
          max(...t.slice(0, N).map((x) => abs(at(I, x.th) - x.I))) /
          max(...t.map((x) => x.I));
      V.a[0] = 0;
      out.one = {
        turns: m,
        joint: j,
        I,
        V,
        off,
        read: t,
        latex: {
          I: `I\\left(\\theta\\right)=${print(I)}`,
          V: `V\\left(\\theta\\right)=${print(V)}`,
        },
        desmos: [
          `I_{0}\\left(t\\right)=${print(I, "t")}`,
          `V_{0}\\left(t\\right)=${print(V, "t")}`,
          `K_{0}\\left(t\\right)=${print(slope(I), "t")}`,
          `F_{0}\\left(t\\right)=${print(slope(V), "t")}`,
          `A_{0}\\left(t,w,T\\right)=\\frac{T-\\frac{1}{2}K_{0}\\left(t\\right)w^{2}-F_{0}\\left(t\\right)}{I_{0}\\left(t\\right)}`,
        ],
      };
      break;
    }
    return out;
  }
  return { of, series, at, slope, print };
})();
if (typeof module !== "undefined") module.exports = Equations;
