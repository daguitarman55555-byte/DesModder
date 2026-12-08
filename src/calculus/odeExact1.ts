/**
 * First-order initial value problems y′ = f(x, y), y(x₀) = y₀, by the
 * textbook substitutions, for the rows the general first-order solver
 * (ode.ts) cannot finish:
 *
 * - **linear** y′ + P y = F, by the integrating factor;
 * - **separable** f = P(x)Q(y), where P may hold ⌊x⌋: then ∫P is a finite
 *   sum up to ⌊x⌋ plus the last part interval, summed in closed form when the
 *   series engine can (dailyintegral's arctan(1/(n² + n + 1)) telescopes);
 * - **Bernoulli** a(x)y + b(x)yⁿ, by v = y¹⁻ⁿ;
 * - **homogeneous** F(y/x), by v = y/x, and the shifted kind
 *   (a₁x + b₁y + c₁)/(a₂x + b₂y + c₂) moved to where the lines cross;
 * - **F(ax + by)**, by u = ax + by;
 * - **Riccati** a y² + b y + c with a particular solution kxᵐ, by y = yₚ + 1/v.
 *
 * The caller checks the answer against the equation and the trace.
 */
import { integrate } from "./integrate";
import { sumInClosedForm } from "./summation";
import { tools } from "./pdeExact";
import {
  add,
  call,
  constantValue,
  dependsOn,
  differentiate,
  divide,
  evaluate,
  fold,
  id,
  mapChildNodes,
  multiply,
  negative,
  nodeCount,
  number,
  power,
  replaceIdentifier,
  rebuildSum,
  replaceSubtree,
  subtract,
  topLevelTerms,
  type Node,
} from "../symbolic";

const { tidy, solveFor, dropAbs, rationalOf, separate } = tools;

const at = (node: Node, bind: Record<string, number>) => evaluate(node, bind);

/** a/(b/c) as ac/b and (a/b)/c as a/(bc), so 1/(1/v) integrates as v. */
export function flat(node: Node): Node {
  if (node.type !== "BinaryOperator") return node;
  const left = flat(node.left);
  const right = flat(node.right);
  if (node.name === "Divide") {
    if (right.type === "BinaryOperator" && right.name === "Divide")
      return flat(fold(divide(multiply(left, right.right), right.left)));
    if (left.type === "BinaryOperator" && left.name === "Divide")
      return flat(fold(divide(left.left, multiply(left.right, right))));
  }
  return { ...node, left, right };
}

/**
 * f(x) with every eᵏˣ written wᵏ for w = e^{sx}, s = ±1; undefined when x
 * appears other than through e^{kx}, sinh, cosh.
 */
function inExponentials(
  f: Node,
  xs: string,
  s: number,
  keepX = false
): Node | undefined {
  const w = id("w");
  const rec = (node: Node): Node => {
    if (!dependsOn(node, xs)) return node;
    if (node.type === "Identifier") {
      if (keepX) return node;
      throw new Error("bare x");
    }
    if (
      node.type === "FunctionCall" &&
      node.args.length === 1 &&
      (node.callee.symbol === "sinh" || node.callee.symbol === "cosh")
    ) {
      const [A] = node.args;
      const plus = power(id("e"), A);
      const minus = power(id("e"), negative(A));
      const sum =
        node.callee.symbol === "sinh"
          ? subtract(plus, minus)
          : add(plus, minus);
      return rec(divide(sum, number(2)));
    }
    if (
      node.type === "BinaryOperator" &&
      node.name === "Exponent" &&
      node.left.type === "Identifier" &&
      node.left.symbol === "e"
    ) {
      let k = 0;
      const rest: { value: Node; negated: boolean }[] = [];
      for (const { term, negated } of topLevelTerms(node.right)) {
        const dt = constantValue(fold(differentiate(term, xs)));
        const constPart =
          dt === undefined
            ? undefined
            : fold(subtract(term, multiply(number(dt), id(xs))));
        if (dt !== undefined && constPart && !dependsOn(constPart, xs)) {
          k += negated ? -dt : dt;
          if (constantValue(constPart) !== 0)
            rest.push({ value: constPart, negated });
        } else rest.push({ value: rec(term), negated });
      }
      const wk = k === 0 ? number(1) : power(w, number(s * k));
      return rest.length ? multiply(wk, power(id("e"), rebuildSum(rest))) : wk;
    }
    return mapChildNodes(node, rec);
  };
  try {
    return rec(f);
  } catch {
    return undefined;
  }
}

/**
 * f with its exponentials cancelled: x eˣ·(eˣ/x)/e^{2x} is 1. Each eᵏˣ is
 * written wᵏ, folded, and written back; kept only when it agrees with f and
 * is smaller.
 */
export function cancelExponentials(f: Node, xs: string): Node {
  const g = inExponentials(f, xs, 1, true);
  if (!g) return f;
  let back: Node;
  try {
    back = tidy(
      replaceIdentifier(tidy(flat(fold(g))), "w", power(id("e"), id(xs)))
    );
  } catch {
    return f;
  }
  const same = [0.37, 0.81, 1.43, 2.2].every((x) => {
    const a = at(f, { [xs]: x });
    const b = at(back, { [xs]: x });
    return (
      (!Number.isFinite(a) && !Number.isFinite(b)) ||
      Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a))
    );
  });
  return same && nodeCount(back) < nodeCount(f) ? back : f;
}

/**
 * ∫f dx for a trigonometric polynomial: f = a₀ + Σ aₖcos kx + bₖsin kx,
 * its coefficients read from samples and kept only when all are rational and
 * the sum reproduces f. sin 3x·cos³x, which needs product-to-sum by hand,
 * is (sin 6x + 2 sin 4x + 3 sin 2x)/8 term by term.
 */
function trigPolynomialIntegral(f: Node, xs: string): Node | undefined {
  const N = 64;
  const K = 12;
  const pts = Array.from({ length: N }, (_, i) => (2 * Math.PI * i) / N);
  const vals = pts.map((x) => at(f, { [xs]: x }));
  if (!vals.every(Number.isFinite)) return undefined;
  const terms: Node[] = [];
  const x = id(xs);
  const coef = (v: number) => {
    if (Math.abs(v) < 1e-10) return null;
    const r = rationalOf(v);
    return r ? divide(number(Number(r.n)), number(Number(r.d))) : undefined;
  };
  const a0 = coef(vals.reduce((s, v) => s + v, 0) / N);
  if (a0 === undefined) return undefined;
  if (a0) terms.push(multiply(a0, x));
  const fourier: [number, number, number][] = [];
  for (let k = 1; k <= K; k++) {
    let a = 0;
    let b = 0;
    pts.forEach((t, i) => {
      a += vals[i] * Math.cos(k * t);
      b += vals[i] * Math.sin(k * t);
    });
    [a, b] = [(2 * a) / N, (2 * b) / N];
    fourier.push([k, a, b]);
    const ca = coef(a);
    const cb = coef(b);
    if (ca === undefined || cb === undefined) return undefined;
    const kx = k === 1 ? x : multiply(number(k), x);
    // ∫cos kx = sin kx / k, ∫sin kx = −cos kx / k.
    if (ca) terms.push(divide(multiply(ca, call("sin", kx)), number(k)));
    if (cb)
      terms.push(negative(divide(multiply(cb, call("cos", kx)), number(k))));
  }
  // Off the sample grid too, so a non-trigonometric f is not mistaken.
  const a0v = vals.reduce((s, v) => s + v, 0) / N;
  const ok = [0.31, 1.7, 2.9, 4.4, 5.83].every((t) => {
    const want = at(f, { [xs]: t });
    const got = fourier.reduce(
      (s, [k, a, b]) => s + a * Math.cos(k * t) + b * Math.sin(k * t),
      a0v
    );
    return Math.abs(want - got) <= 1e-9 * (1 + Math.abs(want));
  });
  if (!ok || !terms.length) return undefined;
  return fold(terms.reduce((s, t) => add(s, t)));
}

/**
 * ∫f dx, and when the integrator gives up and x enters only through
 * exponentials, by w = e^{±x}: ∫ e^{−e^{−x}}(…)e^{−2x} dx is ∫ e^{−w}·poly dw.
 */
export function integrateX(f: Node, xs: string): Node {
  try {
    return integrate(f, xs);
  } catch (error) {
    for (const s of [-1, 1]) {
      const g = inExponentials(f, xs, s);
      if (!g) continue;
      try {
        // dx = dw/(s w).
        const G = integrate(tidy(divide(g, multiply(number(s), id("w")))), "w");
        return replaceIdentifier(
          G,
          "w",
          power(id("e"), s === 1 ? id(xs) : negative(id(xs)))
        );
      } catch {
        continue;
      }
    }
    const trig = trigPolynomialIntegral(f, xs);
    if (trig) return trig;
    throw error;
  }
}

/**
 * ∫ from x₀ to x of h(⌊t⌋) dt, when x enters P only through ⌊x⌋: the sum of
 * h(n) over the whole intervals, plus the part interval at each end.
 */
function floorIntegral(P: Node, xs: string, x0: Node): Node | undefined {
  const floorX = call("floor", id(xs));
  const h = replaceSubtree(P, floorX, id("n"));
  if (dependsOn(h, xs) || !dependsOn(P, xs)) return undefined;
  const x0v = at(x0, {});
  const a = Math.floor(x0v);
  const hAt = (n: Node) => replaceIdentifier(h, "n", n);
  let S: Node;
  try {
    S = sumInClosedForm(h, "n", a, subtract(id("m"), number(1))).value;
  } catch {
    return undefined;
  }
  const whole = replaceIdentifier(S, "m", floorX);
  const tail = multiply(subtract(id(xs), floorX), hAt(floorX));
  const head = multiply(subtract(x0, number(a)), hAt(number(a)));
  return subtract(add(whole, tail), head);
}

/** ∫ from x₀ to x of P. */
function integralFrom(P: Node, xs: string, x0: Node): Node {
  const viaFloor = floorIntegral(P, xs, x0);
  if (viaFloor) return viaFloor;
  const H = integrateX(P, xs);
  return subtract(H, fold(replaceIdentifier(H, xs, x0)));
}

const nearOf = (x0: Node) => {
  const c = at(x0, {});
  return [c - 0.3, c - 0.1, c, c + 0.1, c + 0.3, c + 0.5];
};

/** y′ = F(x, y), y(x₀) = y₀: linear, or separable. */
export function firstOrder(
  F: Node,
  xs: string,
  ys: string,
  x0: Node,
  y0: Node
): Node | undefined {
  const atX0 = (n: Node) => fold(replaceIdentifier(n, xs, x0));
  const dF = fold(differentiate(F, ys));
  if (!dependsOn(dF, ys)) {
    const P = fold(negative(dF));
    const f = fold(replaceIdentifier(F, ys, number(0)));
    if (!dependsOn(P, ys) && constantValue(P) !== 0) {
      const M = tidy(power(id("e"), dropAbs(integrate(P, xs), xs, nearOf(x0))));
      let top: Node = multiply(y0, atX0(M));
      if (constantValue(f) !== 0) {
        const I = integrateX(tidy(multiply(M, f)), xs);
        top = add(top, subtract(I, atX0(I)));
      }
      // 1/e^{A} as e^{−A}, so the answer reads e^{2x}(…), not (…)/e^{−2x}.
      if (
        M.type === "BinaryOperator" &&
        M.name === "Exponent" &&
        M.left.type === "Identifier" &&
        M.left.symbol === "e"
      )
        return multiply(tidy(power(id("e"), negative(M.right))), top);
      return divide(top, M);
    }
    if (constantValue(P) === 0) return add(y0, integralFrom(f, xs, x0));
  }
  const parts = separate(F, xs, ys);
  if (!parts) return undefined;
  const G = integrate(flat(tidy(divide(number(1), parts.Qt))), ys);
  const rhs = add(
    at(replaceIdentifier(G, ys, y0), {}) === 0
      ? number(0)
      : fold(replaceIdentifier(G, ys, y0)),
    integralFrom(parts.P, xs, x0)
  );
  return solveFor(G, ys, rhs);
}

// ---- substitutions -----------------------------------------------------------

const X = "x";
const Y = "y";

interface IVP {
  f: Node;
  x0: Node;
  y0: Node;
}

/**
 * A coefficient read off numerically, as k·xᵐ when it is one, so that
 * (f(2) − 2f(1))/(√2 − 2) comes out x and not a tangle of surds.
 */
function snap(node: Node): Node {
  const xs = [0.7, 1.3, 2.1];
  for (const m of [0, 1, 2, -1, 3, -2]) {
    const ks = xs.map((x) => at(node, { x }) / x ** m);
    if (!ks.every((k) => Math.abs(k - ks[0]) <= 1e-9 * (1 + Math.abs(k))))
      continue;
    const r = rationalOf(ks[0]);
    if (!r) break;
    const k = divide(number(Number(r.n)), number(Number(r.d)));
    return fold(m === 0 ? k : multiply(k, power(id(X), number(m))));
  }
  return tidy(node);
}

/** f = a(x)y + b(x)yⁿ: v = y¹⁻ⁿ is linear. */
function bernoulli({ f, x0, y0 }: IVP): Node | undefined {
  const xsamples = [0.7, 1.3, 2.1];
  for (const n of [2, 3, -1, 0.5, -2, 1 / 3, 4]) {
    const b = fold(
      divide(
        subtract(
          replaceIdentifier(f, Y, number(2)),
          multiply(number(2), replaceIdentifier(f, Y, number(1)))
        ),
        number(2 ** n - 2)
      )
    );
    const a = fold(subtract(replaceIdentifier(f, Y, number(1)), b));
    const fits = xsamples.every((x) =>
      [0.5, 3, 1.7].every((y) => {
        const want = at(f, { x, y });
        const got = at(a, { x }) * y + at(b, { x }) * y ** n;
        return Math.abs(want - got) <= 1e-9 * (1 + Math.abs(want));
      })
    );
    if (!fits || xsamples.every((x) => at(b, { x }) === 0)) continue;
    // v′ = (1 − n)(a v + b), v(x₀) = y₀^{1−n}.
    const k = number(1 - n);
    const vf = fold(multiply(k, add(multiply(snap(a), id("v")), snap(b))));
    const v0 = fold(power(y0, k));
    const V = firstOrder(vf, X, "v", x0, v0);
    if (!V) return undefined;
    return power(V, divide(number(1), k));
  }
  return undefined;
}

/** f(tx, ty) = f(x, y): v = y/x is separable. */
function homogeneous({ f, x0, y0 }: IVP): Node | undefined {
  const scaled = (s: number) =>
    [
      [0.7, 1.3],
      [1.9, 0.4],
    ].every(([x, y]) => {
      const a = at(f, { x, y });
      const b = at(f, { x: s * x, y: s * y });
      return Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a));
    });
  if (!scaled(2.3) || !scaled(0.6)) return undefined;
  // x v′ = F(v) − v, F(v) = f(1, v).
  const Fv = fold(
    replaceIdentifier(replaceIdentifier(f, X, number(1)), Y, id("v"))
  );
  const slope = fold(divide(tidy(subtract(Fv, id("v"))), id(X)));
  const v0 = fold(divide(y0, x0));
  const V = firstOrder(slope, X, "v", x0, v0);
  return V && multiply(id(X), V);
}

/** f = (a₁x + b₁y + c₁)/(a₂x + b₂y + c₂): moved to where the lines cross. */
function shiftedHomogeneous(ivp: IVP): Node | undefined {
  const { f, x0, y0 } = ivp;
  if (f.type !== "BinaryOperator" || f.name !== "Divide") return undefined;
  const affine = (n: Node) => {
    const c = at(n, { x: 0, y: 0 });
    const a = at(n, { x: 1, y: 0 }) - c;
    const b = at(n, { x: 0, y: 1 }) - c;
    const ok = [
      [0.7, 1.9],
      [-1.3, 0.4],
    ].every(([x, y]) => Math.abs(at(n, { x, y }) - (a * x + b * y + c)) < 1e-9);
    return ok ? [a, b, c] : undefined;
  };
  const top = affine(f.left);
  const bottom = affine(f.right);
  if (!top || !bottom) return undefined;
  const [a1, b1, c1] = top;
  const [a2, b2, c2] = bottom;
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-12 || (c1 === 0 && c2 === 0)) return undefined;
  const h = rationalOf((-c1 * b2 + c2 * b1) / det);
  const k = rationalOf((-a1 * c2 + a2 * c1) / det);
  if (!h || !k) return undefined;
  const hn = divide(number(Number(h.n)), number(Number(h.d)));
  const kn = divide(number(Number(k.n)), number(Number(k.d)));
  // X = x − h, Y = y − k: dY/dX = f(X + h, Y + k), homogeneous.
  const moved = fold(
    replaceIdentifier(
      replaceIdentifier(f, X, add(id(X), hn)),
      Y,
      add(id(Y), kn)
    )
  );
  const inner = homogeneous({
    f: moved,
    x0: fold(subtract(x0, hn)),
    y0: fold(subtract(y0, kn)),
  });
  if (!inner) return undefined;
  return add(replaceIdentifier(inner, X, subtract(id(X), hn)), kn);
}

/** f = F(ax + by): u = ax + by has u′ = a + b F(u). */
function linearArgument({ f, x0, y0 }: IVP): Node | undefined {
  const fx = fold(differentiate(f, X));
  const fy = fold(differentiate(f, Y));
  const pts = [
    [0.3, 0.8],
    [1.1, -0.4],
    [2.2, 1.5],
  ];
  const ratios = pts.map(([x, y]) => at(fx, { x, y }) / at(fy, { x, y }));
  if (
    !ratios.every((r) => Number.isFinite(r) && Math.abs(r - ratios[0]) < 1e-9)
  )
    return undefined;
  const r = rationalOf(ratios[0]);
  if (!r || r.n === 0n) return undefined;
  // u = r x + y; F(u) = f(0, u).
  const rn = divide(number(Number(r.n)), number(Number(r.d)));
  const Fu = fold(
    replaceIdentifier(replaceIdentifier(f, X, number(0)), Y, id("u"))
  );
  const slope = fold(add(rn, Fu));
  const u0 = fold(add(multiply(rn, x0), y0));
  const U = firstOrder(slope, X, "u", x0, u0);
  return U && subtract(U, multiply(rn, id(X)));
}

/** f = a y² + b y + c with a particular kxᵐ: y = yₚ + 1/v, v linear. */
function riccati({ f, x0, y0 }: IVP): Node | undefined {
  const d2 = fold(differentiate(differentiate(f, Y), Y));
  if (dependsOn(d2, Y) || constantValue(d2) === 0) return undefined;
  const a = fold(divide(d2, number(2)));
  const b = fold(
    subtract(differentiate(f, Y), multiply(number(2), multiply(a, id(Y))))
  );
  const bx = fold(replaceIdentifier(b, Y, number(0)));
  for (const m of [-1, 0, 1, 2, -2]) {
    // k from the residual at one x, checked at others.
    const res = (k: number, x: number) => {
      const yp = k * x ** m;
      return m * k * x ** (m - 1) - at(f, { x, y: yp });
    };
    for (const guess of [-3, -2, -1, -0.5, 0.5, 1, 2, 3]) {
      let k = guess;
      for (let i = 0; i < 60; i++) {
        const h = 1e-7;
        const r0 = res(k, 1.3);
        const d = (res(k + h, 1.3) - r0) / h;
        if (!Number.isFinite(d) || d === 0) break;
        k -= r0 / d;
      }
      const kq = rationalOf(k);
      if (!kq || ![0.6, 1.7, 2.4].every((x) => Math.abs(res(k, x)) < 1e-8))
        continue;
      const kn = divide(number(Number(kq.n)), number(Number(kq.d)));
      const yp = fold(multiply(kn, power(id(X), number(m))));
      // v′ = −(2a yₚ + b) v − a.
      const vf = fold(
        subtract(
          multiply(
            negative(add(multiply(number(2), multiply(a, yp)), bx)),
            id("v")
          ),
          a
        )
      );
      const gap = fold(subtract(y0, replaceIdentifier(yp, X, x0)));
      if (constantValue(gap) === 0) return yp;
      const V = firstOrder(vf, X, "v", x0, fold(divide(number(1), gap)));
      return V && add(yp, divide(number(1), V));
    }
  }
  return undefined;
}

const METHODS: [string, (p: IVP) => Node | undefined][] = [
  ["linear or separable", ({ f, x0, y0 }) => firstOrder(f, X, Y, x0, y0)],
  ["Bernoulli: v = y^{1−n} is linear", bernoulli],
  ["homogeneous: v = y/x is separable", homogeneous],
  ["shifted to where the lines cross, then homogeneous", shiftedHomogeneous],
  ["u = ax + by is separable", linearArgument],
  ["Riccati from a particular solution kx^m", riccati],
];

/**
 * Candidate solutions of y′ = f(x, y), y(x₀) = y₀, in x and y, best first.
 * Not checked here: the caller holds each to the trace and the row.
 */
export function firstOrderCandidates(
  f: Node,
  names: { x: string; y: string },
  x0: Node,
  y0: Node
): { value: Node; method: string }[] {
  if (names.y === X || names.x === Y) return [];
  let g = f;
  if (names.x !== X) g = replaceIdentifier(g, names.x, id(X));
  if (names.y !== Y) g = replaceIdentifier(g, names.y, id(Y));
  const out: { value: Node; method: string }[] = [];
  for (const [method, solve] of METHODS)
    try {
      let value = solve({ f: fold(g), x0, y0 });
      if (!value) continue;
      value = tidy(value);
      if (names.x !== X) value = replaceIdentifier(value, X, id(names.x));
      out.push({ value, method });
    } catch {
      // Not this method.
    }
  return out;
}
export const forTesting = { METHODS };
