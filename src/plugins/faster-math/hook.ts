import { certainSignOf, compileOnce } from "./compileOnce";
import { eachCurve } from "./curveLists";
import { addPoint, calmPoint, rememberLast } from "./curvePoints";
import { curveRun, knownValues } from "./curveRun";
import { drawRest } from "./drawRun";
import type { Compiled } from "./desmosChunk";
import { packGraphs, unpackGraphs } from "./packBranches";
import { type Domain, implicitCurve, startChange } from "./implicitCurves";
import { sharedIntegral } from "./keptIntegral";
import { exactAreas } from "./exactArea";
import { movingIntegral } from "./movingIntegral";
import { parametricRun } from "./parametricRun";
import { zeroBetween } from "./zeroBetween";
import { surfaceMesh } from "./surfaceMesh";
import { implicitSurface } from "./implicitSurface";
import type { CertainSign3 } from "./certainSign";
import { PlacedCurve } from "./placedCurve";

/** Give `curve` a function that is compiled the first time it is read. */
function lazyFunction(
  curve: Compiled | PlacedCurve,
  compile: (curve: Omit<Compiled, "fn">) => Compiled["fn"]
) {
  if (curve instanceof PlacedCurve) {
    curve.make = compile;
    return;
  }
  let made: Compiled["fn"] | undefined;
  Object.defineProperty(curve, "fn", {
    configurable: true,
    enumerable: true,
    get: () => (made ??= compile(curve)),
    set: (f) => {
      made = f;
    },
  });
}

/**
 * What the replacements in faster-math.replacements call, both in the page
 * and in Desmos's worker. When it is missing, Desmos behaves as it always did.
 */
export const faster = {
  compileOnce,
  eachCurve,
  lazyFunction,
  packGraphs,
  unpackGraphs,
  drawRest,
  addPoint,
  calmPoint,
  rememberLast,
  curveRun,
  knownValues,
  zeroBetween,
  parametricRun,
  startChange,
  sharedIntegral,
  movingIntegral,
  exactAreas,
  surfaceMesh,
  implicitSurface: (s: Parameters<typeof implicitSurface>[0]) =>
    implicitSurface(s, certainSignOf<CertainSign3>(s.f)),
  implicitCurve: (f: Parameters<typeof implicitCurve>[0], domain: Domain) =>
    implicitCurve(f, domain, certainSignOf(f)),
  /** Whether each list holds a fraction. Desmos never changes a list. */
  knownFractions: new WeakMap<object, boolean>(),
  /** The pen settings Desmos last drew a curve with. */
  lastStroke: undefined as unknown,
  /** Desmos stops at 10,000. A million numbers take 8 MB. */
  maxList: 1_000_000,
};
