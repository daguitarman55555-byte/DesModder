import {
  argsOf,
  asFloat,
  type Bound,
  type Chunk,
  type CompilerNumber,
  copyWithArgs,
  dependents,
  type IRExpression,
  needed,
  NUMBER,
  Op,
  usesFunctions,
} from "./desmosChunk";
import { fixedName, INDEX, PlacedCurve, SharedBody } from "./placedCurve";

/**
 * A list of curves, such as a field of arrows, is one formula with a
 * different place number in each curve. Desmos makes, simplifies and compiles
 * a separate function for every curve, again on every slider step. Here the
 * formula is compiled once with the place number as an argument, and the
 * parts that only depend on the place are worked out once per curve.
 */

/** Below this many curves, Desmos's own way costs nothing worth saving. */
const FEWEST = 8;

interface CurveMaker {
  /** The formula with each curve's own numbers as arguments. */
  body: Chunk;
  curve: (index: number) => PlacedCurve;
}

/** Evaluate numbers that depend only on the place, exactly as Desmos folds. */
function evaluateFixed(chunk: Chunk, at: number[], n: number): Float64Array {
  const { copy, map } = copyWithArgs(chunk, []);
  copy.setReturnIndex(copy.List(at.map((i) => map[i])));
  const f = copy.getCompiledFunctionWithCompilerValues([INDEX]).fn;
  const out = new Float64Array(n * at.length);
  let k = 0;
  for (let i = 1; i <= n; i++) {
    for (const v of f(i) as CompilerNumber[]) out[k++] = asFloat(v);
  }
  return out;
}

/**
 * One compiled function for every curve of `template`, or undefined when the
 * curves are not simply one formula with different numbers in it.
 */
export function makeCurves(
  template: IRExpression,
  name: string,
  n: number
): CurveMaker | undefined {
  const chunk = template._chunk;
  const end = chunk.getReturnIndex();
  const live = needed(chunk, [end]);
  const varies = dependents(chunk, chunk.argNames.indexOf(name));
  const placed = dependents(chunk, chunk.argNames.indexOf(INDEX));

  // The largest parts that follow the place but not the variable.
  const fixed = new Set<number>();
  const consider = (i: number) => {
    if (varies[i] || !placed[i] || fixed.has(i)) return;
    const { valueType } = chunk.getInstruction(i);
    if (valueType === NUMBER && !chunk.isInClosedBlock(i)) fixed.add(i);
    else argsOf(chunk, i).forEach(consider);
  };
  for (let i = 0; i <= end; i++) {
    if (!live[i] || !varies[i]) continue;
    const step = chunk.getInstruction(i);
    const args = argsOf(chunk, i);
    // How x^p treats negative x depends on the exact fraction p, so that
    // fraction has to be written into the function.
    if (step.type === Op.Exponent || step.type === Op.RawExponent) {
      if (chunk.getInstruction(args[1]).type !== Op.Constant) return;
    }
    args.forEach(consider);
  }
  if (placed[end] && !varies[end]) consider(end);

  const at = [...fixed];
  const names = at.map((_, k) => fixedName(k));
  const { copy } = copyWithArgs(
    chunk,
    names,
    new Map(at.map((i, k) => [i, names[k]]))
  );
  const body = copy.getCompiledFunction([name, INDEX, ...names]);
  const shared = new SharedBody(
    body.source,
    name,
    body.constants,
    body.executionMetadata,
    at.length > 0 ? evaluateFixed(chunk, at, n) : new Float64Array(0),
    at.length
  );
  shared.fn = body.fn;
  return { body: copy, curve: (index) => new PlacedCurve(shared, index) };
}

/** The list's formula with the place number as an argument. */
export function placeTemplate(list: IRExpression): IRExpression | undefined {
  const { copy } = copyWithArgs(list._chunk, [INDEX]);
  const place = copy.argNames.indexOf(INDEX);
  copy.setReturnIndex(copy.InboundsListAccess([copy.getReturnIndex(), place]));
  const live = needed(copy, [copy.getReturnIndex()]);
  const placed = dependents(copy, place);
  for (let i = 0; i < copy.instructionsLength(); i++) {
    if (!live[i]) continue;
    const step = copy.getInstruction(i);
    if (step.type === Op.ExtendSeed) return;
    // A list that is itself worked out would be worked out again for every
    // curve, so only lists of plain values may be read by place.
    if (
      step.type >= Op.ListAccess &&
      step.type <= Op.InboundsListAccess &&
      placed[i] &&
      copy.getInstruction(step.args![0]).type !== Op.Constant
    )
      return;
  }
  return new (list.constructor as new (c: Chunk) => IRExpression)(copy);
}

/** Does any comparison of `name` appear, whose limits could differ by place? */
function hasRestrictions(template: IRExpression, name: string) {
  const chunk = template._chunk;
  const live = needed(chunk, [chunk.getReturnIndex()]);
  const varies = dependents(chunk, chunk.argNames.indexOf(name));
  return live.some((on, i) => {
    const { type } = chunk.getInstruction(i);
    const compares =
      (type >= Op.Equal && type <= Op.GreaterEqual) || type === Op.Piecewise;
    return on && varies[i] && compares;
  });
}

type Line = [number, number];

/** Start and slope of each slot of each curve, when the curves are lines. */
function lines(
  template: IRExpression,
  name: string,
  n: number
): (Line | Line[])[] | undefined {
  const slots =
    template.valueType === NUMBER
      ? [template]
      : [template.slot(0), template.slot(1)];
  const parts: Float64Array[][] = [];
  for (const slot of slots) {
    if (!slot.getDependencies().includes(name)) {
      parts.push([coefficient(slot, n), new Float64Array(n)]);
      continue;
    }
    if (slot.polynomialOrder(name) > 1) return;
    const c = slot.getPolynomialCoefficients(name);
    parts.push([
      coefficient(c[0], n),
      c.length > 1 ? coefficient(c[1], n) : new Float64Array(n),
    ]);
  }
  const out: (Line | Line[])[] = [];
  for (let i = 0; i < n; i++) {
    const line = parts.map(([at, slope]): Line => [at[i], slope[i]]);
    out.push(slots.length === 1 ? line[0] : line);
  }
  return out;
}

function coefficient(part: IRExpression, n: number): Float64Array {
  const f = part._chunk.getCompiledFunctionWithCompilerValues([INDEX]).fn;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = asFloat(f(i + 1));
  return out;
}

/** One member of a list, as `curvesOf` makes it. */
interface ListCurve {
  dsmIndex: number;
  dsmLine?: Line | Line[];
  boundDomain: () => Bound;
  compileUnary: () => PlacedCurve;
}

/**
 * The curves of `list`, looking to Desmos like the separate expressions it
 * would have made. What is not covered here makes the real one when asked.
 */
export function curvesOf(list: IRExpression): ListCurve[] | undefined {
  const n = list.length;
  if (list.type !== "IRExpression" || !list.isList) return;
  if (n === undefined || n < FEWEST) return;
  const names = list.getDependencies();
  if (names.length !== 1 || usesFunctions(list._chunk)) return;
  const [name] = names;
  const template = placeTemplate(list);
  if (!template?.getDependencies().includes(name)) return;
  const maker = makeCurves(template, name, n);
  if (!maker) return;
  const { curve } = maker;
  const IR = list.constructor as new (c: Chunk) => IRExpression;
  const bound = new IR(maker.body).boundDomain(name);
  const tight = bound.type !== "empty" && bound.tight === true;
  if (!tight && hasRestrictions(template, name)) return;
  const line = tight ? lines(template, name, n) : undefined;

  let slope: CurveMaker | undefined | "none";
  const derivative = (index: number) => {
    if (slope === undefined) {
      slope = "none";
      const d = template.takeDerivative(name);
      slope = makeCurves(d, name, n) ?? "none";
    }
    return slope === "none"
      ? (list as any).elementAt(index).compileUnaryDerivative()
      : slope.curve(index);
  };

  const dependencies = [name];
  const shared = Object.create(Object.getPrototypeOf(template), {
    ...Object.getOwnPropertyDescriptors(template),
    _chunk: {
      get(this: { dsmReal?: Chunk; dsmIndex: number }) {
        this.dsmReal ??= (list as any).elementAt(this.dsmIndex)._chunk;
        return this.dsmReal;
      },
    },
  });
  Object.assign(shared, {
    getDependencies: () => dependencies,
    boundDomain: () => bound,
    getCompiledFunction(this: { dsmIndex: number }) {
      return curve(this.dsmIndex);
    },
    compileUnary(this: { dsmIndex: number }) {
      return curve(this.dsmIndex);
    },
    compileUnaryDerivative(this: { dsmIndex: number }) {
      return derivative(this.dsmIndex);
    },
  });
  const out: ListCurve[] = [];
  for (let i = 0; i < n; i++) {
    const element = Object.create(shared);
    element.dsmIndex = i;
    element.dsmLine = line?.[i];
    out.push(element);
  }
  return out;
}

interface Branch {
  segments: number[][];
  listIndex: number;
  color: unknown;
  compiled: unknown;
}

/** Desmos's facts about one expression. Lists here differ by curve. */
interface MetaData {
  evaluatedDomainMin?: number;
  evaluatedDomainMax?: number;
  [name: string]: unknown;
}

/** What else a list can give each curve its own of. */
const STYLES = [
  "computedLineWidth",
  "computedLineOpacity",
  "computedFillOpacity",
  "computedSurfaceOpacity",
  "computedResolution",
];

/** The piece Desmos draws for a parametric line from `min` to `max`. */
function drawnLine([x, y]: Line[], min: number, max: number): number[][] {
  const x0 = x[0] + min * x[1];
  const x1 = x[0] + max * x[1];
  const y0 = y[0] + min * y[1];
  const y1 = y[0] + max * y[1];
  if (![x0, x1, y0, y1].every(isFinite)) return [];
  return x0 === x1 && y0 === y1 ? [[x0, y0]] : [[x0, y0, x1, y1]];
}

function samePieces(a: number[][], b: number[][]) {
  return (
    a.length === b.length &&
    a.every(
      (piece, i) =>
        piece.length === b[i].length && piece.every((v, k) => v === b[i][k])
    )
  );
}

/**
 * Once Desmos has made what it draws for the first two of a list of
 * parametric lines, make the rest the same way, if the two came out as
 * expected and every curve is styled alike.
 */
function restOfLines(
  curves: ListCurve[],
  out: Branch[],
  meta: MetaData
): boolean {
  if (out.length !== 2 || !Array.isArray(curves[0].dsmLine?.[0])) return false;
  if (STYLES.some((name) => Array.isArray(meta[name]))) return false;
  const colors = meta.colorLatexValue;
  const colored = Array.isArray(colors);
  if (colored && colors.length < curves.length) return false;
  const { evaluatedDomainMin: from, evaluatedDomainMax: to } = meta;
  if (from === undefined || to === undefined) return false;
  const [least, most] = curves[0].boundDomain().bounds ?? [];
  const min = Math.max(from, least ?? -Infinity);
  const max = Math.min(to, most ?? Infinity);
  for (const i of [0, 1]) {
    const expected = drawnLine(curves[i].dsmLine as Line[], min, max);
    if (!samePieces(out[i].segments, expected)) return false;
    if (colored && out[i].color !== colors[i]) return false;
  }
  for (let i = 2; i < curves.length; i++) {
    out.push({
      ...out[0],
      segments: drawnLine(curves[i].dsmLine as Line[], min, max),
      listIndex: i,
      color: colored ? colors[i] : out[0].color,
      compiled: curves[i].compileUnary(),
    });
  }
  return true;
}

/**
 * Run `f`, which draws one curve into `out`, over the members of a list,
 * sharing the work between them where that is possible.
 */
export function eachCurve(
  wrapped: IRExpression,
  f: (element: any, index: number) => void,
  out: unknown[],
  meta: MetaData
) {
  let curves: ListCurve[] | undefined;
  try {
    curves = curvesOf(wrapped);
  } catch {
    // Desmos's own way is always right, so a fault here costs only speed.
  }
  if (!curves) {
    wrapped.eachElement(f);
    return;
  }
  f(curves[0], 0);
  f(curves[1], 1);
  if (restOfLines(curves, out as Branch[], meta)) return;
  for (let i = 2; i < curves.length; i++) f(curves[i], i);
}
