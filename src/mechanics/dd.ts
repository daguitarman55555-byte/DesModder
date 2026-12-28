/**
 * Double-double arithmetic: a number is hi + lo, two float64s with
 * |lo| ≤ ½ulp(hi), carrying about 32 significant digits.
 *
 * Rafael asked (2026-12-21) for results "accurate to at least 18 decimal
 * places". A float64 holds about 16 digits, so the precise mode does its
 * arithmetic here. These are the textbook error-free transformations
 * (Dekker 1971, Knuth TAOCP vol. 2 §4.2.2; Shewchuk's TwoSum); the
 * transcendental functions reduce the argument in double-double and sum a
 * Taylor series until the terms are below 2⁻¹⁰⁶.
 */

export type DD = readonly [number, number];

const SPLIT = 134217729; // 2^27 + 1

function twoSum(a: number, b: number): [number, number] {
  const s = a + b;
  const bb = s - a;
  return [s, a - (s - bb) + (b - bb)];
}
function quickTwoSum(a: number, b: number): [number, number] {
  const s = a + b;
  return [s, b - (s - a)];
}
function twoProd(a: number, b: number): [number, number] {
  const p = a * b;
  let t = SPLIT * a;
  const ah = t - (t - a);
  const al = a - ah;
  t = SPLIT * b;
  const bh = t - (t - b);
  const bl = b - bh;
  return [p, ah * bh - p + ah * bl + al * bh + al * bl];
}

export const dd = (x: number): DD => [x, 0];
export const ZERO: DD = [0, 0];
export const ONE: DD = [1, 0];

export function add(a: DD, b: DD): DD {
  const [s, e] = twoSum(a[0], b[0]);
  const [t, f] = twoSum(a[1], b[1]);
  const [s2, e2] = quickTwoSum(s, e + t);
  return quickTwoSum(s2, e2 + f);
}
export const neg = (a: DD): DD => [-a[0], -a[1]];
export const sub = (a: DD, b: DD): DD => add(a, neg(b));
export function mul(a: DD, b: DD): DD {
  const [p, e] = twoProd(a[0], b[0]);
  return quickTwoSum(p, e + a[0] * b[1] + a[1] * b[0]);
}
export function mulN(a: DD, b: number): DD {
  const [p, e] = twoProd(a[0], b);
  return quickTwoSum(p, e + a[1] * b);
}
export function div(a: DD, b: DD): DD {
  const q1 = a[0] / b[0];
  let r = sub(a, mulN(b, q1));
  const q2 = r[0] / b[0];
  r = sub(r, mulN(b, q2));
  const q3 = r[0] / b[0];
  return add(quickTwoSum(q1, q2), [q3, 0]);
}
export function sqrt(a: DD): DD {
  if (a[0] <= 0) return ZERO;
  const y = Math.sqrt(a[0]);
  const yy = twoProd(y, y);
  const r = sub(a, yy);
  return add([y, 0], [r[0] / (2 * y), 0]);
}
export function powi(a: DD, n: number): DD {
  if (n === 0) return ONE;
  if (n < 0) return div(ONE, powi(a, -n));
  let r = ONE;
  let b = a;
  while (n) {
    if (n & 1) r = mul(r, b);
    b = mul(b, b);
    n >>= 1;
  }
  return r;
}
export const abs = (a: DD): DD => (a[0] < 0 ? neg(a) : a);
export const toNumber = (a: DD) => a[0] + a[1];

/** p/q exactly rounded, for the normal form's rational coefficients. */
export const frac = (p: number, q: number): DD => div([p, 0], [q, 0]);

/**
 * The decimal a person typed, not its float64 neighbour: 0.3 is 3/10 here,
 * which matters once the answer is wanted past the 16th digit.
 */
export function fromDecimal(x: number): DD {
  if (!Number.isFinite(x) || Number.isInteger(x)) return [x, 0];
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(x));
  if (!m) return [x, 0];
  const fracDigits = m[3] ?? "";
  const exp = Number(m[4] ?? 0) - fracDigits.length;
  let v: DD = [Number(m[2] + fracDigits), 0];
  v = exp >= 0 ? mul(v, powi([10, 0], exp)) : div(v, powi([10, 0], -exp));
  return m[1] ? neg(v) : v;
}

export const PI: DD = [3.141592653589793, 1.2246467991473532e-16];
const HALF_PI: DD = [1.5707963267948966, 6.123233995736766e-17];

/** sin and cos together: reduce by π/2 in double-double, then Taylor. */
export function sincos(a: DD): [DD, DD] {
  const k = Math.round(toNumber(div(a, HALF_PI)));
  const r = sub(a, mulN(HALF_PI, k));
  const r2 = r;
  const x2 = mul(r2, r2);
  let s = r2;
  let c: DD = ONE;
  let ts = r2;
  let tc: DD = ONE;
  for (let n = 1; n < 40; n++) {
    ts = div(mul(ts, neg(x2)), [2 * n * (2 * n + 1), 0]);
    tc = div(mul(tc, neg(x2)), [(2 * n - 1) * (2 * n), 0]);
    s = add(s, ts);
    c = add(c, tc);
    if (Math.abs(ts[0]) < 1e-34 && Math.abs(tc[0]) < 1e-34) break;
  }
  switch (((k % 4) + 4) % 4) {
    case 0:
      return [s, c];
    case 1:
      return [c, neg(s)];
    case 2:
      return [neg(s), neg(c)];
    default:
      return [neg(c), s];
  }
}

/** Shortest honest decimal of a double-double, to `digits` significant digits. */
export function toString(a: DD, digits = 22): string {
  if (a[0] === 0) return "0";
  if (!Number.isFinite(a[0])) return String(a[0]);
  const negative = a[0] < 0;
  let x = abs(a);
  let e = Math.floor(Math.log10(x[0]));
  x = e >= 0 ? div(x, powi([10, 0], e)) : mul(x, powi([10, 0], -e));
  if (x[0] >= 10) {
    x = div(x, [10, 0]);
    e++;
  }
  if (x[0] < 1) {
    x = mulN(x, 10);
    e--;
  }
  let out = "";
  for (let i = 0; i < digits; i++) {
    let dgt = Math.floor(x[0]);
    if (toNumber(sub(x, [dgt, 0])) < 0) dgt--;
    dgt = Math.max(0, Math.min(9, dgt));
    out += dgt;
    x = mulN(sub(x, [dgt, 0]), 10);
  }
  const mant = `${out[0]}.${out.slice(1)}`;
  const body = e === 0 ? mant : `${mant}e${e}`;
  return negative ? `-${body}` : body;
}

/** atan2 to ~32 digits: the float angle, then one Newton step on sincos. */
export function atan2(y: DD, x: DD): DD {
  const t0: DD = [Math.atan2(toNumber(y), toNumber(x)), 0];
  const [s, c] = sincos(t0);
  const num = sub(mul(y, c), mul(x, s));
  const den = add(mul(x, c), mul(y, s));
  return add(t0, div(num, den));
}
