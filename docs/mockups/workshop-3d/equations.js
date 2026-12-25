/*
 * The equation a machine moves by, worked out from its parts.
 *
 * Whatever has one way to move has one coordinate θ, and Lagrange's equation for it is
 *     I(θ) θ̈ + ½ I′(θ) θ̇² + V′(θ) = τ,
 * with I(θ) twice the energy of motion at θ̇ = 1 and V(θ) the energy of height. Both come round again
 * after a turn, so they are written as Fourier series, whose numbers are summed from the solved machine.
 */
const Equations = (() => {
  const { PI, cos, sin, hypot, abs, max } = Math;
  /** a, b with f ≈ a₀ + Σ aₖ cos kθ + bₖ sin kθ, from even readings over one turn */
  function series(f, most = 12) {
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
    return { a, b };
  }
  const at = ({ a, b }, t) =>
    a.reduce((s, x, k) => s + x * cos(k * t) + (k ? b[k] * sin(k * t) : 0), 0);
  const num = (x) => {
    const [m, e] = x.toExponential(4).split("e");
    return +e > -4 && +e < 5
      ? String(+x.toPrecision(5))
      : `${+m}\\cdot 10^{${+e}}`;
  };
  /** as LaTeX; what is under a ten-thousandth of the largest is left out */
  function print({ a, b }, v = "\\theta") {
    const big = max(...a.map(abs), ...b.slice(1).map(abs)) || 1;
    let s = "";
    const add = (x, f) => {
      if (abs(x) < 1e-4 * big) return;
      s += (s ? (x < 0 ? "-" : "+") : x < 0 ? "-" : "") + num(abs(x)) + f;
    };
    add(a[0], "");
    for (let k = 1; k < a.length; k++) {
      const of = `\\left(${k > 1 ? k : ""}${v}\\right)`;
      add(a[k], `\\cos${of}`);
      add(b[k], `\\sin${of}`);
    }
    return s || "0";
  }
  function slope({ a, b }) {
    return {
      a: a.map((_, k) => (k ? k * b[k] : 0)),
      b: b.map((_, k) => -k * a[k]),
    };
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
      const N = 128,
        t = W.byHand(j.id, N);
      if (!t) continue;
      const I = series(t.slice(0, N).map((x) => x.I)),
        V = series(t.slice(0, N).map((x) => x.V - t[0].V)),
        off =
          max(...t.slice(0, N).map((x) => abs(at(I, x.th) - x.I))) /
          max(...t.map((x) => x.I));
      V.a[0] = 0;
      out.one = {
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
