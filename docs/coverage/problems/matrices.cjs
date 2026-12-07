/* eslint-disable @typescript-eslint/no-require-imports */
// Matrices: fifty distinct computations, typed as bmatrix rows. A matrix
// answer is compared entry by entry, row by row; eigenvalues as a set.
// Where entries depend on letters, `ref` gives them at sample points.
const L = String.raw;
const { sqrt, exp, sin, cos, E } = Math;
const list = (value, sorted) => ({ kind: "list", value, ...(sorted && { sorted }) });
const value = (v) => ({ kind: "const", value: v });
const entries = (ref, vars, extra = {}) => ({ kind: "list", vars, ref, ...extra });
const fn = (ref, vars, extra = {}) => ({ kind: "fn", vars, ref, ...extra });
/** A bmatrix row: M("A", [[1, 2], [3, 4]]) */
const M = (name, rows) =>
  L`${name}=\begin{bmatrix}${rows.map((r) => r.join("&")).join(L`\\`)}\end{bmatrix}`;

// Small numeric helpers for the references.
const mul = (a, b) => a.map((r) => b[0].map((_, j) => r.reduce((s, x, k) => s + x * b[k][j], 0)));
const T = (a) => a[0].map((_, j) => a.map((r) => r[j]));
const det = (a) =>
  a.length === 1
    ? a[0][0]
    : a[0].reduce((s, x, j) => s + (-1) ** j * x * det(a.slice(1).map((r) => r.filter((_, k) => k !== j))), 0);
const inv = (a) => {
  const n = a.length;
  const m = a.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    const d = m[c][c];
    m[c] = m[c].map((x) => x / d);
    for (let r = 0; r < n; r++) if (r !== c) { const f = m[r][c]; m[r] = m[r].map((x, k) => x - f * m[c][k]); }
  }
  return m.map((r) => r.slice(n));
};
const pow = (a, k) => (k === 1 ? a : mul(a, pow(a, k - 1)));
const flat = (a) => a.flat();
const sub = (a, b) => a.map((r, i) => r.map((x, j) => x - b[i][j]));

const A3 = [[2, -1, 0], [1, 3, 2], [0, 1, 4]];
const S3 = [[2, 1, 0], [1, 2, 1], [0, 1, 2]];

module.exports = [
  { id: "mat-01", case: "3×3 determinant by cofactors", rows: [M("A", A3), L`\det\left(A\right)`], check: value(det(A3)) },
  { id: "mat-02", case: "2×2 inverse with fractions", rows: [M("A", [[3, 5], [1, 2]]), L`A^{-1}`], check: list(flat(inv([[3, 5], [1, 2]]))) },
  { id: "mat-03", case: "3×3 inverse", rows: [M("A", A3), L`A^{-1}`], check: list(flat(inv(A3))) },
  { id: "mat-04", case: "eigenvalues of a 2×2 with real distinct roots", rows: [M("A", [[4, 1], [2, 3]]), L`\operatorname{eigenvalues}\left(A\right)`], check: list([5, 2], true) },
  { id: "mat-05", case: "eigenvalues of a symmetric tridiagonal 3×3 (surds)", rows: [M("A", S3), L`\operatorname{eigenvalues}\left(A\right)`], check: list([2 - sqrt(2), 2, 2 + sqrt(2)], true) },
  { id: "mat-06", case: "characteristic polynomial det(A − λI)", rows: [M("A", [[1, 2], [3, 4]]), L`\det\left(A-\lambda I\right)`], check: fn((l) => l * l - 5 * l - 2, ["\\lambda"]) },
  { id: "mat-07", case: "rank of a singular matrix", rows: [M("A", [[1, 2, 3], [4, 5, 6], [7, 8, 9]]), L`\operatorname{rank}\left(A\right)`], check: value(2) },
  { id: "mat-08", case: "trace", rows: [M("A", A3), L`\operatorname{tr}\left(A\right)`], check: value(9) },
  { id: "mat-09", case: "Gram matrix AᵀA of a non-square matrix", rows: [M("A", [[1, 2], [3, 4], [5, 6]]), L`A^{T}A`], check: list(flat(mul(T([[1, 2], [3, 4], [5, 6]]), [[1, 2], [3, 4], [5, 6]]))) },
  { id: "mat-10", case: "integer power A⁵", rows: [M("A", [[1, 1], [0, 2]]), L`A^{5}`], check: list(flat(pow([[1, 1], [0, 2]], 5))) },
  { id: "mat-11", case: "exponential of a nilpotent matrix", rows: [M("N", [[0, 1, 2], [0, 0, 3], [0, 0, 0]]), L`e^{N}`], check: list([1, 1, 3.5, 0, 1, 3, 0, 0, 1]) },
  { id: "mat-12", case: "e^{At} for a rotation generator", rows: [M("A", [[0, -1], [1, 0]]), L`e^{At}`], check: entries((t) => [cos(t), -sin(t), sin(t), cos(t)], ["t"]) },
  { id: "mat-13", case: "reduced row echelon form of an augmented system", rows: [M("A", [[1, 1, 1, 6], [0, 2, 5, -4], [2, 5, -1, 27]]), L`\operatorname{rref}\left(A\right)`], check: list([1, 0, 0, 5, 0, 1, 0, 3, 0, 0, 1, -2]) },
  { id: "mat-14", case: "rref of a rank-deficient matrix", rows: [M("A", [[1, 2, 3], [2, 4, 6], [1, 0, 1]]), L`\operatorname{rref}\left(A\right)`], check: list([1, 0, 1, 0, 1, 1, 0, 0, 0]) },
  { id: "mat-15", case: "adjugate", rows: [M("A", A3), L`\operatorname{adj}\left(A\right)`], check: list(flat(inv(A3)).map((x) => x * det(A3))) },
  { id: "mat-16", case: "symbolic 2×2 determinant", rows: [M("A", [["a", "b"], ["c", "d"]]), L`\det\left(A\right)`], check: fn((a, b, c, d) => a * d - b * c, ["a", "b", "c", "d"]) },
  { id: "mat-17", case: "Vandermonde determinant, factored", rows: [M("V", [[1, "a", "a^{2}"], [1, "b", "b^{2}"], [1, "c", "c^{2}"]]), L`\det\left(V\right)`], check: fn((a, b, c) => (b - a) * (c - a) * (c - b), ["a", "b", "c"]) },
  { id: "mat-18", case: "symbolic 2×2 inverse", rows: [M("A", [["a", "b"], ["c", "d"]]), L`A^{-1}`], check: entries((a, b, c, d) => { const D = a * d - b * c; return [d / D, -b / D, -c / D, a / D]; }, ["a", "b", "c", "d"], { domain: [[2, 3], [0.1, 0.5], [0.1, 0.5], [2, 3]] }) },
  { id: "mat-19", case: "inverse of an upper triangular matrix", rows: [M("U", [[2, 1, 3], [0, 1, 4], [0, 0, 5]]), L`U^{-1}`], check: list(flat(inv([[2, 1, 3], [0, 1, 4], [0, 0, 5]]))) },
  { id: "mat-20", case: "Cayley–Hamilton gives the zero matrix", rows: [M("A", [[1, 2], [3, 4]]), L`A^{2}-5A-2I`], check: list([0, 0, 0, 0]) },
  { id: "mat-21", case: "product of non-square matrices (2×3)(3×2)", rows: [M("A", [[1, 2, 3], [4, 5, 6]]), M("B", [[7, 8], [9, 10], [11, 12]]), L`AB`], target: 2, check: list(flat(mul([[1, 2, 3], [4, 5, 6]], [[7, 8], [9, 10], [11, 12]]))) },
  { id: "mat-22", case: "outer product of a column and a row", rows: [M("u", [[1], [2], [3]]), M("v", [[4, 5, 6]]), L`uv`], check: list([4, 5, 6, 8, 10, 12, 12, 15, 18]) },
  { id: "mat-23", case: "Jordan block to a symbolic power n", rows: [M("J", [[2, 1], [0, 2]]), L`J^{n}`], check: entries((n) => [2 ** n, n * 2 ** (n - 1), 0, 2 ** n], ["n"], { points: [[2], [5], [9]] }) },
  { id: "mat-24", case: "Fibonacci matrix power", rows: [M("F", [[1, 1], [1, 0]]), L`F^{10}`], check: list([89, 55, 55, 34]) },
  { id: "mat-25", case: "4×4 determinant", rows: [M("A", [[1, 0, 2, -1], [3, 0, 0, 5], [2, 1, 4, -3], [1, 0, 5, 0]]), L`\det\left(A\right)`], check: value(det([[1, 0, 2, -1], [3, 0, 0, 5], [2, 1, 4, -3], [1, 0, 5, 0]])) },
  { id: "mat-26", case: "eigenvalues of a triangular matrix", rows: [M("A", [[3, 7, -1], [0, -2, 4], [0, 0, 5]]), L`\operatorname{eigenvalues}\left(A\right)`], check: list([-2, 3, 5], true) },
  { id: "mat-27", case: "repeated eigenvalue of a defective matrix", rows: [M("A", [[3, 1], [-1, 1]]), L`\operatorname{eigenvalues}\left(A\right)`], check: list([2, 2], true) },
  { id: "mat-28", case: "eigenvalues of a companion matrix", rows: [M("A", [[0, 1], [-2, -3]]), L`\operatorname{eigenvalues}\left(A\right)`], check: list([-2, -1], true) },
  { id: "mat-29", case: "projection matrix onto a line vvᵀ/(vᵀv)", rows: [M("v", [[1], [2], [2]]), L`\frac{vv^{T}}{v^{T}v}`], check: list([1, 2, 2, 2, 4, 4, 2, 4, 4].map((x) => x / 9)) },
  { id: "mat-30", case: "determinant with a parameter", rows: [M("A", [[1, 2, 3], [4, 5, 6], [7, 8, "k"]]), L`\det\left(A\right)`], check: fn((k) => -3 * k + 27, ["k"]) },
  { id: "mat-31", case: "least-squares solution (AᵀA)⁻¹Aᵀb", rows: [M("A", [[1, 0], [1, 1], [1, 2]]), M("b", [[6], [0], [0]]), L`\left(A^{T}A\right)^{-1}A^{T}b`], target: 2, check: list([5, -3]) },
  { id: "mat-32", case: "rotation composition R(α)R(β) = R(α+β)", rows: [M(L`R\left(\theta\right)`, [[L`\cos\theta`, L`-\sin\theta`], [L`\sin\theta`, L`\cos\theta`]]), L`R\left(a\right)R\left(b\right)`], check: entries((a, b) => [cos(a + b), -sin(a + b), sin(a + b), cos(a + b)], ["a", "b"]) },
  { id: "mat-33", case: "similarity P⁻¹AP diagonalises", rows: [M("A", [[4, 1], [2, 3]]), M("P", [[1, 1], [1, -2]]), L`P^{-1}AP`], target: 2, check: list([5, 0, 0, 2]) },
  { id: "mat-34", case: "trace of a cube", rows: [M("A", [[1, 2], [3, 4]]), L`\operatorname{tr}\left(A^{3}\right)`], check: value(155) },
  { id: "mat-35", case: "Hessian matrix of a function", rows: [L`f\left(x,y\right)=x^{3}y+e^{xy}`, L`\operatorname{Hessian}\left(f\right)`], check: entries((x, y) => { const e = exp(x * y); return [6 * x * y + y * y * e, 3 * x * x + e + x * y * e, 3 * x * x + e + x * y * e, x * x * e]; }, ["x", "y"]) },
  { id: "mat-36", case: "Jacobian matrix of polar coordinates", rows: [L`\overrightarrow{T}\left(r,\theta\right)=\left\langle r\cos\theta,r\sin\theta\right\rangle`, L`\operatorname{Jacobian}\left(\overrightarrow{T}\right)`], check: entries((r, t) => [cos(t), -r * sin(t), sin(t), r * cos(t)], ["r", "\\theta"]) },
  { id: "mat-37", case: "Jacobian determinant of spherical coordinates", rows: [L`\overrightarrow{T}\left(r,\theta,\phi\right)=\left\langle r\sin\left(\phi\right)\cos\left(\theta\right),r\sin\left(\phi\right)\sin\left(\theta\right),r\cos\left(\phi\right)\right\rangle`, L`\det\left(\operatorname{Jacobian}\left(\overrightarrow{T}\right)\right)`], check: fn((r, t, p) => -r * r * sin(p), ["r", "\\theta", "\\phi"]) },
  { id: "mat-38", case: "exponential of a diagonalisable upper triangular matrix", rows: [M("A", [[1, 1], [0, 2]]), L`e^{A}`], check: list([E, E * E - E, 0, E * E]) },
  { id: "mat-39", case: "characteristic polynomial of a 3×3", rows: [M("A", S3), L`\det\left(A-\lambda I\right)`], check: fn((l) => det(sub(S3, [[l, 0, 0], [0, l, 0], [0, 0, l]])), ["\\lambda"]) },
  { id: "mat-40", case: "symbolic determinant that factors (x−1)²(x+2)", rows: [M("A", [["x", 1, 1], [1, "x", 1], [1, 1, "x"]]), L`\det\left(A\right)`], check: fn((x) => (x - 1) ** 2 * (x + 2), ["x"]) },
  { id: "mat-41", case: "3×3 inverse with fractional entries", rows: [M("A", [[1, 2, 0], [2, 1, 1], [0, 1, 3]]), L`A^{-1}`], check: list(flat(inv([[1, 2, 0], [2, 1, 1], [0, 1, 3]]))) },
  { id: "mat-42", case: "quadratic form vᵀAv", rows: [M("A", S3), M("v", [[1], [-1], [2]]), L`v^{T}Av`], target: 2, check: list([dot3([1, -1, 2], mul(S3, [[1], [-1], [2]]).flat())]) },
  { id: "mat-43", case: "solving Ax = b by the inverse", rows: [M("A", [[2, 1], [5, 3]]), M("b", [[1], [2]]), L`A^{-1}b`], target: 2, check: list([1, -1]) },
  { id: "mat-44", case: "det(AB) = det A · det B", rows: [M("A", [[1, 2], [3, 4]]), M("B", [[0, 1], [5, 2]]), L`\det\left(AB\right)`], target: 2, check: value(10) },
  { id: "mat-45", case: "commutator AB − BA", rows: [M("A", [[1, 2], [3, 4]]), M("B", [[0, 1], [5, 2]]), L`AB-BA`], target: 2, check: list(flat(sub(mul([[1, 2], [3, 4]], [[0, 1], [5, 2]]), mul([[0, 1], [5, 2]], [[1, 2], [3, 4]])))) },
  { id: "mat-46", case: "symmetric part (A + Aᵀ)/2", rows: [M("A", [[1, 4], [2, 3]]), L`\frac{A+A^{T}}{2}`], check: list([1, 3, 3, 3]) },
  { id: "mat-47", case: "Frobenius norm", rows: [M("A", [[1, 2], [2, 4]]), L`\sqrt{\operatorname{tr}\left(A^{T}A\right)}`], check: value(5) },
  { id: "mat-48", case: "square root of a matrix (positive definite)", rows: [M("A", [[5, 4], [4, 5]]), L`\sqrt{A}`], check: list([2, 1, 1, 2]) },
  { id: "mat-49", case: "orthonormal basis by Gram–Schmidt (Q of QR)", rows: [M("A", [[3, 1], [4, 2]]), L`\operatorname{QR}\left(A\right)`], check: list([0.6, -0.8, 0.8, 0.6]) },
  { id: "mat-50", case: "inverse with a symbolic parameter (where it exists)", rows: [M("A", [[1, "k"], [0, 1]]), L`A^{-1}`], check: entries((k) => [1, -k, 0, 1], ["k"]) },
];

function dot3(p, q) {
  return p.reduce((s, x, i) => s + x * q[i], 0);
}
