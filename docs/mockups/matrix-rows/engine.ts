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
import {
  differentiate,
  evaluate,
  fold,
  toLatex,
  type Node,
} from "../../../src/symbolic";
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

/**
 * The curve `lhs = rhs` traced by marching squares over the box: the ends
 * of one short segment per grid cell it crosses. Desmos then carries each
 * end through the matrix itself, live: a matrix with x and y inside has no
 * inverse to write down, and nested Newton steps are refused by Desmos
 * ("Definitions are nested too deeply", measured 2026-12-06).
 */
export function implicitSegments(
  latex: string,
  box: { left: number; right: number; bottom: number; top: number },
  bindings: Record<string, number>,
  cells = 160
): { x1: number[]; y1: number[]; x2: number[]; y2: number[] } {
  const [lhs, rhs] = latex.split("=");
  const l = tree(lhs);
  const r = tree(rhs ?? "0");
  const F = (x: number, y: number) => {
    const b = { ...bindings, x, y };
    return evaluate(l, b) - evaluate(r, b);
  };
  const out = {
    x1: [] as number[],
    y1: [] as number[],
    x2: [] as number[],
    y2: [] as number[],
  };
  const nx = cells;
  const ny = Math.round(
    (cells * (box.top - box.bottom)) / (box.right - box.left)
  );
  const hx = (box.right - box.left) / nx;
  const hy = (box.top - box.bottom) / ny;
  const v: number[][] = [];
  for (let i = 0; i <= nx; i++) {
    v.push([]);
    for (let j = 0; j <= ny; j++)
      v[i].push(F(box.left + i * hx, box.bottom + j * hy));
  }
  const cross = (
    xa: number,
    ya: number,
    fa: number,
    xb: number,
    yb: number,
    fb: number
  ): [number, number] | undefined => {
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) return undefined;
    if (fa < 0 === fb < 0) return undefined;
    const t = fa / (fa - fb);
    return [xa + t * (xb - xa), ya + t * (yb - ya)];
  };
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const x0 = box.left + i * hx,
        x1 = x0 + hx;
      const y0 = box.bottom + j * hy,
        y1 = y0 + hy;
      const [a, b, c, d] = [v[i][j], v[i + 1][j], v[i + 1][j + 1], v[i][j + 1]];
      const hits = [
        cross(x0, y0, a, x1, y0, b),
        cross(x1, y0, b, x1, y1, c),
        cross(x1, y1, c, x0, y1, d),
        cross(x0, y1, d, x0, y0, a),
      ].filter((p): p is [number, number] => p !== undefined);
      // Two crossings: one segment; four (a saddle cell): two.
      for (let k = 0; k + 1 < hits.length; k += 2) {
        out.x1.push(hits[k][0]);
        out.y1.push(hits[k][1]);
        out.x2.push(hits[k + 1][0]);
        out.y2.push(hits[k + 1][1]);
      }
    }
  return out;
}

/** The number `latex` stands for, at these values (x, y and sliders). */
export function valueAt(latex: string, bindings: Record<string, number>) {
  return evaluate(tree(latex), bindings);
}

/** A matrix as Desmos writes it. */
export function bmatrix([[a, b], [c, e]]: Matrix): string {
  return String.raw`\begin{bmatrix}${a}&${b}\\${c}&${e}\end{bmatrix}`;
}
