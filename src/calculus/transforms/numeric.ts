/**
 * The numerical side of the transforms: each transform as an integral or a
 * sum, evaluated to about ten digits, so that every exact answer is checked
 * against an independent number and every expression without an exact answer
 * still gets one.
 *
 * - Half-line integrals use the exp-sinh rule and finite ones tanh-sinh
 *   (Takahasi–Mori), split at the steps, where a smooth rule would lose its
 *   accuracy.
 * - Fourier-type integrals over the whole line are cut where the signal has
 *   decayed and summed by Gauss–Legendre on panels shorter than a period.
 * - The inverse Laplace transform uses the fixed Talbot contour (Abate and
 *   Valkó 2004), which needs F at complex s: hence the complex evaluator.
 * - The inverse Z transform is the Cauchy integral on a circle, by the
 *   trapezoid rule, which is exact to rounding for a function analytic on an
 *   annulus.
 */
import type { Node } from "../../symbolic";
import { besselJ } from "../../symbolic/special";
import { evaluate as realEvaluate, gamma } from "../../symbolic";

// ---- complex numbers -------------------------------------------------------

export interface C {
  re: number;
  im: number;
}
export const c = (re: number, im = 0): C => ({ re, im });
const cadd = (a: C, b: C) => c(a.re + b.re, a.im + b.im);
const csub = (a: C, b: C) => c(a.re - b.re, a.im - b.im);
export const cmul = (a: C, b: C) =>
  c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export function cdiv(a: C, b: C): C {
  const d = b.re * b.re + b.im * b.im;
  return c((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
}
export const cexp = (a: C) => {
  const m = Math.exp(a.re);
  return c(m * Math.cos(a.im), m * Math.sin(a.im));
};
const clog = (a: C) =>
  c(Math.log(Math.hypot(a.re, a.im)), Math.atan2(a.im, a.re));
function cpow(a: C, b: C): C {
  if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 64) {
    let out = c(1);
    for (let i = 0; i < Math.abs(b.re); i++) out = cmul(out, a);
    return b.re < 0 ? cdiv(c(1), out) : out;
  }
  if (a.re === 0 && a.im === 0) return c(0);
  return cexp(cmul(b, clog(a)));
}
const csin = (a: C) =>
  c(Math.sin(a.re) * Math.cosh(a.im), Math.cos(a.re) * Math.sinh(a.im));
const ccos = (a: C) =>
  c(Math.cos(a.re) * Math.cosh(a.im), -Math.sin(a.re) * Math.sinh(a.im));
const I = c(0, 1);

/** The tree at complex values of its letters; NaN where it cannot say. */
export function cevaluate(node: Node, bindings: Record<string, C>): C {
  const nan = c(NaN, NaN);
  switch (node.type) {
    case "Constant":
      return c(node.value);
    case "Identifier":
      if (bindings[node.symbol]) return bindings[node.symbol];
      if (node.symbol === "pi") return c(Math.PI);
      if (node.symbol === "e") return c(Math.E);
      return nan;
    case "Negative": {
      const a = cevaluate(node.arg, bindings);
      return c(-a.re, -a.im);
    }
    case "BinaryOperator": {
      const a = cevaluate(node.left, bindings);
      const b = cevaluate(node.right, bindings);
      switch (node.name) {
        case "Add":
          return cadd(a, b);
        case "Subtract":
          return csub(a, b);
        case "Multiply":
        case "CrossMultiply":
          return cmul(a, b);
        case "Divide":
          return cdiv(a, b);
        case "Exponent":
          return cpow(a, b);
      }
      return nan;
    }
    case "FunctionCall": {
      const args = node.args.map((x) => cevaluate(x, bindings));
      const [a] = args;
      switch (node.callee.symbol) {
        case "exp":
          return cexp(a);
        case "sin":
          return csin(a);
        case "cos":
          return ccos(a);
        case "sinh":
          return cmul(c(0, -1), csin(cmul(I, a)));
        case "cosh":
          return ccos(cmul(I, a));
        case "sqrt":
          return cpow(a, c(0.5));
        case "ln":
          return clog(a);
        case "arctan": {
          // arctan z = (i/2) ln((i + z)/(i − z)).
          return cmul(c(0, 0.5), clog(cdiv(cadd(I, a), csub(I, a))));
        }
      }
      // Anything else only at real arguments.
      if (args.every((x) => x.im === 0)) {
        const real = realEvaluate(node, {
          ...Object.fromEntries(
            Object.entries(bindings).map(([k, v]) => [k, v.re])
          ),
        });
        return c(real);
      }
      return nan;
    }
    default: {
      const real = Object.values(bindings).every((v) => v.im === 0)
        ? realEvaluate(
            node,
            Object.fromEntries(
              Object.entries(bindings).map(([k, v]) => [k, v.re])
            )
          )
        : NaN;
      return c(real);
    }
  }
}

// ---- quadrature ------------------------------------------------------------

type Fn = (t: number) => number;

/** ∫_a^b by tanh-sinh, step halved until two agree. */
export function tanhSinh(f: Fn, a: number, b: number): number {
  const half = (b - a) / 2;
  const mid = (a + b) / 2;
  let previous = NaN;
  for (let level = 3; level <= 8; level++) {
    const h = 1 / 2 ** level;
    let total = 0;
    for (let k = -6 / h; k <= 6 / h; k++) {
      const x = k * h;
      const u = (Math.PI / 2) * Math.sinh(x);
      const w = Math.cosh(u);
      const y = Math.tanh(u);
      const weight = ((Math.PI / 2) * Math.cosh(x)) / (w * w);
      if (weight < 1e-300) continue;
      const value = f(mid + half * y);
      if (Number.isFinite(value)) total += weight * value;
    }
    total *= h * half;
    if (Math.abs(total - previous) <= 1e-11 * Math.max(1, Math.abs(total)))
      return total;
    previous = total;
  }
  return previous;
}

/** ∫_a^∞ by exp-sinh. */
export function expSinh(f: Fn, a: number): number {
  let previous = NaN;
  for (let level = 3; level <= 8; level++) {
    const h = 1 / 2 ** level;
    let total = 0;
    for (let k = -5 / h; k <= 4 / h; k++) {
      const x = k * h;
      const t = Math.exp((Math.PI / 2) * Math.sinh(x));
      const weight = t * (Math.PI / 2) * Math.cosh(x);
      if (!Number.isFinite(weight)) break;
      const value = f(a + t);
      if (Number.isFinite(value)) total += weight * value;
    }
    total *= h;
    if (Math.abs(total - previous) <= 1e-11 * Math.max(1, Math.abs(total)))
      return total;
    previous = total;
  }
  return previous;
}

/** ∫_0^∞ split at the breaks, which may be anywhere. */
export function halfLine(f: Fn, breaks: number[] = []): number {
  const cuts = [...new Set(breaks.filter((b) => b > 0))].sort((x, y) => x - y);
  let total = 0;
  let from = 0;
  for (const cut of cuts) {
    total += tanhSinh(f, from, cut);
    from = cut;
  }
  return total + expSinh(f, from);
}

const GL_X = [
  -0.9739065285171717, -0.8650633666889845, -0.6794095682990244,
  -0.4333953941292472, -0.1488743389816312, 0.1488743389816312,
  0.4333953941292472, 0.6794095682990244, 0.8650633666889845,
  0.9739065285171717,
];
const GL_W = [
  0.0666713443086881, 0.1494513491505806, 0.219086362515982, 0.2692667143915596,
  0.2955242247147529, 0.2955242247147529, 0.2692667143915596, 0.219086362515982,
  0.1494513491505806, 0.0666713443086881,
];

/** ∫_a^b f by 10-point Gauss–Legendre on `panels` equal panels. */
export function gaussPanels(
  f: Fn,
  a: number,
  b: number,
  panels: number
): number {
  const w = (b - a) / panels;
  let total = 0;
  for (let p = 0; p < panels; p++) {
    const m = a + (p + 0.5) * w;
    for (let i = 0; i < 10; i++) {
      const value = f(m + (w / 2) * GL_X[i]);
      if (Number.isFinite(value)) total += GL_W[i] * value;
    }
  }
  return (total * w) / 2;
}

/**
 * Where |f| has decayed below `tolerance` of its largest value, searching
 * outward on one side; Infinity if it has not by 10⁴.
 */
export function decayEdge(f: Fn, side: 1 | -1, tolerance = 1e-13): number {
  let peak = 0;
  for (let t = 0; t <= 10; t += 0.05)
    peak = Math.max(peak, Math.abs(f(side * t)) || 0);
  if (peak === 0) return 1;
  for (let L = 8; L <= 400; L *= 1.5) {
    let largest = 0;
    for (let k = 0; k <= 40; k++)
      largest = Math.max(largest, Math.abs(f(side * L * (1 + k / 40))) || 0);
    if (largest <= tolerance * peak) return L;
  }
  return Infinity;
}

/**
 * The limit of a slowly converging sequence of partial sums, by Wynn's ε
 * algorithm: for the alternating sums of an oscillatory tail it gains many
 * digits from a few dozen terms.
 */
export function wynn(sums: number[]): number {
  let prev: number[] = new Array(sums.length + 1).fill(0);
  let cur = [...sums];
  let best = sums[sums.length - 1];
  for (let k = 1; cur.length > 1; k++) {
    const next: number[] = [];
    for (let i = 0; i + 1 < cur.length; i++) {
      const d = cur[i + 1] - cur[i];
      next.push((prev[i + 1] ?? 0) + (d === 0 ? 1e300 : 1 / d));
    }
    prev = cur;
    cur = next;
    if (k % 2 === 0 && cur.length) best = cur[cur.length - 1];
  }
  // Two equal partial sums make the table divide by zero; an accelerated
  // value far from where the sums are heading is that, not a limit.
  const n = sums.length;
  const last = sums[n - 1];
  const step = Math.abs(last - sums[n - 2]);
  if (Number.isFinite(best) && Math.abs(best - last) <= 100 * step + 1e-300)
    return best;
  return (last + sums[n - 2]) / 2;
}

/**
 * ∫_A^∞ g, where g oscillates with half-period `half` and decays slowly:
 * integrated half-period by half-period and the partial sums accelerated.
 */
export function oscillatoryTail(g: Fn, A: number, half: number): number {
  if (!Number.isFinite(half) || half <= 0) return expSinh(g, A);
  const sums: number[] = [];
  let total = 0;
  const panels = Math.max(2, Math.ceil(half / 4));
  for (let k = 0; k < 40; k++) {
    total += gaussPanels(g, A + k * half, A + (k + 1) * half, panels);
    sums.push(total);
  }
  return wynn(sums);
}

/**
 * ∫_A^∞ g for a g that oscillates at a frequency nobody told us: the tail is
 * cut at g's own zero crossings, each lobe integrated, and the alternating
 * partial sums accelerated. The Hilbert transform of cos t needs this: its
 * integrand decays only as 1/τ.
 */
export function zeroCrossingTail(g: Fn, A: number): number {
  const zeros: number[] = [A];
  const step = 0.05;
  let previous = g(A);
  for (let t = A + step; t < A + 600 && zeros.length < 41; t += step) {
    const value = g(t);
    if (
      Number.isFinite(value) &&
      Number.isFinite(previous) &&
      value * previous < 0
    ) {
      let lo = t - step;
      let hi = t;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (g(mid) * g(lo) <= 0) hi = mid;
        else lo = mid;
      }
      zeros.push((lo + hi) / 2);
    }
    previous = value;
  }
  if (zeros.length < 8) return expSinh(g, A);
  const sums: number[] = [];
  let total = 0;
  for (let k = 0; k + 1 < zeros.length; k++) {
    total += gaussPanels(g, zeros[k], zeros[k + 1], 2);
    sums.push(total);
  }
  return wynn(sums);
}

/** ∫_0^∞ g for a g that may not decay fast: a core, then a lobe-by-lobe tail. */
export function slowHalfLine(g: Fn, breaks: number[] = []): number {
  if (decayEdge(g, 1, 1e-10) <= 400) return halfLine(g, breaks);
  const A = 60;
  const cuts = [
    0,
    ...breaks.filter((b) => b > 0 && b < A).sort((p, q) => p - q),
    A,
  ];
  let core = 0;
  for (let i = 0; i + 1 < cuts.length; i++)
    core += gaussPanels(
      g,
      cuts[i],
      cuts[i + 1],
      Math.max(4, Math.ceil(4 * (cuts[i + 1] - cuts[i])))
    );
  return core + zeroCrossingTail(g, A);
}

const CORE = 60;

/** Whether |f| falls well below its peak far out on one side. */
function decays(f: Fn, side: 1 | -1): boolean {
  let peak = 0;
  for (let t = 0; t <= 10; t += 0.05)
    peak = Math.max(peak, Math.abs(f(side * t)) || 0);
  let far = 0;
  for (let k = 0; k <= 50; k++)
    far = Math.max(far, Math.abs(f(side * (300 + 2 * k))) || 0);
  return far <= 1e-3 * peak;
}

/** ∫_{−∞}^{∞} f(t)·{cos, sin}(ωt) dt, for a signal that decays. */
export function oscillatoryWholeLine(
  f: Fn,
  omega: number,
  breaks: number[] = [],
  from = -Infinity
): { re: number; im: number } | undefined {
  const edgeLeft = from === -Infinity ? decayEdge(f, -1) : -from;
  const edgeRight = decayEdge(f, 1);
  // A signal that does not decay at all has only a distributional transform.
  if (!decays(f, 1) || (from === -Infinity && !decays(f, -1))) return undefined;
  // At a low frequency the core reaches ten half-periods, so the tail starts
  // where it already oscillates.
  const core = Math.min(
    4000,
    Math.max(CORE, 10 * (Math.PI / Math.abs(omega || 1e-9)))
  );
  // Beyond core a slow decay (1/t², say) is summed as an oscillatory tail.
  const left = Math.min(edgeLeft, core);
  const right = Math.min(edgeRight, core);
  const half = Math.PI / Math.abs(omega);
  let tailRe = 0;
  let tailIm = 0;
  if (edgeRight > core) {
    tailRe += oscillatoryTail((t) => f(t) * Math.cos(omega * t), core, half);
    tailIm -= oscillatoryTail((t) => f(t) * Math.sin(omega * t), core, half);
  }
  if (from === -Infinity && edgeLeft > core) {
    tailRe += oscillatoryTail((u) => f(-u) * Math.cos(omega * u), core, half);
    tailIm += oscillatoryTail((u) => f(-u) * Math.sin(omega * u), core, half);
  }
  const body = wholeLineCore(f, omega, breaks, left, right);
  return { re: body.re + tailRe, im: body.im + tailIm };
}

function wholeLineCore(
  f: Fn,
  omega: number,
  breaks: number[],
  left: number,
  right: number
): { re: number; im: number } {
  const cuts = [
    // Always split at 0, where |t| has its kink and a step its jump.
    ...new Set([
      -left,
      ...[0, ...breaks].filter((b) => b > -left && b < right),
      right,
    ]),
  ].sort((x, y) => x - y);
  let re = 0;
  let im = 0;
  for (let k = 0; k + 1 < cuts.length; k++) {
    const [a, b] = [cuts[k], cuts[k + 1]];
    const panels = Math.min(
      20000,
      Math.max(16, Math.ceil(((b - a) * (Math.abs(omega) + 1)) / 1.5))
    );
    re += gaussPanels((t) => f(t) * Math.cos(omega * t), a, b, panels);
    im -= gaussPanels((t) => f(t) * Math.sin(omega * t), a, b, panels);
  }
  return { re, im };
}

// ---- inverse transforms ----------------------------------------------------

/**
 * f(t) from F(s) by the fixed Talbot contour, M nodes. Ten or so correct
 * digits in double precision for M near 24, where F is analytic left of its
 * last pole.
 */
export function talbot(F: (s: C) => C, t: number, M = 24): number {
  if (t <= 0) return NaN;
  const r = (2 * M) / (5 * t);
  let total = 0.5 * Math.exp(r * t) * F(c(r)).re;
  for (let k = 1; k < M; k++) {
    const theta = (k * Math.PI) / M;
    const cot = 1 / Math.tan(theta);
    const s = c(r * theta * cot, r * theta);
    const sigma = theta + (theta * cot - 1) * cot;
    const term = cmul(cmul(cexp(c(t * s.re, t * s.im)), F(s)), c(1, sigma));
    total += term.re;
  }
  return (r / M) * total;
}

/** x[n] from X(z) by the Cauchy integral on |z| = R. */
export function inverseZNumeric(X: (z: C) => C, n: number, R: number): number {
  const N = 1024;
  let total = 0;
  for (let k = 0; k < N; k++) {
    const theta = (2 * Math.PI * k) / N;
    const z = c(R * Math.cos(theta), R * Math.sin(theta));
    const value = cmul(X(z), cexp(c(0, n * theta)));
    total += value.re;
  }
  return (R ** n * total) / N;
}

export { besselJ, gamma };
