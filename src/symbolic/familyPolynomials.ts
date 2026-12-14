/**
 * A family at a whole-number order written out exactly: P₃(x) as
 * (5x³ − 3x)/2, L₂^{1/2}(x), H₅, C₁₀ = 16796, B₆ = 1/42. The calculus rows
 * then integrate and simplify it like any polynomial or number.
 *
 * One method for every polynomial family: its three-term recurrence
 * f_{k+1} = (A_k + B_k x) f_k − C_k f_{k−1}, run in exact rationals (BigInt),
 * so no coefficient is rounded however high the order. Parameters (α of
 * Laguerre and Gegenbauer) are written out only when they are rational
 * numbers; a letter leaves the call as it is.
 */

interface Q {
  n: bigint;
  d: bigint;
}

const gcd = (a: bigint, b: bigint): bigint => {
  let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
  while (y) [x, y] = [y, x % y];
  return x;
};
const q = (n: bigint, d = 1n): Q => {
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
};
const ZERO = q(0n);
const ONE = q(1n);
const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
const int = (k: number) => q(BigInt(k));

/** A rational number written in LaTeX: 3, −2, 0.25, \frac{1}{2}, −\frac{3}{4}. */
export function rationalOf(latex: string): Q | undefined {
  const s = latex.replace(/\s/g, "");
  const sign = s.startsWith("-") ? -1n : 1n;
  const body = sign < 0n ? s.slice(1) : s;
  let m = /^(\d+)(?:\.(\d+))?$/.exec(body);
  if (m) {
    const decimals = m[2] ?? "";
    return q(sign * BigInt(m[1] + decimals), 10n ** BigInt(decimals.length));
  }
  m = /^\\frac\{(\d+)\}\{(\d+)\}$/.exec(body);
  if (m && BigInt(m[2]) !== 0n) return q(sign * BigInt(m[1]), BigInt(m[2]));
  return undefined;
}

type Poly = Q[]; // lowest power first

const padd = (a: Poly, b: Poly): Poly =>
  Array.from({ length: Math.max(a.length, b.length) }, (_, i) =>
    add(a[i] ?? ZERO, b[i] ?? ZERO)
  );
const pscale = (a: Poly, c: Q): Poly => a.map((v) => mul(v, c));
const shift = (a: Poly): Poly => [ZERO, ...a];

/** The recurrence's f₁ and its A_k, B_k, C_k, for f_{k+1} from f_k, f_{k−1}. */
function recurrenceOf(
  family: string,
  params: Q[]
): { f1: Poly; step: (k: number) => { A: Q; B: Q; C: Q } } | undefined {
  const [a] = params;
  switch (family) {
    case "LegendreP":
      return {
        f1: [ZERO, ONE],
        step: (k) => ({
          A: ZERO,
          B: q(BigInt(2 * k + 1), BigInt(k + 1)),
          C: q(BigInt(k), BigInt(k + 1)),
        }),
      };
    case "ChebyshevT":
      return { f1: [ZERO, ONE], step: () => ({ A: ZERO, B: int(2), C: ONE }) };
    case "ChebyshevU":
      return {
        f1: [ZERO, int(2)],
        step: () => ({ A: ZERO, B: int(2), C: ONE }),
      };
    case "HermiteHe":
      return { f1: [ZERO, ONE], step: (k) => ({ A: ZERO, B: ONE, C: int(k) }) };
    case "HermiteH":
      return {
        f1: [ZERO, int(2)],
        step: (k) => ({ A: ZERO, B: int(2), C: int(2 * k) }),
      };
    case "LaguerreL":
      if (!a) return undefined;
      return {
        f1: [add(ONE, a), int(-1)],
        step: (k) => ({
          A: div(add(int(2 * k + 1), a), int(k + 1)),
          B: q(-1n, BigInt(k + 1)),
          C: div(add(int(k), a), int(k + 1)),
        }),
      };
    case "GegenbauerC":
      if (!a) return undefined;
      return {
        f1: [ZERO, mul(int(2), a)],
        step: (k) => ({
          A: ZERO,
          B: div(mul(int(2), add(int(k), a)), int(k + 1)),
          C: div(add(int(k - 1), mul(int(2), a)), int(k + 1)),
        }),
      };
    default:
      return undefined;
  }
}

/** Bernoulli numbers B₀ … B_n exactly, B₁ = −½. */
function bernoulliNumbers(n: number): Q[] {
  const b: Q[] = [ONE];
  for (let m = 1; m <= n; m++) {
    let total = ZERO;
    let binom = 1n; // C(m+1, k)
    for (let k = 0; k < m; k++) {
      total = add(total, mul(q(binom), b[k]));
      binom = (binom * BigInt(m + 1 - k)) / BigInt(k + 1);
    }
    b.push(div(total, int(-(m + 1))));
  }
  return b;
}

/** The family's polynomial of order n, or undefined when it has none. */
export function familyPolynomial(
  family: string,
  n: number,
  params: Q[] = []
): Poly | undefined {
  if (family === "BernoulliB") {
    const b = bernoulliNumbers(n);
    const poly: Poly = Array.from({ length: n + 1 }, () => ZERO);
    let binom = 1n;
    for (let k = 0; k <= n; k++) {
      poly[n - k] = mul(q(binom), b[k]);
      binom = (binom * BigInt(n - k)) / BigInt(k + 1);
    }
    return poly;
  }
  const r = recurrenceOf(family, params);
  if (!r) return undefined;
  let [before, now]: [Poly, Poly] = [[ONE], r.f1];
  if (n === 0) return before;
  for (let k = 1; k < n; k++) {
    const { A, B, C } = r.step(k);
    const next = padd(
      padd(pscale(now, A), pscale(shift(now), B)),
      pscale(before, q(-C.n, C.d))
    );
    [before, now] = [now, next];
  }
  return now;
}

/** The value of a number sequence at whole n, exactly. */
export function familyNumber(family: string, n: number): Q | undefined {
  switch (family) {
    case "Fib":
    case "Lucas": {
      let [a, b] = family === "Fib" ? [0n, 1n] : [2n, 1n];
      for (let k = 0; k < n; k++) [a, b] = [b, a + b];
      return q(a);
    }
    case "Catalan": {
      let c = 1n;
      for (let k = 0; k < n; k++)
        c = (c * 2n * BigInt(2 * k + 1)) / BigInt(k + 2);
      return q(c);
    }
    case "Harmonic": {
      let h = ZERO;
      for (let k = 1; k <= n; k++) h = add(h, q(1n, BigInt(k)));
      return h;
    }
    case "BernoulliNum":
      return bernoulliNumbers(n)[n];
    case "EulerNum": {
      const e: bigint[] = [1n];
      for (let m = 1; m <= n; m++) {
        if (m % 2) {
          e.push(0n);
          continue;
        }
        let total = 0n;
        let binom = 1n;
        for (let k = 0; k < m; k++) {
          if (k % 2 === 0) total += binom * e[k];
          binom = (binom * BigInt(m - k)) / BigInt(k + 1);
        }
        e.push(-total);
      }
      return q(e[n]);
    }
    default:
      return undefined;
  }
}

const absText = (v: bigint) => String(v < 0n ? -v : v);

/** A rational as LaTeX, bracketed so it is safe beside a factor. */
export function rationalLatex(v: Q): string {
  if (v.d === 1n) return v.n < 0n ? `\\left(${v.n}\\right)` : String(v.n);
  return `\\left(${v.n < 0n ? "-" : ""}\\frac{${absText(v.n)}}{${v.d}}\\right)`;
}

/** A polynomial in `x` as LaTeX over one common denominator. */
export function polynomialLatex(poly: Poly, x: string): string {
  let lcm = 1n;
  for (const c of poly) if (c.n !== 0n) lcm = (lcm * c.d) / gcd(lcm, c.d);
  const terms: string[] = [];
  for (let k = poly.length - 1; k >= 0; k--) {
    const c = poly[k];
    if (c.n === 0n) continue;
    const whole = (c.n * lcm) / c.d;
    const power =
      k === 0
        ? ""
        : k === 1
          ? `\\left(${x}\\right)`
          : `\\left(${x}\\right)^{${k}}`;
    const size = absText(whole);
    const shown = size === "1" && k > 0 ? "" : size;
    terms.push(`${whole < 0n ? "-" : terms.length ? "+" : ""}${shown}${power}`);
  }
  const body = terms.join("") || "0";
  return lcm === 1n ? `\\left(${body}\\right)` : `\\frac{${body}}{${lcm}}`;
}
