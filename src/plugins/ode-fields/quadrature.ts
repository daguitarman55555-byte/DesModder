/**
 * Definite integrals inside an ODE or PDE row, such as y′ = ∫₀ˣ e^{−s²} ds.
 *
 * The row is evaluated at every slope mark and every integration step, so
 * the rule has to be cheap where the integrand is smooth: adaptive
 * Gauss–Kronrod 7–15 costs 15 evaluations per panel and splits a panel only
 * where the two rules disagree. The transforms' tanh–sinh rule is more
 * robust at endpoint singularities, but spends thousands of evaluations on
 * every call, which a field of 40 000 marks cannot afford.
 */

const XK = [
  0.991455371120813, 0.949107912342759, 0.864864423359769, 0.741531185599394,
  0.586087235467691, 0.405845151377397, 0.207784955007898, 0,
];
const WK = [
  0.022935322010529, 0.063092092629979, 0.10479001032225, 0.140653259715525,
  0.169004726639267, 0.190350578064785, 0.204432940075298, 0.209482141084728,
];
// The Gauss weights sit on the odd-indexed Kronrod nodes (1, 3, 5, 7).
const WG = [
  0.12948496616887, 0.279705391489277, 0.381830050505119, 0.417959183673469,
];

function panel(f: (x: number) => number, a: number, b: number) {
  const c = (a + b) / 2;
  const h = (b - a) / 2;
  let kronrod = 0;
  let gauss = 0;
  for (let i = 0; i < 8; i++) {
    const values = i === 7 ? [f(c)] : [f(c - h * XK[i]), f(c + h * XK[i])];
    const sum = values.reduce((s, v) => s + v, 0);
    kronrod += WK[i] * sum;
    if (i % 2 === 1) gauss += WG[(i - 1) / 2] * sum;
  }
  return { value: kronrod * h, error: Math.abs((kronrod - gauss) * h) };
}

/** ∫ₐᵇ f, to about `tolerance` relative; NaN if it does not converge. */
export function integrate(
  f: (x: number) => number,
  a: number,
  b: number,
  tolerance = 1e-10
): number {
  if (a === b) return 0;
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
    if (a > b) return -integrate(f, b, a, tolerance);
    // x = c + s/(1 − s²) maps (−1, 1) onto the whole line, and the half-lines
    // use x = a + s/(1 − s) on [0, 1).
    if (a === -Infinity && b === Infinity)
      return integrate(
        (s) => {
          const d = 1 - s * s;
          return (f(s / d) * (1 + s * s)) / (d * d);
        },
        -1,
        1,
        tolerance
      );
    if (b === Infinity)
      return integrate(
        (s) => f(a + s / (1 - s)) / ((1 - s) * (1 - s)),
        0,
        1,
        tolerance
      );
    return integrate(
      (s) => f(b - s / (1 - s)) / ((1 - s) * (1 - s)),
      0,
      1,
      tolerance
    );
  }
  const safe = (x: number) => {
    const v = f(x);
    return Number.isFinite(v) ? v : NaN;
  };
  const stack: [number, number][] = [[a, b]];
  let total = 0;
  let panels = 0;
  const whole = panel(safe, a, b);
  if (!Number.isFinite(whole.value)) return NaN;
  const scale = Math.max(Math.abs(whole.value), 1e-300);
  while (stack.length) {
    const [lo, hi] = stack.pop()!;
    const p = panel(safe, lo, hi);
    if (!Number.isFinite(p.value)) return NaN;
    if (p.error <= Math.max(tolerance * scale, 1e-15) * ((hi - lo) / (b - a))) {
      total += p.value;
      continue;
    }
    // A panel this small that still disagrees is a singularity: no number.
    if (++panels > 400 || hi - lo < 1e-12 * (b - a)) return NaN;
    const mid = (lo + hi) / 2;
    stack.push([lo, mid], [mid, hi]);
  }
  return total;
}
