/* eslint-disable @typescript-eslint/no-require-imports */
// Series: fifty distinct kinds of sum: numeric series with closed values,
// power series as functions, Fourier series, and finite sums in closed form.
// `term` (n ↦ aₙ) and `from` let validate.cjs sum them.
const L = String.raw;
const { sqrt, exp, log, sin, cos, atan, PI, E } = Math;
const value = (v, tol) => ({ kind: "const", value: v, ...(tol && { tol }) });
const fn = (ref, domain) => ({ kind: "fn", ref, ...(domain && { domain: [domain] }) });
const ints = (ref, points) => ({ kind: "fn", vars: ["n"], ref, points: points.map((n) => [n]) });
const sum = (from, body) => L`\sum_{n=${from}}^{\infty}${body}`;
const fact = (n) => { let f = 1; for (let k = 2; k <= n && f < Infinity; k++) f *= k; return f; };
const binom = (n, k) => fact(n) / (fact(k) * fact(n - k));

module.exports = [
  { id: "ser-01", case: "Basel problem ζ(2)", rows: [sum(1, L`\frac{1}{n^{2}}`)], term: (n) => 1 / n ** 2, from: 1, check: value(PI ** 2 / 6) },
  { id: "ser-02", case: "alternating harmonic", rows: [sum(1, L`\frac{\left(-1\right)^{n+1}}{n}`)], term: (n) => (-1) ** (n + 1) / n, from: 1, check: value(log(2)) },
  { id: "ser-03", case: "telescoping 1/(n(n+1))", rows: [sum(1, L`\frac{1}{n\left(n+1\right)}`)], term: (n) => 1 / (n * (n + 1)), from: 1, check: value(1) },
  { id: "ser-04", case: "arithmetico-geometric n/2ⁿ", rows: [sum(1, L`\frac{n}{2^{n}}`)], term: (n) => n / 2 ** n, from: 1, check: value(2) },
  { id: "ser-05", case: "polynomial times geometric n²/2ⁿ", rows: [sum(1, L`\frac{n^{2}}{2^{n}}`)], term: (n) => n * n / 2 ** n, from: 1, check: value(6) },
  { id: "ser-06", case: "exponential series 1/n!", rows: [sum(0, L`\frac{1}{n!}`)], term: (n) => 1 / fact(n), from: 0, check: value(E) },
  { id: "ser-07", case: "Leibniz series for π/4", rows: [sum(0, L`\frac{\left(-1\right)^{n}}{2n+1}`)], term: (n) => (-1) ** n / (2 * n + 1), from: 0, check: value(PI / 4) },
  { id: "ser-08", case: "ζ(4)", rows: [sum(1, L`\frac{1}{n^{4}}`)], term: (n) => 1 / n ** 4, from: 1, check: value(PI ** 4 / 90) },
  { id: "ser-09", case: "1/(n²+1): coth by partial fractions in ℂ", rows: [sum(1, L`\frac{1}{n^{2}+1}`)], term: (n) => 1 / (n * n + 1), from: 1, check: value((PI / Math.tanh(PI) - 1) / 2) },
  { id: "ser-10", case: "telescoping 1/(4n²−1)", rows: [sum(1, L`\frac{1}{4n^{2}-1}`)], term: (n) => 1 / (4 * n * n - 1), from: 1, check: value(1 / 2) },
  { id: "ser-11", case: "log series at 1/2: 1/(n2ⁿ)", rows: [sum(1, L`\frac{1}{n2^{n}}`)], term: (n) => 1 / (n * 2 ** n), from: 1, check: value(log(2)) },
  { id: "ser-12", case: "power series of eˣ", rows: [sum(0, L`\frac{x^{n}}{n!}`)], check: fn((x) => exp(x)) },
  { id: "ser-13", case: "power series with even powers: cos x", rows: [sum(0, L`\frac{\left(-1\right)^{n}x^{2n}}{\left(2n\right)!}`)], check: fn((x) => cos(x)) },
  { id: "ser-14", case: "logarithmic power series xⁿ/n", rows: [sum(1, L`\frac{x^{n}}{n}`)], check: fn((x) => -log(1 - x), [-0.8, 0.8]) },
  { id: "ser-15", case: "differentiated geometric series nxⁿ", rows: [sum(1, L`nx^{n}`)], check: fn((x) => x / (1 - x) ** 2, [-0.8, 0.8]) },
  { id: "ser-16", case: "central binomial generating function", rows: [sum(0, L`\operatorname{nCr}\left(2n,n\right)x^{n}`)], check: fn((x) => 1 / sqrt(1 - 4 * x), [-0.2, 0.2]) },
  { id: "ser-17", case: "alternating ζ(2): η(2)", rows: [sum(1, L`\frac{\left(-1\right)^{n+1}}{n^{2}}`)], term: (n) => (-1) ** (n + 1) / n ** 2, from: 1, check: value(PI ** 2 / 12) },
  { id: "ser-18", case: "odd reciprocal squares", rows: [sum(1, L`\frac{1}{\left(2n-1\right)^{2}}`)], term: (n) => 1 / (2 * n - 1) ** 2, from: 1, check: value(PI ** 2 / 8) },
  { id: "ser-19", case: "Apéry's constant ζ(3)", rows: [sum(1, L`\frac{1}{n^{3}}`)], term: (n) => 1 / n ** 3, from: 1, check: value(1.2020569031595942) },
  { id: "ser-20", case: "Bessel value 1/(n!)² = I₀(2)", rows: [sum(0, L`\frac{1}{\left(n!\right)^{2}}`)], term: (n) => 1 / fact(n) ** 2, from: 0, check: value(2.2795853023360673) },
  { id: "ser-21", case: "Fourier value sin n/n", rows: [sum(1, L`\frac{\sin n}{n}`)], term: (n) => sin(n) / n, from: 1, check: value((PI - 1) / 2) },
  { id: "ser-22", case: "real part of a complex geometric series", rows: [sum(0, L`\frac{\cos n}{2^{n}}`)], term: (n) => cos(n) / 2 ** n, from: 0, check: value((1 - cos(1) / 2) / (1.25 - cos(1))) },
  { id: "ser-23", case: "telescoping with factorials n/(n+1)!", rows: [sum(1, L`\frac{n}{\left(n+1\right)!}`)], term: (n) => n / fact(n + 1), from: 1, check: value(1) },
  { id: "ser-24", case: "three-factor telescoping", rows: [sum(1, L`\frac{1}{n\left(n+1\right)\left(n+2\right)}`)], term: (n) => 1 / (n * (n + 1) * (n + 2)), from: 1, check: value(1 / 4) },
  { id: "ser-25", case: "alternating arithmetico-geometric", rows: [sum(1, L`\frac{\left(-1\right)^{n}n}{3^{n}}`)], term: (n) => ((-1) ** n * n) / 3 ** n, from: 1, check: value(-3 / 16) },
  { id: "ser-26", case: "reciprocal central binomials", rows: [sum(1, L`\frac{1}{\operatorname{nCr}\left(2n,n\right)}`)], term: (n) => (n > 80 ? 0 : 1 / binom(2 * n, n)), from: 1, check: value(1 / 3 + (2 * PI * sqrt(3)) / 27) },
  { id: "ser-27", case: "polynomial over factorial (n+1)²/n!", rows: [sum(0, L`\frac{\left(n+1\right)^{2}}{n!}`)], term: (n) => (n + 1) ** 2 / fact(n), from: 0, check: value(5 * E) },
  { id: "ser-28", case: "telescoping from 2: 1/(n²−1)", rows: [sum(2, L`\frac{1}{n^{2}-1}`)], term: (n) => 1 / (n * n - 1), from: 2, check: value(3 / 4) },
  { id: "ser-29", case: "telescoping arctangents", rows: [sum(1, L`\arctan\left(\frac{1}{2n^{2}}\right)`)], term: (n) => atan(1 / (2 * n * n)), from: 1, check: value(PI / 4) },
  { id: "ser-30", case: "log of a product (infinite product)", rows: [sum(2, L`\ln\left(1-\frac{1}{n^{2}}\right)`)], term: (n) => log(1 - 1 / (n * n)), from: 2, check: value(-log(2)) },
  { id: "ser-31", case: "telescoping 1/n² − 1/(n+1)²", rows: [sum(1, L`\frac{2n+1}{n^{2}\left(n+1\right)^{2}}`)], term: (n) => (2 * n + 1) / (n * n * (n + 1) ** 2), from: 1, check: value(1) },
  { id: "ser-32", case: "integrated geometric series xⁿ/(n+1)", rows: [sum(0, L`\frac{x^{n}}{n+1}`)], check: fn((x) => -log(1 - x) / x, [0.1, 0.8]) },
  { id: "ser-33", case: "arctan power series", rows: [sum(0, L`\frac{\left(-1\right)^{n}x^{2n+1}}{2n+1}`)], check: fn((x) => atan(x), [-0.8, 0.8]) },
  { id: "ser-34", case: "cubic over geometric n³/3ⁿ", rows: [sum(1, L`\frac{n^{3}}{3^{n}}`)], term: (n) => n ** 3 / 3 ** n, from: 1, check: value(33 / 8) },
  { id: "ser-35", case: "even factorials: cosh 1", rows: [sum(0, L`\frac{1}{\left(2n\right)!}`)], term: (n) => 1 / fact(2 * n), from: 0, check: value(Math.cosh(1)) },
  { id: "ser-36", case: "alternating log series at 1/3", rows: [sum(1, L`\frac{\left(-1\right)^{n+1}}{n3^{n}}`)], term: (n) => (-1) ** (n + 1) / (n * 3 ** n), from: 1, check: value(log(4 / 3)) },
  { id: "ser-37", case: "dilogarithm at 1/2", rows: [sum(1, L`\frac{1}{n^{2}2^{n}}`)], term: (n) => 1 / (n * n * 2 ** n), from: 1, check: value(PI ** 2 / 12 - log(2) ** 2 / 2) },
  { id: "ser-38", case: "multisection: every third term of eˣ", rows: [sum(0, L`\frac{x^{3n}}{\left(3n\right)!}`)], check: fn((x) => (exp(x) + 2 * exp(-x / 2) * cos((sqrt(3) * x) / 2)) / 3) },
  { id: "ser-39", case: "Fourier series cos(nx)/n² (a parabola)", rows: [sum(1, L`\frac{\cos\left(nx\right)}{n^{2}}`)], check: fn((x) => PI ** 2 / 6 - (PI * x) / 2 + (x * x) / 4, [0.3, 2.7]) },
  { id: "ser-40", case: "Fourier sawtooth sin(nx)/n", rows: [sum(1, L`\frac{\sin\left(nx\right)}{n}`)], check: fn((x) => (PI - x) / 2, [0.3, 2.7]) },
  { id: "ser-41", case: "alternating Fourier series: x/2", rows: [sum(1, L`\frac{\left(-1\right)^{n+1}\sin\left(nx\right)}{n}`)], check: fn((x) => x / 2, [-2.5, 2.5]) },
  { id: "ser-42", case: "digamma-type 1/(3n+1) alternating", rows: [sum(0, L`\frac{\left(-1\right)^{n}}{3n+1}`)], term: (n) => (-1) ** n / (3 * n + 1), from: 0, check: value(PI / (3 * sqrt(3)) + log(2) / 3) },
  { id: "ser-43", case: "ζ(6)", rows: [sum(1, L`\frac{1}{n^{6}}`)], term: (n) => 1 / n ** 6, from: 1, check: value(PI ** 6 / 945) },
  { id: "ser-44", case: "exponential decay ke^{−k}", rows: [sum(1, L`ne^{-n}`)], term: (n) => n * exp(-n), from: 1, check: value(exp(-1) / (1 - exp(-1)) ** 2) },
  { id: "ser-45", case: "finite power sum in closed form Σk³", rows: [L`\sum_{k=1}^{n}k^{3}`], check: ints((n) => ((n * (n + 1)) / 2) ** 2, [1, 2, 5, 9, 14]) },
  { id: "ser-46", case: "finite binomial identity Σ C(n,k)²", rows: [L`\sum_{k=0}^{n}\operatorname{nCr}\left(n,k\right)^{2}`], check: ints((n) => binom(2 * n, n), [1, 3, 6, 10]) },
  { id: "ser-47", case: "finite telescoping Σ 1/(k(k+1))", rows: [L`\sum_{k=1}^{n}\frac{1}{k\left(k+1\right)}`], check: ints((n) => n / (n + 1), [1, 4, 7, 20]) },
  { id: "ser-48", case: "finite geometric with a symbolic ratio", rows: [L`\sum_{k=0}^{n}r^{k}`], check: { kind: "fn", vars: ["n", "r"], ref: (n, r) => (r ** (n + 1) - 1) / (r - 1), points: [[3, 2], [5, 0.5], [7, 3]] } },
  { id: "ser-49", case: "partial fractions with a log: 1/(n(2n+1))", rows: [sum(1, L`\frac{1}{n\left(2n+1\right)}`)], term: (n) => 1 / (n * (2 * n + 1)), from: 1, check: value(2 - 2 * log(2)) },
  { id: "ser-50", case: "power series nxⁿ/n! = xeˣ", rows: [sum(0, L`\frac{nx^{n}}{n!}`)], check: fn((x) => x * exp(x)) },
];
