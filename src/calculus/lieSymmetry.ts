/**
 * First-order equations y′ = f(x, y) by Lie's method: find a symmetry, move
 * to canonical coordinates, integrate once.
 *
 * A symmetry is a flow X = ξ∂ₓ + η∂ᵧ that maps solutions to solutions. Every
 * textbook substitution is one: homogeneous equations have the scaling
 * ξ = x, η = y (and the "shifted homogeneous" ones a scaling about the point
 * where their two lines cross); y′ = F(ax + by) has the translation ξ = b,
 * η = −a; an equation linear in x as a function of y has the shear ξ = y.
 * So instead of a list of substitutions, one method:
 *
 * 1. **Find a symmetry.** ξ and η are taken affine — ξ = a₁ + a₂x + a₃y,
 *    η = b₁ + b₂x + b₃y — and the linearized symmetry condition
 *
 *        η_x + (η_y − ξ_x) f − ξ_y f² − ξ f_x − η f_y = 0
 *
 *    is linear in the six constants. It must hold at every point, so it is
 *    imposed at a dozen points and the null space of that linear system read
 *    off; each candidate is snapped to small rationals and then checked at
 *    fresh points, so a symmetry is kept only when it is one.
 * 2. **Canonical coordinates** (r, s) with X r = 0, X s = 1: for a scaling
 *    about (p, q), r = (y − q)/(x − p)ᵏ and s = ln|x − p|; for a translation
 *    r = βx − αy and s = x/α; for a shear r = y and s = x/ξ.
 * 3. **One quadrature.** In those coordinates the equation is
 *    ds/dr = G(r), with no s in it, and G is read with x fixed, since it
 *    cannot depend on x. So s = ∫G dr + C, an exact antiderivative, and
 *    the solution is s − S(r) = its value at the initial point, solved for y
 *    where that inverts.
 */
import {
  add,
  asRatio,
  call,
  constantValue,
  dependsOn,
  differentiate,
  divide,
  evaluate,
  expand,
  fold,
  id,
  mapChildNodes,
  multiply,
  negative,
  number,
  power,
  replaceIdentifier,
  sameTree,
  subtract,
  visit,
  type Node,
} from "../symbolic";
import { integrate, linearIn } from "./integrate";
import { tools } from "./pdeExact";

const { tidy, solveFor, signedAt: signed } = tools;

/** ξ = a₁ + a₂x + a₃y, η = b₁ + b₂x + b₃y. */
type Symmetry = [number, number, number, number, number, number];

export interface LieSolution {
  /** y = … where the relation inverts. */
  explicit?: Node;
  /** Φ(x, y) = c, always. */
  relation: { left: Node; right: Node };
  /** The relation repeats in y, so it draws other solutions too. */
  periodic: boolean;
  method: string;
}

const X = "x";
const Y = "y";

/** The fraction p/q with q <= 64 nearest to v, by continued fractions. */
function fraction(v: number): [number, number] | undefined {
  let [h0, h1, k0, k1] = [0, 1, 1, 0];
  let x = v;
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(x);
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > 64) return undefined;
    if (Math.abs(h1 / k1 - v) < 1e-9 * (1 + Math.abs(v))) return [h1, k1];
    if (x - a < 1e-12) return undefined;
    x = 1 / (x - a);
  }
  return undefined;
}

function rationalNode(v: number): Node {
  const q = fraction(v);
  if (!q) return number(v);
  return q[1] === 1 ? number(q[0]) : divide(number(q[0]), number(q[1]));
}

/** The null space of an m×n matrix, by elimination with partial pivoting. */
function nullSpace(rows: number[][], n: number): number[][] {
  const m = rows.map((r) => [...r]);
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < n && row < m.length; col++) {
    let best = row;
    for (let i = row + 1; i < m.length; i++)
      if (Math.abs(m[i][col]) > Math.abs(m[best][col])) best = i;
    const scale = Math.max(...m.map((r) => Math.abs(r[col])), 1e-300);
    if (Math.abs(m[best][col]) < 1e-9 * scale) continue;
    [m[row], m[best]] = [m[best], m[row]];
    const p = m[row][col];
    for (let j = 0; j < n; j++) m[row][j] /= p;
    for (let i = 0; i < m.length; i++)
      if (i !== row && m[i][col] !== 0) {
        const k = m[i][col];
        for (let j = 0; j < n; j++) m[i][j] -= k * m[row][j];
      }
    pivots.push(col);
    row++;
  }
  const free = [...Array(n).keys()].filter((c) => !pivots.includes(c));
  return free.map((f) => {
    const v = Array<number>(n).fill(0);
    v[f] = 1;
    pivots.forEach((c, i) => {
      v[c] = -m[i][f];
    });
    return v;
  });
}

/** Snapped to small rationals, or undefined when a component is not one. */
function snapped(v: number[]): number[] | undefined {
  const big = Math.max(...v.map(Math.abs));
  const out: number[] = [];
  for (const c of v) {
    const r = c / big;
    const q = fraction(Math.abs(r) < 1e-10 ? 0 : r);
    if (!q) return undefined;
    out.push(q[0] / q[1]);
  }
  return out;
}

/** The affine symmetries of y′ = f, checked at fresh points. */
function symmetries(f: Node, near: [number, number]): Symmetry[] {
  const fx = fold(differentiate(f, X));
  const fy = fold(differentiate(f, Y));
  // The six columns of the condition, one per constant.
  const columns = (x: number, y: number): number[] | undefined => {
    const b = { [X]: x, [Y]: y };
    const F = evaluate(f, b);
    const Fx = evaluate(fx, b);
    const Fy = evaluate(fy, b);
    const row = [
      -Fx,
      -F - x * Fx,
      -F * F - y * Fx,
      -Fy,
      1 - x * Fy,
      F - y * Fy,
    ];
    return row.every(Number.isFinite) ? row : undefined;
  };
  const points = (seed: number) => {
    const out: number[][] = [];
    for (let i = 0; out.length < 14 && i < 80; i++) {
      const x = near[0] + 0.37 * Math.sin(seed + 1.7 * i) + 0.11 * i * 0.05;
      const y = near[1] + 0.41 * Math.cos(seed + 2.3 * i) + 0.07 * i * 0.05;
      const row = columns(x, y);
      if (row) out.push(row);
    }
    return out;
  };
  const rows = points(0.3);
  if (rows.length < 10) return [];
  const check = points(5.1);
  const typical = Math.max(1, ...rows.flat().map(Math.abs));
  const found: Symmetry[] = [];
  // When an equation has several symmetries (x+y−3 over x−y+1 has a scaling
  // and a rotation about the same point) the null space is a plane, and a
  // basis vector of it can be a blend no coordinates are written for. So the
  // null space is taken again inside each family that has them.
  for (const zeros of FAMILIES) {
    const pinned = zeros.map((i) =>
      Array.from({ length: 6 }, (_, j) => (i === j ? typical : 0))
    );
    for (const raw of nullSpace([...rows, ...pinned], 6)) {
      const v = snapped(raw);
      if (!v) continue;
      const holds = check.every((row) => {
        const value = row.reduce((s, c, i) => s + c * v[i], 0);
        const size = row.reduce((s, c, i) => s + Math.abs(c * v[i]), 0);
        return Math.abs(value) <= 1e-8 * (1 + size);
      });
      if (holds) found.push(v as Symmetry);
    }
  }
  return found;
}

/**
 * The coefficients each family sets to zero, in the order tried: translations
 * (ξ, η constant), shears (η = 0, ξ free of x), scalings (no mixing of x and
 * y), then any affine flow.
 */
const FAMILIES: number[][] = [[1, 2, 4, 5], [1, 3, 4, 5], [2, 4], []];

interface Canonical {
  r: Node;
  s: Node;
  /** y from r and x, when r can be solved for y. */
  yOf?: (r: Node) => Node;
  /** A point (x, y) in terms of r with x fixed, to read G(r). */
  at: (r: Node) => [Node, Node];
  name: string;
}

/** Canonical coordinates for an affine symmetry, in the cases that have them. */
function canonical(v: Symmetry, x0: number): Canonical | undefined {
  const [a1, a2, a3, b1, b2, b3] = v;
  const x = id(X);
  const y = id(Y);
  const zero = (c: number) => Math.abs(c) < 1e-12;
  const n = rationalNode;
  // Translation: ξ = α, η = β.
  if ([a2, a3, b2, b3].every(zero)) {
    if (zero(a1)) {
      // ξ = 0, η = β: f does not depend on y.
      return {
        r: x,
        s: divide(y, n(b1)),
        at: (r) => [r, number(0)],
        name: "a translation in y",
      };
    }
    const r = fold(subtract(multiply(n(b1), x), multiply(n(a1), y)));
    return {
      r,
      s: divide(x, n(a1)),
      yOf: (R) => fold(divide(subtract(multiply(n(b1), x), R), n(a1))),
      at: (R) => [number(0), fold(divide(negative(R), n(a1)))],
      name: "the translation along a straight line",
    };
  }
  // A shear: η = 0, ξ = a₁ + a₃y (no x in it).
  if (zero(a2) && zero(b1) && zero(b2) && zero(b3)) {
    const xi = fold(add(n(a1), multiply(n(a3), y)));
    return {
      r: y,
      s: divide(x, xi),
      at: (R) => [number(0), R],
      name: "a shear in x",
    };
  }
  // A scaling about a centre: ξ = a₂(x − p), η = b₃(y − q), no mixing.
  if (zero(a3) && zero(b2) && !zero(a2)) {
    const p = -a1 / a2;
    const k = b3 / a2;
    const q = zero(b3) ? undefined : -b1 / b3;
    if (q === undefined && !zero(b1)) return undefined;
    // |x − p|, written without bars on the side the start is on.
    const side = x0 - p >= 0 ? 1 : -1;
    const X0 = fold(side > 0 ? subtract(x, n(p)) : subtract(n(p), x));
    const Yq = fold(subtract(y, n(q ?? 0)));
    const Xk = zero(k) ? number(1) : power(X0, n(k));
    const r = fold(divide(Yq, Xk));
    const lnX = call("ln", X0);
    return {
      r,
      s: divide(lnX, n(a2)),
      yOf: (R) => fold(add(multiply(R, Xk), n(q ?? 0))),
      at: (R) => [n(p + side), fold(add(R, n(q ?? 0)))],
      name:
        zero(p) && zero(q ?? 0)
          ? "the scaling x → λx, y → λᵏy"
          : "a scaling about the point where the lines cross",
    };
  }
  return undefined;
}
/**
 * ∫G dr, with G put over one bar when it is not integrable as it stands: the
 * substitution leaves fractions inside fractions, which no rule reads as the
 * rational function they are.
 */
function antiderivative(G: Node, r: string): Node {
  try {
    return integrate(G, r);
  } catch (error) {
    const { numerator, denominator } = asRatio(G);
    const flat = divide(
      fold(expand(numerator).node),
      fold(expand(denominator).node)
    );
    if (sameTree(flat, G)) throw error;
    return integrate(flat, r);
  }
}

const PERIODIC = new Set(["sin", "cos", "tan", "cot", "sec", "csc"]);

function periodicIn(node: Node, v: string): boolean {
  let found = false;
  visit(node, (n) => {
    if (
      n.type === "FunctionCall" &&
      PERIODIC.has(n.callee.symbol) &&
      n.args.some((a) => dependsOn(a, v))
    )
      found = true;
  });
  return found;
}

/**
 * arctan of a Möbius function g = (ax + b)/(cx + d) jumps by π where g has
 * its pole, so a formula through it stops being the solution there: the
 * tangent half-angle substitution leaves y′ = sin(x + y) as
 * 2arctan(x/(2 − x)) − x, which fails past x = 2. By the tangent subtraction
 * formula, tan(arctan g − φ) = (g − tan φ)/(1 + g tan φ), and tan φ = −c/a
 * makes that linear: h = ((a² + c²)x + ab + cd)/(ad − bc). So
 * arctan g = K + arctan h, K a constant fixed at the start, and arctan h is
 * continuous for every x: 2arctan(x − 1) + π/2 − x, the whole solution.
 */
function continuousArctan(node: Node, x0: number): Node {
  const inner = mapChildNodes(node, (n) => continuousArctan(n, x0));
  if (
    inner.type !== "FunctionCall" ||
    inner.callee.symbol !== "arctan" ||
    inner.args.length !== 1
  )
    return inner;
  const [g] = inner.args;
  const { numerator, denominator } = asRatio(g);
  const top = linearIn(fold(expand(numerator).node), X);
  const bottom = linearIn(fold(expand(denominator).node), X);
  if (!top || !bottom || constantValue(bottom.a) === 0) return inner;
  const [a, b, c, d] = [top.a, top.b, bottom.a, bottom.b].map((n) =>
    evaluate(n, {})
  );
  const det = a * d - b * c;
  if (![a, b, c, d].every(Number.isFinite) || a === 0 || det === 0)
    return inner;
  const h = divide(
    add(
      multiply(
        fold(add(multiply(top.a, top.a), multiply(bottom.a, bottom.a))),
        id(X)
      ),
      fold(add(multiply(top.a, top.b), multiply(bottom.a, bottom.b)))
    ),
    fold(subtract(multiply(top.a, bottom.b), multiply(top.b, bottom.a)))
  );
  const gAt = evaluate(g, { [X]: x0 });
  const K = Math.atan(gAt) - Math.atan(evaluate(h, { [X]: x0 }));
  const k = tools.rationalOf(K / Math.PI);
  if (!Number.isFinite(gAt) || !k) return inner;
  const constant = fold(
    multiply(divide(number(Number(k.n)), number(Number(k.d))), id("pi"))
  );
  return add(constant, call("arctan", fold(h)));
}

/** y(x₀) = y₀ and y′ = f(x, y) a little way along. */
function solves(y: Node, f: Node, x0: number, y0: number): boolean {
  const dy = fold(differentiate(y, X));
  if (Math.abs(evaluate(y, { [X]: x0 }) - y0) > 1e-9 * (1 + Math.abs(y0)))
    return false;
  return [0.01, 0.05, 0.1].every((h) => {
    const x = x0 + h;
    const yv = evaluate(y, { [X]: x });
    const slope = evaluate(dy, { [X]: x });
    const want = evaluate(f, { [X]: x, [Y]: yv });
    return (
      Number.isFinite(slope) &&
      Math.abs(slope - want) <= 1e-7 * (1 + Math.abs(want))
    );
  });
}

/** y′ = f(x, y) with y(x₀) = y₀ by a symmetry, or undefined. */
export function solveBySymmetry(
  f: Node,
  x0: Node,
  y0: Node
): LieSolution | undefined {
  const x0v = evaluate(x0, {});
  const y0v = evaluate(y0, {});
  if (!Number.isFinite(x0v) || !Number.isFinite(y0v)) return undefined;
  const R = "r_{lie}";
  let found: Symmetry[];
  try {
    found = symmetries(f, [x0v + 0.2, y0v + 0.15]);
  } catch {
    // f has no symbolic derivative, as ⌊x⌋ has none.
    return undefined;
  }
  for (const v of found) {
    const c = canonical(v, x0v);
    if (!c) continue;
    try {
      // ds/dr = (s_x + s_y f)/(r_x + r_y f), with x fixed.
      const top = add(
        fold(differentiate(c.s, X)),
        multiply(fold(differentiate(c.s, Y)), f)
      );
      const bottom = add(
        fold(differentiate(c.r, X)),
        multiply(fold(differentiate(c.r, Y)), f)
      );
      const [px, py] = c.at(id(R));
      const G = tidy(
        replaceIdentifier(replaceIdentifier(divide(top, bottom), X, px), Y, py)
      );
      // Its x-independence is the symmetry at work; checked, not assumed.
      const full = fold(divide(top, bottom));
      const agree = [0.13, 0.41, 0.77].every((t) => {
        const xv = x0v + t;
        const rv = evaluate(c.r, { [X]: xv, [Y]: y0v + t / 2 });
        const g1 = evaluate(full, { [X]: xv, [Y]: y0v + t / 2 });
        const g2 = evaluate(G, { [R]: rv });
        return (
          Number.isFinite(g1) && Math.abs(g1 - g2) <= 1e-8 * (1 + Math.abs(g1))
        );
      });
      if (!agree || dependsOn(G, X) || dependsOn(G, Y)) continue;
      const S = tidy(antiderivative(G, R));
      // s − S(r) = c.
      const left = tidy(subtract(c.s, replaceIdentifier(S, R, c.r)));
      // |c| of a constant written as ±c.
      const right = tidy(
        signed(replaceIdentifier(replaceIdentifier(left, X, x0), Y, y0), {})
      );
      if (!Number.isFinite(evaluate(right, {}))) continue;
      const method = `by ${c.name}: in canonical coordinates it is ds/dr = G(r), integrated once`;
      let explicit: Node | undefined;
      if (c.yOf && !dependsOn(c.s, Y)) {
        // S(r) = s − c, solved for r, then y from r. Along the solution
        // nothing inside a |…| changes sign, so each takes its sign at the
        // start, which picks the branch through (x₀, y₀).
        const r0 = evaluate(c.r, { [X]: x0v, [Y]: y0v });
        const rOf = solveFor(
          signed(S, { [R]: r0 }),
          R,
          tidy(subtract(c.s, right))
        );
        const y =
          rOf && tidy(continuousArctan(tidy(signed(c.yOf(rOf), {})), x0v));
        if (y && solves(y, f, x0v, y0v)) explicit = y;
      }
      // A relation periodic in y, as tan((x + y)/2) is, draws a copy of the
      // curve every period: other solutions, shown as if they were this one.
      const periodic = periodicIn(left, Y);
      if (!explicit && periodic) continue;
      return { explicit, relation: { left, right }, periodic, method };
    } catch {
      // Not integrable in closed form this way: the next symmetry.
    }
  }
  return undefined;
}
