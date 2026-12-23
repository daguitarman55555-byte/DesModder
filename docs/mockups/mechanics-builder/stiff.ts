import type { Program } from "./program";

/**
 * How fast the fastest thing in the machine goes here, in 1/s: a spring's ω, or the rate b/m at
 * which friction eats a speed. Near (q, w) the motion is ẋ = Jx, with x = (δq, δw), and the
 * answer is J's spectral radius. Gelfand: ρ(J) = lim ‖Jᵏ‖^(1/k), with k doubled by squaring.
 */
export function fastest(P: Program, q: Float64Array, w: Float64Array) {
  const n = P.n,
    m = 2 * n;
  if (!n) return 0;
  let A = Array.from({ length: m }, () => new Float64Array(m));
  for (let i = 0; i < n; i++) A[i][n + i] = 1;
  const up = new Float64Array(n),
    down = new Float64Array(n),
    h = 1e-6;
  for (let j = 0; j < m; j++) {
    const x = [q.slice(), w.slice()],
      at = x[j < n ? 0 : 1],
      k = j % n,
      v = at[k];
    at[k] = v + h;
    if (!P.accel(x[0], x[1], up)) return NaN;
    at[k] = v - h;
    if (!P.accel(x[0], x[1], down)) return NaN;
    for (let i = 0; i < n; i++) A[n + i][j] = (up[i] - down[i]) / (2 * h);
  }
  // ln‖J^(2^s)‖ / 2^s, the sizes taken out as they come so that nothing overflows
  let log = 0;
  for (let k = 1; ; k *= 2) {
    const size = Math.max(
      ...A.map((r) => r.reduce((s, x) => s + Math.abs(x), 0))
    );
    if (!(size > 0)) return size === 0 ? 0 : NaN;
    log += Math.log(size) / k;
    if (k >= 256) return Math.exp(log);
    const B = A.map((r) => r.map((x) => x / size));
    A = B.map((r) => {
      const o = new Float64Array(m);
      r.forEach((x, i) => {
        if (x) for (let j = 0; j < m; j++) o[j] += x * B[i][j];
      });
      return o;
    });
  }
}
