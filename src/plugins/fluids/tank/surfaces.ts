/**
 * What Desmos 3D has drawn, as solids for the tank. Desmos hands the page every
 * surface's own function, compiled, with its mesh, in the same call as the
 * redraw that shows them, so nothing is read from the LaTeX again and what the
 * water meets is what is seen.
 *
 * z = f(x, y) is solid below, and an equation or an inequality where its left
 * is less than its right, or where it holds. A parametric surface has no
 * inside: it stands as a plate.
 */

import { atPoint, onCard, onLattice, type OnCard } from "./lattice";

/** The parts read of Desmos's sketch of an expression (grapher3d). */
export interface Branch3D {
  branchMode: number;
  compiled?: { args: string[]; source: string };
  /** Its numbers that sliders move are apart: _DCG_SC_0 is the first of them. */
  restrictionShader?: { source: string; shaderUniforms?: readonly unknown[] };
  meshData?: {
    positions: ArrayLike<number>;
    normals: ArrayLike<number>;
    faces: ArrayLike<number>;
    uvs?: ArrayLike<number>;
    isDomainCube?: boolean;
  };
  position?: readonly number[];
  radius?: readonly number[];
}

/** What a branch is, by Desmos's branchMode. */
const PARAMETRIC = 103;
const Z_OF = 106;
const X_OF = 107;
const Y_OF = 108;
const IMPLICIT = 112;
const INEQUALITY = 113;
const ELLIPSOID = 118;
export const SURFACES = new Set([
  PARAMETRIC,
  Z_OF,
  X_OF,
  Y_OF,
  IMPLICIT,
  INEQUALITY,
  ELLIPSOID,
]);
const HEIGHT_AXIS: Record<number, number> = { [X_OF]: 0, [Y_OF]: 1, [Z_OF]: 2 };

/**
 * The tank on the graph: its corner, and how many units a metre is along x, y
 * and z. The solver's second axis is up, so there it goes x, z, y.
 */
export interface Place3D {
  min: readonly number[];
  metre: readonly number[];
}
export interface Lattice {
  /** Corners of cells along the solver's axes. */
  nodes: readonly number[];
  cell: number;
}

/** What Desmos's shaders call, as its compiled code says it. */
const SAID: Record<string, string> = Object.fromEntries(
  ["sin", "cos", "tan", "exp", "log", "sqrt", "atan", "tanh"].map((name) => [
    name,
    `BuiltIn.${name}`,
  ])
);
Object.assign(SAID, {
  abs: "Math.abs",
  max: "Math.max",
  min: "Math.min",
  dcg_ln: "BuiltIn.log",
  dcg_mod: "BuiltIn.mod",
});
/** A restriction with its numbers in their places. */
const whole = (shader: Branch3D["restrictionShader"]) =>
  shader?.source.replace(/\b_DCG_SC_(\d+)\b/g, (name, k) =>
    typeof shader.shaderUniforms?.[k] === "number"
      ? `(${shader.shaderUniforms[k]})`
      : name
  ) ?? "";
const POWERS = new Set([
  "pow",
  "dcg_oddpow",
  "dcg_evenpow",
  "dcg_powNaNForNegative",
]);

/**
 * A restriction such as {x > 0}, from the shader Desmos has of it, as compiled
 * code that is less than nought where it holds: one side less the other, the
 * greater of two where both must hold, and the less where either may.
 */
export function restriction(shader: string): string | undefined {
  const [, text] = /^\s*return([^;]*);\s*$/.exec(shader) ?? [];
  const tokens =
    text?.match(/\d*\.?\d+(?:e[+-]?\d+)?|\w+|&&|\|\||[<>]=?|\S/g) ?? [];
  let i = 0;
  const fail = () => {
    throw new Error("Not read");
  };
  const want = (t: string) => (tokens[i++] === t ? t : fail());
  const less = (a: string, b: string) => `((${a})-(${b}))`;
  const both = (a: string, b: string) => `(Math.max(${a},${b}))`;
  const either = (a: string, b: string) => `(Math.min(${a},${b}))`;
  const PAIRS: Record<string, (a: string, b: string) => string> = {
    dcg_greater: (a, b) => less(b, a),
    dcg_greater_equal: (a, b) => less(b, a),
    dcg_greaterEqual: (a, b) => less(b, a),
    dcg_less: less,
    dcg_less_equal: less,
    dcg_lessEqual: less,
    dcg_and: both,
    dcg_or: either,
  };
  function atom(): string {
    const t = tokens[i++] ?? fail();
    if (t === "-") return `(-${atom()})`;
    if (t === "(") {
      const inner = any();
      want(")");
      return inner;
    }
    if (/^[\d.]/.test(t)) return `(${Number(t)})`;
    if (/^[xyzuv]$/.test(t)) return t;
    want("(");
    const parts = [any()];
    while (tokens[i] === ",") {
      i++;
      parts.push(any());
    }
    want(")");
    if (t in PAIRS && parts.length === 2) return PAIRS[t](parts[0], parts[1]);
    if (t === "dcg_square") return `((${parts[0]})**2)`;
    if (POWERS.has(t) && parts.length === 2)
      return `((${parts[0]})**${/^\([\d.]+\)$/.test(parts[1]) ? parts[1] : `(${parts[1]})`})`;
    // Of two numbers it is the angle to them both; of one, that to it and 1.
    if (t === "dcg_arctan" && parts[1] === "(1)")
      return `(BuiltIn.atan(${parts[0]}))`;
    return t in SAID ? `(${SAID[t]}(${parts.join()}))` : fail();
  }
  const level =
    (signs: string[], next: () => string, make: typeof less) => () => {
      let out = next();
      while (signs.includes(tokens[i])) out = make(out, (i++, next()));
      return out;
    };
  const chain = (signs: string[], next: () => string) => () => {
    let out = next();
    while (signs.includes(tokens[i])) out = `(${out}${tokens[i++]}${next()})`;
    return out;
  };
  const sum = chain(["+", "-"], chain(["*", "/"], atom));
  function compared(): string {
    const a = sum();
    if (!/^[<>]=?$/.test(tokens[i] ?? "")) return a;
    return tokens[i++].startsWith("<") ? less(a, sum()) : less(sum(), a);
  }
  const all = level(["&&"], compared, both);
  const any: () => string = level(["||"], () => all(), either);
  try {
    const out = any();
    return i === tokens.length && tokens.length > 0
      ? `return ${out};`
      : undefined;
  } catch {
    return undefined;
  }
}

/** A sheet's height on the lattice of its two other axes, from its mesh. */
function heights(
  mesh: NonNullable<Branch3D["meshData"]>,
  axis: number,
  lines: readonly ArrayLike<number>[]
) {
  const [a, b] = [0, 1, 2].filter((k) => k !== axis);
  const [as, bs] = [lines[a], lines[b]];
  const out = new Float32Array(as.length * bs.length).fill(NaN);
  const { positions: p, faces } = mesh;
  const [a0, da] = [as[0], as[1] - as[0]];
  const [b0, db] = [bs[0], bs[1] - bs[0]];
  const e = 1e-6;
  for (let f = 0; f + 2 < faces.length; f += 3) {
    const [i, j, k] = [3 * faces[f], 3 * faces[f + 1], 3 * faces[f + 2]];
    const u = [i, j, k].map((q) => (p[q + a] - a0) / da);
    const v = [i, j, k].map((q) => (p[q + b] - b0) / db);
    const area = (u[1] - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (v[1] - v[0]);
    if (!(Math.abs(area) > 1e-12)) continue;
    const u1 = Math.min(as.length - 1, Math.floor(Math.max(...u) + e));
    const v1 = Math.min(bs.length - 1, Math.floor(Math.max(...v) + e));
    for (let m = Math.max(0, Math.ceil(Math.min(...u) - e)); m <= u1; m++)
      for (let n = Math.max(0, Math.ceil(Math.min(...v) - e)); n <= v1; n++) {
        const s =
          ((m - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (n - v[0])) / area;
        const t =
          ((u[1] - u[0]) * (n - v[0]) - (m - u[0]) * (v[1] - v[0])) / area;
        if (s < -1e-4 || t < -1e-4 || s + t > 1 + 1e-4) continue;
        out[m + as.length * n] =
          p[i + axis] +
          s * (p[j + axis] - p[i + axis]) +
          t * (p[k + axis] - p[i + axis]);
      }
  }
  return out;
}

/** Further than this from a solid it is not asked how far, metres. */
const FAR = 0.25;

const EQUATIONS = new Set([IMPLICIT, INEQUALITY, ELLIPSOID]);

/**
 * Desmos's code for it, or for a sphere what that would be. A part of the plane,
 * as x < 1 is in 3D, has none, but only a flat mesh and a restriction.
 */
function codeOf(branch: Branch3D) {
  const { branchMode, compiled, position: c, radius: r, meshData } = branch;
  const axis = HEIGHT_AXIS[branchMode] as number | undefined;
  if (!compiled && meshData && axis !== undefined) {
    const { positions: p } = meshData;
    for (let i = axis; i < p.length; i += 3)
      if (p[i] !== p[axis]) return undefined;
    return p.length > 0 ? `return (${p[axis]});` : undefined;
  }
  if (branchMode !== ELLIPSOID)
    return compiled?.args.every((name) => "xyz".includes(name))
      ? compiled.source
      : undefined;
  const parts = [..."xyz"].map((x, k) => `(((${x}-(${c![k]}))/(${r![k]}))**2)`);
  return `return ${parts.join("+")}-(1);`;
}

/** What is less than nought inside, at every corner in the solver's order. */
function levelOf(
  branch: Branch3D,
  [xs, ys, zs]: readonly ArrayLike<number>[]
): Float32Array | undefined {
  const { branchMode: mode } = branch;
  const source = codeOf(branch);
  if (source === undefined) return undefined;
  try {
    const level = onLattice(source, ["y", "z", "x"], [ys, zs, xs]);
    if (mode === INEQUALITY)
      for (let i = 0; i < level.length; i++) level[i] = -level[i];
    return level;
  } catch {
    return undefined;
  }
}

/** Where the corners are along the graph's x, y and z. */
function linesOf({ min, metre }: Place3D, { nodes, cell }: Lattice) {
  return [nodes[0], nodes[2], nodes[1]].map((n, axis) =>
    Float64Array.from(
      { length: n },
      (_, i) => min[axis] + i * cell * metre[axis]
    )
  );
}

/** An inequality is a clipped box to look at, and beside it its boundary. */
const isOnlySeen = ({ branchMode, compiled, meshData }: Branch3D) =>
  SURFACES.has(branchMode) &&
  !compiled &&
  (branchMode === INEQUALITY || meshData?.isDomainCube === true);

/** An equation the graphics card works out by itself. */
export interface Equation extends OnCard {
  /** Whether it is solid where this is more than nought, not less. */
  above: boolean;
  /** Where it is there at all: where this is less than nought. */
  limit?: string;
  /** A sheet: cut off, a surface is open, and water gets at both its sides. */
  thin?: boolean;
}
/** Of what is before the numbers of an equation: see drawn.js. */
const HEAD = 2;
export function equationOf(
  branch: Branch3D,
  place: Place3D,
  lattice: Lattice
): Equation | undefined {
  const { branchMode: mode, restrictionShader } = branch;
  if (isOnlySeen(branch) || mode === PARAMETRIC) return undefined;
  const axis = HEIGHT_AXIS[mode] as number | undefined;
  let source = codeOf(branch);
  if (source === undefined) return undefined;
  if (axis !== undefined) {
    // Solid from it down, as a sheet is.
    const [, height] = /^return ([^;]*);\s*$/.exec(source) ?? [];
    if (!height) return undefined;
    source = `return (${"xyz"[axis]})-(${height});`;
  }
  const lines = linesOf(place, lattice);
  const axes = [..."xyz"];
  const above = mode === INEQUALITY;
  const card = onCard(source, axes, lines, HEAD);
  if (!card || !restrictionShader || above) return card && { ...card, above };
  const held = restriction(whole(restrictionShader));
  // Its own numbers and tables come after.
  const limit = held && onCard(held, axes, lines, card.tab.length);
  if (!limit) return undefined;
  limit.tab.set(card.tab);
  return {
    code: card.code,
    tab: limit.tab,
    above,
    limit: limit.code,
    thin: true,
  };
}

/**
 * Where all that stands beside sheets is one equation, its level alone: the
 * graphics card makes distances of it (drawn.js).
 */
export function loneLevel(
  branches: readonly Branch3D[],
  place: Place3D,
  lattice: Lattice
): Float32Array | undefined {
  const others = branches.filter((b) => !isSheet(b) && !isOnlySeen(b));
  const [only] = others;
  if (others.length !== 1 || !EQUATIONS.has(only.branchMode)) return undefined;
  if (only.restrictionShader && only.branchMode !== INEQUALITY)
    return undefined;
  const level = levelOf(only, linesOf(place, lattice));
  // The card may take what is not a number for any. It asks for less than this.
  if (level)
    for (let i = 0; i < level.length; i++)
      if (!(Math.abs(level[i]) < 1e30)) level[i] = level[i] < 0 ? -1e29 : 1e31;
  return level;
}

/** Fills `out` with how far each corner is from the solid, where nearer. */
export function addSolid(
  out: Float32Array,
  branch: Branch3D,
  place: Place3D,
  { nodes, cell }: Lattice,
  /** Where sheets go instead, if given. */
  sheets?: Sheet[]
): boolean {
  const { branchMode: mode, compiled, meshData, restrictionShader } = branch;
  if (!SURFACES.has(mode)) return false;
  if (isOnlySeen(branch)) return true;
  const [nx, ny, nz] = nodes;
  const { min, metre } = place;
  const [xs, ys, zs] = linesOf(place, { nodes, cell });
  if (mode === PARAMETRIC)
    return meshData !== undefined && plate(out, branch, place, { nodes, cell });

  let limit: Float32Array | undefined;
  if (mode !== INEQUALITY && restrictionShader)
    try {
      const held = restriction(whole(restrictionShader));
      if (!held) return false;
      limit = onLattice(held, ["y", "z", "x"], [ys, zs, xs]);
    } catch {
      return false;
    }
  // Made when asked for: a plain sheet needs none.
  let level = new Float32Array(0);
  const axis = HEIGHT_AXIS[mode] as number | undefined;
  if (axis !== undefined) {
    const lines = [xs, ys, zs];
    const [a, b] = [0, 1, 2].filter((k) => k !== axis);
    const [as, bs] = [lines[a], lines[b]];
    let height: Float32Array | undefined;
    try {
      const axes = [b, a].map((k) => "xyz"[k]);
      if (compiled!.args.every((name) => axes.includes(name)))
        height = onLattice(compiled!.source, axes, [bs, as]);
    } catch {
      height = undefined;
    }
    if (!height) {
      if (!meshData) return false;
      height = heights(meshData, axis, lines);
    }
    if (!limit) {
      const sheet = sheetOf(
        height,
        axis,
        [as.length, bs.length],
        cell,
        min[axis],
        metre[axis]
      );
      if (sheets) sheets.push(sheet);
      else addSheet(out, sheet, nodes, cell);
      return true;
    }
    level = new Float32Array(nx * ny * nz);
    for (let k = 0, i = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let x = 0; x < nx; x++, i++) {
          const here = axis === 2 ? zs[j] : axis === 1 ? ys[k] : xs[x];
          const h =
            height[
              axis === 2 ? x + nx * k : axis === 1 ? x + nx * j : k + nz * j
            ];
          // Where it is not defined nothing stands.
          level[i] = Number.isFinite(h) ? here - h : NaN;
        }
  } else {
    const found = levelOf(branch, [xs, ys, zs]);
    if (!found) return false;
    level = found;
  }
  const far = distances(level, nodes, cell);
  if (limit) {
    const off = distances(limit, nodes, cell);
    // Cut off, it is open: a sheet, with no inside.
    for (let i = 0; i < far.length; i++)
      far[i] = Math.max(Math.abs(far[i]) - THICK * cell, off[i]);
  }
  for (let i = 0; i < out.length; i++) if (far[i] < out[i]) out[i] = far[i];
  return true;
}

/**
 * A plain sheet: where it cuts each line along its axis, in metres of the tank,
 * and how much nearer it is than along that line. All a playing slider asks for
 * at every picture; the graphics card makes the rest of it (drawn.js).
 */
export interface Sheet {
  /** The solver's: 0 is x, 1 is up, 2 is the graph's y. */
  axis: number;
  /** Two numbers a column, by its two other axes in the solver's order. */
  columns: Float32Array;
}
/** Nowhere near the tank. */
const AWAY = -1e6;

function sheetOf(
  height: Float32Array,
  axis: number,
  [na, nb]: readonly number[],
  cell: number,
  least: number,
  metre: number
): Sheet {
  const slope = 1 / (2 * cell * metre);
  const columns = new Float32Array(2 * na * nb);
  for (let n = 0, i = 0; n < nb; n++)
    for (let m = 0; m < na; m++, i++) {
      const h = height[i];
      const u = m > 0 && m < na - 1 ? 1 : 2;
      const v = n > 0 && n < nb - 1 ? 1 : 2;
      let du = height[m < na - 1 ? i + 1 : i] - height[m > 0 ? i - 1 : i];
      let dv = height[n < nb - 1 ? i + na : i] - height[n > 0 ? i - na : i];
      if (!Number.isFinite(du)) du = 0;
      if (!Number.isFinite(dv)) dv = 0;
      // Where it is not defined nothing stands.
      const at = (h - least) / metre;
      columns[2 * i] = at > AWAY && at < -AWAY ? at : AWAY;
      columns[2 * i + 1] =
        1 / Math.sqrt(1 + (du * u * slope) ** 2 + (dv * v * slope) ** 2);
    }
  // Of x and up the solver's order is the graph's; of x and y likewise, and
  // of the graph's y and z it is the other way about.
  if (axis !== 0) return { axis: axis === 1 ? 2 : 1, columns };
  const turned = new Float32Array(columns.length);
  for (let n = 0; n < nb; n++)
    for (let m = 0; m < na; m++)
      for (let k = 0; k < 2; k++)
        turned[2 * (n + nb * m) + k] = columns[2 * (m + na * n) + k];
  return { axis: 0, columns: turned };
}

/** Whether a branch may be read as a sheet alone. */
export const isSheet = (branch: Branch3D) =>
  branch.branchMode in HEIGHT_AXIS && !branch.restrictionShader;

/** Whether it asks for no distances of its own. */
export const isNothing = (branch: Branch3D) =>
  isSheet(branch) || isOnlySeen(branch);

function addSheet(
  out: Float32Array,
  { axis, columns }: Sheet,
  nodes: readonly number[],
  cell: number
) {
  const strides = [1, nodes[0], nodes[0] * nodes[1]];
  const [a, b] = [0, 1, 2].filter((k) => k !== axis);
  for (let c = 0; c < nodes[axis]; c++)
    for (let n = 0; n < nodes[b]; n++) {
      let to = c * strides[axis] + n * strides[b];
      let i = 2 * n * nodes[a];
      for (let m = 0; m < nodes[a]; m++, to += strides[a], i += 2) {
        const d = (c * cell - columns[i]) * columns[i + 1];
        if (d < out[to]) out[to] = d < -FAR ? -FAR : d;
      }
    }
}

/** To first order, a level over how steep it is; exact where it is a plane. */
function distances(
  level: Float32Array,
  nodes: readonly number[],
  cell: number
) {
  const [nx, ny, nz] = nodes;
  const out = new Float32Array(level.length);
  const steps = [1, nx, nx * ny];
  const [one, two] = [1 / cell, 1 / (2 * cell)];
  for (let k = 0, i = 0; k < nz; k++) {
    const [zl, zh] = [k > 0 ? -steps[2] : 0, k < nz - 1 ? steps[2] : 0];
    const zs = zl && zh ? two : one;
    for (let j = 0; j < ny; j++) {
      const [yl, yh] = [j > 0 ? -nx : 0, j < ny - 1 ? nx : 0];
      const ys = yl && yh ? two : one;
      for (let x = 0; x < nx; x++, i++) {
        const v = level[i];
        const xl = x > 0 ? -1 : 0;
        const xh = x < nx - 1 ? 1 : 0;
        const a = (level[i + xh] - level[i + xl]) * (xl && xh ? two : one);
        const b = (level[i + yh] - level[i + yl]) * ys;
        const c = (level[i + zh] - level[i + zl]) * zs;
        const all = a * a + b * b + c * c;
        if (all < Infinity) {
          const d = v / Math.max(Math.sqrt(all), 1e-9);
          out[i] = d < -FAR ? -FAR : d > FAR ? FAR : d;
          continue;
        }
        // Beside where it is not defined.
        if (!(v < Infinity)) {
          out[i] = FAR;
          continue;
        }
        let steep = 0;
        for (let a = 0; a < 3; a++) {
          const at = a === 0 ? x : a === 1 ? j : k;
          let lo = at > 0 ? level[i - steps[a]] : v;
          let hi = at < nodes[a] - 1 ? level[i + steps[a]] : v;
          let wide = at > 0 && at < nodes[a] - 1 ? 2 : 1;
          if (!Number.isFinite(lo)) [lo, wide] = [v, 1];
          if (!Number.isFinite(hi)) [hi, wide] = [v, 1];
          steep += ((hi - lo) / (wide * cell)) ** 2;
        }
        const d = v / Math.max(Math.sqrt(steep), 1e-9);
        out[i] = Math.max(-FAR, Math.min(FAR, d));
      }
    }
  }
  return out;
}

/** A plate's points and which way each faces, in cells of the solver. */
export type Plate = Float32Array;
/** Half of how thick a sheet is that has no inside, in cells. */
const THICK = 0.75;
/** As many points as a plate may have for the card to do it. */
const MOST_POINTS = 65535;
/** A parametric surface for the graphics card: six numbers a point. */
export function plateOf(
  { branchMode, meshData, restrictionShader }: Branch3D,
  { min, metre }: Place3D,
  { cell }: Lattice,
  most = MOST_POINTS
): Plate | undefined {
  if (branchMode !== PARAMETRIC || !meshData) return undefined;
  const { positions: p, normals, uvs = [] } = meshData;
  if (p.length > 3 * most) return undefined;
  let holds: ((at: readonly number[]) => number) | undefined;
  if (restrictionShader) {
    const limit = restriction(whole(restrictionShader));
    if (!limit) return undefined;
    try {
      holds = atPoint(limit, ["x", "y", "z", "u", "v"]);
    } catch {
      return undefined;
    }
  }
  const out = new Float32Array(2 * p.length);
  let to = 0;
  for (let q = 0; q + 2 < p.length; q += 3) {
    const [x, y, z] = [0, 2, 1].map(
      (k) => (p[q + k] - min[k]) / metre[k] / cell
    );
    if (!Number.isFinite(x + y + z)) continue;
    if (holds) {
      const uv = (2 * q) / 3;
      const at = [p[q], p[q + 1], p[q + 2], uvs[uv], uvs[uv + 1]];
      if (!(holds(at) <= 0)) continue;
    }
    const [a, b, c] = [0, 2, 1].map((k) => normals[q + k] * metre[k]);
    const size = Math.hypot(a, b, c) || 1;
    out.set([x, y, z, a / size, b / size, c / size], to);
    to += 6;
  }
  return out.subarray(0, to);
}

/** A sheet with no inside, as a plate a cell and a half thick. */
function plate(
  out: Float32Array,
  branch: Branch3D,
  place: Place3D,
  { nodes, cell }: Lattice
) {
  const [nx, ny, nz] = nodes;
  const points = plateOf(branch, place, { nodes, cell }, Infinity);
  if (!points) return false;
  const nearest = new Float32Array(out.length).fill(Infinity);
  const off = new Float32Array(out.length);
  const reach = 3;
  for (let q = 0; q < points.length; q += 6) {
    const [x, y, z, a, b, c] = points.subarray(q, q + 6);
    const [x0, x1] = [
      Math.max(0, Math.ceil(x - reach)),
      Math.min(nx - 1, x + reach),
    ];
    const [y0, y1] = [
      Math.max(0, Math.ceil(y - reach)),
      Math.min(ny - 1, y + reach),
    ];
    const [z0, z1] = [
      Math.max(0, Math.ceil(z - reach)),
      Math.min(nz - 1, z + reach),
    ];
    for (let k = z0; k <= z1; k++)
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          const [u, v, w] = [i - x, j - y, k - z];
          const d2 = u * u + v * v + w * w;
          const at = i + nx * (j + ny * k);
          if (d2 >= nearest[at]) continue;
          nearest[at] = d2;
          const along = Math.abs(u * a + v * b + w * c);
          const aside = Math.sqrt(Math.max(0, d2 - along * along));
          // Past the sheet's rim it is as far as its last point.
          off[at] = aside > 1.6 ? Math.sqrt(d2) : along;
        }
  }
  for (let i = 0; i < out.length; i++) {
    const d = nearest[i] < Infinity ? (off[i] - THICK) * cell : reach * cell;
    if (d < out[i]) out[i] = d;
  }
  return true;
}

/** What says whether a branch has changed. */
export function sameSolid(a: Branch3D, b: Branch3D) {
  if (a === b) return true;
  if (a.branchMode !== b.branchMode) return false;
  if (whole(a.restrictionShader) !== whole(b.restrictionShader)) return false;
  if (a.branchMode === PARAMETRIC) return a.meshData === b.meshData;
  return (
    a.compiled?.source === b.compiled?.source &&
    a.position?.join() === b.position?.join() &&
    a.radius?.join() === b.radius?.join()
  );
}
