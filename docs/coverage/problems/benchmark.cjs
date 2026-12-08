/* eslint-disable @typescript-eslint/no-require-imports */
// The 40-case symbolic benchmark (Rafael's GPT session, 2026-12-07): problems
// built backwards from hard exact results and disguised by substitutions and
// identities, to teach the engine general methods rather than answers. The
// worked derivations and rules are in docs/coverage/benchmark/ (the source
// markdown and JSON, kept as given).
//
// Every shorthand of the source (h, q, L, z, T, t) is written out in x here,
// so a row is what a person would type. Where the source uses a function
// Desmos has no name for, the row says so in its case text:
//   A07: ₀F₁(;1;−t²/4) is typed as BesselJ(0, t), which it equals.
//   A09: ψ₁ (trigamma) and D04: Tricomi U, in textbook notation, unreadable
//        until those functions exist.
//   O08, O09: general solutions in the source; initial values added here.
//   O10: a coupled system; the harness has no check for systems yet.
//   P06: the wave speed c is a slider, c = 2.
//   P07–P09: polar problems written in x and y, their boundary circles as
//        u(cos θ, sin θ) = … rows, which the plugin does not read yet.
//
// Indefinite integrals are checked by F′ = f, ODEs by their residual and
// data, PDEs by their residual and by the known solution along one line;
// the ten constants were computed with mpmath from the closed forms, and
// D01, D02, D03, D05–D08, D10 also by direct quadrature of the integrand.
const L = String.raw;
const { sqrt, exp, log, sin, cos, atan, asinh, tanh, cosh, sinh, asin, PI } = Math;
const anti = (f, domain) => ({ kind: "anti", f, ...(domain && { domain }) });
const value = (v, tol) => ({ kind: "const", value: v, ...(tol && { tol }) });
const ode = (residual, initial, domain, tol) => ({
  kind: "ode",
  residual,
  initial,
  ...(domain && { domain }),
  ...(tol && { tol }),
});
const pde = (residual, data, exact, extra = {}) => ({
  kind: "pde",
  residual,
  data,
  exact,
  ...extra,
});
const at0 = (f) => L`u\left(x,0\right)=${f}`;
const ut0 = (f) => L`u_{t}\left(x,0\right)=${f}`;

// ---- numerics the checks need ---------------------------------------------------

/** W₀ by Halley's iteration, x > −1/e. */
function W0(x) {
  let w = x < 1 ? x : log(x) - log(log(x) + 1e-300 + 1);
  for (let i = 0; i < 60; i++) {
    const e = exp(w);
    const f = w * e - x;
    const next = w - f / (e * (w + 1) - ((w + 2) * f) / (2 * w + 2));
    if (Math.abs(next - w) < 1e-15 * (1 + Math.abs(w))) return next;
    w = next;
  }
  return w;
}

/** Jₙ(x) for a whole n by its series. */
function J(n, x) {
  let term = (x / 2) ** n;
  for (let k = 1; k <= n; k++) term /= k;
  let total = term;
  for (let k = 1; k < 200; k++) {
    term *= -(x * x) / 4 / (k * (k + n));
    total += term;
    if (Math.abs(term) < 1e-18 * Math.abs(total)) break;
  }
  return total;
}

/** Γ by Lanczos (g = 7). */
function gamma(z) {
  if (z < 0.5) return PI / (sin(PI * z) * gamma(1 - z));
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  z -= 1;
  let a = c[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (z + i);
  return sqrt(2 * PI) * t ** (z + 0.5) * exp(-t) * a;
}

/** ψ and ψ₁ by recurrence up past 10, then their asymptotic series. */
function digamma(z) {
  let s = 0;
  while (z < 10) s -= 1 / z++;
  const z2 = 1 / (z * z);
  return s + log(z) - 1 / (2 * z) - z2 * (1 / 12 - z2 * (1 / 120 - z2 * (1 / 252 - z2 / 240)));
}
function trigamma(z) {
  let s = 0;
  while (z < 10) s += 1 / (z * z++);
  const z2 = 1 / (z * z);
  return s + 1 / z + 1 / (2 * z * z) + (1 / (z * z * z)) * (1 / 6 - z2 * (1 / 30 - z2 * (1 / 42 - z2 / 30)));
}

/** erf by its Maclaurin series: |x| ≤ 4 is all the checks use. */
function erf(x) {
  let term = x;
  let total = x;
  for (let n = 1; n < 120; n++) {
    term *= (-x * x) / n;
    total += term / (2 * n + 1);
    if (Math.abs(term) < 1e-17) break;
  }
  return (2 / sqrt(PI)) * total;
}

const H = (x) => asinh(x) + atan(x);
const Hq = (x) => 1 / sqrt(1 + x * x) + 1 / (1 + x * x);
const polar = (x, y) => [Math.hypot(x, y), Math.atan2(y, x)];

// The rows' recurring pieces, written once.
const h = L`\left(\operatorname{arcsinh}\left(x\right)+\arctan\left(x\right)\right)`;
const q = L`\left(\frac{1}{\sqrt{1+x^{2}}}+\frac{1}{1+x^{2}}\right)`;
const W = L`W_{0}\left(x\right)`;
const lnE = L`\ln\left(\operatorname{erfc}\left(x\right)\right)`;
const a9 = L`\frac{2+\arctan\left(x\right)}{2}`;
const b9 = L`\frac{3+\arctan\left(x\right)}{2}`;
const tanSq = L`\tan\left(x\right)^{2}`;
const root1 = L`\sqrt{1+\tan\left(x\right)^{4}}`;

const problems = [
  // ---- A: indefinite integrals ------------------------------------------------------
  {
    id: "bm-A01",
    case: "A01 polylogarithm ladder under h = arsinh x + arctan x (Li₂, Li₃, Li₄)",
    rows: [L`\int${q}${h}^{2}\ln\left(1-\frac{e^{-\arctan\left(x\right)}}{x+\sqrt{1+x^{2}}}\right)dx`],
    check: anti((x) => Hq(x) * H(x) ** 2 * log(1 - exp(-atan(x)) / (x + sqrt(1 + x * x))), [0.3, 2]),
  },
  {
    id: "bm-A02",
    case: "A02 elliptic third kind Π(3/4; arctan ln x | 1/2) by rationalizing",
    rows: [L`\int\frac{\sqrt{1+\ln\left(x\right)^{2}}}{x\left(1+\frac{\ln\left(x\right)^{2}}{4}\right)\sqrt{1+\frac{\ln\left(x\right)^{2}}{2}}}dx`],
    check: anti((x) => { const l = log(x); return sqrt(1 + l * l) / (x * (1 + (l * l) / 4) * sqrt(1 + (l * l) / 2)); }, [0.3, 3]),
  },
  {
    id: "bm-A03",
    case: "A03 Lambert W, Gaussian reduction: erf(W₀(x)) and W₀e^{−W₀²}",
    rows: [L`\int\frac{${W}\ln\left(\frac{x}{${W}}\right)^{2}}{x\left(1+${W}\right)}e^{-\ln\left(\frac{x}{${W}}\right)^{2}}dx`],
    check: anti((x) => { const w = W0(x); const l = log(x / w); return ((w * l * l) / (x * (1 + w))) * exp(-l * l); }, [0.3, 3]),
  },
  {
    id: "bm-A04",
    case: "A04 Hermite reduction inside z = (x − 1/x)/2",
    rows: [L`\int\frac{1+x^{-2}}{2\left(1+\left(\frac{x-x^{-1}}{2}\right)^{2}\right)^{2}\left(4+\left(\frac{x-x^{-1}}{2}\right)^{2}\right)}dx`],
    check: anti((x) => { const z = (x - 1 / x) / 2; return (1 + x ** -2) / (2 * (1 + z * z) ** 2 * (4 + z * z)); }, [0.3, 3]),
  },
  {
    id: "bm-A05",
    case: "A05 binomial differential, ₂F₁(1/2, 1/3; 4/3; −T⁵) with T = x + √(1+x²)",
    rows: [L`\int\frac{\left(x+\sqrt{1+x^{2}}\right)^{\frac{5}{3}}}{\sqrt{1+x^{2}}\sqrt{1+\left(x+\sqrt{1+x^{2}}\right)^{5}}}dx`],
    check: anti((x) => { const T = x + sqrt(1 + x * x); return T ** (5 / 3) / (sqrt(1 + x * x) * sqrt(1 + T ** 5)); }, [-1, 1]),
  },
  {
    id: "bm-A06",
    case: "A06 shifted exponential integrals Ei(2t) − e^{−2}Ei(2t + 2), t = ln(1+x²)",
    rows: [L`\int\frac{2x\left(1+x^{2}\right)}{\ln\left(1+x^{2}\right)\left(1+\ln\left(1+x^{2}\right)\right)}dx`],
    check: anti((x) => { const t = log(1 + x * x); return (2 * x * (1 + x * x)) / (t * (1 + t)); }, [0.3, 2]),
  },
  {
    id: "bm-A07",
    case: "A07 Bessel product t²(J₀² + J₁²)/2, t = arctan eˣ (₀F₁ typed as J₀)",
    rows: [L`\int\frac{e^{x}\arctan\left(e^{x}\right)}{1+e^{2x}}\operatorname{BesselJ}\left(0,\arctan\left(e^{x}\right)\right)^{2}dx`],
    check: anti((x) => { const t = atan(exp(x)); return ((exp(x) * t) / (1 + exp(2 * x))) * J(0, t) ** 2; }, [-1, 1]),
  },
  {
    id: "bm-A08",
    case: "A08 inverse tangent integral, Im Li₂(it) with t = √ln(1+x)",
    rows: [L`\int\frac{\ln\left(\ln\left(1+x\right)\right)}{4\left(1+x\right)\sqrt{\ln\left(1+x\right)}\left(1+\ln\left(1+x\right)\right)}dx`],
    check: anti((x) => { const l = log(1 + x); return log(l) / (4 * (1 + x) * sqrt(l) * (1 + l)); }, [0.5, 3]),
  },
  {
    id: "bm-A09",
    case: "A09 Gamma duplication: Γ(t)ψ(t), t = 2 + arctan x (needs ψ₁)",
    rows: [
      L`\int\frac{2^{1+\arctan\left(x\right)}\Gamma\left(${a9}\right)\Gamma\left(${b9}\right)}{\sqrt{\pi}\left(1+x^{2}\right)}\left(\left(\ln\left(2\right)+\frac{\psi\left(${a9}\right)+\psi\left(${b9}\right)}{2}\right)^{2}+\frac{\psi_{1}\left(${a9}\right)+\psi_{1}\left(${b9}\right)}{4}\right)dx`,
    ],
    check: anti((x) => {
      const t = 2 + atan(x);
      const [a, b] = [t / 2, (t + 1) / 2];
      const A = log(2) + (digamma(a) + digamma(b)) / 2;
      const B = (trigamma(a) + trigamma(b)) / 4;
      return ((2 ** (t - 1) * gamma(a) * gamma(b)) / (sqrt(PI) * (1 + x * x))) * (A * A + B);
    }, [-1, 1]),
  },
  {
    id: "bm-A10",
    case: "A10 Fresnel S through arctan(sinh x) = arcsin(tanh x)",
    rows: [L`\int\operatorname{sech}\left(x\right)\arctan\left(\sinh\left(x\right)\right)^{2}\cos\left(\arcsin\left(\tanh\left(x\right)\right)^{2}\right)dx`],
    check: anti((x) => (1 / cosh(x)) * atan(sinh(x)) ** 2 * cos(asin(tanh(x)) ** 2), [-1.5, 1.5]),
  },

  // ---- D: definite integrals --------------------------------------------------------
  {
    id: "bm-D01",
    case: "D01 multiple zeta value: 8ζ(5) − (2π²/3)ζ(3)",
    rows: [L`\int_{0}^{\frac{\pi}{2}}\frac{16\tan\left(x\right)\sec\left(x\right)^{2}}{${root1}}\ln\left(${tanSq}+${root1}\right)^{2}\ln\left(\frac{2${tanSq}}{${tanSq}+${root1}}\right)^{2}dx`],
    check: value(0.38620463995777493786),
  },
  {
    id: "bm-D02",
    case: "D02 Lambert W and beta derivatives: Γ²(1/4)(π² + 16G)/(64√(2π))",
    rows: [L`\int_{0}^{\infty}\frac{\sqrt{2}${W}\ln\left(\frac{e^{2${W}}-1}{e^{2${W}}+1}\right)^{2}}{8x\left(1+${W}\right)\sqrt{\sinh\left(2${W}\right)}}dx`],
    check: value(2.0095657146467456633),
  },
  {
    id: "bm-D03",
    case: "D03 polylogarithm at one half: 2Li₄(1/2) + (7/4)ζ(3)ln 2 − …",
    rows: [L`\int_{0}^{\infty}${q}\left(1+\tanh${h}\right)\left(\ln\left(2\cosh${h}\right)+${h}\right)^{2}\left(\ln\left(2\cosh${h}\right)-${h}\right)dx`],
    check: value(2.0594329601312685482),
  },
  {
    id: "bm-D04",
    case: "D04 Tricomi U and Bessel K₀ Mellin: (π²/4)((γ + 3ln 2)² + π²/3) (needs U)",
    rows: [L`\int_{-\infty}^{\infty}\pi\cosh\left(x\right)\sinh\left(x\right)^{2}e^{\sinh\left(x\right)-2e^{\sinh\left(x\right)}}U\left(\frac{1}{2},1,2e^{\sinh\left(x\right)}\right)^{2}dx`],
    check: value(25.531915624634779831),
  },
  {
    id: "bm-D05",
    case: "D05 Binet's formula: ½ln(Γ(1/3)/Γ(2/3)) + (1/12)ln(2/9) − 1/6",
    rows: [L`\int_{0}^{\infty}\frac{e^{-x^{2}}}{\pi^{\frac{3}{2}}\operatorname{erf}\left(x\right)}\arcsin\left(\frac{-6\pi${lnE}}{\sqrt{\left(4\pi^{2}+9${lnE}^{2}\right)\left(16\pi^{2}+9${lnE}^{2}\right)}}\right)dx`],
    check: value(0.049128736158765577475),
  },
  {
    id: "bm-D06",
    case: "D06 logarithmic Frullani: (ln²2 − ln²3)/2 − γ ln(3/2)",
    rows: [L`\int_{0}^{\infty}\frac{2x\left(\left(1+x^{2}\right)^{-3}-\left(1+x^{2}\right)^{-4}\right)\ln\left(\ln\left(1+x^{2}\right)\right)}{\ln\left(1+x^{2}\right)}dx`],
    check: value(-0.59728878541821628294),
  },
  {
    id: "bm-D07",
    case: "D07 Dirichlet beta: ∫ arsinh⁴x/(2(1+x²)) = 5π⁵/64",
    rows: [L`\int_{0}^{\infty}\frac{\ln\left(x+\sqrt{1+x^{2}}\right)^{4}}{2\left(1+x^{2}\right)}dx`],
    check: value(23.907787873850113536),
  },
  {
    id: "bm-D08",
    case: "D08 Gaussian log moments: (√π/8)((γ + 2ln 2)² + π²/2)",
    rows: [L`\int_{0}^{\infty}\frac{e^{x+1-e^{x}}\ln\left(e^{x}-1\right)^{2}}{8\sqrt{e^{x}-1}}dx`],
    check: value(1.9475221803007815976),
  },
  {
    id: "bm-D09",
    case: "D09 coupled double integral: −ζ(5)",
    rows: [L`\int_{0}^{\infty}\int_{0}^{\infty}\frac{\operatorname{sech}\left(u\right)^{2}e^{-v}\ln\left(\tanh\left(u\right)\right)\ln\left(1-e^{-v}\right)\ln\left(1-\tanh\left(u\right)+e^{-v}\tanh\left(u\right)\right)}{\tanh\left(u\right)\left(1-e^{-v}\right)}dvdu`],
    check: value(-1.0369277551433699263),
  },
  {
    id: "bm-D10",
    case: "D10 quadratic Mellin kernel: 16π³/(81√3)",
    rows: [L`\int_{-1}^{1}\frac{\operatorname{arctanh}\left(x\right)^{2}}{\left(1-x^{2}\right)\left(1+\frac{2}{\sqrt{1-x^{2}}}\right)}dx`],
    check: value(3.536095247000319427),
  },

  // ---- O: ordinary differential equations -----------------------------------------
  {
    id: "bm-O01",
    case: "O01 separable to Lambert W: y = W₀(e^{1+h(x)})",
    rows: [L`y'=${q}\frac{y}{1+y}`, L`y\left(0\right)=1`],
    check: ode((x, y, p) => p - (Hq(x) * y) / (1 + y), [[0, 1]], [0.1, 2]),
  },
  {
    id: "bm-O02",
    case: "O02 linear with Fresnel forcing: e^{−h²}√(π/2)C(√(2/π)h), h = arsinh x",
    rows: [
      L`y'+\frac{2\operatorname{arcsinh}\left(x\right)y}{\sqrt{1+x^{2}}}=\frac{e^{-\operatorname{arcsinh}\left(x\right)^{2}}\cos\left(\operatorname{arcsinh}\left(x\right)^{2}\right)}{\sqrt{1+x^{2}}}`,
      L`y\left(0\right)=0`,
    ],
    check: ode((x, y, p) => { const s = asinh(x); return p + (2 * s * y) / sqrt(1 + x * x) - (exp(-s * s) * cos(s * s)) / sqrt(1 + x * x); }, [[0, 0]], [0.1, 2]),
  },
  {
    id: "bm-O03",
    case: "O03 Bernoulli y′ + y/x = x²e^{−x}y³",
    rows: [L`y'+\frac{y}{x}=x^{2}e^{-x}y^{3}`, L`y\left(1\right)=1`],
    check: ode((x, y, p) => p + y / x - x * x * exp(-x) * y ** 3, [[1, 1]], [1.1, 3]),
  },
  {
    id: "bm-O04",
    case: "O04 Riccati y′ = y² + 1 − x² by erfi",
    rows: [L`y'=y^{2}+1-x^{2}`, L`y\left(0\right)=1`],
    check: ode((x, y, p) => p - (y * y + 1 - x * x), [[0, 1]], [0.05, 0.6]),
  },
  {
    id: "bm-O05",
    case: "O05 exact: e^{xy} + ln(1+y²) + x² = 1 + ln 2",
    rows: [L`ye^{xy}+2x+\left(xe^{xy}+\frac{2y}{1+y^{2}}\right)y'=0`, L`y\left(0\right)=1`],
    check: ode((x, y, p) => y * exp(x * y) + 2 * x + (x * exp(x * y) + (2 * y) / (1 + y * y)) * p, [[0, 1]], [0.05, 0.4]),
  },
  {
    id: "bm-O06",
    case: "O06 homogeneous, cubic inversion: 2x sinh(⅓arsinh(3ln x/2))",
    rows: [L`y'=\frac{y}{x}+\frac{x^{2}}{x^{2}+y^{2}}`, L`y\left(1\right)=0`],
    check: ode((x, y, p) => p - (y / x + (x * x) / (x * x + y * y)), [[1, 0]], [1.1, 3]),
  },
  {
    id: "bm-O07",
    case: "O07 resonant Cauchy–Euler: x²ln³x/6",
    rows: [L`x^{2}y''-3xy'+4y=x^{2}\ln\left(x\right)`, L`y\left(1\right)=0`, L`y'\left(1\right)=0`],
    check: ode((x, y, p, q2) => x * x * q2 - 3 * x * p + 4 * y - x * x * log(x), [[1, 0], [1, 0, 1]], [1.1, 3]),
  },
  {
    id: "bm-O08",
    case: "O08 hidden Airy equation in arsinh x (initial values added)",
    rows: [
      L`y''+\frac{x}{1+x^{2}}y'-\frac{\operatorname{arcsinh}\left(x\right)}{1+x^{2}}y=0`,
      L`y\left(0\right)=1`,
      L`y'\left(0\right)=0`,
    ],
    check: ode((x, y, p, q2) => q2 + (x / (1 + x * x)) * p - (asinh(x) / (1 + x * x)) * y, [[0, 1], [0, 0, 1]], [0.1, 2]),
  },
  {
    id: "bm-O09",
    case: "O09 gauge-transformed Bessel J₁/₃, Y₁/₃ of ln x (initial values added)",
    rows: [
      L`y''+\left(\frac{1+\frac{1}{\ln\left(x\right)}}{x}-2\right)y'+\left(1-\frac{1+\frac{1}{\ln\left(x\right)}}{x}+\frac{1-\frac{1}{9\ln\left(x\right)^{2}}}{x^{2}}\right)y=0`,
      L`y\left(2\right)=1`,
      L`y'\left(2\right)=0`,
    ],
    check: ode((x, y, p, q2) => {
      const t = log(x);
      const A = (1 + 1 / t) / x;
      const B = (1 - 1 / (9 * t * t)) / (x * x);
      return q2 + (A - 2) * p + (1 - A + B) * y;
    }, [[2, 1], [2, 0, 1]], [2.1, 4]),
  },
  {
    id: "bm-O10",
    case: "O10 coupled system: logistic radius, phase ln(1+t²) (no system check yet)",
    rows: [
      L`x'=\frac{x\left(1-x^{2}-y^{2}\right)-2ty}{1+t^{2}}`,
      L`y'=\frac{y\left(1-x^{2}-y^{2}\right)+2tx}{1+t^{2}}`,
      L`x\left(0\right)=\frac{1}{2}`,
      L`y\left(0\right)=0`,
    ],
    target: 0,
    check: {
      kind: "system",
      exact: (t) => {
        const r = (1 + 3 * exp(-2 * atan(t))) ** -0.5;
        const th = log(1 + t * t);
        return [r * cos(th), r * sin(th)];
      },
    },
  },

  // ---- P: partial differential equations ------------------------------------------
  {
    id: "bm-P01",
    case: "P01 transport at speed √(1+x²)/(1+t)",
    rows: [L`u_{t}+\frac{\sqrt{1+x^{2}}}{1+t}u_{x}=0`, at0(L`e^{-\operatorname{arcsinh}\left(x\right)^{2}}`)],
    check: pde((x, t, d) => d.ut + (sqrt(1 + x * x) / (1 + t)) * d.ux, (x) => exp(-(asinh(x) ** 2)), (x, t) => exp(-((asinh(x) - log(1 + t)) ** 2))),
  },
  {
    id: "bm-P02",
    case: "P02 transport with reaction and source u_t + xu_x + 2u = x²",
    rows: [L`u_{t}+xu_{x}+2u=x^{2}`, at0(L`\sin x`)],
    check: pde((x, t, d) => d.ut + x * d.ux + 2 * d.u - x * x, sin, (x, t) => exp(-2 * t) * sin(x * exp(-t)) + ((x * x) / 4) * (1 - exp(-4 * t))),
  },
  {
    id: "bm-P03",
    case: "P03 nonlinear transport to Lambert W: W₀(te^{x+x³})/t",
    rows: [L`u_{t}+\frac{u}{1+3x^{2}}u_{x}=0`, at0(L`e^{x+x^{3}}`)],
    check: pde((x, t, d) => d.ut + (d.u / (1 + 3 * x * x)) * d.ux, (x) => exp(x + x ** 3), (x, t) => (t === 0 ? exp(x + x ** 3) : W0(t * exp(x + x ** 3)) / t), { domain: [[-1, 0.5], [0.1, 1.1]] }),
  },
  {
    id: "bm-P04",
    case: "P04 Hamilton–Jacobi u_t + (1+x²)u_x²/2 = 0, cubic inversion",
    rows: [L`u_{t}+\frac{1+x^{2}}{2}\left(u_{x}\right)^{2}=0`, at0(L`\frac{\operatorname{arcsinh}\left(x\right)^{4}}{4}`)],
    check: pde((x, t, d) => d.ut + ((1 + x * x) / 2) * d.ux ** 2, (x) => asinh(x) ** 4 / 4, (x, t) => {
      if (t === 0) return asinh(x) ** 4 / 4;
      const X = asinh(x);
      const s = sqrt(3 * t);
      const xi = (2 / s) * sinh(asinh(((3 * s) / 2) * X) / 3);
      return xi ** 4 / 4 + (t * xi ** 6) / 2;
    }),
  },
  {
    id: "bm-P05",
    case: "P05 variable-coefficient heat equation u_t = (1+x²)u_xx + xu_x",
    rows: [L`u_{t}=\left(1+x^{2}\right)u_{xx}+xu_{x}`, at0(L`e^{-\operatorname{arcsinh}\left(x\right)^{2}}`)],
    check: pde((x, t, d) => d.ut - (1 + x * x) * d.uxx - x * d.ux, (x) => exp(-(asinh(x) ** 2)), (x, t) => exp(-(asinh(x) ** 2) / (1 + 4 * t)) / sqrt(1 + 4 * t)),
  },
  {
    id: "bm-P06",
    case: "P06 wave equation in ln x with an erf profile (c = 2)",
    rows: [L`c=2`, L`u_{tt}=c^{2}\left(x^{2}u_{xx}+xu_{x}\right)`, at0(L`\sin\left(\ln x\right)`), ut0(L`e^{-\ln\left(x\right)^{2}}`)],
    target: 1,
    check: pde((x, t, d) => d.utt - 4 * (x * x * d.uxx + x * d.ux), (x) => sin(log(x)), (x, t) => {
      const X = log(x);
      return sin(X) * cos(2 * t) + (sqrt(PI) / 8) * (erf(X + 2 * t) - erf(X - 2 * t));
    }),
  },
  {
    id: "bm-P07",
    case: "P07 Laplace on the annulus 1 < r < 2, three modes (polar boundary rows)",
    rows: [
      L`u_{xx}+u_{yy}=0`,
      L`u\left(\cos\theta,\sin\theta\right)=\cos\left(2\theta\right)`,
      L`u\left(2\cos\theta,2\sin\theta\right)=1+\sin\left(3\theta\right)`,
    ],
    target: 0,
    check: pde((x, y, d) => d.uxx + d.utt, (x) => p07(x, 1.5), p07, { vars: ["x", "y"], t0: 1.5, domain: [[0.2, 1.4], [1, 1.5]] }),
  },
  {
    id: "bm-P08",
    case: "P08 Poisson on the unit disk, exponential and polynomial modes",
    rows: [
      L`u_{xx}+u_{yy}=4\left(1+x^{2}+y^{2}\right)e^{x^{2}+y^{2}}+12\left(x^{2}-y^{2}\right)`,
      L`u\left(\cos\theta,\sin\theta\right)=\cos\left(3\theta\right)`,
    ],
    target: 0,
    check: pde((x, y, d) => d.uxx + d.utt - (4 * (1 + x * x + y * y) * exp(x * x + y * y) + 12 * (x * x - y * y)), (x) => p08(x, 0.3), p08, { vars: ["x", "y"], t0: 0.3, domain: [[-0.6, 0.6], [-0.6, 0.6]] }),
  },
  {
    id: "bm-P09",
    case: "P09 Helmholtz Δu + u = 0 on the unit disk, J₂ and J₃ modes",
    rows: [
      L`u_{xx}+u_{yy}+u=0`,
      L`u\left(\cos\theta,\sin\theta\right)=\cos\left(2\theta\right)+\sin\left(3\theta\right)`,
    ],
    target: 0,
    check: pde((x, y, d) => d.uxx + d.utt + d.u, (x) => p09(x, 0.3), p09, { vars: ["x", "y"], t0: 0.3, domain: [[-0.6, 0.6], [-0.6, 0.6]] }),
  },
  {
    id: "bm-P10",
    case: "P10 viscous Burgers by Cole–Hopf, periodic data",
    rows: [L`u_{t}+uu_{x}=u_{xx}`, at0(L`\frac{\sin x}{1+\frac{1}{2}\cos x}`)],
    check: pde((x, t, d) => d.ut + d.u * d.ux - d.uxx, (x) => sin(x) / (1 + cos(x) / 2), (x, t) => (exp(-t) * sin(x)) / (1 + (exp(-t) * cos(x)) / 2)),
  },
];

function p07(x, y) {
  const [r, th] = polar(x, y);
  return log(r) / log(2) + ((r * r - 16 / (r * r)) / -15) * cos(2 * th) + ((r ** 3 - r ** -3) / (8 - 1 / 8)) * sin(3 * th);
}
function p08(x, y) {
  const r2 = x * x + y * y;
  return exp(r2) - Math.E + (r2 - 1) * (x * x - y * y) + (x ** 3 - 3 * x * y * y);
}
function p09(x, y) {
  const [r, th] = polar(x, y);
  return (J(2, r) / J(2, 1)) * cos(2 * th) + (J(3, r) / J(3, 1)) * sin(3 * th);
}


// A PDE answers on its own row, the first; an ODE on its last data row.
// The hardest rows search for seconds before a substitution answers.
module.exports = problems.map((p) => ({ wait: 20000, ...(p.check.kind === "pde" && { target: 0 }), ...p }));
