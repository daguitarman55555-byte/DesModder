/* eslint-disable @typescript-eslint/no-require-imports */
// Integrals: fifty distinct methods or families, each the general case of a
// textbook kind. Indefinite ones are checked by F′ = f; definite ones by
// value (validated by quadrature in validate.cjs).
const L = String.raw;
const { sqrt, exp, log, sin, cos, tan, atan, PI } = Math;
const sec = (x) => 1 / cos(x);
const anti = (f, domain) => ({ kind: "anti", f, ...(domain && { domain }) });
const value = (v, tol) => ({ kind: "const", value: v, ...(tol && { tol }) });

module.exports = [
  { id: "int-01", case: "substitution then parts: x³e^{x²}", rows: [L`\int x^{3}e^{x^{2}}dx`], check: anti((x) => x ** 3 * exp(x * x), [0.2, 1.5]) },
  { id: "int-02", case: "cyclic parts: e^{ax}sin(bx)", rows: [L`\int e^{2x}\sin\left(3x\right)dx`], check: anti((x) => exp(2 * x) * sin(3 * x)) },
  { id: "int-03", case: "odd power of secant by reduction", rows: [L`\int\left(\sec x\right)^{3}dx`], check: anti((x) => sec(x) ** 3, [-1.2, 1.2]) },
  { id: "int-04", case: "quartic denominator x⁴+1 (real quadratic factors)", rows: [L`\int\frac{1}{x^{4}+1}dx`], check: anti((x) => 1 / (x ** 4 + 1)) },
  { id: "int-05", case: "√tan x (Euler substitution to a quartic)", rows: [L`\int\sqrt{\tan x}dx`], check: anti((x) => sqrt(tan(x)), [0.2, 1.3]) },
  { id: "int-06", case: "rational in eˣ", rows: [L`\int\frac{1}{1+e^{x}}dx`], check: anti((x) => 1 / (1 + exp(x))) },
  { id: "int-07", case: "linear over irreducible quadratic, completing the square", rows: [L`\int\frac{x}{x^{2}+2x+5}dx`], check: anti((x) => x / (x * x + 2 * x + 5)) },
  { id: "int-08", case: "partial fractions with a repeated linear factor", rows: [L`\int\frac{2x+3}{\left(x-1\right)\left(x+2\right)^{2}}dx`], check: anti((x) => (2 * x + 3) / ((x - 1) * (x + 2) ** 2), [1.3, 2.7]) },
  { id: "int-09", case: "parts with an inverse trig factor: x·arctan x", rows: [L`\int x\arctan\left(x\right)dx`], check: anti((x) => x * atan(x)) },
  { id: "int-10", case: "parts on a log of a polynomial: ln(x²+1)", rows: [L`\int\ln\left(x^{2}+1\right)dx`], check: anti((x) => log(x * x + 1)) },
  { id: "int-11", case: "arcsec form 1/(x√(x²−1))", rows: [L`\int\frac{1}{x\sqrt{x^{2}-1}}dx`], check: anti((x) => 1 / (x * sqrt(x * x - 1)), [1.2, 2.7]) },
  { id: "int-12", case: "circle area: trig substitution √(a²−x²)", rows: [L`\int\sqrt{4-x^{2}}dx`], check: anti((x) => sqrt(4 - x * x), [-1.5, 1.5]) },
  { id: "int-13", case: "Weierstrass substitution 1/(a+b cos x)", rows: [L`\int\frac{1}{5+4\cos x}dx`], check: anti((x) => 1 / (5 + 4 * cos(x)), [-2, 2]) },
  { id: "int-14", case: "u-substitution under a root: x²√(x³+1)", rows: [L`\int x^{2}\sqrt{x^{3}+1}dx`], check: anti((x) => x * x * sqrt(x ** 3 + 1)) },
  { id: "int-15", case: "even powers of sine and cosine together", rows: [L`\int\left(\sin x\right)^{4}\cos^{2}\left(x\right)dx`], check: anti((x) => sin(x) ** 4 * cos(x) ** 2) },
  { id: "int-16", case: "1/(sin x cos x): log of tangent", rows: [L`\int\frac{1}{\sin\left(x\right)\cos\left(x\right)}dx`], check: anti((x) => 1 / (sin(x) * cos(x)), [0.2, 1.3]) },
  { id: "int-17", case: "the (f + f′)eˣ pattern: xeˣ/(x+1)²", rows: [L`\int\frac{xe^{x}}{\left(x+1\right)^{2}}dx`], check: anti((x) => (x * exp(x)) / (x + 1) ** 2) },
  { id: "int-18", case: "half-integer power of a quadratic: (1+x²)^{−3/2}", rows: [L`\int\left(1+x^{2}\right)^{-\frac{3}{2}}dx`], check: anti((x) => (1 + x * x) ** -1.5) },
  { id: "int-19", case: "inverse function by parts: arcsin x", rows: [L`\int\arcsin\left(x\right)dx`], check: anti((x) => Math.asin(x), [-0.8, 0.8]) },
  { id: "int-20", case: "power times log: x⁵ln x", rows: [L`\int x^{5}\ln x\,dx`], check: anti((x) => x ** 5 * log(x)) },
  { id: "int-21", case: "parts with a hyperbolic factor: x sinh x", rows: [L`\int x\sinh\left(x\right)dx`], check: anti((x) => x * Math.sinh(x)) },
  { id: "int-22", case: "sum of cubes denominator 1/(x³+1)", rows: [L`\int\frac{1}{x^{3}+1}dx`], check: anti((x) => 1 / (x ** 3 + 1), [0, 2.7]) },
  { id: "int-23", case: "substitution of a root inside exp: e^{√x}", rows: [L`\int e^{\sqrt{x}}dx`], check: anti((x) => exp(sqrt(x))) },
  { id: "int-24", case: "odd power over a squared quadratic: x³/(x²+1)²", rows: [L`\int\frac{x^{3}}{\left(x^{2}+1\right)^{2}}dx`], check: anti((x) => x ** 3 / (x * x + 1) ** 2) },
  { id: "int-25", case: "tanⁿ secᵐ with odd n: tan³x sec x", rows: [L`\int\left(\tan x\right)^{3}\sec\left(x\right)dx`], check: anti((x) => tan(x) ** 3 * sec(x), [-1, 1]) },
  { id: "int-26", case: "1/√(quadratic): arsinh after completing the square", rows: [L`\int\frac{1}{\sqrt{x^{2}+6x+13}}dx`], check: anti((x) => 1 / sqrt(x * x + 6 * x + 13)) },
  { id: "int-27", case: "trig of a log: cos(ln x)", rows: [L`\int\cos\left(\ln x\right)dx`], check: anti((x) => cos(log(x))) },
  { id: "int-28", case: "repeated parts: (ln x)²", rows: [L`\int\ln\left(x\right)^{2}dx`], check: anti((x) => log(x) ** 2) },
  { id: "int-29", case: "substitution to arcsin: x/√(1−x⁴)", rows: [L`\int\frac{x}{\sqrt{1-x^{4}}}dx`], check: anti((x) => x / sqrt(1 - x ** 4), [-0.8, 0.8]) },
  { id: "int-30", case: "partial fractions mixing x² and x²+1", rows: [L`\int\frac{1}{x^{2}\left(x^{2}+1\right)}dx`], check: anti((x) => 1 / (x * x * (x * x + 1))) },
  { id: "int-31", case: "Gamma function at an integer: ∫₀^∞ x³e^{−x}", rows: [L`\int_{0}^{\infty}x^{3}e^{-x}dx`], check: value(6) },
  { id: "int-32", case: "Gaussian half-line", rows: [L`\int_{0}^{\infty}e^{-x^{2}}dx`], check: value(sqrt(PI) / 2) },
  { id: "int-33", case: "Dirichlet integral sin x/x", oscillatory: true, rows: [L`\int_{0}^{\infty}\frac{\sin x}{x}dx`], check: value(PI / 2) },
  { id: "int-34", case: "log over 1−x: −ζ(2)", rows: [L`\int_{0}^{1}\frac{\ln x}{1-x}dx`], check: value(-(PI ** 2) / 6) },
  { id: "int-35", case: "log of sine over a quarter period", rows: [L`\int_{0}^{\frac{\pi}{2}}\ln\left(\sin x\right)dx`], check: value((-PI / 2) * log(2)) },
  { id: "int-36", case: "rational on the half-line 1/(1+x⁴)", rows: [L`\int_{0}^{\infty}\frac{1}{1+x^{4}}dx`], check: value(PI / (2 * sqrt(2))) },
  { id: "int-37", case: "whole line, shifted quadratic", rows: [L`\int_{-\infty}^{\infty}\frac{1}{x^{2}+2x+2}dx`], check: value(PI) },
  { id: "int-38", case: "improper at 0, √x ln x", rows: [L`\int_{0}^{1}\sqrt{x}\ln x\,dx`], check: value(-4 / 9) },
  { id: "int-39", case: "King's rule x ↦ π − x", rows: [L`\int_{0}^{\pi}\frac{x\sin x}{1+\cos^{2}x}dx`], check: value(PI ** 2 / 4) },
  { id: "int-40", case: "Bose integral x/(eˣ−1)", rows: [L`\int_{0}^{\infty}\frac{x}{e^{x}-1}dx`], check: value(PI ** 2 / 6) },
  { id: "int-41", case: "full period of 1/(a + b cos x)", rows: [L`\int_{0}^{2\pi}\frac{1}{2+\cos x}dx`], check: value((2 * PI) / sqrt(3)) },
  { id: "int-42", case: "Serret's integral ln(1+x)/(1+x²)", rows: [L`\int_{0}^{1}\frac{\ln\left(1+x\right)}{1+x^{2}}dx`], check: value((PI * log(2)) / 8) },
  { id: "int-43", case: "Laplace transform at a point: cos(2x)e^{−x}", rows: [L`\int_{0}^{\infty}\cos\left(2x\right)e^{-x}dx`], check: value(1 / 5) },
  { id: "int-44", case: "Gaussian moment x²e^{−x²}", rows: [L`\int_{0}^{\infty}x^{2}e^{-x^{2}}dx`], check: value(sqrt(PI) / 4) },
  { id: "int-45", case: "Beta-type (1−x²)^{3/2}", rows: [L`\int_{0}^{1}\left(1-x^{2}\right)^{\frac{3}{2}}dx`], check: value((3 * PI) / 16) },
  { id: "int-46", case: "Euler–Mascheroni: e^{−x}ln x", rows: [L`\int_{0}^{\infty}e^{-x}\ln x\,dx`], check: value(-0.5772156649015329) },
  { id: "int-47", case: "Wallis, odd power", rows: [L`\int_{0}^{\frac{\pi}{2}}\left(\sin x\right)^{7}dx`], check: value(16 / 35) },
  { id: "int-48", case: "Beta function x^{−1/2}/(1+x)", rows: [L`\int_{0}^{\infty}\frac{1}{\sqrt{x}\left(1+x\right)}dx`], check: value(PI) },
  { id: "int-49", case: "improper to infinity by parts: ln x/x²", rows: [L`\int_{1}^{\infty}\frac{\ln x}{x^{2}}dx`], check: value(1) },
  { id: "int-50", case: "polynomial division leaving arctan: 22/7 − π", rows: [L`\int_{0}^{1}\frac{x^{4}\left(1-x\right)^{4}}{1+x^{2}}dx`], check: value(22 / 7 - PI) },
];
