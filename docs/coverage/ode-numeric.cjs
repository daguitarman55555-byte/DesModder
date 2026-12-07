/**
 * The catalogue's ODEs solved numerically (RK4), from their residual alone,
 * for validate.cjs and for checking answers given as relations.
 *
 * `solve(check)` returns y(x) at any x of the problem's domain, integrating
 * from the first initial datum (and the y′ datum for a second-order
 * problem). The residual is solved for its top derivative by the secant
 * method, so implicit equations such as (y′)² = 4y are handled on the branch
 * the secant reaches from 0 and 1.
 */
function topDerivative(residual, x, y, p, order) {
  const f = (v) => (order === 1 ? residual(x, y, v) : residual(x, y, p, v));
  let a = 0;
  let b = 1;
  let fa = f(a);
  let fb = f(b);
  for (let k = 0; k < 60 && Math.abs(fb) > 1e-13; k++) {
    const m = b - (fb * (b - a)) / (fb - fa);
    [a, fa] = [b, fb];
    b = m;
    fb = f(b);
  }
  return b;
}

function solve(check, steps = 600) {
  const [[x0, y0], second] = check.initial;
  const order = second && second[2] === 1 && second[0] === x0 ? 2 : 1;
  const v0 = order === 2 ? second[1] : 0;
  const cache = new Map();
  return (x) => {
    const key = x.toFixed(9);
    if (cache.has(key)) return cache.get(key);
    const h = (x - x0) / steps;
    let X = x0;
    let Y = y0;
    let V = v0;
    const F = (X, Y, V) =>
      order === 1
        ? [topDerivative(check.residual, X, Y, 0, 1), 0]
        : [V, topDerivative(check.residual, X, Y, V, 2)];
    for (let i = 0; i < steps && h !== 0; i++) {
      const k1 = F(X, Y, V);
      const k2 = F(X + h / 2, Y + (h * k1[0]) / 2, V + (h * k1[1]) / 2);
      const k3 = F(X + h / 2, Y + (h * k2[0]) / 2, V + (h * k2[1]) / 2);
      const k4 = F(X + h, Y + h * k3[0], V + h * k3[1]);
      Y += (h * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0])) / 6;
      V += (h * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])) / 6;
      X += h;
    }
    cache.set(key, Y);
    return Y;
  };
}

module.exports = { solve };
