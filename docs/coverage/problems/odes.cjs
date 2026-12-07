/* eslint-disable @typescript-eslint/no-require-imports */
// ODEs: fifty distinct equation types, each with its initial (or boundary)
// data. The answer is checked by the equation's residual and the data, so
// no reference solution is needed; validate.cjs checks that each problem has
// a solution on its domain by integrating it numerically.
const L = String.raw;
const { sqrt, exp, log, sin, cos, tan, PI } = Math;
const ode = (residual, initial, domain, tol) => ({
  kind: "ode",
  residual,
  initial,
  ...(domain && { domain }),
  ...(tol && { tol }),
});

module.exports = [
  { id: "ode-01", case: "Riccati with constant coefficients y′ = y² − 1", rows: [L`y'=y^{2}-1`, L`y\left(0\right)=0`], check: ode((x, y, p) => p - (y * y - 1), [[0, 0]], [0.1, 1.5]) },
  { id: "ode-02", case: "Bernoulli n = 3: y′ + y = xy³", rows: [L`y'+y=xy^{3}`, L`y\left(0\right)=1`], check: ode((x, y, p) => p + y - x * y ** 3, [[0, 1]], [0.1, 1.2]) },
  { id: "ode-03", case: "exact equation M + Ny′ = 0", rows: [L`2xy+3+\left(x^{2}-1\right)y'=0`, L`y\left(0\right)=1`], check: ode((x, y, p) => 2 * x * y + 3 + (x * x - 1) * p, [[0, 1]], [0.1, 0.8]) },
  { id: "ode-04", case: "homogeneous (x² + y²)/(xy)", rows: [L`y'=\frac{x^{2}+y^{2}}{xy}`, L`y\left(1\right)=2`], check: ode((x, y, p) => p - (x * x + y * y) / (x * y), [[1, 2]], [1.1, 2]) },
  { id: "ode-05", case: "linear with a 1/x coefficient and trig forcing", rows: [L`y'+\frac{2}{x}y=\cos x`, L`y\left(\pi\right)=0`], check: ode((x, y, p) => p + (2 / x) * y - cos(x), [[PI, 0]], [2, 4]) },
  { id: "ode-06", case: "separable with arctan on both sides", rows: [L`y'=\frac{1+y^{2}}{1+x^{2}}`, L`y\left(0\right)=1`], check: ode((x, y, p) => p - (1 + y * y) / (1 + x * x), [[0, 1]], [0.1, 0.8]) },
  { id: "ode-07", case: "logistic with harvesting", rows: [L`y'=y\left(1-y\right)-\frac{2}{9}`, L`y\left(0\right)=\frac{1}{2}`], check: ode((x, y, p) => p - (y * (1 - y) - 2 / 9), [[0, 0.5]], [0.1, 2]) },
  { id: "ode-08", case: "linear substitution u = x + y: y′ = sin(x+y)", rows: [L`y'=\sin\left(x+y\right)`, L`y\left(0\right)=0`], check: ode((x, y, p) => p - sin(x + y), [[0, 0]], [0.1, 0.9]) },
  { id: "ode-09", case: "homogeneous with tan(y/x)", rows: [L`y'=\frac{y}{x}+\tan\left(\frac{y}{x}\right)`, L`y\left(\frac{1}{2}\right)=\frac{\pi}{12}`], check: ode((x, y, p) => p - (y / x + tan(y / x)), [[0.5, PI / 12]], [0.2, 0.9]) },
  { id: "ode-10", case: "second order, resonance with sin", rows: [L`y''+4y=\sin\left(2x\right)`, L`y\left(0\right)=0`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q + 4 * y - sin(2 * x), [[0, 0], [0, 0, 1]], [0.1, 3]) },
  { id: "ode-11", case: "variation of parameters eˣ/x, double root", rows: [L`y''-2y'+y=\frac{e^{x}}{x}`, L`y\left(1\right)=0`, L`y'\left(1\right)=0`], check: ode((x, y, p, q) => q - 2 * p + y - exp(x) / x, [[1, 0], [1, 0, 1]], [1.1, 2.5]) },
  { id: "ode-12", case: "Euler–Cauchy, repeated root", rows: [L`x^{2}y''+3xy'+y=0`, L`y\left(1\right)=1`, L`y'\left(1\right)=0`], check: ode((x, y, p, q) => x * x * q + 3 * x * p + y, [[1, 1], [1, 0, 1]], [1.1, 3]) },
  { id: "ode-13", case: "Euler–Cauchy, complex roots", rows: [L`x^{2}y''+xy'+4y=0`, L`y\left(1\right)=0`, L`y'\left(1\right)=2`], check: ode((x, y, p, q) => x * x * q + x * p + 4 * y, [[1, 0], [1, 2, 1]], [1.1, 3]) },
  { id: "ode-14", case: "variation of parameters sec x", rows: [L`y''+y=\sec x`, L`y\left(0\right)=0`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q + y - 1 / cos(x), [[0, 0], [0, 0, 1]], [0.1, 1.3]) },
  { id: "ode-15", case: "autonomous second order y″ = (y′)²", rows: [L`y''=\left(y'\right)^{2}`, L`y\left(0\right)=0`, L`y'\left(0\right)=1`], check: ode((x, y, p, q) => q - p * p, [[0, 0], [0, 1, 1]], [0.1, 0.8]) },
  { id: "ode-16", case: "scale-invariant yy″ = (y′)²", rows: [L`yy''=\left(y'\right)^{2}`, L`y\left(0\right)=1`, L`y'\left(0\right)=2`], check: ode((x, y, p, q) => y * q - p * p, [[0, 1], [0, 2, 1]], [0.1, 1]) },
  { id: "ode-17", case: "undetermined coefficients, polynomial forcing with a zero root", rows: [L`y''+y'=x^{2}`, L`y\left(0\right)=0`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q + p - x * x, [[0, 0], [0, 0, 1]], [0.1, 2]) },
  { id: "ode-18", case: "resonant exponential forcing", rows: [L`y''-3y'+2y=e^{2x}`, L`y\left(0\right)=0`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q - 3 * p + 2 * y - exp(2 * x), [[0, 0], [0, 0, 1]], [0.1, 1.5]) },
  { id: "ode-19", case: "damped resonance e^{−x}cos 2x", rows: [L`y''+2y'+5y=e^{-x}\cos\left(2x\right)`, L`y\left(0\right)=1`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q + 2 * p + 5 * y - exp(-x) * cos(2 * x), [[0, 1], [0, 0, 1]], [0.1, 2]) },
  { id: "ode-20", case: "Legendre equation, ℓ = 2", rows: [L`\left(1-x^{2}\right)y''-2xy'+6y=0`, L`y\left(0\right)=-\frac{1}{2}`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => (1 - x * x) * q - 2 * x * p + 6 * y, [[0, -0.5], [0, 0, 1]], [0.1, 0.8]) },
  { id: "ode-21", case: "Hermite equation, n = 3", rows: [L`y''-2xy'+6y=0`, L`y\left(0\right)=0`, L`y'\left(0\right)=-12`], check: ode((x, y, p, q) => q - 2 * x * p + 6 * y, [[0, 0], [0, -12, 1]], [0.1, 1.5]) },
  { id: "ode-22", case: "Bessel equation of order ½", rows: [L`x^{2}y''+xy'+\left(x^{2}-\frac{1}{4}\right)y=0`, L`y\left(1\right)=\sin1`, L`y'\left(1\right)=\cos1-\frac{\sin1}{2}`], check: ode((x, y, p, q) => x * x * q + x * p + (x * x - 0.25) * y, [[1, sin(1)], [1, cos(1) - sin(1) / 2, 1]], [1.1, 3]) },
  { id: "ode-23", case: "Laguerre equation, n = 2", rows: [L`xy''+\left(1-x\right)y'+2y=0`, L`y\left(1\right)=-\frac{1}{2}`, L`y'\left(1\right)=-1`], check: ode((x, y, p, q) => x * q + (1 - x) * p + 2 * y, [[1, -0.5], [1, -1, 1]], [1.1, 3]) },
  { id: "ode-24", case: "Chebyshev equation, n = 3", rows: [L`\left(1-x^{2}\right)y''-xy'+9y=0`, L`y\left(0\right)=0`, L`y'\left(0\right)=-3`], check: ode((x, y, p, q) => (1 - x * x) * q - x * p + 9 * y, [[0, 0], [0, -3, 1]], [0.1, 0.8]) },
  { id: "ode-25", case: "nonlinear autonomous y″ = 2y³", rows: [L`y''=2y^{3}`, L`y\left(0\right)=1`, L`y'\left(0\right)=1`], check: ode((x, y, p, q) => q - 2 * y ** 3, [[0, 1], [0, 1, 1]], [0.1, 0.8]) },
  { id: "ode-26", case: "linear in x as a function of y", rows: [L`y'=\frac{y}{x+y^{2}}`, L`y\left(0\right)=1`], check: ode((x, y, p) => p - y / (x + y * y), [[0, 1]], [0.1, 2]) },
  { id: "ode-27", case: "Riccati with a known rational particular solution", rows: [L`y'=-y^{2}+\frac{2}{x^{2}}`, L`y\left(1\right)=1`], check: ode((x, y, p) => p + y * y - 2 / (x * x), [[1, 1]], [1.1, 3]) },
  { id: "ode-28", case: "linear with piecewise forcing", rows: [L`y'+y=\left\{x<1:1,0\right\}`, L`y\left(0\right)=0`], check: ode((x, y, p) => p + y - (x < 1 ? 1 : 0), [[0, 0]], [0.1, 2.5], 3e-3) },
  { id: "ode-29", case: "Bernoulli n = ½", rows: [L`y'-y=x\sqrt{y}`, L`y\left(0\right)=1`], check: ode((x, y, p) => p - y - x * sqrt(y), [[0, 1]], [0.1, 1.5]) },
  { id: "ode-30", case: "integrating factor μ(x) for a non-exact equation", rows: [L`3xy+y^{2}+\left(x^{2}+xy\right)y'=0`, L`y\left(1\right)=1`], check: ode((x, y, p) => 3 * x * y + y * y + (x * x + x * y) * p, [[1, 1]], [1.1, 2]) },
  { id: "ode-31", case: "shifted homogeneous (x+y+1)/(x−y+3)", rows: [L`y'=\frac{x+y+1}{x-y+3}`, L`y\left(0\right)=0`], check: ode((x, y, p) => p - (x + y + 1) / (x - y + 3), [[0, 0]], [0.1, 1]) },
  { id: "ode-32", case: "resonant polynomial-exponential forcing xeˣ", rows: [L`y''-y=xe^{x}`, L`y\left(0\right)=0`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q - y - x * exp(x), [[0, 0], [0, 0, 1]], [0.1, 1.5]) },
  { id: "ode-33", case: "double resonance x sin x", rows: [L`y''+y=x\sin x`, L`y\left(0\right)=0`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q + y - x * sin(x), [[0, 0], [0, 0, 1]], [0.1, 3]) },
  { id: "ode-34", case: "trig-power forcing resonant at 3: cos³x", rows: [L`y''+9y=\left(\cos x\right)^{3}`, L`y\left(0\right)=0`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q + 9 * y - cos(x) ** 3, [[0, 0], [0, 0, 1]], [0.1, 3]) },
  { id: "ode-35", case: "missing y: reduce the order", rows: [L`y''-\frac{y'}{x}=x^{2}`, L`y\left(1\right)=0`, L`y'\left(1\right)=0`], check: ode((x, y, p, q) => q - p / x - x * x, [[1, 0], [1, 0, 1]], [1.1, 2.5]) },
  { id: "ode-36", case: "curvature equation (a circle)", rows: [L`y''=\left(1+\left(y'\right)^{2}\right)^{\frac{3}{2}}`, L`y\left(0\right)=0`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q - (1 + p * p) ** 1.5, [[0, 0], [0, 0, 1]], [0.1, 0.8]) },
  { id: "ode-37", case: "variation of parameters with a log term", rows: [L`y''+4y'+4y=\frac{e^{-2x}}{x^{2}}`, L`y\left(1\right)=0`, L`y'\left(1\right)=0`], check: ode((x, y, p, q) => q + 4 * p + 4 * y - exp(-2 * x) / (x * x), [[1, 0], [1, 0, 1]], [1.1, 2]) },
  { id: "ode-38", case: "Bernoulli with variable coefficients xy′ + y = x³y²", rows: [L`xy'+y=x^{3}y^{2}`, L`y\left(1\right)=1`], check: ode((x, y, p) => x * p + y - x ** 3 * y * y, [[1, 1]], [1.05, 1.35]) },
  { id: "ode-39", case: "cubic autonomous y′ = y − y³", rows: [L`y'=y-y^{3}`, L`y\left(0\right)=\frac{1}{2}`], check: ode((x, y, p) => p - (y - y ** 3), [[0, 0.5]], [0.1, 3]) },
  { id: "ode-40", case: "linear with cot coefficient", rows: [L`y'+y\cot x=2\cos x`, L`y\left(\frac{\pi}{2}\right)=2`], check: ode((x, y, p) => p + y / tan(x) - 2 * cos(x), [[PI / 2, 2]], [0.3, 2.7]) },
  { id: "ode-41", case: "homogeneous Riccati (y² + 2xy)/x²", rows: [L`y'=\frac{y^{2}+2xy}{x^{2}}`, L`y\left(1\right)=1`], check: ode((x, y, p) => p - (y * y + 2 * x * y) / (x * x), [[1, 1]], [0.3, 1.8]) },
  { id: "ode-42", case: "oscillator with a slider frequency", rows: [L`k=3`, L`y''=-k^{2}y`, L`y\left(0\right)=1`, L`y'\left(0\right)=0`], target: 1, check: ode((x, y, p, q) => q + 9 * y, [[0, 1], [0, 0, 1]], [0.1, 2]) },
  { id: "ode-43", case: "constant coefficients, data away from 0", rows: [L`y''+y'-6y=0`, L`y\left(1\right)=1`, L`y'\left(1\right)=0`], check: ode((x, y, p, q) => q + p - 6 * y, [[1, 1], [1, 0, 1]], [0.5, 1.5]) },
  { id: "ode-44", case: "boundary value problem y(0), y(π/2)", rows: [L`y''+y=0`, L`y\left(0\right)=0`, L`y\left(\frac{\pi}{2}\right)=1`], check: ode((x, y, p, q) => q + y, [[0, 0], [PI / 2, 1]], [0.1, 1.5]) },
  { id: "ode-45", case: "second order with piecewise forcing", rows: [L`y''+y=\left\{x<\pi:1,0\right\}`, L`y\left(0\right)=0`, L`y'\left(0\right)=0`], check: ode((x, y, p, q) => q + y - (x < PI ? 1 : 0), [[0, 0], [0, 0, 1]], [0.1, 6], 3e-3) },
  { id: "ode-46", case: "Gompertz-type y′ = y ln y", rows: [L`y'=y\ln y`, L`y\left(0\right)=e`], check: ode((x, y, p) => p - y * log(y), [[0, Math.E]], [0.1, 1]) },
  { id: "ode-47", case: "homogeneous x/y + y/x", rows: [L`y'=\frac{x}{y}+\frac{y}{x}`, L`y\left(1\right)=1`], check: ode((x, y, p) => p - (x / y + y / x), [[1, 1]], [1.1, 2]) },
  { id: "ode-48", case: "nonhomogeneous Euler–Cauchy", rows: [L`y''-\frac{2}{x}y'+\frac{2}{x^{2}}y=x`, L`y\left(1\right)=0`, L`y'\left(1\right)=0`], check: ode((x, y, p, q) => q - (2 / x) * p + (2 / (x * x)) * y - x, [[1, 0], [1, 0, 1]], [1.1, 3]) },
  { id: "ode-49", case: "homogeneous with a log: (y/x)ln(y/x)", rows: [L`y'=\frac{y}{x}\ln\left(\frac{y}{x}\right)`, L`y\left(1\right)=1`], check: ode((x, y, p) => p - (y / x) * log(y / x), [[1, 1]], [1.1, 3]) },
  { id: "ode-50", case: "Clairaut-free implicit: (y′)² = 4y, nonnegative branch", rows: [L`\left(y'\right)^{2}=4y`, L`y\left(1\right)=1`], check: ode((x, y, p) => p * p - 4 * y, [[1, 1]], [1.1, 3]) },
];

