import type { Program } from "./program";

/**
 * How fast the fastest thing in the machine goes here, in 1/s: a spring's ω, or the rate b/m at
 * which friction eats a speed. Near (q, w) the motion is ẋ = Jx, with x = (δq, δw), and the
 * answer is J's spectral radius.
 */
export function fastest(P: Program, q: Float64Array, w: Float64Array) {
  const J = jacobian(P, q, w);
  return J ? radius(J) : NaN;
}

/**
 * How many steps a second Runge and Kutta's fourth order needs here. What swings at ω with steps of
 * z = ωh keeps 1 − z⁶/72 of its energy a step, so over a time T it loses ωT z⁵/72 of it: steps that
 * lose no more than one part in 10⁴ a minute follow. A speed that friction eats is gone long
 * before that matters: twelve steps in its time 1/ρ. The springs of ropes and contacts are damped
 * themselves, so where they act six steps in the time of the fastest do; the springs and swings that
 * are there besides are asked for on their own. What touches here is left out: a step is cut to a
 * contact's own size while it lasts (program.ts). NaN where no acceleration can be found.
 */
export function stepsFor(P: Program, q: Float64Array, w: Float64Array) {
  const slack = tighten(P, q, w);
  const steps = stepsHere(P, q, w);
  slack();
  return steps;
}
/** a rope that hangs loose is as stiff as any once it is taut: it is asked as if it just were */
function tighten(P: Program, q: Float64Array, w: Float64Array) {
  const undo: (() => void)[] = [];
  const ropes = P.sys.opaque.flatMap((o) => (o.rope ? [o.rope] : []));
  if (ropes.length)
    P.ropes(q, w).forEach(({ length }, i) => {
      const r = ropes[i];
      const { L0, EA } = r;
      if (r.k !== undefined || !(length > 0) || length > L0 + 1e-5) return;
      r.L0 = length * (1 - 1e-5) - 1e-5;
      if (!(r.L0 > 0)) r.L0 = L0;
      else r.EA = (EA * r.L0) / L0;
      undo.push(() => Object.assign(r, { L0, EA }));
    });
  if (P.sys.winches.length)
    P.winches(q, w).forEach(({ slack }, i) => {
      const { loose } = P.sys.winches[i];
      const { L0 } = loose;
      if (!(slack > 0)) return;
      loose.L0 = L0 - slack - 1e-5;
      undo.push(() => (loose.L0 = L0));
    });
  return () => undo.forEach((f) => f());
}
function stepsHere(P: Program, q: Float64Array, w: Float64Array) {
  P.quiet.touch = !P.smooth && P.touching(q);
  const J = jacobian(P, q, w);
  const { n } = P;
  P.quiet.touch = false;
  if (!J) return NaN;
  const lasting = (J: Float64Array[]) => {
    const swing = Math.sqrt(radius(J.slice(n).map((r) => r.slice(0, n))));
    return swing * ((swing * 60) / 72e-4) ** 0.2;
  };
  if (P.smooth) return Math.max(12 * radius(J), lasting(J));
  P.quiet.on = true;
  const free = jacobian(P, q, w);
  P.quiet.on = false;
  return Math.max(6 * radius(J), free ? lasting(free) : NaN);
}

function jacobian(P: Program, q: Float64Array, w: Float64Array) {
  const { n } = P;
  const m = 2 * n;
  const A = Array.from({ length: m }, () => new Float64Array(m));
  for (let i = 0; i < n; i++) A[i][n + i] = 1;
  const up = new Float64Array(n);
  const down = new Float64Array(n);
  const h = 1e-6;
  for (let j = 0; j < m; j++) {
    const x = [q.slice(), w.slice()];
    const at = x[j < n ? 0 : 1];
    const k = j % n;
    const v = at[k];
    // a step that the number can hold: far from the origin 1e-6 would round away
    const d = Math.max(h, 64 * Number.EPSILON * Math.abs(v));
    const hi = v + d;
    const lo = v - d;
    at[k] = hi;
    if (!P.accel(x[0], x[1], up)) return null;
    at[k] = lo;
    if (!P.accel(x[0], x[1], down)) return null;
    for (let i = 0; i < n; i++) A[n + i][j] = (up[i] - down[i]) / (hi - lo);
  }
  return A;
}

/** The size of the greatest eigenvalue. Gelfand: ρ(A) = lim ‖Aᵏ‖^(1/k), with k doubled by squaring */
function radius(A: Float64Array[]) {
  const m = A.length;
  if (!m) return 0;
  // ln‖A^(2^s)‖ / 2^s, the sizes taken out as they come so that nothing overflows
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
