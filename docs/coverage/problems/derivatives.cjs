/* eslint-disable @typescript-eslint/no-require-imports */
// Derivatives: fifty distinct rules or settings. `f` is the function being
// differentiated, where there is one, so validate.cjs can check `ref`
// against a difference quotient; `order` says how many times.
const L = String.raw;
const { sqrt, exp, log, sin, cos, tan, atan, abs, PI } = Math;
const sech = (x) => 1 / Math.cosh(x);
const fn = (ref, domain, extra = {}) => ({
  kind: "fn",
  ref,
  ...(domain && { domain: [domain] }),
  ...extra,
});
const d = (body) => L`\frac{d}{dx}\left(${body}\right)`;

module.exports = [
  { id: "der-01", case: "variable base and exponent: xˣ", rows: [d(L`x^{x}`)], f: (x) => x ** x, check: fn((x) => x ** x * (log(x) + 1)) },
  { id: "der-02", case: "function to a function power: (sin x)^{cos x}", rows: [d(L`\left(\sin x\right)^{\cos x}`)], f: (x) => sin(x) ** cos(x), check: fn((x) => sin(x) ** cos(x) * (-sin(x) * log(sin(x)) + cos(x) ** 2 / sin(x)), [0.3, 2.7]) },
  { id: "der-03", case: "logarithm to another base", rows: [d(L`\log_{2}\left(x^{2}+1\right)`)], f: (x) => Math.log2(x * x + 1), check: fn((x) => (2 * x) / ((x * x + 1) * log(2))) },
  { id: "der-04", case: "arcsec with its absolute value", rows: [d(L`\operatorname{arcsec}\left(x\right)`)], f: (x) => Math.acos(1 / x), check: fn((x) => 1 / (abs(x) * sqrt(x * x - 1)), [1.2, 2.7]) },
  { id: "der-05", case: "arccot", rows: [d(L`\operatorname{arccot}\left(x\right)`)], f: (x) => PI / 2 - atan(x), check: fn((x) => -1 / (1 + x * x)) },
  { id: "der-06", case: "inverse hyperbolic sine", rows: [d(L`\operatorname{arcsinh}\left(x\right)`)], f: Math.asinh, check: fn((x) => 1 / sqrt(x * x + 1)) },
  { id: "der-07", case: "inverse hyperbolic cosine", rows: [d(L`\operatorname{arccosh}\left(x\right)`)], f: Math.acosh, check: fn((x) => 1 / sqrt(x * x - 1), [1.2, 2.7]) },
  { id: "der-08", case: "inverse hyperbolic tangent", rows: [d(L`\operatorname{arctanh}\left(x\right)`)], f: Math.atanh, check: fn((x) => 1 / (1 - x * x), [-0.8, 0.8]) },
  { id: "der-09", case: "absolute value to a power: |x|³", rows: [d(L`\left|x\right|^{3}`)], f: (x) => abs(x) ** 3, check: fn((x) => 3 * x * abs(x), [-2, 2]) },
  { id: "der-10", case: "sign function times a power", rows: [d(L`\operatorname{sign}\left(x\right)x^{2}`)], f: (x) => Math.sign(x) * x * x, check: fn((x) => 2 * abs(x), [-2, 2]) },
  { id: "der-11", case: "cube root of a polynomial", rows: [d(L`\sqrt[3]{x^{2}+1}`)], f: (x) => Math.cbrt(x * x + 1), check: fn((x) => (2 * x) / (3 * Math.cbrt((x * x + 1) ** 2))) },
  { id: "der-12", case: "product of three factors", rows: [d(L`e^{x}\sin\left(x\right)\cos\left(x\right)`)], f: (x) => exp(x) * sin(x) * cos(x), check: fn((x) => exp(x) * (sin(x) * cos(x) + cos(2 * x))) },
  { id: "der-13", case: "second derivative through a defined function", rows: [L`f\left(x\right)=\tan x`, L`f''\left(x\right)`], check: fn((x) => (2 * tan(x)) / cos(x) ** 2, [-1.2, 1.2]) },
  { id: "der-14", case: "third derivative: x²ln x", rows: [L`f\left(x\right)=x^{2}\ln x`, L`f'''\left(x\right)`], check: fn((x) => 2 / x) },
  { id: "der-15", case: "implicit differentiation dy/dx", rows: [L`x^{2}y+y^{3}=2x`, L`\frac{dy}{dx}`], check: { kind: "fn", vars: ["x", "y"], ref: (x, y) => (2 - 2 * x * y) / (x * x + 3 * y * y) } },
  { id: "der-16", case: "parametric dy/dx", rows: [L`x\left(t\right)=t^{2}`, L`y\left(t\right)=t^{3}-t`, L`\frac{dy}{dx}`], check: { kind: "fn", vars: ["t"], ref: (t) => (3 * t * t - 1) / (2 * t) } },
  { id: "der-17", case: "Leibniz rule, both limits variable", rows: [d(L`\int_{x}^{x^{2}}\sin\left(t^{2}\right)dt`)], check: fn((x) => 2 * x * sin(x ** 4) - sin(x * x), [0.3, 1.5]) },
  { id: "der-18", case: "logarithmic differentiation of a quotient of powers", rows: [d(L`\frac{\left(x+1\right)^{3}\sqrt{x}}{\left(x+2\right)^{2}}`)], f: (x) => ((x + 1) ** 3 * sqrt(x)) / (x + 2) ** 2, check: fn((x) => (((x + 1) ** 3 * sqrt(x)) / (x + 2) ** 2) * (3 / (x + 1) + 1 / (2 * x) - 2 / (x + 2))) },
  { id: "der-19", case: "error function", rows: [d(L`\operatorname{erf}\left(x\right)`)], check: fn((x) => (2 / sqrt(PI)) * exp(-x * x)) },
  { id: "der-20", case: "hyperbolic secant", rows: [d(L`\operatorname{sech}\left(x\right)`)], f: sech, check: fn((x) => -sech(x) * Math.tanh(x)) },
  { id: "der-21", case: "hyperbolic cotangent", rows: [d(L`\coth\left(x\right)`)], f: (x) => 1 / Math.tanh(x), check: fn((x) => -1 / Math.sinh(x) ** 2) },
  { id: "der-22", case: "derivative that simplifies to sec x", rows: [d(L`\ln\left(\left|\sec\left(x\right)+\tan\left(x\right)\right|\right)`)], f: (x) => log(abs(1 / cos(x) + tan(x))), check: fn((x) => 1 / cos(x), [-1.2, 1.2]) },
  { id: "der-23", case: "power tower x^{x^{x}}", rows: [d(L`x^{x^{x}}`)], f: (x) => x ** (x ** x), check: fn((x) => x ** (x ** x) * (x ** x * (log(x) + 1) * log(x) + x ** x / x), [0.3, 1.8]) },
  { id: "der-24", case: "finite sum with a symbolic body", rows: [d(L`\sum_{n=1}^{5}\frac{x^{n}}{n}`)], f: (x) => x + x ** 2 / 2 + x ** 3 / 3 + x ** 4 / 4 + x ** 5 / 5, check: fn((x) => 1 + x + x ** 2 + x ** 3 + x ** 4) },
  { id: "der-25", case: "finite product", rows: [d(L`\prod_{n=1}^{3}\left(x+n\right)`)], f: (x) => (x + 1) * (x + 2) * (x + 3), check: fn((x) => 3 * x * x + 12 * x + 11) },
  { id: "der-26", case: "piecewise function", rows: [d(L`\left\{x<1:x^{2},2x-1\right\}`)], f: (x) => (x < 1 ? x * x : 2 * x - 1), check: fn((x) => (x < 1 ? 2 * x : 2), [0.2, 2.6]) },
  { id: "der-27", case: "composition that simplifies (double angle in arcsin)", rows: [d(L`\arcsin\left(2x\sqrt{1-x^{2}}\right)`)], f: (x) => Math.asin(2 * x * sqrt(1 - x * x)), check: fn((x) => 2 / sqrt(1 - x * x), [0.1, 0.65]) },
  { id: "der-28", case: "log with a variable base", rows: [d(L`\log_{x}3`)], f: (x) => log(3) / log(x), check: fn((x) => -log(3) / (x * log(x) ** 2), [1.3, 2.7]) },
  { id: "der-29", case: "polynomial base to a variable power", rows: [d(L`\left(x^{2}+1\right)^{x}`)], f: (x) => (x * x + 1) ** x, check: fn((x) => (x * x + 1) ** x * (log(x * x + 1) + (2 * x * x) / (x * x + 1))) },
  { id: "der-30", case: "partial derivative of a mixed expression", rows: [L`\frac{∂}{∂x}\left(x^{2}y^{3}+e^{xy}\right)`], check: { kind: "fn", vars: ["x", "y"], ref: (x, y) => 2 * x * y ** 3 + y * exp(x * y) } },
  { id: "der-31", case: "mixed second partial of a named function", rows: [L`f\left(x,y\right)=x^{3}\sin\left(y\right)+y\ln x`, L`\frac{∂^{2}f}{∂x∂y}`], check: { kind: "fn", vars: ["x", "y"], ref: (x, y) => 3 * x * x * cos(y) + 1 / x } },
  { id: "der-32", case: "fundamental theorem with a lower constant", rows: [d(L`\int_{0}^{x}e^{-t^{2}}dt`)], check: fn((x) => exp(-x * x)) },
  { id: "der-33", case: "product with an accumulation function", rows: [d(L`x\int_{0}^{x}\cos t\,dt`)], f: (x) => x * sin(x), check: fn((x) => sin(x) + x * cos(x)) },
  { id: "der-34", case: "chain through another row's function", rows: [L`g\left(x\right)=x^{2}+1`, L`h\left(x\right)=\sin\left(g\left(x\right)\right)`, L`h'\left(x\right)`], check: fn((x) => 2 * x * cos(x * x + 1)) },
  { id: "der-35", case: "n-th derivative with n a slider", rows: [L`n=4`, L`\frac{d^{n}}{dx^{n}}\left(xe^{x}\right)`], check: fn((x) => (x + 4) * exp(x)) },
  { id: "der-36", case: "derivative that simplifies to a constant form", rows: [d(L`\arctan\left(\frac{1+x}{1-x}\right)`)], f: (x) => atan((1 + x) / (1 - x)), check: fn((x) => 1 / (1 + x * x), [-0.8, 0.8]) },
  { id: "der-37", case: "absolute value of a function", rows: [d(L`\left|\sin x\right|`)], f: (x) => abs(sin(x)), check: fn((x) => cos(x) * Math.sign(sin(x)), [0.3, 6]) },
  { id: "der-38", case: "max of two functions", rows: [d(L`\max\left(x^{2},x\right)`)], f: (x) => Math.max(x * x, x), check: fn((x) => (x > 1 ? 2 * x : 1), [0.2, 2.6]) },
  { id: "der-39", case: "triple composition", rows: [d(L`\sin\left(\sin\left(\sin x\right)\right)`)], f: (x) => sin(sin(sin(x))), check: fn((x) => cos(sin(sin(x))) * cos(sin(x)) * cos(x)) },
  { id: "der-40", case: "double exponential", rows: [d(L`e^{e^{x}}`)], f: (x) => exp(exp(x)), check: fn((x) => exp(exp(x) + x), [0.1, 1.6]) },
  { id: "der-41", case: "iterated logarithm", rows: [d(L`\ln\left(\ln\left(\ln x\right)\right)`)], f: (x) => log(log(log(x))), check: fn((x) => 1 / (x * log(x) * log(log(x))), [3, 9]) },
  { id: "der-42", case: "nested radicals", rows: [d(L`\sqrt{x+\sqrt{x+\sqrt{x}}}`)], f: (x) => sqrt(x + sqrt(x + sqrt(x))), check: fn((x) => { const a = sqrt(x), b = sqrt(x + a), c = sqrt(x + b); return (1 + (1 + 1 / (2 * a)) / (2 * b)) / (2 * c); }) },
  { id: "der-43", case: "inverse hyperbolic of a composite", rows: [d(L`\operatorname{arccosh}\left(x^{2}\right)`)], f: (x) => Math.acosh(x * x), check: fn((x) => (2 * x) / sqrt(x ** 4 - 1), [1.1, 2]) },
  { id: "der-44", case: "derivative at a point", rows: [L`f\left(x\right)=x^{3}-2x`, L`f'\left(2\right)`], check: { kind: "const", value: 10 } },
  { id: "der-45", case: "log base 10 of a trig function", rows: [d(L`\log\left(\cos x\right)`)], f: (x) => Math.log10(cos(x)), check: fn((x) => -tan(x) / log(10), [0.1, 1.3]) },
  { id: "der-46", case: "derivative of an inverse function at a point", rows: [L`f\left(x\right)=x^{3}+x`, L`\left(f^{-1}\right)'\left(2\right)`], check: { kind: "const", value: 1 / 4 } },
  { id: "der-47", case: "second derivative of a parametric curve", rows: [L`x\left(t\right)=\cos t`, L`y\left(t\right)=\sin t`, L`\frac{d^{2}y}{dx^{2}}`], check: { kind: "fn", vars: ["t"], ref: (t) => -1 / sin(t) ** 3, domain: [[0.3, 2.7]] } },
  { id: "der-48", case: "polar curve slope dy/dx", rows: [L`r=1+\cos\theta`, L`\frac{dy}{dx}`], check: { kind: "fn", vars: ["\\theta"], ref: (t) => (cos(t) + cos(2 * t)) / (-sin(t) - sin(2 * t)), domain: [[0.3, 1.4]] } },
  { id: "der-49", case: "derivative with a parameter (symbolic constant)", rows: [d(L`\frac{ax+b}{cx+d}`)], check: { kind: "fn", vars: ["x", "a", "b", "c", "d"], ref: (x, a, b, c, dd) => (a * dd - b * c) / (c * x + dd) ** 2, domain: [[0.3, 2], [0.5, 2], [0.5, 2], [0.5, 2], [0.5, 2]] } },
  { id: "der-50", case: "gradient-free directional derivative of a scalar", rows: [L`f\left(x,y\right)=x^{2}y`, L`D_{\left\langle 3,4\right\rangle}f`], check: { kind: "fn", vars: ["x", "y"], ref: (x, y) => (3 * 2 * x * y + 4 * x * x) / 5 } },
];
