/* eslint-disable @typescript-eslint/no-require-imports */
// PDEs: fifty distinct equations and data, in u(x, t) (or u(x, y), where the
// second letter plays t's part in the checks). The answer is checked by the
// equation's residual and by its data at t = t₀; `exact` is a known solution
// that validate.cjs checks against the same residual, so every problem is
// known to be solvable.
const L = String.raw;
const { sqrt, exp, sin, cos, tan, atan, cosh, sinh } = Math;
const pde = (residual, data, exact, extra = {}) => ({
  kind: "pde",
  residual,
  data,
  exact,
  ...extra,
});
const XY = { vars: ["x", "y"] };
const at0 = (f) => L`u\left(x,0\right)=${f}`;
const ut0 = (f) => L`u_{t}\left(x,0\right)=${f}`;

const problems = [
  { id: "pde-01", case: "constant-speed transport", rows: [L`u_{t}+2u_{x}=0`, at0(L`e^{-x^{2}}`)], check: pde((x, t, d) => d.ut + 2 * d.ux, (x) => exp(-x * x), (x, t) => exp(-((x - 2 * t) ** 2))) },
  { id: "pde-02", case: "transport with speed x (exponential characteristics)", rows: [L`u_{t}+xu_{x}=0`, at0(L`\sin x`)], check: pde((x, t, d) => d.ut + x * d.ux, sin, (x, t) => sin(x * exp(-t))) },
  { id: "pde-03", case: "damped transport", rows: [L`u_{t}+u_{x}=-u`, at0(L`\cos x`)], check: pde((x, t, d) => d.ut + d.ux + d.u, cos, (x, t) => exp(-t) * cos(x - t)) },
  { id: "pde-04", case: "heat equation, one Fourier mode", rows: [L`u_{t}=u_{xx}`, at0(L`\sin x`)], check: pde((x, t, d) => d.ut - d.uxx, sin, (x, t) => exp(-t) * sin(x)) },
  { id: "pde-05", case: "heat equation with diffusivity and a higher mode", rows: [L`u_{t}=2u_{xx}`, at0(L`\cos\left(3x\right)`)], check: pde((x, t, d) => d.ut - 2 * d.uxx, (x) => cos(3 * x), (x, t) => exp(-18 * t) * cos(3 * x)) },
  { id: "pde-06", case: "heat kernel from Gaussian data", rows: [L`u_{t}=u_{xx}`, at0(L`e^{-x^{2}}`)], check: pde((x, t, d) => d.ut - d.uxx, (x) => exp(-x * x), (x, t) => exp(-(x * x) / (1 + 4 * t)) / sqrt(1 + 4 * t)) },
  { id: "pde-07", case: "wave equation, standing wave", rows: [L`u_{tt}=u_{xx}`, at0(L`\sin x`), ut0("0")], check: pde((x, t, d) => d.utt - d.uxx, sin, (x, t) => sin(x) * cos(t)) },
  { id: "pde-08", case: "wave equation from a velocity only (d'Alembert)", rows: [L`u_{tt}=4u_{xx}`, at0("0"), ut0(L`\cos x`)], check: pde((x, t, d) => d.utt - 4 * d.uxx, () => 0, (x, t) => (sin(2 * t) * cos(x)) / 2) },
  { id: "pde-09", case: "wave equation, Gaussian splitting in two", rows: [L`u_{tt}=u_{xx}`, at0(L`e^{-x^{2}}`), ut0("0")], check: pde((x, t, d) => d.utt - d.uxx, (x) => exp(-x * x), (x, t) => (exp(-((x - t) ** 2)) + exp(-((x + t) ** 2))) / 2) },
  { id: "pde-10", case: "inviscid Burgers, linear data (rarefying)", rows: [L`u_{t}+uu_{x}=0`, at0("x")], check: pde((x, t, d) => d.ut + d.u * d.ux, (x) => x, (x, t) => x / (1 + t)) },
  { id: "pde-11", case: "inviscid Burgers, compressive data before the blow-up", rows: [L`u_{t}+uu_{x}=0`, at0("-x")], check: pde((x, t, d) => d.ut + d.u * d.ux, (x) => -x, (x, t) => x / (t - 1), { domain: [[0.2, 2.2], [0.05, 0.6]] }) },
  { id: "pde-12", case: "inviscid Burgers, affine data", rows: [L`u_{t}+uu_{x}=0`, at0("2x+1")], check: pde((x, t, d) => d.ut + d.u * d.ux, (x) => 2 * x + 1, (x, t) => (2 * x + 1) / (1 + 2 * t)) },
  { id: "pde-13", case: "linear reaction–diffusion", rows: [L`u_{t}=u_{xx}-2u`, at0(L`\sin\left(2x\right)`)], check: pde((x, t, d) => d.ut - d.uxx + 2 * d.u, (x) => sin(2 * x), (x, t) => exp(-6 * t) * sin(2 * x)) },
  { id: "pde-14", case: "advection–diffusion", rows: [L`u_{t}+u_{x}=u_{xx}`, at0(L`\sin x`)], check: pde((x, t, d) => d.ut + d.ux - d.uxx, sin, (x, t) => exp(-t) * sin(x - t)) },
  { id: "pde-15", case: "Laplace equation, Cauchy data on y = 0", rows: [L`u_{xx}+u_{yy}=0`, L`u\left(x,0\right)=\sin x`, L`u_{y}\left(x,0\right)=0`], check: pde((x, y, d) => d.uxx + d.utt, sin, (x, y) => sin(x) * cosh(y), XY) },
  { id: "pde-16", case: "telegraph equation", rows: [L`u_{tt}+u_{t}=u_{xx}`, at0(L`\sin x`), ut0("0")], check: pde((x, t, d) => d.utt + d.ut - d.uxx, sin, (x, t) => { const w = sqrt(3) / 2; return exp(-t / 2) * (cos(w * t) + sin(w * t) / sqrt(3)) * sin(x); }) },
  { id: "pde-17", case: "Klein–Gordon equation", rows: [L`u_{tt}=u_{xx}-u`, at0(L`\cos x`), ut0("0")], check: pde((x, t, d) => d.utt - d.uxx + d.u, cos, (x, t) => cos(x) * cos(sqrt(2) * t)) },
  { id: "pde-18", case: "first order with a growing coefficient u_t = xu_x", rows: [L`u_{t}=xu_{x}`, at0(L`x^{2}`)], check: pde((x, t, d) => d.ut - x * d.ux, (x) => x * x, (x, t) => x * x * exp(2 * t)) },
  { id: "pde-19", case: "time-dependent speed u_t + tu_x = 0", rows: [L`u_{t}+tu_{x}=0`, at0(L`\sin x`)], check: pde((x, t, d) => d.ut + t * d.ux, sin, (x, t) => sin(x - (t * t) / 2)) },
  { id: "pde-20", case: "transport with a source in t", rows: [L`u_{t}+u_{x}=t`, at0("x")], check: pde((x, t, d) => d.ut + d.ux - t, (x) => x, (x, t) => x - t + (t * t) / 2) },
  { id: "pde-21", case: "transport with a quadratic reaction u²", rows: [L`u_{t}+u_{x}=u^{2}`, at0(L`\frac{1}{1+x^{2}}`)], check: pde((x, t, d) => d.ut + d.ux - d.u * d.u, (x) => 1 / (1 + x * x), (x, t) => { const f = 1 / (1 + (x - t) ** 2); return f / (1 - f * t); }, { domain: [[0.2, 2.2], [0.05, 0.6]] }) },
  { id: "pde-22", case: "quasilinear u_t + u²u_x = 0 (quadratic in u)", rows: [L`u_{t}+u^{2}u_{x}=0`, at0("x")], check: pde((x, t, d) => d.ut + d.u * d.u * d.ux, (x) => x, (x, t) => (t === 0 ? x : (-1 + sqrt(1 + 4 * t * x)) / (2 * t)), { domain: [[0.2, 2.2], [0.1, 1.1]] }) },
  { id: "pde-23", case: "heat equation with a steady source", rows: [L`u_{t}=u_{xx}+\sin x`, at0("0")], check: pde((x, t, d) => d.ut - d.uxx - sin(x), () => 0, (x, t) => (1 - exp(-t)) * sin(x)) },
  { id: "pde-24", case: "heat polynomial x²", rows: [L`u_{t}=u_{xx}`, at0(L`x^{2}`)], check: pde((x, t, d) => d.ut - d.uxx, (x) => x * x, (x, t) => x * x + 2 * t) },
  { id: "pde-25", case: "heat polynomial x³", rows: [L`u_{t}=u_{xx}`, at0(L`x^{3}`)], check: pde((x, t, d) => d.ut - d.uxx, (x) => x ** 3, (x, t) => x ** 3 + 6 * t * x) },
  { id: "pde-26", case: "wave equation with polynomial data", rows: [L`u_{tt}=u_{xx}`, at0(L`x^{2}`), ut0("0")], check: pde((x, t, d) => d.utt - d.uxx, (x) => x * x, (x, t) => x * x + t * t) },
  { id: "pde-27", case: "Hamilton–Jacobi u_t + u_x² = 0, quadratic data", rows: [L`u_{t}+u_{x}^{2}=0`, at0(L`x^{2}`)], check: pde((x, t, d) => d.ut + d.ux * d.ux, (x) => x * x, (x, t) => (x * x) / (1 + 4 * t)) },
  { id: "pde-28", case: "Hamilton–Jacobi with linear data", rows: [L`u_{t}+u_{x}^{2}=0`, at0("x")], check: pde((x, t, d) => d.ut + d.ux * d.ux, (x) => x, (x, t) => x - t) },
  { id: "pde-29", case: "Euler's homogeneous-function equation xu_x + yu_y = 2u", rows: [L`xu_{x}+yu_{y}=2u`, L`u\left(x,1\right)=x`], check: pde((x, y, d) => x * d.ux + y * d.ut - 2 * d.u, (x) => x, (x, y) => x * y, { ...XY, t0: 1, domain: [[0.2, 2.2], [0.5, 1.5]] }) },
  { id: "pde-30", case: "rotation-invariant yu_x − xu_y = 0", rows: [L`yu_{x}-xu_{y}=0`, L`u\left(x,0\right)=x^{2}`], check: pde((x, y, d) => y * d.ux - x * d.ut, (x) => x * x, (x, y) => x * x + y * y, XY) },
  { id: "pde-31", case: "first order with a constant source in y", rows: [L`u_{x}+u_{y}=1`, L`u\left(x,0\right)=\sin x`], check: pde((x, y, d) => d.ux + d.ut - 1, sin, (x, y) => sin(x - y) + y, XY) },
  { id: "pde-32", case: "mixed derivative u_xt = 1 with data on both axes", rows: [L`u_{xt}=1`, at0(L`\sin x`), L`u\left(0,t\right)=t`], check: pde((x, t, d) => d.uxt - 1, sin, (x, t) => x * t + sin(x) + t) },
  { id: "pde-33", case: "wave speed from a slider", rows: [L`c=3`, L`u_{tt}=c^{2}u_{xx}`, at0(L`\sin x`), ut0("0")], target: 1, check: pde((x, t, d) => d.utt - 9 * d.uxx, sin, (x, t) => sin(x) * cos(3 * t)) },
  { id: "pde-34", case: "heat equation with growing data cosh x", rows: [L`u_{t}=u_{xx}`, at0(L`\cosh x`)], check: pde((x, t, d) => d.ut - d.uxx, cosh, (x, t) => exp(t) * cosh(x)) },
  { id: "pde-35", case: "heat equation with exponential data", rows: [L`u_{t}=u_{xx}`, at0(L`e^{x}`)], check: pde((x, t, d) => d.ut - d.uxx, exp, (x, t) => exp(x + t)) },
  { id: "pde-36", case: "drift–diffusion u_t = u_xx + 2u_x", rows: [L`u_{t}=u_{xx}+2u_{x}`, at0(L`\sin x`)], check: pde((x, t, d) => d.ut - d.uxx - 2 * d.ux, sin, (x, t) => exp(-t) * sin(x + 2 * t)) },
  { id: "pde-37", case: "viscous Burgers by Cole–Hopf", rows: [L`u_{t}+uu_{x}=u_{xx}`, at0(L`\frac{2}{1+e^{x}}`)], check: pde((x, t, d) => d.ut + d.u * d.ux - d.uxx, (x) => 2 / (1 + exp(x)), (x, t) => (2 * exp(t - x)) / (1 + exp(t - x))) },
  { id: "pde-38", case: "heat equation, superposed modes", rows: [L`u_{t}=u_{xx}`, at0(L`\sin x+\sin\left(3x\right)`)], check: pde((x, t, d) => d.ut - d.uxx, (x) => sin(x) + sin(3 * x), (x, t) => exp(-t) * sin(x) + exp(-9 * t) * sin(3 * x)) },
  { id: "pde-39", case: "wave equation, superposed modes", rows: [L`u_{tt}=u_{xx}`, at0(L`\cos x+\cos\left(2x\right)`), ut0("0")], check: pde((x, t, d) => d.utt - d.uxx, (x) => cos(x) + cos(2 * x), (x, t) => cos(x) * cos(t) + cos(2 * x) * cos(2 * t)) },
  { id: "pde-40", case: "Laplace equation from a normal derivative", rows: [L`u_{xx}+u_{yy}=0`, L`u\left(x,0\right)=0`, L`u_{y}\left(x,0\right)=\sin x`], check: pde((x, y, d) => d.uxx + d.utt, () => 0, (x, y) => sin(x) * sinh(y), XY) },
  { id: "pde-41", case: "modified Helmholtz u_xx + u_yy + u = 0", rows: [L`u_{xx}+u_{yy}+u=0`, L`u\left(x,0\right)=\cos\left(2x\right)`, L`u_{y}\left(x,0\right)=0`], check: pde((x, y, d) => d.uxx + d.utt + d.u, (x) => cos(2 * x), (x, y) => cosh(sqrt(3) * y) * cos(2 * x), XY) },
  { id: "pde-42", case: "transport with a source in x", rows: [L`u_{t}+3u_{x}=x`, at0("0")], check: pde((x, t, d) => d.ut + 3 * d.ux - x, () => 0, (x, t) => x * t - (3 * t * t) / 2) },
  { id: "pde-43", case: "diffusivity growing in time u_t = tu_xx", rows: [L`u_{t}=tu_{xx}`, at0(L`\sin x`)], check: pde((x, t, d) => d.ut - t * d.uxx, sin, (x, t) => exp(-(t * t) / 2) * sin(x)) },
  { id: "pde-44", case: "heat equation with xeˣ data", rows: [L`u_{t}=u_{xx}`, at0(L`xe^{x}`)], check: pde((x, t, d) => d.ut - d.uxx, (x) => x * exp(x), (x, t) => (x + 2 * t) * exp(x + t)) },
  { id: "pde-45", case: "forced wave equation", rows: [L`u_{tt}=u_{xx}+\sin x`, at0("0"), ut0("0")], check: pde((x, t, d) => d.utt - d.uxx - sin(x), () => 0, (x, t) => (1 - cos(t)) * sin(x)) },
  { id: "pde-46", case: "wave equation from a linear velocity", rows: [L`u_{tt}=u_{xx}`, at0("0"), ut0("x")], check: pde((x, t, d) => d.utt - d.uxx, () => 0, (x, t) => x * t) },
  { id: "pde-47", case: "Hamilton–Jacobi u_t = u_x²", rows: [L`u_{t}=u_{x}^{2}`, at0("2x")], check: pde((x, t, d) => d.ut - d.ux * d.ux, (x) => 2 * x, (x, t) => 2 * x + 4 * t) },
  { id: "pde-48", case: "transport with speed 1 + x² (tangent characteristics)", rows: [L`u_{t}+\left(1+x^{2}\right)u_{x}=0`, at0("x")], check: pde((x, t, d) => d.ut + (1 + x * x) * d.ux, (x) => x, (x, t) => tan(atan(x) - t), { domain: [[0.2, 1.2], [0.05, 0.5]] }) },
  { id: "pde-49", case: "Euler-type diffusion u_t = x²u_xx", rows: [L`u_{t}=x^{2}u_{xx}`, at0(L`x^{3}`)], check: pde((x, t, d) => d.ut - x * x * d.uxx, (x) => x ** 3, (x, t) => x ** 3 * exp(6 * t)) },
  { id: "pde-50", case: "first order with both coefficients variable xu_x + tu_t = u", rows: [L`xu_{x}+tu_{t}=u`, L`u\left(x,1\right)=\sin x`], check: pde((x, t, d) => x * d.ux + t * d.ut - d.u, sin, (x, t) => t * sin(x / t), { t0: 1, domain: [[0.2, 2.2], [0.5, 1.5]] }) },
  { id: "pde-51", case: "Euler-type heat u_t = x²u_xx + xu_x (Liouville: X = ln x)", rows: [L`u_{t}=x^{2}u_{xx}+xu_{x}`, at0(L`\sin\left(\ln x\right)`)], check: pde((x, t, d) => d.ut - x * x * d.uxx - x * d.ux, (x) => sin(Math.log(x)), (x, t) => exp(-t) * sin(Math.log(x)), { domain: [[0.5, 3], [0, 1]] }) },
  { id: "pde-52", case: "wave u_tt = (1+x²)u_xx + xu_x (Liouville: X = arsinh x)", rows: [L`u_{tt}=\left(1+x^{2}\right)u_{xx}+xu_{x}`, at0(L`\sin\left(\operatorname{arcsinh}\left(x\right)\right)`), ut0("0")], check: pde((x, t, d) => d.utt - (1 + x * x) * d.uxx - x * d.ux, (x) => sin(Math.asinh(x)), (x, t) => sin(Math.asinh(x)) * cos(t)) },
  { id: "pde-53", case: "inviscid Burgers from eˣ, foot by Lambert's W", rows: [L`u_{t}+uu_{x}=0`, at0(L`e^{x}`)], check: pde((x, t, d) => d.ut + d.u * d.ux, exp, (x, t) => (t === 0 ? exp(x) : lambertW(t * exp(x)) / t), { domain: [[-1, 1], [0, 0.5]] }) },
  { id: "pde-54", case: "Laplace on the unit disk, boundary row on the circle", rows: [L`u_{xx}+u_{yy}=0`, L`u\left(\cos\theta,\sin\theta\right)=\cos\left(2\theta\right)`], check: pde((x, y, d) => d.uxx + d.utt, (x) => x * x - 0.09, (x, y) => x * x - y * y, { ...XY, t0: 0.3, domain: [[0.1, 0.6], [0.1, 0.6]] }) },
];

// Lambert's W₀ for x ≥ 0, by Newton from ln(1 + x).
function lambertW(x) {
  let w = Math.log(1 + x);
  for (let i = 0; i < 40; i++) w -= (w * Math.exp(w) - x) / (Math.exp(w) * (1 + w));
  return w;
}

// The answer belongs to the PDE row, the first, unless a definition comes first.
module.exports = problems.map((p) => ({ target: 0, ...p }));
