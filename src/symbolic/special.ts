/**
 * Special functions Desmos does not have, each three ways: as a number (for
 * evaluating and checking answers here), as the notation an answer is written
 * in, and as Desmos definitions that make that notation work on a graph.
 *
 * Desmos accepts a surprising amount of real notation for a function the user
 * defines (measured against the live API, 2026-11-23): `\Gamma(z)`, `\psi(z)`,
 * `\zeta(s)`, `B(a,b)`, `\operatorname{Li}_{2}(z)`, `\operatorname{Si}(z)`,
 * `\operatorname{Ei}(z)` all parse as names. What it refuses is a comma in a
 * subscript, so the Mittag-Leffler function E_{a,b}(z) is defined as
 * E(a, b, z), and τ, which is 2π there. `erf` is built in and is not
 * redefined.
 *
 * Each definition is a formula Desmos evaluates itself: factorials (Desmos's
 * factorial is Γ(z + 1) at every real z), its numerical integrals and
 * derivatives, and finite sums. Where a definition is valid only on part of the
 * line (Li₂ for z ≤ 1, the Bessel integral for whole orders), `domain` says
 * so, and the panel shows it beside the definition.
 */
import { gamma } from "./evaluate";
import { hyp } from "./hypergeometric";
import {
  hypergeometricHelpers,
  hypergeometricWrapper,
} from "./hypergeometricDesmos";
import { rememberByText } from "./remember";
import { SUBSCRIPT_FAMILIES } from "./subscriptFamilies";
import { TYPED_FAMILY_NAMES, variableSubscriptsOn } from "./variableSubscripts";

const EULER = 0.5772156649015329;

// ---- quadrature for the integral-defined functions ----------------------------

const GL_X = [
  0.1488743389816312, 0.4333953941292472, 0.6794095682990244,
  0.8650633666889845, 0.9739065285171717,
];
const GL_W = [
  0.2955242247147529, 0.2692667193099963, 0.219086362515982, 0.1494513491505806,
  0.0666713443086881,
];

/** ∫ₐᵇ g by 10-point Gauss–Legendre on panels at most `width` wide. */
function integrate(
  g: (t: number) => number,
  a: number,
  b: number,
  width = 0.5
) {
  if (a === b) return 0;
  const panels = Math.max(1, Math.ceil(Math.abs(b - a) / width));
  const h = (b - a) / panels;
  let total = 0;
  for (let p = 0; p < panels; p += 1) {
    const mid = a + (p + 0.5) * h;
    for (let i = 0; i < 5; i += 1) {
      const dx = (h / 2) * GL_X[i];
      total += GL_W[i] * (g(mid - dx) + g(mid + dx));
    }
  }
  return (total * h) / 2;
}

/** (f(t) − f(0))/t near 0 without the 0/0. */
const removable = (f: (t: number) => number, at0: number) => (t: number) =>
  t === 0 ? at0 : (f(t) - f(0)) / t;

// ---- the functions, numerically -------------------------------------------------

export function reciprocalGamma(z: number): number {
  if (Number.isInteger(z) && z <= 0) return 0;
  return 1 / gamma(z);
}

export function digamma(x: number): number {
  if (Number.isInteger(x) && x <= 0) return NaN;
  if (x < 0.5) return digamma(1 - x) - Math.PI / Math.tan(Math.PI * x);
  let shift = 0;
  while (x < 16) {
    shift -= 1 / x;
    x += 1;
  }
  const inv = 1 / (x * x);
  return (
    shift +
    Math.log(x) -
    0.5 / x -
    inv * (1 / 12 - inv * (1 / 120 - inv * (1 / 252 - inv / 240)))
  );
}

export const beta = (a: number, b: number) =>
  (gamma(a) * gamma(b)) / gamma(a + b);

/**
 * ζ(s) by Euler–Maclaurin from N = 10 for s ≥ 1/2, and by the functional
 * equation below that, where the sum is not accurate: ζ(−12) came out 1664
 * instead of 0 (2026-11-24 review). The trivial zeros are exactly 0.
 */
export function zeta(s: number): number {
  if (s === 1) return NaN;
  if (s < 0.5) {
    if (s < 0 && Number.isInteger(s) && s % 2 === 0) return 0;
    // The equation multiplies sin 0 by the pole ζ(1) here.
    if (s === 0) return -0.5;
    return (
      2 ** s *
      Math.PI ** (s - 1) *
      Math.sin((Math.PI * s) / 2) *
      gamma(1 - s) *
      zeta(1 - s)
    );
  }
  const N = 10;
  let total = 0;
  for (let n = 1; n < N; n += 1) total += n ** -s;
  total += N ** (1 - s) / (s - 1) + N ** -s / 2;
  // Bernoulli terms B₂/2!, B₄/4!, B₆/6!, B₈/8!.
  const B = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600];
  let rising = s;
  for (let j = 0; j < B.length; j += 1) {
    total += B[j] * rising * N ** (-s - 2 * j - 1);
    rising *= (s + 2 * j + 1) * (s + 2 * j + 2);
  }
  return total;
}

export function erf(x: number): number {
  if (Math.abs(x) > 6) return Math.sign(x);
  return (
    (2 / Math.sqrt(Math.PI)) * integrate((t) => Math.exp(-t * t), 0, x, 0.25)
  );
}

/**
 * erfc, with its tail computed directly: 1 − erf(x) is 1 − 0.99999… and
 * loses every digit past x ≈ 5 (2026-11-24 review). Above x = 0.5 the
 * continued fraction erfc x = e^{−x²}/(√π (x + ½/(x + 1/(x + 3/2/(x + …)))))
 * is used, evaluated from the bottom up.
 */
export function erfc(x: number): number {
  if (x < -0.5) return 2 - erfc(-x);
  if (x < 0.5) return 1 - erf(x);
  if (x > 27) return 0;
  const depth = x > 3 ? 60 : 400;
  let f = 0;
  for (let n = depth; n >= 1; n -= 1) f = n / 2 / (x + f);
  return Math.exp(-x * x) / (Math.sqrt(Math.PI) * (x + f));
}

export const erfi = (x: number) =>
  (2 / Math.sqrt(Math.PI)) * integrate((t) => Math.exp(t * t), 0, x, 0.25);

export const Si = (x: number) =>
  integrate((t) => (t === 0 ? 1 : Math.sin(t) / t), 0, x);

export const Ci = (x: number) =>
  x <= 0 ? NaN : EULER + Math.log(x) + integrate(removable(Math.cos, 0), 0, x);

export const Shi = (x: number) =>
  integrate((t) => (t === 0 ? 1 : Math.sinh(t) / t), 0, x);

export const Chi = (x: number) =>
  x <= 0 ? NaN : EULER + Math.log(x) + integrate(removable(Math.cosh, 0), 0, x);

export const Ei = (x: number) =>
  x === 0
    ? NaN
    : EULER + Math.log(Math.abs(x)) + integrate(removable(Math.exp, 1), 0, x);

export const li = (x: number) => (x <= 0 || x === 1 ? NaN : Ei(Math.log(x)));

/** Li₂(z) for real z ≤ 1, through the identities that keep the series short. */
export function dilog(z: number): number {
  if (z > 1) return NaN;
  if (z === 1) return (Math.PI * Math.PI) / 6;
  if (z < -1)
    return -(Math.PI * Math.PI) / 6 - 0.5 * Math.log(-z) ** 2 - dilog(1 / z);
  if (z > 0.5)
    return (
      (Math.PI * Math.PI) / 6 - Math.log(z) * Math.log(1 - z) - dilog(1 - z)
    );
  if (z < -0.5) return -dilog(z / (z - 1)) - 0.5 * Math.log(1 - z) ** 2;
  let total = 0;
  let power = z;
  for (let k = 1; k < 200; k += 1) {
    total += power / (k * k);
    power *= z;
    if (Math.abs(power) < 1e-18) break;
  }
  return total;
}

/** Bernoulli numbers B₀ … B₄₀, by the usual recurrence. */
const BERNOULLI = (() => {
  const b = [1];
  for (let m = 1; m <= 40; m++) {
    let s = 0;
    let c = 1; // C(m+1, k)
    for (let k = 0; k < m; k++) {
      s += c * b[k];
      c = (c * (m + 1 - k)) / (k + 1);
    }
    b.push(-s / (m + 1));
  }
  return b;
})();

/**
 * Liₙ(z) for whole n ≥ 2 and −1 ≤ z ≤ 1: the series near 0, the expansion
 * in μ = −ln z near 1 (Liₙ(e^{−μ}) = Σ ζ(n−k)(−μ)^k/k! with the k = n−1
 * term (−μ)^{n−1}(Hₙ₋₁ − ln μ)/(n−1)!), and the duplication formula
 * Liₙ(z) + Liₙ(−z) = 2^{1−n}Liₙ(z²) below −1/2.
 */
export function polylog(n: number, z: number): number {
  if (!Number.isInteger(n) || n < 1) return NaN;
  if (n === 1) return z < 1 ? -Math.log(1 - z) : NaN;
  if (n === 2) return dilog(z);
  if (z > 1 || z < -1) return NaN;
  if (z === 1) return zetaWhole(n);
  if (z < -0.5) return 2 ** (1 - n) * polylog(n, z * z) - polylog(n, -z);
  if (z <= 0.5) {
    let total = 0;
    let power = z;
    for (let k = 1; k < 200; k += 1) {
      total += power / k ** n;
      power *= z;
      if (Math.abs(power) < 1e-18) break;
    }
    return total;
  }
  const mu = -Math.log(z);
  let harmonic = 0;
  for (let k = 1; k < n; k++) harmonic += 1 / k;
  let total = 0;
  let term = 1; // (−μ)^k/k!
  for (let k = 0; k < 40; k++) {
    if (k === n - 1) total += term * (harmonic - Math.log(mu));
    else total += zetaWhole(n - k) * term;
    term *= -mu / (k + 1);
  }
  return total;
}

/** ζ(3), ζ(5), ζ(7) to double precision: no closed form to compute them from. */
const ZETA_ODD: Record<number, number> = {
  3: 1.2020569031595942,
  5: 1.03692775514337,
  7: 1.0083492773819227,
};

/**
 * ζ at a whole number: Bernoulli at 0 and below and at even s, known
 * constants at small odd s, the series above. Exact to the last digit,
 * since polylog's expansion near 1 adds these up.
 */
function zetaWhole(s: number): number {
  if (s === 1) return NaN;
  if (s === 0) return -0.5;
  if (s < 0) return (-1) ** -s * (BERNOULLI[1 - s] / (1 - s));
  if (s % 2 === 0 && s <= 40) {
    let factorial = 1;
    for (let k = 2; k <= s; k++) factorial *= k;
    return (
      ((-1) ** (s / 2 + 1) * BERNOULLI[s] * (2 * Math.PI) ** s) /
      (2 * factorial)
    );
  }
  return ZETA_ODD[s] ?? zeta(s);
}

/**
 * The inverse tangent integral Ti₂(z) = ∫₀^z arctan t/t dt: odd, and
 * Ti₂(z) = Ti₂(1/z) + (π/2)ln z above 1.
 */
export function ti2(z: number): number {
  if (z < 0) return -ti2(-z);
  if (z > 1) return ti2(1 / z) + (Math.PI / 2) * Math.log(z);
  return integrate((t) => (t === 0 ? 1 : Math.atan(t) / t), 0, z, 0.25);
}

/**
 * Fresnel C and S together: the series below 1.5 and the continued fraction
 * for erfc above it (Numerical Recipes' frenel), the same method as the
 * shader. Quadrature of cos(πt²/2) out to t = 1024 gave −0.88 for C(1024),
 * which is 0.5 (2026-11-24 review).
 */
function fresnel(x: number): [number, number] {
  const t = Math.abs(x);
  const sign = Math.sign(x);
  if (t < 1.5) {
    const p = (Math.PI / 2) * t * t;
    let c = 0;
    let s = 0;
    let term = t;
    for (let k = 0; k < 80; k += 1) {
      if (k > 0) term *= p / k;
      const add = term / (2 * k + 1);
      const sgn = k % 4 < 2 ? 1 : -1;
      if (k % 2 === 0) c += sgn * add;
      else s += sgn * add;
      if (add < 1e-17) break;
    }
    return [sign * c, sign * s];
  }
  type C = [number, number];
  const mul = (a: C, b: C): C => [
    a[0] * b[0] - a[1] * b[1],
    a[0] * b[1] + a[1] * b[0],
  ];
  const inv = (b: C): C => {
    const d = b[0] * b[0] + b[1] * b[1];
    return [b[0] / d, -b[1] / d];
  };
  const pt2 = Math.PI * t * t;
  let b: C = [1, -pt2];
  let c: C = [1e300, 0];
  let d = inv(b);
  let h = d;
  let n = -1;
  for (let k = 2; k < 200; k += 1) {
    n += 2;
    const a = -n * (n + 1);
    b = [b[0] + 4, b[1]];
    d = inv([a * d[0] + b[0], a * d[1] + b[1]]);
    const ic = inv(c);
    c = [b[0] + a * ic[0], b[1] + a * ic[1]];
    const del = mul(c, d);
    h = mul(h, del);
    if (Math.abs(del[0] - 1) + Math.abs(del[1]) < 1e-16) break;
  }
  h = mul([t, -t], h);
  // The phase πt²/2 taken mod 2π through t² mod 4, exact for t² < 2⁵³.
  const r = (t * t) % 4;
  const e: C = [Math.cos((Math.PI / 2) * r), Math.sin((Math.PI / 2) * r)];
  const eh = mul(e, h);
  const cs = mul([0.5, 0.5], [1 - eh[0], -eh[1]]);
  return [sign * cs[0], sign * cs[1]];
}
export const fresnelS = (x: number) => fresnel(x)[1];
export const fresnelC = (x: number) => fresnel(x)[0];

/** J_ν(x): Bessel's integral for a whole order, the series otherwise. */
export function besselJ(nu: number, x: number): number {
  if (x === 0) return nu === 0 ? 1 : Number.isInteger(nu) || nu > 0 ? 0 : NaN;
  if (Number.isInteger(nu)) {
    // The trapezoid rule on the even, periodic integrand: its error is
    // J_{2N±ν}(x), so N clears the order and |x| with room to spare.
    const N = Math.ceil((Math.abs(nu) + Math.abs(x)) / 2) + 40;
    const h = Math.PI / N;
    let total = 0.5 * (1 + Math.cos(nu * Math.PI));
    for (let i = 1; i < N; i += 1)
      total += Math.cos(nu * i * h - x * Math.sin(i * h));
    return (total * h) / Math.PI;
  }
  let total = 0;
  for (let k = 0; k < 120; k += 1) {
    const term =
      ((-1) ** k * (x / 2) ** (2 * k + nu)) /
      (gamma(k + 1) * gamma(k + nu + 1));
    total += term;
    if (Math.abs(term) < 1e-18 * Math.max(1, Math.abs(total)) && k > x) break;
  }
  return total;
}

/**
 * I_ν(x), the modified Bessel function: J's integral with the oscillation
 * taken out, (1/π)∫₀^π e^{x cos u} cos(νu) du for a whole order, its series
 * otherwise. Both converge fast; the trapezoid rule on the periodic integrand
 * is spectrally accurate, as it is for J.
 */
export function besselI(nu: number, x: number): number {
  if (x === 0) return nu === 0 ? 1 : Number.isInteger(nu) || nu > 0 ? 0 : NaN;
  if (Number.isInteger(nu)) {
    const N = Math.ceil(Math.abs(nu) + 2 * Math.abs(x)) + 40;
    const h = Math.PI / N;
    let total = 0.5 * (Math.exp(x) + Math.exp(-x) * Math.cos(nu * Math.PI));
    for (let i = 1; i < N; i += 1)
      total += Math.exp(x * Math.cos(i * h)) * Math.cos(nu * i * h);
    return (total * h) / Math.PI;
  }
  let total = 0;
  for (let k = 0; k < 200; k += 1) {
    const term = (x / 2) ** (2 * k + nu) / (gamma(k + 1) * gamma(k + nu + 1));
    total += term;
    if (Math.abs(term) < 1e-18 * Math.max(1, Math.abs(total)) && k > x) break;
  }
  return total;
}

/** Lambert W, the principal branch, by Halley's iteration. */
export function lambertW(x: number): number {
  const branch = -1 / Math.E;
  if (x < branch - 1e-16) return NaN;
  if (x === 0) return 0;
  // Near the branch point Halley's iteration crawls (W′ is infinite there),
  // so the series in p = √(2(ex + 1)) is used instead.
  const p = Math.sqrt(Math.max(0, 2 * (Math.E * x + 1)));
  if (p < 1e-3)
    return -1 + p - (p * p) / 3 + (11 / 72) * p ** 3 - (43 / 540) * p ** 4;
  let w = x < 1 ? x * (1 - x) : Math.log(x) - Math.log(Math.log(x) + 1);
  if (x < 0) w = -0.5;
  for (let i = 0; i < 60; i += 1) {
    const e = Math.exp(w);
    const f = w * e - x;
    const next = w - f / (e * (w + 1) - ((w + 2) * f) / (2 * w + 2));
    if (Math.abs(next - w) < 1e-15 * (1 + Math.abs(next))) return next;
    w = next;
  }
  return w;
}

/**
 * e^{−x}x^a·Σ xⁿ/(a(a+1)…(a+n)), which is γ(a, x) for a > 0: converges
 * quickly for x < a + 1.
 */
function lowerGammaSeries(a: number, x: number): number {
  let term = 1 / a;
  let sum = term;
  for (let n = 1; n < 500; n++) {
    term *= x / (a + n);
    sum += term;
    if (Math.abs(term) < Math.abs(sum) * 1e-16) break;
  }
  return sum * Math.exp(-x + a * Math.log(x));
}

/**
 * Γ(a, x) for x > 0 by its continued fraction (Lentz's method), which
 * converges quickly for x > a + 1 and for any a.
 */
function upperGammaFraction(a: number, x: number): number {
  const tiny = 1e-300;
  let b = x + 1 - a;
  let c = 1 / tiny;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < tiny) d = tiny;
    c = b + an / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const step = d * c;
    h *= step;
    if (Math.abs(step - 1) < 1e-16) break;
  }
  return Math.exp(-x + a * Math.log(x)) * h;
}

/** E₁(x) = Γ(0, x) for x > 0. */
function expIntegralE1(x: number): number {
  if (x > 1) return upperGammaFraction(0, x);
  let sum = 0;
  let term = 1;
  for (let k = 1; k < 200; k++) {
    term *= -x / k;
    sum += term / k;
    if (Math.abs(term / k) < 1e-17) break;
  }
  return -0.5772156649015329 - Math.log(x) - sum;
}

/**
 * The upper incomplete gamma function Γ(a, x) = ∫ₓ^∞ t^{a−1}e^{−t} dt, for
 * x > 0 and any real a (Special-01). For a ≤ 0 a whole number it comes down
 * from Γ(0, x) = E₁(x) by Γ(a, x) = (Γ(a+1, x) − x^a e^{−x})/a.
 */
export function upperGamma(a: number, x: number): number {
  if (!(x >= 0) || !Number.isFinite(a)) return NaN;
  if (x === 0) return a > 0 ? gamma(a) : NaN;
  if (a <= 0 && Number.isInteger(a)) {
    let value = expIntegralE1(x);
    for (let k = -1; k >= a; k--) value = (value - x ** k * Math.exp(-x)) / k;
    return value;
  }
  if (a <= 0) {
    // Up to a positive order, then back down the recurrence.
    const n = Math.ceil(-a) + 1;
    let value = upperGamma(a + n, x);
    for (let k = n - 1; k >= 0; k--)
      value = (value - x ** (a + k) * Math.exp(-x)) / (a + k);
    return value;
  }
  return x < a + 1
    ? gamma(a) - lowerGammaSeries(a, x)
    : upperGammaFraction(a, x);
}

/** The lower incomplete gamma function γ(a, x) = ∫₀ˣ t^{a−1}e^{−t} dt, a > 0. */
export function lowerGamma(a: number, x: number): number {
  if (!(a > 0) || !(x >= 0)) return NaN;
  if (x === 0) return 0;
  return x < a + 1
    ? lowerGammaSeries(a, x)
    : gamma(a) - upperGammaFraction(a, x);
}

/** Ai(0), −Ai′(0): the Airy functions' starting values. */
const AIRY_C1 = 0.3550280538878172;
const AIRY_C2 = 0.2588194037928068;

/**
 * Ai, Ai′, Bi, Bi′ at x (Special-04): the Maclaurin series f, g of
 * y″ = xy for −8 ≤ x ≤ 5, where it keeps nine digits or more (past 5 Ai is
 * too small for the series, whose terms grow like Bi), and the
 * asymptotic expansions in ζ = ⅔|x|^{3/2} beyond (DLMF 9.7.5–9.7.12).
 */
export function airy(x: number): [number, number, number, number] {
  if (!Number.isFinite(x)) return [NaN, NaN, NaN, NaN];
  if (x >= -8 && x <= 5) {
    let f = 0;
    let g = 0;
    let fp = 0;
    let gp = 0;
    // f = Σ 3ᵏ(⅓)ₖ x^{3k}/(3k)!, g = Σ 3ᵏ(⅔)ₖ x^{3k+1}/(3k+1)!, termwise.
    let tf = 1;
    let tg = x;
    const x3 = x * x * x;
    for (let k = 0; k < 200; k++) {
      f += tf;
      g += tg;
      if (k > 0) fp += (3 * k * tf) / x;
      gp += x === 0 ? (k === 0 ? 1 : 0) : ((3 * k + 1) * tg) / x;
      const nf = (tf * x3) / ((3 * k + 2) * (3 * k + 3));
      const ng = (tg * x3) / ((3 * k + 3) * (3 * k + 4));
      if (Math.abs(nf) + Math.abs(ng) < 1e-18 * (Math.abs(f) + Math.abs(g) + 1))
        break;
      tf = nf;
      tg = ng;
    }
    if (x === 0) fp = 0;
    return [
      AIRY_C1 * f - AIRY_C2 * g,
      AIRY_C1 * fp - AIRY_C2 * gp,
      Math.sqrt(3) * (AIRY_C1 * f + AIRY_C2 * g),
      Math.sqrt(3) * (AIRY_C1 * fp + AIRY_C2 * gp),
    ];
  }
  const z = Math.abs(x);
  const zeta = (2 / 3) * z ** 1.5;
  const u = [1];
  const v = [1];
  for (let k = 1; k <= 12; k++) {
    u.push(
      (u[k - 1] * (6 * k - 5) * (6 * k - 3) * (6 * k - 1)) /
        ((2 * k - 1) * 216 * k)
    );
    v.push((-(6 * k + 1) / (6 * k - 1)) * u[k]);
  }
  const root = Math.sqrt(Math.PI);
  const q = z ** 0.25;
  if (x > 0) {
    let su = 0;
    let sv = 0;
    let suAlt = 0;
    let svAlt = 0;
    for (let k = 0; k <= 12; k++) {
      const p = zeta ** -k;
      su += u[k] * p;
      sv += v[k] * p;
      suAlt += (-1) ** k * u[k] * p;
      svAlt += (-1) ** k * v[k] * p;
    }
    const decay = Math.exp(-zeta);
    const grow = Math.exp(zeta);
    return [
      (decay * suAlt) / (2 * root * q),
      (-q * decay * svAlt) / (2 * root),
      (grow * su) / (root * q),
      (q * grow * sv) / root,
    ];
  }
  let ue = 0;
  let uo = 0;
  let ve = 0;
  let vo = 0;
  for (let k = 0; 2 * k + 1 <= 12; k++) {
    const s = (-1) ** k;
    ue += s * u[2 * k] * zeta ** (-2 * k);
    uo += s * u[2 * k + 1] * zeta ** (-2 * k - 1);
    ve += s * v[2 * k] * zeta ** (-2 * k);
    vo += s * v[2 * k + 1] * zeta ** (-2 * k - 1);
  }
  const c = Math.cos(zeta - Math.PI / 4);
  const s = Math.sin(zeta - Math.PI / 4);
  return [
    (c * ue + s * uo) / (root * q),
    (q * (s * ve - c * vo)) / root,
    (-s * ue + c * uo) / (root * q),
    (q * (c * ve + s * vo)) / root,
  ];
}

/** K(k), the complete elliptic integral of the first kind, by the AGM. */
export function ellipticK(k: number): number {
  if (Math.abs(k) >= 1) return NaN;
  let a = 1;
  let b = Math.sqrt(1 - k * k);
  for (let i = 0; i < 40 && Math.abs(a - b) > 1e-16; i += 1)
    [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return Math.PI / (2 * a);
}

/** E_{a,b}(z) = Σ zᵏ/Γ(ak + b). */
export function mittagLeffler(a: number, b: number, z: number): number {
  // For z < 0 the series alternates, its largest term is near e^{|z|^{1/a}},
  // and the sum is small: at z = −30 a double keeps ~10⁻³ of noise around
  // e^{−30} (2026-11-24 review). There the closed form for a = 1 and the
  // asymptotic expansion otherwise are used instead.
  if (z < 0 && a > 0 && a <= 2) {
    const closed = mittagLefflerOne(a, b, z);
    if (closed !== undefined) return closed;
    // Past r = |z|^{1/a} = 14 the series loses more (~1e-13·e^r, the
    // largest term times 1/Γ's own error) than the expansion leaves out
    // (~0.1·e^{−r}, measured against erfcx for a = 1/2): both ~1e-7 there.
    if (Math.abs(z) ** (1 / a) > 14) return mittagLefflerAsymptotic(a, b, z);
  }
  return mittagLefflerSeries(a, b, z);
}

/** E_{1,b}(z) = z^{1−b}(e^z − Σ_{k<b−1} z^k/k!) for whole b from 1 to 8. */
function mittagLefflerOne(a: number, b: number, z: number) {
  if (a !== 1 || !Number.isInteger(b) || b < 1 || b > 8) return undefined;
  let partial = 0;
  let term = 1;
  for (let k = 0; k < b - 1; k += 1) {
    partial += term;
    term *= z / (k + 1);
  }
  return z ** (1 - b) * (Math.exp(z) - partial);
}

/**
 * E_{a,b}(z) for z → −∞ and 0 < a ≤ 2 (Gorenflo, Kilbas, Mainardi and
 * Rogosin, §4.7): −Σ z^{−k}/Γ(b − ak), cut where its terms stop shrinking,
 * plus for a > 1 the pair of decaying exponentials from t = |z|^{1/a}e^{±iπ/a}.
 */
export function mittagLefflerAsymptotic(
  a: number,
  b: number,
  z: number
): number {
  let sum = 0;
  let previous = Infinity;
  for (let k = 1; k <= 80; k += 1) {
    const term = -(z ** -k) * reciprocalGamma(b - a * k);
    if (term !== 0) {
      if (Math.abs(term) > previous) break;
      previous = Math.abs(term);
    }
    sum += term;
  }
  if (a > 1) {
    const r = Math.abs(z) ** (1 / a);
    const theta = Math.PI / a;
    sum +=
      (2 / a) *
      r ** (1 - b) *
      Math.exp(r * Math.cos(theta)) *
      Math.cos((1 - b) * theta + r * Math.sin(theta));
  }
  return sum;
}

/** ln Γ(x) for x > 0, by Stirling after shifting x past 15. */
function lnGammaPositive(x: number): number {
  let shift = 0;
  while (x < 15) {
    shift -= Math.log(x);
    x += 1;
  }
  return (
    shift +
    (x - 0.5) * Math.log(x) -
    x +
    0.9189385332046728 +
    1 / (12 * x) -
    1 / (360 * x ** 3) +
    1 / (1260 * x ** 5)
  );
}

function mittagLefflerSeries(a: number, b: number, z: number): number {
  // Each term through logarithms once Γ is large: z^k and Γ(ak + b) both
  // overflow long before their ratio does, and E_{1,1}(100) = e^100 came
  // out non-finite (2026-11-24 review).
  const lz = Math.log(Math.abs(z));
  let sum = 0;
  let quiet = 0;
  for (let k = 0; k < 2000; k += 1) {
    const arg = a * k + b;
    let term: number;
    if (k > 0 && z === 0) term = 0;
    else if (arg > 30) {
      const sgn = z < 0 && k % 2 === 1 ? -1 : 1;
      term = sgn * Math.exp(k * lz - lnGammaPositive(arg));
    } else term = z ** k * reciprocalGamma(arg);
    sum += term;
    if (Math.abs(term) <= 1e-17 * Math.max(1, Math.abs(sum))) {
      quiet += 1;
      if (quiet > 6 && k > 2 * Math.abs(z)) break;
    } else quiet = 0;
  }
  return sum;
}

// ---- the catalogue --------------------------------------------------------------

export interface SpecialFunction {
  /** The callee's symbol in a tree: `Gamma`, `Li_2`, `Si`. */
  symbol: string;
  /** What it is, in words. */
  name: string;
  /** How a call reads, as LaTeX with #1, #2 for the arguments. */
  notation: string;
  arity: number;
  evaluate: (...args: number[]) => number;
  /** Desmos expressions defining it, in order. Built-ins have none. */
  definitions: string[];
  /** Functions its definitions call. */
  needs: string[];
  /** Where the definition gives the right value, when not everywhere. */
  domain?: string;
  /** A point inside the domain, for tests: 0.4, 1.4, … when not given. */
  sample?: number[];
}

const L = (s: string) => `\\left(${s}\\right)`;
/**
 * Integration variables nobody's graph is likely to define: Desmos refuses an
 * integral over a name already defined, so with a slider called t every
 * definition written over plain t would break.
 */
const T = "t_{sf}";
const U = "u_{sf}";
const K = "k_{sf}";

/** A number as Desmos LaTeX, to full precision, without e-notation. */
function desmosNumber(v: number): string {
  if (v === 0) return "0";
  const [mantissa, exponent] = v.toExponential(16).split("e");
  const e = Number(exponent);
  return e >= -4 && e <= 4
    ? String(Number(v.toPrecision(17)))
    : `${Number(mantissa)}\\cdot10^{${e}}`;
}

/**
 * Liₛ(w) for 0 ≤ w ≤ 1 as Desmos LaTeX, the way {@link polylog} computes
 * it: the power series to w = ½, then the expansion in ln w,
 *
 *   Liₛ(w) = Σ_{k≠s−1} ζ(s−k)(ln w)^k/k! + (ln w)^{s−1}(Hₛ₋₁ − ln(−ln w))/(s−1)!,
 *
 * whose coefficients ζ(s−k)/k! fall like (2π)^{−k}. Sums, not integrals:
 * a curve through Li₃ samples it hundreds of times, and Desmos's numerical
 * integrals made such a curve take minutes to draw.
 */
function polylogPositiveLatex(s: number, w: string): string {
  const lnw = `\\ln${L(w)}`;
  const coefficients: string[] = [];
  let factorial = 1;
  for (let k = 0; k <= 20; k++) {
    if (k > 0) factorial *= k;
    coefficients.push(
      k === s - 1 ? "0" : desmosNumber(zetaWhole(s - k) / factorial)
    );
  }
  let harmonic = 0;
  for (let k = 1; k < s; k++) harmonic += 1 / k;
  let sFactorial = 1;
  for (let k = 2; k < s; k++) sFactorial *= k;
  const series = `\\sum_{${K}=1}^{40}\\frac{${L(w)}^{${K}}}{${K}^{${s}}}`;
  const expansion =
    `\\sum_{${K}=0}^{20}\\left[${coefficients.join(",")}\\right]\\left[${K}+1\\right]${L(lnw)}^{${K}}` +
    `+\\frac{${L(lnw)}^{${s - 1}}}{${sFactorial}}\\left(${desmosNumber(harmonic)}-\\ln${L(`-${lnw}`)}\\right)`;
  return `\\left\\{${w}\\le0.5:${series},${w}=1:${desmosNumber(zetaWhole(s))},${expansion}\\right\\}`;
}

/**
 * The Desmos definition of Liₛ on [−1, 1]: below −½ by the duplication
 * formula Liₛ(z) = 2^{1−s}Liₛ(z²) − Liₛ(−z), whose arguments are in (0, 1].
 */
function polylogUnitLatex(s: number, z: string): string {
  return (
    `\\left\\{${z}<-0.5:` +
    `2^{${1 - s}}${polylogPositiveLatex(s, `${z}^{2}`)}-${polylogPositiveLatex(s, `-${L(z)}`)},` +
    `${polylogPositiveLatex(s, z)}\\right\\}`
  );
}

function polylogDefinition(s: number): string {
  return `\\operatorname{Li}_{${s}}${L("z")}=${polylogUnitLatex(s, "z")}`;
}

/**
 * Li₂ everywhere below 1: on [−1, 1] as Liₛ is, and below −1 by the
 * inversion Li₂(z) = −π²/6 − ln²(−z)/2 − Li₂(1/z).
 */
function dilogDefinition(): string {
  const inverse = "\\frac{1}{z}";
  return (
    `\\operatorname{Li}_{2}${L("z")}=\\left\\{z<-1:` +
    `-\\frac{\\pi^{2}}{6}-\\frac{\\left(\\ln${L("-z")}\\right)^{2}}{2}-${polylogUnitLatex(2, inverse)},` +
    `${polylogUnitLatex(2, "z")}\\right\\}`
  );
}

/** The helpers every ₚF_q shares, as one entry. */
const HYP_HELPERS = "hyp_helpers";
const subscriptDigits = (p: number, q: number) => `${p}${q}`;

/**
 * ₚF_q for each p ≤ q + 1 up to 3, typed hyp_{pq}(a₁…, b₁…, z): one
 * set of helpers serves all of them (hypergeometricDesmos.ts), so the
 * shapes listed are only the ones a name is made for.
 */
const HYPERGEOMETRIC: SpecialFunction[] = [
  {
    symbol: HYP_HELPERS,
    name: "the helpers of the generalized hypergeometric functions",
    notation: "",
    arity: 0,
    evaluate: () => NaN,
    definitions: hypergeometricHelpers(),
    needs: [],
  },
];
for (let q = 0; q <= 3; q++)
  for (let p = 0; p <= Math.min(3, q + 1); p++) {
    if (p === 0 && q === 0) continue;
    const pq = subscriptDigits(p, q);
    HYPERGEOMETRIC.push({
      symbol: `hyp_${pq}`,
      name: `the generalized hypergeometric function ${p}F${q}`,
      notation: `\\operatorname{hyp}_{${pq}}${L(
        Array.from({ length: p + q + 1 }, (_, i) => `#${i + 1}`).join(",")
      )}`,
      arity: p + q + 1,
      evaluate: (...args: number[]) =>
        hyp(args.slice(0, p), args.slice(p, p + q), args[p + q]),
      definitions: [hypergeometricWrapper(p, q)],
      needs: [HYP_HELPERS],
      domain:
        p === q + 1
          ? "|z| < 1, and z < −1 where the parameters allow"
          : undefined,
      sample: [
        ...Array.from({ length: p + q }, (_, i) => 0.4 + i),
        p === q + 1 ? -0.6 : -3.4,
      ],
    });
  }

export const SPECIAL_FUNCTIONS: readonly SpecialFunction[] = [
  {
    symbol: "Gamma",
    name: "the gamma function",
    notation: `\\Gamma${L("#1")}`,
    arity: 1,
    evaluate: gamma,
    definitions: [`\\Gamma${L("z")}=${L("z-1")}!`],
    needs: [],
  },
  {
    symbol: "Gamma_r",
    name: "1/Γ, which is 0 at Γ's poles",
    notation: `\\frac{1}{\\Gamma${L("#1")}}`,
    arity: 1,
    evaluate: reciprocalGamma,
    definitions: [
      `\\Gamma_{r}${L("z")}=\\left\\{z>0:\\frac{1}{${L("z-1")}!},\\frac{${L("-z")}!\\sin${L("\\pi z")}}{\\pi}\\right\\}`,
    ],
    needs: [],
  },
  {
    symbol: "Beta",
    name: "the beta function β",
    notation: `\\operatorname{Beta}${L("#1,#2")}`,
    arity: 2,
    evaluate: beta,
    definitions: [
      `\\operatorname{Beta}${L("a,b")}=\\frac{\\Gamma${L("a")}\\Gamma${L("b")}}{\\Gamma${L("a+b")}}`,
    ],
    needs: ["Gamma"],
  },
  // Typed as the textbook writes them, Γ(a, x) and γ(a, x): the row keeps
  // that, and the evaluator is handed these names (desmosNotation.ts), since
  // Γ(z) here takes one argument and γ alone is Euler's constant.
  {
    symbol: "Gamma_inc",
    name: "the upper incomplete gamma function Γ(a, x)",
    notation: `\\Gamma${L("#1,#2")}`,
    arity: 2,
    evaluate: upperGamma,
    definitions: [
      `\\Gamma_{inc}${L("a,x")}=\\int_{x}^{\\infty}${T}^{a-1}e^{-${T}}d${T}`,
    ],
    needs: [],
    domain: "x > 0",
  },
  {
    symbol: "gamma_inc",
    name: "the lower incomplete gamma function γ(a, x)",
    notation: `\\gamma${L("#1,#2")}`,
    arity: 2,
    evaluate: lowerGamma,
    definitions: [
      // Below a = 1, t^(a−1) is infinite at 0 and Desmos's quadrature
      // missed by 2 % at a = 0.1 (measured 2026-12-14); with u = tᵃ the
      // integrand e^(−u^(1/a))/a is bounded.
      `\\gamma_{inc}${L("a,x")}=\\left\\{a<1:\\frac{1}{a}\\int_{0}^{x^{a}}e^{-${U}^{\\frac{1}{a}}}d${U},\\int_{0}^{x}${T}^{a-1}e^{-${T}}d${T}\\right\\}`,
    ],
    needs: [],
    domain: "a > 0, x ≥ 0",
  },
  {
    symbol: "psi",
    name: "the digamma function ψ = Γ′/Γ",
    notation: `\\psi${L("#1")}`,
    arity: 1,
    evaluate: digamma,
    definitions: [
      `\\psi${L("z")}=\\frac{d}{dz}\\ln${L("\\left|\\Gamma\\left(z\\right)\\right|")}`,
    ],
    needs: ["Gamma"],
  },
  {
    symbol: "zeta",
    name: "the Riemann zeta function",
    notation: `\\zeta${L("#1")}`,
    arity: 1,
    evaluate: zeta,
    definitions: [
      `\\zeta${L("s")}=\\sum_{n=1}^{9}n^{-s}+\\frac{10^{1-s}}{s-1}+\\frac{10^{-s}}{2}+\\frac{s\\cdot10^{-s-1}}{12}-\\frac{s${L("s+1")}${L("s+2")}10^{-s-3}}{720}+\\frac{s${L("s+1")}${L("s+2")}${L("s+3")}${L("s+4")}10^{-s-5}}{30240}-\\frac{s${L("s+1")}${L("s+2")}${L("s+3")}${L("s+4")}${L("s+5")}${L("s+6")}10^{-s-7}}{1209600}`,
    ],
    needs: [],
    domain: "s > −3, s ≠ 1",
  },
  {
    symbol: "erf",
    name: "the error function",
    notation: `\\operatorname{erf}${L("#1")}`,
    arity: 1,
    evaluate: erf,
    definitions: [],
    needs: [],
  },
  {
    symbol: "erfc",
    name: "the complementary error function",
    notation: `\\operatorname{erfc}${L("#1")}`,
    arity: 1,
    evaluate: erfc,
    definitions: [
      `\\operatorname{erfc}${L("z")}=1-\\operatorname{erf}${L("z")}`,
    ],
    needs: [],
  },
  {
    symbol: "erfi",
    name: "the imaginary error function",
    notation: `\\operatorname{erfi}${L("#1")}`,
    arity: 1,
    evaluate: erfi,
    definitions: [
      `\\operatorname{erfi}${L("z")}=\\frac{2}{\\sqrt{\\pi}}\\int_{0}^{z}e^{${T}^{2}}d${T}`,
    ],
    needs: [],
  },
  {
    symbol: "Si",
    name: "the sine integral",
    notation: `\\operatorname{Si}${L("#1")}`,
    arity: 1,
    evaluate: Si,
    definitions: [
      `\\operatorname{Si}${L("z")}=\\int_{0}^{z}\\frac{\\sin${L(T)}}{${T}}d${T}`,
    ],
    needs: [],
  },
  {
    symbol: "Ci",
    name: "the cosine integral",
    notation: `\\operatorname{Ci}${L("#1")}`,
    arity: 1,
    evaluate: Ci,
    definitions: [
      `\\operatorname{Ci}${L("z")}=${EULER}+\\ln${L("z")}+\\int_{0}^{z}\\frac{\\cos${L(T)}-1}{${T}}d${T}`,
    ],
    needs: [],
    domain: "z > 0",
  },
  {
    symbol: "Shi",
    name: "the hyperbolic sine integral",
    notation: `\\operatorname{Shi}${L("#1")}`,
    arity: 1,
    evaluate: Shi,
    definitions: [
      `\\operatorname{Shi}${L("z")}=\\int_{0}^{z}\\frac{\\sinh${L(T)}}{${T}}d${T}`,
    ],
    needs: [],
  },
  {
    symbol: "Chi",
    name: "the hyperbolic cosine integral",
    notation: `\\operatorname{Chi}${L("#1")}`,
    arity: 1,
    evaluate: Chi,
    definitions: [
      `\\operatorname{Chi}${L("z")}=${EULER}+\\ln${L("z")}+\\int_{0}^{z}\\frac{\\cosh${L(T)}-1}{${T}}d${T}`,
    ],
    needs: [],
    domain: "z > 0",
  },
  {
    symbol: "Ei",
    name: "the exponential integral",
    notation: `\\operatorname{Ei}${L("#1")}`,
    arity: 1,
    evaluate: Ei,
    definitions: [
      `\\operatorname{Ei}${L("z")}=${EULER}+\\ln${L("\\left|z\\right|")}+\\int_{0}^{z}\\frac{e^{${T}}-1}{${T}}d${T}`,
    ],
    needs: [],
    domain: "z ≠ 0",
  },
  {
    symbol: "li",
    name: "the logarithmic integral",
    notation: `\\operatorname{li}${L("#1")}`,
    arity: 1,
    evaluate: li,
    definitions: [
      `\\operatorname{li}${L("z")}=\\operatorname{Ei}${L("\\ln" + L("z"))}`,
    ],
    needs: ["Ei"],
    domain: "z > 0, z ≠ 1",
  },
  {
    symbol: "Li_2",
    name: "the dilogarithm",
    notation: `\\operatorname{Li}_{2}${L("#1")}`,
    arity: 1,
    evaluate: dilog,
    definitions: [dilogDefinition()],
    needs: [],
    domain: "z ≤ 1 (beyond 1 it is complex)",
  },
  {
    symbol: "Li_3",
    name: "the trilogarithm",
    notation: `\\operatorname{Li}_{3}${L("#1")}`,
    arity: 1,
    evaluate: (z) => polylog(3, z),
    definitions: [polylogDefinition(3)],
    needs: [],
    domain: "−1 ≤ z ≤ 1",
  },
  {
    symbol: "Li_4",
    name: "the polylogarithm of order 4",
    notation: `\\operatorname{Li}_{4}${L("#1")}`,
    arity: 1,
    evaluate: (z) => polylog(4, z),
    definitions: [polylogDefinition(4)],
    needs: [],
    domain: "−1 ≤ z ≤ 1",
  },
  {
    symbol: "Ti_2",
    name: "the inverse tangent integral",
    notation: `\\operatorname{Ti}_{2}${L("#1")}`,
    arity: 1,
    evaluate: ti2,
    definitions: [
      `\\operatorname{Ti}_{2}${L("z")}=\\int_{0}^{z}\\frac{\\arctan${L(T)}}{${T}}d${T}`,
    ],
    needs: [],
  },
  {
    symbol: "FresnelS",
    name: "the Fresnel sine integral S",
    notation: `\\operatorname{FresnelS}${L("#1")}`,
    arity: 1,
    evaluate: fresnelS,
    definitions: [
      `\\operatorname{FresnelS}${L("z")}=\\int_{0}^{z}\\sin${L(`\\frac{\\pi ${T}^{2}}{2}`)}d${T}`,
    ],
    needs: [],
  },
  {
    symbol: "FresnelC",
    name: "the Fresnel cosine integral C",
    notation: `\\operatorname{FresnelC}${L("#1")}`,
    arity: 1,
    evaluate: fresnelC,
    definitions: [
      `\\operatorname{FresnelC}${L("z")}=\\int_{0}^{z}\\cos${L(`\\frac{\\pi ${T}^{2}}{2}`)}d${T}`,
    ],
    needs: [],
  },
  {
    symbol: "BesselJ",
    name: "the Bessel function of the first kind J",
    notation: `\\operatorname{BesselJ}${L("#1,#2")}`,
    arity: 2,
    evaluate: besselJ,
    definitions: [
      // Whole n: Bessel's integral. Any other order (z > 0): the power
      // series near 0, Schläfli's integral beyond, where the series would
      // cancel; the infinite bound is Desmos's own (measured 2026-12-14).
      `\\operatorname{BesselJ}${L("n,z")}=\\left\\{\\operatorname{mod}${L("n,1")}=0:\\frac{1}{\\pi}\\int_{0}^{\\pi}\\cos${L(`n${U}-z\\sin${L(U)}`)}d${U},z=0:\\left\\{n>0:0\\right\\},0<z\\le4:${L(`\\sum_{${U}=0}^{40}\\frac{\\left(-1\\right)^{${U}}${L("\\frac{z}{2}")}^{2${U}+n}}{${U}!${L(`${U}+n`)}!}`)},z>4:\\frac{1}{\\pi}\\int_{0}^{\\pi}\\cos${L(`n${U}-z\\sin${L(U)}`)}d${U}-\\frac{\\sin${L("n\\pi")}}{\\pi}\\int_{0}^{\\infty}e^{-z\\sinh${L(U)}-n${U}}d${U}\\right\\}`,
    ],
    needs: [],
    domain: "any order; z > 0 for an order that is not whole",
  },
  {
    symbol: "BesselI",
    name: "the modified Bessel function of the first kind I",
    notation: `\\operatorname{BesselI}${L("#1,#2")}`,
    arity: 2,
    evaluate: besselI,
    definitions: [
      // As for BesselJ: the integral at whole n; the series near 0 and
      // Schläfli's integral beyond for any other order, z > 0.
      `\\operatorname{BesselI}${L("n,z")}=\\left\\{\\operatorname{mod}${L("n,1")}=0:\\frac{1}{\\pi}\\int_{0}^{\\pi}e^{z\\cos${L(U)}}\\cos${L(`n${U}`)}d${U},z=0:\\left\\{n>0:0\\right\\},0<z\\le4:${L(`\\sum_{${U}=0}^{40}\\frac{${L("\\frac{z}{2}")}^{2${U}+n}}{${U}!${L(`${U}+n`)}!}`)},z>4:\\frac{1}{\\pi}\\int_{0}^{\\pi}e^{z\\cos${L(U)}}\\cos${L(`n${U}`)}d${U}-\\frac{\\sin${L("n\\pi")}}{\\pi}\\int_{0}^{\\infty}e^{-z\\cosh${L(U)}-n${U}}d${U}\\right\\}`,
    ],
    needs: [],
    domain: "any order; z > 0 for an order that is not whole",
  },
  {
    symbol: "W_0",
    name: "the Lambert W function, principal branch W₀",
    notation: `W_{0}${L("#1")}`,
    arity: 1,
    evaluate: lambertW,
    definitions: [
      `W_{0}${L("z")}=\\frac{1}{\\pi}\\int_{0}^{\\pi}\\ln${L(`1+\\frac{z\\sin${L(U)}}{${U}}e^{${U}\\cot${L(U)}}`)}d${U}`,
    ],
    needs: [],
    domain: "z ≥ −1/e",
  },
  {
    symbol: "EllipticK",
    name: "the complete elliptic integral of the first kind K",
    notation: `\\operatorname{EllipticK}${L("#1")}`,
    arity: 1,
    evaluate: ellipticK,
    definitions: [
      `\\operatorname{EllipticK}${L("k")}=\\int_{0}^{\\frac{\\pi}{2}}\\frac{1}{\\sqrt{1-k^{2}\\sin^{2}${L(U)}}}d${U}`,
    ],
    needs: [],
    domain: "−1 < k < 1",
  },
  {
    symbol: "E_ML",
    name: "the Mittag-Leffler function E_{a,b}",
    notation: `E_{ML}${L("#1,#2,#3")}`,
    arity: 3,
    evaluate: mittagLeffler,
    definitions: [
      `E_{ML}${L("a,b,z")}=\\sum_{k=0}^{100}z^{k}\\Gamma_{r}${L("ak+b")}`,
    ],
    needs: ["Gamma_r"],
    domain: "E_ML(a, b, z) is E_{a,b}(z); |z| up to about 30",
  },
  ...HYPERGEOMETRIC,
  // J_n, P_n^m, Li_s and the rest typed with a variable subscript.
  ...SUBSCRIPT_FAMILIES,
];

const BY_SYMBOL = new Map(SPECIAL_FUNCTIONS.map((f) => [f.symbol, f]));

export function specialFunction(symbol: string): SpecialFunction | undefined {
  return BY_SYMBOL.get(symbol);
}

/**
 * The Desmos definitions for every special function in `symbols`, with what
 * they depend on first, each once.
 */
export function desmosDefinitions(symbols: Iterable<string>): string[] {
  return definitionEntries(symbols).map((d) => d.latex);
}

/** As {@link desmosDefinitions}, with the symbol each definition belongs to. */
export function definitionEntries(
  symbols: Iterable<string>
): { symbol: string; latex: string }[] {
  const out: { symbol: string; latex: string }[] = [];
  const seen = new Set<string>();
  const add = (symbol: string) => {
    if (seen.has(symbol)) return;
    seen.add(symbol);
    const f = BY_SYMBOL.get(symbol);
    if (f === undefined) return;
    f.needs.forEach(add);
    for (const latex of f.definitions) out.push({ symbol, latex });
  };
  for (const symbol of symbols) add(symbol);
  return out;
}

// ---- typing them in Desmos -------------------------------------------------------

/**
 * Names Desmos must know as operator names for the functions to be typed.
 *
 * Without them, `\operatorname{Ei}` survives being pasted, but the moment the
 * line is edited Desmos's MathQuill writes it back as the letters E·i, and
 * the definition becomes "too many variables". Added to the calculator's
 * MathQuill config, typing E then i makes `\operatorname{Ei}` itself, and it
 * stays that way through arrow keys and edits (measured key by key in live
 * Desmos, 2026-11-23). `Li` covers `\operatorname{Li}_{2}`.
 */
export const DESMOS_OPERATOR_NAMES = [
  // Not B, S, C, J, K: single letters a graph already uses for its own
  // things (C is every integration constant).
  "Beta",
  "FresnelS",
  "FresnelC",
  "BesselJ",
  "BesselI",
  "EllipticK",
  // hyp_{pq}, the generalized hypergeometric functions.
  "hyp",
  "Ei",
  "Si",
  "Ci",
  "Shi",
  "Chi",
  "li",
  "Li",
  "Ti",
  "erfc",
  "erfi",
  "Ai",
  "Bi",
  "Aip",
  "Bip",
];

/**
 * Names typed only with variable subscripts on (the Vector Rows setting):
 * sn, cn, dn (so c then n typed together makes cn, never c·n), and each
 * family's full name, Hermite, Catalan, Struve and the rest.
 */
export const SHORT_OPERATOR_NAMES = ["sn", "cn", "dn", ...TYPED_FAMILY_NAMES];

/** Greek names typed as words: Gamma becomes Γ, psi ψ, zeta ζ, gamma γ (Euler's constant). */
export const DESMOS_AUTO_COMMANDS = ["Gamma", "psi", "zeta", "gamma"];

/** A MathQuill config with the special functions' names added, once. */
/** A space-separated list with `names` added where it lacks them. */
const listWith = (names: readonly string[]) =>
  rememberByText((list) => {
    const have = new Set(list.split(/\s+/).filter(Boolean));
    const missing = names.filter((n) => !have.has(n));
    return missing.length === 0 ? list : `${list} ${missing.join(" ")}`.trim();
  });
const withOperators = listWith(DESMOS_OPERATOR_NAMES);
const withShortOperators = listWith([
  ...DESMOS_OPERATOR_NAMES,
  ...SHORT_OPERATOR_NAMES,
]);
const withCommands = listWith(DESMOS_AUTO_COMMANDS);

/** Asked for every row's math at every redraw, so the lists are kept. */
export function withSpecialFunctionNames<
  T extends { autoOperatorNames?: string; autoCommands?: string },
>(config: T): T {
  const operators = variableSubscriptsOn() ? withShortOperators : withOperators;
  config.autoOperatorNames = operators(config.autoOperatorNames ?? "");
  config.autoCommands = withCommands(config.autoCommands ?? "");
  return config;
}

// ---- the folder the definitions live in ------------------------------------------

export const SPECIAL_FUNCTIONS_FOLDER_ID = "dsm-special-functions";

/**
 * Graph-state items that define `symbols` out of the way: one folder,
 * collapsed and secret (Desmos does not list a secret folder outside
 * author mode, on desmos.com or the API), holding each definition read-only
 * and hidden, so it neither plots (Desmos graphs any one-variable function
 * definition) nor can be edited by accident. The functions still work
 * everywhere else in the graph.
 */
export function definitionFolderItems(symbols: Iterable<string>) {
  const entries = definitionEntries(symbols);
  const slug = (symbol: string, i: number) =>
    `${SPECIAL_FUNCTIONS_FOLDER_ID}-${symbol.replace(/[^a-zA-Z0-9]/g, "")}-${i}`;
  const counts = new Map<string, number>();
  return {
    folder: {
      type: "folder" as const,
      id: SPECIAL_FUNCTIONS_FOLDER_ID,
      title: "Special functions (Calculus Lab)",
      collapsed: true,
      secret: true,
    },
    expressions: entries.map(({ symbol, latex }) => {
      const i = counts.get(symbol) ?? 0;
      counts.set(symbol, i + 1);
      return {
        type: "expression" as const,
        id: slug(symbol, i),
        folderId: SPECIAL_FUNCTIONS_FOLDER_ID,
        latex,
        hidden: true,
        readonly: true,
        secret: true,
      };
    }),
  };
}

/** The minimal calculator surface {@link ensureSpecialFunctions} needs. */
interface StateCalculator {
  getState: () => { expressions: { list: { id: string }[] } };
  setState: (state: never, options?: { allowUndo?: boolean }) => void;
  setExpressions?: (items: never[]) => void;
}

/**
 * Puts the definitions `symbols` need into the graph, out of sight.
 *
 * Two ways, because of the cursor. While somebody is typing in a line
 * (`editing`), setting the state would take the cursor out of it mid-word
 * (measured: typing "Gamma(0.5" stopped at "Gam"). So missing definitions are
 * added with setExpressions instead, which leaves the cursor alone; each is
 * secret, and Desmos does not list a secret expression even outside a folder,
 * so nothing appears and the function works at once. When nobody is typing,
 * the state is set once with every definition in the collapsed, secret
 * folder, first in the list, so it is never between the user's lines.
 *
 * Returns how many definitions were added or moved.
 */
export function ensureSpecialFunctions(
  calc: StateCalculator,
  symbols: Iterable<string>,
  options: { editing?: boolean } = {}
): number {
  const { folder, expressions } = definitionFolderItems(symbols);
  if (expressions.length === 0) return 0;
  const state = calc.getState();
  const list = state.expressions.list as { id: string; folderId?: string }[];
  const byId = new Map(list.map((e) => [e.id, e]));
  const missing = expressions.filter((e) => !byId.has(e.id));
  if (options.editing) {
    if (missing.length === 0 || calc.setExpressions === undefined) return 0;
    calc.setExpressions(
      missing.map(({ folderId: _inFolder, ...loose }) => loose) as never[]
    );
    return missing.length;
  }
  const loose = expressions.filter(
    (e) => byId.has(e.id) && byId.get(e.id)!.folderId !== folder.id
  );
  if (missing.length === 0 && loose.length === 0 && byId.has(folder.id))
    return 0;
  const ours = new Set<string>([folder.id, ...expressions.map((e) => e.id)]);
  state.expressions.list = [
    folder,
    ...expressions,
    ...list.filter((e) => !ours.has(e.id)),
  ];
  calc.setState(state as never, { allowUndo: true });
  return missing.length + loose.length;
}

/** How each function is called in Desmos LaTeX, for finding it in an answer. */
const CALL_PATTERNS: [string, RegExp][] = SPECIAL_FUNCTIONS.map((f) => {
  const source = f.definitions[0] ?? f.notation;
  const head = source.slice(0, source.indexOf("\\left("));
  const literal = head.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  // Not after a letter or a backslash, so E is not found inside \operatorname
  // or another name; after a brace is fine: x^{-\pi}E\left(…\right).
  return [f.symbol, new RegExp(String.raw`(?<![a-zA-Z_\\])${literal}\\left\(`)];
});

/** Every special function a piece of Desmos LaTeX calls. */
export function specialFunctionsIn(latex: string): string[] {
  return CALL_PATTERNS.filter(([, re]) => re.test(latex)).map(([s]) => s);
}
