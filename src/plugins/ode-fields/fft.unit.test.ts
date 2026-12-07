import { Fft, Trig, type Reflect } from "./fft";

/** A repeatable pseudo-random vector. */
function noise(n: number, seed: number) {
  let s = seed;
  return Float64Array.from({ length: n }, () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647 - 0.5;
  });
}

describe("Fft", () => {
  test.each([1, 2, 3, 4, 5, 7, 8, 12, 30, 49, 61, 80, 120, 240, 241, 480])(
    "matches the direct sum at length %i, both signs",
    (n) => {
      const xr = noise(n, 7);
      const xi = noise(n, 11);
      for (const sign of [1, -1] as const) {
        const re = Float64Array.from(xr);
        const im = Float64Array.from(xi);
        new Fft(n).transform(re, im, sign);
        for (const k of new Set([0, 1 % n, Math.floor(n / 2), n - 1])) {
          let sr = 0;
          let si = 0;
          for (let j = 0; j < n; j++) {
            const a = (sign * 2 * Math.PI * j * k) / n;
            sr += xr[j] * Math.cos(a) - xi[j] * Math.sin(a);
            si += xr[j] * Math.sin(a) + xi[j] * Math.cos(a);
          }
          expect(re[k]).toBeCloseTo(sr, 10);
          expect(im[k]).toBeCloseTo(si, 10);
        }
      }
    }
  );
});

describe("Trig", () => {
  const cases: [Reflect, Reflect][] = [
    ["even", "even"],
    ["odd", "odd"],
    ["odd", "even"],
    ["even", "odd"],
  ];
  test.each(cases)(
    "%s/%s: modes are sines or cosines, and invert",
    (lo, hi) => {
      for (const points of [2, 3, 41, 61]) {
        const T = new Trig(points, 0.1, [lo, hi]);
        const N = points - 1;
        const a = noise(T.count, 3);
        const b = noise(T.count, 5);
        // Back: each mode is sin or cos((k + s)πi/N).
        const s = lo !== hi ? 0.5 : lo === "odd" ? 1 : 0;
        const ga = Float64Array.from(a);
        const gb = Float64Array.from(b);
        T.pair(false, ga, gb);
        for (let r = 0; r < T.count; r++) {
          const i = T.first + r;
          let va = 0;
          let vb = 0;
          for (let k = 0; k < T.count; k++) {
            const th = ((k + s) * Math.PI * i) / N;
            const f = lo === "odd" ? Math.sin(th) : Math.cos(th);
            va += a[k] * f;
            vb += b[k] * f;
          }
          expect(ga[r]).toBeCloseTo(va, 10);
          expect(gb[r]).toBeCloseTo(vb, 10);
        }
        // Forward undoes back, one line alone too.
        T.pair(true, ga, gb);
        const one = Float64Array.from(a);
        T.pair(false, one);
        T.pair(true, one);
        for (let k = 0; k < T.count; k++) {
          expect(ga[k]).toBeCloseTo(a[k], 10);
          expect(gb[k]).toBeCloseTo(b[k], 10);
          expect(one[k]).toBeCloseTo(a[k], 10);
        }
      }
    }
  );
});
