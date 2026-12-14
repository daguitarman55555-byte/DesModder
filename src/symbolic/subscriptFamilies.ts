/**
 * The special functions written with a variable subscript (or order), each
 * three ways as special.ts asks: a number here, notation, and hidden Desmos
 * definitions. Typed as a textbook writes them, J_n(x), P_n^m(x), Li_s(x),
 * ψ^{(n)}(x), they reach these through variableSubscripts.ts, which hands
 * Desmos BesselJ(n, x) and the rest: Desmos refuses a subscript that is not
 * letters and digits, and has no function of an order.
 *
 * Every Desmos definition is a finite formula, no numerical integral where a
 * series or recurrence will do, since a curve samples it hundreds of times:
 *
 * - three-term recurrences (Legendre, Hermite, Jacobi, the Bessel Y and K
 *   orders, Q) run as a recursion that returns the pair [fₙ₋₁, fₙ], one call
 *   per order, measured linear in live Desmos (P₂₀₀₀ at once);
 * - Y₀, Y₁, K₀, K₁ by their series near 0 and Hankel's expansion far out, the
 *   ψ values in them read from a list of harmonic numbers;
 * - the spherical Bessel functions by their closed forms, and by their series
 *   where the closed form would cancel;
 * - Liₛ by its series and its expansion in ln z near 1 (as Li₃), with ζ read
 *   from a list; the Hurwitz ζ, and so polygamma, by Euler–Maclaurin;
 * - Jacobi θ by their q-series, and sn, cn, dn from θ with the nome from an
 *   arithmetic–geometric mean;
 * - Airy by the Maclaurin series and the asymptotic expansions.
 *
 * Only special.ts imports this file: it reads functions special.ts declares,
 * which are hoisted, and special.ts reads this array.
 */
import { gamma } from "./evaluate";
import {
  besselI,
  besselJ,
  digamma,
  lambertW,
  polylog,
  type SpecialFunction,
} from "./special";

const EULER = 0.5772156649015329;
const GAMMA_LATEX = "0.5772156649015329";

const L = (s: string) => `\\left(${s}\\right)`;
const B = (s: string) => `\\left[${s}\\right]`;
const op = (name: string) => `\\operatorname{${name}}`;
const fn = (name: string, ...args: string[]) =>
  `${op(name)}${L(args.join(","))}`;
const K = "k_{sf}";
const J = "j_{sf}";
const T = "t_{sf}";
const at = (list: string, i: string) => `${list}${B(i)}`;

/** A number as Desmos LaTeX, to full precision. */
function num(v: number): string {
  if (v === 0) return "0";
  const [mantissa, exponent] = v.toExponential(16).split("e");
  const e = Number(exponent);
  if (e >= -6 && e <= 15) return String(Number(v.toPrecision(17)));
  return `${Number(mantissa)}\\cdot10^{${e}}`;
}
const listOf = (values: number[]) => B(values.map(num).join(","));

// ---- tables ------------------------------------------------------------------

/**
 * n! for a whole n, by a loop: the tables below are built while this module
 * loads, when special.ts and evaluate.ts, which import it, may not have.
 */
function factorial(n: number): number {
  let p = 1;
  for (let i = 2; i <= n; i++) p *= i;
  return p;
}

/** H₀ … H₂₀₀. */
const HARMONIC: number[] = [0];
for (let k = 1; k <= 200; k++) HARMONIC.push(HARMONIC[k - 1] + 1 / k);
const H_LIST = "H_{sfh}";

/** Hankel's aₖ(ν) = Π (4ν² − (2j−1)²) / (k! 8ᵏ). */
function hankel(nu: number, count: number): number[] {
  const out = [1];
  for (let k = 1; k < count; k++)
    out.push((out[k - 1] * (4 * nu * nu - (2 * k - 1) ** 2)) / (8 * k));
  return out;
}
const HANKEL0 = hankel(0, 16);
const HANKEL1 = hankel(1, 16);
const A0_LIST = "A_{sfz}";
const A1_LIST = "A_{sfo}";

/** Bernoulli numbers B₀ … B₆₀ (floating point; exact enough to 60). */
const BERNOULLI: number[] = (() => {
  const b = [1];
  for (let m = 1; m <= 60; m++) {
    let total = 0;
    let binom = 1; // C(m+1, k)
    for (let k = 0; k < m; k++) {
      total += binom * b[k];
      binom = (binom * (m + 1 - k)) / (k + 1);
    }
    b.push(-total / (m + 1));
  }
  return b;
})();

/** Euler–Maclaurin's Bₖ/k! for k = 2, 4, …, 12. */
const EM = [1, 2, 3, 4, 5, 6].map((j) => BERNOULLI[2 * j] / factorial(2 * j));
/** ζ(j) for j = −40 … 80 (ζ(1) is never read and stands as 0). */
const ZETA_FROM = -40;
const ZETA_VALUES: number[] = [];
for (let j = ZETA_FROM; j <= 80; j++) {
  if (j === 1) ZETA_VALUES.push(0);
  else if (j <= 0)
    ZETA_VALUES.push(j === 0 ? -0.5 : -BERNOULLI[1 - j] / (1 - j));
  else ZETA_VALUES.push(hurwitzZeta(j, 1));
}
const Z_LIST = "Z_{sfz}";

const EM_LIST = "C_{sfe}";

/**
 * Weights of the Cohen–Rodriguez Villegas–Zagier acceleration: Σ(−1)ᵏaₖ ≈
 * Σ wₖaₖ, for aₖ moments of a positive measure, to about 5.8⁻⁴⁰.
 */
const CRVZ: number[] = (() => {
  const n = 40;
  let d = (3 + Math.sqrt(8)) ** n;
  d = (d + 1 / d) / 2;
  let b = -1;
  let c = -d;
  const w: number[] = [];
  for (let k = 0; k < n; k++) {
    c = b - c;
    w.push(c / d);
    b = ((k + n) * (k - n) * b) / ((k + 0.5) * (k + 1));
  }
  return w;
})();
const W_LIST = "W_{sfw}";

/** Airy's asymptotic uₖ. */
const AIRY_U: number[] = (() => {
  const u = [1];
  for (let k = 1; k <= 16; k++)
    u.push(
      (u[k - 1] * (6 * k - 5) * (6 * k - 3) * (6 * k - 1)) /
        ((2 * k - 1) * 216 * k)
    );
  return u;
})();
const U_LIST = "U_{sfa}";
const BERN_LIST = "N_{sfb}";
const E_LIST = "N_{sfeu}";
const AIRY_C1 = 0.3550280538878172;
const AIRY_C2 = 0.2588194037928068;

const TABLES = [
  `${H_LIST}=${listOf(HARMONIC)}`,
  `${A0_LIST}=${listOf(HANKEL0)}`,
  `${A1_LIST}=${listOf(HANKEL1)}`,
  `${Z_LIST}=${listOf(ZETA_VALUES)}`,
  `${EM_LIST}=${listOf(EM)}`,
  `${W_LIST}=${listOf(CRVZ)}`,
  `${U_LIST}=${listOf(AIRY_U)}`,
  `${BERN_LIST}=${listOf(BERNOULLI)}`,
];

// ---- numbers -------------------------------------------------------------------

const isWhole = (n: number) => Number.isInteger(n);

function besselY01(n: 0 | 1, x: number): number {
  if (x <= 0) return NaN;
  if (x > 20) {
    const a = n === 0 ? HANKEL0 : HANKEL1;
    const chi = x - (n * Math.PI) / 2 - Math.PI / 4;
    let total = 0;
    for (let k = 0; k < a.length; k++)
      total += (a[k] / x ** k) * Math.sin(chi + (k * Math.PI) / 2);
    return Math.sqrt(2 / (Math.PI * x)) * total;
  }
  const q = (x * x) / 4;
  if (n === 0) {
    let total = 0;
    let term = 1; // qᵏ/(k!)²
    for (let k = 1; k <= 60; k++) {
      term *= -q / (k * k);
      total -= HARMONIC[k] * term;
    }
    return (2 / Math.PI) * ((Math.log(x / 2) + EULER) * besselJ(0, x) + total);
  }
  let total = 0;
  let term = x / 2; // (−q)ᵏ (x/2)/(k!(k+1)!)
  for (let k = 0; k <= 60; k++) {
    if (k > 0) term *= -q / (k * (k + 1));
    total += (2 * HARMONIC[k] + 1 / (k + 1) - 2 * EULER) * term;
  }
  return (
    (2 / Math.PI) * Math.log(x / 2) * besselJ(1, x) -
    2 / (Math.PI * x) -
    total / Math.PI
  );
}

/** Yₙ(x) for whole n, x > 0: Y₀ and Y₁, then the recurrence upward. */
export function besselY(n: number, x: number): number {
  if (x <= 0) return NaN;
  if (!isWhole(n))
    return (
      (besselJ(n, x) * Math.cos(n * Math.PI) - besselJ(-n, x)) /
      Math.sin(n * Math.PI)
    );
  const m = Math.abs(n);
  const sign = n < 0 && m % 2 === 1 ? -1 : 1;
  let a = besselY01(0, x);
  if (m === 0) return a;
  let b = besselY01(1, x);
  for (let k = 1; k < m; k++) [a, b] = [b, ((2 * k) / x) * b - a];
  return sign * b;
}

function besselK01(n: 0 | 1, x: number): number {
  if (x <= 0) return NaN;
  if (x > 20) {
    const a = n === 0 ? HANKEL0 : HANKEL1;
    let total = 0;
    for (let k = 0; k < a.length; k++) total += a[k] / x ** k;
    return Math.sqrt(Math.PI / (2 * x)) * Math.exp(-x) * total;
  }
  if (x > 2) {
    // ∫₀^∞ e^{−x cosh t} cosh(nt) dt: the trapezoid rule is spectral here.
    const top = Math.acosh(1 + 40 / x);
    const steps = 400;
    const h = top / steps;
    let total = 0;
    for (let i = 0; i <= steps; i++) {
      const t = i * h;
      const f = Math.exp(-x * Math.cosh(t)) * Math.cosh(n * t);
      total += i === 0 || i === steps ? f / 2 : f;
    }
    return total * h;
  }
  const q = (x * x) / 4;
  if (n === 0) {
    let total = 0;
    let term = 1;
    for (let k = 1; k <= 40; k++) {
      term *= q / (k * k);
      total += HARMONIC[k] * term;
    }
    return -(Math.log(x / 2) + EULER) * besselI(0, x) + total;
  }
  let total = 0;
  let term = 1; // qᵏ/(k!(k+1)!)
  for (let k = 0; k <= 40; k++) {
    if (k > 0) term *= q / (k * (k + 1));
    total += (2 * HARMONIC[k] + 1 / (k + 1) - 2 * EULER) * term;
  }
  return 1 / x + Math.log(x / 2) * besselI(1, x) - (x / 4) * total;
}

/** Kₙ(x) for whole n, x > 0: K₀ and K₁, then the recurrence upward. */
export function besselK(n: number, x: number): number {
  if (x <= 0) return NaN;
  if (!isWhole(n))
    return (
      (Math.PI * (besselI(-n, x) - besselI(n, x))) / (2 * Math.sin(n * Math.PI))
    );
  const m = Math.abs(n);
  let a = besselK01(0, x);
  if (m === 0) return a;
  let b = besselK01(1, x);
  for (let k = 1; k < m; k++) [a, b] = [b, a + ((2 * k) / x) * b];
  return b;
}

/** aₖ(n + ½) = (n+k)!/(k!(n−k)!2ᵏ). */
const sphericalA = (n: number, k: number) =>
  factorial(n + k) / (factorial(k) * factorial(n - k) * 2 ** k);

function sphericalSeries(n: number, x: number, sign: number): number {
  let total = 0;
  for (let k = 0; k <= 40; k++)
    total +=
      (sign ** k * x ** (n + 2 * k) * 2 ** n * factorial(n + k)) /
      (factorial(k) * factorial(2 * n + 2 * k + 1));
  return total;
}

export function sphericalJ(n: number, x: number): number {
  if (!isWhole(n) || n < 0) return NaN;
  if (Math.abs(x) <= n) return sphericalSeries(n, x, -1);
  const phi = x - ((n + 1) * Math.PI) / 2;
  let total = 0;
  for (let k = 0; k <= n; k++)
    total += (sphericalA(n, k) / x ** k) * Math.cos(phi + (k * Math.PI) / 2);
  return total / x;
}

export function sphericalY(n: number, x: number): number {
  if (!isWhole(n) || n < 0 || x === 0) return NaN;
  const phi = x - ((n + 1) * Math.PI) / 2;
  let total = 0;
  for (let k = 0; k <= n; k++)
    total += (sphericalA(n, k) / x ** k) * Math.sin(phi + (k * Math.PI) / 2);
  return total / x;
}

export function sphericalI(n: number, x: number): number {
  if (!isWhole(n) || n < 0) return NaN;
  if (Math.abs(x) <= n + 20) return sphericalSeries(n, x, 1);
  let up = 0;
  let down = 0;
  for (let k = 0; k <= n; k++) {
    up += ((-1) ** k * sphericalA(n, k)) / x ** k;
    down += sphericalA(n, k) / x ** k;
  }
  return (Math.exp(x) * up - (-1) ** n * Math.exp(-x) * down) / (2 * x);
}

/** kₙ(x) = √(π/2x) K_{n+½}(x), as DLMF writes it. */
export function sphericalK(n: number, x: number): number {
  if (!isWhole(n) || n < 0 || x <= 0) return NaN;
  let total = 0;
  for (let k = 0; k <= n; k++) total += sphericalA(n, k) / x ** (k + 1);
  return (Math.PI / 2) * Math.exp(-x) * total;
}

/** fₙ by f₍ₖ₎ = step(k, f₍ₖ₋₁₎, f₍ₖ₋₂₎) from f₀, f₁. */
function recur(
  n: number,
  f0: number,
  f1: number,
  step: (k: number, previous: number, before: number) => number
): number {
  if (n === 0) return f0;
  let [a, b] = [f0, f1];
  for (let k = 2; k <= n; k++) [a, b] = [b, step(k, b, a)];
  return b;
}

export function legendreP(n: number, x: number): number {
  if (!isWhole(n)) return NaN;
  const m = n < 0 ? -n - 1 : n;
  return recur(m, 1, x, (k, p, q) => ((2 * k - 1) * x * p - (k - 1) * q) / k);
}

/** Qₙ(x) on −1 < x < 1 (Ferrers). */
export function legendreQ(n: number, x: number): number {
  if (!isWhole(n) || n < 0 || Math.abs(x) >= 1) return NaN;
  const q0 = Math.atanh(x);
  return recur(
    n,
    q0,
    x * q0 - 1,
    (k, p, q) => ((2 * k - 1) * x * p - (k - 1) * q) / k
  );
}

/** Pₙᵐ(x) on [−1, 1], with the Condon–Shortley phase (−1)ᵐ. */
export function associatedLegendre(n: number, m: number, x: number): number {
  if (!isWhole(n) || !isWhole(m)) return NaN;
  if (n < 0) n = -n - 1;
  if (m < 0) {
    const k = -m;
    if (k > n) return 0;
    return (
      (((-1) ** k * factorial(n - k)) / factorial(n + k)) *
      associatedLegendre(n, k, x)
    );
  }
  if (m > n) return 0;
  const pmm =
    (-1) ** m *
    (factorial(2 * m) / (2 ** m * factorial(m))) *
    (1 - x * x) ** (m / 2);
  let a = 0;
  let b = pmm;
  for (let k = m + 1; k <= n; k++)
    [a, b] = [b, ((2 * k - 1) * x * b - (k + m - 1) * a) / (k - m)];
  return b;
}

export function jacobiP(n: number, a: number, b: number, x: number): number {
  if (!isWhole(n) || n < 0) return NaN;
  const p1 = a + 1 + ((a + b + 2) * (x - 1)) / 2;
  return recur(n, 1, p1, (k, p, q) => {
    const s = 2 * k + a + b;
    return (
      ((s - 1) * (s * (s - 2) * x + a * a - b * b) * p -
        2 * (k + a - 1) * (k + b - 1) * s * q) /
      (2 * k * (k + a + b) * (s - 2))
    );
  });
}

export function chebyshevT(n: number, x: number): number {
  if (Math.abs(x) <= 1) return Math.cos(n * Math.acos(x));
  if (x > 1) return Math.cosh(n * Math.acosh(x));
  return isWhole(n) ? (-1) ** n * Math.cosh(n * Math.acosh(-x)) : NaN;
}

export function chebyshevU(n: number, x: number): number {
  if (x === 1) return n + 1;
  if (x === -1) return isWhole(n) ? (-1) ** n * (n + 1) : NaN;
  if (Math.abs(x) < 1) {
    const t = Math.acos(x);
    return Math.sin((n + 1) * t) / Math.sin(t);
  }
  if (x > 1) {
    const t = Math.acosh(x);
    return Math.sinh((n + 1) * t) / Math.sinh(t);
  }
  return isWhole(n) ? (-1) ** n * chebyshevU(n, -x) : NaN;
}

export function hermiteHe(n: number, x: number): number {
  if (!isWhole(n) || n < 0) return NaN;
  return recur(n, 1, x, (k, p, q) => x * p - (k - 1) * q);
}

export const parabolicD = (n: number, x: number) =>
  Math.exp((-x * x) / 4) * hermiteHe(n, x);

/** Liₛ(x) for whole s ≥ 1 on [−1, 1]. */
export function polyLog(s: number, x: number): number {
  if (!isWhole(s) || s < 1) return NaN;
  return polylog(s, x);
}

/** Tiₛ(x) = Σ (−1)ᵏ x^{2k+1}/(2k+1)ˢ on [−1, 1], accelerated. */
export function inverseTangentIntegral(s: number, x: number): number {
  if (Math.abs(x) > 1) return NaN;
  const y = Math.abs(x);
  let total = 0;
  for (let k = 0; k < CRVZ.length; k++)
    total += (CRVZ[k] * y ** (2 * k + 1)) / (2 * k + 1) ** s;
  return Math.sign(x) * total;
}

export const legendreChi = (s: number, x: number) =>
  Math.abs(x) > 1 ? NaN : (polyLog(s, x) - polyLog(s, -x)) / 2;

/** ζ(s, a) by Euler–Maclaurin from a + N ≥ 15. */
export function hurwitzZeta(s: number, a: number): number {
  if (s === 1) return NaN;
  const N = Math.max(0, Math.ceil(15 - a));
  let total = 0;
  for (let k = 0; k < N; k++) total += (a + k) ** -s;
  const b = a + N;
  total += b ** (1 - s) / (s - 1) + b ** -s / 2;
  for (let j = 1; j <= 6; j++) {
    let rising = 1;
    for (let i = 0; i <= 2 * j - 2; i++) rising *= s + i;
    total += EM[j - 1] * rising * b ** (1 - s - 2 * j);
  }
  return total;
}

export function polygamma(n: number, x: number): number {
  if (!isWhole(n) || n < 0) return NaN;
  if (n === 0) return digamma(x);
  return (-1) ** (n + 1) * factorial(n) * hurwitzZeta(n + 1, x);
}

function halley(w: number, x: number): number {
  const e = Math.exp(w);
  const f = w * e - x;
  return w - f / (e * (w + 1) - ((w + 2) * f) / (2 * w + 2));
}

/** W₋₁(x) on [−1/e, 0). */
export function lambertWm1(x: number): number {
  if (x < -1 / Math.E - 1e-16 || x >= 0) return NaN;
  if (Math.abs(x + 1 / Math.E) < 1e-16) return -1;
  const p = -Math.sqrt(2 * (Math.E * x + 1));
  let w =
    x < -0.25
      ? -1 + p - (p * p) / 3 + (11 / 72) * p ** 3
      : Math.log(-x) - Math.log(-Math.log(-x));
  for (let i = 0; i < 6; i++) w = halley(w, x);
  return w;
}

export function lambertWBranch(k: number, x: number): number {
  if (k === 0) return lambertW(x);
  if (k === -1) return lambertWm1(x);
  return NaN;
}

export function jacobiTheta(n: number, z: number, q: number): number {
  if (Math.abs(q) >= 1) return NaN;
  let total = 0;
  switch (n) {
    case 1:
      if (q < 0) return NaN;
      for (let k = 0; k <= 40; k++)
        total += (-1) ** k * q ** ((k + 0.5) ** 2) * Math.sin((2 * k + 1) * z);
      return 2 * total;
    case 2:
      if (q < 0) return NaN;
      for (let k = 0; k <= 40; k++)
        total += q ** ((k + 0.5) ** 2) * Math.cos((2 * k + 1) * z);
      return 2 * total;
    case 3:
      for (let k = 1; k <= 40; k++) total += q ** (k * k) * Math.cos(2 * k * z);
      return 1 + 2 * total;
    case 4:
      for (let k = 1; k <= 40; k++)
        total += (-1) ** k * q ** (k * k) * Math.cos(2 * k * z);
      return 1 + 2 * total;
    default:
      return NaN;
  }
}

function agm(a: number, b: number): number {
  for (let i = 0; i < 12; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return (a + b) / 2;
}
/** K(m) in the parameter m = k². */
const ellipticKm = (m: number) => Math.PI / (2 * agm(1, Math.sqrt(1 - m)));

function jacobiElliptic(which: "sn" | "cn" | "dn", u: number, m: number) {
  if (m < 0 || m > 1) return NaN;
  if (m === 0)
    return which === "sn" ? Math.sin(u) : which === "cn" ? Math.cos(u) : 1;
  if (m === 1) return which === "sn" ? Math.tanh(u) : 1 / Math.cosh(u);
  const k = ellipticKm(m);
  const q = Math.exp((-Math.PI * ellipticKm(1 - m)) / k);
  const z = (Math.PI * u) / (2 * k);
  const th = (n: number, w: number) => jacobiTheta(n, w, q);
  if (which === "sn") return ((th(3, 0) / th(2, 0)) * th(1, z)) / th(4, z);
  if (which === "cn") return ((th(4, 0) / th(2, 0)) * th(2, z)) / th(4, z);
  return ((th(4, 0) / th(3, 0)) * th(3, z)) / th(4, z);
}
export const jacobiSn = (u: number, m: number) => jacobiElliptic("sn", u, m);
export const jacobiCn = (u: number, m: number) => jacobiElliptic("cn", u, m);
export const jacobiDn = (u: number, m: number) => jacobiElliptic("dn", u, m);

function airySeries(x: number): [number, number] {
  let f = 0;
  let g = 0;
  let pf = 1; // Π(3j+1)
  let pg = 1; // Π(3j+2)
  for (let k = 0; k <= 56; k++) {
    if (k > 0) {
      pf *= 3 * k - 2;
      pg *= 3 * k - 1;
    }
    f += (pf * x ** (3 * k)) / factorial(3 * k);
    g += (pg * x ** (3 * k + 1)) / factorial(3 * k + 1);
  }
  return [f, g];
}

function airyAsymptotic(x: number, which: "Ai" | "Bi"): number {
  if (x > 0) {
    const zeta3 = (2 / 3) * x ** 1.5;
    let total = 0;
    for (let k = 0; k <= 12; k++)
      total += ((which === "Ai" ? (-1) ** k : 1) * AIRY_U[k]) / zeta3 ** k;
    return which === "Ai"
      ? (Math.exp(-zeta3) / (2 * Math.sqrt(Math.PI) * x ** 0.25)) * total
      : (Math.exp(zeta3) / (Math.sqrt(Math.PI) * x ** 0.25)) * total;
  }
  const y = -x;
  const zeta3 = (2 / 3) * y ** 1.5;
  const phi = zeta3 + Math.PI / 4;
  let total = 0;
  for (let k = 0; k <= 12; k++) {
    const angle = phi - (k * Math.PI) / 2;
    total +=
      (AIRY_U[k] / zeta3 ** k) *
      (which === "Ai" ? Math.sin(angle) : Math.cos(angle));
  }
  return total / (Math.sqrt(Math.PI) * y ** 0.25);
}

export function airyAi(x: number): number {
  if (x < -8 || x > 9) return airyAsymptotic(x, "Ai");
  if (x <= 4) {
    const [f, g] = airySeries(x);
    return AIRY_C1 * f - AIRY_C2 * g;
  }
  // (e^{−ζ}/π) ∫₀^∞ exp(−√x t²) cos(t³/3) dt.
  const zeta3 = (2 / 3) * x ** 1.5;
  const steps = 2000;
  const top = 8;
  const h = top / steps;
  let total = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i * h;
    const f = Math.exp(-Math.sqrt(x) * t * t) * Math.cos(t ** 3 / 3);
    total += (i === 0 || i === steps ? 1 : i % 2 ? 4 : 2) * f;
  }
  return ((Math.exp(-zeta3) / Math.PI) * (total * h)) / 3;
}

export function airyBi(x: number): number {
  if (x < -8 || x > 12) return airyAsymptotic(x, "Bi");
  const [f, g] = airySeries(x);
  return Math.sqrt(3) * (AIRY_C1 * f + AIRY_C2 * g);
}

/** f′(x) by Richardson's central difference. */
function derivative(f: (x: number) => number, x: number): number {
  const h = 1e-3 * Math.max(1, Math.abs(x));
  const d = (k: number) => (f(x + k) - f(x - k)) / (2 * k);
  return (4 * d(h / 2) - d(h)) / 3;
}

const PHI = (1 + Math.sqrt(5)) / 2;
export const fibonacci = (n: number) =>
  (PHI ** n - Math.cos(Math.PI * n) * PHI ** -n) / Math.sqrt(5);

/** The rising factorial (x)ₙ. */
export function pochhammer(x: number, n: number): number {
  if (n === 0) return 1;
  if (isWhole(n) && n > 0) {
    let p = 1;
    for (let j = 0; j < n; j++) p *= x + j;
    return p;
  }
  return gamma(x + n) / gamma(x);
}

// ---- the families whose letter is shared: H, L, E, C, B -------------------------

/** The physicists' Hermite polynomial: H₀ = 1, H₁ = 2x, Hₖ₊₁ = 2xHₖ − 2kHₖ₋₁. */
export function hermiteH(n: number, x: number): number {
  if (!isWhole(n) || n < 0) return NaN;
  return recur(n, 1, 2 * x, (k, a, b) => 2 * x * a - 2 * (k - 1) * b);
}

/** The generalised Laguerre polynomial L_n^α. */
export function laguerreL(n: number, a: number, x: number): number {
  if (!isWhole(n) || n < 0) return NaN;
  return recur(
    n,
    1,
    1 + a - x,
    (k, p, q) => ((2 * k - 1 + a - x) * p - (k - 1 + a) * q) / k
  );
}

/** The Gegenbauer polynomial C_n^(α). */
export function gegenbauerC(n: number, a: number, x: number): number {
  if (!isWhole(n) || n < 0) return NaN;
  return recur(
    n,
    1,
    2 * a * x,
    (k, p, q) => (2 * x * (k - 1 + a) * p - (k + 2 * a - 2) * q) / k
  );
}

/** The Bernoulli polynomial Bₙ(x) = Σ C(n,k) Bₖ x^{n−k}, B₁ = −½. */
export function bernoulliB(n: number, x: number): number {
  if (!isWhole(n) || n < 0 || n > 60) return NaN;
  let total = 0;
  let binom = 1;
  for (let k = 0; k <= n; k++) {
    total += binom * BERNOULLI[k] * x ** (n - k);
    binom = (binom * (n - k)) / (k + 1);
  }
  return total;
}
export const bernoulliNumber = (n: number) =>
  isWhole(n) && n >= 0 && n <= 60 ? BERNOULLI[n] : NaN;

/** Euler numbers E₀ … E₆₀ (the secant numbers): E₂ₙ = −Σ C(2n,2k)E₂ₖ. */
const EULER_NUMBERS: number[] = (() => {
  const e = [1];
  for (let m = 1; m <= 60; m++) {
    if (m % 2) {
      e.push(0);
      continue;
    }
    let total = 0;
    let binom = 1; // C(m, k)
    for (let k = 0; k < m; k++) {
      if (k % 2 === 0) total += binom * e[k];
      binom = (binom * (m - k)) / (k + 1);
    }
    e.push(-total);
  }
  return e;
})();
export const eulerNumber = (n: number) =>
  isWhole(n) && n >= 0 && n <= 60 ? EULER_NUMBERS[n] : NaN;

/** Catalan numbers Cₙ = (2n)!/(n!(n+1)!), any real n by Γ. */
export function catalan(n: number): number {
  if (isWhole(n) && n >= 0) {
    let c = 1;
    for (let k = 0; k < n; k++) c = (c * 2 * (2 * k + 1)) / (k + 2);
    return Math.round(c);
  }
  return gamma(2 * n + 1) / (gamma(n + 1) * gamma(n + 2));
}

/** Harmonic numbers Hₙ = ψ(n+1) + γ: Σ 1/k at whole n. */
export function harmonic(n: number): number {
  if (isWhole(n) && n >= 0) {
    let h = 0;
    for (let k = 1; k <= n; k++) h += 1 / k;
    return h;
  }
  return digamma(n + 1) + 0.5772156649015329;
}

/** Lucas numbers Lₙ = φⁿ + cos(πn)φ⁻ⁿ. */
export const lucas = (n: number) => {
  const v = PHI ** n + Math.cos(Math.PI * n) * PHI ** -n;
  return isWhole(n) ? Math.round(v) : v;
};

/**
 * The generalised exponential integral Eₙ(x) = ∫₁^∞ e^{−xt}t^{−n} dt, x > 0,
 * by the series near 0 and the continued fraction beyond 1 (Numerical
 * Recipes' expint).
 */
export function expIntE(n: number, x: number): number {
  if (!isWhole(n) || n < 0 || x < 0) return NaN;
  if (n === 0) return x > 0 ? Math.exp(-x) / x : NaN;
  if (x === 0) return n > 1 ? 1 / (n - 1) : NaN;
  const EPS = 1e-16;
  if (x > 1) {
    let b = x + n;
    let c = 1 / 1e-300;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i <= 500; i++) {
      const a = -i * (n - 1 + i);
      b += 2;
      d = 1 / (a * d + b);
      c = b + a / c;
      const del = c * d;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h * Math.exp(-x);
  }
  let ans = n - 1 !== 0 ? 1 / (n - 1) : -Math.log(x) - 0.5772156649015329;
  let fact = 1;
  for (let i = 1; i <= 500; i++) {
    fact *= -x / i;
    let del: number;
    if (i !== n - 1) del = -fact / (i - n + 1);
    else {
      let psi = -0.5772156649015329;
      for (let ii = 1; ii <= n - 1; ii++) psi += 1 / ii;
      del = fact * (-Math.log(x) + psi);
    }
    ans += del;
    if (Math.abs(del) < Math.abs(ans) * EPS) break;
  }
  return ans;
}

/**
 * Struve 𝐇_ν and modified Struve 𝐋_ν for ν > −½, x ≥ 0, from
 * 𝐇_ν(x) = 2(x/2)^ν/(√π Γ(ν+½)) ∫₀^{π/2} sin(x sin θ) cos^{2ν}θ dθ
 * (sinh for 𝐋), by tanh–sinh quadrature.
 */
function struve(nu: number, x: number, modified: boolean): number {
  if (nu <= -0.5 || x < 0) return NaN;
  if (x === 0) return 0;
  // Tanh–sinh: exact to double precision even with cos^{2ν} kinked at π/2;
  // the step shrinks as sin(x sin θ) oscillates faster.
  const half = Math.PI / 4;
  const h = 1 / (16 * (1 + x / 8));
  let total = 0;
  for (let t = -4.5; t <= 4.5; t += h) {
    const u = (Math.PI / 2) * Math.sinh(t);
    const cosh = Math.cosh(u);
    const y = Math.tanh(u); // in (−1, 1)
    const w = ((Math.PI / 2) * Math.cosh(t)) / (cosh * cosh);
    const theta = half * (1 + y);
    // cos θ near π/2, taken from the distance to the end: no cancellation.
    const c = Math.sin(half * (1 - y));
    const f =
      (modified ? Math.sinh : Math.sin)(x * Math.sin(theta)) *
      (c > 0 ? c ** (2 * nu) : 0);
    total += w * f;
  }
  return (
    ((2 * (x / 2) ** nu) / (Math.sqrt(Math.PI) * gamma(nu + 0.5))) *
    (half * h * total)
  );
}
export const struveH = (nu: number, x: number) => struve(nu, x, false);
export const struveL = (nu: number, x: number) => struve(nu, x, true);

// ---- Desmos definitions ----------------------------------------------------------

// Bracketed whole: Desmos reads Σ(…)x and ∏(…)x with x inside (measured
// 2026-12-10, ∏_{j=0}^{2}(2+j)·15^{-5} came out as ∏((2+j)·15^{-5})).
const sum = (from: string, to: string, body: string, k = K) =>
  L(`\\sum_{${k}=${from}}^{${to}}${L(body)}`);
const prod = (from: string, to: string, body: string, k = J) =>
  L(`\\prod_{${k}=${from}}^{${to}}${L(body)}`);
const pw = (...cases: string[]) => `\\left\\{${cases.join(",")}\\right\\}`;
const whole = (n: string) => `\\operatorname{mod}${L(`${n},1`)}=0`;
const fact = (s: string) => `${L(s)}!`;
const frac = (a: string, b: string) => `\\frac{${a}}{${b}}`;

/** A pair recursion: R(n, …) = {n = start: [f₀, f₁], S(R(n−1, …), n, …)}. */
function pairRecursion(
  name: string,
  params: string[],
  start: string,
  first: string,
  stepNext: string
): string[] {
  const p = params.join(",");
  const v = "v_{sf}";
  // The pair (f_{n-1}, f_n) is a point, not a two-element list: a field
  // calls the family at a list of grid points, and a list of lists is
  // refused ("Cannot store a list of numbers in a list", measured
  // 2026-12-14), where a list of points is not.
  // The base must depend on every parameter too: with x a list, a base of
  // (0, 1) alone never reached the recursion's end (measured 2026-12-14).
  const zero = params.join("+");
  const point = (pair: string) =>
    `\\left(${pair.slice(6, -7)}\\right)+0\\left(${zero},${zero}\\right)`;
  return [
    `${op(`${name}s`)}${L(`${v},n,${p}`)}=${L(`${v}.y,${stepNext}`)}`,
    `${op(`${name}r`)}${L(`n,${p}`)}=${pw(
      // ≤, not =: Desmos evaluates every branch of a piecewise, so a branch
      // not taken (order 0, or ½) must still end.
      `n\\le ${start}:${point(first)}`,
      fn(`${name}s`, fn(`${name}r`, `n-1`, ...params), "n", ...params)
    )}`,
  ];
}
const prev = `.y`;
const V2 = "v_{sf}.y";
const V1 = "v_{sf}.x";

const J0S = sum(
  "0",
  "60",
  frac(
    `\\left(-1\\right)^{${K}}${L("\\frac{x^{2}}{4}")}^{${K}}`,
    `${fact(K)}^{2}`
  )
);
const J1S = sum(
  "0",
  "60",
  frac(
    `\\left(-1\\right)^{${K}}${L("\\frac{x}{2}")}^{2${K}+1}`,
    `${fact(K)}${fact(`${K}+1`)}`
  )
);
const I0S = sum(
  "0",
  "40",
  frac(`${L("\\frac{x^{2}}{4}")}^{${K}}`, `${fact(K)}^{2}`)
);
const I1S = sum(
  "0",
  "40",
  frac(`${L("\\frac{x}{2}")}^{2${K}+1}`, `${fact(K)}${fact(`${K}+1`)}`)
);
const hankelSum = (list: string, trig: string, phase: string) =>
  sum(
    "0",
    "15",
    `${at(list, `${K}+1`)}x^{-${K}}${trig}${L(`${phase}+\\frac{${K}\\pi}{2}`)}`
  );
const psiPair = `2${at(H_LIST, `${K}+1`)}+\\frac{1}{${K}+1}-2\\cdot${GAMMA_LATEX}`;

const besselYDefinitions = [
  `${op("BesselYz")}${L("x")}=${pw(
    `x\\le20:\\frac{2}{\\pi}${L(`\\ln${L("\\frac{x}{2}")}+${GAMMA_LATEX}`)}${L(J0S)}+\\frac{2}{\\pi}${sum("1", "60", `\\left(-1\\right)^{${K}+1}${at(H_LIST, `${K}+1`)}${frac(`${L("\\frac{x^{2}}{4}")}^{${K}}`, `${fact(K)}^{2}`)}`)}`,
    `\\sqrt{\\frac{2}{\\pi x}}${hankelSum(A0_LIST, "\\sin", "x-\\frac{\\pi}{4}")}`
  )}`,
  `${op("BesselYo")}${L("x")}=${pw(
    `x\\le20:\\frac{2}{\\pi}\\ln${L("\\frac{x}{2}")}${L(J1S)}-\\frac{2}{\\pi x}-\\frac{1}{\\pi}${sum("0", "60", `${L(psiPair)}${frac(`\\left(-1\\right)^{${K}}${L("\\frac{x}{2}")}^{2${K}+1}`, `${fact(K)}${fact(`${K}+1`)}`)}`)}`,
    `\\sqrt{\\frac{2}{\\pi x}}${hankelSum(A1_LIST, "\\sin", "x-\\frac{3\\pi}{4}")}`
  )}`,
  ...pairRecursion(
    "BesselY",
    ["x"],
    "1",
    B(`${fn("BesselYz", "x")},${fn("BesselYo", "x")}`),
    `\\frac{2\\left(n-1\\right)}{x}${V2}-${V1}`
  ),
  `${op("BesselY")}${L("n,x")}=${pw(
    `${whole("n")}:${pw(
      `x>0:\\cos${L("\\pi\\min\\left(n,0\\right)")}${pw(
        `n=0:${fn("BesselYz", "x")}`,
        `${fn("BesselYr", "\\left|n\\right|", "x")}${prev}`
      )}`
    )}`,
    // Any other order: Y_ν = (J_ν cos νπ − J_{−ν})/sin νπ.
    `x>0:${frac(`${fn("BesselJ", "n", "x")}\\cos${L("n\\pi")}-${fn("BesselJ", "-n", "x")}`, `\\sin${L("n\\pi")}`)}`
  )}`,
];

const besselKDefinitions = [
  `${op("BesselKz")}${L("x")}=${pw(
    `x\\le2:-${L(`\\ln${L("\\frac{x}{2}")}+${GAMMA_LATEX}`)}${L(I0S)}+${sum("1", "40", `${at(H_LIST, `${K}+1`)}${frac(`${L("\\frac{x^{2}}{4}")}^{${K}}`, `${fact(K)}^{2}`)}`)}`,
    `x\\le20:\\int_{0}^{\\operatorname{arccosh}${L("1+\\frac{40}{x}")}}e^{-x\\cosh${L(T)}}d${T}`,
    `\\sqrt{\\frac{\\pi}{2x}}e^{-x}${sum("0", "15", `${at(A0_LIST, `${K}+1`)}x^{-${K}}`)}`
  )}`,
  `${op("BesselKo")}${L("x")}=${pw(
    `x\\le2:\\frac{1}{x}+\\ln${L("\\frac{x}{2}")}${L(I1S)}-\\frac{x}{4}${sum("0", "40", `${L(psiPair)}${frac(`${L("\\frac{x^{2}}{4}")}^{${K}}`, `${fact(K)}${fact(`${K}+1`)}`)}`)}`,
    `x\\le20:\\int_{0}^{\\operatorname{arccosh}${L("1+\\frac{40}{x}")}}e^{-x\\cosh${L(T)}}\\cosh${L(T)}d${T}`,
    `\\sqrt{\\frac{\\pi}{2x}}e^{-x}${sum("0", "15", `${at(A1_LIST, `${K}+1`)}x^{-${K}}`)}`
  )}`,
  ...pairRecursion(
    "BesselK",
    ["x"],
    "1",
    B(`${fn("BesselKz", "x")},${fn("BesselKo", "x")}`),
    `${V1}+\\frac{2\\left(n-1\\right)}{x}${V2}`
  ),
  `${op("BesselK")}${L("n,x")}=${pw(
    `${whole("n")}:${pw(
      `x>0:${pw(
        `n=0:${fn("BesselKz", "x")}`,
        `${fn("BesselKr", "\\left|n\\right|", "x")}${prev}`
      )}`
    )}`,
    // Any other order: K_ν = π(I_{−ν} − I_ν)/(2 sin νπ).
    `x>0:${frac(`\\pi${L(`${fn("BesselI", "-n", "x")}-${fn("BesselI", "n", "x")}`)}`, `2\\sin${L("n\\pi")}`)}`
  )}`,
];

const sphA = frac(fact(`n+${K}`), `${fact(K)}${fact(`n-${K}`)}2^{${K}}`);
const sphSeries = (sign: string) =>
  sum(
    "0",
    "40",
    frac(
      `${sign}x^{n+2${K}}2^{n}${fact(`n+${K}`)}`,
      `${fact(K)}${fact(`2n+2${K}+1`)}`
    )
  );
const sphPhase = `x-\\frac{\\left(n+1\\right)\\pi}{2}+\\frac{${K}\\pi}{2}`;

const sphericalDefinitions = {
  SphJ: [
    `${op("SphJ")}${L("n,x")}=${pw(
      `${whole("n")}:${pw(
        `n\\ge0:${pw(
          `\\left|x\\right|\\le n:${sphSeries(`\\left(-1\\right)^{${K}}`)}`,
          `\\frac{1}{x}${sum("0", "n", `${sphA}x^{-${K}}\\cos${L(sphPhase)}`)}`
        )}`
      )}`
    )}`,
  ],
  SphY: [
    `${op("SphY")}${L("n,x")}=${pw(
      `${whole("n")}:${pw(
        `n\\ge0:\\frac{1}{x}${sum("0", "n", `${sphA}x^{-${K}}\\sin${L(sphPhase)}`)}`
      )}`
    )}`,
  ],
  SphI: [
    `${op("SphI")}${L("n,x")}=${pw(
      `${whole("n")}:${pw(
        `n\\ge0:${pw(
          `\\left|x\\right|\\le n+20:${sphSeries("")}`,
          `\\frac{1}{2x}${L(`e^{x}${sum("0", "n", `\\left(-1\\right)^{${K}}${sphA}x^{-${K}}`)}-\\left(-1\\right)^{n}e^{-x}${sum("0", "n", `${sphA}x^{-${K}}`)}`)}`
        )}`
      )}`
    )}`,
  ],
  SphK: [
    `${op("SphK")}${L("n,x")}=${pw(
      `${whole("n")}:${pw(
        `n\\ge0:${pw(`x>0:\\frac{\\pi}{2}e^{-x}${sum("0", "n", `${sphA}x^{-${K}-1}`)}`)}`
      )}`
    )}`,
  ],
};

const legendreStep = `\\frac{\\left(2n-1\\right)x${V2}-\\left(n-1\\right)${V1}}{n}`;
const legendreDefinitions = [
  ...pairRecursion("LegendreP", ["x"], "0", B("0,1"), legendreStep),
  `${op("LegendreP")}${L("n,x")}=${pw(
    `${whole("n")}:${fn("LegendrePr", "\\max\\left(n,-n-1\\right)", "x")}${prev}`
  )}`,
];
const legendreQDefinitions = [
  ...pairRecursion(
    "LegendreQ",
    ["x"],
    "1",
    B(`\\operatorname{arctanh}${L("x")},x\\operatorname{arctanh}${L("x")}-1`),
    legendreStep
  ),
  `${op("LegendreQ")}${L("n,x")}=${pw(
    `${whole("n")}:${pw(
      `\\left|x\\right|<1:${pw(
        `n=0:\\operatorname{arctanh}${L("x")}`,
        `n>0:${fn("LegendreQr", "n", "x")}${prev}`
      )}`
    )}`
  )}`,
];
const assocStep = `\\frac{\\left(2n-1\\right)x${V2}-\\left(n+m-1\\right)${V1}}{n-m}`;
const assocDefinitions = [
  ...pairRecursion(
    "AssocP",
    ["m", "x"],
    "m",
    B(
      `0,\\left(-1\\right)^{m}\\frac{${fact("2m")}}{2^{m}${fact("m")}}${L("1-x^{2}")}^{\\frac{m}{2}}`
    ),
    assocStep
  ),
  `${op("AssocPp")}${L("n,m,x")}=${pw(`m>n:0`, `${fn("AssocPr", "n", "m", "x")}${prev}`)}`,
  `${op("AssocLegendre")}${L("n,m,x")}=${pw(
    `${whole("n")}:${pw(
      `${whole("m")}:${pw(
        `n<0:${fn("AssocLegendre", "-n-1", "m", "x")}`,
        `m<0:${pw(`-m>n:0`, `\\left(-1\\right)^{m}\\frac{${fact("n+m")}}{${fact("n-m")}}${fn("AssocPp", "n", "-m", "x")}`)}`,
        fn("AssocPp", "n", "m", "x")
      )}`
    )}`
  )}`,
];
const jacobiStep = (() => {
  const s = "\\left(2n+a+b\\right)";
  return `\\frac{\\left(2n+a+b-1\\right)\\left(${s}\\left(2n+a+b-2\\right)x+a^{2}-b^{2}\\right)${V2}-2\\left(n+a-1\\right)\\left(n+b-1\\right)${s}${V1}}{2n\\left(n+a+b\\right)\\left(2n+a+b-2\\right)}`;
})();
const jacobiDefinitions = [
  ...pairRecursion(
    "JacobiP",
    ["a", "b", "x"],
    "1",
    B(`1,a+1+\\frac{\\left(a+b+2\\right)\\left(x-1\\right)}{2}`),
    jacobiStep
  ),
  `${op("JacobiP")}${L("n,a,b,x")}=${pw(
    `${whole("n")}:${pw(`n=0:1`, `n>0:${fn("JacobiPr", "n", "a", "b", "x")}${prev}`)}`
  )}`,
];
const hermiteDefinitions = [
  ...pairRecursion(
    "HermiteHe",
    ["x"],
    "0",
    B("0,1"),
    `x${V2}-\\left(n-1\\right)${V1}`
  ),
  `${op("HermiteHe")}${L("n,x")}=${pw(
    `${whole("n")}:${pw(`n\\ge0:${fn("HermiteHer", "n", "x")}${prev}`)}`
  )}`,
];

const polyLogDefinitions = [
  `${op("PolyLogp")}${L("s,w")}=${pw(
    `\\left|w\\right|\\le0.5:${sum("1", "60", `\\frac{w^{${K}}}{${K}^{s}}`)}`,
    `w=1:${at(Z_LIST, `s+${1 - ZETA_FROM}`)}`,
    `${sum("0", "30", `${pw(`${K}=s-1:0`, at(Z_LIST, `s-${K}+${1 - ZETA_FROM}`))}\\frac{${L(`\\ln${L("w")}`)}^{${K}}}{${fact(K)}}`)}+\\frac{${L(`\\ln${L("w")}`)}^{s-1}}{${fact("s-1")}}${L(`${at(H_LIST, "s")}-\\ln${L(`-\\ln${L("w")}`)}`)}`
  )}`,
  `${op("PolyLog")}${L("s,x")}=${pw(
    `${whole("s")}:${pw(
      `s=1:-\\ln${L("1-x")}`,
      `s\\ge2:${pw(
        `x<-0.5:2^{1-s}${fn("PolyLogp", "s", "x^{2}")}-${fn("PolyLogp", "s", "-x")}`,
        `x\\le1:${fn("PolyLogp", "s", "x")}`
      )}`
    )}`
  )}`,
];
const tiDefinitions = [
  `${op("InvTanInt")}${L("s,x")}=${pw(
    `\\left|x\\right|\\le1:\\operatorname{sign}${L("x")}${sum("0", "39", `${at(W_LIST, `${K}+1`)}\\frac{\\left|x\\right|^{2${K}+1}}{${L(`2${K}+1`)}^{s}}`)}`
  )}`,
];
const chiDefinitions = [
  `${op("LegendreChi")}${L("s,x")}=${pw(
    `\\left|x\\right|\\le1:\\frac{${fn("PolyLog", "s", "x")}-${fn("PolyLog", "s", "-x")}}{2}`
  )}`,
];
const hurwitzDefinitions = [
  `${op("HurwitzZs")}${L("s,a,N")}=${sum("0", "N-1", `${L(`a+${K}`)}^{-s}`)}+\\frac{${L("a+N")}^{1-s}}{s-1}+\\frac{${L("a+N")}^{-s}}{2}+${sum("1", "6", `${at(EM_LIST, K)}${prod("0", `2${K}-2`, `s+${J}`)}${L("a+N")}^{1-s-2${K}}`)}`,
  `${op("HurwitzZeta")}${L("s,a")}=${fn("HurwitzZs", "s", "a", `\\max${L(`0,\\operatorname{ceil}${L("15-a")}`)}`)}`,
];
const polygammaDefinitions = [
  `${op("Polygamma")}${L("n,x")}=${pw(
    `n=0:\\psi${L("x")}`,
    `${whole("n")}:${pw(`n>0:\\left(-1\\right)^{n+1}${fact("n")}${fn("HurwitzZeta", "n+1", "x")}`)}`
  )}`,
];
const halleyLatex = `w-\\frac{we^{w}-x}{e^{w}\\left(w+1\\right)-\\frac{\\left(w+2\\right)\\left(we^{w}-x\\right)}{2w+2}}`;
const lambertDefinitions = [
  `${op("LambertWh")}${L("w,x")}=${halleyLatex}`,
  (() => {
    const p = "\\sqrt{2\\left(ex+1\\right)}";
    let w = pw(
      `x<-0.25:-1-${p}-\\frac{2\\left(ex+1\\right)}{3}-\\frac{11}{72}${L(p)}^{3}`,
      `\\ln${L("-x")}-\\ln${L(`-\\ln${L("-x")}`)}`
    );
    for (let i = 0; i < 6; i++) w = fn("LambertWh", w, "x");
    return `${op("LambertWm")}${L("x")}=${pw(
      `x=-\\frac{1}{e}:-1`,
      `-\\frac{1}{e}<x<0:${w}`
    )}`;
  })(),
  `${op("LambertW")}${L("k,x")}=${pw(`k=0:W_{0}${L("x")}`, `k=-1:${fn("LambertWm", "x")}`)}`,
];
const thetaDefinitions = [
  `${op("JacobiTheta")}${L("n,z,q")}=${pw(
    `n=1:2${sum("0", "40", `\\left(-1\\right)^{${K}}q^{${L(`${K}+0.5`)}^{2}}\\sin${L(`${L(`2${K}+1`)}z`)}`)}`,
    `n=2:2${sum("0", "40", `q^{${L(`${K}+0.5`)}^{2}}\\cos${L(`${L(`2${K}+1`)}z`)}`)}`,
    `n=3:1+2${sum("1", "40", `q^{${K}^{2}}\\cos${L(`2${K}z`)}`)}`,
    `n=4:1+2${sum("1", "40", `\\left(-1\\right)^{${K}}q^{${K}^{2}}\\cos${L(`2${K}z`)}`)}`
  )}`,
];
const ellipticHelpers = [
  `${op("AGMr")}${L("a,b,j")}=${pw(`j=0:\\frac{a+b}{2}`, fn("AGMr", "\\frac{a+b}{2}", "\\sqrt{ab}", "j-1"))}`,
  `${op("EllK")}${L("m")}=\\frac{\\pi}{2${fn("AGMr", "1", "\\sqrt{1-m}", "12")}}`,
  `${op("EllQ")}${L("m")}=e^{-\\frac{\\pi${fn("EllK", "1-m")}}{${fn("EllK", "m")}}}`,
];
const th = (n: number, z: string) =>
  fn("JacobiTheta", String(n), z, fn("EllQ", "m"));
const zArg = `\\frac{\\pi u}{2${fn("EllK", "m")}}`;
const jacobiEllipticDefinitions = {
  sn: [
    `${op("sn")}${L("u,m")}=${pw(
      `m=0:\\sin${L("u")}`,
      `m=1:\\tanh${L("u")}`,
      `0<m<1:\\frac{${th(3, "0")}${th(1, zArg)}}{${th(2, "0")}${th(4, zArg)}}`
    )}`,
  ],
  cn: [
    `${op("cn")}${L("u,m")}=${pw(
      `m=0:\\cos${L("u")}`,
      `m=1:\\frac{1}{\\cosh${L("u")}}`,
      `0<m<1:\\frac{${th(4, "0")}${th(2, zArg)}}{${th(2, "0")}${th(4, zArg)}}`
    )}`,
  ],
  dn: [
    `${op("dn")}${L("u,m")}=${pw(
      `m=0:1`,
      `m=1:\\frac{1}{\\cosh${L("u")}}`,
      `0<m<1:\\frac{${th(4, "0")}${th(3, zArg)}}{${th(3, "0")}${th(4, zArg)}}`
    )}`,
  ],
};
const airyF = sum(
  "0",
  "56",
  frac(`${prod("0", `${K}-1`, `3${J}+1`)}x^{3${K}}`, fact(`3${K}`))
);
const airyG = sum(
  "0",
  "56",
  frac(`${prod("0", `${K}-1`, `3${J}+2`)}x^{3${K}+1}`, fact(`3${K}+1`))
);
const zeta3 = (x: string) => `\\frac{2}{3}${x}^{\\frac{3}{2}}`;
const airyNegative = (trig: string) =>
  `\\frac{1}{\\sqrt{\\pi}${L("-x")}^{\\frac{1}{4}}}${sum("0", "12", `\\frac{${at(U_LIST, `${K}+1`)}}{${L(zeta3(L("-x")))}^{${K}}}${trig}${L(`${zeta3(L("-x"))}+\\frac{\\pi}{4}-\\frac{${K}\\pi}{2}`)}`)}`;
const airyDefinitions = {
  Ai: [
    `${op("Ai")}${L("x")}=${pw(
      `x<-8:${airyNegative("\\sin")}`,
      `x\\le4:${num(AIRY_C1)}${L(airyF)}-${num(AIRY_C2)}${L(airyG)}`,
      `x\\le9:\\frac{e^{-${zeta3("x")}}}{\\pi}\\int_{0}^{8}e^{-\\sqrt{x}${T}^{2}}\\cos${L(`\\frac{${T}^{3}}{3}`)}d${T}`,
      `\\frac{e^{-${zeta3("x")}}}{2\\sqrt{\\pi}x^{\\frac{1}{4}}}${sum("0", "12", `\\frac{\\left(-1\\right)^{${K}}${at(U_LIST, `${K}+1`)}}{${L(zeta3("x"))}^{${K}}}`)}`
    )}`,
  ],
  Bi: [
    `${op("Bi")}${L("x")}=${pw(
      `x<-8:${airyNegative("\\cos")}`,
      `x\\le12:\\sqrt{3}${L(`${num(AIRY_C1)}${L(airyF)}+${num(AIRY_C2)}${L(airyG)}`)}`,
      `\\frac{e^{${zeta3("x")}}}{\\sqrt{\\pi}x^{\\frac{1}{4}}}${sum("0", "12", `\\frac{${at(U_LIST, `${K}+1`)}}{${L(zeta3("x"))}^{${K}}}`)}`
    )}`,
  ],
};

const sharedLetterDefinitions = {
  HermiteH: [
    ...pairRecursion(
      "HermiteH",
      ["x"],
      "0",
      B("0,1"),
      `2x${V2}-2\\left(n-1\\right)${V1}`
    ),
    `${op("HermiteH")}${L("n,x")}=${pw(
      `${whole("n")}:${pw(`n\\ge0:${fn("HermiteHr", "n", "x")}${prev}`)}`
    )}`,
  ],
  LaguerreL: [
    ...pairRecursion(
      "LaguerreL",
      ["a", "x"],
      "0",
      B("0,1"),
      `\\frac{\\left(2n-1+a-x\\right)${V2}-\\left(n-1+a\\right)${V1}}{n}`
    ),
    `${op("LaguerreL")}${L("n,a,x")}=${pw(
      `${whole("n")}:${pw(`n\\ge0:${fn("LaguerreLr", "n", "a", "x")}${prev}`)}`
    )}`,
  ],
  GegenbauerC: [
    ...pairRecursion(
      "GegenbauerC",
      ["a", "x"],
      "0",
      B("0,1"),
      `\\frac{2x\\left(n-1+a\\right)${V2}-\\left(n+2a-2\\right)${V1}}{n}`
    ),
    `${op("GegenbauerC")}${L("n,a,x")}=${pw(
      `${whole("n")}:${pw(`n\\ge0:${fn("GegenbauerCr", "n", "a", "x")}${prev}`)}`
    )}`,
  ],
  BernoulliB: [
    `${op("BernoulliB")}${L("n,x")}=${pw(
      `${whole("n")}:${pw(
        `0\\le n\\le60:${sum("0", "n", `\\operatorname{nCr}${L(`n,${K}`)}${at(BERN_LIST, `${K}+1`)}x^{n-${K}}`)}`
      )}`
    )}`,
  ],
  BernoulliNum: [
    `${op("BernoulliNum")}${L("n")}=${pw(
      `${whole("n")}:${pw(`0\\le n\\le60:${at(BERN_LIST, "n+1")}`)}`
    )}`,
  ],
  EulerNum: [
    `${E_LIST}=${listOf(EULER_NUMBERS)}`,
    `${op("EulerNum")}${L("n")}=${pw(
      `${whole("n")}:${pw(`0\\le n\\le60:${at(E_LIST, "n+1")}`)}`
    )}`,
  ],
  Catalan: [
    `${op("Catalan")}${L("n")}=${pw(
      `${whole("n")}:\\operatorname{round}${L(frac(fact("2n"), `${fact("n")}${fact("n+1")}`))}`,
      frac(fact("2n"), `${fact("n")}${fact("n+1")}`)
    )}`,
  ],
  Harmonic: [
    `${op("Harmonic")}${L("n")}=${pw(
      `${whole("n")}:${pw(`n\\ge0:${sum("1", "n", `\\frac{1}{${K}}`)}`)}`,
      `\\psi${L("n+1")}+${GAMMA_LATEX}`
    )}`,
  ],
  Lucas: [
    `${op("Lucas")}${L("n")}=${pw(`${whole("n")}:\\operatorname{round}${L(fn("Lucasb", "n"))}`, fn("Lucasb", "n"))}`,
    `${op("Lucasb")}${L("n")}=${L("\\frac{1+\\sqrt{5}}{2}")}^{n}+\\cos${L("\\pi n")}${L("\\frac{1+\\sqrt{5}}{2}")}^{-n}`,
  ],
  // Eₙ(x) = ∫₁^∞ e^{−xt}t^{−n}dt, with t = 1/u so the bounds are finite.
  ExpIntE: [
    `${op("ExpIntE")}${L("n,x")}=${pw(
      `${whole("n")}:${pw(
        `x>0:${pw(`n=0:\\frac{e^{-x}}{x}`, `\\int_{0}^{1}e^{-\\frac{x}{${T}}}${T}^{n-2}d${T}`)}`,
        `x=0:${pw(`n>1:\\frac{1}{n-1}`)}`
      )}`
    )}`,
  ],
  StruveH: [
    `${op("StruveH")}${L("v,x")}=${pw(
      `v>-\\frac{1}{2}:${pw(
        `x\\ge0:\\frac{2${L("\\frac{x}{2}")}^{v}}{\\sqrt{\\pi}${fact("v-\\frac{1}{2}")}}\\int_{0}^{\\frac{\\pi}{2}}\\sin${L(`x\\sin${L(T)}`)}${L(`\\cos${L(T)}`)}^{2v}d${T}`
      )}`
    )}`,
  ],
  StruveL: [
    `${op("StruveL")}${L("v,x")}=${pw(
      `v>-\\frac{1}{2}:${pw(
        `x\\ge0:\\frac{2${L("\\frac{x}{2}")}^{v}}{\\sqrt{\\pi}${fact("v-\\frac{1}{2}")}}\\int_{0}^{\\frac{\\pi}{2}}\\sinh${L(`x\\sin${L(T)}`)}${L(`\\cos${L(T)}`)}^{2v}d${T}`
      )}`
    )}`,
  ],
};

// ---- the entries -------------------------------------------------------------------

const entry = (
  symbol: string,
  name: string,
  notation: string,
  arity: number,
  evaluate: (...args: number[]) => number,
  definitions: string[],
  needs: string[] = [],
  domain?: string
): SpecialFunction => ({
  symbol,
  name,
  notation,
  arity,
  evaluate,
  // The function's own row first: specialFunctionsIn finds a call by it.
  definitions: [
    ...definitions.filter((d) => d.startsWith(`${op(symbol)}\\left(`)),
    ...definitions.filter((d) => !d.startsWith(`${op(symbol)}\\left(`)),
  ],
  needs,
  ...(domain ? { domain } : {}),
  ...(SAMPLES[symbol] ? { sample: SAMPLES[symbol] } : {}),
});

/** Whole orders where the family needs one; m in [0, 1] for sn, cn, dn. */
const SAMPLES: Record<string, number[]> = {
  SphJ: [2, 1.4],
  SphY: [2, 1.4],
  SphI: [2, 1.4],
  SphK: [2, 1.4],
  LegendreP: [3, 0.4],
  LegendreQ: [3, 0.4],
  AssocLegendre: [3, 1, 0.4],
  JacobiP: [3, 0.5, 1.5, 0.4],
  HermiteHe: [3, 0.4],
  ParabolicD: [3, 0.4],
  PolyLog: [3, 0.4],
  InvTanInt: [3, 0.4],
  LegendreChi: [3, 0.4],
  Polygamma: [2, 1.4],
  LambertW: [-1, -0.2],
  JacobiTheta: [3, 0.4, 0.3],
  sn: [0.4, 0.6],
  cn: [0.4, 0.6],
  dn: [0.4, 0.6],
  HermiteH: [3, 0.4],
  LaguerreL: [3, 0.5, 0.4],
  GegenbauerC: [3, 0.5, 0.4],
  BernoulliB: [3, 0.4],
  BernoulliNum: [4],
  EulerNum: [4],
  ExpIntE: [2, 1.4],
};

/** The tables every definition below may read, as one entry. */
const TABLE_SYMBOL = "SubscriptTables";

export const SUBSCRIPT_FAMILIES: SpecialFunction[] = [
  entry(
    TABLE_SYMBOL,
    "tables for the subscripted families",
    "",
    0,
    () => NaN,
    TABLES
  ),
  entry(
    "BesselY",
    "the Bessel function of the second kind Y",
    "Y_{#1}\\left(#2\\right)",
    2,
    besselY,
    besselYDefinitions,
    [TABLE_SYMBOL],
    "whole orders, x > 0"
  ),
  entry(
    "BesselK",
    "the modified Bessel function of the second kind K",
    "K_{#1}\\left(#2\\right)",
    2,
    besselK,
    besselKDefinitions,
    [TABLE_SYMBOL],
    "whole orders, x > 0"
  ),
  entry(
    "SphJ",
    "the spherical Bessel function j",
    "j_{#1}\\left(#2\\right)",
    2,
    sphericalJ,
    sphericalDefinitions.SphJ,
    [],
    "whole n ≥ 0"
  ),
  entry(
    "SphY",
    "the spherical Bessel function y",
    "y_{#1}\\left(#2\\right)",
    2,
    sphericalY,
    sphericalDefinitions.SphY,
    [],
    "whole n ≥ 0"
  ),
  entry(
    "SphI",
    "the modified spherical Bessel function i",
    "i_{#1}\\left(#2\\right)",
    2,
    sphericalI,
    sphericalDefinitions.SphI,
    [],
    "whole n ≥ 0"
  ),
  entry(
    "SphK",
    "the modified spherical Bessel function k = √(π/2x) K_{n+½}",
    "k_{#1}\\left(#2\\right)",
    2,
    sphericalK,
    sphericalDefinitions.SphK,
    [],
    "whole n ≥ 0, x > 0"
  ),
  entry(
    "LegendreP",
    "the Legendre polynomial P",
    "P_{#1}\\left(#2\\right)",
    2,
    legendreP,
    legendreDefinitions,
    [],
    "whole n"
  ),
  entry(
    "LegendreQ",
    "the Legendre function of the second kind Q",
    "Q_{#1}\\left(#2\\right)",
    2,
    legendreQ,
    legendreQDefinitions,
    [],
    "whole n ≥ 0, −1 < x < 1"
  ),
  entry(
    "AssocLegendre",
    "the associated Legendre function P^m_n, with (−1)^m",
    "P_{#1}^{#2}\\left(#3\\right)",
    3,
    associatedLegendre,
    assocDefinitions,
    [],
    "whole n and m, −1 ≤ x ≤ 1"
  ),
  entry(
    "JacobiP",
    "the Jacobi polynomial P^(α,β)_n",
    "P_{#1}^{\\left(#2,#3\\right)}\\left(#4\\right)",
    4,
    jacobiP,
    jacobiDefinitions,
    [],
    "whole n ≥ 0"
  ),
  entry(
    "ChebyshevT",
    "the Chebyshev polynomial T",
    "T_{#1}\\left(#2\\right)",
    2,
    chebyshevT,
    [
      `${op("ChebyshevT")}${L("n,x")}=${pw(`\\left|x\\right|\\le1:\\cos${L(`n\\arccos${L("x")}`)}`, `x>1:\\cosh${L(`n\\operatorname{arccosh}${L("x")}`)}`, `${whole("n")}:\\left(-1\\right)^{n}\\cosh${L(`n\\operatorname{arccosh}${L("-x")}`)}`)}`,
    ]
  ),
  entry(
    "ChebyshevU",
    "the Chebyshev polynomial U",
    "U_{#1}\\left(#2\\right)",
    2,
    chebyshevU,
    [
      `${op("ChebyshevU")}${L("n,x")}=${pw(
        `x=1:n+1`,
        `\\left|x\\right|<1:\\frac{\\sin${L(`${L("n+1")}\\arccos${L("x")}`)}}{\\sin${L(`\\arccos${L("x")}`)}}`,
        `x>1:\\frac{\\sinh${L(`${L("n+1")}\\operatorname{arccosh}${L("x")}`)}}{\\sinh${L(`\\operatorname{arccosh}${L("x")}`)}}`,
        `${whole("n")}:\\left(-1\\right)^{n}${pw(`x=-1:n+1`, `\\frac{\\sinh${L(`${L("n+1")}\\operatorname{arccosh}${L("-x")}`)}}{\\sinh${L(`\\operatorname{arccosh}${L("-x")}`)}}`)}`
      )}`,
    ]
  ),
  entry(
    "HermiteHe",
    "the probabilists' Hermite polynomial He",
    "He_{#1}\\left(#2\\right)",
    2,
    hermiteHe,
    hermiteDefinitions,
    [],
    "whole n ≥ 0"
  ),
  entry(
    "ParabolicD",
    "the parabolic cylinder function D",
    "D_{#1}\\left(#2\\right)",
    2,
    parabolicD,
    [
      `${op("ParabolicD")}${L("n,x")}=e^{-\\frac{x^{2}}{4}}${fn("HermiteHe", "n", "x")}`,
    ],
    ["HermiteHe"],
    "whole n ≥ 0"
  ),
  entry(
    "PolyLog",
    "the polylogarithm Li of any whole order",
    "\\operatorname{Li}_{#1}\\left(#2\\right)",
    2,
    polyLog,
    polyLogDefinitions,
    [TABLE_SYMBOL],
    "whole s ≥ 1, −1 ≤ x ≤ 1"
  ),
  entry(
    "InvTanInt",
    "the inverse tangent integral Ti of any order",
    "\\operatorname{Ti}_{#1}\\left(#2\\right)",
    2,
    inverseTangentIntegral,
    tiDefinitions,
    [TABLE_SYMBOL],
    "−1 ≤ x ≤ 1"
  ),
  entry(
    "LegendreChi",
    "Legendre's chi function χ",
    "\\chi_{#1}\\left(#2\\right)",
    2,
    legendreChi,
    chiDefinitions,
    ["PolyLog"],
    "whole s ≥ 1, −1 ≤ x ≤ 1"
  ),
  entry(
    "HurwitzZeta",
    "the Hurwitz zeta function ζ(s, a)",
    "\\zeta\\left(#1,#2\\right)",
    2,
    hurwitzZeta,
    hurwitzDefinitions,
    [TABLE_SYMBOL],
    "s ≠ 1"
  ),
  entry(
    "Polygamma",
    "the polygamma function ψ^(n)",
    "\\psi^{\\left(#1\\right)}\\left(#2\\right)",
    2,
    polygamma,
    polygammaDefinitions,
    ["psi", "HurwitzZeta"],
    "whole n ≥ 0"
  ),
  entry(
    "LambertW",
    "the Lambert W function, branches W₀ and W₋₁",
    "W_{#1}\\left(#2\\right)",
    2,
    lambertWBranch,
    lambertDefinitions,
    ["W_0"],
    "k = 0 (x ≥ −1/e) or k = −1 (−1/e ≤ x < 0)"
  ),
  entry(
    "JacobiTheta",
    "the Jacobi theta function θ",
    "\\theta_{#1}\\left(#2,#3\\right)",
    3,
    jacobiTheta,
    thetaDefinitions,
    [],
    "n = 1, 2, 3, 4 and |q| < 1"
  ),
  entry(
    "sn",
    "the Jacobi elliptic function sn",
    "\\operatorname{sn}\\left(#1,#2\\right)",
    2,
    jacobiSn,
    [...ellipticHelpers, ...jacobiEllipticDefinitions.sn],
    ["JacobiTheta"],
    "0 ≤ m ≤ 1"
  ),
  entry(
    "cn",
    "the Jacobi elliptic function cn",
    "\\operatorname{cn}\\left(#1,#2\\right)",
    2,
    jacobiCn,
    jacobiEllipticDefinitions.cn,
    ["sn"],
    "0 ≤ m ≤ 1"
  ),
  entry(
    "dn",
    "the Jacobi elliptic function dn",
    "\\operatorname{dn}\\left(#1,#2\\right)",
    2,
    jacobiDn,
    jacobiEllipticDefinitions.dn,
    ["sn"],
    "0 ≤ m ≤ 1"
  ),
  entry(
    "Ai",
    "the Airy function Ai",
    "\\operatorname{Ai}\\left(#1\\right)",
    1,
    airyAi,
    airyDefinitions.Ai,
    [TABLE_SYMBOL]
  ),
  entry(
    "Bi",
    "the Airy function Bi",
    "\\operatorname{Bi}\\left(#1\\right)",
    1,
    airyBi,
    airyDefinitions.Bi,
    [TABLE_SYMBOL]
  ),
  entry(
    "Aip",
    "the derivative of the Airy function Ai",
    "\\operatorname{Ai}'\\left(#1\\right)",
    1,
    (x) => derivative(airyAi, x),
    [`${op("Aip")}${L("x")}=\\frac{d}{dx}${fn("Ai", "x")}`],
    ["Ai"]
  ),
  entry(
    "Bip",
    "the derivative of the Airy function Bi",
    "\\operatorname{Bi}'\\left(#1\\right)",
    1,
    (x) => derivative(airyBi, x),
    [`${op("Bip")}${L("x")}=\\frac{d}{dx}${fn("Bi", "x")}`],
    ["Bi"]
  ),
  entry("Fib", "the Fibonacci numbers F", "F_{#1}", 1, fibonacci, [
    // Binet's formula, rounded at whole n, where F is a whole number.
    `${op("Fib")}${L("n")}=${pw(`${whole("n")}:\\operatorname{round}${L(fn("Fibb", "n"))}`, fn("Fibb", "n"))}`,
    `${op("Fibb")}${L("n")}=\\frac{${L("\\frac{1+\\sqrt{5}}{2}")}^{n}-\\cos${L("\\pi n")}${L("\\frac{1+\\sqrt{5}}{2}")}^{-n}}{\\sqrt{5}}`,
  ]),
  entry(
    "Poch",
    "the rising factorial (x)ₙ",
    "\\left(#1\\right)_{#2}",
    2,
    pochhammer,
    [
      `${op("Poch")}${L("x,n")}=${pw(`n=0:1`, `${whole("n")}:${pw(`n>0:${prod("0", "n-1", `x+${J}`)}`, `\\frac{${fact("x+n-1")}}{${fact("x-1")}}`)}`, `\\frac{${fact("x+n-1")}}{${fact("x-1")}}`)}`,
    ]
  ),
  entry(
    "HermiteH",
    "the physicists' Hermite polynomial H",
    "H_{#1}\\left(#2\\right)",
    2,
    hermiteH,
    sharedLetterDefinitions.HermiteH
  ),
  entry(
    "LaguerreL",
    "the generalised Laguerre polynomial L^α",
    "L_{#1}^{#2}\\left(#3\\right)",
    3,
    laguerreL,
    sharedLetterDefinitions.LaguerreL
  ),
  entry(
    "GegenbauerC",
    "the Gegenbauer polynomial C^(α)",
    "C_{#1}^{\\left(#2\\right)}\\left(#3\\right)",
    3,
    gegenbauerC,
    sharedLetterDefinitions.GegenbauerC
  ),
  entry(
    "BernoulliB",
    "the Bernoulli polynomial B",
    "B_{#1}\\left(#2\\right)",
    2,
    bernoulliB,
    sharedLetterDefinitions.BernoulliB,
    [TABLE_SYMBOL],
    "whole n from 0 to 60"
  ),
  entry(
    "BernoulliNum",
    "the Bernoulli numbers B (B₁ = −½)",
    "B_{#1}",
    1,
    bernoulliNumber,
    sharedLetterDefinitions.BernoulliNum,
    [TABLE_SYMBOL],
    "whole n from 0 to 60"
  ),
  entry(
    "EulerNum",
    "the Euler numbers E",
    "E_{#1}",
    1,
    eulerNumber,
    sharedLetterDefinitions.EulerNum,
    [],
    "whole n from 0 to 60"
  ),
  entry(
    "Catalan",
    "the Catalan numbers C",
    "C_{#1}",
    1,
    catalan,
    sharedLetterDefinitions.Catalan
  ),
  entry(
    "Harmonic",
    "the harmonic numbers H",
    "H_{#1}",
    1,
    harmonic,
    sharedLetterDefinitions.Harmonic,
    ["psi"]
  ),
  entry(
    "Lucas",
    "the Lucas numbers L",
    "L_{#1}",
    1,
    lucas,
    sharedLetterDefinitions.Lucas
  ),
  entry(
    "ExpIntE",
    "the generalised exponential integral E",
    "E_{#1}\\left(#2\\right)",
    2,
    expIntE,
    sharedLetterDefinitions.ExpIntE,
    [],
    "whole n, x > 0"
  ),
  entry(
    "StruveH",
    "the Struve function 𝐇",
    "\\operatorname{Struve}_{#1}\\left(#2\\right)",
    2,
    struveH,
    sharedLetterDefinitions.StruveH,
    [],
    "ν > −½, x ≥ 0"
  ),
  entry(
    "StruveL",
    "the modified Struve function 𝐋",
    "\\operatorname{StruveL}_{#1}\\left(#2\\right)",
    2,
    struveL,
    sharedLetterDefinitions.StruveL,
    [],
    "ν > −½, x ≥ 0"
  ),
];

/** Kept for the tests. */
export const forTesting = { HARMONIC, ZETA_VALUES, ZETA_FROM, CRVZ, AIRY_U };
