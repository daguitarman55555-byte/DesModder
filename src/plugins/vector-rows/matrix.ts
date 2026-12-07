/**
 * Matrices that move the graph, J(A) and H(f), as Rafael decided on the
 * mock-up (docs/mockups/matrix-rows, 2026-12-06):
 *
 * - A matrix row `A = [a b; c d]` may hold x and y: it sends (x, y) to
 *   A(x, y)·(x, y), so [x −y; y x] is squaring and a rotation whose angle
 *   depends on (x, y) is a swirl. There are no separate map rows.
 * - `J(A)` is the Jacobian of that map, `H(f)` the Hessian of f(x, y), both
 *   worked out symbolically by the shared differentiator.
 * - A matrix switched on moves every row, one matrix at a time, and then only
 *   the transformed plane shows: the originals and Desmos's own grid and
 *   axes go, a bent grid comes, numbered where (k, 0) and (0, k) land.
 * - Switching on slides from where things were, and jumps instead when the
 *   slide gets slow (the plugin times its frames).
 *
 * Everything drawn is drawn by Desmos from statements the plugin hands its
 * evaluator (bridge.ts): this file only writes them. A curve given only by an
 * equation, under a matrix with x and y inside, has no inverse to write
 * down, and Desmos refuses nested Newton steps; it is traced here by
 * marching squares and Desmos carries the short pieces through the matrix.
 */
import { parseLatex, type Config } from "../../../text-mode-core";
import {
  differentiate,
  evaluate,
  fold,
  toLatex,
  type Node,
} from "../../symbolic";
import { implicitProducts } from "../../calculus/integrate";
import { withFunctionNames } from "./calculus";
import { groupEnd, splitTop } from "./syntax";
import { numberLatex, orDefault } from "./placement";
import type { Extra } from "./bridge";

const L = String.raw;
const G = (s: string) => L`\left(${s}\right)`;

// ---- reading rows ---------------------------------------------------------

export type Entries = [[string, string], [string, string]];

export type MatrixRead =
  | { kind: "matrix"; name: string; entries: Entries; varies: boolean }
  | { kind: "jacobian"; of: string }
  | { kind: "hessian"; fn: string }
  | { kind: "timesVector"; A: string; v: string }
  | { kind: "timesPoint"; A: string; p: string; q: string }
  | { kind: "product"; A: string; B: string };

/**
 * det(A) written out as ad − bc, for each matrix in `matrices` that has x
 * or y in it. Desmos holds no matrix of expressions, so it cannot take
 * det(A) of one ("'det' cannot be applied to a number"), and an integral
 * of it needs the formula (dailyintegral, easy, 2026-12-07). `latex` is
 * returned unchanged when it names none of them.
 */
export function inlineDeterminants(
  latex: string,
  matrices: ReadonlyMap<string, Entries>
): string {
  if (!matrices.size) return latex;
  return latex.replace(
    /(?:\\det|\\operatorname\{det\})\\left\(([A-Z])\\right\)/g,
    (whole, name: string) => {
      const m = matrices.get(name);
      if (!m) return whole;
      const [[a, b], [c, d]] = m.map((r) => r.map((e) => L`\left(${e}\right)`));
      return L`\left(${a}${d}-${b}${c}\right)`;
    }
  );
}

/** Whether `letter` stands alone in `s`: the x of x², not of \exp. */
export const lone = (letter: string, s: string) =>
  new RegExp(L`(?<![A-Za-z\\])${letter}(?![A-Za-z])`).test(s);

/** <, >, ≤ or ≥; not the \le that starts \left. */
const INEQUALITY = /[<>]|\\le(?![a-z])|\\ge(?![a-z])/;

/** Every lone x and y replaced at once. */
export const subXY = (s: string, X: string, Y: string) =>
  s.replace(/(?<![A-Za-z\\])([xy])(?![A-Za-z])/g, (_m, v: string) =>
    v === "x" ? X : Y
  );

/** The parts of `\left(…\right)` when that is the whole of `latex`. */
function pair(latex: string): string[] | undefined {
  if (!latex.startsWith("\\left(")) return undefined;
  if (groupEnd(latex, 0) !== latex.length) return undefined;
  const parts = splitTop(latex.slice("\\left(".length, -"\\right)".length));
  return parts.length === 2 ? parts : undefined;
}

/** A row about matrices: a 2×2 matrix, J(A), H(f) or a product. */
export function readMatrixRow(raw: string): MatrixRead | undefined {
  const latex = raw.trim();
  let m = /^([A-Z])=\\begin\{bmatrix\}(.+)\\end\{bmatrix\}$/.exec(latex);
  if (m) {
    const rows = m[2]
      .split("\\\\")
      .map((r) => r.split("&").map((e) => e.trim()));
    if (
      rows.length !== 2 ||
      !rows.every((r) => r.length === 2 && r.every(Boolean))
    )
      return undefined;
    const entries = rows as Entries;
    return {
      kind: "matrix",
      name: m[1],
      entries,
      // x or y inside: the matrix differs from point to point, and bends
      // the plane instead of shearing it.
      varies: entries.flat().some((e) => lone("x", e) || lone("y", e)),
    };
  }
  if ((m = /^J\\left\(([A-Z])\\right\)$/.exec(latex)))
    return { kind: "jacobian", of: m[1] };
  if ((m = /^H\\left\(([a-z])\\right\)$/.exec(latex)))
    return { kind: "hessian", fn: m[1] };
  if ((m = /^([A-Z])(?:\\cdot)?\s*\\overrightarrow\{([a-z])\}$/.exec(latex)))
    return { kind: "timesVector", A: m[1], v: m[2] };
  if ((m = /^([A-Z])(?:\\cdot)?\s*(\\left\(.+\\right\))$/.exec(latex))) {
    const parts = pair(m[2]);
    if (parts) return { kind: "timesPoint", A: m[1], p: parts[0], q: parts[1] };
  }
  if ((m = /^([A-Z])(?:\\cdot)?\s*([A-Z])$/.exec(latex)))
    return { kind: "product", A: m[1], B: m[2] };
  return undefined;
}

/** f(x, y) = …: what H(f) differentiates. */
export function readScalar(latex: string) {
  const m = /^([a-z])\\left\(x,y\\right\)=(.+)$/.exec(latex.trim());
  return m ? { name: m[1], body: m[2] } : undefined;
}

/** What a row draws, so a matrix can move it. */
export type Drawn =
  | { kind: "explicit"; of: "x" | "y"; body: string }
  | { kind: "parametric"; a: string; b: string }
  | { kind: "point"; a: string; b: string }
  | { kind: "implicit"; latex: string };

export function readDrawn(raw: string): Drawn | undefined {
  const latex = raw.trim();
  // y = 2 is a line; k = 2 is a slider and a = b + 1 a definition.
  if (/^(?![xy]=)[A-Za-z\\]+(?:_\{[^{}]*\})?=/.test(latex)) return undefined;
  let m = /^y=(.+)$/.exec(latex);
  if (m && !lone("y", m[1])) return { kind: "explicit", of: "x", body: m[1] };
  if ((m = /^x=(.+)$/.exec(latex)) && !lone("x", m[1]))
    return { kind: "explicit", of: "y", body: m[1] };
  // f(x) = … draws as y = f(x); f(x, y) = … draws nothing.
  if ((m = /^[a-z](?:_\{[^{}]*\})?\\left\(x\\right\)=(.+)$/.exec(latex)))
    return lone("y", m[1])
      ? undefined
      : { kind: "explicit", of: "x", body: m[1] };
  if (/^[A-Za-z](?:_\{[^{}]*\})?\\left\([^()]*\\right\)=/.test(latex))
    return undefined;
  const parts = pair(latex);
  if (parts)
    return lone("t", latex)
      ? { kind: "parametric", a: parts[0], b: parts[1] }
      : { kind: "point", a: parts[0], b: parts[1] };
  if (
    (latex.includes("=") || INEQUALITY.test(latex)) &&
    (lone("x", latex) || lone("y", latex))
  )
    return { kind: "implicit", latex };
  return undefined;
}

/** Slider values, for tracing curves and placing numbers in JavaScript. */
export function sliderValues(latexes: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const latex of latexes) {
    const m = /^([a-z])=(-?[0-9.]+)$/.exec(latex.trim());
    if (m && m[1] !== "x" && m[1] !== "y") out[m[1]] = Number(m[2]);
  }
  return out;
}

// ---- the symbolic side ----------------------------------------------------

export interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export interface Segments {
  x1: number[];
  y1: number[];
  x2: number[];
  y2: number[];
}

/** The curve `lhs = rhs` as one short segment per grid cell it crosses. */
export function marchingSquares(
  F: (x: number, y: number) => number,
  box: Box,
  cells: number
): Segments {
  const out: Segments = { x1: [], y1: [], x2: [], y2: [] };
  const nx = cells;
  const ny = Math.max(
    1,
    Math.round((cells * (box.top - box.bottom)) / (box.right - box.left))
  );
  const hx = (box.right - box.left) / nx;
  const hy = (box.top - box.bottom) / ny;
  const v: number[][] = [];
  for (let i = 0; i <= nx; i++) {
    const column: number[] = [];
    for (let j = 0; j <= ny; j++)
      column.push(F(box.left + i * hx, box.bottom + j * hy));
    v.push(column);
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
      const x0 = box.left + i * hx;
      const x1 = x0 + hx;
      const y0 = box.bottom + j * hy;
      const y1 = y0 + hy;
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

/** The parser, differentiator and evaluator from src/symbolic, for matrices. */
export class MatrixEngine {
  private readonly cfg: Config;
  private readonly trees = new Map<string, Node>();
  private readonly traced = new Map<string, Segments>();

  constructor(cfg: Config) {
    this.cfg = withFunctionNames(cfg);
  }

  private tree(latex: string): Node {
    let t = this.trees.get(latex);
    if (!t) {
      t = parseLatex(this.cfg, latex);
      for (const v of ["x", "y"]) t = implicitProducts(t, v);
      if (this.trees.size > 400) this.trees.clear();
      this.trees.set(latex, t);
    }
    return t;
  }

  private emit(n: Node) {
    return toLatex(this.cfg, fold(n));
  }

  private d(n: Node, v: string) {
    return fold(differentiate(n, v));
  }

  simplify(latex: string): string {
    return this.emit(this.tree(latex));
  }

  /** The matrix of first partials of (x, y) ↦ (P, Q). */
  jacobian(P: string, Q: string): Entries {
    const p = this.tree(P);
    const q = this.tree(Q);
    return [
      [this.emit(this.d(p, "x")), this.emit(this.d(p, "y"))],
      [this.emit(this.d(q, "x")), this.emit(this.d(q, "y"))],
    ];
  }

  /** The matrix of second partials of f(x, y). */
  hessian(f: string): Entries {
    const t = this.tree(f);
    const fx = this.d(t, "x");
    const fy = this.d(t, "y");
    return [
      [this.emit(this.d(fx, "x")), this.emit(this.d(fx, "y"))],
      [this.emit(this.d(fy, "x")), this.emit(this.d(fy, "y"))],
    ];
  }

  determinant([[a, b], [c, e]]: Entries): string {
    return this.simplify(`${G(a)}${G(e)}-${G(b)}${G(c)}`);
  }

  /** The number `latex` stands for at these values; NaN if it has none. */
  valueAt(latex: string, bindings: Record<string, number>): number {
    try {
      return evaluate(this.tree(latex), bindings);
    } catch {
      return NaN;
    }
  }

  /** `lhs = rhs` traced over the box, kept for the same curve and box. */
  implicitSegments(
    latex: string,
    box: Box,
    bindings: Record<string, number>,
    cells = 320
  ): Segments {
    const key = JSON.stringify([latex, box, bindings, cells]);
    const kept = this.traced.get(key);
    if (kept) return kept;
    const [lhs, rhs] = latex.split("=");
    let l: Node;
    let r: Node;
    try {
      l = this.tree(lhs);
      r = this.tree(rhs ?? "0");
    } catch {
      return { x1: [], y1: [], x2: [], y2: [] };
    }
    const F = (x: number, y: number) => {
      const b = { ...bindings, x, y };
      try {
        return evaluate(l, b) - evaluate(r, b);
      } catch {
        return NaN;
      }
    };
    const out = marchingSquares(F, box, cells);
    if (this.traced.size > 20) this.traced.clear();
    this.traced.set(key, out);
    return out;
  }
}

// ---- the layer ------------------------------------------------------------

export interface LayerRow {
  id: string;
  latex: string;
  hidden: boolean;
  color: string;
  domain?: { min?: string; max?: string };
}

/** A vector row of the plugin's own: drawn from its tail. */
export interface LayerVector {
  id: string;
  name: string;
  native: string;
  tail: string;
  hidden: boolean;
  color: string;
}

export interface LayerInput {
  /** Every expression row, in Desmos's notation, not read otherwise. */
  rows: LayerRow[];
  matrices: Map<string, MatrixRead>;
  vectors: LayerVector[];
  /** The plugin's vector curves: their parts in t. */
  curves: {
    id: string;
    color: string;
    parts: string[];
    domain: { min: string; max: string };
  }[];
  /** The plugin's fields: their arrows from `grid` to `end`. */
  fields: { id: string; color: string; grid: string; end: string }[];
  /** The row whose transform is in force. */
  active?: string;
  s: number;
  /** Where each J(A) and H(f) row's point p is. */
  points: Map<string, [number, number]>;
  bounds: Box;
  engine: MatrixEngine;
}

export type ChipAction = "toggle" | "again" | "apply";

export interface MatrixLine {
  label: string;
  error?: string;
  note?: string;
  /** The four entries, as LaTeX. */
  matrix?: string[];
  after?: string;
  /** A list Desmos works out, for `describe`. */
  watch?: string;
  describe?: (values: number[]) => { note?: string; matrix?: string[] };
  chips?: { action: ChipAction; label: string; title: string; on: boolean }[];
  transforming?: boolean;
}

export interface MatrixLayer {
  extras: Map<string, Extra>;
  /** Rows the layer claims, and what the evaluator gets for them. */
  statements: Map<string, string>;
  /** Rows not drawn: their moved copies are. */
  hide: Set<string>;
  lines: Map<string, MatrixLine>;
  /** A transform is in force: the plane shown is the moved one. */
  on: boolean;
  /** Desmos's vector() is used: the evaluator needs geometry mode. */
  usesVectors: boolean;
  /** J(A) and H(f) points, dragged by the plugin. */
  handles: { id: string; at: [number, number] }[];
  /** The slider the slide moves. */
  slide: { id: string; latex: (s: number) => string };
}

const PLANE = "#6b8fb8";
const AXIS = "#3d5f8f";

const shownNumber = (v: number) =>
  String(Math.abs(v) < 1e-10 ? 0 : Number(v.toPrecision(4))).replace("-", "−");

/** A step of 1, 2 or 5 times a power of ten, at least `raw`. */
export function tickStep(raw: number): number {
  const ten = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * ten).find((v) => v >= raw * 0.999)!;
}

/**
 * The numbers on the bent axes: one per spot (k, 0) or (0, k) lands on.
 * Where a fold sends several to one spot they share a label naming its
 * axis: squaring sends x = ±2 to 4.
 */
export function axisLabels(
  image: ((x: number, y: number) => number[]) | undefined,
  tick: number,
  reach: number
): { a: number; b: number; text: string; side: string }[] {
  const label = (k: number) =>
    String(Number(k.toPrecision(6))).replace("-", "−");
  const spots = new Map<
    string,
    { a: number; b: number; side: string; values: [string, number][] }
  >();
  const n = Math.floor(reach / tick);
  for (let i = -n; i <= n; i++) {
    const k = i * tick;
    const axes: [number, number, string][] =
      i === 0
        ? [[0, 0, "below_left"]]
        : [
            [k, 0, "below"],
            [0, k, "left"],
          ];
    for (const [a, b, side] of axes) {
      const p = image?.(a, b);
      const key = p?.every(Number.isFinite)
        ? p.map((v) => Math.round(v / (tick * 1e-4))).join(",")
        : `${a},${b}`;
      let spot = spots.get(key);
      if (!spot) spots.set(key, (spot = { a, b, side, values: [] }));
      spot.values.push([b === 0 ? "x" : "y", a || b]);
    }
  }
  const merged = (axis: string, vs: number[]) => {
    const d = [...new Set(vs)];
    const n =
      d.length === 2 && d[0] === -d[1]
        ? `±${label(Math.abs(d[0]))}`
        : d.map(label).join(", ");
    return `${axis} = ${n}`;
  };
  return [...spots.values()].map(({ a, b, side, values }) => ({
    a,
    b,
    side: values.length > 1 ? "below" : side,
    text:
      values.length === 1 || values.every(([, v]) => v === 0)
        ? label(values[0][1])
        : ["x", "y"]
            .map(
              (axis) =>
                [
                  axis,
                  values.filter(([w]) => w === axis).map(([, v]) => v),
                ] as [string, number[]]
            )
            .filter(([, vs]) => vs.length)
            .map(([axis, vs]) => merged(axis, vs))
            .join("; "),
  }));
}

/** What an eigen-analysis of the Hessian at p says, for the row's line. */
export function describeHessian([a, b, d, gx, gy]: number[]): string {
  if (![a, b, d].every(Number.isFinite)) return "";
  const mean = (a + d) / 2;
  const r = Math.hypot((a - d) / 2, b);
  const [l1, l2] = [mean + r, mean - r];
  const flat = Math.max(Math.abs(l1), Math.abs(l2)) * 1e-6 + 1e-9;
  const shape =
    l1 > flat && l2 > flat
      ? "a bowl: curves up every way"
      : l1 < -flat && l2 < -flat
        ? "a cap: curves down every way"
        : Math.abs(l2) <= flat || Math.abs(l1) <= flat
          ? "a trough: flat one way"
          : "a saddle: up one way, down the other";
  const critical = Math.hypot(gx ?? 1, gy ?? 1) < 0.02;
  const verdict = critical
    ? l1 > flat && l2 > flat
      ? " · ∇f = 0 here: a local minimum"
      : l1 < -flat && l2 < -flat
        ? " · ∇f = 0 here: a local maximum"
        : " · ∇f = 0 here: a saddle point"
    : "";
  const n = (v: number) => shownNumber(Number(v.toPrecision(3)));
  return `at p: λ = ${n(l1)}, ${n(l2)}, ${shape}${verdict}`;
}

/** A row id as it can sit in a Desmos subscript. */
const tag = (id: string) => id.replace(/[^A-Za-z0-9]/g, "");

export function buildMatrixLayer(input: LayerInput): MatrixLayer {
  const { rows, matrices, engine, bounds } = input;
  const extras = new Map<string, Extra>();
  const statements = new Map<string, string>();
  const hide = new Set<string>();
  const lines = new Map<string, MatrixLine>();
  const handles: { id: string; at: [number, number] }[] = [];
  let usesVectors = false;
  let n = 0;
  const def = (key: string, latex: string) =>
    extras.set(`dsm-vr-m-${key}`, { latex });
  const draw = (key: string, latex: string, graph: Record<string, unknown>) =>
    extras.set(`dsm-vr-m-${key}`, {
      latex,
      graph: { color: "#000000", hidden: false, ...graph },
    });
  const vectorArrow = (
    key: string,
    tail: string,
    tip: string,
    color: string,
    opacity = 1
  ) => {
    // A segment and a head, not Desmos's vector(): that needs geometry
    // mode, which a graph without vector rows should not be put in.
    const k = tag(key);
    const Tn = `T_{vrma${k}}`;
    const Pn = `P_{vrma${k}}`;
    const D = `D_{vrma${k}}`;
    const N = `N_{vrma${k}}`;
    def(`aT${key}`, `${Tn}=${tail}`);
    def(`aP${key}`, `${Pn}=${tip}`);
    def(
      `aD${key}`,
      L`${D}=\frac{${Pn}-${Tn}}{\operatorname{distance}\left(${Pn},${Tn}\right)}`
    );
    def(`aN${key}`, L`${N}=\left(-${D}.y,${D}.x\right)`);
    draw(
      `aS${key}`,
      L`\left(${Tn}.x+t\left(${Pn}.x-${Tn}.x\right),${Tn}.y+t\left(${Pn}.y-${Tn}.y\right)\right)`,
      {
        color,
        lineWidth: "3",
        lineOpacity: String(opacity),
        parametricDomain: { min: "0", max: "1" },
      }
    );
    const h = numberLatex(head);
    const w = numberLatex(head * 0.43);
    draw(
      `aH${key}`,
      L`\operatorname{polygon}\left(${Pn},${Pn}-${h}${D}+${w}${N},${Pn}-${h}${D}-${w}${N}\right)`,
      { color, fillOpacity: String(opacity), lineOpacity: String(opacity) }
    );
  };
  /** An arrowhead's length: about a fiftieth of the screen across. */
  const head = (bounds.right - bounds.left) / 50;

  const byName = new Map<string, { id: string; read: MatrixRead }>();
  for (const [id, read] of matrices)
    if (read.kind === "matrix") byName.set(read.name, { id, read });
  const scalars = new Map<string, string>();
  for (const row of rows) {
    const s = readScalar(row.latex);
    if (s) scalars.set(s.name, s.body);
  }
  const sliders = sliderValues(rows.map((r) => r.latex));
  const vectors = new Map(input.vectors.map((v) => [v.name, v]));

  // Each matrix entry a function of (x, y), constant or not.
  for (const { read } of byName.values()) {
    if (read.kind !== "matrix") continue;
    read.entries
      .flat()
      .forEach((e, i) =>
        def(
          `e-${read.name}${i}`,
          L`e_{vrm${read.name}${i}}\left(x,y\right)=${e}`
        )
      );
  }
  const E = (A: string, i: number, X = "x", Y = "y") =>
    L`e_{vrm${A}${i}}\left(${X},${Y}\right)`;
  /** A·(X, Y), with A's entries taken at (X, Y). */
  const times = (A: string, X: string, Y: string) => [
    L`${E(A, 0, X, Y)}${G(X)}+${E(A, 1, X, Y)}${G(Y)}`,
    L`${E(A, 2, X, Y)}${G(X)}+${E(A, 3, X, Y)}${G(Y)}`,
  ];

  // The one transform in force, as its entries m(i, X, Y).
  let T:
    | {
        m: (i: number, X: string, Y: string) => string;
        constant: boolean;
        image?: (x: number, y: number) => number[];
      }
    | undefined;

  const toggleChips = (on: boolean): MatrixLine["chips"] =>
    on
      ? [
          {
            action: "toggle",
            label: "Switch off",
            title: "Show the graph as it was",
            on: false,
          },
          {
            action: "again",
            label: "▶ Again",
            title: "Slide in again from where everything was",
            on: false,
          },
        ]
      : [
          {
            action: "toggle",
            label: "Switch on",
            title:
              "Move every row by this matrix; switching it on switches any other off",
            on: false,
          },
        ];

  for (const [id, read] of matrices) {
    if (read.kind !== "matrix") continue;
    const on = input.active === id;
    // Desmos refuses entries with x or y; the plugin reads those itself.
    if (read.varies) statements.set(id, STAND_IN_MATRIX);
    lines.set(id, {
      label: on ? "Transforms the graph" : "Matrix",
      transforming: on,
      note: read.varies ? "x and y inside: it bends the plane" : undefined,
      chips: toggleChips(on),
    });
    if (on)
      T = {
        m: (i, X, Y) => E(read.name, i, X, Y),
        constant: !read.varies,
        image: (X, Y) => {
          const at = (e: string) =>
            engine.valueAt(e, { ...sliders, x: X, y: Y });
          const [[a, b], [c, d]] = read.entries;
          return [at(a) * X + at(b) * Y, at(c) * X + at(d) * Y];
        },
      };
  }

  // ---- J(A) and H(f) ----
  const pointOf = (id: string, fallback: [number, number]) =>
    input.points.get(id) ?? fallback;
  for (const [id, read] of matrices) {
    if (read.kind !== "jacobian" && read.kind !== "hessian") continue;
    statements.set(id, STAND_IN_MATRIX);
    n++;
    const k = `${n}`;
    const on = input.active === id;
    const at = pointOf(id, read.kind === "jacobian" ? [1, 0.5] : [0.5, 0.5]);
    const p = `p_{vrm${k}}`;
    def(`p${k}`, L`${p}=\left(${at.map(numberLatex).join(",")}\right)`);
    draw(`pdot${k}`, p, {
      color: "#000000",
      pointSize: "12",
      label: "p",
      showLabel: true,
    });
    handles.push({ id, at });
    const pa = `${p}.x`;
    const pb = `${p}.y`;
    const kk = (i: number) => `k_{vrm${k}${i}}`;
    if (read.kind === "jacobian") {
      const A = byName.get(read.of)?.read;
      if (A?.kind !== "matrix") {
        lines.set(id, {
          label: "Not yet",
          error: `Define the matrix ${read.of} in a row first.`,
        });
        continue;
      }
      // A moves (x, y) to (P, Q) = A(x, y)·(x, y).
      const [[a, b], [c, d]] = A.entries;
      const J = engine.jacobian(L`${G(a)}x+${G(b)}y`, L`${G(c)}x+${G(d)}y`);
      const det = engine.determinant(J);
      J.flat().forEach((e, i) => {
        def(`j${k}${i}`, L`j_{vrm${k}${i}}\left(x,y\right)=${e}`);
        def(`jk${k}${i}`, L`${kk(i)}=j_{vrm${k}${i}}\left(${pa},${pb}\right)`);
      });
      const [PA, QA] = times(read.of, "x", "y");
      def(`jP${k}`, L`P_{vrm${k}}\left(x,y\right)=${PA}`);
      def(`jQ${k}`, L`Q_{vrm${k}}\left(x,y\right)=${QA}`);
      jacobianPicture(k, `P_{vrm${k}}`, `Q_{vrm${k}}`, kk, pa, pb);
      if (on)
        T = {
          m: (i) => kk(i),
          constant: true,
          image: (X, Y) => {
            const v = J.flat().map((e) =>
              engine.valueAt(e, { ...sliders, x: at[0], y: at[1] })
            );
            return [v[0] * X + v[1] * Y, v[2] * X + v[3] * Y];
          },
        };
      lines.set(id, {
        label: on ? "Transforms the graph" : "Symbolic",
        transforming: on,
        matrix: J.flat(),
        after: L`\det=${det}`,
        watch: L`\left[${[0, 1, 2, 3].map(kk).join(",")}\right]`,
        describe: ([j0, j1, j2, j3]) => {
          const D = j0 * j3 - j1 * j2;
          return {
            note: Number.isFinite(D)
              ? `at p: areas ×${shownNumber(Math.abs(D))}${D < 0 ? ", flipped" : ""}`
              : undefined,
          };
        },
        chips: [applyChip("J(p)", on)],
      });
    } else {
      const body = scalars.get(read.fn);
      if (body === undefined) {
        lines.set(id, {
          label: "Not yet",
          error: `Define ${read.fn}(x, y) = … in a row first.`,
        });
        continue;
      }
      const H = engine.hessian(body);
      H.flat().forEach((e, i) => {
        def(`h${k}${i}`, L`h_{vrm${k}${i}}\left(x,y\right)=${e}`);
        def(`hk${k}${i}`, L`${kk(i)}=h_{vrm${k}${i}}\left(${pa},${pb}\right)`);
      });
      const [g] = engine.jacobian(body, "0");
      g.forEach((gi, i) =>
        def(`g${k}${i}`, L`q_{vrm${k}${i}}=${subXY(gi, G(pa), G(pb))}`)
      );
      hessianPicture(k, body, kk, pa, pb);
      if (on)
        T = {
          m: (i) => kk(i),
          constant: true,
          image: (X, Y) => {
            const v = H.flat().map((e) =>
              engine.valueAt(e, { ...sliders, x: at[0], y: at[1] })
            );
            return [v[0] * X + v[1] * Y, v[2] * X + v[3] * Y];
          },
        };
      lines.set(id, {
        label: on ? "Transforms the graph" : "Symbolic",
        transforming: on,
        matrix: H.flat(),
        watch: L`\left[${kk(0)},${kk(1)},${kk(3)},q_{vrm${k}0},q_{vrm${k}1}\right]`,
        describe: (v) => ({ note: describeHessian(v) }),
        chips: [applyChip("H(p)", on)],
      });
    }
  }

  function applyChip(what: string, on: boolean) {
    return {
      action: "apply" as const,
      label: on ? `Stop applying ${what}` : `Apply ${what}`,
      title: `Move every row by the matrix at p, ${what}`,
      on,
    };
  }

  /**
   * At p: a small square, what the map makes of it (bent, red), and what
   * J(p) makes of it (a dashed parallelogram at T(p)): the Jacobian is the
   * best straight copy of the bend.
   */
  function jacobianPicture(
    k: string,
    P: string,
    Q: string,
    at: (i: number) => string,
    a: string,
    b: string
  ) {
    const h = "0.6";
    const Tm = (u: string, v: string) =>
      L`\left(${P}\left(${u},${v}\right),${Q}\left(${u},${v}\right)\right)`;
    const sq = [
      ["-1", "-1"],
      ["1", "-1"],
      ["1", "1"],
      ["-1", "1"],
    ];
    draw(
      `jsq${k}`,
      L`\operatorname{polygon}\left(${sq
        .map(
          ([u, v]) => L`\left(${a}+${u}\cdot${h}/2,${b}+${v}\cdot${h}/2\right)`
        )
        .join(",")}\right)`,
      { color: "#6b7280", fillOpacity: "0.12", lineOpacity: "0.6" }
    );
    const sides = [
      [L`${a}+\left(t-0.5\right)${h}`, L`${b}-${h}/2`],
      [L`${a}+${h}/2`, L`${b}+\left(t-0.5\right)${h}`],
      [L`${a}-\left(t-0.5\right)${h}`, L`${b}+${h}/2`],
      [L`${a}-${h}/2`, L`${b}-\left(t-0.5\right)${h}`],
    ];
    sides.forEach(([u, v], i) =>
      draw(`jside${k}${i}`, Tm(u, v), {
        color: "#c74440",
        lineWidth: "2.5",
        parametricDomain: { min: "0", max: "1" },
      })
    );
    const corner = ([u, v]: string[]) =>
      L`\left(${P}\left(${a},${b}\right)+${at(0)}\cdot${u}\cdot${h}/2+${at(1)}\cdot${v}\cdot${h}/2,${Q}\left(${a},${b}\right)+${at(2)}\cdot${u}\cdot${h}/2+${at(3)}\cdot${v}\cdot${h}/2\right)`;
    draw(
      `jpar${k}`,
      L`\operatorname{polygon}\left(${sq.map(corner).join(",")}\right)`,
      { color: "#2d70b3", fillOpacity: "0.18", lineStyle: "DASHED" }
    );
    const Tp = Tm(a, b);
    const pt = L`\left(${a},${b}\right)`;
    vectorArrow(`ji${k}`, pt, L`\left(${a}+${h}/2,${b}\right)`, "#388c46", 0.6);
    vectorArrow(`jj${k}`, pt, L`\left(${a},${b}+${h}/2\right)`, "#c74440", 0.6);
    vectorArrow(
      `Ji${k}`,
      Tp,
      L`\left(${P}\left(${a},${b}\right)+${at(0)}${h}/2,${Q}\left(${a},${b}\right)+${at(2)}${h}/2\right)`,
      "#388c46"
    );
    vectorArrow(
      `Jj${k}`,
      Tp,
      L`\left(${P}\left(${a},${b}\right)+${at(1)}${h}/2,${Q}\left(${a},${b}\right)+${at(3)}${h}/2\right)`,
      "#c74440"
    );
    draw(`jTp${k}`, Tp, { color: "#000000", label: "T(p)", showLabel: true });
  }

  /**
   * At p: the contours of f, the directions f curves most and least (blue
   * up, red down), and the shape of its second-order part: an ellipse over
   * a bowl or cap, a hyperbola over a saddle.
   */
  function hessianPicture(
    k: string,
    body: string,
    c: (i: number) => string,
    a: string,
    b: string
  ) {
    const F = `F_{vrm${k}}`;
    def(`hf${k}`, L`${F}\left(x,y\right)=${body}`);
    // F(x, y) = [levels] would define F again; this is a curve.
    draw(`hlev${k}`, L`${F}\left(x,y\right)-\left[-6,-5.5,...,6\right]=0`, {
      color: "#9aa5b1",
      lineWidth: "1",
      lineOpacity: "0.55",
    });
    const l1 = `l_{vrm${k}1}`;
    const l2 = `l_{vrm${k}2}`;
    const phi = `\\phi_{vrm${k}}`;
    const big = `m_{vrm${k}}`;
    const root = L`\sqrt{\left(\frac{${c(0)}-${c(3)}}{2}\right)^{2}+${c(1)}^{2}}`;
    def(`hl1${k}`, L`${l1}=\frac{${c(0)}+${c(3)}}{2}+${root}`);
    def(`hl2${k}`, L`${l2}=\frac{${c(0)}+${c(3)}}{2}-${root}`);
    def(
      `hphi${k}`,
      L`${phi}=\frac{1}{2}\arctan\left(2${c(1)},${c(0)}-${c(3)}\right)`
    );
    def(
      `hmax${k}`,
      L`${big}=\max\left(\left|${l1}\right|,\left|${l2}\right|,0.000001\right)`
    );
    const dirs = [
      [l1, L`\cos${phi}`, L`\sin${phi}`],
      [l2, L`-\sin${phi}`, L`\cos${phi}`],
    ];
    dirs.forEach(([l, ex, ey], i) => {
      const len = L`1.4\frac{\left|${l}\right|}{${big}}`;
      for (const [sign, color] of [
        [">", "#2d70b3"],
        ["<", "#c74440"],
      ])
        draw(
          `hax${k}${i}${sign === ">" ? "p" : "n"}`,
          L`\left(${a}+t${len}\left(${ex}\right),${b}+t${len}\left(${ey}\right)\right)\left\{${l}${sign}0\right\}`,
          { color, lineWidth: "4", parametricDomain: { min: "-1", max: "1" } }
        );
    });
    const q = L`${c(0)}\left(x-${a}\right)^{2}+2${c(1)}\left(x-${a}\right)\left(y-${b}\right)+${c(3)}\left(y-${b}\right)^{2}`;
    ["", "-"].forEach((side, i) =>
      draw(`hq${k}${i}`, L`${q}=${side}0.5${big}`, {
        color: "#7b4ea8",
        lineWidth: "2",
      })
    );
  }

  // ---- the transform, and the slide into it ----
  const slide = {
    id: "dsm-vr-m-s",
    latex: (s: number) => `s_{vrm}=${numberLatex(Number(s.toFixed(4)))}`,
  };
  extras.set(slide.id, { latex: slide.latex(T ? input.s : 1) });
  let inverse: string[] | undefined;
  if (T) {
    def(
      "X",
      L`X_{vrm}\left(x,y\right)=${T.m(0, "x", "y")}x+${T.m(1, "x", "y")}y`
    );
    def(
      "Y",
      L`Y_{vrm}\left(x,y\right)=${T.m(2, "x", "y")}x+${T.m(3, "x", "y")}y`
    );
    def(
      "U",
      L`U_{vrm}\left(x,y\right)=\left(1-s_{vrm}\right)x+s_{vrm}X_{vrm}\left(x,y\right)`
    );
    def(
      "V",
      L`V_{vrm}\left(x,y\right)=\left(1-s_{vrm}\right)y+s_{vrm}Y_{vrm}\left(x,y\right)`
    );
    // A matrix of numbers has an inverse, which moves a curve given only by
    // an equation.
    if (T.constant) {
      const M = (i: number) => `n_{vrm${i}}`;
      ["1", "0", "0", "1"].forEach((one, i) =>
        def(
          `n${i}`,
          L`${M(i)}=\left(1-s_{vrm}\right)${one}+s_{vrm}${T.m(i, "0", "0")}`
        )
      );
      const D = L`\left(${M(0)}${M(3)}-${M(1)}${M(2)}\right)`;
      inverse = [
        L`\frac{${M(3)}x-${M(1)}y}{${D}}`,
        L`\frac{-${M(2)}x+${M(0)}y}{${D}}`,
      ];
    }
  }
  const U = (a: string, b: string) => L`U_{vrm}\left(${a},${b}\right)`;
  const V = (a: string, b: string) => L`V_{vrm}\left(${a},${b}\right)`;
  /** Where a point of the plane is drawn. */
  const place = (a: string, b: string) =>
    T ? L`\left(${U(a, b)},${V(a, b)}\right)` : L`\left(${a},${b}\right)`;
  const placePoint = (P: string) => place(`${P}.x`, `${P}.y`);

  // ---- products ----
  const values = (w: number[]) => w.map(shownNumber).join(", ");
  for (const [id, read] of matrices) {
    const row = rows.find((r) => r.id === id);
    const color = row?.color ?? "#000000";
    if (read.kind === "timesVector") {
      statements.set(id, STAND_IN_MATRIX);
      const v = vectors.get(read.v);
      if (!v || !byName.has(read.A)) {
        lines.set(id, {
          label: "Not yet",
          error: `Define the matrix ${read.A} and the vector ${read.v} first.`,
        });
        continue;
      }
      const [X, Y] = times(read.A, `${v.native}.x`, `${v.native}.y`);
      if (!row?.hidden)
        vectorArrow(`tv${tag(id)}`, place("0", "0"), place(X, Y), color);
      lines.set(id, {
        label: "Vector",
        watch: L`\left[${X},${Y}\right]`,
        describe: (w) => ({
          note: w.length === 2 ? `= ⟨${values(w)}⟩` : undefined,
        }),
      });
    }
    if (read.kind === "timesPoint") {
      statements.set(id, STAND_IN_MATRIX);
      if (!byName.has(read.A)) {
        lines.set(id, {
          label: "Not yet",
          error: `Define the matrix ${read.A} in a row first.`,
        });
        continue;
      }
      const [X, Y] = times(read.A, read.p, read.q);
      if (!row?.hidden) {
        if (!T)
          draw(`tp0${tag(id)}`, L`\left(${read.p},${read.q}\right)`, {
            color,
            pointOpacity: "0.3",
          });
        draw(`tp1${tag(id)}`, place(X, Y), { color });
      }
      lines.set(id, {
        label: "Point",
        watch: L`\left[${X},${Y}\right]`,
        describe: (w) => ({
          note: w.length === 2 ? `= (${values(w)})` : undefined,
        }),
      });
    }
    if (read.kind === "product") {
      const A = byName.get(read.A)?.read;
      const B = byName.get(read.B)?.read;
      if (A?.kind !== "matrix" || B?.kind !== "matrix") continue;
      statements.set(id, STAND_IN_MATRIX);
      if (A.varies || B.varies) {
        lines.set(id, {
          label: "Not yet",
          error: "Products of matrices with x or y inside are for later.",
        });
        continue;
      }
      const e = (i: number, j: number) =>
        L`${E(read.A, 2 * i, "0", "0")}${E(read.B, j, "0", "0")}+${E(read.A, 2 * i + 1, "0", "0")}${E(read.B, 2 + j, "0", "0")}`;
      lines.set(id, {
        label: "Matrix",
        note: `${read.B} first, then ${read.A}`,
        watch: L`\left[${e(0, 0)},${e(0, 1)},${e(1, 0)},${e(1, 1)}\right]`,
        describe: (w) => (w.length === 4 ? { matrix: w.map(shownNumber) } : {}),
      });
    }
  }

  // ---- moved copies of what the rows draw ----
  if (T) {
    const span = bounds.right - bounds.left;
    const domain = {
      min: numberLatex(Math.floor(bounds.left - span)),
      max: numberLatex(Math.ceil(bounds.right + span)),
    };
    for (const row of rows) {
      if (row.hidden || matrices.has(row.id)) continue;
      const r = readDrawn(row.latex);
      if (!r) continue;
      const key = `copy-${tag(row.id)}`;
      if (r.kind === "explicit") {
        const g = `g_{vrmc${tag(row.id)}}`;
        def(`g-${tag(row.id)}`, L`${g}\left(${r.of}\right)=${r.body}`);
        const gt = L`${g}\left(t\right)`;
        const [a, b] = r.of === "x" ? ["t", gt] : [gt, "t"];
        draw(key, place(a, b), { color: row.color, parametricDomain: domain });
      } else if (r.kind === "parametric") {
        draw(key, place(r.a, r.b), {
          color: row.color,
          parametricDomain: {
            min: orDefault(row.domain?.min, "0"),
            max: orDefault(row.domain?.max, "1"),
          },
        });
      } else if (r.kind === "point") {
        draw(key, place(r.a, r.b), { color: row.color });
      } else if (inverse) {
        draw(key, subXY(r.latex, G(inverse[0]), G(inverse[1])), {
          color: row.color,
        });
      } else if (r.latex.split("=").length === 2 && !INEQUALITY.test(r.latex)) {
        // No inverse to write down: traced here, and Desmos carries the ends
        // of its short pieces through the matrix, live.
        const pad = span / 2;
        const seg = engine.implicitSegments(
          r.latex,
          {
            left: bounds.left - pad,
            right: bounds.right + pad,
            bottom: bounds.bottom - pad,
            top: bounds.top + pad,
          },
          sliders
        );
        if (!seg.x1.length) continue;
        const list = (k: string) => L`Z_{vrm${k}${tag(row.id)}}`;
        for (const k of ["x1", "y1", "x2", "y2"] as const)
          def(
            `i${k}-${tag(row.id)}`,
            L`${list(k)}=\left[${seg[k].map((v) => v.toFixed(4)).join(",")}\right]`
          );
        const along = (a: string, b: string) =>
          L`${list(a)}+t\left(${list(b)}-${list(a)}\right)`;
        draw(key, place(along("x1", "x2"), along("y1", "y2")), {
          color: row.color,
          lineWidth: "2.5",
          parametricDomain: { min: "0", max: "1" },
        });
      } else continue;
      hide.add(row.id);
    }
    // The plugin's own vectors, curves and fields.
    for (const v of input.vectors) {
      if (v.hidden) continue;
      vectorArrow(
        `copy-${tag(v.id)}`,
        placePoint(v.tail),
        place(`${v.tail}.x+${v.native}.x`, `${v.tail}.y+${v.native}.y`),
        v.color
      );
      hide.add(v.id);
    }
    for (const c of input.curves) {
      draw(`copy-${tag(c.id)}`, place(c.parts[0], c.parts[1]), {
        color: c.color,
        parametricDomain: c.domain,
      });
      hide.add(c.id);
    }
    for (const f of input.fields) {
      def(`fend-${tag(f.id)}`, L`W_{vrmf${tag(f.id)}}=${f.end}`);
      usesVectors = true;
      draw(
        `copy-${tag(f.id)}`,
        L`\operatorname{vector}\left(${placePoint(f.grid)},${placePoint(`W_{vrmf${tag(f.id)}}`)}\right)`,
        { color: f.color }
      );
      hide.add(f.id);
    }

    // The plane itself: x = k and y = k, the axes darker. Only the moved
    // plane is shown, so Desmos's own grid goes.
    const tick = tickStep((bounds.right - bounds.left) / 10);
    const reach =
      2 *
      Math.max(
        Math.abs(bounds.left),
        Math.abs(bounds.right),
        Math.abs(bounds.bottom),
        Math.abs(bounds.top)
      );
    const R = Math.ceil(reach / tick) * tick;
    const half = tick / 2;
    def(
      "K",
      L`K_{vrm}=\left[${numberLatex(-R)},${numberLatex(-R + half)},...,${numberLatex(R)}\right]`
    );
    const range = { min: numberLatex(-R), max: numberLatex(R) };
    const plane: [string, string, string, string, string][] = [
      ["K_{vrm}", "t", PLANE, "1", "0.5"],
      ["t", "K_{vrm}", PLANE, "1", "0.5"],
      ["0", "t", AXIS, "2.2", "0.95"],
      ["t", "0", AXIS, "2.2", "0.95"],
    ];
    plane.forEach(([a, b, color, lineWidth, lineOpacity], i) =>
      draw(`grid${i}`, place(a, b), {
        color,
        lineWidth,
        lineOpacity,
        parametricDomain: range,
      })
    );
    // Numbers where (k, 0) and (0, k) landed, spaced as Desmos spaces its
    // own, so a coordinate can still be read off the bent grid.
    axisLabels(T.image, tick, Math.min(R, 40 * tick)).forEach(
      ({ a, b, text, side }, i) =>
        draw(`tick${i}`, place(numberLatex(a), numberLatex(b)), {
          color: AXIS,
          pointSize: "5",
          label: text,
          showLabel: true,
          labelOrientation: side,
          labelSize: "0.85",
        })
    );
  }

  return {
    extras,
    statements,
    hide,
    lines,
    on: T !== undefined,
    usesVectors,
    handles,
    slide,
  };
}

/** What a claimed matrix row evaluates as: nothing, and no error. */
const STAND_IN_MATRIX = String.raw`y=0\left\{x<x\right\}`;
