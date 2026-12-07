/**
 * The matrix-rows mock-up's engine: the real parser, differentiator and
 * LaTeX emitter from src/, for what the mock-up works out symbolically.
 *
 * - `jacobian(P, Q)`: the matrix of first partials of T(x, y) = (P, Q).
 * - `hessian(f)`: the matrix of second partials of f(x, y).
 * - `determinant` of a 2×2 matrix of LaTeX entries, simplified.
 *
 * Everything that is drawn is drawn by Desmos itself, from helper rows the
 * page writes (index.html): this only supplies the formulas.
 */
import {
  buildConfigFromGlobals,
  parseLatex,
  type Config,
} from "../../../text-mode-core";
import { differentiate, fold, toLatex, type Node } from "../../../src/symbolic";
import { implicitProducts } from "../../../src/calculus/integrate";
import { withFunctionNames } from "../../../src/plugins/vector-rows/calculus";

let cfg: Config;

export function init(Desmos: unknown, calc: unknown) {
  cfg = withFunctionNames(buildConfigFromGlobals(Desmos, calc));
}

const tree = (latex: string): Node => {
  let t = parseLatex(cfg, latex);
  for (const v of ["x", "y"]) t = implicitProducts(t, v);
  return t;
};
const emit = (n: Node) => toLatex(cfg, fold(n));
const d = (n: Node, v: string) => fold(differentiate(n, v));

/** Simplified, as Desmos writes it. */
export function simplify(latex: string): string {
  return emit(tree(latex));
}

export type Matrix = [[string, string], [string, string]];

export function jacobian(P: string, Q: string): Matrix {
  const p = tree(P);
  const q = tree(Q);
  return [
    [emit(d(p, "x")), emit(d(p, "y"))],
    [emit(d(q, "x")), emit(d(q, "y"))],
  ];
}

export function hessian(f: string): Matrix {
  const t = tree(f);
  const fx = d(t, "x");
  const fy = d(t, "y");
  return [
    [emit(d(fx, "x")), emit(d(fx, "y"))],
    [emit(d(fy, "x")), emit(d(fy, "y"))],
  ];
}

const g = (s: string) => String.raw`\left(${s}\right)`;

export function determinant([[a, b], [c, e]]: Matrix): string {
  return simplify(`${g(a)}${g(e)}-${g(b)}${g(c)}`);
}

/** A matrix as Desmos writes it. */
export function bmatrix([[a, b], [c, e]]: Matrix): string {
  return String.raw`\begin{bmatrix}${a}&${b}\\${c}&${e}\end{bmatrix}`;
}
