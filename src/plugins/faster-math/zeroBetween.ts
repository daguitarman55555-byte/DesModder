/**
 * Where f crosses zero between two places on either side. Desmos halves the
 * way between them until no number lies between, about 50 values of f for each
 * zero, high and low of a curve. A line through the two values lands on the
 * same pair of neighbouring numbers in about ten.
 */
type Fn = (x: number) => number;
type Found = [number, number];

const EPS = 2 ** -52;

/** Desmos's way of halving: near 0, where numbers crowd, by their size. */
function halfWay(a: number, b: number): number {
  if (a > b) return halfWay(b, a);
  if (Math.abs(a) <= 0.01 && Math.abs(b) <= 0.01) {
    if (a === 0) return b * Math.abs(b);
    if (b === 0) return a * Math.abs(a);
    if (a > 0 !== b > 0) return 0;
    const m = a > 0 ? Math.sqrt(a * b) : -Math.sqrt(a * b);
    if (m >= a && b >= m) return m;
  }
  return a > 0 === b > 0 ? a + 0.5 * (b - a) : 0.5 * (a + b);
}

/**
 * f is 0 at x: the middle of where it is, as Desmos gives it. The ends a and b
 * are places on either side where it is not.
 */
function middleOfZeros(f: Fn, a: number, x: number, b: number): Found {
  const edge = (out: number) => {
    let zero = x;
    const way = Math.sign(out - x);
    let step = way * (Math.abs(x) * EPS || Number.MIN_VALUE);
    let more = 8;
    let away = out;
    for (; Math.abs(step) < Math.abs(out - x); step *= more) {
      if (x === 0) more *= more;
      if (f(x + step) !== 0) {
        away = x + step;
        break;
      }
      zero = x + step;
    }
    for (;;) {
      const m = halfWay(zero, away);
      if (m === zero || m === away) return zero;
      if (f(m) === 0) zero = m;
      else away = m;
    }
  };
  const m = halfWay(edge(a), edge(b));
  return [m, f(m)];
}

/**
 * The answer Desmos's own search would give, null for its "nothing there", or
 * undefined where it had better look itself.
 */
export function zeroBetween(
  a: number,
  fa: number,
  b: number,
  fb: number,
  f: Fn
): Found | null | undefined {
  if (!(fa * fb < 0) || a === 0 || b === 0) return undefined;
  if (!(a < b) || !Number.isFinite(fa - fb)) return undefined;
  if (a > 0 !== b > 0) {
    const f0 = f(0);
    if (!Number.isFinite(f0)) return null;
    if (f0 === 0) return middleOfZeros(f, a, 0, b);
    if (f0 < 0 === fa < 0) {
      a = 0;
      fa = f0;
    } else {
      b = 0;
      fb = f0;
    }
    // Numbers crowd together next to 0, and lines do not help there.
    if (Math.abs(a || b) < 1e-9) return undefined;
  }
  let [wa, wb] = [fa, fb];
  let before = NaN;
  for (let tries = 0; ; tries++) {
    let c = a + (b - a) * (wa / (wa - wb));
    // A line gets nowhere at a jump, or where f bends hard.
    if (!(c > a && c < b) || tries > 14) c = halfWay(a, b);
    if (c === a || c === b) return nearest(a, fa, b, fb);
    const fc = f(c);
    if (!Number.isFinite(fc)) return null;
    if (fc === 0) return middleOfZeros(f, a, c, b);
    if (fc < 0 === fa < 0) {
      if (before === -1) wb /= 2;
      before = -1;
      a = c;
      fa = wa = fc;
    } else {
      if (before === 1) wa /= 2;
      before = 1;
      b = c;
      fb = wb = fc;
    }
    // Close in from the end that is there to the one that is not yet.
    let step = 2 * EPS * Math.abs(c);
    const guess = Math.abs(fc) * ((b - a) / Math.abs(fa - fb));
    if (guess > 4 * step) continue;
    step = Math.max(step, 2 * guess);
    for (; step < b - a; step *= 8) {
      const d = c === a ? a + step : b - step;
      if (d <= a || d >= b) break;
      const fd = f(d);
      if (!Number.isFinite(fd)) return null;
      if (fd === 0) return middleOfZeros(f, a, d, b);
      const crossed = fd < 0 !== fc < 0;
      if (fd < 0 === fa < 0) {
        a = d;
        fa = fd;
      } else {
        b = d;
        fb = fd;
      }
      if (crossed) break;
    }
    for (;;) {
      const m = halfWay(a, b);
      if (m === a || m === b) return nearest(a, fa, b, fb);
      const fm = f(m);
      if (!Number.isFinite(fm)) return null;
      if (fm === 0) return middleOfZeros(f, a, m, b);
      if (fm < 0 === fa < 0) {
        a = m;
        fa = fm;
      } else {
        b = m;
        fb = fm;
      }
    }
  }
}

const nearest = (a: number, fa: number, b: number, fb: number): Found =>
  Math.abs(fa) <= Math.abs(fb) ? [a, fa] : [b, fb];
