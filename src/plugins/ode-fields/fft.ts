/**
 * Fast transforms for ETDRK4's linear part.
 *
 * `Fft` is a mixed-radix Stockham FFT of any length: radix 4, 2, 3 and 5
 * butterflies written out, any other prime factor by its own small sum.
 * The grids here are 2N or 4N long for N = 40, 60, 100, 160, 240 points
 * apart, all 2-3-5 smooth.
 *
 * `Trig` applies one wall axis's sine or cosine modes, and their inverse,
 * with one FFT for every two grid lines: each mode is sin or cos of
 * (k + s)πi/N at grid index i, the real or imaginary part of a DFT of
 * length L = 2N (or 4N for quarter waves, s = ½) read at index i, or at
 * index q(k + s) the other way. Two real lines go in as one complex one
 * and come apart by symmetry. The modes are orthogonal under trapezoidal
 * weights (½ at an end the axis keeps), so the inverse is the transpose,
 * weighted, over each mode's norm.
 */

/** Smallest factors first, 4s before 2s. */
function factorise(n: number): number[] {
  const out: number[] = [];
  while (n % 4 === 0) {
    out.push(4);
    n /= 4;
  }
  for (const p of [2, 3, 5]) {
    while (n % p === 0) {
      out.push(p);
      n /= p;
    }
  }
  for (let p = 7; n > 1; p += 2) {
    while (n % p === 0) {
      out.push(p);
      n /= p;
    }
    if (p * p > n && n > 1) {
      out.push(n);
      n = 1;
    }
  }
  return out;
}

const S3 = Math.sqrt(3) / 2;
const C5a = Math.cos((2 * Math.PI) / 5);
const C5b = Math.cos((4 * Math.PI) / 5);
const S5a = Math.sin((2 * Math.PI) / 5);
const S5b = Math.sin((4 * Math.PI) / 5);

export class Fft {
  private readonly radices: number[];
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;
  private readonly br: Float64Array;
  private readonly bi: Float64Array;
  /** For a general radix: its inputs. */
  private readonly gr: Float64Array;
  private readonly gi: Float64Array;
  private readonly wr: Float64Array;
  private readonly wi: Float64Array;

  constructor(readonly n: number) {
    this.radices = n > 1 ? factorise(n) : [];
    this.cos = new Float64Array(n);
    this.sin = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      this.cos[j] = Math.cos((2 * Math.PI * j) / n);
      this.sin[j] = Math.sin((2 * Math.PI * j) / n);
    }
    this.br = new Float64Array(n);
    this.bi = new Float64Array(n);
    const most = Math.max(1, ...this.radices);
    this.gr = new Float64Array(most);
    this.gi = new Float64Array(most);
    this.wr = new Float64Array(most);
    this.wi = new Float64Array(most);
  }

  /**
   * In place: X_k = Σ_j x_j e^{sign·2πi·jk/n}, sign +1 or −1 (unscaled).
   */
  transform(re: Float64Array, im: Float64Array, sign: 1 | -1) {
    const { n, cos, sin, gr, gi } = this;
    let xr = re;
    let xi = im;
    let yr = this.br;
    let yi = this.bi;
    let s = 1;
    let len = n;
    // Twiddles W_len^{pt} for t = 0 … r − 1 at the current p.
    const { wr, wi } = this;
    for (const r of this.radices) {
      const m = len / r;
      const step = n / len;
      const sm = s * m;
      for (let p = 0; p < m; p++) {
        for (let t = 0; t < r; t++) {
          const k = (p * t * step) % n;
          wr[t] = cos[k];
          wi[t] = sign * sin[k];
        }
        const inBase = s * p;
        const outBase = s * r * p;
        for (let q = 0; q < s; q++) {
          const a0 = q + inBase;
          const o0 = q + outBase;
          if (r === 2) {
            const a1 = a0 + sm;
            const ur = xr[a0] - xr[a1];
            const ui = xi[a0] - xi[a1];
            yr[o0] = xr[a0] + xr[a1];
            yi[o0] = xi[a0] + xi[a1];
            yr[o0 + s] = ur * wr[1] - ui * wi[1];
            yi[o0 + s] = ur * wi[1] + ui * wr[1];
          } else if (r === 4) {
            const a1 = a0 + sm;
            const a2 = a1 + sm;
            const a3 = a2 + sm;
            const s0r = xr[a0] + xr[a2];
            const s0i = xi[a0] + xi[a2];
            const d0r = xr[a0] - xr[a2];
            const d0i = xi[a0] - xi[a2];
            const s1r = xr[a1] + xr[a3];
            const s1i = xi[a1] + xi[a3];
            const d1r = xr[a1] - xr[a3];
            const d1i = xi[a1] - xi[a3];
            // ±i·d1, by the sign.
            const jr = -sign * d1i;
            const ji = sign * d1r;
            yr[o0] = s0r + s1r;
            yi[o0] = s0i + s1i;
            let vr = d0r + jr;
            let vi = d0i + ji;
            yr[o0 + s] = vr * wr[1] - vi * wi[1];
            yi[o0 + s] = vr * wi[1] + vi * wr[1];
            vr = s0r - s1r;
            vi = s0i - s1i;
            yr[o0 + 2 * s] = vr * wr[2] - vi * wi[2];
            yi[o0 + 2 * s] = vr * wi[2] + vi * wr[2];
            vr = d0r - jr;
            vi = d0i - ji;
            yr[o0 + 3 * s] = vr * wr[3] - vi * wi[3];
            yi[o0 + 3 * s] = vr * wi[3] + vi * wr[3];
          } else if (r === 3) {
            const a1 = a0 + sm;
            const a2 = a1 + sm;
            const sr = xr[a1] + xr[a2];
            const si = xi[a1] + xi[a2];
            const dr = xr[a1] - xr[a2];
            const di = xi[a1] - xi[a2];
            const mr = xr[a0] - 0.5 * sr;
            const mi = xi[a0] - 0.5 * si;
            // ±i·(√3/2)·d.
            const jr = -sign * S3 * di;
            const ji = sign * S3 * dr;
            yr[o0] = xr[a0] + sr;
            yi[o0] = xi[a0] + si;
            let vr = mr + jr;
            let vi = mi + ji;
            yr[o0 + s] = vr * wr[1] - vi * wi[1];
            yi[o0 + s] = vr * wi[1] + vi * wr[1];
            vr = mr - jr;
            vi = mi - ji;
            yr[o0 + 2 * s] = vr * wr[2] - vi * wi[2];
            yi[o0 + 2 * s] = vr * wi[2] + vi * wr[2];
          } else if (r === 5) {
            const a1 = a0 + sm;
            const a2 = a1 + sm;
            const a3 = a2 + sm;
            const a4 = a3 + sm;
            const s1r = xr[a1] + xr[a4];
            const s1i = xi[a1] + xi[a4];
            const d1r = xr[a1] - xr[a4];
            const d1i = xi[a1] - xi[a4];
            const s2r = xr[a2] + xr[a3];
            const s2i = xi[a2] + xi[a3];
            const d2r = xr[a2] - xr[a3];
            const d2i = xi[a2] - xi[a3];
            const m1r = xr[a0] + C5a * s1r + C5b * s2r;
            const m1i = xi[a0] + C5a * s1i + C5b * s2i;
            const m2r = xr[a0] + C5b * s1r + C5a * s2r;
            const m2i = xi[a0] + C5b * s1i + C5a * s2i;
            // i·sign·(S5a d1 + S5b d2) and i·sign·(S5b d1 − S5a d2).
            const n1r = -sign * (S5a * d1i + S5b * d2i);
            const n1i = sign * (S5a * d1r + S5b * d2r);
            const n2r = -sign * (S5b * d1i - S5a * d2i);
            const n2i = sign * (S5b * d1r - S5a * d2r);
            yr[o0] = xr[a0] + s1r + s2r;
            yi[o0] = xi[a0] + s1i + s2i;
            let vr = m1r + n1r;
            let vi = m1i + n1i;
            yr[o0 + s] = vr * wr[1] - vi * wi[1];
            yi[o0 + s] = vr * wi[1] + vi * wr[1];
            vr = m2r + n2r;
            vi = m2i + n2i;
            yr[o0 + 2 * s] = vr * wr[2] - vi * wi[2];
            yi[o0 + 2 * s] = vr * wi[2] + vi * wr[2];
            vr = m2r - n2r;
            vi = m2i - n2i;
            yr[o0 + 3 * s] = vr * wr[3] - vi * wi[3];
            yi[o0 + 3 * s] = vr * wi[3] + vi * wr[3];
            vr = m1r - n1r;
            vi = m1i - n1i;
            yr[o0 + 4 * s] = vr * wr[4] - vi * wi[4];
            yi[o0 + 4 * s] = vr * wi[4] + vi * wr[4];
          } else {
            // Any other prime: its own small sum.
            for (let j = 0; j < r; j++) {
              gr[j] = xr[a0 + j * sm];
              gi[j] = xi[a0 + j * sm];
            }
            const big = n / r;
            for (let t = 0; t < r; t++) {
              let vr = 0;
              let vi = 0;
              for (let j = 0; j < r; j++) {
                const k = ((j * t) % r) * big;
                const c = cos[k];
                const d = sign * sin[k];
                vr += gr[j] * c - gi[j] * d;
                vi += gr[j] * d + gi[j] * c;
              }
              yr[o0 + t * s] = vr * wr[t] - vi * wi[t];
              yi[o0 + t * s] = vr * wi[t] + vi * wr[t];
            }
          }
        }
      }
      [xr, yr] = [yr, xr];
      [xi, yi] = [yi, xi];
      s *= r;
      len = m;
    }
    if (xr !== re) {
      re.set(xr);
      im.set(xi);
    }
  }
}

export type Reflect = "odd" | "even";

/**
 * One wall axis's modes, as in stiff.ts's dense `axis`: the points the
 * transform moves (held edges are not among them) and u_xx's eigenvalue on
 * each mode.
 */
export class Trig {
  readonly first: number;
  readonly count: number;
  readonly mu: Float64Array;
  private readonly odd: boolean;
  /** Mode k sits at DFT index q·k + shift. */
  private readonly q: number;
  private readonly shift: number;
  private readonly L: number;
  private readonly fft: Fft;
  private readonly w: Float64Array;
  private readonly norm: Float64Array;
  private readonly re: Float64Array;
  private readonly im: Float64Array;

  /** One point: the transform is the identity. */
  private readonly single: boolean;

  constructor(points: number, d: number, [lo, hi]: [Reflect, Reflect]) {
    this.single = points === 1;
    const N = Math.max(1, points - 1);
    this.odd = lo === "odd";
    this.first = points === 1 ? 0 : this.odd ? 1 : 0;
    const last = points === 1 ? 0 : hi === "odd" ? N - 1 : N;
    this.count = last - this.first + 1;
    const quarter = points > 1 && lo !== hi;
    this.q = quarter ? 2 : 1;
    // θ_k = (k + s)π/N: s = ½ for quarter waves, 1 for sines, 0 cosines.
    this.shift = quarter ? 1 : this.odd ? 1 : 0;
    this.L = 2 * N * this.q;
    this.fft = new Fft(this.L);
    this.re = new Float64Array(this.L);
    this.im = new Float64Array(this.L);
    this.w = new Float64Array(this.count);
    this.norm = new Float64Array(this.count);
    this.mu = new Float64Array(this.count);
    for (let r = 0; r < this.count; r++) {
      const i = this.first + r;
      this.w[r] = points > 1 && (i === 0 || i === N) ? 0.5 : 1;
    }
    for (let k = 0; k < this.count; k++) {
      const theta = (Math.PI * this.index(k)) / (N * this.q);
      this.mu[k] = points === 1 ? 0 : (-4 * Math.sin(theta / 2) ** 2) / (d * d);
      let s = 0;
      for (let r = 0; r < this.count; r++) {
        const i = this.first + r;
        const v = this.odd ? Math.sin(theta * i) : Math.cos(theta * i);
        s += this.w[r] * v * v;
      }
      this.norm[k] = points === 1 ? 1 : s;
    }
  }

  private index(k: number) {
    return this.q * k + this.shift;
  }

  /**
   * Two lines at once (b may be absent), each `count` long, in place.
   * `toModes` reads the free grid values and writes mode amplitudes;
   * otherwise the reverse.
   */
  pair(toModes: boolean, a: Float64Array, b?: Float64Array) {
    const { re, im, count, first, L, odd } = this;
    if (this.single) return;
    re.fill(0);
    im.fill(0);
    for (let r = 0; r < count; r++) {
      const at = toModes ? first + r : this.index(r);
      const wr = toModes ? this.w[r] : 1;
      re[at] = wr * a[r];
      if (b) im[at] = wr * b[r];
    }
    this.fft.transform(re, im, 1);
    for (let r = 0; r < count; r++) {
      const j = toModes ? this.index(r) : first + r;
      const jb = (L - j) % L;
      // DFT(a)_j = (Z_j + conj Z_{L−j})/2, DFT(b)_j = (Z_j − conj Z_{L−j})/2i.
      const va = odd ? (im[j] - im[jb]) / 2 : (re[j] + re[jb]) / 2;
      const vb = odd ? -(re[j] - re[jb]) / 2 : (im[j] + im[jb]) / 2;
      const scale = toModes ? 1 / this.norm[r] : 1;
      a[r] = va * scale;
      if (b) b[r] = vb * scale;
    }
  }
}
