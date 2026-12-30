/**
 * Integrals of an f that jumps or bends at places known from its formula, as
 * floor(xt) does at every t = n/x. Between two of them f is smooth, and most
 * often a constant or a line, for which seven points are more than enough.
 * No jump can hide between the points looked at, however close two of them are.
 */
type Fn = (t: number) => number;

/** Of Gauss and Kronrod, 3 and 7 points, from −1 to 0. */
const NODES = [0.9604912687080203, 0.7745966692414834, 0.4342437493468026, 0];
const K7 = [
  0.10465622602646726, 0.26848808986833345, 0.4013974147759622,
  0.45091653865847414,
];
const G3 = [0, 0.5555555555555556, 0, 0.8888888888888888];

/** With more places than this, the parts are not worked out one by one. */
const MOST = 20_000;

let places = new Float64Array(64);

/** Puts every place in lo…hi in `places`, sorted. −1 if there are too many. */
function find(lo: number, hi: number, kinks: number[]) {
  let count = 0;
  for (let k = 0; k < kinks.length; k += 3) {
    const [slope, offset, period] = [kinks[k], kinks[k + 1], kinks[k + 2]];
    if (slope === 0) continue;
    if (period === 0 || Number.isNaN(slope + offset + period)) return -1;
    const every = Math.abs(period);
    const [p, q] = [slope * lo + offset, slope * hi + offset];
    const endless = every === Infinity;
    const first = endless ? 0 : Math.ceil(Math.min(p, q) / every);
    const last = endless ? 0 : Math.floor(Math.max(p, q) / every);
    if (!(last - first + count < MOST)) return -1;
    if (count + last - first + 1 > places.length) {
      const more = new Float64Array(2 * (count + last - first + 1));
      more.set(places);
      places = more;
    }
    for (let n = first; n <= last; n++) {
      const t = ((endless ? 0 : n * every) - offset) / slope;
      if (t > lo && t < hi) places[count++] = t;
    }
  }
  places.subarray(0, count).sort();
  return count;
}

/** ∫ f from lo to hi, or NaN if some part is not smooth after all. */
export function betweenKinks(
  f: Fn,
  lo: number,
  hi: number,
  kinks: number[],
  hard: (a: number, b: number) => number
) {
  const count = find(lo, hi, kinks);
  if (count < 0) return NaN;
  // An f that holds an integral of its own would find its places here.
  const all = places.slice(0, count);
  let high = 0;
  let low = 0;
  let a = lo;
  for (let i = 0; i <= count; i++) {
    const b = i < count ? all[i] : hi;
    const h = (b - a) / 2;
    if (!(h > 0)) continue;
    const c = a + h;
    const mid = f(c);
    let k = K7[3] * mid;
    let g = G3[3] * mid;
    let size = K7[3] * Math.abs(mid);
    for (let j = 0; j < 3; j++) {
      const p = f(c - h * NODES[j]);
      const q = f(c + h * NODES[j]);
      k += K7[j] * (p + q);
      g += G3[j] * (p + q);
      size += K7[j] * (Math.abs(p) + Math.abs(q));
    }
    const easy = Math.abs(k - g) <= 4e-15 * size;
    const v = easy ? k * h : hard(a, b);
    if (Number.isNaN(v)) return NaN;
    const sum = high + v;
    const u = sum - high;
    low += high - (sum - u) + (v - u);
    high = sum;
    a = b;
  }
  return high + low;
}
