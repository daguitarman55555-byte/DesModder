/**
 * Waves that run to infinity, as ∫₀^∞ cos(xt)/(1 + t²) dt. Halving the way
 * never ends well here, as there is always another wave. But the areas of the
 * half waves have turning signs and shrink smoothly, and a sum like that is
 * known to 15 digits from its first 22 terms (Cohen, Rodriguez Villegas and
 * Zagier, 2000).
 */
type Fn = (t: number) => number;
type Quad = (f: Fn, lo: number, hi: number) => number;

/** Half waves in the part before that sum. The longer, the smoother after. */
const HEAD = 12;
const FEW = 18;
const TERMS = 22;

function shares(n: number) {
  let d = (3 + Math.sqrt(8)) ** n;
  d = (d + 1 / d) / 2;
  let b = -1;
  let c = -d;
  const out = new Float64Array(TERMS);
  for (let k = 0; k < n; k++) {
    c = b - c;
    out[k] = c / d;
    b *= ((k + n) * (k - n)) / ((k + 0.5) * (k + 1));
  }
  return out;
}
const SHARES = shares(TERMS);
const FEWER = shares(FEW);

/** Gauss's rule of 15 points, from −1 to 0. */
const NODES = [
  0.9879925180204854, 0.937273392400706, 0.8482065834104272, 0.7244177313601701,
  0.5709721726085388, 0.3941513470775634, 0.20119409399743451, 0,
];
const WEIGHTS = [
  0.03075324199611727, 0.07036604748810812, 0.10715922046717194,
  0.13957067792615432, 0.16626920581699392, 0.1861610000155622,
  0.19843148532711158, 0.2025782419255613,
];

/** ∫ f from lo to ∞, or NaN if f is not a wave that dies out. */
export function endlessWave(
  f: Fn,
  lo: number,
  slope: number,
  head: [Quad, Quad]
) {
  const half = Math.PI / Math.abs(slope);
  const from = lo + HEAD * half;
  if (!(from < 1e290) || lo + half === lo) return NaN;
  let most = 0;
  let size = 0;
  let sum = 0;
  let fewer = 0;
  const h = half / 2;
  for (let k = 0; k < TERMS; k++) {
    const c = from + (2 * k + 1) * h;
    let area = 0;
    for (let i = 0; i < 8; i++) {
      const p = f(c - h * NODES[i]);
      const q = i < 7 ? f(c + h * NODES[i]) : 0;
      area += WEIGHTS[i] * (p + q);
      most = Math.max(most, Math.abs(p), Math.abs(q));
    }
    // The signs turn, and the shares are those of a sum of what is left.
    if (k % 2 === 1) area = -area;
    size += Math.abs(area);
    sum += SHARES[k] * area;
    fewer += FEWER[k] * area;
  }
  if (!(most < Infinity)) return NaN;
  // A wave that keeps its height has no area, though the sum has a value.
  const far = lo + half * 1e9;
  for (let i = 0; i < 7; i++) {
    const v = f(far + (half * i) / 5);
    if (!(Math.abs(v) <= 1e-3 * most)) return NaN;
  }
  // f may be rough at lo, as 1/√t is, which is best kept to a short part.
  const first = head[0](f, lo, lo + half) + head[1](f, lo + half, from);
  if (!(Math.abs(sum - fewer) * h <= 1e-13 * (Math.abs(first) + size * h)))
    return NaN;
  return first + sum * h;
}
