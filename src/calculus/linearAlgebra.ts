/**
 * Linear algebra on matrices of any size, exact where the entries allow.
 *
 * Entries are symbolic nodes. When every entry is a rational number the work
 * moves to exact rational arithmetic (`rational.ts`): determinants, inverses,
 * row reduction, rank and the characteristic polynomial are then exact by
 * construction, never rounded. Entries with letters in them (a, k, λ, θ) stay
 * symbolic, and only what can be done without dividing by an expression that
 * might be zero is done to them: products, sums, cofactor determinants, and
 * the inverse as the adjugate over the determinant.
 *
 * Eigenvalues are the roots of the characteristic polynomial, factored over
 * Q (`factor.ts`): every rational and every quadratic-surd eigenvalue is
 * found exactly, and an irreducible cubic or worse is refused, not guessed.
 *
 * A function of a matrix, f(A) for f = exp(t·), (·)ⁿ or √·, comes from the
 * eigenvalues by Putzer's method,
 *
 *   f(A) = Σₖ f[λ₁, …, λₖ₊₁] Pₖ,   P₀ = I,  Pₖ = Pₖ₋₁(A − λₖI),
 *
 * with divided differences of f (confluent ones, f⁽ᵐ⁾/m!, where an
 * eigenvalue repeats). It needs no eigenvectors and holds for defective
 * matrices, which is why it is used instead of diagonalising. A real 2×2
 * matrix with complex eigenvalues τ ± iω takes the real form
 * f(A) = αI + β(A − τI) with α = Re f(τ + iω), β = Im f(τ + iω)/ω.
 */
import * as Q from "./rational";
import { factorOverQ, type QPoly } from "./factor";
import {
  add,
  call,
  collectLikeTerms,
  constantValue,
  differentiate,
  divide,
  expand,
  fold,
  id,
  multiply,
  negative,
  number,
  power,
  rationalNode,
  rationalOf,
  replaceIdentifier,
  subtract,
  type Node,
} from "../symbolic";

export type Matrix = Node[][];
type QMatrix = Q.Rational[][];

export class LinearAlgebraError extends Error {}

// ---- entries ------------------------------------------------------------------

/** Folded, and expanded and collected when that stays small. */
export function tidy(node: Node): Node {
  const folded = fold(node);
  try {
    return fold(collectLikeTerms(expand(folded).node));
  } catch {
    return folded;
  }
}

function toQ(node: Node): Q.Rational | undefined {
  const r = rationalOf(fold(node));
  if (!r || !Number.isSafeInteger(r.n) || !Number.isSafeInteger(r.d))
    return undefined;
  return Q.rational(BigInt(r.n), BigInt(r.d));
}

export function qNode(q: Q.Rational): Node {
  return rationalNode({ n: Number(q.n), d: Number(q.d) });
}

/** The matrix over Q, if every entry is a rational number. */
export function asQ(m: Matrix): QMatrix | undefined {
  const out: QMatrix = [];
  for (const row of m) {
    const r: Q.Rational[] = [];
    for (const e of row) {
      const q = toQ(e);
      if (!q) return undefined;
      r.push(q);
    }
    out.push(r);
  }
  return out;
}

const fromQ = (m: QMatrix): Matrix => m.map((r) => r.map(qNode));

// ---- shape ------------------------------------------------------------------------

export const rows = (m: Matrix) => m.length;
export const cols = (m: Matrix) => m[0]?.length ?? 0;
export const isSquare = (m: Matrix) => rows(m) === cols(m);

function needSquare(m: Matrix, what: string) {
  if (!isSquare(m))
    throw new LinearAlgebraError(
      `${what} needs a square matrix; this one is ${rows(m)}×${cols(m)}`
    );
}

export function identity(n: number): Matrix {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => number(i === j ? 1 : 0))
  );
}

// ---- arithmetic --------------------------------------------------------------------

export function plus(a: Matrix, b: Matrix, sign = 1): Matrix {
  if (rows(a) !== rows(b) || cols(a) !== cols(b))
    throw new LinearAlgebraError(
      `cannot add a ${rows(a)}×${cols(a)} matrix and a ${rows(b)}×${cols(b)} one`
    );
  return a.map((r, i) =>
    r.map((e, j) => tidy(sign > 0 ? add(e, b[i][j]) : subtract(e, b[i][j])))
  );
}

export function scale(m: Matrix, s: Node): Matrix {
  return m.map((r) => r.map((e) => tidy(multiply(s, e))));
}

export function times(a: Matrix, b: Matrix): Matrix {
  if (cols(a) !== rows(b))
    throw new LinearAlgebraError(
      `cannot multiply a ${rows(a)}×${cols(a)} matrix by a ${rows(b)}×${cols(b)} one`
    );
  const qa = asQ(a);
  const qb = asQ(b);
  if (qa && qb) return fromQ(timesQ(qa, qb));
  return a.map((r) =>
    b[0].map((_, j) =>
      tidy(r.map((e, k) => multiply(e, b[k][j])).reduce((s, t) => add(s, t)))
    )
  );
}

function timesQ(a: QMatrix, b: QMatrix): QMatrix {
  return a.map((r) =>
    b[0].map((_, j) =>
      r.reduce((s, e, k) => Q.add(s, Q.multiply(e, b[k][j])), Q.ZERO)
    )
  );
}

export function transpose(m: Matrix): Matrix {
  return m[0].map((_, j) => m.map((r) => r[j]));
}

export function trace(m: Matrix): Node {
  needSquare(m, "The trace");
  return tidy(m.map((r, i) => r[i]).reduce((s, e) => add(s, e)));
}

// ---- determinant, inverse, row reduction ---------------------------------------

function minor(m: Matrix, i: number, j: number): Matrix {
  return m
    .filter((_, r) => r !== i)
    .map((row) => row.filter((_, c) => c !== j));
}

function detQ(m: QMatrix): Q.Rational {
  const a = m.map((r) => [...r]);
  const n = a.length;
  let det = Q.ONE;
  for (let c = 0; c < n; c++) {
    const p = a.findIndex((r, i) => i >= c && !Q.isZero(r[c]));
    if (p < 0) return Q.ZERO;
    if (p !== c) {
      [a[p], a[c]] = [a[c], a[p]];
      det = Q.negate(det);
    }
    det = Q.multiply(det, a[c][c]);
    for (let r = c + 1; r < n; r++) {
      const f = Q.divide(a[r][c], a[c][c]);
      for (let k = c; k < n; k++)
        a[r][k] = Q.subtract(a[r][k], Q.multiply(f, a[c][k]));
    }
  }
  return det;
}

/** Cofactor expansion along the row or column with the most zeros. */
function detSym(m: Matrix): Node {
  const n = m.length;
  if (n === 1) return m[0][0];
  if (n === 2)
    return tidy(
      subtract(multiply(m[0][0], m[1][1]), multiply(m[0][1], m[1][0]))
    );
  if (n > 6) throw new LinearAlgebraError("too large to expand by cofactors");
  const zero = (e: Node) => constantValue(fold(e)) === 0;
  let best = 0;
  let bestZeros = -1;
  for (let i = 0; i < n; i++) {
    const z = m[i].filter(zero).length;
    if (z > bestZeros) [best, bestZeros] = [i, z];
  }
  let sum: Node | undefined;
  for (let j = 0; j < n; j++) {
    if (zero(m[best][j])) continue;
    let term: Node = multiply(m[best][j], detSym(minor(m, best, j)));
    if ((best + j) % 2) term = negative(term);
    sum = sum ? add(sum, term) : term;
  }
  return tidy(sum ?? number(0));
}

export function determinant(m: Matrix): Node {
  needSquare(m, "The determinant");
  const q = asQ(m);
  return q ? qNode(detQ(q)) : detSym(m);
}

function inverseQ(m: QMatrix): QMatrix {
  const n = m.length;
  const a = m.map((r, i) => [
    ...r,
    ...Array.from({ length: n }, (_, j) => (i === j ? Q.ONE : Q.ZERO)),
  ]);
  for (let c = 0; c < n; c++) {
    const p = a.findIndex((r, i) => i >= c && !Q.isZero(r[c]));
    if (p < 0) throw new LinearAlgebraError("the matrix is singular (det = 0)");
    [a[p], a[c]] = [a[c], a[p]];
    const d = a[c][c];
    a[c] = a[c].map((x) => Q.divide(x, d));
    for (let r = 0; r < n; r++) {
      if (r === c || Q.isZero(a[r][c])) continue;
      const f = a[r][c];
      a[r] = a[r].map((x, k) => Q.subtract(x, Q.multiply(f, a[c][k])));
    }
  }
  return a.map((r) => r.slice(n));
}

/** Cofactors, transposed. */
export function adjugate(m: Matrix): Matrix {
  needSquare(m, "The adjugate");
  const n = m.length;
  if (n === 1) return [[number(1)]];
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      const d = determinant(minor(m, j, i));
      return tidy((i + j) % 2 ? negative(d) : d);
    })
  );
}

export function inverse(m: Matrix): Matrix {
  needSquare(m, "The inverse");
  const q = asQ(m);
  if (q) return fromQ(inverseQ(q));
  const det = determinant(m);
  if (constantValue(fold(det)) === 0)
    throw new LinearAlgebraError("the matrix is singular (det = 0)");
  return adjugate(m).map((r) => r.map((e) => tidy(divide(e, det))));
}

function rrefQ(m: QMatrix): { reduced: QMatrix; rank: number } {
  const a = m.map((r) => [...r]);
  let rank = 0;
  for (let c = 0; c < (a[0]?.length ?? 0) && rank < a.length; c++) {
    const p = a.findIndex((r, i) => i >= rank && !Q.isZero(r[c]));
    if (p < 0) continue;
    [a[p], a[rank]] = [a[rank], a[p]];
    const d = a[rank][c];
    a[rank] = a[rank].map((x) => Q.divide(x, d));
    for (let r = 0; r < a.length; r++) {
      if (r === rank || Q.isZero(a[r][c])) continue;
      const f = a[r][c];
      a[r] = a[r].map((x, k) => Q.subtract(x, Q.multiply(f, a[rank][k])));
    }
    rank++;
  }
  return { reduced: a, rank };
}

function needQ(m: Matrix, what: string): QMatrix {
  const q = asQ(m);
  if (!q)
    throw new LinearAlgebraError(
      `${what} is worked out for matrices of numbers; this one has letters in it`
    );
  return q;
}

export function rref(m: Matrix): Matrix {
  return fromQ(rrefQ(needQ(m, "Row reduction")).reduced);
}

export function rank(m: Matrix): number {
  return rrefQ(needQ(m, "The rank")).rank;
}

// ---- characteristic polynomial and eigenvalues ---------------------------------

/** det(λI − A), lowest power first, by Faddeev–LeVerrier. */
export function characteristicQ(m: QMatrix): QPoly {
  const n = m.length;
  const c: Q.Rational[] = new Array(n + 1).fill(Q.ZERO);
  c[n] = Q.ONE;
  let M: QMatrix = m.map((r) => r.map(() => Q.ZERO));
  for (let k = 1; k <= n; k++) {
    M = timesQ(m, M).map((r, i) =>
      r.map((x, j) => (i === j ? Q.add(x, c[n - k + 1]) : x))
    );
    const AM = timesQ(m, M);
    let tr = Q.ZERO;
    for (let i = 0; i < n; i++) tr = Q.add(tr, AM[i][i]);
    c[n - k] = Q.negate(Q.divide(tr, Q.rational(BigInt(k))));
  }
  return c;
}

export interface Eigenvalue {
  node: Node;
  value: number;
}

const sqrtNode = (q: Q.Rational): Node => {
  // √(p/q) = √(pq)/q, with square factors taken out of pq.
  let radicand = q.n * q.d;
  let outside = 1n;
  for (let f = 2n; f * f <= radicand; f++)
    while (radicand % (f * f) === 0n) {
      radicand /= f * f;
      outside *= f;
    }
  const root =
    radicand === 1n
      ? number(Number(outside))
      : outside === 1n
        ? call("sqrt", number(Number(radicand)))
        : multiply(
            number(Number(outside)),
            call("sqrt", number(Number(radicand)))
          );
  return q.d === 1n ? root : divide(root, number(Number(q.d)));
};

/**
 * Every eigenvalue, repeated by multiplicity, smallest first; or a
 * LinearAlgebraError naming why not (complex, or a factor of degree 3+).
 */
export function eigenvalues(m: Matrix): Eigenvalue[] {
  needSquare(m, "Eigenvalues");
  const q = needQ(m, "Eigenvalues");
  const factors = factorOverQ(characteristicQ(q));
  if (!factors)
    throw new LinearAlgebraError(
      "the characteristic polynomial is too large to factor exactly"
    );
  const out: Eigenvalue[] = [];
  for (const f of factors) {
    if (f.length === 2) {
      const root = Q.negate(Q.divide(f[0], f[1]));
      out.push({ node: qNode(root), value: Q.toNumber(root) });
    } else if (f.length === 3) {
      // λ² + bλ + c, monic.
      const b = Q.divide(f[1], f[2]);
      const c = Q.divide(f[0], f[2]);
      const half = Q.divide(Q.negate(b), Q.rational(2n));
      const disc = Q.subtract(Q.multiply(half, half), c);
      if (Q.isNegative(disc))
        throw new LinearAlgebraError("the eigenvalues are complex");
      const r = sqrtNode(disc);
      const h = Q.toNumber(half);
      const rv = Math.sqrt(Q.toNumber(disc));
      out.push({ node: tidy(subtract(qNode(half), r)), value: h - rv });
      out.push({ node: tidy(add(qNode(half), r)), value: h + rv });
    } else
      throw new LinearAlgebraError(
        `the characteristic polynomial has an irreducible factor of degree ${f.length - 1}`
      );
  }
  return out.sort((a, b) => a.value - b.value);
}

// ---- functions of a matrix -------------------------------------------------------

/** f(λ) as a node in this variable, for divided differences. */
const Z = "z_{mf}";

export type MatrixFunction =
  | { kind: "exp"; scale: Node }
  | { kind: "power"; n: Node }
  | { kind: "sqrt" };

function body(f: MatrixFunction): Node {
  const z = id(Z);
  switch (f.kind) {
    case "exp":
      return call("exp", multiply(f.scale, z));
    case "power":
      return power(z, f.n);
    case "sqrt":
      return call("sqrt", z);
  }
}

/** f[x₀, …, xₖ], confluent where the points repeat. */
function dividedDifference(f: Node, xs: Eigenvalue[]): Node {
  const at = (n: Node, x: Eigenvalue) => tidy(replaceIdentifier(n, Z, x.node));
  if (xs.length === 1) return at(f, xs[0]);
  const same = xs.every((x) => Math.abs(x.value - xs[0].value) < 1e-12);
  if (same) {
    let d = f;
    let fact = 1;
    for (let k = 1; k < xs.length; k++) {
      d = differentiate(d, Z);
      fact *= k;
    }
    return tidy(divide(at(d, xs[0]), number(fact)));
  }
  const first = dividedDifference(f, xs.slice(1));
  const second = dividedDifference(f, xs.slice(0, -1));
  return tidy(
    divide(
      subtract(first, second),
      subtract(xs[xs.length - 1].node, xs[0].node)
    )
  );
}

export function matrixFunction(m: Matrix, f: MatrixFunction): Matrix {
  needSquare(m, "A function of a matrix");
  const n = m.length;
  let values: Eigenvalue[];
  try {
    values = eigenvalues(m);
  } catch (error) {
    if (
      n === 2 &&
      error instanceof LinearAlgebraError &&
      error.message.includes("complex")
    )
      return complexTwoByTwo(m, f);
    throw error;
  }
  if (f.kind === "sqrt" && values.some((v) => v.value < 0))
    throw new LinearAlgebraError(
      "a negative eigenvalue has no real square root"
    );
  // Repeated eigenvalues next to each other, for the confluent differences.
  const fz = body(f);
  let P = identity(n);
  let sum: Matrix | undefined;
  for (let k = 0; k < n; k++) {
    const d = dividedDifference(fz, values.slice(0, k + 1));
    const term = scale(P, d);
    sum = sum ? plus(sum, term) : term;
    if (k < n - 1)
      P = times(P, plus(m, scale(identity(n), values[k].node), -1));
  }
  return sum!;
}

/** f(A) = αI + β(A − τI) for a real 2×2 with eigenvalues τ ± iω. */
function complexTwoByTwo(m: Matrix, f: MatrixFunction): Matrix {
  const q = needQ(m, "A function of a matrix");
  const tau = Q.divide(Q.add(q[0][0], q[1][1]), Q.rational(2n));
  const det = detQ(q);
  const w2 = Q.subtract(det, Q.multiply(tau, tau));
  const omega = sqrtNode(w2);
  const t = qNode(tau);
  let re: Node;
  let im: Node;
  if (f.kind === "exp") {
    const s = f.scale;
    const grow = call("exp", multiply(t, s));
    re = multiply(grow, call("cos", multiply(omega, s)));
    im = multiply(grow, call("sin", multiply(omega, s)));
  } else if (f.kind === "power") {
    const r = power(qNode(det), divide(f.n, number(2)));
    const theta = call("arctan", divide(omega, t));
    re = multiply(r, call("cos", multiply(f.n, theta)));
    im = multiply(r, call("sin", multiply(f.n, theta)));
    if (Q.isNegative(tau) || Q.isZero(tau))
      throw new LinearAlgebraError(
        "powers of this rotation are not worked out yet"
      );
  } else throw new LinearAlgebraError("the eigenvalues are complex");
  const alpha = tidy(re);
  const beta = tidy(divide(im, omega));
  const shifted = plus(m, scale(identity(2), t), -1);
  return plus(scale(identity(2), alpha), scale(shifted, beta));
}

/** Aᵏ for a whole number k, by squaring. */
export function integerPower(m: Matrix, k: number): Matrix {
  needSquare(m, "A power");
  if (k < 0) return integerPower(inverse(m), -k);
  let result = identity(m.length);
  let base = m;
  for (let e = k; e > 0; e >>= 1) {
    if (e & 1) result = times(result, base);
    if (e > 1) base = times(base, base);
  }
  return result;
}

// ---- calculus and orthogonality ----------------------------------------------------

export function hessian(f: Node, vars: string[]): Matrix {
  return vars.map((u) =>
    vars.map((v) => tidy(differentiate(differentiate(f, u), v)))
  );
}

export function jacobian(parts: Node[], vars: string[]): Matrix {
  return parts.map((p) => vars.map((v) => tidy(differentiate(p, v))));
}

/** Q of A = QR: the columns of A made orthonormal by Gram–Schmidt. */
export function orthonormalColumns(m: Matrix): Matrix {
  const columns = transpose(m);
  const done: Node[][] = [];
  for (const column of columns) {
    let v = column;
    for (const q of done) {
      const d = tidy(
        q.map((e, i) => multiply(e, column[i])).reduce((s, t) => add(s, t))
      );
      v = v.map((e, i) => tidy(subtract(e, multiply(d, q[i]))));
    }
    const norm = tidy(
      call(
        "sqrt",
        v.map((e) => power(e, number(2))).reduce((s, t) => add(s, t))
      )
    );
    if (constantValue(fold(norm)) === 0)
      throw new LinearAlgebraError("the columns are dependent");
    done.push(v.map((e) => tidy(divide(e, norm))));
  }
  return transpose(done);
}
